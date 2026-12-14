import test from 'node:test';
import assert from 'node:assert/strict';
import vm from 'node:vm';
import {readFileSync} from 'node:fs';
const source=readFileSync('experience/cons/d3/2026/helper/sw.js','utf8');
test('the archived helper worker activates immediately, removes its caches and unregisters', async () => {
 const listeners = {};
 const deleted = [];
 let skipped = false;
 let unregistered = false;
 const self = {
  addEventListener: (name, listener) => { listeners[name] = listener; },
  skipWaiting: async () => { skipped = true; },
  registration: { unregister: async () => { unregistered = true; } }
 };
 const caches = {
  keys: async () => ['rugatha-pwa-v31-static', 'd3-helper-shell-v1', 'd3-helper-shell-v6'],
  delete: async key => { deleted.push(key); }
 };
 vm.runInNewContext(source, { self, caches });
 let finished;
 const event = { waitUntil: promise => { finished = promise; } };
 listeners.install(event);
 await finished;
 assert.equal(skipped, true);
 listeners.activate(event);
 await finished;
 assert.deepEqual(deleted, ['d3-helper-shell-v1', 'd3-helper-shell-v6']);
 assert.equal(unregistered, true);
 assert.equal(listeners.fetch, undefined);
});
test('helper manifest has an independent identity and a scope limited to its entry page',()=>{
 const manifest=JSON.parse(readFileSync('experience/cons/d3/2026/helper/manifest.webmanifest','utf8'));
 assert.equal(manifest.id,'/2026-d3-helper.html');assert.equal(manifest.scope,'/experience/cons/d3/2026/helper/');assert.equal(manifest.start_url,manifest.scope);
 assert.equal(manifest.icons[0].src,'/assets/2026-d3-helper.png');
 assert.equal(manifest.display,'standalone');assert.ok(manifest.icons.some(icon=>icon.sizes==='512x512'));
});

test('previous helper entry point aliases remain removed', async () => {
 const {existsSync}=await import('node:fs');
 for(const old of ['2026-d3-helper.html','2026-d3-helper.webmanifest','2026-d3-helper-sw.js','experience/cons/d3/2026/helper.js','experience/cons/d3/2026/helper.css','experience/cons/d3/2026/helper-pwa.js'])assert.equal(existsSync(old),false,old);
});
