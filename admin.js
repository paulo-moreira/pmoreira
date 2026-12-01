// Área administrativa — financeiro, relatório mensal, histórico e segurança (PIN)
let adminOpen=false,adminRows=[];
const brl=n=>Number(n||0).toLocaleString('pt-BR',{style:'currency',currency:'BRL'});
const fmtDate=d=>d.split('-').reverse().join('/');
async function sha(t){const b=await crypto.subtle.digest('SHA-256',new TextEncoder().encode('agenda:'+t));return [...new Uint8Array(b)].map(x=>x.toString(16).padStart(2,'0')).join('')}
const validPin=v=>/^\d{4,8}$/.test(v);

window.lockAdmin=()=>{adminOpen=false;$('adminBody').hidden=true;$('adminLock').hidden=true;$('pinGate').hidden=false;$('pinInput').value=''};
$('adminLock').onclick=()=>{lockAdmin();renderAdmin()};

function renderAdmin(){
  if(adminOpen)return showAdmin();
  const has=localStorage.getItem('agenda-pin');
  $('pinGate').hidden=false;$('adminBody').hidden=true;$('adminLock').hidden=true;
  $('pinMsg').textContent=has?'Digite seu PIN para acessar a área administrativa.':'Primeiro acesso: crie um PIN de 4 a 8 números.';
  $('pinBtn').textContent=has?'Entrar':'Criar PIN';
}
$('pinGate').onsubmit=async e=>{
  e.preventDefault();const v=$('pinInput').value.trim();
  if(!validPin(v)){toast('Use de 4 a 8 números.');return}
  const saved=localStorage.getItem('agenda-pin'),h=await sha(v);
  if(!saved)localStorage.setItem('agenda-pin',h);
  else if(saved!==h){toast('PIN incorreto.');$('pinInput').value='';return}
  adminOpen=true;$('pinInput').value='';showAdmin();
};
$('admPin').onclick=async()=>{
  const v=prompt('Novo PIN (4 a 8 números):');if(v===null)return;
  if(!validPin(v.trim())){toast('PIN inválido.');return}
  localStorage.setItem('agenda-pin',await sha(v.trim()));toast('PIN alterado.');
};
$('adminMonth').onchange=showAdmin;

