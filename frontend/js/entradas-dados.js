import {
    CHAVE_PRODUTOS,
    listarProdutos,
    normalizarTexto,
    normalizarVinculosFornecedores,
    descreverClassificacao
} from "./produtos-dados.js";

import {
    listarFornecedores,
    nomeFornecedor
} from "./fornecedores-dados.js";

import {
    prepararVinculosProduto
} from "./produto-fornecedores.js";

import {
    CHAVE_PEDIDOS,
    listarPedidos,
    dataLocal,
    unidadeFracionavel,
    calcularItemPedido
} from "./pedidos-dados.js";

import {
    normalizarPagamento,
    recuperarPagamento
} from "./pagamentos.js";


// ========================================
// CONFIGURAÇÕES
// ========================================

export const CHAVE_ENTRADAS = "gestao360-entradas-v1";

const UNIDADES_VENDA = [
    "UN", "KG", "CX", "L", "PCT", "DZ"
];

const UNIDADES_COMPRA = [
    ...UNIDADES_VENDA, "FD", "SC", "BDJ"
];

const limpar = v => String(v ?? "").trim();

const arredondar = v => Math.round(v * 1000) / 1000;

const CAMPOS_GERAIS = [
    "descontoCentavos",
    "freteCentavos",
    "seguroCentavos",
    "outrasDespesasCentavos",
    "despesaExternaCentavos"
];

const CAMPOS_ITEM = [
    ...CAMPOS_GERAIS,
    "impostoAdicionalCentavos",
    "creditoRecuperavelCentavos"
];


// ========================================
// VALIDAÇÕES AUXILIARES
// ========================================

function dataValida(data) {

    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) {
        return false;
    }

    const d = new Date(data + "T00:00:00Z");

    return Number.isFinite(d.getTime()) &&
        d.toISOString().slice(0, 10) === data;
}

function quantidadeValida(valor, unidade) {

    const escala = unidadeFracionavel(unidade)
        ? 1000
        : 1;

    const n = valor * escala;

    return Number.isFinite(valor) &&

        valor > 0 &&

        Number.isSafeInteger(Math.round(n)) &&

        Math.round(n) > 0 &&

        Math.abs(n - Math.round(n)) < 0.000001;
}

function centavos(valor, rotulo) {

    const n = valor ?? 0;

    if (!Number.isSafeInteger(n) || n < 0) {

        throw new Error(
            "Valor inválido: " + rotulo + "."
        );

    }

    return n;
}

function somar(valores) {

    return centavos(
        valores.reduce((s, n) => s + n, 0),
        "total"
    );

}

function obterAjustes(dados, campos) {

    return Object.fromEntries(

        campos.map(c => [
            c,
            centavos(dados?.[c], c)
        ])

    );

}


// ========================================
// RATEIO DOS VALORES
// ========================================

export function ratearCentavos(valor, bases) {

    centavos(valor, "valor do rateio");

    const totalBase = somar(
        bases.map(b => centavos(b, "base do rateio"))
    );

    if (valor === 0) {
        return bases.map(() => 0);
    }

    if (!totalBase) {

        throw new Error(
            "Não há valor de produtos para ratear as despesas."
        );

    }

    const denominador = BigInt(totalBase);

    const partes = bases.map((base, indice) => {

        const numerador = BigInt(valor) * BigInt(base);

        return {
            indice,

            valor: Number(numerador / denominador),

            resto: numerador % denominador
        };

    });

    const sobras =
        valor - somar(partes.map(p => p.valor));

    partes.sort((a, b) =>

        a.resto === b.resto
            ? a.indice - b.indice
            : a.resto > b.resto
                ? -1
                : 1

    );

    for (let i = 0; i < sobras; i++) {
        partes[i].valor++;
    }

    return partes
        .sort((a, b) => a.indice - b.indice)
        .map(p => p.valor);
}


// ========================================
// COMPOSIÇÃO DOS CUSTOS
// ========================================

