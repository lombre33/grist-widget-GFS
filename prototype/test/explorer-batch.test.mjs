// Les gestes de l'explorateur sur plusieurs lignes choisies (js/explorer/explorer-batch.js, demande du porteur, 08/12) : à la corbeille, restaurer, supprimer pour de bon,
// épingler, déplacer, dupliquer, et le menu du choix. La corbeille, le rangement et la pile d'annulation sont des doublures : ce que le vrai explorateur en fait se mesure
// sous Firefox (test/interfaces-firefox.test.mjs) et dans un vrai Grist (labo/run-selection-multiple.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Batch } from '../js/explorer/explorer-batch.js';
import { FR } from './kept-setup.mjs';

const file = (id, extra = {}) => ({ key: `gfs-fichiers:${id}`, app: 'gfs-fichiers', id, name: `Fichier ${id}`, folder: '', ...extra });
const folderRow = (path, extra = {}) => ({ kind: 'folder', path, count: 0, pinned: false, ...extra });

function setup({ view = 'folder', choice = false, files = [file('a'), file('b'), file('c'), file('d')], trashed = [], rows = [], manage = () => true, lock = () => null,
  chosenFolder = 'Archives', emptied = true, atelier = false, downloads = null } = {}) {
  const log = { notices: [], groups: 0, trashed: [], many: [], restored: [], removed: [], deleted: [], pinned: [], selected: [], words: null, calls: [], atelier: [] };
  const all = [...files.map(item => item.key), ...rows.map(row => `dir:${row.path}`)];
  const filing = {
    settled: async () => log.calls.push('settled'), deleteFolder: async path => { log.deleted.push(path); return !path.startsWith('Plein'); },
    togglePin: async item => log.pinned.push(item.key), togglePinFolder: async path => log.pinned.push(`dir:${path}`),
    chooseTargetFor: async (list, folders) => { log.calls.push(['choose', list.map(item => item.key), folders]); return chosenFolder === null ? undefined : chosenFolder; },
  };
  const x = {
    opts: () => ({ i18n: FR, notice: text => log.notices.push(text), shortcuts: { remove: async item => { log.removed.push(item.key); return true; } }, filing,
      ...(atelier ? { onAtelier: list => log.atelier.push(list.map(item => item.key)) } : {}), ...(downloads ? { downloads } : {}) }),
    fileFor: key => files.find(item => item.key === key) || null, kept: () => ({ has: item => item.app === 'gfs-fichiers' }),
    view: () => view, choice: () => choice, files: () => files, trashed: () => trashed, rows: () => rows, keys: () => all,
    bin: () => ({
      handles: manage, appLockOf: lock,
      move: async (item, onDone) => { log.trashed.push(item.key); onDone(); return true; },
      moveMany: async (list, onDone) => { log.many.push(list.map(item => item.key)); for (const item of list) { log.trashed.push(item.key); onDone(item); } },
      restore: async item => { log.restored.push(item.key); return item.key !== 'gfs-fichiers:perdu'; },
      empty: async (list, words) => { log.words = { title: words.title, list: list.map(item => item.key), done: words.done(list.length) }; return emptied; },
    }),
    copying: () => ({ handles: item => item.app === 'gfs-fichiers' }),
    undo: () => ({ grouped: async run => { log.groups++; return run(); } }),
    clipboard: () => ({
      takeMany: (list, mode) => log.calls.push(['takeMany', list, mode]),
      copyMany: (list, folder, skipped) => log.calls.push(['copyMany', list.map(item => item.key), folder(list[0]), skipped]),
      moveMany: async (list, path) => log.calls.push(['moveMany', list, path]),
    }),
    isOpen: () => true, select: (key, focus) => log.selected.push([key, focus]), host: () => ({}),
  };
  return { batch: new Batch(x), log };
}
const A = 'gfs-fichiers:a';
const B = 'gfs-fichiers:b';
const C = 'gfs-fichiers:c';
const said = parts => parts.map(([key, n]) => FR.t(key, { n })).join(' ');

