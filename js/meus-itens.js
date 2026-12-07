/* =========================================================================
   MEUS ITENS - lista os itens do usuário logado (API), com abas, busca,
   "encerrar" (PUT), exclusão (DELETE) e a aba "Minhas solicitações"
   (pedidos de reivindicação que o usuário enviou para a CAENS)
   ========================================================================= */

const lista = document.getElementById('lista-itens');
const campoBusca = document.getElementById('busca-meus-itens');

let abaAtual = 'ativos';      // 'ativos' | 'devolvidos' | 'solicitacoes'
let idParaExcluir = null;     // guarda qual item a janela de exclusão vai apagar
let itens = [];               // itens do usuário, carregados do servidor
let solicitacoes = [];        // reivindicações feitas pelo usuário


/* ---------- Busca no servidor os itens e as solicitações de quem está logado ---------- */
async function carregarItens() {
    try {
        const respostas = await Promise.all([api('GET', '/itens?meus=1'), api('GET', '/reivindicacoes/minhas')]);
        itens = respostas[0];
        solicitacoes = respostas[1];
        mostrarItens();
    } catch (e) {
        lista.innerHTML = '<p class="lista-vazia">' + escaparHtml(e.message) + '</p>';
    }
}


/* ---------- Monta o HTML de UM item da lista ---------- */
function criarLinha(item) {
    let estado = '<span class="etiqueta etiqueta-aguardando"><span class="icone">schedule</span> Aguardando dono</span>';
    if (item.devolvido) estado = '<span class="etiqueta etiqueta-encontrado"><span class="icone">task_alt</span> Devolvido</span>';
    else if (item.pendentes) estado = etiquetaAnalise(item);

    // Aviso para quem cadastrou: alguém pediu este item
    const avisoPedidos = !item.devolvido && item.pendentes
        ? `<p class="aviso-solicitacao"><span class="icone">notifications_active</span> ${item.pendentes} solicitação(ões) em análise na CAENS</p>`
        : '';

    // Item já devolvido não precisa do botão de encerrar
    const botaoDevolvido = item.devolvido
        ? ''
        : `<a href="#" class="botao botao-principal botao-pequeno" data-devolver="${item.id}"><span class="icone">check_circle</span> Encerrar (já foi devolvido)</a>`;

    return `
        <article class="meu-item">
            <div class="meu-item-imagem">
                <img src="${escaparHtml(item.foto || FOTO_PADRAO)}" alt="${escaparHtml(item.titulo)}">
                ${etiquetaSituacao(item)}
            </div>
            <div class="meu-item-info">
                <p class="meu-item-topo">
                    ${estado}
                    <span>Protocolo IF-${item.id}</span>
                </p>
                <h3>${escaparHtml(item.titulo)}</h3>
                <p class="meu-item-descricao">${escaparHtml(item.descricao)}</p>
                <p class="meu-item-dados">
                    <span><span class="icone">location_on</span> ${escaparHtml(item.local)}</span>
                    <span><span class="icone">calendar_today</span> Ocorrido em ${formatarData(item.data)}</span>
                </p>
                ${avisoPedidos}
            </div>
            <div class="meu-item-acoes">
                <div class="acoes-linha">
                    <a href="cadastrar-item.html?id=${item.id}" class="botao botao-contorno botao-pequeno"><span class="icone">edit</span> Editar</a>
                    <a href="#modal-excluir" class="botao-lixeira" title="Excluir" data-excluir="${item.id}"><span class="icone">delete</span></a>
                </div>
                ${botaoDevolvido}
            </div>
        </article>
    `;
}


/* ---------- Monta o HTML de UMA solicitação enviada para a CAENS ---------- */
function criarSolicitacao(s) {
    const tipo = s.tipo === 'encontrei' ? 'Encontrei este item' : 'Este item é meu';
    const resposta = s.resposta
        ? `<p class="solicitacao-resposta"><b>Resposta da CAENS:</b> ${escaparHtml(s.resposta)}</p>`
        : '<p class="solicitacao-resposta">A CAENS ainda vai analisar seu pedido. Você será avisado aqui.</p>';

    return `
        <article class="solicitacao">
            <div class="solicitacao-imagem"><img src="${escaparHtml(s.item.foto || FOTO_PADRAO)}" alt=""></div>
            <div class="solicitacao-info">
                <p class="solicitacao-topo">
                    ${etiquetaSolicitacao(s.status)}
                    <span>Pedido #${s.id} • enviado em ${formatarDataHora(s.criadoEm)}</span>
                </p>
                <h3><a href="detalhes.html?id=${s.itemId}">${escaparHtml(s.item.titulo)}</a></h3>
                <p class="solicitacao-campo"><small>${tipo} - sua descrição</small></p>
                <p class="solicitacao-mensagem">${escaparHtml(s.mensagem)}</p>
                ${resposta}
            </div>
        </article>
    `;
}


