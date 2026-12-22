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

const el = id => document.getElementById(id);
const form = el("formProduto");
const params = new URLSearchParams(window.location.search);
const moeda = new Intl.NumberFormat("pt-BR", { style: "currency", currency: "BRL" });
const percentual = new Intl.NumberFormat("pt-BR", {
    style: "percent", minimumFractionDigits: 1, maximumFractionDigits: 1
});
const dataHora = new Intl.DateTimeFormat("pt-BR", {
    dateStyle: "short", timeStyle: "short"
});

const camposTexto = [
    "ean", "descricao", "setor", "categoria", "subcategoria", "marca", "descricaoComercial", "unidade",
    "fornecedor", "unidadeCompra", "ncm", "cest", "cfop", "cst"
];

let codigoAtual = null;
let produtoAtual = null;
let alterado = false;
let estadoInicial = null;
let cadastroDuplicado = false;
let tempoAviso;
let modoPrecificacao = "manual";
let descricaoComercialManual = false;
let classificacao = { setor: "", categoria: "", subcategoria: "" };
const NOVO = "__novo__";

function capturarEstadoFormulario() {
    const campos = [
        ...camposTexto, "situacao", "custo", "venda", "percentualDesejado",
        "estoque", "minimo", "seguranca", "fatorConversao", "outrosFornecedores"
    ];

    return JSON.stringify([
        ...campos.map(id => [
            String(el(id).value ?? ""),
            Boolean(el(id).validity?.badInput)
        ]),
        Boolean(el("controlaLote").checked),
        Boolean(el("controlaValidade").checked)
    ]);
}

function atualizarEstadoSalvamento() {
    if (estadoInicial === null) return;

    alterado = cadastroDuplicado || capturarEstadoFormulario() !== estadoInicial;

    const botao = el("salvarProduto");
    const estado = alterado ? "pendente" : codigoAtual ? "salvo" : "novo";

    botao.dataset.estado = estado;
    botao.disabled = estado === "salvo";

    if (estado === "salvo") {
        botao.innerHTML = '<i class="bi bi-check-circle-fill" aria-hidden="true"></i> Produto salvo';
        botao.title = "Todas as alterações estão salvas.";
    } else if (estado === "pendente") {
        botao.innerHTML = codigoAtual
            ? '<i class="bi bi-pencil-square" aria-hidden="true"></i> Salvar alterações'
            : '<i class="bi bi-floppy" aria-hidden="true"></i> Salvar produto';
        botao.title = "Existem alterações ainda não salvas.";
    } else {
        botao.innerHTML = '<i class="bi bi-check-lg" aria-hidden="true"></i> Salvar produto';
        botao.title = "Salvar o novo cadastro.";
    }
}

function registrarEstadoFormulario(duplicado = false) {
    cadastroDuplicado = duplicado;
    estadoInicial = capturarEstadoFormulario();
    atualizarEstadoSalvamento();
}

function mostrarAviso(mensagem) {
    const aviso = el("avisoSistema");
    aviso.textContent = mensagem;
    aviso.hidden = false;
    clearTimeout(tempoAviso);
    tempoAviso = setTimeout(() => { aviso.hidden = true; }, 3500);
}

function mostrarErro(mensagem) {
    el("erroProduto").textContent = mensagem;
    el("erroProduto").hidden = !mensagem;
}

function abrirAba(nome) {
    const abas = [...document.querySelectorAll("[data-aba]")];
    if (!abas.some(aba => aba.dataset.aba === nome)) nome = "geral";

    abas.forEach(aba => {
        const ativa = aba.dataset.aba === nome;
        aba.classList.toggle("ativa", ativa);
        aba.setAttribute("aria-current", ativa ? "true" : "false");
    });

    document.querySelectorAll("[data-secao]").forEach(secao => {
        secao.hidden = secao.dataset.secao !== nome;
    });
}

document.querySelectorAll("[data-aba]").forEach(aba => {
    aba.addEventListener("click", () => abrirAba(aba.dataset.aba));
});

function precoEmCentavos(id) {
    return Math.round(el(id).valueAsNumber * 100);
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
        Number.isFinite(custo) && custo > 0 && Number.isFinite(venda) && venda > 0
            ? ((venda - custo) / custo * 100).toFixed(2)
            : "";
}

