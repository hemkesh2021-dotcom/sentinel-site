"""Tests for tools/release.py: every release combination, on throwaway copies of the site.

    python3 tools/test_release.py

Standard library only. Nothing here touches index.html or release/release.json in this folder, and every value that
stands in for a release is made up inside the test.
"""
from __future__ import annotations

import contextlib
import io
import json
import re
import shutil
import sys
import tempfile
import unittest
from xml.etree import ElementTree
from pathlib import Path

sys.dont_write_bytecode = True  # no __pycache__ in a folder that gets published
sys.path.insert(0, str(Path(__file__).resolve().parent))
import release  # noqa: E402

RUNTIME = "sha256:" + "ab" * 32
TAG = json.loads((release.ROOT / "release" / "release.json").read_text(encoding="utf-8"))["targetTag"]
NAME = release.beta_name(TAG)
PATHS = ("hero-eyebrow", "hero-secondary", "news-head", "setup-a", "setup-b", "install-jetson", "project-state", "footer-line")


PENDING = {"approved": False, "basis": None, "runtimeIdentity": None, "evidence": None}


def approved(**changes: object) -> dict:
    return {"approved": True, "basis": "record", "runtimeIdentity": RUNTIME, "evidence": "https://example.org/record", **changes}


def words(page: str, region: str) -> str:
    """What a visitor reads in one release region."""
    return re.sub(r"\s+", " ", re.sub(r"<[^>]+>", " ", re.search(rf"<!--release:{region}-->(.*?)<!--/release:{region}-->", page, re.S)[1])).strip()