test('Suppr sur plusieurs fichiers : tous partent à la corbeille en UN geste, la phrase les compte, la ligne qui suit prend le clavier', async () => {
  const { batch, log } = setup();
  await batch.trash([A, B]);
  assert.deepEqual(log.trashed, [A, B]);
  assert.deepEqual(log.many, [[A, B]], 'les fichiers partent ENSEMBLE : un seul appel à la corbeille, pas un par fichier');
  assert.equal(log.groups, 1, 'un seul Ctrl+Z');
  assert.deepEqual(log.notices, [FR.t('multi.trashed', { n: 2 })]);
  assert.deepEqual(log.selected, [[C, true]]);
});

test('un raccourci est retiré sans corbeille, un dossier vide se supprime après les fichiers, ce qui ne peut pas partir reste en place et le dit', async () => {
  const shortcut = file('s', { shortcut: { target: A } });
  const { batch, log } = setup({ files: [file('a'), file('b', { app: 'publipostage', key: 'publipostage:b' }), shortcut], rows: [folderRow('Vide'), folderRow('Plein')],
    manage: item => item.app === 'gfs-fichiers' });
  await batch.trash([A, 'publipostage:b', shortcut.key, 'dir:Vide', 'dir:Plein']);
  assert.deepEqual([log.trashed, log.removed, log.deleted], [[A], [shortcut.key], ['Vide', 'Plein']]);
  assert.deepEqual(log.calls, ['settled'], 'les fichiers sont partis de la liste avant que les dossiers soient jugés vides');
  assert.deepEqual(log.notices, [said([['multi.trashed', 1], ['multi.shortcutsRemoved', 1], ['multi.foldersDeleted', 1], ['multi.stay', 2]])]);
});

test('un fichier dont l\'app doit être ouverte reste en place, sans arrêter les autres', async () => {
  const { batch, log } = setup({ lock: item => (item.id === 'b' ? { text: 'Ouvrez l\'app' } : null) });
  await batch.trash([A, B, C]);
  assert.deepEqual(log.trashed, [A, C]);
  assert.deepEqual(log.notices, [said([['multi.trashed', 2], ['multi.stay', 1]])]);
});

test('dans une vue qui se lit seulement, ou pendant un choix de fichier, rien ne part : une phrase', async () => {
  for (const [options, sentence] of [[{ view: 'shared' }, 'multi.viewOne'], [{ view: 'pj' }, 'multi.viewOne'], [{ choice: true }, 'ex.choose.newOff']]) {
    const { batch, log } = setup(options);
    await batch.trash([A, B]);
    await batch.move([A, B]);
    await batch.pin([A, B]);
    assert.deepEqual([log.trashed, log.groups, log.calls, log.notices], [[], 0, [], [FR.t(sentence), FR.t(sentence), FR.t(sentence)]], JSON.stringify(options));
  }
});

test('Suppr dans la corbeille supprime pour de bon : UNE question pour tous ; renoncer ne déplace pas le clavier', async () => {
  const bin = [file('a'), file('b'), file('c')];
  const asked = setup({ view: 'trash', files: [], trashed: bin });
  await asked.batch.trash([A, B]);
  assert.deepEqual(asked.log.words, { title: FR.t('multi.purgeTitle', { n: 2 }), list: [A, B], done: FR.t('multi.purged', { n: 2 }) });
  const refused = setup({ view: 'trash', files: [], trashed: bin, emptied: false });
  await refused.batch.purge([A, B]);
  assert.deepEqual(refused.log.selected, []);
});

test('restaurer plusieurs fichiers : chacun sort de la corbeille, en UN geste ; ceux qui ne reviennent pas sont comptés', async () => {
  const { batch, log } = setup({ view: 'trash', files: [], trashed: [file('a'), file('perdu'), file('c')] });
  await batch.restore([A, 'gfs-fichiers:perdu', C]);
  assert.deepEqual(log.restored, [A, 'gfs-fichiers:perdu', C]);
  assert.equal(log.groups, 1);
  assert.deepEqual(log.notices, [said([['multi.restored', 2], ['multi.failed', 1]])]);
});

test('Entrée sur plusieurs lignes : dans la corbeille, elles se restaurent ; ailleurs, un fichier s\'ouvre seul', async () => {
  const bin = setup({ view: 'trash', files: [], trashed: [file('a'), file('b')] });
  await bin.batch.activate([A, B]);
  assert.deepEqual(bin.log.restored, [A, B]);
  const live = setup();
  live.batch.activate([A, B]);
  assert.deepEqual([live.log.restored, live.log.notices], [[], [FR.t('multi.one')]]);
});

