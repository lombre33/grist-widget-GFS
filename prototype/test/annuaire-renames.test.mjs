// Le suivi des colonnes renommées (module Annuaire, 22/12) : les numéros que Grist donne aux colonnes s'écrivent avec la définition, et un nom qui n'existe plus est
// remplacé par celui du numéro retenu. Sur le document fictif de test/annuaire-fixtures.mjs ; le vrai Grist est joué par labo/run-annuaire-colonne-renommee.mjs.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readConfig, writeConfig } from '../js/annuaire/annuaire-config.js';
import { schemaOf } from '../js/annuaire/annuaire-schema.js';
import { buildPeople, buildTree } from '../js/annuaire/annuaire-model.js';
import { fakeGrist } from './fake-grist.mjs';
import { AnnuaireStore } from '../js/annuaire/annuaire-store.js';
import { columnIndex, refsOfPath, currentPath, stampRefs, followRenames, mapPaths } from '../js/annuaire/annuaire-renames.js';
import { documentFixture, configFixture, metaTables, metaColumns } from './annuaire-fixtures.mjs';

// Grist renomme : le numéro de la colonne ne change pas, son identifiant oui ; une référence vers une table renommée en suit le nom.
function renamed({ columns = {}, tables = {} } = {}) {
  const meta = metaColumns();
  const names = metaTables();
  names.tableId = names.tableId.map(name => tables[name] || name);
  meta.id.forEach((id, i) => {
    if (columns[id]) meta.colId[i] = columns[id];
    meta.type[i] = meta.type[i].replace(/^(Ref|RefList):(.+)$/, (all, kind, target) => `${kind}:${tables[target] || target}`);
  });
  return { tables: names, columns: meta };
}
const indexOf = (state = renamed()) => columnIndex(state.tables, state.columns);
const stamped = (config = configFixture()) => stampRefs(readConfig(config), 'Personnes', indexOf());

test('columnIndex : chaque colonne se retrouve par son nom et par son numéro, sans manualSort ni colonne d\'aide', () => {
  const index = indexOf();
  assert.equal(index.cols.get('Personnes\u0000Structure').ref, 14);
  assert.equal(index.cols.get('Personnes\u0000Structure').target, 'Structures');
  assert.deepEqual([index.byRef.get(22).table, index.byRef.get(22).colId], ['Structures', 'Pole']);
  assert.equal(index.byRef.has(43), false, 'manualSort');
  assert.equal(index.byRef.has(42), false, 'colonne d\'aide de Grist');
});

test('refsOfPath : un numéro par colonne du chemin, null quand un maillon manque', () => {
  const index = indexOf();
  assert.deepEqual(refsOfPath(['Structure', 'Pole'], index, 'Personnes'), [14, 22]);
  assert.deepEqual(refsOfPath(['Service'], index, 'Personnes'), [32]);
  assert.equal(refsOfPath(['Structure', 'Inconnue'], index, 'Personnes'), null);
  assert.equal(refsOfPath(['Service', 'Pole'], index, 'Personnes'), null, 'Service n\'est pas une référence');
});

test('stampRefs : tous les endroits où la définition nomme une colonne reçoivent leur numéro', () => {
  const config = readConfig({ ...configFixture(), first: 'Prenom', leave: 'Arrivee', logo: 'Structure › Direction', presence: { on: true, col: 'Teletravail' },
    edit: { role: 'Chef' }, structLinks: [{ col: 'Site', label: 'Site', line: 'dashed' }], fields: [{ col: 'Contrat' }, { path: ['Structure', 'Pole'], label: 'Pôle' }] });
  const refs = stampRefs(config, 'Personnes', indexOf()).refs;
  assert.deepEqual(refs['Nom'], [10]);
  assert.deepEqual(refs['Poste'], [11]);
  assert.deepEqual(refs['Structure › Pole'], [14, 22]);
  assert.deepEqual(refs['Structure › Direction'], [14, 23]);
  assert.deepEqual(refs['Service'], [32]);
  assert.deepEqual(refs['Contrat'], [15]);
  assert.deepEqual(refs['Responsable'], [18]);
  assert.deepEqual(refs['Assistant'], [34]);
  assert.deepEqual(refs['Site'], [33]);
  assert.deepEqual(refs['Arrivee'], [30]);
  assert.deepEqual(refs['Teletravail'], [17], 'la colonne oui/non de « Ma présence »');
  assert.deepEqual(refs['Chef'], [19], 'la colonne du rôle qui modifie et celle du responsable de structure');
  assert.equal(refs['Prenom'], undefined, 'une colonne qui n\'existe pas dans le document n\'a pas de numéro');
});

