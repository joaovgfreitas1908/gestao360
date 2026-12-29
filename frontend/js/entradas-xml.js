import {
    listarRascunhosXml,
    abrirRascunhoXml,
    salvarRascunhoXml,
    atualizarRascunhoXml,
    excluirRascunhoXml
} from "./entradas-rascunhos.js";

import {
    listarFornecedores,
    nomeFornecedor,
    salvarFornecedor
} from "./fornecedores-dados.js";

import {
    listarProdutos,
    salvarProduto,
    listarClassificacoes,
    normalizarTexto
} from "./produtos-dados.js";

import {
    listarEntradas,
    calcularComposicaoEntrada,
    prepararEntradaXml,
    registrarEntradaXml,
    pedidosDisponiveisParaEntrada
} from "./entradas-dados.js";

import { dataLocal } from "./pedidos-dados.js";

import {
    prepararVinculosProduto
} from "./produto-fornecedores.js";

// ========================================
// FUNÇÕES AUXILIARES
// ========================================

const moeda = centavos => (centavos / 100).toLocaleString("pt-BR", {
    style: "currency",
    currency: "BRL"
});

const moeda4 = centavos => Number.isFinite(centavos)
    ? (centavos / 100).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL",
        minimumFractionDigits: 4,
        maximumFractionDigits: 4
    })
    : "—";

const texto = v => String(v ?? "").trim();

const documento = v =>
    texto(v).toUpperCase().replace(/[\s./-]/g, "");

const dataBr = v => v.split("-").reverse().join("/");

const qtd = v => v.toLocaleString("pt-BR", {
    maximumFractionDigits: 4
});

const formas = {
    boleto: "Boleto",
    pix: "Pix",
    dinheiro: "Dinheiro",
    cartao: "Cartão"
};

// ========================================
// IDENTIFICAÇÃO DOS CADASTROS
// ========================================

export function identificarXml(nota, fornecedores, produtos, entradas) {

    const doc = documento(nota.fornecedor.documento);

    const encontrados = fornecedores.filter(f =>
        doc && documento(f.documento) === doc
    );

    const fornecedor = encontrados.length === 1 &&
        encontrados[0].ativo !== false
        ? encontrados[0]
        : null;

    const fornecedorStatus = fornecedor
        ? nomeFornecedor(fornecedor) + " — cadastrado"
        : encontrados.length > 1
            ? "Documento com mais de um cadastro"
            : encontrados.length === 1
                ? "Fornecedor inativo"
                : "Fornecedor não localizado";

    const catalogo = produtos.map(produto => ({
        produto,
        vinculos: prepararVinculosProduto(
            produto,
            fornecedores
        ).vinculos
    }));

    const itens = nota.itens.map(item => {

        const vinculados = fornecedor
            ? catalogo.filter(({ vinculos }) =>
                vinculos.some(v =>
                    v.fornecedorCodigo === fornecedor.codigo &&
                    texto(v.codigoProduto) === texto(item.codigoFornecedor)
                )
            )
            : [];

        const candidatos = vinculados.length
            ? vinculados
            : catalogo.filter(({ produto }) => {

                const ean = texto(produto.ean);

                return ean &&
                    [item.ean, item.eanTributavel]
                        .filter(Boolean)
                        .includes(ean);
            });

        const produto = candidatos.length === 1 &&
            candidatos[0].produto.ativo !== false
            ? candidatos[0].produto
            : null;

        const status = produto
            ? (
                vinculados.length
                    ? "Vinculado: "
                    : "Possível correspondência: "
            ) + produto.codigo + " — " + produto.descricao
            : candidatos.length > 1
                ? "Divergência: múltiplos cadastros"
                : candidatos.length === 1
                    ? "Produto inativo"
                    : "Não identificado";

        const vinculo = produto && fornecedor
            ? candidatos[0].vinculos.find(v =>
                v.fornecedorCodigo === fornecedor.codigo &&
                texto(v.codigoProduto) === texto(item.codigoFornecedor)
            ) || null
            : null;

        return { item, produto, status, vinculo };
    });

    const duplicada = entradas.some(e =>
        e.chaveNFe === nota.chaveNFe
    );

    return {

        fornecedor,

        fornecedorStatus,

        documentoCadastrado: encontrados.length > 0,

        itens,

        duplicada

    };
}

// ========================================
// COMPONENTES VISUAIS
// ========================================

function criar(tag, conteudo = "", classe = "") {

    const e = document.createElement(tag);

    e.textContent = conteudo;

    if (classe) e.className = classe;

    return e;
}

function linha(tabela, valores) {

    const tr = criar("tr");

    valores.forEach(v =>
        tr.append(criar("td", v))
    );

    tabela.append(tr);
}

function tabela(titulos) {

    const area = criar("div", "", "tabela-container");

    const table = criar("table", "", "pedido-tabela");

    const head = criar("thead");

    const tr = criar("tr");

    titulos.forEach(t =>
        tr.append(criar("th", t))
    );

    head.append(tr);

    const corpo = criar("tbody");

    table.append(head, corpo);

    area.append(table);

    return { area, corpo, table };
}

function campo(rotulo, valor) {

    const grupo = criar("div", "", "campo-filtro");

    const forte = criar("strong", valor);

    forte.style.overflowWrap = "anywhere";

    grupo.style.minWidth = "0";

    grupo.append(
        criar("label", rotulo),
        forte
    );

    return grupo;
}

function controle(rotulo, valor, readonly = false) {

    const input = criar("input");

    input.type = "text";

    input.value = valor || "";

    input.readOnly = readonly;

    input.setAttribute("aria-label", rotulo);

    const grupo = criar("div", "", "campo-filtro");

    grupo.append(
        criar("label", rotulo),
        input
    );

    return { grupo, input };
}

function botao(
    rotulo,
    classe = "botao-secundario",
    tipo = "button"
) {

    const b = criar("button", rotulo, classe);

    b.type = tipo;

    return b;
}

function selecionar(rotulo, opcoes, valor = "") {

    const select = criar("select");

    select.setAttribute("aria-label", rotulo);

    select.add(new Option("Selecione", ""));

    opcoes.forEach(([v, label]) =>
        select.add(new Option(label, v))
    );

    select.value = valor;

    const grupo = criar("div", "", "campo-filtro");

    grupo.append(
        criar("label", rotulo),
        select
    );

    return {
        grupo,
        input: select
    };
}

// ========================================
// CADASTRO DE FORNECEDORES
// ========================================

export function cadastrarFornecedorXml(
    nota,
    dados = {},
    codigo = null
) {

    if (!nota?.podeImportar) {

        throw new Error(
            "A nota possui pendências de validação."
        );
    }

    if (listarEntradas().some(e =>
        e.chaveNFe === nota.chaveNFe
    )) {

        throw new Error(
            "Esta nota já consta no histórico de entradas."
        );
    }

    const doc = documento(nota.fornecedor.documento);

    const fornecedores = listarFornecedores();

    if (!doc || fornecedores.some(f =>
        documento(f.documento) === doc
    )) {

        throw new Error(
            "Documento ausente ou já cadastrado. Confira os fornecedores."
        );
    }

    const tipoPessoa = doc.length === 11
        ? "PF"
        : "PJ";

    if (codigo) {

        const anterior = fornecedores.find(f =>
            f.codigo === codigo
        );

        if (
            !anterior ||
            anterior.ativo === false ||
            documento(anterior.documento)
        ) {

            throw new Error(
                "Selecione um fornecedor ativo e sem CPF/CNPJ informado."
            );
        }

        return salvarFornecedor({

            documento: doc,

            tipoPessoa

        }, codigo);
    }

    if (!texto(dados.razaoSocial)) {

        throw new Error(
            "Informe a razão social do fornecedor."
        );
    }

    return salvarFornecedor({

        ...(nota.fornecedor.endereco || {}),

        razaoSocial: texto(dados.razaoSocial),

        nomeFantasia: texto(dados.nomeFantasia),

        documento: doc,

        tipoPessoa,

        telefone: texto(nota.fornecedor.telefone),

        ativo: true,

        setores: []

    });
}

