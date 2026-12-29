import {
    listarSetores,
    listarClassificacoesEstruturadas,
    adicionarClassificacaoEstruturada,
    resolverClassificacao
} from "./setores-dados.js";

const demonstrativos = [
    { codigo: "000001", ean: "2000000000001", descricao: "Banana prata", setor: "Hortifruti", categoria: "Frutas", subcategoria: "Banana", fornecedor: "Fornecedor Hortifruti A", unidade: "KG", custo: 370, venda: 599, estoque: 38.5, minimo: 15, ativo: true },
    { codigo: "000002", ean: "2000000000002", descricao: "Tomate", setor: "Hortifruti", categoria: "Legumes", subcategoria: "Tomate", fornecedor: "Fornecedor Hortifruti A", unidade: "KG", custo: 420, venda: 699, estoque: 6.2, minimo: 10, ativo: true },
    { codigo: "000003", ean: "2000000000003", descricao: "Arroz tipo 1 5 kg", setor: "Mercearia", categoria: "Grãos e cereais", subcategoria: "Arroz", fornecedor: "Distribuidora Exemplo", unidade: "UN", custo: 1890, venda: 2490, estoque: 32, minimo: 8, ativo: true },
    { codigo: "000004", ean: "2000000000004", descricao: "Leite integral 1 L", setor: "Laticínios", categoria: "Leites", subcategoria: "Integral", fornecedor: "Fornecedor Laticínios", unidade: "UN", custo: 385, venda: 549, estoque: 0, minimo: 12, ativo: true },
    { codigo: "000005", ean: "2000000000005", descricao: "Ovos brancos 12 un.", setor: "Mercearia", categoria: "Ovos", subcategoria: "Ovos brancos", fornecedor: "Distribuidora Exemplo", unidade: "DZ", custo: 850, venda: 1299, estoque: 24, minimo: 6, ativo: true },
    { codigo: "000006", ean: "2000000000006", descricao: "Café torrado 500 g", setor: "Mercearia", categoria: "Cafés", subcategoria: "Café torrado", fornecedor: "Distribuidora Exemplo", unidade: "UN", custo: 1650, venda: 2290, estoque: 14, minimo: 5, ativo: true },
    { codigo: "000007", ean: "2000000000007", descricao: "Batata inglesa", setor: "Hortifruti", categoria: "Tubérculos", subcategoria: "Batata", fornecedor: "Fornecedor Hortifruti B", unidade: "KG", custo: 290, venda: 499, estoque: 42, minimo: 15, ativo: true },
    { codigo: "000008", ean: "2000000000008", descricao: "Maçã nacional", setor: "Hortifruti", categoria: "Frutas", subcategoria: "Maçã", fornecedor: "Fornecedor Hortifruti B", unidade: "KG", custo: 650, venda: 999, estoque: 4, minimo: 8, ativo: true },
    { codigo: "000009", ean: "2000000000009", descricao: "Manteiga 200 g", setor: "Laticínios", categoria: "Manteigas", subcategoria: "Manteiga", fornecedor: "Fornecedor Laticínios", unidade: "UN", custo: 950, venda: 1390, estoque: 20, minimo: 5, ativo: true },
    { codigo: "000010", ean: "2000000000010", descricao: "Açúcar refinado 1 kg", setor: "Mercearia", categoria: "Açúcares", subcategoria: "Refinado", fornecedor: "Distribuidora Exemplo", unidade: "UN", custo: 310, venda: 459, estoque: 35, minimo: 10, ativo: true },
    { codigo: "000011", ean: "2000000000011", descricao: "Sabão em pó 800 g", setor: "Limpeza", categoria: "Lavanderia", subcategoria: "Sabão em pó", fornecedor: "Fornecedor Limpeza", unidade: "UN", custo: 750, venda: 1090, estoque: 12, minimo: 4, ativo: true },
    { codigo: "000012", ean: "2000000000012", descricao: "Iogurte de morango 170 g", setor: "Laticínios", categoria: "Iogurtes", subcategoria: "Morango", fornecedor: "Fornecedor Laticínios", unidade: "UN", custo: 180, venda: 299, estoque: 0, minimo: 6, ativo: false }
];

// SETORES E CATEGORIAS INICIAIS

