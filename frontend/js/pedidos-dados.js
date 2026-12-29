import {
    listarFornecedoresComProdutos,
    nomeFornecedor
} from "./fornecedores-dados.js";

import {
    prepararVinculosProduto
} from "./produto-fornecedores.js";

import {
    listarHistoricoPrecosFornecedor
} from "./produtos-dados.js";

import {
    normalizarPagamento,
    recuperarPagamento
} from "./pagamentos.js";

// ARMAZENAMENTO

export const CHAVE_PEDIDOS = "gestao360-pedidos-v1";

// SITUAÇÕES DOS PEDIDOS

export const STATUS_PEDIDO = {
    rascunho: "Rascunho",
    emitido: "Aguardando recebimento",
    parcial: "Recebido parcialmente",
    recebido: "Recebido",
    cancelado: "Cancelado"
};

const limpar = valor => String(valor ?? "").trim();

export const unidadeFracionavel = unidade =>
    ["KG", "L"].includes(unidade);

const unidadesVenda = [
    "UN", "KG", "CX", "L", "PCT", "DZ"
];

const unidadesCompra = [
    ...unidadesVenda, "FD", "SC", "BDJ"
];

// DATAS

export function dataLocal(data = new Date()) {

    return [
        data.getFullYear(),
        String(data.getMonth() + 1).padStart(2, "0"),
        String(data.getDate()).padStart(2, "0")
    ].join("-");
}

function dataValida(data) {

    if (
        typeof data !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(data)
    ) return false;

    const dt = new Date(data + "T00:00:00Z");

    return Number.isFinite(dt.getTime()) &&
        dt.toISOString().slice(0, 10) === data;
}

// VALIDAÇÃO DE QUANTIDADES

function quantidadeValida(valor, unidade) {

    const escala = unidadeFracionavel(unidade)
        ? 1000
        : 1;

    const escalado = valor * escala;

    return Number.isFinite(valor) &&
        valor > 0 &&
        Number.isSafeInteger(Math.round(escalado)) &&
        Math.round(escalado) > 0 &&
        Math.abs(
            escalado - Math.round(escalado)
        ) < 0.000001;
}

// CÁLCULO DOS ITENS

export function calcularItemPedido({
    quantidade,
    precoCentavos,
    fatorConversao
}) {

    return {

        totalCentavos: Math.round(
            quantidade * precoCentavos
        ),

        quantidadeEstoque: Math.round(
            quantidade * fatorConversao * 1000
        ) / 1000
    };
}

// VALIDAÇÃO DOS ITENS

function itemValido(i) {

    if (

        !i ||

        typeof i.produtoCodigo !== "string" ||

        typeof i.descricao !== "string" ||

        !unidadesCompra.includes(i.unidadeCompra) ||

        !unidadesVenda.includes(i.unidadeVenda) ||

        !quantidadeValida(
            i.quantidade,
            i.unidadeCompra
        ) ||

        !quantidadeValida(
            i.fatorConversao,
            i.unidadeVenda
        ) ||

        !quantidadeValida(
            i.quantidade * i.fatorConversao,
            i.unidadeVenda
        ) ||

        !Number.isSafeInteger(i.precoCentavos) ||

        i.precoCentavos <= 0 ||

        !Number.isSafeInteger(i.totalCentavos) ||

        i.totalCentavos <= 0

    ) return false;

    // VALIDAÇÃO DA QUANTIDADE RECEBIDA

    const recebida = i.quantidadeRecebida ?? 0;

    if (

        recebida !== 0 && (

            !quantidadeValida(
                recebida,
                i.unidadeCompra
            ) ||

            recebida > i.quantidade ||

            !quantidadeValida(
                recebida * i.fatorConversao,
                i.unidadeVenda
            )
        )

    ) return false;

    const calculo = calcularItemPedido(i);

    return i.totalCentavos === calculo.totalCentavos &&

        i.quantidadeEstoque === calculo.quantidadeEstoque;
}

