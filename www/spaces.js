const spaceRooms = {kitchen:'Кухня',bath:'Ванная'};
const spaceStores = {
  fridge:{room:'kitchen',title:'Холодильник',shelves:['Морозилка','Верхняя полка','Средняя полка','Овощной ящик','Дверца']},
  pantry:{room:'kitchen',title:'Кухонный шкаф',shelves:['Верхняя полка','Средняя полка','Нижняя полка']},
  bath:{room:'bath',title:'Шкафчик в ванной',shelves:['Уход за собой','Запасные средства','Стирка и уборка']},
};
const spaceGroups = {
  kitchen:{clean:{title:'Уборка кухни',category:'Кухня',chores:[
    ['Помыть посуду',10,1],['Протереть столешницу',5,2],['Очистить раковину на кухне',8,3],
    ['Вынести мусор',5,3],['Проверить сроки годности',10,7],['Помыть холодильник',25,30],['Очистить плиту',10,7],
  ]}},
  bath:{
    clean:{title:'Уборка ванной',category:'Дом',chores:[
      ['Убрать ванную',20,7],['Очистить раковину в ванной',8,4],['Помыть зеркало',5,7],
      ['Помыть ванну',15,7],['Поменять полотенца',5,7],['Вымыть пол',10,7],['Очистить туалет',10,7],
    ]},
    hygiene:{title:'Уход за собой',category:'Гигиена',chores:[
      ['Почистить зубы',2,1],['Умыться',3,1],['Принять душ',15,2],['Вымыть волосы',15,3],
    ]},
    laundry:{title:'Стирка',category:'Стирка',chores:[
      ['Постирать одежду',10,7],['Развесить бельё',10,7],['Сложить бельё',10,7],['Сменить постельное бельё',15,14],
    ]},
  },
};
const spaceMeals = ['Завтрак','Обед','Ужин','Перекус'];
let spaceView = {room:'',page:'',store:'',open:false};
let spaceDialog;
let spaceRecipeFilter = '';
let spaceExitUntil = 0;
let spaceBackAt = 0;

function spaceData() {
  const data = state.spaceData ??= {recipes:[],categories:[],menu:[]};
  if (data.migrated) return data;
  for (const title of state.kitchen?.pantry ?? []) {
    if (typeof title === 'string') state.foods.push({id:id(),storage:'pantry',shelf:0,title,qty:'',expiry:''});
  }
  for (const [title,status] of Object.entries(state.bath?.stock ?? {})) {
    if (status === 'ok' || status === 'low') state.foods.push({id:id(),storage:'bath',shelf:0,title,qty:'',expiry:''});
    if (status === 'low' || status === 'empty') spaceAddShopping(title,{store:'bath'});
  }
  data.migrated = true;
  save();
  return data;
}

function spaceStoreRows(store) {
  return state.foods.filter(item => (item.storage || 'fridge') === store);
}

function spaceAddShopping(title,{store = '',urgent = false,quantity = '',recipe = ''} = {}) {
  const text = title.trim();
  if (!text) return;
  const existing = state.shopping.find(item => !item.medStockId && recipeKey(item.title) === recipeKey(text));
  if (existing) {
    existing.id ||= id();
    if (store && !existing.store) existing.store = store;
    if (urgent) existing.urgent = true;
    if (quantity) {
      const current = recipeQuantity(existing.qty);
      const needed = recipeQuantity(quantity);
      if (!existing.qty || (current && needed && current.unit === needed.unit && current.amount < needed.amount)) {
        existing.qty = quantity;
      }
    }
    if (recipe) existing.recipes = [...new Set([...(existing.recipes ?? []),recipe])];
  } else {
    state.shopping.push({id:id(),title:text,store,urgent,qty:quantity,recipes:recipe ? [recipe] : []});
  }
}

function spaceShoppingRows(store) {
  if (store) return state.shopping.filter(item => item.store === store || (store === 'fridge' && !item.store && !item.medStockId));
  return state.shopping;
}

function spaceShoppingList(items,editable = false) {
  return items.length ? `<ul class="space-shopping-list">${items.map(item => `<li>
    <div><strong>${safe(item.title)}</strong>${item.qty ? `<small>${safe(item.qty)}</small>` : ''}
      ${item.recipes?.length ? `<small>${safe(item.recipes.join(', '))}</small>` : ''}</div>
    ${editable ? `<div class="space-shopping-actions">
      <button class="secondary" data-shop-done="${state.shopping.indexOf(item)}" aria-label="Куплено: ${safe(item.title)}">Куплено</button>
      ${tab === 'shopping' ? `<button class="subtle" data-shop-finance="${state.shopping.indexOf(item)}" aria-label="Записать расход: ${safe(item.title)}">В расходы</button>` : ''}
    </div>` : ''}
  </li>`).join('')}</ul>` : '<p class="note">Список пока пуст.</p>';
}

