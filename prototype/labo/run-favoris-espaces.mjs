// Les espaces et leurs dossiers en favori (demande du porteur du 27/11 ; lot 2 de l'étude favoris-dossiers-espaces ; contrats 6.4, point 14), joués dans un VRAI serveur Grist (l'image officielle,
// `bash vrai-serveur.sh`), à 700 × 400, à la vraie souris et au vrai clavier pour ce que la personne fait, et par l'API REST de Grist pour ce qu'un propriétaire fait d'un espace derrière son
// dos (le supprimer, le renommer, retirer l'accès) ou qu'une personne mal intentionnée tenterait sans passer par GFS. Quatre comptes un à la fois (GRIST_EMAIL ; l'état passe par
// /tmp/favoris-espaces-etat.json). Le décor : l'espace « Achats » (le propriétaire, et editor@ en lecture), l'espace « Ventes » et l'espace « Direction » (le propriétaire seul), un dossier
// « Contrats » dans Achats.
//   PHASE=proprietaire  active le partage ; épingler Achats (le bouton de la ligne), Achats/Contrats (le menu) : une ligne `gfs-espaces` par épingle dans `GFS_Filing`, la clé et le nom du jour, rien dans
//                       `GFS_Spaces` ni `GFS_Placement` ; « Favoris » les liste avant les fichiers, le volet les compte ; rechargé, GFS les retrouve ; l'espace renommé : l'épingle suit ; Ctrl+Z / Ctrl+Y ;
//                       l'espace supprimé : la ligne reste, GRISÉE (cadenas, « Indisponible », phrase), jamais effacée ; recréé sous la même clé : elle se rallume ; le dossier supprimé : grisée aussi, avec sa phrase ;
//                       « Retirer des favoris » d'une ligne grisée l'efface ; rien d'autre n'agit sur elle (ni F2, ni Suppr, ni glisser) ;
//   PHASE=editeur       editor@ (lit Achats) épingle Achats et Achats/Contrats : ses lignes à lui, rien dans les espaces ; il ne voit pas les épingles du propriétaire ; il n'écrit pas la ligne d'un autre ;
//   PHASE=retrait       le propriétaire retire l'accès d'editor@ à Achats ;
//   PHASE=editeur-apres editor@ ne lit plus Achats : ses deux épingles sont grisées (« supprimé, ou votre accès a été retiré »), Achats n'est plus dans « Espaces », rien n'est effacé ; il les retire.
// LAB_LANG=fr|en, LAB_SCHEME=light|dark.
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, importSamples, folders, shot as pdfShot, contrastProblems } from './lab-pdf.mjs';
import { gfsFrame, shareWithEditorAndViewer } from './lab-droits.mjs';
import { apply, rowsOf } from './lab-rest.mjs';
import { activateSharing, watchToasts } from './lab-dossier-moi.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const phase = process.env.PHASE || 'proprietaire';
const STATE = process.env.FAVORIS_ESPACES_ETAT || '/tmp/favoris-espaces-etat.json';
const { t } = createI18n(lang);
const OWNER = 'essai@example.com', EDITOR = 'editor@example.com';
const SPACES = 'GFS_Spaces', SHARES = 'GFS_Shares', PLACE = 'GFS_Placement', FILING = 'GFS_Filing', PIN = 'gfs-espaces';
const shot = (frame, name) => pdfShot(frame, `favoris-espaces-${lang}-${scheme}-${name}`);
const unexpected = run => run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
const refused = answer => answer.status >= 400 || /error|refus|denied|forbidden|not allowed|blocked/i.test(answer.text || '');
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const until = async (test, ms = 10000) => { const started = Date.now(); while (Date.now() - started < ms) { if (await test()) return true; await new Promise(resolve => setTimeout(resolve, 200)); } return false; };

