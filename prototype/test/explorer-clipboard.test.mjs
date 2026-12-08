// Le presse-papiers de l'explorateur (js/explorer/explorer-clipboard.js) : copier, couper, coller. La copie (js/files/copying.js) et le rangement (js/explorer/filing.js) sont des doublures ; ce que le vrai explorateur en fait,
// à la vraie touche, se mesure sous Firefox (test/interfaces-firefox.test.mjs) et dans un vrai Grist (labo/run-copie.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { Clipboard } from '../js/explorer/explorer-clipboard.js';
import { FR, EN } from './kept-setup.mjs';

const file = (id, name = `Fichier ${id}`, app = 'gfs-fichiers') => ({ key: `${app}:${id}`, app, id, name });

function setup({ files = [file('aa', 'Facture.pdf'), file('bb', 'Devis.pdf'), file('cc', 'Convocation', 'publipostage')], where = { view: 'folder', path: 'Factures' }, i18n = FR, copyable = ['gfs-fichiers'], filing = {}, copy = null, extra = {} } = {}) {
  const log = { notices: [], copies: [], moves: [], revealed: [] };
  const place = { ...where };
  const clipboard = new Clipboard({
    t: i18n.t, notice: text => log.notices.push(text), appName: id => (id === 'publipostage' ? 'Publipostage+' : id), file: key => files.find(item => item.key === key), where: () => place,
    reveal: key => log.revealed.push(key), ...extra,
    copying: {
      handles: item => copyable.includes(item.app),
      copy: copy || (async (item, folder) => { log.copies.push([item.key, folder]); return { key: `${item.app}:neuf`, name: `${item.name} (1)` }; }),
    },
    filing: {
      moveFileTo: async (item, folder) => { log.moves.push(['file', item.key, folder]); return 'moved'; },
      moveFolderTo: async (path, folder) => { log.moves.push(['folder', path, folder]); return 'moved'; },
      ...filing,
    },
  });
  return { clipboard, log, place };
}

test('copier un fichier : la phrase dit comment le coller ; rien n\'est écrit', () => {
  const { clipboard, log } = setup();
  clipboard.take('gfs-fichiers:aa', 'copy');
  assert.deepEqual(clipboard.held, { mode: 'copy', key: 'gfs-fichiers:aa', name: 'Facture.pdf' });
  assert.deepEqual(log.notices, [FR.t('clip.copied', { name: 'Facture.pdf' })]);
  assert.deepEqual([log.copies, log.moves], [[], []]);
});

test('coller une copie : le fichier est copié dans le dossier ouvert, la nouvelle ligne prend le clavier, et la copie peut se coller encore', async () => {
  const { clipboard, log } = setup();
  clipboard.take('gfs-fichiers:aa', 'copy');
  await clipboard.paste();
  await clipboard.paste();
  assert.deepEqual(log.copies, [['gfs-fichiers:aa', 'Factures'], ['gfs-fichiers:aa', 'Factures']]);
  assert.deepEqual(log.revealed, ['gfs-fichiers:neuf', 'gfs-fichiers:neuf']);
  assert.equal(clipboard.held.key, 'gfs-fichiers:aa', 'une copie reste à coller');
});

test('coller dans un autre dossier : la copie y va, à la racine aussi (« Moi » : le chemin vide)', async () => {
  const { clipboard, log, place } = setup();
  clipboard.take('gfs-fichiers:aa', 'copy');
  place.path = 'Autre/Dossier';
  await clipboard.paste();
  place.path = '';
  await clipboard.paste();
  assert.deepEqual(log.copies.map(copy => copy[1]), ['Autre/Dossier', '']);
});

test('couper puis coller : le fichier est déplacé dans le dossier ouvert (rien n\'est dupliqué) et n\'est plus à coller ; la phrase dit où', async () => {
  const { clipboard, log, place } = setup();
  clipboard.take('publipostage:cc', 'cut');
  assert.deepEqual(log.notices, [FR.t('clip.cut', { name: 'Convocation' })]);
  place.path = '';
  await clipboard.paste();
  assert.deepEqual(log.moves, [['file', 'publipostage:cc', '']]);
  assert.deepEqual(log.copies, []);
  assert.equal(log.notices.at(-1), FR.t('clip.moved', { name: 'Convocation', folder: FR.t('ex.me') }), 'la racine se dit « Moi »');
  assert.deepEqual(log.revealed, ['publipostage:cc']);
  assert.equal(clipboard.held, null);
  await clipboard.paste();
  assert.equal(log.notices.at(-1), FR.t('clip.empty'));
  assert.equal(log.moves.length, 1);
});

