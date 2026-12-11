// La corbeille de l'explorateur (js/files/trash.js) : ce qui est commun à tous les gardiens de fichiers (vérifier qu'on peut écrire, poser la question avant ce qui ne s'annule pas, dire ce qui s'est
// passé, relire la liste). Les gardiens sont des doublures ; ce que fait le gardien des PDF est dans files-store.test.mjs et kept-files.test.mjs, ce que Grist rend vraiment se mesure dans le labo
// (labo/run-corbeille.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Trash } from '../js/files/trash.js';
import { Pending } from '../js/explorer/pending.js';
import { FR, EN } from './kept-setup.mjs';

// Un gardien de doublure : il garde la trace de ce qu'on lui demande et rend ce qu'on lui a dit de rendre.
function guardian({ app = 'gfs-fichiers', lock = null, waits = null, trash = async () => true, restore = async () => ({ name: 'Facture.pdf', renamed: false }), empty = async files => files.length } = {}) {
  const calls = [];
  const locked = [];
  return {
    calls, locked, manages: file => file.app === app, lock: (file, gesture) => { locked.push([file && file.id, gesture]); return lock; }, waitsForApp: (file, gesture) => (waits && gesture === 'trash' ? waits : null),
    trash: async file => { calls.push(['trash', file.id]); return trash(file); },
    restore: async file => { calls.push(['restore', file.id]); return restore(file); },
    empty: async files => { calls.push(['empty', files.map(file => file.id)]); return empty(files); },
  };
}

function setup({ managers = [guardian()], answer = true, i18n = FR, keepFolders = undefined, forgetShares = undefined } = {}) {
  const log = { notices: [], asked: [], refreshes: 0, order: [] };
  const bin = new Trash({
    managers, ask: async window => { log.asked.push(window); return answer; }, t: i18n.t, notice: text => log.notices.push(text), refresh: async () => { log.order.push('refresh'); log.refreshes += 1; },
    ...(keepFolders ? { keepFolders: async file => { log.order.push(`garder ${file.id}`); return keepFolders(file); } } : {}),
    ...(forgetShares ? { forgetShares: async file => { log.order.push(`partages ${file.id}`); return forgetShares(file); } } : {}),
  });
  return { bin, log, managers };
}

const file = (id = 'aa', name = 'Facture.pdf', app = 'gfs-fichiers') => ({ app, id, name, key: `${app}:${id}` });
const quiet = async run => { const warn = console.warn; console.warn = () => {}; try { return await run(); } finally { console.warn = warn; } };

test('un fichier a un gardien quand l\'un d\'eux le gère ; sinon GFS ne sait pas le supprimer, et ne fait rien', async () => {
  const { bin, log, managers } = setup();
  assert.equal(bin.handles(file()), true);
  assert.equal(bin.handles(file('x', 'Convocation', 'publipostage')), false);
  assert.equal(await bin.move(file('x', 'Convocation', 'publipostage')), false);
  assert.deepEqual([log.notices, log.asked, log.refreshes, managers[0].calls], [[], [], 0, []]);
});

test('mettre à la corbeille : aucune question (rien ne s\'efface), la phrase le dit, la liste est relue', async () => {
  const { bin, log, managers } = setup();
  assert.equal(await bin.move(file()), true);
  assert.deepEqual(managers[0].calls, [['trash', 'aa']]);
  assert.deepEqual(log.notices, [FR.t('trash.moved', { name: 'Facture.pdf' })]);
  assert.deepEqual([log.asked.length, log.refreshes], [0, 1]);
});

test('mettre à la corbeille un fichier qui n\'est plus là : la phrase le dit, la liste est relue quand même, le geste n\'a pas abouti', async () => {
  const { bin, log } = setup({ managers: [guardian({ trash: async () => false })] });
  assert.equal(await bin.move(file()), false);
  assert.deepEqual(log.notices, [FR.t('trash.gone', { name: 'Facture.pdf' })]);
  assert.equal(log.refreshes, 1);
});

test('un échec est dit avec sa raison, en mots, et la liste est relue (une autre personne a pu changer les fichiers)', async () => {
  const { bin, log } = setup({ managers: [guardian({ trash: async () => { throw new Error('Grist refuse'); } })] });
  assert.equal(await quiet(() => bin.move(file())), false);
  assert.deepEqual(log.notices, [FR.t('trash.failed', { name: 'Facture.pdf', reason: 'Grist refuse' })]);
  assert.equal(log.refreshes, 1);
});

