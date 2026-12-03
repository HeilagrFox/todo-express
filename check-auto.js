// Автоматическая end-to-end проверка: API ↔ SQL в обе стороны, права роли проверяющего.
// Читает .env (DATABASE_URL, REVIEWER_DATABASE_URL, API_TOKEN). Запускать при работающем сервере.
const assert = require('node:assert/strict');
const { randomUUID } = require('node:crypto');
const { Client } = require('pg');
require('node:fs').readFileSync('.env', 'utf8').split('\n').forEach(l => {
  const m = l.match(/^([A-Z_]+)=(.*)$/); if (m) process.env[m[1]] ??= m[2];
});

const base = 'http://127.0.0.1:' + (process.env.PORT || 3000);
const H = { Authorization: 'Bearer ' + process.env.API_TOKEN, 'Content-Type': 'application/json' };

async function api(method, path, status, body) {
  const r = await fetch(base + path, { method, headers: H, body: body && JSON.stringify(body) });
  assert.equal(r.status, status, `${method} ${path}: ожидался ${status}, получен ${r.status}`);
  return status === 204 ? null : r.json();
}

async function main() {
  const sql = new Client({ connectionString: process.env.DATABASE_URL });
  const reviewer = new Client({ connectionString: process.env.REVIEWER_DATABASE_URL });
  await sql.connect(); await reviewer.connect();
  try {
    await scenario(sql, reviewer);
  } finally {
    await sql.end(); await reviewer.end();
  }
}
async function scenario(sql, reviewer) {
  const runId = 'e2e-' + randomUUID().slice(0, 8);

  // 1. Создать через API → видно через SQL
  const t = await api('POST', '/api/tasks/', 201, { title: 'E2E проверка', runId });
  assert.equal(t.done, false); assert.equal(t.title, 'E2E проверка');
  let row = (await sql.query('SELECT title, done FROM tasks WHERE id=$1', [t.id])).rows[0];
  assert.equal(row.title, 'E2E проверка');

  // 2. Изменить через API → видно через SQL
  await api('PATCH', `/api/tasks/${t.id}/`, 200, { title: 'Изменено через API' });
  row = (await reviewer.query('SELECT title FROM tasks WHERE id=$1', [t.id])).rows[0];
  assert.equal(row.title, 'Изменено через API');

  // 3. Изменить через SQL → видно через API без перезапуска
  await reviewer.query('UPDATE tasks SET done=true WHERE id=$1', [t.id]);
  assert.equal((await api('GET', `/api/tasks/${t.id}/`, 200)).done, true);

  // 4. Удалить через API → в SQL строки нет
  await api('DELETE', `/api/tasks/${t.id}/`, 204);
  assert.equal((await sql.query('SELECT count(*) FROM tasks WHERE id=$1', [t.id])).rows[0].count, '0');

  // 5. Удалить через SQL → GET даёт 404
  const t2 = await api('POST', '/api/tasks/', 201, { title: 'Удаление через SQL', runId });
  await reviewer.query('DELETE FROM tasks WHERE id=$1', [t2.id]);
  await api('GET', `/api/tasks/${t2.id}/`, 404);

  // 6. Роль проверяющего не может менять схему и чужие таблицы
  await assert.rejects(reviewer.query('ALTER TABLE tasks ADD COLUMN hack text'), /permission denied|must be owner/);
  await assert.rejects(reviewer.query('CREATE TABLE hack(i int)'), /permission denied/);

  // 7. Пустой список по неизвестному runId
  assert.deepEqual(await api('GET', '/api/tasks/?runId=no-such-run', 200), []);

  console.log('PASS: запись API→SQL, чтение SQL→API, удаление в обе стороны, ограничения роли проверяющего.');
}
main().catch(e => { console.error('FAIL:', e.message); process.exitCode = 1; });
