// Calendrier+ (la VRAIE app, 0.16.0 et après : dépôt `grist-widget-calendar-plus` à 1d9e7e1 = 0.19.0) : ses réglages de vue tiennent dans GFS SANS le bouton « Enregistrer » de Grist
// (retour du porteur du 03/12 : « je ne veux pas avoir à cliquer sur Save »). Dans GFS l'app n'écrit pas `_grist_Views_section` : elle appelle `setOptions` et c'est le courtier qui écrit les clés
// que son manifeste déclare (`reglages`, contrats 7.3 point 4). Ce que la passe mesure, dans un vrai Grist (grist-static), avec la vraie app et la vraie souris :
//   1. après « Enregistrer » dans l'app (le choix de la table, de ses colonnes) : `cal_table` et `cal_mapping` sont dans la ligne de la vue, et le bouton « Enregistrer » de Grist n'apparaît pas ;
//   2. un agenda superposé (`cal_overlays`), puis sa couleur (`cal_colors`, clé déclarée depuis le 03/12) : les deux sont dans la ligne de la vue, sans avis de l'app ni refus du courtier ;
//   3. aucune clé écrite hors de celles que le manifeste déclare.
// LAB_LANG=fr|en (les gestes sont en français : la passe ne joue que le français), LAB_SCHEME=light|dark. Passe écrite d'après `docs/demandes-gfs/passe-cal-reglages.mjs` de l'app.
import { startLab } from './lab-setup.mjs';
import { say, check } from './lab-common.mjs';
import { installApp } from './lab-gestes.mjs';
import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const scheme = process.env.LAB_SCHEME || 'light';
const declared = JSON.parse(readFileSync(fileURLToPath(new URL('../manifestes/calendrier.json', import.meta.url)), 'utf8')).reglages;
const lab = await startLab({ lang: 'fr', colorScheme: scheme });
const { page } = lab;
const f = lab.frame;
const warnings = [];
page.on('console', message => { if (message.text().startsWith('GFS')) warnings.push(message.text()); });
await lab.fitPanel(undefined, 1000, 600);
await f.waitForFunction(() => document.body?.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
await lab.openModules(f);
await installApp(f, 'calendrier');
await lab.settle(f);
await f.locator('[data-open="calendrier"]').click();
const app = await lab.appFrame(/(apps\/calendrier|grist-widget-calendar-plus)\//);
await page.waitForTimeout(4000);
await f.evaluate(async () => {
  await grist.docApi.applyUserActions([['AddTable', 'Taches', [{ id: 'Tache', type: 'Text' }, { id: 'Echeance', type: 'Date' }]],
    ['AddRecord', 'Taches', null, { Tache: 'Relire', Echeance: Math.floor(Date.now() / 86400000) * 86400 }]]);
});
// La ligne de la vue de GFS : les réglages que Grist y garde (`options` › `customView` › `widgetOptions`), lus dans la table des vues, pas par le widget.
const rowOptions = () => f.evaluate(async () => {
  const sections = await grist.docApi.fetchTable('_grist_Views_section');
  return sections.options.map(text => { try { return JSON.parse(JSON.parse(text || '{}').customView || 'null')?.widgetOptions ?? null; } catch (error) { return null; } }).filter(Boolean);
});
const saveButton = () => page.locator('[class*="test-btn-save"], [class*="small-btn-save"]').count();

await app.getByRole('button', { name: 'Créer la table Événements' }).click();
await page.waitForTimeout(3000);
await app.getByRole('button', { name: 'Enregistrer', exact: true }).click();
await page.waitForTimeout(2500);
let rows = await rowOptions();
say('ligne de la vue après « Enregistrer » :', rows);
check('la table et la correspondance de ses colonnes sont dans la ligne de la vue', rows.some(row => row.cal_table === 'Evenements' && row.cal_mapping?.title === 'Titre'), rows);
check('le bouton « Enregistrer » de Grist n\'apparaît pas', (await saveButton()) === 0, await saveButton());

if (!(await app.locator('#side').isVisible())) await app.click('#app-side-toggle');
await app.click('.side-add-agenda');
await app.locator('#side-add-agenda-menu [data-id="table"]').click();
await app.locator('#app-overlay-menu [data-id="overlay-Taches"]').click();
await page.waitForTimeout(800);
await page.keyboard.press('Escape');
if (!(await app.locator('#side').isVisible())) await app.click('#app-side-toggle');
await app.locator('.side-agenda-line', { hasText: 'Taches' }).locator('.side-more').click();
await app.locator('#side-agenda-menu [data-id="color"]').click();
await app.locator('#side-agenda-color .cp-swatch[data-color="#ef4444"]').click();
await page.waitForTimeout(2000);
rows = await rowOptions();
say('ligne de la vue après la couleur :', rows);
const mine = rows.find(row => row.cal_table === 'Evenements') ?? {};
check('l\'agenda superposé est dans la ligne de la vue (`cal_overlays`)', JSON.stringify(mine.cal_overlays) === JSON.stringify(['Taches']), mine);
check('sa couleur est dans la ligne de la vue (`cal_colors`, clé déclarée par GFS)', mine.cal_colors?.['table:Taches'] === '#ef4444', mine);
check('aucune clé écrite hors de celles du manifeste (`reglages`) et des clés de GFS (`gfs.`)', Object.keys(mine).every(key => declared.includes(key) || key.startsWith('gfs.')), Object.keys(mine));
check('l\'app n\'affiche aucun avis « Enregistrer »', !(await app.locator('.app-notice').allInnerTexts()).some(text => /Enregistrer/.test(text)), await app.locator('.app-notice').allInnerTexts());
check('le bouton « Enregistrer » de Grist n\'est pas apparu non plus', (await saveButton()) === 0, await saveButton());
check('GFS ne refuse aucune clé', warnings.length === 0, warnings);
await lab.shotPanel(`calendrier-reglages-${scheme}`, 'couleur', f);
await lab.browser.close();
