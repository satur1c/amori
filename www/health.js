const healthFields = [
  ['sys','Верхнее давление','мм рт. ст.'],['dia','Нижнее давление','мм рт. ст.'],
  ['pulse','Пульс','уд/мин'],['temp','Температура','°C'],
  ['spo2','Сатурация SpO₂','%'],['glucose','Глюкоза','ммоль/л'],
  ['respiration','Частота дыхания','вдохов/мин'],['weight','Вес','кг'],
  ['pain','Боль','0–10'],['well','Самочувствие','1–10'],
  ['steps','Шаги',''],['sleep','Сон','ч'],
];
const healthSections = {
  rx:'Мои рецепты', kit:'Аптечка', treatments:'Мои препараты', doctor:'Обсудить с врачом',
};
const healthFormat = new Intl.DateTimeFormat('ru',{day:'numeric',month:'long',year:'numeric'});
let healthDate, healthMonth, healthPane = 'journal', healthSub = 'treatments', healthTableMode = false, healthDialog;
const healthStockChecks = new Set();

function healthMigrate() {
  if (Array.isArray(state.healthTreatments)) return false;
  state.healthTreatments = (state.meds ?? []).map(stock => ({
    id: 'legacy-'+stock.id, stockId:stock.id, name:stock.name, substance:stock.substance || '',
    dose:'', frequency: stock.dose ? stock.dose+' шт. в сутки (прежняя запись)' : '',
    times:routineTime(stock.time) ? [stock.time] : [],
    days:[0,1,2,3,4,5,6], units:'', remind:!!state.settings.remind && routineTime(stock.time), legacy:true,
  }));
  return true;
}

function healthKey() { return healthDate || day(); }
function healthNowTime() { return new Date().toTimeString().slice(0,5); }
function healthDateLabel(key) { return healthFormat.format(new Date(key+'T12:00:00')); }
function healthRows() {
  return (state.measurements ?? []).map((row,index) => ({...row,index}))
    .filter(row => plannerDateValid(row.date))
    .sort((a,b) => (b.date+(b.time || '')).localeCompare(a.date+(a.time || '')) || b.index-a.index);
}
function healthText(value,empty = '—') { return value == null || value === '' ? empty : String(value); }
function healthStock(id) { return state.meds.find(stock => stock.id === id); }
function healthLimit(stock) { return Number(stock.threshold ?? 2); }
function healthIsLow(stock) { return Number(stock.stock) <= healthLimit(stock); }
function healthCalendarNotes(date) {
  return (state.healthNotes ?? []).filter(note => note.date === date)
    .map(note => ({...note,noteId:note.id,cat:'health'}));
}
function healthCalendarJump(date,noteId) {
  if (plannerDateValid(date)) {
    healthDate = date;
    healthMonth = date.slice(0,7);
  }
  healthPane = noteId ? 'notes' : 'journal';
  tab = 'health';
  render();
  if (noteId) {
    const note = state.healthNotes?.find(entry => entry.id === noteId);
    if (note) healthShow('note',note);
  }
}

function healthView() {
  const tabs = [['journal','Дневник'],['medication','Дневник лекарств'],['notes','Мои записи']];
  return `<div class="health-workspace">
    <div class="health-tabs" role="group" aria-label="Разделы здоровья">${tabs.map(([key,label]) =>
      `<button class="choice ${healthPane === key ? 'picked' : ''}" data-health-pane="${key}" aria-pressed="${healthPane === key}">${label}</button>`).join('')}</div>
    ${healthPane === 'medication' ? healthMedicationView() : healthCalendar()+(healthPane === 'journal' ? healthJournal() : healthNotesView())}
  </div>`;
}

function healthCalendar() {
  const month = healthMonth || healthKey().slice(0,7);
  const first = new Date(month+'-01T12:00:00');
  const end = new Date(first);
  end.setMonth(end.getMonth()+1,0);
  const blanks = (first.getDay()+6)%7;
  const measured = new Set(healthRows().map(row => row.date));
  const noted = new Set((state.healthNotes ?? []).map(note => note.date));
  const intake = new Set(Object.keys(state.intakes ?? {}).filter(key => state.intakes[key]).map(key => key.slice(0,10)));
  return `<section class="card health-calendar"><div class="health-heading">
      <button class="secondary health-arrow" data-health-month="-1" aria-label="Предыдущий месяц">‹</button>
      <h2>${first.toLocaleDateString('ru',{month:'long',year:'numeric'})}</h2>
      <button class="secondary health-arrow" data-health-month="1" aria-label="Следующий месяц">›</button>
    </div>
    <div class="health-calendar-grid">
      ${plannerWeek.map(([,label]) => '<small>'+label+'</small>').join('')}
      ${'<span></span>'.repeat(blanks)}
      ${reportDays(first,end).map((key,index) => {
        const markers = [['measure',measured.has(key),'измерения'],['note',noted.has(key),'записи'],['intake',intake.has(key),'приёмы']]
          .filter(([,recorded]) => recorded);
        const description = [healthDateLabel(key),...markers.map(([, ,name]) => name)].join(', ');
        return `<button class="choice health-day ${key === healthKey() ? 'picked' : ''}" data-health-day="${key}"
          aria-label="${safe(description)}" aria-pressed="${key === healthKey()}" ${key === day() ? 'aria-current="date"' : ''}>
          ${index+1}<span class="health-day-dots" aria-hidden="true">${markers.map(([color]) => '<i class="health-dot-'+color+'"></i>').join('')}</span>
        </button>`;
      }).join('')}
    </div>
    <div class="health-calendar-footer"><button class="subtle" data-health-today>Сегодня</button>
      <small><i class="health-dot-measure"></i> Измерения <i class="health-dot-note"></i> Записи <i class="health-dot-intake"></i> Приёмы</small></div>
  </section>`;
}

