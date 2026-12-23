#!/usr/bin/env python3
"""Check the static chapter release contract; editorial checks live in the skill."""
import argparse
import json
import re
import subprocess
import sys
from html.parser import HTMLParser
from pathlib import Path
from urllib.parse import urljoin, urlsplit

ROOT = Path(__file__).resolve().parents[1]
HOST = 'https://rugatha.com'
GA = 'G-BZZFKMJ65Y'
CHAPTER_FILE = re.compile(r'chpt[0-9]+\.html$', re.I)


class ChapterHTML(HTMLParser):
    def __init__(self, source):
        super().__init__(convert_charrefs=True)
        self.head = False
        self.in_title = False
        self.title = ''
        self.meta = {}
        self.links = []
        self.scripts = []
        self.inline = ''
        self.in_script = False
        self.body = {}
        self.roles = set()
        self.ids = set()
        self.feed(source)

    def handle_starttag(self, tag, attrs):
        a = {key: value or '' for key, value in attrs}
        if tag == 'head':
            self.head = True
        if tag == 'body':
            self.body = a
        if self.head and tag == 'title':
            self.in_title = True
        if self.head and tag == 'meta':
            for key in ('name', 'property'):
                if a.get(key):
                    self.meta.setdefault(a[key].lower(), []).append(a.get('content', '').strip())
        if self.head and tag == 'link':
            self.links.append(a)
        if tag == 'script':
            self.scripts.append((self.head, a.get('src', '')))
            self.in_script = self.head and not a.get('src')
        if a.get('data-role'):
            self.roles.add(a['data-role'])
        if a.get('id'):
            self.ids.add(a['id'])

    def handle_endtag(self, tag):
        if tag == 'head':
            self.head = False
        if tag == 'title':
            self.in_title = False
        if tag == 'script':
            self.in_script = False

    def handle_data(self, data):
        if self.in_title:
            self.title += data
        if self.in_script:
            self.inline += data + '\n'


