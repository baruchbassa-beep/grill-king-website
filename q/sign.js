/* Grill King – online quote viewing + digital signature (grillking.net/q/#<token>) */
(function () {
  'use strict';
  var EP = (window.GK_CONFIG || {}).leadsEndpoint;
  var token = location.hash.replace(/^#/, '').trim();
  var $ = function (id) { return document.getElementById(id); };
  var data = null;

  function post(body) {
    return fetch(EP, { method: 'POST', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: JSON.stringify(body) })
      .then(function (r) { return r.json(); });
  }

  function fail(msg) {
    $('state').innerHTML = '<h2>😕 ' + msg + '</h2><p>לשאלות: <a href="tel:0526727364">052-6727364</a></p>';
  }

  function show(d) {
    data = d;
    $('state').hidden = true;
    $('doc').hidden = false;
    $('doc').innerHTML = GKQuote.render(d.quote, { company: d.quote.company || d.company, terms: d.terms, logo: '../assets/img/logo-dark.png', signature: d.signature });
    document.title = 'הצעת מחיר ' + (d.quote.number || '') + ' | גריל קינג';
    var st = d.quote.status;
    $('tools').hidden = false;
    if (st === 'signed') { $('signBox').hidden = true; $('done').hidden = false; $('tools').hidden = true; }
    else if (st === 'declined') { $('signBox').hidden = true; $('doc').insertAdjacentHTML('afterend', '<div class="state" style="margin-top:16px"><h2>ההצעה בוטלה</h2><p>לקבלת הצעה מעודכנת: <a href="tel:0526727364">052-6727364</a></p></div>'); }
    else { $('signBox').hidden = false; if (d.quote.customer && d.quote.customer.name && !$('sName').value) $('sName').value = d.quote.customer.name; setupPad(); }
  }

  if (!EP || token.length < 16) return fail('הקישור לא תקין');
  post({ action: 'quote.get', token: token, ua: navigator.userAgent })
    .then(function (r) { if (!r.ok) return fail(r.error === 'not found' ? 'ההצעה לא נמצאה' : 'אירעה שגיאה, נסו שוב'); show(r); })
    .catch(function () { fail('אין חיבור. נסו לרענן את הדף'); });

  /* ---------- signature pad ---------- */
  var pad, ctx, drawing = false, hasInk = false, last = null, ready = false;
  function setupPad() {
    if (ready) return; ready = true;
    pad = $('pad'); ctx = pad.getContext('2d');
    var size = function () {
      var r = pad.getBoundingClientRect(), dpr = Math.max(1, window.devicePixelRatio || 1);
      if (!r.width) return; // hidden while typing a signature
      var img = hasInk ? pad.toDataURL() : null;
      pad.width = r.width * dpr; pad.height = r.height * dpr;
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      ctx.lineWidth = 2.6; ctx.lineCap = 'round'; ctx.lineJoin = 'round'; ctx.strokeStyle = '#1c1917';
      if (img) { var i = new Image(); i.onload = function () { ctx.drawImage(i, 0, 0, r.width, r.height); }; i.src = img; }
    };
    size(); window.addEventListener('resize', size);
    var pos = function (e) { var r = pad.getBoundingClientRect(); return { x: e.clientX - r.left, y: e.clientY - r.top }; };
    pad.addEventListener('pointerdown', function (e) { e.preventDefault(); pad.setPointerCapture(e.pointerId); drawing = true; last = pos(e); ctx.beginPath(); ctx.arc(last.x, last.y, 1.2, 0, Math.PI * 2); ctx.fill(); mark(); });
    pad.addEventListener('pointermove', function (e) {
      if (!drawing) return; e.preventDefault();
      var p = pos(e); ctx.beginPath(); ctx.moveTo(last.x, last.y);
      var mx = (last.x + p.x) / 2, my = (last.y + p.y) / 2; ctx.quadraticCurveTo(last.x, last.y, mx, my); ctx.lineTo(p.x, p.y); ctx.stroke(); last = p; mark();
    });
    ['pointerup', 'pointercancel', 'pointerleave'].forEach(function (ev) { pad.addEventListener(ev, function () { drawing = false; }); });
    $('padClear').onclick = function () { ctx.clearRect(0, 0, pad.width, pad.height); hasInk = false; $('padHint').hidden = false; };
  }
  function mark() { hasInk = true; $('padHint').hidden = true; }

  /* ---------- typed signature (for anyone who can't draw) ---------- */
  function typing() { return document.querySelector('[name=mode]:checked').value === 'type'; }
  Array.prototype.forEach.call(document.querySelectorAll('[name=mode]'), function (r) {
    r.addEventListener('change', function () { $('typedBox').hidden = !typing(); $('padBox').hidden = typing(); if (!typing()) window.dispatchEvent(new Event('resize')); });
  });
  $('sTyped').addEventListener('input', function () { $('typedView').textContent = this.value; });
  function typedImage(text) {
    // The picture says it was typed, so it can't be mistaken for a drawn signature.
    var c = document.createElement('canvas'), x = c.getContext('2d'), size = 48;
    c.width = 520; c.height = 130;
    x.direction = 'rtl'; x.textAlign = 'center'; x.fillStyle = '#1c1917';
    do { x.font = size + 'px "Suez One", serif'; size -= 2; } while (x.measureText(text).width > 490 && size > 12);
    x.fillText(text, 260, 66, 500);
    x.font = '18px Heebo, Arial, sans-serif'; x.fillStyle = '#57483e'; x.fillText('חתימה בהקלדה', 260, 112);
    return c.toDataURL('image/png');
  }

  function signatureImage() {
    if (typing()) return typedImage($('sTyped').value.trim());
    // Trim to the ink and scale down so it stays small.
    var w = pad.width, h = pad.height, px = ctx.getImageData(0, 0, w, h).data, minX = w, minY = h, maxX = 0, maxY = 0;
    for (var y = 0; y < h; y += 2) for (var x = 0; x < w; x += 2) if (px[(y * w + x) * 4 + 3] > 20) { if (x < minX) minX = x; if (x > maxX) maxX = x; if (y < minY) minY = y; if (y > maxY) maxY = y; }
    if (maxX <= minX) return '';
    var pad2 = 12; minX = Math.max(0, minX - pad2); minY = Math.max(0, minY - pad2); maxX = Math.min(w, maxX + pad2); maxY = Math.min(h, maxY + pad2);
    var sw = maxX - minX, sh = maxY - minY, scale = Math.min(1, 520 / sw, 180 / sh);
    var c = document.createElement('canvas'); c.width = Math.round(sw * scale); c.height = Math.round(sh * scale);
    c.getContext('2d').drawImage(pad, minX, minY, sw, sh, 0, 0, c.width, c.height);
    return c.toDataURL('image/png');
  }

  $('signForm').addEventListener('submit', function (e) {
    e.preventDefault();
    var err = $('sErr'); err.textContent = '';
    var name = $('sName').value.trim();
    var bad = function (el, msg) { err.textContent = msg; el.setAttribute('aria-invalid', 'true'); el.focus(); };
    ['sName', 'sTyped', 'sAgree'].forEach(function (i) { $(i).removeAttribute('aria-invalid'); });
    if (name.length < 2) return bad($('sName'), 'נא למלא שם מלא');
    if (typing() && $('sTyped').value.trim().length < 2) return bad($('sTyped'), 'נא להקליד את שמכם כחתימה');
    if (!typing() && !hasInk) { err.textContent = 'נא לחתום באזור החתימה, או לבחור בהקלדת השם'; return; }
    if (!$('sAgree').checked) return bad($('sAgree'), 'נא לאשר שקראת את ההצעה והתנאים');
    var btn = $('sGo'); btn.disabled = true; btn.textContent = 'שולח…';
    post({ action: 'quote.sign', token: token, name: name, idNumber: $('sId').value.trim(), signature: signatureImage(), ua: navigator.userAgent })
      .then(function (r) {
        if (!r.ok) throw new Error(r.error === 'cancelled' ? 'ההצעה בוטלה' : 'החתימה לא נשמרה');
        return post({ action: 'quote.get', token: token, preview: true }).then(function (g) { show(g.ok ? g : data); $('doneTitle').focus(); });
      })
      .catch(function (x) { err.textContent = (x && x.message) || 'אירעה שגיאה, נסו שוב'; btn.disabled = false; btn.textContent = 'אישור וחתימה'; });
  });
})();