// RESUMO DE RECEBIMENTO

export function resumirRecebimentoPedido(pedido) {

    const itens = pedido.itens.map(item => {

        const quantidadeRecebida =
            item.quantidadeRecebida ?? 0;

        const saldo = Math.round(

            (
                item.quantidade -
                quantidadeRecebida
            ) * 1000

        ) / 1000;

        return {

            ...item,

            quantidadeRecebida,

            saldo,

            valorPendenteCentavos: Math.round(
                saldo * item.precoCentavos
            )
        };
    });

    return {

        itens,

        itensRecebidos: itens.filter(
            i => i.saldo === 0
        ).length,

        itensPendentes: itens.filter(
            i => i.saldo > 0
        ).length,

        valorPendenteCentavos:

            ["emitido", "parcial"].includes(pedido.status)

                ? itens.reduce(

                    (s, i) => s + i.valorPendenteCentavos,

                    0
                )

                : 0
    };
}

// CONSISTÊNCIA DO RECEBIMENTO

function recebimentoValido(pedido) {

    const algum = pedido.itens.some(
        i => (i.quantidadeRecebida ?? 0) > 0
    );

    const completo = pedido.itens.every(
        i => (i.quantidadeRecebida ?? 0) === i.quantidade
    );

    if (pedido.status === "recebido") {

        return completo;
    }

    if (pedido.status === "parcial") {

        return algum && !completo;
    }

    return !algum;
}

// TRATAMENTO DAS CONDIÇÕES DE PAGAMENTO

function pagamentoPedido(dados) {

    const texto = limpar(
        dados.condicaoPagamento
    );

    if (texto.length > 160) {

        throw new Error(
            "A condição de pagamento excede o tamanho permitido."
        );
    }

    if (

        Object.hasOwn(dados, "formaPagamento") ||

        Object.hasOwn(dados, "prazoPagamentoDias")

    ) {

        const pagamento =
            normalizarPagamento(dados);

        if (
            pagamento.formaPagamento ||
            !texto
        ) {

            return pagamento;
        }
    }

    // Preserva condições antigas de pagamento.

    return recuperarPagamento({

        condicaoPagamento: texto

    });
}

// LISTAGEM DOS PEDIDOS

export function listarPedidos() {

    const bruto = localStorage.getItem(
        CHAVE_PEDIDOS
    );

    let pedidos;

    try {

        pedidos = bruto === null

            ? []

            : JSON.parse(bruto);

    } catch {

        throw new Error(
            "Não foi possível ler os pedidos armazenados."
        );
    }

    if (

        !Array.isArray(pedidos) ||

        pedidos.some(p =>

            !p ||

            typeof p.codigo !== "string" ||

            !/^PC\d+$/.test(p.codigo) ||

            !Object.hasOwn(
                STATUS_PEDIDO,
                p.status
            ) ||

            !dataValida(p.dataPedido) ||

            !Array.isArray(p.itens) ||

            !p.itens.length ||

            typeof p.fornecedorCodigo !== "string" ||

            typeof p.fornecedorNome !== "string" ||

            !Number.isSafeInteger(p.totalCentavos) ||

            p.itens.some(i => !itemValido(i)) ||

            new Set(
                p.itens.map(i => i.produtoCodigo)
            ).size !== p.itens.length ||

            p.totalCentavos !== p.itens.reduce(

                (total, i) => total + i.totalCentavos,

                0

            ) ||

            !recebimentoValido(p)

        ) ||

        new Set(
            pedidos.map(p => p.codigo)
        ).size !== pedidos.length

    ) {

        throw new Error(
            "Os registros de pedidos estão inválidos. Nenhum dado foi sobrescrito."
        );
    }

    // COMPATIBILIDADE COM PEDIDOS ANTIGOS

    return pedidos.map(p => ({

        ...p,

        ...pagamentoPedido(p),

        itens: p.itens.map(i => ({

            ...i,

            quantidadeRecebida:
                i.quantidadeRecebida ?? 0

        }))

    })).sort((a, b) =>

        b.dataPedido.localeCompare(a.dataPedido) ||

        b.codigo.localeCompare(

            a.codigo,

            "pt-BR",

            { numeric: true }
        )
    );
}

