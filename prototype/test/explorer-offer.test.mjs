// « Jamais d'impasse » (04/12, docs/impasses.md) pour dupliquer, mettre à la corbeille et copier un fichier que seule son app sait traiter : la phrase « ouvrez le
// fichier dans son app » devient une question avec son bouton (js/explorer/explorer-offer.js). Sans l'option `offerOpen` (l'explorateur monté seul), la phrase
// reste un avis. Le bouton à la vraie souris se mesure dans un vrai Grist (labo/run-impasses-gfs.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { offerOpen, offerWhenWaiting } from '../js/explorer/explorer-offer.js';
import { Clipboard } from '../js/explorer/explorer-clipboard.js';
import { Removal } from '../js/explorer/explorer-removal.js';
import { rowItems } from '../js/explorer/explorer-menus.js';
import { createI18n } from '../js/i18n/i18n.js';

const { t } = createI18n('fr');
const FILE = { key: 'publipostage:7', name: 'Convocation', app: 'publipostage', pinned: false };
const OPEN_COPY = t('copy.openApp', { app: 'App publipostage' });
const OPEN_TRASH = t('trash.openApp', { app: 'App publipostage' });

test('offerOpen : le bouton quand le contrôleur le donne, l\'avis sinon', () => {
  const offered = []; const notices = [];
  offerOpen({ offerOpen: (file, text) => offered.push([file.key, text]), notice: text => notices.push(text) }, FILE, 'ouvrez');
  assert.deepEqual([offered, notices], [[[FILE.key, 'ouvrez']], []]);
  offerOpen({ notice: text => notices.push(text) }, FILE, 'ouvrez');
  assert.deepEqual(notices, ['ouvrez']);
});

test('offerWhenWaiting : seulement quand l\'app doit être ouverte (la phrase du geste est celle qu\'on offre) ; une autre raison reste au geste', () => {
  const offered = [];
  const opts = { offerOpen: (file, text) => offered.push(text), notice: () => assert.fail('pas d\'avis') };
  assert.equal(offerWhenWaiting(opts, FILE, { appLockOf: () => ({ text: 'à ouvrir' }) }, 'à ouvrir'), true);
  assert.deepEqual(offered, ['à ouvrir']);
  assert.equal(offerWhenWaiting(opts, FILE, { appLockOf: () => ({ text: 'document en lecture' }) }, 'à ouvrir'), false, 'une autre raison : rien n\'est offert');
  assert.equal(offerWhenWaiting(opts, FILE, { appLockOf: () => null }, 'à ouvrir'), false);
  assert.equal(offerWhenWaiting(opts, FILE, {}, 'à ouvrir'), false, 'un gardien sans verrou');
  assert.equal(offered.length, 1);
});

function board({ handles = true, lock = null, withOffer = true } = {}) {
  const log = { notices: [], offered: [], copies: [], moved: [] };
  const opts = { t, notice: text => log.notices.push(text), appName: id => `App ${id}`, file: key => (key === FILE.key ? FILE : undefined),
    where: () => ({ view: 'folder', path: '' }), reveal: () => {}, filing: {},
    copying: { handles: () => handles, appLockOf: () => lock, copy: async () => { log.copies.push('copy'); return { key: 'publipostage:8', name: 'x' }; } } };
  if (withOffer) opts.offerOpen = (file, text) => log.offered.push([file.key, text]);
  return { opts, log };
}

test('Ctrl+D sur un fichier que seule son app sait copier : la question « Ouvrir le fichier », jamais la copie', async () => {
  const { opts, log } = board({ handles: false });
  await new Clipboard(opts).take(FILE.key, 'duplicate');
  assert.deepEqual([log.offered, log.notices, log.copies], [[[FILE.key, t('ex.notice.appOnly', { app: 'App publipostage' })]], [], []]);
});

test('Ctrl+D quand l\'app doit être ouverte : la question avec la phrase du geste ; en lecture, la copie dit sa raison elle-même', async () => {
  const waiting = board({ lock: { text: OPEN_COPY } });
  await new Clipboard(waiting.opts).take(FILE.key, 'duplicate');
  assert.deepEqual([waiting.log.offered, waiting.log.copies], [[[FILE.key, OPEN_COPY]], []]);
  const readonly = board({ lock: { text: 'ce document est en lecture' } });
  await new Clipboard(readonly.opts).take(FILE.key, 'duplicate');
  assert.deepEqual([readonly.log.offered, readonly.log.copies], [[], ['copy']]);
});

test('sans `offerOpen`, la phrase reste un avis (l\'explorateur monté seul)', () => {
  const { opts, log } = board({ handles: false, withOffer: false });
  new Clipboard(opts).take(FILE.key, 'copy');
  assert.deepEqual(log.notices, [t('ex.notice.appOnly', { app: 'App publipostage' })]);
});

