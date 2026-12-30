/* tx-15: live, free, keyless data on each place card (no API keys, no cost).
   - Weather right now + today's high/low: Open-Meteo
   - Active weather alerts at that spot: National Weather Service (api.weather.gov)
   - Rivers, lakes and creeks: nearest USGS stream gauge reading (water.usgs.gov)
   - Parks, trails, water and beaches: recent wildlife sightings with photos from iNaturalist
   Everything fails quietly: if a service is slow or down, the card looks exactly as before. */
(function(){
  if (typeof window.openPlaceSheet !== 'function' || typeof PLACES === 'undefined') return;
  var cache = {};
  var WX = {0:'Clear',1:'Mostly clear',2:'Partly cloudy',3:'Cloudy',45:'Fog',48:'Fog',51:'Light drizzle',53:'Drizzle',55:'Heavy drizzle',
    61:'Light rain',63:'Rain',65:'Heavy rain',66:'Freezing rain',67:'Freezing rain',71:'Light snow',73:'Snow',75:'Heavy snow',77:'Snow grains',
    80:'Showers',81:'Showers',82:'Heavy showers',85:'Snow showers',86:'Snow showers',95:'Thunderstorms',96:'Thunderstorms, hail',99:'Thunderstorms, hail'};
  function e(s){ return String(s == null ? '' : s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  function get(url, ms){
    var ctl = window.AbortController ? new AbortController() : null;
    var t = setTimeout(function(){ if (ctl) ctl.abort(); }, ms || 6000);
    return fetch(url, ctl ? { signal: ctl.signal } : {})
      .then(function(r){ clearTimeout(t); if (!r.ok) throw new Error(r.status); return r.json(); });
  }
  function once(key, fn){ if (!cache[key]) cache[key] = fn().catch(function(){ return null; }); return cache[key]; }

  function weather(p){
    return once('wx' + p.id, function(){
      return get('https://api.open-meteo.com/v1/forecast?latitude=' + p.lat.toFixed(3) + '&longitude=' + p.lng.toFixed(3)
        + '&current=temperature_2m,weather_code,wind_speed_10m&daily=temperature_2m_max,temperature_2m_min,precipitation_probability_max'
        + '&temperature_unit=fahrenheit&wind_speed_unit=mph&timezone=auto&forecast_days=1');
    });
  }
  function alerts(p){
    return once('al' + p.id, function(){ return get('https://api.weather.gov/alerts/active?point=' + p.lat.toFixed(4) + ',' + p.lng.toFixed(4)); });
  }
  function gauge(p){
    return once('ga' + p.id, function(){
      var d = 0.12, bb = [(p.lng - d).toFixed(4), (p.lat - d).toFixed(4), (p.lng + d).toFixed(4), (p.lat + d).toFixed(4)].join(',');
      return get('https://waterservices.usgs.gov/nwis/iv/?format=json&bBox=' + bb + '&parameterCd=00060,00065&siteStatus=active', 8000);
    });
  }
  function nature(p){
    return once('nt' + p.id, function(){
      return get('https://api.inaturalist.org/v1/observations?lat=' + p.lat.toFixed(4) + '&lng=' + p.lng.toFixed(4)
        + '&radius=3&quality_grade=research&photos=true&per_page=6&order_by=observed_on&license=cc-by,cc-by-nc,cc0', 8000);
    });
  }

  function wxHtml(d){
    if (!d || !d.current) return '';
    var c = d.current, dl = d.daily || {};
    var hi = dl.temperature_2m_max ? Math.round(dl.temperature_2m_max[0]) : null, lo = dl.temperature_2m_min ? Math.round(dl.temperature_2m_min[0]) : null;
    var rain = dl.precipitation_probability_max ? dl.precipitation_probability_max[0] : null;
    return '<div class="tx15-row"><span class="tx15-big">' + Math.round(c.temperature_2m) + '°F</span><span>' + e(WX[c.weather_code] || '')
      + (hi != null ? ' · High ' + hi + '° / Low ' + lo + '°' : '') + (rain != null ? ' · ' + rain + '% rain' : '')
      + ' · Wind ' + Math.round(c.wind_speed_10m) + ' mph</span></div>';
  }
  function alertHtml(d){
    var f = d && d.features ? d.features : [];
    if (!f.length) return '';
    return f.slice(0, 3).map(function(a){
      var pr = a.properties || {};
      return '<div class="tx15-alert"><b>⚠ ' + e(pr.event) + '</b>' + (pr.headline ? '<span>' + e(pr.headline) + '</span>' : '') + '</div>';
    }).join('');
  }
  function gaugeHtml(d){
    var ts = d && d.value && d.value.timeSeries ? d.value.timeSeries : [];
    if (!ts.length) return '';
    var by = {};
    ts.forEach(function(t){
      var site = t.sourceInfo && t.sourceInfo.siteName, code = t.variable && t.variable.variableCode && t.variable.variableCode[0].value;
      var v = t.values && t.values[0] && t.values[0].value && t.values[0].value[0];
      if (!site || !v || v.value === '-999999') return;
      by[site] = by[site] || {}; by[site][code] = v;
    });
    var name = Object.keys(by)[0]; if (!name) return '';
    var s = by[name], parts = [];
    if (s['00060']) parts.push(Number(s['00060'].value).toLocaleString('en-US') + ' cubic ft/sec flowing');
    if (s['00065']) parts.push(Number(s['00065'].value).toFixed(1) + ' ft gauge height');
    var when = (s['00060'] || s['00065']).dateTime;
    var nice = name.toLowerCase().replace(/\b\w/g, function(c){ return c.toUpperCase(); }).replace(/\bTx\b/, 'TX').replace(/\bRv\b/g,'River').replace(/\bCk\b/g,'Creek').replace(/\bLk\b/g,'Lake').replace(/\bNr\b/g,'near').replace(/\bAbv\b/g,'above').replace(/\bBlw\b/g,'below').replace(/\bAt\b/g,'at');
    return '<div class="tx15-row"><span class="tx15-ic">🌊</span><span><b>' + e(nice) + '</b><br>' + e(parts.join(' · '))
      + (when ? ' <small>(' + e(new Date(when).toLocaleString('en-US', { month:'short', day:'numeric', hour:'numeric', minute:'2-digit' })) + ')</small>' : '') + '</span></div>';
  }
  function natureHtml(d){
    var r = d && d.results ? d.results : [];
    r = r.filter(function(o){ return o.photos && o.photos[0] && o.taxon; });
    if (!r.length) return '';
    return '<div class="tx15-sub">Spotted nearby recently</div><div class="tx15-nat">' + r.slice(0, 6).map(function(o){
      var ph = o.photos[0], url = (ph.url || '').replace('square', 'small');
      var nm = o.taxon.preferred_common_name || o.taxon.name;
      return '<a href="https://www.inaturalist.org/observations/' + o.id + '" target="_blank" rel="noopener" title="' + e(nm) + ' — ' + e(ph.attribution || '') + '">'
        + '<img loading="lazy" alt="' + e(nm) + '" src="' + e(url) + '"><span>' + e(nm) + '</span></a>';
    }).join('') + '</div><div class="tx15-credit">Wildlife photos and IDs from iNaturalist observers (Creative Commons).</div>';
  }

  var base = window.openPlaceSheet;
  window.openPlaceSheet = function(id){
    base.apply(this, arguments);
    try {
      var p = PLACES[id], body = document.getElementById('sheet-body');
      if (!p || !body || typeof p.lat !== 'number' || p.cat === 'out') return;
      var box = document.createElement('div');
      box.className = 'tx15'; box.setAttribute('data-id', id);
      box.innerHTML = '<div class="tx15-head">Right now</div><div class="tx15-wx"><span class="tx15-wait">Checking conditions…</span></div><div class="tx15-al"></div><div class="tx15-ga"></div><div class="tx15-nt"></div>'
        + '<div class="tx15-credit">Weather: Open-Meteo · Alerts: National Weather Service · Water: USGS</div>';
      var anchor = body.querySelector('.photos-toggle');
      if (anchor) body.insertBefore(box, anchor); else body.appendChild(box);
      function live(){ return box.isConnected && box.getAttribute('data-id') == String(selectedId); }
      weather(p).then(function(d){ if (!live()) return; var h = wxHtml(d); var w = box.querySelector('.tx15-wx'); if (h) w.innerHTML = h; else w.remove(); });
      alerts(p).then(function(d){ if (live()) box.querySelector('.tx15-al').innerHTML = alertHtml(d); });
      if (p.cat === 'water' || p.cat === 'parks') gauge(p).then(function(d){ if (live()) box.querySelector('.tx15-ga').innerHTML = gaugeHtml(d); });
      if (p.cat === 'parks' || p.cat === 'water' || p.cat === 'beach') nature(p).then(function(d){ if (live()) box.querySelector('.tx15-nt').innerHTML = natureHtml(d); });
    } catch (err) {}
  };
})();