function healthJournal() {
  const records = healthRows();
  const key = healthKey();
  const todayRows = records.filter(record => record.date === key);
  return `<section class="card"><div class="health-heading"><div><h2>Дневник показателей</h2><small>${healthDateLabel(key)}</small></div>
    <button class="primary" data-health-add="measurement" data-health-quick>Пульс и давление</button></div>
    <div class="health-actions"><button class="secondary" data-health-add="measurement">Добавить другой замер</button>
      <small>Замеров за день · ${todayRows.length}</small></div>
    ${todayRows.length ? todayRows.map(healthMeasurementCard).join('') : '<p class="note">На выбранную дату замеров пока нет.</p>'}
  </section>
  <section class="card"><div class="health-heading"><h2>История измерений</h2><button class="secondary" data-health-table aria-expanded="${healthTableMode}">${healthTableMode?'Свернуть таблицу':'Открыть таблицу'}</button></div>
    ${healthTableMode ? `<div class="health-actions"><button class="secondary" data-health-export="pdf" ${records.length?'':'disabled'}>Скачать PDF</button>
      <button class="secondary" data-health-export="print" ${records.length?'':'disabled'}>Распечатать</button></div>
      ${records.length ? '<div class="health-table-wrap" role="region" aria-label="Таблица измерений" tabindex="0">'+healthTable(records)+'</div>' : '<p class="note">Добавь измерение, чтобы подготовить отчёт.</p>'}`
    : '<small>Сохранено замеров: '+records.length+'</small>'}
  </section>`;
}

function healthMeasurementCard(row) {
  const result = healthFields.filter(([field]) => healthText(row[field],'') !== '');
  return `<article class="health-record"><div class="health-heading"><h3>${safe(healthText(row.time,'Время не указано'))}</h3>
    <button class="subtle" data-health-edit="measurement" data-health-id="${row.index}">Изменить</button></div>
    ${result.length ? `<dl class="health-measure-values">${result.map(([key,label,unit]) =>
      `<div><dt>${label}</dt><dd>${safe(row[key])}${unit?' '+unit:''}</dd></div>`).join('')}</dl>` : ''}
    ${row.symptoms ? '<p class="health-multiline">'+safe(row.symptoms)+'</p>' : ''}
    ${row.note ? '<p class="health-multiline">'+safe(row.note)+'</p>' : ''}
    ${row.weather ? '<p class="note">'+safe(row.weather)+'</p>' : ''}
  </article>`;
}

const healthTableHeaders = ['Дата и время','Давление\nмм рт. ст.','Пульс, температура','Дыхание и SpO₂','Глюкоза и вес','Самочувствие и заметки','Сон, шаги, погода'];
function healthTableCells(row) {
  const value = (key,label,unit = '') => healthText(row[key],'') === '' ? '' : label+' '+row[key]+(unit?' '+unit:'');
  return [
    row.date+(row.time?' '+row.time:''),
    healthText(row.sys,'') || healthText(row.dia,'') ? healthText(row.sys)+' / '+healthText(row.dia) : '',
    [value('pulse','Пульс','уд/мин'),value('temp','Темп.','°C')].filter(Boolean).join('\n'),
    [value('respiration','Дыхание','вдохов/мин'),value('spo2','SpO₂','%')].filter(Boolean).join('\n'),
    [value('glucose','Глюкоза','ммоль/л'),value('weight','Вес','кг')].filter(Boolean).join('\n'),
    [value('well','Самочувствие','/10'),value('pain','Боль','/10'),row.symptoms,row.note].filter(Boolean).join('\n'),
    [value('sleep','Сон','ч'),value('steps','Шаги'),row.weather].filter(Boolean).join('\n'),
  ].map(item => item || '—');
}

function healthTable(rows) {
  return `<table class="health-table"><caption>Журнал замеров</caption>
    <thead><tr>${healthTableHeaders.map(header=>'<th scope="col">'+safe(header)+'</th>').join('')}</tr></thead>
    <tbody>${rows.map(row=>'<tr>'+healthTableCells(row).map(cell=>'<td>'+safe(cell)+'</td>').join('')+'</tr>').join('')}</tbody></table>`;
}

function healthNotesView() {
  const key = healthKey();
  const entries = (state.healthNotes ?? []).filter(note => note.date === key).sort((a,b) => a.time.localeCompare(b.time));
  return `<section class="card"><div class="health-heading"><div><h2>Мои записи</h2><small>${healthDateLabel(key)}</small></div>
    <button class="primary" data-health-add="note">Добавить запись</button></div>
    <p class="note">Записи с датой и временем видны и в общем календаре AMORI.</p>
    ${entries.map(entry => healthEntryCard(entry,'note')).join('') || '<p class="note">На выбранную дату записей пока нет.</p>'}
  </section>`;
}

