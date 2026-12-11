// Le fichier qu'une app crée après « Nouveau », « Depuis un modèle » ou « Importer » va dans le dossier où la personne était (js/broker/created-files.js ; contrats 5.4, point 1).
// Un faux rangement note ce qu'on lui demande ; ce que Grist rend à l'ajout (`retValues`) et ce que la vraie app écrit se mesurent dans un vrai Grist (labo/run-nouveau-ici.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { CreatedFiles, createdRows } from '../js/broker/created-files.js';

const MANIFEST = { id: 'publipostage', fichiers: [{ table: 'Publipostage_Templates', canonique: 'Publipostage_Modeles' }] };
const add = (table, id = null) => ['AddRecord', table, id, { Nom: 'Neuf' }];

function setup(overrides = {}) {
  const placed = [];
  const log = { done: 0 };
  const created = new CreatedFiles({ manifestOf: () => MANIFEST, place: async entries => { placed.push(entries); }, done: () => { log.done++; }, ...overrides });
  const session = { id: 'publipostage' };
  const creation = (folder = 'Contrats/2026', raison = 'nouveau') => ({ fichier: null, type: 'document', dossier: folder, raison });
  return { created, placed, log, session, creation };
}
const settle = () => new Promise(resolve => setImmediate(resolve));

test('createdRows : les numéros des lignes ajoutées aux tables de fichiers de l\'app, sous le nom du document ou celui du manifeste ; rien d\'autre', () => {
  assert.deepEqual(createdRows(MANIFEST, [add('Publipostage_Templates')], { retValues: [7] }), [7]);
  assert.deepEqual(createdRows(MANIFEST, [add('Publipostage_Modeles')], { retValues: [8] }), [8], 'le nom que le manifeste garde compte aussi');
  assert.deepEqual(createdRows(MANIFEST, [['BulkAddRecord', 'Publipostage_Templates', [null, null], { Nom: ['a', 'b'] }]], { retValues: [[9, 10]] }), [9, 10]);
  assert.deepEqual(createdRows(MANIFEST, [add('Autre'), add('Publipostage_Templates')], { retValues: [1, 5] }), [5], 'une autre table ne compte pas ; les numéros suivent les actions');
  assert.deepEqual(createdRows(MANIFEST, [['UpdateRecord', 'Publipostage_Templates', 3, {}]], { retValues: [null] }), [], 'une mise à jour ne crée rien');
  assert.deepEqual(createdRows(MANIFEST, [add('Publipostage_Templates')], { retValues: [] }), [], 'Grist ne rend aucun numéro : rien à ranger');
  assert.deepEqual(createdRows(MANIFEST, [add('Publipostage_Templates')], undefined), []);
  assert.deepEqual(createdRows({ id: 'bi' }, [add('Publipostage_Templates')], { retValues: [1] }), [], 'une app sans `fichiers` n\'a pas de fichier à ranger');
  assert.deepEqual(createdRows(MANIFEST, 'pas une liste', { retValues: [1] }), []);
});

// Un document qui n'a encore aucune table de l'app : le manifeste que GFS rend est adapté au schéma lu AVANT la création, donc au nom du manifeste, alors que l'app crée (et
// remplit) la table sous son nom anglais. Retour de Publipostage+ du 02/12 : la première ligne disait « n'a enregistré aucun modèle » alors que le modèle était écrit.
const BEFORE_CREATION = {
  id: 'publipostage',
  noms: { Publipostage_Modeles: { aussi: ['Publipostage_Templates'] } },
  fichiers: [{ table: 'Publipostage_Modeles', canonique: 'Publipostage_Modeles' }],
};

test('createdRows : le premier ajout de l\'app, sous son nom anglais, est reconnu quand le schéma a été lu avant la création de ses tables', () => {
  assert.deepEqual(createdRows(BEFORE_CREATION, [add('Publipostage_Templates')], { retValues: [1] }), [1]);
  assert.deepEqual(createdRows(BEFORE_CREATION, [add('Publipostage_Modeles')], { retValues: [2] }), [2], 'le nom du manifeste compte toujours');
  assert.deepEqual(createdRows(BEFORE_CREATION, [add('Publipostage_Autre')], { retValues: [3] }), [], 'un nom que `noms` ne donne pas à cette table ne compte pas');
  const created = [['AddTable', 'Publipostage_Templates', []], add('Publipostage_Templates'), ['AddTable', 'Publipostage_UserProbe', []]];
  assert.deepEqual(createdRows(BEFORE_CREATION, created, { retValues: [{ table: 'Publipostage_Templates' }, 1, {}] }), [1], 'la création de la table ne compte pas, la ligne oui');
});

