const plannerWeek = [
  [1,'Пн','Понедельник'],[2,'Вт','Вторник'],[3,'Ср','Среда'],[4,'Чт','Четверг'],
  [5,'Пт','Пятница'],[6,'Сб','Суббота'],[0,'Вс','Воскресенье'],
];
const plannerCategories = Object.keys(plannerCatalog);
const plannerTemplates = plannerCategories.flatMap(category =>
  plannerCatalog[category].split('|').map(title => ({ title, category })));
const plannerActivityItems = plannerActivities.map(([title,category,minutes,kits,materials,steps],index) =>
  ({ id: index + 1, title, category, minutes, kits, materials, steps: steps.split('|') }));
const plannerFormatDate = new Intl.DateTimeFormat('ru',{ weekday:'long',day:'numeric',month:'long' });
let plannerDate, plannerMode = 'blocks', plannerDialog;

function plannerUnlocked() {
  return state.redesignOnboarded && state.plannerReady === true;
}

function plannerDateValid(date) {
  return typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date) &&
    !Number.isNaN(new Date(date+'T12:00:00').getTime()) && routineDate(new Date(date+'T12:00:00')) === date;
}

function plannerSavedDays(task) {
  if (Array.isArray(task.plan?.days)) return task.plan.days;
  if (Array.isArray(task.guide?.days)) return task.guide.days;
  return [];
}

function plannerOccurs(task,date) {
  const plan = task.plan;
  const key = routineDate(date);
  if (!plan || key < plan.date) return false;
  return plan.repeat === 'once' ? plan.date === key : plannerSavedDays(task).includes(date.getDay());
}

function plannerTiming(task) {
  return (task.plan || task.guide?.enabled) && routineTime(task.guide?.time) ? task.guide.time : '';
}

function plannerInitialTime(task, block) {
  const starts = routineStarts();
  if (task?.title === 'Позавтракать' && starts.morning <= '08:00') return '08:00';
  if (task?.title === 'Пообедать' && starts.day <= '13:00') return '13:00';
  if (task?.title === 'Поужинать' && starts.evening <= '19:00') return '19:00';
  return starts[block];
}

function plannerTaskRange(task) {
  const start = plannerTiming(task);
  if (!start) return 'Без времени';
  if (!task.plan?.minutes) return start;
  const [hours,minutes] = start.split(':').map(Number);
  const end = hours * 60 + minutes + task.plan.minutes;
  const endTime = String(Math.floor(end/60)%24).padStart(2,'0')+':'+String(end%60).padStart(2,'0');
  return start+'–'+endTime+(end >= 1440 ? ' (+1 день)' : '');
}

function plannerTasksFor(key) {
  const date = new Date(key+'T12:00:00');
  return state.tasks.filter(task => routineTaskOnDay(task,date) || (key <= day() && routineResolved(task,key))).sort((a,b) =>
    (plannerTiming(a) || '99:99').localeCompare(plannerTiming(b) || '99:99'));
}

function plannerWeekStrip(key) {
  const monday = new Date(key+'T12:00:00');
  monday.setDate(monday.getDate() - (monday.getDay()+6)%7);
  return `<div class="planner-week" role="group" aria-label="Дни недели">
    ${plannerWeek.map(([,short],index) => {
      const date = new Date(monday);
      date.setDate(monday.getDate()+index);
      const value = routineDate(date);
      return `<button class="choice ${value === key ? 'picked' : ''}" data-planner-date="${value}"
        aria-label="${safe(plannerFormatDate.format(date))}" aria-pressed="${value === key}">
        <small>${short}</small><strong>${date.getDate()}</strong>
      </button>`;
    }).join('')}
  </div>`;
}

function plannerActivityDetails(task, showSteps = true) {
  const activity = task.activity ?? plannerActivityItems.find(item => item.id === task.activityId);
  if (!activity) return '';
  return `<details class="planner-materials" ${showSteps ? '' : 'open'}><summary>Что понадобится</summary>
    <p>${safe(activity.materials)}</p>
    ${showSteps ? '<ol>'+activity.steps.map(step => '<li>'+safe(step)+'</li>').join('')+'</ol>' : ''}
  </details>`;
}

