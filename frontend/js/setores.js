import {
    listarClassificacoes,
    listarProdutos,
    normalizarTexto
} from "./produtos-dados.js";

import {
    listarFornecedoresComProdutos
} from "./fornecedores-dados.js";

import {
    sincronizarSetores,
    obterResumoSetores,
    salvarSetor,
    salvarCategoria,
    salvarSubcategoria,
    excluirSetor,
    excluirCategoria,
    excluirSubcategoria
} from "./setores-dados.js";

const el = id => document.getElementById(id);

const formSetor = el("formSetor");
const formClassificacao = el("formClassificacao");
const modal = el("modalClassificacao");

let setores = [];
let setorSelecionado = null;
let categoriaSelecionada = null;
let editandoSetor = false;
let estadoInicialSetor = null;
let estadoInicialModal = null;
let contextoModal = null;
let tempoAviso;

// MENSAGENS DO SISTEMA

function mostrarErro(mensagem = "") {
    el("erroSetores").textContent = mensagem;
    el("erroSetores").hidden = !mensagem;
}

function mostrarErroModal(mensagem = "") {
    el("erroClassificacao").textContent = mensagem;
    el("erroClassificacao").hidden = !mensagem;
}

function mostrarAviso(mensagem) {
    const aviso = el("avisoSistema");

    aviso.textContent = mensagem;
    aviso.hidden = false;

    clearTimeout(tempoAviso);

    tempoAviso = setTimeout(() => {
        aviso.hidden = true;
    }, 3500);
}

function executar(acao) {
    try {
        mostrarErro();
        acao();
    } catch (erro) {
        mostrarErro(erro.message);

        el("erroSetores").scrollIntoView?.({
            block: "center"
        });
    }
}

function atual() {
    return setores.find(
        s => s.id === setorSelecionado
    );
}

function categoriaAtual() {
    return atual()?.categorias.find(
        c => c.id === categoriaSelecionada
    );
}

// DADOS E INDICADORES

function atualizarDados() {
    sincronizarSetores(listarClassificacoes());

    setores = obterResumoSetores(
        listarProdutos(),
        listarFornecedoresComProdutos()
    );

    el("totalSetores").textContent =
        setores.length;

    el("totalSetoresAtivos").textContent =
        setores.filter(s => s.ativo).length;

    el("totalCategorias").textContent =
        setores.reduce(
            (total, s) => total + s.categorias.length,
            0
        );

    el("totalSubcategorias").textContent =
        setores.reduce(
            (total, s) =>
                total + s.categorias.reduce(
                    (n, c) => n + c.subcategorias.length,
                    0
                ),
            0
        );

    renderizarSetores();
}

// COMPONENTES DAS TABELAS

function celula(linha, valor) {
    const td = document.createElement("td");

    if (valor instanceof Node) {
        td.appendChild(valor);
    } else {
        td.textContent = valor;
    }

    linha.appendChild(td);
}

function nomeClicavel(nome, selecionado, acao) {
    const botao = document.createElement("button");

    botao.type = "button";
    botao.className = "link-classificacao";
    botao.textContent = nome;

    botao.setAttribute(
        "aria-pressed",
        String(selecionado)
    );

    botao.addEventListener(
        "click",
        () => executar(acao)
    );

    return botao;
}

function situacao(item) {
    const ativo = item.ativoEfetivo ?? item.ativo;

    const span = document.createElement("span");

    span.className =
        "situacao-classificacao " +
        (ativo ? "ativo" : "inativo");

    span.textContent = ativo ? "Ativo" : "Inativo";

    if (item.ativo && !ativo) {
        span.title =
            "Inativo por causa da classificação superior.";
    }

    return span;
}

function botaoAcao(
    icone,
    titulo,
    acao,
    classe = "",
    desabilitado = false
) {
    const botao = document.createElement("button");
    const i = document.createElement("i");

    botao.type = "button";

    botao.className =
        "botao-acao-classificacao " + classe;

    botao.title = titulo;

    botao.setAttribute("aria-label", titulo);

    botao.disabled = desabilitado;

    i.className = "bi " + icone;

    i.setAttribute("aria-hidden", "true");

    botao.appendChild(i);

    botao.addEventListener(
        "click",
        () => executar(acao)
    );

    return botao;
}

