// Une extension dont la bibliothèque n'a pas de CDN (un fichier assemblé par un GFS qui n'épingle aucun commit de son dépôt public, `gfs.publication` : contrats 2.6,
// point 11), dans la fenêtre « Apps et extensions » d'un vrai Grist (grist-static), à 700 × 400, à la vraie souris (Playwright : événements du pointeur du navigateur,
// jamais dispatchEvent). LAB_LANG=fr|en, LAB_SCHEME=light|dark.
// Les données sont les vraies, sauf une, pour cet essai seulement : l'extension « Édition collaborative » du manifeste de Publipostage+ exige edition-live 1.0.0, dont
// l'entrée du catalogue livré a son CDN (jsDelivr, au commit épinglé) ; le catalogue de cet essai le retire (`cdn: null`), comme celui d'un GFS sans dépôt public.
// Ce que la fenêtre doit montrer : le CDN grisé avec la raison, la copie de GFS choisie, rien d'écrit dans les réglages sans un geste, et l'extension du graphique
// (avec CDN) inchangée.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { startLab } from './lab-setup.mjs';
import { say, check, LAB } from './lab-common.mjs';
import { showFiche, extensionOn, setExtension } from './lab-gestes.mjs';

const catalogueText = readFileSync(join(LAB, '..', 'bibliotheques', 'catalogue.json'), 'utf8');
const live = JSON.parse(catalogueText).bibliotheques.find(item => item.id === 'edition-live');
const cdnBlock = `"cdn": {\n        "src": "${live.cdn.src}",\n        "integrite": "${live.cdn.integrite}"\n      }`;
if (!catalogueText.includes(cdnBlock)) throw new Error('Le catalogue n\'a plus la forme que l\'essai remplace');

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const run = `sans-cdn-${lang}-${scheme}`;
const lab = await startLab({ lang, colorScheme: scheme, patches: [{ chemin: '/prototype/bibliotheques/catalogue.json', de: cdnBlock, vers: '"cdn": null' }] });
const { page } = lab;
await lab.fitPanel(undefined, 700, 400);
const frame = lab.frame;
// Ce que le document retient (la table `GFS_Filing`, contrats 7.4) : la valeur de sa ligne réservée, ou rien tant qu'aucun geste ne l'a fait naître.
const stored = async () => (await lab.rangement(frame)).value;
// La première écriture demande l'accord de la personne pour créer la table ; elle le donne, à la vraie souris.
const agree = async () => {
  await frame.locator('.ask').waitFor();
  await frame.locator('[data-fk="ask-yes"]').click();
  await frame.waitForFunction(() => document.body.dataset.registry === 'idle' && document.querySelectorAll('.ask').length === 0, null, { timeout: 15000 });
};
const row = id => frame.locator('.fp-ext', { has: frame.locator(`[data-ext="${id}"]`) });
const radio = (id, mode) => row(id).locator(`input[type="radio"][value="${mode}"]`);
const option = (id, mode) => row(id).locator('.fp-segs label', { has: frame.locator(`input[type="radio"][value="${mode}"]`) });
const sentence = id => row(id).locator('.fp-ext-libs > :last-child');

await frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
await frame.locator('.mod').waitFor();
await showFiche(frame, 'publipostage');
await page.waitForTimeout(400);
check('la fenêtre montre les deux extensions', (await row('edition').count()) === 1 && (await row('graphique').count()) === 1);
check('rien n\'est écrit avant un geste : pas de table', (await lab.rangement(frame)).table === false);

// ----- Activer l'extension sans CDN, puis celle du graphique, à la vraie souris.
await setExtension(frame, 'ext:publipostage/edition', true);
await agree();
await page.waitForTimeout(500);
await setExtension(frame, 'ext:publipostage/graphique', true);
await page.waitForTimeout(500);
check('les deux extensions sont ajoutées', (await extensionOn(frame, 'ext:publipostage/edition')) && (await extensionOn(frame, 'ext:publipostage/graphique')));
check('le mode se choisit maintenant (les deux)', !(await row('edition').locator('.fp-seg').evaluate(node => node.disabled)) && !(await row('graphique').locator('.fp-seg').evaluate(node => node.disabled)));

// ----- Sans CDN : l'option CDN reste là, grisée, avec la raison ; la copie de GFS est choisie. Avec CDN : rien ne change.
check('édition : l\'option CDN est grisée', await radio('edition', 'cdn').isDisabled());
check('édition : l\'option CDN n\'est pas cochée', !(await radio('edition', 'cdn').isChecked()));
check('édition : le pointeur dit « aide » (contrats 6.4, un seul grisé) sur l\'option grisée, pas sur l\'autre', (await option('edition', 'cdn').evaluate(node => getComputedStyle(node).cursor)) === 'help' && (await option('edition', 'vendorise').evaluate(node => getComputedStyle(node).cursor)) === 'pointer');
check('édition : la copie de GFS est cochée et se choisit', (await radio('edition', 'vendorise').isChecked()) && !(await radio('edition', 'vendorise').isDisabled()));
const hint = (await sentence('edition').innerText()).trim();
say('raison affichée :', hint);
check('édition : la raison est dite, jamais muette', lang === 'fr' ? /^Indisponible : GFS n’a pas encore d’adresse publique/.test(hint) : /^Unavailable: GFS has no public address yet/.test(hint), hint);
check('graphique : l\'option CDN reste choisie et libre', (await radio('graphique', 'cdn').isChecked()) && !(await radio('graphique', 'cdn').isDisabled()));
check('graphique : sa raison est celle du CDN, pas celle de l\'absence', /jsDelivr/.test(await sentence('graphique').innerText()));
await lab.shotPanel(run, '1-deux-extensions');

// ----- Un clic sur l'option grisée ne change rien (vraie souris, au centre de la ligne, une fois la ligne amenée dans la fenêtre : à 700 × 400, la fenêtre défile).
await option('edition', 'cdn').scrollIntoViewIfNeeded();
const box = await option('edition', 'cdn').boundingBox();
await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2);
await page.waitForTimeout(400);
check('un clic sur l\'option grisée ne change rien', !(await radio('edition', 'cdn').isChecked()) && (await radio('edition', 'vendorise').isChecked()));
const saved = await stored();
say('ce que le document retient :', saved);
check('seules les cases cochées sont écrites : la copie imposée par l\'absence de CDN n\'est pas un choix de la personne', JSON.stringify(saved && saved.publipostage) === JSON.stringify({ extensions: ['graphique', 'edition'] }), saved && saved.publipostage);

// ----- Le choix du graphique reste libre : copie de GFS, puis retour au CDN.
await option('graphique', 'vendorise').click();
await page.waitForTimeout(400);
check('graphique : la copie figée se choisit et s\'écrit', JSON.stringify((await stored()).publipostage.modes) === JSON.stringify({ graphique: 'vendorise' }), (await stored()).publipostage);
await option('graphique', 'cdn').click();
await page.waitForTimeout(400);
check('graphique : retour au CDN, le défaut ne s\'écrit pas', (await stored()).publipostage.modes === undefined, (await stored()).publipostage);
await lab.shotPanel(run, '2-apres-les-choix');
await lab.browser.close();
