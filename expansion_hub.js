(() => {
  'use strict';

  const TERR_CACHE_KEY = 'nd_global_terr_cache_v1';
  const CLAN_CACHE_KEY = 'nd_global_clan_cache_v1';
  const HOUSES_CACHE_KEY = 'nd_district_houses_v1';
  const DM_CACHE_KEY = 'nd_phone_dm_v2';
  const LB_CACHE_KEY = 'nd_offline_lb_cache_v2';

  const STATE = {
    open: false,
    unlocked: false,
    activeApp: '',          // '' | 'browser' | 'contacts' | 'clans' | 'garage' | 'home' | 'showroom' | 'auction'
    browserTab: 'fav',      // 'fav' | 'cases' | 'illegal'
    clansTab: 'top',        // 'top' | 'rooms' | 'my'
    showroomFilter: 'all',  // 'all' | 'low' | 'mid' | 'top'
    garageView: 'cars',     // 'cars' | 'reserve'
    contactSub: null,       // null | { view: 'chat' | 'profile', target }
    rooms: [],
    roomDraft: { kind: 'city', mode: 'free', bet: 0, maxPlayers: 4 },
    caseSpinning: false,
    selectedCaseId: 0,
    lastCaseReward: null,
    auctionLots: [],
    notifications: [],
    handPhoneMounted: false // В Части 2 квартира в 2.5D перехватит запуск телефона прямо из руки
  };

  const GLOBAL = { territories: {}, clans: [], houses: {} };
  let DM_LOG = {};

  try { GLOBAL.territories = JSON.parse(localStorage.getItem(TERR_CACHE_KEY) || '{}') || {}; } catch {}
  try { GLOBAL.clans = JSON.parse(localStorage.getItem(CLAN_CACHE_KEY) || '[]') || []; } catch {}
  try { GLOBAL.houses = JSON.parse(localStorage.getItem(HOUSES_CACHE_KEY) || '{}') || {}; } catch {}
  try { DM_LOG = JSON.parse(localStorage.getItem(DM_CACHE_KEY) || '{}') || {}; } catch {}

  const THUMB_CLEAN_CACHE = new Map();
  const THUMB_CLEAN_PENDING = new Set();

  function getND() { return window.ND; }
  function getExp() { return window.NDData?.EXP || {}; }
  function getCars() { return window.NDData?.CARS || []; }
  function getHomeDef(id) { return window.NDData?.getHomeById?.(id) || (getExp().HOMES || [])[0]; }
  function getDist(dk) {
    const list = window.NDData?.DIST || [];
    const idx = Math.max(0, Math.min(Math.max(0, list.length - 1), Number(dk) || 0));
    return list[idx] || { n: 'Центр' };
  }
  function fmtCash(v) {
    const ND = getND();
    if (ND?.fmt$) return ND.fmt$(v, v >= 1e7);
    return '$' + Math.round(Number(v) || 0).toLocaleString('ru-RU');
  }
  function escHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function carImgSrc(ci) {
    const c = getCars()[ci];
    return c?.src || ('cars/car_' + String(ci + 1).padStart(2, '0') + '.webp');
  }

  // =========================================================================
  // 1. ВЕКТОРНЫЕ ИКОНКИ (ЕДИНЫЙ СТИЛЬ, СТРОГО 0 ЭМОДЗИ)
  // =========================================================================
  const SVG_DEFS = `
  <svg width="0" height="0" style="position:absolute;pointer-events:none" aria-hidden="true"><defs>
    <symbol id="ph-i-browser" viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><polygon points="15.5,8.5 13.6,13.6 8.5,15.5 10.4,10.4"/></symbol>
    <symbol id="ph-i-contacts" viewBox="0 0 24 24"><circle cx="12" cy="8" r="3.6"/><path d="M5 20c1.2-4 4.1-6 7-6s5.8 2 7 6"/></symbol>
    <symbol id="ph-i-clans" viewBox="0 0 24 24"><path d="M12 3l7 3v5c0 4.8-3 8.2-7 10-4-1.8-7-5.2-7-10V6l7-3z"/></symbol>
    <symbol id="ph-i-garage" viewBox="0 0 24 24"><path d="M4 16v-4l2.2-5h11.6L20 12v4z"/><path d="M4 16v2.5M20 16v2.5M7 12h10"/><circle cx="7.5" cy="15.5" r="1"/><circle cx="16.5" cy="15.5" r="1"/></symbol>
    <symbol id="ph-i-home" viewBox="0 0 24 24"><path d="M3.5 11.2L12 4l8.5 7.2"/><path d="M6 10v10h12V10"/><path d="M10 20v-5.5h4V20"/></symbol>
    <symbol id="ph-i-showroom" viewBox="0 0 24 24"><path d="M4 9l2-4h12l2 4v10a1 1 0 01-1 1H5a1 1 0 01-1-1V9z"/><path d="M4 9h16"/><path d="M9 13h6"/></symbol>
    <symbol id="ph-i-auction" viewBox="0 0 24 24"><path d="M14.5 5.5l4 4-6.5 6.5-4-4z"/><path d="M9.5 14.5L5 19"/><path d="M13 4l7 7"/><path d="M4 20h10"/></symbol>
    <symbol id="ph-i-case" viewBox="0 0 24 24"><path d="M4 8l8-4 8 4v9l-8 4-8-4V8z"/><path d="M4 8l8 4 8-4"/><path d="M12 12v9"/></symbol>
    <symbol id="ph-i-illegal" viewBox="0 0 24 24"><path d="M12 3a7 7 0 00-4 12.7V19h8v-3.3A7 7 0 0012 3z"/><path d="M10 19v2M14 19v2"/><circle cx="9.5" cy="11.5" r="1"/><circle cx="14.5" cy="11.5" r="1"/></symbol>
    <symbol id="ph-i-lock" viewBox="0 0 24 24"><rect x="5" y="11" width="14" height="9" rx="2"/><path d="M8 11V8a4 4 0 018 0v3"/></symbol>
    <symbol id="ph-i-back" viewBox="0 0 24 24"><path d="M15 6l-6 6 6 6"/></symbol>
    <symbol id="ph-i-signal" viewBox="0 0 24 24"><path d="M4 18v-3M9 18v-6M14 18v-9M19 18V6"/></symbol>
    <symbol id="ph-i-battery" viewBox="0 0 24 24"><rect x="3" y="7" width="16" height="10" rx="2"/><path d="M21 10v4"/><rect x="5.5" y="9.5" width="10" height="5" rx="1" fill="currentColor" stroke="none"/></symbol>
    <symbol id="ph-i-wrench" viewBox="0 0 24 24"><path d="M14.7 6.3a4 4 0 00-5.4 5.4L4 17v3h3l5.3-5.3a4 4 0 005.4-5.4l-2.3 2.3-2.5-2.5 1.8-2.8z"/></symbol>
    <symbol id="ph-i-send" viewBox="0 0 24 24"><path d="M4 12l16-7-4 14-4-5-8-2z"/></symbol>
    <symbol id="ph-i-refresh" viewBox="0 0 24 24"><path d="M20 12a8 8 0 11-2.3-5.6"/><path d="M20 4v5h-5"/></symbol>
    <symbol id="ph-i-phone" viewBox="0 0 24 24"><rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M10.5 18h3"/></symbol>
    <symbol id="ph-i-check" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></symbol>
    <symbol id="ph-i-star" viewBox="0 0 24 24"><polygon points="12,3.5 14.6,8.8 20.5,9.6 16.2,13.8 17.2,19.6 12,16.8 6.8,19.6 7.8,13.8 3.5,9.6 9.4,8.8"/></symbol>
  </defs></svg>`;

  function ico(name, cls = 'ph-svg') {
    return `<svg class="${cls}" aria-hidden="true"><use href="#ph-i-${name}"/></svg>`;
  }

  // =========================================================================
  // 2. ЕДИНЫЙ ВИЗУАЛЬНЫЙ ЯЗЫК ТЕЛЕФОНА (ТЁМНАЯ ПАЛИТРА, >=14px, КНОПКИ >=44px)
  // =========================================================================
  function injectStyles() {
    if (document.getElementById('ndPhoneOsCss')) return;
    const st = document.createElement('style');
    st.id = 'ndPhoneOsCss';
    st.textContent = `
      :root{
        --os-bg:#090c12;
        --os-elev:#111622;
        --os-card:#161c2a;
        --os-card2:#1b2335;
        --os-line:#273147;
        --os-fg:#f0f3fa;
        --os-mut:#95a0b5;
        --os-amber:#e5a443;
        --os-amber-bg:rgba(229,164,67,.14);
        --os-cyan:#4da3ff;
        --os-cyan-bg:rgba(77,163,255,.14);
        --os-red:#d13b4c;
        --os-red-bg:rgba(209,59,76,.15);
        --os-green:#3cc47c;
        --os-green-bg:rgba(60,196,124,.15);
        --os-r:12px;
        --os-font:"Inter",-apple-system,BlinkMacSystemFont,"SF Pro Text","Segoe UI",Roboto,sans-serif;
        --os-mono:"JetBrains Mono",ui-monospace,SFMono-Regular,Menlo,monospace;
      }

      /* СТРОГО: никаких нижних панелей, вкладок и лишних кнопок на сцене дома и на глобальной карте */
      body.nd-clean-hud #nav,
      body.nd-clean-hud #hubFab,
      body.nd-clean-hud #ndPhoneNav,
      body.nd-clean-hud #ndMapDock,
      body.nd-clean-hud #ndQuickRaceBtn{
        display:none!important;
      }

      /* Единственный компактный край телефона внизу экрана, пока не активен клик прямо по телефону в руке (Часть 2) */
      .nd-phone-edge{
        position:fixed;left:50%;bottom:calc(10px + env(safe-area-inset-bottom, 0px));
        transform:translateX(-50%);z-index:86;
        min-height:46px;padding:0 18px;border-radius:16px;
        background:rgba(14,18,28,.92);backdrop-filter:blur(14px);-webkit-backdrop-filter:blur(14px);
        border:1px solid rgba(229,164,67,.38);color:var(--os-fg);
        font:600 14px/1 var(--os-font);
        display:inline-flex;align-items:center;gap:9px;cursor:pointer;
        box-shadow:0 10px 28px rgba(0,0,0,.62),inset 0 1px 0 rgba(255,255,255,.12);
        transition:transform .16s ease,opacity .25s ease;
      }
      .nd-phone-edge:active{transform:translateX(-50%) scale(.96)}
      .nd-phone-edge.hidden{display:none!important}
      .nd-phone-edge .ph-svg{width:18px;height:18px;color:var(--os-amber)}
      .nd-phone-dot{width:8px;height:8px;border-radius:50%;background:var(--os-amber);box-shadow:0 0 8px var(--os-amber)}

      /* Полноэкранная оболочка телефона (раскрывается плавно, без руки поверх интерфейса) */
      .nd-phone-ov{
        position:fixed;inset:0;z-index:160;
        background:var(--os-bg);color:var(--os-fg);
        font:400 14px/1.4 var(--os-font);
        display:flex;flex-direction:column;overflow:hidden;
        transform:translate(-10%, 14%) scale(.08) rotate(-6deg);
        opacity:0;pointer-events:none;border-radius:46px;
        transition:transform .52s cubic-bezier(.2,.9,.2,1),opacity .28s ease,border-radius .48s ease;
        will-change:transform,opacity;
      }
      .nd-phone-ov.is-open{
        transform:none;opacity:1;pointer-events:auto;border-radius:0;
      }

      .ph-svg{
        width:22px;height:22px;stroke:currentColor;fill:none;
        stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0;
      }

      /* Статус-бар смартфона */
      .ph-status{
        position:relative;z-index:12;
        display:flex;align-items:center;justify-content:space-between;
        padding:calc(8px + env(safe-area-inset-top, 0px)) 18px 8px;
        font:600 13px/1 var(--os-mono);color:rgba(240,243,250,.92);
        flex-shrink:0;user-select:none;
      }
      .ph-status-right{display:flex;align-items:center;gap:8px}
      .ph-status-right .ph-svg{width:16px;height:16px}
      .ph-status-cash{
        padding:3px 8px;border-radius:7px;background:rgba(229,164,67,.16);
        border:1px solid rgba(229,164,67,.36);color:#f5d593;font-size:12px;
      }

      /* Экран блокировки со свайпом вверх */
      .ph-lock{
        position:absolute;inset:0;z-index:10;
        display:flex;flex-direction:column;align-items:center;
        padding:calc(68px + env(safe-area-inset-top, 0px)) 20px calc(26px + env(safe-area-inset-bottom, 0px));
        background:
          radial-gradient(110% 72% at 85% 6%, rgba(229,164,67,.18), transparent 58%),
          radial-gradient(95% 68% at 10% 92%, rgba(77,163,255,.18), transparent 58%),
          #080b13;
        transition:transform .48s cubic-bezier(.22,.88,.28,1),opacity .35s ease;
        touch-action:none;user-select:none;
      }
      .ph-lock.dragging{transition:none}
      .nd-phone-ov.is-unlocked .ph-lock{
        transform:translateY(-102%);opacity:0;pointer-events:none;
      }
      .ph-lock-time{font:200 72px/1 var(--os-font);letter-spacing:-2.5px;color:#f5f7fc}
      .ph-lock-date{margin-top:6px;font-size:15px;color:var(--os-mut);margin-bottom:26px}
      .ph-notifs{width:100%;max-width:420px;display:flex;flex-direction:column;gap:10px}
      .ph-notif{
        padding:13px 15px;border-radius:16px;
        background:rgba(24,31,47,.76);backdrop-filter:blur(16px);-webkit-backdrop-filter:blur(16px);
        border:1px solid rgba(255,255,255,.11);text-align:left;
      }
      .ph-notif-top{display:flex;align-items:center;justify-content:space-between;margin-bottom:4px}
      .ph-notif-top b{font-size:14px;color:var(--os-fg)}
      .ph-notif-top span{font:500 12px/1 var(--os-mono);color:var(--os-mut)}
      .ph-notif p{margin:0;font-size:14px;color:#cfd7e8;line-height:1.38}
      .ph-unlock-hint{
        margin-top:auto;padding:12px 22px;border-radius:14px;
        background:rgba(255,255,255,.06);border:1px solid rgba(255,255,255,.12);
        color:rgba(240,243,250,.85);font-size:14px;font-weight:500;cursor:pointer;
      }

      /* Рабочий стол телефона с сеткой приложений */
      .ph-home{
        position:relative;flex:1;display:flex;flex-direction:column;
        padding:18px 20px calc(44px + env(safe-area-inset-bottom, 0px));
        background:
          radial-gradient(95% 60% at 86% 8%, rgba(229,164,67,.14), transparent 55%),
          radial-gradient(90% 62% at 12% 88%, rgba(77,163,255,.15), transparent 58%),
          #090c14;
        overflow-y:auto;
      }
      .ph-home-meta{
        padding:14px 16px;border-radius:16px;margin-bottom:22px;
        background:rgba(22,28,42,.82);border:1px solid var(--os-line);
        display:flex;align-items:center;justify-content:space-between;gap:12px;
      }
      .ph-home-meta b{display:block;font-size:15px;color:var(--os-fg)}
      .ph-home-meta span{display:block;font-size:14px;color:var(--os-mut);margin-top:2px}
      .ph-app-grid{
        display:grid;grid-template-columns:repeat(3,1fr);gap:22px 12px;
        max-width:420px;width:100%;margin:0 auto;
      }
      .ph-app-tile{
        all:unset;box-sizing:border-box;cursor:pointer;
        display:flex;flex-direction:column;align-items:center;gap:8px;
        color:var(--os-fg);font-size:14px;font-weight:500;text-align:center;
        min-height:44px;transition:transform .14s ease;
      }
      .ph-app-tile:active{transform:scale(.93)}
      .ph-app-icon{
        width:64px;height:64px;border-radius:18px;
        display:grid;place-items:center;color:#f7f9fc;
        box-shadow:inset 0 1px 0 rgba(255,255,255,.28),0 10px 20px rgba(0,0,0,.48);
      }
      .ph-app-icon .ph-svg{width:28px;height:28px;stroke-width:1.85}
      .ic-browser{background:linear-gradient(145deg,#3f8ef2,#1f51a8)}
      .ic-contacts{background:linear-gradient(145deg,#35b874,#187a49)}
      .ic-clans{background:linear-gradient(145deg,#d64556,#8e1d2b)}
      .ic-garage{background:linear-gradient(145deg,#e5a443,#a86419)}
      .ic-home{background:linear-gradient(145deg,#7f66d8,#4b339e)}
      .ic-showroom{background:linear-gradient(145deg,#3b8da8,#1c546e)}
      .ic-auction{background:linear-gradient(145deg,#c97a36,#874514)}

      /* Окно активного приложения внутри телефона */
      .ph-app-view{
        position:absolute;inset:0;z-index:8;background:var(--os-bg);
        display:flex;flex-direction:column;overflow:hidden;
        padding-top:calc(38px + env(safe-area-inset-top, 0px));
        transform:translateY(102%);transition:transform .36s cubic-bezier(.2,.88,.25,1);
      }
      .ph-app-view.is-active{transform:none}
      .ph-app-hdr{
        display:flex;align-items:center;justify-content:space-between;gap:10px;
        padding:10px 16px 12px;background:var(--os-elev);border-bottom:1px solid var(--os-line);
        flex-shrink:0;
      }
      .ph-app-hdr-l{display:flex;align-items:center;gap:10px;min-width:0}
      .ph-app-hdr h2{margin:0;font-size:19px;font-weight:700;color:var(--os-fg);white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
      .ph-icon-btn{
        min-width:44px;min-height:44px;border-radius:var(--os-r);
        border:1px solid var(--os-line);background:var(--os-card);color:var(--os-fg);
        display:inline-grid;place-items:center;cursor:pointer;padding:0;flex-shrink:0;
      }
      .ph-icon-btn:active{transform:scale(.95);background:var(--os-card2)}

      .ph-app-scroll{
        flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;
        padding:14px 16px calc(58px + env(safe-area-inset-bottom, 0px));
        display:flex;flex-direction:column;gap:12px;
      }

      /* Единые карточки, бейджи, индикаторы и кнопки (минимум 14px и 44px высота) */
      .ph-sec{
        margin:4px 0 0;font:700 14px/1.2 var(--os-font);color:var(--os-amber);
        letter-spacing:.2px;
      }
      .ph-card{
        padding:14px;border-radius:14px;background:var(--os-card);
        border:1px solid var(--os-line);display:flex;flex-direction:column;gap:10px;
      }
      .ph-card.is-active{border-color:rgba(229,164,67,.6);background:linear-gradient(180deg,#1d2436,#151b29)}
      .ph-card.is-ok{border-color:rgba(60,196,124,.5)}
      .ph-card.is-locked{opacity:.78;border-color:#262e40}
      .ph-row{display:flex;align-items:center;justify-content:space-between;gap:10px}
      .ph-grid2{display:grid;grid-template-columns:repeat(2,1fr);gap:10px}
      .ph-grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:8px}
      .ph-txt{font-size:14px;color:var(--os-fg);line-height:1.4}
      .ph-mut{font-size:14px;color:var(--os-mut);line-height:1.4}
      .ph-mono{font-family:var(--os-mono)}

      .ph-pill{
        display:inline-flex;align-items:center;gap:5px;padding:4px 10px;border-radius:8px;
        font:600 13px/1.1 var(--os-mono);white-space:nowrap;
      }
      .ph-pill.ok{background:var(--os-green-bg);color:#7ee6ad;border:1px solid rgba(60,196,124,.42)}
      .ph-pill.amb{background:var(--os-amber-bg);color:#f6cf83;border:1px solid rgba(229,164,67,.46)}
      .ph-pill.red{background:var(--os-red-bg);color:#ff9ba6;border:1px solid rgba(209,59,76,.46)}
      .ph-pill.blu{background:var(--os-cyan-bg);color:#98ccff;border:1px solid rgba(77,163,255,.45)}
      .ph-pill.lock{background:rgba(120,132,158,.16);color:#a4b0c7;border:1px solid rgba(120,132,158,.35)}

      .ph-btn{
        min-height:46px;padding:10px 14px;border-radius:var(--os-r);
        border:1px solid var(--os-line);background:var(--os-card2);color:var(--os-fg);
        font:600 14px/1.2 var(--os-font);cursor:pointer;
        display:inline-flex;align-items:center;justify-content:center;gap:8px;
        text-align:center;transition:transform .1s ease,background .15s ease,border-color .15s ease;
      }
      .ph-btn:active{transform:scale(.97);background:#242f47}
      .ph-btn:disabled{opacity:.44;cursor:not-allowed;transform:none}
      .ph-btn.primary{background:var(--os-amber);border-color:#f2be6b;color:#140e05;font-weight:700}
      .ph-btn.primary:active{background:#cf9033}
      .ph-btn.good{background:#193d2b;border-color:var(--os-green);color:#cff8e2}
      .ph-btn.danger{background:#3a1821;border-color:var(--os-red);color:#ffd1d7}
      .ph-btn.info{background:#182e4a;border-color:var(--os-cyan);color:#d6ebff}
      .ph-btn .ph-svg{width:18px;height:18px}

      .ph-lock-note{
        display:flex;align-items:center;gap:8px;padding:10px 12px;border-radius:10px;
        background:rgba(148,160,184,.09);border:1px solid #2b354b;color:#b2bdd2;font-size:14px;
      }
      .ph-lock-note .ph-svg{width:17px;height:17px;color:var(--os-amber)}

      .ph-input{
        min-height:46px;padding:0 13px;border-radius:var(--os-r);
        background:#0d111b;border:1px solid var(--os-line);color:var(--os-fg);
        font:400 15px/1 var(--os-font);outline:none;width:100%;box-sizing:border-box;
      }
      .ph-input:focus{border-color:var(--os-amber)}

      .ph-meter{height:7px;border-radius:4px;background:#1e2639;overflow:hidden}
      .ph-meter>i{display:block;height:100%;border-radius:4px;background:linear-gradient(90deg,var(--os-amber),var(--os-red))}
      .ph-meter.cool>i{background:linear-gradient(90deg,#3b88e8,#5ed49a)}

      /* Safari-подобный Браузер */
      .ph-urlbar{
        display:flex;align-items:center;gap:8px;min-height:44px;padding:0 13px;
        border-radius:12px;background:#182032;border:1px solid var(--os-line);
        font:500 14px/1 var(--os-mono);color:#d4def2;
      }
      .ph-urlbar .ph-svg{width:15px;height:15px;color:var(--os-green)}
      .ph-btabs{display:flex;gap:8px;overflow-x:auto;padding-bottom:2px}
      .ph-btab{
        min-height:44px;padding:0 14px;border-radius:11px;border:1px solid var(--os-line);
        background:var(--os-card);color:var(--os-mut);font:600 14px/1 var(--os-font);
        white-space:nowrap;cursor:pointer;
      }
      .ph-btab.on{background:#21314d;border-color:var(--os-cyan);color:#e4f1ff}
      .ph-fav-grid{display:grid;grid-template-columns:1fr 1fr;gap:10px}
      .ph-fav-tile{
        all:unset;box-sizing:border-box;cursor:pointer;min-height:92px;
        padding:16px;border-radius:14px;background:var(--os-card);border:1px solid var(--os-line);
        display:flex;flex-direction:column;justify-content:space-between;gap:10px;
        font:600 15px/1.2 var(--os-font);color:var(--os-fg);
      }
      .ph-fav-tile:active{background:var(--os-card2);transform:scale(.98)}
      .ph-fav-tile .ph-svg{width:24px;height:24px;color:var(--os-amber)}

      /* Кейсер внутри Браузера (строго x1 с анимацией ленты) */
      .ph-reel-vp{
        position:relative;width:100%;height:118px;border-radius:12px;overflow:hidden;
        background:#0b0f18;border:1.5px solid var(--os-line);
      }
      .ph-reel-track{display:flex;align-items:center;gap:8px;height:100%;padding:0 10px;will-change:transform}
      .ph-reel-item{
        width:98px;height:94px;flex-shrink:0;border-radius:10px;padding:8px;box-sizing:border-box;
        background:#151b2a;border:1.5px solid #2b354d;display:flex;flex-direction:column;
        align-items:center;justify-content:center;text-align:center;gap:5px;
      }
      .ph-reel-item .ph-svg{width:22px;height:22px}
      .ph-reel-item b{font-size:12px;line-height:1.15;color:var(--os-fg)}
      .ph-reel-item span{font:600 11px/1 var(--os-mono)}
      .ph-reel-ptr{
        position:absolute;left:50%;top:0;bottom:0;width:3px;transform:translateX(-50%);
        background:var(--os-amber);box-shadow:0 0 12px rgba(229,164,67,.85);pointer-events:none;
      }

      /* Превью авто без белых подложек */
      .ph-car-stage{
        width:100%;height:126px;border-radius:12px;overflow:hidden;
        background:radial-gradient(85% 90% at 50% 65%,#222c42,#0d111b);
        border:1px solid #252f46;display:flex;align-items:center;justify-content:center;
      }
      .ph-car-stage img{max-width:88%;max-height:84%;object-fit:contain;background:transparent!important}
      .ph-specs{display:grid;grid-template-columns:repeat(4,1fr);gap:6px;text-align:center}
      .ph-specs>div{padding:7px 4px;border-radius:9px;background:#0e131e;border:1px solid #20293d}
      .ph-specs span{display:block;font-size:11px;color:var(--os-mut)}
      .ph-specs b{display:block;font:700 13px/1.2 var(--os-mono);color:var(--os-fg);margin-top:2px}

      /* Аватары контактов и сообщения */
      .ph-av{
        width:44px;height:44px;border-radius:50%;flex-shrink:0;position:relative;
        background:linear-gradient(145deg,#315c9e,#1d335c);border:1px solid rgba(255,255,255,.16);
        display:grid;place-items:center;font:700 15px/1 var(--os-mono);color:#eef3fc;
      }
      .ph-av.online::after{
        content:"";position:absolute;right:0;bottom:0;width:11px;height:11px;
        border-radius:50%;background:var(--os-green);border:2px solid var(--os-card);
      }
      .ph-av.racing::after{
        content:"";position:absolute;right:0;bottom:0;width:11px;height:11px;
        border-radius:50%;background:var(--os-amber);border:2px solid var(--os-card);
      }
      .ph-chat-log{
        display:flex;flex-direction:column;gap:8px;min-height:180px;max-height:320px;
        overflow-y:auto;padding:12px;border-radius:12px;background:#0c1019;border:1px solid var(--os-line);
      }
      .ph-msg{padding:9px 12px;border-radius:12px;font-size:14px;max-width:84%;line-height:1.35}
      .ph-msg.me{align-self:flex-end;background:#22395c;color:#f2f6ff}
      .ph-msg.them{align-self:flex-start;background:#192030;color:#d6deee}

      /* Нижняя полоска-жест Home Indicator (возврат на главный экран / закрытие телефона) */
      .ph-homebar{
        position:absolute;left:0;right:0;bottom:0;z-index:16;
        height:calc(36px + env(safe-area-inset-bottom, 0px));
        display:flex;align-items:flex-end;justify-content:center;
        padding-bottom:calc(10px + env(safe-area-inset-bottom, 0px));
        background:linear-gradient(180deg,transparent,rgba(9,12,18,.94) 55%);
        cursor:pointer;
      }
      .ph-homebar i{width:132px;height:5px;border-radius:3px;background:rgba(240,243,250,.78);display:block}
    `;
    document.head.appendChild(st);
  }

  // =========================================================================
  // 3. ОЧИСТКА БЕЛЫХ ПОДЛОЖЕК У КАСТОМНЫХ СПРАЙТОВ АВТО (В ГАРАЖЕ / САЛОНЕ / АУКЦИОНЕ)
  // =========================================================================
  function cleanWhiteBgDataUrl(src, cb) {
    if (!src || src.startsWith('data:')) return;
    if (THUMB_CLEAN_CACHE.has(src)) { cb(THUMB_CLEAN_CACHE.get(src)); return; }
    if (THUMB_CLEAN_PENDING.has(src)) return;
    THUMB_CLEAN_PENDING.add(src);
    const im = new Image();
    im.crossOrigin = 'anonymous';
    im.onload = () => {
      try {
        const w = 360, h = Math.max(48, Math.round(w * im.naturalHeight / im.naturalWidth));
        const cn = document.createElement('canvas'); cn.width = w; cn.height = h;
        const x = cn.getContext('2d', { willReadFrequently: true });
        x.drawImage(im, 0, 0, w, h);
        const img = x.getImageData(0, 0, w, h), d = img.data, total = w * h;
        const vis = new Uint8Array(total), q = new Int32Array(total);
        let hd = 0, tl = 0;
        const isW = p4 => d[p4 + 3] < 14 || (Math.min(d[p4], d[p4 + 1], d[p4 + 2]) > 200 && (Math.max(d[p4], d[p4 + 1], d[p4 + 2]) - Math.min(d[p4], d[p4 + 1], d[p4 + 2])) < 38);
        const push = i => { if (i >= 0 && i < total && !vis[i] && isW(i * 4)) { vis[i] = 1; q[tl++] = i; } };
        const bfs = () => { while (hd < tl) { const i = q[hd++], cx = i % w, cy = (i - cx) / w; if (cx > 0) push(i - 1); if (cx < w - 1) push(i + 1); if (cy > 0) push(i - w); if (cy < h - 1) push(i + w); } };
        for (let i = 0; i < w; i++) { push(i); push((h - 1) * w + i); }
        for (let j = 0; j < h; j++) { push(j * w); push(j * w + w - 1); }
        bfs();
        for (let i = 0; i < total; i++) if (vis[i]) d[i * 4 + 3] = 0;
        x.putImageData(img, 0, 0);
        const url = cn.toDataURL('image/png');
        THUMB_CLEAN_CACHE.set(src, url);
        THUMB_CLEAN_PENDING.delete(src);
        cb(url);
      } catch { THUMB_CLEAN_PENDING.delete(src); }
    };
    im.onerror = () => THUMB_CLEAN_PENDING.delete(src);
    im.src = src;
  }

  function scrubCarThumbsIn(root) {
    if (!root) return;
    root.querySelectorAll('img[data-car-thumb]').forEach(img => {
      const orig = img.getAttribute('data-car-thumb');
      if (!orig || !orig.includes('cars/custom/')) return;
      if (THUMB_CLEAN_CACHE.has(orig)) {
        img.src = THUMB_CLEAN_CACHE.get(orig);
      } else {
        cleanWhiteBgDataUrl(orig, url => {
          document.querySelectorAll(`img[data-car-thumb="${orig}"]`).forEach(el => { el.src = url; });
        });
      }
    });
  }

  // =========================================================================
  // 4. СОСТОЯНИЕ ИГРОКА, ДОМОВ, ГАРАЖА (СТРОГО parked <= capacity) И СИНХРОНИЗАЦИЯ
  // =========================================================================
  function ensureState() {
    const ND = getND();
    if (!ND || !ND.S) return null;
    const S = ND.S;
    if (!S.exp || typeof S.exp !== 'object') S.exp = {};
    const E = S.exp;
    if (!E.home || typeof E.home !== 'object') {
      E.home = { currentId: 'apt_1', owned: { apt_1: 1 }, extraSlots: {}, workshops: {}, atHome: true, atWorkshop: false, mapDk: 0, parkedCars: [] };
    }
    if (!E.home.owned) E.home.owned = { apt_1: 1 };
    E.home.owned.apt_1 = 1;
    if (!E.home.extraSlots) E.home.extraSlots = {};
    if (!E.home.workshops) E.home.workshops = {};

    const def = getHomeDef(E.home.currentId);
    if (def?.hasBuiltInWorkshop) E.home.workshops[def.id] = 1;
    S.garageTheme = def?.theme || 'box';

    const { parked, reserve, capacity } = window.NDData?.syncParkedCars
      ? window.NDData.syncParkedCars(S)
      : { parked: [S.cur || 0], reserve: [], capacity: def?.baseSlots || 2 };
    S.garSlots = capacity;

    // Синхронизируем подпольный форсаж +500 л.с.
    if (S.st && typeof S.st === 'object') {
      for (const k in S.st) {
        const q = S.st[k];
        if (q && q.u && q.ugBonusHp) {
          try { Object.defineProperty(q.u, '_ugBonusHp', { value: Number(q.ugBonusHp) || 0, writable: true, enumerable: false, configurable: true }); } catch {}
        }
      }
    }
    return { E, hm: E.home, def, parked, reserve, capacity, hasHomeWs: !!(def?.hasBuiltInWorkshop || E.home.workshops[def?.id]) };
  }

  function getHomeState() {
    const st = ensureState();
    if (!st) return { hm: { atHome: true, currentId: 'apt_1', owned: { apt_1: 1 }, mapDk: 0 }, def: getHomeDef('apt_1'), parked: [], reserve: [], capacity: 2, hasHomeWs: false };
    return st;
  }

  function getOwnedHomesList() {
    const { hm } = getHomeState();
    return Object.keys(hm.owned || {}).filter(id => hm.owned[id]).map(id => getHomeDef(id)).filter(Boolean);
  }

  function requestOnlineSync() {
    const ND = getND();
    if (ND?.S?.clan?.tag) {
      const cl = ND.S.clan;
      window.NDWsSend?.({ t: 'clan_sync', tag: cl.tag, name: cl.name || cl.tag, col: cl.col || '#b83242', bank: Number(cl.bank) || 0, rep: Number(cl.rep) || 0, lvl: Number(cl.lvl) || 1 });
    }
    window.NDWsSend?.({ t: 'clan_lb_req' });
    window.NDWsSend?.({ t: 'room_list' });
    window.NDWsSend?.({ t: 'terr_req' });
    window.NDWsSend?.({ t: 'houses_req' });
  }

  function bindWsSync() {
    window.NDWsOn?.(msg => {
      if (!msg || !msg.t) return;
      if (msg.t === '__ws_open') { setTimeout(requestOnlineSync, 350); return; }
      if (msg.t === 'room_list' && Array.isArray(msg.rooms)) {
        STATE.rooms = msg.rooms;
        if (STATE.open && STATE.activeApp === 'clans') renderActiveApp();
      } else if (msg.t === 'clan_lb' || msg.t === 'world' || msg.t === 'terr_sync') {
        if (Array.isArray(msg.clans)) {
          GLOBAL.clans = msg.clans;
          try { localStorage.setItem(CLAN_CACHE_KEY, JSON.stringify(GLOBAL.clans)); } catch {}
        }
        if (msg.territories) {
          GLOBAL.territories = msg.territories;
          try { localStorage.setItem(TERR_CACHE_KEY, JSON.stringify(GLOBAL.territories)); } catch {}
        }
        if (msg.houses && typeof msg.houses === 'object') {
          GLOBAL.houses = { ...GLOBAL.houses, ...msg.houses };
          try { localStorage.setItem(HOUSES_CACHE_KEY, JSON.stringify(GLOBAL.houses)); } catch {}
        }
        if (STATE.open && STATE.activeApp) renderActiveApp();
      } else if (msg.t === 'houses_sync' && msg.houses) {
        GLOBAL.houses = msg.houses;
        try { localStorage.setItem(HOUSES_CACHE_KEY, JSON.stringify(GLOBAL.houses)); } catch {}
        if (STATE.open && STATE.activeApp === 'home') renderActiveApp();
      }
    });
  }

  // =========================================================================
  // 5. АУКЦИОН (ОТДЕЛЬНОЕ ПРИЛОЖЕНИЕ С ЖИВЫМИ ЛОТАМИ)
  // =========================================================================
  function ensureAuctionLots() {
    const now = Date.now();
    if (STATE.auctionLots.length && STATE.auctionLots.some(l => l.endsAt > now)) return STATE.auctionLots;
    const cars = getCars();
    if (!cars.length) return [];
    const sellers = ['Виктор_Синдикат', 'Макс_Стрип', 'Кира_GT', 'Олег_Порт', 'Дэн_JDM'];
    const pool = cars.map((c, idx) => ({ c, idx })).filter(x => x.c && !x.c.isSpeedKing && (x.c.pr || 0) >= 12000);
    const chosen = [];
    for (let k = 0; k < Math.min(5, pool.length); k++) {
      const pick = pool[Math.floor(Math.random() * pool.length)];
      if (chosen.some(x => x.carIdx === pick.idx)) continue;
      const bonusHp = 25 + Math.floor(Math.random() * 140);
      const startBid = Math.round((pick.c.pr || 25000) * (0.72 + Math.random() * 0.16));
      chosen.push({
        id: 'lot_' + now + '_' + k,
        carIdx: pick.idx,
        seller: sellers[k % sellers.length],
        tuneNote: `+${bonusHp} л.с. · Stage ${1 + (k % 3)}`,
        bid: startBid,
        buyout: Math.round((pick.c.pr || 25000) * 1.12),
        myBid: false,
        endsAt: now + (120 + k * 55) * 1000
      });
    }
    STATE.auctionLots = chosen;
    return STATE.auctionLots;
  }

  // =========================================================================
  // 6. КЕЙСЕР (ТОЛЬКО В БРАУЗЕРЕ, СТРОГО ПО ОДНОМУ С АНИМАЦИЕЙ)
  // =========================================================================
  function rollCaseItem(caseId) {
    const cases = getExp().CASES_CATALOG || [];
    const cm = cases[caseId] || cases[0] || { price: 15000, cashBase: 14000, carChance: 0.10, maxCarPr: 180000 };
    const cars = getCars();
    const r = Math.random();

    if (r < cm.carChance && cars.length) {
      const pool = cars.map((c, idx) => ({ c, idx })).filter(x => x.c && !x.c.isSpeedKing && (x.c.pr || 0) <= cm.maxCarPr && (x.c.pr || 0) >= cm.price * 0.6);
      const pick = pool.length ? pool[Math.floor(Math.random() * pool.length)] : { c: cars[0], idx: 0 };
      return { kind: 'car', carIdx: pick.idx, icon: 'garage', name: pick.c.n, tag: 'АВТО', col: '#e5a443', compCash: Math.round((pick.c.pr || cm.price) * 0.65) };
    }
    if (r < cm.carChance + 0.46) {
      const parts = [
        { u: 0, n: 'Кованые поршни' }, { u: 1, n: 'Турбокит Stage+' },
        { u: 2, n: 'Драг-слики Pro' }, { u: 4, n: 'Баллон N2O Race' },
        { u: 6, n: 'Сцепление Kevlar' }, { u: 7, n: 'Винтовая подвеска' }
      ];
      const p = parts[Math.floor(Math.random() * parts.length)];
      const tier = Math.min(3, caseId + (Math.random() < 0.35 ? 1 : 0));
      const col = ['#3cc47c', '#4da3ff', '#e5a443', '#d13b4c'][tier] || '#4da3ff';
      return { kind: 'part', u: p.u, tier, icon: 'wrench', name: p.n, tag: 'ДЕТАЛЬ T' + (tier + 1), col, sell: Math.round(cm.cashBase * (0.45 + tier * 0.22)) };
    }
    const mult = r > 0.92 ? 2.4 : (r > 0.70 ? 1.35 : 0.78);
    const amt = Math.round(cm.cashBase * mult);
    return { kind: 'cash', amt, icon: 'star', name: fmtCash(amt), tag: mult >= 2 ? 'КУШ' : 'НАЛИЧНЫЕ', col: mult >= 2 ? '#3cc47c' : '#4da3ff' };
  }

  function grantCasePrize(item) {
    const ND = getND(); if (!ND || !item) return '';
    const S = ND.S;
    if (item.kind === 'car') {
      const { parked, capacity } = getHomeState();
      if (S.o[item.carIdx]) {
        S.cash += item.compCash;
        ND.save();
        return `Модель уже есть — зачислена компенсация ${fmtCash(item.compCash)}`;
      }
      S.o[item.carIdx] = 1;
      if (parked.length < capacity && S.exp?.home?.parkedCars) {
        S.exp.home.parkedCars.push(item.carIdx);
        ND.save();
        return 'Автомобиль поставлен в гараж дома.';
      }
      ND.save();
      return 'Гараж полон — машина помещена на склад хранения.';
    }
    if (item.kind === 'part') {
      if (!Array.isArray(S.inv)) S.inv = [];
      S.inv.push({ kind: 'part', id: Date.now() + Math.floor(Math.random() * 999), u: item.u, tier: item.tier, name: item.name, sell: item.sell });
      ND.save();
      return 'Деталь отправлена на склад мастерской.';
    }
    S.cash += item.amt || 0;
    ND.save();
    return 'Сумма зачислена на баланс.';
  }

  function startSingleCaseAnimation(caseId, buyWithCash) {
    if (STATE.caseSpinning) return;
    const ND = getND(); if (!ND) return;
    const cases = getExp().CASES_CATALOG || [];
    const cm = cases[caseId] || cases[0];
    if (!cm) return;
    if (!Array.isArray(ND.S.cases)) ND.S.cases = [0, 0, 0];

    if (buyWithCash) {
      if (ND.S.cash < cm.price) return;
      ND.S.cash -= cm.price;
    } else {
      if ((ND.S.cases[caseId] || 0) < 1) return;
      ND.S.cases[caseId]--;
    }
    ND.save();

    STATE.caseSpinning = true;
    STATE.lastCaseReward = null;
    const winIdx = 25, total = 33;
    const items = [];
    for (let i = 0; i < total; i++) items.push(rollCaseItem(caseId));
    const winner = items[winIdx];

    const box = document.getElementById('phCaseSpinArea');
    if (!box) { STATE.caseSpinning = false; return; }
    box.innerHTML = `
      <div class="ph-reel-vp" id="phReelVp">
        <div class="ph-reel-track" id="phReelTrack">
          ${items.map(it => `<div class="ph-reel-item" style="border-color:${it.col}">
            <span style="color:${it.col}">${ico(it.icon)}</span>
            <b>${escHtml(it.name)}</b>
            <span style="color:${it.col}">${escHtml(it.tag)}</span>
          </div>`).join('')}
        </div>
        <div class="ph-reel-ptr"></div>
      </div>
      <div class="ph-mut ph-mono" style="text-align:center">Открытие кейса...</div>`;

    const vp = document.getElementById('phReelVp');
    const track = document.getElementById('phReelTrack');
    const step = 106; // 98 + 8 gap
    const center = (vp?.clientWidth || 320) * 0.5;
    const targetX = -(10 + winIdx * step + 49 - center + (Math.random() - 0.5) * 32);
    const t0 = performance.now(), dur = 3100;
    let lastCard = -1;

    function tick(now) {
      const p = Math.min(1, (now - t0) / dur);
      const ease = 1 - Math.pow(1 - p, 3.3);
      const cx = targetX * ease;
      if (track) track.style.transform = `translate3d(${cx.toFixed(1)}px, 0, 0)`;
      const idx = Math.floor((center - cx - 10) / step);
      if (idx !== lastCard && p < 0.99) {
        lastCard = idx;
        window.NDAudio?.beep?.(360 + (idx % 4) * 30, 0.02, 'triangle', 0.03);
      }
      if (p < 1) { requestAnimationFrame(tick); return; }

      const note = grantCasePrize(winner);
      STATE.caseSpinning = false;
      STATE.lastCaseReward = { ...winner, note };
      window.NDAudio?.beep?.(860, 0.14, 'triangle', 0.07);
      updateStatusBar();
      renderActiveApp();
    }
    requestAnimationFrame(tick);
  }

  // =========================================================================
  // 7. DOM ОБОЛОЧКИ ТЕЛЕФОНА И ЖЕСТЫ РАЗБЛОКИРОВКИ
  // =========================================================================
  function getTimeStrings() {
    const d = new Date();
    const hh = String(d.getHours()).padStart(2, '0');
    const mm = String(d.getMinutes()).padStart(2, '0');
    const days = ['Воскресенье', 'Понедельник', 'Вторник', 'Среда', 'Четверг', 'Пятница', 'Суббота'];
    const months = ['января', 'февраля', 'марта', 'апреля', 'мая', 'июня', 'июля', 'августа', 'сентября', 'октября', 'ноября', 'декабря'];
    return {
      time: `${hh}:${mm}`,
      date: `${days[d.getDay()]}, ${d.getDate()} ${months[d.getMonth()]}`
    };
  }

  function buildNotifications() {
    const ND = getND();
    const list = [];
    if (STATE.notifications.length) {
      list.push(...STATE.notifications.slice(0, 2));
    } else {
      list.push({ from: 'Санька', time: 'сейчас', text: 'Выходи во двор, Коршун сегодня на старте в Центре.' });
      if (ND?.S?.clan?.tag) {
        list.push({ from: `Клан [${ND.S.clan.tag}]`, time: '12 мин', text: 'Ночной заезд по районам скоро начинается.' });
      } else {
        list.push({ from: 'Район домов', time: '18 мин', text: 'Открыты свободные участки. Подъезжай на машине для осмотра.' });
      }
    }
    return list;
  }

  function ensurePhoneDom() {
    document.body.classList.add('nd-clean-hud');

    if (!document.getElementById('ndPhoneSvgDefs')) {
      const wrap = document.createElement('div');
      wrap.id = 'ndPhoneSvgDefs';
      wrap.innerHTML = SVG_DEFS;
      document.body.appendChild(wrap);
    }

    // Единственный допустимый элемент внизу экрана дома — край телефона (скрывается на карте и когда телефон в руке из Части 2)
    if (!document.getElementById('ndPhoneEdge')) {
      const edge = document.createElement('button');
      edge.id = 'ndPhoneEdge';
      edge.className = 'nd-phone-edge';
      edge.innerHTML = `${ico('phone')}<span>Телефон</span><span class="nd-phone-dot"></span>`;
      edge.onclick = () => { window.NDAudio?.init?.(); openPhone(); };
      document.body.appendChild(edge);
    }

    if (!document.getElementById('ndPhoneOv')) {
      const ov = document.createElement('div');
      ov.id = 'ndPhoneOv';
      ov.className = 'nd-phone-ov';
      ov.innerHTML = `
        <div class="ph-status">
          <span id="phStTime">02:14</span>
          <div class="ph-status-right">
            <span class="ph-status-cash" id="phStCash">$0</span>
            ${ico('signal')}
            <span>5G</span>
            ${ico('battery')}
          </div>
        </div>

        <div class="ph-lock" id="phLock">
          <div class="ph-lock-time" id="phLkTime">02:14</div>
          <div class="ph-lock-date" id="phLkDate">Пятница, 4 декабря</div>
          <div class="ph-notifs" id="phNotifs"></div>
          <button class="ph-unlock-hint" id="phUnlockBtn">Проведите вверх для разблокировки</button>
        </div>

        <div class="ph-home" id="phHome">
          <div class="ph-home-meta" id="phHomeMeta"></div>
          <div class="ph-app-grid" id="phAppGrid">
            <button class="ph-app-tile" data-openapp="browser"><span class="ph-app-icon ic-browser">${ico('browser')}</span><span>Браузер</span></button>
            <button class="ph-app-tile" data-openapp="contacts"><span class="ph-app-icon ic-contacts">${ico('contacts')}</span><span>Контакты</span></button>
            <button class="ph-app-tile" data-openapp="clans"><span class="ph-app-icon ic-clans">${ico('clans')}</span><span>Кланы</span></button>
            <button class="ph-app-tile" data-openapp="garage"><span class="ph-app-icon ic-garage">${ico('garage')}</span><span>Гараж</span></button>
            <button class="ph-app-tile" data-openapp="home"><span class="ph-app-icon ic-home">${ico('home')}</span><span>Дом</span></button>
            <button class="ph-app-tile" data-openapp="showroom"><span class="ph-app-icon ic-showroom">${ico('showroom')}</span><span>Автосалон</span></button>
            <button class="ph-app-tile" data-openapp="auction"><span class="ph-app-icon ic-auction">${ico('auction')}</span><span>Аукцион</span></button>
          </div>
        </div>

        <section class="ph-app-view" id="phAppView">
          <div class="ph-app-hdr" id="phAppHdr"></div>
          <div class="ph-app-scroll" id="phAppBody"></div>
        </section>

        <div class="ph-homebar" id="phHomeBar" title="Домой / Закрыть телефон"><i></i></div>`;
      document.body.appendChild(ov);

      // Свайп вверх для разблокировки + клик по кнопке
      const lk = ov.querySelector('#phLock');
      let sy = 0, dy = 0, drag = false;
      lk.addEventListener('pointerdown', e => {
        if (STATE.unlocked) return;
        sy = e.clientY; dy = 0; drag = true;
        lk.classList.add('dragging');
      });
      lk.addEventListener('pointermove', e => {
        if (!drag) return;
        dy = Math.min(0, e.clientY - sy);
        lk.style.transform = `translateY(${dy}px)`;
      });
      const endUnlock = () => {
        if (!drag) return;
        drag = false;
        lk.classList.remove('dragging');
        lk.style.transform = '';
        if (dy < -54) unlockPhone();
      };
      lk.addEventListener('pointerup', endUnlock);
      lk.addEventListener('pointercancel', endUnlock);
      ov.querySelector('#phUnlockBtn').onclick = unlockPhone;

      // Открытие приложений с рабочего стола
      ov.querySelector('#phAppGrid').addEventListener('click', e => {
        const b = e.target.closest('[data-openapp]');
        if (!b) return;
        window.NDAudio?.init?.();
        openApp(b.dataset.openapp);
      });

      // Делегирование кликов внутри окна приложения
      ov.querySelector('#phAppView').addEventListener('click', e => {
        const back = e.target.closest('[data-phback]');
        if (back) {
          if (STATE.contactSub) { STATE.contactSub = null; renderActiveApp(); }
          else closeActiveApp();
          return;
        }
        const act = e.target.closest('[data-pa]');
        if (act && !act.disabled) {
          window.NDAudio?.init?.();
          handleAppAction(act.dataset.pa, act);
        }
      });

      // Нижняя полоска-индикатор: закрывает приложение, а на рабочем столе убирает телефон обратно в руку
      const hb = ov.querySelector('#phHomeBar');
      hb.onclick = () => {
        if (!STATE.unlocked) { closePhone(); return; }
        if (STATE.contactSub) { STATE.contactSub = null; renderActiveApp(); return; }
        if (STATE.activeApp) closeActiveApp();
        else closePhone();
      };
    }
  }

  function updateStatusBar() {
    const ND = getND();
    const { time, date } = getTimeStrings();
    const t1 = document.getElementById('phStTime');
    const t2 = document.getElementById('phLkTime');
    const dt = document.getElementById('phLkDate');
    const cs = document.getElementById('phStCash');
    if (t1) t1.textContent = time;
    if (t2) t2.textContent = time;
    if (dt) dt.textContent = date;
    if (cs && ND?.S) cs.textContent = fmtCash(ND.S.cash || 0);
  }

  function renderLockAndHomeMeta() {
    updateStatusBar();
    const notifs = document.getElementById('phNotifs');
    if (notifs) {
      notifs.innerHTML = buildNotifications().map(n => `
        <div class="ph-notif">
          <div class="ph-notif-top"><b>${escHtml(n.from)}</b><span>${escHtml(n.time)}</span></div>
          <p>${escHtml(n.text)}</p>
        </div>`).join('');
    }
    const meta = document.getElementById('phHomeMeta');
    if (meta) {
      const { def, parked, capacity, hasHomeWs } = getHomeState();
      meta.innerHTML = `
        <div>
          <b>${escHtml(def?.name || 'Однушка')}</b>
          <span>Гараж: ${parked.length} из ${capacity} · ${hasHomeWs ? 'Мастерская дома' : 'Мастерская в городе'}</span>
        </div>
        <span class="ph-pill ok">ДОМА</span>`;
    }
  }

  function unlockPhone() {
    STATE.unlocked = true;
    document.getElementById('ndPhoneOv')?.classList.add('is-unlocked');
    window.NDAudio?.beep?.(520, 0.04, 'triangle', 0.04);
    renderLockAndHomeMeta();
  }

  function openPhone(directApp = '') {
    const ND = getND();
    const { hm } = getHomeState();
    // Весь функционал телефона доступен только дома
    if (!hm.atHome) {
      ND?.say?.('Телефон доступен только дома. Вернись домой на машине.', 1.8);
      return false;
    }
    ensurePhoneDom();
    STATE.open = true;
    window.__ND_UG_OPEN = true;
    window.NDMap?.setActive?.(false);
    if (ND?.cv) window.NDShaders?.hide?.(ND.cv);

    const ov = document.getElementById('ndPhoneOv');
    ov?.classList.add('is-open');
    if (directApp) {
      STATE.unlocked = true;
      ov?.classList.add('is-unlocked');
      openApp(directApp);
    } else {
      STATE.unlocked = false;
      STATE.activeApp = '';
      STATE.contactSub = null;
      ov?.classList.remove('is-unlocked');
      document.getElementById('phAppView')?.classList.remove('is-active');
    }
    renderLockAndHomeMeta();
    updateEdgeVisibility();
    requestOnlineSync();
    return true;
  }

  function closePhone() {
    STATE.open = false;
    STATE.activeApp = '';
    STATE.contactSub = null;
    window.__ND_UG_OPEN = false;
    const ov = document.getElementById('ndPhoneOv');
    ov?.classList.remove('is-open');
    document.getElementById('phAppView')?.classList.remove('is-active');
    setTimeout(() => { if (!STATE.open) ov?.classList.remove('is-unlocked'); }, 420);
    const ND = getND();
    if (ND?.RT?.mode === 'map' && !ND.RT.garOpen && !STATE.handPhoneMounted) {
      window.NDMap?.setActive?.(true);
    }
    updateEdgeVisibility();
    window.NDHomeScene?.onPhoneClosed?.();
  }

  function openApp(appId) {
    STATE.activeApp = appId;
    STATE.contactSub = null;
    document.getElementById('phAppView')?.classList.add('is-active');
    renderActiveApp();
  }

  function closeActiveApp() {
    STATE.activeApp = '';
    STATE.contactSub = null;
    document.getElementById('phAppView')?.classList.remove('is-active');
    renderLockAndHomeMeta();
  }

  function updateEdgeVisibility() {
    const edge = document.getElementById('ndPhoneEdge');
    if (!edge) return;
    const cl = document.body.classList;
    const { hm } = getHomeState();
    const busy = STATE.open || STATE.handPhoneMounted || cl.contains('inrace') || cl.contains('city') || cl.contains('drift') || cl.contains('gar-open') || cl.contains('sheet-open');
    // На глобальной карте (когда не дома) край телефона тоже скрыт — на карте 0 кнопок
    edge.classList.toggle('hidden', busy || !hm.atHome);
  }

  // =========================================================================
  // 8. РЕНДЕР ВСЕХ 7 ПРИЛОЖЕНИЙ ТЕЛЕФОНА
  // =========================================================================
  function renderActiveApp() {
    const ND = getND();
    const hdr = document.getElementById('phAppHdr');
    const body = document.getElementById('phAppBody');
    if (!ND || !hdr || !body || !STATE.activeApp) return;
    updateStatusBar();

    const app = STATE.activeApp;
    const S = ND.S;
    const cars = getCars();
    const exp = getExp();
    const hs = getHomeState();

    // ---------- 1. БРАУЗЕР (Safari: адресная строка, вкладки, Кейсер x1, Нелегальное) ----------
    if (app === 'browser') {
      const urlMap = { fav: 'drs.net/избранное', cases: 'drs.net/кейсер', illegal: 'drs.net/нелегальное' };
      hdr.innerHTML = `
        <div class="ph-app-hdr-l">
          <button class="ph-icon-btn" data-phback="1" aria-label="Назад">${ico('back')}</button>
          <h2>Браузер</h2>
        </div>
        <span class="ph-pill blu">HTTPS</span>`;

      let html = `
        <div class="ph-urlbar">${ico('lock')}<span>${urlMap[STATE.browserTab] || urlMap.fav}</span></div>
        <div class="ph-btabs">
          <button class="ph-btab ${STATE.browserTab === 'fav' ? 'on' : ''}" data-pa="br_tab" data-v="fav">Избранное</button>
          <button class="ph-btab ${STATE.browserTab === 'cases' ? 'on' : ''}" data-pa="br_tab" data-v="cases">Кейсер</button>
          <button class="ph-btab ${STATE.browserTab === 'illegal' ? 'on' : ''}" data-pa="br_tab" data-v="illegal">Нелегальное</button>
        </div>`;

      if (STATE.browserTab === 'fav') {
        html += `
          <div class="ph-sec">Быстрый доступ</div>
          <div class="ph-fav-grid">
            <button class="ph-fav-tile" data-pa="br_tab" data-v="cases">${ico('case')}<span>Кейсер</span></button>
            <button class="ph-fav-tile" data-pa="br_tab" data-v="illegal">${ico('illegal')}<span>Нелегальное</span></button>
            <button class="ph-fav-tile" data-pa="go_app" data-v="showroom">${ico('showroom')}<span>Автосалон</span></button>
            <button class="ph-fav-tile" data-pa="go_app" data-v="auction">${ico('auction')}<span>Аукцион</span></button>
          </div>
          <div class="ph-card">
            <div class="ph-row"><b class="ph-txt">Подпольный форсаж +500 л.с.</b><span class="ph-pill red">БЕЗ ЛИМИТА</span></div>
            <div class="ph-mut">Многократная доработка двигателя текущего авто с прогрессивной стоимостью, сохраняющей баланс экономики.</div>
            ${(() => {
              const q = ND.st(S.cur);
              const curAdd = Number(q.ugBonusHp) || 0;
              const stg = Math.floor(curAdd / 500);
              const cost = window.NDData?.calcUgHyperCost ? window.NDData.calcUgHyperCost(stg) : { cash: 2400000, rep: 45, stage: stg + 1 };
              const okCash = S.cash >= cost.cash;
              const okRep = (S.rep || 0) >= cost.rep;
              return `
                <div class="ph-row ph-mono" style="font-size:13px;color:#cfd7e8">
                  <span>Этап #${cost.stage} (сейчас +${curAdd} л.с.)</span>
                  <span>${fmtCash(cost.cash)} · Реп. ${cost.rep}</span>
                </div>
                ${okCash && okRep
                  ? `<button class="ph-btn primary" data-pa="ug_hyper">Установить +500 л.с. · ${fmtCash(cost.cash)}</button>`
                  : `<div class="ph-lock-note">${ico('lock')}<span>${!okCash ? `Недостаточно средств (нужно ${fmtCash(cost.cash)})` : `Недостаточно репутации (нужно ${cost.rep})`}</span></div>`}`;
            })()}
          </div>`;
      } else if (STATE.browserTab === 'cases') {
        const catalog = exp.CASES_CATALOG || [];
        const cm = catalog[STATE.selectedCaseId] || catalog[0];
        const counts = Array.isArray(S.cases) ? S.cases : [0, 0, 0];
        const ownedCnt = counts[cm.id] || 0;
        const canOpen = ownedCnt > 0 || S.cash >= cm.price;

        html += `
          <div class="ph-grid3">
            ${catalog.map(c => `<button class="ph-btn ${c.id === cm.id ? 'primary' : ''}" data-pa="case_sel" data-v="${c.id}">${escHtml(c.name.split(' ')[0])}</button>`).join('')}
          </div>
          <div class="ph-card is-active" style="border-color:${cm.accent}">
            <div class="ph-row">
              <div style="display:flex;align-items:center;gap:10px">
                <span style="color:${cm.accent}">${ico('case')}</span>
                <div><b class="ph-txt">${escHtml(cm.name)}</b><div class="ph-mut">В наличии: ${ownedCnt} · Открытие строго по одному</div></div>
              </div>
              <span class="ph-pill amb">x1</span>
            </div>
            <div class="ph-mut">${escHtml(cm.desc)}</div>
            <div id="phCaseSpinArea">
              ${STATE.lastCaseReward ? `
                <div class="ph-card is-ok" style="border-color:${STATE.lastCaseReward.col};align-items:center;text-align:center">
                  <span style="color:${STATE.lastCaseReward.col}">${ico(STATE.lastCaseReward.icon)}</span>
                  <div class="ph-pill amb">${escHtml(STATE.lastCaseReward.tag)}</div>
                  <b style="font-size:18px;color:#fff">${escHtml(STATE.lastCaseReward.name)}</b>
                  <div class="ph-mut">${escHtml(STATE.lastCaseReward.note)}</div>
                </div>` : ''}
            </div>
            ${canOpen
              ? `<button class="ph-btn primary" data-pa="case_open" data-v="${cm.id}" data-buy="${ownedCnt > 0 ? '0' : '1'}" ${STATE.caseSpinning ? 'disabled' : ''}>
                  ${ownedCnt > 0 ? 'Открыть 1 кейс' : `Купить и открыть · ${fmtCash(cm.price)}`}
                </button>`
              : `<div class="ph-lock-note">${ico('lock')}<span>Недостаточно средств (нужно ${fmtCash(cm.price)})</span></div>`}
          </div>`;
      } else {
        const jobs = exp.ILLEGAL_JOBS || [];
        html += `<div class="ph-mut">Выезд на нелегальные задания происходит прямо в город. При задержании полицией начисляется штраф.</div>` +
          jobs.map(j => `
            <div class="ph-card">
              <div class="ph-row">
                <b class="ph-txt">${escHtml(j.title)}</b>
                <span class="ph-pill amb">${escHtml(j.payText)}</span>
              </div>
              <div class="ph-mut">${escHtml(j.desc)}</div>
              <div>
                <div class="ph-row" style="margin-bottom:5px"><span class="ph-mut">${escHtml(j.riskLabel)}</span><span class="ph-mono" style="font-size:13px;color:#ff9ba6">${j.riskPct}%</span></div>
                <div class="ph-meter"><i style="width:${j.riskPct}%"></i></div>
              </div>
              <button class="ph-btn danger" data-pa="illegal_go" data-v="${escHtml(j.op)}">Взять задание и выехать</button>
            </div>`).join('');
      }
      body.innerHTML = html;
      return;
    }

    // ---------- 2. КОНТАКТЫ (друзья со статусом, пригласить, написать, профиль) ----------
    if (app === 'contacts') {
      if (STATE.contactSub) {
        const tgt = STATE.contactSub.target;
        const isChat = STATE.contactSub.view === 'chat';
        hdr.innerHTML = `
          <div class="ph-app-hdr-l">
            <button class="ph-icon-btn" data-phback="1" aria-label="Назад">${ico('back')}</button>
            <h2>${escHtml(tgt.nick || 'Игрок')}</h2>
          </div>
          <span class="ph-pill ${tgt.online ? 'ok' : 'lock'}">${tgt.online ? 'В сети' : 'Не в сети'}</span>`;

        if (isChat) {
          const key = String(tgt.nick || '').toLowerCase();
          const msgs = DM_LOG[key] || [{ me: 0, txt: 'На связи. Готов катнуть 402 метра?' }];
          body.innerHTML = `
            <div class="ph-chat-log">
              ${msgs.map(m => `<div class="ph-msg ${m.me ? 'me' : 'them'}">${escHtml(m.txt)}</div>`).join('')}
            </div>
            <div class="ph-grid2">
              <button class="ph-btn" data-pa="dm_quick" data-v="Го в драг 1 на 1">Го в драг 1 на 1</button>
              <button class="ph-btn" data-pa="dm_quick" data-v="Заходи в мою комнату">Заходи в комнату</button>
            </div>
            <div class="ph-row">
              <input class="ph-input" id="phDmInp" placeholder="Сообщение..." maxlength="120">
              <button class="ph-btn primary" style="flex-shrink:0" data-pa="dm_send">${ico('send')}</button>
            </div>`;
        } else {
          const carN = cars[tgt.car ?? tgt.bestCar ?? 0]?.n || 'Стартовое авто';
          body.innerHTML = `
            <div class="ph-card is-active">
              <div class="ph-row">
                <div style="display:flex;align-items:center;gap:12px">
                  <div class="ph-av ${tgt.online ? 'online' : ''}">${escHtml((tgt.nick || 'И').slice(0, 2).toUpperCase())}</div>
                  <div>
                    <b class="ph-txt">${tgt.clan ? `[${escHtml(tgt.clan)}] ` : ''}${escHtml(tgt.nick)}</b>
                    <div class="ph-mut">Уровень ${tgt.lvl || 1} · Рейтинг ${tgt.elo || 1000}</div>
                  </div>
                </div>
              </div>
              <div class="ph-specs">
                <div><span>Авто</span><b>${escHtml(carN.slice(0, 10))}</b></div>
                <div><span>Мощность</span><b>${tgt.hp || tgt.bestCarHp || 150} л.с.</b></div>
                <div><span>Статус</span><b>${tgt.online ? 'Онлайн' : 'Офлайн'}</b></div>
                <div><span>Клан</span><b>${escHtml(tgt.clan || 'Нет')}</b></div>
              </div>
            </div>
            <div class="ph-grid2">
              <button class="ph-btn primary" data-pa="ct_invite_race" data-v="${escHtml(tgt.id || '')}" ${tgt.online && tgt.id ? '' : 'disabled'}>Пригласить в гонку</button>
              <button class="ph-btn info" data-pa="ct_open_chat">Написать</button>
            </div>
            ${!tgt.online ? `<div class="ph-lock-note">${ico('lock')}<span>Игрок не в сети — приглашение в заезд недоступно</span></div>` : ''}`;
        }
        return;
      }

      const ost = window.NDOnline?.state || {};
      const friends = ost.friends || [];
      const incoming = ost.incoming || [];
      const players = (ost.players || []).filter(p => p.id !== ost.myId && String(p.nick || '').toLowerCase() !== String(S.nick || '').toLowerCase());

      hdr.innerHTML = `
        <div class="ph-app-hdr-l">
          <button class="ph-icon-btn" data-phback="1" aria-label="Назад">${ico('back')}</button>
          <h2>Контакты</h2>
        </div>
        <span class="ph-pill ${ost.connected ? 'ok' : 'lock'}">${ost.connected ? `В сети: ${ost.totalOnline || 1}` : 'Офлайн'}</span>`;

      let html = `
        <div class="ph-card">
          <div class="ph-row">
            <input class="ph-input" id="phFrSearch" placeholder="Ник игрока для добавления">
            <button class="ph-btn primary" style="flex-shrink:0" data-pa="fr_add">Добавить</button>
          </div>
        </div>`;

      if (incoming.length) {
        html += `<div class="ph-sec">Входящие заявки (${incoming.length})</div>` + incoming.map(rq => `
          <div class="ph-card is-active">
            <div class="ph-row"><b class="ph-txt">${escHtml(rq.nick || 'Игрок')}</b><span class="ph-pill amb">Ур. ${rq.lvl || 1}</span></div>
            <div class="ph-grid2">
              <button class="ph-btn good" data-pa="fr_acc" data-v="${escHtml(rq.ukey)}">Принять</button>
              <button class="ph-btn danger" data-pa="fr_dec" data-v="${escHtml(rq.ukey)}">Отклонить</button>
            </div>
          </div>`).join('');
      }

      html += `<div class="ph-sec">Друзья (${friends.length})</div>`;
      if (!friends.length) {
        html += `<div class="ph-card"><div class="ph-mut">Список друзей пуст. Добавь игрока по нику выше или выбери из игроков онлайн.</div></div>`;
      } else {
        html += friends.map((f, idx) => `
          <div class="ph-card ${f.online ? 'is-ok' : ''}">
            <div class="ph-row">
              <div style="display:flex;align-items:center;gap:12px">
                <div class="ph-av ${f.online ? 'online' : ''}">${escHtml((f.nick || 'Д').slice(0, 2).toUpperCase())}</div>
                <div>
                  <b class="ph-txt">${escHtml(f.nick || 'Друг')}</b>
                  <div class="ph-mut">${f.online ? 'В сети' : 'Не в сети'} · Ур. ${f.lvl || 1}</div>
                </div>
              </div>
            </div>
            <div class="ph-grid3">
              <button class="ph-btn primary" data-pa="ct_invite_race" data-v="${escHtml(f.id || '')}" ${f.online && f.id ? '' : 'disabled'}>В гонку</button>
              <button class="ph-btn info" data-pa="ct_chat" data-src="friends" data-idx="${idx}">Чат</button>
              <button class="ph-btn" data-pa="ct_prof" data-src="friends" data-idx="${idx}">Профиль</button>
            </div>
          </div>`).join('');
      }

      html += `<div class="ph-sec">Игроки в городе (${players.length})</div>`;
      if (!players.length) {
        html += `<div class="ph-card"><div class="ph-mut">Сейчас поблизости нет других игроков. Создай онлайн-комнату в приложении «Кланы».</div></div>`;
      } else {
        html += players.slice(0, 14).map((p, idx) => `
          <div class="ph-card">
            <div class="ph-row">
              <div style="display:flex;align-items:center;gap:12px">
                <div class="ph-av online">${escHtml((p.nick || 'И').slice(0, 2).toUpperCase())}</div>
                <div>
                  <b class="ph-txt">${p.clan ? `[${escHtml(p.clan)}] ` : ''}${escHtml(p.nick)}</b>
                  <div class="ph-mut">${escHtml((cars[p.car]?.n || 'Авто').slice(0, 18))} · ${p.hp || 150} л.с.</div>
                </div>
              </div>
            </div>
            <div class="ph-grid3">
              <button class="ph-btn primary" data-pa="ct_invite_race" data-v="${escHtml(p.id)}">Вызов</button>
              <button class="ph-btn info" data-pa="ct_chat" data-src="players" data-idx="${idx}">Чат</button>
              <button class="ph-btn" data-pa="ct_prof" data-src="players" data-idx="${idx}">Профиль</button>
            </div>
          </div>`).join('');
      }
      body.innerHTML = html;
      return;
    }

    // ---------- 3. КЛАНЫ (топ кланов, мой клан, создание и вход в онлайн-комнаты) ----------
    if (app === 'clans') {
      hdr.innerHTML = `
        <div class="ph-app-hdr-l">
          <button class="ph-icon-btn" data-phback="1" aria-label="Назад">${ico('back')}</button>
          <h2>Кланы</h2>
        </div>
        <button class="ph-icon-btn" data-pa="sync_all" aria-label="Обновить">${ico('refresh')}</button>`;

      let html = `
        <div class="ph-grid3">
          <button class="ph-btn ${STATE.clansTab === 'top' ? 'primary' : ''}" data-pa="cl_tab" data-v="top">Топ кланов</button>
          <button class="ph-btn ${STATE.clansTab === 'my' ? 'primary' : ''}" data-pa="cl_tab" data-v="my">Мой клан</button>
          <button class="ph-btn ${STATE.clansTab === 'rooms' ? 'primary' : ''}" data-pa="cl_tab" data-v="rooms">Комнаты</button>
        </div>`;

      if (STATE.clansTab === 'top') {
        const list = GLOBAL.clans || [];
        const myTag = S.clan?.tag || '';
        html += `<div class="ph-sec">Рейтинг кланов (${list.length})</div>`;
        if (!list.length) {
          html += `<div class="ph-card"><div class="ph-mut">Список кланов синхронизируется с сервером. Нажми обновить или создай свой клан.</div></div>`;
        } else {
          html += list.slice(0, 20).map((cl, i) => {
            const isMine = myTag && cl.tag === myTag;
            return `<div class="ph-card ${isMine ? 'is-active' : ''}">
              <div class="ph-row">
                <div>
                  <b class="ph-txt">#${i + 1} [${escHtml(cl.tag)}] ${escHtml(cl.name || cl.tag)}</b>
                  <div class="ph-mut">Участников: ${cl.membersCount || 1} · Районов: ${cl.terrCount || 0} · Реп.: ${cl.rep || 0}</div>
                </div>
                ${isMine
                  ? '<span class="ph-pill amb">Твой</span>'
                  : (!myTag ? `<button class="ph-btn good" data-pa="clan_join" data-v="${escHtml(cl.tag)}">Вступить</button>` : `<span class="ph-pill blu">${cl.score || 0}</span>`)}
              </div>
            </div>`;
          }).join('');
        }
      } else if (STATE.clansTab === 'my') {
        if (S.clan) {
          const cl = S.clan;
          html += `
            <div class="ph-card is-active">
              <div class="ph-row"><b class="ph-txt">[${escHtml(cl.tag)}] ${escHtml(cl.name || '')}</b><span class="ph-pill amb">Ур. ${cl.lvl || 1}</span></div>
              <div class="ph-specs">
                <div><span>Казна</span><b>${fmtCash(cl.bank || 0)}</b></div>
                <div><span>Репутация</span><b>${cl.rep || 0}</b></div>
                <div><span>Тег</span><b>${escHtml(cl.tag)}</b></div>
                <div><span>Статус</span><b>Активен</b></div>
              </div>
              <div class="ph-grid2">
                <button class="ph-btn good" data-pa="clan_donate" ${S.cash < 10000 ? 'disabled' : ''}>Внести $10 000</button>
                <button class="ph-btn danger" data-pa="clan_leave">Покинуть клан</button>
              </div>
            </div>`;
        } else {
          const canCreate = S.cash >= 25000;
          html += `
            <div class="ph-card">
              <b class="ph-txt">Создать свой клан</b>
              <div class="ph-mut">Стоимость регистрации клана: ${fmtCash(25000)}. После создания клан появится в общем рейтинге и на табличках твоих домов.</div>
              <div class="ph-grid2">
                <input class="ph-input" id="phClTag" placeholder="Тег (2-4 букв)" maxlength="4">
                <input class="ph-input" id="phClName" placeholder="Название" maxlength="18">
              </div>
              ${canCreate
                ? `<button class="ph-btn primary" data-pa="clan_create">Создать клан · $25 000</button>`
                : `<div class="ph-lock-note">${ico('lock')}<span>Недостаточно средств (нужно $25 000)</span></div>`}
            </div>`;
        }
      } else {
        const rd = STATE.roomDraft;
        const modes = [
          { k: 'city', m: 'free', lbl: 'Город · Свободная' },
          { k: 'city', m: 'tag', lbl: 'Город · Догонялки' },
          { k: 'city', m: 'knockout', lbl: 'Город · Вышибалы' },
          { k: 'drift', m: 'tandem', lbl: 'Дрифт · Тандем' }
        ];
        html += `
          <div class="ph-card is-active">
            <b class="ph-txt">Создать онлайн-комнату</b>
            <div class="ph-grid2">
              ${modes.map(o => `<button class="ph-btn ${rd.kind === o.k && rd.mode === o.m ? 'primary' : ''}" data-pa="rm_mode" data-k="${o.k}" data-m="${o.m}">${o.lbl}</button>`).join('')}
            </div>
            <div class="ph-row">
              <div style="flex:1"><div class="ph-mut" style="font-size:13px;margin-bottom:4px">Ставка ($)</div><input class="ph-input" id="phRmBet" type="number" min="0" step="5000" value="${rd.bet}"></div>
              <div style="width:146px"><div class="ph-mut" style="font-size:13px;margin-bottom:4px">Игроков</div>
                <div class="ph-grid3">${[2, 3, 4].map(n => `<button class="ph-btn ${rd.maxPlayers === n ? 'good' : ''}" style="padding:0" data-pa="rm_max" data-v="${n}">${n}</button>`).join('')}</div>
              </div>
            </div>
            <button class="ph-btn good" data-pa="rm_create">Создать комнату и войти</button>
          </div>
          <div class="ph-card">
            <b class="ph-txt">Вход по коду комнаты</b>
            <div class="ph-row">
              <input class="ph-input" id="phRmCode" placeholder="Код (например A7K2)" maxlength="6">
              <button class="ph-btn info" style="flex-shrink:0" data-pa="rm_join_code">Войти</button>
            </div>
          </div>
          <div class="ph-sec">Открытые комнаты (${STATE.rooms.length})</div>
          ${STATE.rooms.length ? STATE.rooms.map(rm => `
            <div class="ph-card is-ok">
              <div class="ph-row">
                <b class="ph-txt">Комната ${escHtml(rm.code)} · ${rm.kind === 'drift' ? 'Дрифт' : 'Город'}</b>
                <span class="ph-pill ok">${(rm.members || []).length}/4</span>
              </div>
              <div class="ph-mut">Режим: ${escHtml(rm.mode || 'free')} · Район: ${escHtml(getDist(rm.dk).n)}</div>
              <button class="ph-btn good" data-pa="rm_join" data-v="${escHtml(rm.code)}">Подключиться</button>
            </div>`).join('') : '<div class="ph-card"><div class="ph-mut">Открытых комнат пока нет — создай свою выше.</div></div>'}`;
      }
      body.innerHTML = html;
      return;
    }

    // ---------- 4. ГАРАЖ (счётчик строго <= capacity, выбор авто, тюнинг) ----------
    if (app === 'garage') {
      const { parked, reserve, capacity, hasHomeWs, def } = hs;
      const curIdx = parked.includes(S.cur) ? S.cur : (parked[0] ?? S.cur ?? 0);
      const curCar = cars[curIdx] || { n: 'Стартовое авто', hp: 110, w: 1150, drive: 'rwd', g: 5 };
      const st = ND.stats ? ND.stats(curIdx) : { hp: curCar.hp, w: curCar.w, pi: 120 };
      const accelPct = Math.max(12, Math.min(100, Math.round((st.hp / Math.max(600, st.w)) * 180)));
      const topPct = Math.max(15, Math.min(100, Math.round((st.hp / 1400) * 100)));
      const gripPct = Math.max(25, Math.min(100, Math.round((ND.st(curIdx).tire ?? 100) * 0.75 + (curCar.drive === 'awd' ? 25 : 10))));

      hdr.innerHTML = `
        <div class="ph-app-hdr-l">
          <button class="ph-icon-btn" data-phback="1" aria-label="Назад">${ico('back')}</button>
          <h2>Гараж</h2>
        </div>
        <span class="ph-pill ${parked.length >= capacity ? 'amb' : 'ok'}">${parked.length} / ${capacity}</span>`;

      let html = `
        <div class="ph-card is-active">
          <div class="ph-car-stage"><img src="${carImgSrc(curIdx)}" data-car-thumb="${carImgSrc(curIdx)}" alt="${escHtml(curCar.n)}"></div>
          <div class="ph-row">
            <div><b class="ph-txt" style="font-size:16px">${escHtml(curCar.n)}</b><div class="ph-mut">${escHtml(def?.name || 'Дом')} · Место ${Math.max(1, parked.indexOf(curIdx) + 1)} из ${capacity}</div></div>
            <span class="ph-pill amb">PI ${st.pi || 100}</span>
          </div>
          <div class="ph-specs">
            <div><span>Мощность</span><b>${st.hp} л.с.</b></div>
            <div><span>Вес</span><b>${st.w} кг</b></div>
            <div><span>Привод</span><b>${String(curCar.drive || 'rwd').toUpperCase()}</b></div>
            <div><span>КПП</span><b>${curCar.g || 5} MT</b></div>
          </div>
          <div>
            <div class="ph-row" style="margin-bottom:4px"><span class="ph-mut">Разгон</span><span class="ph-mono" style="font-size:13px">${accelPct}%</span></div>
            <div class="ph-meter"><i style="width:${accelPct}%"></i></div>
          </div>
          <div>
            <div class="ph-row" style="margin-bottom:4px"><span class="ph-mut">Максимальная скорость</span><span class="ph-mono" style="font-size:13px">${topPct}%</span></div>
            <div class="ph-meter cool"><i style="width:${topPct}%"></i></div>
          </div>
          <div>
            <div class="ph-row" style="margin-bottom:4px"><span class="ph-mut">Сцепление</span><span class="ph-mono" style="font-size:13px">${gripPct}%</span></div>
            <div class="ph-meter cool"><i style="width:${gripPct}%"></i></div>
          </div>
          ${hasHomeWs
            ? `<button class="ph-btn primary" data-pa="open_workshop">${ico('wrench')}<span>Тюнинг в домашней мастерской</span></button>`
            : `<div class="ph-lock-note">${ico('lock')}<span>Мастерская сейчас в городе (Промзона). Купите домашнюю мастерскую в приложении «Дом» для тюнинга на месте.</span></div>
               <button class="ph-btn" data-pa="go_app" data-v="home">Открыть приложение «Дом»</button>`}
        </div>`;

      if (reserve.length > 0) {
        html += `
          <div class="ph-grid2">
            <button class="ph-btn ${STATE.garageView === 'cars' ? 'primary' : ''}" data-pa="gar_view" data-v="cars">В гараже (${parked.length}/${capacity})</button>
            <button class="ph-btn ${STATE.garageView === 'reserve' ? 'primary' : ''}" data-pa="gar_view" data-v="reserve">На хранении (${reserve.length})</button>
          </div>`;
      } else {
        html += `<div class="ph-sec">Машины в гараже (${parked.length} из ${capacity})</div>`;
      }

      if (STATE.garageView === 'reserve' && reserve.length > 0) {
        html += `<div class="ph-mut">Эти машины хранятся вне домашнего гаража. Любую можно заменить на место текущей машины в гараже.</div>` +
          reserve.map(ci => {
            const c = cars[ci] || { n: 'Авто' };
            const hp = ND.stats ? ND.stats(ci).hp : (c.hp || 100);
            return `<div class="ph-card">
              <div class="ph-row">
                <div><b class="ph-txt">${escHtml(c.n)}</b><div class="ph-mut">${hp} л.с. · Вне домашнего гаража</div></div>
                <button class="ph-btn info" data-pa="gar_swap_in" data-v="${ci}">Загнать в гараж</button>
              </div>
            </div>`;
          }).join('');
      } else {
        html += parked.map(ci => {
          const c = cars[ci] || { n: 'Авто' };
          const hp = ND.stats ? ND.stats(ci).hp : (c.hp || 100);
          const isCur = ci === S.cur;
          return `<div class="ph-card ${isCur ? 'is-ok' : ''}">
            <div class="ph-row">
              <div><b class="ph-txt">${escHtml(c.n)}</b><div class="ph-mut">${hp} л.с. · ${String(c.drive || 'rwd').toUpperCase()}</div></div>
              ${isCur
                ? '<span class="ph-pill ok">Выбрана</span>'
                : `<button class="ph-btn good" data-pa="gar_pick" data-v="${ci}">Выбрать</button>`}
            </div>
          </div>`;
        }).join('');
      }

      body.innerHTML = html;
      scrubCarThumbsIn(body);
      return;
    }

    // ---------- 5. ДОМ (улучшение дома, расширение гаража, покупка домашней мастерской, выбор основного дома) ----------
    if (app === 'home') {
      const { hm, def, parked, capacity, hasHomeWs } = hs;
      const ownedHomes = getOwnedHomesList();
      const canExpand = capacity < (def?.maxSlots || 4);
      const slotCost = def?.slotUpgradeCost || 18000;
      const wsCost = def?.workshopCost || 85000;

      hdr.innerHTML = `
        <div class="ph-app-hdr-l">
          <button class="ph-icon-btn" data-phback="1" aria-label="Назад">${ico('back')}</button>
          <h2>Дом</h2>
        </div>
        <span class="ph-pill amb">${escHtml(def?.clsLabel || 'Квартира')}</span>`;

      let html = `
        <div class="ph-card is-active">
          <div class="ph-row">
            <div><b class="ph-txt" style="font-size:16px">${escHtml(def?.name || 'Однокомнатная квартира')}</b><div class="ph-mut">Основной дом · Район: ${escHtml(getDist(def?.dk).n)}</div></div>
            <span class="ph-pill ok">Основной</span>
          </div>
          <div class="ph-mut">${escHtml(def?.desc || 'Твой текущий дом с привязанным гаражом.')}</div>
        </div>

        <div class="ph-card">
          <div class="ph-row"><b class="ph-txt">Гараж дома</b><span class="ph-pill ${canExpand ? 'amb' : 'ok'}">${parked.length} / ${capacity} (макс. ${def?.maxSlots || capacity})</span></div>
          <div class="ph-mut">Увеличивает число мест для автомобилей в текущем доме.</div>
          ${!canExpand
            ? `<div class="ph-lock-note">${ico('lock')}<span>Достигнут предел гаража этого дома. Купите дом классом выше в «Районе домов» на карте.</span></div>`
            : (S.cash >= slotCost
              ? `<button class="ph-btn primary" data-pa="hm_expand">Расширить (+1 место) · ${fmtCash(slotCost)}</button>`
              : `<div class="ph-lock-note">${ico('lock')}<span>Недостаточно средств (нужно ${fmtCash(slotCost)})</span></div>`)}
        </div>

        <div class="ph-card ${hasHomeWs ? 'is-ok' : ''}">
          <div class="ph-row"><b class="ph-txt">Мастерская</b><span class="ph-pill ${hasHomeWs ? 'ok' : 'lock'}">${hasHomeWs ? 'Комната дома' : 'В городе'}</span></div>
          <div class="ph-mut">${hasHomeWs
            ? 'Домашняя мастерская оборудована как отдельная комната дома. Тюнинг доступен сразу без поездки в Промзону.'
            : 'Сейчас мастерская находится в городе. После покупки она станет отдельной комнатой в твоём доме.'}</div>
          ${hasHomeWs
            ? `<button class="ph-btn good" data-pa="open_workshop">${ico('wrench')}<span>Открыть мастерскую</span></button>`
            : (S.cash >= wsCost
              ? `<button class="ph-btn primary" data-pa="hm_buy_ws">Купить мастерскую для дома · ${fmtCash(wsCost)}</button>`
              : `<div class="ph-lock-note">${ico('lock')}<span>Недостаточно средств (нужно ${fmtCash(wsCost)})</span></div>`)}
        </div>

        <div class="ph-sec">Купленная недвижимость (${ownedHomes.length})</div>
        <div class="ph-mut">Новые дома и особняки покупаются вживую на карте в локации «Район домов». Здесь можно переключить основной дом.</div>
        ${ownedHomes.map(h => {
          const isCur = h.id === hm.currentId;
          const hCap = Math.min(h.maxSlots, h.baseSlots + (Number(hm.extraSlots?.[h.id]) || 0));
          const hWs = !!(h.hasBuiltInWorkshop || hm.workshops?.[h.id]);
          return `<div class="ph-card ${isCur ? 'is-active' : ''}">
            <div class="ph-row">
              <div>
                <b class="ph-txt">${escHtml(h.name)}</b>
                <div class="ph-mut">${escHtml(h.clsLabel || 'Дом')} · Гараж ${hCap} мест · ${hWs ? 'Мастерская есть' : 'Без мастерской'}</div>
              </div>
              ${isCur
                ? '<span class="ph-pill ok">Активен</span>'
                : `<button class="ph-btn good" data-pa="hm_set_main" data-v="${escHtml(h.id)}">Сделать основным</button>`}
            </div>
          </div>`;
        }).join('')}`;

      body.innerHTML = html;
      return;
    }

    // ---------- 6. АВТОСАЛОН (отдельное приложение, без кейсов и вкладок Салон/Порт/Кейсы/Склад) ----------
    if (app === 'showroom') {
      const { parked, capacity } = hs;
      const fullGarage = parked.length >= capacity;
      const ord = (window.NDData?.ORD && window.NDData.ORD.length) ? window.NDData.ORD : cars.map((_, i) => i);
      const filtered = ord.filter(ci => {
        const c = cars[ci]; if (!c) return false;
        const cls = String(c.cls || 'D').toUpperCase();
        if (STATE.showroomFilter === 'low') return cls === 'D' || cls === 'C';
        if (STATE.showroomFilter === 'mid') return cls === 'B' || cls === 'A';
        if (STATE.showroomFilter === 'top') return cls === 'S' || cls === 'X';
        return true;
      });

      hdr.innerHTML = `
        <div class="ph-app-hdr-l">
          <button class="ph-icon-btn" data-phback="1" aria-label="Назад">${ico('back')}</button>
          <h2>Автосалон</h2>
        </div>
        <span class="ph-pill ${fullGarage ? 'red' : 'ok'}">Гараж ${parked.length}/${capacity}</span>`;

      let html = `
        <div class="ph-btabs">
          <button class="ph-btab ${STATE.showroomFilter === 'all' ? 'on' : ''}" data-pa="sr_flt" data-v="all">Все (${ord.length})</button>
          <button class="ph-btab ${STATE.showroomFilter === 'low' ? 'on' : ''}" data-pa="sr_flt" data-v="low">Класс D / C</button>
          <button class="ph-btab ${STATE.showroomFilter === 'mid' ? 'on' : ''}" data-pa="sr_flt" data-v="mid">Класс B / A</button>
          <button class="ph-btab ${STATE.showroomFilter === 'top' ? 'on' : ''}" data-pa="sr_flt" data-v="top">Класс S / X</button>
        </div>
        ${fullGarage ? `<div class="ph-lock-note">${ico('lock')}<span>Гараж заполнен (${parked.length}/${capacity}). Расширьте гараж в приложении «Дом», чтобы покупать новые авто.</span></div>` : ''}`;

      html += filtered.slice(0, 32).map(ci => {
        const c = cars[ci];
        const owned = !!S.o[ci];
        const pr = Number(c.pr) || 0;
        const canAfford = S.cash >= pr;
        const lockedReason = fullGarage
          ? `Нет свободного места в гараже (${parked.length}/${capacity})`
          : (!canAfford ? `Недостаточно средств (нужно ${fmtCash(pr)})` : '');
        return `<div class="ph-card ${owned ? 'is-ok' : (lockedReason ? 'is-locked' : '')}">
          <div class="ph-car-stage"><img src="${carImgSrc(ci)}" data-car-thumb="${carImgSrc(ci)}" alt="${escHtml(c.n)}" loading="lazy"></div>
          <div class="ph-row">
            <div><b class="ph-txt">${escHtml(c.n)}</b><div class="ph-mut">Класс ${escHtml(c.cls || 'C')} · ${String(c.drive || 'rwd').toUpperCase()} · ${c.g || 5} MT</div></div>
            <span class="ph-pill ${owned ? 'ok' : 'amb'}">${owned ? 'В коллекции' : fmtCash(pr)}</span>
          </div>
          <div class="ph-specs">
            <div><span>Мощность</span><b>${c.hp || 110} л.с.</b></div>
            <div><span>Вес</span><b>${c.w || 1200} кг</b></div>
            <div><span>Макс. RPM</span><b>${c.rpmMax || 7200}</b></div>
            <div><span>Наддув</span><b>${c.tb ? 'Турбо' : 'Атмо'}</b></div>
          </div>
          ${owned
            ? `<button class="ph-btn good" data-pa="gar_pick_open" data-v="${ci}">Перейти в гараж</button>`
            : (!lockedReason
              ? `<button class="ph-btn primary" data-pa="sr_buy" data-v="${ci}">Купить · ${fmtCash(pr)}</button>`
              : `<div class="ph-lock-note">${ico('lock')}<span>${escHtml(lockedReason)}</span></div>`)}
        </div>`;
      }).join('');

      body.innerHTML = html;
      scrubCarThumbsIn(body);
      return;
    }

    // ---------- 7. АУКЦИОН (отдельное приложение для торгов и выкупа) ----------
    if (app === 'auction') {
      const lots = ensureAuctionLots();
      const { parked, capacity } = hs;
      const fullGarage = parked.length >= capacity;

      hdr.innerHTML = `
        <div class="ph-app-hdr-l">
          <button class="ph-icon-btn" data-phback="1" aria-label="Назад">${ico('back')}</button>
          <h2>Аукцион</h2>
        </div>
        <button class="ph-icon-btn" data-pa="auc_refresh" aria-label="Обновить">${ico('refresh')}</button>`;

      let html = `<div class="ph-mut">Редкие подготовленные машины с доработками. Выкуп сразу ставит машину в свободный слот гаража.</div>`;
      if (fullGarage) {
        html += `<div class="ph-lock-note">${ico('lock')}<span>Гараж заполнен (${parked.length}/${capacity}). Освободите или расширьте место в «Доме».</span></div>`;
      }

      html += lots.map(lot => {
        const c = cars[lot.carIdx] || { n: 'Авто' };
        const remSec = Math.max(0, Math.ceil((lot.endsAt - Date.now()) / 1000));
        const nextBid = Math.round(lot.bid * 1.08);
        const owned = !!S.o[lot.carIdx];
        const lockReason = owned ? 'Модель уже есть в коллекции'
          : (fullGarage ? `Гараж заполнен (${parked.length}/${capacity})`
            : (remSec <= 0 ? 'Торги завершены' : ''));

        return `<div class="ph-card ${lot.myBid ? 'is-active' : (lockReason ? 'is-locked' : '')}">
          <div class="ph-car-stage"><img src="${carImgSrc(lot.carIdx)}" data-car-thumb="${carImgSrc(lot.carIdx)}" alt="${escHtml(c.n)}" loading="lazy"></div>
          <div class="ph-row">
            <div><b class="ph-txt">${escHtml(c.n)}</b><div class="ph-mut">Продавец: ${escHtml(lot.seller)} · ${escHtml(lot.tuneNote)}</div></div>
            <span class="ph-pill ${remSec > 0 ? 'amb' : 'lock'}">${remSec > 0 ? `${remSec} с` : 'Закрыт'}</span>
          </div>
          <div class="ph-row ph-mono" style="font-size:13px">
            <span>Текущая ставка: <b>${fmtCash(lot.bid)}</b></span>
            <span>Выкуп: <b>${fmtCash(lot.buyout)}</b></span>
          </div>
          ${lockReason
            ? `<div class="ph-lock-note">${ico('lock')}<span>${escHtml(lockReason)}</span></div>`
            : `<div class="ph-grid2">
                <button class="ph-btn info" data-pa="auc_bid" data-v="${lot.id}" ${S.cash < nextBid || lot.myBid ? 'disabled' : ''}>${lot.myBid ? 'Ваша ставка' : `Ставка ${fmtCash(nextBid)}`}</button>
                <button class="ph-btn primary" data-pa="auc_buy" data-v="${lot.id}" ${S.cash < lot.buyout ? 'disabled' : ''}>Выкуп ${fmtCash(lot.buyout)}</button>
              </div>`}
        </div>`;
      }).join('');

      body.innerHTML = html;
      scrubCarThumbsIn(body);
    }
  }

  // =========================================================================
  // 9. ОБРАБОТЧИК ДЕЙСТВИЙ ВСЕХ ПРИЛОЖЕНИЙ ТЕЛЕФОНА
  // =========================================================================
  function handleAppAction(code, btn) {
    const ND = getND(); if (!ND) return;
    const S = ND.S, hs = getHomeState(), cars = getCars();

    if (code === 'go_app') { openApp(btn.dataset.v); return; }
    if (code === 'br_tab') { STATE.browserTab = btn.dataset.v; renderActiveApp(); return; }
    if (code === 'cl_tab') { STATE.clansTab = btn.dataset.v; renderActiveApp(); return; }
    if (code === 'sr_flt') { STATE.showroomFilter = btn.dataset.v; renderActiveApp(); return; }
    if (code === 'gar_view') { STATE.garageView = btn.dataset.v; renderActiveApp(); return; }
    if (code === 'sync_all') { requestOnlineSync(); renderActiveApp(); return; }

    // --- Кейсер (строго x1) ---
    if (code === 'case_sel') { STATE.selectedCaseId = Number(btn.dataset.v) || 0; STATE.lastCaseReward = null; renderActiveApp(); return; }
    if (code === 'case_open') { startSingleCaseAnimation(Number(btn.dataset.v) || 0, btn.dataset.buy === '1'); return; }

    // --- Подпольный форсаж +500 л.с. без лимита ---
    if (code === 'ug_hyper') {
      const q = ND.st(S.cur);
      const curAdd = Number(q.ugBonusHp) || 0;
      const stg = Math.floor(curAdd / 500);
      const cost = window.NDData?.calcUgHyperCost ? window.NDData.calcUgHyperCost(stg) : { cash: 2400000, rep: 45, addHp: 500 };
      if (S.cash < cost.cash || (S.rep || 0) < cost.rep) return;
      S.cash -= cost.cash;
      q.ugBonusHp = curAdd + cost.addHp;
      if (q.u) { try { Object.defineProperty(q.u, '_ugBonusHp', { value: q.ugBonusHp, writable: true, enumerable: false, configurable: true }); } catch {} }
      ND.save();
      window.NDAudio?.beep?.(920, 0.16, 'triangle', 0.08);
      ND.say(`Подпольный форсаж: +500 л.с. (всего +${q.ugBonusHp} л.с.)`, 2.2);
      renderActiveApp();
      return;
    }

    // --- Нелегальное (выход в город на операцию) ---
    if (code === 'illegal_go') {
      const op = btn.dataset.v;
      hs.hm.atHome = false; hs.hm.atWorkshop = false; ND.save();
      closePhone();
      window.NDExpCore?.startCityOperation?.(op);
      return;
    }

    // --- Гараж и Домашняя мастерская ---
    if (code === 'gar_pick' || code === 'gar_pick_open') {
      const ci = Number(btn.dataset.v);
      if (!S.o[ci]) return;
      S.cur = ci;
      ensureState();
      ND.save();
      if (code === 'gar_pick_open') openApp('garage');
      else renderActiveApp();
      return;
    }
    if (code === 'gar_swap_in') {
      const ci = Number(btn.dataset.v);
      if (!S.o[ci]) return;
      const arr = hs.hm.parkedCars || [];
      const curPos = arr.indexOf(S.cur);
      if (curPos >= 0) arr[curPos] = ci;
      else if (arr.length < hs.capacity) arr.push(ci);
      else arr[arr.length - 1] = ci;
      S.cur = ci;
      ensureState();
      ND.save();
      STATE.garageView = 'cars';
      renderActiveApp();
      return;
    }
    if (code === 'open_workshop') {
      if (!hs.hasHomeWs) return;
      closePhone();
      ND.enterGarage?.();
      setTimeout(() => {
        if (ND.RT) ND.RT.sheet = 'workshop';
        document.querySelector('[data-a="openws"], [data-tab="workshop"], [data-sh="workshop"]')?.click();
        ND.ui?.();
      }, 80);
      return;
    }

    // --- Дом (расширение слотов, покупка мастерской, переключение основного дома) ---
    if (code === 'hm_expand') {
      const def = hs.def;
      if (hs.capacity >= def.maxSlots || S.cash < def.slotUpgradeCost) return;
      S.cash -= def.slotUpgradeCost;
      hs.hm.extraSlots[def.id] = (Number(hs.hm.extraSlots[def.id]) || 0) + 1;
      ensureState(); ND.save();
      window.NDAudio?.beep?.(820, 0.14, 'triangle', 0.07);
      renderActiveApp();
      return;
    }
    if (code === 'hm_buy_ws') {
      const def = hs.def;
      if (hs.hasHomeWs || S.cash < def.workshopCost) return;
      S.cash -= def.workshopCost;
      hs.hm.workshops[def.id] = 1;
      ND.save();
      window.NDAudio?.beep?.(880, 0.16, 'triangle', 0.08);
      renderActiveApp();
      return;
    }
    if (code === 'hm_set_main') {
      const hid = btn.dataset.v;
      if (!hs.hm.owned[hid]) return;
      hs.hm.currentId = hid;
      hs.hm.mapDk = getHomeDef(hid).dk || 0;
      ensureState(); ND.save();
      window.NDAudio?.beep?.(680, 0.12, 'triangle', 0.06);
      renderActiveApp();
      return;
    }

    // --- Автосалон (покупка с проверкой вместимости гаража) ---
    if (code === 'sr_buy') {
      const ci = Number(btn.dataset.v);
      const c = cars[ci];
      if (!c || S.o[ci] || hs.parked.length >= hs.capacity || S.cash < c.pr) return;
      S.cash -= c.pr;
      S.o[ci] = 1;
      S.cur = ci;
      if (Array.isArray(hs.hm.parkedCars) && !hs.hm.parkedCars.includes(ci)) hs.hm.parkedCars.push(ci);
      ensureState(); ND.save();
      window.NDAudio?.beep?.(900, 0.16, 'triangle', 0.08);
      renderActiveApp();
      return;
    }

    // --- Аукцион ---
    if (code === 'auc_refresh') { STATE.auctionLots = []; ensureAuctionLots(); renderActiveApp(); return; }
    if (code === 'auc_bid' || code === 'auc_buy') {
      const lot = STATE.auctionLots.find(l => l.id === btn.dataset.v);
      if (!lot || S.o[lot.carIdx] || hs.parked.length >= hs.capacity) return;
      if (code === 'auc_bid') {
        const nextBid = Math.round(lot.bid * 1.08);
        if (S.cash < nextBid || lot.myBid) return;
        S.cash -= nextBid;
        lot.bid = nextBid;
        lot.myBid = true;
        ND.save();
        renderActiveApp();
      } else {
        if (S.cash < lot.buyout) return;
        S.cash -= lot.buyout;
        S.o[lot.carIdx] = 1;
        S.cur = lot.carIdx;
        if (Array.isArray(hs.hm.parkedCars) && !hs.hm.parkedCars.includes(lot.carIdx)) hs.hm.parkedCars.push(lot.carIdx);
        STATE.auctionLots = STATE.auctionLots.filter(l => l.id !== lot.id);
        ensureState(); ND.save();
        window.NDAudio?.beep?.(940, 0.18, 'triangle', 0.08);
        renderActiveApp();
      }
      return;
    }

    // --- Контакты ---
    if (code === 'fr_add') {
      const qTxt = (document.getElementById('phFrSearch')?.value || '').trim();
      if (!qTxt) return;
      window.NDWsSend?.({ t: 'fr_add', query: qTxt });
      ND.say('Заявка отправлена: ' + qTxt, 1.5);
      return;
    }
    if (code === 'fr_acc' || code === 'fr_dec') {
      window.NDWsSend?.({ t: 'fr_rep', fromKey: btn.dataset.v, ok: code === 'fr_acc' });
      setTimeout(renderActiveApp, 300);
      return;
    }
    if (code === 'ct_chat' || code === 'ct_prof') {
      const ost = window.NDOnline?.state || {};
      const src = btn.dataset.src === 'friends' ? (ost.friends || []) : (ost.players || []).filter(p => p.id !== ost.myId && String(p.nick || '').toLowerCase() !== String(S.nick || '').toLowerCase());
      const item = src[Number(btn.dataset.idx)];
      if (!item) return;
      STATE.contactSub = { view: code === 'ct_chat' ? 'chat' : 'profile', target: item };
      renderActiveApp();
      return;
    }
    if (code === 'ct_open_chat' && STATE.contactSub) {
      STATE.contactSub.view = 'chat';
      renderActiveApp();
      return;
    }
    if (code === 'ct_invite_race') {
      const tid = btn.dataset.v; if (!tid) return;
      const q = ND.st(S.cur);
      window.NDWsSend?.({ t: 'chal', to: tid, dk: hs.hm.mapDk || 0, dist: 402, wet: 0, wagerType: 'cash', wagerAmt: 5000, profile: { nick: S.nick, car: S.cur, hp: ND.stats(S.cur).hp, col: q.c || 0, ext: q.ext || {} } });
      ND.say('Приглашение в гонку отправлено', 1.7);
      return;
    }
    if (code === 'dm_send' || code === 'dm_quick') {
      if (!STATE.contactSub?.target) return;
      const txt = code === 'dm_quick' ? btn.dataset.v : (document.getElementById('phDmInp')?.value || '').trim().slice(0, 120);
      if (!txt) return;
      const key = String(STATE.contactSub.target.nick || '').toLowerCase();
      if (!DM_LOG[key]) DM_LOG[key] = [];
      DM_LOG[key].push({ me: 1, txt, ts: Date.now() });
      if (DM_LOG[key].length > 30) DM_LOG[key].shift();
      try { localStorage.setItem(DM_CACHE_KEY, JSON.stringify(DM_LOG)); } catch {}
      renderActiveApp();
      return;
    }

    // --- Кланы и Комнаты ---
    if (code === 'clan_join') {
      const tag = btn.dataset.v;
      const cl = GLOBAL.clans.find(x => x.tag === tag);
      window.NDWsSend?.({ t: 'clan_act', act: 'join', tag });
      if (cl && !S.clan) {
        S.clan = { tag: cl.tag, name: cl.name, col: cl.col, lvl: cl.lvl || 1, bank: cl.bank || 0, rep: cl.rep || 0 };
        ND.save(); renderActiveApp();
      }
      return;
    }
    if (code === 'clan_create') {
      const tag = (document.getElementById('phClTag')?.value || '').toUpperCase().replace(/[^A-ZА-Я0-9]/g, '').slice(0, 4);
      const name = (document.getElementById('phClName')?.value || '').trim().slice(0, 18);
      if (tag.length < 2 || name.length < 2 || S.cash < 25000) return;
      S.cash -= 25000;
      S.clan = { tag, name, col: '#d13b4c', lvl: 1, bank: 0, rep: 0 };
      window.NDWsSend?.({ t: 'clan_act', act: 'create', tag, name, col: '#d13b4c' });
      ND.save(); requestOnlineSync(); renderActiveApp();
      return;
    }
    if (code === 'clan_donate') {
      if (!S.clan || S.cash < 10000) return;
      S.cash -= 10000; S.clan.bank = (S.clan.bank || 0) + 10000; S.clan.rep = (S.clan.rep || 0) + 8;
      window.NDWsSend?.({ t: 'clan_act', act: 'donate', amt: 10000 });
      ND.save(); requestOnlineSync(); renderActiveApp();
      return;
    }
    if (code === 'clan_leave') {
      if (!S.clan) return;
      window.NDWsSend?.({ t: 'clan_act', act: 'leave' });
      S.clan = null; ND.save(); renderActiveApp();
      return;
    }
    if (code === 'rm_mode') { STATE.roomDraft.kind = btn.dataset.k; STATE.roomDraft.mode = btn.dataset.m; renderActiveApp(); return; }
    if (code === 'rm_max') { STATE.roomDraft.maxPlayers = Number(btn.dataset.v) || 4; renderActiveApp(); return; }
    if (code === 'rm_create') {
      const bet = Math.max(0, Math.round(Number(document.getElementById('phRmBet')?.value) || 0));
      STATE.roomDraft.bet = bet;
      const rd = STATE.roomDraft;
      window.NDWsSend?.({ t: 'room_create', kind: rd.kind, mode: rd.mode, dk: hs.hm.mapDk || 0, bet, maxPlayers: rd.maxPlayers });
      hs.hm.atHome = false; ND.save();
      closePhone();
      if (rd.kind === 'drift') window.NDDrift?.enter?.();
      else window.NDR?.enterCity?.(hs.hm.mapDk || 0);
      return;
    }
    if (code === 'rm_join' || code === 'rm_join_code') {
      const cStr = (code === 'rm_join' ? btn.dataset.v : (document.getElementById('phRmCode')?.value || '')).toUpperCase().trim();
      if (cStr.length < 3) return;
      window.NDWsSend?.({ t: 'room_join', code: cStr });
      hs.hm.atHome = false; ND.save();
      closePhone();
    }
  }

  // =========================================================================
  // 10. УДАЛЕНИЕ СТАРЫХ КЕЙСОВ И ВКЛАДОК САЛОНА ИЗ СИСТЕМНЫХ ШТОРОК
  // =========================================================================
  function suppressLegacyShowroomCases() {
    const sb = document.getElementById('sheetBody');
    if (!sb) return;
    // Убираем любые кнопки кейсов и массового открытия x5 вне Браузера
    sb.querySelectorAll('button').forEach(b => {
      const txt = (b.textContent || '').toLowerCase();
      if (/(×|x|х)\s*5|5\s*кейс|открыть\s*5/.test(txt)) b.style.display = 'none';
      if (window.ND?.RT?.sheet === 'shop' && /(кейсы|кейс)/.test(txt)) b.style.display = 'none';
    });
    const oldSingle = document.getElementById('expSingleCaseBox');
    if (oldSingle) oldSingle.remove();
  }

  function install() {
    const ND = getND();
    if (!ND) { setTimeout(install, 120); return; }
    if (ND._phoneOsInstalled) return;
    ND._phoneOsInstalled = true;

    injectStyles();
    ensureState();
    ensurePhoneDom();
    bindWsSync();
    updateStatusBar();
    updateEdgeVisibility();
    setTimeout(requestOnlineSync, 700);

    new MutationObserver(() => updateEdgeVisibility()).observe(document.body, { attributes: true, attributeFilter: ['class'] });
    const sb = document.getElementById('sheetBody');
    if (sb) new MutationObserver(() => suppressLegacyShowroomCases()).observe(sb, { childList: true, subtree: true });

    setInterval(() => {
      if (STATE.open) updateStatusBar();
      updateEdgeVisibility();
    }, 5000);

    // Публичный API новой оболочки телефона
    window.NDPhone = {
      open: openPhone,
      close: closePhone,
      openApp,
      isOpen: () => STATE.open,
      setHandPhoneMounted: v => { STATE.handPhoneMounted = !!v; updateEdgeVisibility(); },
      setAtHome: v => { const st = ensureState(); if (st) { st.hm.atHome = !!v; ND.save(); updateEdgeVisibility(); } },
      getHomeState,
      getGlobalHouses: () => GLOBAL.houses,
      claimHouseLocally: (plotId, ownerInfo) => {
        GLOBAL.houses[plotId] = ownerInfo;
        try { localStorage.setItem(HOUSES_CACHE_KEY, JSON.stringify(GLOBAL.houses)); } catch {}
      },
      notify: (from, text) => {
        STATE.notifications.unshift({ from, time: 'сейчас', text });
        if (STATE.notifications.length > 4) STATE.notifications.pop();
        if (STATE.open && !STATE.unlocked) renderLockAndHomeMeta();
      }
    };

    // Адаптер совместимости для существующих модулей (NDHub)
    window.NDHub = {
      open: tab => openPhone(tab || ''),
      close: closePhone,
      openPhoneApp: tab => openPhone(tab || ''),
      openUnderground: () => openPhone('browser'),
      closeUnderground: closePhone,
      getHomeState,
      onRaceFinishCheck: () => {}
    };
  }

  install();
})();
