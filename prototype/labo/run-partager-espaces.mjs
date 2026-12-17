// Les espaces partagés et « le plus précis gagne » (contrats 11.7, point 13, lot 4a) dans un VRAI Grist (`bash vrai-serveur.sh`), à trois comptes en trois temps (un seul compte à la fois, GRIST_EMAIL ; l'état passe par
// /tmp/partager-espaces-etat.json). Les fichiers sont les modèles de Publipostage+ (la table et les colonnes que l'app crée, `seed.mjs`). L'écran des espaces n'existe pas encore (lot 4b) : le propriétaire écrit les lignes
// (espace, placement, partages) par l'API, comme le fera l'écran, et on mesure ce que Grist en fait.
//   Le décor : le groupe Achats (editor@), l'espace « achats » (le groupe Achats en lecture), cinq modèles privés du propriétaire :
//     A (espace, dossier Contrats)  B (espace, Contrats ; editor@ « Aucun accès » sur le fichier)  C (espace, racine ; groupe Achats « Aucun accès » sur le fichier)
//     D (espace, Contrats/Sous ; viewer@ lecture sur le fichier)  E (hors espace, non partagé)
//     dossier Contrats : editor@ écriture ; dossier Contrats/Sous : groupe Achats lecture.
//   (lot 4b : l'écran des espaces est mesuré à la vraie souris dans la phase propriétaire, étape 4)
//   PHASE=proprietaire  active le partage (les tables d'espaces naissent avec lui), pose le décor, vérifie les listes calculées de Grist.
//   PHASE=editeur       editor@ : lit A (et l'écrit : le dossier Contrats lui donne l'écriture), lit D sans l'écrire (le dossier Sous, plus précis, rend la lecture au groupe), ne lit ni B (fichier) ni C (fichier, groupe) ni E ;
//                       voit l'espace achats ; ne lit pas les groupes ; n'écrit ni espaces ni placement.
//   PHASE=lecteur       viewer@ : lit D seulement (partage direct, il n'est pas dans l'espace) ; ne voit pas l'espace achats.
import { createServer } from 'node:http';
import { readFileSync, writeFileSync } from 'node:fs';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { seedFiles } from './seed.mjs';
import { PAGE_PORT, openGfs, openRowMenu, shot as pdfShot } from './lab-pdf.mjs';
import { fits, gfsFrame, shareWithEditorAndViewer } from './lab-droits.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const phase = process.env.PHASE || 'proprietaire';
const STATE = process.env.PARTAGER_ESPACES_ETAT || '/tmp/partager-espaces-etat.json';
const { t } = createI18n(lang);
const MODELS = 'Publipostage_Modeles';
const OWNER = 'essai@example.com', EDITOR = 'editor@example.com', VIEWER = 'viewer@example.com';
const FIRST = 'Contrat de prestation';
const NAMES = { A: 'Esp A dossier Contrats', B: 'Esp B refus fichier', C: 'Esp C refus groupe', D: 'Esp D sous-dossier', E: 'Esp E hors espace', F: 'Esp F rangé depuis l\'explorateur' };
const unexpected = run => run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
const call = (page, method, path, body) => page.evaluate(async ([m, p, b]) => {
  const response = await fetch(p, { method: m, headers: { 'Content-Type': 'application/json' }, body: b ? JSON.stringify(b) : undefined });
  const text = await response.text();
  let json = null; try { json = JSON.parse(text); } catch { /* texte */ }
  return { status: response.status, json, text: text.slice(0, 400) };
}, [method, path, body]);
const apply = (run, actions) => call(run.page, 'POST', `/api/docs/${run.docId}/apply`, actions);
const rows = async (run, table) => { const answer = await call(run.page, 'GET', `/api/docs/${run.docId}/tables/${table}/records`); return answer.status === 200 ? answer.json.records.map(row => ({ id: row.id, ...row.fields })) : []; };
const modelNames = async run => (await rows(run, MODELS)).filter(row => row.TypeModele !== 'reglages').map(row => row.Nom).sort();
const byName = async run => Object.fromEntries((await rows(run, MODELS)).map(row => [row.Nom, row]));
const has = (list, who) => JSON.stringify(list || []).includes(who);
const shot = (frame, name) => pdfShot(frame, `partager-espaces-${lang}-${scheme}-${name}`);

async function waitReload(page, old) {
  for (let i = 0; i < 240 && !old.isDetached(); i++) await page.waitForTimeout(250);
  return gfsFrame(page, { keep: true });
}

