# Sentinel v2 website

The site for [Sentinel](https://github.com/hemkesh2021-dotcom/Sentinel_Surveillance): one page and one dashboard demo.
Plain HTML, CSS and JavaScript. No framework, no build server, no analytics, and no requests to other sites. GitHub
Pages serves this folder as it is.

For the Jetson application, see [Sentinel_Surveillance](https://github.com/hemkesh2021-dotcom/Sentinel_Surveillance).
For site changes, start with [the contributor and agent guide](AGENTS.md).

## Preview it

Run `python3 -m http.server` in this folder and open the address it prints. A server is better than opening
`index.html` from disk, because some browsers won't embed the dashboard from a file.

Add `?calm=1` to see the page as a visitor with reduced motion sees it.

The page is dark on every device, whatever the device is set to. Light is a choice in the header, and the visitor's
browser remembers it.

## What is in this folder

| Path | What it is |
| --- | --- |
| `index.html` | The page. Text between `<!--release:…-->` marks is written by `tools/release.py`. Everything else is edited by hand. |
| `llms.txt` | [Public project index](https://hemkesh2021-dotcom.github.io/sentinel-site/llms.txt) with links to the application, documentation and demos. |
| `sitemap.xml` | The canonical public pages under `/sentinel-site/`. |
| `dashboard.html` | The dashboard demo. Generated, self-contained, and the **Beta 1 interface**. See below. |
| `release/release.json` | The facts about the release: tag, links, approvals, checks. One place for all of them. |
| `release/copy.txt` | Every text that depends on the release, with its preview and its launch version side by side. |
| `tools/release.py` | Puts the right copy into `index.html`. It refuses to announce a release that isn't complete. |
| `tools/test_release.py` | Tests for that, on throwaway copies. |
| `tools/sync-dashboard-replay.py` | Restores the demo title, canonical URL, project index link and Track 73 replay in `dashboard.html` after regeneration. |
| `assets/courtyard.js` | The synthetic courtyard: one scripted 72 second loop, and one model of the yard as dots and lines, in a dark and a light palette. The opening picture, the evidence plate, the chat example, the replay and the hardware sequence all draw from it. |
| `assets/doorway.js` | The doorway walkthrough: a zone rule as a pure function, the drawing, and the zone editor. |
| `assets/ask.js` | The scripted chat example. |
| `assets/positioning.js` | The simulation of manual camera positioning. |
| `assets/track-replay.js`, `.css` | The Track 73 replay, shared with the dashboard demo. |
| `assets/hardware.js`, `assets/film.js` | The hardware sequence, drawn as point clouds with three.js. |
| `assets/page.js`, `assets/site.js` | Appearance, the one animation loop, and the wiring of each section. |
| `assets/site.css`, `assets/beta2.css`, `assets/fonts.css` | Layout, type, both color themes, and the newer sections. |
| `assets/three.min.js` | three.js r128. It loads only when the hardware section is near. |
| `assets/fonts/` | Instrument Serif, IBM Plex Sans and IBM Plex Mono, with their licenses. |
| `posters/` | Stills for reduced motion, missing WebGL, no JavaScript, a dashboard that can't be embedded, and link previews. The dashboard and hardware stills also have a light version. |

`index.html` needs `dashboard.html`, `assets/` and `posters/` beside it. `release/` and `tools/` are for the maintainer
and aren't used by the page.

## What is real and what isn't

- The doorway walkthrough, the chat example and the positioning example are simulations in the browser. Nothing on the
  site connects to a camera or a device, and a visitor's edits stay in the page's memory.
- The dashboard demo is the Beta 1 interface code, answered by a recording of a scripted scene.
- The people, the courtyard, every event and every answer are scripted.
- The hardware drawings are original, generic studies. They aren't renders of the products they stand for.
- The page shows no performance or accuracy figure.

## Preview and launch

`index.html` shows either the preview copy or the launch copy. Nothing a visitor does can switch it.

```
python3 tools/release.py                 a private checklist of what is missing
python3 tools/release.py --write         write index.html from release/release.json and release/copy.txt
python3 tools/release.py --check         exit 1 if index.html doesn't match them
python3 tools/release.py --proof FOLDER  a separate copy with the launch texts and sample data, marked as a proof
```

**To launch,** fill in `release/release.json`, set `"state": "launch"`, and run `--write`. The launch copy appears only when
all of this is recorded: the released runtime, the exact release and guide addresses, the package name and checksum, the
day the tag was published, the hosted checks, and the maintainer's approval. The tool compares these values. It can't open
the links or check the package, so do that first. If anything is missing or doesn't match, it lists what is wrong and
keeps the preview.

**Each chat setup says only what its own approval says.** `setupA` and `setupB` are never answered from each other:

| In `release.json` | On the page |
| --- | --- |
| `"approved": false` | Chat approval pending |
| `"approved": true, "basis": "extension"` | Supported by extension · Not retested live on this build |
| `"approved": true, "basis": "record"` | Supported on the verified reference setup |

An approval needs the identity of the released runtime and a public evidence link. An approval for another runtime holds
the launch back.

Three links are optional and appear only when they are set: `packageUrl`, `releaseNotesUrl` and `noticesUrl`.

**To go back,** set `"state": "preview"` and run `--write`. The page returns to the preview, with no link to the withdrawn
release left in it.

Face recognition and track retention stay experimental in both states.

## The dashboard demo

`dashboard.html` is generated. Its generator isn't in this repository, so don't edit the file by hand. The site labels it
“Dashboard demo · Beta 1 interface · Synthetic data”, and `tools/release.py` refuses to run if that label doesn't match
the version the file reports.

After regenerating it from another version:

1. Run `python3 tools/sync-dashboard-replay.py`, then the same command with `--check`.
2. Set `demoInterface` in `release/release.json` and run `python3 tools/release.py --write`.
3. Update `posters/dashboard.jpg` and `posters/dashboard-light.jpg`.

## Checks

```
python3 tools/test_release.py
python3 tools/release.py --check
python3 tools/sync-dashboard-replay.py --check
```

All three need only Python 3.10 or newer.

## Licenses

three.js is MIT-licensed, and its notice is at the top of the file. Instrument Serif and IBM Plex are under the SIL Open
Font License, with the texts in `assets/fonts/`.
