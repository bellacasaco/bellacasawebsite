/* One page for every customer.
   With no ?t= in the link this is the sample. With ?t=TOKEN it asks the private sheet for that one quote,
   then quietly counts that it was opened and for how long (the footer of the page says so).
   BC.q.api = the web app address from tracking/Code.gs. '' until it is switched on. */
(function () {
  'use strict';
  var BC = window.BC = window.BC || {};
  var MONTHS = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December'];
  var doc = document.documentElement;
  var token = (/[?&]t=([A-Za-z0-9_-]{10,40})(&|$)/.exec(location.search) || [])[1] || '';
  var api = (BC.q && BC.q.api) || '';

  /* the sheet may show a date as 2026-12-19 or as 19/12/2026 */
  function iso(d) {
    var a = /^(\d{4})-(\d{2})-(\d{2})/.exec(d || ''), b = /^(\d{1,2})\/(\d{1,2})\/(\d{4})/.exec(d || '');
    return a ? a[1] + '-' + a[2] + '-' + a[3] : b ? b[3] + '-' + ('0' + b[2]).slice(-2) + '-' + ('0' + b[1]).slice(-2) : '';
  }
  function nice(d) { var m = /^(\d{4})-(\d{2})-(\d{2})/.exec(iso(d)); return m ? (+m[3]) + ' ' + MONTHS[+m[2] - 1] + ' ' + m[1] : ''; }

  function screen(title, text) {
    var v = document.getElementById('gate');
    if (!v) { v = document.createElement('div'); v.id = 'gate'; document.body.appendChild(v); }
    v.innerHTML = '<div><img src="assets/img/logo.png" alt="Bella Casa Co."><h2></h2><p></p><a href="tel:+61451671500">Call 0451 671 500</a></div>';
    v.querySelector('h2').textContent = title;
    v.querySelector('p').textContent = text;
    v.querySelector('a').hidden = !text;
    doc.classList.add('gated');
  }

  function apply(d) {
    var q = BC.q;
    q.sample = false;
    q.name = String(d.name || '').trim() || 'there';
    q.ref = String(d.number || '').trim();
    if (/^\d+$/.test(q.ref)) q.ref = '#' + q.ref;          /* "130" reads as "#130", like the written document */
    q.total = Number(String(d.price || '').replace(/[^0-9.]/g, ''));
    q.issued = nice(d.sent);
    q.validUntilISO = iso(d.valid_until);
    q.validUntil = nice(d.valid_until);
    q.pdf = /^https:\/\//i.test(d.pdf || '') ? d.pdf : '';
    q.bath = String(d.bath || 'yes').toLowerCase() !== 'no';
    /* their document: an estimate unless the sheet says quote. Its PDF is fetched only when opened */
    q.doc = { kind: /quote/i.test(d.kind || '') ? 'quote' : 'estimate' };
    if (d.doc) {
      q.doc.load = function () {
        return fetch(api + '?t=' + encodeURIComponent(token) + '&doc=1').then(function (r) { return r.json(); }).then(function (j) {
          if (!j || !j.ok || !j.pdf) throw new Error('no document');
          return j.pdf;
        });
      };
    }
    /* scope column, e.g. "no toilet, no electrical, walls 1.2, bathrooms" ("bathrooms" = the job has more than one) */
    var s = String(d.scope || '').toLowerCase(), m = /walls\s*([\d.]+)/.exec(s);
    q.scope = { toilet: !/no\s*toilet/.test(s), electrical: !/no\s*electric/.test(s), tileWalls: m ? +m[1] : 0, bathrooms: /\bbathrooms\b/.test(s) };
  }

  /* ---------- counting: an open after 3 seconds on screen, then time while they are actually looking ---------- */
  function track() {
    var mine = false;
    try {
      if (/[?&]preview(=|&|$)/.test(location.search)) localStorage.setItem('bc-owner', '1');
      mine = localStorage.getItem('bc-owner') === '1';
    } catch (e) { mine = /[?&]preview/.test(location.search); }
    if (mine) return;                              /* the owner's own looks are never counted */

    var visit;
    try { visit = sessionStorage.getItem('bc-visit'); } catch (e) { visit = null; }
    var returning = !!visit;                       /* a reload is the same visit, not a new open */
    if (!visit) { visit = Math.random().toString(36).slice(2, 10); }

    function send(event, seconds) {
      var body = JSON.stringify({ t: token, e: event, s: seconds || 0, v: visit });
      try {
        if (navigator.sendBeacon && navigator.sendBeacon(api, new Blob([body], { type: 'text/plain' }))) return;
        fetch(api, { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain' }, body: body });
      } catch (e) { /* counting must never get in the way of the page */ }
    }

    var counted = returning, unsent = 0, shownFor = 0, lastMove = Date.now(), used = {};
    ['pointerdown', 'touchstart', 'scroll', 'keydown', 'mousemove'].forEach(function (k) {
      window.addEventListener(k, function () { lastMove = Date.now(); }, { passive: true, capture: true });
    });
    function flush() { if (counted && unsent >= 2) { send('time', unsent); unsent = 0; } }
    setInterval(function () {
      if (document.visibilityState !== 'visible' || Date.now() - lastMove > 90000) return;
      shownFor += 1; unsent += 1;
      if (!counted && shownFor >= 3) {
        counted = true;
        try { sessionStorage.setItem('bc-visit', visit); } catch (e) { }
        send('open');
      }
      if (unsent >= 20) flush();
    }, 1000);
    document.addEventListener('visibilitychange', function () { if (document.visibilityState === 'hidden') flush(); else lastMove = Date.now(); });
    window.addEventListener('pagehide', flush);
    document.addEventListener('click', function (e) {
      var el = e.target.closest ? e.target.closest('[data-act="pdf"],[data-act="go"],a[href^="tel:"]') : null;
      if (!el) return;
      var event = el.getAttribute('data-act') === 'pdf' ? 'doc' : el.getAttribute('data-act') === 'go' ? 'keen' : 'call';
      if (used[event]) return;
      used[event] = true;
      if (!counted) { counted = true; try { sessionStorage.setItem('bc-visit', visit); } catch (x) { } send('open'); }
      send(event);
    }, true);
  }

  BC.boot = function (start) {
    /* no token: the sample page, but only until it is switched on. Once live, a visitor without
       their own link sees no quote at all. */
    if (!token) return api ? screen('This is a private page', 'Please open the link we sent you, or call us.') : start();
    if (!api) return screen('This link is not switched on yet', 'Please call us and we will send it to you straight away.');
    screen('Opening your page…', '');
    var done = false;
    function fail() { if (done) return; done = true; screen('We could not open this page', 'Check your connection and try the link again, or call us.'); }
    var timer = setTimeout(fail, 15000);
    fetch(api + '?t=' + encodeURIComponent(token))
      .then(function (r) { return r.json(); })
      .then(function (d) {
        if (done) return;
        if (!d || !d.ok) return fail();
        done = true; clearTimeout(timer);
        apply(d.quote);
        var v = document.getElementById('gate'); if (v) v.remove();
        doc.classList.remove('gated');
        start();
        track();
      })
      .catch(fail);
  };
})();
