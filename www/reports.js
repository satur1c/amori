const reportDateFormat = new Intl.DateTimeFormat('ru', { day: 'numeric', month: 'long' });
const reportNumberFormat = new Intl.NumberFormat('ru', { maximumFractionDigits: 2 });
const reportISODate = /^\d{4}-\d{2}-\d{2}$/;

function reportDate(key) {
  return new Date(key + 'T12:00:00');
}

function reportPeriod(anchor, type) {
  const first = reportDate(anchor);
  if (type === 'month') first.setDate(1);
  else first.setDate(first.getDate() - (first.getDay() + 6) % 7);
  const last = new Date(first);
  if (type === 'month') last.setMonth(last.getMonth() + 1, 0);
  else last.setDate(last.getDate() + 6);
  return { first, last };
}

function reportDays(first, last) {
  const days = [];
  for (const date = new Date(first); date <= last; date.setDate(date.getDate() + 1)) {
    days.push(routineDate(date));
  }
  return days;
}

function reportNumber(value) {
  return value == null || String(value).trim() === '' || !Number.isFinite(Number(value)) ? null : Number(value);
}

function reportGroup(records, key) {
  const groups = new Map();
  for (const record of records) {
    const date = key(record);
    if (!reportISODate.test(date)) continue;
    if (!groups.has(date)) groups.set(date, []);
    groups.get(date).push(record);
  }
  return groups;
}

function reportLocalJournalDate(record) {
  if (reportISODate.test(record.date)) return record.date;
  const date = new Date(record.date);
  return Number.isNaN(date.getTime()) ? '' : routineDate(date);
}

function reportDailyRows(dates, { includeEvents = true } = {}) {
  const dateOfKey = ([key]) => key.slice(0, 10);
  const completions = reportGroup(Object.entries(state.completed ?? {}).filter(([, done]) => done), dateOfKey);
  const refusals = reportGroup(Object.entries(state.routineRefusals ?? {}).filter(([, entry]) => entry), dateOfKey);
  const intakes = reportGroup(Object.entries(state.intakes ?? {}).filter(([, done]) => done), dateOfKey);
  const measurements = reportGroup(state.measurements ?? [], row => row.date);
  const journal = reportGroup(state.journal ?? [], row => row.day || reportLocalJournalDate(row));
  const transactions = reportGroup(state.transactions ?? [], row => row.date);
  const meals = reportGroup(Object.entries(state.kitchen?.meals ?? {}).filter(([, checked]) => checked), dateOfKey);
  const housework = reportGroup(Object.entries(state.bath?.checks ?? {}).filter(([, checked]) => checked), dateOfKey);
  return dates.map(date => {
    const log = state.calendarLogs?.[date] ?? {};
    const readings = measurements.get(date) ?? [];
    const latest = field => readings.reduce((value, row) =>
      row[field] != null && String(row[field]).trim() !== '' ? row[field] : value, null);
    const complete = completions.get(date) ?? [];
    const refused = refusals.get(date) ?? [];
    return {
      date, complete, refused, skipped: routineDayBlocks().filter(block => routineSkipped(block.id, date)),
      housework: housework.get(date)?.length ?? 0,
      meals: (meals.get(date) ?? []).map(([key]) => key.slice(10)),
      steps: reportNumber(log.steps ?? latest('steps')),
      sleep: reportNumber(log.sleep ?? latest('sleep')),
      weather: String(log.weather || latest('weather') || '').trim(),
      mood: String(log.mood || latest('well') || '').trim(),
      symptoms: readings.filter(row => row.symptoms).map(row => row.symptoms),
      measurements: readings.length,
      pulse: reportNumber(latest('pulse')),
      systolic: reportNumber(latest('sys')),
      diastolic: reportNumber(latest('dia')),
      temperature: reportNumber(latest('temp')),
      oxygen: reportNumber(latest('spo2')),
      glucose: reportNumber(latest('glucose')),
      respiration: reportNumber(latest('respiration')),
      weight: reportNumber(latest('weight')),
      pain: reportNumber(latest('pain')),
      intakes: intakes.get(date)?.length ?? 0,
      transactions: transactions.get(date) ?? [],
      events: includeEvents ? [...(state.events ?? []).filter(event => calendarEventOccurs(event, date)),...healthCalendarNotes(date)] : [],
      journal: journal.get(date)?.length ?? 0,
    };
  });
}

