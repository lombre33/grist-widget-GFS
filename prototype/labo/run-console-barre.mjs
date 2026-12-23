// La console « Fichiers » fixée en bas de GFS, devant une app ouverte et sa barre (contrats 6.4 point 50 ; la barre : 5.2 point 7), dans un vrai Grist (grist-static) avec la sonde R (labo/sondes/r-barre/),
// qui note la zone que la barre recouvre. À 700 × 400, à la vraie souris et au vrai clavier. Ce que la passe mesure : le panneau posé, la scène perd SA hauteur et la barre, qui est dans la scène, reste
// centrée sur son bord et dit à l'app exactement la zone qu'elle recouvre ; au bord du bas elle se pose au-dessus du panneau et jamais dessus ; les coins de l'app restent cliquables ; le panneau reçoit
// le clavier et une commande tapée y part ; fermé, la page et la barre retrouvent leur place d'avant. LAB_LANG=fr|en, LAB_SCHEME=light|dark.
import { startLab } from './lab-setup.mjs';
import { say, check } from './lab-common.mjs';
import { collectWarnings, waiter } from './lab-gestes.mjs';
import { chooseBarEdge } from './reglages-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const RUN = `console-barre-${lang}-${scheme}`;
const GAP = 4;
const near = (a, b, tolerance = 1) => Math.abs(a - b) <= tolerance;

const lab = await startLab({ lang, colorScheme: scheme, probes: true });
const { page } = lab;
const warnings = collectWarnings(page);
await lab.fitPanel(undefined, 700, 400);
const frame = await lab.gfsFrame(/access=full/);
await lab.gfsReady(frame);
const waitFor = waiter(page, 60);