function montarCadastroFornecedor(nota, aoSalvar) {

    const detalhes = criar(
        "details",
        "",
        "entrada-detalhes"
    );

    detalhes.append(

        criar("summary", "Cadastrar ou vincular fornecedor"),

        criar(
            "p",
            "O CPF/CNPJ será extraído do XML. Confirme o cadastro antes de salvar.",
            "pedido-ajuda"
        )
    );

    const form = criar("form");

    const grade = criar("div", "", "entrada-grade");

    const razao = controle(
        "Razão social",
        nota.fornecedor.nome
    );

    const fantasia = controle(
        "Nome fantasia (opcional)",
        nota.fornecedor.nomeFantasia
    );

    const doc = controle(
        "CPF/CNPJ do XML",
        nota.fornecedor.documento,
        true
    );

    razao.input.required = true;

    razao.input.maxLength = 160;

    fantasia.input.maxLength = 160;

    grade.append(
        razao.grupo,
        fantasia.grupo,
        doc.grupo
    );

    const erro = criar("p", "", "pedido-erro");

    erro.hidden = true;

    erro.setAttribute("role", "alert");

    const acoes = criar(
        "div",
        "",
        "pedido-acoes"
    );

    const salvar = botao(
        "Salvar novo fornecedor",
        "botao-primario",
        "submit"
    );

    acoes.append(salvar);

    form.append(grade, erro, acoes);

    detalhes.append(form);

    function executar(fn) {

        erro.hidden = true;

        try {

            const fornecedor = fn();

            aoSalvar(fornecedor);

        } catch (e) {

            erro.textContent = e.message ||
                "Não foi possível salvar o fornecedor.";

            erro.hidden = false;
        }
    }

    form.addEventListener("submit", evento => {

        evento.preventDefault();

        if (!window.confirm(
            "Cadastrar este fornecedor com o documento da nota?"
        )) return;

        executar(() =>

            cadastrarFornecedorXml(nota, {

                razaoSocial: razao.input.value,

                nomeFantasia: fantasia.input.value

            })
        );
    });

    const semDocumento = listarFornecedores().filter(f =>
        f.ativo !== false &&
        !documento(f.documento)
    );

    if (semDocumento.length) {

        detalhes.append(criar(
            "p",
            "Se o fornecedor já existe sem CPF/CNPJ, selecione o cadastro correto abaixo.",
            "pedido-ajuda"
        ));

        const grupo = criar("div", "", "campo-filtro");

        const select = criar("select");

        select.setAttribute(
            "aria-label",
            "Fornecedor cadastrado sem documento"
        );

        select.add(new Option(
            "Selecione o cadastro existente",
            ""
        ));

        semDocumento.forEach(f =>

            select.add(new Option(

                f.codigo + " — " + nomeFornecedor(f),

                f.codigo
            ))
        );

        const vincular = botao(
            "Vincular documento ao cadastro"
        );

        vincular.disabled = true;

        select.addEventListener("change", () => {

            vincular.disabled = !select.value;
        });

        vincular.addEventListener("click", () => {

            const escolhido = semDocumento.find(f =>
                f.codigo === select.value
            );

            if (!escolhido) return;

            if (!window.confirm(

                "Confirma que " +

                nomeFornecedor(escolhido) +

                " é o emitente desta NF-e?"

            )) return;

            executar(() =>

                cadastrarFornecedorXml(
                    nota,
                    {},
                    escolhido.codigo
                )
            );
        });

        grupo.append(

            criar("label", "Fornecedor existente sem CPF/CNPJ"),

            select,

            vincular
        );

        detalhes.append(grupo);
    }

    return detalhes;
}

// ========================================
// UNIDADES E CONVERSÕES
// ========================================

const unidadesEstoque = [

    "UN", "KG", "CX", "L", "PCT", "DZ"

];

const unidadesCompra = [

    ...unidadesEstoque,

    "FD", "SC", "BDJ"

];

const nomesUnidade = {

    UN: "Unidade",

    KG: "Quilograma",

    CX: "Caixa",

    L: "Litro",

    PCT: "Pacote",

    DZ: "Dúzia",

    FD: "Fardo",

    SC: "Saco",

    BDJ: "Bandeja"

};

const opcoesUnidades = lista => lista.map(u => [

    u,

    nomesUnidade[u] + " (" + u + ")"

]);

function unidadePadraoXml(valor) {

    const u = texto(valor).toUpperCase();

    const aliases = {

        PT: "PCT",

        PAC: "PCT",

        UND: "UN",

        UNID: "UN"

    };

    return aliases[u] || u;
}

// ========================================
// CÁLCULO DE CUSTOS
// ========================================

function calcularProdutoXml(
    item,
    unidadeCompra,
    unidadeVenda,
    fatorConversao
) {

    return calcularComposicaoEntrada([{

        produtoCodigo: item.codigoFornecedor,

        descricao: item.descricao,

        unidadeCompra,

        unidadeVenda,

        fatorConversao,

        quantidade: item.quantidade,

        precoCentavos: item.precoCentavos,

        quantidadeBonificadaEstoque: 0,

        ajustesItem: item.ajustesItem

    }]).itens[0];
}

export function sugerirConversaoXml(
    item,
    compra,
    estoque
) {

    if (

        !unidadesCompra.includes(compra) ||

        !unidadesEstoque.includes(estoque) ||

        unidadePadraoXml(item.unidadeTributavelXml) !== estoque

    ) return null;

    const original = unidadePadraoXml(item.unidadeXml);

    if (

        unidadesCompra.includes(original) &&

        original !== compra

    ) return null;

    const fator = item.fatorConversaoSugerido;

    const escala = ["KG", "L"].includes(estoque)

        ? 1000

        : 1;

    if (

        !Number.isFinite(fator) ||

        fator <= 0 ||

        Math.abs(

            fator * escala - Math.round(fator * escala)

        ) > 0.000001

    ) return null;

    try {

        calcularProdutoXml(
            item,
            compra,
            estoque,
            fator
        );

        return Math.round(fator * escala) / escala;

    } catch {

        return null;
    }
}

export function resumirCustoXml(item, calculo = null) {

    const original = Number(item.precoUnitarioTexto);

    const compraOriginal = Number.isFinite(original)

        ? original * 100

        : item.valorProdutosCentavos / item.quantidade;

    const compraAjustado =

        item.totalCalculadoCentavos / item.quantidade;

    const estoqueOriginal = calculo

        ? calculo.totalProdutosCentavos / calculo.quantidadeEstoque

        : null;

    const estoqueAjustado = calculo

        ? calculo.custoAquisicaoCentavos / calculo.quantidadeEstoque

        : null;

    return {

        compraOriginal,

        compraAjustado,

        estoqueOriginal,

        estoqueAjustado

    };
}

// ========================================
// CADASTRO E VÍNCULO DE PRODUTOS
// ========================================

function validarContextoProduto(
    nota,
    item,
    fornecedorCodigo
) {

    if (

        !nota?.podeImportar ||

        listarEntradas().some(e =>
            e.chaveNFe === nota.chaveNFe
        )

    ) {

        throw new Error(
            "A nota está bloqueada ou já foi lançada."
        );
    }

    if (!nota.itens.includes(item)) {

        throw new Error(
            "Item não pertence à nota em conferência."
        );
    }

    const fornecedores = listarFornecedores();

    const fornecedor = fornecedores.find(f =>

        f.codigo === fornecedorCodigo &&

        f.ativo !== false &&

        documento(f.documento) ===
            documento(nota.fornecedor.documento)
    );

    if (!fornecedor) {

        throw new Error(
            "Identifique o fornecedor primeiro."
        );
    }

    return {

        fornecedor,

        fornecedores,

        produtos: listarProdutos()

    };
}

