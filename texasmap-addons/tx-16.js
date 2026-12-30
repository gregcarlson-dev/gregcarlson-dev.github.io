/* tx-16: affiliate link slots on place cards. OFF until Greg pastes his own IDs below.
   With every ID empty this file does nothing at all. Each link is labelled "affiliate link" (FTC rule). */
(function(){
  var AFF = {
    amazonTag: '',        // Amazon Associates tag, e.g. "yourtag-20"
    bookingAid: '',       // Booking.com affiliate ID (or swap in another travel network's link below)
    reiLink: ''           // Optional: full tracking link prefix for an outdoor-gear network
  };
  if (!AFF.amazonTag && !AFF.bookingAid && !AFF.reiLink) return;
  if (typeof window.openPlaceSheet !== 'function' || typeof PLACES === 'undefined') return;
  var GEAR = { water:'fishing gear', beach:'beach gear', parks:'hiking gear', stretch:'camping gear', out:'road trip gear' };
  var STAY = { towns:1, college:1, water:1, beach:1, parks:1, stretch:1, history:1, fun:1, stops:1 };
  function e(s){ return String(s).replace(/[&<>"']/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;',"'":'&#39;'}[c]; }); }
  var base = window.openPlaceSheet;
  window.openPlaceSheet = function(id){
    base.apply(this, arguments);
    try {
      var p = PLACES[id], body = document.getElementById('sheet-body'); if (!p || !body) return;
      var links = [];
      if (AFF.bookingAid && STAY[p.cat]) links.push('<a target="_blank" rel="sponsored noopener" href="https://www.booking.com/searchresults.html?aid=' + encodeURIComponent(AFF.bookingAid)
        + '&latitude=' + p.lat.toFixed(4) + '&longitude=' + p.lng.toFixed(4) + '&radius=15">🏨 Places to stay nearby</a>');
      var gear = GEAR[p.cat];
      if (gear && AFF.reiLink) links.push('<a target="_blank" rel="sponsored noopener" href="' + e(AFF.reiLink) + encodeURIComponent(gear) + '">🎒 ' + e(gear.charAt(0).toUpperCase() + gear.slice(1)) + '</a>');
      else if (gear && AFF.amazonTag) links.push('<a target="_blank" rel="sponsored noopener" href="https://www.amazon.com/s?k=' + encodeURIComponent(gear) + '&tag=' + encodeURIComponent(AFF.amazonTag) + '">🎒 ' + e(gear.charAt(0).toUpperCase() + gear.slice(1)) + '</a>');
      if (!links.length) return;
      var box = document.createElement('div');
      box.className = 'tx16';
      box.innerHTML = links.join('') + '<small>Affiliate links: The Texas Map may earn a small commission, at no extra cost to you.</small>';
      var act = body.querySelector('.spot-actions');
      if (act && act.parentNode) act.parentNode.insertBefore(box, act.nextSibling); else body.appendChild(box);
    } catch (err) {}
  };
  var st = document.createElement('style');
  st.textContent = '.tx16{display:flex;flex-wrap:wrap;gap:8px;margin:10px 0}.tx16 a{padding:7px 12px;border-radius:999px;border:1px solid rgba(255,197,49,.5);text-decoration:none;font-weight:700;font-size:13px;color:inherit}.tx16 small{flex-basis:100%;font-size:11px;opacity:.7}';
  document.head.appendChild(st);
})();
