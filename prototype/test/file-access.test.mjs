// Ce que GFS dit à une app de chacun de ses fichiers (contrats 5.4, point 18 ; js/sharing/file-access.js, js/broker/file-origins.js) : d'où il vient pour la personne et ce que « Partager… »
// lui y donne. Le calcul se mesure dans un vrai Grist (labo/run-agendas-origines.mjs, sept comptes) ; ici, ses cas et ses bords.
import test from 'node:test';
import assert from 'node:assert/strict';
import { applyAccess, originOf, rightOf, originsAnswer } from '../js/sharing/file-access.js';
import { FileOrigins } from '../js/broker/file-origins.js';
import { readSpaces } from '../js/sharing/spaces-filing.js';

// Une table d'agendas telle que `fetchTable` la rend, avec les colonnes que le partage pose (listes de Grist : ['L', …]).
const table = (rows, extra = {}) => ({
  id: rows.map(row => row.id), GFS_Author: rows.map(row => row.author), GFS_Admins: rows.map(row => ['L', ...(row.admins || [])]),
  GFS_Writers: rows.map(row => ['L', ...(row.writers || [])]), GFS_CatsWrite: rows.map(row => ['L', ...(row.catsWrite || [])]), ...extra });
const file = (id, patch = {}) => ({ id: String(id), row: id, type: 'agenda', ...patch });
const ME = 'Ana@Example.com';

test('le droit est celui du partage : administrer avant écrire avant lire, par adresse (casse ignorée) ou par « les éditeurs »', () => {
  const data = table([
    { id: 1, author: 'ana@example.com', admins: ['ana@example.com'] },
    { id: 2, author: 'bob@example.com', admins: ['bob@example.com'], writers: ['ana@example.com', 'bob@example.com'] },
    { id: 3, author: 'bob@example.com', admins: ['bob@example.com'], writers: ['bob@example.com'] },
    { id: 4, author: 'bob@example.com', admins: ['bob@example.com'], catsWrite: ['editeurs'] },
    { id: 5, author: 'bob@example.com', admins: ['bob@example.com', 'ana@example.com'] },
  ]);
  const files = applyAccess([1, 2, 3, 4, 5].map(id => file(id)), data, ME);
  assert.deepEqual(files.map(item => item.access.right), ['admin', 'ecriture', 'lecture', 'ecriture', 'admin']);
  assert.deepEqual(files.map(item => item.access.mine), [true, false, false, false, false], 'l\'auteur est celui que Grist a écrit à la création, pas celui qui administre');
});

test('sans les colonnes du partage (document sans partage, lecture légère), ou sans adresse, rien n\'est posé : l\'app n\'en sait pas plus que Grist', () => {
  const data = table([{ id: 1, author: 'ana@example.com', admins: ['ana@example.com'] }]);
  for (const missing of ['GFS_Author', 'GFS_Admins', 'GFS_Writers']) {
    const copy = { ...data };
    delete copy[missing];
    assert.equal(applyAccess([file(1)], copy, ME)[0].access, undefined, `sans ${missing}`);
  }
  assert.equal(applyAccess([file(1)], data, '')[0].access, undefined, 'l\'adresse n\'est pas connue : GFS ne devine pas');
  assert.equal(applyAccess([file(1)], null, ME)[0].access, undefined);
  assert.equal(applyAccess([file(9)], data, ME)[0].access, undefined, 'une ligne que la lecture n\'a pas rendue');
});

