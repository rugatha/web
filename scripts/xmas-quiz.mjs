// Standalone LAN mode. Serve only the quiz assets, never the repository.
import { createServer } from 'node:http';
import { existsSync, readFileSync, mkdirSync, writeFileSync, renameSync } from 'node:fs';
import { dirname, resolve } from 'node:path';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { newGame, applyAction, view, QuizError } from '../functions/quiz/game.js';

const assets = new URL('../experience/xmas/', import.meta.url);
const types = { 'index.html': 'text/html', 'app.js': 'text/javascript', 'connection.js': 'text/javascript', 'quiz.css': 'text/css',
  'qrcode.js': 'text/javascript', 'party.webp': 'image/webp' };

function localAddress() {
  const addresses = Object.values(networkInterfaces()).flat().filter(i => i.family === 'IPv4' && !i.internal);
  return addresses.find(i => /^(192\.168\.|10\.|172\.(1[6-9]|2\d|3[01])\.)/.test(i.address))?.address;
}

export function quizServer({ file, address = localAddress() || '127.0.0.1' } = {}) {
  let game = file && existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : newGame();
  const clients = new Set();
  function send(client) {
    const { res, host, room } = client;
    const state = host || room === game.room ? view(game, host) : null;
    res.write('data: ' + JSON.stringify({ state, now: Date.now() }) + '\n\n');
    if (!state) res.end();
  }

  return createServer(async (req, res) => {
    const port = req.socket.localPort;
    const authority = req.headers.host;
    const loopback = ['localhost', '127.0.0.1'].some(h => authority === h + ':' + port) &&
      req.socket.remoteAddress === '127.0.0.1';
    const origin = 'http://' + authority;
    if ((!loopback && authority !== address + ':' + port) || !/^\/(?![\\/])/.test(req.url) ||
        (req.headers.origin && req.headers.origin !== origin)) return res.writeHead(403).end();
    const url = new URL(req.url, origin);
    const host = loopback && url.searchParams.has('host');
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('X-Frame-Options', 'DENY');
    res.setHeader('Referrer-Policy', 'no-referrer');
    if (url.origin !== origin) return res.writeHead(403).end();
    if (url.pathname === '/events') {
      res.writeHead(200, { 'Content-Type': 'text/event-stream' });
      const client = { res, host, room: url.searchParams.get('room') };
      const keepAlive = setInterval(() => res.write(': ping\n\n'), 15000);
      res.on('close', () => { clearInterval(keepAlive); clients.delete(client); });
      clients.add(client);
      send(client);
      return;
    }
    if (url.pathname === '/action' && req.method === 'POST') {
      if (req.headers.origin !== origin || req.headers['content-type'] !== 'application/json') {
        return res.writeHead(403).end();
      }
      res.setHeader('Content-Type', 'application/json');
      try {
        let body = '';
        req.setEncoding('utf8');
        for await (const part of req) {
          body += part;
          if (body.length > 10000) throw new QuizError('資料過長');
        }
        const updated = structuredClone(game);
        const result = applyAction(updated, JSON.parse(body), host);
        if (file) {
          mkdirSync(dirname(file), { recursive: true });
          writeFileSync(file + '.tmp', JSON.stringify(updated), { mode: 0o600 });
          renameSync(file + '.tmp', file);
        }
        game = updated;
        for (const client of clients) send(client);
        res.end(JSON.stringify(result));
      } catch (error) {
        res.writeHead(400).end(JSON.stringify({ error: error instanceof QuizError ? error.message : '無法儲存，請再試一次' }));
      }
      return;
    }
    const name = url.pathname.slice(1) || 'index.html';
    if (!Object.hasOwn(types, name)) return res.writeHead(404).end();
    let content = readFileSync(new URL(name, assets));
    if (name === 'index.html') {
      content = content.toString().replace('<body>', '<body data-lan="http://' + address + ':' + port + '/">');
    }
    res.writeHead(200, { 'Content-Type': types[name] }).end(content);
  });
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const address = process.env.QUIZ_IP || localAddress() || '127.0.0.1';
  const port = Number(process.env.PORT || 8787);
  const file = fileURLToPath(new URL('../output/quiz/game.json', import.meta.url));
  quizServer({ address, file }).listen(port, '0.0.0.0', () => {
    console.log('主持台  http://127.0.0.1:' + port + '/?host');
    console.log(address === '127.0.0.1' ? '未偵測到區網。請連上 Wi-Fi 後重新啟動。' : '玩家請連同一個 Wi-Fi，掃描主持台 QR Code 加入。');
  });
}