const probe = target => target.evaluate(() => ({ contextes: [], evenements: [], reponses: [], erreurs: [], clics: {}, ...JSON.parse((document.body && document.body.dataset.sonde) || '{}') }));
let app = null;
const openProbe = async () => {
  await lab.openApp('sonde-r', /r-barre\//, frame);
  for (let i = 0; i < 60 && !app; i++) {
    const found = page.frames().filter(f => /r-barre\//.test(f.url()) && !f.isDetached());
    app = found.length ? found.at(-1) : null;
    if (!app) await page.waitForTimeout(250);
  }
  await waitFor('le contexte', async () => (await probe(app)).contextes.length >= 1);
  await frame.waitForFunction(() => { const el = document.querySelector('.app-frame'); return Boolean(el) && !el.classList.contains('app-frame--hidden'); }, null, { timeout: 15000 });
};
const askContext = async () => {
  const before = (await probe(app)).contextes.length;
  await app.evaluate(() => window.sondeR.contexte());
  await waitFor('le contexte demandé', async () => (await probe(app)).contextes.length > before);
  return (await probe(app)).contextes.at(-1);
};
const measure = () => frame.evaluate(() => {
  const box = selector => { const node = document.querySelector(selector); if (!node || !node.getClientRects().length) return null; const r = node.getBoundingClientRect(); return { x: r.left, y: r.top, largeur: r.width, hauteur: r.height, bottom: r.bottom }; };
  const stage = box('#stage');
  const bar = box('#floaters');
  return { stage, bar, dock: box('.cs-dock'), frames: box('#frames'), appFrame: box('.app-frame'), page: document.body.getBoundingClientRect().height,
    edge: document.getElementById('floaters').dataset.edge };
});
const expectedBarre = (edge, bar, stage) => {
  const x0 = Math.max(0, Math.round(bar.x - stage.x) - GAP);
  const y0 = Math.max(0, Math.round(bar.y - stage.y) - GAP);
  const x1 = Math.min(stage.largeur, Math.round(bar.x - stage.x + bar.largeur) + GAP);
  const y1 = Math.min(stage.hauteur, Math.round(bar.y - stage.y + bar.hauteur) + GAP);
  return [edge, x0, y0, x1 - x0, y1 - y0].join(',');
};
const flat = b => (b ? [b.bord, b.zone.x, b.zone.y, b.zone.largeur, b.zone.hauteur].join(',') : null);
const reachable = async id => { try { await app.locator(`#${id}`).click({ trial: true, timeout: 1500 }); return true; } catch (error) { return false; } };
const overlap = (a, b) => a.x < b.x + b.largeur && a.x + a.largeur > b.x && a.y < b.y + b.hauteur && a.y + a.hauteur > b.y;
const rectIn = id => app.evaluate(i => { const r = document.getElementById(i).getBoundingClientRect(); return { x: r.left, y: r.top, largeur: r.width, hauteur: r.height }; }, id);
// Un coin est cliquable exactement quand la zone que la barre a dite à l'app ne le recouvre pas (une scène plus courte peut rendre la barre à deux colonnes, qui couvre alors les coins de son côté).
const corners = async zone => Object.fromEntries(await Promise.all(['nw', 'ne', 'sw', 'se'].map(async id => [id, { reachable: await reachable(id), covered: overlap(await rectIn(id), zone) }])));
const agrees = found => Object.values(found).every(corner => corner.reachable === !corner.covered);

// ---------- 1. le départ : l'app ouverte, la barre à gauche, pas de panneau ----------
await openProbe();
let m = await measure();
let barre = (await askContext()).barre;
const cornersBefore = await corners(barre.zone);
say('au départ :', { stage: m.stage, bar: m.bar, barre });
check('à 700 × 400, l\'app ouverte, la barre est à gauche, aucun panneau', near(m.stage.largeur, 700) && near(m.stage.hauteur, 400) && !m.dock && m.edge === 'gauche', m);
check('la zone que l\'app a reçue est celle de la barre mesurée', flat(barre) === expectedBarre('gauche', m.bar, m.stage), [flat(barre), expectedBarre('gauche', m.bar, m.stage)]);

// ---------- 2. la console fixée en bas, devant l'app ----------
await frame.locator('#floater-console').click();
await frame.locator('.mod.cs').waitFor({ state: 'visible' });
await frame.locator('[data-fk=tab-files]').click();
await frame.locator('[data-fk=dock]').click();
await frame.locator('.cs-dock').waitFor({ state: 'visible' });
await frame.locator('.mod.cs').waitFor({ state: 'detached' });
await page.waitForTimeout(500);
m = await measure();
barre = (await askContext()).barre;
say('panneau posé :', { stage: m.stage, dock: m.dock, bar: m.bar, appFrame: m.appFrame, barre });
check('la scène perd la hauteur du panneau et rien d\'autre : scène + panneau = page', near(m.stage.hauteur + m.dock.hauteur, m.page, 2) && near(m.stage.largeur, 700) && m.dock.hauteur >= 120, [m.stage, m.dock, m.page]);
check('les cadres des apps suivent la scène : l\'app ouverte a la hauteur de la scène', near(m.frames.hauteur, m.stage.hauteur) && near(m.appFrame.hauteur, m.stage.hauteur), [m.frames, m.appFrame]);
check('la barre reste à gauche, centrée sur la scène rétrécie, sans toucher le panneau', near(m.bar.x - m.stage.x, GAP) && near(m.bar.y + m.bar.hauteur / 2 - m.stage.y, m.stage.hauteur / 2, 1.5) && m.bar.bottom <= m.dock.y + 0.5, [m.bar, m.stage, m.dock]);
check('l\'app a reçu la nouvelle zone que la barre recouvre', flat(barre) === expectedBarre('gauche', m.bar, m.stage), [flat(barre), expectedBarre('gauche', m.bar, m.stage)]);
const cornersAfter = await corners(barre.zone);
check('un coin de l\'app est cliquable exactement quand la zone dite à l\'app ne le recouvre pas, avant comme après', agrees(cornersBefore) && agrees(cornersAfter) && Object.values(cornersAfter).some(corner => corner.reachable), [cornersBefore, cornersAfter]);
await lab.shotPanel(RUN, '1-panneau-a-gauche', frame);

// le panneau a le clavier ; une commande tapée y part, l'app ne la reçoit pas
const eventsBefore = (await probe(app)).evenements.length;
await frame.locator('.cs-dock .cs-cmd').click();
await page.keyboard.type('pwd', { delay: 5 });
await page.keyboard.press('Enter');
await frame.waitForFunction(() => document.querySelectorAll('.cs-dock .cs-log .cs-line').length >= 2, null, { timeout: 15000 });
check('une commande tapée dans le panneau part (le journal la dit) et la sonde de l\'app ne reçoit rien de plus', (await frame.locator('.cs-dock .cs-log .cs-line').allInnerTexts()).some(line => line.trim() === '/') && (await probe(app)).evenements.length === eventsBefore);

// ---------- 3. la barre au bord du bas : au-dessus du panneau, jamais dessus ----------
await chooseBarEdge(frame, 'bas');
await page.waitForTimeout(500);
m = await measure();
barre = (await askContext()).barre;
say('barre en bas :', { stage: m.stage, dock: m.dock, bar: m.bar, barre });
check('la barre en bas se pose à 4 px du bas de la SCÈNE, donc au-dessus du panneau, et centrée', m.edge === 'bas' && near(m.stage.y + m.stage.hauteur - (m.bar.y + m.bar.hauteur), GAP) && m.bar.bottom <= m.dock.y + 0.5 && near(m.bar.x + m.bar.largeur / 2 - m.stage.x, m.stage.largeur / 2, 1.5), [m.bar, m.stage, m.dock]);
check('l\'app a reçu la zone du bas', flat(barre) === expectedBarre('bas', m.bar, m.stage), [flat(barre), expectedBarre('bas', m.bar, m.stage)]);
check('le panneau reste atteignable à la vraie souris (aucune barre dessus)', await frame.locator('.cs-dock .cs-cmd').click({ trial: true, timeout: 3000 }).then(() => true, () => false));
await lab.shotPanel(RUN, '2-panneau-barre-en-bas', frame);

// ---------- 4. fermé : la page et la barre retrouvent leur place ----------
await frame.locator('.cs-dock [data-act=close]').click();
await frame.locator('.cs-dock').waitFor({ state: 'detached' });
await page.waitForTimeout(500);
m = await measure();
barre = (await askContext()).barre;
check('fermé, la scène reprend les 400 px et la barre reste en bas, à 4 px du bord', !m.dock && near(m.stage.hauteur, 400) && near(m.stage.y + m.stage.hauteur - (m.bar.y + m.bar.hauteur), GAP) && flat(barre) === expectedBarre('bas', m.bar, m.stage), [m.stage, m.bar, flat(barre)]);
await frame.evaluate(() => localStorage.removeItem('gfs.barre'));
const unexpected = warnings.filter(text => !/barre\.masquer refusé/.test(text));
check('aucun avertissement de GFS pendant la passe', unexpected.length === 0, unexpected.map(text => text.slice(0, 140)));
await lab.browser.close();