// L'écran : créer un espace, y mettre un groupe en écriture, « Aucun accès » à une personne sur un fichier, supprimer l'espace, à la vraie souris.
async function playScreen(run, frame, keyA) {
  say('--- 4. l\'écran des espaces (vraie souris) ---');
  await openRowMenu(frame, FIRST);
  await frame.getByRole('menuitem', { name: new RegExp(`^${t('share.menu')}`) }).click();
  await frame.locator('.mod.sh .rt-content').waitFor();
  // « Aucun accès » à une personne sur un fichier (la fenêtre de partage)
  await frame.locator('[data-fk="share-add"]').click();
  await frame.locator('[data-fk="share-add"]').fill(EDITOR);
  await frame.locator(`[data-fk="share-pick-${EDITOR}"]`).click();
  await frame.locator('[data-fk="share-new-level"]').click();
  await frame.getByRole('menuitemradio', { name: new RegExp(t('share.right.aucun')) }).first().click();
  await frame.locator('[data-fk="share-confirm"]').click();
  await frame.locator('.mod.sh .rr[data-share]').filter({ hasText: EDITOR }).waitFor({ timeout: 15000 });
  const first = (await byName(run))[FIRST];
  const mine = (await rows(run, 'GFS_Shares')).find(row => row.Target === `publipostage:${first.id}` && row.Person === EDITOR);
  check('« Aucun accès » à editor@ s\'écrit, et Grist le met dans la liste des refus', mine && mine.Right === 'aucun' && has(first.GFS_Denied, EDITOR), mine);
  // l'onglet Espaces
  await frame.locator('[data-fk="share-manage"]').click();
  await frame.locator('.mod.mg .rt-content').waitFor();
  await frame.locator('[data-fk="manage-tab-spaces"]').click();
  check('l\'espace du décor est listé', await frame.locator('.mod.mg .rr[data-space="achats"]').count() === 1);
  await frame.locator('[data-fk="manage-space-new"]').click();
  await frame.locator('[data-fk="name-input"]').fill('Équipe UI');
  await frame.locator('[data-fk="name-ok"]').click();
  await frame.locator('.mod.mg .rr[data-space]').filter({ hasText: 'Équipe UI' }).waitFor({ timeout: 15000 });
  const made = (await rows(run, 'GFS_Spaces')).find(row => row.Name === 'Équipe UI');
  check('l\'espace créé par l\'écran a une clé', made && /^[a-z0-9-]+$/.test(made.Key), made);
  await frame.locator(`[data-fk="manage-space-${made.Key}"]`).click();
  await frame.locator('[data-fk="manage-space-add-group"]').click();
  await frame.locator('[data-fk="pick-Achats"]').click();
  await frame.locator('.mod.mg .rr[data-space-group="Achats"]').waitFor({ timeout: 15000 });
  await frame.locator('[data-fk="manage-space-group-Achats"]').click();
  await frame.getByRole('menuitemradio', { name: new RegExp(`^${t('share.right.ecriture')}`) }).first().click();
  await frame.locator('[data-fk="manage-space-group-Achats"]').filter({ hasText: t('share.right.ecriture') }).waitFor({ timeout: 15000 });
  const given = (await rows(run, 'GFS_Shares')).filter(row => row.Target === `espace:${made.Key}`);
  // La personne qui crée l'espace y entre en écriture dans la même écriture (12/11) : deux lignes, la sienne et celle du groupe.
  check('le groupe Achats a l\'écriture sur l\'espace créé, et la personne qui l\'a créé y entre aussi', given.length === 2 && given.some(row => row.Person === '#Achats' && row.Right === 'ecriture') &&
    given.some(row => row.Person === OWNER && row.Right === 'ecriture'), given);
  const seenSpace = (await rows(run, 'GFS_Spaces')).find(row => row.Key === made.Key);
  check('l\'espace voit l\'éditeur (membre du groupe Achats), pas le lecteur', has(seenSpace.Sees, EDITOR) && !has(seenSpace.Sees, VIEWER), seenSpace);
  // « Ajouter un groupe » > « Créer le groupe … » (demandes du 25/11) : sans impasse, le nom tapé ouvre le formulaire à pastilles ; « Créer le groupe » écrit le groupe avec ses personnes et son entrée dans
  // l'espace en lecture, dans UNE écriture.
  await frame.locator('[data-fk="manage-space-add-group"]').click();
  await frame.locator('[data-fk="pick-search"]').fill('Ventes');
  check('« Créer le groupe … » est dans la liste, disponible, avec le nom tapé', await frame.locator('[data-fk="pick-create"]').getAttribute('aria-disabled') === null &&
    (await frame.locator('[data-fk="pick-create"]').innerText()).includes('Ventes'));
  check('la liste tient à 700 × 400 avec « Créer… » visible', await fits(frame, '.mod.pk') && await frame.locator('[data-fk="pick-create"]').isVisible());
  await shot(frame, 'groupe-creer-liste');
  await frame.locator('[data-fk="pick-create"]').click();
  await frame.locator('[data-fk="manage-group-people"]').waitFor();
  check('le formulaire s\'ouvre avec le nom tapé, le clavier sur les personnes, rien n\'est écrit', await frame.locator('[data-fk="manage-group-name"]').inputValue() === 'Ventes' &&
    await frame.evaluate(() => document.activeElement && document.activeElement.dataset.fk) === 'manage-group-people' && !(await rows(run, 'GFS_Groups')).some(row => row.Name === 'Ventes'));
  await frame.locator('[data-fk="manage-group-people"]').fill(VIEWER);
  await frame.locator('[data-fk="manage-group-people"]').press('Enter');
  await frame.locator(`.mg-chip[data-person="${VIEWER}"]`).waitFor();
  check('le formulaire du groupe d\'un espace tient à 700 × 400, « Créer le groupe » visible', await fits(frame, '.mod.mg') && await frame.locator('[data-fk="manage-group-save"]').isVisible());
  await shot(frame, 'groupe-creer-espace-formulaire');
  await frame.locator('[data-fk="manage-group-save"]').click();
  await frame.locator('.mod.mg .rr[data-space-group="Ventes"]').waitFor({ timeout: 15000 });
  const ventes = (await rows(run, 'GFS_Groups')).find(row => row.Name === 'Ventes');
  check('le groupe Ventes est créé avec la personne tapée', ventes && ventes.Count === 1 && ventes.People === VIEWER, ventes);
  const entered = (await rows(run, 'GFS_Shares')).find(row => row.Target === `espace:${made.Key}` && row.Person === '#Ventes');
  check('il entre dans l\'espace en lecture, la ligne est valide', entered && entered.Right === 'lecture' && entered.Valid === true, entered);
  const said = (await frame.locator('.mod.mg .mod-note').innerText()).replace(/\s+/g, ' ');
  check('le pied dit combien de personnes le groupe a', said === t('manage.spaces.created.people', { name: 'Ventes', n: 1 }), said);
  const seenByVentes = (await rows(run, 'GFS_Spaces')).find(row => row.Key === made.Key);
  check('l\'espace voit le lecteur (membre du groupe Ventes) dès la création', has(seenByVentes.Sees, VIEWER), seenByVentes);
  await shot(frame, 'groupe-creer-espace');
  // sans personne : le groupe naît vide, et le pied dit où en ajouter
  await frame.locator('[data-fk="manage-space-add-group"]').click();
  await frame.locator('[data-fk="pick-search"]').fill('Vide');
  await frame.locator('[data-fk="pick-create"]').click();
  await frame.locator('[data-fk="manage-group-save"]').click();
  await frame.locator('.mod.mg .rr[data-space-group="Vide"]').waitFor({ timeout: 15000 });
  const vide = (await rows(run, 'GFS_Groups')).find(row => row.Name === 'Vide');
  check('« Créer le groupe » sans personne crée le groupe vide, dans l\'espace', vide && vide.Count === 0 && !vide.People &&
    (await rows(run, 'GFS_Shares')).some(row => row.Target === `espace:${made.Key}` && row.Person === '#Vide' && row.Right === 'lecture'), vide);
  const saidEmpty = (await frame.locator('.mod.mg .mod-note').innerText()).replace(/\s+/g, ' ');
  check('le pied dit où ajouter ses personnes', saidEmpty === t('manage.spaces.created', { name: 'Vide', tab: t('manage.tab.groups') }), saidEmpty);
  // « Annuler » revient à l'espace sans rien écrire ; le nom « Fantôme » est une saisie (règle du 03/12, audit du 15/12) : la question « Abandonner la saisie ? » vient d'abord
  await frame.locator('[data-fk="manage-space-add-group"]').click();
  await frame.locator('[data-fk="pick-search"]').fill('Fantôme');
  await frame.locator('[data-fk="pick-create"]').click();
  await frame.locator('[data-fk="manage-group-cancel"]').click();
  await frame.locator('[data-fk="ask-yes"]').waitFor({ timeout: 10000 });
  const leaveTitle = (await frame.locator('.mod-scrim').last().locator('h2').innerText()).trim();
  check('« Annuler » sur un nom écrit pose la question « Abandonner la saisie ? », avant de rien perdre', leaveTitle === t('leave.title'), leaveTitle);
  await frame.locator('[data-fk="ask-yes"]').click();
  await frame.locator('[data-fk="manage-space-add-group"]').waitFor();
  check('« Annuler » n\'écrit aucun groupe', !(await rows(run, 'GFS_Groups')).some(row => row.Name === 'Fantôme'));
  // ses personnes, une à la fois (demande du 25/11) : le groupe se complète plus tard dans « Groupes », et l'espace voit la personne
  await frame.locator('[data-fk="manage-tab-groups"]').click();
  await frame.locator('[data-fk="manage-edit-Ventes"]').click();
  await frame.locator('[data-fk="manage-group-people"]').fill(EDITOR);
  await frame.locator('[data-fk="manage-group-people"]').press('Enter');
  await frame.locator(`.mg-chip[data-person="${EDITOR}"]`).waitFor();
  await shot(frame, 'groupe-pastille');
  await frame.locator('[data-fk="manage-group-save"]').click();
  await frame.locator('.rr[data-group="Ventes"]').filter({ hasText: '2' }).waitFor({ timeout: 15000 });
  const filled = (await rows(run, 'GFS_Groups')).find(row => row.Name === 'Ventes');
  check('le groupe compte les deux personnes (une adresse par ligne dans la table)', filled && filled.Count === 2 && filled.People === `${VIEWER}\n${EDITOR}`, filled);
  await frame.locator('[data-fk="manage-tab-spaces"]').click();
  await frame.locator(`[data-fk="manage-space-${made.Key}"]`).click();
  await frame.locator('[data-fk="manage-space-remove"]').click();
  await frame.locator('[data-fk="ask-yes"]').click();
  // Après la confirmation, la fenêtre est dans la fiche de l'espace : la ligne de la liste n'y est pas, l'attendre ne dit rien, et les partages s'écrivent encore (la sonde de l'audit du
  // 15/12 les voit partir en 150 ms, vrai Grist 1.7.19). On attend l'état du DOCUMENT (l'espace et ses partages retirés) avant de le lire.
  for (let at = 0; at < 60; at++) {
    const kept = (await rows(run, 'GFS_Spaces')).some(row => row.Key === made.Key) || (await rows(run, 'GFS_Shares')).some(row => row.Target === `espace:${made.Key}`);
    if (!kept) break;
    await run.page.waitForTimeout(250);
  }
  const left = (await rows(run, 'GFS_Shares')).filter(row => row.Target === `espace:${made.Key}`);
  check('supprimer l\'espace retire sa ligne et ses partages', !(await rows(run, 'GFS_Spaces')).some(row => row.Key === made.Key) && left.length === 0, left);
  await frame.locator('.mod.mg [data-fk="manage-close"]').click();
  // l'état laissé au temps de l'éditeur : editor@ n'a plus « Aucun accès » sur le premier modèle
  await frame.locator('.mod.sh .rr[data-share]').filter({ hasText: EDITOR }).waitFor();
  await frame.locator('[data-fk="share-close"]').click();
  void keyA;
  return frame;
}

