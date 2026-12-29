// GESTÃO360 — CONDIÇÕES DE PAGAMENTO

export const FORMAS_PAGAMENTO = Object.freeze({

    boleto: "Boleto",

    pix: "Pix",

    dinheiro: "Dinheiro",

    cartao: "Cartão"

});

export const PRAZOS_PAGAMENTO = Object.freeze([

    0, 7, 10, 14, 15, 20, 21, 28,
    30, 35, 42, 45, 60, 90

]);

const limpar = v => String(v ?? "").trim();

// FORMATAÇÃO DOS PRAZOS

export function prazoPagamentoTexto(dias) {

    if (dias === null || dias === undefined) {
        return "";
    }

    return dias === 0

        ? "À vista"

        : dias + (dias === 1 ? " dia" : " dias");
}

// VALIDAÇÃO DOS DADOS

export function normalizarPagamento(dados = {}) {

    const formaPagamento = limpar(
        dados.formaPagamento
    );

    const bruto = dados.prazoPagamentoDias;

    const prazoPagamentoDias =

        bruto === "" ||
        bruto === null ||
        bruto === undefined

            ? null

            : bruto;

    if (
        !formaPagamento &&
        prazoPagamentoDias === null
    ) {

        return {

            formaPagamento: "",

            prazoPagamentoDias: null,

            condicaoPagamento: ""

        };
    }

    if (
        !Object.hasOwn(
            FORMAS_PAGAMENTO,
            formaPagamento
        )
    ) {

        throw new Error(
            "Selecione uma forma de pagamento válida."
        );
    }

    if (

        !Number.isInteger(prazoPagamentoDias) ||

        prazoPagamentoDias < 0 ||

        prazoPagamentoDias > 999

    ) {

        throw new Error(
            "Informe um prazo de pagamento válido, de 0 a 999 dias."
        );
    }

    return {

        formaPagamento,

        prazoPagamentoDias,

        condicaoPagamento:

            FORMAS_PAGAMENTO[formaPagamento] +

            " — " +

            prazoPagamentoTexto(prazoPagamentoDias)

    };
}

// COMPATIBILIDADE COM CADASTROS ANTIGOS

export function recuperarPagamento(dados = {}) {

    if (
        dados.formaPagamento ||
        dados.prazoPagamentoDias != null
    ) {

        try {

            return normalizarPagamento(dados);

        } catch {}
    }

    const legado = limpar(
        dados.condicaoPagamento
    );

    const normalizado = legado

        .normalize("NFD")

        .replace(/[\u0300-\u036f]/g, "")

        .toLowerCase()

        .replace(/[—–,:;()-]/g, " ")

        .replace(/\s+/g, " ")

        .trim();

    const forma = "(boleto|pix|dinheiro|cartao)";

    const prazo = "(a vista|\\d{1,3} dias?)";

    const direta = normalizado.match(

        new RegExp(
            "^" + forma + " " + prazo + "$"
        )
    );

    const inversa = normalizado.match(

        new RegExp(
            "^" + prazo + " " + forma + "$"
        )
    );

    if (direta || inversa) {

        const formaPagamento = direta

            ? direta[1]

            : inversa[2];

        const textoPrazo = direta

            ? direta[2]

            : inversa[1];

        return normalizarPagamento({

            formaPagamento,

            prazoPagamentoDias:

                textoPrazo === "a vista"

                    ? 0

                    : Number.parseInt(textoPrazo, 10)

        });
    }

    return {

        formaPagamento: "",

        prazoPagamentoDias: null,

        condicaoPagamento: legado

    };
}

// COMPONENTE REUTILIZÁVEL DE PAGAMENTO

