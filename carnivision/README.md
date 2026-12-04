# carnivision/ (locked client preview)

Every `.html` here is encrypted. Only ciphertext is in this public repo. The readable source lives in the private
`carnivision` repo (deployed to 4kvhs.com via Cloudflare Pages).

Rebuild after changing the source:

    for f in index manual thanks; do
      PAGE_PASSWORD='…' node scripts/lock-page.mjs <src>/$f.html carnivision/$f.html --title "CARNIVISION · CLIENT PREVIEW"
    done

Never commit the readable source or the password here.
