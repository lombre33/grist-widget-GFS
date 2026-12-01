// La lecture des fichiers pour l'explorateur (js/explorer/explorer-data.js, contrats 2.4 et 6.4) : le rangement de GFS passe devant celui de l'app, et un rangement
// illisible ne cache aucun fichier. Le port est une doublure ; ce que Grist rend vraiment se mesure dans le labo (run-explorer.mjs, run-ranger.mjs).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadFiles, loadAttachments } from '../js/explorer/explorer-data.js';
import { filesEntry } from '../js/files/gfs-files.js';
import { sumWeights } from '../js/weight/weight.js';
import { publipostage } from './helpers.mjs';

const manifest = publipostage();
const spec = manifest.fichiers[0];
// Une app qui tient son rangement mais ne laisse pas GFS l'écrire (sans `rangement.ecriture`) : celui de GFS passe devant le sien (6.4, point 5).
const legacy = (() => { const copy = structuredClone(manifest); delete copy.fichiers[0].rangement.ecriture; return copy; })();

const tables = () => ({
  [spec.table]: { id: [1, 2], Nom: ['Convocation', 'Attestation'], TypeModele: ['', ''], DateModif: [0, 0], ModifiePar: ['', ''] },
  [spec.rangement.table]: { id: [1, 2], Utilisateur: ['', ''], ModeleId: [1, 2], Dossier: ['Formation', 'Formation'], Epingle: [true, false] },
  gfs_filing: { id: [1, 2], User: ['@document', ''], App: ['gfs', 'publipostage'], File: ['apps', '2'], Favorite: [false, true], Folder: ['', 'Archives'] },
});

function port(data, { broken = null } = {}) {
  return { doc: {
    listTables: async () => Object.keys(data),
    fetchTable: async name => { if (name === broken) throw new Error('accès refusé'); if (!data[name]) throw new Error(`table inconnue ${name}`); return data[name]; },
  } };
}

test('app sans `ecriture` : le rangement de GFS passe devant celui de l\'app (nom de table sans tenir compte de la casse) ; sans ligne de GFS, celui de l\'app reste', async () => {
  const { files, problems } = await loadFiles(port(tables()), [{ manifest: legacy }], '');
  const of = id => files.find(file => file.id === id);
  assert.deepEqual(problems, []);
  assert.deepEqual([of('1').folder, of('1').pinned], ['Formation', true]);
  assert.deepEqual([of('2').folder, of('2').pinned], ['Archives', true]);
});

test('le rangement de GFS d\'une autre personne ne s\'applique pas', async () => {
  const { files } = await loadFiles(port(tables()), [{ manifest }], 'quelqu.un@exemple.org');
  assert.deepEqual(files.map(file => [file.id, file.folder, file.pinned]), [['1', '', false], ['2', '', false]]);
});

test('un rangement de GFS illisible ne cache aucun fichier : ils restent à leur place d\'avant, et la console le dit', async () => {
  const warn = console.warn;
  const warned = [];
  console.warn = (...args) => warned.push(args[0]);
  try {
    const { files, problems } = await loadFiles(port(tables(), { broken: 'gfs_filing' }), [{ manifest }], '');
    assert.deepEqual(files.map(file => [file.id, file.folder]), [['1', 'Formation'], ['2', 'Formation']]);
    assert.deepEqual(problems, []);
    assert.deepEqual(warned, ['GFS : le rangement de GFS est illisible']);
  } finally { console.warn = warn; }
});

test('les fichiers à la corbeille sont rendus à part : `files` ne montre que les vivants (ce que lisent « choisir » et « ouvrir »), `trash` les supprimés, avec leur dossier de retour', async () => {
  const data = {
    GFS_Files: { id: [1, 2, 3], FileId: ['aa', 'bb', 'cc'], Name: ['A.pdf', 'B.pdf', 'C.pdf'], Type: ['pdf', 'pdf', 'pdf'], Date: [10, 20, 30], Author: ['', '', ''], DeletedAt: [null, 1762000000, null], DeletedBy: ['', 'paul@exemple.fr', ''] },
    gfs_filing: { id: [1], User: [''], App: ['gfs-fichiers'], File: ['bb'], Favorite: [true], Folder: ['Factures'] },
  };
  const found = await loadFiles(port(data), [filesEntry()], '');
  assert.deepEqual(found.files.map(file => file.key), ['gfs-fichiers:aa', 'gfs-fichiers:cc']);
  assert.deepEqual(found.trash.map(file => [file.key, file.trashed, file.folder]), [['gfs-fichiers:bb', { ts: 1762000000, by: 'paul@exemple.fr' }, 'Factures']]);
  assert.deepEqual(found.problems, []);
  assert.equal(found.stats.rows, 3);
});

test('sans fichier à la corbeille, ou avec des apps seulement : `trash` est vide', async () => {
  const found = await loadFiles(port(tables()), [{ manifest }], '');
  assert.deepEqual([found.files.length, found.trash], [2, []]);
});