test('un refus voulu (`expected`) est dit à la personne avec sa raison, mais la console reste muette : seul un vrai échec y laisse un avertissement', async () => {
  const warned = [];
  const warn = console.warn;
  console.warn = (...args) => warned.push(args[0]);
  try {
    const refuse = Object.assign(new Error('la table n’a pas été créée'), { expected: true });
    const { bin, log } = setup({ managers: [guardian({ trash: async () => { throw refuse; } })] });
    assert.equal(await bin.move(file()), false);
    assert.deepEqual(log.notices, [FR.t('trash.failed', { name: 'Facture.pdf', reason: 'la table n’a pas été créée' })]);
    assert.deepEqual(warned, []);
    const broken = setup({ managers: [guardian({ trash: async () => { throw new Error('Grist refuse'); } })] });
    await broken.bin.move(file());
    assert.deepEqual(warned, ['GFS : le geste sur la corbeille a échoué']);
  } finally { console.warn = warn; }
});

test('rien ne peut s\'écrire (lecture seule, accès partiel) : la phrase dit pourquoi, le gardien n\'est pas sollicité, aucune question', async () => {
  const lock = { text: FR.t('trash.readonly') };
  const { bin, log, managers } = setup({ managers: [guardian({ lock })] });
  for (const gesture of [() => bin.move(file()), () => bin.restore(file()), () => bin.purge(file()), () => bin.empty([file()])]) assert.equal(await gesture(), false);
  assert.deepEqual(log.notices, [lock.text, lock.text, lock.text, lock.text]);
  assert.deepEqual([managers[0].calls, log.asked, log.refreshes], [[], [], 0]);
});

test('restaurer : la phrase dit le nom ; quand un autre fichier avait pris le nom, elle dit le nouveau ; un fichier déjà revenu est dit aussi', async () => {
  const names = [{ name: 'Facture.pdf', renamed: false }, { name: 'Facture (1).pdf', renamed: true }, null];
  const { bin, log } = setup({ managers: [guardian({ restore: async () => names.shift() })] });
  assert.equal(await bin.restore(file()), true);
  assert.equal(await bin.restore(file()), true);
  assert.equal(await bin.restore(file()), false);
  assert.deepEqual(log.notices, [FR.t('trash.restored', { name: 'Facture.pdf' }), FR.t('trash.restoredAs', { name: 'Facture.pdf', as: 'Facture (1).pdf' }), FR.t('trash.notIn', { name: 'Facture.pdf' })]);
  assert.equal(log.refreshes, 3);
});

test('supprimer pour de bon : la fenêtre nomme le fichier, donne le clavier à « Annuler » ; « Annuler » ne fait rien, ne dit rien', async () => {
  const no = setup({ answer: false });
  assert.equal(await no.bin.purge(file()), false);
  assert.deepEqual([no.managers[0].calls, no.log.notices, no.log.refreshes], [[], [], 0]);
  const [asked] = no.log.asked;
  assert.deepEqual([asked.title, asked.message, asked.confirmLabel, asked.cancelLabel, asked.safeFirst],
    [FR.t('trash.purge.title', { name: 'Facture.pdf' }), FR.t('trash.purge.text'), FR.t('trash.purge.confirm'), FR.t('table.cancel'), true]);
});

test('supprimer pour de bon, confirmé : le gardien reçoit ce seul fichier, la phrase le dit, la liste est relue', async () => {
  const { bin, log, managers } = setup();
  assert.equal(await bin.purge(file()), true);
  assert.deepEqual(managers[0].calls, [['empty', ['aa']]]);
  assert.deepEqual(log.notices, [FR.t('trash.purged', { name: 'Facture.pdf' })]);
  assert.equal(log.refreshes, 1);
  const gone = setup({ managers: [guardian({ empty: async () => 0 })] });
  assert.equal(await gone.bin.purge(file()), false);
  assert.deepEqual(gone.log.notices, [FR.t('trash.notIn', { name: 'Facture.pdf' })]);
});

test('vider la corbeille : la fenêtre dit combien et nomme les cinq premiers ; confirmé, chaque gardien reçoit ses fichiers, la phrase dit le total', async () => {
  const many = ['A', 'B', 'C', 'D', 'E', 'F', 'G'].map(letter => file(letter.toLowerCase(), `${letter}.pdf`));
  const { bin, log, managers } = setup();
  assert.equal(await bin.empty(many), true);
  const [asked] = log.asked;
  assert.deepEqual([asked.title, asked.message, asked.items, asked.confirmLabel, asked.safeFirst], [FR.t('trash.emptyAll.title'), FR.t('trash.emptyAll.text', { n: 7 }), ['A.pdf', 'B.pdf', 'C.pdf', 'D.pdf', 'E.pdf', '…'], FR.t('trash.emptyAll.confirm'), true]);
  assert.deepEqual(managers[0].calls, [['empty', ['a', 'b', 'c', 'd', 'e', 'f', 'g']]]);
  assert.deepEqual(log.notices, [FR.t('trash.emptied', { n: 7 })]);
  assert.equal(log.refreshes, 1);
});