export function salvarProdutoXml(
    nota,
    item,
    fornecedorCodigo,
    dados,
    codigo = null
) {

    const {

        fornecedor,

        fornecedores,

        produtos

    } = validarContextoProduto(
        nota,
        item,
        fornecedorCodigo
    );

    const anterior = codigo

        ? produtos.find(p =>

            p.codigo === codigo &&
            p.ativo !== false
        )

        : null;

    if (codigo && !anterior) {

        throw new Error(
            "Produto ativo não localizado."
        );
    }

    const conflito = produtos.some(p =>

        p.codigo !== codigo &&

        prepararVinculosProduto(
            p,
            fornecedores
        ).vinculos.some(v =>

            v.fornecedorCodigo === fornecedorCodigo &&

            texto(v.codigoProduto) === texto(item.codigoFornecedor)
        )
    );

    if (conflito) {

        throw new Error(
            "O código deste fornecedor já está vinculado a outro produto."
        );
    }

    const unidade = anterior?.unidade || dados.unidade;

    const unidadeCompra = dados.unidadeCompra;

    const fatorConversao = Number(dados.fatorConversao);

    const calculo = calcularProdutoXml(

        item,

        unidadeCompra,

        unidade,

        fatorConversao
    );

    const vinculos = anterior

        ? prepararVinculosProduto(
            anterior,
            fornecedores
        ).vinculos

        : [];

    let vinculo = vinculos.find(v =>

        v.fornecedorCodigo === fornecedorCodigo
    );

    if (

        vinculo &&

        texto(vinculo.codigoProduto) &&

        texto(vinculo.codigoProduto) !== texto(item.codigoFornecedor)

    ) {

        throw new Error(
            "Este produto já tem outro código para este fornecedor."
        );
    }

    if (!vinculo) {

        vinculo = {

            fornecedorCodigo,

            preferencial: !vinculos.length,

            historicoPrecos: []

        };

        vinculos.push(vinculo);
    }

    Object.assign(vinculo, {

        codigoProduto: item.codigoFornecedor,

        unidadeCompra,

        fatorConversao

    });

    const principal = vinculos.find(v =>
        v.preferencial
    );

    const fornecedorPrincipal = fornecedores.find(f =>

        f.codigo === principal?.fornecedorCodigo
    );

    if (!principal || !fornecedorPrincipal) {

        throw new Error(
            "Confira o fornecedor preferencial deste produto."
        );
    }

    // PRODUTO EXISTENTE

    if (anterior) {

        return salvarProduto({

            ...anterior,

            ean: texto(anterior.ean),

            fornecedor: nomeFornecedor(fornecedorPrincipal),

            minimo: anterior.minimo ?? 0,

            seguranca: anterior.seguranca ?? 0,

            fatorConversao: principal.fatorConversao,

            unidadeCompra: principal.unidadeCompra,

            fornecedoresVinculados: vinculos,

            precoAbaixoCustoAutorizado:

                anterior.precoAbaixoCustoAutorizado === true ||

                dados.precoAbaixoCustoAutorizado === true

        }, anterior.codigo);
    }

    // NOVO PRODUTO

    const descricao = texto(dados.descricao);

    const descricaoComercial = texto(dados.descricaoComercial);

    const ean = texto(dados.ean);

    const codigoVenda = texto(dados.codigoVenda);

    if (!descricao || !descricaoComercial) {

        throw new Error(
            "Preencha a descrição e a descrição comercial."
        );
    }

    // Descrição igual é permitida mediante confirmação.

    if (

        produtos.some(p =>

            normalizarTexto(p.descricao) === normalizarTexto(descricao)

        ) &&

        dados.confirmarDescricaoDuplicada !== true

    ) {

        throw new Error(
            "Confirme o cadastro de um produto com descrição já existente."
        );
    }

    return salvarProduto({

        descricao,

        descricaoComercial,

        ean,

        codigoVenda,

        setor: dados.setor,

        categoria: dados.categoria,

        subcategoria: dados.subcategoria || "",

        marca: "",

        unidade,

        unidadeCompra,

        fatorConversao,

        fornecedor: nomeFornecedor(fornecedor),

        fornecedoresVinculados: vinculos,

        ncm: item.ncm || "",

        cfop: "",

        cst: "",

        cest: "",

        custo: calculo.custoCompra,

        venda: dados.venda,

        precoAbaixoCustoAutorizado:

            dados.precoAbaixoCustoAutorizado === true,

        estoque: 0,

        minimo: 0,

        seguranca: 0,

        controlaLote: false,

        controlaValidade: false,

        ativo: true

    });
}

// ========================================
// EDITOR DINÂMICO DOS PRODUTOS
// ========================================