function acoesTabela(
    item,
    editar,
    alternar,
    excluir,
    podeAtivar = true
) {
    const div = document.createElement("div");

    div.className = "acoes-classificacao";

    // EDITAR

    div.appendChild(botaoAcao(
        "bi-pencil-square",
        "Editar " + item.nome,
        editar
    ));

    // ATIVAR OU INATIVAR

    div.appendChild(botaoAcao(
        item.ativo
            ? "bi-slash-circle"
            : "bi-check-circle",

        item.ativo
            ? "Inativar " + item.nome
            : "Ativar " + item.nome,

        alternar,

        item.ativo ? "inativar" : "",

        !item.ativo && !podeAtivar
    ));

    // EXCLUIR DEFINITIVAMENTE

    div.appendChild(botaoAcao(
        "bi-trash",
        "Excluir " + item.nome,
        excluir,
        "excluir"
    ));

    return div;
}

// LISTAGEM DOS SETORES

function renderizarSetores() {
    const termo = normalizarTexto(
        el("buscaSetores").value
    );

    const filtro = el("filtroSituacaoSetores").value;

    const filtrados = setores.filter(setor => {
        const nomeCorresponde =
            normalizarTexto(setor.nome).includes(termo);

        const situacaoCorresponde =
            filtro === "todos" ||
            (filtro === "ativos" && setor.ativo) ||
            (filtro === "inativos" && !setor.ativo);

        return nomeCorresponde && situacaoCorresponde;
    });

    const corpo = el("listaSetores");

    corpo.replaceChildren();

    filtrados.forEach(setor => {
        const linha = document.createElement("tr");

        const selecionado =
            editandoSetor &&
            setor.id === setorSelecionado;

        linha.classList.toggle(
            "selecionado",
            selecionado
        );

        celula(linha, nomeClicavel(
            setor.nome,
            selecionado,
            () => selecionarSetor(setor.id)
        ));

        celula(linha, setor.categorias.length);

        celula(linha, setor.totalProdutos);

        celula(linha, situacao(setor));

        celula(linha, acoesTabela(
            setor,

            () => {
                if (selecionarSetor(setor.id)) {
                    el("nomeSetor").focus();
                }
            },

            () => alternarSetor(setor.id),

            () => removerSetor(setor.id)
        ));

        corpo.appendChild(linha);
    });

    el("listaSetoresVazia").hidden =
        filtrados.length > 0;

    el("tabelaSetores").hidden =
        !filtrados.length;

    el("quantidadeSetoresExibidos").textContent =
        filtrados.length +
        " de " +
        setores.length +
        " setores";
}

// CONTROLE DE ALTERACOES

function capturarEstadoSetor() {
    return JSON.stringify([
        el("nomeSetor").value,
        el("situacaoSetor").value,
        el("responsavelSetor").value,
        el("metaFaturamentoSetor").value,
        el("metaFaturamentoSetor").validity.badInput,
        el("metaMargemSetor").value,
        el("metaMargemSetor").validity.badInput
    ]);
}

function setorAlterado() {
    return editandoSetor &&
        estadoInicialSetor !== null &&
        capturarEstadoSetor() !== estadoInicialSetor;
}

function atualizarEstadoSalvamento() {
    const botao = el("salvarSetor");

    const estado = setorAlterado()
        ? "pendente"
        : setorSelecionado
            ? "salvo"
            : "novo";

    botao.dataset.estado = estado;

    botao.disabled = estado === "salvo";

    if (estado === "salvo") {
        botao.innerHTML =
            '<i class="bi bi-check-circle-fill"></i> Setor salvo';

    } else {
        botao.innerHTML =
            '<i class="bi bi-floppy"></i> ' +
            (
                setorSelecionado
                    ? "Salvar alterações"
                    : "Salvar setor"
            );
    }
}

function confirmarDescarteSetor() {
    return !setorAlterado() || window.confirm(
        "Há alterações no setor que ainda não foram salvas. Deseja descartá-las?"
    );
}

