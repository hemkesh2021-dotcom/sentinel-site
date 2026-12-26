"""Put the right release copy into index.html, and refuse to say Beta 2 is out before it is.

    python3 tools/release.py                 private checklist: what the config asks for, what the page shows, what is missing
    python3 tools/release.py --write         render index.html from release/release.json and release/copy.txt
    python3 tools/release.py --check         exit 1 if index.html does not match them (for a hosted check)
    python3 tools/release.py --proof FOLDER  a separate launch proof with sample data, marked as a proof on every screen

The page shows launch copy only when release.json asks for "launch" and every gate below is met. Anything missing,
mismatched or withdrawn renders the preview again, with no Beta 2 link left in the HTML. A chat setup says only what its
own approval says: pending, supported by a record of this build, or supported by extension. Standard library only.
"""
from __future__ import annotations

import argparse
import json
import re
import shutil
import sys
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]
REPO = "https://github.com/hemkesh2021-dotcom/Sentinel_Surveillance"
SITE = "https://hemkesh2021-dotcom.github.io/sentinel-site/"
REQUIRED = {"targetTag", "pythonVersion", "testerRevision", "lastPublishedTag", "state", "releasedRuntimeIdentity", "setupA", "setupB",
            "faceRecognition", "trackRetention", "demoInterface", "releaseUrl", "taggedGuideUrl", "packageName", "packageSha256",
            "publishedAt", "hostedChecksPassed", "maintainerApprovedLaunch"}
OPTIONAL = {"packageUrl", "releaseNotesUrl", "noticesUrl"}  # links shown only when the owner has opened and checked them
BASES = {"record": "supported: a record of this exact build", "extension": "supported by extension: an earlier build's record, carried over by the maintainer"}
DEMO_VERSION = {"beta.1": "2.0.0b1", "beta.2": "2.0.0b2"}  # what the generated dashboard.html says about itself
PROOF_MARK = "Launch proof · sample data · not a release"


class Refused(Exception):
    """The configuration contradicts itself or the files beside it: nothing is written."""


def beta_name(tag: str) -> str:
    match = re.fullmatch(r"v\d+\.\d+\.\d+-beta\.(\d+)", tag)
    if not match:
        raise Refused(f"{tag!r} is not a beta tag such as v2.0.0-beta.2")
    return f"Beta {match[1]}"


def load(path: Path) -> dict:
    config = json.loads(path.read_text(encoding="utf-8"))
    missing, unknown = REQUIRED - set(config), set(config) - REQUIRED - OPTIONAL
    if missing or unknown:
        raise Refused(f"release.json: missing {sorted(missing)}, unknown {sorted(unknown)}")
    if config["state"] not in ("preview", "launch"):
        raise Refused('state must be "preview" or "launch"')
    for name in ("faceRecognition", "trackRetention"):  # these stay experimental in every state
        if config[name] != "experimental":
            raise Refused(f"{name} must stay experimental")
    if config["demoInterface"] not in DEMO_VERSION:
        raise Refused(f"demoInterface must be one of {sorted(DEMO_VERSION)}")
    beta_name(config["targetTag"]), beta_name(config["lastPublishedTag"])
    return config


def demo_problem(config: dict, root: Path) -> str | None:
    """The label on the demo must be what the generated file is, whatever the release state."""
    match = re.search(r'"version":"(\S+?)[ "]', (root / "dashboard.html").read_text(encoding="utf-8"))
    found, want = match[1] if match else None, DEMO_VERSION[config["demoInterface"]]
    return None if found == want else f"dashboard.html says it is {found}, but demoInterface {config['demoInterface']!r} means {want}"


def setup_state(config: dict, key: str) -> str:
    """What the page says of one chat setup: pending, record or extension. Never answered from the other setup."""
    return str(config[key].get("basis")) if config[key].get("approved") is True else "pending"


def setup_problems(config: dict, key: str) -> list[str]:
    """What is wrong with one setup's approval. A setup without one is shown as pending, so nothing is wrong with it."""
    setup, out = config[key], []
    if setup.get("approved") is False:
        return out
    if setup.get("approved") is not True:
        return ["approved must be true or false"]
    if setup.get("basis") not in BASES:
        out.append(f"basis must be one of {sorted(BASES)}")
    if not setup.get("runtimeIdentity"):
        out.append("no runtime identity")
    elif setup["runtimeIdentity"] != config["releasedRuntimeIdentity"]:
        out.append("its result is for another runtime than the released one")
    if not re.match(r"https://\S+$", str(setup.get("evidence") or "")):
        out.append("no public evidence link")
    return out