function montarEditorProduto(
    nota,
    item,
    fornecedor,
    modo,
    sugerido,
    aoSalvar,
    aoCancelar
) {

    const editor = criar(
        "div",
        "",
        "entrada-detalhes"
    );

    const novo = modo === "novo";

    editor.append(

        criar(
            "h3",
            novo
                ? "Cadastrar produto pelo XML"
                : "Vincular produto existente"
        ),

        criar(
            "p",
            item.codigoFornecedor + " — " + item.descricao,
            "pedido-ajuda"
        ),

        criar(
            "p",

            "Compra no XML: " +

            qtd(item.quantidade) + " " + item.unidadeXml +

            (

                item.quantidadeTributavel != null

                    ? " | Quantidade tributável: " +

                        qtd(item.quantidadeTributavel) +

                        " " + item.unidadeTributavelXml

                    : ""

            ) +

            ". Confira a conversão antes de salvar.",

            "pedido-ajuda"
        )
    );

    const form = criar("form");

    const grade = criar("div", "", "entrada-grade");

    const lista = listarProdutos().filter(p =>
        p.ativo !== false
    );

    const fornecedores = listarFornecedores();

    const existente = selecionar(

        "Produto cadastrado",

        lista.map(p => [

            p.codigo,

            p.codigo + " — " + p.descricao

        ]),

        sugerido?.codigo || ""
    );

    const descricao = controle(
        "Descrição",
        item.descricao
    );

    const comercial = controle(
        "Descrição comercial (PDV)",
        item.descricao
    );

    // CÓDIGO DE BARRAS

    const ean = controle(
        "Código de barras (EAN) — opcional",
        ""
    );

    ean.input.placeholder =
        "Digite ou leia o código de barras";

    ean.input.inputMode = "numeric";

    // CÓDIGO DE VENDA

    const plu = controle(
        "Código de venda (PLU) — opcional",
        ""
    );

    plu.input.placeholder = "Ex.: 125";

    plu.input.inputMode = "numeric";

    plu.input.maxLength = 12;

    plu.input.pattern = "[0-9]{1,12}";

    // EANs DISPONÍVEIS NO XML

    const eansXml = criar("div");

    eansXml.style.gridColumn = "1 / -1";

    eansXml.style.display = "flex";

    eansXml.style.flexWrap = "wrap";

    eansXml.style.gap = "8px";

    eansXml.append(criar(

        "span",

        "EANs informados no XML: use apenas o da unidade que será vendida.",

        "pedido-ajuda"
    ));

    for (const [rotulo, codigo] of [

        ["Compra", item.ean],

        ["Tributável", item.eanTributavel]

    ]) {

        if (!codigo) continue;

        const usar = botao(
            rotulo + ": " + codigo
        );

        usar.addEventListener("click", () => {

            ean.input.value = codigo;
        });

        eansXml.append(usar);
    }

    if (!item.ean && !item.eanTributavel) {

        eansXml.replaceChildren(criar(

            "p",

            "O XML não informou EAN válido. Você pode digitar um EAN ou usar o PLU.",

            "pedido-ajuda"
        ));
    }

    // CLASSIFICAÇÕES

    const classes = listarClassificacoes({

        incluirInativos: false

    }).filter(c => c.ativa && c.categoria);

    const classificacao = selecionar(

        "Setor / categoria / subcategoria",

        classes.map((c, i) => [

            String(i),

            [

                c.setor,

                c.categoria,

                c.subcategoria

            ].filter(Boolean).join(" / ")

        ])
    );

    // CONVERSÃO

    const unidade = selecionar(

        "Unidade de estoque / venda",

        opcoesUnidades(unidadesEstoque)
    );

    const compraInicial = unidadePadraoXml(
        item.unidadeXml
    );

    const compra = selecionar(

        "Unidade de compra",

        opcoesUnidades(unidadesCompra),

        unidadesCompra.includes(compraInicial)

            ? compraInicial

            : ""
    );

    const fator = controle(

        "Quantidade por embalagem (conversão)",

        ""
    );

    fator.input.type = "number";

    fator.input.min = "1";

    fator.input.step = "1";

    fator.input.required = true;

    // PREÇO DE VENDA

    const venda = controle(

        "Preço de venda por unidade de estoque (R$)",

        ""
    );

    venda.input.type = "number";

    venda.input.min = "0.01";

    venda.input.step = "0.01";

    venda.input.required = novo;

    // EXPLICAÇÃO E SUGESTÃO DE CONVERSÃO

    const orientacao = criar("p", "", "pedido-ajuda");

    const sugestao = criar("p", "", "pedido-ajuda");

    const usarSugestao = botao(
        "Usar conversão sugerida"
    );

    usarSugestao.hidden = true;

    const conversao = criar("div");

    conversao.append(
        orientacao,
        sugestao,
        usarSugestao
    );

    // RESUMO DE CUSTOS

    const custo = criar("div", "", "entrada-resumo");

    custo.setAttribute("role", "status");

    custo.style.marginTop = "12px";

    const erro = criar("p", "", "pedido-erro");

    erro.hidden = true;

    erro.setAttribute("role", "alert");

    if (novo) {

        grade.append(

            descricao.grupo,

            comercial.grupo,

            classificacao.grupo,

            ean.grupo,

            plu.grupo,

            eansXml,

            compra.grupo,

            unidade.grupo,

            fator.grupo,

            venda.grupo
        );

        descricao.input.required = true;

        comercial.input.required = true;

        classificacao.input.required = true;

        unidade.input.required = true;

    } else {

        grade.append(

            existente.grupo,

            ean.grupo,

            plu.grupo,

            unidade.grupo,

            compra.grupo,

            fator.grupo,

            venda.grupo
        );

        unidade.input.disabled = true;

        ean.input.readOnly = true;

        plu.input.readOnly = true;

        venda.input.readOnly = true;

        existente.input.required = true;
    }

    compra.input.required = true;

    function adicionarResumo(rotulo, valor) {

        const div = criar("div");

        div.append(

            criar("span", rotulo),

            criar("strong", valor)
        );

        custo.append(div);
    }

    // ATUALIZAÇÃO DINÂMICA DOS VALORES

    function atualizarCusto() {

        const u = unidade.input.value;

        const c = compra.input.value;

        const fracionavel = ["KG", "L"].includes(u);

        fator.input.min = fracionavel

            ? "0.001"

            : "1";

        fator.input.step = fracionavel

            ? "0.001"

            : "1";

        fator.grupo.querySelector("label").textContent =

            c && u

                ? "Quantidade de " + u +

                    " em cada " + nomesUnidade[c].toLowerCase()

                : "Quantidade por embalagem (conversão)";

        venda.grupo.querySelector("label").textContent =

            (novo ? "Preço de venda" : "Preço de venda atual") +

            (u ? " / " + u : "") +

            " (R$)";

        orientacao.textContent = c && u

            ? "Informe quanto de " + u +

                " existe em 1 " + c +

                ". Ex.: 1 caixa com 10 unidades → informe 10."

            : "Selecione a unidade de compra e a unidade em que o produto será vendido.";

        const sugestaoXml = sugerirConversaoXml(
            item,
            c,
            u
        );

        usarSugestao.hidden = sugestaoXml === null;

        sugestao.textContent = sugestaoXml !== null

            ? "Sugestão do XML: " +

                qtd(sugestaoXml) + " " + u +

                " por " + c +

                ". Confira fisicamente."

            : "Sem sugestão compatível com as unidades escolhidas. Confira a embalagem e informe a conversão.";

        usarSugestao.onclick = () => {

            if (sugestaoXml !== null) {

                fator.input.value = String(sugestaoXml);

                atualizarCusto();
            }
        };

        custo.replaceChildren();

        const r = resumirCustoXml(item);

        adicionarResumo(

            "Quantidade comprada (XML)",

            qtd(item.quantidade) + " " + item.unidadeXml
        );

        adicionarResumo(

            "Preço original por embalagem",

            moeda4(r.compraOriginal)
        );

        adicionarResumo(

            "Custo ajustado por embalagem",

            moeda4(r.compraAjustado)
        );

        adicionarResumo(

            "Total do item",

            moeda(item.totalCalculadoCentavos)
        );

        try {

            const calculo = calcularProdutoXml(

                item,

                c,

                u,

                Number(fator.input.value)
            );

            const valores = resumirCustoXml(
                item,
                calculo
            );

            adicionarResumo(

                "Quantidade prevista no estoque",

                qtd(calculo.quantidadeEstoque) + " " + u
            );

            adicionarResumo(

                "Custo original / " + u,

                moeda4(valores.estoqueOriginal)
            );

            adicionarResumo(

                "Custo ajustado / " + u,

                moeda4(valores.estoqueAjustado)
            );

            adicionarResumo(

                "Custo unitário arredondado da compra",

                moeda(calculo.custoCompra)
            );

            if (!novo) {

                const p = lista.find(p =>
                    p.codigo === existente.input.value
                );

                if (p) {

                    adicionarResumo(
                        "Custo atual cadastrado",
                        moeda(p.custo)
                    );
                }
            }

            const n = venda.input.valueAsNumber;

            if (Number.isFinite(n) && n > 0) {

                const preco = Math.round(n * 100);

                const lucro = preco - calculo.custoCompra;

                const margem = lucro / preco * 100;

                adicionarResumo(

                    "Resultado bruto estimado / " + u,

                    moeda(lucro)
                );

                adicionarResumo(

                    "Margem bruta estimada",

                    margem.toLocaleString("pt-BR", {

                        minimumFractionDigits: 2,

                        maximumFractionDigits: 2

                    }) + "%"
                );

                if (lucro < 0) {

                    custo.append(criar(

                        "p",

                        "Atenção: venda abaixo do custo desta compra.",

                        "pedido-erro"
                    ));
                }
            }

        } catch {

            custo.append(criar(

                "p",

                "Informe uma conversão válida para calcular o custo unitário.",

                "pedido-ajuda"
            ));
        }
    }

    function preencherExistente() {

        const p = lista.find(p =>
            p.codigo === existente.input.value
        );

        unidade.input.value = p?.unidade || "";

        ean.input.value = p?.ean || "";

        plu.input.value = p?.codigoVenda || "";

        venda.input.value = p

            ? (p.venda / 100).toFixed(2)

            : "";

        const v = p && prepararVinculosProduto(

            p,

            fornecedores

        ).vinculos.find(v =>

            v.fornecedorCodigo === fornecedor.codigo
        );

        compra.input.value = v?.unidadeCompra ||

            (

                unidadesCompra.includes(compraInicial)

                    ? compraInicial

                    : ""
            );

        fator.input.value = v?.fatorConversao ?? "";

        atualizarCusto();
    }

    existente.input.addEventListener(

        "change",

        preencherExistente
    );

    for (const c of [

        unidade,

        compra,

        fator,

        venda

    ]) {

        c.input.addEventListener("input", atualizarCusto);

        c.input.addEventListener("change", atualizarCusto);
    }

    if (!novo) {

        preencherExistente();

    } else {

        atualizarCusto();
    }

    // SALVAMENTO DO PRODUTO

    const acoes = criar("div", "", "pedido-acoes");

    const salvar = botao(

        novo

            ? "Salvar e vincular produto"

            : "Salvar vínculo",

        "botao-primario",

        "submit"
    );

    const cancelar = botao("Cancelar");

    cancelar.addEventListener(
        "click",
        aoCancelar
    );

    acoes.append(cancelar, salvar);

    form.append(

        grade,

        conversao,

        custo,

        erro,

        acoes
    );

    editor.append(form);

    form.addEventListener("submit", evento => {

        evento.preventDefault();

        erro.hidden = true;

        try {

            const anterior = novo

                ? null

                : lista.find(p =>
                    p.codigo === existente.input.value
                );

            if (!novo && !anterior) {

                throw new Error(
                    "Selecione o produto existente."
                );
            }

            const classe = classes[
                Number(classificacao.input.value)
            ];

            if (

                novo &&

                (!classificacao.input.value || !classe)

            ) {

                throw new Error(
                    "Selecione o setor e a categoria."
                );
            }

            if (!fator.input.value) {

                throw new Error(
                    "Informe a quantidade por embalagem."
                );
            }

            const calculo = calcularProdutoXml(

                item,

                compra.input.value,

                unidade.input.value,

                Number(fator.input.value)
            );

            let vendaCentavos = anterior?.venda;

            if (novo) {

                const n = venda.input.valueAsNumber;

                if (

                    !Number.isFinite(n) ||

                    n <= 0 ||

                    Math.abs(
                        n * 100 - Math.round(n * 100)
                    ) > 0.000001

                ) {

                    throw new Error(
                        "Informe um preço de venda válido."
                    );
                }

                vendaCentavos = Math.round(n * 100);
            }

            const custoAtual = anterior?.custo ??
                calculo.custoCompra;

            const abaixo = vendaCentavos < custoAtual;

            if (

                abaixo &&

                !window.confirm(
                    "O preço de venda está abaixo do custo cadastrado. Confirma que está ciente?"
                )

            ) return;

            // Permite descrição duplicada após confirmação.

            const nomeDuplicado = novo && listarProdutos().some(p =>

                normalizarTexto(p.descricao) ===

                    normalizarTexto(descricao.input.value)
            );

            if (

                nomeDuplicado &&

                !window.confirm(

                    "Já existe um produto com esta descrição. Deseja criar outro cadastro mesmo assim? Confira se os códigos de venda e de barras são distintos."
                )

            ) return;

            if (!window.confirm(

                novo

                    ? "Salvar o produto com estoque zero e vinculá-lo à nota?"

                    : "Confirma o vínculo e a conversão? O estoque não será alterado."

            )) return;

            const produto = salvarProdutoXml(

                nota,

                item,

                fornecedor.codigo,

                {

                    descricao: descricao.input.value,

                    descricaoComercial: comercial.input.value,

                    ean: ean.input.value,

                    codigoVenda: plu.input.value,

                    confirmarDescricaoDuplicada: nomeDuplicado,

                    setor: classe?.setor,

                    categoria: classe?.categoria,

                    subcategoria: classe?.subcategoria,

                    unidade: unidade.input.value,

                    unidadeCompra: compra.input.value,

                    fatorConversao: fator.input.value,

                    venda: vendaCentavos,

                    precoAbaixoCustoAutorizado: abaixo

                },

                anterior?.codigo || null
            );

            aoSalvar(produto);

        } catch (e) {

            erro.textContent = e.message ||

                "Não foi possível salvar.";

            erro.hidden = false;
        }
    });

    return editor;
}