test('épingler : si l\'un des fichiers ne l\'est pas, tous le deviennent ; s\'ils le sont tous, plus aucun ; les raccourcis et « Espaces » seul sont laissés, un espace s\'épingle', async () => {
  const some = setup({ files: [file('a', { pinned: true }), file('b'), file('s', { shortcut: {} })],
    rows: [folderRow('Dossier'), folderRow('Espaces/Equipe'), folderRow('Espaces')] });
  await some.batch.pin([A, B, 'gfs-fichiers:s', 'dir:Dossier', 'dir:Espaces/Equipe', 'dir:Espaces']);
  assert.deepEqual(some.log.pinned, [B, 'dir:Dossier', 'dir:Espaces/Equipe']);
  assert.deepEqual(some.log.notices, [FR.t('multi.pinned', { n: 3 })]);
  assert.equal(some.log.groups, 1);
  const all = setup({ files: [file('a', { pinned: true }), file('b', { pinned: true })] });
  await all.batch.pin([A, B]);
  assert.deepEqual([all.log.pinned, all.log.notices], [[A, B], [FR.t('multi.unpinned', { n: 2 })]]);
  const none = setup({ files: [file('s', { shortcut: {} })] });
  await none.batch.pin(['gfs-fichiers:s', 'gfs-fichiers:t']);
  assert.deepEqual([none.log.pinned, none.log.notices], [[], [FR.t('multi.noPin')]]);
});

test('déplacer : le dossier se choisit une fois, la racine aussi ; renoncer ne déplace rien', async () => {
  const { batch, log } = setup({ rows: [folderRow('Contrats')] });
  await batch.move([A, 'dir:Contrats']);
  assert.deepEqual(log.calls, [['choose', [A], ['Contrats']], ['moveMany', [A, 'dir:Contrats'], 'Archives']]);
  const root = setup({ chosenFolder: '' });
  await root.batch.move([A, B]);
  assert.deepEqual(root.log.calls.at(-1), ['moveMany', [A, B], '']);
  const refused = setup({ chosenFolder: null });
  await refused.batch.move([A, B]);
  assert.deepEqual(refused.log.calls.map(call => call[0]), ['choose']);
});

test('Ctrl+D sur plusieurs lignes : les fichiers qui se copient sont dupliqués dans leur dossier, les autres sont comptés ; Ctrl+C et Ctrl+X vont au presse-papiers', () => {
  const { batch, log } = setup({ files: [file('a', { folder: 'Contrats' }), file('b'), file('s', { shortcut: {} })], rows: [folderRow('Dossier')] });
  batch.take([A, B, 'gfs-fichiers:s', 'dir:Dossier'], 'duplicate');
  assert.deepEqual(log.calls, [['copyMany', [A, B], 'Contrats', 2]]);
  log.calls.length = 0;
  batch.take([A, B], 'copy');
  batch.take([A, B], 'cut');
  assert.deepEqual(log.calls, [['takeMany', [A, B], 'copy'], ['takeMany', [A, B], 'cut']]);
});

test('le menu du choix : les gestes en lot portent leur nombre, ceux d\'un seul fichier restent grisés et le clic dit d\'en choisir un', () => {
  const { batch, log } = setup({ files: [file('a', { pinned: true }), file('b')] });
  const items = batch.items([A, B]);
  const counted = label => FR.t('multi.counted', { label, n: 2 });
  assert.deepEqual(items.filter(item => item !== '-').map(item => [item.label, item.greyed]), [
    [FR.t('ex.open'), true], [FR.t('otab.menu'), true], [FR.t('share.menu'), true], [FR.t('ex.rename'), true],
    [counted(FR.t('ex.pin')), false], [counted(FR.t('ex.duplicate')), false], [counted(FR.t('ex.move')), false], [counted(FR.t('trash.move')), false]]);
  items[0].run();
  assert.deepEqual(log.notices, [FR.t('multi.one')]);
});

