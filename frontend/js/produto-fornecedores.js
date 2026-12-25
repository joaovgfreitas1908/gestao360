import {
    listarFornecedores,
    nomeFornecedor
} from "./fornecedores-dados.js";

import {
    normalizarTexto,
    criarCotacaoFornecedor,
    precoUnitarioFornecedor,
    listarHistoricoPrecosFornecedor,
    variacaoPrecoFornecedor,
    normalizarVinculosFornecedores
} from "./produtos-dados.js";

const moeda = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
});

const percentual = new Intl.NumberFormat("pt-BR", {
    style: "percent",
    minimumFractionDigits: 2,
    maximumFractionDigits: 2
});

const copiar = dados => JSON.parse(JSON.stringify(dados));

function nomesFornecedor(fornecedor) {
    return [
        fornecedor.nomeFantasia,
        fornecedor.razaoSocial,
        ...(fornecedor.nomesLegados || [])
    ].filter(Boolean).map(normalizarTexto);
}

function novoVinculo(codigo, preferencial = false) {
    return {
        fornecedorCodigo: codigo,
        codigoProduto: "",
        unidadeCompra: "",
        fatorConversao: 1,
        preferencial,
        historicoPrecos: []
    };
}

// Migração dos campos antigos, sem inventar preços históricos.
export function prepararVinculosProduto(
    produto, fornecedores, duplicar = false
) {
    if (Array.isArray(produto.fornecedoresVinculados)) {
        const vinculos = copiar(produto.fornecedoresVinculados);

        if (duplicar) {
            vinculos.forEach(v => {
                v.historicoPrecos = [];
            });
        }

        return {
            vinculos,
            pendencias: duplicar
                ? copiar(produto.pendenciasFornecedores || [])
                : [],
            migracao: false
        };
    }

    const outros = Array.isArray(produto.outrosFornecedores)
        ? produto.outrosFornecedores
        : String(produto.outrosFornecedores || "").split("\n");

    const nomes = [
        { nome: produto.fornecedor, preferencial: true },
        ...outros.map(nome => ({
            nome,
            preferencial: false
        }))
    ];

    const vinculos = [];
    const pendencias = [];
    const vistos = new Set();

    for (const item of nomes) {
        const nome = String(item.nome || "").trim();
        const chave = normalizarTexto(nome);

        if (!chave || vistos.has(chave)) continue;

        vistos.add(chave);

        const encontrados = fornecedores.filter(f =>
            nomesFornecedor(f).includes(chave)
        );

        if (encontrados.length !== 1) {
            pendencias.push({
                nome,
                preferencial: item.preferencial,
                unidadeCompra: item.preferencial
                    ? produto.unidadeCompra || ""
                    : "",
                fatorConversao: item.preferencial &&
                    Number.isFinite(produto.fatorConversao) &&
                    produto.fatorConversao > 0
                    ? produto.fatorConversao
                    : 1
            });

            continue;
        }

        const codigo = encontrados[0].codigo;

        if (vinculos.some(v => v.fornecedorCodigo === codigo)) {
            continue;
        }

        const vinculo = novoVinculo(codigo, item.preferencial);

        if (item.preferencial) {
            vinculo.unidadeCompra = produto.unidadeCompra || "";

            if (
                Number.isFinite(produto.fatorConversao) &&
                produto.fatorConversao > 0
            ) {
                vinculo.fatorConversao = produto.fatorConversao;
            }
        }

        vinculos.push(vinculo);
    }

    if (
        vinculos.length &&
        !vinculos.some(v => v.preferencial)
    ) {
        vinculos[0].preferencial = true;
    }

    return {
        vinculos,
        pendencias,
        migracao: Boolean(
            produto.codigo &&
            (vinculos.length || pendencias.length)
        )
    };
}

function dataLocal() {
    const hoje = new Date();

    return [
        hoje.getFullYear(),
        String(hoje.getMonth() + 1).padStart(2, "0"),
        String(hoje.getDate()).padStart(2, "0")
    ].join("-");
}

function formatarData(data) {
    return data.split("-").reverse().join("/");
}

