// « Importer » en coulisse (js/broker/quiet-import.js, contrats 5.4, point 1) : un fichier d'app déposé dans l'explorateur devient un modèle enregistré sans rien
// ouvrir. Des doublures du contrôleur et de la session (ce qu'une vraie app répond et écrit se mesure avec la vraie app, labo/run-depot-fichier.mjs) ; le
// `CreatedFiles` est le vrai : c'est lui qui voit l'app écrire et range le modèle neuf dans le dossier du dépôt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QuietImport } from '../js/broker/quiet-import.js';
import { CreatedFiles } from '../js/broker/created-files.js';
import { ERR } from '../js/broker/filter.js';
import { createI18n } from '../js/i18n/i18n.js';

const { t } = createI18n('fr');
const ENTRY = { app: 'publipostage', type: 'document', valeur: 'markdown', quiet: true, extensions: ['.md'] };
const FILE = { name: 'Notes.md' };
const TIMING = { poll: 1, start: 30, answer: 40 };

// `writes` : ce que l'app écrit pendant `ouvrir` (un ajout à sa table de fichiers rend le numéro 7) ; `answer` : sa réponse, ou une fonction (qui peut rejeter).
function setup({ open = true, served = true, answer = { ouvert: true }, writes = true, leave = async () => true, explorerOpen = true, activate = true, folder = 'Archives' } = {}) {
  const log = { placed: [], calls: [], opened: [], shown: 0, activated: [], left: [], serveAfter: null };
  const manifest = { fichiers: [{ table: 'Modeles' }] };
  const created = new CreatedFiles({ manifestOf: () => manifest, place: async entries => { log.placed.push(entries); }, done: () => {} });
  const state = { open, served, explorer: explorerOpen, session: open ? { id: 'publipostage' } : null };
  const session = { id: 'publipostage', openFile: async opening => {
    log.calls.push(opening);
    if (writes) created.written(session, [['AddRecord', 'Modeles', null, { Nom: 'Notes' }]], { retValues: [7] });
    return typeof answer === 'function' ? answer() : answer;
  } };
  if (open) state.session = session;
  const c = {
    t, appName: id => (id === 'publipostage' ? 'Publipostage+' : id), explorer: { get isOpen() { return state.explorer; } },
    isOpen: id => Boolean(state.session) && state.session.id === id, get contextServed() { return state.served; }, get session() { return state.session; },
    activateBehind: id => { log.activated.push(id); if (!activate) return false; state.session = session; state.open = true; setTimeout(() => { state.served = true; }, 5); return true; },
    showExplorer: () => { log.shown += 1; state.explorer = true; },
  };
  const quiet = new QuietImport({ c, created, timing: TIMING, leave: async (reason, target) => { log.left.push([reason, target]); const ok = await leave(); if (ok) state.explorer = false; return ok; } });
  if (!served) state.served = false;
  return { quiet, log, state, created, c };
}

test('l\'app est déjà ouverte : l\'appel `ouvrir` part tel que le contrat le dit, le modèle écrit est rangé dans le dossier du dépôt, la ligne dit « importé »', async () => {
  const { quiet, log } = setup();
  const done = await quiet.run(ENTRY, FILE, 'Archives/2025');
  assert.deepEqual(done, { state: 'done', how: 'added' });
  assert.equal(log.calls.length, 1);
  assert.deepEqual([log.calls[0].raison, log.calls[0].fichier, log.calls[0].type, log.calls[0].dossier, log.calls[0].importation.valeur, log.calls[0].importation.fichier],
    ['importer-en-coulisse', null, 'document', 'Archives/2025', 'markdown', FILE]);
  assert.deepEqual(log.placed, [[{ app: 'publipostage', file: '7', pinned: false, folder: 'Archives/2025' }]], 'rangé dans le dossier du dépôt, avant que la ligne passe à « Importé »');
  assert.deepEqual([log.activated, log.left, log.shown], [[], [], 0], 'rien à démarrer, personne à quitter, l\'explorateur n\'a pas bougé');
});

test('déposé à la racine : le modèle est écrit, rien à ranger', async () => {
  const { quiet, log } = setup();
  assert.equal((await quiet.run(ENTRY, FILE, '')).state, 'done');
  assert.deepEqual(log.placed, []);
});

