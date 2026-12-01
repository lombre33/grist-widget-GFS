// Le courtier devant un lot qui publie un formulaire (contrats 3.3, point 9) : l'accord de la personne avant d'ouvrir une table ou une colonne à qui aura le lien.
// Un faux Grist ne sert ici qu'à compter ce qui est lu et appliqué ; ce que Grist ouvre vraiment se mesure dans le labo et chez Form+.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { makeCallHandler } from '../js/broker/broker.js';
import { simulate } from '../js/broker/publication.js';
import { policyOf, form } from './helpers.mjs';

const PUBLISHED = '{"publish":true,"form":true}';
const NAMES = { _grist_Tables: 'tables', _grist_Tables_column: 'columns', _grist_Views_section: 'sections', _grist_Views_section_field: 'fields' };

// Un document en lignes ; `fetchTable` les rend par colonnes comme Grist, `applyUserActions` les rejoue (c'est ce que Grist ferait pour de bon).
function fakeDocument() {
  const document = {
    // `FormPlus_Pub_7` : la petite table d'une ligne d'UN formulaire de Form+ (consigne 013), que la Référence cachée `FormPlusDef` vise.
    tables: [{ id: 1, tableId: 'Reponses' }, { id: 3, tableId: 'FormPlus_Pub_7' }],
    columns: [
      { id: 10, parentId: 1, colId: 'Nom', type: 'Text', isFormula: false, formula: '', visibleCol: 0 },
      { id: 12, parentId: 1, colId: 'Statut', type: 'Text', isFormula: false, formula: '', visibleCol: 0 },
      { id: 13, parentId: 1, colId: 'FormPlusDef', type: 'Ref:FormPlus_Pub_7', isFormula: false, formula: '', visibleCol: 31 },
      { id: 31, parentId: 3, colId: 'Definition', type: 'Text', isFormula: false, formula: '', visibleCol: 0 },
    ],
    sections: [{ id: 100, tableRef: 1, shareOptions: '' }],
    fields: [{ id: 1000, parentId: 100, colRef: 10, widgetOptions: '' }],
  };
  const calls = { fetched: [], applied: [] };
  const columnar = rows => Object.fromEntries([...new Set(rows.flatMap(row => Object.keys(row)))].map(key => [key, rows.map(row => row[key])]));
  const port = {
    doc: {
      fetchTable: async tableId => { calls.fetched.push(tableId); return columnar(document[NAMES[tableId]]); },
      applyUserActions: async actions => { calls.applied.push(actions); Object.assign(document, simulate(document, actions)); return { retValues: [] }; },
    },
  };
  return { document, calls, port };
}

// Des tables que jamais un lien public n'ouvre : celle de GFS, celle d'une autre app, celle de l'app qui publie ; et `Dossiers`, qui a une Référence vers chacune d'elles et vers
// `Menus`, une table de la personne. Une section de formulaire non publiée sur chacune. Parmi les tables de l'app qui publie : `FormPlus_Formulaires` (la définition et la clé de
// partage de tous les formulaires) et `FormPlus_Repondants` ne sont pas déclarées lisibles par un lien public, la petite table `FormPlus_Pub_7` (table 3) l'est.
function addProtectedTables(document) {
  const column = (id, parentId, colId, type = 'Text', visibleCol = 0) => ({ id, parentId, colId, type, isFormula: false, formula: '', visibleCol });
  document.tables.push({ id: 5, tableId: 'GFS_Spaces' }, { id: 6, tableId: 'Publipostage_Modeles' }, { id: 7, tableId: 'Dossiers' }, { id: 8, tableId: 'Menus' },
    { id: 9, tableId: 'FormPlus_Formulaires' }, { id: 10, tableId: 'FormPlus_Repondants' });
  document.columns.push(column(51, 5, 'Nom'), column(61, 6, 'Nom'), column(81, 8, 'Nom'), column(91, 9, 'Definition'), column(101, 10, 'Email'),
    column(71, 7, 'Space', 'Ref:GFS_Spaces', 51), column(72, 7, 'Modele', 'Ref:Publipostage_Modeles', 61), column(73, 7, 'Menu', 'Ref:Menus', 81),
    column(74, 7, 'Tous', 'Ref:FormPlus_Formulaires', 91), column(75, 7, 'Qui', 'Ref:FormPlus_Repondants', 101), column(76, 7, 'Sien', 'Ref:FormPlus_Pub_7', 31));
  document.sections.push({ id: 101, tableRef: 5, shareOptions: '' }, { id: 102, tableRef: 6, shareOptions: '' }, { id: 103, tableRef: 3, shareOptions: '' }, { id: 104, tableRef: 7, shareOptions: '' });
}

