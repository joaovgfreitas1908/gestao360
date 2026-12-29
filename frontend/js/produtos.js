async function iniciarProdutos() {

    const {
        listarProdutos,
        listarClassificacoes,
        CHAVE_PRODUTOS,
        normalizarTexto
    } = await import("./produtos-dados.js");

    const {
        CHAVE_SETORES
    } = await import("./setores-dados.js");

    let produtos = [];

    let classificacoes = [];

    let mapaClassificacoes = new Map();

    // ========================================
    // FORMATAÇÃO DOS VALORES
    // ========================================

    const moeda = new Intl.NumberFormat("pt-BR", {
        style: "currency",
        currency: "BRL"
    });

    const percentual = new Intl.NumberFormat("pt-BR", {
        style: "percent",
        minimumFractionDigits: 1,
        maximumFractionDigits: 1
    });

    const quantidade = new Intl.NumberFormat("pt-BR", {
        maximumFractionDigits: 3
    });

    // ========================================
    // FILTRO DE SETORES
    // ========================================

    function garantirFiltroSetor() {

        const existente = document.getElementById(
            "filtroSetor"
        );

        if (existente) return existente;

        const campo = document.createElement("div");

        campo.className = "campo-filtro";

        const rotulo = document.createElement("label");

        rotulo.htmlFor = "filtroSetor";

        rotulo.textContent = "Setor";

        const select = document.createElement("select");

        select.id = "filtroSetor";

        campo.append(rotulo, select);

        const campoCategoria = document
            .getElementById("filtroCategoria")
            .closest(".campo-filtro");

        campoCategoria.before(campo);

        return select;
    }

    // ========================================
    // ELEMENTOS DA PÁGINA
    // ========================================

    const campos = {

        pesquisa: document.getElementById("buscarProduto"),

        setor: garantirFiltroSetor(),

        categoria: document.getElementById("filtroCategoria"),

        fornecedor: document.getElementById("filtroFornecedor"),

        situacao: document.getElementById("filtroSituacao"),

        estoque: document.getElementById("filtroEstoque")

    };

    const buscaGlobal = document.getElementById("buscaGlobal");

    const listaProdutos = document.getElementById("listaProdutos");

    const porPagina = document.getElementById("porPagina");

    const aviso = document.getElementById("avisoSistema");

    // Atualiza os rótulos sem precisar alterar o HTML.

    campos.pesquisa.placeholder =
        "Código interno, EAN, PLU ou descrição";

    buscaGlobal.placeholder =
        "Buscar produto, EAN ou PLU...";

    const cabecalhoCodigo = document.querySelector(
        ".tabela-produtos thead th:first-child"
    );

    if (cabecalhoCodigo) {

        cabecalhoCodigo.textContent =
            "Código / EAN / PLU";
    }

    let paginaAtual = 1;

    let tempoAviso;

    // ========================================
    // INDICADORES
    // ========================================

    function estoqueCritico(produto) {

        return produto.ativo &&
            produto.estoque <= produto.minimo;
    }

    function calcularMargem(produto) {

        return produto.venda > 0

            ? (produto.venda - produto.custo) / produto.venda

            : null;
    }

    // ========================================
    // CLASSIFICAÇÕES
    // ========================================

    function chaveClassificacao(registro) {

        return JSON.stringify([

            registro.setor,

            registro.categoria,

            registro.subcategoria

        ].map(normalizarTexto));
    }

    function classificacaoDoProduto(produto) {

        return mapaClassificacoes.get(
            chaveClassificacao(produto)
        );
    }

    function preencherOpcoes(
        select,
        opcoes,
        textoTodos
    ) {

        const escolhido = select.value;

        select.replaceChildren();

        const todos = document.createElement("option");

        todos.value = "";

        todos.textContent = textoTodos;

        select.appendChild(todos);

        opcoes.sort((a, b) =>

            a.texto.localeCompare(
                b.texto,
                "pt-BR",
                {
                    sensitivity: "base",
                    numeric: true
                }
            )
        );

        opcoes.forEach(item => {

            const opcao = document.createElement("option");

            opcao.value = item.valor;

            opcao.textContent = item.texto;

            select.appendChild(opcao);
        });

        select.value = opcoes.some(item =>

            item.valor === escolhido

        )

            ? escolhido

            : "";
    }

    function preencherSetores() {

        const opcoes = classificacoes

            .filter(item =>

                item.setorId &&
                !item.categoriaId
            )

            .map(item => ({

                valor: item.setorId,

                texto: item.setor +

                    (item.setorAtivo ? "" : " (inativo)")

            }));

        preencherOpcoes(
            campos.setor,
            opcoes,
            "Todos"
        );
    }

    function preencherCategorias() {

        const setorId = campos.setor.value;

        const opcoes = classificacoes

            .filter(item =>

                item.categoriaId &&

                !item.subcategoriaId &&

                (
                    !setorId ||
                    item.setorId === setorId
                )
            )

            .map(item => ({

                valor: item.categoriaId,

                texto: item.categoria +

                    (setorId ? "" : " — " + item.setor) +

                    (item.ativa ? "" : " (inativa)")

            }));

        preencherOpcoes(

            campos.categoria,

            opcoes,

            "Todas"
        );
    }

    function preencherFornecedores() {

        const valores = [...new Set(

            produtos.map(produto =>

                produto.fornecedor

            ).filter(Boolean)

        )];

        preencherOpcoes(

            campos.fornecedor,

            valores.map(valor => ({

                valor,

                texto: valor

            })),

            "Todos"
        );
    }

    // ========================================
    // RESUMO DOS PRODUTOS
    // ========================================

    function atualizarResumo() {

        document.getElementById(
            "totalProdutos"
        ).textContent = produtos.length;

        document.getElementById(
            "totalAtivos"
        ).textContent = produtos.filter(
            produto => produto.ativo
        ).length;

        document.getElementById(
            "totalCriticos"
        ).textContent = produtos.filter(
            estoqueCritico
        ).length;

        document.getElementById(
            "totalInativos"
        ).textContent = produtos.filter(
            produto => !produto.ativo
        ).length;
    }

    // ========================================
    // PESQUISA E FILTRAGEM DE PRODUTOS
    // ========================================

    function filtrarProdutos() {

        const termo = normalizarTexto(
            campos.pesquisa.value
        );

        const filtrados = produtos.filter(produto => {

            // Pesquisa por todos os identificadores comerciais.

            const correspondePesquisa = [

                produto.codigo,

                produto.ean,

                produto.codigoVenda,

                produto.descricao,

                produto.descricaoComercial,

                produto.setor,

                produto.categoria,

                produto.subcategoria

            ].some(valor =>

                normalizarTexto(valor).includes(termo)
            );

            const classificacao =
                classificacaoDoProduto(produto);

            const correspondeSetor =

                !campos.setor.value ||

                classificacao?.setorId === campos.setor.value;

            const correspondeCategoria =

                !campos.categoria.value ||

                classificacao?.categoriaId === campos.categoria.value;

            const correspondeFornecedor =

                !campos.fornecedor.value ||

                produto.fornecedor === campos.fornecedor.value;

            const correspondeSituacao =

                !campos.situacao.value ||

                (

                    campos.situacao.value === "ativo"

                        ? produto.ativo

                        : !produto.ativo
                );

            let correspondeEstoque = true;

            if (campos.estoque.value === "critico") {

                correspondeEstoque =
                    estoqueCritico(produto);

            } else if (campos.estoque.value === "zerado") {

                correspondeEstoque =
                    produto.estoque === 0;

            } else if (campos.estoque.value === "regular") {

                correspondeEstoque =
                    produto.estoque > produto.minimo;
            }

            return correspondePesquisa &&

                correspondeSetor &&

                correspondeCategoria &&

                correspondeFornecedor &&

                correspondeSituacao &&

                correspondeEstoque;
        });

        // EAN e PLU exatos aparecem primeiro na pesquisa.

        if (termo) {

            const prioridade = produto =>

                [

                    produto.ean,

                    produto.codigoVenda

                ].some(valor =>

                    normalizarTexto(valor) === termo

                ) ? 1 : 0;

            filtrados.sort((a, b) =>

                prioridade(b) - prioridade(a)
            );
        }

        return filtrados;
    }

    // ========================================
    // CRIAÇÃO DOS ELEMENTOS DA TABELA
    // ========================================

    function criarTexto(tag, valor, classe) {

        const elemento = document.createElement(tag);

        elemento.textContent = valor;

        if (classe) {

            elemento.className = classe;
        }

        return elemento;
    }

    function criarCelula(linha, valor, classe) {

        const celula = criarTexto(

            "td",

            valor,

            classe
        );

        linha.appendChild(celula);

        return celula;
    }

    function criarAcao(
        acao,
        descricao,
        icone,
        produto
    ) {

        const botao = document.createElement("button");

        botao.type = "button";

        botao.className = "acao-produto";

        botao.dataset.acaoProduto = acao;

        botao.dataset.codigo = produto.codigo;

        botao.title = descricao;

        botao.setAttribute(

            "aria-label",

            descricao + " " + produto.descricao
        );

        const simbolo = document.createElement("i");

        simbolo.className = "bi " + icone;

        simbolo.setAttribute(
            "aria-hidden",
            "true"
        );

        botao.appendChild(simbolo);

        return botao;
    }

    // ========================================
    // CRIAÇÃO DA LINHA DO PRODUTO
    // ========================================

    function criarLinha(produto) {

        const linha = document.createElement("tr");

        // CÓDIGO INTERNO, EAN E PLU

        const codigo = criarCelula(linha, "");

        codigo.append(

            criarTexto(

                "span",

                produto.codigo,

                "codigo-produto"
            ),

            criarTexto(

                "small",

                produto.ean

                    ? "EAN: " + produto.ean

                    : "Sem EAN",

                "subtexto-produto"
            )
        );

        if (produto.codigoVenda) {

            codigo.appendChild(criarTexto(

                "small",

                "PLU: " + produto.codigoVenda,

                "subtexto-produto"
            ));
        }

        // DESCRIÇÃO DO PRODUTO

        const descricao = criarCelula(linha, "");

        const linkProduto = criarTexto(

            "a",

            produto.descricao,

            "descricao-produto"
        );

        linkProduto.href =

            "ficha-produto.html?id=" +

            encodeURIComponent(produto.codigo);

        descricao.append(

            linkProduto,

            criarTexto(

                "small",

                produto.fornecedor,

                "subtexto-produto"
            )
        );

        // SETOR, CATEGORIA E SUBCATEGORIA

        const categoria = criarCelula(

            linha,

            produto.categoria
        );

        categoria.appendChild(criarTexto(

            "small",

            [

                produto.setor,

                produto.subcategoria

            ].filter(Boolean).join(" / "),

            "subtexto-produto"
        ));

        if (
            classificacaoDoProduto(produto)?.ativa === false
        ) {

            categoria.appendChild(criarTexto(

                "small",

                "Classificação inativa",

                "subtexto-produto"
            ));
        }

        // ESTOQUE

        const estoque = criarCelula(

            linha,

            quantidade.format(produto.estoque) +

                " " +

                produto.unidade,

            estoqueCritico(produto)

                ? "estoque-critico"

                : ""
        );

        if (estoqueCritico(produto)) {

            estoque.appendChild(

                criarTexto(

                    "small",

                    "Ponto de pedido atingido",

                    "subtexto-produto"
                )
            );
        }

        // CUSTO E PREÇO DE VENDA

        criarCelula(

            linha,

            moeda.format(produto.custo / 100),

            "valor-produto"
        );

        criarCelula(

            linha,

            moeda.format(produto.venda / 100),

            "valor-produto"
        );

        // MARGEM BRUTA

        const margem = calcularMargem(produto);

        criarCelula(

            linha,

            margem === null

                ? "—"

                : percentual.format(margem),

            "valor-produto"
        );

        // SITUAÇÃO DO PRODUTO

        const situacao = criarCelula(
            linha,
            ""
        );

        situacao.appendChild(

            criarTexto(

                "span",

                produto.ativo

                    ? "Ativo"

                    : "Inativo",

                "situacao-produto " +

                    (

                        produto.ativo

                            ? "ativo"

                            : "inativo"
                    )
            )
        );

        // AÇÕES

        const acoes = criarCelula(linha, "");

        const grupo = document.createElement("div");

        grupo.className = "acoes-linha";

        grupo.append(

            criarAcao(
                "editar",
                "Editar",
                "bi-pencil",
                produto
            ),

            criarAcao(
                "duplicar",
                "Duplicar",
                "bi-copy",
                produto
            ),

            criarAcao(
                "historico",
                "Histórico",
                "bi-clock-history",
                produto
            )
        );

        acoes.appendChild(grupo);

        return linha;
    }

    // ========================================
    // FILTROS RÁPIDOS
    // ========================================

    function atualizarFiltroRapido() {

        const outrosFiltros =

            normalizarTexto(campos.pesquisa.value) ||

            campos.setor.value ||

            campos.categoria.value ||

            campos.fornecedor.value;

        let filtroAtivo = "";

        if (!outrosFiltros) {

            if (
                !campos.situacao.value &&
                !campos.estoque.value
            ) {

                filtroAtivo = "todos";

            } else if (

                campos.situacao.value === "ativo" &&

                !campos.estoque.value

            ) {

                filtroAtivo = "ativos";

            } else if (

                !campos.situacao.value &&

                campos.estoque.value === "critico"

            ) {

                filtroAtivo = "criticos";

            } else if (

                campos.situacao.value === "inativo" &&

                !campos.estoque.value

            ) {

                filtroAtivo = "inativos";
            }
        }

        document.querySelectorAll("[data-filtro-rapido]")

            .forEach(botao => {

                const ativo =

                    botao.dataset.filtroRapido === filtroAtivo;

                botao.classList.toggle(
                    "ativo",
                    ativo
                );

                botao.setAttribute(

                    "aria-pressed",

                    String(ativo)
                );
            });
    }

    // ========================================
    // ATUALIZAÇÃO DA LISTAGEM E PAGINAÇÃO
    // ========================================

    function atualizarListagem() {

        const filtrados = filtrarProdutos();

        const limite = Number(porPagina.value);

        const totalPaginas = Math.max(

            1,

            Math.ceil(filtrados.length / limite)
        );

        paginaAtual = Math.max(

            1,

            Math.min(paginaAtual, totalPaginas)
        );

        const inicio = (paginaAtual - 1) * limite;

        const fim = Math.min(

            inicio + limite,

            filtrados.length
        );

        listaProdutos.replaceChildren();

        filtrados.slice(inicio, fim).forEach(produto => {

            listaProdutos.appendChild(
                criarLinha(produto)
            );
        });

        document.getElementById("estadoVazio").hidden =

            filtrados.length > 0;

        document.getElementById("resultadoProdutos").textContent =

            filtrados.length

                ? "Exibindo " +

                    (inicio + 1) + "–" + fim +

                    " de " +

                    filtrados.length +

                    " produtos"

                : "0 produtos encontrados";

        document.getElementById("numeroPagina").textContent =

            paginaAtual + " de " + totalPaginas;

        document.getElementById("paginaAnterior").disabled =

            paginaAtual === 1;

        document.getElementById("proximaPagina").disabled =

            paginaAtual >= totalPaginas;

        atualizarFiltroRapido();
    }

    function aplicarFiltros() {

        paginaAtual = 1;

        atualizarListagem();
    }

    function aplicarPesquisa(valor) {

        campos.pesquisa.value = valor;

        buscaGlobal.value = valor;

        aplicarFiltros();
    }

    function limparFiltros() {

        Object.values(campos).forEach(campo => {

            campo.value = "";
        });

        buscaGlobal.value = "";

        preencherCategorias();
    }

    // ========================================
    // EVENTOS DE PESQUISA E FILTRAGEM
    // ========================================

    document.getElementById("formFiltros")

        .addEventListener("submit", evento => {

            evento.preventDefault();

            aplicarFiltros();
        });

    document.getElementById("formFiltros")

        .addEventListener("reset", evento => {

            evento.preventDefault();

            limparFiltros();

            aplicarFiltros();
        });

    campos.pesquisa.addEventListener("input", () => {

        aplicarPesquisa(
            campos.pesquisa.value
        );
    });

    buscaGlobal.addEventListener("input", () => {

        aplicarPesquisa(
            buscaGlobal.value
        );
    });

    campos.setor.addEventListener("change", () => {

        preencherCategorias();

        aplicarFiltros();
    });

    [

        campos.categoria,

        campos.fornecedor,

        campos.situacao,

        campos.estoque

    ].forEach(campo => {

        campo.addEventListener(
            "change",
            aplicarFiltros
        );
    });

    document.querySelectorAll("[data-filtro-rapido]")

        .forEach(botao => {

            botao.addEventListener("click", () => {

                limparFiltros();

                const filtro =
                    botao.dataset.filtroRapido;

                if (filtro === "ativos") {

                    campos.situacao.value = "ativo";

                } else if (filtro === "inativos") {

                    campos.situacao.value = "inativo";

                } else if (filtro === "criticos") {

                    campos.estoque.value = "critico";
                }

                aplicarFiltros();
            });
        });

    // ========================================
    // EVENTOS DA PAGINAÇÃO
    // ========================================

    porPagina.addEventListener(
        "change",
        aplicarFiltros
    );

    document.getElementById("paginaAnterior")

        .addEventListener("click", () => {

            paginaAtual--;

            atualizarListagem();
        });

    document.getElementById("proximaPagina")

        .addEventListener("click", () => {

            paginaAtual++;

            atualizarListagem();
        });

    // ========================================
    // BUSCA GLOBAL
    // ========================================

    document.getElementById("formBusca")

        .addEventListener("submit", evento => {

            evento.preventDefault();

            aplicarPesquisa(
                buscaGlobal.value
            );
        });

    // ========================================
    // AVISOS DO SISTEMA
    // ========================================

    function mostrarAviso(mensagem) {

        aviso.textContent = mensagem;

        aviso.hidden = false;

        clearTimeout(tempoAviso);

        tempoAviso = setTimeout(() => {

            aviso.hidden = true;

        }, 3500);
    }

    // ========================================
    // NOVO PRODUTO
    // ========================================

    document.getElementById("novoProduto")

        .addEventListener("click", () => {

            window.location.assign(
                "ficha-produto.html"
            );
        });

    // ========================================
    // ETIQUETAS
    // ========================================

    document.getElementById("botaoEtiquetas")

        .addEventListener("click", () => {

            mostrarAviso(

                "A impressão de etiquetas está em desenvolvimento."
            );
        });

    // ========================================
    // AÇÕES DA LISTAGEM
    // ========================================

    listaProdutos.addEventListener("click", evento => {

        const botao = evento.target.closest(
            "[data-acao-produto]"
        );

        if (!botao) {

            return;
        }

        const produto = produtos.find(

            item => item.codigo === botao.dataset.codigo
        );

        if (!produto) {

            return;
        }

        const id = encodeURIComponent(
            produto.codigo
        );

        const rotas = {

            editar:
                "ficha-produto.html?id=" + id,

            duplicar:
                "ficha-produto.html?duplicar=" + id,

            historico:
                "ficha-produto.html?id=" + id + "&aba=historico"

        };

        const destino =
            rotas[botao.dataset.acaoProduto];

        if (destino) {

            window.location.assign(destino);
        }
    });

    // ========================================
    // MENU LATERAL
    // ========================================

    const sidebar = document.getElementById(
        "sidebar"
    );

    const botaoMenu = document.getElementById(
        "botaoMenu"
    );

    const telaMobile = window.matchMedia(
        "(max-width: 900px)"
    );

    function atualizarMenu() {

        botaoMenu.setAttribute(

            "aria-expanded",

            String(

                telaMobile.matches

                    ? sidebar.classList.contains("aberta")

                    : !document.body.classList.contains(
                        "menu-recolhido"
                    )
            )
        );
    }

    botaoMenu.setAttribute(
        "aria-controls",
        "sidebar"
    );

    botaoMenu.addEventListener("click", () => {

        if (telaMobile.matches) {

            sidebar.classList.toggle("aberta");

        } else {

            document.body.classList.toggle(
                "menu-recolhido"
            );
        }

        atualizarMenu();
    });

    telaMobile.addEventListener("change", () => {

        sidebar.classList.remove("aberta");

        document.body.classList.remove(
            "menu-recolhido"
        );

        atualizarMenu();
    });

    document.addEventListener("click", evento => {

        if (

            telaMobile.matches &&

            !sidebar.contains(evento.target) &&

            !botaoMenu.contains(evento.target)

        ) {

            sidebar.classList.remove("aberta");

            atualizarMenu();
        }

        const botao = evento.target.closest(
            "[data-modulo]"
        );

        if (botao) {

            mostrarAviso(

                botao.textContent.trim() +

                ": módulo em desenvolvimento."
            );
        }
    });

    document.addEventListener("keydown", evento => {

        if (

            evento.key === "Escape" &&

            sidebar.classList.contains("aberta")

        ) {

            sidebar.classList.remove("aberta");

            atualizarMenu();

            botaoMenu.focus();
        }
    });

    // ========================================
    // PERFIL
    // ========================================

    document.getElementById("botaoPerfil")

        .addEventListener("click", () => {

            mostrarAviso(

                "O perfil será disponibilizado junto ao módulo de usuários."
            );
        });

    // ========================================
    // CONTADOR DE NOTIFICAÇÕES
    // ========================================

    function atualizarContadorNotificacoes() {

        const ids = [

            "financeiro:boletos vencidos",

            "estoque:estoque critico",

            "financeiro:vencimentos hoje",

            "fiscal:pendencias fiscais",

            "estoque:produtos proximos ao vencimento"

        ];

        let lidas = [];

        try {

            const salvas = JSON.parse(

                localStorage.getItem(
                    "gestao360-notificacoes-lidas"
                )
            );

            if (Array.isArray(salvas)) {

                lidas = salvas;
            }

        } catch {

            console.warn(

                "Não foi possível consultar as notificações."
            );
        }

        const restantes = ids.filter(

            id => !lidas.includes(id)

        ).length;

        const contador = document.getElementById(

            "contadorNotificacoes"
        );

        contador.textContent = restantes;

        contador.hidden = restantes === 0;
    }

    // ========================================
    // SINCRONIZAÇÃO DE PRODUTOS
    // ========================================

    function recarregarProdutos() {

        try {

            classificacoes =
                listarClassificacoes();

            mapaClassificacoes = new Map(

                classificacoes.map(item => [

                    chaveClassificacao(item),

                    item
                ])
            );

            produtos = listarProdutos();

            preencherSetores();

            preencherCategorias();

            preencherFornecedores();

            atualizarResumo();

            atualizarListagem();

        } catch (erro) {

            mostrarAviso(erro.message);
        }
    }

    window.addEventListener("pageshow", evento => {

        if (evento.persisted) {

            recarregarProdutos();
        }
    });

    window.addEventListener("storage", evento => {

        if (

            evento.key === CHAVE_PRODUTOS ||

            evento.key === CHAVE_SETORES ||

            evento.key === null

        ) {

            recarregarProdutos();
        }
    });

    // ========================================
    // INICIALIZAÇÃO DA PÁGINA
    // ========================================

    recarregarProdutos();

    const termoInicial = new URLSearchParams(

        window.location.search

    ).get("busca");

    if (termoInicial) {

        aplicarPesquisa(termoInicial);
    }

    atualizarMenu();

    atualizarContadorNotificacoes();
}

iniciarProdutos().catch(erro => {

    const aviso = document.getElementById(
        "avisoSistema"
    );

    aviso.textContent =

        "Erro ao carregar produtos: " + erro.message;

    aviso.hidden = false;
});