export function calcularComposicaoEntrada(
    itens,
    ajustesGerais = {}
) {

    if (!Array.isArray(itens) || !itens.length) {

        throw new Error(
            "Adicione produtos para calcular a entrada."
        );

    }

    const gerais = obterAjustes(
        ajustesGerais,
        CAMPOS_GERAIS
    );

    const preparados = itens.map(i => {

        const rotulo =
            i.descricao ||
            i.produtoCodigo ||
            "produto";

        if (

            !UNIDADES_COMPRA.includes(i.unidadeCompra) ||

            !UNIDADES_VENDA.includes(i.unidadeVenda) ||

            !quantidadeValida(i.quantidade, i.unidadeCompra) ||

            !quantidadeValida(i.fatorConversao, i.unidadeVenda) ||

            !quantidadeValida(
                i.quantidade * i.fatorConversao,
                i.unidadeVenda
            ) ||

            !Number.isSafeInteger(i.precoCentavos) ||

            i.precoCentavos <= 0

        ) {

            throw new Error(
                "Confira quantidade, conversão e preço de " +
                rotulo + "."
            );

        }

        const calculo = calcularItemPedido(i);

        const totalProdutosCentavos = centavos(
            calculo.totalCentavos,
            rotulo
        );

        if (!totalProdutosCentavos) {

            throw new Error(
                "O valor de " + rotulo + " é inválido."
            );

        }

        const quantidadeBonificadaEstoque =
            i.quantidadeBonificadaEstoque ?? 0;

        if (

            quantidadeBonificadaEstoque !== 0 &&

            !quantidadeValida(
                quantidadeBonificadaEstoque,
                i.unidadeVenda
            )

        ) {

            throw new Error(
                "Confira a bonificação de " + rotulo + "."
            );

        }

        const quantidadeEstoque = arredondar(

            calculo.quantidadeEstoque +

            quantidadeBonificadaEstoque

        );

        if (!quantidadeValida(
            quantidadeEstoque,
            i.unidadeVenda
        )) {

            throw new Error(
                "Quantidade total inválida em " + rotulo + "."
            );

        }

        const ajustesItem = obterAjustes(
            i.ajustesItem,
            CAMPOS_ITEM
        );

        if (
            ajustesItem.descontoCentavos >
            totalProdutosCentavos
        ) {

            throw new Error(
                "O desconto supera o valor de " + rotulo + "."
            );

        }

        return {
            ...i,

            quantidadeCompradaEstoque:
                calculo.quantidadeEstoque,

            quantidadeBonificadaEstoque,

            quantidadeEstoque,

            totalProdutosCentavos,

            ajustesItem
        };

    });


    // BASE PARA RATEIO

    const bases = preparados.map(i =>

        i.totalProdutosCentavos -

        i.ajustesItem.descontoCentavos

    );

    if (gerais.descontoCentavos > somar(bases)) {

        throw new Error(
            "O desconto geral supera o valor restante dos produtos."
        );

    }

    const rateios = Object.fromEntries(

        CAMPOS_GERAIS.map(c => [
            c,
            ratearCentavos(gerais[c], bases)
        ])

    );

    const calculados = preparados.map((i, indice) => {

        const a = i.ajustesItem;

        const rateio = Object.fromEntries(

            CAMPOS_GERAIS.map(c => [
                c,
                rateios[c][indice]
            ])

        );

        const descontoCentavos = somar([
            a.descontoCentavos,
            rateio.descontoCentavos
        ]);

        const freteCentavos = somar([
            a.freteCentavos,
            rateio.freteCentavos
        ]);

        const seguroCentavos = somar([
            a.seguroCentavos,
            rateio.seguroCentavos
        ]);

        const outrasDespesasCentavos = somar([
            a.outrasDespesasCentavos,
            rateio.outrasDespesasCentavos
        ]);

        const despesaExternaCentavos = somar([
            a.despesaExternaCentavos,
            rateio.despesaExternaCentavos
        ]);

        const totalCentavos = somar([

            i.totalProdutosCentavos - descontoCentavos,

            a.impostoAdicionalCentavos,

            freteCentavos,

            seguroCentavos,

            outrasDespesasCentavos

        ]);

        const custoAntesCreditos = somar([
            totalCentavos,
            despesaExternaCentavos
        ]);

        if (
            a.creditoRecuperavelCentavos >
            custoAntesCreditos
        ) {

            throw new Error(
                "O crédito informado supera o custo de " +
                i.descricao + "."
            );

        }

        const custoAquisicaoCentavos =

            custoAntesCreditos -

            a.creditoRecuperavelCentavos;

        const custoCompra = Math.round(

            custoAquisicaoCentavos /

            i.quantidadeEstoque

        );

        centavos(custoCompra, "custo unitário");

        return {

            ...i,

            rateio,

            descontoCentavos,

            impostoAdicionalCentavos:
                a.impostoAdicionalCentavos,

            freteCentavos,

            seguroCentavos,

            outrasDespesasCentavos,

            despesaExternaCentavos,

            creditoRecuperavelCentavos:
                a.creditoRecuperavelCentavos,

            totalCentavos,

            custoAquisicaoCentavos,

            custoCompra

        };

    });

    const totalizar = campo =>
        somar(calculados.map(i => i[campo]));

    return {

        itens: calculados,

        ajustesGerais: gerais,

        totalProdutosCentavos:
            totalizar("totalProdutosCentavos"),

        descontoCentavos:
            totalizar("descontoCentavos"),

        impostoAdicionalCentavos:
            totalizar("impostoAdicionalCentavos"),

        freteCentavos:
            totalizar("freteCentavos"),

        seguroCentavos:
            totalizar("seguroCentavos"),

        outrasDespesasCentavos:
            totalizar("outrasDespesasCentavos"),

        despesaExternaCentavos:
            totalizar("despesaExternaCentavos"),

        creditoRecuperavelCentavos:
            totalizar("creditoRecuperavelCentavos"),

        totalCentavos:
            totalizar("totalCentavos"),

        custoAquisicaoCentavos:
            totalizar("custoAquisicaoCentavos")

    };
}