function exigirSetorSalvo() {
    if (setorAlterado()) {
        throw new Error(
            "Salve ou cancele as alterações do setor antes de editar as classificações."
        );
    }
}

// FICHA DO SETOR

function preencherSetor(id, categoriaId = null) {
    setorSelecionado = id;

    const setor = id ? atual() : null;

    if (id && !setor) {
        throw new Error("Setor não encontrado.");
    }

    editandoSetor = true;

    categoriaSelecionada =
        setor?.categorias.some(c => c.id === categoriaId)
            ? categoriaId
            : null;

    el("nenhumSetorSelecionado").hidden = true;

    el("painelDetalhesSetor").hidden = false;

    el("tituloDetalhesSetor").textContent =
        setor ? setor.nome : "Novo setor";

    el("nomeSetor").value =
        setor?.nome || "";

    el("situacaoSetor").value =
        setor?.ativo === false
            ? "inativo"
            : "ativo";

    el("responsavelSetor").value =
        setor?.responsavel || "";

    el("metaFaturamentoSetor").value =
        setor?.metaFaturamentoCentavos == null
            ? ""
            : (setor.metaFaturamentoCentavos / 100).toFixed(2);

    el("metaMargemSetor").value =
        setor?.metaMargemPercentual ?? "";

    el("produtosSetor").textContent =
        setor?.totalProdutos ?? 0;

    el("fornecedoresSetor").textContent =
        setor?.totalFornecedores ?? 0;

    formSetor.querySelectorAll("input, select").forEach(campo => {
        campo.setCustomValidity("");
        campo.removeAttribute("aria-invalid");
    });

    estadoInicialSetor = capturarEstadoSetor();

    atualizarEstadoSalvamento();

    renderizarSetores();

    renderizarCategorias();
}

function revelarPainel(id) {
    if (window.matchMedia("(max-width: 1400px)").matches) {
        el(id).scrollIntoView?.({
            block: "center"
        });
    }
}

function selecionarSetor(id) {
    if (editandoSetor && setorSelecionado === id) {
        return true;
    }

    if (!confirmarDescarteSetor()) {
        return false;
    }

    preencherSetor(id);

    revelarPainel("painelDetalhesSetor");

    return true;
}

function novoSetor() {
    if (!confirmarDescarteSetor()) return;

    preencherSetor(null);

    el("nomeSetor").focus();
}

function fecharSetor() {
    if (!confirmarDescarteSetor()) return;

    setorSelecionado = null;
    categoriaSelecionada = null;
    editandoSetor = false;
    estadoInicialSetor = null;

    el("nenhumSetorSelecionado").hidden = false;

    el("painelDetalhesSetor").hidden = true;

    el("painelCategoriasSetor").hidden = true;

    el("painelSubcategorias").hidden = true;

    renderizarSetores();
}

function recarregarSelecao(id, categoriaId = null) {
    atualizarDados();

    if (id && setores.some(s => s.id === id)) {
        preencherSetor(id, categoriaId);

    } else {
        setorSelecionado = null;
        categoriaSelecionada = null;
        editandoSetor = false;
        estadoInicialSetor = null;

        el("nenhumSetorSelecionado").hidden = false;
        el("painelDetalhesSetor").hidden = true;
        el("painelCategoriasSetor").hidden = true;
        el("painelSubcategorias").hidden = true;

        renderizarSetores();
    }
}

// VALIDACAO DO FORMULARIO

function validarFormularioSetor() {
    const nome = el("nomeSetor");

    nome.setCustomValidity(
        nome.value.trim()
            ? ""
            : "Informe o nome do setor."
    );

    const invalido = [
        ...formSetor.querySelectorAll("input, select")
    ].find(campo => !campo.checkValidity());

    if (invalido) {
        invalido.setAttribute(
            "aria-invalid",
            "true"
        );

        invalido.reportValidity();

        return false;
    }

    return true;
}

// SALVAMENTO DO SETOR

