/* =========================================================================
   DETALHES - lê o id do endereço (detalhes.html?id=3) e busca o item na API
   ========================================================================= */

async function iniciar() {
    try {
        await exigirLogin();
    } catch (e) {
        return;
    }

    const id = pegarIdDaUrl();

    try {
        const item = await api('GET', '/itens/' + id);
        preencherPagina(item);
    } catch (e) {
        // Endereço sem id, ou id que não existe: volta para a lista
        alert(e.message);
        window.location.href = 'inicio.html';
    }
}


function preencherPagina(item) {
    const foto = item.foto || FOTO_PADRAO;

    document.title = item.titulo + ' - Achados IF';
    document.getElementById('detalhe-foto').src = foto;
    document.getElementById('detalhe-miniatura').src = foto;
    document.getElementById('detalhe-registro').textContent = 'ID Registro: #IF-' + item.id;

    document.getElementById('detalhe-situacao').innerHTML = etiquetaSituacao(item);
    document.getElementById('detalhe-categoria').textContent = item.categoria;
    document.getElementById('detalhe-estado').textContent = item.devolvido ? 'Devolvido' : 'Aguardando dono';

    document.getElementById('detalhe-titulo').textContent = item.titulo;
    document.getElementById('detalhe-descricao').textContent = item.descricao;
    document.getElementById('detalhe-categoria-caixa').textContent = item.categoria;
    document.getElementById('detalhe-local').textContent = item.local;
    document.getElementById('detalhe-data').textContent = formatarData(item.data);
    document.getElementById('detalhe-dono').textContent = item.nomeDono;

    // "Entrar em contato" abre o programa de e-mail já com o destinatário
    document.getElementById('botao-contato').href = 'mailto:' + item.emailDono + '?subject=' + encodeURIComponent('Achados IF - ' + item.titulo);

    // O texto do segundo botão depende da situação do item
    const botaoReivindicar = document.getElementById('botao-reivindicar');
    if (item.situacao === 'perdido') {
        botaoReivindicar.innerHTML = '<span class="icone">front_hand</span> Encontrei este item';
    }

    botaoReivindicar.addEventListener('click', function (evento) {
        evento.preventDefault();
        alert('Pedido registrado! Compareça à Central de Achados e Perdidos (Bloco Central, Sala 104) com um documento com foto.');
    });
}

iniciar();
