// « Le cadre que GFS rouvre retrouve son document », avec la VRAIE Publipostage+ (sa consigne 128 : elle lit la raison `rechargement`, GFS le déclare dans `manifestes/publipostage.json`
// depuis le 22/12), dans un vrai Grist, à 700 × 400, à la vraie souris et au vrai clavier. La personne écrit dans un modèle, puis choisit une autre table dans « Table de travail » : GFS
// ferme puis refait le cadre de l'app, qui doit rouvrir le modèle qu'elle montrait, avec son texte. L'app est ouverte par « Nouveau > Document » (`LAB_VIA=fenetre` : par la fenêtre des
// apps, où elle ne reçoit rien et se retrouve seule). `LAB_DECLARE=0` est le témoin : le manifeste sans `rechargement` (l'état d'avant le 22/12), où GFS redonne à l'app ce qu'elle avait
// reçu à sa première ouverture (« Nouveau ») : un document neuf, vide, à la place du sien. LAB_LANG=fr|en, LAB_SCHEME=light|dark.
import { startLab } from './lab-setup.mjs';
import { say, check } from './lab-common.mjs';
import { isGfsWarning } from './sondes-muettes.mjs';
import { closeModules, acceptTableAsk } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const declared = process.env.LAB_DECLARE !== '0';
const via = process.env.LAB_VIA === 'fenetre' ? 'fenetre' : 'nouveau';
const run = `rechargement-pp-${via}-${declared ? 'declare' : 'temoin'}-${lang}-${scheme}`;
const TEXT = 'Texte de travail du 22 décembre';
const lab = await startLab({ lang, colorScheme: scheme, patches: declared ? [] : [{ chemin: '/prototype/manifestes/publipostage.json', de: ', "rechargement": true', vers: '' }] });
const { page } = lab;
const warnings = [];
page.on('console', message => { if (message.type() === 'warning' && isGfsWarning(message.text())) warnings.push(message.text()); });
page.on('pageerror', error => warnings.push(`pageerror : ${error.message.slice(0, 240)}`));
await lab.fitPanel(undefined, 700, 400);
const frame = lab.frame;
await frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
await closeModules(page, frame);
// Une table de données du document, que la fenêtre « Table de travail » proposera.
await frame.evaluate(() => grist.docApi.applyUserActions([['AddTable', 'Dossiers', [{ id: 'Nom', type: 'Text' }]], ['AddRecord', 'Dossiers', null, { Nom: 'Premier' }]]));

let app;
if (via === 'nouveau') {
  await frame.locator('.ex').waitFor();
  await frame.locator('.ex button', { hasText: /^(Nouveau|New)$/ }).first().click();
  await frame.locator('.menu .menu-item', { hasText: /^(Document)/ }).first().click();
  await acceptTableAsk(frame).catch(() => {});
  for (let i = 0; i < 60 && !app; i += 1) { app = await lab.appFrame(/apps\/publipostage\//).catch(() => null); if (!app) await page.waitForTimeout(500); }
} else app = await lab.openApp('publipostage');
const tables = app.getByRole('button', { name: /Create the tables|Créer les tables/ });
await tables.first().waitFor({ timeout: 30000 }).catch(() => {});
if (await tables.count()) await tables.first().click();
await app.locator('#editor-container .ProseMirror').waitFor();
await page.waitForTimeout(2500);
await app.locator('#editor-container .ProseMirror').click();
await page.keyboard.type(TEXT, { delay: 15 });
await page.waitForTimeout(3500); // l'enregistrement part dès le premier caractère ; on laisse à l'app le temps de garder son modèle
const written = await app.evaluate(() => document.querySelector('#editor-container .ProseMirror').innerText.trim());
check('le modèle montre le texte tapé avant le changement de table', written.includes(TEXT), written);
say('ouvert par :', via);

// La table de travail change : l'app est rouverte (contrats 4.5, point 3).
await (await app.frameElement()).evaluate(element => { element.dataset.avant = 'oui'; });
await frame.locator('#floater-work').click();
await frame.locator('.wk').waitFor();
await page.keyboard.type('dossiers', { delay: 20 });
say('tables proposées :', await frame.locator('.wk-item').allInnerTexts());
await frame.locator('.wk-item', { hasText: 'Dossiers' }).first().click();
await frame.locator('.wk').waitFor({ state: 'detached', timeout: 10000 });
await page.waitForTimeout(2500);
app = await lab.appFrame(/apps\/publipostage\//);
const again = await (await app.frameElement()).evaluate(element => element.dataset.avant !== 'oui');
check('le cadre a bien été refait (un autre cadre)', again);
await app.locator('#editor-container .ProseMirror').waitFor({ timeout: 30000 });
await page.waitForTimeout(3000);
const after = await app.evaluate(() => document.querySelector('#editor-container .ProseMirror').innerText.trim());
say('texte après le choix de la table de travail :', JSON.stringify(after).slice(0, 200));
if (declared) check('l\'app qui déclare `rechargement` rouvre le modèle qu\'elle montrait, avec son texte', after.includes(TEXT), after);
else check('le témoin (sans `rechargement`) ne retrouve PAS le modèle : c\'est ce que le manifeste corrige', !after.includes(TEXT), after);
await lab.shotPanel(run, 'apres-le-choix');
check('aucun avertissement ni erreur de GFS dans la console', warnings.length === 0, warnings.slice(0, 4));
await lab.browser.close();
process.exit(0);