function spaceDashboard() {
  const urgent = state.shopping.filter(item => item.urgent);
  const overdue = state.tasks.filter(task => task.enabled && spaceChoreDue(task,day()));
  return (urgent.length ? `<section class="card space-urgent">
    <div class="space-heading"><h2>Срочные покупки</h2><button class="secondary" data-tab="shopping">Весь список</button></div>
    ${spaceShoppingList(urgent,true)}</section>` : '')+
    (overdue.length ? `<section class="card space-urgent"><div class="space-heading"><h2>Давно не делали</h2>
      <button class="secondary" data-tab="world">Мой мир</button></div>
      <ul class="planner-task-list">${overdue.map(task => plannerTaskRow(task,day())).join('')}</ul></section>` : '');
}

function spaceCloseButton(label = 'Закрыть') {
  return `<button class="secondary space-close" type="button" data-space-back aria-label="${safe(label)}">×</button>`;
}

function spaceHeader(title,sub = '') {
  return `<div class="space-heading"><div>${sub ? `<small>${safe(sub)}</small>` : ''}<h1>${safe(title)}</h1></div>
    ${spaceCloseButton('Закрыть '+title)}</div>`;
}

function spaceKitchenScene() {
  return `<div class="kitchen-scene space-scene"><div class="k-window"><i></i><i></i></div><div class="k-rail"></div>
    <button class="k-upper k-upper-left space-wide-cupboard" data-space-store="pantry"><i></i><i></i><span>Шкаф</span></button>
    <button class="k-fridge" data-space-store="fridge"><i></i><i></i><span>Холодильник</span></button>
    <div class="k-counter"></div>
    <button class="k-sink" data-space-group="clean"><i></i><span>Раковина</span></button>
    <button class="k-cooking" data-space-page="book" aria-label="Плита и духовка — кулинарная книга">
      <i></i><i></i><i></i><i></i><b></b><span>Плита и духовка</span></button>
    <div class="k-rug"></div></div>`;
}

function spaceBathScene() {
  return `<div class="bath-scene space-scene"><div class="b-light"></div>
    <button class="b-mirror" data-space-group="hygiene" aria-label="Уход за собой"></button>
    <button class="b-vanity" data-space-group="clean"><i></i><i></i><span>Раковина</span></button>
    <button class="b-shower" data-space-group="hygiene"><i></i><i></i><span>Душ</span></button>
    <button class="b-cabinet" data-space-store="bath"><i></i><i></i><span>Шкафчик</span></button>
    <button class="b-washer" data-space-group="laundry"><i></i><i></i><span>Стирка</span></button>
    <button class="b-toilet" data-space-group="clean"><i></i><span>Уборка</span></button>
    <div class="b-mat"></div></div>`;
}

function spaceRoomList() { return connectedWorld(); }

function spaceRoomView() {
  const {room,page} = spaceView;
  if (!room) return spaceRoomList();
  if (page === 'store') return spaceInventory();
  if (page === 'chores') return spaceChores();
  if (page === 'book' || page === 'menu') return spaceBook();
  const buttons = room === 'kitchen'
    ? [['store','fridge','Холодильник'],['store','pantry','Шкаф'],['page','book','Готовка'],['group','clean','Уборка']]
    : [['store','bath','Запасы'],['group','hygiene','Уход'],['group','laundry','Стирка'],['group','clean','Уборка']];
  return `<section class="space-world">${spaceHeader(spaceRooms[room],'Мой мир')}${room === 'kitchen' ? spaceKitchenScene() : spaceBathScene()}
    <div class="space-room-actions">${buttons.map(([action,key,title]) =>
      `<button class="secondary" data-space-${action}="${key}">${title}</button>`).join('')}</div></section>`;
}

function spaceInventory() {
  spaceData();
  const key = spaceView.store;
  const store = spaceStores[key];
  const items = spaceStoreRows(key);
  const shopping = spaceShoppingRows(key);
  if (!spaceView.open) return `<section class="space-world">
    ${spaceHeader(store.title,spaceRooms[store.room])}
    <div class="space-door space-door-${key}">
      <button class="space-sticker" data-space-sticker="shopping"><strong>Что купить</strong>
        <span>${shopping.length ? safe(shopping.slice(0,4).map(item => item.title).join(', ')) : 'Добавить на стикер'}</span>
        ${shopping.length > 4 ? `<small>Ещё ${shopping.length-4}</small>` : ''}</button>
      <button class="space-sticker space-sticker-stock" data-space-sticker="stock">
        <strong>Что есть</strong><span>${items.length ? safe(items.slice(0,4).map(item => item.title).join(', ')) : 'Полки пока пусты'}</span></button>
      <button class="secondary space-door-handle" data-space-door>Открыть ${key === 'fridge' ? 'холодильник' : 'шкаф'}</button>
    </div></section>`;
  return `<section class="space-world">
    ${spaceHeader(store.title,spaceRooms[store.room])}
    <div class="space-shelves">${store.shelves.map((label,index) => {
      const products = items.filter(item => spaceShelfIndex(item,store) === index);
      return `<div class="space-shelf">
        <button class="space-shelf-field" data-space-shelf="${index}" aria-label="Добавить на полку «${label}»">
          <strong>${label}</strong><span>${products.length ? safe(products.map(item => item.title).join(', ')) : 'Добавить на полку'}</span>
          <span class="space-shelf-plus" aria-hidden="true">+</span>
        </button>
        ${products.length ? `<details class="space-shelf-items"><summary>Количество и сроки</summary><ul>${products.map(item =>
          `<li><button class="subtle" data-space-inventory-edit="${state.foods.indexOf(item)}">
            ${safe(item.title)}${item.qty ? ' · '+safe(item.qty) : ''}${item.expiry ? ' · до '+safe(item.expiry) : ''}</button></li>`).join('')}</ul></details>` : ''}
      </div>`;
    }).join('')}</div>
    <button class="secondary galaxy-wide" data-space-door>Закрыть дверцу</button>
  </section>`;
}