test('stampRefs : un chemin qu\'on ne retrouve plus garde les numéros qu\'il avait', () => {
  const first = stamped();
  const gone = renamed({ columns: { 14: 'Structure_perdue' } });
  gone.columns.id.splice(gone.columns.id.indexOf(14), 1);
  Object.keys(gone.columns).filter(key => key !== 'id').forEach(key => gone.columns[key].splice(gone.columns.id.length, 1));
  const again = stampRefs(first, 'Personnes', columnIndex(gone.tables, gone.columns));
  assert.deepEqual(again.refs['Structure › Pole'], [14, 22], 'rien d\'inventé, rien d\'effacé');
  assert.deepEqual(again.refs['Nom'], [10]);
});

test('config : les numéros se relisent et se réécrivent ; sans numéros, la définition s\'écrit exactement comme avant', () => {
  const config = stamped();
  const back = readConfig(writeConfig(config));
  assert.deepEqual(back.refs, config.refs);
  assert.equal('refs' in readConfig(configFixture()), false);
  assert.equal(writeConfig(configFixture()).includes('refs'), false);
  for (const bad of [null, [], 'x', { a: [] }, { a: [0] }, { a: [1.5] }, { a: 'x' }, { '': [3] }, { a: [1, 2, 3, 4, 5, 6, 7, 8, 9] }]) {
    assert.equal('refs' in readConfig({ ...configFixture(), refs: bad }), false, `refs illisibles : ${JSON.stringify(bad)}`);
  }
});

test('currentPath : un nom absent est remplacé par celui du numéro, tout au long de la chaîne', () => {
  const index = indexOf(renamed({ columns: { 14: 'Rattachement', 22: 'PoleParent' } }));
  assert.deepEqual(currentPath(['Structure', 'Pole'], [14, 22], index, 'Personnes'), ['Rattachement', 'PoleParent']);
  assert.deepEqual(currentPath(['Structure', 'Direction'], [14, 23], index, 'Personnes'), ['Rattachement', 'Direction'], 'le maillon intact reste');
  assert.deepEqual(currentPath(['Structure', 'Pole'], undefined, index, 'Personnes'), ['Structure', 'Pole'], 'sans numéros, tel quel');
});

test('currentPath : un nom qui existe toujours gagne ; un numéro d\'une autre table ou perdu ne suit rien', () => {
  const both = renamed({ columns: { 11: 'Intitule' } });
  both.columns.id.push(99); both.columns.parentId.push(1); both.columns.colId.push('Poste'); both.columns.type.push('Text'); both.columns.visibleCol.push(0);
  both.columns.widgetOptions.push(''); both.columns.isFormula.push(false);
  assert.deepEqual(currentPath(['Poste'], [11], columnIndex(both.tables, both.columns), 'Personnes'), ['Poste'], 'une colonne recréée sous le même nom est celle qu\'on lit');
  const index = indexOf(renamed({ columns: { 22: 'PoleParent' } }));
  assert.deepEqual(currentPath(['Pole'], [22], index, 'Personnes'), ['Pole'], 'le numéro 22 est dans Structures, pas dans Personnes');
  assert.deepEqual(currentPath(['Structure', 'Pole'], [14, 999], index, 'Personnes'), ['Structure', 'Pole']);
});

