// « Importer » en coulisse (js/broker/quiet-import.js, contrats 5.4, point 1) : un fichier d'app déposé dans l'explorateur devient un modèle enregistré sans rien
// ouvrir. Des doublures du contrôleur et de la session (ce qu'une vraie app répond et écrit se mesure avec la vraie app, labo/run-depot-fichier.mjs) ; le
// `CreatedFiles` est le vrai : c'est lui qui voit l'app écrire et range le modèle neuf dans le dossier du dépôt.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { QuietImport } from '../js/broker/quiet-import.js';
import { tablesQuestion } from '../js/broker/quiet-tables-window.js';
import { CreatedFiles } from '../js/broker/created-files.js';
import { ERR } from '../js/broker/filter.js';
import { createI18n } from '../js/i18n/i18n.js';

const { t } = createI18n('fr');
const ENTRY = { app: 'publipostage', type: 'document', valeur: 'markdown', quiet: true, extensions: ['.md'] };
const FILE = { name: 'Notes.md' };
const TIMING = { poll: 1, start: 30, answer: 40 };

// `writes` : ce que l'app écrit pendant `ouvrir` (un ajout à sa table de fichiers rend le numéro 7) ; `answer` : sa réponse, ou une fonction (qui peut rejeter).
function setup({ open = true, served = true, answer = { ouvert: true }, writes = true, leave = async () => true, explorerOpen = true, activate = true, ask = async () => true, creates = null } = {}) {
  const log = { placed: [], calls: [], opened: [], shown: 0, activated: [], left: [], asked: [], creating: [] };
  const manifest = { fichiers: [{ table: 'Modeles' }] };
  const created = new CreatedFiles({ manifestOf: () => manifest, place: async entries => { log.placed.push(entries); }, done: () => {} });
  const state = { open, served, explorer: explorerOpen, session: open ? { id: 'publipostage' } : null };
  const session = { id: 'publipostage', openFile: async opening => {
    log.calls.push(opening);
    if (creates) log.creating.push(await creates(quiet, session));
    if (writes) created.written(session, [['AddRecord', 'Modeles', null, { Nom: 'Notes' }]], { retValues: [7] });
    return typeof answer === 'function' ? answer() : answer;
  } };
  if (open) state.session = session;
  const c = {
    t, ask: opts => { log.asked.push(opts); return ask(opts); }, appName: id => (id === 'publipostage' ? 'Publipostage+' : id),
    appTableRole: table => (table === 'Publipostage_Liens' ? 'les liens de vos modèles' : ''), explorer: { get isOpen() { return state.explorer; } },
    isOpen: id => Boolean(state.session) && state.session.id === id, get contextServed() { return state.served; }, get session() { return state.session; },
    activateBehind: id => { log.activated.push(id); if (!activate) return false; state.session = session; session.behind = true; state.open = true; setTimeout(() => { state.served = true; }, 5); return true; },
    showExplorer: () => { log.shown += 1; state.explorer = true; },
  };
  const quiet = new QuietImport({ c, created, timing: TIMING, leave: async (reason, target) => { log.left.push([reason, target]); const ok = await leave(); if (ok) state.explorer = false; return ok; } });
  if (!served) state.served = false;
  return { quiet, log, state, created, c, session };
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

test('l\'app refuse en disant pourquoi (`raison`) : la ligne reprend sa phrase, sur une ligne, coupée à 240 signes ; sans phrase utilisable, la phrase générale reste', async () => {
  const sheet = 'Cette feuille est trop grande pour une grille : 171 lignes et 40 colonnes (au plus 1000 lignes, 100 colonnes et 5000 cases).';
  const vars = { name: 'Notes.md', app: 'Publipostage+' };
  const why = setup({ answer: { ouvert: false, raison: sheet }, writes: false });
  const done = await why.quiet.run(ENTRY, FILE, 'Archives');
  assert.deepEqual([done.state, done.text, why.log.placed], ['failed', t('ex.imp.refusedWhy', { ...vars, reason: sheet }), []]);
  assert.ok(done.text.includes(sheet) && done.text.includes('n’a pas pu lire ce fichier'), 'la phrase générale, puis celle de l\'app');
  assert.deepEqual(done.help, { label: 'ex.imp.viaMenu', entry: ENTRY }, 'le bouton reste : « jamais d\'impasse »');
  const messy = setup({ answer: { ouvert: false, raison: '  Trop\n  grande\t\u0007 :  171 lignes  ' }, writes: false });
  assert.equal((await messy.quiet.run(ENTRY, FILE, '')).text, t('ex.imp.refusedWhy', { ...vars, reason: 'Trop grande : 171 lignes' }), 'sauts de ligne et signes de contrôle ramenés à une espace');
  const long = setup({ answer: { ouvert: false, raison: 'x'.repeat(500) }, writes: false });
  assert.equal((await long.quiet.run(ENTRY, FILE, '')).text, t('ex.imp.refusedWhy', { ...vars, reason: `${'x'.repeat(239)}…` }));
  const html = setup({ answer: { ouvert: false, raison: '<b>gras</b>' }, writes: false });
  assert.ok((await html.quiet.run(ENTRY, FILE, '')).text.includes('<b>gras</b>'), 'le texte est gardé tel quel : la liste l\'écrit en texte, jamais en HTML');
  for (const raison of ['', '   ', 42, null, { a: 1 }]) {
    const none = setup({ answer: { ouvert: false, raison }, writes: false });
    assert.equal((await none.quiet.run(ENTRY, FILE, '')).text, t('ex.imp.refused', vars), `raison ${JSON.stringify(raison)} : la phrase générale`);
  }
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

test('chaque échec porte son bouton « Importer par le menu… » (l\'app dit alors à l\'écran ce qu\'elle taisait) ; refuser les tables est un choix de la personne : pas de bouton', async () => {
  const MENU = { label: 'ex.imp.viaMenu', entry: ENTRY };
  const refused = setup({ answer: { ouvert: false }, writes: false });
  assert.deepEqual((await refused.quiet.run(ENTRY, FILE, '')).help, MENU);
  const broken = setup({ writes: false, answer: async () => { throw new Error('classeur illisible'); } });
  assert.deepEqual((await broken.quiet.run(ENTRY, FILE, '')).help, MENU);
  const stay = setup({ open: false, served: false, leave: async () => false });
  assert.deepEqual((await stay.quiet.run(ENTRY, FILE, '')).help, MENU);
  const noAnswer = setup({ writes: false, answer: () => new Promise(() => {}) });
  assert.deepEqual((await noAnswer.quiet.run(ENTRY, FILE, '')).help, MENU);
  const done = await setup().quiet.run(ENTRY, FILE, '');
  assert.equal(done.help, undefined, 'un import réussi n\'a pas de bouton');
});

test('deux fichiers à la suite : chacun son appel, chacun son rangement, dans l\'ordre', async () => {
  const { quiet, log } = setup();
  await quiet.run(ENTRY, { name: 'a.md' }, 'Un');
  await quiet.run(ENTRY, { name: 'b.md' }, 'Deux');
  assert.deepEqual(log.calls.map(call => call.importation.fichier.name), ['a.md', 'b.md']);
  assert.deepEqual(log.placed.map(([place]) => place.folder), ['Un', 'Deux']);
});

test('l\'app que la personne ne voit pas veut créer une table : une fenêtre le demande, une seule fois par fichier, et ce qu\'elle crée ensuite passe sans question', async () => {
  const { quiet, log } = setup({ creates: async (q, session) => [await q.agreeTables(session, ['Publipostage_Liens']), await q.agreeTables(session, ['Publipostage_Autre'])] });
  const done = await quiet.run(ENTRY, FILE, 'Archives');
  assert.equal(done.state, 'done');
  assert.deepEqual(log.creating, [[true, true]]);
  assert.equal(log.asked.length, 1, 'une seule fenêtre pour ce fichier');
  assert.deepEqual([log.asked[0].title, log.asked[0].tables, log.asked[0].safeFirst],
    [t('ex.imp.tables.title'), [{ name: 'Publipostage_Liens', role: 'les liens de vos modèles' }], true]);
  assert.match(log.asked[0].message, /Publipostage\+/);
  assert.match(log.asked[0].message, /Notes\.md/);
});

test('la personne refuse la création : la table n\'est pas créée, la ligne dit pourquoi (même si l\'app dit autre chose), et la question n\'est pas reposée', async () => {
  const { quiet, log } = setup({ ask: async () => false, writes: false, answer: { ouvert: false },
    creates: async (q, session) => [await q.agreeTables(session, ['Publipostage_Liens']), await q.agreeTables(session, ['Publipostage_Autre'])] });
  const done = await quiet.run(ENTRY, FILE, '');
  assert.deepEqual([done.state, done.text], ['failed', t('ex.imp.noTables', { name: 'Notes.md', app: 'Publipostage+' })]);
  assert.equal(done.help, undefined, 'la personne a refusé les tables : pas de bouton qui les lui redemande');
  assert.deepEqual(log.creating, [[false, false]]);
  assert.equal(log.asked.length, 1, 'refusé une fois, refusé pour tout l\'import');
});

test('une fenêtre qui plante vaut un refus ; le gabarit de la question est celui d\'une table ou de plusieurs, les noms au-delà de douze sont comptés', async () => {
  const broken = setup({ ask: async () => { throw new Error('fenêtre'); }, writes: false, creates: async (q, session) => q.agreeTables(session, ['A']) });
  assert.equal((await broken.quiet.run(ENTRY, FILE, '')).text, t('ex.imp.noTables', { name: 'Notes.md', app: 'Publipostage+' }));
  const many = tablesQuestion({ t, app: 'Publipostage+', name: 'Notes.md', tables: [...'ABCDEFGHIJKLMN'], role: table => (table === 'A' ? 'un rôle' : '') });
  assert.equal(many.tables.length, 13);
  assert.deepEqual([many.tables[0], many.tables[1], many.tables[12]],
    [{ name: 'A', role: 'un rôle' }, { name: 'B', role: '' }, { name: t('ex.imp.tables.more', { n: 2 }), role: '' }]);
  assert.match(tablesQuestion({ t, app: 'Publipostage+', name: 'Notes.md', tables: ['A'] }).message, /une table/);
  assert.match(many.message, /des tables/);
});

test('ce qui n\'est pas cet import n\'est pas gardé : aucun import en cours, ou une autre app, créent leurs tables sans fenêtre', async () => {
  const { quiet, log, session } = setup();
  assert.equal(await quiet.agreeTables(session, ['Publipostage_Liens']), true, 'aucun import en cours');
  const other = setup({ creates: async q => q.agreeTables({ id: 'automation' }, ['Automation_Regles']) });
  await other.quiet.run(ENTRY, FILE, '');
  assert.deepEqual(other.log.creating, [true], 'une autre app que celle de l\'import');
  assert.deepEqual([log.asked.length, other.log.asked.length], [0, 0]);
});

test('le délai de l\'app ne court pas pendant que la personne lit la fenêtre : une réponse lente à cause de la question n\'est pas « sans réponse »', async () => {
  let release;
  const slow = new Promise(resolve => { release = resolve; });
  const { quiet, log } = setup({ ask: () => slow, creates: async (q, session) => q.agreeTables(session, ['Publipostage_Liens']) });
  const running = quiet.run(ENTRY, FILE, '');
  await new Promise(resolve => setTimeout(resolve, 150)); // bien plus que le délai de l'essai (40 ms) : la fenêtre est ouverte, l'horloge est arrêtée
  assert.equal(log.asked.length, 1);
  release(true);
  assert.equal((await running).state, 'done');
});

test('l\'app que l\'import a démarrée en coulisse finit son démarrage après sa réponse : tant que la personne ne l\'a pas montrée, elle ne crée pas de table sans la fenêtre, et le refus tient', async () => {
  const { quiet, log, session } = setup({ open: false, served: false, ask: async () => false, writes: false, answer: { ouvert: false },
    creates: async (q, one) => q.agreeTables(one, ['Publipostage_Liens']) });
  assert.equal((await quiet.run(ENTRY, FILE, '')).text, t('ex.imp.noTables', { name: 'Notes.md', app: 'Publipostage+' }));
  assert.equal(log.asked.length, 1);
  assert.equal(await quiet.agreeTables(session, ['Publipostage_UserProbe']), false, 'l\'import est fini, l\'app crée une autre table : le refus tient');
  assert.equal(log.asked.length, 1, 'sans reposer la question');
  session.behind = false; // la personne la montre (session.show(true))
  assert.equal(await quiet.agreeTables(session, ['Publipostage_UserProbe']), true, 'la personne a montré l\'app : elle crée ses tables comme à toute ouverture');
  assert.equal(log.asked.length, 1);
});

test('accordé pour ce fichier, l\'app démarrée en coulisse crée ensuite ses tables sans autre question ; un nouveau fichier déposé repose la question', async () => {
  let answers = [true, false];
  const { quiet, log, session } = setup({ open: false, served: false, ask: async () => answers.shift(), writes: false, answer: { ouvert: false },
    creates: async (q, one) => q.agreeTables(one, ['Publipostage_Liens']) });
  await quiet.run(ENTRY, FILE, '');
  assert.equal(await quiet.agreeTables(session, ['Publipostage_UserProbe']), true);
  assert.equal(log.asked.length, 1);
  const second = await quiet.run(ENTRY, { name: 'Autre.md' }, '');
  assert.equal(log.asked.length, 2, 'un autre fichier, une autre question');
  assert.equal(second.text, t('ex.imp.noTables', { name: 'Autre.md', app: 'Publipostage+' }));
  answers = [];
});

test('une app que la personne avait déjà ouverte n\'est pas gardée hors de l\'import : elle crée ses tables comme à son habitude', async () => {
  const { quiet, log, session } = setup({ open: true, writes: false, answer: { ouvert: false } });
  await quiet.run(ENTRY, FILE, '');
  assert.equal(await quiet.agreeTables(session, ['Publipostage_Liens']), true);
  assert.equal(log.asked.length, 0);
});

// Où en est le fichier (la liste d'import le montre : « Démarrage de Publipostage+… », « … lit le fichier… », « Enregistrement du modèle… »).
const stepsOf = () => { const keys = []; const vars = []; return { keys, vars, report: update => { keys.push(update.key); vars.push(update.vars); } }; };

test('l\'étape de l\'import : app déjà là, « lit le fichier » puis « enregistrement du modèle » (dit dès que l\'app a écrit, avant sa réponse) ; le nom de l\'app est dit', async () => {
  const seen = stepsOf();
  let before = null;
  const { quiet } = setup({ answer: async () => { await new Promise(resolve => setTimeout(resolve, 15)); before = [...seen.keys]; return { ouvert: true }; } });
  assert.equal((await quiet.run(ENTRY, FILE, 'Archives', seen.report)).state, 'done');
  assert.deepEqual(seen.keys, ['ex.imp.step.reading', 'ex.imp.step.saving']);
  assert.deepEqual(before, ['ex.imp.step.reading', 'ex.imp.step.saving'], 'l\'enregistrement est dit pendant l\'attente de la réponse, pas seulement après');
  assert.deepEqual(seen.vars[0], { app: 'Publipostage+' });
  assert.equal(t('ex.imp.step.reading', seen.vars[0]), 'Publipostage+ lit le fichier…');
});

test('l\'étape de l\'import : une app à démarrer commence par « Démarrage de … » ; sans `report` rien ne change', async () => {
  const seen = stepsOf();
  const { quiet } = setup({ open: false, served: false });
  assert.equal((await quiet.run(ENTRY, FILE, '', seen.report)).state, 'done');
  assert.deepEqual(seen.keys, ['ex.imp.step.starting', 'ex.imp.step.reading', 'ex.imp.step.saving']);
  assert.equal(t('ex.imp.step.starting', seen.vars[0]), 'Démarrage de Publipostage+…');
  const plain = setup();
  assert.equal((await plain.quiet.run(ENTRY, FILE, '')).state, 'done');
});

test('l\'étape de l\'import : pendant la fenêtre des tables la ligne dit qu\'on attend la personne, puis revient à l\'étape d\'avant ; une fenêtre tardive de l\'app n\'écrit plus dans la ligne', async () => {
  const seen = stepsOf();
  const { quiet, session } = setup({ creates: async (q, s) => q.agreeTables(s, ['Publipostage_Liens']), ask: async () => { await new Promise(resolve => setTimeout(resolve, 10)); return true; } });
  assert.equal((await quiet.run(ENTRY, FILE, '', seen.report)).state, 'done');
  assert.deepEqual(seen.keys, ['ex.imp.step.reading', 'ex.imp.step.asking', 'ex.imp.step.reading', 'ex.imp.step.saving']);
  const count = seen.keys.length;
  session.behind = true;
  await quiet.agreeTables(session, ['Publipostage_Autre']);
  assert.equal(seen.keys.length, count, 'l\'import est fini : sa ligne ne bouge plus');
});