function spaceShelfIndex(item,store) {
  const shelf = Number(item.shelf);
  return Number.isInteger(shelf) && shelf >= 0 && shelf < store.shelves.length ? shelf : 0;
}

function spaceShoppingPage() {
  spaceData();
  const items = spaceShoppingRows();
  const urgent = items.filter(item => item.urgent);
  const normal = items.filter(item => !item.urgent);
  return `<section class="space-world">${spaceHeader('Покупки')}
    <section class="card"><h2>Что купить</h2>${spaceShoppingForm('')}</section>
    ${urgent.length ? `<section class="card space-urgent"><h2>Срочные покупки</h2>${spaceShoppingList(urgent,true)}</section>` : ''}
    <section class="card"><h2>Общий список</h2>${spaceShoppingList(normal,true)}</section></section>`;
}

function spaceShoppingForm(store) {
  return `<form data-space-form="shopping" data-store="${safe(store)}" class="space-form">
    <label class="planner-field">Что купить<input name="title" required maxlength="100" placeholder="Например, молоко"></label>
    <button class="primary" type="submit">Добавить в список</button></form>`;
}

function spaceInventoryForm(store,shelf,item,index) {
  const config = spaceStores[store];
  return `<form data-space-form="inventory" data-store="${store}" data-shelf="${shelf}" data-index="${index ?? ''}" class="space-form">
    <label class="planner-field">${store === 'bath' ? 'Название' : 'Продукт'}<input name="title" required maxlength="100"
      placeholder="${store === 'bath' ? 'Например, шампунь' : 'Например, яйца'}" value="${safe(item?.title)}"></label>
    <div class="planner-fields"><label class="planner-field">Количество<input name="qty" maxlength="60" placeholder="Например, 2 шт."
      value="${safe(item?.qty)}"></label>
    <label class="planner-field">Срок годности<input type="date" name="expiry" value="${safe(item?.expiry)}"></label></div>
    ${item ? `<label class="planner-field">Полка<select name="shelf">${config.shelves.map((label,position) =>
      `<option value="${position}" ${position === shelf ? 'selected' : ''}>${label}</option>`).join('')}</select></label>` : ''}
    <button class="primary" type="submit">${item ? 'Сохранить' : 'Положить на полку'}</button>
    ${item ? `<div class="space-actions"><button type="button" class="secondary" data-space-empty="${index}">Закончилось · в покупки</button>
      <button type="button" class="subtle danger" data-space-remove-stock="${index}">Убрать с полки</button></div>` : ''}
  </form>`;
}

function spaceShowDialog(title,content) {
  spaceDismissDialog();
  const dialog = document.createElement('dialog');
  dialog.className = 'modal space-dialog';
  dialog.setAttribute('aria-labelledby','space-dialog-title');
  dialog.innerHTML = `<div class="space-heading"><h2 id="space-dialog-title">${safe(title)}</h2>
    ${spaceCloseButton('Закрыть окно')}</div>${content}`;
  dialog.addEventListener('close',() => {
    if (spaceDialog === dialog) spaceDialog = null;
    dialog.remove();
  });
  document.body.append(dialog);
  spaceDialog = dialog;
  dialog.showModal();
}

function spaceDismissDialog() {
  if (!spaceDialog) return false;
  const dialog = spaceDialog;
  spaceDialog = null;
  dialog.close();
  dialog.remove();
  return true;
}

function spaceRecipes() {
  return [...recipesBuiltIn,...spaceData().recipes];
}

