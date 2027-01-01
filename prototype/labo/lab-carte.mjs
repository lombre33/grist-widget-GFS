// Les aides de mesure du fond de carte OpenStreetMap, communes à run-annuaire-plan.mjs (le plan des bâtiments, lot 5) et run-lieux-carte.mjs (la vue « Carte » d'un annuaire des
// lieux, 01/01/2027) : le cadre isolé de la carte (carte/index.html), ses repères, et ce que sert le laboratoire à la place d'Internet (le nuage n'a pas de réseau vers
// cdn.jsdelivr.net ni tile.openstreetmap.org) : Leaflet aux octets de la copie de GFS, des tuiles d'une couleur unie.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { waitFor } from './lab-pdf.mjs';

export const CDN = { js: 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.js', css: 'https://cdn.jsdelivr.net/npm/leaflet@1.9.4/dist/leaflet.css' };
export const TILE_HOST = /^https:\/\/tile\.openstreetmap\.org\//;
export const CARTE_PAGE = /\/prototype\/carte\/index\.html/;
export const carteOf = page => page.frames().find(each => CARTE_PAGE.test(each.url())) || null;
export const pinsOf = async carte => (await carte.locator('.pin').evaluateAll(list => list.map(node => ({ name: node.querySelector('.pin-name').textContent.trim(), n: node.querySelector('.pin-n') ? node.querySelector('.pin-n').textContent.trim() : null, bare: node.classList.contains('is-bare'),
  dim: node.classList.contains('is-dim'), label: node.getAttribute('aria-label') }))));
// Le cadre de la carte s'ouvre (la page est servie, Leaflet chargé, les repères posés) : `count` repères attendus.
export async function carteReady(page, count, label) {
  await waitFor(page, `${label} : le cadre de la carte`, async () => Boolean(carteOf(page)), 20000);
  const carte = carteOf(page);
  if (!carte) return null;
  await waitFor(page, `${label} : ${count} repère(s)`, async () => (await carte.locator('.pin').count()) === count, 20000);
  return carte;
}
// Une tuile de couleur unie, comme en dessinerait OpenStreetMap (le cloud n'a pas de réseau) : les octets d'un PNG.
export const tilePng = page => page.evaluate(() => {
  const canvas = document.createElement('canvas');
  canvas.width = 256;
  canvas.height = 256;
  const context = canvas.getContext('2d');
  context.fillStyle = '#e8eadf';
  context.fillRect(0, 0, 256, 256);
  context.strokeStyle = '#b7c4a5';
  context.strokeRect(0, 0, 256, 256);
  return canvas.toDataURL('image/png').split(',')[1];
}).then(base64 => Buffer.from(base64, 'base64'));

// Ce que sert le laboratoire à la place d'Internet pour la carte, sans panne voulue : Leaflet (le script et la feuille) aux octets de la copie de GFS à l'adresse du CDN,
// des tuiles d'une couleur unie à celle d'OpenStreetMap, une page vide à celle de la mention « © OpenStreetMap ». Rend ce que le réseau a vu : { cdn (ce qui a été demandé
// au CDN), tiles (les adresses de tuiles), askedBy (quelles pages les ont demandées : celle de GFS, jamais le cadre isolé), referers (ce que le serveur de tuiles a reçu),
// frameImages (les images que le cadre isolé aurait chargées lui-même : aucune) }.
export async function serveCarte(page, repoDir) {
  // Sur la page et non sur le contexte : le laboratoire (`mirrorCdns`) route déjà toute adresse externe sur la page, et une route de la page passe avant celles du contexte.
  const net = { cdn: [], tiles: [], askedBy: new Set(), referers: new Set(), frameImages: [] };
  const vendored = { js: readFileSync(join(repoDir, 'prototype/vendor/leaflet/1.9.4/dist/leaflet.js')), css: readFileSync(join(repoDir, 'prototype/vendor/leaflet-css/1.9.4/dist/leaflet.css')) };
  const png = await tilePng(page);
  const headers = type => ({ 'content-type': type, 'access-control-allow-origin': '*', 'cache-control': 'no-store' });
  for (const kind of ['js', 'css']) {
    await page.route(CDN[kind], route => {
      net.cdn.push(kind);
      return route.fulfill({ status: 200, headers: headers(kind === 'js' ? 'text/javascript' : 'text/css'), body: vendored[kind] });
    });
  }
  await page.route(TILE_HOST, route => {
    const sent = route.request().headers();
    net.tiles.push(route.request().url());
    net.askedBy.add(route.request().frame().url().replace(/[?#].*$/, ''));
    net.referers.add(sent.referer || sent.Referer || '(aucun)');
    return route.fulfill({ status: 200, headers: headers('image/png'), body: png });
  });
  await page.route('https://www.openstreetmap.org/**', route => route.fulfill({ status: 200, contentType: 'text/html', body: '<title>OpenStreetMap</title>' }));
  page.on('request', request => { if (request.resourceType() === 'image' && CARTE_PAGE.test(request.frame().url())) net.frameImages.push(request.url()); });
  return net;
}
