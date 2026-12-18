const $=s=>document.querySelector(s),main=$('main'),status=$('#status'),teacher=location.pathname.endsWith('/teacher.html')
const esc=s=>String(s??'').replaceAll('&','&amp;').replaceAll('<','&lt;').replaceAll('>','&gt;').replaceAll('"','&quot;')
const titles=['Listening','Grammar','Vocabulary','Reading']
let configProof='',proof='',state,part=0,deadline,timer,active=false,playing=false,dirty=false,notice
const warn=s=>{clearTimeout(notice);$('aside').textContent=s;notice=setTimeout(()=>$('aside').textContent='',6000)}
// A new document must not inherit the previous attempt's right to edit.
const pageId=Array.from(crypto.getRandomValues(new Uint8Array(16)),b=>b.toString(16).padStart(2,'0')).join('')
async function api(url,data={},signal){
 const slot=teacher?'wm-admin':'wm-student';const session=sessionStorage.getItem(slot);const response=await fetch("https://fhfaysiyegssjubazmso.supabase.co/functions/v1/waymark/"+url,{signal,method:'POST',headers:{'Content-Type':'application/json',Authorization:'Bearer eyJhbGciOiJIUzI1NiIsInR5cCI6IkpXVCJ9.eyJpc3MiOiJzdXBhYmFzZSIsInJlZiI6ImZoZmF5c2l5ZWdzc2p1YmF6bXNvIiwicm9sZSI6ImFub24iLCJpYXQiOjE3OTczNTAzMDQsImV4cCI6MjExMjkyNjMwNH0.gPmTvbkdAHa8uTwP-N59JkK-AFTDtx6xgI47dKpTU54'},body:JSON.stringify({...(teacher?{cohort}:{}),...data,proof,configProof,pageId,session}),keepalive:['exit','abandon','leave','finish'].includes(url)})
 if(response.ok&&url==='play'&&response.headers.get('content-type')?.includes('audio/mpeg'))return response.blob()
 if(!response.headers.get('content-type')?.includes('application/json')){
  const error=new Error('Нет связи с сервером теста. Если ошибка повторится, запросите актуальный файл SEB.')
  error.status=response.status>=500?response.status:502
  throw error
 }
 const result=await response.json().catch(()=>{throw Object.assign(Error('Получен неполный ответ сервера. Повторите запрос.'),{status:502})})
 if(!response.ok)throw Object.assign(Error(result.error),{status:response.status})
 if(result.session)sessionStorage.setItem(slot,result.session);if(data.logout)sessionStorage.removeItem(slot)
 return result
}
const instructions=`<div class="rules"><h2>Перед началом</h2><ul><li>В контрольной одна попытка. Не закрывайте и не обновляйте страницу. При повторном открытии продолжить будет нельзя. 45 минут идут даже без интернета.</li><li>На iPhone SEB ограничивает переключение приложений. После сдачи нажмите «Выйти из SEB». PIN нужен только при сбое.</li><li>Запись можно слушать дважды без перемотки.</li><li>Чтобы закончить раньше, нажмите «Сдать досрочно». Выполненные ответы засчитываются.</li><li>Если тест завис, сообщите учителю. При сбое учитываются ответы, дошедшие до сервера.</li></ul></div>`
function login(group=false){
 $('#escape').hidden=teacher
 main.className=''
 main.innerHTML='<form><div class="hero">'+$('#art').innerHTML+'<h1>'+(teacher?'Кабинет преподавателя':'Английский<br>язык')+'</h1></div><p>'+(teacher?'Waymark · English B1+':'45 минут · 4 раздела · 42 вопроса')+'</p>'+
 (teacher?'<label>Логин<input name="login" required></label><label>Пароль<input name="password" type="password" required></label>':'<label>Имя и фамилия<input name="name" required placeholder="Анна Иванова" maxlength="79"></label><label>Индивидуальный код<input name="code" required placeholder="Введите код" autocapitalize="characters"></label><p>Перед началом проверьте звук и заряд телефона.</p>')+
 '<button class="primary">'+(teacher?'Войти':'Начать тест')+'</button></form>'
 if(!teacher){
 main.insertAdjacentHTML('beforeend','<details><summary>Посмотреть сданную работу</summary><label>Код результата<input id="receipt" maxlength="12"></label><button id="lookup">Открыть результат</button></details>')
 $('#lookup').onclick=async()=>{try{result(await api('receipt',{receipt:$('#receipt').value.trim().toUpperCase()}))}catch(e){warn(e.message)}}
 }
 if(!teacher){
  const nameInput=$('input[name=name]')
  if(group){
   nameInput.required=false
   nameInput.closest('label').remove()
  }else if(location.hostname!=='127.0.0.1'){
   nameInput.value='Пробный Участник'
   nameInput.readOnly=true
  }
  const button=$('form button')
  button.insertAdjacentHTML('beforebegin',instructions+'<label class="agree"><input required type="checkbox" name="rules">Я прочитал правила</label><label class="agree"><input required type="checkbox" name="emergency">Я понимаю, что для сдачи нужно нажать кнопку в тесте</label>')
  button.disabled=true
  $('form').onchange=()=>{button.disabled=!$('input[name=rules]').checked||!$('input[name=emergency]').checked}
 }
 $('form').onsubmit=async e=>{
 e.preventDefault()
 const data=Object.fromEntries(new FormData(e.target))
 if(!teacher){data.name=(data.name||'').trim().replace(/\s+/g,' ');data.code=data.code.trim().toUpperCase()}
 $('form button').disabled=true
 try{const r=await api(teacher?'admin':'begin',data);teacher?dashboard(r):start(r)}
 catch(err){warn(err instanceof TypeError?'Не удалось подключиться. Проверьте сеть и повторите вход.':err.message);$('form button').disabled=false}
 }
}
function start(r){
 if(r.login)return login(r.group)
 if(r.done)return result(r)
 state=r;active=true;document.body.className='exam';deadline=Date.now()+r.left
 try{
 const pending=JSON.parse(localStorage.getItem('waymark-draft'))
 if(pending?.attempt===state.attempt&&pending.rev>state.rev){state.rev=pending.rev;state.answers=pending.answers;dirty=true}
 }catch{}
 render();if(dirty)sync('save');tick();timer=setInterval(tick,1000)
}
let finishing=false
window.addEventListener('online',()=>{if(active)sync(Date.now()>=deadline?'finish':dirty?'save':'ping')})
function tick(){
 if(!active)return
 const sec=Math.max(0,Math.ceil((deadline-Date.now())/1000))
 status.textContent=Math.floor(sec/60)+':'+String(sec%60).padStart(2,'0')+' · 45 мин'
 if(!sec){
 if(!main.inert){main.inert=true;stopAudio();$('#save').textContent='Отправка…';setTimeout(emergencyExit,5000)}
 if(!finishing){finishing=true;sync('finish').finally(()=>setTimeout(()=>finishing=false,3000))}
 }else if(sec%10===0)sync(dirty?'save':'ping')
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
let encryptedAudio
async function recording(){
 if(!state.mirror||!crypto.subtle)return (await api('play')).arrayBuffer()
 if(!encryptedAudio){
 const abort=new AbortController()
 const timeout=setTimeout(()=>abort.abort(),35000)
 try{
 const res=await fetch('https://aroslavklybanskij2919.github.io/waymark-b1-demo/listening-v1.bin',{signal:abort.signal,credentials:'omit',referrerPolicy:'no-referrer'})
 if(!res.ok)throw Error('Аудиофайл недоступен')
 const data=new Uint8Array(await res.arrayBuffer())
 const digest=new Uint8Array(await crypto.subtle.digest('SHA-256',data))
 if(Array.from(digest,v=>v.toString(16).padStart(2,'0')).join('')!==state.mirror)throw Error('Ошибка проверки записи')
 encryptedAudio=data
 }catch{
 if(!active||!navigator.onLine)throw Error('Проверьте интернет и повторите')
 return (await api('play')).arrayBuffer()
 }finally{clearTimeout(timeout)}
 }
 if(!active)throw Error('Время вышло')
 const reply=await api('play',{mirror:state.mirror})
 if(reply instanceof Blob)return reply.arrayBuffer()
 const key=await crypto.subtle.importKey('raw',Uint8Array.from(atob(reply.key),c=>c.charCodeAt(0)),'AES-GCM',false,['decrypt'])
 return crypto.subtle.decrypt({name:'AES-GCM',iv:encryptedAudio.slice(0,12)},key,encryptedAudio.slice(12))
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
  const bytes=await recording()
  state.plays++
  const buffer=await context.decodeAudioData(bytes)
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
 ['<section><button id="play" class="primary"></button><small>Без перемотки · © Exam English Ltd</small></section>','','<details open><summary>Word box</summary>'+words.join(' · ')+'</details>','<details open><summary>'+esc(state.paper.title||'Lewis Clarke · To the South Pole')+'</summary><div class="story">'+reading+'</div></details>'][part]+
 (state.order?.[part]||groups[part].map((_,i)=>i)).map((original,i)=>{
 const [q,options]=groups[part][original]
 const index=groups.slice(0,part).reduce((n,g)=>n+g.length,0)+original,value=state.answers[index]
 return '<article><b>'+String(i+1).padStart(2,'0')+'</b>'+esc(q)+(options?'<div class="options '+(part===3?'stack':'')+'">'+options.map((o,j)=>{
 const letter='ABC'[j],a=part===3?letter:o
 return '<button data-index="'+index+'" data-value="'+a+'" class="'+(a===value?'chosen':'')+'">'+(part===3?letter+'. ':'')+esc(o)+'</button>'}).join('')+'</div>':'<input aria-label="Ответ '+(i+1)+'" maxlength="120" spellcheck="false" autocorrect="off" autocomplete="off" autocapitalize="off" placeholder="Your answer" data-index="'+index+'" value="'+esc(value)+'">')+'</article>'
 }).join('')+'<nav><button id="prev" '+(!part?'disabled':'')+'>Назад</button><small id="save">Сохранено</small><button class="primary" id="next">'+(part===3?'Сдать тест':'Далее')+'</button></nav>'
 progress();player();if(dirty)$('#save').textContent='Не отправлено'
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
 try{localStorage.setItem('waymark-draft',JSON.stringify({attempt:state.attempt,answers:state.answers,rev:state.rev}))}catch{warn('Локальное сохранение недоступно')}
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
 if(action==='save'&&rev===state.rev){dirty=false;try{localStorage.removeItem('waymark-draft')}catch{};$('#save').textContent='Сохранено'}
 
 }catch(e){if(active){$('#save').textContent='Нет связи';warn('Проверьте соединение. '+e.message)}}
}
window.addEventListener('pagehide',()=>{
 if(!active||!state.order)return
 active=false
 clearInterval(timer)
 main.inert=true
 stopAudio()
 api('leave',{answers:state.answers,rev:state.rev}).catch(()=>{})
})
window.addEventListener('pageshow',event=>{
 if(event.persisted&&state?.order&&main.inert)location.reload()
})
document.onvisibilitychange=()=>{if(active)sync(document.hidden?'exit':'ping',{id:crypto.randomUUID()})}
for(const type of ['copy','paste','contextmenu','cut'])document.addEventListener(type,e=>{if(active)e.preventDefault()})
function review(r,data,edit=false){
 return data.paper.groups.flat().map(([q,opt],i)=>{
 const answer=v=>opt?.length===3&&opt['ABC'.indexOf(v)]?v+' · '+esc(opt['ABC'.indexOf(v)]):esc(v||'—')
 return '<article><b>'+ (i+1)+' · '+(r.marks[i]?'Верно':'<span class="wrong">Ошибка</span>')+'</b>'+esc(q)+'<p>Ответ: '+answer(r.answers[i])+'<br>Ключ: '+answer(data.keys[i])+'</p>'+(edit?'<button data-mark="'+i+'">'+(r.marks[i]?'Снять балл':'Засчитать')+'</button>':'')+'</article>'
 }).join('')
}
function result(r){
 main.inert=false
 try{localStorage.removeItem('waymark-draft')}catch{}
 $('#escape').hidden=true
 active=false;clearInterval(timer);stopAudio();context?.close();document.body.className='';status.textContent='English · B1+'
 main.innerHTML='<article><h1>'+r.done+'</h1>'+(r.grade?'<h2>Оценка '+r.grade+' · '+r.pct+'%</h2>'+r.points+' из 42 баллов':r.done==='Аннулировано'&&r.exits<3?'Вы завершили попытку досрочно. Оценки нет.':'Зафиксировано три выхода.')+'</article>'+(r.keys?review(r,r):r.grade?'<p>Разбор откроется после публикации преподавателем. Запишите личный код результата для повторного просмотра: <b>'+esc(r.receipt)+'</b></p><button id="refresh">Проверить публикацию</button>':'')
 if(['Повторное открытие','Страница закрыта'].includes(r.done))main.querySelector('article').insertAdjacentHTML('beforeend','<p>Попытка завершена. Учтены ответы, полученные сервером.</p>')
 if(r.latePending)main.querySelector('article').insertAdjacentHTML('beforeend','<p>Поздние ответы переданы преподавателю на проверку. Оценка предварительная.</p>')
 main.querySelector('article').insertAdjacentHTML('beforeend','<a class="quit" href="./quit.html">'+(r.device==='Android · Fully'?'Выйти из теста':'Выйти из SEB')+'</a>')
 if($('#refresh'))$('#refresh').onclick=async()=>{try{result(await api('receipt',{receipt:r.receipt}))}catch(e){warn(e.message)}}
 window.scrollTo(0,0)
}
let cohort=new URLSearchParams(location.search).get('group')==='2'?2:1
async function update(data={}){try{dashboard(await api('admin',{cohort,...data}))}catch(e){warn(e.message)}}
function dashboard(d){
 cohort=d.cohort||1
 history.replaceState(null,'','?group='+cohort)
 $('#escape').hidden=true
 main.className='wide'
 const head=['Код','Ученик','Устройство','Статус','Скрытия','Аудио','L /10','G /10','V /'+d.paper.groups[2].length,'R /'+d.paper.groups[3].length,'Баллы','%','Оценка']
 const rows=d.rows.map(r=>[r.code,r.surname||r.name||(r.number?'Участник '+String(r.number).padStart(2,'0'):'—'),r.device||'—',r.late?'Поздние ответы':r.done||(r.name?'В работе':'Ожидает'),r.events.length,r.plays,...(r.done==='Аннулировано'?Array(7).fill('—'):[...r.parts,r.points,r.pct,r.grade].map(v=>r.done?v:'—'))])
 main.innerHTML='<div class="row"><h1>Работы учеников</h1><button id="logout">Выйти</button></div><p>Сдано: '+d.rows.filter(r=>r.done&&r.done!=='Аннулировано').length+' из '+d.rows.length+' · '+(d.published?'Разбор опубликован':d.open?'Приём открыт':'Приём закрыт')+'</p><section><button id="reload">Обновить</button><button id="download">Скачать для Excel</button>'+(d.published?'':'<button id="access">'+(d.open?'Закрыть вход':'Открыть вход')+'</button><button class="primary" id="publish">Опубликовать разбор</button>')+'</section><div class="scroll"><table>'+[head,...rows].map((row,i)=>'<tr>'+row.map(v=>'<td>'+esc(v)+'</td>').join('')+'<td>'+(i&&d.rows[i-1].name?'<button data-row="'+(i-1)+'">Открыть</button>':'')+'</td></tr>').join('')+'</table></div><div id="work"></div>'
 $('#logout').closest('.row').insertAdjacentHTML('afterend','<details><summary>Инструкция преподавателю</summary>Перед стартом проверьте звук. Скрытие страницы не доказывает списывание. При аварийном выходе проверьте сохранённые ответы.'+instructions+'</details>')
 if(d.group){
 const note=document.createElement('p')
 note.textContent='Группа '+cohort+' · '+d.rows.length+' уч. · Каждому выдайте только его код.'
 main.prepend(note)
 for(const id of [2,1]){
  const tab=document.createElement('button')
  tab.textContent=id===1?'Группа 1 · Путешествия':'Группа 2 · Работа'
  tab.disabled=id===cohort
  tab.onclick=()=>update({cohort:id})
  main.prepend(tab)
 }
 }else if(d.pilot){
 const hint=document.createElement('p')
 hint.textContent='Пробный прогон · Используйте вымышленные имена. Не передавайте ученикам эти коды.'
 main.prepend(hint)
 const reset=document.createElement('button')
 reset.textContent='Новый пилот'
 reset.disabled=d.rows.some(x=>x.end&&!x.done)
 reset.onclick=()=>{if(confirm('Архивировать этот прогон и создать четыре новых пробных кода?'))update({resetPilot:true})}
 $('section').append(reset)
 const release=document.createElement('button')
 release.textContent='Подготовить 9 кодов'
 release.disabled=reset.disabled||!d.rows.some(r=>r.done)||d.rows.some(r=>r.late)
 release.onclick=()=>{
 if(confirm('Проверили запуск на телефонах, звук, выход и результаты? Пилот будет архивирован. Новые коды появятся в порядке списка, вход останется закрытым до нажатия «Открыть вход».'))update({startGroup:true,checked:true})
 }
 $('section').append(release)}
 $('#logout').onclick=async()=>{await api('admin',{logout:true});login()}
 $('#reload').onclick=()=>update()
 if(!d.published){
 $('#access').onclick=()=>update({open:!d.open})
 $('#publish').onclick=()=>{if(confirm('Закрыть вход окончательно и показать ответы всем сдавшим?'))update({publish:true})}}
 $('#download').onclick=()=>{
 const a=document.createElement('a')
 a.href=URL.createObjectURL(new Blob(['\ufeff'+[head,...rows].map(row=>row.map(v=>'"'+v+'"').join(';')).join('\r\n')],{type:'text/csv;charset=utf-8'}))
 a.download='English-B1-'+cohort+'.csv';a.click();setTimeout(()=>URL.revokeObjectURL(a.href),1000)}
 for(const btn of document.querySelectorAll('[data-row]'))btn.onclick=()=>{
 const r=d.rows[btn.dataset.row],work=$('#work')
 work.innerHTML='<h2>'+esc(r.surname||r.name)+'</h2>Страница скрывалась: '+(r.events.map(e=>new Date(e.time).toLocaleTimeString()).join(', ')||'—')+review(r,d,r.done&&r.done!=='Аннулировано')
 const info=document.createElement('section')
 info.textContent='Последняя связь: '+(r.seen?new Date(r.seen).toLocaleTimeString():'—')
 if(r.closedAt)info.append(' · '+r.done+' в '+new Date(r.closedAt).toLocaleTimeString())
 if(!r.done||r.late&&!d.published){
 const button=document.createElement('button')
 button.textContent=r.late?'Принять поздние ответы':'Завершить по сохранённым ответам'
 button.onclick=()=>{if(confirm('Подтвердить изменение результата?'))update({code:r.code,...(r.late?{acceptLate:true}:{finalize:true})})}
 info.append(button)}
 if(r.late&&!d.published){
 const reject=document.createElement('button')
 reject.textContent='Оставить ответы, полученные в срок'
 reject.onclick=()=>{if(confirm('Отклонить поздние изменения?'))update({code:r.code,rejectLate:true})}
 info.append(reject)}
 if(r.late)for(const [i,a] of r.late.entries())if(a!==r.answers[i]){const line=document.createElement('p');line.textContent='№ '+(i+1)+' · '+a;info.append(line)}
 work.prepend(info)
 work.scrollIntoView()
 for(const b of work.querySelectorAll('[data-mark]'))b.onclick=async()=>{
 const index=+b.dataset.mark,y=scrollY
 await update({code:r.code,index,mark:!r.marks[index]})
 document.querySelector('[data-row="'+btn.dataset.row+'"]').click();scrollTo(0,y)}
 }
}
async function connect(){
 for(let n=1;n<=3;n++){
  main.innerHTML='<article role="status"><h2>Проверяем подключение</h2><p>'+(n===1?'Подождите немного.':'Повторяем запрос · '+n+' из 3')+' Не обновляйте страницу.</p></article>'
  const controller=new AbortController()
  const timeout=setTimeout(()=>controller.abort(),15000)
  try{
   const security=window.SafeExamBrowser?.security
   if(security?.updateKeys)await new Promise(resolve=>{setTimeout(resolve,1500);security.updateKeys(resolve)})
   configProof=security?.configKey||''
   proof=security?.browserExamKey||''
   const data=await api(teacher?'admin':'state',{},controller.signal)
   return teacher?dashboard(data):start(data)
  }catch(e){
   const denied=e.status===403
   if(teacher&&denied)return login()
   if(n<3&&!denied&&(e.name==='AbortError'||e instanceof TypeError||e instanceof SyntaxError||e.status>=500)){
    await new Promise(resolve=>setTimeout(resolve,700*n))
    continue
   }
   main.innerHTML='<article><h2>Вход в тест</h2><p>'+esc(denied?e.message:'Сервер не ответил. Проверьте подключение и повторите запрос.')+'</p><button id="retry">Повторить</button></article>'
   $('#retry').onclick=connect
   return
  }finally{clearTimeout(timeout)}
 }
}
await connect()

