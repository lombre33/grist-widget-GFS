// Le filtre du courtier (contrats 3.2 à 3.4), avec les vrais manifestes de Publipostage+ et d'Automation+.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { checkBatch, readRefusal, writeRefusal, visibleTables, cleanApplyOptions, realNameRefusal, tokenOptions, classify,
  lowestAccess, batchTouchesTables, publiclyReadable, makePolicy } from '../js/broker/filter.js';
import { policyOf, publipostage, automation, form, bi, calendrier } from './helpers.mjs';

const pp = policyOf(publipostage());
const au = policyOf(automation());
const refused = (policy, actions, ctx) => { const r = checkBatch(policy, actions, ctx); assert.equal(r.ok, false, JSON.stringify(actions)); return r; };
const allowed = (policy, actions, ctx) => { const r = checkBatch(policy, actions, ctx); assert.equal(r.ok, true, `${JSON.stringify(actions)} : ${r.reason}`); };

test('contrats 3.2 point 2 : « * » désigne les tables de la personne, jamais GFS_, une autre app ni _grist_', () => {
  assert.equal(classify(pp, 'Clients'), 'personne');
  assert.equal(classify(pp, 'Publipostage_Modeles'), 'propre');
  assert.equal(classify(pp, 'publipostage_modeles'), 'propre');
  assert.equal(classify(pp, '_Publipostage_Modeles'), 'propre');
  assert.equal(classify(pp, 'Automation_Etat'), 'autre-app');
  assert.equal(classify(pp, 'GFS_Filing'), 'gfs');
  assert.equal(classify(pp, '_grist_Tables'), 'interne');
  assert.equal(readRefusal(pp, 'Clients'), null);
  assert.notEqual(readRefusal(pp, 'GFS_Filing'), null);
  assert.notEqual(readRefusal(pp, 'Automation_Etat'), null);
  assert.notEqual(readRefusal(au, 'Publipostage_Modeles'), null);
});

test('contrats 3.2 point 4 : une table interne se lit seulement si elle est déclarée ; _grist_Shares et _grist_Triggers jamais', () => {
  assert.equal(readRefusal(pp, '_grist_Tables'), null);
  assert.equal(readRefusal(pp, '_grist_Views_section_field'), null);
  assert.equal(readRefusal(pp, '_grist_DocInfo'), null);
  assert.notEqual(readRefusal(au, '_grist_DocInfo'), null);
  refused(pp, [['UpdateRecord', '_grist_DocInfo', 1, { locale: 'fr' }]]);
  assert.notEqual(readRefusal(pp, '_grist_Shares'), null);
  assert.notEqual(readRefusal(pp, '_grist_Triggers'), null);
  assert.notEqual(readRefusal(au, '_grist_Tables'), null);
});

test('contrats 3.2 point 4 : Grist-BI lit la langue et la devise du document (`_grist_DocInfo`, carte du 18/11), sans l\'écrire ni lire d\'autre table interne', () => {
  const gb = policyOf(bi());
  assert.equal(readRefusal(gb, '_grist_DocInfo'), null, 'déclarée : « Format des nombres : comme dans la colonne » lit `documentSettings`');
  assert.equal(readRefusal(gb, '_grist_Tables'), null);
  assert.equal(readRefusal(gb, '_grist_Tables_column'), null);
  refused(gb, [['UpdateRecord', '_grist_DocInfo', 1, { documentSettings: '{}' }]]);
  assert.notEqual(readRefusal(gb, '_grist_Attachments'), null, 'seule la lecture demandée est ouverte');
  assert.notEqual(readRefusal(gb, '_grist_Shares'), null);
});

test('contrats 3.2 point 5 : listTables rend les tables lisibles, triées, sans _grist_ ni GFS_', () => {
  const all = ['Publipostage_Modeles', 'Clients', '', 'GFS_Filing', 'Automation_Etat', '_grist_Tables', 'Alpha'];
  assert.deepEqual(visibleTables(pp, all), ['Alpha', 'Clients', 'Publipostage_Modeles']);
  assert.deepEqual(visibleTables(au, all), ['Alpha', 'Automation_Etat', 'Clients']);
});

