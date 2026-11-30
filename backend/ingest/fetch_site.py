"""python -m ingest.fetch_site: snapshot the FalaChemsex site's page bundles into context/site/.

The site is a single-page app: the HTML is an empty shell and each page's text is in a JavaScript
bundle (assets/<Page>-<hash>.js). This downloads the shell, finds the main bundle, finds in it the
bundles of the pages listed in ingest/rules/site.py (PAGES), and saves them with a manifest:

    context/site/manifest.json   {"base_url", "fetched_at", "bundles": {"FaqPage": "FaqPage-….js"}}
    context/site/FaqPage-….js    …

Bundle names change on every deploy of the site; rerun this to take a new snapshot, then
`python -m ingest --only site`. The files are only parsed (ingest/jslit.py), never executed.
"""

from __future__ import annotations

import argparse
import json
import re
import sys
import urllib.request
from datetime import datetime, timezone
from pathlib import Path

from ingest.rules import site as rules

BACKEND = Path(__file__).resolve().parents[1]
DEFAULT_OUT = BACKEND.parent / "context" / "site"
USER_AGENT = "falachemsex-chat-ingest/1.0"
_BUNDLE = re.compile(r"assets/([A-Za-z0-9_-]+\.js)")


def _get(url: str) -> str:
    req = urllib.request.Request(url, headers={"User-Agent": USER_AGENT})
    with urllib.request.urlopen(req, timeout=30) as r:  # noqa: S310 (fixed https base URL)
        return r.read().decode("utf-8")


def fetch(base_url: str, out: Path) -> dict:
    base_url = base_url.rstrip("/")
    shell = _get(base_url + "/")
    main = re.search(r'<script[^>]+src="/assets/([A-Za-z0-9_-]+\.js)"', shell)
    if not main:
        sys.exit("no main bundle in the site's HTML")
    main_js = _get(f"{base_url}/assets/{main.group(1)}")
    names = set(_BUNDLE.findall(main_js))

    bundles: dict[str, str] = {}
    for bundle in dict.fromkeys(p.bundle for p in rules.PAGES):
        found = sorted(n for n in names if re.fullmatch(re.escape(bundle) + r"-[A-Za-z0-9_-]+\.js", n))
        if len(found) != 1:
            sys.exit(f"{bundle}: expected one bundle in {main.group(1)}, found {found or 'none'}")
        bundles[bundle] = found[0]

    out.mkdir(parents=True, exist_ok=True)
    for old in out.glob("*.js"):
        old.unlink()
    for name in bundles.values():
        (out / name).write_text(_get(f"{base_url}/assets/{name}"), encoding="utf-8")
    manifest = {
        "base_url": base_url,
        "fetched_at": datetime.now(timezone.utc).replace(microsecond=0).isoformat(),
        "bundles": bundles,
    }
    (out / "manifest.json").write_text(json.dumps(manifest, indent=2) + "\n", encoding="utf-8")
    return manifest


def main(argv: list[str] | None = None) -> int:
    ap = argparse.ArgumentParser(prog="python -m ingest.fetch_site", description=__doc__.splitlines()[0])
    ap.add_argument("--url", default=rules.BASE_URL)
    ap.add_argument("--out", type=Path, default=DEFAULT_OUT)
    args = ap.parse_args(argv)
    manifest = fetch(args.url, args.out)
    for bundle, name in manifest["bundles"].items():
        print(f"{bundle}: {name}")
    print(f"snapshot: {args.out} ({manifest['fetched_at']})")
    return 0


if __name__ == "__main__":
    sys.exit(main())