test('vider la corbeille : « Annuler » ne touche à rien ; une corbeille sans fichier d\'un gardien connu ne pose aucune question', async () => {
  const no = setup({ answer: false });
  assert.equal(await no.bin.empty([file()]), false);
  assert.deepEqual([no.managers[0].calls, no.log.notices, no.log.refreshes], [[], [], 0]);
  const none = setup();
  assert.equal(await none.bin.empty([]), false);
  assert.equal(await none.bin.empty([file('x', 'Convocation', 'publipostage')]), false);
  assert.deepEqual([none.log.asked, none.log.notices, none.log.refreshes], [[], [], 0]);
});

test('vider la corbeille avec deux gardiens : chacun reçoit seulement ses fichiers, les totaux s\'additionnent, une seule fenêtre', async () => {
  const mine = guardian();
  const theirs = guardian({ app: 'publipostage' });
  const { bin, log } = setup({ managers: [mine, theirs] });
  assert.equal(await bin.empty([file('a', 'A.pdf'), file('m', 'Modèle', 'publipostage'), file('b', 'B.pdf')]), true);
  assert.deepEqual([mine.calls, theirs.calls], [[['empty', ['a', 'b']]], [['empty', ['m']]]]);
  assert.deepEqual([log.asked.length, log.notices], [1, [FR.t('trash.emptied', { n: 3 })]]);
});

test('vider la corbeille : un échec en cours de route est dit avec sa raison, la liste est relue', async () => {
  const { bin, log } = setup({ managers: [guardian({ empty: async () => { throw new Error('Grist refuse'); } })] });
  assert.equal(await quiet(() => bin.empty([file()])), false);
  assert.deepEqual(log.notices, [FR.t('trash.emptyFailed', { reason: 'Grist refuse' })]);
  assert.equal(log.refreshes, 1);
});

test('un fichier sans nom est dit « (sans nom) » ; les phrases se disent aussi en anglais', async () => {
  const { bin, log } = setup({ i18n: EN });
  await bin.move(file('aa', ''));
  assert.deepEqual(log.notices, [EN.t('trash.moved', { name: '(untitled)' })]);
  assert.equal(EN.t('trash.moved', { name: 'Invoice.pdf' }), '“Invoice.pdf” is in the trash.');
});

test('mettre à la corbeille : le dossier du fichier est gardé une fois le fichier à la corbeille, avant que la liste soit relue ; la phrase dit seulement que le fichier y est', async () => {
  const { bin, log } = setup({ keepFolders: async () => {} });
  assert.equal(await bin.move(file()), true);
  assert.deepEqual(log.order, ['garder aa', 'refresh']);
  assert.deepEqual(log.notices, [FR.t('trash.moved', { name: 'Facture.pdf' })]);
});

test('un dossier qu\'on ne sait pas garder ne défait pas la corbeille : le fichier y est, la phrase le dit, seule la console le sait', async () => {
  const { bin, log } = setup({ keepFolders: async () => { throw new Error('Grist refuse le lot'); } });
  const warnings = [];
  const warn = console.warn;
  console.warn = (...args) => warnings.push(args);
  let moved;
  try { moved = await bin.move(file()); } finally { console.warn = warn; }
  assert.equal(moved, true);
  assert.deepEqual(log.notices, [FR.t('trash.moved', { name: 'Facture.pdf' })]);
  assert.equal(warnings.length, 1);
});

test('le dossier n\'est gardé que si le fichier est vraiment à la corbeille ; restaurer ou supprimer pour de bon n\'y touche pas', async () => {
  const kept = [];
  const { bin } = setup({ keepFolders: async item => { kept.push(item.id); }, managers: [guardian({ trash: async item => item.id !== 'absent' })] });
  assert.equal(await bin.move(file('absent')), false);
  await bin.restore(file('aa'));
  await bin.purge(file('bb'));
  await bin.empty([file('cc')]);
  assert.deepEqual(kept, []);
  assert.equal(await bin.move(file('dd')), true);
  assert.deepEqual(kept, ['dd']);
});