formSetor.addEventListener("submit", evento => {
    evento.preventDefault();

    executar(() => {
        if (!editandoSetor) return;

        if (setorSelecionado && !setorAlterado()) return;

        if (!validarFormularioSetor()) return;

        const setor = atual();

        const ativo =
            el("situacaoSetor").value === "ativo";

        if (
            setor?.ativo &&
            !ativo &&
            !window.confirm(
                "Inativar " + setor.nome +
                "? Os vínculos existentes serão preservados."
            )
        ) return;

        const faturamento =
            el("metaFaturamentoSetor");

        const margem =
            el("metaMargemSetor");

        const novo = !setorSelecionado;

        const salvo = salvarSetor({
            nome: el("nomeSetor").value,

            ativo,

            responsavel: el("responsavelSetor").value,

            metaFaturamentoCentavos:
                faturamento.value === ""
                    ? null
                    : Math.round(
                        faturamento.valueAsNumber * 100
                    ),

            metaMargemPercentual:
                margem.value === ""
                    ? null
                    : margem.valueAsNumber

        }, setorSelecionado);

        recarregarSelecao(
            salvo.id,
            categoriaSelecionada
        );

        mostrarAviso(
            novo
                ? "Setor cadastrado com sucesso!"
                : "Setor atualizado com sucesso!"
        );
    });
});

// ATIVACAO E INATIVACAO DE SETORES

function alternarSetor(id) {
    if (!confirmarDescarteSetor()) return;

    const setor = setores.find(s => s.id === id);

    const ativo = !setor.ativo;

    if (!window.confirm(
        (ativo ? "Ativar " : "Inativar ") +
        setor.nome +
        "?"
    )) return;

    salvarSetor({ ativo }, id);

    recarregarSelecao(id);

    mostrarAviso(
        ativo
            ? "Setor ativado."
            : "Setor inativado."
    );
}

// CONFIRMACAO DE EXCLUSAO

function confirmarExclusao(
    item,
    tipo,
    totalCategorias = 0,
    totalSubcategorias = 0
) {
    if (!item) {
        throw new Error(
            "Classificação não encontrada."
        );
    }

    const vinculos = [];

    if (item.totalProdutos > 0) {
        vinculos.push(
            item.totalProdutos +
            " produto(s) vinculado(s). " +
            "Transfira-os para outra classificação, inclusive os inativos."
        );
    }

    if (
        tipo === "setor" &&
        item.totalFornecedores > 0
    ) {
        vinculos.push(
            item.totalFornecedores +
            " fornecedor(es) relacionado(s). " +
            "Confira e remova o vínculo com o setor quando necessário."
        );
    }

    if (vinculos.length) {
        throw new Error(
            'Não é possível excluir "' +
            item.nome +
            '". ' +
            vinculos.join(" ")
        );
    }

    const descendentes = [];

    if (totalCategorias) {
        descendentes.push(
            totalCategorias + " categoria(s)"
        );
    }

    if (totalSubcategorias) {
        descendentes.push(
            totalSubcategorias + " subcategoria(s)"
        );
    }

    const mensagem = [

        'Excluir definitivamente ' +
            tipo +
            ' "' +
            item.nome +
            '"?',

        descendentes.length
            ? "Todas as classificações subordinadas também serão excluídas (" +
                descendentes.join(" e ") +
                "), se não houver vínculos."
            : "",

        "Nenhum produto, fornecedor ou histórico será apagado.",

        "Esta ação não pode ser desfeita."

    ].filter(Boolean).join("\n\n");

    return window.confirm(mensagem);
}

// EXCLUSAO DEFINITIVA DE SETOR

function removerSetor(id) {
    exigirSetorSalvo();

    const setor = setores.find(s => s.id === id);

    if (!setor) {
        throw new Error("Setor não encontrado.");
    }

    const totalCategorias =
        setor.categorias.length;

    const totalSubcategorias =
        setor.categorias.reduce(
            (total, categoria) =>
                total + categoria.subcategorias.length,
            0
        );

    if (!confirmarExclusao(
        setor,
        "setor",
        totalCategorias,
        totalSubcategorias
    )) return;

    const manterSetor =
        setorSelecionado === id
            ? null
            : setorSelecionado;

    const manterCategoria =
        manterSetor
            ? categoriaSelecionada
            : null;

    excluirSetor(id, {
        incluirDescendentes:
            totalCategorias > 0 ||
            totalSubcategorias > 0
    });

    recarregarSelecao(
        manterSetor,
        manterCategoria
    );

    mostrarAviso(
        "Setor excluído com sucesso!"
    );
}

