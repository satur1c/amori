const routineDefaultBlocks = [
  { id: 'morning', label: 'Утро', time: '07:00' },
  { id: 'day', label: 'День', time: '12:00' },
  { id: 'lunch', label: 'Обед', time: '13:00' },
  { id: 'evening', label: 'Вечер', time: '18:00' },
];

function routineDayBlocks() {
  const saved = state.routineStarts ?? {};
  const defaults = routineDefaultBlocks.map(block => ({
    ...block,
    time: routineTime(saved[block.id]) ? saved[block.id] :
      block.id === 'morning' && routineTime(state.profile?.wake) && state.profile.wake < '12:00' ? state.profile.wake : block.time,
  }));
  const custom = Array.isArray(state.routineCustomBlocks) ? state.routineCustomBlocks : [];
  const lunch = defaults.find(block => block.id === 'lunch');
  if (!saved.lunch) {
    const occupied = new Set([...defaults.filter(block => block !== lunch),...custom].map(block => block.time));
    if (occupied.has(lunch.time)) {
      for (const candidate of ['13:30','14:00','12:30','14:30','15:00']) {
        if (occupied.has(candidate)) continue;
        lunch.time = candidate;
        break;
      }
    }
  }
  const ends = state.routineEnds ?? {};
  for (const block of defaults) block.end = ends[block.id] ?? (block.id === 'lunch' ? routineLunchEnd(block.time) : '');
  return [...defaults,...custom.filter(block => routineTime(block.time))]
    .sort((a,b) => a.time.localeCompare(b.time));
}

function routineLunchEnd(start) {
  const [hours,minutes] = start.split(':').map(Number);
  const end = Math.min(hours*60+minutes+60,1439);
  return String(Math.floor(end/60)).padStart(2,'0')+':'+String(end%60).padStart(2,'0');
}

function routineBlockAt(time) {
  const blocks = routineDayBlocks();
  return blocks.reduce((key,block) =>
    block.time <= time && (!block.end || time < block.end) ? block.id : key,blocks[0].id);
}

const routineMorningTasks = new Set([
  'Почистить зубы', 'Умыться', 'Сменить одежду', 'Позавтракать',
  'Выпить воды', 'Проветрить комнату', 'Заправить кровать', 'Собраться',
]);
const routineEveningTasks = new Set(['Поужинать', 'Подготовиться ко сну', 'Лечь спать']);

function routineTime(value) {
  return typeof value === 'string' && /^(?:[01]\d|2[0-3]):[0-5]\d$/.test(value);
}

function routineStarts() {
  return Object.fromEntries(routineDayBlocks().map(block => [block.id,block.time]));
}