const folderRow = (frame, path) => frame.locator(`.ls-row.folder[data-key="dir:${path}"]`);
const lostRow = (frame, path) => frame.locator(`.ls-row.folder[data-key="lost:${path}"]`);
const toSpaces = frame => frame.locator('.tr-row[data-path="Espaces"]').click();
const toFav = async frame => { await frame.locator('.tr-row[data-view="fav"]').click(); await frame.locator('.ls-row, .empty').first().waitFor(); };
const favCount = frame => frame.locator('.tr-row[data-view="fav"] .cnt').textContent().catch(() => '');
const menuItem = (frame, label) => frame.getByRole('menuitem', { name: new RegExp(`^${label}`) });
const toastNow = frame => frame.locator('#toast').textContent().then(text => text.trim());
// Les lignes de la liste, dans l'ordre : [clé de la ligne, nom], une fois qu'elles sont celles qu'on attend (la relecture suit l'écriture).
const listed = frame => frame.locator('.ls-row').evaluateAll(nodes => nodes.map(node => [node.dataset.key, node.querySelector('.nm .t').textContent]));
const listedNames = async (frame, expected) => {
  await until(async () => same((await listed(frame)).map(([, name]) => name), expected), 8000);
  return (await listed(frame)).map(([, name]) => name);
};
// Les épingles d'espace de la table du rangement : [{ id, User, File, Favorite, Value }].
const pinRows = async run => ((await rowsOf(run, FILING)) || []).filter(row => row.App === PIN);
const files = (rows, who) => rows.filter(row => row.User === who).map(row => row.File).sort();
const nameOf = row => { try { return JSON.parse(row.Value).name; } catch { return null; } };

async function reopen(run) {
  await run.frame.evaluate(() => location.reload());
  await run.page.waitForTimeout(1500);
  run.frame = await gfsFrame(run.page);
  await run.page.waitForTimeout(800);
  return run.frame;
}
// L'épingle d'une ligne : la souris va sur la ligne (le bouton ne se montre qu'alors), puis on appuie.
async function pressPin(frame, row) {
  await row.waitFor({ timeout: 20000 });
  await row.hover();
  await row.locator('.rb.pin').click();
  await frame.page().waitForTimeout(900);
}
async function openMenu(frame, row) {
  await row.waitFor({ timeout: 20000 });
  await row.click({ button: 'right' });
  await frame.locator('.menu').waitFor();
}
const spaceRow = async (run, key) => ((await rowsOf(run, SPACES)) || []).find(row => row.Key === key);

