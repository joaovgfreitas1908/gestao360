// Gestão360 — indicadores gerenciais de setores.

import {
    CHAVE_PRODUTOS,
    listarProdutos,
    listarClassificacoes,
    normalizarTexto
} from "./produtos-dados.js";

import { listarSetores } from "./setores-dados.js";
import { listarEntradas } from "./entradas-dados.js";
import { dataLocal } from "./pedidos-dados.js";

const texto = v => String(v ?? "").trim();

const chave = v =>
    normalizarTexto(v).replace(/\s+/g, " ");

const SEM_SETOR = "sem-setor";

// VALIDACAO DE DATAS

function dataValida(valor) {
    if (
        typeof valor !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(valor)
    ) {
        return false;
    }

    const data = new Date(valor + "T00:00:00Z");

    return Number.isFinite(data.getTime()) &&
        data.toISOString().slice(0, 10) === valor;
}

function validarPeriodo({
    inicio = "",
    fim = ""
} = {}) {
    if (
        (inicio && !dataValida(inicio)) ||
        (fim && !dataValida(fim)) ||
        (inicio && fim && inicio > fim)
    ) {
        throw new Error(
            "Confira as datas do período."
        );
    }

    return {
        inicio,
        fim
    };
}

// FILTROS DE PERIODO

export function obterPeriodoSetores(
    tipo = "mes",
    {
        inicio = "",
        fim = "",
        hoje = dataLocal()
    } = {}
) {
    if (!dataValida(hoje)) {
        throw new Error(
            "Data de referência inválida."
        );
    }

    function diasAtras(dias) {
        const data = new Date(
            hoje + "T00:00:00Z"
        );

        data.setUTCDate(
            data.getUTCDate() - dias
        );

        return data.toISOString().slice(0, 10);
    }

    switch (tipo) {

        case "hoje":
            return {
                inicio: hoje,
                fim: hoje
            };

        case "semana": {
            const diaSemana = new Date(
                hoje + "T00:00:00Z"
            ).getUTCDay();

            return {
                inicio: diasAtras(
                    (diaSemana + 6) % 7
                ),
                fim: hoje
            };
        }

        case "7dias":
            return {
                inicio: diasAtras(6),
                fim: hoje
            };

        case "30dias":
            return {
                inicio: diasAtras(29),
                fim: hoje
            };

        case "mes":
            return {
                inicio: hoje.slice(0, 7) + "-01",
                fim: hoje
            };

        case "ano":
            return {
                inicio: hoje.slice(0, 4) + "-01-01",
                fim: hoje
            };

        case "todos":
            return {
                inicio: "",
                fim: ""
            };

        case "personalizado":

            if (!inicio || !fim) {
                throw new Error(
                    "Informe o início e o fim do período."
                );
            }

            return validarPeriodo({
                inicio,
                fim
            });

        default:
            throw new Error(
                "Selecione um período válido."
            );
    }
}

// OPERACOES MONETARIAS

function centavosValidos(valor) {
    return Number.isSafeInteger(valor) &&
        valor >= 0;
}

function somarCentavos(a, b) {

    const total = a + b;

    if (!centavosValidos(total)) {

        throw new Error(
            "Valor monetário inválido nos indicadores."
        );
    }

    return total;
}

function percentual(parte, total) {

    return total > 0

        ? parte / total * 100

        : null;
}

// INDICADORES DE VENDAS

function indicadoresVendas() {

    return {
        disponivel: false,

        faturamentoCentavos: null,

        cmvCentavos: null,

        lucroBrutoCentavos: null,

        margemBrutaPercentual: null,

        participacaoFaturamentoPercentual: null,

        atingimentoMetaFaturamentoPercentual: null
    };
}

// ESTRUTURA DOS INDICADORES

