// Le retour au dernier écran quand Calendrier+ est réglée (retour du porteur, 23/12 : « Calendar+ semble monopoliser les écrans de retour à chaque fois » ; contrats 5.2, point 3 ; cahier 6.2,
// point 6), dans un vrai Grist (grist-static), avec la vraie Calendrier+ et la vraie Form+, à la vraie souris. Calendrier+ écrit `cal_table` et `cal_mapping` dans les réglages de la vue
// (contrats 7.3) : une fois réglée, ces réglages disent à l'arrivée « ouvrir Calendrier+ ». Le souvenir d'une app ouverte sans fichier (la fenêtre des apps, « Nouveau » pas encore écrit)
// ne disait pas laquelle : la reprise n'avait rien à rouvrir et l'arrivée par les réglages ouvrait Calendrier+, quelle que soit l'app qu'on avait quittée. Mesuré :
//   1. Calendrier+ réglée : ses réglages sont dans la vue ;
//   2. Form+ ouverte par la fenêtre des apps, la page rechargée : c'est Form+ qui revient (pas Calendrier+), l'explorateur fermé ;
//   3. Calendrier+ ouverte par la fenêtre des apps, la page rechargée : Calendrier+ revient ;
//   4. l'explorateur devant (bouton « Fichiers »), la page rechargée : l'explorateur revient, au même endroit ;
//   5. un onglet neuf (rien dans le souvenir de l'onglet) suit les réglages de la vue : Calendrier+ (l'aller-retour sans perte, contrats 7.4 point 7, ne change pas) ;
//   6. un souvenir d'avant le 23/12 (« app » sans le nom de l'app) : l'arrivée est celle d'avant (les réglages de la vue) ;
//   7. la console de GFS muette (hors les deux refus connus de Calendrier+).
// LAB_LANG=fr (les gestes sont en français), LAB_SCHEME=light|dark.
import { startLab } from './lab-setup.mjs';
import { say, check } from './lab-common.mjs';
import { installApp, forgetTabMemory, collectWarnings } from './lab-gestes.mjs';

const scheme = process.env.LAB_SCHEME || 'light';
// Le labo seul : le contrôleur de GFS est posé sur `window` pour lire où il en est (le dépôt n'est pas touché).
const EXPOSE = { fichier: 'gfs.js', de: 'controller.start().catch(', vers: 'window.__gfs = controller;\ncontroller.start().catch(' };
const lab = await startLab({ lang: 'fr', colorScheme: scheme, patches: [EXPOSE] });
const { page } = lab;
let f = lab.frame;
const warnings = collectWarnings(page);
await lab.fitPanel(undefined, 1000, 600);
await f.waitForFunction(() => document.body?.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});

const where = frame => frame.evaluate(() => ({ explorer: window.__gfs.explorer.isOpen, session: window.__gfs.session ? window.__gfs.session.id : null,
  memory: Object.entries(sessionStorage).filter(([key]) => key.startsWith('gfs.rouvrir.')).map(([, value]) => JSON.parse(value))[0] || null }));
const reload = async () => {
  await f.evaluate(() => location.reload());
  await page.waitForTimeout(1000);
  f = await lab.gfsFrame(/access=full/);
  await lab.gfsReady(f);
  await page.waitForTimeout(3500);
  return where(f);
};
const viewKeys = () => f.evaluate(async () => {
  const sections = await grist.docApi.fetchTable('_grist_Views_section');
  return sections.options.flatMap(text => { try { return Object.keys(JSON.parse(JSON.parse(text || '{}').customView || 'null')?.widgetOptions ?? {}); } catch { return []; } });
});
const openFromApps = async id => { await lab.openModules(f); await f.locator(`[data-open="${id}"]`).click(); await page.waitForTimeout(4500); };
const framesOf = re => page.frames().filter(each => re.test(each.url()) && !each.isDetached()).length;
const CALENDAR = /(apps\/calendrier|grist-widget-calendar-plus)\//;
const FORM = /(apps\/form|FormPlus)\//;