const setoresIniciais = {
    "Hortifruti": [
        "Frutas", "Verduras", "Legumes",
        "Tubérculos", "Temperos frescos", "Ervas"
    ],

    "Mercearia": [
        "Grãos e cereais", "Massas", "Farinhas",
        "Açúcares", "Cafés", "Chás", "Óleos e azeites",
        "Molhos e condimentos", "Enlatados e conservas",
        "Ovos", "Biscoitos", "Matinais"
    ],

    "Bomboniere": [
        "Chocolates", "Balas e caramelos", "Chicletes",
        "Doces", "Pirulitos", "Confeitos"
    ],

    "Bebidas": [
        "Águas", "Refrigerantes", "Sucos",
        "Energéticos", "Isotônicos", "Bebidas alcoólicas"
    ],

    "Laticínios": [
        "Leites", "Queijos", "Iogurtes",
        "Manteigas", "Requeijões", "Frios", "Creme de leite"
    ],

    "Padaria": [
        "Pães", "Bolos", "Pães de queijo",
        "Confeitaria", "Salgados"
    ],

    "Açougue": [
        "Carnes bovinas", "Carnes suínas",
        "Aves", "Cortes especiais", "Embutidos"
    ],

    "Congelados": [
        "Pizzas", "Sorvetes", "Empanados",
        "Massas congeladas", "Vegetais congelados",
        "Pratos prontos"
    ],

    "Limpeza": [
        "Lavanderia", "Detergentes", "Desinfetantes",
        "Limpeza geral", "Esponjas e panos",
        "Acessórios de limpeza"
    ],

    "Higiene e perfumaria": [
        "Higiene bucal", "Higiene corporal",
        "Cabelos", "Desodorantes", "Papel higiênico",
        "Cuidados pessoais"
    ],

    "Pet shop": [
        "Rações", "Petiscos",
        "Higiene animal", "Acessórios"
    ],

    "Utilidades domésticas": [
        "Descartáveis", "Utensílios de cozinha",
        "Embalagens", "Organização", "Papelaria"
    ],

    "Produção própria": [
        "Sucos naturais", "Saladas",
        "Frutas processadas", "Legumes processados",
        "Refeições prontas"
    ]
};

const classificacoesIniciais = Object.entries(setoresIniciais)
    .flatMap(([setor, categorias]) =>
        categorias.map(categoria => ({
            setor,
            categoria,
            subcategoria: ""
        }))
    );

export const CHAVE_PRODUTOS = "gestao360-produtos-v1";

const CHAVE_CLASSIFICACOES = "gestao360-classificacoes-v1";

// NORMALIZAÇÃO

