/* ========================================
   GESTÃO360 - CONTROLE GLOBAL DE TEMAS
======================================== */

(() => {

    "use strict";

    if (window.Gestao360Tema) return;

    const CHAVE_TEMA = "gestao360-tema";

    const raiz = document.documentElement;

    const script = document.currentScript;

    let botaoTema = null;

    let iconeTema = null;

    // VALIDAR TEMA

    function temaValido(tema) {

        return tema === "claro" ||
            tema === "escuro";

    }

    // CARREGAR PREFERÊNCIA DO USUÁRIO

    function lerPreferencia() {

        try {

            const tema = localStorage.getItem(
                CHAVE_TEMA
            );

            return temaValido(tema)

                ? tema

                : "claro";

        } catch {

            return "claro";

        }

    }

    // SALVAR PREFERÊNCIA

    function salvarPreferencia(tema) {

        try {

            localStorage.setItem(
                CHAVE_TEMA,
                tema
            );

        } catch {

            // O tema continua funcionando mesmo
            // sem armazenamento disponível.

        }

    }

    // IDENTIFICAR TEMA ATUAL

    function temaAtual() {

        return raiz.dataset.tema === "escuro"

            ? "escuro"

            : "claro";

    }

    // APLICAR PREFERÊNCIA INICIAL

    raiz.dataset.tema = lerPreferencia();

    // CARREGAR CSS AUTOMATICAMENTE

    function carregarEstilos() {

        const existente =
            document.getElementById("estilosTema");

        if (existente) return;

        const link = document.createElement("link");

        link.id = "estilosTema";

        link.rel = "stylesheet";

        link.href = new URL(

            "../css/tema.css",

            script.src

        ).href;

        link.addEventListener(

            "load",

            atualizarGraficos

        );

        document.head.appendChild(link);

    }

    // ATUALIZAR APARÊNCIA DO BOTÃO

    function atualizarBotao() {

        if (!botaoTema || !iconeTema) return;

        const escuro = temaAtual() === "escuro";

        iconeTema.className = escuro

            ? "bi bi-sun"

            : "bi bi-moon-stars";

        botaoTema.title = escuro

            ? "Ativar tema claro"

            : "Ativar tema escuro";

        botaoTema.setAttribute(

            "aria-pressed",

            String(escuro)

        );

    }

    // OBTER CORES DO CSS

    function obterCor(nome, alternativa) {

        return getComputedStyle(raiz)

            .getPropertyValue(nome)

            .trim() || alternativa;

    }

    // ADAPTAR GRÁFICOS AO TEMA

    function atualizarGraficos() {

        const ChartJS = window.Chart;

        if (!ChartJS?.defaults) return;

        const escuro = temaAtual() === "escuro";

        const texto = obterCor(

            "--cor-texto-secundario",

            escuro ? "#aebed1" : "#64748b"

        );

        const borda = obterCor(

            "--cor-borda",

            escuro ? "#394a60" : "#e0e5ec"

        );

        const verde = obterCor(

            "--cor-primaria",

            escuro ? "#34d399" : "#008c53"

        );

        ChartJS.defaults.color = texto;

        ChartJS.defaults.borderColor = borda;

        for (const grafico of Object.values(

            ChartJS.instances || {}

        )) {

            const opcoes = grafico.config.options ||

                (grafico.config.options = {});

            // LEGENDAS

            if (

                opcoes.plugins?.legend &&

                opcoes.plugins.legend !== false

            ) {

                opcoes.plugins.legend.labels ||= {};

                opcoes.plugins.legend.labels.color =
                    texto;

            }

            // EIXOS E LINHAS DOS GRÁFICOS

            for (const eixo of Object.values(

                opcoes.scales || {}

            )) {

                if (eixo.ticks !== false) {

                    eixo.ticks ||= {};

                    eixo.ticks.color = texto;

                }

                if (eixo.grid !== false) {

                    eixo.grid ||= {};

                    eixo.grid.color = borda;

                }

                if (eixo.border !== false) {

                    eixo.border ||= {};

                    eixo.border.color = borda;

                }

                if (

                    eixo.title &&

                    eixo.title !== false

                ) {

                    eixo.title.color = texto;

                }

            }

            // GRÁFICO DE VENDAS DO DASHBOARD

            if (grafico.canvas?.id === "graficoVendas") {

                const vendas = grafico.data.datasets.find(

                    conjunto => conjunto.label === "Vendas"

                );

                if (vendas) {

                    vendas.borderColor = verde;

                    vendas.backgroundColor = escuro

                        ? "rgba(52, 211, 153, 0.15)"

                        : "rgba(0, 140, 83, 0.15)";

                }

            }

            grafico.update("none");

        }

    }

    // APLICAR TEMA

    function aplicarTema(
        tema,
        persistir = true
    ) {

        if (!temaValido(tema)) return;

        raiz.dataset.tema = tema;

        if (persistir) {

            salvarPreferencia(tema);

        }

        atualizarBotao();

        atualizarGraficos();

        window.dispatchEvent(

            new CustomEvent(

                "gestao360:tema-alterado",

                {

                    detail: { tema }

                }

            )

        );

    }

    // ALTERNAR ENTRE CLARO E ESCURO

    function alternarTema() {

        aplicarTema(

            temaAtual() === "escuro"

                ? "claro"

                : "escuro"

        );

    }

    // CRIAR BOTÃO AUTOMATICAMENTE

    function criarBotaoTema() {

        const barra = document.querySelector(
            ".acoes-topbar"
        );

        if (!barra) return;

        botaoTema = document.createElement("button");

        botaoTema.type = "button";

        botaoTema.id = "botaoTema";

        botaoTema.className = "botao-tema";

        botaoTema.setAttribute(

            "aria-label",

            "Tema escuro"

        );

        iconeTema = document.createElement("i");

        iconeTema.setAttribute(

            "aria-hidden",

            "true"

        );

        botaoTema.appendChild(iconeTema);

        botaoTema.addEventListener(

            "click",

            alternarTema

        );

        // Inserir antes das notificações e do perfil.

        barra.prepend(botaoTema);

        atualizarBotao();

    }

    // INICIALIZAR TEMA

    function iniciarTema() {

        if (!document.getElementById("botaoTema")) {

            criarBotaoTema();

        }

        atualizarGraficos();

    }

    // SINCRONIZAR TEMA ENTRE ABAS DO NAVEGADOR

    window.addEventListener(

        "storage",

        evento => {

            if (

                evento.key === CHAVE_TEMA ||

                evento.key === null

            ) {

                aplicarTema(

                    lerPreferencia(),

                    false

                );

            }

        }

    );

    // ATUALIZAR AO VOLTAR PARA UMA PÁGINA

    window.addEventListener(

        "pageshow",

        evento => {

            if (evento.persisted) {

                aplicarTema(

                    lerPreferencia(),

                    false

                );

            }

        }

    );

    // CONTROLE GLOBAL PARA FUTURAS PÁGINAS

    window.Gestao360Tema = {

        atual: temaAtual,

        aplicar: aplicarTema,

        alternar: alternarTema,

        atualizarGraficos

    };

    // CARREGAR ESTILOS

    carregarEstilos();

    // AGUARDAR CARREGAMENTO DA PÁGINA

    if (document.readyState === "loading") {

        document.addEventListener(

            "DOMContentLoaded",

            iniciarTema,

            {

                once: true

            }

        );

    } else {

        iniciarTema();

    }

})();