test('les fichiers d\'une app mis à la corbeille ne sont plus dans sa table : ils se lisent dans GFS_Trash, gardent leur dossier (celui du rangement de l\'app), et ne se mêlent jamais aux vivants', async () => {
  const data = tables();
  data.GFS_Trash = {
    id: [5, 6], App: ['publipostage', 'form'], Table: [spec.table, spec.table], FileId: ['9', '9'], Name: ['Relance', 'D\'une autre app'], Type: ['email', ''], Date: [300, null], Author: ['', ''],
    DeletedAt: [1762000000, 1762000000], DeletedBy: ['paul@exemple.fr', ''],
  };
  data[spec.rangement.table] = { id: [1, 2, 3], Utilisateur: ['', '', ''], ModeleId: [1, 2, 9], Dossier: ['Formation', 'Formation', 'Relances'], Epingle: [true, false, true] };
  const found = await loadFiles(port(data), [{ manifest }], '');
  assert.deepEqual(found.files.map(file => file.id), ['1', '2']);
  assert.deepEqual(found.trash.map(file => [file.key, file.row, file.name, file.type, file.folder, file.pinned, file.trashed]), [['publipostage:9', 5, 'Relance', 'email', 'Relances', true, { ts: 1762000000, by: 'paul@exemple.fr' }]]);
  assert.deepEqual(found.problems, []);
  assert.equal(found.stats.rows, 2, 'les statistiques comptent les fichiers de la table de l\'app, pas ceux de la corbeille');
});

test('une corbeille des apps illisible ne cache aucun fichier vivant, et la console le dit ; sans la table, la corbeille des apps est vide', async () => {
  const warn = console.warn;
  const warned = [];
  console.warn = (...args) => warned.push(args[0]);
  try {
    const data = { ...tables(), GFS_Trash: { id: [] } };
    const found = await loadFiles(port(data, { broken: 'GFS_Trash' }), [{ manifest }], '');
    assert.deepEqual(found.files.map(file => file.id), ['1', '2']);
    assert.deepEqual(found.trash, []);
    assert.deepEqual(warned, ['GFS : la corbeille des apps est illisible']);
  } finally { console.warn = warn; }
  assert.deepEqual((await loadFiles(port(tables()), [{ manifest }], '')).trash, []);
});

test('les dossiers que la personne garde sans fichier (lignes d\'état de GFS_Filing : ni app ni fichier) sont rendus à part, pour elle seule ; ils ne sont jamais des fichiers ni des favoris', async () => {
  const data = tables();
  data.gfs_filing = {
    id: [1, 2, 3, 4, 5, 6],
    User: ['@document', 'ana@exemple.org', 'ana@exemple.org', 'ben@exemple.org', 'ana@exemple.org', 'ana@exemple.org'],
    App: ['gfs', '', '', '', 'publipostage', ''],
    File: ['apps', '', '', '', '2', ''],
    Favorite: [false, false, false, false, true, false],
    Folder: ['', 'Contrats/2026', ' Contrats // 2026/ ', 'De Ben', 'Archives', ''],
  };
  const ana = await loadFiles(port(data), [{ manifest }], 'ana@exemple.org');
  assert.deepEqual(ana.folders, ['Contrats/2026'], 'une seule fois, normalisé ; le dossier d\'un autre, la ligne réservée, la ligne d\'un fichier et une ligne sans dossier n\'en sont pas');
  assert.deepEqual(ana.files.map(file => [file.id, file.folder, file.pinned]), [['1', '', false], ['2', 'Archives', true]], 'les lignes d\'état ne rangent aucun fichier ; la ligne du fichier 2 est la sienne');
  assert.deepEqual((await loadFiles(port(data), [{ manifest }], 'ben@exemple.org')).folders, ['De Ben']);
  assert.deepEqual((await loadFiles(port(data), [{ manifest }], '')).folders, [], 'sans adresse connue, le rangement est celui des lignes sans personne : aucune ici');
});

test('sans la table de GFS, ou avec une table illisible, aucun dossier n\'est gardé', async () => {
  const data = tables();
  delete data.gfs_filing;
  assert.deepEqual((await loadFiles(port(data), [{ manifest }], '')).folders, []);
  const warn = console.warn;
  console.warn = () => {};
  try { assert.deepEqual((await loadFiles(port(tables(), { broken: 'gfs_filing' }), [{ manifest }], '')).folders, []); } finally { console.warn = warn; }
});

test('la lecture rend le nom que le document donne à la table du rangement (sans tenir compte de la casse), ou null quand elle manque ou qu\'elle est illisible', async () => {
  assert.equal((await loadFiles(port(tables()), [{ manifest }], '')).gfsTable, 'gfs_filing');
  const data = tables();
  delete data.gfs_filing;
  assert.equal((await loadFiles(port(data), [{ manifest }], '')).gfsTable, null);
  const warn = console.warn;
  console.warn = () => {};
  try { assert.equal((await loadFiles(port(tables(), { broken: 'gfs_filing' }), [{ manifest }], '')).gfsTable, null); } finally { console.warn = warn; }
});

test('la lecture rend le nom que le document donne à la table de la corbeille, ou null quand elle manque ou qu\'elle est illisible', async () => {
  const withBin = { ...tables(), GFS_Trash: { id: [] } };
  assert.equal((await loadFiles(port(withBin), [{ manifest }], '')).binTable, 'GFS_Trash');
  assert.equal((await loadFiles(port(tables()), [{ manifest }], '')).binTable, null);
  const warn = console.warn;
  console.warn = () => {};
  try { assert.equal((await loadFiles(port(withBin, { broken: 'GFS_Trash' }), [{ manifest }], '')).binTable, null); } finally { console.warn = warn; }
});

// La lecture légère (elle sert d'abord, et tant que le document n'est pas connu léger : js/explorer/heavy-hint.js) : les colonnes utiles seulement, et le poids de chaque ligne. Aucune table ne se lit en
// entier pour être gardée : la copie de la table pour l'app qui s'ouvre (js/broker/table-cache.js) a été retirée le 25/11, l'app lit sa table elle-même.
const MIB = 1024 * 1024;
const lightReader = (weights = [3 * MIB, 2 * MIB]) => ({
  isActive: () => true, learn: () => {}, prepare: async () => {},
  read: async table => (table === spec.table ? { data: tables()[spec.table], weights } : null),
});

