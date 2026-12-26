# Sentinel project website

This repository serves [Sentinel’s public website](https://hemkesh2021-dotcom.github.io/sentinel-site/)
from the root of `main` on GitHub Pages. The Python application, Jetson installer and device
dashboard live in [Sentinel_Surveillance](https://github.com/hemkesh2021-dotcom/Sentinel_Surveillance).
Use its code and release notes to check product claims.

- Start with [README.md](README.md) for the file map. Preview with `python3 -m http.server`.
  Check mobile and desktop widths, both themes, reduced motion and the JavaScript-free fallback.
- Edit release copy in [release/copy.txt](release/copy.txt) and verified release facts in
  [release/release.json](release/release.json). Run `python3 tools/release.py --write`.
  Edit [index.html](index.html) directly only outside the marked release regions.
- The browser demo uses scripted data and can show an earlier interface than the current release.
  Regenerate [dashboard.html](dashboard.html) using the process in the README. Keep its network
  restrictions, synthetic inputs and visible version labels. Never embed camera images or credentials.
- Keep the project index in [llms.txt](llms.txt), canonical links and [sitemap.xml](sitemap.xml)
  aligned with public pages. Keep site assets local. Preserve the existing analytics-free site.
  Traffic collection in the application repository is separate.

Before publishing, run these checks from the site root with Python 3.10 or newer.

```sh
python3 tools/test_release.py
python3 tools/release.py --check
python3 tools/sync-dashboard-replay.py --check
```
