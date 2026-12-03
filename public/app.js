// Токен хранится только в этой переменной (память страницы), не в localStorage и не в исходниках.
let token = '';
let currentRunId = '';

const $ = id => document.getElementById(id);

function showError(el, message) { el.textContent = message || ''; }

async function api(method, path, body) {
  const res = await fetch(path, {
    method,
    headers: { 'Authorization': 'Bearer ' + token, ...(body ? { 'Content-Type': 'application/json' } : {}) },
    body: body ? JSON.stringify(body) : undefined,
  });
  if (res.status === 204) return null;
  const data = await res.json().catch(() => null);
  if (!res.ok) throw new Error((data && data.error) || `Ошибка ${res.status}`);
  return data;
}

async function loadTasks() {
  const runId = $('runIdInput').value.trim();
  if (!/^[A-Za-z0-9_-]{1,64}$/.test(runId)) {
    showError($('appError'), 'runId: 1–64 символа из A–Z, a–z, 0–9, _, -');
    return;
  }
  currentRunId = runId;
  showError($('appError'));
  const tasks = await api('GET', '/api/tasks/?runId=' + encodeURIComponent(runId));
  renderTasks(tasks);
}

function renderTasks(tasks) {
  $('listCard').classList.remove('hidden');
  const list = $('taskList');
  list.innerHTML = '';
  $('emptyMsg').classList.toggle('hidden', tasks.length > 0);
  for (const t of tasks) list.appendChild(renderTask(t));
}

function renderTask(t) {
  const li = document.createElement('li');
  li.className = 'task' + (t.done ? ' done' : '');

  const cb = document.createElement('input');
  cb.type = 'checkbox';
  cb.checked = t.done;
  cb.title = 'Отметить выполненным';
  cb.onchange = async () => {
    try { Object.assign(t, await api('PATCH', `/api/tasks/${t.id}/`, { done: cb.checked })); li.classList.toggle('done', t.done); }
    catch (e) { cb.checked = t.done; showError($('appError'), e.message); }
  };

  const title = document.createElement('span');
  title.className = 'title';
  title.textContent = t.title;

  const date = document.createElement('span');
  date.className = 'date';
  date.textContent = new Date(t.createdAt).toLocaleString('ru-RU', { day: '2-digit', month: '2-digit', year: 'numeric', hour: '2-digit', minute: '2-digit' });

  const renameBtn = document.createElement('button');
  renameBtn.className = 'ghost';
  renameBtn.textContent = 'Переименовать';
  renameBtn.onclick = async () => {
    const next = prompt('Новое название дела:', t.title);
    if (next === null) return;
    try {
      Object.assign(t, await api('PATCH', `/api/tasks/${t.id}/`, { title: next }));
      title.textContent = t.title;
      showError($('appError'));
    } catch (e) { showError($('appError'), e.message); }
  };

  const delBtn = document.createElement('button');
  delBtn.className = 'danger';
  delBtn.textContent = 'Удалить';
  delBtn.onclick = async () => {
    if (!confirm(`Удалить дело «${t.title}»?`)) return;
    try { await api('DELETE', `/api/tasks/${t.id}/`); li.remove(); if (!$('taskList').children.length) $('emptyMsg').classList.remove('hidden'); }
    catch (e) { showError($('appError'), e.message); }
  };

  li.append(cb, title, date, renameBtn, delBtn);
  return li;
}

$('loginBtn').onclick = async () => {
  token = $('tokenInput').value.trim();
  if (!token) { showError($('loginError'), 'Введите токен'); return; }
  try {
    const author = await api('GET', '/api/author/');
    $('whoLogin').textContent = author.login;
    $('whoName').textContent = author.fullName;
    $('loginCard').classList.add('hidden');
    $('appCard').classList.remove('hidden');
    $('tokenInput').value = '';
    await loadTasks();
  } catch (e) {
    showError($('loginError'), e.message === 'Нужен токен' ? 'Неверный токен' : e.message);
  }
};
$('tokenInput').addEventListener('keydown', e => { if (e.key === 'Enter') $('loginBtn').click(); });

$('loadBtn').onclick = () => loadTasks().catch(e => showError($('appError'), e.message));

$('addBtn').onclick = async () => {
  const title = $('newTitle').value;
  if (!title.trim()) { showError($('appError'), 'Введите название дела'); return; }
  try {
    await api('POST', '/api/tasks/', { title, runId: currentRunId || $('runIdInput').value.trim() });
    $('newTitle').value = '';
    await loadTasks();
  } catch (e) { showError($('appError'), e.message); }
};
$('newTitle').addEventListener('keydown', e => { if (e.key === 'Enter') $('addBtn').click(); });
