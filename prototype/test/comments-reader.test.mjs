// Les commentaires que les apps déclarent (js/sharing/comments-reader.js, contrats 11.18 point 5) : la table lue avec les droits de la personne, rangée par
// fichier, lue au plus toutes les 15 secondes, sans jamais gêner la liste quand elle manque ou qu'elle est refusée.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { listSignature } from '../js/explorer/list-signature.js';
import { CommentsReader, commentRows, commentSpecs, commentsSignature, toSeconds, PACE, SLOW_PACE, SLOW_AFTER } from '../js/sharing/comments-reader.js';

const pp = (extra = {}) => ({ manifest: { id: 'publipostage', fichiers: [{ table: 'Publipostage_Modeles', colonnes: { id: 'id', nom: 'Nom' },
  commentaires: { table: 'Publipostage_Comments', fichier: 'TemplateId', auteur: 'Author', date: 'CreatedAt', texte: 'Text', ...extra } }] } });
const table = rows => ({ id: rows.map((_, i) => i + 1), TemplateId: rows.map(r => r[0]), Author: rows.map(r => r[1]), Text: rows.map(r => r[2]), CreatedAt: rows.map(r => r[3]) });
const spec = { app: 'publipostage', table: 'Publipostage_Comments', fichier: 'TemplateId', auteur: 'Author', date: 'CreatedAt', texte: 'Text' };

test('les tables déclarées : une par app et par table, rien pour une app qui n\'en déclare pas ou qui la déclare mal', () => {
  const twin = pp();
  twin.manifest.fichiers.push({ ...twin.manifest.fichiers[0], table: 'Autre' });
  assert.deepEqual(commentSpecs([pp(), { manifest: { id: 'form', fichiers: [{ table: 'Form_Forms' }] } }, twin]), [spec].map(one => ({ ...one })));
  assert.deepEqual(commentSpecs([pp({ table: 3 }), pp({ fichier: undefined }), null, {}]), []);
  assert.deepEqual(commentSpecs(null), []);
});

test('une date de commentaire : des secondes de Grist, un texte ISO (celui de Publipostage+), ou rien', () => {
  assert.equal(toSeconds(1700000000), 1700000000);
  assert.equal(toSeconds(1700000000000), 1700000000, 'des millisecondes');
  assert.equal(toSeconds('2026-12-01T08:30:00.000Z'), Date.parse('2026-12-01T08:30:00Z') / 1000);
  assert.equal(toSeconds('1700000000'), 1700000000);
  for (const nothing of ['', '   ', 'hier', null, undefined, NaN, {}]) assert.equal(toSeconds(nothing), null);
});

test('les lignes d\'une table : rangées par fichier, auteur, date et texte ; une ligne sans fichier ou sans date est ignorée', () => {
  const rows = commentRows(spec, table([
    [1, 'ana@exemple.org', 'Bonjour', '2026-12-01T08:00:00.000Z'],
    [1, 'bob@exemple.org', 'Voyez @[Moi](moi@exemple.org)', 1796115000],
    [2, 'ana@exemple.org', 'Autre fichier', 1796115100],
    [null, 'ana@exemple.org', 'Un fil de PDF', 1796115200],
    [0, 'ana@exemple.org', 'Sans modèle', 1796115200],
    [3, 'ana@exemple.org', 'Sans date', ''],
  ]));
  assert.deepEqual([...rows.keys()], ['publipostage:1', 'publipostage:2']);
  assert.deepEqual(rows.get('publipostage:1').map(row => [row.id, row.by, row.text]), [[1, 'ana@exemple.org', 'Bonjour'], [2, 'bob@exemple.org', 'Voyez @[Moi](moi@exemple.org)']]);
  assert.equal(rows.get('publipostage:1')[0].ts, Date.parse('2026-12-01T08:00:00Z') / 1000);
  assert.equal(commentRows(spec, null).size, 0);
  assert.equal(commentRows(spec, { id: [1] }).size, 0, 'une colonne qui manque : aucun commentaire');
});

// Un document de doublure : la table de commentaires, les lectures comptées, un horloge à la main.
function bench({ rows = [[1, 'ana@exemple.org', 'Bonjour', 1796115000]], fail = false, tables = ['Publipostage_Modeles', 'Publipostage_Comments'], hidden = false } = {}) {
  const log = { fetched: [] };
  const clock = { at: 1000000 };
  const doc = { fetchTable: async name => { log.fetched.push(name); clock.at += clock.slow || 0; if (fail) throw new Error('accès refusé'); return table(rows); } };
  const reader = new CommentsReader({ now: () => clock.at, hidden: () => hidden });
  return { reader, log, clock, port: { doc }, tables };
}

