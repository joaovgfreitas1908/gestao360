const sidebar = document.getElementById("sidebar");
const botaoMenu = document.getElementById("botaoMenu");
const filtroPeriodo = document.getElementById("filtroPeriodo");
const cards = [...document.querySelectorAll(".card-indicador")];
const telaMobile = window.matchMedia("(max-width: 900px)");

const moeda = new Intl.NumberFormat("pt-BR", {
    style: "currency",
    currency: "BRL"
});

const percentual = new Intl.NumberFormat("pt-BR", {
    style: "percent",
    minimumFractionDigits: 1,
    maximumFractionDigits: 1
});

const hoje = new Date();
hoje.setHours(12, 0, 0, 0);

let graficoVendas;
let periodoAtual = "hoje";
let dadosAtuais = {};
let dadosNumericos = {};
let intervaloAtual;

function formatarData(data) {
    const ano = data.getFullYear();
    const mes = String(data.getMonth() + 1).padStart(2, "0");
    const dia = String(data.getDate()).padStart(2, "0");

    return `${ano}-${mes}-${dia}`;
}

function deslocarData(data, dias) {
    const novaData = new Date(data);
    novaData.setDate(novaData.getDate() + dias);

    return novaData;
}

const historicoRecente = [
    285000,
    410000,
    430000,
    490000,
    460000,
    590000,
    684250
];

const historicoVendas = Array.from({ length: 366 }, (_, indice) => {
    const diasAtras = 365 - indice;
    const data = deslocarData(hoje, -diasAtras);

    let vendas = diasAtras < 7
        ? historicoRecente[6 - diasAtras]
        : 350000 + ((diasAtras * 37493) % 450000);

    let cmv = Math.round(vendas * 0.65);
    let quantidadeVendas = Math.round(vendas / 4250);

    return {
        data: formatarData(data),
        vendas,
        cmv,
        quantidadeVendas
    };
});

function obterDados(inicio, fim) {
    return historicoVendas.filter(registro =>
        registro.data >= inicio && registro.data <= fim
    );
}

function calcularIndicadores(registros) {

    const totais = registros.reduce((total, registro) => {

        total.vendas += registro.vendas;
        total.cmv += registro.cmv;
        total.quantidadeVendas += registro.quantidadeVendas;

        return total;

    }, {
        vendas: 0,
        cmv: 0,
        quantidadeVendas: 0
    });

    const lucro = totais.vendas - totais.cmv;

    const margem = totais.vendas > 0
        ? lucro / totais.vendas
        : null;

    const ticket = totais.quantidadeVendas > 0
        ? totais.vendas / totais.quantidadeVendas
        : null;

    const markup = totais.cmv > 0
        ? lucro / totais.cmv
        : null;

    dadosNumericos = {
        vendas: totais.vendas / 100,
        cmv: totais.cmv / 100,
        lucro: lucro / 100,
        margem,
        ticket: ticket === null ? null : ticket / 100,
        markup
    };

    return {
        vendas: moeda.format(totais.vendas / 100),
        cmv: moeda.format(totais.cmv / 100),
        lucro: moeda.format(lucro / 100),
        margem: margem === null ? "—" : percentual.format(margem),
        ticket: ticket === null ? "—" : moeda.format(ticket / 100),
        markup: markup === null ? "—" : percentual.format(markup)
    };
}

function atualizarIndicadores(inicio, fim) {

    const registros = obterDados(inicio, fim);

    dadosAtuais = calcularIndicadores(registros);

    document.getElementById("valorVendas").textContent = dadosAtuais.vendas;
    document.getElementById("valorCmv").textContent = dadosAtuais.cmv;
    document.getElementById("valorLucro").textContent = dadosAtuais.lucro;
    document.getElementById("valorMargem").textContent = dadosAtuais.margem;
    document.getElementById("valorTicket").textContent = dadosAtuais.ticket;
    document.getElementById("valorMarkup").textContent = dadosAtuais.markup;

}