function aplicarAcrescimoDesejado() {
    const campo = el("percentualDesejado");
    const erro = el("erroCalculo");
    limparErroCalculo();
    modoPrecificacao = "acrescimo";

    if (campo.validity?.badInput) {
        campo.setCustomValidity("Informe um percentual numérico.");
    } else if (campo.value === "") {
        modoPrecificacao = "manual";
        return;
    }

    try {
        if (!campo.checkValidity()) {
            throw new Error("Informe um percentual com até duas casas decimais.");
        }

        const preco = calcularPrecoVenda(precoEmCentavos("custo"), campo.valueAsNumber);
        el("venda").value = (preco / 100).toFixed(2);
    } catch (e) {
        campo.setCustomValidity(e.message);
        erro.textContent = e.message;
        erro.hidden = false;
    }
}

function preencherClassificacao(selecionada = {}) {
    const registros = listarClassificacoes();

    function preencher(id, valores, valor, habilitado) {
        const campo = el(id);
        campo.replaceChildren();

        const opcoes = [...new Set(valores.filter(Boolean))]
            .sort((a, b) => a.localeCompare(b, "pt-BR"));

        function opcao(v, texto) {
            const opt = document.createElement("option");
            opt.value = v;
            opt.textContent = texto;
            campo.appendChild(opt);
        }

        opcao("", id === "subcategoria" ? "Sem subcategoria" : "Selecione");
        opcoes.forEach(v => opcao(v, v));
        if (habilitado) opcao(NOVO, "+ Cadastrar " + id);

        campo.disabled = !habilitado;
        campo.value = habilitado && opcoes.includes(valor) ? valor : "";
        return campo.value;
    }

    const setor = preencher("setor", registros.map(p => p.setor), selecionada.setor, true);
    const categorias = registros.filter(p => p.setor === setor);
    const categoria = preencher("categoria", categorias.map(p => p.categoria), selecionada.categoria, Boolean(setor));
    const subcategorias = categorias.filter(p => p.categoria === categoria);
    const subcategoria = preencher("subcategoria", subcategorias.map(p => p.subcategoria), selecionada.subcategoria, Boolean(categoria));

    classificacao = { setor, categoria, subcategoria };
}

function alterarClassificacao(id) {
    const anterior = { ...classificacao };
    const selecionada = { ...classificacao, [id]: el(id).value };

    if (id === "setor") {
        selecionada.categoria = "";
        selecionada.subcategoria = "";
    } else if (id === "categoria") {
        selecionada.subcategoria = "";
    }

    try {
        if (selecionada[id] === NOVO) {
            const nome = window.prompt("Informe o nome do novo " + id + ":");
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
            mostrarAviso("Classificação cadastrada.");
        }

        preencherClassificacao(selecionada);
    } catch (erro) {
        preencherClassificacao(anterior);
        mostrarErro(erro.message);
    } finally {
        atualizarEstadoSalvamento();
    }
}

["setor", "categoria", "subcategoria"].forEach(id => {
    el(id).addEventListener("change", () => alterarClassificacao(id));
});

function atualizarIndicadores() {
    const custo = precoEmCentavos("custo");
    const venda = precoEmCentavos("venda");
    const validos = Number.isFinite(custo) && Number.isFinite(venda);
    const lucro = venda - custo;

    el("resumoCusto").textContent = Number.isFinite(custo) ? moeda.format(custo / 100) : "—";
    el("resumoVenda").textContent = Number.isFinite(venda) ? moeda.format(venda / 100) : "—";
    el("resumoMargem").textContent = validos && venda > 0 ? percentual.format(lucro / venda) : "—";
    el("resumoMarkup").textContent = validos && custo > 0 ? percentual.format(lucro / custo) : "—";
    el("lucro").value = validos ? moeda.format(lucro / 100) : "";
    el("avisoPreco").hidden = !validos || venda >= custo;
}

function atualizarTitulo() {
    el("tituloProduto").textContent = codigoAtual
        ? el("descricao").value.trim() || "Editar produto"
        : "Novo produto";
    document.title = "Gestão360 | " + el("tituloProduto").textContent;
    el("subtituloProduto").textContent =
        (codigoAtual ? "Código " + codigoAtual : "Novo cadastro") +
        " · Armazenamento demonstrativo local";
    el("rotuloEstoque").textContent = codigoAtual ? "Estoque atual" : "Estoque inicial";
    el("estoque").readOnly = Boolean(codigoAtual);
}

