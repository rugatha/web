"""Write page-specific search/share descriptions into the staged Pages HTML only."""

import argparse
import html
import re
from pathlib import Path
from urllib.parse import quote

# One description per intent. Detail pages keep their existing titles, names and summaries.
LANDING = {
    "index.html": "Rugatha 是原創龍與地下城（D&D）世界。閱讀跑團紀錄、探索角色與地圖，或從新手桌上型角色扮演遊戲體驗團開始冒險。",
    "about-us/index.html": "認識 Rugatha 如何從 D&D 跑團發展成原創世界觀與台灣 TRPG 社群，回顧長團、體驗團和展會合作的里程碑。",
    "campaigns/index.html": "閱讀 Rugatha 龍與地下城跑團紀錄：從進行中與已完結的長團，找到各故事弧、章節與登場角色。",
    "campaigns/active/index.html": "查看 Rugatha 進行中的 D&D 長團、故事進度與下次跑團資訊。",
    "campaigns/closed/index.html": "回顧 Rugatha 已完結的 D&D 長團，從故事弧與章節閱讀完整跑團紀錄。",
    "campaigns/pages/index.html": "Browse the Rugatha campaign archive: Dungeons & Dragons session recaps, story arcs, and side stories in an original setting.",
    "characters/index.html": "Browse the player characters and NPCs of Rugatha, an original Dungeons & Dragons setting.",
    "pc/index.html": "查閱 Rugatha D&D 長團的玩家角色（PC），依團別查看角色肖像、職業與冒險經歷。",
    "npc/index.html": "在 Rugatha D&D 人物圖鑑查找非玩家角色（NPC），可依關鍵字、種族、信仰與地點篩選。",
    "npc/appearance-timeline/index.html": "Follow NPC appearances across Rugatha D&D campaigns in chronological order within the story.",
    "map/index.html": "從卓尼森互動地圖與地點圖鑑探索 Rugatha 原創 TRPG 世界，認識各個時空的城鎮、地標與故事。",
    "map/map/index.html": "縮放 Rugatha TRPG 世界的卓尼森島地圖，點選標記查找地名，或前往地點圖鑑閱讀背景。",
    "map/location/index.html": "探索 Rugatha 桌上型角色扮演世界的地點圖鑑：從時空與國家一路查到城鎮、街巷與冒險足跡。",
    "deities/index.html": "Explore the gods, domains, and faiths of Rugatha, an original setting for tabletop role-playing games (TTRPGs).",
    "emperors/index.html": "認識卓尼森歷任皇帝與重要歷史人物，了解這座島在 Rugatha D&D 世界中的發展。",
    "timeline/index.html": "Track Dranison's history and compare in-world dates across Rugatha's D&D campaign timelines.",
    "relation-graph/index.html": "用 Rugatha 人物關係圖探索 D&D 團錄中的角色連結，點選節點查看人物資訊。",
    "experience/index.html": "想試玩龍與地下城？Rugatha 提供新手友善的 D&D 桌上型角色扮演遊戲體驗，這裡可查看劇本、場次與玩家回饋。",
    "experience/register/index.html": "報名 Rugatha 新手 D&D 體驗團，查看桌上型角色扮演場次、活動地點與參加方式。",
    "experience/subscribe/index.html": "訂閱 Rugatha TRPG 體驗團快報，新場次開放時收到劇本、時間、地點與龍與地下城報名資訊。",
    "toolbox/index.html": "Rugatha D&D 5e 跑團工具箱：查閱能力、技能與戰鬥規則，擲骰，或使用角色卡工具。",
    "toolbox/dice_roll/index.html": "使用 Rugatha 的桌上角色扮演擲骰工具，選擇骰種與數量，快速擲出跑團需要的骰子。",
    "toolbox/alignment/index.html": "查閱 D&D 九宮格陣營，以守序至混亂、善良至邪惡兩條軸線分辨各種角色立場。",
    "d20/index.html": "線上擲出一顆立體 d20（二十面骰），適合 D&D 或其他 TRPG 的骰子檢定。",
}
CAMPAIGNS = {
    "rugatha": "Read the original Rugatha D&D campaign through its story arcs, session recaps, and cast.",
    "rugatha-plus": "Follow Rugatha Plus, the D&D campaign continuing the main story, through its story arcs and chapter recaps.",
    "rugatha-lite": "Explore Rugatha Lite, a separate D&D campaign in the Rugatha world, through its story arcs and session recaps.",
    "rugatha-wilds": "Read the Rugatha Wilds D&D campaign, with its own story arcs, chapter recaps, and cast.",
    "rugatha-brown": "Browse Rugatha Brown's D&D campaign archive, with story arcs and chapter recaps.",
    "rugatha-legends": "Read Rugatha Legends, a collection of side stories from the original Rugatha D&D setting.",
    "rugatha-veil": "Explore Rugatha Veil, a D&D campaign about deceit and theater in Ultisen, and follow its story arcs.",
    "rugatha-prosper": "Explore Rugatha Prosper, a D&D campaign about trade and wealth in Kalinius, and follow its story arcs.",
}
HEAD = re.compile(r"(<head\b[^>]*>)(.*?)(</head\s*>)", re.I | re.S)
TAG = re.compile(r"""<meta\b(?:[^"'<>]|"[^"]*"|'[^']*')*>""", re.I)
ATTRIBUTE = re.compile(r"""([^\s<>=/"']+)\s*=\s*(?:"([^"]*)"|'([^']*)')""", re.S)
COMMENTS_AND_SCRIPTS = re.compile(r"<!--.*?-->|<script\b[^>]*>.*?</script\s*>", re.I | re.S)
DESC_KEYS = {"description", "og:description", "twitter:description"}
BASE = "https://rugatha.com/"
CANONICAL = re.compile(r"""<link\b[^>]*\brel=["']canonical["'][^>]*\bhref=["']([^"']+)["']""", re.I)
RPG_TERM = re.compile(r"龍與地下城|桌上(?:型)?角色扮演|D&D|\bDungeons (?:&|and) Dragons\b|\bT?TRPGs?\b", re.I)