function setup(overrides = {}, withProtected = false) {
  const fake = fakeDocument();
  if (withProtected) addProtectedTables(fake.document);
  const asked = [];
  const env = { policy: policyOf(form()), port: fake.port, level: 'full', readonly: false, declared: new Set(), onConfigure() {}, authorize: async opens => { asked.push(opens); return true; }, ...overrides };
  const apply = actions => makeCallHandler(env)({ iface: 'GristDocAPI', meth: 'applyUserActions', args: [actions, {}] });
  return { ...fake, asked, env, apply };
}
const publish = (id = 100) => [['UpdateRecord', '_grist_Views_section', id, { shareOptions: PUBLISHED }]];
const addDefinitionField = () => [['AddRecord', '_grist_Views_section_field', null, { parentId: 100, colRef: 13, widgetOptions: '{"formIsHidden":true}' }]];

test('un lot qui publie une section demande l\'accord, dit la table et les colonnes que le formulaire ne montre pas, puis passe', async () => {
  const { apply, asked, calls } = setup();
  await apply(publish());
  assert.equal(asked.length, 1);
  assert.deepEqual(asked[0].tables, [{ tableId: 'Reponses', shown: ['Nom'], unshown: ['Statut', 'FormPlusDef'] }]);
  assert.deepEqual(asked[0].reads, []);
  assert.equal(calls.applied.length, 1, 'le lot est appliqué une fois, après l\'accord');
});

test('si la personne refuse, le lot n\'est pas appliqué et l\'app reçoit GFS_ANNULE', async () => {
  const { apply, calls, document } = setup({ authorize: async () => false });
  await assert.rejects(() => apply(publish()), error => error.code === 'GFS_ANNULE');
  assert.equal(calls.applied.length, 0, 'rien n\'est envoyé à Grist');
  assert.equal(document.sections[0].shareOptions, '', 'le document est resté comme il était');
});

test('une ouverture déjà accordée ne se redemande pas ; une ouverture de plus se demande', async () => {
  const { apply, asked } = setup();
  await apply(publish());
  await apply(publish());
  assert.equal(asked.length, 1, 'le même lot rejoué n\'ouvre rien de plus');
  await apply(addDefinitionField());
  assert.equal(asked.length, 2);
  assert.deepEqual(asked[1].reads, [{ tableId: 'FormPlus_Pub_7', colId: 'Definition' }], 'le champ Référence ouvre la lecture de la colonne affichée, ici celle de la petite table de CE formulaire');
  assert.deepEqual(asked[1].tables, []);
});

test('sans moyen de demander l\'accord, le courtier refuse de publier', async () => {
  const { apply, calls } = setup({ authorize: undefined });
  await assert.rejects(() => apply(publish()), error => error.code === 'GFS_REFUSE' && /accord/.test(error.message));
  assert.equal(calls.applied.length, 0);
});

test('un lot qui ne publie rien ne lit rien et ne demande rien', async () => {
  const { apply, asked, calls } = setup();
  await apply([['AddRecord', 'FormPlus_Formulaires', null, { Nom: 'a', Definition: '{}' }]]);
  assert.equal(asked.length, 0);
  assert.deepEqual(calls.fetched, []);
  assert.equal(calls.applied.length, 1);
});