function plannerTaskRow(task,key) {
  const completed = !!state.completed[routineTaskKey(task,key)];
  const skipped = routineRefused(task,key) || routineSkipped(routineTaskBlock(task),key);
  const duration = plannerTimerMinutes(task);
  const time = plannerTiming(task);
  return `<li><button class="planner-task-row" data-planner-detail="${safe(task.id)}" data-task-date="${key}">
    <span class="planner-row-time">${time || '·'}</span>
    <span class="planner-row-copy"><strong>${safe(task.title)}</strong>
      <small>${completed ? 'Готово' : skipped ? 'Пропущено' : duration+' мин'}</small></span>
    <span class="planner-row-icon" aria-hidden="true">${completed ? '✓' : skipped ? '–' : '›'}</span>
  </button></li>`;
}

function plannerTaskDetails(task,key) {
  const isToday = key === day();
  const completed = !!state.completed[routineTaskKey(task,key)];
  const skipped = routineRefused(task,key);
  const block = routineTaskBlock(task);
  const blockSkipped = routineSkipped(block,key);
  const available = isToday && task.enabled && !completed && !skipped && !blockSkipped;
  const guideRequired = ['qr','math'].includes(task.guide?.mode);
  return plannerTitle(safe(task.title))+`
    <p class="note">${safe(plannerTaskRange(task))} · ${plannerTimerMinutes(task)} мин</p>
    ${available ? `<div class="planner-timer" role="group" aria-label="Таймер дела">
      <div class="planner-timer-clock" data-planner-clock>${plannerTimerLabel(task)}</div>
      <button class="secondary" data-planner-timer>${plannerTimerAction(task)}</button>
    </div>
    ${guideRequired ? '' : '<button class="primary galaxy-wide" data-planner-complete>Отметить готовым</button>'}` : ''}
    <div class="planner-task-actions">
      ${available ? `<button class="${guideRequired ? 'primary' : 'subtle'}" data-toggle="${safe(task.id)}">Пошагово</button>
        <button class="subtle" data-planner-skip>Пропустить сегодня</button>` : ''}
      ${isToday && completed ? `<button class="subtle" data-toggle="${safe(task.id)}">Снять отметку</button>` : ''}
      ${isToday && skipped ? `<button class="secondary" data-routine-undo="${safe(task.id)}">Вернуть в план</button>` : ''}
      ${isToday && blockSkipped && !completed && !skipped ? `<button class="secondary" data-routine-restore="${block}">Вернуть блок в план</button>` : ''}
      ${task.activityId && key >= day() && !completed && !skipped ? `<button class="subtle" data-planner-reroll="${safe(task.id)}">Заменить занятие</button>` : ''}
      <button class="subtle" data-planner-edit="${safe(task.id)}">Настройки дела</button>
    </div>${plannerActivityDetails(task)}`;
}

function plannerTimerMinutes(task) {
  return task.plan?.minutes || Math.ceil((task.guide?.seconds || 0)/60) || 5;
}

function plannerTimerState(task) {
  const timer = state.guided?.[routineTaskKey(task)]?.planTimer;
  if (!timer) return { remaining: plannerTimerMinutes(task)*60000, running: false };
  const remaining = timer.endsAt ? Math.max(0,timer.endsAt-Date.now()) : timer.remaining;
  return { remaining, running: !!timer.endsAt && remaining > 0 };
}

function plannerTimerLabel(task) {
  const seconds = Math.ceil(plannerTimerState(task).remaining/1000);
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
}

function plannerTimerAction(task) {
  const timer = plannerTimerState(task);
  return timer.running ? 'Пауза' : !timer.remaining ? 'Запустить заново'
    : timer.remaining < plannerTimerMinutes(task)*60000 ? 'Продолжить' : 'Запустить таймер';
}

function plannerRefreshTimer() {
  const clock = $('[data-planner-clock]');
  if (!clock || plannerDialog?.kind !== 'detail') return;
  const { task,key } = plannerDialog;
  if (key !== day()) return plannerClose();
  const label = plannerTimerLabel(task);
  const action = $('[data-planner-timer]');
  if (clock.textContent !== label) clock.textContent = label;
  const caption = plannerTimerAction(task);
  if (action.textContent !== caption) action.textContent = caption;
}

