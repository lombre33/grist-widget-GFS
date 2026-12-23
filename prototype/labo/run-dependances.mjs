// La fenêtre « Sécurité » (Réglages › Sécurité… ; l'ancienne « Dépendances ») dans un vrai Grist (grist-static), à 700 × 400, à la vraie souris et au vrai clavier (Playwright :
// événements du pointeur et du clavier du navigateur, jamais dispatchEvent). Lot 3 (18/11) : le choix de la source (« CDN | Copie figée ») d'une bibliothèque s'écrit
// dans la table `GFS_Filing` comme celui de la fiche d'une app (contrats 2.6 points 12 et 14), « Tout en copie figée » pose sa question avant d'écrire, et le
// rapport s'exporte. Ce que GFS écrit, et ce que Grist renvoie au rechargement du cadre, ne se mesure que dans un vrai Grist (CLAUDE.md).
// LAB_LANG=fr|en, LAB_SCHEME=light|dark, LAB_READONLY=1 (la vue est ouverte en lecture seule : la fenêtre se grise et n'écrit rien).
import { startLab } from './lab-setup.mjs';
import { say, check } from './lab-common.mjs';
import { setExtension, closeModules } from './lab-gestes.mjs';
import { settingsRows, openSettings } from './reglages-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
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
// Les lignes que GFS sert, sans celles que l'app déclare (« Portées par l'app » : docx s'y trouve aussi, déclaré par Publipostage+).
const GFS_NAMES = '.dp-group > .dp-list .dp-name';
const rowOf = name => frame.locator('.dp-group > .dp-list > .dp-item', { has: frame.locator('.dp-name', { hasText: new RegExp(`^${name}$`) }) });
const openRow = async name => { const item = rowOf(name); if (!(await item.evaluate(node => node.classList.contains('is-open')))) await item.locator('.dp-row').click(); return item; };
const sourceRadios = item => item.locator('.dp-seg input[type="radio"]');
const checkedSource = async item => item.locator('.dp-seg input:checked').evaluate(node => node.dataset.source).catch(() => null);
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

// ----- L'aperçu (23/12) : le point à régler d'abord, puis ce que les réglages font charger. La ligne du menu dit combien.
await openSettings(frame);
const menuLine = settingsRows(frame).filter({ hasText: MENU_ENTRY });
say('ligne du menu :', await text(menuLine));
check('la ligne « Sécurité… » annonce les points à régler', (await menuLine.locator('.menu-badge').count()) === (readonly ? 0 : 1), await text(menuLine));
await page.keyboard.press('Escape');
await openWindow('overview');
say('aperçu :', await text(frame.locator('.sc-overview')));
check('au départ : l\'aperçu, avec le clavier sur son onglet', await frame.evaluate(() => document.activeElement.dataset.fk) === 'dep-view-tab-overview');
check('700 × 400 : la fenêtre tient dans le panneau, sans ascenseur horizontal', await frame.evaluate(() => { const box = document.querySelector('.dp').getBoundingClientRect(); const body = document.querySelector('.dp-body'); return box.right <= window.innerWidth + 1 && box.bottom <= window.innerHeight + 1 && body.scrollWidth <= body.clientWidth + 1; }));
await shot('0-apercu');
if (!readonly) {
  check('Publipostage+ a son point « peut contacter n\'importe quel site »', /(peut contacter n.importe quel site|can contact any website)/.test(await text(frame.locator('.sc-hero'))), await text(frame.locator('.sc-hero')));
  check('l\'extension Graphiques et sa bibliothèque se montrent dans « Ce que vos réglages chargent »', /echarts 6\.1\.0/.test(await text(frame.locator('.sc-tiles'))), await text(frame.locator('.sc-overview')));
  check('un seul bouton bleu', (await frame.locator('.dp .btn.primary:visible').count()) === 1);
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
    check('le signalement est un texte : l\'app, le contrôle, les règles', /signalement-publipostage-\d{4}-\d\d-\d\d\.txt/.test(saved.suggestedFilename()) && /Publipostage\+/.test(body) && /S2 /.test(body));
  } else say('CONSTAT : pas de téléchargement reçu depuis le cadre du widget');
  await page.keyboard.press('Escape');
  check('Échap revient à l\'aperçu (la fenêtre reste), le clavier sur « Voir »', (await frame.locator('.dp').count()) === 1 && (await frame.locator('.sc-overview').isVisible())
    && await frame.evaluate(() => /^sc-point-/.test(document.activeElement.dataset.fk || '')));
  await frame.locator('.sc-point .btn').first().click();
  await frame.locator('[data-fk="sc-sheet"]').click();
  await frame.locator('.dp').waitFor({ state: 'hidden' });
  check('« Ouvrir la fiche de l\'app » ferme la fenêtre et ouvre la fiche', (await frame.locator('.mod').count()) === 1 && /Publipostage\+/.test(await text(frame.locator('.mod'))));
  await closeModules(page, frame);
}

