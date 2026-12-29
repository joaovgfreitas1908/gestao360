import {
    listarProdutos,
    buscarProduto,
    proximoCodigo,
    normalizarTexto,
    listarClassificacoes,
    adicionarClassificacao,
    descreverClassificacao,
    calcularPrecoVenda,
    salvarProduto as gravarProduto
} from "./produtos-dados.js";

import { criarEditorFornecedores } from "./produto-fornecedores.js";

const el = id => document.getElementById(id);

const form = el("formProduto");

const params = new URLSearchParams(window.location.search);

const moeda = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
});

const percentual = new Intl.NumberFormat("pt-BR", {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
});

const dataHora = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short",
    timeStyle: "short"
});

// CAMPOS DE TEXTO DO PRODUTO

const camposTexto = [
    "ean",
    "codigoVenda",
    "descricao",
    "setor",
    "categoria",
    "subcategoria",
    "marca",
    "descricaoComercial",
    "unidade",
    "fornecedor",
    "unidadeCompra",
    "ncm",
    "cest",
    "cfop",
    "cst"
];

let codigoAtual = null;
let produtoAtual = null;
let alterado = false;
let estadoInicial = null;
let cadastroDuplicado = false;
let tempoAviso;
let modoPrecificacao = "manual";
let ultimaPrecificacaoConfirmacao = null;
let descricaoComercialManual = false;

let classificacao = {
    setor: "",
    categoria: "",
    subcategoria: ""
};

const NOVO = "__novo__";

const editorFornecedores = criarEditorFornecedores({
    el,
    abrirAba,
    mostrarErro,
    mostrarAviso,
    aoAlterar: atualizarEstadoSalvamento
});

// ========================================
// ESTADOS DO FORMULÁRIO
// ========================================

function capturarEstadoFormulario() {

    const campos = [
        ...camposTexto,
        "situacao",
        "custo",
        "venda",
        "percentualDesejado",
        "estoque",
        "minimo",
        "seguranca",
        "fatorConversao",
        "outrosFornecedores"
    ];

    return JSON.stringify([

        ...campos.map(id => [

            String(el(id).value ?? ""),

            Boolean(el(id).validity?.badInput)

        ]),

        Boolean(el("controlaLote").checked),

        Boolean(el("controlaValidade").checked),

        Boolean(el("aceitarPrecoAbaixoCusto").checked),

        editorFornecedores.estado()

    ]);
}

function atualizarEstadoSalvamento() {

    if (estadoInicial === null) return;

    alterado =
        cadastroDuplicado ||
        editorFornecedores.precisaMigrar() ||
        capturarEstadoFormulario() !== estadoInicial;

    const botao = el("salvarProduto");

    const estado = alterado
        ? "pendente"
        : codigoAtual
            ? "salvo"
            : "novo";

    botao.dataset.estado = estado;

    botao.disabled = estado === "salvo";

    if (estado === "salvo") {

        botao.innerHTML =
            '<i class="bi bi-check-circle-fill" aria-hidden="true"></i> Produto salvo';

        botao.title =
            "Todas as alterações estão salvas.";

    } else if (estado === "pendente") {

        botao.innerHTML = codigoAtual

            ? '<i class="bi bi-pencil-square" aria-hidden="true"></i> Salvar alterações'

            : '<i class="bi bi-floppy" aria-hidden="true"></i> Salvar produto';

        botao.title =
            "Existem alterações ainda não salvas.";

    } else {

        botao.innerHTML =
            '<i class="bi bi-check-lg" aria-hidden="true"></i> Salvar produto';

        botao.title =
            "Salvar o novo cadastro.";
    }
}

function registrarEstadoFormulario(duplicado = false) {

    cadastroDuplicado = duplicado;

    estadoInicial = capturarEstadoFormulario();

    atualizarEstadoSalvamento();
}

// ========================================
// MENSAGENS DO SISTEMA
// ========================================

function mostrarAviso(mensagem) {

    const aviso = el("avisoSistema");

    aviso.textContent = mensagem;

    aviso.hidden = false;

    clearTimeout(tempoAviso);

    tempoAviso = setTimeout(() => {

        aviso.hidden = true;

    }, 3500);
}

function mostrarErro(mensagem) {

    el("erroProduto").textContent = mensagem;

    el("erroProduto").hidden = !mensagem;
}

// ========================================
// NAVEGAÇÃO ENTRE ABAS
// ========================================