// L'explorateur : « Espaces » à côté de « Moi », ranger un modèle dans le dossier d'un espace (Déplacer vers…), le ressortir, le remettre ; le rangement de la personne ne reçoit jamais le chemin de l'espace.
async function playExplorer(run, frame) {
  say('--- 5. l\'explorateur : ranger dans un espace (vraie souris) ---');
  const { page } = run;
  await page.reload();
  frame = await gfsFrame(page);
  await frame.locator('.ls-row').first().waitFor();
  check('« Espaces » est une racine du volet, à côté de « Moi »', await frame.locator('.tr-row[data-path="Espaces"]').count() === 1 && await frame.locator('.tr-row[data-path=""]').count() === 1);
  check('« Moi » ne liste pas « Espaces » parmi ses dossiers', await frame.locator('.ls-row.folder[data-key="dir:Espaces"]').count() === 0);
  const move = async path => {
    await openRowMenu(frame, NAMES.F);
    await frame.getByRole('menuitem', { name: new RegExp(`^${t('ex.move')}`) }).click();
    await frame.locator(`[data-fk="move-${path || 'root'}"]`).click();
  };
  const placed = async () => (await rows(run, 'GFS_Placement')).find(row => row.Target === `publipostage:${models_F_id}`);
  const models_F_id = (await byName(run))[NAMES.F].id;
  await move('Espaces/Achats/Contrats');
  for (let i = 0; i < 40 && !(await placed()); i++) await page.waitForTimeout(250);
  const row = await placed();
  check('« Déplacer vers… » un dossier d\'espace écrit le placement', row && row.Space === 'achats' && row.Folder === 'Contrats', row);
  const mine = await rows(run, 'GFS_Filing');
  check('le rangement de la personne ne reçoit jamais le chemin d\'un espace', mine.every(line => !String(line.Folder || '').startsWith('Espaces')), mine.map(line => line.Folder));
  await frame.locator('.tr-row[data-path="Espaces"]').click();
  await frame.locator('.ls-row.folder[data-key="dir:Espaces/Achats"]').waitFor();
  await frame.locator('.ls-row.folder[data-key="dir:Espaces/Achats"]').dblclick();
  await frame.locator('.ls-row.folder[data-key="dir:Espaces/Achats/Contrats"]').waitFor();
  await frame.locator('.ls-row.folder[data-key="dir:Espaces/Achats/Contrats"]').dblclick();
  await frame.locator('.ls-row:not(.folder)').filter({ hasText: NAMES.F }).waitFor();
  const crumbs = (await frame.locator('nav.crumbs').innerText()).replace(/\s+/g, ' ');
  check('le fil d\'Ariane part d\'« Espaces », pas de « Moi »', crumbs.includes(t('ex.spaces')) && crumbs.includes('Contrats') && !crumbs.includes(t('ex.me')), crumbs);
  // « Partager… » sur le dossier Contrats de l'espace : la fenêtre du dossier, ses droits hérités, un droit donné à une personne, qui devient lecteur du fichier rangé dedans
  await frame.locator('nav.crumbs button[data-path="Espaces/Achats"]').click();
  const folderRow = frame.locator('.ls-row.folder[data-key="dir:Espaces/Achats/Contrats"]');
  await folderRow.waitFor();
  await folderRow.hover();
  await folderRow.locator('.rb.mn').click();
  await frame.getByRole('menuitem', { name: new RegExp(`^${t('share.menu')}`) }).click();
  await frame.locator('.mod.sh .rt-content').waitFor();
  const inheritedText = await frame.locator('.mod.sh').innerText();
  check('la fenêtre du dossier dit d\'où vient l\'héritage (l\'espace Achats)', inheritedText.includes(t('share.row.inherited.space', { name: 'Achats' })), inheritedText.slice(0, 300));
  await frame.locator('[data-fk="share-add"]').click();
  await frame.locator('[data-fk="share-add"]').fill('lea@example.com');
  await frame.locator('[data-fk="share-pick-lea@example.com"]').click();
  await frame.locator('[data-fk="share-confirm"]').click();
  await frame.locator('.mod.sh .rr[data-share]').filter({ hasText: 'lea@example.com' }).waitFor({ timeout: 15000 });
  const given = (await rows(run, 'GFS_Shares')).find(line => line.Target === 'dossier:achats/Contrats' && line.Person === 'lea@example.com');
  check('un droit donné dans la fenêtre du dossier s\'écrit sur « dossier:achats/Contrats »', given && given.Right === 'lecture', given);
  const withLea = (await byName(run))[NAMES.F];
  check('la personne lit le fichier rangé dans ce dossier (Grist le calcule)', has(withLea.GFS_Readers, 'lea@example.com'), withLea.GFS_Calc);
  await frame.locator('[data-fk="share-close"]').click();
  await frame.locator('.mod.sh').waitFor({ state: 'detached' });
  // « Partager… » sur la ligne de l'espace entier (demande du 25/11) : la fenêtre de l'espace s'ouvre (plus de grisé « les droits d'un espace se règlent dans Gérer les partages ») ; un droit donné à
  // une personne s'écrit sur « espace:achats » et lui donne les fichiers rangés dans l'espace
  await frame.locator('nav.crumbs button[data-path="Espaces"]').click();
  const spaceRow = frame.locator('.ls-row.folder[data-key="dir:Espaces/Achats"]');
  await spaceRow.waitFor();
  await spaceRow.hover();
  await spaceRow.locator('.rb.mn').click();
  const shareItem = frame.getByRole('menuitem', { name: new RegExp(`^${t('share.menu')}`) });
  check('« Partager… » est libre sur la ligne d\'un espace', await shareItem.getAttribute('aria-disabled') !== 'true');
  await shareItem.click();
  await frame.locator('.mod.sh .rt-content').waitFor({ timeout: 15000 });
  const spaceHead = (await frame.locator('.mod.sh .mod-head').innerText()).replace(/\s+/g, ' ');
  check('la fenêtre porte le nom de l\'espace et « Espace » en sous-titre', spaceHead.includes(t('share.title', { name: 'Achats' })) && spaceHead.includes(t('share.space.kind')), spaceHead);
  check('elle tient à 700 × 400', await fits(frame, '.mod.sh'));
  await shot(frame, 'espace-partager');
  await frame.locator('[data-fk="share-add"]').click();
  await frame.locator('[data-fk="share-add"]').fill('marc@example.com');
  await frame.locator('[data-fk="share-pick-marc@example.com"]').click();
  await frame.locator('[data-fk="share-confirm"]').click();
  await frame.locator('.mod.sh .rr[data-share]').filter({ hasText: 'marc@example.com' }).waitFor({ timeout: 15000 });
  const spaceGiven = (await rows(run, 'GFS_Shares')).find(line => line.Target === 'espace:achats' && line.Person === 'marc@example.com');
  check('un droit donné dans la fenêtre de l\'espace s\'écrit sur « espace:achats », valide', spaceGiven && spaceGiven.Right === 'lecture' && spaceGiven.Valid === true, spaceGiven);
  const withMarc = (await byName(run))[NAMES.F];
  check('la personne lit le fichier rangé dans l\'espace (Grist le calcule)', has(withMarc.GFS_Readers, 'marc@example.com'), withMarc.GFS_Calc);
  const spacesNow = (await rows(run, 'GFS_Spaces')).find(line => line.Key === 'achats');
  check('l\'espace dit qui le voit : la personne y est', has(spacesNow.Sees, 'marc@example.com'), spacesNow);
  await frame.locator('[data-fk="share-close"]').click();
  await frame.locator('.mod.sh').waitFor({ state: 'detached' });
  await spaceRow.dblclick();
  await frame.locator('.ls-row.folder[data-key="dir:Espaces/Achats/Contrats"]').waitFor();
  const personal = frame.locator('.tr-row[data-path=""]');
  await frame.locator('.ls-row.folder[data-key="dir:Espaces/Achats/Contrats"]').dblclick();
  await frame.locator('.ls-row:not(.folder)').filter({ hasText: NAMES.F }).waitFor();
  void personal;
  // « Partager… » sur le fichier rangé dans ce dossier : la fenêtre s'ouvre (le dossier du fichier n'est pas un dossier à partager) et dit d'où vient l'héritage
  await openRowMenu(frame, NAMES.F);
  await frame.getByRole('menuitem', { name: new RegExp(`^${t('share.menu')}`) }).click();
  await frame.locator('.mod.sh .rt-content').waitFor({ timeout: 15000 });
  const fileWindow = await frame.locator('.mod.sh').innerText();
  check('« Partager… » sur un fichier rangé dans un dossier d\'espace ouvre sa fenêtre, avec l\'héritage du dossier', fileWindow.includes(t('share.row.inherited.folder', { name: 'Contrats' })), fileWindow.slice(0, 300));
  await frame.locator('[data-fk="share-close"]').click();
  await frame.locator('.mod.sh').waitFor({ state: 'detached' });
  await move('');
  for (let i = 0; i < 40 && (await placed()); i++) await page.waitForTimeout(250);
  check('le ressortir retire le placement', !(await placed()));
  await frame.locator('.tr-row[data-path=""]').click();
  await move('Espaces/Achats/Contrats');
  for (let i = 0; i < 40 && !(await placed()); i++) await page.waitForTimeout(250);
  check('et le remettre l\'écrit de nouveau (il reste dans l\'espace pour les autres comptes)', Boolean(await placed()));
  return frame;
}