function spaceBook() {
  const menu = spaceView.page === 'menu';
  const data = spaceData();
  const recipes = spaceRecipes();
  const categories = [...new Set([...Object.keys(recipeCatalog),...data.categories,...recipes.map(recipe => recipe.category)])];
  const visible = spaceRecipeFilter ? categories.filter(category => category === spaceRecipeFilter) : categories;
  return `<section class="space-world kitchen-book">
    <div class="book-cover">${spaceHeader(menu ? 'Меню' : 'Кулинарная книга','Кухня · Плита и духовка')}
      <div class="book-oven" aria-hidden="true"><i></i><i></i><i></i><span></span></div></div>
    <div class="space-actions book-tabs">
      <button class="choice ${menu ? '' : 'picked'}" data-space-page="book" aria-pressed="${!menu}">Рецепты</button>
      <button class="choice ${menu ? 'picked' : ''}" data-space-page="menu" aria-pressed="${menu}">Меню</button>
    </div>
    ${menu ? spaceMenu() : `<section class="card book-controls">
      <div class="space-actions"><button class="primary" data-space-recipe-new>Свой рецепт</button>
        <button class="secondary" data-space-category-new>Создать категорию</button></div>
      <label class="planner-field">Категория<select data-space-recipe-filter><option value="">Все категории</option>
        ${categories.map(category => `<option value="${safe(category)}" ${category === spaceRecipeFilter ? 'selected' : ''}>${safe(category)}</option>`).join('')}</select></label>
    </section>
    ${visible.map(category => {
      const entries = recipes.filter(recipe => recipe.category === category);
      return `<details class="card book-category" ${spaceRecipeFilter || category === visible[0] ? 'open' : ''}>
        <summary>${safe(category)}</summary>
        ${entries.length ? `<ul class="book-recipes">${entries.map(recipe => `<li><button data-space-recipe="${safe(recipe.id)}">
          <strong>${safe(recipe.title)}</strong><small>${recipe.minutes} мин</small></button></li>`).join('')}</ul>`
          : '<p class="note">Здесь пока нет рецептов.</p>'}
      </details>`;
    }).join('')}`}${spaceTimerView('kitchen')}
  </section>`;
}

function spaceMenu() {
  const menu = spaceData().menu.filter(item=>!connectedMenuDate || item.date===connectedMenuDate).sort((a,b) => a.date.localeCompare(b.date) ||
    spaceMeals.indexOf(a.meal)-spaceMeals.indexOf(b.meal));
  return `<section class="card book-menu"><div class="space-heading"><h2>Запланированные блюда</h2>
    ${connectedMenuDate ? '<button class="secondary" data-space-menu-all>Все даты</button>' : ''}</div>
    ${connectedMenuDate ? `<p class="note">${connectedDateLabel(connectedMenuDate)}</p>` : ''}
    ${menu.length ? `<ul>${menu.map(item => `<li><div><small>${safe(plannerFormatDate.format(new Date(item.date+'T12:00:00')))} · ${safe(item.meal)}</small>
      <button class="subtle" data-space-recipe="${safe(item.recipeId)}">${safe(item.title)}</button></div>
      <button class="secondary space-close" data-space-menu-remove="${safe(item.id)}" aria-label="Убрать из меню">×</button></li>`).join('')}</ul>`
      : '<p class="note">Выбери рецепт в книге, чтобы добавить его в меню.</p>'}
  </section>`;
}

function spaceRecipeDetail(recipe,planned = false) {
  const missing = recipeMissing(recipe);
  const own = spaceData().recipes.some(item => item.id === recipe.id);
  return `<div class="space-recipe-detail"><p class="note">${safe(recipe.category)} · ${recipe.minutes} мин</p>
    <h3>Ингредиенты</h3><ul>${recipe.ingredients.map(item => `<li>${safe(item.name)}${item.quantity?' · '+safe(item.quantity):''}</li>`).join('')}</ul>
    <h3>Как приготовить</h3><ol>${recipe.steps.map(step => `<li>${safe(step)}</li>`).join('')}</ol>
    ${planned ? `<section class="space-recipe-missing" aria-live="polite">
      <h3>${missing.length ? 'Чего не хватает' : 'По записям всё есть'}</h3>
      ${missing.length ? `<ul>${missing.map(item => `<li>${safe(item.name)}${item.quantity?' · '+safe(item.quantity):''}</li>`).join('')}</ul>
        <p>Добавлено в «Срочные покупки» на экране «Сегодня».</p>` : ''}
    </section>` : ''}
    <div class="space-actions">
      <button class="primary" data-space-cook="${safe(recipe.id)}">Хочу приготовить</button>
      ${own ? `<button class="secondary" data-space-recipe-edit="${safe(recipe.id)}">Изменить рецепт</button>` : ''}
    </div>
    <details class="space-recipe-menu" ${planned ? 'open' : ''}><summary>Добавить в меню</summary>
      <form class="space-form" data-space-form="menu" data-recipe="${safe(recipe.id)}">
        <div class="planner-fields"><label class="planner-field">Дата<input type="date" name="date" value="${connectedMenuDate || day()}" required></label>
          <label class="planner-field">Приём пищи<select name="meal">${spaceMeals.map(meal => `<option>${meal}</option>`).join('')}</select></label></div>
        <button class="secondary" type="submit">Запланировать блюдо</button>
      </form>
    </details>
    <form class="space-form space-timer-form" data-space-form="timer" data-timer="kitchen">
      <label class="planner-field">Таймер (мин)<input type="number" name="minutes" value="${recipe.minutes}" min="1" max="720" required></label>
      <button class="secondary" type="submit">Запустить</button>
    </form>
  </div>`;
}

