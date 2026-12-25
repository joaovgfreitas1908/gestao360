import {
    buscarFornecedor,
    proximoCodigoFornecedor,
    salvarFornecedor as gravarFornecedor,
    listarProdutosFornecedor
} from "./fornecedores-dados.js";

import {
    listarClassificacoes,
    normalizarTexto
} from "./produtos-dados.js";

const el = id => document.getElementById(id);
const form = el("formFornecedor");
const params = new URLSearchParams(window.location.search);

const moeda = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
});

const camposTexto = [
    "tipoPessoa", "documento", "razaoSocial", "nomeFantasia",
    "contato", "telefone", "email", "cep", "logradouro",
    "numero", "complemento", "bairro", "cidade", "uf",
    "condicaoPagamento", "observacoes"
];

let codigoAtual = null;
let alterado = false;
let estadoInicial = null;
let totalProdutosVinculados = 0;
let tempoAviso;

// Máscaras e validações.

function somenteDigitos(valor) {
    return String(valor ?? "").replace(/\D/g, "");
}

function documentoLimpo(valor) {
    return String(valor ?? "").toUpperCase().replace(/[^A-Z0-9]/g, "");
}

function formatarBlocos(valor, tamanhos, separadores) {
    let resultado = "";
    let posicao = 0;

    for (let i = 0; i < tamanhos.length && posicao < valor.length; i++) {
        if (i > 0) resultado += separadores[i - 1];

        resultado += valor.slice(posicao, posicao + tamanhos[i]);
        posicao += tamanhos[i];
    }

    return resultado;
}

function formatarDocumento(valor, tipoPessoa) {
    const documento = documentoLimpo(valor).slice(0, 14);

    const cnpj = tipoPessoa === "PJ" ||
        documento.length > 11 ||
        (tipoPessoa !== "PF" && /[A-Z]/.test(documento));

    return cnpj
        ? formatarBlocos(documento, [2, 3, 3, 4, 2], [".", ".", "/", "-"])
        : formatarBlocos(documento, [3, 3, 3, 2], [".", ".", "-"]);
}

function validarCPF(valor) {
    const cpf = documentoLimpo(valor);

    if (!/^\d{11}$/.test(cpf) || /^(\d)\1{10}$/.test(cpf)) {
        return false;
    }

    function calcularDigito(base) {
        let soma = 0;

        for (let i = 0; i < base.length; i++) {
            soma += Number(base[i]) * (base.length + 1 - i);
        }

        const resto = soma % 11;

        return resto < 2 ? 0 : 11 - resto;
    }

    const base = cpf.slice(0, 9);
    const primeiro = calcularDigito(base);
    const segundo = calcularDigito(base + primeiro);

    return cpf === base + primeiro + segundo;
}

function validarCNPJ(valor) {
    const cnpj = documentoLimpo(valor);

    if (!/^[A-Z0-9]{12}\d{2}$/.test(cnpj) || /^(\d)\1{13}$/.test(cnpj)) {
        return false;
    }

    // O cálculo também aceita o formato alfanumérico de CNPJ.

    function calcularDigito(base, pesos) {
        const soma = [...base].reduce((total, caractere, i) =>
            total + (caractere.charCodeAt(0) - 48) * pesos[i], 0);

        const resto = soma % 11;

        return resto < 2 ? 0 : 11 - resto;
    }

    const base = cnpj.slice(0, 12);

    const primeiro = calcularDigito(
        base,
        [5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    );

    const segundo = calcularDigito(
        base + primeiro,
        [6, 5, 4, 3, 2, 9, 8, 7, 6, 5, 4, 3, 2]
    );

    return cnpj === base + primeiro + segundo;
}

function formatarTelefone(valor) {
    const numero = somenteDigitos(valor).slice(0, 11);

    if (!numero) return "";

    if (numero.length <= 2) return "(" + numero;

    const ddd = numero.slice(0, 2);
    const restante = numero.slice(2);
    const tamanho = numero.length === 11 ? 5 : 4;

    return "(" + ddd + ") " +
        restante.slice(0, tamanho) +
        (restante.length > tamanho ? "-" + restante.slice(tamanho) : "");
}

function formatarCEP(valor) {
    const cep = somenteDigitos(valor).slice(0, 8);

    return cep.length > 5
        ? cep.slice(0, 5) + "-" + cep.slice(5)
        : cep;
}

function atualizarTipoPessoa() {
    const tipo = el("tipoPessoa").value;

    el("rotuloDocumento").textContent =
        tipo === "PF" ? "CPF" :
        tipo === "PJ" ? "CNPJ" : "CPF / CNPJ";

    el("rotuloRazaoSocial").textContent =
        tipo === "PF" ? "Nome completo" :
        tipo === "PJ" ? "Razão social" : "Razão social / Nome completo";

    el("documento").inputMode = tipo === "PF" ? "numeric" : "text";

    el("documento").value = formatarDocumento(
        el("documento").value,
        tipo
    );
}

// Mensagens e abas.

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
    el("erroFornecedor").textContent = mensagem;
    el("erroFornecedor").hidden = !mensagem;
}