function plannerUpdateToday(action) {
  const { task,key } = plannerDialog;
  if (key !== day() || !routineTaskOnDay(task,new Date()) || routineIsClosed(task,new Date())) return;
  const taskKey = routineTaskKey(task);
  const session = state.guided?.[taskKey];
  const previousTimer = session?.planTimer;
  if (action === 'timer') {
    const { remaining,running } = plannerTimerState(task);
    const currentSession = guideSession(task);
    currentSession.planTimer = running
      ? { remaining }
      : { endsAt: Date.now()+(remaining || plannerTimerMinutes(task)*60000) };
    if (!save()) {
      if (previousTimer) currentSession.planTimer = previousTimer;
      else delete currentSession.planTimer;
    }
    plannerRefreshTimer();
    return;
  }
  if (action === 'complete') {
    if (['qr','math'].includes(task.guide?.mode)) return;
    state.completed[taskKey] = true;
  } else {
    state.routineRefusals ??= {};
    state.routineRefusals[taskKey] = { title: task.title };
  }
  if (session) delete session.planTimer;
  if (!save()) {
    if (action === 'complete') delete state.completed[taskKey];
    else delete state.routineRefusals[taskKey];
    if (previousTimer) session.planTimer = previousTimer;
    return;
  }
  plannerClose();
  render();
  schedule();
}

function plannerAgenda() {
  const key = plannerDate || day();
  const date = new Date(key+'T12:00:00');
  const tasks = plannerTasksFor(key);
  const snapshot = routineSnapshot();
  const currentBlock = snapshot.blocks[snapshot.current].id;
  const grouped = routineBlocks.map(block => [block,tasks.filter(task => routineTaskBlock(task) === block.id)])
    .filter(([,items]) => items.length);
  const openBlock = grouped.some(([block]) => block.id === currentBlock) ? currentBlock : grouped[0]?.[0].id;
  const list = items => `<ul class="planner-task-list">${items.map(task => plannerTaskRow(task,key)).join('')}</ul>`;
  const sections = plannerMode === 'time' ? list(tasks) : grouped.map(([block,items]) =>
    `<details class="planner-day-group" ${block.id === openBlock ? 'open' : ''}>
      <summary>${block.label}<small>${items.length}</small></summary>${list(items)}</details>`).join('');
  return `<section class="card planner-agenda">
    <div class="planner-heading"><div><p class="note planner-date-label">${safe(plannerFormatDate.format(date))}</p>
      <h2>План на день</h2></div>
      <button class="primary planner-add" data-planner-add aria-label="Добавить дело">${icon('plus')}</button>
    </div>
    <details class="planner-day-options" ${key !== day() ? 'open' : ''}>
      <summary>Дата и вид плана</summary>
      ${plannerWeekStrip(key)}
      <div class="planner-date-controls"><button class="secondary" data-planner-date="${day()}">Сегодня</button>
        <label class="planner-date-picker">Дата<input type="date" data-planner-jump value="${key}"></label></div>
      <div class="planner-switch" role="group" aria-label="Вид плана">
        <button class="choice ${plannerMode === 'blocks' ? 'picked' : ''}" data-planner-mode="blocks" aria-pressed="${plannerMode === 'blocks'}">По блокам</button>
        <button class="choice ${plannerMode === 'time' ? 'picked' : ''}" data-planner-mode="time" aria-pressed="${plannerMode === 'time'}">По времени</button>
      </div>
    </details>
    ${tasks.length ? sections : '<p class="note">На этот день пока ничего не запланировано.</p>'}
  </section>`;
}

const plannerStarterTasks = [
  ['Выпить воды','morning',2],['Почистить зубы','morning',2],['Позавтракать','morning',15],
  ['Прогуляться','day',10],['Убрать 5 минут','day',5],['Послушать музыку','evening',5],
];