test('couper n\'est pas copier : un fichier qu\'aucun gardien ne copie se coupe quand même (le déplacer est le rangement de GFS), mais ne se copie pas : la phrase dit où le faire', () => {
  const { clipboard, log } = setup({ copyable: [] });
  clipboard.take('publipostage:cc', 'copy');
  assert.equal(clipboard.held, null);
  assert.deepEqual(log.notices, [FR.t('ex.notice.appOnly', { app: 'Publipostage+' })]);
  clipboard.take('publipostage:cc', 'cut');
  assert.equal(clipboard.held.mode, 'cut');
});

test('copier un dossier : la phrase dit de le couper ; couper puis coller un dossier le déplace avec son nom, et la ligne du dossier prend le clavier', async () => {
  const { clipboard, log, place } = setup();
  clipboard.take('dir:A/B', 'copy');
  assert.deepEqual([clipboard.held, log.notices], [null, [FR.t('clip.folderCopy')]]);
  clipboard.take('dir:A/B', 'cut');
  assert.deepEqual(clipboard.held, { mode: 'cut', key: 'dir:A/B', name: 'B' });
  place.path = 'X';
  await clipboard.paste();
  assert.deepEqual(log.moves, [['folder', 'A/B', 'X']]);
  assert.deepEqual(log.revealed, ['dir:X/B']);
  place.path = '';
  clipboard.take('dir:A/B', 'cut');
  await clipboard.paste();
  assert.deepEqual(log.revealed.at(-1), 'dir:B', 'à la racine, le dossier s\'appelle « B »');
});

test('un dossier ne va pas dans lui-même, ni chez lui : la phrase le dit, et ce qui est coupé reste à coller (la personne peut aller ailleurs)', async () => {
  const filing = { moveFolderTo: async (path, folder) => (folder === 'A/B' ? 'inside' : 'same') };
  const { clipboard, log, place } = setup({ filing });
  clipboard.take('dir:A/B', 'cut');
  place.path = 'A/B/C';
  await clipboard.paste();
  assert.equal(log.notices.at(-1), FR.t('clip.same', { name: 'B' }));
  place.path = 'A/B';
  await clipboard.paste();
  assert.equal(log.notices.at(-1), FR.t('clip.folderInto'));
  assert.notEqual(clipboard.held, null);
  assert.deepEqual(log.revealed, []);
});

test('coller un fichier coupé dans son dossier : « déjà dans ce dossier », sans rien écrire, et il reste à coller ; une écriture qui échoue ne dit rien de plus (le rangement l\'a dit)', async () => {
  const same = setup({ filing: { moveFileTo: async () => 'same' } });
  same.clipboard.take('gfs-fichiers:aa', 'cut');
  await same.clipboard.paste();
  assert.equal(same.log.notices.at(-1), FR.t('clip.same', { name: 'Facture.pdf' }));
  assert.notEqual(same.clipboard.held, null);
  const failed = setup({ filing: { moveFileTo: async () => undefined } });
  failed.clipboard.take('gfs-fichiers:aa', 'cut');
  const before = failed.log.notices.length;
  await failed.clipboard.paste();
  assert.equal(failed.log.notices.length, before, 'pas de phrase de plus : le rangement a dit pourquoi');
  assert.notEqual(failed.clipboard.held, null);
});

test('coller hors d\'un dossier (Récents, Favoris, corbeille) : la phrase dit d\'ouvrir un dossier, rien n\'est fait ; sans rien de copié, elle le dit aussi', async () => {
  const { clipboard, log, place } = setup();
  await clipboard.paste();
  assert.equal(log.notices.at(-1), FR.t('clip.empty'));
  clipboard.take('gfs-fichiers:aa', 'copy');
  for (const view of ['recent', 'favorites', 'trash']) {
    place.view = view;
    await clipboard.paste();
    assert.equal(log.notices.at(-1), FR.t('clip.noFolder'), view);
  }
  assert.deepEqual([log.copies, log.moves], [[], []]);
});