// Un fichier qui tient à plus qu'une ligne (contrats 2.4 `appel`) : l'app ouverte a son mot. Le gardien le dit (`waitsForApp`), l'app peut ajouter sa phrase, ou ne pas fermer le fichier.
test('un geste qui attend l\'app ouverte : le gardien dit pourquoi (pour griser l\'article), et le geste lui demande de verrouiller POUR « mettre à la corbeille » seulement', async () => {
  const wait = { text: 'Ouvre Form+ pour mettre ce fichier à la corbeille.' };
  const { bin, log, managers } = setup({ managers: [guardian({ waits: wait, lock: wait })] });
  assert.deepEqual(bin.appLockOf(file()), wait);
  assert.equal(bin.appLockOf(file('x', 'Autre', 'publipostage')), null, 'aucun gardien : rien à dire');
  assert.equal(await bin.move(file()), false);
  assert.deepEqual(log.notices, [wait.text], 'la phrase du gardien, sans rien d\'autre');
  assert.deepEqual(managers[0].calls, [], 'le gardien n\'est pas sollicité');
  assert.deepEqual(managers[0].locked, [['aa', 'trash']], 'le geste dit son nom au verrou');
  assert.equal(bin.appLockOf({ app: 'gfs-fichiers', id: 'bb' }) !== null, true);
  const free = setup({ managers: [guardian()] });
  assert.equal(free.bin.appLockOf(file()), null, 'un gardien qui n\'attend pas l\'app');
  assert.equal(setup({ managers: [{ manages: () => true, lock: () => null, trash: async () => true }] }).bin.appLockOf(file()), null, 'un gardien sans `waitsForApp` (les PDF)');
});

test('restaurer et supprimer pour de bon n\'attendent pas l\'app : le verrou ne leur demande pas d\'app, la phrase de l\'app (`said`) n\'est dite qu\'à la mise à la corbeille', async () => {
  const wait = { text: 'Ouvre Form+.' };
  const { bin, log, managers } = setup({ managers: [guardian({ waits: wait, lock: null })] });
  assert.equal(await bin.restore(file()), true);
  assert.deepEqual(managers[0].locked.at(-1), ['aa', undefined]);
  const said = setup({ managers: [guardian({ trash: async () => ({ said: 'Son lien public est fermé.' }) })] });
  assert.equal(await said.bin.move(file()), true);
  assert.deepEqual(said.log.notices, [`${FR.t('trash.moved', { name: 'Facture.pdf' })} Son lien public est fermé.`], 'la phrase de GFS puis celle de l\'app');
  assert.equal(log.notices.length, 1);
});

test('l\'app ne ferme pas le fichier (`declined`) : rien n\'est à la corbeille, sa phrase est dite (aucune quand elle n\'en a pas), le dossier n\'est pas gardé, la liste est relue', async () => {
  const kept = [];
  const some = setup({ managers: [guardian({ trash: async () => ({ declined: 'Ce formulaire est en cours de publication.' }) })], keepFolders: async f => kept.push(f.id) });
  assert.equal(await some.bin.move(file()), false);
  assert.deepEqual(some.log.notices, ['Ce formulaire est en cours de publication.']);
  assert.deepEqual([kept, some.log.refreshes], [[], 1]);
  const none = setup({ managers: [guardian({ trash: async () => ({ declined: '' }) })] });
  assert.equal(await none.bin.move(file()), false);
  assert.deepEqual(none.log.notices, [], 'une app qui ne dit rien : GFS ne dit rien non plus');
  assert.equal(none.log.refreshes, 1);
});

// ---------- la corbeille affichée d'avance (choix du porteur, 24/11 : « oui, sauf si l'app doit répondre ») ----------

// Une file d'écritures qui se vide à la demande : `go()` laisse partir l'écriture tenue, `settled()` attend la fin de tout ce qui est parti.
function waiting() {
  let go;
  const hold = new Promise(resolve => { go = resolve; });
  return { hold, go };
}