function textoVariacao(valor) {
    return valor === null
        ? "—"
        : Math.abs(valor) < 0.0000001
            ? "0,00%"
            : (valor > 0 ? "+" : "") + percentual.format(valor);
}

export function criarEditorFornecedores({
    el,
    abrirAba,
    mostrarErro,
    mostrarAviso,
    aoAlterar
}) {
    let fornecedores = [];
    let vinculos = [];
    let pendencias = [];
    let migracao = false;
    let selecionado = null;

    const unidade = () => el("unidade").value;

    function localizar(codigo) {
        return fornecedores.find(f => f.codigo === codigo);
    }

    function nome(codigo) {
        const fornecedor = localizar(codigo);

        return fornecedor
            ? nomeFornecedor(fornecedor)
            : "Fornecedor não localizado (" + codigo + ")";
    }

    function atual() {
        return vinculos.find(
            v => v.fornecedorCodigo === selecionado
        );
    }

    // Mantém a compatibilidade com as telas anteriores.
    function sincronizarLegados() {
        const principal = vinculos.find(v => v.preferencial);

        el("fornecedor").value = principal
            ? nome(principal.fornecedorCodigo)
            : "";

        el("unidadeCompra").value =
            principal?.unidadeCompra || "";

        el("fatorConversao").value =
            principal?.fatorConversao ?? 1;

        el("outrosFornecedores").value = vinculos
            .filter(v => !v.preferencial)
            .map(v => nome(v.fornecedorCodigo))
            .join("\n");
    }

    function atualizarAvisoLegados() {
        const aviso = el("avisoVinculosLegados");

        aviso.hidden = !migracao && !pendencias.length;

        aviso.textContent = pendencias.length
            ? "Fornecedores antigos que precisam de identificação: " +
                pendencias.map(p => p.nome).join(", ") +
                ". Vincule o cadastro correspondente ou confirme a substituição ao salvar."
            : "Fornecedores recuperados do cadastro anterior. Salve o produto para concluir a migração.";
    }

    function atualizarSelecao() {
        const select = el("selecionarFornecedor");
        const anterior = select.value;

        const disponiveis = fornecedores.filter(f =>
            f.ativo !== false &&
            !vinculos.some(
                v => v.fornecedorCodigo === f.codigo
            )
        );

        select.replaceChildren(new Option(
            disponiveis.length
                ? "Selecione um fornecedor"
                : "Nenhum fornecedor disponível",
            ""
        ));

        disponiveis.forEach(f => {
            select.appendChild(new Option(
                nomeFornecedor(f),
                f.codigo
            ));
        });

        select.value = disponiveis.some(f => f.codigo === anterior)
            ? anterior
            : "";

        el("vincularFornecedor").disabled =
            !disponiveis.length;
    }

    function celula(linha, valor) {
        const td = document.createElement("td");

        if (valor instanceof Node) {
            td.appendChild(valor);
        } else {
            td.textContent = valor;
        }

        linha.appendChild(td);
    }

    function selo(texto, classe) {
        const span = document.createElement("span");

        span.className = classe;
        span.textContent = texto;

        return span;
    }

    function variacao(valor) {
        const classe =
            valor === null || Math.abs(valor) < 0.0000001
                ? "estavel"
                : valor > 0
                    ? "aumento"
                    : "reducao";

        return selo(
            textoVariacao(valor),
            "variacao-preco " + classe
        );
    }

    function botao(icone, titulo, acao, classe = "") {
        const elemento = document.createElement("button");
        const i = document.createElement("i");

        elemento.type = "button";
        elemento.className = "botao-acao-vinculo " + classe;
        elemento.title = titulo;
        elemento.setAttribute("aria-label", titulo);

        i.className = "bi " + icone;
        i.setAttribute("aria-hidden", "true");

        elemento.appendChild(i);

        elemento.addEventListener("click", () =>
            executar(acao)
        );

        return elemento;
    }

    function precoTexto(registro) {
        const valor = precoUnitarioFornecedor(registro);

        return valor === null
            ? "—"
            : moeda.format(valor / 100);
    }

    function precoComData(registro, menor = false) {
        if (!registro) return "—";

        const caixa = document.createElement("div");

        caixa.appendChild(selo(
            precoTexto(registro),
            menor ? "menor-cotacao" : ""
        ));

        const data = document.createElement("small");

        data.style.display = "block";
        data.textContent = formatarData(registro.data);

        caixa.appendChild(data);

        return caixa;
    }

    // Lista e compara os fornecedores vinculados.
    function renderizar() {
        sincronizarLegados();
        atualizarAvisoLegados();
        atualizarSelecao();

        const corpo = el("listaFornecedoresVinculados");

        corpo.replaceChildren();

        const registros = vinculos.map(v => ({
            vinculo: v,

            cotacoes: listarHistoricoPrecosFornecedor(
                v, "cotacao", unidade()
            ),

            compras: listarHistoricoPrecosFornecedor(
                v, "compra", unidade()
            )
        }));

        const precos = registros
            .filter(r => {
                const f = localizar(
                    r.vinculo.fornecedorCodigo
                );

                return f && f.ativo !== false;
            })
            .map(r =>
                precoUnitarioFornecedor(r.cotacoes[0])
            )
            .filter(p => p !== null);

        const menor = precos.length
            ? Math.min(...precos)
            : null;

        registros.forEach(({
            vinculo,
            cotacoes,
            compras
        }) => {
            const linha = document.createElement("tr");

            const fornecedor = localizar(
                vinculo.fornecedorCodigo
            );

            if (vinculo.fornecedorCodigo === selecionado) {
                linha.classList.add("vinculo-selecionado");
            }

            const link = document.createElement("a");

            link.className = "fornecedor-link";

            link.href = "ficha-fornecedor.html?id=" +
                encodeURIComponent(vinculo.fornecedorCodigo);

            link.textContent = nome(
                vinculo.fornecedorCodigo
            ) + (
                fornecedor?.ativo === false
                    ? " (inativo)"
                    : ""
            );

            celula(linha, link);

            celula(
                linha,
                vinculo.preferencial
                    ? selo("Sim", "selo-preferencial")
                    : "—"
            );

            celula(
                linha,
                vinculo.unidadeCompra || unidade()
            );

            celula(
                linha,
                vinculo.fatorConversao.toLocaleString("pt-BR")
            );

            const preco = precoUnitarioFornecedor(
                cotacoes[0]
            );

            celula(linha, precoComData(
                cotacoes[0],
                menor !== null &&
                preco === menor &&
                Boolean(fornecedor) &&
                fornecedor.ativo !== false
            ));

            celula(linha, precoComData(compras[0]));

            celula(linha, variacao(
                variacaoPrecoFornecedor(
                    cotacoes[0],
                    cotacoes[1]
                )
            ));

            const acoes = document.createElement("div");

            acoes.className = "acoes-tabela-vinculo";

            acoes.appendChild(botao(
                "bi-pencil-square",
                "Editar vínculo e consultar histórico",
                () => abrirDetalhes(
                    vinculo.fornecedorCodigo
                )
            ));

            acoes.appendChild(botao(
                "bi-trash",
                "Remover vínculo",
                () => removerVinculo(
                    vinculo.fornecedorCodigo
                ),
                "remover"
            ));

            celula(linha, acoes);

            corpo.appendChild(linha);
        });

        el("vinculosFornecedorVazios").hidden =
            vinculos.length > 0;

        el("tabelaFornecedoresVinculados").hidden =
            !vinculos.length;
    }

    // Exibe o histórico individual do fornecedor.
    function renderizarHistorico() {
        const historico =
            listarHistoricoPrecosFornecedor(atual());

        const corpo = el("listaHistoricoFornecedor");

        corpo.replaceChildren();

        historico.forEach((registro, indice) => {
            const anterior = historico
                .slice(indice + 1)
                .find(r =>
                    r.origem === registro.origem &&
                    r.unidadeVenda === registro.unidadeVenda
                );

            const linha = document.createElement("tr");

            celula(linha, formatarData(registro.data));

            celula(linha, selo(
                registro.origem === "compra"
                    ? "Compra"
                    : "Cotação",

                "origem-preco " + registro.origem
            ));

            celula(linha, registro.unidadeCompra);

            celula(
                linha,
                registro.fatorConversao.toLocaleString("pt-BR")
            );

            celula(
                linha,
                moeda.format(registro.precoCentavos / 100)
            );

            celula(
                linha,
                precoTexto(registro) +
                " / " + registro.unidadeVenda
            );

            celula(linha, variacao(
                variacaoPrecoFornecedor(registro, anterior)
            ));

            corpo.appendChild(linha);
        });

        el("historicoFornecedorVazio").hidden =
            historico.length > 0;

        el("tabelaHistoricoFornecedor").hidden =
            !historico.length;
    }

    function atualizarPrecisao() {
        const passo = ["KG", "L"].includes(unidade())
            ? "0.001"
            : "1";

        el("vinculoFatorConversao").step = passo;
        el("vinculoFatorConversao").min = passo;
    }

    function atualizarResumoCotacao() {
        const preco =
            el("precoCotadoFornecedor").valueAsNumber;

        const fator =
            el("vinculoFatorConversao").valueAsNumber;

        el("resumoCotacaoUnitaria").textContent =
            Number.isFinite(preco) &&
            preco > 0 &&
            Number.isFinite(fator) &&
            fator > 0
                ? moeda.format(preco / fator)
                : "—";
    }

    function definirDetalhesAtivos(ativo) {
        el("detalhesFornecedorVinculado").hidden = !ativo;

        [
            "vinculoCodigoProduto",
            "vinculoUnidadeCompra",
            "vinculoFatorConversao",
            "vinculoPreferencial",
            "dataCotacaoFornecedor",
            "precoCotadoFornecedor",
            "aplicarDadosVinculo",
            "fecharDetalhesVinculo",
            "registrarCotacaoFornecedor"
        ].forEach(id => {
            el(id).disabled = !ativo;
        });

        if (ativo && atual()?.preferencial) {
            el("vinculoPreferencial").disabled = true;
        }
    }

    function rascunho() {
        if (!atual()) return null;

        return {
            codigoProduto:
                el("vinculoCodigoProduto").value.trim(),

            unidadeCompra:
                el("vinculoUnidadeCompra").value,

            fatorConversao:
                el("vinculoFatorConversao").valueAsNumber,

            preferencial:
                el("vinculoPreferencial").checked
        };
    }

    function temRascunho() {
        const v = atual();
        const r = rascunho();

        return Boolean(v && r && (
            r.codigoProduto !== v.codigoProduto ||
            r.unidadeCompra !== v.unidadeCompra ||
            r.fatorConversao !== v.fatorConversao ||
            r.preferencial !== v.preferencial
        ));
    }

    function temCotacaoPendente() {
        const campo = el("precoCotadoFornecedor");

        return Boolean(
            atual() &&
            (campo.value !== "" || campo.validity.badInput)
        );
    }

    function prepararDetalhes(codigo) {
        selecionado = codigo;

        const v = atual();

        definirDetalhesAtivos(Boolean(v));

        if (!v) {
            el("precoCotadoFornecedor").value = "";
            el("dataCotacaoFornecedor").value = "";

            renderizar();

            return;
        }

        el("tituloVinculoFornecedor").textContent =
            nome(codigo);

        el("vinculoCodigoProduto").value =
            v.codigoProduto;

        el("vinculoUnidadeCompra").value =
            v.unidadeCompra;

        el("vinculoFatorConversao").value =
            v.fatorConversao;

        el("vinculoPreferencial").checked =
            v.preferencial;

        el("dataCotacaoFornecedor").value = dataLocal();

        el("precoCotadoFornecedor").value = "";

        atualizarPrecisao();
        atualizarResumoCotacao();
        renderizarHistorico();
        renderizar();
    }

    function aplicarDados() {
        const v = atual();
        const r = rascunho();

        if (!v || !r) return;

        const novos = vinculos.map(item => ({
            ...item,
            preferencial: r.preferencial
                ? false
                : item.preferencial
        }));

        const destino = novos.find(
            item => item.fornecedorCodigo === selecionado
        );

        Object.assign(destino, r, {
            preferencial: v.preferencial || r.preferencial
        });

        // Valida o vínculo sem modificar os preços históricos.
        const validado = normalizarVinculosFornecedores(
            [{ ...destino, preferencial: true }],
            unidade()
        )[0];

        vinculos = novos.map(item =>
            item.fornecedorCodigo === selecionado
                ? {
                    ...validado,
                    preferencial: destino.preferencial
                }
                : item
        );

        el("vinculoPreferencial").checked =
            atual().preferencial;

        el("vinculoPreferencial").disabled =
            atual().preferencial;

        renderizar();
        atualizarResumoCotacao();
        aoAlterar();
    }

    function finalizarDetalhes() {
        if (temCotacaoPendente()) {
            throw new Error(
                "Adicione a cotação digitada ou limpe o preço antes de continuar."
            );
        }

        if (temRascunho()) aplicarDados();
    }

    function abrirDetalhes(codigo) {
        if (codigo === selecionado) return;

        finalizarDetalhes();
        prepararDetalhes(codigo);
        aoAlterar();
    }

    function vincular() {
        const codigo = el("selecionarFornecedor").value;
        const fornecedor = localizar(codigo);

        if (!fornecedor || fornecedor.ativo === false) {
            throw new Error(
                "Selecione um fornecedor ativo."
            );
        }

        if (
            vinculos.some(v => v.fornecedorCodigo === codigo)
        ) {
            throw new Error(
                "Este fornecedor já está vinculado ao produto."
            );
        }

        finalizarDetalhes();

        const resolvidas = pendencias.filter(p =>
            nomesFornecedor(fornecedor).includes(
                normalizarTexto(p.nome)
            )
        );

        const preferencial =
            !vinculos.length ||
            resolvidas.some(p => p.preferencial);

        if (preferencial) {
            vinculos.forEach(v => {
                v.preferencial = false;
            });
        }

        const vinculo = novoVinculo(
            codigo,
            preferencial
        );

        const principalLegado = resolvidas.find(
            p => p.preferencial
        );

        if (principalLegado) {
            vinculo.unidadeCompra =
                principalLegado.unidadeCompra || "";

            vinculo.fatorConversao =
                principalLegado.fatorConversao ?? 1;
        }

        vinculos.push(vinculo);

        pendencias = pendencias.filter(
            p => !resolvidas.includes(p)
        );

        prepararDetalhes(codigo);
        aoAlterar();
    }

    function removerVinculo(codigo) {
        const vinculo = vinculos.find(
            v => v.fornecedorCodigo === codigo
        );

        if (!vinculo) return;

        if (vinculo.historicoPrecos.length) {
            throw new Error(
                "O fornecedor possui histórico de preços e não pode ser desvinculado nesta etapa."
            );
        }

        if (codigo !== selecionado) {
            finalizarDetalhes();
        }

        if (!window.confirm(
            "Remover o vínculo com " + nome(codigo) + "?"
        )) return;

        vinculos = vinculos.filter(
            v => v.fornecedorCodigo !== codigo
        );

        if (
            vinculos.length &&
            !vinculos.some(v => v.preferencial)
        ) {
            const principal = vinculos.find(v => {
                const f = localizar(v.fornecedorCodigo);

                return f && f.ativo !== false;
            }) || vinculos[0];

            principal.preferencial = true;
        }

        if (codigo === selecionado) {
            prepararDetalhes(null);
        } else {
            renderizar();
        }

        if (atual()) {
            el("vinculoPreferencial").checked =
                atual().preferencial;

            el("vinculoPreferencial").disabled =
                atual().preferencial;
        }

        aoAlterar();
    }

    // Registra uma cotação, sem alterar custo ou estoque.
    function registrarCotacao() {
        const campo = el("precoCotadoFornecedor");

        if (
            !atual() ||
            !campo.value ||
            !campo.checkValidity()
        ) {
            throw new Error(
                "Informe um preço cotado maior que zero, com até duas casas decimais."
            );
        }

        const r = rascunho();

        const registro = criarCotacaoFornecedor({
            data: el("dataCotacaoFornecedor").value,

            precoCentavos:
                Math.round(campo.valueAsNumber * 100),

            unidadeCompra: r.unidadeCompra,

            unidadeVenda: unidade(),

            fatorConversao: r.fatorConversao
        });

        aplicarDados();

        atual().historicoPrecos.push(registro);

        campo.value = "";

        atualizarResumoCotacao();
        renderizarHistorico();
        renderizar();
        aoAlterar();

        mostrarAviso(
            "Cotação adicionada. Salve o produto para confirmar."
        );
    }

    function executar(acao) {
        try {
            mostrarErro("");
            acao();
        } catch (erro) {
            abrirAba("fornecedores");
            mostrarErro(erro.message);
        }
    }

    function preencher(produto, duplicar = false) {
        fornecedores = listarFornecedores();

        const dados = prepararVinculosProduto(
            produto,
            fornecedores,
            duplicar
        );

        vinculos = dados.vinculos;
        pendencias = dados.pendencias;

        migracao = !duplicar && dados.migracao;

        selecionado = null;

        el("fornecedoresLegados").hidden = true;
        el("fornecedoresEstruturados").hidden = false;

        [
            "fornecedor",
            "unidadeCompra",
            "fatorConversao",
            "outrosFornecedores"
        ].forEach(id => {
            el(id).disabled = true;
            el(id).setCustomValidity("");
        });

        prepararDetalhes(null);
    }

    function validar() {
        try {
            finalizarDetalhes();

            vinculos = normalizarVinculosFornecedores(
                vinculos,
                unidade()
            );

            if (
                vinculos.some(
                    v => !localizar(v.fornecedorCodigo)
                )
            ) {
                throw new Error(
                    "Há um fornecedor vinculado que não foi localizado. Confira o cadastro de fornecedores."
                );
            }

            if (pendencias.length) {
                abrirAba("fornecedores");

                if (!window.confirm(
                    "Os nomes antigos " +
                    pendencias.map(p => p.nome).join(", ") +
                    " não foram identificados. Deseja substituí-los pelos fornecedores vinculados atualmente?"
                )) return false;

                pendencias = [];
            }

            renderizar();

            return true;

        } catch (erro) {
            abrirAba("fornecedores");

            mostrarErro(erro.message);

            return false;
        }
    }

    function dados() {
        sincronizarLegados();

        return {
            fornecedor:
                el("fornecedor").value,

            unidadeCompra:
                el("unidadeCompra").value,

            fatorConversao:
                el("fatorConversao").valueAsNumber,

            outrosFornecedores:
                el("outrosFornecedores").value
                    .split("\n")
                    .filter(Boolean),

            fornecedoresVinculados:
                copiar(vinculos)
        };
    }

    function estado() {
        return {
            vinculos,
            pendencias,

            rascunho: temRascunho()
                ? rascunho()
                : null,

            cotacaoPendente: temCotacaoPendente()
                ? [
                    el("dataCotacaoFornecedor").value,
                    el("precoCotadoFornecedor").value,
                    el("precoCotadoFornecedor").validity.badInput
                ]
                : null
        };
    }

    function alterarUnidade() {
        atualizarPrecisao();
        atualizarResumoCotacao();
        renderizar();

        if (atual()) {
            renderizarHistorico();
        }
    }

    el("vincularFornecedor").addEventListener(
        "click",
        () => executar(vincular)
    );

    el("aplicarDadosVinculo").addEventListener(
        "click",
        () => executar(aplicarDados)
    );

    el("fecharDetalhesVinculo").addEventListener(
        "click",
        () => executar(() => {
            finalizarDetalhes();
            prepararDetalhes(null);
            aoAlterar();
        })
    );

    el("registrarCotacaoFornecedor").addEventListener(
        "click",
        () => executar(registrarCotacao)
    );

    [
        "vinculoCodigoProduto",
        "vinculoUnidadeCompra",
        "vinculoFatorConversao",
        "vinculoPreferencial",
        "dataCotacaoFornecedor",
        "precoCotadoFornecedor"
    ].forEach(id => {
        el(id).addEventListener("input", () => {
            atualizarResumoCotacao();
            aoAlterar();
        });

        el(id).addEventListener("change", aoAlterar);
    });

    return {
        preencher,
        validar,
        dados,
        estado,
        alterarUnidade,

        precisaMigrar: () => migracao,

        obterPendencias: () => copiar(pendencias),

        prepararDuplicacao: () => finalizarDetalhes()
    };
}