function healthMedicationView() {
  healthMigrate();
  const cards = {
    rx:() => (state.healthRx ?? []).map(healthRecipeCard).join(''),
    kit:() => state.meds.map(healthKitCard).join(''),
    treatments:() => state.healthTreatments.map(healthTreatmentCard).join(''),
    doctor:() => [...(state.healthDoctor ?? [])].sort((a,b)=>(a.date || '9999').localeCompare(b.date || '9999')).map(entry=>healthEntryCard(entry,'doctor')).join(''),
  };
  const button = {rx:'Добавить рецепт',kit:'Добавить в аптечку',treatments:'Добавить препарат',doctor:'Добавить заметку'}[healthSub];
  const low = state.meds.filter(healthIsLow);
  return `<div class="health-med-tabs" role="group" aria-label="Разделы дневника лекарств">${Object.entries(healthSections).map(([key,label]) =>
    `<button class="choice ${healthSub === key ? 'picked' : ''}" data-health-sub="${key}" aria-pressed="${healthSub === key}">${label}</button>`).join('')}</div>
    ${healthSub === 'kit' && low.length ? `<section class="card health-low"><h2>Нужно купить</h2>
      <ul>${low.map(stock=>'<li>'+safe(stock.name)+' · осталось '+safe(stock.stock)+' шт.</li>').join('')}</ul></section>` : ''}
    <section class="card"><div class="health-heading"><h2>${healthSections[healthSub]}</h2><button class="primary" data-health-add="${healthSub}">${button}</button></div>
    ${cards[healthSub]() || '<p class="note">Здесь пока нет записей.</p>'}
    ${healthSub==='kit' && Capacitor.isNativePlatform() ? '<button class="subtle" data-health-stock-permission>Уведомления о покупке</button>' : ''}</section>
    ${['treatments','kit'].includes(healthSub)?healthIntakeHistory():''}
  `;
}

function healthRecipeCard(entry) {
  const used = state.healthTreatments.some(item => item.rxId === entry.id);
  return `<article class="health-record"><div class="health-heading"><h3>${safe(entry.name || 'Назначение врача')}</h3>
    <button class="subtle" data-health-edit="rx" data-health-id="${safe(entry.id)}">Изменить</button></div>
    ${entry.substance ? '<p class="note">Действующее вещество · '+safe(entry.substance)+'</p>' : ''}
    ${entry.dose || entry.frequency ? '<p>'+safe([entry.dose,entry.frequency].filter(Boolean).join(' · '))+'</p>' : ''}
    ${entry.text ? '<p class="health-multiline">'+safe(entry.text)+'</p>' : ''}
    ${entry.name ? `<button class="secondary" data-health-transfer="rx" data-health-id="${safe(entry.id)}">${used?'Открыть в моих препаратах':'Перенести в мои препараты'}</button>` : ''}
  </article>`;
}

function healthKitCard(stock) {
  const linked = state.healthTreatments.some(treatment => treatment.stockId === stock.id);
  return `<article class="health-record"><div class="health-heading"><h3>${safe(stock.name)}</h3>
    <strong>${safe(stock.stock)} шт.</strong></div>
    ${stock.substance ? '<p class="note">'+safe(stock.substance)+'</p>' : ''}
    <p class="note">Отметка о покупке при остатке ${safe(healthLimit(stock))} шт. или меньше</p>
    <div class="health-actions">
      <button class="secondary" data-health-take="${safe(stock.id)}" ${Number(stock.stock)>0?'':'disabled'}>Отметить приём</button>
      <button class="secondary" data-health-edit="kit" data-health-id="${safe(stock.id)}">Изменить остаток</button>
      ${linked?'':`<button class="subtle" data-health-transfer="kit" data-health-id="${safe(stock.id)}">В мои препараты</button>`}
    </div>
  </article>`;
}

function healthIntakeKey(treatment,time) {
  return day()+':health:'+treatment.id+':'+(time || 'manual');
}
function healthTreatmentCard(entry) {
  const prescription = state.healthRx?.find(rx=>rx.id===entry.rxId);
  const stock = healthStock(entry.stockId);
  const scheduledToday = !entry.days?.length || entry.days.includes(new Date().getDay());
  const slots = entry.times?.length ? entry.times : [''];
  return `<article class="health-record"><div class="health-heading"><h3>${safe(entry.name)}</h3>
    <button class="subtle" data-health-edit="treatments" data-health-id="${safe(entry.id)}">Изменить</button></div>
    <p>${safe([entry.dose,entry.frequency].filter(Boolean).join(' · '))}</p>
    ${entry.substance ? '<p class="note">Действующее вещество · '+safe(entry.substance)+'</p>' : ''}
    ${stock ? `<p class="note">В аптечке ${safe(stock.stock)} шт. · купить при остатке ${safe(healthLimit(stock))} шт.</p>` : '<p class="note">Остаток в аптечке не указан.</p>'}
    ${entry.remind ? '<p class="note">Напоминания · '+safe(slotLabel(entry))+'</p>' : ''}
    ${prescription?.text ? '<details class="health-substance"><summary>Текст назначения врача</summary><p class="health-multiline">'+safe(prescription.text)+'</p></details>' : ''}
    ${scheduledToday ? `<div class="health-actions">${slots.map((time,index) => {
      const key = healthIntakeKey(entry,time);
      const old = entry.legacy && index === 0 && state.intakes[day()+':'+entry.stockId];
      if (state.healthIntakes?.[key]) return `<button class="secondary" data-health-undo="${safe(key)}">${safe(time || 'Приём')} · отменить отметку</button>`;
      if (old) return '<span class="badge">Приём отмечен</span>';
      return `<button class="secondary" data-health-treatment="${safe(entry.id)}" data-health-time="${safe(time)}">${time ? safe(time)+' · ' : ''}Отметить приём</button>`;
    }).join('')}</div>` : '<p class="note">Сегодня приём не запланирован.</p>'}
  </article>`;
}

