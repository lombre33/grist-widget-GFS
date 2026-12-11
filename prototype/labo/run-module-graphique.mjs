// Le module graphique du kit 0.50.0 (rangé depuis Grist BI, `js/graphique/`) dans un vrai Grist (grist-static), à 700 × 400, à la vraie souris et au vrai clavier, avec le VRAI kit et le VRAI ECharts 6.1.0 que GFS sert
// (sonde ZI, labo/sondes/zi-graphique/, une app comme le seront Grist-BI et Publipostage+ : politique de sécurité fermée, `style-src 'self'`, thème lu sur les jetons que l'ambiance de GFS pose).
//   1. Les neuf formes, sur leurs réglages de départ : chacune dessine (une toile peinte, jamais un refus), au thème de l'hôte (clair ou sombre : les couleurs de l'axe sont celles des jetons, jamais celles du thème clair du module).
//   2. Le panneau « Ajouter une visualisation » : il s'ouvre dans la page de 700 × 400, ses neuf formes se choisissent à la souris (un aperçu qui dessine, aucun message), le contraste de chaque texte est de 4,5:1 au moins (le trait des commandes est dit, comme celui des fenêtres du kit) ; une colonne choisie redessine l'aperçu ; « Ajouter » rend la définition écrite (v2) et la table ; Échap annule ; rien ne dépasse la largeur de la page.
//   3. Ni refus de la politique de sécurité, ni erreur, ni avertissement de console pendant tout cela.
// LAB_LANG=fr|en, LAB_SCHEME=light|dark, KIT_DIR=<dossier du dépôt du kit> (celui de `prototype/kit` : le kit 0.50.0 y est), ECHARTS_FILE=<echarts.min.js> (celui de `vendor/echarts/6.1.0/dist/` de GFS par défaut).
import { existsSync } from 'node:fs';
import { join } from 'node:path';
import { startLab } from './lab-setup.mjs';
import { say, check, constat, serveKit, probeDeclares, contrastAudit, edgeAudit, LAB } from './lab-common.mjs';
import { isGfsWarning } from './sondes-muettes.mjs';

const KIT = process.env.KIT_DIR || '/home/claude/grist-factory-kit';
const ECHARTS = process.env.ECHARTS_FILE || join(LAB, '..', 'vendor', 'echarts', '6.1.0', 'dist', 'echarts.min.js');
if (!existsSync(join(KIT, 'js/graphique/index.js'))) {
  say(`le kit 0.50.0 n'est pas là (${KIT}) : KIT_DIR=<dossier du dépôt grist-factory-kit>`);
  process.exit(1);
}
if (!existsSync(ECHARTS)) {
  say(`ECharts n'est pas là (${ECHARTS}) : ECHARTS_FILE=<echarts.min.js>`);
  process.exit(1);
}
const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const run = `module-graphique-${lang}-${scheme}`;
const PAGE = /zi-graphique\/index\.html/;
const TITRE = lang === 'fr' ? 'Ajouter une visualisation' : 'Add a visualization';

const lab = await startLab({ lang, colorScheme: scheme, probes: true, patches: [probeDeclares('sonde-zi', { permanente: true })] });
const { page } = lab;
const warnings = [];
page.on('console', message => { if (message.type() === 'warning' && isGfsWarning(message.text())) warnings.push(message.text()); });
page.on('pageerror', error => warnings.push(error.message));
await serveKit(page, KIT);
await page.route(/zi-graphique\/echarts\.min\.js/, route => route.fulfill({ path: ECHARTS, contentType: 'text/javascript' }));
await lab.fitPanel(undefined, 700, 400);

await page.waitForTimeout(800);
const frame = await lab.gfsFrame(/access=/);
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
const live = () => page.frames().filter(each => PAGE.test(each.url()) && !each.isDetached());
const read = target => target.evaluate(() => JSON.parse(document.body.dataset.sonde || '{}')).catch(() => ({}));

// Ouvre la sonde par la fenêtre « Apps » (comme la personne) ; rend son cadre quand elle a reçu son contexte.
await lab.openModules(frame);
await frame.locator('[data-open="sonde-zi"]').click();
let app = null;
for (let i = 0; i < 60 && !app; i++) { app = live()[0] || null; if (!app) await page.waitForTimeout(250); }
await until(async () => (await read(app)).contexte === true && (await read(app)).ambiance === true, 15000);
const start = await read(app);
check('l\'app est ouverte, a reçu son contexte et son ambiance', start.contexte === true && start.ambiance === true, start);