function abrirAba(nome) {
    const abas = [...document.querySelectorAll("[data-aba]")];

    if (!abas.some(aba => aba.dataset.aba === nome)) nome = "geral";

    abas.forEach(aba => {
        const ativa = aba.dataset.aba === nome;

        aba.classList.toggle("ativa", ativa);
        aba.setAttribute("aria-current", String(ativa));
    });

    document.querySelectorAll("[data-secao]").forEach(secao => {
        secao.hidden = secao.dataset.secao !== nome;
    });
}

document.querySelectorAll("[data-aba]").forEach(aba => {
    aba.addEventListener("click", () => abrirAba(aba.dataset.aba));
});

// Setores atendidos.

function preencherSetores(selecionados = []) {
    const lista = el("listaSetoresFornecedor");
    const setores = new Map();
    const chavesSelecionadas = new Set(
        selecionados.map(normalizarTexto)
    );

    // A situação do setor é independente da situação das categorias.

    for (const registro of listarClassificacoes()) {
        const chave = normalizarTexto(registro.setor);

        if (!chave || setores.has(chave)) continue;

        setores.set(chave, {
            nome: registro.setor,
            ativo: registro.setorAtivo !== false
        });
    }

    // Preserva vínculos antigos, inclusive os de setores inativos.

    for (const nome of selecionados) {
        const chave = normalizarTexto(nome);

        if (chave && !setores.has(chave)) {
            setores.set(chave, {
                nome,
                ativo: false
            });
        }
    }

    lista.replaceChildren();

    [...setores.values()]
        .filter(setor =>
            setor.ativo ||
            chavesSelecionadas.has(normalizarTexto(setor.nome))
        )
        .sort((a, b) =>
            a.nome.localeCompare(b.nome, "pt-BR", {
                sensitivity: "base"
            })
        )
        .forEach((setor, indice) => {
            const label = document.createElement("label");
            const checkbox = document.createElement("input");

            checkbox.type = "checkbox";
            checkbox.id = "setorFornecedor" + indice;
            checkbox.name = "setorFornecedor";
            checkbox.value = setor.nome;

            checkbox.checked = chavesSelecionadas.has(
                normalizarTexto(setor.nome)
            );

            // Um vínculo existente pode ser mantido ou removido.
            // Não oferecemos setores inativos em novos vínculos.

            if (!setor.ativo) {
                label.title =
                    "Setor inativo. Você pode manter ou remover o vínculo existente.";
            }

            label.appendChild(checkbox);

            label.appendChild(document.createTextNode(
                " " + setor.nome + (setor.ativo ? "" : " (inativo)")
            ));

            lista.appendChild(label);
        });

    if (!lista.children.length) {
        const aviso = document.createElement("p");

        aviso.textContent =
            "Nenhum setor disponível. Cadastre ou reative um setor.";

        lista.appendChild(aviso);
    }
}

