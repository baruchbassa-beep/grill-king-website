/**
 * GRILL KING – פניות מהאתר + CRM והצעות מחיר
 *
 * גיליונות:
 *   פניות   – כל פנייה מהאתר כמו שהיא (נשאר לתאימות ולצפייה מהירה)
 *   לידים   – רשומות ה-CRM (ליד/לקוח), עמודה אחרונה = JSON מלא
 *   הצעות   – הצעות מחיר, עמודה אחרונה = JSON מלא
 *   יומן    – תיעוד: הערות, שיחות, שליחות, צפייה, חתימה
 *   חתימות  – תמונת החתימה (data URL, מפוצל לכמה תאים)
 *   הגדרות  – קטלוג ומחירים, פרטי העסק, תנאים
 *
 * API (POST, גוף JSON כטקסט):
 *   בלי action          – ליד מהאתר (ציבורי)
 *   quote.get / quote.sign – דף החתימה באתר (ציבורי, לפי token)
 *   menu.get / menu.send   – דף "תפריט לבחירה" באתר (ציבורי, לפי pickToken נפרד)
 *   כל השאר             – תוכנת ה-CRM, דורש key (Script property CRM_KEY, נוצר ב-crmSetup)
 *
 * התקנה: ראו google-apps-script/README.md. אחרי כל שינוי: Deploy → Manage deployments → עריכה → New version.
 */

// מי יקבל מייל על כל פנייה/חתימה. ריק = בעל הגיליון.
var NOTIFY_EMAIL = '';

var SHEET_NAME = 'פניות';
var HEADERS = [
  'תאריך פנייה', 'מקור', 'שם', 'טלפון', 'אימייל', 'סוג אירוע', 'תאריך אירוע', 'שעה',
  'עיר', 'סוג מקום', 'אורחים', 'צמחונים', 'ילדים', 'מסלול', 'מחיר מסלול לאדם',
  'שדרוגים', 'הפקה וכשרות', 'הערכה לאדם', 'הערכה לפני מע"מ', 'הערכה כולל מע"מ', 'הערות', 'סטטוס'
];

var T = {
  leads:  { name: 'לידים',  headers: ['id', 'נוצר', 'מקור', 'שם', 'טלפון', 'אימייל', 'סוג אירוע', 'תאריך אירוע', 'עיר', 'אורחים', 'סטטוס', 'עודכן', 'data'] },
  quotes: { name: 'הצעות',  headers: ['id', 'token', 'מספר', 'ליד', 'לקוח', 'תאריך אירוע', 'סה"כ כולל מע"מ', 'סטטוס', 'נשלחה', 'נצפתה', 'נחתמה', 'חתם/ה', 'עודכן', 'data'] },
  log:    { name: 'יומן',   headers: ['id', 'זמן', 'ליד', 'הצעה', 'סוג', 'תוכן', 'ע"י'] },
  sigs:   { name: 'חתימות', headers: ['הצעה', 'זמן', 'שם', 'data1', 'data2', 'data3', 'data4'] },
  settings: { name: 'הגדרות', headers: ['key', 'value'] }
};

var QUOTE_STATUS = { draft: 'טיוטה', sent: 'נשלחה', viewed: 'נצפתה', signed: 'נחתמה', declined: 'בוטלה' };

/* ============================== ROUTER ============================== */

function doPost(e) {
  try {
    var d = JSON.parse((e && e.postData && e.postData.contents) || '{}');
    var a = d.action || '';
    if (!a) return json_(websiteLead_(d));
    if (a === 'quote.get') return json_(publicQuoteGet_(d));
    if (a === 'quote.sign') return json_(publicQuoteSign_(d));
    if (a === 'menu.get') return json_(publicMenuGet_(d));
    if (a === 'menu.send') return json_(publicMenuSend_(d));

    var key = PropertiesService.getScriptProperties().getProperty('CRM_KEY');
    if (!key || d.key !== key) return json_({ ok: false, error: 'unauthorized' });

    var api = {
      'ping': function () { return { ok: true }; },
      'sync': sync_,
      'lead.save': function (x) { return { ok: true, lead: leadSave_(x.lead, x.by) }; },
      'lead.delete': function (x) { deleteRow_(T.leads, x.id); log_(x.id, '', 'מחיקה', 'הליד נמחק', x.by); return { ok: true }; },
      'log.add': function (x) { return { ok: true, entry: log_(x.leadId, x.quoteId, x.type, x.text, x.by) }; },
      'quote.save': function (x) { return { ok: true, quote: quoteSave_(x.quote, x.by) }; },
      'quote.delete': function (x) { deleteRow_(T.quotes, x.id); return { ok: true }; },
      'quote.sent': function (x) { return { ok: true, quote: quoteMarkSent_(x.id, x.channel, x.to, x.by) }; },
      'quote.email': quoteEmail_,
      'quote.menuLink': function (x) { return { ok: true, quote: quoteMenuLink_(x.id, x.catalog, x.by) }; },
      'menu.sent': function (x) { return { ok: true, quote: menuMarkSent_(x.id, x.channel, x.to, x.by) }; },
      'quote.signature': function (x) { return { ok: true, signature: sigGet_(x.id) }; },
      'settings.save': function (x) { if (!x.name) throw new Error('missing name'); settingsSet_(x.name, x.value); return { ok: true }; }
    };
    if (!api[a]) return json_({ ok: false, error: 'unknown action ' + a });
    return json_(withLock_(function () { return api[a](d); }));
  } catch (err) {
    return json_({ ok: false, error: String(err && err.message || err) });
  }
}

