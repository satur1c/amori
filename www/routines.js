const routineBlocks = [
  { id: 'morning', label: 'Утро', time: '07:00' },
  { id: 'day', label: 'День', time: '12:00' },
  { id: 'evening', label: 'Вечер', time: '18:00' },
];
const routineMorningTasks = new Set([
  'Почистить зубы', 'Умыться', 'Сменить одежду', 'Позавтракать',
  'Выпить воды', 'Проветрить комнату', 'Заправить кровать', 'Собраться',
]);
const routineEveningTasks = new Set(['Поужинать', 'Подготовиться ко сну', 'Лечь спать']);

function routineTime(value) {
  return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function routineStarts() {
  const wake = state.profile?.wake;
  const saved = state.routineStarts;
  if (saved && routineBlocks.every(block => routineTime(saved[block.id])) && saved.morning < saved.day && saved.day < saved.evening) return saved;
  return {
    morning: routineTime(wake) && wake < '12:00' ? wake : routineBlocks[0].time,
    day: routineBlocks[1].time,
    evening: routineBlocks[2].time,
  };
}

function routineTaskBlock(task) {
  if (routineBlocks.some(block => block.id === task.routineBlock)) return task.routineBlock;
  if (routineMorningTasks.has(task.title)) return 'morning';
  if (routineEveningTasks.has(task.title) || task.category === 'Сон') return 'evening';
  if (task.guide?.enabled && routineTime(task.guide.time)) {
    return routineBlocks.reduce((block, next) => task.guide.time >= routineStarts()[next.id] ? next.id : block, 'morning');
  }
  return 'day';
}

function routineDate(date) {
  return String(date.getFullYear()).padStart(4,'0')+'-'+String(date.getMonth()+1).padStart(2,'0')+'-'+String(date.getDate()).padStart(2,'0');
}

function routineTaskKey(task, date = day()) {
  return date + ':' + task.id;
}

function routineRefused(task, date = day()) {
  return !!state.routineRefusals?.[routineTaskKey(task, date)];
}

function routineSkipped(block, date = day()) {
  return !!state.routineSkips?.[date]?.[block];
}

function routineResolved(task, date = day()) {
  return !!state.completed[routineTaskKey(task, date)] || routineRefused(task, date);
}

function routineTaskOnDay(task, date) {
  if (!task.enabled) return false;
  if (task.plan) return plannerOccurs(task,date);
  if (state.plannerNewProfile) return false;
  if (task.frequency === 'once') {
    const key = routineDate(date);
    return !Object.keys(state.completed).some(entry =>
      entry.endsWith(':'+task.id) && entry.slice(0, 10) < key && state.completed[entry]);
  }
  if (task.frequency === 'weekly' || task.frequency === 'monthly') {
    if (!task.routineBlock && !task.guide?.enabled) return false;
    const days = task.guide?.days;
    if (days?.length && days.length < 7) return days.includes(date.getDay());
    return task.frequency === 'weekly' ? date.getDay() === 6 : date.getDate() === 1;
  }
  return !task.guide?.enabled || (task.guide.days ?? [0,1,2,3,4,5,6]).includes(date.getDay());
}

function routineSnapshot(date = new Date()) {
  const starts = routineStarts();
  const clock = date.toTimeString().slice(0, 5);
  const dateKey = routineDate(date);
  const current = Math.max(0, routineBlocks.filter(block => starts[block.id] <= clock).length - 1);
  const tasks = plannerTasksFor(dateKey);
  const blocks = routineBlocks.map(block => ({
    ...block, tasks: tasks.filter(task => routineTaskBlock(task) === block.id), start: starts[block.id],
    skipped: routineSkipped(block.id,dateKey),
  }));
  return { dateKey, current, blocks };
}

function routineIsClosed(task,date) {
  const key = routineDate(date);
  return routineResolved(task,key) || routineSkipped(routineTaskBlock(task),key);
}

let routineSelection, routineDialog;

function routineCard() {
  const plan = routineSnapshot();
  const viewed = routineSelection?.date === plan.dateKey
    ? plan.blocks.find(block => block.id === routineSelection.block)
    : null;
  const block = viewed ?? plan.blocks[plan.current];
  const buttons = plan.blocks.map(item => `<button type="button" class="choice ${item.id === block.id ? 'picked' : ''}"
      data-routine-block="${item.id}" aria-pressed="${item.id === block.id}">
      <strong>${item.label}</strong><small>${safe(item.start)}</small>
    </button>`).join('');
  return `<section class="card routine-card">
    <div class="routine-heading"><h2>Мой день</h2>
      <button class="subtle" data-tab="tasks" data-planner-today>Весь план</button></div>
    <div class="routine-blocks" role="group" aria-label="Время дня">${buttons}</div>
    ${block.tasks.length ? `<ul class="planner-task-list" aria-label="Дела · ${block.label}">
      ${block.tasks.map(task => plannerTaskRow(task,plan.dateKey)).join('')}</ul>`
      : '<p class="note routine-empty">На это время ничего не запланировано.</p>'}
    ${block.skipped ? `<button class="secondary galaxy-wide" data-routine-restore="${block.id}">Вернуть блок в план</button>` : ''}
    <div class="routine-footer"><button class="subtle" data-routine-stats>Статистика</button>
    <button class="subtle" data-planner-add>Добавить дело</button></div>
  </section>`;
}

function routineSettings() {
  const starts = routineStarts();
  const tasks = routineDialog?.blocksOnly ? [] : state.tasks.filter(task => task.enabled && !task.plan);
  return `<h2 id="routine-dialog-title">Расписание</h2>
    <form id="routine-settings-form">
      <div class="routine-blocks">${routineBlocks.map(block =>
        `<label class="routine-field">${block.label}<input required type="time" name="start-${block.id}" value="${safe(starts[block.id])}"></label>`).join('')}</div>
      ${routineDialog?.blocksOnly ? '' : '<p class="note">Дни, время и напоминания для настроенных дел можно изменить в разделе «Дела».</p>'}
      ${tasks.length ? routineBlocks.map(block => `<details class="routine-settings-group" ${block.id === 'morning' ? 'open' : ''}>
        <summary>${block.label}</summary>
        ${tasks.filter(task => routineTaskBlock(task) === block.id).map(routineSettingsRow).join('') || '<p class="note">Нет дел</p>'}
      </details>`).join('') : ''}
      <p class="routine-error" role="alert"></p>
      <button class="primary galaxy-wide" type="submit">Сохранить расписание</button>
    </form>`;
}

function routineSettingsRow(task) {
  const block = routineTaskBlock(task);
  const taskId = safe(task.id);
  const manual = task.frequency === 'weekly' && !task.routineBlock && !task.guide?.enabled;
  return `<fieldset class="routine-settings-task">
    <legend>${safe(task.title)}</legend>
    <label class="routine-field">Блок<select name="block:${taskId}">
      ${task.frequency === 'weekly' ? `<option value="" ${manual ? 'selected' : ''}>Вне распорядка</option>` : ''}
      ${routineBlocks.map(item => `<option value="${item.id}" ${!manual && item.id === block ? 'selected' : ''}>${item.label}</option>`).join('')}
    </select></label>
    <label class="routine-field">Напомнить в<input type="time" name="time:${taskId}" value="${task.guide?.enabled ? safe(task.guide.time) : ''}"></label>
  </fieldset>`;
}

function routineStats() {
  const today = new Date();
  const entries = Array.from({ length: 7 }, (_, offset) => {
    const date = new Date(today);
    date.setDate(date.getDate() - offset);
    const key = routineDate(date);
    const done = Object.entries(state.completed).filter(([id, value]) => value && id.startsWith(key+':')).length;
    const refusals = Object.entries(state.routineRefusals ?? {}).filter(([id]) => id.startsWith(key+':')).map(([, row]) => row);
    const skipped = routineBlocks.filter(block => routineSkipped(block.id, key));
    return { key, date, done, refusals, skipped };
  });
  return `<h2 id="routine-dialog-title">Статистика за 7 дней</h2>
    ${entries.map(entry => `<section class="routine-stat-day">
      <h3><time datetime="${entry.key}">${entry.date.toLocaleDateString('ru',{day:'numeric',month:'long'})}</time></h3>
      <p>Выполнено: ${entry.done} · Пропущено: ${entry.refusals.length}</p>
      ${entry.refusals.length ? `<ul>${entry.refusals.map(row => `<li>${safe(row.title)}</li>`).join('')}</ul>` : ''}
      ${entry.skipped.length ? `<p class="note">Пропущенные блоки: ${entry.skipped.map(block => block.label).join(', ')}</p>` : ''}
    </section>`).join('')}`;
}

const routineRefusalSteps = [
  ['Проверь, хочешь ли пропустить именно это дело', 'Остальные дела останутся в плане.', 'Да, это дело'],
  ['Можно сделать один маленький шаг', 'Если сил мало, попробуй начать с самого простого шага.', 'Продолжить отказ'],
  ['Может, позже сегодня?', 'Можно оставить дело в списке и вернуться к нему в удобное время.', 'Всё равно пропустить'],
  ['Пропуск только на сегодня', 'Настроенные дни и напоминания на будущее сохранятся.', 'Продолжить'],
  ['Записать отказ?', 'Дело будет отмечено в статистике как отказ за сегодня. Завтра оно снова появится по расписанию.', 'Записать отказ'],
];

function routineDialogContent() {
  if (routineDialog.kind === 'settings') return routineSettings();
  if (routineDialog.kind === 'stats') return routineStats();
  const task = state.tasks.find(item => item.id === routineDialog.taskId);
  const [title, message, action] = routineRefusalSteps[routineDialog.step];
  return `<small>Проверка ${routineDialog.step + 1} из ${routineRefusalSteps.length}</small>
    <h2 id="routine-dialog-title">${title}</h2><p><strong>${safe(task?.title)}</strong></p><p>${message}</p>
    <div class="routine-dialog-actions"><button class="secondary" data-routine-close>Оставить в плане</button>
    <button class="primary" data-routine-confirm>${action}</button></div>`;
}

function routineShowDialog(dialog) {
  routineDialog = dialog;
  document.getElementById('routine-dialog')?.remove();
  const element = document.createElement('dialog');
  element.id = 'routine-dialog';
  element.className = 'modal routine-dialog';
  element.setAttribute('aria-labelledby', 'routine-dialog-title');
  element.innerHTML = `<button class="subtle routine-dialog-close" type="button" data-routine-close aria-label="Закрыть окно">✕</button>${routineDialogContent()}`;
  element.addEventListener('cancel', event => {
    event.preventDefault();
    routineCloseDialog();
  });
  document.body.append(element);
  element.showModal();
}

function routineCloseDialog() {
  const origin = routineDialog?.origin;
  routineDialog = null;
  document.getElementById('routine-dialog')?.remove();
  if (origin?.isConnected) origin.focus();
}

function routineSelectBlock(button) {
  const plan = routineSnapshot();
  routineSelection = { block: button.dataset.routineBlock, date: plan.dateKey };
  const block = button.dataset.routineBlock;
  $('.routine-card').outerHTML = routineCard();
  document.querySelector(`[data-routine-block="${block}"]`)?.focus({preventScroll:true});
}

function routineConfirm() {
  const dialog = routineDialog;
  if (dialog.step < routineRefusalSteps.length - 1) {
    routineShowDialog({ ...dialog, step: dialog.step + 1 });
    return;
  }
  const task = state.tasks.find(item => item.id === dialog.taskId && item.enabled);
  routineCloseDialog();
  if (!task || dialog.date !== day() || routineResolved(task)) return;
  state.routineRefusals ??= {};
  state.routineRefusals[routineTaskKey(task)] = { title: task.title };
  if (guidedId === task.id) {
    guidedId = '';
    guideSettings = false;
  }
  save();
  schedule();
  render();
}

function routineSaveSettings(event) {
  if (event.target.id !== 'routine-settings-form') return;
  event.preventDefault();
  const data = new FormData(event.target);
  const starts = Object.fromEntries(routineBlocks.map(block => [block.id, data.get('start-'+block.id)]));
  const error = event.target.querySelector('.routine-error');
  if (!Object.values(starts).every(routineTime) || !(starts.morning < starts.day && starts.day < starts.evening)) {
    error.textContent = 'Укажи начало блоков по порядку: утро, день, вечер.';
    return;
  }
  for (const task of state.tasks.filter(task => task.enabled)) {
    const block = data.get('block:'+task.id);
    const time = data.get('time:'+task.id);
    if (block !== null && time && (!routineTime(time) || !block)) {
      error.textContent = 'Для напоминания выбери блок и время дела.';
      return;
    }
  }
  state.routineStarts = starts;
  for (const task of state.tasks.filter(task => task.enabled)) {
    const block = data.get('block:'+task.id);
    const time = data.get('time:'+task.id);
    if (block === null) continue;
    if (block) task.routineBlock = block;
    else delete task.routineBlock;
    if (time) task.guide = { ...guideConfig(task), count: task.guide?.count ?? 0, time, enabled: true };
    else if (task.guide?.enabled) task.guide = { ...task.guide, enabled: false };
  }
  routineSelection = null;
  routineCloseDialog();
  save();
  render();
  if (plannerUnlocked()) schedule({ requestPermission: state.tasks.some(task => task.enabled && task.guide?.enabled) });
  notice('Расписание сохранено');
}

function routineClick(event) {
  const button = event.target.closest('button');
  if (!button) return;
  const action = button.dataset;
  if (action.routineSettings !== undefined) routineShowDialog({ kind: 'settings', blocksOnly: action.blocksOnly !== undefined, origin: button });
  else if (action.routineStats !== undefined) routineShowDialog({ kind: 'stats', origin: button });
  else if (action.routineClose !== undefined) routineCloseDialog();
  else if (action.routineConfirm !== undefined && routineDialog) routineConfirm();
  else if (action.routineBlock) routineSelectBlock(button);
  else if (action.routineRefuse) {
    const task = state.tasks.find(item => item.id === action.routineRefuse && item.enabled);
    if (task && !routineResolved(task)) {
      routineShowDialog({ kind: 'refusal', taskId: task.id, step: 0, date: day(), origin: button });
    }
  } else if (action.routineUndo) {
    delete state.routineRefusals?.[day()+':'+action.routineUndo];
    save();
    schedule();
    render();
  } else if (action.routineRestore) {
    delete state.routineSkips?.[day()]?.[action.routineRestore];
    routineSelection = null;
    save();
    schedule();
    render();
  }
}

function installRoutines() {
  document.addEventListener('click', routineClick);
  document.addEventListener('submit', routineSaveSettings);
  let snapshot;
  function refresh() {
    const card = $('.routine-card');
    if (!card || routineDialog || plannerDialog || guidedId || modal) return;
    const current = routineSnapshot();
    const key = current.dateKey+':'+current.current;
    if (key !== snapshot) {
      snapshot = key;
      card.outerHTML = routineCard();
    }
  }
  refresh();
  setInterval(refresh, 15000);
  document.addEventListener('visibilitychange', () => {
    if (document.visibilityState === 'visible') {
      refresh();
      schedule();
    }
  });
  schedule();
}
