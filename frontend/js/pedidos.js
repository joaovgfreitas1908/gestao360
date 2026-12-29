import { nomeFornecedor } from "./fornecedores-dados.js";
import { normalizarTexto } from "./produtos-dados.js";
import { criarCamposPagamento } from "./pagamentos.js";

import {
    STATUS_PEDIDO,
    CHAVE_PEDIDOS,
    dataLocal,
    unidadeFracionavel,
    calcularItemPedido,
    listarPedidos,
    buscarPedido,
    fornecedoresParaPedido,
    produtosParaPedido,
    salvarPedido,
    cancelarPedido,
    resumirRecebimentoPedido
} from "./pedidos-dados.js";

const el = id => document.getElementById(id);

const moeda = centavos =>
    (centavos / 100).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    });

const qtd = valor =>
    valor.toLocaleString("pt-BR", {
        maximumFractionDigits: 3
    });

const dataBr = data =>
    data ? data.split("-").reverse().join("/") : "—";

// ELEMENTOS AUXILIARES

function criar(tag, texto = "", classe = "") {
    const elemento = document.createElement(tag);
    elemento.textContent = texto;

    if (classe) elemento.className = classe;

    return elemento;
}

function celula(linha, valor) {
    const td = criar("td");

    if (valor instanceof Node) {
        td.append(valor);
    } else {
        td.textContent = valor;
    }

    linha.append(td);

    return td;
}

function botaoAcao(icone, rotulo, acao, classe = "") {
    const botao = criar(
        "button", "", "botao-acao " + classe
    );

    botao.type = "button";
    botao.title = rotulo;

    botao.setAttribute("aria-label", rotulo);

    botao.append(
        criar("i", "", "bi " + icone)
    );

    botao.addEventListener("click", acao);

    return botao;
}

// INICIALIZAÇÃO DOS PEDIDOS