test('la première lecture est légère : la liste vient des colonnes utiles, le poids de la lecture légère, la table n\'est pas lue en entier, et le poids compté est dit à la lecture légère', async () => {
  const reads = [];
  const data = tables();
  const counting = { doc: { listTables: async () => Object.keys(data), fetchTable: async name => { reads.push(name); return data[name]; } } };
  const learnt = [];
  const found = await loadFiles(counting, [{ manifest }], '', { ...lightReader(), learn: (...args) => learnt.push(args) });
  assert.equal(found.stats.light, true);
  assert.equal(found.stats.bytes, 5 * MIB, 'le poids vient de la lecture légère, ligne par ligne');
  assert.equal(reads.includes(spec.table), false, 'la table des fichiers ne se lit pas en entier derrière la lecture légère');
  assert.deepEqual(learnt, [[5 * MIB, false]], 'après une lecture légère aussi : c\'est elle qui dit si la suivante reste légère');
});

test('la lecture légère ne prépare que les tables que le document a ; une app illisible rend le poids partiel', async () => {
  const plans = [];
  const learnt = [];
  const reader = { isActive: () => true, learn: (...args) => learnt.push(args), prepare: async plan => { plans.push(plan.map(item => item.table)); }, read: async () => null };
  await loadFiles(port(tables()), [{ manifest }, filesEntry()], '', reader);
  assert.deepEqual(plans, [[spec.table]], 'ni la corbeille, ni les versions, ni les fichiers de GFS : ce document ne les a pas');
  assert.equal(learnt[0][1], false);
  const warn = console.warn;
  console.warn = () => {};
  try { await loadFiles(port(tables(), { broken: spec.table }), [{ manifest }], '', reader); } finally { console.warn = warn; }
  assert.deepEqual(learnt[1], [0, true]);
});

test('une lecture légère refusée (une personne qui n\'est pas propriétaire : `/sql` lui est fermé) lit les tables en entier, comme avant', async () => {
  const refused = { isActive: () => true, learn: () => {}, prepare: async () => {}, read: async () => null };
  const found = await loadFiles(port(tables()), [{ manifest }], '', refused);
  assert.equal(found.files[0].name, 'Convocation', 'la table se lit en entier quand la lecture légère rend rien');
});

// ---------- le poids ----------

test('le poids : un PDF de GFS pèse sa ligne et sa pièce jointe (`Taille`), une copie qui cite la même pièce ne la compte pas deux fois dans une somme', async () => {
  const data = {
    GFS_Files: {
      id: [1, 2, 3], FileId: ['aa', 'bb', 'cc'], Name: ['Facture.pdf', 'Facture (1).pdf', 'Devis.pdf'], Type: ['pdf', 'pdf', 'pdf'], Date: [10, 10, 30], Author: ['', '', ''],
      Content: [['L', 7], ['L', 7], ['L', 8]], Size: [3000000, 3000000, 500000], DeletedAt: [null, null, 1762000000], DeletedBy: ['', '', 'paul@exemple.fr'],
    },
  };
  const { files, trash } = await loadFiles(port(data), [filesEntry()], '');
  assert.deepEqual(files.map(file => file.pieces), [[['7', 3000000]], [['7', 3000000]]]);
  assert.ok(files[0].weight > 3000000 && files[0].weight < 3000100, 'la pièce et quelques octets de ligne');
  assert.equal(sumWeights(files), files[0].weight + files[1].weight - 3000000, 'la pièce citée deux fois est comptée une fois');
  assert.ok(trash[0].weight > 500000 && trash[0].weight < 500100, 'à la corbeille, le fichier pèse encore (sa pièce jointe est gardée)');
});

test('le poids : un fichier d\'une app pèse les octets de sa ligne, et une entrée de GFS_Trash tout ce que la corbeille garde (la copie JSON de la ligne y est pour presque tout)', async () => {
  const data = tables();
  data[spec.table].Contenu = ['x'.repeat(1000), 'é'.repeat(500)];
  const snapshot = JSON.stringify({ format: 1, id: 9, valeurs: { Nom: 'Relance', Contenu: 'é'.repeat(3000) } });
  data.GFS_Trash = {
    id: [5], EntryId: ['aabbccddeeff'], App: ['publipostage'], Table: [spec.table], FileId: ['9'], Name: ['Relance'], Type: ['email'], Date: [300], Author: [''],
    DeletedAt: [1762000000], DeletedBy: ['paul@exemple.fr'], Snapshot: [snapshot],
  };
  const found = await loadFiles(port(data), [{ manifest }], '');
  const bytes = text => Buffer.byteLength(text);
  // Convocation : « Convocation » 11, type vide 0, date 0 (1 octet), par vide 0, contenu 1000 ; Attestation : « Attestation » 11, 1, 0, 500 × 2.
  assert.deepEqual(found.files.map(file => file.weight), [11 + 0 + 1 + 0 + 1000, 11 + 0 + 1 + 0 + 1000]);
  // La ligne de la corbeille : ses onze colonnes (la date 300 : 2 octets, celle du geste : 4) et le JSON.
  const entry = bytes('aabbccddeeff') + bytes('publipostage') + bytes(spec.table) + 1 + 7 + 5 + 2 + 0 + 4 + bytes('paul@exemple.fr') + bytes(snapshot);
  assert.equal(found.trash[0].weight, entry);
  assert.ok(found.trash[0].weight > 6000, 'la copie JSON compte : c\'est elle que la corbeille garde dans le document');
});