// ----- La fenêtre : une ligne par bibliothèque, l'audit et le choix de la source dans le détail.
await openWindow();
say('titre :', await text(frame.locator('.dp-head')));
// Demande du 18/11 : rangées par app ; au départ seules les apps installées (Publipostage+) sont montrées, les autres bibliothèques sont dans un panneau refermé.
const names = await frame.locator(GFS_NAMES).allInnerTexts();
check('au départ : seule l\'app installée est montrée, avec ses bibliothèques (echarts, pdfmake…)', (await frame.locator('.dp-group-head h3').allInnerTexts()).join() === 'Publipostage+'
  && names.length >= 8 && names.some(name => /echarts/.test(name)) && names.some(name => /pdfmake/.test(name)) && !names.some(name => /plotly/.test(name)), names);
const panel = frame.locator('[data-fk="dep-more"]');
check('le panneau refermé propose les apps non installées et les bibliothèques sans app', (await panel.getAttribute('aria-expanded')) === 'false', await text(panel));
await panel.click();
await page.waitForTimeout(200);
const everything = await frame.locator(GFS_NAMES).allInnerTexts();
check('le panneau ouvert montre aussi docx, exceljs, pdfmake… sous « Aucune app » (au moins seize bibliothèques en tout)', everything.length >= 16 && everything.includes('docx')
  && (await frame.locator('.dp-more .dp-group-head h3').allInnerTexts()).length >= 1 && (await frame.evaluate(() => document.activeElement.dataset.fk)) === 'dep-more', everything);
await shot('0-panneau-ouvert');
await panel.click();
await page.waitForTimeout(200);
check('le panneau se referme', (await panel.getAttribute('aria-expanded')) === 'false' && (await frame.locator(GFS_NAMES).count()) === names.length);
const before = await lab.rangement(frame);
// ----- « Portées par l'app » (demande du 18/11) : ce que Publipostage+ déclare charger lui-même, lu du manifeste que GFS tient pour lui.
const carried = frame.locator('.dp-carried[aria-labelledby="dp-c-publipostage"]');
const carriedNames = await carried.locator('.dp-name').allInnerTexts();
check('« Portées par l\'app » : ce que Publipostage+ déclare charger lui-même (cinq : les autres sont servies par GFS), l\'API de Grist et TipTap au démarrage', carriedNames.length === 5
  && carriedNames.slice(0, 2).join() === 'API de Grist,TipTap' && (await carried.locator('.dp-chip').first().innerText()).length > 0, carriedNames);
check('le bloc dit que l\'app déclare et que GFS ne vérifie rien', /GFS/.test(await text(carried.locator('.dp-carried-note'))) && (await carried.locator('a').count()) === 0, await text(carried.locator('.dp-carried-note')));
await carried.locator('[data-fk="dep-publipostage|portee|tiptap"]').click();
const tipDetail = carried.locator('.dp-item', { has: frame.locator('.dp-name', { hasText: /^TipTap$/ }) }).locator('.dp-detail');
await tipDetail.waitFor();
check('le détail de TipTap : version, adresse, ce qu\'il contient', /3\.31\.3/.test(await text(tipDetail)) && /https:\/\/esm\.sh\//.test(await text(tipDetail)) && /ProseMirror/.test(await text(tipDetail))
  && /linkifyjs/.test(await text(tipDetail)), await text(tipDetail));
await shot('0b-portees-detail');
await carried.locator('[data-fk="dep-publipostage|portee|tiptap"]').click();
check('l\'ouvrir n\'écrit rien : la table GFS_Filing n\'est pas créée par la fenêtre', readonly ? before.table === false : (before.value.publipostage?.modes === undefined), before.value);
// ----- « Sécurité » (choix du porteur du 18/11) : le contrôle daté (bibliotheques/securite.json) lu par le vrai cadre de GFS dans un vrai Grist ; la vue montre chaque app règle par règle,
// n'appelle aucune adresse (le fichier est celui de GFS) et n'écrit rien.
const requestsBefore = outside.length;
await carried.locator('[data-fk="dep-publipostage|portee|tiptap"]').click();
await tipDetail.waitFor();
check('le détail de TipTap dit ce que GFS en a retrouvé (avec le contrôle de sécurité)', /ce que gfs en a retrouvé|what gfs found/i.test(await text(tipDetail)), await text(tipDetail));
await carried.locator('[data-fk="dep-publipostage|portee|tiptap"]').click();
await frame.locator('[data-fk="dep-view-tab-overview"]').click();
await frame.locator('[data-fk="dep-view-security"]').click();
await frame.locator('.dp-sec-app').first().waitFor();
const secApps = await frame.locator('.dp-sec-app h3').allInnerTexts();
say('apps contrôlées :', secApps);
check('la vue « Sécurité » : la liste s\'efface, les apps se montrent (installée d\'abord)', secApps[0] === 'Publipostage+' && secApps.length >= 2 && !(await frame.locator('.dp-list').first().isVisible())
  && !(await frame.locator('.dp-bar').isVisible()));
