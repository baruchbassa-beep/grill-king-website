# Grill King website

Site for Grill King, a meat BBQ catering business ("לאכול כמו מלכים"). This new site replaced the old Veritiv-built one at https://grillking.net/ on 2026-12-01.

- Plain HTML/CSS/JS with no build step: `index.html`, `css/style.css`, `js/fire.js` (WebGL flames + embers), `js/main.js` (interactions + event builder).
- Run: `npm run dev` → http://localhost:3000 (zero-dependency `server.js`).
- Hebrew, RTL, dark "fire" theme. Fonts: Suez One (headings) + Heebo.
- Leads: the "בונים אירוע ביחד" builder and the contact form open WhatsApp to 052-6727364 (the only phone the owner wants shown — never add 054-5706821) and also POST the lead to a Google Apps Script web app (`google-apps-script/Code.gs`), which saves it to a Google Sheet and emails the owner. Set the `/exec` URL in `js/config.js` → `leadsEndpoint`. Setup guide: `google-apps-script/README.md`. Locally, `/__lead` on server.js is a mock endpoint that logs leads.
- Backend lives in the **info@grillking.net** Google account (moved 2026-12-01 so all mail goes out from info@; nothing may depend on baruchbassa@gmail.com): sheet "גריל קינג – לידים והצעות מחיר (CRM)" (https://docs.google.com/spreadsheets/d/1hgFzFpb1p0gwUIf6uVPVTCdmSc8m6nhg9EVc8CE7X1s), bound Apps Script project 18jU1axnlcemfxWZtIszKgmci7ZXFj5J2prRDQROgpYOeAKVeBUBTspEx (open with Chrome account info@ = script.google.com/u/1). After you edit the script there, redeploy with Manage deployments → edit → New version, so the URL stays the same. The old sheet/script in baruchbassa@gmail.com (1Nxa_Ga5…) is retired — don't use it.
- CRM (since 2026-12-01): desktop app in `C:\Users\WIN\Documents\GRILL KING CRM` (see its CLAUDE.md). The same Apps Script is its backend (sheets לידים/הצעות/יומן/חתימות/הגדרות; access key = Script property `CRM_KEY`, never commit it). `q/` is the customer quote-signing page (grillking.net/q/#token). `q/menu/` is the "menu to pick from" page (grillking.net/q/menu/#pickToken, a separate token that can't sign): the customer picks a package (all packages are in the snapshot, the quote's one preselected), ticks its dishes and upgrades, and sends them back (`menu.get`/`menu.send` → quote.pickReply, email to the owner). `q/quote-render.js` + `q/quote.css` are copied from the CRM (`npm run sync-shared` there) — don't edit them here.
- Prices and menu come from the 2026 quote PDF (G:\האחסון שלי\Grill king\הצעות מחיר לאירוע\הצעות מחיר 2026). Prices are per person, before VAT (18%). Reusable dishes, tables and chairs are paid upgrades priced separately in the quote — never imply they're included. Mehadrin kashrut is on request at no extra charge.
- `_source/` holds extracted PDF pages and images. It's not served, and git ignores it.

## Privacy & accessibility
- `privacy/` (policy) and `accessibility/` (statement), styled by `css/legal.css`; linked from the site footer and `q/`. Legal entity: קייטרינג גריל קינג, partnership 558334835, סוקולוב 53 הרצליה; accessibility contact: ברוך. Retention promised: 24 months for leads that did not close, 7 years for orders (deletion is manual).
- The statement lists only what was really done and tested. Update it when that changes, and never claim full compliance without a licensed accessibility expert's check. New data collected, stored or sent anywhere → update the policy and the notices by the forms.
- No cookie banner on purpose: the site sets no cookies and has no trackers (checked live 2026-12-02). Adding analytics or a pixel means adding real consent first.
- Fonts are self-hosted (`css/fonts.css`, `assets/fonts/`); don't bring back Google Fonts or add trackers without updating the policy.
- Keep: keyboard access, text errors (`.ferr`), the accessibility menu (`js/a11y.js`: text size, contrast, links, stop animations; localStorage `gk-a11y`, `gk-motion`; not on `q/`), typed signature in `q/`.

## Hosting & domain
- GitHub: https://github.com/baruchbassa-beep/grill-king-website (branch `main`, public). GitHub Pages deploys from `main` / root. Every push goes live automatically, with no deploy limit.
- Live at https://grillking.net since 2026-12-01 (`CNAME` file in repo; custom domain set in Pages). Old temporary URL https://baruchbassa-beep.github.io/grill-king-website/ redirects there.
- grillking.net: registered at GoDaddy in the user's own account (sign in with Google). Renews 2027-01-23, ₪99/yr; domain lock on, privacy on. No DNSSEC.
- DNS: the user's own free Cloudflare account (signed in as the user's Gmail), nameservers **kami / valentin.ns.cloudflare.com** (switched 2026-12-01 from Veritiv's emerson/magali). All records are DNS only (grey cloud):
  - `@` A 185.199.108/109/110/111.153 and `www` CNAME baruchbassa-beep.github.io (GitHub Pages).
  - **Google Workspace email — must not break:** MX aspmx.l.google.com (1), alt1/alt2.aspmx.l.google.com (5), aspmx2/aspmx3.googlemail.com (10); TXT `v=spf1 include:_spf.google.com ~all`; TXT google-site-verification; `_dmarc` TXT `v=DMARC1; p=none`; DKIM `google._domainkey` TXT (2048-bit, generated in Google Admin, authentication on since 2026-12-01); 5 legacy `_xmpp-server._tcp` SRV records.
  - Dropped from the old zone: `mail.`, `docs.`, `ftp.` (pointed at the old Veritiv site).
- HTTPS enforced (2026-12-01). Email verified working both ways after the cutover.
- Google Admin is reached with the Workspace admin account (admin.google.com/u/1), not the personal Gmail.
- Veritiv (David) was told on 2026-12-01 that the move is done and the old hosting can be cancelled. Nothing depends on them anymore.