function abrirAba(nome) {

    const abas = [
        ...document.querySelectorAll("[data-aba]")
    ];

    if (!abas.some(aba => aba.dataset.aba === nome)) {

        nome = "geral";
    }

    abas.forEach(aba => {

        const ativa = aba.dataset.aba === nome;

        aba.classList.toggle("ativa", ativa);

        aba.setAttribute(
            "aria-current",
            ativa ? "true" : "false"
        );
    });

    document.querySelectorAll("[data-secao]").forEach(secao => {

        secao.hidden =
            secao.dataset.secao !== nome;
    });
}

document.querySelectorAll("[data-aba]").forEach(aba => {

    aba.addEventListener("click", () => {

        abrirAba(aba.dataset.aba);
    });
});

// ========================================
// PRECIFICAÇÃO
// ========================================

function precoEmCentavos(id) {

    return Math.round(
        el(id).valueAsNumber * 100
    );
}

function limparErroCalculo() {

    el("percentualDesejado").setCustomValidity("");

    el("erroCalculo").hidden = true;

    el("erroCalculo").textContent = "";
}

function sincronizarAcrescimo() {

    modoPrecificacao = "manual";

    limparErroCalculo();

    const custo = precoEmCentavos("custo");

    const venda = precoEmCentavos("venda");

    el("percentualDesejado").value =

        Number.isFinite(custo) &&
        custo > 0 &&
        Number.isFinite(venda) &&
        venda > 0

            ? ((venda - custo) / custo * 100).toFixed(2)

            : "";
}

function aplicarAcrescimoDesejado() {

    const campo = el("percentualDesejado");

    const erro = el("erroCalculo");

    limparErroCalculo();

    modoPrecificacao = "acrescimo";

    if (campo.validity?.badInput) {

        campo.setCustomValidity(
            "Informe um percentual numérico."
        );

    } else if (campo.value === "") {

        modoPrecificacao = "manual";

        return;
    }

    try {

        if (!campo.checkValidity()) {

            throw new Error(
                "Informe um percentual com até duas casas decimais."
            );
        }

        const preco = calcularPrecoVenda(

            precoEmCentavos("custo"),

            campo.valueAsNumber
        );

        el("venda").value =
            (preco / 100).toFixed(2);

    } catch (e) {

        campo.setCustomValidity(e.message);

        erro.textContent = e.message;

        erro.hidden = false;
    }
}

// ========================================
// INTEGRAÇÃO COM SETORES E CATEGORIAS
// ========================================

function preencherClassificacao(selecionada = {}) {

    const todos = listarClassificacoes();

    const iguais = (a, b) =>
        normalizarTexto(a) === normalizarTexto(b);

    // Mantém classificações inativas apenas no produto original.

    const original = produtoAtual && todos.find(p =>

        iguais(p.setor, produtoAtual.setor) &&

        iguais(p.categoria, produtoAtual.categoria) &&

        iguais(p.subcategoria, produtoAtual.subcategoria)
    );

    const registros = todos.filter(p =>

        p.ativa !== false || p === original
    );

    selecionada = {
        ...selecionada
    };

    // Recupera o vínculo original quando necessário.

    if (
        original &&
        iguais(selecionada.setor, original.setor)
    ) {

        if (original.setorAtivo === false) {

            selecionada.categoria = original.categoria;

            selecionada.subcategoria = original.subcategoria;

        } else if (

            original.categoriaAtiva === false &&

            iguais(
                selecionada.categoria,
                original.categoria
            )

        ) {

            selecionada.subcategoria = original.subcategoria;
        }
    }

    function atividade(item, id) {

        if (id === "setor") {

            return item.setorAtivo !== false;
        }

        if (id === "categoria") {

            return item.setorAtivo !== false &&
                item.categoriaAtiva !== false;
        }

        return item.ativa !== false;
    }

    function preencher(
        id,
        itens,
        valor,
        habilitado,
        novoPermitido,
        bloqueado = false
    ) {

        const campo = el(id);

        campo.replaceChildren();

        const mapa = new Map();

        for (const item of itens) {

            const nome = item[id];

            if (!nome) continue;

            const chave = normalizarTexto(nome);

            const anterior = mapa.get(chave);

            const ativo = atividade(item, id);

            if (!anterior || ativo && !anterior.ativo) {

                mapa.set(chave, {
                    nome,
                    ativo
                });
            }
        }

        const opcoes = [...mapa.values()].sort(

            (a, b) => a.nome.localeCompare(
                b.nome,
                "pt-BR"
            )
        );

        function opcao(v, texto) {

            const opt = document.createElement("option");

            opt.value = v;

            opt.textContent = texto;

            campo.appendChild(opt);
        }

        opcao(

            "",

            id === "subcategoria"

                ? "Sem subcategoria"

                : "Selecione"
        );

        opcoes.forEach(item =>

            opcao(

                item.nome,

                item.nome + (
                    item.ativo ? "" : " (inativo)"
                )
            )
        );

        if (

            habilitado &&

            novoPermitido &&

            !bloqueado

        ) {

            opcao(

                NOVO,

                "+ Cadastrar " + id
            );
        }

        const escolhido = opcoes.find(

            item => iguais(item.nome, valor)
        );

        campo.disabled = !habilitado || bloqueado;

        campo.setCustomValidity("");

        campo.value = habilitado && escolhido

            ? escolhido.nome

            : "";

        return campo.value;
    }

    const setor = preencher(

        "setor",

        registros,

        selecionada.setor,

        true,

        true
    );

    const categorias = registros.filter(

        p => iguais(p.setor, setor)
    );

    const setorAtivo = categorias.some(

        p => p.setorAtivo !== false
    );

    const categoria = preencher(

        "categoria",

        categorias,

        selecionada.categoria,

        Boolean(setor),

        setorAtivo,

        Boolean(setor) && !setorAtivo
    );

    const subcategorias = categorias.filter(

        p => iguais(p.categoria, categoria)
    );

    const categoriaAtiva =

        setorAtivo &&

        subcategorias.some(

            p => p.categoriaAtiva !== false
        );

    const subcategoria = preencher(

        "subcategoria",

        subcategorias,

        selecionada.subcategoria,

        Boolean(categoria),

        categoriaAtiva,

        Boolean(categoria) && !categoriaAtiva
    );

    classificacao = {

        setor,

        categoria,

        subcategoria

    };
}

