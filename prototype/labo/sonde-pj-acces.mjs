// Sonde (demande du porteur du 08/12) : les règles d'accès d'une colonne « Pièces jointes » tiennent-elles pour les pièces, vues par quelqu'un qui n'est pas propriétaire ?
// VRAI serveur Grist (`GRIST_MULTI=1 bash vrai-serveur.sh`), sans navigateur : chaque personne a sa session (lab-multi.mjs). Le propriétaire ferme la colonne `Cachee` à qui
// n'est pas propriétaire ; l'éditeur et le lecteur essaient de lire les cellules, la liste des pièces et leur contenu, avec et sans la cellule citée.
//   GRIST_MULTI=1 bash vrai-serveur.sh && node sonde-pj-acces.mjs
import { say, check } from './lab-common.mjs';
import { login, newDocument, share, applyAs } from './lab-multi.mjs';
import { pdfFile } from './lab-pdf.mjs';

const owner = await login('owner@example.com');
const editor = await login('editor@example.com');
const viewer = await login('viewer@example.com');
const docId = await newDocument(owner, `Pièces jointes ${Date.now()}`);
await share(owner, docId, { 'editor@example.com': 'editors', 'viewer@example.com': 'viewers' });
await owner.call('POST', `/api/docs/${docId}/tables`, { tables: [{ id: 'Dossiers', columns: [{ id: 'Nom', fields: { type: 'Text' } }, { id: 'Piece', fields: { type: 'Attachments' } },
  { id: 'Cachee', fields: { type: 'Attachments' } }] }] });
await owner.call('POST', `/api/docs/${docId}/tables/Dossiers/records`, { records: [{ fields: { Nom: 'Un' } }] });
const bytes = name => pdfFile(name, 1, name).file.buffer;
const open = (await owner.upload(docId, 'contrat.pdf', 'application/pdf', bytes('contrat.pdf'))).json[0];
const secret = (await owner.upload(docId, 'secret.pdf', 'application/pdf', bytes('secret.pdf'))).json[0];
await applyAs(owner, docId, [['UpdateRecord', 'Dossiers', 1, { Piece: ['L', open], Cachee: ['L', secret] }]]);
say('pièces :', { open, secret });
const cell = (colId, rowId = 1) => ({ tableId: 'Dossiers', colId, rowId });

say('--- sans règle : l\'éditeur lit tout ---');
const before = await editor.call('GET', `/api/docs/${docId}/tables/_grist_Attachments/records`);
say('éditeur, sans règle : _grist_Attachments →', before.status, before.json && before.json.records ? before.json.records.map(record => record.fields.fileName) : before.text.slice(0, 160));
check('l\'éditeur télécharge la pièce de la colonne « Cachee »', (await editor.download(docId, secret, cell('Cachee'))).status === 200);

const rule = await applyAs(owner, docId, [['AddRecord', '_grist_ACLResources', -1, { tableId: 'Dossiers', colIds: 'Cachee' }],
  ['AddRecord', '_grist_ACLRules', null, { resource: -1, aclFormula: 'user.Access != OWNER', permissionsText: '-R', rulePos: 1, memo: 'essai : Cachee fermée aux non-propriétaires' }]]);
say('règle posée :', rule.status);

for (const person of [editor, viewer]) {
  const who = person.email.split('@')[0];
  say(`--- ${who} (règle : colonne « Cachee » fermée aux non-propriétaires) ---`);
  const rows = await person.call('GET', `/api/docs/${docId}/tables/Dossiers/records`);
  const fields = rows.json && rows.json.records ? Object.keys(rows.json.records[0].fields) : rows.text;
  check(`${who} : la cellule fermée n'est pas rendue (lecture des lignes)`, Array.isArray(fields) && !fields.includes('Cachee') && fields.includes('Piece'), fields);
  const list = await person.call('GET', `/api/docs/${docId}/attachments`);
  say(`${who} : GET /attachments →`, list.status, list.json && list.json.records ? list.json.records.map(record => record.fields.fileName) : list.text.slice(0, 120));
  const meta = await person.call('GET', `/api/docs/${docId}/tables/_grist_Attachments/records`);
  say(`${who} : _grist_Attachments (comme le lirait le widget) →`, meta.status, meta.json && meta.json.records ? meta.json.records.map(record => record.fields.fileName) : meta.text.slice(0, 160));
  const withCell = await person.download(docId, secret, cell('Cachee'));
  const without = await person.download(docId, secret);
  const openCell = await person.download(docId, open, cell('Piece'));
  const openWithout = await person.download(docId, open);
  say(`${who} : pièce fermée avec la cellule ${withCell.status}, sans ${without.status} ; pièce ouverte avec la cellule ${openCell.status}, sans ${openWithout.status}`);
  check(`${who} : la pièce de la colonne fermée est refusée quand on cite sa cellule`, withCell.status !== 200, withCell);
  check(`${who} : la pièce de la colonne fermée est refusée même sans citer la cellule`, without.status !== 200, without);
  check(`${who} : la pièce d'une colonne ouverte se télécharge en citant sa cellule`, openCell.status === 200, openCell);
}