function prepararDadosGrafico(registros) {

    if (registros.length <= 31) {

        return registros.map(registro => ({
            rotulo: registro.data.slice(8, 10) + "/" + registro.data.slice(5, 7),
            vendas: registro.vendas / 100,
            cmv: registro.cmv / 100
        }));

    }

    const meses = {};

    registros.forEach(registro => {

        const mes = registro.data.slice(0, 7);

        if (!meses[mes]) {
            meses[mes] = {
                vendas: 0,
                cmv: 0
            };
        }

        meses[mes].vendas += registro.vendas / 100;
        meses[mes].cmv += registro.cmv / 100;

    });

    return Object.entries(meses).map(([mes, valores]) => ({
        rotulo: mes.slice(5, 7) + "/" + mes.slice(0, 4),
        vendas: valores.vendas,
        cmv: valores.cmv
    }));

}

function atualizarGrafico(inicio, fim, titulo) {

    const canvas = document.getElementById("graficoVendas");

    if (typeof Chart === "undefined") {

        canvas.hidden = true;

        let avisoGrafico = document.getElementById("avisoGrafico");

        if (!avisoGrafico) {
            avisoGrafico = document.createElement("p");
            avisoGrafico.id = "avisoGrafico";
            avisoGrafico.className = "aviso-grafico";
            avisoGrafico.textContent = "Não foi possível carregar o gráfico. Verifique a conexão e atualize a página.";
            canvas.parentElement.appendChild(avisoGrafico);
        }

        return;
    }

    const registros = obterDados(inicio, fim);
    const dados = prepararDadosGrafico(registros);

    const labels = dados.map(registro => registro.rotulo);
    const vendas = dados.map(registro => registro.vendas);
    const custos = dados.map(registro => registro.cmv);

    const tituloGrafico = document.querySelector(".painel-grafico h2");

    tituloGrafico.lastChild.textContent = " Vendas x CMV — " + titulo;

    if (graficoVendas) {

        graficoVendas.data.labels = labels;
        graficoVendas.data.datasets[0].data = vendas;
        graficoVendas.data.datasets[1].data = custos;
        graficoVendas.update();

        return;
    }

    graficoVendas = new Chart(canvas, {

        type: "line",

        data: {

            labels,

            datasets: [

                {
                    label: "Vendas",
                    data: vendas,
                    borderColor: "#008c53",
                    backgroundColor: "rgba(0, 140, 83, 0.15)",
                    borderWidth: 3,
                    tension: 0.35,
                    pointRadius: 3,
                    pointHoverRadius: 6,
                    fill: true
                },

                {
                    label: "CMV",
                    data: custos,
                    borderColor: "#94a3b8",
                    backgroundColor: "rgba(148, 163, 184, 0.08)",
                    borderWidth: 2.5,
                    tension: 0.35,
                    pointRadius: 3,
                    pointHoverRadius: 6,
                    fill: true
                }

            ]

        },

        options: {

            responsive: true,
            maintainAspectRatio: false,

            interaction: {
                mode: "index",
                intersect: false
            },

            plugins: {

                legend: {
                    position: "top",
                    align: "end",
                    labels: {
                        usePointStyle: true,
                        boxWidth: 9,
                        padding: 18
                    }
                },

                tooltip: {

                    callbacks: {

                        label(contexto) {

                            return contexto.dataset.label + ": " +
                                moeda.format(contexto.parsed.y);

                        }

                    }

                }

            },

            scales: {

                x: {
                    grid: {
                        display: false
                    }
                },

                y: {

                    beginAtZero: true,

                    ticks: {
                        callback: valor => {
                            return "R$ " + Number(valor).toLocaleString("pt-BR");
                        }
                    },

                    grid: {
                        color: "#e2e8f0"
                    }

                }

            }

        }

    });

}