// ========================================
// CADASTRO DIRETO DE CLASSIFICAÇÕES
// ========================================

function alterarClassificacao(id) {

    const anterior = {
        ...classificacao
    };

    const selecionada = {

        ...classificacao,

        [id]: el(id).value

    };

    if (id === "setor") {

        selecionada.categoria = "";

        selecionada.subcategoria = "";

    } else if (id === "categoria") {

        selecionada.subcategoria = "";
    }

    try {

        if (selecionada[id] === NOVO) {

            const nome = window.prompt(

                "Informe o nome do novo " + id + ":"
            );

            if (!nome?.trim()) {

                preencherClassificacao(anterior);

                return;
            }

            selecionada[id] = nome.trim();

            const item = adicionarClassificacao(

                selecionada.setor,

                selecionada.categoria,

                selecionada.subcategoria
            );

            Object.assign(selecionada, item);

            mostrarAviso(
                "Classificação cadastrada."
            );
        }

        preencherClassificacao(selecionada);

    } catch (erro) {

        preencherClassificacao(anterior);

        mostrarErro(erro.message);

    } finally {

        atualizarEstadoSalvamento();
    }
}

[
    "setor",
    "categoria",
    "subcategoria"
].forEach(id => {

    el(id).addEventListener("change", () => {

        alterarClassificacao(id);
    });
});

// ========================================
// VENDA ABAIXO DO CUSTO
// ========================================

function atualizarConfirmacaoPreco(custo, venda) {

    const aviso = el("avisoPreco");

    const confirmacao =
        el("confirmacaoPrecoAbaixoCusto");

    const checkbox =
        el("aceitarPrecoAbaixoCusto");

    const precosValidos =

        Number.isSafeInteger(custo) &&

        Number.isSafeInteger(venda) &&

        custo >= 0 &&

        venda > 0 &&

        el("custo").validity.valid &&

        el("venda").validity.valid;

    const abaixoDoCusto =
        precosValidos && venda < custo;

    const chave = abaixoDoCusto

        ? custo + ":" + venda

        : null;

    if (

        chave !== ultimaPrecificacaoConfirmacao ||

        !abaixoDoCusto

    ) {

        checkbox.checked = false;

        checkbox.setCustomValidity("");
    }

    ultimaPrecificacaoConfirmacao = chave;

    aviso.hidden = !abaixoDoCusto;

    confirmacao.hidden = !abaixoDoCusto;

    checkbox.disabled = !abaixoDoCusto;

    checkbox.required = abaixoDoCusto;

    if (abaixoDoCusto) {

        aviso.textContent =

            "Atenção: preço de venda abaixo do custo. Prejuízo bruto de " +

            moeda.format((custo - venda) / 100) +

            " por unidade de venda.";
    }
}

