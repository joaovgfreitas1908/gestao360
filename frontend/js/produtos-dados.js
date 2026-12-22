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

export const CHAVE_PRODUTOS = "gestao360-produtos-v1";

const CHAVE_CLASSIFICACOES = "gestao360-classificacoes-v1";

export function normalizarTexto(valor) {

    return String(valor ?? "")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();

}

export function listarProdutos() {

    const salvos = localStorage.getItem(CHAVE_PRODUTOS);

    const produtos = salvos === null
        ? demonstrativos.map(p => ({ ...p, historico: [] }))
        : JSON.parse(salvos);

    if (!Array.isArray(produtos) ||
        produtos.some(p => !p || typeof p.codigo !== "string" ||
            typeof p.descricao !== "string" ||
            !Number.isInteger(p.custo) || !Number.isInteger(p.venda))) {

        throw new Error("Não foi possível carregar os produtos armazenados.");

    }

    return produtos.map(produto => {

        if (produto.setor) {

            return {
                ...produto,
                subcategoria: produto.subcategoria || ""
            };

        }

        const setor = produto.categoria || "Geral";

        const exemplo = demonstrativos.find(p =>
            p.codigo === produto.codigo &&
            p.setor === setor &&
            normalizarTexto(p.descricao) === normalizarTexto(produto.descricao)
        );

        return {
            ...produto,
            setor,
            categoria: exemplo?.categoria || "Geral",
            subcategoria: exemplo?.subcategoria || ""
        };

    }).sort((a, b) =>

        a.descricao.localeCompare(b.descricao, "pt-BR", {
            sensitivity: "base",
            numeric: true
        }) || a.codigo.localeCompare(b.codigo)

    );

}

function chaveClassificacao(p) {

    return [p.setor, p.categoria, p.subcategoria]
        .map(normalizarTexto)
        .join("|");

}

export function listarClassificacoes() {

    const salvas = JSON.parse(
        localStorage.getItem(CHAVE_CLASSIFICACOES) || "[]"
    );

    if (!Array.isArray(salvas)) {

        throw new Error("Não foi possível carregar as classificações.");

    }

    const registros = [
        ...demonstrativos,
        ...listarProdutos(),
        ...salvas
    ];

    const unicos = new Map();

    registros.forEach(p => {

        const item = {
            setor: p.setor || "",
            categoria: p.categoria || "",
            subcategoria: p.subcategoria || ""
        };

        const chave = chaveClassificacao(item);

        if (item.setor && !unicos.has(chave)) {

            unicos.set(chave, item);

        }

    });

    return [...unicos.values()];

}

export function adicionarClassificacao(setor, categoria = "", subcategoria = "") {

    const limpar = valor => String(valor).trim().replace(/\s+/g, " ");

    const item = {
        setor: limpar(setor),
        categoria: limpar(categoria),
        subcategoria: limpar(subcategoria)
    };

    if (
        !item.setor ||
        (item.subcategoria && !item.categoria) ||
        Object.values(item).some(v => v.length > 60 || v === "__novo__")
    ) {

        throw new Error("Informe uma classificação válida, com até 60 caracteres.");

    }

    const classificacoes = listarClassificacoes();

    const setorExistente = classificacoes.find(p =>
        normalizarTexto(p.setor) === normalizarTexto(item.setor)
    );

    if (setorExistente) {

        item.setor = setorExistente.setor;

    }

    const categoriaExistente = classificacoes.find(p =>
        p.setor === item.setor &&
        normalizarTexto(p.categoria) === normalizarTexto(item.categoria)
    );

    if (categoriaExistente) {

        item.categoria = categoriaExistente.categoria;

    }

    const existente = classificacoes.find(p =>
        chaveClassificacao(p) === chaveClassificacao(item)
    );

    if (existente) {

        return existente;

    }

    const salvas = JSON.parse(
        localStorage.getItem(CHAVE_CLASSIFICACOES) || "[]"
    );

    localStorage.setItem(
        CHAVE_CLASSIFICACOES,
        JSON.stringify([...salvas, item])
    );

    return item;

}

export function descreverClassificacao(p) {

    return [p.setor, p.categoria, p.subcategoria]
        .filter(Boolean)
        .join(" / ");

}

export function calcularPrecoVenda(custoCentavos, acrescimo) {

    if (!Number.isSafeInteger(custoCentavos) || custoCentavos <= 0) {

        throw new Error("Informe um custo maior que zero.");

    }

    if (!Number.isFinite(acrescimo) || acrescimo <= -100) {

        throw new Error("Informe um acréscimo válido, maior que -100%.");

    }

    const preco = Math.round(
        custoCentavos * (1 + acrescimo / 100)
    );

    if (!Number.isSafeInteger(preco) || preco <= 0) {

        throw new Error("O preço calculado está fora do intervalo válido.");

    }

    return preco;

}

export function buscarProduto(codigo) {

    return listarProdutos().find(p => p.codigo === codigo);

}

export function proximoCodigo(produtos = listarProdutos()) {

    return String(Math.max(0, ...produtos.map(p => Number(p.codigo))) + 1)
        .padStart(6, "0");

}

export function salvarProduto(dados, codigo = null) {

    const produtos = listarProdutos();

    const anterior = codigo
        ? produtos.find(p => p.codigo === codigo)
        : null;

    if (codigo && !anterior) {

        throw new Error("O produto não foi encontrado.");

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
        (!anterior && (!Number.isFinite(dados.estoque) || dados.estoque < 0))
    ) {

        throw new Error("Confira os campos obrigatórios e os valores informados.");

    }

    const ean = dados.ean.trim();

    if (ean && produtos.some(p =>
        p.codigo !== codigo &&
        String(p.ean || "").toUpperCase() === ean.toUpperCase()
    )) {

        throw new Error("Este código de barras já pertence a outro produto.");

    }

    const produto = {
        ...anterior,
        ...dados,
        codigo: anterior ? anterior.codigo : proximoCodigo(produtos),
        ean,
        estoque: anterior ? anterior.estoque : dados.estoque,
        historico: [...(anterior?.historico || [])]
    };

    const alterouPreco = anterior &&
        (anterior.custo !== produto.custo || anterior.venda !== produto.venda);

    const classificacaoAnterior = anterior
        ? descreverClassificacao(anterior)
        : null;

    const classificacaoAtual = descreverClassificacao(produto);

    const alterouClassificacao = anterior &&
        classificacaoAnterior !== classificacaoAtual;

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
                        : "Edição",

        classificacaoAnterior,
        classificacaoAtual,
        custo: produto.custo,
        venda: produto.venda,
        custoAnterior: anterior?.custo ?? null,
        vendaAnterior: anterior?.venda ?? null

    });

    const atualizados = anterior
        ? produtos.map(p => p.codigo === codigo ? produto : p)
        : [...produtos, produto];

    localStorage.setItem(CHAVE_PRODUTOS, JSON.stringify(atualizados));

    return produto;

}