// Le dessin d'ECharts est animé (les barres montent, le radar s'ouvre, une seconde par défaut) : on attend qu'il se fige (au moins 1,5 s, puis deux relevés de la toile identiques à 250 ms), puis on compte la part de pixels colorés (les séries sont saturées ; les axes, la grille
// et les textes sont gris). Un graphique qui n'a dessiné que ses axes a une part nulle ; une forme dessinée, au moins 0,3 %.
const settled = target => target.evaluate(async () => {
  const sample = () => {
    const canvas = document.querySelector('#zone canvas');
    if (!canvas) return null;
    const context = canvas.getContext('2d', { willReadFrequently: true });
    const data = context.getImageData(0, 0, canvas.width, canvas.height).data;
    let colored = 0;
    let total = 0;
    let hash = 0;
    for (let i = 0; i < data.length; i += 4 * 5) {
      const [r, g, b] = [data[i], data[i + 1], data[i + 2]];
      total += 1;
      if (Math.max(r, g, b) - Math.min(r, g, b) > 45) colored += 1;
      hash = (hash * 31 + r + g * 3 + b * 7) % 1000003;
    }
    return { colored: colored / total, hash };
  };
  let before = sample();
  for (let i = 0; i < 24; i++) {
    await new Promise(resolve => setTimeout(resolve, 250));
    const now = sample();
    if (i >= 5 && before && now && now.hash === before.hash) return now.colored;
    before = now;
  }
  return before ? before.colored : 0;
});
const optionOf = target => target.evaluate(() => {
  const element = document.querySelector('#zone .zi-graphique, #zone .gr-apercu');
  const instance = element && window.echarts.getInstanceByDom(element);
  const option = instance && instance.getOption();
  const axe = option && option.xAxis && option.xAxis[0];
  return option ? { series: option.series.length, type: option.series[0] && option.series[0].type, couleurAxe: axe && axe.axisLabel && axe.axisLabel.color } : null;
});