// ========================================
// CONFIRMAÇÃO DA ENTRADA
// ========================================

function montarConfirmacaoXml(
    nota,
    resultado,
    aoRegistrar
) {

    const painel = criar(
        "section",
        "",
        "entrada-detalhes"
    );

    painel.append(criar(
        "h3",
        "Confirmar entrada de mercadorias"
    ));

    const form = criar("form");

    const grade = criar(
        "div",
        "",
        "entrada-grade"
    );

    const data = controle(
        "Data efetiva do recebimento",
        dataLocal()
    );

    data.input.type = "date";

    data.input.required = true;

    data.input.min = nota.dataEmissao;

    data.input.max = dataLocal();

    const pedidos = resultado.fornecedor

        ? pedidosDisponiveisParaEntrada().filter(p =>

            p.fornecedorCodigo === resultado.fornecedor.codigo
        )

        : [];

    const pedido = selecionar(

        "Vincular a pedido de compra (opcional)",

        pedidos.map(p => [

            p.codigo,

            p.codigo + " — " + p.fornecedorNome

        ])
    );

    pedido.input.options[0].text =
        "Entrada sem pedido (avulsa)";

    grade.append(
        data.grupo,
        pedido.grupo
    );

    form.append(grade);

    const label = criar("label");

    label.style.display = "flex";

    label.style.alignItems = "center";

    label.style.gap = "8px";

    const check = criar("input");

    check.type = "checkbox";

    check.style.width = "auto";

    label.append(

        check,

        document.createTextNode(

            "Conferi o recebimento integral da nota e as unidades e fatores de conversão."
        )
    );

    const status = criar("p", "", "pedido-ajuda");

    status.setAttribute("role", "status");

    const erro = criar("p", "", "pedido-erro");

    erro.hidden = true;

    const acoes = criar("div", "", "pedido-acoes");

    const confirmar = botao(

        "Confirmar entrada",

        "botao-primario",

        "submit"
    );

    acoes.append(confirmar);

    form.append(

        label,

        status,

        erro,

        acoes
    );

    painel.append(form);

    let preparado = null;

    let registrando = false;

    function atualizar() {

        preparado = null;

        try {

            if (!resultado.fornecedor) {

                throw new Error(
                    "Identifique o fornecedor."
                );
            }

            preparado = prepararEntradaXml(

                nota,

                resultado.fornecedor.codigo,

                pedido.input.value
            );

            status.textContent =

                "Entrada conferida: " +

                preparado.itens.length +

                " itens — " +

                moeda(preparado.composicao.totalCentavos) +

                ". " +

                (

                    preparado.divergencias

                        ? "Há divergência de preços com o pedido. "

                        : ""

                ) +

                "Confirme o recebimento físico para prosseguir.";

        } catch (e) {

            status.textContent = e.message;
        }

        confirmar.disabled =

            registrando ||

            !preparado ||

            !check.checked ||

            !data.input.value ||

            data.input.value < nota.dataEmissao ||

            data.input.value > dataLocal();
    }

    for (const input of [

        data.input,

        pedido.input,

        check

    ]) {

        input.addEventListener("change", atualizar);

        input.addEventListener("input", atualizar);
    }

    form.addEventListener("submit", e => {

        e.preventDefault();

        if (registrando) return;

        erro.hidden = true;

        atualizar();

        if (confirmar.disabled || !preparado) return;

        try {

            if (

                preparado.divergencias &&

                !window.confirm(

                    "Há diferença entre preços da nota e do pedido. Confirma?"
                )

            ) return;

            const custoZero = preparado.composicao.itens.some(i =>

                i.custoCompra === 0
            );

            if (

                custoZero &&

                !window.confirm(
                    "Há custo unitário zero. Confirma?"
                )

            ) return;

            if (!window.confirm(

                "Confirmar a entrada de " +

                moeda(preparado.composicao.totalCentavos) +

                "? O estoque e os custos serão atualizados."

            )) return;

            registrando = true;

            confirmar.disabled = true;

            const entrada = registrarEntradaXml({

                nota,

                fornecedorCodigo: resultado.fornecedor.codigo,

                pedidoCodigo: pedido.input.value,

                dataEntrada: data.input.value,

                confirmarRecebimento: check.checked,

                confirmarDivergencias: preparado.divergencias,

                confirmarCustoZero: custoZero

            });

            aoRegistrar(entrada);

        } catch (e) {

            erro.textContent = e.message ||

                "Não foi possível registrar a entrada.";

            erro.hidden = false;

        } finally {

            registrando = false;

            atualizar();
        }
    });

    atualizar();

    return painel;
}

