const supportTopics = {
  energy:{
    label:'Мало сил',
    message:'Можно выбрать совсем небольшой шаг и на этом остановиться.',
    steps:[
      ['Сделать глоток воды',1,'Если вода рядом, сделай глоток. Можно оставить стакан там, где он будет под рукой.'],
      ['Открыть шторы',1,'Если хочется света, можно открыть шторы или пересесть ближе к окну.'],
      ['Выбрать одно простое дело',3,'Например, убрать одну чашку или открыть окно. Остальное может подождать.'],
      ['Побыть в покое',2,'Можно сесть или лечь так, как удобно, и просто взять паузу.'],
    ],
    source:'low',
  },
  anxiety:{
    label:'Тревожно',
    message:'Выбери то, что сейчас ощущается посильным. Можно закрыть упражнение в любой момент.',
    steps:[
      ['Найти опору',1,'Если удобно, почувствуй, как ноги касаются пола или тело опирается на стул. Заметь один предмет перед собой.'],
      ['Замечать, что вокруг',2,'Посмотри вокруг и назови несколько вещей, которые видишь. Выбери один звук или ощущение, которое спокойно замечать.'],
      ['Выписать одну тревогу',2,'Раздели лист на две части. Что меня беспокоит? Есть ли один шаг, который я могу сделать сегодня?'],
      ['Сделать паузу от потока информации',5,'Отложи вкладку или чат, если они перегружают. Вернуться можно, когда захочется.'],
    ],
    source:'stress',
  },
  focus:{
    label:'Сложно начать',
    message:'Попробуй убрать одно препятствие или выделить несколько минут на начало.',
    steps:[
      ['Подготовить место',3,'Оставь рядом только то, что нужно для первого шага. Если мешает шум, можно сменить место или использовать наушники.'],
      ['Открыть нужный файл или предмет',1,'Назови первое физическое действие: открыть книгу, достать пакет или положить одежду рядом. Сделай только его.'],
      ['Поработать 5 минут',5,'Выбери одно действие. По окончании таймера реши, продолжать ли, сделать паузу или закончить.'],
      ['Записать просьбу',2,'Если инструкция потерялась в разговоре, можно попросить прислать её текстом.'],
    ],
    source:'focus',
  },
  sensory:{
    label:'Слишком много всего',
    message:'У разных людей разные ощущения. Можно выбрать, какие звуки, свет или прикосновения уменьшить.',
    steps:[
      ['Уменьшить один раздражитель',2,'Если возможно, приглуши свет, убавь звук или отойди в более тихое место.'],
      ['Побыть в знакомом месте',3,'Выбери место, вещь или фактуру, с которой тебе спокойно. Можно убрать телефон и остаться там на пару минут.'],
      ['Сказать, что нужна пауза',1,'Короткая фраза на выбор: «Мне нужно несколько минут в тишине, я вернусь».'],
    ],
    source:'sensory',
  },
  sleep:{
    label:'Пора отдыхать',
    message:'Вместо большого вечернего плана можно выбрать один знакомый и спокойный сигнал к отдыху.',
    steps:[
      ['Настроить свет на вечер',2,'Если так комфортнее, оставь мягкий свет и убери яркий экран из поля зрения.'],
      ['Выписать на завтра одну вещь',2,'Запиши то, о чём боишься забыть. К этому можно вернуться завтра.'],
      ['Выбрать тихое занятие',5,'Можно полистать книгу, поставить спокойную музыку или просто дать себе время без задач.'],
    ],
    source:'sleep',
  },
  connection:{
    label:'Хочется поговорить',
    message:'Можно рассказать столько, сколько комфортно, или попросить о конкретной помощи.',
    steps:[
      ['Придумать первую фразу',2,'Например: «Мне непросто. Можешь немного побыть на связи?» Можно сначала записать это для себя.'],
      ['Записать, какая помощь нужна',3,'Например, чтобы выслушали, помогли с одним делом или побыли рядом. Это можно сказать коротко.'],
      ['Подготовить вопросы к встрече',5,'Вспомни, что в последнее время мешает жить и о чём хотелось бы спросить специалиста. Можно записать два-три пункта.'],
    ],
    source:'help',
  },
};
const supportSources = {
  stress:{title:'Как справляться со стрессом',publisher:'ВОЗ · есть русский перевод',
    url:'https://www.who.int/publications/i/item/9789240003927',
    summary:'Иллюстрированное руководство с практиками заземления, наблюдения за мыслями и действий в согласии со своими ценностями.'},
  low:{title:'Что можно попробовать при снижении настроения',publisher:'NHS · на английском',
    url:'https://www.nhs.uk/every-mind-matters/mental-health-issues/low-mood/',
    summary:'Повседневные небольшие действия, сон и поддержка других людей. Есть ориентиры, когда стоит попросить помощи.'},
  focus:{title:'СДВГ и адаптация среды',publisher:'NICE · на английском',
    url:'https://www.nice.org.uk/guidance/ng87/chapter/recommendations#ng87-terms-used-in-this-guideline',
    summary:'Примеры адаптаций: меньше шума и отвлекающих факторов, короткие периоды концентрации с перерывами, письменные инструкции.'},
  sensory:{title:'Сенсорные различия',publisher:'National Autistic Society · на английском',
    url:'https://www.autism.org.uk/advice-and-guidance/about-autism/sensory-processing',
    summary:'Как могут отличаться реакции на звуки, свет и другие ощущения, и как подобрать изменения среды под себя.'},
  sleep:{title:'Привычки, которые помогают заснуть',publisher:'NHS · на английском',
    url:'https://www.nhs.uk/every-mind-matters/mental-health-issues/sleep/',
    summary:'Спокойное время перед сном, условия в комнате и регулярный ритм сна, если он подходит твоему распорядку.'},
  help:{title:'Забота о психическом здоровье',publisher:'NIMH · на английском',
    url:'https://www.nimh.nih.gov/health/topics/caring-for-your-mental-health',
    summary:'Идеи для повседневной поддержки, общения и разговора со специалистом, если трудности продолжаются и мешают повседневной жизни.'},
};
const supportFeelings = ['Тяжело','Тревожно','Мало сил','Раздражение','Спокойно','Радостно'];
let supportTopic = 'energy', supportPage = 'steps', supportDay, supportIndex = 0, supportTimer = 0;

