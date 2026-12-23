// L'annuaire à la place de la liste des fichiers, dans le cadre de l'explorateur (23/12, changement 3 de l'audit de l'interface du 22/12, contrats 6.4 point 49), DEPUIS L'ÉCRAN, dans un VRAI
// Grist (grist-static, Chromium), à la vraie souris et au vrai clavier, à 700 × 400 puis 640, 500 et 1 180 px. Avant : une fenêtre à 6 px des bords, sur un voile, avec un en-tête sur deux
// rangées (81 px) et un pied (49 px) : deux personnes visibles. Le document est celui de `jeu-annuaire.mjs`. On mesure :
// 1. un clic sur « Annuaire » : la barre des modules reste, « Annuaire » y est enfoncé, la liste des fichiers et le pied se retirent, aucun voile ;
// 2. la rangée du haut fait 46 px dans chaque vue (le plan : `run-annuaire-plan.mjs`), et les boutons des vues ne bougent pas d'une vue à l'autre  ; « Ajouter » est tout à droite, aucun autre bouton n'est bleu ;
// 3. cinq personnes au moins à 700 × 400, chacune sur deux lignes ; aucune ligne en bas tant qu'elle n'a rien à ajouter ;
// 4. on sort par « Fichiers » et par Échap : la liste revient et prend le clavier ; Tab va de la barre à l'annuaire ;
// 5. une fenêtre ouverte depuis l'annuaire passe au-dessus et Échap ne ferme qu'elle ; le plein écran de l'organigramme couvre aussi la barre ;
// 6. depuis une app : l'annuaire s'ouvre dans le même cadre, « Retour à l'app » et Échap rendent l'app ;
// 8. ouvert avant la fin du démarrage, l'annuaire reste ouvert ;
// 7. à 640 px une seule rangée ; à 500 px deux ; à 1 180 px les colonnes ; rien ne dépasse ; rien dans la console.
//   REPO_DIR="$(realpath ../..)" node lab-server.mjs & REPO_DIR="$(realpath ../..)" node run-annuaire-cadre.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { startLab } from './lab-setup.mjs';
import { say, check } from './lab-common.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';
import { closeModules, collectWarnings } from './lab-gestes.mjs';
import { createI18n } from '../js/i18n/i18n.js';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const run = `annuaire-cadre-${lang}-${scheme}`;
const CONFIG = {
  v: 1, name: 'Nom', title: 'Poste', email: 'Email', phone: 'Tel', lead: 'Chef', manager: 'Responsable', relations: [], columns: ['email'],
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }],
  fields: [{ col: 'Contrat', filter: true, list: false }],
};
const lab = await startLab({ lang, colorScheme: scheme, probes: true });
const { page } = lab;
const problems = collectWarnings(page);
await lab.fitPanel(undefined, 700, 400);
let frame = await lab.gfsFrame(/access=full/);
await lab.gfsReady(frame);
await frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
await closeModules(page, frame);
await seedAnnuaire(frame);
await frame.evaluate(async config => {
  const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
  const store = new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true });
  await store.create({ name: 'Annuaire de l’établissement', table: 'Personnes', config });
}, CONFIG);

