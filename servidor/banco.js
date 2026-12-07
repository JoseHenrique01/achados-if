/* =========================================================================
   BANCO DE DADOS - SQLite (módulo nativo do Node: node:sqlite)
   -------------------------------------------------------------------------
   Cria as tabelas na primeira execução e preenche com dados de exemplo.
   O arquivo do banco fica em banco/achados.db (ou no caminho da variável
   de ambiente BANCO, usada pelos testes).
   ========================================================================= */

const path = require('node:path');
const crypto = require('node:crypto');
let DatabaseSync;
try {
    ({ DatabaseSync } = require('node:sqlite'));
} catch (e) {
    console.error('\nERRO: este projeto precisa do Node.js 22.13 ou mais novo (versão atual: ' + process.version + ').');
    console.error('Baixe a versão LTS em https://nodejs.org e rode "npm start" de novo.\n');
    process.exit(1);
}

const caminho = process.env.BANCO || path.join(__dirname, '..', 'banco', 'achados.db');
const db = new DatabaseSync(caminho);

db.exec('PRAGMA foreign_keys = ON');

/* ---------- Tabelas ---------- */
db.exec(`
    CREATE TABLE IF NOT EXISTS usuarios (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        nome        TEXT NOT NULL,
        matricula   TEXT NOT NULL,
        email       TEXT NOT NULL UNIQUE,
        senha_hash  TEXT NOT NULL,
        criado_em   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS itens (
        id          INTEGER PRIMARY KEY AUTOINCREMENT,
        titulo      TEXT NOT NULL,
        situacao    TEXT NOT NULL CHECK (situacao IN ('perdido', 'encontrado')),
        categoria   TEXT NOT NULL,
        local       TEXT NOT NULL,
        data        TEXT NOT NULL,
        descricao   TEXT NOT NULL,
        foto        TEXT NOT NULL DEFAULT '',
        devolvido   INTEGER NOT NULL DEFAULT 0,
        usuario_id  INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        criado_em   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    CREATE TABLE IF NOT EXISTS sessoes (
        token       TEXT PRIMARY KEY,
        usuario_id  INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        criado_em   TEXT NOT NULL DEFAULT (datetime('now'))
    );

    -- Pedidos de "é meu" / "encontrei" que a CAENS analisa
    CREATE TABLE IF NOT EXISTS reivindicacoes (
        id            INTEGER PRIMARY KEY AUTOINCREMENT,
        item_id       INTEGER NOT NULL REFERENCES itens(id) ON DELETE CASCADE,
        usuario_id    INTEGER NOT NULL REFERENCES usuarios(id) ON DELETE CASCADE,
        tipo          TEXT NOT NULL CHECK (tipo IN ('dono', 'encontrei')),
        mensagem      TEXT NOT NULL,
        status        TEXT NOT NULL DEFAULT 'pendente' CHECK (status IN ('pendente', 'aprovada', 'recusada', 'entregue')),
        resposta      TEXT NOT NULL DEFAULT '',
        criado_em     TEXT NOT NULL DEFAULT (datetime('now', 'localtime')),
        atualizado_em TEXT NOT NULL DEFAULT (datetime('now', 'localtime'))
    );
`);

// Perfil do usuário: 'usuario' (aluno/servidor) ou 'caens' (Central de Achados).
// Bancos criados antes desta versão não têm a coluna, então ela é adicionada.
const colunas = db.prepare('PRAGMA table_info(usuarios)').all().map(function (c) { return c.name; });
if (!colunas.includes('perfil')) {
    db.exec("ALTER TABLE usuarios ADD COLUMN perfil TEXT NOT NULL DEFAULT 'usuario' CHECK (perfil IN ('usuario', 'caens'))");
}


/* ---------- Senhas (hash com scrypt + salt aleatório) ---------- */

// Guarda "salt:hash". Nunca guardamos a senha em texto puro.
function gerarHash(senha) {
    const salt = crypto.randomBytes(16).toString('hex');
    const hash = crypto.scryptSync(senha, salt, 64).toString('hex');
    return salt + ':' + hash;
}

function conferirSenha(senha, guardado) {
    const [salt, hash] = guardado.split(':');
    const teste = crypto.scryptSync(senha, salt, 64);
    return crypto.timingSafeEqual(teste, Buffer.from(hash, 'hex'));
}


/* ---------- Dados de exemplo (só se o banco estiver vazio) ---------- */
const totalUsuarios = db.prepare('SELECT COUNT(*) AS total FROM usuarios').get().total;