// ========================================
// LISTAR E CONSULTAR ENTRADAS
// ========================================

export function listarEntradas() {

    const bruto = localStorage.getItem(CHAVE_ENTRADAS);

    const entradas =
        bruto === null
            ? []
            : JSON.parse(bruto);

    if (

        !Array.isArray(entradas) ||

        entradas.some(e =>

            !e ||

            !/^EN\d+$/.test(e.codigo) ||

            !["pedido", "avulsa"].includes(e.tipo) ||

            !dataValida(e.dataEntrada) ||

            !Array.isArray(e.itens) ||

            !e.itens.length ||

            e.itens.some(i =>

                !i ||

                !i.produtoCodigo ||

                !Number.isSafeInteger(i.totalCentavos) ||

                i.totalCentavos < 0 ||

                !quantidadeValida(
                    i.quantidadeEstoque,
                    i.unidadeVenda
                )

            ) ||

            !Number.isSafeInteger(e.totalCentavos) ||

            e.totalCentavos !== e.itens.reduce(
                (s, i) => s + i.totalCentavos, 0
            ) ||

            (
                e.custoAquisicaoCentavos != null &&

                (
                    !Number.isSafeInteger(e.custoAquisicaoCentavos) ||

                    e.itens.some(i =>

                        !Number.isSafeInteger(i.custoAquisicaoCentavos) ||

                        i.custoAquisicaoCentavos < 0

                    ) ||

                    e.custoAquisicaoCentavos !== e.itens.reduce(
                        (s, i) => s + i.custoAquisicaoCentavos, 0
                    )
                )
            )

        ) ||

        new Set(entradas.map(e => e.codigo)).size !==
        entradas.length

    ) {

        throw new Error(
            "Histórico de entradas inválido. " +
            "Nenhum dado foi substituído."
        );

    }

    return entradas.sort((a, b) =>

        b.dataEntrada.localeCompare(a.dataEntrada) ||

        b.codigo.localeCompare(
            a.codigo,
            "pt-BR",
            { numeric: true }
        )

    );

}

export function buscarEntrada(codigo) {

    return listarEntradas().find(e =>
        e.codigo === codigo
    );

}


// ========================================
// INTEGRAÇÃO COM PEDIDOS DE COMPRA
// ========================================

export function saldoItemPedido(item) {

    return arredondar(

        item.quantidade -

        (item.quantidadeRecebida ?? 0)

    );

}

export function pedidosDisponiveisParaEntrada() {

    return listarPedidos().filter(p =>

        ["emitido", "parcial"].includes(p.status) &&

        p.itens.some(i => saldoItemPedido(i) > 0)

    );

}

export function produtosParaEntradaAvulsa() {

    return listarProdutos().filter(p =>
        p.ativo !== false
    );

}


// ========================================
// VALIDAÇÃO DO DOCUMENTO
// ========================================

