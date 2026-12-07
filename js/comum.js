/* =========================================================================
   ACHADOS IF - Código compartilhado por TODAS as páginas
   -------------------------------------------------------------------------
   Os dados ficam no banco SQLite do servidor. O front-end conversa com
   ele pela API (fetch em /api/...). No navegador guardamos só o TOKEN
   de login (localStorage), que vai em todas as requisições.
   ========================================================================= */

// Imagem mostrada quando o item não tem foto
const FOTO_PADRAO = 'imagens/sem-foto.svg';


/* ---------- Comunicação com o back-end (API) ----------
   Todas as páginas usam esta função para falar com o servidor.
   Ela envia o token de login no cabeçalho e devolve a resposta em objeto.
   Se o servidor responder com erro, lança um Error com a mensagem dele. */
async function api(metodo, rota, corpo) {
    const opcoes = { method: metodo, headers: {} };

    const token = localStorage.getItem('token');
    if (token) opcoes.headers['Authorization'] = 'Bearer ' + token;

    if (corpo !== undefined) {
        opcoes.headers['Content-Type'] = 'application/json';
        opcoes.body = JSON.stringify(corpo);
    }

    let resposta;
    try {
        resposta = await fetch('/api' + rota, opcoes);
    } catch (e) {
        throw new Error('Não foi possível conectar ao servidor. Verifique se ele está rodando (npm start).');
    }

    const dados = await resposta.json().catch(function () { return {}; });

    // Token inválido ou expirado em página interna: volta para o login
    if (resposta.status === 401 && token) {
        localStorage.removeItem('token');
        window.location.href = 'login.html';
    }

    if (!resposta.ok) throw new Error(dados.erro || 'Erro inesperado.');
    return dados;
}


/* ---------- Usuário logado ---------- */

function entrar(token) {
    localStorage.setItem('token', token);
}

async function sair(evento) {
    if (evento) evento.preventDefault();
    try { await api('POST', '/logout'); } catch (e) { /* já estava deslogado */ }
    localStorage.removeItem('token');
    window.location.href = 'login.html';
}

// Chamada no início das páginas internas: sem login, volta para o login.
// Também preenche o cabeçalho com os dados do usuário e ativa o botão "Sair".
async function exigirLogin() {
    if (!localStorage.getItem('token')) {
        window.location.href = 'login.html';
        throw new Error('Sem login');
    }

    const usuario = await api('GET', '/eu');

    // Avatar com as iniciais do nome ("Aluno Demonstração" -> "AD")
    const avatar = document.querySelector('.usuario-avatar');
    if (avatar) {
        const partes = usuario.nome.split(' ');
        const ultima = partes[partes.length - 1];
        const iniciais = partes.length > 1 ? partes[0][0] + ultima[0] : partes[0].slice(0, 2);
        avatar.textContent = iniciais.toUpperCase();
    }

    // Troca "Campus Central - Aluno" pelo nome de quem está logado
    const campus = document.querySelector('.usuario-campus');
    if (campus) {
        campus.innerHTML = '<span class="icone">school</span> ' + escaparHtml(usuario.nome);
    }

    // Variante do cabeçalho de "Meus itens" (nome em negrito)
    const nomeNegrito = document.querySelector('.usuario strong');
    if (nomeNegrito) nomeNegrito.textContent = usuario.nome;

    // O único link dentro de .usuario é o de "Sair"
    const linkSair = document.querySelector('.usuario a');
    if (linkSair) linkSair.addEventListener('click', sair);

    // Conta da CAENS: aparece o link do painel com o número de pedidos pendentes
    if (usuario.perfil === 'caens') {
        adicionarLinkCaens();
    }

    return usuario;
}

