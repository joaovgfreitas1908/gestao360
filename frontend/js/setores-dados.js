// Gestão360 — estrutura compartilhada de setores e categorias.

import { listarProdutos } from "./produtos-dados.js";
import { listarFornecedores } from "./fornecedores-dados.js";

export const CHAVE_SETORES = "gestao360-setores-v1";

const copiar = valor => JSON.parse(JSON.stringify(valor));

function chave(valor) {
    return String(valor ?? "")
        .trim()
        .replace(/\s+/g, " ")
        .normalize("NFD")
        .replace(/[\u0300-\u036f]/g, "")
        .toLowerCase();
}

function limparNome(valor) {
    return String(valor ?? "").trim().replace(/\s+/g, " ");
}

function validarNome(valor) {
    const nome = limparNome(valor);

    if (!nome || nome.length > 60 || nome === "__novo__") {
        throw new Error(
            "Informe um nome válido, com até 60 caracteres."
        );
    }

    return nome;
}

function gerarId(prefixo) {
    const sufixo = globalThis.crypto?.randomUUID?.() ||
        Date.now().toString(36) + "-" +
        Math.random().toString(36).slice(2);

    return prefixo + "-" + sufixo;
}

function nomesDoItem(item) {
    return [
        item.nome,
        ...item.nomesAnteriores
    ].map(chave);
}

function porNome(itens, nome) {
    const procurado = chave(nome);

    if (!procurado) return undefined;

    return itens.find(item =>
        nomesDoItem(item).includes(procurado)
    );
}

function criarItem(nome, prefixo) {
    const item = {
        id: gerarId(prefixo),
        nome,
        nomesAnteriores: [],
        ativo: true
    };

    if (prefixo === "S") {
        return {
            ...item,
            responsavel: "",
            metaFaturamentoCentavos: null,
            metaMargemPercentual: null,
            categorias: []
        };
    }

    if (prefixo === "C") {
        return {
            ...item,
            subcategorias: []
        };
    }

    return item;
}

// VALIDACAO DAS METAS GERENCIAIS

function validarDinheiro(valor) {
    return valor === null ||
        (Number.isSafeInteger(valor) && valor >= 0);
}

function validarMargem(valor) {
    return valor === null || (
        Number.isFinite(valor) &&
        valor >= 0 &&
        valor <= 100 &&
        Math.abs(
            valor * 100 - Math.round(valor * 100)
        ) < 0.000001
    );
}

// VALIDACAO DA ESTRUTURA

function validarEstrutura(setores) {
    if (!Array.isArray(setores)) {
        throw new Error(
            "Não foi possível carregar os setores armazenados."
        );
    }

    const ids = new Set();

    function validarLista(itens, prefixo) {
        if (!Array.isArray(itens)) {
            throw new Error(
                "Estrutura de classificações inválida."
            );
        }

        const nomes = new Set();

        for (const item of itens) {
            if (
                !item ||
                typeof item.id !== "string" ||
                !item.id.startsWith(prefixo + "-") ||
                item.id.length <= 2 ||
                ids.has(item.id) ||
                typeof item.nome !== "string" ||
                !chave(item.nome) ||
                !Array.isArray(item.nomesAnteriores) ||
                item.nomesAnteriores.some(n =>
                    typeof n !== "string" || !chave(n)
                ) ||
                typeof item.ativo !== "boolean"
            ) {
                throw new Error(
                    "Foi encontrada uma classificação inválida."
                );
            }

            ids.add(item.id);

            for (const nome of new Set(nomesDoItem(item))) {
                if (nomes.has(nome)) {
                    throw new Error(
                        "Foram encontrados nomes de classificações duplicados."
                    );
                }

                nomes.add(nome);
            }

            if (prefixo === "S") {
                if (
                    typeof item.responsavel !== "string" ||
                    !validarDinheiro(item.metaFaturamentoCentavos) ||
                    !validarMargem(item.metaMargemPercentual)
                ) {
                    throw new Error(
                        "Dados gerenciais do setor inválidos."
                    );
                }

                validarLista(item.categorias, "C");
            }

            if (prefixo === "C") {
                validarLista(item.subcategorias, "SC");
            }
        }
    }

    validarLista(setores, "S");
}