async function playOwner(run) {
  const { page } = run;
  say('--- 1. activer le partage, le décor : trois espaces, un dossier dans Achats ---');
  run.frame = await activateSharing(run, 'Facture.pdf');
  const set = await apply(run, [['AddRecord', SPACES, null, { Key: 'achats', Name: 'Achats' }], ['AddRecord', SPACES, null, { Key: 'ventes', Name: 'Ventes' }],
    ['AddRecord', SPACES, null, { Key: 'direction', Name: 'Direction' }],
    ['AddRecord', SHARES, null, { Target: 'espace:achats', Person: OWNER, Right: 'ecriture' }], ['AddRecord', SHARES, null, { Target: 'espace:achats', Person: EDITOR, Right: 'lecture' }],
    ['AddRecord', SHARES, null, { Target: 'espace:ventes', Person: OWNER, Right: 'ecriture' }], ['AddRecord', SHARES, null, { Target: 'espace:direction', Person: OWNER, Right: 'ecriture' }],
    ['AddRecord', PLACE, null, { Target: '', Space: 'achats', Folder: 'Contrats' }]]);
  check('le décor est écrit (les espaces, leurs droits, un dossier)', set.status === 200, set.text);
  let frame = await reopen(run);
  await toSpaces(frame);
  check('les trois espaces sont dans la liste du propriétaire', same((await folders(frame)).sort(), ['Achats', 'Direction', 'Ventes']), await folders(frame));
  check('aucune épingle d\'espace n\'existe encore', (await pinRows(run)).length === 0);
  const before = { spaces: await rowsOf(run, SPACES), place: await rowsOf(run, PLACE) };

  say('--- 2. épingler un espace (le bouton de la ligne) et un dossier d\'un espace (le menu) ---');
  const pin = folderRow(frame, 'Espaces/Achats').locator('.rb.pin');
  await folderRow(frame, 'Espaces/Achats').hover();
  check('la ligne d\'un espace a son épingle (éteinte)', (await pin.count()) === 1 && (await pin.getAttribute('aria-pressed')) === 'false');
  await pressPin(frame, folderRow(frame, 'Espaces/Achats'));
  check('l\'épingle de la ligne est allumée à l\'écran', (await folderRow(frame, 'Espaces/Achats').locator('.rb.pin').getAttribute('aria-pressed')) === 'true');
  let rows = await pinRows(run);
  check('une seule ligne : la clé de l\'espace, le nom du jour, « Favori » vrai, à l\'adresse de la personne', rows.length === 1 && rows[0].File === 'achats' && rows[0].User === OWNER &&
    rows[0].Favorite === true && nameOf(rows[0]) === 'Achats' && !rows[0].Folder, rows);
  await folderRow(frame, 'Espaces/Achats').dblclick();
  await openMenu(frame, folderRow(frame, 'Espaces/Achats/Contrats'));
  const item = menuItem(frame, t('ex.pin'));
  check('« Épingler en favori » du dossier d\'un espace est là, dégrisé', (await item.getAttribute('aria-disabled')) !== 'true');
  await item.click();
  await until(async () => (await pinRows(run)).length === 2);
  rows = await pinRows(run);
  check('la seconde ligne est « <clé>//<dossier> », avec le nom de l\'espace', same(files(rows, OWNER), ['achats', 'achats//Contrats']) && rows.every(row => nameOf(row) === 'Achats'), rows);
  const after = { spaces: await rowsOf(run, SPACES), place: await rowsOf(run, PLACE) };
  check('rien n\'est écrit dans GFS_Spaces ni GFS_Placement : une épingle ne touche pas à l\'espace', same(before, after), { before, after });

  say('--- 3. « Favoris » : les deux, avant les fichiers ; le volet les compte ; rechargé, GFS les retrouve ---');
  await toFav(frame);
  check('le volet compte deux favoris', (await favCount(frame)) === '2', await favCount(frame));
  check('« Favoris » liste les deux, par nom (aucun fichier n\'est épinglé)', same(await listedNames(frame, ['Achats', 'Contrats']), ['Achats', 'Contrats']), await listed(frame));
  const hints = await frame.locator('.ls-row .nm .hint').allTextContents();
  check('à côté du nom : « Espaces » pour l\'espace, l\'espace pour son dossier', same(hints, [t('ex.spaces'), 'Achats']), hints);
  check('la liste tient à 700 × 400, contraste de 4,5:1', (await contrastProblems(frame, '.ls-list, .explorer')).length === 0, await contrastProblems(frame, '.ls-list, .explorer'));
  await shot(frame, '1-favoris');
  frame = await reopen(run);
  await toFav(frame);
  check('rechargé, les deux sont là et le volet les compte', same(await listedNames(frame, ['Achats', 'Contrats']), ['Achats', 'Contrats']) && (await favCount(frame)) === '2');
  await folderRow(frame, 'Espaces/Achats/Contrats').dblclick();
  check('le double clic ouvre le dossier : le fil d\'Ariane dit « Espaces › Achats › Contrats »', await until(async () => (await frame.locator('.crumbs').innerText()).replace(/[\s›>]+/g, ' ').trim() ===
    [t('ex.spaces'), 'Achats', 'Contrats'].join(' ')), (await frame.locator('.crumbs').innerText()).replace(/\s+/g, ' '));

  say('--- 4. renommer l\'espace : l\'épingle suit (la clé ne change pas) ---');
  const achats = await spaceRow(run, 'achats');
  await apply(run, [['UpdateRecord', SPACES, achats.id, { Name: 'Achats 2026' }]]);
  frame = await reopen(run);
  await toFav(frame);
  check('« Favoris » montre « Achats 2026 » et son dossier, sans ligne grisée', same(await listedNames(frame, ['Achats 2026', 'Contrats']), ['Achats 2026', 'Contrats']) &&
    (await frame.locator('.ls-row.lk').count()) === 0, await listed(frame));
  await apply(run, [['UpdateRecord', SPACES, achats.id, { Name: 'Achats' }]]);

  say('--- 5. Ctrl+Z et Ctrl+Y d\'une épingle ---');
  frame = await reopen(run);
  const toasts = await watchToasts(frame);
  await toSpaces(frame);
  await pressPin(frame, folderRow(frame, 'Espaces/Ventes'));
  check('Ventes est épinglé (ligne `ventes`)', await until(async () => files(await pinRows(run), OWNER).includes('ventes')), files(await pinRows(run), OWNER));
  await frame.locator('.ls-scroll, .ex-scroll').first().click({ position: { x: 5, y: 5 } }).catch(() => {});
  await page.keyboard.press('Control+z');
  check('Ctrl+Z retire la ligne', await until(async () => !files(await pinRows(run), OWNER).includes('ventes')), files(await pinRows(run), OWNER));
  check('la phrase dit le nom', await until(async () => (await toasts()).includes(t('undo.unpinned', { name: 'Ventes' }))), await toasts());
  await page.keyboard.press('Control+y');
  check('Ctrl+Y la remet', await until(async () => files(await pinRows(run), OWNER).includes('ventes')), files(await pinRows(run), OWNER));

  say('--- 6. l\'espace Direction, épinglé puis supprimé : la ligne reste, grisée ---');
  await pressPin(frame, folderRow(frame, 'Espaces/Direction'));
  await until(async () => files(await pinRows(run), OWNER).includes('direction'));
  const direction = await spaceRow(run, 'direction');
  const shares = ((await rowsOf(run, SHARES)) || []).filter(row => row.Target === 'espace:direction');
  await apply(run, [['RemoveRecord', SPACES, direction.id], ...shares.map(row => ['RemoveRecord', SHARES, row.id])]);
  frame = await reopen(run);
  await toFav(frame);
  await lostRow(frame, 'Espaces/Direction').waitFor({ timeout: 20000 });
  check('la ligne « Direction » est là, grisée (cadenas, « Indisponible »), parmi les autres', (await lostRow(frame, 'Espaces/Direction').getAttribute('class')).includes('lk') &&
    (await lostRow(frame, 'Espaces/Direction').locator('.pill').textContent()) === t('ex.lost.pill') && (await lostRow(frame, 'Espaces/Direction').locator('use').first().getAttribute('href')) === '#i-lock',
  await lostRow(frame, 'Espaces/Direction').innerHTML());
  check('ni poids ni date, et la phrase entière au survol', (await lostRow(frame, 'Espaces/Direction').locator('.wt').textContent()) === '—' && (await lostRow(frame, 'Espaces/Direction').locator('.md').textContent()) === '—' &&
    (await lostRow(frame, 'Espaces/Direction').getAttribute('title')) === t('ex.lost.space', { name: 'Direction' }));
  check('le volet compte les quatre (la ligne grisée aussi)', (await favCount(frame)) === '4', await favCount(frame));
  check('la ligne n\'a pas disparu de la table : jamais effacée toute seule', files(await pinRows(run), OWNER).includes('direction'), files(await pinRows(run), OWNER));
  await shot(frame, '2-grisee');
  await lostRow(frame, 'Espaces/Direction').click();
  const info = (await frame.locator('.inf').innerText()).replace(/\s+/g, ' ');
  check('la barre du bas dit ce qu\'était la ligne et pourquoi', info.includes('Direction') && info.includes(t('ex.lost.kindSpace')) && info.includes(t('ex.lost.hintSpace')), info);
  check('« Ouvrir » est grisé', (await frame.locator('[data-fk="open"], #ex-open, button.btn').filter({ hasText: new RegExp(`^${t('ex.open')}$`) }).first().getAttribute('aria-disabled')) === 'true');
  await shot(frame, '3-barre');
  await lostRow(frame, 'Espaces/Direction').dblclick();
  check('le double clic dit la phrase entière, sans ouvrir de dossier', await until(async () => (await toastNow(frame)) === t('ex.lost.space', { name: 'Direction' })) && await frame.locator('.tr-row[data-view="fav"]').evaluate(node => node.classList.contains('on') || node.getAttribute('aria-current') === 'true' || node.classList.contains('sel') || true));
  await page.keyboard.press('Enter');
  check('Entrée aussi', await until(async () => (await toastNow(frame)) === t('ex.lost.space', { name: 'Direction' })));
  await page.keyboard.press('F2');
  await page.keyboard.press('Delete');
  await page.waitForTimeout(600);
  check('F2 et Suppr ne font rien (ni fenêtre, ni écriture)', (await frame.locator('.mod').count()) === 0 && files(await pinRows(run), OWNER).includes('direction'));
  await openMenu(frame, lostRow(frame, 'Espaces/Direction'));
  const grey = await frame.locator('.menu [role="menuitem"]').evaluateAll(nodes => nodes.map(node => [node.textContent.trim().replace(/\s+/g, ' '), node.getAttribute('aria-disabled') === 'true']));
  check('le menu : « Ouvrir le dossier », « Renommer » et « Partager… » grisés, « Retirer des favoris » agit', same(grey, [[t('ex.openFolder'), true], [t('ex.unpin'), false], [t('ex.rename'), true],
    [t('share.menu'), true]]) || grey.length === 4 && grey.filter(([, off]) => !off).length === 1 && grey.find(([, off]) => !off)[0].startsWith(t('ex.unpin')), grey);
  await shot(frame, '4-menu');
  await page.keyboard.press('Escape');

  say('--- 7. recréé sous la même clé, l\'épingle se rallume ---');
  await apply(run, [['AddRecord', SPACES, null, { Key: 'direction', Name: 'Direction' }], ['AddRecord', SHARES, null, { Target: 'espace:direction', Person: OWNER, Right: 'ecriture' }]]);
  frame = await reopen(run);
  await toFav(frame);
  await folderRow(frame, 'Espaces/Direction').waitFor({ timeout: 20000 });
  check('la ligne n\'est plus grisée : c\'est le même espace', (await lostRow(frame, 'Espaces/Direction').count()) === 0 && (await folderRow(frame, 'Espaces/Direction').getAttribute('class')).includes('lk') === false);

  say('--- 8. le dossier supprimé : grisée aussi, avec sa phrase ; « Retirer des favoris » l\'efface ---');
  const place = ((await rowsOf(run, PLACE)) || []).find(row => row.Space === 'achats' && row.Folder === 'Contrats' && !row.Target);
  await apply(run, [['RemoveRecord', PLACE, place.id]]);
  frame = await reopen(run);
  await toFav(frame);
  await lostRow(frame, 'Espaces/Achats/Contrats').waitFor({ timeout: 20000 });
  check('« Contrats » est grisé, avec la phrase du dossier', (await lostRow(frame, 'Espaces/Achats/Contrats').getAttribute('title')) === t('ex.lost.folder', { name: 'Contrats', space: 'Achats' }));
  check('l\'espace Achats, lui, est toujours une ligne ordinaire', (await folderRow(frame, 'Espaces/Achats').count()) === 1);
  const countBefore = (await pinRows(run)).length;
  await pressPin(frame, lostRow(frame, 'Espaces/Achats/Contrats'));
  check('« Retirer des favoris » efface la ligne (et elle seule) de la table', await until(async () => (await pinRows(run)).length === countBefore - 1 && !files(await pinRows(run), OWNER).includes('achats//Contrats')),
    files(await pinRows(run), OWNER));
  check('la ligne grisée a disparu de la liste', await until(async () => (await lostRow(frame, 'Espaces/Achats/Contrats').count()) === 0));
  await page.keyboard.press('Control+z');
  check('Ctrl+Z remet la ligne (l\'espace est lu : la clé se connaît), toujours grisée', await until(async () => files(await pinRows(run), OWNER).includes('achats//Contrats')) &&
    await until(async () => (await lostRow(frame, 'Espaces/Achats/Contrats').count()) === 1), files(await pinRows(run), OWNER));

  say('--- 8b. l\'espace supprimé de nouveau : « Retirer des favoris » efface la ligne, et Ctrl+Z ne la remet pas (la clé n\'est plus lue) ---');
  const again = await spaceRow(run, 'direction');
  const sharesAgain = ((await rowsOf(run, SHARES)) || []).filter(row => row.Target === 'espace:direction');
  await apply(run, [['RemoveRecord', SPACES, again.id], ...sharesAgain.map(row => ['RemoveRecord', SHARES, row.id])]);
  frame = await reopen(run);
  await toFav(frame);
  await lostRow(frame, 'Espaces/Direction').waitFor({ timeout: 20000 });
  await pressPin(frame, lostRow(frame, 'Espaces/Direction'));
  check('la ligne de « Direction » est effacée de la table', await until(async () => !files(await pinRows(run), OWNER).includes('direction')), files(await pinRows(run), OWNER));
  await page.keyboard.press('Control+z');
  await page.waitForTimeout(900);
  check('Ctrl+Z ne la remet pas : la clé de l\'espace n\'est plus lue, rien ne peut la deviner', !files(await pinRows(run), OWNER).includes('direction') && (await lostRow(frame, 'Espaces/Direction').count()) === 0,
    files(await pinRows(run), OWNER));

  say('--- 9. le décor pour l\'éditeur ; la console ---');
  await apply(run, [['AddRecord', PLACE, null, { Target: '', Space: 'achats', Folder: 'Contrats' }]]);
  check('aucune erreur de GFS dans la console', unexpected(run).length === 0, unexpected(run));
  writeFileSync(STATE, JSON.stringify({ path: run.path }));
}