function removal({ handles = true, lock = null, withOffer = true } = {}) {
  const log = { notices: [], offered: [], moved: [] };
  const opts = { i18n: { t }, notice: text => log.notices.push(text), appName: id => `App ${id}`, shortcuts: {} };
  if (withOffer) opts.offerOpen = (file, text) => log.offered.push([file.key, text]);
  const bin = { handles: () => handles, appLockOf: () => lock, move: async file => { log.moved.push(file.key); return true; } };
  const x = { opts: () => opts, view: () => 'folder', choice: () => false, files: () => [FILE], trashed: () => [], bin: () => bin, keys: () => [FILE.key], isOpen: () => true, select: () => {} };
  return { removal: new Removal(x), log };
}

test('Suppr sur un fichier que seule son app sait fermer : la question, jamais la corbeille ; l\'app à ouvrir de même ; sans le contrôleur, l\'avis', async () => {
  const unknown = removal({ handles: false });
  await unknown.removal.trash(FILE.key);
  assert.deepEqual([unknown.log.offered, unknown.log.moved], [[[FILE.key, t('trash.appOnly', { app: 'App publipostage' })]], []]);
  const waiting = removal({ lock: { text: OPEN_TRASH } });
  await waiting.removal.trash(FILE.key);
  assert.deepEqual([waiting.log.offered, waiting.log.moved], [[[FILE.key, OPEN_TRASH]], []]);
  const alone = removal({ handles: false, withOffer: false });
  await alone.removal.trash(FILE.key);
  assert.deepEqual(alone.log.notices, [t('trash.appOnly', { app: 'App publipostage' })]);
  const free = removal();
  await free.removal.trash(FILE.key);
  assert.deepEqual([free.log.offered, free.log.moved], [[], [FILE.key]], 'une app qui n\'attend rien : le fichier part à la corbeille');
});

// Le menu d'une ligne : l'article grisé propose la question quand c'est l'app qui manque ; une autre raison reste un avis.
function menu({ bin, copying, offer = true }) {
  const calls = []; const notices = []; const offered = [];
  const x = { t, calls, notices, view: 'folder', choice: false, rows: [], shown: [FILE],
    opts: { notice: text => notices.push(text), appName: id => `App ${id}`, filing: {}, sharing: { whyNot: () => null, open() {} }, ...(offer ? { offerOpen: (file, text) => offered.push([file.key, text]) } : {}) },
    kept: { has: () => false, extras: () => [] }, bin, copying, shared: { menu: () => null }, openAs: () => ({ label: t('ex.open'), icon: 'open', greyed: false }), act: {} };
  return { x, notices, offered };
}
const byLabel = (items, label) => items.find(entry => entry !== '-' && entry.label === label);

test('menu d\'une ligne : « Dupliquer » et « Mettre à la corbeille » grisés parce que l\'app doit s\'ouvrir proposent « Ouvrir le fichier » au clic', () => {
  const m = menu({ bin: { handles: () => true, appLockOf: () => ({ text: OPEN_TRASH }) }, copying: { handles: () => true, appLockOf: () => ({ text: OPEN_COPY }) } });
  const items = rowItems(m.x, FILE.key);
  for (const label of [t('ex.duplicate'), t('trash.move')]) { assert.equal(byLabel(items, label).greyed, true); byLabel(items, label).run(); }
  assert.deepEqual(m.offered, [[FILE.key, OPEN_COPY], [FILE.key, OPEN_TRASH]]);
  assert.deepEqual(m.notices, []);
});

test('menu d\'une ligne : aucun gardien (« seule l\'app sait ») propose aussi le bouton ; une autre raison de grisé (lecture, accès partiel) reste un avis', () => {
  const unknown = menu({ bin: { handles: () => false }, copying: { handles: () => false } });
  const items = rowItems(unknown.x, FILE.key);
  byLabel(items, t('trash.move')).run(); byLabel(items, t('ex.duplicate')).run();
  assert.deepEqual(unknown.offered.map(entry => entry[1]), [t('trash.appOnly', { app: 'App publipostage' }), t('ex.notice.appOnly', { app: 'App publipostage' })]);
  const reading = menu({ bin: { handles: () => true, appLockOf: () => ({ text: 'ce document est en lecture' }) }, copying: { handles: () => true, appLockOf: () => ({ text: 'ce document est en lecture' }) } });
  const rows = rowItems(reading.x, FILE.key);
  byLabel(rows, t('trash.move')).run(); byLabel(rows, t('ex.duplicate')).run();
  assert.deepEqual([reading.offered, reading.notices], [[], ['ce document est en lecture', 'ce document est en lecture']]);
  const choosing = menu({ bin: { handles: () => true }, copying: { handles: () => true } });
  choosing.x.choice = true;
  const picked = rowItems(choosing.x, FILE.key);
  byLabel(picked, t('trash.move')).run();
  assert.deepEqual([choosing.offered, choosing.notices], [[], [t('ex.choose.newOff')]], 'pendant un choix : la phrase du choix, pas de question');
});

test('menu d\'une ligne sans `offerOpen` : le clic dit la phrase, comme avant', () => {
  const m = menu({ bin: { handles: () => false }, copying: { handles: () => true }, offer: false });
  byLabel(rowItems(m.x, FILE.key), t('trash.move')).run();
  assert.deepEqual(m.notices, [t('trash.appOnly', { app: 'App publipostage' })]);
});
