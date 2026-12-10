// Les boutons « jamais d'impasse » du kit 0.49.0 (contrats 5.4, points 23 à 28 ; décision du porteur du 10/12, « Tous, d'affilée »), dans un vrai Grist (grist-static), à 700 × 400, à la vraie
// souris et au vrai clavier, avec le VRAI client du kit (`GfsLink.openSettings`, `openApps`, `openApp`, `showFile`, `reload`, `createPlaces`) et le vrai script d'API de Grist. Deux sondes :
// ZG (labo/sondes/zg-redirections/, une app comme Form+, Grist-BI, Calendrier+ ou Publipostage+ : `actions.lieux.reference`, `ouverture.rechargement`) et ZH (une autre app, que ZG ouvre).
//   1. « Langue » : la fenêtre s'ouvre par-dessus l'app, reste dans la page de 700 × 400 ; un choix s'applique tout de suite (l'app reçoit la langue) ; « Fermer » et Échap rendent `true` ;
//      l'app n'est pas figée ensuite (un vrai clic l'atteint). Une section inconnue est refusée (`GFS_REFUSE`), sans fenêtre.
//   2. « Thème » : la même chose pour la fenêtre « Thème ». 3. « Apps et extensions » : la fenêtre s'ouvre sans ligne choisie, l'app reste en place.
//   4. `openApp` : une app inconnue (`GFS_INTROUVABLE`) ; une app non installée ouvre la fenêtre des apps sur sa ligne (« Fermer » : `GFS_ANNULE`) ; installée, elle s'ouvre, l'app d'avant s'enregistre
//      et part ; l'app qui se demande à elle-même rend `{ ouvert: true }` sans rien changer.
//   5. `showFile` : l'explorateur va au dossier du fichier, sa ligne est choisie, l'app reste en place derrière ; un fichier absent dit « plus dans la liste » (`GFS_INTROUVABLE`).
//   6. `reload` : l'app s'enregistre (`fermer`, raison `rechargement`), son cadre est refait, elle retrouve son brouillon et reçoit l'ouverture `rechargement` ; si elle répond non, rien ne bouge.
//   7. `createPlaces` : « Créer la table des lieux » par-dessus l'app ; « Annuler » n'écrit rien ; « Créer » écrit `Directory_Places` et l'annuaire des lieux, l'app lit ses lieux ; un second appel : `existe`.
//   8. `valeurs` de `fabriquer` : les textes arrivent à l'app qui fabrique, tels quels ; ce qui n'est pas du texte est refusé.
// LAB_LANG=fr|en, LAB_SCHEME=light|dark, KIT_DIR=<dossier du dépôt du kit> (celui de `prototype/kit` : le kit 0.49.0 y est).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { startLab } from './lab-setup.mjs';
import { say, check, serveKit, probeDeclares } from './lab-common.mjs';
import { isGfsWarning } from './sondes-muettes.mjs';
import { seedFiles } from './seed.mjs';
import { installApp } from './lab-gestes.mjs';

const KIT = process.env.KIT_DIR || '/home/claude/grist-factory-kit';
if (!existsSync(join(KIT, 'js/gfs-redirections.js'))) {
  say(`le kit 0.49.0 n'est pas là (${KIT}) : KIT_DIR=<dossier du dépôt grist-factory-kit>`);
  process.exit(1);
}
const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const run = `redirections-${lang}-${scheme}`;
const PAGE_G = /zg-redirections\/index\.html/;
const PAGE_H = /zh-autre-app\/index\.html/;
const OTHER = lang === 'fr' ? 'en' : 'fr';
const OTHER_NAME = OTHER === 'fr' ? 'Français' : 'English';
const ALWAYS = [probeDeclares('sonde-zg', { permanente: true })];

const lab = await startLab({ lang, colorScheme: scheme, probes: true, patches: ALWAYS });
const { page } = lab;
const warnings = [];
page.on('console', m => { if (m.type() === 'warning' && isGfsWarning(m.text())) warnings.push(m.text()); });
page.on('pageerror', error => warnings.push(error.message));
await serveKit(page, KIT);
await lab.fitPanel(undefined, 700, 400);

