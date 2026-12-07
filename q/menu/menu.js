/* Grill King – menu to pick from (grillking.net/q/menu/#<pickToken>)
   The customer sees the whole menu, ticks what they want and sends it back to the CRM. */
(function () {
  'use strict';
  var EP = (window.GK_CONFIG || {}).leadsEndpoint;
  var token = location.hash.replace(/^#/, '').trim();
  var $ = function (id) { return document.getElementById(id); };
  var esc = GKQuote.esc, money = GKQuote.money;
  var M = null, C = null;

  function post(body) {
    return fetch(EP, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); });
  }
  function fail(msg) {
    $('state').hidden = false;
    $('state').innerHTML = '<h2>😕 ' + msg + '</h2><p>לשאלות: <a href="tel:0526727364">052-6727364</a></p>';
  }
  function num(v) { var n = parseFloat(v); return isFinite(n) ? n : 0; }

  if (!EP || token.length < 16) return fail('הקישור לא תקין');
  post({ action: 'menu.get', token: token, ua: navigator.userAgent })
    .then(function (r) { if (!r.ok) return fail(r.error === 'not found' ? 'התפריט לא נמצא' : 'אירעה שגיאה, נסו שוב'); show(r.menu); })
    .catch(function () { fail('אין חיבור. נסו לרענן את הדף'); });

  function show(m) {
    M = m; C = m.catalog || { menu: [], extras: [] };
    $('state').hidden = true;
    if (m.status === 'signed' || m.status === 'declined') {
      return fail(m.status === 'signed' ? 'ההזמנה כבר אושרה, ואי אפשר לשנות כאן את התפריט' : 'ההצעה בוטלה');
    }
    $('doc').hidden = false;
    var ev = m.event || {};
    $('pkgTitle').textContent = m.packageName ? 'מסלול ' + m.packageName + (C.packagePrice ? ' · ' + money(C.packagePrice) + ' לסועד' : '') : '';
    $('docNo').textContent = 'הצעה לדוגמה · ' + (m.number || '');
    $('custName').textContent = (m.customer && m.customer.name) || '';
    $('evInfo').innerHTML =
      (ev.type ? '<dt>אירוע</dt><dd>' + esc(ev.type) + '</dd>' : '') +
      (ev.date ? '<dt>תאריך</dt><dd>' + esc(GKQuote.fmtDate(ev.date)) + (ev.time ? ' · ' + esc(ev.time) : '') + '</dd>' : '') +
      (ev.city || ev.venue ? '<dt>מיקום</dt><dd>' + esc([ev.city, ev.venue].filter(Boolean).join(' · ')) + '</dd>' : '') +
      (ev.guests ? '<dt>סועדים</dt><dd>' + esc(ev.guests) + '</dd>' : '');

    // What starts ticked: the customer's last answer, otherwise what's already in the quote.
    var r = m.reply, picks = r ? r.picks : m.picks || {}, extras = r ? r.extras : m.extras || [];
    var limits = C.limits || {}, h = [];

    if (C.fixedMenu && C.fixedMenu.items && C.fixedMenu.items.length) {
      h.push('<section class="gkq-sec"><h2>' + esc(C.fixedMenu.title) + '</h2><p class="pk-hint" style="margin:0 0 6px">כלול במסלול:</p><ul class="pk-fixed">' +
        C.fixedMenu.items.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul></section>');
    }
    (C.menu || []).forEach(function (g) {
      var lim = num(limits[g.id]), sel = picks[g.id] || [];
      var items = g.items.concat(sel.filter(function (i) { return g.items.indexOf(i) < 0; }));
      if (!items.length) return;
      h.push('<fieldset class="pk-group" data-g="' + esc(g.id) + '" data-lim="' + lim + '"><legend>' + esc(g.title) +
        ' <span class="pk-count" aria-live="polite"></span></legend><div class="pk-chips">' +
        items.map(function (i) {
          return '<label class="pk-chip"><input type="checkbox" name="g-' + esc(g.id) + '" value="' + esc(i) + '"' + (sel.indexOf(i) >= 0 ? ' checked' : '') + '>' + esc(i) + '</label>';
        }).join('') + '</div><p class="pk-hint" hidden></p></fieldset>');
    });
    if (C.included && C.included.length) {
      h.push('<section class="gkq-sec"><h2>כלול במסלול</h2><ul class="pk-fixed">' + C.included.map(function (i) { return '<li>' + esc(i) + '</li>'; }).join('') + '</ul></section>');
    }
    if (C.extras && C.extras.length) {
      h.push('<fieldset class="pk-group" data-g="_extras"><legend>תוספות ושדרוגים</legend><div class="pk-chips">' +
        C.extras.map(function (x) {
          var free = /ללא תוספת/.test(x.desc || '');
          var price = free ? 'ללא תוספת תשלום' : x.price ? '+' + money(x.price) + (x.mode === 'perGuest' ? ' לסועד' : '') : 'המחיר יפורט בהצעה';
          return '<label class="pk-chip"><input type="checkbox" name="extra" value="' + esc(x.id) + '"' + (extras.indexOf(x.id) >= 0 ? ' checked' : '') + '>' +
            esc(x.name) + ' <small>' + esc(price) + (x.desc && !free ? ' · ' + esc(x.desc) : '') + '</small></label>';
        }).join('') + '</div><p class="pk-hint">המחירים לסועד ולפני מע״מ.</p></fieldset>');
    }
    $('groups').innerHTML = h.join('');
    if (r && r.notes && !$('pNotes').value) $('pNotes').value = r.notes;
    if (!$('pName').value) $('pName').value = (r && r.name) || (m.customer && m.customer.name) || '';
    document.querySelectorAll('.pk-group[data-lim]').forEach(limit);
    estimate();
  }

  // Package limits: "choose up to N". When full, the rest are disabled until one is unticked.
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

  function estimate() {
    var guests = num(M.event && M.event.guests), base = num(C.packagePrice);
    if (!guests || !base) { $('sumBox').hidden = true; return; }
    var per = base, fixed = 0, ids = chosenExtras();
    (C.extras || []).forEach(function (x) {
      if (ids.indexOf(x.id) < 0) return;
      if (x.mode === 'perGuest') per += num(x.price); else fixed += num(x.price);
    });
    var vat = M.vatRate == null || M.vatRate === '' ? 18 : num(M.vatRate);
    var before = per * guests + fixed;
    $('sum').innerHTML = '<dt>לסועד, לפני מע״מ</dt><dd>' + money(per) + '</dd>' +
      '<dt>' + guests + ' סועדים, לפני מע״מ</dt><dd>' + money(before) + '</dd>' +
      '<dt>כולל מע״מ ' + vat + '%</dt><dd>' + money(before * (1 + vat / 100)) + '</dd>';
    $('sumBox').hidden = false;
  }

  $('groups').addEventListener('change', function (e) {
    var fs = e.target.closest('.pk-group');
    if (fs && fs.dataset.lim != null) limit(fs);
    if (e.target.name === 'extra') estimate();
  });

  $('pickForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var err = $('pErr'), name = $('pName').value.trim();
    err.textContent = ''; $('pName').removeAttribute('aria-invalid');
    if (name.length < 2) { err.textContent = 'נא למלא את השם שלכם'; $('pName').setAttribute('aria-invalid', 'true'); $('pName').focus(); return; }
    var picks = {};
    document.querySelectorAll('.pk-group[data-lim]').forEach(function (fs) {
      var v = Array.prototype.map.call(fs.querySelectorAll('input:checked'), function (b) { return b.value; });
      if (v.length) picks[fs.dataset.g] = v;
    });
    var btn = $('pGo'); btn.disabled = true; btn.textContent = 'שולח…';
    post({ action: 'menu.send', token: token, name: name, picks: picks, extras: chosenExtras(), notes: $('pNotes').value.trim() })
      .then(function (r) {
        if (!r.ok) throw new Error(r.error === 'closed' ? 'ההזמנה כבר אושרה או בוטלה, ואי אפשר לשנות כאן' : 'הבחירה לא נשלחה, נסו שוב');
        $('doc').hidden = true; $('done').hidden = false; $('doneTitle').focus();
        window.scrollTo(0, 0);
      })
      .catch(function (x) { err.textContent = (x && x.message) || 'אין חיבור, נסו שוב'; })
      .then(function () { btn.disabled = false; btn.textContent = 'שליחת הבחירה'; });
  });

  $('again').onclick = function () { $('done').hidden = true; $('doc').hidden = false; $('pickForm').querySelector('input').focus(); };
})();