// Les versions d'un modèle (contrats 2.4, `poids.liees`) : la table `Publipostage_Versions`, rangée par `Jeton`, que le manifeste de GFS déclare liée aux modèles.
const withVersions = () => {
  const data = tables();
  data[spec.table].Jeton = ['jeton-1', ''];
  data.Publipostage_Versions = { id: [1, 2, 3], Jeton: ['jeton-1', 'jeton-1', 'orphelin'], Donnees: ['v'.repeat(400), 'w'.repeat(600), 'o'.repeat(900)] };
  return data;
};

test('le poids : un modèle compte ses versions (les lignes de Publipostage_Versions qui portent son jeton) ; un modèle sans jeton, ou dont aucune version ne porte le jeton, ne compte que sa ligne', async () => {
  const alone = await loadFiles(port(tables()), [{ manifest }], '');
  const found = await loadFiles(port(withVersions()), [{ manifest }], '');
  // « jeton-1 » : sa colonne Jeton 7 octets dans la ligne du modèle ; les deux versions : jeton 7 + id absent + 400 ou 600 octets.
  const versions = (7 + 400) + (7 + 600);
  assert.equal(found.files[0].weight, alone.files[0].weight + 7 + versions, 'la ligne (avec sa colonne Jeton de plus) et ses deux versions');
  assert.equal(found.files[1].weight, alone.files[1].weight, 'le modèle sans jeton n\'a pas de versions');
  assert.ok(found.files[0].pieces.every(([key]) => key.startsWith('liee:')), 'les versions ne sont pas des pièces jointes');
});

test('le poids : les versions d\'un même jeton ne comptent qu\'une fois dans une somme (deux modèles au même jeton, une anomalie) ; un dossier somme les modèles et leurs versions', async () => {
  const data = withVersions();
  data[spec.table].Jeton = ['jeton-1', 'jeton-1'];
  const { files } = await loadFiles(port(data), [{ manifest }], '');
  const versions = (7 + 400) + (7 + 600);
  assert.equal(sumWeights(files), files[0].weight + files[1].weight - versions);
});

test('le poids : sans la table des versions (l\'app ne l\'a pas encore créée), le modèle ne pèse que sa ligne ; une table illisible est dite, ne cache aucun fichier et ne compte rien', async () => {
  const data = withVersions();
  delete data.Publipostage_Versions;
  const bare = await loadFiles(port(data), [{ manifest }], '');
  assert.equal(bare.files.length, 2);
  assert.deepEqual(bare.files.map(file => file.pieces), [[], []]);
  const warnings = [];
  const realWarn = console.warn;
  console.warn = (...args) => warnings.push(args.join(' '));
  try {
    const broken = await loadFiles(port(withVersions(), { broken: 'Publipostage_Versions' }), [{ manifest }], '');
    assert.equal(broken.files.length, 2, 'les fichiers sont tous là');
    assert.equal(broken.files[0].weight, bare.files[0].weight, 'sans les versions : la ligne seule');
    assert.equal(broken.problems.length, 0, 'une estimation qui perd une table n\'est pas un problème de l\'app');
  } finally { console.warn = realWarn; }
  assert.ok(warnings.some(line => /Publipostage_Versions.*illisible/.test(line)), 'la console le dit');
});

test('le poids : à la corbeille, une entrée ne compte que ce que GFS_Trash garde ; les versions restent dans leur table (l\'app les purge comme orphelines) et ne la suivent pas', async () => {
  const data = withVersions();
  data.GFS_Trash = {
    id: [5], EntryId: ['aabbccddeeff'], App: ['publipostage'], Table: [spec.table], FileId: ['9'], Name: ['Relance'], Type: ['email'], Date: [300], Author: [''],
    DeletedAt: [1762000000], DeletedBy: [''], Snapshot: [JSON.stringify({ format: 1, id: 9, valeurs: { Nom: 'Relance', Jeton: 'jeton-1' } })],
  };
  const { trash } = await loadFiles(port(data), [{ manifest }], '');
  assert.equal(trash.length, 1);
  assert.deepEqual(trash[0].pieces, []);
});

test('la case « + pièces jointes » : la table `_grist_Attachments` est lue telle que l\'API des widgets la rend, et seulement quand on la demande ; un refus de Grist est rendu, sans arrêter personne', async () => {
  const table = { id: [1, 2], fileIdent: ['a.pdf', 'b.jpg'], fileSize: [10, 20], timeDeleted: [null, null] };
  const asked = [];
  const reading = { doc: { fetchTable: async name => { asked.push(name); return table; } } };
  assert.deepEqual(asked, [], 'rien n\'est lu tant qu\'on ne le demande pas');
  assert.deepEqual(await loadAttachments(reading), { data: table });
  assert.deepEqual(asked, ['_grist_Attachments']);
  const refused = await loadAttachments({ doc: { fetchTable: async () => { throw new Error('accès refusé'); } } });
  assert.equal(refused.data, undefined);
  assert.equal(refused.error.message, 'accès refusé');
});