// EXCLUSAO DEFINITIVA DE CATEGORIA

function removerCategoria(id) {
    exigirSetorSalvo();

    const setor = atual();

    const categoria = setor?.categorias.find(
        c => c.id === id
    );

    if (!categoria) {
        throw new Error(
            "Categoria não encontrada."
        );
    }

    const totalSubcategorias =
        categoria.subcategorias.length;

    if (!confirmarExclusao(
        categoria,
        "categoria",
        0,
        totalSubcategorias
    )) return;

    excluirCategoria(setor.id, id, {
        incluirDescendentes:
            totalSubcategorias > 0
    });

    recarregarSelecao(
        setor.id,

        categoriaSelecionada === id
            ? null
            : categoriaSelecionada
    );

    mostrarAviso(
        "Categoria excluída com sucesso!"
    );
}

// EXCLUSAO DEFINITIVA DE SUBCATEGORIA

function removerSubcategoria(id) {
    exigirSetorSalvo();

    const setor = atual();

    const categoria = categoriaAtual();

    const subcategoria =
        categoria?.subcategorias.find(
            sc => sc.id === id
        );

    if (!confirmarExclusao(
        subcategoria,
        "subcategoria"
    )) return;

    excluirSubcategoria(
        setor.id,
        categoria.id,
        id
    );

    recarregarSelecao(
        setor.id,
        categoria.id
    );

    mostrarAviso(
        "Subcategoria excluída com sucesso!"
    );
}

// CATEGORIAS

function renderizarCategorias() {
    const setor = atual();

    el("painelCategoriasSetor").hidden = !setor;

    if (!setor) {
        el("painelSubcategorias").hidden = true;
        return;
    }

    el("novaCategoria").disabled = !setor.ativo;

    const corpo = el("listaCategorias");

    corpo.replaceChildren();

    const categorias = [...setor.categorias].sort(
        (a, b) => a.nome.localeCompare(b.nome, "pt-BR", {
            sensitivity: "base"
        })
    );

    categorias.forEach(categoria => {
        const linha = document.createElement("tr");

        const selecionada =
            categoria.id === categoriaSelecionada;

        linha.classList.toggle(
            "selecionado",
            selecionada
        );

        celula(linha, nomeClicavel(
            categoria.nome,
            selecionada,
            () => selecionarCategoria(categoria.id)
        ));

        celula(linha, categoria.subcategorias.length);

        celula(linha, categoria.totalProdutos);

        celula(linha, situacao(categoria));

        celula(linha, acoesTabela(
            categoria,

            () => abrirModal(
                "categoria",
                categoria.id
            ),

            () => alternarCategoria(categoria.id),

            () => removerCategoria(categoria.id),

            setor.ativo
        ));

        corpo.appendChild(linha);
    });

    el("categoriasVazias").hidden =
        categorias.length > 0;

    el("tabelaCategorias").hidden =
        !categorias.length;

    renderizarSubcategorias();
}

function selecionarCategoria(id) {
    exigirSetorSalvo();

    categoriaSelecionada = id;

    renderizarCategorias();

    revelarPainel("painelSubcategorias");
}

function alternarCategoria(id) {
    exigirSetorSalvo();

    const setor = atual();

    const categoria = setor.categorias.find(
        c => c.id === id
    );

    const ativo = !categoria.ativo;

    if (!window.confirm(
        (ativo ? "Ativar " : "Inativar ") +
        categoria.nome + "?"
    )) return;

    salvarCategoria(
        setor.id,
        { ativo },
        id
    );

    recarregarSelecao(setor.id, id);

    mostrarAviso(
        ativo
            ? "Categoria ativada."
            : "Categoria inativada."
    );
}

// SUBCATEGORIAS

