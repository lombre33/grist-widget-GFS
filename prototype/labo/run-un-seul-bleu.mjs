// Le bleu va à l'action (23/12, changement 4 de l'audit de l'interface du 22/12, contrats 6.4 point 46) : un seul bouton bleu plein par écran, « Fermer » et « Annuler » toujours neutres, les boutons d'une
// fenêtre à droite. L'audit comptait « Fermer » en bleu dans cinq fenêtres et en blanc dans six autres, quatre « Installer » bleus côte à côte, et deux fenêtres aux boutons à gauche.
// Joué dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à la vraie souris et au vrai clavier, à 700 × 400.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-un-seul-bleu.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
//   1. L'explorateur : un seul bouton bleu, « Nouveau ».
//   2. Les fenêtres des réglages (Thème, À propos, Gérer les partages, Sécurité) et « Poids du document » : « Fermer » est neutre, à droite ; un bouton bleu au plus, et jamais un bouton qui ferme.
//   3. « Apps » : aucun bouton bleu dans la mosaïque (plusieurs « Installer » côte à côte) ; un seul sur la fiche d'une app.
//   4. L'Atelier PDF vide : un seul bouton bleu (« Un PDF de ce document… ») ; « Ajouter un PDF » de la barre garde son nom mais n'est plus bleu ; « Enregistrer… », grisé, ne l'est pas non plus.
//   5. « Nouveau > Répertoire… » : ses boutons sont à droite du pied (ils étaient à gauche), « Annuler » neutre.
//   6. « Partager… » un fichier, partage pas encore activé : un seul bouton bleu (« Activer le partage… »), « Fermer » neutre.
//   7. Le partage activé, « Gérer les partages » : sur « Groupes » le seul bouton bleu est « Nouveau groupe », puis « Créer le groupe » dans son formulaire (« Annuler » et « Fermer » neutres) ;
//      sur « Espaces », « Nouvel espace » ; sur « Personnes », « Choisir une personne… ».
//   8. L'annuaire, à la place de la liste (contrats 6.4 point 49) : dans chaque vue, le seul bouton bleu est « Ajouter », tout à droite de la rangée du haut.
import { createServer } from 'node:http';
import { serve } from './lab-server.mjs';
import { chromium, say, check } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, openRowMenu, closeModules } from './lab-pdf.mjs';
import { showFiche, openLine } from './lab-gestes.mjs';
import { seedFiles } from './seed.mjs';
import { ROW, openSettings, clickSettingsRow } from './reglages-gestes.mjs';
import { activateSharing } from './lab-dossier-moi.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const CLOSE = t('wd.close');
const CLOSERS = [CLOSE, t('share.cancel')]; // « Fermer », « Annuler » : jamais en bleu
const FOOT_PAD = 20; // le pied d'une fenêtre a 16 px de marge (12 sous 520 px) : son dernier bouton s'y arrête

