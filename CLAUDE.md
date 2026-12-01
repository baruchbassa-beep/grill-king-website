# Grill King website

Site for Grill King, a meat BBQ catering business ("לאכול כמו מלכים"). The old site is https://grillking.net/.

- Plain HTML/CSS/JS with no build step: `index.html`, `css/style.css`, `js/fire.js` (WebGL flames + embers), `js/main.js` (interactions + event builder).
- Run: `npm run dev` → http://localhost:3000 (zero-dependency `server.js`).
- Hebrew, RTL, dark "fire" theme. Fonts: Suez One (headings) + Heebo.
- Leads: the "בונים אירוע ביחד" builder and the contact form open WhatsApp to 052-6727364 (the only phone the owner wants shown — never add 054-5706821) and also POST the lead to a Google Apps Script web app (`google-apps-script/Code.gs`), which saves it to a Google Sheet and emails the owner. Set the `/exec` URL in `js/config.js` → `leadsEndpoint`. Setup guide: `google-apps-script/README.md`. Locally, `/__lead` on server.js is a mock endpoint that logs leads.
- Live since 2026-12-01: sheet "גריל קינג – פניות מהאתר" (https://docs.google.com/spreadsheets/d/1Nxa_Ga5Vq8peKf3ktRZZIop6BYUEZFN9NXFkUvHj-ck), Apps Script project "Grill King - פניות מהאתר". After you edit the script there, redeploy it with Manage deployments → edit → New version, so the URL stays the same.
- Prices and menu come from the 2026 quote PDF (G:\האחסון שלי\Grill king\הצעות מחיר לאירוע\הצעות מחיר 2026). Prices are per person, before VAT (18%).
- `_source/` holds extracted PDF pages and images. It's not served.
