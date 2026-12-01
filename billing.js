// Módulo de faturamento — faturas mensais por aluno, recebimentos, recibo e cobrança por WhatsApp
const ST={paga:['Paga','ok'],parcial:['Parcial','mid'],aberta:['Aberta',''],vencida:['Vencida','bad']};
const MESES=['Jan','Fev','Mar','Abr','Mai','Jun','Jul','Ago','Set','Out','Nov','Dez'];
const totalOf=i=>Math.max(i.gross-(i.discount||0),0);
const paidOf=(pays,i)=>pays.filter(p=>p.studentId===i.studentId&&p.month===i.month).reduce((t,p)=>t+p.amount,0);
function statusOf(i,paid){const t=totalOf(i);if(t<=0.005||paid>=t-0.005)return'paga';if(i.dueDate<todayISO())return'vencida';return paid>0?'parcial':'aberta'}
function dueFor(month,day){let[y,m]=month.split('-').map(Number);m++;if(m>12){m=1;y++}const d=Math.min(day,new Date(y,m,0).getDate());return`${y}-${String(m).padStart(2,'0')}-${String(d).padStart(2,'0')}`}
function br2iso(t){const m=/^(\d{1,2})\/(\d{1,2})\/(\d{4})$/.exec((t||'').trim());if(!m)return null;const d=`${m[3]}-${m[2].padStart(2,'0')}-${m[1].padStart(2,'0')}`;return isNaN(new Date(d+'T12:00:00'))?null:d}
const refOf=m=>`${m.slice(5)}/${m.slice(0,4)}`;
const billData=async()=>{const[students,lessons,pays,invs]=await Promise.all([all('students'),all('lessons'),all('payments'),all('invoices')]);return{students,lessons,pays,invs}};

async function renderBilling(){
  if(!adminOpen){showPage('admin');return}
  if(!$('bilMonth').value)$('bilMonth').value=todayISO().slice(0,7);
  if(!$('bilDay').value)$('bilDay').value=localStorage.getItem('agenda-due-day')||10;
  if(!$('bilName').value)$('bilName').value=localStorage.getItem('agenda-receipt-name')||'';
  const m=$('bilMonth').value,{students,pays,invs}=await billData();
  const withPaid=invs.map(i=>{const paid=paidOf(pays,i);return{...i,total:totalOf(i),paid,status:statusOf(i,paid)}});
  const mon=withPaid.filter(i=>i.month===m);
  $('bilTotal').textContent=brl(mon.reduce((t,i)=>t+i.total,0));
  $('bilPaid').textContent=brl(mon.reduce((t,i)=>t+i.paid,0));
  $('bilOpen').textContent=brl(mon.reduce((t,i)=>t+Math.max(i.total-i.paid,0),0));

  const y=m.slice(0,4),byM=MESES.map((_,k)=>{const l=withPaid.filter(i=>i.month===`${y}-${String(k+1).padStart(2,'0')}`);return{f:l.reduce((t,i)=>t+i.total,0),r:l.reduce((t,i)=>t+i.paid,0)}});
  const max=Math.max(...byM.map(x=>x.f),1);
  $('bilBars').innerHTML=byM.map((x,k)=>`<div class="bar" title="${MESES[k]}: faturado ${brl(x.f)}, recebido ${brl(x.r)}"><i style="height:${x.f/max*100}%"></i><b style="height:${Math.min(x.r,x.f)/max*100}%"></b><span>${MESES[k]}</span></div>`).join('');
  const over=withPaid.filter(i=>i.status==='vencida'),ovSum=over.reduce((t,i)=>t+i.total-i.paid,0);
  $('bilOver').textContent=over.length?`⚠ ${over.length} fatura(s) vencida(s) em todos os meses, somando ${brl(ovSum)}.`:`Total de ${y}: ${brl(byM.reduce((t,x)=>t+x.r,0))} recebidos. Nenhuma fatura vencida.`;

  const f=$('bilFilter').value,list=mon.filter(i=>!f||i.status===f).sort((a,b)=>studentName(students,a).localeCompare(studentName(students,b)));
  $('bilList').innerHTML=list.length?list.map(i=>{const bal=Math.max(i.total-i.paid,0),[lb,cl]=ST[i.status];
    return`<div class="student-card inv"><div><strong>${esc(studentName(students,i))}</strong><small>Ref. ${refOf(i.month)} · vence ${fmtDate(i.dueDate)} · ${i.count} aula(s)</small><small>Total ${brl(i.total)}${i.discount?` (desc. ${brl(i.discount)})`:''} · pago ${brl(i.paid)} · saldo ${brl(bal)}</small></div><div class="actions"><span class="badge ${cl}">${lb}</span>${bal>0?`<button class="secondary" onclick="billPay(${i.id})">Receber</button><button class="secondary" onclick="billWhats(${i.id})">WhatsApp</button>`:''}<button class="secondary" onclick="billReceipt(${i.id})">Recibo</button><button class="secondary" onclick="billEdit(${i.id})">Editar</button><button class="secondary" onclick="billDel(${i.id})">Excluir</button></div></div>`}).join(''):'<div class="empty">Nenhuma fatura. Toque em “Gerar / atualizar faturas do mês”.</div>';
}
const studentName=(students,i)=>students.find(s=>s.id===i.studentId)?.name||'Aluno removido';
$('bilMonth').onchange=renderBilling;$('bilFilter').onchange=renderBilling;
$('bilName').onchange=()=>localStorage.setItem('agenda-receipt-name',$('bilName').value.trim());