async function playOwner(run) {
  const { page } = run;
  let { frame } = run;
  say('--- 0. les modèles de l\'app ---');
  await seedFiles(frame);
  await page.reload();
  frame = await gfsFrame(page);
  await frame.locator('.ls-row').first().waitFor();

  say('--- 1. activer le partage : les tables d\'espaces naissent avec lui ---');
  await openRowMenu(frame, FIRST);
  await frame.getByRole('menuitem', { name: new RegExp(`^${t('share.menu')}`) }).click();
  await frame.locator('[data-fk="share-activate"]').click();
  await frame.locator('.mod.ask').waitFor();
  await Promise.all([waitReload(page, frame).then(next => { frame = next; }), frame.locator('[data-fk="ask-yes"]').click()]);
  await frame.locator('.mod.sh .rt-content').waitFor({ timeout: 40000 });
  const tables = ((await call(page, 'GET', `/api/docs/${run.docId}/tables`)).json.tables || []).map(table => table.id);
  check('GFS_Spaces et GFS_Placement sont créées avec le partage', tables.includes('GFS_Spaces') && tables.includes('GFS_Placement') && tables.includes('GFS_Groups'), tables);
  const columns = ((await call(page, 'GET', `/api/docs/${run.docId}/tables/${MODELS}/columns`)).json.columns || []).map(column => column.id);
  check('la table de l\'app porte GFS_Calc, GFS_Denied et les listes d\'aide', ['GFS_Calc', 'GFS_Denied', 'GFS_Readers', 'GFS_Writers', 'GFS_Admins'].every(id => columns.includes(id)), columns);
  await frame.locator('[data-fk="share-close"]').click();

  say('--- 2. le décor : groupe, espace, placement, partages ---');
  const now = Math.floor(Date.now() / 1000);
  const keys = Object.values(NAMES);
  let answer = await apply(run, [['BulkAddRecord', MODELS, keys.map(() => null), { Nom: keys, TypeModele: keys.map(() => 'document'), DateModif: keys.map(() => now) }]]);
  check('six modèles privés créés par le propriétaire (F attend d\'être rangé depuis l\'explorateur)', answer.status === 200, answer.text);
  const models = await byName(run);
  const key = letter => `publipostage:${models[NAMES[letter]].id}`;
  answer = await apply(run, [
    ['AddRecord', 'GFS_Groups', null, { Name: 'Achats', People: EDITOR }],
    ['AddRecord', 'GFS_Spaces', null, { Key: 'achats', Name: 'Achats' }],
    ['BulkAddRecord', 'GFS_Placement', [null, null, null, null], { Target: [key('A'), key('B'), key('C'), key('D')], Space: ['achats', 'achats', 'achats', 'achats'], Folder: ['Contrats', 'Contrats', '', 'Contrats/Sous'] }],
    ['BulkAddRecord', 'GFS_Shares', [null, null, null, null, null, null], {
      Target: ['espace:achats', key('B'), 'dossier:achats/Contrats', 'dossier:achats/Contrats/Sous', key('D'), key('C')],
      Person: ['#Achats', EDITOR, EDITOR, '#Achats', VIEWER, '#Achats'],
      Right: ['lecture', 'aucun', 'ecriture', 'lecture', 'lecture', 'aucun'],
    }],
  ]);
  check('le décor s\'écrit en une opération', answer.status === 200, answer.text);
  const space = (await rows(run, 'GFS_Spaces'))[0];
  check('l\'espace « achats » voit l\'éditeur (le groupe Achats y est en lecture), pas le lecteur', space && has(space.Sees, EDITOR) && !has(space.Sees, VIEWER), space);

  say('--- 3. les listes que Grist calcule pour chaque fichier ---');
  const all = await byName(run);
  const calc = letter => all[NAMES[letter]];
  check('A : l\'éditeur écrit (dossier Contrats, personne), le lecteur ne voit rien', has(calc('A').GFS_Readers, EDITOR) && has(calc('A').GFS_Writers, EDITOR) && !has(calc('A').GFS_Readers, VIEWER), calc('A').GFS_Calc);
  check('B : « Aucun accès » au fichier retire l\'éditeur, malgré l\'espace et le dossier', has(calc('B').GFS_Denied, EDITOR) && !has(calc('B').GFS_Readers, EDITOR) && !has(calc('B').GFS_Writers, EDITOR), calc('B').GFS_Calc);
  check('C : « Aucun accès » au groupe sur le fichier le retire à l\'éditeur (le fichier passe avant l\'espace)', has(calc('C').GFS_Denied, EDITOR) && !has(calc('C').GFS_Readers, EDITOR), calc('C').GFS_Calc);
  check('D : le sous-dossier (groupe en lecture) est plus précis que Contrats (personne en écriture) : lecture seule', has(calc('D').GFS_Readers, EDITOR) && !has(calc('D').GFS_Writers, EDITOR), calc('D').GFS_Calc);
  check('D : le lecteur lit par son partage direct sur le fichier, sans être dans l\'espace', has(calc('D').GFS_Readers, VIEWER) && !has(calc('D').GFS_Writers, VIEWER), calc('D').GFS_Calc);
  check('A : l\'éditeur y est « donné » par son adresse (dossier Contrats, écrit par le propriétaire) ; le groupe ne compte pas', has(calc('A').GFS_Direct, `${EDITOR}>${OWNER}`) && !has(calc('A').GFS_Direct, VIEWER), calc('A').GFS_Calc);
  check('D : le lecteur y est « donné » par son adresse ; l\'éditeur non (le sous-dossier du groupe est plus précis)', has(calc('D').GFS_Direct, `${VIEWER}>${OWNER}`) && !has(calc('D').GFS_Direct, EDITOR), calc('D').GFS_Calc);
  check('B, C, E : personne n\'y est « donné » (refus, groupe, rien)', ['B', 'C', 'E'].every(letter => !has(calc(letter).GFS_Direct, '>')), ['B', 'C', 'E'].map(letter => calc(letter).GFS_Direct));
  check('E : hors espace, non partagé : le propriétaire seul', !has(calc('E').GFS_Readers, EDITOR) && !has(calc('E').GFS_Readers, VIEWER) && has(calc('E').GFS_Readers, OWNER), calc('E').GFS_Calc);
  frame = await playScreen(run, frame, key('A'));
  frame = await playExplorer(run, frame);
  check('aucune erreur de GFS dans la console', unexpected(run).length === 0, unexpected(run));
  writeFileSync(STATE, JSON.stringify({ path: run.path, docId: run.docId }));
}