function plannerSetupPage() {
  const planned = state.tasks.filter(task => task.plan);
  const version = window.amoriBuild ? `<small class="note">Версия ${safe(window.amoriBuild)}</small>` : '';
  const ideas = plannerStarterTasks.filter(([title]) => !planned.some(task => task.title === title));
  return `<div class="app planner-setup"><div class="brand">AMORI</div>
    <section class="card planner-setup-hero">
      <h1>День в твоём ритме</h1>
      <p>Выбери дела, которые хочешь добавить. Для каждого можно задать время, дни, таймер и напоминание.</p>
    </section>
    <section class="card planner-setup-choices">
      ${ideas.length ? `<h2>С чего начать</h2><div class="planner-suggestions">${ideas.map(([title,block,minutes]) =>
        `<button class="choice" data-planner-starter="${plannerStarterTasks.findIndex(item => item[0] === title)}">
          <strong>${safe(title)}</strong><small>${routineBlocks.find(item => item.id === block).label} · ${minutes} мин</small>
        </button>`).join('')}</div>` : ''}
      <div class="planner-setup-actions">
        <button class="secondary" data-planner-library>Все идеи</button>
        <button class="secondary" data-planner-create>Своё дело</button>
      </div>
    </section>
    ${planned.length ? `<section class="card"><h2>Твой план</h2><ul class="planner-task-list">${planned.map(task =>
      `<li><button class="planner-task-row" data-planner-edit="${safe(task.id)}">
        <span class="planner-row-time">${safe(plannerTiming(task)) || '·'}</span>
        <span class="planner-row-copy"><strong>${safe(task.title)}</strong><small>${safe(plannerRepeatLabel(task))} ·
          ${plannerTimerMinutes(task)} мин${task.guide?.enabled ? ' · с напоминанием' : ''}${task.enabled ? '' : ' · выключено'}</small></span>
        <span class="planner-row-icon" aria-hidden="true">›</span>
      </button></li>`).join('')}</ul></section>` : ''}
    <form id="planner-entry-form">
      <button class="${planned.some(task => task.enabled) ? 'primary' : 'secondary'} galaxy-wide" type="submit">
        ${planned.some(task => task.enabled) ? 'Открыть AMORI' : 'Начать с пустого плана'}
      </button>
    </form>
    <div class="planner-task-actions"><button class="subtle" type="button" data-routine-settings data-blocks-only>Настроить начало блоков</button>${version}</div>
  </div>`;
}

function plannerBindEntry() {
  $('#planner-entry-form').addEventListener('submit', event => {
    event.preventDefault();
    const previousReady = state.plannerReady;
    state.plannerReady = true;
    if (!save()) {
      state.plannerReady = previousReady;
      return;
    }
    plannerClose();
    tab = 'today';
    render();
    scrollTo(0,0);
    schedule({requestPermission:state.tasks.some(task => task.enabled && task.plan && task.guide?.enabled)});
  });
}

function plannerInline(markup) {
  const setup = $('.planner-setup');
  let panel = $('#task-planner-dialog');
  if (panel?.tagName !== 'SECTION') {
    panel?.remove();
    panel = document.createElement('section');
    panel.id = 'task-planner-dialog';
    panel.className = 'card planner-inline';
    panel.setAttribute('aria-labelledby','planner-dialog-title');
    if (setup) setup.querySelector('.planner-setup-hero').after(panel);
    else ($('#app main') || $('#app')).prepend(panel);
  }
  panel.innerHTML = markup;
  panel.scrollIntoView({block:'start'});
  panel.querySelector('h2')?.focus({preventScroll:true});
}

function plannerShow(kind,options = {}) {
  plannerDialog = { kind, ...options };
  const markup = `<button class="subtle planner-dialog-close" data-planner-close aria-label="Закрыть">✕</button>${plannerDialogBody()}`;
  if ($('.planner-setup') || typeof window.HTMLDialogElement?.prototype.showModal !== 'function') {
    plannerInline(markup);
    return;
  }
  let dialog = $('#task-planner-dialog');
  if (dialog && !dialog.open) { dialog.remove(); dialog = null; }
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'task-planner-dialog';
    dialog.className = 'modal planner-dialog';
    dialog.setAttribute('aria-labelledby','planner-dialog-title');
    dialog.addEventListener('close',() => {
      if ($('#task-planner-dialog') !== dialog || dialog.open) return;
      if (plannerDialog?.origin?.isConnected) plannerDialog.origin.focus();
      plannerDialog = null;
      dialog.remove();
    });
    document.body.append(dialog);
  }
  dialog.innerHTML = markup;
  try {
    if (!dialog.open) dialog.showModal();
  } catch {
    plannerInline(markup);
    return;
  }
  dialog.querySelector('h2')?.focus({preventScroll:true});
  dialog.scrollTop = 0;
}

function plannerTitle(title) {
  return `<h2 id="planner-dialog-title" tabindex="-1">${title}</h2>`;
}

