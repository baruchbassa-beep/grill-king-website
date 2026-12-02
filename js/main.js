/* ============ GRILL KING – interactions ============ */
(function () {
  'use strict';
  var CFG = window.GK_CONFIG || {};
  var WA = CFG.whatsapp || '972526727364';

  /* ---------- lead capture → Google Sheet + email (Apps Script) ---------- */
  function sendLead(data) {
    var url = CFG.leadsEndpoint;
    var body = JSON.stringify(data);
    if (!url) return;
    var fallback = function () {
      var ok = false;
      try { ok = navigator.sendBeacon && navigator.sendBeacon(url, new Blob([body], { type: 'text/plain;charset=utf-8' })); } catch (e) {}
      if (!ok) savePending(data);
    };
    // text/plain avoids a CORS preflight, which Apps Script can't answer
    try {
      fetch(url, { method: 'POST', mode: 'no-cors', keepalive: true, headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body })
        .catch(fallback);
    } catch (e) { fallback(); }
  }
  // keep a local copy if sending failed (or isn't set up) and retry on the next visit
  function savePending(d) {
    try { var a = JSON.parse(localStorage.getItem('gk-pending') || '[]'); a.push(d); localStorage.setItem('gk-pending', JSON.stringify(a.slice(-5))); } catch (e) {}
  }
  (function retryPending() {
    if (!CFG.leadsEndpoint) return;
    try {
      var a = JSON.parse(localStorage.getItem('gk-pending') || '[]');
      if (!a.length) return;
      localStorage.removeItem('gk-pending');
      a.forEach(function (d) { d.retry = true; sendLead(d); });
    } catch (e) {}
  })();
  var $ = function (s, r) { return (r || document).querySelector(s); };
  var $$ = function (s, r) { return Array.prototype.slice.call((r || document).querySelectorAll(s)); };
  var reduce = window.GK ? GK.reduce : false;
  var fmt = function (n) { return '₪' + Math.round(n).toLocaleString('he-IL'); };

  /* ---------- intro (once per session) ---------- */
  var seen = false;
  try { seen = sessionStorage.getItem('gk-intro') === '1'; sessionStorage.setItem('gk-intro', '1'); } catch (e) {}
  if (seen || reduce) document.documentElement.classList.add('no-intro');
  var titleDelay = (seen || reduce) ? 150 : 1500;
  setTimeout(function () { var t = $('#heroTitle'); if (t) t.classList.add('is-in'); }, titleDelay);

  /* ---------- fire ---------- */
  var hero = $('#hero');
  if (window.GK) {
    new GK.FireShader($('#heroFire'), { power: 0.9, scale: 2.2, trackMouse: hero });
    var heroEmbers = new GK.Embers($('#heroEmbers'), { count: window.innerWidth < 700 ? 45 : 95 });
    var last = 0;
    hero.addEventListener('pointermove', function (e) {
      var now = performance.now(); if (now - last < 28) return; last = now;
      var r = hero.getBoundingClientRect();
      heroEmbers.burst(e.clientX - r.left, e.clientY - r.top, 2);
    });
    hero.addEventListener('click', function (e) {
      var r = hero.getBoundingClientRect();
      heroEmbers.burst(e.clientX - r.left, e.clientY - r.top, 26);
    });
    new GK.FireShader($('#buildFire'), { power: 0.75, scale: 2.6, resolution: 0.4 });
    new GK.FireShader($('#contactFire'), { power: 0.7, scale: 2.4, resolution: 0.4 });
    new GK.Embers($('#chefEmbers'), { count: 35 });
  }

  /* ---------- nav ---------- */
  var nav = $('#nav');
  var onScroll = function () { nav.classList.toggle('is-scrolled', window.scrollY > 40); };
  onScroll(); window.addEventListener('scroll', onScroll, { passive: true });
  $('#burger').addEventListener('click', function () {
    var open = nav.classList.toggle('is-open');
    this.setAttribute('aria-expanded', open);
  });
  function closeNav() { nav.classList.remove('is-open'); $('#burger').setAttribute('aria-expanded', 'false'); }
  $$('#navLinks a').forEach(function (a) { a.addEventListener('click', closeNav); });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape' && nav.classList.contains('is-open')) { closeNav(); $('#burger').focus(); } });
  nav.addEventListener('focusout', function (e) { if (e.relatedTarget && !nav.contains(e.relatedTarget)) closeNav(); });

  /* ---------- pause all motion ---------- */
  var motionBtn = $('#motionBtn');
  function setMotion(off, save) {
    reduce = off;
    document.documentElement.classList.toggle('no-motion', off);
    motionBtn.setAttribute('aria-pressed', off);
    if (!save) return;
    if (window.GK) GK.setReduce(off);
    try { localStorage.setItem('gk-motion', off ? 'off' : 'on'); } catch (e) {}
  }
  setMotion(reduce);
  motionBtn.addEventListener('click', function () { setMotion(!reduce, true); });
  var links = $$('#navLinks a');
  if ('IntersectionObserver' in window) {
    var so = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (e.isIntersecting) links.forEach(function (l) { l.classList.toggle('is-active', l.getAttribute('href') === '#' + e.target.id); });
      });
    }, { rootMargin: '-45% 0px -50% 0px' });
    links.forEach(function (l) { var s = $(l.getAttribute('href')); if (s) so.observe(s); });
  }

  /* ---------- reveal + counters ---------- */
  function countUp(el) {
    var to = +el.dataset.count, pre = el.dataset.prefix || '', suf = el.dataset.suffix || '', t0 = null;
    if (reduce) { el.textContent = pre + to + suf; return; }
    (function f(ts) {
      if (!t0) t0 = ts; var p = Math.min(1, (ts - t0) / 1600), v = Math.round(to * (1 - Math.pow(1 - p, 3)));
      el.textContent = pre + v + suf; if (p < 1) requestAnimationFrame(f);
    })(performance.now());
  }
  if ('IntersectionObserver' in window) {
    var ro = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        e.target.classList.add('is-in');
        var c = e.target.querySelector('[data-count]'); if (c) countUp(c);
        ro.unobserve(e.target);
      });
    }, { threshold: 0.12, rootMargin: '0px 0px -40px 0px' });
    $$('.reveal').forEach(function (el) { ro.observe(el); });
  } else { $$('.reveal').forEach(function (el) { el.classList.add('is-in'); }); }

  /* ---------- 3D tilt on packages ---------- */
  if (!reduce && window.matchMedia('(hover:hover)').matches) {
    $$('[data-tilt]').forEach(function (card) {
      card.addEventListener('pointermove', function (e) {
        if (reduce) return;
        var r = card.getBoundingClientRect(), x = (e.clientX - r.left) / r.width, y = (e.clientY - r.top) / r.height;
        card.style.transform = 'rotateY(' + ((x - 0.5) * 10) + 'deg) rotateX(' + ((0.5 - y) * 10) + 'deg) translateY(-6px)';
        card.style.setProperty('--mx', x * 100 + '%'); card.style.setProperty('--my', y * 100 + '%');
      });
      card.addEventListener('pointerleave', function () { card.style.transform = ''; });
    });
  }

  /* ---------- menu tabs ---------- */
  var tabs = $$('.tab'), ink = $('.tabs__ink');
  function moveInk(t) { if (!ink || !t) return; ink.style.width = t.offsetWidth + 'px'; ink.style.left = t.offsetLeft + 'px'; }
  tabs.forEach(function (t) {
    t.addEventListener('click', function () {
      tabs.forEach(function (x) { x.classList.toggle('is-active', x === t); x.setAttribute('aria-selected', x === t); });
      $$('.panel').forEach(function (p) { p.classList.toggle('is-active', p.dataset.panel === t.dataset.tab); });
      moveInk(t);
    });
  });
  window.addEventListener('load', function () { moveInk($('.tab.is-active')); });
  window.addEventListener('resize', function () { moveInk($('.tab.is-active')); });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(function () { moveInk($('.tab.is-active')); });
  // keyboard: one tab stop, arrows move between tabs (RTL: left = next)
  function roving() { tabs.forEach(function (t) { t.tabIndex = t.classList.contains('is-active') ? 0 : -1; }); }
  roving();
  tabs.forEach(function (t, i) {
    t.addEventListener('click', roving);
    t.addEventListener('keydown', function (e) {
      var to = { ArrowLeft: i + 1, ArrowRight: i - 1, Home: 0, End: tabs.length - 1 }[e.key];
      if (to == null) return;
      e.preventDefault(); var n = tabs[(to + tabs.length) % tabs.length]; n.click(); n.focus();
    });
  });

  /* ---------- gallery lightbox ---------- */
  var lb = $('#lightbox'), lbImg = lb.querySelector('img'), lbBtn = lb.querySelector('button'), lbFrom = null;
  function openLb(img) { lbFrom = img; lbImg.src = img.src; lbImg.alt = img.alt; lb.hidden = false; lbBtn.focus(); }
  function closeLb() { if (lb.hidden) return; lb.hidden = true; if (lbFrom) lbFrom.focus({ preventScroll: true }); }
  $$('.g img').forEach(function (img) {
    img.tabIndex = 0; img.setAttribute('role', 'button'); img.setAttribute('aria-label', 'הגדלת התמונה: ' + img.alt);
    img.addEventListener('click', function () { openLb(img); });
    img.addEventListener('keydown', function (e) { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); openLb(img); } });
  });
  lb.addEventListener('click', closeLb);
  lb.addEventListener('keydown', function (e) { if (e.key === 'Tab') { e.preventDefault(); lbBtn.focus(); } });
  document.addEventListener('keydown', function (e) { if (e.key === 'Escape') closeLb(); });

  /* ---------- shared form helpers ---------- */
  // Covers a form with its "done" message: the fields behind it leave the tab order.
  function showDone(box, on) {
    Array.prototype.forEach.call(box.parentNode.children, function (c) { if (c !== box) c.inert = on; });
    box.hidden = !on;
    if (on) box.querySelector('h3').focus({ preventScroll: true });
  }
  function setErr(box, msg, fields) {
    box.textContent = msg;
    fields.forEach(function (f) { f.el.setAttribute('aria-invalid', !!f.bad); f.el.setAttribute('aria-describedby', box.id); });
    var first = fields.filter(function (f) { return f.bad; })[0]; if (first) first.el.focus();
  }

  /* =========================================================
     EVENT BUILDER – "בונים אירוע ביחד"
     ========================================================= */
  var form = $('#wizForm');
  if (form) {
    var steps = $$('.wstep', form), dots = $$('#wizDots li'), bar = $('#wizBar');
    var prev = $('#wizPrev'), next = $('#wizNext'), cur = 0;
    var gRange = $('#gRange'), gNum = $('#gNum'), crowd = $('#crowd');
    var dateIn = $('#wDate');
    var PKG_KEY = { '220': 'silver', '260': 'gold', '290': 'plat', '380': 'chef' };
    var PKG_NAME = { silver: 'סילבר', gold: 'גולד', plat: 'פלטינום', chef: 'חגיגת השף' };
    var GRAMS = { silver: 400, gold: 400, plat: 500, chef: 400 };

    // min date = today
    var today = new Date(); today.setHours(0, 0, 0, 0);
    var iso = function (d) { return d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0'); };
    dateIn.min = iso(today);

    function val(name) { var el = form.querySelector('[name="' + name + '"]:checked'); return el ? el.value : ''; }
    function checkedEl(name) { return form.querySelector('[name="' + name + '"]:checked'); }
    function guests() { return +gRange.value; }

    function recommend() {
      var t = checkedEl('type'); if (!t) return null;
      var rec = t.dataset.rec, g = guests();
      if (rec === 'chef' && g > 120) rec = 'plat';
      if (rec === 'silver' && g >= 150) rec = 'gold';
      return rec;
    }

    function state() {
      var pkgEl = checkedEl('pkg');
      var pkgVal = pkgEl ? +pkgEl.value : 0;
      var addons = [], extras = [], addSum = 0;
      $$('[data-field="addons"] input:checked', form).forEach(function (i) {
        if (i.closest('.chip').classList.contains('is-included')) return;
        addons.push(i.dataset.name); addSum += +i.value;
      });
      $$('[data-field="extras"] input:checked', form).forEach(function (i) { extras.push(i.dataset.name); });
      var g = guests(), per = pkgVal ? pkgVal + addSum : 0;
      return {
        type: val('type'), date: dateIn.value, city: $('#wCity').value.trim(), time: val('time'), venue: val('venue'),
        guests: g, veg: $('#wVeg').value, kids: $('#wKids').value,
        pkgKey: pkgEl ? PKG_KEY[pkgEl.value] : '', pkgName: pkgEl ? pkgEl.dataset.name : '', pkgVal: pkgVal,
        addons: addons, extras: extras, per: per, total: per * g
      };
    }

    function fmtDate(v) {
      if (!v) return '';
      var d = new Date(v + 'T12:00:00');
      return d.toLocaleDateString('he-IL', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' });
    }

    function setText(id, txt) {
      var el = $(id); if (el.textContent === txt) return;
      el.textContent = txt; el.classList.remove('flash'); void el.offsetWidth; el.classList.add('flash');
    }

    var lastTotal = -1, sayT = 0;
    function render() {
      var s = state();
      // included chips by package
      $$('.chip[data-included]', form).forEach(function (c) {
        var inc = s.pkgVal && c.dataset.included.split(',').indexOf(String(s.pkgVal)) > -1;
        c.classList.toggle('is-included', !!inc);
        var sm = c.querySelector('small');
        if (!sm.dataset.orig) sm.dataset.orig = sm.textContent;
        sm.textContent = inc ? 'כלול במסלול' : sm.dataset.orig;
      });
      // ticket
      setText('#tTitle', s.type || 'אירוע מלכותי');
      setText('#tDate', s.date ? fmtDate(s.date) + (s.time ? ' · ' + s.time : '') : '—');
      setText('#tLoc', [s.city, s.venue].filter(Boolean).join(' · ') || '—');
      setText('#tGuests', s.guests + (s.veg > 0 ? ' (' + s.veg + ' צמחונים)' : ''));
      setText('#tPkg', s.pkgName ? s.pkgName + ' · ₪' + s.pkgVal : '—');
      setText('#tAdd', s.addons.concat(s.extras).join(', ') || '—');
      if (s.total !== lastTotal) {
        $('#tTotal').textContent = fmt(s.total);
        $('#tVat').textContent = fmt(s.total * 1.18);
        $('#tPer').textContent = s.per ? fmt(s.per) + ' לאדם' : 'בחרו מסלול לחישוב';
        var tt = $('#tTotal'); tt.classList.remove('bump'); void tt.offsetWidth; tt.classList.add('bump');
        if (lastTotal !== -1 && s.total) {
          clearTimeout(sayT);
          sayT = setTimeout(function () { $('#tStatus').textContent = 'הערכת מחיר: ' + fmt(state().total) + ' לפני מע"מ'; }, 900);
        }
        lastTotal = s.total;
      }
      $('#tMeat').textContent = s.pkgKey ? '🔥 נעלה על האש כ-' + Math.round(GRAMS[s.pkgKey] * s.guests / 1000) + ' ק"ג בשר בשבילכם' : '';
      // range fill
      var p = (gRange.value - gRange.min) / (gRange.max - gRange.min) * 100;
      gRange.style.setProperty('--p', p + '%');
    }

    /* guests & crowd */
    var lastIcons = 0;
    var PEOPLE = ['🧑', '👩', '👨', '🧔', '👱', '👩‍🦱', '🧓', '👧'];
    function renderGuests() {
      var g = guests(); gNum.textContent = g;
      var n = Math.min(80, Math.round(g / 5));
      if (n > lastIcons) {
        for (var i = lastIcons; i < n; i++) { var sp = document.createElement('span'); sp.textContent = PEOPLE[i % PEOPLE.length]; sp.style.animationDelay = ((i - lastIcons) * 12) + 'ms'; crowd.appendChild(sp); }
      } else { while (crowd.children.length > n) crowd.removeChild(crowd.lastChild); }
      lastIcons = n;
      var h = '';
      if (g <= 30) h = '🔥 אירוע אינטימי. חגיגת השף בסבבים תהיה פשוט מושלמת.';
      else if (g >= 250) h = '👑 אירוע ענק! נגיע עם צוות גרילמנים מורחב ומנגלים נוספים.';
      else if (g >= 120) h = '💪 אירוע גדול. נתאים צוות ועמדות גריל לכמות האורחים.';
      $('#guestHint').textContent = h;
      render();
    }
    gRange.addEventListener('input', renderGuests);
    $$('.guests__btn').forEach(function (b) {
      b.addEventListener('click', function () {
        gRange.value = Math.max(+gRange.min, Math.min(+gRange.max, guests() + +b.dataset.d)); renderGuests();
      });
    });

    /* date hint */
    function dateHint() {
      var h = '';
      if (dateIn.value) {
        var d = new Date(dateIn.value + 'T12:00:00'), days = Math.round((d - today) / 864e5);
        if (days < 0) h = 'התאריך כבר עבר. בחרו תאריך עתידי 🙂';
        else if (d.getDay() === 6) h = '✡️ אנחנו לא עובדים בשבתות ובחגים. אולי מוצאי שבת או יום ראשון?';
        else if (days <= 3) h = '⚡ אירוע בקרוב! מומלץ גם להתקשר אלינו: 052-6727364';
        else if (d.getDay() === 5 && val('time') === 'ערב') h = '🕯️ ביום שישי בערב אנחנו לא עובדים (שבת). אולי בצהריים, או במוצאי שבת?';
        else if (d.getDay() === 5) h = '🕯️ אירוע ביום שישי מסתיים לפני כניסת השבת.';
        else if (days > 60) h = '👌 מעולה, תכנון מוקדם מבטיח את התאריך.';
      }
      $('#dateHint').textContent = h; render();
    }
    dateIn.addEventListener('change', dateHint);
    $$('input[name="time"]', form).forEach(function (i) { i.addEventListener('change', dateHint); });

    // name each group of choices after the question above it
    $$('.opts,.chips', form).forEach(function (g, i) {
      var p = g.previousElementSibling;
      while (p && !p.matches('.wstep__q,.wstep__sub')) p = p.previousElementSibling;
      if (!p) return;
      p.id = p.id || 'wq' + i;
      g.setAttribute('role', g.querySelector('[type=radio]') ? 'radiogroup' : 'group'); g.setAttribute('aria-labelledby', p.id);
    });

    // jump ahead only on a real click/tap: arrow keys also fire "change" while browsing the options
    var tapped = false;
    form.addEventListener('pointerdown', function () { tapped = true; });
    form.addEventListener('keydown', function () { tapped = false; });
    form.addEventListener('change', function (e) {
      $('#wizErr').textContent = '';
      if (tapped && e.target.name === 'type' && cur === 0) setTimeout(function () { go(1); }, 380);
      render();
    });
    form.addEventListener('input', render);

    /* recommendation on entering package step */
    function applyRec() {
      var rec = recommend(), s = state();
      $$('.opts--pkgs .opt').forEach(function (o) { o.classList.toggle('is-rec', o.dataset.key === rec); });
      if (rec) {
        $('#recHint').textContent = '💡 ל' + (s.type || 'אירוע') + ' עם ' + s.guests + ' אורחים, אנחנו ממליצים על מסלול ' + PKG_NAME[rec] + '.';
        if (!checkedEl('pkg')) { var r = $('.opts--pkgs .opt[data-key="' + rec + '"] input'); if (r) r.checked = true; }
      } else $('#recHint').textContent = '';
      render();
    }

    function validate(i) {
      var err = $('#wizErr'); err.textContent = '';
      if (i === 0 && !val('type')) return err.textContent = 'בחרו סוג אירוע כדי להמשיך', shake($('[data-field="type"]'));
      if (i === 1 && dateIn.value) {
        var d = new Date(dateIn.value + 'T12:00:00');
        if (d < today) return err.textContent = 'התאריך כבר עבר. בחרו תאריך עתידי', shake(dateIn.closest('.fld'));
      }
      if (i === 3 && !val('pkg')) return err.textContent = 'בחרו מסלול כדי להמשיך', shake($('[data-field="pkg"]'));
      if (i === 5) {
        var n = $('#wName'), p = $('#wPhone');
        var nb = n.value.trim().length < 2, pb = p.value.replace(/\D/g, '').length < 9;
        if (nb) shake(n.closest('.fld'));
        if (pb) shake(p.closest('.fld'));
        setErr(err, [nb && 'נא למלא שם מלא', pb && 'נא למלא מספר טלפון תקין'].filter(Boolean).join('. '), [{ el: n, bad: nb }, { el: p, bad: pb }]);
        return !nb && !pb;
      }
      return true;
    }
    function shake(el) {
      if (!el) return false;
      el.classList.remove('is-bad'); void el.offsetWidth; el.classList.add('is-bad');
      !reduce && el.animate && el.animate([{ transform: 'translateX(-6px)' }, { transform: 'translateX(6px)' }, { transform: 'none' }], { duration: 300 });
      setTimeout(function () { el.classList.remove('is-bad'); }, 1200);
      return false;
    }

    function go(i, noScroll) {
      var back = i < cur;
      cur = Math.max(0, Math.min(steps.length - 1, i));
      steps.forEach(function (s, k) { s.classList.toggle('is-active', k === cur); s.classList.toggle('is-back', back && k === cur); });
      dots.forEach(function (d, k) { d.classList.toggle('is-on', k === cur); d.classList.toggle('is-done', k < cur); });
      bar.style.width = ((cur + 1) / steps.length * 100) + '%';
      prev.disabled = cur === 0;
      next.querySelector('span').textContent = cur === steps.length - 1 ? 'שלחו לי הצעת מחיר 🔥' : 'המשך';
      if (cur === 3) applyRec();
      if (noScroll) return;
      $('#wizErr').textContent = '';
      $('#wizStatus').textContent = 'שלב ' + (cur + 1) + ' מתוך ' + steps.length;
      steps[cur].querySelector('.wstep__q').focus({ preventScroll: true });
      var wiz = $('#wiz'), r = wiz.getBoundingClientRect();
      if (r.top < 0 || r.top > window.innerHeight * 0.5) window.scrollTo({ top: window.scrollY + r.top - 90, behavior: reduce ? 'auto' : 'smooth' });
    }
    next.addEventListener('click', function () {
      if (!validate(cur)) return;
      if (cur < steps.length - 1) go(cur + 1); else submit();
    });
    prev.addEventListener('click', function () { go(cur - 1); });
    dots.forEach(function (d, k) { d.style.cursor = 'pointer'; d.addEventListener('click', function () { if (k < cur) go(k); }); });

    function submit() {
      var s = state(), f = form.elements;
      var L = ['👑 *בקשה להצעת מחיר – גריל קינג*', ''];
      L.push('🎉 סוג אירוע: ' + (s.type || '-'));
      L.push('📅 תאריך: ' + (s.date ? fmtDate(s.date) : 'טרם נקבע') + (s.time ? ' (' + s.time + ')' : ''));
      L.push('📍 מיקום: ' + ([s.city, s.venue].filter(Boolean).join(' · ') || '-'));
      L.push('👥 אורחים: ' + s.guests + (s.veg > 0 ? ' | צמחונים: ' + s.veg : '') + (s.kids > 0 ? ' | ילדים: ' + s.kids : ''));
      L.push('🔥 מסלול: ' + (s.pkgName ? s.pkgName + ' (₪' + s.pkgVal + ' לאדם)' : '-'));
      if (s.addons.length) L.push('✨ שדרוגים: ' + s.addons.join(', '));
      if (s.extras.length) L.push('🍽️ ציוד וכשרות: ' + s.extras.join(', '));
      L.push('💰 הערכה: ' + fmt(s.total) + ' + מע"מ (' + fmt(s.per) + ' לאדם)');
      L.push('');
      L.push('🙋 שם: ' + f.name.value.trim());
      L.push('📞 טלפון: ' + f.phone.value.trim());
      if (f.email.value.trim()) L.push('✉️ אימייל: ' + f.email.value.trim());
      if (f.notes.value.trim()) L.push('📝 הערות: ' + f.notes.value.trim());
      sendLead({
        source: 'בונים אירוע', website: f.website.value,
        name: f.name.value.trim(), phone: f.phone.value.trim(), email: f.email.value.trim(),
        type: s.type, date: s.date, time: s.time, city: s.city, venue: s.venue,
        guests: s.guests, veg: s.veg, kids: s.kids, pkg: s.pkgName, pkgPrice: s.pkgVal,
        addons: s.addons, extras: s.extras, perPerson: s.per, total: s.total, totalVat: Math.round(s.total * 1.18),
        notes: f.notes.value.trim()
      });
      window.open('https://wa.me/' + WA + '?text=' + encodeURIComponent(L.join('\n')), '_blank', 'noopener');
      showDone($('#wizDone'), true);
    }
    $('#wizAgain').addEventListener('click', function () {
      form.reset(); showDone($('#wizDone'), false); lastIcons = 0; crowd.innerHTML = '';
      $('#dateHint').textContent = ''; renderGuests(); go(0);
    });

    /* package buttons elsewhere preselect the builder */
    $$('[data-pkg]').forEach(function (b) {
      b.addEventListener('click', function () {
        var r = form.querySelector('input[name="pkg"][data-name="' + b.dataset.pkg + '"]');
        if (r) { r.checked = true; render(); }
      });
    });

    renderGuests(); go(0, true);
  }

  /* ---------- quick contact form → WhatsApp ---------- */
  var lead = $('#leadForm');
  if (lead) {
    lead.addEventListener('submit', function (e) {
      e.preventDefault();
      var f = lead.elements;
      var nb = f.name.value.trim().length < 2, pb = f.phone.value.replace(/\D/g, '').length < 9;
      f.name.closest('.fld').classList.toggle('is-bad', nb); f.phone.closest('.fld').classList.toggle('is-bad', pb);
      setErr($('#leadErr'), [nb && 'נא למלא שם מלא', pb && 'נא למלא מספר טלפון תקין'].filter(Boolean).join('. '), [{ el: f.name, bad: nb }, { el: f.phone, bad: pb }]);
      if (nb || pb) return;
      var L = ['👑 *פנייה מהאתר – גריל קינג*', '', '🙋 שם: ' + f.name.value.trim(), '📞 טלפון: ' + f.phone.value.trim()];
      if (f.date.value) L.push('📅 תאריך: ' + f.date.value);
      if (f.guests.value) L.push('👥 אורחים: ' + f.guests.value);
      if (f.location.value) L.push('📍 מקום: ' + f.location.value);
      if (f.type.value) L.push('🎉 סוג אירוע: ' + f.type.value);
      if (f.pkg.value) L.push('🔥 מסלול: ' + f.pkg.value);
      if (f.notes.value.trim()) L.push('📝 ' + f.notes.value.trim());
      sendLead({
        source: 'טופס צור קשר', website: f.website.value,
        name: f.name.value.trim(), phone: f.phone.value.trim(), date: f.date.value, guests: f.guests.value,
        city: f.location.value.trim(), type: f.type.value, pkg: f.pkg.value, notes: f.notes.value.trim()
      });
      window.open('https://wa.me/' + WA + '?text=' + encodeURIComponent(L.join('\n')), '_blank', 'noopener');
      showDone($('#formDone'), true);
    });
  }

  $('#year').textContent = new Date().getFullYear();
})();
