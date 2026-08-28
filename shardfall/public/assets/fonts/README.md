# Kanit

`kanit-{thai,latin}-{600,800}.woff2` — the UI typeface, subset by writing
system so a Latin device never downloads the Thai file.

* Family: Kanit, by Cadson Demak
* Licence: SIL Open Font License 1.1 — https://openfontlicense.org
* Source: https://fonts.google.com/specimen/Kanit

Bundled rather than linked from Google so the app renders its own HUD with no
network. Re-fetch with the Google Fonts CSS API (`family=Kanit:wght@600;800`)
and keep the `unicode-range` values in `src/styles/main.css` in step with the
subsets pulled.
