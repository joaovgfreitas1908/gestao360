import {
    listarFornecedoresComProdutos,
    nomeFornecedor,
    alterarSituacaoFornecedor
} from "./fornecedores-dados.js";

import { normalizarTexto } from "./produtos-dados.js";

const el = id => document.getElementById(id);

let fornecedores = [];
let paginaAtual = 1;
let tempoAviso;

function mostrarAviso(mensagem) {
    const aviso = el("avisoSistema");

    aviso.textContent = mensagem;
    aviso.hidden = false;

    clearTimeout(tempoAviso);

    tempoAviso = setTimeout(() => {
        aviso.hidden = true;
    }, 3500);
}

function abrirAba(nome) {
    const abas = [...document.querySelectorAll("[data-aba-compras]")];

    if (!abas.some(aba => aba.dataset.abaCompras === nome)) {
        nome = "fornecedores";
    }

    abas.forEach(aba => {
        const ativa = aba.dataset.abaCompras === nome;

        aba.classList.toggle("ativa", ativa);
        aba.setAttribute("aria-current", String(ativa));
    });

    document.querySelectorAll("[data-secao-compras]").forEach(secao => {
        secao.hidden = secao.dataset.secaoCompras !== nome;
    });
}

function atualizarIndicadores() {
    el("totalFornecedores").textContent = fornecedores.length;

    el("totalAtivos").textContent = fornecedores
        .filter(f => f.ativo !== false).length;

    el("totalInativos").textContent = fornecedores
        .filter(f => f.ativo === false).length;

    const produtosUnicos = new Set();

    fornecedores.forEach(fornecedor => {
        fornecedor.produtos.forEach(produto => {
            produtosUnicos.add(produto.codigo);
        });
    });

    el("totalProdutosVinculados").textContent = produtosUnicos.size;
}

function preencherFiltroSetores() {
    const select = el("filtroSetor");
    const anterior = normalizarTexto(select.value);
    const setores = new Map();

    fornecedores.forEach(fornecedor => {
        (fornecedor.setores || []).forEach(setor => {
            const chave = normalizarTexto(setor);

            if (chave && !setores.has(chave)) {
                setores.set(chave, setor);
            }
        });
    });

    select.replaceChildren(new Option("Todos", ""));

    [...setores.values()]
        .sort((a, b) => a.localeCompare(b, "pt-BR", {
            sensitivity: "base"
        }))
        .forEach(setor => {
            select.appendChild(new Option(setor, setor));
        });

    const opcaoAnterior = [...select.options].find(opcao =>
        normalizarTexto(opcao.value) === anterior
    );

    select.value = opcaoAnterior?.value || "";
}

function sincronizarFiltrosRapidos() {
    const situacao = el("filtroSituacao").value;

    const filtro = situacao === "ativo"
        ? "ativos"
        : situacao === "inativo"
            ? "inativos"
            : "todos";

    document.querySelectorAll("[data-filtro-rapido]").forEach(botao => {
        const ativo = botao.dataset.filtroRapido === filtro;

        botao.classList.toggle("ativo", ativo);
        botao.setAttribute("aria-pressed", String(ativo));
    });
}

function obterFornecedoresFiltrados() {
    const consulta = el("buscarFornecedor").value.trim();
    const busca = normalizarTexto(consulta);
    const buscaDocumento = consulta.toUpperCase().replace(/[\s./-]/g, "");
    const setor = normalizarTexto(el("filtroSetor").value);
    const situacao = el("filtroSituacao").value;

    return fornecedores.filter(fornecedor => {

        const texto = normalizarTexto([
            fornecedor.codigo,
            fornecedor.nomeFantasia,
            fornecedor.razaoSocial,
            fornecedor.telefone,
            ...(fornecedor.nomesLegados || [])
        ].filter(Boolean).join(" "));

        const documento = String(fornecedor.documento || "").toUpperCase();

        const correspondeBusca = !busca ||
            texto.includes(busca) ||
            (buscaDocumento && documento.includes(buscaDocumento));

        const correspondeSetor = !setor ||
            (fornecedor.setores || []).some(item =>
                normalizarTexto(item) === setor
            );

        const correspondeSituacao = !situacao ||
            (situacao === "ativo" && fornecedor.ativo !== false) ||
            (situacao === "inativo" && fornecedor.ativo === false);

        return correspondeBusca &&
            correspondeSetor &&
            correspondeSituacao;

    }).sort((a, b) =>

        nomeFornecedor(a).localeCompare(nomeFornecedor(b), "pt-BR", {
            sensitivity: "base",
            numeric: true
        }) || a.codigo.localeCompare(b.codigo)

    );
}

