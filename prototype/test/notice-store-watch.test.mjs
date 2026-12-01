// Suivre un fichier, dans le magasin des notifications (js/sharing/notice-store.js, contrats 11.18) : les nouveautés d'un fichier suivi s'écrivent d'abord dans la
// table de notifications de la personne, ce qu'elle en sait s'écrit ensuite dans sa ligne de rangement, et rien ne s'annonce deux fois. Un document de doublure :
// ce que Grist dit de la table et ce qu'on lui écrit. Le vrai Grist se mesure au banc (labo, n13).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { NoticeStore, noticeInput } from '../js/sharing/notice-store.js';
import { NOTICES_TABLE } from '../js/sharing/notice-model.js';
import { stateValue } from '../js/files/watching.js';

const ME = 'moi@exemple.org';
const FILING = 'GFS_Filing';

// `refuseMark` : Grist refuse l'écriture du rangement (ce que la personne sait) ; `canWrite` faux : un lecteur.
function bench({ canWrite = true, refuseMark = false } = {}) {
  const data = { id: [], Recipient: [], Type: [], Target: [], By: [], Key: [], When: [], Read: [] };
  const calls = [];
  const doc = {
    fetchTable: async () => structuredClone(data),
    applyUserActions: async actions => {
      calls.push(actions);
      const [kind, table, , cols] = actions[0];
      if (table === FILING && refuseMark) throw new Error('refusé par Grist');
      if (kind === 'BulkAddRecord') cols.Key.forEach((_, at) => {
        data.id.push(data.id.length + 1);
        for (const name of ['Recipient', 'Type', 'Target', 'By', 'Key']) data[name].push(cols[name][at]);
        data.When.push(1700000000 + data.id.length);
        data.Read.push(false);
      });
    },
  };
  const store = new NoticeStore({ doc, identity: () => ME, canWrite: () => canWrite, owner: async () => false, storage: async () => null, onChange() {} });
  const file = (extra = {}) => ({ key: 'pp:1', name: 'Contrat', ts: 1000, by: 'bob@exemple.org', ...extra });
  const known = { at: 1000, by: 'bob@exemple.org', c: 0, p: 0 };
  const read = (files, state = known, extra = {}) => noticeInput({ files, spaces: null, notices: { shares: [], data: structuredClone(data), table: NOTICES_TABLE },
    watched: new Map(state ? [['pp:1', { row: 7, state }]] : []), gfsTable: FILING, ...extra });
  const writes = kind => calls.filter(actions => actions[0][0] === kind || actions[0][1] === kind);
  return { store, calls, data, file, known, read, writes };
}

test('un fichier suivi que quelqu\'un d\'autre a modifié : la ligne s\'écrit d\'abord, ce que la personne en sait ensuite, et la cloche la dit', async () => {
  const b = bench();
  await b.store.update(b.read([b.file({ ts: 2000 })]));
  assert.deepEqual(b.calls.map(actions => [actions[0][0], actions[0][1]]), [['BulkAddRecord', NOTICES_TABLE], ['UpdateRecord', FILING]],
    'les lignes d\'abord : si l\'écriture du savoir échoue, rien ne se perd');
  const [add] = b.calls[0];
  assert.deepEqual([add[3].Recipient, add[3].Type, add[3].Target, add[3].By], [[ME], ['modifie'], ['pp:1'], ['bob@exemple.org']]);
  assert.deepEqual(b.calls[1][0].slice(0, 3), ['UpdateRecord', FILING, 7]);
  assert.equal(b.calls[1][0][3].Value, stateValue({ at: 2000, by: 'bob@exemple.org', c: 0, p: 0 }));
  assert.equal(b.store.state.unread, 1);
  assert.deepEqual([b.store.state.items[0].type, b.store.state.items[0].nom], ['modifie', 'Contrat']);
});

test('le passage suivant ne dit plus rien : la ligne et le savoir sont posés, rien ne se double', async () => {
  const b = bench();
  await b.store.update(b.read([b.file({ ts: 2000 })]));
  const count = b.calls.length;
  await b.store.update(b.read([b.file({ ts: 2000 })], { at: 2000, by: 'bob@exemple.org', c: 0, p: 0 }));
  assert.equal(b.calls.length, count, 'aucune écriture de plus');
  assert.equal(b.store.state.items.length, 1);
});

test('si ce que la personne sait ne s\'écrit pas, le passage suivant refait le même constat sans doubler la ligne', async () => {
  const b = bench({ refuseMark: true });
  await b.store.update(b.read([b.file({ ts: 2000 })]));
  assert.equal(b.writes('BulkAddRecord').length, 1);
  await b.store.update(b.read([b.file({ ts: 2000 })]));
  assert.equal(b.writes('BulkAddRecord').length, 1, 'la clé existe déjà : la ligne ne s\'écrit qu\'une fois');
  assert.equal(b.writes(FILING).length, 2, 'le savoir est réessayé');
  assert.equal(b.data.id.length, 1);
});