function atualizarHistorico() {
    const registros = produtoAtual?.historico || [];
    const corpo = el("historicoProduto");
    corpo.replaceChildren();
    el("historicoVazio").hidden = registros.length > 0;

    registros.forEach(registro => {
        const linha = document.createElement("tr");

        const formatarPreco = (anterior, atual) =>
            anterior !== null && anterior !== atual
                ? moeda.format(anterior / 100) + " → " + moeda.format(atual / 100)
                : moeda.format(atual / 100);

        [
            dataHora.format(new Date(registro.data)),
            registro.tipo,
            formatarPreco(registro.custoAnterior, registro.custo),
            formatarPreco(registro.vendaAnterior, registro.venda),
            registro.classificacaoAnterior && registro.classificacaoAnterior !== registro.classificacaoAtual
                ? registro.classificacaoAnterior + " → " + registro.classificacaoAtual
                : registro.classificacaoAtual || "—"
        ].forEach(valor => {
            const td = document.createElement("td");
            td.textContent = valor;
            linha.appendChild(td);
        });

        corpo.appendChild(linha);
    });
}

function preencherSugestoes(id, chave) {
    const valores = [...new Set(listarProdutos().map(p => p[chave]).filter(Boolean))];
    const lista = el(id);
    lista.replaceChildren();
    valores.sort((a, b) => a.localeCompare(b, "pt-BR")).forEach(valor => {
        const opcao = document.createElement("option");
        opcao.value = valor;
        lista.appendChild(opcao);
    });
}

function sugerirDescricaoComercial() {
    const descricao = el("descricao").value.trim();
    const marca = el("marca").value.trim();
    if (!descricao || !marca) return descricao;

    const nomeNormalizado = " " + normalizarTexto(descricao) + " ";
    const marcaNormalizada = " " + normalizarTexto(marca) + " ";

    return nomeNormalizado.includes(marcaNormalizada)
        ? descricao : descricao + " " + marca;
}

function atualizarDescricaoComercial() {
    if (!descricaoComercialManual) {
        el("descricaoComercial").value = sugerirDescricaoComercial();
        el("descricaoComercial").setCustomValidity("");
    }
}

function unidadePermiteFracao() {
    return ["KG", "L"].includes(el("unidade").value);
}

function atualizarPrecisaoQuantidades() {
    const passo = unidadePermiteFracao() ? "0.001" : "1";

    ["estoque", "minimo", "seguranca", "fatorConversao"].forEach(id => {
        const campo = el(id);
        campo.step = passo;
        campo.min = id === "fatorConversao" ? passo : "0";
        campo.setCustomValidity("");
    });
}

