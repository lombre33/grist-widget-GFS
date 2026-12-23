// La dérive : une page de GFS ou une app ne peut pas nommer un hôte que la liste du kit (kit/js/adresses.js) ne connaît pas, et la liste n'a pas de ligne que plus rien ne nomme
// (choix du porteur du 23/12, « liste + fenêtre » : la fenêtre « Adresses à autoriser » dit ce que le service informatique d'un client doit laisser passer, elle ne doit jamais mentir).
// Sources lues : la politique de sécurité de chaque page de GFS qui en a une, et `permis.adresses` de chaque app dans bibliotheques/securite.json (le relevé de la lecture des apps).
// Ce que la liste ne peut pas nommer à l'avance se lit à l'exécution (js/apps/addresses-model.js) : le site de GFS, le serveur Grist du document (`connect-src https:` de transfer/).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { join } from 'node:path';
import { Adresses } from '../kit/js/adresses.js';
import { ROOT, readJson } from './helpers.mjs';

// Les pages de GFS qui portent une politique de sécurité (les sous-cadres inclus) ; le 3e champ dit ce qui n'est pas une adresse de la liste.
const PAGES = ['index.html', 'atelier/index.html', 'carte/index.html', 'python/index.html', 'transfer/index.html'];
const DYNAMIC = Object.freeze({ 'transfer/index.html': ['connect-src https:'] });

const cspOf = file => {
  const html = readFileSync(join(ROOT, file), 'utf8');
  const content = /<meta http-equiv="Content-Security-Policy" content="([^"]*)"/.exec(html)?.[1] ?? '';
  return content.split(';').map(part => part.trim().split(/\s+/)).filter(([name]) => name);
};

// Les hôtes que la politique d'une page nomme, avec leur directive : `https://hote/chemin` -> `hote`.
function namedHosts(file) {
  const out = [];
  for (const [name, ...sources] of cspOf(file)) {
    for (const source of sources) {
      const host = /^https:\/\/([^/:*]+)/.exec(source)?.[1];
      if (host) out.push({ host: host.toLowerCase(), directive: name });
    }
  }
  return out;
}

// Les lignes de la liste qui nomment `host` : exactement, ou par un joker `*.exemple.fr`.
const linesFor = host => Adresses.liste.filter(line => line.hotes.some(known => (known.startsWith('*.') ? host.endsWith(known.slice(1)) && host.length > known.length - 1 : host === known)));

test('la liste a une forme valide et couvre ce qu\'elle dit couvrir', () => {
  assert.ok(Adresses.liste.length >= 6);
  for (const line of Adresses.liste) for (const host of line.hotes) assert.ok(Adresses.couvre(host.startsWith('*.') ? `x${host.slice(1)}` : host), host);
});

test('toute adresse nommée par la politique d\'une page de GFS est dans la liste, et la ligne dit `gfs`', () => {
  for (const file of PAGES) {
    for (const { host, directive } of namedHosts(file)) {
      const lines = linesFor(host);
      assert.ok(lines.length, `${file} : ${directive} nomme ${host}, que la liste du kit (kit/js/adresses.js) ne connaît pas`);
      assert.ok(lines.some(line => line.pour.includes('gfs')), `${file} : ${host} est dans la liste mais pas pour « gfs »`);
    }
  }
});

test('les seules ouvertures de GFS qui ne sont pas des hôtes nommés sont connues et lues à l\'exécution', () => {
  for (const file of PAGES) {
    const open = [];
    for (const [name, ...sources] of cspOf(file)) for (const source of sources) if (source === 'https:' || source === 'http:' || source === '*') open.push(`${name} ${source}`);
    assert.deepEqual(open, DYNAMIC[file] ?? [], `${file} : une ouverture large de plus`);
  }
});

test('aucune page de GFS qui a une politique n\'échappe à la liste des pages lues', () => {
  const found = [];
  const walk = (dir, depth) => {
    for (const entry of readdirSync(join(ROOT, dir), { withFileTypes: true })) {
      if (entry.isDirectory()) {
        if (depth < 2 && !['kit', 'apps', 'labo', 'outils', 'node_modules', 'test', 'maquettes', 'bibliotheques', 'js', 'css'].includes(entry.name) && !entry.name.startsWith('.')) walk(join(dir, entry.name), depth + 1);
      } else if (entry.name.endsWith('.html') && /Content-Security-Policy/.test(readFileSync(join(ROOT, dir, entry.name), 'utf8'))) found.push(join(dir, entry.name).replace(/^\.\//, ''));
    }
  };
  walk('.', 0);
  assert.deepEqual(found.sort(), [...PAGES].sort(), 'une page de GFS a une politique de sécurité que cet essai ne lit pas');
});

test('toute adresse qu\'une app peut joindre (relevé de sa lecture) est dans la liste, et la ligne nomme cette app', () => {
  const { apps } = readJson('bibliotheques/securite.json');
  for (const [id, app] of Object.entries(apps)) {
    for (const { hote } of app.permis?.adresses ?? []) {
      const lines = linesFor(hote.toLowerCase());
      assert.ok(lines.length, `${id} nomme ${hote}, que la liste du kit ne connaît pas`);
      assert.ok(lines.some(line => line.pour.includes(id)), `${id} : ${hote} est dans la liste, sur une ligne qui ne nomme pas « ${id} »`);
    }
  }
});

test('aucun hôte de la liste n\'est orphelin : une page de GFS ou une app le nomme, sauf les jokers (lus d\'un service d\'agenda, jamais d\'une politique)', () => {
  const named = new Set(PAGES.flatMap(file => namedHosts(file).map(entry => entry.host)));
  for (const app of Object.values(readJson('bibliotheques/securite.json').apps)) for (const { hote } of app.permis?.adresses ?? []) named.add(hote.toLowerCase());
  for (const line of Adresses.liste) {
    for (const host of line.hotes) {
      if (host.startsWith('*.')) continue;
      assert.ok(named.has(host), `${line.id} : ${host} n'est nommé par aucune page de GFS ni aucune app : une ligne en trop dans kit/js/adresses.js`);
    }
  }
});