test('contrats 3.3 point 1 : un lot est permis en entier ou refusé en entier, avec le rang de l\'action fautive', () => {
  const r = refused(pp, [['AddRecord', 'Clients', null, { a: 1 }], ['UpdateRecord', 'GFS_Filing', 1, { a: 1 }]]);
  assert.equal(r.rank, 1);
  allowed(pp, [['AddRecord', 'Clients', null, { a: 1 }], ['BulkUpdateRecord', 'Publipostage_Modeles', [1, 2], { Nom: ['a', 'b'] }]]);
});

test('contrats 3.3 point 2 : verbes en liste fermée', () => {
  for (const verb of ['ApplyDocActions', 'ApplyUndoActions', 'ReplaceTableData', 'AddView', 'AddViewSection', 'RemoveView', 'RemoveViewSection']) {
    assert.match(refused(pp, [[verb, 'Clients']]).reason, /liste fermée/, verb);
  }
  refused(pp, [['AddRecord']]);
  refused(pp, ['AddRecord']);
  refused(pp, 'AddRecord');
});

// Le renommage sur place (contrats 3.3, point 10) : la capacité `renommage`, les tables de l'app seulement, le libellé seulement.
const renaming = () => { const m = publipostage(); assert.ok(m.permissions.renommage.pourquoi.fr, 'Publipostage+ le déclare'); return m; };
const withoutRenaming = () => { const m = renaming(); delete m.permissions.renommage; return policyOf(m); };
const ppBatch = [
  ['RenameTable', 'Publipostage_Modeles', 'Publipostage_Templates'],
  ['RenameColumn', 'Publipostage_Templates', 'Nom', 'Name'],
  ['ModifyColumn', 'Publipostage_Templates', 'Name', { label: 'Name' }],
];

test('contrats 3.3 point 10 : le lot de renommage de Publipostage+ passe avec la capacité « renommage »', () => {
  assert.equal(pp.renommage, true);
  allowed(pp, ppBatch);
  assert.equal(policyOf(automation()).renommage, false, 'une app qui ne le déclare pas ne renomme rien');
});

test('contrats 3.3 point 10 : sans la capacité, ni RenameTable, ni RenameColumn, ni le libellé ne passent', () => {
  const plain = withoutRenaming();
  assert.equal(plain.renommage, false);
  for (const [rank, action] of ppBatch.entries()) assert.match(refused(plain, [action]).reason, /renommage/, `${action[0]} (${rank})`);
  assert.equal(refused(plain, ppBatch).rank, 0);
});

test('contrats 3.3 point 10 : jamais une table de la personne, d\'une autre app ni de GFS, même avec la capacité', () => {
  refused(pp, [['RenameTable', 'Clients', 'Clients2']]);
  refused(pp, [['RenameTable', 'Publipostage_Modeles', 'Clients']]);
  refused(pp, [['RenameTable', 'Publipostage_Modeles', 'Automation_Modeles']]);
  refused(pp, [['RenameTable', 'Publipostage_Modeles', 'GFS_Modeles']]);
  refused(pp, [['RenameTable', 'GFS_Filing', 'Publipostage_Rangement']]);
  refused(pp, [['RenameTable', '_grist_Tables', 'Publipostage_Tables']]);
  refused(pp, [['RenameColumn', 'Clients', 'Nom', 'Name']]);
  refused(pp, [['RenameColumn', 'GFS_Filing', 'Nom', 'Name']]);
  refused(pp, [['RenameColumn', '_grist_Tables_column', 'label', 'Label']]);
  refused(pp, [['ModifyColumn', 'Clients', 'Nom', { label: 'Name' }]]);
  refused(pp, [['ModifyColumn', '_grist_Tables_column', 'label', { label: 'Label' }]]);
});

test('contrats 3.3 point 10 : ModifyColumn ne change que le libellé ; un nom manquant est refusé', () => {
  allowed(pp, [['ModifyColumn', 'Publipostage_Templates', 'Name', { label: 'Name' }]]);
  for (const info of [{ type: 'Int' }, { formula: '1', isFormula: true }, { label: 'Name', widgetOptions: '{}' }, { widgetOptions: '{}' }, {}, null, undefined, 'label']) {
    refused(pp, [['ModifyColumn', 'Publipostage_Templates', 'Name', info]]);
  }
  refused(pp, [['RenameColumn', 'Publipostage_Templates', 'Nom']]);
  refused(pp, [['RenameColumn', 'Publipostage_Templates', '', 'Name']]);
  refused(pp, [['ModifyColumn', 'Publipostage_Templates']]);
  refused(pp, [['RenameTable', 'Publipostage_Modeles']]);
});