def gates(config: dict) -> list[str]:
    """Everything that is not yet true. Launch needs this list to be empty."""
    tag, out = config["targetTag"], []
    if not config["releasedRuntimeIdentity"]:
        out.append("releasedRuntimeIdentity: the released runtime is not recorded")
    for key, name in (("setupA", "Setup A"), ("setupB", "Setup B")):
        out += [f"{name}: {problem}" for problem in setup_problems(config, key)]
    expected = {"releaseUrl": f"{REPO}/releases/tag/{tag}", "taggedGuideUrl": f"{REPO}/blob/{tag}/packaging/beta-install/QUICKSTART.md"}
    for name, url in expected.items():
        if config[name] != url:
            out.append(f"{name}: expected {url}")
    package = str(config["packageName"] or "")
    if not re.fullmatch(rf"sentinel-personal-beta-[0-9A-Za-z.-]+-r{config['testerRevision']}\.tar\.gz", package):
        out.append(f"packageName: expected sentinel-personal-beta-…-r{config['testerRevision']}.tar.gz")
    if not re.fullmatch(r"[0-9a-f]{64}", str(config["packageSha256"] or "")):
        out.append("packageSha256: the checksum of the published archive is missing")
    if not re.fullmatch(r"\d{4}-\d{2}-\d{2}(T[0-9:.]+(Z|[+-]\d{2}:\d{2}))?", str(config["publishedAt"] or "")):
        out.append("publishedAt: the day the tag was published is missing")
    if config["hostedChecksPassed"] is not True:
        out.append("hostedChecksPassed: the hosted checks are not confirmed")
    if config["maintainerApprovedLaunch"] is not True:
        out.append("maintainerApprovedLaunch: the maintainer has not approved the launch")
    optional = {"packageUrl": f"{REPO}/releases/download/{tag}/{package}", "releaseNotesUrl": f"{REPO}/blob/{tag}/docs/RELEASE_NOTES_{tag}.md",
                "noticesUrl": f"{REPO}/blob/{tag}/packaging/beta-install/THIRD_PARTY_NOTICES.md"}
    for name, url in optional.items():
        if config.get(name) and config[name] != url:
            out.append(f"{name}: expected {url}")
    return out


def shown_state(config: dict) -> str:
    return "launch" if config["state"] == "launch" and not gates(config) else "preview"


def parse_copy(text: str) -> dict[str, dict[str, str]]:
    regions: dict[str, dict[str, str]] = {}
    region = state = None
    for line in text.splitlines():
        if line.startswith("=== "):
            region, state = line[4:].strip(), None
            if region in regions:
                raise Refused(f"copy.txt: {region} appears twice")
            regions[region] = {}
        elif line.startswith("--- "):
            state = line[4:].strip()
            if region is None or state not in ("preview", "launch", "both"):
                raise Refused(f"copy.txt: unexpected line {line!r}")
            regions[region][state] = ""
        elif state is not None:
            regions[region][state] += line + "\n"
    for name, texts in regions.items():
        if set(texts) == {"both"}:
            texts["preview"] = texts["launch"] = texts.pop("both")
        if set(texts) != {"preview", "launch"}:
            raise Refused(f"copy.txt: {name} needs a preview and a launch text")
    return {name: {state: value.strip() for state, value in texts.items()} for name, texts in regions.items()}


