import {
    listarProdutos,
    normalizarTexto
} from "./produtos-dados.js";

export const CHAVE_FORNECEDORES = "gestao360-fornecedores-v1";

const limpar = valor => String(valor ?? "").trim();

function normalizarDocumento(valor) {
    return limpar(valor).toUpperCase().replace(/[\s./-]/g, "");
}

export function nomeFornecedor(fornecedor) {
    return fornecedor.nomeFantasia || fornecedor.razaoSocial || "";
}

function valoresUnicos(valores) {
    const mapa = new Map();

    for (const valor of valores) {
        const texto = limpar(valor);

        if (texto && !mapa.has(normalizarTexto(texto))) {
            mapa.set(normalizarTexto(texto), texto);
        }
    }

    return [...mapa.values()];
}

function nomesDoFornecedor(fornecedor) {
    return valoresUnicos([
        fornecedor.nomeFantasia,
        fornecedor.razaoSocial,
        ...(fornecedor.nomesLegados || [])
    ]).map(normalizarTexto);
}

function nomesLegadosDoProduto(produto) {
    const outros = Array.isArray(produto.outrosFornecedores)
        ? produto.outrosFornecedores
        : limpar(produto.outrosFornecedores).split("\n");

    return valoresUnicos([produto.fornecedor, ...outros]);
}

function carregarFornecedores() {
    const salvos = localStorage.getItem(CHAVE_FORNECEDORES);

    if (salvos === null) return [];

    const fornecedores = JSON.parse(salvos);

    if (!Array.isArray(fornecedores) ||
        fornecedores.some(f => !f ||
            typeof f.codigo !== "string" ||
            !/^F\d+$/.test(f.codigo) ||
            !nomeFornecedor(f) ||
            (f.nomesLegados && !Array.isArray(f.nomesLegados)) ||
            (f.setores && !Array.isArray(f.setores)))) {

        throw new Error("Não foi possível carregar os fornecedores armazenados.");

    }

    if (new Set(fornecedores.map(f => f.codigo)).size !== fornecedores.length) {

        throw new Error("Foram encontrados códigos de fornecedores duplicados.");

    }

    return fornecedores;
}

function gravarFornecedores(fornecedores) {
    localStorage.setItem(
        CHAVE_FORNECEDORES,
        JSON.stringify(fornecedores)
    );
}

export function proximoCodigoFornecedor(fornecedores = listarFornecedores()) {

    const maior = Math.max(
        0,
        ...fornecedores.map(f => Number(f.codigo.slice(1)))
    );

    return "F" + String(maior + 1).padStart(6, "0");

}

// Aproveita os fornecedores já informados nos produtos antigos.
// Não inventa CPF, CNPJ, contatos ou preços.

function importarFornecedoresLegados(fornecedores, produtos) {

    const encontrados = new Map();

    for (const produto of produtos) {

        // Produtos já migrados utilizarão os códigos dos fornecedores.
        if (Array.isArray(produto.fornecedoresVinculados)) continue;

        for (const nome of nomesLegadosDoProduto(produto)) {

            const chave = normalizarTexto(nome);

            if (!encontrados.has(chave)) {

                encontrados.set(chave, {
                    nome,
                    setores: []
                });

            }

            encontrados.get(chave).setores.push(produto.setor);

        }

    }

    let alterado = false;

    for (const [chave, item] of encontrados) {

        const jaExiste = fornecedores.some(f =>
            nomesDoFornecedor(f).includes(chave)
        );

        if (jaExiste) continue;

        const agora = new Date().toISOString();

        fornecedores.push({

            codigo: proximoCodigoFornecedor(fornecedores),

            nomeFantasia: item.nome,

            razaoSocial: "",

            tipoPessoa: "",

            documento: "",

            setores: valoresUnicos(item.setores),

            telefone: "",

            email: "",

            contato: "",

            cep: "",

            logradouro: "",

            numero: "",

            complemento: "",

            bairro: "",

            cidade: "",

            uf: "",

            prazoEntregaDias: null,

            condicaoPagamento: "",

            observacoes: "",

            ativo: true,

            nomesLegados: [item.nome],

            dataCadastro: agora,

            dataAtualizacao: agora

        });

        alterado = true;

    }

    return alterado;
}

export function listarFornecedores() {

    const fornecedores = carregarFornecedores();

    const produtos = listarProdutos();

    if (importarFornecedoresLegados(fornecedores, produtos)) {

        gravarFornecedores(fornecedores);

    }

    return fornecedores.sort((a, b) =>

        nomeFornecedor(a).localeCompare(nomeFornecedor(b), "pt-BR", {
            sensitivity: "base",
            numeric: true
        }) || a.codigo.localeCompare(b.codigo)

    );
}

export function buscarFornecedor(codigo) {

    return listarFornecedores().find(f => f.codigo === codigo);

}