function formatarDocumento(documento) {
    const valor = String(documento || "").toUpperCase()
        .replace(/[\s./-]/g, "");

    if (/^\d{11}$/.test(valor)) {
        return valor.replace(
            /^(\d{3})(\d{3})(\d{3})(\d{2})$/,
            "$1.$2.$3-$4"
        );
    }

    if (/^[A-Z0-9]{12}\d{2}$/.test(valor)) {
        return valor.replace(
            /^(.{2})(.{3})(.{3})(.{4})(.{2})$/,
            "$1.$2.$3/$4-$5"
        );
    }

    return valor || "—";
}

function criarCelula(linha, valor) {
    const celula = document.createElement("td");

    if (valor instanceof Node) {
        celula.appendChild(valor);
    } else {
        celula.textContent = valor;
    }

    linha.appendChild(celula);

    return celula;
}

function abrirFichaFornecedor(codigo, aba = "geral") {
    const parametros = new URLSearchParams();

    if (codigo) {
        parametros.set("id", codigo);
    }

    if (aba !== "geral") {
        parametros.set("aba", aba);
    }

    const consulta = parametros.toString();

    window.location.href = "ficha-fornecedor.html" +
        (consulta ? "?" + consulta : "");
}

function criarBotaoAcao(icone, descricao, acao, classe = "") {
    const botao = document.createElement("button");

    botao.type = "button";
    botao.className = "botao-acao" + (classe ? " " + classe : "");
    botao.title = descricao;
    botao.setAttribute("aria-label", descricao);

    const elementoIcone = document.createElement("i");

    elementoIcone.className = "bi " + icone;
    elementoIcone.setAttribute("aria-hidden", "true");

    botao.appendChild(elementoIcone);
    botao.addEventListener("click", acao);

    return botao;
}

function alterarSituacao(fornecedor) {
    const novoEstado = fornecedor.ativo === false;
    const acao = novoEstado ? "reativar" : "inativar";

    if (!window.confirm(
        "Deseja " + acao + ' o fornecedor "' +
        nomeFornecedor(fornecedor) + '"?'
    )) return;

    try {
        alterarSituacaoFornecedor(
            fornecedor.codigo,
            novoEstado
        );

        carregarDados();

        mostrarAviso(
            novoEstado
                ? "Fornecedor reativado com sucesso!"
                : "Fornecedor inativado com sucesso!"
        );

    } catch (erro) {
        mostrarAviso(erro.message);
    }
}