if (totalUsuarios === 0) {
    const inserirUsuario = db.prepare('INSERT INTO usuarios (nome, matricula, email, senha_hash) VALUES (?, ?, ?, ?)');
    const servidora = inserirUsuario.run('Profª. Helena Souza', 'SIAPE1234567', 'servidor@if.edu.br', gerarHash('12345678')).lastInsertRowid;
    const aluno = inserirUsuario.run('Aluno Demonstração', '2024101100123', 'aluno@if.edu.br', gerarHash('12345678')).lastInsertRowid;

    const inserirItem = db.prepare(`
        INSERT INTO itens (titulo, situacao, categoria, local, data, descricao, foto, devolvido, usuario_id)
        VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)
    `);

    const exemplos = [
        ['Calculadora Científica Casio', 'encontrado', 'Eletrônicos', 'Bloco B, Sala 12', '2026-10-18', 'Aparelho preto com tampa protetora e adesivo pequeno do curso de Edificações.', 'imagens/calculadora.jpg', 0, servidora],
        ['Mochila preta Dell', 'perdido', 'Outros', 'Laboratório de Informática 3', '2026-10-14', 'Contém cadernos pautados do 4º período e um carregador de notebook.', 'imagens/mochila.jpg', 0, servidora],
        ['Cartão do Estudante / SUAP', 'encontrado', 'Documentos', 'Refeitório Estudantil', '2026-10-17', 'Identificação estudantil de matrícula com iniciais M. S. Henrique.', 'imagens/cartao-estudante.jpg', 0, servidora],
        ['Garrafa Térmica Stanley', 'perdido', 'Outros', 'Pátio Central / Cantina', '2026-10-15', 'Garrafa verde oliva com pequeno amassado na base. Esquecida durante o intervalo.', 'imagens/garrafa-stanley.jpg', 0, servidora],
        ['Fone de ouvido Bluetooth', 'encontrado', 'Eletrônicos', 'Biblioteca Central - Piso 2', '2026-10-18', 'Estojo carregador branco com fones intra-auriculares. Deixado sobre uma mesa.', 'imagens/fone.jpg', 0, servidora],
        ['Moletom Canguru Cinza', 'perdido', 'Roupas', 'Quadra Poliesportiva', '2026-10-12', 'Casaco com capuz cinza mescla com o emblema do Instituto Federal.', 'imagens/moletom.jpg', 0, servidora],
        ['Chaveiro com chave de armário', 'encontrado', 'Outros', 'Vestiário Masculino / Quadra', '2026-10-17', 'Duas chaves pequenas tipo Yale com tag plástico vermelho numerado.', 'imagens/chaveiro.jpg', 0, servidora],
        ['Estojo Azul Faber-Castell', 'encontrado', 'Material escolar', 'Auditório Principal', '2026-10-17', 'Estojo de tecido azul marinho com canetas esferográficas e marcadores.', 'imagens/estojo.jpg', 0, servidora],
        ['Carregador de celular', 'perdido', 'Eletrônicos', 'Laboratório de Informática 3', '2026-10-10', 'Carregador rápido USB-C preto Samsung esquecido conectado na tomada.', 'imagens/carregador.jpg', 0, aluno],
        ['Caderno de Algoritmos', 'encontrado', 'Material escolar', 'Biblioteca Central - Sala de Estudos', '2026-10-08', 'Caderno capa dura 10 matérias com anotações de Estrutura de Dados.', 'imagens/caderno.jpg', 0, aluno],
        ['Garrafa térmica azul', 'encontrado', 'Outros', 'Pátio Central / Cantina', '2026-10-05', 'Garrafa de inox térmica azul escuro com alça na tampa, capacidade de 750ml.', 'imagens/garrafa-azul.jpg', 1, aluno]
    ];

    exemplos.forEach(function (item) {
        inserirItem.run(...item);
    });

    // Uma solicitação pendente de exemplo: a servidora diz que o Caderno (item 10, do aluno) é dela
    db.prepare("INSERT INTO reivindicacoes (item_id, usuario_id, tipo, mensagem) VALUES (?, ?, 'dono', ?)")
        .run(10, servidora, 'É meu caderno: tem meu nome escrito na contracapa e um marcador amarelo na página de grafos.');
}

// Conta da CAENS (criada também em bancos antigos que ainda não a têm)
const temCaens = db.prepare("SELECT id FROM usuarios WHERE email = 'caens@if.edu.br'").get();
if (!temCaens) {
    db.prepare("INSERT INTO usuarios (nome, matricula, email, senha_hash, perfil) VALUES (?, ?, ?, ?, 'caens')")
        .run('CAENS - Central de Achados', 'CAENS', 'caens@if.edu.br', gerarHash('12345678'));
}

module.exports = { db, gerarHash, conferirSenha };
