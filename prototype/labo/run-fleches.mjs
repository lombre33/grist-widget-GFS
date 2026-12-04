// Les flèches « précédent / suivant » (js/shell/place-steps.js, js/broker/place-moves.js ; contrats 5.2 point 7 et 6.4 point 19 ; demande du porteur, 04/12), dans un vrai Grist (grist-static), à 700 × 400, à la vraie
// souris et au vrai clavier. Les deux apps sont les sondes O (labo/sondes/o-ouvrir/) et Q. Mesuré : les deux flèches dans l'explorateur (à gauche du fil d'Ariane) et dans la barre (en tête), grisées sans endroit
// avant ou après (jamais masquées ; un clic dit pourquoi) ; la navigation entre vues de l'explorateur, un pas en arrière, un pas en avant ; le clic droit qui liste les endroits (le plus récent en haut, celui où l'on est marqué
// « ici », un clic y va) ; un fichier ouvert dans l'app, le retour à l'explorateur, l'aller à nouveau au fichier ; aucun endroit « de passage » quand on ouvre un fichier alors qu'un autre est affiché ; aller ailleurs
// coupe l'« après » ; 20 endroits au plus ; l'historique gardé sur l'onglet (rechargement) et effacé quand « Rouvrir au rechargement » est coupé ; le coût d'une note ; la géométrie de la barre à 700 × 400 ; la lisibilité
// (4,5:1) ; la console de GFS muette. Mesuré sous Chromium seulement.
// LAB_LANG=fr|en, LAB_SCHEME=light|dark.
import { startLab } from './lab-setup.mjs';
import { say, check, probeDeclares, contrastAudit } from './lab-common.mjs';
import { isGfsWarning } from './sondes-muettes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const fr = lang === 'fr';
const run = `fleches-${lang}-${scheme}`;
const WORD = fr
  ? { back: /^Précédent/, forward: /^Suivant/, list: 'Endroits visités', here: 'ici', noBack: /Il n’y a rien avant/, noForward: /Il n’y a rien après/, me: 'Moi', recent: 'Récents', fav: 'Favoris' }
  : { back: /^Back/, forward: /^Forward/, list: 'Places visited', here: 'here', noBack: /There is nothing before/, noForward: /There is nothing after/, me: 'Me', recent: 'Recent', fav: 'Favorites' };
const ACCEPTS = [probeDeclares('sonde-o', { ouverture: { fichier: true, nouveau: true } }), probeDeclares('sonde-q', { ouverture: { fichier: true, nouveau: true } })];
// Le labo seul : le contrôleur de GFS est posé sur `window` pour lire l'historique (le dépôt n'est pas touché).
const EXPOSE = { fichier: 'gfs.js', de: 'controller.start().catch(', vers: 'window.__gfs = controller;\ncontroller.start().catch(' };
const lab = await startLab({ lang, colorScheme: scheme, probes: true, patches: [...ACCEPTS, EXPOSE] });
await lab.fitPanel(undefined, 700, 400);
const { page } = lab;
const warnings = [];
page.on('console', m => { if (m.type() === 'warning' && isGfsWarning(m.text())) warnings.push(m.text()); });

const now = Math.floor(Date.now() / 1000);
await lab.frame.evaluate(async stamp => {
  const columns = [{ id: 'Nom', type: 'Text' }, { id: 'Type', type: 'Text' }, { id: 'DateModif', type: 'DateTime' }];
  await grist.docApi.applyUserActions([['AddTable', 'SondeO_Fichiers', columns], ['AddTable', 'SondeQ_Fichiers', columns]]);
  const names = ['Premier', 'Deuxième', 'Troisième'];
  await grist.docApi.applyUserActions([
    ['BulkAddRecord', 'SondeO_Fichiers', names.map(() => null), { Nom: names, Type: names.map(() => 'document'), DateModif: names.map((_, i) => stamp - 60 - i * 10) }],
    ['BulkAddRecord', 'SondeQ_Fichiers', [null], { Nom: ['Projet Q'], Type: ['projet'], DateModif: [stamp - 30] }],
  ]);
}, now);
await lab.frame.evaluate(() => location.reload());
await page.waitForTimeout(1000);
let frame = await lab.gfsFrame(/access=full/);
await lab.gfsReady(frame);
await page.waitForTimeout(800);

