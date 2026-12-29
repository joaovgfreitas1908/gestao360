// Gestão360 — Leitura de XML de NF-e

const NS = "http://www.portalfiscal.inf.br/nfe";

const LIMITE_BYTES = 10 * 1024 * 1024;

const FORMAS_XML = {
    "01": "dinheiro",
    "03": "cartao",
    "04": "cartao",
    "15": "boleto",
    "17": "pix",
    "20": "pix"
};


// ========================================
// FUNÇÕES AUXILIARES
// ========================================

function filhos(no, nome) {
    return Array.from(no?.children || []).filter(e =>
        e.namespaceURI === NS &&
        e.localName === nome
    );
}

function filho(no, nome) {
    return filhos(no, nome)[0] || null;
}

function caminho(no, ...nomes) {
    return nomes.reduce(
        (atual, nome) => filho(atual, nome),
        no
    );
}

function texto(no, nome) {
    return (filho(no, nome)?.textContent || "").trim();
}

function dinheiro(no, nome, obrigatorio = false) {

    const valor = texto(no, nome);

    if (!valor && !obrigatorio) {
        return 0;
    }

    if (!/^\d+(?:\.\d{1,2})?$/.test(valor)) {
        throw new Error(
            "Valor monetário inválido no XML: " + nome
        );
    }

    const [inteiro, decimal = ""] = valor.split(".");

    const numero =
        BigInt(inteiro) * 100n +
        BigInt(decimal.padEnd(2, "0"));

    if (numero > BigInt(Number.MAX_SAFE_INTEGER)) {
        throw new Error(
            "Valor monetário fora do limite suportado."
        );
    }

    return Number(numero);
}

function dinheiroOpcional(no, nome) {

    return texto(no, nome)
        ? dinheiro(no, nome)
        : null;

}

function decimal(no, nome, precisao) {

    const valor = texto(no, nome);

    const regra = new RegExp(
        "^\\d+(?:\\.\\d{1," + precisao + "})?$"
    );

    if (
        !regra.test(valor) ||
        !Number.isFinite(Number(valor))
    ) {

        throw new Error(
            "Campo decimal inválido: " + nome
        );

    }

    return valor;
}

function decimalOpcional(no, nome, precisao) {

    return texto(no, nome)

        ? decimal(no, nome, precisao)

        : null;

}

function somar(valores) {

    const total = valores.reduce(
        (soma, valor) => soma + valor,
        0
    );

    if (!Number.isSafeInteger(total)) {

        throw new Error(
            "Total fora do limite suportado."
        );

    }

    return total;
}

function dataISO(valor, rotulo) {

    const data = valor.slice(0, 10);

    if (!/^\d{4}-\d{2}-\d{2}$/.test(data)) {

        throw new Error(
            "Data inválida: " + rotulo
        );

    }

    const dataConvertida = new Date(
        data + "T00:00:00Z"
    );

    if (
        !Number.isFinite(dataConvertida.getTime()) ||

        dataConvertida.toISOString().slice(0, 10) !== data
    ) {

        throw new Error(
            "Data inválida: " + rotulo
        );

    }

    return data;
}

function documentoPessoa(no) {

    return texto(no, "CNPJ") ||
        texto(no, "CPF");

}

function codigoBarras(valor) {

    return /^(?:\d{8}|\d{12,14})$/.test(valor)

        ? valor

        : "";

}


// ========================================
// ENDEREÇO DO FORNECEDOR
// ========================================

function lerEnderecoEmitente(emit) {

    const endereco = filho(
        emit,
        "enderEmit"
    );

    return {

        logradouro:
            texto(endereco, "xLgr"),

        numero:
            texto(endereco, "nro"),

        complemento:
            texto(endereco, "xCpl"),

        bairro:
            texto(endereco, "xBairro"),

        cidade:
            texto(endereco, "xMun"),

        uf:
            texto(endereco, "UF"),

        cep:
            texto(endereco, "CEP"),

        pais:
            texto(endereco, "xPais")

    };

}


// ========================================
// SUGESTÃO DE CONVERSÃO PELO XML
// ========================================

