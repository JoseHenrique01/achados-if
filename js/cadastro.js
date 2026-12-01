/* =========================================================================
   CRIAR CONTA - valida os campos, envia ao servidor e já faz o login
   ========================================================================= */

const formCadastro = document.querySelector('form');

formCadastro.addEventListener('submit', async function (evento) {
    evento.preventDefault();

    // 1. Pega os valores digitados
    const nome = document.getElementById('nome').value.trim();
    const matricula = document.getElementById('matricula').value.trim();
    const email = document.getElementById('email').value.trim().toLowerCase();
    const senha = document.getElementById('senha').value;
    const confirmar = document.getElementById('confirmar-senha').value;
    const aceitouTermos = document.getElementById('termos').checked;

    // 2. Valida no front-end. No primeiro erro, avisa e para (return).
    //    O servidor repete as mesmas validações (nunca confiar só no navegador).
    if (nome === '' || matricula === '' || email === '' || senha === '') {
        alert('Preencha todos os campos.');
        return;
    }

    if (!emailValido(email)) {
        alert('Digite um e-mail válido.');
        return;
    }

    if (!email.includes('@if')) {
        alert('Use seu e-mail institucional (@if...).');
        return;
    }

    if (senha.length < 8) {
        alert('A senha precisa ter no mínimo 8 caracteres.');
        return;
    }

    if (senha !== confirmar) {
        alert('As senhas não são iguais.');
        return;
    }

    if (!aceitouTermos) {
        alert('Você precisa aceitar os Termos de Uso.');
        return;
    }

    // 3. Envia para o servidor (ele confere e-mail duplicado e salva no banco)
    try {
        const resposta = await api('POST', '/cadastro', { nome: nome, matricula: matricula, email: email, senha: senha });
        entrar(resposta.token);
        alert('Conta criada com sucesso!');
        window.location.href = 'inicio.html';
    } catch (e) {
        alert(e.message);   // ex.: "Já existe uma conta com esse e-mail."
    }
});

ativarMostrarSenha();
