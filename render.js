<!doctype html><html lang="ru"><head><meta charset="utf-8">
<meta name="viewport" content="width=device-width,initial-scale=1,maximum-scale=1,user-scalable=no,viewport-fit=cover">
<title>NIGHT DRAG · BLACKLIST</title>
<script src="https://telegram.org/js/telegram-web-app.js"></script>
<link href="https://fonts.googleapis.com/css2?family=Inter:wght@500;600;700&family=JetBrains+Mono:wght@500;700&display=swap" rel="stylesheet">
<style>
:root{
  --bg:#090b10;--panel:#10131c;--card:#161b27;--card2:#1c2232;
  --line:#252c3d;--line2:#38425c;--txt:#e6eaf2;--mut:#8b95a8;
  --crim:#9e2634;--crim2:#b83242;--acc:#d99a38;--grn:#3fb977;--blu:#52a5e0;--pur:#8c6cf0;
}
*{box-sizing:border-box;user-select:none;-webkit-user-select:none;-webkit-tap-highlight-color:transparent;touch-action:manipulation}
html,body{margin:0;height:100%;background:var(--bg);color:var(--txt);font:12px/1.35 "Inter",system-ui,sans-serif;overflow:hidden}

#mapCv{position:fixed;inset:0;width:100%;height:100%;display:block;z-index:1;touch-action:none;background:#060a13}
body.inrace #mapCv,body.city #mapCv{display:none}