test('followRenames : la définition suit les colonnes renommées, partout, et ses clés avec elles', () => {
  const base = readConfig({ ...configFixture(), logo: 'Structure › Direction', logoLevel: 'Structure › Direction',
    fields: [{ col: 'Contrat', filter: true }, { path: ['Structure', 'Pole'], label: '' }],
    lists: [{ id: 'a', name: 'Titulaires', include: [{ kind: 'tag', key: 'Contrat', label: 'Contrat', values: ['Titulaire'] },
      { kind: 'node', node: '\u001fx', where: [{ key: 'Structure › Pole', label: 'Pôle', values: ['Pôle Ressources'] }] }], except: [] }] });
  const config = stampRefs(base, 'Personnes', indexOf());
  const now = indexOf(renamed({ columns: { 14: 'Rattachement', 22: 'PoleParent', 11: 'Intitule', 12: 'Mail', 15: 'TypeContrat', 18: 'Chef_direct' } }));
  const next = followRenames(config, 'Personnes', now);
  assert.deepEqual(next.levels.map(level => level.path), [['Rattachement', 'PoleParent'], ['Rattachement', 'Direction'], ['Service']]);
  assert.equal(next.title, 'Intitule');
  assert.equal(next.email, 'Mail');
  assert.equal(next.manager, 'Chef_direct');
  assert.equal(next.logo, 'Rattachement › Direction');
  assert.equal(next.logoLevel, 'Rattachement › Direction');
  assert.deepEqual(next.fields.map(field => field.col), ['TypeContrat', 'Rattachement › PoleParent']);
  assert.deepEqual(next.fields[1].path, ['Rattachement', 'PoleParent']);
  assert.equal(next.fields[0].filter, true, 'le reste du champ ne bouge pas');
  assert.equal(next.lists[0].include[0].key, 'TypeContrat');
  assert.equal(next.lists[0].include[1].where[0].key, 'Rattachement › PoleParent');
  assert.deepEqual(next.refs['Rattachement › PoleParent'], [14, 22], 'les numéros suivent, sous le nouveau nom');
  assert.equal(next.refs['Structure › Pole'], undefined);
  assert.equal(next.name, 'Nom', 'ce qui n\'a pas changé de nom reste');
});

test('followRenames : rien à suivre rend la même définition, sans numéros aussi', () => {
  const config = stamped();
  assert.equal(followRenames(config, 'Personnes', indexOf()), config);
  const bare = readConfig(configFixture());
  assert.equal(followRenames(bare, 'Personnes', indexOf(renamed({ columns: { 14: 'Rattachement' } }))), bare);
});

test('followRenames : un renommage qui suit un renommage (deux fois de suite) se suit encore, sans « Enregistrer » entre les deux', () => {
  const config = stamped();
  const once = followRenames(config, 'Personnes', indexOf(renamed({ columns: { 11: 'Intitule' } })));
  assert.equal(once.title, 'Intitule');
  const twice = followRenames(config, 'Personnes', indexOf(renamed({ columns: { 11: 'Fonction_exercee' } })));
  assert.equal(twice.title, 'Fonction_exercee', 'les numéros restent ceux de la définition enregistrée : le dernier nom gagne');
  const chained = followRenames(once, 'Personnes', indexOf(renamed({ columns: { 11: 'Fonction_exercee' } })));
  assert.equal(chained.title, 'Fonction_exercee', 'la définition déjà suivie se suit encore');
});

test('followRenames : une table de la chaîne renommée ne gêne pas (Grist réécrit le type des références)', () => {
  const config = stamped();
  const state = renamed({ columns: { 22: 'PoleParent' }, tables: { Structures: 'Services' } });
  const next = followRenames(config, 'Personnes', indexOf(state));
  assert.deepEqual(next.levels[0].path, ['Structure', 'PoleParent']);
});