// GRAVAÇÃO DOS PEDIDOS

function gravar(pedidos) {

    localStorage.setItem(

        CHAVE_PEDIDOS,

        JSON.stringify(pedidos)
    );
}

// BUSCA INDIVIDUAL

export function buscarPedido(codigo) {

    return listarPedidos().find(
        p => p.codigo === codigo
    );
}

// FORNECEDORES DISPONÍVEIS

export function fornecedoresParaPedido() {

    return listarFornecedoresComProdutos();
}

// PRODUTOS VINCULADOS AO FORNECEDOR

export function produtosParaPedido(

    fornecedor,

    fornecedores = fornecedoresParaPedido()

) {

    if (!fornecedor) return [];

    return fornecedor.produtos

        .filter(p => p.ativo !== false)

        .flatMap(produto => {

            const vinculo = prepararVinculosProduto(

                produto,

                fornecedores

            ).vinculos.find(

                v => v.fornecedorCodigo === fornecedor.codigo
            );

            if (!vinculo) return [];

            const unidadeCompra =

                vinculo.unidadeCompra ||
                produto.unidade;

            const fatorConversao =
                vinculo.fatorConversao;

            // PREÇO MAIS RECENTE COMPATÍVEL

            const historico = listarHistoricoPrecosFornecedor(

                vinculo,

                null,

                produto.unidade

            ).find(r =>

                r.unidadeCompra === unidadeCompra &&

                r.fatorConversao === fatorConversao
            );

            return [{

                produtoCodigo: produto.codigo,

                descricao: produto.descricao,

                ean: produto.ean || "",

                codigoFornecedor:
                    vinculo.codigoProduto || "",

                unidadeCompra,

                unidadeVenda: produto.unidade,

                fatorConversao,

                sugestao: historico

                    ? {

                        precoCentavos:
                            historico.precoCentavos,

                        origem: historico.origem,

                        data: historico.data

                    }

                    : null

            }];
        });
}

// VALIDAÇÃO DOS DADOS DO PEDIDO