test('l\'origine : un Espace (avec son nom), sinon « moi » pour l\'auteur, sinon « partagé » (une personne, un groupe ou une catégorie l\'a donné) ; sans partage, tout est « moi »', () => {
  const spaces = readSpaces({ id: [1], Key: ['s1'], Name: ['Compta'] }, { id: [], Target: [], Space: [], Folder: [] });
  assert.deepEqual(originOf(file(1, { space: { key: 's1', folder: '' }, access: { right: 'lecture', mine: false } }), spaces), { origine: 'espace', espace: 'Compta' });
  assert.deepEqual(originOf(file(1, { space: { key: 'inconnu', folder: '' } }), spaces), { origine: 'espace', espace: '' }, 'un Espace que la personne ne lit pas : son nom n\'est pas dit');
  assert.deepEqual(originOf(file(1, { access: { right: 'admin', mine: true } }), spaces), { origine: 'moi' });
  assert.deepEqual(originOf(file(1, { access: { right: 'lecture', mine: false } }), spaces), { origine: 'partage' });
  assert.deepEqual(originOf(file(1, { direct: { by: 'bob@example.com' } }), spaces), { origine: 'partage' });
  assert.deepEqual(originOf(file(1), null), { origine: 'moi' }, 'document sans partage : tout y est à tout le monde');
});

test('le droit rendu : le partage ; le propriétaire du document administre tout ; un document en lecture seule ne s\'écrit pour personne ; sans partage, Grist décide', () => {
  const shared = file(1, { access: { right: 'lecture', mine: false } });
  assert.equal(rightOf(shared), 'lecture');
  assert.equal(rightOf(shared, { owner: true }), 'admin', 'la première règle de chaque fichier : les propriétaires gardent la main');
  assert.equal(rightOf(file(2, { access: { right: 'admin', mine: true } }), { readonly: true, owner: true }), 'lecture');
  assert.equal(rightOf(file(3)), 'ecriture', 'sans partage : on dit écriture, Grist refusera au besoin');
});

test('la réponse : `partage` dit si les fichiers sont couverts, puis { id, type, origine, espace?, droit } par fichier ; rien d\'autre ne sort', () => {
  const none = originsAnswer([file(1), file(2)]);
  assert.equal(none.partage, false);
  assert.deepEqual(none.fichiers, [{ id: '1', type: 'agenda', origine: 'moi', droit: 'ecriture' }, { id: '2', type: 'agenda', origine: 'moi', droit: 'ecriture' }]);
  const some = originsAnswer([file(1, { access: { right: 'ecriture', mine: false }, name: 'Équipe', by: 'bob@example.com', folder: 'x', weight: 3 })]);
  assert.equal(some.partage, true);
  assert.deepEqual(Object.keys(some.fichiers[0]).sort(), ['droit', 'id', 'origine', 'type'], 'ni le nom, ni l\'auteur, ni le dossier, ni la ligne : l\'app les lit dans sa propre table');
  assert.deepEqual(originsAnswer([]), { partage: false, fichiers: [] });
});

// ---- l'appel `origines`
const host = (patch = {}) => ({ fullAccess: () => true, readonly: () => false, isOwner: async () => false,
  appById: id => (id === 'calendrier' ? { app: { id }, manifest: { id, fichiers: [{ table: 'Calendrier_Agendas' }] } } : null),
  loadFiles: async () => ({ files: [file(1, { access: { right: 'lecture', mine: false } })], spaces: null, problems: [] }), ...patch });
const ask = (patch, id = 'calendrier') => new FileOrigins(host(patch)).handlers({ id }).origines();

test('`origines` : la réponse du courtier pour une app qui déclare des fichiers', async () => {
  assert.deepEqual(await ask(), { partage: true, fichiers: [{ id: '1', type: 'agenda', origine: 'partage', droit: 'lecture' }] });
  assert.deepEqual((await ask({ isOwner: async () => true })).fichiers[0].droit, 'admin');
  assert.deepEqual((await ask({ readonly: () => true, isOwner: async () => true })).fichiers[0].droit, 'lecture');
});

