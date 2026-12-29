// Gestão360 — Histórico de compras confirmadas.

import {
    listarEntradas,
    CHAVE_ENTRADAS
} from "./entradas-dados.js";

import {
    normalizarTexto
} from "./produtos-dados.js";

// ========================================
// FORMATAÇÃO DOS VALORES
// ========================================

const moeda = valor => Number.isSafeInteger(valor)

    ? (valor / 100).toLocaleString("pt-BR", {

        style: "currency",

        currency: "BRL"

    })

    : "—";

const quantidade = valor => Number.isFinite(valor)

    ? valor.toLocaleString("pt-BR", {

        maximumFractionDigits: 3

    })

    : "—";

const dataBr = valor => /^\d{4}-\d{2}-\d{2}$/.test(valor || "")

    ? valor.split("-").reverse().join("/")

    : "—";

const texto = valor => String(valor ?? "").trim();

// ========================================
// IDENTIFICAÇÃO DOS FORNECEDORES
// ========================================

function chaveFornecedor(e) {

    if (e.fornecedorCodigo) {

        return "codigo:" + e.fornecedorCodigo;
    }

    if (texto(e.fornecedorNome)) {

        return "nome:" + normalizarTexto(e.fornecedorNome);
    }

    return "sem-fornecedor";
}

function nomeFornecedorHistorico(e) {

    return texto(e.fornecedorNome) || "Não informado";
}

function origem(e) {

    const tipo = e.tipo === "pedido"

        ? "Via pedido"

        : "Avulsa";

    return e.origemImportacao === "xml"

        ? tipo + " · XML"

        : tipo;
}

function documento(e) {

    const rotulos = {

        nf: "NF",

        cupom: "Cupom",

        outro: "Documento"

    };

    if (

        !e.tipoDocumento ||

        e.tipoDocumento === "nenhum"

    ) {

        return "Sem documento";
    }

    return [

        rotulos[e.tipoDocumento] || "Documento",

        e.numeroDocumento,

        e.serieDocumento

            ? "Série " + e.serieDocumento

            : ""

    ].filter(Boolean).join(" ");
}

// ========================================
// PESQUISA NO HISTÓRICO
// ========================================

function chavesPesquisaEntrada(e) {

    return [

        e.codigo,

        e.pedidoCodigo,

        e.fornecedorNome,

        e.fornecedorCodigo,

        e.numeroDocumento,

        e.chaveNFe,

        documento(e),

        origem(e)

    ].map(normalizarTexto);
}

function chavesPesquisaItem(i) {

    return [

        i.produtoCodigo,

        i.descricao

    ].map(normalizarTexto);
}

// ========================================
// FILTRAGEM DAS COMPRAS
// ========================================

export function filtrarHistoricoCompras(
    entradas,
    filtros = {}
) {

    const {

        busca = "",

        fornecedor = "",

        tipo = "",

        inicio = "",

        fim = ""

    } = filtros;

    if (inicio && fim && inicio > fim) {

        throw new Error(

            "A data inicial não pode ser posterior à data final."
        );
    }

    const termo = normalizarTexto(busca);

    const compras = [];

    const itens = [];

    for (const e of entradas) {

        if (

            fornecedor &&

            chaveFornecedor(e) !== fornecedor

        ) continue;

        if (

            tipo === "xml" &&

            e.origemImportacao !== "xml"

        ) continue;

        if (

            tipo === "manual" &&

            e.origemImportacao === "xml"

        ) continue;

        if (

            ["pedido", "avulsa"].includes(tipo) &&

            e.tipo !== tipo

        ) continue;

        if (inicio && e.dataEntrada < inicio) continue;

        if (fim && e.dataEntrada > fim) continue;

        const correspondeCompra = !termo ||

            chavesPesquisaEntrada(e).some(v =>

                v.includes(termo)
            );

        const correspondentes = correspondeCompra

            ? e.itens

            : e.itens.filter(i =>

                chavesPesquisaItem(i).some(v =>

                    v.includes(termo)
                )
            );

        if (!correspondentes.length) continue;

        compras.push(e);

        correspondentes.forEach(i => {

            itens.push({

                entrada: e,

                item: i

            });
        });
    }

    return {

        compras,

        itens

    };
}

// ========================================
// INDICADORES DO HISTÓRICO
// ========================================