function criarLinhaFornecedor(fornecedor) {
    const linha = document.createElement("tr");

    criarCelula(linha, fornecedor.codigo);

    const identificacao = document.createElement("div");

    // Nome do fornecedor clicável.

    const nome = document.createElement("a");

    nome.className = "fornecedor-nome link-produtos-fornecedor";

    nome.href = "ficha-fornecedor.html?id=" +
        encodeURIComponent(fornecedor.codigo);

    nome.title = "Abrir ficha de " + nomeFornecedor(fornecedor);

    nome.textContent = nomeFornecedor(fornecedor);

    identificacao.appendChild(nome);

    if (fornecedor.razaoSocial &&
        normalizarTexto(fornecedor.razaoSocial) !==
        normalizarTexto(nomeFornecedor(fornecedor))) {

        const razaoSocial = document.createElement("span");

        razaoSocial.className = "fornecedor-secundario";

        razaoSocial.textContent = fornecedor.razaoSocial;

        identificacao.appendChild(razaoSocial);
    }

    criarCelula(linha, identificacao);

    criarCelula(
        linha,
        formatarDocumento(fornecedor.documento)
    );

    criarCelula(
        linha,
        (fornecedor.setores || []).join(", ") || "—"
    );

    criarCelula(
        linha,
        fornecedor.telefone || "—"
    );

    // Produtos vinculados.

    const botaoProdutos = document.createElement("button");

    botaoProdutos.type = "button";

    botaoProdutos.className = "link-produtos-fornecedor";

    botaoProdutos.textContent = String(fornecedor.totalProdutos);

    botaoProdutos.title = "Consultar produtos vinculados";

    botaoProdutos.setAttribute(
        "aria-label",
        "Consultar " + fornecedor.totalProdutos +
        " produtos de " + nomeFornecedor(fornecedor)
    );

    botaoProdutos.addEventListener("click", () => {

        abrirFichaFornecedor(fornecedor.codigo, "produtos");

    });

    criarCelula(linha, botaoProdutos);

    // Situação.

    const ativo = fornecedor.ativo !== false;

    const situacao = document.createElement("span");

    situacao.className = "situacao-fornecedor " +
        (ativo ? "ativo" : "inativo");

    situacao.textContent = ativo ? "Ativo" : "Inativo";

    criarCelula(linha, situacao);

    // Ações.

    const acoes = document.createElement("div");

    acoes.className = "acoes-fornecedor";

    acoes.appendChild(criarBotaoAcao(

        "bi-pencil-square",

        "Editar " + nomeFornecedor(fornecedor),

        () => abrirFichaFornecedor(fornecedor.codigo)

    ));

    acoes.appendChild(criarBotaoAcao(

        ativo ? "bi-slash-circle" : "bi-check-circle",

        (ativo ? "Inativar " : "Reativar ") +
            nomeFornecedor(fornecedor),

        () => alterarSituacao(fornecedor),

        ativo ? "excluir" : ""

    ));

    criarCelula(linha, acoes);

    return linha;
}

function renderizarFornecedores() {
    const filtrados = obterFornecedoresFiltrados();

    const porPagina = Number(el("porPagina").value) || 10;

    const totalPaginas = Math.max(
        1,
        Math.ceil(filtrados.length / porPagina)
    );

    paginaAtual = Math.min(
        Math.max(paginaAtual, 1),
        totalPaginas
    );

    const inicio = (paginaAtual - 1) * porPagina;

    const itens = filtrados.slice(
        inicio,
        inicio + porPagina
    );

    const corpo = el("listaFornecedores");

    corpo.replaceChildren();

    const fragmento = document.createDocumentFragment();

    itens.forEach(fornecedor => {

        fragmento.appendChild(
            criarLinhaFornecedor(fornecedor)
        );

    });

    corpo.appendChild(fragmento);

    el("estadoVazio").hidden = filtrados.length > 0;

    el("resultadoFornecedores").textContent =
        filtrados.length + (filtrados.length === 1
            ? " fornecedor encontrado"
            : " fornecedores encontrados");

    el("numeroPagina").textContent =
        paginaAtual + " de " + totalPaginas;

    el("paginaAnterior").disabled = paginaAtual <= 1;

    el("proximaPagina").disabled = paginaAtual >= totalPaginas;

    sincronizarFiltrosRapidos();
}

function carregarDados() {

    fornecedores = listarFornecedoresComProdutos();

    preencherFiltroSetores();

    atualizarIndicadores();

    renderizarFornecedores();
}

function aplicarFiltros() {

    paginaAtual = 1;

    renderizarFornecedores();
}

function atualizarBusca(valor) {

    el("buscarFornecedor").value = valor;

    el("buscaGlobal").value = valor;

    aplicarFiltros();
}

// Navegação das abas.

document.querySelectorAll("[data-aba-compras]").forEach(aba => {

    aba.addEventListener("click", () => {

        abrirAba(aba.dataset.abaCompras);

    });

});

// Filtros rápidos.

document.querySelectorAll("[data-filtro-rapido]").forEach(botao => {

    botao.addEventListener("click", () => {

        const filtro = botao.dataset.filtroRapido;

        el("filtroSituacao").value =
            filtro === "ativos" ? "ativo" :
            filtro === "inativos" ? "inativo" : "";

        aplicarFiltros();

    });

});