def main():
    parser = argparse.ArgumentParser(description=__doc__)
    parser.add_argument('--root', type=Path, default=ROOT, help='Repository checkout or packaged site')
    args = parser.parse_args()
    root = args.root.resolve()

    def read(name):
        return json.loads((root / name).read_text(encoding='utf-8'))

    nav = read('campaigns/data/chapter-nav.json')
    titles = read('campaigns/data/chapter-titles.json')
    bodies = read('campaigns/data/chapter-content.json')
    cast = {k: read(f'campaigns/pages/{k}.json')[k] for k in ('pcs', 'guest', 'npcs')}
    # Use the same generated chapter graph that chapter-nav.js consumes.
    node = '''
const fs = require('node:fs');
const vm = require('node:vm');
const ctx = {URL, location:new URL('https://rugatha.com/campaigns/index.html'),
  document:{currentScript:{src:'https://rugatha.com/shared/rugatha.config.js'}}};
ctx.window = ctx;
vm.runInNewContext(fs.readFileSync(process.argv[1], 'utf8'), ctx, {timeout:5000});
console.log(JSON.stringify(ctx.RUGATHA_CONFIG.graph.data.filter(x => x.level === 4)));
'''
    graph = {e['id']: e for e in json.loads(subprocess.check_output(
        ['node', '-e', node, root / 'shared/rugatha.config.js'], text=True))}
    pc_names = {entry.get(field) for entry in read('pc/pc_lib') for field in ('name_en', 'name_zh')}
    npc_ids = {entry['id'] for entry in read('npc/data/characters.json')}
    timeline = read('timeline/data/events.json')
    problems = []
    seen = {}
    def require(ok, path, message):
        if not ok:
            problems.append(f'{path}: {message}')

    for file in sorted((root / 'campaigns/pages').rglob('*.html')):
        if file.name != 'index.html' and not CHAPTER_FILE.fullmatch(file.name):
            continue
        doc = ChapterHTML(file.read_text(encoding='utf-8'))
        classes = doc.body.get('class', '').split()
        if file.name == 'index.html' and not (
            'chapter-page-standard' in classes or 'chapter-content' in doc.roles or doc.body.get('data-chapter-content-id')
        ):
            continue
        path = file.relative_to(root).as_posix()
        url = f'{HOST}/{path}'
        canonical = url.removesuffix('index.html') if file.name == 'index.html' else url
        arc_id = file.parent.name
        cid = arc_id if file.name == 'index.html' else f'{arc_id}-{file.stem}'
        # A standalone article may have distinct chapter, story arc and directory names.
        if file.name == 'index.html' and doc.body.get('data-chapter-content-id'):
            cid = doc.body['data-chapter-content-id']
            arc_id = doc.body.get('data-arc') or arc_id
            require(bodies.get(cid, {}).get('source') == path, path, f'wrong source page for {cid}')
            require(urljoin(url, graph.get(cid, {}).get('url') or '') == canonical,
                    path, f'standalone chapter {cid} must link to {canonical}')
        require(cid not in seen, path, f'duplicate chapter ID {cid}')
        seen[cid] = path
        require(bool(doc.title.strip()), path, 'missing HTML title')
        for key in ('description', 'og:title', 'og:description', 'og:url', 'og:image',
                    'twitter:card', 'twitter:title', 'twitter:description', 'twitter:image'):
            values = doc.meta.get(key, [])
            require(len(values) == 1 and all(values), path, f'expected exactly one non-empty {key}')
        require([link.get('href') for link in doc.links if link.get('rel') == 'canonical'] == [canonical],
                path, f'canonical must be {canonical}')
        require(doc.meta.get('og:url') == [canonical], path, 'og:url must match the canonical URL')
        ga_scripts = [src for head, src in doc.scripts if 'googletagmanager.com/gtag/js' in src]
        initialize = re.findall(r"""\bgtag\s*\(\s*['"]config['"]\s*,\s*['"]([^'"]+)['"]""", doc.inline)
        require(ga_scripts == [f'https://www.googletagmanager.com/gtag/js?id={GA}']
                and (True, ga_scripts[0]) in doc.scripts
                and initialize == [GA]
                and re.search(r"\bwindow\.dataLayer\s*=", doc.inline)
                and re.search(r"\bfunction\s+gtag\s*\(", doc.inline)
                and not re.search(r"""\bsend_page_view\s*['"]?\s*:\s*false\b""", doc.inline),
                path, f'expected one GA4 loader and pageview-enabled config for {GA} in the head')

        def asset(ref):
            resolved = urlsplit(urljoin(url, ref))
            return resolved.path if resolved.netloc == 'rugatha.com' else ''

        scripts = {asset(src) for _, src in doc.scripts if src}
        styles = {asset(a['href']) for a in doc.links if a.get('href') and a.get('rel') == 'stylesheet'}
        require({'campaign-page-standard', 'chapter-page-standard'} <= set(classes)
                and 'chapter-content' in doc.roles and '/campaigns/styles/chapter-standard.css' in styles,
                path, 'missing standard chapter layout, stylesheet, or content container')
        protected = doc.body.get('data-choices-config')
        content = bodies.get(cid, {})
        if protected:
            require(doc.body.get('data-chapter-content-id') == cid
                    and (not content.get('lock') or 'password-gate' in doc.ids)
                    and '/campaigns/scripts/adventurer-choices.js' in scripts
                    and (root / 'campaigns/data' / protected).is_file(),
                    path, 'missing protected chapter shell, loader, or choices config')
        else:
            require('/campaigns/scripts/chapter-content.js' in scripts,
                    path, 'missing standard chapter content loader')
        require(isinstance(content.get('content'), dict) and bool(content['content']),
                path, f'missing content record {cid}')
        require(all(isinstance(titles.get(cid, {}).get(k), str) and titles[cid][k].strip() for k in ('zh','en')),
                path, f'missing bilingual title record {cid}')
        require('/campaigns/scripts/chapter-nav.js' in scripts, path, 'missing chapter navigation loader')
        expected_arc = '/' + file.parent.relative_to(root).as_posix() + '/'
        require(nav.get(cid, {}).get('story-arc', {}).get('id') == arc_id
                and nav.get(cid, {}).get('story-arc', {}).get('url') == expected_arc,
                path, f'chapter-nav story arc must link to {expected_arc}')
        require(graph.get(cid, {}).get('url') and graph[cid].get('parent') == arc_id,
                path, 'chapter is not registered under its story arc in shared/rugatha.config.js')
        for role, mapping in cast.items():
            if cid in mapping:
                require(isinstance(mapping[cid], list) and
                        all(isinstance(name, str) and name.strip() for name in mapping[cid]),
                        path, f'invalid {role} cast list (use names or IDs, not objects)')
                for name in mapping[cid] if isinstance(mapping[cid], list) else ():
                    if not isinstance(name, str):
                        continue
                    if role == 'npcs':
                        valid = name in npc_ids or (name.lower().startswith('pc:') and name[3:].strip() in pc_names)
                        # Existing legacy inline name; do not let new chapters inherit an exception.
                        valid = valid or (cid, name) == ('plus-c07-chpt02', 'Joseph')
                    else:
                        valid = name in pc_names
                    require(valid, path, f'unknown {role} reference {name!r}')
    for cid, path in seen.items():
        n = nav.get(cid, {})
        for direction in ('prev-chapter', 'next-chapter'):
            require(direction in n, path, f'missing explicit {direction} (use null for an endpoint)')
            neighbor = n.get(direction)
            for target in neighbor if isinstance(neighbor, list) else [neighbor]:
                if target is None:
                    continue
                target_id = target.get('id') if isinstance(target, dict) else target
                require(isinstance(target_id, str) and target_id in nav and target_id in titles and target_id in graph
                        and (target_id in seen or titles[target_id].get('canonicalId') in seen)
                        and target_id != cid,
                        path, f'{direction} points to missing or invalid chapter {target_id!r}')
    for cid, entry in graph.items():
        # Experience placeholders are not chapters under campaigns/pages.
        if str(entry.get('parent', '')).startswith('exp-'):
            continue
        require(cid in seen or titles.get(cid, {}).get('canonicalId') in seen,
                'shared/rugatha.config.js', f'published chapter node lacks a page: {cid}')
    for item in timeline:
        if item.get('type') == 'event':
            for key in ('date', 'titleZh', 'titleEn', 'descZh', 'descEn'):
                require(isinstance(item.get(key), str) and item[key].strip(),
                        'timeline/data/events.json', f"event {item.get('titleEn')!r} lacks {key}")
    require(bool(seen), 'campaigns/pages', 'no chapter pages discovered')
    if problems:
        print('\n'.join(problems), file=sys.stderr)
        print(f'Chapter release check failed ({len(problems)} problems).', file=sys.stderr)
        return 1
    print(f'Chapter release check passed for {len(seen)} chapter pages. Cast and timeline meaning still require review.')
    return 0


if __name__ == '__main__':
    try:
        raise SystemExit(main())
    except (OSError, ValueError, TypeError, KeyError, AttributeError, subprocess.CalledProcessError) as error:
        print(f'Chapter release check could not read site data: {error}', file=sys.stderr)
        raise SystemExit(1)