test('« Importer » dans un document sans table de l\'app : la première ligne que l\'app écrit sous son nom anglais est reconnue, la création n\'attend plus', async () => {
  const placed = [];
  const created = new CreatedFiles({ manifestOf: () => BEFORE_CREATION, place: async entries => { placed.push(entries); }, done: () => {} });
  const session = { id: 'publipostage' };
  created.opened('publipostage', { fichier: null, type: 'document', dossier: 'Contrats', raison: 'importer', importation: { valeur: 'markdown', fichier: {} } }, session);
  assert.equal(created.waiting, true);
  created.written(session, [add('Publipostage_Templates')], { retValues: [1] });
  assert.equal(created.waiting, false, 'l\'écriture est reconnue : « n\'a enregistré aucun modèle » ne se dit plus');
  await settle();
  assert.deepEqual(placed, [[{ app: 'publipostage', file: '1', pinned: false, folder: 'Contrats' }]]);
});

test('« Nouveau », un modèle de départ et « Importer » : le premier fichier que l\'app crée est rangé dans le dossier retenu, une seule fois, et la liste est prévenue', async () => {
  for (const raison of ['nouveau', 'modele', 'importer']) {
    const { created, placed, log, session, creation } = setup();
    const opening = creation('Contrats/2026', raison);
    if (raison === 'modele') opening.modele = { id: 'facture' };
    if (raison === 'importer') opening.importation = { valeur: 'excel', fichier: {} };
    created.opened('publipostage', opening, session);
    created.written(session, [add('Publipostage_Templates')], { retValues: [12] });
    await settle();
    assert.deepEqual(placed, [[{ app: 'publipostage', file: '12', pinned: false, folder: 'Contrats/2026' }]], `${raison} : le fichier neuf va où la personne était`);
    assert.equal(log.done, 1, `${raison} : l'explorateur relit la liste`);
    created.written(session, [add('Publipostage_Templates')], { retValues: [13] });
    await settle();
    assert.equal(placed.length, 1, `${raison} : le fichier suivant n'est pas celui de « Nouveau »`);
  }
});

test('plusieurs fichiers d\'un même lot (une importation) vont tous dans le dossier ; un dossier d\'espace est un chemin comme un autre pour le rangement', async () => {
  const { created, placed, session, creation } = setup();
  created.opened('publipostage', creation('Espaces/Achats/Contrats'), session);
  created.written(session, [['BulkAddRecord', 'Publipostage_Templates', [null, null], { Nom: ['a', 'b'] }]], { retValues: [[4, 5]] });
  await settle();
  assert.deepEqual(placed, [[{ app: 'publipostage', file: '4', pinned: false, folder: 'Espaces/Achats/Contrats' }, { app: 'publipostage', file: '5', pinned: false, folder: 'Espaces/Achats/Contrats' }]]);
});

test('à la racine, rien à ranger ; l\'attente est pourtant consommée : un fichier d\'après n\'ira pas dans un dossier ancien', async () => {
  const { created, placed, session, creation } = setup();
  created.opened('publipostage', creation('Contrats'), session);
  created.opened('publipostage', creation(''), session); // la personne refait « Nouveau », cette fois à la racine
  created.written(session, [add('Publipostage_Templates')], { retValues: [1] });
  await settle();
  assert.deepEqual(placed, [], 'rien n\'est écrit à la racine');
  created.written(session, [add('Publipostage_Templates')], { retValues: [2] });
  await settle();
  assert.deepEqual(placed, [], 'le dossier d\'avant est oublié');
});

test('rien n\'est rangé sans création demandée, pour une autre app, une autre session, ni après un autre geste (ouvrir un fichier, lire un PDF, insérer une personne)', async () => {
  const { created, placed, session, creation } = setup();
  created.written(session, [add('Publipostage_Templates')], { retValues: [1] });
  created.opened('publipostage', creation('A'), session);
  created.written({ id: 'form' }, [add('Publipostage_Templates')], { retValues: [2] });
  created.written({ id: 'publipostage' }, [add('Publipostage_Templates')], { retValues: [3] }); // une autre session de la même app (cadre rouvert)
  await settle();
  assert.deepEqual(placed, [], 'ni une autre app, ni une autre session ne prennent l\'attente');
  const others = [{ fichier: { id: '3', type: 'document' }, type: 'document', dossier: 'A', raison: 'explorateur' }, { fichier: null, type: 'pdf', dossier: 'A', raison: 'lire', lecture: { id: 'p' } },
    { fichier: null, type: null, dossier: '', raison: 'personne', personne: { nom: 'Léa' } }, null];
  for (const opening of others) {
    created.opened('publipostage', creation('A'), session);
    created.opened('publipostage', opening, session);
    created.written(session, [add('Publipostage_Templates')], { retValues: [4] });
  }
  await settle();
  assert.deepEqual(placed, [], 'un autre geste fait oublier la création en attente');
  created.opened('publipostage', creation('A'), session);
  created.written(session, [add('Publipostage_Templates'), ['UpdateRecord', 'Publipostage_Templates', 1, {}]], { retValues: [null, null] });
  await settle();
  assert.deepEqual(placed, [], 'un lot sans numéro rendu ne range rien et garde l\'attente');
  created.written(session, [add('Publipostage_Templates')], { retValues: [6] });
  await settle();
  assert.equal(placed.length, 1, 'l\'attente est encore là pour le vrai ajout');
});

