let connectedDiaryDate, connectedMenuDate, connectedBack;
let worldRotation = -23, worldPointer;

function connectedJournalKey(entry) {
  if (plannerDateValid(entry.day)) return entry.day;
  const stamp = new Date(entry.date);
  return Number.isNaN(stamp.getTime()) ? '' : routineDate(stamp);
}

function connectedDateLabel(key) {
  return new Date(key+'T12:00:00').toLocaleDateString('ru',{day:'numeric',month:'long'});
}

function connectedMealPlan(key) {
  return (state.spaceData?.menu ?? []).filter(entry=>entry.date===key)
    .sort((a,b)=>spaceMeals.indexOf(a.meal)-spaceMeals.indexOf(b.meal));
}

function connectedDayLinks(key) {
  const count = plannerTasksFor(key).length;
  const meals = connectedMealPlan(key);
  const transactions = state.transactions.filter(row=>row.date===key).length;
  const due = (state.finance?.debts ?? []).filter(row=>row.due===key && financeDebtLeft(row)>0).length;
  const measurements = state.measurements.filter(row=>row.date===key).length;
  const entries = state.journal.filter(row=>connectedJournalKey(row)===key).length;
  const check = !!(supportRecord(key) || state.calendarLogs?.[key]?.mood);
  const intakes = Object.entries(state.intakes).filter(([id,value])=>id.startsWith(key+':')&&value).length;
  return `<section class="card connected-day"><h2>Разделы этого дня</h2><ul>
    ${[
      ['check','Дела',count ? 'В плане · '+count : 'Открыть план','tasks'],
      ['leaf','Меню',meals.length ? 'Блюд · '+meals.length : 'Открыть меню','menu'],
      ['heart','Дневник здоровья',measurements ? 'Замеров · '+measurements : 'Открыть дневник','health'],
      ['pill','Лекарства',intakes ? 'Приёмов · '+intakes : 'Открыть дневник лекарств','medication'],
      ['wallet','Финансы',transactions || due ? [transactions?'Операций · '+transactions:'',due?'К сроку · '+due:''].filter(Boolean).join(' · ') : 'Открыть операции','finance'],
      ['book','Дневник',entries ? 'Записей · '+entries : 'Открыть дневник','diary'],
      ['flower','Самочувствие',check ? 'Отметка сохранена' : 'Сделать отметку','support'],
    ].map(([glyph,title,label,keyName]) => `<li><button class="connected-link" data-connected="${keyName}" data-connected-date="${key}">
      ${icon(glyph)}<span><strong>${title}</strong><small>${label}</small></span><i aria-hidden="true">›</i></button></li>`).join('')}
  </ul></section>`;
}

function connectedToday() {
  const key = day();
  const meals = connectedMealPlan(key);
  const events = state.events.filter(event=>calendarEventOccurs(event,key));
  const planned = state.transactions.filter(row=>!row.paid && row.date===key);
  const hasPlans = meals.length || events.length || planned.length;
  return `<section class="card connected-today">
    <div class="space-heading"><h2>Самочувствие</h2>
      <button class="secondary" data-support-open="record">${supportRecord(key) ? 'Открыть отметку' : 'Как я сегодня?'}</button></div>
    <div class="support-actions"><button class="choice" data-support-open="steps">Пауза и маленькие шаги</button>
      <button class="choice" data-support-open="articles">Что почитать</button></div>
  </section>
  ${hasPlans ? `<section class="card connected-day"><div class="space-heading"><h2>Ещё в планах</h2>
      <button class="subtle" data-connected="calendar" data-connected-date="${key}">Весь день</button></div><ul>
    ${meals.length ? `<li><button class="connected-link" data-connected="menu" data-connected-date="${key}">${icon('leaf')}
      <span><strong>Меню</strong><small>${safe(meals.slice(0,2).map(item=>item.title).join(', '))}</small></span><i aria-hidden="true">›</i></button></li>` : ''}
    ${events.length ? `<li><button class="connected-link" data-connected="calendar" data-connected-date="${key}">${icon('calendar')}
      <span><strong>События</strong><small>${safe(events.slice(0,2).map(item=>item.title).join(', '))}</small></span><i aria-hidden="true">›</i></button></li>` : ''}
    ${planned.length ? `<li><button class="connected-link" data-connected="finance" data-connected-date="${key}">${icon('wallet')}
      <span><strong>Финансы</strong><small>Запланировано · ${planned.length}</small></span><i aria-hidden="true">›</i></button></li>` : ''}</ul></section>` : ''}`;
}

function connectedDiary() {
  const key = connectedDiaryDate;
  const entries = key ? state.journal.filter(row=>connectedJournalKey(row)===key) : state.journal;
  return `<section class="connected-diary">
    <div class="space-heading"><h1>Дневник</h1>
      ${key ? '<button class="secondary" data-diary-all>Все даты</button>' : ''}</div>
    ${key ? `<p class="note">${connectedDateLabel(key)}</p>` : ''}
    <section class="card"><label class="planner-field">Новая запись<textarea id="journal-entry" maxlength="7000"
      placeholder="О чём хочется рассказать?"></textarea></label>
      <button class="primary galaxy-wide" data-save-journal>Сохранить запись</button></section>
    ${[...entries].sort((a,b)=>connectedJournalKey(b).localeCompare(connectedJournalKey(a)) || String(b.date).localeCompare(String(a.date)))
      .map(row=>`<section class="card"><div class="space-heading">
        <small>${connectedJournalKey(row) ? connectedDateLabel(connectedJournalKey(row)) : 'Без даты'}</small>
        <button class="subtle" data-delete-journal="${safe(row.id)}" aria-label="Удалить запись">${icon('trash')}</button></div>
        <p class="connected-journal-text">${safe(row.text)}</p></section>`).join('')}
  </section>`;
}

