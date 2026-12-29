// Gestão360 — rascunhos locais de importação de NF-e.

import { lerXmlNFe } from "./xml-nfe.js";

import { listarEntradas } from "./entradas-dados.js";

// ========================================
// CONFIGURAÇÕES DO BANCO LOCAL
// ========================================

const BANCO = "gestao360-rascunhos-xml";

const VERSAO = 1;

const METADADOS = "rascunhos";

const ARQUIVOS = "arquivos";

const LIMITE_BYTES = 10 * 1024 * 1024;

// ========================================
// VALIDAÇÕES
// ========================================

function validarChave(chave) {

    if (!/^\d{44}$/.test(String(chave ?? ""))) {

        throw new Error(
            "Chave de NF-e inválida."
        );
    }

    return String(chave);
}

function chavesLancadas() {

    return new Set(

        listarEntradas()

            .map(e => e.chaveNFe)

            .filter(Boolean)
    );
}

function conferirNaoLancada(chave) {

    if (chavesLancadas().has(chave)) {

        throw new Error(
            "Esta NF-e já possui uma entrada confirmada."
        );
    }
}

// ========================================
// ABERTURA DO BANCO INDEXEDDB
// ========================================

function abrirBanco() {

    return new Promise((resolve, reject) => {

        if (!globalThis.indexedDB) {

            reject(new Error(

                "O navegador não permite armazenar rascunhos localmente."

            ));

            return;
        }

        let aberta = true;

        const pedido = indexedDB.open(
            BANCO,
            VERSAO
        );

        pedido.onupgradeneeded = () => {

            const banco = pedido.result;

            // Armazena os dados resumidos da nota fiscal.

            if (!banco.objectStoreNames.contains(METADADOS)) {

                banco.createObjectStore(
                    METADADOS,
                    {
                        keyPath: "chaveNFe"
                    }
                );
            }

            // Armazena separadamente o XML original.

            if (!banco.objectStoreNames.contains(ARQUIVOS)) {

                banco.createObjectStore(
                    ARQUIVOS,
                    {
                        keyPath: "chaveNFe"
                    }
                );
            }
        };

        pedido.onsuccess = () => {

            const banco = pedido.result;

            if (!aberta) {

                banco.close();

                return;
            }

            banco.onversionchange = () => {
                banco.close();
            };

            resolve(banco);
        };

        pedido.onerror = () => {

            aberta = false;

            reject(new Error(

                "Não foi possível abrir o armazenamento de rascunhos."

            ));
        };

        pedido.onblocked = () => {

            aberta = false;

            reject(new Error(

                "O armazenamento de rascunhos está bloqueado. Feche as outras abas do Gestão360 e tente novamente."

            ));
        }
    });
}

// ========================================
// EXECUÇÃO DAS TRANSAÇÕES
// ========================================

// A operação somente é considerada concluída
// após a confirmação da transação pelo IndexedDB.

async function transacao(
    colecoes,
    modo,
    executar
) {

    const banco = await abrirBanco();

    try {

        return await new Promise((resolve, reject) => {

            let tx;

            let resultado;

            let erroAplicacao;

            try {

                tx = banco.transaction(
                    colecoes,
                    modo
                );

            } catch (e) {

                reject(e);

                return;
            }

            tx.oncomplete = () => {

                resolve(resultado);
            };

            tx.onabort = () => {

                const erro = erroAplicacao || tx.error;

                reject(new Error(

                    erro?.name === "QuotaExceededError"

                        ? "Armazenamento local insuficiente para salvar o XML."

                        : erro?.message ||

                            "Não foi possível concluir a operação do rascunho."

                ));
            };

            function falhar(erro) {

                erroAplicacao = erro;

                try {

                    tx.abort();

                } catch {

                    reject(erro);
                }
            }

            function concluir(valor) {

                resultado = valor;
            }

            try {

                executar(
                    tx,
                    concluir,
                    falhar
                );

            } catch (e) {

                falhar(e);
            }
        });

    } finally {

        banco.close();
    }
}

// ========================================
// LISTAGEM DOS RASCUNHOS
// ========================================

export async function listarRascunhosXml() {

    const registros = await transacao(

        [METADADOS],

        "readonly",

        (tx, concluir) => {

            const pedido = tx
                .objectStore(METADADOS)
                .getAll();

            pedido.onsuccess = () => {

                concluir(pedido.result);
            };
        }
    );

    const lancadas = chavesLancadas();

    // Notas já lançadas não aparecem entre os rascunhos.

    return registros

        .filter(r =>

            !lancadas.has(r.chaveNFe)
        )

        .sort((a, b) =>

            b.atualizadoEm.localeCompare(
                a.atualizadoEm
            )
        );
}

// ========================================
// RETOMAR UM RASCUNHO EXISTENTE
// ========================================

