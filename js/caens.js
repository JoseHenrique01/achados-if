/* =========================================================================
   PAINEL DA CAENS - lista as reivindicações e permite:
     Aprovar  -> a pessoa é avisada para retirar na Sala 104
     Recusar  -> com motivo (aparece para a pessoa)
     Confirmar entrega -> item devolvido, sai do catálogo
   Só a conta com perfil "caens" entra aqui (o servidor também bloqueia).
   ========================================================================= */

const listaSolicitacoes = document.getElementById('lista-solicitacoes');

let todas = [];
let abaCaens = 'pendente';    // 'pendente' | 'aprovada' | 'finalizadas'


async function carregar() {
    try {
        todas = await api('GET', '/caens/reivindicacoes');
        mostrar();
    } catch (e) {
        listaSolicitacoes.innerHTML = '<p class="lista-vazia">' + escaparHtml(e.message) + '</p>';
    }
}


function criarCartao(s) {
    const tipo = s.tipo === 'encontrei'
        ? '<span class="etiqueta etiqueta-perdido"><span class="icone">front_hand</span> Diz que encontrou</span>'
        : '<span class="etiqueta etiqueta-encontrado"><span class="icone">back_hand</span> Diz que é o dono</span>';

    let botoes = '';
    if (s.status === 'pendente') {
        botoes = `
            <button class="botao botao-principal botao-pequeno" data-acao="aprovar" data-id="${s.id}"><span class="icone">thumb_up</span> Aprovar</button>
            <button class="botao botao-contorno botao-pequeno" data-acao="recusar" data-id="${s.id}"><span class="icone">block</span> Recusar</button>`;
    } else if (s.status === 'aprovada') {
        botoes = `
            <button class="botao botao-principal botao-pequeno" data-acao="entregar" data-id="${s.id}"><span class="icone">task_alt</span> Confirmar entrega</button>
            <button class="botao botao-contorno botao-pequeno" data-acao="recusar" data-id="${s.id}"><span class="icone">block</span> Cancelar aprovação</button>`;
    }

    const resposta = s.resposta
        ? `<p class="solicitacao-resposta"><b>Resposta enviada:</b> ${escaparHtml(s.resposta)}</p>`
        : '';

    return `
        <article class="solicitacao">
            <div class="solicitacao-imagem"><img src="${escaparHtml(s.item.foto || FOTO_PADRAO)}" alt=""></div>
            <div class="solicitacao-info">
                <p class="solicitacao-topo">
                    ${etiquetaSolicitacao(s.status)} ${tipo}
                    <span>Pedido #${s.id} • ${formatarDataHora(s.criadoEm)}</span>
                </p>
                <h3><a href="detalhes.html?id=${s.itemId}">${escaparHtml(s.item.titulo)}</a> <small>(IF-${s.itemId})</small></h3>
                <p class="solicitacao-campo"><small>Solicitante</small>
                    ${escaparHtml(s.solicitante.nome)} • Matrícula ${escaparHtml(s.solicitante.matricula)} •
                    <a href="mailto:${escaparHtml(s.solicitante.email)}">${escaparHtml(s.solicitante.email)}</a></p>
                <p class="solicitacao-campo"><small>Descrição de comprovação</small></p>
                <p class="solicitacao-mensagem">${escaparHtml(s.mensagem)}</p>
                ${resposta}
            </div>
            ${botoes ? `<div class="solicitacao-acoes">${botoes}</div>` : ''}
        </article>
    `;
}


function mostrar() {
    const pendentes = todas.filter(function (s) { return s.status === 'pendente'; });
    const aprovadas = todas.filter(function (s) { return s.status === 'aprovada'; });
    const finalizadas = todas.filter(function (s) { return s.status === 'recusada' || s.status === 'entregue'; });

    document.getElementById('num-pendentes').textContent = pendentes.length;
    document.getElementById('num-aprovadas').textContent = aprovadas.length;
    document.getElementById('num-finalizadas').textContent = finalizadas.length;
    document.getElementById('contador-pendente').textContent = pendentes.length;
    document.getElementById('contador-aprovada').textContent = aprovadas.length;
    document.getElementById('contador-finalizadas').textContent = finalizadas.length;

    // Atualiza a bolinha do menu
    const bolinha = document.querySelector('.menu-contador');
    if (bolinha) {
        bolinha.textContent = pendentes.length;
        bolinha.style.display = pendentes.length ? '' : 'none';
    }

    const daAba = { pendente: pendentes, aprovada: aprovadas, finalizadas: finalizadas }[abaCaens];
    listaSolicitacoes.innerHTML = daAba.length === 0
        ? '<p class="lista-vazia">Nenhuma solicitação nesta aba.</p>'
        : daAba.map(criarCartao).join('');
}


/* ---------- Abas ---------- */
document.querySelectorAll('.aba').forEach(function (aba) {
    aba.addEventListener('click', function (evento) {
        evento.preventDefault();
        document.querySelectorAll('.aba').forEach(function (a) { a.classList.remove('ativa'); });
        aba.classList.add('ativa');
        abaCaens = aba.dataset.aba;
        mostrar();
    });
});


/* ---------- Botões Aprovar / Recusar / Confirmar entrega ---------- */
listaSolicitacoes.addEventListener('click', async function (evento) {
    const botao = evento.target.closest('[data-acao]');
    if (!botao) return;

    const acao = botao.dataset.acao;
    const id = botao.dataset.id;
    let resposta = '';

    if (acao === 'aprovar') {
        resposta = prompt('Mensagem para o solicitante (pode deixar como está):',
            'Aprovada! Retire o item na CAENS (Bloco Central, Sala 104), de seg a sex, das 08h às 18h, com um documento com foto.');
        if (resposta === null) return;   // cancelou
    }

    if (acao === 'recusar') {
        resposta = prompt('Motivo da recusa (o solicitante vai ver esta mensagem):');
        if (resposta === null) return;
        if (resposta.trim() === '') {
            alert('Informe o motivo da recusa.');
            return;
        }
    }

    if (acao === 'entregar' && !confirm('Confirmar que o item foi entregue e que você conferiu o documento com foto?')) {
        return;
    }

    try {
        await api('PUT', '/caens/reivindicacoes/' + id, { acao: acao, resposta: resposta });
        await carregar();
    } catch (e) {
        alert(e.message);
    }
});


/* ---------- Início: só a CAENS pode ficar nesta página ---------- */
async function iniciar() {
    let usuario;
    try {
        usuario = await exigirLogin();
    } catch (e) {
        return;
    }

    if (usuario.perfil !== 'caens') {
        alert('Área restrita à CAENS.');
        window.location.href = 'inicio.html';
        return;
    }

    carregar();
}

iniciar();