// בדיקה מהדפדפן: פתיחת כתובת ה-Web App מחזירה ok
function doGet() { return json_({ ok: true, service: 'grill-king-leads', crm: true }); }

/* ============================ WEBSITE LEAD ============================ */

function websiteLead_(d) {
  // הגנה מספאם: שדה מלכודת שמשתמש אמיתי לא ממלא
  if (d.website) return { ok: true };
  if (!d.name || !d.phone) return { ok: false, error: 'missing name/phone' };

  withLock_(function () {
    sheet_().appendRow([
      new Date(), d.source || '', d.name, "'" + d.phone, d.email || '', d.type || '', d.date || '', d.time || '',
      d.city || '', d.venue || '', num_(d.guests), num_(d.veg), num_(d.kids), d.pkg || '', num_(d.pkgPrice),
      (d.addons || []).join(', '), (d.extras || []).join(', '), num_(d.perPerson), num_(d.total), num_(d.totalVat),
      d.notes || '', 'חדש'
    ]);
    var lead = leadSave_(leadFromWebsite_(d, new Date()), 'אתר');
    log_(lead.id, '', 'ליד', 'פנייה חדשה מהאתר (' + (d.source || 'אתר') + ')', 'אתר');
  });

  try { notify_(d); } catch (err) { /* המייל לא יפיל את קליטת הליד */ }
  return { ok: true };
}

function leadFromWebsite_(d, when) {
  return {
    source: d.source || 'אתר', createdAt: iso_(when), name: d.name, phone: String(d.phone || ''), email: d.email || '',
    eventType: d.type || '', eventDate: d.date || '', eventTime: d.time || '', city: d.city || '', venue: d.venue || '',
    guests: num_(d.guests), veg: num_(d.veg), kids: num_(d.kids), pkg: d.pkg || '', pkgPrice: num_(d.pkgPrice),
    addons: d.addons || [], extras: d.extras || [], estimate: num_(d.total), notes: d.notes || '', status: 'חדש'
  };
}

/* ================================ CRM ================================ */

function sync_() {
  return {
    ok: true,
    leads: readData_(T.leads),
    quotes: readData_(T.quotes),
    log: readRows_(T.log).map(function (r) { return { id: r[0], at: iso_(r[1]), leadId: r[2], quoteId: r[3], type: r[4], text: r[5], by: r[6] }; }),
    settings: settingsAll_(),
    serverTime: iso_(new Date())
  };
}

function leadSave_(lead, by) {
  if (!lead || !lead.name) throw new Error('lead.name required');
  var isNew = !lead.id;
  if (isNew) { lead.id = uid_('L'); lead.createdAt = lead.createdAt || iso_(new Date()); lead.status = lead.status || 'חדש'; }
  var prev = isNew ? null : findData_(T.leads, lead.id);
  lead.updatedAt = iso_(new Date());
  upsert_(T.leads, lead.id, [
    lead.id, dt_(lead.createdAt), lead.source || '', lead.name, "'" + (lead.phone || ''), lead.email || '', lead.eventType || '',
    lead.eventDate || '', lead.city || '', num_(lead.guests), lead.status || '', dt_(lead.updatedAt), JSON.stringify(lead)
  ]);
  if (isNew && by !== 'אתר') log_(lead.id, '', 'ליד', 'ליד חדש נוצר', by);
  if (prev && prev.status !== lead.status) log_(lead.id, '', 'סטטוס', (prev.status || '—') + ' ← ' + lead.status, by);
  return lead;
}