export async function abrirRascunhoXml(chave) {

    chave = validarChave(chave);

    conferirNaoLancada(chave);

    const dados = await transacao(

        [METADADOS, ARQUIVOS],

        "readonly",

        (tx, concluir, falhar) => {

            const metadados = tx
                .objectStore(METADADOS)
                .get(chave);

            const arquivo = tx
                .objectStore(ARQUIVOS)
                .get(chave);

            let registro;

            let original;

            let lidos = 0;

            function verificar() {

                if (++lidos !== 2) return;

                if (

                    !registro ||

                    typeof original?.xml !== "string"

                ) {

                    falhar(new Error(

                        "Rascunho não encontrado ou arquivo XML indisponível."

                    ));

                    return;
                }

                concluir({

                    registro,

                    xml: original.xml

                });
            }

            metadados.onsuccess = () => {

                registro = metadados.result;

                verificar();
            };

            arquivo.onsuccess = () => {

                original = arquivo.result;

                verificar();
            };
        }
    );

    // Reprocessa o XML para garantir que todas as
    // validações do importador continuem sendo aplicadas.

    const nota = lerXmlNFe(dados.xml);

    if (nota.chaveNFe !== chave) {

        throw new Error(

            "A chave do rascunho não corresponde ao XML armazenado."
        );
    }

    conferirNaoLancada(chave);

    return {

        rascunho: dados.registro,

        nota

    };
}

// ========================================
// SALVAR UM NOVO RASCUNHO
// ========================================

export async function salvarRascunhoXml(arquivo) {

    if (

        !arquivo ||

        !arquivo.size ||

        arquivo.size > LIMITE_BYTES ||

        typeof arquivo.text !== "function"

    ) {

        throw new Error(

            "Selecione um arquivo XML de até 10 MB."
        );
    }

    // Mantém uma cópia do conteúdo original.

    const xml = await arquivo.text();

    const nota = lerXmlNFe(xml);

    const chave = validarChave(
        nota.chaveNFe
    );

    conferirNaoLancada(chave);

    const agora = new Date().toISOString();

    // INFORMAÇÕES DO RASCUNHO

    const registro = {

        chaveNFe: chave,

        nomeArquivo: String(
            arquivo.name || "nota.xml"
        ),

        fornecedorNome: nota.fornecedor.nome,

        numeroDocumento: nota.numeroDocumento,

        serieDocumento: nota.serieDocumento,

        dataEmissao: nota.dataEmissao,

        totalDocumentoCentavos: nota.totalDocumentoCentavos,

        totalItens: nota.itens.length,

        bloqueado: !nota.podeImportar,

        criadoEm: agora,

        atualizadoEm: agora

    };

    // SALVAMENTO DO XML E DOS METADADOS

    const existente = await transacao(

        [METADADOS, ARQUIVOS],

        "readwrite",

        (tx, concluir, falhar) => {

            const metadados =
                tx.objectStore(METADADOS);

            const arquivos =
                tx.objectStore(ARQUIVOS);

            const consulta =
                metadados.get(chave);

            consulta.onsuccess = () => {

                try {

                    // Impede a criação de dois rascunhos
                    // para a mesma chave de NF-e.

                    if (consulta.result) {

                        concluir(true);

                        return;
                    }

                    metadados.add(registro);

                    arquivos.add({

                        chaveNFe: chave,

                        xml

                    });

                    concluir(false);

                } catch (e) {

                    falhar(e);
                }
            };
        }
    );

    // Quando a nota já estiver em rascunho,
    // abre a versão anteriormente armazenada.

    if (existente) {

        const original = await abrirRascunhoXml(
            chave
        );

        return {

            ...original,

            existente: true

        };
    }

    conferirNaoLancada(chave);

    return {

        rascunho: registro,

        nota,

        existente: false

    };
}

// ========================================
// ATUALIZAR A DATA DO RASCUNHO
// ========================================

export async function atualizarRascunhoXml(chave) {

    chave = validarChave(chave);

    return transacao(

        [METADADOS],

        "readwrite",

        (tx, concluir, falhar) => {

            const metadados =
                tx.objectStore(METADADOS);

            const consulta =
                metadados.get(chave);

            consulta.onsuccess = () => {

                try {

                    const registro = consulta.result;

                    if (!registro) {

                        concluir(false);

                        return;
                    }

                    registro.atualizadoEm =
                        new Date().toISOString();

                    metadados.put(registro);

                    concluir(true);

                } catch (e) {

                    falhar(e);
                }
            };
        }
    );
}

// ========================================
// EXCLUSÃO DO RASCUNHO
// ========================================

// Essa função será utilizada ao descartar
// uma importação ou após confirmar a entrada.
//
// Não exclui produtos, fornecedores,
// movimentações ou entradas já confirmadas.

export async function excluirRascunhoXml(chave) {

    chave = validarChave(chave);

    return transacao(

        [METADADOS, ARQUIVOS],

        "readwrite",

        (tx, concluir) => {

            tx.objectStore(METADADOS)
                .delete(chave);

            tx.objectStore(ARQUIVOS)
                .delete(chave);

            concluir(true);
        }
    );
}