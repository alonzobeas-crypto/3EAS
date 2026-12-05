# kurious/ (locked pitch page)

Kurious // The Majician concept site at 3eascortex.com/kurious/. `index.html` is AES-encrypted. This repo is
public, so the readable source is never committed; the locked file *is* the stored copy.

**Access:** visitors need a daily key. A key works on its own date only (Los Angeles time). Once
entered, that browser stays open for 24 hours, then asks again. The gate sends key requests to
passwordpills@pm.me. The key list and the editor key live outside the repo (Zo keeps them).

To edit:

    S=/tmp/kurious && mkdir -p $S
    PAGE_PASSWORD='<editor key>' node scripts/lock-page.mjs --unlock kurious/index.html $S/index.html
    # edit $S/index.html, preview: (cd $S && python3 -m http.server)
    PAGE_PASSWORD='<editor key>' node scripts/lock-page.mjs $S/index.html kurious/index.html \
      --daily 90 --codes $S/keys.md --remember 24 --grace 0 --theme kurious \
      --contact passwordpills@pm.me --title "ENCRYPTED CARRIER // KEY REQUIRED"

Every re-lock makes a NEW set of 90 daily keys (in `$S/keys.md`); the old ones stop working. Hand Zo the new
list. Re-lock before the last day in the list, or only the editor key will open the page.

Never commit the unlocked file, the key list or the editor key.