// ========================================
// INDICADORES
// ========================================

function atualizarIndicadores() {

    const custo = precoEmCentavos("custo");

    const venda = precoEmCentavos("venda");

    const validos =

        Number.isFinite(custo) &&

        Number.isFinite(venda);

    const lucro = venda - custo;

    el("resumoCusto").textContent =

        Number.isFinite(custo)

            ? moeda.format(custo / 100)

            : "—";

    el("resumoVenda").textContent =

        Number.isFinite(venda)

            ? moeda.format(venda / 100)

            : "—";

    el("resumoMargem").textContent =

        validos && venda > 0

            ? percentual.format(lucro / venda)

            : "—";

    el("resumoMarkup").textContent =

        validos && custo > 0

            ? percentual.format(lucro / custo)

            : "—";

    el("lucro").value =

        validos

            ? moeda.format(lucro / 100)

            : "";

    atualizarConfirmacaoPreco(custo, venda);
}

function atualizarTitulo() {

    el("tituloProduto").textContent = codigoAtual

        ? el("descricao").value.trim() || "Editar produto"

        : "Novo produto";

    document.title =

        "Gestão360 | " +

        el("tituloProduto").textContent;

    el("subtituloProduto").textContent =

        (

            codigoAtual

                ? "Código " + codigoAtual

                : "Novo cadastro"

        ) +

        " · Armazenamento demonstrativo local";

    el("rotuloEstoque").textContent =

        codigoAtual

            ? "Estoque atual"

            : "Estoque inicial";

    el("estoque").readOnly =
        Boolean(codigoAtual);
}

// ========================================
// HISTÓRICO DO PRODUTO
// ========================================

function atualizarHistorico() {

    const registros = produtoAtual?.historico || [];

    const corpo = el("historicoProduto");

    corpo.replaceChildren();

    el("historicoVazio").hidden =
        registros.length > 0;

    registros.forEach(registro => {

        const linha = document.createElement("tr");

        const formatarPreco = (anterior, atual) =>

            anterior !== null &&
            anterior !== atual

                ? moeda.format(anterior / 100) +
                    " → " +
                    moeda.format(atual / 100)

                : moeda.format(atual / 100);

        [

            dataHora.format(
                new Date(registro.data)
            ),

            registro.tipo + (

                registro.precoAbaixoCustoAutorizado === true

                    ? " · Venda abaixo do custo autorizada"

                    : ""
            ),

            formatarPreco(

                registro.custoAnterior,

                registro.custo
            ),

            formatarPreco(

                registro.vendaAnterior,

                registro.venda
            ),

            registro.classificacaoAnterior &&

            registro.classificacaoAnterior !==
                registro.classificacaoAtual

                ? registro.classificacaoAnterior +
                    " → " +
                    registro.classificacaoAtual

                : registro.classificacaoAtual || "—"

        ].forEach(valor => {

            const td = document.createElement("td");

            td.textContent = valor;

            linha.appendChild(td);
        });

        corpo.appendChild(linha);
    });
}

// ========================================
// DESCRIÇÃO COMERCIAL
// ========================================

function sugerirDescricaoComercial() {

    const descricao =
        el("descricao").value.trim();

    const marca =
        el("marca").value.trim();

    if (!descricao || !marca) {

        return descricao;
    }

    const nomeNormalizado =
        " " + normalizarTexto(descricao) + " ";

    const marcaNormalizada =
        " " + normalizarTexto(marca) + " ";

    return nomeNormalizado.includes(marcaNormalizada)

        ? descricao

        : descricao + " " + marca;
}

function atualizarDescricaoComercial() {

    if (!descricaoComercialManual) {

        el("descricaoComercial").value =
            sugerirDescricaoComercial();

        el("descricaoComercial").setCustomValidity("");
    }
}

// ========================================
// ESTOQUE E UNIDADES
// ========================================

function unidadePermiteFracao() {

    return ["KG", "L"].includes(

        el("unidade").value
    );
}