$('bilGen').onclick=async()=>{
  const m=$('bilMonth').value;if(!m)return;
  const day=Math.min(Math.max(parseInt($('bilDay').value)||10,1),28);localStorage.setItem('agenda-due-day',day);
  const{students,lessons,invs}=await billData(),done=lessons.filter(l=>l.date.startsWith(m)&&l.status==='completed');
  let c=0,u=0;
  for(const id of new Set(done.map(l=>l.studentId))){
    const d=done.filter(l=>l.studentId===id),rate=students.find(s=>s.id===id)?.rate||0,gross=d.reduce((t,l)=>t+(l.price??rate),0),old=invs.find(i=>i.studentId===id&&i.month===m);
    if(old){if(old.gross!==gross||old.count!==d.length){old.gross=gross;old.count=d.length;await put('invoices',old);u++}}
    else{await add('invoices',{studentId:id,month:m,count:d.length,gross,discount:0,dueDate:dueFor(m,day),createdAt:todayISO()});c++}
  }
  toast(c||u?`${c} fatura(s) criada(s), ${u} atualizada(s).`:'Nenhuma aula concluída nova neste mês.');renderBilling();
};

const getInv=async id=>{const d=await billData(),i=d.invs.find(x=>x.id===id);return{...d,i,s:d.students.find(x=>x.id===i?.studentId)}};
window.billPay=async id=>{
  const{i,pays}=await getInv(id),bal=Math.max(totalOf(i)-paidOf(pays,i),0);
  const v=prompt('Valor recebido (R$):',String(bal).replace('.',','));if(v===null)return;
  const amount=parseFloat(v.replace(',','.'));if(!(amount>0)){toast('Valor inválido.');return}
  const method=prompt('Forma de pagamento (Pix, Dinheiro, Cartão, Transferência):','Pix');if(method===null)return;
  await add('payments',{studentId:i.studentId,month:i.month,amount,date:todayISO(),method:method.trim()||'—',invoiceId:i.id});toast('Recebimento registrado.');renderBilling();
};
window.billEdit=async id=>{
  const{i}=await getInv(id);
  const d=prompt('Desconto (R$):',String(i.discount||0).replace('.',','));if(d===null)return;
  const disc=parseFloat(d.replace(',','.'));if(isNaN(disc)||disc<0||disc>i.gross){toast('Desconto inválido.');return}
  const v=prompt('Vencimento (dd/mm/aaaa):',fmtDate(i.dueDate));if(v===null)return;
  const due=br2iso(v);if(!due){toast('Data inválida.');return}
  i.discount=disc;i.dueDate=due;await put('invoices',i);toast('Fatura atualizada.');renderBilling();
};
window.billDel=async id=>{if(confirm('Excluir esta fatura? Os pagamentos já lançados são mantidos.')){await del('invoices',id);renderBilling()}};
window.billWhats=async id=>{
  const{i,s,pays}=await getInv(id);let ph=(s?.phone||'').replace(/\D/g,'');if(!ph){toast('Cadastre o telefone na ficha do aluno.');return}if(ph.length<=11)ph='55'+ph;
  const paid=paidOf(pays,i),msg=`Olá${s.guardian?', '+s.guardian:''}! Fatura do reforço escolar de ${s.name} (${refOf(i.month)}): ${i.count} aula(s), total ${brl(totalOf(i))}, pago ${brl(paid)}, saldo ${brl(Math.max(totalOf(i)-paid,0))}. Vencimento: ${fmtDate(i.dueDate)}. Obrigada!`;
  window.open(`https://wa.me/${ph}?text=${encodeURIComponent(msg)}`,'_blank');
};
window.billReceipt=async id=>{
  const{i,s,pays}=await getInv(id),mine=pays.filter(p=>p.studentId===i.studentId&&p.month===i.month);
  if(!mine.length){toast('Registre um recebimento antes de emitir o recibo.');return}
  const paid=mine.reduce((t,p)=>t+p.amount,0),who=$('bilName').value.trim()||'Professor(a)';
  const rows=mine.map(p=>`<tr><td>${fmtDate(p.date)}</td><td>${esc(p.method||'—')}</td><td style="text-align:right">${brl(p.amount)}</td></tr>`).join('');
  const html=`<!doctype html><html lang="pt-BR"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Recibo</title><style>@media print{button{display:none}}</style><body style="font:15px system-ui;max-width:520px;margin:24px auto;padding:0 16px"><h2>Recibo de pagamento</h2><p>Recebi de <b>${esc(s?.guardian||s?.name||'')}</b> a quantia de <b>${brl(paid)}</b> referente às aulas de reforço escolar de <b>${esc(s?.name||'')}</b>, competência ${refOf(i.month)} (${i.count} aula(s)).</p><table style="width:100%;border-collapse:collapse" border="1" cellpadding="6"><tr><th>Data</th><th>Forma</th><th>Valor</th></tr>${rows}</table><p>Total da fatura: ${brl(totalOf(i))} · Saldo: ${brl(Math.max(totalOf(i)-paid,0))}</p><p style="margin-top:40px">${fmtDate(todayISO())}<br><br>______________________________<br>${esc(who)}</p><button onclick="print()" style="padding:10px 16px">Imprimir / Salvar PDF</button></body></html>`;
  const url=URL.createObjectURL(new Blob([html],{type:'text/html'}));
  if(!window.open(url,'_blank')){const a=document.createElement('a');a.href=url;a.download=`recibo-${i.month}.html`;a.click()}
};
