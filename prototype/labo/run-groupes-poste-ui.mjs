// Le groupe d'un poste (22/12, « Groupe par poste ») DEPUIS L'ÉCRAN, dans un VRAI serveur Grist (l'image officielle, `bash vrai-serveur.sh`), à 700 × 400, à la vraie souris,
// le propriétaire du document dans le vrai GFS. run-groupes-poste.mjs a mesuré ce que Grist répond à chaque personne (les plans de GFS, plusieurs comptes) ; celui-ci mesure le chemin de la
// personne qui crée : « Gérer les partages » › « Depuis un poste… », la colonne « Poste » qui n'est pas une référence (jamais une impasse : un bouton qui mène au réglage), la fenêtre
// des postes (la liste, la recherche, les titulaires, le poste vacant), « Avant la première pose » (la protection, la garde de création, le rechargement), le deuxième groupe (rien à
// recharger), les personnes du groupe, la fiche d'une personne, le verrou, la suppression.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-groupes-poste-ui.mjs        LAB_LANG=fr|en, LAB_SCHEME=light|dark
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, contrastProblems } from './lab-pdf.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';
import { gfsFrame, fits } from './lab-droits.mjs';
import { rowsOf } from './lab-rest.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `groupes-poste-${lang}-${scheme}`;
// Le « Poste » de l'annuaire est d'abord la colonne de texte `Poste` (pas une référence) : la fenêtre ne peut pas le lire, et le dit avec un bouton.
const CONFIG = {
  v: 1, name: 'Nom', title: 'Poste', email: 'Email', phone: 'Tel', lead: 'Chef', manager: 'Responsable', relations: [], columns: ['email'],
  levels: [{ label: 'Pôle', path: ['Structure', 'Nom'] }], fields: [{ col: 'Contrat', filter: true }], edit: { self: true },
};
const ARCHIVISTE = 'Archiviste';

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const LIGHT_READER_OFF = /la lecture légère des fichiers est éteinte pour cette session/;
const unexpected = run => run.problems.filter(problem => !run.allow.some(known => known.test(problem)) && !LIGHT_READER_OFF.test(problem));
const mineOf = async run => ((await rowsOf(run, '_grist_ACLRules')) || []).filter(rule => String(rule.memo || '').startsWith('GFS : Annuaire'));
const toastOf = async frame => (await frame.locator('#toast').innerText().catch(() => '')).trim();
const norm = text => text.replace(/\s+/g, ' ');

// Ouvre la fenêtre de l'annuaire (le bouton du titre de l'explorateur).
async function openAnnuaire(frame, page) {
  await frame.locator('.ex-title-row button', { has: frame.locator('use[href="#i-annuaire"]') }).click();
  await frame.locator('.mod.an').waitFor({ state: 'visible' });
  await frame.locator('.an-person').first().waitFor({ timeout: 25000 });
  await page.waitForTimeout(400);
}

// Un geste qui fait recharger la page à Grist : le cadre de GFS se détache, un autre se rouvre.
async function reloaded(run, frame, selector) {
  for (let i = 0; i < 240 && !frame.isDetached(); i++) await run.page.waitForTimeout(250);
  const next = await gfsFrame(run.page, { keep: true });
  await next.locator(selector).waitFor({ state: 'visible', timeout: 40000 });
  return next;
}

const row = (frame, label) => frame.locator('.an-pgrp-row', { hasText: label });