function criarGrupo({
    id,
    nome,
    tipo = "cadastrado",
    ativo = null,
    metaFaturamentoCentavos = null,
    metaMargemPercentual = null
}) {

    return {
        id,
        nome,
        tipo,
        ativo,

        metaFaturamentoCentavos,
        metaMargemPercentual,

        totalProdutos: 0,
        produtosAtivos: 0,
        produtosInativos: 0,

        semEstoque: 0,
        estoqueNegativo: 0,
        emReposicao: 0,

        produtosEstoqueInvalido: 0,
        produtosSemValorEstoque: 0,

        valorEstoqueCentavos: 0,

        comprasCentavos: 0,
        custoAquisicaoCentavos: 0,

        itensSemCustoAquisicao: 0,
        itensComprados: 0,

        itensClassificacaoAtual: 0,
        itensSemClassificacao: 0,

        produtos: [],

        _entradas: new Set(),

        _fornecedores: new Set(),

        _comprasDia: new Map(),

        _comprasProduto: new Map(),

        vendas: indicadoresVendas()
    };
}

// INDICADORES DE PRODUTOS E ESTOQUE

function incluirProduto(grupo, produto) {

    const ativo = produto.ativo !== false;

    const estoqueValido =
        Number.isFinite(produto.estoque);

    const estoque = estoqueValido

        ? produto.estoque

        : null;

    const custo =
        produto.custoMedio ?? produto.custo;

    const minimo =
        Number.isFinite(produto.minimo) &&
        produto.minimo >= 0

            ? produto.minimo

            : null;

    const semEstoque =
        ativo &&
        estoqueValido &&
        estoque <= 0;

    // CALCULO CORRIGIDO DA REPOSICAO

    const emReposicao =
        ativo &&
        estoqueValido &&
        (
            semEstoque ||
            (
                minimo !== null &&
                estoque <= minimo
            )
        );

    const valor =
        estoqueValido &&
        centavosValidos(custo)

            ? Math.round(
                Math.max(0, estoque) * custo
            )

            : null;

    const valorValido =
        centavosValidos(valor);

    grupo.totalProdutos++;

    if (ativo) {

        grupo.produtosAtivos++;

    } else {

        grupo.produtosInativos++;
    }

    if (semEstoque) {

        grupo.semEstoque++;
    }

    if (emReposicao) {

        grupo.emReposicao++;
    }

    if (estoqueValido && estoque < 0) {

        grupo.estoqueNegativo++;
    }

    if (!estoqueValido) {

        grupo.produtosEstoqueInvalido++;
    }

    if (valorValido) {

        grupo.valorEstoqueCentavos =
            somarCentavos(
                grupo.valorEstoqueCentavos,
                valor
            );

    } else {

        grupo.produtosSemValorEstoque++;
    }

    grupo.produtos.push({

        codigo: produto.codigo,

        descricao: produto.descricao,

        categoria: produto.categoria || "",

        subcategoria: produto.subcategoria || "",

        ativo,

        unidade: produto.unidade || "",

        estoque,

        minimo,

        custoCentavos:

            centavosValidos(custo)

                ? custo

                : null,

        valorEstoqueCentavos:

            valorValido

                ? valor

                : null,

        semEstoque: semEstoque,

        emReposicao: emReposicao
    });
}

// IDENTIFICACAO DO FORNECEDOR

function chaveFornecedor(entrada) {

    return entrada.fornecedorCodigo

        ? "codigo:" + entrada.fornecedorCodigo

        : texto(entrada.fornecedorNome)

            ? "nome:" + chave(entrada.fornecedorNome)

            : "";
}

// INDICADORES DE COMPRAS

function incluirCompra(
    grupo,
    entrada,
    item,
    origem
) {

    if (!centavosValidos(item.totalCentavos)) {

        throw new Error(
            "Existe uma compra com valor inválido."
        );
    }

    grupo.comprasCentavos =
        somarCentavos(
            grupo.comprasCentavos,
            item.totalCentavos
        );

    const custo =
        item.custoAquisicaoCentavos;

    if (centavosValidos(custo)) {

        grupo.custoAquisicaoCentavos =
            somarCentavos(
                grupo.custoAquisicaoCentavos,
                custo
            );

    } else {

        grupo.itensSemCustoAquisicao++;
    }

    grupo.itensComprados++;

    grupo._entradas.add(
        entrada.codigo
    );

    const fornecedor =
        chaveFornecedor(entrada);

    if (fornecedor) {

        grupo._fornecedores.add(
            fornecedor
        );
    }

    if (origem === "cadastroAtual") {

        grupo.itensClassificacaoAtual++;
    }

    if (origem === "semClassificacao") {

        grupo.itensSemClassificacao++;
    }

    // COMPRAS POR DIA

    const dia = entrada.dataEntrada;

    grupo._comprasDia.set(

        dia,

        somarCentavos(
            grupo._comprasDia.get(dia) || 0,
            item.totalCentavos
        )
    );

    // COMPRAS POR PRODUTO

    const codigo = item.produtoCodigo;

    const produto =
        grupo._comprasProduto.get(codigo) || {

            codigo,

            descricao:
                item.descricao || codigo,

            comprasCentavos: 0,

            linhas: 0
        };

    produto.comprasCentavos =
        somarCentavos(
            produto.comprasCentavos,
            item.totalCentavos
        );

    produto.linhas++;

    grupo._comprasProduto.set(
        codigo,
        produto
    );
}

