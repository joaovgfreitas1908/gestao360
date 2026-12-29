import {
    CHAVE_ENTRADAS,
    listarEntradas,
    buscarEntrada,
    pedidosDisponiveisParaEntrada,
    produtosParaEntradaAvulsa,
    saldoItemPedido,
    calcularComposicaoEntrada,
    registrarEntrada
} from "./entradas-dados.js";

import {
    listarFornecedores,
    nomeFornecedor
} from "./fornecedores-dados.js";

import {
    normalizarTexto
} from "./produtos-dados.js";

import {
    CHAVE_PEDIDOS,
    dataLocal,
    unidadeFracionavel
} from "./pedidos-dados.js";

import {
    criarCamposPagamento
} from "./pagamentos.js";

import {
    montarInterfaceEntradas
} from "./entradas-layout.js";

// FUNÇÕES AUXILIARES

const el = id => document.getElementById(id);

const moeda = n => Number.isFinite(n)

    ? (n / 100).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    })

    : "—";

const qtd = v => Number.isFinite(v)

    ? v.toLocaleString("pt-BR", {
        maximumFractionDigits: 3
    })

    : "—";

const dataBr = d => d

    ? d.split("-").reverse().join("/")

    : "—";

const unidades = [
    "UN", "KG", "CX", "L", "PCT",
    "DZ", "FD", "SC", "BDJ"
];

// DESCONTOS E DESPESAS GERAIS

const camposGerais = [

    ["descontoCentavos", "Desconto geral"],

    ["freteCentavos", "Frete geral"],

    ["seguroCentavos", "Seguro geral"],

    ["outrasDespesasCentavos", "Outras despesas gerais"],

    ["despesaExternaCentavos", "Despesa externa de aquisição"]

];

// COMPOSIÇÃO INDIVIDUAL DOS PRODUTOS

const camposItem = [

    ["descontoCentavos", "Desconto do produto"],

    ["impostoAdicionalCentavos", "Imposto adicional"],

    ["freteCentavos", "Frete do produto"],

    ["seguroCentavos", "Seguro do produto"],

    ["outrasDespesasCentavos", "Outras despesas acessórias"],

    ["despesaExternaCentavos", "Despesa externa"],

    ["creditoRecuperavelCentavos", "Crédito recuperável confirmado"]

];

// CRIAÇÃO DE ELEMENTOS

function criar(tag, texto = "", classe = "") {

    const e = document.createElement(tag);

    e.textContent = texto;

    if (classe) {
        e.className = classe;
    }

    return e;
}

function celula(tr, valor) {

    const td = criar("td");

    if (valor instanceof Node) {

        td.append(valor);

    } else {

        td.textContent = valor;
    }

    tr.append(td);

    return td;
}

function botao(
    texto,
    icone,
    fn,
    classe = "botao-secundario"
) {

    const b = criar("button", "", classe);

    b.type = "button";

    b.append(

        criar("i", "", "bi " + icone),

        document.createTextNode(" " + texto)

    );

    b.addEventListener("click", fn);

    return b;
}

function campo(rotulo, controle) {

    const grupo = criar(
        "div", "", "campo-filtro"
    );

    const l = criar("label", rotulo);

    if (controle.id) {

        l.htmlFor = controle.id;

    } else {

        controle.setAttribute(
            "aria-label",
            rotulo
        );
    }

    grupo.append(l, controle);

    return grupo;
}

// CAMPOS NUMÉRICOS

function numero(
    valor,
    minimo = 0,
    passo = "0.01"
) {

    const input = criar("input");

    input.type = "number";

    input.min = String(minimo);

    input.step = passo;

    input.value = Number.isFinite(valor)

        ? String(valor)

        : "";

    return input;
}

// CONVERSÃO DE VALORES PARA CENTAVOS

function lerCentavos(input, opcional = false) {

    if (input.validity.badInput) return NaN;

    if (input.value === "") {

        return opcional ? null : 0;
    }

    const n = input.valueAsNumber;

    return Number.isFinite(n) &&

        n >= 0 &&

        Math.abs(
            n * 100 - Math.round(n * 100)
        ) < 0.000001

            ? Math.round(n * 100)

            : NaN;
}

// CAMPOS MONETÁRIOS

function montarCamposValores(
    container,
    campos,
    destino,
    aoAlterar
) {

    container.replaceChildren();

    for (const [chave, rotulo] of campos) {

        const input = numero(

            (destino[chave] ?? 0) / 100

        );

        input.addEventListener("input", () => {

            destino[chave] = lerCentavos(input);

            aoAlterar();
        });

        container.append(

            campo(rotulo + " (R$)", input)

        );
    }
}

// INICIALIZAÇÃO DA TELA

