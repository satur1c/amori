const financeCurrencies = {RUB:'₽',EUR:'€',USD:'$',UAH:'₴',KZT:'₸',GBP:'£',BYN:'BYN',PLN:'PLN',
  CHF:'CHF',CAD:'CAD',GEL:'GEL',AMD:'AMD',TRY:'TRY',CNY:'CNY',AED:'AED'};
const financeCurrencyAliases = {руб:'RUB',рубль:'RUB',евро:'EUR',грн:'UAH',тенге:'KZT'};
const financeKinds = {income:'Доход',expense:'Расход'};
const financePanes = {overview:'Обзор',operations:'Операции',debts:'Долги',forecast:'Прогноз'};
const financeRepeatLabels = {none:'Без повтора',weekly:'Каждую неделю',monthly:'Каждый месяц'};
const financeDefaultCategories = {
  income:['Зарплата','Подработка','Подарки','Другое'],
  expense:['Продукты','Дом','Транспорт','Здоровье','Связь','Развлечения','Долги','Другое'],
};
const financeDayFormat = new Intl.DateTimeFormat('ru',{day:'numeric',month:'short'});
const financeMonthFormat = new Intl.DateTimeFormat('ru',{month:'short',year:'numeric'});
const financeReceiptTypes = ['image/jpeg','image/png','image/webp','application/pdf'];
const financeFileLimit = 8*1024*1024;
const financeBackupLimit = 64*1024*1024;
let financePane = 'overview', financeFilter = 'all', financeMonth = '', financeHorizon = 30;
let financeDialog, financeDraft, financeDb, financeDayFilter;

function financeCurrency(value) {
  const cleaned = String(value ?? '').trim();
  const alias = cleaned.toLocaleLowerCase('ru').replace(/\.$/,'');
  return Object.keys(financeCurrencies).find(code=>financeCurrencies[code]===cleaned) ||
    (Object.hasOwn(financeCurrencyAliases,alias) ? financeCurrencyAliases[alias] : '') ||
    (/^[a-z]{3}$/i.test(cleaned) ? cleaned.toUpperCase() : 'RUB');
}

function financeCurrencyOptions() {
  const ledger = financeLedger();
  return [...new Set([...Object.keys(financeCurrencies),ledger.currency,...Object.keys(ledger.openings),
    ...state.transactions.map(financeTxnCurrency)])];
}

function financeCurrencySymbol(code) { return financeCurrencies[code] || code; }

function financeMinor(value) {
  const cleaned = String(value ?? '').replace(/\s/g,'').replace(',','.');
  if (!/^-?\d+(?:\.\d{1,2})?$/.test(cleaned)) return null;
  const amount = Math.round(Number(cleaned)*100);
  return Number.isSafeInteger(amount) && Math.abs(amount) <= 1e13 ? amount : null;
}

function financeLedger() {
  if (state.finance?.version === 1) return state.finance;
  const rows = state.transactions ?? [];
  const legacyCurrency = financeCurrency(state.currency || (rows.length || state.balance ? '€' : '₽'));
  const processed = rows.map(row => {
    const code = financeCurrency(row.currencyCode || row.currency || legacyCurrency);
    return {...row,id:row.id || id(),currencyCode:code,currency:financeCurrencySymbol(code),paid:!!row.paid};
  });
  state.transactions = processed;
  state.finance = {
    version:1,currency:legacyCurrency,debts:[],budgets:{},
    openings:{[legacyCurrency]:(financeMinor(Number(state.balance || 0).toFixed(2)) ?? 0)-financeNet(processed,legacyCurrency)},
  };
  return state.finance;
}

function financeTxnCurrency(row) { return financeCurrency(row.currencyCode || row.currency); }
function financeAmount(row) { return financeMinor(row.amount) ?? 0; }
function financeSigned(row) { return (row.kind === 'income' ? 1 : -1)*financeAmount(row); }
function financeNet(rows,code) {
  return rows.filter(row => row.paid && financeTxnCurrency(row) === code && Object.hasOwn(financeKinds,row.kind))
    .reduce((sum,row) => sum+financeSigned(row),0);
}
function financeBalance(code = financeLedger().currency) {
  return (financeLedger().openings[code] ?? 0)+financeNet(state.transactions,code);
}
function financeMoney(amount,code = financeLedger().currency) {
  return new Intl.NumberFormat('ru',{style:'currency',currency:code,minimumFractionDigits:amount%100 ? 2 : 0,
    maximumFractionDigits:2}).format(amount/100);
}
function financeInputMoney(amount) { return amount == null ? '' : String(amount/100).replace('.',','); }
function financeDateLabel(key) {
  return plannerDateValid(key) ? financeDayFormat.format(new Date(key+'T12:00:00')) : 'Без даты';
}
function financeDateMove(key,days) {
  const date = new Date(key+'T12:00:00');
  date.setDate(date.getDate()+days);
  return routineDate(date);
}
function financeNext(row) {
  if (!plannerDateValid(row.date)) return '';
  if (row.repeat === 'weekly') return financeDateMove(row.date,7);
  if (row.repeat !== 'monthly') return '';
  const next = new Date(row.date+'T12:00:00');
  const anchor = Math.min(31,Math.max(1,Number(row.anchorDay) || next.getDate()));
  next.setMonth(next.getMonth()+1,1);
  const last = new Date(next.getFullYear(),next.getMonth()+1,0).getDate();
  next.setDate(Math.min(anchor,last));
  return routineDate(next);
}
function financeDebt(id) { return financeLedger().debts.find(debt => debt.id === id); }
function financeDebtKind(debt) { return debt.direction === 'lent' ? 'income' : 'expense'; }
function financeDebtPaid(debt,excluded = '') {
  return state.transactions.filter(row => row.paid && row.debtId === debt.id && row.id !== excluded &&
    financeTxnCurrency(row) === debt.currency && row.kind === financeDebtKind(debt))
    .reduce((sum,row) => sum+financeAmount(row),0);
}
function financeDebtLeft(debt,excluded = '') {
  return Math.max(0,debt.principal-financeDebtPaid(debt,excluded));
}
function financeRows(key) {
  const code = financeLedger().currency;
  return state.transactions.filter(row => (key ? row.date===key : financeTxnCurrency(row)===code) && Object.hasOwn(financeKinds,row.kind))
    .sort((a,b) => String(b.date).localeCompare(String(a.date)) || String(b.created).localeCompare(String(a.created)));
}

