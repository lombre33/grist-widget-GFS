// Le geste « Suivre » / « Ne plus suivre » (js/explorer/watch-gestures.js) : une ligne de rangement sous l'app `gfs-watch`, l'état du jour posé sans rien annoncer du
// passé, la pile d'annulation, et les cas où l'article est grisé (un raccourci, un fichier reçu, un lecteur, des notifications absentes).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { WatchGestures } from '../js/explorer/watch-gestures.js';
import { WATCH_APP, readWatched } from '../js/files/watching.js';
import { UndoStack } from '../js/files/undo-stack.js';
import { createI18n } from '../js/i18n/i18n.js';

const { t } = createI18n('fr');
const ME = 'moi@exemple.org';
const file = (extra = {}) => ({ key: 'pp:1', app: 'pp', id: 1, name: 'Contrat', ts: 500, by: 'bob@exemple.org', watched: false, ...extra });
const tableOf = rows => ({ id: rows.map((row, i) => i + 1), ...Object.fromEntries(['User', 'App', 'File', 'Folder', 'Value', 'Favorite'].map(column => [column, rows.map(row => row[column])])) });

function harness({ block = null, ready = true, identity = ME, comments = null } = {}) {
  const log = { notices: [], refreshes: [] };
  const rows = [];
  const rangement = {
    get identity() { return identity; },
    writeWatch: async make => {
      const actions = make({ data: tableOf(rows), tableId: 'GFS_Filing', identity });
      if (!identity || !actions.length) return false;
      for (const [kind, , id, values] of actions) {
        if (kind === 'AddRecord') rows.push({ ...values });
        if (kind === 'UpdateRecord') Object.assign(rows[id - 1], values);
        if (kind === 'RemoveRecord') rows.splice(id - 1, 1);
      }
      return true;
    },
  };
  const undoStack = new UndoStack({ t, notice: text => log.notices.push(text) });
  let queue = Promise.resolve();
  const gestures = new WatchGestures({ rangement, t, notice: text => log.notices.push(text), writeBlock: () => block, ready: () => ready, comments: comments || (() => null),
    queue: task => { queue = queue.then(task); return queue; }, undoStack, refresh: async opts => { log.refreshes.push(opts); } });
  return { gestures, log, rows, undoStack };
}

test('suivre : une ligne `gfs-watch` à la personne, avec l\'état du jour (rien du passé n\'est annoncé), et la phrase dit que la cloche annonce la suite', async () => {
  const { gestures, log, rows } = harness({ comments: () => [{ id: 3, by: 'ana@exemple.org', ts: 1, text: 'a' }, { id: 9, by: 'ana@exemple.org', ts: 2, text: 'b' }] });
  assert.equal(await gestures.toggle(file({ proposals: 2 })), true);
  assert.equal(rows.length, 1);
  assert.deepEqual([rows[0].User, rows[0].App, rows[0].File], [ME, WATCH_APP, 'pp:1']);
  assert.deepEqual(JSON.parse(rows[0].Value), { at: 500, by: 'bob@exemple.org', c: 9, p: 2 });
  assert.deepEqual(log.refreshes, [{ quiet: true }]);
  assert.deepEqual(log.notices, [t('wa.done', { name: 'Contrat' })]);
  assert.equal(readWatched(tableOf(rows), ME).get('pp:1').state.c, 9);
});

test('ne plus suivre : la ligne s\'efface, et la phrase le dit', async () => {
  const { gestures, log, rows } = harness();
  await gestures.toggle(file());
  assert.equal(await gestures.toggle(file({ watched: true })), true);
  assert.equal(rows.length, 0);
  assert.equal(log.notices.at(-1), t('wa.doneOff', { name: 'Contrat' }));
});

test('suivre deux fois de suite ne double pas la ligne', async () => {
  const { gestures, rows } = harness();
  await gestures.toggle(file());
  await gestures.toggle(file());
  assert.equal(rows.length, 1, 'la ligne qui existe est mise à jour, jamais doublée');
});

test('annuler et rétablir : Ctrl+Z défait le geste et dit « Annulé », Ctrl+Y le rejoue', async () => {
  const { gestures, log, rows, undoStack } = harness();
  await gestures.toggle(file());
  assert.equal(rows.length, 1);
  await undoStack.undo();
  assert.equal(rows.length, 0);
  assert.equal(log.notices.at(-1), t('undo.watchOn', { name: 'Contrat' }));
  await undoStack.redo();
  assert.equal(rows.length, 1);
  assert.equal(log.notices.at(-1), t('redo.watchOn', { name: 'Contrat' }));
});

test('grisé, jamais masqué : un raccourci, un fichier reçu, un lecteur et un document sans notifications disent pourquoi, sans rien écrire', async () => {
  const plain = harness();
  assert.equal(plain.gestures.whyNot(file({ shortcut: { state: 'ok' } })), t('wa.why.shortcut'));
  assert.equal(plain.gestures.whyNot(file({ received: { state: 'accepted' } })), t('wa.why.received'));
  assert.equal(plain.gestures.whyNot(file()), null);
  const locked = harness({ block: t('mod.readonly') });
  assert.equal(locked.gestures.whyNot(file()), t('mod.readonly'));
  assert.equal(await locked.gestures.toggle(file()), false);
  assert.deepEqual([locked.rows.length, locked.log.notices], [0, [t('mod.readonly')]]);
  const noTable = harness({ ready: false });
  assert.equal(noTable.gestures.whyNot(file()), t('wa.why.noTable'));
  assert.equal(noTable.gestures.whyNot(file({ watched: true })), null, 'ne plus suivre n\'a pas besoin de la table des notifications');
  assert.equal(await noTable.gestures.toggle(file()), false);
  assert.equal(noTable.rows.length, 0);
});

test('sans adresse connue : rien ne s\'écrit, la phrase le dit', async () => {
  const { gestures, log, rows } = harness({ identity: '' });
  assert.equal(await gestures.toggle(file()), false);
  assert.deepEqual([rows.length, log.notices], [0, [t('wa.noAddress')]]);
});
