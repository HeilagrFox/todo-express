const test=require('node:test');
const assert=require('node:assert/strict');
const {createApp}=require('../src/app');
test('Публичный логин, токен, валидация и недоступная БД',async t=>{
  const server=createApp({login:'student',fullName:'Учебный профиль',token:'test-only',db:{query:async()=>{throw Error('offline')}}}).listen(0,'127.0.0.1');
  await new Promise(r=>server.once('listening',r));
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const get=(path,opts={})=>fetch(`http://127.0.0.1:${server.address().port}${path}`,opts);
  const headers={authorization:'Bearer test-only','content-type':'application/json'};
  assert.equal(await (await get('/login/')).text(),'student');
  assert.equal((await get('/api/tasks/')).status,401);
  assert.deepEqual(await (await get('/api/author/',{headers})).json(),{login:'student',fullName:'Учебный профиль'});
  assert.equal((await get('/api/tasks/',{headers})).status,400);
  assert.equal((await get('/api/tasks/bad/',{headers})).status,400);
  assert.equal((await get('/api/tasks/',{headers,method:'POST',body:'{"title":" ","runId":"test"}'})).status,400);
  assert.equal((await get('/api/tasks/?runId=test',{headers})).status,503);
});