test('une table d\'app illisible est dite (l\'app et la raison) et n\'arrête pas la lecture des autres', async () => {
  const warn = console.warn;
  console.warn = () => {};
  try {
    const data = { ...tables(), GFS_Files: { id: [1], FileId: ['aa'], Name: ['A.pdf'], Type: ['pdf'], Date: [10], Author: [''] } };
    const found = await loadFiles(port(data, { broken: spec.table }), [{ manifest }, filesEntry()], '');
    assert.deepEqual(found.problems, [{ app: 'publipostage', reason: 'accès refusé', held: false }]);
    assert.deepEqual(found.files.map(file => file.key), ['gfs-fichiers:aa'], 'les fichiers de GFS se lisent quand même');
    assert.deepEqual([found.stats.tables, found.stats.rows], [1, 1], 'seules les tables lues comptent');
  } finally { console.warn = warn; }
});

test('la corbeille des apps ne rend que les fichiers des apps dont la table se supprime par ligne (`suppression.ligne`), et rien d\'une autre app ni d\'une autre table', async () => {
  const bin = {
    id: [1, 2, 3], EntryId: ['b1', 'b2', 'b3'], App: ['publipostage', 'form', 'publipostage'], Table: [spec.table, spec.table, 'Autre'], FileId: ['7', '8', '9'], Name: ['Vieux', 'Autre app', 'Autre table'],
    Type: ['', '', ''], Date: [0, 0, 0], Author: ['', '', ''], DeletedAt: [1762000000, 1762000000, 1762000000], DeletedBy: ['', '', ''], Snapshot: ['{}', '{}', '{}'], Folder: ['', '', ''],
  };
  const data = { ...tables(), GFS_Trash: bin };
  const withRecipe = await loadFiles(port(data), [{ manifest }], '');
  assert.deepEqual(withRecipe.trash.map(file => file.name), ['Vieux'], 'la ligne de cette app et de cette table seulement');
  const without = { ...manifest, fichiers: [{ ...spec, suppression: undefined }] };
  const none = await loadFiles(port(data), [{ manifest: without }], '');
  assert.deepEqual(none.trash, [], 'sans `suppression.ligne`, la table n\'a pas de corbeille de GFS');
});

test('un fichier placé dans un espace en prend le dossier ; les dossiers de l\'espace sont ajoutés à ceux de la personne', async () => {
  const data = {
    ...tables(),
    GFS_Spaces: { id: [1], Key: ['achats'], Name: ['Achats'] },
    GFS_Placement: { id: [1], Target: ['publipostage:1'], Space: ['achats'], Folder: ['Contrats'] },
  };
  const { files, folders, spaces } = await loadFiles(port(data), [{ manifest: legacy }], '');
  assert.equal(files.find(file => file.id === '1').folder, 'Espaces/Achats/Contrats');
  assert.equal(files.find(file => file.id === '2').folder, 'Archives');
  assert.ok(folders.includes('Espaces/Achats'), 'l\'espace est un dossier');
  assert.equal(spaces.spaces.length, 1);
});

test('l\'apparence d\'un espace (colonne Style de GFS_Spaces) rejoint celle des dossiers de la personne dans `looks` ; sans la colonne, `looks` reste ce que dit le rangement', async () => {
  const style = JSON.stringify({ look: { color: 'red', glyph: 'star' } });
  const gfs = { id: [1], User: ['ana@exemple.org'], App: [''], File: [''], Favorite: [false], Folder: ['Archives'], Value: [JSON.stringify({ look: { color: 'blue' } })] };
  const data = { ...tables(), gfs_filing: gfs, GFS_Spaces: { id: [1], Key: ['achats'], Name: ['Achats'], Style: [style] }, GFS_Placement: { id: [] } };
  const styled = await loadFiles(port(data), [{ manifest: legacy }], 'ana@exemple.org');
  assert.deepEqual([...styled.looks].sort(), [['Archives', { color: 'blue' }], ['Espaces/Achats', { color: 'red', glyph: 'star' }]]);
  const old = await loadFiles(port({ ...data, GFS_Spaces: { id: [1], Key: ['achats'], Name: ['Achats'] } }), [{ manifest: legacy }], 'ana@exemple.org');
  assert.deepEqual([...old.looks.keys()], ['Archives']);
});

test('les fichiers reçus d\'un autre document (GFS_Received, GFS_Received_2…) sont lus à part : jamais dans `files`, tous états confondus, un document sans partage en rend une liste vide', async () => {
  const arrival = (id, name, extra = {}) => ({ id: [1], FileId: [id], Name: [name], Type: ['pdf'], Date: [1762000000], Author: ['compta@exemple.fr'], Content: [['L', 1]], Size: [100], ...Object.fromEntries(Object.entries(extra).map(([key, value]) => [key, [value]])) });
  const data = { ...tables(), GFS_Received: arrival('r1', 'Facture.pdf'), GFS_Received_2: arrival('r2', 'Devis.pdf', { Accepted: true, Refused: false }) };
  const loaded = await loadFiles(port(data), [{ manifest }], '');
  assert.deepEqual(loaded.received.map(file => [file.name, file.received.table, file.received.state]), [['Facture.pdf', 'GFS_Received', 'pending'], ['Devis.pdf', 'GFS_Received_2', 'accepted']]);
  assert.deepEqual(loaded.files.map(file => file.id).sort(), ['1', '2'], 'les arrivées ne sont pas des fichiers vivants : choisir, ouvrir et lire ne les voient pas');
  assert.deepEqual((await loadFiles(port(tables()), [{ manifest }], '')).received, []);
});

// ---------- la lecture se fait en une vague (ouverture de l'explorateur, 11/11) : un aller-retour de réseau par table, c'était 15 lectures l'une derrière l'autre

