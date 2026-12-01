/* =========================================================================
   CADASTRAR ITEM - cria um item novo (POST) ou edita um existente (PUT)
   -------------------------------------------------------------------------
   cadastrar-item.html        -> cadastra um item novo
   cadastrar-item.html?id=9   -> edita o item 9 (vem do botão "Editar")
   ========================================================================= */

const formItem = document.getElementById('form-item');
const campoFoto = document.getElementById('foto');
const textoFoto = document.getElementById('texto-foto');

const idEditando = pegarIdDaUrl();   // null quando é um cadastro novo
let fotoEscolhida = '';              // a foto vira um texto (base64) e vai junto no JSON


/* ---------- Início: confere login e, no modo edição, preenche o formulário ---------- */
async function iniciar() {
    let usuario;
    try {
        usuario = await exigirLogin();
    } catch (e) {
        return;
    }

    if (idEditando === null) return;

    try {
        const item = await api('GET', '/itens/' + idEditando);

        // Só o dono pode editar (o servidor também bloqueia, com erro 403)
        if (item.usuarioId !== usuario.id) {
            alert('Você só pode editar itens cadastrados por você.');
            window.location.href = 'meus-itens.html';
            return;
        }

        document.getElementById('titulo-pagina').textContent = 'Editar item';
        document.querySelector('input[value="' + item.situacao + '"]').checked = true;
        document.getElementById('titulo').value = item.titulo;
        document.getElementById('categoria').value = item.categoria;
        document.getElementById('data').value = item.data;
        document.getElementById('local').value = item.local;
        document.getElementById('descricao').value = item.descricao;

        fotoEscolhida = item.foto;
        if (fotoEscolhida) textoFoto.textContent = 'Foto atual mantida. Escolha outra para trocar.';
    } catch (e) {
        alert(e.message);
        window.location.href = 'meus-itens.html';
    }
}


/* ---------- Foto: lê o arquivo escolhido ---------- */
campoFoto.addEventListener('change', function () {
    const arquivo = campoFoto.files[0];
    if (!arquivo) return;

    if (!arquivo.type.startsWith('image/')) {
        alert('Escolha um arquivo de imagem.');
        campoFoto.value = '';
        return;
    }

    if (arquivo.size > 2 * 1024 * 1024) {
        alert('A foto precisa ter no máximo 2MB.');
        campoFoto.value = '';
        return;
    }

    // FileReader lê o arquivo e entrega como texto "data:image/jpeg;base64,..."
    const leitor = new FileReader();
    leitor.onload = function () {
        fotoEscolhida = leitor.result;
        textoFoto.textContent = 'Foto selecionada: ' + arquivo.name;
    };
    leitor.readAsDataURL(arquivo);
});


/* ---------- Salvar ---------- */
formItem.addEventListener('submit', async function (evento) {
    evento.preventDefault();

    const situacaoMarcada = document.querySelector('input[name="situacao"]:checked');

    const dados = {
        situacao: situacaoMarcada ? situacaoMarcada.value : '',
        titulo: document.getElementById('titulo').value.trim(),
        categoria: document.getElementById('categoria').value,
        data: document.getElementById('data').value,
        local: document.getElementById('local').value.trim(),
        descricao: document.getElementById('descricao').value.trim(),
        foto: fotoEscolhida
    };

    if (dados.situacao === '' || dados.titulo === '' || dados.categoria === '' ||
        dados.data === '' || dados.local === '' || dados.descricao === '') {
        alert('Preencha todos os campos obrigatórios (*).');
        return;
    }

    try {
        if (idEditando === null) {
            await api('POST', '/itens', dados);
            alert('Item cadastrado com sucesso!');
        } else {
            await api('PUT', '/itens/' + idEditando, dados);
            alert('Item atualizado com sucesso!');
        }
        window.location.href = 'meus-itens.html';
    } catch (e) {
        alert(e.message);
    }
});

iniciar();