function financeProjection(horizon = financeHorizon) {
  const start = day();
  const end = financeDateMove(start,horizon-1);
  const remaining = new Map(financeLedger().debts.filter(debt => debt.currency === financeLedger().currency)
    .map(debt => [debt.id,financeDebtLeft(debt)]));
  const planned = financeRows().filter(row => !row.paid && plannerDateValid(row.date));
  const events = [];
  for (const row of planned) {
    let next = row.date;
    const recurring = row.repeat === 'weekly' || row.repeat === 'monthly';
    if (next < start) {
      // Keep one overdue payment visible. Earlier missed repeats are not silently multiplied.
      events.push({date:start,title:row.title,amount:financeSigned(row),debtId:row.debtId,late:true});
      if (recurring) {
        const previous = new Date(start+'T12:00:00');
        if (row.repeat === 'weekly') {
          const delta = Math.round((Date.parse(start+'T00:00:00Z')-Date.parse(next+'T00:00:00Z'))/86400000);
          next = financeDateMove(next,Math.ceil(delta/7)*7);
        } else {
          const anchor = Number(row.anchorDay) || Number(row.date.slice(8));
          previous.setDate(Math.min(anchor,new Date(previous.getFullYear(),previous.getMonth()+1,0).getDate()));
          next = routineDate(previous);
          if (next < start) next = financeNext({...row,date:next});
        }
      } else next = '';
    }
    while (next && next <= end) {
      events.push({date:next,title:row.title,amount:financeSigned(row),debtId:row.debtId});
      next = recurring ? financeNext({...row,date:next}) : '';
    }
  }
  events.sort((a,b) => a.date.localeCompare(b.date));
  const combined = [];
  for (const event of events) {
    if (event.debtId) {
      const left = remaining.get(event.debtId) || 0;
      const amount = Math.min(left,Math.abs(event.amount));
      if (!amount) continue;
      remaining.set(event.debtId,left-amount);
      event.amount = Math.sign(event.amount)*amount;
    }
    combined.push(event);
  }
  for (const debt of financeLedger().debts) {
    const amount = remaining.get(debt.id);
    if (!amount || !plannerDateValid(debt.due) || debt.due > end) continue;
    combined.push({date:debt.due < start ? start : debt.due,title:debt.title,amount:(debt.direction === 'lent' ? 1 : -1)*amount,
      late:debt.due < start,debt:true});
  }
  combined.sort((a,b) => a.date.localeCompare(b.date));
  const initial = financeBalance();
  let balance = initial;
  let gap = initial < 0 ? start : '';
  let income = 0;
  let expense = 0;
  const days = [];
  for (let offset=0,index=0; offset<horizon; offset++) {
    const date = financeDateMove(start,offset);
    while (index < combined.length && combined[index].date === date) {
      const entry = combined[index++];
      balance += entry.amount;
      if (entry.amount > 0) income += entry.amount;
      else expense -= entry.amount;
    }
    if (!gap && balance < 0) gap = date;
    days.push({date,balance});
  }
  return {initial,end,balance,income,expense,gap,days,events:combined};
}

function financeMonthRows() {
  const month = financeMonth || day().slice(0,7);
  return financeRows().filter(row => row.paid && row.date?.slice(0,7) === month);
}

function financeTotals(rows) {
  return rows.reduce((totals,row) => {
    totals[row.kind] += financeAmount(row);
    return totals;
  },{income:0,expense:0});
}

function financeView() {
  const ledger = financeLedger();
  return `<section class="finance-workspace" aria-label="Финансы">
    <div class="finance-heading"><h1>Финансы</h1>
      <label class="finance-currency"><span class="finance-sr">Валюта</span><select data-finance-currency>${financeCurrencyOptions().map(code =>
        `<option value="${code}" ${ledger.currency === code ? 'selected' : ''}>${code}${financeCurrencySymbol(code)===code?'':' '+financeCurrencySymbol(code)}</option>`).join('')}</select></label></div>
    <div class="finance-tabs" role="group" aria-label="Разделы финансов">${Object.entries(financePanes).map(([key,title]) =>
      `<button class="choice ${financePane === key ? 'picked' : ''}" data-finance-pane="${key}" aria-pressed="${financePane === key}">${title}</button>`).join('')}</div>
    ${financePane === 'overview' ? financeOverview() : financePane === 'operations' ? financeOperations()
      : financePane === 'debts' ? financeDebts() : financeForecast()}
  </section>`;
}

function financeOverview() {
  const balance = financeBalance();
  const data = financeTotals(financeMonthRows());
  const debtTotals = financeLedger().debts.filter(debt => debt.currency === financeLedger().currency)
    .reduce((totals,debt) => ({...totals,[debt.direction]:totals[debt.direction]+financeDebtLeft(debt)}),{owed:0,lent:0});
  return `<section class="finance-balance">
    <p>Доступный баланс</p><strong class="finance-balance-amount" data-finance-balance-value>${financeMoney(balance)}</strong>
    <button class="finance-balance-edit" data-finance-balance>Уточнить баланс</button>
    <div class="finance-quick">
      <button class="finance-quick-primary" data-finance-add="expense">${icon('plus')} Расход</button>
      <button data-finance-add="income">${icon('plus')} Доход</button>
      <button data-finance-add="planned">${icon('calendar')} План</button>
    </div>
  </section>
  <section class="card finance-panel">${financeMonthHeading('Итоги месяца')}
    <div class="finance-totals">
      <div><small>Поступило</small><strong class="finance-positive">${financeMoney(data.income)}</strong></div>
      <div><small>Потрачено</small><strong>${financeMoney(data.expense)}</strong></div>
    </div>${financeBreakdown()}
  </section>
  <section class="card finance-panel"><div class="finance-heading"><h2>Последние операции</h2>
    <button class="subtle" data-finance-pane="operations">Все операции</button></div>
    ${financeOperationList(financeRows().slice(0,5))}</section>
  <section class="card finance-panel"><div class="finance-heading"><h2>Долги</h2>
    <button class="subtle" data-finance-pane="debts">Открыть долги</button></div>
    <div class="finance-totals"><div><small>Я должна</small><strong>${financeMoney(debtTotals.owed)}</strong></div>
      <div><small>Мне должны</small><strong>${financeMoney(debtTotals.lent)}</strong></div></div></section>`;
}

