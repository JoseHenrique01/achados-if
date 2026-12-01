/* =========================================================================
   SERVIDOR (BACK-END) - Express
   -------------------------------------------------------------------------
   - Serve as páginas do site (HTML, CSS, JS, imagens)
   - Oferece a API REST em /api/... que conversa com o banco SQLite
   Rodar:  npm start   ->   http://localhost:3000
   ========================================================================= */

const path = require('node:path');
const crypto = require('node:crypto');
const express = require('express');
const { db, gerarHash, conferirSenha } = require('./banco');

const app = express();
const PORTA = process.env.PORT || 3000;

app.use(express.json({ limit: '5mb' }));   // fotos chegam em base64 dentro do JSON

// Arquivos do site (só as pastas/arquivos públicos)
const raiz = path.join(__dirname, '..');
app.use('/css', express.static(path.join(raiz, 'css')));
app.use('/js', express.static(path.join(raiz, 'js')));
app.use('/imagens', express.static(path.join(raiz, 'imagens')));
app.get(['/', '/:pagina.html'], function (req, res) {
    const pagina = req.params.pagina || 'index';
    const permitidas = ['index', 'login', 'cadastro', 'inicio', 'detalhes', 'cadastrar-item', 'meus-itens'];
    if (!permitidas.includes(pagina)) return res.status(404).send('Página não encontrada');
    res.sendFile(path.join(raiz, pagina + '.html'));
});


/* ---------- Validações ---------- */
const REGEX_EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;
const SITUACOES = ['perdido', 'encontrado'];
const CATEGORIAS = ['Eletrônicos', 'Documentos', 'Roupas', 'Material escolar', 'Outros'];

function texto(valor) {
    return typeof valor === 'string' ? valor.trim() : '';
}

function erro(res, status, mensagem) {
    return res.status(status).json({ erro: mensagem });
}

// Dados públicos do usuário (nunca devolve o hash da senha)
function usuarioPublico(u) {
    return { id: u.id, nome: u.nome, matricula: u.matricula, email: u.email };
}

// Converte a linha do banco no formato que o front-end usa
function formatarItem(linha) {
    return {
        id: linha.id,
        titulo: linha.titulo,
        situacao: linha.situacao,
        categoria: linha.categoria,
        local: linha.local,
        data: linha.data,
        descricao: linha.descricao,
        foto: linha.foto,
        devolvido: linha.devolvido === 1,
        usuarioId: linha.usuario_id,
        nomeDono: linha.nome_dono,
        emailDono: linha.email_dono
    };
}

function criarSessao(usuarioId) {
    const token = crypto.randomBytes(32).toString('hex');
    db.prepare('INSERT INTO sessoes (token, usuario_id) VALUES (?, ?)').run(token, usuarioId);
    return token;
}


/* ---------- Autenticação: confere o token "Authorization: Bearer xxx" ---------- */
function exigirToken(req, res, next) {
    const cabecalho = req.headers.authorization || '';
    const token = cabecalho.startsWith('Bearer ') ? cabecalho.slice(7) : '';

    const usuario = token && db.prepare(`
        SELECT u.* FROM sessoes s JOIN usuarios u ON u.id = s.usuario_id WHERE s.token = ?
    `).get(token);

    if (!usuario) return erro(res, 401, 'Acesso não autorizado. Faça login novamente.');

    req.usuario = usuario;
    req.token = token;
    next();
}


/* ======================= USUÁRIOS / SESSÃO ======================= */

// CREATE usuário
app.post('/api/cadastro', function (req, res) {
    const nome = texto(req.body.nome);
    const matricula = texto(req.body.matricula);
    const email = texto(req.body.email).toLowerCase();
    const senha = typeof req.body.senha === 'string' ? req.body.senha : '';

    if (!nome || !matricula || !email || !senha) return erro(res, 400, 'Preencha todos os campos.');
    if (!REGEX_EMAIL.test(email)) return erro(res, 400, 'E-mail inválido.');
    if (!email.includes('@if')) return erro(res, 400, 'Use seu e-mail institucional (@if...).');
    if (senha.length < 8) return erro(res, 400, 'A senha precisa ter no mínimo 8 caracteres.');

    const existe = db.prepare('SELECT id FROM usuarios WHERE email = ?').get(email);
    if (existe) return erro(res, 409, 'Já existe uma conta com esse e-mail.');

    const resultado = db.prepare('INSERT INTO usuarios (nome, matricula, email, senha_hash) VALUES (?, ?, ?, ?)')
        .run(nome, matricula, email, gerarHash(senha));

    const usuario = db.prepare('SELECT * FROM usuarios WHERE id = ?').get(resultado.lastInsertRowid);
    res.status(201).json({ token: criarSessao(usuario.id), usuario: usuarioPublico(usuario) });
});

// Login
app.post('/api/login', function (req, res) {
    const email = texto(req.body.email).toLowerCase();
    const senha = typeof req.body.senha === 'string' ? req.body.senha : '';

    if (!email || !senha) return erro(res, 400, 'Informe e-mail e senha.');

    const usuario = db.prepare('SELECT * FROM usuarios WHERE email = ?').get(email);
    if (!usuario || !conferirSenha(senha, usuario.senha_hash)) {
        return erro(res, 401, 'E-mail ou senha incorretos.');
    }

    res.json({ token: criarSessao(usuario.id), usuario: usuarioPublico(usuario) });
});

// Logout: apaga o token do banco
app.post('/api/logout', exigirToken, function (req, res) {
    db.prepare('DELETE FROM sessoes WHERE token = ?').run(req.token);
    res.json({ ok: true });
});