function connectedOpen(section,key = day()) {
  if (!plannerDateValid(key)) key = day();
  modal = '';
  if (plannerDialog) plannerClose();
  if (section === 'health') return healthCalendarJump(key);
  if (section === 'medication') {
    healthDate = key;
    healthMonth = key.slice(0,7);
    healthPane = 'medication';
    healthSub = 'treatments';
    tab = 'health';
    render();
    scrollTo(0,0);
    return;
  }
  if (section === 'support') return supportOpen(key,'record');
  if (section === 'menu') {
    connectedMenuDate = key;
    return spaceNavigate({room:'kitchen',page:'menu'});
  }
  if (section === 'calendar') selectedDate = key;
  if (section === 'tasks') {
    plannerDate = key;
    plannerAgendaBlock = null;
  }
  if (section === 'finance') {
    const hasOperation = state.transactions.some(row=>row.date===key);
    financePane = !hasOperation && state.finance?.debts.some(row=>row.due===key && financeDebtLeft(row)>0) ? 'debts' : 'operations';
    financeFilter = 'all';
    financeDayFilter = key;
  }
  if (section === 'diary') connectedDiaryDate = key;
  tab = section;
  render();
  scrollTo(0,0);
}

function connectedReturn() {
  if (!connectedBack || connectedBack.target !== tab) return false;
  const from = connectedBack.from;
  connectedBack = null;
  tab = from;
  render();
  scrollTo(0,0);
  return true;
}

function connectedGoalStep(goalId,button) {
  const goal = state.goals.find(item=>item.id===goalId);
  if (!goal?.step?.trim()) return notice('Добавь к цели первый шаг.');
  const task = state.tasks.find(item=>item.goalId===goal.id && item.enabled && !routineResolved(item,item.plan?.date || day()));
  plannerShow('editor',{origin:button,date:day(),task:task ?? {
    title:goal.step.trim().slice(0,100),note:'Цель · '+goal.title,goalId:goal.id,frequency:'once',suggestedMinutes:10,
    category:'Отдых и творчество',
  }});
}

function connectedWorld() {
  const lowMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const flat = state.settings.worldFlat ?? lowMotion;
  return `<div class="space-world connected-world">
    <div class="space-heading"><h1>Мой мир</h1>
      <button class="secondary" data-world-flat aria-pressed="${flat}">${flat?'Включить 3D':'Плоский вид'}</button></div>
    ${flat ? '' : `<div class="world-stage">
      <div class="world-scene" style="--world-angle:${worldRotation}deg" data-world-scene aria-hidden="true">
        <div class="world-floor"></div><div class="world-back-wall"></div><div class="world-side-wall"></div>
        <div class="world-divider"></div>
        <div class="world-fridge"><i></i></div><div class="world-counter"><i></i></div>
        <div class="world-oven"><i></i></div><div class="world-tub"><i></i></div>
        <div class="world-washer"><i></i></div><div class="world-cabinet"><i></i></div>
      </div>
    </div><div class="world-rotation" role="group" aria-label="Повернуть 3D-комнаты">
      <button class="subtle" data-world-turn="-25" aria-label="Повернуть влево">↶</button>
      <button class="subtle" data-world-turn="25" aria-label="Повернуть вправо">↷</button>
    </div>`}
    <div class="grid space-room-tiles">
      ${Object.entries(spaceRooms).map(([key,title])=>`<button class="tile" data-space-room="${key}">
        ${key==='kitchen'?icon('home'):icon('leaf')}<strong>${title}</strong></button>`).join('')}
    </div>
  </div>`;
}

function connectedRotate(delta) {
  worldRotation = Math.max(-65,Math.min(45,worldRotation+delta));
  $('[data-world-scene]')?.style.setProperty('--world-angle',worldRotation+'deg');
}

function installConnections() {
  document.addEventListener('click',event=>{
    const button = event.target.closest('button');
    if (!button) return;
    const d = button.dataset;
    if (d.tab) connectedBack = null;
    if (d.connected) {
      const target = {menu:'world',medication:'health'}[d.connected] || d.connected;
      connectedBack = target === tab ? null : {from:tab,target};
      connectedOpen(d.connected,d.connectedDate);
    }
    else if (d.goalStep) connectedGoalStep(d.goalStep,button);
    else if (d.diaryAll !== undefined) {
      connectedDiaryDate = '';
      render();
    } else if (d.worldTurn) connectedRotate(Number(d.worldTurn));
    else if (d.worldFlat !== undefined) {
      state.settings.worldFlat = button.getAttribute('aria-pressed') !== 'true';
      save();
      render();
      $('[data-world-flat]')?.focus({preventScroll:true});
    } else if (d.tab === 'diary') connectedDiaryDate = '';
    else if (d.tab === 'finance') financeDayFilter = '';
  },true);
  document.addEventListener('pointerdown',event=>{
    if (!event.target.closest('.world-stage')) return;
    worldPointer = {id:event.pointerId,x:event.clientX};
    event.target.closest('.world-stage').setPointerCapture?.(event.pointerId);
  });
  document.addEventListener('pointermove',event=>{
    if (worldPointer?.id !== event.pointerId) return;
    connectedRotate((event.clientX-worldPointer.x)*0.45);
    worldPointer.x = event.clientX;
  });
  for (const type of ['pointerup','pointercancel','lostpointercapture']) {
    document.addEventListener(type,event=>{
      if (worldPointer?.id === event.pointerId) worldPointer = null;
    });
  }
}
