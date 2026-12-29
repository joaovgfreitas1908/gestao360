// Gestão360 — dashboard gerencial dos setores.

import {
    obterDashboardSetores,
    obterPeriodoSetores
} from "./setores-dashboard-dados.js";

import {
    CHAVE_PRODUTOS,
    normalizarTexto
} from "./produtos-dados.js";

import { CHAVE_SETORES } from "./setores-dados.js";
import { CHAVE_ENTRADAS } from "./entradas-dados.js";

const el = id => document.getElementById(id);

const moeda = valor => Number.isSafeInteger(valor)
    ? (valor / 100).toLocaleString("pt-BR", {
        style: "currency",
        currency: "BRL"
    })
    : "—";

const numero = valor => Number.isFinite(valor)
    ? valor.toLocaleString("pt-BR", {
        maximumFractionDigits: 3
    })
    : "—";

const percentual = valor => Number.isFinite(valor)
    ? valor.toLocaleString("pt-BR", {
        minimumFractionDigits: 1,
        maximumFractionDigits: 1
    }) + "%"
    : "—";

const dataBr = valor => valor
    ? valor.split("-").reverse().join("/")
    : "—";

// METRICAS DISPONIVEIS

const METRICAS = {
    compras: {
        campo: "comprasCentavos",
        titulo: "Compras por setor",
        formato: moeda
    },

    estoque: {
        campo: "valorEstoqueCentavos",
        titulo: "Valor do estoque por setor",
        formato: moeda
    },

    reposicao: {
        campo: "emReposicao",
        titulo: "Produtos para reposição por setor",
        formato: numero
    },

    produtos: {
        campo: "totalProdutos",
        titulo: "Produtos cadastrados por setor",
        formato: numero
    }
};

// COMPONENTES

function criar(tag, texto = "", classe = "") {
    const elemento = document.createElement(tag);

    elemento.textContent = texto;

    if (classe) {
        elemento.className = classe;
    }

    return elemento;
}

function botao(texto, classe, acao) {
    const elemento = criar(
        "button",
        texto,
        classe
    );

    elemento.type = "button";

    elemento.addEventListener(
        "click",
        acao
    );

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
}

function vazio(container, mensagem) {
    container.replaceChildren(
        criar(
            "p",
            mensagem,
            "estado-vazio-setores"
        )
    );
}

function nomeGrupo(grupo) {
    if (grupo.tipo === "historico") {
        return grupo.nome + " (histórico)";
    }

    if (
        grupo.tipo === "cadastrado" &&
        !grupo.ativo
    ) {
        return grupo.nome + " (inativo)";
    }

    return grupo.nome;
}

// GRAFICOS DE BARRAS

function renderizarBarras(
    container,
    linhas,
    formato,
    acao = null,
    mensagemVazia = "Nenhum valor disponível para exibir."
) {
    const validas = linhas.filter(linha =>
        Number.isFinite(linha.valor) &&
        linha.valor > 0
    );

    if (!validas.length) {
        vazio(container, mensagemVazia);
        return;
    }

    const maximo = validas.reduce(
        (maior, linha) =>
            Math.max(maior, linha.valor),
        0
    );

    container.replaceChildren();

    for (const linha of validas) {

        const item = criar(
            "div",
            "",
            "setor-grafico-item"
        );

        const cabecalho = criar(
            "div",
            "",
            "setor-grafico-rotulo"
        );

        const nome = acao
            ? botao(
                linha.nome,
                "link-classificacao",
                () => acao(linha.id)
            )
            : criar("span", linha.nome);

        const valor = criar(
            "strong",

            formato(linha.valor) +

            (
                Number.isFinite(linha.participacao)

                    ? " · " + percentual(linha.participacao)

                    : ""
            )
        );

        cabecalho.append(nome, valor);

        const trilho = criar(
            "div",
            "",
            "setor-grafico-trilho"
        );

        trilho.setAttribute(
            "aria-hidden",
            "true"
        );

        const barra = criar(
            "div",
            "",
            "setor-grafico-barra"
        );

        barra.style.width =
            Math.max(
                0,
                Math.min(
                    100,
                    linha.valor / maximo * 100
                )
            ) + "%";

        trilho.append(barra);

        item.append(
            cabecalho,
            trilho
        );

        container.append(item);
    }
}

// INICIALIZACAO DO DASHBOARD