async function play(run) {
  const { page } = run;
  say('--- 0. le document : des postes (un vacant, un tenu par deux personnes), un annuaire dont le « Poste » est un texte ---');
  await seedAnnuaire(run.frame);
  await run.frame.evaluate(async config => {
    await grist.docApi.applyUserActions([['AddRecord', 'Postes', null, { Libelle: 'Archiviste', Categorie: 'Catégorie B' }], ['UpdateRecord', 'Personnes', 2, { Fonction: 1 }]]);
    const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
    const store = new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true });
    await store.create({ name: 'Annuaire de l’établissement', table: 'Personnes', config });
  }, CONFIG);
  await page.reload();
  let frame = await gfsFrame(page);
  await openAnnuaire(frame, page);

  say('--- 1. activer le partage (la question dit le prix) : « Gérer les partages » s\'ouvre sur « Groupes » avec les deux gestes ---');
  await frame.locator('[data-fk="group"]').click();
  await frame.locator('.mod.ask').waitFor();
  await frame.locator('[data-fk="ask-yes"]').click();
  await frame.locator('.mod.mg .rt-content').waitFor();
  const before = frame;
  await frame.locator('[data-fk="manage-activate"]').click();
  await frame.locator('.mod.ask').waitFor();
  await frame.locator('[data-fk="ask-yes"]').click();
  frame = await reloaded(run, before, '.mod.mg .rt-content');
  const fromPoste = frame.locator('[data-fk="manage-group-poste"]');
  check('« Depuis un poste… » est à côté de « Depuis l\'organigramme… », ouvert, avec sa phrase', (await fromPoste.count()) === 1 && (await fromPoste.getAttribute('aria-disabled')) !== 'true'
    && (await fromPoste.getAttribute('title')) === t('manage.groups.fromPoste.tip') && (await fromPoste.innerText()).includes(t('manage.groups.fromPoste')), await fromPoste.getAttribute('title'));
  check('la ligne des gestes tient dans 700 × 400, lisible', await fits(frame, '.mod.mg'), [await contrastProblems(frame, '.mod.mg')]);
  await shot(frame, '1-gerer');

  say('--- 2. le « Poste » est un texte : une phrase et un bouton, jamais une impasse ---');
  await fromPoste.click();
  await frame.locator('.mod.ask').waitFor({ state: 'visible' });
  const asked = norm(await frame.locator('.mod.ask').innerText());
  check('la question dit pourquoi (un libellé ne désigne pas un poste) et propose « Choisir la colonne du poste… »', asked.includes(t('an.pgrp.fail.text')) && asked.includes(t('imp.poste.set')), asked.slice(0, 200));
  check('la question tient dans 700 × 400, lisible', await fits(frame, '.mod.ask'), [await contrastProblems(frame, '.mod.ask')]);
  await shot(frame, '2-poste-texte');
  await frame.locator('[data-fk="ask-yes"]').click();
  await frame.locator('.mod.an-set').waitFor({ state: 'visible', timeout: 20000 });
  check('le bouton ouvre le réglage de l\'annuaire sur « Hiérarchie » (là où le poste se choisit)', (await frame.locator('[data-fk="pc:title"]').count()) === 1, await frame.locator('.mod.an-set').innerText());
  await shot(frame, '3-reglage-poste');
  await page.keyboard.press('Escape');
  await frame.locator('.mod.an-set').waitFor({ state: 'detached' }).catch(() => {});
  if (await frame.locator('.mod.ask').count()) await frame.locator('[data-fk="ask-yes"], [data-fk="ask-no"]').first().click().catch(() => {});
  check('rien n\'est écrit : ni règle, ni groupe', (await mineOf(run)).length === 0 && ((await rowsOf(run, 'GFS_Groups')) || []).length === 0);
  // le « Poste » du réglage devient la référence `Fonction` (le geste du réglage, ici fait pour la mesure) ; la fenêtre le lit alors comme une référence.
  await frame.evaluate(async () => {
    const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
    const store = new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true });
    const [first] = await store.list();
    await store.save(first, { ...first.config, title: 'Fonction' });
  });

  say('--- 3. la fenêtre des postes : la liste, les titulaires, le vacant, la recherche ---');
  if (!(await frame.locator('.mod.mg .rt-content').count())) throw new Error('« Gérer les partages » s\'est fermée');
  await frame.locator('[data-fk="manage-group-poste"]').click();
  await frame.locator('.mod.an-grp').waitFor({ state: 'visible', timeout: 30000 });
  check('la fenêtre porte son titre', (await frame.locator('.mod.an-grp h2').innerText()) === t('an.pgrp.title'));
  check('la fenêtre tient dans 700 × 400, pied et titre en place, lisible', await fits(frame, '.mod.an-grp'), [await contrastProblems(frame, '.mod.an-grp')]);
  const count = await frame.locator('.an-pgrp-row').count();
  check('la liste porte les 19 postes de la table (18 + l\'archiviste)', count === 19, count);
    const two = frame.locator('.an-pgrp-n', { hasText: t('an.pgrp.holders', { n: 2 }) });
  check('un poste a deux titulaires', (await two.count()) === 1, await frame.locator('.an-pgrp-n').allInnerTexts());
  check('un poste est vacant, et la liste le dit (grisé, jamais retiré)', (await row(frame, ARCHIVISTE).locator('.is-vacant').innerText()) === t('an.pgrp.vacant'));
  check('rien n\'est choisi : « Créer le groupe » est grisé, avec sa raison, et le nom ne se tape pas', (await frame.locator('[data-fk="pgrp-ok"]').getAttribute('aria-disabled')) === 'true'
    && (await frame.locator('.an-grp-why').innerText()).trim() === t('an.pgrp.p.poste') && await frame.locator('[data-fk="pgrp-name"]').isDisabled());
  await shot(frame, '4-postes-vide');
  await frame.locator('[data-fk="pgrp-q"]').fill('ARCHIVISTE');
  check('la recherche garde le poste (casse ignorée)', (await frame.locator('.an-pgrp-row').count()) === 1);
  await frame.locator('[data-fk="pgrp-q"]').fill('directeur finances');
  check('les mots dans n\'importe quel ordre', (await frame.locator('.an-pgrp-row').count()) === 1, await frame.locator('.an-pgrp-row').allInnerTexts());
  await frame.locator('[data-fk="pgrp-q"]').fill('zzzz');
  check('aucun poste ne correspond : la liste le dit', (await frame.locator('.mod.an-grp .an-pgrp-list').innerText()).includes(t('an.pgrp.noPoste')));
  await frame.locator('[data-fk="pgrp-q"]').fill('');

  say('--- 4. choisir un poste, plusieurs, un vacant : le nom, le compte, l\'avertissement ---');
  await row(frame, 'Directeur des finances').click();
  const name = await frame.locator('[data-fk="pgrp-name"]').inputValue();
  check('le nom proposé est le libellé du poste', name.startsWith('Directeur des finances'), name);
  check('le compte est celui des titulaires du poste (un)', Number(await frame.locator('.an-grp-big').innerText()) === 1);
  check('« Créer le groupe » est ouvert', (await frame.locator('[data-fk="pgrp-ok"]').getAttribute('aria-disabled')) === 'false');
  await row(frame, 'Directrice générale des services').click();
  check('deux postes : le nom les résume (60 signes au plus), le compte les additionne (un titulaire, puis deux)', (await frame.locator('[data-fk="pgrp-name"]').inputValue()).includes(' +') && Number(await frame.locator('.an-grp-big').innerText()) === 3,
    [await frame.locator('[data-fk="pgrp-name"]').inputValue(), await frame.locator('.an-grp-big').innerText()]);
  await row(frame, ARCHIVISTE).click();
  check('un poste vacant se dit, sans rien bloquer', (await frame.locator('.an-grp-twin').innerText()).includes(t('an.pgrp.vacantWarn', { n: 1 })) && (await frame.locator('[data-fk="pgrp-ok"]').getAttribute('aria-disabled')) === 'false',
    await frame.locator('.an-grp-twin').innerText());
  check('la fenêtre chargée tient dans 700 × 400, lisible', await fits(frame, '.mod.an-grp'), [await contrastProblems(frame, '.mod.an-grp')]);
  await shot(frame, '5-postes-choisis');
  await row(frame, ARCHIVISTE).click();
  await row(frame, 'Directrice générale des services').click();
  await frame.locator('[data-fk="pgrp-name"]').fill('Direction financière');
  check('un nom tapé ne suit plus les postes', (await frame.locator('[data-fk="pgrp-name"]').inputValue()) === 'Direction financière' && (await frame.locator('.an-grp-big').innerText()) === '1');

  say('--- 5. « Avant la première pose » : la protection, la garde de création, le rechargement ; rien d\'écrit avant l\'accord ---');
  await frame.locator('[data-fk="pgrp-ok"]').click();
  await frame.locator('.mod.an-grp-pose').waitFor({ state: 'visible' });
  const pose = norm(await frame.locator('.mod.an-grp-pose').innerText());
  check('la fenêtre dit la protection de l\'adresse et du poste, la garde de création et le rechargement ; aucune colonne d\'aide',
    pose.includes('Email, Fonction') && pose.includes(t('an.grp.pose.guard', { cols: 'Fonction' })) && pose.includes(t('an.grp.pose.reload')) && !pose.includes('GFS_Node'), pose.slice(0, 400));
  check('elle tient dans 700 × 400 et reste lisible', await fits(frame, '.mod.an-grp-pose'), [await contrastProblems(frame, '.mod.an-grp-pose')]);
  check('rien n\'est écrit avant l\'accord', (await mineOf(run)).length === 0 && ((await rowsOf(run, 'GFS_Groups')) || []).length === 0);
  await frame.locator('[data-fk="grp-code"]').click();
  const code = await frame.locator('.an-lk-code').innerText();
  check('les règles exactes disent la création refusée aux non-propriétaires quand le poste est rempli', /newRec\.Fonction/.test(code) && /user\.Access not in \[OWNER\]/.test(code), code.slice(0, 400));
  await frame.locator('.an-grp-pose .an-lk-body').evaluate(node => { node.scrollTop = node.scrollHeight; });
  await shot(frame, '6-pose');
  await frame.locator('[data-fk="grp-pose-cancel"]').click();
  await frame.locator('.mod.an-grp-pose').waitFor({ state: 'detached' });
  check('« Annuler » n\'écrit rien', (await mineOf(run)).length === 0 && ((await rowsOf(run, 'GFS_Groups')) || []).length === 0);

  say('--- 6. « Poser et créer le groupe » : la ligne, les règles, un seul rechargement ---');
  await frame.locator('.mod.an-grp').waitFor({ state: 'detached' }).catch(() => {});
  await frame.locator('[data-fk="manage-group-poste"]').click();
  await frame.locator('.mod.an-grp').waitFor({ state: 'visible' });
  await row(frame, 'Directeur des finances').click();
  await frame.locator('[data-fk="pgrp-name"]').fill('Direction financière');
  await frame.locator('[data-fk="pgrp-ok"]').click();
  await frame.locator('.mod.an-grp-pose').waitFor({ state: 'visible' });
  const old = frame;
  await frame.locator('[data-fk="grp-pose-ok"]').click();
  frame = await reloaded(run, old, '.mod.mg .rt-content');
  const made = ((await rowsOf(run, 'GFS_Groups')) || []).find(each => each.Name === 'Direction financière');
  check('le groupe est écrit : sa source, la colonne du poste, le numéro de ligne du poste, ses membres calculés', Boolean(made) && made.Source === 'poste:Personnes' && made.SourceGroup === 'Fonction'
    && /^\d+$/.test(made.Node) && Number(made.Count) === 1, JSON.stringify(made));
  const rules = await mineOf(run);
  check('Grist a les règles de GFS (une note chacune), dont la garde de création', rules.length >= 3 && rules.every(rule => /^GFS : Annuaire · /.test(rule.memo)) && rules.some(rule => rule.permissionsText === '-C'),
    rules.map(rule => `${rule.permissionsText} ${rule.aclFormula}`));
  const helpers = ((await rowsOf(run, '_grist_Tables_column')) || []).filter(column => /^GFS_(Node|Editors)$/.test(column.colId));
  check('aucune colonne d\'aide dans l\'annuaire (le poste se lit dans sa colonne)', helpers.length === 0, helpers.map(column => column.colId));
  check('« Gérer les partages » se rouvre sur « Groupes » avec le groupe, son origine, son nombre', (await frame.locator('.mod.mg .rr[data-origin="poste"]').count()) === 1
    && (await frame.locator('.mod.mg .rr[data-origin="poste"]').innerText()).includes(t('manage.groups.poste', { table: 'Personnes' })), await frame.locator('.mod.mg').innerText());
  check('un groupe de poste n\'a pas de bouton « Annuaire » (il n\'a pas de niveau)', (await frame.locator('[data-fk="manage-where-Direction financière"]').count()) === 0);
  check('« Gérer les partages » tient dans 700 × 400, lisible', await fits(frame, '.mod.mg'), [await contrastProblems(frame, '.mod.mg')]);
  await shot(frame, '7-gerer');

  say('--- 7. les personnes du groupe ---');
  await frame.locator('[data-fk="manage-members-Direction financière"]').click();
  check('« Voir » montre les adresses du groupe (autant que le groupe en compte)', (await frame.locator('.mod.mg .sg-members .an-pill').count()) === 1);
  await shot(frame, '8-membres');

  say('--- 8. un deuxième groupe : le poste vacant et celui à deux titulaires, aucune règle de plus, rien ne recharge ---');
  const stay = frame;
  const rulesBefore = (await mineOf(run)).length;
  await frame.locator('[data-fk="manage-group-poste"]').click();
  await frame.locator('.mod.an-grp').waitFor({ state: 'visible' });
  await row(frame, ARCHIVISTE).click();
  await row(frame, 'Directrice générale des services').click();
  await frame.locator('[data-fk="pgrp-name"]').fill('Archives et pôle');
  await frame.locator('[data-fk="pgrp-ok"]').click();
  await frame.locator('.mod.an-grp').waitFor({ state: 'detached' });
  await page.waitForTimeout(800);
  check('pas de fenêtre « avant la pose » (déjà posé), et la page n\'a pas rechargé', (await frame.locator('.mod.an-grp-pose').count()) === 0 && !stay.isDetached());
  const second = ((await rowsOf(run, 'GFS_Groups')) || []).find(each => each.Name === 'Archives et pôle');
  check('le groupe est écrit, avec deux postes, deux personnes ; aucune règle de plus', Boolean(second) && /^\d+,\d+$/.test(second.Node) && Number(second.Count) === 2 && (await mineOf(run)).length === rulesBefore,
    JSON.stringify(second));
  check('la phrase dit que le groupe est créé', (await toastOf(frame)).includes('Archives et pôle'), await toastOf(frame));
  await frame.locator('.mod.mg .rr[data-group="Archives et pôle"]').waitFor({ timeout: 15000 });
  check('la liste montre les deux groupes', (await frame.locator('.mod.mg .rr[data-origin="poste"]').count()) === 2);
  await frame.locator('[data-fk="manage-group-poste"]').click();
  await frame.locator('.mod.an-grp').waitFor({ state: 'visible' });
  await row(frame, 'Directeur des finances').click();
  await frame.locator('[data-fk="pgrp-name"]').fill('direction FINANCIÈRE');
  check('un nom déjà pris est refusé, et le dit', (await frame.locator('[data-fk="pgrp-ok"]').getAttribute('aria-disabled')) === 'true' && (await frame.locator('.an-grp-why').innerText()).trim() === t('an.grp.p.taken'));
  await frame.locator('[data-fk="pgrp-cancel"]').click();
  await frame.locator('[data-fk="ask-yes"], [data-fk="leave-discard"]').first().click({ timeout: 3000 }).catch(() => {});
  await frame.locator('.mod.an-grp').waitFor({ state: 'detached', timeout: 5000 }).catch(() => {});

  say('--- 9. supprimer le deuxième groupe : le premier garde la protection ---');
  await frame.locator('[data-fk="manage-remove-Archives et pôle"]').click();
  await frame.locator('.mod.ask').waitFor();
  await frame.locator('[data-fk="ask-yes"]').click();
  await frame.locator('.mod.mg .rr[data-group="Archives et pôle"]').waitFor({ state: 'detached', timeout: 15000 });
  check('le groupe est retiré de la table ; les règles restent (le premier groupe lit toujours le poste)', !((await rowsOf(run, 'GFS_Groups')) || []).some(each => each.Name === 'Archives et pôle')
    && (await mineOf(run)).length === rulesBefore);
  await page.keyboard.press('Escape');
  await frame.locator('.mod.mg').waitFor({ state: 'detached' }).catch(() => {});

  say('--- 10. la fiche d\'une personne : son groupe, avec son origine « poste » ---');
  await openAnnuaire(frame, page);
  await frame.locator('.an-person', { hasText: 'Nathan Roussel' }).click();
  await frame.locator('.an-fg-n').first().waitFor({ state: 'visible', timeout: 15000 });
  const names = await frame.locator('.an-fg-n').allInnerTexts();
  check('la fiche liste « Direction financière », avec l\'origine « poste »', names.includes('Direction financière') && (await frame.locator('.an-fg-k').first().innerText()).includes(t('an.fiche.groups.poste')), names);
  await frame.locator('.an-fg').scrollIntoViewIfNeeded();
  await shot(frame, '9-fiche');
  const weak = (await contrastProblems(frame, '.mod.an')).filter(problem => problem.text !== t('an.guide.see'));
  check('la fiche reste lisible (contraste de 4,5:1)', weak.length === 0, weak);

  say('--- 11. le verrou de l\'annuaire : la protection du poste est dite et se garde ---');
  await frame.locator('[data-fk="configure"]').click();
  await frame.locator('[data-fk="tab:options"]').click();
  await frame.locator('[data-fk="ol:open"]').click();
  await frame.locator('.mod.an-lk').waitFor({ state: 'visible', timeout: 30000 });
  check('la fenêtre dit que seule la protection des groupes est posée (organigramme ou poste)', (await frame.locator('.an-lk-state').innerText()).trim() === t('an.lock.state.groups'), await frame.locator('.an-lk-state').innerText());
  check('« Retirer le verrou » est grisé (rien à retirer que la protection des groupes)', (await frame.locator('[data-fk="lk-remove"]').getAttribute('aria-disabled')) === 'true');
  check('la fenêtre du verrou tient dans 700 × 400, lisible', await fits(frame, '.mod.an-lk'), [await contrastProblems(frame, '.mod.an-lk')]);
  await shot(frame, '10-verrou');
  await frame.locator('[data-fk="lk-cancel"]').click();

  check('aucune erreur de GFS dans la console', unexpected(run).length === 0, unexpected(run));
}

const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, pluginApi, { colorScheme: scheme });
  const run = await openGfs(context, { lang });
  await play(run);
} catch (error) {
  say('ÉCHEC de l\'essai :', String(error && error.message).slice(0, 400));
  for (const page of browser.contexts().flatMap(context => context.pages())) await page.screenshot({ path: join(SHOTS, `${TAG}-erreur.png`) }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
  pages.close();
}
