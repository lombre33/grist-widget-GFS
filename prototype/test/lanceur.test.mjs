// Le lanceur du labo (labo/lanceur.mjs ; audit du 15/12, défaut n° 24) : ce qu'il lit de la sortie d'un essai et le verdict qu'il en tire. Il ne joue aucun essai ici :
// un lanceur qui compte mal ferait croire qu'un essai passe.
import test from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync, readdirSync } from 'node:fs';
import { crashOf, serverOf, settingOf, sinceOf, tally, verdictOf } from '../labo/lanceur.mjs';
import { WATCH_LINES, nearCeiling } from './hygiene-mesure.mjs';

const LAB = new URL('../labo/', import.meta.url);

test('le serveur qu\'un essai demande se lit dans ses imports', () => {
  assert.equal(serverOf("import { openConnectIn, requireServer } from './lab-serveur.mjs';"), 'reel');
  assert.equal(serverOf("import { login } from './lab-multi.mjs';"), 'reel', 'une session par personne : le vrai serveur, lancé avec GRIST_MULTI=1');
  assert.equal(serverOf("import { startLab } from './lab-setup.mjs';"), 'static');
  assert.equal(serverOf("import { createServer } from 'node:http';"), 'autre');
  assert.equal(serverOf("import { startLab } from './lab-setup.mjs'; import { requireServer } from './lab-serveur.mjs';"), 'reel');
});

test('le réglage du serveur qu\'un essai demande se lit dans son en-tête (webhooks, multi), rien sinon', () => {
  assert.equal(settingOf('// (`GRIST_DOCKER_ARGS="-e ALLOWED_WEBHOOK_DOMAINS=*" bash vrai-serveur.sh`) : deux documents'), 'webhooks');
  assert.equal(settingOf('//   GRIST_MULTI=1 bash vrai-serveur.sh && node run-annuaire-verrou.mjs'), 'multi');
  assert.equal(settingOf('// GRIST_MULTI=1 bash vrai-serveur.sh puis ALLOWED_WEBHOOK_DOMAINS=*'), 'multi+webhooks');
  assert.equal(settingOf('// GRIST_EMAIL=editor@example.com bash vrai-serveur.sh'), '', 'une autre personne d\'essai n\'est pas un réglage du relevé');
  assert.equal(settingOf("import { requireServer } from './lab-serveur.mjs';"), '');
});

test('la sortie d\'un essai : les lignes OK, ÉCHEC et CONSTAT se comptent, la première panne se garde', () => {
  const output = ['avertissements GFS : []', 'OK     un', 'ÉCHEC  deux {"x":1}', 'OK     trois', 'CONSTAT  quatre', 'ÉCHEC  cinq'].join('\n');
  assert.deepEqual(tally(output), { ok: 2, failed: 2, constats: 1, first: 'deux {"x":1}', noServer: false });
  assert.deepEqual(tally(''), { ok: 0, failed: 0, constats: 0, first: '', noServer: false });
  assert.equal(tally('TypeError: fetch failed\n  [cause]: Error: connect ECONNREFUSED 127.0.0.1:8484').noServer, true, 'le vrai serveur absent se reconnaît à sa connexion refusée');
});

test('le verdict : un échec n\'est jamais pris pour un passage', () => {
  const passed = { ok: 3, failed: 0, constats: 0, first: '', noServer: false };
  const failed = { ok: 3, failed: 1, constats: 0, first: 'x', noServer: false };
  const none = { ok: 0, failed: 0, constats: 0, first: '', noServer: false };
  assert.equal(verdictOf({ code: 0, timedOut: false, tallied: passed, skipped: false }), 'passe');
  assert.equal(verdictOf({ code: 1, timedOut: false, tallied: failed, skipped: false }), 'échoue');
  assert.equal(verdictOf({ code: 0, timedOut: false, tallied: failed, skipped: false }), 'échoue', 'une ligne ÉCHEC suffit, même avec un code 0');
  assert.equal(verdictOf({ code: 1, timedOut: false, tallied: none, skipped: false }), 'plante');
  assert.equal(verdictOf({ code: 0, timedOut: false, tallied: none, skipped: false }), 'muet');
  assert.equal(verdictOf({ code: null, timedOut: true, tallied: passed, skipped: false }), 'délai');
  assert.equal(verdictOf({ code: 2, timedOut: false, tallied: none, skipped: false }), 'saute');
  assert.equal(verdictOf({ code: 2, timedOut: false, tallied: none, skipped: true }), 'saute');
  assert.equal(verdictOf({ code: 1, timedOut: false, tallied: { ...none, noServer: true }, skipped: false }), 'saute', 'une connexion refusée au vrai serveur : sauté, non planté');
});