function obterSetoresSelecionados() {
    return [...form.querySelectorAll('input[name="setorFornecedor"]:checked')]
        .map(campo => campo.value);
}

// Controle das alterações e estado do botão de salvamento.

function capturarEstadoFormulario() {
    const campos = [...camposTexto, "situacao", "prazoEntregaDias"];

    return JSON.stringify([
        ...campos.map(id => [
            String(el(id).value ?? ""),
            Boolean(el(id).validity?.badInput)
        ]),
        obterSetoresSelecionados().sort()
    ]);
}

function atualizarEstadoSalvamento() {
    if (estadoInicial === null) return;

    alterado = capturarEstadoFormulario() !== estadoInicial;

    const botao = el("salvarFornecedor");
    const estado = alterado ? "pendente" : codigoAtual ? "salvo" : "novo";

    botao.dataset.estado = estado;
    botao.disabled = estado === "salvo";

    if (estado === "salvo") {
        botao.innerHTML =
            '<i class="bi bi-check-circle-fill" aria-hidden="true"></i> Fornecedor salvo';

        botao.title = "Todas as alterações estão salvas.";

    } else if (estado === "pendente") {
        botao.innerHTML = codigoAtual
            ? '<i class="bi bi-pencil-square" aria-hidden="true"></i> Salvar alterações'
            : '<i class="bi bi-floppy" aria-hidden="true"></i> Salvar fornecedor';

        botao.title = "Existem alterações ainda não salvas.";

    } else {
        botao.innerHTML =
            '<i class="bi bi-check-lg" aria-hidden="true"></i> Salvar fornecedor';

        botao.title = "Salvar o novo cadastro.";
    }
}

function registrarEstadoFormulario() {
    estadoInicial = capturarEstadoFormulario();

    atualizarEstadoSalvamento();
}

// Informações do cabeçalho e indicadores.

function atualizarTitulo() {
    const nome = el("nomeFantasia").value.trim() ||
        el("razaoSocial").value.trim();

    const titulo = codigoAtual
        ? nome || "Editar fornecedor"
        : "Novo fornecedor";

    el("tituloFornecedor").textContent = titulo;

    document.title = "Gestão360 | " + titulo;

    el("subtituloFornecedor").textContent =
        (codigoAtual ? "Código " + codigoAtual : "Novo cadastro") +
        " · Armazenamento demonstrativo local";

    el("novoFornecedor").hidden = !codigoAtual;
}

function atualizarIndicadores() {
    const ativo = el("situacao").value !== "inativo";

    el("resumoSituacao").textContent = ativo ? "Ativo" : "Inativo";

    el("resumoSituacao").classList.toggle("ativo", ativo);
    el("resumoSituacao").classList.toggle("inativo", !ativo);

    el("resumoProdutos").textContent = totalProdutosVinculados;

    const prazo = el("prazoEntregaDias").valueAsNumber;

    el("resumoPrazo").textContent =
        Number.isSafeInteger(prazo) && prazo >= 0
            ? prazo === 0
                ? "No mesmo dia"
                : prazo + (prazo === 1 ? " dia" : " dias")
            : "—";

    el("resumoPagamento").textContent =
        el("condicaoPagamento").value.trim() || "—";
}

// Produtos vinculados ao fornecedor.

function criarCelula(linha, valor) {
    const celula = document.createElement("td");

    if (valor instanceof Node) {
        celula.appendChild(valor);
    } else {
        celula.textContent = valor;
    }

    linha.appendChild(celula);
}