function lerConversaoTributavel(
    prod,
    quantidade
) {

    const unidadeTributavelXml = texto(
        prod,
        "uTrib"
    ).toUpperCase();

    const quantidadeTributavelTexto =
        decimalOpcional(prod, "qTrib", 4);

    const precoUnitarioTributavelTexto =
        decimalOpcional(prod, "vUnTrib", 10);

    const quantidadeTributavel =
        quantidadeTributavelTexto === null

            ? null

            : Number(quantidadeTributavelTexto);

    const fator =

        quantidade > 0 &&

        quantidadeTributavel > 0

            ? quantidadeTributavel / quantidade

            : null;

    // A unidade tributável nem sempre corresponde
    // à unidade utilizada pelo comércio.
    // Portanto, este fator é apenas uma sugestão.

    const fatorConversaoSugerido =

        unidadeTributavelXml &&

        Number.isFinite(fator) &&

        fator > 0

            ? fator

            : null;

    return {

        unidadeTributavelXml,

        quantidadeTributavelTexto,

        quantidadeTributavel,

        precoUnitarioTributavelTexto,

        fatorConversaoSugerido

    };

}


// ========================================
// LEITURA DOS PRODUTOS
// ========================================

function lerItem(det, bloqueios, avisos) {

    const prod = filho(det, "prod");

    const imposto = filho(det, "imposto");

    const icms = Array.from(
        filho(imposto, "ICMS")?.children || []
    ).find(e => e.namespaceURI === NS) || null;

    const pis = Array.from(
        filho(imposto, "PIS")?.children || []
    ).find(e => e.namespaceURI === NS);

    const cofins = Array.from(
        filho(imposto, "COFINS")?.children || []
    ).find(e => e.namespaceURI === NS);

    const ipi = caminho(
        imposto,
        "IPI",
        "IPITrib"
    );

    const ibsCbs = caminho(
        imposto,
        "IBSCBS",
        "gIBSCBS"
    );

    const pisSt = filho(imposto, "PISST");

    const cofinsSt = filho(imposto, "COFINSST");

    const nItem = det.getAttribute("nItem");

    const codigoFornecedor = texto(prod, "cProd");

    const descricao = texto(prod, "xProd");

    const unidadeXml = texto(
        prod,
        "uCom"
    ).toUpperCase();

    const quantidadeTexto = decimal(
        prod,
        "qCom",
        4
    );

    const precoUnitarioTexto = decimal(
        prod,
        "vUnCom",
        10
    );

    if (
        !codigoFornecedor ||
        !descricao ||
        !unidadeXml
    ) {

        throw new Error(
            "Item " + nItem + " incompleto."
        );

    }

    const quantidade = Number(quantidadeTexto);

    const conversaoTributavel = lerConversaoTributavel(
        prod,
        quantidade
    );

    const precoCentavos = Math.round(
        Number(precoUnitarioTexto) * 100
    );

    const valorProdutosCentavos = dinheiro(
        prod,
        "vProd",
        true
    );


    // ========================================
    // INFORMAÇÕES TRIBUTÁRIAS
    // ========================================

    const tributos = {

        icmsCentavos:
            dinheiro(icms, "vICMS"),

        fcpCentavos:
            dinheiro(icms, "vFCP"),

        pisCentavos:
            dinheiro(pis, "vPIS"),

        cofinsCentavos:
            dinheiro(cofins, "vCOFINS"),

        icmsStCentavos:
            dinheiro(icms, "vICMSST"),

        icmsStRetidoCentavos:
            dinheiro(icms, "vICMSSTRet"),

        fcpStCentavos:
            dinheiro(icms, "vFCPST"),

        fcpStRetidoCentavos:
            dinheiro(icms, "vFCPSTRet"),

        icmsMonoRetenCentavos:
            dinheiro(icms, "vICMSMonoReten"),

        ipiCentavos:
            dinheiro(ipi, "vIPI"),

        iiCentavos:
            dinheiro(filho(imposto, "II"), "vII"),

        ipiDevolvidoCentavos:
            dinheiro(
                caminho(det, "impostoDevol", "IPI"),
                "vIPIDevol"
            ),

        icmsDesoneradoCentavos:
            dinheiro(icms, "vICMSDeson"),

        indDeduzDeson:
            texto(icms, "indDeduzDeson"),

        pisStAdicionalCentavos:
            texto(pisSt, "indSomaPISST") === "1"
                ? dinheiro(pisSt, "vPIS")
                : 0,

        cofinsStAdicionalCentavos:
            texto(cofinsSt, "indSomaCOFINSST") === "1"
                ? dinheiro(cofinsSt, "vCOFINS")
                : 0,

        ibsCentavos:
            dinheiro(ibsCbs, "vIBS"),

        cbsCentavos:
            dinheiro(
                filho(ibsCbs, "gCBS"),
                "vCBS"
            ),

        isCentavos:
            dinheiro(filho(imposto, "IS"), "vIS")

    };


    // ========================================
    // IMPOSTOS ADICIONAIS
    // ========================================

    const impostoAdicionalCentavos = somar([

        tributos.icmsStCentavos,

        tributos.fcpStCentavos,

        tributos.icmsMonoRetenCentavos,

        tributos.ipiCentavos,

        tributos.iiCentavos,

        tributos.ipiDevolvidoCentavos,

        tributos.pisStAdicionalCentavos,

        tributos.cofinsStAdicionalCentavos

    ]);

    const icmsDesonDeduzidoCentavos =
        tributos.indDeduzDeson === "1"

            ? tributos.icmsDesoneradoCentavos

            : 0;


    // ========================================
    // COMPOSIÇÃO DO CUSTO
    // ========================================

    const ajustesItem = {

        descontoCentavos:
            dinheiro(prod, "vDesc"),

        freteCentavos:
            dinheiro(prod, "vFrete"),

        seguroCentavos:
            dinheiro(prod, "vSeg"),

        outrasDespesasCentavos:
            dinheiro(prod, "vOutro"),

        impostoAdicionalCentavos,

        despesaExternaCentavos: 0,

        creditoRecuperavelCentavos: 0

    };

    const compoeTotal =
        texto(prod, "indTot") === "1";


    // ========================================
    // VALIDAÇÕES DO ITEM
    // ========================================

    if (!compoeTotal) {

        bloqueios.push(
            "Item " + nItem +
            " não compõe o total da NF-e. " +
            "Confira o tratamento fiscal."
        );

    }

    if (
        quantidade <= 0 ||
        valorProdutosCentavos <= 0 ||
        precoCentavos <= 0
    ) {

        bloqueios.push(
            "Item " + nItem +
            " possui quantidade ou preço zero. " +
            "Requer tratamento específico."
        );

    }

    if (icmsDesonDeduzidoCentavos) {

        bloqueios.push(
            "Item " + nItem +
            " possui ICMS desonerado deduzido. " +
            "Requer tratamento específico."
        );

    }

    if (filho(imposto, "ISSQN")) {

        bloqueios.push(
            "Item " + nItem +
            " representa um serviço e não deve " +
            "entrar automaticamente no estoque."
        );

    }

    if (

        !Number.isSafeInteger(precoCentavos) ||

        Math.abs(
            quantidade * 1000 -
            Math.round(quantidade * 1000)
        ) > 0.000001 ||

        Math.round(
            quantidade * precoCentavos
        ) !== valorProdutosCentavos

    ) {

        bloqueios.push(
            "Item " + nItem +
            " exige maior precisão de preço ou quantidade."
        );

    }

    if (

        Math.abs(
            Number(precoUnitarioTexto) * 100 -
            precoCentavos
        ) > 0.000001

    ) {

        avisos.push(
            "Item " + nItem +
            " possui preço com mais de duas casas decimais. " +
            "O valor original foi preservado."
        );

    }

    const totalCalculadoCentavos = somar([

        valorProdutosCentavos,

        -ajustesItem.descontoCentavos,

        ajustesItem.freteCentavos,

        ajustesItem.seguroCentavos,

        ajustesItem.outrasDespesasCentavos,

        impostoAdicionalCentavos,

        -icmsDesonDeduzidoCentavos

    ]);

    if (totalCalculadoCentavos < 0) {

        bloqueios.push(
            "Item " + nItem +
            " apresenta valor final negativo."
        );

    }


    // ========================================
    // RETORNAR INFORMAÇÕES DO PRODUTO
    // ========================================

    return {

        nItem,

        codigoFornecedor,

        descricao,

        ean: codigoBarras(
            texto(prod, "cEAN")
        ),

        eanTributavel: codigoBarras(
            texto(prod, "cEANTrib")
        ),

        ncm: texto(prod, "NCM"),

        cfop: texto(prod, "CFOP"),

        unidadeXml,

        ...conversaoTributavel,

        quantidade,

        quantidadeTexto,

        precoCentavos,

        precoUnitarioTexto,

        valorProdutosCentavos,

        ajustesItem,

        tributos,

        icmsDesonDeduzidoCentavos,

        compoeTotal,

        totalCalculadoCentavos,

        totalRtcItemCentavos:
            dinheiroOpcional(det, "vItem")

    };

}


