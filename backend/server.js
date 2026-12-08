const express = require('express');
const cors = require('cors');
const { randomUUID } = require('crypto');
const fs = require('fs');
const path = require('path');
const app = express();
const PORT = process.env.PORT || 3000;
const DATA_FILE = process.env.DATA_FILE || path.join(__dirname, 'data.json');

app.use(cors(process.env.FRONTEND_URL ? { origin: process.env.FRONTEND_URL } : { origin: '*' }));
app.use(express.json());

// Armazenamento local simples, sem dependências de banco de dados.
// O arquivo é criado automaticamente na primeira execução.
let db = fs.existsSync(DATA_FILE)
  ? JSON.parse(fs.readFileSync(DATA_FILE, 'utf8'))
  : { users: [], books: [], loans: [] };
function save(next) {
  fs.writeFileSync(DATA_FILE + '.tmp', JSON.stringify(next, null, 2));
  fs.renameSync(DATA_FILE + '.tmp', DATA_FILE);
  db = next;
}
if (!fs.existsSync(DATA_FILE)) save(db);
const text = v => typeof v === 'string' ? v.trim() : '';
const fail = (res, status, error) => res.status(status).json({ error });
const find = (collection, id) => db[collection].find(item => item.id === id);
const active = loan => !loan.returnedAt;
const borrowed = id => db.loans.filter(l => l.bookId === id && active(l)).length;
const bookView = b => ({ ...b, available: b.quantity - borrowed(b.id) });
function today() {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
function validDate(value) {
  return /^\d{4}-\d{2}-\d{2}$/.test(value) && !Number.isNaN(Date.parse(value)) && new Date(value).toISOString().slice(0,10) === value;
}
function loanView(l) {
  return { ...l, userName: find('users', l.userId)?.name || 'Usuário removido', bookTitle: find('books', l.bookId)?.title || 'Livro removido', status: l.returnedAt ? 'Devolvido' : l.dueDate < today() ? 'Atrasado' : 'Ativo' };
}
function userFields(body) {
  return { name: text(body.name), email: text(body.email).toLowerCase(), phone: text(body.phone) };
}
function bookFields(body) {
  return { title: text(body.title), author: text(body.author), category: text(body.category), quantity: Number(body.quantity) };
}
function userError(u, id) {
  if (!u.name || u.name.length > 100) return 'Informe um nome válido (até 100 caracteres).';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(u.email) || u.email.length > 150) return 'Informe um e-mail válido.';
  if (u.phone.length > 30) return 'Telefone muito longo.';
  if (db.users.some(x => x.id !== id && x.email === u.email)) return 'Este e-mail já está cadastrado.';
}
function bookError(b, id) {
  if (!b.title || !b.author || b.title.length > 150 || b.author.length > 100 || b.category.length > 80) return 'Informe título e autor válidos.';
  if (!Number.isInteger(b.quantity) || b.quantity < 1 || b.quantity > 9999) return 'A quantidade deve ser um inteiro entre 1 e 9999.';
  if (id && b.quantity < borrowed(id)) return 'A quantidade não pode ser menor que o número de exemplares emprestados.';
}
app.get('/health', (req, res) => res.json({ status: 'ok', service: 'biblioteca-fullstack-api', timestamp: new Date().toISOString() }));

// Usuários: CRUD (Create, Read, Update, Delete).
app.get('/api/users', (req,res) => res.json(db.users));
app.post('/api/users', (req,res) => {
  const u = userFields(req.body || {}); const error = userError(u);
  if (error) return fail(res,400,error);
  const item = { id: randomUUID(), ...u };
  save({ ...db, users: [item, ...db.users] }); res.status(201).json(item);
});
app.put('/api/users/:id', (req,res) => {
  const old = find('users', req.params.id); if (!old) return fail(res,404,'Usuário não encontrado.');
  const u = userFields({ ...old, ...req.body }); const error = userError(u,old.id);
  if (error) return fail(res,400,error);
  const item = { ...old, ...u }; save({ ...db, users: db.users.map(x => x.id === old.id ? item : x) }); res.json(item);
});
app.delete('/api/users/:id', (req,res) => {
  const id = req.params.id; if (!find('users',id)) return fail(res,404,'Usuário não encontrado.');
  if (db.loans.some(l => l.userId === id)) return fail(res,409,'Usuário possui histórico de empréstimos e não pode ser excluído.');
  save({ ...db, users: db.users.filter(x => x.id !== id) }); res.json({ message: 'Usuário excluído.' });
});