function validarDados(dados) {

    const fornecedores =
        fornecedoresParaPedido();

    const fornecedor = fornecedores.find(
        f => f.codigo === dados.fornecedorCodigo
    );

    if (

        !fornecedor ||

        fornecedor.ativo === false

    ) {

        throw new Error(
            "Selecione um fornecedor ativo."
        );
    }

    const dataPedido = limpar(
        dados.dataPedido
    );

    const previsaoEntrega = limpar(
        dados.previsaoEntrega
    );

    if (!dataValida(dataPedido)) {

        throw new Error(
            "Informe uma data de pedido válida."
        );
    }

    if (

        previsaoEntrega && (

            !dataValida(previsaoEntrega) ||

            previsaoEntrega < dataPedido
        )

    ) {

        throw new Error(
            "A previsão de entrega não pode ser anterior à data do pedido."
        );
    }

    // FORMA E PRAZO DE PAGAMENTO

    const pagamento = pagamentoPedido(dados);

    const observacoes = limpar(
        dados.observacoes
    );

    if (observacoes.length > 1000) {

        throw new Error(
            "Confira o tamanho das observações."
        );
    }

    if (

        !Array.isArray(dados.itens) ||

        !dados.itens.length

    ) {

        throw new Error(
            "Adicione pelo menos um produto ao pedido."
        );
    }

    const disponiveis = produtosParaPedido(

        fornecedor,

        fornecedores
    );

    const codigos = new Set();

    const itens = dados.itens.map(item => {

        const produto = disponiveis.find(

            p => p.produtoCodigo === item.produtoCodigo

        );

        if (!produto) {

            throw new Error(
                "Um produto está inativo ou não pertence ao fornecedor selecionado."
            );
        }

        if (codigos.has(item.produtoCodigo)) {

            throw new Error(
                "Não repita produtos no pedido."
            );
        }

        codigos.add(item.produtoCodigo);

        if (

            produto.unidadeCompra !== item.unidadeCompra ||

            produto.unidadeVenda !== item.unidadeVenda ||

            produto.fatorConversao !== item.fatorConversao

        ) {

            throw new Error(

                "A conversão de " +

                produto.descricao +

                " mudou. Remova e adicione novamente o item."
            );
        }

        const registro = {

            produtoCodigo: produto.produtoCodigo,

            descricao: produto.descricao,

            codigoFornecedor:
                produto.codigoFornecedor,

            unidadeCompra: produto.unidadeCompra,

            unidadeVenda: produto.unidadeVenda,

            fatorConversao: produto.fatorConversao,

            quantidade: item.quantidade,

            precoCentavos: item.precoCentavos,

            quantidadeRecebida: 0,

            ...calcularItemPedido(item)

        };

        if (!itemValido(registro)) {

            throw new Error(

                "Confira a quantidade, o preço e a conversão de " +

                produto.descricao + "."
            );
        }

        return registro;
    });

    const totalCentavos = itens.reduce(

        (total, item) => total + item.totalCentavos,

        0

    );

    if (!Number.isSafeInteger(totalCentavos)) {

        throw new Error(
            "O valor total do pedido é inválido."
        );
    }

    return {

        fornecedorCodigo: fornecedor.codigo,

        fornecedorNome:
            nomeFornecedor(fornecedor),

        dataPedido,

        previsaoEntrega,

        ...pagamento,

        observacoes,

        itens,

        totalCentavos

    };
}

// SALVAMENTO E EMISSÃO

export function salvarPedido(

    dados,

    codigo = null,

    emitir = false

) {

    const pedidos = listarPedidos();

    const anterior = codigo

        ? pedidos.find(p => p.codigo === codigo)

        : null;

    if (

        codigo &&

        (!anterior || anterior.status !== "rascunho")

    ) {

        throw new Error(
            "Somente pedidos em rascunho podem ser editados."
        );
    }

    const validado = validarDados(dados);

    const agora = new Date().toISOString();

    const maior = Math.max(

        0,

        ...pedidos.map(
            p => Number(p.codigo.slice(2))
        )
    );

    if (!Number.isSafeInteger(maior + 1)) {

        throw new Error(
            "Limite de numeração atingido."
        );
    }

    const pedido = {

        ...validado,

        codigo: anterior?.codigo ||

            "PC" + String(maior + 1).padStart(6, "0"),

        status: emitir

            ? "emitido"

            : "rascunho",

        criadoEm: anterior?.criadoEm || agora,

        atualizadoEm: agora,

        emitidoEm: emitir

            ? agora

            : null,

        canceladoEm: null,

        recebidoEm: null

    };

    gravar([

        ...pedidos.filter(
            p => p.codigo !== pedido.codigo
        ),

        pedido

    ]);

    return pedido;
}

// CANCELAMENTO DO PEDIDO

export function cancelarPedido(codigo) {

    const pedidos = listarPedidos();

    const pedido = pedidos.find(
        p => p.codigo === codigo
    );

    // PROTEÇÃO DO ESTOQUE

    if (

        pedido &&

        ["parcial", "recebido"].includes(pedido.status)

    ) {

        throw new Error(
            "Não é possível cancelar um pedido que já possui mercadorias recebidas."
        );
    }

    if (

        !pedido ||

        !["rascunho", "emitido"].includes(pedido.status)

    ) {

        throw new Error(
            "Este pedido não pode ser cancelado."
        );
    }

    const agora = new Date().toISOString();

    pedido.status = "cancelado";

    pedido.canceladoEm = agora;

    pedido.atualizadoEm = agora;

    gravar(pedidos);

    return pedido;
}