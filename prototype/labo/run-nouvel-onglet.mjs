// « Ouvrir dans un onglet du navigateur » (demande du porteur, 04/12 : un clic molette ou un Ctrl+clic sur un fichier ou un dossier de l'explorateur, ou sur un fichier du menu « Fichiers ouverts » de la
// barre ; js/broker/new-tab.js, js/explorer/explorer-newtab.js ; faits vérifiés 249), dans un VRAI serveur Grist (`bash vrai-serveur.sh`), avec la vraie GFS et la vraie Publipostage+, à 700 × 400, à la
// vraie souris et au vrai clavier (clic molette, Ctrl+clic, Ctrl+Entrée : aucun `dispatchEvent`). Depuis le 08/12 (carte « Ctrl+clic choisit », docs/etude-selection-multiple.md), Ctrl+clic sur la LISTE de l'explorateur
// choisit plusieurs lignes au lieu d'ouvrir un onglet : l'onglet y reste au clic molette, à Ctrl+Entrée et au menu ; Ctrl+clic ne vaut plus que dans le volet de gauche et le menu « Fichiers ouverts » :
//   1. un clic molette sur un fichier de la liste : un nouvel onglet s'ouvre sur la page de GFS, et l'app y montre CE fichier ; l'onglet d'origine ne change pas, et le nouvel onglet est sans lien avec lui (noopener) ;
//   2. un clic molette sur un autre fichier et sur un dossier de la liste, un Ctrl+clic sur une vue du volet de gauche (et, sur la liste, un Ctrl+clic qui choisit sans ouvrir aucun onglet) ; l'article « Ouvrir dans un onglet du navigateur » du menu de la ligne ; Ctrl+Entrée sur la ligne choisie ;
//   3. le menu « Fichiers ouverts » de la barre : clic molette et Ctrl+clic ouvrent le fichier dans un onglet, le menu reste là, le fichier que l'app montre ne gêne pas ; le nouvel onglet montre le fichier visé,
//      pas celui de l'onglet d'origine (le souvenir de « Rouvrir au rechargement » ne passe pas d'un onglet à l'autre) ;
//   4. « Rouvrir au rechargement » coupé : le nouvel onglet s'ouvre quand même sur le fichier demandé ; le souvenir laissé est jeté une fois lu ;
//   5. le même fichier dans deux onglets, UNE seule personne : ce qui est écrit dans l'un fait dire « modifié ailleurs » à l'autre, et « Recharger la dernière version » rend le texte de l'autre ;
//   6. les temps, et la console de GFS muette (onglet d'origine et nouveaux onglets).
// REPO_DIR="$(realpath ../..)" node run-nouvel-onglet.mjs   (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { createServer } from 'node:http';
import { mkdirSync } from 'node:fs';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, SHOTS, routePatches, mirrorCdns, centerOf } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { seedFiles } from './seed.mjs';
import { PAGE_PORT, GFS, openGfs, rowOf, waitFor, openRowMenu } from './lab-pdf.mjs';
import { openLine } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const APP_URL = `http://127.0.0.1:${PAGE_PORT}/prototype/apps/publipostage/`;
const CONTRACT = { id: '16', name: 'Contrat de prestation' };
const RECEIPT = { id: '17', name: 'Quittance de loyer' };
const MENU_ITEM = { fr: 'Ouvrir dans un onglet du navigateur', en: 'Open in a browser tab' }[lang];
const DONE = { fr: /s’ouvre dans un onglet du navigateur/, en: /opens in a browser tab/ }[lang];
mkdirSync(SHOTS, { recursive: true });
const EXPOSE = { fichier: 'gfs.js', de: 'controller.start().catch(', vers: 'window.__gfs = controller;\ncontroller.start().catch(' };

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
const gfsFrame = async page => {
  for (let i = 0; i < 160; i++) {
    const frame = page.frames().find(each => each.url().startsWith(GFS) && /access=full/.test(each.url()) && !each.isDetached());
    if (frame) return frame;
    await page.waitForTimeout(250);
  }
  return null;
};
const appFrame = page => page.frames().find(each => each.url().startsWith(APP_URL) && !each.isDetached());
const shown = page => { const frame = appFrame(page); return frame ? frame.evaluate(() => ({ id: String(Templates.getCurrentId()) })).catch(() => null) : null; };
const showsFile = async (page, file) => ((await shown(page)) || {}).id === file.id;
const ready = frame => frame.waitForFunction(() => Boolean(document.body) && document.body?.dataset.gfs === 'ready', null, { timeout: 90000 });
const where = frame => frame.evaluate(() => ({
  open: window.__gfs.explorer.isOpen, view: window.__gfs.explorer.state.view, path: window.__gfs.explorer.state.path,
  session: window.__gfs.session ? window.__gfs.session.id : null, opened: window.__gfs.opened.keys(), toast: (document.getElementById('toast') || {}).textContent || '',
}));
const handoffKeys = frame => frame.evaluate(() => Object.keys(localStorage).filter(key => key.startsWith('gfs.ouvrir.')));
const problems = [];
const watch = (page, label) => {
  page.on('console', message => {
    // Ce que GFS dit : pas la console de l'app (Publipostage+, servie par le même site : ses fichiers du kit manquent à la copie du labo, l'onglet d'origine en dit autant).
    const fromApp = message.location().url.includes('/prototype/apps/') || message.text().includes('/prototype/apps/') || /^\[GfsLink\]/.test(message.text());
    const mine = !fromApp && (message.location().url.startsWith(new URL(GFS).origin) || /Content Security Policy|Refused to/.test(message.text()));
    if (['error', 'warning'].includes(message.type()) && mine) problems.push({ label, text: `${message.location().url.slice(0, 120)}:${message.location().lineNumber} ${message.text().slice(0, 400)}` });
  });
  page.on('pageerror', error => { if (String(error.stack || '').includes(new URL(GFS).origin)) problems.push({ label, text: `pageerror : ${String(error.message).slice(0, 300)}` }); });
};