test('de bout en bout : après des renommages, l\'annuaire lit les mêmes personnes et le même arbre qu\'avant', () => {
  const doc = documentFixture();
  const config = stamped();
  const before = buildPeople(readConfig(config), 'Personnes', doc, schemaOf(doc._grist_Tables, doc._grist_Tables_column));
  const state = renamed({ columns: { 14: 'Rattachement', 22: 'PoleParent', 11: 'Intitule', 12: 'Mail', 32: 'Service_de_rattachement' } });
  const data = { ...doc, _grist_Tables: state.tables, _grist_Tables_column: state.columns,
    Personnes: { ...doc.Personnes, Rattachement: doc.Personnes.Structure, Intitule: doc.Personnes.Poste, Mail: doc.Personnes.Email,
      Service_de_rattachement: doc.Personnes.Service }, Structures: { ...doc.Structures, PoleParent: doc.Structures.Pole } };
  const schema = schemaOf(state.tables, state.columns);
  const lost = buildPeople(readConfig(config), 'Personnes', data, schema);
  assert.notDeepEqual(lost.map(person => person.levels), before.map(person => person.levels), 'sans le suivi, des niveaux et le poste disparaissent');
  const next = followRenames(config, 'Personnes', columnIndex(state.tables, state.columns));
  const after = buildPeople(next, 'Personnes', data, schema);
  assert.deepEqual(after.map(person => [person.name, person.title, person.email, person.levels]), before.map(person => [person.name, person.title, person.email, person.levels]));
  assert.deepEqual(JSON.stringify(buildTree(after, next.levels, 'A')), JSON.stringify(buildTree(before, readConfig(config).levels, 'A')));
});

test('mapPaths : chaque endroit qui nomme une colonne passe par la fonction, et seulement lui', () => {
  const config = readConfig({ ...configFixture(), first: 'Prenom', logo: 'Structure › Direction › Logo', leave: 'Arrivee', presence: { on: true, col: 'Teletravail' },
    edit: { role: 'Chef' }, plan: { table: 'Lieux', office: 'Bureau' }, structLinks: [{ col: 'Site', label: 'S', line: 'solid' }] });
  const seen = [];
  mapPaths(config, path => { seen.push(path.join(' › ')); return path; });
  for (const expected of ['Nom', 'Prenom', 'Poste', 'Email', 'Tel', 'Chef', 'Responsable', 'Structure › Direction › Logo', 'Structure › Pole', 'Service', 'Contrat',
    'Assistant', 'Referents', 'Site', 'Arrivee', 'Teletravail', 'Bureau']) assert.ok(seen.includes(expected), `${expected} passe par la fonction`);
  assert.equal(mapPaths(config, path => path).levels[0].label, 'Pôle');
});

// ——— Le magasin (js/annuaire/annuaire-store.js) sur le faux Grist en mémoire : les numéros s'écrivent, le suivi se fait à la lecture sans rien écrire. ———
const rowsOf = data => {
  const names = Object.keys(data).filter(name => name !== 'id');
  return { columns: ['id', ...names], rows: data.id.map((id, i) => Object.fromEntries([['id', id], ...names.map(name => [name, data[name][i]])])) };
};
const world = () => fakeGrist(Object.fromEntries(Object.entries(documentFixture()).map(([name, data]) => [name, rowsOf(data)])));
// Grist renomme une colonne : son identifiant change dans les tables internes ET dans les lignes de la table, le numéro reste.
function renameInGrist(grist, ref, colId) {
  const meta = grist.tables._grist_Tables_column.rows.find(row => row.id === ref);
  const table = grist.tables[grist.tables._grist_Tables.rows.find(row => row.id === meta.parentId).tableId];
  table.columns = table.columns.map(name => (name === meta.colId ? colId : name));
  for (const row of table.rows) { row[colId] = row[meta.colId]; delete row[meta.colId]; }
  meta.colId = colId;
}
const savedConfig = grist => JSON.parse(grist.tables.GFS_Directories.rows[0].Config);

test('magasin : créer écrit les numéros de colonne avec la définition', async () => {
  const grist = world();
  const made = await new AnnuaireStore({ port: grist.port, consent: async () => true }).create({ name: 'Principal', table: 'Personnes', config: configFixture() });
  assert.deepEqual(made.config.refs['Structure › Pole'], [14, 22]);
  assert.deepEqual(savedConfig(grist).refs['Poste'], [11]);
});

