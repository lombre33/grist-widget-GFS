// La lecture légère des tables de fichiers (js/explorer/explorer-sql.js, carte « Lire seulement les colonnes utiles » de l'audit vitesse du 10/11, faits vérifiés 83) : les mêmes fichiers et le même poids que la
// lecture complète, sans la cellule lourde, et rien de changé tant que le document n'est pas lourd ou que Grist refuse. Les lectures SQL se jouent dans un vrai SQLite (`node:sqlite`) qui garde les tables
// comme Grist les garde (texte, entiers de toutes tailles, réels, listes en JSON) ; la lecture dans un vrai Grist se mesure au labo (faits vérifiés 83).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { loadFiles } from '../js/explorer/explorer-data.js';
import { createLightReader, neededColumns, rowsStatement, schemaStatement, schemaFromStructure, readRows, HEAVY_BYTES } from '../js/explorer/explorer-sql.js';
import { rowWeigher } from '../js/weight/weight.js';
import { filesEntry, filesManifest } from '../js/files/gfs-files.js';
import { BIN_COLUMNS } from '../js/files/gfs-trash.js';
import { DocNames } from '../js/apps/doc-names.js';
import { publipostage, form, bi } from './helpers.mjs';

const sqlite = await import('node:sqlite').catch(() => null);
const skip = sqlite ? false : 'node:sqlite absent de ce Node';
const AFFINITY = { Text: 'TEXT', Int: 'INTEGER', Numeric: 'REAL', Bool: 'BOOLEAN', Attachments: 'TEXT', ChoiceList: 'TEXT' };
const gristType = type => type.split(':')[0];

// Une base comme celle de Grist : ses tables internes (`_grist_Tables`, `_grist_Tables_column`) et des tables d'utilisateur { colonnes: [{ id, type }], lignes: [{ colonne: valeur }] }.
function makeDb(tables) {
  const db = new sqlite.DatabaseSync(':memory:');
  db.exec('CREATE TABLE _grist_Tables (id INTEGER PRIMARY KEY, tableId TEXT); CREATE TABLE _grist_Tables_column (id INTEGER PRIMARY KEY, parentId INTEGER, colId TEXT, type TEXT)');
  let table = 0;
  for (const [name, { colonnes, lignes }] of Object.entries(tables)) {
    table += 1;
    db.prepare('INSERT INTO _grist_Tables (id, tableId) VALUES (?, ?)').run(table, name);
    const all = [...colonnes, { id: 'manualSort', type: 'ManualSortPos' }, { id: 'gristHelper_Display', type: 'Any' }];
    for (const column of all) db.prepare('INSERT INTO _grist_Tables_column (parentId, colId, type) VALUES (?, ?, ?)').run(table, column.id, column.type);
    db.exec(`CREATE TABLE "${name}" (id INTEGER PRIMARY KEY, manualSort REAL, gristHelper_Display TEXT, ${colonnes.map(column => `"${column.id}" ${AFFINITY[gristType(column.type)] || 'NUMERIC'}`).join(', ')})`);
    lignes.forEach((row, i) => {
      const names = ['id', 'manualSort', 'gristHelper_Display', ...colonnes.map(column => column.id)];
      db.prepare(`INSERT INTO "${name}" (${names.map(n => `"${n}"`).join(', ')}) VALUES (${names.map(() => '?').join(', ')})`)
        .run(i + 1, i + 1, 'aide de Grist', ...colonnes.map(column => (row[column.id] === undefined ? null : row[column.id])));
    });
  }
  const read = statement => db.prepare(statement).all();
  const calls = [];
  // Ce que `fetchTable` rend : toutes les colonnes (sans celle d'aide), les booléens en booléens, les listes à la façon de l'API des widgets (['L', …]).
  const fetchTable = name => {
    const { colonnes } = tables[name];
    const rows = read(`SELECT * FROM "${name}" ORDER BY id`);
    const data = { id: rows.map(row => row.id), manualSort: rows.map(row => row.manualSort) };
    for (const { id, type } of colonnes) {
      data[id] = rows.map(row => {
        const value = row[id];
        if (gristType(type) === 'Bool') return Boolean(value);
        if (value !== null && (type === 'ChoiceList' || type === 'Attachments')) return ['L', ...JSON.parse(value)];
        return value;
      });
    }
    return data;
  };
  return {
    sql: async statement => { calls.push(statement); return read(statement); },
    port: { doc: { listTables: async () => Object.keys(tables), fetchTable: async name => { calls.push(`fetchTable ${name}`); return fetchTable(name); } } },
    calls,
    fetchTable,
  };
}