function supportKey() { return supportDay || day(); }

function supportRecord(key) { return state.supportLog?.[key]; }

function supportSourceCard(key) {
  const item = supportSources[key];
  return `<article class="support-source">
    <small>${item.publisher}</small><h3>${item.title}</h3><p class="note">${item.summary}</p>
    <a class="secondary support-external" href="${item.url}" target="_blank" rel="noopener noreferrer">Открыть материал <span class="support-sr">«${item.title}»</span></a>
  </article>`;
}

function supportPageView() {
  const key = supportKey();
  const record = supportRecord(key);
  const previousMood = state.calendarLogs?.[key]?.mood;
  const titleDate = new Date(key+'T12:00:00').toLocaleDateString('ru',{day:'numeric',month:'long'});
  const topics = Object.entries(supportTopics);
  return `<section class="support-workspace">
    <div class="support-hero"><h1>Опора</h1><p>Место для паузы и коротких шагов в своём темпе.</p></div>
    <div class="support-tabs" role="group" aria-label="Разделы Опоры">
      ${[['steps','Что поможет сейчас'],['record','Отметка дня'],['articles','Что почитать']].map(([value,label]) =>
        `<button class="choice ${value===supportPage?'picked':''}" data-support-page="${value}" aria-pressed="${value===supportPage}">${label}</button>`).join('')}
    </div>
    ${supportPage === 'articles' ? `<section class="card support-card"><h2>Что почитать</h2>
      ${Object.keys(supportSources).map(supportSourceCard).join('')}</section>`
      : supportPage === 'record' ? `<section class="card support-card"><h2>Отметка дня</h2><p class="note">${titleDate}</p>
        ${previousMood && !record ? `<p class="note">Ранее в календаре · ${safe(previousMood)}</p>` : ''}
        <form id="support-record">
          <fieldset><legend>Как сейчас? Можно выбрать несколько</legend><div class="support-topics">${supportFeelings.map(feeling =>
            `<label class="choice"><input name="feeling" type="checkbox" value="${feeling}" ${record?.feelings?.includes(feeling)?'checked':''}>
              <span>${feeling}</span></label>`).join('')}</div></fieldset>
          <label class="planner-field">Что хочется сохранить для себя?
            <textarea name="note" rows="4" maxlength="1600" placeholder="Например, что помогло сегодня">${safe(record?.note)}</textarea></label>
          <p class="note">Заметка хранится в приложении и входит в резервную копию. В календаре видна только отметка о записи.</p>
          <p data-support-error role="alert"></p>
          <div class="support-actions"><button class="primary" type="submit">Сохранить</button>
            ${record ? '<button class="subtle danger" type="button" data-support-delete>Удалить отметку</button>' : ''}</div>
        </form></section>`
      : `<section class="card support-card"><h2>Что ближе сейчас?</h2>
        <div class="support-topics" role="group" aria-label="Ситуации">${topics.map(([value,topic]) =>
          `<button class="choice ${value===supportTopic?'picked':''}" data-support-topic="${value}" aria-pressed="${value===supportTopic}">${topic.label}</button>`).join('')}</div>
        ${supportStepView()}</section>`}
    ${supportPage !== 'articles' ? '<div class="support-actions"><button class="secondary" data-tab="diary">Открыть дневник</button><button class="secondary" data-tab="settings">Данные и настройки</button></div>' : ''}
  </section>`;
}

