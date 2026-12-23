// La proposition de l'index des noms (js/explorer/index-offer.js, 23/12, lot B de l'étude « Première ouverture de GFS ») : quand le serveur refuse la lecture légère et que
// la liste lit tout en entier sur un document lourd, un bandeau propose « Créer l'index des noms… » ; jamais sans que le geste soit possible, jamais pour un document léger,
// jamais quand la liste vient déjà de l'index, « Plus tard » le met de côté pour l'onglet. Ce que Grist fait de la demande (la fenêtre d'accord, les tables-résumés) se
// mesure dans le labo, sur un vrai Grist (labo/run-index-offre.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDocument } from './fake-dom.mjs';

installFakeDocument();
const { createIndexOffer, OFFER_BYTES, OFFER_PREFIX } = await import('../js/explorer/index-offer.js');
const { createI18n } = await import('../js/i18n/i18n.js');
const { loadFiles } = await import('../js/explorer/explorer-data.js');
const { createLightReader } = await import('../js/explorer/explorer-sql.js');
const { createSqlGate } = await import('../js/broker/sql-gate.js');
const { TransferError } = await import('../js/broker/transfer.js');
const { filesEntry } = await import('../js/files/gfs-files.js');

const MIB = 1024 * 1024;
const refusedHeavy = { refused: true, indexed: false, bytes: 42 * MIB, ms: 8600 };
const tick = () => new Promise(resolve => setTimeout(resolve, 0));

// Une doublure : `possible` rend ce qu'on veut, `opened` compte les clics sur « Créer », `repaints` les redessins ; un onglet qui garde (ou refuse) ses clés.
function setup({ possible = async () => true, id = 'AbC123xyz', store = true, lang = 'fr' } = {}) {
  const run = { opened: 0, repaints: 0, kept: {}, asked: 0 };
  const i18n = createI18n(lang);
  const area = key => ({ read: () => (key in run.kept ? run.kept[key] : null), write: value => { run.kept[key] = value; return true; } });
  run.offer = createIndexOffer({ t: i18n.t, possible: async () => { run.asked += 1; return possible(); }, open: async () => { run.opened += 1; }, repaint: () => { run.repaints += 1; },
    docId: async () => id, store: store ? area : null });
  return run;
}
const bar = run => run.offer.alerts()[0];
const button = (node, name) => node.elements.find(each => each.tag === 'button' && name in each.dataset);

test('lecture légère refusée sur un document lourd, geste possible : le bandeau paraît, avec sa phrase en secondes et ses deux boutons', async () => {
  const run = setup();
  assert.deepEqual(run.offer.alerts(), [], 'rien tant qu\'aucune lecture n\'a coûté');
  run.offer.note(refusedHeavy);
  await tick();
  assert.equal(run.repaints, 1, 'la liste se redessine pour le montrer');
  const node = bar(run);
  assert.equal(node.attrs.role, 'status');
  assert.match(node.className, /banner--offer/);
  assert.match(node.textContent, /refusée/);
  assert.match(node.textContent, /environ 9 s/, 'les secondes que la lecture a mises (8,6 s)');
  assert.equal(button(node, 'indexOfferYes').textContent, 'Créer l’index des noms…');
  assert.equal(button(node, 'indexOfferLater').textContent, 'Plus tard');
});

test('en anglais aussi, avec les mêmes boutons', async () => {
  const run = setup({ lang: 'en' });
  run.offer.note(refusedHeavy);
  await tick();
  assert.match(bar(run).textContent, /refused/);
  assert.equal(button(bar(run), 'indexOfferYes').textContent, 'Create the name index…');
  assert.equal(button(bar(run), 'indexOfferLater').textContent, 'Later');
});

test('« Créer l\'index des noms… » lance le geste qui existe (sa fenêtre d\'accord dit ce que Grist ajoute) ; le bandeau reste jusqu\'à ce que la liste vienne de l\'index', async () => {
  const run = setup();
  run.offer.note(refusedHeavy);
  await tick();
  button(bar(run), 'indexOfferYes').listeners.click.forEach(fn => fn({}));
  assert.equal(run.opened, 1);
  assert.equal(run.offer.alerts().length, 1, 'refusé dans la fenêtre d\'accord, il reste');
  run.offer.note({ ...refusedHeavy, indexed: true, bytes: 0, ms: 300 });
  assert.deepEqual(run.offer.alerts(), [], 'la liste vient de l\'index : plus rien à proposer');
  assert.equal(run.repaints, 2);
});

