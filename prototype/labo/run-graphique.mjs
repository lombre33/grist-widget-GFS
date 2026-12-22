// « Créer un graphique… » de Publipostage+ (extension « Graphique ») dans un vrai Grist (grist-static), avec la vraie app, celle que GFS référence, à 700 × 400, à la vraie souris et au vrai
// clavier (Playwright : événements du pointeur et du clavier du navigateur, jamais dispatchEvent). LAB_LANG=fr|en, LAB_SCHEME=light|dark, LAB_MODE=cdn|vendorise (le mode de l'extension).
// Rejoué le 22/12 avec la Publipostage+ de sa consigne 131 : Plotly est sorti, le panneau « Ajouter une visualisation » du module graphique du kit (celui de Grist-BI) est posé dans la fenêtre de l'app.
//   1. La fenêtre « Apps et extensions » : l'extension exige UNE bibliothèque (ECharts 6.1.0, qui dessine le panneau et les graphiques de la page) ; la personne la coche et choisit son mode ;
//      GFS la donne à l'app, à l'adresse et avec l'empreinte de son catalogue, et ne donne plus Plotly ; rien n'est demandé avant le premier usage.
//   2. La fenêtre « Créer un graphique… » de l'app : le panneau du kit lit une table du document (« Toute la table »), dessine son aperçu avec ECharts (le navigateur contrôle l'empreinte du
//      script, la politique de sécurité de l'app laisse passer l'adresse, UNE seule demande part) ; les formes que l'ancien graphique ne dessinait pas (radar, entonnoir) se dessinent aussi.
//   3. « Ajouter » pose le graphique dessiné dans le cadre de l'éditeur ; le modèle ne garde que sa définition.
// LAB_SANS_ECHARTS=1 rejoue l'état d'une extension sans bibliothèque (le manifeste de GFS sans ECharts pour l'extension) : la passe doit alors ÉCHOUER aux contrôles qui suivent la mise à disposition.
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { startLab } from './lab-setup.mjs';
import { say, check, LAB } from './lab-common.mjs';
import { readCatalogue, resolveLibraries, forContext, secoursOf } from '../js/apps/libraries.js';
import { nativesSecours } from '../js/apps/natives.js';
import { showFiche, setExtension, closeModules } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const mode = process.env.LAB_MODE === 'vendorise' ? 'vendorise' : 'cdn';
const before = process.env.LAB_SANS_ECHARTS === '1';
const run = `graphique-${mode}${before ? '-avant' : ''}-${lang}-${scheme}`;
const FK = 'ext:publipostage/graphique';
const GFS_BASE = 'http://127.0.0.1:8911/prototype/';
const WORDS = lang === 'fr'
  ? { row: 'Créer un graphique…', title: 'Créer un graphique', whole: 'Toute la table', kinds: { radar: 'Radar', funnel: 'Entonnoir' } }
  : { row: 'Create a chart…', title: 'Create a chart', whole: 'Whole table', kinds: { radar: 'Radar', funnel: 'Funnel' } };
const catalogue = readCatalogue(JSON.parse(readFileSync(join(LAB, '..', 'bibliotheques', 'catalogue.json'), 'utf8')));
const manifest = JSON.parse(readFileSync(join(LAB, '..', 'manifestes', 'publipostage.json'), 'utf8'));
const declared = manifest.extensions.find(extension => extension.id === 'graphique');
// Ce que GFS doit donner à l'app pour ce mode, lu dans son catalogue (la même fonction que GFS) ; l'adresse d'ECharts est aussi écrite, de mémoire de la demande, pour ne pas se fier qu'à elle.
const expected = forContext(resolveLibraries(catalogue, declared.bibliotheques, () => mode, GFS_BASE).libraries);
// Le secours (contrats 5.2, point 14) : la copie de GFS de ce que l'app charge par un CDN. Les bibliothèques natives de Publipostage+ restées au CDN (neuf, tout est au CDN ici) y sont
// toujours ; celle de l'extension (ECharts) y est quand l'extension est au CDN, et n'y sont pas en copie figée (la copie sert déjà).
const expectedSpare = { ...nativesSecours(manifest, { extensions: [], modes: {} }, catalogue, GFS_BASE), ...secoursOf(resolveLibraries(catalogue, declared.bibliotheques, () => mode, GFS_BASE).libraries) };
const ECHARTS = mode === 'cdn' ? 'https://cdn.jsdelivr.net/npm/echarts@6.1.0/dist/echarts.min.js' : `${GFS_BASE}vendor/echarts/6.1.0/dist/echarts.min.js`;