// ARMAZENAMENTO

function carregarEstrutura() {
    const salvos = localStorage.getItem(CHAVE_SETORES);

    if (salvos === null) {
        return {
            setores: [],
            exclusoes: []
        };
    }

    const dados = JSON.parse(salvos);

    if (!dados || dados.versao !== 1) {
        throw new Error(
            "Versão da estrutura de setores não reconhecida."
        );
    }

    validarEstrutura(dados.setores);

    const exclusoes = dados.exclusoes ?? [];

    if (
        !Array.isArray(exclusoes) ||
        exclusoes.some(valor => {
            if (typeof valor !== "string") return true;

            try {
                const caminho = JSON.parse(valor);

                return !Array.isArray(caminho) ||
                    caminho.length < 1 ||
                    caminho.length > 3 ||
                    caminho.some(n =>
                        typeof n !== "string" || !chave(n)
                    );
            } catch {
                return true;
            }
        })
    ) {
        throw new Error(
            "Registro de exclusões de classificações inválido."
        );
    }

    return {
        setores: dados.setores,
        exclusoes
    };
}

function carregarSetores() {
    return carregarEstrutura().setores;
}

function gravarSetores(
    setores,
    exclusoes = carregarEstrutura().exclusoes
) {
    validarEstrutura(setores);

    localStorage.setItem(
        CHAVE_SETORES,
        JSON.stringify({
            versao: 1,
            setores,
            exclusoes: [...new Set(exclusoes)]
        })
    );
}

// REGISTRO DAS CLASSIFICACOES EXCLUIDAS

function caminhosExclusao(...grupos) {
    let caminhos = [[]];

    for (const grupo of grupos) {
        caminhos = caminhos.flatMap(caminho =>
            grupo.map(nome => [
                ...caminho,
                chave(nome)
            ])
        );
    }

    return caminhos.map(caminho =>
        JSON.stringify(caminho)
    );
}

// SINCRONIZACAO DE CLASSIFICACOES

export function sincronizarSetores(classificacoes = []) {
    if (!Array.isArray(classificacoes)) {
        throw new Error(
            "A lista de classificações é inválida."
        );
    }

    const { setores, exclusoes } = carregarEstrutura();

    const removidos = new Set(exclusoes);

    let alterado = false;

    function garantirItem(
        itens,
        nome,
        prefixo,
        ...superiores
    ) {
        const existente = porNome(itens, nome);

        if (existente) return existente;

        const caminhos = caminhosExclusao(
            ...superiores.map(nomesDoItem),
            [nome]
        );

        if (caminhos.some(c => removidos.has(c))) {
            return null;
        }

        const novo = criarItem(nome, prefixo);

        itens.push(novo);

        alterado = true;

        return novo;
    }

    for (const registro of classificacoes) {
        if (!registro || typeof registro !== "object") {
            throw new Error(
                "Classificação original inválida."
            );
        }

        const nomeSetor = limparNome(registro.setor);
        const nomeCategoria = limparNome(registro.categoria);
        const nomeSubcategoria = limparNome(registro.subcategoria);

        if (!nomeSetor) continue;

        if (nomeSubcategoria && !nomeCategoria) {
            throw new Error(
                "Existe uma subcategoria sem categoria."
            );
        }

        const setor = garantirItem(
            setores,
            nomeSetor,
            "S"
        );

        if (!setor || !nomeCategoria) continue;

        const categoria = garantirItem(
            setor.categorias,
            nomeCategoria,
            "C",
            setor
        );

        if (categoria && nomeSubcategoria) {
            garantirItem(
                categoria.subcategorias,
                nomeSubcategoria,
                "SC",
                setor,
                categoria
            );
        }
    }

    if (alterado) {
        gravarSetores(setores, exclusoes);
    }

    return copiar(setores);
}

// LISTAGEM E BUSCA

