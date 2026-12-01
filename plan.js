// Plano de aulas — tabela de alunos, horários, disciplina e assunto a ser ministrado
const WD=['Dom','Seg','Ter','Qua','Qui','Sex','Sáb'];
function addDaysISO(iso,n){const d=new Date(iso+'T12:00:00');d.setDate(d.getDate()+n);return`${d.getFullYear()}-${String(d.getMonth()+1).padStart(2,'0')}-${String(d.getDate()).padStart(2,'0')}`}

async function renderPlan(){
  if(!$('planFrom').value)$('planFrom').value=todayISO();
  if(!$('planTo').value)$('planTo').value=addDaysISO(todayISO(),7);
  const[students,lessons]=await Promise.all([all('students'),all('lessons')]);
  const sel=$('planStudent'),cur=sel.value;
  sel.innerHTML='<option value="">Todos os alunos</option>'+students.filter(s=>s.active!==false).sort((a,b)=>a.name.localeCompare(b.name)).map(s=>`<option value="${s.id}">${esc(s.name)}</option>`).join('');
  sel.value=cur;
  const from=$('planFrom').value,to=$('planTo').value,sid=Number(sel.value)||0;
  const rows=lessons.filter(l=>l.status!=='cancelled'&&l.date>=from&&l.date<=to&&(!sid||l.studentId===sid)).sort((a,b)=>(a.date+a.time).localeCompare(b.date+b.time));
  $('planBody').innerHTML=rows.length?rows.map(l=>{
    const end=minutesToTime(timeToMinutes(l.time)+l.duration),[y,m,d]=l.date.split('-'),wd=WD[new Date(l.date+'T12:00:00').getDay()];
    return`<tr><td><b>${wd} ${d}/${m}</b><small>${l.time}–${end}${l.status==='completed'?' ✓':''}</small></td><td>${esc(l.studentName)}</td><td>${esc(l.subject)}</td><td>${l.topic?esc(l.topic):'<span class="none">a definir</span>'}</td><td class="no-print"><button class="secondary ed" onclick="editTopic(${l.id})" aria-label="Editar disciplina e assunto">✎</button></td></tr>`}).join('')
    :'<tr><td colspan="5" class="empty">Nenhuma aula neste período.</td></tr>';
  $('planCount').textContent=rows.length?`${rows.length} aula(s) · ${new Set(rows.map(l=>l.studentId)).size} aluno(s) no período. ✓ = aula concluída.`:'';
}
window.editTopic=async id=>{
  const l=(await all('lessons')).find(x=>x.id===id);if(!l)return;
  const subj=prompt('Disciplina:',l.subject);if(subj===null)return;
  const topic=prompt('Assunto a ser ministrado:',l.topic||'');if(topic===null)return;
  l.subject=subj.trim()||l.subject;l.topic=topic.trim();await put('lessons',l);toast('Plano atualizado.');renderPlan();
};
['planFrom','planTo','planStudent'].forEach(i=>$(i).onchange=renderPlan);
