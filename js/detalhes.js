/* =========================================================================
   DETALHES - lê o id do endereço (detalhes.html?id=3), busca o item na API
   e permite reivindicar o item (o pedido vai para a CAENS analisar)
   ========================================================================= */

const modal = document.getElementById('modal-reivindicar');
const formReivindicar = document.getElementById('form-reivindicar');
const campoMensagem = document.getElementById('mensagem-reivindicacao');
const botaoReivindicar = document.getElementById('botao-reivindicar');

let itemAtual = null;

async function iniciar() {
    let usuario;
    try {
        usuario = await exigirLogin();
    } catch (e) {
        return;
    }

    try {
        itemAtual = await api('GET', '/itens/' + pegarIdDaUrl());
    } catch (e) {
        // Endereço sem id, ou id que não existe: volta para a lista
        alert(e.message);
        window.location.href = 'inicio.html';
        return;
    }

    preencherPagina(itemAtual);
    await configurarBotaoReivindicar(itemAtual, usuario);
}


function preencherPagina(item) {
    const foto = item.foto || FOTO_PADRAO;

    document.title = item.titulo + ' - Achados IF';
    document.getElementById('detalhe-foto').src = foto;
    document.getElementById('detalhe-miniatura').src = foto;
    document.getElementById('detalhe-registro').textContent = 'ID Registro: #IF-' + item.id;

    document.getElementById('detalhe-situacao').innerHTML = etiquetaSituacao(item) + ' ' + etiquetaAnalise(item);
    document.getElementById('detalhe-categoria').textContent = item.categoria;
    document.getElementById('detalhe-estado').textContent = item.devolvido ? 'Devolvido' : (item.pendentes ? 'Em análise na CAENS' : 'Aguardando dono');

    document.getElementById('detalhe-titulo').textContent = item.titulo;
    document.getElementById('detalhe-descricao').textContent = item.descricao;
    document.getElementById('detalhe-categoria-caixa').textContent = item.categoria;
    document.getElementById('detalhe-local').textContent = item.local;
    document.getElementById('detalhe-data').textContent = formatarData(item.data);
    document.getElementById('detalhe-dono').textContent = item.nomeDono;

    // "Entrar em contato" abre o programa de e-mail já com o destinatário
    document.getElementById('botao-contato').href = 'mailto:' + item.emailDono + '?subject=' + encodeURIComponent('Achados IF - ' + item.titulo);
}


/* ---------- O botão muda conforme a situação ----------
   - item meu                       -> "Editar item"
   - já pedi e está em andamento    -> desativado, "acompanhe em Meus itens"
   - item devolvido                 -> desativado
   - senão                          -> abre a janela de reivindicação        */
async function configurarBotaoReivindicar(item, usuario) {
    const perdido = item.situacao === 'perdido';

    if (item.usuarioId === usuario.id) {
        botaoReivindicar.innerHTML = '<span class="icone">edit</span> Editar meu item';
        botaoReivindicar.href = 'cadastrar-item.html?id=' + item.id;
        document.getElementById('botao-contato').style.display = 'none';
        return;
    }

    if (item.devolvido) {
        botaoReivindicar.innerHTML = '<span class="icone">task_alt</span> Item já devolvido';
        botaoReivindicar.classList.add('desativado');
        return;
    }

    const minhas = await api('GET', '/reivindicacoes/minhas');
    const emAndamento = minhas.find(function (r) {
        return r.itemId === item.id && (r.status === 'pendente' || r.status === 'aprovada');
    });

    if (emAndamento) {
        const texto = emAndamento.status === 'aprovada'
            ? 'Aprovado! Retire na Sala 104'
            : 'Solicitação enviada - aguardando CAENS';
        botaoReivindicar.innerHTML = '<span class="icone">hourglass_top</span> ' + texto;
        botaoReivindicar.href = 'meus-itens.html#solicitacoes';
        return;
    }

    if (perdido) {
        botaoReivindicar.innerHTML = '<span class="icone">front_hand</span> Encontrei este item';
        document.getElementById('modal-titulo').textContent = 'Encontrei este item';
        document.getElementById('modal-subtitulo').textContent = 'A CAENS vai avisar o dono e combinar a entrega.';
        campoMensagem.placeholder = 'Onde e quando você encontrou? Ele está com você ou já deixou na Sala 104?';
        document.getElementById('modal-dica').textContent = 'Mínimo de 10 caracteres. Se puder, leve o item até a CAENS (Sala 104).';
    }

    botaoReivindicar.addEventListener('click', function (evento) {
        evento.preventDefault();
        abrirModal();
    });
}


/* ---------- Janela de reivindicação ---------- */
function abrirModal() {
    modal.classList.add('aberto');
    campoMensagem.focus();
}

function fecharModal() {
    modal.classList.remove('aberto');
}

document.getElementById('fechar-modal').addEventListener('click', fecharModal);
document.getElementById('cancelar-modal').addEventListener('click', fecharModal);
modal.addEventListener('click', function (evento) {
    if (evento.target === modal) fecharModal();   // clique fora da janela
});

formReivindicar.addEventListener('submit', async function (evento) {
    evento.preventDefault();

    const mensagem = campoMensagem.value.trim();
    if (mensagem.length < 10) {
        alert('Descreva o item com pelo menos 10 caracteres para a CAENS conferir.');
        return;
    }

    try {
        await api('POST', '/itens/' + itemAtual.id + '/reivindicacoes', { mensagem: mensagem });
        fecharModal();
        alert('Solicitação enviada para a CAENS! Acompanhe o andamento em "Meus itens" > "Minhas solicitações".');
        window.location.reload();
    } catch (e) {
        alert(e.message);
    }
});

iniciar();