function atualizarPrecisaoQuantidades() {

    const passo = unidadePermiteFracao()

        ? "0.001"

        : "1";

    [

        "estoque",

        "minimo",

        "seguranca",

        "fatorConversao"

    ].forEach(id => {

        const campo = el(id);

        campo.step = passo;

        campo.min = id === "fatorConversao"

            ? passo

            : "0";

        campo.setCustomValidity("");
    });
}

function validarQuantidades() {

    const fracionada =
        unidadePermiteFracao();

    const unidade =
        el("unidade").value;

    const campos = [

        {

            id: "estoque",

            nome: "Estoque inicial",

            aba: "estoque"

        },

        {

            id: "minimo",

            nome: "Ponto de pedido",

            aba: "estoque"

        },

        {

            id: "seguranca",

            nome: "Estoque de segurança",

            aba: "estoque"

        }

    ];

    for (const item of campos) {

        const campo = el(item.id);

        if (

            item.id === "estoque" &&

            campo.readOnly

        ) continue;

        const valor = campo.valueAsNumber;

        const minimo = 0;

        const escala = fracionada

            ? 1000

            : 1;

        const escalado = valor * escala;

        const precisaoValida =

            Number.isSafeInteger(
                Math.round(escalado)
            ) &&

            Math.abs(
                escalado - Math.round(escalado)
            ) < 0.000001;

        let mensagem = "";

        if (

            !Number.isFinite(valor) ||

            valor < minimo

        ) {

            mensagem =

                item.nome +

                ": informe um valor maior ou igual a " +

                minimo.toLocaleString("pt-BR") +

                ".";

        } else if (

            !precisaoValida ||

            (!fracionada && !Number.isInteger(valor))

        ) {

            mensagem = item.nome + (

                fracionada

                    ? ": informe um valor com até três casas decimais."

                    : ": utilize somente números inteiros para a unidade " +
                        unidade + "."
            );
        }

        campo.setCustomValidity(mensagem);

        if (mensagem) {

            abrirAba(item.aba);

            mostrarErro(mensagem);

            campo.focus();

            campo.reportValidity();

            return false;
        }
    }

    return true;
}

// ========================================
// PREENCHIMENTO DO FORMULÁRIO
// ========================================

function preencherFormulario(
    produto = {},
    duplicar = false
) {

    codigoAtual = duplicar

        ? null

        : produto.codigo || null;

    produtoAtual = codigoAtual

        ? produto

        : null;

    // Recupera todos os campos, inclusive EAN e PLU.

    camposTexto.forEach(id => {

        el(id).value = produto[id] ?? "";
    });

    descricaoComercialManual = Boolean(

        produto.descricaoComercial && (

            codigoAtual ||

            produto.descricaoComercial !==
                sugerirDescricaoComercial()
        )
    );

    atualizarDescricaoComercial();

    preencherClassificacao(produto);

    el("codigo").value =
        codigoAtual || proximoCodigo();

    el("unidade").value =
        produto.unidade || "UN";

    el("situacao").value =

        produto.ativo === false

            ? "inativo"

            : "ativo";

    el("custo").value =

        !Number.isFinite(produto.custo)

            ? ""

            : (produto.custo / 100).toFixed(2);

    el("venda").value =

        !Number.isFinite(produto.venda)

            ? ""

            : (produto.venda / 100).toFixed(2);

    el("estoque").value =

        codigoAtual

            ? produto.estoque

            : 0;

    el("minimo").value =

        Number.isFinite(produto.minimo)

            ? produto.minimo

            : 0;

    el("seguranca").value =

        Number.isFinite(produto.seguranca)

            ? produto.seguranca

            : 0;

    el("controlaLote").checked =
        Boolean(produto.controlaLote);

    el("controlaValidade").checked =
        Boolean(produto.controlaValidade);

    el("fatorConversao").value =

        Number.isFinite(produto.fatorConversao)

            ? produto.fatorConversao

            : 1;

    el("outrosFornecedores").value =

        Array.isArray(produto.outrosFornecedores)

            ? produto.outrosFornecedores.join("\n")

            : String(produto.outrosFornecedores || "");

    editorFornecedores.preencher(
        produto,
        duplicar
    );

    // A duplicação não deve copiar os identificadores comerciais.

    if (duplicar) {

        el("ean").value = "";

        el("codigoVenda").value = "";
    }

    el("ean").setCustomValidity("");

    el("codigoVenda").setCustomValidity("");

    atualizarPrecisaoQuantidades();

    sincronizarAcrescimo();

    atualizarTitulo();

    ultimaPrecificacaoConfirmacao = null;

    el("aceitarPrecoAbaixoCusto").checked = false;

    el("aceitarPrecoAbaixoCusto").setCustomValidity("");

    atualizarIndicadores();

    if (

        codigoAtual &&

        !duplicar &&

        produto.precoAbaixoCustoAutorizado === true &&

        !el("confirmacaoPrecoAbaixoCusto").hidden

    ) {

        el("aceitarPrecoAbaixoCusto").checked = true;
    }

    atualizarHistorico();
}