// ----- Le document : les fichiers de Publipostage+ (pour `showFile`) ; aucune table de lieux.
await seedFiles(lab.frame);
await page.waitForTimeout(800);
await lab.frame.evaluate(() => location.reload());
await page.waitForTimeout(1000);
const frame = await lab.gfsFrame(/access=full/);
await lab.gfsReady(frame);
await frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
if (await frame.locator('.mod').count()) { await page.keyboard.press('Escape'); await page.waitForTimeout(300); }
const shot = name => lab.shotPanel(run, name, frame);
const until = async (probe, timeout = 8000) => {
  const end = Date.now() + timeout;
  let value;
  while (Date.now() < end) { value = await probe().catch(() => false); if (value) return value; await page.waitForTimeout(150); }
  return value;
};
const live = pattern => page.frames().filter(each => pattern.test(each.url()) && !each.isDetached());
const read = target => target.evaluate(() => JSON.parse(document.body.dataset.sonde || '{}')).catch(() => ({}));
// Ouvre une sonde par la fenêtre « Apps » (comme la personne) ; rend son cadre quand elle a reçu son contexte.
const openProbe = async (id, pattern) => {
  const before = new Set(live(pattern));
  await lab.openModules(frame);
  await frame.locator(`[data-open="${id}"]`).click();
  let target = null;
  for (let i = 0; i < 60 && !target; i++) {
    target = live(pattern).find(each => !before.has(each)) || null;
    if (!target) await page.waitForTimeout(250);
  }
  await until(async () => (await read(target)).contexte === true, 15000);
  return target;
};
const tablesOf = () => lab.frame.evaluate(() => grist.docApi.listTables());
const rowsOf = table => lab.frame.evaluate(async name => {
  const data = await grist.docApi.fetchTable(name);
  const keys = Object.keys(data).filter(key => key !== 'manualSort');
  return data.id.map((id, i) => Object.fromEntries(keys.map(key => [key, data[key][i]])));
}, table);
const panelBox = async () => (await frame.frameElement()).boundingBox();
const inside = async locator => {
  const box = await locator.boundingBox();
  const panel = await panelBox();
  return Boolean(box) && box.x >= panel.x - 1 && box.y >= panel.y - 1 && box.x + box.width <= panel.x + panel.width + 1 && box.y + box.height <= panel.y + panel.height + 1;
};
// Un vrai clic sur le bouton de l'app : atteint-il l'app (aucun voile, aucun cadre figé) ?
const clicks = async target => Number(await target.evaluate(() => document.body.dataset.clic || '0'));
const clickReaches = async target => {
  const before = await clicks(target);
  await target.locator('#zg-clic').click({ timeout: 4000 }).catch(() => {});
  return (await clicks(target)) === before + 1;
};
const closeWindow = async key => { await frame.locator(`.mod [data-fk="${key}"]`).click(); await frame.locator('.mod').waitFor({ state: 'hidden' }); };
const gone = target => target.evaluate(() => true).then(() => false, () => true);

let app = await openProbe('sonde-zg', PAGE_G);
let answer;
let section;
// ONLY=7 (ou 5,6) : ne joue que ces parties (l'app ZG reste ouverte entre elles).
const want = n => !process.env.ONLY || process.env.ONLY.split(',').includes(String(n));
check('l\'app est ouverte et a reçu son contexte', (await read(app)).contexte === true, await read(app));
check('rien n\'est inerte au départ : un vrai clic atteint l\'app', await clickReaches(app));

