# carnivision/ (locked demo)

Password-locked demo of a Carnivision site (the fictional 4K VHS format from Sam Gorman's *INTER-STATE*),
at 3eascortex.com/carnivision/. Not a live store: no checkout, nothing is sold.

Every `.html` here is AES-encrypted. This repo is public, so the readable source is never committed;
the locked files *are* the stored copy. To edit:

    S=/tmp/cv && mkdir -p $S
    for f in index manual thanks; do PAGE_PASSWORD='…' node scripts/lock-page.mjs --unlock carnivision/$f.html $S/$f.html; done
    cp carnivision/favicon.svg carnivision/og.jpg $S/   # then edit $S/*.html, preview: (cd $S && python3 -m http.server)
    for f in index manual thanks; do PAGE_PASSWORD='…' node scripts/lock-page.mjs $S/$f.html carnivision/$f.html --title "CARNIVISION · CLIENT PREVIEW" --watermark "DEMO · 3EAS CORTEX" --nda "3EAS CORTEX" --contact "passwordpills@pm.me"; done

Never commit the unlocked files or the password.

`--nda "3EAS CORTEX"` turns the gate into a click-through NDA: visitor types their name, ticks agree, enters the code.
Their name + date replace the corner badge on every page. Nothing is recorded server-side; it's a deterrent, not a signed NDA.
`--contact` adds a "code resets every 24 hours, contact …" line under the form. Rotating is manual: re-lock with a new PAGE_PASSWORD.