test('contrats 3.3 point 10 : un lot de renommage est permis en entier ou refusé en entier, avec le rang de l\'action fautive', () => {
  const r = refused(pp, [...ppBatch, ['RenameColumn', 'Clients', 'Nom', 'Name']]);
  assert.equal(r.rank, 3);
  assert.equal(refused(pp, [ppBatch[0], ['ModifyColumn', 'Publipostage_Templates', 'Name', { type: 'Int' }], ppBatch[1]]).rank, 1);
  assert.equal(batchTouchesTables(ppBatch), true, 'le lot est relu après coup : le nom que Grist a donné est contrôlé');
});

test('contrats 3.3 point 3 : jamais GFS_, jamais la table d\'une autre app, même si un motif la nomme', () => {
  refused(au, [['AddRecord', 'Publipostage_Modeles', null, {}]]);
  refused(policyOf({ ...automation(), permissions: { acces: 'full', lit: ['*', 'Publipostage_*'], ecrit: ['Publipostage_*'] } }), [['AddRecord', 'Publipostage_Modeles', null, {}]]);
  refused(pp, [['AddTable', 'GFS_Filing', [{ id: 'A' }]]]);
  refused(pp, [['RemoveTable', 'GFS_Filing']]);
  refused(pp, [['RenameTable', 'Clients', 'GFS_Clients']]);
  refused(pp, [['AddColumn', 'GFS_Filing', 'X', {}]]);
});

test('contrats 3.3 point 4 : un nom est jugé sans « _ » de tête et sans la casse', () => {
  refused(pp, [['AddTable', '_gfs_Filing', [{ id: 'A' }]]]);
  refused(pp, [['AddTable', 'Automation_Etat2', [{ id: 'A' }]]]);
  refused(pp, [['AddTable', 'GFS Rangement', [{ id: 'A' }]]]);
  refused(pp, [['AddTable', 'GFS-Rangement', [{ id: 'A' }]]]);
  refused(pp, [['AddTable', 'ＧＦＳ_Rangement', [{ id: 'A' }]]]);
  refused(pp, [['AddTable', 'Automation Etat', [{ id: 'A' }]]]);
  refused(pp, [['RenameTable', 'Clients', 'gfs rangement']]);
  allowed(pp, [['AddTable', 'Publipostage_Nouvelle', [{ id: 'A', type: 'Text' }]]]);
  allowed(pp, [['AddTable', 'MesDonnees', [{ id: 'A', type: 'Text' }]]]);
  assert.notEqual(realNameRefusal(pp, 'GFS_Faux'), null);
  assert.notEqual(realNameRefusal(pp, 'Automation_Faux'), null);
  assert.equal(realNameRefusal(pp, 'MesDonnees2'), null);
  assert.equal(batchTouchesTables([['AddTable', 'X', []]]), true);
  assert.equal(batchTouchesTables([['AddRecord', 'X', null, {}]]), false);
});

test('contrats 3.3 point 5 : écriture d\'une table interne par colonne déclarée seulement', () => {
  allowed(pp, [['UpdateRecord', '_grist_Tables_column', 12, { visibleCol: 5 }]]);
  allowed(pp, [['BulkUpdateRecord', '_grist_Pages', [1, 2], { indentation: [0, 1], pagePos: [1, 2], options: ['', ''] }]]);
  assert.match(refused(pp, [['UpdateRecord', '_grist_Tables_column', 12, { visibleCol: 5, colId: 'x' }]]).reason, /colId/);
  assert.match(refused(pp, [['UpdateRecord', '_grist_Tables', 1, { tableId: 'x' }]]).reason, /non déclarée/);
  allowed(policyOf({ ...publipostage(), permissions: { ...publipostage().permissions, gristInterne: [{ tables: ['_grist_Pages'], lit: true, ecrit: ['options'], pourquoi: { fr: 'a', en: 'a' } }] } }),
    [['AddRecord', '_grist_Pages', null, { options: '' }]]);
  assert.match(refused(pp, [['RemoveRecord', '_grist_Pages', 3]]).reason, /retire/);
  refused(pp, [['AddColumn', '_grist_Pages', 'X', {}]]);
  refused(pp, [['AddTable', '_grist_Truc', []]]);
});