function validarDocumento(dados, fornecedor, entradas) {

    const tipoDocumento =
        limpar(dados.tipoDocumento) || "nenhum";

    const numeroDocumento = limpar(dados.numeroDocumento);

    const serieDocumento = limpar(dados.serieDocumento);

    const chaveNFe = limpar(dados.chaveNFe)
        .replace(/\s/g, "");

    if (

        !["nenhum", "nf", "cupom", "outro"].includes(tipoDocumento) ||

        numeroDocumento.length > 60 ||

        serieDocumento.length > 15 ||

        (
            chaveNFe &&
            (
                tipoDocumento !== "nf" ||
                !/^\d{44}$/.test(chaveNFe)
            )
        ) ||

        (
            tipoDocumento === "nenhum" &&
            (numeroDocumento || serieDocumento || chaveNFe)
        )

    ) {

        throw new Error(
            "Confira a identificação do documento."
        );

    }

    if (

        tipoDocumento === "nf" &&

        numeroDocumento &&

        !chaveNFe &&

        (!serieDocumento || !fornecedor.fornecedorNome)

    ) {

        throw new Error(
            "Para identificar a NF pelo número, " +
            "informe fornecedor e série."
        );

    }

    const normalizarNumero = v =>
        normalizarTexto(v).replace(/^0+(?=\d)/, "");

    const repetido = entradas.some(e => {

        if (chaveNFe && e.chaveNFe === chaveNFe) {
            return true;
        }

        const mesmaOrigem =
            fornecedor.fornecedorCodigo && e.fornecedorCodigo

                ? fornecedor.fornecedorCodigo === e.fornecedorCodigo

                : Boolean(fornecedor.fornecedorNome) &&

                  normalizarTexto(fornecedor.fornecedorNome) ===
                  normalizarTexto(e.fornecedorNome);

        return tipoDocumento === "nf" &&

            e.tipoDocumento === "nf" &&

            mesmaOrigem &&

            numeroDocumento &&

            serieDocumento &&

            normalizarNumero(numeroDocumento) ===
            normalizarNumero(e.numeroDocumento) &&

            normalizarNumero(serieDocumento) ===
            normalizarNumero(e.serieDocumento);

    });

    if (repetido) {

        throw new Error(
            "Esta nota fiscal já foi lançada."
        );

    }

    return {
        tipoDocumento,
        numeroDocumento,
        serieDocumento,
        chaveNFe
    };
}


// ========================================
// HISTÓRICO DO FORNECEDOR
// ========================================

function atualizarHistoricoFornecedor(
    produto,
    fornecedorCodigo,
    item,
    entrada,
    fornecedores
) {

    if (!fornecedorCodigo) {
        return false;
    }

    const preparados = prepararVinculosProduto(
        produto,
        fornecedores
    );

    const vinculo = preparados.vinculos.find(v =>
        v.fornecedorCodigo === fornecedorCodigo
    );

    if (!vinculo) {
        return false;
    }

    vinculo.historicoPrecos.push({

        id: entrada.codigo + "-" + produto.codigo,

        data: entrada.dataEntrada,

        origem: "compra",

        precoCentavos: item.precoCentavos,

        unidadeCompra: item.unidadeCompra,

        unidadeVenda: item.unidadeVenda,

        fatorConversao: item.fatorConversao,

        registradoEm: entrada.registradoEm

    });

    produto.fornecedoresVinculados =
        normalizarVinculosFornecedores(
            preparados.vinculos,
            produto.unidade
        );

    if (preparados.pendencias.length) {

        produto.pendenciasFornecedores = [

            ...(produto.pendenciasFornecedores || []),

            ...preparados.pendencias

        ];

    }

    return true;
}


// ========================================
// GRAVAÇÃO DOS DADOS
// ========================================

function gravarEmConjunto(alteracoes) {

    const anteriores = alteracoes.map(
        ([chave]) => [
            chave,
            localStorage.getItem(chave)
        ]
    );

    const gravadas = [];

    try {

        for (const [chave, valor] of alteracoes) {

            localStorage.setItem(
                chave,
                JSON.stringify(valor)
            );

            gravadas.push(chave);

        }

    } catch (erro) {

        try {

            for (const [chave, bruto] of anteriores.reverse()) {

                if (!gravadas.includes(chave)) {
                    continue;
                }

                if (bruto === null) {

                    localStorage.removeItem(chave);

                } else {

                    localStorage.setItem(chave, bruto);

                }

            }

        } catch {

            throw new Error(
                "Falha ao restaurar os dados. " +
                "Não repita o lançamento antes de conferir estoque e entradas."
            );

        }

        throw new Error(
            "Não foi possível gravar a entrada. " +
            "Confira o armazenamento do navegador."
        );

    }

}


// ========================================
// REGISTRAR ENTRADA DEFINITIVA
// ========================================

