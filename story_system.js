(() => {
  'use strict';

  const PORTRAITS = {
    player:       { name: 'Ты',             role: 'Уличный гонщик',     tag: 'ИГРОК',   col: '#4da3ff', img: 'assets/portraits/player.webp' },
    sanka:        { name: 'Санька',         role: 'Друг и напарник',    tag: 'САНЬКА',  col: '#3cc47c', img: 'assets/portraits/sanka.webp' },
    zhora:        { name: 'Жора Связной',   role: 'Смотрящий стартов',  tag: 'СВЯЗНОЙ', col: '#e5a443', img: 'assets/portraits/zhora.webp' },
    kira:         { name: 'Кира GT',        role: 'Механик Промзоны',   tag: 'МЕХАНИК', col: '#4da3ff', img: 'assets/portraits/kira.webp' },
    boss_korshun: { name: 'Коршун',         role: 'Король Центра',      tag: 'ГЛАВА 1', col: '#e5a443', img: 'assets/portraits/boss_korshun.webp' },
    boss_valera:  { name: 'Валера Дизель',  role: 'Хозяин Промзоны',    tag: 'ГЛАВА 2', col: '#d13b4c', img: 'assets/portraits/boss_valera.webp' },
    boss_moryak:  { name: 'Моряк',          role: 'Смотрящий Порта',    tag: 'ГЛАВА 3', col: '#4da3ff', img: 'assets/portraits/boss_moryak.webp' },
    boss_sneg:    { name: 'Снежный Барс',   role: 'Призрак Перевала',   tag: 'ГЛАВА 4', col: '#7db4e8', img: 'assets/portraits/boss_sneg.webp' },
    boss_voron:   { name: 'Ворон',          role: 'Глава Синдиката',    tag: 'ГЛАВА 5', col: '#d13b4c', img: 'assets/portraits/boss_voron.webp' },
    rogov:        { name: 'Капитан Рогов',  role: 'Отдел «Перехват»',   tag: 'ПЕРЕХВАТ', col: '#4da3ff', img: 'assets/portraits/rogov.webp' },
    boss_rogov:   { name: 'Капитан Рогов',  role: 'Отдел «Перехват»',   tag: 'ГЛАВА 6', col: '#4da3ff', img: 'assets/portraits/boss_rogov.webp' },
    boss_taras:   { name: 'Тарас Ржавый',   role: 'Вожак «Ржавых»',     tag: 'ГЛАВА 7', col: '#c4622d', img: 'assets/portraits/boss_taras.webp' },
    boss_mika:    { name: 'Мика Дрифт',     role: 'Королева Перевала',  tag: 'ГЛАВА 8', col: '#d65db1', img: 'assets/portraits/boss_mika.webp' },
    boss_arhitektor: { name: 'Архитектор',  role: 'Хозяин Закрытого круга', tag: 'ФИНАЛ', col: '#e5e8f0', img: 'assets/portraits/boss_arhitektor.webp' }
  };

  // Расширенная сюжетная кампания: 5 глав, 3 этапа в каждой главе, ролики между заездами
  const CHAPTERS = [
    {
      id: 0,
      title: 'Глава 1 · Подъём со дна',
      dk: 0,
      bossId: 'boss_korshun',
      summary: 'Санька вытаскивает тебя на ночные старты Центра. Пройди квалификацию, проверься у связного Жоры и брось вызов Коршуну.',
      steps: [
        {
          id: 'c0_s0', kind: 'race', title: 'Ночной старт Центра',
          rivalName: 'Костя Клён', tier: 'street', hpMul: 0.90, dist: 402, wet: 0, prize: 14000,
          preCutscene: [
            { who: 'sanka', text: 'Первый шаг — заявить о себе в Центре. Костя Клён держит открытую линию, его машина резкая со старта, но сдаёт на третьей передаче.' },
            { who: 'player', text: 'Принял. Прогреваю резину и забираю первый старт.' }
          ],
          postCutscene: [
            { who: 'sanka', text: 'Чисто прошёл. Нас уже заметил Жора — связной Коршуна. Он хочет проверить, не случайная ли это победа.' }
          ]
        },
        {
          id: 'c0_s1', kind: 'race', title: 'Проверка связного Жоры',
          rivalName: 'Жора Связной', tier: 'street', hpMul: 0.93, dist: 402, wet: 0, prize: 22000,
          preCutscene: [
            { who: 'zhora', text: 'Санька за тебя ручается, но мне плевать на слова. Коршун не выходит против тех, кто не умеет переключаться в зелёную зону.' },
            { who: 'zhora', text: 'Выиграешь мой проверочный заезд на 402 метра — передам ему твой вызов лично.' }
          ],
          postCutscene: [
            { who: 'zhora', text: 'Ладно, темп у тебя настоящий. Я звоню Коршуну — он ждёт на центральной прямой. Подтяни машину в мастерской до PI 130 и выходи.' },
            { who: 'sanka', text: 'Вот он, твой шанс. Коршун рвёт со старта, но сдувается после 250 метров. Не перекрути первую передачу и оставь нитро на вторую половину.' }
          ]
        },
        { id: 'c0_boss', kind: 'boss', title: 'Вызов Коршуна', bossId: 'boss_korshun' }
      ]
    },
    {
      id: 1,
      title: 'Глава 2 · Железо Промзоны',
      dk: 1,
      bossId: 'boss_valera',
      summary: 'После победы над Коршуном открывается дорога в Промзону. Кира поможет разобрать двойной наддув Валеры Дизеля.',
      steps: [
        {
          id: 'c1_s0', kind: 'race', title: 'Тестовый заезд Промзоны',
          rivalName: 'Макс Стрип', tier: 'pro', hpMul: 0.93, dist: 402, wet: 0, prize: 34000,
          preCutscene: [
            { who: 'kira', text: 'Слышала про Центр. В Промзоне всё жёстче: здесь машины строят на давлении, а не на заводских моторах.' },
            { who: 'kira', text: 'Прокатись с Максом — заодно посмотришь, держит ли твоя коробка высокий момент.' }
          ],
          postCutscene: [
            { who: 'kira', text: 'Мотор тянет ровно. У Валеры Дизеля два всплеска наддува в середине прямой — ставь Овербуст и береги турбину от перегрева.' }
          ]
        },
        { id: 'c1_boss', kind: 'boss', title: 'Вызов Валеры Дизеля', bossId: 'boss_valera' }
      ]
    },
    {
      id: 2,
      title: 'Глава 3 · Доки и Контрабанда',
      dk: 4,
      bossId: 'boss_moryak',
      summary: 'Санька влип в долг в Порту. На мокром бетоне побеждает не мощность, а мягкая подвеска и чистый зацеп.',
      steps: [
        {
          id: 'c2_s0', kind: 'race', title: 'Мокрый бетон Доков',
          rivalName: 'Артём Буст', tier: 'pro', hpMul: 0.94, dist: 402, wet: 1, prize: 52000,
          preCutscene: [
            { who: 'sanka', text: 'Брат, в Порту на меня повесили старый долг. Моряк согласен закрыть вопрос на прямой, но трасса залита дождём.' },
            { who: 'player', text: 'Не переживай. Сначала проверю зацеп на мокром бетоне, потом заберу заезд у Моряка.' }
          ],
          postCutscene: [
            { who: 'sanka', text: 'Отлично держишь мокрую полосу! Моряк уже выкатил машину к причалу.' }
          ]
        },
        { id: 'c2_boss', kind: 'boss', title: 'Вызов Моряка', bossId: 'boss_moryak' }
      ]
    },
    {
      id: 3,
      title: 'Глава 4 · Ночной Перевал',
      dk: 2,
      bossId: 'boss_sneg',
      summary: 'Холодный горный асфальт и испытание идеальных переключений против Снежного Барса.',
      steps: [
        {
          id: 'c3_s0', kind: 'race', title: 'Квалификация на Перевале',
          rivalName: 'Кира GT', tier: 'elite', hpMul: 0.96, dist: 402, wet: 1, prize: 85000,
          preCutscene: [
            { who: 'kira', text: 'На Перевале асфальт ледяной. Снежный Барс почти не ошибается — потренируйся со мной в ритме переключений.' }
          ],
          postCutscene: [
            { who: 'kira', text: 'Готов. Каждое попадание в зелёную зону на Перевале даст тебе лишние метры.' }
          ]
        },
        { id: 'c3_boss', kind: 'boss', title: 'Вызов Снежного Барса', bossId: 'boss_sneg' }
      ]
    },
    {
      id: 4,
      title: 'Глава 5 · Вершина Синдиката',
      dk: 6,
      bossId: 'boss_voron',
      summary: 'Финальный рывок на 804 метрах в Элитном районе против главы Синдиката — Ворона.',
      steps: [
        {
          id: 'c4_s0', kind: 'race', title: 'Отбор элиты на 804 м',
          rivalName: 'Виктор Синдикат', tier: 'elite', hpMul: 0.97, dist: 804, wet: 0, prize: 160000,
          preCutscene: [
            { who: 'sanka', text: 'Помнишь, с чего мы начинали в съёмной однушке? Осталось два заезда до вершины города.' },
            { who: 'player', text: 'Настраиваю длинную главную пару под 804 метра. Идём до конца.' }
          ],
          postCutscene: [
            { who: 'sanka', text: 'Ворон принял вызов. Весь город сегодня смотрит эту прямую.' }
          ]
        },
        { id: 'c4_boss', kind: 'boss', title: 'Финал: Ворон', bossId: 'boss_voron' }
      ]
    },
    {
      id: 5, title: 'Глава 6 · Тень Короны', dk: 6, bossId: 'boss_rogov',
      summary: 'После падения Ворона город делят. Перехват, кланы и одиночки. Выбери сторону.',
      steps: [
        {
          id: 'c5_s0', kind: 'race', title: 'Ночь без короля',
          rivalName: 'Лёха Бетон', tier: 'pro', hpMul: 0.97, dist: 402, wet: 0, prize: 210000,
          preCutscene: [
            { who: 'sanka', text: 'Ворон пал, и в Центре начался передел. Каждый хочет его место.' },
            { who: 'player', text: 'Тогда начнём с тех, кто громче всех.' }
          ],
          postCutscene: [
            { who: 'sanka', text: 'Весь город говорит про тебя. К тебе уже едут с предложениями.' }
          ]
        },
        {
          id: 'c5_choice', kind: 'choice', title: 'Сделка в тени',
          slides: [
            { who: 'rogov', text: 'Меня зовут капитан Рогов, отдел «Перехват». Мне нужен человек, который знает улицы изнутри.' },
            { who: 'sanka', text: 'Ржавые тоже звонили. Тарас предлагает долю в Промзоне.' },
            { who: 'player', text: 'Выбор за мной. Решу сам.' }
          ],
          options: [
            { id: 'police', label: 'Помогать «Перехвату»', desc: 'Деньги и защита от розыска. Клан «Ржавые» станет врагом.', faction: 'police', reward: { cash: 150000, rep: 0, cases: 0 }, after: [{ who: 'rogov', text: 'Разумный выбор. Первое задание ты получишь от меня лично.' }] },
            { id: 'clan', label: 'Войти в клан «Ржавые»', desc: 'Кейс и район. Перехват начнёт охоту за тобой.', faction: 'clan', reward: { cash: 0, rep: 0, cases: 1 }, after: [{ who: 'sanka', text: 'Тарас ждёт на Промзоне. Но закон теперь смотрит и на тебя.' }] },
            { id: 'solo', label: 'Остаться одиночкой', desc: 'Репутация и никаких обязательств. Но без союзников.', faction: 'solo', reward: { cash: 0, rep: 60, cases: 0 }, after: [{ who: 'sanka', text: 'Сам по себе. Опасно, зато свободно.' }] }
          ]
        },
        {
          id: 'c5_s1', kind: 'race', title: 'Проверка на дороге',
          rivalName: 'Сержант Громов', tier: 'pro', hpMul: 0.97, dist: 402, wet: 0, prize: 260000,
          preCutscene: [
            { who: 'rogov', text: 'Сержант Громов проверит твой темп. Ты ему не нравишься.', ifFaction: 'police' },
            { who: 'sanka', text: 'Ржавые проверяют новичка. Не подведи.', ifFaction: 'clan' },
            { who: 'sanka', text: 'Одиночки всегда проходят проверку первыми. Удачи.', ifFaction: 'solo' }
          ],
          postCutscene: [
            { who: 'sanka', text: 'Темп у тебя есть. Рогов теперь не сводит глаз.' }
          ]
        },
        { id: 'c5_boss', kind: 'boss', title: 'Вызов капитана Рогова', bossId: 'boss_rogov' }
      ]
    },
    {
      id: 6, title: 'Глава 7 · Война кланов', dk: 1, bossId: 'boss_taras',
      summary: 'Ржавые держат Промзону. Отними район заездами.',
      steps: [
        {
          id: 'c6_s0', kind: 'race', title: 'Разведка Промзоны',
          rivalName: 'Гоша Болт', tier: 'pro', hpMul: 0.97, dist: 402, wet: 0, prize: 320000,
          preCutscene: [
            { who: 'sanka', text: 'Клан держит три точки. Начнём с самой слабой.' },
            { who: 'player', text: 'Беру её на скорости.' }
          ],
          postCutscene: [
            { who: 'sanka', text: 'Одна точка наша. Ржавые уже в курсе.' }
          ]
        },
        {
          id: 'c6_s1', kind: 'race', title: 'Удар по гаражам',
          rivalName: 'Витя Гайка', tier: 'elite', hpMul: 0.97, dist: 402, wet: 0, prize: 410000,
          preCutscene: [
            { who: 'sanka', text: 'Вторая точка у них сильнее. Не гони в лоб.' },
            { who: 'rogov', text: 'Перехват прикроет тебя от патрулей на Промзоне.', ifFaction: 'police' },
            { who: 'sanka', text: 'Свои из клана подсказали слабое место Тараса.', ifFaction: 'clan' }
          ],
          postCutscene: [
            { who: 'sanka', text: 'Две точки. Тарас вышел сам.' }
          ]
        },
        { id: 'c6_boss', kind: 'boss', title: 'Вызов Тараса Ржавого', bossId: 'boss_taras' }
      ]
    },
    {
      id: 7, title: 'Глава 8 · Танец на Перевале', dk: 2, bossId: 'boss_mika',
      summary: 'Дрифт-сцена Перевала. Мокрый асфальт и боковой занос.',
      steps: [
        {
          id: 'c7_s0', kind: 'race', title: 'Серпантин',
          rivalName: 'Яна Штопор', tier: 'elite', hpMul: 0.97, dist: 402, wet: 1, prize: 480000,
          preCutscene: [
            { who: 'sanka', text: 'Перевал не прощает резких движений. Держи ровный газ.' }
          ],
          postCutscene: [
            { who: 'sanka', text: 'Мика следит за тобой. Она не пускает случайных.' }
          ]
        },
        {
          id: 'c7_s1', kind: 'race', title: 'Ночной спуск',
          rivalName: 'Мира Заноса', tier: 'elite', hpMul: 0.97, dist: 402, wet: 1, prize: 560000,
          preCutscene: [
            { who: 'player', text: 'Мягкая подвеска, плавный старт.' }
          ],
          postCutscene: [
            { who: 'sanka', text: 'Тебя пустят к Мике. Береги резину.' }
          ]
        },
        { id: 'c7_boss', kind: 'boss', title: 'Вызов Мики Дрифт', bossId: 'boss_mika' }
      ]
    },
    {
      id: 8, title: 'Глава 9 · Закрытый круг', dk: 4, bossId: 'boss_arhitektor',
      summary: 'Человек, который строил систему. Финал сезона на 804 метрах.',
      steps: [
        {
          id: 'c8_s0', kind: 'race', title: 'Отбор Закрытого круга',
          rivalName: 'Эльдар Чертёж', tier: 'elite', hpMul: 0.97, dist: 804, wet: 0, prize: 720000,
          preCutscene: [
            { who: 'sanka', text: 'В закрытый круг пускают только по приглашению. Ты его получил.' }
          ],
          postCutscene: [
            { who: 'sanka', text: 'Один заезд до Архитектора.' }
          ]
        },
        {
          id: 'c8_choice', kind: 'choice', title: 'Последний выбор',
          slides: [
            { who: 'rogov', text: 'Архитектор опасен. Скажи слово, и «Перехват» вмешается.', ifFaction: 'police' },
            { who: 'sanka', text: 'Ржавые прикроют тебя на финише, если попросишь.', ifFaction: 'clan' },
            { who: 'player', text: 'Это моя гонка. Дальше сам.', ifFaction: 'solo' }
          ],
          options: [
            { id: 'fair', label: 'Честный заезд', desc: 'Ты против него один на один. Больше репутации.', faction: 'fair', reward: { cash: 0, rep: 100, cases: 0 }, after: [{ who: 'sanka', text: 'Тогда по-честному, на прямой.' }] },
            { id: 'deal', label: 'Принять помощь', desc: 'Союзники расчистят трассу. Больше денег, но осадок остаётся.', faction: 'deal', reward: { cash: 500000, rep: 0, cases: 0 }, after: [{ who: 'sanka', text: 'Трасса чистая. Но запомни, чем это оплачено.' }] }
          ]
        },
        { id: 'c8_boss', kind: 'boss', title: 'Финал: Архитектор', bossId: 'boss_arhitektor' }
      ]
    }
  ];

  // 3 чётких способа победить каждого босса
  const BOSS_TACTICS = {
    boss_korshun: [
      { title: '1. Тайминг КПП',    desc: 'Переключайся строго в зелёной зоне (85–96% RPM) — каждый идеальный шифт даёт доп. ускорение.' },
      { title: '2. Нитро на 200 м', desc: 'Коршун силён на старте, но сдувается после 230 м. Сохрани N2O / Овербуст на вторую половину прямой.' },
      { title: '3. Чистый старт',   desc: 'Не перекручивай мотор на светофоре (держи ниже 90% RPM), чтобы не уйти в букс.' }
    ],
    boss_valera: [
      { title: '1. Контроль передува', desc: 'Отвечай Овербустом между 55% и 85% дистанции, отпуская на 85–90% нагрева.' },
      { title: '2. Зелёные шифты',     desc: 'Не переключайся рано — турбояма на 2–3 передаче сразу отдаёт преимущество Валере.' },
      { title: '3. Настройка КПП',     desc: 'Подбери главную пару 3.6–4.1 и сцепление уровня 3+ в мастерской.' }
    ],
    boss_moryak: [
      { title: '1. Мягкий старт',     desc: 'На мокром бетоне перегазовка выше 87% RPM срывает колёса — стартуй плавно.' },
      { title: '2. Подвеска под дождь',desc: 'Смягчи подвеску до 3–6 и удлини главную пару (3.1–3.6) ради бонуса покрытия.' },
      { title: '3. Поздний N2O',      desc: 'Включай нитро только на 3–4 передаче, когда шины уже держат полосу.' }
    ],
    boss_sneg: [
      { title: '1. Ритм шифтов',     desc: 'На Перевале идеальные шифты дают усиленный рывок (+2.1 м/с) — не торопи коробку.' },
      { title: '2. Зимняя настройка', desc: 'Подвеска 1–4 и длинная главная пара 2.9–3.4 дают +10% к зацепу.' },
      { title: '3. Овербуст на верхах',desc: 'Дожимай финальные 150 метров коротким Овербустом без перегрева.' }
    ],
    boss_rogov: [
      { title: '1. Без ошибок в середине', desc: 'Рогов отрывается на 40-70% трассы, если ты ошибся с шифтом.' },
      { title: '2. Чистая серия',          desc: 'Три зелёных шифта подряд дают нужный запас скорости.' },
      { title: '3. Нитро на финиш',        desc: 'Придержи N2O на последние 120 метров.' }
    ],
    boss_taras: [
      { title: '1. Переждать натиск', desc: 'Не трать нитро до 300 м: после этого клан теряет сцепление.' },
      { title: '2. Длинная пара',     desc: 'Растяни главную пару, чтобы выиграть на верхних передачах.' },
      { title: '3. Старт без буксa',   desc: 'Держи обороты ниже 90% на светофоре.' }
    ],
    boss_mika: [
      { title: '1. Ровный газ',        desc: 'На мокром асфальте плавное ускорение быстрее резкого.' },
      { title: '2. Мягкая подвеска',   desc: 'Подвеска 2-5 даёт бонус к сцеплению на Перевале.' },
      { title: '3. Поздний N2O',       desc: 'Включай нитро только после 4 передачи.' }
    ],
    boss_arhitektor: [
      { title: '1. Сбить ритм',        desc: 'Серия из 5 зелёных шифтов ломает расчёт Архитектора.' },
      { title: '2. Длинная пара 804',  desc: 'Настрой пару под максималку, иначе упрёшься в отсечку.' },
      { title: '3. Двойной финиш',     desc: 'Овербуст и N2O на последние 300 метров.' }
    ],
    boss_voron: [
      { title: '1. Длинная пара 804 м',desc: 'Растяни главную пару, чтобы не упереться в отсечку после 500 м.' },
      { title: '2. Двойной финиш',    desc: 'Придержи N2O и Овербуст на финальные 300 м — именно там Ворон пытается дожать.' },
      { title: '3. Чистая серия',     desc: 'Серия из 4+ зелёных шифтов подряд полностью нейтрализует темп Синдиката.' }
    ]
  };

  const ST = {
    overlay: null,
    activeContext: null, // null | { kind: 'prologue' | 'step' | 'boss', chapterId, stepId, boss }
    lastHandledRace: null,
    prologueChecked: false
  };

  function getND() { return window.ND; }
  function getExp() { return window.NDData?.EXP || {}; }
  function getCars() { return window.NDData?.CARS || []; }
  function fmtCash(v) {
    const ND = getND();
    if (ND?.fmt$) return ND.fmt$(v, v >= 1e7);
    return '$' + Math.round(Number(v) || 0).toLocaleString('ru-RU');
  }
  function escHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }

  // =========================================================================
  // 1. СОСТОЯНИЕ ПРОЛОГА И СЮЖЕТА В SAVE
  // =========================================================================
  function ensureStorySave() {
    const ND = getND(); if (!ND?.S) return null;
    if (!ND.S.exp || typeof ND.S.exp !== 'object') ND.S.exp = {};
    const E = ND.S.exp;
    if (!E.story || typeof E.story !== 'object') {
      const hasOldProgress = Object.keys(ND.S.o || {}).filter(k => ND.S.o[k]).length > 1 || (ND.S.wins || 0) >= 3;
      E.story = {
        prologueDone: hasOldProgress,
        chapterIdx: 0,
        stepIdx: 0,
        defeatedBosses: {},
        bossAttempts: {},
        completedSteps: {}
      };
    }
    if (!E.story.defeatedBosses) E.story.defeatedBosses = {};
    if (!E.story.bossAttempts) E.story.bossAttempts = {};
    if (!E.story.completedSteps) E.story.completedSteps = {};
    if (!E.story.choices) E.story.choices = {};
    if (typeof E.story.faction !== 'string') E.story.faction = '';

    // Миграция от старого бага: если босс главы уже побеждён — вся его глава считается пройденной (никакого возврата на Коршуна!)
    for (const ch of CHAPTERS) {
      if (E.story.defeatedBosses[ch.bossId]) {
        for (const stp of ch.steps) E.story.completedSteps[stp.id] = 1;
      }
    }
    syncLinearIndices(E.story);
    return E.story;
  }

  function isStepDone(stSave, step) {
    if (!stSave || !step) return false;
    if (step.kind === 'boss') return !!stSave.defeatedBosses?.[step.bossId];
    return !!stSave.completedSteps?.[step.id];
  }

  function syncLinearIndices(stSave) {
    if (!stSave) return;
    for (let ci = 0; ci < CHAPTERS.length; ci++) {
      const ch = CHAPTERS[ci];
      for (let si = 0; si < ch.steps.length; si++) {
        if (!isStepDone(stSave, ch.steps[si])) {
          stSave.chapterIdx = ci;
          stSave.stepIdx = si;
          return;
        }
      }
    }
    stSave.chapterIdx = CHAPTERS.length - 1;
    stSave.stepIdx = CHAPTERS[CHAPTERS.length - 1].steps.length - 1;
  }

  function getNextStep() {
    const stSave = ensureStorySave();
    if (!stSave) return { allDone: false, chapterIdx: 0, stepIdx: 0, chapter: CHAPTERS[0], step: CHAPTERS[0].steps[0] };
    for (let ci = 0; ci < CHAPTERS.length; ci++) {
      const ch = CHAPTERS[ci];
      for (let si = 0; si < ch.steps.length; si++) {
        const stp = ch.steps[si];
        if (!isStepDone(stSave, stp)) {
          return { allDone: false, chapterIdx: ci, stepIdx: si, chapter: ch, step: stp };
        }
      }
    }
    const lastCh = CHAPTERS[CHAPTERS.length - 1];
    return { allDone: true, chapterIdx: CHAPTERS.length - 1, stepIdx: lastCh.steps.length - 1, chapter: lastCh, step: lastCh.steps[lastCh.steps.length - 1] };
  }

  function getBossById(bossId) {
    const list = getExp().BOSSES_EXT || [];
    return list.find(b => b.id === bossId) || list[0];
  }

  function getCurrentChapter() {
    return getNextStep().chapter || CHAPTERS[0];
  }

  function getCurrentBoss() {
    const ch = getCurrentChapter();
    return getBossById(ch?.bossId || 'boss_korshun');
  }

  function findCarIndexByRegex(re, fallbackIdx = 0) {
    const cars = getCars();
    if (!cars.length) return 0;
    if (re) {
      const idx = cars.findIndex(c => c && (re.test(c.n || '') || re.test(c.id || '')));
      if (idx >= 0) return idx;
    }
    return Math.max(0, Math.min(cars.length - 1, fallbackIdx));
  }

  // =========================================================================
  // 2. СТИЛИ КИНЕМАТОГРАФИЧНОГО ПРОЛОГА, ДИАЛОГОВ И ЭКРАНА БОССОВ (0 ЭМОДЗИ)
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('ndStorySysCss')) return;
    const st = document.createElement('style');
    st.id = 'ndStorySysCss';
    st.textContent = `
      .nd-story-ov{
        position:fixed;inset:0;z-index:180;
        background:rgba(6,8,14,.94);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);
        color:#f0f3fa;font:400 14px/1.45 "Inter",-apple-system,BlinkMacSystemFont,"Segoe UI",Roboto,sans-serif;
        display:flex;flex-direction:column;justify-content:flex-start;align-items:center;
        padding:calc(18px + env(safe-area-inset-top, 0px)) 16px calc(28px + env(safe-area-inset-bottom, 0px));
        overflow-y:auto;-webkit-overflow-scrolling:touch;touch-action:pan-y;
        opacity:0;pointer-events:none;transition:opacity .32s ease;
      }
      .nd-story-ov.is-on{opacity:1;pointer-events:auto}
      .nd-story-box{
        width:100%;max-width:440px;margin:auto 0;flex-shrink:0;
        display:flex;flex-direction:column;gap:12px;
      }

      /* Сцена пробуждения в квартире (свет из окна + стук в дверь, без примитивных фигур) */
      .st-awake-stage{
        position:relative;width:100%;height:210px;border-radius:16px;overflow:hidden;
        background:linear-gradient(180deg,#080c18 0%,#121a2e 55%,#18141a 100%);
        border:1px solid #28334c;
      }
      .st-awake-beam{
        position:absolute;left:12%;top:-10%;width:58%;height:130%;
        background:linear-gradient(155deg,rgba(120,178,245,.28),rgba(229,164,67,.12) 48%,rgba(0,0,0,0) 78%);
        transform:skewX(-16deg);animation:stBeam 4s ease-in-out infinite alternate;
      }
      @keyframes stBeam{from{opacity:.55}to{opacity:.95}}
      .st-awake-eyelid{
        position:absolute;inset:0;background:#040509;
        animation:stWake 2.2s cubic-bezier(.22,.82,.26,1) forwards;
      }
      @keyframes stWake{0%{opacity:1}35%{opacity:.88}65%{opacity:.32}100%{opacity:0;pointer-events:none}}
      .st-knock-ring{
        position:absolute;right:20%;top:46%;width:18px;height:18px;border-radius:50%;
        border:2px solid #e5a443;opacity:0;transform:translate(50%,-50%) scale(.4);
      }
      .st-knock-ring.pulse{animation:stKnock .65s ease-out forwards}
      @keyframes stKnock{0%{opacity:.95;transform:translate(50%,-50%) scale(.4)}100%{opacity:0;transform:translate(50%,-50%) scale(4.2)}}
      .st-awake-cap{
        position:absolute;left:14px;right:14px;bottom:12px;
        font:600 13px/1.3 "JetBrains Mono",monospace;color:#f5d593;
        text-shadow:0 2px 10px #000;
      }

      /* Карточка диалога с портретом */
      .st-dlg-card{
        padding:16px;border-radius:16px;background:#131824;border:1px solid #2b3650;
        display:flex;flex-direction:column;gap:12px;box-shadow:0 18px 42px rgba(0,0,0,.68);
      }
      .st-dlg-head{display:flex;align-items:center;gap:12px}
      .st-portrait{
        width:64px;height:64px;border-radius:14px;overflow:hidden;flex-shrink:0;
        background:linear-gradient(145deg,#1d263b,#0e131e);border:1.5px solid #e5a443;
        display:flex;flex-direction:column;align-items:center;justify-content:center;
        position:relative;
      }
      .st-portrait img{width:100%;height:100%;object-fit:cover;display:block}
      .st-portrait-mono{
        font:700 19px/1 "JetBrains Mono",monospace;color:#f5f7fc;letter-spacing:.5px;
      }
      .st-portrait-sub{
        font:600 9px/1 "JetBrains Mono",monospace;color:#9aa8c4;margin-top:4px;
      }
      .st-who b{display:block;font-size:16px;color:#fff}
      .st-who span{display:block;font-size:13px;color:#9aa6be;margin-top:2px}
      .st-quote{
        font-size:15px;line-height:1.48;color:#e8eef8;
        padding:12px 14px;border-radius:12px;background:#0d111b;border:1px solid #222b40;
      }

      /* Экран знакомства с боссом и тактика */
      .st-boss-hdr{
        display:flex;align-items:center;gap:14px;padding:14px;border-radius:16px;
        background:linear-gradient(145deg,#1c1724,#111521);border:1.5px solid #e5a443;
      }
      .st-car-prev{
        width:100%;height:122px;border-radius:12px;overflow:hidden;
        background:radial-gradient(85% 90% at 50% 65%,#222c42,#0c1019);
        border:1px solid #263048;display:flex;align-items:center;justify-content:center;
      }
      .st-car-prev img{max-width:88%;max-height:84%;object-fit:contain;background:transparent!important}
      .st-tactic{
        padding:10px 12px;border-radius:11px;background:#0f1420;border:1px solid #242e44;
      }
      .st-tactic b{display:block;font-size:14px;color:#f5d593;margin-bottom:3px}
      .st-tactic span{display:block;font-size:13px;color:#b8c3d8;line-height:1.38}
      .st-pill{
        display:inline-flex;align-items:center;padding:4px 10px;border-radius:8px;
        font:600 12px/1.1 "JetBrains Mono",monospace;white-space:nowrap;
      }
      .st-pill.ok{background:rgba(60,196,124,.15);color:#7ee6ad;border:1px solid rgba(60,196,124,.45)}
      .st-pill.amb{background:rgba(229,164,67,.15);color:#f5d593;border:1px solid rgba(229,164,67,.48)}
      .st-pill.red{background:rgba(209,59,76,.16);color:#ff9ba6;border:1px solid rgba(209,59,76,.48)}

      .st-row{display:flex;align-items:center;justify-content:space-between;gap:10px}
      .st-grid2{display:grid;grid-template-columns:1fr 1fr;gap:10px}
      .st-btn{
        min-height:46px;padding:10px 14px;border-radius:12px;
        border:1px solid #2b354d;background:#1b2335;color:#f0f3fa;
        font:600 14px/1.2 "Inter",-apple-system,sans-serif;cursor:pointer;
        display:inline-flex;align-items:center;justify-content:center;gap:8px;text-align:center;
      }
      .st-btn:active{transform:scale(.97)}
      .st-btn.primary{background:#e5a443;border-color:#f2be6b;color:#140e05;font-weight:700}
      .st-btn.good{background:#193d2b;border-color:#3cc47c;color:#cff8e2}
      .st-btn.danger{background:#3a1821;border-color:#d13b4c;color:#ffd1d7}
      .st-starter-card{
        padding:12px;border-radius:14px;background:#141a28;border:1px solid #2a344c;
        display:flex;flex-direction:column;gap:8px;
      }
    `;
    document.head.appendChild(st);
  }

  function ensureOverlay() {
    injectStyles();
    if (!ST.overlay) {
      const ov = document.createElement('div');
      ov.id = 'ndStoryOv';
      ov.className = 'nd-story-ov';
      ov.innerHTML = '<div class="nd-story-box" id="ndStoryBox"></div>';
      document.body.appendChild(ov);
      ST.overlay = ov;
    }
    return ST.overlay;
  }

  function showOverlay(html) {
    const ov = ensureOverlay();
    const box = ov.querySelector('#ndStoryBox');
    if (box) box.innerHTML = html;
    ov.classList.add('is-on');
    window.__ND_UG_OPEN = true;
    window.NDMap?.setActive?.(false);
    return box;
  }

  function hideOverlay() {
    if (ST.overlay) ST.overlay.classList.remove('is-on');
    window.__ND_UG_OPEN = false;
  }

  function renderPlayerOutfitSvg() {
    const out = window.NDData?.getEquippedOutfit?.(getND()?.S) || {};
    if (window.NDOutfit) return window.NDOutfit.render(out, { crop: 'bust', bg: true });
    const topCol = out.top?.col || '#2d3b59';
    const topSub = out.top?.sub || '#1b2232';
    const hairCol = out.hair?.col || '#1a1514';
    const headKind = out.head?.kind || 'none';
    const headCol = out.head?.col || '#252d40';
    const headSub = out.head?.sub || '#e5a443';
    const glKind = out.glasses?.kind || 'none';
    const glCol = out.glasses?.col || '#111520';
    const brandTag = String(out.top?.brand || 'STREET').slice(0, 10).toUpperCase();

    const headSvg = headKind === 'mask'
      ? `<rect x="21" y="13" width="22" height="23" rx="9" fill="${headCol}"/><rect x="25" y="21" width="14" height="5" rx="2" fill="#d8a684"/>`
      : headKind === 'helmet'
        ? `<rect x="19" y="11" width="26" height="24" rx="11" fill="${headCol}"/><rect x="23" y="19" width="18" height="7" rx="3" fill="${headSub}" opacity="0.85"/>`
        : headKind === 'cap'
          ? `<path d="M21 19c0-6 5-9 11-9s11 3 11 9z" fill="${headCol}"/><rect x="20" y="18" width="27" height="3.5" rx="1.5" fill="${headSub}"/>`
          : headKind === 'beanie'
            ? `<path d="M21 20c0-7 5-11 11-11s11 4 11 11z" fill="${headCol}"/><rect x="20" y="17" width="24" height="4" rx="2" fill="${headSub}"/>`
            : `<path d="M22 19c0-6 4-8 10-8s10 2 10 8z" fill="${hairCol}"/>`;

    const glSvg = glKind === 'none' || headKind === 'helmet' ? ''
      : glKind === 'visor'
        ? `<rect x="23" y="21" width="18" height="5" rx="2" fill="${glCol}" opacity="0.9"/>`
        : `<rect x="23" y="21" width="7.5" height="4.8" rx="1.5" fill="${glCol}"/><rect x="33.5" y="21" width="7.5" height="4.8" rx="1.5" fill="${glCol}"/><rect x="30.5" y="22.6" width="3" height="1.4" fill="${glCol}"/>`;

    const isPuffer = out.top?.kind === 'puffer';
    const bodySvg = isPuffer
      ? `<rect x="11" y="38" width="42" height="26" rx="10" fill="${topCol}"/><line x1="13" y1="46" x2="51" y2="46" stroke="${topSub}" stroke-width="2"/><line x1="13" y1="54" x2="51" y2="54" stroke="${topSub}" stroke-width="2"/><rect x="29" y="38" width="6" height="26" fill="${topSub}"/>`
      : `<rect x="13" y="39" width="38" height="25" rx="9" fill="${topCol}"/><rect x="27" y="39" width="10" height="25" fill="${topSub}" opacity="0.72"/>`;

    return `
      <svg viewBox="0 0 64 64" width="64" height="64" aria-hidden="true" style="display:block;width:100%;height:100%">
        <rect width="64" height="64" fill="#101726"/>
        ${bodySvg}
        <rect x="28" y="33" width="8" height="7" rx="3" fill="#d8a684"/>
        <rect x="22" y="15" width="20" height="20" rx="8" fill="#d8a684"/>
        ${headSvg}
        ${glSvg}
        <rect x="6" y="52" width="52" height="10" rx="3" fill="rgba(8,11,18,0.82)"/>
        <text x="32" y="59.5" text-anchor="middle" fill="#f5d593" font-family="JetBrains Mono,monospace" font-size="6.2" font-weight="700">${escHtml(brandTag)}</text>
      </svg>`;
  }

  function renderPortraitHtml(whoId, accentOverride = '') {
    const p = PORTRAITS[whoId] || PORTRAITS.sanka;
    const col = accentOverride || p.col || '#e5a443';
    if (whoId === 'player') {
      return `<div class="st-portrait" style="border-color:${col}">${renderPlayerOutfitSvg()}</div>`;
    }
    const initials = String(p.name || '??').split(/\s+/).map(w => w[0]).join('').slice(0, 2).toUpperCase();
    return `
      <div class="st-portrait" style="border-color:${col}">
        <img src="${escHtml(p.img)}" alt="${escHtml(p.name)}" onerror="this.style.display='none';this.nextElementSibling.style.display='flex'">
        <div style="display:none;flex-direction:column;align-items:center;justify-content:center;width:100%;height:100%">
          <span class="st-portrait-mono" style="color:${col}">${escHtml(initials)}</span>
          <span class="st-portrait-sub">${escHtml(p.tag)}</span>
        </div>
      </div>`;
  }

  async function hydrateCarPreviewImg(imgEl, carIdx) {
    if (!imgEl) return;
    if (window.NDDoorFlow?.prepareCarCutout) {
      const cut = await window.NDDoorFlow.prepareCarCutout(carIdx);
      if (cut?.bodyCanvas) {
        try { imgEl.src = cut.bodyCanvas.toDataURL('image/png'); } catch {}
      }
    }
  }

  // =========================================================================
  // 3. ДИАЛОГОВЫЙ ПРОИГРЫВАТЕЛЬ С ПОРТРЕТАМИ (РОЛИКИ МЕЖДУ ЗАЕЗДАМИ)
  // =========================================================================
  function playCutscene(slides, onDone, opts = {}) {
    if (Array.isArray(slides)) {
      const fac = ensureStorySave()?.faction || '';
      slides = slides.filter(sl => !sl.ifFaction || sl.ifFaction === fac);
    }
    if (!Array.isArray(slides) || !slides.length) { onDone?.(); return; }
    let idx = 0;

    const drawSlide = () => {
      const sl = slides[idx];
      const p = PORTRAITS[sl.who] || PORTRAITS.sanka;
      const isLast = idx >= slides.length - 1;
      const headerHtml = opts.awakeHeader ? opts.awakeHeader : '';

      const box = showOverlay(`
        ${headerHtml}
        <div class="st-dlg-card">
          <div class="st-row">
            <span class="st-pill amb">${escHtml(opts.badge || 'СЮЖЕТ')}</span>
            <span style="font:600 12px/1 'JetBrains Mono',monospace;color:#8e9bb4">${idx + 1} / ${slides.length}</span>
          </div>
          <div class="st-dlg-head">
            ${renderPortraitHtml(sl.who)}
            <div class="st-who">
              <b>${escHtml(p.name)}</b>
              <span>${escHtml(p.role)}</span>
            </div>
          </div>
          <div class="st-quote">${escHtml(sl.text)}</div>
          <div class="st-grid2">
            <button class="st-btn" id="stDlgSkip">${escHtml(opts.skipBtn || 'Пропустить')}</button>
            <button class="st-btn primary" id="stDlgNext">${isLast ? (opts.lastBtn || 'Продолжить') : 'Далее'}</button>
          </div>
        </div>`);

      box.querySelector('#stDlgNext').onclick = () => {
        window.NDAudio?.click?.();
        idx++;
        if (idx >= slides.length) {
          hideOverlay();
          onDone?.();
        } else {
          drawSlide();
        }
      };
      box.querySelector('#stDlgSkip').onclick = () => {
        window.NDAudio?.click?.();
        hideOverlay();
        if (typeof opts.onSkip === 'function') opts.onSkip();
        else onDone?.();
      };
    };

    drawSlide();
  }

  // =========================================================================
  // 4. ПРОЛОГ: ПРОБУЖДЕНИЕ -> СТУК В ДВЕРЬ -> САНЬКА -> НОЧНАЯ ГОНКА -> ВЫБОР 1 ИЗ 3 МАШИН
  // =========================================================================
  function playAwakeningPrologue() {
    const ND = getND(); if (!ND) return;
    const awakeBlock = `
      <div class="st-awake-stage" id="stAwakeStage">
        <div class="st-awake-beam"></div>
        <div class="st-knock-ring" id="stKnockRing"></div>
        <div class="st-awake-eyelid"></div>
        <div class="st-awake-cap" id="stAwakeCap">Однушка · Ночной город за окном</div>
      </div>`;

    const box = showOverlay(`
      ${awakeBlock}
      <div class="st-dlg-card">
        <div class="st-row"><span class="st-pill amb">ПРОЛОГ · ПРОБУЖДЕНИЕ</span><button class="st-btn" style="min-height:36px;padding:0 12px" id="stPrSkip0">Пропустить</button></div>
        <div class="st-quote" id="stAwakeTxt">Свет уличных фонарей пробивается сквозь окно съёмной однушки...</div>
      </div>`);

    let skipped = false;
    const goDialogue = () => {
      if (skipped) return;
      skipped = true;
      const slides = [
        { who: 'player', text: 'Опять съёмная однушка, дождь за стеклом и пустой карман. Пора всё менять.' },
        { who: 'sanka',  text: 'Вставай, брат. После всего, что было, можно жёстко подняться. Во дворе уже греется моя машина.' },
        { who: 'sanka',  text: 'Сегодня ночной старт в Центре. Проедешь чисто 402 метра — сразу забираем тебе одну из трёх стартовых тачек в гараж.' }
      ];
      playCutscene(slides, () => startPrologueNightRace(), {
        badge: 'ПРОЛОГ · САНЬКА',
        lastBtn: 'На ночную гонку'
      });
    };

    box.querySelector('#stPrSkip0').onclick = goDialogue;

    // 3 ритмичных стука в дверь с визуальным импульсом и звуком
    const ring = box.querySelector('#stKnockRing');
    const cap = box.querySelector('#stAwakeCap');
    const txt = box.querySelector('#stAwakeTxt');
    [1300, 1750, 2200].forEach((ms, k) => {
      setTimeout(() => {
        if (skipped) return;
        window.NDAudio?.bumpThump?.(0.55);
        if (ring) { ring.classList.remove('pulse'); void ring.offsetWidth; ring.classList.add('pulse'); }
        if (k === 0 && cap) cap.textContent = 'Стук в входную дверь...';
        if (k === 1 && txt) txt.textContent = 'Кто-то настойчиво стучит в дверь. Голос из коридора — это Санька.';
      }, ms);
    });
    setTimeout(goDialogue, 3200);
  }

  function startPrologueNightRace() {
    const ND = getND(); if (!ND) return;
    ST.activeContext = { kind: 'prologue' };
    window.NDPhone?.setAtHome?.(false);
    window.NDHomeScene?.hide?.();
    window.NDWorldMap?.hide?.();

    const s = ND.stats(ND.S.cur);
    window.NDExpCore?.setActiveRival?.({
      name: 'Ночной старт (Пролог)',
      initials: 'ПР',
      tier: 'street',
      style: 'launch',
      styleLabel: 'Пролог · Центр',
      pre: 'Санька: «Не дёргайся на старте, переключайся в зелёную зону!»',
      win: 'Отличный заезд! Забираем ключи от твоей первой машины.',
      lose: 'Ничего страшного — давай ещё попытку, у тебя получится.'
    });
    ND.startRace(null, {
      name: 'Пролог · Ночной старт',
      car: Math.min(Math.max(0, getCars().length - 1), 1),
      hp: Math.max(85, Math.round((s?.hp || 105) * 0.86)),
      prize: 12000,
      dist: 402,
      wet: 0,
      dk: 0
    });
  }

  function openStarterCarPicker() {
    const ND = getND(); if (!ND) return;
    const specs = getExp().PROLOGUE?.starterSpecs || [
      { id: 'st_classic', title: 'Задний привод · Классика', tagline: 'Резкий подхват со старта и простой запас под турбо.', matchRe: /vaz|2107|2105|lada|bm|e30/i, fallbackIdx: 0 },
      { id: 'st_jdm',     title: 'Лёгкий городской хэтч',    tagline: 'Минимальный вес и стабильный разгон без лишнего букса.', matchRe: /civic|golf|2108|2109|priora/i, fallbackIdx: 1 },
      { id: 'st_coupe',   title: 'Уличное купе',              tagline: 'Ровная полка момента и высокий потолок максималки.', matchRe: /silvia|240sx|350|s13|eclipse/i, fallbackIdx: 2 }
    ];
    const cars = getCars();
    const used = new Set();
    const options = specs.map((sp, i) => {
      let ci = findCarIndexByRegex(sp.matchRe, sp.fallbackIdx ?? i);
      while (used.has(ci) && ci + 1 < cars.length) ci++;
      used.add(ci);
      return { sp, ci, car: cars[ci] || { n: 'Стартовое авто', hp: 110, w: 1120, drive: 'rwd', g: 5 } };
    });

    const box = showOverlay(`
      <div class="st-dlg-card">
        <div class="st-row"><span class="st-pill ok">ПОБЕДА В ПРОЛОГЕ</span><span class="st-pill amb">ВЫБОР АВТО</span></div>
        <div class="st-dlg-head">
          ${renderPortraitHtml('sanka')}
          <div class="st-who">
            <b>Выбери первую машину</b>
            <span>Санька: «Ключи на столе — выбранная тачка сразу встанет в гараж твоей квартиры.»</span>
          </div>
        </div>
        ${options.map(o => `
          <div class="st-starter-card">
            <div class="st-car-prev"><img data-stcar="${o.ci}" src="${escHtml(o.car.src || ('cars/car_' + String(o.ci + 1).padStart(2, '0') + '.webp'))}" alt="${escHtml(o.car.n)}"></div>
            <div class="st-row">
              <div><b style="font-size:15px;color:#fff">${escHtml(o.car.n)}</b><div style="font-size:13px;color:#9aa6be">${escHtml(o.sp.title)}</div></div>
              <span class="st-pill amb">${o.car.hp || 110} л.с.</span>
            </div>
            <div style="font-size:13px;color:#c2cde0">${escHtml(o.sp.tagline)}</div>
            <button class="st-btn primary" data-pickstarter="${o.ci}">Забрать в гараж</button>
          </div>`).join('')}
      </div>`);

    box.querySelectorAll('img[data-stcar]').forEach(img => hydrateCarPreviewImg(img, Number(img.dataset.stcar)));
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-pickstarter]');
      if (!b) return;
      const ci = Number(b.dataset.pickstarter);
      const S = ND.S;
      S.o[ci] = 1;
      S.cur = ci;
      if (S.exp?.home) {
        if (!Array.isArray(S.exp.home.parkedCars)) S.exp.home.parkedCars = [];
        if (!S.exp.home.parkedCars.includes(ci)) S.exp.home.parkedCars.unshift(ci);
      }
      window.NDData?.syncParkedCars?.(S);
      const st = ensureStorySave();
      if (st) st.prologueDone = true;
      S.cash = Math.max(S.cash || 0, 18000);
      ND.save();
      window.NDAudio?.win?.();
      hideOverlay();
      window.NDPhone?.setAtHome?.(true);
      ND.say(`${cars[ci]?.n || 'Машина'} поставлена в гараж квартиры`, 2.4);
    });
  }

  // =========================================================================
  // 5. ЭКРАН ЗНАКОМСТВА С БОССОМ (3 СПОСОБА ПОБЕДИТЬ + РЕКОМЕНДУЕМЫЙ PI)
  // =========================================================================
  function openBossIntro(bossId, onBack) {
    const ND = getND(); if (!ND) return;
    const boss = getBossById(bossId || getCurrentBoss()?.id);
    if (!boss) return;

    const stSave = ensureStorySave();
    const defeated = !!stSave?.defeatedBosses?.[boss.id];
    const attempts = Number(stSave?.bossAttempts?.[boss.id]) || 0;
    const myStats = ND.stats ? ND.stats(ND.S.cur) : { pi: 100, hp: 110 };
    const myPi = Math.round(myStats.pi || 100);
    const recPi = Number(boss.recPi) || 130;
    const ready = myPi >= recPi;
    const bossCarIdx = findCarIndexByRegex(boss.carMatchRe, 4);
    const bossCar = getCars()[bossCarIdx] || { n: 'Машина босса' };
    const tactics = BOSS_TACTICS[boss.id] || BOSS_TACTICS.boss_korshun;

    const box = showOverlay(`
      <div class="st-boss-hdr" style="border-color:${escHtml(boss.accent || '#e5a443')}">
        ${renderPortraitHtml(boss.id, boss.accent)}
        <div class="st-who" style="flex:1">
          <div class="st-row">
            <b>${escHtml(boss.name)}</b>
            <span class="st-pill ${defeated ? 'ok' : 'red'}">${defeated ? 'ПОБЕЖДЁН' : 'БОСС'}</span>
          </div>
          <span>${escHtml(boss.title)} · ${boss.dist || 402} м${boss.wet ? ' · Дождь' : ''}</span>
        </div>
      </div>

      <div class="st-dlg-card">
        <div class="st-car-prev"><img id="stBossCarImg" src="${escHtml(bossCar.src || ('cars/car_' + String(bossCarIdx + 1).padStart(2, '0') + '.webp'))}" alt="${escHtml(bossCar.n)}"></div>
        <div class="st-quote">«${escHtml(boss.intro)}»</div>
        ${(window.NDData?.getCarNotoriety?.(ND.S, ND.S.cur) || 0) >= 50
          ? `<div class="st-tactic" style="border-color:rgba(229,164,67,.48)"><b>Слух о твоей машине (${window.NDData.getCarNotoriety(ND.S, ND.S.cur)}%)</b><span>«Твоя тачка уже на слуху по всему району — за победу получишь бонус репутации.»</span></div>`
          : ''}

        <div class="st-row">
          <div>
            <b style="font-size:14px;color:#fff">Ваш PI: ${myPi} · Рекомендуется: ${recPi}</b>
            <div style="font-size:13px;color:#9aa6be">${ready ? 'Тюнинга достаточно — победа реальна за 1–3 попытки.' : 'Можно попробовать сейчас или доработать машину в мастерской.'}${attempts > 0 ? ` (Попыток: ${attempts})` : ''}</div>
          </div>
          <span class="st-pill ${ready ? 'ok' : 'amb'}">${ready ? 'ГОТОВ' : 'ТЮНИНГ'}</span>
        </div>

        <div style="font:700 13px/1.2 'JetBrains Mono',monospace;color:#f5d593;margin-top:2px">ТРИ СПОСОБА ПОБЕДИТЬ</div>
        ${tactics.map(t => `<div class="st-tactic"><b>${escHtml(t.title)}</b><span>${escHtml(t.desc)}</span></div>`).join('')}

        <div class="st-tactic" style="border-color:rgba(60,196,124,.38)">
          <b style="color:#7ee6ad">Награда за победу</b>
          <span>${fmtCash(boss.rewardCash)} · +${boss.rewardRep} репутации · Кейс в Браузер · Номер ${escHtml(boss.rewardPlate?.txt || '')} · Титул «${escHtml(boss.rewardTag || '')}»</span>
        </div>

        <div class="st-grid2">
          <button class="st-btn" id="stBossBack">Назад</button>
          <button class="st-btn primary" id="stBossFight">Выйти на старт</button>
        </div>
      </div>`);

    hydrateCarPreviewImg(box.querySelector('#stBossCarImg'), bossCarIdx);
    box.querySelector('#stBossBack').onclick = () => {
      window.NDAudio?.click?.();
      hideOverlay();
      if (typeof onBack === 'function') onBack();
      else {
        const hs = window.NDPhone?.getHomeState?.();
        if (!hs?.hm?.atHome) {
          if (hs?.hm?.inDistrict) window.NDWorldMap?.show?.(false);
          else window.NDMap?.setActive?.(true);
        }
      }
    };
    box.querySelector('#stBossFight').onclick = () => {
      window.NDAudio?.click?.();
      hideOverlay();
      launchBossRace(boss, bossCarIdx);
    };
  }

  function launchBossRace(boss, bossCarIdx) {
    const ND = getND(); if (!ND || !boss) return;
    const stSave = ensureStorySave();
    if (stSave) {
      stSave.bossAttempts[boss.id] = (Number(stSave.bossAttempts[boss.id]) || 0) + 1;
      ND.save();
    }
    ST.activeContext = { kind: 'boss', boss };
    window.NDPhone?.setAtHome?.(false);
    window.NDHomeScene?.hide?.();
    window.NDWorldMap?.hide?.();
    window.NDExpCore?.setActiveBoss?.(boss);

    const s = ND.stats(ND.S.cur);
    const bossHp = Math.max(90, Math.round((s?.hp || 130) * (boss.hpMul || 0.93)));
    ND.startRace(null, {
      boss: 1,
      name: boss.name,
      car: bossCarIdx,
      oppCol: boss.carCol || 0,
      oppExt: boss.carExt || {},
      oppPlate: boss.rewardPlate || null,
      hp: bossHp,
      prize: boss.rewardCash || 50000,
      dist: boss.dist || 402,
      wet: boss.wet ? 1 : 0,
      dk: boss.dk || 0
    });
  }

  // =========================================================================
  // 6. РЕАКЦИЯ БОССА И ПРОГРЕСС СЮЖЕТА ПОСЛЕ ФИНИША ЗАЕЗДА
  // =========================================================================
  function showBossPostRace(boss, won) {
    const ND = getND(); if (!ND || !boss) return;
    const stSave = ensureStorySave();
    const myPi = Math.round(ND.stats?.(ND.S.cur)?.pi || 100);
    const recPi = Number(boss.recPi) || 130;
    let rewardNote = '';

    if (won && stSave) {
      if (!stSave.bossRewarded) stSave.bossRewarded = {};
      const firstWin = !stSave.bossRewarded[boss.id];
      stSave.defeatedBosses[boss.id] = 1;
      if (firstWin) stSave.bossRewarded[boss.id] = 1;
      if (firstWin) {
        ND.S.rep = (ND.S.rep || 0) + (boss.rewardRep || 45);
        if (!Array.isArray(ND.S.cases)) ND.S.cases = [0, 0, 0];
        const cid = Math.max(0, Math.min(2, Number(boss.rewardCase) || 0));
        ND.S.cases[cid] = (ND.S.cases[cid] || 0) + 1;
        if (boss.rewardPlate) {
          const q = ND.st(ND.S.cur);
          if (q) q.plate = { ...boss.rewardPlate };
        }
        const chObj = CHAPTERS.find(c => c.bossId === boss.id);
        if (chObj) chObj.steps.forEach(s => { stSave.completedSteps[s.id] = 1; });
        syncLinearIndices(stSave);
        ND.save();
        updateGlobalMapStoryBar();
        window.NDWorldMap?.refreshBossMarker?.();
        rewardNote = `Получено: +${boss.rewardRep} реп., 1 кейс (Браузер → Кейсер), номер ${boss.rewardPlate?.txt || ''} и титул «${boss.rewardTag || ''}».`;
      } else {
        rewardNote = 'Повторная победа над боссом засчитана.';
      }
    }

    const box = showOverlay(`
      <div class="st-boss-hdr" style="border-color:${won ? '#3cc47c' : '#d13b4c'}">
        ${renderPortraitHtml(boss.id, won ? '#3cc47c' : '#d13b4c')}
        <div class="st-who" style="flex:1">
          <div class="st-row">
            <b>${escHtml(boss.name)}</b>
            <span class="st-pill ${won ? 'ok' : 'red'}">${won ? 'ПОБЕДА' : 'ПОРАЖЕНИЕ'}</span>
          </div>
          <span>${escHtml(boss.title)}</span>
        </div>
      </div>
      <div class="st-dlg-card">
        <div class="st-quote">«${escHtml(won ? boss.onWin : boss.onLose)}»</div>
        ${won
          ? `<div class="st-tactic" style="border-color:rgba(60,196,124,.45)"><b style="color:#7ee6ad">Награда выдана</b><span>${escHtml(rewardNote)}</span></div>`
          : `<div class="st-tactic"><b>Совет к реваншу</b><span>${myPi < recPi ? `Ваш PI (${myPi}) ниже рекомендуемого (${recPi}). Улучшите двигатель или турбину в мастерской.` : escHtml(boss.tip || 'Соблюдайте зелёную зону КПП и сохраните нитро на вторую половину прямой.')}</span></div>`}
        <div class="st-grid2">
          <button class="st-btn" id="stPostClose">${won ? 'Продолжить' : 'На карту'}</button>
          ${won
            ? `<button class="st-btn primary" id="stPostNext">Следующая глава</button>`
            : `<button class="st-btn primary" id="stPostRetry">Реванш</button>`}
        </div>
      </div>`);

    box.querySelector('#stPostClose').onclick = () => {
      window.NDAudio?.click?.();
      hideOverlay();
    };
    const nextBtn = box.querySelector('#stPostNext');
    if (nextBtn) {
      nextBtn.onclick = () => {
        window.NDAudio?.click?.();
        hideOverlay();
        const ND2 = getND();
        if (ND2?.RT) { ND2.RT.res = null; ND2.RT.R = null; ND2.RT.mode = 'map'; }
        document.body.classList.remove('inrace');
        startNextStoryStep();
      };
    }
    const retryBtn = box.querySelector('#stPostRetry');
    if (retryBtn) {
      retryBtn.onclick = () => {
        window.NDAudio?.click?.();
        hideOverlay();
        openBossIntro(boss.id);
      };
    }
  }

  function resolveStoryContextForRace(R) {
    if (!R) return null;
    if (ST.activeContext) return ST.activeContext;
    // Резерв при реванше («ЕЩЁ РАЗ» -> имя «РЕВАНШ: ...») или потере контекста: сопоставляем с текущим этапом сюжета!
    const nxt = getNextStep();
    if (!nxt || nxt.allDone) return null;
    const rn = String(R.nm || R.name || '').toLowerCase();
    if (nxt.step.kind === 'boss') {
      const b = getBossById(nxt.step.bossId);
      if (b && (R.boss || rn.includes(String(b.name || '').toLowerCase()))) {
        return { kind: 'boss', chapterId: nxt.chapterIdx, boss: b, step: nxt.step };
      }
    } else if (nxt.step.rivalName && rn.includes(String(nxt.step.rivalName).toLowerCase())) {
      return { kind: 'step', chapterId: nxt.chapterIdx, step: nxt.step };
    }
    if (rn.includes('пролог')) return { kind: 'prologue' };
    return null;
  }

  function injectFinishStoryButton() {
    const ND = getND();
    const res = ND?.RT?.res;
    const R = ND?.RT?.R;
    if (!res || !R) return;
    const card = document.querySelector('#racePanel .card');
    if (!card || document.getElementById('stFinishNextBtn')) return;

    const ctx = resolveStoryContextForRace(R);
    // Проверяем, был ли это сюжетный заезд (либо уже засчитанный за этот R)
    const isStoryRace = !!ctx || ST.lastStoryRaceRef === R;
    if (!isStoryRace) return;

    const nxt = getNextStep();
    const btn = document.createElement('button');
    btn.id = 'stFinishNextBtn';
    btn.className = 'b go';
    btn.style.cssText = 'width:100%;margin-top:8px;min-height:46px;font-weight:800;background:#e5a443!important;border-color:#f5cf84!important;color:#140e05!important';

    if (res.win) {
      btn.textContent = nxt.allDone
        ? 'СЮЖЕТ ЗАВЕРШЁН · ОТКРЫТЬ КАМПАНИЮ'
        : `ПРОДОЛЖИТЬ СЮЖЕТ: ${nxt.step.title.toUpperCase()} →`;
      btn.onclick = () => {
        window.NDAudio?.click?.();
        if (ND.RT) { ND.RT.res = null; ND.RT.R = null; ND.RT.mode = 'map'; }
        document.body.classList.remove('inrace');
        startNextStoryStep();
      };
    } else {
      btn.textContent = 'ПОВТОРИТЬ СЮЖЕТНЫЙ ЭТАП →';
      btn.onclick = () => {
        window.NDAudio?.click?.();
        if (ND.RT) { ND.RT.res = null; ND.RT.R = null; ND.RT.mode = 'map'; }
        document.body.classList.remove('inrace');
        startNextStoryStep();
      };
    }

    // Сохраняем обе стандартные кнопки («На карту» и «Ещё раз») и ставим «Продолжить сюжет →» перед ними в скроллящейся карточке
    card.style.overflowY = 'auto';
    card.style.webkitOverflowScrolling = 'touch';
    const btns = card.querySelector('.grid2');
    if (btns) {
      btns.style.display = 'grid';
      btns.style.gridTemplateColumns = '1fr 1fr';
      btns.style.gap = '8px';
      card.insertBefore(btn, btns);
    } else {
      card.appendChild(btn);
    }
  }

  function onRaceFinishCheck() {
    const ND = getND();
    const res = ND?.RT?.res;
    const R = ND?.RT?.R;
    if (!res || !R) return;

    const ctx = resolveStoryContextForRace(R);
    if (!ctx) return;

    if (ST.lastHandledRace === R) {
      injectFinishStoryButton();
      return;
    }

    ST.lastHandledRace = R;
    ST.lastStoryRaceRef = R;
    const won = !!res.win;

    // Если игрок ПРОИГРАЛ — НЕ стираем ST.activeContext, чтобы победа в реванше («ЕЩЁ РАЗ») 100% засчиталась!
    if (won) ST.activeContext = null;
    else ST.activeContext = ctx;

    if (ctx.kind === 'prologue') {
      injectFinishStoryButton();
      setTimeout(() => {
        if (won) {
          playCutscene(
            [{ who: 'sanka', text: 'Сильный старт! Уговор в силе — выбирай одну из трёх машин, сразу загоним её в твой гараж.' }],
            () => openStarterCarPicker(),
            { badge: 'ПРОЛОГ · ПОБЕДА', lastBtn: 'Выбрать машину' }
          );
        } else {
          playCutscene(
            [{ who: 'sanka', text: 'Не страшно, на ночном старте легко перекрутить. Давай ещё раз — переключайся, когда лампа загорится зелёным.' }],
            () => startPrologueNightRace(),
            { badge: 'ПРОЛОГ · РЕВАНШ', lastBtn: 'Повторить заезд' }
          );
        }
      }, 750);
      return;
    }

    if (ctx.kind === 'boss' && ctx.boss) {
      // Сразу сохраняем победу, не дожидаясь закрытия модалки!
      if (won) {
        const stSave = ensureStorySave();
        if (stSave && !stSave.defeatedBosses[ctx.boss.id]) {
          stSave.defeatedBosses[ctx.boss.id] = 1;
          const chObj = CHAPTERS.find(c => c.bossId === ctx.boss.id);
          if (chObj) chObj.steps.forEach(s => { stSave.completedSteps[s.id] = 1; });
          syncLinearIndices(stSave);
          ND.save();
          updateGlobalMapStoryBar();
        }
      }
      injectFinishStoryButton();
      setTimeout(() => showBossPostRace(ctx.boss, won), 750);
      return;
    }

    if (ctx.kind === 'step' && ctx.step) {
      if (won) {
        const stSave = ensureStorySave();
        if (stSave) {
          stSave.completedSteps[ctx.step.id] = 1;
          syncLinearIndices(stSave);
          ND.save();
          updateGlobalMapStoryBar();
        }
        injectFinishStoryButton();
        const nxt = getNextStep();
        const nextLabel = nxt.allDone ? 'К досье сюжета' : `Далее: ${nxt.step.title}`;
        const onPostNext = () => {
          if (!nxt.allDone) {
            if (ND.RT) { ND.RT.res = null; ND.RT.R = null; ND.RT.mode = 'map'; }
            document.body.classList.remove('inrace');
            startNextStoryStep();
          }
        };
        if (ctx.step.postCutscene?.length) {
          setTimeout(() => playCutscene(ctx.step.postCutscene, onPostNext, {
            badge: 'СЮЖЕТ · ЭТАП ПРОЙДЕН',
            lastBtn: nextLabel,
            skipBtn: 'К результатам',
            onSkip: () => { injectFinishStoryButton(); }
          }), 750);
        }
      } else {
        injectFinishStoryButton();
      }
    }
  }

  // =========================================================================
  // 7. ДОСЬЕ СЮЖЕТА (ДОСТУПНО ИЗ БРАУЗЕРА ТЕЛЕФОНА, 0 КНОПОК НА КАРТЕ/ДОМЕ)
  // =========================================================================
  // Выбор с ветвлением: фракция (глава 6) и финальный путь (глава 9)
  function openStoryChoice(chIdx, step) {
    const ND = getND(); if (!ND || !step) return;
    const stSave = ensureStorySave(); if (!stSave) return;
    if (isStepDone(stSave, step)) { ND.say?.('Этот выбор уже сделан', 1.6); return; }
    const showChoice = () => {
      const box = showOverlay(`
        <div class="st-dlg-card">
          <div class="st-row"><span class="st-pill amb">ВЫБОР</span></div>
          <div style="font:700 17px/1.25 'Inter',sans-serif;color:#fff;margin:8px 0 12px">${escHtml(step.title)}</div>
          ${step.options.map(o => `
            <button class="st-btn" data-opt="${escHtml(o.id)}" style="display:block;width:100%;text-align:left;margin-bottom:10px;padding:12px 14px">
              <b style="display:block;font-size:15px;color:#fff">${escHtml(o.label)}</b>
              <span style="display:block;font-size:12.5px;color:#9aa6be;margin-top:4px">${escHtml(o.desc)}</span>
            </button>`).join('')}
        </div>`);
      box.addEventListener('click', e => {
        const b = e.target.closest('[data-opt]'); if (!b) return;
        const opt = step.options.find(o => o.id === b.dataset.opt); if (!opt) return;
        window.NDAudio?.click?.();
        stSave.choices[step.id] = opt.id;
        if (step.id === 'c5_choice') stSave.faction = opt.faction;
        else stSave.ending = opt.faction;
        const r = opt.reward || {};
        if (r.cash) ND.S.cash = (ND.S.cash || 0) + r.cash;
        if (r.rep) ND.S.rep = (ND.S.rep || 0) + r.rep;
        if (r.cases) { if (!Array.isArray(ND.S.cases)) ND.S.cases = [0, 0, 0]; ND.S.cases[0] = (ND.S.cases[0] || 0) + r.cases; }
        stSave.completedSteps[step.id] = 1;
        syncLinearIndices(stSave);
        ND.save();
        updateGlobalMapStoryBar();
        hideOverlay();
        playCutscene(opt.after || [], () => startNextStoryStep(), { badge: 'СЮЖЕТ · ТВОЙ ВЫБОР', lastBtn: 'Дальше' });
      });
    };
    playCutscene(step.slides || [], showChoice, { badge: CHAPTERS[chIdx]?.title || 'СЮЖЕТ', lastBtn: 'Сделать выбор' });
  }

  function launchStoryStep(chIdx, step) {
    const ND = getND(); if (!ND || !step) return;
    if (step.kind === 'boss') {
      openBossIntro(step.bossId);
      return;
    }
    if (step.kind === 'choice') {
      openStoryChoice(chIdx, step);
      return;
    }
    const startRaceNow = () => {
      ST.activeContext = { kind: 'step', chapterId: chIdx, step };
      window.NDPhone?.close?.();
      window.NDPhone?.setAtHome?.(false);
      window.NDHomeScene?.hide?.();
      window.NDWorldMap?.hide?.();

      const s = ND.stats(ND.S.cur);
      window.NDExpCore?.setActiveRival?.({
        name: step.rivalName,
        initials: String(step.rivalName || 'СП').slice(0, 2).toUpperCase(),
        tier: step.tier || 'street',
        style: 'precision',
        styleLabel: step.title,
        pre: 'Сюжетный заезд — покажи чистую технику.',
        win: 'Заезд за тобой. Двигаемся дальше по главе.',
        lose: 'Подкрути передачи и возвращайся на старт.'
      });
      ND.startRace(null, {
        name: step.rivalName,
        car: Math.min(Math.max(0, getCars().length - 1), chIdx * 2 + 2),
        hp: Math.max(95, Math.round((s?.hp || 120) * (step.hpMul || 0.93))),
        prize: step.prize || 18000,
        dist: step.dist || 402,
        wet: step.wet ? 1 : 0,
        dk: CHAPTERS[chIdx]?.dk || 0
      });
    };

    if (step.preCutscene?.length) {
      playCutscene(step.preCutscene, startRaceNow, { badge: CHAPTERS[chIdx]?.title || 'СЮЖЕТ', lastBtn: 'Выйти на старт' });
    } else {
      startRaceNow();
    }
  }

  function startNextStoryStep() {
    const nxt = getNextStep();
    if (nxt.allDone) {
      openStoryDossier();
      return;
    }
    launchStoryStep(nxt.chapterIdx, nxt.step);
  }

  function openStoryDossier() {
    const ND = getND(); if (!ND) return;
    const stSave = ensureStorySave();
    const nxt = getNextStep();
    const myPi = Math.round(ND.stats?.(ND.S.cur)?.pi || 100);

    const box = showOverlay(`
      <div class="st-dlg-card">
        <div class="st-row">
          <div>
            <b style="font-size:17px;color:#fff">Сюжетная кампания</b>
            <div style="font-size:13px;color:#9aa6be">${nxt.allDone ? `Все ${CHAPTERS.length} глав пройдены!` : `Текущая цель: ${escHtml(nxt.step.title)}`} · PI: ${myPi}</div>
            ${stSave?.faction ? `<div style="font-size:12.5px;color:#e5a443;margin-top:2px">Фракция: ${({ police: 'Перехват (розыск до 3 звёзд, быстрее спадает, выплаты −5%)', clan: 'Клан «Ржавые» (выплаты +10%, розыск дольше)', solo: 'Одиночка (выплаты +5%)' })[stSave.faction] || ''}</div>` : ''}
          </div>
          <button class="st-btn" style="min-height:40px;padding:0 12px" id="stDosClose">Закрыть</button>
        </div>

        ${!nxt.allDone ? `<button class="st-btn primary" id="stDosGoNext">Продолжить сюжет: ${escHtml(nxt.step.title)}</button>` : ''}

        ${CHAPTERS.map((ch, ci) => {
          const chUnlocked = ci <= nxt.chapterIdx;
          const boss = getBossById(ch.bossId);
          const bossDown = !!stSave?.defeatedBosses?.[ch.bossId];
          return `
            <div class="st-starter-card" style="opacity:${chUnlocked ? 1 : 0.50};border-color:${ci === nxt.chapterIdx && !nxt.allDone ? '#e5a443' : (bossDown ? '#3cc47c' : '#2a344c')}">
              <div class="st-row">
                <b style="font-size:15px;color:#fff">${escHtml(ch.title)}</b>
                <span class="st-pill ${bossDown ? 'ok' : (chUnlocked ? 'amb' : 'red')}">${bossDown ? 'ПРОЙДЕНА' : (chUnlocked ? `PI ${boss?.recPi || 130}` : 'ЗАКРЫТА')}</span>
              </div>
              <div style="font-size:13px;color:#a5b2c9">${escHtml(ch.summary)}</div>
              ${chUnlocked ? ch.steps.map((stp, si) => {
                const done = isStepDone(stSave, stp);
                const isCurrent = !nxt.allDone && ci === nxt.chapterIdx && si === nxt.stepIdx;
                const isLocked = !done && !isCurrent;
                const badge = done ? ' · Пройдено' : (isCurrent ? ' · Текущий этап' : ' · Заблокировано');
                return `<button class="st-btn ${isCurrent ? 'primary' : (done ? 'good' : '')}" ${isLocked ? 'disabled style="opacity:0.42;cursor:not-allowed"' : ''} data-ch="${ci}" data-step="${escHtml(stp.id)}">${si + 1}. ${escHtml(stp.title)}${badge}</button>`;
              }).join('') : ''}
            </div>`;
        }).join('')}

        <button class="st-btn" id="stReplayPro">Переиграть пролог с Санькой</button>
      </div>`);

    box.querySelector('#stDosClose').onclick = () => {
      window.NDAudio?.click?.();
      hideOverlay();
      const hs = window.NDPhone?.getHomeState?.();
      if (!hs?.hm?.atHome && !hs?.hm?.inDistrict) window.NDMap?.setActive?.(true);
    };
    const goNextBtn = box.querySelector('#stDosGoNext');
    if (goNextBtn) {
      goNextBtn.onclick = () => { window.NDAudio?.click?.(); startNextStoryStep(); };
    }
    box.querySelector('#stReplayPro').onclick = () => { window.NDAudio?.click?.(); playAwakeningPrologue(); };
    box.addEventListener('click', e => {
      const b = e.target.closest('[data-step]');
      if (!b || b.disabled) return;
      const ci = Number(b.dataset.ch);
      const stp = CHAPTERS[ci]?.steps.find(x => x.id === b.dataset.step);
      if (stp) { window.NDAudio?.click?.(); launchStoryStep(ci, stp); }
    });
  }

  // Компактная плашка сюжета и возврата в Жилой район (2.5D) СТРОГО на старой 2D глобальной карте!
  function ensureGlobalMapStoryBar() {
    let bar = document.getElementById('ndGlobalStoryBar');
    if (!bar) {
      if (!document.getElementById('ndGlobalStoryBarCss')) {
        const st = document.createElement('style');
        st.id = 'ndGlobalStoryBarCss';
        st.textContent = `
          .nd-gmap-bar{
            position:fixed;left:10px;right:10px;top:calc(52px + env(safe-area-inset-top, 0px));z-index:74;
            display:flex;align-items:center;justify-content:space-between;gap:8px;pointer-events:none;
          }
          .nd-gmap-bar.hidden{display:none!important}
          .nd-gmap-btn{
            pointer-events:auto;min-height:42px;padding:6px 12px;border-radius:11px;
            background:rgba(12,17,28,.92);backdrop-filter:blur(10px);-webkit-backdrop-filter:blur(10px);
            border:1px solid #2b3650;color:#f0f3fa;
            font:600 12.5px/1.2 "Inter",-apple-system,sans-serif;
            display:inline-flex;align-items:center;gap:6px;cursor:pointer;
            box-shadow:0 8px 22px rgba(0,0,0,.55);
          }
          .nd-gmap-btn:active{transform:scale(.96)}
          .nd-gmap-btn.story{
            flex:1;justify-content:space-between;
            border-color:rgba(229,164,67,.58);background:rgba(24,20,14,.92);color:#f7dfa3;
          }
          .nd-gmap-btn.home{
            flex-shrink:0;border-color:rgba(60,196,124,.55);background:rgba(16,36,26,.92);color:#c2f7dc;
          }
        `;
        document.head.appendChild(st);
      }
      bar = document.createElement('div');
      bar.id = 'ndGlobalStoryBar';
      bar.className = 'nd-gmap-bar hidden';
      bar.innerHTML = `
        <button class="nd-gmap-btn home" id="ndGmHomeBtn">Дом (2.5D)</button>
        <button class="nd-gmap-btn story" id="ndGmStoryBtn"><span id="ndGmStoryTxt">Сюжет</span></button>
        <button class="nd-gmap-btn" id="ndGmBossBtn" style="flex-shrink:0;border-color:rgba(209,59,76,.62);background:rgba(44,16,22,.92);color:#ffc4cb">Боссы</button>`;
      document.body.appendChild(bar);
      bar.querySelector('#ndGmHomeBtn').onclick = () => {
        window.NDAudio?.init?.(); window.NDAudio?.click?.();
        window.NDPhone?.setLocation?.('district');
      };
      bar.querySelector('#ndGmStoryBtn').onclick = () => {
        window.NDAudio?.init?.(); window.NDAudio?.click?.();
        openStoryDossier();
      };
      bar.querySelector('#ndGmBossBtn').onclick = () => {
        window.NDAudio?.init?.(); window.NDAudio?.click?.();
        const ND2 = getND();
        if (ND2?.openSheet) ND2.openSheet('boss');
        else document.querySelector('#nav [data-sh="boss"], [data-sh="boss"]')?.click();
      };
    }
    return bar;
  }

  function updateGlobalMapStoryBar() {
    const ND = getND(); if (!ND) return;
    const bar = ensureGlobalMapStoryBar();
    const cl = document.body.classList;
    const hs = window.NDPhone?.getHomeState?.();
    const onGlobal2D = ND.RT?.mode === 'map'
      && !hs?.hm?.atHome
      && !hs?.hm?.inDistrict
      && !cl.contains('inrace') && !cl.contains('city') && !cl.contains('drift')
      && !cl.contains('gar-open') && !cl.contains('sheet-open')
      && !window.NDPhone?.isOpen?.()
      && !window.NDDoorFlow?.isRunning?.()
      && !(ST.overlay && ST.overlay.classList.contains('is-on'));

    bar.classList.toggle('hidden', !onGlobal2D);
    if (onGlobal2D) {
      const nxt = getNextStep();
      const txtEl = document.getElementById('ndGmStoryTxt');
      if (txtEl) {
        txtEl.textContent = nxt.allDone
          ? 'Сюжет: все 5 глав пройдены'
          : `Сюжет Гл.${nxt.chapterIdx + 1}: ${nxt.step.title}`;
      }
    }
  }

  function maybeStartPrologue() {
    if (ST.prologueChecked) return;
    ST.prologueChecked = true;
    const stSave = ensureStorySave();
    if (stSave && !stSave.prologueDone) {
      setTimeout(() => {
        if (!window.NDPhone?.isOpen?.()) playAwakeningPrologue();
      }, 450);
    }
  }

  function install() {
    if (!window.ND) { setTimeout(install, 140); return; }
    if (window.NDStory?._installed) return;
    ensureStorySave();

    new MutationObserver(updateGlobalMapStoryBar).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    setInterval(() => { updateGlobalMapStoryBar(); onRaceFinishCheck(); }, 450);
    setTimeout(updateGlobalMapStoryBar, 200);

    window.NDStory = {
      _installed: true,
      CHAPTERS,
      PORTRAITS,
      maybeStartPrologue,
      playAwakeningPrologue,
      openBossIntro,
      openStoryDossier,
      startNextStoryStep,
      getNextStep,
      getCurrentChapter,
      getCurrentBoss,
      updateGlobalMapStoryBar,
      injectFinishStoryButton,
      onRaceFinishCheck
    };
  }

  install();
})();