test('à la corbeille, un fichier ne se copie ni ne se coupe : il se restaure d\'abord', () => {
  const { clipboard, log, place } = setup();
  place.view = 'trash';
  clipboard.take('gfs-fichiers:aa', 'copy');
  clipboard.take('gfs-fichiers:aa', 'cut');
  assert.deepEqual([clipboard.held, log.notices], [null, [FR.t('clip.inTrash'), FR.t('clip.inTrash')]]);
});

test('le fichier copié ou coupé a disparu (supprimé, ou mis à la corbeille entre-temps) : la phrase le dit, il n\'est plus à coller', async () => {
  const files = [file('aa', 'Facture.pdf')];
  const { clipboard, log } = setup({ files });
  clipboard.take('gfs-fichiers:aa', 'copy');
  files.length = 0;
  await clipboard.paste();
  assert.equal(log.notices.at(-1), FR.t('clip.gone', { name: 'Facture.pdf' }));
  assert.equal(clipboard.held, null);
  assert.deepEqual(log.copies, []);
});

test('une ligne qui n\'est plus dans la liste ne se copie pas ; un fichier sans nom est « (sans nom) » ; les phrases sont aussi en anglais', () => {
  const { clipboard, log } = setup({ files: [file('aa', '')], i18n: EN });
  clipboard.take('gfs-fichiers:zz', 'copy');
  assert.deepEqual(log.notices, []);
  clipboard.take('gfs-fichiers:aa', 'copy');
  assert.deepEqual(log.notices, [EN.t('clip.copied', { name: EN.t('ex.untitled') })]);
  assert.match(log.notices[0], /“\(untitled\)” is copied/);
});

test('une copie qui n\'aboutit pas (verrou, échec : js/files/copying.js l\'a dit) ne met rien au clavier', async () => {
  const { clipboard, log } = setup({ copy: async () => null });
  clipboard.take('gfs-fichiers:aa', 'copy');
  await clipboard.paste();
  assert.deepEqual(log.revealed, []);
});

test('l\'explorateur qui se ferme vide le presse-papiers : ce qui était à coller a pu changer pendant que la personne était dans une app', async () => {
  const { clipboard, log } = setup();
  clipboard.take('gfs-fichiers:aa', 'cut');
  clipboard.clear();
  assert.equal(clipboard.held, null);
  await clipboard.paste();
  assert.equal(log.notices.at(-1), FR.t('clip.empty'));
  assert.deepEqual(log.moves, []);
});

test('déposer une ligne sur un dossier (glisser-déposer) : le fichier ou le dossier est déplacé comme après un couper-coller, la phrase dit où, et ce qui est coupé reste coupé', async () => {
  const { clipboard, log } = setup();
  clipboard.take('gfs-fichiers:aa', 'cut');
  await clipboard.moveTo('publipostage:cc', 'Autre/Dossier');
  assert.deepEqual(log.moves, [['file', 'publipostage:cc', 'Autre/Dossier']]);
  assert.equal(log.notices.at(-1), FR.t('clip.moved', { name: 'Convocation', folder: 'Autre/Dossier' }));
  assert.equal(clipboard.held.key, 'gfs-fichiers:aa', 'le fichier coupé n\'a pas bougé : il est toujours à coller');
  await clipboard.moveTo('dir:Factures/2026', '');
  assert.deepEqual(log.moves.at(-1), ['folder', 'Factures/2026', '']);
  assert.equal(log.notices.at(-1), FR.t('clip.moved', { name: '2026', folder: FR.t('ex.me') }));
  assert.deepEqual(log.revealed, ['publipostage:cc', 'dir:2026'], 'la ligne déplacée prend le clavier quand la liste la montre');
});

test('déposer le fichier qui était coupé : il n\'est plus à coller ; un fichier qui n\'est plus dans la liste n\'est pas déplacé ; un dossier qui n\'existe plus le dit', async () => {
  const { clipboard, log } = setup({ filing: { moveFolderTo: async () => 'gone' } });
  clipboard.take('gfs-fichiers:aa', 'cut');
  await clipboard.moveTo('gfs-fichiers:aa', 'Autre');
  assert.equal(clipboard.held, null);
  const before = log.moves.length;
  await clipboard.moveTo('gfs-fichiers:parti', 'Autre');
  assert.equal(log.moves.length, before, 'rien n\'est écrit pour un fichier qu\'on ne trouve plus');
  await clipboard.moveTo('dir:Fantôme', 'Autre');
  assert.equal(log.notices.at(-1), FR.t('drag.gone', { name: 'Fantôme' }));
});