export function listarSetores(classificacoes = []) {
    return sincronizarSetores(classificacoes).sort(
        (a, b) => a.nome.localeCompare(b.nome, "pt-BR", {
            sensitivity: "base"
        })
    );
}

export function buscarSetor(id) {
    return carregarSetores().find(
        s => s.id === id
    ) || null;
}

// RESOLUCAO DOS NOMES ATUAIS E ANTERIORES

export function resolverClassificacao(
    classificacao,
    setores = carregarSetores()
) {
    const setor = porNome(
        setores,
        classificacao.setor
    );

    const categoria = setor && porNome(
        setor.categorias,
        classificacao.categoria
    );

    const subcategoria = categoria && porNome(
        categoria.subcategorias,
        classificacao.subcategoria
    );

    return {
        setor: setor?.nome ||
            classificacao.setor || "",

        categoria: categoria?.nome ||
            classificacao.categoria || "",

        subcategoria: subcategoria?.nome ||
            classificacao.subcategoria || ""
    };
}

export function resolverNomeSetor(
    nome,
    setores = carregarSetores()
) {
    return porNome(setores, nome)?.nome ||
        limparNome(nome);
}

// LISTAGEM ESTRUTURADA

export function listarClassificacoesEstruturadas(
    classificacoes = [],
    { incluirInativos = true } = {}
) {
    const setores = sincronizarSetores(classificacoes);
    const registros = [];

    for (const setor of setores) {
        const base = {
            setor: setor.nome,
            setorId: setor.id,
            setorAtivo: setor.ativo
        };

        registros.push({
            ...base,
            categoria: "",
            categoriaId: null,
            subcategoria: "",
            subcategoriaId: null,
            ativa: setor.ativo
        });

        for (const categoria of setor.categorias) {
            const dadosCategoria = {
                ...base,
                categoria: categoria.nome,
                categoriaId: categoria.id,
                categoriaAtiva: categoria.ativo
            };

            registros.push({
                ...dadosCategoria,
                subcategoria: "",
                subcategoriaId: null,
                ativa: setor.ativo && categoria.ativo
            });

            for (const subcategoria of categoria.subcategorias) {
                registros.push({
                    ...dadosCategoria,
                    subcategoria: subcategoria.nome,
                    subcategoriaId: subcategoria.id,
                    subcategoriaAtiva: subcategoria.ativo,

                    ativa: setor.ativo &&
                        categoria.ativo &&
                        subcategoria.ativo
                });
            }
        }
    }

    return incluirInativos
        ? registros
        : registros.filter(r => r.ativa);
}

// LOCALIZACAO DE REGISTROS

function localizarSetor(setores, id) {
    const setor = setores.find(s => s.id === id);

    if (!setor) {
        throw new Error("Setor não encontrado.");
    }

    return setor;
}

function localizarCategoria(setor, id) {
    const categoria = setor.categorias.find(
        c => c.id === id
    );

    if (!categoria) {
        throw new Error("Categoria não encontrada.");
    }

    return categoria;
}

// ATUALIZACAO DE NOMES

function atualizarNome(itens, item, nome) {
    const conflito = itens.find(outro =>
        outro.id !== item.id &&
        nomesDoItem(outro).includes(chave(nome))
    );

    if (conflito) {
        throw new Error(
            "Esse nome já existe ou pertence a uma classificação renomeada."
        );
    }

    if (chave(item.nome) !== chave(nome)) {
        item.nomesAnteriores.push(item.nome);
    }

    item.nome = nome;

    const unicos = new Map();

    for (const anterior of item.nomesAnteriores) {
        const normalizado = chave(anterior);

        if (normalizado !== chave(nome)) {
            unicos.set(normalizado, anterior);
        }
    }

    item.nomesAnteriores = [...unicos.values()];
}

function aplicarSituacao(item, dados) {
    if (!Object.hasOwn(dados, "ativo")) return;

    if (typeof dados.ativo !== "boolean") {
        throw new Error(
            "Informe uma situação válida."
        );
    }

    item.ativo = dados.ativo;
}

// DADOS GERENCIAIS

