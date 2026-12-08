// Quando a API é publicada separadamente, altere a URL abaixo.
// Na execução integrada, usa automaticamente a mesma origem (porta 3000).
const API_BASE_URL = location.protocol !== 'file:' && location.port !== '5500' && location.port !== '5501'
  ? location.origin : 'https://biblioteca-wp0q.onrender.com';
const $ = selector => document.querySelector(selector);
const state = { users: [], books: [], loans: [] };
const editing = { users: null, books: null };
const forms = { users: $('#user-form'), books: $('#book-form'), loans: $('#loan-form') };
const feedback = $('#feedback');
let busy = false;
async function api(path, options = {}) {
  const response = await fetch(`${API_BASE_URL}${path}`, { ...options, headers: { 'Content-Type': 'application/json', ...options.headers } });
  const data = await response.json();
  if (!response.ok) throw new Error(data.error || `Erro HTTP ${response.status}`);
  return data;
}
function message(text, error = false) {
  feedback.textContent = text;
  feedback.classList.toggle('error', error);
}
function connection(ok) {
  $('#connection').textContent = ok ? 'API conectada' : 'API indisponível';
  $('#connection').classList.toggle('error', !ok);
}
function localDate(days = 0) {
  const d = new Date(); d.setDate(d.getDate() + days);
  return `${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`;
}
const dateBR = value => value ? value.split('-').reverse().join('/') : '—';
const normalize = value => String(value || '').normalize('NFD').replace(/[\u0300-\u036f]/g,'').toLowerCase();
const matches = (query, ...fields) => normalize(fields.join(' ')).includes(normalize(query));
function node(tag, className, content) {
  const el = document.createElement(tag); if (className) el.className = className; if (content !== undefined) el.textContent = content; return el;
}
function button(label, cls, fn) {
  const el = node('button', cls, label); el.type = 'button'; el.addEventListener('click', fn); return el;
}
function card(title, lines, badge, actions) {
  const el = node('article','item'), main = node('div','item-main'), side = node('div','item-side'), buttons = node('div','item-actions');
  main.append(node('h3','',title)); lines.forEach(line => main.append(node('p','',line)));
  if (badge) side.append(node('span',`pill ${badge.cls || ''}`,badge.text));
  if (actions.length) { buttons.append(...actions); side.append(buttons); }
  el.append(main,side); return el;
}
function renderList(selector, cards, emptyText) {
  $(selector).replaceChildren(...(cards.length ? cards : [node('p','empty',emptyText)]));
}
function renderUsers() {
  const query = $('#user-search').value;
  renderList('#user-list',state.users.filter(u => matches(query,u.name,u.email,u.phone)).map(u => card(u.name,[u.email,u.phone || 'Telefone não informado'],null,[
    button('Editar','secondary',()=>edit('users',u)), button('Excluir','danger',()=>remove('users',u.id,`Excluir o usuário ${u.name}?`))
  ])), 'Nenhum usuário encontrado.');
}
function renderBooks() {
  const query = $('#book-search').value;
  renderList('#book-list',state.books.filter(b => matches(query,b.title,b.author,b.category)).map(b => card(b.title,[`${b.author} · ${b.category || 'Sem categoria'}`,`${b.quantity} exemplar(es) no acervo`],{text:`${b.available} disponível(is)`,cls:b.available?'':'late'},[
    button('Editar','secondary',()=>edit('books',b)),button('Excluir','danger',()=>remove('books',b.id,`Excluir o livro ${b.title}?`))
  ])), 'Nenhum livro encontrado.');
}
function renderLoans() {
  const query = $('#loan-search').value, filter = $('#loan-filter').value;
  renderList('#loan-list',state.loans.filter(l => (!filter || l.status === filter) && matches(query,l.bookTitle,l.userName)).map(l => {
    const actions = [];
    if (!l.returnedAt) {
      actions.push(button('Devolver','',()=>{if(confirm(`Confirmar devolução de ${l.bookTitle}?`)) mutate(`/api/loans/${l.id}`,'PUT',{returned:true},'Devolução registrada.');}));
      actions.push(button('Renovar','secondary',()=>{const date = prompt('Nova data de devolução (AAAA-MM-DD):',l.dueDate); if(date!==null) mutate(`/api/loans/${l.id}`,'PUT',{dueDate:date},'Prazo atualizado.');}));
      actions.push(button('Cancelar','danger',()=>remove('loans',l.id,'Cancelar este empréstimo? O exemplar voltará ao estoque.')));
    }
    return card(l.bookTitle,[`Usuário: ${l.userName}`,`Retirada: ${dateBR(l.loanDate)} · Prazo: ${dateBR(l.dueDate)}`,...(l.returnedAt?[`Devolução: ${dateBR(l.returnedAt)}`]:[])],{text:l.status,cls:l.status==='Atrasado'?'late':l.returnedAt?'returned':''},actions);
  }), 'Nenhum empréstimo encontrado.');
}
function fillSelect(el, items, label, format) {
  const selected = el.value; const options = items.map(item => new Option(format(item),item.id));
  el.replaceChildren(new Option(label,''), ...options);
  if (items.some(item => item.id === selected)) el.value = selected;
}
function render() {
  $('#count-users').textContent = state.users.length;
  $('#count-books').textContent = state.books.length;
  $('#count-available').textContent = state.books.reduce((n,b)=>n+b.available,0);
  $('#count-loans').textContent = state.loans.filter(l=>!l.returnedAt).length;
  $('#count-late').textContent = state.loans.filter(l=>l.status==='Atrasado').length;
  const available = state.books.filter(b=>b.available>0);
  fillSelect($('#loan-user'),state.users,'Selecione um usuário',u=>u.name);
  fillSelect($('#loan-book'),available,'Selecione um livro',b=>`${b.title} (${b.available} disponível/is)`);
  $('#loan-hint').textContent = !state.users.length || !available.length ? 'Cadastre um usuário e um livro disponível antes de registrar um empréstimo.' : '';
  forms.loans.querySelector('[type=submit]').disabled = !state.users.length || !available.length;
  renderUsers(); renderBooks(); renderLoans();
}
async function load() {
  try {
    const [users,books,loans] = await Promise.all(['users','books','loans'].map(key=>api(`/api/${key}`)));
    Object.assign(state,{users,books,loans}); connection(true); render(); return true;
  } catch(e) { connection(false); message('Não foi possível carregar os dados. Verifique se o servidor está em execução.',true); return false; }
}
function edit(key,item) {
  const form = forms[key]; editing[key] = item.id;
  Object.keys(item).forEach(name=>{if(form.elements.namedItem(name)) form.elements.namedItem(name).value=item[name];});
  const label = key==='users'?'usuário':'livro';
  $(key==='users'?'#user-heading':'#book-heading').textContent=`Editar ${label}`;
  form.querySelector('[type=submit]').textContent='Salvar alterações'; form.querySelector('.cancel').hidden=false;
  form.scrollIntoView({behavior:'smooth',block:'center'}); form.querySelector('input').focus();
}
function reset(key) {
  const form=forms[key]; form.reset(); editing[key]=null;
  if(key==='loans') { $('#loan-due').min=localDate(); $('#loan-due').value=localDate(14); return; }
  const label=key==='users'?'usuário':'livro';
  $(key==='users'?'#user-heading':'#book-heading').textContent=`Cadastrar ${label}`;
  form.querySelector('[type=submit]').textContent=`Cadastrar ${label}`; form.querySelector('.cancel').hidden=true;
}
async function mutate(path,method,body,success,onSuccess) {
  if(busy) return; busy=true;
  try { await api(path,{method,...(body===undefined?{}:{body:JSON.stringify(body)})}); if(onSuccess) onSuccess(); message(success); await load(); }
  catch(e) { message(e.message,true); }
  finally { busy=false; }
}
function remove(key,id,question) { if(confirm(question)) mutate(`/api/${key}/${id}`,'DELETE',undefined,key==='loans'?'Empréstimo cancelado.':'Cadastro excluído.',()=>{if(editing[key]===id)reset(key);}); }
for(const key of ['users','books','loans']) {
  forms[key].addEventListener('submit',e=>{
    e.preventDefault(); const data=Object.fromEntries(new FormData(forms[key]));
    if(key==='books') data.quantity=Number(data.quantity);
    const id=editing[key]; const success=key==='loans'?'Empréstimo registrado!':id?'Cadastro atualizado.':'Cadastro realizado!';
    mutate(`/api/${key}${id?`/${id}`:''}`,id?'PUT':'POST',data,success,()=>reset(key));
  });
  forms[key].querySelector('.cancel')?.addEventListener('click',()=>reset(key));
}
document.querySelectorAll('.tab').forEach(tab=>tab.addEventListener('click',()=>{
  document.querySelectorAll('.tab').forEach(t=>{const selected=t===tab;t.classList.toggle('selected',selected);t.setAttribute('aria-pressed',String(selected));});
  document.querySelectorAll('.section').forEach(s=>s.hidden=s.id!==tab.dataset.tab); message('');
}));
$('#user-search').addEventListener('input',renderUsers);
$('#book-search').addEventListener('input',renderBooks);
$('#loan-search').addEventListener('input',renderLoans);
$('#loan-filter').addEventListener('change',renderLoans);
reset('loans'); load();