class ReleaseStates(unittest.TestCase):
    def setUp(self) -> None:
        self.folder = Path(tempfile.mkdtemp(prefix="sentinel-site-"))
        self.addCleanup(shutil.rmtree, self.folder)
        self.root = self.folder / "site"
        (self.root / "release").mkdir(parents=True)
        for name in ("index.html", "dashboard.html", "llms.txt", "sitemap.xml", "release/copy.txt", "release/release.json"):
            shutil.copy2(release.ROOT / name, self.root / name)
        self.config = json.loads((self.root / "release" / "release.json").read_text(encoding="utf-8"))
        self.config["state"] = "preview"
        self.run_tool("--write")
        self.preview = self.page()

    # ---- helpers
    def page(self) -> str:
        return (self.root / "index.html").read_text(encoding="utf-8")

    def run_tool(self, *arguments: str) -> tuple[int, str]:
        (self.root / "release" / "release.json").write_text(json.dumps(self.config), encoding="utf-8")
        out = io.StringIO()
        with contextlib.redirect_stdout(out), contextlib.redirect_stderr(out):
            code = release.main(list(arguments), root=self.root)
        return code, out.getvalue()

    def complete(self) -> None:
        """A config in which every gate is met. The values are invented for this test."""
        # Optional download links must refer to the fixture's package if set.
        self.config.pop("packageUrl", None)
        revision = self.config["testerRevision"]
        self.config.update(state="launch", releasedRuntimeIdentity=RUNTIME, setupA=approved(), setupB=approved(), hostedChecksPassed=True, maintainerApprovedLaunch=True,
                           releaseUrl=f"{release.REPO}/releases/tag/{TAG}", taggedGuideUrl=f"{release.REPO}/blob/{TAG}/packaging/beta-install/QUICKSTART.md",
                           packageName=f"sentinel-personal-beta-0.0.0-r{revision}.tar.gz", packageSha256="0" * 64, publishedAt="2000-01-01")

    def assert_stays_preview(self, *reasons: str) -> None:
        code, said = self.run_tool("--write")
        self.assertEqual(code, 2, said)
        self.assertEqual(self.page(), self.preview)
        for reason in reasons:
            self.assertIn(reason, said)

    # ---- preview
    def test_the_site_in_this_folder_is_up_to_date(self) -> None:
        with contextlib.redirect_stdout(io.StringIO()):
            self.assertIn(release.main(["--check"]), (0,))

    def test_discovery_points_to_the_application_and_published_pages(self) -> None:
        pages = {"index.html": release.SITE, "dashboard.html": release.SITE + "dashboard.html"}
        sitemap = ElementTree.parse(self.root / "sitemap.xml")
        self.assertCountEqual([node.text for node in sitemap.findall(".//{*}loc")], pages.values())
        for name, url in pages.items():
            html = (self.root / name).read_text()
            self.assertEqual(re.findall(r'<link rel="canonical" href="([^"]+)"', html), [url])
            self.assertIn('rel="describedby" type="text/plain" href="llms.txt"', html)
        self.assertIn(f"]({release.REPO})", (self.root / "llms.txt").read_text())

    def test_source_metadata_follows_the_release_gate(self) -> None:
        self.assertNotIn("application/ld+json", self.preview)
        self.complete()
        self.assertEqual(self.run_tool("--write")[0], 0)
        scripts = re.findall(r'<script type="application/ld\+json">(.*?)</script>', self.page(), re.S)
        self.assertEqual(len(scripts), 1)
        data = json.loads(scripts[0])
        self.assertEqual(data["codeRepository"], release.REPO)
        self.assertEqual(data["url"], release.SITE)
        self.assertEqual(data["version"], self.config["targetTag"])
        self.config["maintainerApprovedLaunch"] = False
        self.assert_stays_preview("maintainerApprovedLaunch")

    def test_preview_has_no_future_link_and_no_release_claim(self) -> None:
        self.assertNotIn(f"/{TAG}/", self.preview)
        self.assertNotIn(f"/tag/{TAG}", self.preview)
        for claim in (f"Get {NAME}", "Download tester package", "Supported on the verified", "Supported by extension", "supported by extension:", "{{", "sha256sum"):
            self.assertNotIn(claim, self.preview)
        self.assertIn(f"<title>Sentinel v2 · {NAME} preview</title>", self.preview)
        self.assertEqual(self.preview.count("Chat approval pending"), 2)

    def test_check_notices_an_edited_page(self) -> None:
        (self.root / "index.html").write_text(self.preview.replace(f"{NAME} preview", f"{NAME} is out"), encoding="utf-8")
        self.assertEqual(self.run_tool("--check")[0], 1)
        self.assertEqual(self.run_tool("--write")[0], 0)
        self.assertEqual(self.page(), self.preview)

    # ---- launch, and everything that must hold it back
    def test_launch_needs_every_gate_and_changes_all_of_the_copy(self) -> None:
        self.complete()
        code, said = self.run_tool("--write")
        page = self.page()
        self.assertEqual(code, 0, said)
        for region in PATHS:
            old, new = (re.search(rf"<!--release:{region}-->(.*?)<!--/release:{region}-->", text, re.S)[1] for text in (self.preview, page))
            self.assertNotEqual(old, new, region)
        for stale in (f"{NAME} preview", "approval pending", "You can’t download", "is in testing", "still in testing"):
            self.assertNotIn(stale, page)
        self.assertEqual(page.count("Supported on the verified reference setup"), 2)
        self.assertEqual(self.run_tool("--check")[0], 0)

    def test_launch_is_never_assumed_from_complete_fields(self) -> None:
        self.complete()
        self.config["state"] = "preview"
        self.assertEqual(self.run_tool("--write")[0], 0)
        self.assertEqual(self.page(), self.preview)

    def test_each_chat_setup_says_what_its_own_approval_is(self) -> None:
        kinds = {"pending": PENDING, "record": approved(), "extension": approved(basis="extension")}
        for a, setup_a in kinds.items():
            for b, setup_b in kinds.items():
                with self.subTest(a=a, b=b):
                    self.complete()
                    self.config.update(setupA=dict(setup_a), setupB=dict(setup_b))
                    code, said = self.run_tool("--write")
                    self.assertEqual(code, 0, said)
                    page = self.page()
                    for name, region, kind in (("Setup A", "setup-a", a), ("Setup B", "setup-b", b)):
                        label = words(page, region)
                        self.assertEqual("Chat approval pending" in label, kind == "pending")
                        self.assertEqual("Visual chat · Supported on the verified reference setup" in label, kind == "record")
                        self.assertEqual("Visual chat · Supported by extension" in label, kind == "extension")
                        self.assertEqual("Not retested live on this build" in label, kind == "extension")
                        for elsewhere in ("chat-status", "project-optional"):  # the same answer wherever the setup is named again
                            own = [part for part in re.split(r"(?<=\.) ", words(page, elsewhere)) if name in part]
                            self.assertEqual(len(own), 1, own)
                            self.assertEqual("pending" in own[0], kind == "pending", own)
                            self.assertEqual("supported by extension" in own[0], kind == "extension", own)
                            self.assertEqual("supported on the verified reference setup" in own[0], kind == "record", own)
                        self.assertEqual(name in words(page, "faq-chat"), kind != "pending")
                        self.assertEqual(name in words(page, "approval-scope"), kind == "extension")
                    self.assertIn("Face recognition and retention · Experimental", words(page, "setup-b"))

    def test_copy_that_overstates_an_approval_is_refused(self) -> None:
        copy = self.root / "release" / "copy.txt"
        text = copy.read_text(encoding="utf-8")
        self.complete()
        for setup, before, after in ((approved(basis="extension"), '<p data-state="wait">Not retested live on this build</p>', ""), (dict(PENDING), "Chat approval pending", "Visual chat · Supported")):
            with self.subTest(after=after):
                self.config["setupB"] = setup
                self.assertIn(before, text)
                copy.write_text(text.replace(before, after), encoding="utf-8")
                self.assertEqual(self.run_tool("--write")[0], 3)
                self.assertEqual(self.page(), self.preview)

    def test_a_result_for_another_runtime_does_not_count(self) -> None:
        for setup in ("setupA", "setupB"):
            with self.subTest(setup=setup):
                self.complete()
                self.config[setup] = approved(runtimeIdentity="sha256:" + "cd" * 32)
                self.assert_stays_preview("another runtime")

    def test_a_new_runtime_makes_both_results_stale(self) -> None:
        self.complete()
        self.config["releasedRuntimeIdentity"] = "sha256:" + "ef" * 32
        self.assert_stays_preview("Setup A: its result is for another runtime", "Setup B: its result is for another runtime")

    def test_each_missing_or_wrong_value_holds_the_launch(self) -> None:
        wrong = {
            "releasedRuntimeIdentity": [None, ""],
            "setupA": [approved(evidence=None), approved(evidence="see the notes"), approved(approved="yes"), approved(basis=None), approved(basis="trial")],
            "setupB": [approved(evidence=None), approved(evidence="http://example.org/record"), approved(runtimeIdentity=None)],
            "releaseUrl": [None, f"{release.REPO}/releases", f"{release.REPO}/releases/tag/{self.config['lastPublishedTag']}", f"https://example.org/releases/tag/{TAG}"],
            "taggedGuideUrl": [None, f"{release.REPO}/blob/master/packaging/beta-install/QUICKSTART.md", f"{release.REPO}/blob/{self.config['lastPublishedTag']}/packaging/beta-install/QUICKSTART.md"],
            "packageName": [None, "sentinel-personal-beta-0.0.0-r9.tar.gz", "Sentinel_Surveillance-2.0.0-beta.2.tar.gz"],
            "packageSha256": [None, "", "0" * 63, "G" * 64],
            "publishedAt": [None, "soon"],
            "hostedChecksPassed": [False, None, "true", 1],
            "maintainerApprovedLaunch": [False, None, "true", 1],
            "packageUrl": [f"https://example.org/{TAG}.tar.gz"],
            "releaseNotesUrl": [f"{release.REPO}/blob/master/docs/RELEASE_NOTES_{TAG}.md"],
            "noticesUrl": ["https://example.org/notices"],
        }
        for name, values in wrong.items():
            for value in values:
                with self.subTest(field=name, value=value):
                    self.complete()
                    self.config[name] = value
                    self.assert_stays_preview()
                    self.config.pop("packageUrl", None), self.config.pop("releaseNotesUrl", None), self.config.pop("noticesUrl", None)

    def test_a_withdrawn_launch_goes_back_to_the_same_preview(self) -> None:
        def withdraw() -> None: self.config["state"] = "preview"
        def fail_checks() -> None: self.config["hostedChecksPassed"] = False
        def revoke_owner() -> None: self.config["maintainerApprovedLaunch"] = False
        for undo, code in ((withdraw, 0), (fail_checks, 2), (revoke_owner, 2)):
            with self.subTest(undo=undo.__name__):
                self.complete()
                self.assertEqual(self.run_tool("--write")[0], 0)
                self.assertIn(f"/tag/{TAG}", self.page())
                undo()
                self.assertEqual(self.run_tool("--check")[0], 1)       # the launched page is now wrong, and a hosted check says so
                self.assertEqual(self.run_tool("--write")[0], code)
                self.assertEqual(self.page(), self.preview)

    def test_direct_download_appears_only_with_its_checksum(self) -> None:
        self.complete()
        self.run_tool("--write")
        self.assertNotIn("Download tester package", self.page())
        self.config["packageUrl"] = f"{release.REPO}/releases/download/{TAG}/{self.config['packageName']}"
        self.assertEqual(self.run_tool("--write")[0], 0)
        self.assertIn(f'href="{self.config["packageUrl"]}">Download tester package</a> <a class="btn" href="{self.config["packageUrl"]}.sha256">', self.page())

    # ---- what no state may say
    def test_recognition_and_retention_are_experimental_in_every_state(self) -> None:
        for name in ("faceRecognition", "trackRetention"):
            self.complete()
            self.config[name] = "supported"
            code, said = self.run_tool("--write")
            self.assertEqual((code, self.page()), (3, self.preview))
            self.assertIn("must stay experimental", said)
            self.config[name] = "experimental"
        self.complete()
        self.run_tool("--write")
        for page in (self.preview, self.page()):
            self.assertRegex(page, r"Face recognition( and retention)? · Experimental")
            self.assertRegex(page, r"Face recognition and track retention (are|remain) experimental")

    def test_the_demo_label_must_match_the_generated_file(self) -> None:
        self.config["demoInterface"] = "beta.2"
        code, said = self.run_tool("--write")
        self.assertEqual((code, self.page()), (3, self.preview))
        self.assertIn("dashboard.html says it is", said)
        self.config["demoInterface"] = "beta.1"
        self.complete()
        self.run_tool("--write")
        self.assertIn("Dashboard demo · Beta 1 interface · Synthetic data", self.page())

    def test_unknown_and_missing_fields_are_refused(self) -> None:
        self.config["live"] = True
        self.assertEqual(self.run_tool("--write")[0], 3)
        del self.config["live"], self.config["setupB"]
        self.assertEqual(self.run_tool("--write")[0], 3)
        self.assertEqual(self.page(), self.preview)

    def test_nothing_a_visitor_loads_can_change_the_state(self) -> None:
        for script in sorted((release.ROOT / "assets").glob("*.js")):
            text = script.read_text(encoding="utf-8")
            for word in ("release.json", "copy.txt", TAG, "setupA", "approved"):
                self.assertNotIn(word, text, script.name)
        self.assertNotIn("release/", re.sub(r"<!--.*?-->", "", self.preview).replace("releases/", ""))

    # ---- the proof
    def test_the_proof_is_marked_and_kept_apart(self) -> None:
        for name in ("assets", "posters"):
            (self.root / name).mkdir()
        proof = self.folder / "proof"
        self.assertEqual(self.run_tool("--proof", str(proof))[0], 0)
        page = (proof / "index.html").read_text(encoding="utf-8")
        self.assertIn(release.PROOF_MARK, page)
        self.assertIn("noindex", page)
        self.assertIn("<title>PROOF · ", page)
        self.assertTrue((proof / "PROOF-ONLY.txt").exists())
        for name in ("sitemap.xml", "llms.txt"):
            self.assertEqual((proof / name).read_bytes(), (self.root / name).read_bytes())
        self.assertFalse((proof / "release").exists())
        self.assertEqual(self.page(), self.preview)
        self.assertEqual(self.run_tool("--proof", str(self.root / "proof"))[0], 3)      # never inside the site
        self.assertEqual(self.run_tool("--proof", str(proof))[0], 3)                    # never over something else

    def test_proof_cannot_land_under_a_site_alias(self) -> None:
        for name in ("assets", "posters"):
            (self.root / name).mkdir()
        alias = self.folder / "alias"
        alias.symlink_to(self.root, target_is_directory=True)
        self.root = alias
        self.assertEqual(self.run_tool("--proof", str(alias / "proof"))[0], 3)
        self.assertFalse((alias / "proof").exists())


if __name__ == "__main__":
    unittest.main(verbosity=1)