// FINALIZACAO DOS INDICADORES

function finalizarGrupo(grupo) {

    const {
        _entradas,
        _fornecedores,
        _comprasDia,
        _comprasProduto,
        ...dados
    } = grupo;

    return {
        ...dados,

        valorEstoqueCentavos:

            grupo.produtosSemValorEstoque

                ? null

                : grupo.valorEstoqueCentavos,

        custoAquisicaoCentavos:

            grupo.itensSemCustoAquisicao

                ? null

                : grupo.custoAquisicaoCentavos,

        entradas:
            _entradas.size,

        fornecedoresCompras:
            _fornecedores.size,

        comprasPorDia:

            [..._comprasDia].map(
                ([data, comprasCentavos]) => ({
                    data,
                    comprasCentavos
                })
            ).sort(
                (a, b) =>
                    a.data.localeCompare(b.data)
            ),

        comprasPorProduto:

            [..._comprasProduto.values()].sort(
                (a, b) =>

                    b.comprasCentavos -
                    a.comprasCentavos ||

                    a.descricao.localeCompare(
                        b.descricao,
                        "pt-BR"
                    )
            ),

        produtos:

            [...dados.produtos].sort(
                (a, b) =>

                    Number(b.emReposicao) -
                    Number(a.emReposicao) ||

                    a.descricao.localeCompare(
                        b.descricao,
                        "pt-BR"
                    )
            )
    };
}

// CALCULO GERAL DO DASHBOARD