export function registrarEntrada(dados) {

    const entradas = listarEntradas();

    const idOperacao = limpar(dados.idOperacao);

    if (!idOperacao) {

        throw new Error(
            "Identificação do lançamento ausente."
        );

    }

    const anterior = entradas.find(e =>
        e.idOperacao === idOperacao
    );

    if (anterior) {
        return anterior;
    }

    if (!["pedido", "avulsa"].includes(dados.tipo)) {

        throw new Error(
            "Selecione o tipo de entrada."
        );

    }

    const dataEntrada = limpar(dados.dataEntrada);

    if (
        !dataValida(dataEntrada) ||
        dataEntrada > dataLocal()
    ) {

        throw new Error(
            "Informe uma data de entrada válida, sem data futura."
        );

    }

    const fornecedores = listarFornecedores();

    const produtos = listarProdutos();

    const pedidos = dados.tipo === "pedido"
        ? listarPedidos()
        : [];

    const pedido = dados.tipo === "pedido"

        ? pedidos.find(p => p.codigo === dados.pedidoCodigo)

        : null;

    if (

        dados.tipo === "pedido" &&

        (
            !pedido ||

            !["emitido", "parcial"].includes(pedido.status) ||

            dataEntrada < pedido.dataPedido
        )

    ) {

        throw new Error(
            "Selecione um pedido em aberto e confira a data."
        );

    }

    const codigoFornecedor =

        pedido?.fornecedorCodigo ||

        limpar(dados.fornecedorCodigo);

    const cadastro = fornecedores.find(f =>
        f.codigo === codigoFornecedor
    );

    if (

        !pedido &&

        codigoFornecedor &&

        (!cadastro || cadastro.ativo === false)

    ) {

        throw new Error(
            "Selecione um fornecedor ativo ou informe uma compra avulsa."
        );

    }

    const fornecedor = {

        fornecedorCodigo: codigoFornecedor,

        fornecedorNome: pedido?.fornecedorNome ||

            (
                cadastro
                    ? nomeFornecedor(cadastro)
                    : limpar(dados.fornecedorNome)
            )

    };

    const observacoes = limpar(dados.observacoes);

    const fontePagamento = [
        "formaPagamento",
        "prazoPagamentoDias",
        "condicaoPagamento"
    ].some(c => Object.hasOwn(dados, c))

        ? dados

        : (pedido || {});

    const pagamento = normalizarPagamento(fontePagamento);

    const pagamentoFinal = pagamento.formaPagamento

        ? pagamento

        : recuperarPagamento(fontePagamento);

    if (

        fornecedor.fornecedorNome.length > 160 ||

        observacoes.length > 1000 ||

        pagamentoFinal.condicaoPagamento.length > 160

    ) {

        throw new Error(
            "Confira o tamanho dos campos informados."
        );

    }

    const documento = validarDocumento(
        dados,
        fornecedor,
        entradas
    );

    const sequencia = Math.max(
        0,
        ...entradas.map(e => Number(e.codigo.slice(2)))
    ) + 1;

    if (!Number.isSafeInteger(sequencia)) {

        throw new Error(
            "Limite de numeração atingido."
        );

    }

    const entrada = {

        codigo: "EN" +
            String(sequencia).padStart(6, "0"),

        idOperacao,

        tipo: dados.tipo,

        pedidoCodigo: pedido?.codigo || "",

        ...fornecedor,

        ...documento,

        dataEntrada,

        ...pagamentoFinal,

        observacoes,

        registradoEm: new Date().toISOString()

    };

    if (!Array.isArray(dados.itens) || !dados.itens.length) {

        throw new Error(
            "Adicione pelo menos um produto recebido."
        );

    }

    const vistos = new Set();

    const itensPreparados = dados.itens.map(i => {

        const produto = produtos.find(p =>
            p.codigo === i.produtoCodigo
        );

        const itemPedido = pedido?.itens.find(p =>
            p.produtoCodigo === i.produtoCodigo
        );

        if (

            !produto ||

            (!pedido && produto.ativo === false) ||

            (pedido && !itemPedido) ||

            vistos.has(i.produtoCodigo)

        ) {

            throw new Error(
                "Produto indisponível ou repetido na entrada."
            );

        }

        vistos.add(i.produtoCodigo);

        if (
            itemPedido &&
            itemPedido.unidadeVenda !== produto.unidade
        ) {

            throw new Error(
                "A unidade de estoque do produto foi alterada."
            );

        }

        if (
            itemPedido &&
            i.quantidade > saldoItemPedido(itemPedido)
        ) {

            throw new Error(
                "Quantidade recebida acima do saldo de " +
                produto.descricao + "."
            );

        }

        if (

            itemPedido &&

            i.precoCentavos !== itemPedido.precoCentavos &&

            dados.confirmarDivergencias !== true

        ) {

            throw new Error(
                "Confirme a diferença de preço em relação ao pedido."
            );

        }

        return {

            produtoCodigo: produto.codigo,

            descricao: produto.descricao,

            unidadeCompra:
                itemPedido?.unidadeCompra || i.unidadeCompra,

            unidadeVenda: produto.unidade,

            fatorConversao:
                itemPedido?.fatorConversao ?? i.fatorConversao,

            quantidade: i.quantidade,

            precoCentavos: i.precoCentavos,

            quantidadeBonificadaEstoque:
                i.quantidadeBonificadaEstoque ?? 0,

            ajustesItem: i.ajustesItem,

            precoPedidoCentavos:
                itemPedido?.precoCentavos ?? null

        };

    });

    const composicao = calcularComposicaoEntrada(

        itensPreparados,

        dados.ajustesGerais

    );

    const totalDocumentoCentavos =
        dados.totalDocumentoCentavos ?? null;

    if (

        totalDocumentoCentavos !== null &&

        centavos(
            totalDocumentoCentavos,
            "total do documento"
        ) !== composicao.totalCentavos

    ) {

        throw new Error(
            "O total calculado difere do documento. " +
            "Confira impostos, descontos e despesas."
        );

    }

    if (

        composicao.itens.some(i => i.custoCompra === 0) &&

        dados.confirmarCustoZero !== true

    ) {

        throw new Error(
            "Há produto com custo unitário zero. Confira antes de registrar."
        );

    }

    Object.assign(
        entrada,
        composicao,
        { totalDocumentoCentavos }
    );


    // PRESERVAR DADOS EXTRAÍDOS DO XML

    if (dados.xmlNFe) {

        if (

            dados.xmlNFe.chaveNFe !== documento.chaveNFe ||

            dados.xmlNFe.totalDocumentoCentavos !==
            composicao.totalCentavos

        ) {

            throw new Error(
                "Dados do XML divergentes da entrada."
            );

        }

        entrada.xmlNFe = JSON.parse(
            JSON.stringify(dados.xmlNFe)
        );

        entrada.origemImportacao = "xml";

    }


    // ATUALIZAR ESTOQUE E CUSTOS

    entrada.itens = composicao.itens.map(calculo => {

        const produto = produtos.find(p =>
            p.codigo === calculo.produtoCodigo
        );

        const itemPedido = pedido?.itens.find(p =>
            p.produtoCodigo === calculo.produtoCodigo
        );

        const { quantidade, custoCompra } = calculo;

        const estoqueAnterior = produto.estoque;

        const estoqueAtual = arredondar(

            estoqueAnterior +

            calculo.quantidadeEstoque

        );

        const custoAnterior = produto.custo;

        const custoMedioAnterior =

            produto.custoMedio ??

            custoAnterior;

        if (

            !Number.isFinite(estoqueAnterior) ||

            estoqueAnterior < 0 ||

            !quantidadeValida(estoqueAtual, produto.unidade) ||

            !Number.isSafeInteger(custoMedioAnterior) ||

            custoMedioAnterior < 0

        ) {

            throw new Error(
                "Estoque ou custo inválido em " +
                produto.descricao + "."
            );

        }

        const custoMedio = Math.round(

            (

                estoqueAnterior * custoMedioAnterior +

                calculo.custoAquisicaoCentavos

            ) / estoqueAtual

        );

        centavos(custoMedio, "custo médio");

        const item = {

            ...calculo,

            estoqueAnterior,

            estoqueAtual,

            custoAnterior,

            custoMedioAnterior,

            custoMedio,

            vendaCentavos: produto.venda,

            vendaAbaixoCusto: produto.venda < custoCompra

        };

        item.historicoFornecedorAtualizado =
            atualizarHistoricoFornecedor(

                produto,

                codigoFornecedor,

                item,

                entrada,

                fornecedores

            );

        produto.estoque = estoqueAtual;

        produto.custoMedio = custoMedio;

        if (

            !produto.dataUltimaCompra ||

            dataEntrada >= produto.dataUltimaCompra

        ) {

            produto.custo = custoCompra;

            produto.custoUltimaCompra = custoCompra;

            produto.dataUltimaCompra = dataEntrada;

            if (

                custoAnterior !== produto.custo ||

                produto.venda >= produto.custo

            ) {

                produto.precoAbaixoCustoAutorizado = false;

            }

        }

        const classificacao = descreverClassificacao(produto);

        produto.historico = [{

            data: entrada.registradoEm,

            tipo: "Entrada de mercadorias " + entrada.codigo,

            entradaCodigo: entrada.codigo,

            classificacaoAnterior: classificacao,

            classificacaoAtual: classificacao,

            custoAnterior,

            custo: produto.custo,

            vendaAnterior: produto.venda,

            venda: produto.venda,

            estoqueAnterior,

            estoqueAtual,

            custoMedioAnterior,

            custoMedio,

            precoAbaixoCustoAutorizado:
                produto.precoAbaixoCustoAutorizado === true,

            prejuizoBrutoUnitario: Math.max(
                0,
                produto.custo - produto.venda
            )

        }, ...(produto.historico || [])];

        if (itemPedido) {

            itemPedido.quantidadeRecebida = arredondar(

                (itemPedido.quantidadeRecebida ?? 0) +

                quantidade

            );

        }

        return item;

    });

    const alteracoes = [

        [CHAVE_PRODUTOS, produtos],

        [CHAVE_ENTRADAS, [...entradas, entrada]]

    ];

    if (pedido) {

        pedido.status = pedido.itens.every(i =>
            saldoItemPedido(i) === 0
        )

            ? "recebido"

            : "parcial";

        pedido.atualizadoEm = entrada.registradoEm;

        pedido.recebidoEm = pedido.status === "recebido"
            ? entrada.registradoEm
            : null;

        alteracoes.push([
            CHAVE_PEDIDOS,
            pedidos
        ]);

    }

    gravarEmConjunto(alteracoes);

    return entrada;
}