// Ctrl+D (12/11) : dupliquer d'un geste, sans presse-papiers.
test('Ctrl+D sur un fichier : la copie est rangée dans le dossier de l\'original (pas dans le dossier ouvert), prend le clavier, et ne touche pas au presse-papiers', async () => {
  const files = [{ ...file('aa', 'Facture.pdf'), folder: 'Factures/2026' }];
  const { clipboard, log, place } = setup({ files });
  place.path = 'Autre';
  clipboard.take('gfs-fichiers:aa', 'copy');
  await clipboard.take('gfs-fichiers:aa', 'duplicate');
  assert.deepEqual(log.copies, [['gfs-fichiers:aa', 'Factures/2026']]);
  assert.deepEqual(log.revealed, ['gfs-fichiers:neuf']);
  assert.deepEqual(clipboard.held, { mode: 'copy', key: 'gfs-fichiers:aa', name: 'Facture.pdf' }, 'ce qui était copié reste à coller');
  assert.deepEqual(log.notices, [FR.t('clip.copied', { name: 'Facture.pdf' })], 'la phrase de la copie est celle de js/files/copying.js, pas de GFS ici');
});

test('Ctrl+D à la racine ou depuis Récents : la copie va là où est l\'original ; le menu « Dupliquer » passe par le même chemin', async () => {
  const files = [{ ...file('aa', 'Facture.pdf'), folder: '' }, { ...file('cc', 'Convocation', 'publipostage'), folder: 'Formation' }];
  const { clipboard, log, place } = setup({ files, copyable: ['gfs-fichiers', 'publipostage'] });
  place.view = 'recent';
  await clipboard.take('gfs-fichiers:aa', 'duplicate');
  await clipboard.duplicate(files[1]);
  assert.deepEqual(log.copies, [['gfs-fichiers:aa', ''], ['publipostage:cc', 'Formation']]);
});

test('Ctrl+D sur un dossier, à la corbeille, ou sur un fichier que l\'app seule copie : la phrase dit pourquoi, rien n\'est copié', async () => {
  const { clipboard, log, place } = setup({ copyable: [] });
  await clipboard.take('dir:A/B', 'duplicate');
  assert.equal(log.notices.at(-1), FR.t('clip.folderCopy'));
  await clipboard.take('publipostage:cc', 'duplicate');
  assert.equal(log.notices.at(-1), FR.t('ex.notice.appOnly', { app: 'Publipostage+' }));
  place.view = 'trash';
  await clipboard.take('gfs-fichiers:aa', 'duplicate');
  assert.equal(log.notices.at(-1), FR.t('clip.inTrash'));
  assert.equal(log.notices.length, 3);
  assert.deepEqual([log.copies, log.revealed, clipboard.held], [[], [], null]);
});

test('Ctrl+D sur une ligne qui n\'est plus dans la liste : rien', async () => {
  const { clipboard, log } = setup();
  await clipboard.take('gfs-fichiers:zz', 'duplicate');
  assert.deepEqual([log.notices, log.copies], [[], []]);
});

test('deux Ctrl+D qui se suivent font deux copies l\'une après l\'autre : la seconde ne démarre que quand la première est rangée (sinon les deux prendraient le même nom)', async () => {
  const steps = [];
  let running = 0;
  const copy = async (item, folder) => {
    running += 1;
    steps.push(`début ${running}`);
    if (running > 1) steps.push('chevauchement');
    await new Promise(resolve => setTimeout(resolve, 20));
    running -= 1;
    steps.push('fin');
    return { key: `${item.app}:copie${steps.length}`, name: item.name };
  };
  const { clipboard, log } = setup({ copy });
  const first = clipboard.take('gfs-fichiers:aa', 'duplicate');
  const second = clipboard.take('gfs-fichiers:aa', 'duplicate');
  await Promise.all([first, second]);
  assert.deepEqual(steps.filter(step => step !== 'fin' && step !== 'début 1'), [], 'jamais deux copies en même temps');
  assert.equal(steps.filter(step => step === 'fin').length, 2);
  assert.equal(log.revealed.length, 2);
});

