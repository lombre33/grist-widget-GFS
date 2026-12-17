// Supprimer et créer un espace sans laisser de droits derrière (audit du 15/12, chantier « droits » du 17/12 ; labo/run-espace-supprime.mjs mesure la même chose dans un vrai Grist) :
// « Supprimer l'espace » juge d'après les tables lues juste avant d'écrire, pas d'après l'état que la fenêtre a lu à son ouverture, et « Créer l'espace » retire en même temps les
// lignes de partage et de placement qui visent déjà sa clé. Le contrôleur est le vrai (js/sharing/manage-control.js), la table est un petit document qui change entre l'ouverture
// de la fenêtre et le geste.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { ManageControl } from '../js/sharing/manage-control.js';
import { aimedAtSpace, planSpaceAdd, planSpaceRemove } from '../js/sharing/sharing-model.js';
import { createI18n } from '../js/i18n/i18n.js';

const { t } = createI18n('fr');
const columns = rows => { const out = { id: rows.map(row => row.id) }; for (const key of new Set(rows.flatMap(row => Object.keys(row)))) if (key !== 'id') out[key] = rows.map(row => row[key]); return out; };
const plans = { close: { ok: true }, open: { ok: false, reason: 'none' }, shared: { ok: false }, 'remove-level': { ok: false }, sharing: { ok: false, reason: 'already' }, unsharing: { ok: true } };

// Un document : les trois tables, que le test change comme le ferait une autre personne ; `broken` : une table qui ne se lit plus.
function setup({ spaces = [], shares = [], places = [], name = 'Achats', broken = null } = {}) {
  const doc = { GFS_Spaces: spaces, GFS_Shares: shares, GFS_Placement: places, GFS_Groups: [] };
  const written = [];
  const control = new ManageControl({ t, fullAccess: () => true, writeBlock: () => null, container: null, inertTargets: () => [],
    reader: { owner: async () => true, raw: async () => ({ tables: [], columns: [] }) }, writer: { plansFrom: () => plans, plans: async () => plans },
    ask: async () => true, askName: async () => name, identity: () => 'Moi@x.fr',
    port: { doc: { fetchTable: async table => { if (table === broken) throw new Error('illisible'); return columns(doc[table]); },
      applyUserActions: async actions => { written.push(actions); } } } });
  return { doc, written, control };
}
const space = row => ({ id: row.id, key: row.Key, name: row.Name });

test('aimedAtSpace : l\'espace, ses dossiers et ses placements, pas ceux d\'un espace dont la clé commence pareil ni un dossier de « Moi »', () => {
  const shares = [{ id: 1, Target: 'espace:achats' }, { id: 2, Target: 'dossier:achats/Contrats/Sous' }, { id: 3, Target: 'espace:achats-2' }, { id: 4, Target: 'dossier:achats-2/X' },
    { id: 5, Target: 'dossier:moi:a@x.fr/achats' }, { id: 6, Target: '*' }, { id: 7, Target: 'essai:1' }];
  const places = [{ id: 10, Space: 'achats' }, { id: 11, Space: 'achats-2' }, { id: 12, Space: '' }];
  assert.deepEqual(aimedAtSpace('achats', shares, places), { shares: [1, 2], places: [10] });
  assert.deepEqual(aimedAtSpace('absent', [], undefined), { shares: [], places: [] });
});

test('planSpaceRemove : l\'espace déjà supprimé ailleurs n\'a plus de ligne, ses restes partent quand même ; deux lignes de même clé partent ensemble ; sans rien, aucune action', () => {
  const shares = [{ id: 1, Target: 'espace:achats' }], places = [{ id: 10, Space: 'achats' }];
  assert.deepEqual(planSpaceRemove({ key: 'achats', id: 7 }, shares, places, []).actions, [['BulkRemoveRecord', 'GFS_Shares', [1]], ['BulkRemoveRecord', 'GFS_Placement', [10]]]);
  assert.deepEqual(planSpaceRemove({ key: 'achats', id: 7 }, shares, places, [7, 9]).actions.at(-1), ['BulkRemoveRecord', 'GFS_Spaces', [7, 9]]);
  assert.deepEqual(planSpaceRemove({ key: 'achats', id: 7 }, [], [], []).actions, []);
  assert.deepEqual(planSpaceRemove({ key: 'achats', id: 7 }, [], []).actions, [['RemoveRecord', 'GFS_Spaces', 7]], 'sans la liste des lignes : celle de l\'espace, comme avant');
});