test('un lot que le filtre refuse ne demande rien non plus', async () => {
  const { apply, asked, calls } = setup();
  await assert.rejects(() => apply([['UpdateRecord', '_grist_Views_section', 100, { shareOptions: PUBLISHED, options: '{}' }]]), error => error.code === 'GFS_REFUSE');
  assert.equal(asked.length, 0);
  assert.equal(calls.applied.length, 0);
});

test('les lots qui publient passent l\'un après l\'autre : le second est jugé sur un document où le premier est déjà posé', async () => {
  const waiting = [];
  const { apply, asked, calls } = setup({ authorize: opens => new Promise(resolve => { waiting.push(() => resolve(true)); asked.push(opens); }) });
  const first = apply(publish());
  const second = apply(publish());
  await new Promise(resolve => setTimeout(resolve, 20));
  assert.equal(waiting.length, 1, 'une seule demande à la fois');
  waiting[0]();
  await Promise.all([first, second]);
  assert.equal(asked.length, 1, 'le second lot n\'ouvre plus rien : pas de seconde demande');
  assert.equal(calls.applied.length, 2);
});

test('en lecture seule, rien n\'est demandé : l\'écriture est refusée avant', async () => {
  const { apply, asked } = setup({ readonly: true });
  await assert.rejects(() => apply(publish()), error => error.code === 'GFS_LECTURE_SEULE');
  assert.equal(asked.length, 0);
});

test('une structure illisible refuse le lot au lieu de le laisser passer', async () => {
  const { apply, calls, port } = setup();
  port.doc.fetchTable = async () => { throw new Error('Access not granted'); };
  await assert.rejects(() => apply(publish()), error => error.code === 'GFS_REFUSE' && /illisible/.test(error.message));
  assert.equal(calls.applied.length, 0);
});

