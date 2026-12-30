/* tx-17: smoother map when coming back to a tab Chrome put to sleep.
   - The empty-map colour behind tiles matches the map style, so tiles that are still loading
     no longer flash as dark navy blocks (light styles get a light grey; satellite stays dark).
   - Tiles appear without the fade, keep a larger buffer of already-loaded tiles, and only
     refresh once the map stops moving.
   - When the tab becomes visible again, the map is resized once, after the page settles,
     instead of several redraws fighting each other. */
(function(){
  var st = document.createElement('style');
  st.textContent = '#map{background:#e4e2dc !important;transition:background-color .2s}'
    + '#map.tx17-dark{background:#0c1d2b !important}'
    + '.leaflet-fade-anim .leaflet-tile{transition:none !important}'
    + '.leaflet-tile-container,.leaflet-tile{backface-visibility:hidden}';
  document.head.appendChild(st);

  function tune(){
    var m = window.map, el = document.getElementById('map');
    if (!m || !el) return;
    var dark = false;
    m.eachLayer(function(l){
      if (l instanceof L.TileLayer && l.options && !(l.options.zIndex >= 300)){
        l.options.keepBuffer = 6;
        l.options.updateWhenIdle = true;
        if (/World_Imagery|dark_all|xp/.test(l._url || '')) dark = true;
      }
    });
    el.classList.toggle('tx17-dark', dark);
  }
  function ready(){
    if (typeof L === 'undefined' || !window.map) return setTimeout(ready, 300);
    tune();
    window.map.on('layeradd', function(){ setTimeout(tune, 0); });
  }
  ready();

  var t = null;
  document.addEventListener('visibilitychange', function(){
    if (document.visibilityState !== 'visible') return;
    clearTimeout(t);
    t = setTimeout(function(){ if (window.map && map.invalidateSize) map.invalidateSize({ pan:false }); }, 350);
  });
  window.addEventListener('pageshow', function(ev){
    if (ev.persisted && window.map && map.invalidateSize) setTimeout(function(){ map.invalidateSize({ pan:false }); }, 350);
  });
})();