test('une copie qui échoue ne bloque pas les Ctrl+D suivants', async () => {
  let n = 0;
  const { clipboard, log } = setup({ copy: async item => { n += 1; if (n === 1) throw new Error('refus'); return { key: `${item.app}:neuf`, name: 'ok' }; } });
  await assert.rejects(clipboard.take('gfs-fichiers:aa', 'duplicate'), /refus/);
  await clipboard.take('gfs-fichiers:aa', 'duplicate');
  assert.deepEqual(log.revealed, ['gfs-fichiers:neuf']);
});

test('un raccourci (js/files/shortcuts.js) : Ctrl+C et Ctrl+D disent pourquoi il ne se copie pas, rien n\'est copié ni retenu ; Ctrl+X le coupe pour le changer de dossier', async () => {
  const link = { ...file('s1', 'Facture (lien)', 'gfs-shortcut'), shortcut: { target: 'gfs-fichiers:aa', state: 'ok' } };
  const { clipboard, log } = setup({ files: [link], copyable: ['gfs-shortcut'] });
  clipboard.take(link.key, 'copy');
  clipboard.take(link.key, 'duplicate');
  assert.deepEqual([log.notices, log.copies, clipboard.held], [[FR.t('sc.noCopy'), FR.t('sc.noCopy')], [], null]);
  clipboard.take(link.key, 'cut');
  await clipboard.paste();
  assert.deepEqual(log.moves, [['file', link.key, 'Factures']]);
});

// ---------- plusieurs lignes (demande du porteur, 08/12 : choisir plusieurs fichiers) ----------

// Une pile de doublure : `grouped` rend ce que fait son geste et compte combien de gestes de groupe ont été ouverts.
const stackOf = log => ({ grouped: async run => { log.groups = (log.groups || 0) + 1; return run(); } });

test('copier plusieurs lignes : ce qui se copie est retenu, un dossier ou un fichier que seule son app copie est dit à part ; couper retient aussi les dossiers', () => {
  const { clipboard, log } = setup();
  clipboard.takeMany(['gfs-fichiers:aa', 'gfs-fichiers:bb', 'publipostage:cc', 'dir:Factures'], 'copy');
  assert.deepEqual(clipboard.held, { mode: 'copy', key: 'gfs-fichiers:aa', keys: ['gfs-fichiers:aa', 'gfs-fichiers:bb'], name: '' });
  assert.deepEqual(log.notices, [`${FR.t('multi.copied', { n: 2 })} ${FR.t('multi.notCopied', { n: 2 })}`]);
  log.notices.length = 0;
  clipboard.takeMany(['gfs-fichiers:aa', 'publipostage:cc', 'dir:Factures'], 'cut');
  assert.deepEqual(clipboard.held.keys, ['gfs-fichiers:aa', 'publipostage:cc', 'dir:Factures']);
  assert.deepEqual(log.notices, [FR.t('multi.cut', { n: 3 })]);
});

test('rien de ce qui est choisi ne se copie : rien n\'est retenu et la phrase le dit ; à la corbeille, rien ne se copie ni ne se coupe', () => {
  const { clipboard, log } = setup();
  clipboard.takeMany(['publipostage:cc', 'dir:Factures'], 'copy');
  assert.equal(clipboard.held, null);
  assert.deepEqual(log.notices, [FR.t('multi.notCopied', { n: 2 })]);
  const bin = setup({ where: { view: 'trash', path: '' } });
  bin.clipboard.takeMany(['gfs-fichiers:aa', 'gfs-fichiers:bb'], 'cut');
  assert.equal(bin.clipboard.held, null);
  assert.deepEqual(bin.log.notices, [FR.t('clip.inTrash')]);
});

