const {Pool}=require('pg');
const {createApp}=require('./app');
for (const key of ['DATABASE_URL','API_TOKEN','MOODLE_LOGIN','FULL_NAME']) {
  if (!process.env[key]?.trim()) throw new Error(`Заполните ${key} в окружении`);
}
const db=new Pool({connectionString:process.env.DATABASE_URL,connectionTimeoutMillis:5000});
db.on('error',()=>console.error('Потеряно свободное соединение с PostgreSQL'));
async function start() {
  await db.query('SELECT id FROM public.tasks LIMIT 0');
  const port = Number(process.env.PORT || 3000);
  if (!Number.isInteger(port) || port < 1 || port > 65535) throw new Error('Некорректный PORT');
  const host = process.env.HOST || '0.0.0.0';
  createApp({db,login:process.env.MOODLE_LOGIN,fullName:process.env.FULL_NAME,token:process.env.API_TOKEN})
    .listen(port,host,()=>console.log(`PostgreSQL OK; Express: http://${host}:${port}/login/`));
}
start().catch(async err => {
  console.error('PostgreSQL connection failed:', err.code || 'unknown');
  await db.end();
  process.exitCode = 1;
});