test('contrats 3.3 point 5 : un AddOrUpdateRecord compare les clés de require et de col_values', () => {
  allowed(pp, [['AddOrUpdateRecord', 'Clients', { Nom: 'a' }, { Age: 3 }, {}]]);
  const policy = policyOf({ ...publipostage(), permissions: { ...publipostage().permissions, gristInterne: [{ tables: ['_grist_Pages'], lit: true, ecrit: ['pagePos'], pourquoi: { fr: 'a', en: 'a' } }] } });
  assert.match(refused(policy, [['AddOrUpdateRecord', '_grist_Pages', { viewRef: 1 }, { pagePos: 1 }, {}]]).reason, /viewRef/);
});

test('contrats 3.3 point 6 : les sept tables internes et la colonne options ne s\'écrivent jamais, même déclarées', () => {
  const sneaky = table => policyOf({ ...publipostage(), permissions: { acces: 'full', lit: ['*'], gristInterne: [{ tables: [table], lit: true, ecrit: ['x', 'options', 'type'], pourquoi: { fr: 'a', en: 'a' } }] } });
  for (const t of ['_grist_ACLRules', '_grist_ACLResources', '_grist_ACLPrincipals', '_grist_ACLMemberships', '_grist_Shares', '_grist_Triggers', '_grist_DocInfo']) {
    assert.match(refused(sneaky(t), [['UpdateRecord', t, 1, { x: 1 }]]).reason, /jamais écrite/, t);
  }
  assert.match(refused(sneaky('_grist_Views_section'), [['UpdateRecord', '_grist_Views_section', 4, { options: '{}' }]]).reason, /jamais écrite/);
  allowed(sneaky('_grist_Views_section'), [['UpdateRecord', '_grist_Views_section', 4, { x: 1 }]]);
});

test('contrats 3.3 point 7 : seuls desc et parseStrings passent', () => {
  assert.deepEqual(cleanApplyOptions({ desc: 'a', parseStrings: true, extra: 1, onlyIfNotExists: true }), { desc: 'a', parseStrings: true });
  assert.deepEqual(cleanApplyOptions(null), {});
  assert.deepEqual(cleanApplyOptions({ desc: 3 }), {});
});

test('contrats 3.4 point 2 : sans « formules », toute colonne à formule est refusée', () => {
  const bare = automation(); delete bare.permissions.formules; // Automation+ la déclare depuis le 09/11 (colonne « Auteur ») : l'essai du refus part de son manifeste sans elle
  const noFormulas = policyOf(bare);
  allowed(policyOf(automation()), [['AddTable', 'Automation', [{ id: 'Type', type: 'Text' }, { id: 'Auteur', type: 'Text', isFormula: false, formula: 'user.Email', recalcWhen: 0 }]]]);
  assert.match(refused(noFormulas, [['AddColumn', 'Clients', 'F', { formula: '$A + 1', isFormula: true }]]).reason, /formules/);
  assert.match(refused(noFormulas, [['AddColumn', 'Clients', 'F', { formula: '$A + 1', isFormula: false }]]).reason, /formules/);
  assert.match(refused(noFormulas, [['AddTable', 'T', [{ id: 'A' }, { id: 'B', formula: '1' }]]]).reason, /formules/);
  assert.match(refused(noFormulas, [['SetDisplayFormula', 'Clients', null, 5, '$B.Nom']]).reason, /formules/);
  allowed(noFormulas, [['AddColumn', 'Clients', 'F', { type: 'Text', formula: '', isFormula: false }]]);
  allowed(pp, [['AddColumn', 'Clients', 'F', { formula: '$A', isFormula: true }], ['SetDisplayFormula', 'Clients', null, 5, '$B.Nom']]);
});

test('contrats 3.4 point 3 : CreateViewSection demande « structure », une table permise, pas de synthèse', () => {
  const withStructure = policyOf({ ...publipostage(), permissions: { ...publipostage().permissions, structure: { pourquoi: { fr: 'a', en: 'a' } } } });
  const refs = new Map([[7, 'Clients'], [8, 'GFS_Filing'], [9, '_grist_Tables']]);
  assert.match(refused(pp, [['CreateViewSection', 7, 0, 'record', null, null]], { tableRefs: refs }).reason, /structure/);
  allowed(withStructure, [['CreateViewSection', 7, 0, 'record', null, null]], { tableRefs: refs });
  allowed(withStructure, [['CreateViewSection', 0, 0, 'record', null, 'MesDonnees']], { tableRefs: refs });
  refused(withStructure, [['CreateViewSection', 8, 0, 'record', null, null]], { tableRefs: refs });
  refused(withStructure, [['CreateViewSection', 9, 0, 'record', null, null]], { tableRefs: refs });
  refused(withStructure, [['CreateViewSection', 7, 0, 'record', [3], null]], { tableRefs: refs });
  refused(withStructure, [['CreateViewSection', 99, 0, 'record', null, null]], { tableRefs: refs });
  refused(withStructure, [['CreateViewSection', 0, 0, 'record', null, 'GFS_X']], { tableRefs: refs });
});

