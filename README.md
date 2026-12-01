# Achados IF

Sistema web de **achados e perdidos** do Instituto Federal. Alunos e servidores publicam objetos perdidos ou encontrados no campus, consultam o catálogo e combinam a devolução.

Projeto da disciplina **Programação Web** (ADS, turma 2025). Etapa final: front-end + back-end + banco de dados.

---

## 1. Problema
Hoje, quando alguém perde ou encontra um objeto no campus, o aviso circula em grupos de WhatsApp ou fica num papel na portaria. A informação se perde, não dá para pesquisar e o dono raramente fica sabendo.

## 2. Solução
Um site único, com login institucional, que:
- reúne todos os itens **perdidos** e **encontrados** num catálogo com busca e filtros (situação e categoria);
- deixa cada usuário **cadastrar, editar, marcar como devolvido e excluir** os itens que publicou;
- mostra os detalhes de cada item (local, data, foto, quem cadastrou) com um botão para entrar em contato.

## 3. Tecnologias
| Camada | Tecnologia |
|---|---|
| Front-end | HTML5, CSS3 (responsivo, sem framework), JavaScript puro (`fetch`) |
| Back-end | Node.js 22 + Express (API REST) |
| Banco de dados | SQLite (módulo nativo `node:sqlite`), arquivo `banco/achados.db` |
| Segurança | Hash de senha com `scrypt` + salt, token de sessão aleatório no cabeçalho `Authorization: Bearer` |
| Testes | `node:test` (testes automáticos da API) |

Arquitetura: **usuário → front-end (HTML + CSS + JS) → servidor Express (/api) → banco SQLite**

---

## Como rodar