// ========================================
// COLETA DOS DADOS
// ========================================

function obterDadosFormulario() {

    const dados = Object.fromEntries(

        camposTexto.map(id => [

            id,

            el(id).value.trim()
        ])
    );

    return {

        ...dados,

        ativo:
            el("situacao").value === "ativo",

        custo:
            precoEmCentavos("custo"),

        venda:
            precoEmCentavos("venda"),

        precoAbaixoCustoAutorizado:

            precoEmCentavos("venda") <
                precoEmCentavos("custo") &&

            el("aceitarPrecoAbaixoCusto").checked &&

            !el("aceitarPrecoAbaixoCusto").disabled,

        estoque:
            el("estoque").valueAsNumber,

        minimo:
            el("minimo").valueAsNumber,

        seguranca:
            el("seguranca").valueAsNumber,

        controlaLote:
            el("controlaLote").checked,

        controlaValidade:
            el("controlaValidade").checked,

        ...editorFornecedores.dados()

    };
}

// ========================================
// VALIDAÇÃO DO FORMULÁRIO
// ========================================

function validarFormulario() {

    atualizarIndicadores();

    // Validação do código de venda.

    const plu = el("codigoVenda");

    const mensagemPlu =

        plu.value && !/^\d{1,12}$/.test(plu.value)

            ? "O código de venda (PLU) deve conter de 1 a 12 dígitos."

            : "";

    plu.setCustomValidity(mensagemPlu);

    if (mensagemPlu) {

        abrirAba("geral");

        mostrarErro(mensagemPlu);

        plu.focus();

        plu.reportValidity();

        return false;
    }

    // Validação da descrição comercial.

    const descricaoComercial =
        el("descricaoComercial");

    const comercialVazia =
        !descricaoComercial.value.trim();

    descricaoComercial.setCustomValidity(

        comercialVazia

            ? "Informe a descrição comercial do produto."

            : ""
    );

    if (comercialVazia) {

        abrirAba("geral");

        mostrarErro(

            "Informe a descrição comercial para salvar o produto. Ela será utilizada nas etiquetas e no PDV."
        );

        descricaoComercial.focus();

        descricaoComercial.reportValidity();

        return false;
    }

    if (!validarQuantidades()) return false;

    if (!editorFornecedores.validar()) return false;

    ["descricao"].forEach(id => {

        const campo = el(id);

        campo.setCustomValidity(

            campo.value.trim()

                ? ""

                : "Preencha este campo."
        );
    });

    const invalido = [

        ...form.querySelectorAll("input, select, textarea")

    ].find(campo =>

        !campo.checkValidity()
    );

    if (invalido) {

        abrirAba(

            invalido.closest("[data-secao]")
                .dataset.secao
        );

        if (
            invalido.id === "aceitarPrecoAbaixoCusto"
        ) {

            mostrarErro(

                "Confirme que está ciente do prejuízo antes de salvar o produto."
            );

            invalido.focus();
        }

        invalido.reportValidity();

        return false;
    }

    return true;
}

// ========================================
// EVENTOS DO FORMULÁRIO
// ========================================

form.addEventListener("input", evento => {

    evento.target.setCustomValidity?.("");

    mostrarErro("");

    if (
        evento.target.id === "descricaoComercial"
    ) {

        descricaoComercialManual = true;

    } else if (

        evento.target.id === "descricao" ||

        evento.target.id === "marca"

    ) {

        atualizarDescricaoComercial();
    }

    if (evento.target.id === "unidade") {

        atualizarPrecisaoQuantidades();

        editorFornecedores.alterarUnidade();
    }

    if (evento.target.id === "venda") {

        sincronizarAcrescimo();

    } else if (

        evento.target.id === "percentualDesejado"

    ) {

        aplicarAcrescimoDesejado();

    } else if (

        evento.target.id === "custo"

    ) {

        if (modoPrecificacao === "acrescimo") {

            aplicarAcrescimoDesejado();

        } else {

            sincronizarAcrescimo();
        }
    }

    atualizarIndicadores();

    atualizarTitulo();

    atualizarEstadoSalvamento();
});

