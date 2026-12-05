const express = require('express');
const { randomUUID } = require('node:crypto');
const validRun = x => typeof x === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(x);
const fail = (res, code, error) => res.status(code).json({error});
const mapRow = r => ({id: r.id, ownerLogin: r.owner_login, title: r.title, done: r.done, runId: r.run_id, createdAt: new Date(r.created_at).toISOString()});
function createApp({db, login, fullName, token}) {
  const app = express();
  app.enable('strict routing');
  app.use(express.static(require('node:path').join(__dirname, '..', 'public')));
  app.get('/login/', (_, res) => res.type('text/plain').send(login));
  app.use('/api', (req,res,next) => req.get('authorization') === `Bearer ${token}` ? next() : fail(res,401,'Нужен токен'));
  app.use('/api', express.json());
  app.get('/api/author/', (_,res) => res.json({login,fullName}));
  app.param('id',(req,res,next,id) => /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i.test(id) ? next() : fail(res,400,'Неверный UUID'));
  function validate(req,res,next) {
    const b=req.body, post=req.method==='POST';
    const allowed=post?['title','runId']:['title','done'];
    if (!b || typeof b!=='object' || Array.isArray(b) || !Object.keys(b).length || Object.keys(b).some(k=>!allowed.includes(k))) return fail(res,400,'Неверные поля');
    if (post || Object.hasOwn(b,'title')) {
      if (typeof b.title!=='string' || !(b.title=b.title.trim()) || [...b.title].length>200 || b.title.includes('\0')) return fail(res,400,'Неверное название');
    }
    if ((post && !validRun(b.runId)) || (Object.hasOwn(b,'done') && typeof b.done!=='boolean')) return fail(res,400,'Неверное значение');
    next();
  }
  // Запрос к БД с единой обработкой сбоя: 503 только при ошибке PostgreSQL.
  const query = (res, text, params) => db.query(text, params).catch(err => {
    console.error('Ошибка PostgreSQL:', err.message);
    fail(res,503,'Ошибка доступа к БД');
    return null;
  });
  // Сервер сам задаёт id, owner_login, done=false и created_at.
  app.post('/api/tasks/', validate, async ({body:b},res) => {
    const r = await query(res,'INSERT INTO tasks(id,owner_login,title,done,run_id,created_at) VALUES ($1,$2,$3,false,$4,$5) RETURNING *',[randomUUID(),login,b.title,b.runId,new Date()]);
    if (r) res.status(201).json(mapRow(r.rows[0]));
  });
  app.get('/api/tasks/', async (req,res) => {
    if (!validRun(req.query.runId)) return fail(res,400,'Нужен корректный runId');
    const r = await query(res,'SELECT * FROM tasks WHERE owner_login=$1 AND run_id=$2 ORDER BY created_at,id',[login,req.query.runId]);
    if (r) res.json(r.rows.map(mapRow));
  });
  function one(res,r) { if (!r) return; return r.rowCount ? res.json(mapRow(r.rows[0])) : fail(res,404,'Дело не найдено'); }
  app.get('/api/tasks/:id/', async (req,res) => one(res,await query(res,'SELECT * FROM tasks WHERE owner_login=$1 AND id=$2',[login,req.params.id])));
  app.patch('/api/tasks/:id/', validate, async (req,res) => one(res,await query(res,'UPDATE tasks SET title=coalesce($3,title),done=coalesce($4,done) WHERE owner_login=$1 AND id=$2 RETURNING *',[login,req.params.id,req.body.title,req.body.done])));
  app.delete('/api/tasks/:id/', async (req,res) => {
    const r = await query(res,'DELETE FROM tasks WHERE owner_login=$1 AND id=$2',[login,req.params.id]);
    if (r) r.rowCount ? res.status(204).end() : fail(res,404,'Дело не найдено');
  });
  app.use('/api', (_,res) => fail(res,404,'Маршрут не найден'));
  // Ошибки парсинга запроса (битый JSON и т.п.) — 400, непредвиденные — 500.
  app.use((err,req,res,next) => err.status && err.status<500 ? fail(res,400,'Некорректный запрос') : (console.error('Внутренняя ошибка:',err.message), fail(res,500,'Внутренняя ошибка сервера')));
  return app;
}
module.exports={createApp};