function reportSum(rows, value) {
  return rows.reduce((total,row) => total + (value(row) ?? 0), 0);
}

function reportAverage(rows, value) {
  const values = rows.map(value).filter(number => number != null);
  return values.length ? values.reduce((total,number) => total + number, 0) / values.length : null;
}

function reportFormat(value, unit = '') {
  return value == null ? '—' : reportNumberFormat.format(value) + (unit ? ' ' + unit : '');
}

function reportBreakdown(rows, value) {
  const counts = new Map();
  for (const row of rows) {
    const label = value(row);
    if (label) counts.set(label, 1 + (counts.get(label) ?? 0));
  }
  return [...counts].sort((a,b) => b[1] - a[1]);
}

function reportFinance(rows) {
  const totals = new Map();
  for (const row of rows) for (const entry of row.transactions) {
    if (!entry.paid || !['income','expense'].includes(entry.kind)) continue;
    const currency = entry.currency || state.currency || '€';
    if (!totals.has(currency)) totals.set(currency, { income: 0, expense: 0 });
    totals.get(currency)[entry.kind] += reportNumber(entry.amount) ?? 0;
  }
  return [...totals].map(([currency,value]) => [
    'Поступления · ' + currency, reportFormat(value.income, currency),
    'Расходы · ' + currency, reportFormat(value.expense, currency),
  ]).flatMap(([incomeLabel,income,expenseLabel,expense]) => [[incomeLabel,income],[expenseLabel,expense]]);
}

const reportSections = {
  tasks: { title: 'Дела', charts: [
    ['Выполнено', row => row.complete.length], ['Отказы', row => row.refused.length],
    ['Пропущенные блоки', row => row.skipped.length], ['Шаги ухода и уборки', row => row.housework],
  ] },
  steps: { title: 'Активность', charts: [['Шаги', row => row.steps, 'шаг.']] },
  meals: { title: 'Питание', charts: [['Отмеченные приёмы пищи', row => row.meals.length]] },
  sleep: { title: 'Сон', charts: [['Сон', row => row.sleep, 'ч']] },
  mood: { title: 'Самочувствие', labels: row => row.mood },
  weather: { title: 'Погода', labels: row => row.weather },
  health: { title: 'Измерения', charts: [
    ['Записи', row => row.measurements], ['Пульс', row => row.pulse, 'уд/мин'],
    ['Верхнее давление', row => row.systolic, 'мм рт. ст.'], ['Нижнее давление', row => row.diastolic, 'мм рт. ст.'],
    ['Температура', row => row.temperature, '°C'],
    ['Сатурация SpO₂', row => row.oxygen, '%'], ['Глюкоза', row => row.glucose, 'ммоль/л'],
    ['Частота дыхания', row => row.respiration, 'вдохов/мин'], ['Вес', row => row.weight, 'кг'],
    ['Боль', row => row.pain, '/10'],
  ] },
  medication: { title: 'Лекарства', charts: [['Отмеченные приёмы', row => row.intakes]] },
  finance: { title: 'Финансы', charts: [
    ['Проведено', row => row.transactions.filter(entry => entry.paid).length],
    ['Ожидается', row => row.transactions.filter(entry => !entry.paid).length],
  ] },
  events: { title: 'События', charts: [['Запланировано', row => row.events.length]] },
  journal: { title: 'Дневник', charts: [['Записи', row => row.journal]] },
};
const reportColors = ['#c4a4e0','#e4a5bc','#9dc5c0','#e6c594','#a7addc','#d2a4c9'];
let reportView;
let reportNativeBanner = '';
let reportSyncChain = Promise.resolve();

function reportButtons() {
  return `<div class="report-calendar-actions">
    <button class="choice" data-report-open="week">${galaxyIcon('star')}<span>Итоги недели</span></button>
    <button class="choice" data-report-open="month">${galaxyIcon('calendar')}<span>Итоги месяца</span></button>
  </div>`;
}

