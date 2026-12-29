import { montarImportacaoXml } from "./entradas-xml.js";

export function montarInterfaceEntradas() {

    const secao = document.querySelector(
        '[data-secao-compras="entradas"]'
    );

    if (!secao) {
        throw new Error(
            "Área de entradas não encontrada."
        );
    }

    secao.classList.remove(
        "painel",
        "painel-compras"
    );

    secao.innerHTML = `

        <div id="entradasLista">

            <!-- INDICADORES -->

            <section class="resumo-compras" aria-label="Indicadores de entradas">

                <div class="resumo-card">
                    <div class="icone-resumo">
                        <i class="bi bi-box-arrow-in-down"></i>
                    </div>
                    <div>
                        <span>Total de entradas</span>
                        <strong id="entradasTotal">0</strong>
                    </div>
                </div>

                <div class="resumo-card">
                    <div class="icone-resumo">
                        <i class="bi bi-cart-check"></i>
                    </div>
                    <div>
                        <span>Via pedido</span>
                        <strong id="entradasPedidos">0</strong>
                    </div>
                </div>

                <div class="resumo-card">
                    <div class="icone-resumo">
                        <i class="bi bi-bag"></i>
                    </div>
                    <div>
                        <span>Compras avulsas</span>
                        <strong id="entradasAvulsas">0</strong>
                    </div>
                </div>

                <div class="resumo-card">
                    <div class="icone-resumo">
                        <i class="bi bi-currency-dollar"></i>
                    </div>
                    <div>
                        <span>Valor das entradas</span>
                        <strong class="pedido-valor-kpi" id="entradasValor">
                            R$ 0,00
                        </strong>
                    </div>
                </div>

            </section>


            <!-- LISTAGEM DE ENTRADAS -->

            <section class="painel painel-compras">

                <div class="cabecalho-listagem">

                    <h2>Entradas de mercadorias</h2>

                    <div style="display:flex;gap:10px;flex-wrap:wrap">

                        <button
                            class="botao-secundario"
                            id="importarXmlEntrada"
                            type="button"
                        >
                            <i class="bi bi-file-earmark-arrow-up"></i>
                            Importar XML
                        </button>

                        <button
                            class="botao-primario"
                            id="novaEntrada"
                            type="button"
                        >
                            <i class="bi bi-plus-lg"></i>
                            Nova entrada
                        </button>

                    </div>

                </div>


                <!-- IMPORTAÇÃO XML -->

                <input
                    type="file"
                    id="arquivoXmlEntrada"
                    accept=".xml,.txt,.md,application/xml,text/xml,text/plain"
                    hidden
                >

                <section
                    class="entrada-detalhes"
                    id="previaXmlEntrada"
                    hidden
                >

                    <div class="cabecalho-listagem">

                        <h3>Conferência do XML</h3>

                        <button
                            type="button"
                            id="fecharPreviaXml"
                            class="botao-secundario"
                        >
                            <i class="bi bi-x-lg"></i>
                            Fechar prévia
                        </button>

                    </div>

                    <p
                        id="mensagemXmlEntrada"
                        class="pedido-ajuda"
                        role="status"
                    ></p>

                    <div id="conteudoXmlEntrada"></div>

                </section>


                <!-- FILTROS -->

                <form
                    id="filtrosEntradas"
                    class="pedido-filtros"
                >

                    <div class="campo-filtro">
                        <label for="buscarEntrada">
                            Pesquisar entrada
                        </label>

                        <input
                            type="search"
                            id="buscarEntrada"
                            placeholder="Entrada, pedido, fornecedor ou produto"
                        >
                    </div>

                    <div class="campo-filtro">

                        <label for="entradaTipoFiltro">
                            Tipo
                        </label>

                        <select id="entradaTipoFiltro">
                            <option value="">Todas</option>
                            <option value="pedido">Via pedido</option>
                            <option value="avulsa">Avulsa</option>
                        </select>

                    </div>

                    <div class="campo-filtro">

                        <label for="entradaInicio">
                            De
                        </label>

                        <input
                            type="date"
                            id="entradaInicio"
                        >

                    </div>

                    <div class="campo-filtro">

                        <label for="entradaFim">
                            Até
                        </label>

                        <input
                            type="date"
                            id="entradaFim"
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
                    id="entradasErro"
                    class="pedido-erro"
                    role="alert"
                    hidden
                ></p>


                <!-- TABELA DE ENTRADAS -->

                <div
                    class="tabela-container"
                    id="entradasTabela"
                >

                    <table class="pedido-tabela">

                        <thead>
                            <tr>
                                <th>Entrada</th>
                                <th>Origem</th>
                                <th>Fornecedor</th>
                                <th>Data</th>
                                <th>Documento</th>
                                <th>Itens</th>
                                <th>Total</th>
                                <th>Ações</th>
                            </tr>
                        </thead>

                        <tbody id="entradasCorpo"></tbody>

                    </table>

                </div>

                <div
                    id="entradasVazio"
                    class="estado-vazio"
                    hidden
                >
                    <i class="bi bi-box-seam"></i>

                    <strong>
                        Nenhuma entrada encontrada
                    </strong>

                    <p>
                        Registre uma compra avulsa ou receba um pedido.
                    </p>
                </div>

                <div class="rodape-tabela">
                    <span
                        id="entradasResultado"
                        role="status"
                    ></span>
                </div>

            </section>

        </div>


        <!-- EDITOR DE ENTRADAS -->

        <section
            id="entradaEditor"
            class="painel painel-compras"
            hidden
        >

            <div class="cabecalho-listagem">

                <div>

                    <h2
                        tabindex="-1"
                        id="entradaTitulo"
                    >
                        Nova entrada
                    </h2>

                    <p>
                        Registre somente as mercadorias efetivamente recebidas.
                    </p>

                </div>

                <button
                    id="voltarEntradas"
                    type="button"
                    class="botao-secundario"
                >
                    <i class="bi bi-arrow-left"></i>
                    Voltar à lista
                </button>

            </div>

            <form id="formEntrada" novalidate>

                <div class="entrada-grade">

                    <div class="campo-filtro">

                        <label for="entradaTipo">
                            Tipo de entrada
                        </label>

                        <select id="entradaTipo">
                            <option value="avulsa">
                                Compra avulsa
                            </option>

                            <option value="pedido">
                                Recebimento de pedido
                            </option>
                        </select>

                    </div>

                    <div
                        class="campo-filtro"
                        id="entradaPedidoArea"
                        hidden
                    >

                        <label for="entradaPedido">
                            Pedido de compra
                        </label>

                        <select id="entradaPedido"></select>

                    </div>

                    <div class="campo-filtro">

                        <label for="entradaData">
                            Data da entrada *
                        </label>

                        <input
                            type="date"
                            id="entradaData"
                            required
                        >

                    </div>

                    <div class="campo-filtro">

                        <label for="entradaFornecedor">
                            Fornecedor
                        </label>

                        <select id="entradaFornecedor"></select>

                    </div>

                    <div
                        class="campo-filtro"
                        id="entradaFornecedorNomeArea"
                    >

                        <label for="entradaFornecedorNome">
                            Estabelecimento não cadastrado (opcional)
                        </label>

                        <input
                            id="entradaFornecedorNome"
                            maxlength="160"
                            placeholder="Nome do estabelecimento"
                        >

                    </div>

                    <div class="campo-filtro entrada-largura-total">

                        <label for="entradaPagamento">
                            Condição de pagamento
                        </label>

                        <input id="entradaPagamento">

                    </div>

                </div>


                <!-- DOCUMENTO DA COMPRA -->

                <div class="pedido-secao-titulo">
                    <h3>Documento da compra</h3>
                </div>

                <div class="entrada-grade">

                    <div class="campo-filtro">

                        <label for="entradaTipoDocumento">
                            Tipo de documento
                        </label>

                        <select id="entradaTipoDocumento">

                            <option value="nenhum">
                                Sem documento informado
                            </option>

                            <option value="nf">
                                Nota fiscal
                            </option>

                            <option value="cupom">
                                Cupom fiscal
                            </option>

                            <option value="outro">
                                Outro documento
                            </option>

                        </select>

                    </div>

                    <div
                        class="campo-filtro"
                        id="entradaNumeroArea"
                        hidden
                    >

                        <label for="entradaNumeroDocumento">
                            Número
                        </label>

                        <input
                            id="entradaNumeroDocumento"
                            maxlength="60"
                        >

                    </div>

                    <div
                        class="campo-filtro"
                        id="entradaSerieArea"
                        hidden
                    >

                        <label for="entradaSerieDocumento">
                            Série
                        </label>

                        <input
                            id="entradaSerieDocumento"
                            maxlength="15"
                        >

                    </div>

                    <div
                        class="campo-filtro entrada-largura-total"
                        id="entradaChaveArea"
                        hidden
                    >

                        <label for="entradaChaveNFe">
                            Chave da NF-e (opcional)
                        </label>

                        <input
                            id="entradaChaveNFe"
                            maxlength="44"
                            inputmode="numeric"
                            placeholder="44 dígitos"
                        >

                    </div>

                    <div class="campo-filtro">

                        <label for="entradaTotalDocumento">
                            Total informado no documento (R$)
                        </label>

                        <input
                            type="number"
                            id="entradaTotalDocumento"
                            min="0"
                            step="0.01"
                            placeholder="Opcional"
                        >

                    </div>

                </div>


                <!-- PRODUTOS RECEBIDOS -->

                <div class="pedido-secao-titulo">

                    <h3>Produtos recebidos</h3>

                    <span id="entradaItensQtd">
                        0 itens
                    </span>

                </div>

                <div
                    id="entradaAdicionarArea"
                    class="pedido-adicionar"
                >

                    <div class="campo-filtro">

                        <label for="entradaBuscaProduto">
                            Buscar produto
                        </label>

                        <input
                            type="search"
                            id="entradaBuscaProduto"
                            placeholder="Nome, código ou EAN"
                        >

                    </div>

                    <div class="campo-filtro">

                        <label for="entradaProduto">
                            Produto
                        </label>

                        <select id="entradaProduto"></select>

                    </div>

                    <button
                        id="entradaAdicionar"
                        class="botao-primario"
                        type="button"
                    >
                        <i class="bi bi-plus-lg"></i>
                        Adicionar
                    </button>

                </div>

                <p
                    class="pedido-ajuda"
                    id="entradaAjuda"
                ></p>

                <div class="tabela-container">

                    <table class="pedido-tabela entrada-tabela-itens">

                        <thead>

                            <tr>

                                <th>Produto</th>
                                <th>Conversão</th>
                                <th>Qtd. recebida</th>
                                <th>Bonificação (estoque)</th>
                                <th>Preço faturado / un. compra</th>
                                <th>Total faturado</th>
                                <th>Custo / un. estoque</th>
                                <th>Ações</th>

                            </tr>

                        </thead>

                        <tbody id="entradaItens"></tbody>

                    </table>

                    <div
                        class="estado-vazio"
                        id="entradaItensVazio"
                    >

                        <i class="bi bi-box-seam"></i>

                        <strong>
                            Nenhum produto adicionado
                        </strong>

                    </div>

                </div>


                <!-- DESCONTOS E DESPESAS -->

                <details
                    class="entrada-detalhes"
                    id="entradaAjustes"
                >

                    <summary>
                        Descontos e despesas gerais
                    </summary>

                    <p class="pedido-ajuda">
                        Informe apenas valores ainda não preenchidos
                        nos produtos. As despesas serão rateadas
                        pelo valor dos itens após descontos individuais.
                    </p>

                    <div
                        class="entrada-grade"
                        id="entradaValoresGerais"
                    ></div>

                </details>


                <!-- RESUMO FINAL -->

                <div class="entrada-final">

                    <div class="campo-filtro">

                        <label for="entradaObservacoes">
                            Observações
                        </label>

                        <textarea
                            id="entradaObservacoes"
                            rows="4"
                            maxlength="1000"
                        ></textarea>

                    </div>

                    <div class="entrada-resumo">

                        <div>

                            <span>
                                Subtotal dos produtos
                            </span>

                            <strong id="entradaSubtotal">—</strong>

                        </div>

                        <div>

                            <span>Descontos</span>

                            <strong id="entradaDescontos">—</strong>

                        </div>

                        <div>

                            <span>Impostos adicionais</span>

                            <strong id="entradaImpostos">—</strong>

                        </div>

                        <div>

                            <span>Frete, seguro e outras despesas</span>

                            <strong id="entradaDespesas">—</strong>

                        </div>

                        <div class="entrada-total">

                            <span>Total a pagar ao fornecedor</span>

                            <strong id="entradaTotal">—</strong>

                        </div>

                        <div>

                            <span>Despesas externas</span>

                            <strong id="entradaExternas">—</strong>

                        </div>

                        <div>

                            <span>Créditos recuperáveis confirmados</span>

                            <strong id="entradaCreditos">—</strong>

                        </div>

                        <div class="entrada-total">

                            <span>Custo total de aquisição</span>

                            <strong id="entradaCustoTotal">—</strong>

                        </div>

                    </div>

                </div>

                <p
                    class="pedido-ajuda"
                    id="entradaConferencia"
                    role="status"
                ></p>

                <p
                    id="entradaErro"
                    class="pedido-erro"
                    role="alert"
                    hidden
                ></p>

                <div class="pedido-acoes">

                    <button
                        type="submit"
                        class="botao-primario"
                        id="confirmarEntrada"
                    >
                        <i class="bi bi-check2-circle"></i>
                        Confirmar entrada
                    </button>

                </div>

            </form>

        </section>


        <!-- CONSULTA DE ENTRADA -->

        <section
            class="painel painel-compras"
            id="entradaDetalhe"
            hidden
        >

            <div class="cabecalho-listagem">

                <div>

                    <h2
                        id="entradaDetalheTitulo"
                        tabindex="-1"
                    ></h2>

                    <p>Entrada confirmada</p>

                </div>

                <button
                    id="voltarDetalheEntrada"
                    type="button"
                    class="botao-secundario"
                >
                    <i class="bi bi-arrow-left"></i>
                    Voltar à lista
                </button>

            </div>

            <div
                class="entrada-grade"
                id="entradaDetalheDados"
            ></div>

            <div class="tabela-container">

                <table class="pedido-tabela">

                    <thead>

                        <tr>

                            <th>Produto</th>
                            <th>Qtd. comprada</th>
                            <th>Bonificação</th>
                            <th>Qtd. no estoque</th>
                            <th>Valor faturado</th>
                            <th>Custo de aquisição</th>
                            <th>Custo unitário</th>
                            <th>Custo médio</th>

                        </tr>

                    </thead>

                    <tbody id="entradaDetalheItens"></tbody>

                </table>

            </div>

            <div
                class="entrada-resumo"
                id="entradaDetalheTotais"
            ></div>

        </section>
    `;

    return montarImportacaoXml(secao);
}