const O = /o-ouvrir\//;
const frameOf = re => page.frames().find(f => re.test(f.url()));
const readProbe = f => f.evaluate(() => JSON.parse(document.body.dataset.sonde || '{}')).catch(() => ({}));
const waitFor = async (label, test, tries = 80) => {
  for (let i = 0; i < tries; i++) {
    if (await test()) return true;
    await page.waitForTimeout(100);
  }
  say(`(pas arrivé : ${label})`);
  return false;
};
const ready = re => waitFor(`le contexte de ${re}`, async () => { const f = frameOf(re); return Boolean(f) && (await readProbe(f)).contexte === true; });
const shot = name => lab.shotPanel(run, name, frame);
const ex = () => frame.locator('.ex');
const toast = () => frame.locator('#toast');
const row = text => frame.locator('.ls-row', { hasText: text }).first();
const menu = () => frame.locator('.menu-opened');
const exBack = () => frame.locator('.ex-steps .tb').nth(0);
const exForward = () => frame.locator('.ex-steps .tb').nth(1);
const dockBack = () => frame.locator('#floater-back');
const dockForward = () => frame.locator('#floater-forward');
const rectOf = selector => frame.evaluate(sel => { const r = document.querySelector(sel).getBoundingClientRect(); return { left: r.left, top: r.top, right: r.right, bottom: r.bottom, width: r.width, height: r.height }; }, selector);
const near = (a, b, tolerance = 0.6) => Math.abs(a - b) <= tolerance;
// L'historique tel que GFS le tient : du plus récent au plus ancien, `*` devant celui où la personne est.
const history = () => frame.evaluate(() => window.__gfs.resume.places.list().map(({ record, current }) => `${current ? '*' : ''}${record.lieu === 'fichier' ? record.name : `${record.view}:${record.path || ''}`}`));
const stored = () => frame.evaluate(() => Object.keys(sessionStorage).filter(key => key.startsWith('gfs.historique.')).map(key => ({ key, size: sessionStorage.getItem(key).length })));
const armed = async (button, expected) => (await button.getAttribute('aria-disabled')) === String(!expected) && (await button.getAttribute('data-empty')) === String(!expected);
const showExplorer = async () => { if (!(await ex().isVisible())) await frame.locator('#floater-files').click(); await ex().waitFor({ state: 'visible' }); };
const goView = async view => { await showExplorer(); await frame.locator(`.tr-row[data-view="${view}"]`).first().click(); await page.waitForTimeout(150); };
const goRoot = async () => { await showExplorer(); await frame.locator('.tr-row[data-path=""]').first().click(); await row('Premier').waitFor(); await page.waitForTimeout(150); };
const openFromExplorer = async name => { await goRoot(); await row(name).dblclick(); await waitFor(`${name} ouvert`, async () => !(await ex().isVisible())); await frame.locator('#floaters').waitFor({ state: 'visible' }); };

