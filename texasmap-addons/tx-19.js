/* tx-19: first-five-seconds upgrade (mobile first, same on desktop).
   - Headline rotates through what the site does: date night, road trip, hidden gem...
   - One chip row that shows every capability; each chip filters the map right away.
   - "Surprise me" drops you on a great random spot.
   - A one-time 3-step tip for first visits. */
(function(){
  var ui = document.querySelector('.m-ui .m-hero'); if (!ui) return;
  var css = document.createElement('style');
  css.textContent = ''
    + '.tx19-rot{display:inline-block;color:#ffc531;transition:opacity .35s,transform .35s}'
    + '.tx19-rot.out{opacity:0;transform:translateY(6px)}'
    + '.m-chips.tx19{display:flex;flex-wrap:nowrap;overflow-x:auto;gap:8px;scrollbar-width:none;-webkit-overflow-scrolling:touch;padding-bottom:2px}'
    + '.m-chips.tx19::-webkit-scrollbar{display:none}'
    + '.m-chips.tx19 button{flex:0 0 auto;white-space:nowrap}'
    + '.m-chips.tx19 .tx19-hide{display:none!important}'
    + '.m-chips.tx19 button.tx19-go{background:#ffc531!important;color:#111!important;border-color:#ffc531!important;font-weight:800}'
    + '@media(min-width:900px){.m-chips.tx19{flex-wrap:wrap;overflow:visible}}'
    + '.tx19-tip{position:fixed;left:12px;right:12px;bottom:calc(76px + env(safe-area-inset-bottom));z-index:1200;max-width:460px;margin:0 auto;'
    + 'background:#141a24;color:#eef2f7;border:1px solid rgba(255,197,49,.55);border-radius:16px;padding:14px 16px;box-shadow:0 12px 30px rgba(0,0,0,.5);font-size:14px;line-height:1.45}'
    + '.tx19-tip b{color:#ffc531}.tx19-tip ol{margin:6px 0 10px 18px;padding:0}.tx19-tip li{margin:2px 0}'
    + '.tx19-tip button{background:#ffc531;color:#111;border:0;border-radius:999px;padding:8px 18px;font-weight:800;font-size:14px;cursor:pointer}'
    + '@media(min-width:1024px){.tx19-tip{left:auto;right:24px;bottom:24px}}';
  document.head.appendChild(css);

  /* 1. rotating headline */
  var h = ui.querySelector('h2');
  var WORDS = ['favorite place', 'date night', 'road trip', 'hidden gem', 'swimming hole', 'estate sale find', 'weekend getaway', 'barbecue joint'];
  if (h && /Find your next favorite place in Texas/.test(h.textContent)){
    h.innerHTML = 'Find your next <span class="tx19-rot">favorite place</span> in Texas';
    var rot = h.querySelector('.tx19-rot'), wi = 0;
    var still = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (!still) setInterval(function(){
      if (document.hidden) return;
      rot.classList.add('out');
      setTimeout(function(){ wi = (wi + 1) % WORDS.length; rot.textContent = WORDS[wi]; rot.classList.remove('out'); }, 350);
    }, 2600);
  }
  var sub = ui.querySelector('p');
  if (sub) sub.textContent = 'Estate sales, date nights, hidden gems, road trips, famous food and this week\u2019s events \u2014 4,200+ Texas places on one free map.';

  /* 2. one chip row for everything */
  var row = ui.querySelector('.m-chips'); if (!row) return;
  var orig = {};
  [].slice.call(row.querySelectorAll('button')).forEach(function(b){ orig[b.textContent.trim().toLowerCase()] = b; b.classList.add('tx19-hide'); });
  function goMap(){
    try { if (typeof switchTab === 'function') switchTab('map'); } catch(e){}
    var m = document.getElementById('map'); if (m) setTimeout(function(){ m.scrollIntoView({ behavior:'smooth', block:'start' }); }, 60);
  }
  function showCats(list){
    try {
      if (typeof visibleCats !== 'undefined' && visibleCats instanceof Set){
        visibleCats.clear(); list.forEach(function(c){ if (CATS[c]) visibleCats.add(c); });
      }
      if (typeof renderAll === 'function') renderAll();
    } catch(e){}
    goMap();
  }
  function findMe(){
    var f = document.getElementById('btn-findme');
    if (f && navigator.geolocation){ f.click(); goMap(); } else if (orig['near me']) orig['near me'].click();
  }
  function surprise(){
    var pool = PLACES.filter(function(p){ return /^(gems|water|parks|stops|history|beach|fun)$/.test(p.cat); });
    if (!pool.length) return;
    var p = pool[Math.floor(Math.random() * pool.length)];
    try { if (typeof visibleCats !== 'undefined' && visibleCats instanceof Set && !visibleCats.has(p.cat)){ visibleCats.add(p.cat); renderAll(); } } catch(e){}
    if (typeof showOnMap === 'function') showOnMap(p.id);
  }
  var CHIPS = [
    ['\uD83D\uDCCD What\u2019s near me', 'near me', 'tx19-go'],
    ['\uD83C\uDFB2 Surprise me', surprise],
    ['\uD83D\uDCC5 This week', 'this week'],
    ['\uD83C\uDFF7\uFE0F Estate sales', 'estate sales'],
    ['\uD83D\uDC95 Date night', ['fun', 'gems', 'history']],
    ['\uD83D\uDC8E Hidden gems', ['gems', 'stretch']],
    ['\uD83D\uDE97 Road trips', ['stops', 'stretch', 'out']],
    ['\uD83C\uDF54 Food', 'food']
  ];
  CHIPS.forEach(function(c){
    var act = c[1];
    if (typeof act === 'string' && !orig[act]) return;
    var b = document.createElement('button'); b.type = 'button'; b.textContent = c[0]; if (c[2]) b.className = c[2];
    b.addEventListener('click', function(){
      if (typeof act === 'function') act();
      else if (act === 'near me') findMe();
      else if (typeof act === 'string') orig[act].click();
      else showCats(act);
    });
    row.appendChild(b);
  });
  row.classList.add('tx19');

  /* If this browser already allowed location for the site, center on it automatically.
     Otherwise never prompt on load (browsers penalise that); the person taps What's near me. */
  try {
    var saved = localStorage.getItem('txe-mylocation');
    if (!saved && navigator.permissions && orig['near me']) navigator.permissions.query({ name:'geolocation' }).then(function(st){
      if (st.state === 'granted') { var f = document.getElementById('btn-findme'); if (f) f.click(); }
    }).catch(function(){});
  } catch(e){}

  /* 3. one-time tip */
  var KEY = 'txm-tip-seen';
  var seen = false; try { seen = !!localStorage.getItem(KEY); } catch(e){ seen = true; }
  if (!seen) setTimeout(function(){
    var t = document.createElement('div'); t.className = 'tx19-tip'; t.setAttribute('role', 'dialog'); t.setAttribute('aria-label', 'Quick tips');
    t.innerHTML = '<b>New here? Three quick tips</b><ol><li>Tap <b>What\u2019s near me</b> to see what\u2019s around you, or pick any chip up top.</li>'
      + '<li>Tap any pin for photos, directions and today\u2019s weather. Tap \u2665 to save it.</li>'
      + '<li>Been somewhere? Stamp your <b>Texas Passport</b> in Saved.</li></ol><button type="button">Got it</button>';
    t.querySelector('button').addEventListener('click', function(){ try { localStorage.setItem(KEY, '1'); } catch(e){} t.remove(); });
    document.body.appendChild(t);
  }, 1800);
})();