export function inicializarDashboardSetores() {

    const painel = el("painelDashboardSetores");

    const cadastro = el("conteudoCadastroSetores");

    const abaCadastro = el("abaCadastroSetores");

    const abaDashboard = el("abaDashboardSetores");

    const botaoFicha = el("verDashboardSetor");

    if (
        !painel ||
        !cadastro ||
        !abaCadastro ||
        !abaDashboard ||
        !botaoFicha
    ) {
        throw new Error(
            "A estrutura do dashboard de setores está incompleta."
        );
    }

    // ESTRUTURA FIXA DO DASHBOARD

    painel.innerHTML = `

        <section class="painel setor-dashboard-filtros">

            <div class="cabecalho-painel">

                <h2 id="tituloDashboardSetores">
                    Desempenho dos setores
                </h2>

                <button
                    type="button"
                    id="dashboardSetoresAtualizar"
                    class="botao-secundario"
                >
                    <i class="bi bi-arrow-clockwise"></i>
                    Atualizar
                </button>

            </div>

            <div class="grade-setores setor-dashboard-grade-filtros">

                <label>
                    Setor

                    <select id="dashboardSetor">

                        <option value="">
                            Todos os setores
                        </option>

                    </select>
                </label>

                <label>
                    Período das compras

                    <select id="dashboardPeriodo">

                        <option value="hoje">Hoje</option>

                        <option value="semana">
                            Semana atual
                        </option>

                        <option value="7dias">
                            Últimos 7 dias
                        </option>

                        <option value="mes" selected>
                            Mês atual
                        </option>

                        <option value="30dias">
                            Últimos 30 dias
                        </option>

                        <option value="ano">
                            Ano atual
                        </option>

                        <option value="todos">
                            Todo o período
                        </option>

                        <option value="personalizado">
                            Personalizado
                        </option>

                    </select>
                </label>

                <label>
                    De

                    <input
                        id="dashboardInicio"
                        type="date"
                        disabled
                    >
                </label>

                <label>
                    Até

                    <input
                        id="dashboardFim"
                        type="date"
                        disabled
                    >
                </label>

            </div>

            <p
                id="dashboardContexto"
                class="ajuda-setores"
                role="status"
            ></p>

            <p
                id="dashboardErro"
                class="mensagem-setores erro"
                role="alert"
                hidden
            ></p>

            <p
                id="dashboardAvisos"
                class="ajuda-setores"
                role="status"
                hidden
            ></p>

        </section>

        <div id="dashboardResultados">

            <section
                class="resumo-setores setor-dashboard-kpis"
                aria-label="Indicadores de estoque e compras"
            >

                <article class="painel">

                    <i class="bi bi-box-seam icone-resumo-setores"
                        aria-hidden="true"></i>

                    <span>Estoque atual a custo</span>

                    <strong id="dashboardValorEstoque">—</strong>

                    <small id="dashboardEstoqueDetalhe"></small>

                </article>

                <article class="painel">

                    <i class="bi bi-cart3 icone-resumo-setores"
                        aria-hidden="true"></i>

                    <span>Compras confirmadas</span>

                    <strong id="dashboardValorCompras">—</strong>

                    <small id="dashboardComprasDetalhe"></small>

                </article>

                <article class="painel">

                    <i class="bi bi-exclamation-triangle icone-resumo-setores"
                        aria-hidden="true"></i>

                    <span>Produtos para reposição</span>

                    <strong id="dashboardReposicao">—</strong>

                    <small id="dashboardReposicaoDetalhe"></small>

                </article>

                <article class="painel">

                    <i class="bi bi-receipt icone-resumo-setores"
                        aria-hidden="true"></i>

                    <span>Entradas confirmadas</span>

                    <strong id="dashboardEntradas">—</strong>

                    <small id="dashboardEntradasDetalhe"></small>

                </article>

            </section>

            <div class="setor-dashboard-graficos">

                <section class="painel setor-dashboard-painel">

                    <div class="cabecalho-painel">

                        <h2 id="dashboardTituloGrafico">
                            Comparação dos setores
                        </h2>

                        <label class="setor-dashboard-seletor">

                            <span>Indicador</span>

                            <select
                                id="dashboardMetrica"
                                aria-label="Indicador do gráfico"
                            >

                                <option value="compras">
                                    Compras
                                </option>

                                <option value="estoque">
                                    Valor do estoque
                                </option>

                                <option value="reposicao">
                                    Reposição
                                </option>

                                <option value="produtos">
                                    Produtos cadastrados
                                </option>

                            </select>

                        </label>

                    </div>

                    <div
                        id="dashboardGrafico"
                        class="setor-grafico"
                    ></div>

                    <p
                        id="dashboardLegendaGrafico"
                        class="ajuda-setores"
                    ></p>

                </section>

                <section class="painel setor-dashboard-painel">

                    <div class="cabecalho-painel">
                        <h2>Compras por data</h2>
                    </div>

                    <div
                        id="dashboardGraficoDatas"
                        class="setor-grafico"
                    ></div>

                    <p
                        id="dashboardLegendaDatas"
                        class="ajuda-setores"
                    ></p>

                </section>

            </div>

            <section
                id="dashboardComparativo"
                class="painel setor-dashboard-painel"
            >

                <div class="cabecalho-painel">
                    <h2>Comparativo dos setores</h2>
                </div>

                <div class="tabela-setores-scroll">

                    <table class="tabela-setores setor-dashboard-tabela">

                        <thead>

                            <tr>
                                <th scope="col">Setor</th>
                                <th scope="col">Produtos</th>
                                <th scope="col">Estoque a custo</th>
                                <th scope="col">Reposição</th>
                                <th scope="col">Sem estoque</th>
                                <th scope="col">Compras</th>
                                <th scope="col">% das compras</th>
                            </tr>

                        </thead>

                        <tbody id="dashboardListaSetores"></tbody>

                    </table>

                </div>

                <p
                    id="dashboardComparativoVazio"
                    class="estado-vazio-setores"
                    hidden
                >
                    Nenhum setor encontrado.
                </p>

            </section>

            <section
                id="dashboardProdutos"
                class="painel setor-dashboard-painel"
                hidden
            >

                <div class="cabecalho-painel">

                    <h2>Produtos do setor</h2>

                    <label class="setor-dashboard-seletor">

                        <span>Situação do estoque</span>

                        <select id="dashboardFiltroProdutos">

                            <option value="todos">
                                Todos os produtos
                            </option>

                            <option value="reposicao">
                                Para reposição
                            </option>

                            <option value="semEstoque">
                                Sem estoque
                            </option>

                        </select>

                    </label>

                </div>

                <div
                    id="dashboardTabelaProdutos"
                    class="tabela-setores-scroll"
                >

                    <table class="tabela-setores setor-dashboard-tabela">

                        <thead>

                            <tr>
                                <th scope="col">Produto</th>
                                <th scope="col">Estoque atual</th>
                                <th scope="col">Ponto de pedido</th>
                                <th scope="col">Custo unitário</th>
                                <th scope="col">Valor em estoque</th>
                                <th scope="col">Situação</th>
                            </tr>

                        </thead>

                        <tbody id="dashboardListaProdutos"></tbody>

                    </table>

                </div>

                <p
                    id="dashboardProdutosVazios"
                    class="estado-vazio-setores"
                    hidden
                >
                    Nenhum produto encontrado neste filtro.
                </p>

            </section>

            <section
                id="dashboardResultadosVendas"
                class="painel setor-dashboard-painel"
            >

                <div class="cabecalho-painel">

                    <h2>Vendas e resultados</h2>

                    <span class="setor-dashboard-status">
                        Vendas ainda não integradas
                    </span>

                </div>

                <div class="setor-dashboard-vendas">

                    <div>
                        <span>Faturamento</span>
                        <strong id="dashboardFaturamento">—</strong>
                    </div>

                    <div>
                        <span>CMV</span>
                        <strong id="dashboardCMV">—</strong>
                    </div>

                    <div>
                        <span>Lucro bruto</span>
                        <strong id="dashboardLucro">—</strong>
                    </div>

                    <div>
                        <span>Margem bruta</span>
                        <strong id="dashboardMargem">—</strong>
                    </div>

                    <div>
                        <span>Participação nas vendas</span>
                        <strong id="dashboardParticipacao">—</strong>
                    </div>

                </div>

                <div
                    id="dashboardMetas"
                    class="setor-dashboard-metas"
                    hidden
                >

                    <div>

                        <span>Meta mensal de faturamento</span>

                        <strong id="dashboardMetaFaturamento">
                            —
                        </strong>

                    </div>

                    <div>

                        <span>Meta de margem</span>

                        <strong id="dashboardMetaMargem">
                            —
                        </strong>

                    </div>

                </div>

            </section>

        </div>

    `;

    const filtroSetor = el("dashboardSetor");

    const filtroPeriodo = el("dashboardPeriodo");

    const periodoInicio = el("dashboardInicio");

    const periodoFim = el("dashboardFim");

    const resultados = el("dashboardResultados");

    let dados = null;

    // ERROS E VALIDACOES

    function mostrarErro(mensagem = "") {

        el("dashboardErro").textContent = mensagem;

        el("dashboardErro").hidden = !mensagem;

        resultados.hidden = Boolean(mensagem);
    }

    function setorAtual() {

        return dados?.setores.find(
            s => s.id === filtroSetor.value
        ) || null;
    }

    // ATUALIZACAO DOS SETORES DISPONIVEIS

    function sincronizarSetoresFiltro(
        id = filtroSetor.value
    ) {
        filtroSetor.replaceChildren(
            new Option(
                "Todos os setores",
                ""
            )
        );

        for (const setor of dados.setores) {

            filtroSetor.add(
                new Option(
                    nomeGrupo(setor),
                    setor.id
                )
            );
        }

        filtroSetor.value =
            dados.setores.some(
                s => s.id === id
            )

                ? id

                : "";
    }

    // CARREGAMENTO DOS DADOS

    function carregarDados(
        id = filtroSetor.value
    ) {

        try {
            mostrarErro();

            const personalizado =
                filtroPeriodo.value === "personalizado";

            periodoInicio.disabled = !personalizado;

            periodoFim.disabled = !personalizado;

            const periodo = obterPeriodoSetores(
                filtroPeriodo.value,
                {
                    inicio: periodoInicio.value,
                    fim: periodoFim.value
                }
            );

            periodoInicio.value = periodo.inicio;

            periodoFim.value = periodo.fim;

            dados = obterDashboardSetores(periodo);

            sincronizarSetoresFiltro(id);

            renderizarDashboard();

        } catch (erro) {

            mostrarErro(
                erro.message ||
                "Não foi possível carregar o dashboard."
            );
        }
    }

    function selecionarSetor(id) {

        if (
            !dados ||
            !dados.setores.some(s => s.id === id)
        ) return;

        filtroSetor.value = id;

        el("dashboardFiltroProdutos").value = "todos";

        renderizarDashboard();
    }

    // INDICADORES PRINCIPAIS

    function renderizarKPIs(grupo) {

        el("dashboardValorEstoque").textContent =
            moeda(grupo.valorEstoqueCentavos);

        el("dashboardEstoqueDetalhe").textContent =
            numero(grupo.produtosAtivos) +
            " produto(s) ativo(s)";

        el("dashboardValorCompras").textContent =
            moeda(grupo.comprasCentavos);

        el("dashboardComprasDetalhe").textContent =
            "Custo de aquisição: " +
            moeda(grupo.custoAquisicaoCentavos);

        el("dashboardReposicao").textContent =
            numero(grupo.emReposicao);

        el("dashboardReposicaoDetalhe").textContent =
            numero(grupo.semEstoque) +
            " sem estoque";

        el("dashboardEntradas").textContent =
            numero(grupo.entradas);

        el("dashboardEntradasDetalhe").textContent =
            numero(grupo.fornecedoresCompras) +
            " fornecedor(es) identificado(s)";
    }

    // INDICADORES DE VENDAS E METAS

    function renderizarVendas(setor, grupo) {

        const vendas = grupo.vendas;

        el("dashboardFaturamento").textContent =
            moeda(vendas.faturamentoCentavos);

        el("dashboardCMV").textContent =
            moeda(vendas.cmvCentavos);

        el("dashboardLucro").textContent =
            moeda(vendas.lucroBrutoCentavos);

        el("dashboardMargem").textContent =
            percentual(vendas.margemBrutaPercentual);

        el("dashboardParticipacao").textContent =
            percentual(
                vendas.participacaoFaturamentoPercentual
            );

        el("dashboardMetas").hidden =
            !setor ||
            setor.tipo !== "cadastrado";

        el("dashboardMetaFaturamento").textContent =
            moeda(setor?.metaFaturamentoCentavos);

        el("dashboardMetaMargem").textContent =
            percentual(setor?.metaMargemPercentual);
    }

    // GRAFICO GERAL E INDIVIDUAL

    function renderizarGrafico(setor) {

        const metrica =
            el("dashboardMetrica").value;

        const config =
            METRICAS[metrica] || METRICAS.compras;

        let linhas;
        let titulo;

        let formato = config.formato;

        let legenda;

        let acao = null;

        if (!setor) {

            titulo = config.titulo;

            linhas = dados.setores.map(s => ({

                id: s.id,

                nome: nomeGrupo(s),

                valor: s[config.campo],

                participacao:
                    metrica === "compras"

                        ? s.participacaoComprasPercentual

                        : metrica === "estoque"

                            ? s.participacaoEstoquePercentual

                            : null
            }));

            acao = selecionarSetor;

            legenda =
                "Até 10 maiores valores positivos. " +
                "Selecione um setor para detalhar.";

        } else if (metrica === "compras") {

            titulo = "Compras por produto";

            linhas = setor.comprasPorProduto.map(
                p => ({
                    nome: p.descricao,
                    valor: p.comprasCentavos
                })
            );

            legenda =
                "Até 10 produtos com maior valor de compras no período.";

        } else if (metrica === "estoque") {

            titulo = "Valor do estoque por produto";

            linhas = setor.produtos.map(
                p => ({
                    nome: p.descricao,
                    valor: p.valorEstoqueCentavos
                })
            );

            legenda =
                "Até 10 produtos com maior valor de estoque atual.";

        } else {

            titulo =
                metrica === "reposicao"

                    ? "Reposição por categoria"

                    : "Produtos por categoria";

            const categorias = new Map();

            for (const produto of setor.produtos) {

                if (
                    metrica === "reposicao" &&
                    !produto.emReposicao
                ) continue;

                const categoria =
                    produto.categoria || "Sem categoria";

                categorias.set(
                    categoria,

                    (categorias.get(categoria) || 0) + 1
                );
            }

            linhas = [...categorias].map(
                ([nome, valor]) => ({
                    nome,
                    valor
                })
            );

            formato = numero;

            legenda =
                "Até 10 categorias com maior quantidade de produtos.";
        }

        linhas = linhas

            .filter(linha =>
                Number.isFinite(linha.valor) &&
                linha.valor > 0
            )

            .sort((a, b) =>
                b.valor - a.valor ||

                a.nome.localeCompare(
                    b.nome,
                    "pt-BR"
                )
            )

            .slice(0, 10);

        el("dashboardTituloGrafico").textContent =
            titulo;

        renderizarBarras(
            el("dashboardGrafico"),

            linhas,

            formato,

            acao,

            "Nenhum valor positivo para este indicador."
        );

        el("dashboardLegendaGrafico").textContent =
            legenda;
    }

    // EVOLUCAO DAS COMPRAS

    function renderizarDatas(grupo) {

        const datas = grupo.comprasPorDia

            .filter(dia =>
                dia.comprasCentavos > 0
            )

            .slice(-15)

            .map(dia => ({

                nome: dataBr(dia.data),

                valor: dia.comprasCentavos
            }));

        renderizarBarras(
            el("dashboardGraficoDatas"),

            datas,

            moeda,

            null,

            "Nenhum recebimento com valor positivo neste período."
        );

        el("dashboardLegendaDatas").textContent =
            "Até 15 datas mais recentes com recebimentos de valor positivo.";
    }

    // TABELA COMPARATIVA DOS SETORES

    function renderizarComparativo() {

        const corpo = el("dashboardListaSetores");

        const config =
            METRICAS[el("dashboardMetrica").value] ||
            METRICAS.compras;

        const setores = [...dados.setores].sort(
            (a, b) =>

                (b[config.campo] ?? -1) -
                (a[config.campo] ?? -1) ||

                a.nome.localeCompare(
                    b.nome,
                    "pt-BR"
                )
        );

        corpo.replaceChildren();

        for (const setor of setores) {

            const linha = criar("tr");

            celula(
                linha,

                botao(
                    nomeGrupo(setor),

                    "link-classificacao",

                    () => selecionarSetor(setor.id)
                )
            );

            celula(
                linha,
                numero(setor.totalProdutos)
            );

            celula(
                linha,
                moeda(setor.valorEstoqueCentavos)
            );

            celula(
                linha,
                numero(setor.emReposicao)
            );

            celula(
                linha,
                numero(setor.semEstoque)
            );

            celula(
                linha,
                moeda(setor.comprasCentavos)
            );

            celula(
                linha,
                percentual(
                    setor.participacaoComprasPercentual
                )
            );

            corpo.append(linha);
        }

        el("dashboardComparativoVazio").hidden =
            setores.length > 0;
    }

    // TABELA INDIVIDUAL DE PRODUTOS

    function renderizarProdutos(setor) {

        if (!setor) return;

        const filtro =
            el("dashboardFiltroProdutos").value;

        const produtos = setor.produtos.filter(p =>

            filtro === "todos" ||

            (
                filtro === "reposicao" &&
                p.emReposicao
            ) ||

            (
                filtro === "semEstoque" &&
                p.semEstoque
            )
        );

        const corpo =
            el("dashboardListaProdutos");

        corpo.replaceChildren();

        for (const produto of produtos) {

            const linha = criar("tr");

            const nome = criar(
                "div",
                "",
                "setor-dashboard-produto-nome"
            );

            nome.append(
                criar("strong", produto.descricao),

                criar("small", produto.codigo)
            );

            const rotulo = !produto.ativo

                ? "Inativo"

                : produto.estoque === null

                    ? "Conferir estoque"

                    : produto.semEstoque

                        ? "Sem estoque"

                        : produto.emReposicao

                            ? "Repor"

                            : "Normal";

            const classe = !produto.ativo

                ? "inativo"

                : produto.semEstoque ||
                    produto.estoque === null

                    ? "critico"

                    : produto.emReposicao

                        ? "reposicao"

                        : "normal";

            celula(linha, nome);

            celula(
                linha,
                numero(produto.estoque) +
                    " " + produto.unidade
            );

            celula(
                linha,
                numero(produto.minimo) +
                    " " + produto.unidade
            );

            celula(
                linha,
                moeda(produto.custoCentavos)
            );

            celula(
                linha,
                moeda(produto.valorEstoqueCentavos)
            );

            celula(
                linha,

                criar(
                    "span",

                    rotulo,

                    "setor-dashboard-situacao " +
                        classe
                )
            );

            corpo.append(linha);
        }

        el("dashboardProdutosVazios").hidden =
            produtos.length > 0;

        el("dashboardTabelaProdutos").hidden =
            !produtos.length;
    }

    // CONTEXTO E AVISOS DOS INDICADORES

    function renderizarContexto(setor, grupo) {

        const {
            inicio,
            fim
        } = dados.periodo;

        el("tituloDashboardSetores").textContent = setor

            ? "Desempenho: " + nomeGrupo(setor)

            : "Desempenho dos setores";

        const periodo = inicio || fim

            ? dataBr(inicio) +
                " a " +
                dataBr(fim)

            : "Todo o histórico";

        el("dashboardContexto").textContent =
            "Compras: " +
            periodo +
            ". Estoque: posição atual, independente do período.";

        const avisos = [];

        if (dados.estoqueDemonstrativo) {

            avisos.push(
                "O estoque utiliza os cadastros demonstrativos iniciais."
            );
        }

        if (grupo.itensClassificacaoAtual) {

            avisos.push(
                numero(grupo.itensClassificacaoAtual) +
                " item(ns) de compra sem classificação histórica usaram o cadastro atual."
            );
        }

        if (grupo.itensSemClassificacao) {

            avisos.push(
                numero(grupo.itensSemClassificacao) +
                " item(ns) de compra sem setor identificado."
            );
        }

        if (grupo.itensSemCustoAquisicao) {

            avisos.push(
                "Existem compras antigas sem custo de aquisição completo."
            );
        }

        if (grupo.produtosSemValorEstoque) {

            avisos.push(
                "Existem produtos sem dados suficientes para valorar todo o estoque."
            );
        }

        if (grupo.estoqueNegativo) {

            avisos.push(
                "Saldos negativos foram sinalizados e não compõem o valor físico do estoque."
            );
        }

        el("dashboardAvisos").textContent =
            avisos.join(" ");

        el("dashboardAvisos").hidden =
            !avisos.length;
    }

    // ATUALIZACAO GERAL DA INTERFACE

    function renderizarDashboard() {

        if (!dados) return;

        const setor = setorAtual();

        const grupo = setor || dados.totais;

        renderizarContexto(setor, grupo);

        renderizarKPIs(grupo);

        renderizarGrafico(setor);

        renderizarDatas(grupo);

        renderizarVendas(setor, grupo);

        el("dashboardComparativo").hidden =
            Boolean(setor);

        el("dashboardProdutos").hidden =
            !setor;

        if (setor) {

            renderizarProdutos(setor);

        } else {

            renderizarComparativo();
        }
    }

    // NAVEGACAO ENTRE CADASTROS E DASHBOARD

    function abrirDashboard(
        id = filtroSetor.value
    ) {

        painel.hidden = false;

        cadastro.hidden = true;

        el("novoSetor").hidden = true;

        abaDashboard.setAttribute(
            "aria-pressed",
            "true"
        );

        abaCadastro.setAttribute(
            "aria-pressed",
            "false"
        );

        carregarDados(id);
    }

    function abrirCadastro() {

        painel.hidden = true;

        cadastro.hidden = false;

        el("novoSetor").hidden = false;

        abaDashboard.setAttribute(
            "aria-pressed",
            "false"
        );

        abaCadastro.setAttribute(
            "aria-pressed",
            "true"
        );
    }

    // DASHBOARD INDIVIDUAL PELA FICHA DO SETOR

    function atualizarBotaoFicha() {

        botaoFicha.disabled =

            el("painelDetalhesSetor").hidden ||

            el("salvarSetor").dataset.estado !== "salvo";
    }

    botaoFicha.addEventListener("click", () => {

        atualizarBotaoFicha();

        if (botaoFicha.disabled) return;

        try {

            const nomeSalvo = normalizarTexto(
                el("tituloDetalhesSetor").textContent
            );

            const consulta = obterDashboardSetores(
                obterPeriodoSetores("todos")
            );

            const setor = consulta.setores.find(
                s =>

                    s.tipo === "cadastrado" &&

                    normalizarTexto(s.nome) === nomeSalvo
            );

            if (!setor) {

                throw new Error(
                    "Setor não encontrado. Atualize a página."
                );
            }

            abrirDashboard(setor.id);

            abaDashboard.focus();

        } catch (erro) {

            el("erroSetores").textContent =
                erro.message;

            el("erroSetores").hidden =
                false;
        }
    });

    // CONTROLE DO BOTAO NA FICHA

    const observador = new MutationObserver(
        atualizarBotaoFicha
    );

    observador.observe(
        el("salvarSetor"),
        {
            attributes: true,

            attributeFilter: ["data-estado"]
        }
    );

    observador.observe(
        el("painelDetalhesSetor"),
        {
            attributes: true,

            attributeFilter: ["hidden"]
        }
    );

    atualizarBotaoFicha();

    // EVENTOS DAS ABAS

    abaCadastro.addEventListener(
        "click",
        abrirCadastro
    );

    abaDashboard.addEventListener(
        "click",
        () => abrirDashboard("")
    );

    el("dashboardSetoresAtualizar").addEventListener(
        "click",
        () => carregarDados()
    );

    // EVENTOS DOS FILTROS

    filtroPeriodo.addEventListener("change", () => {

        if (
            filtroPeriodo.value === "personalizado"
        ) {

            periodoInicio.disabled = false;

            periodoFim.disabled = false;

            if (
                !periodoInicio.value ||
                !periodoFim.value
            ) {

                const periodo =
                    obterPeriodoSetores("mes");

                periodoInicio.value =
                    periodo.inicio;

                periodoFim.value =
                    periodo.fim;
            }
        }

        carregarDados();
    });

    periodoInicio.addEventListener(
        "change",
        () => carregarDados()
    );

    periodoFim.addEventListener(
        "change",
        () => carregarDados()
    );

    filtroSetor.addEventListener("change", () => {

        el("dashboardFiltroProdutos").value =
            "todos";

        if (!resultados.hidden) {

            renderizarDashboard();
        }
    });

    el("dashboardMetrica").addEventListener(
        "change",
        () => {

            if (!resultados.hidden) {

                renderizarDashboard();
            }
        }
    );

    el("dashboardFiltroProdutos").addEventListener(
        "change",
        () => {

            if (!resultados.hidden) {

                renderizarProdutos(
                    setorAtual()
                );
            }
        }
    );

    // SINCRONIZACAO ENTRE ABAS DO NAVEGADOR

    window.addEventListener("storage", evento => {

        if (

            !painel.hidden &&

            (
                evento.key === null ||

                [
                    CHAVE_PRODUTOS,

                    CHAVE_SETORES,

                    CHAVE_ENTRADAS

                ].includes(evento.key)
            )
        ) {

            carregarDados();
        }
    });
}

inicializarDashboardSetores();