test('un rangement qui échoue ne fait pas échouer l\'app : un avertissement, le fichier reste à la racine', async () => {
  const warnings = [];
  const original = console.warn;
  console.warn = (...args) => warnings.push(args[0]);
  try {
    const { created, session, creation, log } = setup({ place: async () => { throw new Error('Grist refuse'); } });
    created.opened('publipostage', creation('A'), session);
    assert.doesNotThrow(() => created.written(session, [add('Publipostage_Templates')], { retValues: [1] }));
    await settle();
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /n'a pas pu être rangé/);
    assert.equal(log.done, 0, 'rien à relire : rien n\'a été rangé');
  } finally {
    console.warn = original;
  }
});

test('`waiting`, `cancel` et `settled` : l\'import en coulisse voit si l\'app a écrit, oublie l\'attente, et attend la fin du rangement', async () => {
  let release;
  const gate = new Promise(resolve => { release = resolve; });
  const { created, placed, session, creation } = setup({ place: async entries => { await gate; placed.push(entries); } });
  assert.equal(created.waiting, false, 'rien n\'attend au départ');
  const opening = { ...creation('Archives', 'importer-en-coulisse'), importation: { valeur: 'markdown', fichier: {} } };
  created.opened('publipostage', opening, session);
  assert.equal(created.waiting, true, 'une raison d\'import en coulisse attend l\'écriture comme « Importer »');
  created.written(session, [add('Publipostage_Templates')], { retValues: [4] });
  assert.equal(created.waiting, false, 'l\'écriture vue : plus d\'attente');
  let shelved = false;
  const settled = created.settled().then(() => { shelved = true; });
  await settle();
  assert.equal(shelved, false, 'le rangement n\'est pas fini : `settled` attend');
  release();
  await settled;
  assert.deepEqual(placed, [[{ app: 'publipostage', file: '4', pinned: false, folder: 'Archives' }]]);
  created.opened('publipostage', creation('Autre'), session);
  created.cancel();
  assert.equal(created.waiting, false, '`cancel` oublie l\'attente');
  created.written(session, [add('Publipostage_Templates')], { retValues: [5] });
  await created.settled();
  assert.equal(placed.length, 1, 'ce que l\'app écrit après l\'oubli n\'est pas rangé');
});

// Décision du porteur du 03/12 (un texte perdu dans un « Nouveau » jamais enregistré) : le fichier que l'app écrit est celui que la personne a sous les yeux. GFS le retient
// comme fichier ouvert, pour que la reprise après un rechargement rouvre CE fichier dans l'app, avec ce qu'elle en avait écrit, et non l'explorateur.
test('le fichier neuf devient le fichier ouvert, une fois rangé, une seule fois, avec l\'app et la session qui l\'ont créé', async () => {
  const calls = [];
  const order = [];
  const { created, session, creation } = setup({
    place: async () => { order.push('range'); },
    adopt: async (app, id, from) => { order.push('adopte'); calls.push([app, id, from]); },
  });
  created.opened('publipostage', creation('Contrats'), session);
  created.written(session, [add('Publipostage_Templates')], { retValues: [12] });
  await created.settled();
  assert.deepEqual(calls, [['publipostage', 12, session]], 'le numéro rendu par Grist, l\'app et la session');
  assert.deepEqual(order, ['range', 'adopte'], 'rangé d\'abord : la liste que GFS relit montre le fichier à sa place');
  created.written(session, [add('Publipostage_Templates')], { retValues: [13] });
  await created.settled();
  assert.equal(calls.length, 1, 'le fichier suivant n\'est pas celui de « Nouveau »');
});