function shownFirst({ instant = () => true, lock = null, trash = async () => true, left = [], hold = null, keep = async () => {}, managers = null } = {}) {
  const log = { notices: [], refreshes: [], order: [], dones: 0, kept: [] };
  const pending = new Pending();
  let queue = Promise.resolve();
  const manager = { ...guardian({ lock, trash: async item => { log.order.push('écrire'); if (hold) await hold; return trash(item); } }), instant };
  const bin = new Trash({
    managers: managers || [manager], ask: async () => true, t: FR.t, notice: text => log.notices.push(text), refresh: async () => { log.order.push('relire'); },
    keepFolders: async item => { log.order.push(`garder ${item.id} (dans la file)`); },
    later: { pending, queue: task => { queue = queue.then(task); return queue; }, left: () => left,
      keep: async item => { log.kept.push(item.id); log.order.push(`garder ${item.id}`); return keep(item); }, refresh: async opts => { log.order.push('relire'); log.refreshes.push(opts); } },
  });
  const lists = () => ({ files: [file('aa'), file('bb'), file('cc')], folders: ['Vide'] });
  return { bin, log, pending, manager, shown: () => pending.apply(lists()), settled: () => queue, done: () => { log.dones += 1; } };
}

test('quand le gardien n\'a rien à demander, le fichier part de la liste tout de suite ; l\'écriture suit, la phrase est dite après, la liste est relue sans rien dire', async () => {
  const { hold, go } = waiting();
  const run = shownFirst({ hold, left: ['Rapports'] });
  assert.equal(await run.bin.move(file('aa'), run.done), true, 'rendu avant l\'écriture');
  assert.deepEqual(run.shown().files.map(item => item.id), ['bb', 'cc']);
  assert.deepEqual(run.shown().folders, ['Vide', 'Rapports'], 'le dossier que le fichier laisse vide reste affiché');
  assert.deepEqual([run.log.notices, run.log.dones], [[], 0], 'rien n\'est dit ni à défaire tant que ce n\'est pas écrit');
  go();
  await run.settled();
  assert.deepEqual(run.log.notices, [FR.t('trash.moved', { name: 'Facture.pdf' })]);
  assert.deepEqual(run.log.order, ['écrire', 'garder aa', 'relire'], 'le dossier est gardé dans la file (celle qui rangerait derrière elle-même attendrait pour toujours)');
  assert.deepEqual([run.log.dones, run.log.refreshes], [1, [{ quiet: true }]]);
  assert.equal(run.pending.size, 1, 'il reste affiché jusqu\'à la lecture qui le porte');
});

test('Grist refuse : le fichier revient dans la liste, la phrase dit pourquoi, rien n\'est à défaire', async () => {
  const { hold, go } = waiting();
  const run = shownFirst({ hold, trash: async () => { throw Object.assign(new Error('une pièce jointe'), { expected: true }); } });
  assert.equal(await run.bin.move(file('aa'), run.done), true);
  assert.deepEqual(run.shown().files.map(item => item.id), ['bb', 'cc']);
  go();
  await run.settled();
  assert.deepEqual(run.shown().files.map(item => item.id), ['aa', 'bb', 'cc'], 'revenu');
  assert.deepEqual(run.log.notices, [FR.t('trash.failed', { name: 'Facture.pdf', reason: 'une pièce jointe' })]);
  assert.deepEqual([run.log.dones, run.pending.size, run.log.kept], [0, 0, []]);
  assert.deepEqual(run.log.refreshes, [{ quiet: true }]);
});

test('le fichier n\'est plus dans la table de l\'app : il reste hors de la liste (il n\'est plus vivant), la phrase le dit, rien n\'est à défaire', async () => {
  const run = shownFirst({ trash: async () => false });
  await run.bin.move(file('aa'), run.done);
  await run.settled();
  assert.deepEqual(run.shown().files.map(item => item.id), ['bb', 'cc']);
  assert.deepEqual(run.log.notices, [FR.t('trash.gone', { name: 'Facture.pdf' })]);
  assert.equal(run.log.dones, 0);
});

test('l\'app ne ferme pas le fichier (`declined`) : il revient, sa phrase est dite', async () => {
  const run = shownFirst({ trash: async () => ({ declined: 'Le formulaire est ouvert ailleurs.' }) });
  await run.bin.move(file('aa'), run.done);
  await run.settled();
  assert.deepEqual(run.shown().files.map(item => item.id), ['aa', 'bb', 'cc']);
  assert.deepEqual(run.log.notices, ['Le formulaire est ouvert ailleurs.']);
});

test('rien ne peut s\'écrire (lecture seule) : la phrase le dit, le fichier ne part pas de la liste, rien n\'est écrit', async () => {
  const lock = { text: FR.t('trash.readonly') };
  const run = shownFirst({ lock });
  assert.equal(await run.bin.move(file('aa'), run.done), false);
  await run.settled();
  assert.deepEqual([run.log.notices, run.shown().files.length, run.pending.size, run.log.order], [[lock.text], 3, 0, []]);
});