const lab = await startLab({
  lang, colorScheme: scheme,
  patches: before ? [{ chemin: '/prototype/manifestes/publipostage.json', de: '"bibliotheques": [{ "id": "echarts", "version": "6.1.0" }]', vers: '"bibliotheques": []' }] : [],
});
const { page } = lab;
const gfs = lab.frame;
const requests = [];
const warnings = [];
page.on('request', request => { if (/echarts/i.test(request.url())) requests.push(request.url()); });
page.on('console', message => { if (message.type() === 'warning' || message.type() === 'error') warnings.push(message.text().slice(0, 240)); });
page.on('pageerror', error => warnings.push(`pageerror : ${error.message.slice(0, 240)}`));
await page.addInitScript(() => { window.__csp = []; document.addEventListener('securitypolicyviolation', event => window.__csp.push(`${event.violatedDirective} ${event.blockedURI}`)); });
await lab.fitPanel(undefined, 700, 400);

// Une table de données du document, à tracer (la personne l'a dans son Grist ; GFS n'y touche pas).
await gfs.evaluate(() => grist.docApi.applyUserActions([
  ['AddTable', 'GfVentes', [{ id: 'Client', type: 'Text' }, { id: 'Montant', type: 'Numeric' }, { id: 'Cout', type: 'Numeric' }]],
  ['BulkAddRecord', 'GfVentes', [null, null, null, null], { Client: ['Dupont', 'Martin', 'Bernard', 'Petit'], Montant: [120, 90, 150, 60], Cout: [80, 70, 100, 40] }],
]));
const app = await lab.openApp('publipostage');
const tables = app.getByRole('button', { name: /Create the tables|Créer les tables/ });
await tables.first().waitFor({ timeout: 30000 });
await tables.first().click();
await app.locator('#editor-container .ProseMirror').waitFor();
await page.waitForTimeout(3000);