function supportStepView() {
  const topic = supportTopics[supportTopic];
  const [title,minutes,description] = topic.steps[supportIndex];
  const time = Math.max(0,Math.ceil((supportTimer-Date.now())/1000));
  return `<p class="support-intro note">${topic.message}</p><div class="support-step-select" role="group" aria-label="Варианты шага">
    ${topic.steps.map(([name],index) => `<button class="choice ${index===supportIndex?'picked':''}" data-support-step="${index}" aria-pressed="${index===supportIndex}">${name}</button>`).join('')}
  </div>
  <div class="support-step"><h3>${title}</h3><p>${description}</p>
    <div class="support-actions"><button class="primary" data-support-start>${time?'Остановить таймер':`Пауза ${minutes} мин`}</button>
      <button class="secondary" data-support-plan>Добавить в планы</button></div>
    <output id="support-clock" ${time?'':'hidden'}>${supportClockText(time)}</output>
  </div>
  <details class="support-source-details"><summary>Откуда идея</summary>${supportSourceCard(topic.source)}</details>`;
}

function supportClockText(time) {
  return Math.floor(time/60)+':'+String(time%60).padStart(2,'0');
}

function supportOpen(key = day(),page = 'steps') {
  supportDay = plannerDateValid(key) ? key : day();
  supportPage = page;
  tab = 'support';
  modal = '';
  render();
  scrollTo(0,0);
}

function installSupport() {
  document.addEventListener('click',event => {
    const button = event.target.closest('button');
    if (!button) return;
    const d = button.dataset;
    if (d.supportOpen) {
      supportOpen(d.supportDate || day(),d.supportOpen);
    } else if (d.supportPage) {
      supportPage = d.supportPage;
      render();
      document.querySelector(`[data-support-page="${supportPage}"]`)?.focus({preventScroll:true});
    } else if (d.supportTopic && supportTopics[d.supportTopic]) {
      supportTopic = d.supportTopic;
      supportIndex = 0;
      supportTimer = 0;
      render();
      document.querySelector(`[data-support-topic="${supportTopic}"]`)?.focus({preventScroll:true});
    } else if (d.supportStep !== undefined) {
      supportIndex = Number(d.supportStep);
      supportTimer = 0;
      render();
      document.querySelector(`[data-support-step="${supportIndex}"]`)?.focus({preventScroll:true});
    } else if (d.supportStart !== undefined) {
      supportTimer = supportTimer ? 0 : Date.now()+supportTopics[supportTopic].steps[supportIndex][1]*60000;
      render();
      $('[data-support-start]')?.focus({preventScroll:true});
    } else if (d.supportPlan !== undefined) {
      const [title,minutes,note] = supportTopics[supportTopic].steps[supportIndex];
      plannerShow('editor',{origin:button,date:day(),task:{title,suggestedMinutes:minutes,note,category:'Самочувствие',frequency:'once'}});
    } else if (d.supportDelete !== undefined) {
      const previous = state.supportLog;
      const next = {...previous};
      delete next[supportKey()];
      state.supportLog = next;
      if (save()) render();
      else state.supportLog = previous;
    }
  });
  document.addEventListener('submit',event => {
    if (event.target.id !== 'support-record') return;
    event.preventDefault();
    const data = new FormData(event.target);
    const note = String(data.get('note')).trim();
    const feelings = data.getAll('feeling').filter(value => supportFeelings.includes(value));
    if (!note && !feelings.length) {
      event.target.querySelector('[data-support-error]').textContent = 'Можно выбрать ощущение или написать пару слов.';
      return;
    }
    const previous = state.supportLog;
    state.supportLog = {...previous,[supportKey()]:{note,feelings}};
    if (!save()) {
      state.supportLog = previous;
      return;
    }
    render();
    notice('Отметка сохранена');
  });
  setInterval(() => {
    if (!supportTimer) return;
    const time = Math.max(0,Math.ceil((supportTimer-Date.now())/1000));
    const clock = $('#support-clock');
    if (time) {
      if (clock) clock.textContent = supportClockText(time);
      return;
    }
    supportTimer = 0;
    if (!clock) return;
    clock.textContent = 'Пауза завершилась';
    const button = $('[data-support-start]');
    if (button) button.textContent = 'Повторить паузу';
  },500);
}
