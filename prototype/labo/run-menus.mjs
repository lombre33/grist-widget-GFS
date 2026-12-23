// Les menus courts (23/12, changement 8 de l'audit de l'interface ; js/explorer/explorer-menus.js, contrats 6.4 point 58), dans un vrai Grist, à 700 × 400 et à la vraie souris :
//   1. « Nouveau » : ce qui est prêt à créer, « Autres types » (les apps à installer, avec leur nombre), « Annuaire, guide, répertoire », les modèles, l'import ; il tient sans défiler ; un clic dans un
//      sous-menu fait ce qu'il faisait (un type à installer mène à son app, « Répertoire… » ouvre sa fenêtre).
//   2. Le menu d'un document, d'un PDF et d'un dossier : le même ordre, « Plus » au bout, la corbeille en dernier ; il tient sans défiler ; « Dupliquer » se fait depuis « Plus ».
//   3. Au clavier : Maj+F10, les flèches, → ouvre « Plus », Échap le ferme.
//   4. Un seul mot pour ouvrir : « Ouvrir » devant un PDF, dans le menu et dans la barre du bas.
//   5. « Réglages » (changement 10, contrats 6.4 point 60) : « Pour moi », « Pour ce document », « À propos » en bas ; il tient sans défiler ; « Autres préférences » garde ses deux cases.
// Usage (serveur Grist sur 8484) : LAB_PAGE_PORT=8941 REPO_DIR=/chemin/du/depot node run-menus.mjs [LAB_LANG=en] [LAB_SCHEME=dark]
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, openRowMenu, rowOf, importPdf, pdfFile, waitForNames, contrastProblems, inOrder, shot } from './lab-pdf.mjs';
import { openLine, closeModules, collectWarnings, closeMenus } from './lab-gestes.mjs';
import { gfsFrame } from './lab-droits.mjs';
import { openSettings } from './reglages-gestes.mjs';
import { seedFiles } from './seed.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `menus-${lang}-${scheme}`;

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const context = await newContext(browser, server, { colorScheme: scheme });
const run = await openGfs(context, { lang });
const { page } = run;
let { frame } = run;
const warnings = collectWarnings(page);

// Un menu tel qu'il se voit : ses lignes (« - » pour un trait), sa place dans le panneau, s'il défile, les noms coupés.
const readMenu = (selector = '.menu:not(.menu-sub)') => frame.evaluate(sel => {
  const menu = document.querySelector(sel);
  if (!menu) return null;
  const box = menu.getBoundingClientRect();
  const cut = [...menu.querySelectorAll('.menu-label')].filter(node => node.scrollWidth > node.clientWidth + 1).map(node => node.textContent);
  return { lines: [...menu.children].map(node => (node.tagName === 'HR' ? '-' : (node.querySelector('.menu-label') || node).textContent)),
    hints: Object.fromEntries([...menu.querySelectorAll('.menu-item')].map(node => [node.querySelector('.menu-label').textContent, (node.querySelector('.menu-hint') || {}).textContent || ''])),
    greyed: [...menu.querySelectorAll('[aria-disabled="true"] .menu-label')].map(node => node.textContent),
    scrolls: menu.scrollHeight > menu.clientHeight + 1, height: Math.round(box.height), width: Math.round(box.width), cut,
    inPanel: box.left >= 0 && box.top >= 0 && box.right <= innerWidth && box.bottom <= innerHeight };
}, selector);
const fitsWell = menu => menu.inPanel && !menu.scrolls && menu.cut.length === 0;
const brief = menu => ({ lignes: menu.lines, hauteur: menu.height, largeur: menu.width, defile: menu.scrolls, coupes: menu.cut, dedans: menu.inPanel });
const itemNamed = label => frame.locator('.menu .menu-item', { has: frame.locator('.menu-label', { hasText: new RegExp(`^${label.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}$`) }) }).last();
const greyedClick = async locator => { const box = await locator.boundingBox(); await page.mouse.click(box.x + box.width / 2, box.y + box.height / 2); };

// ---------- 0. des documents, un PDF, un dossier ----------
await seedFiles(frame);
await page.reload();
frame = await gfsFrame(page);
await frame.waitForFunction(() => document.body?.dataset.gfs === 'ready', null, { timeout: 60000 });
await frame.locator('.ls-row').first().waitFor({ timeout: 40000 });
await importPdf(page, frame, pdfFile('Rapport.pdf', 2, 'Rapport').file);
await frame.locator('[data-fk="ask-yes"]').click();
await rowOf(frame, 'Rapport.pdf').waitFor({ timeout: 40000 });