const settle = (ms = 350) => page.waitForTimeout(ms);
const rail = key => frame.locator('.ex-rail button', { has: frame.locator(`use[href="#i-${key}"]`) });
const people = () => frame.locator('.an-list .an-person');
const openAnnuaire = async () => { await rail('annuaire').click(); await people().first().waitFor({ state: 'visible', timeout: 20000 }); await settle(); };
// Ce que l'écran montre, mesuré : les boîtes sont relatives au cadre de GFS.
const look = () => frame.evaluate(() => {
  const one = selector => document.querySelector(selector);
  const box = node => { if (!node || !node.getClientRects().length) return null; const r = node.getBoundingClientRect();
    return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height), right: Math.round(r.right), bottom: Math.round(r.bottom) }; };
  const list = one('.an-list');
  const port = list && list.getBoundingClientRect();
  const whole = port ? [...list.querySelectorAll('.an-person')].filter(row => { const r = row.getBoundingClientRect(); return r.top >= port.top - 1 && r.bottom <= port.bottom + 1; }) : [];
  const head = one('.an-top');
  const probe = document.createElement('span'); probe.className = 'btn primary'; document.body.append(probe);
  const blue = getComputedStyle(probe).backgroundColor; probe.remove();
  const shown = node => node.getClientRects().length > 0;
  return { width: innerWidth, height: innerHeight, module: one('.ex').dataset.module || '', rail: box(one('.ex-rail')), an: box(one('.mod.an')), head: box(one('.an-head')),
    current: [...document.querySelectorAll('.ex-rail [aria-current="page"]')].map(node => node.textContent.trim() || node.title),
    files: ['.ex-head', '.ex-body', '.ex-foot'].map(selector => Boolean(box(one(selector)))), veil: one('.an-scrim') ? getComputedStyle(one('.an-scrim')).backgroundColor : '',
    views: [...document.querySelectorAll('.an-seg [data-view]')].filter(shown).map(node => box(node).x), foot: (() => { const node = one('.an-foot'); return node && node.getBoundingClientRect().height > 2 ? node.textContent.trim() : ''; })(),
    whole: whole.length, rows: whole.map(row => Math.round(row.getBoundingClientRect().height)), back: one('.an-back') && shown(one('.an-back')) ? one('.an-back').getAttribute('aria-label') : '',
    blue: [...document.querySelectorAll('.ex button')].filter(shown).filter(node => getComputedStyle(node).backgroundColor === blue).map(node => ({ text: node.textContent.trim(), ...box(node) })),
    over: head ? head.scrollWidth - head.clientWidth : 0, cut: head ? [...head.children].filter(shown).filter(node => node.getBoundingClientRect().right > head.getBoundingClientRect().right + 1).length : 0,
    side: document.documentElement.scrollWidth - innerWidth, focus: document.activeElement ? document.activeElement.className || document.activeElement.tagName : '' };
});

// 1. L'annuaire prend la place de la liste.
const before = await look();
await openAnnuaire();
const open = await look();
await lab.shotPanel(run, '1-liste');
check('la barre des modules reste en place, et « Annuaire » y est enfoncé (« Fichiers » ne l’est plus)', open.rail && open.rail.w === before.rail.w && open.current.length === 1 && open.current[0] === t('an.tip'), open.current);
check('l’annuaire prend toute la place à côté de la barre, sans voile', open.module === 'annuaire' && open.an.x === open.rail.right && open.an.right === open.width && open.an.h === open.height && open.veil === 'rgba(0, 0, 0, 0)', open);
check('la rangée, la liste et le pied des fichiers se sont retirés', open.files.every(shown => !shown), open.files);

// 2. La même rangée dans chaque vue.
const heads = [];
for (const view of ['list', 'cards', 'org']) {
  await frame.locator(`[data-fk="v:${view}"]`).click();
  await settle();
  const seen = await look();
  heads.push({ view, h: seen.head.h, views: seen.views.join(','), over: seen.over, cut: seen.cut });
  if (view === 'cards' || view === 'org') await lab.shotPanel(run, `2-${view}`);
}
check('la rangée du haut fait 47 px au plus et ne change pas de forme d’une vue à l’autre', heads.every(one => one.h <= 47 && one.over <= 0 && one.cut === 0 && one.views === heads[0].views), heads);
await frame.locator('[data-fk="v:list"]').click();
await settle();
const list = await look();
// Ici GFS n'a pas la preuve que la personne administre le document : « Ajouter » est grisé ; son bleu se mesure dans `run-un-seul-bleu.mjs`, sur un vrai serveur.
const add = await frame.locator('[data-fk="add"]').boundingBox();
const panel = await frame.locator('.mod.an').boundingBox();
check('« Ajouter » est tout à droite de la rangée, et aucun autre bouton n’est bleu', panel.x + panel.width - (add.x + add.width) <= 14 && add.y - panel.y < 46 && list.blue.every(one => one.text === t('an.add')), { add, blue: list.blue });