// ========================================
// EXTRAÇÃO DA NOTA FISCAL
// ========================================

export function extrairNFe(documento) {

    const raiz = documento.documentElement;

    if (

        !raiz ||

        raiz.namespaceURI !== NS ||

        !["nfeProc", "NFe"].includes(raiz.localName)

    ) {

        throw new Error(
            "O arquivo não contém uma NF-e reconhecida."
        );

    }

    const nfe = raiz.localName === "NFe"

        ? raiz

        : filho(raiz, "NFe");

    const info = filho(nfe, "infNFe");

    if (
        !info ||
        info.getAttribute("versao") !== "4.00"
    ) {

        throw new Error(
            "Versão da NF-e incompatível. Esperado XML 4.00."
        );

    }

    const ide = filho(info, "ide");

    if (texto(ide, "mod") !== "55") {

        throw new Error(
            "Apenas NF-e modelo 55 nesta etapa."
        );

    }

    const emit = filho(info, "emit");

    const dest = filho(info, "dest");

    const totais = caminho(
        info,
        "total",
        "ICMSTot"
    );

    const chaveNFe = (
        info.getAttribute("Id") || ""
    ).replace(/^NFe/, "");

    if (!/^\d{44}$/.test(chaveNFe)) {

        throw new Error(
            "Chave de acesso inválida."
        );

    }

    const avisos = [];

    const bloqueios = [];

    const protocolo = caminho(
        raiz,
        "protNFe",
        "infProt"
    );

    const statusAutorizacao = texto(
        protocolo,
        "cStat"
    );

    if (!protocolo) {

        bloqueios.push(
            "XML sem protocolo de autorização."
        );

    } else if (

        !["100", "150"].includes(statusAutorizacao) ||

        texto(protocolo, "chNFe") !== chaveNFe

    ) {

        bloqueios.push(
            "Protocolo ou chave de autorização incompatível."
        );

    }

    if (texto(ide, "tpAmb") !== "1") {

        bloqueios.push(
            "Documento de homologação ou teste."
        );

    }

    if (
        texto(ide, "finNFe") !== "1" ||
        texto(ide, "tpNF") !== "1"
    ) {

        bloqueios.push(
            "Operação diferente de uma NF-e normal de saída do fornecedor."
        );

    }


    // ========================================
    // PRODUTOS DA NOTA
    // ========================================

    const itens = filhos(info, "det").map(
        det => lerItem(
            det,
            bloqueios,
            avisos
        )
    );

    if (!itens.length) {

        throw new Error(
            "Nenhum item encontrado no XML."
        );

    }

    if (

        new Set(itens.map(i => i.nItem)).size !==

        itens.length

    ) {

        throw new Error(
            "Numeração de itens repetida."
        );

    }


    // ========================================
    // TOTAIS DA NOTA
    // ========================================

    const valorProdutosCentavos = dinheiro(
        totais,
        "vProd",
        true
    );

    const outrasDespesasCentavos = dinheiro(
        totais,
        "vOutro"
    );

    const totalDocumentoCentavos = dinheiro(
        totais,
        "vNF",
        true
    );

    const totalRtcCentavos = dinheiroOpcional(
        filho(info, "total"),
        "vNFTot"
    );

    const incluidos = itens.filter(
        item => item.compoeTotal
    );

    const totalCalculadoCentavos = somar(

        incluidos.map(
            item => item.totalCalculadoCentavos
        )

    );

    const somaProdutos = somar(

        incluidos.map(
            item => item.valorProdutosCentavos
        )

    );

    const somaDespesas = somar(

        incluidos.map(
            item => item.ajustesItem.outrasDespesasCentavos
        )

    );

    if (

        somaProdutos !== valorProdutosCentavos ||

        somaDespesas !== outrasDespesasCentavos ||

        totalCalculadoCentavos !== totalDocumentoCentavos

    ) {

        bloqueios.push(
            "Soma dos itens ou despesas diverge " +
            "dos totais declarados na nota."
        );

    }

    if (

        totalRtcCentavos !== null &&

        totalRtcCentavos !== totalDocumentoCentavos

    ) {

        avisos.push(
            "O XML possui total RTC diferente de vNF. " +
            "Ambos serão preservados para conferência fiscal. " +
            "Nenhum acréscimo será feito automaticamente."
        );

    }


    // ========================================
    // PARCELAS E VENCIMENTOS
    // ========================================

    const parcelas = filhos(

        filho(info, "cobr"),

        "dup"

    ).map((parcela, indice) => ({

        numero:

            texto(parcela, "nDup") ||

            String(indice + 1),

        vencimento:

            dataISO(
                texto(parcela, "dVenc"),
                "parcela"
            ),

        valorCentavos:

            dinheiro(
                parcela,
                "vDup",
                true
            )

    }));

    if (

        parcelas.length &&

        somar(
            parcelas.map(p => p.valorCentavos)
        ) !== totalDocumentoCentavos

    ) {

        avisos.push(
            "A soma das duplicatas difere do valor da nota. " +
            "Confira as condições financeiras."
        );

    }


    // ========================================
    // FORMAS DE PAGAMENTO
    // ========================================

    const pagamentos = filhos(

        filho(info, "pag"),

        "detPag"

    ).map(pagamento => ({

        codigoXml:
            texto(pagamento, "tPag"),

        formaPagamento:
            FORMAS_XML[
                texto(pagamento, "tPag")
            ] || "",

        valorCentavos:
            dinheiro(
                pagamento,
                "vPag",
                true
            ),

        indicadorPrazo:
            texto(pagamento, "indPag")

    }));


    // ========================================
    // IDENTIFICAÇÃO DO FORNECEDOR
    // ========================================

    const nomeFornecedor = texto(
        emit,
        "xNome"
    );

    if (
        !nomeFornecedor ||
        !documentoPessoa(emit)
    ) {

        throw new Error(
            "Identificação do emitente ausente."
        );

    }


    // ========================================
    // RETORNO DOS DADOS DA NOTA
    // ========================================

    return {

        chaveNFe,

        numeroDocumento:
            texto(ide, "nNF"),

        serieDocumento:
            texto(ide, "serie"),

        dataEmissao:
            dataISO(
                texto(ide, "dhEmi"),
                "emissão"
            ),

        fornecedor: {

            nome: nomeFornecedor,

            nomeFantasia:
                texto(emit, "xFant"),

            documento:
                documentoPessoa(emit),

            inscricaoEstadual:
                texto(emit, "IE"),

            telefone:
                texto(
                    filho(emit, "enderEmit"),
                    "fone"
                ),

            endereco:
                lerEnderecoEmitente(emit)

        },

        destinatario: {

            nome:
                texto(dest, "xNome"),

            documento:
                documentoPessoa(dest)

        },

        statusAutorizacao,

        valorProdutosCentavos,

        outrasDespesasCentavos,

        totalDocumentoCentavos,

        totalCalculadoCentavos,

        totalRtcCentavos,

        observacoes:
            texto(
                filho(info, "infAdic"),
                "infCpl"
            ),

        itens,

        parcelas,

        pagamentos,

        avisos,

        bloqueios,

        podeImportar:
            bloqueios.length === 0

    };

}


