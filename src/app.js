const express = require('express');
const fields = 'id, owner_login AS "ownerLogin", title, done, run_id AS "runId", created_at AS "createdAt"';
const validRun = x => typeof x === 'string' && /^[a-zA-Z0-9_-]{1,64}$/.test(x);
const fail = (res, code, error) => res.status(code).json({error});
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
  app.post('/api/tasks/', validate, async ({body:b},res) => res.status(201).json((await db.query(`INSERT INTO tasks(owner_login,title,run_id) VALUES ($1,$2,$3) RETURNING ${fields}`,[login,b.title,b.runId])).rows[0]));
  app.get('/api/tasks/', async (req,res) => {
    if (!validRun(req.query.runId)) return fail(res,400,'Нужен корректный runId');
    res.json((await db.query(`SELECT ${fields} FROM tasks WHERE owner_login=$1 AND run_id=$2 ORDER BY created_at,id`,[login,req.query.runId])).rows);
  });
  function one(res,result) {return result.rowCount ? res.json(result.rows[0]) : fail(res,404,'Дело не найдено');}
  app.get('/api/tasks/:id/',async (req,res) => one(res,await db.query(`SELECT ${fields} FROM tasks WHERE owner_login=$1 AND id=$2`,[login,req.params.id])));
  app.patch('/api/tasks/:id/',validate,async (req,res) => one(res,await db.query(`UPDATE tasks SET title=coalesce($3,title),done=coalesce($4,done) WHERE owner_login=$1 AND id=$2 RETURNING ${fields}`,[login,req.params.id,req.body.title,req.body.done])));
  app.delete('/api/tasks/:id/',async (req,res) => (await db.query('DELETE FROM tasks WHERE owner_login=$1 AND id=$2',[login,req.params.id])).rowCount ? res.status(204).end() : fail(res,404,'Дело не найдено'));
  app.use('/api', (_,res) => fail(res,404,'Маршрут не найден'));
  app.use((err,req,res,next) => err.status && err.status<500 ? fail(res,400,'Некорректный запрос') : fail(res,503,'Ошибка доступа к БД'));
  return app;
}
module.exports={createApp};
