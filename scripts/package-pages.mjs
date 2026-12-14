import { execFileSync } from 'node:child_process';
import { copyFile, mkdir } from 'node:fs/promises';
import { existsSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

// Ship runtime files only. Maintenance scripts, tests and local previews stay out
// of the public Pages artifact, including tests nested inside site directories.
const root = resolve(dirname(fileURLToPath(import.meta.url)), '..');
if (!process.argv[2]) throw new Error('Provide an empty output directory');
const output = resolve(process.argv[2]);
if (output === root) throw new Error('Output must differ from the source directory');
const publicDirectories = new Set([
  'about-us', 'admin', 'assets', 'campaigns', 'characters', 'd20', 'deities',
  'emperors', 'experience', 'map', 'member', 'npc', 'pc', 'relation-graph',
  'shared', 'species', 'styles', 'timeline', 'toolbox'
]);
const publicRootFiles = new Set(['CNAME', 'index.html', 'manifest.webmanifest', 'sw.js']);
const archivedD3Directory = 'experience/cons/d3/2026/';
const retainedD3Files = new Set([
  'pricing.js', 'registration-store.js', 'schedule.js', // Used by the admin dashboard.
  'helper/sw.js', // Retires the previously installed helper PWA.
  'feedback/index.html', 'feedback/styles.css', 'feedback/marked.min.js',
  'feedback/feedback.js', 'feedback/feedback-store.js'
]);
const files = execFileSync('git', ['ls-files', '-z', '--cached', '--others', '--exclude-standard'], {
  cwd: root, encoding: 'utf8'
}).split('\0').filter(Boolean);
// Generated before packaging by the Pages workflow; ignored by Git but public.
files.push('experience/subscribe/experience-notification.html');
let copied = 0;
for (const file of new Set(files)) {
  const parts = file.split('/');
  const allowed = parts.length === 1 ? publicRootFiles.has(file) : publicDirectories.has(parts[0]);
  if (!allowed || parts.some(part => part.startsWith('.') || ['tests', '__tests__', '__pycache__'].includes(part))) continue;
  if (file.startsWith(archivedD3Directory) && !retainedD3Files.has(file.slice(archivedD3Directory.length))) continue;
  // The Yair original is archived in Storage; exclude it even if tracked again.
  if (file === 'assets/TheSearchForYair.jpg') continue;
  if (file.startsWith('shared/scripts/') || /(?:\.(?:test|spec)\.[cm]?js|\.(?:md|py|pyc|log))$/i.test(file)) continue;
  // git ls-files also includes tracked paths removed in an uncommitted cleanup.
  if (!existsSync(resolve(root, file))) continue;
  const destination = resolve(output, file);
  await mkdir(dirname(destination), { recursive: true });
  await copyFile(resolve(root, file), destination);
  copied += 1;
}
console.log(`Prepared ${copied} public files in ${output}`);
