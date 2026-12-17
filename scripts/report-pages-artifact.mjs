import { readdir, stat } from 'node:fs/promises';
import { createReadStream } from 'node:fs';
import { createHash } from 'node:crypto';
import { join, resolve } from 'node:path';

const [directory, flag, reference] = process.argv.slice(2);
if (!directory || (flag && (flag !== '--against' || !reference)) || process.argv.length > 5) {
  console.error('Usage: node scripts/report-pages-artifact.mjs <artifact> [--against <baseline-artifact>]');
  process.exit(2);
}

async function inventory(root) {
  const records = new Map();
  async function walk(relative = '') {
    for (const item of await readdir(join(root, relative), { withFileTypes: true })) {
      const key = relative ? `${relative}/${item.name}` : item.name;
      if (item.isDirectory()) {
        await walk(key);
      } else if (item.isFile()) {
        const file = join(root, key);
        records.set(key, { file, size: (await stat(file)).size });
      } else {
        throw new Error(`Unexpected non-regular artifact entry: ${key}`);
      }
    }
  }
  await walk();
  if (!records.has('index.html')) throw new Error('Not a Pages artifact: index.html is absent');
  return records;
}

async function digest(file) {
  const hash = createHash('sha256');
  for await (const bytes of createReadStream(file)) hash.update(bytes);
  return hash.digest('hex');
}

const files = await inventory(resolve(directory));
const parts = new Map();
for (const [path, { size }] of files) {
  const key = path.includes('/') ? path.split('/', 1)[0] : '(root)';
  const group = parts.get(key) || { count: 0, size: 0 };
  group.count++;
  group.size += size;
  parts.set(key, group);
}
const totals = [...files.values()].reduce((sum, file) => sum + file.size, 0);
const html = [...files.keys()].filter(path => /\.html$/i.test(path)).length;
const number = value => value.toLocaleString('en-US');
const cell = value => value.replace(/[&<>|`]/g, c => ({'&':'&amp;', '<':'&lt;', '>':'&gt;', '|':'&#124;', '`':'&#96;'}[c]));
console.log(`## Pages artifact footprint\n\n${number(files.size)} files, ${number(html)} HTML files, ${number(totals)} bytes uncompressed. These are deploy sizes, not browser download or load-time estimates.\n`);
console.log('| Section | Files | Bytes |\n| --- | ---: | ---: |');
for (const [name, group] of [...parts].sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0]))) {
  console.log(`| ${cell(name)} | ${number(group.count)} | ${number(group.size)} |`);
}
console.log('\n### Largest individual files\n\n| Path | Bytes |\n| --- | ---: |');
for (const [key, file] of [...files].sort((a, b) => b[1].size - a[1].size || a[0].localeCompare(b[0])).slice(0, 12)) {
  console.log(`| ${cell(key)} | ${number(file.size)} |`);
}

if (reference) {
  const baseline = await inventory(resolve(reference));
  const added = [...files.keys()].filter(key => !baseline.has(key)).sort();
  const removed = [...baseline.keys()].filter(key => !files.has(key)).sort();
  const changed = [];
  for (const key of [...files.keys()].filter(key => baseline.has(key)).sort()) {
    const current = files.get(key);
    const previous = baseline.get(key);
    if (current.size !== previous.size || (await digest(current.file)) !== (await digest(previous.file))) {
      changed.push(key);
    }
  }
  if (added.length + removed.length + changed.length === 0) {
    console.log(`\nVerified: all ${number(files.size)} paths and file contents are unchanged from the baseline artifact.`);
  } else {
    for (const [type, list] of [['Added', added], ['Removed', removed], ['Modified', changed]]) {
      if (list.length) console.error(`${type} (${list.length}):\n${list.join('\n')}`);
    }
    process.exitCode = 1;
  }
}