function routineTaskBlock(task) {
  if (routineDayBlocks().some(block => block.id === task.routineBlock)) return task.routineBlock;
  if (routineMorningTasks.has(task.title)) return 'morning';
  if (task.title === 'Пообедать') return 'lunch';
  if (routineEveningTasks.has(task.title) || task.category === 'Сон') return 'evening';
  const time = plannerTiming(task);
  return time ? routineBlockAt(time) : 'day';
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
  const definitions = routineDayBlocks();
  const clock = date.toTimeString().slice(0, 5);
  const dateKey = routineDate(date);
  const current = definitions.findIndex(block => block.id === routineBlockAt(clock));
  const tasks = plannerTasksFor(dateKey);
  const blocks = definitions.map(block => ({
    ...block, tasks: tasks.filter(task => routineTaskBlock(task) === block.id), start: block.time,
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
      <strong>${safe(item.label)}</strong><small>${safe(item.start)}${item.end ? '–'+safe(item.end) : ''}</small>
    </button>`).join('');
  return `<section class="card routine-card">
    <div class="routine-heading"><h2>Мой день</h2>
      <button class="subtle" data-tab="tasks" data-planner-today>Весь план</button></div>
    <div class="routine-blocks" role="group" aria-label="Время дня">${buttons}</div>
    <div class="routine-heading planner-block-heading"><h3>${safe(block.label)}</h3>
      ${plannerBlockAdd(block.id,block.label)}</div>
    ${block.tasks.length ? `<ul class="planner-task-list" aria-label="Дела · ${safe(block.label)}">
      ${block.tasks.map(task => plannerTaskRow(task,plan.dateKey)).join('')}</ul>`
      : '<p class="note routine-empty">На это время ничего не запланировано.</p>'}
    ${block.skipped ? `<button class="secondary galaxy-wide" data-routine-restore="${block.id}">Вернуть блок в план</button>` : ''}
    <div class="routine-footer"><button class="subtle" data-routine-stats>Статистика</button>
    <button class="subtle" data-routine-settings data-blocks-only>Настроить блоки</button></div>
  </section>`;
}

function routineSettings() {
  const blocks = routineDayBlocks();
  const tasks = routineDialog?.blocksOnly ? [] : state.tasks.filter(task => task.enabled && !task.plan);
  return `<h2 id="routine-dialog-title">Блоки дня</h2>
    <form id="routine-settings-form">
      <div id="routine-block-fields" class="routine-block-fields">${blocks.map(block => routineBlockField(block)).join('')}</div>
      <button class="secondary" type="button" data-routine-add-block>${icon('plus')} Новый блок</button>
      ${tasks.length ? blocks.map(block => `<details class="routine-settings-group">
        <summary>${safe(block.label)}</summary>
        ${tasks.filter(task => routineTaskBlock(task) === block.id).map(routineSettingsRow).join('') || '<p class="note">Нет дел</p>'}
      </details>`).join('') : ''}
      <p class="routine-error" role="alert"></p>
      <button class="primary galaxy-wide" type="submit">Сохранить блоки</button>
    </form>`;
}

function routineBlockField(block) {
  const standard = routineDefaultBlocks.some(item => item.id === block.id);
  return `<fieldset class="routine-block-field" data-block-id="${safe(block.id)}">
    <legend>${standard ? safe(block.label) : 'Свой блок'}</legend>
    ${standard ? '' : `<label class="planner-field">Название<input name="label-${safe(block.id)}" value="${safe(block.label)}" required maxlength="45"></label>`}
    <label class="planner-field">Начало<input required type="time" name="start-${safe(block.id)}" value="${safe(block.time)}"></label>
    <label class="planner-field">Конец <small>(можно оставить пустым)</small>
      <input type="time" name="end-${safe(block.id)}" value="${safe(block.end)}"></label>
    ${standard ? '' : '<button class="subtle danger" type="button" data-routine-remove-block>Убрать блок</button>'}
  </fieldset>`;
}

function routineSettingsRow(task) {
  const block = routineTaskBlock(task);
  const taskId = safe(task.id);
  const manual = task.frequency === 'weekly' && !task.routineBlock && !task.guide?.enabled;
  return `<fieldset class="routine-settings-task">
    <legend>${safe(task.title)}</legend>
    <label class="routine-field">Блок<select name="block:${taskId}">
      ${task.frequency === 'weekly' ? `<option value="" ${manual ? 'selected' : ''}>Вне распорядка</option>` : ''}
      ${routineDayBlocks().map(item => `<option value="${item.id}" ${!manual && item.id === block ? 'selected' : ''}>${safe(item.label)}</option>`).join('')}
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
    const skipped = routineDayBlocks().filter(block => routineSkipped(block.id, key));
    return { key, date, done, refusals, skipped };
  });
  return `<h2 id="routine-dialog-title">Статистика за 7 дней</h2>
    ${entries.map(entry => `<section class="routine-stat-day">
      <h3><time datetime="${entry.key}">${entry.date.toLocaleDateString('ru',{day:'numeric',month:'long'})}</time></h3>
      <p>Выполнено: ${entry.done} · Пропущено: ${entry.refusals.length}</p>
      ${entry.refusals.length ? `<ul>${entry.refusals.map(row => `<li>${safe(row.title)}</li>`).join('')}</ul>` : ''}
      ${entry.skipped.length ? `<p class="note">Пропущенные блоки: ${entry.skipped.map(block => safe(block.label)).join(', ')}</p>` : ''}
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
  const error = event.target.querySelector('.routine-error');
  const standard = new Set(routineDefaultBlocks.map(block => block.id));
  const blocks = [...event.target.querySelectorAll('[data-block-id]')].map(field => {
    const key = field.dataset.blockId;
    return {id:key,time:data.get('start-'+key),end:data.get('end-'+key),label:String(data.get('label-'+key) ?? '').trim()};
  });
  const starts = Object.fromEntries(blocks.map(block => [block.id,block.time]));
  if (blocks.some(block => !routineTime(block.time) || (!standard.has(block.id) && !block.label))) {
    error.textContent = 'Укажи название и время начала каждого блока.';
    return;
  }
  if (blocks.some(block => block.end && (!routineTime(block.end) || block.end <= block.time))) {
    error.textContent = 'Конец блока должен быть позже его начала.';
    return;
  }
  if (new Set(blocks.map(block => block.time)).size !== blocks.length) {
    error.textContent = 'Выбери разное время начала для каждого блока.';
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
  state.routineStarts = Object.fromEntries([...standard].map(key => [key,starts[key]]));
  state.routineEnds = Object.fromEntries(blocks.filter(block => standard.has(block.id)).map(block => [block.id,block.end]));
  state.routineCustomBlocks = blocks.filter(block => !standard.has(block.id));
  for (const task of state.tasks.filter(task => task.enabled)) {
    const block = data.get('block:'+task.id);
    const time = data.get('time:'+task.id);
    if (task.routineBlock && !Object.hasOwn(starts,task.routineBlock)) {
      delete task.routineBlock;
      task.routineBlock = routineTaskBlock(task);
    }
    if (block === null) continue;
    if (block && Object.hasOwn(starts,block)) task.routineBlock = block;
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
  else if (action.routineAddBlock !== undefined) {
    const fields = $('#routine-block-fields');
    fields.insertAdjacentHTML('beforeend',routineBlockField({id:'custom-'+id(),label:'',time:''}));
    fields.lastElementChild.querySelector('input').focus();
  } else if (action.routineRemoveBlock !== undefined) {
    const field = button.closest('[data-block-id]');
    const key = field.dataset.blockId;
    if (state.tasks.some(task => task.routineBlock === key) &&
      !confirm('Убрать блок? Дела распределятся по оставшимся блокам.')) return;
    field.remove();
    $('[data-routine-add-block]').focus();
  } else if (action.routineStats !== undefined) routineShowDialog({ kind: 'stats', origin: button });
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
