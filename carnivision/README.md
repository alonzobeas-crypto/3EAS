# CARNIVISION — 4kvhs.com

Static site for Carnivision, the fictional 4K Ultra HD VHS format from Sam Gorman's *INTER-STATE* (2025).
No build step, no framework. GitHub Pages–ready: `CNAME` (4kvhs.com) and `.nojekyll` are in place.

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
6. Hosting: own repo → GitHub Pages → DNS at the registrar:
   - `A` @ → 185.199.108.153 / .109.153 / .110.153 / .111.153
   - `CNAME` www → `<github-user>.github.io`
   - Enforce HTTPS. Cancel Squarespace only after 4kvhs.com resolves to the new site.

## Rule
Never sell Carnivision hardware. Checkout items are the film, merch and tickets only.
