# CARNIVISION — 4kvhs.com

Static site for Carnivision, the fictional 4K Ultra HD VHS format from Sam Gorman's *INTER-STATE* (2025).
No build step. Pages: `index.html` (main), `manual.html` (scanned owner's manual), `thanks.html` (Stripe return).

Preview: `python3 -m http.server 8080` in this folder.

## Launch checklist
All config is in the `CONFIG` block at the top of the `<script>` in `index.html`.

1. **Stripe**: in Sam's Stripe dashboard, create one Payment Link per item. Set *After payment → redirect* to
   `https://4kvhs.com/thanks.html`. Paste each URL into that item's `link` in `items`.
   Cards with an empty link show "LINES OPEN SOON". Only `buy.stripe.com` / `checkout.stripe.com` URLs are accepted.
   (Payment Links have no cancel URL; `thanks.html?cancel=1` shows an "aborted" screen if you ever need one.)
2. **Trailer**: set `TRAILER` to `{type:'youtube', id:'XXXXXXXXXXX'}`, `{type:'vimeo', id:'123'}` or
   `{type:'mp4', src:'trailer.mp4'}`. The modal plays 1.6 s of static first. Empty = "NO SIGNAL" card.
3. **Email**: create a Formspree form (free) and paste its endpoint into `FORM_ENDPOINT`. Empty = demo mode, nothing sent.
4. **Real content**: replace the `items` (names, prices, descriptions), plus ticker lines and spec copy as needed.
5. **Remove the concept banner**: delete the `<div class="concept">` element and its CSS block.
6. **Hosting**: move this folder to its own repo (e.g. `carnivision-site`), rename `CNAME.launch` → `CNAME`,
   enable GitHub Pages from `main` / root. DNS at the registrar for 4kvhs.com:
   - `A` @ → 185.199.108.153, 185.199.109.153, 185.199.110.153, 185.199.111.153
   - `CNAME` www → `<github-user>.github.io`
   Then tick *Enforce HTTPS* in Pages settings. Cancel Squarespace only after the new site resolves.

## Rule
Never present Carnivision hardware as for sale. Checkout items are the film, merch and tickets only.
