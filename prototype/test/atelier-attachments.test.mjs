// Les PDF des colonnes « Pièces jointes » pour l'atelier PDF (js/atelier/atelier-attachments.js ; demande du porteur du 08/12) : la liste vient des cellules que la
// personne peut lire, les noms de `_grist_Attachments` quand elle se lit (jamais devinés), et rien n'est copié. Les règles d'accès elles-mêmes sont celles de Grist :
// elles se mesurent dans un vrai serveur (labo/sonde-pj-acces.mjs, faits vérifiés 265).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { collectPdfs, idsOf, AttachmentPdfs } from '../js/atelier/atelier-attachments.js';

const schema = {
  Dossiers: { columns: [{ id: 'Nom', genre: 'text', formula: false }, { id: 'Piece', genre: 'file' }, { id: 'Cachee', genre: 'file' }] },
  Factures: { columns: [{ id: 'Calcul', genre: 'text', formula: true }, { id: 'Libelle', genre: 'text', formula: false }, { id: 'Scan', genre: 'file' }] },
  GFS_Fichiers: { columns: [{ id: 'Contenu', genre: 'file' }] },
  Autre: { columns: [{ id: 'Note', genre: 'text' }] },
};
const meta = {
  id: [1, 2, 3, 4, 5], fileName: ['contrat.pdf', 'logo.png', 'devis.PDF', 'vieux.pdf', 'scan.pdf'], fileSize: [1000, 200, 300, 400, 500],
  timeDeleted: [null, null, null, 1762000000, null],
};
const tables = {
  Dossiers: { id: [1, 2], Nom: ['Dossier un', ''], Piece: [['L', 1, 2], ['L', 3]] }, // « Cachee » fermée par une règle : la colonne n'est pas rendue
  Factures: { id: [7], Calcul: ['=x'], Libelle: ['Facture mars'], Scan: [['L', 4, 5]] },
  GFS_Fichiers: { id: [1], Contenu: [['L', 9]] },
};

test('idsOf : les numéros d\'une cellule de pièces jointes, rien pour une cellule vide ou qui n\'en est pas une', () => {
  assert.deepEqual(idsOf(['L', 3, 5]), [3, 5]);
  assert.deepEqual(idsOf([3, 5]), [3, 5]);
  assert.deepEqual(idsOf(null), []);
  assert.deepEqual(idsOf('texte'), []);
  assert.deepEqual(idsOf(['L']), []);
});

test('collectPdfs : seuls les PDF lisibles, nommés, avec leur cellule ; une colonne fermée, une pièce supprimée et les tables de GFS ne sont jamais listées', () => {
  const found = collectPdfs({ schema, tables, meta });
  assert.deepEqual(found.map(item => [item.table, item.column, item.row, item.name]), [['Dossiers', 'Piece', 1, 'contrat.pdf'], ['Dossiers', 'Piece', 2, 'devis.PDF'],
    ['Factures', 'Scan', 7, 'scan.pdf']], 'ni logo.png (pas un PDF), ni vieux.pdf (supprimé), ni GFS_Fichiers, ni la colonne Cachee');
  assert.deepEqual(found.map(item => item.size), [1000, 300, 500]);
  assert.equal(new Set(found.map(item => item.key)).size, 3, 'une clé par pièce et par cellule');
});

test('collectPdfs : la ligne se nomme par sa première colonne de texte non calculée, sinon par son numéro', () => {
  const found = collectPdfs({ schema, tables, meta });
  assert.deepEqual(found.map(item => item.rowName), ['Dossier un', '2', 'Facture mars']);
});

test('collectPdfs : quand les noms ne se lisent pas (un document à règles, vu par un éditeur), toutes les pièces des cellules lisibles sont proposées, sans nom', () => {
  const found = collectPdfs({ schema, tables, meta: null });
  assert.deepEqual(found.map(item => item.attachment), [1, 2, 3, 4, 5]);
  assert.ok(found.every(item => item.name === '' && item.size === 0));
  assert.deepEqual(collectPdfs({ schema, tables, meta: { id: [], fileName: [] } }).map(item => item.attachment), [1, 2, 3, 4, 5], 'une table des pièces vide : même chose');
});

test('AttachmentPdfs.list : un document sans colonne de pièces ne lit aucune table ; une table des pièces illisible laisse les pièces sans nom ; le téléchargement donne le numéro', async () => {
  const read = [];
  const downloads = [];
  const none = new AttachmentPdfs({ schema: async () => ({ Autre: schema.Autre }), fetchTable: async name => { read.push(name); return {}; }, download: async () => null });
  assert.deepEqual(await none.list(), []);
  assert.deepEqual(read, []);
  const refused = new AttachmentPdfs({ schema: async () => schema, fetchTable: async name => { if (name === '_grist_Attachments') throw new Error('refusé'); return tables[name]; },
    download: async id => { downloads.push(id); return new Blob(['x']); } });
  const found = await refused.list();
  assert.equal(found.length, 5);
  await refused.download(found[0]);
  assert.deepEqual(downloads, [1]);
  const broken = new AttachmentPdfs({ schema: async () => { throw new Error('accès complet requis'); }, fetchTable: async () => ({}), download: async () => null });
  await assert.rejects(broken.list(), /accès complet/);
});