const heavy = size => `<p>${'é💥'.repeat(Math.ceil(size / 6))}</p>`;
const INTS = [0, 1, -1, 127, 128, -128, 32767, 32768, 8388607, 8388608, 2147483647, 2147483648, 140737488355327, 140737488355328];

const modeles = () => ({
  colonnes: [
    { id: 'Nom', type: 'Text' }, { id: 'Contenu', type: 'Text' }, { id: 'TypeModele', type: 'Text' }, { id: 'DateModif', type: 'DateTime:UTC' }, { id: 'ModifiePar', type: 'Text' },
    { id: 'Jeton', type: 'Text' }, { id: 'EstParDefaut', type: 'Bool' }, { id: 'Taille', type: 'Int' }, { id: 'Reel', type: 'Numeric' }, { id: 'Etiquettes', type: 'ChoiceList' },
  ],
  lignes: [
    { Nom: 'Convocation', Contenu: heavy(3000), TypeModele: 'document', DateModif: 1762000000, ModifiePar: 'paul@exemple.fr', Jeton: 'j1', EstParDefaut: 1, Taille: INTS[0], Reel: 3.5, Etiquettes: '["a","b"]' },
    { Nom: 'Attestation', Contenu: heavy(40), TypeModele: 'grille', DateModif: 1762000100.5, ModifiePar: '', Jeton: 'j2', EstParDefaut: 0, Taille: INTS[9], Reel: 3, Etiquettes: '[]' },
    { Nom: 'Réglages', Contenu: heavy(100), TypeModele: 'reglages', DateModif: null, ModifiePar: null, Jeton: 'j3', EstParDefaut: 0, Taille: INTS[13], Reel: null },
    { Nom: 'Sans jeton', Contenu: '', TypeModele: 'document', DateModif: 1, ModifiePar: 'x', Jeton: '', EstParDefaut: 0, Taille: INTS[12], Reel: -2.25, Etiquettes: null },
    ...INTS.map((n, i) => ({ Nom: `Entier ${i}`, Contenu: 'x'.repeat(i), TypeModele: 'document', DateModif: n, ModifiePar: 'a', Jeton: `i${i}`, EstParDefaut: 0, Taille: n, Reel: n })),
  ],
});

const document = () => ({
  Publipostage_Modeles: modeles(),
  Publipostage_Versions: { colonnes: [{ id: 'Jeton', type: 'Text' }, { id: 'Contenu', type: 'Text' }, { id: 'Numero', type: 'Int' }], lignes: [
    { Jeton: 'j1', Contenu: heavy(2000), Numero: 1 }, { Jeton: 'j1', Contenu: heavy(500), Numero: 2 }, { Jeton: 'j2', Contenu: heavy(90), Numero: 1 }, { Jeton: '', Contenu: 'orpheline', Numero: 7 },
  ] },
  GFS_Files: { colonnes: [{ id: 'FileId', type: 'Text' }, { id: 'Name', type: 'Text' }, { id: 'Type', type: 'Text' }, { id: 'Date', type: 'DateTime:UTC' }, { id: 'Author', type: 'Text' },
    { id: 'Content', type: 'Attachments' }, { id: 'Size', type: 'Int' }, { id: 'Origin', type: 'Text' }, { id: 'DeletedAt', type: 'DateTime:UTC' }, { id: 'DeletedBy', type: 'Text' }], lignes: [
    { FileId: 'aa', Name: 'A.pdf', Type: 'pdf', Date: 10, Author: 'p', Content: '[7]', Size: 90000, Origin: 'import' },
    { FileId: 'bb', Name: 'B.pdf', Type: 'pdf', Date: 20, Author: 'p', Content: '[8]', Size: 500, Origin: 'import', DeletedAt: 1762000000, DeletedBy: 'paul@exemple.fr' },
  ] },
  GFS_Trash: { colonnes: BIN_COLUMNS.map(column => ({ id: column.id, type: column.type })), lignes: [
    { EntryId: 'x1', App: 'publipostage', Table: 'Publipostage_Modeles', FileId: '9', Name: 'Vieux modèle', Type: 'document', Date: 5, Author: 'p', DeletedAt: 1762000500, DeletedBy: 'p', Snapshot: heavy(1200) },
    { EntryId: 'x2', App: 'form', Table: 'FormPlus_Formulaires', FileId: '3', Name: 'Autre app', Type: 'formulaire', Date: 6, Author: 'q', DeletedAt: 1762000600, DeletedBy: 'q', Snapshot: heavy(300) },
  ] },
});