function plannerDialogBody() {
  switch (plannerDialog.kind) {
    case 'add': return plannerTitle('Добавить дело')+`<div class="planner-menu">
      <button class="choice" data-planner-create>Создать своё</button>
      <button class="choice" data-planner-library>Выбрать из библиотеки</button>
      <button class="choice" data-planner-random>Случайное занятие</button>
      <button class="choice" data-planner-manage>Мои дела и расписание</button>
      <button class="choice" data-planner-block-settings>Начало блоков</button>
    </div>`;
    case 'manage': return plannerTitle('Мои дела и расписание')+`<div class="planner-manage">
      <button class="secondary" data-planner-create>Создать своё</button>
      ${state.tasks.length ? state.tasks.map(task => `<button class="choice" data-planner-edit="${safe(task.id)}"><span>${safe(task.title)}</span>
        <small>${task.enabled ? safe(plannerRepeatLabel(task)) : 'Отключено'}</small></button>`).join('') : '<p class="note">Список пока пуст.</p>'}
    </div>`;
    case 'library': return plannerTitle('Библиотека дел')+`
      <label class="planner-field">Поиск<input type="search" data-planner-search placeholder="Например, стирка или учёба"></label>
      <div id="planner-library-results">${plannerLibrary()}</div>`;
    case 'editor': return plannerEditor(plannerDialog.task);
    case 'detail': return plannerTaskDetails(plannerDialog.task,plannerDialog.key);
    case 'random': return plannerRandomForm();
  }
}

function plannerRepeatLabel(task) {
  if (!task.plan) return 'Настроить';
  if (task.plan.repeat === 'once') return task.plan.date || 'Уточнить дату';
  const days = plannerSavedDays(task);
  return plannerWeek.filter(([dayIndex]) => days.includes(dayIndex)).map(([,label]) => label).join(', ') || 'Уточнить дни';
}

function plannerLibrary(query = '') {
  query = query.trim().toLocaleLowerCase('ru').replace(/ё/g,'е');
  const matches = text => text.toLocaleLowerCase('ru').replace(/ё/g,'е').includes(query);
  const groups = plannerCategories.map(category => [category,plannerTemplates.map((entry,index) => ({...entry,index}))
    .filter(entry => entry.category === category && (matches(category) || matches(entry.title)))]);
  return groups.filter(([,items]) => items.length).map(([category,items]) =>
    `<details class="planner-library-group" ${query ? 'open' : ''}><summary>${safe(category)} <small>${items.length}</small></summary>
      <div class="planner-menu">${items.map(item => `<button class="choice" data-planner-template="${item.index}">${safe(item.title)}</button>`).join('')}</div>
    </details>`).join('') || '<p class="note">Ничего не найдено. Можно создать своё дело.</p>';
}

function plannerTemplateTask(template) {
  const existing = state.tasks.find(task => task.title.toLocaleLowerCase('ru') === template.title.toLocaleLowerCase('ru'));
  return existing ? { ...template, ...existing } : template;
}

function plannerEditor(task) {
  const setup = !plannerUnlocked();
  const category = task.category || 'Дом';
  const categoriesForEditor = [...new Set([category,...plannerCategories])];
  const block = routineTaskBlock(task);
  const date = task.plan?.date ?? (setup ? day() : plannerDate ?? day());
  const savedDays = plannerSavedDays(task);
  const selected = Array.isArray(task.plan?.days) || savedDays.length
    ? savedDays : ['weekly','monthly'].includes(task.frequency) || category === 'Стирка' ? [6] : [0,1,2,3,4,5,6];
  const repeat = task.plan?.repeat ?? (task.frequency === 'once' ? 'once' : 'weekly');
  return plannerTitle(task.plan ? 'Изменить дело' : 'Новое дело')+`<form id="planner-task-form">
    <label class="planner-field">Название<input name="title" value="${safe(task.title || '')}" required maxlength="100"></label>
    <div class="planner-fields"><label class="planner-field">Начало<input required type="time" name="time" value="${safe(plannerTiming(task) || plannerInitialTime(task,block))}"></label>
      <label class="planner-field">Таймер (мин)<input required type="number" name="minutes" min="1" max="720" value="${safe(task.plan?.minutes ?? task.suggestedMinutes ?? 15)}"></label></div>
    <div class="planner-fields"><label class="planner-field">Повтор<select name="repeat" data-planner-repeat>
      <option value="weekly" ${repeat === 'weekly' ? 'selected' : ''}>По дням недели</option>
      <option value="once" ${repeat === 'once' ? 'selected' : ''}>Один раз</option></select></label>
      <label class="planner-field">Дата начала<input required type="date" name="date" value="${safe(date)}"></label></div>
    <fieldset id="planner-weekdays" class="planner-weekday-field" ${repeat === 'once' ? 'hidden disabled' : ''}><legend>Дни недели</legend>
      <div class="planner-weekdays">${plannerWeek.map(([value,short,full]) =>
        `<label class="choice"><input type="checkbox" name="weekday" value="${value}" aria-label="${full}" ${selected.includes(value) ? 'checked' : ''}><span>${short}</span></label>`).join('')}</div>
      <div class="planner-task-actions">
        <button type="button" class="subtle" data-planner-days="1,2,3,4,5">Будни</button>
        <button type="button" class="subtle" data-planner-days="6,0">Выходные</button>
        <button type="button" class="subtle" data-planner-days="1,2,3,4,5,6,0">Все дни</button></div>
    </fieldset>
    <label class="checkrow planner-option"><input name="remind" type="checkbox" ${task.guide?.enabled ? 'checked' : ''}> Напомнить в это время</label>
    <details class="planner-editor-options"><summary>Категория, блок и другие настройки</summary>
    <div class="planner-fields"><label class="planner-field">Категория<select name="category">${categoriesForEditor.map(value =>
      `<option value="${safe(value)}" ${value === category ? 'selected' : ''}>${safe(value)}</option>`).join('')}</select></label>
      <label class="planner-field">Блок<select name="block">${routineBlocks.map(value =>
      `<option value="${value.id}" ${value.id === block ? 'selected' : ''}>${value.label}</option>`).join('')}</select></label></div>
    <label class="checkrow planner-option"><input name="enabled" type="checkbox" ${(setup && !task.plan) || task.enabled !== false ? 'checked' : ''}> Дело включено</label>
    <label class="checkrow planner-option"><input name="essential" type="checkbox" ${task.essential ? 'checked' : ''}> Важное дело</label>
    </details>
    <p class="planner-error" role="alert"></p>
    <button class="primary galaxy-wide" type="submit">${setup && !task.plan ? 'Добавить в мой план' : 'Сохранить дело'}</button>
    ${task.id ? '<button class="subtle danger" type="button" data-planner-delete>Удалить дело</button>' : ''}
  </form>`;
}