function slotLabel(entry) {
  const days = plannerWeek.filter(([index])=>entry.days?.includes(index)).map(([,short])=>short);
  return (entry.times || []).join(', ')+(days.length === 7 ? ' · ежедневно' : ' · '+days.join(', '));
}

function healthEntryCard(entry,kind) {
  return `<article class="health-record"><div class="health-heading"><h3>${safe(entry.title)}</h3>
    <button class="subtle" data-health-edit="${kind}" data-health-id="${safe(entry.id)}">Изменить</button></div>
    ${entry.date ? '<small>'+healthDateLabel(entry.date)+(entry.time?' · '+safe(entry.time):'')+'</small>' : ''}
    ${entry.text ? '<p class="health-multiline">'+safe(entry.text)+'</p>' : ''}
    ${kind === 'doctor' && entry.items?.length ? `<div class="health-checklist">${entry.items.map((item,index)=>
      `<label class="checkrow"><input type="checkbox" data-health-item="${safe(entry.id)}" data-index="${index}" ${item.done?'checked':''}> ${safe(item.text)}</label>`).join('')}</div>` : ''}
  </article>`;
}

function healthInput(name,label,value='',attributes='') {
  return `<label class="health-field">${label}<input name="${name}" value="${safe(value)}" ${attributes}></label>`;
}
function healthTextarea(name,label,value='') {
  return `<label class="health-field">${label}<textarea name="${name}" rows="3" maxlength="3000">${safe(value)}</textarea></label>`;
}
function healthSubstance(entry) {
  return `<details class="health-substance" ${entry.substance?'open':''}><summary>Действующее вещество</summary>${healthInput('substance','Название вещества',entry.substance,'maxlength="120"')}</details>`;
}

function healthFieldsForDialog(kind,entry) {
  const date = healthInput('date','Дата',entry.date || healthKey(),'type="date" required');
  const time = healthInput('time','Время',entry.time || healthNowTime(),'type="time" required');
  const name = healthInput('name','Название препарата',entry.name,kind==='rx'?'maxlength="120"':'required maxlength="120"');
  if (kind === 'measurement') {
    const inputs = healthFields.map(([key,label,unit]) => healthInput(key,label+(unit?' · '+unit:''),entry[key],
      'type="number" step="any" min="'+(key==='well'?1:0)+'"'+(key==='spo2'?' max="100"':['pain','well'].includes(key)?' max="10"':'')));
    const extra = `<div class="health-fields">${inputs.slice(3).join('')}</div>
      ${healthInput('weather','Погода',entry.weather,'maxlength="100"')}${healthTextarea('symptoms','Симптомы',entry.symptoms)}${healthTextarea('note','Заметка о замере',entry.note)}`;
    return `<div class="health-fields">${date}${time}</div><div class="health-fields">${inputs.slice(0,3).join('')}</div>
      ${entry.quick ? `<details class="health-extra"><summary>Другие показатели и заметка</summary>${extra}</details>` : extra}`;
  }
  if (kind === 'rx') return name+healthSubstance(entry)+`<div class="health-fields">
    ${healthInput('dose','Назначенная дозировка (мг или как в рецепте)',entry.dose,'maxlength="100"')}
    ${healthInput('frequency','Частота по назначению',entry.frequency,'maxlength="150"')}</div>
    ${healthTextarea('text','Текст назначения врача',entry.text)}`;
  if (kind === 'kit') return name+healthSubstance(entry)+`<div class="health-fields">
    ${healthInput('stock','Осталось, шт.',entry.stock ?? 0,'type="number" min="0" step="any" required')}
    ${healthInput('threshold','Купить при остатке, шт.',entry.threshold ?? 2,'type="number" min="0" step="any" required')}</div>`;
  if (kind === 'doctor' || kind === 'note') return healthInput('title','Заголовок',entry.title,'required maxlength="120"')+
    (kind === 'note' ? `<div class="health-fields">${date}${time}</div>` : healthInput('date','Дата обсуждения',entry.date,'type="date"'))+
    healthTextarea('text',kind==='doctor'?'Заметка':'Описание',entry.text)+
    (kind === 'doctor' ? healthTextarea('items','Вопросы списком, по одному на строку',entry.items?.map(item=>item.text).join('\n')) : '');
  if (kind === 'intake') {
    const stock = healthStock(entry.stockId);
    return `<h3>${safe(entry.name)}</h3>
      <p class="note">${stock ? safe(stock.stock)+' шт. в аптечке. Укажи фактически принятые единицы.' : 'Запись будет добавлена в журнал приёмов.'}</p>
      ${stock ? healthInput('units','Принято, шт.',entry.units,'type="number" min="0.001" step="any" required') : ''}`;
  }
  return healthTreatmentFields(entry,name);
}