// ========================================
// PREPARAR ENTRADA IMPORTADA PELO XML
// ========================================

export function prepararEntradaXml(
    nota,
    fornecedorCodigo,
    pedidoCodigo = ""
) {

    if (

        !nota?.podeImportar ||

        nota.bloqueios?.length ||

        !Array.isArray(nota.itens) ||

        !nota.itens.length ||

        !/^\d{44}$/.test(nota.chaveNFe || "")

    ) {

        throw new Error(
            "A nota possui pendências que impedem a entrada."
        );

    }

    if (listarEntradas().some(e =>
        e.chaveNFe === nota.chaveNFe
    )) {

        throw new Error(
            "Esta nota fiscal já foi lançada."
        );

    }

    const doc = v => limpar(v)
        .toUpperCase()
        .replace(/[\s./-]/g, "");

    const fornecedores = listarFornecedores();

    const fornecedor = fornecedores.find(f =>

        f.codigo === fornecedorCodigo &&

        f.ativo !== false &&

        doc(f.documento) &&

        doc(f.documento) === doc(nota.fornecedor.documento)

    );

    if (!fornecedor) {

        throw new Error(
            "Cadastre ou vincule o fornecedor da nota."
        );

    }

    const produtos = listarProdutos();

    const catalogo = produtos.map(produto => ({

        produto,

        vinculos: prepararVinculosProduto(
            produto,
            fornecedores
        ).vinculos

    }));

    const usados = new Set();

    const itens = nota.itens.map(item => {

        const encontrados = catalogo.filter(c =>

            c.vinculos.some(v =>

                v.fornecedorCodigo === fornecedorCodigo &&

                limpar(v.codigoProduto) ===
                limpar(item.codigoFornecedor)

            )

        );

        if (

            encontrados.length !== 1 ||

            encontrados[0].produto.ativo === false

        ) {

            throw new Error(
                "Vincule o produto " +
                item.descricao +
                " ao fornecedor."
            );

        }

        const { produto, vinculos } = encontrados[0];

        if (usados.has(produto.codigo)) {

            throw new Error(
                "A nota possui mais de uma linha para " +
                produto.descricao +
                ". O agrupamento ainda exige conferência específica."
            );

        }

        usados.add(produto.codigo);

        const v = vinculos.find(v =>
            v.fornecedorCodigo === fornecedorCodigo
        );

        return {

            produtoCodigo: produto.codigo,

            descricao: produto.descricao,

            unidadeCompra: v.unidadeCompra,

            unidadeVenda: produto.unidade,

            fatorConversao: v.fatorConversao,

            quantidade: item.quantidade,

            precoCentavos: item.precoCentavos,

            quantidadeBonificadaEstoque: 0,

            ajustesItem: item.ajustesItem,

            nItemXml: item.nItem,

            unidadeXml: item.unidadeXml

        };

    });

    const composicao = calcularComposicaoEntrada(itens);

    if (

        composicao.totalCentavos !== nota.totalDocumentoCentavos ||

        composicao.totalProdutosCentavos !== nota.valorProdutosCentavos ||

        composicao.itens.some((i, n) =>

            i.totalCentavos !==
            nota.itens[n].totalCalculadoCentavos ||

            i.totalProdutosCentavos !==
            nota.itens[n].valorProdutosCentavos

        )

    ) {

        throw new Error(
            "Os valores calculados não conferem com o XML."
        );

    }


    // CONFERIR PEDIDO VINCULADO

    let pedido = null;

    let divergencias = false;

    if (pedidoCodigo) {

        pedido = pedidosDisponiveisParaEntrada().find(p =>

            p.codigo === pedidoCodigo &&

            p.fornecedorCodigo === fornecedorCodigo

        );

        if (!pedido) {

            throw new Error(
                "Selecione um pedido em aberto deste fornecedor."
            );

        }

        for (const i of itens) {

            const pi = pedido.itens.find(p =>
                p.produtoCodigo === i.produtoCodigo
            );

            if (

                !pi ||

                i.quantidade > saldoItemPedido(pi) ||

                i.unidadeCompra !== pi.unidadeCompra ||

                i.unidadeVenda !== pi.unidadeVenda ||

                i.fatorConversao !== pi.fatorConversao

            ) {

                throw new Error(
                    "O pedido não corresponde às quantidades ou conversões de " +
                    i.descricao + "."
                );

            }

            if (i.precoCentavos !== pi.precoCentavos) {
                divergencias = true;
            }

        }

    }

    return {

        fornecedor,

        itens,

        composicao,

        pedido,

        divergencias

    };

}