test('contrats 3.4 point 1 : le jeton est en lecture seule sauf déclaration contraire', () => {
  assert.deepEqual(tokenOptions(pp, { readOnly: false, route: 'attachments' }), { readOnly: true, route: 'attachments' });
  const rw = policyOf({ ...publipostage(), permissions: { ...publipostage().permissions, jeton: { lectureSeule: false, pourquoi: { fr: 'a', en: 'a' } } } });
  assert.deepEqual(tokenOptions(rw, { readOnly: false }), { readOnly: false, route: undefined });
  assert.deepEqual(tokenOptions(rw, {}), { readOnly: false, route: undefined });
});

// Form+ à `cc21a27` (22/10) : une image de la description d'une question peut venir d'une pièce jointe du document. Elle demande un jeton, et la liste des pièces jointes
// (`_grist_Attachments`) pour les proposer. Le porteur a autorisé la lecture seule le 22/10 : sans la déclaration, le courtier refusait les deux.
test('contrats 3.4 point 1 : Form+ télécharge une pièce jointe par un jeton en lecture seule et lit _grist_Attachments sans jamais l\'écrire', () => {
  const fp = policyOf(form());
  assert.ok(fp.jeton, 'le jeton est déclaré');
  assert.deepEqual(tokenOptions(fp, { readOnly: false, route: 'attachments' }), { readOnly: true, route: 'attachments' });
  assert.equal(readRefusal(fp, '_grist_Attachments'), null);
  assert.notEqual(writeRefusal(fp, '_grist_Attachments'), null);
  refused(fp, [['AddRecord', '_grist_Attachments', null, { fileName: 'x.png' }]]);
  refused(fp, [['RemoveRecord', '_grist_Attachments', 1]]);
  const bare = { ...form(), permissions: { ...form().permissions, jeton: undefined } };
  bare.permissions.gristInterne = bare.permissions.gristInterne.filter(entry => !entry.tables.includes('_grist_Attachments'));
  const without = policyOf(bare);
  assert.equal(without.jeton, null, 'sans la déclaration, getAccessToken est refusé par le courtier');
  assert.notEqual(readRefusal(without, '_grist_Attachments'), null, 'sans la déclaration, la lecture de _grist_Attachments est refusée');
});

// Form+ à `c32ae54` (09/11) : la page que Grist crée pour « Partir de zéro » s'appelle « New page », tout en bas de la liste ; Form+ la renomme « Formulaire <table> » (un seul `UpdateRecord`, dans son
// propre lot). Le porteur a dit « demande de Form+ » le 09/11. Le nom seulement : ni une autre colonne de la page, ni le retrait d'une page, ni le lot qui mêle le nom et autre chose.
test('contrats 3.3 point 5 : Form+ renomme la page de son formulaire (_grist_Views.name) et rien d\'autre de _grist_Views', () => {
  const fp = policyOf(form());
  assert.equal(readRefusal(fp, '_grist_Views'), null);
  allowed(fp, [['UpdateRecord', '_grist_Views', 12, { name: 'Formulaire Clients' }]]);
  refused(fp, [['UpdateRecord', '_grist_Views', 12, { name: 'Formulaire Clients', type: 'raw_data' }]]);
  refused(fp, [['UpdateRecord', '_grist_Views', 12, { layoutSpec: '{}' }]]);
  refused(fp, [['RemoveRecord', '_grist_Views', 12]]);
  refused(fp, [['AddRecord', '_grist_Views', null, { name: 'x', extra: 1 }]]);
  const bare = form();
  bare.permissions.gristInterne = bare.permissions.gristInterne.filter(entry => !entry.tables.includes('_grist_Views'));
  const without = policyOf(bare);
  assert.match(writeRefusal(without, '_grist_Views'), /./, 'sans la déclaration, le courtier refuse tout le lot (Form+ garde « New page » et le dit)');
  refused(without, [['UpdateRecord', '_grist_Views', 12, { name: 'Formulaire Clients' }]]);
});

