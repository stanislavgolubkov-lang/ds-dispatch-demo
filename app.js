'use strict';
const $=(s)=>document.querySelector(s);
const e=(v='')=>String(v??'').replace(/[&<>"']/g,c=>({'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]));
const status=['Новая','Подтверждена','В пути','Доставлена','Закрыта'];
const color=['','blue','blue','amber','green'];
const demo=[
['DEMO-01','Море','Шанхай','Кишинёв','Демо Импорт','Демо Линия','София','В пути','2026-12-17','Оборудование','2 × 40 HC','DEMO-BL-01','DEMO-A / DEMO-B','','USD',5700,4900,0,0,0,false],
['DEMO-02','Авто','Бухарест','Кишинёв','Демо Ритейл','Демо Транс','Анна','Доставлена','2026-12-10','Упаковка','12 т · 68 м³','','','DEMO-TRK-02','EUR',1250,1000,800,800,50,false],
['DEMO-03','Авто','Стамбул','Бельцы','Демо Импорт','Демо Авто','София','Подтверждена','2026-12-19','Текстиль','8 т · 54 м³','','','DEMO-TRK-03','EUR',2800,2450,0,0,0,false],
['DEMO-04','Море','Мундра','Кишинёв','Демо Производство','Демо Линия','Максим','Доставлена','2026-12-09','Сырьё','1 × 20 GP','DEMO-BL-04','DEMO-C','','USD',3400,2850,3400,2850,140,true],
['DEMO-05','Авто','Варшава','Кишинёв','Демо Производство','Демо Транс','Максим','Закрыта','2026-12-08','Комплектующие','14 т · 79 м³','','','DEMO-TRK-05','EUR',2100,1750,2100,1750,40,true],
['DEMO-06','Море','Гуанчжоу','Бельцы','Демо Ритейл','','Анна','Новая','','Хозтовары','Сборный груз','','','','USD',null,null,0,0,0,false]
];
const keys='ref type from to client vendor owner state next cargo packaging bl container vehicle currency sell buy received paid extras docs'.split(' ');
const seed=()=>demo.map((v,i)=>({...Object.fromEntries(keys.map((k,j)=>[k,v[j]])),id:'demo'+i,via:v[1]==='Море'?'Констанца':'', invoice:i===1?'DEMO-INV-02':'',act:'',note:'',log:[],...(i===1?{actualStart:'2026-12-09',actualUnload:'2026-12-10',customsCleared:'2026-12-09'}:i===3?{actualStart:'2026-11-26',portArrival:'2026-12-07',actualUnload:'2026-12-09',customsCleared:'2026-12-08'}:{}),...(i===4?{actualStart:'2026-12-07',actualUnload:'2026-12-08',registeredDocs:[{id:'demo-cmr',name:'CMR',ref:'DEMO-CMR-05',state:'Проверен',note:''}]}:{})}));
const storageKey='ds-dispatch-demo-shipments-v1';
let rows=seed(), lastStored=null;
try{lastStored=localStorage.getItem(storageKey);if(lastStored){const a=JSON.parse(lastStored);if(Array.isArray(a)&&a.every(x=>x&&typeof x.id==='string'))rows=a;}}catch{}
const staleMessage='В другой вкладке есть более свежие данные. Скопируйте несохранённые поля, обновите страницу и повторите.';
const storageFresh=()=>{try{return localStorage.getItem(storageKey)===lastStored;}catch{return true;}};
const persistRows=updated=>{const snapshot=JSON.stringify(updated);localStorage.setItem(storageKey,snapshot);lastStored=snapshot;};
const work2026=false;
const workspaceRows=(all=rows)=>all;
const shipViewKey='ds-dispatch-demo-view-v1';
let shipView='list';
try{if(localStorage.getItem(shipViewKey)==='tiles')shipView='tiles';}catch{}
const f={q:'',state:'',owner:'',focus:'',company:'',role:''};let mode='Авто';let page='ship',current=null,timer;const main=$('#main'),drawer=$('#drawer');
const money=(v,c)=>v==null?'—':new Intl.NumberFormat('ru-MD',{maximumFractionDigits:2}).format(v)+' '+e(c);
const due=(x,kind)=>round((x[kind==='client'?'sell':'buy']??0)+(kind==='client'?0:(x.extras??0))-posted(x,kind==='client'?'in':'out'));
const docs=x=>receivedStage(x)&&!docCheck(x);
const billing=x=>(receivedStage(x)&&!fullySettled(x))||['client','vendor'].some(k=>(remaining(x,k)??0)<0);
const dates=x=>!receivedStage(x)&&((x.type==='Море'&&x.portArrival)?x.deliveryPlan:x.next)&&((x.type==='Море'&&x.portArrival)?x.deliveryPlan:x.next)<localToday();
const unloadMissing=x=>receivedStage(x)&&!deliveryCheck(x);
const problems=x=>x.source&&!x.source.manualState?x.source.status==='review'||Boolean(x.source.flags?.some(v=>!v.startsWith('В морских колонках')))||x.source.status==='customer'||x.source.status==='unpaid':!partyOK(x)||docs(x)||billing(x)||dates(x)||unloadMissing(x);
const at=(v)=>v&&/^\d{4}-\d{2}-\d{2}$/.test(v)?v.split('-').reverse().slice(0,2).join('.'):'—';
const options=(values,selected,blank='')=>(blank?'<option value="">'+e(blank)+'</option>':'')+values.map(v=>'<option'+(v===selected?' selected':'')+'>'+e(v)+'</option>').join('');
const hero=(_k,title,desc,button='')=>'<section class="page-title"><div><h1>'+e(title)+'</h1><p>'+e(desc)+'</p></div>'+button+'</section>';
function showToast(v){const n=$('#toast');n.textContent=v;clearTimeout(timer);timer=setTimeout(()=>{n.textContent=''},2500)}
const scopedMovements=()=>workspaceRows().filter(x=>x.type===mode);
const scopedRows=()=>scopedMovements().filter(x=>!x.source?.extra&&!x.trashedAt);
const resetFilters=()=>{Object.keys(f).forEach(k=>f[k]='');phase.value='all';};
function list(){const q=f.q.toLowerCase().trim();return scopedRows().filter(x=>(!f.company||String(x[f.role]||'').trim().toLocaleLowerCase('ru')===f.company.toLocaleLowerCase('ru'))&&(!f.state||x.state===f.state)&&(!f.owner||f.owner===x.owner)&&(!q||[x.ref,x.from,x.to,x.via,x.client,x.vendor,partyLabel('client',x.client),partyLabel('vendor',x.vendor),x.cargo,x.bl,x.container,x.vehicle,x.invoice,x.act,x.request,x.contract,x.clientRequest,x.clientContract,x.vendorRequest,x.vendorContract].some(v=>String(v||'').toLowerCase().includes(q)))&&(!f.focus||f.focus==='all'||(f.focus==='road'&&x.state==='В пути')||(f.focus==='docs'&&docs(x))||(f.focus==='billing'&&billing(x))||(f.focus==='attention'&&problems(x))));}
function table(list,context='ship'){
 const body=gridTable(['Перевозка','Стороны / менеджер','Статус','Выгрузка','Расчёты','Требует внимания'],list.map(x=>{
  const state=x.state==='Закрыта'&&stage(x)!=='done'?'На сверке':x.state;
  const flags=x.source&&!x.source.manualState
   ?[archiveStatus[x.source.status],...x.source.flags]
   :[...(!partyOK(x)?['Нет заказчика или перевозчика']:[]),...(docs(x)?['Документы']:[]),...(billing(x)?['Расчёты']:[]),...(dates(x)?['Просрочено']:[]),...(unloadMissing(x)?['Выгрузка не подтверждена']:[])];
  return [routeLink(x),partyName(x,'client')+'<small>Перевозчик: '+partyName(x,'vendor')+(x.owner?'<br>'+e(x.owner):'')+'</small>',
    '<span class="badge '+(color[status.indexOf(state)]||'')+'">'+e(state)+'</span>',
    (x.actualUnload?'Факт '+at(x.actualUnload):at(plannedDate(x))),
    '<small>Заказчик → DS</small>'+settlementText(x,'client')+'<small>DS → Перевозчик</small>'+settlementText(x,'vendor'),
    flags.length?'<span class="issue-note">'+e(flags.join(' · '))+'</span>':'—'];
 }),context==='tasks'?'Сейчас нет записей, требующих внимания.':'Перевозок не найдено.');
 return body+'<div class="footer-row">Записей: '+list.length+'</div>';
}

// Store only an opaque position in browser history, not shipment or company details.
const deskTrail=new Map(), deskSession=Math.random().toString(36).slice(2);
let deskDepth=0, deskIndex=0, deskSerial=0;
function deskSnapshot(party=null){
 return {page,mode,filters:{...f},phase:phase.value,role:partyRole,payTab,
  report:{...reportFilter},finance:{...financeFilter},y:window.scrollY,party,depth:deskDepth};
}
function deskNavigate(change,party=null){
 const enabled=typeof history!=='undefined'&&typeof window!=='undefined';
 if(enabled)deskTrail.set(deskIndex,deskSnapshot(party));
 if(drawer.open)drawer.close();
 change();
 if(enabled){
  deskDepth++;
  deskIndex=++deskSerial;
  deskTrail.set(deskIndex,deskSnapshot());
  history.pushState({dsDesk:deskSession,index:deskIndex},'');
 }
 render();
 if(enabled)window.scrollTo(0,0);
}
// Native dialog backdrops retarget clicks to the dialog itself. Only close
// when both ends of the pointer gesture are outside the visible panel.
const editedForms=new WeakSet();
function allowDiscard(dialog){
 return !Array.from(dialog.querySelectorAll('form')).some(form=>editedForms.has(form))||window.confirm('Закрыть карточку без сохранения изменений?');
}
function bindBackdropDismiss(dialog){
 if(!dialog)return;
 const markEdited=ev=>{if(ev.isTrusted&&ev.target.form)editedForms.add(ev.target.form);};
 dialog.addEventListener('input',markEdited);
 dialog.addEventListener('change',markEdited);
 dialog.addEventListener('cancel',ev=>{if(!allowDiscard(dialog))ev.preventDefault();});
 const onBackdrop=ev=>{
  if(!dialog.open||ev.target!==dialog)return false;
  const {left,right,top,bottom}=dialog.getBoundingClientRect();
  return ev.clientX<left||ev.clientX>=right||ev.clientY<top||ev.clientY>=bottom;
 };
 let startedOutside=false;
 dialog.addEventListener('pointerdown',ev=>{startedOutside=ev.button===0&&onBackdrop(ev);});
 dialog.addEventListener('pointercancel',()=>{startedOutside=false;});
 dialog.addEventListener('close',()=>{startedOutside=false;});
 dialog.addEventListener('click',ev=>{
  const dismiss=startedOutside&&ev.detail>0&&onBackdrop(ev);
  startedOutside=false;
  if(!dismiss)return;
  ev.stopPropagation();
  if(allowDiscard(dialog))dialog.close();
 });
}

function mountDeskNavigation(){
 const state=history.state;
 history.replaceState({...state,dsDesk:deskSession,index:0},'');
 deskTrail.set(0,deskSnapshot());
 window.addEventListener('popstate',ev=>{
  const next=ev.state?.dsDesk===deskSession?deskTrail.get(ev.state.index):null;
  if(!next)return;
  const print=$('#print-drawer');if(print?.open)print.close();
  const confirm=$('#trash-confirm');if(confirm?.open)confirm.close();
  if(drawer.open)drawer.close();
  deskIndex=ev.state.index;deskDepth=next.depth;
  ({page,mode,payTab}=next);partyRole=next.role;
  Object.assign(f,next.filters);phase.value=next.phase;
  Object.assign(reportFilter,next.report);Object.assign(financeFilter,next.finance);
  setMobileMenu(false);render();
  window.scrollTo(0,next.y);
  if(next.party&&page==='parties')editParty(next.party.role,next.party.key);
 });
}

function setTable(){const out=$('#table');if(out)out.innerHTML=stageTable(list());}
function render(){
 const back=$('[data-nav-back]');if(back)back.hidden=deskDepth===0;
 document.querySelectorAll('[data-page]').forEach(b=>b.dataset.page===page?b.setAttribute('aria-current','page'):b.removeAttribute('aria-current'));
 document.querySelectorAll('[data-mode]').forEach(b=>b.setAttribute('aria-pressed',String(b.dataset.mode===mode)));
 if(page==='ship'){
  main.innerHTML='<h1 class="sr-only">'+modeTitle()+'</h1>'+stages()+'<section class="panel desk" aria-label="Фильтры перевозок">'+
  '<div class="filters desk-filters"><input id="q" type="search" placeholder="Номер, маршрут, заказчик, перевозчик…" aria-label="Поиск по перевозкам" value="'+e(f.q)+'"><select id="owner" aria-label="Менеджер">'+options([...new Set(scopedRows().map(x=>x.owner).filter(Boolean))].sort(),f.owner,'Все менеджеры')+'</select><button type="button" class="sub" data-quick="attention" aria-pressed="'+(f.focus==='attention')+'">Требует внимания</button><button type="button" class="sub" data-reset>Сбросить</button>'+shipViewToggle()+'</div>'+
  (f.company?'<p class="party-filter">Контрагент: <strong>'+e(partyLabel(f.role,f.company))+'</strong> <button type="button" class="text-action" data-reset>Снять фильтр</button></p>':'')+'</section><div id="table"></div>';
  setTable();
 }
 if(page==='finance')main.innerHTML=financeView();
 if(page==='payments')main.innerHTML=payView();
 if(page==='documents')main.innerHTML=docView();
 if(page==='reports')main.innerHTML=reportView();
 if(page==='tasks'){main.innerHTML=hero('РАБОЧИЙ СТОЛ','Контроль','Сроки, недостающие документы и открытые расчёты.','')+'<section class="panel" style="margin-top:18px"><div class="panel-head"><h2>Требует внимания</h2></div>'+table(scopedRows().filter(problems),'tasks')+'</section>';}
 if(page==='parties'){main.innerHTML=partyView();}
 if(page==='trash'){main.innerHTML=trashView();}
 if(page==='guide'){main.innerHTML=hero('ТЕСТОВЫЙ КОНТУР','Как устроен прототип','Никаких рабочих контактов, ставок и документов. Все примеры вымышлены.')+'<div class="grid"><section class="panel tile"><h2>Один реестр, два режима</h2><p>Для моря: линия, коносамент, номера контейнеров, ETD и ETA. Для авто: перевозчик, машина, погрузка, таможня и выгрузка. Рабочая версия должна хранить этапы маршрута, контейнеры и окна дат отдельно, а не создавать новый заказ на каждую строку.</p></section><section class="panel tile"><h2>Расчёты отдельно от ставки</h2><p>Плановая выручка, себестоимость и допрасходы отделены от поступлений и выплат. Ставки по заявке задаются в EUR или USD. Фактический платёж хранится отдельно, а при пересчёте сохраняются дата и курс. Для MDL используется дата растаможки. Курс вводится вручную.</p></section><section class="panel tile"><h2>Что можно проверить сейчас</h2><p>Открыть карточку, изменить статус, внести частичную оплату, отметить документы и увидеть результат в «Контроле». Изменения остаются только в текущем браузере.</p></section><section class="panel tile"><h2>До работы с командой</h2><p>Нужны персональные аккаунты, доступы по ролям, резервные копии и журнал правок. Пилотный импорт должен показать, какие строки объединены, а какие требуют ручной сверки. Реальные данные сюда не вводите.</p></section></div>';}
}
const field=(k,l,x,{type='text',required=false,full=false,placeholder=''}={})=>'<label'+(full?' class="full"':'')+'>'+e(l)+'<input name="'+k+'" type="'+type+'" '+(type==='number'?'min="0" step="0.01" inputmode="decimal" ':'maxlength="180" ')+(required?'required ':'')+'value="'+e(x[k])+'" placeholder="'+e(placeholder)+'"></label>';
function select(k,l,v,opts){return '<label>'+e(l)+'<select name="'+k+'">'+options(opts,v)+'</select></label>'}
const typeFields=x=>x.type==='Море'?
 field('bl','Коносамент B/L',x)+field('container','Номера контейнеров',x,{full:true,placeholder:'Через запятую'})+field('start','План отправления (ETD)',x,{type:'date'})+field('next','План прибытия в порт (ETA)',x,{type:'date'})+field('deliveryPlan','План выгрузки у получателя',x,{type:'date'})+field('actualStart','Факт отправления',x,{type:'date'})+field('portArrival','Факт прибытия в порт',x,{type:'date'})+field('actualUnload','Факт выгрузки у получателя',x,{type:'date',full:true}):
 field('vehicle','Тягач / прицеп',x)+field('start','План погрузки',x,{type:'date'})+field('customs','План таможни',x,{type:'date'})+field('next','План выгрузки',x,{type:'date'})+field('actualStart','Факт погрузки',x,{type:'date'})+field('actualUnload','Факт выгрузки',x,{type:'date'});
function values(form,x){const v=Object.fromEntries(new FormData(form));for(const k of ['sell','buy','extras','received','paid','invoiceAmount'])if(k in v)v[k]=v[k]===''?null:Number(v[k]);v.docs=form.elements.docs.checked;return {...x,...v};}
function amounts(x){const margin=x.sell==null||x.buy==null?null:x.sell-x.buy-(x.extras??0);return cashDirections(x)+'<div class="margin-result">Плановая маржа DS: <b>'+money(margin,x.currency)+'</b></div>'+(entries(x).length?' <span class="tip">· Платежей из журнала: '+entries(x).length+'</span>':'');}
function edit(id){
 current=id?workspaceRows().find(x=>x.id===id&&!x.trashedAt):{ref:'TEST-'+String(rows.length+1).padStart(2,'0'),type:mode,state:'Новая',currency:'EUR',dataset:work2026?'ds2026':undefined,extras:0,received:0,paid:0,docs:false,log:[]};
 if(!current)return;
 const x=current;$('#detail').innerHTML='<header class="drawer-head"><div><h2>'+e(id?x.ref:'Новая перевозка')+'</h2><p class="tip">'+e(id?x.from+' → '+x.to:'Заполните маршрут и данные клиента')+'</p></div><button class="sub" data-close>Закрыть</button></header><form class="drawer-body" id="form"><fieldset><legend>Заявка и маршрут</legend><div class="fields">'+field('ref','Номер заявки',x,{required:true})+select('type','Перевозка',x.type,x.source?[x.type]:['Авто','Море'])+field('from','Откуда',x,{required:!x.source})+field('to','Куда',x,{required:!x.source})+field('via','Через',x)+field('owner','Менеджер',x)+select('state','Статус',x.state,x.state==='На сверке'?[...status,'На сверке']:status)+field('cargo','Груз',x)+field('packaging','Вес / объём или оборудование',x)+'</div></fieldset>'+(id&&!x.source?.extra?'<div class="deal-actions"><button type="submit" form="form" class="sub" data-after="document">Сохранить и добавить документ</button><button type="submit" form="form" class="sub" data-after="payment">Сохранить и записать платёж</button>'+docPrintButton(x)+'</div>':'')+sourceBlock(x)+partyRegister('client',x)+partyRegister('vendor',x)+legacyDocs(x)+'<fieldset><legend>Отслеживание</legend><div class="fields" id="typeFields">'+typeFields(x)+'</div></fieldset><fieldset><legend>Расчёты</legend><div class="fields">'+select('currency','Валюта заявки и ставок',x.currency,x.currency==='MDL'?['MDL','EUR','USD']:!x.currency?['','EUR','USD']:['EUR','USD'])+field('customsCleared','Дата растаможки (факт)',x,{type:'date'})+field('sell','Ставка клиенту',x,{type:'number'})+field('buy','Ставка поставщика',x,{type:'number'})+field('extras','Допрасходы',x,{type:'number'})+(x.received||x.paid?'<p class="full tip">Исторические суммы без даты показаны ниже. Новые оплаты добавляйте через журнал.</p>':'')+'</div><div id="ledger" class="ledger">'+amounts(x)+'</div></fieldset><fieldset><legend>Документы и заметки</legend><div class="fields">'+field('invoice','Счёт на оплату №',x)+field('invoiceDate','Дата счёта',x,{type:'date'})+field('invoiceAmount','Сумма счёта',x,{type:'number'})+select('invoiceCurrency','Валюта счёта',x.invoiceCurrency||x.currency,['EUR','USD','MDL','RON','GBP','CHF','PLN','TRY','CNY'])+field('act','Акт выполненных работ №',x)+field('actDate','Дата акта',x,{type:'date'})+'<p class="full tip">Валюта счёта не меняет валюту взаиморасчётов.</p>'+'<label class="full inline"><input name="docs" type="checkbox" '+(x.docs?'checked':'')+'> Полный комплект получен</label><label class="full">Заметка<textarea name="note" maxlength="800" rows="3">'+e(x.note)+'</textarea></label></div></fieldset>'+(x.log?.length?'<fieldset><legend>История изменений</legend><ul class="history">'+x.log.map(z=>'<li>'+e(z)+'</li>').join('')+'</ul></fieldset>':'')+'<div class="drawer-actions"><button class="action" type="submit">Сохранить</button><button class="sub" type="button" data-close>Отмена</button><span class="feedback" id="feedback" role="alert"></span></div>'+(id?'<div class="remove-card"><button type="button" class="sub danger-text" data-trash-order="'+e(id)+'">Удалить карточку</button></div>':'')+'</form>';drawer.showModal();drawer.scrollTop=0;
 const form=$('#form');
 if(x.currency&&(entries(x).length||posted(x,'in')||posted(x,'out'))){form.elements.currency.disabled=true;form.elements.currency.title='Валюта зафиксирована: есть платежи в журнале.';}
 if(entries(x).some(p=>p.currency==='MDL'&&p.rateDate&&x.currency!=='MDL')){form.elements.customsCleared.disabled=true;form.elements.customsCleared.title='Дата зафиксирована в платежах в MDL.';}

 form.addEventListener('input',()=>{$('#ledger').innerHTML=amounts(values(form,current));});
 form.elements.type.addEventListener('change',()=>{current=values(form,current);$('#typeFields').innerHTML=typeFields(current);});
 form.addEventListener('submit',async ev=>{
  ev.preventDefault(); const v=values(form,current);['ref','from','to','client','owner','vendor','via','cargo','packaging','invoice','act','clientRequest','clientContract','vendorRequest','vendorContract'].forEach(k=>v[k]=String(v[k]||'').trim());
  const feedback=$('#feedback'); if(!storageFresh()){feedback.textContent=staleMessage;return;} if(!v.ref||(!v.source&&(!v.from||!v.to||!partyOK(v)))){feedback.textContent='Заполните номер, маршрут, заказчика и перевозчика.';return;}
  const legacyError=moveLegacy(v);if(legacyError){feedback.textContent=legacyError;return;}
  if(workspaceRows().some(y=>y.id!==id&&y.ref.toLowerCase()===v.ref.toLowerCase())){feedback.textContent='Такой номер уже есть в реестре.';form.elements.ref.focus();return;}
  if(v.customsCleared&&v.customsCleared>localToday()){feedback.textContent='Укажите фактическую дату растаможки, не будущую.';return;}
  const chronology=dateError(v);if(chronology){feedback.textContent=chronology;return;}
  const original=rows.find(y=>y.id===id);
  if(original&&v.type!==original.type&&(original.actualStart||receivedStage(original)||original.state==='В пути'||documentsFor(original).length||posted(original,'in')||posted(original,'out'))){feedback.textContent='Тип уже используется в перевозке, документах или платежах. Верните исходный тип.';return;}
  const previous=original?.state||'Новая';
  if(['В пути','Доставлена','Закрыта'].includes(previous)&&['Новая','Подтверждена'].includes(v.state)){feedback.textContent='Нельзя вернуть начатую перевозку в черновик. Оставьте текущий этап и исправьте нужные поля.';return;}
  if(['Доставлена','Закрыта'].includes(previous)&&v.state==='В пути'){feedback.textContent='Нельзя вернуть выгруженную перевозку в «В пути». Исправьте данные на этапе «Доставлена».';return;}
  if(v.state==='В пути'&&(previous==='Новая'||!v.actualStart)){feedback.textContent='Сначала сохраните подтверждение и укажите фактическую погрузку или отправление.';return;}
  if(v.state==='Доставлена'&&(!['В пути','Доставлена','Закрыта'].includes(previous)||!deliveryCheck(v))){feedback.textContent='Сначала переведите сделку в «В пути» и заполните фактические даты доставки.';return;}
  if(v.state==='Закрыта'&&!(original?.source?.status==='settled'&&original.state===v.state)){
   const reasons=workflowIssues(v);
   if(!['Доставлена','Закрыта'].includes(previous))reasons.unshift('Сначала сохраните статус «Доставлена».');
   if(reasons.length){feedback.textContent=reasons.join(' ');return;}
  }
  if(original?.source&&original.state!==v.state)v.source={...v.source,manualState:true};
  if(v.type==='Авто'){v.bl='';v.container='';v.portArrival='';v.deliveryPlan='';}else{v.vehicle='';v.customs='';}
  v.id=id||((globalThis.crypto&&crypto.randomUUID)?crypto.randomUUID():Date.now().toString(36)); const stamp=new Date().toLocaleString('ru-MD',{dateStyle:'short',timeStyle:'short'});v.log=[stamp+' · '+(!original?'Запись создана':original.state!==v.state?'Статус: '+original.state+' → '+v.state:'Карточка изменена'),...(v.log||[])].slice(0,10);
  const updated=id?rows.map(y=>y.id===id?v:y):[v,...rows];try{await saveData(updated);}catch(error){feedback.textContent=error.message;return;}const follow=ev.submitter?.dataset.after;drawer.close();if((page==='ship'||follow)&&mode!==v.type){mode=v.type;resetFilters();}render();showToast('Перевозка сохранена '+saveLocation());
  if(['payment','document'].includes(follow))addEntry(follow,v.id,undefined,v.id);
 });
}
document.body.addEventListener('click',ev=>{
 const row=ev.target.closest('tr.shipment-open-row');
 if(!row||ev.defaultPrevented||ev.target.closest('button,a,input,select,textarea,label,summary,[contenteditable],[role="button"]'))return;
 const selection=document.getSelection?.();
 if(selection&&!selection.isCollapsed&&row.contains(selection.anchorNode))return;
 row.querySelector('button[data-open]')?.click();
});
document.body.addEventListener('click',ev=>{const b=ev.target.closest('button');if(!b)return;if(b.dataset.trashOrder){confirmTrash('order',b.dataset.trashOrder);return;}if(b.dataset.trashParty){confirmTrash('party',b.dataset.trashParty,b.dataset.trashRole);return;}if(b.dataset.restoreOrder){restoreTrash('order',b.dataset.restoreOrder);return;}if(b.dataset.restoreParty){restoreTrash('party',b.dataset.restoreParty,b.dataset.restoreRole);return;}if(b.hasAttribute('data-nav-back')){history.back();return;}if(b.dataset.backToOrder){if(allowDiscard(drawer))edit(b.dataset.backToOrder);return;}if(b.hasAttribute('data-close')){if(allowDiscard(drawer))drawer.close();return;}if(b.dataset.printDeal){openPrint(b.dataset.printDeal,b.dataset.printKind);return;}if(b.dataset.shipView){shipView=b.dataset.shipView==='tiles'?'tiles':'list';try{localStorage.setItem(shipViewKey,shipView);}catch{}main.querySelectorAll('[data-ship-view]').forEach(x=>x.setAttribute('aria-pressed',String(x.dataset.shipView===shipView)));setTable();return;}if(b.dataset.mode){if(mode!==b.dataset.mode){resetFilters();reportFilter.owner='';}mode=b.dataset.mode;if(page==='guide')page='ship';render();return;}if(b.hasAttribute('data-menu-toggle')){setMobileMenu(b.getAttribute('aria-expanded')!=='true');return;}if(b.dataset.page){setMobileMenu(false);b.closest('details')?.removeAttribute('open');if(page!==b.dataset.page)deskNavigate(()=>{page=b.dataset.page;});return;}if(b.dataset.partyView){setPartyLayout(b.dataset.partyView);return;}if(b.dataset.partyRole){partyRole=b.dataset.partyRole;render();document.querySelector('[data-party-role='+partyRole+']')?.focus();return;}if(b.dataset.payView){payTab=b.dataset.payView;render();document.querySelector('[data-pay-view='+payTab+']')?.focus();return;}if(b.hasAttribute('data-add-pay')){addEntry('payment',b.dataset.addPay,b.dataset.direction);return;}if(b.hasAttribute('data-add-doc')){addEntry('document',b.dataset.addDoc);return;}if(b.hasAttribute('data-export')){exportReport();return;}if(b.hasAttribute('data-clear-finance')){financeFilter.from=financeFilter.to='';render();document.querySelector('[data-finance=from]')?.focus();return;}if(b.hasAttribute('data-clear-report')){Object.keys(reportFilter).forEach(k=>reportFilter[k]='');render();$('#report-from')?.focus();return;}if(b.hasAttribute('data-new')){edit();return;}if(b.dataset.open){edit(b.dataset.open);return;}if(b.dataset.stage){phase.value=phase.value===b.dataset.stage?'all':b.dataset.stage;render();document.querySelector('[data-stage="'+b.dataset.stage+'"]')?.focus();return;}if(b.dataset.quick){f.focus=f.focus===b.dataset.quick?'':b.dataset.quick;render();return;}if(b.hasAttribute('data-reset')){resetFilters();render();return;}if(b.dataset.partyCard){editParty(b.dataset.partyCardRole,b.dataset.partyCard);return;}if(b.dataset.company){
 const role=b.dataset.companyRole, kind=b.dataset.companyMode;
 if(!['client','vendor'].includes(role)||!['Авто','Море'].includes(kind))return;
 deskNavigate(()=>{resetFilters();mode=kind;f.company=b.dataset.company;f.role=role;page='ship';},{role,key:partyKey(b.dataset.company)});
 }});

main.addEventListener('input',ev=>{if(ev.target.id==='q'){f.q=ev.target.value;setTable();}});
main.addEventListener('change',ev=>{if(['state','owner'].includes(ev.target.id)){f[ev.target.id]=ev.target.value;setTable();}});
const reportFilter={from:'',to:'',owner:''};
const payLabel={in:'Поступление',out:'Выплата',refundIn:'Возврат клиенту',refundOut:'Возврат от поставщика'};
const docStates=['Ожидается','Получен','Проверен'];
const docNames=()=>mode==='Море'?['Коносамент B/L','Инвойс','Упаковочный лист','Заявка','Контракт','Счёт на оплату','Акт','Таможенный документ','Другое']:['CMR','Инвойс','Упаковочный лист','Заявка','Контракт','Счёт на оплату','Акт','Таможенный документ','Другое'];
const round=v=>Math.round((v+Number.EPSILON)*100)/100;
const entries=x=>Array.isArray(x.payments)?x.payments:[];
// Rates are in units of the actual payment currency per one unit of the request currency.
const equivalent=(amount,rate)=>round(amount/rate);
const inRequest=p=>p.requestAmount===null?0:p.requestAmount??p.amount;
const posted=(x,kind)=>round(Number(x[kind==='in'?'received':'paid']??0)+entries(x).reduce((a,p)=>a+(p.kind===kind?inRequest(p):p.kind===(kind==='in'?'refundIn':'refundOut')?-inRequest(p):0),0));
const plannedDate=x=>x.type==='Море'?(x.deliveryPlan||x.next):x.next;
const reportRows=()=>scopedRows().filter(x=>{const date=plannedDate(x);return (!reportFilter.owner||x.owner===reportFilter.owner)&&(!(reportFilter.from||reportFilter.to)||(date&&(!reportFilter.from||date>=reportFilter.from)&&(!reportFilter.to||date<=reportFilter.to)));});
const modeTitle=()=>mode==='Море'?'Морские перевозки':'Наземные перевозки';
const routeLink=x=>(x.trashedAt?'<strong>'+e(x.ref)+'</strong><small>В корзине</small>':'<button type="button" class="rowopen" data-open="'+e(x.id)+'">'+e(x.ref)+'</button>')+'<small>'+e(x.from)+' → '+e(x.to)+'</small>';
const gridTable=(heads,lines,empty)=>scopedTable(heads,lines,empty);
const panel=(title,content,desc='')=>'<section class="panel section-gap"><div class="panel-head"><div><h2>'+e(title)+'</h2>'+(desc?'<p class="tip">'+e(desc)+'</p>':'')+'</div></div>'+content+'</section>';
const orderSelect=(id)=>'<label>Перевозка<select name="order" required><option value="">Выберите заявку</option>'+scopedRows().map(x=>'<option value="'+e(x.id)+'"'+(x.id===id?' selected':'')+'>'+e(x.ref+' · '+x.from+' → '+x.to)+'</option>').join('')+'</select></label>';
let partyRole='vendor';
const partyViewKey='ds-dispatch-demo-party-view-v1';
const readPartyView=()=>{try{return localStorage.getItem(partyViewKey)==='list'?'list':'cards';}catch{return 'cards';}};
let partyLayout=readPartyView();
function setPartyLayout(layout){
 partyLayout=layout==='list'?'list':'cards';
 try{localStorage.setItem(partyViewKey,partyLayout);}catch{}
 render();
 $('[data-party-view="'+partyLayout+'"]')?.focus();
}
const partyKey=name=>String(name||'').trim().toLocaleLowerCase('ru');
const partyStorageKey='ds-dispatch-demo-parties-v1';
const saveLocation=()=> 'в этом браузере';
async function saveData(nextRows=rows,nextParties=readPartyProfiles(),localTarget='rows'){
 if(!storageFresh())throw Error(staleMessage);
 if(localTarget==='rows'){persistRows(nextRows);rows=nextRows;}
 else localStorage.setItem(partyStorageKey,JSON.stringify(nextParties));
}
const partyScope=()=>work2026?'archive':'demo';
let partyCacheRaw, partyCache={};
function readPartyProfiles(){
 try{
  const raw=localStorage.getItem(partyStorageKey)||'{}';
  if(raw!==partyCacheRaw){const value=JSON.parse(raw);partyCache=value&&typeof value==='object'&&!Array.isArray(value)?value:{};partyCacheRaw=raw;}
  return partyCache;
 }catch{return {};}
}
const partyProfileKey=(role,name)=>JSON.stringify([partyScope(),role,partyKey(name)]);
const partyProfile=(role,name,profiles=readPartyProfiles())=>profiles[partyProfileKey(role,name)]||{};
const partyLabel=(role,name)=>partyProfile(role,name).name||String(name||'').trim();
function partyGroups(role,{includeHidden=false}={}){
 const profiles=readPartyProfiles();
 const groups=new Map();
 for(const x of workspaceRows()){
  const name=String(x[role]||'').trim(), key=partyKey(name);
  if(!key||x.source?.extra||x.trashedAt||(!includeHidden&&partyProfile(role,name,profiles).trashedAt))continue;
  if(!groups.has(key))groups.set(key,{name,byType:new Map(),orders:[]});
  const g=groups.get(key);
  g.byType.set(x.type,(g.byType.get(x.type)||0)+1);
  g.orders.push(x);
 }
 return groups;
}
const contractRef=v=>typeof v==='string'&&/[^\s—–-]/.test(v);
function hasPartyContract(orders,role){
 if(!['client','vendor'].includes(role))return false;
 return orders.some(x=>contractRef(x[role+'Contract'])||
  (Array.isArray(x.registeredDocs)&&x.registeredDocs.some(d=>d?.name==='Контракт'&&d.side===role&&
   ['Получен','Проверен'].includes(d.state)&&contractRef(d.ref))));
}
function partyContractBadge(orders,role){
 const exists=hasPartyContract(orders,role);
 const label=exists?'Контракт зарегистрирован':'Контракт не зарегистрирован';
 return '<span class="party-contract '+(exists?'has-contract':'no-contract')+'" role="img" aria-label="'+label+'" title="'+label+'">'+
  '<svg aria-hidden="true" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="1.8" stroke-linecap="round" stroke-linejoin="round"><path d="M13 3H6a1 1 0 0 0-1 1v16a1 1 0 0 0 1 1h12a1 1 0 0 0 1-1V9zM13 3v6h6"/><path d="'+(exists?'m8.5 14 2.5 2.5 4.5-4.5':'m9.5 12.5 5 5m0-5-5 5')+'"/></svg></span>';
}
const partyTypes=[['Авто','Наземные','green'],['Море','Морские','blue']];
function partyModes(byType){
 return '<span class="party-modes">'+partyTypes.filter(([key])=>byType.has(key)).map(([key,label,tone])=>'<span class="badge '+tone+'">'+label+' · '+byType.get(key)+'</span>').join('')+'</span>';
}
function partyItem({name,byType,profile,orders},layout,role){
 const title='<strong class="party-card-name">'+e(profile.name||name)+'</strong>';
 const contact=profile.contact?'<span class="tip">'+e(profile.contact)+'</span>':'';
 const contract=partyContractBadge(orders,role);
 const modes=partyModes(byType);
 const isList=layout==='list';
 const body=isList?'<span class="party-list-name">'+title+contact+'</span>'+modes+contract:'<span class="party-card-title">'+title+contract+'</span>'+contact+modes;
 const button='<button type="button" class="'+(isList?'party-list-row':'party-card')+'" data-party-card="'+e(partyKey(name))+'" data-party-card-role="'+role+'" aria-haspopup="dialog">'+body+'</button>';
 return isList?'<li>'+button+'</li>':button;
}
function partyView(){
 const groups={vendor:partyGroups('vendor'),client:partyGroups('client')};
 const profiles=readPartyProfiles();
 const cards=[...groups[partyRole].values()].map(card=>({...card,profile:partyProfile(partyRole,card.name,profiles)})).sort((a,b)=>(a.profile.name||a.name).localeCompare(b.profile.name||b.name,'ru'));
 const roles='<div class="compact-tabs" role="group" aria-label="Роль контрагента">'+[['vendor','Перевозчики'],['client','Заказчики']].map(([k,label])=>'<button type="button" data-party-role="'+k+'" aria-pressed="'+(partyRole===k)+'">'+label+' <span class="tab-count">'+groups[k].size+'</span></button>').join('')+'</div>';
 const toggle='<div class="ship-view party-view-toggle" role="group" aria-label="Вид контрагентов">'+[['cards','Карточки'],['list','Список']].map(([k,label])=>'<button type="button" data-party-view="'+k+'" aria-pressed="'+(partyLayout===k)+'">'+label+'</button>').join('')+'</div>';
 const items=cards.map(card=>partyItem(card,partyLayout,partyRole)).join('');
 const view=cards.length?(partyLayout==='list'?'<ul class="party-list" aria-label="Список компаний">'+items+'</ul>':'<div class="party-grid">'+items+'</div>'):'<div class="empty">Нет контрагентов в этой вкладке.</div>';
 return hero('','Контрагенты','Нажмите на компанию, чтобы посмотреть и изменить её данные.')+'<section class="panel"><div class="party-toolbar">'+roles+toggle+'</div>'+view+'</section>';
}
const partyFields=[['name','Название компании','text',true],['contact','Контактное лицо'],['phone','Телефон','tel'],['email','Электронная почта','email'],['taxId','Фискальный код / IDNO'],['vat','Номер НДС'],['address','Юридический адрес','text',true],['iban','IBAN / расчётный счёт'],['bank','Банк / SWIFT']];
function editParty(role,key){
 if(!['client','vendor'].includes(role))return;
 const g=partyGroups(role).get(key);
 if(!g)return;
 const initial=partyProfile(role,g.name), values={...initial,name:initial.name||g.name};
 const header='<header class="drawer-head party-heading"><div><h2 id="party-heading">'+e(values.name)+'</h2><p class="tip party-heading-status">'+sideLabels[role]+partyContractBadge(g.orders,role)+'</p></div><button type="button" class="sub" data-close>Закрыть</button></header>';
 const inputs=partyFields.map(([k,label,type,full])=>field(k,label,values,{type,required:k==='name',full})).join('');
 const linked=partyTypes.filter(([type])=>g.byType.has(type)).map(([type,label,tone])=>'<button type="button" class="badge '+tone+'" data-company="'+e(g.name)+'" data-company-role="'+role+'" data-company-mode="'+type+'">'+label+' · '+g.byType.get(type)+'</button>').join('');
 $('#detail').innerHTML=header+'<form class="drawer-body" id="party-form"><fieldset><legend>Данные компании</legend><div class="fields">'+inputs+'<label class="full">Примечания<textarea name="note" maxlength="1200" rows="3">'+e(initial.note)+'</textarea></label>'+(initial.name&&initial.name!==g.name?'<p class="full tip">В исходных перевозках: '+e(g.name)+'</p>':'')+'</div></fieldset><fieldset><legend>Связанные перевозки</legend><div class="party-modes">'+linked+'</div></fieldset><p class="tip">Изменения сохраняются '+saveLocation()+'. История перевозок и расчёты не меняются.</p><div class="drawer-actions"><button type="submit" class="action">Сохранить</button><button type="button" class="sub" data-close>Отмена</button><span class="feedback" role="alert"></span></div><div class="remove-card"><button type="button" class="sub danger-text" data-trash-party="'+e(key)+'" data-trash-role="'+role+'">Удалить карточку</button></div></form>';
 drawer.setAttribute('aria-labelledby','party-heading');
 drawer.addEventListener('close',()=>drawer.removeAttribute('aria-labelledby'),{once:true});
 if(!drawer.open)drawer.showModal();
 drawer.scrollTop=0;
 const form=$('#party-form');
 form.addEventListener('submit',async ev=>{
  ev.preventDefault();
  const data=new FormData(form);
  const next=Object.fromEntries([...partyFields.map(([k])=>k),'note'].map(k=>[k,String(data.get(k)||'').trim()]));
  const feedback=form.querySelector('.feedback');
  if(!next.name){feedback.textContent='Введите название компании.';return;}
  const all=readPartyProfiles();
  const id=partyProfileKey(role,g.name);
  if(JSON.stringify(all[id]||{})!==JSON.stringify(initial)){feedback.textContent='Эту карточку уже изменили в другой вкладке. Откройте её заново.';return;}
  const newKey=partyKey(next.name);
  if(newKey!==partyKey(values.name)&&[...partyGroups(role).entries()].some(([k,p])=>k!==key&&(k===newKey||partyKey(partyProfile(role,p.name,all).name)===newKey))){feedback.textContent='Карточка с таким названием уже есть в этой вкладке.';return;}
  try{await saveData(rows,{...all,[id]:next},'parties');}
  catch(error){feedback.textContent=error.message;return;}
  drawer.close();render();
  main.querySelectorAll('[data-party-card]').forEach(b=>{if(b.dataset.partyCard===key)b.focus();});
  showToast('Карточка сохранена '+saveLocation());
 });
}

const trashRoleOK=role=>['client','vendor'].includes(role);
const withTrashState=(record,trashed)=>{
 const next={...record};
 if(trashed)next.trashedAt=new Date().toISOString();
 else delete next.trashedAt;
 return next;
};
function trashedParties(profiles=readPartyProfiles()){
 return Object.entries(profiles).flatMap(([id,profile])=>{
  if(!profile?.trashedAt)return [];
  try{
   const [scope,role,key]=JSON.parse(id);
   return scope===partyScope()&&trashRoleOK(role)&&typeof key==='string'?[{role,key,profile}]:[];
  }catch{return [];}
 });
}
async function changeTrash(kind,key,role,trashed,expected){
 if(kind==='order'){
  if(!storageFresh())return staleMessage;
  const x=workspaceRows().find(v=>v.id===key);
  if(!x||Boolean(x.trashedAt)===trashed||(expected&&x!==expected))return 'Карточка уже изменена. Откройте её заново.';
  try{const updated=rows.map(v=>v===x?withTrashState(v,trashed):v);await saveData(updated);}
  catch(error){return error.message;}
 }else if(kind==='party'&&trashRoleOK(role)){
  const profiles=readPartyProfiles(),id=partyProfileKey(role,key),profile=profiles[id]||{};
  const group=partyGroups(role,{includeHidden:true}).get(key);
  if((trashed&&!group)||Boolean(profile.trashedAt)===trashed||(expected&&JSON.stringify(profile)!==expected))return 'Карточка уже изменена. Откройте её заново.';
  try{
   const next=withTrashState(trashed?{...profile,name:profile.name||group.name}:profile,trashed);
   await saveData(rows,{...profiles,[id]:next},'parties');
  }catch(error){return error.message;}
 }else return 'Карточка не найдена.';
 return '';
}
function confirmTrash(kind,key,role){
 const order=kind==='order'?workspaceRows().find(x=>x.id===key&&!x.trashedAt):null;
 const party=kind==='party'&&trashRoleOK(role)?partyGroups(role).get(key):null;
 if(!order&&!party)return;
 const profile=party?partyProfile(role,party.name):null;
 const label=order?(order.ref||'Перевозка'):(profile.name||party.name);
 const dialog=$('#trash-confirm');
 dialog.innerHTML='<h2 id="trash-heading">Удалить карточку?</h2><p><strong>'+e(label)+'</strong></p><p>'+(order?'Перевозка исчезнет из рабочего списка. Документы сохранятся в карточке, а платежи останутся в журнале и финансах.':'Компания исчезнет из справочника. Связанные перевозки, договоры и платежи останутся.')+' Карточку можно восстановить из корзины.</p><div class="trash-buttons"><button type="button" class="sub" data-trash-cancel autofocus>Отмена</button><button type="button" class="action danger-fill" data-trash-confirm>Удалить</button></div><p class="feedback" role="alert"></p>';
 dialog.querySelector('[data-trash-cancel]').onclick=()=>dialog.close();
 dialog.querySelector('[data-trash-confirm]').onclick=async()=>{
  const error=await changeTrash(kind,key,role,true,order||JSON.stringify(profile));
  if(error){dialog.querySelector('.feedback').textContent=error;return;}
  dialog.close();if(drawer.open)drawer.close();
  render();showToast('Карточка перенесена в корзину');
 };
 dialog.showModal();
}
async function restoreTrash(kind,key,role){
 const error=await changeTrash(kind,key,role,false);
 render();showToast(error||'Карточка восстановлена');
}
function trashView(){
 const orders=workspaceRows().filter(x=>x.trashedAt);
 const companies=trashedParties();
 const restore=(kind,key,role='')=>'<button type="button" class="sub" data-restore-'+kind+'="'+e(key)+'"'+(role?' data-restore-role="'+role+'"':'')+'>Восстановить</button>';
 return hero('','Корзина','Карточки можно восстановить. Корзина сохраняется '+saveLocation()+'.')+
  panel('Перевозки',scopedTable(['Заявка','Маршрут','Действие'],orders.map(x=>[e(x.ref),e([x.from,x.to].filter(Boolean).join(' → ')),restore('order',x.id)]),'Удалённых перевозок нет.'))+
  panel('Контрагенты',scopedTable(['Компания','Роль','Действие'],companies.map(x=>[e(x.profile.name||x.key),sideLabels[x.role],restore('party',x.key,x.role)]),'Удалённых контрагентов нет.'));
}

let payTab='journal';
const cashFlow={
 in:['company','DS Forward','client','income'],
 out:['DS Forward','company','vendor','expense'],
 refundIn:['DS Forward','company','client','expense'],
 refundOut:['company','DS Forward','vendor','income']
};
const partyName=(x,side)=>e(partyLabel(side,x[side])||'Не указан');
const dealMemo=x=>e(x.note?.trim()||'—');
const paymentEvidence=(x,kind)=>{
 const side=kind==='in'?'client':'vendor';
 if(!unresolvedHistory(x,side))return money(posted(x,kind),x.currency);
 const history=entries(x).filter(p=>p.imported&&p.kind===kind);
 const listed=new Map();
 for(const p of history)listed.set(p.currency,(listed.get(p.currency)||0)+p.amount);
 return history.length?[...listed].map(([c,a])=>money(round(a),c)).join(' · ')+' <small>из таблицы · без курса</small>':'<span class="tip">Не подтверждено суммой и валютой</span>';
};
const balanceBadge=(x,side)=>{
 const due=remaining(x,side);
 return due===null?'<span class="tip">'+settlementText(x,side)+'</span>':due===0?'<span class="badge green">Сверено</span>':due<0?'<span class="badge amber">Переплата '+money(-due,x.currency)+'</span>':'<strong>'+money(due,x.currency)+'</strong>';
};
const scopedTable=(heads,lines,empty,classes=[])=>lines.length?
 '<div class="table-wrap responsive-wrap" tabindex="0" aria-label="'+e(heads[0]==='Перевозка'?'Реестр перевозок':'Таблица')+'"><table class="responsive-table"><thead><tr>'+heads.map(h=>'<th scope="col">'+e(h)+'</th>').join('')+'</tr></thead><tbody>'+lines.map((line,i)=>'<tr class="'+(classes[i]||'')+'">'+line.map((h,j)=>'<td><span class="mobile-label" aria-hidden="true">'+e(heads[j])+'</span><div>'+h+'</div></td>').join('')+'</tr>').join('')+'</tbody></table></div>':'<div class="empty">'+e(empty)+'</div>';
function payView(){
 const orders=scopedMovements().filter(x=>!x.source?.extra);
 const moves=scopedMovements().flatMap(x=>[
  ...entries(x).map(p=>({x,...p})),
  ...['in','out'].filter(k=>x[k==='in'?'received':'paid']>0).map(kind=>({x,kind,amount:x[kind==='in'?'received':'paid'],date:'',note:'Ранее внесено в карточку. Дата не указана.'}))
 ]).filter(p=>cashFlow[p.kind]).sort((a,b)=>(b.date||'').localeCompare(a.date||''));
 const sorted=orders.slice().sort((a,b)=>Number(billing(b))-Number(billing(a)));
 const slash=(x,side)=>{
  const d=side==='client'?'in':'out', l=side==='client'?'Поступление':'Выплата', amount=side==='client'?x.sell:x.buy==null?null:round(x.buy+(x.extras??0));
  return '<div class="balance-side '+(d==='in'?'income':'expense')+'"><strong>'+partyName(x,side)+'</strong><dl><dt>Согласовано</dt><dd>'+money(amount,x.currency)+'</dd><dt>'+(d==='in'?'Получено':'Выплачено')+'</dt><dd class="cash-amount">'+money(posted(x,d),x.currency)+'</dd><dt>'+(remaining(x,side)<0?'К возврату':d==='in'?'Осталось получить':'Осталось выплатить')+'</dt><dd>'+balanceBadge(x,side)+'</dd></dl>'+(x.trashedAt?'':'<button type="button" class="text-action" data-add-pay="'+e(x.id)+'" data-direction="'+d+'">+ '+l+'</button>')+'</div>';
 };
 const balance=(orders.some(x=>x.trashedAt)?'<div class="import-box"><p class="tip">Остатки по перевозкам из корзины видны здесь. Чтобы записать платёж, сначала восстановите карточку. <button type="button" class="text-action" data-page="trash">Открыть корзину</button></p></div>':'')+scopedTable(['Перевозка','Заказчик → DS','DS → Перевозчик','Примечание к перевозке'],sorted.map(x=>[routeLink(x),slash(x,'client'),slash(x,'vendor'),'<span class="memo">'+dealMemo(x)+'</span>']),'В этом направлении пока нет перевозок.');
 const journal=scopedTable(['Дата','Перевозка','Кто платит','Кому','За что','Сумма','Примечание к платежу'],moves.map(p=>{
  const [from,to,side]=cashFlow[p.kind], name=partyName(p.x,side);
  return [p.date?e(p.date.split('-').reverse().join('.')):'Без даты',routeLink(p.x),from==='company'?name:from,to==='company'?name:to,e(p.purpose||'Не указано')+'<small>'+e(payLabel[p.kind])+'</small>','<strong class="cash-amount">'+(cashFlow[p.kind][3]==='income'?'+':'−')+money(p.amount,p.currency||p.x.currency)+'</strong>'+(p.requestAmount===null?'<small>'+ (p.date?'Курс не указан':'Курс и дата не указаны')+'</small>':p.currency&&p.currency!==p.x.currency?'<small>По заявке: '+money(p.requestAmount,p.x.currency)+'</small><small>Курс '+e(p.rate)+' · '+e(p.rateDate?.split('-').reverse().join('.'))+'</small>':''),'<span class="memo">'+e(p.note||'—')+'</span>'];
 }),'Платежей пока нет.',moves.map(p=>cashFlow[p.kind][3]));
 return hero('','Платежи','', '<button type="button" class="action" data-add-pay>+ Записать платёж</button>')+
 '<section class="panel pay-panel"><div class="compact-tabs" aria-label="Вид платежей">'+[['balance','По перевозкам'],['journal','Журнал переводов']].map(([k,label])=>'<button type="button" data-pay-view="'+k+'" aria-pressed="'+(payTab===k)+'">'+label+'</button>').join('')+'</div>'+(work2026&&mode==='Море'?'<div class="import-box"><p class="tip">Оплаты перенесены по цвету каждой ячейки. Для сумм без валюты используется MDL. <button type="button" class="text-action" data-page="import">Открыть сверку</button></p></div>':'')+(payTab==='balance'?balance:journal)+'</section>';
}
const printKinds={
 clientRequest:['Заявка заказчику','client','Заявка'],
 vendorRequest:['Заявка перевозчику','vendor','Заявка'],
 clientContract:['Контракт с заказчиком','client','Контракт'],
 vendorContract:['Контракт с перевозчиком','vendor','Контракт'],
 invoice:['Счёт на оплату','client','Счёт на оплату'],
 act:['Акт выполненных работ','client','Акт']
};
const docPrintButton=(x,kind='')=>'<button type="button" class="sub" data-print-deal="'+e(x.id)+'" data-print-kind="'+e(kind)+'">Печать документов</button>';
const printDate=v=>/^\d{4}-\d{2}-\d{2}$/.test(v||'')?v.split('-').reverse().join('.'):'';
function draftSheet(x,k){
 const [title,side,docName]=printKinds[k];
 const invoice=k==='invoice',act=k==='act',agreement=!invoice&&!act,request=k.endsWith('Request');
 const matches=(x.registeredDocs||[]).filter(d=>d.name===docName&&d.ref&&(agreement?d.side===side:d.side==='client'||!d.side));
 const ref=x[k]||(matches.length===1?matches[0].ref:'');
 const counter=partyProfile(side,x[side]);
 const value=v=>v==null||v===''?'<span class="sheet-empty">Не указано</span>':e(v);
 const row=(label,v)=>'<dt>'+e(label)+'</dt><dd>'+value(v)+'</dd>';
 const numberAmount=(n,c)=>typeof n==='number'&&Number.isFinite(n)&&c?new Intl.NumberFormat('ru-MD',{maximumFractionDigits:2}).format(n)+' '+c:'';
 const partyLabelOnSheet=invoice?'Плательщик':sideLabels[side];
 const a=[['Перевозка',x.ref],['Маршрут',[x.from,x.via,x.to].filter(Boolean).join(' → ')],['Вид перевозки',x.type==='Море'?'Морская':'Наземная'],['Груз',x.cargo],...(x.packaging?[['Вес / объём / оборудование',x.packaging]]:[])];
 if(request)a.push(['План отправления / погрузки',printDate(x.start)],['План выгрузки',printDate(x.type==='Море'?x.deliveryPlan:x.next)],...(x.type==='Море'&&x.next?[['ETA в порт',printDate(x.next)]]:[]));
 if(act)a.push(['Фактическая выгрузка',printDate(x.actualUnload)]);
 if(invoice)a.push(['Сумма счёта',numberAmount(x.invoiceAmount,x.invoiceCurrency)]);
 else if(agreement)a.push([side==='client'?'Ставка заказчику':'Ставка перевозчика',numberAmount(side==='client'?x.sell:x.buy,x.currency)]);
 return '<article class="doc-sheet"><div class="sheet-mast"><img src="logo.png" alt="DS Forward"><b>ЧЕРНОВИК</b></div><h2>'+e(title)+'</h2><dl class="sheet-meta">'+row('Номер',ref)+row('Дата документа',printDate(x[k+'Date']))+'</dl><h3>Стороны</h3><dl>'+row(invoice?'Поставщик услуг':'Экспедитор','DS Forward Continental S.R.L.')+row(partyLabelOnSheet,counter.name||x[side])+(counter.taxId?row('Фискальный код / IDNO',counter.taxId):'')+(counter.address?row('Юридический адрес',counter.address):'')+'</dl><h3>'+(invoice||act?'Услуга':'Перевозка')+'</h3><dl>'+a.map(([l,v])=>row(l,v)).join('')+'</dl>'+(invoice?'<p class="sheet-notice">Не фискальный документ. Реквизиты для платежа и налоги не подставлены.</p>':agreement?'<p class="sheet-notice">Данные для фирменного шаблона. Условия договора и подписи здесь не оформляются.</p>':'<p class="sheet-notice">Подписи и подтверждение приёмки не оформляются.</p>')+'<p class="sheet-foot">Черновик из сохранённых данных диспетчерской. Не является выданным документом.</p></article>';
}
function openPrint(id,selected){
 const x=workspaceRows().find(r=>r.id===id&&!r.source?.extra&&!r.trashedAt);
 if(!x)return;
 const dialog=$('#print-drawer'), key=Object.hasOwn(printKinds,selected)?selected:'clientRequest';
 dialog.innerHTML='<header class="drawer-head"><div><h2 id="print-heading">Печать документов</h2><p class="tip">'+e(x.ref)+' · Сохранённые данные перевозки</p></div><button type="button" class="sub" data-print-close>Закрыть</button></header><div class="print-tools"><label>Документ<select id="print-kind">'+Object.entries(printKinds).map(([k,[label]])=>'<option value="'+k+'"'+(key===k?' selected':'')+'>'+e(label)+'</option>').join('')+'</select></label><button type="button" class="action" data-print-now>Печать / PDF</button></div><p class="print-hint tip">Для PDF выберите «Сохранить как PDF» в меню печати браузера. Несохранённые изменения в карточке сюда не попадают.</p><div id="print-content"></div>';
 const choice=$('#print-kind'), output=$('#print-content');
 const draw=()=>{if(Object.hasOwn(printKinds,choice.value))output.innerHTML=draftSheet(x,choice.value);};
 choice.addEventListener('change',draw);draw();
 dialog.querySelector('[data-print-close]').addEventListener('click',()=>dialog.close());
 dialog.querySelector('[data-print-now]').addEventListener('click',()=>window.print());
 if(!dialog.open)dialog.showModal();
 dialog.scrollTop=0;
}
function documentsFor(x){
 const catalog=[['request','Заявка'],['contract','Контракт'],['invoice','Счёт на оплату'],['act','Акт выполненных работ'],...(x.type==='Море'?[['bl','Коносамент B/L']]:[])];
 const sided=['client','vendor'].flatMap(side=>[['Request','Заявка'],['Contract','Контракт']].filter(([key])=>x[side+key]||x[side+key+'Date']).map(([key,name])=>({side,name,ref:x[side+key],state:'В карточке',note:x[side+key+'Date']||''})));
 return [...sided,...catalog.filter(([k])=>x[k]).map(([k,name])=>({name,side:k==='request'||k==='contract'?'legacy':'',ref:x[k],state:k==='request'||k==='contract'?'В карточке':docCheck(x)?'Проверен':'Получен',note:k==='invoice'&&hasAmount(x,'invoiceAmount')?'Сумма: '+x.invoiceAmount+' '+(x.invoiceCurrency||x.currency):x[k+'Date']||'Из карточки перевозки'})),...(x.registeredDocs||[])];
}
function docView(){
 const orders=scopedRows();
 return hero(modeTitle(),'Документы','Реестр, комплекты и печать черновиков по перевозкам.', '<button class="action" data-add-doc>+ Добавить документ</button>')+
 panel('Комплекты по перевозкам',gridTable(['Заявка','Заказчик','Комплект','Документы'],orders.map(x=>[routeLink(x),partyName(x,'client'),'<span class="badge '+(docCheck(x)?'green':'amber')+'">'+(docCheck(x)?'Комплект проверен':'Не подтверждён')+'</span>','<button type="button" class="sub" data-add-doc="'+e(x.id)+'">Добавить</button> '+docPrintButton(x)]),'В этом направлении пока нет перевозок.'),'Готовность комплекта отмечается в карточке перевозки.')+
 panel('Реестр документов',gridTable(['Заявка','Сторона','Документ','Номер','Статус','Примечание'],orders.flatMap(x=>documentsFor(x).map(d=>[routeLink(x),e(d.side==='legacy'?'Не распределён':d.side?(sideLabels[d.side]+': '+(x[d.side]||'—')):['Заявка','Контракт'].includes(d.name)?'Не распределён':'—'),e(d.name),e(d.ref||'—'),d.id?'<select class="doc-status" aria-label="'+e('Статус '+d.name+' '+x.ref)+'" data-doc-id="'+e(d.id)+'" data-order-id="'+e(x.id)+'">'+options(docStates,d.state)+'</select>':'<span class="badge">'+e(d.state)+'</span>',e(d.note||'—')])),'Документов пока нет.'),'Номера и статусы. Файлы в прототип не загружаются.');
}
function totals(orders){
 const out=new Map();
 for(const x of orders){
  const a=out.get(x.currency||'Не указана')||{n:0,planned:0,spent:0,margin:0,missing:0,in:0,out:0,ar:0,ap:0,clientCredit:0,vendorCredit:0};
  a.n++; a.planned+=x.sell??0; a.spent+=x.buy==null?0:x.buy+(x.extras??0);
  if(x.sell!=null&&x.buy!=null)a.margin+=x.sell-x.buy-(x.extras??0);else a.missing++;
  a.in+=posted(x,'in');a.out+=posted(x,'out');
  if(remaining(x,'client')!=null)a.ar+=Math.max(0,remaining(x,'client'));
  if(remaining(x,'vendor')!=null)a.ap+=Math.max(0,remaining(x,'vendor'));
  a.clientCredit+=Math.max(0,-(remaining(x,'client')??0));a.vendorCredit+=Math.max(0,-(remaining(x,'vendor')??0));
  out.set(x.currency||'Не указана',a);
 }
 return [...out.entries()].sort(([a],[b])=>a.localeCompare(b));
}
function reportView(){
 const chosen=reportRows();
 const counts=stageOptions.map(([k,s])=>[e(s),String(chosen.filter(x=>stage(x)===k).length)]);
 const managers=[...new Set(scopedRows().map(x=>x.owner).filter(Boolean))].sort();
 const cash=totals(chosen).map(([c,a])=>[e(c),money(a.planned,c),money(a.spent,c),a.missing===a.n?'—':money(a.margin,c)+(a.missing?'<small>С рассчитанной ставкой: '+(a.n-a.missing)+'/'+a.n+'</small>':''),money(a.in,c)+(work2026?'<small>Без неопределённого курса</small>':''),money(a.out,c)+(work2026?'<small>Без неопределённого курса</small>':''),money(a.ar,c),money(a.ap,c),money(a.clientCredit,c),money(a.vendorCredit,c)]);
 const filter='<div class="report-filters"><label>Плановая дата с<input id="report-from" type="date" value="'+e(reportFilter.from)+'"'+(reportFilter.to?' max="'+e(reportFilter.to)+'"':'')+'></label><label>Плановая дата по<input id="report-to" type="date" value="'+e(reportFilter.to)+'"'+(reportFilter.from?' min="'+e(reportFilter.from)+'"':'')+'></label><label>Менеджер<select id="report-owner">'+options(managers,reportFilter.owner,'Все менеджеры')+'</select></label><button class="sub" data-clear-report>Сбросить</button></div>';
 return hero(modeTitle(),'Отчёты','Перевозки по статусам, плановая маржа, поступления и остатки по валютам.', '<button class="action" data-export '+(chosen.length?'':'disabled')+'>Скачать CSV</button>')+
 panel('Период и менеджер',filter,'Период по плановой выгрузке, для моря без неё берётся ETA. Это не дата платежа.')+
 panel('Сводка по валютам',gridTable(['Валюта','План выручки','План затрат','Плановая маржа','Поступило','Выплачено','К получению','К выплате','Переплата клиента','Переплата поставщику'],cash,'Нет перевозок по выбранным фильтрам.'),'Разные валюты не складываются. Платежи и остатки здесь приведены к валюте заявки. Фактические суммы по валютам смотрите в «Финансах».')+
 panel('Перевозки по статусам',gridTable(['Статус','Перевозок'],counts,'Нет записей.'),'Всего перевозок: '+chosen.length+'. Без подтверждённого комплекта: '+chosen.filter(x=>!docCheck(x)).length+'.');
}
async function rowUpdate(id,change,success){
 const updated=rows.map(x=>x.id===id?change(x):x);
 await saveData(updated);
 if(drawer.open)drawer.close();
 render();showToast(success);
}
const closedMessage='Перевозка закрыта. Чтобы исправить расчёты или документы, сначала переведите её в «Доставлена».';
const entryBlock=(x,payment,date)=>x.state==='Закрыта'?closedMessage:payment&&date&&date>localToday()?'Дата фактического платежа не может быть в будущем.':'';
function addEntry(kind,id,preferred,returnTo){
 if(!scopedRows().length){showToast('Сначала добавьте перевозку.');return;}
 const payment=kind==='payment';
 const uuid=()=>crypto.randomUUID?.()||Date.now().toString(36)+'-'+Math.random().toString(36).slice(2,8);
 const today=officeDay();
 $('#detail').innerHTML='<header class="drawer-head"><div><h2>'+(payment?'Записать платёж':'Добавить документ')+'</h2><p class="tip">'+modeTitle()+'</p></div><button type="button" class="sub" '+(returnTo?'data-back-to-order="'+e(returnTo)+'"':'data-close')+'>'+(returnTo?'Назад':'Закрыть')+'</button></header><form class="drawer-body" id="entry-form"><fieldset><legend>Данные записи</legend><div class="fields">'+orderSelect(id)+(payment?'<label>Операция<select name="direction">'+options(Object.values(payLabel),payLabel[preferred]||payLabel.in)+'</select></label><label>Дата платежа<input name="date" type="date" required value="'+today+'" max="'+today+'"></label><label>Сумма платежа<input name="amount" type="number" required min="0.01" max="999999999" step="0.01" inputmode="decimal"></label>'+select('paymentCurrency','Валюта платежа','MDL',['MDL','EUR','USD'])+'<div id="fx-fields" class="full fields" hidden><label>Курс <small id="fx-units"></small><input name="fxRate" type="number" min="0.000001" max="1000000" step="0.000001" inputmode="decimal"></label><label>Дата курса<input name="fxDate" type="date" max="'+today+'"></label></div><div class="full fx-pay-help"><button id="fx-for-customs" class="sub" type="button" hidden>Подставить условный курс MDL</button><p id="fx-source-status" class="tip" role="status"></p><p id="fx-result" class="tip" role="status"></p></div><p id="entry-flow" class="full flow-preview">Выберите перевозку, чтобы увидеть плательщика и получателя.</p><label class="full">За что<input name="purpose" required maxlength="160" placeholder="Например, фрахт или аванс за перевозку"></label>':'<label>Тип документа<select name="name">'+options(docNames(),'')+'</select></label><label>Сторона<select name="side"><option value="">Документ перевозки</option><option value="client">Заказчик</option><option value="vendor">Перевозчик</option></select></label><label>Номер документа<input name="ref" maxlength="80"></label><label>Статус<select name="state">'+options(docStates,docStates[0])+'</select></label>')+'<label class="full">Примечание<textarea name="note" maxlength="400" rows="3"></textarea></label></div></fieldset><div class="drawer-actions"><button class="action" type="submit">Сохранить</button><button class="sub" type="button" data-close>Отмена</button><span class="feedback" role="status"></span></div></form>';
 if(!drawer.open)drawer.showModal();drawer.scrollTop=0;
 const form=$('#entry-form');
 if(payment){
  const fx=form.elements.fxRate, fxDate=form.elements.fxDate, currency=form.elements.paymentCurrency;
  let rateContext='';
  const rateButton=$('#fx-for-customs'),rateStatus=$('#fx-source-status');
  const refresh=()=>{
   const x=scopedRows().find(x=>x.id===form.elements.order.value);
   const [from,to,side,tone]=cashFlow[Object.keys(payLabel).find(k=>payLabel[k]===form.elements.direction.value)||'in'];
   const convert=Boolean(x&&x.currency&&currency.value!==x.currency), customs=convert&&currency.value==='MDL';
   const controls=$('#fx-fields'), result=$('#fx-result');
   controls.hidden=!convert;fx.disabled=!convert;fx.required=convert;
   fxDate.disabled=!convert;fxDate.required=convert;fxDate.readOnly=customs;
   const context=x?.id+'|'+currency.value;
   if(context!==rateContext){
    rateContext=context;rateStatus.textContent='';
    fxDate.value=customs?(x.customsCleared||''):form.elements.date.value;
    const prior=customs?entries(x).find(p=>p.currency==='MDL'&&p.rateDate===x.customsCleared):null;
    fx.value=prior?.rate||'';fx.readOnly=Boolean(prior);
   }
   rateButton.hidden=!(customs&&x.customsCleared&&!fx.readOnly);
   $('#fx-units').textContent=convert?'('+currency.value+' за 1 '+x.currency+')':'';
   const amount=Number(form.elements.amount.value), rate=Number(fx.value);
   result.textContent=x&&!x.currency?'Сначала выберите валюту заявки в карточке.':customs&&!x.customsCleared?'Сначала внесите фактическую дату растаможки в карточку перевозки.':
      convert&&amount>0&&rate>0?'В счёт заявки: '+money(equivalent(amount,rate),x.currency):convert?'Курс вводится вручную.':'';

   const flow=$('#entry-flow');
   flow.className='full flow-preview '+(x?tone:'');
   flow.innerHTML=x?'<strong>'+(from==='company'?partyName(x,side):from)+'</strong> платит <strong>'+(to==='company'?partyName(x,side):to)+'</strong>':'Выберите перевозку, чтобы увидеть плательщика и получателя.';
  };
  rateButton.addEventListener('click',async()=>{
   const selected=scopedRows().find(x=>x.id===form.elements.order.value);
   const requested=selected?.customsCleared, context=rateContext;
   if(!requested||currency.value!=='MDL'||fx.readOnly||!['EUR','USD'].includes(selected.currency))return;
   const rate=demoRates[selected.currency.toLowerCase()];
   if(rateContext!==context||!form.isConnected)return;
   fx.value=String(rate);refresh();rateStatus.textContent='Условный курс для тренировки, не для расчётов.';
  });
  form.elements.order.addEventListener('change',refresh);form.elements.direction.addEventListener('change',refresh);currency.addEventListener('change',refresh);fx.addEventListener('input',refresh);form.elements.amount.addEventListener('input',refresh);refresh();
 }
 form.addEventListener('submit',async ev=>{
  ev.preventDefault();
  const v=Object.fromEntries(new FormData(form));
  const x=scopedRows().find(a=>a.id===v.order);
  if(!x)return;
  const fail=message=>{form.querySelector('.feedback').textContent=message;};
  if(!storageFresh()){fail(staleMessage);return;}
  const blocked=entryBlock(x,payment,v.date);if(blocked){fail(blocked);return;}
  if(!payment&&['Заявка','Контракт'].includes(v.name)&&!['client','vendor'].includes(v.side)){form.querySelector('.feedback').textContent='Выберите сторону для заявки или контракта.';return;}
  if(!payment&&v.state==='Проверен'&&!v.ref.trim()){fail('Введите номер проверенного документа.');return;}
  const note=v.note.trim(), key=payment?'payments':'registeredDocs', title=payment?'Платёж записан':'Документ добавлен';
  const amount=Number(v.amount);
  if(payment&&(!Number.isFinite(amount)||amount<=0||!v.date))return;
  if(payment&&!v.purpose?.trim()){form.querySelector('.feedback').textContent='Укажите, за что платёж.';return;}
  const direction=Object.keys(payLabel).find(k=>payLabel[k]===v.direction);
  const paymentCurrency=v.paymentCurrency;
  const convert=payment&&paymentCurrency!==x.currency;
  const customs=convert&&paymentCurrency==='MDL';
  const fxRate=convert?Number(v.fxRate):1;
  const rateDate=convert?(customs?x.customsCleared:v.fxDate):'';
  const prior=customs?entries(x).find(p=>p.currency==='MDL'&&p.rateDate===rateDate):null;
  if(payment&&!x.currency){fail('Сначала выберите валюту заявки в карточке перевозки.');return;}
  if(payment&&(!['MDL','EUR','USD'].includes(paymentCurrency)||!cashFlow[direction]))return;
  if(customs&&!rateDate){fail('Сначала внесите фактическую дату растаможки в карточку перевозки.');return;}
  if(convert&&(!Number.isFinite(fxRate)||fxRate<=0||!rateDate||rateDate>today)){fail('Укажите положительный курс и фактическую дату курса.');return;}
  if(prior&&fxRate!==prior.rate){fail('На дату растаможки уже зафиксирован другой курс.');return;}
  const requestAmount=payment?equivalent(round(amount),fxRate):null;
  if(payment&&(!Number.isFinite(requestAmount)||requestAmount<=0)){fail('Сумма после пересчёта должна быть не меньше 0,01 в валюте заявки.');return;}
  if(payment&&['refundIn','refundOut'].includes(direction)){
   const side=direction==='refundIn'?'client':'vendor';
   const excess=-(remaining(x,side)??0);
   if(excess<=0||requestAmount>excess){form.querySelector('.feedback').textContent='Укажите сумму возврата в пределах переплаты по этой сделке.';return;}
  }
  const item=payment?{id:uuid(),kind:direction,amount:round(amount),currency:paymentCurrency,requestAmount,rate:fxRate,rateDate,date:v.date,purpose:v.purpose.trim(),note}:{id:uuid(),name:v.name,side:v.side,ref:v.ref.trim(),state:v.state,note};
  try{await rowUpdate(x.id,z=>({...z,[key]:[...(z[key]||[]),item],log:[new Date().toLocaleString('ru-MD')+' · '+title,...(z.log||[])].slice(0,10)}),title);}catch(error){fail(error.message);return;}
  if(returnTo)edit(returnTo);
 });
}
function exportReport(){
 const list=reportRows();
 if(!list.length)return;
 const lines=[['Заявка','Режим','Откуда','Куда','Заказчик','Менеджер','Статус','Плановая дата','Валюта заявки','Ставка клиенту','Ставка поставщика','Допрасходы','Плановая маржа','Поступило','Выплачено','К получению','К выплате','Переплата клиента','Переплата поставщику','Комплект проверен','Этап','Факт отправления','Факт прибытия в порт','Факт выгрузки','Перевозчик','Заявка заказчика №','Дата заявки заказчика','Контракт заказчика №','Дата контракта заказчика','Заявка перевозчика №','Дата заявки перевозчика','Контракт перевозчика №','Дата контракта перевозчика','Не распределена заявка №','Не распределён контракт №','Счёт №','Валюта счёта','Сумма счёта','Акт №','Дата растаможки'],...list.map(x=>[x.ref,x.type,x.from,x.to,x.client,x.owner,x.state,plannedDate(x),x.currency,x.sell,x.buy,x.extras,x.sell==null||x.buy==null?'':round(x.sell-x.buy-(x.extras??0)),posted(x,'in'),posted(x,'out'),remaining(x,'client')==null?'':Math.max(0,remaining(x,'client')),remaining(x,'vendor')==null?'':Math.max(0,remaining(x,'vendor')),Math.max(0,-(remaining(x,'client')??0)),Math.max(0,-(remaining(x,'vendor')??0)),docCheck(x)?'Да':'Нет',stageOptions.find(([k])=>k===stage(x))?.[1],x.actualStart,x.portArrival,x.actualUnload,x.vendor,x.clientRequest,x.clientRequestDate,x.clientContract,x.clientContractDate,x.vendorRequest,x.vendorRequestDate,x.vendorContract,x.vendorContractDate,x.request,x.contract,x.invoice,x.invoiceCurrency,x.invoiceAmount,x.act,x.customsCleared])];
 const csv=v=>{let s=String(v??'');if(typeof v==='string'&&/^\s*[=+\-@]/.test(s))s="'"+s;return '"'+s.replaceAll('"','""')+'"';};
 const link=document.createElement('a');
 link.href=URL.createObjectURL(new Blob(['\uFEFF',lines.map(row=>row.map(csv).join(';')).join('\r\n')],{type:'text/csv;charset=utf-8;'}));
 link.download='ds-forward-'+(mode==='Море'?'sea':'road')+'.csv'; document.body.append(link);link.click();link.remove();setTimeout(()=>URL.revokeObjectURL(link.href),1000);
}
main.addEventListener('change',async ev=>{
 const t=ev.target;
 if(t.dataset.docId&&docStates.includes(t.value)){
  const order=scopedRows().find(x=>x.id===t.dataset.orderId);
  const doc=order?.registeredDocs?.find(d=>d.id===t.dataset.docId);
  if(!doc)return;
  const message=!storageFresh()?staleMessage:entryBlock(order,false)||(t.value==='Проверен'&&!doc.ref?.trim()?'Нельзя проверить документ без номера. Добавьте запись с номером.':'');
  if(message){t.value=doc.state;showToast(message);return;}
  const value=t.value;try{await rowUpdate(order.id,x=>({...x,registeredDocs:x.registeredDocs.map(d=>d.id===doc.id?{...d,state:value}:d)}),'Статус документа обновлён');}catch(error){t.value=doc.state;showToast(error.message);}return;
 }
 const key={'report-from':'from','report-to':'to','report-owner':'owner'}[t.id];
 if(key){if(!t.checkValidity()){t.reportValidity();return;}reportFilter[key]=t.value;render();$('#'+t.id)?.focus();}
});

const receivedStage=x=>['Доставлена','Закрыта'].includes(x.state);
const stageOptions=[['started','Начатые','Новые и подтверждённые'],['active','В процессе','В пути и ждут закрытия'],['done','Завершённые','Разгружены, документы и расчёты закрыты']];
const phase={value:'all'};
const hasAmount=(x,k)=>typeof x[k]==='number'&&Number.isFinite(x[k]);
const historicalPaid=(x,side)=>x.source?.status==='settled'||(side==='client'&&x.source?.status==='customer');
const unresolvedHistory=(x,side)=>{
 const incoming=side==='client';
 if(entries(x).some(p=>(incoming?['in','refundIn']:['out','refundOut']).includes(p.kind)&&p.requestAmount===null))return true;
 return Boolean(x.source&&(x.source.status==='review'||historicalPaid(x,side)));
};
const remaining=(x,side)=>hasAmount(x,side==='client'?'sell':'buy')&&!unresolvedHistory(x,side)?due(x,side):null;
const docCheck=x=>{
 const type=x.type==='Море'?'Коносамент B/L':'CMR';
 const related=(x.registeredDocs||[]).filter(d=>d.name===type);
 const proof=related.some(d=>String(d.ref||'').trim()&&d.state==='Проверен');
 return Boolean(x.docs&&proof&&!related.some(d=>d.state!=='Проверен'));
};
const localToday=()=>officeDay();
const dateError=x=>{
 if(x.start&&x.next&&x.start>x.next)return 'Плановая разгрузка раньше начала перевозки.';
 if(x.type==='Авто'&&x.customs&&((x.start&&x.customs<x.start)||(x.next&&x.customs>x.next)))return 'Плановая таможня должна быть между погрузкой и разгрузкой.';
 if(x.actualStart&&x.actualUnload&&x.actualStart>x.actualUnload)return 'Фактическая разгрузка раньше отправления.';
 if(x.type==='Авто'&&x.customsCleared&&((x.actualStart&&x.customsCleared<x.actualStart)||(x.actualUnload&&x.customsCleared>x.actualUnload)))return 'Дата растаможки должна быть между фактической погрузкой и выгрузкой.';
 if(x.type==='Море'&&x.portArrival&&((x.actualStart&&x.portArrival<x.actualStart)||(x.actualUnload&&x.portArrival>x.actualUnload)))return 'Прибытие в порт должно быть между отправлением и выгрузкой у получателя.';
 if(x.type==='Море'&&x.deliveryPlan&&((x.next&&x.deliveryPlan<x.next)||(x.start&&x.deliveryPlan<x.start)))return 'План выгрузки у получателя раньше отправления или прибытия в порт.';
 if(x.type==='Море'&&x.customsCleared&&((x.actualStart&&x.customsCleared<x.actualStart)||(x.actualUnload&&x.customsCleared>x.actualUnload)))return 'Дата растаможки должна быть между фактическим отправлением и выгрузкой у получателя.';
 const local=localToday();
 if([x.actualStart,x.actualUnload,x.customsCleared,x.type==='Море'?x.portArrival:''].some(v=>v&&v>local))return 'Фактическая дата не может быть в будущем.';
 return '';
};
const deliveryCheck=x=>Boolean(x.actualStart&&x.actualUnload&&(x.type!=='Море'||x.portArrival)&&!dateError(x));
const fullySettled=x=>remaining(x,'client')===0&&remaining(x,'vendor')===0;
const canClose=x=>partyOK(x)&&deliveryCheck(x)&&docCheck(x)&&fullySettled(x);
const stage=x=>x.state==='Закрыта'&&(canClose(x)||x.source?.status==='settled'&&!x.source.manualState)?'done':['Новая','Подтверждена'].includes(x.state)?'started':'active';
const settlementText=(x,side)=>{
 const n=remaining(x,side);
 if(n===null)return unresolvedHistory(x,side)?'По таблице: '+(historicalPaid(x,side)?'оплачено':'на сверке'):'Ставка не указана';
 if(n<0)return 'Переплата '+money(-n,x.currency);
 if(!n)return 'Сверено';
 return (side==='client'?'К получению ':'К выплате ')+money(n,x.currency);
};
const displayedBalance=(x,side)=>{
 const n=remaining(x,side);return n===null?'—':n<0?'<span class="badge amber">Переплата '+money(-n,x.currency)+'</span>':money(n,x.currency);
};
const workflowIssues=x=>[
 ...(!partyOK(x)?['Укажите заказчика и перевозчика.']:[]),
 ...(!deliveryCheck(x)?[x.type==='Море'?'Укажите фактическое отправление, прибытие в порт и выгрузку у получателя.':'Укажите фактическую погрузку и выгрузку.']:[]),
 ...(!docCheck(x)?['Проверьте '+(x.type==='Море'?'коносамент B/L':'CMR')+' и отметьте полный комплект.']:[]),
 ...(!fullySettled(x)?['Сверьте обе ставки, остатки и переплаты.']:[])
];
function shipViewToggle(){
 return '<div class="ship-view" role="group" aria-label="Вид перевозок">'+[['list','Список'],['tiles','Плитки']].map(([k,v])=>'<button type="button" data-ship-view="'+k+'" aria-pressed="'+(shipView===k)+'">'+v+'</button>').join('')+'</div>';
}
function tileTable(list){
 if(!list.length)return '<div class="empty">Перевозок в этой группе нет.</div>';
 return '<div class="transport-grid">'+list.map(x=>{
  const state=x.state==='Закрыта'&&stage(x)!=='done'?'На сверке':x.state;
  const date=x.actualUnload||plannedDate(x);
  const info=x.source&&!x.source.manualState?archiveStatus[x.source.status]:date?(x.actualUnload?'Выгрузка ':'План выгрузки ')+at(date):'';
  const route=x.source?.route||[x.from,x.to].filter(Boolean).join(' → ');
  const note=x.note||'';
  return '<article class="transport-tile"><div class="transport-tile-top"><span class="tip">'+e(x.ref)+'</span><span class="badge '+(color[status.indexOf(state)]||'')+'">'+e(state)+'</span></div>'+
   '<h3><button type="button" class="rowopen" aria-haspopup="dialog" data-open="'+e(x.id)+'">'+e(route)+'</button></h3>'+
   '<dl><dt>Заказчик</dt><dd>'+partyName(x,'client')+'</dd><dt>Перевозчик</dt><dd>'+partyName(x,'vendor')+'</dd></dl>'+
   (info?'<p class="tip">'+e(info)+'</p>':'')+
   (note?'<p class="transport-note" title="'+e(note)+'">'+e(note)+'</p>':'')+'</article>';
 }).join('')+'</div>';
}

function stages(){
 const x=scopedRows();
 return '<section class="deal-stages" aria-label="Сводка по этапам">'+stageOptions.map(([k,n,desc])=>'<button type="button" data-stage="'+k+'" aria-pressed="'+(phase.value===k)+'"><span>'+n+'</span><b>'+x.filter(y=>stage(y)===k).length+'</b><small>'+desc+'</small></button>').join('')+'</section>';
}
function stageTable(rows){
 const groups=phase.value==='all'?stageOptions:stageOptions.filter(([key])=>key===phase.value);
 return groups.map(([key,label])=>{
 const selected=rows.filter(x=>stage(x)===key);
 const table=shipView==='tiles'?tileTable(selected):scopedTable(['Перевозка','Заказчик','Перевозчик','Статус / выгрузка','Примечание'],selected.map(x=>{
  const marks=x.source&&!x.source.manualState?[]:[...(!partyOK(x)?['Уточнить стороны']:[]),...(dates(x)?['Просрочена']:[]),...(docs(x)?['Ждём документы']:[]),...(billing(x)?['Сверить оплату']:[]),...(unloadMissing(x)?['Уточнить выгрузку']:[])];
  const date=x.actualUnload||plannedDate(x);
  return ['<button type="button" class="rowopen" aria-haspopup="dialog" data-open="'+e(x.id)+'">'+e(x.from)+' → '+e(x.to)+'</button><small>'+e(x.ref)+(x.cargo?' · '+e(x.cargo):'')+'</small>',partyName(x,'client'),partyName(x,'vendor'),'<span class="badge '+(color[status.indexOf(x.state)]||'')+'">'+e(x.state==='Закрыта'&&stage(x)!=='done'?'На сверке':x.state)+'</span>'+(x.source&&!x.source.manualState?'<small>'+archiveStatus[x.source.status]+'</small>':date?'<small>'+ (x.actualUnload?'Факт ':'План ')+at(date)+'</small>':''),'<span class="memo">'+dealMemo(x)+'</span>'+(marks.length?'<small class="issue-note">'+marks.join(' · ')+'</small>':'')+(x.owner?'<small>'+e(x.owner)+'</small>':'')];
 }),'Перевозок в этой группе нет.',selected.map(()=>'shipment-open-row'));
 return panel(label,table);
 }).join('');
}
function setMobileMenu(open){
 const toggle=$('[data-menu-toggle]');
 toggle.setAttribute('aria-expanded',String(open));
 document.body.classList.toggle('menu-open',open);
}
document.addEventListener('keydown',ev=>{
 if(ev.key==='Escape'&&document.body.classList.contains('menu-open')&&!drawer.open){setMobileMenu(false);$('[data-menu-toggle]').focus();}
});

const sideLabels={client:'Заказчик',vendor:'Перевозчик'};
const partyOK=x=>Boolean(String(x.client||'').trim()&&String(x.vendor||'').trim());
const partyRegister=(side,x)=>{
 const title=sideLabels[side];
 return '<fieldset><legend>'+title+'</legend><div class="fields">'+
 field(side,side==='client'?'Компания-заказчик':'Компания-перевозчик / морская линия',x,{required:!x.source,full:true})+
 field(side+'Request','Заявка № · '+title,x)+field(side+'RequestDate','Дата заявки · '+title,x,{type:'date'})+
 field(side+'Contract','Контракт № · '+title,x)+field(side+'ContractDate','Дата контракта · '+title,x,{type:'date'})+
 '</div></fieldset>';
};
function legacyDocs(x){
 const docs=[['request','Заявка'],['contract','Контракт']].filter(([k])=>x[k]||x[k+'Date']);
 return docs.length?'<fieldset><legend>Документы без указанной стороны</legend><div class="fields"><p class="full tip">Старая запись сохранена. Выберите сторону, чтобы перенести её в нужный блок.</p>'+docs.map(([k,name])=>'<label class="full">'+e([name,x[k],x[k+'Date']].filter(Boolean).join(' · '))+'<select name="assign-'+k+'"><option value="">Пока не распределять</option><option value="client">Заказчик</option><option value="vendor">Перевозчик</option></select></label>').join('')+'</div></fieldset>':'';
}
function moveLegacy(v){
 for(const k of ['request','contract']){
  const side=v['assign-'+k]; delete v['assign-'+k];
  if(!['client','vendor'].includes(side))continue;
  const target=side+k[0].toUpperCase()+k.slice(1);
  if(v[target]||v[target+'Date'])return 'У выбранной стороны уже есть '+(k==='request'?'заявка.':'контракт.')+' Старые реквизиты не перезаписаны.';
  v[target]=v[k]||'';v[target+'Date']=v[k+'Date']||'';v[k]='';v[k+'Date']='';
 }
 return '';
}
function cashDirections(x){
 return '<div class="cash-directions">'+[
  ['Заказчик → DS','client','sell','in','Получено'],
  ['DS → Перевозчик','vendor','buy','out','Выплачено']
 ].map(([title,side,rate,direction,paidLabel])=>{
  const n=remaining(x,side), base=x[rate]==null?null:side==='vendor'?round(x[rate]+(x.extras??0)):x[rate];
  return '<div class="cash-side"><strong>'+title+'</strong><span>'+e(partyLabel(side,x[side])||'Сторона не указана')+'</span><dl><dt>По договорённости</dt><dd>'+money(base,x.currency)+'</dd><dt>'+paidLabel+'</dt><dd>'+money(posted(x,direction),x.currency)+'</dd><dt>'+(n!=null&&n<0?'Переплата':'Остаток')+'</dt><dd>'+displayedBalance(x,side)+'</dd></dl></div>';
 }).join('')+'</div>';
}

const financeFilter={from:'',to:''};
const withinFinance=date=>Boolean((!financeFilter.from&&!financeFilter.to)||(date&&(!financeFilter.from||date>=financeFilter.from)&&(!financeFilter.to||date<=financeFilter.to)));
function financeTotals(orders){
 const groups=new Map();
 const group=c=>{
  if(!groups.has(c))groups.set(c,{income:0,expense:0,profit:0,units:0,incomplete:0,undated:0});
  return groups.get(c);
 };
 for(const x of orders){
  const a=group(x.currency||'Не указана');
  for(const p of entries(x))if(!p.date)group(p.currency||x.currency||'Не указана').undated++;
  for(const p of entries(x).filter(y=>withinFinance(y.date))){
   const cash=group(p.currency||x.currency||'Не указана');
   if(p.kind==='in'||p.kind==='refundIn')cash.income+=p.amount*(p.kind==='in'?1:-1);
   if(p.kind==='out'||p.kind==='refundOut')cash.expense+=p.amount*(p.kind==='out'?1:-1);
  }
  if(x.received||x.paid){
   if(withinFinance('')){a.income+=x.received||0;a.expense+=x.paid||0;}
   a.undated+=1;
  }
  if(deliveryCheck(x)&&receivedStage(x)&&withinFinance(x.actualUnload)){
   if(hasAmount(x,'sell')&&hasAmount(x,'buy')){a.profit+=x.sell-x.buy-(x.extras??0);a.units++;}
   else a.incomplete++;
  }
 }
 return [...groups].sort(([a],[b])=>a.localeCompare(b));
}
function financeView(){
 const filter=['from','to'].map((k,i)=>'<label>'+(['Дата с','Дата по'][i])+'<input type="date" data-finance="'+k+'" value="'+e(financeFilter[k])+'"'+(financeFilter[i?'from':'to']?' '+(i?'min':'max')+'="'+e(financeFilter[i?'from':'to'])+'"':'')+'></label>').join('');
 const lines=financeTotals(scopedMovements()).map(([c,a])=>[e(c),money(round(a.income),c),money(round(a.expense),c),money(round(a.income-a.expense),c),a.units?money(round(a.profit),c):'—',String(a.units)+(a.incomplete?'<small>Без обеих ставок: '+a.incomplete+'</small>':''),String(a.undated)]);
 return hero(modeTitle(),'Финансы','Движение денег и расчётная валовая прибыль по подтверждённым выгрузкам.', '<button class="action" data-page="payments">Журнал платежей</button>')+
 panel('Период','<div class="report-filters">'+filter+'<button class="sub" data-clear-finance>Весь период</button></div>','Приходы и расходы по датам платежей, валовая прибыль по факту выгрузки.')+
 panel('Сводка по валютам',gridTable(['Валюта','Приходы','Расходы','Чистый денежный поток','Валовая прибыль','Сделок в расчёте прибыли','Записей об оплатах без даты'],lines,'В этом направлении пока нет перевозок.'),'Приходы и расходы показаны в валюте платежа. Валовая прибыль считается в валюте заявки: ставка клиенту − ставка перевозчика − допрасходы. Возвраты уменьшают соответствующий денежный поток. Суммы без даты учитываются только за весь период. В архиве 2026 валовая прибыль не выводится за даты без подтверждённых выгрузок.');
}
main.addEventListener('change',ev=>{
 const f=ev.target,k=f.dataset.finance;
 if(['from','to'].includes(k)){if(!f.checkValidity()){f.reportValidity();return;}financeFilter[k]=f.value;render();document.querySelector('[data-finance="'+k+'"]')?.focus();}
});

const archiveStatus={
 open:'Открытая заявка',settled:'Выгружено · обе оплаты отмечены',
 unpaid:'Выгружено · обе оплаты открыты',customer:'Выгружено · заказчик оплатил, перевозчику не оплачено',review:'Статус требует сверки'
};
const fmtRaw=(v,c)=>v==null?'—':money(v,c||'')+(c?'':' · валюта не указана');
const sourceBlock=x=>{
 const z=x.source;
 if(!z)return '';
 return '<fieldset><legend>Данные из таблицы · строка '+e(z.row)+'</legend><p>'+e(archiveStatus[z.status])+'</p><dl class="import-data">'+[
 ['Номер в Excel',z.ref],['Маршрут в Excel',z.route],['Дата в Excel',z.dateRaw],['Ставка заказчика',z.sellRaw],['Ставка перевозчика',z.buyRaw],
 ['Колонка оплаты заказчика',z.paymentInRaw||fmtRaw(z.paymentIn,z.paymentInCurrency||z.paymentCurrency)],['Колонка оплаты перевозчика',z.paymentOutRaw||fmtRaw(z.paymentOut,z.paymentOutCurrency||z.paymentCurrency)],['Документы водителя',z.driverDocs],['Курс / отметка',z.rateRaw]
 ].filter(([,v])=>v&&v!=='—').map(([k,v])=>'<dt>'+e(k)+'</dt><dd>'+e(v)+'</dd>').join('')+'</dl>'+(z.flags.length?'<p class="tip">'+e(z.flags.join(' · '))+'</p>':'')+'</fieldset>';
};
const clockDay=new Intl.DateTimeFormat('en-CA',{timeZone:'Europe/Chisinau',year:'numeric',month:'2-digit',day:'2-digit'});
const clockLabel=new Intl.DateTimeFormat('ru-MD',{timeZone:'Europe/Chisinau',day:'numeric',month:'short',weekday:'short'});
const clockTime=new Intl.DateTimeFormat('ru-MD',{timeZone:'Europe/Chisinau',hour:'2-digit',minute:'2-digit',hourCycle:'h23'});
const officeDay=(date=new Date())=>{
 const v=Object.fromEntries(clockDay.formatToParts(date).filter(p=>p.type!=='literal').map(p=>[p.type,p.value]));
 return v.year+'-'+v.month+'-'+v.day;
};
const fmtFx=new Intl.NumberFormat('ru-MD',{minimumFractionDigits:4,maximumFractionDigits:4});
let fxAsOf='',fxTrackingToday=true;
const demoRates={eur:19.50,usd:17.75};
function paintRates(rate){
 const out=$('#desk-fx-values');
 out.innerHTML='<strong>EUR '+fmtFx.format(rate.eur)+'<small> MDL</small></strong><strong>USD '+fmtFx.format(rate.usd)+'<small> MDL</small></strong>';
}
function showRates(){
 const input=$('#desk-fx-date'), date=input.value;
 if(!date||date>input.max||date<input.min)return;
 $('#fx-next').disabled=date>=input.max;
 $('#fx-prev').disabled=date<=input.min;
 paintRates(demoRates);
}
function setRateDay(date,track=false){
 const field=$('#desk-fx-date');
 if(date<field.min||date>field.max)return;
 field.value=date;
 fxTrackingToday=track||date===fxAsOf;
 void showRates();
}
function refreshOfficeClock(){
 const when=new Date(), today=officeDay(when);
 const time=$('#desk-time'), label=$('#desk-today'), input=$('#desk-fx-date');
 time.textContent=clockTime.format(when);time.dateTime=when.toISOString();
 label.textContent=clockLabel.format(when);
 if(today!==fxAsOf){
  fxAsOf=today;input.max=today;
  if(!input.value||fxTrackingToday)setRateDay(today,true);
  else $('#fx-next').disabled=input.value>=today;
 }
}
function mountDeskClock(){
 const input=$('#desk-fx-date');
 if(!input)return;
 input.addEventListener('change',()=>{if(input.value&&input.checkValidity())setRateDay(input.value);else input.reportValidity();});
 const step=delta=>{
  const d=new Date(input.value+'T12:00:00Z');
  if(!Number.isFinite(d.valueOf()))return;
  d.setUTCDate(d.getUTCDate()+delta);
  setRateDay(d.toISOString().slice(0,10));
 };
 $('#fx-prev').addEventListener('click',()=>step(-1));
 $('#fx-next').addEventListener('click',()=>step(1));
 $('#fx-today').addEventListener('click',()=>setRateDay(fxAsOf,true));
 $('#fx-retry').addEventListener('click',()=>showRates(true));
 const calendar=$('#fx-calendar'),trigger=calendar.querySelector('summary');
 calendar.addEventListener('keydown',ev=>{
  if(ev.key==='Escape'&&calendar.open){ev.preventDefault();calendar.open=false;trigger.focus();}
 });
 document.addEventListener('click',ev=>{if(calendar.open&&!calendar.contains(ev.target))calendar.open=false;});
 refreshOfficeClock();setInterval(refreshOfficeClock,15000);
}

render();

if(typeof window!=='undefined'){mountDeskNavigation();mountDeskClock();[drawer, $('#print-drawer'), $('#trash-confirm')].forEach(bindBackdropDismiss);}
if(typeof ResizeObserver==='function'){
 const header=$('.top');
 if(header)new ResizeObserver(entries=>{const h=Math.ceil(entries[0].target.getBoundingClientRect().height);document.documentElement.style.setProperty('--desk-head',h+'px');}).observe(header);
}
