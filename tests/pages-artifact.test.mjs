import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import { mkdtemp, mkdir, rm, writeFile, unlink } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { fileURLToPath } from 'node:url';
import test from 'node:test';

const script = fileURLToPath(new URL('../scripts/report-pages-artifact.mjs', import.meta.url));
const run = (...args) => spawnSync(process.execPath, [script, ...args], { encoding: 'utf8' });

async function fixture(t) {
  const tmp = await mkdtemp(join(tmpdir(), 'rugatha-pages-test-'));
  t.after(() => rm(tmp, { recursive: true, force: true }));
  const before = join(tmp, 'before');
  const after = join(tmp, 'after');
  for (const dir of [before, after]) {
    await mkdir(join(dir, 'campaigns'), { recursive: true });
    await writeFile(join(dir, 'index.html'), 'home');
    await writeFile(join(dir, 'campaigns', 'index.html'), 'page');
    await writeFile(join(dir, 'robots.txt'), 'policy');
  }
  return { after, before };
}

test('same artifact has the same paths and bytes', async t => {
  const { after, before } = await fixture(t);
  const result = run(after, '--against', before);
  assert.equal(result.status, 0, result.stderr);
  assert.match(result.stdout, /3 files, 2 HTML files, 14 bytes uncompressed/);
  assert.match(result.stdout, /all 3 paths and file contents are unchanged/);
});

test('reports new, removed and same-size modified files', async t => {
  const { after, before } = await fixture(t);
  await writeFile(join(after, 'campaigns', 'index.html'), 'diff');
  await writeFile(join(after, 'new.html'), 'new');
  await unlink(join(after, 'robots.txt'));
  const result = run(after, '--against', before);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /Added \(1\):\nnew\.html/);
  assert.match(result.stderr, /Removed \(1\):\nrobots\.txt/);
  assert.match(result.stderr, /Modified \(1\):\ncampaigns\/index\.html/);
});

test('rejects a directory without the packaged homepage', async t => {
  const { after } = await fixture(t);
  await unlink(join(after, 'index.html'));
  const result = run(after);
  assert.equal(result.status, 1);
  assert.match(result.stderr, /index\.html is absent/);
});
