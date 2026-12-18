import html
import runpy
import unittest
from pathlib import Path

rewrite = runpy.run_path(str(Path(__file__).resolve().parents[1] /
                             "scripts/update-search-descriptions.py"))["rewrite_page"]


def page(path, description, extra=""):
    value = html.escape(description, quote=True)
    return f"""<html><head>
<title>布魯斯 | Rugatha</title>
<link rel="canonical" href="https://rugatha.com/{path}">
<meta name="description" content="{value}">
<meta property="og:description" content="{value}">
<meta name="twitter:description" content="{value}">
{extra}
</head><body><h1>Leave this alone</h1></body></html>"""


class SearchDescriptionsTest(unittest.TestCase):
    def test_home_social_metadata_and_idempotence(self):
        source = page("", "Original homepage copy")
        updated = rewrite("index.html", source)
        self.assertEqual(updated.count("龍與地下城（D&amp;D）"), 3)
        self.assertIn("桌上型角色扮演遊戲", updated)
        self.assertNotIn('name="keywords"', updated)
        self.assertEqual(rewrite("index.html", updated), updated)

    def test_detail_preserves_title_cast_and_body(self):
        path = "campaigns/pages/rugatha-plus/plus-c08/chpt08.html"
        old = ("Read 寂靜之頂, a Rugatha chapter record with story content, "
               "chapter navigation, and related characters. Featuring PCs Midori & Ron.")
        original = page(path, old, '<meta property="article:tag" content="Ron">')
        new = rewrite(path, original)
        self.assertIn("Read 寂靜之頂, a chapter recap from a Rugatha D&amp;D campaign", new)
        self.assertIn("Featuring PCs Midori &amp; Ron.", new)
        self.assertIn('<meta property="article:tag" content="Ron">', new)
        self.assertEqual(new.split("</head>")[1], original.split("</head>")[1])

    def test_generated_location_keeps_unique_content(self):
        p = "map/location/desert/index.html"
        original = page("map/location/desert/", "第一行。\n第二行。")
        new = rewrite(p, original)
        self.assertIn("布魯斯｜Rugatha TRPG 地點圖鑑。第一行。 第二行。", new)
        self.assertEqual(rewrite(p, new), new)

    def test_hidden_unlaunched_and_noncanonical_pages_unchanged(self):
        for extra in ('<meta name="robots" content="noindex, follow">',
                      '<meta name="googlebot" content="nosnippet">'):
            original = page("", "Keep me", extra)
            self.assertEqual(rewrite("index.html", original), original)
        for p in ("species/", "admin/", "toolbox/character_sheet/", "experience/xmas/"):
            original = page(p, "Keep me")
            self.assertEqual(rewrite(p + "index.html", original), original)
        alias = page("canonical/", "Keep me")
        self.assertEqual(rewrite("pc/index.html", alias), alias)

    def test_embedded_tags_are_not_modified(self):
        ignored = ('<ScRiPt>const s = \'<meta name="description" content="keep">\';</sCrIpT>'
                   '<!-- <meta name="description" content="also keep"> -->')
        result = rewrite("index.html", page("", "Default", ignored))
        self.assertIn(ignored, result)


if __name__ == "__main__":
    unittest.main()
