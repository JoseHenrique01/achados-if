/* =========================================================================
   LOGIN - valida os campos e pede ao servidor um token de acesso
   ========================================================================= */

// Se já tem token, nem precisa ver o login
if (localStorage.getItem('token') !== null) {
    window.location.href = 'inicio.html';
}

const formLogin = document.querySelector('form');

formLogin.addEventListener('submit', async function (evento) {
    evento.preventDefault();   // impede o formulário de trocar de página sozinho

    const email = document.getElementById('email').value.trim().toLowerCase();
    const senha = document.getElementById('senha').value;

    // Validação no front-end (o servidor também valida)
    if (email === '' || senha === '') {
        alert('Preencha o e-mail e a senha.');
        return;
    }

    if (!emailValido(email)) {
        alert('Digite um e-mail válido.');
        return;
    }

    try {
        const resposta = await api('POST', '/login', { email: email, senha: senha });
        entrar(resposta.token);
        window.location.href = 'inicio.html';
    } catch (e) {
        alert(e.message);   // ex.: "E-mail ou senha incorretos."
    }
});

ativarMostrarSenha();