function quoteSave_(q, by) {
  if (!q || !q.leadId) throw new Error('quote.leadId required');
  var isNew = !q.id;
  if (isNew) {
    q.id = uid_('Q');
    q.token = token_();
    q.number = nextQuoteNumber_();
    q.createdAt = iso_(new Date());
    q.status = 'draft';
  } else {
    var prev = findData_(T.quotes, q.id);
    if (prev) { // שדות שרק השרת קובע
      q.token = prev.token; q.number = prev.number; q.createdAt = prev.createdAt;
      q.sentAt = prev.sentAt; q.viewedAt = prev.viewedAt; q.signedAt = prev.signedAt; q.signer = prev.signer;
      q.views = prev.views; q.viewCount = prev.viewCount; q.lastViewedAt = prev.lastViewedAt; q.sends = prev.sends; q.lastSentAt = prev.lastSentAt;
      q.pickToken = prev.pickToken; q.pickReply = prev.pickReply; q.pickSends = prev.pickSends; q.pickViews = prev.pickViews; q.pickViewedAt = prev.pickViewedAt;
      // הסטטוס נקבע בשרת (שליחה/צפייה/חתימה). מהתוכנה אפשר רק לבטל הצעה או להחזיר מבוטלת לטיוטה.
      if (prev.status === 'signed') throw new Error('הצעה חתומה נעולה לעריכה – צרו עותק חדש');
      if (q.status === 'declined') { /* ביטול */ }
      else if (prev.status === 'declined' && q.status === 'draft') { /* החזרה */ }
      else q.status = prev.status;
    }
  }
  q.updatedAt = iso_(new Date());
  quoteWrite_(q);
  log_(q.leadId, q.id, 'הצעה', (isNew ? 'נוצרה הצעת מחיר ' : 'עודכנה הצעת מחיר ') + q.number, by);
  return q;
}

function quoteWrite_(q) {
  var tot = q.totals || {};
  upsert_(T.quotes, q.id, [
    q.id, q.token, q.number, q.leadId, (q.customer && q.customer.name) || '', (q.event && q.event.date) || '',
    num_(tot.total), QUOTE_STATUS[q.status] || q.status || '', dt_(q.sentAt), dt_(q.viewedAt), dt_(q.signedAt),
    (q.signer && q.signer.name) || '', dt_(q.updatedAt), JSON.stringify(q)
  ]);
}

function quoteMarkSent_(id, channel, to, by) {
  var q = findData_(T.quotes, id);
  if (!q) throw new Error('quote not found');
  q.sentAt = q.sentAt || iso_(new Date());
  q.lastSentAt = iso_(new Date());
  if (q.status === 'draft') q.status = 'sent';
  q.sends = (q.sends || []).concat([{ at: iso_(new Date()), channel: channel, to: to || '' }]);
  quoteWrite_(q);
  log_(q.leadId, q.id, 'שליחה', 'הצעה ' + q.number + ' נשלחה ב' + channel + (to ? ' אל ' + to : ''), by);
  leadStatusAtLeast_(q.leadId, 'הצעה נשלחה', by);
  return q;
}

function quoteEmail_(x) {
  var q = findData_(T.quotes, x.id);
  if (!q) throw new Error('quote not found');
  if (!x.to) throw new Error('missing email');
  var s = settingsAll_();
  var co = s.company || {};
  var menu = x.kind === 'menu';
  if (menu && !q.pickToken) throw new Error('אין קישור לתפריט – צרו אותו קודם');
  var link = menu ? menuLink_(q, s) : signLink_(q, s);
  var html = '<div dir="rtl" style="font-family:Arial,sans-serif;font-size:15px;color:#222;line-height:1.6">' +
    esc_(x.message || '').replace(/\n/g, '<br>') +
    '<p style="margin:22px 0"><a href="' + link + '" style="background:#ea580c;color:#fff;padding:12px 22px;border-radius:10px;text-decoration:none;font-weight:bold">' + (menu ? 'לבחירת התפריט' : 'לצפייה בהצעה ולחתימה דיגיטלית') + '</a></p>' +
    '<p style="color:#888;font-size:13px">' + esc_(co.name || 'גריל קינג') + (co.phone ? ' · ' + esc_(co.phone) : '') + (co.website ? ' · ' + esc_(co.website) : '') + '</p></div>';
  var mail = {
    to: x.to, subject: x.subject || ((menu ? 'תפריט לבחירה' : 'הצעת מחיר ' + q.number) + ' – ' + (co.name || 'גריל קינג')),
    htmlBody: html, name: co.name || 'גריל קינג'
  };
  if (co.email) mail.replyTo = co.email;
  if (x.pdfBase64) mail.attachments = [Utilities.newBlob(Utilities.base64Decode(x.pdfBase64), 'application/pdf', x.pdfName || ('הצעת מחיר ' + q.number + '.pdf'))];
  MailApp.sendEmail(mail);
  return { ok: true, quote: menu ? menuMarkSent_(q.id, 'מייל', x.to, x.by) : quoteMarkSent_(q.id, 'מייל', x.to, x.by) };
}

/* ============================ PUBLIC (SIGN) ============================ */