test('la lecture : la table déclarée, une seule fois par quart de minute, la même Map tant qu\'on ne relit pas', async () => {
  const b = bench();
  const first = await b.reader.read(b.port, b.tables, [pp()]);
  assert.deepEqual([...first.keys()], ['publipostage:1']);
  b.clock.at += PACE - 1;
  assert.equal(await b.reader.read(b.port, b.tables, [pp()]), first);
  assert.deepEqual(b.log.fetched, ['Publipostage_Comments'], 'pas de relecture avant 15 secondes');
  b.clock.at += 2;
  const again = await b.reader.read(b.port, b.tables, [pp()]);
  assert.equal(b.log.fetched.length, 2);
  assert.equal(again, first, 'rien n\'a changé : la même Map, la liste ne bouge pas');
});

test('un commentaire de plus change ce que la liste voit ; une lecture longue espace les suivantes à une minute', async () => {
  const b = bench();
  const first = await b.reader.read(b.port, b.tables, [pp()]);
  b.clock.at += PACE;
  b.clock.slow = 0;
  await b.reader.read(b.port, b.tables, [pp()]);
  assert.equal(JSON.stringify(commentsSignature(first)), JSON.stringify(commentsSignature(await b.reader.read(b.port, b.tables, [pp()]))));
  const slow = bench();
  slow.clock.slow = SLOW_AFTER + 1;
  await slow.reader.read(slow.port, slow.tables, [pp()]);
  slow.clock.slow = 0;
  slow.clock.at += PACE + 1;
  await slow.reader.read(slow.port, slow.tables, [pp()]);
  assert.equal(slow.log.fetched.length, 1, 'une lecture longue : pas avant une minute');
  slow.clock.at += SLOW_PACE;
  await slow.reader.read(slow.port, slow.tables, [pp()]);
  assert.equal(slow.log.fetched.length, 2);
});

test('la signature dit un commentaire de plus et un texte qui change de longueur ; rien sans table déclarée', () => {
  const one = commentRows(spec, table([[1, 'a@x.fr', 'abc', 1796115000]]));
  const two = commentRows(spec, table([[1, 'a@x.fr', 'abc', 1796115000], [1, 'b@x.fr', 'd', 1796115001]]));
  const longer = commentRows(spec, table([[1, 'a@x.fr', 'abcdef', 1796115000]]));
  assert.notEqual(JSON.stringify(commentsSignature(one)), JSON.stringify(commentsSignature(two)));
  assert.notEqual(JSON.stringify(commentsSignature(one)), JSON.stringify(commentsSignature(longer)));
  assert.equal(commentsSignature(null), null);
});

test('une table absente, refusée ou une page cachée : jamais d\'erreur, aucun commentaire, un seul avertissement', async () => {
  const absent = bench({ tables: ['Publipostage_Modeles'] });
  assert.equal((await absent.reader.read(absent.port, absent.tables, [pp()])).size, 0);
  assert.deepEqual(absent.log.fetched, [], 'une table que l\'app n\'a pas créée ne se demande pas');
  const warns = [];
  const warn = console.warn;
  console.warn = (...args) => warns.push(args[0]);
  try {
    const refused = bench({ fail: true });
    assert.equal((await refused.reader.read(refused.port, refused.tables, [pp()])).size, 0);
    refused.clock.at += PACE;
    await refused.reader.read(refused.port, refused.tables, [pp()]);
    assert.equal(warns.length, 1, 'l\'avertissement ne se répète pas à chaque lecture');
  } finally { console.warn = warn; }
  const hidden = bench({ hidden: true });
  const first = await hidden.reader.read(hidden.port, hidden.tables, [pp()]);
  hidden.clock.at += 10 * PACE;
  assert.equal(await hidden.reader.read(hidden.port, hidden.tables, [pp()]), first);
  assert.equal(hidden.log.fetched.length, 1, 'page cachée : jamais de relecture');
  assert.equal(await bench().reader.read(bench().port, null, [{ manifest: { id: 'form', fichiers: [] } }]), null, 'aucune app n\'en déclare : rien (null)');
});

test('la liste se redessine quand un commentaire arrive ; sans table déclarée la signature est celle d\'avant', () => {
  const read = comments => ({ files: [], trash: [], folders: [], comments });
  const some = new Map([['publipostage:1', [{ id: 1, by: 'a', ts: 1, text: 'Bonjour' }]]]);
  assert.notEqual(listSignature(read(some)), listSignature(read(new Map())));
  assert.notEqual(listSignature(read(some)), listSignature(read(new Map([['publipostage:1', [{ id: 1, by: 'a', ts: 1, text: 'Bonjour @[Cécile](c@e.org)' }]]]))), 'un tag ajouté à un texte déjà écrit');
  assert.equal(listSignature(read(some)), listSignature(read(new Map([['publipostage:1', [{ id: 1, by: 'a', ts: 1, text: 'Bonjour' }]]]))));
  assert.equal(listSignature(read(null)), listSignature(read(undefined)));
});

