// End-to-end check against the already running local API and WSLC PostgreSQL.
const assert = require('node:assert/strict');
const {execFileSync} = require('node:child_process');
const {randomUUID} = require('node:crypto');
async function main() {
  process.stderr.write('Enter the API token used to start Express (hidden): ');
  const token = execFileSync('powershell.exe',['-NoProfile','-Command',"$p=Read-Host -AsSecureString; [Console]::Write([Net.NetworkCredential]::new('', $p).Password)"],{encoding:'utf8',stdio:['inherit','pipe','inherit']});
  const runId=randomUUID();
  const sql=q=>execFileSync('wslc',['exec','todo-postgres','psql','-XqAt','-v','ON_ERROR_STOP=1','-U','postgres','-d','todo','-c',`SET ROLE todo_reviewer; ${q}`],{encoding:'utf8'}).replace(/\0/g,'').trim();
  async function api(method,path,status,body) {
    const r=await fetch('http://127.0.0.1:3000/api/tasks/'+path,{method,headers:{Authorization:'Bearer '+token,'Content-Type':'application/json'},body:body && JSON.stringify(body)});
    assert.equal(r.status,status,`${method}: expected ${status}, received ${r.status}`);
    return status===204?null:r.json();
  }
  let created=false;
  try {
    const task=await api('POST','',201,{title:'WSLC check',runId}); created=true;
    assert.match(task.id,/^[a-f0-9-]{36}$/); const path=task.id+'/';
    const where=`WHERE run_id='${runId}' AND id='${task.id}'`;
    await api('PATCH',path,200,{title:'API update'});
    assert.equal(sql(`SELECT title FROM tasks ${where}`),'API update');
    sql(`UPDATE tasks SET done=true ${where}`);
    assert.equal((await api('GET',path,200)).done,true);
    await api('DELETE',path,204);
    assert.equal(sql(`SELECT count(*) FROM tasks ${where}`),'0');
    console.log('PASS: API writes visible in SQL; SQL update visible in API; deletion confirmed.');
  } finally { if(created) sql(`DELETE FROM tasks WHERE run_id='${runId}'`); }
}
main().catch(e=>{console.error(e.message);process.exitCode=1});