test('une corbeille qui doit attendre (le gardien dit non : l\'app doit répondre, la table est à créer) s\'écrit d\'abord, puis s\'affiche, comme avant', async () => {
  const run = shownFirst({ instant: () => false, left: ['Rapports'] });
  assert.equal(await run.bin.move(file('aa'), run.done), true);
  assert.deepEqual(run.log.order, ['écrire', 'garder aa (dans la file)', 'relire'], 'le geste a fini son écriture et sa relecture avant de répondre');
  assert.deepEqual([run.pending.size, run.log.dones, run.log.refreshes], [0, 1, []]);
  assert.deepEqual(run.log.notices, [FR.t('trash.moved', { name: 'Facture.pdf' })]);
});

test('sans de quoi afficher d\'avance, ou avec un gardien qui n\'a pas d\'avis, tout reste comme avant', async () => {
  const { bin, log, managers } = setup();
  assert.equal(await bin.move(file(), () => { log.order.push('fait'); }), true);
  assert.deepEqual(log.order, ['refresh', 'fait']);
  assert.deepEqual(managers[0].calls, [['trash', 'aa']]);
  const bare = shownFirst({ managers: [guardian()] });
  assert.equal(await bare.bin.move(file('aa'), bare.done), true);
  assert.deepEqual([bare.pending.size, bare.log.dones], [0, 1]);
});

test('deux fichiers mis à la corbeille de suite s\'écrivent l\'un après l\'autre, dans l\'ordre des gestes', async () => {
  const { hold, go } = waiting();
  const run = shownFirst({ hold });
  await run.bin.move(file('aa'), run.done);
  await run.bin.move(file('bb'), run.done);
  assert.deepEqual(run.shown().files.map(item => item.id), ['cc']);
  go();
  await run.settled();
  assert.deepEqual(run.manager.calls, [['trash', 'aa'], ['trash', 'bb']]);
  assert.equal(run.log.dones, 2);
});

// Les partages d'un fichier qui part (audit du 25/11, défaut 2 ; js/sharing/file-shares.js) : Grist redonne son numéro au fichier suivant, qui en héritait.
test('mettre à la corbeille retire les partages du fichier, une fois le fichier à la corbeille, et la phrase dit combien', async () => {
  const { bin, log } = setup({ forgetShares: async () => 2 });
  assert.equal(await bin.move(file()), true);
  assert.deepEqual(log.order, ['partages aa', 'refresh']);
  assert.deepEqual(log.notices, [`${FR.t('trash.moved', { name: 'Facture.pdf' })} ${FR.t('trash.sharesRemoved', { n: 2 })}`]);
  assert.match(FR.t('trash.sharesRemoved', { n: 1 }), /^1 partage est retiré\.$/);
  assert.match(FR.t('trash.sharesRemoved', { n: 2 }), /^2 partages sont retirés\.$/);
  assert.match(EN.t('trash.sharesRemoved', { n: 1 }), /^1 share is removed\.$/);
});

test('un fichier sans partage : la phrase reste celle d\'avant', async () => {
  const { bin, log } = setup({ forgetShares: async () => 0 });
  assert.equal(await bin.move(file()), true);
  assert.deepEqual(log.notices, [FR.t('trash.moved', { name: 'Facture.pdf' })]);
});

test('un fichier qui n\'est plus dans la table de l\'app perd aussi ses partages (le numéro sera repris) ; un fichier que l\'app ne ferme pas les garde', async () => {
  const gone = setup({ managers: [guardian({ trash: async () => false })], forgetShares: async () => 1 });
  assert.equal(await gone.bin.move(file()), false);
  assert.deepEqual(gone.log.order, ['partages aa', 'refresh']);
  const kept = setup({ managers: [guardian({ trash: async () => ({ declined: 'Ouvrez l\'app.' }) })], forgetShares: async () => 1 });
  assert.equal(await kept.bin.move(file()), false);
  assert.deepEqual(kept.log.order, ['refresh'], 'rien n\'est à la corbeille : le partage reste');
});

test('des partages qu\'on ne sait pas retirer ne défont pas la corbeille : le fichier y est, la phrase le dit, seule la console le sait', async () => {
  const { bin, log } = setup({ forgetShares: async () => { throw new Error('refusé'); } });
  const warnings = [];
  const warn = console.warn;
  console.warn = (...args) => warnings.push(args);
  let moved;
  try { moved = await bin.move(file()); } finally { console.warn = warn; }
  assert.equal(moved, true);
  assert.deepEqual(log.notices, [FR.t('trash.moved', { name: 'Facture.pdf' })]);
  assert.equal(warnings.length, 1);
});