/* ---------- Desenha a lista e os contadores das abas ---------- */
function mostrarItens() {
    const texto = campoBusca.value.trim().toLowerCase();

    const ativos = itens.filter(function (item) { return !item.devolvido; });
    const devolvidos = itens.filter(function (item) { return item.devolvido; });

    document.getElementById('contador-ativos').textContent = ativos.length;
    document.getElementById('contador-devolvidos').textContent = devolvidos.length;
    document.getElementById('contador-solicitacoes').textContent = solicitacoes.length;

    if (abaAtual === 'solicitacoes') {
        const filtradas = solicitacoes.filter(function (s) {
            return s.item.titulo.toLowerCase().includes(texto);
        });
        lista.innerHTML = filtradas.length === 0
            ? '<p class="lista-vazia">Você ainda não reivindicou nenhum item. Abra um item no catálogo e clique em "Reivindicar".</p>'
            : filtradas.map(criarSolicitacao).join('');
        return;
    }

    const daAba = abaAtual === 'ativos' ? ativos : devolvidos;
    const filtrados = daAba.filter(function (item) {
        return item.titulo.toLowerCase().includes(texto);
    });

    if (filtrados.length === 0) {
        lista.innerHTML = '<p class="lista-vazia">Nenhum item por aqui.</p>';
    } else {
        lista.innerHTML = filtrados.map(criarLinha).join('');
    }
}


/* ---------- Abas ---------- */
function trocarAba(nome) {
    document.querySelectorAll('.aba').forEach(function (a) {
        a.classList.toggle('ativa', a.dataset.aba === nome);
    });
    abaAtual = nome;
    mostrarItens();
}

document.querySelectorAll('.aba').forEach(function (aba) {
    aba.addEventListener('click', function (evento) {
        evento.preventDefault();
        trocarAba(aba.dataset.aba);
    });
});

// meus-itens.html#solicitacoes já abre a aba das solicitações
if (window.location.hash === '#solicitacoes') {
    abaAtual = 'solicitacoes';
    document.querySelectorAll('.aba').forEach(function (a) {
        a.classList.toggle('ativa', a.dataset.aba === 'solicitacoes');
    });
}

/* ---------- Busca (filtra enquanto digita) ---------- */
campoBusca.addEventListener('input', mostrarItens);


/* ---------- Cliques nos botões dos itens ----------
   Os itens são criados pelo JavaScript e recriados a cada mostrarItens().
   Por isso colocamos UM ouvinte na lista inteira e descobrimos qual
   botão foi clicado com .closest() (isso se chama "delegação de eventos"). */
lista.addEventListener('click', function (evento) {
    const botaoDevolver = evento.target.closest('[data-devolver]');
    const botaoExcluir = evento.target.closest('[data-excluir]');

    if (botaoDevolver) {
        evento.preventDefault();
        marcarComoDevolvido(Number(botaoDevolver.dataset.devolver));
    }

    if (botaoExcluir) {
        // Não usamos preventDefault: o link "#modal-excluir" abre a janela pelo CSS
        idParaExcluir = Number(botaoExcluir.dataset.excluir);
        const item = itens.find(function (i) { return i.id === idParaExcluir; });
        document.getElementById('modal-nome').textContent = item.titulo;
        document.getElementById('modal-data').textContent = 'Ocorrido em ' + formatarData(item.data);
    }
});

async function marcarComoDevolvido(id) {
    try {
        await api('PUT', '/itens/' + id, { devolvido: true });
        await carregarItens();
    } catch (e) {
        alert(e.message);
    }
}


/* ---------- Confirmar exclusão (botão vermelho da janela) ---------- */
document.getElementById('confirmar-exclusao').addEventListener('click', async function () {
    // O link deste botão é "#", então a janela fecha sozinha pelo CSS
    try {
        await api('DELETE', '/itens/' + idParaExcluir);
        await carregarItens();
    } catch (e) {
        alert(e.message);
    }
});


/* ---------- Início ---------- */
async function iniciar() {
    try {
        await exigirLogin();
    } catch (e) {
        return;
    }
    carregarItens();
}

iniciar();