test('une table de GFS, d\'une autre app ou de l\'app qui publie n\'est jamais ouverte à l\'ajout : refus, sans demander l\'accord', async () => {
  for (const [section, why] of [[101, /réservée à GFS/], [102, /autre app/], [103, /table de l'app/]]) {
    const { apply, asked, calls } = setup({}, true);
    await assert.rejects(() => apply(publish(section)), error => error.code === 'GFS_REFUSE' && why.test(error.message) && /à l'ajout/.test(error.message), `section ${section}`);
    assert.equal(asked.length, 0, 'la personne n\'est pas sollicitée');
    assert.equal(calls.applied.length, 0, 'rien n\'est envoyé à Grist');
  }
});

test('une Référence vers une table de GFS ou d\'une autre app ne rend jamais sa colonne lisible : refus, sans demander l\'accord', async () => {
  for (const [colRef, name] of [[71, 'GFS_Spaces'], [72, 'Publipostage_Modeles']]) {
    const { apply, asked, calls } = setup({}, true);
    await apply([['AddRecord', '_grist_Views_section_field', null, { parentId: 104, colRef, widgetOptions: '' }]]);
    const before = calls.applied.length;
    await assert.rejects(() => apply(publish(104)), error => error.code === 'GFS_REFUSE' && error.message.includes(name) && /à la lecture/.test(error.message), name);
    assert.equal(asked.length, 0);
    assert.equal(calls.applied.length, before, 'la publication n\'est pas envoyée');
  }
});

test('l\'app ne peut pas ouvrir au public ce qu\'elle ne pourrait pas écrire, ni lire, elle-même', async () => {
  const permissions = form().permissions;
  const noWrite = setup({ policy: policyOf({ ...form(), permissions: { ...permissions, ecrit: [] } }) });
  await assert.rejects(() => noWrite.apply(publish()), error => error.code === 'GFS_REFUSE' && /Reponses/.test(error.message) && /ecrit/.test(error.message));
  assert.equal(noWrite.asked.length, 0);
  const noRead = setup({ policy: policyOf({ ...form(), permissions: { ...permissions, lit: [] } }) }, true);
  await noRead.apply([['AddRecord', '_grist_Views_section_field', null, { parentId: 104, colRef: 73, widgetOptions: '' }]]);
  await assert.rejects(() => noRead.apply(publish(104)), error => error.code === 'GFS_REFUSE' && /Menus/.test(error.message) && /à la lecture/.test(error.message));
  assert.equal(noRead.asked.length, 0);
});

// Décision du porteur, 03/11 (contrats 3.3 point 9 et 11.9 point 4c) : parmi les tables de l'app qui publie, un lien public ne lit que les petites tables que son manifeste
// déclare (`permissions.lienPublic`, pour Form+ : `FormPlus_Pub_*`, la définition d'UN formulaire). Toute autre est refusée sans demander à la personne.
const addField = (colRef, section = 104) => [['AddRecord', '_grist_Views_section_field', null, { parentId: section, colRef, widgetOptions: '' }]];

test('la table qui garde la définition et la clé de partage de tous les formulaires de Form+, ou toute autre table de l\'app non déclarée, n\'est jamais lisible par un lien public : refus, sans demander l\'accord', async () => {
  for (const [colRef, name] of [[74, 'FormPlus_Formulaires'], [75, 'FormPlus_Repondants']]) {
    const { apply, asked, calls } = setup({}, true);
    await apply(addField(colRef));
    const before = calls.applied.length;
    await assert.rejects(() => apply(publish(104)), error => error.code === 'GFS_REFUSE' && error.message.includes(name) && /à la lecture/.test(error.message) && /permissions\.lienPublic/.test(error.message), name);
    assert.equal(asked.length, 0, 'la personne n\'est pas sollicitée');
    assert.equal(calls.applied.length, before, 'la publication n\'est pas envoyée');
  }
});

test('le même champ Référence ajouté à une section déjà publiée est refusé de même : la lecture de FormPlus_Formulaires ne passe plus par l\'accord', async () => {
  const { apply, asked, calls, document } = setup({}, true);
  await apply(publish(104));
  assert.equal(asked.length, 1, 'la publication demande l\'accord : la table Dossiers reçoit des lignes');
  const applied = calls.applied.length;
  await assert.rejects(() => apply(addField(74)), error => error.code === 'GFS_REFUSE' && /FormPlus_Formulaires/.test(error.message) && /à la lecture/.test(error.message));
  assert.equal(asked.length, 1, 'aucune seconde demande');
  assert.equal(calls.applied.length, applied, 'le champ n\'est pas posé');
  assert.equal(document.fields.some(field => field.colRef === 74), false);
});

test('la petite table d\'UN formulaire, que le manifeste déclare (FormPlus_Pub_*), passe encore par l\'accord de la personne, et elle seule', async () => {
  const { apply, asked, document } = setup({}, true);
  await apply(addField(76));
  await apply(publish(104));
  assert.equal(asked.length, 1);
  assert.deepEqual(asked[0].reads, [{ tableId: 'FormPlus_Pub_7', colId: 'Definition' }], 'la fenêtre dit la colonne de la petite table');
  assert.deepEqual(asked[0].tables.map(table => table.tableId), ['Dossiers']);
  assert.match(document.sections.find(section => section.id === 104).shareOptions, /publish/);
});

test('sans `lienPublic` dans son manifeste, aucune table de l\'app qui publie n\'est lisible par un lien public', async () => {
  const bare = { ...form(), permissions: { ...form().permissions } };
  delete bare.permissions.lienPublic;
  const { apply, asked, calls } = setup({ policy: policyOf(bare) }, true);
  await apply(addField(76));
  const before = calls.applied.length;
  await assert.rejects(() => apply(publish(104)), error => error.code === 'GFS_REFUSE' && /FormPlus_Pub_7/.test(error.message) && /à la lecture/.test(error.message));
  assert.equal(asked.length, 0);
  assert.equal(calls.applied.length, before);
});


test('un lot que Grist a appliqué est dit à GFS (`onApplied`, avec les actions et ce que Grist a rendu), sans que cela puisse faire échouer l\'appel de l\'app', async () => {
  const told = [];
  const { apply, env } = setup({ onApplied: (actions, result) => told.push([actions, result]) });
  env.port.doc.applyUserActions = async () => ({ retValues: [21] });
  const actions = [['AddRecord', 'FormPlus_Formulaires', null, { Nom: 'a', Definition: '{}' }]];
  assert.deepEqual(await apply(actions), { retValues: [21] }, 'l\'app reçoit la réponse de Grist telle quelle');
  assert.deepEqual(told, [[actions, { retValues: [21] }]]);

  const failing = setup({ onApplied: () => { throw new Error('rangement'); } });
  const warnings = [];
  const original = console.warn;
  console.warn = (...args) => warnings.push(String(args[0]));
  try {
    await failing.apply([['AddRecord', 'FormPlus_Formulaires', null, { Nom: 'b', Definition: '{}' }]]);
  } finally {
    console.warn = original;
  }
  assert.equal(warnings.length, 1, 'ce que GFS en fait peut échouer : un avertissement, pas une erreur pour l\'app');
});

test('un lot refusé par le filtre ou par la personne n\'est pas dit comme appliqué ; un lot qui publie l\'est, après l\'accord', async () => {
  const told = [];
  const refused = setup({ onApplied: actions => told.push(actions) });
  await assert.rejects(() => refused.apply([['AddRecord', 'GFS_Spaces', null, { Name: 'x' }]]), error => error.code === 'GFS_REFUSE');
  const declined = setup({ authorize: async () => false, onApplied: actions => told.push(actions) });
  await assert.rejects(() => declined.apply(publish()), error => error.code === 'GFS_ANNULE');
  assert.deepEqual(told, [], 'rien n\'a été appliqué : rien à dire');
  const agreed = setup({ onApplied: actions => told.push(actions) });
  await agreed.apply(publish());
  assert.equal(told.length, 1, 'le lot qui publie, une fois accordé et appliqué, est dit aussi');
});

// L'import en coulisse (js/broker/quiet-import.js) : une app que la personne ne voit pas ne crée pas de table à son insu.
const createTable = (name = 'FormPlus_Neuve') => [['AddTable', name, [{ id: 'Nom', type: 'Text' }]]];

test('une session qui sait demander (`agreeTables`) : un lot qui crée une table ne passe qu\'avec l\'accord, et la question dit les noms des tables', async () => {
  const names = [];
  const agreed = setup({ agreeTables: async tables => { names.push(tables); return true; } });
  await agreed.apply([...createTable('FormPlus_Neuve'), ...createTable('FormPlus_Autre')]);
  assert.deepEqual(names, [['FormPlus_Neuve', 'FormPlus_Autre']]);
  assert.equal(agreed.calls.applied.length, 1, 'le lot est appliqué une fois, après l\'accord');
  const declined = setup({ agreeTables: async () => false });
  await assert.rejects(() => declined.apply(createTable()), error => error.code === 'GFS_ANNULE');
  assert.equal(declined.calls.applied.length, 0, 'refusé : rien n\'est appliqué');
});

test('`agreeTables` ne demande rien quand le lot ne crée pas de table, ni à une session qui ne sait pas demander ; un lot que le filtre refuse n\'est pas demandé non plus', async () => {
  const names = [];
  const asking = setup({ agreeTables: async tables => { names.push(tables); return true; } });
  await asking.apply([['AddRecord', 'FormPlus_Reponses', null, { Nom: 'a' }]]);
  assert.deepEqual(names, [], 'des lignes ne sont pas des tables');
  await assert.rejects(() => asking.apply(createTable('GFS_Neuve')), error => error.code === 'GFS_REFUSE');
  assert.deepEqual(names, [], 'refusé par le filtre : la personne n\'est pas dérangée');
  const plain = setup();
  await plain.apply(createTable());
  assert.equal(plain.calls.applied.length, 1, 'une session ordinaire crée sa table comme avant');
});