function financeMonthHeading(title) {
  const month = financeMonth || day().slice(0,7);
  const label = financeMonthFormat.format(new Date(month+'-01T12:00:00')).replace(/ г\.$/,'');
  return `<div class="finance-heading finance-month-heading"><h2>${title}</h2>
    <label class="finance-month"><span aria-hidden="true">${label}</span>${icon('calendar')}
      <input type="month" data-finance-month aria-label="Месяц отчёта" value="${month}"></label></div>`;
}

function financeBreakdown() {
  const expenses = financeMonthRows().filter(row => row.kind === 'expense');
  const amounts = new Map();
  for (const row of expenses) {
    const category = row.category || 'Другое';
    amounts.set(category,(amounts.get(category) ?? 0)+financeAmount(row));
  }
  const limits = financeLedger().budgets[financeLedger().currency] ?? {};
  for (const category of Object.keys(limits)) if (!amounts.has(category)) amounts.set(category,0);
  const rows = [...amounts.entries()].sort((a,b) => b[1]-a[1]);
  const max = rows.reduce((total,row) => Math.max(total,row[1]),1);
  return `<div class="finance-heading finance-budget-heading"><h3>Расходы по категориям</h3>
    <button class="subtle" data-finance-budget>Лимиты</button></div>
    ${rows.length ? `<ul class="finance-breakdown">${rows.map(([category,amount]) => {
      const limit = limits[category] || 0;
      const ratio = Math.min(100,Math.round(100*amount/(limit || max)));
      return `<li><div><span>${safe(category)}</span><strong>${financeMoney(amount)}${limit ? ' / '+financeMoney(limit) : ''}</strong></div>
        <div class="finance-meter ${limit && amount > limit ? 'finance-over' : ''}" role="img"
          aria-label="${limit ? ratio+'% лимита' : 'Объём расходов'}"><span style="width:${ratio}%"></span></div></li>`;
    }).join('')}</ul>` : '<p class="note">За выбранный месяц расходов пока нет.</p>'}`;
}

function financeOperationList(rows) {
  if (!rows.length) return '<p class="note">Операций пока нет.</p>';
  return `<ul class="finance-operations">${rows.map(row => {
    const debt = row.debtId ? financeDebt(row.debtId) : null;
    return `<li><button data-finance-row="${safe(row.id)}" class="finance-operation">
      <span class="finance-op-icon ${row.kind === 'income' ? 'finance-positive' : ''}" aria-hidden="true">${row.kind === 'income' ? '↓' : '↑'}</span>
      <span class="finance-op-label"><strong>${safe(row.title)}</strong><small>${safe(debt?.title || row.category || 'Другое')} ·
        ${financeDateLabel(row.date)}${row.receipt ? ' · чек' : ''}</small></span>
      <span class="finance-op-value"><strong class="${row.kind === 'income' && row.paid ? 'finance-positive' : ''}">
        ${row.kind === 'income' ? '+' : '−'}${financeMoney(financeAmount(row),financeTxnCurrency(row))}</strong>
        <small>${row.paid ? 'Проведено' : row.repeat && row.repeat !== 'none' ? financeRepeatLabels[row.repeat] : 'По плану'}</small></span>
    </button></li>`;
  }).join('')}</ul>`;
}

function financeOperations() {
  const filters = {all:'Все',expense:'Расходы',income:'Доходы',planned:'План',receipt:'С чеком'};
  const rows = financeRows(financeDayFilter).filter(row => financeFilter === 'all' || financeFilter === row.kind ||
    (financeFilter === 'planned' && !row.paid) || (financeFilter === 'receipt' && row.receipt));
  return `<section class="card finance-panel"><div class="finance-heading"><h2>Операции</h2>
    <button class="primary" data-finance-add="expense">${icon('plus')} Добавить</button></div>
    ${financeDayFilter ? `<div class="finance-heading"><p class="note">${connectedDateLabel(financeDayFilter)} · все валюты</p>
      <button class="subtle" data-finance-all-dates>Все даты</button></div>` : ''}
    <div class="finance-filters" role="group" aria-label="Фильтр операций">${Object.entries(filters).map(([key,title]) =>
      `<button class="choice ${financeFilter === key ? 'picked' : ''}" data-finance-filter="${key}" aria-pressed="${financeFilter === key}">${title}</button>`).join('')}</div>
    ${financeOperationList(rows)}
  </section>`;
}

function financeDebts() {
  const debts = financeLedger().debts.filter(debt => debt.currency === financeLedger().currency);
  return `<section class="card finance-panel"><div class="finance-heading"><h2>Долги</h2>
    <button class="primary" data-finance-debt-new>${icon('plus')} Добавить</button></div>
    ${Object.entries({owed:'Я должна',lent:'Мне должны'}).map(([direction,title]) => {
      const rows = debts.filter(debt => debt.direction === direction);
      return `<div class="finance-debts-group"><div class="finance-heading"><h3>${title}</h3>
        <strong>${financeMoney(rows.reduce((sum,debt)=>sum+financeDebtLeft(debt),0))}</strong></div>
        ${rows.length ? `<ul class="finance-debt-list">${rows.map(debt => {
          const left = financeDebtLeft(debt);
          return `<li><button class="choice finance-debt-row" data-finance-debt="${safe(debt.id)}">
            <span><strong>${safe(debt.title)}</strong><small>${safe(debt.party)}${debt.due ? ' · до '+financeDateLabel(debt.due) : ''}</small></span>
            <span><strong>${financeMoney(left)}</strong><small>${!left ? 'Закрыт' : debt.due && debt.due < day() ? 'Срок прошёл' : 'Остаток'}</small></span></button></li>`;
        }).join('')}</ul>` : '<p class="note">Записей пока нет.</p>'}</div>`;
    }).join('')}
  </section>`;
}