function reportSummary(items) {
  return `<dl class="report-totals">${items.map(([label,value]) =>
    `<div><dt>${safe(label)}</dt><dd>${safe(value)}</dd></div>`).join('')}</dl>`;
}

function reportSectionSummary(rows, section) {
  const totals = (label, getter) => [label, reportFormat(reportSum(rows,getter))];
  const average = (label, getter, unit) => [label, reportFormat(reportAverage(rows,getter),unit)];
  switch (section) {
    case 'steps': return [['Всего шагов', rows.some(row => row.steps != null) ? reportFormat(reportSum(rows,row => row.steps)) : '—'], average('В день с записью',row => row.steps,'шаг.')];
    case 'sleep': return [average('В среднем за ночь',row => row.sleep,'ч'),totals('Дней с записью',row => Number(row.sleep != null))];
    case 'health': return [totals('Измерения',row => row.measurements),average('Средний пульс',row => row.pulse,'уд/мин'),average('Средняя температура',row => row.temperature,'°C')];
    case 'finance': return [
      totals('Проведено',row => row.transactions.filter(entry => entry.paid).length),
      totals('Ожидается',row => row.transactions.filter(entry => !entry.paid).length),
      ...reportFinance(rows),
    ];
    case 'weather':
    case 'mood': return reportBreakdown(rows,reportSections[section].labels).map(([label,count]) => [label,reportFormat(count,'дн.')]);
    default: return reportSections[section].charts.map(([label,getter]) => totals(label,getter));
  }
}

function reportChart(rows, section, metric) {
  const series = section.labels;
  const [label, value, unit] = section.charts?.[metric] ?? [section.title, series, ''];
  const numbers = series ? [] : rows.map(value).filter(number => number != null);
  const min = series ? 0 : Math.min(0,...numbers);
  const max = series ? 1 : Math.max(1,...numbers);
  const colors = new Map(series ? reportBreakdown(rows,series).map(([name],index) => [name,reportColors[index % reportColors.length]]) : []);
  const today = day();
  const columns = rows.map((row,index) => {
    const future = row.date > today;
    const item = future ? null : value(row);
    const present = item != null && item !== '';
    const display = future ? 'будущий день' : !present ? 'нет записи' : series ? item : reportFormat(item,unit);
    const height = series ? 78 : !present ? 0 : 6 + 94 * (item - min) / (max - min);
    const name = reportDateFormat.format(reportDate(row.date));
    const tick = rows.length > 7 ? row.date.slice(-2) : ['Пн','Вт','Ср','Чт','Пт','Сб','Вс'][index];
    return `<button class="report-column" data-report-day="${row.date}" aria-label="${safe(name+', '+label+', '+display)}"
      aria-pressed="${row.date === reportView.day}" ${future ? 'disabled' : ''}>
      <span class="report-track"><span class="report-bar ${present ? '' : 'report-bar-empty'}"
        style="--column-height:${height}%;--column-color:${series ? colors.get(item) ?? 'var(--line)' : 'var(--accent)'}"></span></span>
      <span class="report-tick">${tick}</span>
    </button>`;
  }).join('');
  return `<div class="report-chart ${rows.length > 7 ? 'report-chart-month' : ''}" aria-label="${safe(label)} по дням">${columns}</div>
    ${series && colors.size ? `<div class="report-legend">${[...colors].map(([name,color]) =>
      `<span><i style="background:${color}"></i>${safe(name)}</span>`).join('')}</div>` : ''}`;
}