// Publipostage+ 1.1 lit `_grist_Attachments` (nom, type, extension, largeur de chaque pièce jointe) pour savoir si une pièce jointe est une image (consigne 051, demande du 06/11 ; le porteur a déclaré la lecture seule le 06/11).
test('contrats 3.2 point 4 : Publipostage+ lit _grist_Attachments (lecture seule) ; sans la déclaration du manifeste, le courtier la refuse', () => {
  assert.equal(readRefusal(pp, '_grist_Attachments'), null);
  assert.notEqual(writeRefusal(pp, '_grist_Attachments'), null, 'jamais écrite');
  refused(pp, [['AddRecord', '_grist_Attachments', null, { fileName: 'x.pdf' }]]);
  refused(pp, [['UpdateRecord', '_grist_Attachments', 1, { fileName: 'x.pdf' }]]);
  refused(pp, [['RemoveRecord', '_grist_Attachments', 1]]);
  const bare = publipostage();
  bare.permissions.gristInterne = bare.permissions.gristInterne.filter(entry => !entry.tables.includes('_grist_Attachments'));
  assert.match(readRefusal(policyOf(bare), '_grist_Attachments'), /non déclarée/, 'sans la déclaration : « Lecture de _grist_Attachments non déclarée »');
  const entry = publipostage().permissions.gristInterne.find(item => item.tables.includes('_grist_Attachments'));
  assert.ok(entry.pourquoi.fr && entry.pourquoi.en, 'la fenêtre d\'installation dit pourquoi, en français et en anglais');
  assert.equal(entry.ecrit, undefined, 'aucune écriture déclarée');
});

test('contrats 3.3, points 6 et 9 : le rattachement d\'une page à un partage ne s\'écrit jamais, et les lots « ajouter ou mettre à jour » sur les tables qui décident d\'une publication sont refusés', () => {
  const fp = policyOf(form());
  // Sans la capacité `partage` (test/sharing.test.mjs dit ce qu'elle change) : la règle « jamais » est celle de toute app qui ne la déclare pas.
  const declaring = entries => { const manifest = form(); delete manifest.permissions.partage; manifest.permissions.gristInterne.push(...entries); return policyOf(manifest); };
  const pages = declaring([{ tables: ['_grist_Pages'], lit: true, ecrit: ['shareRef', 'pagePos'], pourquoi: { fr: 'a', en: 'a' } }]);
  assert.match(refused(pages, [['UpdateRecord', '_grist_Pages', 3, { shareRef: 2 }]]).reason, /shareRef.*jamais écrite/);
  allowed(pages, [['UpdateRecord', '_grist_Pages', 3, { pagePos: 2 }]]);
  allowed(fp, [['AddRecord', '_grist_Views_section_field', null, { parentId: 100, colRef: 10 }]]);
  for (const action of [
    ['AddOrUpdateRecord', '_grist_Views_section_field', { parentId: 100 }, { colRef: 10 }],
    ['BulkAddOrUpdateRecord', '_grist_Views_section_field', { parentId: [100] }, { colRef: [10] }],
  ]) assert.match(refused(fp, [action]).reason, /ne se juge pas/);
  // Les tables de la personne gardent leurs verbes : « ajouter ou mettre à jour » reste permis sur elles (Publipostage+ s'en sert pour son écriture en direct).
  allowed(pp, [['BulkAddOrUpdateRecord', 'Publipostage_Modeles', { Nom: ['a'] }, { Nom: ['a'] }, {}]]);
});

test('contrats 3.1 : le niveau d\'une app est le plus bas entre son manifeste et celui accordé à GFS', () => {
  assert.equal(lowestAccess('full', 'read table'), 'read table');
  assert.equal(lowestAccess('none', 'full'), 'none');
  assert.equal(lowestAccess('full', 'full'), 'full');
});

test('les lectures et écritures déclarées de Publipostage+ passent toutes (manifeste de l\'exemple 2.9)', () => {
  assert.equal(writeRefusal(pp, 'Publipostage_Modeles'), null);
  assert.equal(writeRefusal(pp, 'MaTable'), null);
  allowed(pp, [['AddTable', 'Publipostage_PreferencesModeles', [{ id: 'Utilisateur', type: 'Text' }]]]);
  allowed(pp, [['AddVisibleColumn', 'Publipostage_Modeles', 'Jeton', { type: 'Text', isFormula: false, label: 'x' }]]);
  allowed(pp, [['AddTable', 'Publipostage_UserProbe', [{ id: 'Email', type: 'Text', isFormula: false, formula: 'user.Email', recalcWhen: 0, recalcDeps: null }]]]);
  allowed(pp, [['AddRecord', 'Publipostage_UserProbe', null, {}], ['RemoveRecord', 'Publipostage_UserProbe', 3]]);
});