export function resumirHistoricoCompras(
    resultado,
    modo = "compras"
) {

    const linhas = modo === "produtos"

        ? resultado.itens.map(({ item }) => item)

        : resultado.compras;

    const totalCentavos = linhas.reduce(

        (s, i) => s + i.totalCentavos,

        0
    );

    const custoDisponivel = linhas.every(i =>

        Number.isSafeInteger(i.custoAquisicaoCentavos)
    );

    const custoCentavos = custoDisponivel

        ? linhas.reduce(

            (s, i) => s + i.custoAquisicaoCentavos,

            0
        )

        : null;

    return {

        totalCentavos,

        custoCentavos,

        compras: resultado.compras.length,

        fornecedores: new Set(

            resultado.compras

                .map(chaveFornecedor)

                .filter(k => k !== "sem-fornecedor")

        ).size,

        linhas: resultado.itens.length

    };
}

// ========================================
// COMPONENTES VISUAIS
// ========================================

function criar(tag, conteudo = "", classe = "") {

    const e = document.createElement(tag);

    e.textContent = conteudo;

    if (classe) {

        e.className = classe;
    }

    return e;
}

function botao(
    rotulo,
    classe = "botao-secundario"
) {

    const b = criar(
        "button",
        rotulo,
        classe
    );

    b.type = "button";

    return b;
}

function tabela(titulos) {

    const area = criar(
        "div",
        "",
        "tabela-container"
    );

    const table = criar(
        "table",
        "",
        "pedido-tabela"
    );

    const thead = criar("thead");

    const tr = criar("tr");

    titulos.forEach(t => {

        const th = criar("th", t);

        th.scope = "col";

        tr.append(th);
    });

    thead.append(tr);

    const corpo = criar("tbody");

    table.append(thead, corpo);

    area.append(table);

    return {

        area,

        corpo

    };
}

function linha(corpo, valores) {

    const tr = criar("tr");

    valores.forEach(v => {

        const td = criar("td");

        if (v instanceof Node) {

            td.append(v);

        } else {

            td.textContent = v;
        }

        tr.append(td);
    });

    corpo.append(tr);
}

function campo(rotulo, valor) {

    const grupo = criar(
        "div",
        "",
        "campo-filtro"
    );

    const forte = criar(
        "strong",
        valor
    );

    forte.style.overflowWrap = "anywhere";

    grupo.append(

        criar("label", rotulo),

        forte
    );

    return grupo;
}

// ========================================
// INICIALIZAÇÃO DO HISTÓRICO
// ========================================