export function salvarFornecedor(dados, codigo = null) {

    const fornecedores = listarFornecedores();

    const anterior = codigo
        ? fornecedores.find(f => f.codigo === codigo)
        : null;

    if (codigo && !anterior) {

        throw new Error("O fornecedor não foi encontrado.");

    }

    const entrada = { ...anterior, ...dados };

    const nomeFantasia = limpar(entrada.nomeFantasia);

    const razaoSocial = limpar(entrada.razaoSocial);

    const documento = normalizarDocumento(entrada.documento);

    let tipoPessoa = limpar(entrada.tipoPessoa).toUpperCase();

    if (!nomeFantasia && !razaoSocial) {

        throw new Error("Informe o nome do fornecedor.");

    }

    if (!["", "PF", "PJ"].includes(tipoPessoa)) {

        throw new Error("Informe um tipo de pessoa válido.");

    }

    if (documento) {

        if (!tipoPessoa) {

            tipoPessoa = documento.length === 11 ? "PF" : "PJ";

        }

        // Validação de formato.
        // A validação completa dos dígitos será integrada à ficha.

        const formatoValido = tipoPessoa === "PF"
            ? /^\d{11}$/.test(documento)
            : /^[A-Z0-9]{12}\d{2}$/.test(documento);

        if (!formatoValido) {

            throw new Error("Informe um CPF ou CNPJ com formato válido.");

        }

        if (fornecedores.some(f =>
            f.codigo !== codigo &&
            normalizarDocumento(f.documento) === documento
        )) {

            throw new Error("Este CPF ou CNPJ já está cadastrado.");

        }

    }

    const nomeNormalizado = normalizarTexto(nomeFantasia || razaoSocial);

    const duplicadoSemDocumento = fornecedores.some(f =>
        f.codigo !== codigo &&
        nomesDoFornecedor(f).includes(nomeNormalizado) &&
        (!documento || !f.documento)
    );

    if (duplicadoSemDocumento) {

        throw new Error(
            "Já existe um fornecedor com esse nome. Confira o cadastro existente."
        );

    }

    const setores = valoresUnicos(
        Array.isArray(entrada.setores)
            ? entrada.setores
            : [entrada.setores]
    );

    const prazo = entrada.prazoEntregaDias === null ||
        entrada.prazoEntregaDias === undefined ||
        limpar(entrada.prazoEntregaDias) === ""
        ? null
        : Number(entrada.prazoEntregaDias);

    if (prazo !== null && (!Number.isSafeInteger(prazo) || prazo < 0)) {

        throw new Error("Informe um prazo de entrega válido em dias.");

    }

    const agora = new Date().toISOString();

    const fornecedor = {

        codigo: anterior
            ? anterior.codigo
            : proximoCodigoFornecedor(fornecedores),

        nomeFantasia,

        razaoSocial,

        tipoPessoa,

        documento,

        setores,

        telefone: limpar(entrada.telefone),

        email: limpar(entrada.email),

        contato: limpar(entrada.contato),

        cep: limpar(entrada.cep),

        logradouro: limpar(entrada.logradouro),

        numero: limpar(entrada.numero),

        complemento: limpar(entrada.complemento),

        bairro: limpar(entrada.bairro),

        cidade: limpar(entrada.cidade),

        uf: limpar(entrada.uf).toUpperCase(),

        prazoEntregaDias: prazo,

        condicaoPagamento: limpar(entrada.condicaoPagamento),

        observacoes: limpar(entrada.observacoes),

        ativo: entrada.ativo !== false,

        // Mantém os nomes antigos para não romper os vínculos em texto.

        nomesLegados: valoresUnicos([
            ...(anterior?.nomesLegados || []),
            anterior?.nomeFantasia,
            anterior?.razaoSocial
        ]),

        dataCadastro: anterior?.dataCadastro || agora,

        dataAtualizacao: agora

    };

    const atualizados = anterior

        ? fornecedores.map(f =>
            f.codigo === codigo ? fornecedor : f
        )

        : [...fornecedores, fornecedor];

    gravarFornecedores(atualizados);

    return fornecedor;
}

// Inativação mantém os registros disponíveis
// para futuras compras e históricos.

export function alterarSituacaoFornecedor(codigo, ativo) {

    if (typeof ativo !== "boolean") {

        throw new Error("Informe uma situação válida para o fornecedor.");

    }

    return salvarFornecedor({ ativo }, codigo);

}

// Quando a ficha de produtos for atualizada,
// o vínculo definitivo será realizado pelo código
// do fornecedor em vez do nome.

function codigosFornecedoresDoProduto(produto, fornecedores) {

    if (Array.isArray(produto.fornecedoresVinculados)) {

        return [...new Set(produto.fornecedoresVinculados
            .map(vinculo => vinculo?.fornecedorCodigo)
            .filter(codigo =>
                fornecedores.some(f => f.codigo === codigo)
            ))];

    }

    const codigos = new Set();

    for (const nome of nomesLegadosDoProduto(produto)) {

        const chave = normalizarTexto(nome);

        const encontrados = fornecedores.filter(f =>
            nomesDoFornecedor(f).includes(chave)
        );

        // Não escolhe automaticamente entre fornecedores homônimos.

        if (encontrados.length === 1) {

            codigos.add(encontrados[0].codigo);

        }

    }

    return [...codigos];

}

export function listarFornecedoresComProdutos() {

    const fornecedores = listarFornecedores();

    const produtos = listarProdutos();

    const vinculados = new Map(
        fornecedores.map(f => [f.codigo, []])
    );

    for (const produto of produtos) {

        for (const codigo of codigosFornecedoresDoProduto(produto, fornecedores)) {

            vinculados.get(codigo).push(produto);

        }

    }

    return fornecedores.map(fornecedor => ({

        ...fornecedor,

        produtos: vinculados.get(fornecedor.codigo),

        totalProdutos: vinculados.get(fornecedor.codigo).length

    }));

}

export function listarProdutosFornecedor(codigo) {

    const fornecedor = listarFornecedoresComProdutos()
        .find(f => f.codigo === codigo);

    return fornecedor?.produtos || [];

}