test('restaurer ou supprimer pour de bon ne touche pas aux partages (ils sont partis avec la mise à la corbeille)', async () => {
  const { bin, log } = setup({ forgetShares: async () => 3 });
  await bin.restore(file());
  await bin.purge(file());
  assert.ok(!log.order.some(step => step.startsWith('partages')));
});

test('supprimer pour de bon quelques fichiers choisis : la question et la phrase sont celles du lot (leur nombre), pas celles de la corbeille entière', async () => {
  const some = [file('a', 'A.pdf'), file('b', 'B.pdf')];
  const { bin, log, managers } = setup();
  const words = { title: 'Supprimer définitivement 2 fichiers ?', message: 'Cela ne se défait pas.', confirm: 'Supprimer', done: n => `${n} supprimés` };
  assert.equal(await bin.empty(some, words), true);
  const [asked] = log.asked;
  assert.deepEqual([asked.title, asked.message, asked.items, asked.confirmLabel], [words.title, words.message, ['A.pdf', 'B.pdf'], words.confirm]);
  assert.deepEqual(managers[0].calls, [['empty', ['a', 'b']]]);
  assert.deepEqual(log.notices, ['2 supprimés']);
});

// Plusieurs fichiers à la corbeille d'un coup (js/files/trash.js, `moveMany` ; fait 311) : un gardien qui sait écrire un lot (`trashMany`) reçoit tous les fichiers en UNE
// demande, au lieu d'un tour complet par fichier. Les lignes partent de la liste ensemble, la liste se relit une fois.
function lot({ outcomes = null, many = true, lock = null, left = file => [], shares = async () => 0, hold = null, instant = () => true } = {}) {
  const log = { notices: [], refreshes: [], order: [], kept: [], done: [], asked: [], shares: [] };
  const pending = new Pending();
  let queue = Promise.resolve();
  const base = guardian({ lock });
  const manager = { ...base, instant: item => instant(item),
    ...(many ? { trashMany: async files => { if (hold) await hold; log.asked.push(files.map(item => item.id)); log.order.push('écrire le lot'); return outcomes ? outcomes(files) : files.map(() => true); } } : {}) };
  const bin = new Trash({
    managers: [manager], ask: async () => true, t: FR.t, notice: text => log.notices.push(text), refresh: async () => { log.order.push('relire'); },
    forgetShares: async item => { log.shares.push(item.id); return shares(item); },
    later: { pending, queue: task => { queue = queue.then(task); return queue; }, left, keep: async item => { log.kept.push(item.id); log.order.push(`garder ${item.id}`); },
      refresh: async opts => { log.order.push('relire'); log.refreshes.push(opts); } },
  });
  const lists = () => ({ files: [file('aa'), file('bb'), file('cc'), file('dd')], folders: [] });
  return { bin, log, pending, manager, shown: () => pending.apply(lists()).files.map(item => item.id), settled: () => queue, onDone: item => log.done.push(item.id) };
}

test('plusieurs fichiers : ils partent de la liste ensemble, le gardien les écrit en UNE demande, la liste est relue UNE fois', async () => {
  const { hold, go } = waiting();
  const run = lot({ hold });
  await run.bin.moveMany([file('aa'), file('bb'), file('cc')], run.onDone);
  assert.deepEqual(run.shown(), ['dd'], 'rendu avant l\'écriture : les trois lignes sont déjà parties');
  assert.deepEqual(run.log.asked, [], 'rien n\'est encore écrit');
  go();
  await run.settled();
  assert.deepEqual(run.log.asked, [['aa', 'bb', 'cc']], 'une seule demande pour les trois');
  assert.deepEqual(run.manager.calls, [], 'le gardien n\'a pas été appelé fichier par fichier');
  assert.deepEqual(run.log.order, ['écrire le lot', 'relire']);
  assert.deepEqual(run.log.refreshes, [{ quiet: true }]);
  assert.deepEqual(run.log.done, ['aa', 'bb', 'cc'], 'chacun est compté, dans l\'ordre');
  assert.deepEqual(run.log.notices, [], 'la phrase de ce qui est parti est celle du geste, pas une par fichier');
  assert.deepEqual(run.shown(), ['dd'], 'ils restent hors de la liste jusqu\'à la lecture qui les porte');
  assert.equal(run.pending.size, 3);
});