// ========================================
// CONFIRMAR RECEBIMENTO DA NF-e
// ========================================

export function registrarEntradaXml({

    nota,

    fornecedorCodigo,

    dataEntrada,

    pedidoCodigo = "",

    confirmarRecebimento = false,

    confirmarDivergencias = false,

    confirmarCustoZero = false

}) {

    if (confirmarRecebimento !== true) {

        throw new Error(
            "Confirme o recebimento integral e as conversões das mercadorias."
        );

    }

    const preparado = prepararEntradaXml(

        nota,

        fornecedorCodigo,

        pedidoCodigo

    );

    if (
        preparado.divergencias &&
        confirmarDivergencias !== true
    ) {

        throw new Error(
            "Confirme a diferença de preços em relação ao pedido."
        );

    }

    if (dataEntrada < nota.dataEmissao) {

        throw new Error(
            "A data de entrada não pode ser anterior à emissão da nota."
        );

    }


    // PRESERVAR PARCELAS

    const parcelas = nota.parcelas.map(p => {

        if (

            !dataValida(p.vencimento) ||

            !Number.isSafeInteger(p.valorCentavos) ||

            p.valorCentavos < 0

        ) {

            throw new Error("Parcela inválida.");

        }

        return {

            numero: limpar(p.numero),

            vencimento: p.vencimento,

            valorCentavos: p.valorCentavos

        };

    });

    const pagamentos = nota.pagamentos.map(p => ({

        codigoXml: limpar(p.codigoXml),

        formaPagamento: limpar(p.formaPagamento),

        valorCentavos: centavos(
            p.valorCentavos,
            "pagamento"
        ),

        indicadorPrazo: limpar(p.indicadorPrazo)

    }));

    const formas = {

        boleto: "Boleto",

        pix: "Pix",

        dinheiro: "Dinheiro",

        cartao: "Cartão"

    };

    const nomes = [...new Set(

        pagamentos.map(p =>
            formas[p.formaPagamento] || "Outro"
        )

    )];

    const condicaoPagamento =

        (nomes.join(" / ") || "Conforme XML") +

        (
            parcelas.length

                ? " — " + parcelas.length + " parcela(s)"

                : ""
        );


    // PRESERVAR DADOS EXTRAÍDOS DA NOTA

    const xmlNFe = {

        chaveNFe: nota.chaveNFe,

        numeroDocumento: nota.numeroDocumento,

        serieDocumento: nota.serieDocumento,

        dataEmissao: nota.dataEmissao,

        fornecedor: nota.fornecedor,

        destinatario: nota.destinatario,

        statusAutorizacao: nota.statusAutorizacao,

        valorProdutosCentavos: nota.valorProdutosCentavos,

        outrasDespesasCentavos: nota.outrasDespesasCentavos,

        totalDocumentoCentavos: nota.totalDocumentoCentavos,

        totalRtcCentavos: nota.totalRtcCentavos,

        parcelas,

        pagamentos,

        avisos: nota.avisos || [],

        observacoes: nota.observacoes || "",

        itens: nota.itens.map((item, n) => ({

            ...item,

            produtoCodigo:
                preparado.itens[n].produtoCodigo,

            unidadeCompra:
                preparado.itens[n].unidadeCompra,

            unidadeVenda:
                preparado.itens[n].unidadeVenda,

            fatorConversao:
                preparado.itens[n].fatorConversao

        }))

    };


    // CONFIRMAR A MOVIMENTAÇÃO

    return registrarEntrada({

        idOperacao: "XML-" + nota.chaveNFe,

        tipo: preparado.pedido
            ? "pedido"
            : "avulsa",

        pedidoCodigo: preparado.pedido?.codigo || "",

        fornecedorCodigo,

        dataEntrada,

        tipoDocumento: "nf",

        numeroDocumento: nota.numeroDocumento,

        serieDocumento: nota.serieDocumento,

        chaveNFe: nota.chaveNFe,

        totalDocumentoCentavos: nota.totalDocumentoCentavos,

        condicaoPagamento,

        observacoes: "Importação de NF-e por XML.",

        itens: preparado.itens,

        ajustesGerais: {},

        confirmarDivergencias,

        confirmarCustoZero,

        xmlNFe

    });

}