function reportDailyDetails(row, section) {
  if (!row) return '';
  const taskNames = new Map(state.tasks.map(task => [task.id,task.title]));
  let items;
  switch (section) {
    case 'tasks':
      items = [
        ...row.complete.map(([key]) => 'Выполнено · ' + (taskNames.get(key.slice(11)) || 'Дело из истории')),
        ...row.refused.map(([,entry]) => 'Отказ · ' + (entry.title || 'Дело из истории')),
        ...row.skipped.map(block => 'Пропущен блок · ' + block.label),
        ...(row.housework ? ['Шаги ухода и уборки · ' + row.housework] : []),
      ];
      break;
    case 'mood': items = row.mood ? [row.mood] : []; break;
    case 'weather': items = row.weather ? [row.weather] : []; break;
    case 'steps': items = row.steps == null ? [] : [reportFormat(row.steps,'шаг.')]; break;
    case 'meals': items = row.meals; break;
    case 'sleep': items = row.sleep == null ? [] : [reportFormat(row.sleep,'ч')]; break;
    case 'health':
      items = [
        row.measurements ? 'Записей измерений · ' + row.measurements : '',
        row.pulse == null ? '' : 'Пульс · ' + reportFormat(row.pulse,'уд/мин'),
        row.systolic != null && row.diastolic != null ? 'Давление · '+row.systolic+'/'+row.diastolic+' мм рт. ст.' : '',
        row.temperature == null ? '' : 'Температура · ' + reportFormat(row.temperature,'°C'),
        row.oxygen == null ? '' : 'Сатурация SpO₂ · ' + reportFormat(row.oxygen,'%'),
        row.glucose == null ? '' : 'Глюкоза · ' + reportFormat(row.glucose,'ммоль/л'),
        row.respiration == null ? '' : 'Частота дыхания · ' + reportFormat(row.respiration,'вдохов/мин'),
        row.weight == null ? '' : 'Вес · ' + reportFormat(row.weight,'кг'),
        row.pain == null ? '' : 'Боль · ' + reportFormat(row.pain,'/10'),
        ...row.symptoms.map(text => 'Симптомы · ' + text),
      ].filter(Boolean);
      break;
    case 'finance': items = row.transactions.map(entry =>
      `${entry.title || 'Операция'} · ${reportFormat(reportNumber(entry.amount),entry.currency || state.currency || '€')} · ${entry.paid ? 'проведено' : 'ожидается'}`); break;
    case 'events': items = row.events.map(event => (event.time ? event.time+' · ' : '') + (event.title || 'Событие')); break;
    case 'medication': items = row.intakes ? ['Отмечено приёмов · ' + row.intakes] : []; break;
    case 'journal': items = row.journal ? ['Записей · ' + row.journal] : []; break;
  }
  return `<div class="report-day-details"><h3>${reportDateFormat.format(reportDate(row.date))}</h3>
    ${items.length ? '<ul>'+items.map(item => '<li>'+safe(item)+'</li>').join('')+'</ul>' : '<p class="note">Записей за этот день пока нет.</p>'}
  </div>`;
}

function reportHasRecord(row) {
  return row.complete.length || row.refused.length || row.skipped.length || row.housework || row.meals.length ||
    row.steps != null || row.sleep != null || row.weather || row.mood || row.measurements ||
    row.intakes || row.transactions.length || row.journal;
}

