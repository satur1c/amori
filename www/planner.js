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

function plannerTaskRow(task,key,{ setup = false } = {}) {
  const taskId = safe(task.id);
  const completed = !!state.completed[routineTaskKey(task,key)];
  const refused = routineRefused(task,key);
  const activity = task.activityId;
  const availability = !setup && key === day();
  const status = completed ? 'Выполнено' : refused ? 'Отказ' : task.enabled ? '' : 'Отключено';
  return `<article class="planner-task">
    <div class="planner-task-title"><div><small>${safe(plannerTaskRange(task))}${task.plan?.minutes ? ' · '+task.plan.minutes+' мин' : ''}</small>
      <h3>${safe(task.title)}</h3><span class="note">${safe(task.category)}${status ? ' · '+status : ''}</span></div>
      <button class="subtle planner-edit" data-planner-edit="${taskId}" aria-label="Изменить: ${safe(task.title)}">Изменить</button>
    </div>
    ${plannerActivityDetails(task)}
    ${availability || (activity && !setup && key >= day() && !completed && !refused) ? `<div class="planner-task-actions">
      ${availability && task.enabled && !completed && !refused ? `<button class="secondary" data-toggle="${taskId}" aria-label="Начать: ${safe(task.title)}">Начать</button>
        <button class="subtle routine-refuse" data-routine-refuse="${taskId}">Не хочу выполнять</button>` : ''}
      ${availability && completed ? `<button class="subtle" data-toggle="${taskId}">Снять отметку</button>` : ''}
      ${availability && refused ? `<button class="subtle" data-routine-undo="${taskId}">Вернуть в список</button>` : ''}
      ${activity && key >= day() && !completed && !refused ? `<button class="subtle" data-planner-reroll="${taskId}">Заменить занятие</button>` : ''}
    </div>` : ''}
  </article>`;
}

function plannerAgenda() {
  const key = plannerDate || day();
  const date = new Date(key+'T12:00:00');
  const tasks = plannerTasksFor(key);
  const complete = tasks.filter(task => state.completed[routineTaskKey(task,key)]).length;
  const minutes = tasks.reduce((total,task) => total + (task.plan?.minutes || 0),0);
  const sections = plannerMode === 'time'
    ? tasks.map(task => plannerTaskRow(task,key)).join('')
    : routineBlocks.map(block => {
      const items = tasks.filter(task => routineTaskBlock(task) === block.id);
      return items.length ? `<section class="planner-group"><h2>${block.label} <small>${safe(routineStarts()[block.id])}</small></h2>
        ${items.map(task => plannerTaskRow(task,key)).join('')}</section>` : '';
    }).join('');
  return `<section class="card planner-agenda">
    <div class="planner-heading"><div><p class="note planner-date-label">${safe(plannerFormatDate.format(date))}</p>
      <h2>План на день</h2></div>
      <button class="primary planner-add" data-planner-add aria-label="Добавить дело">${icon('plus')}</button>
    </div>
    ${plannerWeekStrip(key)}
    <div class="planner-date-controls"><button class="secondary" data-planner-date="${day()}">Сегодня</button>
      <label class="planner-date-picker"><span>Дата</span><input type="date" data-planner-jump value="${key}"></label></div>
    <div class="planner-agenda-summary"><span>Выполнено ${complete} из ${tasks.length}</span>${minutes ? `<span>В плане ${minutes} мин</span>` : ''}</div>
    <div class="planner-switch" role="group" aria-label="Вид плана">
      <button class="choice ${plannerMode === 'blocks' ? 'picked' : ''}" data-planner-mode="blocks" aria-pressed="${plannerMode === 'blocks'}">По блокам</button>
      <button class="choice ${plannerMode === 'time' ? 'picked' : ''}" data-planner-mode="time" aria-pressed="${plannerMode === 'time'}">По времени</button>
    </div>
    ${sections || '<p class="note">На этот день пока ничего не запланировано.</p>'}
  </section>`;
}

function plannerSetupPage() {
  const planned = state.tasks.some(task => task.enabled && task.plan);
  const version = window.amoriBuild ? `<small class="note">Версия ${safe(window.amoriBuild)}</small>` : '';
  return `<div class="app planner-setup"><div class="brand">AMORI</div>
    <section class="card planner-setup-hero">
      <h1>Твой распорядок</h1>
      ${planned ? `<p>Расписание готово. Остальные дела можно настроить после входа.</p>
        <form id="planner-entry-form"><button class="primary galaxy-wide" type="submit">Открыть AMORI</button></form>`
      : `<form id="planner-entry-form">
        <p>Добавь первое дело, чтобы открыть AMORI.</p>
        <label class="planner-field">Название дела<input name="title" required maxlength="100" placeholder="Например, позавтракать"></label>
        <label class="planner-field">Время<input name="time" type="time" required value="${safe(routineStarts().morning)}"></label>
        <fieldset class="planner-weekday-field"><legend>Дни недели</legend>
          <div class="planner-weekdays">${plannerWeek.map(([value,short,full]) =>
            `<label class="choice"><input type="checkbox" name="weekday" value="${value}" aria-label="${full}" checked><span>${short}</span></label>`).join('')}</div>
        </fieldset>
        <label class="checkrow planner-option"><input name="remind" type="checkbox"> Напомнить в это время</label>
        <p class="planner-error" role="alert"></p>
        <button class="primary galaxy-wide" type="submit">Сохранить дело и открыть AMORI</button>
      </form>`}
      <div class="planner-task-actions"><button class="secondary" type="button" data-routine-settings data-blocks-only>Начало блоков</button>${version}</div>
    </section>
  </div>`;
}

