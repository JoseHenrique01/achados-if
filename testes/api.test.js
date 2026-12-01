/* =========================================================================
   TESTES AUTOMÁTICOS DA API  -  rodar com:  npm test
   Usa um banco temporário, então não mexe no banco real.
   ========================================================================= */

const { test, before, after } = require('node:test');
const assert = require('node:assert');
const path = require('node:path');
const os = require('node:os');
const fs = require('node:fs');

const arquivoBanco = path.join(os.tmpdir(), 'achados-teste-' + Date.now() + '.db');
process.env.BANCO = arquivoBanco;
const app = require('../servidor/servidor');

let servidor, base;

before(async function () {
    servidor = app.listen(0);
    await new Promise(function (ok) { servidor.on('listening', ok); });
    base = 'http://localhost:' + servidor.address().port + '/api';
});

after(function () {
    servidor.close();
    try { fs.unlinkSync(arquivoBanco); } catch (e) { /* arquivo pode estar em uso no Windows */ }
});

async function chamar(metodo, rota, corpo, token) {
    const headers = { 'Content-Type': 'application/json' };
    if (token) headers.Authorization = 'Bearer ' + token;
    const r = await fetch(base + rota, { method: metodo, headers: headers, body: corpo ? JSON.stringify(corpo) : undefined });
    return { status: r.status, dados: await r.json() };
}

const novoUsuario = { nome: 'Maria Teste', matricula: '2025000001', email: 'maria@if.edu.br', senha: 'senhaforte' };
const novoItem = { titulo: 'Guarda-chuva preto', situacao: 'perdido', categoria: 'Outros', local: 'Bloco A', data: '2026-11-20', descricao: 'Guarda-chuva grande com cabo de madeira.' };
let tokenMaria, tokenAluno, idItem;

/* ---------- Cadastro ---------- */
test('Cadastro com dados válidos -> 201 e token', async function () {
    const r = await chamar('POST', '/cadastro', novoUsuario);
    assert.strictEqual(r.status, 201);
    assert.ok(r.dados.token);
    assert.strictEqual(r.dados.usuario.senha_hash, undefined);   // nunca expõe a senha
    tokenMaria = r.dados.token;
});

test('Cadastro com e-mail inválido -> 400', async function () {
    const r = await chamar('POST', '/cadastro', { ...novoUsuario, email: 'maria-arroba-if' });
    assert.strictEqual(r.status, 400);
    assert.match(r.dados.erro, /E-mail inválido/);
});

test('Cadastro com campos vazios -> 400', async function () {
    const r = await chamar('POST', '/cadastro', { nome: '', matricula: '', email: '', senha: '' });
    assert.strictEqual(r.status, 400);
});

test('Cadastro com e-mail duplicado -> 409', async function () {
    const r = await chamar('POST', '/cadastro', novoUsuario);
    assert.strictEqual(r.status, 409);
});

test('Cadastro com senha curta -> 400', async function () {
    const r = await chamar('POST', '/cadastro', { ...novoUsuario, email: 'outro@if.edu.br', senha: '123' });
    assert.strictEqual(r.status, 400);
});

/* ---------- Login ---------- */
test('Login com senha correta -> 200 (acesso permitido)', async function () {
    const r = await chamar('POST', '/login', { email: 'aluno@if.edu.br', senha: '12345678' });
    assert.strictEqual(r.status, 200);
    tokenAluno = r.dados.token;
});

test('Login com senha incorreta -> 401 (acesso negado)', async function () {
    const r = await chamar('POST', '/login', { email: 'aluno@if.edu.br', senha: 'errada123' });
    assert.strictEqual(r.status, 401);
});

test('Acesso sem token -> 401', async function () {
    const r = await chamar('GET', '/itens');
    assert.strictEqual(r.status, 401);
});

/* ---------- CRUD de itens ---------- */
test('Listar itens (Read) -> catálogo com os exemplos', async function () {
    const r = await chamar('GET', '/itens', null, tokenMaria);
    assert.strictEqual(r.status, 200);
    assert.ok(r.dados.length >= 10);
});

test('Cadastrar item (Create) -> 201', async function () {
    const r = await chamar('POST', '/itens', novoItem, tokenMaria);
    assert.strictEqual(r.status, 201);
    idItem = r.dados.id;
});

test('Cadastrar item com campos vazios -> 400', async function () {
    const r = await chamar('POST', '/itens', { ...novoItem, titulo: '' }, tokenMaria);
    assert.strictEqual(r.status, 400);
});

test('Atualizar item próprio (Update) -> 200', async function () {
    const r = await chamar('PUT', '/itens/' + idItem, { titulo: 'Guarda-chuva azul', devolvido: true }, tokenMaria);
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.dados.titulo, 'Guarda-chuva azul');
    assert.strictEqual(r.dados.devolvido, true);
});

test('Atualizar item de outro usuário -> 403', async function () {
    const r = await chamar('PUT', '/itens/' + idItem, { titulo: 'Hackeado' }, tokenAluno);
    assert.strictEqual(r.status, 403);
});

test('Consultar item inexistente -> 404', async function () {
    const r = await chamar('GET', '/itens/999999', null, tokenMaria);
    assert.strictEqual(r.status, 404);
});

test('Excluir item com ID existente (Delete) -> 200', async function () {
    const r = await chamar('DELETE', '/itens/' + idItem, null, tokenMaria);
    assert.strictEqual(r.status, 200);
    const depois = await chamar('GET', '/itens/' + idItem, null, tokenMaria);
    assert.strictEqual(depois.status, 404);
});

test('Excluir item inexistente -> 404', async function () {
    const r = await chamar('DELETE', '/itens/999999', null, tokenMaria);
    assert.strictEqual(r.status, 404);
});

test('Logout invalida o token -> 401 depois', async function () {
    await chamar('POST', '/logout', null, tokenMaria);
    const r = await chamar('GET', '/eu', null, tokenMaria);
    assert.strictEqual(r.status, 401);
});
