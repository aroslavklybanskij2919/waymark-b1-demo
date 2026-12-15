const $=s=>document.querySelector(s),main=$('main'),status=$('#status'),teacher=location.pathname==='/teacher'
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const titles=['Listening','Grammar','Vocabulary','Reading'],offset=[0,10,20,36]
let proof='',state,part=0,deadline,timer,active=false,playing=false,dirty=false,notice
const warn=s=>{clearTimeout(notice);$('aside').textContent=s;notice=setTimeout(()=>$('aside').textContent='',6000)}

const norm=s=>s.toLowerCase().trim().replace(/\s+/gu,' ').replace(/[’‘ʼ`]/g,"'").replace(/\s*'\s*/g,"'")
function score(r){
 const marks=keys.map((key,i)=>r.fix[i]??key.split('/').some(k=>norm(k)===norm(r.answers[i]||'')))
 const points=marks.filter(Boolean).length,pct=100*points/keys.length
 return {marks,points,pct:+pct.toFixed(1),grade:pct>=90?5:pct>=75?4:pct>=60?3:2,parts:[[0,10],[10,20],[20,36],[36,42]].map(([a,b])=>marks.slice(a,b).filter(Boolean).length)}
}
const [role,secret]=location.hash.slice(1).split('.')
const slot='trial-'+role
let db=JSON.parse(localStorage.getItem(slot)||'{"rows":[],"open":true}'),paper,keys,audioData
async function decrypt(bytes,key){
 const k=await crypto.subtle.importKey('raw',key,'AES-GCM',false,['decrypt'])
 return new Uint8Array(await crypto.subtle.decrypt({name:'AES-GCM',iv:bytes.slice(0,12)},k,bytes.slice(12)))
}
async function unlock(){
 if(!['teacher','preview'].includes(role)||!secret)throw Error()
 const get=async f=>new Uint8Array(await (await fetch('./'+f)).arrayBuffer())
 const key=await decrypt(await get(role+'.bin'),Uint8Array.from(atob(secret.replaceAll('-','+').replaceAll('_','/')),c=>c.charCodeAt(0)))
 const bytes=await decrypt(await get('test.bin'),key)
 const n=new DataView(bytes.buffer).getUint32(0)
 ;({paper,keys}=JSON.parse(new TextDecoder().decode(bytes.slice(4,4+n))))
 audioData=new Blob([bytes.slice(4+n)],{type:'audio/mpeg'})
}
const keep=()=>localStorage.setItem(slot,JSON.stringify(db))
async function api(url,data={}){
 let r=db.rows[0]
 if(url==='admin'){
 if(data.publish)db.published=true
 if(data.code)db.rows.find(x=>x.code===data.code).fix[data.index]=data.mark
 keep()
 return {...db,paper,keys,rows:db.rows.map(x=>({...x,...score(x)}))}
 }
 if(url==='state')return {login:true}
 if(url==='begin'){
 r={code:'DEMO'+(db.rows.length+1),name:data.name,answers:Array(42).fill(''),events:[],plays:0,fix:{},rev:0,end:Date.now()+2700000}
 db.rows.unshift(r);db.published=false
 }
 if(r.done)return {done:r.done,exits:r.events.length}
 if(url==='play'){if(r.plays>=2)throw Error('Лимит прослушиваний');r.plays++;keep();return audioData}
 if(data.answers){r.answers=data.answers;r.rev=data.rev}
 if(url==='exit')r.events.push({time:Date.now()})
 if(url==='abandon')r.done='Сдано досрочно'
 if(url==='finish'||Date.now()>=r.end)r.done='Демо завершено'
 keep()
 return {...r,paper,keys,exits:r.events.length,left:r.end-Date.now(),...score(r)}
}
function actions(){
 const bar=document.createElement('section')
 bar.innerHTML='<button id="restart">Новая попытка</button><button id="panel">Кабинет</button>'
 main.append(bar)
 $('#restart').onclick=()=>location.reload()
 $('#panel').onclick=()=>update()
}

const instructions=`<div class="rules"><h2>Перед началом</h2><ul><li>В контрольной одна попытка. Пройдите её за один сеанс. 45 минут идут даже без интернета.</li><li>В защищённом режиме телефон остаётся в приложении до выхода. Подготовьте аварийный пароль на бумаге.</li><li>Запись можно слушать дважды без перемотки.</li><li>Чтобы закончить раньше, нажмите «Сдать досрочно». Выполненные ответы засчитываются.</li><li>При зависании используйте аварийный пароль и сообщите учителю. Работа для вас закончена, но сам пароль не отправляет ответы.</li></ul></div>`
function login(){
 $('#escape').hidden=teacher
 main.className=''
 main.innerHTML='<form><div class="hero">'+$('#art').innerHTML+'<h1>'+(teacher?'Кабинет преподавателя':'Английский<br>язык')+'</h1></div><p>'+(teacher?'Waymark · English B1+':'45 минут · 4 раздела · 42 вопроса')+'</p>'+
 (teacher?'<label>Логин<input name="login" required></label><label>Пароль<input name="password" type="password" required></label>':'<label>Имя и фамилия<input name="name" required placeholder="Анна Иванова" maxlength="79"></label><label>Индивидуальный код<input name="code" required placeholder="Введите код" autocapitalize="characters"></label><p>Перед началом проверьте звук и заряд телефона.</p>')+
 '<button class="primary">'+(teacher?'Войти':'Начать тест')+'</button></form>'
 $('input[name=name]').value='Тест Ученик'
 $('input[name=code]').value='DEMO'
 $('input[name=code]').readOnly=true
 $('form p:last-of-type').textContent='Пробная версия. Ответы сохраняются только в этом браузере. Попытки можно повторять.'
 main.insertAdjacentHTML('beforeend','<section><button id="panel">Кабинет преподавателя</button></section>')
 $('#panel').onclick=()=>update()
 if(!teacher){
  const button=$('form button')
  button.insertAdjacentHTML('beforebegin',instructions+'<label class="agree"><input required type="checkbox" name="rules">Я прочитал правила</label><label class="agree"><input required type="checkbox" name="emergency">Я знаю, для чего нужен аварийный пароль и что при аварийном выходе нужно сообщить учителю</label>')
  button.disabled=true
  $('form').onchange=()=>{button.disabled=!$('input[name=rules]').checked||!$('input[name=emergency]').checked}
 }
 $('form').onsubmit=async e=>{
 e.preventDefault()
 const data=Object.fromEntries(new FormData(e.target))
 if(!teacher){data.name=data.name.trim().replace(/\s+/g,' ');data.code=data.code.trim().toUpperCase()}
 $('form button').disabled=true
 try{const r=await api(teacher?'admin':'begin',data);teacher?dashboard(r):start(r)}
 catch(err){warn(err.message);$('form button').disabled=false}
 }
}
function start(r){
 if(r.login)return login()
 if(r.done)return result(r)
 state=r;active=true;document.body.className='exam';deadline=Date.now()+r.left
 render();tick();timer=setInterval(tick,1000)
}
function tick(){
 if(!active)return
 const sec=Math.max(0,Math.ceil((deadline-Date.now())/1000))
 status.textContent=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')+' · Демо'
 if(!sec||sec%10===0)sync(dirty?'save':'ping')
}
function progress(){
 const n=state.answers.filter(a=>a.trim()).length
 $('#progress').value=n;$('#count').textContent=n+' из 42'
}
let context,source,started,clock
function player(){
 const button=$('#play')
 if(!button)return
 const elapsed=source?Math.floor(context.currentTime-started):0
 const interrupted=source&&context.state!=='running'
 button.disabled=playing?!interrupted:state.plays>=2
 button.textContent=interrupted?'Продолжить прослушивание':playing?(source?'Идёт запись · '+Math.floor(elapsed/60)+':'+String(elapsed%60).padStart(2,'0'):'Загрузка аудио…'):state.plays>=2?'Прослушивания завершены':'Слушать · '+(2-state.plays)+' из 2 осталось'
}
function stopAudio(){
 clearInterval(clock)
 if(source){
  source.onended=null
  source.stop()
  source.disconnect()
  source=null
 }
 playing=false
 player()
}
async function play(){
 if(!active)return
 if(playing){
  if(source&&context.state!=='running')await context.resume().catch(()=>warn('Проверьте звук'))
  return
 }
 if(state.plays>=2)return
 playing=true
 player()
 try{
  // Unlock the audio context in the tap handler before fetching the recording.
  if(!context){
   context=new (window.AudioContext||window.webkitAudioContext)()
   context.onstatechange=player
  }
  await context.resume()
  if(!active)return
  const blob=await api('play')
  state.plays++
  const buffer=await context.decodeAudioData(await blob.arrayBuffer())
  if(!active)return
  // One continuous source, no seekable HTML media timeline for lock-screen controls.
  source=context.createBufferSource()
  source.buffer=buffer
  source.connect(context.destination)
  source.onended=stopAudio
  started=context.currentTime
  source.start()
  clock=setInterval(player,250)
  player()
 }catch(e){stopAudio();warn('Не удалось воспроизвести запись. '+e.message)}
}
function emergencyExit(){
 if(!active)return
 const box=$('#escape')
 box.className='emergency'
 box.innerHTML='<p>Сдача не подтверждена. Если выйдете сейчас, сообщите преподавателю о сбое.</p><a href="./quit.html">Выйти без ожидания</a><button>Продолжить ожидание</button>'
 box.hidden=false
 box.querySelector('button').onclick=()=>{box.hidden=true}
}
function render(){
 $('#escape').hidden=true

 const {groups,reading,words}=state.paper
 const intro=['Rose and Jack are talking about holiday plans. Listen and answer True or False.','Complete the sentences with the correct past tense. Use Past Simple, Past Continuous or Past Perfect.','Fill in the gaps with the correct word from the box.','Read the text and choose the best answer.']
 main.innerHTML='<div class="row"><small>Раздел '+(part+1)+' из 4</small><small id="count"></small></div><progress id="progress" max="42"></progress><h1>'+titles[part]+'</h1><p>'+intro[part]+'</p>'+
 ['<section><button id="play" class="primary"></button><small>Без перемотки · © Exam English Ltd</small></section>','','<details open><summary>Word box</summary>'+words.join(' · ')+'</details>','<details open><summary>Lewis Clarke · To the South Pole</summary><div class="story">'+reading+'</div></details>'][part]+
 groups[part].map(([q,options],i)=>{
 const index=offset[part]+i,value=state.answers[index]
 return '<article><b>'+String(i+1).padStart(2,'0')+'</b>'+esc(q)+(options?'<div class="options '+(part===3?'stack':'')+'">'+options.map((o,j)=>{
 const letter='ABC'[j],a=part===3?letter:o
 return '<button data-index="'+index+'" data-value="'+a+'" class="'+(a===value?'chosen':'')+'">'+(part===3?letter+'. ':'')+esc(o)+'</button>'}).join('')+'</div>':'<input aria-label="Ответ '+(i+1)+'" maxlength="120" spellcheck="false" autocorrect="off" autocomplete="off" autocapitalize="off" placeholder="Your answer" data-index="'+index+'" value="'+esc(value)+'">')+'</article>'
 }).join('')+'<nav><button id="prev" '+(!part?'disabled':'')+'>Назад</button><small id="save">Сохранено</small><button class="primary" id="next">'+(part===3?'Сдать тест':'Далее')+'</button></nav>'
 progress();player()
 if($('#play'))$('#play').onclick=play
 $('#count').parentNode.insertAdjacentHTML('beforeend','<button id="leave">Сдать досрочно</button>')
 $('#leave').onclick=()=>{
  if(confirm('Сдать выполненные задания? Изменить ответы позже нельзя.')){
   setTimeout(emergencyExit,4000)
   sync('abandon')
  }
 }
 $('#prev').onclick=()=>go(part-1)
 $('#next').onclick=()=>{if(part<3)return go(part+1)
 const left=state.answers.filter(a=>!a.trim()).length
 if(confirm('Без ответа: '+left+'. Сдать работу? Изменить ответы позже нельзя.'))sync('finish')}
 window.scrollTo(0,0)
}
function go(n){part=n;render();if(dirty)sync('save')}
let debounce
function change(index,value){
 state.answers[index]=value;state.rev++;dirty=true;progress();$('#save').textContent='Сохраняю…'
 clearTimeout(debounce);debounce=setTimeout(()=>sync('save'),350)
}
main.oninput=e=>{if(active&&e.target.matches('input[data-index]'))change(e.target.dataset.index,e.target.value)}
main.onclick=e=>{
 const b=e.target
 if(active&&b.dataset.value){
 for(const el of b.parentNode.children)el.classList.toggle('chosen',el===b)
 change(b.dataset.index,b.dataset.value)}
}
async function sync(action,extra={}){
 if(!active)return
 const rev=state.rev
 try{
 const r=await api(action,{...extra,rev,answers:state.answers})
 if(!active)return
 if(r.done)return result(r)
 if(r.login)throw Error('Сессия истекла')
 state.exits=Math.max(state.exits,r.exits);state.plays=Math.max(state.plays,r.plays)
 if(action==='save'&&rev===state.rev){dirty=false;$('#save').textContent='Сохранено'}
 
 }catch(e){if(active){$('#save').textContent='Нет связи';warn('Проверьте соединение. '+e.message)}}
}

document.onvisibilitychange=()=>{if(active&&document.hidden)sync('exit')}
for(const type of ['copy','paste','contextmenu','cut'])document.addEventListener(type,e=>{if(active)e.preventDefault()})
function review(r,data,edit=false){
 return data.paper.groups.flat().map(([q,opt],i)=>{
 const answer=v=>opt?.length===3&&opt['ABC'.indexOf(v)]?v+' · '+esc(opt['ABC'.indexOf(v)]):esc(v||'—')
 return '<article><b>'+ (i+1)+' · '+(r.marks[i]?'Верно':'<span class="wrong">Ошибка</span>')+'</b>'+esc(q)+'<p>Ответ: '+answer(r.answers[i])+'<br>Ключ: '+answer(data.keys[i])+'</p>'+(edit?'<button data-mark="'+i+'">'+(r.marks[i]?'Снять балл':'Засчитать')+'</button>':'')+'</article>'
 }).join('')
}
function result(r){
 $('#escape').hidden=true
 active=false;clearInterval(timer);stopAudio();context?.close();document.body.className='';status.textContent='English · B1+'
 main.innerHTML='<article><h1>'+r.done+'</h1>'+(r.grade?'<h2>Оценка '+r.grade+' · '+r.pct+'%</h2>'+r.points+' из 42 баллов':r.done==='Аннулировано'&&r.exits<3?'Вы завершили попытку досрочно. Оценки нет.':'Зафиксировано три выхода.')+'</article>'+(r.keys?review(r,r):r.grade?'<p>Разбор откроется после публикации преподавателем. Запишите личный код результата для повторного просмотра: <b>'+esc(r.receipt)+'</b></p><button id="refresh">Проверить публикацию</button>':'')
 actions(); main.querySelector('article').insertAdjacentHTML('beforeend','<a class="quit" href="./quit.html">Завершить тест и выйти</a>')
 if($('#refresh'))$('#refresh').onclick=async()=>{try{result(await api('receipt',{receipt:r.receipt}))}catch(e){warn(e.message)}}
 window.scrollTo(0,0)
}
async function update(data={}){try{dashboard(await api('admin',data))}catch(e){warn(e.message)}}
function dashboard(d){
 $('#escape').hidden=true
 main.className='wide'
 const head=['Код','Ученик','Статус','Скрытия','Аудио','L /10','G /10','V /16','R /6','Баллы','%','Оценка']
 const rows=d.rows.map(r=>[r.code,r.name||'—',r.done||(r.name?'В работе':'Ожидает'),r.events.length,r.plays,...(r.done==='Аннулировано'?Array(7).fill('—'):[...r.parts,r.points,r.pct,r.grade].map(v=>r.done?v:'—'))])
 main.innerHTML='<div class="row"><h1>Работы учеников</h1><button id="logout">К тесту</button></div><p>Сдано: '+d.rows.filter(r=>r.done&&r.done!=='Аннулировано').length+' из 15 · '+(d.published?'Разбор опубликован':d.open?'Приём открыт':'Приём закрыт')+'</p><section><button id="reload">Обновить</button><button id="download">Скачать для Excel</button>'+(d.published?'':'<button id="access">'+(d.open?'Закрыть вход':'Открыть вход')+'</button><button class="primary" id="publish">Опубликовать разбор</button>')+'</section><div class="scroll"><table>'+[head,...rows].map((row,i)=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'<td>'+(i&&d.rows[i-1].name?'<button data-row="'+(i-1)+'">Открыть</button>':'')+'</td></tr>').join('')+'</table></div><div id="work"></div>'
 for(const b of document.querySelectorAll('#access,#publish'))b.hidden=true
 $('#logout').closest('.row').insertAdjacentHTML('afterend','<details><summary>Инструкция преподавателю</summary>Перед стартом выдайте пароль отдельно и проверьте звук. Скрытие страницы не доказывает списывание. При аварийном выходе проверьте сохранённые ответы.'+instructions+'</details>')
 $('#logout').onclick=async()=>{location.reload()}
 $('#reload').onclick=()=>update()
 if(!d.published){
 $('#access').onclick=()=>update({open:!d.open})
 $('#publish').onclick=()=>{if(confirm('Закрыть вход окончательно и показать ответы всем сдавшим?'))update({publish:true})}}
 $('#download').onclick=()=>{
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\ufeff'+[head,...rows].map(row=>row.map(v=>'"'+v+'"').join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
 a.download='English-B1.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
 for(const btn of document.querySelectorAll('[data-row]'))btn.onclick=()=>{
 const r=d.rows[btn.dataset.row],work=$('#work')
 work.innerHTML='<h2>'+esc(r.name)+'</h2>Страница скрывалась: '+(r.events.map(e=>new Date(e.time).toLocaleTimeString()).join(', ')||'—')+review(r,d,r.done&&r.done!=='Аннулировано')
 work.scrollIntoView()
 for(const b of work.querySelectorAll('button'))b.onclick=async()=>{
 const index=+b.dataset.mark,y=scrollY
 await update({code:r.code,index,mark:!r.marks[index]})
 document.querySelector('[data-row="'+btn.dataset.row+'"]').click();scrollTo(0,y)}
 }
}
try{await unlock();login()}catch{main.textContent='Для доступа нужна полная ссылка с ключом. Проверьте ссылку и подключение к интернету.'}