// ----- Les gestes de l'app, à la vraie souris.
const WIN = '#pp-chartmake-modal';
const centerOf = async selector => {
  const box = await app.locator(selector).first().boundingBox();
  if (!box || !box.width) throw new Error(`introuvable ou masqué : ${selector}`);
  return { x: box.x + box.width / 2, y: box.y + box.height / 2, w: box.width };
};
const click = async selector => {
  const c = await centerOf(selector);
  await page.mouse.move(c.x - 20, c.y);
  await page.mouse.move(c.x, c.y, { steps: 3 });
  await page.waitForTimeout(50);
  await page.mouse.click(c.x, c.y);
};
// Le clic au centre du libellé d'une case ou d'une forme (la case seule est trop petite pour une souris).
const clickLabelOf = async inputSelector => {
  const box = await app.locator(inputSelector).first().locator('xpath=ancestor::label[1]').boundingBox();
  const x = box.x + Math.min(box.width / 2, 40);
  const y = box.y + box.height / 2;
  await page.mouse.move(x - 15, y);
  await page.mouse.move(x, y, { steps: 3 });
  await page.waitForTimeout(50);
  await page.mouse.click(x, y);
  await page.waitForTimeout(120);
};
// La souris descend du bouton « Image » jusqu'à la ligne de son menu sans quitter le menu.
async function hoverRow(parent, row) {
  const p = await centerOf(parent);
  await page.mouse.move(p.x - 25, p.y);
  await page.mouse.move(p.x, p.y, { steps: 4 });
  await page.waitForTimeout(600);
  const r = await centerOf(row);
  const inRow = Math.min(Math.max(p.x, r.x - r.w / 2 + 6), r.x + r.w / 2 - 6);
  await page.mouse.move(inRow, p.y + 10, { steps: 2 });
  await page.mouse.move(inRow, r.y, { steps: 6 });
  await page.mouse.move(r.x, r.y, { steps: 4 });
  await page.waitForTimeout(200);
  return r;
}
const windowOpen = () => app.evaluate(() => { const modal = document.getElementById('pp-chartmake-modal'); return Boolean(modal) && modal.style.display !== 'none'; });
// Le panneau du kit dans la fenêtre : ce que son aperçu ECharts dessine (la définition qu'ECharts a reçue), « Ajouter » ouvert ou non, le message. ECharts anime ~1 s : on attend deux états
// identiques avant de rendre la main.
const panelState = () => app.evaluate(() => {
  const root = document.querySelector('#pp-chartmake-modal');
  const apercu = root && root.querySelector('.gr-apercu');
  const instance = apercu && window.echarts && window.echarts.getInstanceByDom(apercu);
  const option = instance ? instance.getOption() : null;
  const button = root && root.querySelector('.gr-primaire');
  const canvas = apercu && apercu.querySelector('canvas');
  let ink = 0;
  if (canvas && canvas.width) {
    const { data } = canvas.getContext('2d').getImageData(0, 0, canvas.width, canvas.height);
    const [r, g, b, a] = data;
    let count = 0;
    for (let i = 0; i < data.length; i += 4) if (Math.abs(data[i] - r) > 12 || Math.abs(data[i + 1] - g) > 12 || Math.abs(data[i + 2] - b) > 12 || Math.abs(data[i + 3] - a) > 12) count += 1;
    ink = Math.round((count / (canvas.width * canvas.height)) * 10000) / 100;
  }
  return { series: option ? option.series.length : 0, types: option ? option.series.map(item => item.type).join() : '', ink, ok: Boolean(button) && !button.disabled,
    message: ((root && root.querySelector('.gr-message')) || { textContent: '' }).textContent.trim(), active: ((root && root.querySelector('.gr-forme[aria-checked="true"]')) || { dataset: {} }).dataset.type || null };
});
async function preview() {
  let last = null;
  for (let i = 0; i < 40; i += 1) {
    await page.waitForTimeout(500);
    const now = await panelState();
    if (now.series > 0 && last && JSON.stringify(now) === JSON.stringify(last)) return now;
    last = now;
  }
  return last;
}
// ----- 1. La fenêtre « Apps et extensions » : l'extension, sa bibliothèque, son mode.
await gfs.locator('#floater-apps').click();
await gfs.locator('.mod').waitFor();
await showFiche(gfs, 'publipostage');
const row = gfs.locator(`[data-row="${FK}"]`);
const legend = (await row.locator('.fp-ext-libs > .fp-note').first().innerText()).replace(/\s+/g, ' ');
const sizes = await row.locator('.fp-ext-size').allInnerTexts();
say('la ligne dans la fenêtre :', (await row.innerText()).replace(/\s+/g, ' '));
check('la ligne de l\'extension nomme sa SEULE bibliothèque (ECharts, plus Plotly), avec son poids, et dit le sien du manifeste',
  !/Plotly/i.test(legend) && /E-?charts/i.test(legend) && (legend.match(/≈\s[\d\u00a0\u202f.,]+\s(Ko|Mo|KB|MB)/g) || []).length === 1 && sizes.length === 1 && new RegExp(`^≈\\s${declared.poids}\\s(Ko|KB)$`).test(sizes[0].trim()), `${legend} | ${sizes}`);
// Ce que la vraie app reçoit, vu au message : le message brut suffit.
await app.evaluate(() => { window.__extensionEvents = []; addEventListener('message', event => { if (event.data && event.data.nom === 'extensions') window.__extensionEvents.push(event.data.data); }); });
await setExtension(gfs, FK, true);
await lab.settle(gfs);
if (mode === 'vendorise') {
  await row.locator('.fp-segs label', { has: gfs.locator('input[value="vendorise"]') }).click();
  await lab.settle(gfs);
}
const chosen = await gfs.evaluate(() => [...document.querySelectorAll('input[data-mode-for="graphique"]')].map(input => ({ mode: input.value, checked: input.checked, disabled: input.disabled })));
check(`le mode ${mode === 'cdn' ? '« CDN » (le défaut)' : '« Copie figée »'} est celui qui est coché, l'autre reste libre`,
  JSON.stringify(chosen) === JSON.stringify([{ mode: 'cdn', checked: mode === 'cdn', disabled: false }, { mode: 'vendorise', checked: mode === 'vendorise', disabled: false }]), chosen);