function aplicarPeriodo(periodo, inicioPersonalizado, fimPersonalizado) {

    let inicio = formatarData(hoje);
    let fim = formatarData(hoje);
    let inicioGrafico = formatarData(deslocarData(hoje, -6));
    let titulo = "últimos 7 dias";

    if (periodo === "ontem") {

        inicio = formatarData(deslocarData(hoje, -1));
        fim = inicio;
        inicioGrafico = formatarData(deslocarData(hoje, -7));

        titulo = "7 dias até ontem";

    } else if (periodo === "7dias") {

        inicio = formatarData(deslocarData(hoje, -6));

    } else if (periodo === "mes") {

        inicio = formatarData(
            new Date(hoje.getFullYear(), hoje.getMonth(), 1)
        );

        inicioGrafico = inicio;
        titulo = "este mês";

    } else if (periodo === "ano") {

        inicio = formatarData(
            new Date(hoje.getFullYear(), 0, 1)
        );

        inicioGrafico = inicio;
        titulo = "este ano";

    } else if (periodo === "personalizado") {

        inicio = inicioPersonalizado;
        fim = fimPersonalizado;
        inicioGrafico = inicio;
        titulo = "período personalizado";

    }

    periodoAtual = periodo;

    intervaloAtual = {
        inicio,
        fim
    };

    filtroPeriodo.value = periodo;

    atualizarIndicadores(inicio, fim);
    atualizarGrafico(inicioGrafico, fim, titulo);

}

function alternarMenu() {

    if (telaMobile.matches) {

        sidebar.classList.toggle("aberta");

        botaoMenu.setAttribute(
            "aria-expanded",
            sidebar.classList.contains("aberta")
        );

    } else {

        document.body.classList.toggle("menu-recolhido");

        botaoMenu.setAttribute(
            "aria-expanded",
            !document.body.classList.contains("menu-recolhido")
        );

    }

}

botaoMenu.addEventListener("click", alternarMenu);

botaoMenu.setAttribute("aria-controls", "sidebar");

botaoMenu.setAttribute(
    "aria-expanded",
    String(!telaMobile.matches)
);

telaMobile.addEventListener("change", () => {

    sidebar.classList.remove("aberta");
    document.body.classList.remove("menu-recolhido");

    botaoMenu.setAttribute(
        "aria-expanded",
        String(!telaMobile.matches)
    );

});

document.addEventListener("click", evento => {

    if (
        telaMobile.matches &&
        !sidebar.contains(evento.target) &&
        !botaoMenu.contains(evento.target)
    ) {

        sidebar.classList.remove("aberta");
        botaoMenu.setAttribute("aria-expanded", "false");

    }

});

document.addEventListener("keydown", evento => {

    if (evento.key === "Escape" && sidebar.classList.contains("aberta")) {

        sidebar.classList.remove("aberta");
        botaoMenu.setAttribute("aria-expanded", "false");
        botaoMenu.focus();

    }

});

const janela = document.createElement("dialog");

janela.className = "janela-sistema";

janela.setAttribute("aria-labelledby", "tituloJanela");

janela.innerHTML = `
    <div class="janela-cabecalho">
        <h2 id="tituloJanela"></h2>

        <button type="button" id="fecharJanela" aria-label="Fechar">
            <i class="bi bi-x-lg"></i>
        </button>
    </div>

    <div class="janela-conteudo"></div>
`;

document.body.appendChild(janela);

const janelaConteudo = janela.querySelector(".janela-conteudo");

document.getElementById("fecharJanela").addEventListener("click", () => {
    janela.close();
});

function abrirJanela(titulo) {

    if (janela.open) {
        janela.close();
    }

    document.getElementById("tituloJanela").textContent = titulo;

    janelaConteudo.replaceChildren();

    janela.showModal();

}

function selecionarPeriodoPersonalizado() {

    filtroPeriodo.value = periodoAtual;

    abrirJanela("Selecionar período");

    janelaConteudo.innerHTML = `
        <form id="formPeriodo">
            <label for="dataInicio">Data inicial</label>
            <input type="date" id="dataInicio" required>

            <label for="dataFim">Data final</label>
            <input type="date" id="dataFim" required>

            <button class="botao-primario" type="submit">
                Aplicar período
            </button>
        </form>
    `;

    const dataInicio = document.getElementById("dataInicio");
    const dataFim = document.getElementById("dataFim");

    const dataMinima = historicoVendas[0].data;
    const dataMaxima = formatarData(hoje);

    dataInicio.min = dataMinima;
    dataInicio.max = dataMaxima;

    dataFim.min = dataMinima;
    dataFim.max = dataMaxima;

    dataInicio.value = intervaloAtual.inicio;
    dataFim.value = intervaloAtual.fim;

    document.getElementById("formPeriodo").addEventListener("submit", evento => {

        evento.preventDefault();

        if (dataInicio.value > dataFim.value) {

            mostrarAviso("A data inicial não pode ser maior que a final.");

            return;

        }

        aplicarPeriodo(
            "personalizado",
            dataInicio.value,
            dataFim.value
        );

        janela.close();

    });

}