if (want(1)) {
// ----- 1. Langue.
say('\n1. « Langue », depuis l\'app');
section = await app.evaluate(() => window.sondeZg.openSettings('autre'));
check('une section inconnue est refusée par le kit (GFS_REFUSE), sans fenêtre', !section.ok && section.code === 'GFS_REFUSE' && (await frame.locator('.mod').count()) === 0, section);
answer = await app.evaluate(() => window.sondeZg.raw('reglages', { section: 'autre' }));
check('l\'appel brut `reglages` d\'une section inconnue : GFS_REFUSE', !answer.ok && answer.code === 'GFS_REFUSE', answer);
await app.evaluate(() => { window.pending = window.sondeZg.openSettings('langue'); });
await frame.locator('.lang-win').waitFor({ state: 'visible' });
await page.waitForTimeout(300);
check('la fenêtre « Langue » est dans la page de 700 × 400', await inside(frame.locator('.lang-win')), await frame.locator('.lang-win').boundingBox());
check('elle propose « Comme Grist », Français et English', (await frame.locator('.lang-win .rd').count()) === 3, await frame.locator('.lang-win').innerText());
await shot('1-langue');
await frame.locator('.lang-win .rd', { hasText: OTHER_NAME }).click();
const heard = await until(async () => (await app.evaluate(() => window.sondeZg.seen.languages)).includes(OTHER));
check(`choisir ${OTHER_NAME} : l'app reçoit la langue « ${OTHER} » tout de suite`, Boolean(heard), await app.evaluate(() => window.sondeZg.seen.languages));
check('la fenêtre se redit dans la nouvelle langue', (await frame.locator('.lang-win [data-fk="lang-close"]').innerText()) === (OTHER === 'fr' ? 'Fermer' : 'Close'), await frame.locator('.lang-win').innerText());
await shot('2-langue-autre');
await frame.locator('.lang-win .rd').first().click(); // « Comme Grist » : la langue de départ revient
await until(async () => (await app.evaluate(() => window.sondeZg.seen.languages)).slice(-1)[0] === lang);
await frame.locator('[data-fk="lang-close"]').click();
await frame.locator('.lang-win').waitFor({ state: 'hidden' });
answer = await app.evaluate(() => window.pending);
check('« Fermer » : `openSettings` rend vrai', answer.ok && answer.resultat === true, answer);
check('l\'app n\'est pas figée : un vrai clic l\'atteint', await clickReaches(app));
await app.evaluate(() => { window.pending = window.sondeZg.openSettings('langue'); });
await frame.locator('.lang-win').waitFor({ state: 'visible' });
await page.keyboard.press('Escape');
await frame.locator('.lang-win').waitFor({ state: 'hidden' });
answer = await app.evaluate(() => window.pending);
check('Échap ferme aussi la fenêtre : `true`', answer.ok && answer.resultat === true, answer);
check('un second appel pendant que la fenêtre est ouverte est refusé, sans en ouvrir une autre', await (async () => {
  await app.evaluate(() => { window.pending = window.sondeZg.openSettings('langue'); });
  await frame.locator('.lang-win').waitFor({ state: 'visible' });
  const twin = await app.evaluate(() => window.sondeZg.raw('reglages', { section: 'langue' }));
  const windows = await frame.locator('.lang-win').count();
  await page.keyboard.press('Escape');
  await frame.locator('.lang-win').waitFor({ state: 'hidden' });
  await app.evaluate(() => window.pending);
  return !twin.ok && twin.code === 'GFS_REFUSE' && windows === 1;
})());
}

if (want(2)) {
// ----- 2. Thème.
say('\n2. « Thème », depuis l\'app');
await app.evaluate(() => { window.pending = window.sondeZg.openSettings('theme'); });
await frame.locator('.th-win').waitFor({ state: 'visible' });
await page.waitForTimeout(400);
check('la fenêtre « Thème » est dans la page de 700 × 400', await inside(frame.locator('.th-win')), await frame.locator('.th-win').boundingBox());
await shot('3-theme');
await frame.locator('.th-win [data-fk="close"]').click();
await frame.locator('.th-win').waitFor({ state: 'hidden' });
answer = await app.evaluate(() => window.pending);
check('« Fermer » : `openSettings` rend vrai', answer.ok && answer.resultat === true, answer);
check('l\'app n\'est pas figée : un vrai clic l\'atteint', await clickReaches(app));
}

if (want(3)) {
// ----- 3. Apps et extensions.
say('\n3. « Apps et extensions », depuis l\'app');
await app.evaluate(() => { window.pending = window.sondeZg.openApps(); });
await frame.locator('.mod [data-open]').first().waitFor({ state: 'visible' });
await page.waitForTimeout(300);
check('la fenêtre des apps s\'ouvre par-dessus l\'app, dans la page', await inside(frame.locator('.mod').first()), await frame.locator('.mod').first().boundingBox());
check('l\'app reste en place derrière elle', live(PAGE_G).includes(app));
await shot('4-apps');
await closeWindow('close');
answer = await app.evaluate(() => window.pending);
check('« Fermer » : `openApps` rend vrai', answer.ok && answer.resultat === true, answer);
check('l\'app n\'est pas figée : un vrai clic l\'atteint', await clickReaches(app));
}