// ========================================
// TABELA COMPACTA
// ========================================

function tabelaCompacta() {

    const t = tabela([

        "Produto",

        "Qtd. compra",

        "Preço / un. compra",

        "Custo / un. estoque",

        "Total",

        "Ações"

    ]);

    t.area.id = "tabelaXmlProdutos";

    t.area.style.maxHeight = "500px";

    t.area.style.overflow = "auto";

    const table = t.table;

    table.style.minWidth = "760px";

    table.style.tableLayout = "fixed";

    const larguras = [

        "29%", "9%", "18%", "18%", "10%", "16%"

    ];

    [...table.querySelectorAll("th")].forEach((th, i) => {

        th.style.width = larguras[i];

        th.style.whiteSpace = "normal";

        th.style.position = "sticky";

        th.style.top = "0";

        th.style.zIndex = "2";

        th.style.background = "var(--cor-branco)";

        if (i === 0) {

            th.style.left = "0";

            th.style.zIndex = "3";
        }
    });

    return t;
}

function celulaCompacta(tr, valor) {

    const td = criar("td");

    if (valor instanceof Node) {

        td.append(valor);

    } else {

        td.textContent = valor;
    }

    td.style.overflowWrap = "anywhere";

    td.style.whiteSpace = "normal";

    tr.append(td);

    return td;
}

function parCustos(original, ajustado) {

    const bloco = criar("div");

    bloco.append(

        criar(
            "span",
            "Original: " + moeda4(original),
            "pedido-detalhe"
        ),

        criar(
            "strong",
            "Ajustado: " + moeda4(ajustado)
        )
    );

    return bloco;
}

// ========================================
// EXIBIÇÃO DA NOTA FISCAL
// ========================================

function mostrarNota(
    destino,
    nota,
    resultado,
    nomeArquivo,
    aoSalvar,
    aoSalvarProduto,
    aoRegistrar
) {

    destino.replaceChildren();

    const identificados = resultado.itens.filter(i =>

        i.produto && i.vinculo

    ).length;

    const grade = criar("div", "", "entrada-grade");

    grade.append(

        campo("Arquivo", nomeArquivo),

        campo("Fornecedor no XML", nota.fornecedor.nome),

        campo("Cadastro do fornecedor", resultado.fornecedorStatus),

        campo(

            "Nota fiscal",

            nota.numeroDocumento +

            " — Série " +

            nota.serieDocumento
        ),

        campo("Emissão", dataBr(nota.dataEmissao)),

        campo(

            "Itens vinculados",

            identificados + " de " + nota.itens.length
        )
    );

    destino.append(grade);

    if (

        !resultado.fornecedor &&

        !resultado.documentoCadastrado &&

        nota.podeImportar &&

        !resultado.duplicada

    ) {

        destino.append(
            montarCadastroFornecedor(nota, aoSalvar)
        );
    }

    const resumo = criar(

        "div",

        "",

        "entrada-resumo"
    );

    for (const [rotulo, valor] of [

        ["Produtos", nota.valorProdutosCentavos],

        ["Outras despesas (vOutro)", nota.outrasDespesasCentavos],

        ["Total calculado dos itens", nota.totalCalculadoCentavos],

        ["Total declarado (vNF)", nota.totalDocumentoCentavos],

        ...(

            nota.totalRtcCentavos === null

                ? []

                : [

                    ["Total RTC (informativo)", nota.totalRtcCentavos]

                ]
        )

    ]) {

        const div = criar("div");

        div.append(

            criar("span", rotulo),

            criar("strong", moeda(valor))
        );

        resumo.append(div);
    }

    destino.append(resumo);

    const mensagens = [...nota.bloqueios];

    if (resultado.duplicada) {

        mensagens.push(

            "Esta chave de NF-e já consta no histórico de entradas."
        );
    }

    if (mensagens.length) {

        mensagens.forEach(m =>

            destino.append(
                criar("p", m, "pedido-erro")
            )
        );

    } else {

        destino.append(criar(

            "p",

            "✓ Totais conferidos com o XML. Nenhuma entrada registrada.",

            "pedido-ajuda"
        ));
    }

    nota.avisos.forEach(m =>

        destino.append(
            criar("p", m, "pedido-ajuda")
        )
    );

    // CONFIRMAÇÃO DA ENTRADA

    destino.append(

        montarConfirmacaoXml(
            nota,
            resultado,
            aoRegistrar
        )
    );

    destino.append(
        criar("h3", "Produtos da nota")
    );

    destino.append(criar(

        "p",

        "O preço original pode conter tributos embutidos. Abra a composição para ver os acréscimos. Confira a conversão antes de confirmar a entrada.",

        "pedido-ajuda"
    ));

    const podeCadastrar = Boolean(

        resultado.fornecedor &&

        nota.podeImportar &&

        !resultado.duplicada
    );

    if (!resultado.fornecedor) {

        destino.append(criar(

            "p",

            "Cadastre ou vincule o fornecedor para habilitar as ações dos produtos.",

            "pedido-ajuda"
        ));
    }

    const produtos = tabelaCompacta();

    let editorAberto = null;

    for (const {

        item,

        produto,

        status,

        vinculo

    } of resultado.itens) {

        const tr = criar("tr");

        tr.dataset.itemXml = item.nItem;

        const descricao = criar("div");

        descricao.append(

            criar("strong", item.descricao),

            criar(

                "span",

                "Código fornecedor: " + item.codigoFornecedor,

                "pedido-detalhe"
            ),

            criar(

                "span",

                status,

                "pedido-detalhe"
            )
        );

        const detalhes = criar("details");

        detalhes.append(
            criar("summary", "Composição do custo")
        );

        const a = item.ajustesItem;

        for (const [r, v] of [

            ["Valor dos produtos", item.valorProdutosCentavos],

            ["Desconto", a.descontoCentavos],

            ["Frete / seguro", a.freteCentavos + a.seguroCentavos],

            ["Outras despesas", a.outrasDespesasCentavos],

            ["Impostos adicionais", a.impostoAdicionalCentavos],

            ["Total faturado", item.totalCalculadoCentavos]

        ]) {

            detalhes.append(criar(

                "span",

                r + ": " + moeda(v),

                "pedido-detalhe"
            ));
        }

        descricao.append(detalhes);

        const tdProduto = celulaCompacta(
            tr,
            descricao
        );

        tdProduto.style.position = "sticky";

        tdProduto.style.left = "0";

        tdProduto.style.zIndex = "1";

        tdProduto.style.background = "var(--cor-branco)";

        celulaCompacta(

            tr,

            qtd(item.quantidade) + " " + item.unidadeXml
        );

        const custos = resumirCustoXml(item);

        celulaCompacta(

            tr,

            parCustos(
                custos.compraOriginal,
                custos.compraAjustado
            )
        );

        const custoEstoque = criar("div");

        try {

            if (!produto || !vinculo?.unidadeCompra) {

                throw new Error();
            }

            const c = calcularProdutoXml(

                item,

                vinculo.unidadeCompra,

                produto.unidade,

                vinculo.fatorConversao
            );

            const r = resumirCustoXml(item, c);

            custoEstoque.append(

                parCustos(
                    r.estoqueOriginal,
                    r.estoqueAjustado
                ),

                criar(

                    "span",

                    vinculo.unidadeCompra + " → " +

                    vinculo.fatorConversao + " " +

                    produto.unidade,

                    "pedido-detalhe"
                )
            );

            if (

                vinculo.unidadeCompra !==

                    unidadePadraoXml(item.unidadeXml)

            ) {

                custoEstoque.append(criar(

                    "span",

                    "Revisar unidade XML",

                    "pedido-detalhe"
                ));
            }

        } catch {

            custoEstoque.append(criar(

                "span",

                "Conferir conversão",

                "pedido-detalhe"
            ));
        }

        celulaCompacta(tr, custoEstoque);

        celulaCompacta(

            tr,

            criar("strong", moeda(item.totalCalculadoCentavos))
        );

        // AÇÕES DOS PRODUTOS

        const acoes = criar("div");

        acoes.style.display = "grid";

        acoes.style.gap = "6px";

        function fecharEditor() {

            editorAberto?.remove();

            editorAberto = null;
        }

        function abrir(modo) {

            fecharEditor();

            const linhaEditor = criar("tr");

            const td = criar("td");

            td.colSpan = 6;

            td.append(

                montarEditorProduto(

                    nota,

                    item,

                    resultado.fornecedor,

                    modo,

                    produto,

                    aoSalvarProduto,

                    fecharEditor
                )
            );

            linhaEditor.append(td);

            tr.after(linhaEditor);

            editorAberto = linhaEditor;

            linhaEditor.scrollIntoView({

                block: "nearest",

                behavior: "smooth"

            });
        }

        const vincular = botao(

            produto

                ? "Conferir vínculo"

                : "Vincular"
        );

        vincular.style.whiteSpace = "normal";

        vincular.disabled = !podeCadastrar;

        vincular.addEventListener("click", () =>

            abrir("existente")
        );

        acoes.append(vincular);

        if (!produto) {

            const cadastrar = botao(

                "Cadastrar",

                "botao-primario"
            );

            cadastrar.style.whiteSpace = "normal";

            cadastrar.disabled = !podeCadastrar;

            cadastrar.addEventListener("click", () =>

                abrir("novo")
            );

            acoes.append(cadastrar);
        }

        celulaCompacta(tr, acoes);

        produtos.corpo.append(tr);
    }

    destino.append(produtos.area);

    // PAGAMENTO E VENCIMENTOS

    destino.append(
        criar("h3", "Pagamento e vencimentos")
    );

    const pagamento = nota.pagamentos.map(p =>

        (formas[p.formaPagamento] || "Código " + p.codigoXml) +

        " — " +

        moeda(p.valorCentavos)

    ).join(" | ");

    destino.append(criar(

        "p",

        pagamento || "Não informado",

        "pedido-ajuda"
    ));

    if (nota.parcelas.length) {

        const parcelas = tabela([

            "Parcela",

            "Vencimento",

            "Valor"

        ]);

        nota.parcelas.forEach(p =>

            linha(parcelas.corpo, [

                p.numero,

                dataBr(p.vencimento),

                moeda(p.valorCentavos)

            ])
        );

        destino.append(parcelas.area);
    }

    if (identificados < nota.itens.length) {

        destino.append(criar(

            "p",

            "Os produtos não vinculados precisarão ser conferidos antes de lançar a entrada.",

            "pedido-ajuda"
        ));
    }
}

