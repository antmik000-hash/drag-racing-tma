(() => {
  'use strict';

  const TERR_CACHE_KEY = 'nd_global_terr_cache_v1';
  const CLAN_CACHE_KEY = 'nd_global_clan_cache_v1';
  const HOUSES_CACHE_KEY = 'nd_district_houses_v1';
  const DM_CACHE_KEY = 'nd_phone_dm_v2';
  const CLAN_CHAT_KEY = 'nd_clan_chat_v1';

  const CLAN_COLORS = [
    { id: '#d13b4c', name: 'Багровый' },
    { id: '#e5a443', name: 'Янтарь' },
    { id: '#4da3ff', name: 'Кобальт' },
    { id: '#3cc47c', name: 'Изумруд' },
    { id: '#8a6fe8', name: 'Аметист' },
    { id: '#546685', name: 'Сталь' }
  ];

  const STATE = {
    open: false,
    unlocked: false,
    activeApp: '',          // '' | 'browser' | 'contacts' | 'clans' | 'garage' | 'home' | 'showroom' | 'auction'
    browserTab: 'fav',      // 'fav' | 'cases' | 'illegal' | 'underground' | 'territories'
    brHist: ['fav'],
    brHistIdx: 0,
    clansTab: 'top',        // 'top' | 'my' | 'rooms'
    clanCreateCol: '#d13b4c',
    showroomFilter: 'all',  // 'all' | 'low' | 'mid' | 'top'
    garageView: 'cars',     // 'cars' | 'reserve'
    contactFilter: 'all',   // 'all' | 'online'
    contactQuery: '',
    contactSub: null,       // null | { view: 'chat' | 'profile' | 'invite', target, isFriend }
    inviteDraft: { wager: 5000, dist: 402 },
    rooms: [],
    roomDraft: { kind: 'city', mode: 'free', bet: 0, maxPlayers: 4 },
    caseSpinning: false,
    selectedCaseId: 0,
    lastCaseReward: null,
    selectedHeistIdx: 0,
    auctionLots: [],
    wardrobeSlot: 'top',
    homeTab: 'overview',    // 'overview' | 'interior' | 'trophies'
    dealersTab: 'sell',     // 'sell' | 'buy'
    sellCarIdx: -1,
    bargain: null,          // null | { dealerId, carIdx, offer, maxOffer, patience, maxPatience, walked, msg, step }
    usedLots: [],
    notifications: [],
    handPhoneMounted: false
  };

  const GLOBAL = { territories: {}, clans: [], houses: {}, clanChat: [] };
  let DM_LOG = {};

  try { GLOBAL.territories = JSON.parse(localStorage.getItem(TERR_CACHE_KEY) || '{}') || {}; } catch {}
  try { GLOBAL.clans = JSON.parse(localStorage.getItem(CLAN_CACHE_KEY) || '[]') || []; } catch {}
  try { GLOBAL.houses = JSON.parse(localStorage.getItem(HOUSES_CACHE_KEY) || '{}') || {}; } catch {}
  try { GLOBAL.clanChat = JSON.parse(localStorage.getItem(CLAN_CHAT_KEY) || '[]') || []; } catch {}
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
  function fmtTimeShort(ts) {
    const d = new Date(ts || Date.now());
    return String(d.getHours()).padStart(2, '0') + ':' + String(d.getMinutes()).padStart(2, '0');
  }
  function escHtml(s) {
    return String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  }
  function carImgSrc(ci) {
    const c = getCars()[ci];
    return c?.src || ('cars/car_' + String(ci + 1).padStart(2, '0') + '.webp');
  }

  // Точный класс автомобиля (использует c.cls / NDData.carClass или вычисляет по цене и мощности, чтобы в Автосалоне были ВСЕ классы!)
  function getCarClass(ci, cObj) {
    const c = cObj || getCars()[ci] || {};
    if (c.cls && /^[DCBASX]$/i.test(String(c.cls))) return String(c.cls).toUpperCase();
    if (typeof window.NDData?.carClass === 'function') {
      const k = String(window.NDData.carClass(ci) || '').toUpperCase();
      if (/^[DCBASX]$/.test(k)) return k;
    }
    const pr = Number(c.pr) || 0;
    const hp = Number(c.hp) || 100;
    if (pr >= 3000000 || hp >= 680) return 'X';
    if (pr >= 850000  || hp >= 460) return 'S';
    if (pr >= 240000  || hp >= 310) return 'A';
    if (pr >= 75000   || hp >= 205) return 'B';
    if (pr >= 22000   || hp >= 130) return 'C';
    return 'D';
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
    <symbol id="ph-i-fwd" viewBox="0 0 24 24"><path d="M9 6l6 6-6 6"/></symbol>
    <symbol id="ph-i-signal" viewBox="0 0 24 24"><path d="M4 18v-3M9 18v-6M14 18v-9M19 18V6"/></symbol>
    <symbol id="ph-i-battery" viewBox="0 0 24 24"><rect x="3" y="7" width="16" height="10" rx="2"/><path d="M21 10v4"/><rect x="5.5" y="9.5" width="10" height="5" rx="1" fill="currentColor" stroke="none"/></symbol>
    <symbol id="ph-i-wrench" viewBox="0 0 24 24"><path d="M14.7 6.3a4 4 0 00-5.4 5.4L4 17v3h3l5.3-5.3a4 4 0 005.4-5.4l-2.3 2.3-2.5-2.5 1.8-2.8z"/></symbol>
    <symbol id="ph-i-send" viewBox="0 0 24 24"><path d="M4 12l16-7-4 14-4-5-8-2z"/></symbol>
    <symbol id="ph-i-refresh" viewBox="0 0 24 24"><path d="M20 12a8 8 0 11-2.3-5.6"/><path d="M20 4v5h-5"/></symbol>
    <symbol id="ph-i-phone" viewBox="0 0 24 24"><rect x="6" y="2.5" width="12" height="19" rx="3"/><path d="M10.5 18h3"/></symbol>
    <symbol id="ph-i-check" viewBox="0 0 24 24"><path d="M5 12.5l4.5 4.5L19 7.5"/></symbol>
    <symbol id="ph-i-star" viewBox="0 0 24 24"><polygon points="12,3.5 14.6,8.8 20.5,9.6 16.2,13.8 17.2,19.6 12,16.8 6.8,19.6 7.8,13.8 3.5,9.6 9.4,8.8"/></symbol>
    <symbol id="ph-i-flag" viewBox="0 0 24 24"><path d="M5 20V4h11l-2.2 4.5L16 13H5"/></symbol>
    <symbol id="ph-i-bolt" viewBox="0 0 24 24"><polygon points="13,2 4.5,13.5 11.5,13.5 11,22 19.5,10.5 12.5,10.5"/></symbol>
    <symbol id="ph-i-room" viewBox="0 0 24 24"><rect x="3.5" y="5" width="17" height="14" rx="2.5"/><path d="M9 12h6M12 9v6"/></symbol>
    <symbol id="ph-i-wardrobe" viewBox="0 0 24 24"><path d="M8 5l4 2 4-2 4 3-2 4-2-1v9H8v-9l-2 1-2-4 4-3z"/></symbol>
    <symbol id="ph-i-dealers" viewBox="0 0 24 24"><path d="M3 10l4-4h5l3 3-4 4-2-2"/><path d="M21 10l-4-4h-3l-5 5 4 4 4-4 4-1z"/><path d="M7 15l4 4 6-6"/></symbol>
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
    try{ if (window.Telegram?.WebApp?.initData) document.body.classList.add('tg-app'); }catch(e){}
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

      body.nd-clean-hud #nav,
      body.nd-clean-hud #hubFab,
      body.nd-clean-hud #ndPhoneNav,
      body.nd-clean-hud #ndMapDock,
      body.nd-clean-hud #ndQuickRaceBtn{
        display:none!important;
      }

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
      .nd-phone-ov.is-open{transform:none;opacity:1;pointer-events:auto;border-radius:0}

      .ph-svg{
        width:22px;height:22px;stroke:currentColor;fill:none;
        stroke-width:1.75;stroke-linecap:round;stroke-linejoin:round;flex-shrink:0;
      }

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
      .nd-phone-ov.is-unlocked .ph-lock{transform:translateY(-102%);opacity:0;pointer-events:none}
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
      .ic-wardrobe{background:linear-gradient(145deg,#526382,#263045)}
      .ic-dealers{background:linear-gradient(145deg,#b84b3e,#6e221b)}
      .ph-swatch-box{width:42px;height:42px;border-radius:11px;flex-shrink:0;border:1.5px solid rgba(255,255,255,.16);overflow:hidden;display:grid;place-items:center;position:relative}
      .ph-swatch-box img{width:100%;height:100%;object-fit:contain;display:block}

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
      .ph-icon-btn:disabled{opacity:.38;cursor:not-allowed;transform:none}


      .ph-app-scroll>*{flex-shrink:0}

      .ph-outfit-prev{height:300px;margin-top:10px;overflow:hidden;background:radial-gradient(70% 60% at 50% 40%,#1b2540,#0a0e18);clip-path:polygon(0 0,calc(100% - 12px) 0,100% 12px,100% 100%,12px 100%,0 calc(100% - 12px))}
      .ph-swatch-box svg{width:100%;height:100%;display:block}
      .ph-swatch-box{overflow:hidden}
      .ph-av-img{overflow:hidden;padding:0;width:48px;height:48px}
      .ph-av-svg{width:100%;height:100%;display:block}
      body.tg-app .ph-status{display:none}
      body.tg-app .ph-app-view{padding-top:0}
      .ph-grid2>.ph-btn{white-space:normal;line-height:1.2;min-height:44px}
      .ph-app-scroll{
        flex:1;overflow-y:auto;-webkit-overflow-scrolling:touch;
        padding:14px 16px calc(58px + env(safe-area-inset-bottom, 0px));
        display:flex;flex-direction:column;gap:12px;
      }

      .ph-sec{margin:4px 0 0;font:700 14px/1.2 var(--os-font);color:var(--os-amber);letter-spacing:.2px}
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
      .ph-safari-bar{display:flex;align-items:center;gap:6px}
      .ph-urlbar{
        flex:1;min-width:0;display:flex;align-items:center;gap:8px;min-height:44px;padding:0 12px;
        border-radius:12px;background:#182032;border:1px solid var(--os-line);
        font:500 14px/1 var(--os-mono);color:#d4def2;overflow:hidden;
      }
      .ph-urlbar span{white-space:nowrap;overflow:hidden;text-overflow:ellipsis}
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
        padding:15px;border-radius:14px;background:var(--os-card);border:1px solid var(--os-line);
        display:flex;flex-direction:column;justify-content:space-between;gap:8px;
        font:600 15px/1.2 var(--os-font);color:var(--os-fg);
      }
      .ph-fav-tile small{font-size:13px;font-weight:400;color:var(--os-mut)}
      .ph-fav-tile:active{background:var(--os-card2);transform:scale(.98)}
      .ph-fav-tile .ph-svg{width:24px;height:24px;color:var(--os-amber)}

      /* Кейсер (строго x1 с анимацией ленты и таблицей шансов) */
      .ph-reel-vp{
        position:relative;width:100%;height:122px;border-radius:12px;overflow:hidden;
        background:#0b0f18;border:1.5px solid var(--os-line);
      }
      .ph-reel-track{display:flex;align-items:center;gap:8px;height:100%;padding:0 10px;will-change:transform}
      .ph-reel-item{
        width:100px;height:96px;flex-shrink:0;border-radius:10px;padding:8px;box-sizing:border-box;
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
      .ph-odds{display:grid;grid-template-columns:repeat(3,1fr);gap:6px;text-align:center}
      .ph-odds>div{padding:8px 6px;border-radius:10px;background:#0e131e;border:1px solid #222b40}
      .ph-odds span{display:block;font-size:12px;color:var(--os-mut)}
      .ph-odds b{display:block;font:700 14px/1.2 var(--os-mono);margin-top:2px}
      .ph-hist-row{
        display:flex;align-items:center;justify-content:space-between;gap:8px;
        padding:8px 10px;border-radius:10px;background:#101521;border:1px solid #20293d;font-size:13px;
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

      /* Контакты, сообщения и клановый чат */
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
        display:flex;flex-direction:column;gap:8px;min-height:170px;max-height:280px;
        overflow-y:auto;padding:12px;border-radius:12px;background:#0c1019;border:1px solid var(--os-line);
      }
      .ph-msg{padding:9px 12px;border-radius:12px;font-size:14px;max-width:86%;line-height:1.35}
      .ph-msg.me{align-self:flex-end;background:#22395c;color:#f2f6ff}
      .ph-msg.them{align-self:flex-start;background:#192030;color:#d6deee}
      .ph-msg small{display:block;font:500 11px/1 var(--os-mono);opacity:.65;margin-top:4px}

      /* Палитра цветов клана */
      .ph-swatches{display:flex;gap:8px;flex-wrap:wrap}
      .ph-swatch{
        width:44px;height:44px;border-radius:11px;border:2px solid transparent;cursor:pointer;padding:0;
      }
      .ph-swatch.on{border-color:#f5f7fc;box-shadow:0 0 0 2px rgba(229,164,67,.55)}
      .ph-clan-tag{
        display:inline-flex;align-items:center;padding:4px 8px;border-radius:7px;
        font:700 12px/1 var(--os-mono);color:#fff;flex-shrink:0;
      }

      /* Полноэкранная кинематографичная анимация открытия авто-кейса: двери -> тень машины -> вспышка редкости -> машина */
      .ph-rev-ov{
        position:fixed;inset:0;z-index:210;
        background:radial-gradient(85% 75% at 50% 45%,#151b2c,#05070d 78%);
        display:flex;flex-direction:column;align-items:center;justify-content:center;
        padding:20px;overflow:hidden;opacity:0;pointer-events:none;
        transition:opacity .28s ease;
      }
      .ph-rev-ov.is-on{opacity:1;pointer-events:auto}
      .ph-rev-stage{
        position:relative;width:100%;max-width:420px;height:250px;
        border-radius:18px;overflow:hidden;
        background:radial-gradient(80% 85% at 50% 65%,#1a2236,#070a12);
        border:1.5px solid var(--rev-col, #e5a443);
        box-shadow:0 0 42px var(--rev-glow, rgba(229,164,67,.28)),0 20px 50px rgba(0,0,0,.78);
        display:flex;align-items:center;justify-content:center;
      }
      .ph-rev-rays{
        position:absolute;inset:-40%;pointer-events:none;opacity:0;
        background:conic-gradient(from 0deg, transparent 0deg, var(--rev-glow, rgba(229,164,67,.35)) 18deg, transparent 36deg, transparent 72deg, var(--rev-glow, rgba(229,164,67,.35)) 90deg, transparent 108deg, transparent 144deg, var(--rev-glow, rgba(229,164,67,.35)) 162deg, transparent 180deg, transparent 216deg, var(--rev-glow, rgba(229,164,67,.35)) 234deg, transparent 252deg, transparent 288deg, var(--rev-glow, rgba(229,164,67,.35)) 306deg, transparent 324deg);
        animation:phRaySpin 11s linear infinite;
        transition:opacity .55s ease;
      }
      .ph-rev-ov.is-revealed .ph-rev-rays{opacity:1}

      .ph-rev-skip{position:absolute;top:calc(14px + env(safe-area-inset-top, 0px));right:16px;z-index:5;padding:9px 16px;border-radius:999px;background:rgba(255,255,255,.08);border:1px solid rgba(255,255,255,.2);color:#e9eef9;font:600 13px/1 var(--os-font);cursor:pointer}
      .ph-rev-ov:not(.is-doors-open) .ph-rev-stage{animation:phRevShake .11s linear infinite}
      .ph-rev-ov:not(.is-revealed) .ph-rev-rays{opacity:.38;animation-duration:3.2s}
      @keyframes phRevShake{0%{transform:translate(0,0)}25%{transform:translate(1.5px,-1px)}50%{transform:translate(-1px,1.5px)}75%{transform:translate(1px,1px)}100%{transform:translate(0,0)}}
      @keyframes phRaySpin{to{transform:rotate(360deg)}}
      .ph-rev-floor{
        position:absolute;left:10%;right:10%;bottom:26px;height:26px;border-radius:50%;
        background:radial-gradient(50% 50% at 50% 50%,var(--rev-glow, rgba(229,164,67,.48)),transparent 72%);
        filter:blur(6px);pointer-events:none;
      }
      .ph-rev-door-l,.ph-rev-door-r{
        position:absolute;top:0;bottom:0;width:51%;z-index:6;
        background:repeating-linear-gradient(90deg,#1a2232 0px,#1a2232 18px,#131926 18px,#131926 24px);
        border:1px solid #2e3b56;
        transition:transform .85s cubic-bezier(.22,.9,.24,1);
      }
      .ph-rev-door-l{left:0;border-right:2px solid var(--rev-col, #e5a443)}
      .ph-rev-door-r{right:0;border-left:2px solid var(--rev-col, #e5a443)}
      .ph-rev-ov.is-doors-open .ph-rev-door-l{transform:translateX(-102%)}
      .ph-rev-ov.is-doors-open .ph-rev-door-r{transform:translateX(102%)}
      .ph-rev-car{
        position:relative;z-index:3;max-width:86%;max-height:76%;object-fit:contain;
        transform:scale(.62) translateY(14px);opacity:0;
        filter:brightness(0) contrast(1.4) drop-shadow(0 0 22px var(--rev-col, #e5a443));
        transition:transform 1.05s cubic-bezier(.16,.88,.24,1),opacity .55s ease,filter .65s ease;
      }
      .ph-rev-ov.is-shadow .ph-rev-car{
        transform:scale(.94) translateY(0);opacity:1;
        filter:brightness(0) contrast(1.45) drop-shadow(0 0 28px var(--rev-col, #e5a443));
      }
      .ph-rev-ov.is-revealed .ph-rev-car{
        transform:scale(1.02) translateY(0);opacity:1;
        filter:brightness(1.04) contrast(1.04) drop-shadow(0 12px 24px rgba(0,0,0,.85)) drop-shadow(0 0 20px var(--rev-glow, rgba(229,164,67,.55)));
      }
      .ph-rev-flash{
        position:absolute;inset:0;z-index:7;pointer-events:none;
        background:radial-gradient(circle at 50% 50%,#ffffff,var(--rev-col, #e5a443) 45%,transparent 78%);
        opacity:0;
      }
      .ph-rev-flash.boom{animation:phFlashBoom .72s ease-out forwards}
      @keyframes phFlashBoom{0%{opacity:0;transform:scale(.5)}22%{opacity:.95;transform:scale(1.15)}100%{opacity:0;transform:scale(1.45)}}
      .ph-rev-sparks{position:absolute;inset:0;z-index:5;pointer-events:none;overflow:hidden}
      .ph-rev-spark{
        position:absolute;left:50%;top:52%;width:7px;height:7px;border-radius:50%;
        background:var(--rev-col, #e5a443);box-shadow:0 0 10px var(--rev-col, #e5a443);
        animation:phSparkFly .95s cubic-bezier(.16,.84,.32,1) forwards;
      }
      @keyframes phSparkFly{
        0%{opacity:1;transform:translate(-50%,-50%) scale(1)}
        100%{opacity:0;transform:translate(calc(-50% + var(--sx)),calc(-50% + var(--sy))) scale(.2)}
      }
      .ph-rev-info{
        width:100%;max-width:420px;margin-top:16px;
        display:flex;flex-direction:column;gap:10px;text-align:center;
        opacity:0;transform:translateY(14px);
        transition:opacity .45s ease,transform .45s ease;
      }
      .ph-rev-ov.is-revealed .ph-rev-info{opacity:1;transform:none}
      .ph-rev-status{
        margin-top:14px;font:700 14px/1.2 var(--os-mono);letter-spacing:1.2px;
        color:var(--rev-col, #e5a443);text-transform:uppercase;
      }

      .ph-homebar{
        position:absolute;left:0;right:0;bottom:0;z-index:16;
        height:calc(36px + env(safe-area-inset-bottom, 0px));
        display:flex;align-items:flex-end;justify-content:center;
        padding-bottom:calc(10px + env(safe-area-inset-bottom, 0px));
        background:linear-gradient(180deg,transparent,rgba(9,12,18,.94) 55%);
        cursor:pointer;
      }
      .ph-homebar i{width:132px;height:5px;border-radius:3px;background:rgba(240,243,250,.78);display:block}

      /* ===== Оболочка телефона: техно-нуар (угловые срезы, неоновая кромка, сканлайны) ===== */
      :root{--os-cut:12px;--os-neon:#f2c04a;--os-neon2:#35d0ff}
      .nd-phone-ov{background:radial-gradient(120% 70% at 80% -10%,rgba(53,208,255,.10),transparent 55%),radial-gradient(90% 60% at 0% 100%,rgba(242,192,74,.10),transparent 60%),#07090f}
      .nd-phone-ov::after{content:"";position:absolute;inset:0;pointer-events:none;z-index:30;opacity:.07;background:repeating-linear-gradient(0deg,#fff 0 1px,transparent 1px 3px);mix-blend-mode:overlay}
      .ph-card{border:none;border-left:3px solid var(--os-neon);border-radius:0;
        background:linear-gradient(135deg,rgba(27,35,53,.96),rgba(15,20,32,.96));
        clip-path:polygon(0 0,calc(100% - var(--os-cut)) 0,100% var(--os-cut),100% 100%,var(--os-cut) 100%,0 calc(100% - var(--os-cut)));
        box-shadow:inset 0 1px 0 rgba(255,255,255,.06)}
      .ph-card.is-active{border-left-color:var(--os-neon2)}
      .ph-btn{border-radius:0;text-transform:uppercase;letter-spacing:.6px;font-weight:700;font-size:12.5px;
        clip-path:polygon(0 0,calc(100% - 9px) 0,100% 9px,100% 100%,9px 100%,0 calc(100% - 9px))}
      .ph-btn.primary{background:linear-gradient(135deg,#f2c04a,#c98a1c);color:#14100a;border-color:transparent}
      .ph-pill{border-radius:0;letter-spacing:.5px;text-transform:uppercase;font-size:11px;
        clip-path:polygon(0 0,calc(100% - 6px) 0,100% 6px,100% 100%,6px 100%,0 calc(100% - 6px))}
      .ph-app-hdr{background:linear-gradient(180deg,#121a2a,#0c121e);border-bottom:none;position:relative}
      .ph-app-hdr::after{content:"";position:absolute;left:0;right:0;bottom:0;height:2px;background:linear-gradient(90deg,var(--os-neon),var(--os-neon2) 60%,transparent)}
      .ph-app-hdr h2{text-transform:uppercase;letter-spacing:1.4px;font-size:16px}
      .ph-icon-btn{border-radius:0;clip-path:polygon(0 0,calc(100% - 8px) 0,100% 8px,100% 100%,8px 100%,0 calc(100% - 8px))}
      .ph-app-icon{border-radius:0!important;clip-path:polygon(0 0,calc(100% - 14px) 0,100% 14px,100% 100%,14px 100%,0 calc(100% - 14px));box-shadow:inset 0 0 0 1px rgba(255,255,255,.18),inset 0 -14px 22px rgba(0,0,0,.35)}
      .ph-app-tile span:last-child{text-transform:uppercase;letter-spacing:.8px;font-size:11px}
      .ph-sec{text-transform:uppercase;letter-spacing:1.6px;font-size:12px;color:var(--os-neon2)}
      .ph-meter{border-radius:0;height:6px}
      .ph-meter>i{background:linear-gradient(90deg,var(--os-neon2),var(--os-neon))}
      .ph-lock-time{font-weight:200;text-shadow:0 0 24px rgba(53,208,255,.35)}
      .ph-notif{border-radius:0;border-left:3px solid var(--os-neon2);clip-path:polygon(0 0,calc(100% - 10px) 0,100% 10px,100% 100%,0 100%)}
    `;
    document.head.appendChild(st);
  }

  // =========================================================================
  // 3. ОЧИСТКА БЕЛЫХ ПОДЛОЖЕК У КАСТОМНЫХ СПРАЙТОВ АВТО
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
    if (!E.projects) E.projects = {};
    if (!E.pawns) E.pawns = {};
    if (!E.taxBanks) E.taxBanks = {};
    if (!Array.isArray(E.caseHistory)) E.caseHistory = [];

    const def = getHomeDef(E.home.currentId);
    if (def?.hasBuiltInWorkshop) E.home.workshops[def.id] = 1;
    S.garageTheme = def?.theme || 'box';

    const { parked, reserve, capacity } = window.NDData?.syncParkedCars
      ? window.NDData.syncParkedCars(S)
      : { parked: [S.cur || 0], reserve: [], capacity: def?.baseSlots || 2 };
    S.garSlots = capacity;

    if (S.st && typeof S.st === 'object') {
      for (const k in S.st) {
        const q = S.st[k];
        if (q && q.u && q.ugBonusHp) {
          try { Object.defineProperty(q.u, '_ugBonusHp', { value: Number(q.ugBonusHp) || 0, writable: true, enumerable: false, configurable: true }); } catch {}
        }
      }
    }

    // Накопление налога с захваченных территорий
    const now = Date.now();
    Object.keys(GLOBAL.territories || {}).forEach(dk => {
      const t = GLOBAL.territories[dk];
      if (!t || !t.ownerNick) return;
      if (t.ownerNick.toLowerCase() === String(S.nick || '').toLowerCase()) {
        if (!E.taxBanks[dk]) E.taxBanks[dk] = { bank: 0, lastTick: now };
        const mins = Math.floor((now - (E.taxBanks[dk].lastTick || now)) / 60000);
        if (mins >= 1) {
          E.taxBanks[dk].bank = Math.min(250000, (E.taxBanks[dk].bank || 0) + mins * (550 + Number(dk) * 200));
          E.taxBanks[dk].lastTick = now;
        }
      }
    });

    return { E, hm: E.home, def, parked, reserve, capacity, hasHomeWs: !!(def?.hasBuiltInWorkshop || E.home.workshops[def?.id]) };
  }

    function dealerAvatar(dl) {
    const s = String((dl && (dl.id || dl.name)) || 'x'); let h = 0;
    for (let i = 0; i < s.length; i++) h = (h * 31 + s.charCodeAt(i)) >>> 0;
    const skins = ['#e3b894', '#c98f68', '#a8694a', '#f0cdb0'], hairs = ['#17130f', '#3a2a1c', '#6b4a2a', '#8a8a90'];
    const skin = skins[h % 4], hair = hairs[(h >> 3) % 4], acc = (dl && dl.accent) || '#e5a443';
    const hairPath = [ 'M12 20c0-8 5-12 10-12s10 4 10 12c-3-4-7-5-10-5s-7 1-10 5z', 'M11 22c-1-9 4-14 11-14s12 5 11 14c-1-4-3-6-4-7-4 2-10 2-14 0-1 1-3 3-4 7z', 'M13 18c1-6 5-9 9-9s8 3 9 9c-4-2-6-3-9-3s-5 1-9 3z' ][(h >> 5) % 3];
    return `<svg viewBox="0 0 44 44" class="ph-av-svg" aria-hidden="true"><defs><linearGradient id="avg${h}" x1="0" y1="0" x2="1" y2="1"><stop offset="0" stop-color="#27324a"/><stop offset="1" stop-color="#0f1522"/></linearGradient></defs><rect width="44" height="44" fill="url(#avg${h})"/><path d="M3 44c0-9 8-14 19-14s19 5 19 14z" fill="${acc}" opacity=".92"/><path d="M17 30l5 6 5-6z" fill="#0f1522" opacity=".5"/><path d="M18 26h8v6l-4 3-4-3z" fill="${skin}"/><path d="M13 19c0-6 4-10 9-10s9 4 9 10c0 6-4 11-9 11s-9-5-9-11z" fill="${skin}"/><path d="${hairPath}" fill="${hair}"/><path d="M18 21h3M23 21h3" stroke="#2a1d14" stroke-width="1.4" stroke-linecap="round"/><path d="M20 26.5q2 1.2 4 0" stroke="#7a4a35" stroke-width="1.1" fill="none" stroke-linecap="round"/></svg>`;
  }

  function getHomeState() {
    const st = ensureState();
    if (!st) return { E: {}, hm: { atHome: true, currentId: 'apt_1', owned: { apt_1: 1 }, mapDk: 0 }, def: getHomeDef('apt_1'), parked: [], reserve: [], capacity: 2, hasHomeWs: false };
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
      window.NDWsSend?.({ t: 'clan_sync', tag: cl.tag, name: cl.name || cl.tag, col: cl.col || '#d13b4c', bank: Number(cl.bank) || 0, rep: Number(cl.rep) || 0, lvl: Number(cl.lvl) || 1 });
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
      } else if (msg.t === 'clan_chat' && msg.item) {
        GLOBAL.clanChat.push(msg.item);
        if (GLOBAL.clanChat.length > 40) GLOBAL.clanChat.shift();
        try { localStorage.setItem(CLAN_CHAT_KEY, JSON.stringify(GLOBAL.clanChat)); } catch {}
        if (STATE.open && STATE.activeApp === 'clans' && STATE.clansTab === 'my') renderActiveApp();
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

  function ensureUsedMarketLots(forceRefresh = false) {
    const now = Date.now();
    if (!forceRefresh && STATE.usedLots.length && STATE.usedLots.some(l => l.expiresAt > now)) return STATE.usedLots;
    const cars = getCars();
    if (!cars.length) return [];
    const sellers = ['Олег с Авито', 'Серый перекуп', 'Гараж на Юге', 'Дэн Промзона', 'Макс Перегон'];
    const defectKeys = Object.keys(getExp().USED_DEFECTS || { turbo_wear: 1, clutch_slip: 1, bad_align: 1, engine_knock: 1 });
    const pool = cars.map((c, idx) => ({ c, idx })).filter(x => x.c && !x.c.isSpeedKing && (x.c.pr || 0) >= 14000);
    const lots = [];
    for (let k = 0; k < Math.min(4, pool.length); k++) {
      const pick = pool[Math.floor(Math.random() * pool.length)];
      if (lots.some(x => x.carIdx === pick.idx)) continue;
      const discount = 0.68 + Math.random() * 0.14; // 18–32% дешевле автосалона
      const hasDefect = Math.random() < 0.58;
      const defectId = hasDefect ? defectKeys[Math.floor(Math.random() * defectKeys.length)] : '';
      const notes = [
        '«Не бита, не крашена, сел и поехал»',
        '«Стояла в тёплом боксе, срочная продажа»',
        '«Едет бодро, торг у капота минимальный»',
        '«Пригнана ночью, документы на руках»'
      ];
      lots.push({
        id: 'used_' + now + '_' + k,
        carIdx: pick.idx,
        seller: sellers[k % sellers.length],
        note: notes[k % notes.length],
        price: Math.max(8000, Math.round((pick.c.pr || 25000) * discount)),
        marketPrice: Number(pick.c.pr) || 25000,
        defectId,
        expiresAt: now + 300000
      });
    }
    STATE.usedLots = lots;
    return STATE.usedLots;
  }

  // =========================================================================
  // 6. КЕЙСЕР — СТАРЫЕ АВТО-КЕЙСЫ (ТОЛЬКО МАШИНЫ, СНАЧАЛА ТЕНЬ -> РЕДКОСТЬ -> МАШИНА)
  // =========================================================================
  // Настоящий рандомайзер редкостей (честная казино-экономика: чаще обычный дроп ниже цены кейса,
  // а Эпик / Легенда / Мифик — реально редкий и ценный занос!)
  const RARITY_TIERS = [
    { id: 'common', label: 'ОБЫЧНАЯ',     chance: 0.620, minMul: 0.14, maxMul: 0.56, col: '#4da3ff', glow: 'rgba(77,163,255,0.45)'  },
    { id: 'rare',   label: 'РЕДКАЯ',      chance: 0.240, minMul: 0.58, maxMul: 1.04, col: '#3cc47c', glow: 'rgba(60,196,124,0.48)'  },
    { id: 'epic',   label: 'ЭПИЧЕСКАЯ',   chance: 0.095, minMul: 1.10, maxMul: 1.95, col: '#a36bf5', glow: 'rgba(163,107,245,0.52)' },
    { id: 'legend', label: 'ЛЕГЕНДАРНАЯ', chance: 0.038, minMul: 2.05, maxMul: 3.90, col: '#e5a443', glow: 'rgba(229,164,67,0.58)'  },
    { id: 'mythic', label: 'МИФИЧЕСКАЯ',  chance: 0.007, minMul: 4.00, maxMul: 99.0, col: '#ff3b52', glow: 'rgba(255,59,82,0.68)'   }
  ];

  function getCarOnlyCasesList() {
    const raw = Array.isArray(window.NDData?.CASES) ? window.NDData.CASES : [];
    const autoRaw = raw[3] || {};
    const hyperRaw = raw[4] || {};
    const autoPrice = Number(autoRaw.pr ?? autoRaw.price) || 195000;
    const hyperPrice = Number(hyperRaw.pr ?? hyperRaw.price) || 28000000;

    return [
      {
        id: 'car_street', saveIdx: -1,
        name: 'УЛИЧНЫЙ АВТО-КЕЙС',
        price: 55000,
        accent: '#4da3ff',
        desc: 'Только машины (классы D–A). Рандомайзер редкостей от Обычной до Мифической.'
      },
      {
        id: 'car_auto', saveIdx: 3,
        name: String(autoRaw.n || 'АВТО-КЕЙС').replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, '').trim(),
        price: autoPrice,
        accent: '#3cc47c',
        desc: 'Только машины (классы C–S). Использует ваши накопленные Авто-кейсы.'
      },
      {
        id: 'car_sport', saveIdx: -1,
        name: 'СПОРТ-КОНТЕЙНЕР',
        price: 750000,
        accent: '#a36bf5',
        desc: 'Только спорткары и купе (классы B–X). Реальный риск и редкие джекпоты.'
      },
      {
        id: 'car_super', saveIdx: -1,
        name: 'СУПЕРКАР-КОНТЕЙНЕР',
        price: 3800000,
        accent: '#e5a443',
        desc: 'Только суперкары (классы A–X). Высокий риск, шанс выбить флагман.'
      },
      {
        id: 'car_hyper', saveIdx: 4,
        name: String(hyperRaw.n || 'ГИПЕР-КЕЙС').replace(/[\u{1F300}-\u{1FAFF}\u2600-\u27BF]/gu, '').trim(),
        price: hyperPrice,
        accent: '#ff3b52',
        desc: 'Только элитные гиперкары. Мифический дроп (0.7%) — топ-суперкары игры.'
      }
    ];
  }

  function rollCarOnlyFromCase(cm) {
    const cars = getCars();
    const isMoto = car => /moto|байк|мото|kawasaki|yamaha|ducati|hayabusa|harley|h2r/i.test((car?.n || '') + ' ' + (car?.cat || '') + ' ' + (car?.t || ''));
    const allValid = cars
      .map((c, idx) => ({ c, idx, pr: Number(c?.pr) || 12000 }))
      .filter(x => x.c && !x.c.isSpeedKing && !isMoto(x.c))
      .sort((a, b) => a.pr - b.pr);

    // 1. Честный случайный ролл редкости (казино-вероятности: 62% / 24% / 9.5% / 3.8% / 0.7%)
    const r = Math.random();
    let acc = 0;
    let rarity = RARITY_TIERS[0];
    for (const t of RARITY_TIERS) {
      acc += t.chance;
      if (r <= acc) { rarity = t; break; }
    }

    // 2. Подбираем пул машин строго по ценовому коридору выпавшей редкости относительно цены кейса
    const loPr = cm.price * rarity.minMul;
    const hiPr = cm.price * rarity.maxMul;
    let pool = allValid.filter(x => x.pr >= loPr && x.pr <= hiPr);

    // Если в точном окне нет машин — берём ближайшие ПО КВАНТИЛЮ редкости, не завышая цену для Common!
    if (!pool.length && allValid.length) {
      const targetPr = cm.price * ((rarity.minMul + Math.min(rarity.maxMul, 6.0)) * 0.5);
      if (rarity.id === 'common') {
        const cheaper = allValid.filter(x => x.pr < cm.price * 0.75);
        pool = cheaper.length ? cheaper.slice(-Math.min(10, cheaper.length)) : allValid.slice(0, Math.min(8, allValid.length));
      } else if (rarity.id === 'mythic' || rarity.id === 'legend') {
        const expensive = allValid.filter(x => x.pr >= cm.price * 1.4);
        pool = expensive.length ? expensive : allValid.slice(-Math.min(6, allValid.length));
      } else {
        const sortedByDist = [...allValid].sort((a, b) => Math.abs(a.pr - targetPr) - Math.abs(b.pr - targetPr));
        pool = sortedByDist.slice(0, Math.min(8, sortedByDist.length));
      }
    }

    const pick = pool.length
      ? pool[Math.floor(Math.random() * pool.length)]
      : { c: cars[0] || { n: 'Авто', hp: 110, pr: 15000 }, idx: 0, pr: 15000 };

    // Честный выкуп 65% от рыночной стоимости выпавшей машины (БЕЗ искусственного пола!)
    const sellPrice = Math.max(2500, Math.round(pick.pr * 0.65));
    return { carIdx: pick.idx, car: pick.c, price: pick.pr, sellPrice, rarity };
  }

  function ensureRevealOverlay() {
    let ov = document.getElementById('phCaseRevealOv');
    if (!ov) {
      ov = document.createElement('div');
      ov.id = 'phCaseRevealOv';
      ov.className = 'ph-rev-ov';
      document.body.appendChild(ov);
    }
    return ov;
  }

  function startSingleCaseAnimation(casePos, buyWithCash) {
    if (STATE.caseSpinning) return;
    const ND = getND(); if (!ND) return;
    const list = getCarOnlyCasesList();
    const cm = list[casePos] || list[0];
    if (!cm) return;
    if (!Array.isArray(ND.S.cases)) ND.S.cases = [0, 0, 0, 0, 0];

    const hasOwned = cm.saveIdx >= 0 && (ND.S.cases[cm.saveIdx] || 0) > 0;
    if (hasOwned && !buyWithCash) {
      ND.S.cases[cm.saveIdx]--;
    } else {
      if (ND.S.cash < cm.price) return;
      ND.S.cash -= cm.price;
    }
    ND.save();
    updateStatusBar();

    STATE.caseSpinning = true;
    const tids = []; let revealed = false;
    const T = (fn, ms) => tids.push(setTimeout(fn, ms));
    const drop = rollCarOnlyFromCase(cm);
    const rar = drop.rarity;
    const alreadyOwned = !!ND.S.o[drop.carIdx];
    const cls = getCarClass(drop.carIdx, drop.car);
    const ratio = (drop.price / Math.max(1, cm.price)).toFixed(1);
    const isProfit = drop.price >= cm.price;

    const ov = ensureRevealOverlay();
    ov.style.setProperty('--rev-col', rar.col);
    ov.style.setProperty('--rev-glow', rar.glow);
    ov.className = 'ph-rev-ov is-on';

    ov.innerHTML = `
      <div class="ph-rev-stage">
        <div class="ph-rev-rays"></div>
        <div class="ph-rev-floor"></div>
        <div class="ph-rev-sparks" id="phRevSparks"></div>
        <img class="ph-rev-car" id="phRevCarImg" src="${carImgSrc(drop.carIdx)}" alt="${escHtml(drop.car.n)}">
        <div class="ph-rev-door-l"></div>
        <div class="ph-rev-door-r"></div>
        <div class="ph-rev-flash" id="phRevFlash"></div>
      </div>
      <button class="ph-rev-skip" id="phRevSkip" type="button">Пропустить</button>
      <div class="ph-rev-status" id="phRevStatus">ВСКРЫТИЕ КОНТЕЙНЕРА...</div>
      <div class="ph-rev-info" id="phRevInfo">
        <div class="ph-row" style="justify-content:center;gap:8px">
          <span class="ph-pill amb" style="border-color:${rar.col};color:${rar.col}">${escHtml(rar.label)}</span>
          <span class="ph-pill ${isProfit ? 'ok' : 'blu'}">${isProfit ? `ОКУП x${ratio}` : `КЛАСС ${cls}`}</span>
        </div>
        <div style="font-size:21px;font-weight:800;color:#fff">${escHtml(drop.car.n)}</div>
        <div class="ph-mut ph-mono">Класс ${cls} · ${drop.car.hp || 150} л.с. · Рынок: ${fmtCash(drop.price)}</div>
        <div class="ph-grid2" style="margin-top:6px">
          <button class="ph-btn primary" id="phRevKeep">${alreadyOwned ? `В коллекцию (+${fmtCash(drop.sellPrice)})` : 'Забрать в гараж'}</button>
          <button class="ph-btn good" id="phRevSell">Продать · ${fmtCash(drop.sellPrice)}</button>
        </div>
      </div>`;

    // Сразу очищаем белый фон спрайта, чтобы и тень, и сама машина были идеально прозрачными
    const imgEl = ov.querySelector('#phRevCarImg');
    if (window.NDDoorFlow?.prepareCarCutout) {
      window.NDDoorFlow.prepareCarCutout(drop.carIdx).then(cut => {
        if (cut?.bodyCanvas && imgEl) {
          try { imgEl.src = cut.bodyCanvas.toDataURL('image/png'); } catch {}
        }
      });
    } else if (carImgSrc(drop.carIdx).includes('cars/custom/')) {
      cleanWhiteBgDataUrl(carImgSrc(drop.carIdx), url => { if (imgEl) imgEl.src = url; });
    }

    const stTxt = ov.querySelector('#phRevStatus');
    const flashEl = ov.querySelector('#phRevFlash');
    const sparksEl = ov.querySelector('#phRevSparks');

    // ЭТАП 1 (150 мс): Разъезжаются створки контейнера
    T(() => {
      window.NDAudio?.bumpThump?.(0.5);
      ov.classList.add('is-doors-open');
      if (stTxt) stTxt.textContent = 'КТО ВНУТРИ?...';
    }, 180);

    // ЭТАП 2 (750 мс): Выезжает ЧЁРНАЯ ТЕНЬ (силуэт) машины в лучах редкости
    T(() => {
      window.NDAudio?.beep?.(340, 0.14, 'triangle', 0.06);
      ov.classList.add('is-shadow');
    }, 760);

    T(() => { window.NDAudio?.beep?.(460, 0.12, 'triangle', 0.06); }, 1450);

    // ЭТАП 3 (2200 мс): Вспышка редкости, взрыв искр и проявление самой машины!
    const reveal = () => {
      if (revealed) return; revealed = true;
      const sk = ov.querySelector('#phRevSkip'); if (sk) sk.style.display = 'none';
      if (flashEl) flashEl.classList.add('boom');
      if (sparksEl) {
        let spHtml = '';
        for (let k = 0; k < 28; k++) {
          const ang = (k / 28) * Math.PI * 2 + (Math.random() - 0.5) * 0.25;
          const dist = 85 + Math.random() * 115;
          spHtml += `<i class="ph-rev-spark" style="--sx:${Math.round(Math.cos(ang) * dist)}px;--sy:${Math.round(Math.sin(ang) * dist)}px;animation-delay:${(Math.random() * 0.12).toFixed(2)}s"></i>`;
        }
        sparksEl.innerHTML = spHtml;
      }
      ov.classList.add('is-revealed');
      if (stTxt) stTxt.textContent = `${rar.label} МАШИНА!`;
      window.NDAudio?.win?.();
    };
    T(reveal, 2200);
    const skipEl = ov.querySelector('#phRevSkip');
    if (skipEl) skipEl.onclick = () => {
      if (revealed) return;
      tids.forEach(clearTimeout);
      ov.classList.add('is-doors-open', 'is-shadow');
      setTimeout(reveal, 140);
    };

    const finishDrop = mode => {
      const hs = getHomeState();
      if (mode === 'sell' || alreadyOwned) {
        ND.S.cash += drop.sellPrice;
        window.NDAudio?.cash?.();
        ND.say(mode === 'sell' ? `Продано за ${fmtCash(drop.sellPrice)}` : `Дубликат — компенсация ${fmtCash(drop.sellPrice)}`, 2.0);
      } else {
        ND.S.o[drop.carIdx] = 1;
        if (hs.parked.length < hs.capacity && ND.S.exp?.home?.parkedCars) {
          ND.S.exp.home.parkedCars.push(drop.carIdx);
          ND.say(`${drop.car.n} поставлена в гараж`, 2.0);
        } else {
          ND.say(`${drop.car.n} помещена на склад хранения`, 2.0);
        }
      }
      if (hs.E && Array.isArray(hs.E.caseHistory)) {
        hs.E.caseHistory.unshift({ ts: Date.now(), caseName: cm.name, name: drop.car.n, tag: rar.label, col: rar.col });
        if (hs.E.caseHistory.length > 10) hs.E.caseHistory.length = 10;
      }
      ND.save();
      STATE.caseSpinning = false;
      ov.className = 'ph-rev-ov';
      updateStatusBar();
      renderActiveApp();
    };

    ov.querySelector('#phRevKeep').onclick = () => finishDrop('keep');
    ov.querySelector('#phRevSell').onclick = () => finishDrop('sell');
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
    return { time: `${hh}:${mm}`, date: `${days[d.getDay()]}, ${d.getDate()} ${months[d.getMonth()]}` };
  }

  function buildNotifications() {
    const ND = getND();
    if (STATE.notifications.length) return STATE.notifications.slice(0, 2);
    const list = [{ from: 'Санька', time: 'сейчас', text: 'Выходи во двор, Коршун сегодня на старте в Центре.' }];
    if (ND?.S?.clan?.tag) list.push({ from: `Клан [${ND.S.clan.tag}]`, time: '12 мин', text: 'Ночной заезд по районам скоро начинается.' });
    else list.push({ from: 'Район домов', time: '18 мин', text: 'Открыты свободные участки. Подъезжай на машине для осмотра.' });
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
            <button class="ph-app-tile" data-openapp="wardrobe"><span class="ph-app-icon ic-wardrobe">${ico('wardrobe')}</span><span>Стиль</span></button>
            <button class="ph-app-tile" data-openapp="dealers"><span class="ph-app-icon ic-dealers">${ico('dealers')}</span><span>Перекупы</span></button>
          </div>
        </div>

        <section class="ph-app-view" id="phAppView">
          <div class="ph-app-hdr" id="phAppHdr"></div>
          <div class="ph-app-scroll" id="phAppBody"></div>
        </section>

        <div class="ph-homebar" id="phHomeBar" title="Домой / Закрыть телефон"><i></i></div>`;
      document.body.appendChild(ov);

      const lk = ov.querySelector('#phLock');
      let sy = 0, dy = 0, drag = false;
      lk.addEventListener('pointerdown', e => {
        if (STATE.unlocked) return;
        sy = e.clientY; dy = 0; drag = true; lk.classList.add('dragging');
      });
      lk.addEventListener('pointermove', e => {
        if (!drag) return;
        dy = Math.min(0, e.clientY - sy);
        lk.style.transform = `translateY(${dy}px)`;
      });
      const endUnlock = () => {
        if (!drag) return;
        drag = false; lk.classList.remove('dragging'); lk.style.transform = '';
        if (dy < -54) unlockPhone();
      };
      lk.addEventListener('pointerup', endUnlock);
      lk.addEventListener('pointercancel', endUnlock);
      ov.querySelector('#phUnlockBtn').onclick = unlockPhone;

      ov.querySelector('#phAppGrid').addEventListener('click', e => {
        const b = e.target.closest('[data-openapp]');
        if (!b) return;
        window.NDAudio?.init?.();
        openApp(b.dataset.openapp);
      });

      const appView = ov.querySelector('#phAppView');
      appView.addEventListener('click', e => {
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

      appView.addEventListener('input', e => {
        if (e.target && e.target.id === 'phCtFilterInp') {
          STATE.contactQuery = e.target.value || '';
          const pos = e.target.selectionStart;
          renderActiveApp();
          const el2 = document.getElementById('phCtFilterInp');
          if (el2) { el2.focus(); try { el2.setSelectionRange(pos, pos); } catch {} }
        }
      });

      ov.querySelector('#phHomeBar').onclick = () => {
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

  function openBrowserTab(tab, caseId = null) {
    if (caseId != null) STATE.selectedCaseId = Number(caseId) || 0;
    navigateBrowser(tab || 'fav');
    return openPhone('browser');
  }

  function navigateBrowser(tab, pushHistory = true) {
    if (!['fav', 'cases', 'illegal', 'underground', 'territories'].includes(tab)) tab = 'fav';
    STATE.browserTab = tab;
    if (pushHistory) {
      if (STATE.brHist[STATE.brHistIdx] !== tab) {
        STATE.brHist = STATE.brHist.slice(0, STATE.brHistIdx + 1);
        STATE.brHist.push(tab);
        if (STATE.brHist.length > 20) STATE.brHist.shift();
        STATE.brHistIdx = STATE.brHist.length - 1;
      }
    }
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
    edge.classList.toggle('hidden', busy || !hm.atHome);
  }

  function friendStatusInfo(p) {
    if (!p || p.online === false) return { label: 'Не в сети', pill: 'lock', avCls: '' };
    if (p.status === 'race') return { label: 'В гонке', pill: 'amb', avCls: 'racing' };
    if (p.roomCode) return { label: `Комната ${p.roomCode}`, pill: 'blu', avCls: 'online' };
    return { label: 'В сети', pill: 'ok', avCls: 'online' };
  }

  // =========================================================================
  // 8. РЕНДЕР ВСЕХ ПРИЛОЖЕНИЙ ТЕЛЕФОНА (ЧАСТЬ 5: ПОЛНЫЙ БРАУЗЕР, КЕЙСЕР, НЕЛЕГАЛЬНОЕ, КЛАНЫ, КОНТАКТЫ)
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

    // ---------- 1. БРАУЗЕР (Safari: история, адресная строка, вкладки, Кейсер x1, Нелегальное, Подполье, Территории) ----------
    if (app === 'browser') {
      const urlMap = {
        fav: 'drs.net/избранное',
        cases: 'drs.net/кейсер',
        illegal: 'drs.net/нелегальное',
        underground: 'drs.net/подполье',
        territories: 'drs.net/территории'
      };
      const canBack = STATE.brHistIdx > 0;
      const canFwd = STATE.brHistIdx < STATE.brHist.length - 1;

      hdr.innerHTML = `
        <div class="ph-app-hdr-l">
          <button class="ph-icon-btn" data-phback="1" aria-label="Назад">${ico('back')}</button>
          <h2>Браузер</h2>
        </div>
        <span class="ph-pill blu">5 вкладок</span>`;

      let html = `
        <div class="ph-safari-bar">
          <button class="ph-icon-btn" data-pa="br_back" ${canBack ? '' : 'disabled'} aria-label="Назад по истории">${ico('back')}</button>
          <button class="ph-icon-btn" data-pa="br_fwd" ${canFwd ? '' : 'disabled'} aria-label="Вперёд по истории">${ico('fwd')}</button>
          <div class="ph-urlbar">${ico('lock')}<span>${urlMap[STATE.browserTab] || urlMap.fav}</span></div>
          <button class="ph-icon-btn" data-pa="sync_all" aria-label="Обновить">${ico('refresh')}</button>
        </div>
        <div class="ph-btabs">
          <button class="ph-btab ${STATE.browserTab === 'fav' ? 'on' : ''}" data-pa="br_tab" data-v="fav">Избранное</button>
          <button class="ph-btab ${STATE.browserTab === 'cases' ? 'on' : ''}" data-pa="br_tab" data-v="cases">Кейсер</button>
          <button class="ph-btab ${STATE.browserTab === 'illegal' ? 'on' : ''}" data-pa="br_tab" data-v="illegal">Нелегальное</button>
          <button class="ph-btab ${STATE.browserTab === 'underground' ? 'on' : ''}" data-pa="br_tab" data-v="underground">Подполье</button>
          <button class="ph-btab ${STATE.browserTab === 'territories' ? 'on' : ''}" data-pa="br_tab" data-v="territories">Территории</button>
        </div>`;

      if (STATE.browserTab === 'fav') {
        const totalCases = (Array.isArray(S.cases) ? S.cases : [0, 0, 0]).reduce((a, b) => a + (Number(b) || 0), 0);
        html += `
          <div class="ph-sec">Избранные разделы</div>
          <div class="ph-fav-grid">
            <button class="ph-fav-tile" data-pa="br_tab" data-v="cases">
              ${ico('case')}
              <div><div>Кейсер</div><small>${totalCases > 0 ? `В наличии: ${totalCases}` : 'Открытие x1'}</small></div>
            </button>
            <button class="ph-fav-tile" data-pa="br_tab" data-v="illegal">
              ${ico('illegal')}
              <div><div>Нелегальное</div><small>Угонки и контракты</small></div>
            </button>
            <button class="ph-fav-tile" data-pa="br_tab" data-v="underground">
              ${ico('bolt')}
              <div><div>Подполье</div><small>Форсаж +500 л.с.</small></div>
            </button>
            <button class="ph-fav-tile" data-pa="br_tab" data-v="territories">
              ${ico('flag')}
              <div><div>Территории</div><small>Контроль 8 районов</small></div>
            </button>
            <button class="ph-fav-tile" data-pa="go_app" data-v="showroom">
              ${ico('showroom')}
              <div><div>Автосалон</div><small>Покупка новых авто</small></div>
            </button>
            <button class="ph-fav-tile" data-pa="go_app" data-v="auction">
              ${ico('auction')}
              <div><div>Аукцион</div><small>Живые торги</small></div>
            </button>
            <button class="ph-fav-tile" data-pa="open_story" style="grid-column:1 / -1;min-height:76px">
              ${ico('star')}
              <div><div>Сюжет и Боссы</div><small>${escHtml(window.NDStory?.getCurrentChapter?.()?.title || 'Глава 1 · Подъём со дна')}</small></div>
            </button>
          </div>`;
      } else if (STATE.browserTab === 'cases') {
        const catalog = getCarOnlyCasesList();
        const selPos = Math.max(0, Math.min(catalog.length - 1, STATE.selectedCaseId));
        STATE.selectedCaseId = selPos;
        const cm = catalog[selPos] || catalog[0];
        const counts = Array.isArray(S.cases) ? S.cases : [];
        const ownedCnt = cm.saveIdx >= 0 ? (counts[cm.saveIdx] || 0) : 0;
        const canOpen = ownedCnt > 0 || S.cash >= cm.price;
        const hist = hs.E?.caseHistory || [];

        html += `
          <div class="ph-btabs">
            ${catalog.map((c, idx) => {
              const oc = c.saveIdx >= 0 ? (counts[c.saveIdx] || 0) : 0;
              return `<button class="ph-btab ${idx === selPos ? 'on' : ''}" data-pa="case_sel" data-v="${idx}">${escHtml(c.name)}${oc > 0 ? ` (${oc})` : ''}</button>`;
            }).join('')}
          </div>
          <div class="ph-card is-active" style="border-color:${escHtml(cm.accent)}">
            <div class="ph-row">
              <div style="display:flex;align-items:center;gap:10px">
                <span style="color:${escHtml(cm.accent)}">${ico('garage')}</span>
                <div>
                  <b class="ph-txt" style="font-size:16px">${escHtml(cm.name)}</b>
                  <div class="ph-mut">${ownedCnt > 0 ? `В наличии: ${ownedCnt} · ` : ''}Цена: ${fmtCash(cm.price)}</div>
                </div>
              </div>
              <span class="ph-pill ok">100% АВТО</span>
            </div>
            <div class="ph-mut">${escHtml(cm.desc)}</div>
            <div class="ph-mut" style="font-size:13px;color:#b8c6de">Шансы: Обычная 62% · Редкая 24% · Эпик 9.5% · Легенда 3.8% · Мифик 0.7%. Выкуп дубликата: 65%.</div>
            ${canOpen
              ? `<button class="ph-btn primary" data-pa="case_open" data-v="${selPos}" data-buy="${ownedCnt > 0 ? '0' : '1'}" ${STATE.caseSpinning ? 'disabled' : ''}>
                  ${ownedCnt > 0 ? 'Открыть 1 авто-кейс' : `Купить и открыть · ${fmtCash(cm.price)}`}
                </button>`
              : `<div class="ph-lock-note">${ico('lock')}<span>Недостаточно средств (нужно ${fmtCash(cm.price)})</span></div>`}
          </div>
          <div class="ph-sec">Все авто-кейсы (${catalog.length})</div>
          ${catalog.map((c, idx) => {
            const cnt = c.saveIdx >= 0 ? (counts[c.saveIdx] || 0) : 0;
            return `<div class="ph-card ${idx === selPos ? 'is-active' : ''}" style="border-color:${idx === selPos ? escHtml(c.accent) : 'var(--os-line)'}">
              <div class="ph-row">
                <div>
                  <b class="ph-txt">${escHtml(c.name)}</b>
                  <div class="ph-mut">${cnt > 0 ? `В наличии: ${cnt} · ` : ''}${fmtCash(c.price)} · Только машины</div>
                </div>
                <button class="ph-btn ${idx === selPos ? 'primary' : 'info'}" data-pa="case_sel" data-v="${idx}">${idx === selPos ? 'Выбран' : 'Выбрать'}</button>
              </div>
            </div>`;
          }).join('')}
          ${hist.length ? `
            <div class="ph-sec">Последние выпавшие авто</div>
            <div class="ph-card">
              ${hist.slice(0, 6).map(h => `
                <div class="ph-hist-row">
                  <div><b style="color:#eef2fa">${escHtml(h.name)}</b><div class="ph-mut" style="font-size:12px">${escHtml(h.caseName)} · ${fmtTimeShort(h.ts)}</div></div>
                  <span class="ph-pill amb" style="border-color:${h.col};color:${h.col}">${escHtml(h.tag)}</span>
                </div>`).join('')}
            </div>` : ''}`;
      } else if (STATE.browserTab === 'illegal') {
        const heists = exp.HEIST_TARGETS || [];
        const selH = heists[STATE.selectedHeistIdx] || heists[0];
        const jobs = (exp.ILLEGAL_JOBS || []).filter(j => j.op !== 'heist');

        html += `
          <div class="ph-sec">Заказные угонки</div>
          <div class="ph-card is-active">
            <div class="ph-grid3">
              ${heists.map((ht, i) => `<button class="ph-btn ${i === STATE.selectedHeistIdx ? 'primary' : ''}" data-pa="heist_sel" data-v="${i}">Цель #${i + 1}</button>`).join('')}
            </div>
            ${selH ? `
              <div class="ph-row"><b class="ph-txt">${escHtml(selH.name)}</b><span class="ph-pill amb">${fmtCash(selH.pay)}</span></div>
              <div class="ph-mut">Район: ${escHtml(getDist(selH.dk).n)} · Таймер: ${selH.time} с · Взлом + уход от 3-звёздочной облавы.</div>
              <div>
                <div class="ph-row" style="margin-bottom:4px"><span class="ph-mut">Уровень риска</span><span class="ph-mono" style="font-size:13px;color:#ff9ba6">${80 + STATE.selectedHeistIdx * 7}%</span></div>
                <div class="ph-meter"><i style="width:${80 + STATE.selectedHeistIdx * 7}%"></i></div>
              </div>
              <button class="ph-btn danger" data-pa="illegal_go" data-v="heist" data-dk="${selH.dk}">Выехать на угон</button>` : ''}
          </div>
          <div class="ph-sec">Остальные нелегальные заказы</div>` +
          jobs.map(j => `
            <div class="ph-card">
              <div class="ph-row">
                <b class="ph-txt">${escHtml(j.title)}</b>
                <span class="ph-pill amb">${escHtml(j.payText)}</span>
              </div>
              <div class="ph-mut">${escHtml(j.desc)}</div>
              <div>
                <div class="ph-row" style="margin-bottom:4px"><span class="ph-mut">${escHtml(j.riskLabel)}</span><span class="ph-mono" style="font-size:13px;color:#ff9ba6">${j.riskPct}%</span></div>
                <div class="ph-meter"><i style="width:${j.riskPct}%"></i></div>
              </div>
              <button class="ph-btn danger" data-pa="illegal_go" data-v="${escHtml(j.op)}">Взять задание и выехать</button>
            </div>`).join('');
      } else if (STATE.browserTab === 'underground') {
        const q = ND.st(S.cur);
        const curCar = cars[S.cur] || { n: 'Авто' };
        const curAdd = Number(q.ugBonusHp) || 0;
        const stg = Math.floor(curAdd / 500);
        const cost = window.NDData?.calcUgHyperCost ? window.NDData.calcUgHyperCost(stg) : { cash: 2400000, rep: 45, stage: stg + 1 };
        const okHyper = S.cash >= cost.cash && (S.rep || 0) >= cost.rep;
        const tt = exp.TRUST_TUNE || { cost: 45000, successChance: 0.65, rebuildCost: 65000 };
        const chip = q.chipped || 0;
        const curLoan = Math.round((curCar.pr || 0) * 0.6);
        const ownedCnt = Object.keys(S.o || {}).filter(k => S.o[k]).length;
        const pawns = hs.E?.pawns || {};

        html += `
          <div class="ph-sec">Подпольный форсаж без лимита</div>
          <div class="ph-card is-active">
            <div class="ph-row"><b class="ph-txt">${escHtml(curCar.n)} · ${ND.stats(S.cur).hp} л.с.</b><span class="ph-pill ok">Этап #${stg} (+${curAdd} л.с.)</span></div>
            <div class="ph-mut">Лимит снят: многократное усиление по +500 л.с. с прогрессией цены и репутации для сохранности экономики.</div>
            <div class="ph-row ph-mono" style="font-size:13px;color:#cfd7e8"><span>Следующий: Этап #${cost.stage}</span><span>${fmtCash(cost.cash)} · Реп. ${cost.rep}</span></div>
            ${okHyper
              ? `<button class="ph-btn primary" data-pa="ug_hyper">Установить +500 л.с. · ${fmtCash(cost.cash)}</button>`
              : `<div class="ph-lock-note">${ico('lock')}<span>${S.cash < cost.cash ? `Недостаточно средств (нужно ${fmtCash(cost.cash)})` : `Недостаточно репутации (нужно ${cost.rep})`}</span></div>`}
          </div>

          <div class="ph-sec">Тюнинг на доверии и Слипер</div>
          <div class="ph-card">
            <div class="ph-row"><b class="ph-txt">Подпольная прошивка (шанс 65%)</b><span class="ph-pill ${chip === 1 ? 'ok' : (chip === -1 ? 'red' : 'amb')}">${chip === 1 ? '+6% активно' : (chip === -1 ? 'Мотор повреждён' : 'Сток')}</span></div>
            ${chip === -1
              ? (S.cash >= tt.rebuildCost
                ? `<button class="ph-btn primary" data-pa="ug_trust_fix">Перебрать мотор · ${fmtCash(tt.rebuildCost)}</button>`
                : `<div class="ph-lock-note">${ico('lock')}<span>Нужно ${fmtCash(tt.rebuildCost)} на переборку</span></div>`)
              : (chip === 1
                ? `<div class="ph-mut">Прошивка уже установлена на этом автомобиле.</div>`
                : (S.cash >= tt.cost
                  ? `<button class="ph-btn danger" data-pa="ug_trust_roll">Рискнуть прошивкой · ${fmtCash(tt.cost)}</button>`
                  : `<div class="ph-lock-note">${ico('lock')}<span>Нужно ${fmtCash(tt.cost)}</span></div>`))}
          </div>

          <div class="ph-card">
            <div class="ph-row"><b class="ph-txt">Слипер-маскировка</b><span class="ph-pill amb">-${q.sleeperHide || 0}% PI</span></div>
            ${(exp.SLEEPER_MODS || []).map(sm => {
              const has = (q.sleeperHide || 0) >= sm.hidePct;
              return `<div class="ph-row">
                <span class="ph-mut">${escHtml(sm.name)}</span>
                <button class="ph-btn ${has ? '' : 'good'}" data-pa="ug_sleeper" data-v="${escHtml(sm.id)}" ${has || S.cash < sm.pr ? 'disabled' : ''}>${has ? 'Установлено' : fmtCash(sm.pr)}</button>
              </div>`;
            }).join('')}
          </div>

          ${(() => {
            const noto = window.NDData?.getCarNotoriety?.(S, S.cur) || 0;
            const clrFee = Math.max(8000, noto * 450);
            return `
              <div class="ph-sec">Ориентировка по авто (Слух)</div>
              <div class="ph-card ${noto >= 50 ? 'is-active' : ''}">
                <div class="ph-row"><b class="ph-txt">${escHtml(curCar.n)}</b><span class="ph-pill ${noto >= 60 ? 'red' : (noto >= 30 ? 'amb' : 'ok')}">Слух ${noto}%</span></div>
                <div class="ph-meter"><i style="width:${noto}%"></i></div>
                <div class="ph-mut">${noto >= 50 ? 'Машину знают в районах (+репа в гонках), но копы в городе палят её быстрее и чаще ставят шипы.' : 'Пока машина не привлекает лишнего внимания полиции.'}</div>
                ${noto > 0
                  ? `<button class="ph-btn info" data-pa="car_clear_noto" data-fee="${clrFee}" ${S.cash < clrFee ? 'disabled' : ''}>Сбросить ориентировку (перекраска + номера) · ${fmtCash(clrFee)}</button>`
                  : `<div class="ph-mut">Ориентировки на этой машине нет.</div>`}
              </div>`;
          })()}

          <div class="ph-sec">Ломбард (залог на 24 часа)</div>
          <div class="ph-card">
            <div class="ph-row"><b class="ph-txt">${escHtml(curCar.n)}</b><span class="ph-pill amb">${fmtCash(curLoan)}</span></div>
            ${ownedCnt <= 1 || curLoan < 1000 || pawns[S.cur]
              ? `<div class="ph-lock-note">${ico('lock')}<span>${pawns[S.cur] ? 'Автомобиль уже в залоге' : 'Для залога нужно иметь минимум 2 автомобиля'}</span></div>`
              : `<button class="ph-btn danger" data-pa="ug_pawn_put">Заложить на 24ч · ${fmtCash(curLoan)}</button>`}
            ${Object.keys(pawns).map(ci => `
              <div class="ph-row">
                <span class="ph-mut">${escHtml(cars[Number(ci)]?.n || 'Авто')}</span>
                <button class="ph-btn good" data-pa="ug_pawn_buy" data-v="${ci}" ${S.cash < pawns[ci].repay ? 'disabled' : ''}>Выкуп ${fmtCash(pawns[ci].repay)}</button>
              </div>`).join('')}
          </div>`;
      } else {
        const myTax = Object.keys(hs.E?.taxBanks || {}).reduce((acc, dk) => {
          const holder = GLOBAL.territories[dk];
          const isMine = holder && holder.ownerNick?.toLowerCase() === String(S.nick || '').toLowerCase();
          return acc + (isMine ? (hs.E.taxBanks[dk]?.bank || 0) : 0);
        }, 0);
        html += `
          ${myTax > 0 ? `<button class="ph-btn good" data-pa="terr_tax">Собрать доход с районов · ${fmtCash(myTax)}</button>` : ''}
          <div class="ph-mut">Захват 8 районов города против реальных записей (призраков) других игроков.</div>
          <div class="ph-grid2">
            ${(window.NDData?.DIST || []).map((d, dk) => {
              const t = GLOBAL.territories[dk];
              const isMe = t && String(t.ownerNick || '').toLowerCase() === String(S.nick || '').toLowerCase();
              return `<div class="ph-card ${isMe ? 'is-active' : (t ? '' : 'is-ok')}">
                <div class="ph-row"><b class="ph-txt">${escHtml(d.n)}</b><span class="ph-pill ${isMe ? 'amb' : (t ? 'red' : 'ok')}">${isMe ? 'Твой' : (t ? 'Занят' : 'Свободен')}</span></div>
                <div class="ph-mut" style="font-size:13px">${t ? `${escHtml(t.ownerNick.slice(0, 14))}${t.bestTime ? ` · ${Number(t.bestTime).toFixed(2)} с` : ''}` : 'Запиши первый заезд'}</div>
                <button class="ph-btn ${isMe ? '' : (t ? 'danger' : 'good')}" data-pa="terr_go" data-v="${dk}" ${isMe ? 'disabled' : ''}>${isMe ? 'Под контролем' : (t ? 'Отобрать' : 'Захватить')}</button>
              </div>`;
            }).join('')}
          </div>`;
      }
      body.innerHTML = html;
      return;
    }

    // ---------- 2. КОНТАКТЫ (статус, пригласить в гонку с настройкой, пригласить в комнату, чат, профиль) ----------
    if (app === 'contacts') {
      if (STATE.contactSub) {
        const tgt = STATE.contactSub.target;
        const view = STATE.contactSub.view;
        const stInfo = friendStatusInfo(tgt);

        hdr.innerHTML = `
          <div class="ph-app-hdr-l">
            <button class="ph-icon-btn" data-phback="1" aria-label="Назад">${ico('back')}</button>
            <h2>${escHtml(tgt.nick || 'Игрок')}</h2>
          </div>
          <span class="ph-pill ${stInfo.pill}">${escHtml(stInfo.label)}</span>`;

        if (view === 'chat') {
          const key = String(tgt.nick || '').toLowerCase();
          const msgs = DM_LOG[key] || [{ me: 0, txt: 'На связи. Готов катнуть 402 метра?', ts: Date.now() - 180000 }];
          body.innerHTML = `
            <div class="ph-chat-log" id="phDmBox">
              ${msgs.map(m => `<div class="ph-msg ${m.me ? 'me' : 'them'}">${escHtml(m.txt)}<small>${fmtTimeShort(m.ts)}</small></div>`).join('')}
            </div>
            <div class="ph-grid2">
              <button class="ph-btn" data-pa="dm_quick" data-v="Выезжай на 402 м, кидаю вызов">Зову на 402 м</button>
              <button class="ph-btn" data-pa="dm_quick" data-v="Заходи в комнату, катаем по городу">В комнату</button>
            </div>
            <div class="ph-row">
              <input class="ph-input" id="phDmInp" placeholder="Написать сообщение..." maxlength="120">
              <button class="ph-btn primary" style="flex-shrink:0" data-pa="dm_send">${ico('send')}</button>
            </div>`;
          const bx = document.getElementById('phDmBox');
          if (bx) bx.scrollTop = bx.scrollHeight;
        } else if (view === 'invite') {
          const dr = STATE.inviteDraft;
          body.innerHTML = `
            <div class="ph-card is-active">
              <b class="ph-txt">Пригласить ${escHtml(tgt.nick)} на заезд 1 на 1</b>
              <div class="ph-mut">Выберите дистанцию и ставку:</div>
              <div class="ph-grid2">
                <button class="ph-btn ${dr.dist === 402 ? 'primary' : ''}" data-pa="inv_dist" data-v="402">402 метра</button>
                <button class="ph-btn ${dr.dist === 804 ? 'primary' : ''}" data-pa="inv_dist" data-v="804">804 метра</button>
              </div>
              <div class="ph-grid3">
                ${[0, 5000, 25000].map(w => `<button class="ph-btn ${dr.wager === w ? 'good' : ''}" data-pa="inv_wager" data-v="${w}">${w ? fmtCash(w) : 'Без ставки'}</button>`).join('')}
              </div>
              ${S.cash < dr.wager
                ? `<div class="ph-lock-note">${ico('lock')}<span>Недостаточно средств для ставки ${fmtCash(dr.wager)}</span></div>`
                : `<button class="ph-btn primary" data-pa="ct_send_race" data-v="${escHtml(tgt.id || '')}" ${tgt.online && tgt.id ? '' : 'disabled'}>Отправить вызов</button>`}
            </div>
            <div class="ph-card">
              <b class="ph-txt">Пригласить в онлайн-комнату</b>
              <div class="ph-mut">${window.NDOnline?.state?.room?.code ? `Вы в комнате ${window.NDOnline.state.room.code}. Приглашение придёт другу сразу.` : 'Создаст свободную комнату в городе и сразу отправит приглашение.'}</div>
              <button class="ph-btn info" data-pa="ct_invite_room" data-v="${escHtml(tgt.id || '')}" ${tgt.online && tgt.id ? '' : 'disabled'}>${ico('room')}<span>Пригласить в комнату</span></button>
            </div>`;
        } else {
          const carIdx = Math.max(0, Math.min(cars.length - 1, Number(tgt.car ?? tgt.bestCar ?? 0) || 0));
          const carN = cars[carIdx]?.n || 'Стартовое авто';
          body.innerHTML = `
            <div class="ph-card is-active">
              <div class="ph-car-stage"><img src="${carImgSrc(carIdx)}" data-car-thumb="${carImgSrc(carIdx)}" alt="${escHtml(carN)}"></div>
              <div class="ph-row">
                <div style="display:flex;align-items:center;gap:12px">
                  <div class="ph-av ${stInfo.avCls}">${escHtml((tgt.nick || 'И').slice(0, 2).toUpperCase())}</div>
                  <div>
                    <b class="ph-txt">${tgt.clan ? `[${escHtml(tgt.clan)}] ` : ''}${escHtml(tgt.nick)}</b>
                    <div class="ph-mut">Уровень ${tgt.lvl || 1} · Рейтинг ${tgt.elo || 1000}</div>
                  </div>
                </div>
              </div>
              <div class="ph-specs">
                <div><span>Авто</span><b>${escHtml(carN.slice(0, 10))}</b></div>
                <div><span>Мощность</span><b>${tgt.hp || tgt.bestCarHp || 150} л.с.</b></div>
                <div><span>Состояние</span><b>${fmtCash(tgt.netWorth || 0)}</b></div>
                <div><span>Клан</span><b>${escHtml(tgt.clan || 'Нет')}</b></div>
              </div>
            </div>
            <div class="ph-grid2">
              <button class="ph-btn primary" data-pa="ct_open_invite" ${tgt.online && tgt.id ? '' : 'disabled'}>В гонку / комнату</button>
              <button class="ph-btn info" data-pa="ct_open_chat">Написать</button>
            </div>
            ${STATE.contactSub.isFriend && tgt.ukey
              ? `<button class="ph-btn danger" data-pa="fr_del" data-v="${escHtml(tgt.ukey)}">Удалить из друзей</button>`
              : `<button class="ph-btn good" data-pa="fr_add_direct" data-v="${escHtml(tgt.nick || '')}">Добавить в друзья</button>`}
            ${!tgt.online ? `<div class="ph-lock-note">${ico('lock')}<span>Игрок не в сети — приглашения в заезд и комнату недоступны</span></div>` : ''}`;
          scrubCarThumbsIn(body);
        }
        return;
      }

      const ost = window.NDOnline?.state || {};
      const qLow = STATE.contactQuery.trim().toLowerCase();
      const matchQ = p => !qLow || String(p.nick || '').toLowerCase().includes(qLow) || String(p.clan || '').toLowerCase().includes(qLow);
      const friendsAll = (ost.friends || []).filter(matchQ);
      const friends = STATE.contactFilter === 'online' ? friendsAll.filter(f => f.online) : friendsAll;
      const incoming = ost.incoming || [];
      const players = (ost.players || [])
        .filter(p => p.id !== ost.myId && String(p.nick || '').toLowerCase() !== String(S.nick || '').toLowerCase())
        .filter(matchQ);

      hdr.innerHTML = `
        <div class="ph-app-hdr-l">
          <button class="ph-icon-btn" data-phback="1" aria-label="Назад">${ico('back')}</button>
          <h2>Контакты</h2>
        </div>
        <span class="ph-pill ${ost.connected ? 'ok' : 'lock'}">${ost.connected ? `В сети: ${ost.totalOnline || 1}` : 'Офлайн'}</span>`;

      let html = `
        <div class="ph-card">
          <div class="ph-row">
            <input class="ph-input" id="phFrSearch" placeholder="Добавить друга по нику">
            <button class="ph-btn primary" style="flex-shrink:0" data-pa="fr_add">Добавить</button>
          </div>
          <div class="ph-row">
            <input class="ph-input" id="phCtFilterInp" placeholder="Поиск по списку..." value="${escHtml(STATE.contactQuery)}">
            <button class="ph-btn ${STATE.contactFilter === 'online' ? 'good' : ''}" style="flex-shrink:0" data-pa="ct_flt">${STATE.contactFilter === 'online' ? 'Только онлайн' : 'Все'}</button>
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
        html += `<div class="ph-card"><div class="ph-mut">${STATE.contactFilter === 'online' ? 'Никого из друзей сейчас нет в сети.' : 'Список друзей пуст. Добавьте игрока по нику выше.'}</div></div>`;
      } else {
        html += friends.map((f, idx) => {
          const stI = friendStatusInfo(f);
          return `<div class="ph-card ${f.online ? 'is-ok' : ''}">
            <div class="ph-row">
              <div style="display:flex;align-items:center;gap:12px;min-width:0">
                <div class="ph-av ${stI.avCls}">${escHtml((f.nick || 'Д').slice(0, 2).toUpperCase())}</div>
                <div style="min-width:0">
                  <b class="ph-txt">${escHtml(f.nick || 'Друг')}</b>
                  <div class="ph-mut">${escHtml(stI.label)} · Ур. ${f.lvl || 1}</div>
                </div>
              </div>
              <span class="ph-pill ${stI.pill}">${escHtml(stI.label)}</span>
            </div>
            <div class="ph-grid3">
              <button class="ph-btn primary" data-pa="ct_inv_open" data-src="friends" data-idx="${idx}" ${f.online && f.id ? '' : 'disabled'}>Позвать</button>
              <button class="ph-btn info" data-pa="ct_chat" data-src="friends" data-idx="${idx}">Чат</button>
              <button class="ph-btn" data-pa="ct_prof" data-src="friends" data-idx="${idx}">Профиль</button>
            </div>
          </div>`;
        }).join('');
      }

      html += `<div class="ph-sec">Игроки онлайн (${players.length})</div>`;
      if (!players.length) {
        html += `<div class="ph-card"><div class="ph-mut">Сейчас поблизости никого нет — создайте комнату в приложении «Кланы».</div></div>`;
      } else {
        html += players.slice(0, 16).map((p, idx) => {
          const stI = friendStatusInfo({ ...p, online: true });
          return `<div class="ph-card">
            <div class="ph-row">
              <div style="display:flex;align-items:center;gap:12px;min-width:0">
                <div class="ph-av ${stI.avCls}">${escHtml((p.nick || 'И').slice(0, 2).toUpperCase())}</div>
                <div style="min-width:0">
                  <b class="ph-txt">${p.clan ? `[${escHtml(p.clan)}] ` : ''}${escHtml(p.nick)}</b>
                  <div class="ph-mut">${escHtml((cars[p.car]?.n || 'Авто').slice(0, 18))} · ${p.hp || 150} л.с.</div>
                </div>
              </div>
              <span class="ph-pill ${stI.pill}">${escHtml(stI.label)}</span>
            </div>
            <div class="ph-grid3">
              <button class="ph-btn primary" data-pa="ct_inv_open" data-src="players" data-idx="${idx}">Позвать</button>
              <button class="ph-btn info" data-pa="ct_chat" data-src="players" data-idx="${idx}">Чат</button>
              <button class="ph-btn" data-pa="ct_prof" data-src="players" data-idx="${idx}">Профиль</button>
            </div>
          </div>`;
        }).join('');
      }
      body.innerHTML = html;
      return;
    }

    // ---------- 3. КЛАНЫ (Топ кланов, Мой клан + состав + клановый чат, Онлайн-комнаты) ----------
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
        html += `<div class="ph-sec">Общий рейтинг кланов (${list.length})</div>`;
        if (!list.length) {
          html += `<div class="ph-card"><div class="ph-mut">Список кланов загружается с сервера. Создайте свой клан во вкладке «Мой клан» или нажмите обновить.</div></div>`;
        } else {
          html += list.slice(0, 24).map((cl, i) => {
            const isMine = myTag && cl.tag === myTag;
            return `<div class="ph-card ${isMine ? 'is-active' : ''}">
              <div class="ph-row">
                <div style="display:flex;align-items:center;gap:10px;min-width:0">
                  <span class="ph-mono" style="font-size:14px;color:${i < 3 ? '#e5a443' : '#95a0b5'};width:24px">#${i + 1}</span>
                  <span class="ph-clan-tag" style="background:${escHtml(cl.col || '#d13b4c')}">[${escHtml(cl.tag)}]</span>
                  <div style="min-width:0">
                    <b class="ph-txt">${escHtml(cl.name || cl.tag)}</b>
                    <div class="ph-mut" style="font-size:13px">В сети: ${cl.onlineCount || 0}/${cl.membersCount || 1} · Районов: ${cl.terrCount || 0} · Реп.: ${cl.rep || 0}</div>
                  </div>
                </div>
                ${isMine
                  ? '<span class="ph-pill amb">Твой</span>'
                  : (!myTag
                    ? `<button class="ph-btn good" style="flex-shrink:0" data-pa="clan_join" data-v="${escHtml(cl.tag)}">Вступить</button>`
                    : `<span class="ph-pill blu">${cl.score || 0}</span>`)}
              </div>
            </div>`;
          }).join('');
        }
      } else if (STATE.clansTab === 'my') {
        if (S.clan) {
          const cl = S.clan;
          const srvCl = (GLOBAL.clans || []).find(x => x.tag === cl.tag);
          const members = srvCl?.members || [{ nick: S.nick || 'Вы', lvl: ND.lvl?.() || 1, on: true }];
          html += `
            <div class="ph-card is-active" style="border-color:${escHtml(cl.col || '#e5a443')}">
              <div class="ph-row">
                <div style="display:flex;align-items:center;gap:10px">
                  <span class="ph-clan-tag" style="background:${escHtml(cl.col || '#d13b4c')}">[${escHtml(cl.tag)}]</span>
                  <b class="ph-txt" style="font-size:16px">${escHtml(cl.name || '')}</b>
                </div>
                <span class="ph-pill amb">Ур. ${srvCl?.lvl || cl.lvl || 1}</span>
              </div>
              <div class="ph-specs">
                <div><span>Казна</span><b>${fmtCash(srvCl?.bank ?? cl.bank ?? 0)}</b></div>
                <div><span>Репутация</span><b>${srvCl?.rep ?? cl.rep ?? 0}</b></div>
                <div><span>Районы</span><b>${srvCl?.terrCount || 0}</b></div>
                <div><span>Участники</span><b>${members.length}</b></div>
              </div>
              <div class="ph-grid3">
                <button class="ph-btn good" data-pa="clan_donate" data-v="10000" ${S.cash < 10000 ? 'disabled' : ''}>+$10K</button>
                <button class="ph-btn good" data-pa="clan_donate" data-v="50000" ${S.cash < 50000 ? 'disabled' : ''}>+$50K</button>
                <button class="ph-btn danger" data-pa="clan_leave">Выйти</button>
              </div>
            </div>

            <div class="ph-sec">Участники клана (${members.length})</div>
            <div class="ph-card">
              ${members.slice(0, 12).map(m => `
                <div class="ph-row">
                  <div><b class="ph-txt">${escHtml(m.nick || 'Игрок')}</b><div class="ph-mut" style="font-size:13px">Уровень ${m.lvl || 1}</div></div>
                  <span class="ph-pill ${m.on ? 'ok' : 'lock'}">${m.on ? 'В сети' : 'Не в сети'}</span>
                </div>`).join('')}
            </div>

            <div class="ph-sec">Клановый чат</div>
            <div class="ph-chat-log" id="phClanChatBox">
              ${GLOBAL.clanChat.length
                ? GLOBAL.clanChat.slice(-20).map(m => {
                    const isMe = String(m.nick || '').toLowerCase() === String(S.nick || '').toLowerCase();
                    return `<div class="ph-msg ${isMe ? 'me' : 'them'}">${isMe ? '' : `<b>${escHtml(m.nick)}:</b> `}${escHtml(m.txt)}<small>${fmtTimeShort(m.ts)}</small></div>`;
                  }).join('')
                : '<div class="ph-mut">Сообщений в клане пока нет.</div>'}
            </div>
            <div class="ph-row">
              <input class="ph-input" id="phClanMsgInp" placeholder="Написать в клан..." maxlength="120">
              <button class="ph-btn primary" style="flex-shrink:0" data-pa="clan_chat_send">${ico('send')}</button>
            </div>`;
        } else {
          const canCreate = S.cash >= 25000;
          html += `
            <div class="ph-card">
              <b class="ph-txt">Создать свой клан</b>
              <div class="ph-mut">Цвет и тег клана отображаются в рейтинге и на табличках купленных домов в «Районе домов».</div>
              <div class="ph-grid2">
                <input class="ph-input" id="phClTag" placeholder="Тег (2–4 букв)" maxlength="4">
                <input class="ph-input" id="phClName" placeholder="Название клана" maxlength="18">
              </div>
              <div>
                <div class="ph-mut" style="margin-bottom:6px">Цвет флага клана</div>
                <div class="ph-swatches">
                  ${CLAN_COLORS.map(c => `<button class="ph-swatch ${STATE.clanCreateCol === c.id ? 'on' : ''}" style="background:${c.id}" data-pa="clan_col" data-v="${c.id}" title="${c.name}"></button>`).join('')}
                </div>
              </div>
              ${canCreate
                ? `<button class="ph-btn primary" data-pa="clan_create">Создать клан · $25 000</button>`
                : `<div class="ph-lock-note">${ico('lock')}<span>Недостаточно средств (нужно $25 000)</span></div>`}
            </div>`;
        }
      } else {
        const rd = STATE.roomDraft;
        const curRm = window.NDOnline?.state?.room;
        const modes = [
          { k: 'city', m: 'free', lbl: 'Город · Свободная' },
          { k: 'city', m: 'tag', lbl: 'Город · Догонялки' },
          { k: 'city', m: 'knockout', lbl: 'Город · Вышибалы' },
          { k: 'city', m: 'cops', lbl: 'Город · Копы' },
          { k: 'drift', m: 'tandem', lbl: 'Дрифт · Тандем' }
        ];
        html += `
          ${curRm?.code ? `
            <div class="ph-card is-ok">
              <div class="ph-row"><b class="ph-txt">Активная комната: ${escHtml(curRm.code)}</b><span class="ph-pill ok">${(curRm.members || []).length}/4</span></div>
              <div class="ph-grid2">
                <button class="ph-btn info" data-pa="go_app" data-v="contacts">Позвать друзей</button>
                <button class="ph-btn danger" data-pa="rm_leave">Покинуть</button>
              </div>
            </div>` : ''}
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
            </div>`).join('') : '<div class="ph-card"><div class="ph-mut">Открытых комнат сейчас нет — создайте свою выше.</div></div>'}`;
      }
      body.innerHTML = html;
      const ccb = document.getElementById('phClanChatBox');
      if (ccb) ccb.scrollTop = ccb.scrollHeight;
      return;
    }

    // ---------- 4. ГАРАЖ (счётчик строго <= capacity) ----------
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
          ${(() => {
            const noto = window.NDData?.getCarNotoriety?.(S, curIdx) || 0;
            const clrFee = Math.max(8000, noto * 450);
            const defObj = window.NDData?.getCarDefect?.(S, curIdx);
            const repFee = defObj ? Math.max(6000, Math.round((curCar.pr || 40000) * (defObj.repairRatio || 0.12))) : 0;
            return `
              <div>
                <div class="ph-row" style="margin-bottom:4px"><span class="ph-mut">Узнаваемость на улицах (Слух)</span><span class="ph-mono" style="font-size:13px;color:${noto >= 60 ? '#ff9ba6' : '#f5d593'}">${noto}%</span></div>
                <div class="ph-meter"><i style="width:${noto}%"></i></div>
              </div>
              ${noto >= 20 ? `<button class="ph-btn info" data-pa="car_clear_noto" data-ci="${curIdx}" data-fee="${clrFee}" ${S.cash < clrFee ? 'disabled' : ''}>Сбросить ориентировку (цвет/номера) · ${fmtCash(clrFee)}</button>` : ''}
              ${defObj ? `
                <div class="ph-lock-note" style="border-color:rgba(209,59,76,.52);color:#ffc2c9">
                  <span>${defObj.revealed ? `Дефект б/у авто: ${escHtml(defObj.name)} — ${escHtml(defObj.desc)}` : 'Диагностика не пройдена — возможен скрытый дефект б/у авто.'}</span>
                </div>
                <div class="ph-grid2">
                  ${!defObj.revealed ? `<button class="ph-btn info" data-pa="car_diag_def" data-ci="${curIdx}">Диагностика ($1 500)</button>` : `<span class="ph-pill red" style="justify-content:center">Требует ремонта</span>`}
                  <button class="ph-btn good" data-pa="car_fix_def" data-ci="${curIdx}" data-fee="${repFee}" ${S.cash < repFee ? 'disabled' : ''}>Устранить · ${fmtCash(repFee)}</button>
                </div>` : ''}`;
          })()}
          ${hasHomeWs
            ? `<button class="ph-btn primary" data-pa="open_workshop">${ico('wrench')}<span>Тюнинг в домашней мастерской</span></button>`
            : `<div class="ph-lock-note">${ico('lock')}<span>Мастерская сейчас в городе (Промзона). Купите её в приложении «Дом» для тюнинга на месте.</span></div>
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
        html += `<div class="ph-mut">Машины сверх вместимости дома. Любую можно поставить на место текущей машины в гараже.</div>` +
          reserve.map(ci => {
            const c = cars[ci] || { n: 'Авто' };
            const hp = ND.stats ? ND.stats(ci).hp : (c.hp || 100);
            return `<div class="ph-card"><div class="ph-row"><div><b class="ph-txt">${escHtml(c.n)}</b><div class="ph-mut">${hp} л.с. · На хранении</div></div><button class="ph-btn info" data-pa="gar_swap_in" data-v="${ci}">В гараж</button></div></div>`;
          }).join('');
      } else {
        html += parked.map(ci => {
          const c = cars[ci] || { n: 'Авто' };
          const hp = ND.stats ? ND.stats(ci).hp : (c.hp || 100);
          const isCur = ci === S.cur;
          return `<div class="ph-card ${isCur ? 'is-ok' : ''}"><div class="ph-row"><div><b class="ph-txt">${escHtml(c.n)}</b><div class="ph-mut">${hp} л.с. · ${String(c.drive || 'rwd').toUpperCase()}</div></div>${isCur ? '<span class="ph-pill ok">Выбрана</span>' : `<button class="ph-btn good" data-pa="gar_pick" data-v="${ci}">Выбрать</button>`}</div></div>`;
        }).join('');
      }
      body.innerHTML = html;
      scrubCarThumbsIn(body);
      return;
    }

    // ---------- 5. ДОМ (Недвижимость + Интерьер 2.5D + Стена трофеев) ----------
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
        <div class="ph-grid3">
          <button class="ph-btn ${STATE.homeTab === 'overview' ? 'primary' : ''}" data-pa="hm_tab" data-v="overview">Дом</button>
          <button class="ph-btn ${STATE.homeTab === 'interior' ? 'primary' : ''}" data-pa="hm_tab" data-v="interior">Интерьер</button>
          <button class="ph-btn ${STATE.homeTab === 'trophies' ? 'primary' : ''}" data-pa="hm_tab" data-v="trophies">Трофеи</button>
        </div>`;

      if (STATE.homeTab === 'interior') {
        const intrSave = window.NDData?.ensureInterior?.(S) || { owned: {}, eq: {} };
        const cat = exp.INTERIOR_CATALOG || {};
        const groups = [
          { k: 'bed', lbl: 'Кровать / диван' },
          { k: 'desk', lbl: 'Рабочий стол и мониторы' },
          { k: 'rug', lbl: 'Ковёр' },
          { k: 'light', lbl: 'Освещение и неон' },
          { k: 'poster', lbl: 'Постер на стене' }
        ];
        html += `<div class="ph-mut">Изменения сразу применяются в твоей 2.5D/3D-квартире.</div>`;
        for (const g of groups) {
          const items = cat[g.k] || [];
          html += `<div class="ph-sec">${g.lbl}</div>` + items.map(it => {
            const owned = !!intrSave.owned[it.id];
            const equipped = intrSave.eq[g.k] === it.id;
            const swCol = it.col || it.wood || it.c1 || it.lampCol || '#273147';
            return `<div class="ph-card ${equipped ? 'is-ok' : ''}">
              <div class="ph-row">
                <div style="display:flex;align-items:center;gap:11px;min-width:0">
                  <div class="ph-swatch-box" style="background:${escHtml(swCol)}"></div>
                  <div style="min-width:0">
                    <b class="ph-txt">${escHtml(it.name)}</b>
                    <div class="ph-mut">${owned ? (equipped ? 'Установлено в комнате' : 'Куплено') : fmtCash(it.pr)}</div>
                  </div>
                </div>
                ${equipped
                  ? '<span class="ph-pill ok">Стоит</span>'
                  : (owned
                    ? `<button class="ph-btn good" data-pa="int_eq" data-slot="${g.k}" data-v="${escHtml(it.id)}">Поставить</button>`
                    : `<button class="ph-btn primary" data-pa="int_buy" data-slot="${g.k}" data-v="${escHtml(it.id)}" ${S.cash < it.pr ? 'disabled' : ''}>${fmtCash(it.pr)}</button>`)}
              </div>
            </div>`;
          }).join('');
        }
      } else if (STATE.homeTab === 'trophies') {
        const defeatedMap = S?.exp?.story?.defeatedBosses || {};
        const bosses = exp.BOSSES_EXT || [];
        const hist = hs.E?.caseHistory || [];
        html += `
          <div class="ph-sec">Кубки побеждённых боссов (видны на полке в комнате)</div>
          ${bosses.map(b => {
            const ok = !!defeatedMap[b.id];
            return `<div class="ph-card ${ok ? 'is-ok' : 'is-locked'}">
              <div class="ph-row">
                <div><b class="ph-txt">${escHtml(b.rewardTag || b.name)}</b><div class="ph-mut">Босс: ${escHtml(b.name)} · Номер ${escHtml(b.rewardPlate?.txt || '—')}</div></div>
                <span class="ph-pill ${ok ? 'ok' : 'lock'}">${ok ? 'На полке' : 'Закрыто'}</span>
              </div>
            </div>`;
          }).join('')}
          <div class="ph-sec">Карточки машин из авто-кейсов (${hist.length})</div>
          ${hist.length ? hist.slice(0, 6).map(h => `
            <div class="ph-card"><div class="ph-row"><div><b class="ph-txt">${escHtml(h.name)}</b><div class="ph-mut">${escHtml(h.caseName)}</div></div><span class="ph-pill amb" style="border-color:${h.col};color:${h.col}">${escHtml(h.tag)}</span></div></div>`).join('')
            : '<div class="ph-card"><div class="ph-mut">Открывайте авто-кейсы в Браузере — лучшие машины появятся на витрине в комнате.</div></div>'}`;
      } else {
        html += `
          <div class="ph-card is-active">
            <div class="ph-row"><div><b class="ph-txt" style="font-size:16px">${escHtml(def?.name || 'Однушка')}</b><div class="ph-mut">Основной дом · Район: ${escHtml(getDist(def?.dk).n)}</div></div><span class="ph-pill ok">Основной</span></div>
            <div class="ph-mut">${escHtml(def?.desc || 'Ваш текущий дом с привязанным гаражом.')}</div>
          </div>
          <div class="ph-card">
            <div class="ph-row"><b class="ph-txt">Гараж дома</b><span class="ph-pill ${canExpand ? 'amb' : 'ok'}">${parked.length} / ${capacity} (макс. ${def?.maxSlots || capacity})</span></div>
            <div class="ph-mut">Расширяет вместимость текущего гаража.</div>
            ${!canExpand
              ? `<div class="ph-lock-note">${ico('lock')}<span>Предел гаража достигнут. Купите дом классом выше в «Районе домов».</span></div>`
              : (S.cash >= slotCost
                ? `<button class="ph-btn primary" data-pa="hm_expand">Расширить (+1 место) · ${fmtCash(slotCost)}</button>`
                : `<div class="ph-lock-note">${ico('lock')}<span>Недостаточно средств (нужно ${fmtCash(slotCost)})</span></div>`)}
          </div>
          <div class="ph-card ${hasHomeWs ? 'is-ok' : ''}">
            <div class="ph-row"><b class="ph-txt">Мастерская</b><span class="ph-pill ${hasHomeWs ? 'ok' : 'lock'}">${hasHomeWs ? 'Комната дома' : 'В городе'}</span></div>
            <div class="ph-mut">${hasHomeWs ? 'Оборудована прямо в доме — тюнинг доступен сразу.' : 'Сейчас в Промзоне. После покупки станет комнатой дома.'}</div>
            ${hasHomeWs
              ? `<button class="ph-btn good" data-pa="open_workshop">${ico('wrench')}<span>Открыть мастерскую</span></button>`
              : (S.cash >= wsCost
                ? `<button class="ph-btn primary" data-pa="hm_buy_ws">Купить для дома · ${fmtCash(wsCost)}</button>`
                : `<div class="ph-lock-note">${ico('lock')}<span>Недостаточно средств (нужно ${fmtCash(wsCost)})</span></div>`)}
          </div>
          <div class="ph-sec">Купленная недвижимость (${ownedHomes.length})</div>
          <div class="ph-mut">Новые дома покупаются в локации «Район домов» на карте.</div>
          ${ownedHomes.map(h => {
            const isCur = h.id === hm.currentId;
            const hCap = Math.min(h.maxSlots, h.baseSlots + (Number(hm.extraSlots?.[h.id]) || 0));
            const hWs = !!(h.hasBuiltInWorkshop || hm.workshops?.[h.id]);
            return `<div class="ph-card ${isCur ? 'is-active' : ''}"><div class="ph-row"><div><b class="ph-txt">${escHtml(h.name)}</b><div class="ph-mut">${escHtml(h.clsLabel || 'Дом')} · Гараж ${hCap} · ${hWs ? 'Мастерская есть' : 'Без мастерской'}</div></div>${isCur ? '<span class="ph-pill ok">Активен</span>' : `<button class="ph-btn good" data-pa="hm_set_main" data-v="${escHtml(h.id)}">Сделать основным</button>`}</div></div>`;
          }).join('')}`;
      }
      body.innerHTML = html;
      return;
    }

    // ---------- 6. АВТОСАЛОН (ВСЕ КЛАССЫ D/C/B/A/S/X И ВСЕ МАШИНЫ БЕЗ ОБРЕЗКИ!) ----------
    if (app === 'showroom') {
      const { parked, capacity } = hs;
      const fullGarage = parked.length >= capacity;
      const ord = (window.NDData?.ORD && window.NDData.ORD.length) ? window.NDData.ORD : cars.map((_, i) => i);
      const validOrd = ord.filter(ci => !!cars[ci]);

      const cntDC = validOrd.filter(ci => { const k = getCarClass(ci, cars[ci]); return k === 'D' || k === 'C'; }).length;
      const cntBA = validOrd.filter(ci => { const k = getCarClass(ci, cars[ci]); return k === 'B' || k === 'A'; }).length;
      const cntSX = validOrd.filter(ci => { const k = getCarClass(ci, cars[ci]); return k === 'S' || k === 'X'; }).length;

      const filtered = validOrd.filter(ci => {
        const cls = getCarClass(ci, cars[ci]);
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

      body.innerHTML = `
        <div class="ph-btabs">
          <button class="ph-btab ${STATE.showroomFilter === 'all' ? 'on' : ''}" data-pa="sr_flt" data-v="all">Все (${validOrd.length})</button>
          <button class="ph-btab ${STATE.showroomFilter === 'low' ? 'on' : ''}" data-pa="sr_flt" data-v="low">D / C (${cntDC})</button>
          <button class="ph-btab ${STATE.showroomFilter === 'mid' ? 'on' : ''}" data-pa="sr_flt" data-v="mid">B / A (${cntBA})</button>
          <button class="ph-btab ${STATE.showroomFilter === 'top' ? 'on' : ''}" data-pa="sr_flt" data-v="top">S / X (${cntSX})</button>
        </div>
        ${fullGarage ? `<div class="ph-lock-note">${ico('lock')}<span>Гараж заполнен (${parked.length}/${capacity}). Расширьте его в «Доме».</span></div>` : ''}` +
        filtered.map(ci => {
          const c = cars[ci], owned = !!S.o[ci], pr = Number(c.pr) || 0;
          const cls = getCarClass(ci, c);
          const lockR = fullGarage ? `Нет места в гараже (${parked.length}/${capacity})` : (S.cash < pr ? `Недостаточно средств (нужно ${fmtCash(pr)})` : '');
          return `<div class="ph-card ${owned ? 'is-ok' : (lockR ? 'is-locked' : '')}">
            <div class="ph-car-stage"><img src="${carImgSrc(ci)}" data-car-thumb="${carImgSrc(ci)}" alt="${escHtml(c.n)}" loading="lazy"></div>
            <div class="ph-row"><div><b class="ph-txt">${escHtml(c.n)}</b><div class="ph-mut">Класс ${cls} · ${String(c.drive || 'rwd').toUpperCase()} · ${c.g || 5} MT</div></div><span class="ph-pill ${owned ? 'ok' : 'amb'}">${owned ? 'В коллекции' : fmtCash(pr)}</span></div>
            <div class="ph-specs"><div><span>Мощность</span><b>${c.hp || 110} л.с.</b></div><div><span>Вес</span><b>${c.w || 1200} кг</b></div><div><span>Макс. RPM</span><b>${c.rpmMax || 7200}</b></div><div><span>Наддув</span><b>${c.tb ? 'Турбо' : 'Атмо'}</b></div></div>
            ${owned ? `<button class="ph-btn good" data-pa="gar_pick_open" data-v="${ci}">Перейти в гараж</button>` : (!lockR ? `<button class="ph-btn primary" data-pa="sr_buy" data-v="${ci}">Купить · ${fmtCash(pr)}</button>` : `<div class="ph-lock-note">${ico('lock')}<span>${escHtml(lockR)}</span></div>`)}
          </div>`;
        }).join('');
      scrubCarThumbsIn(body);
      return;
    }

    // ---------- 7. АУКЦИОН ----------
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

      body.innerHTML = `<div class="ph-mut">Подготовленные автомобили с доработками. Выкуп сразу ставит авто в свободный слот.</div>` +
        (fullGarage ? `<div class="ph-lock-note">${ico('lock')}<span>Гараж заполнен (${parked.length}/${capacity}).</span></div>` : '') +
        lots.map(lot => {
          const c = cars[lot.carIdx] || { n: 'Авто' };
          const remSec = Math.max(0, Math.ceil((lot.endsAt - Date.now()) / 1000));
          const nextBid = Math.round(lot.bid * 1.08);
          const owned = !!S.o[lot.carIdx];
          const lockR = owned ? 'Модель уже в коллекции' : (fullGarage ? `Гараж заполнен (${parked.length}/${capacity})` : (remSec <= 0 ? 'Торги завершены' : ''));
          return `<div class="ph-card ${lot.myBid ? 'is-active' : (lockR ? 'is-locked' : '')}">
            <div class="ph-car-stage"><img src="${carImgSrc(lot.carIdx)}" data-car-thumb="${carImgSrc(lot.carIdx)}" alt="${escHtml(c.n)}" loading="lazy"></div>
            <div class="ph-row"><div><b class="ph-txt">${escHtml(c.n)}</b><div class="ph-mut">Продавец: ${escHtml(lot.seller)} · ${escHtml(lot.tuneNote)}</div></div><span class="ph-pill ${remSec > 0 ? 'amb' : 'lock'}">${remSec > 0 ? `${remSec} с` : 'Закрыт'}</span></div>
            <div class="ph-row ph-mono" style="font-size:13px"><span>Ставка: <b>${fmtCash(lot.bid)}</b></span><span>Выкуп: <b>${fmtCash(lot.buyout)}</b></span></div>
            ${lockR ? `<div class="ph-lock-note">${ico('lock')}<span>${escHtml(lockR)}</span></div>` : `<div class="ph-grid2"><button class="ph-btn info" data-pa="auc_bid" data-v="${lot.id}" ${S.cash < nextBid || lot.myBid ? 'disabled' : ''}>${lot.myBid ? 'Ваша ставка' : `Ставка ${fmtCash(nextBid)}`}</button><button class="ph-btn primary" data-pa="auc_buy" data-v="${lot.id}" ${S.cash < lot.buyout ? 'disabled' : ''}>Выкуп ${fmtCash(lot.buyout)}</button></div>`}
          </div>`;
        }).join('');
      scrubCarThumbsIn(body);
      return;
    }

    // ---------- 8. СТИЛЬ И БРЕНДОВЫЙ ГАРДЕРОБ (2.5D ПЕРСОНАЖ + ДИАЛОГИ) ----------
    if (app === 'wardrobe') {
      const wSave = window.NDData?.ensureWardrobe?.(S) || { owned: {}, eq: {} };
      const cat = exp.WARDROBE_CATALOG || {};
      const defeatedMap = S?.exp?.story?.defeatedBosses || {};
      const slotList = [
        { k: 'top', lbl: 'Верх' },
        { k: 'bottom', lbl: 'Низ' },
        { k: 'shoes', lbl: 'Обувь' },
        { k: 'head', lbl: 'Голова' },
        { k: 'glasses', lbl: 'Очки' },
        { k: 'hair', lbl: 'Причёска' },
        { k: 'gloves', lbl: 'Перчатки' },
        { k: 'pose', lbl: 'Стойка' }
      ];
      const curSlot = slotList.some(x => x.k === STATE.wardrobeSlot) ? STATE.wardrobeSlot : 'top';
      const items = cat[curSlot] || [];
      const eqOut = window.NDData?.getEquippedOutfit?.(S) || {};

      hdr.innerHTML = `
        <div class="ph-app-hdr-l">
          <button class="ph-icon-btn" data-phback="1" aria-label="Назад">${ico('back')}</button>
          <h2>Стиль и шмот</h2>
        </div>
        <span class="ph-pill amb">REP ${S.rep || 0}</span>`;

      let html = `
        <div class="ph-card is-active">
          <div class="ph-row">
            <div>
              <b class="ph-txt">Текущий лук гонщика</b>
              <div class="ph-mut" style="font-size:13px">${escHtml(eqOut.top?.name || '')} · ${escHtml(eqOut.shoes?.name || '')}</div>
              <div class="ph-mut" style="font-size:12.5px">Стойка: ${escHtml(eqOut.pose?.name || 'На расслабоне')}</div>
            </div>
            <span class="ph-pill ok">2.5D</span>
          </div>
          ${window.NDOutfit ? `<div class="ph-outfit-prev">${window.NDOutfit.render(eqOut, { crop: 'full', bg: true })}</div>` : ''}
        </div>
        <div class="ph-btabs">
          ${slotList.map(sl => `<button class="ph-btab ${sl.k === curSlot ? 'on' : ''}" data-pa="wd_slot" data-v="${sl.k}">${sl.lbl}</button>`).join('')}
        </div>`;

      if (curSlot === 'pose') {
        html += items.map(ps => {
          const isEq = wSave.eq.pose === ps.id;
          return `<div class="ph-card ${isEq ? 'is-ok' : ''}">
            <div class="ph-row">
              <div><b class="ph-txt">${escHtml(ps.name)}</b><div class="ph-mut">${escHtml(ps.desc || '')}</div></div>
              ${isEq ? '<span class="ph-pill ok">Активна</span>' : `<button class="ph-btn primary" data-pa="wd_eq" data-slot="pose" data-v="${escHtml(ps.id)}">Выбрать</button>`}
            </div>
          </div>`;
        }).join('');
      } else {
        html += items.map(it => {
          const owned = !!wSave.owned[it.id] || (Number(it.pr) || 0) === 0;
          const isEq = wSave.eq[curSlot] === it.id;
          const repLocked = !owned && (S.rep || 0) < (Number(it.minRep) || 0);
          const bossLocked = !owned && it.bossReq && !defeatedMap[it.bossReq];
          const bossName = bossLocked ? ((exp.BOSSES_EXT || []).find(b => b.id === it.bossReq)?.name || 'босса') : '';
          const lockTxt = bossLocked
            ? `Откроется после победы над боссом: ${bossName}`
            : (repLocked ? `Требуется репутация: ${it.minRep}` : (S.cash < (it.pr || 0) ? `Нужно ${fmtCash(it.pr)}` : ''));
          const bgStyle = it.col ? `background:linear-gradient(145deg,${it.col},${it.sub || '#111622'})` : 'background:#161d2e';

          return `<div class="ph-card ${isEq ? 'is-ok' : (lockTxt && !owned ? 'is-locked' : '')}">
            <div class="ph-row">
              <div style="display:flex;align-items:center;gap:11px;min-width:0">
                <div class="ph-swatch-box" style="${bgStyle}">
                  ${window.NDOutfit ? window.NDOutfit.renderItem(curSlot, it, eqOut) : (it.img ? `<img src="${escHtml(it.img)}" alt="" onerror="this.style.display='none'">` : '')}
                </div>
                <div style="min-width:0">
                  <b class="ph-txt">${escHtml(it.name)}</b>
                  <div class="ph-mut">${escHtml(it.brand || 'Street')} · ${owned ? (isEq ? 'Надето' : 'В гардеробе') : fmtCash(it.pr)}</div>
                </div>
              </div>
              ${isEq
                ? '<span class="ph-pill ok">Надето</span>'
                : (owned
                  ? `<button class="ph-btn good" data-pa="wd_eq" data-slot="${curSlot}" data-v="${escHtml(it.id)}">Надеть</button>`
                  : (!lockTxt
                    ? `<button class="ph-btn primary" data-pa="wd_buy" data-slot="${curSlot}" data-v="${escHtml(it.id)}">${fmtCash(it.pr)}</button>`
                    : '<span class="ph-pill lock">Закрыто</span>'))}
            </div>
            ${lockTxt && !owned ? `<div class="ph-lock-note">${ico('lock')}<span>${escHtml(lockTxt)}</span></div>` : ''}
          </div>`;
        }).join('');
      }
      body.innerHTML = html;
      return;
    }

    // ---------- 9. ПЕРЕКУПЫ И Б/У АВТОРЫНОК (ЖИВОЙ ТОРГ + ПРОБЛЕМНЫЕ АВТО) ----------
    if (app === 'dealers') {
      const ownedIds = Object.keys(S.o || {}).filter(k => S.o[k]).map(Number).filter(i => i >= 0 && i < cars.length);
      if (STATE.sellCarIdx < 0 || !S.o[STATE.sellCarIdx]) STATE.sellCarIdx = ownedIds.find(i => i !== S.cur) ?? ownedIds[0] ?? 0;

      hdr.innerHTML = `
        <div class="ph-app-hdr-l">
          <button class="ph-icon-btn" data-phback="1" aria-label="Назад">${ico('back')}</button>
          <h2>Перекупы</h2>
        </div>
        <button class="ph-icon-btn" data-pa="dl_refresh" aria-label="Обновить">${ico('refresh')}</button>`;

      let html = `
        <div class="ph-grid2">
          <button class="ph-btn ${STATE.dealersTab === 'sell' ? 'primary' : ''}" data-pa="dl_tab" data-v="sell">Продать с торгом</button>
          <button class="ph-btn ${STATE.dealersTab === 'buy' ? 'primary' : ''}" data-pa="dl_tab" data-v="buy">Купить б/у авто</button>
        </div>`;

      if (STATE.dealersTab === 'sell') {
        if (ownedIds.length <= 1) {
          html += `<div class="ph-card"><div class="ph-lock-note">${ico('lock')}<span>Нельзя продать единственную машину в гараже. Купите второе авто, чтобы торговаться с перекупами.</span></div></div>`;
        } else if (STATE.bargain) {
          const bg = STATE.bargain;
          const dl = (exp.DEALERS_CATALOG || []).find(d => d.id === bg.dealerId) || {};
          const car = cars[bg.carIdx] || { n: 'Авто' };
          const patPct = Math.max(0, Math.round((bg.patience / Math.max(1, bg.maxPatience)) * 100));

          html += `
            <div class="ph-card is-active" style="border-color:${escHtml(dl.accent || '#e5a443')}">
              <div class="ph-row">
                <div style="display:flex;align-items:center;gap:10px">
                  <div class="ph-av ph-av-img" style="border-color:${escHtml(dl.accent || '#e5a443')}">${dealerAvatar(dl)}</div>
                  <div><b class="ph-txt">${escHtml(dl.name || 'Перекуп')}</b><div class="ph-mut">${escHtml(dl.role || '')}</div></div>
                </div>
                <span class="ph-pill ${bg.walked ? 'red' : 'amb'}">${bg.walked ? 'Ушёл' : `Терпение ${bg.patience}/${bg.maxPatience}`}</span>
              </div>
              <div class="ph-meter"><i style="width:${patPct}%"></i></div>
              <div class="ph-car-stage"><img src="${carImgSrc(bg.carIdx)}" data-car-thumb="${carImgSrc(bg.carIdx)}" alt="${escHtml(car.n)}"></div>
              <div class="ph-row"><b class="ph-txt">${escHtml(car.n)}</b><span class="ph-pill ok" style="font-size:15px">${fmtCash(bg.offer)}</span></div>
              <div class="ph-mut" style="padding:10px;border-radius:10px;background:#0c1019;border:1px solid #222c42">«${escHtml(bg.msg)}»</div>
              ${bg.walked
                ? `<button class="ph-btn" data-pa="dl_cancel">Выбрать другого перекупа</button>`
                : `<div class="ph-grid2">
                    <button class="ph-btn info" data-pa="dl_push" data-v="soft">Мягкий торг (+5%)</button>
                    <button class="ph-btn danger" data-pa="dl_push" data-v="hard">Надавить (+12%)</button>
                   </div>
                   <div class="ph-grid2">
                    <button class="ph-btn good" data-pa="dl_accept">Продать · ${fmtCash(bg.offer)}</button>
                    <button class="ph-btn" data-pa="dl_cancel">Отмена</button>
                   </div>`}
            </div>`;
        } else {
          const selCar = cars[STATE.sellCarIdx] || { n: 'Авто', pr: 20000 };
          const selStats = ND.stats ? ND.stats(STATE.sellCarIdx) : { hp: selCar.hp || 110 };
          const selCls = getCarClass(STATE.sellCarIdx, selCar);
          const dealers = exp.DEALERS_CATALOG || [];

          html += `
            <div class="ph-sec">Выберите машину на продажу</div>
            <div class="ph-btabs">
              ${ownedIds.map(ci => `<button class="ph-btab ${ci === STATE.sellCarIdx ? 'on' : ''}" data-pa="dl_pickcar" data-v="${ci}">${escHtml((cars[ci]?.n || 'Авто').slice(0, 16))}</button>`).join('')}
            </div>
            <div class="ph-card">
              <div class="ph-car-stage"><img src="${carImgSrc(STATE.sellCarIdx)}" data-car-thumb="${carImgSrc(STATE.sellCarIdx)}" alt="${escHtml(selCar.n)}"></div>
              <div class="ph-row"><div><b class="ph-txt">${escHtml(selCar.n)}</b><div class="ph-mut">Класс ${selCls} · ${selStats.hp} л.с.</div></div><span class="ph-pill amb">Рынок ${fmtCash(selCar.pr || 15000)}</span></div>
            </div>
            <div class="ph-sec">Кому предложить машину?</div>` +
            dealers.map(dl => `
              <div class="ph-card">
                <div class="ph-row">
                  <div style="display:flex;align-items:center;gap:10px">
                    <div class="ph-av ph-av-img" style="border-color:${escHtml(dl.accent || '#e5a443')}">${dealerAvatar(dl)}</div>
                    <div><b class="ph-txt">${escHtml(dl.name)}</b><div class="ph-mut">${escHtml(dl.role)}</div></div>
                  </div>
                  <span class="ph-pill blu">Терпение ${dl.maxPatience}</span>
                </div>
                <div class="ph-mut">${escHtml(dl.desc)}</div>
                <button class="ph-btn primary" data-pa="dl_start" data-v="${escHtml(dl.id)}">Начать торг</button>
              </div>`).join('');
        }
      } else {
        const lots = ensureUsedMarketLots(false);
        const { parked, capacity } = hs;
        const fullGarage = parked.length >= capacity;
        html += `
          <div class="ph-mut">Машины с рук на 18–32% дешевле автосалона. Осторожно: у части авто есть скрытые дефекты, которые всплывают в первом заезде или на диагностике в Гараже.</div>
          ${fullGarage ? `<div class="ph-lock-note">${ico('lock')}<span>Гараж заполнен (${parked.length}/${capacity}).</span></div>` : ''}` +
          lots.map(lot => {
            const c = cars[lot.carIdx] || { n: 'Авто' };
            const cls = getCarClass(lot.carIdx, c);
            const owned = !!S.o[lot.carIdx];
            const lockR = owned ? 'Уже есть в коллекции' : (fullGarage ? `Нет места (${parked.length}/${capacity})` : (S.cash < lot.price ? `Нужно ${fmtCash(lot.price)}` : ''));
            return `<div class="ph-card ${lockR ? 'is-locked' : ''}">
              <div class="ph-car-stage"><img src="${carImgSrc(lot.carIdx)}" data-car-thumb="${carImgSrc(lot.carIdx)}" alt="${escHtml(c.n)}" loading="lazy"></div>
              <div class="ph-row"><div><b class="ph-txt">${escHtml(c.n)}</b><div class="ph-mut">${escHtml(lot.seller)} · Класс ${cls}</div></div><span class="ph-pill ok">${fmtCash(lot.price)}</span></div>
              <div class="ph-mut" style="font-size:13px">${escHtml(lot.note)} (Салон: ${fmtCash(lot.marketPrice)})</div>
              ${lockR
                ? `<div class="ph-lock-note">${ico('lock')}<span>${escHtml(lockR)}</span></div>`
                : `<button class="ph-btn primary" data-pa="dl_buy_used" data-v="${escHtml(lot.id)}">Купить с рук · ${fmtCash(lot.price)}</button>`}
            </div>`;
          }).join('');
      }
      body.innerHTML = html;
      scrubCarThumbsIn(body);
      return;
    }
  }

  // =========================================================================
  // 9. ОБРАБОТЧИК ДЕЙСТВИЙ ВСЕХ ПРИЛОЖЕНИЙ
  // =========================================================================
  function handleAppAction(code, btn) {
    const ND = getND(); if (!ND) return;
    const S = ND.S, hs = getHomeState(), cars = getCars(), exp = getExp(), q = ND.st(S.cur);

    if (code === 'go_app') { openApp(btn.dataset.v); return; }
    if (code === 'open_story') { closePhone(); window.NDStory?.openStoryDossier?.(); return; }
    if (code === 'br_tab') { navigateBrowser(btn.dataset.v, true); renderActiveApp(); return; }
    if (code === 'br_back' && STATE.brHistIdx > 0) { STATE.brHistIdx--; STATE.browserTab = STATE.brHist[STATE.brHistIdx]; renderActiveApp(); return; }
    if (code === 'br_fwd' && STATE.brHistIdx < STATE.brHist.length - 1) { STATE.brHistIdx++; STATE.browserTab = STATE.brHist[STATE.brHistIdx]; renderActiveApp(); return; }
    if (code === 'cl_tab') { STATE.clansTab = btn.dataset.v; renderActiveApp(); return; }
    if (code === 'clan_col') { STATE.clanCreateCol = btn.dataset.v; renderActiveApp(); return; }
    if (code === 'sr_flt') { STATE.showroomFilter = btn.dataset.v; renderActiveApp(); return; }
    if (code === 'gar_view') { STATE.garageView = btn.dataset.v; renderActiveApp(); return; }
    if (code === 'ct_flt') { STATE.contactFilter = STATE.contactFilter === 'online' ? 'all' : 'online'; renderActiveApp(); return; }
    if (code === 'heist_sel') { STATE.selectedHeistIdx = Number(btn.dataset.v) || 0; renderActiveApp(); return; }
    if (code === 'sync_all') { requestOnlineSync(); renderActiveApp(); return; }

    // --- Кейсер (строго x1) ---
    if (code === 'case_sel') { STATE.selectedCaseId = Number(btn.dataset.v) || 0; STATE.lastCaseReward = null; renderActiveApp(); return; }
    if (code === 'case_open') { startSingleCaseAnimation(Number(btn.dataset.v) || 0, btn.dataset.buy === '1'); return; }

    // --- Подполье (без лимита +500 л.с., прошивка, слипер, ломбард) ---
    if (code === 'ug_hyper') {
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
    if (code === 'ug_trust_roll') {
      const tt = exp.TRUST_TUNE || { cost: 45000, successChance: 0.65 };
      if (S.cash < tt.cost || q.chipped === 1) return;
      S.cash -= tt.cost;
      q.chipped = Math.random() < tt.successChance ? 1 : -1;
      ND.save();
      ND.say(q.chipped === 1 ? 'Прошивка встала чисто (+6%)' : 'Мотор не выдержал прошивку', 2.0);
      renderActiveApp();
      return;
    }
    if (code === 'ug_trust_fix') {
      const fee = exp.TRUST_TUNE?.rebuildCost || 65000;
      if (S.cash < fee) return;
      S.cash -= fee; q.chipped = 0; q.turboHp = 100;
      ND.save(); renderActiveApp(); return;
    }
    if (code === 'ug_sleeper') {
      const sm = (exp.SLEEPER_MODS || []).find(x => x.id === btn.dataset.v);
      if (!sm || S.cash < sm.pr) return;
      S.cash -= sm.pr; q.sleeperHide = sm.hidePct;
      ND.save(); renderActiveApp(); return;
    }
    if (code === 'ug_pawn_put') {
      const loan = Math.round((cars[S.cur]?.pr || 0) * 0.6);
      if (loan < 1000) return;
      S.cash += loan;
      hs.E.pawns[S.cur] = { loan, repay: Math.round(loan * 1.15), until: Date.now() + 86400000 };
      ND.save(); renderActiveApp(); return;
    }
    if (code === 'ug_pawn_buy') {
      const pw = hs.E.pawns[btn.dataset.v];
      if (!pw || S.cash < pw.repay) return;
      S.cash -= pw.repay; delete hs.E.pawns[btn.dataset.v];
      ND.save(); renderActiveApp(); return;
    }

    // --- Нелегальное и Территории ---
    if (code === 'illegal_go') {
      const op = btn.dataset.v;
      hs.hm.atHome = false; hs.hm.atWorkshop = false; ND.save();
      closePhone();
      window.NDHomeScene?.hide?.();
      window.NDExpCore?.startCityOperation?.(op);
      return;
    }
    if (code === 'terr_tax') {
      let tot = 0;
      Object.keys(hs.E.taxBanks || {}).forEach(dk => {
        const holder = GLOBAL.territories[dk];
        if (holder && holder.ownerNick?.toLowerCase() === String(S.nick || '').toLowerCase() && hs.E.taxBanks[dk].bank > 0) {
          tot += hs.E.taxBanks[dk].bank; hs.E.taxBanks[dk].bank = 0;
        }
      });
      if (tot > 0) { S.cash += tot; ND.save(); ND.say(`Доход с районов: +${fmtCash(tot)}`, 1.8); renderActiveApp(); }
      return;
    }
    if (code === 'terr_go') {
      const dk = Number(btn.dataset.v) || 0;
      const holder = GLOBAL.territories[dk];
      hs.hm.atHome = false; ND.save();
      closePhone();
      window.NDHomeScene?.hide?.();
      if (!holder) {
        window.NDExpCore?.setActiveGhost?.(null);
        ND.startRace(null, { ta: 1, name: `Захват: ${getDist(dk).n}`, car: 0, hp: 100, prize: Math.round((ND.streetBasePrize?.(dk) || 12000) * 1.5), dist: 402, wet: 0, dk });
      } else {
        window.NDExpCore?.setActiveGhost?.(holder);
        const oppCi = Math.max(0, Math.min(cars.length - 1, Number(holder.car) || 0));
        ND.startRace(null, { name: `Запись: ${holder.ownerNick}`, car: oppCi, oppCol: holder.col || 0, oppExt: holder.ext || {}, hp: Math.max(95, Number(holder.hp) || 200), prize: Math.round((ND.streetBasePrize?.(dk) || 12000) * 2.2), dist: 402, wet: 0, dk });
      }
      return;
    }

    // --- Гараж и Дом ---
    if (code === 'gar_pick' || code === 'gar_pick_open') {
      const ci = Number(btn.dataset.v); if (!S.o[ci]) return;
      S.cur = ci; ensureState(); ND.save();
      if (code === 'gar_pick_open') openApp('garage'); else renderActiveApp();
      return;
    }
    if (code === 'gar_swap_in') {
      const ci = Number(btn.dataset.v); if (!S.o[ci]) return;
      const arr = hs.hm.parkedCars || [];
      const curPos = arr.indexOf(S.cur);
      if (curPos >= 0) arr[curPos] = ci; else if (arr.length < hs.capacity) arr.push(ci); else arr[arr.length - 1] = ci;
      S.cur = ci; ensureState(); ND.save(); STATE.garageView = 'cars'; renderActiveApp(); return;
    }
    if (code === 'open_workshop') {
      if (!hs.hasHomeWs) return;
      closePhone();
      window.NDHomeScene?.hide?.();
      ND.enterGarage?.();
      setTimeout(() => {
        if (ND.RT) ND.RT.sheet = 'workshop';
        document.querySelector('[data-a="openws"], [data-tab="workshop"], [data-sh="workshop"]')?.click();
        ND.ui?.();
      }, 80);
      return;
    }
    if (code === 'hm_expand') {
      const def = hs.def; if (hs.capacity >= def.maxSlots || S.cash < def.slotUpgradeCost) return;
      S.cash -= def.slotUpgradeCost; hs.hm.extraSlots[def.id] = (Number(hs.hm.extraSlots[def.id]) || 0) + 1;
      ensureState(); ND.save(); window.NDAudio?.beep?.(820, 0.14, 'triangle', 0.07); renderActiveApp(); return;
    }
    if (code === 'hm_buy_ws') {
      const def = hs.def; if (hs.hasHomeWs || S.cash < def.workshopCost) return;
      S.cash -= def.workshopCost; hs.hm.workshops[def.id] = 1;
      ND.save(); window.NDAudio?.beep?.(880, 0.16, 'triangle', 0.08); renderActiveApp(); return;
    }
    if (code === 'hm_set_main') {
      const hid = btn.dataset.v; if (!hs.hm.owned[hid]) return;
      hs.hm.currentId = hid; hs.hm.mapDk = getHomeDef(hid).dk || 0;
      ensureState(); ND.save(); window.NDWorldMap?.refreshHomeMarkerPosition?.();
      window.NDAudio?.beep?.(680, 0.12, 'triangle', 0.06); renderActiveApp(); return;
    }

    // --- Автосалон и Аукцион ---
    if (code === 'sr_buy') {
      const ci = Number(btn.dataset.v), c = cars[ci];
      if (!c || S.o[ci] || hs.parked.length >= hs.capacity || S.cash < c.pr) return;
      S.cash -= c.pr; S.o[ci] = 1; S.cur = ci;
      if (Array.isArray(hs.hm.parkedCars) && !hs.hm.parkedCars.includes(ci)) hs.hm.parkedCars.push(ci);
      ensureState(); ND.save(); window.NDAudio?.beep?.(900, 0.16, 'triangle', 0.08); renderActiveApp(); return;
    }
    if (code === 'auc_refresh') { STATE.auctionLots = []; ensureAuctionLots(); renderActiveApp(); return; }
    if (code === 'auc_bid' || code === 'auc_buy') {
      const lot = STATE.auctionLots.find(l => l.id === btn.dataset.v);
      if (!lot || S.o[lot.carIdx] || hs.parked.length >= hs.capacity) return;
      if (code === 'auc_bid') {
        const nextBid = Math.round(lot.bid * 1.08); if (S.cash < nextBid || lot.myBid) return;
        S.cash -= nextBid; lot.bid = nextBid; lot.myBid = true; ND.save(); renderActiveApp();
      } else {
        if (S.cash < lot.buyout) return;
        S.cash -= lot.buyout; S.o[lot.carIdx] = 1; S.cur = lot.carIdx;
        if (Array.isArray(hs.hm.parkedCars) && !hs.hm.parkedCars.includes(lot.carIdx)) hs.hm.parkedCars.push(lot.carIdx);
        STATE.auctionLots = STATE.auctionLots.filter(l => l.id !== lot.id);
        ensureState(); ND.save(); window.NDAudio?.beep?.(940, 0.18, 'triangle', 0.08); renderActiveApp();
      }
      return;
    }

    // --- Контакты (приглашения в гонку/комнату, чат, профиль, управление друзьями) ---
    if (code === 'fr_add' || code === 'fr_add_direct') {
      const qTxt = code === 'fr_add_direct' ? btn.dataset.v : (document.getElementById('phFrSearch')?.value || '').trim();
      if (!qTxt) return;
      window.NDWsSend?.({ t: 'fr_add', query: qTxt });
      ND.say('Заявка отправлена: ' + qTxt, 1.5);
      return;
    }
    if (code === 'fr_acc' || code === 'fr_dec') {
      window.NDWsSend?.({ t: 'fr_rep', fromKey: btn.dataset.v, ok: code === 'fr_acc' });
      setTimeout(renderActiveApp, 300); return;
    }
    if (code === 'fr_del') {
      window.NDWsSend?.({ t: 'fr_del', key: btn.dataset.v });
      STATE.contactSub = null; setTimeout(renderActiveApp, 300); return;
    }
    if (code === 'ct_chat' || code === 'ct_prof' || code === 'ct_inv_open') {
      const ost = window.NDOnline?.state || {};
      const qLow = STATE.contactQuery.trim().toLowerCase();
      const matchQ = p => !qLow || String(p.nick || '').toLowerCase().includes(qLow) || String(p.clan || '').toLowerCase().includes(qLow);
      const isFr = btn.dataset.src === 'friends';
      const frAll = (ost.friends || []).filter(matchQ);
      const src = isFr
        ? (STATE.contactFilter === 'online' ? frAll.filter(f => f.online) : frAll)
        : (ost.players || []).filter(p => p.id !== ost.myId && String(p.nick || '').toLowerCase() !== String(S.nick || '').toLowerCase()).filter(matchQ);
      const item = src[Number(btn.dataset.idx)];
      if (!item) return;
      STATE.contactSub = { view: code === 'ct_chat' ? 'chat' : (code === 'ct_inv_open' ? 'invite' : 'profile'), target: item, isFriend: isFr };
      renderActiveApp(); return;
    }
    if (code === 'ct_open_chat' && STATE.contactSub) { STATE.contactSub.view = 'chat'; renderActiveApp(); return; }
    if (code === 'ct_open_invite' && STATE.contactSub) { STATE.contactSub.view = 'invite'; renderActiveApp(); return; }
    if (code === 'inv_dist') { STATE.inviteDraft.dist = Number(btn.dataset.v) === 804 ? 804 : 402; renderActiveApp(); return; }
    if (code === 'inv_wager') { STATE.inviteDraft.wager = Math.max(0, Number(btn.dataset.v) || 0); renderActiveApp(); return; }
    if (code === 'ct_send_race') {
      const tid = btn.dataset.v; if (!tid) return;
      const dr = STATE.inviteDraft;
      if (S.cash < dr.wager) return;
      window.NDWsSend?.({
        t: 'chal', to: tid, dk: hs.hm.mapDk || 0, dist: dr.dist, wet: 0, wagerType: 'cash', wagerAmt: dr.wager,
        profile: { nick: S.nick, car: S.cur, hp: ND.stats(S.cur).hp, col: q.c || 0, ext: q.ext || {} }
      });
      ND.say(`Вызов ${dr.dist} м (${dr.wager ? fmtCash(dr.wager) : 'без ставки'}) отправлен`, 2.0);
      STATE.contactSub = null; renderActiveApp(); return;
    }
    if (code === 'ct_invite_room') {
      const tid = btn.dataset.v; if (!tid) return;
      if (window.NDOnline?.state?.room?.code) {
        window.NDWsSend?.({ t: 'room_invite', to: tid });
        ND.say('Приглашение в комнату отправлено', 1.8);
      } else {
        window.NDWsSend?.({ t: 'room_create', kind: 'city', mode: 'free', dk: hs.hm.mapDk || 0 });
        setTimeout(() => window.NDWsSend?.({ t: 'room_invite', to: tid }), 450);
        ND.say('Комната создана, приглашение отправлено', 2.0);
      }
      return;
    }
    if (code === 'dm_send' || code === 'dm_quick') {
      if (!STATE.contactSub?.target) return;
      const txt = code === 'dm_quick' ? btn.dataset.v : (document.getElementById('phDmInp')?.value || '').trim().slice(0, 120);
      if (!txt) return;
      const key = String(STATE.contactSub.target.nick || '').toLowerCase();
      if (!DM_LOG[key]) DM_LOG[key] = [];
      DM_LOG[key].push({ me: 1, txt, ts: Date.now() });
      if (DM_LOG[key].length > 35) DM_LOG[key].shift();
      try { localStorage.setItem(DM_CACHE_KEY, JSON.stringify(DM_LOG)); } catch {}
      renderActiveApp(); return;
    }

    // --- Кланы, Клановый чат и Комнаты ---
    if (code === 'clan_join') {
      const tag = btn.dataset.v, cl = GLOBAL.clans.find(x => x.tag === tag);
      window.NDWsSend?.({ t: 'clan_act', act: 'join', tag });
      if (cl && !S.clan) {
        S.clan = { tag: cl.tag, name: cl.name, col: cl.col, lvl: cl.lvl || 1, bank: cl.bank || 0, rep: cl.rep || 0 };
        ND.save(); STATE.clansTab = 'my'; renderActiveApp();
      }
      return;
    }
    if (code === 'clan_create') {
      const tag = (document.getElementById('phClTag')?.value || '').toUpperCase().replace(/[^A-ZА-Я0-9]/g, '').slice(0, 4);
      const name = (document.getElementById('phClName')?.value || '').trim().slice(0, 18);
      if (tag.length < 2 || name.length < 2 || S.cash < 25000) return;
      S.cash -= 25000;
      S.clan = { tag, name, col: STATE.clanCreateCol || '#d13b4c', lvl: 1, bank: 0, rep: 0 };
      window.NDWsSend?.({ t: 'clan_act', act: 'create', tag, name, col: S.clan.col });
      ND.save(); requestOnlineSync(); renderActiveApp(); return;
    }
    if (code === 'clan_donate') {
      const amt = Math.max(10000, Number(btn.dataset.v) || 10000);
      if (!S.clan || S.cash < amt) return;
      S.cash -= amt; S.clan.bank = (S.clan.bank || 0) + amt; S.clan.rep = (S.clan.rep || 0) + Math.round(amt / 1250);
      window.NDWsSend?.({ t: 'clan_act', act: 'donate', amt });
      ND.save(); requestOnlineSync(); renderActiveApp(); return;
    }
    if (code === 'clan_leave') {
      if (!S.clan) return;
      window.NDWsSend?.({ t: 'clan_act', act: 'leave' });
      S.clan = null; ND.save(); renderActiveApp(); return;
    }
    if (code === 'clan_chat_send') {
      const txt = (document.getElementById('phClanMsgInp')?.value || '').trim().slice(0, 120);
      if (!txt || !S.clan) return;
      window.NDWsSend?.({ t: 'clan_chat', txt });
      if (!window.NDOnline?.state?.connected) {
        GLOBAL.clanChat.push({ nick: S.nick || 'Вы', txt, ts: Date.now() });
        try { localStorage.setItem(CLAN_CHAT_KEY, JSON.stringify(GLOBAL.clanChat)); } catch {}
      }
      renderActiveApp(); return;
    }
    if (code === 'rm_mode') { STATE.roomDraft.kind = btn.dataset.k; STATE.roomDraft.mode = btn.dataset.m; renderActiveApp(); return; }
    if (code === 'rm_max') { STATE.roomDraft.maxPlayers = Number(btn.dataset.v) || 4; renderActiveApp(); return; }
    if (code === 'rm_leave') { window.NDWsSend?.({ t: 'room_leave' }); setTimeout(renderActiveApp, 250); return; }
    if (code === 'rm_create') {
      const bet = Math.max(0, Math.round(Number(document.getElementById('phRmBet')?.value) || 0));
      STATE.roomDraft.bet = bet;
      const rd = STATE.roomDraft;
      window.NDWsSend?.({ t: 'room_create', kind: rd.kind, mode: rd.mode, dk: hs.hm.mapDk || 0, bet, maxPlayers: rd.maxPlayers });
      hs.hm.atHome = false; ND.save();
      closePhone();
      window.NDHomeScene?.hide?.();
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
      window.NDHomeScene?.hide?.();
      return;
    }

    // --- Вкладки «Дом» и 2.5D Интерьер ---
    if (code === 'hm_tab') { STATE.homeTab = btn.dataset.v || 'overview'; renderActiveApp(); return; }
    if (code === 'int_buy' || code === 'int_eq') {
      const slot = btn.dataset.slot, id = btn.dataset.v;
      const intrSave = window.NDData?.ensureInterior?.(S);
      const item = (exp.INTERIOR_CATALOG?.[slot] || []).find(x => x.id === id);
      if (!intrSave || !item) return;
      if (code === 'int_buy') {
        if (S.cash < (item.pr || 0)) return;
        S.cash -= (item.pr || 0);
        intrSave.owned[id] = 1;
        window.NDAudio?.cash?.();
      }
      if (intrSave.owned[id] || !item.pr) {
        intrSave.eq[slot] = id;
        ND.save();
        window.NDHomeScene?.refreshCustomization?.();
        window.NDAudio?.click?.();
        ND.say(`Установлено: ${item.name}`, 1.6);
        renderActiveApp();
      }
      return;
    }

    // --- Брендовый гардероб «Стиль» ---
    if (code === 'wd_slot') { STATE.wardrobeSlot = btn.dataset.v || 'top'; renderActiveApp(); return; }
    if (code === 'wd_buy' || code === 'wd_eq') {
      const slot = btn.dataset.slot, id = btn.dataset.v;
      const wSave = window.NDData?.ensureWardrobe?.(S);
      const item = (exp.WARDROBE_CATALOG?.[slot] || []).find(x => x.id === id);
      if (!wSave || !item) return;
      if (code === 'wd_buy') {
        const defeatedMap = S?.exp?.story?.defeatedBosses || {};
        if ((S.rep || 0) < (item.minRep || 0)) return;
        if (item.bossReq && !defeatedMap[item.bossReq]) return;
        if (S.cash < (item.pr || 0)) return;
        S.cash -= (item.pr || 0);
        wSave.owned[id] = 1;
        window.NDAudio?.cash?.();
      }
      if (slot === 'pose' || wSave.owned[id] || !item.pr) {
        wSave.eq[slot] = id;
        ND.save();
        window.NDHomeScene?.refreshCustomization?.();
        window.NDAudio?.click?.();
        ND.say(slot === 'pose' ? `Стойка: ${item.name}` : `Надето: ${item.name}`, 1.6);
        renderActiveApp();
      }
      return;
    }

    // --- Сброс ориентировки (слуха) и ремонт дефектов б/у авто ---
    if (code === 'car_clear_noto') {
      const ci = btn.dataset.ci != null ? Number(btn.dataset.ci) : S.cur;
      const fee = Math.max(0, Number(btn.dataset.fee) || 8000);
      if (S.cash < fee) return;
      S.cash -= fee;
      const cq = ND.st(ci);
      if (cq) {
        cq.c = ((cq.c || 0) + 1) % Math.max(1, (window.NDData?.COL?.length || 10));
      }
      window.NDData?.resetCarNotoriety?.(S, ci);
      ND.save();
      window.NDAudio?.beep?.(880, 0.14, 'triangle', 0.07);
      ND.say('Цвет и номера обновлены — ориентировка сброшена (0%)', 2.0);
      renderActiveApp();
      return;
    }
    if (code === 'car_diag_def') {
      const ci = Number(btn.dataset.ci);
      if (S.cash < 1500) return;
      S.cash -= 1500;
      const def = window.NDData?.revealCarDefect?.(S, ci);
      ND.save();
      window.NDAudio?.beep?.(640, 0.1, 'triangle', 0.06);
      if (def) ND.say(`Диагностика: ${def.name}`, 2.0);
      renderActiveApp();
      return;
    }
    if (code === 'car_fix_def') {
      const ci = Number(btn.dataset.ci);
      const fee = Math.max(0, Number(btn.dataset.fee) || 8000);
      if (S.cash < fee) return;
      S.cash -= fee;
      window.NDData?.clearCarDefect?.(S, ci);
      const cq = ND.st(ci);
      if (cq) { cq.turboHp = 100; cq.tire = 100; }
      ND.save();
      window.NDAudio?.beep?.(920, 0.14, 'triangle', 0.07);
      ND.say('Дефект устранён — машина полностью исправна', 2.0);
      renderActiveApp();
      return;
    }

    // --- Живые перекупы с торгом и б/у авторынок ---
    if (code === 'dl_tab') { STATE.dealersTab = btn.dataset.v || 'sell'; STATE.bargain = null; renderActiveApp(); return; }
    if (code === 'dl_refresh') { STATE.bargain = null; ensureUsedMarketLots(true); renderActiveApp(); return; }
    if (code === 'dl_pickcar') { STATE.sellCarIdx = Number(btn.dataset.v) || 0; renderActiveApp(); return; }
    if (code === 'dl_cancel') { STATE.bargain = null; renderActiveApp(); return; }
    if (code === 'dl_start') {
      const dl = (exp.DEALERS_CATALOG || []).find(d => d.id === btn.dataset.v);
      const ci = STATE.sellCarIdx;
      const car = cars[ci];
      if (!dl || !car || !S.o[ci]) return;
      const cq = ND.st(ci) || {};
      const tuneLvls = (cq.u || []).reduce((a, b) => a + (Number(b) || 0), 0);
      const cls = getCarClass(ci, car);
      const basePr = Math.max(10000, Number(car.pr) || 15000);
      let bonusMul = 1.0;
      if (dl.id === 'dealer_tuner') bonusMul += Math.min(0.28, tuneLvls * 0.012);
      if (dl.id === 'dealer_collector' && ['A', 'S', 'X'].includes(cls)) bonusMul += 0.16;
      const hasDef = window.NDData?.getCarDefect?.(S, ci);
      if (hasDef && hasDef.revealed) bonusMul *= 0.88;

      const startOffer = Math.round(basePr * dl.baseOfferMul * bonusMul);
      const maxOffer = Math.round(basePr * dl.maxOfferMul * bonusMul);
      STATE.bargain = {
        dealerId: dl.id, carIdx: ci, offer: startOffer, maxOffer,
        patience: dl.maxPatience, maxPatience: dl.maxPatience,
        walked: false, step: 0,
        msg: `Смотрю твою ${car.n}. Готов забрать прямо сейчас за ${fmtCash(startOffer)}. По рукам?`
      };
      renderActiveApp();
      return;
    }
    if (code === 'dl_push' && STATE.bargain && !STATE.bargain.walked) {
      const bg = STATE.bargain;
      const isHard = btn.dataset.v === 'hard';
      const want = Math.round(bg.offer * (isHard ? 1.12 : 1.05));
      bg.step++;
      const successChance = isHard ? 0.44 : 0.74;
      if (want <= bg.maxOffer && Math.random() < successChance) {
        bg.offer = Math.min(bg.maxOffer, want);
        bg.patience = Math.max(1, bg.patience - (isHard ? 1 : 0));
        bg.msg = isHard
          ? `Жёстко торгуешься... Ладно, поднимаю до ${fmtCash(bg.offer)}, больше тянуть не буду.`
          : `Согласен, тачка живая — добавлю до ${fmtCash(bg.offer)}.`;
        window.NDAudio?.beep?.(780, 0.08, 'triangle', 0.05);
      } else {
        bg.patience -= (isHard ? 2 : 1);
        if (bg.patience <= 0) {
          bg.patience = 0;
          bg.walked = true;
          bg.msg = 'За такие деньги бери другого покупателя. Я поехал, сделка отменена.';
          window.NDAudio?.beep?.(220, 0.18, 'sawtooth', 0.06);
        } else {
          const tinyBump = Math.min(bg.maxOffer, Math.round(bg.offer * 1.02));
          bg.offer = tinyBump;
          bg.msg = `Не наглей. Край — ${fmtCash(bg.offer)}, решай быстрее.`;
        }
      }
      renderActiveApp();
      return;
    }
    if (code === 'dl_accept' && STATE.bargain && !STATE.bargain.walked) {
      const bg = STATE.bargain;
      const ownedIds = Object.keys(S.o || {}).filter(k => S.o[k]).map(Number);
      if (ownedIds.length <= 1 || !S.o[bg.carIdx]) return;
      S.cash += bg.offer;
      delete S.o[bg.carIdx];
      window.NDData?.clearCarDefect?.(S, bg.carIdx);
      window.NDData?.resetCarNotoriety?.(S, bg.carIdx);
      if (Array.isArray(hs.hm.parkedCars)) {
        hs.hm.parkedCars = hs.hm.parkedCars.filter(x => x !== bg.carIdx);
      }
      const nextOwned = Object.keys(S.o || {}).filter(k => S.o[k]).map(Number);
      if (S.cur === bg.carIdx && nextOwned.length) S.cur = nextOwned[0];
      ensureState();
      ND.save();
      STATE.bargain = null;
      window.NDAudio?.cash?.();
      ND.say(`Продано перекупу за ${fmtCash(bg.offer)}`, 2.2);
      renderActiveApp();
      return;
    }
    if (code === 'dl_buy_used') {
      const lot = STATE.usedLots.find(l => l.id === btn.dataset.v);
      if (!lot || S.o[lot.carIdx] || hs.parked.length >= hs.capacity || S.cash < lot.price) return;
      S.cash -= lot.price;
      S.o[lot.carIdx] = 1;
      S.cur = lot.carIdx;
      if (Array.isArray(hs.hm.parkedCars) && !hs.hm.parkedCars.includes(lot.carIdx)) hs.hm.parkedCars.push(lot.carIdx);
      if (lot.defectId) {
        window.NDData?.setCarDefect?.(S, lot.carIdx, lot.defectId, false);
      }
      STATE.usedLots = STATE.usedLots.filter(l => l.id !== lot.id);
      ensureState();
      ND.save();
      window.NDAudio?.cash?.();
      ND.say(`Куплено с рук: ${cars[lot.carIdx]?.n || 'Авто'} (проверь на диагностике в Гараже)`, 2.4);
      renderActiveApp();
      return;
    }
  }

  // =========================================================================
  // 10. СТРОГИЙ ЗАПРЕТ КЕЙСОВ ВНЕ БРАУЗЕРА И МАССОВОГО ОТКРЫТИЯ x5
  // =========================================================================
  let _supScheduled = false;
  function suppressLegacyShowroomCases() {
    if (_supScheduled) return;
    _supScheduled = true;
    requestAnimationFrame(() => {
      _supScheduled = false;
      const sb = document.getElementById('sheetBody');
      if (!sb) return;
      const sh = window.ND?.RT?.sheet || '';

      // 1. В окне Боссов полностью убираем старый сюжет («СЮЖЕТ (29/42)») и оставляем только 30 Боссов!
      if (sh === 'boss' || sh === 'story' || /чёрный список|сюжет/i.test(document.getElementById('sheetTitle')?.textContent || '')) {
        const stTitle = document.getElementById('sheetTitle');
        if (stTitle && /сюжет/i.test(stTitle.textContent || '')) stTitle.textContent = 'ЧЁРНЫЙ СПИСОК БОССОВ';
        let bossTabBtn = null, storyTabActive = false;
        sb.querySelectorAll('button').forEach(b => {
          const txt = (b.textContent || '').trim().toLowerCase();
          if (/^сюжет\s*\(/.test(txt) || txt === 'сюжет' || txt.includes('продолжить сюжет')) {
            if (b.classList.contains('on') || b.classList.contains('active') || b.classList.contains('go')) storyTabActive = true;
            b.style.display = 'none';
          }
          if (/30\s*боссов|боссов\s*\(/.test(txt)) {
            bossTabBtn = b;
            b.style.width = '100%';
            b.style.flex = '1';
          }
        });
        if (storyTabActive && bossTabBtn && !bossTabBtn.classList.contains('on')) {
          bossTabBtn.click();
        }
      }

      // 2. Убираем массовое открытие x5 и старые кейсы вне Браузера
      sb.querySelectorAll('button').forEach(b => {
        const txt = (b.textContent || '').toLowerCase();
        if (/(×|x|х)\s*5|5\s*кейс|открыть\s*5/.test(txt)) b.style.display = 'none';
        if ((sh === 'shop' || sh === 'cases') && /кейс/.test(txt)) b.style.display = 'none';
      });
      const oldSingle = document.getElementById('expSingleCaseBox');
      if (oldSingle) oldSingle.remove();
    });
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

    if (!window.NDHomeScene && !document.querySelector('script[src*="home_scene.js"]')) {
      const sc = document.createElement('script');
      sc.src = './home_scene.js?v=43';
      document.body.appendChild(sc);
    }

    window.NDPhone = {
      open: openPhone,
      close: closePhone,
      openApp,
      openBrowserTab,
      isOpen: () => STATE.open,
      setHandPhoneMounted: v => { STATE.handPhoneMounted = !!v; updateEdgeVisibility(); },
      setLocation: loc => {
        const st = ensureState();
        if (!st) return;
        const mode = loc === 'home' ? 'home' : (loc === 'district' ? 'district' : 'global');
        st.hm.atHome = mode === 'home';
        st.hm.inDistrict = mode === 'district';
        ND.save();
        // Старая нижняя панель #nav скрыта везде (Боссы, Сюжет и Дом вынесены в чистую верхнюю панель на 2D-карте)
        document.body.classList.add('nd-clean-hud');
        updateEdgeVisibility();
        if (mode === 'home') {
          window.NDWorldMap?.hide?.();
          window.NDMap?.setActive?.(false);
          window.NDHomeScene?.show?.();
        } else if (mode === 'district') {
          window.NDHomeScene?.hide?.();
          window.NDMap?.setActive?.(false);
          window.NDWorldMap?.show?.(true);
        } else {
          window.NDHomeScene?.hide?.();
          window.NDWorldMap?.hide?.();
          if (ND.RT) { ND.RT.garOpen = false; ND.RT.mode = 'map'; }
          window.NDMap?.setActive?.(true);
        }
        window.NDStory?.updateGlobalMapStoryBar?.();
      },
      setAtHome: v => {
        if (v) window.NDPhone?.setLocation?.('home');
        else {
          const st = ensureState();
          if (st) {
            st.hm.atHome = false;
            st.hm.inDistrict = false;
            ND.save();
            document.body.classList.add('nd-clean-hud');
            updateEdgeVisibility();
            window.NDHomeScene?.hide?.();
            window.NDStory?.updateGlobalMapStoryBar?.();
          }
        }
      },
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

    window.NDHub = {
      open: tab => openPhone(tab || ''),
      close: closePhone,
      openPhoneApp: tab => openPhone(tab || ''),
      openUnderground: () => openBrowserTab('underground'),
      closeUnderground: closePhone,
      getHomeState,
      onRaceFinishCheck: () => {}
    };
  }

  install();
})();