function plannerRandomForm() {
  const task = plannerDialog.task;
  const categoriesForRandom = [...new Set(plannerActivityItems.map(item => item.category))];
  return plannerTitle('Случайное занятие')+`<form id="planner-random-form">
    <div class="planner-fields"><label class="planner-field">Дата<input type="date" name="date" min="${day()}" value="${safe(task?.plan.date || (plannerDate >= day() ? plannerDate : day()))}" required ${task ? 'readonly' : ''}></label>
      <label class="planner-field">Категория<select name="category"><option value="">Любая</option>${categoriesForRandom.map(value => '<option>'+value+'</option>').join('')}</select></label></div>
    <details class="planner-library-group"><summary>Что есть под рукой</summary>
      <p class="note">Если оставить список пустым, можно получить любую идею.</p>
      <div class="planner-kits">${Object.entries(plannerActivityKits).map(([value,label]) =>
        `<label class="checkrow"><input type="checkbox" name="kit" value="${value}"> ${safe(label)}</label>`).join('')}</div>
      <label class="checkrow"><input type="checkbox" name="noKit"> Только без материалов</label>
    </details>
    <button class="primary galaxy-wide" type="submit">Подобрать занятие</button>
    <div id="planner-random-result" aria-live="polite"></div>
  </form>`;
}

function plannerRoll(form) {
  const data = new FormData(form);
  const category = data.get('category');
  const kits = data.getAll('kit');
  const result = $('#planner-random-result');
  const date = data.get('date');
  if (!plannerDateValid(date) || date < day()) return notice('Выбери сегодняшнюю или будущую дату.');
  const time = data.get('time');
  const remind = time === null ? plannerDialog.task?.guide?.enabled : data.has('remind');
  const last = plannerDialog.activity?.id ?? plannerDialog.task?.activityId;
  const candidates = plannerActivityItems.filter(activity =>
    (!category || category === activity.category) &&
    (data.has('noKit') ? activity.kits.length === 0 : !kits.length || activity.kits.every(kit => kits.includes(kit))));
  const alternatives = candidates.filter(activity => activity.id !== last);
  if (last && candidates.length === 1 && !alternatives.length) {
    result.querySelector('.note')?.remove();
    result.insertAdjacentHTML('beforeend','<p class="note">Другой идеи с такими условиями пока нет. Можно выбрать другую категорию или материалы.</p>');
    return;
  }
  const item = alternatives[Math.floor(Math.random()*alternatives.length)];
  plannerDialog.activity = item;
  if (!item) {
    result.innerHTML = '<p class="note">С этими условиями вариантов нет. Измени категорию или материалы.</p>';
    return;
  }
  result.innerHTML = `<section class="card planner-activity">
    <small>${safe(item.category)} · ${item.minutes} мин</small><h3>${safe(item.title)}</h3>
    <p><strong>Что понадобится</strong><br>${safe(item.materials)}</p>
    <ol>${item.steps.map(step => '<li>'+safe(step)+'</li>').join('')}</ol>
    <label class="planner-field">Начало<input type="time" name="time" required value="${safe(time || plannerDialog.task?.guide?.time || routineStarts().day)}"></label>
    <label class="checkrow planner-option"><input name="remind" type="checkbox" ${remind ? 'checked' : ''}> Напомнить в это время</label>
    <div class="planner-task-actions"><button class="secondary" type="button" data-planner-roll>Другой вариант</button>
      <button class="primary" type="button" data-planner-accept>${plannerDialog.task ? 'Заменить в плане' : 'Добавить на этот день'}</button></div>
  </section>`;
}

