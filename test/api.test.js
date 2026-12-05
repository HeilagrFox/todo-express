const test=require('node:test');
const assert=require('node:assert/strict');
const {createApp}=require('../src/app');

function serve(db) {
  const server=createApp({login:'student',fullName:'Учебный профиль',token:'test-only',db}).listen(0,'127.0.0.1');
  return new Promise(r=>server.once('listening',()=>r(server)));
}
const UUID='123e4567-e89b-42d3-a456-426614174000';

test('Публичный логин, токен, валидация и недоступная БД',async t=>{
  const server=await serve({query:async()=>{throw Error('offline')}});
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const get=(path,opts={})=>fetch(`http://127.0.0.1:${server.address().port}${path}`,opts);
  const headers={authorization:'Bearer test-only','content-type':'application/json'};
  assert.equal(await (await get('/login/')).text(),'student');
  assert.equal((await get('/api/tasks/')).status,401);
  assert.deepEqual(await (await get('/api/author/',{headers})).json(),{login:'student',fullName:'Учебный профиль'});
  assert.equal((await get('/api/tasks/',{headers})).status,400);
  assert.equal((await get('/api/tasks/bad/',{headers})).status,400);
  assert.equal((await get('/api/tasks/',{headers,method:'POST',body:'{"title":" ","runId":"test"}'})).status,400);
  assert.equal((await get('/api/tasks/',{headers,method:'POST',body:'{битый json'})).status,400);
  assert.equal((await get('/api/tasks/',{headers,method:'POST',body:'{"title":"x"}'})).status,400);
  assert.equal((await get('/api/tasks/',{headers,method:'POST',body:'{"title":"x","runId":"test","done":true}'})).status,400);
  assert.equal((await get(`/api/tasks/${UUID}/`,{headers,method:'PATCH',body:'{}'})).status,400);
  assert.equal((await get(`/api/tasks/${UUID}/`,{headers,method:'PATCH',body:'{"done":"да"}'})).status,400);
  assert.equal((await get(`/api/tasks/${UUID}/`,{headers,method:'PATCH',body:'{"runId":"test"}'})).status,400);
  assert.equal((await get('/api/tasks/?runId=test',{headers})).status,503);
});

test('Отсутствующее дело даёт 404, удаление — 204',async t=>{
  const row={id:UUID,owner_login:'student',title:'Дело',done:false,run_id:'test',created_at:new Date('2026-10-24T12:00:00Z')};
  const empty={rowCount:0,rows:[]};
  const server=await serve({query:async sql=>/^(SELECT|UPDATE)/.test(sql)?empty:/^DELETE/.test(sql)&&!sql.includes('$')?empty:{rowCount:1,rows:[row]}});
  t.after(()=>new Promise(resolve=>server.close(resolve)));
  const get=(path,opts={})=>fetch(`http://127.0.0.1:${server.address().port}${path}`,opts);
  const headers={authorization:'Bearer test-only','content-type':'application/json'};
  assert.equal((await get(`/api/tasks/${UUID}/`,{headers})).status,404);
  const del=await get(`/api/tasks/${UUID}/`,{headers,method:'DELETE'});
  assert.equal(del.status,204);
  assert.equal(await del.text(),'');
});