function atualizarProdutosVinculados() {
    const produtos = codigoAtual
        ? listarProdutosFornecedor(codigoAtual)
        : [];

    const corpo = el("listaProdutosVinculados");

    totalProdutosVinculados = produtos.length;

    corpo.replaceChildren();

    el("produtosVazios").hidden = produtos.length > 0;
    el("tabelaProdutosVinculados").hidden = produtos.length === 0;

    el("produtosVazios").textContent = codigoAtual
        ? "Nenhum produto vinculado a este fornecedor."
        : "Salve o fornecedor para consultar os produtos vinculados.";

    produtos.forEach(produto => {
        const linha = document.createElement("tr");

        const destino =
            "ficha-produto.html?id=" + encodeURIComponent(produto.codigo);

        criarCelula(linha, produto.codigo);

        const link = document.createElement("a");

        link.className = "link-produto";
        link.href = destino;
        link.textContent = produto.descricao;

        criarCelula(linha, link);
        criarCelula(linha, produto.setor || "—");
        criarCelula(linha, produto.unidade || "—");

        criarCelula(linha, Number.isSafeInteger(produto.custo)
            ? moeda.format(produto.custo / 100) : "—");

        const ativo = produto.ativo !== false;
        const situacao = document.createElement("span");

        situacao.className =
            "situacao-produto " + (ativo ? "ativo" : "inativo");

        situacao.textContent = ativo ? "Ativo" : "Inativo";

        criarCelula(linha, situacao);

        const botao = document.createElement("a");
        const icone = document.createElement("i");

        botao.href = destino;
        botao.className = "botao-acao";
        botao.title = "Abrir ficha de " + produto.descricao;
        botao.setAttribute("aria-label", botao.title);

        icone.className = "bi bi-pencil-square";
        icone.setAttribute("aria-hidden", "true");

        botao.appendChild(icone);
        criarCelula(linha, botao);

        corpo.appendChild(linha);
    });

    atualizarIndicadores();
}

// Preenchimento e coleta dos dados do formulário.

function preencherFormulario(fornecedor = {}) {
    codigoAtual = fornecedor.codigo || null;

    camposTexto.forEach(id => {
        el(id).value = fornecedor[id] ?? "";
        limparErroCampo(el(id));
    });

    el("codigo").value = codigoAtual || proximoCodigoFornecedor();

    el("situacao").value =
        fornecedor.ativo === false ? "inativo" : "ativo";

    el("prazoEntregaDias").value = fornecedor.prazoEntregaDias ?? "";

    limparErroCampo(el("prazoEntregaDias"));

    atualizarTipoPessoa();

    el("telefone").value = formatarTelefone(el("telefone").value);
    el("cep").value = formatarCEP(el("cep").value);

    preencherSetores(fornecedor.setores || []);
    atualizarTitulo();
    atualizarProdutosVinculados();
}

function obterDadosFormulario() {
    const dados = Object.fromEntries(
        camposTexto.map(id => [id, el(id).value.trim()])
    );

    const documento = documentoLimpo(dados.documento);

    return {
        ...dados,

        documento,

        tipoPessoa: dados.tipoPessoa ||
            (documento ? documento.length === 11 ? "PF" : "PJ" : ""),

        setores: obterSetoresSelecionados(),

        ativo: el("situacao").value === "ativo",

        prazoEntregaDias: el("prazoEntregaDias").value === ""
            ? null
            : el("prazoEntregaDias").valueAsNumber
    };
}

// Validação do formulário.

function limparErroCampo(campo) {
    campo.setCustomValidity?.("");
    campo.classList.remove("campo-invalido");
    campo.removeAttribute("aria-invalid");
}

function erroCampo(id, mensagem) {
    const campo = el(id);

    campo.setCustomValidity(mensagem);
    campo.classList.add("campo-invalido");
    campo.setAttribute("aria-invalid", "true");

    abrirAba(campo.closest("[data-secao]").dataset.secao);

    mostrarErro(mensagem);

    campo.focus();
    campo.reportValidity();

    return false;
}

