// This interface reads a course selected on the device. All lesson data lives in IndexedDB.
import {g as getDocument, G as workerOptions, w as workerUrl} from './pdf.worker.min-CAUZdaKz.js';
workerOptions.workerSrc = workerUrl;
function el(tag, value, cls) {
  const node=document.createElement(tag);
  if(value!=null)node.textContent=value;
  if(cls)node.className=cls;
  return node;
}
function button(label, action, cls='btn') {
  const node=el('button',label,cls);
  node.type='button';
  node.onclick=()=>Promise.resolve().then(action).catch(e=>{window.alert(e.message)});
  return node;
}
function request(req) {
  return new Promise((resolve,reject)=>{req.onsuccess=()=>resolve(req.result);req.onerror=()=>reject(req.error)});
}
let database;
async function db() {
  if(!database){
    const req=indexedDB.open('lex-tjsp-conteudo',10);
    req.onupgradeneeded=()=>{for(const name of ['catalog','data','pdf'])if(!req.result.objectStoreNames.contains(name))req.result.createObjectStore(name)};
    database=request(req);
  }
  return database;
}
async function read(store,id) {
  const table=(await db()).transaction(store).objectStore(store);
  return request(id===undefined?table.getAll():table.get(id));
}
async function install(file) {
  const entries=new Map();
  for(let offset=0;offset+30<=file.size;){
    const h=new DataView(await file.slice(offset,offset+30).arrayBuffer());
    if(h.getUint32(0,true)!==0x04034b50)break;
    if(h.getUint16(8,true)!==0 || (h.getUint16(6,true)&9))throw Error('Selecione o pacote ZIP preparado para o Lex.');
    const n=h.getUint16(26,true),start=offset+30+n+h.getUint16(28,true),end=start+h.getUint32(18,true);
    if(end>file.size)throw Error('Pacote incompleto.');
    entries.set(await file.slice(offset+30,offset+30+n).text(),file.slice(start,end));offset=end;
  }
  const manifest=entries.get('lex-tjsp.json');
  if(!manifest)throw Error('Selecione o pacote do Escrevente TJSP.');
  const {format,lessons}=JSON.parse(await manifest.text());
  if(format!==1||!Array.isArray(lessons)||!lessons.length)throw Error('Pacote incompatível.');
  for(const m of lessons)if(!/^[a-f0-9]{64}$/.test(m.id)||typeof m.title!=='string'||typeof m.subject!=='string'||!entries.has(m.pdf)||!entries.has('aulas/'+m.id+'.gz'))throw Error('Aula incompleta.');
  const tx=(await db()).transaction(['catalog','data','pdf'],'readwrite');
  const done=new Promise((res,rej)=>{tx.oncomplete=res;tx.onabort=()=>rej(tx.error)});
  for(const m of lessons){
    tx.objectStore('catalog').put(m,m.id);tx.objectStore('data').put(entries.get('aulas/'+m.id+'.gz'),m.id);
    tx.objectStore('pdf').put(entries.get(m.pdf),m.id);
  }
  await done;
}
const icons={'Informática':'⌨','Língua Portuguesa':'Aa','Direito Penal':'⚖','Direito Constitucional':'§','Raciocínio Lógico':'∑','Direito Processual Penal':'⚖','Direito Administrativo':'▤','Legislação do TJSP':'§'};
function mount(screen,header) {
  const host=el('div',null,'stack tjsp-local');header.after(host);
  const tabs=el('div',null,'tj-paths'),area=el('section',null,'stack tjms-content');
  host.append(tabs,area);
  let session=0,subject='',lesson,questions=[],sheet=0,doc,timer,topic='',index=0,started=0;
  const profile=()=>localStorage.getItem('lex.active-profile')||'principal';
  const key=id=>'lex.tjsp.v2.'+profile()+'.'+id;
  const marks=(id)=>JSON.parse(localStorage.getItem(key(id))||'{}').marks||{};
  const target=()=>Number(localStorage.getItem(key('goal'))||80);
  const clock=()=>Date.now();
  function clear(){
    clearInterval(timer);session++;area.replaceChildren();
    if(doc){void doc.destroy();doc=null}
  }
  function heading(text){area.append(el('h2',text,'title-m'))}
  function path(label,sub,icon,select){
    const b=button('',select,'tj-path'),group=el('span');
    group.append(el('strong',label),el('small',sub));b.append(el('span',icon,'tj-path-icon'),group);return b;
  }
  function change(active){
    screen.classList.toggle('tjsp-open',active);law.setAttribute('aria-pressed',String(!active));course.setAttribute('aria-pressed',String(active));
    if(active)return library();clear();area.hidden=true;
  }
  const law=path('Trilha da Lei Seca','Artigos e memorização','§',()=>change(false));
  const course=path('Trilha de Conteúdo','Aulas e questões','▤',()=>change(true));
  tabs.append(law,course);change(false);
  async function library(){
    clear();area.hidden=false;const current=session,catalog=await read('catalog');if(current!==session)return;
    if(subject)area.append(button('‹ Todas as matérias',()=>{subject='';return library()}));
    heading(subject||'Minhas aulas');
    if(!catalog.length)area.append(el('p','Instale o ZIP privado do Escrevente TJSP para abrir as aulas e questões neste aparelho.'));
    if(!subject){
      const input=el('input');input.type='file';input.accept='.zip';input.hidden=true;
      const status=el('p');status.setAttribute('role','status');
      const trigger=button('⇧ Instalar pacote ZIP',()=>input.click());input.onchange=async()=>{if(!input.files[0])return;trigger.disabled=true;status.textContent='Instalando no aparelho…';try{await install(input.files[0]);await library()}catch(e){status.textContent=e.message;trigger.disabled=false}};
      area.append(trigger,input,status);
    }
    if(!catalog.length)return;
    const goal=el('label','◎ Meta de acertos · '+target()+'% '),range=el('input');range.type='range';range.min=1;range.max=100;range.value=target();range.oninput=()=>goal.firstChild.textContent='◎ Meta de acertos · '+range.value+'% ';range.onchange=()=>{localStorage.setItem(key('goal'),range.value);library()};goal.append(range);area.append(goal);
    const grid=el('div',null,'subjects-grid');area.append(grid);
    if(!subject){
      for(const name of [...new Set(catalog.map(m=>m.subject))].sort()){
        const b=button('',()=>{subject=name;return library()},'tj-subject');b.append(el('span',icons[name]||'▤','subject-symbol'),el('strong',name),el('small',catalog.filter(m=>m.subject===name).length+' aulas'));grid.append(b);
      }
    }else for(const m of catalog.filter(m=>m.subject===subject).sort((a,b)=>a.title.localeCompare(b.title,'pt-BR'))){
      const card=el('div',null,'contest-panel stack'),progress=JSON.parse(localStorage.getItem(key(m.id))||'{}');
      card.append(button('▤ '+m.title,()=>open(m,false)),el('small',m.number+' questões'));
      const score=el('strong',progress.accuracy==null?'Sem respostas':Math.round(progress.accuracy)+'% de acertos');
      score.style.color=progress.accuracy==null?'inherit':progress.accuracy>=target()?'#82d9ac':progress.accuracy>=target()*.8?'#ffd076':'#ff8994';card.append(score);
      if(m.number)card.append(button('▦ Mapa das questões',()=>open(m,true)));grid.append(card);
    }
  }
  async function open(m,map){
    clear();const current=session;const data=await read('data',m.id);
    const payload=await new Response(data.stream().pipeThrough(new DecompressionStream('gzip'))).json();
    if(session!==current)return;lesson=m;questions=payload.questions;sheet=Number(localStorage.getItem(key(m.id+'.page'))||1);index=0;
    if(map)showMap();else await reader();
  }
  function nav(){area.append(button('‹ '+subject,library));heading(lesson.title)}
  async function reader(){
    clear();nav();const current=session,bar=el('div',null,'row');area.append(bar);
    if(questions.length)bar.append(button('▤ Fazer questões',()=>{started=clock();quiz()}),button('▦ Mapa',showMap));
    const canvas=el('canvas');canvas.style.cssText='width:100%;height:auto;display:block';const controls=el('div',null,'row');controls.style.flexWrap='wrap';
    const theme=el('select');theme.setAttribute('aria-label','Tema de leitura');for(const t of ['Original','Escuro','Sépia'])theme.append(new Option(t,t));theme.value=localStorage.getItem(key('theme'))||'Original';
    const brightness=el('input');brightness.type='range';brightness.min=35;brightness.max=100;brightness.value=localStorage.getItem(key('brightness'))||100;brightness.setAttribute('aria-label','Brilho do PDF');
    const note=el('span');area.append(controls,canvas);
    const pdf=await read('pdf',lesson.id);if(session!==current)return;
    const task=getDocument({data:new Uint8Array(await pdf.arrayBuffer()),isEvalSupported:false});const loaded=await task.promise;if(current!==session){await loaded.destroy();return}doc=loaded;
    let renderSeq=0,renderTask;
    async function draw(){
      const serial=++renderSeq;renderTask?.cancel();sheet=Math.max(1,Math.min(sheet,loaded.numPages));localStorage.setItem(key(lesson.id+'.page'),String(sheet));note.textContent=sheet+' / '+loaded.numPages;
      const page=await loaded.getPage(sheet);if(serial!==renderSeq||current!==session)return;
      const raw=page.getViewport({scale:1}),v=page.getViewport({scale:Math.max(1.75,Math.min(3,devicePixelRatio*area.clientWidth/raw.width))});
      canvas.width=v.width;canvas.height=v.height;
      const colors=theme.value==='Escuro'?{background:'#141a2b',foreground:'#eef0fa'}:theme.value==='Sépia'?{background:'#f4e7ca',foreground:'#382b20'}:undefined;
      renderTask=page.render({canvasContext:canvas.getContext('2d'),viewport:v,pageColors:colors});
      try{await renderTask.promise}catch(e){if(e.name!=='RenderingCancelledException'&&current===session)throw e}
    }
    theme.onchange=()=>{localStorage.setItem(key('theme'),theme.value);draw()};brightness.oninput=()=>{canvas.style.filter='brightness('+brightness.value+'%)';localStorage.setItem(key('brightness'),brightness.value)};brightness.oninput();
    controls.append(button('‹ Página',()=>{sheet--;return draw()}),note,button('Página ›',()=>{sheet++;return draw()}),theme,el('span','☀ Brilho'),brightness);await draw();
  }
  function showMap(){
    clear();nav();area.append(el('h3','Mapa das questões'),button('Voltar à leitura',reader));
    const grid=el('div',null,'tj-number-grid'),answers=marks(lesson.id);questions.forEach((q,i)=>{const b=button(String(i+1),()=>{index=i;started=clock();quiz()});b.dataset.state=answers[q.n]==null?'pending':answers[q.n]===q.answer?'correct':'wrong';grid.append(b)});area.append(grid);
    area.append(button('Recomeçar questões',()=>{if(confirm('Zerar as respostas desta aula?')){localStorage.removeItem(key(lesson.id));index=0;started=clock();quiz()}}));
  }
  function quiz(){
    clear();nav();const q=questions[index],answers=marks(lesson.id),answered=Object.hasOwn(answers,q.n);
    const bar=el('div',null,'row'),time=el('span',null,'timer glass');
    function tick(){const seconds=Math.floor((clock()-started)/1000);time.textContent='⏱ '+Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0')}tick();timer=setInterval(tick,1000);
    bar.append(el('strong','Questão '+(index+1)+' de '+questions.length),time,button('▦ Mapa',showMap));area.append(bar);
    const match=q.stem.match(/^\(([^)]{2,550})\)\s*(.+)$/s);
    if(match)area.append(el('small',match[1].split('/').join(' · '),'badge'));
    area.append(el('article',match?match[2]:q.stem,'law-art tj-item'));
    const options=el('div',null,'study-options');q.choices.forEach((value,i)=>{
      const b=button(String.fromCharCode(65+i)+'   '+value,()=>{
        answers[q.n]=i;const marked=questions.filter(v=>Object.hasOwn(answers,v.n)),correct=marked.filter(v=>answers[v.n]===v.answer).length;
        localStorage.setItem(key(lesson.id),JSON.stringify({started:true,marks:answers,miss:marked.filter(v=>answers[v.n]!==v.answer).map(v=>v.n),accuracy:100*correct/marked.length,score:marked.length===questions.length?100*correct/marked.length:undefined}));quiz();
      },'opt '+(answered?(i===q.answer?'correct':i===answers[q.n]?'wrong':'dim'):''));b.disabled=answered;options.append(b)
    });area.append(options);
    if(answered){const feedback=el('div',null,'contest-panel stack');feedback.append(el('strong',answers[q.n]===q.answer?'✓ Correto':'✗ Resposta incorreta'),el('p','Gabarito · '+q.choices[q.answer]));if(q.comment)feedback.append(el('h3','Correção comentada'),el('p',q.comment));area.append(feedback,button(index+1<questions.length?'Próxima questão':'Ver resumo',()=>{if(index+1<questions.length){index++;quiz()}else summary()},'btn btn-primary'))}
    area.append(button('Consultar PDF da aula',()=>{sheet=q.page||sheet;return reader()}));
  }
  function summary(){clear();nav();const a=marks(lesson.id),done=questions.filter(q=>Object.hasOwn(a,q.n)),right=done.filter(q=>a[q.n]===q.answer).length;area.append(el('h3','Resumo da aula'),el('p',right+' acertos · '+(done.length-right)+' erros · '+(questions.length-done.length)+' pendentes'),button('Revisar pelo mapa',showMap),button('Voltar à leitura',reader))}
  return ()=>{clear();host.remove();screen.classList.remove('tjsp-open')};
}
const active=new Map();
function update(){
  for(const [screen,stop] of active)if(!screen.isConnected||screen.querySelector('.page-title')?.textContent!=='TJSP · Escrevente'){stop();active.delete(screen)}
  for(const screen of document.querySelectorAll('.contest-detail')){
    if(active.has(screen)||screen.querySelector(':scope > .tj-paths'))continue;
    const header=screen.querySelector(':scope > .page-header');if(header?.querySelector('h1')?.textContent==='TJSP · Escrevente')active.set(screen,mount(screen,header));
  }
}
new MutationObserver(update).observe(document.getElementById('root'),{subtree:true,childList:true});update();