function reportRender() {
  const dialog = $('#calendar-report');
  if (!dialog || !reportView) return;
  const period = reportPeriod(reportView.anchor,reportView.type);
  const dates = reportDays(period.first,period.last);
  const rows = reportDailyRows(dates);
  const past = rows.filter(row => row.date <= day());
  const section = reportSections[reportView.section];
  const daysRecorded = past.filter(reportHasRecord).length;
  const done = reportSum(past,row => row.complete.length);
  const highlights = [['Дела выполнены',reportFormat(done)],['Дней с записями',reportFormat(daysRecorded)]];
  if (past.some(row => row.steps != null)) highlights.push(['Шаги',reportFormat(reportSum(past,row => row.steps))]);
  if (past.some(row => row.journal)) highlights.push(['Записи в дневнике',reportFormat(reportSum(past,row => row.journal))]);
  const periodLabel = reportView.type === 'month'
    ? period.first.toLocaleDateString('ru',{month:'long',year:'numeric'})
    : reportDateFormat.format(period.first) + ' — ' + reportDateFormat.format(period.last) + ' ' + period.last.getFullYear();
  const active = past.find(row => row.date === reportView.day);
  const summary = reportSectionSummary(past,reportView.section);
  dialog.innerHTML = `<header class="report-toolbar">
    <button class="secondary" data-report-back aria-label="Закрыть отчёт">‹ Календарь</button>
    <div class="report-arrows">
      <button class="secondary" data-report-shift="-1" aria-label="Предыдущий период">‹</button>
      <button class="secondary" data-report-shift="1" aria-label="Следующий период" ${routineDate(period.last) >= day() ? 'disabled' : ''}>›</button>
    </div>
  </header>
  <div class="report-hero">
    <p class="report-period">${safe(periodLabel)}</p>
    <h2 id="report-title">${reportView.type === 'week' ? 'Итоги недели' : 'Итоги месяца'}</h2>
    ${reportSummary(highlights)}
  </div>
  <div class="report-sections" role="group" aria-label="Разделы статистики">
    ${Object.entries(reportSections).map(([key,item]) => `<button class="choice ${key === reportView.section ? 'picked' : ''}"
      data-report-section="${key}" aria-pressed="${key === reportView.section}">${item.title}</button>`).join('')}
  </div>
  <section class="card report-panel">
    <div class="report-panel-heading"><h3>${section.title}</h3>
      ${section.charts?.length > 1 ? `<select aria-label="Показатель диаграммы" data-report-metric>${section.charts.map(([name],i) =>
        `<option value="${i}" ${i === reportView.metric ? 'selected' : ''}>${name}</option>`).join('')}</select>` : ''}
    </div>
    ${summary.length ? reportSummary(summary) : '<p class="note">Записей за этот период пока нет.</p>'}
    ${reportChart(rows,section,reportView.metric)}
    ${reportDailyDetails(active,reportView.section)}
  </section>
  ${reportView.type === 'week' ? reportNotificationSettings() : ''}`;
  if (reportView.section) {
    const current = dialog.querySelector('[data-report-section][aria-pressed=true]');
    const tabs = current.parentElement;
    if (current.offsetLeft >= tabs.scrollLeft + tabs.clientWidth || current.offsetLeft < tabs.scrollLeft) tabs.scrollLeft = current.offsetLeft;
  }
  const chart = dialog.querySelector('.report-chart-month');
  const currentDay = chart?.querySelector('[aria-pressed=true]');
  if (currentDay) chart.scrollLeft = currentDay.offsetLeft - chart.clientWidth / 2 + currentDay.clientWidth / 2;
}

function reportOpen(type, anchor, origin = null) {
  if (!['week','month'].includes(type)) return;
  if (!reportISODate.test(anchor) || Number.isNaN(reportDate(anchor).getTime())) anchor = day();
  if (anchor > day()) anchor = day();
  reportView = { type, anchor, day: anchor, section: 'tasks', metric: 0, origin };
  let dialog = $('#calendar-report');
  if (dialog && !dialog.open) {
    dialog.remove();
    dialog = null;
  }
  if (!dialog) {
    dialog = document.createElement('dialog');
    dialog.id = 'calendar-report';
    dialog.className = 'report-dialog';
    dialog.setAttribute('aria-labelledby','report-title');
    dialog.addEventListener('close', () => {
      if ($('#calendar-report') !== dialog || dialog.open) return;
      if (reportView?.origin?.isConnected) reportView.origin.focus();
      reportView = null;
      dialog.remove();
    });
    document.body.append(dialog);
  }
  const firstOpen = !dialog.open;
  if (firstOpen) dialog.showModal();
  reportRender();
  if (firstOpen) dialog.querySelector('[data-report-back]').focus();
  if (type === 'week') refreshReportNotification();
}

function reportInteraction(event) {
  const button = event.target.closest('button');
  if (!button) return;
  const d = button.dataset;
  if (d.reportOpen) return reportOpen(d.reportOpen,selectedDate,button);
  if (!reportView || !button.closest('#calendar-report')) return;
  if (d.reportBack !== undefined) return $('#calendar-report').close();
  if (d.reportNotification !== undefined) return toggleReportNotification();
  if (d.reportExact !== undefined) return reportNative()?.openExactSettings().catch(() => notice('Не удалось открыть настройки Android'));
  if (d.reportShift) {
    const date = reportPeriod(reportView.anchor,reportView.type).first;
    if (reportView.type === 'month') date.setMonth(date.getMonth()+Number(d.reportShift));
    else date.setDate(date.getDate()+Number(d.reportShift)*7);
    reportView.anchor = routineDate(date);
    reportView.day = reportView.anchor;
  } else if (d.reportSection) {
    reportView.section = d.reportSection;
    reportView.metric = 0;
  } else if (d.reportDay) reportView.day = d.reportDay;
  else return;
  reportRender();
  const target = d.reportShift ? '[data-report-shift="'+d.reportShift+'"]' :
    d.reportSection ? '[data-report-section="'+d.reportSection+'"]' : '[data-report-day="'+d.reportDay+'"]';
  ($('#calendar-report '+target+':not(:disabled)') || $('#calendar-report [data-report-back]'))?.focus({ preventScroll: true });
}