async function playEditor(run) {
  const { page } = run;
  say('--- éditeur ---');
  const seen = await modelNames(run);
  check('il lit A, D et F (rangé depuis l\'explorateur dans le dossier Contrats), ni B (refus du fichier) ni C (refus du groupe) ni E (non partagé)', seen.includes(NAMES.A) && seen.includes(NAMES.D) && seen.includes(NAMES.F) && ![NAMES.B, NAMES.C, NAMES.E].some(name => seen.includes(name)), seen.filter(name => name.startsWith('Esp')));
  const models = await byName(run);
  let answer = await apply(run, [['UpdateRecord', MODELS, models[NAMES.A].id, { ModifiePar: 'editeur' }]]);
  check('il écrit A : le dossier Contrats lui donne l\'écriture', answer.status === 200, answer.text);
  answer = await apply(run, [['UpdateRecord', MODELS, models[NAMES.D].id, { ModifiePar: 'editeur' }]]);
  check('il n\'écrit pas D : le sous-dossier, plus précis, ne lui laisse que la lecture', answer.status !== 200, answer.text);
  check('« Aucun accès » posé par l\'écran cache le premier modèle à l\'éditeur', !seen.includes(FIRST), seen.filter(name => name === FIRST));
  const spaces = await rows(run, 'GFS_Spaces');
  check('il voit l\'espace achats', spaces.length === 1 && spaces[0].Name === 'Achats', spaces);
  const groups = await call(page, 'GET', `/api/docs/${run.docId}/tables/GFS_Groups/records`);
  check('il ne lit pas les adresses des groupes', !groups.text.includes('example.com'), groups.text.slice(0, 160));
  answer = await apply(run, [['AddRecord', 'GFS_Spaces', null, { Key: 'pirate', Name: 'Pirate' }]]);
  check('il ne crée pas d\'espace', answer.status !== 200, answer.text);
  answer = await apply(run, [['AddRecord', 'GFS_Placement', null, { Target: 'publipostage:1', Space: 'achats', Folder: '' }]]);
  check('il ne place pas un fichier dans l\'espace', answer.status !== 200, answer.text);
  // l'explorateur de l'éditeur : « Espaces » est là, le fichier rangé par le propriétaire aussi ; ranger ailleurs est réservé au propriétaire
  const frame = run.frame;
  await frame.locator('.ls-row').first().waitFor();
  check('l\'éditeur voit « Espaces » dans le volet, avec l\'espace Achats', await frame.locator('.tr-row[data-path="Espaces"]').count() === 1);
  await frame.locator('.tr-row[data-path="Espaces"]').click();
  await frame.locator('.ls-row.folder[data-key="dir:Espaces/Achats"]').dblclick();
  await frame.locator('.ls-row.folder[data-key="dir:Espaces/Achats/Contrats"]').dblclick();
  await frame.locator('.ls-row:not(.folder)').filter({ hasText: NAMES.F }).waitFor({ timeout: 15000 });
  check('il y trouve le fichier que le propriétaire y a rangé', true);
  await openRowMenu(frame, NAMES.F);
  await frame.getByRole('menuitem', { name: new RegExp(`^${t('ex.move')}`) }).click();
  await frame.locator('[data-fk="move-root"]').click();
  await frame.getByText(t('ex.spaceOwnersOnly')).waitFor({ timeout: 15000 });
  await frame.locator('.tr-row[data-view="shared"]').click();
  await frame.locator('.ls-empty, .empty, [data-empty]').first().waitFor({ timeout: 5000 }).catch(() => {});
  const editorShared = await frame.locator('.ls-row:not(.folder)').count();
  check('« Partagés avec moi » de l\'éditeur reste vide : ses fichiers donnés sont dans un espace qu\'il voit', editorShared === 0, editorShared);
  await frame.locator('.tr-row[data-path="Espaces"]').click();
  await frame.locator('.ls-row.folder[data-key="dir:Espaces/Achats"]').dblclick();
  await frame.locator('.ls-row.folder[data-key="dir:Espaces/Achats/Contrats"]').dblclick();
  await frame.locator('.ls-row:not(.folder)').filter({ hasText: NAMES.F }).waitFor({ timeout: 15000 });
  check('l\'éditeur ne sort pas un fichier de l\'espace : seul un propriétaire range dans un espace', (await rows(run, 'GFS_Placement')).some(row => row.Folder === 'Contrats' && row.Target.startsWith('publipostage:')));
  check('aucune erreur de GFS dans la console', unexpected(run).length === 0, unexpected(run));
}