function financeForecast() {
  const preview = financeProjection();
  const values = [preview.initial,...preview.days.map(point => point.balance)];
  const min = Math.min(0,...values);
  const max = Math.max(0,...values);
  const scale = max-min || 1;
  const points = preview.days.filter((_,index) => index % Math.ceil(financeHorizon/14) === 0 || index === preview.days.length-1);
  return `<section class="card finance-panel finance-forecast">
    <div class="finance-heading"><h2>Прогноз баланса</h2><button class="subtle" data-finance-add="planned">Добавить в план</button></div>
    <div class="finance-filters" role="group" aria-label="Период прогноза">${[7,30,90].map(days =>
      `<button class="choice ${financeHorizon === days ? 'picked' : ''}" data-finance-horizon="${days}" aria-pressed="${financeHorizon === days}">${days} дней</button>`).join('')}</div>
    <p class="note">Учитываются запланированные операции, их повторы и остатки долгов со сроком.</p>
    <div class="finance-forecast-result"><small>К ${financeDateLabel(preview.end)}</small>
      <strong class="${preview.balance < 0 ? 'finance-negative' : ''}" data-finance-forecast-value>${financeMoney(preview.balance)}</strong></div>
    <div class="finance-chart" role="group" aria-label="Баланс по датам" style="--zero:${Math.round(100*(-min)/scale)}%">
      ${points.map(point => `<button data-finance-point="${point.date}" data-finance-value="${point.balance}" class="${point.balance < 0 ? 'below' : ''}"
        style="--point:${Math.round(100*(point.balance-min)/scale)}%" aria-label="${financeDateLabel(point.date)} · ${financeMoney(point.balance)}"><span></span></button>`).join('')}
    </div>
    <p class="finance-chart-caption" aria-live="polite">${financeDateLabel(day())} — ${financeDateLabel(preview.end)}</p>
    ${preview.gap ? `<p class="finance-gap">По плану баланс уйдёт в минус к ${financeDateLabel(preview.gap)}.</p>` : ''}
    <div class="finance-totals"><div><small>Ожидается доходов</small><strong class="finance-positive">${financeMoney(preview.income)}</strong></div>
      <div><small>Ожидается расходов</small><strong>${financeMoney(preview.expense)}</strong></div></div>
  </section>
  <section class="card finance-panel"><h2>Что в прогнозе</h2>
    ${preview.events.length ? `<ul class="finance-forecast-list">${preview.events.map(event => `<li>
      <span><strong>${safe(event.title)}</strong><small>${financeDateLabel(event.date)}${event.late ? ' · срок прошёл' : event.debt ? ' · срок долга' : ''}</small></span>
      <strong class="${event.amount>0 ? 'finance-positive' : ''}">${event.amount>0 ? '+' : '−'}${financeMoney(Math.abs(event.amount))}</strong></li>`).join('')}</ul>`
      : '<p class="note">На этот период ничего не запланировано.</p>'}</section>`;
}

function financeCategories(kind) {
  return [...new Set([...(financeDefaultCategories[kind] ?? []),...financeRows().filter(row=>row.kind===kind).map(row=>row.category).filter(Boolean)])];
}

function financeField(name,label,{value='',type='text',attributes=''} = {}) {
  return `<label class="planner-field">${label}<input name="${name}" type="${type}" value="${safe(value)}" ${attributes}></label>`;
}

function financeAmountField(value,label = 'Сумма',required = true) {
  return financeField('amount',label,{value:financeInputMoney(value),attributes:`inputmode="decimal" placeholder="0,00" maxlength="24" ${required?'required':''}`});
}

function financeReceiptFields(row) {
  return `<details class="finance-receipt-fields" ${row.receipt || row.items ? 'open' : ''}>
    <summary>Чек и позиции</summary>
    <label class="planner-field">Фото или PDF до 8 МБ<input name="receipt" type="file" accept="image/jpeg,image/png,image/webp,application/pdf"></label>
    ${row.receipt ? `<label class="checkrow"><input type="checkbox" name="removeReceipt"> Удалить вложение «${safe(row.receipt.name)}»</label>` : ''}
    <label class="planner-field">Позиции чека
      <textarea name="items" rows="3" maxlength="5000" placeholder="Хлеб — 65,00&#10;Молоко — 92,50">${safe(row.items)}</textarea></label>
    <button class="secondary" type="button" data-finance-sum-items>Подставить сумму позиций</button>
  </details>`;
}