Pré-requisito: [Node.js](https://nodejs.org) 22.13 ou mais novo.

```bash
npm install     # instala o Express
npm start       # sobe o servidor
```

Abra **http://localhost:3000** no navegador.

> ⚠️ Não abra os arquivos `.html` com duplo clique: as páginas precisam do servidor (`npm start`) para acessar o banco de dados.

Na primeira execução o banco é criado sozinho, já com dados de exemplo:

| Usuário | E-mail | Senha |
|---|---|---|
| Aluno Demonstração | `aluno@if.edu.br` | `12345678` |
| Profª. Helena Souza | `servidor@if.edu.br` | `12345678` |

Para rodar os testes automáticos: `npm test`

Para zerar o banco, apague o arquivo `banco/achados.db` e rode `npm start` de novo.

---

## Estrutura de pastas
```
achados-if/
├── *.html              páginas (login, cadastro, inicio, detalhes, cadastrar-item, meus-itens)
├── css/                estilos (global.css + um arquivo por página)
├── js/                 scripts do front-end (comum.js tem a função api() usada por todos)
├── imagens/            fotos dos itens de exemplo
├── servidor/
│   ├── servidor.js     servidor Express + rotas da API
│   └── banco.js        conexão SQLite, criação das tabelas, hash de senha e dados iniciais
├── banco/              onde o arquivo achados.db é criado
└── testes/api.test.js  testes automáticos
```

---

## Banco de dados

### Modelo conceitual
- Um **usuário** cadastra vários **itens**. Cada item pertence a um único usuário.
- Um **usuário** pode ter várias **sessões** (um login em cada aparelho). Cada sessão pertence a um usuário.

### DER
```mermaid
erDiagram
    USUARIOS ||--o{ ITENS : "cadastra"
    USUARIOS ||--o{ SESSOES : "possui"

    USUARIOS {
        INTEGER id PK
        TEXT nome
        TEXT matricula
        TEXT email UK
        TEXT senha_hash
        TEXT criado_em
    }
    ITENS {
        INTEGER id PK
        TEXT titulo
        TEXT situacao "perdido | encontrado"
        TEXT categoria
        TEXT local
        TEXT data
        TEXT descricao
        TEXT foto
        INTEGER devolvido "0 | 1"
        INTEGER usuario_id FK
        TEXT criado_em
    }
    SESSOES {
        TEXT token PK
        INTEGER usuario_id FK
        TEXT criado_em
    }
```

### Modelo lógico
- **usuarios** (<u>id</u>, nome, matricula, email *único*, senha_hash, criado_em)
- **itens** (<u>id</u>, titulo, situacao, categoria, local, data, descricao, foto, devolvido, *usuario_id* → usuarios.id, criado_em)
- **sessoes** (<u>token</u>, *usuario_id* → usuarios.id, criado_em)

As chaves estrangeiras usam `ON DELETE CASCADE`: se um usuário for removido, os itens e as sessões dele também são. O campo `situacao` tem um `CHECK` que só aceita `perdido` ou `encontrado`. O SQL completo está em [servidor/banco.js](servidor/banco.js).

---

## API (CRUD)

| Operação | Método | Rota | Login? | Descrição |
|---|---|---|---|---|
| — | POST | `/api/cadastro` | não | Cria a conta e devolve o token |
| — | POST | `/api/login` | não | Confere a senha e devolve o token |
| — | POST | `/api/logout` | sim | Invalida o token |
| — | GET | `/api/eu` | sim | Dados do usuário logado |
| **Read** | GET | `/api/itens` | sim | Catálogo (itens não devolvidos). Com `?meus=1`, traz os itens do usuário |
| **Read** | GET | `/api/itens/:id` | sim | Detalhes de um item |
| **Create** | POST | `/api/itens` | sim | Cadastra um item |
| **Update** | PUT | `/api/itens/:id` | sim, só o dono | Edita o item ou marca como devolvido |
| **Delete** | DELETE | `/api/itens/:id` | sim, só o dono | Exclui o item |

Os erros voltam como JSON `{ "erro": "mensagem" }`, com o status HTTP adequado (400, 401, 403, 404, 409).

---

## Validação e segurança

| Situação | Front-end | Back-end |
|---|---|---|
| Campos vazios | alerta antes de enviar | `400 Preencha todos os campos` |
| E-mail inválido | regex + exige `@if` | mesma validação, `400` |
| Dados duplicados (e-mail) | — | `409 Já existe uma conta com esse e-mail` |
| Senha inadequada (< 8) | alerta | `400` |
| Senha e confirmação diferentes | alerta | — |
| Dados inexistentes (id) | volta para a lista com aviso | `404 Item não encontrado` |
| Acesso sem login / token inválido | redireciona para o login | `401 Acesso não autorizado` |
| Alterar item de outro usuário | botões só aparecem nos próprios itens | `403` |

- **Autenticação:** o login confere a senha com o hash guardado e gera um token aleatório de 64 caracteres, salvo na tabela `sessoes`.
- **Autorização:** toda rota de itens exige o token. Editar e excluir só são permitidos ao dono do item.
- **Senhas:** nunca são guardadas em texto puro. O banco guarda `salt:hash` gerado com `scrypt`, e a comparação usa `timingSafeEqual`.
- **Sessões/tokens:** o navegador guarda só o token (`localStorage`) e o envia no cabeçalho `Authorization`. O logout apaga o token do banco.
- **XSS:** o texto digitado pelos usuários é escapado antes de virar HTML (`escaparHtml` em `js/comum.js`).
- **SQL injection:** todas as consultas usam parâmetros (`?`), nunca concatenação de strings.

---

## Relatório de testes

Testes automáticos em [testes/api.test.js](testes/api.test.js) (rodar com `npm test`), além de testes manuais no navegador.

| # | Teste | Entrada | Resultado esperado | Resultado |
|---|---|---|---|---|
| 1 | Cadastro | Dados válidos | Cadastro realizado (201) e login automático | ✅ |
| 2 | Cadastro | E-mail inválido (`maria-arroba-if`) | Exibir erro "E-mail inválido" (400) | ✅ |
| 3 | Cadastro | Campos vazios | Exibir erro "Preencha todos os campos" (400) | ✅ |
| 4 | Cadastro | E-mail já cadastrado | Exibir erro de duplicado (409) | ✅ |
| 5 | Cadastro | Senha com 3 caracteres | Exibir erro de senha (400) | ✅ |
| 6 | Login | Senha correta | Acesso permitido (200 + token) | ✅ |
| 7 | Login | Senha incorreta | Acesso negado (401) | ✅ |
| 8 | Acesso | Requisição sem token | Acesso negado (401) e redireciona ao login | ✅ |
| 9 | Consulta | Listar o catálogo | Lista os itens não devolvidos | ✅ |
| 10 | Cadastro de item | Dados válidos | Item criado (201) | ✅ |
| 11 | Cadastro de item | Título vazio | Exibir erro (400) | ✅ |
| 12 | Atualização | Editar o próprio item / marcar devolvido | Item atualizado (200) | ✅ |
| 13 | Atualização | Editar item de outro usuário | Acesso negado (403) | ✅ |
| 14 | Consulta | ID inexistente | "Item não encontrado" (404) | ✅ |
| 15 | Exclusão | ID existente | Registro excluído (200) | ✅ |
| 16 | Exclusão | ID inexistente | "Item não encontrado" (404) | ✅ |
| 17 | Logout | Usar o token depois de sair | Acesso negado (401) | ✅ |

---

## Responsividade e usabilidade

- [x] Funciona no computador
- [x] Funciona no celular (layout com media queries)
- [x] Menu adaptado para telas pequenas
- [x] Textos legíveis
- [x] Botões com área de toque adequada
- [x] Imagens adaptáveis (`object-fit`, largura fluida)
- [x] Formulários fáceis de usar (rótulos, placeholders, mostrar/ocultar senha)
- [x] Mensagens de erro compreensíveis (em português, vindas do servidor)

---

## Roteiro da demonstração
1. Criar uma conta nova e mostrar as validações (e-mail inválido, senha curta, e-mail duplicado).
2. Entrar com `aluno@if.edu.br` / `12345678`.
3. Navegar pelo catálogo, usar a busca e os filtros, abrir os detalhes de um item.
4. Cadastrar um item com foto (Create), editar (Update), marcar como devolvido e excluir (Delete).
5. Sair e mostrar que as páginas internas pedem login de novo.