el("formFiltros").addEventListener("submit", evento => {

    evento.preventDefault();

    aplicarFiltros();

});

el("formFiltros").addEventListener("reset", evento => {

    evento.preventDefault();

    el("buscarFornecedor").value = "";

    el("buscaGlobal").value = "";

    el("filtroSetor").value = "";

    el("filtroSituacao").value = "";

    aplicarFiltros();

});

// Busca automática.

el("buscarFornecedor").addEventListener("input", evento => {

    atualizarBusca(evento.target.value);

});

el("filtroSetor").addEventListener("change", aplicarFiltros);

el("filtroSituacao").addEventListener("change", aplicarFiltros);

// Busca global.

el("formBusca").addEventListener("submit", evento => {

    evento.preventDefault();

    abrirAba("fornecedores");

    atualizarBusca(el("buscaGlobal").value);

});

el("buscaGlobal").addEventListener("input", evento => {

    if (evento.target.value.trim()) {

        abrirAba("fornecedores");

    }

    atualizarBusca(evento.target.value);

});

// Paginação.

el("porPagina").addEventListener("change", aplicarFiltros);

el("paginaAnterior").addEventListener("click", () => {

    paginaAtual--;

    renderizarFornecedores();

});

el("proximaPagina").addEventListener("click", () => {

    paginaAtual++;

    renderizarFornecedores();

});

// Novo fornecedor.

el("novoFornecedor").addEventListener("click", () => {

    abrirFichaFornecedor(null);

});

// Menu lateral.

const sidebar = el("sidebar");

const botaoMenu = el("botaoMenu");

const telaMobile = window.matchMedia("(max-width: 900px)");

function atualizarMenu() {

    botaoMenu.setAttribute(

        "aria-expanded",

        String(telaMobile.matches

            ? sidebar.classList.contains("aberta")

            : !document.body.classList.contains("menu-recolhido"))

    );
}

botaoMenu.setAttribute("aria-controls", "sidebar");

botaoMenu.addEventListener("click", () => {

    if (telaMobile.matches) {

        sidebar.classList.toggle("aberta");

    } else {

        document.body.classList.toggle("menu-recolhido");

    }

    atualizarMenu();

});

telaMobile.addEventListener("change", () => {

    sidebar.classList.remove("aberta");

    document.body.classList.remove("menu-recolhido");

    atualizarMenu();

});

document.addEventListener("click", evento => {

    if (telaMobile.matches &&
        !sidebar.contains(evento.target) &&
        !botaoMenu.contains(evento.target)) {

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

    if (evento.key === "Escape" &&
        sidebar.classList.contains("aberta")) {

        sidebar.classList.remove("aberta");

        atualizarMenu();

        botaoMenu.focus();

    }

});

el("botaoPerfil").addEventListener("click", () => {

    mostrarAviso(
        "O perfil será disponibilizado junto ao módulo de usuários."
    );

});

// Notificações.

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
            localStorage.getItem("gestao360-notificacoes-lidas")
        );

        if (Array.isArray(salvas)) {

            lidas = salvas;

        }

    } catch {}

    const quantidade = ids.filter(id =>
        !lidas.includes(id)
    ).length;

    el("contadorNotificacoes").textContent = quantidade;

    el("contadorNotificacoes").hidden = quantidade === 0;
}

// Inicialização.

try {

    const parametros = new URLSearchParams(
        window.location.search
    );

    abrirAba(parametros.get("aba") || "fornecedores");

    carregarDados();

    if (parametros.has("busca")) {

        abrirAba("fornecedores");

        atualizarBusca(parametros.get("busca"));

    }

} catch (erro) {

    console.error(erro);

    el("estadoVazio").hidden = false;

    el("estadoVazio").querySelector("strong").textContent =
        "Não foi possível carregar os fornecedores";

    el("estadoVazio").querySelector("p").textContent =
        erro.message;

    mostrarAviso(erro.message);

}

atualizarMenu();

atualizarNotificacoes();