test('neededColumns : les colonnes que readFiles lit, d\'après le manifeste, sans `id` ni doublon', () => {
  assert.deepEqual(neededColumns(publipostage().fichiers[0]), ['Nom', 'TypeModele', 'DateModif', 'ModifiePar', 'Jeton']);
  assert.deepEqual(neededColumns(form().fichiers[0]), ['Nom', 'TypeFormulaire', 'DateModif', 'ModifiePar']);
  assert.deepEqual(neededColumns(filesManifest().fichiers[0]), ['FileId', 'Name', 'Type', 'Date', 'Author', 'DeletedAt', 'DeletedBy', 'Content', 'Size']);
});

test('rowsStatement : la cellule lourde n\'est jamais lue, seulement comptée ; les colonnes voulues et les nombres le sont ; les noms viennent de Grist et restent entre guillemets', () => {
  const columns = [{ colId: 'Nom', type: 'Text' }, { colId: 'Contenu', type: 'Text' }, { colId: 'Taille', type: 'Int' }, { colId: 'Etiquettes', type: 'ChoiceList' }, { colId: 'a"; DROP TABLE x; --', type: 'Text' }];
  const { statement, keep } = rowsStatement('Publipostage_Modeles', columns, new Set(['Nom']));
  assert.deepEqual(keep.map(column => column.colId), ['Nom', 'Taille']);
  assert.ok(statement.startsWith('SELECT id, "Nom", "Taille", COALESCE(length(CAST("Contenu" AS BLOB)), 0) + COALESCE(length(CAST("Etiquettes" AS BLOB)), 0) AS gfs_octets FROM "Publipostage_Modeles"'), statement);
  assert.ok(!/DROP/.test(statement), 'un nom qui n\'est pas un identifiant de Grist est écarté');
  assert.equal(schemaStatement(['bien', 'mal; DROP']).includes('DROP'), false);
  assert.equal(schemaStatement(['mal; DROP']), null);
  const wide = Array.from({ length: 40 }, (_, i) => ({ colId: `Colonne_assez_longue_${i}`, type: i % 3 ? 'Text' : 'Int' }));
  assert.ok(encodeURIComponent(rowsStatement('Une_table', wide, new Set()).statement).length < 3500, 'l\'adresse de la lecture reste courte (un GET : les serveurs coupent vers 8 Ko)');
});