test('planSpaceAdd : les lignes qui visent déjà la clé partent AVANT la ligne de l\'espace, dans la même liste ; une autre clé n\'est pas touchée', () => {
  const rest = { shareRows: [{ id: 1, Target: 'espace:vieux' }, { id: 2, Target: 'dossier:vieux/X' }, { id: 3, Target: 'espace:autre' }], placeRows: [{ id: 10, Space: 'vieux' }, { id: 11, Space: 'autre' }] };
  const plan = planSpaceAdd([], 'Vieux', 'Moi@x.fr', rest);
  assert.deepEqual(plan.actions.map(action => action.slice(0, 2)), [['BulkRemoveRecord', 'GFS_Shares'], ['BulkRemoveRecord', 'GFS_Placement'], ['AddRecord', 'GFS_Spaces'], ['AddRecord', 'GFS_Shares']]);
  assert.deepEqual([plan.actions[0][2], plan.actions[1][2]], [[1, 2], [10]]);
  assert.deepEqual(planSpaceAdd([], 'Vieux', 'Moi@x.fr').actions.map(action => action[0]), ['AddRecord', 'AddRecord'], 'sans lecture, comme avant');
});

test('supprimer un espace : un partage et un rangement posés depuis l\'ouverture de la fenêtre partent aussi (la lecture est faite au geste, pas à l\'ouverture)', async () => {
  const { doc, written, control } = setup({ spaces: [{ id: 7, Key: 'achats', Name: 'Achats' }], shares: [{ id: 1, Target: 'espace:achats', Person: 'a@x.fr', Right: 'lecture' }],
    places: [{ id: 10, Target: 'essai:1', Space: 'achats', Folder: '' }] });
  const window_ = await control.load();
  doc.GFS_Shares.push({ id: 2, Target: 'espace:achats', Person: 'dan@x.fr', Right: 'lecture' }, { id: 3, Target: 'dossier:achats/Contrats', Person: 'dan@x.fr', Right: 'ecriture' });
  doc.GFS_Placement.push({ id: 11, Target: 'essai:2', Space: 'achats', Folder: 'Contrats' });
  const answer = await control.removeSpace(window_, window_.spaces[0]);
  assert.equal(answer.ok, true);
  assert.deepEqual(written, [[['BulkRemoveRecord', 'GFS_Shares', [1, 2, 3]], ['BulkRemoveRecord', 'GFS_Placement', [10, 11]], ['RemoveRecord', 'GFS_Spaces', 7]]]);
});

test('supprimer un espace déjà supprimé dans un autre onglet : ses restes partent, la ligne n\'est pas redemandée ; sans reste, rien n\'est écrit', async () => {
  const { doc, written, control } = setup({ spaces: [{ id: 7, Key: 'achats', Name: 'Achats' }] });
  const window_ = await control.load();
  doc.GFS_Spaces.length = 0;
  doc.GFS_Shares.push({ id: 2, Target: 'espace:achats', Person: 'dan@x.fr', Right: 'lecture' });
  assert.equal((await control.removeSpace(window_, window_.spaces[0])).ok, true);
  assert.deepEqual(written, [[['BulkRemoveRecord', 'GFS_Shares', [2]]]]);
  doc.GFS_Shares.length = 0;
  assert.equal((await control.removeSpace(window_, window_.spaces[0])).ok, true);
  assert.equal(written.length, 1, 'rien à retirer : aucune écriture');
});

