/**
 * Serves the built game to a tablet in the same network, over https: Safari gives the camera to no other page.
 * The certificate is made here, for this Mac only, so Safari warns once: choose Show Details, then visit the website.
 */
import { execFileSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { networkInterfaces } from 'node:os';
import { fileURLToPath } from 'node:url';
import { preview } from 'vite';

const root = fileURLToPath(new URL('..', import.meta.url)), port = 5443;
const hosts = Object.values(networkInterfaces()).flat().filter(a => a && a.family === 'IPv4' && !a.internal && !a.address.startsWith('169.254.')).map(a => a.address);
if (!hosts.length) { console.error('This Mac is not in a network, so a tablet cannot reach it.'); process.exit(1); }
const dir = `${root}node_modules/.cache/ipad/`, name = `${dir}${hosts.join('_')}`, key = `${name}.key`, cert = `${name}.crt`;
if (!existsSync(cert)) {
  mkdirSync(dir, { recursive: true });
  execFileSync('openssl', ['req', '-x509', '-newkey', 'rsa:2048', '-nodes', '-days', '365', '-subj', '/CN=Operation Zoria', '-addext', `subjectAltName=${hosts.map(h => `IP:${h}`).join()}`, '-addext', 'extendedKeyUsage=serverAuth', '-keyout', key, '-out', cert], { stdio: 'ignore' });
}
await preview({ root, preview: { host: true, port, strictPort: true, https: { key: readFileSync(key), cert: readFileSync(cert) } } });
console.log(`\nOpen on the iPad, in the same Wi-Fi:\n${hosts.map(h => `  https://${h}:${port}`).join('\n')}\n\nSafari warns once, because this Mac made the certificate itself.\nControl-C stops it.`);