export function normalizarTexto(valor) {
    return String(valor ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();
}

// LISTAGEM DOS PRODUTOS

export function listarProdutos() {
    const salvos = localStorage.getItem(CHAVE_PRODUTOS);

    const produtos = salvos === null
        ? demonstrativos.map(p => ({
            ...p,
            historico: []
        }))
        : JSON.parse(salvos);

    if (
        !Array.isArray(produtos) ||
        produtos.some(p =>
            !p ||
            typeof p.codigo !== "string" ||
            typeof p.descricao !== "string" ||
            !Number.isInteger(p.custo) ||
            !Number.isInteger(p.venda)
        )
    ) {
        throw new Error(
            "Não foi possível carregar os produtos armazenados."
        );
    }

    const setores = listarSetores();

    return produtos.map(produto => {
        let classificacao;

        if (produto.setor) {
            classificacao = {
                setor: produto.setor,
                categoria: produto.categoria || "",
                subcategoria: produto.subcategoria || ""
            };
        } else {
            const setor = produto.categoria || "Geral";

            const exemplo = demonstrativos.find(p =>
                p.codigo === produto.codigo &&
                p.setor === setor &&
                normalizarTexto(p.descricao) ===
                    normalizarTexto(produto.descricao)
            );

            classificacao = {
                setor,
                categoria: exemplo?.categoria || "Geral",
                subcategoria: exemplo?.subcategoria || ""
            };
        }

        return {
            ...produto,
            codigoVenda: String(produto.codigoVenda ?? "").trim(),
            ...resolverClassificacao(classificacao, setores)
        };

    }).sort((a, b) =>
        a.descricao.localeCompare(b.descricao, "pt-BR", {
            sensitivity: "base",
            numeric: true
        }) || a.codigo.localeCompare(b.codigo)
    );
}

// CLASSIFICAÇÕES

function chaveClassificacao(p) {
    return [
        p.setor,
        p.categoria,
        p.subcategoria
    ].map(normalizarTexto).join("|");
}

export function listarClassificacoes(
    { incluirInativos = true } = {}
) {
    const salvas = JSON.parse(
        localStorage.getItem(CHAVE_CLASSIFICACOES) || "[]"
    );

    if (!Array.isArray(salvas)) {
        throw new Error(
            "Não foi possível carregar as classificações."
        );
    }

    const existentes = [
        ...demonstrativos,
        ...listarProdutos(),
        ...salvas
    ];

    const padrao = classificacoesIniciais.map(item => {
        const setor = existentes.find(p =>
            normalizarTexto(p.setor) ===
                normalizarTexto(item.setor)
        )?.setor || item.setor;

        const categoria = existentes.find(p =>
            normalizarTexto(p.setor) ===
                normalizarTexto(setor) &&
            normalizarTexto(p.categoria) ===
                normalizarTexto(item.categoria)
        )?.categoria || item.categoria;

        return {
            setor,
            categoria,
            subcategoria: ""
        };
    });

    return listarClassificacoesEstruturadas(
        [...existentes, ...padrao],
        { incluirInativos }
    );
}

// CADASTRO DE CLASSIFICAÇÕES

export function adicionarClassificacao(
    setor,
    categoria = "",
    subcategoria = ""
) {
    listarClassificacoes();

    return adicionarClassificacaoEstruturada(
        setor,
        categoria,
        subcategoria
    );
}

export function descreverClassificacao(p) {
    return [
        p.setor,
        p.categoria,
        p.subcategoria
    ].filter(Boolean).join(" / ");
}

// PRECIFICAÇÃO

export function calcularPrecoVenda(
    custoCentavos,
    acrescimo
) {
    if (
        !Number.isSafeInteger(custoCentavos) ||
        custoCentavos <= 0
    ) {
        throw new Error(
            "Informe um custo maior que zero."
        );
    }

    if (
        !Number.isFinite(acrescimo) ||
        acrescimo <= -100
    ) {
        throw new Error(
            "Informe um acréscimo válido, maior que -100%."
        );
    }

    const preco = Math.round(
        custoCentavos * (1 + acrescimo / 100)
    );

    if (
        !Number.isSafeInteger(preco) ||
        preco <= 0
    ) {
        throw new Error(
            "O preço calculado está fora do intervalo válido."
        );
    }

    return preco;
}

// FORNECEDORES E HISTÓRICO DE PREÇOS

const UNIDADES_VENDA = [
    "UN", "KG", "CX", "L", "PCT", "DZ"
];

const UNIDADES_COMPRA = [
    ...UNIDADES_VENDA, "FD", "SC", "BDJ"
];

function fatorValido(fator, unidadeVenda) {
    const escala = ["KG", "L"].includes(unidadeVenda)
        ? 1000
        : 1;

    const escalado = fator * escala;

    return Number.isFinite(fator) &&
        fator > 0 &&
        Number.isSafeInteger(Math.round(escalado)) &&
        Math.round(escalado) >= 1 &&
        Math.abs(
            escalado - Math.round(escalado)
        ) < 0.000001;
}

function dataValida(data) {
    if (
        typeof data !== "string" ||
        !/^\d{4}-\d{2}-\d{2}$/.test(data)
    ) return false;

    const valor = new Date(data + "T00:00:00Z");

    return Number.isFinite(valor.getTime()) &&
        valor.toISOString().slice(0, 10) === data;
}

function normalizarRegistroPreco(registro) {
    if (!registro || typeof registro !== "object") {
        throw new Error("Registro de preço inválido.");
    }

    const {
        id,
        data,
        origem,
        precoCentavos,
        unidadeCompra,
        unidadeVenda,
        fatorConversao,
        registradoEm
    } = registro;

    if (
        typeof id !== "string" ||
        !id ||
        !dataValida(data) ||
        !["cotacao", "compra"].includes(origem) ||
        !Number.isSafeInteger(precoCentavos) ||
        precoCentavos <= 0 ||
        !UNIDADES_COMPRA.includes(unidadeCompra) ||
        !UNIDADES_VENDA.includes(unidadeVenda) ||
        !fatorValido(fatorConversao, unidadeVenda) ||
        typeof registradoEm !== "string" ||
        !Number.isFinite(Date.parse(registradoEm))
    ) {
        throw new Error(
            "Confira a data, o preço e a conversão do registro."
        );
    }

    return {
        id,
        data,
        origem,
        precoCentavos,
        unidadeCompra,
        unidadeVenda,
        fatorConversao,
        registradoEm: new Date(registradoEm).toISOString()
    };
}

// COTAÇÕES DOS FORNECEDORES

export function criarCotacaoFornecedor(dados) {
    const id =
        globalThis.crypto?.randomUUID?.() ||
        Date.now().toString(36) +
        "-" +
        Math.random().toString(36).slice(2);

    return normalizarRegistroPreco({
        id,
        data: dados.data,
        origem: "cotacao",
        precoCentavos: dados.precoCentavos,
        unidadeCompra:
            dados.unidadeCompra || dados.unidadeVenda,
        unidadeVenda: dados.unidadeVenda,
        fatorConversao: dados.fatorConversao,
        registradoEm: new Date().toISOString()
    });
}

export function precoUnitarioFornecedor(registro) {
    if (
        !registro ||
        !Number.isSafeInteger(registro.precoCentavos) ||
        registro.precoCentavos <= 0 ||
        !Number.isFinite(registro.fatorConversao) ||
        registro.fatorConversao <= 0
    ) {
        return null;
    }

    return registro.precoCentavos /
        registro.fatorConversao;
}

export function listarHistoricoPrecosFornecedor(
    vinculo,
    origem = null,
    unidadeVenda = null
) {
    return [...(vinculo?.historicoPrecos || [])]

        .filter(registro =>
            (!origem || registro.origem === origem) &&
            (!unidadeVenda ||
                registro.unidadeVenda === unidadeVenda)
        )

        .sort((a, b) =>
            b.data.localeCompare(a.data) ||
            b.registradoEm.localeCompare(a.registradoEm) ||
            b.id.localeCompare(a.id)
        );
}

export function variacaoPrecoFornecedor(atual, anterior) {
    if (
        !atual ||
        !anterior ||
        atual.origem !== anterior.origem ||
        atual.unidadeVenda !== anterior.unidadeVenda
    ) return null;

    const precoAtual =
        precoUnitarioFornecedor(atual);

    const precoAnterior =
        precoUnitarioFornecedor(anterior);

    if (
        precoAtual === null ||
        precoAnterior === null ||
        precoAnterior <= 0
    ) {
        return null;
    }

    return (
        precoAtual - precoAnterior
    ) / precoAnterior;
}

// VALIDAÇÃO DOS FORNECEDORES

export function normalizarVinculosFornecedores(
    vinculos,
    unidadeVenda
) {
    if (
        !Array.isArray(vinculos) ||
        !vinculos.length ||
        !UNIDADES_VENDA.includes(unidadeVenda)
    ) {
        throw new Error(
            "Vincule pelo menos um fornecedor válido."
        );
    }

    const codigos = new Set();

    const normalizados = vinculos.map(vinculo => {

        if (!vinculo || typeof vinculo !== "object") {
            throw new Error(
                "Vínculo de fornecedor inválido."
            );
        }

        const fornecedorCodigo =
            String(vinculo.fornecedorCodigo || "").trim();

        const codigoProduto =
            String(vinculo.codigoProduto ?? "").trim();

        const unidadeCompra =
            String(vinculo.unidadeCompra ?? "").trim();

        const fatorConversao =
            vinculo.fatorConversao;

        if (
            !/^F\d+$/.test(fornecedorCodigo) ||
            codigos.has(fornecedorCodigo)
        ) {
            throw new Error(
                "Os fornecedores vinculados precisam ser únicos e válidos."
            );
        }

        codigos.add(fornecedorCodigo);

        if (
            codigoProduto.length > 60 ||
            (
                unidadeCompra &&
                !UNIDADES_COMPRA.includes(unidadeCompra)
            ) ||
            !fatorValido(fatorConversao, unidadeVenda)
        ) {
            throw new Error(
                "Confira a unidade e o fator de conversão do fornecedor."
            );
        }

        if (!Array.isArray(vinculo.historicoPrecos)) {
            throw new Error(
                "Histórico de preços do fornecedor inválido."
            );
        }

        const historicoPrecos =
            vinculo.historicoPrecos.map(
                normalizarRegistroPreco
            );

        if (
            new Set(
                historicoPrecos.map(r => r.id)
            ).size !== historicoPrecos.length
        ) {
            throw new Error(
                "Existem registros de preço duplicados."
            );
        }

        return {
            fornecedorCodigo,
            codigoProduto,
            unidadeCompra,
            fatorConversao,
            preferencial: vinculo.preferencial === true,
            historicoPrecos
        };
    });

    if (
        normalizados.filter(v => v.preferencial).length !== 1
    ) {
        throw new Error(
            "Defina exatamente um fornecedor preferencial."
        );
    }

    return normalizados;
}

// PROTEÇÃO DO HISTÓRICO DE PREÇOS

function validarHistoricosPreservados(
    anteriores,
    atuais
) {
    if (!Array.isArray(anteriores)) return;

    for (const anterior of anteriores) {
        const atual = atuais.find(v =>
            v.fornecedorCodigo ===
                anterior.fornecedorCodigo
        );

        for (
            const registro of anterior.historicoPrecos || []
        ) {
            const preservado =
                atual?.historicoPrecos.find(
                    r => r.id === registro.id
                );

            if (
                !preservado ||
                JSON.stringify(preservado) !==
                    JSON.stringify(
                        normalizarRegistroPreco(registro)
                    )
            ) {
                throw new Error(
                    "Não é possível remover ou alterar preços históricos de um fornecedor."
                );
            }
        }
    }
}

// BUSCA DE PRODUTO

export function buscarProduto(codigo) {
    return listarProdutos().find(
        p => p.codigo === codigo
    );
}

// GERAÇÃO DE CÓDIGO INTERNO

export function proximoCodigo(
    produtos = listarProdutos()
) {
    return String(
        Math.max(
            0,
            ...produtos.map(p => Number(p.codigo))
        ) + 1
    ).padStart(6, "0");
}

// SALVAMENTO DE PRODUTOS

export function salvarProduto(dados, codigo = null) {
    const produtos = listarProdutos();

    const anterior = codigo
        ? produtos.find(p => p.codigo === codigo)
        : null;

    if (codigo && !anterior) {
        throw new Error(
            "O produto não foi encontrado."
        );
    }

    if (
        !dados.descricao.trim() ||
        !dados.setor?.trim() ||
        !dados.categoria.trim() ||
        !dados.fornecedor.trim() ||
        !dados.unidade ||
        !Number.isSafeInteger(dados.custo) ||
        dados.custo < 0 ||
        !Number.isSafeInteger(dados.venda) ||
        dados.venda <= 0 ||
        !Number.isFinite(dados.minimo) ||
        dados.minimo < 0 ||
        !Number.isFinite(dados.seguranca) ||
        dados.seguranca < 0 ||
        !Number.isFinite(dados.fatorConversao) ||
        dados.fatorConversao <= 0 ||
        (
            !anterior &&
            (
                !Number.isFinite(dados.estoque) ||
                dados.estoque < 0
            )
        )
    ) {
        throw new Error(
            "Confira os campos obrigatórios e os valores informados."
        );
    }

    // INTEGRAÇÃO COM SETORES E CATEGORIAS

    const classificacoes = listarClassificacoes();

    const classificacao = resolverClassificacao(dados);

    const registroClassificacao = classificacoes.find(item =>
        chaveClassificacao(item) ===
            chaveClassificacao(classificacao)
    );

    if (
        !registroClassificacao ||
        !registroClassificacao.categoria
    ) {
        throw new Error(
            "Selecione um setor e uma categoria cadastrados."
        );
    }

    const manteveClassificacao =
        anterior &&
        chaveClassificacao(anterior) ===
            chaveClassificacao(classificacao);

    if (
        !registroClassificacao.ativa &&
        !manteveClassificacao
    ) {
        throw new Error(
            "Selecione uma classificação ativa."
        );
    }

    dados = {
        ...dados,
        ...classificacao,

        setorId: registroClassificacao.setorId,

        categoriaId: registroClassificacao.categoriaId,

        subcategoriaId: registroClassificacao.subcategoriaId
    };

    // VALIDAÇÃO DE VENDA ABAIXO DO CUSTO

    const precoAbaixoCusto =
        dados.venda < dados.custo;

    const precoAbaixoCustoAutorizado =
        precoAbaixoCusto &&
        dados.precoAbaixoCustoAutorizado === true;

    if (
        precoAbaixoCusto &&
        !precoAbaixoCustoAutorizado
    ) {
        throw new Error(
            "Confirme que está ciente do prejuízo antes de salvar o produto."
        );
    }

    // FORNECEDORES VINCULADOS

    const vinculos = Object.hasOwn(
        dados,
        "fornecedoresVinculados"
    )

        ? normalizarVinculosFornecedores(
            dados.fornecedoresVinculados,
            dados.unidade
        )

        : null;

    if (vinculos) {
        validarHistoricosPreservados(
            anterior?.fornecedoresVinculados,
            vinculos
        );
    }

    const principal = vinculos?.find(
        v => v.preferencial
    );

    // IDENTIFICAÇÃO COMERCIAL: EAN E CÓDIGO DE VENDA (PLU)

    const ean = String(
        Object.hasOwn(dados, "ean")
            ? dados.ean ?? ""
            : anterior?.ean ?? ""
    ).trim();

    const codigoVenda = String(
        Object.hasOwn(dados, "codigoVenda")
            ? dados.codigoVenda ?? ""
            : anterior?.codigoVenda ?? ""
    ).trim();

    // O código de venda é opcional e permanece como texto.
    // Isso preserva os zeros à esquerda.

    if (codigoVenda && !/^\d{1,12}$/.test(codigoVenda)) {
        throw new Error(
            "O código de venda deve conter de 1 a 12 dígitos."
        );
    }

    const outros = produtos.filter(
        p => p.codigo !== codigo
    );

    const chave = valor =>
        String(valor ?? "").trim().toUpperCase();

    // BLOQUEIO DE EAN DUPLICADO

    if (
        ean &&
        outros.some(p =>
            chave(p.ean) === chave(ean)
        )
    ) {
        throw new Error(
            "Este código de barras já pertence a outro produto."
        );
    }

    // BLOQUEIO DE PLU DUPLICADO

    if (
        codigoVenda &&
        outros.some(p =>
            chave(p.codigoVenda) === codigoVenda
        )
    ) {
        throw new Error(
            "Este código de venda já pertence a outro produto."
        );
    }

    // BLOQUEIO DE CONFLITO ENTRE EAN E PLU

    if (
        ean &&
        outros.some(p =>
            chave(p.codigoVenda) === chave(ean)
        )
    ) {
        throw new Error(
            "Este código de barras já é usado como código de venda de outro produto."
        );
    }

    if (
        codigoVenda &&
        outros.some(p =>
            chave(p.ean) === codigoVenda
        )
    ) {
        throw new Error(
            "Este código de venda já é usado como código de barras de outro produto."
        );
    }

    // ESTRUTURA DO PRODUTO

    const produto = {
        ...anterior,

        ...dados,

        ...(vinculos ? {
            fornecedoresVinculados: vinculos,
            unidadeCompra: principal.unidadeCompra,
            fatorConversao: principal.fatorConversao
        } : {}),

        codigo: anterior
            ? anterior.codigo
            : proximoCodigo(produtos),

        ean,

        codigoVenda,

        precoAbaixoCustoAutorizado,

        estoque: anterior
            ? anterior.estoque
            : dados.estoque,

        historico: [
            ...(anterior?.historico || [])
        ]
    };

    // HISTÓRICO DE ALTERAÇÕES

    const alterouPreco = anterior && (
        anterior.custo !== produto.custo ||
        anterior.venda !== produto.venda
    );

    const classificacaoAnterior = anterior
        ? descreverClassificacao(anterior)
        : null;

    const classificacaoAtual =
        descreverClassificacao(produto);

    const alterouClassificacao =
        anterior &&
        classificacaoAnterior !== classificacaoAtual;

    const alterouFornecedores = Boolean(
        anterior &&
        vinculos &&
        JSON.stringify(
            anterior.fornecedoresVinculados || []
        ) !== JSON.stringify(vinculos)
    );

    produto.historico.unshift({
        data: new Date().toISOString(),

        tipo: !anterior
            ? "Cadastro"
            : alterouPreco && alterouClassificacao
                ? "Preço e classificação"
                : alterouPreco
                    ? "Alteração de preço"
                    : alterouClassificacao
                        ? "Alteração de classificação"
                        : alterouFornecedores
                            ? "Alteração de fornecedores"
                            : "Edição",

        classificacaoAnterior,

        classificacaoAtual,

        alterouFornecedores,

        custo: produto.custo,

        venda: produto.venda,

        custoAnterior: anterior?.custo ?? null,

        vendaAnterior: anterior?.venda ?? null,

        precoAbaixoCustoAutorizado:
            produto.precoAbaixoCustoAutorizado,

        prejuizoBrutoUnitario:
            Math.max(0, produto.custo - produto.venda)
    });

    const atualizados = anterior

        ? produtos.map(p =>
            p.codigo === codigo ? produto : p
        )

        : [...produtos, produto];

    localStorage.setItem(
        CHAVE_PRODUTOS,
        JSON.stringify(atualizados)
    );

    return produto;
}