#top{position:fixed;left:50%;transform:translateX(-50%);top:0;width:100%;max-width:520px;display:flex;align-items:center;justify-content:space-between;gap:6px;padding:calc(7px + env(safe-area-inset-top)) 10px 7px;background:rgba(10,12,18,.96);border-bottom:1px solid var(--line);z-index:20}
.pill{display:inline-flex;align-items:center;gap:5px;background:#171c28;border:1px solid var(--line2);padding:5px 9px;border-radius:7px;font:700 11px "JetBrains Mono",monospace;color:#eef2fa;cursor:pointer;transition:transform .08s}
.pill:active{transform:scale(.96)}
.pill svg{width:14px;height:14px;flex-shrink:0}
#cash{color:#6ee0a0}
#tro{color:var(--acc)}
.ico-btn{width:32px;height:32px;padding:0;border-radius:7px;background:#171c28;border:1px solid var(--line2);color:#d8dfec;display:inline-flex;align-items:center;justify-content:center;cursor:pointer}
.ico-btn svg{width:16px;height:16px;stroke:currentColor;fill:none;stroke-width:2}
.ico-btn:active{transform:scale(.94)}
body.inrace #top .map-only,body.city #top .map-only{display:none}

#mapTools{position:fixed;left:50%;transform:translateX(-50%);top:calc(52px + env(safe-area-inset-top));width:100%;max-width:520px;padding:0 10px;display:flex;justify-content:space-between;align-items:flex-start;gap:6px;pointer-events:none;z-index:8}
#mapTools>*{pointer-events:auto}
body.sheet-open #mapTools,body.inrace #mapTools,body.city #mapTools{display:none}
.fbar{display:flex;gap:4px;flex-wrap:wrap}
.fbtn{font:700 9.5px "Inter",sans-serif;padding:6px 9px;border-radius:6px;background:rgba(14,17,24,.94);border:1px solid var(--line2);color:var(--mut);cursor:pointer}
.fbtn.on{background:var(--crim);border-color:#c94552;color:#fff}
.zcol{display:flex;flex-direction:column;gap:4px}
.zbtn{width:32px;height:32px;border-radius:7px;background:rgba(14,17,24,.94);border:1px solid var(--line2);color:#eef2fa;font:700 15px "JetBrains Mono",monospace;display:flex;align-items:center;justify-content:center;cursor:pointer}

#quickDock{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(68px + env(safe-area-inset-bottom));width:min(calc(100% - 20px),500px);display:flex;gap:7px;z-index:9}
body.sheet-open #quickDock,body.inrace #quickDock,body.city #quickDock,body.poi-open #quickDock{display:none}
#quickDock .b{flex:1;padding:10px 8px;font-size:11px;font-weight:700}

#poiCard{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(68px + env(safe-area-inset-bottom));width:min(calc(100% - 20px),500px);z-index:11;animation:slideUp .16s ease-out}
body.sheet-open #poiCard,body.inrace #poiCard,body.city #poiCard{display:none!important}

#stage{position:fixed;left:50%;transform:translateX(-50%);top:calc(46px + env(safe-area-inset-top));width:100%;max-width:520px;z-index:16;display:none;flex-direction:column;background:#090b10}
body.gar-open #stage{display:flex;border-bottom:2px solid var(--line)}
body.inrace #stage{display:flex;bottom:0}
body.city #stage{display:block;inset:0;transform:none;max-width:none;top:0;z-index:5}
#cvWrap{position:relative;width:100%;aspect-ratio:16/9;flex-shrink:0;background:#080a10;overflow:hidden}
body.city #cvWrap{position:fixed;inset:0;width:100%;height:100%;aspect-ratio:auto}
#c,#fxCv{position:absolute;inset:0;width:100%;height:100%;display:block}
#fxCv{pointer-events:none;display:none}
#racePanel{flex:1;min-height:0;overflow-y:auto;padding:10px 10px calc(12px + env(safe-area-inset-bottom));display:none;flex-direction:column;gap:10px;background:linear-gradient(180deg,#0f121a,#080a0f)}
body.inrace #racePanel{display:flex}

#sheet{position:fixed;left:50%;transform:translateX(-50%);top:calc(52px + env(safe-area-inset-top));bottom:calc(62px + env(safe-area-inset-bottom));width:min(calc(100% - 12px),508px);background:rgba(14,17,24,.97);border:1px solid var(--line2);border-radius:12px;z-index:15;display:none;flex-direction:column;overflow:hidden;box-shadow:0 10px 28px rgba(0,0,0,.65);animation:slideUp .16s ease-out}
body.sheet-open #sheet{display:flex}
body.gar-open #sheet{top:calc(46px + env(safe-area-inset-top) + min(100vw,520px) * 0.5625);border-radius:0 0 12px 12px;border-top:0;width:min(100%,520px)}
body.inrace #sheet,body.city #sheet{display:none!important}
#sheetHead{display:flex;align-items:center;justify-content:space-between;padding:8px 10px;border-bottom:1px solid var(--line);background:#0d1018;flex-shrink:0}
#sheetBody{flex:1;min-height:0;overflow-y:auto;padding:9px 10px 14px;display:flex;flex-direction:column;gap:8px}
#sheetBody::-webkit-scrollbar,#racePanel::-webkit-scrollbar{width:4px}
#sheetBody::-webkit-scrollbar-thumb,#racePanel::-webkit-scrollbar-thumb{background:#2d3548;border-radius:4px}

#nav{position:fixed;left:50%;transform:translateX(-50%);bottom:0;width:100%;max-width:520px;display:grid;grid-template-columns:repeat(6,1fr);background:#0d1018;border-top:1px solid var(--line2);padding-bottom:env(safe-area-inset-bottom);z-index:20}
body.inrace #nav,body.city #nav{display:none}
#nav button{border:0;background:none;padding:8px 2px 7px;font:700 8.5px "Inter",sans-serif;color:var(--mut);display:flex;flex-direction:column;gap:3px;align-items:center;cursor:pointer;position:relative}
#nav button.on{color:#fff}
#nav button.on::before{content:"";position:absolute;top:0;left:16%;right:16%;height:2.5px;background:var(--crim2);border-radius:2px}
#nav svg{width:19px;height:19px;stroke:currentColor;fill:none;stroke-width:1.9}

.b{font:600 11px "Inter",sans-serif;color:#eef2fa;border:1px solid var(--line2);background:linear-gradient(180deg,#232938,#171c28);padding:8px 10px;border-radius:7px;box-shadow:0 2px 0 #06080d;cursor:pointer;display:inline-flex;align-items:center;justify-content:center;gap:5px;transition:transform .07s}
.b:active{transform:translateY(2px);box-shadow:none}
.b.crim{border-color:#c94552;background:linear-gradient(180deg,#a82938,#751a25);color:#fff;box-shadow:0 2px 0 #380b11}
.b.on{border-color:var(--acc);background:linear-gradient(180deg,#e0a542,#a87119);color:#140e05;box-shadow:0 2px 0 #472e05}
.b.go{border-color:#50c988;background:linear-gradient(180deg,#308c5b,#1f613e);color:#fff;box-shadow:0 2px 0 #0d2b1b}
.b.blu{border-color:#68b8f2;background:linear-gradient(180deg,#2a6b9e,#1c4a6e);color:#fff}
.b:disabled{opacity:.38;cursor:default;transform:none}
.card{border:1px solid var(--line);background:var(--card);border-radius:9px;padding:10px;display:flex;flex-direction:column;gap:7px}
.row{display:flex;gap:6px;align-items:center;justify-content:space-between}
.grid2{display:grid;grid-template-columns:repeat(2,1fr);gap:6px}
.grid3{display:grid;grid-template-columns:repeat(3,1fr);gap:5px}
.grid4{display:grid;grid-template-columns:repeat(4,1fr);gap:5px}
.tabs{display:flex;gap:4px}.tabs .b{flex:1;padding:7px 3px;font-size:10px;white-space:nowrap}
.pills{display:flex;gap:3px;background:#0d1018;padding:3px;border-radius:7px;border:1px solid var(--line)}
.pills .b{flex:1;padding:6px 3px;font-size:9.5px;border:0;background:transparent;box-shadow:none;color:var(--mut)}
.pills .b.on{background:#232a3b;color:#fff;border:1px solid var(--line2)}
.m{color:var(--mut);font-size:11px;line-height:1.4}
.mono{font-family:"JetBrains Mono",monospace}
h2{margin:0;font-size:13px;font-weight:700;color:#fff;line-height:1.2}
.badge{font:700 9px "JetBrains Mono",monospace;padding:2px 6px;border-radius:4px;background:#1e2433;color:#d6dce8;border:1px solid #323b50;white-space:nowrap}
.r0{color:#cfd6e0;border-color:#4b5563}.r1{color:#5cb8ff;border-color:#3b82f6}.r2{color:#b08ef7;border-color:#7c5ce6}.r3{color:#e8ba4a;border-color:#b8861e}
.pips{font:700 11px "JetBrains Mono",monospace;color:var(--acc);letter-spacing:1.5px}
.tbar{height:6px;background:#1f2536;border-radius:4px;overflow:hidden;flex:1}
.tbar>div{height:100%;border-radius:4px;transition:width .25s}
.text-input,select.text-input{width:100%;background:#0c0f16;border:1px solid var(--line2);border-radius:6px;padding:7px 8px;color:#eef2fa;font:600 11px "JetBrains Mono",monospace}
.sw{width:28px;height:28px;border-radius:6px;border:2px solid #090b10;padding:0;cursor:pointer;position:relative;display:inline-flex;align-items:center;justify-content:center;font:700 9px "JetBrains Mono",monospace;color:#fff}
.sw.on{outline:2px solid #fff;outline-offset:1px}
.sw.locked::after{content:"$";font-size:9px;background:rgba(0,0,0,.62);padding:1px 3px;border-radius:3px}
.ext-btn{flex-direction:column;gap:2px;padding:7px 3px;font-size:10px;line-height:1.15}
.ext-pr{font:700 8px "JetBrains Mono",monospace;opacity:.85}
.rim-tile{display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 4px;border-radius:8px;background:#121622;border:1px solid var(--line2);cursor:pointer;text-align:center}
.rim-tile.on{border-color:var(--acc);background:rgba(217,154,56,.16)}
.rim-tile img{width:46px;height:46px;object-fit:contain;border-radius:50%}
.hidden{display:none!important}
.ctag{font:700 9.5px "JetBrains Mono",monospace;padding:2px 5px;border-radius:4px;color:#fff;display:inline-block}
.dot-on{width:7px;height:7px;border-radius:50%;background:var(--grn);display:inline-block}
.dot-off{width:7px;height:7px;border-radius:50%;background:#4a5266;display:inline-block}
.stat-grid{display:grid;grid-template-columns:1fr 1fr;gap:5px;font:600 10px "JetBrains Mono",monospace}
.stat-box{background:#0e111a;border:1px solid var(--line);border-radius:6px;padding:5px 7px;display:flex;justify-content:space-between;align-items:center}
.stat-bars{display:grid;grid-template-columns:repeat(3,1fr);gap:8px;background:#0f131d;border:1px solid var(--line);border-radius:8px;padding:7px 8px}
.stat-bars .sb-lbl{font-size:9px;color:var(--mut);margin-bottom:3px;display:flex;justify-content:space-between}

.rpg-stage{display:flex;align-items:flex-end;gap:8px;padding:10px 6px 4px;background:linear-gradient(180deg,#161b29,#0d1018);border:1px solid var(--line);border-radius:9px;position:relative;min-height:186px}
.rpg-char{width:116px;flex-shrink:0;display:flex;flex-direction:column;align-items:center;justify-content:flex-end}
.rpg-char::after{content:"";width:72px;height:9px;border-radius:50%;background:rgba(0,0,0,.55);margin-top:-6px}
.boss-sprite{width:110px;height:184px;object-fit:contain;image-rendering:pixelated;image-rendering:crisp-edges}
.rpg-bubble-wrap{flex:1;min-width:0;align-self:flex-start;margin-top:4px;position:relative}
.rpg-bubble{background:linear-gradient(180deg,#d8e8f2,#c0d6e6);border:2px solid #2b3344;border-radius:6px;box-shadow:0 3px 0 #10141f;overflow:hidden;position:relative}
.rpg-bhead{background:linear-gradient(180deg,#3d475c,#2c3445);color:#f0f4fa;padding:5px 8px;font:700 11px "Inter",sans-serif;border-bottom:2px solid #1d222e;display:flex;justify-content:space-between;align-items:center;gap:4px}
.rpg-bbody{padding:8px 9px 14px;color:#141a26;font:600 11.5px/1.42 "Inter",sans-serif;position:relative}
.rpg-bbody .sub{color:#2d3c52;font-size:10.5px;margin-top:6px;font-weight:500}
.rpg-next-tri{position:absolute;right:7px;bottom:5px;width:0;height:0;border-left:5px solid transparent;border-right:5px solid transparent;border-top:6px solid #2c3445}
.rpg-tail{position:absolute;left:-9px;top:38px;width:0;height:0;border-top:7px solid transparent;border-bottom:7px solid transparent;border-right:9px solid #2b3344}
.rpg-tail::after{content:"";position:absolute;left:3px;top:-5px;width:0;height:0;border-top:5px solid transparent;border-bottom:5px solid transparent;border-right:7px solid #cbe0ee}

.boss-card{display:flex;gap:9px;align-items:center;padding:8px;border-radius:9px;background:#141824;border:1px solid var(--line);cursor:pointer}
.boss-card.next{border-color:var(--crim2);background:linear-gradient(90deg,rgba(158,38,52,.22),#141824)}
.boss-card.done{opacity:.68;border-color:#264a38}
.boss-card.locked{opacity:.48}
.boss-ava{width:46px;height:46px;border-radius:8px;overflow:hidden;border:1.5px solid var(--line2);flex-shrink:0;position:relative;background:#121622}
.boss-rank{position:absolute;top:1px;left:1px;background:rgba(10,12,18,.9);color:#f0c44d;font:700 8px "JetBrains Mono",monospace;padding:1px 3px;border-radius:3px}

.stk-tile{display:flex;flex-direction:column;align-items:center;gap:3px;padding:6px 4px;border-radius:7px;background:#121622;border:1px solid var(--line);cursor:pointer;text-align:center}
.stk-tile img{width:40px;height:40px;object-fit:contain}
.layer-chip{padding:5px 8px;border-radius:6px;background:#151a26;border:1px solid var(--line2);font:600 10px "Inter",sans-serif;color:#d6dce8;cursor:pointer;white-space:nowrap}
.layer-chip.on{background:var(--crim);border-color:#d94c5b;color:#fff}

.plate{display:inline-flex;align-items:stretch;border-radius:4px;overflow:hidden;border:2px solid #141820;font:700 11px "JetBrains Mono",monospace;letter-spacing:1px}
.plate .pm{padding:2px 7px;display:flex;align-items:center}
.plate .pr{padding:2px 4px;border-left:1.5px solid rgba(0,0,0,.35);display:flex;flex-direction:column;align-items:center;justify-content:center;font-size:8.5px;line-height:1}
.plate.st1{background:#f3f5f8;color:#111}.plate.st2{background:#12151c;color:#f2f5fa;border-color:#4b5568}.plate.st2 .pr{border-color:#343c4d;color:var(--acc)}
.plate.st3{background:linear-gradient(135deg,#f5d061,#b88318);color:#140e04;border-color:#694808}
.plate.st4{background:#f5f7f5;color:#166335;border-color:#166335}.plate.st4 .pr{background:#166335;color:#fff;border:0}
.plate.st5{background:#f3f5f8;color:#111}.plate.st5 .eu{background:#1c4da1;color:#ffd84a;padding:2px 4px;font-size:7.5px;display:flex;align-items:center}
.flag-ru{width:13px;height:5px;margin-top:2px;background:linear-gradient(180deg,#fff 0 33%,#1d4ed8 33% 66%,#dc2626 66% 100%);border:.5px solid rgba(0,0,0,.25)}

.race-bar{flex:1;display:flex;flex-direction:column;gap:10px;min-height:0}
.ctl3{display:grid;grid-template-columns:1fr 78px 1.45fr;gap:10px;flex:1;min-height:175px;touch-action:none}.ctl3,.ctl3 *{touch-action:none}
.ctl3 .mid{display:flex;flex-direction:column;gap:8px}.ctl3 .mid .b{flex:1;padding:0;font:700 17px "JetBrains Mono",monospace;border-radius:10px}
.ped{font:700 14px "JetBrains Mono",monospace;border-radius:12px;border-width:3px;background:repeating-linear-gradient(180deg,#242a38 0 7px,#181c26 7px 14px);box-shadow:0 5px 0 #06080d}
.ped.gas{background:repeating-linear-gradient(180deg,#213c2f 0 7px,#15281f 7px 14px);border-color:#4ec27d;font-size:17px;color:#c2f7d8}
.ped.brake{border-color:#a82938;color:#f5c2c6}
.pressed{transform:translateY(4px) scale(.97)!important;box-shadow:0 1px 0 #06080d!important;filter:brightness(1.25)}

#cityRail{position:fixed;left:10px;top:calc(64px + env(safe-area-inset-top));display:none;flex-direction:column;gap:6px;z-index:10}
body.city #cityRail{display:flex}
.rail-btn{width:54px;padding:7px 4px;border-radius:9px;background:rgba(14,17,24,.92);border:1px solid var(--line2);color:#e6eaf2;display:flex;flex-direction:column;align-items:center;gap:3px;font:700 8.5px "Inter",sans-serif;cursor:pointer}
.rail-btn svg{width:17px;height:17px;stroke:var(--acc);fill:none;stroke-width:2}
#bSpot{position:fixed;left:50%;transform:translateX(-50%);bottom:calc(96px + env(safe-area-inset-bottom));z-index:11;padding:10px 18px;font-size:12px;border-radius:9px}
#cbL{position:fixed;left:12px;bottom:calc(16px + env(safe-area-inset-bottom));display:none;gap:10px;z-index:10}
#cb{position:fixed;right:12px;bottom:calc(16px + env(safe-area-inset-bottom));display:none;flex-direction:column;gap:8px;align-items:flex-end;z-index:10}
body.city #cb{display:flex}
body.city.btnctl #cbL{display:flex}
body.flip #cb{right:auto;left:12px;align-items:flex-start}
body.flip.btnctl #cbL{left:auto;right:12px}
.cbtn{background:rgba(18,22,32,.88);border:2px solid #3c465e;color:#eef2fa;border-radius:11px;display:inline-flex;align-items:center;justify-content:center;font:700 10px "JetBrains Mono",monospace;opacity:var(--al,.84);touch-action:none;cursor:pointer}
.cbtn.steer{width:62px;height:56px;font-size:18px}
.cbtn.ped-b{width:54px;height:60px;background:repeating-linear-gradient(-45deg,rgba(36,42,58,.92) 0 6px,rgba(20,24,34,.92) 6px 12px);border-color:#a82938}
.cbtn.ped-g{width:54px;height:78px;background:repeating-linear-gradient(-45deg,rgba(32,60,46,.92) 0 6px,rgba(18,36,28,.92) 6px 12px);border-color:#4ec27d;display:none}
body.city.btnctl .cbtn.ped-g{display:inline-flex}
.cbtn.drf{width:54px;height:38px;border-color:var(--acc);color:var(--acc);border-radius:9px}
.cbtn.n2{width:46px;height:38px;border-color:var(--blu);color:#8ad2ff;border-radius:9px}
.cbtn.sm{height:28px;padding:0 9px;border-radius:14px;font-size:9px;border-width:1px}

#dlg{position:fixed;inset:0;z-index:30;background:rgba(4,6,11,.84);display:flex;align-items:center;justify-content:center;padding:12px}
#dlg>.card{width:min(94vw,420px);max-height:86vh;overflow-y:auto;box-shadow:0 12px 32px rgba(0,0,0,.65);background:#141824}
#dlg>.card::-webkit-scrollbar{width:4px}
#dlg>.card::-webkit-scrollbar-thumb{background:#2d3548;border-radius:4px}
.story-box{background:#0d1018;border:1px solid var(--line2);border-radius:8px;padding:10px;color:#e6eaf2;font-size:12px;line-height:1.5}
.chat-box{max-height:150px;overflow-y:auto;background:#0c0f16;border:1px solid var(--line);border-radius:8px;padding:7px;display:flex;flex-direction:column;gap:4px}
.chat-msg{font-size:11px;line-height:1.35}.chat-msg b{color:var(--acc)}
.rl-wrap{position:relative;height:114px;background:linear-gradient(180deg,#080a10,#131722);border:1px solid var(--line2);border-radius:10px;overflow:hidden}
.rl-ptr{position:absolute;left:50%;top:0;bottom:0;width:3px;background:var(--acc);z-index:4;transform:translateX(-50%)}
.rl-track{display:flex;align-items:center;height:100%;gap:8px;padding:0 8px;will-change:transform}
.rl-item{flex:0 0 106px;height:94px;border-radius:8px;background:linear-gradient(180deg,#1c2233,#121622);border:1px solid #353f57;border-bottom:3px solid currentColor;display:flex;flex-direction:column;align-items:center;justify-content:space-between;padding:6px 5px;text-align:center}
.rl-item.win{transform:scale(1.04);border-color:#fff}
.rl-icon{width:46px;height:36px;display:flex;align-items:center;justify-content:center}
.rl-icon svg{width:30px;height:30px;stroke:currentColor;fill:none;stroke-width:1.8}
.rl-icon img{width:86px;height:38px;object-fit:contain}
.rl-name{font:700 9px/1.15 "Inter",sans-serif;color:#eef2fa;max-width:96px;overflow:hidden;text-overflow:ellipsis;display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical}
.rl-rar{font:700 8px "JetBrains Mono",monospace;opacity:.9}
@keyframes slideUp{from{opacity:0;transform:translate(-50%,12px)}to{opacity:1;transform:translate(-50%,0)}}
</style></head><body class="mapmode">

<canvas id="mapCv"></canvas>

<div id="top">
  <button class="pill" id="topCash"><svg viewBox="0 0 24 24" fill="none" stroke="#3fb977" stroke-width="2"><rect x="2" y="6" width="20" height="12" rx="2"/><circle cx="12" cy="12" r="3"/></svg><span id="cash">$0</span></button>
  <button class="pill" id="topProf"><svg viewBox="0 0 24 24" fill="#d99a38"><path d="M12 2l2.9 6.2 6.8.8-5 4.6 1.3 6.7L12 17l-6 3.3 1.3-6.7-5-4.6 6.8-.8z"/></svg><span id="tro">LV1</span></button>
  <div class="row map-only" style="gap:5px">
    <button class="ico-btn" id="btnOnlTop" title="Онлайн"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="9"/><path d="M3 12h18M12 3a14 14 0 0 1 0 18M12 3a14 14 0 0 0 0 18"/></svg></button>
    <button class="ico-btn" id="btnSetTop" title="Настройки"><svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="3"/><path d="M19.4 15a1.6 1.6 0 0 0 .3 1.8l.1.1a2 2 0 1 1-2.8 2.8l-.1-.1a1.6 1.6 0 0 0-1.8-.3 1.6 1.6 0 0 0-1 1.5V21a2 2 0 1 1-4 0v-.1a1.6 1.6 0 0 0-1-1.5 1.6 1.6 0 0 0-1.8.3l-.1.1a2 2 0 1 1-2.8-2.8l.1-.1a1.6 1.6 0 0 0 .3-1.8 1.6 1.6 0 0 0-1.5-1H3a2 2 0 1 1 0-4h.1a1.6 1.6 0 0 0 1.5-1 1.6 1.6 0 0 0-.3-1.8l-.1-.1a2 2 0 1 1 2.8-2.8l.1.1a1.6 1.6 0 0 0 1.8.3h.1a1.6 1.6 0 0 0 1-1.5V3a2 2 0 1 1 4 0v.1a1.6 1.6 0 0 0 1 1.5 1.6 1.6 0 0 0 1.8-.3l.1-.1a2 2 0 1 1 2.8 2.8l-.1.1a1.6 1.6 0 0 0-.3 1.8v.1a1.6 1.6 0 0 0 1.5 1H21a2 2 0 1 1 0 4h-.1a1.6 1.6 0 0 0-1.5 1z"/></svg></button>
  </div>
</div>

<div id="mapTools">
  <div class="fbar" id="mapFilters">
    <button class="fbtn on" data-mf="all">ВСЕ</button>
    <button class="fbtn" data-mf="boss">БОССЫ</button>
    <button class="fbtn" data-mf="race">ГОНКИ</button>
    <button class="fbtn" data-mf="order">ЗАКАЗЫ</button>
    <button class="fbtn" data-mf="place">МЕСТА</button>
  </div>
  <div class="zcol">
    <button class="zbtn" id="zIn">+</button>
    <button class="zbtn" id="zOut">−</button>
    <button class="zbtn" id="zHome" style="font-size:11px">⌖</button>
  </div>
</div>

<div id="quickDock">
  <button class="b on" id="qStory">СЮЖЕТ ▸</button>
  <button class="b crim" id="qRace">БЫСТРЫЙ ДРАГ</button>
  <button class="b" id="qCity">2.5D ГОРОД</button>
</div>

<div id="poiCard" class="hidden"></div>

<div id="stage">
  <div id="cvWrap">
    <canvas id="c"></canvas>
    <canvas id="fxCv"></canvas>
  </div>
  <div id="racePanel"></div>
</div>

<div id="sheet">
  <div id="sheetHead">
    <h2 id="sheetTitle">РАЗДЕЛ</h2>
    <button class="b" id="sheetClose" style="padding:4px 9px;font-size:10px">НА КАРТУ ✕</button>
  </div>
  <div id="sheetBody"></div>
</div>

<div id="cityRail">
  <button class="rail-btn" id="bMapRet"><svg viewBox="0 0 24 24"><path d="M12 21s-6-5.5-6-10a6 6 0 1 1 12 0c0 4.5-6 10-6 10z"/><circle cx="12" cy="11" r="2"/></svg>Карта</button>
  <button class="rail-btn" id="bOrdCity"><svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>Заказы</button>
  <button class="rail-btn" id="bGarCity"><svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7v9H3z"/><path d="M8 20v-6h8v6"/></svg>Гараж</button>
</div>
<button class="b on hidden" id="bSpot">ВОЙТИ</button>
<div id="cbL"><button class="cbtn steer" id="bLt">◀</button><button class="cbtn steer" id="bRt">▶</button></div>
<div id="cb">
  <div class="row"><button class="cbtn sm" id="bCtl">УПР</button><button class="cbtn sm" id="bT">СВЕТ</button><button class="cbtn sm" id="bX">КАРТА</button></div>
  <div class="row"><button class="cbtn drf" id="bDr">ДРИФТ</button><button class="cbtn n2" id="bN">N2O</button></div>
  <div class="row" style="align-items:flex-end"><button class="cbtn ped-b" id="bB">ТОРМ</button><button class="cbtn ped-g" id="bG">ГАЗ</button></div>
</div>

<div id="dlg" class="hidden"></div>

<div id="nav">
  <button class="on" data-sh="map"><svg viewBox="0 0 24 24"><path d="M12 21s-6-5.5-6-10a6 6 0 1 1 12 0c0 4.5-6 10-6 10z"/><circle cx="12" cy="11" r="2"/></svg>КАРТА</button>
  <button data-sh="bosses"><svg viewBox="0 0 24 24"><path d="M4 17l2-10 6 5 6-5 2 10z"/><path d="M4 20h16"/></svg>БОССЫ</button>
  <button data-sh="garage"><svg viewBox="0 0 24 24"><path d="M3 11l9-7 9 7v9H3z"/><path d="M8 20v-6h8v6"/></svg>ГАРАЖ</button>
  <button data-sh="orders"><svg viewBox="0 0 24 24"><rect x="3" y="7" width="18" height="13" rx="2"/><path d="M8 7V5a2 2 0 0 1 2-2h4a2 2 0 0 1 2 2v2"/></svg>ЗАКАЗЫ</button>
  <button data-sh="shop"><svg viewBox="0 0 24 24"><path d="M3 4h3l2 11h10l2-8H7"/><circle cx="9" cy="19" r="1.5"/><circle cx="17" cy="19" r="1.5"/></svg>САЛОН</button>
  <button data-sh="clan"><svg viewBox="0 0 24 24"><path d="M12 3l8 4v6c0 5-3.5 7.5-8 9-4.5-1.5-8-4-8-9V7l8-4z"/></svg>КЛАН</button>
</div>

<script>
  window.ND_WS_URL = 'wss://drag-racing-tma.onrender.com';
</script>
<script src="./audio.js?v=9"></script>
<script src="./boss_art.js?v=9"></script>
<script src="./data.js?v=9"></script>
<script src="./stickers.js?v=9"></script>
<script src="./shaders.js?v=9"></script>
<script src="./online.js?v=9"></script>
<script src="./map.js?v=9"></script>
<script>
const $=s=>document.querySelector(s),tg=window.Telegram?.WebApp;
try{tg?.ready();tg?.expand();tg?.disableVerticalSwipes?.();tg?.setHeaderColor?.('#0e1118');tg?.setBackgroundColor?.('#090b10')}catch{}
const cv=$('#c'),m=cv.getContext('2d');
const hs=n=>{n=Math.sin(n*127.1)*43758.5453;return n-Math.floor(n)};
const hsl=(c,d)=>`hsl(${c[0]} ${c[1]}% ${Math.max(4,Math.min(96,c[2]+d))}%)`;
function fmt$(n,short=false){
  n=Math.round(n||0);
  if(short&&Math.abs(n)>=1e6)return '$'+(n/1e6).toFixed(n>=1e7?1:2)+'M';
  if(short&&Math.abs(n)>=1e5)return '$'+(n/1e3).toFixed(0)+'K';
  return '$'+n.toLocaleString('en-US');
}

const DATA=window.NDData||{};
const {
  COL=[],LC=[],CLAN_COLS=[],GEAR_SETS={},CARS=[],ORD=[],CLN={},CC=[],DIST=[],
  trackElevation=()=>({y:0,slope:0}),trackGripAt=()=>({type:'asphalt',grip:1}),
  BOSSES=[],MAX_CHAR={id:'max',rank:99,name:'Макс',nick:'Механик',bio:''},
  STORY_ACTS=[],STORY_EPISODES=[],STORY_ENDINGS={},
  ORDER_POOL=[],PRESET_CLANS=[],CLAN_ACH=[],UP=[],RAR=[],CASES=[],EXT_OPTS=[],PLATE_STYLES=[],TOD_NAMES=[]
}=DATA;

function safeBossPortrait(b){
  try{
    if(window.NDBossArt){
      const src=window.NDBossArt.portraitDataUrl(b);
      if(src)return`<img src="${src}" style="width:100%;height:100%;object-fit:cover;image-rendering:pixelated">`;
    }
  }catch{}
  const col=b.outfit||'#9e2634',skin=b.skin||'#dfa886';
  return`<svg viewBox="0 0 40 40" width="100%" height="100%"><rect width="40" height="40" fill="#141824"/><path d="M6 40c2-10 7-13 14-13s12 3 14 13z" fill="${col}"/><circle cx="20" cy="17" r="7.5" fill="${skin}"/><rect x="13" y="8" width="14" height="5" fill="#232838"/></svg>`;
}
function safeBossFullBody(b){
  try{
    if(window.NDBossArt){
      const src=window.NDBossArt.fullBodyDataUrl(b);
      if(src)return`<img src="${src}" class="boss-sprite">`;
    }
  }catch{}
  const col=b.outfit||'#9e2634',skin=b.skin||'#dfa886';
  return`<svg viewBox="0 0 52 88" class="boss-sprite"><rect x="17" y="49" width="7" height="30" fill="#3b4457"/><rect x="28" y="49" width="7" height="30" fill="#3b4457"/><rect x="16" y="26" width="20" height="24" rx="3" fill="${col}"/><circle cx="26" cy="18" r="7" fill="${skin}"/><rect x="19" y="9" width="14" height="5" fill="#232838"/></svg>`;
}

const PART_SVG=[
  '<svg viewBox="0 0 24 24"><rect x="6" y="4" width="12" height="9" rx="2"/><path d="M9 13v4m6-4v4M8 20h8M12 13v7"/></svg>',
  '<svg viewBox="0 0 24 24"><circle cx="11" cy="13" r="6"/><circle cx="11" cy="13" r="2"/><path d="M11 7h8v4h-3"/></svg>',
  '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="3"/><path d="M12 4v5m0 6v5M4 12h5m6 0h5"/></svg>',
  '<svg viewBox="0 0 24 24"><path d="M4 16l4-8h8l4 8z"/><path d="M7 16v3m10-3v3M9 12h6"/></svg>',
  '<svg viewBox="0 0 24 24"><rect x="8" y="6" width="8" height="14" rx="3"/><path d="M10 6V3h4v3M12 10v6"/></svg>',
  '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="7"/><circle cx="12" cy="12" r="2.5"/><path d="M16 5a9 9 0 0 1 3 7" stroke-width="3"/></svg>',
  '<svg viewBox="0 0 24 24"><circle cx="12" cy="12" r="8"/><circle cx="12" cy="12" r="4"/><path d="M12 4v4m0 8v4M4 12h4m8 0h4"/></svg>',
  '<svg viewBox="0 0 24 24"><path d="M9 3h6M12 3v3m-4 2l8 2-8 2 8 2-8 2 8 2M12 18v3m-3 0h6"/></svg>'
];
const PLATE_LETS='АВЕКМНОРСТУХ';
const isVipPlate=t=>/^(777|001|007|666|888|999)$/.test(t.replace(/\D/g,''))||/(АМР|ВОР|ЕКХ|ООО|ХХХ|ААА|МММ|ККК)/.test(t);
function genPlate(seed){
  const L=n=>PLATE_LETS[Math.floor(hs(seed+n)*PLATE_LETS.length)];
  const num=String(100+Math.floor(hs(seed*3.7)*899));
  const reg=['77','99','777','97','50','78','23','16','66','95'][Math.floor(hs(seed*7.1)*10)];
  return{txt:L(1)+num+L(2)+L(3),reg,style:1,own:{0:1,1:1}};
}
function plateHtml(pl){
  if(!pl||!pl.style)return`<span class="badge">БЕЗ НОМЕРА</span>`;
  if(pl.style===5)return`<div class="plate st5"><div class="eu">EU</div><div class="pm">${pl.txt}</div><div class="pr">${pl.reg}</div></div>`;
  return`<div class="plate st${pl.style}"><div class="pm">${pl.txt}</div><div class="pr"><span>${pl.reg}</span>${pl.style===1?'<div class="flag-ru"></div>':''}</div></div>`;
}
const getSpeaker=rank=>rank===99?MAX_CHAR:(BOSSES.find(b=>b.rank===rank)||MAX_CHAR);
const COL_PRICE=800;
const RIM_PRICE=1600;
const reqLvl=c=>c.pr<=15000?1:Math.min(18,Math.max(1,Math.floor(Math.log10(c.pr/3200)*3.8)));
const LEAGUE=elo=>elo<1150?['БРОНЗА','#cd7f32']:elo<1350?['СЕРЕБРО','#cfd6e0']:elo<1600?['ЗОЛОТО','#e8ba4a']:elo<1900?['ПЛАТИНА','#5cb8ff']:elo<2250?['АЛМАЗ','#b08ef7']:['ЛЕГЕНДА','#e05252'];
const MIS=[['Выиграй 3 заезда','w',3,6500],['Победи 3 боссов','bw',3,18000],['Купи 2 машины','b',2,15000],['Сделай 10 улучшений','u',10,20000],['Выполни 5 заказов','jobs',5,14000],['Выиграй 3 онлайн-заезда','ow',3,28000]];

const KEY='night_drag_v4';let S;try{S=JSON.parse(localStorage.getItem(KEY))}catch{}
S=Object.assign({
  cash:0,tro:0,cur:27,boss:0,bossDef:{},storyEp:0,align:0,streak:0,o:{},st:{},w:0,r:0,b:0,u:0,bw:0,ow:0,qc:{},best:{},
  opt:{d:402,wet:0,tod:0,stake:1},day:'',lb:0,jobs:0,shine:0,
  xp:0,rep:0,elo:1000,rv:{},ta:{},taw:0,cityTod:0,cf:'ALL',inv:[],cases:[0,0,0,0,0],co:0,intro:0,adm:0,
  clan:null,clanAch:{},ownStickers:{},stickerPresets:[null,null,null],claimedGifts:{},giftLog:[],
  nick:(tg?.initDataUnsafe?.user?.username?'@'+tg.initDataUnsafe.user.username:(tg?.initDataUnsafe?.user?.first_name||'RACER')),
  set:{}
},S||{});
S.opt=Object.assign({d:402,wet:0,tod:0,stake:1},S.opt||{});
S.set=Object.assign({js:1,al:.84,flip:0,snd:1,vol:.65,vib:1,ctl:'btn',lowQ:0},S.set);
if(S.storyEp==null)S.storyEp=S.intro?1:0;
if(S.align==null)S.align=0;
if(S.streak==null)S.streak=0;
if(!S.bossDef)S.bossDef={};
if(!S.ownStickers)S.ownStickers={};
if(!Array.isArray(S.stickerPresets))S.stickerPresets=[null,null,null];
if(!S.clanAch)S.clanAch={};
if(!Array.isArray(S.inv))S.inv=[];
if(!Array.isArray(S.cases))S.cases=[0,0,0,0,0];while(S.cases.length<5)S.cases.push(0);
if(!S.claimedGifts)S.claimedGifts={};
if(!Array.isArray(S.giftLog))S.giftLog=[];
if(!CARS[S.cur])S.cur=0;
const save=()=>{
  try{localStorage.setItem(KEY,JSON.stringify(S))}catch{}
  window.NDOnline?.saveCloud(S);
};

const clanCashMult=()=>S.clan?1+(S.clan.lvl||1)*.05:1;
const clanTireSave=()=>S.clan?Math.max(.7,1-(S.clan.lvl||1)*.04):1;
const clanDriftMult=()=>S.clan?1+(S.clan.lvl||1)*.1:1;
const streakMult=()=>1+Math.min(10,S.streak||0)*.15;

const st=i=>{
  const c=CARS[i]||CARS[0],defGr=GEAR_SETS[c.g]||GEAR_SETS[5];
  const q=S.st[i]=S.st[i]||{c:i%COL.length,u:[0,0,0,0,0,0,0,0],fd:c.g<=4?4.1:(c.g>=7?3.45:3.85),gr:defGr.slice(1),tire:100,rideH:0,suspStiff:5,stickers:[]};
  if(!q.fd)q.fd=3.85;
  if(!Array.isArray(q.gr)||q.gr.length!==c.g)q.gr=defGr.slice(1);
  if(q.tire==null)q.tire=100;
  if(q.rideH==null)q.rideH=0;
  if(q.suspStiff==null)q.suspStiff=5;
  if(!Array.isArray(q.stickers))q.stickers=[];
  if(!Array.isArray(q.u))q.u=[0,0,0,0,0,0,0,0];while(q.u.length<8)q.u.push(0);
  q.ext=Object.assign({sp:0,tint:0,hl:0,kit:0,exh:0,hood:0,low:0,neo:0,rim:0},q.ext||{});
  if(!q.ownExt)q.ownExt={};
  if(!q.ownCol){q.ownCol={};q.ownCol[q.c]=1;q.ownCol[i%COL.length]=1}
  if(!q.plate)q.plate=genPlate(i*17+3);
  if(!q.plate.own)q.plate.own={0:1,1:1};
  if(!Array.isArray(q.presets))q.presets=[null,null,null];
  return q;
};
const carCostScale=i=>Math.max(1,Math.pow(Math.max(4000,(CARS[i]||CARS[0]).pr)/9000,.42));
const upCost=(ci,ui,lu)=>Math.round(UP[ui][1]*(lu+1)*1.35*carCostScale(ci));
const tireCost=i=>Math.round(140+(CARS[i]||CARS[0]).hp*1.2+st(i).u[2]*80);
function tireGripMult(t){return t>=60?1:(t>=30?.88+(t-30)/30*.12:.64+(t/30)*.24)}
function wearTires(i,amount){const q=st(i),f=Math.max(.5,1-q.u[2]*.08)*clanTireSave();q.tire=Math.max(0,+(q.tire-amount*f).toFixed(1))}
const stats=i=>{
  const c=CARS[i]||CARS[0],q=st(i),u=q.u,tm=tireGripMult(q.tire);
  const hp=Math.round(c.hp*(1+.08*u[0]+.1*u[1])),w=Math.max(680,c.w-40*u[3]);
  const grip=(1+.07*u[2]+.035*u[7])*tm;
  const pi=Math.round((hp/w)*1000*(.85+grip*.15));
  const spdBar=Math.min(100,Math.round((hp/w*160+(c.g-4)*7)/1.45));
  const accBar=Math.min(100,Math.round((hp/w*210+grip*14)/1.65));
  const hndBar=Math.min(100,Math.round(35+u[2]*6+u[7]*7+u[5]*4+q.suspStiff*1.5));
  return{hp,w,grip,pi,tire:q.tire,n2o:u[4],brk:1+.16*u[5],clt:u[6],sus:u[7],suspStiff:q.suspStiff,gears:c.g,drive:c.drive,spdBar,accBar,hndBar};
};
function streetBasePrize(dk){
  const curS=stats(S.cur);
  const bestDk=dk!=null?dk:DIST.reduce((acc,d,k)=>(S.rep>=d.rep?k:acc),0);
  const mul=DIST[bestDk]?.payMul||1;
  const base=(2400+curS.hp*16+Math.pow(curS.hp,1.45)*1.4+S.tro*14)*mul;
  return Math.round(base*clanCashMult()*streakMult());
}
const PR=v=>Math.round(v*(S.opt.d==804?1.45:1)*(S.opt.wet?1.35:1)*(S.opt.stake==2?2:1));
const lvl=()=>Math.floor(Math.sqrt(S.xp/65))+1,today=()=>new Date().toDateString();
function getTimeOfDay(dk,isCity=false){const p=isCity?S.cityTod:S.opt.tod;return p>0?p:(DIST[dk]?.tod||4)}
function pickFairCar(targetPi){
  const sorted=CARS.map((c,i)=>({i,diff:Math.abs((c.hp/c.w)*1000-targetPi)})).sort((a,b)=>a.diff-b.diff);
  const top=sorted.slice(0,Math.min(5,sorted.length));
  return top[Math.floor(Math.random()*top.length)].i;
}

const RT={
  mode:'map',sheet:'map',garOpen:false,garTab:0,tunSub:0,styleSub:0,shopSub:0,clanSub:0,
  bossTab:1,bossFilter:'all',stkCat:'logo',stkSel:-1,clanSearch:'',garYaw:0,
  R:null,T:0,res:null,toast:'',toastT:0,storyDlg:null,
  dy:{run:false,p:1,rpm:1100,spin:0,pitch:0,flame:0,boost:0},
  PARTS:[],MARKS:[],cityLoc:0,cityScene:'grid',C:null,J:null,N:[],COP:null,WS:null,nearSpot:null,
  cam:{x:0,y:0},zoom:.9,zb:.9,jy:{on:false,id:-1,x0:0,y0:0,x:0,y:0},K:{}
};
function addPart(x,y,vx,vy,life,col,sz,kind='dot',grow=0){
  if(RT.PARTS.length>165)RT.PARTS.shift();
  RT.PARTS.push({x,y,vx,vy,l:life,ml:life,col,sz,kind,grow,alpha:.85,laneY:0});
}
function stepParts(dt){
  for(let i=RT.PARTS.length-1;i>=0;i--){
    const p=RT.PARTS[i];p.l-=dt;
    if(p.g)p.vy+=p.g*dt;
    p.x+=p.vx*dt;p.y+=p.vy*dt;
    if(p.grow)p.sz+=p.grow*dt;
    if(p.l<=0)RT.PARTS.splice(i,1);
  }
}
function say(t,d){RT.toast=t;RT.toastT=d||1.1}
function buzz(t){if(!S.set.vib)return;try{tg?.HapticFeedback?.impactOccurred(t||'light')}catch{}}

function applyGraphicsMode(){
  const low=!!S.set.lowQ;
  window.NDMap?.setLowQuality(low);
  window.NDR?.setLowQuality(low);
  window.NDShaders?.setEnabled(!low,cv);
}

const mkO=(carIdx,hp,w,grip,n2o,max,gr,fd,brk=1,clt=0,sus=0,stiffSet=5)=>({
  carIdx,drive:CARS[carIdx]?.drive||'rwd',hp,w,grip,max,n2o,gr:[0,...gr],maxG:gr.length,fd,brk,clt,sus,stiffSet,
  nt0:n2o?1.2+.7*n2o:1,nt:n2o?1.2+.7*n2o:0,
  x:0,v:0,z:0,vz:0,rpm:1000,gear:1,lock:0,gas:false,brkOn:false,nit:false,
  slip:0,slipLevel:0,bog:0,bumpSlip:0,prevSlope:0,bumpCD:0,
  punctured:false,hitHaz:{},
  launch:0,spin:0,pitch:0,pv:0,squat:0,sv:0,bounce:0,bv:0,sf:0,infNit:false,chute:0,tx:0,tv:0
});

function phys(o,dt,dk,wind=0,isMe=false){
  o.sf=Math.max(0,(o.sf||0)-dt);o.lock=Math.max(0,o.lock-dt);
  o.slip=Math.max(0,o.slip-dt);o.bog=Math.max(0,o.bog-dt);
  o.bumpSlip=Math.max(0,o.bumpSlip-dt);o.bumpCD=Math.max(0,o.bumpCD-dt);

  const oldV=o.v,isRev=o.gear===-1,gRat=isRev?3.2:(o.gr[o.gear]||0);
  const airborne=o.z>0.03;
  const disengaged=o.gear===0||airborne;
  const er=Math.abs(o.v)/2*60*gRat*o.fd;

  let tr;
  if(disengaged)tr=o.gas?o.max:1050;
  else tr=o.gas?Math.max(er,Math.abs(o.v)<15?o.launch:0,2200):Math.max(er,1000);
  o.rpm+=(tr-o.rpm)*Math.min(1,dt*10);

  const damp=1+o.sus*.15+(o.stiffSet||5)*.05;
  if(o.z>0||o.vz>0){
    o.vz-=21.5*dt;o.z+=o.vz*dt;
    if(o.z<=0){
      const imp=Math.abs(o.vz);o.z=0;o.vz=0;
      o.bv-=Math.min(20,imp*2.5);o.pv+=Math.min(.32,imp*.035);
      o.squat=Math.min(5,o.squat+imp*.6);o.bumpSlip=Math.max(o.bumpSlip,Math.min(.42,imp*.045));
      if(imp>2.2){
        window.NDR?.spawnHazardSparks(o.x,isMe,isMe?18:8);
        if(isMe){
          window.NDAudio?.jumpLand(Math.min(1,imp/8.5));buzz('heavy');
          if(imp>6.8&&o.sus<2){o.v*=.94;say('ЖЁСТКАЯ ПОСАДКА!',1.0)}
        }
      }
    }
  }

  if(RT.R&&RT.R.ph==='go'&&window.NDR?.getTrackHazards){
    const hazards=window.NDR.getTrackHazards(dk,RT.R.D);
    for(const hz of hazards){
      const hid=hz.type+'_'+hz.x;
      if(o.hitHaz[hid])continue;
      if(Math.abs(o.x-hz.x)<hz.w*.45){
        o.hitHaz[hid]=1;
        if(hz.type==='ramp'){
          if(o.v>13&&o.z<=0.06){
            o.vz=Math.min(9.4,(o.v*0.145)*(hz.h||1));o.pv-=.55;
            if(isMe){say('ПОЛЁТ С ТРАМПЛИНА!',1.2);buzz('medium');window.NDAudio?.bumpThump(.7)}
          }
        }else if(hz.type==='spikes'&&o.z<0.28){
          if(isMe){
            if(!o.gas||o.brkOn||o.v<22){
              wearTires(S.cur,3.5);o.v*=.97;say('ШИПЫ ПРОЙДЕНЫ АККУРАТНО!',1.1);window.NDAudio?.bumpThump(.5);
            }else{
              o.punctured=true;o.v*=.86;o.pv+=.22;wearTires(S.cur,18);
              window.NDAudio?.blowout();window.NDR?.spawnHazardSparks(o.x,true,22);
              buzz('heavy');say('ПРОКОЛ КОЛЕСА!',1.9);
            }
          }else if(Math.random()<.16){o.v*=.91;window.NDR?.spawnHazardSparks(o.x,false,8)}
        }else if(hz.type==='pothole'&&o.z<0.22){
          o.bv-=16;o.pv+=.22;o.bumpSlip=.35;
          window.NDR?.spawnHazardSparks(o.x,isMe,10);
          if(isMe){
            window.NDAudio?.bumpThump(1.0);buzz('medium');
            if(o.gas&&o.v>46&&o.sus<2&&st(S.cur).tire<42&&!o.punctured){
              o.punctured=true;o.v*=.88;window.NDAudio?.blowout();say('ПРОБИЛ КОЛЕСО В ЯМЕ!',1.8);
            }else{o.v*=.95;say('УДАР В ЯМУ!',.9)}
          }
        }
      }
    }
  }

  const elev=trackElevation(dk,o.x),zone=trackGripAt(dk,o.x);
  const dSlope=Math.abs(elev.slope-(o.prevSlope||0));o.prevSlope=elev.slope;
  if(!airborne&&o.v>18&&dSlope>.18&&o.bumpCD<=0){
    const shock=Math.min(1.6,dSlope*o.v*.045/damp);
    o.bv-=shock*16;o.pv+=(Math.random()-.5)*shock*.12;
    o.bumpSlip=Math.max(o.bumpSlip,Math.min(.35,shock*.26));o.bumpCD=.26;
    if(isMe){window.NDAudio?.bumpThump(shock*.7);if(shock>.5)buzz('light')}
  }

  const vAir=Math.max(0,o.v-wind);
  let a=-.39*vAir*Math.abs(vAir)/o.w-(airborne?0:(o.v?Math.sign(o.v)*(o.punctured?.95:.18):0))-(airborne?0:elev.slope*.45);
  if(o.brkOn&&!airborne){const bf=(14.5+(o.chute?9:0))*o.brk*(o.punctured?.75:1);if(Math.abs(o.v)<bf*dt)o.v=0;else a-=Math.sign(o.v)*bf}
  if(o.nit&&(o.nt>0||o.infNit)){if(!o.infNit)o.nt-=dt;if(o.nt<=0&&!o.infNit)o.nit=false}

  let curSlip=0;
  if(o.gas&&!o.lock&&!disengaged){
    if(o.rpm>=o.max)o.rpm=o.max-Math.random()*180;
    const r=o.rpm/o.max;let pc=Math.min(1,.42+r*.86);if(r>.93)pc*=.9;if(er>o.max)pc=.12;if(o.bog>0)pc*=.72;
    const driveGrip=o.drive==='awd'?1.18:(o.drive==='fwd'?.93:1.0);
    const flatMult=o.punctured?.68:1.0;
    const P=o.hp*745.7*.84*pc*(o.nit?1.38:1);
    const F_drive=P/Math.max(Math.abs(o.v),2.2);
    const F_maxGrip=o.w*7.8*o.grip*zone.grip*driveGrip*flatMult*(o.bumpSlip>0?.82:1);
    if(!isRev&&(F_drive>F_maxGrip*.95||o.slip>0)){
      const excess=Math.max(0,(F_drive-F_maxGrip*.9)/Math.max(1,F_maxGrip));
      curSlip=Math.min(1,Math.max(o.slip>0?.82:0,excess*.85));
      if(o.v>34)curSlip*=Math.max(0,1-(o.v-34)/26);
    }
    const F_eff=Math.min(F_drive,F_maxGrip*(1-curSlip*.24)),fAcc=F_eff/o.w;
    if(isRev){if(o.v>-16)a-=fAcc*.55}else a+=fAcc;
  }

  o.slipLevel+=(curSlip-o.slipLevel)*Math.min(1,dt*10);
  if(!airborne&&o.slipLevel>.12&&!isRev){
    window.NDR?.spawnLaunchSmoke(o.carIdx,o.x,o.v,o.slipLevel,zone.type,isMe);
    if(isMe&&RT.R)RT.R.wear+=dt*o.slipLevel*1.2;
  }
  if(!airborne&&o.punctured&&o.v>10&&Math.random()<.28)window.NDR?.spawnHazardSparks(o.x,isMe,2);

  o.v+=a*dt;if(!isRev&&o.v<0&&!o.gas)o.v=0;if(isRev&&o.v<-16)o.v=-16;
  o.x=Math.max(-18,o.x+o.v*dt);
  const wSpd=(o.slipLevel>.18&&o.gas&&!disengaged)?Math.max(o.v,26+o.slipLevel*24):o.v;
  o.spin+=wSpd*dt*1.9;

  const acc=(o.v-oldV)/Math.max(dt,.007);
  const driveLift=o.drive==='rwd'?1.48:(o.drive==='awd'?.96:.52);
  const stiffFactor=.72+(o.stiffSet||5)*.055+o.sus*.055;
  const launchBoost=(o.v<25&&o.gas&&o.gear===1)?(1.48-o.v/34):1.0;

  const tgtPitch=airborne
    ?Math.max(-.15,Math.min(.11,-o.vz*.018))
    :Math.max(-.088,Math.min(.046,-acc*.0041*driveLift*launchBoost/stiffFactor));
  o.pv+=(tgtPitch-o.pitch)*(airborne?12:32)*damp*dt;o.pv*=Math.exp(-(airborne?3.5:6.2)*damp*dt);o.pitch+=o.pv*dt;

  const tgtSquat=airborne?0:Math.max(-.8,Math.min(5.0,acc*.24*driveLift*launchBoost/stiffFactor));
  o.sv+=(tgtSquat-o.squat)*30*damp*dt;o.sv*=Math.exp(-6.6*damp*dt);o.squat+=o.sv*dt;

  const tgtB=airborne?0:Math.max(-2.2,Math.min(2.4,acc*.028/damp));
  o.bv+=(tgtB-o.bounce)*36*dt;o.bv*=Math.exp(-7.6*dt);o.bounce+=o.bv*dt;
}

function shiftUp(o,me){
  if(o.gear>=o.maxG)return;
  if(o.gear<1){o.gear++;o.sf=.15;if(me){window.NDAudio?.beep(540,.05);buzz();say(o.gear===0?'НЕЙТРАЛЬ N':'1-Я ПЕРЕДАЧА',.5)}return}
  const r=o.rpm/o.max,gz=.86-.012*o.clt,perf=r>gz&&r<.985;
  o.gear++;o.sf=.28;o.pv-=.34;o.sv+=2.4;
  if(me){
    window.NDAudio?.shift(perf,CARS[S.cur].tb||st(S.cur).u[1]>0);buzz();
    if(perf){o.lock=Math.max(.02,.06-.008*o.clt);o.v+=1.2+.25*o.clt;RT.R.perf++;say('ИДЕАЛЬНО!')}
    else{o.lock=Math.max(.07,.16-.015*o.clt);say(r<=gz?'РАНО':'ПОЗДНО')}
  }else{o.lock=perf?.05:.12;if(perf)o.v+=1.0}
}
function shiftDown(o,me){
  if(o.gear<=-1)return;
  o.gear--;o.lock=.08;o.sf=.2;o.pv+=.15;
  if(me){window.NDAudio?.beep(260,.05);window.NDAudio?.backfire(false);buzz();if(o.gear===0)say('НЕЙТРАЛЬ N',.6);if(o.gear===-1)say('ЗАДНЯЯ R',.7)}
}

const SHEET_TITLES={
  bosses:'ЧЁРНЫЙ СПИСОК И СЮЖЕТ',garage:'ГАРАЖ И ТЮНИНГ',orders:'ЗАКАЗЫ И КОНТРАКТЫ',
  shop:'АВТОСАЛОН И КЕЙСЫ',clan:'СИСТЕМА КЛАНОВ',online:'ОНЛАЙН-ЛИГА',
  profile:'ПРОФИЛЬ ПИЛОТА',settings:'НАСТРОЙКИ И ГРАФИКА'
};
function openSheet(name){
  if(RT.mode==='city')window.NDR?.exitCity();
  RT.mode='map';RT.sheet=name||'map';RT.garOpen=(RT.sheet==='garage');
  document.body.classList.add('mapmode');document.body.classList.remove('inrace','city','poi-open');
  document.body.classList.toggle('sheet-open',RT.sheet!=='map');
  document.body.classList.toggle('gar-open',RT.garOpen);
  if(RT.sheet!=='map'){$('#poiCard').classList.add('hidden');window.NDMap?.clearSelection()}
  if(!RT.garOpen)window.NDShaders?.hide(cv);
  window.NDMap?.setActive(RT.sheet==='map');
  if(RT.sheet==='map')window.NDMap?.refreshPOIs();
  ui();
}
function enterGarage(){openSheet('garage')}

function rpgDialogHTML(charObj,titleTag,quote,subText,hasNextTri){
  return`<div class="rpg-stage">
    <div class="rpg-char">${safeBossFullBody(charObj)}</div>
    <div class="rpg-bubble-wrap">
      <div class="rpg-tail"></div>
      <div class="rpg-bubble">
        <div class="rpg-bhead"><span>${charObj.name} «${charObj.nick}»</span>${titleTag?`<span class="badge" style="font-size:8px;padding:1px 4px">${titleTag}</span>`:''}</div>
        <div class="rpg-bbody">«${quote}»${subText?`<div class="sub">${subText}</div>`:''}${hasNextTri?'<div class="rpg-next-tri"></div>':''}</div>
      </div>
    </div>
  </div>`;
}

function openBossModal(bossId){
  const b=BOSSES.find(x=>x.id===bossId);if(!b)return;
  const done=!!S.bossDef[b.id],locked=S.rep<b.repReq,d=DIST[b.distIdx]||DIST[0];
  const el=$('#dlg');el.classList.remove('hidden');
  el.innerHTML=`<div class="card" style="border-color:${d.col}">
    ${rpgDialogHTML(b,'#'+b.rank,b.lines[1],b.bio,false)}
    <div class="stat-grid">
      <div class="stat-box"><span class="m">АВТО</span><b>${(CARS[b.car]||CARS[0]).n.slice(0,15)}</b></div>
      <div class="stat-box"><span class="m">МОЩНОСТЬ</span><b>${b.hp} л.с.</b></div>
      <div class="stat-box"><span class="m">РАЙОН</span><b>${d.n}</b></div>
      <div class="stat-box"><span class="m">НАГРАДА</span><b style="color:#6ee0a0">${fmt$(b.prize)}</b></div>
    </div>
    <div class="grid2">
      <button class="b" data-bdlg="loc" data-dk="${b.distIdx}">НА КАРТЕ</button>
      <button class="b crim" data-bdlg="fight" data-bid="${b.id}" ${locked||!S.o[S.cur]?'disabled':''}>${locked?'НУЖНО ★'+b.repReq:(done?'РЕВАНШ':'ВЫЗОВ НА ДУЭЛЬ ▸')}</button>
    </div>
    <button class="b" data-dl="close">ЗАКРЫТЬ</button>
  </div>`;
}

function openStoryEpisode(epIdx){
  const ep=STORY_EPISODES[epIdx];if(!ep)return;
  RT.storyDlg={epIdx,phase:'scene',si:0,won:false,choice:null};
  renderStoryDialog();
}
function renderStoryDialog(){
  const stg=RT.storyDlg;if(!stg)return;
  const ep=STORY_EPISODES[stg.epIdx],el=$('#dlg');el.classList.remove('hidden');
  const actObj=STORY_ACTS.find(a=>a.id===ep.act);
  if(stg.phase==='scene'){
    const [spRank,quote]=ep.scenes[stg.si];
    const sp=getSpeaker(spRank),isLast=stg.si>=ep.scenes.length-1;
    const sub=`${actObj?.title||''} · ${ep.title} (${stg.si+1}/${ep.scenes.length})`;
    el.innerHTML=`<div class="card" style="border-color:var(--acc)">
      ${rpgDialogHTML(sp,'ЭП. '+(ep.id+1)+'/'+STORY_EPISODES.length,quote,sub,!isLast)}
      <div class="stat-grid">
        <div class="stat-box"><span class="m">ЛОКАЦИЯ</span><b>${DIST[ep.race.dk].n}</b></div>
        <div class="stat-box"><span class="m">НАГРАДА</span><b style="color:#6ee0a0">${fmt$(ep.pay)}</b></div>
      </div>
      ${isLast
        ?`${ep.choices.map((ch,k)=>`<button class="b ${k?'on':'crim'}" data-sdlg="pick" data-v="${k}">${ch.label}</button>`).join('')}
          ${ep.id>0||S.intro?`<button class="b" data-sdlg="close">ПОЗЖЕ</button>`:''}`
        :`<div class="row">${ep.id>0||S.intro?`<button class="b" data-sdlg="close">ОТМЕНА</button>`:''}<button class="b on" style="flex:1" data-sdlg="next">ДАЛЬШЕ ▸</button></div>`}
    </div>`;
  }else{
    const win=stg.won,isFinale=win&&ep.id===STORY_EPISODES.length-1;
    const endObj=isFinale?(S.align>=0?STORY_ENDINGS.honor:STORY_ENDINGS.syndicate):null;
    const sp=getSpeaker(endObj?endObj.speaker:(win?ep.speaker:99));
    const tag=endObj?(S.align>=0?'ЧЕСТЬ':'СИНДИКАТ'):(win?'ПРОЙДЕНО':'РЕВАНШ');
    const txt=endObj?endObj.text:(win?ep.winMsg:(ep.id===0?'Не страшно для первого раза! Ключи от Нивы и стартовые $5,500 всё равно твои — прокачайся в Гараже и верни гараж!':'Соперник вырвал финиш! Прокачай мотор, смени резину или настрой КПП и вернись за реваншем.'));
    el.innerHTML=`<div class="card" style="border-color:${win?'#3fb977':'#c94552'}">
      ${endObj?`<h2 style="text-align:center;color:var(--acc)">${endObj.title}</h2>`:''}
      ${rpgDialogHTML(sp,tag,txt,win?`+${fmt$(stg.paid||ep.pay)} · +★${ep.rep} реп`:'Гараж открыт для настройки',false)}
      <button class="b ${win?'go':'on'}" data-sdlg="done">${ep.id===0?'ОТКРЫТЬ 2.5D КАРТУ':'ПРОДОЛЖИТЬ ▸'}</button>
    </div>`;
  }
}

function showPOICard(p){
  const el=$('#poiCard');
  if(!p){el.classList.add('hidden');document.body.classList.remove('poi-open');return}
  document.body.classList.add('poi-open');el.classList.remove('hidden');
  let btnHtml='';
  if(p.kind==='garage')btnHtml=`<button class="b on" data-poi="garage">ВОЙТИ В ГАРАЖ</button>`;
  else if(p.kind==='shop')btnHtml=`<button class="b blu" data-poi="shop">ОТКРЫТЬ САЛОН</button>`;
  else if(p.kind==='online')btnHtml=`<button class="b go" data-poi="online">ОНЛАЙН-ЛИГА</button>`;
  else if(p.kind==='drift')btnHtml=`<button class="b crim" data-poi="city" data-dk="1" ${p.locked||!S.o[S.cur]?'disabled':''}>${p.locked?'НУЖНО ★'+DIST[1].rep:'НА ДРИФТ-АРЕНУ ▸'}</button>`;
  else if(p.kind==='story'&&p.storyEp)btnHtml=`<button class="b on" data-poi="story" data-ep="${p.storyEp.id}" ${p.locked?'disabled':''}>${p.locked?'НУЖНО ★'+p.reqRep:'НАЧАТЬ СЮЖЕТ ▸'}</button>`;
  else if(p.kind==='boss'&&p.boss)btnHtml=`<button class="b crim" data-poi="boss" data-bid="${p.boss.id}">ПОГОВОРИТЬ И ВЫЗВАТЬ ▸</button>`;
  else if(p.kind==='order'&&p.order)btnHtml=`<button class="b go" data-poi="order" data-oid="${p.order.id}" ${p.locked||!S.o[S.cur]?'disabled':''}>ПРИНЯТЬ ЗАКАЗ</button>`;
  else btnHtml=`<div class="grid2"><button class="b crim" data-poi="race" data-dk="${p.dk}" ${p.locked||!S.o[S.cur]?'disabled':''}>ДРАГ (${fmt$(streetBasePrize(p.dk),true)})</button><button class="b on" data-poi="city" data-dk="${p.dk}" ${p.locked||!S.o[S.cur]?'disabled':''}>В 2.5D ГОРОД</button></div>`;

  el.innerHTML=`<div class="card" style="border-color:${p.col};background:#121622">
    <div class="row"><div><h2>${p.title}</h2><div class="m">${p.sub}</div></div><button class="b" style="padding:4px 8px" data-poi="close">✕</button></div>
    ${p.locked?`<div class="m mono" style="color:var(--acc)">Требуется репутация: ★${p.reqRep} (у тебя ★${S.rep})</div>`:''}
    ${btnHtml}
  </div>`;
}

function showDistrictCard(dk,d){
  const el=$('#poiCard');document.body.classList.add('poi-open');el.classList.remove('hidden');
  const open=S.rep>=d.rep,inLoc=window.NDOnline?.state?.byLoc?.[dk]||0;
  const hzCnt=(window.NDR?.getTrackHazards?.(dk,d.dist)||[]).length;
  el.innerHTML=`<div class="card" style="border-color:${d.col};background:#121622">
    <div class="row"><div><h2>${d.full}</h2><div class="m">×${d.payMul} доход · ${d.surface}${hzCnt?` · ! ${hzCnt} опасн.`:''} · ● ${inLoc}</div></div><button class="b" style="padding:4px 8px" data-poi="close">✕</button></div>
    <div class="m">${d.d}</div>
    <div class="grid2">
      <button class="b crim" data-poi="race" data-dk="${dk}" ${open&&S.o[S.cur]?'':'disabled'}>${open?'ДРАГ · '+fmt$(streetBasePrize(dk),true):'РЕП ★'+d.rep}</button>
      <button class="b on" data-poi="city" data-dk="${dk}" ${open&&S.o[S.cur]?'':'disabled'}>ЕЗДА ПО РАЙОНУ</button>
    </div>
  </div>`;
}

function showPlayerCard(pl){
  const el=$('#poiCard');document.body.classList.add('poi-open');el.classList.remove('hidden');
  const carN=(CARS[pl.car]||CARS[0]).n,locN=(DIST[pl.loc||0]||DIST[0]).n;
  el.innerHTML=`<div class="card" style="border-color:var(--blu);background:#121622">
    <div class="row"><div><h2>${pl.clan?`<span class="ctag" style="background:${pl.clanCol||'#2d6ea3'}">[${pl.clan}]</span> `:''}${pl.nick}</h2><div class="m mono">LV${pl.lvl||1} · ELO ${pl.elo||1000} · ${locN}</div></div><button class="b" style="padding:4px 8px" data-poi="close">✕</button></div>
    <div class="m mono">Авто: <b style="color:#fff">${carN}</b> (${pl.hp||100} л.с.)</div>
    <button class="b crim" data-poi="chal" data-pid="${pl.id}" data-dk="${pl.loc||0}" ${S.o[S.cur]?'':'disabled'}>ВЫЗВАТЬ НА ОНЛАЙН-ДУЭЛЬ ▸</button>
  </div>`;
}

const ADMIN_CODE='ADMIN777';
let admTab=0,lastGiftCode='';
function openAdminPanel(){
  const ost=window.NDOnline.state,el=$('#dlg');el.classList.remove('hidden');
  el.innerHTML=`<div class="card" style="border-color:var(--acc)">
    <div class="row"><h2>АДМИН-ПАНЕЛЬ v3</h2><span class="badge r3">ROOT</span></div>
    <div class="pills"><button class="b ${admTab===0?'on':''}" data-adm="t0">СЕБЕ</button><button class="b ${admTab===1?'on':''}" data-adm="t1">ВЫДАТЬ ИГРОКУ</button></div>
    ${admTab===0
      ?`<div class="m mono">Баланс: <b style="color:#6ee0a0">${fmt$(S.cash)}</b> · LV${lvl()} · ★${S.rep}</div>
        <div class="row"><input class="text-input" id="adm-val" type="number" value="1000000"><button class="b go" data-adm="addc">+ ВЫДАТЬ $</button></div>
        <div class="grid2">
          <button class="b on" data-adm="c100k">+$100K</button><button class="b on" data-adm="c1m">+$1M</button>
          <button class="b on" data-adm="c10m">+$10M</button><button class="b on" data-adm="c100m">+$100M</button>
          <button class="b blu" data-adm="xp">+2000 XP</button><button class="b blu" data-adm="rep">+200 РЕП/ELO</button>
          <button class="b" data-adm="cases">+3 ВСЕХ КЕЙСА</button><button class="b go" data-adm="maxcar">МАКС ТЮНИНГ</button>
          <button class="b" data-adm="allcars">ОТКРЫТЬ ВСЕ (${CARS.length})</button><button class="b" data-adm="vippl">VIP НОМЕР 777</button>
        </div>`
      :`<div class="m">Отправь подарок по сети (${ost.connected?'Сервер Online':'Локально'}) или создай код GFT-...</div>
        <input class="text-input" id="gf-to" placeholder="Ник игрока (@name) или пусто">
        <select class="text-input" id="gf-type">
          <option value="cash">Деньги ($)</option><option value="car">Машина (1–${CARS.length})</option>
          <option value="case">Кейс (0-Ул, 1-Турбо, 2-Лег, 3-Авто, 4-Гипер)</option>
          <option value="xp">Опыт XP и Репутация</option><option value="vip">VIP-номер А777АА 777</option>
        </select>
        <input class="text-input" id="gf-val" type="number" value="50000">
        <div class="grid2"><button class="b go" data-adm="mkcode">СОЗДАТЬ КОД</button><button class="b blu" data-adm="sendlive">ВЫДАТЬ В СЕТЬ</button></div>
        ${lastGiftCode?`<div class="story-box mono" style="font-size:9px;word-break:break-all;user-select:text;-webkit-user-select:text">${lastGiftCode}</div><button class="b on" data-adm="copyg">СКОПИРОВАТЬ КОД</button>`:''}`}
    <button class="b crim" data-adm="close">ЗАКРЫТЬ</button>
  </div>`;
}
function applyGiftPayload(g,fromNet=false){
  if(!g||!g.id)return false;
  if(S.claimedGifts[g.id]){say('ПОДАРОК УЖЕ ПОЛУЧЕН',1.3);return false}
  if(g.to&&g.to.toLowerCase()!==S.nick.toLowerCase()&&g.to.toLowerCase()!==S.nick.replace(/^@/,'').toLowerCase()){say('ПОДАРОК ДЛЯ '+g.to,1.6);return false}
  S.claimedGifts[g.id]=1;let desc='';
  if(g.t==='cash'){S.cash+=g.v;desc=fmt$(g.v)}
  else if(g.t==='car'){const ci=Math.max(0,Math.min(CARS.length-1,g.v));S.o[ci]=1;S.cur=ci;S.b++;desc=CARS[ci].n}
  else if(g.t==='case'){const cid=Math.max(0,Math.min(4,g.v));S.cases[cid]=(S.cases[cid]||0)+1;desc=CASES[cid].n}
  else if(g.t==='xp'){S.xp+=g.v;S.rep+=Math.round(g.v/5);desc=`+${g.v} XP`}
  else if(g.t==='vip'){const pl=st(S.cur).plate;pl.txt='А777АА';pl.reg='777';pl.style=3;pl.own={0:1,1:1,2:1,3:1,4:1,5:1};desc='VIP-номер 777'}
  save();window.NDAudio?.beep(920,.18,'triangle',.08);buzz('heavy');
  say((fromNet?'ПОДАРОК ОТ АДМИНА: ':'ПОЛУЧЕНО: ')+desc,2.5);ui();return true;
}

function rollPart(tier){const u=Math.floor(Math.random()*UP.length);return{kind:'part',id:Date.now()+Math.random(),u,tier,name:UP[u][3][tier],sell:RAR[tier][3]}}
function rollCarByTier(tier,hyper){
  const ranges=hyper?[[0,350000],[350001,6000000],[6000001,35000000],[35000001,200000000]]:[[0,60000],[60001,350000],[350001,5000000],[5000001,200000000]];
  const [loP,hiP]=ranges[tier];
  let pool=CARS.map((c,i)=>i).filter(i=>CARS[i].pr>0&&CARS[i].pr>=loP&&CARS[i].pr<=hiP);
  if(!pool.length)pool=CARS.map((c,i)=>i).filter(i=>CARS[i].pr>0);
  const ci=pool[Math.floor(Math.random()*pool.length)];
  return{kind:'car',ci,tier,name:CARS[ci].n,pr:CARS[ci].pr};
}
function rollCaseItem(cid){
  const cs=CASES[cid],w=cs.w;let r=Math.random()*100,tier=0;
  for(let k=0;k<4;k++){r-=w[k];if(r<=0){tier=k;break}}
  return cs.type==='car'?rollCarByTier(tier,cid===4):rollPart(tier);
}
let openingCase=false;
function openCase(cid,free){
  if(openingCase)return;const cs=CASES[cid];
  if(free){if((S.cases[cid]||0)<=0)return;S.cases[cid]--}
  else{if(S.cash<cs.pr)return;S.cash-=cs.pr}
  S.co=(S.co||0)+1;
  const winIdx=30,winItem=rollCaseItem(cid);let dupPay=0,isNewCar=false;
  if(winItem.kind==='car'){if(S.o[winItem.ci]){dupPay=Math.round(winItem.pr*.55);S.cash+=dupPay;S.rep+=25}else{S.o[winItem.ci]=1;S.b++;isNewCar=true}}
  else S.inv.push(winItem);
  save();openingCase=true;window.NDAudio?.init();

  const items=[];for(let k=0;k<38;k++)items.push(k===winIdx?winItem:rollCaseItem(cid));
  const el=$('#dlg');el.classList.remove('hidden');
  el.innerHTML=`<div class="card"><div class="row"><h2>${cs.n}</h2><span class="badge">${cs.type==='car'?'МАШИНЫ':'ДЕТАЛИ'}</span></div><div class="rl-wrap"><div class="rl-ptr"></div><div class="rl-track" id="rlt">${items.map((it,k)=>{const col=RAR[it.tier][1],ico=it.kind==='car'?`<img src="cars/car_${String(it.ci+1).padStart(2,'0')}.webp">`:PART_SVG[it.u];return`<div class="rl-item" id="rli-${k}" style="color:${col}"><div class="rl-rar">${RAR[it.tier][0]}</div><div class="rl-icon">${ico}</div><div class="rl-name">${it.name}</div></div>`}).join('')}</div></div><div id="rl-res" class="m" style="text-align:center">Прокрутка кейса...</div><div class="grid2 hidden" id="rl-btns"></div></div>`;
  const tr=$('#rlt'),stepW=114,wrapW=tr.parentElement.clientWidth||340;
  const targetX=8+winIdx*stepW+53-wrapW/2+(Math.random()-.5)*46,t0=performance.now();let lastTk=-1;
  const anim=now=>{
    const p=Math.min(1,(now-t0)/3400),ease=1-Math.pow(1-p,4.1),cx=targetX*ease;
    tr.style.transform=`translateX(${-cx}px)`;
    const tk=Math.floor((cx+wrapW/2)/stepW);
    if(tk>lastTk){lastTk=tk;window.NDAudio?.beep(460+Math.min(35,tk)*10,.025,'triangle',.035);buzz()}
    if(p<1)requestAnimationFrame(anim);
    else{
      openingCase=false;window.NDAudio?.beep(880,.2,'triangle',.08);buzz('heavy');
      $('#rli-'+winIdx)?.classList.add('win');const col=RAR[winItem.tier][1];
      if(winItem.kind==='car'){
        $('#rl-res').innerHTML=isNewCar?`НОВАЯ МАШИНА: <b style="color:${col}">${winItem.name}</b>`:`ДУБЛИКАТ: <b style="color:${col}">${winItem.name}</b> (+${fmt$(dupPay)})`;
        $('#rl-btns').innerHTML=isNewCar?`<button class="b" id="rl-ok">ЗАКРЫТЬ</button><button class="b go" id="rl-equip">В ГАРАЖ</button>`:`<button class="b go" style="grid-column:span 2" id="rl-ok">ЗАБРАТЬ</button>`;
      }else{
        $('#rl-res').innerHTML=`ДЕТАЛЬ: <b style="color:${col}">${winItem.name}</b> (${UP[winItem.u][0]})`;
        $('#rl-btns').innerHTML=`<button class="b" id="rl-sell">ПРОДАТЬ ${fmt$(winItem.sell)}</button><button class="b go" id="rl-ok">НА СКЛАД</button>`;
      }
      $('#rl-btns').classList.remove('hidden');
      $('#rl-ok')?.addEventListener('click',()=>{el.classList.add('hidden');ui()});
      $('#rl-equip')?.addEventListener('click',()=>{S.cur=winItem.ci;save();el.classList.add('hidden');openSheet('garage')});
      $('#rl-sell')?.addEventListener('click',()=>{const ix=S.inv.findIndex(x=>x.id===winItem.id);if(ix>=0){S.cash+=S.inv[ix].sell;S.inv.splice(ix,1);save()}el.classList.add('hidden');ui()});
    }
  };
  requestAnimationFrame(anim);
}

function startRace(bossObj,rv){
  if(!S.o[S.cur]&&!(rv&&rv.intro))return;
  const s=stats(S.cur),q=st(S.cur),mx=CARS[S.cur].rpmMax||7800;
  let dk=rv?.dk??DIST.reduce((acc,d,k)=>(S.rep>=d.rep?k:acc),0);
  let ci=0,oh=100,ow=1200,pr=streetBasePrize(dk),nm='Уличный гонщик',oppCol=null,dist=rv?.dist??S.opt.d,wetR=rv?.wet??S.opt.wet;
  if(bossObj){
    ci=bossObj.car;oh=bossObj.hp;ow=CARS[ci].w;pr=S.bossDef[bossObj.id]?Math.round(bossObj.prize*.5):bossObj.prize;
    nm=`#${bossObj.rank} ${bossObj.name} «${bossObj.nick}»`;oppCol=bossObj.col;dk=bossObj.distIdx;dist=bossObj.dist;wetR=bossObj.wet;
  }else if(rv){
    ci=rv.car;oh=rv.hp;ow=CARS[ci].w;pr=rv.prize||pr;nm=rv.name;oppCol=rv.oppCol;
  }else{
    const f=.88+Math.random()*.13;ci=pickFairCar(s.pi*f);ow=CARS[ci].w;oh=Math.max(66,Math.round((s.pi*f*ow)/1000));
  }
  const aiGears=(GEAR_SETS[CARS[ci].g]||GEAR_SETS[5]).slice(1);
  const me=mkO(S.cur,s.hp,s.w,s.grip,s.n2o,mx,q.gr,q.fd,s.brk,s.clt,s.sus,q.suspStiff);
  const ai=mkO(ci,oh,ow,bossObj?1.04:(.98+Math.min(.1,s.hp/2000)),0,CARS[ci].rpmMax||7800,aiGears,CARS[ci].g>=7?3.45:3.85,1,1,1,5);
  if(wetR){me.grip*=.82;ai.grip*=.82}

  RT.R={
    me,ai,ci,boss:bossObj||null,rv:rv||null,dk,tod:getTimeOfDay(dk,false),wind:Math.round((Math.random()-.5)*6),
    nm,pr,D:dist,wet:wetR,ph:'stage',t:0,clock:0,aiReact:bossObj?(.14+bossObj.rank*.003):(.19+Math.random()*.14),
    ta:!!(rv&&rv.ta),pb:rv&&rv.ta?(S.ta[dk]?.t||0):0,online:!!(rv&&rv.online),live:!!(rv&&rv.live),
    oppCol,oppExt:rv?.oppExt,oppPlate:rv?.oppPlate,oppElo:rv?.elo,oppClan:rv?.clan||'',oppClanCol:rv?.clanCol||'#465066',
    myNick:S.nick,myClan:S.clan?.tag||'',myClanCol:S.clan?.col||'#465066',myPlate:q.plate,
    myT:0,aiT:0,t100:0,trap:0,perf:0,startTxt:'—',zoom:1,pf:false,finT:0,wear:0
  };
  RT.PARTS.length=0;RT.MARKS.length=0;RT.garOpen=false;RT.mode='race';RT.res=null;
  document.body.classList.remove('mapmode','sheet-open','gar-open','city','poi-open');
  document.body.classList.add('inrace');
  $('#poiCard').classList.add('hidden');$('#dlg').classList.add('hidden');
  window.NDMap?.setActive(false);
  window.NDAudio?.init();window.NDAudio?.setEngineType(CARS[S.cur].eng);
  window.NDOnline?.pushPresence(dk,'race');
  ui();
}

function startQuickOnline(opts){
  if(!S.o[S.cur])return;
  const el=$('#dlg');el.classList.remove('hidden');
  el.innerHTML=`<div class="card" style="border-color:var(--blu)"><div class="row"><h2>ПОДБОР СОПЕРНИКА</h2><span class="dot-on"></span></div><div class="m mono">Подбор по LV${lvl()} · PI ${stats(S.cur).pi} · ELO ${S.elo}...</div><div class="tbar"><div id="ms-bar" style="width:18%;background:var(--acc)"></div></div><button class="b" id="ms-cancel">ОТМЕНА</button></div>`;
  let cancelled=false;$('#ms-cancel').onclick=()=>{cancelled=true;el.classList.add('hidden')};
  setTimeout(()=>{const b=$('#ms-bar');if(b)b.style.width='74%'},320);
  setTimeout(()=>{const b=$('#ms-bar');if(b)b.style.width='100%'},760);
  setTimeout(()=>{
    if(cancelled)return;el.classList.add('hidden');
    const s=stats(S.cur),f=.91+Math.random()*.12,ci=pickFairCar(s.pi*f);
    const pool=PRESET_CLANS.flatMap(cl=>cl.members.map(mb=>({nick:mb.n,clan:cl.tag,cc:cl.col,elo:mb.elo})));
    const bot=pool[Math.floor(Math.random()*pool.length)];
    const oppPl=genPlate(Math.random()*999);oppPl.style=[1,1,2,3,4,5][Math.floor(Math.random()*6)];
    const dk=DIST.reduce((acc,d,k)=>(S.rep>=d.rep?k:acc),0);
    startRace(null,{
      online:1,name:bot.nick,clan:bot.clan,clanCol:bot.cc,elo:bot.elo,car:ci,
      hp:Math.max(68,Math.round((s.pi*f*CARS[ci].w)/1000)),
      oppCol:Math.floor(Math.random()*COL.length),oppPlate:oppPl,
      prize:Math.round(streetBasePrize(dk)*1.65),dist:opts?.dist||S.opt.d,wet:DIST[dk].wet,dk
    });
  },960);
}

function resolveFinish(){
  const R=RT.R,me=R.me,ai=R.ai;
  const my=R.myT||R.clock,op=R.ta?0:(R.aiT||(R.clock+(R.D-ai.x)/Math.max(ai.v,20)));
  let win=R.ta?true:(my<=op),pr=0,medal='',dropTxt='',eloDelta=0,bossQuote='';
  if(!(R.rv&&R.rv.intro))wearTires(S.cur,(R.D===804?9:5.5)+R.wear);
  S.r++;

  if(R.live)window.NDOnline?.submitRaceFinish({time:my});

  if(R.rv&&R.rv.storyEp!=null){
    const ep=STORY_EPISODES[R.rv.storyEp];
    if(win){
      S.w++;S.streak=(S.streak||0)+1;
      pr=Math.round(R.pr*(S.shine>0?1.1:1));if(S.shine>0)S.shine--;
      S.cash+=pr;S.tro+=18;S.rep+=ep.rep;
      if(ep.race.bossRank){const b=BOSSES.find(x=>x.rank===ep.race.bossRank);if(b&&!S.bossDef[b.id]){S.bossDef[b.id]=1;S.bw++}}
      if((S.storyEp||0)<=ep.id){S.storyEp=ep.id+1;S.cases[ep.caseId]=(S.cases[ep.caseId]||0)+1;dropTxt=CASES[ep.caseId].n}
    }else{S.streak=0;if(ep.id===0)pr=ep.pay}
  }else if(R.ta){
    const rec=S.ta[R.dk]||{t:999,m:0};const tgts=DIST[R.dk].dist===804?[24.5,20.5,17.2]:[15.2,12.8,10.8];
    let mi=0;if(my<=tgts[2])mi=3;else if(my<=tgts[1])mi=2;else if(my<=tgts[0])mi=1;
    medal=['БЕЗ МЕДАЛИ','БРОНЗА','СЕРЕБРО','ЗОЛОТО'][mi];win=mi>0;
    pr=Math.round([1200,8500,24000,65000][mi]*(DIST[R.dk].payMul||1)*clanCashMult());S.cash+=pr;
    if(my<rec.t)rec.t=my;if(mi>rec.m){S.rep+=mi*10;rec.m=mi}S.ta[R.dk]=rec;
    if(win){S.w++;S.taw=(S.taw||0)+1;S.streak=(S.streak||0)+1}else S.streak=0;
  }else if(win){
    S.w++;S.streak=(S.streak||0)+1;
    if(R.boss){
      const first=!S.bossDef[R.boss.id];S.bossDef[R.boss.id]=1;bossQuote=R.boss.winLine;
      if(first){S.bw++;S.rep+=R.boss.repGain;if(R.boss.rank%5===0){S.cases[1]++;dropTxt='Турбо кейс'}}else S.rep+=10;
    }else S.rep+=6;
    if(R.online){S.ow=(S.ow||0)+1;eloDelta=22+Math.round(Math.random()*8);S.elo+=eloDelta}
    const bk=S.cur+'_'+R.D;if(!S.best[bk]||my<S.best[bk])S.best[bk]=my;
    pr=Math.round(R.pr*(S.shine>0?1.1:1));if(S.shine>0)S.shine--;
    S.cash+=pr;S.tro+=12;
    if(R.rv?.clanOrder&&S.clan){S.clan.rep=(S.clan.rep||0)+25;S.clan.bank=(S.clan.bank||0)+5000;dropTxt='+25 реп клану'}
    if(!dropTxt&&Math.random()<.30){
      if(Math.random()<.24){S.cases[0]++;dropTxt='Уличный кейс'}
      else{const pt=rollPart(Math.random()<.24?1:0);S.inv.push(pt);dropTxt=pt.name}
    }
  }else{
    S.streak=0;S.tro=Math.max(0,S.tro-6);
    if(R.boss)bossQuote=R.boss.loseLine;
    if(R.online){eloDelta=-14;S.elo=Math.max(800,S.elo+eloDelta)}
  }
  S.xp+=win?48:14;
  if(win&&S.clan)S.clan.rep=(S.clan.rep||0)+5;
  window.NDAudio?.beep(win?880:180,win?.2:.35,win?'triangle':'sawtooth');
  if(!R.live)window.NDOnline?.leaveRace();
  save();window.NDMap?.refreshPOIs();
  me.gas=false;me.nit=false;me.brkOn=true;ai.gas=false;ai.brkOn=true;
  if(st(S.cur).ext.sp===4&&me.v>25)me.chute=1;
  RT.res={win,pr,my,op,ta:R.ta,medal,online:R.online,eloDelta,storyEp:R.rv?.storyEp??null,bossQuote,trap:R.trap||Math.round(me.v*3.6),t100:R.t100,perf:R.perf,startTxt:R.startTxt,dropTxt,tireLeft:Math.round(st(S.cur).tire)};
  R.ph='finish';R.finT=0;ui();
}

let last=performance.now(),lastIdleTick=0;
function frame(now){
  requestAnimationFrame(frame);
  if(document.hidden){last=now;return}
  if(RT.mode==='map'&&!RT.garOpen){
    if(now-lastIdleTick<240)return;
    lastIdleTick=now;last=now;window.NDR?.draw();return;
  }

  const rawDt=Math.min((now-last)/1000,.05);last=now;RT.T+=rawDt;RT.toastT-=rawDt;
  const dy=RT.dy,R=RT.R;

  if(RT.garOpen&&RT.garTab===4){
    const mx=CARS[S.cur].rpmMax||7800;
    if(dy.run){
      dy.p=Math.min(1,dy.p+rawDt*.26);dy.rpm=1200+dy.p*(mx-1200);
      dy.boost=Math.max(0,(dy.p-.18)*(1.1+st(S.cur).u[1]*.22));
      dy.spin+=rawDt*(14+dy.p*70);dy.pitch=-.026*Math.sin(dy.p*Math.PI);
      if(dy.p>.95&&dy.flame<=0){dy.flame=.3;window.NDAudio?.backfire(true)}
      if(dy.p>=1)dy.run=false;
      window.NDAudio?.updateEngine({on:true,type:CARS[S.cur].eng,maxRpm:mx,rpm:dy.rpm,speed:dy.p*55,throttle:true,hasTurbo:CARS[S.cur].tb||st(S.cur).u[1]>0});
    }else{
      dy.rpm+=(1100-dy.rpm)*Math.min(1,rawDt*4);dy.boost*=.9;dy.spin+=rawDt*Math.max(0,(dy.rpm-1150)/120);dy.pitch*=.9;dy.flame=Math.max(0,dy.flame-rawDt);
      window.NDAudio?.updateEngine({on:false});
    }
  }else if(R&&RT.mode==='race'){
    const me=R.me,ai=R.ai;
    let tScale=1,zTgt=1;
    if(R.ph==='go'&&!R.ta){
      const lead=Math.max(me.x,ai.x),rem=R.D-lead,gap=Math.abs(me.x-ai.x);
      if(rem<24&&rem>-4&&gap<12){tScale=.22;zTgt=1.72;R.pf=true}else R.pf=false;
    }else R.pf=false;
    R.zoom+=(zTgt-R.zoom)*Math.min(1,rawDt*6);
    const dt=rawDt*tScale;stepParts(dt);R.t+=dt;

    if(R.ph==='stage'){
      me.rpm+=((me.gas?9000:-5000))*dt;me.rpm=Math.max(1000,Math.min(me.max,me.rpm));
      if(me.gas&&me.rpm>me.max*.52){
        me.spin+=dt*28;me.pitch=-.022;me.squat=1.4;me.slipLevel=.65;R.wear+=dt*1.1;
        window.NDR?.spawnLaunchSmoke(S.cur,me.x,4,.58,trackGripAt(R.dk,0).type,true);
      }else{me.pitch*=.85;me.squat*=.85;me.slipLevel*=.8}
      R.bp=R.bp||0;for(const bt of[1,1.5,2])if(R.t>bt&&R.bp<bt){R.bp=bt;window.NDAudio?.beep(440,.12)}
      if(R.t>2.6){
        window.NDAudio?.beep(880,.32);buzz('heavy');R.ph='go';me.launch=me.rpm;
        const r=me.rpm/me.max,tirePen=st(S.cur).tire<30?-.08:0,slLim=.78+.02*me.clt+.02*me.sus+tirePen;
        if(r>slLim){me.slip=Math.max(.55,1.25-.1*me.sus);me.pv-=.35;me.sv+=4.5;R.wear+=3.0;R.startTxt='ПРОБУКСОВКА';say('МОЩНЫЙ БУКС!')}
        else if(r<.42){me.bog=1;R.startTxt='СЛАБЫЙ';say('СЛАБЫЙ СТАРТ')}
        else{R.startTxt='ИДЕАЛЬНЫЙ';say('ИДЕАЛЬНЫЙ СТАРТ!');me.v+=2.5+.35*me.clt;me.pv-=.58;me.sv+=6.2;window.NDR?.spawnLaunchSmoke(S.cur,me.x,6,.95,trackGripAt(R.dk,0).type,true)}
        ai.launch=ai.max*.64;
      }
    }else if(R.ph==='go'){
      R.clock+=dt;
      if(R.live){ai.x+=(ai.tx-ai.x)*Math.min(1,rawDt*14);ai.v+=(ai.tv-ai.v)*Math.min(1,rawDt*14);ai.spin+=ai.v*dt*1.9}
      else if(!R.ta){ai.gas=R.clock>R.aiReact;if(ai.rpm>ai.max*.93&&ai.gear<ai.maxG)shiftUp(ai,false);phys(ai,dt,R.dk,R.wind,false)}
      phys(me,dt,R.dk,R.wind,true);
      if(R.live)window.NDOnline?.sendRaceState({x:me.x,v:me.v,rpm:me.rpm,g:me.gear,n:me.nit,b:me.brkOn,pt:me.pitch,bn:me.bounce,fin:R.myT});
      if(!R.t100&&me.v*3.6>=100)R.t100=R.clock;
      if((me.nit||me.sf>.14||(me.gas&&me.rpm>me.max*.96))&&Math.random()<.85)addPart(me.x-CARS[S.cur].len*.96,-3,-30,(Math.random()-.5)*14,.16,me.nit?'#6cf':'#ff9a33',4.2,'dot',0);
      if(me.x>=R.D&&!R.myT){R.myT=R.clock;R.trap=Math.round(me.v*3.6);if(R.live)window.NDOnline?.sendRaceState({x:me.x,v:me.v,rpm:me.rpm,g:me.gear,n:me.nit,b:1,pt:0,bn:0,fin:R.myT},true)}
      if(!R.ta&&!R.live&&ai.x>=R.D&&!R.aiT)R.aiT=R.clock;
      if(R.ta){if(R.myT)resolveFinish()}else if(R.myT&&(R.aiT||!R.pf||me.x>=R.D+10))resolveFinish();
    }else if(R.ph==='finish'){
      R.finT+=rawDt;me.gas=false;me.brkOn=me.v>.3;ai.gas=false;ai.brkOn=ai.v>.3;
      phys(me,rawDt,R.dk,0,true);if(!R.ta&&!R.live)phys(ai,rawDt,R.dk,0,false);
    }
    window.NDAudio?.updateEngine({
      on:R.ph!=='finish'||me.v>5,type:CARS[S.cur].eng,maxRpm:me.max,rpm:me.rpm,speed:me.v,
      throttle:me.gas,hasTurbo:CARS[S.cur].tb||st(S.cur).u[1]>0,
      slip:Math.max(me.slipLevel||0,(me.brkOn&&me.v>14)?.5:0),wet:R.wet,nit:me.nit,
      airborne:me.z>0.05,punctured:me.punctured
    });
  }else if(RT.mode==='city'){stepParts(rawDt);window.NDR?.cityStep(rawDt)}
  else{stepParts(rawDt);window.NDAudio?.updateEngine({on:false})}

  window.NDR?.draw();
}

function ui(){
  S.cars=Object.keys(S.o).length;S.lvl=lvl();
  document.querySelectorAll('#nav button').forEach(b=>b.classList.toggle('on',b.dataset.sh===RT.sheet));

  const qSt=$('#qStory');
  if(qSt){const epN=S.storyEp||0;qSt.textContent=epN<STORY_EPISODES.length?`СЮЖЕТ ${epN+1}/${STORY_EPISODES.length} ▸`:'БОССЫ ▸'}

  if(RT.mode==='race'){
    const res=RT.res,R=RT.R,rp=$('#racePanel');
    if(res){
      const gapStr=res.ta?`Медаль: ${res.medal}`:`Отрыв: ${res.my<=res.op?'-':'+'}${Math.abs(res.my-res.op).toFixed(3)}с`;
      rp.innerHTML=`<div class="card"><div class="row"><h2 style="font-size:15px;color:${res.win?'#3fb977':'#e05252'}">${res.ta?res.medal:(res.win?'ПОБЕДА В ЗАЕЗДЕ':'ПОРАЖЕНИЕ')}</h2><span class="badge mono">${res.pr?'+'+fmt$(res.pr):'$0'}${S.streak>1&&res.win?` · СЕРИЯ ×${streakMult().toFixed(2)}`:''}</span></div>
      ${res.bossQuote?`<div class="story-box" style="padding:8px">«${res.bossQuote}»</div>`:''}
      <div class="stat-grid">
        <div class="stat-box"><span class="m">ТВОЁ ВРЕМЯ</span><b>${res.my.toFixed(3)}c</b></div>
        <div class="stat-box"><span class="m">${res.ta?'РЕКОРД':'СОПЕРНИК'}</span><b>${res.ta?(S.ta[R.dk]?.t||res.my).toFixed(3)+'c':res.op.toFixed(3)+'c'}</b></div>
        <div class="stat-box"><span class="m">0–100 КМ/Ч</span><b>${res.t100?res.t100.toFixed(2)+'c':'—'}</b></div>
        <div class="stat-box"><span class="m">ФИНИШ</span><b>${res.trap} км/ч</b></div>
        <div class="stat-box"><span class="m">СТАРТ</span><b>${res.startTxt}</b></div>
        <div class="stat-box"><span class="m">ШИНЫ</span><b style="color:${res.tireLeft<30?'#e05252':'#3fb977'}">${res.tireLeft}%</b></div>
      </div>
      <div class="m mono">${gapStr}${res.dropTxt?` · <b style="color:var(--acc)">ДРОП: ${res.dropTxt}</b>`:''}</div>
      ${res.storyEp!=null?`<button class="b go" data-a="storypost">ПРОДОЛЖИТЬ СЮЖЕТ ▸</button>`
        :`<div class="grid2"><button class="b" data-a="exit">НА КАРТУ</button><button class="b crim" data-a="again">${R.online?'НОВЫЙ ОНЛАЙН':'ЕЩЁ РАЗ'}</button></div>`}</div>`;
    }else{
      rp.innerHTML=`<div class="race-bar">
        <canvas id="gg" style="width:100%;height:132px;flex-shrink:0;background:#0c0f16;border:2px solid var(--line);border-radius:10px"></canvas>
        <div class="ctl3">
          <button class="b ped brake" data-h="brake">ТОРМОЗ</button>
          <div class="mid">
            <button class="b on" data-h="up">▲</button>
            <button class="b blu" data-h="n2o" style="font-size:12px">N2O</button>
            <button class="b" data-h="down">▼</button>
          </div>
          <button class="b ped gas" data-h="gas">ГАЗ</button>
        </div>
      </div>`;
    }
    return;
  }

  if(RT.sheet==='map')return;
  $('#sheetTitle').textContent=SHEET_TITLES[RT.sheet]||'МЕНЮ';
  const body=$('#sheetBody'),ost=window.NDOnline.state;
  const i=S.cur,c=CARS[i]||CARS[0],s=stats(i),q=st(i),own=S.o[i];
  const tCol=q.tire>55?'#3fb977':(q.tire>25?'#d99a38':'#c94552'),tFee=tireCost(i);
  const pathTxt=S.align>1?'ПУТЬ ЧЕСТИ':(S.align<-1?'ПУТЬ СИНДИКАТА':'НЕЙТРАЛЬНЫЙ ПУТЬ');
  let h='';

  if(ost.incomingChallenge){
    const ic=ost.incomingChallenge;
    h+=`<div class="card" style="border-color:var(--acc)"><div class="row"><b>ВЫЗОВ ОТ ${ic.from.nick}</b><span class="badge">${(DIST[ic.ch.dk]||DIST[0]).n}</span></div><div class="grid2"><button class="b go" data-chrep="1" data-cid="${ic.ch.id}">ПРИНЯТЬ</button><button class="b crim" data-chrep="0" data-cid="${ic.ch.id}">ОТКЛОНИТЬ</button></div></div>`;
  }

  if(RT.sheet==='bosses'){
    const epDone=S.storyEp||0,defCnt=Object.keys(S.bossDef).filter(k=>S.bossDef[k]).length;
    h+=`<div class="pills"><button class="b ${RT.bossTab===1?'on':''}" data-a="btab" data-v="1">30 БОССОВ (${defCnt}/${BOSSES.length})</button><button class="b ${RT.bossTab===0?'on':''}" data-a="btab" data-v="0">СЮЖЕТ (${epDone}/${STORY_EPISODES.length})</button></div>`;
    if(RT.bossTab===1){
      const nextB=BOSSES.find(b=>!S.bossDef[b.id]);
      h+=`<div class="card"><div class="row"><div><h2>ЧЁРНЫЙ СПИСОК</h2><div class="m">Побеждено: <b>${defCnt}/${BOSSES.length}</b> · Репутация: <b style="color:var(--acc)">★${S.rep}</b></div></div><span class="badge r3">${Math.round(defCnt/Math.max(1,BOSSES.length)*100)}%</span></div>
      <div class="pills">${[['all','ВСЕ 30'],['avail','ДОСТУПНЫЕ'],['done','ПОБЕЖДЁННЫЕ']].map(([k,lb])=>`<button class="b ${RT.bossFilter===k?'on':''}" data-a="bfilt" data-v="${k}">${lb}</button>`).join('')}</div></div>`;
      const list=BOSSES.filter(b=>RT.bossFilter==='avail'?(!S.bossDef[b.id]&&S.rep>=b.repReq):(RT.bossFilter==='done'?!!S.bossDef[b.id]:true));
      h+=list.map(b=>{
        const done=!!S.bossDef[b.id],locked=S.rep<b.repReq,isNext=nextB&&nextB.id===b.id;
        return`<div class="boss-card ${isNext?'next':''} ${done?'done':''} ${locked?'locked':''}" data-a="openboss" data-v="${b.id}">
          <div class="boss-ava">${safeBossPortrait(b)}<span class="boss-rank">#${b.rank}</span></div>
          <div style="flex:1;min-width:0"><div class="row"><b>${b.name} «${b.nick}»</b><span class="badge">${done?'ПОБЕЖДЁН ✓':(locked?'★'+b.repReq:fmt$(b.prize,true))}</span></div><div class="m mono">${(CARS[b.car]||CARS[0]).n} · ${b.hp} л.с. · ${(DIST[b.distIdx]||DIST[0]).n}</div><div class="m" style="font-size:10px">${b.challenge} · ${b.style}</div></div>
        </div>`;
      }).join('')||`<div class="card"><div class="m">Нет боссов по фильтру.</div></div>`;
    }else{
      const curEp=STORY_EPISODES[Math.min(epDone,STORY_EPISODES.length-1)];
      const doneAll=epDone>=STORY_EPISODES.length,openCur=!doneAll&&S.rep>=curEp.reqRep&&(own||curEp.id===0);
      h+=`<div class="card" style="border-color:var(--acc)"><div class="row"><h2>${doneAll?'КАМПАНИЯ ПРОЙДЕНА!':curEp.title}</h2><span class="badge r3">${pathTxt}</span></div>
        <div class="tbar"><div style="width:${Math.max(3,epDone/Math.max(1,STORY_EPISODES.length)*100)}%;background:var(--acc)"></div></div>
        ${doneAll?`<div class="m">Все 6 глав пройдены (${S.align>=0?'Финал Чести':'Финал Синдиката'}). Можешь перепройти любой эпизод ниже.</div>`
          :`<div class="m">Награда: <b style="color:#6ee0a0">${fmt$(curEp.pay)}</b> + кейс · ${S.rep>=curEp.reqRep?'Готов к запуску':'Нужно ★'+curEp.reqRep+' (у тебя ★'+S.rep+')'}</div>
          <button class="b ${openCur?'crim':'on'}" data-a="openep" data-v="${curEp.id}" ${openCur?'':'disabled'}>${openCur?'ПРОДОЛЖИТЬ СЮЖЕТ ▸':'НУЖНО ★'+curEp.reqRep+' РЕП'}</button>`}</div>`;
      STORY_ACTS.forEach(ac=>{
        const eps=STORY_EPISODES.filter(e=>e.act===ac.id);
        h+=`<div class="card"><h2>${ac.title}</h2>`+eps.map(ep=>{
          const isDone=ep.id<epDone,isCur=ep.id===epDone,locked=ep.id>epDone||S.rep<ep.reqRep;
          const sp=getSpeaker(ep.speaker);
          return`<div class="boss-card ${isCur?'next':''} ${isDone?'done':''} ${locked?'locked':''}" data-a="openep" data-v="${ep.id}" ${locked&&!isDone?'style="pointer-events:none"':''}>
            <div class="boss-ava">${safeBossPortrait(sp)}</div>
            <div style="flex:1;min-width:0"><div class="row"><b>${ep.title}</b><span class="badge">${isDone?'✓':fmt$(ep.pay,true)}</span></div><div class="m mono">${DIST[ep.race.dk].n} · ${ep.race.dist}м · ★${ep.reqRep}</div></div>
          </div>`;
        }).join('')+`</div>`;
      });
    }
  }

  if(RT.sheet==='garage'){
    const gt=RT.garTab;
    h+=`<div class="tabs">${[['ОБЗОР',0],['ТЮНИНГ',1],['НАКЛЕЙКИ',2],['ВИД',3],['ДИНО',4]].map(([lb,v])=>`<button class="b ${gt===v?'on':''}" data-a="gtab" data-v="${v}">${lb}</button>`).join('')}</div>`;
    if(gt===0){
      const canSell=own&&Object.keys(S.o).length>1&&c.pr>0,rl=reqLvl(c);
      h+=`<div class="card"><div class="row"><button class="b" data-a="prev">◀</button><div style="text-align:center"><h2>${c.n}</h2><div class="m mono">${s.hp} л.с. · ${s.w} кг · <b>${c.drive.toUpperCase()}</b> · ${c.g} MT · ${c.eng.toUpperCase()}</div></div><button class="b" data-a="next">▶</button></div>
      <div class="stat-bars">
        <div><div class="sb-lbl"><span>Скорость</span><b>${s.spdBar}</b></div><div class="tbar"><div style="width:${s.spdBar}%;background:var(--acc)"></div></div></div>
        <div><div class="sb-lbl"><span>Ускорение</span><b>${s.accBar}</b></div><div class="tbar"><div style="width:${s.accBar}%;background:var(--crim2)"></div></div></div>
        <div><div class="sb-lbl"><span>Управление</span><b>${s.hndBar}</b></div><div class="tbar"><div style="width:${s.hndBar}%;background:#3fb977"></div></div></div>
      </div>
      <div class="row"><span class="m mono">PI ${s.pi} · ${own?'В ГАРАЖЕ':'САЛОН'}</span>${plateHtml(q.plate)}</div>
      ${own?`<div class="row"><span class="m mono">ШИНЫ ${Math.round(q.tire)}%</span><div class="tbar"><div style="width:${q.tire}%;background:${tCol}"></div></div><button class="b ${q.tire<45?'on':''}" style="padding:5px 8px;font-size:10px" data-a="fixtire" ${q.tire>=99||S.cash<tFee?'disabled':''}>${q.tire>=99?'100%':'СМЕНА '+fmt$(tFee)}</button></div>
      <div class="grid2"><button class="b crim" data-a="race">БЫСТРЫЙ ДРАГ</button><button class="b on" data-a="gocity">В 2.5D ГОРОД ▸</button></div>
      ${canSell?`<button class="b" data-a="sell">ПРОДАТЬ АВТО · ${fmt$(c.pr*.55,true)}</button>`:''}`
      :`<button class="b go" data-a="buy" ${S.cash<c.pr||lvl()<rl?'disabled':''}>${lvl()<rl?'НУЖЕН УРОВЕНЬ '+rl:(c.pr?'КУПИТЬ · '+fmt$(c.pr):'ЗАБРАТЬ')}</button>`}</div>`;
    }
    if(gt===1){
      h+=`<div class="pills">${[['УЗЛЫ И ШИНЫ',0],['КПП ('+c.g+' MT)',1],['ПОДВЕСКА / СЕТЫ',2]].map(([lb,v])=>`<button class="b ${RT.tunSub===v?'on':''}" data-a="tsub" data-v="${v}">${lb}</button>`).join('')}</div>`;
      if(RT.tunSub===0){
        h+=`<div class="card"><div class="row"><b>Резина и сцепление</b><span class="mono" style="color:${tCol}">${Math.round(q.tire)}%</span></div><div class="row"><div class="tbar"><div style="width:${q.tire}%;background:${tCol}"></div></div><button class="b ${q.tire<50?'go':''}" style="padding:6px 10px" data-a="fixtire" ${!own||q.tire>=99||S.cash<tFee?'disabled':''}>${q.tire>=99?'100%':'СМЕНИТЬ · '+fmt$(tFee)}</button></div></div>`+
        UP.map((u,k)=>{const l=q.u[k]||0,mx=5,pr=upCost(i,k,l),part=S.inv.find(p=>p.u===k);return`<div class="card"><div class="row"><div><b>${u[0]}</b> <span class="m">${u[2]}</span></div><span class="pips">${'■'.repeat(l)+'□'.repeat(mx-l)}</span></div><div class="row">${part&&own&&l<mx?`<button class="b go" style="flex:1" data-a="usep" data-v="${part.id}">ПОСТАВИТЬ: ${part.name}</button>`:''}<button class="b" style="flex:1" data-a="up" data-v="${k}" ${!own||l>=mx||S.cash<pr?'disabled':''}>${l>=mx?'МАКС':fmt$(pr)}</button></div></div>`}).join('');
      }else if(RT.tunSub===1){
        h+=`<div class="card"><div class="row"><h2>КПП · ${c.g} передач</h2><button class="b" style="padding:5px 8px;font-size:10px" data-a="kppreset">СБРОС</button></div>
        <div class="row"><span class="m">Главная пара</span><b class="mono">${q.fd.toFixed(2)}</b></div>
        <input type="range" id="fd" min="2.8" max="4.8" step="0.05" value="${q.fd}" style="width:100%;accent-color:#d99a38">
        ${q.gr.map((gv,gi)=>`<div class="row"><span class="m mono">${gi+1}-я передача</span><input type="range" data-gi="${gi}" min="0.55" max="4.3" step="0.04" value="${gv}" style="flex:1;accent-color:#d99a38"><b class="mono" style="width:38px;text-align:right">${gv.toFixed(2)}</b></div>`).join('')}</div>`;
      }else{
        h+=`<div class="card"><h2>НАСТРОЙКА ПОДВЕСКИ</h2>
        <div class="row"><span class="m">Высота клиренса</span><b class="mono" id="rideh-v">${q.rideH>0?'-':(q.rideH<0?'+':'')}${Math.abs(q.rideH)*5} мм</b></div>
        <input type="range" id="rideh" min="-3" max="5" step="1" value="${q.rideH}" style="width:100%;accent-color:#d99a38">
        <div class="row"><span class="m">Жёсткость амортизаторов</span><b class="mono" id="stiff-v">${q.suspStiff}/10</b></div>
        <input type="range" id="stiff" min="1" max="10" step="1" value="${q.suspStiff}" style="width:100%;accent-color:#d99a38"></div>
        <div class="card"><h2>КОНФИГУРАЦИИ (3 СЛОТА)</h2>${[0,1,2].map(sl=>{const pv=q.presets[sl];return`<div class="row"><span class="m">Сет #${sl+1}: ${pv?`FD ${pv.fd.toFixed(2)} · Жёстк. ${pv.suspStiff}`:'пусто'}</span><div class="row"><button class="b" style="padding:5px 8px;font-size:10px" data-a="psave" data-v="${sl}">СОХР</button><button class="b ${pv?'on':''}" style="padding:5px 8px;font-size:10px" data-a="pload" data-v="${sl}" ${pv?'':'disabled'}>ЗАГР</button></div></div>`}).join('')}</div>`;
      }
    }
    if(gt===2){
      const layers=q.stickers,selIdx=RT.stkSel>=layers.length?layers.length-1:RT.stkSel;RT.stkSel=selIdx;
      const sel=selIdx>=0?layers[selIdx]:null;
      h+=`<div class="card"><div class="row"><h2>СЛОИ НА КУЗОВЕ (${layers.length}/10)</h2>${layers.length?`<button class="b crim" style="padding:4px 8px;font-size:9px" data-a="stkclear">ОЧИСТИТЬ</button>`:''}</div>
      <div style="display:flex;gap:4px;overflow-x:auto;padding-bottom:2px">${layers.length?layers.map((ly,idx)=>{const it=window.NDStickers.BY_ID[ly.id];return`<button class="layer-chip ${idx===selIdx?'on':''}" data-a="stksel" data-v="${idx}">#${idx+1} ${it?.name||ly.id}</button>`}).join(''):'<span class="m">Выбери наклейку из каталога ниже.</span>'}</div>
      ${sel?`<div style="border-top:1px solid var(--line);padding-top:7px;display:flex;flex-direction:column;gap:5px">
        <div class="row"><span class="m mono">X</span><input type="range" data-sk="x" min="0.06" max="0.94" step="0.01" value="${sel.x}" style="flex:1;accent-color:#d99a38"><span class="m mono">Y</span><input type="range" data-sk="y" min="0.20" max="0.86" step="0.01" value="${sel.y}" style="flex:1;accent-color:#d99a38"></div>
        <div class="row"><span class="m mono">РАЗМ</span><input type="range" data-sk="sc" min="0.3" max="2.4" step="0.05" value="${sel.sc}" style="flex:1;accent-color:#d99a38"><span class="m mono">УГОЛ</span><input type="range" data-sk="rot" min="-180" max="180" step="3" value="${sel.rot||0}" style="flex:1;accent-color:#d99a38"></div>
        <div class="row"><span class="m mono">ПРОЗР</span><input type="range" data-sk="op" min="0.2" max="1" step="0.05" value="${sel.op??0.95}" style="flex:1;accent-color:#d99a38"></div>
        <div class="row" style="justify-content:flex-start;flex-wrap:wrap">${LC.map(cc=>`<button class="sw ${sel.col===cc?'on':''}" style="background:${cc};width:24px;height:24px" data-a="stkcol" data-v="${cc}"></button>`).join('')}</div>
        <div class="grid4"><button class="b ${sel.fx?'on':''}" style="padding:6px 3px;font-size:9px" data-a="stkfx">ОТР. X</button><button class="b ${sel.fy?'on':''}" style="padding:6px 3px;font-size:9px" data-a="stkfy">ОТР. Y</button><button class="b" style="padding:6px 3px;font-size:9px" data-a="stkdup">КОПИЯ</button><button class="b crim" style="padding:6px 3px;font-size:9px" data-a="stkdel">УДАЛИТЬ</button></div>
      </div>`:''}</div>
      <div class="card"><h2>КАТАЛОГ НАКЛЕЕК</h2>
      <div class="pills" style="flex-wrap:wrap">${window.NDStickers.CATS.map(([cid,cn])=>`<button class="b ${RT.stkCat===cid?'on':''}" style="flex:0 1 auto;padding:5px 7px" data-a="stkcat" data-v="${cid}">${cn}</button>`).join('')}</div>
      <div class="grid3">${window.NDStickers.ITEMS.filter(it=>it.cat===RT.stkCat).map(it=>{const has=!!S.ownStickers[it.id];return`<div class="stk-tile" data-a="stkadd" data-v="${it.id}"><img src="${window.NDStickers.previewDataUrl(it.id)}"><div style="font-size:9.5px;font-weight:700;color:#fff">${it.name}</div><div class="mono" style="font-size:8.5px;color:${has?'#6ee0a0':'var(--acc)'}">${has?'ДОБАВИТЬ':fmt$(it.pr)}</div></div>`}).join('')}</div></div>
      <div class="card"><h2>ЛИВРЕИ (3 СЛОТА)</h2>${[0,1,2].map(sl=>{const sp=S.stickerPresets[sl];return`<div class="row"><span class="m">Слот #${sl+1}: ${sp?sp.length+' слоёв':'пусто'}</span><div class="row"><button class="b" style="padding:5px 8px;font-size:10px" data-a="stksave" data-v="${sl}">СОХР</button><button class="b ${sp?'on':''}" style="padding:5px 8px;font-size:10px" data-a="stkload" data-v="${sl}" ${sp?'':'disabled'}>ЗАГР</button></div></div>`}).join('')}</div>`;
    }
    if(gt===3){
      const ss=RT.styleSub;
      h+=`<div class="pills">${[['ПОКРАСКА, ДИСКИ И ОБВЕС',0],['ГОСНОМЕРА',1]].map(([lb,v])=>`<button class="b ${ss===v?'on':''}" data-a="ssub" data-v="${v}">${lb}</button>`).join('')}</div>`;
      if(ss===0){
        const curRim=q.ext.rim||0,wNames=window.NDR?.WHEEL_NAMES||[];
        h+=`<div class="card"><div class="row"><span class="m">ДИСКИ И КОЛЁСА (15)</span><span class="badge mono">${fmt$(RIM_PRICE)}</span></div>
          <div class="grid3">${Array.from({length:15},(_,k)=>{
            const has=k===0||!!q.ownExt['rim_'+k],actv=curRim===k;
            const th=window.NDR?.getWheelThumb?.(k)||'';
            return`<div class="rim-tile ${actv?'on':''}" data-a="rimsel" data-v="${k}" style="${!own&&!has?'opacity:.4':''}">
              ${th?`<img src="${th}" alt="">`:`<div class="mono" style="width:46px;height:46px;line-height:46px;border-radius:50%;background:#1b202e;color:#fff">#${k+1}</div>`}
              <div style="font-size:9px;font-weight:700;color:#fff">${wNames[k]||('Диск '+(k+1))}</div>
              <div class="mono" style="font-size:8px;color:${actv?'var(--acc)':(has?'#6ee0a0':'#aeb7cc')}">${actv?'СТОИТ':(has?'КУПЛЕНО':fmt$(RIM_PRICE))}</div>
            </div>`;
          }).join('')}</div></div>`+
        `<div class="card"><div class="row"><span class="m">ЦВЕТ КУЗОВА</span><span class="badge mono">${fmt$(COL_PRICE)}</span></div><div class="row" style="justify-content:flex-start;flex-wrap:wrap">${COL.map((cc,k)=>`<button class="sw ${q.c===k?'on':''} ${q.ownCol[k]?'':'locked'}" style="background:${hsl(cc,0)}" data-a="sty" data-f="c" data-v="${k}"></button>`).join('')}</div></div>`+
        EXT_OPTS.map(([f,nm,arr,prs])=>`<div class="card"><div class="m">${nm}</div><div class="grid3">${arr.map((t,k)=>{const key=f+'_'+k,has=k===0||!!q.ownExt[key],actv=(q.ext[f]||0)===k,pr=prs[k];return`<button class="b ext-btn ${actv?'on':''}" data-a="ext" data-f="${f}" data-v="${k}" ${!own&&!has?'disabled':''}><span>${t}</span><span class="ext-pr">${actv?'СТОИТ':(has?'КУПЛЕНО':fmt$(pr))}</span></button>`}).join('')}</div></div>`).join('');
      }else{
        const pl=q.plate;
        h+=`<div class="card"><div class="row"><h2>ГОСНОМЕР</h2>${plateHtml(pl)}</div>
        <div class="grid2">${PLATE_STYLES.map(([nm,pr],k)=>{const has=!!pl.own[k],actv=pl.style===k;return`<button class="b ext-btn ${actv?'on':''}" data-a="plst" data-v="${k}" ${!own&&!has?'disabled':''}><span>${nm}</span><span class="ext-pr">${actv?'СТОИТ':(has?'КУПЛЕНО':fmt$(pr))}</span></button>`}).join('')}</div>
        <div class="m">Свой номер: $3,500 · Блат (777/001/АМР/ВОР): $35,000</div>
        <div class="row"><input class="text-input" id="pl-txt" maxlength="6" value="${pl.txt}" placeholder="А777АА" style="flex:1"><input class="text-input" id="pl-reg" maxlength="3" value="${pl.reg}" placeholder="77" style="width:68px"></div>
        <div class="grid2"><button class="b" data-a="plrand" ${own?'':'disabled'}>СЛУЧАЙНЫЙ ($500)</button><button class="b go" data-a="plbuy" ${own?'':'disabled'}>ОФОРМИТЬ</button></div></div>`;
      }
    }
    if(gt===4){
      h+=`<canvas id="dy" style="width:100%;height:136px;flex-shrink:0;background:#0c0f16;border:1px solid var(--line);border-radius:8px"></canvas><button class="b on" data-a="dyno">${RT.dy.run?'ИДЁТ ЗАМЕР...':'ЗАМЕР НА ДИНОСТЕНДЕ'}</button>`;
    }
  }

  if(RT.sheet==='orders'){
    h+=`<div class="card"><div class="row"><h2>БЫСТРЫЙ ДРАГ-ЗАЕЗД</h2><span class="badge mono">${fmt$(PR(streetBasePrize()),true)}${S.streak>0?` · ×${streakMult().toFixed(2)}`:''}</span></div>
    <div class="pills">${[['d',402,'402 м',S.opt.d==402],['d',804,'804 м',S.opt.d==804],['wet',S.opt.wet?0:1,'Дождь',S.opt.wet],['tod',(S.opt.tod+1)%5,'Свет: '+TOD_NAMES[S.opt.tod],S.opt.tod>0]].map(o=>`<button class="b ${o[3]?'on':''}" data-a="opt" data-f="${o[0]}" data-v="${o[1]}">${o[2]}</button>`).join('')}</div>
    <div class="grid2"><button class="b crim" data-a="race" ${own?'':'disabled'}>СТАРТ ДРАГА</button><button class="b on" data-a="gocity" ${own?'':'disabled'}>В 2.5D ГОРОД</button></div></div>`+
    ORDER_POOL.map(o=>{
      const ok=own&&s.pi>=o.reqPi&&(o.kind!=='clan'||S.clan);
      return`<div class="card"><div class="row"><div><b>${o.title}</b> <span class="badge">${o.diff}</span><div class="m">${o.route} · ${o.km}${o.reqPi?` · PI ${o.reqPi}+`:''}</div></div><b class="mono" style="color:#6ee0a0">${fmt$(o.pay,o.pay>=1e6)}</b></div>
      <div class="m">${o.desc}</div>
      <button class="b go" data-a="acceptord" data-v="${o.id}" ${ok?'':'disabled'}>${ok?'ПРИНЯТЬ КОНТРАКТ':'НУЖЕН PI '+o.reqPi+(o.kind==='clan'?' И КЛАН':'')}</button></div>`;
    }).join('');
  }

  if(RT.sheet==='shop'){
    h+=`<div class="pills">${[['АВТОСАЛОН ('+CARS.length+')',0],['КЕЙСЫ (5)',1],['СКЛАД ('+S.inv.length+')',2]].map(([lb,v])=>`<button class="b ${RT.shopSub===v?'on':''}" data-a="shsub" data-v="${v}">${lb}</button>`).join('')}</div>`;
    if(RT.shopSub===0){
      const f=S.cf||'ALL';
      h+=`<div class="pills" style="flex-wrap:wrap">${['ALL','JDM','MUS','EU','CLS','MOD','SUP'].map(cc=>`<button class="b ${f===cc?'on':''}" data-a="cf" data-v="${cc}">${cc==='ALL'?'ВСЕ':CLN[cc]}</button>`).join('')}</div>`+
      ORD.filter(ii=>f==='ALL'||CC[ii]===f).map(ii=>{const cc=CARS[ii],n=reqLvl(cc),ok=S.o[ii],can=S.cash>=cc.pr&&S.lvl>=n;return`<div class="card"><div class="row"><img loading="lazy" src="cars/car_${String(ii+1).padStart(2,'0')}.webp" style="width:100px;border-radius:4px"><div style="flex:1;margin-left:8px"><h2>${cc.n}</h2><div class="m mono">${cc.hp} л.с. · ${cc.drive.toUpperCase()} · ${cc.g} MT · ${cc.eng.toUpperCase()}</div></div></div><button class="b ${ok?'':'go'}" data-a="shopbuy" data-v="${ii}" ${ok||can?'':'disabled'}>${ok?(S.cur===ii?'В ГАРАЖЕ (АКТИВНА)':'ВЫБРАТЬ'):(S.lvl<n?'НУЖЕН УРОВЕНЬ '+n:(cc.pr?'КУПИТЬ · '+fmt$(cc.pr):'БЕСПЛАТНО'))}</button></div>`}).join('');
    }else if(RT.shopSub===1){
      h+=CASES.map(cs=>{const free=S.cases[cs.id]||0;return`<div class="card"><div class="row"><h2>${cs.n}</h2><span class="badge mono">${free?'БЕСПЛАТНО: '+free:fmt$(cs.pr)}</span></div><div class="m">${cs.d}</div><div class="row">${free?`<button class="b go" style="flex:1" data-a="copenf" data-v="${cs.id}">ОТКРЫТЬ (${free})</button>`:''}<button class="b on" style="flex:1" data-a="copen" data-v="${cs.id}" ${S.cash<cs.pr?'disabled':''}>КУПИТЬ · ${fmt$(cs.pr)}</button></div></div>`}).join('');
    }else{
      h+=S.inv.length?S.inv.map(p=>`<div class="card"><div class="row"><div><b class="r${p.tier}">${p.name}</b> <span class="badge r${p.tier}">${RAR[p.tier][0]}</span><div class="m">${UP[p.u][0]} · +${RAR[p.tier][2]} ур.</div></div><button class="b" data-a="sellp" data-v="${p.id}">ПРОДАТЬ ${fmt$(p.sell)}</button></div></div>`).join(''):`<div class="card"><div class="m">Склад пуст. Выигрывай гонки и открывай кейсы!</div></div>`;
    }
  }

  if(RT.sheet==='clan'){
    const allClans=[...(ost.serverClans||[]),...PRESET_CLANS.filter(pc=>!(ost.serverClans||[]).some(sc=>sc.tag===pc.tag))];
    if(S.clan){
      const cl=S.clan,upFee=(cl.lvl||1)*25000,chat=ost.clanChat||[];
      h+=`<div class="card" style="border-color:${cl.col}"><div class="row"><div class="row"><span class="ctag" style="background:${cl.col}">[${cl.tag}]</span><h2>${cl.name}</h2></div><span class="badge mono">LVL ${cl.lvl}</span></div>
      <div class="stat-grid"><div class="stat-box"><span class="m">ПРИЗЫ</span><b style="color:#6ee0a0">+${cl.lvl*5}%</b></div><div class="stat-box"><span class="m">ШИНЫ</span><b style="color:#5cb8ff">-${cl.lvl*4}% износ</b></div><div class="stat-box"><span class="m">ДРИФТ</span><b style="color:var(--acc)">+${cl.lvl*10}%</b></div><div class="stat-box"><span class="m">КАЗНА</span><b>${fmt$(cl.bank)}</b></div></div>
      <div class="pills">${[['СОСТАВ',0],['ЧАТ',1],['ДОСТИЖЕНИЯ',2],['ТОП',3]].map(([lb,v])=>`<button class="b ${RT.clanSub===v?'on':''}" data-a="clsub" data-v="${v}">${lb}</button>`).join('')}</div></div>`;
      if(RT.clanSub===0){
        h+=`<div class="card"><div class="grid2"><button class="b go" data-a="cldon" ${S.cash<2500?'disabled':''}>В КАЗНУ $2,500</button><button class="b on" data-a="clup" ${cl.lvl>=5||cl.bank<upFee?'disabled':''}>${cl.lvl>=5?'МАКС УР.':'АП '+fmt$(upFee,true)}</button></div>
        <div class="row m mono" style="color:var(--acc)"><span><span class="dot-on"></span> ${S.nick} (${cl.myRole==='leader'?'Лидер':'Боец'})</span><span>LV${lvl()} · ${S.elo}</span></div>
        ${(cl.members||[]).map(mb=>`<div class="row m mono"><span><span class="${mb.on?'dot-on':'dot-off'}"></span> ${mb.n||mb.nick} · ${mb.car||'Авто'}</span><span>LV${mb.lv||mb.lvl||1}</span></div>`).join('')}
        <button class="b crim" data-a="clleave">ПОКИНУТЬ КЛАН</button></div>`;
      }else if(RT.clanSub===1){
        h+=`<div class="card"><h2>КЛАНОВЫЙ ЧАТ [${cl.tag}]</h2><div class="chat-box">${chat.length?chat.map(c2=>`<div class="chat-msg"><b>${c2.nick}:</b> ${c2.txt}</div>`).join(''):'<div class="m">Напиши сообщение участникам клана...</div>'}</div><div class="row"><input class="text-input" id="cl-msg" maxlength="120" placeholder="Сообщение..."><button class="b on" data-a="clsend">▸</button></div></div>`;
      }else if(RT.clanSub===2){
        h+=`<div class="card"><h2>КЛАНОВЫЕ ДОСТИЖЕНИЯ</h2>${CLAN_ACH.map((a2,k)=>{const curV=a2[2]==='clvl'?cl.lvl:(S[a2[2]]||0),ok=curV>=a2[3]&&!S.clanAch[k];return`<div class="row"><span class="m"><b style="color:#fff">${a2[0]}</b><br>${a2[1]} (${Math.min(curV,a2[3])}/${a2[3]})</span><button class="b ${ok?'go':''}" style="padding:5px 8px;font-size:10px" data-a="clach" data-v="${k}" ${ok?'':'disabled'}>${S.clanAch[k]?'✓':fmt$(a2[4])}</button></div>`}).join('')}</div>`;
      }else{
        const ranked=[...allClans].sort((a,b)=>(b.rep||0)-(a.rep||0));
        h+=`<div class="card"><h2>РЕЙТИНГ КЛАНОВ</h2>${ranked.map((rc,idx)=>`<div class="row m mono" style="${rc.tag===cl.tag?'color:var(--acc)':''}"><span>#${idx+1} [${rc.tag}] ${rc.name}</span><span>LVL ${rc.lvl} · ★${rc.rep||0}</span></div>`).join('')}</div>`;
      }
    }else{
      const qS=(RT.clanSearch||'').toUpperCase(),filt=allClans.filter(pc=>!qS||pc.tag.includes(qS)||pc.name.toUpperCase().includes(qS));
      h+=`<div class="card" style="border-color:var(--acc)"><h2>СОЗДАТЬ КЛАН ($5,000)</h2>
      <div class="row"><input class="text-input" id="cl-tag" maxlength="4" placeholder="ТЕГ (APEX)" style="width:105px"><input class="text-input" id="cl-name" maxlength="18" placeholder="Название клана" style="flex:1"></div>
      <div class="row" style="justify-content:flex-start">${CLAN_COLS.map((cc,k)=>`<button class="sw ${(RT.clCol||0)===k?'on':''}" style="background:${cc}" data-a="clcol" data-v="${k}"></button>`).join('')}</div>
      <button class="b go" data-a="clcreate" ${S.cash<5000?'disabled':''}>СОЗДАТЬ · $5,000</button></div>
      <div class="card"><h2>ПОИСК КЛАНОВ</h2><input class="text-input" id="cl-search" value="${RT.clanSearch||''}" placeholder="Поиск по тегу или названию...">
      ${filt.map(pc=>`<div class="row"><div class="row"><span class="ctag" style="background:${pc.col}">[${pc.tag}]</span><div><b>${pc.name}</b><div class="m">LVL ${pc.lvl} · ★${pc.rep||0}</div></div></div><button class="b on" style="padding:6px 10px" data-a="cljoin" data-v="${pc.tag}">ВСТУПИТЬ</button></div>`).join('')}</div>`;
    }
  }

  if(RT.sheet==='online'){
    const [lgN,lgC]=LEAGUE(S.elo),mm=ost.matchmaking||{};
    h+=`<div class="card" style="border-color:${lgC}">
      <div class="row"><h2>ЛИГА · <span style="color:${lgC}">${lgN}</span></h2><span class="badge mono">● ${ost.totalOnline} ОНЛАЙН</span></div>
      <div class="m">Сервер: <b class="mono" style="color:${ost.connected?'#6ee0a0':'var(--acc)'}">${ost.connected?'ПОДКЛЮЧЁН (LIVE)':'ПОДКЛЮЧЕНИЕ...'}</b>${ost.authedTg?' · Telegram ID ✓':''} · ELO ${S.elo}</div>
      <div class="pills">${[['d',402,'402 м',S.opt.d==402],['d',804,'804 м',S.opt.d==804]].map(o=>`<button class="b ${o[3]?'on':''}" data-a="opt" data-f="${o[0]}" data-v="${o[1]}">${o[2]}</button>`).join('')}</div>
      ${mm.active
        ?`<div class="m mono" style="color:var(--acc)">${mm.status}</div><button class="b" data-a="mmcancel">ОТМЕНИТЬ ПОИСК</button>`
        :`<button class="b crim" data-a="mmfind" ${own?'':'disabled'}>АВТОПОДБОР СОПЕРНИКА (LV${lvl()}) ▸</button>`}
    </div>
    <div class="card"><h2>ИГРОКИ НА КАРТЕ (${ost.players.length})</h2>
      <div class="m">Игроки видны прямо на 2.5D-карте — можно нажать на любого и бросить вызов.</div>
      ${ost.players.map(p=>`<div class="row m mono"><span><span class="dot-on"></span> ${p.clan?`[${p.clan}] `:''}<b style="color:#fff">${p.nick}</b>${p.id===ost.myId?' (ТЫ)':''}<br>LV${p.lvl||1} · ELO ${p.elo||1000} · ${(DIST[p.loc||0]||DIST[0]).n}</span>${p.id!==ost.myId?`<button class="b on" style="padding:5px 8px;font-size:9.5px" data-a="chal" data-v="${p.id}">ВЫЗОВ</button>`:''}</div>`).join('')}
    </div>`;
  }

  if(RT.sheet==='profile'){
    const L=lvl(),a=65*(L-1)**2,b=65*L*L,[lgN,lgC]=LEAGUE(S.elo),dn=today(),defCnt=Object.keys(S.bossDef).filter(k=>S.bossDef[k]).length;
    h+=`<div class="card"><div class="row"><div><h2>${S.clan?`<span class="ctag" style="background:${S.clan.col}">[${S.clan.tag}]</span> `:''}${S.nick}</h2><div class="m mono">LV${L} · XP ${S.xp}/${b} · ★${S.rep} · ${pathTxt}</div></div><span class="badge mono" style="color:${lgC}">${lgN} ${S.elo}</span></div>
    <div class="tbar"><div style="width:${Math.max(2,100*(S.xp-a)/(b-a))}%;background:var(--acc)"></div></div>
    <div class="m mono">Сюжет ${S.storyEp||0}/${STORY_EPISODES.length} · Боссы ${defCnt}/${BOSSES.length} · Авто ${S.cars}/${CARS.length}</div></div>
    <div class="card"><h2>ПОДАРОК ИЛИ КОД ДОСТУПА</h2><div class="row"><input class="text-input" id="code-in" placeholder="Код GFT-... или код доступа"><button class="b on" data-a="code">ВВОД</button></div>${S.adm?`<button class="b crim" data-a="admopen">АДМИН-ПАНЕЛЬ v3</button>`:''}</div>
    <div class="card"><div class="row"><div><h2>БОНУС ДНЯ</h2><div class="m">${S.lb&&S.day===dn?'Получено: '+fmt$(S.lb):'Раз в сутки (растёт с уровнем)'}</div></div><button class="b go" data-a="daily" ${S.day===dn?'disabled':''}>${S.day===dn?'ЗАВТРА':'ЗАБРАТЬ'}</button></div></div>
    <div class="card"><h2>ЗАДАНИЯ</h2>${MIS.map((x,k)=>{const v=Math.min(S[x[1]]||0,x[2]),ok=v>=x[2]&&!S.qc[k];return`<div class="row"><span class="m">${x[0]} (${v}/${x[2]})</span><button class="b ${ok?'go':''}" style="padding:5px 8px;font-size:10px" data-a="claim" data-v="${k}" ${ok?'':'disabled'}>${S.qc[k]?'✓':fmt$(x[3])}</button></div>`}).join('')}</div>`;
  }

  if(RT.sheet==='settings'){
    const hasGl=window.NDShaders?.isSupported();
    h+=`<div class="card"><h2>ГРАФИКА И ШЕЙДЕРЫ</h2>
    <div class="m">Свет фар, неон и дождь (${hasGl?'WebGL':'2D'}). Размытие отключено для чёткой картинки.</div>
    <div class="pills">
      <button class="b ${!S.set.lowQ?'on':''}" data-a="setlowq" data-v="0">ЧЁТКИЙ HD (60 FPS)</button>
      <button class="b ${S.set.lowQ?'on':''}" data-a="setlowq" data-v="1">УПРОЩЁННАЯ</button>
    </div></div>
    <div class="card"><h2>УПРАВЛЕНИЕ В ГОРОДЕ</h2>
    <div class="pills"><button class="b ${S.set.ctl==='btn'?'on':''}" data-a="setctl" data-v="btn">КНОПКИ ◀ ▶ + ПЕДАЛИ</button><button class="b ${S.set.ctl==='joy'?'on':''}" data-a="setctl" data-v="joy">ДЖОЙСТИК</button></div>
    <div class="row"><span>Прозрачность кнопок</span><b class="mono">${S.set.al.toFixed(1)}</b></div><input type="range" id="sa" min=".35" max=".95" step=".05" value="${S.set.al}" style="width:100%;accent-color:#d99a38">
    <button class="b ${S.set.flip?'on':''}" data-a="flip">ЛЕВША (поменять стороны)</button></div>
    <div class="card"><h2>ЗВУК И ВИБРАЦИЯ</h2>
    <div class="row"><span>Звук моторов и шин</span><button class="b ${S.set.snd?'on':''}" data-a="set" data-f="snd" data-v="${S.set.snd?0:1}">${S.set.snd?'ВКЛ':'ВЫКЛ'}</button></div>
    <div class="row"><span>Громкость</span><b class="mono">${S.set.vol.toFixed(1)}</b></div><input type="range" id="sv" min="0" max="1" step=".1" value="${S.set.vol}" style="width:100%;accent-color:#d99a38">
    <div class="row"><span>Вибрация</span><button class="b ${S.set.vib?'on':''}" data-a="set" data-f="vib" data-v="${S.set.vib?0:1}">${S.set.vib?'ВКЛ':'ВЫКЛ'}</button></div></div>
    <div class="card"><h2>СЕРВЕР ОНЛАЙН (RENDER)</h2>
    <div class="row"><input class="text-input" id="ws-url" value="${window.NDOnline.getServerUrl()}" placeholder="wss://drag-racing-tma.onrender.com"><button class="b on" data-a="savews">ПОДКЛ.</button></div></div>
    <div class="card"><button class="b crim" data-a="reset">СБРОС ПРОГРЕССА</button></div>`;
  }

  body.innerHTML=h;
}

const act={
  btab:e=>{RT.bossTab=+e.dataset.v},bfilt:e=>{RT.bossFilter=e.dataset.v},
  openboss:e=>openBossModal(e.dataset.v),openep:e=>openStoryEpisode(+e.dataset.v),
  gtab:e=>{RT.garTab=+e.dataset.v},tsub:e=>{RT.tunSub=+e.dataset.v},ssub:e=>{RT.styleSub=+e.dataset.v},
  shsub:e=>{RT.shopSub=+e.dataset.v},clsub:e=>{RT.clanSub=+e.dataset.v},
  gocity:()=>window.NDR?.enterCity(RT.cityLoc||0),
  prev:()=>{S.cur=ORD[(ORD.indexOf(S.cur)+ORD.length-1)%ORD.length];RT.garYaw=0;RT.stkSel=-1},
  next:()=>{S.cur=ORD[(ORD.indexOf(S.cur)+1)%ORD.length];RT.garYaw=0;RT.stkSel=-1},
  buy:()=>{const c=CARS[S.cur];if(S.cash>=c.pr&&lvl()>=reqLvl(c)){S.cash-=c.pr;S.o[S.cur]=1;S.b++}},
  fixtire:()=>{const i=S.cur,q=st(i),fee=tireCost(i);if(S.o[i]&&q.tire<99&&S.cash>=fee){S.cash-=fee;q.tire=100;window.NDAudio?.beep(780,.1);say('НОВАЯ РЕЗИНА 100%!',1.1)}},
  up:e=>{const k=+e.dataset.v,u=st(S.cur).u,cs=upCost(S.cur,k,u[k]||0);if(S.cash>=cs&&(u[k]||0)<5){S.cash-=cs;u[k]=(u[k]||0)+1;S.u++}},
  usep:e=>{const id=+e.dataset.v,idx=S.inv.findIndex(p=>p.id===id);if(idx<0)return;const p=S.inv[idx],u=st(S.cur).u;if((u[p.u]||0)>=5)return;u[p.u]=Math.min(5,(u[p.u]||0)+RAR[p.tier][2]);S.inv.splice(idx,1);S.u++;window.NDAudio?.beep(880,.12)},
  sellp:e=>{const id=+e.dataset.v,idx=S.inv.findIndex(p=>p.id===id);if(idx<0)return;S.cash+=S.inv[idx].sell;S.inv.splice(idx,1)},
  copen:e=>openCase(+e.dataset.v,false),copenf:e=>openCase(+e.dataset.v,true),
  kppreset:()=>{const c=CARS[S.cur],q=st(S.cur);q.gr=(GEAR_SETS[c.g]||GEAR_SETS[5]).slice(1);q.fd=c.g<=4?4.1:(c.g>=7?3.45:3.85);say('КПП СБРОШЕНА',.8)},
  psave:e=>{const sl=+e.dataset.v,q=st(S.cur);q.presets[sl]={fd:q.fd,gr:[...q.gr],rideH:q.rideH,suspStiff:q.suspStiff};say('СЕТ #'+(sl+1)+' СОХРАНЁН',1)},
  pload:e=>{const sl=+e.dataset.v,q=st(S.cur),pv=q.presets[sl];if(!pv)return;q.fd=pv.fd;q.gr=[...pv.gr];q.rideH=pv.rideH;q.suspStiff=pv.suspStiff;say('СЕТ #'+(sl+1)+' ЗАГРУЖЕН',1)},
  rimsel:e=>{if(!S.o[S.cur]){say('СНАЧАЛА КУПИ АВТО',1);return}const q=st(S.cur),v=+e.dataset.v,key='rim_'+v;if(v>0&&!q.ownExt[key]){if(S.cash<RIM_PRICE){say('НУЖНО '+fmt$(RIM_PRICE),1);return}S.cash-=RIM_PRICE;q.ownExt[key]=1}q.ext.rim=v;window.NDR?.clearSpr()},
  sty:e=>{if(!S.o[S.cur])return;const q=st(S.cur),v=+e.dataset.v;if(!q.ownCol[v]){if(S.cash<COL_PRICE){say('НУЖНО '+fmt$(COL_PRICE),1);return}S.cash-=COL_PRICE;q.ownCol[v]=1}q.c=v;window.NDR?.clearSpr()},
  ext:e=>{if(!S.o[S.cur])return;const q=st(S.cur),f=e.dataset.f,v=+e.dataset.v,key=f+'_'+v,def=EXT_OPTS.find(x=>x[0]===f),pr=def?def[3][v]:0;if(v>0&&!q.ownExt[key]){if(S.cash<pr){say('НУЖНО '+fmt$(pr),1);return}S.cash-=pr;q.ownExt[key]=1}q.ext[f]=v;window.NDR?.clearSpr()},
  plst:e=>{if(!S.o[S.cur])return;const pl=st(S.cur).plate,v=+e.dataset.v,pr=PLATE_STYLES[v][1];if(!pl.own[v]){if(S.cash<pr){say('НУЖНО '+fmt$(pr),1);return}S.cash-=pr;pl.own[v]=1}pl.style=v},
  plrand:()=>{if(!S.o[S.cur]||S.cash<500){say('НУЖНО $500',1);return}S.cash-=500;const pl=st(S.cur).plate,np=genPlate(Math.random()*9999);pl.txt=np.txt;pl.reg=np.reg;if(!pl.style)pl.style=1},
  plbuy:()=>{if(!S.o[S.cur])return;const txt=($('#pl-txt')?.value||'').toUpperCase().replace(/[^A-ZА-Я0-9]/g,'').slice(0,6),reg=($('#pl-reg')?.value||'77').replace(/\D/g,'').slice(0,3)||'77';if(txt.length<3)return;const fee=isVipPlate(txt)?35000:3500;if(S.cash<fee){say('НУЖНО '+fmt$(fee),1.2);return}S.cash-=fee;const pl=st(S.cur).plate;pl.txt=txt;pl.reg=reg;if(!pl.style)pl.style=1;say('НОМЕР ОФОРМЛЕН!',1.2)},
  stkcat:e=>{RT.stkCat=e.dataset.v},stksel:e=>{RT.stkSel=+e.dataset.v},
  stkadd:e=>{if(!S.o[S.cur]){say('СНАЧАЛА КУПИ АВТО',1);return}const id=e.dataset.v,it=window.NDStickers.BY_ID[id];if(!it)return;const q=st(S.cur);if(q.stickers.length>=10){say('МАКС 10 СЛОЁВ',1);return}if(!S.ownStickers[id]){if(S.cash<it.pr){say('НУЖНО '+fmt$(it.pr),1);return}S.cash-=it.pr;S.ownStickers[id]=1}q.stickers.push({id,x:.5,y:.56,sc:1.0,rot:0,fx:0,fy:0,col:it.col,op:.95});RT.stkSel=q.stickers.length-1;window.NDR?.clearSpr()},
  stkcol:e=>{const ly=st(S.cur).stickers[RT.stkSel];if(!ly)return;ly.col=e.dataset.v;window.NDR?.clearSpr()},
  stkfx:()=>{const ly=st(S.cur).stickers[RT.stkSel];if(!ly)return;ly.fx=ly.fx?0:1;window.NDR?.clearSpr()},
  stkfy:()=>{const ly=st(S.cur).stickers[RT.stkSel];if(!ly)return;ly.fy=ly.fy?0:1;window.NDR?.clearSpr()},
  stkdup:()=>{const q=st(S.cur),ly=q.stickers[RT.stkSel];if(!ly||q.stickers.length>=10)return;q.stickers.push({...ly,x:Math.min(.9,ly.x+.06)});RT.stkSel=q.stickers.length-1;window.NDR?.clearSpr()},
  stkdel:()=>{const q=st(S.cur);if(RT.stkSel<0)return;q.stickers.splice(RT.stkSel,1);RT.stkSel=Math.min(RT.stkSel,q.stickers.length-1);window.NDR?.clearSpr()},
  stkclear:()=>{st(S.cur).stickers=[];RT.stkSel=-1;window.NDR?.clearSpr()},
  stksave:e=>{const sl=+e.dataset.v;S.stickerPresets[sl]=st(S.cur).stickers.map(x=>({...x}));say('ЛИВРЕЯ СОХРАНЕНА',1)},
  stkload:e=>{const sl=+e.dataset.v,sp=S.stickerPresets[sl];if(!sp)return;st(S.cur).stickers=sp.map(x=>({...x}));RT.stkSel=sp.length-1;window.NDR?.clearSpr();say('ЛИВРЕЯ ЗАГРУЖЕНА',1)},
  clcol:e=>{RT.clCol=+e.dataset.v},
  clcreate:()=>{if(S.cash<5000)return;const tag=($('#cl-tag')?.value||'').toUpperCase().replace(/[^A-ZА-Я0-9]/g,'').slice(0,4),name=($('#cl-name')?.value||'').trim().slice(0,18);if(tag.length<2||name.length<3)return;S.cash-=5000;const col=CLAN_COLS[RT.clCol||0];S.clan={tag,name,col,lvl:1,bank:0,rep:0,myRole:'leader',members:[],requests:[]};window.NDOnline.clanAction('create',{tag,name,col,open:true});say(`КЛАН [${tag}] СОЗДАН!`,1.4)},
  cljoin:e=>{const tag=e.dataset.v,all=[...(window.NDOnline.state.serverClans||[]),...PRESET_CLANS],pc=all.find(x=>x.tag===tag);if(!pc)return;window.NDOnline.clanAction('join',{tag});S.clan={...pc,myRole:'member',members:[...(pc.members||[])],requests:[]};say(`ТЫ В КЛАНЕ [${tag}]!`,1.3)},
  cldon:()=>{if(!S.clan||S.cash<2500)return;S.cash-=2500;S.clan.bank+=2500;S.rep+=8;window.NDOnline.clanAction('donate',{amt:2500})},
  clup:()=>{if(!S.clan||S.clan.lvl>=5)return;const fee=S.clan.lvl*25000;if(S.clan.bank<fee)return;S.clan.bank-=fee;S.clan.lvl++},
  clsend:()=>{const inp=$('#cl-msg'),txt=(inp?.value||'').trim();if(!txt)return;window.NDOnline.sendClanChat(txt);inp.value=''},
  clach:e=>{const k=+e.dataset.v,a2=CLAN_ACH[k];if(!a2||S.clanAch[k])return;S.clanAch[k]=1;S.cash+=a2[4]},
  clleave:()=>{if(confirm('Покинуть клан?')){S.clan=null;window.NDOnline.clanAction('leave')}},
  mmfind:()=>window.NDOnline.joinMatchmaking({dist:S.opt.d,wet:S.opt.wet}),
  mmcancel:()=>window.NDOnline.leaveMatchmaking(),
  chal:e=>window.NDOnline.challengePlayer(e.dataset.v,{dk:0,dist:S.opt.d,wet:S.opt.wet}),
  acceptord:e=>{const o=ORDER_POOL.find(x=>x.id===e.dataset.v);if(o)window.NDR?.startCityJob(o)},
  race:()=>startRace(null,null),
  again:()=>{const R=RT.R;if(R.online){openSheet('online');window.NDOnline.joinMatchmaking({dist:S.opt.d,wet:S.opt.wet});return}startRace(R.boss,R.rv)},
  storypost:()=>{const epIdx=RT.res?.storyEp;RT.storyDlg={epIdx,phase:'post',si:0,won:!!RT.res?.win,paid:RT.res?.pr};openSheet('map');renderStoryDialog()},
  cf:e=>{S.cf=e.dataset.v},set:e=>{S.set[e.dataset.f]=+e.dataset.v;window.NDAudio?.setConfig(S.set.snd,S.set.vol)},setctl:e=>{S.set.ctl=e.dataset.v},
  setlowq:e=>{S.set.lowQ=+e.dataset.v;applyGraphicsMode();say(S.set.lowQ?'УПРОЩЁННАЯ ГРАФИКА':'ЧЁТКИЙ HD ВКЛ',1.3)},
  shopbuy:e=>{const ii=+e.dataset.v,cc=CARS[ii];if(S.o[ii]){S.cur=ii;openSheet('garage')}else if(S.cash>=cc.pr&&lvl()>=reqLvl(cc)){S.cash-=cc.pr;S.o[ii]=1;S.b++;S.cur=ii;openSheet('garage')}},
  flip:()=>{S.set.flip=S.set.flip?0:1;document.body.classList.toggle('flip',!!S.set.flip)},
  opt:e=>{S.opt[e.dataset.f]=+e.dataset.v},dyno:()=>{RT.dy.run=true;RT.dy.p=0;RT.dy.flame=0;window.NDAudio?.init()},
  sell:()=>{const i=S.cur;if(Object.keys(S.o).length>1&&S.o[i]&&CARS[i].pr>0){S.cash+=Math.round(CARS[i].pr*.55);delete S.o[i];delete S.st[i];S.cur=+Object.keys(S.o)[0]}},
  daily:()=>{const dn=today();if(S.day!==dn){S.day=dn;const base=[4500,8000,14000,24000,45000][Math.floor(Math.random()*5)];S.lb=base*Math.max(1,Math.floor(lvl()/2));S.cash+=S.lb}},
  claim:e=>{const k=+e.dataset.v,x=MIS[k];if((S[x[1]]||0)>=x[2]&&!S.qc[k]){S.qc[k]=1;S.cash+=x[3]}},
  exit:()=>{RT.R=null;RT.res=null;openSheet('map')},
  savews:()=>{window.NDOnline.setServerUrl($('#ws-url')?.value||'');say('СЕРВЕР СОХРАНЁН',1.3)},
  code:()=>{const raw=($('#code-in')?.value||'').trim(),up=raw.toUpperCase();if(up===ADMIN_CODE){S.adm=1;save();openAdminPanel();return}if(raw.startsWith('GFT-')){const g=window.NDOnline.decodeGift(raw);if(g)applyGiftPayload(g,false);else say('НЕВЕРНЫЙ КОД',1.3);return}say('НЕВЕРНЫЙ КОД',1.2)},
  admopen:()=>openAdminPanel(),
  reset:()=>{if(confirm('Сбросить прогресс и начать с нуля?')){localStorage.removeItem(KEY);location.reload()}}
};

const onPanelClick=e=>{
  const cr=e.target.closest('[data-chrep]');if(cr){window.NDOnline.respondChallenge(cr.dataset.cid,cr.dataset.chrep==='1');ui();return}
  const b=e.target.closest('[data-a]');if(!b||b.disabled)return;
  window.NDAudio?.init();act[b.dataset.a]?.(b);save();ui();
};
$('#sheetBody').addEventListener('click',onPanelClick);
$('#racePanel').addEventListener('click',onPanelClick);

$('#sheetBody').addEventListener('input',e=>{
  const t=e.target;
  if(t.id==='fd'){st(S.cur).fd=+t.value;save();t.previousElementSibling.lastChild.textContent=(+t.value).toFixed(2)}
  if(t.dataset.gi!=null){st(S.cur).gr[+t.dataset.gi]=+t.value;t.nextElementSibling.textContent=(+t.value).toFixed(2);save()}
  if(t.id==='rideh'){const v=+t.value;st(S.cur).rideH=v;$('#rideh-v').textContent=(v>0?'-':(v<0?'+':'')))+Math.abs(v)*5+' мм';save()}
  if(t.id==='stiff'){const v=+t.value;st(S.cur).suspStiff=v;$('#stiff-v').textContent=v+'/10';save()}
  if(t.dataset.sk){const ly=st(S.cur).stickers[RT.stkSel];if(ly){ly[t.dataset.sk]=+t.value;window.NDR?.clearSpr();save()}}
  if(t.id==='sv'){S.set.vol=+t.value;window.NDAudio?.setConfig(S.set.snd,S.set.vol);t.previousElementSibling.lastChild.textContent=S.set.vol.toFixed(1);save()}
  if(t.id==='sa'){S.set.al=+t.value;document.documentElement.style.setProperty('--al',S.set.al);t.previousElementSibling.lastChild.textContent=S.set.al.toFixed(1);save()}
  if(t.id==='cl-search'){RT.clanSearch=t.value;ui()}
});

$('#poiCard').addEventListener('click',e=>{
  const b=e.target.closest('[data-poi]');if(!b||b.disabled)return;
  const k=b.dataset.poi;window.NDAudio?.init();$('#poiCard').classList.add('hidden');document.body.classList.remove('poi-open');
  if(k==='close'){window.NDMap?.clearSelection();return}
  if(k==='garage')openSheet('garage');
  else if(k==='shop')openSheet('shop');
  else if(k==='online')openSheet('online');
  else if(k==='story')openStoryEpisode(+b.dataset.ep);
  else if(k==='boss')openBossModal(b.dataset.bid);
  else if(k==='chal')window.NDOnline.challengePlayer(b.dataset.pid,{dk:+b.dataset.dk||0,dist:S.opt.d,wet:S.opt.wet});
  else if(k==='order'){const o=ORDER_POOL.find(x=>x.id===b.dataset.oid);if(o)window.NDR?.startCityJob(o)}
  else if(k==='city')window.NDR?.enterCity(+b.dataset.dk);
  else if(k==='race'){const dk=+b.dataset.dk,d=DIST[dk],s=stats(S.cur),f=.9+Math.random()*.11,ci=pickFairCar(s.pi*f);startRace(null,{name:'Заезд · '+d.n,car:ci,hp:Math.max(68,Math.round((s.pi*f*CARS[ci].w)/1000)),prize:streetBasePrize(dk),dist:d.dist,wet:d.wet,dk})}
});

$('#dlg').addEventListener('click',e=>{
  const el=$('#dlg');
  if(e.target.closest('[data-dl="close"]')){el.classList.add('hidden');return}
  const sd=e.target.closest('[data-sdlg]');
  if(sd&&RT.storyDlg){
    const a=sd.dataset.sdlg,ep=STORY_EPISODES[RT.storyDlg.epIdx];window.NDAudio?.beep(540,.03);
    if(a==='next'){RT.storyDlg.si++;renderStoryDialog()}
    else if(a==='close'){el.classList.add('hidden');RT.storyDlg=null}
    else if(a==='pick'){
      const ch=ep.choices[+sd.dataset.v];
      if(ch.fee&&S.cash<ch.fee){say('НУЖНО '+fmt$(ch.fee),1.2);return}
      if(ch.fee)S.cash-=ch.fee;
      if(ch.align)S.align=(S.align||0)+ch.align;
      if(ep.id===0)S.cur=27;
      save();el.classList.add('hidden');
      startRace(null,{...ep.race,intro:ep.id===0?1:0,storyEp:ep.id,hp:Math.round(ep.race.hp*(ch.hpMul||1)),prize:Math.round(ep.pay*(ch.payMul||1))});
    }else if(a==='done'){
      el.classList.add('hidden');
      if(ep.id===0){
        S.o[27]=1;S.cur=27;S.cash=Math.max(S.cash,5500);
        if(!S.intro){S.cases[0]=(S.cases[0]||0)+1;S.intro=1;S.storyEp=Math.max(S.storyEp||0,1)}
        save();window.NDMap?.refreshPOIs();
      }
      RT.storyDlg=null;openSheet('map');
    }
    return;
  }
  const bd=e.target.closest('[data-bdlg]');
  if(bd&&!bd.disabled){
    el.classList.add('hidden');
    if(bd.dataset.bdlg==='loc'){openSheet('map');window.NDMap?.focusDistrict(+bd.dataset.dk,1.2)}
    else{const bObj=BOSSES.find(x=>x.id===bd.dataset.bid);if(bObj)startRace(bObj,null)}
    return;
  }
  const ab=e.target.closest('[data-adm]');
  if(ab){
    const k=ab.dataset.adm;window.NDAudio?.beep(720,.04);
    if(k==='close'){el.classList.add('hidden');ui();return}
    if(k==='t0'||k==='t1'){admTab=k==='t1'?1:0;openAdminPanel();return}
    if(k==='mkcode'||k==='sendlive'){
      const to=($('#gf-to')?.value||'').trim(),t=$('#gf-type')?.value||'cash';
      let v=parseInt($('#gf-val')?.value||0,10)||0;
      if(t==='car')v=Math.max(0,Math.min(CARS.length-1,v-1));if(t==='case')v=Math.max(0,Math.min(4,v));
      const g={id:'g'+Date.now().toString(36)+Math.floor(Math.random()*99),to,t,v};
      if(k==='sendlive'){const via=window.NDOnline.sendAdminGift(to,g);if(via==='code'){lastGiftCode=window.NDOnline.encodeGift(g);say('ОФФЛАЙН — СОЗДАН КОД',1.4)}else say('ОТПРАВЛЕНО В СЕТЬ!',1.4)}
      else{lastGiftCode=window.NDOnline.encodeGift(g);say('КОД СОЗДАН!',1.2)}
      openAdminPanel();return;
    }
    if(k==='copyg'&&lastGiftCode){try{navigator.clipboard.writeText(lastGiftCode);say('СКОПИРОВАНО!',1.2)}catch{}return}
    if(k==='addc')S.cash+=Math.max(0,parseInt($('#adm-val')?.value||0,10)||0);
    if(k==='c100k')S.cash+=100000;if(k==='c1m')S.cash+=1000000;if(k==='c10m')S.cash+=10000000;if(k==='c100m')S.cash+=100000000;
    if(k==='xp')S.xp+=2000;if(k==='rep'){S.rep+=200;S.elo+=200}
    if(k==='cases'){for(let i=0;i<5;i++)S.cases[i]=(S.cases[i]||0)+3}
    if(k==='maxcar'){const q=st(S.cur);q.u=[5,5,5,5,5,5,5,5];q.tire=100;S.o[S.cur]=1}
    if(k==='allcars'){for(let i=0;i<CARS.length;i++)S.o[i]=1}
    if(k==='vippl'){const pl=st(S.cur).plate;pl.txt='А777АА';pl.reg='777';pl.style=3;pl.own={0:1,1:1,2:1,3:1,4:1,5:1};window.NDR?.clearSpr()}
    save();window.NDMap?.refreshPOIs();openAdminPanel();ui();
  }
});

$('#nav').addEventListener('click',e=>{
  const b=e.target.closest('button');if(!b)return;
  window.NDAudio?.init();window.NDAudio?.beep(520,.025);
  const sh=b.dataset.sh;openSheet(sh===RT.sheet&&sh!=='map'?'map':sh);
});
$('#sheetClose').onclick=()=>openSheet('map');
$('#topProf').onclick=()=>openSheet('profile');
$('#topCash').onclick=()=>openSheet('shop');
$('#btnOnlTop').onclick=()=>openSheet('online');
$('#btnSetTop').onclick=()=>openSheet('settings');
$('#qStory').onclick=()=>{
  window.NDAudio?.init();
  const epN=S.storyEp||0;
  if(epN<STORY_EPISODES.length){
    const ep=STORY_EPISODES[epN];
    if(S.rep>=ep.reqRep)openStoryEpisode(epN);
    else{RT.bossTab=0;openSheet('bosses');say('НУЖНО ★'+ep.reqRep+' РЕП',1.3)}
  }else{RT.bossTab=1;openSheet('bosses')}
};
$('#qRace').onclick=()=>{window.NDAudio?.init();if(S.o[S.cur])startRace(null,null);else openStoryEpisode(0)};
$('#qCity').onclick=()=>{window.NDAudio?.init();if(S.o[S.cur])window.NDR?.enterCity(RT.cityLoc||0);else openStoryEpisode(0)};

$('#mapFilters').addEventListener('click',e=>{
  const b=e.target.closest('[data-mf]');if(!b)return;
  document.querySelectorAll('#mapFilters .fbtn').forEach(x=>x.classList.toggle('on',x===b));
  window.NDMap?.setFilter(b.dataset.mf);
});
$('#zIn').onclick=()=>window.NDMap?.zoomBy(1.22);
$('#zOut').onclick=()=>window.NDMap?.zoomBy(0.82);
$('#zHome').onclick=()=>window.NDMap?.resetView();

$('#bMapRet').onclick=()=>window.NDR?.exitCity();
$('#bX').onclick=()=>window.NDR?.exitCity();
$('#bOrdCity').onclick=()=>{window.NDR?.exitCity();openSheet('orders')};
$('#bGarCity').onclick=()=>{window.NDR?.exitCity();openSheet('garage')};
$('#bT').onclick=()=>{S.cityTod=((S.cityTod||0)+1)%5;save();say('СВЕТ: '+TOD_NAMES[S.cityTod],1.3)};
$('#bCtl').onclick=()=>{S.set.ctl=S.set.ctl==='btn'?'joy':'btn';document.body.classList.toggle('btnctl',S.set.ctl==='btn');save();say(S.set.ctl==='btn'?'КНОПКИ ◀ ▶ + ПЕДАЛИ':'ДЖОЙСТИК',1.4)};

const hold=(k,on)=>{
  const R=RT.R;if(!R||R.ph==='finish')return;window.NDAudio?.init();
  if(k==='gas')R.me.gas=on;
  if(k==='brake')R.me.brkOn=on;
  if(on&&k==='up')shiftUp(R.me,true);
  if(on&&k==='down')shiftDown(R.me,true);
  if(on&&k==='n2o'&&(R.me.nt>0||R.me.infNit)&&R.ph==='go')R.me.nit=!R.me.nit;
};
const PT=new Map();
function relAll(){PT.forEach(v=>v.el.classList.remove('pressed'));PT.clear();if(RT.R){RT.R.me.gas=false;RT.R.me.brkOn=false}if(RT.C){RT.C.brake=false;RT.C.nit=false;RT.C.drf=false;RT.C.gasB=false;RT.C.lt=false;RT.C.rt=false}}
$('#racePanel').addEventListener('pointerdown',e=>{const b=e.target.closest('[data-h]');if(!b)return;e.preventDefault();try{b.setPointerCapture(e.pointerId)}catch{}PT.set(e.pointerId,{k:b.dataset.h,el:b});b.classList.add('pressed');hold(b.dataset.h,true);if(b.dataset.h==='gas')buzz()});
const ptUp=e=>{const v=PT.get(e.pointerId);if(!v)return;PT.delete(e.pointerId);v.el.classList.remove('pressed');if(![...PT.values()].some(x=>x.k===v.k))hold(v.k,false)};
['pointerup','pointercancel','lostpointercapture'].forEach(t=>$('#racePanel').addEventListener(t,ptUp));
addEventListener('blur',relAll);document.addEventListener('visibilitychange',()=>{if(document.hidden)relAll()});
['gesturestart','contextmenu'].forEach(t=>document.addEventListener(t,e=>{if(RT.R||RT.mode==='city')e.preventDefault()}));
addEventListener('keydown',e=>{RT.K[e.code]=1;if(e.repeat)return;if(e.code==='Space')hold('gas',true);if(e.code==='KeyB')hold('brake',true);if(e.code==='ArrowUp'||e.code==='ShiftLeft')hold('up',true);if(e.code==='KeyN')hold('n2o',true);if(e.code==='ArrowDown')hold('down',true)});
addEventListener('keyup',e=>{RT.K[e.code]=0;if(e.code==='Space')hold('gas',false);if(e.code==='KeyB')hold('brake',false)});

window.NDOnline.init({
  getProfile:()=>{const i=S.cur,s=stats(i),q=st(i);return{nick:S.nick,lvl:lvl(),elo:S.elo,car:i,hp:s.hp,w:s.w,col:q.c,ext:q.ext,plate:q.plate,clan:S.clan?.tag||'',clanCol:S.clan?.col||'#465066',loc:RT.cityLoc||0,status:RT.mode}},
  getRaceOpts:()=>({dk:RT.cityLoc||0,dist:S.opt.d,wet:S.opt.wet}),
  onUpdate:()=>{if(RT.sheet==='online'||RT.sheet==='clan')ui()},
  onCloudLoad:cloud=>{
    if(!cloud||typeof cloud!=='object')return;
    const cloudMore=(cloud.xp||0)>(S.xp||0)||(cloud.r||0)>(S.r||0)||Object.keys(cloud.o||{}).length>Object.keys(S.o||{}).length;
    if(cloudMore){
      Object.assign(S,cloud);
      try{localStorage.setItem(KEY,JSON.stringify(S))}catch{}
      window.NDMap?.refreshPOIs();
      say('ПРОГРЕСС ЗАГРУЖЕН ИЗ ОБЛАКА',1.6);ui();
    }
  },
  onLocalQuickMatch:opts=>startQuickOnline(opts),
  onClanChat:()=>{if(RT.sheet==='clan'&&RT.clanSub===1)ui()},
  onClanJoined:cl=>{S.clan={...cl,myRole:cl.leader===window.NDOnline.state.myId?'leader':'member'};save();say(`ТЫ В КЛАНЕ [${cl.tag}]!`,1.5);ui()},
  onChallenge:()=>{window.NDAudio?.beep(880,.12);say('ВХОДЯЩИЙ ВЫЗОВ НА ГОНКУ!',2.2);ui()},
  onRaceStart:({dk,dist,wet,opp})=>{
    $('#dlg').classList.add('hidden');
    startRace(null,{online:1,live:1,name:opp?.nick||'Игрок',clan:opp?.clan||'',clanCol:opp?.clanCol||'#465066',elo:opp?.elo||1000,car:opp?.car??27,hp:opp?.hp||100,oppCol:opp?.col??1,oppExt:opp?.ext,oppPlate:opp?.plate,prize:Math.round(streetBasePrize(dk)*1.65),dist:dist||402,wet:wet?1:0,dk:dk||0});
  },
  onRaceState:s=>{if(!RT.R||!RT.R.live||!s)return;const ai=RT.R.ai;ai.tx=s.x;ai.tv=s.v;ai.rpm=s.rpm;ai.gear=s.g;ai.nit=s.n;ai.brkOn=s.b;ai.pitch=s.pt;ai.bounce=s.bn;if(s.fin&&!RT.R.aiT)RT.R.aiT=s.fin},
  onServerRaceResult:res=>{
    if(!RT.res||!RT.R?.live)return;
    RT.res.win=!!res.win;RT.res.op=res.oppTime||RT.res.op;ui();
  },
  onGift:(g,fromNet)=>applyGiftPayload(g,fromNet),
  onToast:(msg,d)=>say(msg,d)
});

document.documentElement.style.setProperty('--al',S.set.al);
document.body.classList.toggle('flip',!!S.set.flip);
document.body.classList.toggle('btnctl',S.set.ctl==='btn');
window.NDAudio?.setConfig(S.set.snd,S.set.vol);

window.ND={
  $,cv,m,hs,hsl,fmt$,S,save,st,stats,lvl,RT,addPart,say,ui,
  getTimeOfDay,wearTires,tireCost,startRace,streetBasePrize,clanDriftMult,clanCashMult,enterGarage,
  start:()=>{
    window.NDShaders?.init($('#fxCv'));
    applyGraphicsMode();
    try{
      window.NDMap.init($('#mapCv'),{
        getState:()=>S,
        getOnline:()=>window.NDOnline.state,
        onSelectPOI:p=>showPOICard(p),
        onSelectDistrict:(dk,d)=>showDistrictCard(dk,d),
        onSelectPlayer:pl=>showPlayerCard(pl),
        onTapEmpty:()=>{$('#poiCard').classList.add('hidden');document.body.classList.remove('poi-open')}
      });
    }catch{}
    openSheet('map');
    if(!S.intro&&STORY_EPISODES.length)setTimeout(()=>openStoryEpisode(0),180);
    requestAnimationFrame(frame);
  }
};
</script>
<script src="./render.js?v=9"></script>
</body></html>
