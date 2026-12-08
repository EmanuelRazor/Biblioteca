# Biblioteca — Projeto Full Stack

Sistema didático de biblioteca baseado na estrutura do projeto Aula (gerenciador de tarefas).

## Tecnologias
- Front-end: HTML5, CSS3 e JavaScript puro (Fetch API e DOM).
- Back-end: Node.js 20+, Express 4 e CORS.
- Armazenamento: arquivo JSON local, utilizando o módulo nativo `fs` do Node.js. Não exige instalação de banco de dados.

## Como executar no VS Code

1. Extraia o ZIP e abra a pasta `Biblioteca` no VS Code.
2. Abra o terminal integrado (`Terminal > Novo Terminal`).
3. Execute:

```bash
cd backend
npm install
npm start
```

4. Abra http://localhost:3000 no navegador. O Express serve a interface e a API, portanto não é necessário iniciar outro servidor.

Para desenvolvimento com reinício automático do servidor, use `npm run dev`. Para parar o servidor, pressione Ctrl+C. Se preferir usar Live Server, abra `frontend/index.html` nas portas 5500 ou 5501 enquanto o backend roda na porta 3000. Para uma API hospedada em outro endereço, ajuste `API_BASE_URL` no início de `frontend/app.js`.

## Estrutura

```text
Biblioteca/
├── backend/
│   ├── package.json
│   └── server.js
├── frontend/
│   ├── index.html
│   ├── style.css
│   └── app.js
├── .gitignore
└── README.md
```

O arquivo `backend/data.json` é criado automaticamente na primeira execução, inicialmente vazio. Faça uma cópia dele para preservar os cadastros. Não exclua o arquivo se quiser manter os dados. Para reiniciar a base, pare o servidor e remova o arquivo.

## Funcionalidades

- Usuários: cadastro, listagem, busca, edição e exclusão (se não tiver histórico de empréstimos).
- Livros: cadastro, listagem, busca, edição e exclusão (se não tiver histórico); título, autor, categoria e quantidade de exemplares.
- Empréstimos: seleção do usuário e de um livro disponível, registro de retirada e prazo (14 dias sugeridos), renovação, devolução, cancelamento de empréstimo aberto, histórico e filtros.
- Painel: totais de usuários, títulos, exemplares disponíveis, empréstimos em aberto e atrasos.
- Regras: bloqueio de estoque insuficiente, empréstimo ativo duplicado para o mesmo usuário e livro, redução indevida do estoque e exclusão de cadastros com histórico. A devolução e o cancelamento liberam o exemplar. Empréstimos devolvidos ficam preservados; cancelamento remove o registro em aberto.

## API REST

| Método | Rota | Operação |
|---|---|---|
| GET | /health | Estado da API |
| GET | /api/users | Listar usuários |
| POST | /api/users | Criar usuário |
| PUT | /api/users/:id | Editar usuário |
| DELETE | /api/users/:id | Excluir usuário |
| GET | /api/books | Listar livros e disponibilidade |
| POST | /api/books | Criar livro |
| PUT | /api/books/:id | Editar livro |
| DELETE | /api/books/:id | Excluir livro |
| GET | /api/loans | Listar empréstimos |
| POST | /api/loans | Criar empréstimo |
| PUT | /api/loans/:id | Renovar ou devolver |
| DELETE | /api/loans/:id | Cancelar empréstimo aberto |

Exemplos de JSON para envio:

```json
{"name":"Maria Silva","email":"maria@example.com","phone":""}
```
```json
{"title":"Dom Casmurro","author":"Machado de Assis","category":"Romance","quantity":1}
```
```json
{"userId":"UUID do usuário","bookId":"UUID do livro","dueDate":"2027-12-31"}
```

Para devolver: `{"returned":true}` via PUT. Para renovar: `{"dueDate":"2027-12-31"}` via PUT (use uma data futura válida).

## Roteiro de demonstração

1. Cadastre um usuário e um livro com quantidade 1.
2. Na aba Empréstimos, selecione os dois e registre o empréstimo.
3. Verifique que a disponibilidade do livro passa a zero e que não aparece na lista de livros disponíveis para empréstimo.
4. Renove o prazo ou clique em Devolver. Verifique o histórico e o retorno da disponibilidade a 1.
5. Reinicie o servidor e confirme que os cadastros e histórico permanecem.

## Escopo didático

Usuários são leitores cadastrados, não contas de autenticação. Não há login nem autorização de administradores. O projeto é destinado ao uso local e à aprendizagem; não publique a API com dados pessoais sem adicionar autenticação, autorização e outras medidas de segurança. O JSON é adequado para uma instância única de pequeno porte, não para uso concorrente em produção. O servidor usa a data local para determinar atrasos.