function plannerSaveTask(form) {
  const data = new FormData(form);
  const repeat = data.get('repeat');
  const days = data.getAll('weekday').map(Number);
  const error = form.querySelector('.planner-error');
  const date = data.get('date'), time = data.get('time'), title = String(data.get('title')).trim();
  if (!title || !plannerDateValid(date) || !routineTime(time) || (repeat === 'weekly' && !days.length)) {
    error.textContent = 'Укажи название, дату, время и хотя бы один день для повтора.';
    return;
  }
  const { suggestedMinutes, ...original } = plannerDialog.task;
  const task = {
    ...original, id:original.id || id(), title, category:data.get('category'), routineBlock:data.get('block'),
    frequency:repeat, enabled:data.has('enabled'), essential:data.has('essential'),
    plan:{ date, repeat, days, minutes:Number(data.get('minutes')) },
    guide:{ ...guideConfig({...original,title}), time, days, enabled:data.has('remind'), count:original.guide?.count ?? 0 },
  };
  plannerCommitTask(task);
}

function plannerCommitTask(task) {
  const index = state.tasks.findIndex(item => item.id === task.id);
  const previous = state.tasks;
  state.tasks = index < 0 ? [...previous,task] : previous.map((item,i) => i === index ? task : item);
  if (!save()) {
    state.tasks = previous;
    return;
  }
  plannerClose();
  render();
  if (plannerUnlocked()) schedule({requestPermission:task.enabled && task.guide.enabled});
}

function plannerAcceptActivity() {
  const form = $('#planner-random-form');
  const item = plannerDialog.activity;
  if (!item || !form.reportValidity()) return;
  const data = new FormData(form);
  const date = data.get('date'), time = data.get('time');
  if (!plannerDateValid(date) || date < day() || !routineTime(time)) return;
  const old = plannerDialog.task;
  if (old && routineResolved(old,date)) return notice('Это занятие уже отмечено.');
  const starts = routineStarts();
  const block = routineBlocks.reduce((current,next) => time >= starts[next.id] ? next.id : current,'morning');
  const task = {
    id:old?.id || id(), activityId:item.id, activity:{materials:item.materials,steps:item.steps}, title:item.title, category:'Отдых и творчество', frequency:'once', enabled:true,
    routineBlock:block, plan:{date,repeat:'once',days:[],minutes:item.minutes},
    guide:{...guideConfig({title:item.title}),time,steps:item.steps,mode:'steps',count:0,enabled:data.has('remind')},
  };
  if (old && state.guided) delete state.guided[routineTaskKey(old,date)];
  plannerDate = date;
  plannerCommitTask(task);
  notice('Занятие в плане');
}

function plannerClose() {
  const dialog = $('#task-planner-dialog');
  const origin = plannerDialog?.origin;
  plannerDialog = null;
  if (dialog?.open) dialog.close();
  dialog?.remove();
  if (origin?.isConnected) origin.focus();
}

