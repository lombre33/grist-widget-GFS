// Sonde (demande du porteur du 08/12, retour : « impossible d'ouvrir les PDF » du dossier « Pièces jointes de Grist », 403 sur le téléchargement) : le jeton d'accès que GFS
// demande pour télécharger une pièce est « en lecture seule ». Dans un document à règles d'accès, le propriétaire garde-t-il l'accès à la pièce avec ce jeton ? et avec un jeton
// qui peut écrire ? VRAI serveur Grist (`bash vrai-serveur.sh`), le widget demande les jetons (`grist.docApi.getAccessToken`), Node télécharge avec chacun.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node sonde-pj-jeton.mjs
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { PAGE_PORT, openGfs, pdfFile } from './lab-pdf.mjs';
import { call, apply } from './lab-rest.mjs';

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, server, {});
  const run = await openGfs(context, { lang: 'fr' });
  const { page, docId } = run;
  await call(page, 'POST', `/api/docs/${docId}/tables`, { tables: [{ id: 'Dossiers', columns: [{ id: 'Nom', fields: { type: 'Text' } }, { id: 'Piece', fields: { type: 'Attachments' } },
    { id: 'Autre', fields: { type: 'Attachments' } }] }] });
  await call(page, 'POST', `/api/docs/${docId}/tables/Dossiers/records`, { records: [{ fields: { Nom: 'Un' } }] });
  const upload = (name, bytes) => page.evaluate(async ([id, fileName, data]) => {
    const body = new FormData();
    body.append('upload', new File([Uint8Array.from(atob(data), char => char.charCodeAt(0))], fileName, { type: 'application/pdf' }));
    return (await (await fetch(`/api/docs/${id}/attachments`, { method: 'POST', body, headers: { 'X-Requested-With': 'XMLHttpRequest' } })).json())[0];
  }, [docId, name, Buffer.from(bytes).toString('base64')]);
  const piece = await upload('contrat.pdf', pdfFile('contrat.pdf', 1, 'Contrat').file.buffer);
  const autre = await upload('autre.pdf', pdfFile('autre.pdf', 1, 'Autre').file.buffer);
  await apply(run, [['UpdateRecord', 'Dossiers', 1, { Piece: ['L', piece], Autre: ['L', autre] }]]);

  const tokens = {};
  for (const readOnly of [true, false]) tokens[readOnly ? 'lecture seule' : 'écriture'] = await run.frame.evaluate(flag => window.grist.docApi.getAccessToken({ readOnly: flag }), readOnly);
  say('jeton (lecture seule) :', Object.keys(tokens['lecture seule']), tokens['lecture seule'].baseUrl);
  const get = async (label, which, id, extra = '') => {
    const { token, baseUrl } = tokens[which];
    const response = await fetch(`${baseUrl}/attachments/${id}/download?auth=${encodeURIComponent(token)}${extra}`);
    const text = response.status === 200 ? '' : (await response.text()).slice(0, 140);
    say(`${label.padEnd(58)} ${which.padEnd(13)} → ${response.status} ${text}`);
  };
  const cell = '&tableId=Dossiers&colId=Piece&rowId=1';

  say('--- sans règle d\'accès ---');
  for (const which of Object.keys(tokens)) await get('pièce de « Piece »', which, piece);

  const rules = async (label, formula, colIds) => {
    const ids = await call(page, 'GET', `/api/docs/${docId}/tables/_grist_ACLResources/records`);
    const old = (ids.json && ids.json.records) || [];
    void old;
    await apply(run, [['AddRecord', '_grist_ACLResources', -1, { tableId: 'Dossiers', colIds }], ['AddRecord', '_grist_ACLRules', null, { resource: -1, aclFormula: formula, permissionsText: '-R',
      rulePos: 1, memo: label }]]);
    await page.waitForTimeout(800);
  };

  say('--- règle : « Piece » fermée à qui n\'est pas propriétaire (user.Access != OWNER) ---');
  await rules('Piece fermée aux non-propriétaires', 'user.Access != OWNER', 'Piece');
  for (const which of Object.keys(tokens)) { await get('pièce de « Piece » (fermée)', which, piece); await get('pièce de « Autre » (ouverte)', which, autre); }
  for (const which of Object.keys(tokens)) await get('pièce de « Piece » avec sa cellule citée', which, piece, cell);

  const meta = await run.frame.evaluate(async () => { const t = await window.grist.docApi.fetchTable('_grist_Attachments'); return t.fileName; });
  say('noms que le widget lit (propriétaire) :', meta);
} finally {
  await browser.close();
  pages.close();
}
