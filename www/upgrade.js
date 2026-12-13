/* AMORI extended experience. Offline-first; sensitive data remains local and unencrypted in this preview. */
(function(){
"use strict";
const A=()=>{state.amori ||= {wizard:0,areas:[],responsibilities:[],difficulties:[],health:[],mentor:{tone:"strict",repeats:2,interval:10,quietFrom:"22:00",quietTo:"08:00"},sleep:"08:00",aims:[],daily:[]};return state.amori};
const options={
areas:["Гигиена","Дом и уборка","Питание","Сон","Здоровье","Работа и учёба","Общение","Финансы","Отдых и хобби"],
difficulties:["Не могу встать с кровати","Забываю о гигиене","Нет сил на душ","Накапливается мусор","Не мою посуду","Забываю поесть","Не могу уснуть","Много времени в телефоне","Сложно принимать решения","Не могу начать дело","Забываю лекарства","Трудно выходить из дома"],
responsibilities:["Кормить кошку","Менять воду питомцу","Убирать лоток","Гулять с собакой","Поливать растения","Заботиться о близких","Оплачивать счета","Покупать продукты","Стирать одежду","Готовить еду","Работать или учиться"],
aims:["Наладить гигиену","Поддерживать чистоту дома","Наладить сон","Лучше питаться","Уделять время хобби","Выполнять дела вовремя","Больше двигаться","Научиться отдыхать","Следить за самочувствием","Найти новое увлечение"]
};
const stages=["Приветствие","Что даётся тяжело","Ответственности","Повседневные сферы","Распорядок дня","Лекарства","Мечты и цели","Наставник","План на каждый день","Проверка"];
const esc=safe;
const chips=(field,arr)=>'<div class="am-chips">'+arr.map(x=>'<button type="button" class="am-chip '+(A()[field].includes(x)?"picked":"")+'" data-am-toggle="'+field+'" data-am-value="'+esc(x)+'">'+esc(x)+'</button>').join("")+'</div>';
const textField=(label,key,placeholder,type="text")=>'<label class="am-label">'+esc(label)+'</label><input data-am-field="'+key+'" type="'+type+'" placeholder="'+esc(placeholder)+'" value="'+esc(A()[key]||"")+'">';
const selected=(key)=>A()[key]||[];
const addTask=(title,category,time,essential=false)=>{if(!state.tasks.some(t=>t.title.toLowerCase()===title.toLowerCase()))state.tasks.push({id:id(),title,category,frequency:"daily",enabled:true,essential,time,reminderRepeats:0,reminderInterval:10,proof:"check"});};
const steps=[
()=>'<p>Это место для твоего распорядка, здоровья, обязанностей и мечтаний. Заполни только то, чем готова поделиться; всё можно изменить позже.</p><div class="am-illustration"><img src="assets/woodland.svg" alt="Нарисованный сказочный домик-библиотека внутри дерева"></div>'+textField("Как к тебе обращаться?","nickname","Имя или псевдоним"),
()=>'<p>Выбери сложности, с которыми AMORI должен помогать. Мы не ставим диагнозы.</p>'+chips("difficulties",options.difficulties),
()=>'<p>Выбери обязанности. На следующем этапе можно настроить время и частоту.</p>'+chips("responsibilities",options.responsibilities),
()=>'<p>Что тебе важно наладить в повседневной жизни?</p>'+chips("areas",options.areas),
()=>'<p>Укажи привычное время подъёма. Задачи можно будет переносить и отключать.</p>'+textField("Время пробуждения","sleep","08:00","time")+'<p class="am-small">AMORI не будет запрещать отдыхать, если самочувствие ухудшилось.</p>',
()=>'<p>Можно добавить первое лекарство. Остальные — в разделе «Здоровье». Указывай только назначенную схему.</p><form id="am-wizard-med"><label>Название</label><input name="name" placeholder="Название препарата"><label>Время</label><input name="time" type="time" value="09:00"><div class="am-two"><div><label>Осталось штук</label><input name="stock" type="number" min="0" step="0.25" value="30"></div><div><label>Штук в день</label><input name="dose" type="number" min="0" step="0.25" value="1"></div></div><button class="secondary" type="submit">Добавить лекарство</button></form><div class="am-list">'+state.meds.map(m=>'<p>'+esc(m.name)+' · '+esc(m.time)+'</p>').join("")+'</div>',
()=>'<p>Что хочется изменить или попробовать? Мечты можно редактировать.</p>'+chips("aims",options.aims)+textField("Своя мечта","customAim","Например, вернуться к рисованию"),
()=>'<p>Наставник будет напоминать о выбранных делах. Более настойчивые сигналы возможны, но не гарантируются каждую минуту в фоне.</p><label>Тон общения</label><select data-am-mentor="tone"><option value="soft">Заботливый</option><option value="strict">Строгий</option><option value="commander">Командир</option><option value="sarcastic">Саркастичный</option></select><label>Количество повторов (0–5)</label><input data-am-mentor="repeats" type="number" min="0" max="5" value="'+(A().mentor.repeats??2)+'"><label>Интервал повторов, минут (не менее 10)</label><input data-am-mentor="interval" type="number" min="10" max="60" value="'+(A().mentor.interval??10)+'"><p class="am-small">Экстренный выход доступен всегда. Приложение не блокирует сторонние программы.</p>',
()=>'<p>Предлагаемые ежедневные действия. Выбери подходящие — изменения можно вносить в любой момент.</p>'+chips("daily",["Почистить зубы","Умыться","Позавтракать","Выпить воды","Встать с кровати","Покормить питомца","Убрать лоток","Убрать 5 минут","Проверить самочувствие","Проверить лекарства","Почитать 10 минут"]),
()=>'<p>Ты сможешь изменить любой пункт после настройки. Это стартовый набор, не обязательство выполнить всё сразу.</p><div class="am-review"><b>Трудности:</b> '+selected("difficulties").length+'<br><b>Ответственности:</b> '+selected("responsibilities").length+'<br><b>Сферы:</b> '+selected("areas").length+'<br><b>Лекарства:</b> '+state.meds.length+'<br><b>Мечты:</b> '+selected("aims").length+'<br><b>Дела:</b> '+selected("daily").length+'</div>'
];
function wizard(){
 const n=Math.min(A().wizard||0,stages.length-1);
 const root=$("#app"); if(!root)return;
 document.querySelector(".nav")?.remove();
 root.innerHTML='<div class="am-wizard"><header class="am-wiz-header"><div class="am-logo">AMORI</div><span>Знакомство · '+(n+1)+'/'+stages.length+'</span></header><div class="am-progress"><div style="width:'+((n+1)/stages.length*100)+'%"></div></div><section class="am-wizard-card"><span class="am-over">ТВОЙ ПЕРСОНАЛЬНЫЙ МИР</span><h1>'+stages[n]+'</h1>'+steps[n]()+'<div class="am-wiz-actions">'+(n?'<button class="secondary" data-am-back>Назад</button>':'')+'<button class="primary" data-am-next>'+(n===stages.length-1?'Создать мой план':'Дальше')+'</button></div><button class="am-skip" data-am-skip>'+(n===stages.length-1?'':'Пропустить этап')+'</button></section><p class="am-footer">Данные пока хранятся локально без шифрования. Медицинскую информацию вводить необязательно.</p></div>';
 const selector=root.querySelector('[data-am-mentor="tone"]');if(selector)selector.value=A().mentor.tone||"strict";
}
function finishWizard(){
 const a=A(); if(a.nickname)state.name=a.nickname;
 const categoryFor=title=>/зуб|умыт|душ|одежд/.test(title.toLowerCase())?"Гигиена":/лоток|питом|кош|собак/.test(title.toLowerCase())?"Дом":/лекар|самочувств/.test(title.toLowerCase())?"Здоровье":/завтрак|вода|поесть|готовить|продукт/.test(title.toLowerCase())?"Питание":/спать|кровать/.test(title.toLowerCase())?"Сон":"Дом";
 [...a.daily,...a.responsibilities].forEach(t=>{addTask(t,categoryFor(t),a.sleep||"08:00",/лекар|кормить|лоток/.test(t.toLowerCase()));const item=state.tasks.find(x=>x.title.toLowerCase()===t.toLowerCase());if(item&&!item.time)item.time=a.sleep||"08:00";});
 [...a.aims,a.customAim?.trim()].filter(Boolean).forEach(t=>{if(!state.goals.some(g=>g.title===t))state.goals.push({id:id(),title:t,step:"Выбрать один посильный шаг",why:"Моя личная цель"})});
 state.onboarded=true;save();tab="today";render();schedule();
 notice("Твой план готов. Его можно изменить в любой момент.");
}
const baseRender=render;
const baseHealth=healthPage;
const baseSettings=settingsPage;
const baseModal=modalView;
function metricsPage(){
 const values=[...A().health].sort((a,b)=>b.at.localeCompare(a.at));
 return '<div class="am-banner"><img src="assets/woodland.svg" alt="Сказочная лесная библиотека"><div><span class="am-over">ДНЕВНИК ЗДОРОВЬЯ</span><h2>Пульс, давление, температура</h2><p>Записывай измерения и самочувствие без оценок и диагнозов.</p></div></div><section class="card"><h3>Новое измерение</h3><form id="am-health-form"><div class="am-two"><div><label>Систолическое, мм рт. ст.</label><input name="sys" type="number" min="40" max="300" placeholder="120"></div><div><label>Диастолическое, мм рт. ст.</label><input name="dia" type="number" min="20" max="200" placeholder="80"></div><div><label>Пульс, уд/мин</label><input name="pulse" type="number" min="20" max="250" placeholder="75"></div><div><label>Температура, °C</label><input name="temp" type="number" min="30" max="45" step="0.1" placeholder="36.6"></div></div><label>Самочувствие (0–10)</label><input name="well" type="number" min="0" max="10" placeholder="6"><label>Заметка</label><textarea name="note" maxlength="2000" placeholder="Симптомы и обстоятельства"></textarea><button class="primary" type="submit">Сохранить измерение</button></form></section><h2 class="section">История измерений</h2>'+(values.length?values.map(v=>'<section class="card"><div class="flex"><b>'+new Date(v.at).toLocaleString("ru-RU")+'</b><button class="subtle danger" data-am-delete-health="'+esc(v.id)+'">Удалить</button></div><div class="am-stat-row">'+(v.sys&&v.dia?'<span>Давление <b>'+v.sys+'/'+v.dia+'</b></span>':'')+(v.pulse?'<span>Пульс <b>'+v.pulse+'</b></span>':'')+(v.temp?'<span>Температура <b>'+v.temp+'°</b></span>':'')+(v.well!==""?'<span>Состояние <b>'+v.well+'/10</b></span>':'')+'</div><p class="note">'+esc(v.note||"")+'</p></section>').join(""):'<div class="card empty">Пока измерений нет.</div>')+'<p class="note">Значения не являются медицинским заключением. При тревожных симптомах обращайся за профессиональной помощью.</p>';
}
function mentorPage(){
 const m=A().mentor;
 const lines={soft:"Начнём с одного небольшого действия.",strict:"Время пришло. Выбери первый шаг.",commander:"Поднимайся. Ноги на пол. Начинаем.",sarcastic:"Кровать явно хороша, но планам тоже нужен шанс."};
 return '<div class="am-banner"><img src="assets/woodland.svg" alt="Лесной домик"><div><span class="am-over">ТВОЙ НАСТАВНИК</span><h2>Твёрдый характер, бережные правила</h2></div></div><section class="card"><h3>Характер наставника</h3><label>Манера общения</label><select data-am-mentor="tone">'+["soft","strict","commander","sarcastic"].map((x,i)=>'<option value="'+x+'" '+(m.tone===x?"selected":"")+'>'+["Заботливый","Строгий","Командир","Саркастичный"][i]+'</option>').join("")+'</select><div class="am-mentor-quote">'+esc(lines[m.tone]||lines.strict)+'</div><label>Повторов уведомления (0–5)</label><input data-am-mentor="repeats" type="number" min="0" max="5" value="'+(m.repeats??2)+'"><label>Интервал, минут (10–60)</label><input data-am-mentor="interval" type="number" min="10" max="60" value="'+(m.interval??10)+'"><p class="note">При включённых напоминаниях повторы планируются заранее в Android; доставка зависит от системы и разрешений.</p></section><section class="card"><h3>Начать сложное дело</h3><p class="note">Наставник поможет сфокусироваться на одном шаге. Можно остановить в любой момент.</p><button class="primary" data-am-challenge>Начать сценарий</button></section><section class="card"><h3>Безопасность</h3><p class="note">Строгий режим добровольный. Он не препятствует экстренным вызовам, не блокирует другие приложения и не применяется к подтверждению приёма лекарств.</p></section>';
}
function insertNavigation(){
 const nav=$(".nav");if(!nav)return;
 nav.insertAdjacentHTML("beforeend",'<button data-am-tab="metrics" class="'+(tab==="metrics"?"active":"")+'"><span class="am-nav-icon">♡</span><span>Показатели</span></button><button data-am-tab="mentor" class="'+(tab==="mentor"?"active":"")+'"><span class="am-nav-icon">☾</span><span>Наставник</span></button>');
}
render=function(){
 if(!state.onboarded){wizard();return}
 baseRender();
 if(tab==="metrics"||tab==="mentor"){
 const main=$(".app main");if(main)main.innerHTML=tab==="metrics"?metricsPage():mentorPage();
 }
 insertNavigation();
};
healthPage=function(){return baseHealth()+'<section class="card"><h3>Дневник показателей</h3><p class="note">История давления, пульса, температуры и самочувствия.</p><button class="secondary" data-am-tab="metrics">Открыть дневник здоровья</button></section>'};
settingsPage=function(){return baseSettings()+'<section class="card"><h3>Персональная анкета</h3><p class="note">Повторное прохождение не удаляет задачи, аптечку и дневники.</p><button class="secondary" data-am-revisit>Изменить первоначальную анкету</button></section>'};
modalView=function(){
 let html=baseModal();
 if(modal.startsWith("task")){
 const task=state.tasks.find(t=>t.id===modal.split(":")[1]);
 const more='<div class="am-advanced"><h3>Настройки напоминаний</h3><label>Время</label><input name="am_time" type="time" value="'+esc(task?.time||"08:00")+'"><label>Повторы (0–5)</label><input name="am_repeats" type="number" min="0" max="5" value="'+(task?.reminderRepeats??0)+'"><label>Интервал (10–60 минут)</label><input name="am_interval" type="number" min="10" max="60" value="'+(task?.reminderInterval??10)+'"><label>Подтверждение</label><select name="am_proof"><option value="check">Обычная отметка</option><option value="math" '+(task?.proof==="math"?"selected":"")+'>Небольшая задача</option></select></div>';
 html=html.replace('<div class="flex" style="margin-top:16px">',more+'<div class="flex" style="margin-top:16px">');
 }
 return html;
};
let pendingTask=null;
document.addEventListener("submit",e=>{
 if(e.target.matches('[data-form="task"]')){
  const f=new FormData(e.target);pendingTask={originalId:modal.split(":")[1],time:f.get("am_time")||"08:00",reminderRepeats:Math.max(0,Math.min(5,Number(f.get("am_repeats"))||0)),reminderInterval:Math.max(10,Math.min(60,Number(f.get("am_interval"))||10)),proof:f.get("am_proof")||"check"};
  queueMicrotask(()=>{if(!pendingTask)return;const t=state.tasks.find(x=>x.id===pendingTask.originalId)||state.tasks[state.tasks.length-1];if(t){Object.assign(t,pendingTask);delete t.originalId;save();schedule()}pendingTask=null;});
 }
},true);
const native=()=>Capacitor.isNativePlatform()&&!!LocalNotifications;
let scheduleBusy=false;
schedule=async function(){
 if(scheduleBusy||!native())return;
 scheduleBusy=true;
 try{
  const p=await LocalNotifications.checkPermissions();
  const old=await LocalNotifications.getPending();
  const owned=old.notifications.filter(n=>Number(n.id)>=1000&&Number(n.id)<1100);
  if(owned.length)await LocalNotifications.cancel({notifications:owned});
  if(p.display!=="granted"||!state.settings.remind)return;
  const entries=[];
  const base=new Date();
  const am=A(),quietFrom=am.mentor.quietFrom||"22:00",quietTo=am.mentor.quietTo||"08:00";
  const minute=str=>{const x=/^(\d\d):(\d\d)$/.exec(str||"");return x?Number(x[1])*60+Number(x[2]):null};
  const isQuiet=dt=>{const t=dt.getHours()*60+dt.getMinutes(),a=minute(quietFrom),b=minute(quietTo);return a===null||b===null?false:a>b?(t>=a||t<b):(t>=a&&t<b)};
  for(let offset=0;offset<7;offset++){
   const date=new Date(base);date.setDate(base.getDate()+offset);
   const dateKey=date.toLocaleDateString("sv-SE");
   const tasks=state.tasks.filter(t=>t.enabled&&t.frequency==="daily"&&t.time&&!state.completed[dateKey+":"+t.id]);
   for(const t of tasks){
    const time=minute(t.time);if(time===null)continue;
    const when=new Date(date);when.setHours(Math.floor(time/60),time%60,0,0);
    const reps=Math.max(0,Math.min(5,Number(t.reminderRepeats)||0)), interval=Math.max(10,Number(t.reminderInterval)||10);
    for(let k=0;k<=reps;k++){
     const at=new Date(when.getTime()+k*interval*60000);
     if(at<=base||isQuiet(at))continue;
     entries.push({at,title:"AMORI · "+t.title,body:k?"Наставник напоминает о выбранной задаче":"Время выполнить запланированное дело",extra:{kind:"task",taskId:t.id}});
    }
   }
   for(const m of state.meds.filter(x=>x.time&&Number(x.stock)>0)){
    const time=minute(m.time);if(time===null)continue;
    const at=new Date(date);at.setHours(Math.floor(time/60),time%60,0,0);
    if(at>base)entries.push({at,title:"AMORI · Приём по расписанию",body:m.name+": проверь назначение врача",extra:{kind:"med",medId:m.id}});
   }
  }
  entries.sort((a,b)=>a.at-b.at);
  const items=entries.slice(0,60).map((x,i)=>({id:1000+i,title:x.title,body:x.body,schedule:{at:x.at},extra:x.extra}));
  if(items.length)await LocalNotifications.schedule({notifications:items});
 }catch(err){console.warn("AMORI notifications:",err);notice("Не удалось обновить расписание уведомлений")}
 finally{scheduleBusy=false}
};
async function enableReminders(){
 if(!native())return notice("Напоминания доступны в Android-сборке");
 try{const p=await LocalNotifications.requestPermissions();if(p.display!=="granted")return notice("Разрешение не предоставлено");state.settings.remind=true;save();await schedule();notice("Напоминания включены")}catch{notice("Не удалось включить уведомления")}
}
function challenge(){
 const x=2+Math.floor(Math.random()*7),y=2+Math.floor(Math.random()*7);
 const root=document.createElement("div");root.className="am-challenge";root.innerHTML='<div class="am-challenge-card"><img src="assets/woodland.svg" alt=""><h2>Одна задача за раз</h2><p>Поставь ноги на пол или выбери первое доступное действие. Чтобы завершить сессию, реши пример.</p><label>'+x+' + '+y+' = ?</label><input type="number" id="am-answer" inputmode="numeric"><button class="primary" id="am-check">Завершить</button><button class="secondary" id="am-emergency">Остановить без проверки</button><p class="note" id="am-feedback"></p></div>';
 document.body.append(root);
 root.querySelector("#am-check").onclick=()=>{if(Number(root.querySelector("#am-answer").value)===x+y){root.remove();notice("Сценарий завершён")}else root.querySelector("#am-feedback").textContent="Попробуй ещё раз или воспользуйся безопасным выходом"};
 root.querySelector("#am-emergency").onclick=()=>root.remove();
}
document.addEventListener("click",e=>{
 const b=e.target.closest("[data-am-next],[data-am-back],[data-am-skip],[data-am-toggle],[data-am-tab],[data-am-revisit],[data-am-delete-health],[data-am-challenge],[data-am-enable]");if(!b)return;
 if(b.dataset.amToggle){const key=b.dataset.amToggle,x=b.dataset.amValue;A()[key]=A()[key].includes(x)?A()[key].filter(v=>v!==x):[...A()[key],x];save();wizard();}
 else if(b.hasAttribute("data-am-back")){A().wizard=Math.max(0,A().wizard-1);save();wizard()}
 else if(b.hasAttribute("data-am-next")||b.hasAttribute("data-am-skip")){if(A().wizard===stages.length-1)finishWizard();else{A().wizard++;save();wizard()}}
 else if(b.dataset.amTab){tab=b.dataset.amTab;render();window.scrollTo(0,0)}
 else if(b.hasAttribute("data-am-revisit")){A().wizard=0;state.onboarded=false;save();wizard()}
 else if(b.dataset.amDeleteHealth){if(confirm("Удалить запись?")){A().health=A().health.filter(x=>x.id!==b.dataset.amDeleteHealth);save();render()}}
 else if(b.hasAttribute("data-am-challenge"))challenge();
 else if(b.hasAttribute("data-am-enable"))enableReminders();
});
document.addEventListener("input",e=>{
 if(e.target.dataset.amField){A()[e.target.dataset.amField]=e.target.value;save()}
 if(e.target.dataset.amMentor){const key=e.target.dataset.amMentor;A().mentor[key]=key==="tone"?e.target.value:Number(e.target.value);save()}
});
document.addEventListener("change",e=>{if(e.target.dataset.amMentor){const key=e.target.dataset.amMentor;A().mentor[key]=key==="tone"?e.target.value:Number(e.target.value);save();if(state.onboarded)render();schedule()}});
document.addEventListener("submit",e=>{
 if(e.target.id==="am-wizard-med"){
  e.preventDefault();const f=Object.fromEntries(new FormData(e.target)),name=String(f.name||"").trim();if(!name)return notice("Укажи название препарата");
  if(Number(f.stock)<0||Number(f.dose)<0)return notice("Проверь количество");
  state.meds.push({id:id(),name,time:f.time||"09:00",stock:Number(f.stock),dose:Number(f.dose),pack:30,price:0,currency:"₽",lead:7});save();wizard();
 }
 if(e.target.id==="am-health-form"){
  e.preventDefault();const f=Object.fromEntries(new FormData(e.target)),record={id:id(),at:new Date().toISOString(),note:String(f.note||"").trim()};
  for(const name of ["sys","dia","pulse","temp","well"]){
   const raw=String(f[name]||"").trim();record[name]=raw===""?"":Number(raw.replace(",","."));
  }
  if(Object.values(record).every((v,i)=>i<2||v===""))return notice("Введи хотя бы одно измерение");
  if((record.sys==="")!==(record.dia===""))return notice("Укажи оба значения давления");
  const ranges={sys:[40,300],dia:[20,200],pulse:[20,250],temp:[30,45],well:[0,10]};
  if(Object.entries(ranges).some(([k,[min,max]])=>record[k]!==""&&(!Number.isFinite(record[k])||record[k]<min||record[k]>max)))return notice("Проверь введённые значения");
  A().health.push(record);save();render();notice("Измерение сохранено");
 }
});
document.addEventListener("click",e=>{if(e.target.closest("[data-toggle],[data-delete-task],[data-save-name],[data-reset]"))queueMicrotask(schedule)});
document.addEventListener("change",e=>{if(e.target.id==="remind")queueMicrotask(()=>e.target.checked?enableReminders():schedule())});
theme=function(){
 const palettes={cream:["#b08ac6","#453353","#4c3649","#354455"],lavender:["#c5a1df","#4d3b63","#54394f","#414264"],blue:["#91b6d2","#35495c","#4c3649","#354455"]};
 const [accent,soft,peach,blue]=palettes[state.settings.theme]||palettes.cream;
 const root=document.documentElement;
 root.style.setProperty("--accent",accent);root.style.setProperty("--soft",soft);root.style.setProperty("--peach",peach);root.style.setProperty("--blue",blue);
};
render();
if(state.onboarded&&state.settings.remind)schedule();
})();