function financeOperationForm(row,draft) {
  const kind = row.kind || 'expense';
  const paid = row.id ? !!row.paid : row.paid !== false;
  const repeat = row.repeat || 'none';
  const directDebt = draft.debtId ? financeDebt(draft.debtId) : null;
  const categories = [...new Set(Object.keys(financeKinds).flatMap(financeCategories))];
  const code = row.id ? financeTxnCurrency(row) : financeLedger().currency;
  const debts = financeLedger().debts.filter(debt => debt.currency === code &&
    (financeDebtLeft(debt,row.id) > 0 || row.debtId === debt.id));
  return `<form class="finance-form" data-finance-form="operation">
    <div class="planner-fields"><label class="planner-field">Тип<select name="kind" ${directDebt?'disabled':''}>
      ${Object.entries(financeKinds).map(([key,title])=>`<option value="${key}" ${key===kind?'selected':''}>${title}</option>`).join('')}</select></label>
      <label class="planner-field">Статус<select name="status" data-finance-status>
        <option value="paid" ${paid?'selected':''}>Проведено</option>
        <option value="planned" ${paid?'':'selected'}>По плану</option></select></label></div>
    ${financeField('title','Название',{value:row.title,attributes:'required maxlength="100" placeholder="Например, продукты" '})}
    <div class="planner-fields">${financeAmountField(row.amount != null ? financeAmount(row) : null,'Сумма',false)}
      ${financeField('date','Дата',{value:row.date || financeDayFilter || day(),type:'date',attributes:'required'})}</div>
    ${financeField('category','Категория',{value:row.category ?? '',attributes:'list="finance-categories" maxlength="55" placeholder="Выбрать или вписать"'})}
    <datalist id="finance-categories">${categories.map(category=>`<option value="${safe(category)}"></option>`).join('')}</datalist>
    <label class="planner-field" data-finance-repeat-field ${paid?'hidden':''}>Повтор<select name="repeat" ${paid?'disabled':''}>
      ${Object.entries(financeRepeatLabels).map(([key,title])=>`<option value="${key}" ${key===repeat?'selected':''}>${title}</option>`).join('')}</select></label>
    ${directDebt ? `<p class="note">Платёж по долгу «${safe(directDebt.title)}». Остаток ${financeMoney(financeDebtLeft(directDebt),directDebt.currency)}.</p>` :
      debts.length ? `<label class="planner-field">Связать с долгом<select name="debtId"><option value="">Без привязки</option>
        ${debts.map(debt=>`<option value="${safe(debt.id)}" ${row.debtId===debt.id?'selected':''}>${safe(debt.title)} · ${debt.direction==='lent'?'мне должны':'я должна'}</option>`).join('')}</select></label>` : ''}
    <label class="planner-field">Заметка<textarea name="note" rows="2" maxlength="1000">${safe(row.note)}</textarea></label>
    ${financeReceiptFields(row)}
    <p class="finance-error" role="alert"></p>
    <button class="primary" type="submit">Сохранить операцию</button>
  </form>`;
}

function financeDebtForm(debt = {}) {
  return `<form class="finance-form" data-finance-form="debt">
    <label class="planner-field">Направление<select name="direction" ${debt.id?'disabled':''}>
      <option value="owed" ${debt.direction !== 'lent'?'selected':''}>Я должна</option>
      <option value="lent" ${debt.direction === 'lent'?'selected':''}>Мне должны</option></select></label>
    ${financeField('title','Название долга',{value:debt.title,attributes:'required maxlength="100" placeholder="Например, ремонт" '})}
    ${financeField('party','Кому или от кого',{value:debt.party,attributes:'required maxlength="100"'})}
    <div class="planner-fields">${financeAmountField(debt.principal,'Сумма долга')}
      ${financeField('due','Вернуть до',{value:debt.due,type:'date'})}</div>
    <label class="planner-field">Условия и заметка<textarea name="note" rows="3" maxlength="1500">${safe(debt.note)}</textarea></label>
    ${debt.id ? '' : '<label class="checkrow"><input type="checkbox" name="bookCash"> Добавить движение денег за сегодня</label><p class="note">Если деньги уже учтены в балансе, оставь эту галочку пустой.</p>'}
    <p class="finance-error" role="alert"></p>
    <button class="primary" type="submit">Сохранить долг</button>
  </form>`;
}

function financeDetail(row) {
  const code = financeTxnCurrency(row);
  const debt = row.debtId ? financeDebt(row.debtId) : null;
  return `<div class="finance-detail">
    <strong class="finance-detail-amount ${row.kind==='income' && row.paid?'finance-positive':''}" data-finance-detail-amount>
      ${row.kind==='income'?'+':'−'}${financeMoney(financeAmount(row),code)}</strong>
    <p class="note">${financeDateLabel(row.date)} · ${safe(row.category || financeKinds[row.kind])} · ${row.paid?'проведено':'по плану'}</p>
    ${debt ? `<p>Платёж по долгу «${safe(debt.title)}»</p>` : ''}
    ${row.note ? `<p class="finance-pre">${safe(row.note)}</p>` : ''}
    ${row.items ? `<section class="finance-receipt-items"><h3>Позиции чека</h3><p class="finance-pre">${safe(row.items)}</p></section>` : ''}
    ${row.receipt ? `<section class="finance-receipt-preview"><h3>Вложенный чек</h3>
      <p class="note">${safe(row.receipt.name)}</p><div data-finance-file-preview></div>
      <button class="secondary" data-finance-download>Сохранить копию чека</button></section>` : ''}
    ${!row.paid ? '<button class="primary finance-wide" data-finance-post>Провести сегодня</button>' : ''}
    <div class="finance-actions">
      <button class="secondary" data-finance-edit>Изменить</button>
      <button class="subtle danger" data-finance-delete>Удалить операцию</button></div>
  </div>`;
}

function financeDebtDetail(debt) {
  const left = financeDebtLeft(debt);
  const rows = financeRows().filter(row => row.debtId === debt.id || row.debtOrigin === debt.id);
  return `<div class="finance-detail">
    <p class="note">${debt.direction==='lent'?'Мне должны':'Я должна'} · ${safe(debt.party)}</p>
    <strong class="finance-detail-amount" data-finance-debt-remaining>${financeMoney(left,debt.currency)}</strong>
    <p class="note">Из ${financeMoney(debt.principal,debt.currency)}${debt.due ? ' · вернуть до '+safe(new Date(debt.due+'T12:00:00').toLocaleDateString('ru')) : ''}</p>
    ${debt.note ? `<p class="finance-pre">${safe(debt.note)}</p>` : ''}
    <div class="finance-actions">
      ${left ? `<button class="primary" data-finance-debt-pay>Записать платёж</button>` : ''}
      <button class="secondary" data-finance-debt-edit>Изменить</button>
      <button class="subtle danger" data-finance-debt-delete>Удалить долг</button>
    </div>
    <h3>Связанные операции</h3>${financeOperationList(rows)}
  </div>`;
}

function financeClose() {
  if (!financeDialog || financeDraft?.busy) return false;
  financeDialog.close();
  return true;
}