if (want(4)) {
// ----- 4. Ouvrir une autre app.
say('\n4. `openApp`');
answer = await app.evaluate(() => window.sondeZg.openApp('autre-app-inconnue'));
check('une app que GFS ne connaît pas : GFS_INTROUVABLE', !answer.ok && answer.code === 'GFS_INTROUVABLE', answer);
answer = await app.evaluate(() => window.sondeZg.openApp('Pas un identifiant !'));
check('un identifiant mal formé est refusé par le kit (GFS_REFUSE)', !answer.ok && answer.code === 'GFS_REFUSE', answer);
answer = await app.evaluate(() => window.sondeZg.openApp('sonde-zg'));
check('l\'app qui se demande à elle-même : { ouvert: true }, sans rien changer', answer.ok && answer.resultat === true && live(PAGE_G).includes(app), answer);
await app.evaluate(() => { window.pending = window.sondeZg.openApp('sonde-zh'); });
await frame.locator('.mod [data-open], .mod [data-fk="app:sonde-zh"]').first().waitFor({ state: 'visible' });
await page.waitForTimeout(300);
check('ZH n\'est pas installée : la fenêtre des apps s\'ouvre, la carte de ZH propose « Installer »', (await frame.locator('[data-fk="app:sonde-zh"]').count()) === 1, await frame.locator('.mod').first().innerText());
check('la carte de ZH se voit dans la fenêtre (la mosaïque est amenée sur sa ligne), le clavier est sur son bouton', await inside(frame.locator('[data-fk="app:sonde-zh"]'))
  && (await frame.locator('[data-fk="app:sonde-zh"]').evaluate(node => node === node.ownerDocument.activeElement)), await frame.locator('[data-fk="app:sonde-zh"]').boundingBox());
await shot('5-app-non-installee');
await closeWindow('close');
answer = await app.evaluate(() => window.pending);
check('« Fermer » sans installer : GFS_ANNULE, l\'app reste en place', !answer.ok && answer.code === 'GFS_ANNULE' && live(PAGE_G).includes(app), answer);
await app.evaluate(() => { window.pending = window.sondeZg.openApp('sonde-zh'); });
await frame.locator('[data-fk="app:sonde-zh"]').waitFor({ state: 'visible' });
await installApp(frame, 'sonde-zh');
await lab.settle(frame);
await closeWindow('close');
const other = await until(async () => live(PAGE_H)[0] || false, 15000);
check('installée par la personne, ZH s\'ouvre dans ce document', Boolean(other));
await until(async () => (await read(other)).contexte === true, 15000);
const seenH = await read(other);
check('ZH reçoit une ouverture sans fichier (comme par la fenêtre des apps)', !seenH.ouverture || !seenH.ouverture.fichier, seenH);
check('ZG a été priée de s\'enregistrer et son cadre a disparu (une seule app à la fois)', await until(() => gone(app), 10000));
await shot('6-autre-app-ouverte');
}

if (want(5)) {
// ----- 5. Montrer un fichier dans l'explorateur.
say('\n5. `showFile`');
app = live(PAGE_G)[0] || await openProbe('sonde-zg', PAGE_G);
const models = await rowsOf('Publipostage_Modeles');
const bill = models.find(model => model.Nom === 'Facture / devis multi-TVA');
const target = { app: 'publipostage', id: String(bill.id), type: 'document' };
await app.evaluate(() => { window.pending = null; });
answer = await app.evaluate(wanted => window.sondeZg.showFile(wanted), target);
check('`showFile` rend vrai', answer.ok && answer.resultat === true, answer);
await frame.locator('.ls-row', { hasText: 'Facture / devis multi-TVA' }).first().waitFor({ state: 'visible', timeout: 8000 });
const selected = frame.locator('.ls-row[aria-selected="true"]', { hasText: 'Facture / devis multi-TVA' });
check('l\'explorateur est ouvert sur le dossier du fichier (« Facturation »), la ligne est choisie', (await selected.count()) === 1
  && /Facturation/.test(await frame.locator('.crumbs').innerText()), await frame.locator('.crumbs').innerText());
check('la ligne choisie se voit dans la page de 700 × 400', await inside(selected.first()), await selected.first().boundingBox());
check('l\'app reste en place derrière l\'explorateur', live(PAGE_G).includes(app));
await shot('7-fichier-montre');
answer = await app.evaluate(() => window.sondeZg.showFile({ app: 'publipostage', id: '999999', type: 'document' }));
check('un fichier qui n\'est plus dans la liste : GFS_INTROUVABLE', !answer.ok && answer.code === 'GFS_INTROUVABLE', answer);
check('GFS le dit à la personne', Boolean(await until(async () => (await frame.locator('#toast').isVisible()) && /Publipostage/.test(await frame.locator('#toast').innerText()))), await frame.locator('#toast').innerText().catch(() => ''));
answer = await app.evaluate(() => window.sondeZg.showFile({ app: 'publipostage' }));
check('une demande mal formée est refusée par le kit (GFS_REFUSE)', !answer.ok && answer.code === 'GFS_REFUSE', answer);
await frame.locator('#floater-files').click().catch(() => {}); // l'explorateur se replie : l'app revient
await page.waitForTimeout(400);
}