// Un port où chaque lecture reste en route jusqu'à `release()` : `started` dit les tables déjà demandées à Grist.
function gatedPort(data) {
  const started = [];
  const gates = [];
  const doc = {
    listTables: async () => Object.keys(data),
    fetchTable: name => new Promise(resolve => { started.push(name); gates.push(() => resolve(data[name])); }),
  };
  const settle = () => new Promise(resolve => setImmediate(resolve));
  return { port: { doc }, started, settle, release: () => gates.splice(0).forEach(open => open()) };
}

const arrivalRow = (id, name) => ({ id: [1], FileId: [id], Name: [name], Type: ['pdf'], Date: [1762000000], Author: ['compta@exemple.fr'], Content: [['L', 1]], Size: [100] });

test('toutes les tables de la lecture sont demandées à Grist ensemble, sans attendre l\'une pour demander l\'autre : table des fichiers, rangement de l\'app, tables liées, rangement de GFS, fichiers reçus', async () => {
  const data = { ...tables(), Publipostage_Versions: { id: [1], Jeton: ['x'] }, GFS_Received: arrivalRow('r1', 'Facture.pdf'), GFS_Received_2: arrivalRow('r2', 'Devis.pdf') };
  const gated = gatedPort(data);
  const pending = loadFiles(gated.port, [{ manifest }], '');
  await gated.settle();
  const wanted = [spec.table, spec.rangement.table, 'gfs_filing', 'Publipostage_Versions', 'GFS_Received', 'GFS_Received_2'];
  assert.deepEqual([...gated.started].sort(), [...wanted].sort(), 'toutes les lectures sont déjà parties alors qu\'aucune n\'a répondu');
  gated.release();
  const loaded = await pending;
  assert.deepEqual(loaded.files.map(file => file.id), ['1', '2']);
  assert.equal(loaded.received.length, 2);
});

test('la lecture ne dépend pas de l\'adresse de la personne pour partir : donnée en promesse, elle n\'est attendue qu\'au moment de ranger, et le rangement est celui de cette personne', async () => {
  const gated = gatedPort(tables());
  let learn;
  const identity = new Promise(resolve => { learn = resolve; });
  const pending = loadFiles(gated.port, [{ manifest }], identity);
  await gated.settle();
  assert.ok(gated.started.length >= 3, 'les tables sont demandées avant que l\'adresse ne soit connue');
  gated.release();
  learn('quelqu.un@exemple.org');
  const { files } = await pending;
  assert.deepEqual(files.map(file => [file.id, file.folder, file.pinned]), [['1', '', false], ['2', '', false]], 'le rangement de GFS d\'une autre personne ne s\'applique pas');
  const again = gatedPort(tables());
  const known = loadFiles(again.port, [{ manifest: legacy }], Promise.resolve(''));
  await again.settle();
  again.release();
  assert.deepEqual((await known).files.map(file => file.folder), ['Formation', 'Archives'], 'sans adresse, le rangement commun s\'applique');
});

// ----- L'app tient son rangement et laisse GFS l'écrire (`rangement.ecriture`, contrats 2.4 et 6.4, point 8) : son rangement fait foi.
const appTables = () => ({
  [spec.table]: { id: [1, 2, 3], Nom: ['Convocation', 'Attestation', 'Facture'], TypeModele: ['', '', ''], DateModif: [0, 0, 0], ModifiePar: ['', '', ''] },
  [spec.rangement.table]: { id: [1, 2, 3, 4, 5], Utilisateur: ['', '', '', '', 'autre@exemple.org'], ModeleId: [1, 2, 0, 0, 0], Dossier: ['Formation', 'Formation', 'Vide', 'Vide/Sous-dossier', 'Prive'],
    Epingle: [true, false, false, false, false] },
  // GFS_Filing dit autre chose pour 2 (rangé dans GFS avant la reprise) et seul parle du fichier 3 (l'app n'a aucune ligne pour lui).
  gfs_filing: { id: [1, 2], User: ['', ''], App: ['publipostage', 'publipostage'], File: ['2', '3'], Favorite: [true, true], Folder: ['Archives', 'Factures'] },
});

test('app avec `ecriture` : sa table fait foi, la ligne de GFS ne sert que pour un fichier que l\'app n\'a jamais rangé', async () => {
  const { files, problems } = await loadFiles(port(appTables()), [{ manifest }], '');
  const of = id => files.find(file => file.id === id);
  assert.deepEqual(problems, []);
  assert.deepEqual([of('1').folder, of('1').pinned], ['Formation', true]);
  assert.deepEqual([of('2').folder, of('2').pinned], ['Formation', false], 'l\'app a une ligne pour 2 : celle de GFS ne passe plus devant');
  assert.deepEqual([of('3').folder, of('3').pinned], ['Factures', true], 'l\'app n\'a aucune ligne pour 3 : le repli sur GFS');
});

test('app avec `ecriture` : ses lignes d\'état de dossier (la marque `dossiers`) s\'ajoutent aux dossiers de la personne, une autre personne ne compte pas', async () => {
  const { folders } = await loadFiles(port(appTables()), [{ manifest }], '');
  assert.deepEqual([...folders].sort(), ['Vide', 'Vide/Sous-dossier']);
  const other = await loadFiles(port(appTables()), [{ manifest }], 'autre@exemple.org');
  assert.deepEqual(other.folders, ['Prive']);
});