test('magasin : après un renommage, la liste porte les noms d\'aujourd\'hui et rien ne s\'écrit', async () => {
  const grist = world();
  const store = new AnnuaireStore({ port: grist.port, consent: async () => true });
  await store.create({ name: 'Principal', table: 'Personnes', config: configFixture() });
  const written = grist.actions.length;
  const raw = grist.tables.GFS_Directories.rows[0].Config;
  renameInGrist(grist, 14, 'Rattachement');
  renameInGrist(grist, 11, 'Intitule');
  const [annuaire] = await store.list();
  assert.deepEqual(annuaire.config.levels[0].path, ['Rattachement', 'Pole']);
  assert.equal(annuaire.config.title, 'Intitule');
  assert.equal(grist.actions.length, written, 'lire n\'écrit rien');
  assert.equal(grist.tables.GFS_Directories.rows[0].Config, raw, 'la définition enregistrée est intacte jusqu\'au prochain « Enregistrer »');
  const people = (await store.read(annuaire)).people;
  assert.equal(people.find(person => person.name === 'Camille Durand').title, 'Cheffe du service Budget', 'la lecture suit : le poste est là');
});

test('magasin : « Enregistrer » après un renommage écrit les noms d\'aujourd\'hui et les mêmes numéros', async () => {
  const grist = world();
  const store = new AnnuaireStore({ port: grist.port, consent: async () => true });
  await store.create({ name: 'Principal', table: 'Personnes', config: configFixture() });
  renameInGrist(grist, 14, 'Rattachement');
  const [annuaire] = await store.list();
  await store.save(annuaire, annuaire.config);
  const config = savedConfig(grist);
  assert.deepEqual(config.levels[0].path, ['Rattachement', 'Pole']);
  assert.deepEqual(config.refs['Rattachement › Pole'], [14, 22]);
  assert.equal(config.refs['Structure › Pole'], undefined);
  renameInGrist(grist, 14, 'Equipe_de_rattachement');
  assert.deepEqual((await store.list())[0].config.levels[0].path, ['Equipe_de_rattachement', 'Pole'], 'un deuxième renommage se suit aussi');
});

test('magasin : sans numéros (définition d\'avant), la liste ne lit pas les colonnes et rien ne change', async () => {
  const grist = world();
  const store = new AnnuaireStore({ port: grist.port, consent: async () => true });
  await store.create({ name: 'Principal', table: 'Personnes', config: configFixture() });
  const old = JSON.parse(grist.tables.GFS_Directories.rows[0].Config);
  delete old.refs;
  grist.tables.GFS_Directories.rows[0].Config = JSON.stringify(old);
  renameInGrist(grist, 11, 'Intitule');
  const asked = [];
  const doc = grist.port.doc;
  const spy = { port: { ...grist.port, doc: { ...doc, fetchTable: name => { asked.push(name); return doc.fetchTable(name); } } }, consent: async () => true };
  const [annuaire] = await new AnnuaireStore(spy).list();
  assert.equal(annuaire.config.title, 'Poste', 'un annuaire écrit avant le suivi se lit comme avant');
  assert.equal(asked.some(name => name.startsWith('_grist_')), false, 'aucune lecture de plus');
});

test('magasin : un sous-annuaire garde la définition de sa copie, et Grist qui refuse la lecture des colonnes laisse la liste comme elle était', async () => {
  const grist = world();
  const store = new AnnuaireStore({ port: grist.port, consent: async () => true });
  await store.create({ name: 'Principal', table: 'Personnes', config: configFixture() });
  renameInGrist(grist, 11, 'Intitule');
  grist.tables.GFS_Directories.rows[0].Parent = '7';
  assert.equal((await store.list())[0].config.title, 'Poste', 'une copie figée ne suit rien');
  grist.tables.GFS_Directories.rows[0].Parent = '';
  const refused = { port: { ...grist.port, doc: { ...grist.port.doc, fetchTable: async name => {
    if (name.startsWith('_grist_')) throw new Error('refusé');
    return grist.port.doc.fetchTable(name);
  } } }, consent: async () => true };
  assert.equal((await new AnnuaireStore(refused).list())[0].config.title, 'Poste');
});