export function criarCamposPagamento(
    campoOriginal,
    aoAlterar = () => {}
) {

    const grupo = campoOriginal.parentElement;

    const prefixo = campoOriginal.id;

    function elemento(
        tag,
        classe = "",
        texto = ""
    ) {

        const e = document.createElement(tag);

        e.className = classe;

        e.textContent = texto;

        return e;
    }

    function campo(rotulo, controle) {

        const bloco = elemento(
            "div",
            "campo-filtro"
        );

        const label = elemento(
            "label",
            "",
            rotulo
        );

        label.htmlFor = controle.id;

        bloco.append(label, controle);

        return bloco;
    }

    // FORMA DE PAGAMENTO

    const forma = elemento("select");

    forma.id = prefixo + "Forma";

    forma.append(
        new Option("Selecione", "")
    );

    Object.entries(
        FORMAS_PAGAMENTO
    ).forEach(([valor, rotulo]) => {

        forma.append(
            new Option(rotulo, valor)
        );
    });

    // PRAZO DE PAGAMENTO

    const prazo = elemento("select");

    prazo.id = prefixo + "Prazo";

    prazo.append(
        new Option("Selecione", "")
    );

    PRAZOS_PAGAMENTO.forEach(dias => {

        prazo.append(

            new Option(

                prazoPagamentoTexto(dias),

                String(dias)

            )
        );
    });

    prazo.append(

        new Option(
            "Outro prazo",
            "outro"
        )
    );

    // PRAZO PERSONALIZADO

    const personalizado = elemento("input");

    personalizado.id =
        prefixo + "PrazoPersonalizado";

    personalizado.type = "number";

    personalizado.min = "1";

    personalizado.max = "999";

    personalizado.step = "1";

    personalizado.placeholder =
        "Quantidade de dias";

    const campoPersonalizado = campo(

        "Prazo personalizado (dias)",

        personalizado

    );

    campoPersonalizado.hidden = true;

    campoPersonalizado.style.gridColumn =
        "1 / -1";

    personalizado.disabled = true;

    // ORGANIZAÇÃO VISUAL

    const grade = elemento(
        "div",
        "pagamento-grade"
    );

    grade.style.display = "grid";

    grade.style.gridTemplateColumns =
        "repeat(2, minmax(0, 1fr))";

    grade.style.gap = "14px";

    grade.append(

        campo(
            "Forma de pagamento",
            forma
        ),

        campo(
            "Prazo de pagamento",
            prazo
        ),

        campoPersonalizado

    );

    const aviso = elemento(
        "p",
        "pedido-ajuda"
    );

    aviso.hidden = true;

    aviso.setAttribute("role", "status");

    aviso.style.gridColumn = "1 / -1";

    grade.append(aviso);

    grupo.replaceChildren(grade);

    let leitura = false;

    let legado = "";

    // EXIBIÇÃO DO PRAZO PERSONALIZADO

    function atualizarPersonalizado() {

        const outro = prazo.value === "outro";

        campoPersonalizado.hidden = !outro;

        personalizado.disabled =
            leitura || !outro;

        personalizado.required =
            !leitura && outro;
    }

    // PREENCHIMENTO DOS CAMPOS

    function preencher(
        dados = {},
        somenteLeitura = false
    ) {

        const pagamento = recuperarPagamento(dados);

        leitura = somenteLeitura;

        forma.value = pagamento.formaPagamento;

        const dias = pagamento.prazoPagamentoDias;

        personalizado.value = "";

        if (dias === null) {

            prazo.value = "";

        } else if (PRAZOS_PAGAMENTO.includes(dias)) {

            prazo.value = String(dias);

        } else {

            prazo.value = "outro";

            personalizado.value = String(dias);
        }

        forma.disabled = leitura;

        prazo.disabled = leitura;

        atualizarPersonalizado();

        legado = !pagamento.formaPagamento

            ? pagamento.condicaoPagamento

            : "";

        aviso.hidden = !legado;

        aviso.textContent = legado

            ? "Condição anterior: " + legado +

                (
                    leitura

                        ? ""

                        : ". Confira a forma e o prazo antes de emitir."
                )

            : "";
    }

    // RECUPERAÇÃO DOS DADOS

    function dados() {

        const dias = prazo.value === ""

            ? null

            : prazo.value === "outro"

                ? personalizado.valueAsNumber

                : Number(prazo.value);

        if (
            !forma.value &&
            dias === null &&
            legado
        ) {

            return {

                formaPagamento: "",

                prazoPagamentoDias: null,

                condicaoPagamento: legado

            };
        }

        return normalizarPagamento({

            formaPagamento: forma.value,

            prazoPagamentoDias: dias

        });
    }

    // ALTERAÇÕES DOS CAMPOS

    function mudou() {

        legado = "";

        aviso.hidden = true;

        atualizarPersonalizado();

        aoAlterar();
    }

    forma.addEventListener(
        "change",
        mudou
    );

    prazo.addEventListener(
        "change",
        mudou
    );

    personalizado.addEventListener(
        "input",
        mudou
    );

    return {

        preencher,

        dados

    };
}