function spaceRecipeEditor(recipe = {}) {
  const categories = [...new Set([...Object.keys(recipeCatalog),...spaceData().categories])];
  return `<form class="space-form" data-space-form="recipe" data-id="${safe(recipe.id)}">
    <label class="planner-field">Название<input name="title" value="${safe(recipe.title)}" maxlength="100" required></label>
    <div class="planner-fields"><label class="planner-field">Категория<select name="category">${categories.map(category =>
      `<option ${category === (recipe.category || spaceRecipeFilter) ? 'selected' : ''}>${safe(category)}</option>`).join('')}</select></label>
      <label class="planner-field">Минуты<input type="number" name="minutes" value="${recipe.minutes ?? 15}" min="1" max="720" required></label></div>
    <label class="planner-field">Ингредиенты, по одному на строку
      <textarea name="ingredients" placeholder="Яйца — 2 шт." rows="4" maxlength="4000" required>${safe(recipe.ingredients?.map(item =>
        item.name+(item.quantity?' — '+item.quantity:'')).join('\n'))}</textarea></label>
    <label class="planner-field">Шаги, по одному на строку
      <textarea name="steps" rows="4" maxlength="6000" required>${safe(recipe.steps?.join('\n'))}</textarea></label>
    <button class="primary" type="submit">Сохранить рецепт</button>
    ${recipe.id ? `<button class="subtle danger" type="button" data-space-recipe-delete="${safe(recipe.id)}">Удалить рецепт</button>` : ''}
  </form>`;
}

function spaceTimerView(key) {
  if (!state[key]?.timer) return '';
  return `<div class="space-timer card"><h3>${key === 'bath' ? 'Таймер стирки' : 'Кухонный таймер'}</h3>
    <output data-space-clock="${key}">${spaceTimerLabel(state[key].timer)}</output>
    <button class="secondary" data-space-stop-timer="${key}">Остановить</button></div>`;
}

function spaceTimerLabel(end) {
  const seconds = Math.max(0,Math.ceil((end-Date.now())/1000));
  return Math.floor(seconds/60)+':'+String(seconds%60).padStart(2,'0');
}

function spaceChoreDefault(title,room,group) {
  const info = spaceGroups[room]?.[group];
  const preset = info?.chores.find(([name]) => name === title);
  return {title,category:info?.category ?? 'Дом',room,roomGroup:group,
    routineBlock:room === 'bath' && group === 'hygiene' ? 'morning' : 'day',
    suggestedMinutes:preset?.[1] ?? 10,roomReminderDays:preset?.[2] ?? 7,roomRemind:group === 'clean'};
}

function spaceTaskArea(task) {
  const registered = spaceGroups[task.room]?.[task.roomGroup];
  if (registered) return {room:task.room,group:task.roomGroup};
  if (task.room === '') return null;
  for (const [room,groups] of Object.entries(spaceGroups)) {
    for (const [group,config] of Object.entries(groups)) {
      if (config.chores.some(([title]) => recipeKey(title) === recipeKey(task.title))) return {room,group};
    }
  }
  return null;
}

function spaceChoreAddFromArea(title = '') {
  const {room,group} = spaceView;
  const preset = spaceChoreDefault(title,room,group);
  const existing = title && state.tasks.find(item => recipeKey(item.title) === recipeKey(title) &&
    (!item.room || item.room === room));
  const task = existing ? {...preset,...existing,room,roomGroup:group} : preset;
  plannerShow('editor',{task,origin:document.activeElement});
}

function spaceChores() {
  const {room,group} = spaceView;
  const info = spaceGroups[room][group];
  const tasks = state.tasks.filter(task => {
    const area = spaceTaskArea(task);
    return area?.room === room && area.group === group;
  });
  const ideas = info.chores.filter(([title]) => !tasks.some(task => recipeKey(task.title) === recipeKey(title)));
  return `<section class="space-world">${spaceHeader(info.title,spaceRooms[room])}
    <section class="card room-chores"><div class="space-heading"><h2>Дела</h2>
      <button class="secondary planner-block-add" data-space-chore="" aria-label="Добавить дело">${icon('plus')}</button></div>
      ${tasks.length ? `<ul class="planner-task-list">${tasks.map(task => task.enabled ? plannerTaskRow(task,day())
        : `<li><button class="secondary" data-planner-edit="${safe(task.id)}">${safe(task.title)} · выключено</button></li>`).join('')}</ul>`
      : '<p class="note">Здесь пока нет дел. Добавь свои или выбери из идей.</p>'}
      ${ideas.length ? `<details class="space-chore-ideas"><summary>Идеи для этого места</summary>
        <div class="space-actions">${ideas.map(([title]) => `<button class="choice" data-space-chore="${safe(title)}">${safe(title)}</button>`).join('')}</div>
      </details>` : ''}
    </section>
    ${group === 'laundry' ? `<section class="card"><h2>Стирка</h2>
      <form class="space-form space-timer-form" data-space-form="timer" data-timer="bath"><label class="planner-field">Таймер (мин)
        <input type="number" name="minutes" value="${state.bath?.minutes || 60}" min="1" max="720" required></label>
        <button class="secondary" type="submit">Запустить</button></form></section>${spaceTimerView('bath')}` : ''}
  </section>`;
}

function spaceWantsNotice(task) {
  return !!spaceTaskArea(task) && task.roomRemind === true && Number(task.roomReminderDays) >= 1;
}