function healthTreatmentFields(entry,name) {
  const times = entry.times ?? [];
  const count = Math.max(3,times.length);
  const stock = healthStock(entry.stockId);
  return name+healthSubstance(entry)+`
    <div class="health-fields">${healthInput('dose','Назначенная дозировка (мг или как в рецепте)',entry.dose,'maxlength="100"')}
    ${healthInput('frequency','Как часто принимать по назначению',entry.frequency,'maxlength="150"')}</div>
    <label class="health-field">Остаток откуда списывать<select name="stockId" data-health-stock-select>
      <option value="">Не связывать с аптечкой</option><option value="new">Добавить в аптечку</option>
      ${state.meds.map(item=>`<option value="${safe(item.id)}" ${item.id===entry.stockId?'selected':''}>${safe(item.name)} · ${safe(item.stock)} шт.</option>`).join('')}
    </select></label>
    <div class="health-fields" id="health-linked-stock" ${stock?'':'hidden'}>
      ${healthInput('stock','Осталось, шт.',stock?.stock ?? 0,'type="number" min="0" step="any"')}
      ${healthInput('threshold','Купить при остатке, шт.',stock?.threshold ?? 2,'type="number" min="0" step="any"')}
      ${healthInput('units','Штук по назначению за один приём',entry.units,'type="number" min="0.001" step="any"')}
    </div>
    <fieldset class="health-fieldset"><legend>Время напоминаний</legend><div class="health-fields" id="health-times">
      ${Array.from({length:count},(_,index)=>healthInput('times','Время '+(index+1),times[index],'type="time"')).join('')}
    </div><button type="button" class="subtle" data-health-more-time>Добавить время</button>
    <div class="planner-weekdays">${plannerWeek.map(([value,short,full])=>`<label class="choice">
      <input type="checkbox" name="weekday" aria-label="${full}" value="${value}" ${!entry.days || entry.days.includes(value)?'checked':''}><span>${short}</span></label>`).join('')}</div>
    <label class="checkrow health-field"><input name="remind" type="checkbox" ${entry.remind?'checked':''}> Включить напоминания</label></fieldset>`;
}

function healthShow(kind,entry = {},origin = null) {
  const labels = {measurement:'Замер',rx:'Рецепт врача',kit:'Лекарство в аптечке',treatments:'Мой препарат',doctor:'Обсудить с врачом',note:'Моя запись',intake:'Отметить приём'};
  healthDialog = {kind,entry,origin};
  let dialog = $('#health-dialog');
  if (dialog && !dialog.open) { dialog.remove(); dialog = null; }
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'health-dialog';
    dialog.className = 'modal health-dialog';
    dialog.setAttribute('aria-labelledby','health-dialog-title');
    dialog.addEventListener('close',()=> {
      if ($('#health-dialog') !== dialog || dialog.open) return;
      if (healthDialog?.origin?.isConnected) healthDialog.origin.focus();
      healthDialog = null;
      dialog.remove();
    });
    document.body.append(dialog);
  }
  const editing = entry.id || (kind==='measurement' && entry.index != null);
  dialog.innerHTML = `<button class="subtle planner-dialog-close" data-health-close aria-label="Закрыть">✕</button>
    <h2 id="health-dialog-title">${labels[kind]}</h2>
    <form id="health-form">${healthFieldsForDialog(kind,entry)}
      <p class="health-error" role="alert"></p>
      <button class="primary galaxy-wide" type="submit">${kind==='intake'?'Записать приём':'Сохранить'}</button>
      ${kind==='measurement' && !editing ? '<button class="secondary galaxy-wide" type="submit" name="save-another" value="yes">Сохранить и добавить ещё</button>' : ''}
      ${editing && kind!=='intake' ? '<button class="subtle danger" type="button" data-health-delete>Удалить запись</button>' : ''}
    </form>`;
  if (!dialog.open) dialog.showModal();
  dialog.scrollTop = 0;
}

function healthClose() {
  const origin = healthDialog?.origin;
  const dialog = $('#health-dialog');
  healthDialog = null;
  dialog?.close();
  dialog?.remove();
  if (origin?.isConnected) origin.focus();
}

function healthCollection(kind) {
  const keys = {rx:'healthRx',kit:'meds',treatments:'healthTreatments',doctor:'healthDoctor',note:'healthNotes'};
  const key = keys[kind];
  return key ? state[key] ??= [] : null;
}

function healthUpsert(kind,record) {
  const collection = healthCollection(kind);
  const index = collection.findIndex(item => item.id === record.id);
  if (index >= 0) collection[index] = record;
  else collection.push(record);
}

function healthSaveMeasurement(data,entry) {
  const result = Object.fromEntries([...healthFields.map(([field])=>field),'symptoms','note','weather'].map(field=>[field,data.get(field)?.trim() ?? '']));
  if (!Object.values(result).some(Boolean)) return 'Введи хотя бы один показатель или заметку.';
  if (!plannerDateValid(data.get('date')) || !routineTime(data.get('time'))) return 'Проверь дату и время.';
  const row = {...entry,...result,id:entry.id || id(),date:data.get('date'),time:data.get('time')};
  if (entry.index != null) state.measurements[entry.index] = row;
  else state.measurements.push(row);
  delete row.index;
  delete row.quick;
  healthDate = row.date;
  healthMonth = row.date.slice(0,7);
}

function healthSaveStock(entry,values) {
  const amount = reportNumber(values.stock);
  const threshold = reportNumber(values.threshold);
  if (amount === null || amount < 0 || threshold === null || threshold < 0) return null;
  const record = {...entry,...values,id:entry.id || id(),stock:amount,threshold};
  if (!healthIsLow(record)) {
    record.lowNotified = false;
    if (entry.id && healthIsLow(entry)) healthCancelPurchase(entry.id);
  }
  healthUpsert('kit',record);
  return record;
}

