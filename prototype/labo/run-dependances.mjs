// La fenêtre « Sécurité » (Réglages › Sécurité… ; l'ancienne « Dépendances ») dans un vrai Grist (grist-static), à 700 × 400, à la vraie souris et au vrai clavier (Playwright :
// événements du pointeur et du clavier du navigateur, jamais dispatchEvent). Lot 3 (18/11) : le choix de la source (« CDN | Copie figée ») d'une bibliothèque s'écrit
// dans la table `GFS_Filing` comme celui de la fiche d'une app (contrats 2.6 points 12 et 14), « Tout en copie figée » pose sa question avant d'écrire, et le
// rapport s'exporte. Ce que GFS écrit, et ce que Grist renvoie au rechargement du cadre, ne se mesure que dans un vrai Grist (CLAUDE.md).
// LAB_LANG=fr|en, LAB_SCHEME=light|dark, LAB_READONLY=1 (la vue est ouverte en lecture seule : la fenêtre se grise et n'écrit rien).
import { startLab } from './lab-setup.mjs';
import { say, check } from './lab-common.mjs';
import { setExtension, closeModules } from './lab-gestes.mjs';
import { settingsRows, openSettings } from './reglages-gestes.mjs';
import { createI18n } from '../js/i18n/i18n.js';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang); // les phrases attendues, lues dans les textes de GFS
const readonly = process.env.LAB_READONLY === '1';
const run = `dependances-${lang}-${scheme}${readonly ? '-lecture-seule' : ''}`;
const lab = await startLab({ lang, colorScheme: scheme, query: readonly ? 'readonly=true' : '' });
const { page } = lab;
const warnings = [];
// Les adresses que Publipostage+ déclare charger lui-même (« Portées par l'app ») : la fenêtre les montre, elle ne les appelle jamais.
const outside = [];
page.on('request', request => { const host = new URL(request.url()).hostname; if (/(^|\.)(esm\.sh|cdnjs\.cloudflare\.com|unpkg\.com)$/.test(host)) outside.push(host); });
page.on('console', m => { if ((m.type() === 'warning' || m.type() === 'error') && /GFS/.test(m.text())) warnings.push(m.text().slice(0, 200)); });
await lab.fitPanel(undefined, 700, 400);
let frame = lab.frame;
const shot = name => lab.shotPanel(run, name, frame);
const text = async locator => (await locator.innerText()).replace(/\s+/g, ' ').trim();
const modes = async () => ((await lab.rangement(frame)).value || {}).publipostage?.modes || {};
const MENU_ENTRY = lang === 'en' ? /^Security/ : /^Sécurité/;
const openWindow = async (tab = 'libs') => {
  await openSettings(frame);
  await settingsRows(frame).filter({ hasText: MENU_ENTRY }).click();
  await frame.locator('.dp').waitFor();
  if (tab !== 'overview') await frame.locator(`[data-fk="dep-view-tab-${tab}"]`).click();
  await page.waitForTimeout(300);
};
const closeWindow = async () => { await frame.locator('[data-fk="dep-close"]').click(); await frame.locator('.dp').waitFor({ state: 'hidden' }); };
// Les lignes de la liste « Bibliothèques », par groupe (« activated » : hors volet ; les autres dans leur volet), et le détail d'une bibliothèque.
const rows = () => frame.locator('.sc-libs > .sc-rows .sc-row');
const volet = key => frame.locator(`.sc-volet[data-group="${key}"]`);
const voletRows = key => volet(key).locator('.sc-row');
const titles = async locator => (await locator.locator('strong').allInnerTexts()).map(each => each.trim());
const rowOf = name => frame.locator('.sc-libs .sc-row', { has: frame.locator('.sc-sub', { hasText: new RegExp(`(^| )${name} `) }) });
const openLib = async name => { await rowOf(name).click(); await frame.locator('.sc-lib-view').waitFor(); return frame.locator('.sc-lib-view'); };
const backToList = async () => { await frame.locator('[data-fk="sc-back"]').click(); await frame.locator('.sc-libs').waitFor(); };
const sourceRadios = () => frame.locator('.sc-lib-view .dp-seg input[type="radio"]');
const checkedSource = async () => frame.locator('.sc-lib-view .dp-seg input:checked').evaluate(node => node.dataset.source).catch(() => null);
const switchButton = () => frame.locator('.sc-lib-view [data-fk^="sc-switch-publipostage-graphique"]');
const allButton = frame.locator('[data-fk="dep-all"]');

await frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
await page.waitForTimeout(500);
if (!readonly) {
  // L'extension « Graphique » de Publipostage+ est ajoutée par la fenêtre des apps (la table du document naît avec l'accord de la personne), comme le ferait la personne.
  await lab.openModules(frame);
  await setExtension(frame, 'ext:publipostage/graphique', true);
  await lab.settle(frame);
  await closeModules(page, frame);
} else if (await frame.locator('.mod').count()) await closeModules(page, frame);
check('rien d\'ouvert devant le réglage', (await frame.locator('.mod').count()) === 0);

// ----- L'aperçu (23/12) : les points d'abord, puis ce que les réglages font charger. La ligne du menu ne compte que ceux que la personne peut régler (planche SE-1) :
// une règle non tenue par la page d'une app se surveille, en orange, sans nombre au menu ni bouton bleu.
await openSettings(frame);
const menuLine = settingsRows(frame).filter({ hasText: MENU_ENTRY });
say('ligne du menu :', await text(menuLine));
check('la ligne « Sécurité… » n\'annonce aucun nombre : rien n\'est à régler ici', (await menuLine.locator('.menu-badge').count()) === 0 && (await frame.locator('.risk-dot').count()) === 0, await text(menuLine));
await page.keyboard.press('Escape');
await openWindow('overview');
say('aperçu :', await text(frame.locator('.sc-overview')));
check('au départ : l\'aperçu, avec le clavier sur son onglet', await frame.evaluate(() => document.activeElement.dataset.fk) === 'dep-view-tab-overview');
check('700 × 400 : la fenêtre tient dans le panneau, sans ascenseur horizontal', await frame.evaluate(() => { const box = document.querySelector('.dp').getBoundingClientRect(); const body = document.querySelector('.dp-body'); return box.right <= window.innerWidth + 1 && box.bottom <= window.innerHeight + 1 && body.scrollWidth <= body.clientWidth + 1; }));
await shot('0-apercu');
if (!readonly) {
  // Le point dit ce que le contrôle daté (bibliotheques/securite.json) a trouvé : « peut contacter n'importe quel site » ou le nombre de règles non tenues.
  check('Publipostage+ a son point, d\'après le contrôle daté', /Publipostage\+/.test(await text(frame.locator('.sc-hero')))
    && /(peut contacter n.importe quel site|can contact any website|règles? de sécurité non tenues?|failed security rules?)/.test(await text(frame.locator('.sc-hero'))), await text(frame.locator('.sc-hero')));
  check('l\'extension Graphiques et sa bibliothèque se montrent dans « Ce que vos réglages chargent »', /echarts 6\.1\.0/.test(await text(frame.locator('.sc-tiles'))), await text(frame.locator('.sc-overview')));
  check('« à surveiller », en orange, avec « rien à régler chez vous » dans le bandeau ; aucun bouton bleu : il n\'y a rien à faire ici', (await frame.locator('.sc-hero').count()) === 1 && (await frame.locator('.sc-hero.is-watch').count()) === 1
    && (await text(frame.locator('.sc-hero h3'))) === t('secw.watch', { n: await frame.locator('.sc-point').count() }) && (await text(frame.locator('.sc-hero'))).includes(t('secw.d.who.app', { app: 'Publipostage+' }))
    && (await frame.locator('.dp .btn.primary:visible').count()) === 0, await text(frame.locator('.sc-hero')));
  const dates = [];
  for (const view of ['overview', 'libs']) { await frame.locator(`[data-fk="dep-view-tab-${view}"]`).click(); dates.push(await text(frame.locator('.dp .mod-note'))); }
  await frame.locator('[data-fk="dep-view-tab-overview"]').click();
  check('une seule date dans la fenêtre, avec son âge', dates[0] === dates[1] && /\((aujourd|hier|il y a \d+ jours|today|yesterday|\d+ days ago)/.test(dates[0]), dates);
  await frame.locator('.sc-point .btn').first().click();
  await frame.locator('.sc-point-view').waitFor();
  check('le détail du point : retour à la place des onglets, le titre au clavier, deux gestes', (await frame.locator('[data-fk="sc-back"]').isVisible()) && !(await frame.locator('.sc-tabs').isVisible())
    && (await frame.locator('[data-fk="sc-save"]').count()) === 1 && (await frame.locator('[data-fk="sc-sheet"]').count()) === 1 && await frame.evaluate(() => document.activeElement.id === 'sc-point-title'));
  await frame.locator('[data-fk="sc-tech"]').click();
  check('les détails techniques : les règles, avec les mots du contrôle', (await frame.locator('.sc-fold .dp-sec-rule').count()) >= 1 && await frame.locator('.sc-fold').isVisible(), await text(frame.locator('.sc-fold')));
  await shot('0a-point');
  const report = page.waitForEvent('download', { timeout: 8000 }).catch(() => null);
  await frame.locator('[data-fk="sc-save"]').click();
  const saved = await report;
  if (saved) {
    const body = await (await import('node:fs/promises')).readFile(await saved.path(), 'utf8');
    say('signalement :', body.split('\n').slice(0, 4));
    check('le signalement est un texte : l\'app, le contrôle, les règles', /signalement-publipostage-\d{4}-\d\d-\d\d\.txt/.test(saved.suggestedFilename()) && /Publipostage\+/.test(body) && /\bS[1-9] /.test(body));
  } else say('CONSTAT : pas de téléchargement reçu depuis le cadre du widget');
  await page.keyboard.press('Escape');
  check('Échap revient à l\'aperçu (la fenêtre reste), le clavier sur « Voir »', (await frame.locator('.dp').count()) === 1 && (await frame.locator('.sc-overview').isVisible())
    && await frame.evaluate(() => /^sc-point-/.test(document.activeElement.dataset.fk || '')));
  await frame.locator('.sc-point .btn').first().click();
  await frame.locator('[data-fk="sc-sheet"]').click();
  await frame.locator('.dp').waitFor({ state: 'hidden' });
  check('« Ouvrir la fiche de l\'app » ferme la fenêtre et ouvre la fiche', (await frame.locator('.mod').count()) === 1 && /Publipostage\+/.test(await text(frame.locator('.mod'))));
  await closeModules(page, frame);
} else await closeWindow();

// ----- L'onglet « Accès » : ce que les apps peuvent sur le document, puis une carte par app ; « Accès d'une personne » ouvre l'écran des partages.
const en = lang === 'en';
await openWindow('access');
const accHead = name => frame.locator(`.sc-acc[data-app="${name}"] .sc-acc-head`);
const expanded = name => accHead(name).getAttribute('aria-expanded');
say('accès :', await text(frame.locator('.sc-access')));
check('le bandeau : toutes vos tables, jamais plus que vos droits', (en ? /read and change every table/ : /lire et modifier toutes les tables/).test(await text(frame.locator('.sc-banner'))));
check('Publipostage+ puis GFS, fermées, chacune avec ses étiquettes', (await frame.locator('.sc-acc').evaluateAll(list => list.map(node => node.dataset.app).join())) === 'publipostage,gfs'
  && (await frame.locator('.sc-acc-head[aria-expanded="false"]').count()) === 2 && (await accHead('publipostage').locator('.sc-pill').count()) >= 4, await frame.locator('.sc-acc-head').allInnerTexts());
await shot('0d-acces');
await accHead('publipostage').click();
await page.waitForTimeout(450);
check('un clic ouvre la carte : ses phrases se lisent', (await expanded('publipostage')) === 'true' && await frame.locator('.sc-acc[data-app="publipostage"] .sc-acc-lines li').first().isVisible(),
  await text(frame.locator('.sc-acc[data-app="publipostage"]')));
await accHead('gfs').focus();
await page.keyboard.press('Enter');
await page.waitForTimeout(450);
check('au clavier : une seule carte ouverte à la fois, le clavier reste sur son titre', (await expanded('gfs')) === 'true' && (await expanded('publipostage')) === 'false'
  && await accHead('gfs').evaluate(node => node === document.activeElement));
check('700 × 400 : la carte ouverte ne fait pas d\'ascenseur horizontal', await frame.evaluate(() => { const body = document.querySelector('.dp-body'); return body.scrollWidth <= body.clientWidth + 1; }));
await shot('0e-acces-ouvert');
const person = frame.locator('[data-fk="sc-person"]');
check('le pied : « Accès d\'une personne » se montre, l\'export et « Tout… » se cachent', (await person.isVisible()) && !(await frame.locator('[data-fk="dep-export"]').isVisible()) && !(await allButton.isVisible()));
say('pied :', await text(frame.locator('.dp .mod-foot')), await person.getAttribute('aria-disabled'));
if ((await person.getAttribute('aria-disabled')) === null) {
  await person.click();
  // Dans ce labo à une seule personne, Grist ne dit pas qui est propriétaire : la fenêtre des partages s'ouvre et le dit (l'onglet « Personnes » lui-même se mesure
  // dans labo/run-acces-personne.mjs, à plusieurs comptes).
  const partages = frame.locator('.mod', { hasText: en ? 'Manage sharing' : 'Gérer les partages' });
  await partages.waitFor({ timeout: 8000 }).catch(() => {});
  check('« Accès d\'une personne » ferme la fenêtre « Sécurité » et ouvre « Gérer les partages »', (await frame.locator('.dp').count()) === 0 && (await partages.count()) === 1,
    await frame.locator('.mod').allInnerTexts());
  await shot('0f-personnes');
  await page.keyboard.press('Escape');
  await page.waitForTimeout(600);
} else {
  await person.click({ force: true });
  check('grisé, il dit pourquoi', (await person.getAttribute('title')).length > 10 && (await frame.locator('.dp').count()) === 1, await person.getAttribute('title'));
  await closeWindow();
}
check('plus rien d\'ouvert', (await frame.locator('.mod').count()) === 0, await frame.locator('.mod').count());

// ----- L'onglet « Audit » : les notes de GW Audit, GFS d'abord ; une partie, un constat ; Échap rend la note.
await openWindow('audit');
const auditApps = () => frame.locator('.sc-aud-app').evaluateAll(list => list.map(node => [node.dataset.app, node.getAttribute('aria-current') === 'true', node.textContent]));
say('audit :', await text(frame.locator('.sc-audit')));
check('GFS choisi d\'abord, puis Publipostage+ (installée), puis les apps non installées', (await auditApps())[0][0] === 'gfs' && (await auditApps())[0][1] && (await auditApps())[1][0] === 'publipostage'
  && (await frame.locator('.sc-aud-group').count()) === 1, await auditApps());
check('l\'anneau, le verdict, la date et six parties', (await frame.locator('.sc-ring').count()) === 1 && (await frame.locator('.sc-aud-part').count()) === 6 && /\d{4}/.test(await text(frame.locator('.sc-aud-sum'))));
check('700 × 400 : « Audit » tient sans ascenseur horizontal, et sa note sans ascenseur du tout', await frame.evaluate(() => { const body = document.querySelector('.dp-body'); return body.scrollWidth <= body.clientWidth + 1 && body.scrollHeight <= body.clientHeight + 1; }),
  await frame.evaluate(() => { const body = document.querySelector('.dp-body'); return [body.scrollHeight, body.clientHeight]; }));
await shot('0g-audit');
await frame.locator('[data-fk="sc-aud-part-C"]').click();
await page.waitForTimeout(350);
check('une partie : ses constats, fermés, le clavier sur le retour', (await frame.locator('.sc-aud-find').count()) >= 3 && (await frame.locator('.sc-aud-find[aria-expanded="true"]').count()) === 0
  && await frame.locator('[data-fk="sc-aud-back"]').evaluate(node => node === document.activeElement));
await frame.locator('[data-fk="sc-aud-find-C-GRIST-03"]').click();
await page.waitForTimeout(450);
say('constat :', await text(frame.locator('.sc-acc.is-open')));
check('un constat se déplie avec sa phrase et l\'avis de GFS', (await frame.locator('.sc-acc.is-open .sc-aud-text p').count()) >= 2);
await shot('0h-audit-constat');
await page.keyboard.press('Escape');
await page.waitForTimeout(350);
check('Échap rend la note (la fenêtre reste), le clavier sur la partie', (await frame.locator('.dp').count()) === 1 && (await frame.locator('.sc-aud-part').count()) === 6
  && await frame.locator('[data-fk="sc-aud-part-C"]').evaluate(node => node === document.activeElement));
await frame.locator('[data-fk="sc-aud-app-form"]').click();
await page.waitForTimeout(350);
check('Form+, non installée, a aussi sa note', (await frame.locator('.sc-aud-part').count()) === 6 && (await auditApps()).some(([id, on]) => id === 'form' && on));
await page.keyboard.press('Escape');
await page.waitForTimeout(350);
check('Échap ferme depuis la note', (await frame.locator('.dp').count()) === 0);

// ----- L'onglet « Bibliothèques » : ce que les réglages font charger, puis les volets.
await openWindow();
say('titre :', await text(frame.locator('.dp-head')));
say('liste :', await text(frame.locator('.sc-libs')));
check('700 × 400 : ce que les réglages font charger est à l\'écran avec sa bibliothèque et son app', readonly ? (await rows().count()) === 0
  : (await rows().count()) === 1 && /echarts 6\.1\.0 · Publipostage\+/.test(await text(rows().first())), await text(frame.locator('.sc-libs')));
check('les volets sont là, fermés : à l\'usage, chargées par les apps, désactivées, pour aucune de vos apps', (await frame.locator('.sc-volet').count()) >= 3
  && (await frame.locator('.sc-volet.is-open').count()) === 0 && !(await voletRows('onuse').first().isVisible()), await frame.locator('.sc-volet-head').allInnerTexts());
check('700 × 400 : la liste tient dans le panneau, sans ascenseur horizontal', await frame.evaluate(() => { const body = document.querySelector('.dp-body'); return body.scrollWidth <= body.clientWidth + 1; }));
await shot('0-bibliotheques');
await volet('onuse').locator('.sc-volet-head').click();
await page.waitForTimeout(500);
const onUse = await titles(voletRows('onuse'));
check('« Chargées à l\'usage » s\'ouvre : Export PDF, Word, QR… avec leur bibliothèque', onUse.length >= 7 && await voletRows('onuse').first().isVisible()
  && (await frame.locator('[data-fk="sc-volet-onuse"]').getAttribute('aria-expanded')) === 'true', onUse);
await shot('0-volet-usage');
await volet('onuse').locator('.sc-volet-head').click();
await page.waitForTimeout(500);
check('il se referme, ses lignes ne sont plus au clavier', !(await voletRows('onuse').first().isVisible()));
const before = await lab.rangement(frame);
// ----- Ce que les apps chargent elles-mêmes (demande du 18/11) : ce que Publipostage+ déclare, lu du manifeste que GFS tient pour lui.
await volet('own').locator('.sc-volet-head').click();
await page.waitForTimeout(500);
const carriedNames = await titles(voletRows('own'));
check('« Que les apps chargent elles-mêmes » : les cinq que Publipostage+ déclare et que GFS ne sert pas, l\'API de Grist et TipTap dedans', carriedNames.length === 5
  && carriedNames.includes('API de Grist') && carriedNames.includes('TipTap'), carriedNames);
check('le volet dit que l\'app déclare et que GFS ne vérifie rien', /GFS/.test(await text(volet('own').locator('.sc-volet-note'))) && (await volet('own').locator('a').count()) === 0, await text(volet('own').locator('.sc-volet-note')));
const bodyScroll = () => frame.evaluate(() => document.querySelector('.dp-body').scrollTop);
await frame.locator('.sc-row', { has: frame.locator('strong', { hasText: /^TipTap$/ }) }).scrollIntoViewIfNeeded();
const listScroll = await bodyScroll();
await frame.locator('.sc-row', { has: frame.locator('strong', { hasText: /^TipTap$/ }) }).click();
const own = frame.locator('.sc-lib-view');
await own.waitFor();
check('le détail commence en haut, même quand la liste était descendue', listScroll > 0 && (await bodyScroll()) === 0, [listScroll, await bodyScroll()]);
check('le détail de TipTap : version, adresse, ce qu\'il contient, et ce que GFS en a retrouvé', /3\.31\.3/.test(await text(own)) && /https:\/\/esm\.sh\//.test(await text(own)) && /ProseMirror/.test(await text(own))
  && /linkifyjs/.test(await text(own)) && /ce que gfs en a retrouvé|what gfs found/i.test(await text(own)), await text(own));
await shot('0b-portees-detail');
await backToList();
check('au retour, la liste est où on l\'avait laissée', Math.abs((await bodyScroll()) - listScroll) <= 2, [listScroll, await bodyScroll()]);
check('au retour, le volet est resté ouvert et le clavier est sur la ligne', (await volet('own').evaluate(node => node.classList.contains('is-open'))) && await frame.evaluate(() => /portee\|tiptap/.test(document.activeElement.dataset.fk || '')));
await volet('own').locator('.sc-volet-head').click();
await page.waitForTimeout(400);
check('l\'ouvrir n\'écrit rien : la table GFS_Filing n\'est pas créée par la fenêtre', readonly ? before.table === false : (before.value.publipostage?.modes === undefined), before.value);
// ----- La recherche et « En retard ».
const search = frame.locator('[data-fk="dep-search"]');
await search.fill('pdf export');
check('la recherche prend les mots dans n\'importe quel ordre, ouvre les volets qui en ont', (await frame.locator('.sc-volet.is-open').count()) >= 1 && /pdfmake/.test(await text(frame.locator('.sc-libs'))), await text(frame.locator('.sc-libs')));
await search.fill('zzz aucune');
check('rien ne correspond : la liste le dit', /ne correspond|matches/.test(await text(frame.locator('.sc-libs'))), await text(frame.locator('.sc-libs')));
await search.fill('');
await frame.locator('[data-fk="dep-filter-late"]').click();
await page.waitForTimeout(350);
check('« En retard » : seules les lignes avec une version plus récente ou une faille, chacune le dit', (await frame.locator('.sc-libs .sc-row').count()) > 0
  && (await frame.locator('.sc-libs .sc-row:visible').evaluateAll(list => list.every(node => ['newer', 'flaw'].includes(node.dataset.state) || node.closest('[data-group="off"], [data-group="none"]')))) );
await shot('0c-en-retard');
await frame.locator('[data-fk="dep-filter-all"]').click();
await page.waitForTimeout(350);
// ----- « Toutes les vérifications » (choix du porteur du 18/11) : le contrôle daté (bibliotheques/securite.json) lu par le vrai cadre de GFS dans un vrai Grist ; la vue montre chaque app règle par règle,
// n'appelle aucune adresse (le fichier est celui de GFS) et n'écrit rien.
const requestsBefore = outside.length;
await frame.locator('[data-fk="dep-view-tab-overview"]').click();
await frame.locator('[data-fk="dep-view-security"]').click();
await frame.locator('.dp-sec-app').first().waitFor();
const secApps = await frame.locator('.dp-sec-app h3').allInnerTexts();
say('apps contrôlées :', secApps);
check('les vérifications : la liste s\'efface, les apps se montrent (installée d\'abord)', secApps[0] === 'Publipostage+' && secApps.length >= 2 && !(await frame.locator('.sc-libs').isVisible())
  && !(await frame.locator('.dp-bar').isVisible()));
const ppSec = frame.locator('.dp-sec-app[data-app="publipostage"]');
check('Publipostage+ : neuf règles, une pastille d\'état en mot, l\'origine du jugement', (await ppSec.locator('.dp-sec-rule').count()) === 9 && (await ppSec.locator('.dp-sec-rule > .dp-chip').first().innerText()).trim().length > 0
  && (await ppSec.locator('.dp-sec-source').count()) === 9, await text(ppSec.locator('.dp-sec-line')));
check('la vue dit la date du contrôle et ce que GFS ne voit pas', /2026/.test(await text(frame.locator('.dp-sec-intro'))) && (await frame.locator('[data-fk="dep-sec-limits"]').count()) === 1);
await frame.locator('[data-fk="dep-sec-limits"]').click();
check('« Ce que ce tableau ne voit pas » s\'ouvre', (await frame.locator('.dp-sec-limits li').count()) === 4 && await frame.locator('.dp-sec-limits').isVisible());
await shot('0d-securite');
await frame.locator('[data-fk="dep-sec-limits"]').click();
check('les vérifications n\'écrivent rien et n\'appellent aucune adresse', outside.length === requestsBefore && (await lab.rangement(frame)).table === before.table, outside);
await frame.locator('[data-fk="sc-back"]').click();
await frame.locator('[data-fk="dep-view-tab-libs"]').click();
await frame.locator('.sc-libs').waitFor();
check('de retour sur « Bibliothèques » : la liste et sa barre', await frame.locator('.sc-libs').isVisible() && await frame.locator('.dp-bar').isVisible() && !(await frame.locator('.dp-sec').isVisible()));
if (readonly) {
  await volet('off').locator('.sc-volet-head').click();
  await page.waitForTimeout(500);
}
const echarts = await openLib('echarts');
await shot('1-detail');
say('détail :', await text(echarts));
check('le détail : la fonction, la bibliothèque et l\'app, le retour à la place des onglets', /Graphique|Chart/.test(await text(echarts.locator('h3'))) && /echarts 6\.1\.0/.test(await text(echarts.locator('.sc-lib-head')))
  && (await frame.locator('[data-fk="sc-back"]').isVisible()));
await frame.locator('[data-fk="sc-audit"]').click();
check('« Licence et vérification de la copie » : la licence, les fichiers, l\'intégrité', /Apache-2\.0/.test(await text(echarts)) && /sha384-/.test(await text(echarts)) && (await frame.locator('[data-fk^="dep-verify-"]').count()) === 1, await text(echarts));
await frame.locator('[data-fk^="dep-verify-"]').click();
await frame.waitForFunction(() => /intacte|intact/i.test(document.querySelector('.dp-integrity')?.textContent || ''), null, { timeout: 15000 }).catch(() => {});
check('« Vérifier la copie » : la copie est intacte', /intacte|intact/i.test(await text(frame.locator('.dp-integrity'))), await text(frame.locator('.dp-integrity')));
await shot('1b-audit');

if (readonly) {
  check('lecture seule : les choix de la source sont grisés', (await frame.locator('.sc-lib-view .dp-seg input:not(:disabled)').count()) === 0 && (await sourceRadios().count()) === 2);
  if (await switchButton().count()) {
    check('lecture seule : l\'interrupteur est grisé', (await switchButton().getAttribute('aria-disabled')) === 'true');
    await switchButton().click({ force: true });
    check('lecture seule : un clic dit pourquoi', /lecture|read-only|read only/i.test(await text(frame.locator('.dp .mod-note'))), await text(frame.locator('.dp .mod-note')));
  }
  await backToList();
  check('lecture seule : « Tout… » est grisé', (await allButton.getAttribute('aria-disabled')) === 'true');
  await allButton.click({ force: true }); // Playwright tient aria-disabled pour « pas actif » : la vraie souris clique quand même
  await page.waitForTimeout(300);
  say('note :', await text(frame.locator('.dp .mod-note')));
  check('lecture seule : un clic sur « Tout… » dit pourquoi et ne demande rien', (await frame.locator('.ask').count()) === 0
    && /lecture|read-only|read only/i.test(await text(frame.locator('.dp .mod-note'))));
  check('lecture seule : rien n\'est écrit', (await lab.rangement(frame)).table === false);
  await shot('2-lecture-seule');
  await lab.browser.close();
  say('avertissements GFS :', warnings);
  process.exit(process.exitCode || 0);
}

check('en ligne au départ (le défaut ne s\'écrit pas)', (await checkedSource()) === 'cdn' && Object.keys(await modes()).length === 0, await modes());
check('les deux choix sont offerts', (await frame.locator('.sc-lib-view .dp-seg input:not(:disabled)').count()) === 2);

// ----- Un choix : « Figée » pour la bibliothèque, écrit tout de suite dans la table du document.
await frame.locator('.sc-lib-view .dp-seg label', { hasText: /Figée|Frozen/ }).click();
await lab.settle(frame);
await page.waitForTimeout(400);
check('« Figée » écrit le mode de l\'extension Graphique dans le document', (await modes()).graphique === 'vendorise', await modes());
check('la fenêtre l\'affiche', (await checkedSource()) === 'vendorise');
check('le clavier est resté sur le choix', await frame.evaluate(() => /^dep-src-echarts@/.test(document.activeElement.dataset.fk || '')), await frame.evaluate(() => document.activeElement.dataset.fk));
await shot('3-copie-figee-choisie');

// ----- Désactiver la fonction depuis le détail, puis « Annuler ».
const listed = async () => ((await lab.rangement(frame)).value.publipostage?.extensions || []);
await switchButton().click();
await lab.settle(frame);
await page.waitForTimeout(400);
check('« Désactiver « Graphiques » » retire l\'extension du document ; le bouton propose de l\'activer, « Annuler » est là', !(await listed()).includes('graphique')
  && /Activer|Turn on/.test(await text(switchButton())) && (await frame.locator('[data-fk="sc-undo"]').isVisible()), [await listed(), await text(frame.locator('.sc-lib-view')), await text(frame.locator('.dp .mod-note'))]);
check('le détail dit que rien n\'est chargé', /rien n.est chargé|nothing is loaded/i.test(await text(frame.locator('.sc-lib-view'))), await text(frame.locator('.sc-lib-view')));
await shot('3b-desactivee');
await frame.locator('[data-fk="sc-undo"]').click();
await lab.settle(frame);
await page.waitForTimeout(400);
check('« Annuler » remet l\'extension avec son choix de source', (await listed()).includes('graphique') && (await modes()).graphique === 'vendorise'
  && /Désactiver|Turn off/.test(await text(switchButton())), [await listed(), await modes()]);

// ----- Le cadre de GFS est rechargé : le choix revient de la table.
const saved = await lab.rangement(frame);
await frame.evaluate(() => location.reload());
await page.waitForTimeout(1000);
frame = await lab.gfsFrame(/access=full/);
await lab.gfsReady(frame);
await frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
await openWindow();
await openLib('echarts');
check('rechargé : le choix « Figée » est revenu de la table', (await checkedSource()) === 'vendorise');
check('rechargé : rien n\'a été récrit', JSON.stringify(await lab.rangement(frame)) === JSON.stringify(saved));
await backToList();

// ----- « Tout… » : la question dit ce qui change ; Échap n'écrit rien ; l'accord écrit une fois par app. La fonction native « Éditeur » de Publipostage+ a sa copie dans l'app :
// aucune bibliothèque de GFS, mais « tout en copie figée » la prend (la fiche de l'app la propose aussi).
const label = () => text(allButton);
// L'extension Graphique et chaque fonction propre à Publipostage+ (GFS a désormais une copie de toutes leurs bibliothèques).
const allCopy = written => Object.values(written).every(mode => mode === 'vendorise') && written.graphique === 'vendorise' && written['natif:editeur'] === 'vendorise';
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
say('bouton :', await label());
check('une fonction reste en CDN (l\'éditeur) : le bouton propose « Tout en copie figée »', /copie figée|frozen copy/i.test(await label()), await label());
await allButton.click();
await frame.locator('.ask').waitFor();
say('question :', await text(frame.locator('.ask')));
check('la question nomme l\'app et la seule fonction qui change', /Publipostage\+ : Éditeur|Publipostage\+ : Editor/.test(await text(frame.locator('.ask'))) && !/Graphi/.test(await text(frame.locator('.ask'))));
check('le clavier est sur « Annuler » (le geste sûr d\'abord)', await frame.evaluate(() => document.activeElement && document.activeElement.dataset.fk === 'ask-no'));
check('la fenêtre « Sécurité » est inerte derrière la question', await frame.evaluate(() => document.querySelector('.dp').closest('.mod-scrim').inert === true));
await shot('4-question-tout-en-copie');
await page.keyboard.press('Escape');
await page.waitForTimeout(400);
check('Échap refuse : la question est partie, la fenêtre reste, rien n\'est écrit', (await frame.locator('.ask').count()) === 0
  && (await frame.locator('.dp').count()) === 1 && same(await modes(), { graphique: 'vendorise' }), await modes());
check('la fenêtre « Sécurité » n\'est plus inerte, le clavier a le bouton', await frame.evaluate(() => !document.querySelector('.dp').closest('.mod-scrim').inert
  && document.activeElement && document.activeElement.dataset.fk === 'dep-all'));
await allButton.click();
await frame.locator('.ask').waitFor();
await frame.locator('[data-fk="ask-yes"]').click();
await lab.settle(frame);
await page.waitForTimeout(400);
check('« Tout en copie figée » : l\'extension et les fonctions natives sont en copie figée', allCopy(await modes()), await modes());
check('un seul geste, une seule écriture : les lignes réservées sont les deux de toujours', (await lab.rangement(frame)).rows === saved.rows, (await lab.rangement(frame)).rows);
say('note :', await text(frame.locator('.dp .mod-note')));
check('le bouton propose maintenant « Tout en ligne »', /en ligne|all online/i.test(await label()), await label());
await shot('5-tout-en-copie-figee');
await allButton.click();
await frame.locator('.ask').waitFor();
say('question :', await text(frame.locator('.ask')));
await frame.locator('[data-fk="ask-yes"]').click();
await lab.settle(frame);
await page.waitForTimeout(400);
check('« Tout en ligne » : tout revient au défaut, qui ne s\'écrit pas', Object.keys(await modes()).length === 0, await modes());
await allButton.click();
await frame.locator('.ask').waitFor();
await frame.locator('[data-fk="ask-yes"]').click();
await lab.settle(frame);
await page.waitForTimeout(400);
check('« Tout en copie figée » une seconde fois : tout y est de nouveau', allCopy(await modes()), await modes());

// ----- L'export : un fichier téléchargé, lisible, au bon format.
await frame.locator('[data-fk="dep-export"]').click();
await frame.locator('[data-fk="dep-export-cdx"]').waitFor();
await shot('6-export');
const downloaded = page.waitForEvent('download', { timeout: 8000 }).catch(() => null);
await frame.locator('[data-fk="dep-export-cdx"]').click();
const file = await downloaded;
if (file) {
  const body = JSON.parse(await (await import('node:fs/promises')).readFile(await file.path(), 'utf8'));
  say('fichier :', file.suggestedFilename());
  check('le fichier CycloneDX 1.5 est téléchargé', /^gfs-dependances-\d{4}-\d\d-\d\d\.cdx\.json$/.test(file.suggestedFilename())
    && body.bomFormat === 'CycloneDX' && body.specVersion === '1.5' && body.components.length >= 10, Object.keys(body));
} else say('CONSTAT : pas de téléchargement reçu depuis le cadre du widget (le cadre de Grist le refuse ?) — voir la note de la fenêtre :', await text(frame.locator('.dp .mod-note')));
check('la fenêtre dit le nom du rapport (ou l\'échec)', /gfs-dependances|rapport|report/i.test(await text(frame.locator('.dp .mod-note'))), await text(frame.locator('.dp .mod-note')));
check('la fenêtre n\'a appelé aucune adresse que les apps déclarent (esm.sh, cdnjs, unpkg)', outside.length === 0, outside);
await closeWindow();
await lab.browser.close();
say('avertissements GFS :', warnings);