async function playViewer(run) {
  say('--- lecteur ---');
  const seen = await modelNames(run);
  check('il lit D (partage direct) et aucun autre fichier de l\'espace', seen.includes(NAMES.D) && ![NAMES.A, NAMES.B, NAMES.C, NAMES.E, NAMES.F].some(name => seen.includes(name)), seen.filter(name => name.startsWith('Esp')));
  const spaces = await rows(run, 'GFS_Spaces');
  check('il ne voit pas l\'espace achats (il n\'est dans aucun groupe de l\'espace)', spaces.length === 0, spaces);
  // l'explorateur du lecteur : D lui a été donné par son adresse, il est dans « Partagés avec moi » et pas à la racine de « Moi »
  const frame = run.frame;
  await frame.locator('.tr-row[data-view="shared"]').waitFor({ timeout: 30000 });
  await frame.locator('.tr-row[data-path=""]').click();
  await frame.locator('.ls-row, .ls-empty').first().waitFor({ timeout: 15000 }).catch(() => {});
  check('D n\'est pas à la racine de « Moi » (le lecteur ne l\'a pas rangé)', await frame.locator('.ls-row:not(.folder)').filter({ hasText: NAMES.D }).count() === 0);
  check('« Espaces » n\'est pas dans son volet (aucun espace à voir)', await frame.locator('.tr-row[data-path="Espaces"]').count() === 0);
  await frame.locator('.tr-row[data-view="shared"]').click();
  const row = frame.locator('.ls-row:not(.folder)').filter({ hasText: NAMES.D });
  await row.waitFor({ timeout: 15000 });
  const text = (await row.innerText()).replace(/\s+/g, ' ');
  check('D est dans « Partagés avec moi », avec celui qui l\'a donné (initiales ES d\'essai@) dans « Par »', text.includes('ES'), text);
  check('c\'est le seul fichier donné au lecteur', await frame.locator('.ls-row:not(.folder)').count() === 1);
  await row.click({ button: 'right' });
  await frame.locator('.menu').waitFor();
  const items = (await frame.locator('.menu .menu-item').allInnerTexts()).map(item => item.replace(/\s+/g, ' ').trim());
  check('le menu de D est celui d\'un fichier ordinaire (ouvrir, partager…)', items.some(item => item.startsWith(t('ex.open'))) && items.some(item => item.startsWith(t('share.menu'))), items);
  await frame.page().keyboard.press('Escape');
  check('aucune erreur de GFS dans la console', unexpected(run).length === 0, unexpected(run));
}

const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, pluginApi, { colorScheme: scheme });
  if (phase === 'proprietaire') {
    const run = await openGfs(context, { lang });
    await shareWithEditorAndViewer(run.page, run.docId);
    await playOwner(run);
  } else {
    const { path } = JSON.parse(readFileSync(STATE, 'utf8'));
    const run = await openGfs(context, { lang, path });
    await (phase === 'editeur' ? playEditor : playViewer)(run);
  }
} finally {
  await browser.close();
  pages.close();
}