function validarDadosSetor(dados) {
    const responsavel = limparNome(dados.responsavel);

    if (responsavel.length > 100) {
        throw new Error(
            "O responsável deve ter até 100 caracteres."
        );
    }

    const metaFaturamentoCentavos =
        dados.metaFaturamentoCentavos ?? null;

    const metaMargemPercentual =
        dados.metaMargemPercentual ?? null;

    if (!validarDinheiro(metaFaturamentoCentavos)) {
        throw new Error(
            "Informe uma meta de faturamento válida, não negativa."
        );
    }

    if (!validarMargem(metaMargemPercentual)) {
        throw new Error(
            "Informe uma meta de margem entre 0 e 100%, com até duas casas decimais."
        );
    }

    return {
        responsavel,
        metaFaturamentoCentavos,
        metaMargemPercentual
    };
}

// CADASTRO E EDICAO DE SETORES

export function salvarSetor(dados, id = null) {
    const setores = carregarSetores();

    const setor = id
        ? localizarSetor(setores, id)
        : criarItem(validarNome(dados.nome), "S");

    const nome = validarNome(dados.nome ?? setor.nome);

    const gerenciais = validarDadosSetor({
        ...setor,
        ...dados
    });

    atualizarNome(setores, setor, nome);

    aplicarSituacao(setor, dados);

    Object.assign(setor, gerenciais);

    if (!id) setores.push(setor);

    gravarSetores(setores);

    return copiar(setor);
}

// CADASTRO E EDICAO DE CATEGORIAS

export function salvarCategoria(
    setorId,
    dados,
    id = null
) {
    const setores = carregarSetores();

    const setor = localizarSetor(setores, setorId);

    const categoria = id
        ? localizarCategoria(setor, id)
        : criarItem(validarNome(dados.nome), "C");

    if (
        !setor.ativo &&
        (!id || dados.ativo === true && !categoria.ativo)
    ) {
        throw new Error(
            "Ative o setor antes de cadastrar ou reativar categorias."
        );
    }

    atualizarNome(
        setor.categorias,
        categoria,
        validarNome(dados.nome ?? categoria.nome)
    );

    aplicarSituacao(categoria, dados);

    if (!id) setor.categorias.push(categoria);

    gravarSetores(setores);

    return copiar(categoria);
}

// CADASTRO E EDICAO DE SUBCATEGORIAS

export function salvarSubcategoria(
    setorId,
    categoriaId,
    dados,
    id = null
) {
    const setores = carregarSetores();

    const setor = localizarSetor(setores, setorId);

    const categoria = localizarCategoria(
        setor,
        categoriaId
    );

    const subcategoria = id
        ? categoria.subcategorias.find(sc => sc.id === id)
        : criarItem(validarNome(dados.nome), "SC");

    if (!subcategoria) {
        throw new Error(
            "Subcategoria não encontrada."
        );
    }

    if (
        (!setor.ativo || !categoria.ativo) &&
        (!id || dados.ativo === true && !subcategoria.ativo)
    ) {
        throw new Error(
            "Ative o setor e a categoria antes de cadastrar ou reativar subcategorias."
        );
    }

    atualizarNome(
        categoria.subcategorias,
        subcategoria,
        validarNome(dados.nome ?? subcategoria.nome)
    );

    aplicarSituacao(subcategoria, dados);

    if (!id) {
        categoria.subcategorias.push(subcategoria);
    }

    gravarSetores(setores);

    return copiar(subcategoria);
}

// EXCLUSAO SEGURA DE CLASSIFICACOES