// Les boutons bleus pleins de la couche du dessus (la dernière fenêtre ouverte, sinon la page), mesurés à la couleur peinte, et le pied de cette fenêtre.
const layer = frame => frame.evaluate(() => {
  const shown = node => node.getClientRects().length > 0 && getComputedStyle(node).visibility !== 'hidden';
  const wins = [...document.querySelectorAll('.mod')].filter(shown);
  const top = wins.length ? wins[wins.length - 1] : null;
  const text = node => (node.textContent.trim() || node.getAttribute('aria-label') || '').replace(/\s+/g, ' ');
  const probe = document.createElement('span');
  probe.className = 'btn primary';
  document.body.append(probe);
  const blueOf = getComputedStyle(probe).backgroundColor; // la couleur du bouton plein, telle que la page la peint aujourd'hui
  probe.remove();
  const buttons = [...(top || document.body).querySelectorAll('button, a.btn')].filter(shown).filter(node => node.closest('.mod') === top);
  const blue = buttons.filter(node => getComputedStyle(node).backgroundColor === blueOf);
  const foot = top ? top.querySelector(':scope > .mod-foot') : null;
  const footButtons = foot ? [...foot.querySelectorAll('.btn')].filter(shown) : [];
  const edge = foot ? foot.getBoundingClientRect() : null;
  return { window: top ? top.className : 'page', title: top ? ((top.querySelector('h2, h1') || {}).textContent || '').trim() : '', blueOf, blue: blue.map(text),
    foot: footButtons.map(text), right: footButtons.length ? Math.round(edge.right - footButtons[footButtons.length - 1].getBoundingClientRect().right) : null,
    left: footButtons.length ? Math.round(footButtons[0].getBoundingClientRect().left - edge.left) : null };
});
// Une fenêtre : `most` boutons bleus au plus, aucun qui ferme, « Fermer » ou « Annuler » dans le pied, et le dernier bouton du pied contre son bord droit.
function faults(seen, { most = 1, closer = CLOSE } = {}) {
  const found = [];
  if (seen.window === 'page') found.push('aucune fenêtre ouverte');
  if (seen.blue.length > most) found.push(`${seen.blue.length} boutons bleus : ${seen.blue.join(', ')}`);
  for (const one of seen.blue) if (CLOSERS.includes(one)) found.push(`« ${one} » est bleu`);
  if (closer && !seen.foot.includes(closer)) found.push(`pas de « ${closer} » dans le pied (${seen.foot.join(', ')})`);
  if (seen.right !== null && seen.right > FOOT_PAD) found.push(`le dernier bouton du pied est à ${seen.right} px du bord droit`);
  return found;
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
let run = null;
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  run = await openGfs(context, { lang });
  const { page } = run;
  let { frame } = run;
  check(`GFS est à 700 × 400 dans le vrai Grist (${lang}, ${scheme})`, Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await seedFiles(frame);
  await frame.evaluate(() => location.reload());
  await frame.waitForFunction(() => document.body?.dataset.gfs === 'ready', null, { timeout: 60000 });
  await frame.locator('section.ex:not([hidden]) .ls-row').first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(800);
  const escape = async () => { await page.keyboard.press('Escape'); await frame.locator('.mod').first().waitFor({ state: 'detached' }); };
  const settingsWindow = async row => { await openSettings(frame); await clickSettingsRow(frame, row); await frame.locator('.mod').first().waitFor(); await page.waitForTimeout(400); };

  say('--- 1. l\'explorateur ---');
  let seen = await layer(frame);
  check('l\'explorateur n\'a qu\'un bouton bleu, « Nouveau »', seen.blue.length === 1 && seen.blue[0] === t('ex.new'), seen);

  say('--- 2. les fenêtres des réglages et « Poids du document » ---');
  await settingsWindow(ROW.theme);
  seen = await layer(frame);
  check('« Thème » : aucun bouton bleu (tout est appliqué tout de suite), « Fermer » neutre à droite', faults(seen, { most: 0 }).length === 0, [faults(seen, { most: 0 }), seen]);
  await escape();
  await settingsWindow(ROW.about);
  seen = await layer(frame);
  check('« À propos » : un compte rendu, son seul bouton « Fermer » est neutre', faults(seen, { most: 0 }).length === 0 && seen.foot.length === 1, [faults(seen, { most: 0 }), seen]);
  await escape();
  await settingsWindow(ROW.manage);
  seen = await layer(frame);
  check('« Gérer les partages » : « Fermer » neutre à droite, un bouton bleu au plus', faults(seen).length === 0, [faults(seen), seen]);
  await frame.locator('.mod [role="tab"]').nth(1).click();
  await page.waitForTimeout(300);
  seen = await layer(frame);
  check('son onglet « Groupes », partage pas encore activé : le seul bouton bleu est « Activer le partage… »', faults(seen).length === 0 && seen.blue.length === 1
    && seen.blue[0] === t('share.inactive.activate'), [faults(seen), seen]);
  await escape();
  await settingsWindow(ROW.security);
  seen = await layer(frame);
  check('« Sécurité » : un bouton bleu au plus, « Fermer » neutre à droite', faults(seen).length === 0, [faults(seen), seen]);
  await escape();
  await frame.locator('#ex-total').click();
  await frame.locator('.mod.wd').waitFor({ timeout: 10000 });
  seen = await layer(frame);
  check('« Poids du document » : aucun bouton bleu, « Fermer » neutre à droite', faults(seen, { most: 0 }).length === 0, [faults(seen, { most: 0 }), seen]);
  await escape();

  say('--- 3. « Apps » : la mosaïque et la fiche ---');
  await frame.locator('.ex-rail .tb').nth(1).click();
  await frame.locator('.mod.ap-win, .mod').first().waitFor();
  await page.waitForTimeout(600);
  seen = await layer(frame);
  const installs = await frame.locator('.mod [data-act="install"]').count();
  check('la mosaïque propose plusieurs « Installer », et aucun n\'est bleu', installs >= 2 && faults(seen, { most: 0 }).length === 0, [installs, faults(seen, { most: 0 }), seen]);
  await showFiche(frame, 'bi');
  await page.waitForTimeout(400);
  seen = await layer(frame);
  check('la fiche d\'une app : un seul bouton bleu, « Installer »', seen.blue.length === 1 && seen.blue[0] === t('ap.install'), seen);
  await closeModules(page, frame);

  say('--- 4. l\'Atelier PDF vide ---');
  await frame.locator('.ex-rail .tb').nth(4).click();
  await frame.locator('.mod.at [data-fk="at-from-doc"]').waitFor({ timeout: 30000 });
  await page.waitForTimeout(400);
  seen = await layer(frame);
  const add = await frame.locator('.mod.at [data-fk="at-add"]').evaluate(node => ({ text: node.textContent.trim(), label: node.querySelector('.at-tool-t').getClientRects().length > 0,
    wide: node.getBoundingClientRect().width > 60 }));
  check('un seul bouton bleu, « Un PDF de ce document… » ; « Enregistrer… », grisé, n\'est pas bleu', seen.blue.length === 1 && seen.blue[0] === t('at.empty.fromDoc') && faults(seen).length === 0,
    [faults(seen), seen]);
  check('« Ajouter un PDF », dans la barre, garde son nom écrit et n\'est plus bleu', add.label && add.wide && add.text === t('at.addPdf') && !seen.blue.includes(t('at.addPdf')), add);
  check('« Enregistrer… » n\'a plus de coche devant son mot', await frame.locator('.mod.at [data-fk="at-save"] svg').count() === 0);
  await escape();

  say('--- 5. « Nouveau > Répertoire… » : les boutons à droite ---');
  await frame.locator('.ex-nav-row .btn.primary').click();
  await openLine(frame, 'annuaire');
  await frame.locator('.menu .menu-item', { hasText: t('rp.menu') }).first().click();
  await frame.locator('.mod.rp-win').waitFor({ timeout: 15000 });
  await page.waitForTimeout(400);
  seen = await layer(frame);
  check('les boutons sont contre le bord droit du pied, « Annuler » neutre, un bouton bleu au plus', faults(seen, { closer: t('rp.cancel') }).length === 0 && seen.left > 100,
    [faults(seen, { closer: t('rp.cancel') }), seen]);
  await frame.locator('.mod.rp-win [data-fk="rp-cancel"]').click();
  await frame.locator('.mod').first().waitFor({ state: 'detached' });

  say('--- 6. « Partager… » un fichier ---');
  await openRowMenu(frame, 'Quittance de loyer');
  await frame.locator('.menu .menu-item', { hasText: t('share.menu') }).first().click();
  await frame.locator('.mod.sh').waitFor({ timeout: 15000 });
  await frame.locator('.mod.sh [data-fk="share-activate"], .mod.sh [data-fk="share-close"]').first().waitFor();
  await page.waitForTimeout(500);
  seen = await layer(frame);
  check('partage pas encore activé : le seul bouton bleu est « Activer le partage… », « Fermer » neutre à droite', faults(seen).length === 0 && seen.blue.length === 1, [faults(seen), seen]);
  await escape();

  say('--- 7. le partage activé : « Gérer les partages » ---');
  frame = await activateSharing(run, 'Quittance de loyer');
  await frame.locator('section.ex:not([hidden])').waitFor({ timeout: 30000 });
  await page.waitForTimeout(600);
  await settingsWindow(ROW.manage);
  await frame.locator('.mod.mg .rt-content').waitFor({ timeout: 20000 });
  const tab = async key => { await frame.locator('.mod.mg [role="tab"]', { hasText: t(key) }).click(); await page.waitForTimeout(350); return layer(frame); };
  seen = await tab('manage.tab.groups');
  check('« Groupes » : le seul bouton bleu est « Nouveau groupe », « Fermer » neutre', faults(seen).length === 0 && seen.blue.join() === t('manage.groups.new'), [faults(seen), seen]);
  await frame.locator('[data-fk="manage-group-new"]').click();
  await frame.locator('[data-fk="manage-group-save"]').waitFor();
  seen = await layer(frame);
  check('son formulaire : le seul bouton bleu est « Créer le groupe », « Annuler » et « Fermer » neutres', faults(seen).length === 0 && seen.blue.join() === t('manage.groups.create'), [faults(seen), seen]);
  await frame.locator('[data-fk="manage-group-cancel"]').click();
  await frame.locator('[data-fk="manage-group-new"]').waitFor();
  seen = await tab('manage.tab.spaces');
  check('« Espaces » : le seul bouton bleu est « Nouvel espace »', faults(seen).length === 0 && seen.blue.join() === t('manage.spaces.new'), [faults(seen), seen]);
  seen = await tab('manage.tab.people');
  check('« Personnes » : le seul bouton bleu est « Choisir une personne… »', faults(seen).length === 0 && seen.blue.join() === t('people.choose'), [faults(seen), seen]);
  for (const key of ['manage.tab.options', 'manage.tab.cats', 'manage.tab.other']) {
    seen = await tab(key);
    check(`« ${t(key)} » : un bouton bleu au plus, « Fermer » neutre à droite`, faults(seen).length === 0, [faults(seen), seen]);
  }
  await frame.locator('[data-fk="manage-close"]').click();
  await frame.locator('.mod').first().waitFor({ state: 'detached' });

  say('--- 8. l\'annuaire, à la place de la liste ---');
  await seedAnnuaire(frame);
  await frame.evaluate(async config => {
    const { AnnuaireStore } = await import(new URL('js/annuaire/annuaire-store.js', location.href).href);
    await new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true }).create({ name: 'Essai', table: 'Personnes', config });
  }, { v: 1, name: 'Nom', title: 'Poste', email: 'Email', levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }], fields: [], columns: ['email'], relations: [] });
  await frame.locator('.ex-rail .tb').nth(2).click();
  await frame.locator('.an-list .an-person').first().waitFor({ timeout: 30000 });
  await page.waitForTimeout(500);
  for (const view of ['list', 'cards', 'org']) {
    await frame.locator(`[data-fk="v:${view}"]`).click();
    await page.waitForTimeout(350);
    seen = await layer(frame);
    check(`l'annuaire, vue « ${t(`an.view.${view}`)} » : le seul bouton bleu est « Ajouter »`, seen.blue.length === 1 && seen.blue[0] === t('an.add'), seen);
  }
  const place = await frame.evaluate(() => { const add = document.querySelector('.an-addbtn').getBoundingClientRect(); const all = document.querySelector('.mod.an').getBoundingClientRect(); return [all.right - add.right, add.top - all.top]; });
  check('il est tout à droite de la rangée du haut', place[0] <= 14 && place[1] < 46, place);
  await frame.locator('.ex-rail .tb').first().click();
  await frame.locator('.mod').first().waitFor({ state: 'detached' });

  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} catch (error) {
  if (run) say('Ce que GFS a dit dans la console :', run.problems);
  throw error;
} finally {
  await browser.close();
  pages.close();
}