test('app avec `ecriture` : sans sa table, ou sans l\'une de ses colonnes, GFS range comme avant (le rangement de GFS passe devant, aucun dossier de l\'app)', async () => {
  const noTable = appTables();
  delete noTable[spec.rangement.table];
  const first = await loadFiles(port(noTable), [{ manifest }], '');
  assert.deepEqual(first.files.map(file => [file.id, file.folder]), [['1', ''], ['2', 'Archives'], ['3', 'Factures']]);
  assert.deepEqual(first.folders, []);
  const noColumn = appTables();
  delete noColumn[spec.rangement.table].Epingle;
  const second = await loadFiles(port(noColumn), [{ manifest }], '');
  assert.deepEqual(second.files.map(file => [file.id, file.folder]), [['1', 'Formation'], ['2', 'Archives'], ['3', 'Factures']]);
  assert.deepEqual(second.folders, []);
});

test('app avec `ecriture` : un fichier à la corbeille de GFS garde le dossier que l\'app lui donne', async () => {
  const data = appTables();
  data[spec.table] = { id: [1, 2], Nom: ['Convocation', 'Attestation'], TypeModele: ['', ''], DateModif: [0, 0], ModifiePar: ['', ''], Jeton: ['a', 'b'] };
  data.GFS_Trash = { id: [1], App: ['publipostage'], Table: [spec.table], FileId: ['3'], Nom: ['Facture'], Type: [''], Date: [0], Auteur: [''], DeletedAt: [1762000000],
    DeletedBy: [''], Snapshot: ['{"Nom":"Facture","Jeton":"c"}'] };
  data[spec.rangement.table] = { ...data[spec.rangement.table], id: [1, 2, 3, 4, 5, 6], Utilisateur: ['', '', '', '', 'autre@exemple.org', ''], ModeleId: [1, 2, 0, 0, 0, 3],
    Dossier: ['Formation', 'Formation', 'Vide', 'Vide/Sous-dossier', 'Prive', 'Compta'], Epingle: [true, false, false, false, false, false] };
  const recipe = structuredClone(manifest);
  recipe.fichiers[0].suppression = { ligne: true, uniques: ['Jeton'] };
  const { trash } = await loadFiles(port(data), [{ manifest: recipe }], '');
  assert.deepEqual(trash.map(file => [file.id, file.folder]), [['3', 'Compta']], 'le dossier de l\'app, pas celui de GFS (Factures)');
});

// L'index des noms (js/explorer/index-reader.js, choix du porteur du 26/11) : une table d'app qui a son résumé ne se lit plus en entier.
test('avec l\'index des noms : la table de l\'app n\'est jamais lue, les fichiers viennent du résumé (ligne d\'origine, poids du moteur), la lecture le dit', async () => {
  const link = spec.poids.liees[0];
  const reads = [];
  const data = {
    ...tables(),
    _grist_Tables: { id: [1], tableId: [spec.table] },
    _grist_Tables_column: { id: [1, 2, 3, 4, 5, 6], parentId: [1, 1, 1, 1, 1, 1], colId: ['Nom', 'TypeModele', 'DateModif', 'ModifiePar', 'Jeton', 'GFS_Key'] },
    Publipostage_Modeles_summary_GFS_Key: { id: [1, 2], GFS_Key: [4, 6], group: [['L', 4], ['L', 6]], count: [1, 1], Nom: ['Convocation', 'Attestation'], TypeModele: ['document', 'document'],
      DateModif: [10, 20], ModifiePar: ['', ''], Jeton: ['j4', 'j6'], GFS_Row: [4, 6], GFS_Weight: [1000, 2000] },
    [`${link.table}_summary_${link.colonne}`]: { id: [1], Jeton: ['j4'], group: [['L', 1]], count: [1], GFS_Weight: [300] },
    [link.table]: { id: [1], Jeton: ['j4'], Contenu: ['x'] },
    [spec.table]: { id: [4, 6], Nom: ['x', 'y'] },
  };
  const recording = { doc: { listTables: async () => Object.keys(data), fetchTable: async name => { reads.push(name); return data[name]; } } };
  const found = await loadFiles(recording, [{ manifest }], '');
  assert.ok(!reads.includes(spec.table), 'la table entière n\'est pas lue');
  assert.ok(!reads.includes(link.table), 'la table liée non plus');
  assert.deepEqual(found.files.map(file => [file.name, file.row, file.weight]), [['Convocation', 4, 1300], ['Attestation', 6, 2000]]);
  assert.equal(found.stats.indexed, true);
  assert.equal(found.stats.light, false, 'aucun appel REST');
});

test('un index qui n\'est pas sûr (deux lignes d\'origine dans un groupe) : la lecture se fait comme avant, sans le dire indexée', async () => {
  const link = spec.poids.liees[0];
  const data = {
    ...tables(),
    _grist_Tables: { id: [1], tableId: [spec.table] },
    _grist_Tables_column: { id: [1, 2, 3, 4, 5, 6], parentId: [1, 1, 1, 1, 1, 1], colId: ['Nom', 'TypeModele', 'DateModif', 'ModifiePar', 'Jeton', 'GFS_Key'] },
    Publipostage_Modeles_summary_GFS_Key: { id: [1, 2], GFS_Key: [1, 2], group: [], count: [1, 2], Nom: ['A', 'B'], TypeModele: ['', ''], DateModif: [0, 0], ModifiePar: ['', ''], Jeton: ['', ''],
      GFS_Row: [1, 2], GFS_Weight: [1, 1] },
    [`${link.table}_summary_${link.colonne}`]: { id: [], Jeton: [], group: [], count: [], GFS_Weight: [] },
    [link.table]: { id: [], Jeton: [], Contenu: [] },
  };
  const found = await loadFiles(port(data), [{ manifest }], '');
  assert.deepEqual(found.files.map(file => file.name), ['Convocation', 'Attestation']);
  assert.equal(found.stats.indexed, false);
});