test('jamais pour un document léger, ni quand la lecture légère passe, ni quand la liste vient déjà de l\'index', async () => {
  const run = setup();
  for (const stats of [{ ...refusedHeavy, bytes: OFFER_BYTES - 1 }, { ...refusedHeavy, refused: false }, { ...refusedHeavy, indexed: true }, null, {}]) run.offer.note(stats);
  await tick();
  assert.equal(run.asked, 0, 'le geste n\'est même pas interrogé');
  assert.deepEqual(run.offer.alerts(), []);
  assert.equal(run.repaints, 0);
});

test('pas de bandeau quand le geste n\'est pas possible ici (pas propriétaire, règles d\'accès d\'autrui, rien à indexer, une erreur) : une seule vérification par page', async () => {
  for (const possible of [async () => false, async () => { throw new Error('illisible'); }]) {
    const run = setup({ possible });
    run.offer.note(refusedHeavy);
    run.offer.note(refusedHeavy);
    run.offer.note(refusedHeavy);
    await tick();
    assert.deepEqual(run.offer.alerts(), []);
    assert.equal(run.asked, 1);
    assert.equal(run.repaints, 0);
  }
});

test('« Plus tard » met le bandeau de côté pour l\'onglet : il ne revient ni aux lectures suivantes ni à la page rechargée (sessionStorage), sans contenu ni nom', async () => {
  const run = setup();
  run.offer.note(refusedHeavy);
  await tick();
  button(bar(run), 'indexOfferLater').listeners.click.forEach(fn => fn({}));
  assert.deepEqual(run.offer.alerts(), []);
  assert.deepEqual(run.kept, { [`${OFFER_PREFIX}AbC123xyz`]: 'later' });
  run.offer.note(refusedHeavy);
  assert.deepEqual(run.offer.alerts(), []);
  const again = setup();
  again.kept[`${OFFER_PREFIX}AbC123xyz`] = 'later';
  again.offer.note(refusedHeavy);
  await tick();
  assert.deepEqual(again.offer.alerts(), [], 'la page rechargée de l\'onglet s\'en souvient');
  assert.equal(again.asked, 0);
});

test('sans stockage (ou sans identifiant de document), « Plus tard » ne vaut que pour la page ; rien ne casse', async () => {
  for (const options of [{ store: false }, { id: null }]) {
    const run = setup(options);
    run.offer.note(refusedHeavy);
    await tick();
    button(bar(run), 'indexOfferLater').listeners.click.forEach(fn => fn({}));
    assert.deepEqual(run.offer.alerts(), []);
    assert.deepEqual(run.kept, {});
  }
});

test('loadFiles dit `stats.refused` : vrai seulement quand le serveur a refusé la lecture légère (Grist : denied, pare-feu : network), un essai par raison', async () => {
  const doc = { listTables: async () => ['GFS_Files'], fetchTable: async name => (name === 'GFS_Files' ? { id: [], FileId: [] } : {}) };
  const port = { doc };
  const reasons = [
    { name: 'Grist refuse (403)', error: new TransferError('http', 'refusé', 403), refused: true },
    { name: 'pare-feu sans en-tête CORS (erreur de réseau)', error: new TransferError('network', 'NetworkError'), refused: true },
    { name: 'délai dépassé', error: new TransferError('timeout', 'trop long'), refused: false },
    { name: 'jeton absent', error: new TransferError('token', 'pas de jeton'), refused: false },
    { name: 'cadre d\'envoi non chargé', error: new TransferError('frame', 'le cadre ne répond pas'), refused: false },
    { name: 'réponse sans lignes', error: new TransferError('answer', 'pas de lignes'), refused: false },
    { name: 'lecture coupée par Grist (400)', error: new TransferError('http', 'trop longue', 400), refused: false },
  ];
  for (const { name, error, refused } of reasons) {
    // le refus du jeton prudent (403) fait repartir la lecture avec celui qui peut écrire : le serveur qui refuse les deux ferme la lecture
    const gate = createSqlGate({ sql: async () => { throw error; }, docId: async () => 'doc1' });
    const reader = createLightReader({ sql: statement => gate.read(statement), refusal: () => gate.refused(), threshold: 0, warn: () => {} });
    assert.equal((await loadFiles(port, [filesEntry()], '', reader)).stats.refused, refused, name);
  }
  const open = createLightReader({ sql: async () => [], threshold: 0 });
  assert.equal((await loadFiles(port, [filesEntry()], '', open)).stats.refused, false);
  assert.equal((await loadFiles(port, [filesEntry()], '')).stats.refused, false, 'sans lecture légère : rien n\'a été refusé');
});