export function inicializarEntradas(
    avisar,
    aoRegistrar = () => {}
) {

    montarInterfaceEntradas();

    let fornecedores = [];

    let produtos = [];

    let pedidos = [];

    let itens = [];

    let gerais = {};

    let linhas = new Map();

    let tipoAtual = "avulsa";

    let pedidoAtual = null;

    let idOperacao = "";

    let alterado = false;

    let registrando = false;

    // COMPONENTE GLOBAL DE PAGAMENTO

    const pagamentoUI = criarCamposPagamento(

        el("entradaPagamento"),

        marcar
    );

    // MENSAGENS DE ERRO

    function erro(id, mensagem = "") {

        el(id).textContent = mensagem;

        el(id).hidden = !mensagem;
    }

    function marcar() {

        alterado = true;
    }

    // CONTROLE DOS PAINÉIS

    function painel(id) {

        for (const nome of [

            "entradasLista",

            "entradaEditor",

            "entradaDetalhe"

        ]) {

            el(nome).hidden = nome !== id;
        }
    }

    // RETORNO PARA A LISTAGEM

    function voltar(forcar = false) {

        if (

            !forcar &&

            alterado &&

            !window.confirm(
                "Descartar esta entrada não confirmada?"
            )

        ) return false;

        alterado = false;

        painel("entradasLista");

        renderizarLista();

        return true;
    }

    // FORMATAÇÃO DOS DOCUMENTOS

    function documento(e) {

        if (

            !e.tipoDocumento ||

            e.tipoDocumento === "nenhum"

        ) return "—";

        const rotulo = {

            nf: "NF",

            cupom: "Cupom",

            outro: "Outro"

        }[e.tipoDocumento] || "";

        return [

            rotulo,

            e.numeroDocumento,

            e.serieDocumento

                ? "Série " + e.serieDocumento

                : ""

        ].filter(Boolean).join(" ");
    }

    // LISTAGEM DAS ENTRADAS

    function renderizarLista() {

        erro("entradasErro");

        const corpo = el("entradasCorpo");

        corpo.replaceChildren();

        try {

            const todas = listarEntradas();

            // INDICADORES

            el("entradasTotal").textContent =
                todas.length;

            el("entradasPedidos").textContent =
                todas.filter(
                    e => e.tipo === "pedido"
                ).length;

            el("entradasAvulsas").textContent =
                todas.filter(
                    e => e.tipo === "avulsa"
                ).length;

            el("entradasValor").textContent = moeda(

                todas.reduce(

                    (s, e) => s + e.totalCentavos,

                    0
                )
            );

            // FILTROS

            const busca = normalizarTexto(
                el("buscarEntrada").value
            );

            const tipo =
                el("entradaTipoFiltro").value;

            const ini =
                el("entradaInicio").value;

            const fim =
                el("entradaFim").value;

            if (ini && fim && ini > fim) {

                throw new Error(
                    "Confira o período informado."
                );
            }

            const filtradas = todas.filter(e =>

                (!tipo || e.tipo === tipo) &&

                (!ini || e.dataEntrada >= ini) &&

                (!fim || e.dataEntrada <= fim) &&

                (

                    !busca ||

                    normalizarTexto([

                        e.codigo,

                        e.pedidoCodigo,

                        e.fornecedorNome,

                        e.numeroDocumento,

                        e.chaveNFe,

                        ...e.itens.flatMap(i => [

                            i.produtoCodigo,

                            i.descricao

                        ])

                    ].join(" ")).includes(busca)

                )
            );

            // RENDERIZAÇÃO DA TABELA

            for (const e of filtradas) {

                const tr = criar("tr");

                const link = criar(

                    "button",

                    e.codigo,

                    "pedido-codigo"

                );

                link.type = "button";

                link.addEventListener(

                    "click",

                    () => abrirDetalhe(e.codigo)

                );

                celula(tr, link);

                celula(

                    tr,

                    e.tipo === "pedido"

                        ? e.pedidoCodigo

                        : "Avulsa"

                );

                celula(
                    tr,
                    e.fornecedorNome || "Não informado"
                );

                celula(tr, dataBr(e.dataEntrada));

                celula(tr, documento(e));

                celula(tr, String(e.itens.length));

                celula(tr, moeda(e.totalCentavos));

                celula(

                    tr,

                    botao(

                        "Consultar",

                        "bi-eye",

                        () => abrirDetalhe(e.codigo)

                    )
                );

                corpo.append(tr);
            }

            el("entradasTabela").hidden =
                !filtradas.length;

            el("entradasVazio").hidden =
                !!filtradas.length;

            el("entradasResultado").textContent =

                filtradas.length +

                (

                    filtradas.length === 1

                        ? " entrada encontrada"

                        : " entradas encontradas"

                );

        } catch (e) {

            erro("entradasErro", e.message);

            el("entradasTabela").hidden = true;

            el("entradasVazio").hidden = true;

            el("entradasResultado").textContent =
                "Confira os filtros ou dados.";
        }
    }

    // PREENCHIMENTO DOS FORNECEDORES

    function preencherFornecedores() {

        const select = el("entradaFornecedor");

        select.replaceChildren(

            new Option(
                "Não informado / avulso",
                ""
            )
        );

        for (const f of fornecedores.filter(

            f => f.ativo !== false

        )) {

            select.add(

                new Option(

                    nomeFornecedor(f),

                    f.codigo

                )
            );
        }

        if (

            pedidoAtual &&

            ![...select.options].some(

                o => o.value === pedidoAtual.fornecedorCodigo

            )

        ) {

            select.add(

                new Option(

                    pedidoAtual.fornecedorNome,

                    pedidoAtual.fornecedorCodigo

                )
            );
        }

        select.value =
            pedidoAtual?.fornecedorCodigo || "";

        select.disabled =
            tipoAtual === "pedido";

        atualizarFornecedorNome();
    }

    // FORNECEDOR NÃO CADASTRADO

    function atualizarFornecedorNome() {

        const livre =

            tipoAtual === "avulsa" &&

            !el("entradaFornecedor").value;

        el("entradaFornecedorNomeArea").hidden =
            !livre;

        el("entradaFornecedorNome").disabled =
            !livre;

        if (!livre) {

            el("entradaFornecedorNome").value = "";
        }
    }

    // PEDIDOS DISPONÍVEIS PARA RECEBIMENTO

    function preencherPedidos() {

        const select = el("entradaPedido");

        select.replaceChildren(

            new Option(
                "Selecione um pedido em aberto",
                ""
            )
        );

        pedidos = pedidosDisponiveisParaEntrada();

        for (const p of pedidos) {

            select.add(

                new Option(

                    p.codigo + " — " + p.fornecedorNome,

                    p.codigo

                )
            );
        }
    }

    // CARREGAMENTO DOS PRODUTOS DO PEDIDO

    function selecionarPedido(codigo) {

        pedidoAtual = pedidos.find(

            p => p.codigo === codigo

        ) || null;

        el("entradaPedido").value =
            pedidoAtual?.codigo || "";

        itens = pedidoAtual

            ? pedidoAtual.itens

                .filter(i => saldoItemPedido(i) > 0)

                .map(i => ({

                    produtoCodigo: i.produtoCodigo,

                    descricao: i.descricao,

                    unidadeCompra: i.unidadeCompra,

                    unidadeVenda: i.unidadeVenda,

                    fatorConversao: i.fatorConversao,

                    quantidade: saldoItemPedido(i),

                    saldo: saldoItemPedido(i),

                    precoCentavos: i.precoCentavos,

                    precoPedidoCentavos: i.precoCentavos,

                    quantidadeBonificadaEstoque: 0,

                    ajustesItem: {}

                }))

            : [];

        preencherFornecedores();

        pagamentoUI.preencher(
            pedidoAtual || {}
        );

        renderizarItens();
    }

    // LIMPEZA DOS AJUSTES GERAIS

    function limparAjustesGerais() {

        gerais = {};

        montarCamposValores(

            el("entradaValoresGerais"),

            camposGerais,

            gerais,

            () => {

                marcar();

                atualizarTotais();

            }
        );
    }

    // TIPO DE ENTRADA

    function configurarTipo(tipo, codigo = "") {

        tipoAtual = tipo;

        el("entradaTipo").value = tipo;

        pedidoAtual = null;

        itens = [];

        el("entradaPedidoArea").hidden =
            tipo !== "pedido";

        el("entradaPedido").disabled =
            tipo !== "pedido";

        el("entradaAdicionarArea").hidden =
            tipo === "pedido";

        el("entradaAjuda").textContent =

            tipo === "pedido"

                ? "Informe somente a quantidade recebida agora. Use zero para itens que ainda não chegaram."

                : "Informe o preço da unidade de compra e a conversão para a unidade de estoque.";

        if (tipo === "pedido") {

            preencherPedidos();

            selecionarPedido(codigo);

        } else {

            el("entradaPedido").value = "";

            preencherFornecedores();

            pagamentoUI.preencher({});

            atualizarProdutos();

            renderizarItens();
        }
    }

    // ABERTURA DE NOVA ENTRADA

    function abrirEditor(codigo = "") {

        if (

            alterado &&

            !window.confirm(
                "Descartar a entrada em edição?"
            )

        ) return;

        try {

            fornecedores =
                listarFornecedores();

            produtos =
                produtosParaEntradaAvulsa();

            el("formEntrada").reset();

            gerais = {};

            idOperacao =
                globalThis.crypto?.randomUUID?.() ||

                Date.now() +

                "-" +

                Math.random().toString(36).slice(2);

            el("entradaData").value =
                dataLocal();

            el("entradaData").max =
                dataLocal();

            el("entradaAjustes").open = false;

            erro("entradaErro");

            limparAjustesGerais();

            configurarTipo(

                codigo ? "pedido" : "avulsa",

                codigo

            );

            if (codigo && !pedidoAtual) {

                throw new Error(
                    "O pedido não está disponível para recebimento."
                );
            }

            configurarDocumento();

            alterado = false;

            painel("entradaEditor");

            el("entradaTitulo").focus();

        } catch (e) {

            avisar(e.message);
        }
    }

    // CONTROLE DOS CAMPOS DO DOCUMENTO

    function configurarDocumento() {

        const tipo =
            el("entradaTipoDocumento").value;

        for (const [id, area, exibir] of [

            [
                "entradaNumeroDocumento",
                "entradaNumeroArea",
                tipo !== "nenhum"
            ],

            [
                "entradaSerieDocumento",
                "entradaSerieArea",
                tipo === "nf"
            ],

            [
                "entradaChaveNFe",
                "entradaChaveArea",
                tipo === "nf"
            ]

        ]) {

            el(area).hidden = !exibir;

            el(id).disabled = !exibir;

            if (!exibir) {

                el(id).value = "";
            }
        }
    }

    // PESQUISA DOS PRODUTOS

    function atualizarProdutos() {

        const busca = normalizarTexto(
            el("entradaBuscaProduto").value
        );

        const select = el("entradaProduto");

        const anterior = select.value;

        const disponiveis = produtos.filter(p =>

            !itens.some(
                i => i.produtoCodigo === p.codigo
            ) &&

            (

                !busca ||

                normalizarTexto([

                    p.codigo,

                    p.descricao,

                    p.ean

                ].join(" ")).includes(busca)

            )
        );

        select.replaceChildren(

            new Option(
                "Selecione um produto",
                ""
            )
        );

        disponiveis.forEach(p => {

            select.add(

                new Option(

                    p.codigo + " — " + p.descricao,

                    p.codigo

                )
            );
        });

        if (
            disponiveis.some(p => p.codigo === anterior)
        ) {

            select.value = anterior;
        }

        el("entradaAdicionar").disabled =
            !select.value;
    }

    // ALTERAÇÕES NOS ITENS

    function alterarItem(fn) {

        fn();

        marcar();

        atualizarTotais();
    }

    // RENDERIZAÇÃO DOS ITENS DA ENTRADA

    function renderizarItens() {

        const corpo = el("entradaItens");

        corpo.replaceChildren();

        linhas = new Map();

        for (const item of itens) {

            const tr = criar("tr");

            const descricao = criar(

                "div",

                item.produtoCodigo +
                " — " +
                item.descricao

            );

            // INFORMAÇÕES DO PEDIDO ORIGINAL

            if (tipoAtual === "pedido") {

                descricao.append(

                    criar(

                        "span",

                        "Pendente: " +
                        qtd(item.saldo) +
                        " " +
                        item.unidadeCompra,

                        "pedido-detalhe"

                    )
                );

                descricao.append(

                    criar(

                        "span",

                        "Preço negociado: " +
                        moeda(item.precoPedidoCentavos),

                        "pedido-detalhe"

                    )
                );
            }

            celula(tr, descricao);

            // CONVERSÃO DE UNIDADES

            const conversao = criar(

                "div",

                "",

                "entrada-conversao"

            );

            const un = criar("select");

            unidades.forEach(u => {

                un.add(new Option(u, u));

            });

            un.value = item.unidadeCompra;

            un.disabled =
                tipoAtual === "pedido";

            un.setAttribute(

                "aria-label",

                "Unidade de compra de " + item.descricao

            );

            const fator = numero(

                item.fatorConversao,

                unidadeFracionavel(item.unidadeVenda)

                    ? 0.001

                    : 1,

                unidadeFracionavel(item.unidadeVenda)

                    ? "0.001"

                    : "1"

            );

            fator.disabled =
                tipoAtual === "pedido";

            fator.setAttribute(

                "aria-label",

                "Fator de conversão de " + item.descricao

            );

            conversao.append(

                un,

                fator,

                criar(

                    "span",

                    "em " + item.unidadeVenda,

                    "pedido-detalhe"

                )
            );

            celula(tr, conversao);

            // QUANTIDADE RECEBIDA

            const quant = numero(

                item.quantidade,

                tipoAtual === "pedido"

                    ? 0

                    : (

                        unidadeFracionavel(item.unidadeCompra)

                            ? 0.001

                            : 1

                    ),

                unidadeFracionavel(item.unidadeCompra)

                    ? "0.001"

                    : "1"

            );

            quant.required = true;

            if (tipoAtual === "pedido") {

                quant.max = String(item.saldo);
            }

            quant.setAttribute(

                "aria-label",

                "Quantidade recebida de " +
                item.descricao

            );

            celula(tr, quant);

            // ALTERAÇÃO DE CONVERSÃO

            un.addEventListener("change", () => {

                alterarItem(() => {

                    item.unidadeCompra = un.value;

                    quant.step =

                        unidadeFracionavel(un.value)

                            ? "0.001"

                            : "1";

                    quant.min = quant.step;
                });
            });

            fator.addEventListener("input", () => {

                alterarItem(() => {

                    item.fatorConversao =
                        fator.valueAsNumber;

                });
            });

            quant.addEventListener("input", () => {

                alterarItem(() => {

                    item.quantidade =
                        quant.valueAsNumber;

                });
            });

            // BONIFICAÇÃO

            const bonus = numero(

                item.quantidadeBonificadaEstoque,

                0,

                unidadeFracionavel(item.unidadeVenda)

                    ? "0.001"

                    : "1"

            );

            bonus.setAttribute(

                "aria-label",

                "Bonificação em " +
                item.unidadeVenda +
                " de " +
                item.descricao

            );

            bonus.addEventListener("input", () => {

                alterarItem(() => {

                    item.quantidadeBonificadaEstoque =

                        bonus.value === "" &&

                        !bonus.validity.badInput

                            ? 0

                            : bonus.valueAsNumber;

                });
            });

            celula(tr, bonus);

            // PREÇO FATURADO

            const preco = numero(

                Number.isFinite(item.precoCentavos)

                    ? item.precoCentavos / 100

                    : NaN,

                0.01

            );

            preco.required = true;

            preco.setAttribute(

                "aria-label",

                "Preço faturado de " +
                item.descricao

            );

            preco.addEventListener("input", () => {

                alterarItem(() => {

                    item.precoCentavos =
                        lerCentavos(preco);

                });
            });

            celula(tr, preco);

            // VALORES CALCULADOS

            const total = celula(tr, "—");

            const custo = celula(tr, "—");

            // DETALHES DA COMPOSIÇÃO DO CUSTO

            const detalhe = criar(

                "tr",

                "",

                "entrada-linha-detalhes"

            );

            detalhe.hidden = true;

            const td = criar("td");

            td.colSpan = 8;

            const grade = criar(

                "div",

                "",

                "entrada-grade"

            );

            td.append(

                criar(

                    "strong",

                    "Composição do custo — " +
                    item.descricao

                ),

                criar(

                    "p",

                    "Não some novamente impostos ou despesas já incluídos no preço. Informe créditos recuperáveis somente quando confirmados.",

                    "pedido-ajuda"

                ),

                grade

            );

            detalhe.append(td);

            montarCamposValores(

                grade,

                camposItem,

                item.ajustesItem,

                () => {

                    marcar();

                    atualizarTotais();

                }
            );

            // BOTÕES DO ITEM

            const acoes = criar(

                "div",

                "",

                "entrada-acoes-item"

            );

            const b = botao(

                "Composição",

                "bi-calculator",

                () => {

                    detalhe.hidden = !detalhe.hidden;

                    b.setAttribute(

                        "aria-expanded",

                        String(!detalhe.hidden)

                    );
                }
            );

            b.setAttribute(
                "aria-expanded",
                "false"
            );

            acoes.append(b);

            // REMOÇÃO NA COMPRA AVULSA

            if (tipoAtual === "avulsa") {

                acoes.append(

                    botao(

                        "Remover",

                        "bi-trash",

                        () => {

                            itens = itens.filter(

                                i => i !== item

                            );

                            marcar();

                            atualizarProdutos();

                            renderizarItens();
                        }
                    )
                );
            }

            celula(tr, acoes);

            corpo.append(tr, detalhe);

            linhas.set(

                item.produtoCodigo,

                { total, custo }

            );
        }

        el("entradaItensVazio").hidden =
            !!itens.length;

        el("entradaItensQtd").textContent =

            itens.length +

            (itens.length === 1 ? " item" : " itens");

        atualizarTotais();
    }

    // ITENS EFETIVAMENTE RECEBIDOS

    function itensEfetivos() {

        if (tipoAtual !== "pedido") {

            return itens;
        }

        const omitidos = itens.filter(

            i => i.quantidade === 0

        );

        if (

            omitidos.some(i =>

                i.quantidadeBonificadaEstoque !== 0 ||

                Object.values(i.ajustesItem)
                    .some(v => v !== 0)

            )

        ) {

            throw new Error(
                "Não informe bonificação ou despesas em itens com recebimento zero."
            );
        }

        return itens.filter(

            i => i.quantidade !== 0

        );
    }

    // COMPOSIÇÃO DA ENTRADA

    function composicao() {

        const recebidos = itensEfetivos();

        if (

            tipoAtual === "pedido" &&

            recebidos.some(
                i => i.quantidade > i.saldo
            )

        ) {

            throw new Error(
                "A quantidade supera o saldo pendente do pedido."
            );
        }

        return calcularComposicaoEntrada(

            recebidos,

            gerais

        );
    }

    // ATUALIZAÇÃO DOS TOTAIS EM TEMPO REAL

    function atualizarTotais() {

        const ids = [

            "entradaSubtotal",

            "entradaDescontos",

            "entradaImpostos",

            "entradaDespesas",

            "entradaTotal",

            "entradaExternas",

            "entradaCreditos",

            "entradaCustoTotal"

        ];

        for (const id of ids) {

            el(id).textContent = "—";
        }

        for (const l of linhas.values()) {

            l.total.textContent = "—";

            l.custo.textContent = "—";
        }

        el("entradaConferencia").textContent = "";

        try {

            const c = composicao();

            // TOTAL E CUSTO DE CADA PRODUTO

            for (const i of c.itens) {

                const l = linhas.get(
                    i.produtoCodigo
                );

                l.total.textContent =
                    moeda(i.totalCentavos);

                l.custo.textContent =
                    moeda(i.custoCompra);
            }

            // RESUMO GERAL

            const valores = [

                c.totalProdutosCentavos,

                c.descontoCentavos,

                c.impostoAdicionalCentavos,

                c.freteCentavos +
                c.seguroCentavos +
                c.outrasDespesasCentavos,

                c.totalCentavos,

                c.despesaExternaCentavos,

                c.creditoRecuperavelCentavos,

                c.custoAquisicaoCentavos

            ];

            ids.forEach((id, n) => {

                el(id).textContent = moeda(valores[n]);

            });

            // CONFERÊNCIA DA NOTA FISCAL

            const declarado = lerCentavos(

                el("entradaTotalDocumento"),

                true

            );

            if (declarado !== null) {

                el("entradaConferencia").textContent =

                    declarado === c.totalCentavos

                        ? "✓ Total conferido com o documento."

                        : "Atenção: total do documento diferente do valor calculado.";
            }

        } catch (e) {

            if (itens.length) {

                el("entradaConferencia").textContent =
                    e.message;
            }
        }
    }

    // CONSULTA DE ENTRADAS CONFIRMADAS

    function abrirDetalhe(codigo) {

        try {

            const e = buscarEntrada(codigo);

            if (!e) {

                throw new Error(
                    "Entrada não localizada."
                );
            }

            el("entradaDetalheTitulo").textContent =
                "Entrada " + e.codigo;

            // DADOS DA COMPRA

            const dados = el("entradaDetalheDados");

            dados.replaceChildren();

            for (const [r, v] of [

                [
                    "Origem",
                    e.tipo === "pedido"
                        ? e.pedidoCodigo
                        : "Compra avulsa"
                ],

                [
                    "Fornecedor",
                    e.fornecedorNome || "Não informado"
                ],

                [
                    "Data",
                    dataBr(e.dataEntrada)
                ],

                [
                    "Documento",
                    documento(e)
                ],

                [
                    "Pagamento",
                    e.condicaoPagamento || "Não informado"
                ],

                [
                    "Observações",
                    e.observacoes || "—"
                ]

            ]) {

                const grupo = criar(

                    "div",

                    "",

                    "campo-filtro"

                );

                grupo.append(

                    criar("label", r),

                    criar("strong", v)

                );

                dados.append(grupo);
            }

            // PRODUTOS CONFIRMADOS

            const corpo = el("entradaDetalheItens");

            corpo.replaceChildren();

            for (const i of e.itens) {

                const tr = criar("tr");

                const nome = criar(

                    "div",

                    i.produtoCodigo +
                    " — " +
                    i.descricao

                );

                if (i.precoPedidoCentavos != null) {

                    nome.append(

                        criar(

                            "span",

                            "Negociado: " +
                            moeda(i.precoPedidoCentavos) +
                            "/" +
                            i.unidadeCompra,

                            "pedido-detalhe"

                        )
                    );
                }

                nome.append(

                    criar(

                        "span",

                        "Faturado: " +
                        moeda(i.precoCentavos) +
                        "/" +
                        i.unidadeCompra,

                        "pedido-detalhe"

                    )
                );

                celula(tr, nome);

                celula(

                    tr,

                    qtd(i.quantidade) +
                    " " +
                    i.unidadeCompra

                );

                celula(

                    tr,

                    qtd(i.quantidadeBonificadaEstoque ?? 0) +
                    " " +
                    i.unidadeVenda

                );

                celula(

                    tr,

                    qtd(i.quantidadeEstoque) +
                    " " +
                    i.unidadeVenda

                );

                celula(
                    tr,
                    moeda(i.totalCentavos)
                );

                const custo = celula(

                    tr,

                    moeda(
                        i.custoAquisicaoCentavos ??
                        i.totalCentavos
                    )

                );

                // HISTÓRICO DA COMPOSIÇÃO DO CUSTO

                for (const [chave, rotulo] of camposItem) {

                    if (i[chave] > 0) {

                        custo.append(

                            criar(

                                "span",

                                rotulo +
                                ": " +
                                moeda(i[chave]),

                                "pedido-detalhe"

                            )
                        );
                    }
                }

                celula(
                    tr,
                    moeda(i.custoCompra)
                );

                celula(
                    tr,
                    moeda(i.custoMedio)
                );

                corpo.append(tr);
            }

            // RESUMO DA ENTRADA CONFIRMADA

            const totais = el("entradaDetalheTotais");

            totais.replaceChildren();

            for (const [r, v] of [

                [
                    "Produtos",
                    e.totalProdutosCentavos ??
                    e.totalCentavos
                ],

                [
                    "Descontos",
                    e.descontoCentavos ?? 0
                ],

                [
                    "Impostos adicionais",
                    e.impostoAdicionalCentavos ?? 0
                ],

                [
                    "Outras despesas faturadas",

                    (e.freteCentavos ?? 0) +
                    (e.seguroCentavos ?? 0) +
                    (e.outrasDespesasCentavos ?? 0)
                ],

                [
                    "Total a pagar ao fornecedor",
                    e.totalCentavos
                ],

                [
                    "Custo de aquisição",
                    e.custoAquisicaoCentavos ??
                    e.totalCentavos
                ]

            ]) {

                const l = criar("div");

                l.append(

                    criar("span", r),

                    criar("strong", moeda(v))

                );

                totais.append(l);
            }

            alterado = false;

            painel("entradaDetalhe");

            el("entradaDetalheTitulo").focus();

        } catch (e) {

            avisar(e.message);
        }
    }

    // EVENTOS DE NAVEGAÇÃO

    el("novaEntrada").addEventListener(

        "click",

        () => abrirEditor()

    );

    el("voltarEntradas").addEventListener(

        "click",

        () => voltar()

    );

    el("voltarDetalheEntrada").addEventListener(

        "click",

        () => voltar(true)

    );

    // ALTERAÇÃO DO TIPO DE ENTRADA

    el("entradaTipo").addEventListener("change", () => {

        const tipo = el("entradaTipo").value;

        if (

            itens.length &&

            !window.confirm(
                "Alterar o tipo removerá os itens e despesas atuais. Continuar?"
            )

        ) {

            el("entradaTipo").value = tipoAtual;

            return;
        }

        limparAjustesGerais();

        configurarTipo(tipo);

        marcar();
    });

    // ALTERAÇÃO DO PEDIDO

    el("entradaPedido").addEventListener("change", () => {

        if (

            itens.length &&

            !window.confirm(
                "Trocar o pedido removerá os itens e despesas atuais. Continuar?"
            )

        ) {

            el("entradaPedido").value =
                pedidoAtual?.codigo || "";

            return;
        }

        limparAjustesGerais();

        selecionarPedido(

            el("entradaPedido").value

        );

        marcar();
    });

    // ALTERAÇÃO DO FORNECEDOR

    el("entradaFornecedor").addEventListener("change", () => {

        atualizarFornecedorNome();

        pagamentoUI.preencher(

            fornecedores.find(

                f => f.codigo ===
                    el("entradaFornecedor").value

            ) || {}

        );

        marcar();
    });

    // ALTERAÇÃO DO DOCUMENTO

    el("entradaTipoDocumento").addEventListener("change", () => {

        configurarDocumento();

        marcar();
    });

    // PESQUISA DE PRODUTOS

    el("entradaBuscaProduto").addEventListener(

        "input",

        atualizarProdutos

    );

    el("entradaBuscaProduto").addEventListener(

        "keydown",

        e => {

            if (e.key === "Enter") {

                e.preventDefault();

                el("entradaProduto").focus();
            }
        }
    );

    el("entradaProduto").addEventListener("change", () => {

        el("entradaAdicionar").disabled =
            !el("entradaProduto").value;

    });

    // ADIÇÃO DE PRODUTOS NA COMPRA AVULSA

    el("entradaAdicionar").addEventListener("click", () => {

        const p = produtos.find(

            p => p.codigo ===
                el("entradaProduto").value

        );

        if (

            !p ||

            itens.some(
                i => i.produtoCodigo === p.codigo
            )

        ) return;

        itens.push({

            produtoCodigo: p.codigo,

            descricao: p.descricao,

            unidadeCompra: p.unidade,

            unidadeVenda: p.unidade,

            fatorConversao: 1,

            quantidade: 1,

            precoCentavos: NaN,

            quantidadeBonificadaEstoque: 0,

            ajustesItem: {}

        });

        marcar();

        atualizarProdutos();

        renderizarItens();
    });

    // MONITORAMENTO DE ALTERAÇÕES

    el("formEntrada").addEventListener(

        "input",

        marcar

    );

    el("entradaTotalDocumento").addEventListener(

        "input",

        atualizarTotais

    );

    // CONFIRMAÇÃO DA ENTRADA

    el("formEntrada").addEventListener("submit", evento => {

        evento.preventDefault();

        if (registrando) return;

        erro("entradaErro");

        try {

            if (

                tipoAtual === "pedido" &&

                !pedidoAtual

            ) {

                throw new Error(
                    "Selecione um pedido."
                );
            }

            const c = composicao();

            const pagamento =
                pagamentoUI.dados();

            const totalDocumentoCentavos = lerCentavos(

                el("entradaTotalDocumento"),

                true

            );

            // VALIDAÇÃO DO TOTAL DA NOTA

            if (

                totalDocumentoCentavos !== null &&

                totalDocumentoCentavos !== c.totalCentavos

            ) {

                throw new Error(
                    "Confira o total do documento antes de confirmar."
                );
            }

            // PREÇOS DIFERENTES DO PEDIDO

            const divergencias = c.itens.some(i =>

                i.precoPedidoCentavos != null &&

                i.precoCentavos !== i.precoPedidoCentavos

            );

            if (

                divergencias &&

                !window.confirm(
                    "Existem preços faturados diferentes dos negociados. Confirma a divergência?"
                )

            ) return;

            // CUSTO UNITÁRIO IGUAL A ZERO

            const custoZero = c.itens.some(

                i => i.custoCompra === 0

            );

            if (

                custoZero &&

                !window.confirm(
                    "Há custo unitário zero. Confirma o valor informado?"
                )

            ) return;

            // CONFIRMAÇÃO FINAL

            if (

                !window.confirm(

                    "Confirmar a entrada de " +

                    moeda(c.totalCentavos) +

                    "? O estoque e os custos serão atualizados. O preço de venda permanecerá inalterado."

                )

            ) return;

            registrando = true;

            el("confirmarEntrada").disabled = true;

            // REGISTRO DA COMPRA

            const entrada = registrarEntrada({

                idOperacao,

                tipo: tipoAtual,

                pedidoCodigo:
                    pedidoAtual?.codigo || "",

                fornecedorCodigo:
                    el("entradaFornecedor").value,

                fornecedorNome:
                    el("entradaFornecedorNome").value,

                dataEntrada:
                    el("entradaData").value,

                tipoDocumento:
                    el("entradaTipoDocumento").value,

                numeroDocumento:
                    el("entradaNumeroDocumento").value,

                serieDocumento:
                    el("entradaSerieDocumento").value,

                chaveNFe:
                    el("entradaChaveNFe").value,

                totalDocumentoCentavos,

                observacoes:
                    el("entradaObservacoes").value,

                ...pagamento,

                itens: itensEfetivos(),

                ajustesGerais: gerais,

                confirmarDivergencias: divergencias,

                confirmarCustoZero: custoZero

            });

            alterado = false;

            abrirDetalhe(entrada.codigo);

            // ALERTA DE VENDA ABAIXO DO CUSTO

            const abaixo = entrada.itens.filter(

                i => i.vendaAbaixoCusto

            ).length;

            avisar(

                entrada.codigo +

                " registrada com sucesso!" +

                (

                    abaixo

                        ? " Atenção: " +
                            abaixo +
                            " produto(s) abaixo do custo de compra."

                        : ""

                )
            );

            // NOTIFICAÇÃO AOS OUTROS MÓDULOS

            try {

                aoRegistrar(entrada);

            } catch (erroAtualizacao) {

                console.error(erroAtualizacao);
            }

        } catch (e) {

            erro("entradaErro", e.message);

        } finally {

            registrando = false;

            el("confirmarEntrada").disabled = false;
        }
    });

    // EVENTOS DOS FILTROS

    el("filtrosEntradas").addEventListener(

        "submit",

        e => {

            e.preventDefault();

            renderizarLista();
        }

    );

    el("filtrosEntradas").addEventListener(

        "reset",

        () => queueMicrotask(renderizarLista)

    );

    for (const id of [

        "buscarEntrada",

        "entradaTipoFiltro",

        "entradaInicio",

        "entradaFim"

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

    // PROTEÇÃO CONTRA SAÍDA SEM CONFIRMAR

    window.addEventListener(

        "beforeunload",

        e => {

            if (

                alterado &&

                !el("entradaEditor").hidden

            ) {

                e.preventDefault();

                e.returnValue = "";
            }
        }
    );

    // SINCRONIZAÇÃO DOS REGISTROS

    window.addEventListener(

        "storage",

        e => {

            if (

                e.key === null ||

                e.key === CHAVE_ENTRADAS ||

                e.key === CHAVE_PEDIDOS

            ) {

                renderizarLista();
            }
        }
    );

    // INTEGRAÇÃO COM O MÓDULO DE COMPRAS

    return {

        atualizar: renderizarLista,

        buscar: valor => {

            el("buscarEntrada").value = valor;

            renderizarLista();
        },

        consulta: () =>
            el("buscarEntrada").value,

        editorAberto: () =>
            !el("entradaEditor").hidden,

        abrirPedido: codigo =>
            abrirEditor(codigo)

    };
}