// ========================================
// IMPORTAÇÃO E RASCUNHOS
// ========================================

export function montarImportacaoXml(secao) {

    const importar = secao.querySelector(
        "#importarXmlEntrada"
    );

    const arquivo = secao.querySelector(
        "#arquivoXmlEntrada"
    );

    const painel = secao.querySelector(
        "#previaXmlEntrada"
    );

    const fechar = secao.querySelector(
        "#fecharPreviaXml"
    );

    const mensagem = secao.querySelector(
        "#mensagemXmlEntrada"
    );

    const conteudo = secao.querySelector(
        "#conteudoXmlEntrada"
    );

    // ========================================
    // ÁREA DOS RASCUNHOS
    // ========================================

    const area = criar(

        "section",

        "",

        "entrada-detalhes"
    );

    const cabecalho = criar(

        "div",

        "",

        "cabecalho-listagem"
    );

    const titulo = criar(
        "h3",
        "Rascunhos de XML"
    );

    const quantidadeRascunhos = criar(

        "span",

        "0 rascunhos",

        "pedido-ajuda"
    );

    cabecalho.append(
        titulo,
        quantidadeRascunhos
    );

    const status = criar("p", "", "pedido-ajuda");

    status.setAttribute("role", "status");

    const lista = criar("div");

    area.append(

        cabecalho,

        status,

        lista
    );

    painel.before(area);

    let rascunhoAtual = null;

    let notaAtual = null;

    let ocupado = false;

    let versaoLista = 0;

    fechar.textContent = "Fechar conferência";

    function avisar(msg, erro = false) {

        status.textContent = msg;

        status.className = erro

            ? "pedido-erro"

            : "pedido-ajuda";
    }

    // Fecha apenas a conferência.
    // Não exclui o XML armazenado.

    function limpar() {

        rascunhoAtual = null;

        notaAtual = null;

        arquivo.value = "";

        conteudo.replaceChildren();

        mensagem.textContent = "";

        mensagem.className = "pedido-ajuda";

        painel.hidden = true;
    }

    // ========================================
    // AVISO DE SAÍDA
    // ========================================

    function confirmarFechamento() {

        return !rascunhoAtual || window.confirm(

            "A importação ainda não foi finalizada. O XML e os cadastros já salvos permanecerão no rascunho. Campos ainda não salvos serão perdidos. Deseja sair da conferência?"
        );
    }

    function mudarOcupado(valor) {

        ocupado = valor;

        importar.disabled = valor;

        fechar.disabled = valor;

        lista.querySelectorAll("button").forEach(b => {

            b.disabled = valor;
        });
    }

    // ========================================
    // LISTAGEM DOS RASCUNHOS SALVOS
    // ========================================

    async function renderizarRascunhos() {

        const id = ++versaoLista;

        try {

            const registros = await listarRascunhosXml();

            if (id !== versaoLista) return;

            lista.replaceChildren();

            quantidadeRascunhos.textContent =

                registros.length +

                (

                    registros.length === 1

                        ? " rascunho"

                        : " rascunhos"
                );

            if (!registros.length) {

                lista.append(criar(

                    "p",

                    "Nenhum XML pendente de conferência.",

                    "pedido-ajuda"
                ));

                return;
            }

            for (const r of registros) {

                const bloco = criar(
                    "div",
                    "",
                    "entrada-grade"
                );

                bloco.style.borderBottom =
                    "1px solid var(--compras-borda)";

                bloco.style.padding = "12px 0";

                bloco.append(

                    campo(

                        "Nota fiscal",

                        r.numeroDocumento +

                            " — Série " +

                            r.serieDocumento
                    ),

                    campo(
                        "Fornecedor",
                        r.fornecedorNome
                    ),

                    campo(
                        "Emissão",
                        dataBr(r.dataEmissao)
                    ),

                    campo(
                        "Valor total",
                        moeda(r.totalDocumentoCentavos)
                    ),

                    campo(
                        "Itens",
                        String(r.totalItens)
                    ),

                    campo(

                        "Situação",

                        r.bloqueado

                            ? "Com pendências"

                            : rascunhoAtual?.chaveNFe === r.chaveNFe

                                ? "Em conferência"

                                : "Rascunho"
                    )
                );

                const acoes = criar(
                    "div",
                    "",
                    "pedido-acoes"
                );

                acoes.style.gridColumn = "1 / -1";

                const retomar = botao(

                    "Retomar conferência",

                    "botao-primario"
                );

                const descartar = botao(
                    "Descartar rascunho"
                );

                retomar.disabled = ocupado;

                descartar.disabled = ocupado;

                retomar.addEventListener("click", () => {

                    retomarNota(r.chaveNFe);
                });

                descartar.addEventListener("click", () => {

                    descartarNota(r);
                });

                acoes.append(

                    retomar,

                    descartar
                );

                bloco.append(acoes);

                lista.append(bloco);
            }

        } catch (e) {

            if (id !== versaoLista) return;

            quantidadeRascunhos.textContent = "—";

            lista.replaceChildren();

            avisar(

                e.message ||

                "Não foi possível consultar os rascunhos.",

                true
            );
        }
    }

    // ========================================
    // ATUALIZAÇÃO DA CONFERÊNCIA
    // ========================================

    function atualizarPrevia(textoMensagem) {

        if (!notaAtual || !rascunhoAtual) return;

        const chave = rascunhoAtual.chaveNFe;

        const resultado = identificarXml(

            notaAtual,

            listarFornecedores(),

            listarProdutos(),

            listarEntradas()
        );

        const scrollAntes = conteudo.querySelector(

            "#tabelaXmlProdutos"

        )?.scrollTop || 0;

        mostrarNota(

            conteudo,

            notaAtual,

            resultado,

            rascunhoAtual.nomeArquivo,

            fornecedor => {

                atualizarPrevia(

                    "Fornecedor " +

                    nomeFornecedor(fornecedor) +

                    " salvo. O XML continua em rascunho."
                );

                atualizarProgresso(chave);
            },

            produto => {

                atualizarPrevia(

                    "Produto " +

                    produto.descricao +

                    " vinculado. Nenhuma entrada registrada."
                );

                atualizarProgresso(chave);
            },

            entrada => {

                finalizarRascunho(chave, entrada);
            }
        );

        const tabelaAtual = conteudo.querySelector(

            "#tabelaXmlProdutos"
        );

        if (tabelaAtual) {

            tabelaAtual.scrollTop = scrollAntes;
        }

        painel.hidden = false;

        mensagem.className = "pedido-ajuda";

        mensagem.textContent = textoMensagem;
    }

    // ========================================
    // ATUALIZAR O RASCUNHO
    // ========================================

    async function atualizarProgresso(chave) {

        try {

            await atualizarRascunhoXml(chave);

            await renderizarRascunhos();

        } catch (e) {

            avisar(

                "O cadastro foi salvo, mas não foi possível atualizar a data do rascunho. " +

                e.message,

                true
            );
        }
    }

    // ========================================
    // FINALIZAR O RASCUNHO APÓS A ENTRADA
    // ========================================

    async function finalizarRascunho(
        chave,
        entrada
    ) {

        // A entrada já está confirmada.
        // A exclusão do rascunho não altera o estoque.

        limpar();

        mudarOcupado(true);

        avisar(

            "Entrada " +

            entrada.codigo +

            " confirmada. Estoque atualizado."
        );

        try {

            await excluirRascunhoXml(chave);

        } catch {

            avisar(

                "Entrada confirmada e estoque atualizado. Não foi possível limpar o rascunho, mas a NF-e está registrada e não pode ser lançada novamente.",

                true
            );

        } finally {

            mudarOcupado(false);

            secao.querySelector(
                "#filtrosEntradas"
            )?.requestSubmit();

            await renderizarRascunhos();
        }
    }

    // ========================================
    // RETOMAR UMA CONFERÊNCIA
    // ========================================

    async function retomarNota(chave) {

        if (ocupado) return;

        if (

            rascunhoAtual &&

            !confirmarFechamento()

        ) return;

        mudarOcupado(true);

        avisar("Abrindo rascunho...");

        try {

            const dados = await abrirRascunhoXml(
                chave
            );

            limpar();

            rascunhoAtual = dados.rascunho;

            notaAtual = dados.nota;

            atualizarPrevia(

                "Rascunho recuperado. Confira os produtos antes de confirmar a entrada."
            );

            await atualizarRascunhoXml(chave);

            avisar(

                "Rascunho aberto. Nenhuma entrada registrada."
            );

        } catch (e) {

            avisar(

                e.message ||

                "Não foi possível abrir o rascunho.",

                true
            );

        } finally {

            mudarOcupado(false);

            await renderizarRascunhos();
        }
    }

    // ========================================
    // DESCARTAR UM RASCUNHO
    // ========================================

    async function descartarNota(r) {

        if (ocupado) return;

        if (!window.confirm(

            "Descartar o rascunho da NF-e " +

            r.numeroDocumento +

            "? O XML salvo será removido. Produtos e fornecedores já cadastrados não serão excluídos."

        )) return;

        mudarOcupado(true);

        try {

            await excluirRascunhoXml(
                r.chaveNFe
            );

            if (

                rascunhoAtual?.chaveNFe === r.chaveNFe

            ) {

                limpar();
            }

            avisar(

                "Rascunho descartado. Os cadastros existentes foram preservados."
            );

        } catch (e) {

            avisar(

                e.message ||

                "Não foi possível descartar o rascunho.",

                true
            );

        } finally {

            mudarOcupado(false);

            await renderizarRascunhos();
        }
    }

    // ========================================
    // EVENTO DE IMPORTAÇÃO
    // ========================================

    importar.addEventListener("click", () => {

        if (

            !ocupado &&

            confirmarFechamento()

        ) {

            arquivo.click();
        }
    });

    // ========================================
    // FECHAR SEM DESCARTAR
    // ========================================

    fechar.addEventListener("click", () => {

        if (

            ocupado ||

            !confirmarFechamento()

        ) return;

        limpar();

        avisar(

            "Conferência fechada. O XML permanece salvo nos rascunhos."
        );

        renderizarRascunhos();
    });

    // ========================================
    // SALVAR AUTOMATICAMENTE AO IMPORTAR
    // ========================================

    arquivo.addEventListener("change", async () => {

        const selecionado = arquivo.files?.[0];

        arquivo.value = "";

        if (!selecionado || ocupado) return;

        mudarOcupado(true);

        avisar("Lendo e salvando XML...");

        try {

            const dados = await salvarRascunhoXml(
                selecionado
            );

            limpar();

            rascunhoAtual = dados.rascunho;

            notaAtual = dados.nota;

            atualizarPrevia(

                dados.existente

                    ? "Esta NF-e já estava em rascunho. A conferência foi recuperada."

                    : "XML salvo automaticamente como rascunho. Revise os dados antes do lançamento."
            );

            avisar(

                "Rascunho salvo. Estoque não alterado."
            );

        } catch (e) {

            avisar(

                e.message ||

                "Não foi possível salvar o XML como rascunho.",

                true
            );

        } finally {

            mudarOcupado(false);

            await renderizarRascunhos();
        }
    });

    // ========================================
    // PROTEÇÃO AO TROCAR DE ABA
    // ========================================

    document.addEventListener("click", evento => {

        if (!rascunhoAtual) return;

        const aba = evento.target.closest(
            "[data-aba-compras]"
        );

        const novaEntrada = evento.target.closest(
            "#novaEntrada"
        );

        if (

            !(aba && aba.dataset.abaCompras !== "entradas") &&

            !novaEntrada

        ) return;

        if (

            ocupado ||

            !confirmarFechamento()

        ) {

            evento.preventDefault();

            evento.stopImmediatePropagation();

            return;
        }

        limpar();

        avisar(

            "Conferência fechada. O rascunho foi preservado."
        );

        renderizarRascunhos();

    }, true);

    // ========================================
    // PROTEÇÃO AO SAIR DA PÁGINA
    // ========================================

    window.addEventListener("beforeunload", evento => {

        if (!rascunhoAtual && !ocupado) return;

        evento.preventDefault();

        evento.returnValue = "";
    });

    // ========================================
    // ATUALIZAÇÃO AO RETORNAR À PÁGINA
    // ========================================

    window.addEventListener("pageshow", () => {

        renderizarRascunhos();
    });

    // Atualiza a listagem quando outra aba
    // registra uma entrada de mercadorias.

    window.addEventListener("storage", evento => {

        if (

            evento.key === "gestao360-entradas-v1" ||

            evento.key === null

        ) {

            if (

                notaAtual &&

                listarEntradas().some(e =>

                    e.chaveNFe === notaAtual.chaveNFe
                )

            ) {

                limpar();

                avisar(

                    "Esta NF-e já foi registrada. A conferência foi fechada."
                );
            }

            renderizarRascunhos();
        }
    });

    // ========================================
    // INICIALIZAÇÃO
    // ========================================

    renderizarRascunhos();

    return {

        limpar,

        obterNota: () => notaAtual

    };
}