function renderizarSubcategorias() {
    const categoria = categoriaAtual();

    el("painelSubcategorias").hidden = !categoria;

    if (!categoria) return;

    el("tituloSubcategorias").textContent =
        "Subcategorias de " + categoria.nome;

    el("novaSubcategoria").disabled =
        !categoria.ativoEfetivo;

    const corpo = el("listaSubcategorias");

    corpo.replaceChildren();

    const subcategorias = [...categoria.subcategorias].sort(
        (a, b) => a.nome.localeCompare(b.nome, "pt-BR", {
            sensitivity: "base"
        })
    );

    subcategorias.forEach(subcategoria => {
        const linha = document.createElement("tr");

        celula(linha, nomeClicavel(
            subcategoria.nome,
            false,
            () => abrirModal(
                "subcategoria",
                subcategoria.id
            )
        ));

        celula(linha, subcategoria.totalProdutos);

        celula(linha, situacao(subcategoria));

        celula(linha, acoesTabela(
            subcategoria,

            () => abrirModal(
                "subcategoria",
                subcategoria.id
            ),

            () => alternarSubcategoria(subcategoria.id),

            () => removerSubcategoria(subcategoria.id),

            categoria.ativoEfetivo
        ));

        corpo.appendChild(linha);
    });

    el("subcategoriasVazias").hidden =
        subcategorias.length > 0;

    el("tabelaSubcategorias").hidden =
        !subcategorias.length;
}

function alternarSubcategoria(id) {
    exigirSetorSalvo();

    const setor = atual();

    const categoria = categoriaAtual();

    const subcategoria = categoria.subcategorias.find(
        sc => sc.id === id
    );

    const ativo = !subcategoria.ativo;

    if (!window.confirm(
        (ativo ? "Ativar " : "Inativar ") +
        subcategoria.nome + "?"
    )) return;

    salvarSubcategoria(
        setor.id,
        categoria.id,
        { ativo },
        id
    );

    recarregarSelecao(
        setor.id,
        categoria.id
    );

    mostrarAviso(
        ativo
            ? "Subcategoria ativada."
            : "Subcategoria inativada."
    );
}

// MODAL DE CLASSIFICACOES

function capturarEstadoModal() {
    return JSON.stringify([
        el("nomeClassificacao").value,
        el("situacaoClassificacao").value
    ]);
}

function modalAlterado() {
    return modal.open &&
        estadoInicialModal !== null &&
        estadoInicialModal !== capturarEstadoModal();
}

function abrirModal(tipo, id = null) {
    exigirSetorSalvo();

    const setor = atual();

    const categoria = categoriaAtual();

    if (!setor) {
        throw new Error("Selecione um setor.");
    }

    if (tipo === "subcategoria" && !categoria) {
        throw new Error("Selecione uma categoria.");
    }

    const item = tipo === "categoria"

        ? setor.categorias.find(c => c.id === id)

        : categoria.subcategorias.find(sc => sc.id === id);

    if (id && !item) {
        throw new Error(
            "Classificação não encontrada."
        );
    }

    contextoModal = {
        tipo,

        setorId: setor.id,

        categoriaId: tipo === "subcategoria"
            ? categoria.id
            : null,

        id
    };

    el("tituloModalClassificacao").textContent =
        (id ? "Editar " : "Nova ") +
        (
            tipo === "categoria"
                ? "categoria"
                : "subcategoria"
        );

    el("contextoClassificacao").textContent =
        tipo === "categoria"

            ? setor.nome

            : setor.nome + " / " + categoria.nome;

    el("nomeClassificacao").value =
        item?.nome || "";

    el("situacaoClassificacao").value =
        item?.ativo === false
            ? "inativo"
            : "ativo";

    el("nomeClassificacao").setCustomValidity("");

    el("nomeClassificacao").removeAttribute("aria-invalid");

    mostrarErroModal();

    estadoInicialModal = capturarEstadoModal();

    modal.showModal();

    el("nomeClassificacao").focus();
}

function fecharModal(forcar = false) {
    if (
        !forcar &&
        modalAlterado() &&
        !window.confirm(
            "Descartar alterações desta classificação?"
        )
    ) return;

    modal.close();

    contextoModal = null;

    estadoInicialModal = null;
}

// SALVAMENTO DAS CLASSIFICACOES