function financeShow(title,content,draft) {
  if (financeDialog && !financeDialog.open) {
    financeDialog.remove();
    financeDialog = null;
  }
  if (!financeDialog) {
    const dialog = document.createElement('dialog');
    dialog.className = 'modal finance-dialog';
    dialog.id = 'finance-dialog';
    dialog.setAttribute('aria-labelledby','finance-dialog-title');
    dialog.addEventListener('cancel',event=>{
      if (financeDraft?.busy) event.preventDefault();
    });
    dialog.addEventListener('close',()=>{
      if (financeDialog !== dialog || dialog.open) return;
      if (financeDraft?.url) URL.revokeObjectURL(financeDraft.url);
      financeDraft?.origin?.focus({preventScroll:true});
      financeDraft = null;
      financeDialog = null;
      dialog.remove();
    });
    document.body.append(dialog);
    financeDialog = dialog;
  }
  if (financeDraft?.url) URL.revokeObjectURL(financeDraft.url);
  financeDraft = {...draft,origin:financeDraft?.origin || document.activeElement};
  financeDialog.innerHTML = `<div class="finance-heading"><h2 id="finance-dialog-title" tabindex="-1">${safe(title)}</h2>
    <button class="secondary space-close" type="button" data-finance-close aria-label="Закрыть окно">×</button></div>${content}`;
  if (!financeDialog.open) financeDialog.showModal();
  financeDialog.scrollTop = 0;
  financeDialog.querySelector('h2').focus({preventScroll:true});
}

function financeOpenOperation(row = {},draft = {}) {
  financeShow(row.id ? 'Изменить операцию' : 'Новая операция',financeOperationForm(row,draft),{...draft,row});
}

async function financeOpenRow(row) {
  financeShow(row.title,financeDetail(row),{row});
  if (!row.receipt) return;
  const draft = financeDraft;
  const preview = $('[data-finance-file-preview]');
  try {
    const file = await financeReadReceipt(row.receipt.id);
    if (financeDraft !== draft || !preview.isConnected) return;
    if (!file?.blob) throw Error('missing');
    if (file.blob.type.startsWith('image/')) {
      draft.url = URL.createObjectURL(file.blob);
      const img = document.createElement('img');
      img.alt = 'Фото чека';
      img.src = draft.url;
      preview.append(img);
    }
  } catch {
    if (preview.isConnected) preview.textContent = 'Вложение недоступно на этом устройстве.';
  }
}

function financeOpenDebt(debt) {
  financeShow(debt.title,financeDebtDetail(debt),{debt});
}

function financeOpenShopping(item) {
  tab = 'finance';
  financePane = 'operations';
  financeDayFilter = '';
  render();
  scrollTo(0,0);
  financeOpenOperation({
    kind:'expense',paid:true,title:item.title,
    category:item.medStockId ? 'Здоровье' : item.store === 'bath' ? 'Дом' : 'Продукты',
  },{shopping:item});
}

function financeItemTotal(text) {
  const rows = String(text || '').split('\n').map(line=>line.trim()).filter(Boolean);
  if (!rows.length) return null;
  let amount = 0;
  for (const line of rows) {
    const match = line.match(/\s[—–-]\s*(\d[\d\s]*(?:[.,]\d{1,2})?)\s*(?:₽|€|\$|₴|₸)?$/);
    const part = match ? financeMinor(match[1]) : null;
    if (part === null || part < 0) return null;
    amount += part;
  }
  return amount > 0 && amount <= 1e13 ? amount : null;
}

function financeError(form,message) {
  form.querySelector('.finance-error').textContent = message;
  return false;
}

function financeReplace(rows,row) {
  return rows.some(item=>item.id === row.id) ? rows.map(item=>item.id === row.id ? row : item) : [...rows,row];
}

function financeCommit({rows = state.transactions,ledger = financeLedger(),shopping = state.shopping} = {}) {
  const previous = {transactions:state.transactions,finance:state.finance,shopping:state.shopping,
    balance:state.balance,currency:state.currency};
  Object.assign(state,{transactions:rows,finance:ledger,shopping,
    balance:((ledger.openings[ledger.currency] ?? 0)+financeNet(rows,ledger.currency))/100,currency:financeCurrencySymbol(ledger.currency)});
  if (save()) return true;
  Object.assign(state,previous);
  return false;
}

async function financeSaveOperation(form,fields) {
  const {row:original,shopping,debtId:directDebt} = financeDraft;
  const title = String(fields.get('title')).trim();
  const amountText = String(fields.get('amount')).trim();
  const amount = amountText ? financeMinor(amountText) : financeItemTotal(fields.get('items'));
  const paid = fields.get('status') === 'paid';
  const date = fields.get('date');
  const code = original.id ? financeTxnCurrency(original) : financeLedger().currency;
  const debt = financeDebt(directDebt || fields.get('debtId'));
  const kind = directDebt ? financeDebtKind(debt) : fields.get('kind');
  if (!title || !(amount > 0) || !Object.hasOwn(financeKinds,kind)) {
    return financeError(form,'Укажи название и положительную сумму или добавь позиции чека с ценами.');
  }
  if (!plannerDateValid(date) || (paid && date > day())) {
    return financeError(form,'Проверь дату. Будущую операцию можно сохранить в план.');
  }
  if (debt && (debt.currency !== code || kind !== financeDebtKind(debt) || amount > financeDebtLeft(debt,original.id))) {
    return financeError(form,'Сверь тип операции и сумму с остатком долга.');
  }
  const repeat = !paid && Object.hasOwn(financeRepeatLabels,fields.get('repeat')) ? fields.get('repeat') : 'none';
  const attach = fields.get('receipt');
  let receipt = fields.has('removeReceipt') ? null : original.receipt;
  if (attach?.size) {
    if (!financeValidReceipt(attach)) return financeError(form,'Выбери фото JPG, PNG, WebP или PDF до 8 МБ.');
    receipt = {id:id(),name:attach.name,type:attach.type};
    await financePutReceipt(attach,receipt);
  }
  const row = {...original,id:original.id || id(),title,amount:amount/100,kind,date,paid,repeat,
    anchorDay:repeat==='monthly' && original.date===date && original.anchorDay ? original.anchorDay : Number(date.slice(8)),
    category:String(fields.get('category')).trim() || (debt ? 'Долги' : 'Другое'),
    note:String(fields.get('note')).trim(),items:String(fields.get('items')).trim(),receipt,
    debtId:debt?.id || '',currencyCode:code,currency:financeCurrencySymbol(code),created:original.created || new Date().toISOString()};
  const rows = financeReplace(state.transactions,row);
  const purchases = shopping && row.paid && row.kind==='expense'
    ? state.shopping.filter(item=>item!==shopping) : state.shopping;
  if (!financeCommit({rows,shopping:purchases})) {
    if (attach?.size) await financeRemoveReceipts(new Set([receipt.id]));
    return false;
  }
  if (original.receipt && original.receipt.id !== receipt?.id) {
    financeRemoveReceipts(new Set([original.receipt.id])).catch(console.error);
  }
  financeFilter = 'all';
  return true;
}