async function adicionarLinkCaens() {
    const menu = document.querySelector('.menu');
    if (!menu) return;

    const link = document.createElement('a');
    link.href = 'caens.html';
    link.innerHTML = '<span class="icone">admin_panel_settings</span> Painel CAENS';
    if (window.location.pathname.endsWith('caens.html')) {
        menu.querySelectorAll('a').forEach(function (a) { a.classList.remove('ativo'); });
        link.classList.add('ativo');
    }
    menu.appendChild(link);

    try {
        const pendentes = await api('GET', '/caens/reivindicacoes?status=pendente');
        if (pendentes.length > 0) {
            link.innerHTML += ' <span class="menu-contador">' + pendentes.length + '</span>';
        }
    } catch (e) { /* sem contador */ }
}


/* ---------- Funções de ajuda ---------- */

// Evita que texto digitado por usuários vire HTML (proteção contra XSS)
function escaparHtml(valor) {
    return String(valor)
        .replace(/&/g, '&amp;')
        .replace(/</g, '&lt;')
        .replace(/>/g, '&gt;')
        .replace(/"/g, '&quot;')
        .replace(/'/g, '&#39;');
}

// Validação simples de formato de e-mail (o servidor valida de novo)
function emailValido(email) {
    return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email);
}

// "2026-10-18" -> "18/10/2026"
function formatarData(dataIso) {
    const partes = dataIso.split('-');   // ["2026", "10", "18"]
    return partes[2] + '/' + partes[1] + '/' + partes[0];
}

// Pega o "id" do endereço. Ex.: detalhes.html?id=3 -> 3
function pegarIdDaUrl() {
    const parametros = new URLSearchParams(window.location.search);
    const id = parametros.get('id');     // texto "3" ou null
    return id === null ? null : Number(id);
}

// Etiqueta colorida de Perdido / Encontrado (classes que já existem no CSS)
function etiquetaSituacao(item) {
    if (item.situacao === 'perdido') {
        return '<span class="etiqueta etiqueta-perdido"><span class="icone">error</span> Perdido</span>';
    }
    return '<span class="etiqueta etiqueta-encontrado"><span class="icone">check_circle</span> Encontrado</span>';
}

// Etiqueta "Em análise na CAENS" para itens com solicitações em andamento
function etiquetaAnalise(item) {
    if (!item.pendentes || item.devolvido) return '';
    return '<span class="etiqueta etiqueta-analise"><span class="icone">hourglass_top</span> Em análise na CAENS</span>';
}

// Etiqueta do status de uma solicitação (reivindicação)
function etiquetaSolicitacao(status) {
    const tipos = {
        pendente: ['etiqueta-analise', 'hourglass_top', 'Aguardando CAENS'],
        aprovada: ['etiqueta-aprovada', 'thumb_up', 'Aprovada - retirar na Sala 104'],
        recusada: ['etiqueta-recusada', 'block', 'Recusada'],
        entregue: ['etiqueta-entregue', 'task_alt', 'Entregue']
    };
    const t = tipos[status];
    return '<span class="etiqueta ' + t[0] + '"><span class="icone">' + t[1] + '</span> ' + t[2] + '</span>';
}

// "2026-12-07 14:30:00" -> "07/12/2026 14:30"
function formatarDataHora(texto) {
    const [data, hora] = texto.split(' ');
    return formatarData(data) + (hora ? ' ' + hora.slice(0, 5) : '');
}

// Liga o ícone de "olho" dos campos de senha para mostrar/esconder o texto
function ativarMostrarSenha() {
    const olhos = document.querySelectorAll('.campo-caixa .icone');

    olhos.forEach(function (olho) {
        if (olho.textContent !== 'visibility') return;   // só os ícones de olho

        olho.style.cursor = 'pointer';
        olho.addEventListener('click', function () {
            const campo = olho.parentElement.querySelector('input');

            if (campo.type === 'password') {
                campo.type = 'text';
                olho.textContent = 'visibility_off';
            } else {
                campo.type = 'password';
                olho.textContent = 'visibility';
            }
        });
    });
}