test('à la racine aussi (rien à ranger) ; « Nouveau », un modèle de départ et « Importer » retiennent tous le fichier neuf', async () => {
  for (const [raison, folder] of [['nouveau', ''], ['modele', ''], ['importer', 'A'], ['nouveau', 'A/B']]) {
    const calls = [];
    const { created, session, creation } = setup({ adopt: async (app, id) => { calls.push([app, id]); } });
    created.opened('publipostage', { ...creation(folder, raison), ...(raison === 'modele' ? { modele: { id: 'x' } } : {}), ...(raison === 'importer' ? { importation: { valeur: 'excel', fichier: {} } } : {}) }, session);
    created.written(session, [add('Publipostage_Templates')], { retValues: [3] });
    await created.settled();
    assert.deepEqual(calls, [['publipostage', 3]], `${raison} dans « ${folder} »`);
  }
});

test('plusieurs fichiers d\'un même lot : aucun n\'est « le » fichier ouvert ; un import en coulisse n\'ouvre rien', async () => {
  const calls = [];
  const { created, session, creation } = setup({ adopt: async (app, id) => { calls.push([app, id]); } });
  created.opened('publipostage', creation('A', 'importer'), session);
  created.written(session, [['BulkAddRecord', 'Publipostage_Templates', [null, null], { Nom: ['a', 'b'] }]], { retValues: [[4, 5]] });
  await created.settled();
  assert.deepEqual(calls, [], 'deux fichiers : aucun n\'est retenu');
  created.opened('publipostage', { ...creation('A', 'importer-en-coulisse'), importation: { valeur: 'markdown', fichier: {} } }, session);
  created.written(session, [add('Publipostage_Templates')], { retValues: [6] });
  await created.settled();
  assert.deepEqual(calls, [], 'un fichier déposé dans l\'explorateur n\'est pas celui que la personne a sous les yeux');
});

test('un retour qui échoue ne fait pas échouer l\'app : un avertissement, le fichier reste rangé', async () => {
  const warnings = [];
  const original = console.warn;
  console.warn = (...args) => warnings.push(args[0]);
  try {
    const { created, placed, session, creation } = setup({ adopt: async () => { throw new Error('plus de session'); } });
    created.opened('publipostage', creation('A'), session);
    assert.doesNotThrow(() => created.written(session, [add('Publipostage_Templates')], { retValues: [1] }));
    await created.settled();
    assert.equal(placed.length, 1, 'le rangement a eu lieu');
    assert.equal(warnings.length, 1);
    assert.match(warnings[0], /retenu comme fichier ouvert/);
  } finally {
    console.warn = original;
  }
});

// 11/12 (« j'ai créé un calendrier depuis GFS en faisant Nouveau et il n'apparaît pas dans l'explorateur ») : une app déjà ouverte qui demande d'abord un nom (Calendrier+,
// « Nouvel agenda ») ne répond à `ouvrir` qu'une fois son fichier écrit ; l'attente se pose donc avant la réponse, et l'adoption du fichier neuf attend cette réponse.
test('`opened` rend l\'attente posée ; `abandon` la retire (l\'app a refusé) et rend celle d\'avant ; sans effet quand l\'écriture l\'a déjà prise', async () => {
  const { created, placed, session, creation } = setup();
  const first = created.opened('publipostage', creation('A'), session);
  const second = created.opened('publipostage', creation('B'), session);
  assert.ok(first && second);
  created.abandon(first); // une attente remplacée : l'ancien billet n'en retire pas une autre
  assert.equal(created.waiting, true);
  created.abandon(second);
  assert.equal(created.waiting, true, 'l\'attente d\'avant revient');
  created.written(session, [add('Publipostage_Templates')], { retValues: [1] });
  await settle();
  assert.deepEqual(placed, [[{ app: 'publipostage', file: '1', pinned: false, folder: 'A' }]]);
  created.abandon(first);
  assert.equal(created.waiting, false, 'rien ne revient après l\'écriture');
  assert.equal(created.opened('publipostage', null, session), null, 'un autre geste que la création ne laisse aucune attente');
  assert.equal(created.waiting, false);
});

test('la réponse de l\'app vient APRÈS l\'écriture de son fichier : il est rangé dans le dossier, puis devient le fichier ouvert, une fois la réponse donnée', async () => {
  const order = [];
  let answer;
  const answered = new Promise(resolve => { answer = resolve; });
  const { created, session, creation } = setup({ place: async () => { order.push('range'); }, adopt: async () => { order.push('adopte'); } });
  created.opened('publipostage', { ...creation('Réunions'), type: 'agenda' }, session, answered);
  created.written(session, [add('Publipostage_Templates')], { retValues: [8] });
  await settle();
  assert.deepEqual(order, ['range'], 'rangé tout de suite ; le fichier n\'est pas encore « ouvert » : l\'app n\'a pas répondu');
  answer(true);
  await created.settled();
  assert.deepEqual(order, ['range', 'adopte']);
});