form.addEventListener("change", evento => {

    if (evento?.target?.id === "unidade") {

        atualizarPrecisaoQuantidades();

        editorFornecedores.alterarUnidade();
    }

    atualizarEstadoSalvamento();
});

// ========================================
// SALVAMENTO DO PRODUTO
// ========================================

form.addEventListener("submit", evento => {

    evento.preventDefault();

    if (

        estadoInicial === null ||

        form.hidden

    ) return;

    atualizarEstadoSalvamento();

    if (codigoAtual && !alterado) return;

    mostrarErro("");

    if (!validarFormulario()) return;

    try {

        const dados = obterDadosFormulario();

        const registros = listarProdutos();

        // ========================================
        // DUPLICIDADE E CONFLITO ENTRE EAN E PLU
        // ========================================

        const outros = registros.filter(p =>

            p.codigo !== codigoAtual
        );

        const chave = valor =>

            String(valor ?? "").trim().toUpperCase();

        const verificacoes = [

            // Verifica se o EAN pertence a outro produto.

            {

                id: "ean",

                conflito: dados.ean && outros.some(p =>

                    chave(p.ean) === chave(dados.ean)
                ),

                mensagem:
                    "Este código de barras já está cadastrado em outro produto."

            },

            // Verifica se o PLU pertence a outro produto.

            {

                id: "codigoVenda",

                conflito: dados.codigoVenda && outros.some(p =>

                    chave(p.codigoVenda) === chave(dados.codigoVenda)
                ),

                mensagem:
                    "Este código de venda (PLU) já está cadastrado em outro produto."

            },

            // Impede que um EAN seja igual ao PLU de outro produto.

            {

                id: "ean",

                conflito: dados.ean && outros.some(p =>

                    chave(p.codigoVenda) === chave(dados.ean)
                ),

                mensagem:
                    "Este código de barras já é usado como código de venda de outro produto."

            },

            // Impede que um PLU seja igual ao EAN de outro produto.

            {

                id: "codigoVenda",

                conflito: dados.codigoVenda && outros.some(p =>

                    chave(p.ean) === chave(dados.codigoVenda)
                ),

                mensagem:
                    "Este código de venda já é usado como código de barras de outro produto."

            }

        ];

        const conflito = verificacoes.find(v =>
            v.conflito
        );

        if (conflito) {

            abrirAba("geral");

            mostrarErro(conflito.mensagem);

            el(conflito.id).focus();

            return;
        }

        // DUPLICIDADE DE DESCRIÇÃO

        const nomeDuplicado = registros.some(p =>

            p.codigo !== codigoAtual &&

            normalizarTexto(p.descricao) ===
                normalizarTexto(dados.descricao)
        );

        if (

            nomeDuplicado &&

            !window.confirm(

                "Já existe um produto com essa descrição. Deseja salvar mesmo assim?"
            )

        ) return;

        // ALTERAÇÃO DE CLASSIFICAÇÃO

        if (

            produtoAtual &&

            descreverClassificacao(produtoAtual) !==
                descreverClassificacao(dados) &&

            !window.confirm(

                "Confirma a alteração da classificação do produto?"
            )

        ) return;

        const novo = !codigoAtual;

        const produto = gravarProduto(

            dados,

            codigoAtual
        );

        codigoAtual = produto.codigo;

        produtoAtual = produto;

        preencherFormulario(produto);

        registrarEstadoFormulario();

        history.replaceState(

            null,

            "",

            "ficha-produto.html?id=" +

                encodeURIComponent(produto.codigo)
        );

        mostrarAviso(

            novo

                ? "Produto cadastrado com sucesso!"

                : "Alterações salvas com sucesso!"
        );

    } catch (erro) {

        mostrarErro(erro.message);
    }
});

// ========================================
// NOVO PRODUTO SEM LIMPAR DADOS
// ========================================

el("novoSemLimpar").addEventListener("click", () => {

    try {

        if (!window.confirm(

            "Criar um novo cadastro mantendo os dados atuais, sem copiar código interno, código de barras, código de venda (PLU), estoque ou histórico?"

        )) return;

        editorFornecedores.prepararDuplicacao();

        const dados = obterDadosFormulario();

        dados.pendenciasFornecedores =
            editorFornecedores.obterPendencias();

        preencherFormulario(dados, true);

        registrarEstadoFormulario(true);

        history.replaceState(

            null,

            "",

            "ficha-produto.html"
        );

        mostrarErro("");

        abrirAba("geral");

        el("descricao").focus();

    } catch (erro) {

        mostrarErro(erro.message);
    }
});