function plannerControl(event) {
  const button = event.target.closest('button');
  if (!button) return;
  const data = button.dataset;
  if (data.plannerAdd !== undefined) plannerShow('add',{origin:button});
  else if (data.plannerManage !== undefined) plannerShow('manage',{origin:plannerDialog?.origin || button});
  else if (data.plannerLibrary !== undefined) plannerShow('library',{origin:plannerDialog?.origin || button});
  else if (data.plannerStarter !== undefined) {
    const [title,routineBlock,suggestedMinutes] = plannerStarterTasks[Number(data.plannerStarter)];
    const template = plannerTemplates.find(item => item.title === title);
    const task = plannerTemplateTask({...template,title,routineBlock,suggestedMinutes});
    plannerShow('editor',{task,origin:button});
  } else if (data.plannerDetail) {
    const task = state.tasks.find(item => item.id === data.plannerDetail);
    if (task) plannerShow('detail',{task,key:data.taskDate,origin:button});
  } else if (data.plannerTimer !== undefined) plannerUpdateToday('timer');
  else if (data.plannerComplete !== undefined) plannerUpdateToday('complete');
  else if (data.plannerSkip !== undefined) plannerUpdateToday('skip');
  else if (data.routineUndo || data.routineRestore) {
    if (plannerDialog?.kind === 'detail') plannerClose();
  } else if (data.plannerToday !== undefined) {
    plannerDate = day();
    plannerMode = 'blocks';
  } else if (data.plannerCreate !== undefined || data.modal === 'task') {
    event.stopImmediatePropagation();
    plannerShow('editor',{task:{},origin:plannerDialog?.origin || button});
  } else if (data.plannerEdit || data.editTask) {
    const task = state.tasks.find(item => item.id === (data.plannerEdit || data.editTask));
    if (task) {
      event.stopImmediatePropagation();
      plannerShow('editor',{task,origin:plannerDialog?.origin || button});
    }
  } else if (data.plannerTemplate !== undefined) {
    const template = plannerTemplates[Number(data.plannerTemplate)];
    if (!template) return;
    const [,,suggestedMinutes] = plannerStarterTasks.find(([title]) => title === template.title) || [];
    plannerShow('editor',{task:plannerTemplateTask({...template,suggestedMinutes}),origin:plannerDialog?.origin || button});
  } else if (data.plannerClose !== undefined) plannerClose();
  else if (data.plannerDelete !== undefined) {
    const task = plannerDialog?.task;
    if (task?.id && confirm('Удалить дело из плана? Отметки в статистике сохранятся.')) {
      state.tasks = state.tasks.filter(item => item.id !== task.id);
      plannerClose(); save(); render(); schedule();
    }
  } else if (data.plannerDays !== undefined) {
    const days = data.plannerDays.split(',');
    for (const input of $('#planner-weekdays').querySelectorAll('input')) input.checked = days.includes(input.value);
  } else if (data.plannerMode) {
    plannerMode = data.plannerMode;
    render();
    $('.planner-day-options').open = true;
  }
  else if (data.plannerDate) { plannerDate = data.plannerDate; render(); }
  else if (data.plannerBlockSettings !== undefined) { plannerClose(); routineShowDialog({kind:'settings',blocksOnly:true}); }
  else if (data.plannerRandom !== undefined) plannerShow('random',{origin:plannerDialog?.origin || button});
  else if (data.plannerReroll) {
    const task = state.tasks.find(item => item.id === data.plannerReroll);
    if (task?.activityId && task.plan.date >= day() && !routineResolved(task,task.plan.date)) {
      plannerShow('random',{task,origin:plannerDialog?.origin || button});
    }
  } else if (data.plannerRoll !== undefined) {
    const form = $('#planner-random-form');
    plannerRoll(form);
  } else if (data.plannerAccept !== undefined) plannerAcceptActivity();

}

function installPlanner() {
  setInterval(plannerRefreshTimer,500);
  document.addEventListener('click',plannerControl,true);
  document.addEventListener('submit',event => {
    if (event.target.id === 'planner-task-form') {
      event.preventDefault();
      plannerSaveTask(event.target);
    } else if (event.target.id === 'planner-random-form') {
      event.preventDefault();
      plannerRoll(event.target);
    }
  });
  document.addEventListener('input',event => {
    if (event.target.matches('[data-planner-search]')) {
      $('#planner-library-results').innerHTML = plannerLibrary(event.target.value);
    }
  });
  document.addEventListener('change',event => {
    const input = event.target;
    if (input.matches('[data-planner-jump]') && plannerDateValid(input.value)) {
      plannerDate = input.value; render();
    } else if (input.name === 'time' && input.form?.id === 'planner-task-form' && routineTime(input.value)) {
      const starts = routineStarts();
      input.form.elements.block.value = routineBlocks.reduce((block,next) =>
        input.value >= starts[next.id] ? next.id : block,'morning');
    } else if (input.matches('[data-planner-repeat]')) {
      const fieldset = $('#planner-weekdays');
      fieldset.hidden = fieldset.disabled = input.value === 'once';
    } else if (input.closest('#planner-random-form') && ['category','kit','noKit'].includes(input.name)) {
      plannerDialog.activity = null;
      $('#planner-random-result').replaceChildren();
    }
  });
}
