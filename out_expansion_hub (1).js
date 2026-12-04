(() => {
  'use strict';

  const LB_CACHE_KEY = 'nd_offline_lb_cache_v2';
  const TERR_CACHE_KEY = 'nd_global_terr_cache_v1';
  const CLAN_CACHE_KEY = 'nd_global_clan_cache_v1';
  const DM_CACHE_KEY = 'nd_phone_dm_v1';

  const PHONE_APPS = ['home', 'map', 'contacts', 'browser', 'orders'];
  const SWIPE_APPS = ['home', 'contacts', 'browser', 'orders'];

  const PHONE = {
    activeTab: 'map',     // 'home' | 'map' | 'contacts' | 'browser' | 'orders'
    homeSub: 'overview',  // 'overview' | 'realty'
    browserSub: 'rooms',  // 'rooms' | 'clans'
    ordersSub: 'ops',     // 'ops' | 'territories' | 'contracts'
    quickOpen: false,
    profileTarget: null,
    chatTarget: null,
    rooms: [],
    roomDraft: { kind: 'city', mode: 'free', bet: 0, maxPlayers: 4 },
    liveDuel: null,
    tourney: null,
    exitAnimRunning: false
  };

  const UG = { open: false, tab: 'mechanic' }; // 'scrap' | 'mechanic' | 'market'
  const GLOBAL = { territories: {}, clans: [] };
  let DM_LOG = {};

  try { GLOBAL.territories = JSON.parse(localStorage.getItem(TERR_CACHE_KEY) || '{}') || {}; } catch {}
  try { GLOBAL.clans = JSON.parse(localStorage.getItem(CLAN_CACHE_KEY) || '[]') || []; } catch {}
  try { DM_LOG = JSON.parse(localStorage.getItem(DM_CACHE_KEY) || '{}') || {}; } catch {}

  function getND() { return window.ND; }
  function getExp() { return window.NDData?.EXP || {}; }
  function getCars() { return window.NDData?.CARS || []; }
  function getHomes() { return getExp().HOMES || []; }
  function getHomeDef(id) { return window.NDData?.getHomeById?.(id) || getHomes()[0] || { id: 'apt_1', name: 'Однокомнатная квартира', short: 'Однушка', dk: 0, baseSlots: 2, maxSlots: 3, slotUpgradeCost: 35000, workshopCost: 145000, hasBuiltInWorkshop: false, theme: 'box', desc: '' }; }
  function getDist(dk) {
    const list = window.NDData?.DIST || [];
    const idx = Math.max(0, Math.min(Math.max(0, list.length - 1), Number(dk) || 0));
    return list[idx] || { n: 'Центр', col: '#c93446' };
  }

  // =========================================================================
  // 1. ЕДИНЫЕ СТИЛИ ИНТЕРФЕЙСА-ТЕЛЕФОНА (МЯГКАЯ ПАЛИТРА, КНОПКИ >= 44px, SAFE AREA)
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('ndExpHubCss')) return;
    const st = document.createElement('style');
    st.id = 'ndExpHubCss';
    st.textContent = `
      :root{
        --ph-bg:#0c0f16; --ph-surf:#131823; --ph-card:#171d2b; --ph-line:#252e42;
        --ph-txt:#e8edf7; --ph-mut:#8c97ae; --ph-amb:#d99a38; --ph-red:#b83242;
        --ph-ok:#3fb977; --ph-blu:#4a8fd6; --ph-lock:#4d5669;
        --ph-nav-h:calc(62px + env(safe-area-inset-bottom, 0px));
      }
      /* Заменяем старый #nav на внутриигровой телефон */
      body.phone-ui #nav{display:none!important}

      /* Нижняя панель приложений телефона */
      .ph-nav{
        position:fixed;left:0;right:0;bottom:0;z-index:88;
        display:grid;grid-template-columns:repeat(5,1fr);gap:2px;
        padding:6px 6px calc(6px + env(safe-area-inset-bottom, 0px));
        background:rgba(12,15,22,.96);backdrop-filter:blur(10px);
        border-top:1px solid var(--ph-line);box-shadow:0 -8px 24px rgba(0,0,0,.55)
      }
      .ph-nav.hidden{display:none!important}
      .ph-tab{
        min-height:48px;border:none;border-radius:10px;background:transparent;
        color:var(--ph-mut);display:flex;flex-direction:column;align-items:center;
        justify-content:center;gap:2px;cursor:pointer;padding:4px 2px;
        font-family:"JetBrains Mono",monospace;font-size:9px;font-weight:700;
        transition:background .15s,color .15s,transform .1s
      }
      .ph-tab:active{transform:scale(.95)}
      .ph-tab .ic{font-size:17px;line-height:1}
      .ph-tab.on{background:#1b2233;color:var(--ph-amb);box-shadow:inset 0 0 0 1px rgba(217,154,56,.38)}

      /* Верхняя полоска местоположения на карте + быстрые кнопки в зоне большого пальца */
      .ph-map-dock{
        position:fixed;left:10px;right:10px;bottom:calc(var(--ph-nav-h) + 8px);z-index:42;
        display:flex;flex-direction:column;gap:6px;pointer-events:none
      }
      .ph-map-dock.hidden{display:none!important}
      .ph-map-row{display:flex;align-items:center;gap:6px;pointer-events:auto}
      .ph-loc-pill{
        flex:1;min-height:44px;padding:6px 10px;border-radius:11px;
        background:rgba(16,20,30,.92);border:1px solid var(--ph-line);
        color:var(--ph-txt);display:flex;align-items:center;justify-content:space-between;gap:6px;
        font-family:"JetBrains Mono",monospace;font-size:10px;cursor:pointer
      }
      .ph-loc-pill b{color:var(--ph-amb);font-size:10.5px}
      .ph-mini-btn{
        min-height:44px;padding:0 11px;border-radius:11px;
        background:rgba(19,24,35,.94);border:1px solid var(--ph-line);color:var(--ph-txt);
        font-family:"JetBrains Mono",monospace;font-size:10px;font-weight:700;cursor:pointer;
        display:inline-flex;align-items:center;justify-content:center;gap:5px
      }
      .ph-mini-btn.amb{border-color:rgba(217,154,56,.55);color:#f3d28c}
      .ph-mini-btn.go{background:#183326;border-color:var(--ph-ok);color:#a7f3cc}

      /* Кнопка быстрого старта гонки (доступна с любого экрана телефона, зона большого пальца) */
      .ph-quick-fab{
        position:fixed;right:12px;bottom:calc(var(--ph-nav-h) + 64px);z-index:92;
        min-height:46px;min-width:46px;padding:0 14px;border-radius:14px;
        background:linear-gradient(180deg,#b83242,#84202d);border:1.5px solid #e06a78;
        color:#fff;font-family:"JetBrains Mono",monospace;font-size:10.5px;font-weight:800;
        display:inline-flex;align-items:center;gap:6px;cursor:pointer;
        box-shadow:0 8px 22px rgba(0,0,0,.6)
      }
      .ph-quick-fab.hidden{display:none!important}
      .ph-quick-fab:active{transform:scale(.96)}

      /* Окно приложений телефона */
      .ph-shell{
        position:fixed;left:0;right:0;top:calc(46px + env(safe-area-inset-top, 0px));
        bottom:var(--ph-nav-h);z-index:84;
        background:linear-gradient(180deg,#0d1018,#0a0d14);
        display:flex;flex-direction:column;overflow:hidden;
        border-top:1px solid var(--ph-line)
      }
      .ph-shell.hidden{display:none!important}
      .ph-app-head{
        display:flex;align-items:center;justify-content:space-between;gap:8px;
        padding:10px 12px;background:#121722;border-bottom:1px solid var(--ph-line);flex-shrink:0
      }
      .ph-app-head h2{margin:0;font-size:14px;color:var(--ph-txt);letter-spacing:.2px}
      .ph-app-head .sub{font-size:10px;color:var(--ph-mut);font-family:"JetBrains Mono",monospace;margin-top:2px}
      .ph-seg{
        display:flex;gap:6px;padding:8px 12px;background:#0f141e;border-bottom:1px solid #1d2435;flex-shrink:0
      }
      .ph-seg button{
        flex:1;min-height:44px;border-radius:10px;border:1px solid var(--ph-line);
        background:var(--ph-card);color:var(--ph-mut);font-family:"JetBrains Mono",monospace;
        font-size:10px;font-weight:700;cursor:pointer
      }
      .ph-seg button.on{background:#21293c;border-color:var(--ph-amb);color:#f5d896}

      .ph-scroll{
        flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;
        padding:12px 12px 76px;display:flex;flex-direction:column;gap:12px
      }

      /* Единые карточки, кнопки (>=44px) и состояния */
      .ph-sec-title{
        margin:0;font-size:10.5px;color:var(--ph-amb);
        font-family:"JetBrains Mono",monospace;letter-spacing:.5px;text-transform:uppercase
      }
      .ph-card{
        padding:11px;border-radius:12px;background:var(--ph-card);
        border:1px solid var(--ph-line);display:flex;flex-direction:column;gap:8px
      }
      .ph-card.state-ok{border-color:rgba(63,185,119,.45)}
      .ph-card.state-active{border-color:rgba(217,154,56,.6);background:linear-gradient(180deg,#1d2232,#151a27)}
      .ph-card.state-lock{opacity:.76;border-color:#262d3d}
      .ph-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
      .ph-grid2{display:grid;grid-template-columns:repeat(2,1fr);gap:8px}
      .ph-grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:6px}
      .ph-mut{font-size:11px;color:var(--ph-mut);line-height:1.35}
      .ph-mono{font-family:"JetBrains Mono",monospace}

      .ph-badge{
        display:inline-flex;align-items:center;padding:3px 7px;border-radius:6px;
        font-family:"JetBrains Mono",monospace;font-size:9px;font-weight:800;white-space:nowrap
      }
      .ph-badge.ok{background:rgba(63,185,119,.16);color:#6ee0a0;border:1px solid rgba(63,185,119,.4)}
      .ph-badge.prog{background:rgba(217,154,56,.16);color:#f2c96b;border:1px solid rgba(217,154,56,.45)}
      .ph-badge.lock{background:rgba(107,118,140,.16);color:#9aa5ba;border:1px solid rgba(107,118,140,.35)}
      .ph-badge.done{background:rgba(74,143,214,.16);color:#8cc4ff;border:1px solid rgba(74,143,214,.4)}
      .ph-badge.crim{background:rgba(184,50,66,.18);color:#ff9ba6;border:1px solid rgba(184,50,66,.45)}

      .ph-btn{
        min-height:44px;padding:8px 12px;border-radius:10px;
        border:1px solid var(--ph-line);background:#1d2436;color:var(--ph-txt);
        font-family:"JetBrains Mono",monospace;font-size:10.5px;font-weight:700;
        cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:6px;
        text-align:center;line-height:1.2
      }
      .ph-btn:active{transform:scale(.98)}
      .ph-btn:disabled{opacity:.45;cursor:not-allowed;transform:none}
      .ph-btn.go{background:#1b3b2c;border-color:var(--ph-ok);color:#c2f7dc}
      .ph-btn.amb{background:#302515;border-color:var(--ph-amb);color:#fce09b}
      .ph-btn.crim{background:#331820;border-color:var(--ph-red);color:#ffc7ce}
      .ph-btn.blu{background:#18293f;border-color:var(--ph-blu);color:#cde4ff}
      .ph-input{
        min-height:44px;padding:0 11px;border-radius:10px;
        background:#0f141f;border:1px solid var(--ph-line);color:#fff;
        font-size:12px;outline:none;width:100%;box-sizing:border-box
      }
      .ph-input:focus{border-color:var(--ph-amb)}

      /* Превью дома 2.5D внутри приложения Дом */
      .ph-home-stage{
        position:relative;width:100%;height:178px;border-radius:12px;overflow:hidden;
        border:1px solid var(--ph-line);background:#0c0f16;flex-shrink:0
      }
      .ph-home-stage canvas{width:100%;height:100%;display:block}
      .ph-home-tag{
        position:absolute;left:8px;top:8px;padding:4px 8px;border-radius:7px;
        background:rgba(10,13,20,.84);border:1px solid rgba(217,154,56,.45);
        font-family:"JetBrains Mono",monospace;font-size:9.5px;color:#f5d896;font-weight:700
      }

      /* Модальные окна поверх телефона (Быстрая гонка, Профиль, Чат, 2.5D-выход из дома, Подполье) */
      .ph-modal-bg{
        position:fixed;inset:0;z-index:112;background:rgba(6,8,13,.84);backdrop-filter:blur(6px);
        display:flex;align-items:flex-end;justify-content:center;padding:10px 10px calc(12px + env(safe-area-inset-bottom, 0px))
      }
      .ph-modal-bg.center{align-items:center}
      .ph-modal-bg.hidden{display:none!important}
      .ph-modal{
        width:100%;max-width:440px;max-height:84vh;background:#10141f;
        border:1.5px solid var(--ph-line);border-radius:14px;display:flex;flex-direction:column;overflow:hidden
      }
      .ph-modal-h{
        display:flex;align-items:center;justify-content:space-between;padding:10px 12px;
        background:#151b29;border-bottom:1px solid var(--ph-line)
      }
      .ph-modal-h b{font-size:13px;color:#fff}
      .ph-modal-b{padding:12px;overflow-y:auto;display:flex;flex-direction:column;gap:10px}

      /* Полноэкранная 2.5D-анимация выхода из дома */
      .ph-anim-ov{
        position:fixed;inset:0;z-index:140;background:#07090f;display:flex;flex-direction:column
      }
      .ph-anim-ov.hidden{display:none!important}
      .ph-anim-ov canvas{width:100%;height:100%;display:block}
      .ph-anim-skip{
        position:fixed;right:14px;bottom:calc(18px + env(safe-area-inset-bottom, 0px));z-index:142;
        min-height:44px;padding:0 16px;border-radius:11px;background:rgba(16,20,30,.88);
        border:1px solid var(--ph-line);color:#e8edf7;font-family:"JetBrains Mono",monospace;
        font-size:10.5px;font-weight:700;cursor:pointer
      }
      .ph-anim-cap{
        position:fixed;left:14px;right:120px;bottom:calc(20px + env(safe-area-inset-bottom, 0px));z-index:142;
        padding:10px 12px;border-radius:11px;background:rgba(12,15,22,.88);
        border:1px solid rgba(217,154,56,.4);color:#f3e5c4;font-size:11.5px;line-height:1.3
      }

      /* Подпольная мастерская */
      .ug-overlay{position:fixed;inset:0;z-index:106;background:#07060a;display:flex;flex-direction:column;overflow:hidden}
      .ug-overlay.hidden{display:none!important}
      .ug-top{display:flex;align-items:center;justify-content:space-between;padding:calc(8px + env(safe-area-inset-top, 0px)) 12px 8px;background:#120d11;border-bottom:1px solid #381a24}
      .ug-top h2{margin:0;font-size:13px;color:#fde68a;font-family:"JetBrains Mono",monospace}
      .ug-stage-wrap{position:relative;width:100%;height:30vh;min-height:175px;max-height:245px;background:#08060a;border-bottom:1.5px solid #4c1d2a;flex-shrink:0}
      .ug-stage-wrap canvas{width:100%;height:100%;display:block}
      .ug-tabs{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;padding:8px 10px;background:#100c10;border-bottom:1px solid #2b1820;flex-shrink:0}
      .ug-body{flex:1;overflow-y:auto;padding:12px 12px calc(18px + env(safe-area-inset-bottom, 0px));display:flex;flex-direction:column;gap:12px;background:linear-gradient(180deg,#0d0a0f,#08080c)}

      /* Карточка-баннер в системных шторках */
      .hub-inline-card{padding:10px;border-radius:10px;background:#151b29;border:1px solid var(--ph-red);display:flex;flex-direction:column;gap:8px;margin-bottom:10px}
      .hub-clan-lb{padding:10px;border-radius:10px;background:#111622;border:1px solid var(--ph-line);display:flex;flex-direction:column;gap:8px;margin-bottom:10px}
      .hub-clan-row{display:flex;align-items:center;justify-content:space-between;gap:8px;padding:8px;border-radius:9px;background:#171d2c;border:1px solid #242d42}
      .hub-clan-tag{font-family:"JetBrains Mono",monospace;font-size:9.5px;font-weight:800;padding:3px 6px;border-radius:5px;color:#fff}
      .ph-dm-box{display:flex;flex-direction:column;gap:6px;max-height:210px;overflow-y:auto;padding:8px;border-radius:9px;background:#0b0e16;border:1px solid #1e2638}
      .ph-dm-msg{padding:6px 9px;border-radius:8px;font-size:11px;max-width:85%}
      .ph-dm-msg.me{align-self:flex-end;background:#23324a;color:#eef4ff}
      .ph-dm-msg.them{align-self:flex-start;background:#181e2c;color:#cfd6e4}
      /* 2.5D Пролог: пробуждение в однушке, визит кента, выбор 1 из 3 стартовых авто */
      .pro-ov{position:fixed;inset:0;z-index:150;background:#07090f;display:flex;flex-direction:column;overflow:hidden}
      .pro-ov.hidden{display:none!important}
      .pro-stage{position:relative;flex:1;min-height:48vh;background:#090c14;overflow:hidden}
      .pro-stage canvas{width:100%;height:100%;display:block}
      .pro-dialog-panel{
        padding:12px 14px calc(14px + env(safe-area-inset-bottom, 0px));
        background:linear-gradient(180deg,#111622,#0b0e16);
        border-top:1.5px solid #2b354d;display:flex;flex-direction:column;gap:10px;flex-shrink:0
      }
      .pro-speaker-row{display:flex;align-items:center;justify-content:space-between;gap:8px}
      .pro-speaker{
        display:inline-flex;align-items:center;gap:6px;padding:4px 10px;border-radius:8px;
        background:#1c2335;border:1px solid rgba(217,154,56,.45);
        font-family:"JetBrains Mono",monospace;font-size:10.5px;font-weight:800;color:#f5d896
      }
      .pro-text{font-size:13px;line-height:1.45;color:#e8edf7;min-height:54px}
      .pro-pick-ov{
        position:fixed;inset:0;z-index:152;background:#090c14;display:flex;flex-direction:column;overflow:hidden
      }
      .pro-pick-ov.hidden{display:none!important}
      .pro-pick-head{
        padding:calc(12px + env(safe-area-inset-top, 0px)) 14px 10px;
        background:#121723;border-bottom:1px solid #252e42
      }
      .pro-pick-head h2{margin:0;font-size:15px;color:#f5d896}
      .pro-pick-scroll{
        flex:1;overflow-y:auto;padding:12px 12px calc(18px + env(safe-area-inset-bottom, 0px));
        display:flex;flex-direction:column;gap:10px
      }
      .pro-car-card{
        padding:11px;border-radius:12px;background:#151b29;border:1.5px solid #28334a;
        display:flex;flex-direction:column;gap:8px
      }
      .pro-car-thumb{
        width:100%;height:96px;border-radius:9px;background:radial-gradient(circle at 50% 60%,#232b3e,#0f131d);
        display:flex;align-items:center;justify-content:center;overflow:hidden;border:1px solid #20283b
      }
      .pro-car-thumb img{max-width:88%;max-height:84%;object-fit:contain}
      .pro-stats{display:grid;grid-template-columns:repeat(4,1fr);gap:5px;text-align:center}
      .pro-stats>div{padding:5px 3px;border-radius:7px;background:#0e121c;border:1px solid #1e2638}
      .pro-stats span{display:block;font-size:8.5px;color:#8c97ae}
      .pro-stats b{font-size:10.5px;color:#f0f4fc;font-family:"JetBrains Mono",monospace}
      /* Сюжет, комикс-диалоги, 2.5D-ролики и экраны боссов */
      .st-ov{position:fixed;inset:0;z-index:154;background:#080a10;display:flex;flex-direction:column;overflow:hidden}
      .st-ov.hidden{display:none!important}
      .st-top{
        display:flex;align-items:center;justify-content:space-between;gap:8px;
        padding:calc(10px + env(safe-area-inset-top, 0px)) 12px 10px;
        background:#121723;border-bottom:1px solid #263046;flex-shrink:0
      }
      .st-top h2{margin:0;font-size:14px;color:#f5d896}
      .st-scroll{
        flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;
        padding:12px 12px calc(22px + env(safe-area-inset-bottom, 0px));
        display:flex;flex-direction:column;gap:11px
      }
      .st-ch-card{
        padding:11px;border-radius:12px;background:#151b29;border:1.5px solid #263046;
        display:flex;flex-direction:column;gap:8px
      }
      .st-ch-card.cur{border-color:#d99a38;background:linear-gradient(180deg,#1d2334,#141926)}
      .st-ch-card.done{border-color:rgba(63,185,119,.45)}
      .st-ch-card.lock{opacity:.64}
      .st-ch-head{display:flex;align-items:center;gap:10px}
      .st-mini-port{
        width:56px;height:56px;border-radius:10px;border:1.5px solid #35415c;
        background:#0d111a;overflow:hidden;flex-shrink:0
      }
      .st-mini-port canvas{width:100%;height:100%;display:block}

      /* Комикс-диалог */
      .cm-ov{
        position:fixed;inset:0;z-index:156;background:#07090f;display:flex;flex-direction:column;overflow:hidden
      }
      .cm-ov.hidden{display:none!important}
      .cm-banner{
        padding:calc(10px + env(safe-area-inset-top, 0px)) 12px 8px;
        background:#121622;border-bottom:2px solid #d99a38;
        display:flex;align-items:center;justify-content:space-between;gap:8px;flex-shrink:0
      }
      .cm-banner b{font-family:"JetBrains Mono",monospace;font-size:11px;color:#f5d896;letter-spacing:.4px}
      .cm-panels{
        flex:1;display:flex;flex-direction:column;gap:10px;padding:12px;
        background:radial-gradient(circle at 50% 25%,#1a2133,#090c14);overflow-y:auto
      }
      .cm-frame{
        position:relative;width:100%;min-height:208px;border-radius:12px;overflow:hidden;
        border:2.5px solid #e8edf7;box-shadow:0 8px 24px rgba(0,0,0,.65);background:#0c1019
      }
      .cm-frame canvas{width:100%;height:208px;display:block}
      .cm-badge{
        position:absolute;top:8px;left:8px;padding:4px 9px;border-radius:6px;
        background:#0d1018;border:1.5px solid #d99a38;color:#f5d896;
        font-family:"JetBrains Mono",monospace;font-size:10px;font-weight:800;text-transform:uppercase
      }
      .cm-badge.right{left:auto;right:8px}
      .cm-bubble{
        position:relative;padding:13px 14px;border-radius:14px;
        background:#f3f5fa;color:#11151f;border:2.5px solid #161c2a;
        font-size:13.5px;line-height:1.45;font-weight:600;
        box-shadow:0 6px 18px rgba(0,0,0,.45)
      }
      .cm-bubble::before{
        content:"";position:absolute;top:-11px;left:28px;
        border-width:0 10px 11px 10px;border-style:solid;
        border-color:transparent transparent #f3f5fa transparent
      }
      .cm-bubble.right::before{left:auto;right:28px}
      .cm-foot{
        padding:10px 12px calc(14px + env(safe-area-inset-bottom, 0px));
        background:#10141f;border-top:1px solid #242e42;display:grid;grid-template-columns:1fr 1.6fr;gap:8px;flex-shrink:0
      }

      /* Экран знакомства с боссом (Boss Intro Showcase) */
      .bi-ov{position:fixed;inset:0;z-index:158;background:#07090f;display:flex;flex-direction:column;overflow:hidden}
      .bi-ov.hidden{display:none!important}
      .bi-hero{position:relative;height:36vh;min-height:210px;max-height:280px;background:#0a0d16;border-bottom:2px solid #b83242;flex-shrink:0}
      .bi-hero canvas{width:100%;height:100%;display:block}
      .bi-hero-title{
        position:absolute;left:12px;right:12px;bottom:10px;
        padding:8px 10px;border-radius:10px;background:rgba(10,13,20,.88);border:1px solid rgba(255,255,255,.16)
      }
      .bi-hero-title h2{margin:0;font-size:17px;color:#fff}
      .bi-hero-title .sub{font-family:"JetBrains Mono",monospace;font-size:10px;color:#f5d896;margin-top:2px}
      .bi-body{
        flex:1;overflow-y:auto;padding:12px 12px calc(16px + env(safe-area-inset-bottom, 0px));
        display:flex;flex-direction:column;gap:10px
      }
      .bi-mech{
        padding:10px 11px;border-radius:11px;background:#191622;border:1.5px solid #b83242;
        display:flex;flex-direction:column;gap:4px
      }
      .bi-rew{
        display:flex;flex-wrap:wrap;gap:6px
      }
      .bi-rew span{
        padding:4px 8px;border-radius:7px;background:#161e2e;border:1px solid #2b3854;
        font-family:"JetBrains Mono",monospace;font-size:10px;color:#dbe4f5;font-weight:700
      }
    `;
    document.head.appendChild(st);
  }

  // =========================================================================
  // 2. СОСТОЯНИЕ ДОМОВ, МЕСТОПОЛОЖЕНИЯ И ГЛОБАЛЬНЫХ ДАННЫХ
  // =========================================================================
  function ensureExpState() {
    const ND = getND();
    if (!ND || !ND.S) return null;
    const S = ND.S;
    if (!S.exp || typeof S.exp !== 'object') S.exp = {};
    const E = S.exp;

    if (!E.clientDone) E.clientDone = {};
    if (!E.seasonDone) E.seasonDone = {};
    if (!E.projects) E.projects = {};
    if (!E.pawns) E.pawns = {};
    if (!E.serialOwned) E.serialOwned = [];
    if (!E.trophyPlates) E.trophyPlates = [];
    if (!E.clanWarPts) E.clanWarPts = {};
    if (!E.taxBanks) E.taxBanks = {};
    if (!E.sabotageLast) E.sabotageLast = 0;
    if (!E.story || typeof E.story !== 'object') E.story = { chapter: 0, warmupDone: {}, bossDone: {}, rewardsClaimed: {} };
    if (!E.story.warmupDone) E.story.warmupDone = {};
    if (!E.story.bossDone) E.story.bossDone = {};
    if (!E.story.rewardsClaimed) E.story.rewardsClaimed = {};
    if (!Array.isArray(E.legends) || !E.legends.length) E.legends = [...(getExp().LEGEND_BOARD_SEED || [])];

    // Единое состояние системы домов, гаража и мастерской
    if (!E.home || typeof E.home !== 'object') {
      E.home = {
        currentId: 'apt_1',
        owned: { apt_1: 1 },
        extraSlots: {},
        workshops: {},
        atHome: true,
        atWorkshop: false,
        mapDk: 0
      };
    }
    if (!E.home.owned) E.home.owned = { apt_1: 1 };
    E.home.owned.apt_1 = 1;
    if (!E.home.extraSlots) E.home.extraSlots = {};
    if (!E.home.workshops) E.home.workshops = {};

    const curHome = getHomeDef(E.home.currentId);
    if (curHome.hasBuiltInWorkshop) E.home.workshops[curHome.id] = 1;
    S.garageTheme = curHome.theme || 'box';
    S.garSlots = window.NDData?.calcHomeSlots ? window.NDData.calcHomeSlots(S) : Math.max(curHome.baseSlots, Object.keys(S.o || {}).filter(k => S.o[k]).length);

    // Применяем сохранённый многократный подпольный форсаж (+500 л.с. × этап)
    if (S.st && typeof S.st === 'object') {
      for (const k in S.st) {
        const q = S.st[k];
        if (q && q.u && q.ugBonusHp) {
          try { Object.defineProperty(q.u, '_ugBonusHp', { value: Number(q.ugBonusHp) || 0, writable: true, enumerable: false, configurable: true }); } catch {}
        }
      }
    }

    // Синхронизируем глобальные территории
    const mapKings = {};
    const now = Date.now();
    Object.keys(GLOBAL.territories || {}).forEach(dk => {
      const t = GLOBAL.territories[dk];
      if (!t || !t.ownerNick) return;
      mapKings[dk] = { nick: t.ownerClan ? `[${t.ownerClan}] ${t.ownerNick}` : t.ownerNick, hp: t.hp, time: t.bestTime };
      if (t.ownerNick.toLowerCase() === String(S.nick || '').toLowerCase()) {
        if (!E.taxBanks[dk]) E.taxBanks[dk] = { bank: 0, lastTick: now };
        const mins = Math.floor((now - (E.taxBanks[dk].lastTick || now)) / 60000);
        if (mins >= 1) {
          E.taxBanks[dk].bank = Math.min(250000, (E.taxBanks[dk].bank || 0) + mins * (550 + Number(dk) * 200));
          E.taxBanks[dk].lastTick = now;
        }
      } else if (E.taxBanks[dk]) {
        E.taxBanks[dk].lastTick = now;
      }
    });
    S.districtKings = mapKings;
    return E;
  }

  function getHomeState() {
    const E = ensureExpState();
    const hm = E?.home || { currentId: 'apt_1', owned: { apt_1: 1 }, extraSlots: {}, workshops: {}, atHome: true, atWorkshop: false, mapDk: 0 };
    const def = getHomeDef(hm.currentId);
    const hasHomeWs = !!(def.hasBuiltInWorkshop || hm.workshops?.[def.id]);
    const extra = Math.max(0, Number(hm.extraSlots?.[def.id]) || 0);
    const slots = Math.min(def.maxSlots, def.baseSlots + extra);
    const ownedCars = Object.keys(getND()?.S?.o || {}).filter(k => getND().S.o[k]).length;
    return { hm, def, hasHomeWs, extra, slots, ownedCars };
  }

  function addLegend(dk, type, text) {
    const E = ensureExpState(); if (!E) return;
    E.legends.unshift({ ts: Date.now(), dk: dk || 0, type, text });
    if (E.legends.length > 25) E.legends.length = 25;
    getND()?.save();
  }

  // =========================================================================
  // 3. СЕРВЕРНАЯ СИНХРОНИЗАЦИЯ КЛАНОВ, ТЕРРИТОРИЙ И КОМНАТ
  // =========================================================================
  function pushMyClanToServer() {
    const ND = getND();
    if (!ND?.S?.clan?.tag) return;
    const cl = ND.S.clan;
    window.NDWsSend?.({
      t: 'clan_sync',
      tag: cl.tag,
      name: cl.name || cl.tag,
      col: cl.col || '#9e2634',
      bank: Number(cl.bank) || 0,
      rep: Number(cl.rep) || 0,
      lvl: Number(cl.lvl) || 1
    });
  }

  function requestGlobalSync() {
    pushMyClanToServer();
    window.NDWsSend?.({ t: 'terr_req' });
    window.NDWsSend?.({ t: 'clan_lb_req' });
    window.NDWsSend?.({ t: 'room_list' });
  }

  function bindServerSync() {
    window.NDWsOn?.(msg => {
      if (!msg || !msg.t) return;
      if (msg.t === '__ws_open') { setTimeout(requestGlobalSync, 350); return; }
      if (msg.t === 'room_list' && Array.isArray(msg.rooms)) {
        PHONE.rooms = msg.rooms;
        if (PHONE.activeTab === 'browser') renderPhoneApp();
        return;
      }
      if (msg.t === 'terr_sync' || msg.t === 'world' || msg.t === 'clan_lb') {
        if (msg.territories && typeof msg.territories === 'object') {
          const merged = {};
          for (const dk in msg.territories) {
            const inc = msg.territories[dk];
            const prev = GLOBAL.territories[dk];
            const keepGhost = (!inc.ghost && prev && prev.ownerNick === inc.ownerNick && prev.bestTime === inc.bestTime && Array.isArray(prev.ghost)) ? prev.ghost : inc.ghost;
            merged[dk] = keepGhost ? { ...inc, ghost: keepGhost } : { ...inc };
          }
          GLOBAL.territories = merged;
          try { localStorage.setItem(TERR_CACHE_KEY, JSON.stringify(GLOBAL.territories)); } catch {}
          ensureExpState();
          window.NDMap?.refreshPOIs?.();
        }
        if (Array.isArray(msg.clans) && msg.clans.length) {
          GLOBAL.clans = msg.clans;
          try { localStorage.setItem(CLAN_CACHE_KEY, JSON.stringify(GLOBAL.clans)); } catch {}
          if (window.NDOnline?.state) window.NDOnline.state.clans = msg.clans;
        }
        if (msg.event && msg.event.nick) {
          const dName = getDist(msg.event.dk).n;
          const tagPre = msg.event.clan ? `[${msg.event.clan}] ` : '';
          addLegend(msg.event.dk, 'king', msg.event.prevNick
            ? `${tagPre}${msg.event.nick} отжал ${dName} у ${msg.event.prevNick}!`
            : `${tagPre}${msg.event.nick} захватил район ${dName}!`);
        }
        if (PHONE.activeTab !== 'map') renderPhoneApp();
        refreshClanSheetLeaderboard();
      }
    });
  }

  function syncOfflineLeaderboard() {
    const ost = window.NDOnline?.state, ND = getND();
    if (!ost || !ND) return;
    let cache = {};
    try { cache = JSON.parse(localStorage.getItem(LB_CACHE_KEY) || '{}'); } catch {}

    const onlineSet = new Set();
    const ingest = r => {
      if (!r || !r.nick) return;
      const key = String(r.nick).toLowerCase();
      const prev = cache[key] || {};
      cache[key] = {
        ...prev, ...r,
        netWorth: Math.max(prev.netWorth || 0, r.netWorth || 0),
        maxHp: Math.max(prev.maxHp || 0, r.maxHp || r.hp || 0),
        bestCarHp: Math.max(prev.bestCarHp || 0, r.bestCarHp || r.maxHp || r.hp || 0),
        lastSeen: Date.now()
      };
    };

    (ost.players || []).forEach(p => { onlineSet.add(String(p.nick || '').toLowerCase()); ingest(p); });
    (ost.friends || []).forEach(f => { if (f.online) onlineSet.add(String(f.nick || '').toLowerCase()); ingest(f); });
    (ost.leaderboard?.byWealth || []).forEach(ingest);
    (ost.leaderboard?.byHp || []).forEach(ingest);

    const cars = getCars();
    let myMaxHp = 0, myTopCar = ND.S.cur, myWorth = Math.max(0, Math.round(ND.S.cash || 0));
    Object.keys(ND.S.o || {}).forEach(k => {
      if (!ND.S.o[k]) return;
      const ci = Number(k);
      myWorth += cars[ci]?.pr || 0;
      const hp = ND.stats(ci).hp;
      if (hp >= myMaxHp) { myMaxHp = hp; myTopCar = ci; }
    });
    onlineSet.add(String(ND.S.nick || '').toLowerCase());
    cache[String(ND.S.nick || '').toLowerCase()] = {
      id: ost.myId || 'me', nick: ND.S.nick, avatar: ND.S.avatar, lvl: ND.lvl(),
      clan: ND.S.clan?.tag || '', netWorth: myWorth, maxHp: myMaxHp,
      bestCar: myTopCar, bestCarHp: myMaxHp, online: true, isMe: true, lastSeen: Date.now()
    };

    try { localStorage.setItem(LB_CACHE_KEY, JSON.stringify(cache)); } catch {}
    const all = Object.values(cache)
      .filter(r => {
        const key = String(r.nick || '').toLowerCase();
        const isOnline = onlineSet.has(key);
        const isDummyBot = /^racer(_\d+)?$/i.test(String(r.nick || '').trim()) && (r.netWorth || 0) === 0 && (r.maxHp || 0) <= 130;
        return isOnline || !isDummyBot;
      })
      .map(r => ({ ...r, online: onlineSet.has(String(r.nick || '').toLowerCase()) }));
    ost.leaderboard = {
      byWealth: [...all].sort((a, b) => (b.netWorth || 0) - (a.netWorth || 0)).slice(0, 50),
      byHp: [...all].sort((a, b) => (b.maxHp || 0) - (a.maxHp || 0)).slice(0, 50)
    };
  }

  // =========================================================================
  // 4. 2.5D-АНИМАЦИЯ ВЫХОДА ИЗ ДОМА НА ГЛОБАЛЬНУЮ КАРТУ + ПРЕВЬЮ ДОМА
  // =========================================================================
  function drawHomePreviewCanvas() {
    const cv = document.getElementById('phHomeCv');
    if (!cv) return;
    const w = cv.clientWidth || window.innerWidth - 24;
    const h = cv.clientHeight || 178;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const tw = Math.round(w * dpr), th = Math.round(h * dpr);
    if (cv.width !== tw || cv.height !== th) { cv.width = tw; cv.height = th; }
    const x = cv.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);

    const { def, hasHomeWs } = getHomeState();
    // Если в render.js (Часть 2) есть детализированный 2.5D-рендер комнаты — используем его
    if (typeof window.NDR?.drawHomeStage === 'function') {
      window.NDR.drawHomeStage(x, w, h, def, hasHomeWs);
      return;
    }

    // Базовый 2.5D-интерьер комнаты + вид во двор/гараж
    const flY = h * 0.72;
    const pal = {
      apt:     { w1: '#161a24', w2: '#1f2330', fl: '#141720', lamp: 'rgba(240,185,105,.20)', acc: '#d99a38' },
      town:    { w1: '#1b1619', w2: '#292023', fl: '#18151a', lamp: 'rgba(235,165,95,.22)', acc: '#d99a38' },
      loft:    { w1: '#1a171c', w2: '#2a2228', fl: '#15141a', lamp: 'rgba(235,180,110,.22)', acc: '#c98838' },
      villa:   { w1: '#141d29', w2: '#1e2c3e', fl: '#151c27', lamp: 'rgba(155,205,245,.20)', acc: '#5ca4e6' },
      mansion: { w1: '#151017', w2: '#231722', fl: '#100e14', lamp: 'rgba(210,85,100,.20)', acc: '#c93446' }
    }[def.roomStyle] || { w1: '#161a24', w2: '#1f2330', fl: '#141720', lamp: 'rgba(240,185,105,.20)', acc: '#d99a38' };

    const bg = x.createLinearGradient(0, 0, 0, flY);
    bg.addColorStop(0, pal.w1); bg.addColorStop(1, pal.w2);
    x.fillStyle = bg; x.fillRect(0, 0, w, flY);

    // Перспективные боковые стены (2.5D глубина)
    x.fillStyle = 'rgba(0,0,0,.28)';
    x.beginPath(); x.moveTo(0, 0); x.lineTo(w * 0.14, h * 0.12); x.lineTo(w * 0.14, flY); x.lineTo(0, h); x.closePath(); x.fill();
    x.beginPath(); x.moveTo(w, 0); x.lineTo(w * 0.86, h * 0.12); x.lineTo(w * 0.86, flY); x.lineTo(w, h); x.closePath(); x.fill();

    // Окно с ночным городом и мягким светом
    const wx = w * 0.20, wy = h * 0.16, ww = w * 0.34, wh = h * 0.36;
    const sky = x.createLinearGradient(wx, wy, wx, wy + wh);
    sky.addColorStop(0, '#0d182b'); sky.addColorStop(1, '#243452');
    x.fillStyle = sky; x.fillRect(wx, wy, ww, wh);
    x.fillStyle = '#101726';
    for (let i = 0; i < 6; i++) {
      const bx = wx + i * (ww / 6), bh = wh * (0.28 + ((i * 19) % 5) * 0.1);
      x.fillRect(bx, wy + wh - bh, ww / 6 - 2, bh);
    }
    x.strokeStyle = '#313a4f'; x.lineWidth = 2; x.strokeRect(wx, wy, ww, wh);
    x.beginPath(); x.moveTo(wx + ww * 0.5, wy); x.lineTo(wx + ww * 0.5, wy + wh); x.stroke();

    // Тёплый пучок света от окна/лампы
    const glow = x.createRadialGradient(w * 0.37, h * 0.25, 6, w * 0.45, h * 0.65, w * 0.45);
    glow.addColorStop(0, pal.lamp); glow.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = glow; x.fillRect(0, 0, w, h);

    // Дверь в гараж / выход справа
    const dx = w * 0.68, dy = h * 0.24, dw = w * 0.13, dh = flY - dy;
    x.fillStyle = '#12151e'; x.fillRect(dx, dy, dw, dh);
    x.strokeStyle = pal.acc; x.lineWidth = 1.6; x.strokeRect(dx, dy, dw, dh);
    x.fillStyle = '#e8c47a'; x.beginPath(); x.arc(dx + dw - 6, dy + dh * 0.55, 2.2, 0, Math.PI * 2); x.fill();

    // Пол в перспективе
    const fg = x.createLinearGradient(0, flY, 0, h);
    fg.addColorStop(0, pal.fl); fg.addColorStop(1, '#090b10');
    x.fillStyle = fg; x.fillRect(0, flY, w, h - flY);
    x.fillStyle = 'rgba(255,255,255,.08)'; x.fillRect(0, flY, w, 1);

    // Кровать / диван слева и столик с ключами
    x.fillStyle = '#252c3e'; x.fillRect(w * 0.17, flY - 18, w * 0.26, 18);
    x.fillStyle = '#333d54'; x.fillRect(w * 0.17, flY - 26, w * 0.08, 10);
    x.fillStyle = '#2d2420'; x.fillRect(w * 0.47, flY - 16, w * 0.14, 16);

    // Значок домашней мастерской если куплена
    if (hasHomeWs) {
      x.fillStyle = 'rgba(20,45,32,.9)'; x.fillRect(w - 116, 8, 108, 22);
      x.strokeStyle = '#3fb977'; x.lineWidth = 1.2; x.strokeRect(w - 116, 8, 108, 22);
      x.fillStyle = '#a7f3cc'; x.font = '700 9px "JetBrains Mono",monospace';
      x.textAlign = 'center'; x.textBaseline = 'middle';
      x.fillText('МАСТЕРСКАЯ ДОМА ✓', w - 62, 19);
    }
  }

  function playExitHomeAnim(onDone) {
    if (PHONE.exitAnimRunning) return;
    PHONE.exitAnimRunning = true;
    const ND = getND(), { def } = getHomeState();
    const curCarIdx = ND?.S?.cur || 0;
    const carObj = getCars()[curCarIdx] || { n: 'Твоя машина' };

    let ov = document.getElementById('phExitAnimOv');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'phExitAnimOv';
      ov.className = 'ph-anim-ov';
      ov.innerHTML = `<canvas id="phExitCv"></canvas>
        <div class="ph-anim-cap" id="phExitCap">Выходим из дома...</div>
        <button class="ph-anim-skip" id="phExitSkip">Пропустить ▸</button>`;
      document.body.appendChild(ov);
    }
    ov.classList.remove('hidden');

    const cv = document.getElementById('phExitCv');
    const cap = document.getElementById('phExitCap');
    const skipBtn = document.getElementById('phExitSkip');
    let aborted = false;

    const finish = () => {
      if (aborted) return;
      aborted = true;
      PHONE.exitAnimRunning = false;
      ov.classList.add('hidden');
      const E = ensureExpState();
      if (E?.home) {
        E.home.atHome = false;
        E.home.atWorkshop = false;
        E.home.mapDk = def.dk || 0;
        ND?.save?.();
      }
      if (typeof onDone === 'function') onDone();
    };
    skipBtn.onclick = finish;

    const t0 = performance.now();
    const dur = 2850;
    window.NDAudio?.beep?.(340, 0.08, 'triangle', 0.05);

    // Пытаемся подгрузить картинку текущей машины игрока
    const carImg = new Image();
    carImg.src = carObj.src || ('cars/car_' + String(curCarIdx + 1).padStart(2, '0') + '.webp');

    function frame(now) {
      if (aborted) return;
      const p = Math.min(1, (now - t0) / dur);
      const w = window.innerWidth, h = window.innerHeight;
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      }
      const x = cv.getContext('2d');
      x.setTransform(dpr, 0, 0, dpr, 0, 0);

      if (p < 0.36) {
        // СЦЕНА 1: Квартира — игрок встаёт и подходит к двери с 2.5D-параллаксом камеры
        const f = p / 0.36;
        cap.textContent = `${def.name}: берёшь ключи и выходишь за дверь...`;
        const camShift = f * 34;
        const flY = h * 0.68;

        const wg = x.createLinearGradient(0, 0, 0, flY);
        wg.addColorStop(0, '#0f131d'); wg.addColorStop(1, '#1d2230');
        x.fillStyle = wg; x.fillRect(0, 0, w, flY);
        x.fillStyle = '#12151e'; x.fillRect(0, flY, w, h - flY);

        // Окно с параллаксом
        x.fillStyle = '#17253d'; x.fillRect(w * 0.14 - camShift * 0.4, h * 0.22, w * 0.32, h * 0.25);
        x.strokeStyle = '#33405c'; x.lineWidth = 2; x.strokeRect(w * 0.14 - camShift * 0.4, h * 0.22, w * 0.32, h * 0.25);

        // Кровать
        x.fillStyle = '#252d40'; x.fillRect(w * 0.10 - camShift, flY - 34, w * 0.30, 34);

        // Входная дверь (открывается в конце сцены)
        const doorX = w * 0.72 - camShift * 0.7, doorY = h * 0.26, doorW = w * 0.18, doorH = flY - doorY;
        const openAmt = Math.max(0, (f - 0.62) / 0.38);
        x.fillStyle = '#090c14'; x.fillRect(doorX, doorY, doorW, doorH);
        if (openAmt > 0.05) {
          const outG = x.createLinearGradient(doorX, doorY, doorX + doorW, doorY + doorH);
          outG.addColorStop(0, 'rgba(217,154,56,.34)'); outG.addColorStop(1, 'rgba(74,143,214,.18)');
          x.fillStyle = outG; x.fillRect(doorX, doorY, doorW * openAmt, doorH);
        }
        x.fillStyle = '#2b2220'; x.fillRect(doorX + doorW * openAmt, doorY, doorW * (1 - openAmt), doorH);
        x.strokeStyle = '#d99a38'; x.lineWidth = 2; x.strokeRect(doorX, doorY, doorW, doorH);

        // Силуэт игрока встаёт и идёт к двери
        const px = w * 0.28 + f * (w * 0.44) - camShift * 0.7;
        const bob = Math.sin(f * 18) * 3.5;
        const standH = 44 + Math.min(1, f * 3) * 26;
        x.fillStyle = 'rgba(0,0,0,.45)'; x.beginPath(); x.ellipse(px, flY + 4, 16, 5, 0, 0, Math.PI * 2); x.fill();
        x.fillStyle = '#cfd7e6';
        x.fillRect(px - 8, flY - standH + bob, 16, standH * 0.56); // куртка
        x.fillStyle = '#1b2230';
        x.fillRect(px - 7, flY - standH * 0.44 + bob, 6, standH * 0.44);
        x.fillRect(px + 1, flY - standH * 0.44 - bob * 0.5, 6, standH * 0.44);
        x.fillStyle = '#e2c5a6'; x.beginPath(); x.arc(px, flY - standH - 9 + bob, 9, 0, Math.PI * 2); x.fill();
      } else {
        // СЦЕНА 2–3: Двор/гараж дома → садится в машину → фары + выезд на глобальную карту
        const f = (p - 0.36) / 0.64;
        const driveF = Math.max(0, (f - 0.42) / 0.58);
        cap.textContent = driveF <= 0
          ? `Садишься в ${carObj.n} и запускаешь мотор...`
          : `Выезжаем со двора в район «${getDist(def.dk).n}»!`;

        if (driveF > 0 && driveF < 0.06) window.NDAudio?.beep?.(180, 0.16, 'sawtooth', 0.06);

        const horizon = h * 0.54;
        const sky = x.createLinearGradient(0, 0, 0, horizon);
        sky.addColorStop(0, '#090d17'); sky.addColorStop(1, '#1b263c');
        x.fillStyle = sky; x.fillRect(0, 0, w, horizon);

        // Параллакс силуэта зданий
        const par = driveF * 95;
        x.fillStyle = '#111726';
        for (let i = -1; i < 8; i++) {
          const bx = i * 76 - (par * 0.45 % 76);
          const bh = 60 + ((i * 37) & 63);
          x.fillRect(bx, horizon - bh, 64, bh);
        }

        // Асфальт двора с перспективой
        const road = x.createLinearGradient(0, horizon, 0, h);
        road.addColorStop(0, '#1d2332'); road.addColorStop(1, '#0e111a');
        x.fillStyle = road; x.fillRect(0, horizon, w, h - horizon);
        x.strokeStyle = 'rgba(217,154,56,.45)'; x.lineWidth = 2;
        x.setLineDash([24, 18]); x.lineDashOffset = par * 2.4;
        x.beginPath(); x.moveTo(0, h * 0.74); x.lineTo(w, h * 0.74); x.stroke();
        x.setLineDash([]);

        // Машина игрока (выезжает вправо с плавным ускорением)
        const carW = Math.min(w * 0.62, 260);
        const carH = carW * 0.42;
        const carX = w * 0.18 + driveF * driveF * (w * 0.98);
        const carY = h * 0.69;

        // Тень
        x.fillStyle = 'rgba(0,0,0,.62)';
        x.beginPath(); x.ellipse(carX + carW * 0.5, carY + 6, carW * 0.46, 12, 0, 0, Math.PI * 2); x.fill();

        // Свет фар при запуске мотора
        if (f > 0.34) {
          const beamA = Math.min(1, (f - 0.34) * 4);
          const bg2 = x.createLinearGradient(carX + carW * 0.92, carY - carH * 0.3, carX + carW * 1.9, carY - carH * 0.3);
          bg2.addColorStop(0, `rgba(255,235,175,${0.36 * beamA})`); bg2.addColorStop(1, 'rgba(255,235,175,0)');
          x.fillStyle = bg2;
          x.beginPath();
          x.moveTo(carX + carW * 0.92, carY - carH * 0.38);
          x.lineTo(carX + carW * 1.95, carY - carH * 0.78);
          x.lineTo(carX + carW * 1.95, carY + 12);
          x.lineTo(carX + carW * 0.92, carY - carH * 0.15);
          x.closePath(); x.fill();
        }

        if (carImg.complete && carImg.naturalWidth > 0) {
          x.drawImage(carImg, carX, carY - carH, carW, carH);
        } else {
          x.fillStyle = '#b83242';
          x.fillRect(carX + 12, carY - carH * 0.62, carW - 24, carH * 0.45);
          x.fillStyle = '#181e2c';
          x.beginPath(); x.arc(carX + carW * 0.24, carY - 8, 16, 0, Math.PI * 2);
          x.arc(carX + carW * 0.76, carY - 8, 16, 0, Math.PI * 2); x.fill();
        }

        // Силуэт игрока подходит к машине до посадки (f < 0.36)
        if (f < 0.36) {
          const wf = f / 0.36;
          const px = w * 0.08 + wf * (carX + carW * 0.42 - w * 0.08);
          const py = carY + 6;
          x.fillStyle = '#cfd7e6'; x.fillRect(px - 7, py - 48, 14, 28);
          x.fillStyle = '#1b2230'; x.fillRect(px - 6, py - 20, 12, 20);
          x.fillStyle = '#e2c5a6'; x.beginPath(); x.arc(px, py - 55, 7, 0, Math.PI * 2); x.fill();
        }

        // Лёгкий дымок и искры при выезде
        if (driveF > 0.05) {
          for (let k = 0; k < 7; k++) {
            const sx = carX - k * 14 - Math.random() * 12;
            const sy = carY - 4 - Math.random() * 14;
            x.fillStyle = `rgba(215,222,235,${Math.max(0, 0.32 - k * 0.04)})`;
            x.beginPath(); x.arc(sx, sy, 8 + k * 2.5, 0, Math.PI * 2); x.fill();
          }
        }
      }

      // Мягкое затемнение при переходе на карту
      if (p > 0.88) {
        x.fillStyle = `rgba(7,9,15,${(p - 0.88) / 0.12})`;
        x.fillRect(0, 0, w, h);
      }

      if (p >= 1) { finish(); return; }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  // =========================================================================
  // 5. КОНТРОЛЬ ДОСТУПА К ГАРАЖУ (ТОЛЬКО У ДОМА) И МАСТЕРСКОЙ (ГОРОД ИЛИ ДОМ)
  // =========================================================================
  function openGarageFromHome() {
    const ND = getND(); if (!ND) return;
    const { hm, def } = getHomeState();
    if (!hm.atHome) {
      showTravelModal('garage', def);
      return;
    }
    switchPhoneTab('map', true);
    ND.enterGarage?.();
  }

  function openWorkshopFlow() {
    const ND = getND(); if (!ND) return;
    const { hm, def, hasHomeWs } = getHomeState();
    if (hasHomeWs && hm.atHome) {
      switchPhoneTab('map', true);
      ND.enterGarage?.();
      setTimeout(() => {
        if (ND.RT) ND.RT.sheet = 'workshop';
        document.querySelector('[data-a="openws"], [data-tab="workshop"], [data-sh="workshop"]')?.click();
        ND.ui?.();
      }, 70);
      return;
    }
    if (hm.atWorkshop) {
      switchPhoneTab('map', true);
      ND.enterGarage?.();
      setTimeout(() => {
        if (ND.RT) ND.RT.sheet = 'workshop';
        document.querySelector('[data-a="openws"], [data-tab="workshop"], [data-sh="workshop"]')?.click();
        ND.ui?.();
      }, 70);
      return;
    }
    showTravelModal('workshop', def);
  }

  function travelToDestination(dest) {
    const ND = getND(), E = ensureExpState(); if (!ND || !E) return;
    const { def } = getHomeState();
    closeModal('phAuxModal');
    if (dest === 'home') {
      E.home.atHome = true;
      E.home.atWorkshop = false;
      E.home.mapDk = def.dk || 0;
      ND.save();
      window.NDAudio?.beep?.(660, 0.1, 'triangle', 0.06);
      ND.say(`ТЫ ПРИЕХАЛ ДОМОЙ (${def.short})`, 1.8);
      if (PHONE.activeTab === 'home') renderPhoneApp();
      updateMapDock();
    } else if (dest === 'workshop') {
      E.home.atHome = false;
      E.home.atWorkshop = true;
      E.home.mapDk = getExp().CITY_WORKSHOP_DK ?? 1;
      ND.save();
      window.NDAudio?.beep?.(720, 0.1, 'triangle', 0.06);
      ND.say('ТЫ ПРИЕХАЛ В ГОРОДСКУЮ МАСТЕРСКУЮ (ПРОМЗОНА)', 1.8);
      switchPhoneTab('map', true);
      ND.enterGarage?.();
      setTimeout(() => {
        if (ND.RT) ND.RT.sheet = 'workshop';
        document.querySelector('[data-a="openws"], [data-tab="workshop"], [data-sh="workshop"]')?.click();
        ND.ui?.();
      }, 70);
    }
  }

  function showTravelModal(need, homeDef) {
    const isGar = need === 'garage';
    const wsDk = getExp().CITY_WORKSHOP_DK ?? 1;
    openAuxModal(
      isGar ? 'Гараж находится у твоего дома' : 'Мастерская находится в городе',
      `<div class="ph-mut">${
        isGar
          ? `Чтобы сменить машину или открыть гараж, нужно доехать до дома <b>«${homeDef.name}»</b> (район: ${getDist(homeDef.dk).n}).`
          : `Домашняя мастерская ещё не куплена. Доедь до городской мастерской в районе <b>«${getDist(wsDk).n}»</b> или купи мастерскую прямо для своего дома.`
      }</div>
      <div class="ph-grid2">
        <button class="ph-btn go" data-aux="${isGar ? 'go_home_gar' : 'go_city_ws'}">${isGar ? '🚗 Доехать до дома' : '🔧 В мастерскую'}</button>
        <button class="ph-btn amb" data-aux="${isGar ? 'go_city_drive' : 'open_realty'}">${isGar ? '🗺 В 2.5D-город' : '🏠 Купить домой'}</button>
      </div>`
    );
  }

  // =========================================================================
  // 6. DOM ОБОЛОЧКИ ТЕЛЕФОНА, СВАЙПЫ И БЫСТРЫЙ СТАРТ ГОНКИ
  // =========================================================================
  function ensurePhoneDom() {
    document.body.classList.add('phone-ui');

    if (!document.getElementById('ndPhoneNav')) {
      const nav = document.createElement('nav');
      nav.id = 'ndPhoneNav';
      nav.className = 'ph-nav';
      nav.innerHTML = `
        <button class="ph-tab" data-ptab="home"><span class="ic">🏠</span><span>Дом</span></button>
        <button class="ph-tab on" data-ptab="map"><span class="ic">🗺</span><span>Карта</span></button>
        <button class="ph-tab" data-ptab="contacts"><span class="ic">👥</span><span>Контакты</span></button>
        <button class="ph-tab" data-ptab="browser"><span class="ic">🌐</span><span>Браузер</span></button>
        <button class="ph-tab" data-ptab="orders"><span class="ic">📋</span><span>Заказы</span></button>`;
      nav.addEventListener('click', e => {
        const b = e.target.closest('[data-ptab]');
        if (!b) return;
        window.NDAudio?.init?.();
        switchPhoneTab(b.dataset.ptab);
      });
      document.body.appendChild(nav);
    }

    if (!document.getElementById('ndMapDock')) {
      const dock = document.createElement('div');
      dock.id = 'ndMapDock';
      dock.className = 'ph-map-dock';
      dock.innerHTML = `
        <div class="ph-map-row">
          <button class="ph-loc-pill" id="phLocPill" data-md="loc"></button>
          <button class="ph-mini-btn amb" data-md="city">2.5D ГОРОД</button>
          <button class="ph-mini-btn" data-md="drift">ДРИФТ</button>
          <button class="ph-mini-btn" data-md="shop">САЛОН</button>
        </div>`;
      dock.addEventListener('click', e => {
        const b = e.target.closest('[data-md]');
        if (!b) return;
        window.NDAudio?.init?.();
        const act = b.dataset.md;
        const ND = getND();
        if (act === 'loc') switchPhoneTab('home');
        else if (act === 'city') {
          const E = ensureExpState();
          if (E?.home) { E.home.atHome = false; E.home.atWorkshop = false; ND?.save?.(); }
          window.NDR?.enterCity?.(E?.home?.mapDk ?? 0);
        } else if (act === 'drift') {
          window.NDDrift?.enter?.();
        } else if (act === 'shop') {
          if (ND) { ND.RT.sheet = 'shop'; document.body.classList.add('sheet-open'); ND.ui?.(); }
        }
      });
      document.body.appendChild(dock);
    }

    if (!document.getElementById('ndQuickRaceBtn')) {
      const q = document.createElement('button');
      q.id = 'ndQuickRaceBtn';
      q.className = 'ph-quick-fab';
      q.innerHTML = '<span>⚡</span> ГОНКА';
      q.onclick = () => { window.NDAudio?.init?.(); openQuickRaceModal(); };
      document.body.appendChild(q);
    }

    if (!document.getElementById('ndPhoneShell')) {
      const sh = document.createElement('section');
      sh.id = 'ndPhoneShell';
      sh.className = 'ph-shell hidden';
      sh.innerHTML = `<div class="ph-app-head" id="phHead"></div><div class="ph-seg" id="phSeg"></div><div class="ph-scroll" id="phBody"></div>`;
      sh.addEventListener('click', e => {
        const seg = e.target.closest('[data-pseg]');
        if (seg) {
          const val = seg.dataset.pseg;
          if (PHONE.activeTab === 'home') PHONE.homeSub = val;
          else if (PHONE.activeTab === 'browser') PHONE.browserSub = val;
          else if (PHONE.activeTab === 'orders') PHONE.ordersSub = val;
          renderPhoneApp();
          return;
        }
        const act = e.target.closest('[data-ha]');
        if (act && !act.disabled) {
          window.NDAudio?.init?.();
          handleAction(act.dataset.ha, act);
        }
      });

      // Горизонтальные свайпы между приложениями телефона (не мешают вертикальному скроллу!)
      let sx = 0, sy = 0, tracking = false;
      sh.addEventListener('touchstart', e => {
        if (e.touches.length !== 1) return;
        sx = e.touches[0].clientX; sy = e.touches[0].clientY; tracking = true;
      }, { passive: true });
      sh.addEventListener('touchend', e => {
        if (!tracking || !e.changedTouches.length) return;
        tracking = false;
        const dx = e.changedTouches[0].clientX - sx;
        const dy = e.changedTouches[0].clientY - sy;
        if (Math.abs(dx) > 64 && Math.abs(dx) > Math.abs(dy) * 1.6) {
          const idx = SWIPE_APPS.indexOf(PHONE.activeTab);
          if (idx >= 0) {
            const nxt = dx < 0 ? SWIPE_APPS[(idx + 1) % SWIPE_APPS.length] : SWIPE_APPS[(idx - 1 + SWIPE_APPS.length) % SWIPE_APPS.length];
            switchPhoneTab(nxt);
          }
        }
      }, { passive: true });

      document.body.appendChild(sh);
    }

    if (!document.getElementById('ugOverlay')) {
      const ug = document.createElement('div');
      ug.id = 'ugOverlay';
      ug.className = 'ug-overlay hidden';
      ug.innerHTML = `
        <div class="ug-top">
          <div>
            <h2>ПОДПОЛЬНАЯ МАСТЕРСКАЯ</h2>
            <div class="ph-mut ph-mono" style="font-size:9px">Подземный бокс · Автосвалка · Форсаж</div>
          </div>
          <button class="ph-btn crim" id="ugClose" style="min-height:44px;padding:0 12px">ВЫЙТИ ✕</button>
        </div>
        <div class="ug-stage-wrap"><canvas id="ugStage"></canvas></div>
        <div class="ug-tabs" id="ugTabs">
          <button class="ph-btn" data-ugtab="mechanic">МЕХАНИК</button>
          <button class="ph-btn" data-ugtab="scrap">СВАЛКА</button>
          <button class="ph-btn" data-ugtab="market">РЫНОК</button>
        </div>
        <div class="ug-body" id="ugBody"></div>`;
      document.body.appendChild(ug);
      ug.querySelector('#ugClose').onclick = closeUnderground;
      ug.querySelector('#ugTabs').onclick = e => {
        const b = e.target.closest('[data-ugtab]');
        if (!b) return;
        UG.tab = b.dataset.ugtab;
        renderUnderground();
      };
      ug.querySelector('#ugBody').onclick = e => {
        const b = e.target.closest('[data-ha]');
        if (!b || b.disabled) return;
        window.NDAudio?.init?.();
        handleAction(b.dataset.ha, b);
      };
    }
  }

  function closeModal(id) {
    document.getElementById(id)?.classList.add('hidden');
  }

  function openAuxModal(title, innerHtml, centered = false) {
    let ov = document.getElementById('phAuxModal');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'phAuxModal';
      ov.className = 'ph-modal-bg hidden';
      document.body.appendChild(ov);
    }
    ov.className = 'ph-modal-bg' + (centered ? ' center' : '');
    ov.innerHTML = `
      <div class="ph-modal">
        <div class="ph-modal-h">
          <b>${title}</b>
          <button class="ph-btn" style="min-height:44px;min-width:44px;padding:0" id="phAuxClose">✕</button>
        </div>
        <div class="ph-modal-b" id="phAuxBody">${innerHtml}</div>
      </div>`;
    ov.querySelector('#phAuxClose').onclick = () => closeModal('phAuxModal');
    ov.onclick = e => { if (e.target === ov) closeModal('phAuxModal'); };
    ov.querySelector('#phAuxBody').onclick = e => {
      const b = e.target.closest('[data-aux], [data-ha]');
      if (!b || b.disabled) return;
      window.NDAudio?.init?.();
      if (b.dataset.aux) handleAuxAction(b.dataset.aux, b);
      else if (b.dataset.ha) handleAction(b.dataset.ha, b);
    };
  }

  function openQuickRaceModal() {
    const ND = getND(); if (!ND) return;
    const { hm } = getHomeState();
    const dk = hm.mapDk ?? 0;
    const d = getDist(dk);
    const basePrize = Math.round((ND.streetBasePrize?.(dk) || 12000));
    openAuxModal('⚡ Быстрый старт гонки', `
      <div class="ph-mut">Текущий район: <b style="color:#f5d896">${d.n}</b> · Запуск в одно нажатие.</div>
      <div class="ph-card state-ok">
        <div class="ph-row"><b>Уличный драг · 402м</b><span class="ph-badge ok">ДОСТУПНО</span></div>
        <div class="ph-mut">Заезд против уличного гонщика · Приз ~${ND.fmt$(basePrize, true)}</div>
        <button class="ph-btn go" data-aux="qr_street">🏁 ПОЕХАЛИ (УЛИЧНЫЙ)</button>
      </div>
      <div class="ph-card state-active">
        <div class="ph-row"><b>Про-заезд · 402м</b><span class="ph-badge prog">ПРОФИ</span></div>
        <div class="ph-mut">Сильный соперник с точными шифтами · Приз ~${ND.fmt$(Math.round(basePrize * 1.85), true)}</div>
        <button class="ph-btn amb" data-aux="qr_pro">🔥 ПОЕХАЛИ (ПРОФИ)</button>
      </div>
      <div class="ph-card">
        <div class="ph-row"><b>Элита · Длинная прямая</b><span class="ph-badge crim">ЭЛИТА</span></div>
        <div class="ph-mut">Жёсткий соперник на максималку · Приз ~${ND.fmt$(Math.round(basePrize * 3.1), true)}</div>
        <button class="ph-btn crim" data-aux="qr_elite">👑 ПОЕХАЛИ (ЭЛИТА)</button>
      </div>
      <div class="ph-grid2">
        <button class="ph-btn blu" data-aux="qr_mm">🌐 Онлайн 1v1</button>
        <button class="ph-btn" data-aux="qr_drift">💨 Быстрый дрифт</button>
      </div>
    `);
  }

  function handleAuxAction(code, btn) {
    const ND = getND(); if (!ND) return;
    const { hm } = getHomeState();
    const dk = hm.mapDk ?? 0;
    const basePrize = Math.round(ND.streetBasePrize?.(dk) || 12000);

    if (code === 'go_home_gar') { travelToDestination('home'); openGarageFromHome(); return; }
    if (code === 'go_city_ws') { travelToDestination('workshop'); return; }
    if (code === 'go_city_drive') { closeModal('phAuxModal'); switchPhoneTab('map', true); window.NDR?.enterCity?.(dk); return; }
    if (code === 'st_retry_warm') { closeModal('phAuxModal'); launchWarmupRace(Number(btn.dataset.ch) || 0); return; }
    if (code === 'st_open_hub') { closeModal('phAuxModal'); openStoryHub(); return; }
    if (code === 'st_go_home') { closeModal('phAuxModal'); switchPhoneTab('home'); return; }
    if (code === 'open_realty') { closeModal('phAuxModal'); PHONE.homeSub = 'realty'; switchPhoneTab('home'); return; }

    if (code === 'qr_street' || code === 'qr_pro' || code === 'qr_elite') {
      const tier = code === 'qr_elite' ? 'elite' : (code === 'qr_pro' ? 'pro' : 'street');
      const mul = tier === 'elite' ? 1.07 : (tier === 'pro' ? 1.02 : 0.96);
      const prize = Math.round(basePrize * (tier === 'elite' ? 3.1 : (tier === 'pro' ? 1.85 : 1)));
      const pool = getExp().DRAG_RIVALS?.[tier] || [];
      const rv = pool.length ? pool[Math.floor(Math.random() * pool.length)] : { name: 'Уличный гонщик' };
      closeModal('phAuxModal');
      switchPhoneTab('map', true);
      launchTrackedRace({ tag: 'quick_' + tier, tier, rivalObj: rv, dk, name: rv.name, hpMul: mul, prize, dist: tier === 'elite' ? 804 : 402 });
      return;
    }
    if (code === 'qr_mm') {
      closeModal('phAuxModal');
      window.NDWsSend?.({ t: 'mm_join', dist: 402, wet: 0 });
      ND.say('ПОИСК СОПЕРНИКА 1v1 ОНЛАЙН...', 2.2);
      return;
    }
    if (code === 'qr_drift') {
      closeModal('phAuxModal');
      switchPhoneTab('map', true);
      window.NDDrift?.enter?.();
      return;
    }
    if (code === 'dm_send') {
      const inp = document.getElementById('phDmInput');
      const txt = (inp?.value || '').trim().slice(0, 120);
      if (!txt || !PHONE.chatTarget) return;
      const key = String(PHONE.chatTarget.nick || '').toLowerCase();
      if (!DM_LOG[key]) DM_LOG[key] = [];
      DM_LOG[key].push({ me: 1, txt, ts: Date.now() });
      if (DM_LOG[key].length > 30) DM_LOG[key].shift();
      try { localStorage.setItem(DM_CACHE_KEY, JSON.stringify(DM_LOG)); } catch {}
      inp.value = '';
      openContactChatModal(PHONE.chatTarget);
      return;
    }
    if (code === 'dm_quick') {
      const txt = btn.dataset.txt || 'Го в драг 1v1?';
      if (!PHONE.chatTarget) return;
      const key = String(PHONE.chatTarget.nick || '').toLowerCase();
      if (!DM_LOG[key]) DM_LOG[key] = [];
      DM_LOG[key].push({ me: 1, txt, ts: Date.now() });
      try { localStorage.setItem(DM_CACHE_KEY, JSON.stringify(DM_LOG)); } catch {}
      openContactChatModal(PHONE.chatTarget);
      return;
    }
    if (code === 'chal_contact') {
      const tid = btn.dataset.tid;
      if (!tid) return;
      const q = ND.st(ND.S.cur);
      window.NDWsSend?.({
        t: 'chal', to: tid, dk, dist: 402, wet: 0, wagerType: 'cash', wagerAmt: 5000,
        profile: { nick: ND.S.nick, car: ND.S.cur, hp: ND.stats(ND.S.cur).hp, col: q.c || 0, ext: q.ext || {} }
      });
      closeModal('phAuxModal');
      ND.say('ВЫЗОВ 1v1 ОТПРАВЛЕН!', 1.8);
      return;
    }
  }

  function switchPhoneTab(tab, silent = false) {
    if (!PHONE_APPS.includes(tab)) tab = 'map';
    PHONE.activeTab = tab;
    const ND = getND();
    // Закрываем родные шторки игры, чтобы они не перекрывали телефон
    if (document.body.classList.contains('sheet-open') && ND) {
      ND.RT.sheet = '';
      document.body.classList.remove('sheet-open');
    }
    document.querySelectorAll('#ndPhoneNav .ph-tab').forEach(b => b.classList.toggle('on', b.dataset.ptab === tab));
    const shell = document.getElementById('ndPhoneShell');
    if (tab === 'map') {
      shell?.classList.add('hidden');
      if (ND?.RT?.mode === 'map' && !ND.RT.garOpen && !UG.open) window.NDMap?.setActive?.(true);
    } else {
      shell?.classList.remove('hidden');
      window.NDMap?.setActive?.(false);
      if (tab === 'browser' || tab === 'orders' || tab === 'contacts') requestGlobalSync();
      renderPhoneApp();
    }
    updatePhoneVisibility();
    if (!silent) window.NDAudio?.beep?.(480, 0.03, 'triangle', 0.03);
  }

  function updateMapDock() {
    const pill = document.getElementById('phLocPill');
    if (!pill) return;
    const { hm, def, hasHomeWs } = getHomeState();
    const locTxt = hm.atHome
      ? `🏠 Дома · ${def.short}`
      : (hm.atWorkshop ? '🔧 Городская мастерская' : `📍 Район: ${getDist(hm.mapDk).n}`);
    pill.innerHTML = `<span>${locTxt}</span><b>${hasHomeWs ? 'ТЮНИНГ ДОМА' : 'ДОМ ▸'}</b>`;
  }

  function updatePhoneVisibility() {
    const cl = document.body.classList;
    const driving = cl.contains('inrace') || cl.contains('city') || cl.contains('drift') || cl.contains('gar-open') || UG.open || PHONE.exitAnimRunning;
    const sheetOpen = cl.contains('sheet-open') || cl.contains('poi-open');
    const nav = document.getElementById('ndPhoneNav');
    const dock = document.getElementById('ndMapDock');
    const qFab = document.getElementById('ndQuickRaceBtn');
    const shell = document.getElementById('ndPhoneShell');

    if (nav) nav.classList.toggle('hidden', driving || sheetOpen);
    if (qFab) qFab.classList.toggle('hidden', driving || sheetOpen);
    if (dock) dock.classList.toggle('hidden', driving || sheetOpen || PHONE.activeTab !== 'map');
    if (shell) shell.classList.toggle('hidden', driving || sheetOpen || PHONE.activeTab === 'map');
    if (!driving && !sheetOpen && PHONE.activeTab === 'map') updateMapDock();
  }

  // =========================================================================
  // 7. РЕНДЕР 4 ЭКРАНОВ ПРИЛОЖЕНИЙ ТЕЛЕФОНА: ДОМ · КОНТАКТЫ · БРАУЗЕР · ЗАКАЗЫ
  // =========================================================================
  function renderPhoneApp() {
    const ND = getND(), E = ensureExpState(), exp = getExp();
    const head = document.getElementById('phHead');
    const seg = document.getElementById('phSeg');
    const body = document.getElementById('phBody');
    if (!ND || !E || !head || !seg || !body) return;
    const S = ND.S, fmt = ND.fmt$, cars = getCars(), q = ND.st(S.cur);

    // -------------------- ПРИЛОЖЕНИЕ 1: ДОМ --------------------
    if (PHONE.activeTab === 'home') {
      const { hm, def, hasHomeWs, slots, ownedCars } = getHomeState();
      head.innerHTML = `<div><h2>🏠 ${def.name}</h2><div class="sub">${hm.atHome ? 'Ты сейчас дома' : 'Ты в городе (' + getDist(hm.mapDk).n + ')'} · Гараж ${ownedCars}/${slots}</div></div>
        <div class="ph-row" style="gap:6px">
          <button class="ph-btn" style="min-height:44px;padding:0 9px;font-size:9.5px" data-ha="replay_prologue">🎬 Пролог</button>
          <span class="ph-badge ${hm.atHome ? 'ok' : 'prog'}">${hm.atHome ? 'ДОМА' : 'В ПУТИ'}</span>
        </div>`;
      seg.style.display = 'flex';
      seg.innerHTML = `
        <button class="${PHONE.homeSub === 'overview' ? 'on' : ''}" data-pseg="overview">Комната и Гараж</button>
        <button class="${PHONE.homeSub === 'realty' ? 'on' : ''}" data-pseg="realty">Дома и Мастерская</button>`;

      if (PHONE.homeSub === 'overview') {
        const curCar = cars[S.cur] || { n: 'Авто' };
        const curHp = ND.stats(S.cur).hp;
        const canExpand = slots < def.maxSlots;
        body.innerHTML = `
          <div class="ph-home-stage">
            <canvas id="phHomeCv"></canvas>
            <div class="ph-home-tag">${def.short} · ${curCar.n} (${curHp} л.с.)</div>
          </div>

          <div class="ph-card state-active">
            <div class="ph-row">
              <div><b>Выезд в город / на карту</b><div class="ph-mut">Анимация выхода из дома, посадка в машину и выезд со двора</div></div>
            </div>
            <button class="ph-btn amb" data-ha="exit_home_anim">🚪 Выйти из дома на карту</button>
          </div>

          ${(() => {
            const chs = exp.STORY_CHAPTERS || [];
            const stg = E.story || { chapter: 0, bossDone: {} };
            const curCh = chs[Math.min(chs.length - 1, stg.chapter || 0)] || chs[0];
            const allDone = chs.length && chs.every(c => stg.bossDone?.[c.bossId]);
            if (!curCh) return '';
            return `<div class="ph-card ${allDone ? 'state-ok' : 'state-active'}">
              <div class="ph-row">
                <b>${allDone ? '👑 Сюжет пройден · Корона твоя' : '📖 ' + curCh.title}</b>
                <span class="ph-badge ${allDone ? 'ok' : 'prog'}">${allDone ? 'ФИНАЛ ✓' : 'СЮЖЕТ'}</span>
              </div>
              <div class="ph-mut">${allDone ? 'Все 5 боссов побеждены. Можно перепройти любую главу или снова вызвать боссов.' : curCh.summary}</div>
              <button class="ph-btn ${allDone ? 'go' : 'crim'}" data-ha="open_story_bosses">${allDone ? '👑 Открыть главы и боссов' : '🎬 Продолжить сюжет (Санька ждёт)'}</button>
            </div>`;
          })()}

          <div class="ph-card ${hm.atHome ? 'state-ok' : 'state-lock'}">
            <div class="ph-row">
              <b>Гараж дома (${ownedCars} / ${slots} мест)</b>
              <span class="ph-badge ${hm.atHome ? 'ok' : 'lock'}">${hm.atHome ? 'ДОСТУПНО' : 'ДАЛЕКО ОТ ДОМА'}</span>
            </div>
            <div class="ph-mut">Твои машины стоят здесь. ${hm.atHome ? 'Можно открыть гараж и сменить авто.' : 'Доедь до своего дома, чтобы открыть гараж.'}</div>
            <div class="ph-grid2">
              <button class="ph-btn ${hm.atHome ? 'go' : 'amb'}" data-ha="open_home_gar">${hm.atHome ? '🚗 Открыть гараж' : '📍 Доехать до дома'}</button>
              <button class="ph-btn" data-ha="expand_home_slots" ${!canExpand || S.cash < def.slotUpgradeCost ? 'disabled' : ''}>${canExpand ? '+1 место · ' + fmt(def.slotUpgradeCost, true) : 'Макс. мест'}</button>
            </div>
          </div>

          <div class="ph-card ${hasHomeWs ? 'state-ok' : ''}">
            <div class="ph-row">
              <b>Мастерская (Тюнинг)</b>
              <span class="ph-badge ${hasHomeWs ? 'ok' : 'prog'}">${hasHomeWs ? 'ДОМА ✓' : 'В ГОРОДЕ'}</span>
            </div>
            <div class="ph-mut">${hasHomeWs
              ? 'Собственная мастерская при доме открыта — ставь запчасти, свапы и покраску прямо здесь.'
              : 'Мастерская находится в Промзоне. Доедь туда или купи мастерскую к своему дому.'}</div>
            <div class="ph-grid2">
              <button class="ph-btn ${hasHomeWs ? 'go' : 'blu'}" data-ha="open_ws_flow">${hasHomeWs ? '🔧 Тюнинг дома' : '🗺 В мастерскую'}</button>
              ${hasHomeWs
                ? `<button class="ph-btn crim" data-ha="open_ug">🕳 Подполье</button>`
                : `<button class="ph-btn amb" data-ha="buy_home_ws" ${S.cash < def.workshopCost ? 'disabled' : ''}>Купить · ${fmt(def.workshopCost, true)}</button>`}
            </div>
          </div>

          ${hasHomeWs ? '' : `<div class="ph-card">
            <div class="ph-row"><b>Подпольная мастерская и Свалка</b><span class="ph-badge crim">НЕЛЕГАЛ</span></div>
            <div class="ph-mut">Сборка корчей со свалки, подпольная прошивка и безлимитный форсаж +500 л.с.</div>
            <button class="ph-btn crim" data-ha="open_ug">🕳 Войти в Подполье</button>
          </div>`}`;
        requestAnimationFrame(drawHomePreviewCanvas);
      } else {
        // Единая система покупки/улучшения домов, гаража и домашней мастерской
        body.innerHTML = `<h3 class="ph-sec-title">Недвижимость, гараж и мастерская</h3>` +
          getHomes().map(h => {
            const owned = !!hm.owned[h.id];
            const isCur = hm.currentId === h.id;
            const hasWs = !!(h.hasBuiltInWorkshop || hm.workshops?.[h.id]);
            const curSlots = Math.min(h.maxSlots, h.baseSlots + (Number(hm.extraSlots?.[h.id]) || 0));
            const stateCls = isCur ? 'state-active' : (owned ? 'state-ok' : (S.cash >= h.cost ? '' : 'state-lock'));
            const badge = isCur ? '<span class="ph-badge prog">ТЕКУЩИЙ</span>'
              : (owned ? '<span class="ph-badge ok">КУПЛЕНО</span>'
                : (S.cash >= h.cost ? '<span class="ph-badge ok">ДОСТУПНО</span>' : '<span class="ph-badge lock">ЗАБЛОКИРОВАНО</span>'));
            return `<div class="ph-card ${stateCls}">
              <div class="ph-row"><b>${h.name}</b>${badge}</div>
              <div class="ph-mut">${h.desc}</div>
              <div class="ph-row ph-mono" style="font-size:10px;color:#cfd6e4">
                <span>📍 ${getDist(h.dk).n}</span>
                <span>🚗 ${curSlots} / ${h.maxSlots} мест</span>
                <span>🔧 ${hasWs ? 'Мастерская ✓' : 'Без мастерской'}</span>
              </div>
              <div class="ph-grid2">
                ${isCur
                  ? `<button class="ph-btn" disabled>Твой текущий дом</button>`
                  : (owned
                    ? `<button class="ph-btn go" data-ha="home_select" data-v="${h.id}">Переехать сюда</button>`
                    : `<button class="ph-btn amb" data-ha="home_buy" data-v="${h.id}" ${S.cash < h.cost ? 'disabled' : ''}>Купить · ${fmt(h.cost, true)}</button>`)}
                ${owned && !hasWs
                  ? `<button class="ph-btn blu" data-ha="buy_ws_for" data-v="${h.id}" ${S.cash < h.workshopCost ? 'disabled' : ''}>+Мастерская · ${fmt(h.workshopCost, true)}</button>`
                  : `<button class="ph-btn" disabled>${hasWs ? 'Мастерская есть ✓' : 'Сначала купи дом'}</button>`}
              </div>
            </div>`;
          }).join('');
      }
      return;
    }

    // -------------------- ПРИЛОЖЕНИЕ 2: КОНТАКТЫ --------------------
    if (PHONE.activeTab === 'contacts') {
      const ost = window.NDOnline?.state || {};
      const friends = ost.friends || [];
      const incoming = ost.incoming || [];
      const players = (ost.players || []).filter(p => p.id !== ost.myId && String(p.nick || '').toLowerCase() !== String(S.nick || '').toLowerCase());

      head.innerHTML = `<div><h2>👥 Контакты</h2><div class="sub">Друзья: ${friends.length} · В сети всего: ${ost.totalOnline || 1}</div></div>
        <span class="ph-badge ${ost.connected ? 'ok' : 'lock'}">${ost.connected ? 'ОНЛАЙН' : 'ОФЛАЙН'}</span>`;
      seg.style.display = 'none';

      let h = `<div class="ph-card">
        <div class="ph-row" style="gap:6px">
          <input class="ph-input" id="phAddFrIn" placeholder="Ник игрока для добавления...">
          <button class="ph-btn go" style="flex-shrink:0" data-ha="fr_add">Добавить</button>
        </div>
      </div>`;

      if (incoming.length) {
        h += `<h3 class="ph-sec-title">Входящие заявки (${incoming.length})</h3>` + incoming.map(rq => `
          <div class="ph-card state-active">
            <div class="ph-row"><b>${rq.nick || 'Игрок'}</b><span class="ph-badge prog">LV ${rq.lvl || 1}</span></div>
            <div class="ph-grid2">
              <button class="ph-btn go" data-ha="fr_acc" data-v="${rq.ukey}">Принять ✓</button>
              <button class="ph-btn crim" data-ha="fr_dec" data-v="${rq.ukey}">Отклонить</button>
            </div>
          </div>`).join('');
      }

      h += `<h3 class="ph-sec-title">Мои друзья (${friends.length})</h3>`;
      if (!friends.length) {
        h += `<div class="ph-card"><div class="ph-mut">Список друзей пока пуст. Добавь кента по нику выше или выбери игрока онлайн ниже.</div></div>`;
      } else {
        h += friends.map((f, idx) => `
          <div class="ph-card ${f.online ? 'state-ok' : ''}">
            <div class="ph-row">
              <div><b>${f.nick || 'Друг'}</b><div class="ph-mut ph-mono">LV ${f.lvl || 1} · ELO ${f.elo || 1000}</div></div>
              <span class="ph-badge ${f.online ? 'ok' : 'lock'}">${f.online ? '● ОНЛАЙН' : 'ОФЛАЙН'}</span>
            </div>
            <div class="ph-grid3">
              <button class="ph-btn crim" data-ha="fr_race" data-v="${f.id || ''}" ${f.online && f.id ? '' : 'disabled'}>🏁 Гонка</button>
              <button class="ph-btn blu" data-ha="fr_chat" data-idx="${idx}" data-src="friends">💬 Чат</button>
              <button class="ph-btn" data-ha="fr_prof" data-idx="${idx}" data-src="friends">👤 Профиль</button>
            </div>
          </div>`).join('');
      }

      h += `<h3 class="ph-sec-title">Игроки онлайн в городе (${players.length})</h3>`;
      if (!players.length) {
        h += `<div class="ph-card"><div class="ph-mut">Сейчас поблизости никого нет — зайди чуть позже или создай комнату в Браузере.</div></div>`;
      } else {
        h += players.slice(0, 15).map((p, idx) => `
          <div class="ph-card">
            <div class="ph-row">
              <div><b>${p.clan ? '[' + p.clan + '] ' : ''}${p.nick}</b><div class="ph-mut ph-mono">${(cars[p.car]?.n || 'Авто').slice(0, 16)} · ${p.hp || 150} л.с.</div></div>
              <span class="ph-badge ok">● СЕЙЧАС</span>
            </div>
            <div class="ph-grid3">
              <button class="ph-btn crim" data-ha="fr_race" data-v="${p.id}">🏁 Вызов</button>
              <button class="ph-btn blu" data-ha="fr_chat" data-idx="${idx}" data-src="players">💬 Чат</button>
              <button class="ph-btn" data-ha="fr_prof" data-idx="${idx}" data-src="players">👤 Профиль</button>
            </div>
          </div>`).join('');
      }
      body.innerHTML = h;
      return;
    }

    // -------------------- ПРИЛОЖЕНИЕ 3: БРАУЗЕР (КОМНАТЫ И КЛАНЫ) --------------------
    if (PHONE.activeTab === 'browser') {
      head.innerHTML = `<div><h2>🌐 Браузер</h2><div class="sub">Комнаты · Кланы · Онлайн-лобби</div></div>
        <button class="ph-btn" style="min-height:44px;padding:0 10px" data-ha="refclans">↻ Обновить</button>`;
      seg.style.display = 'flex';
      seg.innerHTML = `
        <button class="${PHONE.browserSub === 'rooms' ? 'on' : ''}" data-pseg="rooms">Комнаты (${PHONE.rooms.length})</button>
        <button class="${PHONE.browserSub === 'clans' ? 'on' : ''}" data-pseg="clans">Топ кланов (${GLOBAL.clans.length})</button>`;

      if (PHONE.browserSub === 'rooms') {
        const rd = PHONE.roomDraft;
        const modeOpts = [
          { k: 'city', m: 'free', lbl: 'Город · Свободная' },
          { k: 'city', m: 'tag', lbl: 'Город · Догонялки' },
          { k: 'city', m: 'knockout', lbl: 'Город · Вышибалы' },
          { k: 'city', m: 'cops', lbl: 'Город · Побег от копов' },
          { k: 'drift', m: 'tandem', lbl: 'Дрифт · Тандем' }
        ];
        body.innerHTML = `
          <div class="ph-card state-active">
            <b>Создать комнату</b>
            <div class="ph-mut">Выбери режим, ставку и число игроков:</div>
            <div class="ph-grid2">
              ${modeOpts.map(o => `<button class="ph-btn ${rd.kind === o.k && rd.mode === o.m ? 'amb' : ''}" data-ha="rm_mode" data-k="${o.k}" data-m="${o.m}">${o.lbl}</button>`).join('')}
            </div>
            <div class="ph-row">
              <div style="flex:1"><div class="ph-mut" style="font-size:9.5px">Ставка ($)</div><input class="ph-input" id="phRmBet" type="number" min="0" step="5000" value="${rd.bet}"></div>
              <div style="width:128px"><div class="ph-mut" style="font-size:9.5px">Игроков</div>
                <div class="ph-grid3">${[2, 3, 4].map(n => `<button class="ph-btn ${rd.maxPlayers === n ? 'go' : ''}" style="padding:0" data-ha="rm_max" data-v="${n}">${n}</button>`).join('')}</div>
              </div>
            </div>
            <button class="ph-btn go" data-ha="rm_create">➕ Создать и войти</button>
          </div>

          <div class="ph-card">
            <b>Войти по коду комнаты</b>
            <div class="ph-row">
              <input class="ph-input" id="phRmCode" placeholder="Код (например A7K2)" maxlength="6">
              <button class="ph-btn blu" style="flex-shrink:0" data-ha="rm_join_code">Войти</button>
            </div>
          </div>

          <h3 class="ph-sec-title">Открытые комнаты (${PHONE.rooms.length})</h3>
          ${PHONE.rooms.length ? PHONE.rooms.map(rm => `
            <div class="ph-card state-ok">
              <div class="ph-row">
                <b>Комната ${rm.code} · ${rm.kind === 'drift' ? 'Дрифт' : 'Город'}</b>
                <span class="ph-badge ok">${(rm.members || []).length}/4</span>
              </div>
              <div class="ph-mut ph-mono">Режим: ${rm.mode || 'free'} · Район: ${getDist(rm.dk).n}</div>
              <button class="ph-btn go" data-ha="rm_join" data-v="${rm.code}">Подключиться</button>
            </div>`).join('') : '<div class="ph-card"><div class="ph-mut">Открытых комнат сейчас нет — создай свою сверху и позови друзей!</div></div>'}`;
      } else {
        const myClan = S.clan;
        body.innerHTML = `
          ${myClan
            ? `<div class="ph-card state-active">
                <div class="ph-row"><b>Твой клан: [${myClan.tag}] ${myClan.name || ''}</b><span class="ph-badge prog">★${myClan.rep || 0}</span></div>
                <div class="ph-mut ph-mono">Казна: ${fmt(myClan.bank || 0, true)}</div>
                <div class="ph-grid2">
                  <button class="ph-btn go" data-ha="clan_donate" ${S.cash < 10000 ? 'disabled' : ''}>Внести $10K</button>
                  <button class="ph-btn crim" data-ha="clan_leave">Выйти из клана</button>
                </div>
              </div>`
            : `<div class="ph-card">
                <b>Создать свой клан ($25,000)</b>
                <div class="ph-grid2">
                  <input class="ph-input" id="phClTag" placeholder="Тег (до 4 букв)" maxlength="4">
                  <input class="ph-input" id="phClName" placeholder="Название клана" maxlength="18">
                </div>
                <button class="ph-btn amb" data-ha="clan_create" ${S.cash < 25000 ? 'disabled' : ''}>Создать клан · $25K</button>
              </div>`}
          <h3 class="ph-sec-title">🏆 Топ кланов города</h3>
          <div class="ph-card">${buildClanLeaderboardHtml()}</div>`;
      }
      return;
    }

    // -------------------- ПРИЛОЖЕНИЕ 4: ЗАКАЗЫ --------------------
    if (PHONE.activeTab === 'orders') {
      const myTax = Object.keys(E.taxBanks || {}).reduce((a, dk) => {
        const holder = GLOBAL.territories[dk];
        const isMine = holder && holder.ownerNick?.toLowerCase() === String(S.nick || '').toLowerCase();
        return a + (isMine ? (E.taxBanks[dk]?.bank || 0) : 0);
      }, 0);

      head.innerHTML = `<div><h2>📋 Заказы</h2><div class="sub">Спецоперации · Территории · Контракты</div></div>
        ${myTax > 0 ? `<button class="ph-btn go" style="min-height:44px" data-ha="claimtax">Налог ${fmt(myTax, true)}</button>` : '<span class="ph-badge ok">АКТИВНО</span>'}`;
      seg.style.display = 'flex';
      seg.innerHTML = `
        <button class="${PHONE.ordersSub === 'ops' ? 'on' : ''}" data-pseg="ops">Операции</button>
        <button class="${PHONE.ordersSub === 'territories' ? 'on' : ''}" data-pseg="territories">Территории</button>
        <button class="${PHONE.ordersSub === 'contracts' ? 'on' : ''}" data-pseg="contracts">Контракты</button>`;

      if (PHONE.ordersSub === 'ops') {
        const ops = [
          { v: 'heist', title: 'Угон и перегон (2 фазы)', desc: 'Взломай спорткар на точке и уйди от 3-звёздочной облавы.', reward: '$115K–$380K', cls: 'crim' },
          { v: 'convoy', title: 'Караван Синдиката', desc: 'Догони броневик с охраной, разбей тараном и забери груз.', reward: '$165K + Кейс', cls: 'amb' },
          { v: 'vip', title: 'VIP-Эскорт с засадами', desc: 'Довези VIP через 2 точки, отбиваясь от засад (до ×3).', reward: '$92K × 3', cls: 'blu' },
          { v: 'purge', title: 'Судная ночь (3 бота)', desc: 'Копов нет — забери 4 ящика контрабанды быстрее соперников.', reward: '$178K', cls: '' },
          { v: 'sprint', title: 'Уличный спринт по городу', desc: 'Живая гонка через 4 чекпоинта среди трафика.', reward: '$35K+', cls: 'go' }
        ];
        body.innerHTML = `<h3 class="ph-sec-title">Спецоперации в 2.5D-городе</h3>` +
          ops.map(o => `<div class="ph-card state-ok">
            <div class="ph-row"><b>${o.title}</b><span class="ph-badge ok">${o.reward}</span></div>
            <div class="ph-mut">${o.desc}</div>
            <button class="ph-btn ${o.cls}" data-ha="cityop" data-v="${o.v}">Начать операцию ▸</button>
          </div>`).join('') +
          `<div class="ph-card">
            <div class="ph-row"><b>Турниры и Сюжетные главы</b><span class="ph-badge prog">ГЛАВЫ</span></div>
            <div class="ph-grid2">
              <button class="ph-btn amb" data-ha="open_story_bosses">👑 Сюжет и Боссы</button>
              <button class="ph-btn blu" data-ha="open_tourney_modal">🏆 Турниры 4/8</button>
            </div>
          </div>`;
      } else if (PHONE.ordersSub === 'territories') {
        body.innerHTML = `<div class="ph-mut">Общий PvP-захват 8 районов. Твой победный заезд записывается — другие игроки соревнуются против твоей реальной записи 🎬.</div>
          <div class="ph-grid2">` + (window.NDData?.DIST || []).map((d, dk) => {
            const t = GLOBAL.territories[dk];
            const isMe = t && String(t.ownerNick || '').toLowerCase() === String(S.nick || '').toLowerCase();
            const hasGh = !!(t && (t.hasGhost || (Array.isArray(t.ghost) && t.ghost.length >= 2)));
            return `<div class="ph-card ${isMe ? 'state-active' : (t ? '' : 'state-ok')}">
              <div class="ph-row"><b style="font-size:11.5px">${d.n}</b><span class="ph-badge ${isMe ? 'prog' : (t ? 'crim' : 'ok')}">${isMe ? 'ТВОЙ' : (t ? 'ЗАНЯТ' : 'СВОБОДЕН')}</span></div>
              <div class="ph-mut ph-mono" style="font-size:9.5px">${t ? `👑 ${t.ownerNick.slice(0, 11)} · ${t.bestTime ? Number(t.bestTime).toFixed(2) + 'с' : ''}${hasGh ? ' 🎬' : ''}` : 'Запиши первый заезд'}</div>
              <button class="ph-btn ${isMe ? '' : (t ? 'crim' : 'go')}" data-ha="kingchal" data-v="${dk}" ${isMe ? 'disabled' : ''}>${isMe ? 'Удерживаешь' : (t ? 'Отжать ▸' : 'Захватить ▸')}</button>
            </div>`;
          }).join('') + `</div>`;
      } else {
        const s = ND.stats(S.cur);
        body.innerHTML = `<h3 class="ph-sec-title">Сезонные контракты</h3>` + (exp.SEASON_CONTRACTS || []).map(sc => {
          const done = !!E.seasonDone[sc.id];
          const ok = (S.w || 0) >= sc.goals.drag && (S.jobs || 0) >= sc.goals.jobs;
          const badge = done ? '<span class="ph-badge done">ВЫПОЛНЕНО</span>' : (ok ? '<span class="ph-badge ok">ГОТОВО</span>' : '<span class="ph-badge prog">В ПРОЦЕССЕ</span>');
          return `<div class="ph-card ${ok && !done ? 'state-ok' : ''}">
            <div class="ph-row"><b>${sc.title}</b>${badge}</div>
            <div class="ph-mut ph-mono">Побед: ${Math.min(S.w || 0, sc.goals.drag)}/${sc.goals.drag} · Заказов: ${Math.min(S.jobs || 0, sc.goals.jobs)}/${sc.goals.jobs} · Награда: ${fmt(sc.prize, true)}</div>
            <button class="ph-btn ${ok && !done ? 'go' : ''}" data-ha="seasonok" data-v="${sc.id}" ${done || !ok ? 'disabled' : ''}>${done ? 'Награда получена' : (ok ? 'Забрать награду' : 'Выполняй заезды')}</button>
          </div>`;
        }).join('') +
        `<h3 class="ph-sec-title">Заказы клиентов на сборку</h3>` + (exp.CLIENT_ORDERS || []).map(co => {
          const done = !!E.clientDone[co.id], ok = checkClientOrder(co, q);
          const badge = done ? '<span class="ph-badge done">ВЫПОЛНЕНО</span>' : (ok ? '<span class="ph-badge ok">ДОСТУПНО</span>' : '<span class="ph-badge lock">НЕ ГОТОВО</span>');
          return `<div class="ph-card ${ok && !done ? 'state-ok' : ''}">
            <div class="ph-row"><b>${co.client}</b>${badge}</div>
            <div class="ph-mut">${co.task} · Награда: <b style="color:#6ee0a0">${fmt(co.pay, true)}</b></div>
            <button class="ph-btn ${ok && !done ? 'go' : ''}" data-ha="clientok" data-v="${co.id}" ${done || !ok ? 'disabled' : ''}>${done ? 'Сдано ✓' : (ok ? 'Сдать сборку' : 'Настрой авто в мастерской')}</button>
          </div>`;
        }).join('') +
        `<h3 class="ph-sec-title">Ночные сходки</h3>` + (exp.MEETUPS || []).map(mt => {
          const locked = s.pi < mt.minPi;
          return `<div class="ph-card ${locked ? 'state-lock' : 'state-ok'}">
            <div class="ph-row"><b>${mt.name}</b><span class="ph-badge ${locked ? 'lock' : 'ok'}">${locked ? 'PI ' + mt.minPi + '+' : fmt(mt.pot, true)}</span></div>
            <div class="ph-mut">${mt.desc}</div>
            <button class="ph-btn amb" data-ha="meetup" data-v="${mt.id}" ${locked ? 'disabled' : ''}>${locked ? 'Нужен PI ' + mt.minPi : 'Выехать на сходку ▸'}</button>
          </div>`;
        }).join('');
      }
    }
  }

  function openContactProfileModal(p) {
    if (!p) return;
    const cars = getCars();
    const carN = cars[p.car ?? p.bestCar ?? 0]?.n || 'Авто';
    openAuxModal(`👤 Профиль: ${p.nick || 'Игрок'}`, `
      <div class="ph-card state-active">
        <div class="ph-row"><b>${p.clan ? '[' + p.clan + '] ' : ''}${p.nick}</b><span class="ph-badge ${p.online !== false ? 'ok' : 'lock'}">${p.online !== false ? '● ОНЛАЙН' : 'ОФЛАЙН'}</span></div>
        <div class="ph-mut ph-mono">Уровень: LV ${p.lvl || 1} · Рейтинг: ELO ${p.elo || 1000}</div>
        <div class="ph-mut ph-mono">Авто: ${carN} · Мощность: ${p.hp || p.bestCarHp || 150} л.с.</div>
      </div>
      <div class="ph-grid2">
        <button class="ph-btn crim" data-aux="chal_contact" data-tid="${p.id || ''}" ${p.id ? '' : 'disabled'}>🏁 Вызвать на 1v1</button>
        <button class="ph-btn blu" data-ha="fr_add_direct" data-v="${p.nick || ''}">➕ В друзья</button>
      </div>
    `, true);
  }

  function openContactChatModal(p) {
    if (!p) return;
    PHONE.chatTarget = p;
    const key = String(p.nick || '').toLowerCase();
    const msgs = DM_LOG[key] || [{ me: 0, txt: 'Здорово! Готов катнуть 402м?' }];
    openAuxModal(`💬 Чат с ${p.nick || 'Игроком'}`, `
      <div class="ph-dm-box">
        ${msgs.map(m => `<div class="ph-dm-msg ${m.me ? 'me' : 'them'}">${m.txt}</div>`).join('')}
      </div>
      <div class="ph-grid2">
        <button class="ph-btn" data-aux="dm_quick" data-txt="Го в драг 1v1!">Го в драг 1v1!</button>
        <button class="ph-btn" data-aux="dm_quick" data-txt="Залетай в комнату!">Залетай в комнату!</button>
      </div>
      <div class="ph-row">
        <input class="ph-input" id="phDmInput" placeholder="Написать сообщение..." maxlength="120">
        <button class="ph-btn go" style="flex-shrink:0" data-aux="dm_send">Отправить</button>
      </div>
    `);
  }

  function openTourneyModal() {
    const ND = getND(), exp = getExp(), S = ND.S, fmt = ND.fmt$;
    const duel = ensureLiveDuel();
    openAuxModal('🏆 Турниры и Тотализатор', `
      <div class="ph-card state-active">
        <div class="ph-row"><b>Тотализатор 1v1 (LIVE)</b><span class="ph-badge crim">LIVE</span></div>
        <div class="ph-mut ph-mono">${duel.a.nick} vs ${duel.b.nick}</div>
        <div class="ph-row">
          <input class="ph-input" id="hub-bet-amt" type="number" value="5000" min="1000" style="width:105px">
          <button class="ph-btn go" style="flex:1" data-ha="bet" data-v="a">1-й ×${duel.a.odds}</button>
          <button class="ph-btn blu" style="flex:1" data-ha="bet" data-v="b">2-й ×${duel.b.odds}</button>
        </div>
      </div>
      ${PHONE.tourney
        ? `<div class="ph-card state-ok"><div class="ph-row"><b>${PHONE.tourney.name}</b><span class="ph-badge prog">Раунд ${PHONE.tourney.round}/${PHONE.tourney.rounds}</span></div><button class="ph-btn crim" data-ha="trnplay">Старт раунда ▸</button></div>`
        : (exp.TOURNAMENTS || []).map(tr => `<div class="ph-card"><div class="ph-row"><b>${tr.name}</b><span class="ph-badge ok">${fmt(Math.round(tr.buyIn * tr.potMul), true)}</span></div><button class="ph-btn amb" data-ha="trnjoin" data-v="${tr.id}" ${S.cash < tr.buyIn ? 'disabled' : ''}>Войти · ${fmt(tr.buyIn, true)}</button></div>`).join('')}
    `);
  }

  // =========================================================================
  // 8. ПОДПОЛЬНАЯ МАСТЕРСКАЯ (БЕЗ МУЛЬТИ-ОТКРЫТИЯ 5 КЕЙСОВ, +500 Л.С. БЕЗ ЛИМИТА)
  // =========================================================================
  function drawUgCanvas() {
    if (!UG.open) return;
    const cv = document.getElementById('ugStage');
    if (!cv) return;
    const w = cv.clientWidth || window.innerWidth;
    const h = cv.clientHeight || 200;
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    const tw = Math.round(w * dpr), th = Math.round(h * dpr);
    if (cv.width !== tw || cv.height !== th) { cv.width = tw; cv.height = th; }
    const ctx = cv.getContext('2d');
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    window.NDR?.drawUndergroundStage?.(ctx, w, h);
  }

  function openUnderground(tabName) {
    ensurePhoneDom(); ensureExpState();
    if (tabName) UG.tab = tabName;
    UG.open = true;
    window.__ND_UG_OPEN = true;
    window.NDMap?.setActive?.(false);
    const ND = getND();
    if (ND?.cv) window.NDShaders?.hide?.(ND.cv);
    document.getElementById('ugOverlay').classList.remove('hidden');
    updatePhoneVisibility();
    renderUnderground();
    requestAnimationFrame(drawUgCanvas);
  }

  function closeUnderground() {
    UG.open = false;
    window.__ND_UG_OPEN = false;
    document.getElementById('ugOverlay')?.classList.add('hidden');
    const ND = getND();
    if (ND?.RT?.mode === 'map' && !ND.RT.garOpen && PHONE.activeTab === 'map') window.NDMap?.setActive?.(true);
    updatePhoneVisibility();
  }

  function renderUnderground() {
    const ND = getND(), E = ensureExpState(), exp = getExp(), body = document.getElementById('ugBody');
    if (!ND || !E || !body) return;
    document.querySelectorAll('#ugTabs button').forEach(b => b.classList.toggle('amb', b.dataset.ugtab === UG.tab));
    const S = ND.S, curCar = getCars()[S.cur] || { n: 'Авто' }, q = ND.st(S.cur), fmt = ND.fmt$;
    let h = '';

    if (UG.tab === 'mechanic') {
      const tt = exp.TRUST_TUNE || { cost: 45000, successChance: 0.65, rebuildCost: 65000 }, chip = q.chipped || 0;
      const curUgHp = Number(q.ugBonusHp) || 0;
      const curStage = Math.floor(curUgHp / 500);
      const nextCost = window.NDData?.calcUgHyperCost ? window.NDData.calcUgHyperCost(curStage) : { cash: 2400000, rep: 45, addHp: 500, stage: curStage + 1 };
      const canBuyHyper = S.cash >= nextCost.cash && (S.rep || 0) >= nextCost.rep;
      const curTotalHp = ND.stats(S.cur).hp;

      h += `<h3 class="ph-sec-title">⚡ Подпольный форсаж без лимита (+500 л.с.)</h3>
        <div class="ph-card state-active">
          <div class="ph-row"><b style="color:#fde68a">${curCar.n} · ${curTotalHp} л.с.</b><span class="ph-badge ok">Этап #${curStage} (+${curUgHp} л.с.)</span></div>
          <div class="ph-mut">Лимит снят: можно многократно добавлять <b>+500 л.с.</b> на любую машину. Каждый следующий этап требует больше кэша и репутации, сохраняя баланс экономики.</div>
          <div class="ph-row ph-mono" style="font-size:10px;color:#cfd6e4">
            <span>Следующий: Этап #${nextCost.stage}</span>
            <span>★${nextCost.rep} реп. · ${fmt(nextCost.cash, true)}</span>
          </div>
          <button class="ph-btn go" data-ha="ughyper" ${canBuyHyper ? '' : 'disabled'}>Установить +500 л.с. · ${fmt(nextCost.cash, true)}</button>
        </div>

        <h3 class="ph-sec-title">Тюнинг на доверии и Слипер</h3>
        <div class="ph-card">
          <div class="ph-row"><b>Подпольная прошивка (65%)</b><span class="ph-badge ${chip === 1 ? 'ok' : (chip === -1 ? 'crim' : 'prog')}">${chip === 1 ? 'CHIPPED +6%' : (chip === -1 ? 'УЛОЖЕН -20%' : 'СТОК')}</span></div>
          ${chip === -1
            ? `<button class="ph-btn amb" data-ha="trustfix" ${S.cash < tt.rebuildCost ? 'disabled' : ''}>Ребилд мотора · ${fmt(tt.rebuildCost)}</button>`
            : `<button class="ph-btn crim" data-ha="trustroll" ${chip === 1 || S.cash < tt.cost ? 'disabled' : ''}>${chip === 1 ? 'Прошит ✓' : 'Рискнуть · ' + fmt(tt.cost)}</button>`}
        </div>
        <div class="ph-card">
          <div class="ph-row"><b>Слипер-маскировка</b><span class="ph-badge prog">-${q.sleeperHide || 0}% PI</span></div>
          ${(exp.SLEEPER_MODS || []).map(sm => `<div class="ph-row"><span class="ph-mut">${sm.name}</span><button class="ph-btn ${(q.sleeperHide || 0) >= sm.hidePct ? '' : 'go'}" style="min-height:44px" data-ha="sleeper" data-v="${sm.id}" ${(q.sleeperHide || 0) >= sm.hidePct || S.cash < sm.pr ? 'disabled' : ''}>${(q.sleeperHide || 0) >= sm.hidePct ? 'Стоит ✓' : fmt(sm.pr, true)}</button></div>`).join('')}
        </div>`;
    }

    if (UG.tab === 'scrap') {
      h += `<h3 class="ph-sec-title">Автосвалка · Корч с нуля</h3>` + (exp.PROJECT_CARS || []).map(pr => {
        const stP = E.projects[pr.id] || { bought: false, parts: 0, finished: false }, total = pr.partsNeeded.length;
        return `<div class="ph-card">
          <div class="ph-row"><b>${pr.name}</b><span class="ph-badge ${stP.finished ? 'done' : 'prog'}">${stP.finished ? 'СОБРАН ✓' : (stP.bought ? `${stP.parts}/${total}` : fmt(pr.baseCost, true))}</span></div>
          <div class="ph-mut">${pr.bonusDesc}</div>
          ${!stP.bought
            ? `<button class="ph-btn amb" data-ha="projbuy" data-v="${pr.id}" ${S.cash < pr.baseCost ? 'disabled' : ''}>Купить кузов · ${fmt(pr.baseCost, true)}</button>`
            : (!stP.finished
              ? `<div class="ph-mut ph-mono">Узел: <b style="color:#fde68a">${pr.partsNeeded[stP.parts]}</b></div><button class="ph-btn go" data-ha="projpart" data-v="${pr.id}" ${S.cash < pr.partCost ? 'disabled' : ''}>Поставить узел · ${fmt(pr.partCost, true)}</button>`
              : '<span class="ph-badge ok">В гараже ✓</span>')}
        </div>`;
      }).join('');
    }

    if (UG.tab === 'market') {
      const curLoan = Math.round((curCar.pr || 0) * 0.6), ownedCnt = Object.keys(S.o || {}).filter(k => S.o[k]).length;
      h += `<h3 class="ph-sec-title">Номерные детали Чёрного рынка</h3>` + (exp.SERIAL_PARTS || []).map(sp => {
        const sold = E.serialOwned.filter(x => x.id === sp.id).length;
        return `<div class="ph-card"><div class="ph-row"><b style="color:${sp.col}">${sp.name}</b><span class="ph-badge prog">#${sold + 1}/${sp.maxEdition}</span></div>
          <button class="ph-btn go" data-ha="buyserial" data-v="${sp.id}" ${sold >= sp.maxEdition || S.cash < sp.pr ? 'disabled' : ''}>${sold >= sp.maxEdition ? 'Распродано' : fmt(sp.pr, true)}</button></div>`;
      }).join('') +
      `<h3 class="ph-sec-title">Ломбард (24ч) и Обмен</h3>
        <div class="ph-card"><div class="ph-row"><b>${curCar.n}</b><span class="ph-badge prog">${fmt(curLoan, true)}</span></div>
          <button class="ph-btn crim" data-ha="pawnput" ${ownedCnt <= 1 || curLoan < 1000 || E.pawns[S.cur] ? 'disabled' : ''}>${E.pawns[S.cur] ? 'В залоге' : 'Заложить · ' + fmt(curLoan, true)}</button>
          ${Object.keys(E.pawns).map(ci => `<div class="ph-row"><span class="ph-mut">${cars[Number(ci)]?.n || 'Авто'}</span><button class="ph-btn go" data-ha="pawnbuy" data-v="${ci}" ${S.cash < E.pawns[ci].repay ? 'disabled' : ''}>Выкуп ${fmt(E.pawns[ci].repay, true)}</button></div>`).join('')}
        </div>
        <div class="ph-card">
          <div class="ph-row"><input class="ph-input" id="hub-trade-in" placeholder="Код обмена TRD-..."><button class="ph-btn go" style="flex-shrink:0" data-ha="trdclaim">Забрать</button></div>
          <button class="ph-btn blu" data-ha="trdmake" ${!(S.inv && S.inv.length) ? 'disabled' : ''}>Передать деталь другу (${(S.inv || []).length})</button>
        </div>`;
    }

    body.innerHTML = h;
    drawUgCanvas();
  }

  // =========================================================================
  // 9. КЛАНЫ, ДЕКОРАЦИЯ ШТОРОК, ОБРАБОТЧИК ДЕЙСТВИЙ И ФИНИШ ЗАЕЗДОВ
  // =========================================================================
  function buildClanLeaderboardHtml() {
    const ND = getND(), fmt = ND?.fmt$ || (v => '$' + v), myTag = ND?.S?.clan?.tag || '';
    const list = GLOBAL.clans || [];
    if (!list.length) return '<div class="ph-mut">Кланы загружаются с сервера... Создай свой клан или нажми «Обновить».</div>';
    return list.slice(0, 20).map((cl, idx) => {
      const isMine = myTag && cl.tag === myTag;
      return `<div class="hub-clan-row" style="border-color:${isMine ? '#d99a38' : '#242d42'}">
        <div style="display:flex;align-items:center;gap:7px;min-width:0">
          <span class="ph-mono" style="font-size:10px;color:${idx < 3 ? '#ebb434' : '#8c96ad'};width:20px">#${idx + 1}</span>
          <span class="hub-clan-tag" style="background:${cl.col || '#9e2634'}">[${cl.tag}]</span>
          <div style="min-width:0">
            <div style="font-size:11px;font-weight:700;color:#f0f4fc;white-space:nowrap;overflow:hidden;text-overflow:ellipsis">${cl.name || cl.tag}</div>
            <div class="ph-mut ph-mono" style="font-size:9px">👥 ${cl.membersCount || 1} (●${cl.onlineCount || 0}) · 🏴 ${cl.terrCount || 0} р-н · ★${cl.rep || 0} · ${fmt(cl.bank || 0, true)}</div>
          </div>
        </div>
        ${isMine
          ? '<span class="ph-badge prog">ТВОЙ</span>'
          : (!myTag ? `<button class="ph-btn go" style="min-height:44px;padding:0 10px" data-ha="joinclan" data-v="${cl.tag}">Войти</button>` : `<span class="ph-mono" style="font-size:10px;color:#6ee0a0">${cl.score || 0}</span>`)}
      </div>`;
    }).join('');
  }

  function refreshClanSheetLeaderboard() {
    const box = document.getElementById('hubClanLbBox');
    if (!box) return;
    const inner = box.querySelector('#hubClanLbList');
    if (inner) inner.innerHTML = buildClanLeaderboardHtml();
  }

  function decorateActiveSheet() {
    const ND = getND(), body = document.getElementById('sheetBody');
    if (!ND || !body) return;
    const sh = ND.RT?.sheet;

    if ((sh === 'bosses' || sh === 'story') && !document.getElementById('hubStoryJump')) {
      const card = document.createElement('div');
      card.id = 'hubStoryJump';
      card.className = 'hub-inline-card';
      card.innerHTML = `<div class="ph-row"><b>👑 НОВЫЙ СЮЖЕТ · 5 ГЛАВ И БОССЫ</b><span class="ph-badge prog">КОМИКСЫ</span></div>
        <div class="ph-mut">Комикс-диалоги с Санькой и Кирой, 2.5D-ролики между заездами и 5 боссов с уникальными механиками.</div>
        <button class="ph-btn amb" id="hubStoryJumpBtn">Открыть Сюжет и Боссов ▸</button>`;
      card.querySelector('#hubStoryJumpBtn').onclick = () => {
        ND.RT.sheet = ''; document.body.classList.remove('sheet-open');
        openStoryHub();
      };
      body.insertBefore(card, body.firstChild);
    }

    if (sh === 'clan' && !document.getElementById('hubClanLbBox')) {
      requestGlobalSync();
      const box = document.createElement('div');
      box.id = 'hubClanLbBox';
      box.className = 'hub-clan-lb';
      box.innerHTML = `<div class="ph-row"><b>🏆 ТОП КЛАНОВ ГОРОДА</b><button class="ph-btn" style="min-height:44px;padding:0 10px" id="hubClanRef">Обновить</button></div><div id="hubClanLbList">${buildClanLeaderboardHtml()}</div>`;
      box.querySelector('#hubClanRef').onclick = () => { requestGlobalSync(); ND.say('ОБНОВЛЯЕМ...', 1.0); };
      box.addEventListener('click', e => {
        const jb = e.target.closest('[data-ha="joinclan"]');
        if (jb) handleAction('joinclan', jb);
      });
      body.insertBefore(box, body.firstChild);
    }
  }

  function ensureLiveDuel() {
    if (PHONE.liveDuel && PHONE.liveDuel.endsAt > Date.now()) return PHONE.liveDuel;
    const cars = getCars(), ost = window.NDOnline?.state;
    const pool = [...new Set([...(ost?.players || []).map(p => p.nick).filter(Boolean), 'VORTEX_77', 'KAZAN_JDM', 'DRIFT_KIRA', 'DARK_V12', 'SYNDICATE_X'])];
    const aNick = pool[Math.floor(Math.random() * pool.length)];
    let bNick = pool[Math.floor(Math.random() * pool.length)];
    if (bNick === aNick) bNick = 'NIGHT_RUNNER';
    const cA = Math.floor(Math.random() * Math.max(1, cars.length));
    const cB = Math.floor(Math.random() * Math.max(1, cars.length));
    const piA = Math.round(((cars[cA]?.hp || 200) / Math.max(700, cars[cA]?.w || 1200)) * 1000);
    const piB = Math.round(((cars[cB]?.hp || 200) / Math.max(700, cars[cB]?.w || 1200)) * 1000);
    const pA = Math.max(0.24, Math.min(0.76, piA / Math.max(1, piA + piB)));
    PHONE.liveDuel = {
      a: { nick: aNick, car: cars[cA]?.n || 'Sport', odds: +(0.96 / pA).toFixed(2) },
      b: { nick: bNick, car: cars[cB]?.n || 'Coupe', odds: +(0.96 / (1 - pA)).toFixed(2) },
      pA, endsAt: Date.now() + 45000
    };
    return PHONE.liveDuel;
  }

  function checkClientOrder(co, q) {
    const r = co.req || {};
    if (r.stiffMin && (q.suspStiff || 5) < r.stiffMin) return false;
    if (r.tireLv && (q.u?.[2] || 0) < r.tireLv) return false;
    if (r.engLv && (q.u?.[0] || 0) < r.engLv) return false;
    if (r.noWing && (q.ext?.sp || 0) > 0) return false;
    if (r.stockRim && (q.ext?.rim || 0) > 0) return false;
    if (r.fdMin && (q.fd || 3.8) < r.fdMin) return false;
    if (r.cltLv && (q.u?.[6] || 0) < r.cltLv) return false;
    if (r.n2oLv && (q.u?.[4] || 0) < r.n2oLv) return false;
    if (r.vinyl && (!q.vinyl || q.vinyl.id === 'none')) return false;
    if (r.fullMaint && ((q.tire || 0) < 95 || (q.turboHp ?? 100) < 95)) return false;
    return true;
  }

  let pendingSpecial = null;
  function launchTrackedRace(opts) {
    const ND = getND(), cars = getCars(), s = ND.stats(ND.S.cur);
    let oppCi = opts.oppCar != null ? Math.max(0, Math.min(cars.length - 1, opts.oppCar)) : -1;
    if (oppCi < 0) {
      let bestDiff = 1e9;
      cars.forEach((c, idx) => {
        const diff = Math.abs((c.hp / Math.max(600, c.w)) * 1000 - s.pi * (opts.hpMul || 1));
        if (diff < bestDiff) { bestDiff = diff; oppCi = idx; }
      });
    }
    pendingSpecial = opts;
    if (opts.rivalObj) window.NDExpCore?.setActiveRival?.({ ...opts.rivalObj, tier: opts.tier || 'street' });
    const maxDk = Math.max(0, (window.NDData?.DIST?.length || 8) - 1);
    const oppHp = opts.oppHp ? Math.max(95, opts.oppHp) : Math.max(95, Math.round((s.pi * (opts.hpMul || 1) * 1.10 * (cars[oppCi]?.w || 1200)) / 1000));
    ND.startRace(null, {
      name: opts.name, car: oppCi, oppCol: opts.oppCol,
      hp: oppHp, prize: opts.prize, dist: opts.dist || 402, wet: opts.wet || 0, dk: Math.min(maxDk, opts.dk || 0)
    });
  }

  function rerenderActive() {
    if (UG.open) renderUnderground();
    if (PHONE.activeTab !== 'map') renderPhoneApp();
    updateMapDock();
  }

  function handleAction(code, btn) {
    const ND = getND(), E = ensureExpState(), exp = getExp();
    if (!ND || !E) return;
    const S = ND.S, q = ND.st(S.cur), cars = getCars();

    // --- Дом / Гараж / Мастерская ---
    if (code === 'exit_home_anim') {
      playExitHomeAnim(() => {
        switchPhoneTab('map', true);
        ND.say('ТЫ ВЫЕХАЛ НА ГЛОБАЛЬНУЮ КАРТУ', 1.6);
      });
      return;
    }
    if (code === 'replay_prologue') { startPrologue(true); return; }
    if (code === 'pro_retry') { closeModal('phAuxModal'); startPrologueRace(); return; }
    if (code === 'pro_skip_pick') { closeModal('phAuxModal'); openStarterPicker(); return; }
    if (code === 'open_home_gar') { openGarageFromHome(); return; }
    if (code === 'open_ws_flow') { openWorkshopFlow(); return; }
    if (code === 'open_ug') { openUnderground('mechanic'); return; }
    if (code === 'expand_home_slots') {
      const { hm, def, slots } = getHomeState();
      if (slots >= def.maxSlots || S.cash < def.slotUpgradeCost) return;
      S.cash -= def.slotUpgradeCost;
      hm.extraSlots[def.id] = (Number(hm.extraSlots[def.id]) || 0) + 1;
      ensureExpState(); ND.save(); ND.say('ГАРАЖ РАСШИРЕН (+1 МЕСТО)!', 1.8); rerenderActive(); return;
    }
    if (code === 'buy_home_ws' || code === 'buy_ws_for') {
      const hId = code === 'buy_ws_for' ? btn.dataset.v : E.home.currentId;
      const def = getHomeDef(hId);
      if (!E.home.owned[hId] || E.home.workshops[hId] || def.hasBuiltInWorkshop || S.cash < def.workshopCost) return;
      S.cash -= def.workshopCost;
      E.home.workshops[hId] = 1;
      ND.save(); window.NDAudio?.beep?.(880, 0.16, 'triangle', 0.08);
      ND.say(`МАСТЕРСКАЯ КУПЛЕНА ДЛЯ «${def.short}»!`, 2.2);
      rerenderActive(); return;
    }
    if (code === 'home_buy') {
      const def = getHomeDef(btn.dataset.v);
      if (E.home.owned[def.id] || S.cash < def.cost) return;
      S.cash -= def.cost;
      E.home.owned[def.id] = 1;
      E.home.currentId = def.id;
      E.home.atHome = true; E.home.atWorkshop = false; E.home.mapDk = def.dk;
      if (def.hasBuiltInWorkshop) E.home.workshops[def.id] = 1;
      ensureExpState(); ND.save();
      window.NDAudio?.beep?.(920, 0.2, 'triangle', 0.09);
      ND.say(`ПОЗДРАВЛЯЕМ! КУПЛЕН «${def.name}»!`, 2.4);
      rerenderActive(); return;
    }
    if (code === 'home_select') {
      const def = getHomeDef(btn.dataset.v);
      if (!E.home.owned[def.id]) return;
      E.home.currentId = def.id;
      E.home.atHome = true; E.home.atWorkshop = false; E.home.mapDk = def.dk;
      ensureExpState(); ND.save();
      ND.say(`ПЕРЕЕЗД В «${def.name}»!`, 1.8);
      rerenderActive(); return;
    }

    // --- Контакты ---
    if (code === 'fr_add' || code === 'fr_add_direct') {
      const qTxt = code === 'fr_add_direct' ? btn.dataset.v : (document.getElementById('phAddFrIn')?.value || '').trim();
      if (!qTxt) return;
      window.NDWsSend?.({ t: 'fr_add', query: qTxt });
      ND.say('ЗАЯВКА ОТПРАВЛЕНА: ' + qTxt, 1.5);
      return;
    }
    if (code === 'fr_acc' || code === 'fr_dec') {
      window.NDWsSend?.({ t: 'fr_rep', fromKey: btn.dataset.v, ok: code === 'fr_acc' });
      setTimeout(rerenderActive, 300);
      return;
    }
    if (code === 'fr_race') {
      const tid = btn.dataset.v; if (!tid) return;
      window.NDWsSend?.({
        t: 'chal', to: tid, dk: E.home.mapDk || 0, dist: 402, wet: 0, wagerType: 'cash', wagerAmt: 5000,
        profile: { nick: S.nick, car: S.cur, hp: ND.stats(S.cur).hp, col: q.c || 0, ext: q.ext || {} }
      });
      ND.say('ВЫЗОВ 1v1 ОТПРАВЛЕН!', 1.8);
      return;
    }
    if (code === 'fr_chat' || code === 'fr_prof') {
      const ost = window.NDOnline?.state || {};
      const src = btn.dataset.src === 'friends' ? (ost.friends || []) : (ost.players || []).filter(p => p.id !== ost.myId && String(p.nick || '').toLowerCase() !== String(S.nick || '').toLowerCase());
      const item = src[Number(btn.dataset.idx)];
      if (!item) return;
      if (code === 'fr_chat') openContactChatModal(item);
      else openContactProfileModal(item);
      return;
    }

    // --- Браузер (Комнаты + Кланы) ---
    if (code === 'rm_mode') { PHONE.roomDraft.kind = btn.dataset.k; PHONE.roomDraft.mode = btn.dataset.m; renderPhoneApp(); return; }
    if (code === 'rm_max') { PHONE.roomDraft.maxPlayers = Number(btn.dataset.v) || 4; renderPhoneApp(); return; }
    if (code === 'rm_create') {
      const bet = Math.max(0, Math.round(Number(document.getElementById('phRmBet')?.value) || 0));
      PHONE.roomDraft.bet = bet;
      const rd = PHONE.roomDraft;
      window.NDWsSend?.({ t: 'room_create', kind: rd.kind, mode: rd.mode, dk: E.home.mapDk || 0, bet, maxPlayers: rd.maxPlayers });
      switchPhoneTab('map', true);
      if (rd.kind === 'drift') window.NDDrift?.enter?.();
      else window.NDR?.enterCity?.(E.home.mapDk || 0);
      ND.say('КОМНАТА СОЗДАНА!', 1.8);
      return;
    }
    if (code === 'rm_join' || code === 'rm_join_code') {
      const cStr = (code === 'rm_join' ? btn.dataset.v : (document.getElementById('phRmCode')?.value || '')).toUpperCase().trim();
      if (cStr.length < 3) { ND.say('ВВЕДИ КОД КОМНАТЫ', 1.3); return; }
      window.NDWsSend?.({ t: 'room_join', code: cStr });
      switchPhoneTab('map', true);
      ND.say('ПОДКЛЮЧЕНИЕ К ' + cStr + '...', 1.6);
      return;
    }
    if (code === 'joinclan') {
      const tag = btn.dataset.v;
      const cl = GLOBAL.clans.find(x => x.tag === tag);
      window.NDWsSend?.({ t: 'clan_act', act: 'join', tag });
      if (cl && !S.clan) {
        S.clan = { tag: cl.tag, name: cl.name, col: cl.col, lvl: cl.lvl || 1, bank: cl.bank || 0, rep: cl.rep || 0 };
        ND.save(); ND.ui?.(); rerenderActive();
        ND.say(`ТЫ ВСТУПИЛ В КЛАН [${cl.tag}]!`, 1.8);
      }
      return;
    }
    if (code === 'clan_create') {
      const tag = (document.getElementById('phClTag')?.value || '').toUpperCase().replace(/[^A-ZА-Я0-9]/g, '').slice(0, 4);
      const name = (document.getElementById('phClName')?.value || '').trim().slice(0, 18);
      if (tag.length < 2 || name.length < 2 || S.cash < 25000) { ND.say('ВВЕДИ ТЕГ И НАЗВАНИЕ (НУЖНО $25K)', 1.6); return; }
      S.cash -= 25000;
      S.clan = { tag, name, col: '#b83242', lvl: 1, bank: 0, rep: 0 };
      window.NDWsSend?.({ t: 'clan_act', act: 'create', tag, name, col: '#b83242' });
      ND.save(); pushMyClanToServer(); rerenderActive();
      ND.say(`КЛАН [${tag}] СОЗДАН!`, 2.0);
      return;
    }
    if (code === 'clan_donate') {
      if (!S.clan || S.cash < 10000) return;
      S.cash -= 10000; S.clan.bank = (S.clan.bank || 0) + 10000; S.clan.rep = (S.clan.rep || 0) + 8;
      window.NDWsSend?.({ t: 'clan_act', act: 'donate', amt: 10000 });
      ND.save(); pushMyClanToServer(); rerenderActive();
      ND.say('ВНЕСЕНО $10K В КАЗНУ КЛАНА (+8 РЕП.)', 1.6);
      return;
    }
    if (code === 'clan_leave') {
      if (!S.clan) return;
      window.NDWsSend?.({ t: 'clan_act', act: 'leave' });
      S.clan = null; ND.save(); rerenderActive(); ND.say('ТЫ ПОКИНУЛ КЛАН', 1.5);
      return;
    }

    // --- Общие операции, Подполье и Территории ---
    if (code === 'refclans') { requestGlobalSync(); ND.say('ОБНОВЛЯЕМ...', 0.9); return; }
    if (code === 'open_tourney_modal') { openTourneyModal(); return; }
    if (code === 'open_story_bosses') {
      if (window.NDStory?.open) { switchPhoneTab('map', true); window.NDStory.open(); }
      else { switchPhoneTab('map', true); ND.RT.sheet = 'bosses'; document.body.classList.add('sheet-open'); ND.ui?.(); }
      return;
    }
    if (code === 'cityop') { switchPhoneTab('map', true); closeUnderground(); window.NDExpCore?.startCityOperation?.(btn.dataset.v); return; }
    if (code === 'ughyper') {
      const curUgHp = Number(q.ugBonusHp) || 0;
      const curStage = Math.floor(curUgHp / 500);
      const nextCost = window.NDData?.calcUgHyperCost ? window.NDData.calcUgHyperCost(curStage) : { cash: 2400000, rep: 45, addHp: 500 };
      if (S.cash < nextCost.cash || (S.rep || 0) < nextCost.rep) return;
      S.cash -= nextCost.cash;
      q.ugBonusHp = curUgHp + nextCost.addHp;
      if (q.u) {
        try { Object.defineProperty(q.u, '_ugBonusHp', { value: q.ugBonusHp, writable: true, enumerable: false, configurable: true }); } catch {}
      }
      ND.save();
      window.NDAudio?.beep?.(980, 0.22, 'triangle', 0.1);
      ND.say(`ПОДПОЛЬНЫЙ ФОРСАЖ! ${cars[S.cur]?.n || 'АВТО'} +500 Л.С. (ВСЕГО +${q.ugBonusHp})!`, 2.6);
      rerenderActive(); ND.ui?.();
      return;
    }
    if (code === 'clientok') {
      const co = (exp.CLIENT_ORDERS || []).find(x => x.id === btn.dataset.v);
      if (!co || E.clientDone[co.id] || !checkClientOrder(co, q)) return;
      E.clientDone[co.id] = 1; S.cash += co.pay; S.rep += co.rep; S.jobs = (S.jobs || 0) + 1; ND.save(); ND.say('ЗАКАЗ СДАН!', 1.6); rerenderActive(); return;
    }
    if (code === 'projbuy') {
      const pr = (exp.PROJECT_CARS || []).find(x => x.id === btn.dataset.v);
      if (!pr || S.cash < pr.baseCost) return;
      S.cash -= pr.baseCost; E.projects[pr.id] = { bought: true, parts: 0, finished: false }; ND.save(); rerenderActive(); return;
    }
    if (code === 'projpart') {
      const pr = (exp.PROJECT_CARS || []).find(x => x.id === btn.dataset.v), stP = pr && E.projects[pr.id];
      if (!stP || stP.finished || S.cash < pr.partCost) return;
      S.cash -= pr.partCost; stP.parts++;
      if (stP.parts >= pr.partsNeeded.length) {
        stP.finished = true;
        let ci = cars.findIndex(c => c && pr.rewardCarMatch.test(c.n || ''));
        if (ci < 0) ci = Math.max(0, cars.length - 3);
        S.o[ci] = 1; ND.say(`СОБРАН: ${cars[ci]?.n}!`, 2.2);
      }
      ND.save(); rerenderActive(); return;
    }
    if (code === 'trustroll') {
      const tt = exp.TRUST_TUNE || { cost: 45000, successChance: 0.65 };
      if (S.cash < tt.cost) return; S.cash -= tt.cost;
      q.chipped = Math.random() < tt.successChance ? 1 : -1;
      ND.save(); ND.say(q.chipped === 1 ? 'ЧИП +6% УСТАНОВЛЕН!' : 'МОТОР УЛОЖЕН (-20%)!', 2.0); rerenderActive(); return;
    }
    if (code === 'trustfix') {
      const fee = exp.TRUST_TUNE?.rebuildCost || 65000;
      if (S.cash < fee) return; S.cash -= fee; q.chipped = 0; q.turboHp = 100; ND.save(); rerenderActive(); return;
    }
    if (code === 'sleeper') {
      const sm = (exp.SLEEPER_MODS || []).find(x => x.id === btn.dataset.v);
      if (!sm || S.cash < sm.pr) return; S.cash -= sm.pr; q.sleeperHide = sm.hidePct; ND.save(); rerenderActive(); return;
    }
    if (code === 'claimtax') {
      let tot = 0;
      Object.keys(E.taxBanks || {}).forEach(dk => {
        const holder = GLOBAL.territories[dk];
        if (holder && holder.ownerNick?.toLowerCase() === String(S.nick || '').toLowerCase() && E.taxBanks[dk].bank > 0) {
          tot += E.taxBanks[dk].bank; E.taxBanks[dk].bank = 0;
        }
      });
      if (tot > 0) { S.cash += tot; ND.save(); ND.say('+' + ND.fmt$(tot, true), 1.8); rerenderActive(); } return;
    }
    if (code === 'kingchal') {
      const dk = Number(btn.dataset.v);
      const holder = GLOBAL.territories[dk];
      switchPhoneTab('map', true); closeUnderground();
      if (!holder) {
        window.NDExpCore?.setActiveGhost?.(null);
        pendingSpecial = { tag: 'king_empty', dk };
        const maxDk = Math.max(0, (window.NDData?.DIST?.length || 8) - 1);
        ND.say(`ЗАХВАТ ${getDist(dk).n.toUpperCase()}: ПРОЕДЬ 402м, ТВОЙ ЗАЕЗД ЗАПИШЕТСЯ!`, 2.4);
        ND.startRace(null, { ta: 1, name: `Захват: ${getDist(dk).n}`, car: 0, hp: 100, prize: Math.round(ND.streetBasePrize(dk) * 1.5), dist: 402, wet: 0, dk: Math.min(maxDk, dk) });
      } else {
        window.NDExpCore?.setActiveGhost?.(holder);
        pendingSpecial = { tag: 'king_take', dk, holderTime: Number(holder.bestTime) || 0, holderNick: holder.ownerNick };
        const maxDk = Math.max(0, (window.NDData?.DIST?.length || 8) - 1);
        const oppCi = Math.max(0, Math.min(cars.length - 1, Number(holder.car) || 0));
        ND.say(`ЗАЕЗД ПРОТИВ ЗАПИСИ ${holder.ownerNick} (${holder.bestTime ? Number(holder.bestTime).toFixed(2) + 'с' : ''})!`, 2.4);
        ND.startRace(null, { name: `Запись: ${holder.ownerNick}`, car: oppCi, oppCol: holder.col || 0, oppExt: holder.ext || {}, hp: Math.max(95, Number(holder.hp) || 200), prize: Math.round(ND.streetBasePrize(dk) * 2.2), dist: 402, wet: 0, dk: Math.min(maxDk, dk) });
      }
      return;
    }
    if (code === 'seasonok') { const sc = (exp.SEASON_CONTRACTS || []).find(x => x.id === btn.dataset.v); if (!sc || E.seasonDone[sc.id]) return; E.seasonDone[sc.id] = 1; S.cash += sc.prize; S.rep += 35; ND.save(); rerenderActive(); return; }
    if (code === 'meetup') { const mt = (exp.MEETUPS || []).find(x => x.id === btn.dataset.v); if (!mt) return; switchPhoneTab('map', true); launchTrackedRace({ tag: 'meetup', tier: 'pro', dk: mt.dk, name: mt.name, hpMul: 1.04, prize: mt.pot, dist: mt.dk === 7 ? 804 : 402 }); return; }
    if (code === 'pawnput') { const loan = Math.round((cars[S.cur]?.pr || 0) * 0.6); if (loan < 1000) return; S.cash += loan; E.pawns[S.cur] = { loan, repay: Math.round(loan * 1.15), until: Date.now() + 86400000 }; ND.save(); rerenderActive(); return; }
    if (code === 'pawnbuy') { const pw = E.pawns[btn.dataset.v]; if (!pw || S.cash < pw.repay) return; S.cash -= pw.repay; delete E.pawns[btn.dataset.v]; ND.save(); rerenderActive(); return; }
    if (code === 'buyserial') {
      const sp = (exp.SERIAL_PARTS || []).find(x => x.id === btn.dataset.v); if (!sp || S.cash < sp.pr) return;
      const num = E.serialOwned.filter(x => x.id === sp.id).length + 1; if (num > sp.maxEdition) return;
      S.cash -= sp.pr; E.serialOwned.push({ uid: 'sr_' + Date.now(), id: sp.id, name: sp.name, u: sp.u, num, max: sp.maxEdition });
      q.u[sp.u] = Math.min(12, (q.u[sp.u] || 0) + 1); ND.save(); ND.say(`${sp.name} #${num} ПОСТАВЛЕНА!`, 1.8); rerenderActive(); return;
    }
    if (code === 'trdmake') {
      if (!S.inv?.length) return;
      const it = S.inv.pop(), codeStr = 'TRD-' + btoa(unescape(encodeURIComponent(JSON.stringify({ n: it.name, u: it.u, t: it.tier, s: it.sell, f: S.nick }))));
      ND.save(); try { navigator.clipboard.writeText(codeStr); } catch {} prompt('Код для друга:', codeStr); rerenderActive(); return;
    }
    if (code === 'trdclaim') {
      const raw = (document.getElementById('hub-trade-in')?.value || '').trim(); if (!raw.startsWith('TRD-')) return;
      try { const d = JSON.parse(decodeURIComponent(escape(atob(raw.slice(4))))); S.inv.push({ kind: 'part', id: Date.now(), u: d.u || 0, tier: d.t || 0, name: d.n || 'Деталь', sell: d.s || 2000 }); ND.save(); ND.say('ПОЛУЧЕНО: ' + d.n, 1.8); rerenderActive(); } catch {} return;
    }
    if (code === 'bet') {
      const amt = Math.max(1000, Math.round(Number(document.getElementById('hub-bet-amt')?.value) || 0)); if (S.cash < amt) return;
      const duel = ensureLiveDuel(); S.cash -= amt;
      const aWon = Math.random() < duel.pA, win = (btn.dataset.v === 'a' && aWon) || (btn.dataset.v === 'b' && !aWon);
      if (win) { const w = Math.round(amt * (btn.dataset.v === 'a' ? duel.a.odds : duel.b.odds)); S.cash += w; ND.say('СТАВКА ЗАШЛА +' + ND.fmt$(w, true), 2.0); }
      else ND.say('СТАВКА НЕ ЗАШЛА', 1.8);
      PHONE.liveDuel = null; ND.save(); openTourneyModal(); return;
    }
    if (code === 'trnjoin') { const tr = (exp.TOURNAMENTS || []).find(x => x.id === btn.dataset.v); if (!tr || S.cash < tr.buyIn) return; S.cash -= tr.buyIn; PHONE.tourney = { id: tr.id, name: tr.name, round: 1, rounds: tr.size === 8 ? 3 : 2, pot: Math.round(tr.buyIn * tr.potMul) }; ND.save(); openTourneyModal(); return; }
    if (code === 'trnplay' && PHONE.tourney) { const t = PHONE.tourney; closeModal('phAuxModal'); switchPhoneTab('map', true); launchTrackedRace({ tag: 'tourney', tier: 'elite', dk: 6, name: `${t.name} Р.${t.round}`, hpMul: 0.99 + t.round * 0.04, prize: t.round >= t.rounds ? t.pot : Math.round(t.pot * 0.15), dist: 402 }); return; }
  }


  // =========================================================================
  // 8B. ПРОЛОГ (2.5D ПРОБУЖДЕНИЕ В ОДНУШКЕ, КЕНТ, ПЕРВАЯ ГОНКА, ВЫБОР 1 ИЗ 3 АВТО)
  // =========================================================================
  const PROLOGUE = { active: false, slideIdx: 0, animT0: 0, raf: 0, replayMode: false };

  function resolveThreeStarterCars() {
    const cars = getCars(), exp = getExp();
    const specs = exp.PROLOGUE?.starterSpecs || [];
    const ord = (window.NDData?.ORD && window.NDData.ORD.length) ? window.NDData.ORD : cars.map((_, i) => i);
    const chosen = [];
    const used = new Set();

    for (let k = 0; k < 3; k++) {
      const sp = specs[k] || { title: 'Стартовое авто', tagline: 'Надёжная уличная база', fallbackIdx: k };
      let ci = -1;
      if (sp.matchRe) {
        ci = ord.find(idx => !used.has(idx) && cars[idx] && !cars[idx].isSpeedKing && (cars[idx].pr || 0) <= 320000 && (sp.matchRe.test(cars[idx].n || '') || sp.matchRe.test(cars[idx].id || '')));
      }
      if (ci < 0 || ci == null) {
        ci = ord.find(idx => !used.has(idx) && cars[idx] && !cars[idx].isSpeedKing) ?? Math.min(cars.length - 1, k);
      }
      used.add(ci);
      chosen.push({ carIdx: ci, car: cars[ci] || { n: 'Авто #' + (k + 1), hp: 110, w: 1100, drive: 'rwd', g: 5 }, spec: sp });
    }
    return chosen;
  }

  function renderPrologueCanvas(now) {
    if (!PROLOGUE.active) return;
    PROLOGUE.raf = requestAnimationFrame(renderPrologueCanvas);
    const cv = document.getElementById('proCv');
    if (!cv) return;
    const w = cv.clientWidth || window.innerWidth;
    const h = cv.clientHeight || Math.round(window.innerHeight * 0.56);
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
      cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
    }
    const x = cv.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);

    const t = (now - PROLOGUE.animT0) / 1000;
    const slide = PROLOGUE.slideIdx;
    const flY = h * 0.72;
    const camPan = slide === 0 ? Math.sin(t * 0.45) * 6 : (slide === 1 ? Math.min(18, t * 14) : 22);

    // 1. Комната в однокомнатной квартире (2.5D перспектива + дождь за окном)
    const wg = x.createLinearGradient(0, 0, 0, flY);
    wg.addColorStop(0, '#0d111b'); wg.addColorStop(1, '#1b2030');
    x.fillStyle = wg; x.fillRect(0, 0, w, flY);

    // Перспективные боковые стены
    x.fillStyle = 'rgba(0,0,0,0.34)';
    x.beginPath(); x.moveTo(0, 0); x.lineTo(w * 0.12 - camPan * 0.3, h * 0.10); x.lineTo(w * 0.12 - camPan * 0.3, flY); x.lineTo(0, h); x.closePath(); x.fill();
    x.beginPath(); x.moveTo(w, 0); x.lineTo(w * 0.88 - camPan * 0.3, h * 0.10); x.lineTo(w * 0.88 - camPan * 0.3, flY); x.lineTo(w, h); x.closePath(); x.fill();

    // Окно с дождливым рассветом и городским силуэтом (параллакс)
    const wx = w * 0.18 - camPan * 0.4, wy = h * 0.15, ww = w * 0.38, wh = h * 0.36;
    const sky = x.createLinearGradient(wx, wy, wx, wy + wh);
    sky.addColorStop(0, '#0f1c33'); sky.addColorStop(1, '#2b3e5e');
    x.fillStyle = sky; x.fillRect(wx, wy, ww, wh);
    x.fillStyle = '#0d1424';
    for (let i = 0; i < 6; i++) {
      const bx = wx + i * (ww / 6), bh = wh * (0.28 + ((i * 23) % 5) * 0.11);
      x.fillRect(bx, wy + wh - bh, ww / 6 - 1.5, bh);
    }
    // Струйки дождя по стеклу
    x.strokeStyle = 'rgba(175,212,248,0.38)'; x.lineWidth = 1;
    for (let r = 0; r < 14; r++) {
      const rx = wx + ((r * 29) % Math.max(20, ww));
      const ry = wy + ((t * 58 + r * 37) % Math.max(20, wh));
      x.beginPath(); x.moveTo(rx, ry); x.lineTo(rx - 2, ry + 8); x.stroke();
    }
    x.strokeStyle = '#333e56'; x.lineWidth = 2.4; x.strokeRect(wx, wy, ww, wh);
    x.beginPath(); x.moveTo(wx + ww * 0.5, wy); x.lineTo(wx + ww * 0.5, wy + wh); x.stroke();

    // Пол в перспективе
    const fg = x.createLinearGradient(0, flY, 0, h);
    fg.addColorStop(0, '#18151a'); fg.addColorStop(1, '#0a0c12');
    x.fillStyle = fg; x.fillRect(0, flY, w, h - flY);
    x.fillStyle = 'rgba(255,255,255,0.06)'; x.fillRect(0, flY, w, 1.5);

    // Мягкий косой луч света из окна
    const ray = x.createLinearGradient(wx, wy + wh, wx + ww * 1.2, h);
    ray.addColorStop(0, 'rgba(160,198,242,0.16)'); ray.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = ray;
    x.beginPath(); x.moveTo(wx, wy + wh); x.lineTo(wx + ww, wy + wh); x.lineTo(wx + ww * 1.4, h); x.lineTo(wx + ww * 0.2, h); x.closePath(); x.fill();

    // Кровать игрока слева
    const bedX = w * 0.12 - camPan * 0.7, bedY = flY - 30, bedW = w * 0.34;
    x.fillStyle = '#282022'; x.fillRect(bedX, bedY, bedW, 30);
    x.fillStyle = '#3b455e'; x.fillRect(bedX + 6, bedY + 5, bedW - 12, 16);
    x.fillStyle = '#cfd6e4'; x.fillRect(bedX + 6, bedY - 4, bedW * 0.26, 10);

    // Прикроватная тумба + тёплая лампа
    const lampX = bedX + bedW + 12;
    x.fillStyle = '#2b221e'; x.fillRect(lampX, flY - 22, 24, 22);
    const lg = x.createRadialGradient(lampX + 12, flY - 32, 2, lampX + 12, flY - 32, 48);
    lg.addColorStop(0, 'rgba(242,190,105,0.34)'); lg.addColorStop(1, 'rgba(0,0,0,0)');
    x.fillStyle = lg; x.beginPath(); x.arc(lampX + 12, flY - 32, 48, 0, Math.PI * 2); x.fill();
    x.fillStyle = '#e8ba60'; x.fillRect(lampX + 6, flY - 36, 12, 9);

    // Игрок просыпается (слайд 0 — садится на кровати, слайды 1–2 — уже стоит)
    const wakeF = slide === 0 ? Math.min(1, t / 1.4) : 1;
    const pX = slide === 0 ? (bedX + bedW * 0.36) : (bedX + bedW * 0.78);
    const pY = slide === 0 ? (bedY + 4) : flY;
    x.save();
    x.fillStyle = 'rgba(0,0,0,0.4)'; x.beginPath(); x.ellipse(pX, pY + 2, 14, 4, 0, 0, Math.PI * 2); x.fill();
    const torsoH = 22 + wakeF * 18;
    x.fillStyle = '#c8d2e4'; x.fillRect(pX - 8, pY - torsoH - (slide > 0 ? 22 : 0), 16, torsoH);
    if (slide > 0) { x.fillStyle = '#1c2436'; x.fillRect(pX - 7, pY - 22, 6, 22); x.fillRect(pX + 1, pY - 22, 6, 22); }
    x.fillStyle = '#e0c0a0'; x.beginPath(); x.arc(pX, pY - torsoH - (slide > 0 ? 30 : 8), 8, 0, Math.PI * 2); x.fill();
    x.restore();

    // Дверь справа + появление Саньки (кента) на слайдах 1 и 2
    const doorX = w * 0.72 - camPan * 0.6, doorY = h * 0.22, doorW = w * 0.16, doorH = flY - doorY;
    const doorOpen = slide >= 1 ? Math.min(1, t / 0.7) : 0;
    x.fillStyle = '#090b12'; x.fillRect(doorX, doorY, doorW, doorH);
    if (doorOpen > 0.05) {
      const hg = x.createLinearGradient(doorX, doorY, doorX + doorW, doorY + doorH);
      hg.addColorStop(0, 'rgba(240,185,95,0.34)'); hg.addColorStop(1, 'rgba(240,185,95,0.06)');
      x.fillStyle = hg; x.fillRect(doorX, doorY, doorW * doorOpen, doorH);
    }
    x.fillStyle = '#292220'; x.fillRect(doorX + doorW * doorOpen, doorY, doorW * (1 - doorOpen), doorH);
    x.strokeStyle = '#d99a38'; x.lineWidth = 1.8; x.strokeRect(doorX, doorY, doorW, doorH);

    if (slide >= 1) {
      const walkF = slide === 1 ? Math.min(1, t / 1.1) : 1;
      const fx = doorX + doorW * 0.4 - walkF * (w * 0.14);
      const bob = walkF < 1 ? Math.sin(t * 11) * 3 : 0;
      x.fillStyle = 'rgba(0,0,0,0.44)'; x.beginPath(); x.ellipse(fx, flY + 3, 15, 4.5, 0, 0, Math.PI * 2); x.fill();
      // Худи кента + кепка
      x.fillStyle = '#9e2634'; x.fillRect(fx - 9, flY - 52 + bob, 18, 30);
      x.fillStyle = '#181e2c'; x.fillRect(fx - 7, flY - 22, 6, 22); x.fillRect(fx + 1, flY - 22, 6, 22);
      x.fillStyle = '#e0c0a0'; x.beginPath(); x.arc(fx, flY - 60 + bob, 8.5, 0, Math.PI * 2); x.fill();
      x.fillStyle = '#222836'; x.fillRect(fx - 9, flY - 69 + bob, 18, 4);
      // Ключи в руке на слайде 2
      if (slide >= 2) {
        const keyY = flY - 46 - Math.abs(Math.sin(t * 4.5)) * 12;
        x.fillStyle = '#f2c96b'; x.beginPath(); x.arc(fx - 15, keyY, 3.5, 0, Math.PI * 2); x.fill();
      }
    }
  }

  function startPrologue(isReplay = false) {
    ensurePhoneDom(); ensureExpState();
    PROLOGUE.active = true;
    PROLOGUE.slideIdx = 0;
    PROLOGUE.animT0 = performance.now();
    PROLOGUE.replayMode = !!isReplay;
    window.__ND_UG_OPEN = true;
    window.NDMap?.setActive?.(false);

    let ov = document.getElementById('proOv');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'proOv';
      ov.className = 'pro-ov';
      ov.innerHTML = `
        <div class="pro-stage"><canvas id="proCv"></canvas></div>
        <div class="pro-dialog-panel">
          <div class="pro-speaker-row">
            <span class="pro-speaker" id="proSpeaker">Ты</span>
            <span class="ph-badge prog" id="proStep">1 / 3</span>
          </div>
          <div class="pro-text" id="proText"></div>
          <div class="ph-grid2">
            <button class="ph-btn" id="proSkip">Пропустить</button>
            <button class="ph-btn amb" id="proNext">Далее ▸</button>
          </div>
        </div>`;
      document.body.appendChild(ov);
    }
    ov.classList.remove('hidden');
    updatePrologueSlide();
    cancelAnimationFrame(PROLOGUE.raf);
    PROLOGUE.raf = requestAnimationFrame(renderPrologueCanvas);

    ov.querySelector('#proSkip').onclick = () => {
      closePrologueOverlay();
      if (PROLOGUE.replayMode) { switchPhoneTab('home', true); return; }
      openStarterPicker();
    };
    ov.querySelector('#proNext').onclick = () => {
      window.NDAudio?.init?.();
      window.NDAudio?.beep?.(520, 0.04, 'triangle', 0.04);
      const slides = getExp().PROLOGUE?.introSlides || [];
      if (PROLOGUE.slideIdx < slides.length - 1) {
        PROLOGUE.slideIdx++;
        PROLOGUE.animT0 = performance.now();
        updatePrologueSlide();
      } else {
        closePrologueOverlay();
        startPrologueRace();
      }
    };
  }

  function updatePrologueSlide() {
    const slides = getExp().PROLOGUE?.introSlides || [];
    const cur = slides[PROLOGUE.slideIdx] || slides[0] || { speaker: 'Санька', text: 'Погнали на первую уличную гонку!' };
    const spEl = document.getElementById('proSpeaker');
    const stEl = document.getElementById('proStep');
    const txEl = document.getElementById('proText');
    const nxEl = document.getElementById('proNext');
    if (spEl) spEl.textContent = cur.speaker;
    if (stEl) stEl.textContent = `${PROLOGUE.slideIdx + 1} / ${slides.length}`;
    if (txEl) txEl.textContent = cur.text;
    if (nxEl) nxEl.textContent = PROLOGUE.slideIdx >= slides.length - 1 ? '🏁 На уличную гонку!' : 'Далее ▸';
  }

  function closePrologueOverlay() {
    PROLOGUE.active = false;
    cancelAnimationFrame(PROLOGUE.raf);
    window.__ND_UG_OPEN = false;
    document.getElementById('proOv')?.classList.add('hidden');
  }

  function startPrologueRace() {
    const ND = getND(); if (!ND) return;
    switchPhoneTab('map', true);
    const rv = { name: 'Местный с района', avatar: '🧢', style: 'launch', styleLabel: 'Уличный', pre: 'Покажи, что умеешь на тачке Саньки!', win: 'Огонь старт! Санька не соврал про тебя.', lose: 'Жми газ на зелёный и переключай в зелёной зоне!' };
    launchTrackedRace({
      tag: 'prologue_race',
      tier: 'street',
      rivalObj: rv,
      dk: 0,
      name: 'Уличный старт (Пролог)',
      hpMul: 0.84,
      prize: 8000,
      dist: 402
    });
  }

  function openStarterPicker() {
    const ND = getND(); if (!ND) return;
    const choices = resolveThreeStarterCars();
    window.__ND_UG_OPEN = true;
    window.NDMap?.setActive?.(false);

    let ov = document.getElementById('proPickOv');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'proPickOv';
      ov.className = 'pro-pick-ov';
      document.body.appendChild(ov);
    }
    ov.classList.remove('hidden');

    const winLine = getExp().PROLOGUE?.winDialogue?.[0]?.text || 'Красавчик! Выбирай свою первую тачку — загоняем в гараж твоей однушки!';
    ov.innerHTML = `
      <div class="pro-pick-head">
        <h2>🔑 Выбери первую машину</h2>
        <div class="ph-mut" style="margin-top:4px"><b style="color:#f5d896">Санька:</b> «${winLine}»</div>
      </div>
      <div class="pro-pick-scroll" id="proPickList">
        ${choices.map(({ carIdx, car, spec }) => {
          const src = car.src || ('cars/car_' + String(carIdx + 1).padStart(2, '0') + '.webp');
          const pi = Math.round(((car.hp || 110) / Math.max(600, car.w || 1100)) * 1000);
          return `<div class="pro-car-card">
            <div class="ph-row">
              <div><b>${car.n}</b><div class="ph-mut" style="font-size:10px;color:#d99a38">${spec.title}</div></div>
              <span class="ph-badge ok">БЕСПЛАТНО</span>
            </div>
            <div class="pro-car-thumb"><img src="${src}" alt="${car.n}"></div>
            <div class="pro-stats">
              <div><span>МОЩНОСТЬ</span><b>${car.hp || 110} л.с.</b></div>
              <div><span>ВЕС</span><b>${car.w || 1100} кг</b></div>
              <div><span>ПРИВОД</span><b>${String(car.drive || 'rwd').toUpperCase()}</b></div>
              <div><span>КПП / PI</span><b>${car.g || 5}MT · ${pi}</b></div>
            </div>
            <div class="ph-mut">${car.desc || spec.tagline}</div>
            <button class="ph-btn go" data-pickcar="${carIdx}">Выбрать в гараж квартиры ✓</button>
          </div>`;
        }).join('')}
      </div>`;

    ov.querySelector('#proPickList').onclick = e => {
      const b = e.target.closest('[data-pickcar]');
      if (!b) return;
      const ci = Number(b.dataset.pickcar);
      const E = ensureExpState();
      ND.S.o[ci] = 1;
      ND.S.cur = ci;
      if ((ND.S.cash || 0) < 3500) ND.S.cash = 3500;
      if (E) {
        E.prologueDone = true;
        E.home.atHome = true;
        E.home.atWorkshop = false;
        E.home.currentId = E.home.currentId || 'apt_1';
      }
      ND.save();
      ov.classList.add('hidden');
      window.__ND_UG_OPEN = false;
      window.NDAudio?.beep?.(920, 0.2, 'triangle', 0.09);
      PHONE.homeSub = 'overview';
      switchPhoneTab('home', true);
      ND.ui?.();
      ND.say(`${getCars()[ci]?.n || 'МАШИНА'} ПРИПАРКОВАНА В ГАРАЖЕ ТВОЕЙ КВАРТИРЫ!`, 2.8);
    };
  }


  // =========================================================================
  // 8C. РАСШИРЕННЫЙ СЮЖЕТ: 5 ГЛАВ, КОМИКС-ДИАЛОГИ, 2.5D-РОЛИКИ И 5 БОССОВ
  // =========================================================================
  const STORY_RT = {
    pending: null,       // { kind: 'warmup' | 'boss', chapterId, bossId }
    cutsceneRunning: false
  };

  function getStoryChapters() { return getExp().STORY_CHAPTERS || []; }
  function getBossList() { return getExp().BOSSES_EXT || []; }
  function getBossById(id) { return getBossList().find(b => b.id === id) || getBossList()[0]; }

  function resolveBossCarIndex(boss) {
    const cars = getCars();
    if (!cars.length) return 0;
    if (boss?.carMatchRe) {
      const idx = cars.findIndex(c => c && !c.isSpeedKing && (boss.carMatchRe.test(c.n || '') || boss.carMatchRe.test(c.id || '')));
      if (idx >= 0) return idx;
    }
    return Math.min(cars.length - 1, Math.max(0, (boss?.chapterId || 0) * 5 + 3));
  }

  // Процедурный 2.5D-спрайт / портрет каждого босса и персонажа (уникальный внешний вид + фон района)
  function drawStoryPortrait(canvas, who, mood = 'calm', wide = false) {
    if (!canvas) return;
    const w = canvas.clientWidth || (wide ? 360 : 56);
    const h = canvas.clientHeight || (wide ? 210 : 56);
    const dpr = Math.min(1.5, window.devicePixelRatio || 1);
    if (canvas.width !== Math.round(w * dpr) || canvas.height !== Math.round(h * dpr)) {
      canvas.width = Math.round(w * dpr);
      canvas.height = Math.round(h * dpr);
    }
    const x = canvas.getContext('2d');
    x.setTransform(dpr, 0, 0, dpr, 0, 0);

    const presets = {
      sanka:        { bg1: '#151926', bg2: '#2c1e26', acc: '#d99a38', coat: '#9e2634', inner: '#1c2232', skin: '#e2c2a2', hair: '#231d1b', hat: 'cap',    shades: false, scar: false, beard: false },
      player:       { bg1: '#111824', bg2: '#222d42', acc: '#4a8fd6', coat: '#263248', inner: '#cfd7e6', skin: '#e4c5a5', hair: '#1a1e28', hat: 'none',   shades: false, scar: false, beard: false },
      kira:         { bg1: '#141926', bg2: '#233245', acc: '#52a5e0', coat: '#243a4d', inner: '#d99a38', skin: '#ebd0b8', hair: '#3b242c', hat: 'phones', shades: false, scar: false, beard: false },
      boss_korshun: { bg1: '#1c1512', bg2: '#382518', acc: '#d99a38', coat: '#221c1a', inner: '#d99a38', skin: '#d8b494', hair: '#1d1917', hat: 'none',   shades: 'gold', scar: false, beard: false, chain: true },
      boss_valera:  { bg1: '#1b1114', bg2: '#3a1a22', acc: '#c93446', coat: '#2c2224', inner: '#8a232e', skin: '#d5ae8c', hair: '#1b1615', hat: 'bandana',shades: false, scar: false, beard: true, sparks: true },
      boss_moryak:  { bg1: '#0e1726', bg2: '#1d324d', acc: '#4a90d9', coat: '#192638', inner: '#cfd8e8', skin: '#d9b595', hair: '#2c313b', hat: 'naval',  shades: false, scar: true,  beard: true, rain: true },
      boss_sneg:    { bg1: '#111d2c', bg2: '#2c4159', acc: '#8cc4ff', coat: '#cfd9e8', inner: '#1f2b3d', skin: '#ead0bc', hair: '#dce5f2', hat: 'goggles',shades: false, scar: false, beard: false, snow: true },
      boss_voron:   { bg1: '#120b12', bg2: '#2e131e', acc: '#b83242', coat: '#11131a', inner: '#b83242', skin: '#dfc0a5', hair: '#111216', hat: 'crown',  shades: 'dark', scar: true,  beard: false }
    };
    const p = presets[who] || presets.sanka;

    // 1. 2.5D фон локации за персонажем
    const bg = x.createLinearGradient(0, 0, w, h);
    bg.addColorStop(0, p.bg1); bg.addColorStop(1, p.bg2);
    x.fillStyle = bg; x.fillRect(0, 0, w, h);

    // Комикс-диагональные лучи и силуэты города/цеха сзади
    x.save();
    x.fillStyle = 'rgba(255,255,255,0.035)';
    for (let i = -1; i < 6; i++) {
      x.beginPath();
      x.moveTo(i * (w * 0.24), 0);
      x.lineTo(i * (w * 0.24) + w * 0.10, 0);
      x.lineTo(i * (w * 0.24) - w * 0.06, h);
      x.lineTo(i * (w * 0.24) - w * 0.16, h);
      x.closePath(); x.fill();
    }
    if (wide) {
      x.fillStyle = 'rgba(8,10,16,0.52)';
      for (let i = 0; i < 9; i++) {
        const bw = w / 9 + 2, bh = h * (0.24 + ((i * 31) % 5) * 0.09);
        x.fillRect(i * (w / 9), h - bh, bw - 3, bh);
      }
      // Мягкая подсветка контрового света за спиной
      const rim = x.createRadialGradient(w * 0.5, h * 0.45, 10, w * 0.5, h * 0.48, Math.max(w, h) * 0.52);
      rim.addColorStop(0, p.acc + '44'); rim.addColorStop(1, 'rgba(0,0,0,0)');
      x.fillStyle = rim; x.fillRect(0, 0, w, h);
    }
    x.restore();

    // 2. Рисуем стилизованного персонажа (по центру, с масштабированием под квадрат или широкий кадр)
    const cx = w * 0.5;
    const sc = Math.min(w, h) / 140;
    const baseY = h * 0.98;

    x.save();
    x.translate(cx, baseY);
    x.scale(sc, sc);

    // Плечи / куртка + высокий воротник
    x.fillStyle = p.coat;
    x.beginPath();
    x.moveTo(-58, 6);
    x.quadraticCurveTo(-52, -46, -24, -54);
    x.lineTo(24, -54);
    x.quadraticCurveTo(52, -46, 58, 6);
    x.closePath();
    x.fill();
    x.strokeStyle = 'rgba(0,0,0,0.45)'; x.lineWidth = 2.4; x.stroke();

    // Воротник / футболка / подкладка
    x.fillStyle = p.inner;
    x.beginPath();
    x.moveTo(-18, -54); x.lineTo(0, -24); x.lineTo(18, -54); x.closePath(); x.fill();

    // Золотая цепь (Коршун) или высокий воротник (Ворон)
    if (p.chain) {
      x.strokeStyle = '#f2c96b'; x.lineWidth = 3.2;
      x.beginPath(); x.arc(0, -48, 17, 0.25, Math.PI - 0.25); x.stroke();
    }
    if (who === 'boss_voron') {
      x.fillStyle = '#b83242';
      x.beginPath(); x.moveTo(-26, -54); x.lineTo(-16, -74); x.lineTo(-12, -52); x.closePath(); x.fill();
      x.beginPath(); x.moveTo(26, -54); x.lineTo(16, -74); x.lineTo(12, -52); x.closePath(); x.fill();
    }
    if (who === 'boss_sneg') {
      // Меховой воротник парки
      x.fillStyle = '#e8eff8';
      x.beginPath(); x.ellipse(0, -52, 30, 10, 0, 0, Math.PI * 2); x.fill();
    }
    if (p.hat === 'phones') {
      // Наушники на шее у Киры
      x.fillStyle = '#1b2333';
      x.beginPath(); x.arc(-18, -50, 7, 0, Math.PI * 2); x.arc(18, -50, 7, 0, Math.PI * 2); x.fill();
      x.strokeStyle = '#52a5e0'; x.lineWidth = 2;
      x.beginPath(); x.arc(-18, -50, 5, 0, Math.PI * 2); x.arc(18, -50, 5, 0, Math.PI * 2); x.stroke();
    }

    // Шея и голова
    x.fillStyle = p.skin;
    x.fillRect(-10, -68, 20, 18);
    x.beginPath(); x.ellipse(0, -86, 23, 27, 0, 0, Math.PI * 2); x.fill();
    x.strokeStyle = 'rgba(0,0,0,0.32)'; x.lineWidth = 2; x.stroke();

    // Волосы / причёска
    x.fillStyle = p.hair;
    x.beginPath();
    x.arc(0, -92, 23.5, Math.PI * 1.02, Math.PI * 1.98);
    x.lineTo(22, -84); x.quadraticCurveTo(0, -98, -22, -84);
    x.closePath(); x.fill();

    // Головной убор / аксессуары
    if (p.hat === 'cap') {
      x.fillStyle = '#202636';
      x.beginPath(); x.arc(0, -96, 24, Math.PI, 0); x.fill();
      x.fillStyle = '#b83242'; x.fillRect(-24, -99, 54, 6);
    } else if (p.hat === 'bandana') {
      x.fillStyle = '#9e2634'; x.fillRect(-24, -104, 48, 10);
      x.fillStyle = '#e8edf7'; x.fillRect(-18, -100, 36, 2);
    } else if (p.hat === 'naval') {
      x.fillStyle = '#142033'; x.fillRect(-26, -113, 52, 14);
      x.fillStyle = '#0a0f18'; x.fillRect(-25, -100, 50, 5);
      x.fillStyle = '#f2c96b'; x.beginPath(); x.arc(0, -106, 4, 0, Math.PI * 2); x.fill();
    } else if (p.hat === 'goggles') {
      x.fillStyle = '#182233'; x.fillRect(-23, -107, 46, 11);
      x.fillStyle = '#79c2ff'; x.fillRect(-19, -105, 16, 7); x.fillRect(3, -105, 16, 7);
    } else if (p.hat === 'crown') {
      // Эмблема Синдиката над головой Ворона
      x.fillStyle = '#d99a38';
      x.beginPath(); x.moveTo(-14, -114); x.lineTo(-10, -125); x.lineTo(0, -118); x.lineTo(10, -125); x.lineTo(14, -114); x.closePath(); x.fill();
    }

    // Брови и глаза / очки
    if (p.shades) {
      x.fillStyle = p.shades === 'gold' ? '#1c1812' : '#0b0d14';
      x.strokeStyle = p.shades === 'gold' ? '#f2c96b' : '#b83242'; x.lineWidth = 1.8;
      x.beginPath(); x.rect(-19, -92, 16, 9); x.rect(3, -92, 16, 9); x.fill(); x.stroke();
      x.beginPath(); x.moveTo(-3, -88); x.lineTo(3, -88); x.stroke();
    } else {
      x.fillStyle = '#161a24';
      x.beginPath(); x.arc(-9, -86, 2.6, 0, Math.PI * 2); x.arc(9, -86, 2.6, 0, Math.PI * 2); x.fill();
      x.strokeStyle = p.hair; x.lineWidth = 2.4;
      const tilt = mood === 'tense' ? 3 : (mood === 'win' ? -2 : 0);
      x.beginPath();
      x.moveTo(-16, -93 - tilt); x.lineTo(-4, -92 + tilt);
      x.moveTo(4, -92 + tilt); x.lineTo(16, -93 - tilt);
      x.stroke();
    }

    // Шрам и борода
    if (p.scar) {
      x.strokeStyle = '#9e3842'; x.lineWidth = 1.6;
      x.beginPath(); x.moveTo(11, -93); x.lineTo(15, -76); x.stroke();
    }
    if (p.beard) {
      x.fillStyle = p.hair;
      x.beginPath(); x.arc(0, -75, 18, 0.15, Math.PI - 0.15); x.fill();
    }

    // Рот (выражение лица)
    x.strokeStyle = '#5c3832'; x.lineWidth = 2.2;
    x.beginPath();
    if (mood === 'win' || mood === 'hype') {
      x.arc(0, -74, 7, 0.15, Math.PI - 0.15);
    } else if (mood === 'tense') {
      x.moveTo(-7, -70); x.lineTo(7, -72);
    } else {
      x.moveTo(-6, -71); x.quadraticCurveTo(0, -68, 6, -71);
    }
    x.stroke();
    x.restore();

    // Погодные/атмосферные акценты поверх портрета
    if (p.sparks) {
      x.fillStyle = '#f5c25b';
      for (let i = 0; i < 9; i++) x.fillRect((i * 41) % w, (i * 29 + 12) % h, 2.2, 2.2);
    }
    if (p.rain) {
      x.strokeStyle = 'rgba(150,200,248,0.34)'; x.lineWidth = 1.2;
      for (let i = 0; i < 14; i++) {
        const rx = (i * 33) % w, ry = (i * 27) % h;
        x.beginPath(); x.moveTo(rx, ry); x.lineTo(rx - 4, ry + 12); x.stroke();
      }
    }
    if (p.snow) {
      x.fillStyle = 'rgba(235,246,255,0.65)';
      for (let i = 0; i < 14; i++) {
        x.beginPath(); x.arc((i * 37) % w, (i * 23) % h, 1.8, 0, Math.PI * 2); x.fill();
      }
    }
  }

  // Комикс-диалог между персонажами (Ты, Санька, Кира, Боссы)
  function openStoryComic(title, lines, onDone) {
    if (!Array.isArray(lines) || !lines.length) { onDone?.(); return; }
    window.__ND_UG_OPEN = true;
    window.NDMap?.setActive?.(false);

    let ov = document.getElementById('ndComicOv');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'ndComicOv';
      ov.className = 'cm-ov';
      document.body.appendChild(ov);
    }
    ov.classList.remove('hidden');

    let idx = 0;
    const renderLine = () => {
      const ln = lines[idx];
      const isRight = ln.side === 'right';
      ov.innerHTML = `
        <div class="cm-banner">
          <b>📖 ${title}</b>
          <span class="ph-badge prog">${idx + 1} / ${lines.length}</span>
        </div>
        <div class="cm-panels">
          <div class="cm-frame">
            <canvas id="cmPortCv"></canvas>
            <div class="cm-badge ${isRight ? 'right' : ''}">${ln.name}</div>
          </div>
          <div class="cm-bubble ${isRight ? 'right' : ''}">«${ln.text}»</div>
        </div>
        <div class="cm-foot">
          <button class="ph-btn" id="cmSkip">Пропустить</button>
          <button class="ph-btn amb" id="cmNext">${idx >= lines.length - 1 ? 'Продолжить ▸' : 'Дальше ▸'}</button>
        </div>`;
      requestAnimationFrame(() => drawStoryPortrait(document.getElementById('cmPortCv'), ln.who, ln.mood || 'calm', true));

      ov.querySelector('#cmSkip').onclick = () => {
        ov.classList.add('hidden');
        window.__ND_UG_OPEN = false;
        onDone?.();
      };
      ov.querySelector('#cmNext').onclick = () => {
        window.NDAudio?.beep?.(510, 0.04, 'triangle', 0.04);
        if (idx < lines.length - 1) {
          idx++;
          renderLine();
        } else {
          ov.classList.add('hidden');
          window.__ND_UG_OPEN = false;
          onDone?.();
        }
      };
    };
    renderLine();
  }

  // Короткий 2.5D-ролик между заездами (параллакс трассы, фары, погода, выезд босса)
  function playStoryCutscene(cutCfg, onDone) {
    if (!cutCfg || STORY_RT.cutsceneRunning) { onDone?.(); return; }
    STORY_RT.cutsceneRunning = true;
    window.__ND_UG_OPEN = true;
    window.NDMap?.setActive?.(false);

    let ov = document.getElementById('ndStoryCutOv');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'ndStoryCutOv';
      ov.className = 'ph-anim-ov';
      ov.innerHTML = `<canvas id="ndStoryCutCv"></canvas>
        <div class="ph-anim-cap" id="ndStoryCutCap"></div>
        <button class="ph-anim-skip" id="ndStoryCutSkip">Пропустить ▸</button>`;
      document.body.appendChild(ov);
    }
    ov.classList.remove('hidden');
    const cv = document.getElementById('ndStoryCutCv');
    const cap = document.getElementById('ndStoryCutCap');
    cap.innerHTML = `<b style="color:${cutCfg.accent || '#f5d896'};display:block;font-size:10px;margin-bottom:3px">${cutCfg.title || 'СЮЖЕТ'}</b>${cutCfg.caption || ''}`;

    let aborted = false;
    const finish = () => {
      if (aborted) return;
      aborted = true;
      STORY_RT.cutsceneRunning = false;
      ov.classList.add('hidden');
      window.__ND_UG_OPEN = false;
      onDone?.();
    };
    document.getElementById('ndStoryCutSkip').onclick = finish;

    const t0 = performance.now();
    const dur = 2650;
    const accent = cutCfg.accent || '#d99a38';
    const biome = cutCfg.biome || 'city';

    function frame(now) {
      if (aborted) return;
      const p = Math.min(1, (now - t0) / dur);
      const w = window.innerWidth, h = window.innerHeight;
      const dpr = Math.min(1.5, window.devicePixelRatio || 1);
      if (cv.width !== Math.round(w * dpr) || cv.height !== Math.round(h * dpr)) {
        cv.width = Math.round(w * dpr); cv.height = Math.round(h * dpr);
      }
      const x = cv.getContext('2d');
      x.setTransform(dpr, 0, 0, dpr, 0, 0);

      const hor = h * 0.52;
      const sky = x.createLinearGradient(0, 0, 0, hor);
      sky.addColorStop(0, '#070a12');
      sky.addColorStop(1, biome === 'mountain' ? '#1c2c42' : (biome === 'ind' ? '#24151a' : '#182136'));
      x.fillStyle = sky; x.fillRect(0, 0, w, hor);

      // Параллакс зданий / гор / кранов
      const shift = p * 160;
      x.fillStyle = '#0e1320';
      for (let i = -1; i < 9; i++) {
        const bx = i * 74 - (shift * 0.5 % 74);
        const bh = biome === 'mountain' ? (70 + Math.abs(Math.sin(i * 1.4)) * 75) : (55 + ((i * 41) & 63));
        if (biome === 'mountain') {
          x.beginPath(); x.moveTo(bx - 20, hor); x.lineTo(bx + 35, hor - bh); x.lineTo(bx + 90, hor); x.closePath(); x.fill();
        } else {
          x.fillRect(bx, hor - bh, 60, bh);
        }
      }

      // Дорога в перспективе
      const rd = x.createLinearGradient(0, hor, 0, h);
      rd.addColorStop(0, '#1d2332'); rd.addColorStop(1, '#0b0e16');
      x.fillStyle = rd; x.fillRect(0, hor, w, h - hor);
      x.strokeStyle = accent; x.lineWidth = 2;
      x.setLineDash([28, 20]); x.lineDashOffset = shift * 3.2;
      x.beginPath(); x.moveTo(0, h * 0.72); x.lineTo(w, h * 0.72); x.stroke();
      x.setLineDash([]);

      // Две машины выкатываются на линию старта (игрок и босс)
      const ease = 1 - Math.pow(1 - p, 2.5);
      const drawShowCar = (cx2, cy2, col, scale) => {
        const cw = 132 * scale, ch = 46 * scale;
        x.fillStyle = 'rgba(0,0,0,0.58)';
        x.beginPath(); x.ellipse(cx2 + cw * 0.5, cy2 + 5, cw * 0.48, 9 * scale, 0, 0, Math.PI * 2); x.fill();
        // Луч фар
        const hl = x.createLinearGradient(cx2 + cw, cy2 - ch * 0.3, cx2 + cw + 140 * scale, cy2 - ch * 0.3);
        hl.addColorStop(0, 'rgba(255,236,184,0.34)'); hl.addColorStop(1, 'rgba(255,236,184,0)');
        x.fillStyle = hl;
        x.beginPath(); x.moveTo(cx2 + cw, cy2 - ch * 0.38); x.lineTo(cx2 + cw + 140 * scale, cy2 - ch * 0.85); x.lineTo(cx2 + cw + 140 * scale, cy2 + 12); x.lineTo(cx2 + cw, cy2 - ch * 0.12); x.closePath(); x.fill();
        // Силуэт купе
        x.fillStyle = col;
        x.beginPath();
        x.moveTo(cx2 + 6, cy2 - 8);
        x.lineTo(cx2 + 22, cy2 - ch * 0.72);
        x.lineTo(cx2 + cw * 0.56, cy2 - ch * 0.92);
        x.lineTo(cx2 + cw * 0.86, cy2 - ch * 0.48);
        x.lineTo(cx2 + cw, cy2 - 8);
        x.closePath(); x.fill();
        x.fillStyle = '#0c1018';
        x.beginPath(); x.arc(cx2 + cw * 0.24, cy2 - 6, 13 * scale, 0, Math.PI * 2); x.arc(cx2 + cw * 0.78, cy2 - 6, 13 * scale, 0, Math.PI * 2); x.fill();
        x.strokeStyle = '#9aa6bd'; x.lineWidth = 2;
        x.beginPath(); x.arc(cx2 + cw * 0.24, cy2 - 6, 7 * scale, 0, Math.PI * 2); x.arc(cx2 + cw * 0.78, cy2 - 6, 7 * scale, 0, Math.PI * 2); x.stroke();
      };

      drawShowCar(-140 + ease * (w * 0.34 + 140), h * 0.67, accent, 0.86);
      drawShowCar(-170 + ease * (w * 0.26 + 170), h * 0.78, '#4a8fd6', 1.0);

      // Дождь / снег / искры по биому
      if (biome === 'docks') {
        x.strokeStyle = 'rgba(165,205,245,0.38)'; x.lineWidth = 1.2;
        for (let k = 0; k < 28; k++) {
          const rx = ((k * 43 + now * 0.14) % w), ry = ((k * 31 + now * 0.45) % h);
          x.beginPath(); x.moveTo(rx, ry); x.lineTo(rx - 4, ry + 13); x.stroke();
        }
      } else if (biome === 'mountain') {
        x.fillStyle = 'rgba(235,246,255,0.68)';
        for (let k = 0; k < 30; k++) {
          x.beginPath(); x.arc((k * 47 + now * 0.05) % w, (k * 29 + now * 0.11) % h, 2, 0, Math.PI * 2); x.fill();
        }
      }

      // Киношные полосы сверху/снизу
      x.fillStyle = '#05070c'; x.fillRect(0, 0, w, h * 0.08); x.fillRect(0, h * 0.90, w, h * 0.10);

      if (p >= 1) { finish(); return; }
      requestAnimationFrame(frame);
    }
    requestAnimationFrame(frame);
  }

  // Экран знакомства с боссом (уникальный спрайт, механика, награда, вызов)
  function openBossIntro(bossId) {
    const ND = getND(), E = ensureExpState(); if (!ND || !E) return;
    const boss = getBossById(bossId);
    if (!boss) return;
    const bossCarIdx = resolveBossCarIndex(boss);
    const bossCar = getCars()[bossCarIdx] || { n: 'Спец-болид' };
    const defeated = !!E.story.bossDone[boss.id];

    window.__ND_UG_OPEN = true;
    window.NDMap?.setActive?.(false);

    let ov = document.getElementById('ndBossIntroOv');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'ndBossIntroOv';
      ov.className = 'bi-ov';
      document.body.appendChild(ov);
    }
    ov.classList.remove('hidden');

    const caseNames = ['Уличный кейс ×1', 'Кейс Порта ×1', 'Про-кейс Элиты ×1'];
    ov.innerHTML = `
      <div class="bi-hero" style="border-bottom-color:${boss.accent}">
        <canvas id="biPortCv"></canvas>
        <div class="bi-hero-title">
          <h2>👑 ${boss.name}</h2>
          <div class="sub">${boss.title} · ${getDist(boss.dk).n} · ${boss.dist}м${boss.wet ? ' · ДОЖДЬ' : ''}</div>
        </div>
      </div>
      <div class="bi-body">
        <div class="ph-card" style="border-color:${boss.accent}">
          <div class="ph-row"><b>Машина босса: ${bossCar.n}</b><span class="ph-badge crim">БОСС</span></div>
          <div class="ph-mut" style="font-style:italic;color:#e8edf7">«${boss.intro}»</div>
        </div>

        <div class="bi-mech" style="border-color:${boss.accent}">
          <b style="font-size:11px;color:#f5d896">⚡ Особая механика: ${boss.mechanicName || 'Элитный стиль'}</b>
          <div class="ph-mut" style="color:#dbe4f5">${boss.mechanicDesc}</div>
          <div class="ph-mut" style="color:#8cc4ff;font-size:10.5px">💡 Совет: ${boss.tip || 'Следи за тахометром и используй Овербуст вовремя.'}</div>
        </div>

        <div class="ph-card state-ok">
          <div class="ph-row"><b>Особая награда за победу</b><span class="ph-badge ${defeated ? 'done' : 'ok'}">${defeated ? 'ПОЛУЧЕНО' : 'ПЕРВАЯ ПОБЕДА'}</span></div>
          <div class="bi-rew">
            <span>💵 ${ND.fmt$(boss.rewardCash, true)}</span>
            <span>★ +${boss.rewardRep} реп.</span>
            <span>📦 ${caseNames[boss.rewardCase] || 'Кейс ×1'}</span>
            <span>🪪 Номер [${boss.rewardPlate?.txt || 'BOSS'}]</span>
            <span>🏅 ${boss.rewardTag}</span>
          </div>
        </div>

        <div class="ph-grid2">
          <button class="ph-btn" id="biBack">Назад</button>
          <button class="ph-btn crim" id="biFight">🏁 ВЫЗВАТЬ БОССА</button>
        </div>
      </div>`;

    requestAnimationFrame(() => drawStoryPortrait(document.getElementById('biPortCv'), boss.id, 'tense', true));

    ov.querySelector('#biBack').onclick = () => {
      ov.classList.add('hidden');
      window.__ND_UG_OPEN = false;
      openStoryHub();
    };
    ov.querySelector('#biFight').onclick = () => {
      ov.classList.add('hidden');
      window.__ND_UG_OPEN = false;
      launchBossBattle(boss.id);
    };
  }

  function launchWarmupRace(chapterId) {
    const ND = getND(); if (!ND) return;
    const ch = getStoryChapters().find(c => c.id === chapterId);
    if (!ch) return;
    STORY_RT.pending = { kind: 'warmup', chapterId: ch.id, bossId: ch.bossId };
    switchPhoneTab('map', true);
    launchTrackedRace({
      tag: 'story_warmup',
      tier: ch.id >= 3 ? 'pro' : 'street',
      rivalObj: ch.warmupRival,
      dk: ch.dk,
      name: ch.warmupName || 'Сюжетный заезд',
      hpMul: ch.warmupHpMul || 0.96,
      prize: ch.warmupPrize || 20000,
      dist: 402
    });
  }

  function launchBossBattle(bossId) {
    const ND = getND(); if (!ND) return;
    const boss = getBossById(bossId);
    if (!boss) return;
    const bossCarIdx = resolveBossCarIndex(boss);
    STORY_RT.pending = { kind: 'boss', chapterId: boss.chapterId, bossId: boss.id };
    switchPhoneTab('map', true);
    window.NDExpCore?.setActiveBoss?.(boss);
    const s = ND.stats(ND.S.cur);
    const bossCar = getCars()[bossCarIdx] || { w: 1350 };
    const oppHp = Math.max(120, Math.round((s.pi * (boss.hpMul || 1.03) * 1.12 * (bossCar.w || 1350)) / 1000));
    ND.startRace(null, {
      boss: 1,
      name: boss.name,
      car: bossCarIdx,
      oppCol: boss.carCol ?? 2,
      oppExt: boss.carExt || {},
      oppPlate: boss.rewardPlate || null,
      hp: oppHp,
      prize: boss.rewardCash,
      dist: boss.dist || 402,
      wet: boss.wet || 0,
      dk: boss.dk || 0
    });
  }

  function startChapterFlow(chapterId) {
    const E = ensureExpState(); if (!E) return;
    const ch = getStoryChapters().find(c => c.id === chapterId);
    if (!ch) return;
    closeStoryHub();
    if (!E.story.warmupDone[ch.id]) {
      openStoryComic(ch.title, ch.comicIntro, () => launchWarmupRace(ch.id));
    } else {
      openStoryComic(ch.title, ch.comicPreBoss, () => openBossIntro(ch.bossId));
    }
  }

  // Хаб глав сюжета и боссов
  function openStoryHub() {
    ensurePhoneDom();
    const ND = getND(), E = ensureExpState(); if (!ND || !E) return;
    window.__ND_UG_OPEN = true;
    window.NDMap?.setActive?.(false);

    let ov = document.getElementById('ndStoryOv');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'ndStoryOv';
      ov.className = 'st-ov';
      document.body.appendChild(ov);
    }
    ov.classList.remove('hidden');

    const chs = getStoryChapters();
    const curIdx = Math.min(chs.length - 1, E.story.chapter || 0);
    const doneCnt = chs.filter(c => E.story.bossDone[c.bossId]).length;

    ov.innerHTML = `
      <div class="st-top">
        <div>
          <h2>👑 Сюжет и Боссы (${doneCnt}/${chs.length})</h2>
          <div class="ph-mut ph-mono" style="font-size:9.5px">Главы · Комиксы · 2.5D-ролики · Особые механики</div>
        </div>
        <button class="ph-btn crim" id="stClose" style="min-height:44px;padding:0 12px">Закрыть ✕</button>
      </div>
      <div class="st-scroll" id="stList">
        ${chs.map(ch => {
          const boss = getBossById(ch.bossId);
          const unlocked = ch.id <= (E.story.chapter || 0);
          const warmDone = !!E.story.warmupDone[ch.id];
          const bossDone = !!E.story.bossDone[ch.bossId];
          const cls = bossDone ? 'done' : (ch.id === curIdx ? 'cur' : (unlocked ? '' : 'lock'));
          const badge = bossDone
            ? '<span class="ph-badge ok">ПРОЙДЕНО ✓</span>'
            : (!unlocked
              ? '<span class="ph-badge lock">ЗАБЛОКИРОВАНО</span>'
              : (warmDone ? '<span class="ph-badge crim">БОСС ЖДЁТ</span>' : '<span class="ph-badge prog">АКТИВНО</span>'));
          return `<div class="st-ch-card ${cls}">
            <div class="st-ch-head">
              <div class="st-mini-port" style="border-color:${boss?.accent || '#35415c'}"><canvas data-port="${boss?.id || 'sanka'}"></canvas></div>
              <div style="flex:1;min-width:0">
                <div class="ph-row"><b style="font-size:12.5px">${ch.title}</b>${badge}</div>
                <div class="ph-mut" style="margin-top:3px">${ch.summary}</div>
                <div class="ph-mut ph-mono" style="font-size:9.5px;color:#f2c96b;margin-top:3px">Босс: ${boss?.name} · ${boss?.mechanicName || ''}</div>
              </div>
            </div>
            <div class="ph-grid2">
              <button class="ph-btn ${bossDone ? 'go' : (warmDone ? 'crim' : 'amb')}" data-stact="${warmDone ? 'boss' : 'chapter'}" data-ch="${ch.id}" data-boss="${ch.bossId}" ${unlocked ? '' : 'disabled'}>
                ${!unlocked ? '🔒 Пройди прошлую' : (bossDone ? '👑 Реванш с боссом' : (warmDone ? '👑 Экран босса ▸' : '🎬 Начать главу ▸'))}
              </button>
              <button class="ph-btn" data-stact="comic" data-ch="${ch.id}" ${unlocked ? '' : 'disabled'}>📖 Комикс главы</button>
            </div>
          </div>`;
        }).join('')}
      </div>`;

    requestAnimationFrame(() => {
      ov.querySelectorAll('canvas[data-port]').forEach(cEl => drawStoryPortrait(cEl, cEl.dataset.port, 'calm', false));
    });

    ov.querySelector('#stClose').onclick = closeStoryHub;
    ov.querySelector('#stList').onclick = e => {
      const b = e.target.closest('[data-stact]');
      if (!b || b.disabled) return;
      window.NDAudio?.init?.();
      const chId = Number(b.dataset.ch);
      const act = b.dataset.stact;
      if (act === 'chapter') startChapterFlow(chId);
      else if (act === 'boss') { closeStoryHub(); openBossIntro(b.dataset.boss); }
      else if (act === 'comic') {
        const ch = getStoryChapters().find(c => c.id === chId);
        if (ch) { closeStoryHub(); openStoryComic(ch.title, [...(ch.comicIntro || []), ...(ch.comicPreBoss || [])], () => openStoryHub()); }
      }
    };
  }

  function closeStoryHub() {
    document.getElementById('ndStoryOv')?.classList.add('hidden');
    window.__ND_UG_OPEN = false;
    const ND = getND();
    if (ND?.RT?.mode === 'map' && !ND.RT.garOpen && PHONE.activeTab === 'map') window.NDMap?.setActive?.(true);
    updatePhoneVisibility();
  }

  let lastStoryHandledRes = null;
  function onStoryRaceFinish() {
    const ND = getND(); if (!ND || !ND.RT?.res || ND.RT.res === lastStoryHandledRes) return;
    if (!STORY_RT.pending) return;
    lastStoryHandledRes = ND.RT.res;
    const res = ND.RT.res;
    const sp = STORY_RT.pending;
    STORY_RT.pending = null;

    const E = ensureExpState();
    const ch = getStoryChapters().find(c => c.id === sp.chapterId);
    const boss = getBossById(sp.bossId);
    if (!ch || !boss || !E) return;

    if (sp.kind === 'warmup') {
      if (res.win) {
        E.story.warmupDone[ch.id] = 1;
        ND.save();
        setTimeout(() => {
          playStoryCutscene(ch.cutscene, () => {
            openStoryComic(ch.title, ch.comicPreBoss, () => openBossIntro(boss.id));
          });
        }, 700);
      } else {
        setTimeout(() => {
          openAuxModal('Санька (Кент)', `
            <div class="ph-mut">«Ничего, разогрев для того и нужен! Подкрути передачи или загляни в мастерскую — и снова на линию.»</div>
            <div class="ph-grid2">
              <button class="ph-btn go" data-aux="st_retry_warm" data-ch="${ch.id}">🏁 Повторить заезд</button>
              <button class="ph-btn" data-aux="st_open_hub">К главам</button>
            </div>
          `, true);
        }, 700);
      }
      return;
    }

    if (sp.kind === 'boss') {
      if (res.win) {
        const firstWin = !E.story.bossDone[boss.id];
        E.story.bossDone[boss.id] = 1;
        if ((E.story.chapter || 0) <= ch.id && ch.id + 1 < getStoryChapters().length) {
          E.story.chapter = ch.id + 1;
        }
        let rewardText = '';
        if (firstWin) {
          ND.S.rep = (ND.S.rep || 0) + (boss.rewardRep || 50);
          if (!Array.isArray(ND.S.cases)) ND.S.cases = [0, 0, 0];
          const cid = Math.max(0, Math.min(2, Number(boss.rewardCase) || 0));
          ND.S.cases[cid] = (ND.S.cases[cid] || 0) + 1;
          if (boss.rewardPlate) {
            E.trophyPlates.unshift({ ...boss.rewardPlate, fromNick: boss.name });
          }
          addLegend(boss.dk, 'boss', `${ND.S.nick} победил босса «${boss.name}» и получил ${boss.rewardTag}!`);
          rewardText = `Получено: ★+${boss.rewardRep} реп., Кейс ×1, трофейный номер [${boss.rewardPlate?.txt || 'BOSS'}] и титул «${boss.rewardTag}»!`;
        } else {
          rewardText = `Повторная победа над «${boss.name}»! Приз зачислен на баланс.`;
        }
        ND.save();
        setTimeout(() => {
          openStoryComic(`ПОБЕДА · ${boss.name}`, ch.comicWin, () => {
            openAuxModal(`🏆 ${boss.rewardTag}`, `
              <div class="ph-card state-ok">
                <b>Босс «${boss.name}» повержен!</b>
                <div class="ph-mut">${rewardText}</div>
              </div>
              <div class="ph-grid2">
                <button class="ph-btn amb" data-aux="st_open_hub">👑 К следующей главе</button>
                <button class="ph-btn go" data-aux="st_go_home">🏠 Домой</button>
              </div>
            `, true);
          });
        }, 700);
      } else {
        setTimeout(() => {
          openStoryComic(`ПОРАЖЕНИЕ · ${boss.name}`, [
            { who: boss.id, name: boss.name, side: 'right', mood: 'tense', text: boss.onLose || 'Слабовато для этой лиги.' },
            { who: 'sanka', name: 'Санька (Кент)', side: 'left', mood: 'calm', text: `Держись, брат! Совет против его фишки: ${boss.tip || 'подкрути коробку и береги Овербуст.'}` }
          ], () => openBossIntro(boss.id));
        }, 700);
      }
    }
  }

  let lastHandledRes = null;
  function checkFinish() {
    onStoryRaceFinish();
    const ND = getND(); if (!ND || !ND.RT?.res || ND.RT.res === lastHandledRes) return;
    lastHandledRes = ND.RT.res;
    const res = ND.RT.res, E = ensureExpState(), S = ND.S;
    if (res.win && (res.pr || 0) >= 25000 && Math.random() < 0.5) {
      const L = 'АВЕКМНОРСТУХ', rL = () => L[Math.floor(Math.random() * L.length)];
      E.trophyPlates.unshift({ txt: rL() + (100 + Math.floor(Math.random() * 899)) + rL() + rL(), reg: '777', fromNick: ND.RT.R?.nm || 'Соперник' });
    }
    if (!pendingSpecial) { ND.save(); return; }
    const sp = pendingSpecial; pendingSpecial = null;

    if (sp.tag === 'prologue_race') {
      if (res.win) {
        setTimeout(() => openStarterPicker(), 650);
      } else {
        setTimeout(() => {
          openAuxModal('Санька (Кент)', `
            <div class="ph-mut">«Ничего страшного, брат! С первого раза бывает. Следи за зелёной зоной тахометра и жми газ ровно на зелёный — давай ещё раз!»</div>
            <div class="ph-grid2">
              <button class="ph-btn go" data-ha="pro_retry">🏁 Повторить заезд</button>
              <button class="ph-btn" data-ha="pro_skip_pick">К выбору авто</button>
            </div>
          `, true);
        }, 650);
      }
      ND.save();
      return;
    }

    const rec = window.NDExpCore?.getLastGhost?.() || { samples: [], finishT: 0 };
    const runTime = +(Math.max(2.2, Number(res.my) || Number(rec.finishT) || 12.5)).toFixed(3);
    const beatGhost = sp.tag === 'king_empty'
      ? (!res.forfeit && runTime > 1 && runTime < 60)
      : (sp.tag === 'king_take' && (res.win || (sp.holderTime > 0 && runTime < sp.holderTime)));

    if ((sp.tag === 'king_empty' || sp.tag === 'king_take' || sp.tag === 'king') && beatGhost) {
      const myHp = ND.stats(S.cur).hp, q = ND.st(S.cur);
      const tgUserId = window.Telegram?.WebApp?.initDataUnsafe?.user?.id || '';
      window.NDWsSend?.({
        t: 'terr_claim', dk: sp.dk, time: runTime, hp: myHp, car: S.cur, col: q.c || 0, ext: q.ext || {}, ghost: rec.samples,
        profile: { tgId: tgUserId ? String(tgUserId) : undefined, nick: S.nick, clan: S.clan?.tag || '', clanCol: S.clan?.col || '#9e2634', car: S.cur, hp: myHp }
      });
      GLOBAL.territories[sp.dk] = {
        dk: sp.dk, ownerNick: S.nick, ownerClan: S.clan?.tag || '', ownerClanCol: S.clan?.col || '#9e2634',
        hp: myHp, bestTime: runTime, car: S.cur, col: q.c || 0, ext: q.ext || {}, ghost: rec.samples, hasGhost: rec.samples.length >= 2, capturedAt: Date.now()
      };
      try { localStorage.setItem(TERR_CACHE_KEY, JSON.stringify(GLOBAL.territories)); } catch {}
      addLegend(sp.dk, 'king', `${S.nick} захватил ${getDist(sp.dk).n} (${runTime.toFixed(2)}с · запись сохранена)!`);
      ND.say(`РАЙОН ${getDist(sp.dk).n.toUpperCase()} ТВОЙ (${runTime.toFixed(2)}с)!`, 2.8);
    } else if (sp.tag === 'king_take') {
      ND.say(`НЕ ОБОГНАЛ ЗАПИСЬ ${sp.holderNick || 'ВЛАДЕЛЬЦА'}!`, 2.4);
    } else if (sp.tag === 'tourney' && PHONE.tourney) {
      if (res.win) { if (PHONE.tourney.round >= PHONE.tourney.rounds) { ND.say('ЧЕМПИОН ТУРНИРА!', 2.4); PHONE.tourney = null; } else PHONE.tourney.round++; }
      else PHONE.tourney = null;
    }
    ND.save();
  }

  function install() {
    const ND = getND();
    if (!ND) { setTimeout(install, 120); return; }
    if (ND._expHubInstalled) return;
    ND._expHubInstalled = true;

    injectStyles();
    ensureExpState();
    ensurePhoneDom();
    bindServerSync();
    syncOfflineLeaderboard();
    updatePhoneVisibility();
    setTimeout(requestGlobalSync, 750);

    // Для нового игрока автоматически запускаем 2.5D-пролог в однушке; для остальных — приложение «Дом»
    const E = ensureExpState();
    const isFreshPlayer = !E?.prologueDone && (ND.S.w || 0) === 0 && (ND.S.jobs || 0) === 0 && Object.keys(ND.S.o || {}).filter(k => ND.S.o[k]).length <= 1;
    if (isFreshPlayer && ND.RT?.mode === 'map' && !ND.RT?.garOpen) {
      setTimeout(() => startPrologue(false), 260);
    } else if (E?.home?.atHome && ND.RT?.mode === 'map' && !ND.RT?.garOpen) {
      switchPhoneTab('home', true);
    }

    new MutationObserver(() => updatePhoneVisibility()).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    const sb = document.getElementById('sheetBody');
    if (sb) new MutationObserver(() => decorateActiveSheet()).observe(sb, { childList: true });
    const rp = document.getElementById('racePanel');
    if (rp) new MutationObserver(() => checkFinish()).observe(rp, { childList: true });

    setInterval(() => { if (!UG.open) { syncOfflineLeaderboard(); updatePhoneVisibility(); } }, 12000);
    setInterval(() => { pushMyClanToServer(); }, 20000);

    window.NDHub = {
      open: tab => switchPhoneTab(tab === 'tourney' ? 'browser' : (tab === 'streets' ? 'orders' : (tab || 'home'))),
      close: () => switchPhoneTab('map', true),
      openPhoneApp: switchPhoneTab,
      openUnderground,
      closeUnderground,
      openGarageFromHome,
      openWorkshopFlow,
      playExitHomeAnim,
      getHomeState,
      onRaceFinishCheck: checkFinish,
      startPrologue,
      openStarterPicker
    };
    window.NDPrologue = { start: startPrologue, pickStarter: openStarterPicker };
    window.NDStory = { open: openStoryHub, close: closeStoryHub, startChapter: startChapterFlow, openBossIntro, launchBoss: launchBossBattle, onRaceFinishCheck: onStoryRaceFinish, drawPortrait: drawStoryPortrait };
  }

  install();
})();