test('chaque essai du labo se range : un serveur, grist-static ou le vrai, est lu dans son code', () => {
  const files = readdirSync(LAB).filter(name => /^run-.*\.mjs$/.test(name));
  assert.ok(files.length > 200, `le labo compte ${files.length} essais`);
  const counts = { reel: 0, static: 0, autre: 0 };
  for (const file of files) counts[serverOf(readFileSync(new URL(file, LAB), 'utf8'))] += 1;
  assert.ok(counts.reel > 0 && counts.static > 0, JSON.stringify(counts));
});

test('l\'alerte de taille : les fichiers à 90 % du plafond ou plus, les plus gros d\'abord, sans jamais échouer', () => {
  assert.equal(WATCH_LINES, 540);
  assert.deepEqual(nearCeiling({ 'a.js': 540, 'b.js': 539, 'c.js': 600, 'd.js': 12 }), [{ name: 'c.js', lines: 600 }, { name: 'a.js', lines: 540 }]);
  assert.deepEqual(nearCeiling(new Map([['x.js', 541], ['y.js', 541]])).map(entry => entry.name), ['x.js', 'y.js'], 'à égalité, par nom');
  assert.deepEqual(nearCeiling({}), []);
});

test('« rouge depuis » : un essai rouge qui l\'était déjà sur l\'ancien arbre, ou qui y passait, ou qu\'on n\'y a pas joué', () => {
  const before = { commit: 'ec338c1', essais: new Map([['a', { essai: 'a', verdict: 'échoue' }], ['b', { essai: 'b', verdict: 'passe' }], ['c', { essai: 'c', verdict: 'saute' }]]) };
  assert.equal(sinceOf({ essai: 'a', verdict: 'échoue' }, before), 'déjà sur ec338c1');
  assert.equal(sinceOf({ essai: 'b', verdict: 'plante' }, before), 'après ec338c1', 'il passait : il est rouge depuis les lots d\'après');
  assert.equal(sinceOf({ essai: 'c', verdict: 'échoue' }, before), '?', 'non joué là-bas : on ne dit rien de plus');
  assert.equal(sinceOf({ essai: 'z', verdict: 'délai' }, before), '?');
  assert.equal(sinceOf({ essai: 'b', verdict: 'passe' }, before), '', 'un essai vert n\'a rien à dire');
  assert.equal(sinceOf({ essai: 'a', verdict: 'échoue' }, null), '', 'sans ancien relevé, pas de colonne');
});

test('un essai qui plante : l\'erreur, ce que Playwright attendait et la ligne de l\'essai, pas la dernière ligne qui contient « Error »', () => {
  const output = ['file:///x/run-liens.mjs:41', '', "locator.click: Timeout 30000ms exceeded.", 'Call log:', "  - waiting for locator('#floater-lt')", '    at /x/labo/run-liens.mjs:41:34 {', "  name: 'TimeoutError'", '}'].join('\n');
  assert.equal(crashOf(output), "locator.click: Timeout 30000ms exceeded. · attend locator('#floater-lt') · run-liens.mjs:41");
  assert.equal(crashOf("le kit n'est pas là (/home/claude/grist-factory-kit) : KIT_DIR=<dossier>"), "le kit n'est pas là (/home/claude/grist-factory-kit) : KIT_DIR=<dossier>");
  assert.equal(crashOf(''), '');
});
