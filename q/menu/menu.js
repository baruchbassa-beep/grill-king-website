/* Grill King – menu to pick from (grillking.net/q/menu/#<pickToken>)
   Step by step: the customer picks a package, ticks the dishes it includes, adds upgrades
   that fit that package, and sends it back to the CRM for the owner to look at. */
(function () {
  'use strict';
  var EP = (window.GK_CONFIG || {}).leadsEndpoint;
  var token = location.hash.replace(/^#/, '').trim();
  var $ = function (id) { return document.getElementById(id); };
  var esc = GKQuote.esc, money = GKQuote.money;
  var M = null, C = null, P = null;   // menu, catalog snapshot, chosen package
  var sel = { picks: {}, extras: [] };  // remembered across package changes

  function post(body) {
    return fetch(EP, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); });
  }
  function fail(msg) {
    $('state').hidden = false;
    $('state').innerHTML = '<h2>😕 ' + msg + '</h2><p>לשאלות: <a href="tel:0526727364">052-6727364</a></p>';
  }
  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }
  function list(items) { return '<ul class="pk-fixed">' + items.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul>'; }

  if (!EP || token.length < 16) return fail('הקישור לא תקין');
  post({ action: 'menu.get', token: token, ua: navigator.userAgent })
    .then(function (r) { if (!r.ok) return fail(r.error === 'not found' ? 'התפריט לא נמצא' : 'אירעה שגיאה, נסו שוב'); show(r.menu); })
    .catch(function () { fail('אין חיבור. נסו לרענן את הדף'); });

  function show(m) {
    M = m; C = m.catalog || { menu: [], extras: [] };
    // Links made before packages were part of the page: one fixed package.
    if (!C.packages) {
      C.packages = [{ id: m.packageId || '_', name: m.packageName || '', price: num(C.packagePrice), limits: C.limits || {},
        included: C.included || [], fixedMenu: C.fixedMenu || null, hideExtras: [] }];
      C.current = C.packages[0].id;
    }
    $('state').hidden = true;
    if (m.status === 'signed' || m.status === 'declined') {
      return fail(m.status === 'signed' ? 'ההזמנה כבר אושרה, ואי אפשר לשנות כאן את התפריט' : 'ההצעה בוטלה');
    }
    $('doc').hidden = false;
    var ev = m.event || {};
    $('docNo').textContent = 'הצעה לדוגמה · ' + (m.number || '');
    $('custName').textContent = (m.customer && m.customer.name) || '';
    $('evInfo').innerHTML =
      (ev.type ? '<dt>אירוע</dt><dd>' + esc(ev.type) + '</dd>' : '') +
      (ev.date ? '<dt>תאריך</dt><dd>' + esc(GKQuote.fmtDate(ev.date)) + (ev.time ? ' · ' + esc(ev.time) : '') + '</dd>' : '') +
      (ev.city || ev.venue ? '<dt>מיקום</dt><dd>' + esc([ev.city, ev.venue].filter(Boolean).join(' · ')) + '</dd>' : '') +
      (ev.guests ? '<dt>סועדים</dt><dd>' + esc(ev.guests) + '</dd>' : '');

    // What starts ticked: the customer's last answer, otherwise what's already in the quote.
    var r = m.reply;
    sel.picks = JSON.parse(JSON.stringify(r ? r.picks : m.picks || {}));
    sel.extras = (r ? r.extras : m.extras || []).slice();
    var start = (r && r.packageId) || C.current || (C.packages.length === 1 ? C.packages[0].id : '');

    $('pkgs').innerHTML = C.packages.map(function (p) {
      var incl = (p.included || []).filter(function (s) { return !/בשר לסועד/.test(s); });
      return '<label class="pk-pkg"><input type="radio" name="pkg" value="' + esc(p.id) + '"' + (p.id === start ? ' checked' : '') + '>' +
        '<span class="pk-pkg__top"><b>' + esc(p.name ? 'מסלול ' + p.name : 'המסלול שלכם') + '</b>' + (p.price ? '<span>' + money(p.price) + ' לסועד</span>' : '') + '</span>' +
        (p.grams ? '<small>' + esc(p.grams) + ' גר׳ בשר לסועד</small>' : '') +
        (p.fixedMenu ? '<small>' + esc(p.fixedMenu.title) + '</small>' : '') +
        (incl.length ? '<small>' + esc(incl.join(' · ')) + '</small>' : '') + '</label>';
    }).join('');
    if (r && r.notes && !$('pNotes').value) $('pNotes').value = r.notes;
    if (!$('pName').value) $('pName').value = (r && r.name) || (m.customer && m.customer.name) || '';
    choose(start);
  }

  // Shows the dishes and upgrades of the chosen package.
  function choose(id) {
    P = C.packages.filter(function (p) { return p.id === id; })[0] || null;
    $('pkgTitle').textContent = P && P.name ? 'מסלול ' + P.name + (P.price ? ' · ' + money(P.price) + ' לסועד' : '') : '';
    $('afterPkg').hidden = !P;
    $('pkgNeed').hidden = !!P;
    if (!P) { $('sumBox').hidden = true; return; }
    var lim = P.limits || {}, hasLim = Object.keys(lim).length > 0, h = [];

    if (P.fixedMenu && P.fixedMenu.items && P.fixedMenu.items.length) {
      h.push('<div class="pk-group"><h3 class="pk-h3">' + esc(P.fixedMenu.title) + '</h3><p class="pk-hint" style="margin:0 0 6px">כלול במסלול:</p>' + list(P.fixedMenu.items) + '</div>');
    }
    var incl = (P.included || []);
    if (incl.length) h.push('<div class="pk-group"><h3 class="pk-h3">כלול במסלול ' + esc(P.name || '') + '</h3>' + list(incl) + '</div>');

    (C.menu || []).forEach(function (g) {
      if (hasLim && !lim[g.id] && g.id !== 'veg') return;
      var n = num(lim[g.id]), picked = sel.picks[g.id] || [];
      var items = g.items.concat(picked.filter(function (i) { return g.items.indexOf(i) < 0; }));
      if (!items.length) return;
      if (n) picked = picked.filter(function (i) { return items.indexOf(i) >= 0; }).slice(0, n);
      h.push('<fieldset class="pk-group" data-g="' + esc(g.id) + '" data-lim="' + n + '"><legend>' + esc(g.title) +
        (n ? ' <small class="pk-of">לבחירה ' + n + '</small>' : g.id === 'veg' ? ' <small class="pk-of">לפי הצורך</small>' : '') +
        ' <span class="pk-count" aria-live="polite"></span></legend><div class="pk-chips">' +
        items.map(function (i) {
          return '<label class="pk-chip"><input type="checkbox" name="g-' + esc(g.id) + '" value="' + esc(i) + '"' + (picked.indexOf(i) >= 0 ? ' checked' : '') + '>' + esc(i) + '</label>';
        }).join('') + '</div><p class="pk-hint" hidden></p></fieldset>');
    });
    $('groups').innerHTML = h.join('') || '<p class="pk-hint pk-pad">אין מנות לבחירה במסלול הזה.</p>';

    var hide = P.hideExtras || [], ex = (C.extras || []).filter(function (x) { return hide.indexOf(x.id) < 0; });
    $('extras').innerHTML = ex.length ? '<fieldset class="pk-group" data-g="_extras"><legend class="sr-only">תוספות ושדרוגים</legend><div class="pk-chips">' +
      ex.map(function (x) {
        var free = /ללא תוספת/.test(x.desc || '');
        var price = free ? 'ללא תוספת תשלום' : x.price ? '+' + money(x.price) + (x.mode === 'perGuest' ? ' לסועד' : '') : 'המחיר יפורט בהצעה';
        return '<label class="pk-chip"><input type="checkbox" name="extra" value="' + esc(x.id) + '"' + (sel.extras.indexOf(x.id) >= 0 ? ' checked' : '') + '>' +
          esc(x.name) + ' <small>' + esc(price) + (x.desc && !free ? ' · ' + esc(x.desc) : '') + '</small></label>';
      }).join('') + '</div><p class="pk-hint">המחירים לסועד ולפני מע״מ.' + (hide.indexOf('x-drinks') >= 0 ? ' שתייה קלה כבר כלולה במסלול.' : '') + '</p></fieldset>' : '';

    document.querySelectorAll('#groups .pk-group[data-lim]').forEach(limit);
    estimate();
  }

  // Package limits: "choose N". When full, the rest are disabled until one is unticked.
  function limit(fs) {
    var lim = num(fs.dataset.lim), boxes = fs.querySelectorAll('input'), n = 0;
    boxes.forEach(function (b) { if (b.checked) n++; });
    var cnt = fs.querySelector('.pk-count'), hint = fs.querySelector('.pk-hint');
    if (!lim) { cnt.textContent = n ? 'נבחרו ' + n : ''; cnt.hidden = !n; return; }
    cnt.hidden = false;
    cnt.textContent = 'נבחרו ' + n + ' מתוך ' + lim;
    cnt.classList.toggle('full', n >= lim);
    boxes.forEach(function (b) { b.disabled = !b.checked && n >= lim; });
    hint.hidden = n < lim;
    hint.textContent = 'בחרתם את כל ' + lim + ' המנות שבמסלול. רוצים להחליף? בטלו סימון של מנה אחרת. רוצים יותר? כתבו לנו בהערות.';
  }

  function chosenExtras() {
    return Array.prototype.map.call(document.querySelectorAll('input[name=extra]:checked'), function (b) { return b.value; });
  }
  function remember() {
    document.querySelectorAll('#groups .pk-group[data-lim]').forEach(function (fs) {
      sel.picks[fs.dataset.g] = Array.prototype.map.call(fs.querySelectorAll('input:checked'), function (b) { return b.value; });
    });
    var shown = Array.prototype.map.call(document.querySelectorAll('input[name=extra]'), function (b) { return b.value; });
    sel.extras = sel.extras.filter(function (id) { return shown.indexOf(id) < 0; }).concat(chosenExtras());
  }

  function estimate() {
    var guests = num(M.event && M.event.guests), base = P ? num(P.price) : 0;
    if (!guests || !base) { $('sumBox').hidden = true; return; }
    var per = base, fixed = 0, ids = chosenExtras();
    (C.extras || []).forEach(function (x) {
      if (ids.indexOf(x.id) < 0) return;
      if (x.mode === 'perGuest') per += num(x.price); else fixed += num(x.price);
    });
    var vat = M.vatRate == null || M.vatRate === '' ? 18 : num(M.vatRate);
    var before = per * guests + fixed;
    $('sum').innerHTML = '<dt>מסלול</dt><dd>' + esc(P.name || '') + '</dd><dt>לסועד, לפני מע״מ</dt><dd>' + money(per) + '</dd>' +
      '<dt>' + guests + ' סועדים, לפני מע״מ</dt><dd>' + money(before) + '</dd>' +
      '<dt>כולל מע״מ ' + vat + '%</dt><dd>' + money(before * (1 + vat / 100)) + '</dd>';
    $('sumBox').hidden = false;
  }

  $('pkgs').addEventListener('change', function (e) {
    if (e.target.name !== 'pkg') return;
    if (P) remember();
    choose(e.target.value);
  });
  $('pickForm').addEventListener('change', function (e) {
    var fs = e.target.closest('.pk-group');
    if (fs && fs.dataset.lim != null) limit(fs);
    if (e.target.name === 'extra') estimate();
  });

  $('pickForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var err = $('pErr'), name = $('pName').value.trim();
    err.textContent = ''; $('pName').removeAttribute('aria-invalid');
    if (!P) { err.textContent = 'נא לבחור מסלול'; $('pkgs').querySelector('input').focus(); return; }
    if (name.length < 2) { err.textContent = 'נא למלא את השם שלכם'; $('pName').setAttribute('aria-invalid', 'true'); $('pName').focus(); return; }
    var picks = {};
    document.querySelectorAll('#groups .pk-group[data-lim]').forEach(function (fs) {
      var v = Array.prototype.map.call(fs.querySelectorAll('input:checked'), function (b) { return b.value; });
      if (v.length) picks[fs.dataset.g] = v;
    });
    var btn = $('pGo'); btn.disabled = true; btn.textContent = 'שולח…';
    post({ action: 'menu.send', token: token, name: name, packageId: P.id, picks: picks, extras: chosenExtras(), notes: $('pNotes').value.trim() })
      .then(function (r) {
        if (!r.ok) throw new Error(r.error === 'closed' ? 'ההזמנה כבר אושרה או בוטלה, ואי אפשר לשנות כאן' : r.error === 'missing package' ? 'נא לבחור מסלול' : 'הבחירה לא נשלחה, נסו שוב');
        $('doc').hidden = true; $('done').hidden = false; $('doneTitle').focus();
        window.scrollTo(0, 0);
      })
      .catch(function (x) { err.textContent = (x && x.message) || 'אין חיבור, נסו שוב'; })
      .then(function () { btn.disabled = false; btn.textContent = 'שליחה לגריל קינג'; });
  });

  $('again').onclick = function () { $('done').hidden = true; $('doc').hidden = false; $('pkgs').querySelector('input:checked, input').focus(); };
})();