function spaceChoreSince(task) {
  const anchor = task.roomSince || task.plan?.date;
  let last = '';
  for (const [key,done] of Object.entries(state.completed)) {
    if (done && key.slice(11) === task.id && key.slice(0,10) > last) last = key.slice(0,10);
  }
  return last || anchor || '';
}

function spaceChoreDue(task,date) {
  const since = spaceChoreSince(task);
  if (!spaceWantsNotice(task) || !plannerDateValid(since)) return false;
  const next = new Date(since+'T12:00:00');
  next.setDate(next.getDate()+Number(task.roomReminderDays));
  return routineDate(next) <= date;
}

function spaceChoreNotifications(now) {
  if (!plannerUnlocked()) return [];
  return state.tasks.filter(task => task.enabled && spaceWantsNotice(task)).flatMap(task => {
    const since = spaceChoreSince(task);
    if (!plannerDateValid(since)) return [];
    const area = spaceTaskArea(task);
    const interval = Number(task.roomReminderDays);
    const [hour,minute] = (routineTime(task.roomReminderTime) ? task.roomReminderTime : '18:00').split(':').map(Number);
    const dateFor = key => Date.parse(key+'T00:00:00Z');
    const elapsed = Math.floor((dateFor(routineDate(now))-dateFor(since))/86400000);
    const next = new Date(since+'T12:00:00');
    next.setDate(next.getDate()+Math.max(1,Math.floor(elapsed/interval))*interval);
    next.setHours(hour,minute,0,0);
    if (next <= now) next.setDate(next.getDate()+interval);
    return [{title:'AMORI · Давно не делали',body:task.title,
      schedule:{at:next,allowWhileIdle:true},extra:{task:task.id,date:routineDate(next),room:area.room,group:area.group}}];
  });
}

function spaceNavigate(next,route = 'world') {
  spaceDismissDialog();
  spaceView = next;
  tab = route;
  modal = '';
  render();
  scrollTo(0,0);
}

function spaceShowChoreRoom(room,group) {
  if (!spaceGroups[room]?.[group]) return;
  if ($('#task-planner-dialog')) plannerClose();
  if ($('#health-dialog')) healthClose();
  guidedId = '';
  spaceNavigate({room,page:'chores',group});
}

function spaceBack() {
  const now = Date.now();
  if (now-spaceBackAt < 280) return;
  spaceBackAt = now;
  const dialog = [...document.querySelectorAll('dialog[open]')].pop();
  if (dialog) {
    if (dialog === spaceDialog) spaceDismissDialog();
    else if (dialog.id === 'task-planner-dialog') plannerClose();
    else if (dialog.id === 'routine-dialog') routineCloseDialog();
    else if (dialog.id === 'health-dialog') healthClose();
    else if (dialog.id === 'finance-dialog') financeClose();
    else if (dialog.id === 'gcSheet') gcClose();
    else dialog.close();
    return;
  }
  if ($('#task-planner-dialog')) return plannerClose();
  if ($('#gcSheet')) return gcClose();
  if (guidedId) {
    guidedId = '';
    guideSettings = false;
    return render();
  }
  if (modal) {
    modal = '';
    return render();
  }
  if (plannerSetupEditing) {
    plannerSetupEditing = false;
    tab = 'today';
    return render();
  }
  if (!plannerUnlocked()) {
    if (!state.redesignOnboarded && wizard > 0) {
      state.wizard = --wizard;
      save();
      render();
    } else spaceConfirmExit(now);
    return;
  }
  if (connectedReturn()) return;
  if (tab === 'world' || tab === 'fridge') {
    if (spaceView.page === 'menu') return spaceNavigate({...spaceView,page:'book'});
    if (spaceView.page) return spaceNavigate({room:spaceView.room,page:''});
    if (spaceView.room) return spaceNavigate({room:'',page:''});
  }
  if (tab !== 'today') {
    spaceExitUntil = 0;
    return spaceNavigate({room:'',page:''},'today');
  }
  spaceConfirmExit(now);
}

function spaceConfirmExit(now) {
  if (!Capacitor.isNativePlatform()) return;
  if (now > spaceExitUntil) {
    spaceExitUntil = now+2600;
    notice('Смахни ещё раз, чтобы закрыть AMORI');
    return;
  }
  spaceExitUntil = 0;
  spaceShowDialog('Закрыть приложение?',`<div class="space-actions space-exit-actions">
    <button class="secondary" data-space-back>Остаться</button>
    <button class="primary" data-space-exit>Закрыть приложение</button></div>`);
}

function spaceRecipeById(value) {
  return spaceRecipes().find(recipe => recipe.id === value);
}

