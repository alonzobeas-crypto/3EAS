# CARNIVISION — 4kvhs.com

Static site for Carnivision, the fictional 4K Ultra HD VHS format from Sam Gorman's *INTER-STATE* (2025).
No build step, no framework. Hosted on Cloudflare Pages (free), deployed from the private GitHub repo `carnivision`.

| File | What |
|---|---|
| `index.html` | The site (concept mock + Stripe + trailer wiring) |
| `thanks.html` | Stripe return page. `?cancel=1` shows the "aborted" screen |
| `manual.html` | Optional extra: scanned owner's manual (not linked yet) |
| `favicon.svg`, `og.jpg` | Tab icon, 1200×630 link preview |

Preview: `python3 -m http.server 8080` in this folder.

## Config (all in the `<script>` of index.html)
- `items[].link`: Stripe Payment Link (`https://buy.stripe.com/...`). Empty = mock button.
- `TRAILER`: `{type:'youtube', id:'…'}`, `{type:'vimeo', id:'…'}` or `{type:'mp4', src:'trailer.mp4'}`.
- `INTRO_MS`: how long the static/tracking plays before the trailer cuts in (default 1600).

## Launch checklist
1. Stripe Payment Links → `items[].link`, redirect to `https://4kvhs.com/thanks.html`
2. Trailer → `TRAILER`
3. Email: wire the warranty form (Formspree / Buttondown)
4. Real products, prices, dates, credits, @interstatefilm link
5. Remove the yellow `.mock` banner; update the Reserve intro line and the form's `<small>` mock notes
6. Hosting (Cloudflare Pages):
   - Cloudflare dashboard → Workers & Pages → Create → Pages → Connect to Git → pick `carnivision`
   - Build command: *(none)* · Build output directory: `/` · Production branch: `main`
   - Every push to `main` deploys; other branches get preview URLs.
   - Custom domains → add `4kvhs.com` and `www.4kvhs.com`. Easiest if the domain's DNS is moved to Cloudflare
     (add site → change nameservers at the registrar); HTTPS is automatic.
   - Cancel Squarespace only after 4kvhs.com serves the new site. If the domain is *registered* at Squarespace,
     transfer it out (or just repoint nameservers) before the subscription ends.

## Rule
Never sell Carnivision hardware. Checkout items are the film, merch and tickets only.