// Le pare-feu devant le Grist de la DINUM refuse en 403, sans en-tête CORS, la lecture des colonnes écrite `substr(…) <> …` (sonde du porteur, 25/11, faits vérifiés 173) : GFS lit alors
// tous les fichiers en entier et la console se remplit d'un « CORS manquant » à chaque affichage. La forme `NOT LIKE` et `!=` y passe (200) : elle garde les mêmes colonnes.
test('schemaStatement : la forme que le pare-feu de la DINUM laisse passer (ni `substr(` ni `<>`), et les mêmes colonnes qu\'avant', { skip }, async () => {
  const statement = schemaStatement(['GFS_Files', 'Publipostage_Modeles']);
  assert.ok(!/substr\s*\(|<>/i.test(statement), `forme refusée par le pare-feu : ${statement}`);
  assert.match(statement, /c\.colId NOT LIKE 'gristHelper%' AND c\.colId != 'manualSort'/);
  const db = makeDb({ GFS_Files: { colonnes: [{ id: 'Name', type: 'Text' }, { id: 'Size', type: 'Int' }], lignes: [] }, Autre: { colonnes: [{ id: 'X', type: 'Text' }], lignes: [] } });
  const rows = (await db.sql(statement)).map(row => ({ ...row }));
  assert.deepEqual(rows, [{ tableId: 'GFS_Files', colId: 'Name', type: 'Text' }, { tableId: 'GFS_Files', colId: 'Size', type: 'Int' }],
    'ni `manualSort` ni `gristHelper_Display`, et seulement les tables demandées');
});

test('readRows : une liste de Grist se lit comme fetchTable la rend ; un texte qui n\'en est pas une reste tel quel ; le poids ajoute les octets comptés par SQL à ceux des colonnes lues', () => {
  const keep = [{ colId: 'Contenu', type: 'Attachments' }, { colId: 'Taille', type: 'Int' }, { colId: 'Nom', type: 'Text' }];
  const { data, weights } = readRows([{ id: 4, Contenu: '[7,9]', Taille: 300, Nom: 'é', gfs_octets: 10 }, { id: 5, Contenu: 'pas une liste', Taille: null, Nom: null, gfs_octets: 0 }], keep, new Set(['Contenu', 'Nom']));
  assert.deepEqual(data, { id: [4, 5], Contenu: [['L', 7, 9], 'pas une liste'], Taille: [300, null], Nom: ['é', null] });
  assert.deepEqual(weights, [10 + 5 + 2 + 2, 13]);
});

test('les deux lectures donnent les mêmes fichiers, le même poids et les mêmes lignes liées, à l\'octet près, pour chaque manifeste (SQLite réel)', { skip }, async () => {
  const db = makeDb(document());
  const reader = createLightReader({ sql: db.sql, threshold: 0 });
  await reader.prepare(['Publipostage_Modeles', 'Publipostage_Versions', 'GFS_Files', 'GFS_Trash'].map(table => ({ table, wanted: [] })));
  reader.learn(1);
  for (const manifest of [publipostage(), filesManifest()]) {
    const spec = manifest.fichiers[0];
    const full = db.fetchTable(spec.table);
    const light = await reader.read(spec.table, neededColumns(spec));
    assert.deepEqual(light.weights, full.id.map((unused, i) => rowWeigher(full)(i)), `${spec.table} : les poids des lignes`);
    assert.ok(!('Content' in light.data) || spec.table === 'GFS_Files', 'la cellule lourde n\'est pas rendue');
  }
  const versions = db.fetchTable('Publipostage_Versions');
  const lightVersions = await reader.read('Publipostage_Versions', ['Jeton']);
  assert.deepEqual(lightVersions.weights, versions.id.map((unused, i) => rowWeigher(versions)(i)));
});

test('loadFiles : la toute première lecture d\'un document est déjà légère, sans toucher aux tables lourdes ; elle rend exactement ce que rend la lecture complète, au même poids, et la suivante reste légère', { skip }, async () => {
  const db = makeDb(document());
  const apps = [{ manifest: publipostage() }, { manifest: form() }, filesEntry()];
  const first = await loadFiles(db.port, apps, ''); // la lecture complète, sans lecture légère : ce qu'il faut retrouver
  assert.equal(first.stats.light, false);
  assert.ok(first.stats.bytes >= 1000 && db.calls.includes('fetchTable Publipostage_Modeles'));
  db.calls.length = 0;
  const reader = createLightReader({ sql: db.sql, threshold: 1000 });
  assert.equal(reader.isActive(), true, 'rien n\'est su du document : la lecture légère d\'abord');
  const second = await loadFiles(db.port, apps, '', reader);
  assert.equal(second.stats.light, true);
  assert.equal(reader.isActive(), true, 'le poids compté dit « lourd » : elle reste');
  assert.deepEqual(second.files, first.files);
  assert.deepEqual(second.trash, first.trash);
  assert.deepEqual(second.problems, []);
  assert.equal(second.stats.bytes, first.stats.bytes);
  assert.ok(first.files.some(file => file.weight > 2000) && first.trash.some(file => file.app === 'publipostage'), 'les modèles lourds et la corbeille des apps y sont');
  const heavyTables = ['Publipostage_Modeles', 'Publipostage_Versions', 'GFS_Trash'];
  assert.ok(!db.calls.some(call => heavyTables.some(name => call === `fetchTable ${name}`)), `aucune table lourde n'est relue en entier : ${db.calls.filter(call => call.startsWith('fetch'))}`);
  const selected = call => call.split(', COALESCE')[0].split(', 0 AS gfs_octets')[0]; // la part de la lecture qui rend des cellules, sans le compte des octets
  const reads = db.calls.filter(call => call.startsWith('SELECT id'));
  assert.equal(reads.length, 4, 'une lecture SQL par table : modèles, versions, fichiers de GFS, corbeille');
  for (const call of reads) {
    if (/FROM "Publipostage_(Modeles|Versions)"$/.test(call)) assert.ok(!selected(call).includes('"Contenu"'), `le contenu d'un modèle n'est pas rendu : ${call}`);
    if (call.endsWith('FROM "GFS_Trash"')) assert.ok(!selected(call).includes('"Snapshot"'), `la copie JSON de la corbeille n'est pas rendue : ${call}`);
  }
  assert.ok(reads.some(call => call.includes('length(CAST("Contenu" AS BLOB))')) && reads.some(call => call.includes('length(CAST("Snapshot" AS BLOB))')), 'elles sont comptées, pour le poids');
  db.calls.length = 0;
  const third = await loadFiles(db.port, apps, '', reader);
  assert.equal(third.stats.light, true);
  assert.deepEqual(third.files, first.files);
  assert.ok(!db.calls.some(call => heavyTables.some(name => call === `fetchTable ${name}`)));
});

// Le même document, sous les noms anglais de Publipostage+ (js/apps/doc-names.js) : la table des modèles et quelques colonnes renommées, `Jeton` des versions aussi.
const ENGLISH_NAMES = { Nom: 'Name', Contenu: 'Content', TypeModele: 'TemplateType', DateModif: 'ModifiedAt', ModifiePar: 'ModifiedBy', Jeton: 'Token', EstParDefaut: 'IsDefault' };
function toEnglish(tables) {
  const out = {};
  for (const [name, table] of Object.entries(tables)) {
    const map = name === 'Publipostage_Modeles' ? ENGLISH_NAMES : (name === 'Publipostage_Versions' ? { Jeton: 'Token' } : {});
    out[name === 'Publipostage_Modeles' ? 'Publipostage_Templates' : name] = { colonnes: table.colonnes.map(column => ({ ...column, id: map[column.id] || column.id })),
      lignes: table.lignes.map(row => Object.fromEntries(Object.entries(row).map(([key, value]) => [map[key] || key, value]))) };
  }
  return out;
}

test('un document aux noms anglais : la lecture complète et la lecture légère donnent les mêmes fichiers, le même poids et la même corbeille avec le manifeste réécrit (SQLite réel)', { skip }, async () => {
  const db = makeDb(toEnglish(document()));
  const rowsOf = async statement => { const rows = await db.sql(statement); return Object.fromEntries(Object.keys(rows[0]).map(key => [key, rows.map(row => row[key])])); };
  const names = new DocNames({ doc: { fetchTable: name => rowsOf(name === '_grist_Tables' ? 'SELECT id, tableId FROM _grist_Tables' : 'SELECT id, parentId, colId FROM _grist_Tables_column') } });
  const item = { manifest: publipostage() };
  await names.refresh([item]);
  const apps = [names.adaptItem(item), filesEntry()];
  assert.equal(apps[0].manifest.fichiers[0].table, 'Publipostage_Templates');
  const reader = createLightReader({ sql: db.sql, threshold: 1000 });
  const first = await loadFiles(db.port, apps, ''); // la lecture complète
  assert.deepEqual(first.problems, []);
  assert.ok(first.files.some(file => file.app === 'publipostage' && file.name === 'Convocation' && file.weight > 5000), 'les modèles de la table renommée sont lus, avec le poids de leurs versions (Token)');
  assert.equal(first.stats.light, false);
  const second = await loadFiles(db.port, apps, '', reader);
  assert.equal(second.stats.light, true);
  assert.deepEqual(second.files, first.files);
  assert.deepEqual(second.trash, first.trash);
  assert.equal(second.stats.bytes, first.stats.bytes);
  const legacy = await loadFiles(makeDb(document()).port, [{ manifest: publipostage() }, filesEntry()], '');
  assert.deepEqual(first.files.map(file => [file.key, file.name, file.type, file.weight]), legacy.files.map(file => [file.key, file.name, file.type, file.weight]),
    'le même document sous les deux jeux de noms : les mêmes fichiers, au même poids');
  assert.deepEqual(first.trash.map(file => file.key), legacy.trash.map(file => file.key), 'et la même corbeille : ses entrées portent le nom du manifeste');
});

test('un document léger : la lecture légère ne sert qu\'une fois, le temps de compter son poids ; ensuite la lecture complète est la seule, sans rien de SQL', { skip }, async () => {
  const db = makeDb(document());
  const reader = createLightReader({ sql: db.sql });
  const first = await loadFiles(db.port, [{ manifest: publipostage() }], '', reader);
  assert.equal(first.stats.light, true, 'cette lecture-ci est légère');
  assert.ok(HEAVY_BYTES > 100000 && first.stats.bytes < HEAVY_BYTES);
  assert.equal(reader.isActive(), false, 'le poids compté est sous le seuil : elle laisse la place');
  assert.ok(db.calls.some(call => call.startsWith('SELECT')) && !db.calls.includes('fetchTable Publipostage_Modeles'), 'cette première lecture n\'a pas lu le contenu');
  db.calls.length = 0;
  const second = await loadFiles(db.port, [{ manifest: publipostage() }], '', reader);
  assert.equal(second.stats.light, false);
  assert.deepEqual(second.files, first.files);
  assert.deepEqual(db.calls.filter(call => call.startsWith('SELECT')), []);
  assert.ok(db.calls.includes('fetchTable Publipostage_Modeles'));
});

test('un document que le souvenir dit léger ne demande rien de SQL, jamais ; un document sans aucune table de fichiers non plus, même inconnu', { skip }, async () => {
  const db = makeDb(document());
  const known = createLightReader({ sql: db.sql });
  known.learn(1200);
  await loadFiles(db.port, [{ manifest: publipostage() }], '', known);
  await loadFiles(db.port, [{ manifest: publipostage() }], '', known);
  assert.deepEqual(db.calls.filter(call => call.startsWith('SELECT')), []);
  const empty = makeDb({ Clients: { colonnes: [{ id: 'Nom', type: 'Text' }], lignes: [{ Nom: 'Dupont' }] } });
  const reader = createLightReader({ sql: empty.sql });
  const found = await loadFiles(empty.port, [{ manifest: publipostage() }, { manifest: form() }, filesEntry()], '', reader);
  assert.deepEqual([found.files, found.problems, empty.calls], [[], [], []], 'ni cadre d\'envoi ni jeton pour un document où aucune app n\'a encore de table');
  assert.equal(reader.isActive(), false, 'zéro octet : léger');
});

test('une app illisible à la première lecture : son poids manque, « léger » n\'est pas conclu et la lecture légère reste', { skip }, async () => {
  const db = makeDb(document());
  const fetchTable = async name => { if (name === 'Publipostage_Modeles') throw new Error('accès refusé'); return db.fetchTable(name); };
  const sql = async statement => { if (statement.includes('FROM "Publipostage_Modeles"')) throw new Error('refus'); return db.sql(statement); };
  const partial = createLightReader({ sql: async () => { throw new Error('refus'); } });
  partial.learn(100, true);
  assert.equal(partial.isActive(), true, 'un compte partiel sous le seuil ne dit rien');
  partial.learn(HEAVY_BYTES, true);
  partial.learn(100, true);
  assert.equal(partial.isActive(), true, 'un compte partiel au-dessus du seuil dit « lourd », et le reste');
  const reader = createLightReader({ sql, warn: () => {} });
  const found = await loadFiles({ doc: { listTables: db.port.doc.listTables, fetchTable } }, [{ manifest: publipostage() }, filesEntry()], '', reader);
  assert.equal(found.problems.length, 1);
  reader.learn(100, true);
  assert.equal(found.stats.light, false, 'la lecture légère s\'est éteinte au refus');
});

test('un refus de Grist (403 : qui ne peut pas tout copier), une lecture coupée ou un serveur muet éteignent la lecture légère pour la session : l\'explorateur relit comme avant, sans rien perdre', { skip }, async () => {
  for (const failure of [Object.assign(new Error('refus'), { kind: 'http', status: 403 }), Object.assign(new Error('trop lent'), { kind: 'http', status: 400 }), new Error('muet')]) {
    const db = makeDb(document());
    let asked = 0;
    const reader = createLightReader({ sql: async () => { asked += 1; throw failure; }, threshold: 0 });
    const apps = [{ manifest: publipostage() }, filesEntry()];
    const first = await loadFiles(db.port, apps, '', reader);
    const second = await loadFiles(db.port, apps, '', reader);
    assert.equal(second.stats.light, false);
    assert.equal(reader.isActive(), false, failure.message);
    assert.deepEqual(second.files, first.files, 'les mêmes fichiers, lus en entier');
    assert.equal(asked, 1, 'une seule tentative : plus aucune requête une fois éteinte');
    assert.deepEqual(second.problems, []);
  }
});

test('une lecture de lignes coupée (la lecture de la structure a réussi) éteint aussi la lecture légère, et la table se lit en entier à ce tour-là', { skip }, async () => {
  const db = makeDb(document());
  let asked = 0;
  const sql = async statement => { asked += 1; if (statement.includes('_grist_Tables_column')) return db.sql(statement); throw new Error('lecture coupée'); };
  const reader = createLightReader({ sql, threshold: 0 });
  const apps = [{ manifest: publipostage() }];
  const first = await loadFiles(db.port, apps, '', reader);
  const second = await loadFiles(db.port, apps, '', reader);
  assert.equal(reader.isActive(), false);
  assert.deepEqual(second.files, first.files, 'les mêmes fichiers : la table est relue en entier, rien ne manque');
  assert.deepEqual(second.problems, []);
  const third = await loadFiles(db.port, apps, '', reader);
  assert.equal(third.stats.light, false);
  assert.equal(asked, 4, 'la structure, puis les trois lectures de lignes lancées ensemble (modèles, versions, corbeille) : plus rien ensuite');
});

test('les lectures de lignes partent ensemble, après la structure : un seul tour de jeton et de réseau pour toutes les tables, pas un par table', { skip }, async () => {
  const db = makeDb(document());
  let inFlight = 0;
  let peak = 0;
  const sql = async statement => {
    inFlight += 1;
    peak = Math.max(peak, inFlight);
    await new Promise(resolve => setTimeout(resolve, 5)); // un aller-retour : les lectures concurrentes se chevauchent, les autres se suivent
    try { return await db.sql(statement); } finally { inFlight -= 1; }
  };
  const reader = createLightReader({ sql, threshold: 0 });
  const apps = [{ manifest: publipostage() }, filesEntry()];
  const second = await loadFiles(db.port, apps, '', reader); // la première lecture est déjà légère
  assert.equal(second.stats.light, true);
  assert.equal(peak, 4, 'les quatre lectures de lignes (modèles, versions, fichiers de GFS, corbeille) sont en vol en même temps');
  assert.equal(db.calls.filter(call => call.startsWith('SELECT id')).length, 4, 'et chaque table n\'est lue qu\'une fois');
});

test('une lecture qui n\'est pas au plan (colonnes autres) se fait au moment où on la demande, et rend la même chose', { skip }, async () => {
  const db = makeDb(document());
  const reader = createLightReader({ sql: db.sql, threshold: 0 });
  reader.learn(1);
  await reader.prepare([{ table: 'Publipostage_Modeles', wanted: ['Nom'] }]);
  const planned = await reader.read('Publipostage_Modeles', ['Nom']);
  const other = await reader.read('Publipostage_Modeles', ['Nom', 'Jeton']);
  assert.deepEqual(Object.keys(planned.data).sort(), ['DateModif', 'EstParDefaut', 'Nom', 'Reel', 'Taille', 'id'], 'le nom voulu et toutes les colonnes qui ne sont pas du texte');
  assert.ok(Object.keys(other.data).includes('Jeton') && !Object.keys(planned.data).includes('Jeton'));
  assert.equal(db.calls.filter(call => call.startsWith('SELECT id')).length, 2);
});

test('la lecture légère dit une fois pourquoi elle s\'éteint, même quand plusieurs lectures échouent ensemble', { skip }, async () => {
  const db = makeDb(document());
  const said = [];
  const sql = async statement => { if (statement.includes('_grist_Tables_column')) return db.sql(statement); throw new Error('refus'); };
  const reader = createLightReader({ sql, threshold: 0, warn: error => said.push(error.message) });
  reader.learn(1);
  await reader.prepare(['Publipostage_Modeles', 'Publipostage_Versions', 'GFS_Trash'].map(table => ({ table, wanted: [] })));
  assert.equal(await reader.read('Publipostage_Modeles', []), null);
  assert.equal(await reader.read('GFS_Trash', []), null);
  assert.deepEqual(said, ['refus']);
});

test('une colonne que le document n\'a pas (un document ancien) se lit comme vide, dans les deux lectures ; une table que Grist ne connaît pas n\'est pas lue en SQL', { skip }, async () => {
  const data = document();
  data.Publipostage_Modeles.colonnes = data.Publipostage_Modeles.colonnes.filter(column => column.id !== 'ModifiePar');
  const db = makeDb(data);
  const reader = createLightReader({ sql: db.sql, threshold: 0 });
  const apps = [{ manifest: publipostage() }];
  const first = await loadFiles(db.port, apps, '', reader);
  const second = await loadFiles(db.port, apps, '', reader);
  assert.equal(second.stats.light, true);
  assert.deepEqual(second.files, first.files);
  assert.ok(second.files.every(file => file.by === ''));
  assert.equal(await reader.read('Table_inconnue', ['Nom']), null);
});

// ── Les colonnes tirées de la structure que le démarrage a déjà lue (17/12, « cinq échanges ramenés à deux ») : pas de jeton ni de lecture SQL de la structure au premier passage ──

// La lecture SQL de la structure (`schemaStatement`) parmi les appels de la base d'essai, qui compte aussi ses propres lectures des tables internes.
const schemaReads = db => db.calls.filter(call => call.includes('c.colId NOT LIKE')).length;

// Les tables internes de Grist telles que `fetchTable` les rend (en colonnes), lues dans la base d'essai ; `refuse` : Grist ne les donne pas.
const columnar = rows => Object.fromEntries(Object.keys(rows[0] || { id: 0 }).map(key => [key, rows.map(row => row[key])]));
function withStructure(db, { refuse = false } = {}) {
  const fetchTable = async name => {
    if (!name.startsWith('_grist_')) return db.port.doc.fetchTable(name);
    db.calls.push(`fetchTable ${name}`);
    if (refuse) throw new Error('refusé');
    return columnar(await db.sql(`SELECT * FROM ${name} ORDER BY id`));
  };
  return { ...db, port: { doc: { ...db.port.doc, fetchTable } } };
}
const structureOf = async db => [columnar(await db.sql('SELECT * FROM _grist_Tables ORDER BY id')), columnar(await db.sql('SELECT * FROM _grist_Tables_column ORDER BY id'))];

test('schemaFromStructure : les mêmes colonnes, les mêmes types et le même ordre que la lecture SQL de la structure, sans les colonnes d\'aide ni le rang (SQLite réel)', { skip }, async () => {
  const db = makeDb(document());
  const names = ['Publipostage_Modeles', 'Publipostage_Versions', 'GFS_Files', 'GFS_Trash'];
  const sqlRows = await db.sql(schemaStatement(names));
  const expected = new Map();
  for (const row of sqlRows) expected.set(row.tableId, [...(expected.get(row.tableId) || []), { colId: String(row.colId), type: String(row.type) }]);
  const [tables, columns] = await structureOf(db);
  const found = schemaFromStructure(tables, columns, names);
  assert.deepEqual([...found.keys()].sort(), [...expected.keys()].sort());
  for (const [name, list] of expected) assert.deepEqual(found.get(name), list, `${name} : les colonnes`);
  assert.ok(![...found.values()].flat().some(({ colId }) => colId === 'manualSort' || /^gristhelper/i.test(colId)));
});

test('schemaFromStructure : une table que la structure ne dit pas, ou une structure illisible, ne donne rien de sûr (null : la lecture SQL refait ce travail)', { skip }, async () => {
  const db = makeDb(document());
  const [tables, columns] = await structureOf(db);
  assert.equal(schemaFromStructure(tables, columns, ['GFS_Files', 'Table_Absente']), null);
  assert.equal(schemaFromStructure(null, columns, ['GFS_Files']), null);
  assert.equal(schemaFromStructure({ id: [1], tableId: ['GFS_Files'] }, {}, ['GFS_Files']).get('GFS_Files').length, 0, 'une table sans colonne dans la structure est une table sans colonne');
  assert.deepEqual([...schemaFromStructure(tables, columns, ['Nom invalide"; DROP', 'GFS_Files']).keys()], ['GFS_Files'], 'un nom qui n\'est pas un identifiant de Grist est écarté, comme par la lecture SQL');
});

test('loadFiles : au premier passage, les colonnes viennent de la structure déjà lue (aucune lecture SQL de la structure) et rendent les mêmes fichiers, au même poids ; les passages suivants relisent par SQL', { skip }, async () => {
  const base = makeDb(document());
  const apps = [{ manifest: publipostage() }, { manifest: form() }, filesEntry()];
  const full = await loadFiles(base.port, apps, '');
  const db = withStructure(makeDb(document()));
  const reader = createLightReader({ sql: db.sql, threshold: 1000 });
  const first = await loadFiles(db.port, apps, '', reader);
  assert.equal(first.stats.light, true);
  assert.deepEqual(first.files, full.files);
  assert.deepEqual(first.trash, full.trash);
  assert.equal(first.stats.bytes, full.stats.bytes);
  assert.ok(db.calls.includes('fetchTable _grist_Tables') && db.calls.includes('fetchTable _grist_Tables_column'), 'la structure est celle que le port rend (déjà lue par le démarrage)');
  assert.equal(schemaReads(db), 0, 'aucune lecture SQL de la structure');
  assert.equal(db.calls.filter(call => call.startsWith('SELECT id')).length, 4, 'une lecture de lignes par table, comme avant');
  db.calls.length = 0;
  const second = await loadFiles(db.port, apps, '', reader);
  assert.equal(second.stats.light, true);
  assert.deepEqual(second.files, full.files);
  assert.equal(schemaReads(db), 1, 'le passage suivant relit la structure par SQL : il ne lit pas deux tables internes entières à chaque relecture');
  assert.ok(!db.calls.includes('fetchTable _grist_Tables_column'));
});

test('loadFiles : la structure que Grist refuse (ou ne rend pas) ne coûte rien : les colonnes se lisent par SQL, la lecture légère reste allumée', { skip }, async () => {
  const db = withStructure(makeDb(document()), { refuse: true });
  const reader = createLightReader({ sql: db.sql, threshold: 1000, warn: () => assert.fail('rien ne doit s\'éteindre') });
  const first = await loadFiles(db.port, [{ manifest: publipostage() }, filesEntry()], '', reader);
  assert.equal(first.stats.light, true);
  assert.equal(schemaReads(db), 1);
  assert.equal(reader.isActive(), true);
});