function spaceSubmit(event) {
  const form = event.target;
  const kind = form.dataset.spaceForm;
  if (!kind) return;
  event.preventDefault();
  const values = Object.fromEntries(new FormData(form));
  const title = values.title?.trim();
  const data = form.dataset;
  if (kind === 'shopping') {
    if (!title) return;
    spaceAddShopping(title,{store:data.store});
    if (!save()) return;
    form.reset();
    if (spaceDialog) {
      const list = spaceDialog.querySelector('[data-space-shopping-list]');
      list.innerHTML = spaceShoppingList(spaceShoppingRows(data.store),true);
      render();
      form.elements.title.focus();
    } else render();
    return;
  }
  if (kind === 'inventory') {
    if (!title || !spaceStores[data.store]) return;
    const existing = data.index !== '' ? state.foods[Number(data.index)] : null;
    const shelf = Number(values.shelf ?? data.shelf);
    if (!spaceStores[data.store].shelves[shelf]) return;
    const item = {...existing,id:existing?.id || id(),storage:data.store,shelf,title,qty:values.qty.trim(),expiry:values.expiry};
    if (existing) state.foods[Number(data.index)] = item;
    else state.foods.push(item);
  } else if (kind === 'category') {
    if (!title) return;
    if ([...Object.keys(recipeCatalog),...spaceData().categories].some(category => recipeKey(category) === recipeKey(title))) {
      notice('Такая категория уже есть');
      return;
    }
    spaceData().categories.push(title);
    spaceRecipeFilter = title;
  } else if (kind === 'recipe') {
    const lines = value => String(value).split('\n').map(line => line.trim()).filter(Boolean);
    const ingredients = lines(values.ingredients).map(recipeIngredient).filter(item => item.name);
    const steps = lines(values.steps);
    if (!title || !ingredients.length || !steps.length) {
      form.querySelector('input').focus();
      notice('Добавь название, ингредиенты и шаги');
      return;
    }
    const recipes = spaceData().recipes;
    const index = recipes.findIndex(recipe => recipe.id === data.id);
    const recipe = {id:data.id || id(),title,category:values.category,minutes:Number(values.minutes),ingredients,steps};
    if (index >= 0) {
      recipes[index] = recipe;
      for (const item of spaceData().menu.filter(item => item.recipeId === recipe.id)) item.title = recipe.title;
    } else recipes.push(recipe);
    spaceRecipeFilter = recipe.category;
  } else if (kind === 'menu') {
    const recipe = spaceRecipeById(data.recipe);
    if (!recipe || !plannerDateValid(values.date) || !spaceMeals.includes(values.meal)) return;
    const menu = spaceData().menu;
    if (!menu.some(item => item.recipeId === recipe.id && item.date === values.date && item.meal === values.meal)) {
      menu.push({id:id(),recipeId:recipe.id,title:recipe.title,date:values.date,meal:values.meal});
    }
    if (save()) {
      if (connectedMenuDate) connectedMenuDate = values.date;
      spaceNavigate({...spaceView,page:'menu'});
    }
    return;
  } else if (kind === 'timer') {
    const duration = Number(values.minutes);
    if (!Number.isInteger(duration) || duration < 1 || duration > 720) return;
    const key = data.timer;
    if (!['kitchen','bath'].includes(key)) return;
    const timer = state[key] ??= {};
    timer.minutes = duration;
    timer.timer = Date.now()+duration*60000;
    notice(key === 'bath' ? 'Таймер стирки запущен' : 'Кухонный таймер запущен');
  }
  if (!save()) return;
  spaceDismissDialog();
  render();
}