function publicQuoteGet_(d) {
  var q = findQuoteByToken_(d.token);
  if (!q) return { ok: false, error: 'not found' };
  if (!d.preview) {
    // כל פתיחה נרשמת: זמן, מכשיר ודפדפן (מי בדיוק צפה – אי אפשר לדעת, הקישור לא מזהה אדם)
    withLock_(function () {
      q = findQuoteByToken_(d.token);
      var now = iso_(new Date()), dev = device_(d.ua);
      q.viewedAt = q.viewedAt || now;
      q.lastViewedAt = now;
      q.viewCount = (q.viewCount || 0) + 1;
      q.views = (q.views || []).concat([{ at: now, device: dev }]).slice(-50);
      if (q.status === 'sent' || q.status === 'draft') q.status = 'viewed';
      quoteWrite_(q);
      log_(q.leadId, q.id, 'צפייה', 'הצעה ' + q.number + ' נפתחה (צפייה ' + q.viewCount + ') · ' + dev, 'לקוח');
    });
  }
  var s = settingsAll_();
  return { ok: true, quote: publicQuote_(q), company: s.company || {}, terms: q.terms || s.terms || '', signature: q.signedAt ? sigGet_(q.id) : null };
}

function publicQuoteSign_(d) {
  var name = String(d.name || '').trim();
  var sig = String(d.signature || '');
  if (!name || sig.indexOf('data:image/') !== 0) return { ok: false, error: 'missing name/signature' };
  if (sig.length > 180000) return { ok: false, error: 'signature too large' };
  var out = withLock_(function () {
    var q = findQuoteByToken_(d.token);
    if (!q) return { ok: false, error: 'not found' };
    if (q.status === 'signed') return { ok: true, already: true, quote: publicQuote_(q) };
    if (q.status === 'declined') return { ok: false, error: 'cancelled' };
    var now = new Date();
    q.status = 'signed';
    q.signedAt = iso_(now);
    q.viewedAt = q.viewedAt || iso_(now);
    q.signer = { name: name, id: String(d.idNumber || ''), ua: String(d.ua || '').slice(0, 200) };
    quoteWrite_(q);
    var parts = sig.match(/[\s\S]{1,45000}/g) || [];
    upsert_(T.sigs, q.id, [q.id, now, name].concat(parts.slice(0, 4)));
    log_(q.leadId, q.id, 'חתימה', '✍️ ' + name + ' חתם/ה על הצעה ' + q.number, 'לקוח');
    leadStatusAtLeast_(q.leadId, 'נחתם', 'לקוח');
    return { ok: true, quote: publicQuote_(q), _q: q };
  });
  if (out._q) { try { notifySigned_(out._q); } catch (e) {} delete out._q; }
  return out;
}

function device_(ua) {
  ua = String(ua || '');
  if (!ua) return 'מכשיר לא ידוע';
  var kind = /iPad|Tablet/i.test(ua) ? 'טאבלט' : /Mobi|Android|iPhone/i.test(ua) ? 'נייד' : 'מחשב';
  var os = /iPhone|iPad|iOS/i.test(ua) ? 'iOS' : /Android/i.test(ua) ? 'Android' : /Windows/i.test(ua) ? 'Windows' : /Mac OS/i.test(ua) ? 'Mac' : '';
  var br = /WhatsApp/i.test(ua) ? 'וואטסאפ' : /FBAN|FBAV|Instagram/i.test(ua) ? 'פייסבוק/אינסטגרם' : /Edg\//.test(ua) ? 'Edge' : /SamsungBrowser/.test(ua) ? 'Samsung' :
    /CriOS|Chrome\//.test(ua) ? 'Chrome' : /Firefox|FxiOS/.test(ua) ? 'Firefox' : /Safari/.test(ua) ? 'Safari' : '';
  return [kind, os, br].filter(String).join(' · ');
}

function publicQuote_(q) {
  var p = JSON.parse(JSON.stringify(q));
  delete p.views; delete p.viewCount; delete p.lastViewedAt;
  delete p.leadId; delete p.internalNotes; delete p.sends; delete p.token;
  if (p.signer) delete p.signer.ua;
  return p;
}

function findQuoteByToken_(token) {
  if (!token || String(token).length < 16) return null;
  var sh = tab_(T.quotes), n = sh.getLastRow();
  if (n < 2) return null;
  var tokens = sh.getRange(2, 2, n - 1, 1).getValues();
  for (var i = 0; i < tokens.length; i++) {
    if (tokens[i][0] === token) return JSON.parse(sh.getRange(i + 2, T.quotes.headers.length).getValue());
  }
  return null;
}

function sigGet_(quoteId) {
  var sh = tab_(T.sigs), n = sh.getLastRow();
  if (n < 2) return null;
  var ids = sh.getRange(2, 1, n - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) {
    if (ids[i][0] === quoteId) {
      var r = sh.getRange(i + 2, 1, 1, T.sigs.headers.length).getValues()[0];
      return { name: r[2], at: iso_(r[1]), image: r.slice(3).join('') };
    }
  }
  return null;
}