function financeSaveDebt(form,fields) {
  const original = financeDraft.debt || {};
  const code = original.currency || financeLedger().currency;
  const principal = financeMinor(fields.get('amount'));
  const direction = original.direction || fields.get('direction');
  const title = String(fields.get('title')).trim();
  const party = String(fields.get('party')).trim();
  const due = fields.get('due');
  if (!(principal > 0) || !title || !party || !['owed','lent'].includes(direction) || (due && !plannerDateValid(due))) {
    return financeError(form,'Укажи название, человека или организацию, сумму и проверь срок.');
  }
  if (original.id && principal < financeDebtPaid(original)) return financeError(form,'Сумма меньше уже записанных платежей.');
  const debt = {...original,id:original.id || id(),title,party,direction,principal,currency:code,due,note:String(fields.get('note')).trim()};
  const ledger = {...financeLedger(),debts:financeReplace(financeLedger().debts,debt)};
  const cash = !original.id && fields.has('bookCash') ? {
    id:id(),title:direction==='owed'?'Получено в долг: '+title:'Дано в долг: '+title,
    amount:principal/100,kind:direction==='owed'?'income':'expense',paid:true,date:day(),category:'Долги',
    debtOrigin:debt.id,currencyCode:code,currency:financeCurrencySymbol(code),created:new Date().toISOString(),
  } : null;
  return financeCommit({ledger,rows:cash ? [...state.transactions,cash] : state.transactions});
}

function financeSaveBalance(form,fields) {
  const amount = financeMinor(fields.get('amount'));
  if (amount === null) return financeError(form,'Введи сумму с точностью до двух знаков после запятой.');
  const current = financeLedger();
  const openings = {...current.openings,[current.currency]:amount-financeNet(state.transactions,current.currency)};
  return financeCommit({ledger:{...current,openings}});
}

function financeSaveBudget(form,fields) {
  const name = String(fields.get('category')).trim();
  const amount = financeMinor(fields.get('amount'));
  if (!name || amount === null || amount < 0) return financeError(form,'Укажи категорию и сумму лимита.');
  const current = financeLedger();
  const wallet = {...current.budgets[current.currency]};
  if (amount) Object.defineProperty(wallet,name,{value:amount,enumerable:true,configurable:true});
  else delete wallet[name];
  return financeCommit({ledger:{...current,budgets:{...current.budgets,[current.currency]:wallet}}});
}

function financePost(row) {
  if (!row || row.paid) return;
  const debt = row.debtId ? financeDebt(row.debtId) : null;
  if (debt && financeAmount(row) > financeDebtLeft(debt)) return notice('Сумма больше остатка долга. Измени платёж.');
  const entries = state.transactions.map(item=>item.id===row.id
    ? {...row,scheduledDate:row.date,date:day(),paid:true,repeat:'none',created:new Date().toISOString()} : item);
  let next = financeNext(row);
  while (next && next <= day()) next = financeNext({...row,date:next});
  if (next && (!debt || financeAmount(row) < financeDebtLeft(debt))) {
    entries.push({...row,id:id(),date:next,receipt:null,items:'',created:new Date().toISOString()});
  }
  if (!financeCommit({rows:entries})) return;
  financeClose();
  render();
  notice('Операция проведена');
}

async function financeSubmit(event) {
  const form = event.target;
  const kind = form.dataset.financeForm;
  if (!kind || !financeDraft) return;
  event.preventDefault();
  if (financeDraft.busy) return;
  const draft = financeDraft;
  const fields = new FormData(form);
  const submit = form.querySelector('button[type="submit"]');
  draft.busy = true;
  submit.disabled = true;
  let saved;
  try {
    if (kind === 'operation') saved = await financeSaveOperation(form,fields);
    else if (kind === 'debt') saved = financeSaveDebt(form,fields);
    else if (kind === 'balance') saved = financeSaveBalance(form,fields);
    else if (kind === 'budget') saved = financeSaveBudget(form,fields);
  } catch {
    financeError(form,'Не удалось сохранить данные или вложение. Проверь свободное место и попробуй ещё раз.');
  } finally {
    draft.busy = false;
    submit.disabled = false;
  }
  if (saved) {
    financeClose();
    render();
  }
}