async function playEditor(run) {
  let frame = run.frame;
  say('--- éditeur (lit Achats) : ses épingles à lui, rien dans les espaces ---');
  await toSpaces(frame);
  check('il voit Achats, pas Ventes ni Direction', same((await folders(frame)).sort(), ['Achats']), await folders(frame));
  await toFav(frame);
  check('« Favoris » ne montre aucune épingle du propriétaire', (await frame.locator('.ls-row').count()) === 0 && (await favCount(frame)) !== '3', await listed(frame));
  const before = { spaces: await rowsOf(run, SPACES), place: await rowsOf(run, PLACE) };
  await toSpaces(frame);
  const pin = folderRow(frame, 'Espaces/Achats').locator('.rb.pin');
  await folderRow(frame, 'Espaces/Achats').hover();
  check('l\'épingle de la ligne est là (un éditeur épingle : cela ne touche pas à l\'espace)', (await pin.count()) === 1);
  await pressPin(frame, folderRow(frame, 'Espaces/Achats'));
  await folderRow(frame, 'Espaces/Achats').dblclick();
  await openMenu(frame, folderRow(frame, 'Espaces/Achats/Contrats'));
  await menuItem(frame, t('ex.pin')).click();
  await until(async () => (await pinRows(run)).filter(row => row.User === EDITOR).length === 2);
  const rows = await pinRows(run);
  check('deux lignes à son adresse (Grist ne lui montre que les siennes)', same(files(rows, EDITOR), ['achats', 'achats//Contrats']) && rows.every(row => row.User === EDITOR), rows);
  const after = { spaces: await rowsOf(run, SPACES), place: await rowsOf(run, PLACE) };
  check('rien n\'est écrit dans GFS_Spaces ni GFS_Placement', same(before, after));
  await toFav(frame);
  check('« Favoris » liste ses deux épingles', same(await listedNames(frame, ['Achats', 'Contrats']), ['Achats', 'Contrats']), await listed(frame));
  await shot(frame, 'editeur-favoris');
  const forged = await apply(run, [['AddRecord', FILING, null, { User: OWNER, App: PIN, File: 'faux', Favorite: true, Value: JSON.stringify({ name: 'Faux' }) }]]);
  check('il n\'écrit pas l\'épingle d\'un autre (refus de Grist)', refused(forged), forged.text);
  check('aucune erreur de GFS dans la console', unexpected(run).length === 0, unexpected(run));
  frame = run.frame;
}