async function showAdmin(){
  $('pinGate').hidden=true;$('adminBody').hidden=false;$('adminLock').hidden=false;
  if(!$('adminMonth').value)$('adminMonth').value=todayISO().slice(0,7);
  const m=$('adminMonth').value;
  const [students,lessons,pays]=await Promise.all([all('students'),all('lessons'),all('payments')]);
  const ml=lessons.filter(l=>l.date.startsWith(m)).sort((a,b)=>(b.date+b.time).localeCompare(a.date+a.time));
  const mp=pays.filter(p=>p.month===m).sort((a,b)=>b.date.localeCompare(a.date));
  const done=ml.filter(l=>l.status==='completed'),canc=ml.filter(l=>l.status==='cancelled');
  const price=l=>l.price??(students.find(s=>s.id===l.studentId)?.rate||0);
  const name=id=>students.find(s=>s.id===id)?.name||ml.find(l=>l.studentId===id)?.studentName||'Aluno removido';

  const ids=[...new Set([...done.map(l=>l.studentId),...mp.map(p=>p.studentId)])];
  adminRows=ids.map(id=>{
    const d=done.filter(l=>l.studentId===id),due=d.reduce((t,l)=>t+price(l),0),paid=mp.filter(p=>p.studentId===id).reduce((t,p)=>t+p.amount,0);
    return{id,name:name(id),count:d.length,due,paid,balance:due-paid,noPrice:d.some(l=>!price(l))};
  }).sort((a,b)=>a.name.localeCompare(b.name));
  const tDue=adminRows.reduce((t,r)=>t+r.due,0),tPaid=adminRows.reduce((t,r)=>t+r.paid,0);

  $('admDone').textContent=done.length;$('admPaid').textContent=brl(tPaid);$('admDue').textContent=brl(Math.max(tDue-tPaid,0));
  $('admCancel').textContent=`${canc.length} aula(s) cancelada(s) e ${ml.filter(l=>l.status==='scheduled').length} ainda agendada(s) neste mês. Apenas aulas concluídas entram na cobrança.`;

  $('admStudents').innerHTML=adminRows.length?adminRows.map(r=>`<div class="student-card"><div><strong>${esc(r.name)}</strong><small>${r.count} aula(s) · devido ${brl(r.due)} · pago ${brl(r.paid)}</small>${r.noPrice?'<small class="warn">⚠ Defina o valor por aula na ficha do aluno</small>':''}</div><div class="actions"><span class="badge ${r.balance<=0?'ok':'bad'}">${r.balance<=0?'Em dia':'Falta '+brl(r.balance)}</span><button class="secondary" onclick="payStudent(${r.id},${Math.max(r.balance,0)})">＋ Pagamento</button></div></div>`).join(''):'<div class="empty">Nenhuma aula concluída neste mês.</div>';

  $('admPays').innerHTML=mp.length?mp.map(p=>`<div class="student-card"><div><strong>${esc(name(p.studentId))}</strong><small>${fmtDate(p.date)} · ${brl(p.amount)}</small></div><button class="secondary" onclick="delPay(${p.id})">Excluir</button></div>`).join(''):'<div class="empty">Nenhum pagamento registrado.</div>';

  const lab={scheduled:['Agendada',''],completed:['Concluída','ok'],cancelled:['Cancelada','bad']};
  $('admLessons').innerHTML=ml.length?ml.map(l=>`<div class="lesson-card"><div><strong>${fmtDate(l.date)} ${esc(l.time)} · ${esc(l.studentName)}</strong><small>${esc(l.subject)} · ${l.duration} min</small></div><div class="actions"><span class="badge ${lab[l.status][1]}">${lab[l.status][0]}</span><button class="secondary" onclick="delLesson(${l.id})">Excluir</button></div></div>`).join(''):'<div class="empty">Sem aulas neste mês.</div>';

  const arch=students.filter(s=>s.active===false);
  $('admArchived').innerHTML=arch.length?arch.map(s=>`<div class="student-card"><div><strong>${esc(s.name)}</strong></div><button class="secondary" onclick="restoreStudent(${s.id})">Reativar</button></div>`).join(''):'<div class="empty">Nenhum aluno arquivado.</div>';
}

window.payStudent=async(id,balance)=>{
  const v=prompt('Valor recebido (R$):',balance>0?String(balance).replace('.',','):'');if(v===null)return;
  const amount=parseFloat(v.replace(',','.'));if(!(amount>0)){toast('Valor inválido.');return}
  await add('payments',{studentId:id,month:$('adminMonth').value,amount,date:todayISO()});toast('Pagamento registrado.');showAdmin();
};
window.delPay=async id=>{if(confirm('Excluir este pagamento?')){await del('payments',id);showAdmin()}};
window.delLesson=async id=>{if(confirm('Excluir esta aula definitivamente? Prefira cancelar na Agenda para manter o histórico.')){await del('lessons',id);showAdmin()}};
window.restoreStudent=async id=>{const s=(await all('students')).find(x=>x.id===id);if(s){s.active=true;await put('students',s);toast('Aluno reativado.');showAdmin()}};

$('admCsv').onclick=()=>{
  const m=$('adminMonth').value,q=v=>`"${String(v).replace(/"/g,'""')}"`;
  const rows=[['Aluno','Aulas realizadas','Valor devido','Pago','Saldo'],...adminRows.map(r=>[r.name,r.count,r.due.toFixed(2).replace('.',','),r.paid.toFixed(2).replace('.',','),r.balance.toFixed(2).replace('.',',')])];
  const blob=new Blob(['\ufeff'+rows.map(r=>r.map(q).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'});
  const a=document.createElement('a');a.href=URL.createObjectURL(blob);a.download=`relatorio-${m}.csv`;a.click();URL.revokeObjectURL(a.href);
};