formClassificacao.addEventListener("submit", evento => {
    evento.preventDefault();

    mostrarErroModal();

    if (!contextoModal) return;

    const nome = el("nomeClassificacao");

    nome.setCustomValidity(
        nome.value.trim()
            ? ""
            : "Informe o nome."
    );

    if (!nome.checkValidity()) {
        nome.setAttribute("aria-invalid", "true");

        nome.reportValidity();

        return;
    }

    try {
        const contexto = {
            ...contextoModal
        };

        const dados = {
            nome: nome.value.trim(),

            ativo:
                el("situacaoClassificacao").value === "ativo"
        };

        const setor = setores.find(
            s => s.id === contexto.setorId
        );

        const categoria = setor.categorias.find(
            c => c.id === contexto.categoriaId
        );

        const anterior = contexto.tipo === "categoria"

            ? setor.categorias.find(
                c => c.id === contexto.id
            )

            : categoria.subcategorias.find(
                sc => sc.id === contexto.id
            );

        if (
            anterior?.ativo &&
            !dados.ativo &&
            !window.confirm(
                "Inativar " + anterior.nome + "?"
            )
        ) return;

        let categoriaId;

        if (contexto.tipo === "categoria") {

            const salva = salvarCategoria(
                contexto.setorId,
                dados,
                contexto.id
            );

            categoriaId = salva.id;

        } else {

            salvarSubcategoria(
                contexto.setorId,
                contexto.categoriaId,
                dados,
                contexto.id
            );

            categoriaId = contexto.categoriaId;
        }

        fecharModal(true);

        recarregarSelecao(
            contexto.setorId,
            categoriaId
        );

        mostrarAviso(
            contexto.id
                ? "Classificação atualizada."
                : "Classificação cadastrada."
        );

    } catch (erro) {
        mostrarErroModal(erro.message);
    }
});

// EVENTOS DA PAGINA

el("buscaSetores").addEventListener(
    "input",
    renderizarSetores
);

el("filtroSituacaoSetores").addEventListener(
    "change",
    renderizarSetores
);

el("novoSetor").addEventListener("click", () => {
    executar(novoSetor);
});

el("fecharSetor").addEventListener("click", () => {
    executar(fecharSetor);
});

el("cancelarSetor").addEventListener("click", () => {
    executar(() => {

        if (!confirmarDescarteSetor()) return;

        if (setorSelecionado) {

            preencherSetor(
                setorSelecionado,
                categoriaSelecionada
            );

        } else {

            estadoInicialSetor =
                capturarEstadoSetor();

            fecharSetor();
        }
    });
});

el("novaCategoria").addEventListener("click", () => {
    executar(() => {
        abrirModal("categoria");
    });
});

el("novaSubcategoria").addEventListener("click", () => {
    executar(() => {
        abrirModal("subcategoria");
    });
});

el("fecharModalClassificacao").addEventListener("click", () => {
    fecharModal();
});

el("cancelarClassificacao").addEventListener("click", () => {
    fecharModal();
});

modal.addEventListener("cancel", evento => {
    evento.preventDefault();

    fecharModal();
});

formSetor.addEventListener("input", evento => {
    evento.target.setCustomValidity?.("");

    evento.target.removeAttribute("aria-invalid");

    mostrarErro();

    atualizarEstadoSalvamento();
});

formSetor.addEventListener(
    "change",
    atualizarEstadoSalvamento
);

el("nomeClassificacao").addEventListener("input", evento => {
    evento.target.setCustomValidity("");

    evento.target.removeAttribute("aria-invalid");

    mostrarErroModal();
});

// PROTECAO CONTRA PERDA DE ALTERACOES

window.addEventListener("beforeunload", evento => {
    if (setorAlterado() || modalAlterado()) {
        evento.preventDefault();

        evento.returnValue = "";
    }
});

// MENU LATERAL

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

    document.body.classList.remove("menu-recolhido");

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

// PERFIL DO USUARIO

el("botaoPerfil").addEventListener("click", () => {
    mostrarAviso(
        "O perfil será disponibilizado junto ao módulo de usuários."
    );
});

// NOTIFICACOES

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

// INICIALIZACAO

try {
    atualizarDados();

} catch (erro) {
    mostrarErro(erro.message);

    el("novoSetor").disabled = true;
}

atualizarMenu();

atualizarNotificacoes();