await lab.openApp('sonde-o', O, frame);
await lab.openApp('sonde-q', /q-liens\//, frame);
await showExplorer();
await goRoot();

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 1. l\'explorateur : deux flèches à gauche du fil d\'Ariane, grisées sans endroit avant ni après ===');
const seeds = await history();
check('au départ un seul endroit est retenu : la racine', seeds.length === 1 && seeds[0] === '*folder:', seeds);
const names = await frame.evaluate(() => [...document.querySelectorAll('.ex-steps .tb')].map(b => ({ label: b.getAttribute('aria-label'), title: b.title, text: b.textContent.trim(), icons: b.querySelectorAll('svg').length })));
check('deux boutons à icône seule, nommés « Précédent » et « Suivant » (nom = info-bulle)', names.length === 2 && WORD.back.test(names[0].label) && WORD.forward.test(names[1].label) && names.every(n => n.title === n.label && n.text === '' && n.icons === 1), names);
check('les deux sont grisés (jamais masqués) : rien avant, rien après', (await armed(exBack(), false)) && (await armed(exForward(), false)));
const bar = await frame.evaluate(() => { const s = document.querySelector('.ex-steps').getBoundingClientRect(); const c = document.querySelector('.ex-nav-row .crumbs').getBoundingClientRect(); const r = document.querySelector('.ex-nav-row').getBoundingClientRect(); return { stepsLeft: s.left, stepsRight: s.right, crumbsLeft: c.left, rowLeft: r.left, rowRight: r.right, crumbsRight: c.right }; });
check('les flèches sont à gauche du fil d\'Ariane, qui reste dans la rangée', bar.stepsRight <= bar.crumbsLeft + 0.5 && bar.stepsLeft >= bar.rowLeft - 0.5 && bar.crumbsRight <= bar.rowRight + 0.5, bar);
const sized = await frame.evaluate(() => [...document.querySelectorAll('.ex-steps .tb')].map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
check('chaque flèche mesure 28 px de haut au moins', sized.every(([w, h]) => w >= 24 && h >= 28), sized);
await exBack().click({ force: true });
await toast().waitFor({ state: 'visible' });
check('un clic sur « Précédent » grisé dit pourquoi', WORD.noBack.test(await toast().innerText()), await toast().innerText());
await toast().waitFor({ state: 'hidden', timeout: 9000 }).catch(() => {});
await exForward().click({ force: true });
await toast().waitFor({ state: 'visible' });
check('un clic sur « Suivant » grisé dit pourquoi', WORD.noForward.test(await toast().innerText()), await toast().innerText());
await toast().waitFor({ state: 'hidden', timeout: 9000 }).catch(() => {});
check('ces clics n\'ont rien ajouté à l\'historique', (await history()).length === 1);
await shot('1-explorateur-depart');

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 2. naviguer dans l\'explorateur : Récents, Favoris, puis un pas en arrière et en avant ===');
await goView('recent');
await goView('fav');
const three = await history();
check('trois endroits, le plus récent en haut : Favoris, Récents, la racine', three.length === 3 && three[0] === '*fav:' && three[1] === 'recent:' && three[2] === 'folder:', three);
check('« Précédent » est dégrisé, « Suivant » grisé', (await armed(exBack(), true)) && (await armed(exForward(), false)));
await exBack().click();
await page.waitForTimeout(250);
check('un clic sur « Précédent » ramène à Récents (le dossier de l\'arborescence l\'indique), sans rien déposer', (await frame.locator('.tr-row[data-view="recent"]').first().getAttribute('aria-current')) === 'true' && (await history())[1] === '*recent:' && (await history()).length === 3, await history());
check('« Suivant » est maintenant dégrisé', await armed(exForward(), true));
await exBack().click();
await page.waitForTimeout(250);
check('un second pas en arrière : la racine, « Précédent » regrisé', (await frame.locator('.tr-row[data-path=""]').first().getAttribute('aria-current')) === 'true' && (await armed(exBack(), false)));
await exForward().click();
await exForward().click();
await page.waitForTimeout(250);
check('deux pas en avant : Favoris, « Suivant » regrisé', (await frame.locator('.tr-row[data-view="fav"]').first().getAttribute('aria-current')) === 'true' && (await armed(exForward(), false)));

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 3. le clic droit sur une flèche : la liste des endroits, un clic y va ===');
await exBack().click({ button: 'right', force: true });
await menu().waitFor({ state: 'visible' });
const listed = await menu().locator('.menu-item').evaluateAll(list => list.map(item => ({ label: item.querySelector('.menu-label').textContent.trim(), current: item.getAttribute('aria-current') === 'true', word: (item.querySelector('.sr-only') || {}).textContent || '' })));
check('la liste a trois lignes, le plus récent en haut (Favoris, Récents, Moi)', listed.length === 3 && listed[0].label === WORD.fav && listed[1].label === WORD.recent && listed[2].label === WORD.me, listed);
check('l\'endroit où l\'on est (Favoris) est marqué (aria-current) et porte le mot « ici » pour un lecteur d\'écran', listed[0].current && !listed[1].current && new RegExp(WORD.here).test(listed[0].word), listed);
const head = await menu().evaluate(m => m.querySelector('.menu-title').textContent.trim());
check('le menu a pour titre « Endroits visités »', head === WORD.list, head);
const edge = await frame.evaluate(() => { const m = document.querySelector('.menu-opened').getBoundingClientRect(); const s = document.getElementById('stage').getBoundingClientRect(); return m.left >= s.left - 0.5 && m.right <= s.right + 0.5 && m.top >= s.top - 0.5 && m.bottom <= s.bottom + 0.5; });
check('le menu tient dans le cadre', edge);
await shot('2-liste-explorateur');
const audit = await contrastAudit(frame, '.menu-opened');
check('chaque texte de la liste se lit à 4,5:1 au moins', audit.failures.length === 0 && audit.seen >= 3, audit);
await menu().locator('.menu-item', { hasText: WORD.me }).first().click();
await page.waitForTimeout(300);
const afterJump = await history();
check('un clic sur « Moi » y va : le curseur est sur la racine, les deux autres restent « après »', afterJump.length === 3 && afterJump[2].startsWith('*') && (await armed(exBack(), false)) && (await armed(exForward(), true)), afterJump);
await exBack().click({ button: 'right', force: true });
await menu().waitFor({ state: 'visible' });
await page.keyboard.press('Escape');
await menu().waitFor({ state: 'detached' });
check('Échap referme la liste', !(await menu().count()));

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 4. un fichier ouvert dans l\'app : la barre porte les deux flèches, aller à un nouvel endroit coupe l\'« après » ===');
await openFromExplorer('Premier');
await ready(O);
// L'endroit se note quand l'ouverture est finie (le fichier est dans l'app) : on l'attend, la liste ne se lit pas avant.
await waitFor('Premier noté', async () => (await history())[0] === '*Premier');
const afterOpen = await history();
check('ouvrir « Premier » depuis la racine coupe Récents et Favoris : [Premier, racine]', afterOpen.length === 2 && afterOpen[0] === '*Premier' && afterOpen[1] === 'folder:', afterOpen);
const order = await frame.evaluate(() => [...document.querySelectorAll('#floaters .floater:not([hidden])')].map(b => b.id));
check('les flèches ouvrent la barre : « Précédent » puis « Suivant » avant « Fichiers »', order[0] === 'floater-back' && order[1] === 'floater-forward' && order[2] === 'floater-files', order);
const dockNames = await frame.evaluate(() => ['floater-back', 'floater-forward'].map(id => { const b = document.getElementById(id); return { label: b.getAttribute('aria-label'), title: b.title, text: b.textContent.trim(), icons: b.querySelectorAll('svg').length }; }));
check('icône seule, nom = info-bulle, comme les autres boutons de la barre', dockNames.length === 2 && WORD.back.test(dockNames[0].label) && WORD.forward.test(dockNames[1].label) && dockNames.every(n => n.title === n.label && n.text === '' && n.icons === 1), dockNames);
check('« Précédent » est dégrisé, « Suivant » grisé', (await armed(dockBack(), true)) && (await armed(dockForward(), false)));
const sizes = await frame.evaluate(() => [...document.querySelectorAll('#floaters .floater:not([hidden])')].map(b => { const r = b.getBoundingClientRect(); return [Math.round(r.width), Math.round(r.height)]; }));
check('chaque bouton de la barre mesure toujours 28 × 28 px', sizes.every(([w, h]) => w === 28 && h === 28), sizes);
const barBox = await rectOf('#floaters');
const stage = await frame.evaluate(() => { const r = document.getElementById('stage').getBoundingClientRect(); return { top: r.top, bottom: r.bottom, left: r.left }; });
check('la barre tient en hauteur dans le cadre de 400 px, centrée sur le bord gauche', barBox.top >= stage.top - 0.5 && barBox.bottom <= stage.bottom + 0.5 && near(barBox.left - stage.left, 4), { barre: barBox, cadre: stage });
await shot('3-barre');

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 5. de la barre : retour à l\'explorateur, puis de l\'explorateur : retour au fichier ===');
await dockBack().click();
await ex().waitFor({ state: 'visible' });
check('« Précédent » (barre) ramène à l\'explorateur, à la racine', (await frame.locator('.tr-row[data-path=""]').first().getAttribute('aria-current')) === 'true' && (await history())[1] === '*folder:', await history());
check('dans l\'explorateur : « Précédent » grisé, « Suivant » dégrisé', (await armed(exBack(), false)) && (await armed(exForward(), true)));
await exForward().click();
await waitFor('Premier revenu', async () => !(await ex().isVisible()));
await ready(O);
check('« Suivant » (explorateur) rouvre « Premier » dans l\'app', (await history())[0] === '*Premier' && Boolean(frameOf(O)), await history());
check('la barre est de retour, « Suivant » grisé', (await frame.locator('#floaters').isVisible()) && (await armed(dockForward(), false)));

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 6. aucun endroit de passage : ouvrir « Deuxième » alors que « Premier » est affiché ===');
await openFromExplorer('Deuxième');
await ready(O);
await waitFor('Deuxième noté', async () => (await history())[0] === '*Deuxième');
const six = await history();
check('exactement [Deuxième, racine, Premier, racine] : ni explorateur de passage, ni doublon', six.length === 4 && six[0] === '*Deuxième' && six[2] === 'Premier' && six[1] === 'folder:' && six[3] === 'folder:', six);
await dockBack().click({ button: 'right', force: true });
await menu().waitFor({ state: 'visible' });
const sixList = await menu().locator('.menu-item').evaluateAll(list => list.map(item => (item.querySelector('.menu-label') || item).textContent.trim()));
check('le clic droit sur la barre montre les quatre endroits, le plus récent en haut', sixList.length === 4 && sixList[0] === 'Deuxième' && sixList[2] === 'Premier', sixList);
const side = await frame.evaluate(() => { const m = document.querySelector('.menu-opened').getBoundingClientRect(); const b = document.getElementById('floaters').getBoundingClientRect(); const s = document.getElementById('stage').getBoundingClientRect(); return { apart: m.left >= b.right - 0.5, inside: m.right <= s.right + 0.5 && m.top >= s.top - 0.5 && m.bottom <= s.bottom + 0.5 }; });
check('la liste s\'ouvre à côté de la barre sans la recouvrir, dans le cadre', side.apart && side.inside, side);
await shot('4-liste-barre');
await menu().locator('.menu-item', { hasText: 'Premier' }).first().click();
await waitFor('Premier rouvert', async () => (await history()).some(item => item === '*Premier'));
await page.waitForTimeout(500);
await ready(O);
const seven = await history();
check('un clic sur « Premier » dans la liste y va : le curseur y est, rien n\'a été ajouté', seven.length === 4 && seven[2] === '*Premier', seven);
check('la barre montre « Précédent » et « Suivant » dégrisés', (await armed(dockBack(), true)) && (await armed(dockForward(), true)));

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 7. au clavier : Tab jusqu\'à la flèche, Entrée, et le menu contextuel ===');
await dockBack().focus();
check('« Précédent » reçoit le focus et le montre (anneau)', (await frame.evaluate(() => document.activeElement && document.activeElement.id)) === 'floater-back');
await page.keyboard.press('Shift+F10');
await menu().waitFor({ state: 'visible' });
check('Maj+F10 ouvre la liste des endroits sur la flèche', (await menu().locator('.menu-item').count()) === 4);
await page.keyboard.press('Escape');
await menu().waitFor({ state: 'detached' });
check('Échap referme la liste et rend le clavier à la flèche', (await frame.evaluate(() => document.activeElement && document.activeElement.id)) === 'floater-back');
await dockBack().focus();
await page.keyboard.press('Enter');
await ex().waitFor({ state: 'visible' });
check('Entrée sur « Précédent » ramène à l\'endroit d\'avant (la racine, le plus ancien)', (await history())[3] === '*folder:', await history());

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 8. vingt endroits au plus ===');
const cycle = ['recent', 'fav', 'shared', 'trash'];
for (let i = 0; i < 26; i++) await goView(cycle[i % cycle.length]);
const capped = await history();
check('26 déplacements : vingt endroits, pas un de plus', capped.length === 20, capped.length);
check('le plus récent est en haut, marqué ; le plus ancien (la racine, « Premier »…) est sorti', capped[0].startsWith('*') && !capped.includes('Premier') && !capped.includes('*Premier'), capped);
const sizesStored = await stored();
check('l\'onglet retient l\'historique, moins de 4 Ko', sizesStored.length === 1 && sizesStored[0].size < 4096, sizesStored);
const cost = await frame.evaluate(() => {
  const places = window.__gfs.resume.places;
  const a = { v: 1, who: window.__gfs.identity || '', lieu: 'explorateur', view: 'recent', path: '' };
  const b = { ...a, view: 'fav' };
  const start = performance.now();
  for (let i = 0; i < 400; i++) places.note(i % 2 ? a : b);
  return (performance.now() - start) / 400;
});
check('noter un endroit coûte moins de 0,5 ms (écriture sur l\'onglet comprise)', cost < 0.5, `${cost.toFixed(4)} ms`);
await page.waitForTimeout(300);

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 9. le rechargement de la page : l\'historique revient, grisé là où il n\'y a rien ===');
await goView('recent');
const before = await history();
await frame.evaluate(() => location.reload());
await page.waitForTimeout(1500);
frame = await lab.gfsFrame(/access=full/);
await lab.gfsReady(frame);
await page.waitForTimeout(1200);
await ex().waitFor({ state: 'visible' });
const after = await history();
check('après le rechargement la liste est la même (20 endroits, même curseur)', JSON.stringify(after.slice(0, 20)) === JSON.stringify(before), { avant: before.length, apres: after.length });
check('« Précédent » est dégrisé, « Suivant » grisé (on était au plus récent)', (await armed(exBack(), true)) && (await armed(exForward(), false)));
await exBack().click();
await page.waitForTimeout(300);
check('un pas en arrière après un rechargement ramène à l\'endroit d\'avant', (await history())[1].startsWith('*'), (await history()).slice(0, 3));

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 10. « Rouvrir au rechargement » coupé : l\'onglet n\'en retient rien, les flèches marchent dans la page ===');
await frame.evaluate(() => window.__gfs.resume.toggle());
await page.waitForTimeout(300);
check('l\'historique est effacé de l\'onglet', (await stored()).length === 0, await stored());
await goView('shared');
check('les flèches marchent encore (la liste vit dans la page)', (await armed(exBack(), true)) && (await history())[0] === '*shared:', await history());
check('et rien n\'est de nouveau écrit sur l\'onglet', (await stored()).length === 0, await stored());
await frame.evaluate(() => window.__gfs.resume.toggle());
await page.waitForTimeout(300);
check('rallumé, l\'historique est de nouveau retenu', (await stored()).length === 1, await stored());

