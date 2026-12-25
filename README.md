# AquaTruth

Source of the venture's website, published at https://rudrasarker.is-a.dev/aquatruth/

Two pages:

- `index.html`, built from `src/index.tpl.html`
- `demo.html`, a live lookup of US water systems, built from `src/demo.tpl.html`

## Build

The pages are generated so that every figure comes from one file:

    python -I scripts/build_facts.py      # team file + model results + financial model -> data/facts.json
    python -I scripts/build_site.py       # templates + facts -> website/index.html, demo.html, data/facts.json, sitemap.xml

A token such as `{{pipeline.auc:.3f}}` in a template is read from `data/facts.json` at build time.
The build stops if a token is left over, if a retired figure appears, or if an example postcode has no system.

## What runs in the browser

Plain HTML, one stylesheet and three scripts. No trackers, no external fonts, no network calls
other than to this site. Three.js r128 (`vendor/three.min.js`, MIT licence in `vendor/`) draws the
map of water systems. A visitor whose system asks for reduced motion gets a still map and no
animation; `?motion=1` forces the animated version.

## The film

`video/aquatruth.mp4` is the pitch film, 1920 x 1080, 30 frames a second, 2 minutes 43 seconds, 33.5 MB, with
an Indian male voice (`en-IN-PrabhatNeural`) and an English captions track (`video/aquatruth.vtt`);
`video/poster.jpg` is the still shown before it plays. It is built in the project folder by
`scripts/build_video.py` (`tts`, `render`, `qc`, `web`) from `video/narration.json`, the deck's slides,
one Wikimedia Commons photograph and two captures of this site; the last step encodes this lighter copy
for the page (the full-quality master, 76.9 MB, stays in the project's `video/` folder).
The page shows it in its own section, only once the file is in place, and asks the browser to fetch
only the film's details until a visitor plays it (`preload="metadata"`).

## Data

- `data/systems.json`, `data/zips.json`, `data/samples/`: derived from EPA's UCMR 5 occurrence data
  release (`UCMR5_All.txt`, `UCMR5_ZIPCodes.txt`, `UCMR5_AddtlDataElem.txt`) by
  `scripts/pipeline/aqua_screen.py` in the project folder. 1,991,977 sample results, 10,313 systems.
- `assets/`: photographs from Wikimedia Commons; each file's title, licence, author and source page
  are recorded in `assets/credits.json` and named under the photograph.

## Limits the site states

The screening score is a ranking aid, not a compliance finding. It was measured once, on 13 states
the model never saw (3,327 systems): AUC 0.690, and 42% of its 50 highest-ranked systems had a
sample above 4.0 ng/L against 15.75% across all held-out systems. The three documents are in
development and the venture is pre-revenue; the page says both.