export function inicializarPedidos(
    avisar,
    receberPedido = null
) {
    let fornecedores = [];
    let itens = [];
    let atual = null;
    let fornecedorSelecionado = "";
    let somenteLeitura = false;
    let alterado = false;

    // CAMPOS DE PAGAMENTO

    const pagamentoUI = criarCamposPagamento(
        el("pedidoPagamento"),
        () => {
            alterado = true;
        }
    );

    // FILTROS DE SITUAÇÃO

    const filtroSituacao = el("statusPedidoFiltro");

    filtroSituacao.replaceChildren(
        new Option("Todas", ""),
        new Option("Rascunho", "rascunho"),
        new Option(
            "Com recebimento pendente", "pendentes"
        ),
        new Option(
            "Aguardando recebimento", "emitido"
        ),
        new Option(
            "Recebido parcialmente", "parcial"
        ),
        new Option("Recebido", "recebido"),
        new Option("Cancelado", "cancelado")
    );

    // INDICADORES

    const cardPendente = document.querySelector(
        '[data-status-pedido="emitido"]'
    );

    if (cardPendente) {
        cardPendente.dataset.statusPedido = "pendentes";

        cardPendente.querySelector("span").textContent =
            "Pedidos com saldo pendente";
    }

    const cardValor = el("pedidosValor")
        .closest(".resumo-card");

    if (cardValor) {
        cardValor.querySelector("span").textContent =
            "Valor pendente de recebimento";
    }

    const totalInfo = el("pedidoTotal")
        .parentElement.querySelector("p");

    // BOTÃO DE RECEBIMENTO

    const botaoReceber = criar(
        "button",
        " Receber mercadorias",
        "botao-primario"
    );

    botaoReceber.type = "button";
    botaoReceber.hidden = true;

    botaoReceber.prepend(
        criar("i", "", "bi bi-box-arrow-in-down")
    );

    el("emitirPedido")
        .parentElement.append(botaoReceber);

    function temSaldo(pedido) {
        return ["emitido", "parcial"]
            .includes(pedido.status);
    }

    function iniciarRecebimento(codigo) {
        if (typeof receberPedido !== "function") {
            return;
        }

        abrirLista();
        receberPedido(codigo);
    }

    botaoReceber.addEventListener("click", () => {
        if (atual && temSaldo(atual)) {
            iniciarRecebimento(atual.codigo);
        }
    });

    // MENSAGENS DE ERRO

    function erro(id, mensagem = "") {
        el(id).textContent = mensagem;
        el(id).hidden = !mensagem;
    }

    // NAVEGAÇÃO

    function abrirLista() {
        el("pedidoEditor").hidden = true;
        el("pedidosLista").hidden = false;

        alterado = false;
        atual = null;

        renderizarLista();
    }

    function voltar() {
        if (
            alterado &&
            !window.confirm(
                "Descartar alterações não salvas deste pedido?"
            )
        ) return;

        abrirLista();
        el("novoPedido").focus();
    }

    // LISTAGEM DE PEDIDOS

    function renderizarLista() {

        erro("pedidosErro");

        const corpo = el("pedidosCorpo");
        corpo.replaceChildren();

        try {
            const pedidos = listarPedidos();

            const aguardando = pedidos.filter(temSaldo);

            el("pedidosTotal").textContent =
                pedidos.length;

            el("pedidosRascunhos").textContent =
                pedidos.filter(
                    p => p.status === "rascunho"
                ).length;

            el("pedidosAguardando").textContent =
                aguardando.length;

            el("pedidosValor").textContent = moeda(
                aguardando.reduce(
                    (s, p) => s +
                        resumirRecebimentoPedido(p)
                            .valorPendenteCentavos,
                    0
                )
            );

            const busca = normalizarTexto(
                el("buscarPedido").value
            );

            const status =
                el("statusPedidoFiltro").value;

            const inicio =
                el("pedidoFiltroInicio").value;

            const fim =
                el("pedidoFiltroFim").value;

            // VALIDAÇÃO DO PERÍODO

            if (inicio && fim && inicio > fim) {
                erro(
                    "pedidosErro",
                    "A data inicial não pode ser posterior à data final."
                );

                el("pedidosVazio").hidden = true;
                el("tabelaPedidos").hidden = true;

                el("pedidosResultado").textContent =
                    "Confira o período.";

                return;
            }

            // FILTRAGEM

            const filtrados = pedidos.filter(p =>

                (
                    !status ||
                    (
                        status === "pendentes"
                            ? temSaldo(p)
                            : p.status === status
                    )
                ) &&

                (!inicio || p.dataPedido >= inicio) &&

                (!fim || p.dataPedido <= fim) &&

                (
                    !busca ||

                    normalizarTexto([
                        p.codigo,
                        p.fornecedorNome,
                        p.fornecedorCodigo,

                        ...p.itens.flatMap(i => [
                            i.produtoCodigo,
                            i.descricao
                        ])

                    ].join(" ")).includes(busca)
                )
            );

            // TABELA DE PEDIDOS

            for (const p of filtrados) {

                const tr = criar("tr");

                const link = criar(
                    "button",
                    p.codigo,
                    "pedido-codigo"
                );

                link.type = "button";

                link.addEventListener(
                    "click",
                    () => abrirEditor(p.codigo)
                );

                celula(tr, link);
                celula(tr, p.fornecedorNome);
                celula(tr, dataBr(p.dataPedido));
                celula(tr, dataBr(p.previsaoEntrega));

                const resumo =
                    resumirRecebimentoPedido(p);

                const itensCelula = celula(
                    tr,
                    String(p.itens.length)
                );

                if (
                    temSaldo(p) ||
                    p.status === "recebido"
                ) {
                    itensCelula.append(
                        criar(
                            "span",
                            resumo.itensRecebidos +
                            "/" +
                            p.itens.length +
                            " itens concluídos",
                            "pedido-detalhe"
                        )
                    );
                }

                const valorCelula = celula(
                    tr,
                    moeda(p.totalCentavos)
                );

                if (p.status === "parcial") {
                    valorCelula.append(
                        criar(
                            "span",
                            moeda(
                                resumo.valorPendenteCentavos
                            ) + " pendente",
                            "pedido-detalhe"
                        )
                    );
                }

                celula(
                    tr,
                    criar(
                        "span",
                        STATUS_PEDIDO[p.status],
                        "pedido-status " + p.status
                    )
                );

                const acoes = criar(
                    "div",
                    "",
                    "acoes-fornecedor"
                );

                acoes.append(
                    botaoAcao(
                        p.status === "rascunho"
                            ? "bi-pencil-square"
                            : "bi-eye",

                        "Consultar " + p.codigo,

                        () => abrirEditor(p.codigo)
                    )
                );

                if (
                    temSaldo(p) &&
                    typeof receberPedido === "function"
                ) {
                    acoes.append(
                        botaoAcao(
                            "bi-box-arrow-in-down",

                            "Receber mercadorias de " +
                            p.codigo,

                            () => iniciarRecebimento(p.codigo)
                        )
                    );
                }

                celula(tr, acoes);
                corpo.append(tr);
            }

            el("pedidosVazio").hidden =
                filtrados.length > 0;

            el("tabelaPedidos").hidden =
                !filtrados.length;

            el("pedidosResultado").textContent =
                filtrados.length +
                (
                    filtrados.length === 1
                        ? " pedido encontrado"
                        : " pedidos encontrados"
                );

            document.querySelectorAll(
                "[data-status-pedido]"
            ).forEach(b => {

                const ativo =
                    b.dataset.statusPedido === status;

                b.classList.toggle("ativo", ativo);

                b.setAttribute(
                    "aria-pressed",
                    String(ativo)
                );
            });

        } catch (e) {

            erro("pedidosErro", e.message);

            el("pedidosVazio").hidden = true;
            el("tabelaPedidos").hidden = true;

            el("pedidosResultado").textContent =
                "Não foi possível carregar os pedidos.";

            for (const id of [
                "pedidosTotal",
                "pedidosRascunhos",
                "pedidosAguardando",
                "pedidosValor"
            ]) {
                el(id).textContent = "—";
            }
        }
    }

    // FORNECEDOR SELECIONADO

    function obterFornecedor() {
        return fornecedores.find(
            f => f.codigo === fornecedorSelecionado
        );
    }

    // PRODUTOS DISPONÍVEIS

    function atualizarProdutos() {

        const fornecedor = obterFornecedor();

        const busca = normalizarTexto(
            el("pedidoBuscaProduto").value
        );

        const select = el("pedidoProduto");
        const anterior = select.value;

        const produtos =
            !somenteLeitura &&
            fornecedor?.ativo !== false

                ? produtosParaPedido(
                    fornecedor,
                    fornecedores
                )

                : [];

        const restantes = produtos.filter(
            p => !itens.some(
                i => i.produtoCodigo === p.produtoCodigo
            )
        );

        const filtrados = restantes.filter(p =>
            !busca ||

            normalizarTexto([
                p.descricao,
                p.produtoCodigo,
                p.ean,
                p.codigoFornecedor
            ].join(" ")).includes(busca)
        );

        select.replaceChildren(
            new Option(
                fornecedor
                    ? "Selecione um produto"
                    : "Selecione um fornecedor",
                ""
            )
        );

        for (const p of filtrados) {
            select.add(
                new Option(
                    p.produtoCodigo +
                    " — " +
                    p.descricao +
                    " (" + p.unidadeCompra + ")",

                    p.produtoCodigo
                )
            );
        }

        if (
            filtrados.some(
                p => p.produtoCodigo === anterior
            )
        ) {
            select.value = anterior;
        }

        el("pedidoBuscaProduto").disabled =
            !fornecedor || somenteLeitura;

        select.disabled =
            !filtrados.length || somenteLeitura;

        el("adicionarItemPedido").disabled =
            !select.value || somenteLeitura;

        el("pedidoProdutoAjuda").textContent =

            !fornecedor

                ? "Selecione um fornecedor para consultar seus produtos ativos."

                : fornecedor.ativo === false

                    ? "Fornecedor inativo. Selecione outro fornecedor."

                    : !produtos.length

                        ? "Nenhum produto ativo vinculado. Vincule produtos na ficha de produto."

                        : !restantes.length

                            ? "Todos os produtos ativos deste fornecedor já estão no pedido."

                            : !filtrados.length

                                ? "Nenhum produto corresponde à pesquisa."

                                : restantes.length +
                                    " produto(s) disponível(is) para adicionar.";
    }

    // PREENCHIMENTO DOS FORNECEDORES

    function preencherFornecedores(pedido) {

        const select = el("pedidoFornecedor");

        select.replaceChildren(
            new Option(
                "Selecione um fornecedor",
                ""
            )
        );

        fornecedores.filter(f =>

            f.ativo !== false ||

            f.codigo === pedido?.fornecedorCodigo

        ).forEach(f => {

            const nome = nomeFornecedor(f) +

                (
                    f.ativo === false
                        ? " (inativo)"
                        : ""
                );

            select.add(
                new Option(

                    f.codigo + " — " +

                    (
                        somenteLeitura &&
                        f.codigo === pedido?.fornecedorCodigo

                            ? pedido.fornecedorNome

                            : nome
                    ),

                    f.codigo
                )
            );
        });

        if (
            pedido &&
            !fornecedores.some(
                f => f.codigo === pedido.fornecedorCodigo
            )
        ) {
            select.add(
                new Option(
                    pedido.fornecedorNome +
                    " (cadastro indisponível)",

                    pedido.fornecedorCodigo
                )
            );
        }

        fornecedorSelecionado =
            pedido?.fornecedorCodigo || "";

        select.value = fornecedorSelecionado;
    }

    // ABERTURA DO EDITOR

    function abrirEditor(codigo = null) {

        try {
            const pedido = codigo
                ? buscarPedido(codigo)
                : null;

            if (codigo && !pedido) {
                throw new Error(
                    "Pedido não encontrado."
                );
            }

            somenteLeitura = Boolean(
                pedido && pedido.status !== "rascunho"
            );

            try {
                fornecedores =
                    fornecedoresParaPedido();

            } catch (e) {
                if (!somenteLeitura) throw e;
                fornecedores = [];
            }

            atual = pedido;

            itens = pedido
                ? pedido.itens.map(i => ({ ...i }))
                : [];

            el("formPedido").reset();

            preencherFornecedores(pedido);

            el("pedidoData").value =
                pedido?.dataPedido || dataLocal();

            el("pedidoPrevisao").value =
                pedido?.previsaoEntrega || "";

            // PREENCHIMENTO DA FORMA E DO PRAZO

            pagamentoUI.preencher(
                pedido || {},
                somenteLeitura
            );

            el("pedidoObservacoes").value =
                pedido?.observacoes || "";

            el("pedidoTitulo").textContent =
                pedido
                    ? "Pedido " + pedido.codigo
                    : "Novo pedido";

            el("pedidoSubtitulo").textContent =
                pedido
                    ? STATUS_PEDIDO[pedido.status]
                    : "Preencha os dados e adicione os produtos do fornecedor.";

            for (const id of [
                "pedidoFornecedor",
                "pedidoData",
                "pedidoPrevisao",
                "pedidoObservacoes"
            ]) {
                el(id).disabled = somenteLeitura;
            }

            el("pedidoAdicionarArea").hidden =
                somenteLeitura;

            el("pedidoProdutoAjuda").hidden =
                somenteLeitura;

            el("salvarRascunho").hidden =
                somenteLeitura;

            el("emitirPedido").hidden =
                somenteLeitura;

            el("cancelarPedido").hidden =

                !pedido ||

                !["rascunho", "emitido"]
                    .includes(pedido.status);

            botaoReceber.hidden =

                !pedido ||

                !temSaldo(pedido) ||

                typeof receberPedido !== "function";

            // RESUMO DE RECEBIMENTO

            totalInfo.textContent =

                pedido && temSaldo(pedido)

                    ? "Pendente: " + moeda(
                        resumirRecebimentoPedido(pedido)
                            .valorPendenteCentavos
                    )

                    : pedido?.status === "recebido"

                        ? "Todos os itens recebidos."

                        : pedido?.status === "cancelado"

                            ? "Pedido cancelado."

                            : "O estoque não é alterado na emissão.";

            erro("pedidoErro");

            atualizarProdutos();

            renderizarItens();

            alterado = false;

            el("pedidosLista").hidden = true;
            el("pedidoEditor").hidden = false;

            el("pedidoTitulo").focus();

        } catch (e) {
            avisar(e.message);
        }
    }

    // TOTALIZAÇÃO

    function atualizarTotais() {

        const totais = itens.map(
            calcularItemPedido
        );

        const completo = totais.every(c =>
            Number.isSafeInteger(c.totalCentavos) &&
            c.totalCentavos > 0
        );

        const total = totais.reduce(
            (s, c) => s + c.totalCentavos,
            0
        );

        el("pedidoTotal").textContent =
            completo && Number.isSafeInteger(total)
                ? moeda(total)
                : "—";

        el("pedidoItensQuantidade").textContent =
            itens.length +
            (itens.length === 1 ? " item" : " itens");

        el("pedidoItensVazio").hidden =
            itens.length > 0;
    }

    // RENDERIZAÇÃO DOS ITENS

    function renderizarItens() {

        const corpo = el("pedidoItens");

        corpo.replaceChildren();

        for (const item of itens) {

            const tr = criar("tr");

            const produto = criar(
                "div",
                item.produtoCodigo +
                " — " +
                item.descricao
            );

            produto.append(
                criar(
                    "span",
                    "1 " + item.unidadeCompra +
                    " = " + qtd(item.fatorConversao) +
                    " " + item.unidadeVenda,
                    "pedido-detalhe"
                )
            );

            if (item.codigoFornecedor) {
                produto.append(
                    criar(
                        "span",
                        "Cód. fornecedor: " +
                        item.codigoFornecedor,
                        "pedido-detalhe"
                    )
                );
            }

            celula(tr, produto);

            // QUANTIDADE

            const quantidade = criar("input");

            quantidade.type = "number";

            quantidade.min =
                unidadeFracionavel(item.unidadeCompra)
                    ? "0.001"
                    : "1";

            quantidade.step = quantidade.min;

            quantidade.value =
                Number.isFinite(item.quantidade)
                    ? item.quantidade
                    : "";

            quantidade.required = true;

            quantidade.disabled = somenteLeitura;

            quantidade.setAttribute(
                "aria-label",
                "Quantidade de " +
                item.descricao +
                " em " +
                item.unidadeCompra
            );

            const qtdContainer = criar("div");

            qtdContainer.append(
                quantidade,
                criar(
                    "span",
                    item.unidadeCompra,
                    "pedido-detalhe"
                )
            );

            // RECEBIMENTO

            if (
                somenteLeitura &&
                atual.status !== "cancelado"
            ) {
                const recebida =
                    item.quantidadeRecebida ?? 0;

                const saldo = Math.round(
                    (item.quantidade - recebida) * 1000
                ) / 1000;

                qtdContainer.append(
                    criar(
                        "span",
                        "Recebido: " +
                        qtd(recebida) +
                        " " +
                        item.unidadeCompra,
                        "pedido-detalhe"
                    ),

                    criar(
                        "span",
                        "Pendente: " +
                        qtd(saldo) +
                        " " +
                        item.unidadeCompra,
                        "pedido-detalhe"
                    )
                );
            }

            celula(tr, qtdContainer);

            // PREÇO

            const preco = criar("input");

            preco.type = "number";
            preco.min = "0.01";
            preco.step = "0.01";
            preco.required = true;

            preco.value =
                Number.isFinite(item.precoCentavos)
                    ? (item.precoCentavos / 100).toFixed(2)
                    : "";

            preco.disabled = somenteLeitura;

            preco.setAttribute(
                "aria-label",
                "Preço de " +
                item.descricao +
                " em reais por " +
                item.unidadeCompra
            );

            const fonte = criar(
                "span",

                item.sugestao

                    ? (
                        item.sugestao.origem === "compra"
                            ? "Compra"
                            : "Cotação"
                    ) + " de " +
                        dataBr(item.sugestao.data)

                    : (
                        item.precoCentavos
                            ? "Preço informado"
                            : "Informe o preço"
                    ),

                "pedido-detalhe"
            );

            const precoContainer = criar("div");

            precoContainer.append(preco, fonte);

            celula(tr, precoContainer);

            const convertida = celula(tr, "—");
            const subtotal = celula(tr, "—");

            function atualizarLinha() {

                const c = calcularItemPedido(item);

                convertida.textContent =
                    Number.isFinite(c.quantidadeEstoque) &&
                    c.quantidadeEstoque > 0

                        ? qtd(c.quantidadeEstoque) +
                            " " + item.unidadeVenda

                        : "—";

                subtotal.textContent =
                    Number.isFinite(c.totalCentavos) &&
                    c.totalCentavos > 0

                        ? moeda(c.totalCentavos)

                        : "—";

                atualizarTotais();
            }

            quantidade.addEventListener("input", () => {

                item.quantidade =
                    quantidade.valueAsNumber;

                alterado = true;
                atualizarLinha();
            });

            preco.addEventListener("input", () => {

                const valor = preco.valueAsNumber;

                item.precoCentavos =
                    Number.isFinite(valor) &&

                    Math.abs(
                        valor * 100 -
                        Math.round(valor * 100)
                    ) < 0.000001

                        ? Math.round(valor * 100)

                        : NaN;

                item.sugestao = null;

                fonte.textContent = "Preço informado";

                alterado = true;

                atualizarLinha();
            });

            // REMOÇÃO DO ITEM

            const acoes = celula(

                tr,

                somenteLeitura

                    ? "—"

                    : botaoAcao(
                        "bi-trash",

                        "Remover " + item.descricao,

                        () => {

                            itens = itens.filter(
                                i => i !== item
                            );

                            alterado = true;

                            atualizarProdutos();

                            renderizarItens();
                        },

                        "excluir"
                    )
            );

            acoes.classList.add("pedido-acoes-item");

            corpo.append(tr);

            atualizarLinha();
        }

        atualizarTotais();
    }

    // EVENTOS DE NAVEGAÇÃO

    el("novoPedido").addEventListener(
        "click",
        () => abrirEditor()
    );

    el("voltarPedidos").addEventListener(
        "click",
        voltar
    );

    // ALTERAÇÃO DO FORNECEDOR

    el("pedidoFornecedor").addEventListener(
        "change",
        () => {

            if (
                itens.length &&

                !window.confirm(
                    "Trocar de fornecedor removerá os itens atuais. Continuar?"
                )
            ) {
                el("pedidoFornecedor").value =
                    fornecedorSelecionado;

                return;
            }

            itens = [];

            fornecedorSelecionado =
                el("pedidoFornecedor").value;

            const f = obterFornecedor();

            // RECUPERA AS CONDIÇÕES DO FORNECEDOR

            pagamentoUI.preencher(f || {});

            el("pedidoPrevisao").value = "";

            if (
                Number.isInteger(f?.prazoEntregaDias) &&
                f.prazoEntregaDias >= 0 &&
                el("pedidoData").value
            ) {

                const data = new Date(
                    el("pedidoData").value +
                    "T12:00:00"
                );

                data.setDate(
                    data.getDate() +
                    f.prazoEntregaDias
                );

                el("pedidoPrevisao").value =
                    dataLocal(data);
            }

            el("pedidoBuscaProduto").value = "";

            alterado = true;

            atualizarProdutos();

            renderizarItens();
        }
    );

    // PESQUISA DE PRODUTOS

    el("pedidoBuscaProduto").addEventListener(
        "input",
        atualizarProdutos
    );

    el("pedidoBuscaProduto").addEventListener(
        "keydown",
        evento => {

            if (evento.key === "Enter") {
                evento.preventDefault();
                el("pedidoProduto").focus();
            }
        }
    );

    el("pedidoProduto").addEventListener(
        "change",
        () => {

            el("adicionarItemPedido").disabled =
                !el("pedidoProduto").value;
        }
    );

    // ADIÇÃO DE PRODUTOS

    el("adicionarItemPedido").addEventListener(
        "click",
        () => {

            const p = produtosParaPedido(
                obterFornecedor(),
                fornecedores
            ).find(
                p => p.produtoCodigo ===
                    el("pedidoProduto").value
            );

            if (
                !p ||

                itens.some(
                    i => i.produtoCodigo === p.produtoCodigo
                )
            ) return;

            itens.push({
                ...p,
                quantidade: 1,
                quantidadeRecebida: 0,
                precoCentavos:
                    p.sugestao?.precoCentavos ?? NaN
            });

            alterado = true;

            atualizarProdutos();

            renderizarItens();
        }
    );

    for (const id of [
        "pedidoData",
        "pedidoPrevisao",
        "pedidoObservacoes"
    ]) {
        el(id).addEventListener(
            "input",
            () => {
                alterado = true;
            }
        );
    }

    // SALVAMENTO E EMISSÃO

    el("formPedido").addEventListener(
        "submit",
        evento => {

            evento.preventDefault();

            if (somenteLeitura) return;

            erro("pedidoErro");

            try {

                const emitir =
                    evento.submitter?.value === "emitido";

                // RECUPERA FORMA E PRAZO SEPARADAMENTE

                const pagamento = pagamentoUI.dados();

                if (
                    emitir &&

                    !window.confirm(
                        "Emitir este pedido? Após a emissão, ele não poderá ser editado. O estoque ainda não será alterado."
                    )
                ) return;

                const pedido = salvarPedido({

                    fornecedorCodigo:
                        fornecedorSelecionado,

                    dataPedido:
                        el("pedidoData").value,

                    previsaoEntrega:
                        el("pedidoPrevisao").value,

                    ...pagamento,

                    observacoes:
                        el("pedidoObservacoes").value,

                    itens

                },

                    atual?.codigo || null,

                    emitir
                );

                avisar(
                    pedido.codigo +

                    (
                        emitir
                            ? " emitido com sucesso!"
                            : " salvo como rascunho!"
                    )
                );

                el("filtrosPedidos").reset();

                abrirLista();

            } catch (e) {

                erro("pedidoErro", e.message);
            }
        }
    );

    // CANCELAMENTO

    el("cancelarPedido").addEventListener(
        "click",
        () => {

            if (
                !atual ||

                !window.confirm(
                    "Cancelar o pedido " +
                    atual.codigo +
                    "? O registro será mantido no histórico de pedidos."
                )
            ) return;

            try {

                cancelarPedido(atual.codigo);

                avisar(atual.codigo + " cancelado.");

                el("filtrosPedidos").reset();

                abrirLista();

            } catch (e) {

                erro("pedidoErro", e.message);
            }
        }
    );

    // FILTROS

    el("filtrosPedidos").addEventListener(
        "submit",
        evento => {

            evento.preventDefault();

            renderizarLista();
        }
    );

    el("filtrosPedidos").addEventListener(
        "reset",
        () => queueMicrotask(renderizarLista)
    );

    for (const id of [
        "buscarPedido",
        "statusPedidoFiltro",
        "pedidoFiltroInicio",
        "pedidoFiltroFim"
    ]) {
        el(id).addEventListener(
            "input",
            renderizarLista
        );

        el(id).addEventListener(
            "change",
            renderizarLista
        );
    }

    document.querySelectorAll(
        "[data-status-pedido]"
    ).forEach(b => {

        b.addEventListener("click", () => {

            el("statusPedidoFiltro").value =
                b.dataset.statusPedido;

            renderizarLista();
        });
    });

    // PROTEÇÃO CONTRA SAÍDA SEM SALVAR

    window.addEventListener(
        "beforeunload",
        evento => {

            if (
                alterado &&
                !el("pedidoEditor").hidden
            ) {

                evento.preventDefault();

                evento.returnValue = "";
            }
        }
    );

    // SINCRONIZAÇÃO

    window.addEventListener(
        "storage",
        evento => {

            if (
                evento.key === null ||
                evento.key === CHAVE_PEDIDOS
            ) {
                atualizar();
            }
        }
    );

    function atualizar() {

        if (
            somenteLeitura &&
            atual &&
            !el("pedidoEditor").hidden
        ) {

            abrirEditor(atual.codigo);
        }

        renderizarLista();
    }

    // INTEGRAÇÃO COM O MÓDULO DE COMPRAS

    return {

        atualizar,

        buscar: valor => {

            el("buscarPedido").value = valor;

            renderizarLista();
        },

        consulta: () =>
            el("buscarPedido").value,

        editorAberto: () =>
            !el("pedidoEditor").hidden
    };
}