function reportNative() {
  if (!Capacitor.isNativePlatform()) return null;
  return Capacitor.Plugins?.WeeklyHighlights;
}

function reportNotificationSettings() {
  if (!reportNative()) return '';
  const line = reportNativeBanner || '<p class="note">Воскресенье, 15:00</p>';
  return `<section class="card report-notifications"><h3>Воскресный итог</h3>${line}</section>`;
}

async function refreshReportNotification() {
  const plugin = reportNative();
  if (!plugin || !reportView) return;
  try {
    const status = await plugin.status();
    const enabled = state.settings.weeklyHighlights !== false;
    reportNativeBanner = `<p class="note">Каждое воскресенье в 15:00 по времени телефона.</p>
      <button class="secondary" data-report-notification>${enabled && status.notifications ? 'Выключить уведомление' : 'Включить уведомление'}</button>
      ${enabled && status.notifications && !status.exact ? '<p class="note">Android может доставить итог позже.</p><button class="subtle" data-report-exact>Разрешить точное время</button>' : ''}`;
    const section = $('#calendar-report .report-notifications');
    if (section) section.innerHTML = '<h3>Воскресный итог</h3>'+reportNativeBanner;
  } catch {
    notice('Не удалось проверить уведомление');
  }
}

async function toggleReportNotification() {
  const plugin = reportNative();
  if (!plugin) return;
  try {
    const status = await plugin.status();
    if (state.settings.weeklyHighlights !== false && status.notifications) {
      state.settings.weeklyHighlights = false;
    } else {
      const permission = await LocalNotifications.requestPermissions();
      if (permission.display !== 'granted') return notice('Разреши уведомления AMORI в настройках Android');
      state.settings.weeklyHighlights = true;
    }
    save();
    await reportSyncChain;
    await refreshReportNotification();
  } catch {
    notice('Не удалось изменить уведомление');
  }
}

function reportSync() {
  const plugin = reportNative();
  if (!plugin) return;
  const today = reportDate(day());
  const first = new Date(today);
  first.setDate(first.getDate()-13);
  const daily = Object.fromEntries(reportDailyRows(reportDays(first,today),{includeEvents:false}).filter(reportHasRecord)
    .map(row => [row.date,{ completed: row.complete.length, journals: row.journal, steps: row.steps }]));
  const enabled = !!state.redesignOnboarded && state.settings.weeklyHighlights !== false;
  reportSyncChain = reportSyncChain.catch(() => {}).then(() => plugin.sync({enabled,daily}));
  reportSyncChain.catch(error => console.error('AMORI weekly highlights:',error));
}

function installReports() {
  document.addEventListener('click',reportInteraction);
  document.addEventListener('change',event => {
    if (!event.target.matches('[data-report-metric]') || !reportView) return;
    reportView.metric = Number(event.target.value);
    reportRender();
    $('#calendar-report [data-report-metric]')?.focus({preventScroll:true});
  });
  const plugin = reportNative();
  if (!plugin) return;
  const openWeeklyReport = event => {
    if (!plannerUnlocked()) return;
    guidedId = '';
    modal = '';
    tab = 'calendar';
    selectedDate = event.sunday <= day() ? event.sunday : day();
    render();
    reportOpen('week',selectedDate);
  };
  Promise.resolve()
    .then(() => plugin.addListener('weeklyReport',openWeeklyReport))
    .catch(error => console.error('AMORI weekly highlights:',error));
  document.addEventListener('visibilitychange',() => {
    if (document.visibilityState === 'visible') refreshReportNotification();
  });
  Promise.resolve().then(reportSync).catch(error => console.error('AMORI weekly highlights:',error));
}