function financeClick(event) {
  const button = event.target.closest('button');
  if (!button) return;
  const data = button.dataset;
  if (data.financePane && Object.hasOwn(financePanes,data.financePane)) {
    financePane = data.financePane;
    render();
    document.querySelector(`[data-finance-pane="${financePane}"]`)?.focus({preventScroll:true});
  } else if (data.financeAllDates !== undefined) {
    financeDayFilter = '';
    render();
  } else if (data.financeFilter) {
    financeFilter = data.financeFilter;
    render();
    document.querySelector(`[data-finance-filter="${financeFilter}"]`)?.focus({preventScroll:true});
  } else if (data.financeHorizon) {
    const horizon = Number(data.financeHorizon);
    if (![7,30,90].includes(horizon)) return;
    financeHorizon = horizon;
    render();
    document.querySelector(`[data-finance-horizon="${financeHorizon}"]`)?.focus({preventScroll:true});
  } else if (data.financePoint) {
    $('.finance-chart-caption').textContent = financeDateLabel(data.financePoint)+' · '+financeMoney(Number(data.financeValue));
  } else if (data.financeAdd) {
    financeOpenOperation({kind:data.financeAdd==='income'?'income':'expense',paid:data.financeAdd!=='planned'});
  } else if (data.financeRow) {
    const row = state.transactions.find(item=>item.id===data.financeRow);
    if (row) financeOpenRow(row);
  } else if (data.financeClose !== undefined) financeClose();
  else if (data.financeBalance !== undefined) {
    financeShow('Уточнить баланс',`<form class="finance-form" data-finance-form="balance">
      <p class="note">Введи текущий остаток в ${financeLedger().currency}. История операций сохранится.</p>
      ${financeAmountField(financeBalance(),'Текущий остаток')}<p class="finance-error" role="alert"></p>
      <button class="primary" type="submit">Сохранить баланс</button></form>`,{});
  } else if (data.financeBudget !== undefined) {
    const current = financeLedger();
    const category = Object.keys(current.budgets[current.currency] ?? {})[0] || 'Продукты';
    financeShow('Месячный лимит',`<form class="finance-form" data-finance-form="budget">
      <p class="note">Лимит действует каждый месяц. Введи 0, чтобы его убрать.</p>
      <label class="planner-field">Категория<select name="category" data-finance-budget-category>
        ${[...new Set([...financeCategories('expense'),...Object.keys(current.budgets[current.currency] ?? {})])].map(value =>
          `<option value="${safe(value)}" ${value===category?'selected':''}>${safe(value)}</option>`).join('')}</select></label>
      ${financeAmountField(current.budgets[current.currency]?.[category] ?? null,'Лимит')}
      <p class="finance-error" role="alert"></p><button class="primary" type="submit">Сохранить лимит</button></form>`,{});
  } else if (data.financeEdit !== undefined && financeDraft?.row) financeOpenOperation(financeDraft.row);
  else if (data.financePost !== undefined) financePost(financeDraft?.row);
  else if (data.financeDelete !== undefined && financeDraft?.row) {
    const row = financeDraft.row;
    if (!confirm('Удалить операцию и её вложение?')) return;
    if (!financeCommit({rows:state.transactions.filter(item=>item.id!==row.id)})) return;
    if (row.receipt) financeRemoveReceipts(new Set([row.receipt.id])).catch(console.error);
    financeClose();
    render();
  } else if (data.financeDebtNew !== undefined) financeShow('Новый долг',financeDebtForm(),{});
  else if (data.financeDebt) {
    const debt = financeDebt(data.financeDebt);
    if (debt) financeOpenDebt(debt);
  } else if (data.financeDebtEdit !== undefined) {
    const debt = financeDraft?.debt;
    if (debt) financeShow('Изменить долг',financeDebtForm(debt),{debt});
  } else if (data.financeDebtPay !== undefined) {
    const debt = financeDraft?.debt;
    if (debt) financeOpenOperation({title:'Платёж: '+debt.title,kind:financeDebtKind(debt),debtId:debt.id,
      category:'Долги',amount:financeDebtLeft(debt)/100,paid:true},{debtId:debt.id});
  } else if (data.financeDebtDelete !== undefined && financeDraft?.debt) {
    const debt = financeDraft.debt;
    if (!confirm('Удалить долг? Связанные денежные операции останутся в истории.')) return;
    const ledger = {...financeLedger(),debts:financeLedger().debts.filter(item=>item.id!==debt.id)};
    const rows = state.transactions.map(row => row.debtId===debt.id || row.debtOrigin===debt.id
      ? {...row,debtId:'',debtOrigin:''} : row);
    if (financeCommit({ledger,rows})) {
      financeClose();
      render();
    }
  } else if (data.financeSumItems !== undefined) {
    const form = button.closest('form');
    const total = financeItemTotal(form.elements.items.value);
    if (total) {
      form.elements.amount.value = financeInputMoney(total);
      form.querySelector('.finance-error').textContent = '';
      notice('Сумма позиций подставлена');
    } else financeError(form,'Впиши по одной позиции на строку, например «Молоко — 92,50».');
  } else if (data.financeDownload !== undefined && financeDraft?.row?.receipt) {
    const receipt = financeDraft.row.receipt;
    button.disabled = true;
    financeReadReceipt(receipt.id)
      .then(file => {
        if (!file?.blob) throw Error('missing');
        return financeDownload(file.blob,receipt.name);
      })
      .catch(()=>notice('Не удалось сохранить чек'))
      .finally(()=>{button.disabled = false;});
  }
}

function installFinance() {
  document.addEventListener('click',financeClick);
  document.addEventListener('submit',financeSubmit);
  document.addEventListener('change',event=>{
    const input = event.target;
    if (input.matches('[data-finance-currency]') && financeCurrencyOptions().includes(input.value)) {
      if (financeCommit({ledger:{...financeLedger(),currency:input.value}})) {
        financeFilter = 'all';
        render();
        $('[data-finance-currency]')?.focus({preventScroll:true});
      } else input.value = financeLedger().currency;
    } else if (input.matches('[data-finance-month]') && /^\d{4}-\d{2}$/.test(input.value)) {
      financeMonth = input.value;
      render();
      $('[data-finance-month]')?.focus({preventScroll:true});
    } else if (input.matches('[data-finance-status]')) {
      const field = input.form.querySelector('[data-finance-repeat-field]');
      field.hidden = field.querySelector('select').disabled = input.value==='paid';
    } else if (input.matches('[data-finance-budget-category]')) {
      const ledger = financeLedger();
      input.form.elements.amount.value = financeInputMoney(ledger.budgets[ledger.currency]?.[input.value]);
    }
  });
}
