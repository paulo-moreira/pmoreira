// Fluxo de caixa simples — entradas (aulas recebidas + avulsas) e saídas por mês (regime de caixa)
async function renderCash(){
  if(!adminOpen){showPage('admin');return}
  if(!$('cashMonth').value)$('cashMonth').value=todayISO().slice(0,7);
  if(!$('cashDate').value)$('cashDate').value=todayISO();
  const m=$('cashMonth').value,[students,pays,cf]=await Promise.all([all('students'),all('payments'),all('cashflow')]);
  const nm=id=>students.find(s=>s.id===id)?.name||'Aluno';
  const mov=[...pays.map(p=>({auto:true,id:p.id,date:p.date,amount:p.amount,type:'in',desc:`Aulas · ${nm(p.studentId)}`})),...cf.map(c=>({auto:false,id:c.id,date:c.date,amount:c.amount,type:c.type,desc:c.description}))];
  const sg=x=>x.type==='in'?x.amount:-x.amount,sum=a=>a.reduce((t,x)=>t+x.amount,0);
  const list=mov.filter(x=>x.date.startsWith(m)).sort((a,b)=>b.date.localeCompare(a.date));
  const ent=sum(list.filter(x=>x.type==='in')),sai=sum(list.filter(x=>x.type==='out')),acc=mov.filter(x=>x.date.slice(0,7)<=m).reduce((t,x)=>t+sg(x),0);
  $('cashIn').textContent=brl(ent);$('cashOut').textContent=brl(sai);
  $('cashBal').textContent=brl(ent-sai);$('cashBal').className=ent-sai>=0?'pos':'neg';
  $('cashAcc').textContent=`Saldo acumulado até o fim do mês: ${brl(acc)}`;
  $('cashList').innerHTML=list.length?list.map(x=>`<div class="student-card"><div><strong>${esc(x.desc)}</strong><small>${fmtDate(x.date)}${x.auto?' · automático':''}</small></div><div class="actions"><b class="${x.type==='in'?'pos':'neg'}">${x.type==='in'?'+':'−'} ${brl(x.amount)}</b>${x.auto?'':`<button class="secondary" onclick="cashDel(${x.id})">Excluir</button>`}</div></div>`).join(''):'<div class="empty">Nenhuma movimentação neste mês.</div>';
}
$('cashMonth').onchange=renderCash;
$('cashForm').onsubmit=async e=>{
  e.preventDefault();const amount=parseFloat($('cashAmount').value),description=$('cashDesc').value.trim();
  if(!(amount>0)||!description){toast('Preencha descrição e valor.');return}
  const date=$('cashDate').value;await add('cashflow',{type:$('cashType').value,description,amount,date});
  $('cashDesc').value='';$('cashAmount').value='';$('cashMonth').value=date.slice(0,7);toast('Lançamento salvo.');renderCash();
};
window.cashDel=async id=>{if(confirm('Excluir este lançamento?')){await del('cashflow',id);renderCash()}};