if (want(6)) {
// ----- 6. Recharger.
say('\n6. `reload`');
app = live(PAGE_G)[0];
await app.evaluate(() => window.sondeZg.refuseToClose(true));
answer = await app.evaluate(() => window.sondeZg.reload());
check('l\'app répond non à `fermer` : `reload` rend faux, son cadre ne bouge pas', answer.ok && answer.resultat === false && live(PAGE_G)[0] === app, answer);
check('elle a bien reçu `fermer` avec la raison « rechargement »', (await app.evaluate(() => window.sondeZg.seen.closed)).includes('rechargement'), await app.evaluate(() => window.sondeZg.seen.closed));
await app.evaluate(() => window.sondeZg.refuseToClose(false));
await app.evaluate(() => { window.sondeZg.reload(); });
const fresh = await until(async () => { const found = live(PAGE_G)[0]; return found && found !== app && (await read(found)).contexte === true ? found : false; }, 20000);
check('le cadre de l\'app est refait', Boolean(fresh));
const reborn = await read(fresh);
check('elle retrouve le brouillon qu\'elle a écrit en partant', reborn.brouillon === 'écrit à la fermeture (rechargement)', reborn);
check('elle reçoit l\'ouverture « rechargement », sans fichier (elle l\'a déclarée)', Boolean(reborn.ouverture) && reborn.ouverture.raison === 'rechargement' && !reborn.ouverture.fichier, reborn);
check('et rien n\'est figé : un vrai clic l\'atteint', await clickReaches(fresh));
app = fresh;
}

if (want(7)) {
// ----- 7. Créer l'annuaire des lieux.
say('\n7. `createPlaces`');
check('le document n\'a pas de table de lieux', !(await tablesOf()).includes('Directory_Places'));
await lab.forgetActions();
await app.evaluate(() => { window.pending = window.sondeZg.createPlaces(); });
await frame.locator('[data-fk="nt-name"]').waitFor({ state: 'visible' });
await page.waitForTimeout(400);
const consent = frame.locator('.mod', { has: frame.locator('[data-fk="nt-name"]') }).first();
check('« Créer la table des lieux » s\'ouvre par-dessus l\'app, dans la page de 700 × 400', await inside(consent), await consent.boundingBox());
await shot('8-creer-les-lieux');
check('elle propose le nom `Directory_Places`', (await consent.locator('[data-fk="nt-name"]').inputValue()) === 'Directory_Places');
await consent.locator('[data-fk="nt-cancel"]').click();
await frame.locator('.mod').waitFor({ state: 'hidden' });
answer = await app.evaluate(() => window.pending);
check('« Annuler » : { cree: false, raison: annule }', answer.ok && answer.resultat.cree === false && answer.resultat.raison === 'annule', answer);
check('rien n\'est écrit dans le document', (await lab.actions()).length === 0 && !(await tablesOf()).includes('Directory_Places'), await lab.actions());
await app.evaluate(() => { window.pending = window.sondeZg.createPlaces(); });
await frame.locator('[data-fk="nt-name"]').waitFor({ state: 'visible' });
await frame.locator('[data-fk="nt-ok"]').click();
// La table naît d'abord ; puis GFS demande l'accord de la personne pour créer `GFS_Directories` (comme « Nouvel annuaire »).
await frame.locator('.mod.ask').waitFor({ state: 'visible', timeout: 20000 }).catch(() => {});
const consented = (await frame.locator('.mod.ask').count()) > 0 && (await tablesOf()).includes('Directory_Places');
check('la table `Directory_Places` naît, puis GFS demande de créer `GFS_Directories`', consented && /GFS_Directories/.test(await frame.locator('.mod.ask').innerText()), await frame.locator('.mod.ask').innerText().catch(() => ''));
await shot('9-accord-table');
await frame.locator('[data-fk="ask-yes"]').click();
answer = await app.evaluate(() => window.pending);
check('« Créer » : { cree: true }', answer.ok && answer.resultat.cree === true, answer);
check('`Directory_Places` est née et l\'annuaire des lieux est inscrit (`GFS_Directories`)', (await tablesOf()).includes('Directory_Places') && (await tablesOf()).includes('GFS_Directories')
  && (await rowsOf('GFS_Directories')).length === 1, await tablesOf());
const places = await app.evaluate(() => window.sondeZg.places());
check('`places` rend l\'annuaire des lieux à l\'app', places.ok && places.resultat && places.resultat.length >= 1, places);
await lab.forgetActions();
answer = await app.evaluate(() => window.sondeZg.createPlaces());
check('un second appel : { cree: false, raison: existe }, sans fenêtre ni écriture', answer.ok && answer.resultat.cree === false && answer.resultat.raison === 'existe'
  && (await frame.locator('.mod').count()) === 0 && (await lab.actions()).length === 0, answer);
}