export function inicializarHistoricoCompras() {

    const secao = document.querySelector(

        '[data-secao-compras="historico"]'
    );

    if (!secao) {

        throw new Error(

            "Seção de histórico de compras não encontrada."
        );
    }

    secao.classList.remove(
        "painel",
        "painel-compras"
    );

    // Estrutura visual do histórico.

    secao.innerHTML = `

        <section
            class="resumo-compras"
            aria-label="Indicadores do histórico de compras"
        >

            <div class="resumo-card">

                <div class="icone-resumo">
                    <i class="bi bi-currency-dollar"></i>
                </div>

                <div>

                    <span id="historicoRotuloTotal">
                        Valor das compras
                    </span>

                    <strong id="historicoTotal">
                        R$ 0,00
                    </strong>

                </div>

            </div>

            <div class="resumo-card">

                <div class="icone-resumo">
                    <i class="bi bi-receipt"></i>
                </div>

                <div>

                    <span>Compras confirmadas</span>

                    <strong id="historicoQuantidade">0</strong>

                </div>

            </div>

            <div class="resumo-card">

                <div class="icone-resumo">
                    <i class="bi bi-truck"></i>
                </div>

                <div>

                    <span>Fornecedores</span>

                    <strong id="historicoFornecedoresTotal">0</strong>

                </div>

            </div>

            <div class="resumo-card">

                <div class="icone-resumo">
                    <i class="bi bi-box-seam"></i>
                </div>

                <div>

                    <span>Custo de aquisição</span>

                    <strong id="historicoCusto">R$ 0,00</strong>

                </div>

            </div>

        </section>

        <section class="painel painel-compras">

            <div class="cabecalho-listagem">

                <div>
                    <h2>Histórico de compras</h2>
                </div>

                <div style="display:flex;gap:8px;flex-wrap:wrap">

                    <button
                        type="button"
                        class="botao-primario"
                        id="historicoModoCompras"
                        aria-pressed="true"
                    >
                        Por compra
                    </button>

                    <button
                        type="button"
                        class="botao-secundario"
                        id="historicoModoProdutos"
                        aria-pressed="false"
                    >
                        Por produto
                    </button>

                </div>

            </div>

            <form
                id="historicoFiltros"
                class="entrada-grade"
                style="margin-bottom:18px"
            >

                <div class="campo-filtro">

                    <label for="historicoBusca">
                        Pesquisar
                    </label>

                    <input
                        id="historicoBusca"
                        type="search"
                        placeholder="Nota, fornecedor ou produto"
                    >

                </div>

                <div class="campo-filtro">

                    <label for="historicoFornecedor">
                        Fornecedor
                    </label>

                    <select id="historicoFornecedor">

                        <option value="">Todos</option>

                    </select>

                </div>

                <div class="campo-filtro">

                    <label for="historicoTipo">
                        Tipo / origem
                    </label>

                    <select id="historicoTipo">

                        <option value="">Todas</option>

                        <option value="pedido">
                            Via pedido
                        </option>

                        <option value="avulsa">
                            Compra avulsa
                        </option>

                        <option value="xml">
                            Importada por XML
                        </option>

                        <option value="manual">
                            Entrada manual
                        </option>

                    </select>

                </div>

                <div class="campo-filtro">

                    <label for="historicoInicio">
                        Recebimento de
                    </label>

                    <input
                        id="historicoInicio"
                        type="date"
                    >

                </div>

                <div class="campo-filtro">

                    <label for="historicoFim">
                        Até
                    </label>

                    <input
                        id="historicoFim"
                        type="date"
                    >

                </div>

                <button
                    type="reset"
                    class="botao-secundario"
                >

                    <i class="bi bi-x-circle"></i>

                    Limpar

                </button>

            </form>

            <p
                id="historicoContexto"
                class="pedido-ajuda"
            ></p>

            <p
                id="historicoErro"
                class="pedido-erro"
                role="alert"
                hidden
            ></p>

            <div id="historicoResultado"></div>

            <div
                id="historicoVazio"
                class="estado-vazio"
                hidden
            >

                <i class="bi bi-receipt"></i>

                <strong>
                    Nenhuma compra encontrada
                </strong>

                <p>
                    Confirme uma entrada ou ajuste os filtros.
                </p>

            </div>

            <div class="rodape-tabela">

                <span
                    id="historicoContagem"
                    role="status"
                ></span>

            </div>

            <section
                id="historicoDetalhe"
                class="entrada-detalhes"
                hidden
            ></section>

        </section>

    `;

    // ========================================
    // ELEMENTOS DA PÁGINA
    // ========================================

    const el = id => secao.querySelector("#" + id);

    const busca = el("historicoBusca");

    const fornecedor = el("historicoFornecedor");

    const tipo = el("historicoTipo");

    const inicio = el("historicoInicio");

    const fim = el("historicoFim");

    const comprasBtn = el("historicoModoCompras");

    const produtosBtn = el("historicoModoProdutos");

    const detalhe = el("historicoDetalhe");

    let modo = "compras";

    let entradaAberta = null;

    // ========================================
    // FILTRO DE FORNECEDORES
    // ========================================

    function preencherFornecedores(entradas) {

        const anterior = fornecedor.value;

        const mapa = new Map();

        for (const e of entradas) {

            const chave = chaveFornecedor(e);

            if (!mapa.has(chave)) {

                mapa.set(
                    chave,
                    nomeFornecedorHistorico(e)
                );
            }
        }

        fornecedor.replaceChildren(
            new Option("Todos", "")
        );

        [...mapa.entries()]

            .sort((a, b) =>

                a[1].localeCompare(b[1], "pt-BR")
            )

            .forEach(([chave, nome]) =>

                fornecedor.add(

                    new Option(nome, chave)
                )
            );

        fornecedor.value = mapa.has(anterior)

            ? anterior

            : "";
    }

    // ========================================
    // DETALHAMENTO DA COMPRA
    // ========================================

    function fecharDetalhe() {

        entradaAberta = null;

        detalhe.hidden = true;

        detalhe.replaceChildren();
    }

    function mostrarDetalhe(e, rolar = false) {

        entradaAberta = e.codigo;

        detalhe.replaceChildren();

        detalhe.hidden = false;

        const header = criar(

            "div",

            "",

            "cabecalho-listagem"
        );

        const fechar = botao(
            "Fechar detalhes"
        );

        fechar.addEventListener(
            "click",
            fecharDetalhe
        );

        header.append(

            criar(
                "h3",
                "Compra " + e.codigo
            ),

            fechar
        );

        const grade = criar(
            "div",
            "",
            "entrada-grade"
        );

        grade.append(

            campo(
                "Fornecedor",
                nomeFornecedorHistorico(e)
            ),

            campo(
                "Recebimento",
                dataBr(e.dataEntrada)
            ),

            campo(
                "Origem",
                origem(e)
            ),

            campo(
                "Documento",
                documento(e)
            ),

            campo(
                "Pedido",
                e.pedidoCodigo || "Sem pedido"
            ),

            campo(

                "Pagamento",

                e.condicaoPagamento || "Não informado"
            ),

            campo(

                "Valor faturado",

                moeda(e.totalCentavos)
            ),

            campo(

                "Custo de aquisição",

                moeda(e.custoAquisicaoCentavos)
            )
        );

        if (e.chaveNFe) {

            const chave = campo(

                "Chave da NF-e",

                e.chaveNFe
            );

            chave.style.gridColumn = "1 / -1";

            grade.append(chave);
        }

        detalhe.append(header, grade);

        // PRODUTOS RECEBIDOS

        const t = tabela([

            "Produto",

            "Qtd. compra",

            "Qtd. estoque",

            "Preço original / compra",

            "Custo / un. estoque",

            "Total do item"

        ]);

        e.itens.forEach(i => {

            linha(t.corpo, [

                i.descricao || i.produtoCodigo,

                quantidade(i.quantidade) +

                    " " +

                    (i.unidadeCompra || ""),

                quantidade(i.quantidadeEstoque) +

                    " " +

                    (i.unidadeVenda || ""),

                moeda(i.precoCentavos),

                moeda(i.custoCompra),

                moeda(i.totalCentavos)

            ]);
        });

        detalhe.append(

            criar("h3", "Produtos recebidos"),

            t.area
        );

        // PARCELAS REGISTRADAS NA NOTA

        if (e.xmlNFe?.parcelas?.length) {

            const parcelas = tabela([

                "Parcela",

                "Vencimento",

                "Valor"

            ]);

            e.xmlNFe.parcelas.forEach(p => {

                linha(parcelas.corpo, [

                    p.numero,

                    dataBr(p.vencimento),

                    moeda(p.valorCentavos)

                ]);
            });

            detalhe.append(

                criar("h3", "Parcelas da nota fiscal"),

                parcelas.area
            );
        }

        if (rolar) {

            detalhe.scrollIntoView({

                block: "nearest",

                behavior: "smooth"

            });
        }
    }

    function botaoDetalhe(e) {

        const b = botao("Consultar");

        b.addEventListener("click", () => {

            mostrarDetalhe(e, true);
        });

        return b;
    }

    // ========================================
    // HISTÓRICO POR COMPRA
    // ========================================

    function tabelaCompras(compras) {

        const t = tabela([

            "Recebimento",

            "Fornecedor",

            "Documento",

            "Origem",

            "Itens",

            "Total",

            "Ações"

        ]);

        compras.forEach(e => {

            linha(t.corpo, [

                dataBr(e.dataEntrada),

                nomeFornecedorHistorico(e),

                documento(e),

                origem(e),

                String(e.itens.length),

                moeda(e.totalCentavos),

                botaoDetalhe(e)

            ]);
        });

        return t.area;
    }

    // ========================================
    // HISTÓRICO POR PRODUTO
    // ========================================

    function tabelaProdutos(itens) {

        const t = tabela([

            "Produto",

            "Recebimento",

            "Fornecedor",

            "Qtd. estoque",

            "Custo / un. estoque",

            "Total",

            "Ações"

        ]);

        itens.forEach(({ entrada: e, item: i }) => {

            const produto = criar("div");

            produto.append(

                criar(

                    "strong",

                    i.descricao || i.produtoCodigo
                ),

                criar(

                    "span",

                    "Código: " + i.produtoCodigo,

                    "pedido-detalhe"
                )
            );

            linha(t.corpo, [

                produto,

                dataBr(e.dataEntrada),

                nomeFornecedorHistorico(e),

                quantidade(i.quantidadeEstoque) +

                    " " +

                    (i.unidadeVenda || ""),

                moeda(i.custoCompra) +

                    (

                        i.unidadeVenda

                            ? " / " + i.unidadeVenda

                            : ""
                    ),

                moeda(i.totalCentavos),

                botaoDetalhe(e)

            ]);
        });

        return t.area;
    }

    // ========================================
    // ATUALIZAÇÃO DOS REGISTROS
    // ========================================

    function atualizar() {

        el("historicoErro").hidden = true;

        el("historicoResultado").replaceChildren();

        try {

            const entradas = listarEntradas();

            preencherFornecedores(entradas);

            const resultado = filtrarHistoricoCompras(

                entradas,

                {

                    busca: busca.value,

                    fornecedor: fornecedor.value,

                    tipo: tipo.value,

                    inicio: inicio.value,

                    fim: fim.value

                }
            );

            const resumo = resumirHistoricoCompras(

                resultado,

                modo
            );

            el("historicoRotuloTotal").textContent =

                modo === "compras"

                    ? "Valor das compras"

                    : "Valor dos itens";

            el("historicoTotal").textContent =

                moeda(resumo.totalCentavos);

            el("historicoQuantidade").textContent =

                resumo.compras;

            el("historicoFornecedoresTotal").textContent =

                resumo.fornecedores;

            el("historicoCusto").textContent =

                moeda(resumo.custoCentavos);

            el("historicoContexto").textContent =

                modo === "compras"

                    ? "Valores integrais das compras correspondentes aos filtros."

                    : "Valores dos itens correspondentes aos filtros; custo por unidade de estoque.";

            const total = modo === "compras"

                ? resultado.compras.length

                : resultado.itens.length;

            el("historicoVazio").hidden = total > 0;

            el("historicoContagem").textContent =

                total +

                (

                    modo === "compras"

                        ? " compra(s)"

                        : " item(ns) de compra"
                );

            if (total) {

                el("historicoResultado").append(

                    modo === "compras"

                        ? tabelaCompras(resultado.compras)

                        : tabelaProdutos(resultado.itens)
                );
            }

            if (entradaAberta) {

                const e = resultado.compras.find(e =>

                    e.codigo === entradaAberta
                );

                if (e) {

                    mostrarDetalhe(e);

                } else {

                    fecharDetalhe();
                }
            }

        } catch (e) {

            for (const id of [

                "historicoTotal",

                "historicoQuantidade",

                "historicoFornecedoresTotal",

                "historicoCusto"

            ]) {

                el(id).textContent = "—";
            }

            el("historicoVazio").hidden = true;

            el("historicoContagem").textContent = "";

            el("historicoErro").textContent = e.message;

            el("historicoErro").hidden = false;

            fecharDetalhe();
        }
    }

    // ========================================
    // ALTERAÇÃO DO MODO DE VISUALIZAÇÃO
    // ========================================

    function selecionarModo(valor) {

        modo = valor;

        comprasBtn.className = modo === "compras"

            ? "botao-primario"

            : "botao-secundario";

        produtosBtn.className = modo === "produtos"

            ? "botao-primario"

            : "botao-secundario";

        comprasBtn.setAttribute(

            "aria-pressed",

            String(modo === "compras")
        );

        produtosBtn.setAttribute(

            "aria-pressed",

            String(modo === "produtos")
        );

        fecharDetalhe();

        atualizar();
    }

    function pesquisar(valor) {

        busca.value = texto(valor);

        atualizar();
    }

    // ========================================
    // EVENTOS DOS FILTROS
    // ========================================

    comprasBtn.addEventListener("click", () => {

        selecionarModo("compras");
    });

    produtosBtn.addEventListener("click", () => {

        selecionarModo("produtos");
    });

    busca.addEventListener(
        "input",
        atualizar
    );

    [

        fornecedor,

        tipo,

        inicio,

        fim

    ].forEach(c =>

        c.addEventListener(
            "change",
            atualizar
        )
    );

    el("historicoFiltros").addEventListener("submit", e => {

        e.preventDefault();

        atualizar();
    });

    el("historicoFiltros").addEventListener("reset", e => {

        e.preventDefault();

        for (const c of [

            busca,

            fornecedor,

            tipo,

            inicio,

            fim

        ]) {

            c.value = "";
        }

        fecharDetalhe();

        atualizar();
    });

    // ========================================
    // SINCRONIZAÇÃO ENTRE ABAS
    // ========================================

    window.addEventListener("storage", e => {

        if (

            e.key === CHAVE_ENTRADAS ||

            e.key === null

        ) {

            atualizar();
        }
    });

    // ========================================
    // INICIALIZAÇÃO
    // ========================================

    atualizar();

    return {

        atualizar,

        pesquisar,

        consulta: () => busca.value

    };
}