# One Mission Foundation

Static public surface for stewardship of the SELF in alignment with God / Creator / high frequency — a prerequisite for the pursuit of life.

**Primary domain:** onemissionfoundation.org  
**Role:** Adam garden — tend one’s own gardens (especially physical and neurological health) toward the Creator. Not ego. Not a clinic. Not an OMNI Grok-Bot storefront.

## Stack

- Static HTML + Tailwind CDN (optional; layout/chrome **not** Tailwind-only)
- Fonts: Cormorant Garamond (display) + DM Sans
- Colors: ink / warm parchment / **apple** red / cider / mist (apple-warm family — not hive gold primary)
- Vercel (Framework: Other, no build)

## Network template kit (Q-NET-ADOPT-F · 2026-08-05)

Aligned to `product/docs/NETWORK_TEMPLATE_KIT_v1_2026-08-05.md`:

| Rule | Foundation |
|------|------------|
| `--page-max: 56rem` | `css/page-layout.css` |
| Explicit chrome CSS | `js/site-chrome.js` |
| Desktop hamburger always on | yes |
| Sisters omit self | registry + runtime filter |
| Accent | apple `#d94a38` (not hive) |

Smoke after deploy: https://onemissionfoundation.org/ · desktop hamburger · Escape closes menu · footer sisters = OM · Intek · IMI · Exchange (no Foundation self).

## Pages

| Path | Job |
|------|-----|
| `/` | Home — Creator / One-pinnacle, Mission, OMNI Grok-Bot seat, four doors, 7 + 11 beta |
| `/posture` | Why this surface exists · 1 / 3 / 5 / 13 lenses · faith center · 7 + 11 beta pointer |
| `/lenses` | Lenses · 7 + 11 (beta) — faith layer eleven + body-map seven; does not replace 1 · 3 · 5 · 13 |
| `/practices` | Values lived in the flesh — sleep, light, substance limits, honesty |
| `/place` | Dwelling as garden · circadian architecture without wellness fashion |
| `/refused` | Permanent boundaries (clinic, fashion, ego, LLM dump, bot storefront) |
| `/network` | Sister sites — Foundation is body-ready for Mission, not the mall |

## Deploy

1. Create GitHub repo (e.g. `ThePuzzler-OMNI/one-mission-foundation`)
2. Push this tree
3. Vercel → New Project → Import → Framework Other, no build
4. Add domain `onemissionfoundation.org`
5. GoDaddy DNS:
   - A `@` → `76.76.21.21`
   - CNAME `www` → `cname.vercel-dns.com`
6. SSL auto-provisions

## Pack aliases

Forward `.com` · `.net` · `.info` · `.store` · `.shop` to `.org` when ready.

## Membership preview (off by default)

Flag `OMNI_MEMBERSHIP_PREVIEW` lives in `js/membership-preview-config.json` and defaults to `false`. With the flag off, every existing page, Sign in / Sign out control, and profile handoff stays as it is today.

When the flag is on and a member is signed in, the site shows a four-item membership status bar and keeps the **My usage** link to:

`https://onemissionnetworkandinstitute.org/profile.html#my-usage`

The bar reads `GET /api/membership-preview/me/usage` with a hub-issued member session. It does not write usage, join, or free-level changes.

### Local review for Tim

1. Serve the repo: `python3 -m http.server 8000`
2. Open `http://127.0.0.1:8000/index.html?OMNI_MEMBERSHIP_PREVIEW=1&OMNI_MEMBERSHIP_PREVIEW_SAMPLE=1`
3. Set a display-only sample session in the browser console, then reload:

```js
localStorage.setItem('omni_kingdom_session', JSON.stringify({
  name: 'Sample Member',
  prov: 'preview',
  exp_local: Date.now() + 86400000
}));
location.reload();
```

Sample numbers appear only on localhost and are labeled sample data. A real signed-in member never sees those sample values. The query override works only on `localhost` / `127.0.0.1`. Production hostnames ignore it. To keep the local flag on across pages, run `localStorage.setItem('omni_membership_preview_local', '1')`.

## Not in this ship

- Consilientism daily surface (consilientism.org / .com) — staged
- Analytics (add analytics.js pattern from sister sites later)
- Live forms or membership

## Refused

See `refused.html`. No medical claims. No HOG-proves-diet. No wellness fashion. No ego branding. No dumping private health into an LLM. No chakra bots, commandment agents, or twelfth tablet. 7 + 11 does not replace 1 · 3 · 5 · 13.