try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  await routePatches(browser, context, [EXPOSE]);
  await mirrorCdns(context, { lang, port: PAGE_PORT, pluginApi: false });
  const run = await openGfs(context, { lang });
  const { page, docId } = run;
  let { frame } = run;
  watch(page, 'origine');
  await seedFiles(frame);
  await page.reload({ waitUntil: 'load' });
  frame = await gfsFrame(page);
  await ready(frame);
  await waitFor(page, 'la liste montre des fichiers', async () => (await frame.locator('.ls-row').count()) >= 3, 30000);
  await frame.evaluate(() => { window.__md = []; document.addEventListener('mousedown', event => { if (event.button === 1) window.__md.push(event.defaultPrevented); }); });

  // Le geste, à la vraie souris ; rend le nouvel onglet quand GFS y est prêt (Échap ferme la visite guidée de Grist), avec ses messages de console suivis.
  let count = 0;
  const gesture = async (label, act) => {
    const started = performance.now();
    const waiting = context.waitForEvent('page', { timeout: 20000 }).catch(() => null);
    await act();
    const tab = await waiting;
    if (!tab) return { tab: null };
    watch(tab, `onglet ${++count} (${label})`);
    await tab.keyboard.press('Escape').catch(() => {});
    const inside = await gfsFrame(tab);
    await ready(inside);
    return { tab, inside, started };
  };
  const middle = async locator => { const at = await centerOf(locator); await page.mouse.click(at.x, at.y, { button: 'middle' }); };
  const withCtrl = async locator => { const at = await centerOf(locator); await page.keyboard.down('Control'); await page.mouse.click(at.x, at.y); await page.keyboard.up('Control'); };
  const fileIn = async (tab, file, ms = 90000) => waitFor(tab, `PP montre ${file.name}`, () => showsFile(tab, file), ms);
  const folderRow = name => frame.locator('.ls-row.folder', { has: frame.locator('.t', { hasText: new RegExp(`^${name}$`) }) });

  say('--- 1. clic molette sur un fichier de la liste ---');
  const before = await where(frame);
  const first = await gesture('clic molette', () => middle(rowOf(frame, CONTRACT.name)));
  check('un nouvel onglet s\'ouvre', Boolean(first.tab));
  check('l\'onglet porte la page de Grist qui a GFS (adresse /<document>/<nom>/p/<page>, celle que Grist donne à la page)', (urlId => Boolean(urlId) && docId.startsWith(urlId))((/\/o\/[^/]+\/([^/]+)\/[^/]+\/p\/\d+$/.exec(new URL(first.tab.url()).pathname) || [])[1]), first.tab.url());
  check('l\'app y montre « Contrat de prestation »', await fileIn(first.tab, CONTRACT));
  say('  temps : clic -> fichier affiché', Math.round(performance.now() - first.started), 'ms');
  const there = await where(first.inside);
  check('dans le nouvel onglet, l\'explorateur est fermé derrière l\'app, sans phrase d\'erreur', !there.open && there.session !== null && there.opened.length === 1, there);
  check('le nouvel onglet est sans lien avec celui d\'origine (noopener : window.opener vide)', await first.tab.evaluate(() => window.opener === null));
  check('le souvenir laissé a été jeté dès qu\'il a été lu', (await handoffKeys(frame)).length === 0, await handoffKeys(frame));
  const after = await where(frame);
  check('l\'onglet d\'origine n\'a pas bougé : explorateur ouvert, aucune app, mêmes fichiers ouverts', after.open && after.session === null && JSON.stringify(after.opened) === JSON.stringify(before.opened), after);
  check('et dit où le fichier s\'ouvre', DONE.test(after.toast) && after.toast.includes(CONTRACT.name), after.toast);
  check('le bouton du milieu enfoncé est retenu (pas de défilement automatique sous Windows)', (await frame.evaluate(() => window.__md)).every(Boolean) && (await frame.evaluate(() => window.__md.length)) >= 1, await frame.evaluate(() => window.__md));
  await first.tab.screenshot({ path: join(SHOTS, `nouvel-onglet-${lang}-${scheme}-fichier.png`) }).catch(() => {});
  await first.tab.close();

  say('--- 2. clic molette sur un autre fichier et un dossier, Ctrl+clic qui choisit, menu de la ligne, Ctrl+Entrée, volet de gauche ---');
  const second = await gesture('clic molette fichier', () => middle(rowOf(frame, RECEIPT.name)));
  check('un clic molette sur « Quittance de loyer » : le nouvel onglet montre ce fichier', Boolean(second.tab) && (await fileIn(second.tab, RECEIPT)));
  check('l\'onglet d\'origine ne l\'a pas ouvert (le clic molette ne sélectionne ni n\'ouvre la ligne)', (await where(frame)).session === null && (await where(frame)).open);
  await second.tab.close();
  const chosen = await gesture('Ctrl+clic fichier (choisit)', () => withCtrl(rowOf(frame, RECEIPT.name)));
  check('un Ctrl+clic sur la liste n\'ouvre aucun onglet : il choisit la ligne', !chosen.tab && (await frame.locator('.ls-row[aria-selected="true"]').count()) >= 1);
  const folder = await gesture('clic molette dossier', () => middle(folderRow('Formation')));
  check('un clic molette sur le dossier « Formation » : un nouvel onglet', Boolean(folder.tab));
  const folderWhere = await waitFor(folder.tab, 'l\'explorateur est dans Formation', async () => { const w = await where(folder.inside); return w.open && w.path === 'Formation'; }, 30000);
  check('… il s\'ouvre sur l\'explorateur placé dans « Formation »', folderWhere, await where(folder.inside));
  check('… et l\'onglet d\'origine est resté à la racine', (await where(frame)).path === '');
  await folder.tab.close();
  const recent = await gesture('Ctrl+clic Récents', () => withCtrl(frame.locator('.tr-row[data-view="recent"]')));
  check('un Ctrl+clic sur « Récents » du volet de gauche : un nouvel onglet sur cette vue', Boolean(recent.tab) && (await waitFor(recent.tab, 'Récents', async () => (await where(recent.inside)).view === 'recent', 30000)));
  await recent.tab.close();
  const viaMenu = await gesture('menu de la ligne', async () => {
    await openRowMenu(frame, CONTRACT.name);
    say('  articles du menu de la ligne :', await frame.locator('.menu .menu-item').allTextContents());
    await page.screenshot({ path: join(SHOTS, `nouvel-onglet-${lang}-${scheme}-menu-ligne.png`) }).catch(() => {});
    await openLine(frame, 'more');
    await frame.locator('.menu .menu-item', { hasText: MENU_ITEM }).click({ timeout: 5000 });
  });
  check(`l'article « ${MENU_ITEM} » du menu de la ligne ouvre le fichier dans un nouvel onglet`, Boolean(viaMenu.tab) && (await fileIn(viaMenu.tab, CONTRACT)));
  await viaMenu.tab.close();
  await rowOf(frame, RECEIPT.name).click();
  const keyboard = await gesture('Ctrl+Entrée', () => page.keyboard.press('Control+Enter'));
  check('Ctrl+Entrée sur la ligne choisie : le fichier s\'ouvre dans un nouvel onglet', Boolean(keyboard.tab) && (await fileIn(keyboard.tab, RECEIPT)));
  await keyboard.tab.close();
  await page.keyboard.press('Escape').catch(() => {});

  say('--- 3. le menu « Fichiers ouverts » de la barre ---');
  await rowOf(frame, CONTRACT.name).dblclick();
  check('Publipostage+ montre « Contrat de prestation » dans l\'onglet d\'origine', await fileIn(page, CONTRACT));
  await frame.locator('#floater-files').click();
  await frame.locator('.ls-row').first().waitFor();
  await rowOf(frame, RECEIPT.name).dblclick();
  check('puis « Quittance de loyer » (deux fichiers ouverts)', await fileIn(page, RECEIPT));
  await page.waitForTimeout(400);
  const entry = name => frame.locator('.menu-opened .menu-item', { hasText: name });
  await frame.locator('#floater-opened').click();
  await frame.locator('.menu-opened').waitFor();
  const third = await gesture('menu ouverts, clic molette', () => middle(entry(CONTRACT.name)));
  check('un clic molette sur « Contrat de prestation » : un nouvel onglet qui montre ce fichier (et non celui de l\'onglet d\'origine)', Boolean(third.tab) && (await fileIn(third.tab, CONTRACT)));
  check('l\'onglet d\'origine garde « Quittance de loyer » devant', await showsFile(page, RECEIPT));
  check('le menu reste ouvert, comme après un clic molette sur un lien', (await frame.locator('.menu-opened').count()) === 1);
  await third.tab.close();
  const fourth = await gesture('menu ouverts, Ctrl+clic', () => withCtrl(entry(CONTRACT.name)));
  check('un Ctrl+clic sur un fichier du menu : un nouvel onglet', Boolean(fourth.tab) && (await fileIn(fourth.tab, CONTRACT)));
  await fourth.tab.close();
  const shownEntry = await gesture('menu ouverts, fichier affiché', () => middle(entry(RECEIPT.name)));
  check('même le fichier que l\'app affiche s\'ouvre dans un nouvel onglet (un clic simple ne le rouvrirait pas)', Boolean(shownEntry.tab) && (await fileIn(shownEntry.tab, RECEIPT)));
  await page.screenshot({ path: join(SHOTS, `nouvel-onglet-${lang}-${scheme}-menu.png`) }).catch(() => {});

  say('--- 4. « Rouvrir au rechargement » coupé ---');
  await page.keyboard.press('Escape');
  await frame.evaluate(() => localStorage.setItem('gfs.rouvrir', 'non'));
  await frame.locator('#floater-opened').click();
  await frame.locator('.menu-opened').waitFor();
  const off = await gesture('rouvrir coupé', () => middle(entry(CONTRACT.name)));
  check('coupé, le clic molette ouvre quand même le fichier demandé', Boolean(off.tab) && (await fileIn(off.tab, CONTRACT)));
  check('et le souvenir laissé est jeté', (await handoffKeys(frame)).length === 0, await handoffKeys(frame));
  await off.tab.close();
  await frame.evaluate(() => localStorage.removeItem('gfs.rouvrir'));

  say('--- 5. le même fichier dans deux onglets, une seule personne ---');
  // `shownEntry.tab` montre « Quittance de loyer », comme l'onglet d'origine. On écrit dans celui-là ; l'autre doit le dire.
  await page.keyboard.press('Escape'); // le menu « Fichiers ouverts » reste ouvert après un clic molette : il couvrirait le bandeau
  await frame.locator('.menu-opened').waitFor({ state: 'detached' }).catch(() => {});
  const editor = shownEntry.tab.frames().find(each => each.url().startsWith(APP_URL)).locator('#editor-container .ProseMirror');
  await editor.click();
  await shownEntry.tab.keyboard.press('End');
  await shownEntry.tab.keyboard.type(' ajout depuis le second onglet', { delay: 20 });
  const banner = () => appFrame(page).evaluate(() => { const node = document.getElementById('autosave-conflict-banner'); return Boolean(node) && node.style.display !== 'none'; }).catch(() => false);
  let said = false;
  for (let i = 0; i < 90 && !said; i++) { said = await banner(); if (!said) await page.waitForTimeout(1000); }
  check('l\'onglet d\'origine dit « modifié ailleurs » (une seule personne, deux onglets)', said);
  await page.screenshot({ path: join(SHOTS, `nouvel-onglet-${lang}-${scheme}-modifie-ailleurs.png`) }).catch(() => {});
  const text = () => appFrame(page).evaluate(() => EditorCore.getEditor().getText()).catch(() => '');
  say('  texte avant :', await text());
  const clicked = await appFrame(page).locator('#autosave-conflict-reload').click({ timeout: 8000 }).then(() => 'cliqué', error => `refusé : ${String(error.message).slice(0, 900)}`);
  say('  bouton :', clicked);
  await page.waitForTimeout(3000);
  say('  texte après :', await text(), '; bandeau :', await banner());
  const reloaded = await waitFor(page, 'le texte de l\'autre onglet arrive', async () => (await appFrame(page).evaluate(() => EditorCore.getEditor().getText()).catch(() => '')).includes('ajout depuis le second onglet'), 20000);
  check('« Recharger la dernière version » rend le texte écrit dans l\'autre onglet', reloaded);
  check('et le bandeau se retire', !(await banner()));
  await shownEntry.tab.close();

  say('--- 6. la console de GFS ---');
  // Les trois lectures que l'app fait au chargement sur des tables que le document d'essai n'a pas (noms anglais : `Publipostage_Templates`) : l'onglet d'origine en dit autant, hors du geste.
  const APP_READS = /\/api\/docs\/[A-Za-z0-9]+\/(tables\/Publipostage_Templates\/records|sql)\?[^ ]*:0 Failed to load resource/;
  const unexpected = problems.filter(problem => !run.allow.some(known => known.test(problem.text)) && !APP_READS.test(problem.text)).map(problem => `${problem.label} ${problem.text}`);
  const byTab = {};
  for (const line of unexpected) { const label = /^(origine|onglet \d+ \([^)]*\))/.exec(line)[1]; (byTab[label] = byTab[label] || []).push(line.slice(label.length + 1, label.length + 140)); }
  if (process.env.LAB_TRACE === '1') say(byTab);
  check('la console de GFS reste muette, dans l\'onglet d\'origine et dans les nouveaux onglets', unexpected.length === 0, Object.fromEntries(Object.entries(byTab).map(([label, lines]) => [label, lines.length])));
} finally {
  await browser.close();
  pages.close();
}