test('les fichiers que la personne suit (lignes `gfs-watch` de GFS_Filing) : la liste les marque et rend leur état, pour elle seule ; la ligne ne range aucun fichier', async () => {
  const data = tables();
  const state = JSON.stringify({ at: 5, by: 'ben@exemple.org', c: 0, p: 0 });
  data.gfs_filing = { id: [1, 2, 3], User: ['ana@exemple.org', 'ben@exemple.org', 'ana@exemple.org'], App: ['gfs-watch', 'gfs-watch', 'gfs-watch'],
    File: ['publipostage:2', 'publipostage:1', 'publipostage:9'], Favorite: [false, false, false], Folder: ['', '', ''], Value: [state, state, state] };
  const ana = await loadFiles(port(data), [{ manifest }], 'ana@exemple.org');
  assert.deepEqual(ana.files.map(file => [file.id, Boolean(file.watched)]), [['1', false], ['2', true]], 'le suivi de Ben ne marque rien chez Ana');
  assert.deepEqual([...ana.watched.keys()], ['publipostage:2', 'publipostage:9'], 'un fichier qu\'on ne lit plus reste dans la liste du suivi, sans marquer personne');
  assert.deepEqual(ana.watched.get('publipostage:2'), { row: 1, state: { at: 5, by: 'ben@exemple.org', c: 0, p: 0 } });
  assert.deepEqual(ana.files.map(file => [file.id, file.folder, file.pinned]), [['1', '', false], ['2', '', false]], 'ces lignes ne rangent rien');
  assert.equal(ana.gfsTable, 'gfs_filing', 'le nom de la table où s\'écrit ce que la personne sait');
  assert.equal((await loadFiles(port(data), [{ manifest }], '')).watched.size, 0, 'sans adresse connue : rien n\'est suivi');
  assert.equal((await loadFiles(port(tables()), [{ manifest }], 'ana@exemple.org')).watched.size, 0);
});

// Les commentaires que l'app déclare (contrats 11.18, point 5) : la lecture des fichiers les rend avec la liste, rangés par fichier, lus au plus toutes les 15 secondes.
const commentTable = () => ({ id: [1, 2, 3, 4], ModeleId: [1, 1, 2, 0], Auteur: ['ana@exemple.org', 'ben@exemple.org', 'ana@exemple.org', 'ana@exemple.org'],
  Texte: ['Bonjour', 'Merci @[Cécile](cecile@exemple.org)', 'Autre', 'Fil de PDF'], CreeLe: ['2026-12-01T10:00:00.000Z', 1764590000, 1764590100, 1764590200] });

test('les commentaires déclarés par l\'app se lisent avec la liste : par fichier, sans les lignes qui n\'ont pas de fichier, lus une seule fois dans le quart de minute', async () => {
  const data = { ...tables(), Publipostage_Commentaires: commentTable() };
  const reads = [];
  const counting = { doc: { listTables: async () => Object.keys(data), fetchTable: async name => { reads.push(name); return data[name]; } } };
  const first = await loadFiles(counting, [{ manifest }], '');
  assert.deepEqual([...first.comments.keys()], ['publipostage:1', 'publipostage:2']);
  assert.deepEqual(first.comments.get('publipostage:1').map(row => [row.id, row.by, row.text]), [[1, 'ana@exemple.org', 'Bonjour'], [2, 'ben@exemple.org', 'Merci @[Cécile](cecile@exemple.org)']]);
  assert.equal(first.comments.get('publipostage:1')[0].ts, Date.parse('2026-12-01T10:00:00.000Z') / 1000, 'la date ISO de Publipostage+ devient des secondes');
  const second = await loadFiles(counting, [{ manifest }], '');
  assert.equal(second.comments, first.comments, 'la même lecture : la liste voit le même état');
  assert.equal(reads.filter(name => name === 'Publipostage_Commentaires').length, 1);
});

test('sans commentaires déclarés, ou sans la table dans le document, ou avec une table refusée : la liste n\'est jamais gênée', async () => {
  const bare = structuredClone(manifest);
  delete bare.fichiers[0].commentaires;
  assert.equal((await loadFiles(port({ ...tables(), Publipostage_Commentaires: commentTable() }), [{ manifest: bare }], '')).comments, null, 'aucune app n\'en déclare');
  const missing = await loadFiles(port(tables()), [{ manifest }], '');
  assert.deepEqual([missing.comments.size, missing.files.length], [0, 2], 'l\'app n\'a pas encore créé sa table');
  const warn = console.warn;
  const warned = [];
  console.warn = (...args) => warned.push(String(args[0]));
  try {
    const data = { ...tables(), Publipostage_Commentaires: commentTable() };
    const found = await loadFiles(port(data, { broken: 'Publipostage_Commentaires' }), [{ manifest }], '');
    assert.deepEqual([found.comments.size, found.files.length, found.problems], [0, 2, []]);
    assert.equal(warned.length, 1);
  } finally { console.warn = warn; }
});

test('les propositions de modification que l\'app tient se lisent avec la liste (lecture entière), un entier ou rien', async () => {
  const data = tables();
  data[spec.table].Proposals = [2, null];
  const found = await loadFiles(port(data), [{ manifest }], '');
  assert.deepEqual(found.files.map(file => file.proposals), [2, undefined]);
});