test('coller plusieurs copies : chaque fichier est copié dans le dossier ouvert, l\'un après l\'autre, en UN geste, et les copies prennent le choix', async () => {
  const log = {};
  const revealed = [];
  const { clipboard, log: seen } = setup({ extra: { undo: stackOf(log), revealMany: keys => revealed.push(keys) },
    copy: async (item, folder) => ({ key: `${item.key}-copie`, name: `${item.name} (1)`, folder }) });
  clipboard.takeMany(['gfs-fichiers:aa', 'gfs-fichiers:bb'], 'copy');
  seen.notices.length = 0;
  await clipboard.paste();
  assert.equal(log.groups, 1, 'un seul geste pour Ctrl+Z');
  assert.deepEqual(revealed, [['gfs-fichiers:aa-copie', 'gfs-fichiers:bb-copie']]);
  assert.deepEqual(seen.notices, [FR.t('multi.duplicated', { n: 2 })]);
  assert.notEqual(clipboard.held, null, 'une copie reste à coller');
});

test('dupliquer plusieurs fichiers : chacun est copié dans son dossier ; ceux qui ne se copient pas sont dits, un échec aussi', async () => {
  const calls = [];
  const { clipboard, log } = setup({ files: [{ ...file('aa'), folder: 'A' }, { ...file('bb'), folder: 'B' }],
    copy: async (item, folder) => { calls.push([item.key, folder]); return item.id === 'bb' ? null : { key: `${item.key}-copie` }; } });
  await clipboard.copyMany([{ ...file('aa'), folder: 'A' }, { ...file('bb'), folder: 'B' }], found => found.folder, 1);
  assert.deepEqual(calls, [['gfs-fichiers:aa', 'A'], ['gfs-fichiers:bb', 'B']]);
  assert.deepEqual(log.notices, [`${FR.t('multi.duplicated', { n: 1 })} ${FR.t('multi.failed', { n: 1 })} ${FR.t('multi.notCopied', { n: 1 })}`]);
});

test('couper plusieurs lignes puis coller : chacune va dans le dossier ouvert, en UN geste, et n\'est plus à coller ; un fichier qui ne bouge pas est dit', async () => {
  const log = {};
  const revealed = [];
  const { clipboard, log: seen } = setup({ extra: { undo: stackOf(log), revealMany: keys => revealed.push(keys) },
    files: [{ ...file('aa'), folder: '' }, { ...file('bb'), folder: 'Factures' }],
    filing: { moveFileTo: async item => (item.id === 'bb' ? 'same' : 'moved') } });
  clipboard.takeMany(['gfs-fichiers:aa', 'gfs-fichiers:bb', 'dir:Autre/Sous'], 'cut');
  seen.notices.length = 0;
  await clipboard.paste();
  assert.equal(log.groups, 1);
  assert.deepEqual(revealed, [['gfs-fichiers:aa', 'dir:Factures/Sous']], 'le dossier déplacé a sa nouvelle clé');
  assert.deepEqual(seen.notices, [`${FR.t('multi.moved', { n: 2, folder: 'Factures' })} ${FR.t('multi.notMoved', { n: 1 })}`]);
  assert.equal(clipboard.held, null, 'ce qui a été coupé part une fois collé');
});

test('déplacer un dossier avec des fichiers qui sont dedans : les fichiers ne sont pas déplacés une seconde fois, une ligne disparue reste en place', async () => {
  const moved = [];
  const inside = { ...file('aa'), folder: 'Contrats/2026' };
  const { clipboard, log } = setup({ files: [inside, { ...file('bb'), folder: 'Autre' }],
    filing: { moveFileTo: async (item, folder) => { moved.push(['file', item.key, folder]); return 'moved'; }, moveFolderTo: async (path, folder) => { moved.push(['folder', path, folder]); return 'moved'; } } });
  await clipboard.moveMany(['dir:Contrats', 'gfs-fichiers:aa', 'gfs-fichiers:bb', 'gfs-fichiers:absent'], 'Archives');
  assert.deepEqual(moved, [['folder', 'Contrats', 'Archives'], ['file', 'gfs-fichiers:bb', 'Archives']]);
  assert.deepEqual(log.notices, [`${FR.t('multi.moved', { n: 2, folder: 'Archives' })} ${FR.t('multi.notMoved', { n: 1 })}`]);
});

test('à la racine, la phrase d\'un déplacement nomme « Moi »', async () => {
  const { clipboard, log } = setup();
  await clipboard.moveMany(['gfs-fichiers:aa', 'gfs-fichiers:bb'], '');
  assert.deepEqual(log.notices, [FR.t('multi.moved', { n: 2, folder: FR.t('ex.me') })]);
});