function excluirClassificacao(
    setorId,
    categoriaId,
    subcategoriaId,
    incluirDescendentes
) {
    const fornecedores = listarFornecedores();
    const produtos = listarProdutos();

    const { setores, exclusoes } = carregarEstrutura();

    const setor = localizarSetor(setores, setorId);

    const categoria = categoriaId
        ? localizarCategoria(setor, categoriaId)
        : null;

    const subcategoria = subcategoriaId
        ? categoria?.subcategorias.find(
            sc => sc.id === subcategoriaId
        )
        : null;

    if (subcategoriaId && !subcategoria) {
        throw new Error(
            "Subcategoria não encontrada."
        );
    }

    const item = subcategoria || categoria || setor;

    // VERIFICA OS PRODUTOS VINCULADOS

    const vinculados = produtos.filter(p => {
        if (
            p.setorId !== setor.id &&
            !nomesDoItem(setor).includes(chave(p.setor))
        ) {
            return false;
        }

        if (
            categoria &&
            p.categoriaId !== categoria.id &&
            !nomesDoItem(categoria).includes(chave(p.categoria))
        ) {
            return false;
        }

        if (
            subcategoria &&
            p.subcategoriaId !== subcategoria.id &&
            !nomesDoItem(subcategoria).includes(chave(p.subcategoria))
        ) {
            return false;
        }

        return true;
    });

    // VERIFICA OS FORNECEDORES VINCULADOS

    const fornecedoresVinculados = categoria
        ? []
        : fornecedores.filter(f =>
            (f.setorIds || []).includes(setor.id) ||
            (f.setores || []).some(nome =>
                nomesDoItem(setor).includes(chave(nome))
            )
        );

    if (
        vinculados.length ||
        fornecedoresVinculados.length
    ) {
        const motivos = [];

        if (vinculados.length) {
            motivos.push(
                vinculados.length +
                " produto(s) vinculado(s). " +
                "Transfira-os para outra classificação, " +
                "inclusive os inativos, antes de excluir."
            );
        }

        if (fornecedoresVinculados.length) {
            motivos.push(
                fornecedoresVinculados.length +
                " fornecedor(es) vinculado(s). " +
                "Remova o setor do cadastro desses fornecedores."
            );
        }

        throw new Error(
            'Não é possível excluir "' +
            item.nome +
            '". ' +
            motivos.join(" ")
        );
    }

    // VERIFICA AS CLASSIFICACOES SUBORDINADAS

    const totalCategorias = categoria
        ? 0
        : setor.categorias.length;

    const totalSubcategorias = subcategoria
        ? 0
        : categoria
            ? categoria.subcategorias.length
            : setor.categorias.reduce(
                (total, c) =>
                    total + c.subcategorias.length,
                0
            );

    if (
        (totalCategorias || totalSubcategorias) &&
        incluirDescendentes !== true
    ) {
        throw new Error(
            "Existem classificações subordinadas. " +
            "Exclua-as primeiro ou confirme a exclusão conjunta."
        );
    }

    // IMPEDE A RECRIACAO AUTOMATICA

    const removidos = new Set(exclusoes);

    function marcar(...itens) {
        caminhosExclusao(
            ...itens.map(nomesDoItem)
        ).forEach(caminho =>
            removidos.add(caminho)
        );
    }

    function marcarCategoria(c) {
        marcar(setor, c);

        for (const sc of c.subcategorias) {
            marcar(setor, c, sc);
        }
    }

    // EXECUTA A EXCLUSAO

    if (subcategoria) {
        marcar(setor, categoria, subcategoria);

        categoria.subcategorias =
            categoria.subcategorias.filter(
                sc => sc.id !== subcategoria.id
            );

    } else if (categoria) {
        marcarCategoria(categoria);

        setor.categorias =
            setor.categorias.filter(
                c => c.id !== categoria.id
            );

    } else {
        marcar(setor);

        for (const c of setor.categorias) {
            marcarCategoria(c);
        }

        setores.splice(
            setores.findIndex(s => s.id === setor.id),
            1
        );
    }

    gravarSetores(setores, [...removidos]);

    return {
        id: item.id,
        nome: item.nome,
        totalCategorias,
        totalSubcategorias
    };
}

// EXCLUIR SETOR

export function excluirSetor(
    id,
    { incluirDescendentes = false } = {}
) {
    return excluirClassificacao(
        id,
        null,
        null,
        incluirDescendentes
    );
}

// EXCLUIR CATEGORIA

export function excluirCategoria(
    setorId,
    categoriaId,
    { incluirDescendentes = false } = {}
) {
    if (
        typeof categoriaId !== "string" ||
        !categoriaId
    ) {
        throw new Error(
            "Informe a categoria a excluir."
        );
    }

    return excluirClassificacao(
        setorId,
        categoriaId,
        null,
        incluirDescendentes
    );
}

