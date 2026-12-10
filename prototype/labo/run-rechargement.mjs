// « Le cadre que GFS rouvre retrouve son document » (retour de Publipostage+, 09/12 ; contrats 5.2, point 3, raison `rechargement`), dans un vrai Grist, à 700 × 400, à la vraie
// souris et au vrai clavier. La personne choisit une autre table dans « Table de travail » : GFS ferme puis refait le cadre de l'app. Une app qui déclare `ouverture.rechargement`
// (la sonde O, le labo seul) reçoit `{ fichier: null, type: null, dossier: '', raison: 'rechargement' }` à la place de ce que GFS avait gardé : elle sait quel document elle avait à
// l'écran, GFS non (la sonde lit les tables de la personne, sans quoi la fenêtre de la table de travail les grise). Une app qui ne le déclare pas reçoit ce qu'elle recevait avant (`LAB_DECLARE=0` : le témoin). LAB_LANG=fr|en, LAB_SCHEME=light|dark.
import { startLab } from './lab-setup.mjs';
import { say, check, probeDeclares } from './lab-common.mjs';
import { isGfsWarning } from './sondes-muettes.mjs';
import { closeModules } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const declared = process.env.LAB_DECLARE !== '0';
const run = `rechargement-${declared ? 'declare' : 'temoin'}-${lang}-${scheme}`;
const lab = await startLab({ lang, colorScheme: scheme, probes: true, patches: [{ chemin: '/prototype/labo/sondes/sonde-o.json', de: '"acces": "none"', vers: '"acces": "full", "lit": ["*"]' }, ...(declared ? [probeDeclares('sonde-o', { ouverture: { rechargement: true } })] : [])] });
const { page } = lab;
const warnings = [];
page.on('console', m => { if (m.type() === 'warning' && isGfsWarning(m.text())) warnings.push(m.text()); });
page.on('pageerror', error => warnings.push(error.message));
await lab.fitPanel(undefined, 700, 400);
let frame = lab.frame;
await frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
await closeModules(page, frame);

// Une table de données, que GFS relit au rechargement de sa page.
await frame.evaluate(async () => { await grist.docApi.applyUserActions([['AddTable', 'Dossiers', [{ id: 'Nom', type: 'Text' }]], ['AddRecord', 'Dossiers', null, { Nom: 'Premier' }]]); });
await frame.evaluate(() => location.reload());
await page.waitForTimeout(1000);
frame = await lab.gfsFrame(/access=full/);
await lab.gfsReady(frame);
await page.waitForTimeout(800);

const readOpening = app => app.evaluate(() => { try { return JSON.parse(document.body.dataset.sonde).ouverture; } catch (error) { return undefined; } });
let app = await lab.openApp('sonde-o', /o-ouvrir\//, frame);
await app.waitForFunction(() => { try { return JSON.parse(document.body.dataset.sonde).contexte === true; } catch (error) { return false; } }, null, { timeout: 20000 });
const first = await readOpening(app);
say('première ouverture (le bouton « Ouvrir » de la fenêtre des apps) :', first);
check('ouverte par la fenêtre des apps, l\'app reçoit une ouverture nulle, comme avant', first === null || first === undefined, first);

// La table de travail change : l'app est rouverte (contrats 4.5, point 3).
const before = await (await app.frameElement()).evaluate(element => { element.dataset.avant = 'oui'; return element.isConnected; });
await frame.locator('#floater-work').click();
await frame.locator('.wk').waitFor();
await page.keyboard.type('dossiers', { delay: 20 });
say('tables proposées :', await frame.locator('.wk-item').allInnerTexts());
await frame.locator('.wk-item', { hasText: 'Dossiers' }).first().click();
await frame.locator('.wk').waitFor({ state: 'detached', timeout: 10000 });
await page.waitForTimeout(1500);
const again = await lab.appFrame(/o-ouvrir\//);
await again.waitForFunction(() => { try { return JSON.parse(document.body.dataset.sonde).contexte === true; } catch (error) { return false; } }, null, { timeout: 20000 });
const second = await readOpening(again);
say('ouverture après le choix de la table de travail :', second);
check('le cadre a bien été refait (un autre cadre)', before === true && !(await (await again.frameElement()).evaluate(element => element.dataset.avant === 'oui')));
if (declared) {
  check('l\'app qui déclare `rechargement` reçoit la raison `rechargement`, sans fichier', second && second.raison === 'rechargement' && second.fichier === null && second.type === null, second);
} else {
  check('l\'app qui ne le déclare pas reçoit ce qu\'elle recevait : rien', second === null || second === undefined, second);
}
await lab.shotPanel(run, 'apres-le-choix');
check('aucun avertissement ni erreur de GFS dans la console', warnings.length === 0, warnings.slice(0, 4));
await lab.close?.();
process.exit(0);