await lab.openModules(f);
await installApp(f, 'calendrier');
await lab.settle(f);
await installApp(f, 'form');
await lab.settle(f);

// 1. Calendrier+ réglée
await f.locator('[data-open="calendrier"]').click();
const app = await lab.appFrame(CALENDAR);
await page.waitForTimeout(4000);
await app.getByRole('button', { name: 'Créer la table Événements' }).click();
await page.waitForTimeout(3000);
await app.getByRole('button', { name: 'Enregistrer', exact: true }).click();
await page.waitForTimeout(2500);
const keys = await viewKeys();
check('1. Calendrier+ réglée : `cal_table` et `cal_mapping` sont dans les réglages de la vue', keys.includes('cal_table') && keys.includes('cal_mapping'), keys);
let now = await where(f);
check('1. le souvenir dit « app » et son nom : Calendrier+', now.memory?.lieu === 'app' && now.memory?.app === 'calendrier', now.memory);

// 2. Form+ par la fenêtre des apps, puis la page rechargée
await f.locator('#floater-files').click();
await page.waitForTimeout(1000);
await openFromApps('form');
now = await where(f);
check('2. Form+ est l\'app ouverte, sans fichier', now.session === 'form' && now.memory?.lieu === 'app' && now.memory?.app === 'form', now);
now = await reload();
check('2. rechargée : Form+ revient, pas Calendrier+', now.session === 'form' && !now.explorer, now);
check('2. le cadre de Form+ est là, celui de Calendrier+ n\'y est pas', framesOf(FORM) > 0 && framesOf(CALENDAR) === 0, { form: framesOf(FORM), calendar: framesOf(CALENDAR) });

// 3. Calendrier+ par la fenêtre des apps, puis la page rechargée
await f.locator('#floater-files').click();
await page.waitForTimeout(1000);
await openFromApps('calendrier');
now = await reload();
check('3. rechargée : Calendrier+ revient', now.session === 'calendrier' && !now.explorer, now);

// 4. l'explorateur devant
await f.locator('#floater-files').click();
await page.waitForTimeout(1500);
now = await where(f);
check('4. l\'explorateur est devant et le souvenir le dit', now.explorer && now.memory?.lieu === 'explorateur', now);
now = await reload();
check('4. rechargée : l\'explorateur revient (Calendrier+ ne passe pas devant)', now.explorer && now.session === null, now);

// 5. un onglet neuf suit les réglages de la vue
await f.evaluate(() => Object.keys(sessionStorage).filter(key => key.startsWith('gfs.rouvrir.')).forEach(key => sessionStorage.removeItem(key)));
await forgetTabMemory(f);
now = await reload();
check('5. un onglet neuf : les réglages de la vue ouvrent Calendrier+ (le départ d\'un onglet neuf ne change pas)', now.session === 'calendrier' && !now.explorer, now);

// 6. un souvenir d'avant le 23/12 : « app » sans le nom
await f.evaluate(() => { const key = Object.keys(sessionStorage).find(each => each.startsWith('gfs.rouvrir.')); sessionStorage.setItem(key, JSON.stringify({ v: 1, who: '', lieu: 'app' })); });
now = await reload();
check('6. un souvenir « app » sans nom (d\'avant le 23/12) : l\'arrivée est celle d\'avant, les réglages de la vue', now.session === 'calendrier', now);
now = await where(f);
check('6. et le souvenir se réécrit avec le nom', now.memory?.lieu === 'app' && now.memory?.app === 'calendrier', now.memory);

// 7. la console : les deux refus que Calendrier+ (référence `90c3ab6`, d'avant sa consigne 011) provoque en lisant `_grist_Views_section` et `_grist_Pages` sont connus (labo/LISEZ-MOI.md)
const unknown = warnings.filter(line => !/_grist_(Views_section|Pages) non déclarée/.test(line));
check('7. aucun avertissement de GFS (hors les deux refus connus de Calendrier+)', unknown.length === 0, unknown);
say('captures :');
await lab.shotPanel(`reprise-calendrier-${scheme}`, 'fin', f);
await lab.browser.close();