test('le menu du choix dans la corbeille : restaurer et supprimer pour de bon, avec leur nombre ; en lecture seule, tout est grisé et dit pourquoi', () => {
  const bin = setup({ view: 'trash', files: [], trashed: [file('a'), file('b')] });
  const counted = label => FR.t('multi.counted', { label, n: 2 });
  assert.deepEqual(bin.batch.items([A, B]).filter(item => item !== '-').map(item => [item.label, item.greyed]), [
    [counted(FR.t('trash.restore')), false], [counted(FR.t('trash.purge')), false]]);
  const shared = setup({ view: 'shared' });
  const items = shared.batch.items([A, B]).filter(item => item !== '-');
  assert.ok(items.every(item => item.greyed));
  items.at(-1).run();
  items[0].run();
  assert.deepEqual(shared.log.notices, [FR.t('multi.viewOne'), FR.t('multi.viewOne')]);
});

test('le menu du choix propose « Atelier PDF (n) » : il rend les fichiers dans l\'ordre, grisé quand aucun n\'est un PDF (le clic le dit), absent sans la porte de l\'atelier', () => {
  const sheet = file('f', { app: 'publipostage', key: 'publipostage:f' });
  const { batch, log } = setup({ atelier: true, files: [file('a'), file('b'), sheet] });
  const label = FR.t('multi.counted', { label: FR.t('at.menu'), n: 2 });
  const item = batch.items([B, A]).find(each => each !== '-' && each.label === label);
  assert.ok(item, 'l\'article est là, avec son nombre');
  assert.equal(item.greyed, false);
  item.run();
  assert.deepEqual(log.atelier, [[B, A]], 'les fichiers partent dans l\'ordre donné, l\'atelier fait le tri');
  const none = setup({ atelier: true, files: [file('x', { app: 'publipostage', key: 'publipostage:x' }), sheet] });
  const grey = none.batch.items(['publipostage:x', 'publipostage:f']).find(each => each !== '-' && each.label === label);
  assert.equal(grey.greyed, true);
  grey.run();
  assert.deepEqual([none.log.atelier, none.log.notices], [[], [FR.t('at.merged.none')]]);
  assert.ok(!setup().batch.items([A, B]).some(each => each !== '-' && each.label === label), 'sans la porte de l\'atelier, rien n\'est offert');
  assert.ok(!setup({ atelier: true, choice: true }).batch.items([A, B]).some(each => each !== '-' && each.label === label));
  const reading = setup({ atelier: true, view: 'pj' });
  assert.equal(reading.batch.items([A, B]).find(each => each !== '-' && each.label === label).greyed, false, 'lire ne change rien : permis dans une vue qui se lit seulement');
});

test('le menu du choix propose « Télécharger en ZIP (n) » : les lignes (fichiers et dossiers) partent au contrôle du ZIP ; permis dans les pièces jointes de Grist, grisé dans « Partagés avec moi », absent sans le contrôle', () => {
  const calls = [];
  const downloads = {
    rootsOf: (keys, fileFor) => keys.map(key => (key.startsWith('dir:') ? { folder: key.slice(4) } : { file: fileFor(key) })),
    item: ({ roots, label, choice }) => ({ label, icon: 'download', greyed: choice, run: () => calls.push(['run', roots.map(root => root.folder ?? root.file.key), choice]) }),
  };
  const label = FR.t('multi.counted', { label: FR.t('zip.menu.choice'), n: 2 });
  const find = batch => batch.items([A, 'dir:Compta']).find(each => each !== '-' && each.label === label);
  const { batch } = setup({ downloads });
  const item = find(batch);
  assert.ok(item, 'l\'article est là, avec son nombre');
  assert.equal(item.greyed, false);
  item.run();
  assert.deepEqual(calls, [['run', [A, 'Compta'], false]], 'le fichier et le dossier, dans l\'ordre des lignes');
  assert.equal(find(setup({ downloads, view: 'pj' }).batch).greyed, false, 'lire ne change rien : permis dans les pièces jointes de Grist');
  const shared = setup({ downloads, view: 'shared' });
  const grey = find(shared.batch);
  assert.equal(grey.greyed, true);
  grey.run();
  assert.deepEqual([calls.length, shared.log.notices], [1, [FR.t('multi.viewOne')]], 'le clic dit pourquoi et ne télécharge rien');
  assert.equal(find(setup({ downloads, choice: true }).batch).greyed, true, 'pendant un choix de fichier pour une app : le contrôle le grise');
  assert.ok(!find(setup().batch), 'sans le contrôle (essais de l\'explorateur seul), rien n\'est offert');
});