function healthSaveTreatment(data,entry) {
  const times = [...new Set(data.getAll('times').filter(routineTime))].sort();
  const days = data.getAll('weekday').map(Number);
  const remind = data.has('remind');
  const name = String(data.get('name')).trim();
  const substance = String(data.get('substance')).trim();
  if (!name) return 'Укажи название препарата.';
  if (!days.length || (remind && !times.length)) return 'Выбери дни приёма и укажи время для напоминаний.';
  let stockId = data.get('stockId');
  if (stockId) {
    const stock = stockId==='new' ? {} : healthStock(stockId);
    if (!stock) return 'Выбери лекарство из аптечки.';
    const saved = healthSaveStock(stock,{name:stock.name || name,substance:stock.substance || substance,stock:data.get('stock'),threshold:data.get('threshold')});
    if (!saved) return 'Укажи остаток и порог покупки.';
    stockId = saved.id;
  }
  healthUpsert('treatments',{...entry,id:entry.id || id(),name,substance,stockId,days,times,remind,
    dose:String(data.get('dose')).trim(),frequency:String(data.get('frequency')).trim(),units:data.get('units') || ''});
}

function healthSaveIntake(data,entry) {
  const stock = healthStock(entry.stockId);
  if (entry.stockId && !stock) return 'Лекарство больше не в аптечке.';
  const units = stock ? reportNumber(data.get('units')) : null;
  if (stock && (!units || units < 0 || units > Number(stock.stock))) return 'Количество должно быть больше нуля и не превышать остаток.';
  if (!entry.key.startsWith(day()+':')) return 'День сменился. Открой отметку о приёме ещё раз.';
  if (state.intakes[entry.key]) return 'Этот приём уже отмечен.';
  if (stock) stock.stock = Math.round((Number(stock.stock)-units) * 1000000) / 1000000;
  state.healthIntakes ??= {};
  state.healthIntakes[entry.key] = {stockId:stock?.id || '',units,name:entry.name,date:day(),time:healthNowTime()};
  state.intakes[entry.key] = true;
}

function healthSaveForm(event) {
  if (event.target.id !== 'health-form' || !healthDialog) return;
  event.preventDefault();
  const data = new FormData(event.target);
  const {kind,entry} = healthDialog;
  let error;
  if (kind === 'measurement') error = healthSaveMeasurement(data,entry);
  else if (kind === 'intake') error = healthSaveIntake(data,entry);
  else if (kind === 'treatments') error = healthSaveTreatment(data,entry);
  else if (kind === 'kit') {
    const name = String(data.get('name')).trim();
    if (!name || !healthSaveStock(entry,{name,substance:String(data.get('substance')).trim(),stock:data.get('stock'),threshold:data.get('threshold')})) {
      error = 'Укажи название, остаток и порог покупки.';
    }
  } else {
    const values = Object.fromEntries([...data].map(([key,value])=>[key,value.trim()]));
    if (kind === 'rx' && !values.name && !values.text) error = 'Укажи препарат или вставь текст назначения.';
    if (kind === 'doctor' || kind === 'note') {
      if (!values.title) error = 'Укажи заголовок.';
      if (kind === 'note' && (!plannerDateValid(values.date) || !routineTime(values.time))) error = 'Проверь дату и время.';
      if (kind === 'doctor') {
        const done = new Set((entry.items ?? []).filter(item=>item.done).map(item=>item.text));
        values.items = values.items.split('\n').map(line=>line.trim()).filter(Boolean).map(text=>({text,done:done.has(text)}));
      }
    }
    if (!error) healthUpsert(kind,{...entry,...values,id:entry.id || id()});
  }
  if (error) {
    event.target.querySelector('.health-error').textContent = error;
    return;
  }
  if (kind === 'note') {
    healthDate = data.get('date');
    healthMonth = healthDate.slice(0,7);
  }
  const another = kind === 'measurement' && event.submitter?.name === 'save-another';
  healthClose();
  healthReconcileShopping();
  save();
  render();
  if (another) {
    healthShow('measurement',{date:healthDate,quick:entry.quick},$('.health-workspace [data-health-add="measurement"]'));
    $('#health-form [name="sys"]').focus();
    notice('Замер сохранён');
  }
  if (kind==='treatments') schedule({refreshMedication:true,requestPermission:data.has('remind')});
  if (['treatments','kit','intake'].includes(kind)) healthCheckStock();
  if (kind==='intake') notice('Приём записан');
}

function healthReconcileShopping() {
  state.shopping ??= [];
  const low = state.meds.filter(healthIsLow);
  const lowIds = new Set(low.map(stock=>stock.id));
  state.shopping = state.shopping.filter(item=>!item.medStockId || lowIds.has(item.medStockId));
  for (const stock of low) {
    const title = 'Купить: '+stock.name;
    const link = state.shopping.find(item=>item.medStockId===stock.id);
    if (link) link.title = title;
    else if (!state.shopping.some(item=>item.title===title)) state.shopping.push({id:id(),title,medStockId:stock.id});
  }
}

function healthNoticeId(stockId) {
  let hash = 0;
  for (const character of String(stockId)) hash = (Math.imul(hash,31)+character.charCodeAt(0)) >>> 0;
  return 1200000000 + hash % 100000000;
}

