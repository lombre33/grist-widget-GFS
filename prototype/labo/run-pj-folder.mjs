// Le dossier « Pièces jointes de Grist » de l'explorateur (js/explorer/pj-folder.js, explorer-pj-view.js, explorer-pj-menus.js) joué dans un VRAI serveur Grist
// (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris et au vrai clavier. Un document porte deux tables à colonnes « Pièces jointes » (Dossiers, Factures), une
// table sans pièce (Notes) et de vraies pièces (deux PDF, un PNG, un tableur, un PDF de facture).
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-pj-folder.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. Le volet a sa ligne ; la racine montre les tables à pièces, sans compte tant qu'elles ne sont pas lues ; une table se lit à l'ouverture de son dossier.
//   2. Dossier > colonne > fichiers : nom, type, poids, date ; l'information dit la ligne de la table ; pas d'étoile ni de glisser.
//   3. Jamais un geste qui touche aux cellules : renommer, déplacer, supprimer, couper sont grisés ou refusés avec la phrase qui dit où ça se change.
//   4. Télécharger rend les octets de la pièce ; « Atelier PDF » la lit sans la copier ; la liste est celle de Grist à chaque visite.
//   5. Dans un document à règle d'accès (colonne fermée aux non-propriétaires), Grist refuse la pièce au jeton en lecture seule : le téléchargement est refait
//      avec le jeton qui peut écrire et rend les mêmes octets (retour du porteur du 08/12 : « impossible d'ouvrir les pdf » sur son Grist).
import { createServer } from 'node:http';
import { createHash } from 'node:crypto';
import { readFileSync, mkdtempSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { call, apply } from './lab-rest.mjs';
import { PAGE_PORT, openGfs, pdfFile, contrastProblems, shot, waitFor, goTo, names, folders, toast, pressGreyed } from './lab-pdf.mjs';
import { tiles, lineNames, painted, atelier, reloadGfs } from './lab-atelier.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const fr = lang === 'fr';
const sha = bytes => createHash('sha256').update(bytes).digest('hex');
// Un PNG de 1 pixel : de vrais octets d'image, pour une pièce qui n'est pas un PDF.
const PNG = Buffer.from('iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAYAAAAfFcSJAAAADUlEQVR4nGP4z8DwHwAFAAH/q842iQAAAABJRU5ErkJggg==', 'base64');

const upload = (page, docId, name, type, bytes) => page.evaluate(async ([id, fileName, mime, data]) => {
  const body = new FormData();
  body.append('upload', new File([Uint8Array.from(atob(data), char => char.charCodeAt(0))], fileName, { type: mime }));
  const response = await fetch(`/api/docs/${id}/attachments`, { method: 'POST', body, headers: { 'X-Requested-With': 'XMLHttpRequest' } });
  return (await response.json())[0];
}, [docId, name, type, Buffer.from(bytes).toString('base64')]);

// Les lignes de la liste, dossiers et fichiers : leur nom, dans l'ordre.
const rowsOf = frame => frame.locator('.ex-list .ls-row .nm .t').allTextContents();
const row = (frame, name) => frame.locator('.ex-list .ls-row').filter({ has: frame.locator('.nm .t', { hasText: new RegExp(`^${name.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }) });
const crumbsOf = frame => frame.locator('.crumbs').innerText().then(text => text.replace(/\s+/g, ' ').trim());
const captionOf = async (frame, name) => (await row(frame, name).locator('.ty .pill').textContent()).trim();

async function prepare(run) {
  const { page, docId } = run;
  say('--- 0. un document avec des pièces jointes ---');
  await call(page, 'POST', `/api/docs/${docId}/tables`, { tables: [
    { id: 'Dossiers', columns: [{ id: 'Nom', fields: { type: 'Text' } }, { id: 'Piece', fields: { type: 'Attachments' } }, { id: 'Photo', fields: { type: 'Attachments' } },
      { id: 'Vide', fields: { type: 'Attachments' } }] },
    { id: 'Factures', columns: [{ id: 'Libelle', fields: { type: 'Text' } }, { id: 'Scan', fields: { type: 'Attachments' } }] },
    { id: 'Notes', columns: [{ id: 'Texte', fields: { type: 'Text' } }] }] });
  await call(page, 'POST', `/api/docs/${docId}/tables/Dossiers/records`, { records: [{ fields: { Nom: 'Dossier un' } }, { fields: { Nom: 'Dossier deux' } }] });
  await call(page, 'POST', `/api/docs/${docId}/tables/Factures/records`, { records: [{ fields: { Libelle: 'Facture mars' } }] });
  run.contrat = pdfFile('contrat.pdf', 2, 'Contrat');
  const devis = pdfFile('devis.pdf', 1, 'Devis');
  const scan = pdfFile('scan.pdf', 1, 'Scan');
  run.ids = {
    contrat: await upload(page, docId, 'contrat.pdf', 'application/pdf', run.contrat.file.buffer),
    devis: await upload(page, docId, 'devis.pdf', 'application/pdf', devis.file.buffer),
    logo: await upload(page, docId, 'logo.png', 'image/png', PNG),
    budget: await upload(page, docId, 'budget.xlsx', 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet', Buffer.from('PK tableur de poche')),
    scan: await upload(page, docId, 'scan.pdf', 'application/pdf', scan.file.buffer),
  };
  const { ids } = run;
  await apply(run, [['UpdateRecord', 'Dossiers', 1, { Piece: ['L', ids.contrat, ids.budget], Photo: ['L', ids.logo] }], ['UpdateRecord', 'Dossiers', 2, { Piece: ['L', ids.devis] }],
    ['UpdateRecord', 'Factures', 1, { Scan: ['L', ids.scan] }]]);
  await page.waitForTimeout(1500);
}

// ----- 1. Le volet, la racine, la lecture à l'ouverture
async function playTree(run) {
  const { page, frame } = run;
  say('--- 1. le volet, la racine, la lecture à l\'ouverture ---');
  const entry = frame.locator('.tr-row[data-view="pj"]');
  check('le volet a sa ligne « Pièces jointes de Grist », à côté de la corbeille (icône trombone)', await entry.count() === 1 && /Pièces jointes de Grist|Grist attachments/.test(await entry.textContent())
    && await entry.locator('svg use').first().getAttribute('href').then(href => /paperclip/.test(href)), await entry.textContent());
  check('elle suit la corbeille', await frame.locator('.tr-pin .tr-row').evaluateAll(list => list.map(node => node.dataset.view).join()) === 'opened,recent,fav,shared,trash,pj');
  await entry.click();
  await waitFor(page, 'les tables', async () => (await rowsOf(frame)).length === 2);
  check('la racine montre les deux tables à colonnes « Pièces jointes », ni Notes, ni les tables de GFS ni celles de Grist', (await rowsOf(frame)).join() === 'Dossiers,Factures', await rowsOf(frame));
  check('le fil d\'Ariane dit « Moi › Pièces jointes de Grist »', /^(Moi|Me) (Pièces jointes de Grist|Grist attachments)$/.test(await crumbsOf(frame)), await crumbsOf(frame));
  check('une table pas lue ne dit pas « 0 fichier » : un tiret', await captionOf(frame, 'Dossiers') === '—' && await captionOf(frame, 'Factures') === '—');
  check('pas d\'étoile sur une table, et la liste ne se glisse pas', await frame.locator('.ex-list .ls-row .rb.pin').count() === 0 && await frame.locator('.ex-list .ls-row[draggable="true"]').count() === 0);
  const info = await frame.locator('.ex-info').innerText();
  check('la barre d\'information dit que ces fichiers se lisent ici et se changent dans Grist', /Grist/.test(info) && /(changent|change).*Grist|Grist.*(changent|change)/.test(info), info);
  check('le dossier du volet « Moi » n\'est pas touché : aucune table dans ses dossiers', await frame.locator('.tr-folder .tr-row').count() >= 1 &&
    !(await frame.locator('.tr-folder .tr-row').allTextContents()).some(text => /Dossiers|Factures/.test(text)));

  await row(frame, 'Dossiers').dblclick();
  await waitFor(page, 'les colonnes', async () => (await rowsOf(frame)).join() === 'Photo,Piece,Vide');
  check('le dossier d\'une table liste ses colonnes « Pièces jointes » (Photo, Piece, Vide)', (await rowsOf(frame)).join() === 'Photo,Piece,Vide', await rowsOf(frame));
  check('le fil d\'Ariane suit : Moi › Pièces jointes de Grist › Dossiers', /Dossiers$/.test(await crumbsOf(frame)), await crumbsOf(frame));
  await waitFor(page, 'les comptes', async () => await captionOf(frame, 'Piece') !== '—');
  check('la table lue donne ses comptes : Piece 3, Photo 1, Vide 0', [await captionOf(frame, 'Piece'), await captionOf(frame, 'Photo'), await captionOf(frame, 'Vide')].join() ===
    (fr ? '3 fichiers,1 fichier,0 fichier' : '3 files,1 file,0 files'), [await captionOf(frame, 'Piece'), await captionOf(frame, 'Photo'), await captionOf(frame, 'Vide')]);
  await row(frame, 'Piece').click();
  await frame.locator('.ex-list').press('Backspace');
  await waitFor(page, 'la racine', async () => (await rowsOf(frame)).join() === 'Dossiers,Factures');
  check('Retour arrière jusqu\'à la racine ne relit rien : Dossiers garde son compte (3 + 1 = 4), Factures n\'a toujours pas été lue (un tiret)',
    await captionOf(frame, 'Factures') === '—' && await captionOf(frame, 'Dossiers') === (fr ? '4 fichiers' : '4 files'), [await captionOf(frame, 'Factures'), await captionOf(frame, 'Dossiers')]);
  await goTo(frame, /Pièces jointes de Grist|Grist attachments/);
  await waitFor(page, 'la racine relue', async () => await captionOf(frame, 'Dossiers') === '—');
  check('entrer par le volet relit le schéma : la liste est celle de Grist à cet instant (un tiret de nouveau)', await captionOf(frame, 'Dossiers') === '—');
}

// ----- 2. Les fichiers d'une colonne
async function playFiles(run) {
  const { page, frame } = run;
  say('--- 2. les fichiers d\'une colonne ---');
  await row(frame, 'Dossiers').dblclick();
  await row(frame, 'Piece').waitFor();
  await row(frame, 'Piece').dblclick();
  await waitFor(page, 'les fichiers', async () => (await names(frame)).length === 3);
  check('la colonne Piece liste ses trois fichiers par nom', (await names(frame)).join() === 'budget.xlsx,contrat.pdf,devis.pdf', await names(frame));
  check('le fil d\'Ariane : … › Dossiers › Piece', /Dossiers Piece$/.test(await crumbsOf(frame)), await crumbsOf(frame));
  const types = await frame.locator('.ex-list .ls-row:not(.folder) .ty .pill').allTextContents();
  check('le type est dit par un mot (XLSX, PDF), à côté de son icône', types.map(text => text.trim()).join() === 'XLSX,PDF,PDF', types);
  const icons = await frame.locator('.ex-list .ls-row:not(.folder) .nm svg use').evaluateAll(list => list.map(node => node.getAttribute('href').split('#').pop()));
  check('une icône par type : tableur, PDF', /grid/.test(icons[0]) && /pdf/.test(icons[1]), icons);
  const weights = await frame.locator('.ex-list .ls-row:not(.folder) .wt').allTextContents();
  check('le poids vient de Grist (le PDF pèse plus de 0 o)', !weights.some(text => /^0\s?(o|B)/.test(text.trim())) && weights.length === 3, weights);
  check('pas d\'étoile, pas de glisser, pas de ligne grisée par une app absente', await frame.locator('.ex-list .rb.pin').count() === 0 && await frame.locator('.ex-list [draggable="true"]').count() === 0
    && await frame.locator('.ex-list .ls-row.lk').count() === 0);
  await row(frame, 'contrat.pdf').click();
  const open = await frame.locator('.ex-foot .btn').first().textContent();
  check('« Ouvrir » devient « Télécharger » devant une pièce', new RegExp(`^${fr ? 'Télécharger' : 'Download'}$`).test(open.trim()), open);
  const line = await frame.locator('.ex-info').innerText();
  check('la barre d\'information dit la ligne de la table, la colonne et que ça se télécharge', /Dossier un/.test(line) && /Dossiers/.test(line) && /Piece/.test(line) && /(télécharge|Downloads)/.test(line), line);
  check('contrastes de l\'explorateur dans cette vue (4,5:1)', (await contrastProblems(frame, '.ex')).length === 0, await contrastProblems(frame, '.ex'));
  await shot(frame, `pj-folder-${lang}-${scheme}`);

  await frame.locator('.ex-head .tb[aria-pressed]').nth(1).click();
  await waitFor(page, 'les vignettes', async () => await frame.locator('.ex-list .th').count() === 3);
  check('en vignettes, les mêmes trois pièces, avec leur type', await frame.locator('.ex-list .th').count() === 3 && /PDF/.test(await frame.locator('.ex-list .th .tt').nth(1).textContent()));
  await frame.locator('.ex-head .tb[aria-pressed]').nth(0).click();

  await frame.locator('.inp-search input').fill('devis');
  await waitFor(page, 'la recherche', async () => (await names(frame)).join() === 'devis.pdf');
  check('la recherche filtre les fichiers lus', (await names(frame)).join() === 'devis.pdf', await names(frame));
  await frame.locator('.inp-search input').fill('');
  await waitFor(page, 'la liste entière', async () => (await names(frame)).length === 3);

  await page.keyboard.press('Escape');
  await row(frame, 'contrat.pdf').click();
  await frame.locator('.ex-list').press('Backspace');
  await waitFor(page, 'le dossier parent', async () => /Dossiers$/.test(await crumbsOf(frame)) && (await rowsOf(frame)).includes('Piece'));
  check('Retour arrière monte d\'un dossier : la table, puis la racine', /Dossiers$/.test(await crumbsOf(frame)), await crumbsOf(frame));
  await row(frame, 'Vide').dblclick();
  await waitFor(page, 'la colonne vide', async () => /Vide$/.test(await crumbsOf(frame)));
  check('une colonne sans fichier le dit, avec une phrase (jamais une page blanche)', (await frame.locator('.ex-list ~ .empty, .empty').first().textContent()).trim() === (fr ? 'Aucun fichier dans cette colonne.' : 'No file in this column.'));
}

// ----- 3. Rien ne touche aux cellules
async function playReadOnly(run) {
  const { page, frame } = run;
  say('--- 3. rien ne touche aux cellules ---');
  await goTo(frame, /Pièces jointes de Grist|Grist attachments/);
  await row(frame, 'Dossiers').dblclick();
  await row(frame, 'Piece').dblclick();
  await waitFor(page, 'les fichiers', async () => (await names(frame)).length === 3);
  const before = await run.rest.rows('Dossiers');
  await row(frame, 'contrat.pdf').click();
  await frame.locator('.ex-list').press('F2');
  await page.waitForTimeout(300);
  check('F2 dit que le fichier se renomme dans Grist, sans ouvrir de fenêtre', /Grist/.test(await toast(frame)) && await frame.locator('.mod').count() === 0, await toast(frame));
  await frame.locator('.ex-list').press('Delete');
  await page.waitForTimeout(300);
  check('Suppr dit où ça se supprime : rien ne part à la corbeille', /Grist/.test(await toast(frame)) && await frame.locator('.mod').count() === 0, await toast(frame));
  await page.keyboard.press('Control+x');
  await page.waitForTimeout(300);
  check('Ctrl+X ne retient rien à coller', /Grist/.test(await toast(frame)), await toast(frame));
  await row(frame, 'contrat.pdf').hover();
  await row(frame, 'contrat.pdf').locator('.rb.mn').click();
  await frame.locator('.menu').waitFor();
  const items = await frame.locator('.menu [role="menuitem"]').evaluateAll(list => list.map(node => ({ text: node.textContent.trim(), off: node.getAttribute('aria-disabled') === 'true' })));
  const texts = items.map(item => item.text.replace(/\s+/g, ' '));
  check('le menu : Télécharger, Atelier PDF, puis Renommer, Déplacer, Mettre à la corbeille grisés (jamais masqués)', /Télécharger|Download/.test(texts[0]) && /Atelier PDF|PDF workshop/.test(texts[1])
    && items.slice(2).length === 3 && items.slice(2).every(item => item.off) && items.slice(0, 2).every(item => !item.off), items);
  const grey = frame.locator('.menu [role="menuitem"]').nth(2);
  await pressGreyed(page, grey);
  await page.waitForTimeout(300);
  check('un clic sur un article grisé dit pourquoi', /Grist/.test(await toast(frame)), await toast(frame));
  await page.keyboard.press('Escape');
  await frame.locator('.menu').waitFor({ state: 'detached' });
  const after = await run.rest.rows('Dossiers');
  check('les cellules du document n\'ont pas bougé', JSON.stringify(before) === JSON.stringify(after), [before, after]);
  check('Récents, Favoris et la corbeille ne montrent aucune pièce', await (async () => {
    for (const label of [/Récents|Recent/, /Favoris|Favorites/, /Corbeille|Trash/]) { await goTo(frame, label); if ((await names(frame)).some(name => /contrat|devis|budget/.test(name))) return false; }
    return true;
  })());
}

// ----- 4. Télécharger, l'atelier, la lecture à chaque visite
async function playUse(run) {
  const { page, frame } = run;
  say('--- 4. télécharger, l\'atelier, la lecture à chaque visite ---');
  await goTo(frame, /Pièces jointes de Grist|Grist attachments/);
  await row(frame, 'Dossiers').dblclick();
  await row(frame, 'Piece').dblclick();
  await waitFor(page, 'les fichiers', async () => (await names(frame)).length === 3);
  await row(frame, 'contrat.pdf').click();
  const [download] = await Promise.all([page.waitForEvent('download'), frame.locator('.ex-foot .btn').first().click()]);
  const file = join(mkdtempSync(join(tmpdir(), 'gfs-pj-')), download.suggestedFilename());
  await download.saveAs(file);
  const got = readFileSync(file);
  const sent = run.contrat.file.buffer;
  check('« Télécharger » rend « contrat.pdf », octet pour octet', download.suggestedFilename() === 'contrat.pdf' && got.subarray(0, 4).toString() === '%PDF' && sha(got) === sha(sent), [download.suggestedFilename(), got.length, sent.length]);
  const stored = await run.rest.attachment(run.ids.contrat);
  check('c\'est la pièce du document, pas une copie : même empreinte que celle du serveur', stored.hash === sha(got), stored);
  const [sheet] = await Promise.all([page.waitForEvent('download'), row(frame, 'budget.xlsx').dblclick()]);
  check('un double-clic télécharge aussi : « budget.xlsx »', sheet.suggestedFilename() === 'budget.xlsx', sheet.suggestedFilename());

  const before = (await run.rest.attachments()).length;
  await row(frame, 'contrat.pdf').click();
  await row(frame, 'contrat.pdf').hover();
  await row(frame, 'contrat.pdf').locator('.rb.mn').click();
  await frame.locator('.menu [role="menuitem"]', { hasText: /Atelier PDF|PDF workshop/ }).click();
  await atelier(frame).waitFor();
  await waitFor(page, 'la ligne de l\'atelier', async () => (await lineNames(frame)).includes('contrat.pdf'));
  check('« Atelier PDF » ouvre l\'atelier avec la pièce : une ligne, deux pages', await tiles(frame).count() === 2 && (await lineNames(frame)).join() === 'contrat.pdf', await lineNames(frame));
  await waitFor(page, 'les vignettes', async () => (await painted(frame)).length === 2 && (await painted(frame)).every(count => count > 0));
  check('les pages sont dessinées par le moteur', (await painted(frame)).every(count => count > 0));
  check('rien n\'a été copié dans le document', (await run.rest.attachments()).length === before, before);
  await frame.locator('[data-fk="at-discard"]').click();
  await frame.locator('.ask').waitFor();
  await frame.locator('[data-fk="ask-yes"]').click();
  await frame.locator('.ask').waitFor({ state: 'detached' });
  await page.keyboard.press('Escape');
  await atelier(frame).waitFor({ state: 'detached' });

  // la liste est celle de Grist à chaque visite : une pièce ajoutée en dehors de GFS apparaît quand on rouvre le dossier
  await goTo(frame, /Pièces jointes de Grist|Grist attachments/);
  await row(frame, 'Dossiers').dblclick();
  await row(frame, 'Piece').dblclick();
  await waitFor(page, 'les fichiers', async () => (await names(frame)).length === 3);
  const extra = await upload(page, run.docId, 'avenant.pdf', 'application/pdf', pdfFile('avenant.pdf', 1, 'Avenant').file.buffer);
  await apply(run, [['UpdateRecord', 'Dossiers', 2, { Piece: ['L', run.ids.devis, extra] }]]);
  await page.waitForTimeout(1200);
  await frame.locator('.ex-list').press('Backspace');
  await row(frame, 'Piece').dblclick();
  await waitFor(page, 'la pièce ajoutée', async () => (await names(frame)).includes('avenant.pdf'));
  check('une pièce ajoutée dans Grist apparaît à la visite suivante du dossier', (await names(frame)).join() === 'avenant.pdf,budget.xlsx,contrat.pdf,devis.pdf', await names(frame));
  await apply(run, [['UpdateRecord', 'Dossiers', 2, { Piece: ['L', run.ids.devis] }]]);
  await page.waitForTimeout(1200);
  await frame.locator('.ex-list').press('Backspace');
  await row(frame, 'Piece').dblclick();
  await waitFor(page, 'la pièce retirée', async () => !(await names(frame)).includes('avenant.pdf'));
  check('une pièce retirée de la cellule disparaît de la liste', (await names(frame)).join() === 'budget.xlsx,contrat.pdf,devis.pdf', await names(frame));

  await goTo(frame, /Pièces jointes de Grist|Grist attachments/);
  await row(frame, 'Factures').dblclick();
  await row(frame, 'Scan').dblclick();
  await waitFor(page, 'le scan', async () => (await names(frame)).join() === 'scan.pdf');
  await frame.locator('.ex-head .tb-lbl[data-fk="atelier"]').waitFor();
  await row(frame, 'scan.pdf').click();
  await frame.locator('.ex-head .tb-lbl[data-fk="atelier"]').click();
  await atelier(frame).waitFor();
  await waitFor(page, 'la ligne du scan', async () => (await lineNames(frame)).includes('scan.pdf'));
  check('le bouton « Atelier PDF » de la barre prend la pièce choisie dans cette vue', (await lineNames(frame)).join() === 'scan.pdf', await lineNames(frame));
  await frame.locator('[data-fk="at-discard"]').click();
  await frame.locator('.ask').waitFor();
  await frame.locator('[data-fk="ask-yes"]').click();
  await frame.locator('.ask').waitFor({ state: 'detached' });
  await page.keyboard.press('Escape');
  await atelier(frame).waitFor({ state: 'detached' });
  void folders;
}

// ----- 5. Un document à règle d'accès : Grist refuse la pièce au jeton en lecture seule
async function playRule(run) {
  const { page } = run;
  say('--- 5. un document à règle d\'accès : la pièce se télécharge quand même ---');
  await apply(run, [['AddRecord', '_grist_ACLResources', -1, { tableId: 'Dossiers', colIds: 'Piece' }],
    ['AddRecord', '_grist_ACLRules', null, { resource: -1, aclFormula: 'user.Access != OWNER', permissionsText: '-R', rulePos: 1, memo: 'Piece fermée aux non-propriétaires' }]]);
  await page.waitForTimeout(1000);
  const frame = await reloadGfs(run);
  await goTo(frame, /Pièces jointes de Grist|Grist attachments/);
  await row(frame, 'Dossiers').dblclick();
  await row(frame, 'Piece').dblclick();
  await waitFor(page, 'les fichiers de la colonne fermée', async () => (await names(frame)).length === 3);
  check('le propriétaire voit toujours la colonne fermée aux autres : trois fichiers, leurs noms', (await names(frame)).join() === 'budget.xlsx,contrat.pdf,devis.pdf', await names(frame));
  await row(frame, 'contrat.pdf').click();
  const [download] = await Promise.all([page.waitForEvent('download'), frame.locator('.ex-foot .btn').first().click()]);
  const file = join(mkdtempSync(join(tmpdir(), 'gfs-pj-')), download.suggestedFilename());
  await download.saveAs(file);
  const got = readFileSync(file);
  const sent = Buffer.from(run.contrat.file.buffer);
  check('« Télécharger » rend « contrat.pdf » octet pour octet malgré la règle (jeton refait avec la clé qui peut écrire)', download.suggestedFilename() === 'contrat.pdf' && sha(got) === sha(sent), [download.suggestedFilename(), got.length, sent.length]);
  const [again] = await Promise.all([page.waitForEvent('download'), row(frame, 'budget.xlsx').dblclick()]);
  check('la pièce suivante se télécharge aussi (le jeton qui a marché est retenu)', again.suggestedFilename() === 'budget.xlsx', again.suggestedFilename());
  await row(frame, 'contrat.pdf').click();
  await frame.locator('.ex-head .tb-lbl[data-fk="atelier"]').click();
  await atelier(frame).waitFor();
  await waitFor(page, 'la ligne du contrat', async () => (await lineNames(frame)).includes('contrat.pdf'));
  check('l\'Atelier PDF prend aussi la pièce d\'une colonne fermée : une ligne, deux pages', (await lineNames(frame)).join() === 'contrat.pdf' && await tiles(frame).count() === 2, await lineNames(frame));
  await frame.locator('[data-fk="at-discard"]').click();
  await frame.locator('.ask').waitFor();
  await frame.locator('[data-fk="ask-yes"]').click();
  await frame.locator('.ask').waitFor({ state: 'detached' });
  await page.keyboard.press('Escape');
  await atelier(frame).waitFor({ state: 'detached' });
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
let run = null;
try {
  const context = await newContext(browser, server, { colorScheme: scheme, acceptDownloads: true });
  run = await openGfs(context, { lang });
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await prepare(run);
  await playTree(run);
  await playFiles(run);
  await playReadOnly(run);
  await playUse(run);
  await playRule(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} catch (error) {
  if (run) say('Ce que GFS a dit dans la console :', run.problems);
  throw error;
} finally {
  await browser.close();
  pages.close();
}