function plannerBindEntry() {
  const form = $('#planner-entry-form');
  form.addEventListener('submit', event => {
    event.preventDefault();
    const previousTasks = state.tasks;
    const previousReady = state.plannerReady;
    if (!state.tasks.some(task => task.enabled && task.plan)) {
      const data = new FormData(form);
      const title = String(data.get('title') || '').trim();
      const time = data.get('time');
      const days = data.getAll('weekday').map(Number);
      if (!title || !routineTime(time) || !days.length) {
        form.querySelector('.planner-error').textContent = 'Укажи название, время и выбери хотя бы один день.';
        return;
      }
      const existing = state.tasks.find(task => String(task.title).trim().toLocaleLowerCase('ru') === title.toLocaleLowerCase('ru'));
      const starts = routineStarts();
      const routineBlock = routineBlocks.reduce((block,next) => time >= starts[next.id] ? next.id : block, 'morning');
      const task = {
        ...existing, id: existing?.id || id(), title, category: existing?.category || 'Дом',
        frequency: 'weekly', enabled: true, routineBlock,
        plan: {date: day(), repeat: 'weekly', days, minutes: existing?.plan?.minutes || 15},
        guide: {...existing?.guide, time, days, enabled: data.has('remind'), count: existing?.guide?.count ?? 0},
      };
      state.tasks = existing ? state.tasks.map(item => item === existing ? task : item) : [...state.tasks,task];
    }
    state.plannerReady = true;
    if (!save()) {
      state.tasks = previousTasks;
      state.plannerReady = previousReady;
      return;
    }
    tab = 'today';
    render();
    schedule({requestPermission:state.tasks.some(task => task.enabled && task.guide?.enabled)});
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

function plannerEditor(task) {
  const category = task.category || 'Дом';
  const categoriesForEditor = [...new Set([category,...plannerCategories])];
  const block = routineTaskBlock(task);
  const date = task.plan?.date ?? plannerDate ?? day();
  const savedDays = plannerSavedDays(task);
  const selected = Array.isArray(task.plan?.days) || savedDays.length
    ? savedDays : ['weekly','monthly'].includes(task.frequency) || category === 'Стирка' ? [6] : [0,1,2,3,4,5,6];
  const repeat = task.plan?.repeat ?? (task.frequency === 'once' ? 'once' : 'weekly');
  return plannerTitle(task.id ? 'Изменить дело' : 'Новое дело')+`<form id="planner-task-form">
    <label class="planner-field">Название<input name="title" value="${safe(task.title || '')}" required maxlength="100"></label>
    <div class="planner-fields"><label class="planner-field">Категория<select name="category">${categoriesForEditor.map(value =>
      `<option value="${safe(value)}" ${value === category ? 'selected' : ''}>${safe(value)}</option>`).join('')}</select></label>
      <label class="planner-field">Блок<select name="block">${routineBlocks.map(value =>
      `<option value="${value.id}" ${value.id === block ? 'selected' : ''}>${value.label}</option>`).join('')}</select></label></div>
    <div class="planner-fields"><label class="planner-field">Начало<input required type="time" name="time" value="${safe(plannerTiming(task) || plannerInitialTime(task,block))}"></label>
      <label class="planner-field">Сколько минут<input required type="number" name="minutes" min="1" max="720" value="${safe(task.plan?.minutes ?? 15)}"></label></div>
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
    <label class="checkrow planner-option"><input name="remind" type="checkbox" ${task.guide?.enabled ?? !task.id ? 'checked' : ''}> Напомнить в это время</label>
    <label class="checkrow planner-option"><input name="enabled" type="checkbox" ${task.enabled !== false ? 'checked' : ''}> Дело включено</label>
    <label class="checkrow planner-option"><input name="essential" type="checkbox" ${task.essential ? 'checked' : ''}> Важное дело</label>
    <p class="planner-error" role="alert"></p>
    <button class="primary galaxy-wide" type="submit">Сохранить дело</button>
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
  const original = plannerDialog.task;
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
  if (index < 0) state.tasks.push(task);
  else state.tasks[index] = task;
  plannerClose();
  save();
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
  else if (data.plannerLibrary !== undefined) plannerShow('library',{origin:plannerDialog?.origin});
  else if (data.plannerCreate !== undefined || data.modal === 'task') {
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
    const existing = state.tasks.find(task => task.title.toLocaleLowerCase('ru') === template.title.toLocaleLowerCase('ru'));
    plannerShow('editor',{task:existing ?? template,origin:plannerDialog?.origin || button});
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
  } else if (data.plannerMode) { plannerMode = data.plannerMode; render(); }
  else if (data.plannerDate) { plannerDate = data.plannerDate; render(); }
  else if (data.plannerBlockSettings !== undefined) { plannerClose(); routineShowDialog({kind:'settings',blocksOnly:true}); }
  else if (data.plannerRandom !== undefined) plannerShow('random',{origin:plannerDialog?.origin || button});
  else if (data.plannerReroll) {
    const task = state.tasks.find(item => item.id === data.plannerReroll);
    if (task?.activityId && task.plan.date >= day() && !routineResolved(task,task.plan.date)) plannerShow('random',{task,origin:button});
  } else if (data.plannerRoll !== undefined) {
    const form = $('#planner-random-form');
    plannerRoll(form);
  } else if (data.plannerAccept !== undefined) plannerAcceptActivity();

}

function installPlanner() {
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
    } else if (input.matches('[data-planner-repeat]')) {
      const fieldset = $('#planner-weekdays');
      fieldset.hidden = fieldset.disabled = input.value === 'once';
    } else if (input.closest('#planner-random-form') && ['category','kit','noKit'].includes(input.name)) {
      plannerDialog.activity = null;
      $('#planner-random-result').replaceChildren();
    }
  });
}