test('plusieurs fichiers : chacun a son sort : refusé il revient et dit pourquoi, plus là il reste parti, les autres sont à la corbeille', async () => {
  const refused = Object.assign(new Error('une pièce jointe'), { expected: true });
  const run = lot({ outcomes: () => [true, { error: refused }, false] });
  await run.bin.moveMany([file('aa'), file('bb', 'Contrat.pdf'), file('cc', 'Reçu.pdf')], run.onDone);
  await run.settled();
  assert.deepEqual(run.shown(), ['bb', 'dd'], 'le refusé est revenu ; le fichier qui n\'était plus là reste parti');
  assert.deepEqual(run.log.done, ['aa']);
  assert.deepEqual(run.log.notices, [FR.t('trash.failed', { name: 'Contrat.pdf', reason: 'une pièce jointe' }), FR.t('trash.gone', { name: 'Reçu.pdf' })]);
  assert.deepEqual(run.log.shares, ['aa', 'cc'], 'les partages partent avec ceux qui sont partis ou qui n\'étaient plus là, jamais avec le refusé');
});

test('plusieurs fichiers : si le lot entier échoue, tous reviennent, la phrase de chacun dit pourquoi, rien n\'est à défaire', async () => {
  const run = lot({ many: true });
  run.manager.trashMany = async () => { throw Object.assign(new Error('Grist refuse'), { expected: true }); };
  await run.bin.moveMany([file('aa'), file('bb')], run.onDone);
  await run.settled();
  assert.deepEqual(run.shown(), ['aa', 'bb', 'cc', 'dd']);
  assert.deepEqual([run.log.done, run.pending.size], [[], 0]);
  assert.equal(run.log.notices.length, 2);
  assert.deepEqual(run.log.refreshes, [{ quiet: true }]);
});

test('plusieurs fichiers : le dossier qu\'ils laissent vide reste, gardé une fois, d\'après la liste déjà amputée de ceux qui partent avant lui', async () => {
  const gone = new Set();
  const run = lot({ left: item => { gone.add(item.id); return gone.size === 3 ? ['Rapports'] : []; } });
  await run.bin.moveMany([file('aa'), file('bb'), file('cc')], run.onDone);
  assert.deepEqual(run.pending.apply({ files: [], folders: [] }).folders, ['Rapports'], 'affiché d\'avance');
  await run.settled();
  assert.deepEqual(run.log.kept, ['cc'], 'écrit une seule fois : par le fichier qui a vidé le dossier');
});

test('plusieurs fichiers : rien ne peut s\'écrire (lecture seule) : la phrase le dit une fois, rien ne part de la liste, rien n\'est demandé', async () => {
  const lock = { text: FR.t('trash.readonly') };
  const run = lot({ lock });
  await run.bin.moveMany([file('aa'), file('bb')], run.onDone);
  await run.settled();
  assert.deepEqual([run.log.notices, run.shown().length, run.pending.size, run.log.asked], [[lock.text], 4, 0, []]);
});

test('plusieurs fichiers : un gardien qui ne sait pas écrire un lot, ou un seul fichier, passent par le geste d\'un fichier, un à la fois', async () => {
  const bare = lot({ many: false });
  await bare.bin.moveMany([file('aa'), file('bb')], bare.onDone);
  await bare.settled();
  assert.deepEqual(bare.manager.calls, [['trash', 'aa'], ['trash', 'bb']]);
  assert.deepEqual(bare.log.done, ['aa', 'bb']);
  const single = lot();
  await single.bin.moveMany([file('aa')], single.onDone);
  await single.settled();
  assert.deepEqual([single.manager.calls, single.log.asked, single.log.done], [[['trash', 'aa']], [], ['aa']]);
});

test('plusieurs fichiers : la table de la corbeille est à créer (le premier geste de la personne) : le premier fichier s\'écrit d\'abord, tout le reste part ensuite en UN lot', async () => {
  let born = false;
  const run = lot({ instant: () => born });
  run.manager.trash = async item => { run.manager.calls.push(['trash', item.id]); born = true; return true; };
  await run.bin.moveMany([file('aa'), file('bb'), file('cc'), file('dd')], run.onDone);
  await run.settled();
  assert.deepEqual(run.manager.calls, [['trash', 'aa']], 'le premier : le geste d\'un fichier (la question de la table, puis son écriture)');
  assert.deepEqual(run.log.asked, [['bb', 'cc', 'dd']], 'les trois autres : un seul lot, la table existe');
  assert.deepEqual(run.log.done, ['aa', 'bb', 'cc', 'dd']);
});