function healthCancelPurchase(stockId) {
  if (!Capacitor.isNativePlatform() || !LocalNotifications?.cancel) return;
  LocalNotifications.cancel({notifications:[{id:healthNoticeId(stockId)}]}).catch(()=>{});
}

async function healthCheckStock() {
  if (!Capacitor.isNativePlatform() || !LocalNotifications?.checkPermissions) return;
  try {
    if ((await LocalNotifications.checkPermissions()).display !== 'granted') return;
    for (const stock of state.meds) {
      if (!healthIsLow(stock) || stock.lowNotified || healthStockChecks.has(stock.id)) continue;
      healthStockChecks.add(stock.id);
      try {
        await LocalNotifications.schedule({notifications:[reminderDisplay({
          id:healthNoticeId(stock.id),title:'AMORI · Пополнить аптечку',
          body:stock.name+' · осталось '+stock.stock+' шт.',
          schedule:{at:new Date(Date.now()+1500),allowWhileIdle:true},
          extra:{health:'kit'},
        })]});
        const current = healthStock(stock.id);
        if (current && healthIsLow(current)) { current.lowNotified = true; save(); }
        else await LocalNotifications.cancel({notifications:[{id:healthNoticeId(stock.id)}]});
      } finally { healthStockChecks.delete(stock.id); }
    }
  } catch {notice('Не удалось отправить напоминание о покупке');}
}

function healthReminderNotes() {
  healthMigrate();
  return state.healthTreatments.filter(entry=>entry.remind).flatMap(entry =>
    (entry.times ?? []).filter(routineTime).flatMap(time => {
      const [hour,minute] = time.split(':').map(Number);
      const days = entry.days ?? [];
      return (days.length === 7 ? [null] : days).map(weekday=>({
        title:'AMORI · Лекарства',body:entry.name+' · время по записанному назначению',
        schedule:{on:{hour,minute,...(weekday===null?{}:{weekday:weekday+1})},allowWhileIdle:true},
        extra:{health:'treatments',treatment:entry.id},
      }));
    }));
}

function healthTransfer(kind,entry,origin) {
  const match = state.healthTreatments.find(item => (kind==='rx'?item.rxId:item.stockId)===entry.id);
  healthSub = 'treatments';
  render();
  if (match) return healthShow('treatments',match,origin);
  const related = kind==='kit' ? entry : state.meds.find(stock =>
    stock.name.trim().toLocaleLowerCase('ru') === entry.name.trim().toLocaleLowerCase('ru'));
  healthShow('treatments',{
    name:entry.name,substance:entry.substance,dose:entry.dose,frequency:entry.frequency,
    stockId:related?.id || '',rxId:kind==='rx'?entry.id:undefined,
  },origin);
}

function healthDelete() {
  const {kind,entry} = healthDialog;
  if (kind==='kit' && state.healthTreatments.some(item=>item.stockId===entry.id)) {
    return notice('Сначала отвяжи этот остаток в разделе «Мои препараты».');
  }
  if (!confirm('Удалить эту запись?')) return;
  if (kind==='measurement') state.measurements.splice(entry.index,1);
  else {
    const collection = healthCollection(kind);
    const index = collection?.findIndex(item=>item.id===entry.id);
    if (index >= 0) collection.splice(index,1);
  }
  healthClose();
  healthReconcileShopping();
  save();
  render();
  if (kind==='treatments') schedule({refreshMedication:true});
  if (kind==='kit') healthCancelPurchase(entry.id);
}

function healthUndo(key) {
  const entry = state.healthIntakes?.[key];
  if (!entry || !confirm('Отменить отметку о приёме и вернуть списанное количество в аптечку?')) return;
  const stock = healthStock(entry.stockId);
  if (stock && entry.units) {
    stock.stock = Math.round((Number(stock.stock)+entry.units)*1000000)/1000000;
    if (!healthIsLow(stock)) {
      stock.lowNotified = false;
      healthCancelPurchase(stock.id);
    }
  }
  delete state.healthIntakes[key];
  delete state.intakes[key];
  healthReconcileShopping();
  save();
  render();
}

function healthIntakeHistory() {
  const rows = Object.entries(state.intakes ?? {}).filter(([,recorded])=>recorded).map(([key])=>{
    const legacy = healthStock(key.slice(11));
    return {key,...(state.healthIntakes?.[key] || {date:key.slice(0,10),name:legacy?.name || 'Препарат из прежней записи'})};
  }).filter(item=>plannerDateValid(item.date))
    .sort((a,b)=>(b.date+(b.time || '')).localeCompare(a.date+(a.time || '')));
  return `<details class="card health-history"><summary>История приёмов · ${rows.length}</summary>
    ${rows.length ? rows.map(item=>`<article class="health-record"><div class="health-heading">
      <strong>${safe(item.name)}</strong><small>${healthDateLabel(item.date)}${item.time?' · '+safe(item.time):''}</small></div>
      ${item.units ? '<p class="note">Отмечено '+safe(item.units)+' шт.</p>' : ''}
      ${state.healthIntakes?.[item.key] ? `<button class="subtle" data-health-undo="${safe(item.key)}">Отменить отметку</button>` : ''}
    </article>`).join('') : '<p class="note">Приёмы пока не отмечены.</p>'}
  </details>`;
}