filtroPeriodo.addEventListener("change", () => {

    if (filtroPeriodo.value === "personalizado") {

        selecionarPeriodoPersonalizado();

    } else {

        aplicarPeriodo(filtroPeriodo.value);

    }

});

function salvarPreferencias(indicadores) {

    try {

        localStorage.setItem(
            "gestao360-indicadores",
            JSON.stringify(indicadores)
        );

    } catch {

        mostrarAviso("Não foi possível salvar as preferências.");

    }

}

function carregarPreferencias() {

    try {

        const preferencias = JSON.parse(
            localStorage.getItem("gestao360-indicadores")
        );

        const indicadoresValidos = cards.map(card =>
            card.dataset.indicador
        );

        if (Array.isArray(preferencias)) {

            const selecionados = preferencias.filter(indicador =>
                indicadoresValidos.includes(indicador)
            );

            if (selecionados.length > 0) {

                cards.forEach(card => {

                    card.hidden = !selecionados.includes(
                        card.dataset.indicador
                    );

                });

            }

        }

    } catch {

        console.warn("Não foi possível carregar as preferências.");

    }

}

document.getElementById("personalizarPainel").addEventListener("click", () => {

    abrirJanela("Personalizar painel");

    const descricao = document.createElement("p");

    descricao.textContent = "Selecione os indicadores que deseja visualizar.";

    janelaConteudo.appendChild(descricao);

    const formulario = document.createElement("form");

    cards.forEach(card => {

        const label = document.createElement("label");
        label.className = "opcao-indicador";

        const checkbox = document.createElement("input");

        checkbox.type = "checkbox";
        checkbox.value = card.dataset.indicador;
        checkbox.checked = !card.hidden;

        label.append(
            checkbox,
            card.querySelector("h2").textContent
        );

        formulario.appendChild(label);

    });

    const botaoSalvar = document.createElement("button");

    botaoSalvar.type = "submit";
    botaoSalvar.className = "botao-primario";
    botaoSalvar.textContent = "Salvar preferências";

    formulario.appendChild(botaoSalvar);
    janelaConteudo.appendChild(formulario);

    formulario.addEventListener("submit", evento => {

        evento.preventDefault();

        const selecionados = [...formulario.querySelectorAll("input:checked")]
            .map(input => input.value);

        if (selecionados.length === 0) {

            mostrarAviso("Selecione pelo menos um indicador.");

            return;

        }

        cards.forEach(card => {

            card.hidden = !selecionados.includes(card.dataset.indicador);

        });

        salvarPreferencias(selecionados);

        janela.close();

    });

});

function baixarArquivo(conteudo, nome, tipo) {

    const arquivo = new Blob([conteudo], { type: tipo });

    const url = URL.createObjectURL(arquivo);

    const link = document.createElement("a");

    link.href = url;
    link.download = nome;

    document.body.appendChild(link);

    link.click();
    link.remove();

    setTimeout(() => URL.revokeObjectURL(url), 1000);

}

function obterLinhasExportacao(exportarTodos) {

    return cards
        .filter(card => exportarTodos || !card.hidden)
        .map(card => {

            const indicador = card.dataset.indicador;

            return {
                nome: card.querySelector("h2").textContent,
                valor: dadosNumericos[indicador],
                formatado: dadosAtuais[indicador],
                percentual: ["margem", "markup"].includes(indicador)
            };

        });

}

function obterEmpresaAtual() {

    return document.querySelector(".empresa-atual span").textContent.trim();

}

function formatarDataBR(data) {

    return data.split("-").reverse().join("/");

}