test('`origines` : jamais une erreur — sans accès complet, table illisible ou lecture qui échoue, `fichiers: null` et une raison fermée ; une app sans fichier reçoit une liste vide', async () => {
  assert.deepEqual(await ask({ fullAccess: () => false }), { partage: false, fichiers: null, raison: 'acces' });
  assert.deepEqual(await ask({ loadFiles: async () => ({ files: [], spaces: null, problems: [{ app: 'calendrier', reason: 'x' }] }) }), { partage: false, fichiers: null, raison: 'lecture' });
  const warn = console.warn;
  console.warn = () => {};
  try { assert.deepEqual(await ask({ loadFiles: async () => { throw new Error('Grist ne répond pas'); } }), { partage: false, fichiers: null, raison: 'inconnue' }); } finally { console.warn = warn; }
  assert.deepEqual(await ask({}, 'autre'), { partage: false, fichiers: [] }, 'une app inconnue de GFS, ou sans fichier : rien à dire');
  assert.deepEqual(await ask({ appById: () => ({ manifest: { id: 'x' } }) }), { partage: false, fichiers: [] });
});

test('`origines` : deux demandes qui se suivent ne lisent le document qu\'une fois', async () => {
  let reads = 0;
  const origins = new FileOrigins(host({ loadFiles: async () => { reads += 1; await new Promise(resolve => setTimeout(resolve, 20)); return { files: [], spaces: null, problems: [] }; } }));
  const calls = origins.handlers({ id: 'calendrier' });
  await Promise.all([calls.origines(), calls.origines()]);
  assert.equal(reads, 1);
  await calls.origines();
  assert.equal(reads, 2, 'une fois la lecture rendue, la demande suivante relit : le partage a pu changer');
});

// ---- la lecture complète de l'explorateur pose le droit et l'origine sur les fichiers (js/explorer/explorer-data.js, `readAppFiles`)
import { loadFiles } from '../js/explorer/explorer-data.js';
import { publipostage } from './helpers.mjs';

test('`loadFiles` (lecture complète) : le droit et l\'origine viennent des colonnes du partage ; un Espace gagne ; sans ces colonnes, rien n\'est posé', async () => {
  const manifest = publipostage();
  const spec = manifest.fichiers[0];
  const base = { id: [1, 2, 3], Nom: ['À moi', 'Reçu', 'Dans l\'Espace'], TypeModele: ['', '', ''], DateModif: [0, 0, 0], ModifiePar: ['', '', ''] };
  const sharing = { GFS_Author: ['ana@exemple.org', 'ben@exemple.org', 'ben@exemple.org'],
    GFS_Admins: [['L', 'ana@exemple.org'], ['L', 'ben@exemple.org'], ['L', 'ben@exemple.org']],
    GFS_Writers: [['L'], ['L', 'ana@exemple.org'], ['L']], GFS_CatsWrite: [['L'], ['L'], ['L']],
    GFS_Readers: [['L', 'ana@exemple.org'], ['L', 'ana@exemple.org'], ['L', 'ana@exemple.org']], GFS_Direct: [['L'], ['L', 'ana@exemple.org>ben@exemple.org'], ['L']] };
  const read = async (data, identity = 'ana@exemple.org') => (await loadFiles({ doc: { listTables: async () => Object.keys(data),
    fetchTable: async name => { if (!data[name]) throw new Error(`table inconnue ${name}`); return data[name]; } } }, [{ manifest }], identity)).files;
  const space = { GFS_Spaces: { id: [1], Key: ['s1'], Name: ['Compta'] }, GFS_Placement: { id: [1], Target: [`${manifest.id}:3`], Space: ['s1'], Folder: [''] } };
  const files = await read({ [spec.table]: { ...base, ...sharing }, ...space });
  assert.deepEqual(files.map(item => item.access), [{ right: 'admin', mine: true }, { right: 'ecriture', mine: false }, { right: 'lecture', mine: false }]);
  assert.deepEqual(originsAnswer(files, { spaces: null }).fichiers.map(item => [item.origine, item.droit]), [['moi', 'admin'], ['partage', 'ecriture'], ['espace', 'lecture']]);
  const bare = await read({ [spec.table]: base });
  assert.ok(bare.every(item => item.access === undefined), 'un document sans partage : rien de posé, l\'explorateur est inchangé');
  assert.equal(originsAnswer(bare).partage, false);
});