// EXCLUIR SUBCATEGORIA

export function excluirSubcategoria(
    setorId,
    categoriaId,
    subcategoriaId
) {
    if (
        typeof categoriaId !== "string" ||
        !categoriaId ||
        typeof subcategoriaId !== "string" ||
        !subcategoriaId
    ) {
        throw new Error(
            "Informe a categoria e a subcategoria a excluir."
        );
    }

    return excluirClassificacao(
        setorId,
        categoriaId,
        subcategoriaId,
        false
    );
}

// CADASTRO PELA FICHA DO PRODUTO

export function adicionarClassificacaoEstruturada(
    setor,
    categoria = "",
    subcategoria = ""
) {
    const nomeSetor = validarNome(setor);

    const nomeCategoria = limparNome(categoria)
        ? validarNome(categoria)
        : "";

    const nomeSubcategoria = limparNome(subcategoria)
        ? validarNome(subcategoria)
        : "";

    if (nomeSubcategoria && !nomeCategoria) {
        throw new Error(
            "Selecione uma categoria antes da subcategoria."
        );
    }

    const setores = carregarSetores();

    function obterOuCriar(itens, nome, prefixo) {
        if (!nome) return null;

        let item = porNome(itens, nome);

        if (item && !item.ativo) {
            throw new Error(
                'A classificação "' +
                item.nome +
                '" está inativa.'
            );
        }

        if (!item) {
            item = criarItem(nome, prefixo);

            itens.push(item);
        }

        return item;
    }

    const s = obterOuCriar(
        setores,
        nomeSetor,
        "S"
    );

    const c = obterOuCriar(
        s.categorias,
        nomeCategoria,
        "C"
    );

    const sc = c && obterOuCriar(
        c.subcategorias,
        nomeSubcategoria,
        "SC"
    );

    gravarSetores(setores);

    return {
        setor: s.nome,
        categoria: c?.nome || "",
        subcategoria: sc?.nome || ""
    };
}

// RESUMO GERENCIAL DOS SETORES

export function obterResumoSetores(
    produtos = [],
    fornecedores = []
) {
    const setores = listarSetores();

    const classificados = produtos.map(produto => ({
        ...produto,
        ...resolverClassificacao(produto, setores)
    }));

    return setores.map(setor => {
        const produtosSetor = classificados.filter(p =>
            chave(p.setor) === chave(setor.nome)
        );

        const fornecedoresSetor = fornecedores.filter(f => {
            const setoresDeclarados = Array.isArray(f.setores)
                ? f.setores
                : [];

            const produtosVinculados = Array.isArray(f.produtos)
                ? f.produtos
                : [];

            const declarado = setoresDeclarados.some(nome =>
                chave(resolverNomeSetor(nome, setores)) ===
                chave(setor.nome)
            );

            const vinculado = produtosVinculados.some(p =>
                chave(resolverClassificacao(p, setores).setor) ===
                chave(setor.nome)
            );

            return declarado || vinculado;
        });

        const categorias = setor.categorias.map(categoria => {
            const produtosCategoria = produtosSetor.filter(p =>
                chave(p.categoria) === chave(categoria.nome)
            );

            return {
                ...categoria,

                ativoEfetivo:
                    setor.ativo && categoria.ativo,

                totalProdutos: produtosCategoria.length,

                subcategorias: categoria.subcategorias.map(
                    subcategoria => ({
                        ...subcategoria,

                        ativoEfetivo:
                            setor.ativo &&
                            categoria.ativo &&
                            subcategoria.ativo,

                        totalProdutos: produtosCategoria.filter(p =>
                            chave(p.subcategoria) ===
                            chave(subcategoria.nome)
                        ).length
                    })
                )
            };
        });

        return {
            ...setor,

            totalProdutos: produtosSetor.length,

            totalFornecedores: new Set(
                fornecedoresSetor.map(f => f.codigo)
            ).size,

            categorias
        };
    });
}