async function healthExport(kind) {
  const records = healthRows();
  if (!records.length) return;
  const plugin = Capacitor.Plugins?.HealthDocuments;
  try {
    if (Capacitor.isNativePlatform() && plugin) {
      const payload = {title:'AMORI · Дневник здоровья',subtitle:'Журнал замеров · '+healthDateLabel(day()),
        headers:healthTableHeaders,rows:records.map(healthTableCells),filename:'AMORI-health-'+day()+'.pdf'};
      const result = await (kind==='pdf'?plugin.savePdf(payload):plugin.print(payload));
      if (result?.saved) notice('PDF сохранён');
      return;
    }
    const print = document.createElement('section');
    print.id = 'health-print-root';
    print.innerHTML = '<h1>AMORI · Дневник здоровья</h1>'+healthTable(records);
    document.body.append(print);
    window.addEventListener('afterprint',()=>print.remove(),{once:true});
    window.print();
  } catch {
    notice('Не удалось подготовить документ');
  }
}

function healthClick(event) {
  const button = event.target.closest('button');
  if (!button) return;
  const data = button.dataset;
  if (data.healthCalendarNote) {
    const note = state.healthNotes?.find(item=>item.id===data.healthCalendarNote);
    if (note) healthCalendarJump(note.date,note.id);
  } else if (data.healthSettings !== undefined) {
    healthPane = 'medication';
    healthSub = 'treatments';
    tab = 'health';
    render();
  } else if (data.healthPane) {
    healthPane = data.healthPane;
    render();
  } else if (data.healthSub) {
    healthSub = data.healthSub;
    render();
  } else if (data.healthDay || data.healthToday !== undefined) {
    healthDate = data.healthDay || day();
    healthMonth = healthDate.slice(0,7);
    render();
    $('#app [data-health-day="'+healthDate+'"]')?.focus({preventScroll:true});
  } else if (data.healthMonth) {
    const date = new Date((healthMonth || healthKey().slice(0,7))+'-01T12:00:00');
    date.setMonth(date.getMonth()+Number(data.healthMonth));
    healthMonth = routineDate(date).slice(0,7);
    render();
    $('#app [data-health-month="'+data.healthMonth+'"]')?.focus({preventScroll:true});
  } else if (data.healthTable !== undefined) {
    healthTableMode = !healthTableMode;
    render();
    $('#app [data-health-table]')?.focus({preventScroll:true});
  } else if (data.healthExport) healthExport(data.healthExport);
  else if (data.healthAdd) healthShow(data.healthAdd,{quick:data.healthQuick !== undefined},button);
  else if (data.healthEdit) {
    const entry = data.healthEdit==='measurement'
      ? healthRows().find(row=>row.index===Number(data.healthId))
      : healthCollection(data.healthEdit)?.find(item=>item.id===data.healthId);
    if (entry) healthShow(data.healthEdit,entry,button);
  } else if (data.healthClose !== undefined) healthClose();
  else if (data.healthDelete !== undefined) healthDelete();
  else if (data.healthTransfer) {
    const entry = healthCollection(data.healthTransfer)?.find(item=>item.id===data.healthId);
    if (entry) healthTransfer(data.healthTransfer,entry,button);
  } else if (data.healthTake) {
    const stock = healthStock(data.healthTake);
    if (stock) healthShow('intake',{stockId:stock.id,name:stock.name,units:1,key:day()+':health:stock:'+id()},button);
  } else if (data.healthTreatment) {
    const entry = state.healthTreatments.find(item=>item.id===data.healthTreatment);
    if (entry) healthShow('intake',{...entry,key:healthIntakeKey(entry,data.healthTime)},button);
  } else if (data.healthUndo) healthUndo(data.healthUndo);
  else if (data.healthMoreTime !== undefined) {
    const wrap = $('#health-times');
    const count = wrap.querySelectorAll('input').length;
    if (count < 12) wrap.insertAdjacentHTML('beforeend',healthInput('times','Время '+(count+1),'','type="time"'));
    if (count >= 11) button.disabled = true;
  } else if (data.healthStockPermission !== undefined) {
    LocalNotifications?.requestPermissions().then(result=>{
      if (result.display==='granted') {healthCheckStock();notice('Уведомления о покупке включены');}
      else notice('Разреши уведомления AMORI в настройках Android');
    }).catch(()=>notice('Не удалось запросить разрешение'));
  }
}

function healthChange(event) {
  const control = event.target;
  const data = control.dataset;
  if (data.healthStockSelect !== undefined) {
    const stock = healthStock(control.value);
    const fields = $('#health-linked-stock');
    fields.hidden = !control.value;
    fields.querySelector('[name=stock]').value = stock?.stock ?? 0;
    fields.querySelector('[name=threshold]').value = stock?.threshold ?? 2;
  } else if (data.healthItem) {
    const entry = state.healthDoctor?.find(note=>note.id===data.healthItem);
    const item = entry?.items[Number(data.index)];
    if (item) { item.done = control.checked; save(); }
  }
}

function installHealth() {
  document.addEventListener('click',healthClick);
  document.addEventListener('submit',healthSaveForm);
  document.addEventListener('change',healthChange);
  if (healthMigrate()) {
    healthReconcileShopping();
    save();
  }
  if (Capacitor.isNativePlatform() && LocalNotifications) {
    schedule({refreshMedication:true});
    healthCheckStock();
    document.addEventListener('visibilitychange',()=> {
      if (document.visibilityState==='visible') healthCheckStock();
    });
  }
}