// Quem está logado
app.get('/api/eu', exigirToken, function (req, res) {
    res.json(usuarioPublico(req.usuario));
});


/* ======================= ITENS (CRUD) ======================= */

const SELECT_ITENS = `
    SELECT i.*, u.nome AS nome_dono, u.email AS email_dono
    FROM itens i JOIN usuarios u ON u.id = i.usuario_id
`;

// Valida os campos do item. Devolve a mensagem de erro ou null.
function validarItem(d) {
    if (!d.titulo || !d.situacao || !d.categoria || !d.local || !d.data || !d.descricao) {
        return 'Preencha todos os campos obrigatórios (*).';
    }
    if (!SITUACOES.includes(d.situacao)) return 'Situação inválida.';
    if (!CATEGORIAS.includes(d.categoria)) return 'Categoria inválida.';
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.data)) return 'Data inválida.';
    if (d.foto && !d.foto.startsWith('data:image/') && !d.foto.startsWith('imagens/')) return 'Foto inválida.';
    return null;
}

function lerCorpoItem(body) {
    return {
        titulo: texto(body.titulo),
        situacao: texto(body.situacao),
        categoria: texto(body.categoria),
        local: texto(body.local),
        data: texto(body.data),
        descricao: texto(body.descricao),
        foto: typeof body.foto === 'string' ? body.foto : ''
    };
}

// Busca o item e confere se quem pede é o dono. Responde o erro se não for.
function itemDoUsuario(req, res) {
    const item = db.prepare('SELECT * FROM itens WHERE id = ?').get(Number(req.params.id));
    if (!item) { erro(res, 404, 'Item não encontrado.'); return null; }
    if (item.usuario_id !== req.usuario.id) { erro(res, 403, 'Você só pode alterar itens cadastrados por você.'); return null; }
    return item;
}

// READ - lista (catálogo: não devolvidos | ?meus=1: todos do usuário)
app.get('/api/itens', exigirToken, function (req, res) {
    const linhas = req.query.meus === '1'
        ? db.prepare(SELECT_ITENS + ' WHERE i.usuario_id = ? ORDER BY i.id DESC').all(req.usuario.id)
        : db.prepare(SELECT_ITENS + ' WHERE i.devolvido = 0 ORDER BY i.id DESC').all();
    res.json(linhas.map(formatarItem));
});

// READ - um item
app.get('/api/itens/:id', exigirToken, function (req, res) {
    const linha = db.prepare(SELECT_ITENS + ' WHERE i.id = ?').get(Number(req.params.id));
    if (!linha) return erro(res, 404, 'Item não encontrado.');
    res.json(formatarItem(linha));
});

// CREATE
app.post('/api/itens', exigirToken, function (req, res) {
    const d = lerCorpoItem(req.body);
    const problema = validarItem(d);
    if (problema) return erro(res, 400, problema);

    const resultado = db.prepare(`
        INSERT INTO itens (titulo, situacao, categoria, local, data, descricao, foto, usuario_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?)
    `).run(d.titulo, d.situacao, d.categoria, d.local, d.data, d.descricao, d.foto, req.usuario.id);

    const linha = db.prepare(SELECT_ITENS + ' WHERE i.id = ?').get(resultado.lastInsertRowid);
    res.status(201).json(formatarItem(linha));
});

// UPDATE - edita os dados ou só marca como devolvido ({ devolvido: true })
app.put('/api/itens/:id', exigirToken, function (req, res) {
    const item = itemDoUsuario(req, res);
    if (!item) return;

    // Junta o que veio com o que já existia (permite atualização parcial)
    const d = {
        titulo: texto(req.body.titulo ?? item.titulo),
        situacao: texto(req.body.situacao ?? item.situacao),
        categoria: texto(req.body.categoria ?? item.categoria),
        local: texto(req.body.local ?? item.local),
        data: texto(req.body.data ?? item.data),
        descricao: texto(req.body.descricao ?? item.descricao),
        foto: typeof req.body.foto === 'string' ? req.body.foto : item.foto
    };
    const devolvido = req.body.devolvido === undefined ? item.devolvido : (req.body.devolvido ? 1 : 0);

    const problema = validarItem(d);
    if (problema) return erro(res, 400, problema);

    db.prepare(`
        UPDATE itens SET titulo = ?, situacao = ?, categoria = ?, local = ?, data = ?, descricao = ?, foto = ?, devolvido = ?
        WHERE id = ?
    `).run(d.titulo, d.situacao, d.categoria, d.local, d.data, d.descricao, d.foto, devolvido, item.id);

    res.json(formatarItem(db.prepare(SELECT_ITENS + ' WHERE i.id = ?').get(item.id)));
});

// DELETE
app.delete('/api/itens/:id', exigirToken, function (req, res) {
    const item = itemDoUsuario(req, res);
    if (!item) return;

    db.prepare('DELETE FROM itens WHERE id = ?').run(item.id);
    res.json({ ok: true });
});


/* ---------- Erros inesperados (ex.: JSON malformado, foto grande demais) ---------- */
app.use(function (err, req, res, next) {
    if (err.type === 'entity.too.large') return erro(res, 413, 'Arquivo muito grande.');
    if (err.type === 'entity.parse.failed') return erro(res, 400, 'Dados inválidos.');
    console.error(err);
    erro(res, 500, 'Erro interno no servidor.');
});


if (require.main === module) {
    app.listen(PORTA, function () {
        console.log('Achados IF rodando em http://localhost:' + PORTA);
    });
}

module.exports = app;