test('l\'app n\'est pas ouverte : GFS quitte l\'app active, la démarre derrière l\'explorateur, attend qu\'elle ait son contexte, puis lui envoie le fichier', async () => {
  const { quiet, log, state } = setup({ open: false, served: false });
  const done = await quiet.run(ENTRY, FILE, 'Archives');
  assert.deepEqual([done.state, log.left, log.activated, log.calls.length], ['done', [['importer-en-coulisse', 'publipostage']], ['publipostage'], 1]);
  assert.equal(state.served, true, 'le fichier n\'est parti qu\'une fois le contexte servi');
  assert.equal(log.shown, 1, 'si quitter l\'app active a fermé l\'explorateur (sa question d\'enregistrement), il revient');
});

test('l\'app active refuse de se fermer : la personne le lit, rien n\'est démarré ni envoyé', async () => {
  const { quiet, log } = setup({ open: false, served: false, leave: async () => false });
  const done = await quiet.run(ENTRY, FILE, '');
  assert.deepEqual([done.state, done.text, log.activated, log.calls.length], ['failed', t('ex.imp.stay', { name: 'Notes.md' }), [], 0]);
});

test('l\'app ne démarre pas, ou n\'a pas son contexte à temps, ou la personne en a ouvert une autre entre-temps : « ne s\'est pas ouverte »', async () => {
  const noActivate = setup({ open: false, served: false, activate: false });
  assert.equal((await noActivate.quiet.run(ENTRY, FILE, '')).text, t('ex.imp.noStart', { name: 'Notes.md', app: 'Publipostage+' }));
  const slow = setup({ open: true, served: false });
  assert.equal((await slow.quiet.run(ENTRY, FILE, '')).text, t('ex.imp.noStart', { name: 'Notes.md', app: 'Publipostage+' }));
  assert.equal(slow.log.calls.length, 0, 'sans contexte, rien n\'est envoyé');
  const replaced = setup({ open: false, served: false });
  replaced.c.activateBehind = () => { replaced.state.session = { id: 'autre' }; return true; };
  assert.equal((await replaced.quiet.run(ENTRY, FILE, '')).state, 'failed');
});

test('l\'app dit « ouvert: false » : le fichier est refusé, rien n\'est rangé, la phrase le dit', async () => {
  const { quiet, log, created } = setup({ answer: { ouvert: false }, writes: false });
  const done = await quiet.run(ENTRY, FILE, 'Archives');
  assert.deepEqual([done.state, done.text, log.placed], ['failed', t('ex.imp.refused', { name: 'Notes.md', app: 'Publipostage+' }), []]);
  assert.equal(created.waiting, false, 'l\'attente est oubliée : ce que l\'app écrirait ensuite n\'est pas ce fichier');
});

test('l\'app dit « ouvert: true » sans rien écrire : elle n\'a pas fait ce qu\'elle déclare, la ligne est en échec et rien n\'est rangé', async () => {
  const { quiet, log, created } = setup({ writes: false });
  const done = await quiet.run(ENTRY, FILE, 'Archives');
  assert.deepEqual([done.state, done.text, log.placed], ['failed', t('ex.imp.noWrite', { name: 'Notes.md', app: 'Publipostage+' }), []]);
  assert.equal(created.waiting, false);
});

test('une app qui ne connaît pas l\'appel, qui plante ou qui ne répond pas : trois phrases, la liste continue', async () => {
  const unknown = setup({ writes: false, answer: async () => { throw Object.assign(new Error('x'), { code: ERR.INCONNU }); } });
  assert.equal((await unknown.quiet.run(ENTRY, FILE, '')).text, t('ex.imp.unknown', { name: 'Notes.md', app: 'Publipostage+' }));
  const broken = setup({ writes: false, answer: async () => { throw new Error('classeur illisible'); } });
  assert.equal((await broken.quiet.run(ENTRY, FILE, '')).text, t('ex.imp.error', { name: 'Notes.md', app: 'Publipostage+', reason: 'classeur illisible' }));
  const mute = setup({ writes: false, answer: () => new Promise(() => {}) });
  assert.equal((await mute.quiet.run(ENTRY, FILE, '')).text, t('ex.imp.silent', { name: 'Notes.md', app: 'Publipostage+' }));
  assert.equal(mute.created.waiting, false, 'même sans réponse, l\'attente est oubliée');
});

test('deux fichiers à la suite : chacun son appel, chacun son rangement, dans l\'ordre', async () => {
  const { quiet, log } = setup();
  await quiet.run(ENTRY, { name: 'a.md' }, 'Un');
  await quiet.run(ENTRY, { name: 'b.md' }, 'Deux');
  assert.deepEqual(log.calls.map(call => call.importation.fichier.name), ['a.md', 'b.md']);
  assert.deepEqual(log.placed.map(([place]) => place.folder), ['Un', 'Deux']);
});