// Contrats 3.3 point 9 et 11.9 point 4c (décision du porteur, 03/11) : parmi les tables de l'app qui publie, un lien public ne lit que celles que son manifeste déclare.
test('contrats 11.9 point 4c : `publiclyReadable` ne vaut que pour les petites tables de l\'app que `lienPublic` nomme', () => {
  const fp = policyOf(form());
  assert.deepEqual(fp.lienPublic, ['FormPlus_Pub_*']);
  assert.equal(publiclyReadable(fp, 'FormPlus_Pub_12'), true);
  assert.equal(publiclyReadable(fp, 'formplus_pub_12'), true, 'la casse ne compte pas');
  assert.equal(publiclyReadable(fp, '_FormPlus_Pub_12'), true, 'ni les « _ » de tête (contrats 3.3, point 4)');
  assert.equal(publiclyReadable(fp, 'FormPlus_Formulaires'), false, 'la table qui garde la définition et la clé de partage de tous les formulaires');
  assert.equal(publiclyReadable(fp, 'FormPlus_Repondants'), false);
  assert.equal(publiclyReadable(fp, 'FormPlus_Zone'), false);
  assert.equal(publiclyReadable(fp, 'FormPlus_Pub'), false, 'le préfixe seul, sans « _ » ni numéro, n\'est pas une petite table');
  assert.equal(publiclyReadable(fp, 'Clients'), false, 'une table de la personne : la règle des tables de la personne reste celle de `lit`');
  assert.equal(publiclyReadable(fp, 'GFS_Pub_1'), false);
  assert.equal(publiclyReadable(fp, 'Publipostage_Pub_1'), false);
  assert.equal(publiclyReadable(fp, '_grist_Tables'), false);
  // Sans déclaration, aucune table de l'app n'est lisible par un lien public ; un « * » mal placé dans le manifeste ne désigne jamais les tables de l'app.
  const bare = { ...form(), permissions: { ...form().permissions } };
  delete bare.permissions.lienPublic;
  assert.deepEqual(policyOf(bare).lienPublic, []);
  assert.equal(publiclyReadable(policyOf(bare), 'FormPlus_Pub_12'), false);
  const star = policyOf({ ...form(), permissions: { ...form().permissions, lienPublic: { lit: ['*'], pourquoi: { fr: 'a', en: 'a' } } } });
  assert.equal(publiclyReadable(star, 'FormPlus_Formulaires'), false);
  assert.deepEqual(makePolicy({ ...form(), permissions: { ...form().permissions, lienPublic: { pourquoi: {} } } }).lienPublic, [], 'une déclaration sans liste ne couvre rien');
});

// ---------- contrats 3.4 point 9 : la colonne d'aide d'une Référence vers l'annuaire, sans « formules » ----------

const withReference = on => { const m = calendrier(); delete m.actions.lieux; m.actions.personnes = { choisir: true, ...(on ? { reference: true } : {}) }; return policyOf(m); };
// L'app qui déclare `actions.lieux.reference` seule (contrats 2.7, point 10 ; 5.4, point 21) : la même colonne d'aide, pas autre chose.
const withPlaces = on => { const m = calendrier(); m.actions.personnes = { choisir: true }; m.actions.lieux = on ? { reference: true } : {}; return policyOf(m); };
const refColumns = new Map([
  [40, { id: 'Personne', table: 'Evenements', type: 'Ref:Personnes' }],
  [41, { id: 'Equipe', table: 'Evenements', type: 'RefList:Personnes' }],
  [42, { id: 'Titre', table: 'Evenements', type: 'Text' }],
  [43, { id: 'Personne', table: 'Autre', type: 'Ref:Personnes' }],
  [44, { id: 'Cachee', table: 'Evenements', type: 'Ref:GFS_Filing' }],
  [45, { id: 'Chef', table: 'Evenements', type: 'Ref:Publipostage_Modeles' }],
]);
const display = (colRef, formula, table = 'Evenements') => [['SetDisplayFormula', table, null, colRef, formula]];