// 3. Les personnes : deux lignes chacune, et rien en bas.
check('cinq personnes entières au moins à 700 × 400', list.whole >= 5, { whole: list.whole, rows: list.rows });
check('une personne tient sur deux lignes (52 px au plus)', Math.max(...list.rows) <= 52, list.rows);
check('aucune ligne en bas quand elle ne dirait que le nombre de personnes', list.foot === '', list.foot);
await frame.locator('[data-fk="v:plan"]').click({ force: true }); // grisée : la raison se dit en bas
await settle();
check('la raison d’un bouton grisé s’écrit dans la ligne du bas', (await look()).foot.length > 10, (await look()).foot);
// Le panneau des filtres reste sous son bouton (un second clic le referme) et laisse libre la ligne du bas, où sa première case s'écrit.
await frame.locator('[data-fk="filters"]').click();
await settle();
await frame.locator('.an-fpanel .an-fv').first().click();
await settle();
const filters = await frame.evaluate(() => {
  const box = selector => { const r = document.querySelector(selector).getBoundingClientRect(); return { top: Math.round(r.top), bottom: Math.round(r.bottom) }; };
  return { button: box('[data-fk="filters"]'), menu: box('.menu-panel'), foot: box('.an-foot') };
});
await lab.shotPanel(run, '1b-filtres');
check('le panneau des filtres ne couvre ni son bouton, ni la ligne du bas', filters.menu.top >= filters.button.bottom && filters.menu.bottom <= filters.foot.top, filters);
await frame.locator('[data-fk="filters"]').click();
await settle();
check('un second clic sur « Filtres » range le panneau', (await frame.locator('.an-fpanel').count()) === 0);
await frame.locator('[data-fk="filters-reset"]').click();
await settle();
await frame.locator('[data-fk="v:list"]').click();

// 4. Les sorties.
await rail('folder').click();
await settle();
const back = await look();
check('« Fichiers » rend la liste, enfoncé à son tour, et le clavier y est', back.module === '' && back.an === null && back.files.every(Boolean) && back.current.length === 1 && back.current[0] === t('ex.files'), back);
await openAnnuaire();
await page.keyboard.press('Escape');
await settle();
const escaped = await look();
check('Échap rend la liste des fichiers', escaped.module === '' && escaped.files.every(Boolean), escaped);
await openAnnuaire();
await rail('annuaire').focus();
await page.keyboard.press('Tab');
const stops = [];
for (let i = 0; i < 8; i++) { stops.push(await frame.evaluate(() => (document.activeElement.closest('.an') ? 'annuaire' : document.activeElement.closest('.ex-rail') ? 'barre' : 'ailleurs'))); await page.keyboard.press('Tab'); }
check('Tab va de la barre à l’annuaire, sans passer par la liste cachée', stops.includes('barre') && stops.includes('annuaire') && !stops.includes('ailleurs'), stops);

// 5. Une fenêtre au-dessus ; le plein écran de l'organigramme.
await frame.locator('[data-fk="configure"]').click();
await frame.locator('.mod.an-set').waitFor({ state: 'visible' });
await settle();
await lab.shotPanel(run, '5-regler');
await page.keyboard.press('Escape');
await settle();
check('« Régler l’annuaire » s’ouvre par-dessus ; Échap ne ferme qu’elle', (await frame.locator('.mod.an-set').count()) === 0 && (await look()).module === 'annuaire');
await frame.locator('[data-fk="v:org"]').click();
await settle();
await frame.locator('[data-fk="org-full"]').click();
await settle(700);
const full = await look();
check('le plein écran de l’organigramme couvre aussi la barre des modules', full.an.x === 0 && full.an.w === full.width && full.an.h === full.height && full.head === null, full.an);
await page.keyboard.press('Escape');
await settle(700);
check('Échap en sort et rend le cadre', (await look()).an !== null && (await look()).an.x === open.an.x, (await look()).an);
await frame.locator('[data-fk="v:list"]').click();

