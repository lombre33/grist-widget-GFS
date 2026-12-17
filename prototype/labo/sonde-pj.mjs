// Sonde (demande du porteur du 08/12) : GFS peut-il lire les pièces jointes des colonnes « Pièces jointes » de Grist sans les copier, et les règles d'accès tiennent-elles ?
// Joué dans un VRAI serveur Grist (`bash vrai-serveur.sh`) : un document avec une table `Dossiers` (colonnes `Piece` et `Cachee`, de type Attachments), des PDF envoyés par
// l'API REST et cités dans les cellules ; puis ce que le widget (`grist.docApi`, accès complet) et le téléchargement voient, avant et après une règle d'accès qui
// ferme la colonne `Cachee` à tout le monde, propriétaire compris. Rien n'est écrit par GFS : c'est une mesure.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node sonde-pj.mjs
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { call, apply, quiet } from './lab-rest.mjs';
import { PAGE_PORT, openGfs, pdfFile } from './lab-pdf.mjs';

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, server, { colorScheme: 'light' });
  const run = await openGfs(context, { lang: 'fr' });
  const { page, docId } = run;
  // Une règle d'accès change ce que Grist montre : le cadre de GFS peut être reconstruit ; on le retrouve à chaque lecture.
  const gfsFrame = async () => {
    for (let i = 0; i < 60; i++) {
      const found = page.frames().find(each => /prototype\/index\.html/.test(each.url()) && /access=full/.test(each.url()));
      if (found) { try { await found.waitForFunction(() => window.grist && document.body?.dataset.gfs === 'ready', null, { timeout: 2000 }); return found; } catch (error) { /* encore */ } }
      await page.waitForTimeout(500);
    }
    throw new Error('Le cadre de GFS ne revient pas.');
  };
  const doc = `/api/docs/${docId}`;

  const upload = (name, type, base64) => page.evaluate(async ([id, fileName, mime, data]) => {
    const body = new FormData();
    body.append('upload', new File([Uint8Array.from(atob(data), char => char.charCodeAt(0))], fileName, { type: mime }));
    const response = await fetch(`/api/docs/${id}/attachments`, { method: 'POST', body, headers: { 'X-Requested-With': 'XMLHttpRequest' } });
    return response.json();
  }, [docId, name, type, base64]);
  const pdf = (name, pages) => upload(name, 'application/pdf', pdfFile(name, pages, name).file.buffer.toString('base64'));

  say('--- semis ---');
  await call(page, 'POST', `${doc}/tables`, { tables: [{ id: 'Dossiers', columns: [{ id: 'Nom', fields: { type: 'Text' } }, { id: 'Piece', fields: { type: 'Attachments' } },
    { id: 'Cachee', fields: { type: 'Attachments' } }] }] });
  await call(page, 'POST', `${doc}/tables/Dossiers/records`, { records: [{ fields: { Nom: 'Dossier un' } }, { fields: { Nom: 'Dossier deux' } }] });
  const [[a1], [a2], [a3]] = await Promise.all([pdf('contrat.pdf', 2), pdf('devis.pdf', 1), pdf('secret.pdf', 1)]);
  const [[a4]] = [await upload('notes.txt', 'text/plain', Buffer.from('pas un PDF').toString('base64'))];
  const patched = await apply(run, [['UpdateRecord', 'Dossiers', 1, { Piece: ['L', a1, a4], Cachee: ['L', a3] }], ['UpdateRecord', 'Dossiers', 2, { Piece: ['L', a2] }]]);
  say('cellules écrites :', patched.status);
  say('lignes REST :', JSON.stringify((await call(page, 'GET', `${doc}/tables/Dossiers/records`)).json));
  await quiet(page, docId);
  say('pièces :', { a1, a2, a3, a4 });

  const widget = async name => (await gfsFrame()).evaluate(async table => {
    try { return { ok: true, data: await window.grist.docApi.fetchTable(table) }; } catch (error) { return { ok: false, error: String(error && error.message || error).slice(0, 160) }; }
  }, name);
  const download = (id, cell = '') => page.evaluate(async ([doc2, n, query]) => {
    const response = await fetch(`/api/docs/${doc2}/attachments/${n}/download${query}`);
    return { status: response.status, size: (await response.arrayBuffer()).byteLength };
  }, [docId, id, cell]);

  say('--- 1. ce que le widget voit (propriétaire, aucune règle) ---');
  const columns = await widget('_grist_Tables_column');
  const types = columns.ok ? columns.data.id.map((id, i) => [columns.data.colId[i], columns.data.type[i]]).filter(([, type]) => type === 'Attachments') : [];
  check('les colonnes « Pièces jointes » se trouvent dans _grist_Tables_column (type Attachments)', types.length === 2, types);
  const cells = await widget('Dossiers');
  check('la cellule donne les numéros des pièces : [\'L\', n, …]', cells.ok && JSON.stringify(cells.data.Piece) === JSON.stringify([['L', a1, a4], ['L', a2]]), cells.data && cells.data.Piece);
  const meta = await widget('_grist_Attachments');
  say('_grist_Attachments par le widget :', meta.ok ? { colonnes: Object.keys(meta.data), noms: meta.data.fileName, tailles: meta.data.fileSize, types: meta.data.fileExt || meta.data.fileType } : meta);
  check('les noms des pièces se lisent (fileName) : de quoi les lister sans les télécharger', meta.ok && meta.data.fileName.includes('contrat.pdf'));
  const first = await download(a1);
  check('le téléchargement rend les octets d\'une pièce citée', first.status === 200 && first.size > 100, first);

  say('--- 2. une règle ferme la colonne « Cachee » à tout le monde, propriétaire compris ---');
  const rule = await apply(run, [['AddRecord', '_grist_ACLResources', -1, { tableId: 'Dossiers', colIds: 'Cachee' }],
    ['AddRecord', '_grist_ACLRules', null, { resource: -1, aclFormula: '', permissionsText: '-R', rulePos: 1, memo: 'essai : la colonne Cachee est fermée' }]]);
  say('règle :', rule.status);
  await quiet(page, docId);
  const closed = await widget('Dossiers');
  check('le widget ne reçoit plus la colonne fermée', closed.ok && !('Cachee' in closed.data) && 'Piece' in closed.data, closed.ok ? Object.keys(closed.data) : closed);
  const metaClosed = await widget('_grist_Attachments');
  say('_grist_Attachments après la règle :', metaClosed.ok ? { noms: metaClosed.data.fileName } : metaClosed);
  const hidden = await download(a3);
  check('la pièce de la colonne fermée ne se télécharge plus (le serveur refuse)', hidden.status !== 200, hidden);
  const hiddenCell = await download(a3, '?tableId=Dossiers&colId=Cachee&rowId=1');
  check('avec la cellule citée (tableId, colId, rowId), le serveur refuse la colonne fermée', hiddenCell.status !== 200, hiddenCell);
  const openCell = await download(a1, '?tableId=Dossiers&colId=Piece&rowId=1');
  check('avec la cellule citée d\'une colonne ouverte, il rend la pièce', openCell.status === 200, openCell);
  const open = await download(a1);
  check('la pièce d\'une colonne ouverte se télécharge toujours', open.status === 200, open);
  const list = await call(page, 'GET', `${doc}/attachments`);
  say('REST /attachments après la règle :', list.status, list.json && list.json.records ? list.json.records.map(record => record.fields.fileName) : list.text);
} finally {
  await browser.close();
  pages.close();
}