// ---------- 1. « Nouveau » ----------
say('--- 1. « Nouveau » ---');
const openNew = async () => { await frame.locator('.ex-nav-row .btn.primary').click(); await frame.locator('.menu').first().waitFor(); };
await openNew();
const fresher = await readMenu();
await shot(frame, `${TAG}-1-nouveau`);
const lines = fresher.lines.filter(line => line !== '-');
check('« Nouveau » : dossier d\'abord, types prêts, « Autres types », modules, modèles, import', lines[0] === t('ex.newFolder')
  && inOrder(lines, [t('ex.otherTypes'), t('ex.once'), t('ex.templates'), t('ex.import')]) && lines.at(-1) === t('ex.import'), lines);
check('« Nouveau » tient dans le panneau, sans défiler, sans nom coupé', fitsWell(fresher), brief(fresher));
check('aucun type à installer ne reste dans le menu lui-même', fresher.greyed.length === 0, fresher.greyed);
check('« Autres types » dit combien il en range', /^\d+ /.test(fresher.hints[t('ex.otherTypes')]), fresher.hints);
await openLine(frame, 'modules');
const others = await readMenu('.menu-sub');
await shot(frame, `${TAG}-2-autres-types`);
check('ses articles sont grisés, chacun avec le nom de ce qu\'il faut installer', others.greyed.length === others.lines.length && Object.values(others.hints).every(Boolean)
  && others.lines.length === Number(/^\d+/.exec(fresher.hints[t('ex.otherTypes')])[0]), others.hints);
check('le sous-menu tient dans le panneau', fitsWell(others), brief(others));
check('les deux menus se lisent (4,5:1)', (await contrastProblems(frame, '.menu')).length === 0 && (await contrastProblems(frame, '.menu-sub')).length === 0,
  [await contrastProblems(frame, '.menu'), await contrastProblems(frame, '.menu-sub')]);
await greyedClick(frame.locator('.menu-sub .menu-item').first());
await frame.locator('.mod').first().waitFor({ timeout: 10000 }).catch(() => {});
check('un clic sur un type à installer ouvre « Apps et extensions » sur son app', (await frame.locator('.mod').count()) === 1 && /^(app|ext):/.test(await frame.evaluate(() => document.activeElement?.dataset?.fk || '')),
  await frame.evaluate(() => document.activeElement?.dataset?.fk));
await closeModules(page, frame);
await openNew();
await openLine(frame, 'annuaire');
const once = await readMenu('.menu-sub');
await shot(frame, `${TAG}-3-modules`);
check('« Annuaire, guide, répertoire » offre les trois, dégrisés', once.lines.length === 3 && once.lines.includes(t('rp.menu')) && once.greyed.length === 0 && fitsWell(once), brief(once));
await itemNamed(t('rp.menu')).click();
await frame.locator('.mod.rp-win').waitFor({ timeout: 10000 });
check('« Répertoire… » ouvre sa fenêtre', (await frame.locator('.mod.rp-win').count()) === 1);
await page.keyboard.press('Escape');
await frame.locator('.mod').first().waitFor({ state: 'detached' });