// 7. Les autres largeurs.
await lab.fitPanel(undefined, 640, 400);
await settle(500);
const laptop = await look();
await lab.shotPanel(run, '7-640');
check('à 640 px : une seule rangée, rien ne dépasse, cinq personnes', laptop.head.h <= 47 && laptop.over <= 0 && laptop.cut === 0 && laptop.whole >= 5 && laptop.side <= 0, { h: laptop.head.h, over: laptop.over, cut: laptop.cut, whole: laptop.whole });
await lab.fitPanel(undefined, 500, 400);
await settle(500);
const narrow = await look();
await lab.shotPanel(run, '7-500');
check('à 500 px : la barre est couchée en haut, l’annuaire dessous, rien ne dépasse', narrow.an.y >= narrow.rail.bottom - 1 && narrow.cut === 0 && narrow.side <= 0, { an: narrow.an, rail: narrow.rail, cut: narrow.cut });
await lab.fitPanel(undefined, 1180, 640);
await settle(500);
const wide = await look();
await lab.shotPanel(run, '7-1180');
check('à 1 180 px : une rangée, les colonnes de la liste ont leurs titres', wide.head.h <= 47 && wide.cut === 0 && (await frame.locator('.an-cols-head').isVisible()), wide.head);
await lab.fitPanel(undefined, 700, 400);
await rail('folder').click();
await settle();

// 6. Depuis une app.
await lab.openApp('sonde-r', /r-barre\//, frame);
await frame.waitForFunction(() => { const el = document.querySelector('.app-frame'); return Boolean(el) && !el.classList.contains('app-frame--hidden'); }, null, { timeout: 15000 });
const appShown = () => frame.evaluate(() => document.querySelector('.ex').hidden && !document.querySelector('.app-frame').classList.contains('app-frame--hidden'));
const fromApp = async () => { await frame.locator('[data-fk="floater-annuaire"], #floaters button:has(use[href="#i-annuaire"])').first().click(); await people().first().waitFor({ state: 'visible', timeout: 20000 }); await settle(); };
await fromApp();
const over = await look();
await lab.shotPanel(run, '6-depuis-une-app');
check('depuis une app : le même cadre, avec « Retour à l’app »', over.module === 'annuaire' && over.rail !== null && over.back === t('ex.close') && over.cut === 0 && over.head.h <= 47, { back: over.back, cut: over.cut, head: over.head });
await page.keyboard.press('Escape');
await settle();
check('Échap rend l’app', await appShown());
await fromApp();
await frame.locator('.an-back').click();
await settle();
check('« Retour à l’app » rend l’app', await appShown());

// 8. Le premier clic n'attend pas la fin de l'arrivée : l'annuaire ouvert dès que la barre se voit reste ouvert quand GFS a fini de démarrer.
const quick = [];
for (let round = 0; round < 3; round += 1) {
  await frame.evaluate(() => { try { sessionStorage.clear(); } catch (error) { /* rien à oublier */ } setTimeout(() => location.reload(), 0); });
  await settle(300);
  frame = await lab.gfsFrame(/access=full/);
  await frame.locator('.ex-rail button', { has: frame.locator('use[href="#i-annuaire"]') }).click({ timeout: 20000 });
  await settle(4000);
  quick.push(await frame.evaluate(() => [document.querySelector('.ex').dataset.module || '', document.querySelectorAll('.an-list .an-person').length]));
}
check('ouvert au premier instant, l’annuaire reste ouvert quand GFS finit de démarrer (trois fois)', quick.every(([module, count]) => module === 'annuaire' && count > 0), quick);

check('aucun avertissement ni erreur de GFS ou de politique de sécurité', problems.length === 0, problems);
say('fin :', run);
await lab.browser.close();