// ========================================
// LEITURA DO CONTEÚDO XML
// ========================================

export function lerXmlNFe(conteudo) {

    let xml = String(
        conteudo || ""
    ).trim();

    // Aceitar XML copiado de um bloco de código.

    if (xml.startsWith("```")) {

        const bloco = xml.match(
            /^```(?:xml)?\s*\r?\n([\s\S]*?)\r?\n```$/i
        );

        if (!bloco) {

            throw new Error(
                "Copie somente o XML ou selecione o arquivo original."
            );

        }

        xml = bloco[1].trim();

    }

    if (
        !xml ||
        xml.length > LIMITE_BYTES
    ) {

        throw new Error(
            "Arquivo vazio ou acima do limite de 10 MB."
        );

    }

    if (/<!DOCTYPE|<!ENTITY/i.test(xml)) {

        throw new Error(
            "XML com declaração externa não permitida."
        );

    }

    const parser = new DOMParser();

    const documento = parser.parseFromString(

        xml,

        "application/xml"

    );

    if (

        documento.getElementsByTagNameNS(
            "*",
            "parsererror"
        ).length

    ) {

        throw new Error(
            "XML malformado. Confira o arquivo original."
        );

    }

    return extrairNFe(documento);

}


// ========================================
// IMPORTAÇÃO DO ARQUIVO
// ========================================

export async function lerArquivoNFe(arquivo) {

    if (

        !arquivo ||

        arquivo.size === 0 ||

        arquivo.size > LIMITE_BYTES

    ) {

        throw new Error(
            "Selecione um XML de até 10 MB."
        );

    }

    const conteudo = await arquivo.text();

    return lerXmlNFe(conteudo);

}