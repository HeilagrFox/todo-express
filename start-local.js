const {execFileSync}=require('node:child_process');
const psql=['todo-postgres','psql','-U','postgres','-d','todo'];
function secret(label) {
  process.stderr.write(label+' (hidden): ');
  const value=execFileSync('powershell.exe',['-NoProfile','-Command',"$p=Read-Host -AsSecureString; [Console]::Write([Net.NetworkCredential]::new('', $p).Password)"],{stdio:['inherit','pipe','inherit'],encoding:'utf8'});
  if (!value) throw Error('Empty input');
  return value;
}
const set=execFileSync('wslc',['exec',...psql,'-Atc',"SELECT rolpassword IS NOT NULL FROM pg_authid WHERE rolname='todo_app'"],{encoding:'utf8'}).replace(/\0/g,'').trim();
if(set==='f') {
  console.log('Set a password for todo_app; psql asks twice.');
  execFileSync('wslc',['exec','-it',...psql,'-c','\\password todo_app'],{stdio:'inherit'});
}
process.env.DATABASE_URL=`postgresql://todo_app:${encodeURIComponent(secret('Database password for todo_app'))}@127.0.0.1:55432/todo`;
process.env.API_TOKEN=secret('Choose your local API token');
process.env.MOODLE_LOGIN ||= 'local_student';
process.env.FULL_NAME ||= 'Local test profile';
process.env.HOST='127.0.0.1'; process.env.PORT='3000';
require('./src/server');