// ----- 1. Les neuf formes.
say('\n1. Les neuf formes, au thème de l\'hôte');
const theme = await app.evaluate(() => window.sondeZi.theme());
const formes = await app.evaluate(() => window.sondeZi.formes);
check('le module dessine neuf formes', formes.length === 9, formes);
check('le thème donné au module vient des jetons de la page (clair ou sombre), pas du thème clair du module',
  scheme === 'dark' ? theme.fond !== '#ffffff' && theme.texte !== '#0b0b0b' : /^#[0-9a-f]{6}$/.test(theme.texte), theme);
for (const type of formes) {
  const answer = await app.evaluate(([name, language]) => window.sondeZi.montrer(name, language), [type, lang]);
  const ink = await settled(app);
  const option = await optionOf(app);
  check(`${type} : dessinée (${(ink * 100).toFixed(1)} % de pixels colorés), sans refus`, answer.ok === true && ink >= 0.003 && option && option.series > 0, { answer, option });
  if (['bar', 'line', 'scatter', 'combo', 'waterfall', 'histogram'].includes(type)) {
    check(`${type} : la couleur des axes est celle de l'hôte (${theme.texteDiscret})`, option.couleurAxe === theme.texteDiscret, option.couleurAxe);
  }
  await shot(`forme-${type}`);
}

// ----- 2. Le panneau « Ajouter une visualisation ».
say('\n2. Le panneau « Ajouter une visualisation »');
await app.evaluate(language => window.sondeZi.ouvrirPanneau(language), lang);
const ready = await until(() => app.evaluate(() => {
  const apercu = document.querySelector('#zone .gr-apercu');
  const instance = apercu && window.echarts.getInstanceByDom(apercu);
  const bouton = document.querySelector('#zone .gr-primaire');
  return Boolean(instance && instance.getOption().series.length && bouton && !bouton.disabled);
}), 10000);
check('le panneau s\'ouvre, son aperçu dessine et « Ajouter » est ouvert', ready, await optionOf(app));
const title = await app.locator('.gr-titre').first().textContent();
check(`le titre dit « ${TITRE} »`, title === TITRE, title);
const state = () => app.evaluate(() => ({
  message: document.querySelector('#zone .gr-message').textContent,
  erreur: document.querySelector('#zone .gr-message').classList.contains('gr-message-erreur'),
  active: (document.querySelector('#zone .gr-forme[aria-checked="true"]') || { dataset: {} }).dataset.type || null,
  largeur: [document.documentElement.scrollWidth, document.documentElement.clientWidth],
}));
check('rien ne dépasse la largeur de la page de 700 px', (await state()).largeur[0] <= (await state()).largeur[1], (await state()).largeur);
await shot('panneau-ouvert');

// Les neuf formes, cliquées à la vraie souris : l'aperçu dessine, aucun message d'erreur.
const radios = app.locator('#zone .gr-forme');
check('neuf formes en boutons radio', (await radios.count()) === 9, await radios.count());
for (let index = 0; index < 9; index++) {
  const radio = radios.nth(index);
  const type = await radio.getAttribute('data-type');
  await radio.click({ timeout: 6000 });
  const drawn = await until(() => app.evaluate(() => {
    const apercu = document.querySelector('#zone .gr-apercu');
    const instance = apercu && window.echarts.getInstanceByDom(apercu);
    return Boolean(instance && instance.getOption().series.length);
  }), 6000);
  const now = await state();
  const ink = await settled(app);
  check(`${type} : cliquée à la souris, l'aperçu dessine (${(ink * 100).toFixed(1)} % de pixels colorés) sans message d'erreur`, drawn && now.active === type && !now.erreur && ink >= 0.003, { now, ink });
}
await radios.first().click();
await until(() => app.evaluate(() => !document.querySelector('#zone .gr-primaire').disabled), 6000);

// Une colonne choisie redessine l'aperçu.
await app.selectOption('[data-champ="dimension"]', 'Produit');
const cats = await until(() => app.evaluate(() => {
  const instance = window.echarts.getInstanceByDom(document.querySelector('#zone .gr-apercu'));
  const axe = instance && instance.getOption().xAxis && instance.getOption().xAxis[0];
  return axe && Array.isArray(axe.data) ? axe.data.slice().sort().join(',') === 'A,B,C' : false;
}), 6000);
check('une colonne choisie redessine l\'aperçu (les produits A, B, C)', cats);

// Le contraste de chaque texte du panneau (4,5:1) et le trait de chaque commande (3:1).
const contrast = await contrastAudit(app, '#zone');
check(`le panneau : ${contrast.seen} textes, aucun sous 4,5:1`, contrast.seen > 20 && contrast.failures.length === 0, contrast.failures.slice(0, 5));
// Le trait des commandes : celui des fenêtres du kit (`--border-strong`, qui n'atteint 3:1 que dans la forme « renforcée » du thème) ; dit, pas exigé ici.
const edges = await edgeAudit(app, '#zone', 'select, input, button.gr-bouton, .gr-forme');
constat(`le trait de ${edges.seen} commandes du panneau est celui des fenêtres du kit (3:1 : ${edges.failures.length} en dessous)`, edges.seen > 8 && edges.failures.length === 0, edges.failures.slice(0, 3));
await shot('panneau-choisi');

// « Ajouter » à la souris : la définition écrite (v2) et la table.
await app.locator('#zone .gr-primaire').click({ timeout: 6000 });
const added = await until(async () => (await read(app)).ajouts.length === 1, 6000);
const seenNow = await read(app);
check('« Ajouter » rend la définition v2 et la table', added && seenNow.ajouts[0].definition.v === 2 && seenNow.ajouts[0].definition.type === 'bar' && seenNow.ajouts[0].definition.dimension === 'Produit'
  && seenNow.ajouts[0].table === 'Ventes', seenNow.ajouts[0]);

// Échap annule (le focus est dans le panneau).
await app.locator('#zone .gr-forme[aria-checked="true"]').focus();
await page.keyboard.press('Escape');
check('Échap annule', await until(async () => (await read(app)).annulations === 1, 4000), (await read(app)).annulations);

// ----- 3. La console.
say('\n3. Politique de sécurité, erreurs, console');
const final = await read(app);
check('aucun refus de la politique de sécurité de l\'app (style-src \'self\', script-src \'self\')', final.violations.length === 0, final.violations);
check('aucune erreur dans l\'app', final.erreurs.length === 0, final.erreurs);
check('aucun avertissement de GFS ni exception de la page', warnings.length === 0, warnings.slice(0, 3));

await lab.browser.close();