await lab.shotPanel(run, '1-fenetre-graphique');
await closeModules(page, gfs);
await app.waitForFunction(() => Extensions.isActive('graphique'), null, { timeout: 15000 });
const given = await app.evaluate(() => ({ echarts: GfsLink.library('echarts'), plotly: GfsLink.library('plotly') }));
check('GFS donne à l\'app ECharts (adresse, empreinte, forme) comme son catalogue le dit', Boolean(given.echarts) && given.echarts.src === ECHARTS && JSON.stringify(given.echarts) === JSON.stringify(expected.echarts), given.echarts);
check('GFS ne donne plus Plotly (sorti de la liste de GFS et de l\'app)', given.plotly === null || given.plotly === undefined, given.plotly);
check('rien n\'est demandé de la bibliothèque tant que la personne ne dessine pas', requests.length === 0, requests);
const events = await app.evaluate(() => window.__extensionEvents);
const lastGiven = events.at(-1) || {};
const spare = lastGiven.secours || {};
check(mode === 'cdn' ? 'l\'événement `extensions` porte le secours : la copie de GFS d\'ECharts, avec les neuf bibliothèques natives restées au CDN, jamais l\'adresse d\'un CDN'
  : 'en copie figée, ECharts n\'a pas de secours (la copie sert déjà) ; les neuf natives restées au CDN gardent le leur',
  JSON.stringify(spare) === JSON.stringify(expectedSpare) && Object.keys(spare).length === (mode === 'cdn' ? 10 : 9) && ('echarts' in spare) === (mode === 'cdn') && !('plotly' in spare)
    && !JSON.stringify(spare).includes('jsdelivr'), Object.keys(spare));

// ----- 2. La fenêtre « Créer un graphique… » : le panneau du kit, une table du document, toute la table, l'aperçu.
await app.locator('#editor-container .ProseMirror').click();
await page.keyboard.type('Bonjour', { delay: 15 });
await hoverRow('#v2-btn-image', '#v2-btn-chart-make');
const label = (await app.locator('#v2-btn-chart-make').innerText()).trim();
check(`la ligne « ${WORDS.row} » est dans le menu de l'Image, active`, label === WORDS.row && !(await app.locator('#v2-btn-chart-make').evaluate(node => node.classList.contains('v2-hover-row-disabled'))), label);
const target = await centerOf('#v2-btn-chart-make');
await page.mouse.click(target.x, target.y);
await app.waitForFunction(() => { const modal = document.getElementById('pp-chartmake-modal'); return Boolean(modal) && modal.style.display !== 'none'; }, null, { timeout: 15000 });
await app.locator(`${WIN} .gr-panneau`).waitFor({ timeout: 15000 });
check(`la fenêtre « ${WORDS.title} » s'ouvre avec le panneau du module graphique du kit`, (await app.locator('#pp-chartmake-title').innerText()).trim() === WORDS.title && (await app.locator(`${WIN} .gr-formes .gr-forme`).count()) >= 8, await app.locator(`${WIN} .gr-forme`).count());
check('rien ne dépasse la largeur de la page de 700 px', (await app.evaluate(() => [document.documentElement.scrollWidth, document.documentElement.clientWidth])).reduce((wide, narrow) => wide <= narrow));
await app.selectOption(`${WIN} #gr-table`, 'GfVentes');
await clickLabelOf(`${WIN} input[name="pp-chartmake-rows"][value="all"]`);
await app.selectOption(`${WIN} [data-champ="dimension"]`, 'Client').catch(() => {});
const first = await preview();
say('aperçu :', { ...first, requests });
await lab.shotPanel(run, '2-apercu');
check('l\'aperçu est dessiné par ECharts : une série de barres, peinte (pas un cadre vide), sans message d\'erreur', first.series >= 1 && /bar/.test(first.types) && first.ink > 0.5 && !/erreur|error/i.test(first.message), first);
check('« Ajouter » s\'allume', first.ok);
check('le navigateur a demandé le fichier UNE fois, à l\'adresse que GFS a donnée', requests.length === 1 && requests[0] === ECHARTS, requests);
const script = await app.evaluate(() => [...document.scripts].filter(node => /echarts/.test(node.src)).map(node => ({ src: node.src, integrity: node.getAttribute('integrity'), crossorigin: node.crossOrigin })));
check('la balise du script porte l\'empreinte du catalogue, en anonyme (contrôlée pour de bon par le navigateur)', script.length === 1 && script[0].integrity === expected.echarts.integrite && script[0].crossorigin === 'anonymous', script);
check('la politique de sécurité de l\'app n\'a rien refusé', (await app.evaluate(() => window.__csp)).length === 0, await app.evaluate(() => window.__csp));