// ========================================
// IMPRESSÃO DE ETIQUETAS
// ========================================

el("imprimirEtiqueta").addEventListener("click", () => {

    mostrarAviso(

        "A impressão de etiquetas será implementada em uma etapa própria."
    );
});

// ========================================
// PROTEÇÃO CONTRA PERDA DE ALTERAÇÕES
// ========================================

window.addEventListener("beforeunload", evento => {

    if (

        estadoInicial !== null &&

        (

            cadastroDuplicado ||

            capturarEstadoFormulario() !== estadoInicial
        )

    ) {

        evento.preventDefault();

        evento.returnValue = "";
    }
});

// ========================================
// MENU LATERAL
// ========================================

const sidebar = el("sidebar");

const botaoMenu = el("botaoMenu");

const telaMobile = window.matchMedia(

    "(max-width: 900px)"
);

function atualizarMenu() {

    botaoMenu.setAttribute(

        "aria-expanded",

        String(

            telaMobile.matches

                ? sidebar.classList.contains("aberta")

                : !document.body.classList.contains(
                    "menu-recolhido"
                )
        )
    );
}

botaoMenu.setAttribute(

    "aria-controls",

    "sidebar"
);

botaoMenu.addEventListener("click", () => {

    if (telaMobile.matches) {

        sidebar.classList.toggle("aberta");

    } else {

        document.body.classList.toggle(
            "menu-recolhido"
        );
    }

    atualizarMenu();
});

telaMobile.addEventListener("change", () => {

    sidebar.classList.remove("aberta");

    document.body.classList.remove(
        "menu-recolhido"
    );

    atualizarMenu();
});

document.addEventListener("click", evento => {

    if (

        telaMobile.matches &&

        !sidebar.contains(evento.target) &&

        !botaoMenu.contains(evento.target)

    ) {

        sidebar.classList.remove("aberta");

        atualizarMenu();
    }

    const botao = evento.target.closest("[data-modulo]");

    if (botao) {

        mostrarAviso(

            botao.textContent.trim() +

            ": módulo em desenvolvimento."
        );
    }
});

document.addEventListener("keydown", evento => {

    if (

        evento.key === "Escape" &&

        sidebar.classList.contains("aberta")

    ) {

        sidebar.classList.remove("aberta");

        atualizarMenu();

        botaoMenu.focus();
    }
});

// ========================================
// PERFIL
// ========================================

el("botaoPerfil").addEventListener("click", () => {

    mostrarAviso(

        "O perfil será disponibilizado junto ao módulo de usuários."
    );
});

// ========================================
// NOTIFICAÇÕES
// ========================================

function atualizarNotificacoes() {

    const ids = [

        "financeiro:boletos vencidos",

        "estoque:estoque critico",

        "financeiro:vencimentos hoje",

        "fiscal:pendencias fiscais",

        "estoque:produtos proximos ao vencimento"

    ];

    let lidas = [];

    try {

        const salvas = JSON.parse(

            localStorage.getItem(
                "gestao360-notificacoes-lidas"
            )
        );

        if (Array.isArray(salvas)) {

            lidas = salvas;
        }

    } catch {}

    const quantidade = ids.filter(

        id => !lidas.includes(id)

    ).length;

    el("contadorNotificacoes").textContent =
        quantidade;

    el("contadorNotificacoes").hidden =
        quantidade === 0;
}

// ========================================
// INICIALIZAÇÃO DA PÁGINA
// ========================================

try {

    const id =

        params.get("id") ||

        params.get("duplicar");

    const produto = id

        ? buscarProduto(id)

        : null;

    if (id && !produto) {

        throw new Error(

            "Produto não encontrado. Volte à listagem."
        );
    }

    const duplicado =

        params.has("duplicar") &&

        !params.has("id");

    preencherFormulario(

        produto || {},

        duplicado
    );

    abrirAba(

        params.get("aba") || "geral"
    );

    registrarEstadoFormulario(duplicado);

} catch (erro) {

    mostrarErro(erro.message);

    form.hidden = true;

    el("salvarProduto").disabled = true;

    el("novoSemLimpar").disabled = true;
}

atualizarMenu();

atualizarNotificacoes();