def values(config: dict) -> dict[str, str]:
    last = config["lastPublishedTag"]
    known = {"siteUrl": SITE, "repoUrl": REPO, "releasesUrl": f"{REPO}/releases", "previousRevision": config["testerRevision"] - 1,
             "lastName": beta_name(last), "lastGuideUrl": f"{REPO}/blob/{last}/packaging/beta-install/QUICKSTART.md",
             "demoName": beta_name(f"v2.0.0-{config['demoInterface']}"), "evidenceA": config["setupA"].get("evidence"), "evidenceB": config["setupB"].get("evidence")}
    known["approvedSetups"] = " and ".join(name for key, name in (("setupA", "Setup A"), ("setupB", "Setup B")) if setup_state(config, key) != "pending") or None
    for key, letter in (("setupA", "a"), ("setupB", "b")):  # {{#aPending}}, {{#aRecord}} or {{#aExtension}}, and the same for b
        known[letter + setup_state(config, key).capitalize()] = "yes"
    known.update({name: value for name, value in config.items() if isinstance(value, (str, int)) and not isinstance(value, bool)})
    return {name: str(value) for name, value in known.items() if value is not None}


def fill(text: str, known: dict[str, str]) -> str:
    text = re.sub(r"\{\{#(\w+)\}\}(.*?)\{\{/\1\}\}", lambda m: m[2] if known.get(m[1]) else "", text, flags=re.S)
    escape = lambda value: value.replace("&", "&amp;").replace("<", "&lt;").replace('"', "&quot;")
    def one(match: re.Match) -> str:
        if match[1] not in known:
            raise Refused(f"no value for {{{{{match[1]}}}}}")
        return escape(known[match[1]])
    return re.sub(r"\{\{(\w+)\}\}", one, text).strip()


def render(html: str, regions: dict, state: str, known: dict[str, str]) -> str:
    used = set(re.findall(r"<!--release:([\w-]+)-->", html))
    if used != set(regions):
        raise Refused(f"regions differ: only in index.html {sorted(used - set(regions))}, only in copy.txt {sorted(set(regions) - used)}")
    def one(match: re.Match) -> str:
        body = fill(regions[match[1]][state], known)
        gap = "\n" if "\n" in body or body.startswith(("<div", "<title", "<p", "<li", "<iframe")) else ""
        return f"<!--release:{match[1]}-->{gap}{body}{gap}<!--/release:{match[1]}-->"
    return re.sub(r"<!--release:([\w-]+)-->.*?<!--/release:\1-->", one, html, flags=re.S)


def audit(html: str, config: dict, state: str) -> None:
    """A last look at the finished page, whatever the copy file said."""
    tag = config["targetTag"]
    if "{{" in html or "}}" in html:
        raise Refused("a placeholder is left in the page")
    if state == "preview":
        for bad in (f"/{tag}/", f"/tag/{tag}", "Get Beta 2", "Download tester package", "Supported on the verified", "Supported by extension"):
            if bad in html:
                raise Refused(f"the preview must not contain {bad!r}")
    else:
        for key, region in (("setupA", "setup-a"), ("setupB", "setup-b")):
            said, basis = re.search(rf"<!--release:{region}-->(.*?)<!--/release:{region}-->", html, re.S)[1], setup_state(config, key)
            if ("Supported" in said) != (basis != "pending") or ("Not retested live on this build" in said) != (basis == "extension"):
                raise Refused(f"copy.txt: {region} doesn't say what its approval is ({basis})")
    if PROOF_MARK in html:
        raise Refused("proof data must never be written into the site")


def build(root: Path, config: dict, state: str) -> str:
    html, copy = (root / "index.html").read_text(encoding="utf-8"), (root / "release" / "copy.txt").read_text(encoding="utf-8")
    return render(html, parse_copy(copy), state, values(config))


def proof_config(config: dict) -> dict:
    """Sample values for looking at the launch copy. They are not evidence and never touch the site itself."""
    tag, identity = config["targetTag"], "sample-runtime-for-proofing"
    sample = lambda key: {**config[key], "runtimeIdentity": identity, "evidence": f"#sample-evidence-{key[-1].lower()}"} if setup_state(config, key) != "pending" else config[key]
    return {**config, "state": "launch", "releasedRuntimeIdentity": identity, "setupA": sample("setupA"), "setupB": sample("setupB"), "releaseUrl": f"{REPO}/releases/tag/{tag}",
            "taggedGuideUrl": f"{REPO}/blob/{tag}/packaging/beta-install/QUICKSTART.md", "packageName": f"sentinel-personal-beta-SAMPLE-r{config['testerRevision']}.tar.gz",
            "packageUrl": "#sample-package", "releaseNotesUrl": f"{REPO}/blob/{tag}/docs/RELEASE_NOTES_{tag}.md", "noticesUrl": f"{REPO}/blob/{tag}/packaging/beta-install/THIRD_PARTY_NOTICES.md"}