test('contrats 3.4 point 9 : avec actions.personnes.reference, la colonne d\'aide `$colonne.colonne` d\'une Référence passe sans « formules »', () => {
  const policy = withReference(true);
  assert.equal(policy.formules, false, 'l\'app n\'a pas la capacité « formules »');
  allowed(policy, display(40, '$Personne.Nom'), { columnRefs: refColumns });
  allowed(policy, display(41, '$Equipe.Nom'), { columnRefs: refColumns });
  const lot = [['AddColumn', 'Evenements', 'Personne', { type: 'Ref:Personnes', isFormula: false }], ...display(99, '$Personne.Nom')];
  assert.match(refused(policy, lot, { columnRefs: refColumns }).reason, /introuvable/, 'la colonne se crée d\'abord (Grist rend son numéro), la colonne d\'aide vient dans un second lot');
});

test('contrats 3.4 point 9 : sans la déclaration, le même lot reste refusé (la capacité « formules » le demande)', () => {
  assert.match(refused(withReference(false), display(40, '$Personne.Nom'), { columnRefs: refColumns }).reason, /formules/);
  assert.match(refused(withReference(false), display(40, '$Personne.Nom')).reason, /formules/);
});

test('contrats 3.4 point 9 : `actions.lieux.reference` seule laisse passer la colonne d\'aide `$colonne.colonne` ; sans elle ni `personnes.reference`, elle reste refusée ; toute autre forme aussi', () => {
  const policy = withPlaces(true);
  assert.equal(policy.formules, false, 'l\'app n\'a pas la capacité « formules »');
  allowed(policy, display(40, '$Personne.Nom'), { columnRefs: refColumns });
  assert.match(refused(withPlaces(false), display(40, '$Personne.Nom'), { columnRefs: refColumns }).reason, /formules/);
  for (const formula of ['$Personne.Nom + "x"', 'UPPER($Personne.Nom)', '$Personne.Poste.Nom']) {
    assert.match(refused(policy, display(40, formula), { columnRefs: refColumns }).reason, /formules/, `refusée : ${formula}`);
  }
  assert.match(refused(policy, display(42, '$Titre.Nom'), { columnRefs: refColumns }).reason, /n'est pas une Référence/, 'une colonne qui n\'est pas une Référence');
});

test('contrats 3.4 point 9 : toute autre formule d\'aide, une colonne qui n\'est pas une Référence ou une table que l\'app ne lit pas est refusée', () => {
  const policy = withReference(true);
  const no = (colRef, formula, table) => refused(policy, display(colRef, formula, table), { columnRefs: refColumns }).reason;
  for (const formula of ['$Personne.Nom + "x"', 'UPPER($Personne.Nom)', '$Personne.Nom.upper()', '$Personne.Poste.Nom', '$Personne', '$Personne.', '$$Personne.Nom', '$Personne.Nom ',
    '$Personne.Nom\nos.system()', '', 7, null]) assert.match(no(40, formula), /formules/, `refusée : ${JSON.stringify(formula)}`);
  assert.match(no(40, '$Equipe.Nom'), /colonne d'aide/, 'la formule doit viser la colonne même qu\'elle aide');
  assert.match(no(42, '$Titre.Nom'), /Référence/, 'une colonne de texte n\'a pas de colonne d\'aide');
  assert.match(no(43, '$Personne.Nom'), /colonne d'aide/, 'la colonne est d\'une autre table que celle du lot');
  assert.match(no(99, '$Personne.Nom'), /introuvable/, 'un numéro de colonne que le document ne connaît pas');
  assert.match(no(44, '$Cachee.Nom'), /ne lit pas/, 'une Référence vers une table de GFS : jamais');
  assert.match(no(45, '$Chef.Nom'), /ne lit pas/, 'une Référence vers la table d\'une autre app : l\'app ne la lit pas');
  assert.match(refused(policy, display(40, '$Personne.Nom')).reason, /introuvable/, 'sans la table des colonnes du document, rien ne passe');
});

test('contrats 3.4 point 9 : la déclaration ne donne pas les formules des colonnes ni des tables', () => {
  const policy = withReference(true);
  assert.match(refused(policy, [['AddColumn', 'Evenements', 'F', { formula: '$A + 1', isFormula: true }]], { columnRefs: refColumns }).reason, /formules/);
  assert.match(refused(policy, [['AddTable', 'T', [{ id: 'A' }, { id: 'B', formula: '1' }]]], { columnRefs: refColumns }).reason, /formules/);
});