function exportarCSV(linhas) {

    const dados = [
        ["Gestão360", "Dados demonstrativos"],
        ["Empresa", obterEmpresaAtual()],
        ["Data inicial", formatarDataBR(intervaloAtual.inicio)],
        ["Data final", formatarDataBR(intervaloAtual.fim)],
        ["Indicador", "Valor", "Unidade"]
    ];

    linhas.forEach(linha => {

        let valor = "";

        if (linha.valor !== null) {

            valor = linha.percentual
                ? (linha.valor * 100).toFixed(1).replace(".", ",") + "%"
                : linha.valor.toFixed(2).replace(".", ",");

        }

        dados.push([
            linha.nome,
            valor,
            linha.percentual ? "%" : "BRL"
        ]);

    });

    const csv = "\uFEFF" + dados.map(linha =>
        linha.map(valor =>
            `"${String(valor).replace(/"/g, '""')}"`
        ).join(";")
    ).join("\r\n");

    baixarArquivo(
        csv,
        `Gestao360-${formatarData(hoje)}.csv`,
        "text/csv;charset=utf-8;"
    );

}

async function exportarExcel(linhas) {

    if (!window.ExcelJS) {
        throw new Error("Biblioteca do Excel indisponível.");
    }

    const workbook = new window.ExcelJS.Workbook();
    const planilha = workbook.addWorksheet("Dashboard");

    planilha.columns = [
        { width: 44 },
        { width: 29 }
    ];

    planilha.mergeCells("A1:B1");

    planilha.getCell("A1").value = "Gestão360 - Dashboard gerencial";

    planilha.getCell("A1").font = {
        bold: true,
        size: 16,
        color: { argb: "FFFFFFFF" }
    };

    planilha.getCell("A1").fill = {
        type: "pattern",
        pattern: "solid",
        fgColor: { argb: "FF0D2235" }
    };

    planilha.getCell("A1").alignment = { vertical: "middle" };

    planilha.getRow(1).height = 30;

    planilha.addRow(["Empresa", obterEmpresaAtual()]);
    planilha.addRow(["Data inicial", new Date(intervaloAtual.inicio + "T00:00:00Z")]);
    planilha.addRow(["Data final", new Date(intervaloAtual.fim + "T00:00:00Z")]);

    planilha.getCell("B3").numFmt = "dd/mm/yyyy";
    planilha.getCell("B4").numFmt = "dd/mm/yyyy";

    planilha.addRow(["Dados", "Demonstrativos"]);

    const cabecalho = planilha.addRow([
        "Indicador",
        "Valor"
    ]);

    cabecalho.eachCell(celula => {

        celula.font = {
            bold: true,
            color: { argb: "FFFFFFFF" }
        };

        celula.fill = {
            type: "pattern",
            pattern: "solid",
            fgColor: { argb: "FF008C53" }
        };

    });

    linhas.forEach((linha, indice) => {

        const registro = planilha.addRow([
            linha.nome,
            linha.valor
        ]);

        registro.getCell(2).numFmt = linha.percentual
            ? "0.0%"
            : '"R$" #,##0.00';

        registro.height = 22;

        if (indice % 2 === 0) {

            registro.eachCell(celula => {

                celula.fill = {
                    type: "pattern",
                    pattern: "solid",
                    fgColor: { argb: "FFF1F4F9" }
                };

            });

        }

    });

    const buffer = await workbook.xlsx.writeBuffer();

    baixarArquivo(
        buffer,
        `Gestao360-${formatarData(hoje)}.xlsx`,
        "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );

}

function exportarPDF(linhas) {

    if (!window.jspdf) {
        throw new Error("Biblioteca de PDF indisponível.");
    }

    const { jsPDF } = window.jspdf;

    const pdf = new jsPDF();

    pdf.setFillColor(13, 34, 53);
    pdf.rect(0, 0, 210, 32, "F");

    pdf.setTextColor(255, 255, 255);

    pdf.setFont("helvetica", "bold");
    pdf.setFontSize(23);
    pdf.text("Gestão360", 15, 15);

    pdf.setFont("helvetica", "normal");
    pdf.setFontSize(11);
    pdf.text("Sistema de Gestão e Inteligência Comercial", 15, 24);

    pdf.setTextColor(23, 33, 45);
    pdf.setFontSize(17);
    pdf.setFont("helvetica", "bold");

    pdf.text("Relatório gerencial", 15, 46);

    pdf.setFontSize(11);
    pdf.setFont("helvetica", "normal");

    const inicio = formatarDataBR(intervaloAtual.inicio);
    const fim = formatarDataBR(intervaloAtual.fim);

    pdf.text("Empresa: " + obterEmpresaAtual(), 15, 57);
    pdf.text(`Período: ${inicio} até ${fim}`, 15, 64);
    pdf.text("Dados demonstrativos", 15, 71);

    pdf.setFillColor(0, 140, 83);
    pdf.rect(15, 80, 180, 10, "F");

    pdf.setTextColor(255, 255, 255);
    pdf.setFont("helvetica", "bold");

    pdf.text("Indicador", 20, 86);
    pdf.text("Valor", 190, 86, { align: "right" });

    let posicaoY = 90;

    linhas.forEach((linha, indice) => {

        if (indice % 2 === 0) {

            pdf.setFillColor(241, 244, 249);
            pdf.rect(15, posicaoY, 180, 11, "F");

        }

        pdf.setTextColor(23, 33, 45);
        pdf.setFont("helvetica", "normal");

        pdf.text(linha.nome, 20, posicaoY + 7);

        pdf.text(
            linha.formatado.replace(/\u00A0/g, " ").replace("—", "-"),
            190,
            posicaoY + 7,
            { align: "right" }
        );

        posicaoY += 11;

    });

    pdf.setTextColor(100, 116, 139);
    pdf.setFontSize(9);

    pdf.text("Relatório emitido pelo Gestão360", 15, 280);

    pdf.save(`Gestao360-${formatarData(hoje)}.pdf`);

}

document.getElementById("exportarDashboard").addEventListener("click", () => {

    abrirJanela("Exportar dashboard");

    janelaConteudo.innerHTML = `
        <p>Selecione os dados e o formato da exportação.</p>

        <label for="escopoExportacao">Indicadores</label>

        <select id="escopoExportacao">
            <option value="visiveis">Indicadores exibidos no painel</option>
            <option value="todos">Todos os indicadores</option>
        </select>

        <div class="opcoes-exportacao">

            <button type="button" class="opcao-exportacao" data-formato="excel">
                <i class="bi bi-file-earmark-excel"></i>

                <div>
                    <strong>Excel (.xlsx)</strong>
                    <small>Planilha formatada para análise</small>
                </div>
            </button>

            <button type="button" class="opcao-exportacao" data-formato="pdf">
                <i class="bi bi-file-earmark-pdf"></i>

                <div>
                    <strong>PDF (.pdf)</strong>
                    <small>Relatório para impressão</small>
                </div>
            </button>

            <button type="button" class="opcao-exportacao" data-formato="csv">
                <i class="bi bi-filetype-csv"></i>

                <div>
                    <strong>CSV (.csv)</strong>
                    <small>Importação de dados</small>
                </div>
            </button>

        </div>
    `;

    const botoes = [
        ...janelaConteudo.querySelectorAll("[data-formato]")
    ];

    botoes.forEach(botao => {

        botao.addEventListener("click", async () => {

            const exportarTodos =
                document.getElementById("escopoExportacao").value === "todos";

            const linhas = obterLinhasExportacao(exportarTodos);

            botoes.forEach(item => item.disabled = true);

            try {

                const formato = botao.dataset.formato;

                if (formato === "excel") {

                    await exportarExcel(linhas);

                } else if (formato === "pdf") {

                    exportarPDF(linhas);

                } else {

                    exportarCSV(linhas);

                }

                janela.close();

                mostrarAviso("Arquivo gerado para download.");

            } catch (erro) {

                console.error(erro);

                mostrarAviso("Não foi possível exportar o arquivo. Verifique a conexão e tente novamente.");

            } finally {

                botoes.forEach(item => item.disabled = false);

            }

        });

    });

});

const aviso = document.createElement("div");

aviso.className = "aviso-sistema";
aviso.setAttribute("role", "status");
aviso.hidden = true;

document.body.appendChild(aviso);

let tempoAviso;

function mostrarAviso(mensagem) {

    const destino = janela.open ? janela : document.body;

    destino.appendChild(aviso);

    aviso.textContent = mensagem;
    aviso.hidden = false;

    clearTimeout(tempoAviso);

    tempoAviso = setTimeout(() => {

        aviso.hidden = true;

    }, 3500);

}

const chaveNotificacoes = "gestao360-notificacoes-lidas";

const notificacoes = [...document.querySelectorAll("#listaAlertas .alerta")]
    .map(alerta => {

        const titulo = alerta.querySelector("h3").textContent.trim();

        const id = alerta.dataset.modulo + ":" + normalizarTexto(titulo);

        alerta.dataset.notificacao = id;

        return {
            id,
            titulo
        };

    });

const notificacoesLidas = new Set();

function carregarNotificacoesLidas() {

    try {

        const dados = JSON.parse(localStorage.getItem(chaveNotificacoes));

        if (Array.isArray(dados)) {

            dados.forEach(id => {

                if (notificacoes.some(notificacao => notificacao.id === id)) {

                    notificacoesLidas.add(id);

                }

            });

        }

    } catch {

        console.warn("Não foi possível carregar as notificações lidas.");

    }

}

function salvarNotificacoesLidas() {

    try {

        localStorage.setItem(
            chaveNotificacoes,
            JSON.stringify([...notificacoesLidas])
        );

    } catch {

        mostrarAviso("Não foi possível salvar as notificações lidas.");

    }

}

function contarNotificacoesNaoLidas() {

    return notificacoes.filter(notificacao =>
        !notificacoesLidas.has(notificacao.id)
    ).length;

}

function atualizarContadorNotificacoes() {

    const quantidade = contarNotificacoesNaoLidas();

    const contador = document.querySelector(".contador-notificacoes");

    const botao = document.getElementById("botaoNotificacoes");

    contador.textContent = quantidade;
    contador.hidden = quantidade === 0;

    botao.setAttribute(
        "aria-label",
        quantidade === 0
            ? "Notificações: nenhuma não lida"
            : "Notificações: " + quantidade + " não lidas"
    );

}

function atualizarJanelaNotificacoes() {

    const resumo = janelaConteudo.querySelector("#resumoNotificacoes");

    if (!resumo) {
        return;
    }

    const quantidade = contarNotificacoesNaoLidas();

    resumo.textContent = quantidade === 0
        ? "Todas as notificações foram visualizadas."
        : quantidade + (quantidade === 1
            ? " notificação não lida"
            : " notificações não lidas");

    const marcarTodas = janelaConteudo.querySelector("#marcarTodasNotificacoes");

    marcarTodas.disabled = quantidade === 0;

    marcarTodas.textContent = quantidade === 0
        ? "Todas as notificações lidas"
        : "Marcar todas como lidas";

    janelaConteudo.querySelectorAll("[data-notificacao]").forEach(botao => {

        const notificacao = notificacoes.find(item =>
            item.id === botao.dataset.notificacao
        );

        if (!notificacao) {
            return;
        }

        const lida = notificacoesLidas.has(notificacao.id);

        const status = botao.querySelector(".status-notificacao");
        const icone = botao.querySelector(".estado-notificacao");

        status.textContent = lida ? " · Lida" : " · Não lida";

        icone.className = lida
            ? "bi bi-check-circle estado-notificacao"
            : "bi bi-circle-fill estado-notificacao";

        icone.style.color = lida
            ? "var(--cor-texto-secundario)"
            : "var(--cor-primaria)";

        botao.setAttribute(
            "aria-label",
            notificacao.titulo + (lida ? ", lida" : ", não lida")
        );

    });

}

function marcarNotificacaoLida(id) {

    if (
        notificacoesLidas.has(id) ||
        !notificacoes.some(notificacao => notificacao.id === id)
    ) {
        return;
    }

    notificacoesLidas.add(id);

    salvarNotificacoesLidas();
    atualizarContadorNotificacoes();
    atualizarJanelaNotificacoes();

}

function marcarTodasNotificacoesLidas() {

    notificacoes.forEach(notificacao => {

        notificacoesLidas.add(notificacao.id);

    });

    salvarNotificacoesLidas();
    atualizarContadorNotificacoes();
    atualizarJanelaNotificacoes();

}

function abrirNotificacoes() {

    abrirJanela("Notificações importantes");

    const resumo = document.createElement("p");

    resumo.id = "resumoNotificacoes";
    resumo.setAttribute("role", "status");

    janelaConteudo.appendChild(resumo);

    const lista = document.getElementById("listaAlertas").cloneNode(true);

    lista.removeAttribute("id");

    lista.querySelectorAll("[data-notificacao]").forEach(botao => {

        botao.removeAttribute("data-modulo");
        botao.type = "button";

        const status = document.createElement("small");

        status.className = "status-notificacao";

        botao.querySelector("h3").appendChild(status);

        const icone = botao.querySelector(".bi-chevron-right");

        icone.className = "bi estado-notificacao";
        icone.setAttribute("aria-hidden", "true");

        botao.addEventListener("click", () => {

            marcarNotificacaoLida(botao.dataset.notificacao);

        });

    });

    janelaConteudo.appendChild(lista);

    const marcarTodas = document.createElement("button");

    marcarTodas.type = "button";
    marcarTodas.id = "marcarTodasNotificacoes";
    marcarTodas.className = "botao-secundario resultado-busca";
    marcarTodas.style.marginTop = "16px";

    marcarTodas.addEventListener("click", marcarTodasNotificacoesLidas);

    janelaConteudo.appendChild(marcarTodas);

    atualizarJanelaNotificacoes();

}

document.getElementById("botaoNotificacoes")
    .addEventListener("click", abrirNotificacoes);

document.getElementById("verNotificacoes")
    .addEventListener("click", abrirNotificacoes);

document.getElementById("configurarAlertas").addEventListener("click", () => {

    mostrarAviso("A configuração de alertas será desenvolvida nas próximas etapas.");

});

document.getElementById("botaoPerfil").addEventListener("click", () => {

    mostrarAviso("O perfil será disponibilizado junto ao módulo de usuários.");

});

const modulos = [...document.querySelectorAll(".menu-item[data-modulo]")];

document.addEventListener("click", evento => {

    const botao = evento.target.closest("[data-modulo], [data-acao]");

    if (!botao) {
        return;
    }

    if (botao.dataset.notificacao) {

        marcarNotificacaoLida(botao.dataset.notificacao);

    }

    const rotas = {
        produtos: "paginas/produtos.html"
    };

    const destino = rotas[botao.dataset.modulo];

    if (destino) {

        window.location.assign(destino);

        return;

    }

    const modulo = modulos.find(item =>
        item.dataset.modulo === botao.dataset.modulo
    );

    const nome = modulo
        ? modulo.textContent.trim()
        : botao.textContent.trim();

    if (janela.open) {
        janela.close();
    }

    mostrarAviso(`${nome}: funcionalidade em desenvolvimento.`);

    sidebar.classList.remove("aberta");

    if (telaMobile.matches) {

        botaoMenu.setAttribute("aria-expanded", "false");

    }

});

function normalizarTexto(texto) {

    return texto
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase()
        .trim();

}

document.getElementById("formBusca").addEventListener("submit", evento => {

    evento.preventDefault();

    const pesquisa = normalizarTexto(
        document.getElementById("buscaGlobal").value
    );

    if (!pesquisa) {
        return;
    }

    const resultados = modulos.filter(modulo =>
        normalizarTexto(modulo.textContent).includes(pesquisa)
    );

    abrirJanela("Resultados da pesquisa");

    if (resultados.length === 0) {

        janelaConteudo.textContent =
            "Nenhum módulo encontrado. A pesquisa de registros será integrada posteriormente.";

        return;

    }

    resultados.forEach(resultado => {

        const botao = document.createElement("button");

        botao.className = "botao-secundario resultado-busca";

        botao.dataset.modulo = resultado.dataset.modulo;

        botao.textContent = resultado.textContent.trim();

        janelaConteudo.appendChild(botao);

    });

});

document.querySelector(".cabecalho-dashboard p").textContent =
    "Resultados da sua empresa · Dados demonstrativos";

carregarPreferencias();
carregarNotificacoesLidas();
atualizarContadorNotificacoes();

aplicarPeriodo("hoje");