function validarQuantidades() {
    const fracionada = unidadePermiteFracao();
    const unidade = el("unidade").value;
    const campos = [
        { id: "estoque", nome: "Estoque inicial", aba: "estoque" },
        { id: "minimo", nome: "Ponto de pedido", aba: "estoque" },
        { id: "seguranca", nome: "Estoque de segurança", aba: "estoque" },
        { id: "fatorConversao", nome: "Fator de conversão", aba: "fornecedores" }
    ];

    for (const item of campos) {
        const campo = el(item.id);
        if (item.id === "estoque" && campo.readOnly) continue;

        const valor = campo.valueAsNumber;
        const minimo = item.id === "fatorConversao" ? (fracionada ? 0.001 : 1) : 0;
        const escala = fracionada ? 1000 : 1;
        const escalado = valor * escala;
        const precisaoValida = Number.isSafeInteger(Math.round(escalado)) &&
            Math.abs(escalado - Math.round(escalado)) < 0.000001;

        let mensagem = "";

        if (!Number.isFinite(valor) || valor < minimo) {
            mensagem = item.nome + ": informe um valor maior ou igual a " +
                minimo.toLocaleString("pt-BR") + ".";
        } else if (!precisaoValida || (!fracionada && !Number.isInteger(valor))) {
            mensagem = item.nome + (fracionada
                ? ": informe um valor com até três casas decimais."
                : ": utilize somente números inteiros para a unidade " + unidade + ".");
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

function preencherFormulario(produto = {}, duplicar = false) {
    codigoAtual = duplicar ? null : produto.codigo || null;
    produtoAtual = codigoAtual ? produto : null;

    camposTexto.forEach(id => { el(id).value = produto[id] ?? ""; });
    descricaoComercialManual = Boolean(codigoAtual || (
        produto.descricaoComercial &&
        produto.descricaoComercial !== sugerirDescricaoComercial()
    ));
    atualizarDescricaoComercial();
    preencherClassificacao(produto);

    el("codigo").value = codigoAtual || proximoCodigo();
    el("unidade").value = produto.unidade || "UN";
    el("situacao").value = produto.ativo === false ? "inativo" : "ativo";
    el("custo").value = !Number.isFinite(produto.custo) ? "" : (produto.custo / 100).toFixed(2);
    el("venda").value = !Number.isFinite(produto.venda) ? "" : (produto.venda / 100).toFixed(2);

    el("estoque").value = codigoAtual ? produto.estoque : 0;
    el("minimo").value = Number.isFinite(produto.minimo) ? produto.minimo : 0;
    el("seguranca").value = Number.isFinite(produto.seguranca) ? produto.seguranca : 0;
    el("controlaLote").checked = Boolean(produto.controlaLote);
    el("controlaValidade").checked = Boolean(produto.controlaValidade);
    el("fatorConversao").value = Number.isFinite(produto.fatorConversao) ? produto.fatorConversao : 1;
    el("outrosFornecedores").value = (produto.outrosFornecedores || []).join("\n");

    if (duplicar) el("ean").value = "";

    atualizarPrecisaoQuantidades();
    sincronizarAcrescimo();
    atualizarTitulo();
    atualizarIndicadores();
    atualizarHistorico();
}

function obterDadosFormulario() {
    const dados = Object.fromEntries(camposTexto.map(id => [id, el(id).value.trim()]));
    return {
        ...dados,
        ativo: el("situacao").value === "ativo",
        custo: precoEmCentavos("custo"),
        venda: precoEmCentavos("venda"),
        estoque: el("estoque").valueAsNumber,
        minimo: el("minimo").valueAsNumber,
        seguranca: el("seguranca").valueAsNumber,
        controlaLote: el("controlaLote").checked,
        controlaValidade: el("controlaValidade").checked,
        fatorConversao: el("fatorConversao").valueAsNumber,
        outrosFornecedores: [...new Set(el("outrosFornecedores").value
            .split("\n").map(s => s.trim()).filter(Boolean))]
    };
}

function validarFormulario() {
    const descricaoComercial = el("descricaoComercial");
    const comercialVazia = !descricaoComercial.value.trim();

    descricaoComercial.setCustomValidity(
        comercialVazia ? "Informe a descrição comercial do produto." : ""
    );

    if (comercialVazia) {
        abrirAba("geral");
        mostrarErro("Informe a descrição comercial para salvar o produto. Ela será utilizada nas etiquetas e no PDV.");
        descricaoComercial.focus();
        descricaoComercial.reportValidity();
        return false;
    }

    if (!validarQuantidades()) return false;

    ["descricao", "fornecedor"].forEach(id => {
        const campo = el(id);
        campo.setCustomValidity(campo.value.trim() ? "" : "Preencha este campo.");
    });

    const invalido = [...form.querySelectorAll("input, select, textarea")]
        .find(campo => !campo.checkValidity());

    if (invalido) {
        abrirAba(invalido.closest("[data-secao]").dataset.secao);
        invalido.reportValidity();
        return false;
    }
    return true;
}

form.addEventListener("input", evento => {
    evento.target.setCustomValidity?.("");
    mostrarErro("");

    if (evento.target.id === "descricaoComercial") {
        descricaoComercialManual = true;
    } else if (evento.target.id === "descricao" || evento.target.id === "marca") {
        atualizarDescricaoComercial();
    }

    if (evento.target.id === "unidade") {
        atualizarPrecisaoQuantidades();
    }

    if (evento.target.id === "venda") {
        sincronizarAcrescimo();
    } else if (evento.target.id === "percentualDesejado") {
        aplicarAcrescimoDesejado();
    } else if (evento.target.id === "custo") {
        if (modoPrecificacao === "acrescimo") aplicarAcrescimoDesejado();
        else sincronizarAcrescimo();
    }

    atualizarIndicadores();
    atualizarTitulo();
    atualizarEstadoSalvamento();
});

form.addEventListener("change", evento => {
    if (evento?.target?.id === "unidade") {
        atualizarPrecisaoQuantidades();
    }
    atualizarEstadoSalvamento();
});

form.addEventListener("submit", evento => {
    evento.preventDefault();
    if (estadoInicial === null || form.hidden) return;

    atualizarEstadoSalvamento();
    if (codigoAtual && !alterado) return;

    mostrarErro("");
    if (!validarFormulario()) return;

    try {
        const dados = obterDadosFormulario();
        const registros = listarProdutos();

        if (dados.ean && registros.some(p =>
            p.codigo !== codigoAtual && String(p.ean || "").toUpperCase() === dados.ean.toUpperCase())) {
            abrirAba("geral");
            el("ean").focus();
            mostrarErro("Este código de barras já está cadastrado em outro produto.");
            return;
        }

        const nomeDuplicado = registros.some(p =>
            p.codigo !== codigoAtual &&
            normalizarTexto(p.descricao) === normalizarTexto(dados.descricao));

        if (nomeDuplicado && !window.confirm("Já existe um produto com essa descrição. Deseja salvar mesmo assim?")) return;

        if (dados.venda < dados.custo &&
            !window.confirm("O preço de venda está abaixo do custo. Confirma o salvamento?")) return;

        if (produtoAtual && descreverClassificacao(produtoAtual) !== descreverClassificacao(dados) &&
            !window.confirm("Confirma a alteração da classificação do produto?")) return;

        const novo = !codigoAtual;
        const produto = gravarProduto(dados, codigoAtual);

        codigoAtual = produto.codigo;
        produtoAtual = produto;

        preencherFormulario(produto);
        registrarEstadoFormulario();
        preencherSugestoes("fornecedores", "fornecedor");

        history.replaceState(null, "", "ficha-produto.html?id=" + encodeURIComponent(produto.codigo));

        mostrarAviso(novo ? "Produto cadastrado com sucesso!" : "Alterações salvas com sucesso!");
    } catch (erro) {
        mostrarErro(erro.message);
    }
});

el("novoSemLimpar").addEventListener("click", () => {
    try {
        if (!window.confirm("Criar um novo cadastro mantendo os dados atuais, sem copiar código, código de barras, estoque ou histórico?")) return;
        preencherFormulario(obterDadosFormulario(), true);
        registrarEstadoFormulario(true);
        history.replaceState(null, "", "ficha-produto.html");
        mostrarErro("");
        abrirAba("geral");
        el("descricao").focus();
    } catch (erro) {
        mostrarErro(erro.message);
    }
});

el("imprimirEtiqueta").addEventListener("click", () => {
    mostrarAviso("A impressão de etiquetas será implementada em uma etapa própria.");
});

window.addEventListener("beforeunload", evento => {
    if (alterado) {
        evento.preventDefault();
        evento.returnValue = "";
    }
});

const sidebar = el("sidebar");
const botaoMenu = el("botaoMenu");
const telaMobile = window.matchMedia("(max-width: 900px)");

function atualizarMenu() {
    botaoMenu.setAttribute("aria-expanded", String(telaMobile.matches
        ? sidebar.classList.contains("aberta")
        : !document.body.classList.contains("menu-recolhido")));
}

botaoMenu.setAttribute("aria-controls", "sidebar");
botaoMenu.addEventListener("click", () => {
    if (telaMobile.matches) sidebar.classList.toggle("aberta");
    else document.body.classList.toggle("menu-recolhido");
    atualizarMenu();
});
telaMobile.addEventListener("change", () => {
    sidebar.classList.remove("aberta");
    document.body.classList.remove("menu-recolhido");
    atualizarMenu();
});
document.addEventListener("click", evento => {
    if (telaMobile.matches && !sidebar.contains(evento.target) && !botaoMenu.contains(evento.target)) {
        sidebar.classList.remove("aberta");
        atualizarMenu();
    }
    const botao = evento.target.closest("[data-modulo]");
    if (botao) mostrarAviso(botao.textContent.trim() + ": módulo em desenvolvimento.");
});
document.addEventListener("keydown", evento => {
    if (evento.key === "Escape" && sidebar.classList.contains("aberta")) {
        sidebar.classList.remove("aberta");
        atualizarMenu();
        botaoMenu.focus();
    }
});
el("botaoPerfil").addEventListener("click", () => {
    mostrarAviso("O perfil será disponibilizado junto ao módulo de usuários.");
});

function atualizarNotificacoes() {
    const ids = [
        "financeiro:boletos vencidos", "estoque:estoque critico",
        "financeiro:vencimentos hoje", "fiscal:pendencias fiscais",
        "estoque:produtos proximos ao vencimento"
    ];
    let lidas = [];
    try {
        const salvas = JSON.parse(localStorage.getItem("gestao360-notificacoes-lidas"));
        if (Array.isArray(salvas)) lidas = salvas;
    } catch {}
    const quantidade = ids.filter(id => !lidas.includes(id)).length;
    el("contadorNotificacoes").textContent = quantidade;
    el("contadorNotificacoes").hidden = quantidade === 0;
}

try {
    const id = params.get("id") || params.get("duplicar");
    const produto = id ? buscarProduto(id) : null;
    if (id && !produto) throw new Error("Produto não encontrado. Volte à listagem.");
    const duplicado = params.has("duplicar") && !params.has("id");
    preencherFormulario(produto || {}, duplicado);
    preencherSugestoes("fornecedores", "fornecedor");
    abrirAba(params.get("aba") || "geral");
    registrarEstadoFormulario(duplicado);
} catch (erro) {
    mostrarErro(erro.message);
    form.hidden = true;
    el("salvarProduto").disabled = true;
    el("novoSemLimpar").disabled = true;
}

atualizarMenu();
atualizarNotificacoes();