// ----- 8. Les `valeurs` de `fabriquer`.
if (want(8)) {
  say('\n8. `valeurs` de `fabriquer` (ZG demande un PDF à ZH, cachée)');
  app = live(PAGE_G)[0] || await openProbe('sonde-zg', PAGE_G);
  await lab.openModules(frame);
  await installApp(frame, 'sonde-zh'); // déjà installée après la partie 4 : sans effet
  await lab.settle(frame);
  await closeWindow('close');
  const VALUES = { Titre: 'Planning de la semaine', Salle: 'Salle des fêtes (étage 2)', Note: 'Ligne un\nLigne deux — « accents » et <balises> intactes', Vide: '' };
  const ask = extra => ({ app: 'sonde-zh', modele: 'fiche', format: 'pdf', table: 'Clients', lignes: [1], ...extra });
  const made = await app.evaluate(request => window.sondeZg.fabriquer(request), ask({ valeurs: VALUES }));
  check('GFS rend le PDF que ZH a fabriqué', made.ok && made.resultat.type === 'application/pdf' && /\.pdf$/.test(made.resultat.nom), made);
  const maker = await until(async () => live(PAGE_H)[0] || false, 10000);
  const got = maker ? await read(maker) : {};
  check('ZH tourne cachée dans un second cadre (la fenêtre de l\'app ne change pas)', Boolean(maker) && live(PAGE_G).includes(app));
  check('ZH reçoit les `valeurs` telles quelles (accents, retour à la ligne, balises, texte vide)', got.demandes && JSON.stringify(got.demandes[0].valeurs) === JSON.stringify(VALUES), got.demandes);
  const plain = await app.evaluate(request => window.sondeZg.fabriquer(request), ask({}));
  const gotPlain = await read(live(PAGE_H)[0]);
  check('sans `valeurs`, ZH n\'en reçoit pas (rien d\'inventé)', plain.ok && gotPlain.demandes.length === 2 && !('valeurs' in gotPlain.demandes[1]), gotPlain.demandes);
  for (const [label, values] of [['un nombre', { Nombre: 3 }], ['un tableau', ['a']], ['un objet dans l\'objet', { A: { b: 'c' } }], ['un nom vide', { '': 'x' }], ['trop long', { A: 'x'.repeat(2001) }]]) {
    answer = await app.evaluate(request => window.sondeZg.fabriquer(request), ask({ valeurs: values }));
    check(`le kit refuse des valeurs qui sont ${label} (GFS_REFUSE), sans rien envoyer`, !answer.ok && answer.code === 'GFS_REFUSE', answer);
  }
  const crowd = Object.fromEntries(Array.from({ length: 201 }, (_, i) => [`n${i}`, 'x']));
  for (const [label, values] of [['un nombre', { Nombre: 3 }], ['un tableau', ['a']], ['201 noms', crowd], ['un texte de 2 001 signes', { A: 'x'.repeat(2001) }]]) {
    answer = await app.evaluate(args => window.sondeZg.raw('fabriquer', args), ask({ valeurs: values }));
    check(`l'appel brut avec ${label} dans \`valeurs\` : GFS_REFUSE`, !answer.ok && answer.code === 'GFS_REFUSE', answer);
  }
  check('ZH n\'a reçu aucune de ces demandes refusées', (await read(live(PAGE_H)[0])).demandes.length === 2, (await read(live(PAGE_H)[0])).demandes.length);
}

check('aucun avertissement de GFS ni erreur de page', warnings.length === 0, warnings);
await lab.browser.close();