function validarFormulario() {
    [...form.querySelectorAll("input, select, textarea")]
        .forEach(limparErroCampo);

    if (!el("nomeFantasia").value.trim() &&
        !el("razaoSocial").value.trim()) {

        return erroCampo(
            "nomeFantasia",
            "Informe o nome do fornecedor."
        );
    }

    const tipo = el("tipoPessoa").value;
    const documento = documentoLimpo(el("documento").value);

    if (documento) {
        const pessoaFisica =
            tipo === "PF" || (!tipo && documento.length === 11);

        if (pessoaFisica && !validarCPF(documento)) {
            return erroCampo("documento", "Informe um CPF válido.");
        }

        if (!pessoaFisica && !validarCNPJ(documento)) {
            return erroCampo("documento", "Informe um CNPJ válido.");
        }
    }

    const telefone = somenteDigitos(el("telefone").value);

    if (telefone && ![10, 11].includes(telefone.length)) {
        return erroCampo(
            "telefone",
            "Informe um telefone com DDD e 10 ou 11 dígitos."
        );
    }

    const cep = somenteDigitos(el("cep").value);

    if (cep && cep.length !== 8) {
        return erroCampo("cep", "Informe um CEP com 8 dígitos.");
    }

    const invalido = [...form.querySelectorAll("input, select, textarea")]
        .find(campo => !campo.checkValidity());

    if (invalido) {
        return erroCampo(invalido.id, invalido.validationMessage);
    }

    return true;
}

// Eventos do formulário.

form.addEventListener("input", evento => {
    const campo = evento.target;

    limparErroCampo(campo);
    mostrarErro("");

    if (campo.id === "tipoPessoa") {
        limparErroCampo(el("documento"));
        atualizarTipoPessoa();
    }

    if (campo.id === "documento") {
        campo.value = formatarDocumento(
            campo.value,
            el("tipoPessoa").value
        );
    }

    if (campo.id === "telefone") {
        campo.value = formatarTelefone(campo.value);
    }

    if (campo.id === "cep") {
        campo.value = formatarCEP(campo.value);
    }

    if (campo.id === "nomeFantasia" ||
        campo.id === "razaoSocial") {

        limparErroCampo(el("nomeFantasia"));
        limparErroCampo(el("razaoSocial"));
    }

    atualizarTitulo();
    atualizarIndicadores();
    atualizarEstadoSalvamento();
});

form.addEventListener("change", evento => {
    if (evento.target.id === "tipoPessoa") {
        atualizarTipoPessoa();
    }

    atualizarIndicadores();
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
        const novo = !codigoAtual;

        const fornecedor = gravarFornecedor(
            obterDadosFormulario(),
            codigoAtual
        );

        preencherFormulario(fornecedor);
        registrarEstadoFormulario();

        history.replaceState(
            null,
            "",
            "ficha-fornecedor.html?id=" +
                encodeURIComponent(fornecedor.codigo)
        );

        mostrarAviso(novo
            ? "Fornecedor cadastrado com sucesso!"
            : "Alterações salvas com sucesso!"
        );

    } catch (erro) {
        mostrarErro(erro.message);
    }
});

el("novoFornecedor").addEventListener("click", () => {
    window.location.href = "ficha-fornecedor.html";
});

window.addEventListener("beforeunload", evento => {
    if (alterado) {
        evento.preventDefault();
        evento.returnValue = "";
    }
});

// Menu lateral e interface compartilhada.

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
            botao.textContent.trim() + ": módulo em desenvolvimento."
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

        if (Array.isArray(salvas)) lidas = salvas;

    } catch {}

    const quantidade = ids.filter(id => !lidas.includes(id)).length;

    el("contadorNotificacoes").textContent = quantidade;

    el("contadorNotificacoes").hidden = quantidade === 0;
}

// Inicialização do cadastro.

try {
    const id = params.get("id");
    const fornecedor = id ? buscarFornecedor(id) : null;

    if (id && !fornecedor) {
        throw new Error(
            "Fornecedor não encontrado. Volte à listagem."
        );
    }

    preencherFormulario(fornecedor || {});
    abrirAba(params.get("aba") || "geral");
    registrarEstadoFormulario();

} catch (erro) {
    console.error(erro);

    mostrarErro(erro.message);

    form.hidden = true;

    el("salvarFornecedor").disabled = true;
    el("novoFornecedor").hidden = true;
}

atualizarMenu();
atualizarNotificacoes();