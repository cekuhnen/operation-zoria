/**
 * Measures how fast the game draws on a real tablet: `node tools/speed/server.mjs`, then open the link it prints on the tablet.
 * The page plays the largest battle by itself (tools/speed/page.js), sends its numbers here, and waits. After a new build (`--build`
 * from another terminal) it loads itself again, so the tablet is touched only once. Results and pictures go to node_modules/.cache/speed.
 */
import { execFileSync } from 'node:child_process';
import { appendFileSync, existsSync, mkdirSync, readFileSync, statSync, writeFileSync } from 'node:fs';
import { createServer as plain } from 'node:http';
import { createServer } from 'node:https';
import { networkInterfaces } from 'node:os';
import { extname, join, normalize, sep } from 'node:path';
import { fileURLToPath } from 'node:url';
import { build } from 'vite';

const root = fileURLToPath(new URL('../..', import.meta.url)), here = fileURLToPath(new URL('.', import.meta.url)), port = 5444;
const cache = `${root}node_modules/.cache/speed/`, site = `${cache}site`, job = `${cache}job.json`;
mkdirSync(cache, { recursive: true });

if (process.argv.includes('--build') || !existsSync(`${site}/index.html`)) {
  // The hooks the page needs are only in development builds. The code is minified as usual.
  process.env.NODE_ENV = 'development';
  await build({ root, mode: 'development', logLevel: 'error', build: { outDir: site, emptyOutDir: true } });
  writeFileSync(`${site}/index.html`, readFileSync(`${site}/index.html`, 'utf8').replace('<head>', '<head><script src="/speed.js"></script>'));
  writeFileSync(job, JSON.stringify({ id: Date.now(), label: process.argv[process.argv.indexOf('--build') + 1] ?? 'first' }));
  console.log('Built');
  if (process.argv.includes('--build')) process.exit(0);
}

const hosts = Object.values(networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')).map(a => a.address);
const name = `${cache}${hosts.join('_') || 'local'}`, key = `${name}.key`, cert = `${name}.crt`;
if (!existsSync(cert)) execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '365', '-subj', '/CN=Operation Zoria', '-addext', `subjectAltName=${['DNS:localhost', ...hosts.map(h => `IP:${h}`)].join()}`, '-addext', 'extendedKeyUsage=serverAuth', '-keyout', key, '-out', cert], { stdio: 'ignore' });

const TYPES = { '.html': 'text/html', '.js': 'text/javascript', '.css': 'text/css', '.json': 'application/json', '.png': 'image/png', '.jpg': 'image/jpeg', '.webp': 'image/webp', '.wasm': 'application/wasm', '.svg': 'image/svg+xml', '.mp3': 'audio/mpeg', '.m4a': 'audio/mp4' };
const answer = (req, res) => {
  const path = decodeURIComponent(new URL(req.url, 'https://x').pathname);
  const send = (code, type, body) => { res.writeHead(code, { 'content-type': type, 'cache-control': 'no-store' }); res.end(body); };
  if (path === '/speed.js') return send(200, 'text/javascript', readFileSync(`${here}page.js`));
  if (path === '/speed/job') return send(200, 'application/json', readFileSync(job));
  if (path === '/speed/report' && req.method === 'POST') {
    const parts = []; let size = 0;
    req.on('data', c => { size += c.length; if (size > 4_000_000) req.destroy(); else parts.push(c); });
    req.on('end', () => {
      try {
        const { picture, ...r } = JSON.parse(Buffer.concat(parts).toString());
        if (picture) { r.picture = `${cache}${r.device === 'tablet' ? 'tablet' : 'computer'}-${+r.job}-${String(r.name).replace(/[^a-z0-9]+/gi, '-').slice(0, 40)}.jpg`; writeFileSync(r.picture, Buffer.from(String(picture).split(',')[1], 'base64')); }
        appendFileSync(`${cache}results.jsonl`, JSON.stringify(r) + '\n');
        console.log(JSON.stringify(r));
        send(200, 'text/plain', 'ok');
      } catch { send(400, 'text/plain', 'bad'); }
    });
    return;
  }
  const file = normalize(join(site, path === '/' ? 'index.html' : path));
  if (!file.startsWith(site + sep) || !existsSync(file) || !statSync(file).isFile()) return send(404, 'text/plain', 'Not found');
  send(200, TYPES[extname(file)] ?? 'application/octet-stream', readFileSync(file));
};
// The computer itself gets a plain address, only for trying the page out.
plain(answer).listen(port + 1, '127.0.0.1');
createServer({ key: readFileSync(key), cert: readFileSync(cert) }, answer).listen(port, () => console.log(`Open on the tablet, in the same Wi-Fi:\n${hosts.map(h => `  https://${h}:${port}`).join('\n')}`));