// ----- Les formes que le panneau dessine en plus de l'ancien graphique : un clic sur la forme, un autre dessin.
const seen = new Set([first.types]);
for (const kind of ['radar', 'funnel']) {
  await app.locator(`${WIN} .gr-forme[data-type="${kind}"]`).click();
  const shape = await preview();
  check(`« ${WORDS.kinds[kind]} » se dessine : la forme est active, ECharts trace sa série, peinte`, shape.active === kind && shape.series >= 1 && shape.types.includes(kind) && shape.ink > 0.3 && !seen.has(shape.types), shape);
  seen.add(shape.types);
}
await lab.shotPanel(run, '3-forme');
check('toujours une seule demande du fichier (la bibliothèque reste chargée)', requests.length === 1, requests);

// ----- 3. « Ajouter » : le graphique dessiné dans le cadre, le modèle ne garde que sa définition.
await app.locator(`${WIN} .gr-forme[data-type="bar"]`).click();
await preview();
await click(`${WIN} .gr-primaire`);
await app.waitForFunction(() => document.querySelectorAll('.tiptap .editor-image-chart-placeholder.editor-image-chart-drawn img[src^="data:image/png"]').length === 1, null, { timeout: 25000 }).catch(() => {});
const inserted = await app.evaluate(() => {
  const frames = [...document.querySelectorAll('.tiptap .editor-image-chart-placeholder')].filter(node => !node.closest('.pp-slide-list'));
  const nodes = [...new DOMParser().parseFromString(Editor.getHTML(), 'text/html').querySelectorAll('img[data-chart-spec]')];
  return {
    frames: frames.map(node => ({ drawn: node.classList.contains('editor-image-chart-drawn'), src: (node.querySelector('img').getAttribute('src') || '').slice(0, 22) })),
    nodes: nodes.map(node => ({ spec: JSON.parse(node.getAttribute('data-chart-spec')), hasSrc: node.hasAttribute('src') })),
  };
});
await lab.shotPanel(run, '4-insere');
say('graphique posé :', JSON.stringify(inserted).slice(0, 600));
check('« Ajouter » ferme la fenêtre et le graphique est dessiné dans le cadre', !(await windowOpen()) && inserted.frames.length === 1 && inserted.frames[0].drawn && inserted.frames[0].src === 'data:image/png;base64,', inserted);
check('le modèle ne garde que la définition du module (v2, barres, la table, la dimension), jamais l\'image', inserted.nodes.length === 1 && !inserted.nodes[0].hasSrc
  && JSON.stringify(inserted.nodes[0].spec).includes('GfVentes') && JSON.stringify(inserted.nodes[0].spec).includes('"bar"'), inserted.nodes);
check('aucun avertissement de GFS ni de l\'aperçu, aucune erreur de page', warnings.filter(text => /^GFS|ChartMakeUi|pageerror/.test(text)).length === 0, warnings);
await lab.browser.close();
