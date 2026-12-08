// Sonde (08/12) : une pièce ouverte dans un onglet du navigateur par une adresse « blob: » créée dans la page de GFS, sous la politique de sécurité de GFS, dans un VRAI Firefox
// (labo/installer-firefox.sh). Résultat : voir docs/faits-verifies.md, fait 268. Usage : KIND=pdf|png CSP=gfs|none node labo/sonde-onglet-blob.mjs ; écrit sa capture dans /tmp/exp.
import { spawn } from 'node:child_process';
import { createServer } from 'node:http';
import { mkdtempSync, writeFileSync } from 'node:fs';
import { tmpdir, homedir } from 'node:os';
import { join } from 'node:path';
import net from 'node:net';
import { openSocket } from '../test/websocket-client.mjs';

const delay = ms => new Promise(r => setTimeout(r, ms));
const CSP = process.env.CSP === 'none' ? '' : `<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self'; style-src 'self'; img-src 'self' data:; frame-src 'self' blob:; connect-src 'self'; base-uri 'none'; form-action 'none'; object-src 'none'">`;
const PDF = `%PDF-1.4
1 0 obj<</Type/Catalog/Pages 2 0 R>>endobj
2 0 obj<</Type/Pages/Kids[3 0 R]/Count 1>>endobj
3 0 obj<</Type/Page/Parent 2 0 R/MediaBox[0 0 300 200]/Contents 4 0 R/Resources<</Font<</F1 5 0 R>>>>>>endobj
4 0 obj<</Length 44>>stream
BT /F1 24 Tf 40 100 Td (BONJOUR PDF) Tj ET
endstream endobj
5 0 obj<</Type/Font/Subtype/Type1/BaseFont/Helvetica>>endobj
trailer<</Root 1 0 R/Size 6>>
%%EOF`;
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64');
const kind = process.env.KIND || 'pdf';
const server = createServer((req, res) => {
  if (req.url === '/p.html') { res.writeHead(200, { 'content-type': 'text/html' }); res.end(`<!doctype html><html><head>${CSP}</head><body><button id="b" style="position:fixed;left:10px;top:10px;width:200px;height:60px">ouvrir</button><script src="/p.js"></script></body></html>`); return; }
  if (req.url === '/p.js') { res.writeHead(200, { 'content-type': 'text/javascript' }); res.end(`
const kind = ${JSON.stringify(kind)};
document.getElementById('b').addEventListener('click', async () => {
  const tab = window.open('', '_blank'); try { tab.opener = null; } catch (e) {}
  const bytes = await (await fetch('/' + kind)).arrayBuffer();
  const blob = new Blob([bytes], { type: kind === 'pdf' ? 'application/pdf' : 'image/png' });
  tab.location.href = URL.createObjectURL(blob);
});`); return; }
  if (req.url === '/pdf') { res.writeHead(200, { 'content-type': 'application/octet-stream' }); res.end(PDF); return; }
  if (req.url === '/png') { res.writeHead(200, { 'content-type': 'application/octet-stream' }); res.end(PNG); return; }
  res.writeHead(404); res.end();
}).listen(8931, '127.0.0.1');

const bin = join(homedir(), '.cache/gfs-firefox/root/envs/ff/bin/firefox');
const profile = mkdtempSync(join(tmpdir(), 'ffx-'));
writeFileSync(join(profile, 'user.js'), 'user_pref("remote.active-protocols", 3);\nuser_pref("browser.shell.checkDefaultBrowser", false);\nuser_pref("pdfjs.disabled", false);\n');
const port = 9333;
const child = spawn(bin, ['--headless', '--no-remote', '--profile', profile, '--remote-debugging-port', String(port), 'about:blank'], { stdio: 'ignore', env: { ...process.env, MOZ_HEADLESS: '1' }, detached: true });
let socket;
for (let i = 0; i < 100; i++) { try { socket = await openSocket(`ws://127.0.0.1:${port}/session`); break; } catch (e) { await delay(200); } }
let next = 1; const waiting = new Map();
socket.onmessage = ev => { const m = JSON.parse(ev.data); const w = waiting.get(m.id); if (w) { waiting.delete(m.id); m.type === 'error' ? w.reject(new Error(m.message)) : w.resolve(m.result); } };
const send = (method, params = {}) => new Promise((resolve, reject) => { const id = next++; waiting.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params })); });
try {
  await send('session.new', { capabilities: {} });
  let { contexts } = await send('browsingContext.getTree');
  const ctx = contexts[0].context;
  await send('browsingContext.navigate', { context: ctx, url: 'http://127.0.0.1:8931/p.html', wait: 'complete' });
  await send('input.performActions', { context: ctx, actions: [{ type: 'pointer', id: 'm', parameters: { pointerType: 'mouse' }, actions: [{ type: 'pointerMove', x: 60, y: 40 }, { type: 'pointerDown', button: 0 }, { type: 'pointerUp', button: 0 }] }] });
  await delay(3500);
  ({ contexts } = await send('browsingContext.getTree'));
  console.log('onglets :', contexts.map(c => c.url));
  const tab = contexts.find(c => c.context !== ctx);
  if (tab) {
    const info = await send('script.evaluate', { expression: 'JSON.stringify({href: location.href, title: document.title, html: document.documentElement.outerHTML.slice(0, 300), viewer: !!document.querySelector("#viewerContainer, #viewer, embed, img")})', target: { context: tab.context }, awaitPromise: true }).catch(e => ({ err: e.message }));
    console.log('contenu :', JSON.stringify(info).slice(0, 700));
    const shot = await send('browsingContext.captureScreenshot', { context: tab.context }).catch(e => ({ err: e.message }));
    if (shot.data) { writeFileSync(`/tmp/exp/tab-${kind}-${process.env.CSP || 'gfs'}.png`, Buffer.from(shot.data, 'base64')); console.log('capture écrite'); } else console.log(shot);
  }
} finally { try { process.kill(-child.pid, 'SIGKILL'); } catch (e) {} server.close(); socket.close(); }