// Livros e controle de estoque.
app.get('/api/books', (req,res) => res.json(db.books.map(bookView)));
app.post('/api/books', (req,res) => {
  const b = bookFields(req.body || {}); const error = bookError(b);
  if (error) return fail(res,400,error);
  const item = { id: randomUUID(), ...b }; save({ ...db, books: [item, ...db.books] }); res.status(201).json(bookView(item));
});
app.put('/api/books/:id', (req,res) => {
  const old = find('books', req.params.id); if (!old) return fail(res,404,'Livro não encontrado.');
  const b = bookFields({ ...old, ...req.body }); const error = bookError(b,old.id);
  if (error) return fail(res,400,error);
  const item = { ...old, ...b }; save({ ...db, books: db.books.map(x => x.id === old.id ? item : x) }); res.json(bookView(item));
});
app.delete('/api/books/:id', (req,res) => {
  const id = req.params.id; if (!find('books',id)) return fail(res,404,'Livro não encontrado.');
  if (db.loans.some(l => l.bookId === id)) return fail(res,409,'Livro possui histórico de empréstimos e não pode ser excluído.');
  save({ ...db, books: db.books.filter(x => x.id !== id) }); res.json({ message: 'Livro excluído.' });
});

// Empréstimos: vincula um usuário a um exemplar disponível.
app.get('/api/loans', (req,res) => res.json(db.loans.map(loanView)));
app.post('/api/loans', (req,res) => {
  const { userId, bookId } = req.body || {}; const dueDate = text(req.body?.dueDate);
  const user = find('users',userId), book = find('books',bookId);
  if (!user || !book) return fail(res,400,'Selecione um usuário e um livro cadastrados.');
  if (bookView(book).available < 1) return fail(res,409,'Não há exemplares disponíveis.');
  if (!validDate(dueDate) || dueDate < today()) return fail(res,400,'Informe uma data de devolução válida, igual ou posterior a hoje.');
  if (db.loans.some(l => active(l) && l.userId === userId && l.bookId === bookId)) return fail(res,409,'Este usuário já possui um empréstimo ativo desse livro.');
  const item = { id: randomUUID(), userId, bookId, loanDate: today(), dueDate, returnedAt: null };
  save({ ...db, loans: [item, ...db.loans] }); res.status(201).json(loanView(item));
});
app.put('/api/loans/:id', (req,res) => {
  const old = find('loans',req.params.id); if (!old) return fail(res,404,'Empréstimo não encontrado.');
  if (!active(old)) return fail(res,409,'O empréstimo já foi devolvido.');
  let item;
  if (req.body?.returned === true) item = { ...old, returnedAt: today() };
  else {
    const dueDate = text(req.body?.dueDate);
    if (!validDate(dueDate) || dueDate < today() || dueDate < old.loanDate) return fail(res,400,'Informe uma nova data de devolução válida.');
    item = { ...old, dueDate };
  }
  save({ ...db, loans: db.loans.map(x => x.id === old.id ? item : x) }); res.json(loanView(item));
});
app.delete('/api/loans/:id', (req,res) => {
  const old = find('loans',req.params.id); if (!old) return fail(res,404,'Empréstimo não encontrado.');
  if (!active(old)) return fail(res,409,'O histórico de empréstimos devolvidos deve ser preservado.');
  save({ ...db, loans: db.loans.filter(x => x.id !== old.id) }); res.json({ message: 'Empréstimo cancelado.' });
});

// Serve também o front-end; pode ser aberto separadamente via Live Server.
app.use(express.static(path.join(__dirname, '../frontend')));
app.use((req,res) => fail(res,404,'Rota não encontrada.'));
app.use((err,req,res,next) => {
  if (err.type === 'entity.parse.failed') return fail(res,400,'JSON inválido.');
  console.error(err); fail(res,500,'Erro interno do servidor.');
});
app.listen(PORT,'0.0.0.0',() => console.log(`Biblioteca disponível em http://localhost:${PORT}`));
