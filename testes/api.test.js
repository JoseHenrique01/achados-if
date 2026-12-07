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

/* ---------- Reivindicação + CAENS ---------- */
let tokenServidora, tokenCaens, tokenMaria2, idPedidoAluno, idPedidoMaria;

test('Logins da servidora, da CAENS e da Maria', async function () {
    tokenServidora = (await chamar('POST', '/login', { email: 'servidor@if.edu.br', senha: '12345678' })).dados.token;
    const caens = await chamar('POST', '/login', { email: 'caens@if.edu.br', senha: '12345678' });
    assert.strictEqual(caens.dados.usuario.perfil, 'caens');
    tokenCaens = caens.dados.token;
    tokenMaria2 = (await chamar('POST', '/login', { email: 'maria@if.edu.br', senha: 'senhaforte' })).dados.token;
});

test('Reivindicar o próprio item -> 403', async function () {
    const r = await chamar('POST', '/itens/1/reivindicacoes', { mensagem: 'É minha calculadora, tem adesivo.' }, tokenServidora);
    assert.strictEqual(r.status, 403);
});

test('Reivindicar com mensagem vazia -> 400', async function () {
    const r = await chamar('POST', '/itens/1/reivindicacoes', { mensagem: '' }, tokenAluno);
    assert.strictEqual(r.status, 400);
});

test('Reivindicar item de outra pessoa -> 201 pendente e item "em análise"', async function () {
    const r = await chamar('POST', '/itens/1/reivindicacoes', { mensagem: 'É minha: tem adesivo de Edificações na tampa.' }, tokenAluno);
    assert.strictEqual(r.status, 201);
    assert.strictEqual(r.dados.status, 'pendente');
    idPedidoAluno = r.dados.id;
    const item = await chamar('GET', '/itens/1', null, tokenAluno);
    assert.strictEqual(item.dados.pendentes, 1);
});

test('Reivindicação duplicada -> 409', async function () {
    const r = await chamar('POST', '/itens/1/reivindicacoes', { mensagem: 'De novo, é minha calculadora.' }, tokenAluno);
    assert.strictEqual(r.status, 409);
});

test('Usuário comum no painel da CAENS -> 403', async function () {
    const r = await chamar('GET', '/caens/reivindicacoes', null, tokenAluno);
    assert.strictEqual(r.status, 403);
});

test('CAENS vê as pendentes', async function () {
    const pedidoMaria = await chamar('POST', '/itens/1/reivindicacoes', { mensagem: 'Acho que é minha, é preta.' }, tokenMaria2);
    idPedidoMaria = pedidoMaria.dados.id;
    const r = await chamar('GET', '/caens/reivindicacoes?status=pendente', null, tokenCaens);
    assert.strictEqual(r.status, 200);
    assert.ok(r.dados.some(function (p) { return p.id === idPedidoAluno; }));
});

test('Entregar sem aprovar -> 400', async function () {
    const r = await chamar('PUT', '/caens/reivindicacoes/' + idPedidoAluno, { acao: 'entregar' }, tokenCaens);
    assert.strictEqual(r.status, 400);
});

test('Recusar sem motivo -> 400', async function () {
    const r = await chamar('PUT', '/caens/reivindicacoes/' + idPedidoMaria, { acao: 'recusar' }, tokenCaens);
    assert.strictEqual(r.status, 400);
});

test('CAENS aprova -> solicitante vê "aprovada"', async function () {
    const r = await chamar('PUT', '/caens/reivindicacoes/' + idPedidoAluno, { acao: 'aprovar' }, tokenCaens);
    assert.strictEqual(r.status, 200);
    const minhas = await chamar('GET', '/reivindicacoes/minhas', null, tokenAluno);
    assert.strictEqual(minhas.dados.find(function (p) { return p.id === idPedidoAluno; }).status, 'aprovada');
});

test('CAENS confirma entrega -> item devolvido e outros pedidos recusados', async function () {
    const r = await chamar('PUT', '/caens/reivindicacoes/' + idPedidoAluno, { acao: 'entregar' }, tokenCaens);
    assert.strictEqual(r.status, 200);
    assert.strictEqual(r.dados.status, 'entregue');
    const item = await chamar('GET', '/itens/1', null, tokenAluno);
    assert.strictEqual(item.dados.devolvido, true);
    const daMaria = await chamar('GET', '/reivindicacoes/minhas', null, tokenMaria2);
    assert.strictEqual(daMaria.dados.find(function (p) { return p.id === idPedidoMaria; }).status, 'recusada');
});

test('Reivindicar item já devolvido -> 400', async function () {
    const r = await chamar('POST', '/itens/1/reivindicacoes', { mensagem: 'Quero essa calculadora também.' }, tokenMaria2);
    assert.strictEqual(r.status, 400);
});