export function calcularDashboardSetores({
    setores = [],
    produtos = [],
    entradas = [],
    periodo = {},
    estoqueDemonstrativo = false
} = {}) {

    const {
        inicio,
        fim
    } = validarPeriodo(periodo);

    const grupos = new Map();

    const total = criarGrupo({
        id: "total",
        nome: "Todos os setores",
        tipo: "total"
    });

    // GRUPOS POR SETOR

    for (const setor of setores) {

        grupos.set(

            setor.id,

            criarGrupo({

                id: setor.id,

                nome: setor.nome,

                ativo: setor.ativo,

                metaFaturamentoCentavos:
                    setor.metaFaturamentoCentavos ?? null,

                metaMargemPercentual:
                    setor.metaMargemPercentual ?? null
            })
        );
    }

    const produtosPorCodigo = new Map(

        produtos.map(
            p => [p.codigo, p]
        )
    );

    const setoresPorNome = new Map();

    const nomesHistoricos = [];

    // SETORES RENOMEADOS

    for (const setor of setores) {

        const nomes = [

            setor.nome,

            ...(setor.nomesAnteriores || [])
        ];

        for (const nome of nomes) {

            const normalizado = chave(nome);

            if (!normalizado) continue;

            setoresPorNome.set(
                normalizado,
                setor.id
            );

            nomesHistoricos.push({

                nome,

                normalizado
            });
        }
    }

    nomesHistoricos.sort(

        (a, b) =>

            b.normalizado.length -
            a.normalizado.length
    );

    function setorDeClassificacao(classificacao) {

        const valor = chave(classificacao);

        const conhecido = nomesHistoricos.find(

            ({ normalizado }) =>

                valor === normalizado ||

                valor.startsWith(
                    normalizado + " / "
                )
        );

        return conhecido?.nome ||

            texto(classificacao).split(" / ")[0];
    }

    // LOCALIZACAO DOS SETORES

    function obterGrupo(setorId, nomeSetor) {

        const id = texto(setorId);

        const nome = texto(nomeSetor);

        if (id && grupos.has(id)) {

            return grupos.get(id);
        }

        if (!id && nome) {

            const existente =
                setoresPorNome.get(chave(nome));

            if (existente) {

                return grupos.get(existente);
            }
        }

        const grupoId = id

            ? "historico-id:" + id

            : nome

                ? "historico-nome:" + chave(nome)

                : SEM_SETOR;

        if (!grupos.has(grupoId)) {

            grupos.set(

                grupoId,

                criarGrupo({

                    id: grupoId,

                    nome:

                        nome ||

                        (
                            id

                                ? "Setor removido"

                                : "Sem setor identificado"
                        ),

                    tipo:

                        id || nome

                            ? "historico"

                            : "semSetor"
                })
            );
        }

        return grupos.get(grupoId);
    }

    // PROCESSAMENTO DO ESTOQUE

    for (const produto of produtos) {

        const grupo = obterGrupo(
            produto.setorId,
            produto.setor
        );

        incluirProduto(
            grupo,
            produto
        );

        incluirProduto(
            total,
            produto
        );
    }

    // PROCESSAMENTO DAS COMPRAS CONFIRMADAS

    for (const entrada of entradas) {

        if (!dataValida(entrada.dataEntrada)) {

            throw new Error(
                "Existe uma entrada com data inválida."
            );
        }

        if (
            inicio &&
            entrada.dataEntrada < inicio
        ) continue;

        if (
            fim &&
            entrada.dataEntrada > fim
        ) continue;

        for (const item of entrada.itens) {

            const produto =
                produtosPorCodigo.get(
                    item.produtoCodigo
                );

            const historico =
                Array.isArray(produto?.historico)

                    ? produto.historico.find(

                        h =>

                            h.entradaCodigo ===
                                entrada.codigo &&

                            texto(h.classificacaoAtual)
                    )

                    : null;

            let id = texto(item.setorId);

            let nome = texto(item.setor);

            let origem = "historico";

            if (!nome && historico) {

                nome = setorDeClassificacao(
                    historico.classificacaoAtual
                );
            }

            // REGISTROS SEM CLASSIFICACAO HISTORICA

            if (!id && !nome) {

                id = texto(
                    produto?.setorId
                );

                nome = texto(
                    produto?.setor
                );

                origem = id || nome

                    ? "cadastroAtual"

                    : "semClassificacao";
            }

            const grupo = obterGrupo(
                id,
                nome
            );

            incluirCompra(
                grupo,
                entrada,
                item,
                origem
            );

            incluirCompra(
                total,
                entrada,
                item,
                origem
            );
        }
    }

    // TOTALIZACAO

    const totais = finalizarGrupo(total);

    const linhas = [...grupos.values()].map(
        grupo => {

            const dados = finalizarGrupo(grupo);

            return {
                ...dados,

                participacaoComprasPercentual:

                    percentual(
                        dados.comprasCentavos,
                        totais.comprasCentavos
                    ),

                participacaoEstoquePercentual:

                    dados.valorEstoqueCentavos === null ||

                    totais.valorEstoqueCentavos === null

                        ? null

                        : percentual(
                            dados.valorEstoqueCentavos,
                            totais.valorEstoqueCentavos
                        )
            };
        }

    ).sort(

        (a, b) =>

            a.nome.localeCompare(
                b.nome,
                "pt-BR",
                { sensitivity: "base" }
            )
    );

    return {

        periodo: {
            inicio,
            fim
        },

        estoqueDemonstrativo,

        vendasDisponiveis: false,

        totalSetores:
            setores.length,

        setoresAtivos:

            setores.filter(
                s => s.ativo
            ).length,

        totais,

        setores: linhas
    };
}

// INTEGRACAO COM OS MODULOS DO GESTAO360

export function obterDashboardSetores(
    periodo = obterPeriodoSetores()
) {

    const estoqueDemonstrativo =

        localStorage.getItem(
            CHAVE_PRODUTOS
        ) === null;

    listarClassificacoes();

    return calcularDashboardSetores({

        setores: listarSetores(),

        produtos: listarProdutos(),

        entradas: listarEntradas(),

        periodo,

        estoqueDemonstrativo
    });
}