// ---------------------------------------------------------------------------------------------------------------------------------
say('=== 11. lisible : les flèches à 4,5:1 (actives), grisées elles se distinguent ===');
await goView('recent');
const ratio = await frame.evaluate(() => {
  const parse = c => c.match(/[\d.]+/g).slice(0, 4).map(Number);
  const lum = ([r, g, b]) => { const f = v => { const s = v / 255; return s <= 0.03928 ? s / 12.92 : ((s + 0.055) / 1.055) ** 2.4; }; return 0.2126 * f(r) + 0.7152 * f(g) + 0.0722 * f(b); };
  const backdrop = el => { for (let node = el; node; node = node.parentElement) { const c = parse(getComputedStyle(node).backgroundColor); if (c.length === 3 || c[3] === 1) return c; } return [255, 255, 255]; };
  const of = button => { const a = lum(parse(getComputedStyle(button).color)); const b = lum(backdrop(button)); return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05); };
  const [back, forward] = document.querySelectorAll('.ex-steps .tb');
  return { active: of(back), grey: of(forward) };
});
check('une flèche active se lit à 4,5:1 au moins (icône : 3:1 requis, 4,5:1 mesuré)', ratio.active >= 4.5, ratio);
check('une flèche grisée se lit encore à 3:1 au moins (l\'icône reste visible)', ratio.grey >= 3, ratio);
await shot('5-explorateur-actives');

say('avertissements GFS :', warnings);
check('aucun avertissement de GFS', warnings.length === 0, warnings);
await lab.browser.close();