const ppSec = frame.locator('.dp-sec-app[data-app="publipostage"]');
check('Publipostage+ : neuf règles, une pastille d\'état en mot, l\'origine du jugement', (await ppSec.locator('.dp-sec-rule').count()) === 9 && (await ppSec.locator('.dp-sec-rule > .dp-chip').first().innerText()).trim().length > 0
  && (await ppSec.locator('.dp-sec-source').count()) === 9, await text(ppSec.locator('.dp-sec-line')));
check('la vue dit la date du contrôle et ce que GFS ne voit pas', /2026/.test(await text(frame.locator('.dp-sec-intro'))) && (await frame.locator('[data-fk="dep-sec-limits"]').count()) === 1);
await frame.locator('[data-fk="dep-sec-limits"]').click();
check('« Ce que ce tableau ne voit pas » s\'ouvre', (await frame.locator('.dp-sec-limits li').count()) === 4 && await frame.locator('.dp-sec-limits').isVisible());
await shot('0c-securite');
await frame.locator('[data-fk="dep-sec-limits"]').click();
check('la vue « Sécurité » n\'écrit rien et n\'appelle aucune adresse', outside.length === requestsBefore && (await lab.rangement(frame)).table === before.table, outside);
await frame.locator('[data-fk="sc-back"]').click();
await frame.locator('[data-fk="dep-view-tab-libs"]').click();
await frame.locator('.dp-bar').waitFor();
check('de retour sur « Bibliothèques » : la liste et sa barre', await frame.locator('.dp-list').first().isVisible() && !(await frame.locator('.dp-sec').isVisible()));
const echarts = await openRow('echarts');
await shot('1-ligne-ouverte');
say('source :', await text(echarts.locator('.dp-seg').locator('xpath=..')));

if (readonly) {
  check('lecture seule : tous les choix de la source sont grisés', (await echarts.locator('.dp-seg input:not(:disabled)').count()) === 0
    && (await sourceRadios(echarts).count()) === 2);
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

check('CDN au départ (le défaut ne s\'écrit pas)', (await checkedSource(echarts)) === 'cdn' && Object.keys(await modes()).length === 0, await modes());
check('les deux choix sont offerts', (await echarts.locator('.dp-seg input:not(:disabled)').count()) === 2);

// ----- Un choix : « Copie figée » pour la bibliothèque, écrit tout de suite dans la table du document.
await echarts.locator('.dp-seg label', { hasText: /Copie figée|Frozen copy/ }).click();
await lab.settle(frame);
await page.waitForTimeout(400);
check('« Copie figée » écrit le mode de l\'extension Graphique dans le document', (await modes()).graphique === 'vendorise', await modes());
check('la fenêtre l\'affiche (état de la ligne relu)', (await checkedSource(rowOf('echarts'))) === 'vendorise' && (await rowOf('echarts').locator('.dp-tag.is-on').count()) === 1);
check('le clavier est resté sur le choix de la ligne', await frame.evaluate(() => /^dep-src-publipostage\|echarts@/.test(document.activeElement.dataset.fk || '')));
say('état :', await text(rowOf('echarts').locator('.dp-detail [role="status"]').first()));
await shot('3-copie-figee-choisie');

// ----- Le cadre de GFS est rechargé : le choix revient de la table.
const saved = await lab.rangement(frame);
await frame.evaluate(() => location.reload());
await page.waitForTimeout(1000);
frame = await lab.gfsFrame(/access=full/);
await lab.gfsReady(frame);
await frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
await openWindow();
check('rechargé : le choix « Copie figée » est revenu de la table', (await checkedSource(await openRow('echarts'))) === 'vendorise');
check('rechargé : rien n\'a été récrit', JSON.stringify(await lab.rangement(frame)) === JSON.stringify(saved));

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
check('le bouton propose maintenant « Tout en CDN »', /CDN/.test(await label()), await label());
await shot('5-tout-en-copie-figee');
await allButton.click();
await frame.locator('.ask').waitFor();
say('question :', await text(frame.locator('.ask')));
await frame.locator('[data-fk="ask-yes"]').click();
await lab.settle(frame);
await page.waitForTimeout(400);
check('« Tout en CDN » : tout revient au défaut, qui ne s\'écrit pas', Object.keys(await modes()).length === 0, await modes());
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