def attributes(tag):
    return {m[1].lower(): html.unescape(m[2] if m[2] is not None else m[3])
            for m in ATTRIBUTE.finditer(tag)}


def choose_description(path, old, clean_head):
    if path in LANDING:
        return LANDING[path]
    campaign = re.fullmatch(r"campaigns/pages/([^/]+)/index\.html", path)
    if campaign and campaign[1] in CAMPAIGNS:
        return CAMPAIGNS[campaign[1]]
    if RPG_TERM.search(old):
        return old
    if path.startswith("campaigns/pages/"):
        if "a Rugatha chapter record with story content, chapter navigation, and related characters" in old:
            return old.replace("a Rugatha chapter record with story content, chapter navigation, and related characters",
                               "a chapter recap from a Rugatha D&D campaign", 1)
        if "a Rugatha story arc with overview, chapter navigation, and related campaign context" in old:
            return old.replace("a Rugatha story arc with overview, chapter navigation, and related campaign context",
                               "a Rugatha D&D story arc with chapter recaps", 1)
        if "a Rugatha campaign page with chapter navigation, story context, and related records" in old:
            return old.replace("a Rugatha campaign page with chapter navigation, story context, and related records",
                               "a story or session recap from the Rugatha D&D setting", 1)
        # Custom campaign summaries can be localized. Keep the original wording.
        return old.replace("Rugatha campaign", "Rugatha D&D campaign", 1)
    if path.startswith("pc/articles/"):
        return old.replace("a player character in Rugatha", "a player character in the Rugatha D&D campaigns", 1)
    if path.startswith("npc/npc_page/pages/"):
        return old.replace("an NPC in Rugatha", "an NPC in the Rugatha D&D setting", 1)
    if path.startswith("deities/pages/"):
        return old.replace("a deity in Rugatha", "a deity in the Rugatha D&D setting", 1)
    if path.startswith("map/location/") and old:
        match = re.search(r"<title>(.*?)</title>", clean_head, re.I | re.S)
        if match:
            name = html.unescape(match[1]).partition(" | ")[0].strip()
            summary = " ".join(old.split())
            return f"{name}｜Rugatha TRPG 地點圖鑑。{summary}" if name else old
    return old


def rewrite_page(path, source):
    found = HEAD.search(source)
    if not found:
        return source
    head = found[2]
    clean = COMMENTS_AND_SCRIPTS.sub("", head)
    canonical = CANONICAL.findall(clean)
    suffix = path.removesuffix("index.html") if path == "index.html" or path.endswith("/index.html") else path
    if len(canonical) != 1 or html.unescape(canonical[0]) not in {BASE + suffix, BASE + quote(suffix), BASE + path, BASE + quote(path)}:
        return source

    metas = [attributes(m[0]) for m in TAG.finditer(clean)]
    if any(m.get("name", "").lower() in {"robots", "googlebot"} and
           re.search(r"\b(?:noindex|none|nosnippet)\b", m.get("content", ""), re.I) for m in metas):
        return source
    existing = [m.get("content", "") for m in metas if m.get("name", "").lower() == "description"]
    if len(existing) != 1 or not existing[0].strip():
        return source
    description = choose_description(path, existing[0], clean)
    if description == existing[0]:
        return source

    def update(match):
        if not match[0].lower().startswith("<meta"):
            return match[0]
        m = attributes(match[0])
        if (m.get("name") or m.get("property") or "").lower() not in DESC_KEYS:
            return match[0]
        return re.sub(r"""(\bcontent\s*=\s*)(?:"[^"]*"|'[^']*')""",
                      lambda value: f'{value[1]}"{html.escape(description, quote=True)}"',
                      match[0], count=1, flags=re.I)

    new_head = re.sub(f"{COMMENTS_AND_SCRIPTS.pattern}|{TAG.pattern}", update, head, flags=re.I | re.S)
    return source[:found.start(2)] + new_head + source[found.end(2):]


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument("--root", type=Path, required=True, help="Staged Pages artifact directory")
    args = parser.parse_args()
    if not (args.root / "CNAME").is_file() or not (args.root / "index.html").is_file() or (args.root / ".git").exists():
        parser.error("--root must be the staged Pages artifact, not the repository")
    changed = 0
    for path in sorted(args.root.rglob("*.html")):
        old = path.read_bytes().decode("utf-8")
        new = rewrite_page(path.relative_to(args.root).as_posix(), old)
        if old != new:
            path.write_bytes(new.encode("utf-8"))
            changed += 1
    print(f"Updated search and share descriptions on {changed} public HTML pages.")


if __name__ == "__main__":
    main()