function spaceClick(event) {
  const button = event.target.closest('button');
  if (!button) return;
  const data = button.dataset;
  if (data.tab === 'world') {
    spaceView = {room:'',page:''};
    connectedMenuDate = '';
    return;
  }
  if (data.spaceBack !== undefined) {
    spaceBackAt = 0;
    spaceBack();
  } else if (data.spaceExit !== undefined) {
    spaceDismissDialog();
    Capacitor.Plugins?.App?.exitApp();
  } else if (data.spaceRoom && spaceRooms[data.spaceRoom]) {
    spaceNavigate({room:data.spaceRoom,page:''});
  } else if (data.spacePage && ['book','menu'].includes(data.spacePage)) {
    spaceNavigate({room:'kitchen',page:data.spacePage});
  } else if (data.spaceStore && spaceStores[data.spaceStore]) {
    spaceNavigate({room:spaceStores[data.spaceStore].room,page:'store',store:data.spaceStore,open:false});
  } else if (data.spaceGroup && spaceGroups[spaceView.room]?.[data.spaceGroup]) {
    spaceNavigate({...spaceView,page:'chores',group:data.spaceGroup});
  } else if (data.spaceDoor !== undefined) {
    spaceNavigate({...spaceView,open:!spaceView.open});
  } else if (data.spaceSticker === 'stock') {
    spaceNavigate({...spaceView,open:true});
  } else if (data.spaceSticker === 'shopping') {
    const store = spaceView.store;
    spaceShowDialog('Что купить',spaceShoppingForm(store)+
      `<div data-space-shopping-list>${spaceShoppingList(spaceShoppingRows(store),true)}</div>`);
  } else if (data.shopFinance !== undefined) {
    const item = state.shopping[Number(data.shopFinance)];
    if (item) financeOpenShopping(item);
  } else if (data.shopDone !== undefined) {
    const index = Number(data.shopDone);
    const item = state.shopping[index];
    if (!item) return;
    state.shopping.splice(index,1);
    save();
    if (spaceDialog?.querySelector('[data-space-shopping-list]')) {
      spaceDialog.querySelector('[data-space-shopping-list]').innerHTML = spaceShoppingList(spaceShoppingRows(spaceView.store),true);
    }
    render();
    notice('Отмечено как купленное');
  } else if (data.spaceShelf !== undefined) {
    const shelf = Number(data.spaceShelf);
    const store = spaceView.store;
    const label = spaceStores[store]?.shelves[shelf];
    if (label) spaceShowDialog(label,spaceInventoryForm(store,shelf));
  } else if (data.spaceInventoryEdit !== undefined) {
    const index = Number(data.spaceInventoryEdit);
    const item = state.foods[index];
    const store = spaceStores[spaceView.store];
    if (item && store) spaceShowDialog(item.title,spaceInventoryForm(spaceView.store,spaceShelfIndex(item,store),item,index));
  } else if (data.spaceEmpty !== undefined || data.spaceRemoveStock !== undefined) {
    const index = Number(data.spaceEmpty ?? data.spaceRemoveStock);
    const item = state.foods[index];
    if (!item) return;
    if (data.spaceEmpty !== undefined) spaceAddShopping(item.title,{store:item.storage || 'fridge'});
    state.foods.splice(index,1);
    save();
    spaceDismissDialog();
    render();
  } else if (data.spaceRecipe || data.spaceCook) {
    const recipe = spaceRecipeById(data.spaceRecipe || data.spaceCook);
    if (!recipe) return;
    if (data.spaceCook) {
      for (const item of recipeMissing(recipe)) spaceAddShopping(item.name,{urgent:true,quantity:item.quantity,recipe:recipe.title});
      save();
    }
    spaceShowDialog(recipe.title,spaceRecipeDetail(recipe,!!data.spaceCook));
  } else if (data.spaceRecipeNew !== undefined || data.spaceRecipeEdit) {
    const recipe = data.spaceRecipeEdit ? spaceRecipeById(data.spaceRecipeEdit) : undefined;
    spaceShowDialog(recipe ? 'Изменить рецепт' : 'Свой рецепт',spaceRecipeEditor(recipe));
  } else if (data.spaceRecipeDelete) {
    if (!confirm('Удалить рецепт и его позиции в меню?')) return;
    const store = spaceData();
    store.recipes = store.recipes.filter(recipe => recipe.id !== data.spaceRecipeDelete);
    store.menu = store.menu.filter(item => item.recipeId !== data.spaceRecipeDelete);
    save();
    spaceDismissDialog();
    render();
  } else if (data.spaceCategoryNew !== undefined) {
    spaceShowDialog('Новая категория',`<form class="space-form" data-space-form="category">
      <label class="planner-field">Название<input name="title" maxlength="70" required></label>
      <button class="primary" type="submit">Создать</button></form>`);
  } else if (data.spaceMenuAll !== undefined) {
    connectedMenuDate = '';
    render();
  } else if (data.spaceMenuRemove) {
    const store = spaceData();
    store.menu = store.menu.filter(item => item.id !== data.spaceMenuRemove);
    save();
    render();
  } else if (data.spaceChore !== undefined) {
    spaceChoreAddFromArea(data.spaceChore);
  } else if (data.spaceStopTimer) {
    state[data.spaceStopTimer].timer = 0;
    save();
    render();
  }
}

function installSpaces() {
  document.addEventListener('click',spaceClick,true);
  document.addEventListener('submit',spaceSubmit);
  document.addEventListener('change',event => {
    if (event.target.matches('[data-space-recipe-filter]')) {
      spaceRecipeFilter = event.target.value;
      render();
      $('[data-space-recipe-filter]')?.focus({preventScroll:true});
    }
  });

  let touch;
  document.addEventListener('touchstart',event => {
    const point = event.touches[0];
    const noGesture = event.target.closest('input, textarea, select, [contenteditable], [data-no-back-gesture], .health-table-wrap, .world-stage');
    touch = !noGesture && event.touches.length === 1 && point.clientX < 56
      ? {x:point.clientX,y:point.clientY} : null;
  },{passive:true});
  document.addEventListener('touchcancel',() => {touch = null;},{passive:true});
  document.addEventListener('touchend',event => {
    if (!touch) return;
    const point = event.changedTouches[0];
    const dx = point.clientX-touch.x;
    const dy = Math.abs(point.clientY-touch.y);
    touch = null;
    if (dx >= 85 && dy < Math.min(60,dx*0.55)) spaceBack();
  },{passive:true});
  if (Capacitor.isNativePlatform()) {
    Promise.resolve(Capacitor.Plugins?.App?.addListener('backButton',spaceBack)).catch(error => console.error('AMORI back gesture:',error));
  }
  setInterval(() => {
    for (const key of ['kitchen','bath']) {
      const timer = state[key];
      if (!timer?.timer) continue;
      const clock = document.querySelector(`[data-space-clock="${key}"]`);
      if (clock) clock.textContent = spaceTimerLabel(timer.timer);
      if (timer.timer <= Date.now()) {
        timer.timer = 0;
        clock?.closest('.space-timer').remove();
        save();
        notice(key === 'bath' ? 'Стирка завершилась' : 'Кухонный таймер завершился');
      }
    }
  },1000);
}