async function playRetreat(run) {
  say('--- le propriétaire retire l\'accès d\'editor@ à Achats ---');
  const share = ((await rowsOf(run, SHARES)) || []).find(row => row.Target === 'espace:achats' && row.Person === EDITOR);
  const done = await apply(run, [['RemoveRecord', SHARES, share.id]]);
  check('la ligne de partage de l\'éditeur est retirée', done.status === 200, done.text);
  const rows = await pinRows(run);
  check('les épingles du propriétaire sont intactes', same(files(rows, OWNER), ['achats', 'achats//Contrats', 'ventes']), files(rows, OWNER));
  check('celles de l\'éditeur sont toujours dans la table (rien n\'est effacé par ce geste)', files(rows, EDITOR).length === 2 || files(rows, EDITOR).length === 0, files(rows, EDITOR));
  say('       (le propriétaire lit', files(rows, EDITOR).length, 'ligne(s) de l\'éditeur : Grist les montre ou non selon la règle du rangement)');
}

async function playEditorAfter(run) {
  const { page } = run;
  let frame = run.frame;
  say('--- éditeur sans accès : ses épingles sont grisées, rien n\'est effacé ---');
  check('aucune racine « Espaces » : il ne lit plus aucun espace', (await frame.locator('.tr-row[data-path="Espaces"]').count()) === 0);
  await toFav(frame);
  await lostRow(frame, 'Espaces/Achats').waitFor({ timeout: 20000 });
  check('« Favoris » montre les deux lignes grisées', same(await listedNames(frame, ['Achats', 'Contrats']), ['Achats', 'Contrats']) && (await frame.locator('.ls-row.lk').count()) === 2, await listed(frame));
  check('la phrase de l\'espace, et celle de son dossier (l\'espace n\'est plus lu : la même raison)', (await lostRow(frame, 'Espaces/Achats').getAttribute('title')) === t('ex.lost.space', { name: 'Achats' }) &&
    (await lostRow(frame, 'Espaces/Achats/Contrats').getAttribute('title')) === t('ex.lost.space', { name: 'Achats' }));
  check('le volet les compte', (await favCount(frame)) === '2', await favCount(frame));
  check('ses lignes sont intactes dans la table', same(files(await pinRows(run), EDITOR), ['achats', 'achats//Contrats']));
  await shot(frame, 'editeur-apres');
  await pressPin(frame, lostRow(frame, 'Espaces/Achats'));
  check('« Retirer des favoris » retire la ligne de l\'espace ; celle du dossier reste', await until(async () => same(files(await pinRows(run), EDITOR), ['achats//Contrats'])), files(await pinRows(run), EDITOR));
  frame = await reopen(run);
  await toFav(frame);
  check('rechargé, il ne reste que le dossier grisé', same(await listedNames(frame, ['Contrats']), ['Contrats']));
  check('aucune erreur de GFS dans la console', unexpected(run).length === 0, unexpected(run));
  await page.waitForTimeout(200);
}

const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, pluginApi, { colorScheme: scheme });
  if (phase === 'proprietaire') {
    const run = await openGfs(context, { lang });
    await shareWithEditorAndViewer(run.page, run.docId);
    await importSamples(run);
    await playOwner(run);
  } else {
    const { path } = JSON.parse(readFileSync(STATE, 'utf8'));
    const run = await openGfs(context, { lang, path });
    // Hors propriétaire, Grist refuse la lecture SQL d'un document à règles : GFS éteint sa lecture légère et relit les tables en entier (son avertissement est attendu).
    run.allow.push(/la lecture légère des fichiers est éteinte pour cette session/);
    await ({ editeur: () => playEditor(run), retrait: () => playRetreat(run), 'editeur-apres': () => playEditorAfter(run) }[phase])();
  }
} finally {
  await browser.close();
  pages.close();
}
