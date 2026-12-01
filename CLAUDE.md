# Grill King website

Site for Grill King, a meat BBQ catering business ("לאכול כמו מלכים"). The old site is https://grillking.net/.

- Plain HTML/CSS/JS with no build step: `index.html`, `css/style.css`, `js/fire.js` (WebGL flames + embers), `js/main.js` (interactions + event builder).
- Run: `npm run dev` → http://localhost:3000 (zero-dependency `server.js`).
- Hebrew, RTL, dark "fire" theme. Fonts: Suez One (headings) + Heebo.
- Leads: the "בונים אירוע ביחד" builder and the contact form open WhatsApp to 052-6727364 (the only phone the owner wants shown — never add 054-5706821) and also POST the lead to a Google Apps Script web app (`google-apps-script/Code.gs`), which saves it to a Google Sheet and emails the owner. Set the `/exec` URL in `js/config.js` → `leadsEndpoint`. Setup guide: `google-apps-script/README.md`. Locally, `/__lead` on server.js is a mock endpoint that logs leads.
- Live since 2026-12-01: sheet "גריל קינג – פניות מהאתר" (https://docs.google.com/spreadsheets/d/1Nxa_Ga5Vq8peKf3ktRZZIop6BYUEZFN9NXFkUvHj-ck), Apps Script project "Grill King - פניות מהאתר". After you edit the script there, redeploy it with Manage deployments → edit → New version, so the URL stays the same.
- Prices and menu come from the 2026 quote PDF (G:\האחסון שלי\Grill king\הצעות מחיר לאירוע\הצעות מחיר 2026). Prices are per person, before VAT (18%).
- `_source/` holds extracted PDF pages and images. It's not served, and git ignores it.

## Hosting & domain
- GitHub: https://github.com/baruchbassa-beep/grill-king-website (branch `main`, public). GitHub Pages deploys from `main` / root. Every push goes live automatically, with no deploy limit.
- Temporary URL (live since 2026-12-01): https://baruchbassa-beep.github.io/grill-king-website/
- grillking.net: registered at GoDaddy (expires **2027-01-23** — must renew). DNS runs on Cloudflare (emerson/magali.ns.cloudflare.com), probably Veritiv's account (they built the old site). The records are proxied, so subdomains (mail., calendar., docs., sites., ftp.) can't be seen from outside.
- **Google Workspace (G Suite) email is live on the domain. It must not break.** Known records: MX aspmx.l.google.com (1), alt1/alt2.aspmx.l.google.com (5), aspmx2/aspmx3.googlemail.com (10). TXT `v=spf1 include:_spf.google.com ?all` and `google-site-verification=FNtpONJUBf__Hl6r3FJGMFCl8BrZ-d3fXT3PDD0vzhg`.
- Cutover plan (agreed 2026-12-01):
  1. Get the full Cloudflare zone export (from Veritiv) and the DNS records Workspace lists for the domain.
  2. Lower TTL.
  3. Preferred: stay on Cloudflare and change only `@` to the GitHub A records (185.199.108–111.153) and `www` to a CNAME for baruchbassa-beep.github.io.
  4. Only after that, add a CNAME file with `grillking.net`, set the custom domain in Pages and enforce HTTPS.
  5. Test email both ways, the site and a lead.
  Don't switch nameservers to GoDaddy without the full zone export.