// ---------- 2. le menu d'un fichier, d'un PDF, d'un dossier ----------
say('--- 2. le menu d\'une ligne ---');
const COMMON = [t('ex.open'), t('share.menu'), t('ex.pin'), t('ex.rename'), t('ex.move'), t('ex.menuMore'), '-'];
const rowMenu = async (name, tag) => { await openRowMenu(frame, name); const menu = await readMenu(); await shot(frame, `${TAG}-${tag}`); return menu; };
const doc = await rowMenu('Quittance de loyer', '4-document');
check('un document : ouvrir, partager, épingler, renommer, déplacer, « Plus », un trait, la corbeille', inOrder(doc.lines, [...COMMON, t('trash.move')]) && doc.lines[0] === t('ex.open'), doc.lines);
check('son menu tient sans défiler', fitsWell(doc), brief(doc));
await openLine(frame, 'more');
const more = await readMenu('.menu-sub');
await shot(frame, `${TAG}-5-plus`);
check('« Plus » range l\'onglet, la copie, le raccourci, le lien et le suivi', inOrder(more.lines, [t('otab.menu'), t('ex.duplicate'), t('sc.menu'), t('slink.menu'), t('wa.menu')]) && fitsWell(more), brief(more));
await closeMenus(page, frame);
const pdf = await rowMenu('Rapport.pdf', '6-pdf');
check('un PDF : le même ordre, « Télécharger » et « Atelier PDF » après « Ouvrir »', inOrder(pdf.lines, [t('ex.open'), t('files.download'), t('at.menu'), ...COMMON.slice(1), t('trash.move')]) && fitsWell(pdf), brief(pdf));
await openLine(frame, 'more');
await itemNamed(t('ex.duplicate')).click();
await waitForNames(frame, ['Rapport (1).pdf']);
check('« Dupliquer », depuis « Plus », copie le PDF', (await rowOf(frame, 'Rapport (1).pdf').count()) === 1);
const folderName = (await frame.locator('.ls-row.folder .nm .t').first().innerText()).trim();
await frame.locator('.ls-row.folder').first().hover();
await frame.locator('.ls-row.folder').first().locator('.rb.mn').click();
await frame.locator('.menu').waitFor();
const folder = await readMenu();
await shot(frame, `${TAG}-7-dossier`);
check(`un dossier (« ${folderName} ») : le même ordre que le fichier, « Télécharger (ZIP) » en deuxième`, folder.lines[1] === t('zip.menu.folder') && inOrder(folder.lines, [...COMMON, t('ex.deleteFolder')]) && fitsWell(folder), brief(folder));
await openLine(frame, 'more');
const folderMore = await readMenu('.menu-sub');
check('« Plus » d\'un dossier : l\'onglet, l\'apparence, le lien', inOrder(folderMore.lines, [t('otab.menu'), t('lk.menu'), t('slink.menu')]), folderMore.lines);
await closeMenus(page, frame);

// ---------- 3. au clavier ----------
say('--- 3. au clavier ---');
const active = () => frame.evaluate(() => (document.activeElement?.querySelector?.('.menu-label') || {}).textContent || '');
await rowOf(frame, 'Quittance de loyer').click();
await page.keyboard.press('Shift+F10');
await frame.locator('.menu').waitFor();
for (let i = 0; i < 10 && (await active()) !== t('ex.menuMore'); i += 1) await page.keyboard.press('ArrowDown');
await page.keyboard.press('ArrowRight');
await frame.locator('.menu-sub').waitFor({ timeout: 4000 }).catch(() => {});
check('→ sur « Plus » l\'ouvre, le clavier est sur son premier article', (await active()) === t('otab.menu'), await active());
await page.keyboard.press('ArrowLeft');
await page.waitForTimeout(150);
check('← le referme et rend le clavier à « Plus »', (await frame.locator('.menu-sub').count()) === 0 && (await active()) === t('ex.menuMore'), [await frame.locator('.menu-sub').count(), await active()]);
await closeMenus(page, frame);

// ---------- 4. un seul mot pour ouvrir ----------
say('--- 4. un seul mot pour ouvrir ---');
await rowOf(frame, 'Rapport.pdf').click();
const foot = frame.locator('.ex-foot .btn').first();
check('le bouton du bas dit « Ouvrir » devant un PDF, comme le menu', (await foot.innerText()).trim() === t('ex.open') && pdf.lines[0] === t('ex.open'), await foot.innerText());
await shot(frame, `${TAG}-8-pied`);

// ---------- 5. « Réglages » en deux groupes ----------
say('--- 5. « Réglages » ---');
await openSettings(frame);
const settings = await readMenu();
await shot(frame, `${TAG}-9-reglages`);
check('« Réglages » : ce que chacun règle pour soi, puis ce qui vaut pour le document, puis « À propos »', JSON.stringify(settings.lines) === JSON.stringify([t('set.group.me'), t('lang.menu'), t('set.theme'), t('dock.place'), t('set.advanced'),
  t('set.group.document'), t('manage.open'), t('set.index'), t('secw.menu'), t('addr.menu'), '-', t('set.about')]), settings.lines);
check('« Réglages » tient sans défiler et se lit (4,5:1)', fitsWell(settings) && (await contrastProblems(frame, '.menu')).length === 0, [brief(settings), await contrastProblems(frame, '.menu')]);
await itemNamed(t('set.advanced')).click();
await frame.locator('.menu-sub').waitFor();
const preferences = await readMenu('.menu-sub');
await shot(frame, `${TAG}-10-preferences`);
check('« Autres préférences » garde le bouton LanguageTool et « Rouvrir au rechargement »', preferences.lines.join('|') === [t('set.langtool'), t('set.reopen')].join('|') && fitsWell(preferences), brief(preferences));
await closeMenus(page, frame);
check('aucun avertissement de GFS', warnings.length === 0, warnings);

await browser.close();
pages.close();
process.exit(process.exitCode || 0);