test('supprimer un espace : une table qui ne se lit plus n\'écrit rien, la phrase dit que GFS n\'a pas pu lire les partages (jamais d\'après l\'état de la fenêtre)', async () => {
  const { doc, written, control } = setup({ spaces: [{ id: 7, Key: 'achats', Name: 'Achats' }] });
  const window_ = await control.load();
  for (const broken of ['GFS_Spaces', 'GFS_Shares', 'GFS_Placement']) {
    const lost = setup({ spaces: doc.GFS_Spaces, broken });
    const answer = await lost.control.removeSpace(window_, space(doc.GFS_Spaces[0]));
    assert.deepEqual([answer.ok, answer.message, lost.written.length], [false, t('manage.unreadable'), 0], broken);
  }
  assert.equal(written.length, 0);
});

test('créer un espace : les restes qui visent déjà la clé partent avec sa création (un espace neuf ne reprend aucun droit) ; ceux d\'un autre espace restent', async () => {
  const { written, control } = setup({ name: 'Vieux', spaces: [{ id: 3, Key: 'autre', Name: 'Autre' }],
    shares: [{ id: 1, Target: 'espace:vieux', Person: 'dan@x.fr' }, { id: 2, Target: 'dossier:vieux/Papiers', Person: 'ana@x.fr' }, { id: 3, Target: 'espace:autre', Person: 'ana@x.fr' }],
    places: [{ id: 10, Target: 'essai:3', Space: 'vieux', Folder: 'Papiers' }, { id: 11, Target: 'essai:4', Space: 'autre', Folder: '' }] });
  const answer = await control.addSpace(await control.load());
  assert.equal(answer.ok, true);
  assert.equal(written.length, 1, 'une seule écriture');
  assert.deepEqual(written[0].map(action => action.slice(0, 3)), [['BulkRemoveRecord', 'GFS_Shares', [1, 2]], ['BulkRemoveRecord', 'GFS_Placement', [10]], ['AddRecord', 'GFS_Spaces', null], ['AddRecord', 'GFS_Shares', null]]);
});

test('créer un espace : le nom et la clé se jugent sur les espaces d\'à présent ; une clé déjà prise par un espace créé depuis reçoit son numéro, et ses droits ne sont pas touchés', async () => {
  const { doc, written, control } = setup({ name: 'Achats !', spaces: [] });
  const window_ = await control.load();
  doc.GFS_Spaces.push({ id: 5, Key: 'achats', Name: 'Achats' });
  doc.GFS_Shares.push({ id: 1, Target: 'espace:achats', Person: 'ana@x.fr' });
  doc.GFS_Placement.push({ id: 10, Target: 'essai:1', Space: 'achats', Folder: '' });
  assert.equal((await control.addSpace(window_)).ok, true);
  assert.deepEqual(written[0].map(action => action.slice(0, 2)), [['AddRecord', 'GFS_Spaces'], ['AddRecord', 'GFS_Shares']], 'rien n\'est retiré : « achats » est un espace qui existe');
  assert.equal(written[0][0][3].Key, 'achats-2');
  const taken = setup({ name: 'achats', spaces: [] });
  const stale = await taken.control.load();
  taken.doc.GFS_Spaces.push({ id: 5, Key: 'achats', Name: 'Achats' });
  const refused = await taken.control.addSpace(stale);
  assert.deepEqual([refused.ok, refused.message, taken.written.length], [false, t('manage.spaces.exists'), 0], 'le nom pris depuis l\'ouverture est refusé, rien n\'est écrit');
});

test('créer un espace : une table qui ne se lit plus n\'écrit rien et le dit', async () => {
  for (const broken of ['GFS_Spaces', 'GFS_Shares', 'GFS_Placement']) {
    const { written, control } = setup({ name: 'Neuf', broken: null });
    const state = await control.load();
    const lost = setup({ name: 'Neuf', broken });
    const answer = await lost.control.addSpace(state);
    assert.deepEqual([answer.ok, answer.message, lost.written.length, written.length], [false, t('manage.unreadable'), 0, 0], broken);
  }
});