test('les enregistrements d\'une même personne dans le même quart d\'heure ne font qu\'une ligne ; une autre personne en fait une autre', async () => {
  const b = bench();
  await b.store.update(b.read([b.file({ ts: 2000 })]));
  await b.store.update(b.read([b.file({ ts: 2300 })], { at: 2000, by: 'bob@exemple.org', c: 0, p: 0 }));
  assert.equal(b.data.id.length, 1, 'la même clé : bob, le même quart d\'heure');
  await b.store.update(b.read([b.file({ ts: 2400, by: 'ana@exemple.org' })], { at: 2300, by: 'bob@exemple.org', c: 0, p: 0 }));
  assert.equal(b.data.id.length, 2);
});

test('les modifications de la personne elle-même ne s\'annoncent pas, mais son savoir avance', async () => {
  const b = bench();
  await b.store.update(b.read([b.file({ ts: 2000, by: 'Moi <moi@exemple.org>' })]));
  assert.equal(b.writes('BulkAddRecord').length, 0);
  assert.equal(b.writes(FILING).length, 1);
  assert.equal(b.store.state.items.length, 0);
});

test('un fichier qu\'on vient de suivre sans savoir : l\'état du jour se pose, rien du passé ne s\'annonce', async () => {
  const b = bench();
  await b.store.update(b.read([b.file({ ts: 2000 })], null));
  assert.equal(b.calls.length, 0, 'pas suivi : rien');
  const unknown = noticeInput({ files: [b.file({ ts: 2000 })], spaces: null, notices: { shares: [], data: structuredClone(b.data), table: NOTICES_TABLE },
    watched: new Map([['pp:1', { row: 7, state: null }]]), gfsTable: FILING });
  await b.store.update(unknown);
  assert.deepEqual(b.calls.map(actions => actions[0][0]), ['UpdateRecord'], 'seul le savoir s\'écrit');
  assert.equal(b.store.state.items.length, 0);
});

test('un lecteur du document n\'écrit rien et ne reçoit pas de nouveauté de suivi', async () => {
  const b = bench({ canWrite: false });
  await b.store.update(b.read([b.file({ ts: 2000 })]));
  assert.equal(b.calls.length, 0);
  assert.equal(b.store.state.items.length, 0);
});

test('un commentaire qui cite la personne l\'avertit même sans suivre le fichier, un commentaire sans citation non', async () => {
  const b = bench();
  const now = Math.floor(Date.now() / 1000);
  const comments = new Map([['pp:1', [
    { id: 1, by: 'ana@exemple.org', ts: now - 60, text: `Voyez avec @[Moi](${ME})` },
    { id: 2, by: 'ana@exemple.org', ts: now - 30, text: 'Rien à voir' },
  ]]]);
  await b.store.update(b.read([b.file()], null, { comments }));
  assert.equal(b.writes('BulkAddRecord').length, 1);
  assert.equal(b.data.Type[0], 'mention');
  assert.equal(b.data.Key[0], 'mention|pp:1|1');
  assert.equal(b.store.state.items[0].type, 'mention');
});

test('le magasin dit s\'il est prêt à suivre : la table de notifications existe et Grist ne l\'a pas refusée', async () => {
  const b = bench();
  assert.equal(b.store.ready, false, 'avant la première lecture');
  await b.store.update(b.read([b.file()]));
  assert.equal(b.store.ready, true);
  const none = noticeInput({ files: [], spaces: null, notices: { shares: [], data: null, table: null }, watched: new Map(), gfsTable: FILING });
  await b.store.update(none);
  assert.equal(b.store.ready, false, 'sans la table, suivre n\'annoncerait rien');
  assert.equal(b.store.commentsOf({ key: 'pp:1' }), null, 'sans table de commentaires lue : rien');
});

test('les commentaires lus d\'un fichier sont rendus à qui se met à le suivre', async () => {
  const b = bench();
  const comments = new Map([['pp:1', [{ id: 4, by: 'ana@exemple.org', ts: 1, text: 'Bonjour' }]]]);
  await b.store.update(b.read([b.file()], b.known, { comments }));
  assert.deepEqual(b.store.commentsOf({ key: 'pp:1' }).map(row => row.id), [4]);
  assert.deepEqual(b.store.commentsOf({ key: 'pp:2' }), [], 'un fichier sans commentaire : une liste vide, pas null');
});