function signLink_(q, s) {
  var base = ((s || settingsAll_()).signBaseUrl || 'https://grillking.net/q/').replace(/#.*$/, '');
  return base + '#' + q.token;
}

/* ========================= MENU TO PICK FROM ========================= */
// "תפריט לבחירה": הלקוח רואה את כל התפריט, מסמן מה הוא רוצה ושולח. התשובה נשמרת בהצעה (pickReply)
// ובתוכנה מחילים אותה על ההצעה. הקישור משתמש ב-pickToken נפרד, כך שאי אפשר לחתום דרכו.

function quoteMenuLink_(id, catalog, by) {
  var q = findData_(T.quotes, id);
  if (!q) throw new Error('quote not found');
  if (q.status === 'signed') throw new Error('ההצעה כבר נחתמה');
  q.pickToken = q.pickToken || token_();
  if (catalog) q.pickCatalog = catalog;
  q.updatedAt = iso_(new Date());
  quoteWrite_(q);
  return q;
}

function menuMarkSent_(id, channel, to, by) {
  var q = findData_(T.quotes, id);
  if (!q || !q.pickToken) throw new Error('quote not found');
  q.pickSends = (q.pickSends || []).concat([{ at: iso_(new Date()), channel: channel, to: to || '' }]);
  quoteWrite_(q);
  log_(q.leadId, q.id, 'שליחה', 'תפריט לבחירה (הצעה ' + q.number + ') נשלח ב' + channel + (to ? ' אל ' + to : ''), by);
  leadStatusAtLeast_(q.leadId, 'בטיפול', by);
  return q;
}

function menuLink_(q, s) {
  var base = ((s || settingsAll_()).signBaseUrl || 'https://grillking.net/q/').replace(/#.*$/, '');
  if (!/\/$/.test(base)) base += '/';
  return base + 'menu/#' + q.pickToken;
}

function findQuoteByPickToken_(token) {
  if (!token || String(token).length < 16 || !/^[a-f0-9]+$/i.test(token)) return null;
  var sh = tab_(T.quotes), n = sh.getLastRow(), col = T.quotes.headers.length;
  if (n < 2) return null;
  var data = sh.getRange(2, col, n - 1, 1).getValues(), needle = '"pickToken":"' + token + '"';
  for (var i = 0; i < data.length; i++) if (String(data[i][0]).indexOf(needle) >= 0) return JSON.parse(data[i][0]);
  return null;
}

function publicMenu_(q) {
  var c = q.customer || {};
  return {
    number: q.number, status: q.status, customer: { name: c.name || '' }, event: q.event || {},
    packageId: q.packageId || '', packageName: q.packageName || '', picks: q.picks || {}, removed: q.removed || [], vatRate: q.vatRate,
    extras: (q.lines || []).filter(function (l) { return l.extraId; }).map(function (l) { return l.extraId; }),
    catalog: q.pickCatalog || null, reply: q.pickReply || null
  };
}

function publicMenuGet_(d) {
  var q = findQuoteByPickToken_(d.token);
  if (!q) return { ok: false, error: 'not found' };
  if (!d.preview) {
    withLock_(function () {
      q = findQuoteByPickToken_(d.token);
      var now = iso_(new Date()), dev = device_(d.ua);
      q.pickViewedAt = q.pickViewedAt || now;
      q.pickViews = (q.pickViews || 0) + 1;
      quoteWrite_(q);
      log_(q.leadId, q.id, 'צפייה', 'התפריט לבחירה (הצעה ' + q.number + ') נפתח (צפייה ' + q.pickViews + ') · ' + dev, 'לקוח');
    });
  }
  var s = settingsAll_();
  return { ok: true, menu: publicMenu_(q), company: s.company || {} };
}

function publicMenuSend_(d) {
  var str = function (v, max) { return String(v == null ? '' : v).trim().slice(0, max); };
  var name = str(d.name, 100);
  if (name.length < 2) return { ok: false, error: 'missing name' };
  var out = withLock_(function () {
    var q = findQuoteByPickToken_(d.token);
    if (!q) return { ok: false, error: 'not found' };
    if (q.status === 'signed' || q.status === 'declined') return { ok: false, error: 'closed' };
    var cat = q.pickCatalog || { menu: [], extras: [] };
    // v2: הלקוח בוחר מסלול. v1 (קישורים ישנים): מסלול אחד קבוע
    var pkg;
    if (cat.packages) {
      pkg = cat.packages.filter(function (p) { return p.id === str(d.packageId, 40); })[0];
      if (!pkg) return { ok: false, error: 'missing package' };
    } else {
      pkg = { id: q.packageId || '', name: q.packageName || '', limits: cat.limits || {}, hideExtras: [] };
    }
    var lim = pkg.limits || {}, hasLim = Object.keys(lim).length > 0;
    // רק מנות ותוספות שהופיעו בדף נשמרות, ולא יותר ממה שהמסלול מאפשר
    var picks = {}, inPicks = d.picks || {};
    (cat.menu || []).forEach(function (g) {
      if (hasLim && !lim[g.id] && g.id !== 'veg') return;
      var allowed = (g.items || []).concat((q.picks || {})[g.id] || []);
      var got = (inPicks[g.id] || []).map(function (i) { return str(i, 100); }).filter(function (i) { return allowed.indexOf(i) >= 0; });
      if (lim[g.id]) got = got.slice(0, Number(lim[g.id]));
      if (got.length) picks[g.id] = got;
    });
    var hide = pkg.hideExtras || [];
    var ids = (cat.extras || []).map(function (x) { return x.id; }).filter(function (i) { return hide.indexOf(i) < 0; });
    var extras = (d.extras || []).map(function (i) { return str(i, 40); }).filter(function (i) { return ids.indexOf(i) >= 0; });
    var reply = { at: iso_(new Date()), name: name, packageId: pkg.id, packageName: pkg.name, picks: picks, extras: extras, notes: str(d.notes, 2000), count: ((q.pickReply && q.pickReply.count) || 0) + 1 };
    q.pickReply = reply;
    quoteWrite_(q);
    log_(q.leadId, q.id, 'בחירה', '📋 ' + name + ' שלח/ה בחירת תפריט להצעה ' + q.number + (reply.count > 1 ? ' (עדכון ' + reply.count + ')' : ''), 'לקוח');
    return { ok: true, _q: q };
  });
  if (out._q) { try { notifyMenu_(out._q); } catch (e) {} delete out._q; }
  return out;
}

/* =============================== LOG =============================== */

function log_(leadId, quoteId, type, text, by) {
  var e = { id: uid_('E'), at: iso_(new Date()), leadId: leadId || '', quoteId: quoteId || '', type: type || 'הערה', text: text || '', by: by || '' };
  tab_(T.log).appendRow([e.id, new Date(), e.leadId, e.quoteId, e.type, e.text, e.by]);
  return e;
}

var LEAD_ORDER = ['חדש', 'בטיפול', 'הצעה נשלחה', 'נחתם', 'לקוח'];
function leadStatusAtLeast_(leadId, status, by) {
  var lead = findData_(T.leads, leadId);
  if (!lead) return;
  var cur = LEAD_ORDER.indexOf(lead.status);
  if (lead.status === 'לא רלוונטי' || cur < LEAD_ORDER.indexOf(status)) { lead.status = status; leadSave_(lead, by); }
}

/* ============================= SETTINGS ============================= */

function settingsAll_() {
  var out = {};
  readRows_(T.settings).forEach(function (r) { try { out[r[0]] = JSON.parse(r[1]); } catch (e) { out[r[0]] = r[1]; } });
  return out;
}
function settingsSet_(key, value) { upsert_(T.settings, key, [key, JSON.stringify(value)]); }

/* ============================ SHEET HELPERS ============================ */

function tab_(t) {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(t.name);
  if (!sh) {
    sh = ss.insertSheet(t.name);
    sh.appendRow(t.headers);
    sh.getRange(1, 1, 1, t.headers.length).setFontWeight('bold').setBackground('#2a1006').setFontColor('#ffd36b');
    sh.setFrozenRows(1);
    sh.setRightToLeft(true);
  }
  return sh;
}

function readRows_(t) {
  var sh = tab_(t), n = sh.getLastRow();
  return n < 2 ? [] : sh.getRange(2, 1, n - 1, t.headers.length).getValues();
}

function readData_(t) {
  var col = t.headers.length;
  return readRows_(t).map(function (r) { try { return JSON.parse(r[col - 1]); } catch (e) { return null; } }).filter(Boolean);
}

function rowOf_(t, id) {
  var sh = tab_(t), n = sh.getLastRow();
  if (n < 2) return 0;
  var ids = sh.getRange(2, 1, n - 1, 1).getValues();
  for (var i = 0; i < ids.length; i++) if (String(ids[i][0]) === String(id)) return i + 2;
  return 0;
}

function findData_(t, id) {
  var r = rowOf_(t, id);
  if (!r) return null;
  return JSON.parse(tab_(t).getRange(r, t.headers.length).getValue());
}

function upsert_(t, id, values) {
  var sh = tab_(t), r = rowOf_(t, id);
  while (values.length < t.headers.length) values.push('');
  if (r) sh.getRange(r, 1, 1, values.length).setValues([values]);
  else sh.appendRow(values);
}

function deleteRow_(t, id) { var r = rowOf_(t, id); if (r) tab_(t).deleteRow(r); }

function nextQuoteNumber_() {
  var year = new Date().getFullYear();
  var max = 0;
  readRows_(T.quotes).forEach(function (r) {
    var m = String(r[2]).match(/^(\d{4})-(\d+)$/);
    if (m && +m[1] === year) max = Math.max(max, +m[2]);
  });
  return year + '-' + ('00' + (max + 1)).slice(-3);
}

function withLock_(fn) {
  var lock = LockService.getScriptLock();
  lock.waitLock(20000);
  try { return fn(); } finally { lock.releaseLock(); }
}

function sheet_() {
  var ss = SpreadsheetApp.getActiveSpreadsheet();
  var sh = ss.getSheetByName(SHEET_NAME) || ss.insertSheet(SHEET_NAME);
  if (sh.getLastRow() === 0) {
    sh.appendRow(HEADERS);
    sh.getRange(1, 1, 1, HEADERS.length).setFontWeight('bold').setBackground('#2a1006').setFontColor('#ffd36b');
    sh.setFrozenRows(1);
    sh.setRightToLeft(true);
    sh.getRange('A:A').setNumberFormat('dd/MM/yyyy HH:mm');
    sh.getRange('S:T').setNumberFormat('₪#,##0');
  }
  return sh;
}

/* =============================== EMAILS =============================== */

function notify_(d) {
  var to = NOTIFY_EMAIL || Session.getEffectiveUser().getEmail();
  if (!to) return;
  var money = function (n) { return n ? '₪' + Number(n).toLocaleString('he-IL') : '—'; };
  var rows = [
    ['שם', d.name], ['טלפון', d.phone], ['אימייל', d.email], ['סוג אירוע', d.type],
    ['תאריך', [d.date, d.time].filter(String).join(' · ')], ['מיקום', [d.city, d.venue].filter(String).join(' · ')],
    ['אורחים', d.guests + (d.veg ? ' (צמחונים: ' + d.veg + ')' : '') + (d.kids ? ' (ילדים: ' + d.kids + ')' : '')],
    ['מסלול', d.pkg ? d.pkg + ' – ' + money(d.pkgPrice) + ' לאדם' : ''],
    ['שדרוגים', (d.addons || []).join(', ')], ['ציוד וכשרות', (d.extras || []).join(', ')],
    ['הערכה', d.total ? money(d.total) + ' + מע"מ (' + money(d.perPerson) + ' לאדם)' : ''],
    ['הערות', d.notes], ['מקור', d.source]
  ].filter(function (r) { return r[1]; });

  var phone = String(d.phone || '').replace(/\D/g, '').replace(/^0/, '972');
  var html = '<div dir="rtl" style="font-family:Arial,sans-serif;font-size:15px;color:#222">' +
    '<h2 style="color:#c2410c;margin:0 0 12px">👑 פנייה חדשה מהאתר</h2><table cellpadding="6" style="border-collapse:collapse">' +
    rows.map(function (r) { return '<tr><td style="color:#777;white-space:nowrap">' + esc_(r[0]) + '</td><td><b>' + esc_(r[1]) + '</b></td></tr>'; }).join('') +
    '</table><p style="margin-top:16px"><a href="tel:' + esc_(d.phone) + '">📞 להתקשר</a> &nbsp;|&nbsp; ' +
    '<a href="https://wa.me/' + phone + '">💬 וואטסאפ ללקוח</a> &nbsp;|&nbsp; <a href="' + SpreadsheetApp.getActiveSpreadsheet().getUrl() + '">📊 לגיליון</a></p></div>';

  MailApp.sendEmail({
    to: to,
    subject: '🔥 פנייה חדשה: ' + d.name + (d.type ? ' – ' + d.type : '') + (d.guests ? ' – ' + d.guests + ' אורחים' : ''),
    htmlBody: html,
    replyTo: d.email || undefined,
    name: 'Grill King – אתר'
  });
}

function notifySigned_(q) {
  var to = NOTIFY_EMAIL || Session.getEffectiveUser().getEmail();
  if (!to) return;
  var c = q.customer || {}, ev = q.event || {}, tot = q.totals || {};
  MailApp.sendEmail({
    to: to,
    subject: '✍️ הצעה ' + q.number + ' נחתמה – ' + (c.name || ''),
    htmlBody: '<div dir="rtl" style="font-family:Arial,sans-serif;font-size:15px">' +
      '<h2 style="color:#15803d;margin:0 0 10px">✍️ הצעת מחיר נחתמה!</h2>' +
      '<p><b>' + esc_(q.signer.name) + '</b> חתם/ה על הצעה <b>' + esc_(q.number) + '</b></p>' +
      '<p>' + esc_(c.name || '') + ' · ' + esc_(c.phone || '') + '<br>' + esc_(ev.type || '') + ' · ' + esc_(ev.date || '') + ' · ' + esc_(ev.guests || '') + ' אורחים<br>' +
      'סה"כ כולל מע"מ: <b>₪' + Number(tot.total || 0).toLocaleString('he-IL') + '</b></p></div>',
    name: 'Grill King – CRM'
  });
}

function notifyMenu_(q) {
  var to = NOTIFY_EMAIL || Session.getEffectiveUser().getEmail();
  if (!to) return;
  var r = q.pickReply, cat = q.pickCatalog || {}, c = q.customer || {}, ev = q.event || {};
  var rows = (cat.menu || []).filter(function (g) { return r.picks[g.id]; }).map(function (g) { return [g.title, r.picks[g.id].join(', ')]; });
  var ex = (cat.extras || []).filter(function (x) { return r.extras.indexOf(x.id) >= 0; }).map(function (x) { return x.name; });
  if (r.packageName) rows.unshift(['מסלול', r.packageName]);
  if (ex.length) rows.push(['תוספות ושדרוגים', ex.join(', ')]);
  if (r.notes) rows.push(['הערות', r.notes]);
  MailApp.sendEmail({
    to: to,
    subject: '📋 ' + (c.name || r.name) + ' בחר/ה תפריט' + (ev.type ? ' – ' + ev.type : '') + (ev.guests ? ' – ' + ev.guests + ' סועדים' : ''),
    htmlBody: '<div dir="rtl" style="font-family:Arial,sans-serif;font-size:15px;color:#222">' +
      '<h2 style="color:#c2410c;margin:0 0 10px">📋 בחירת תפריט מהלקוח</h2>' +
      '<p><b>' + esc_(r.name) + '</b> שלח/ה בחירה להצעה <b>' + esc_(q.number) + '</b>' + (r.count > 1 ? ' (עדכון ' + r.count + ')' : '') + '</p>' +
      '<table cellpadding="6" style="border-collapse:collapse">' + rows.map(function (x) { return '<tr><td style="color:#777;white-space:nowrap;vertical-align:top">' + esc_(x[0]) + '</td><td><b>' + esc_(x[1]) + '</b></td></tr>'; }).join('') + '</table>' +
      '<p style="color:#777">בתוכנה: פתחו את ההצעה ולחצו "החלה על ההצעה".</p></div>',
    name: 'Grill King – CRM'
  });
}

/* =============================== UTILS =============================== */

function num_(v) { return v === '' || v == null || isNaN(Number(v)) ? '' : Number(v); }
function esc_(s) { return String(s == null ? '' : s).replace(/[&<>"]/g, function (c) { return { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' }[c]; }); }
function json_(o) { return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON); }
function iso_(v) { if (!v) return ''; var d = v instanceof Date ? v : new Date(v); return isNaN(d) ? String(v) : d.toISOString(); }
function dt_(v) { if (!v) return ''; var d = new Date(v); return isNaN(d) ? v : d; }
function uid_(p) { return p + Utilities.getUuid().replace(/-/g, '').slice(0, 12); }
function token_() { return (Utilities.getUuid() + Utilities.getUuid()).replace(/-/g, ''); }

/* ============================ SETUP / TESTS ============================ */

/**
 * הרצה חד-פעמית מהעורך: יוצר את גיליונות ה-CRM, מייבא את הפניות הקיימות כלידים,
 * ויוצר מפתח גישה לתוכנה. המפתח מודפס ביומן הביצוע (Execution log).
 */
function crmSetup() {
  var props = PropertiesService.getScriptProperties();
  var key = props.getProperty('CRM_KEY');
  if (!key) { key = token_(); props.setProperty('CRM_KEY', key); }
  [T.leads, T.quotes, T.log, T.sigs, T.settings].forEach(tab_);

  if (readRows_(T.leads).length === 0) {
    var src = sheet_(), n = src.getLastRow();
    if (n > 1) {
      src.getRange(2, 1, n - 1, HEADERS.length).getValues().forEach(function (r) {
        var d = { source: r[1], name: r[2], phone: String(r[3]), email: r[4], type: r[5], date: fmtDate_(r[6]), time: r[7],
          city: r[8], venue: r[9], guests: r[10], veg: r[11], kids: r[12], pkg: r[13], pkgPrice: r[14],
          addons: r[15] ? String(r[15]).split(', ') : [], extras: r[16] ? String(r[16]).split(', ') : [], total: r[18], notes: r[20] };
        if (!d.name) return;
        var lead = leadSave_(leadFromWebsite_(d, r[0]), 'ייבוא');
        log_(lead.id, '', 'ליד', 'יובא מגיליון הפניות', 'ייבוא');
      });
    }
  }
  Logger.log('CRM_KEY=' + key);
  return key;
}

function fmtDate_(v) { return v instanceof Date ? Utilities.formatDate(v, 'Asia/Jerusalem', 'yyyy-MM-dd') : String(v || ''); }

// הרצה ידנית מהעורך כדי לאשר הרשאות ולבדוק שהכל עובד
function testLead() {
  doPost({ postData: { contents: JSON.stringify({
    source: 'בדיקה', name: 'בדיקה', phone: '050-0000000', type: 'יום הולדת', guests: 40,
    pkg: 'גולד', pkgPrice: 260, perPerson: 260, total: 10400, totalVat: 12272, notes: 'פנייה לבדיקה – אפשר למחוק'
  }) } });
}