def write_proof(root: Path, config: dict, out: Path) -> None:
    # Compare real paths on both sides, including macOS /var and /private/var.
    root = root.resolve()
    out = out.resolve()
    if out == root or root in out.parents or out in root.parents:
        raise Refused("write the proof outside the site folder")
    if out.exists() and any(out.iterdir()):
        raise Refused(f"{out} is not empty")
    html = build(root, proof_config(config), "launch")
    html = html.replace("<title>", '<meta name="robots" content="noindex, nofollow">\n<title>PROOF · ', 1)
    html = html.replace('content="Sentinel v2 · Beta 2', 'content="PROOF · Sentinel v2 · Beta 2')
    banner = f'<p class="proof" role="note">{PROOF_MARK}</p>'
    html = html.replace("<body>", f"<body>\n{banner}", 1)
    if banner not in html:
        raise Refused("the proof banner could not be placed")
    out.mkdir(parents=True, exist_ok=True)
    for name in ("assets", "posters"):
        shutil.copytree(root / name, out / name)
    for name in ("dashboard.html", "llms.txt", "sitemap.xml"):
        shutil.copy2(root / name, out)
    (out / "index.html").write_text(html, encoding="utf-8")
    (out / "PROOF-ONLY.txt").write_text(f"{PROOF_MARK}.\nMade by tools/release.py --proof to review the launch copy. Do not publish this folder.\n", encoding="utf-8")


def report(config: dict, root: Path) -> str:
    missing, page = gates(config), (root / "index.html").read_text(encoding="utf-8")
    current = page == build(root, config, shown_state(config))
    line = lambda key: "; ".join(setup_problems(config, key)) or BASES.get(setup_state(config, key), "approval pending, and shown that way")
    out = ["Sentinel website · private release checklist", "", f"The config asks for    {config['state']}", f"The page may show       {shown_state(config)}",
           f"index.html is           {'up to date' if current else 'out of date: run --write'}", "", f"Setup A · Visual chat                        {line('setupA')}",
           f"Setup B · Visual chat with face recognition  {line('setupB')}", "Face recognition and track retention         experimental, in every state",
           f"Dashboard demo                               {demo_problem(config, root) or beta_name('v2.0.0-' + config['demoInterface']) + ' interface, as labeled'}", ""]
    out += ["Still needed before launch:"] + [f"  - {item}" for item in missing] if missing else ["Every gate is met."]
    return "\n".join(out)


def main(argv: list[str] | None = None, root: Path = ROOT) -> int:
    parser = argparse.ArgumentParser(description=__doc__, formatter_class=argparse.RawDescriptionHelpFormatter)
    mode = parser.add_mutually_exclusive_group()
    mode.add_argument("--write", action="store_true")
    mode.add_argument("--check", action="store_true")
    mode.add_argument("--proof", metavar="FOLDER", type=Path)
    options = parser.parse_args(argv)
    try:
        config = load(root / "release" / "release.json")
        problem = demo_problem(config, root)
        if problem:
            raise Refused(problem)
        if options.proof:
            write_proof(root, config, options.proof)
            print(f"Launch proof written to {options.proof}. It is marked as a proof and must not be published.")
            return 0
        state = shown_state(config)
        page = build(root, config, state)
        audit(page, config, state)
        if options.write:
            (root / "index.html").write_text(page, encoding="utf-8")
            print(f"index.html now shows the {state} copy.")
        elif options.check:
            if page != (root / "index.html").read_text(encoding="utf-8"):
                print("index.html does not match release/release.json and release/copy.txt. Run: python3 tools/release.py --write")
                return 1
            print(f"index.html matches: {state}.")
        else:
            print(report(config, root))
        if config["state"] == "launch" and state != "launch":
            print("\nLaunch was asked for and refused. The page stays in preview because:")
            print("\n".join(f"  - {item}" for item in gates(config)))
            return 2
        return 0
    except Refused as reason:
        print(f"Refused: {reason}", file=sys.stderr)
        return 3


if __name__ == "__main__":
    sys.exit(main())
