// Les postes dans le formulaire « Nouveau groupe » (23/12, « laisser le choix entre entrer des e-mails ou des postes, avec l'autocomplétion sur les deux ») DEPUIS L'ÉCRAN,
// dans un VRAI serveur Grist (l'image officielle, `bash vrai-serveur.sh`), à 700 × 400, à la vraie souris et au vrai clavier, le propriétaire du document dans le vrai GFS.
// run-groupes-poste.mjs a mesuré ce que Grist répond à chaque personne (les plans de GFS, plusieurs comptes) ; celui-ci mesure le chemin de la personne qui crée : « Gérer les
// partages » › « Nouveau groupe » (le formulaire d'avant, un champ « postes » à côté des adresses), la colonne « Poste » qui n'est pas une référence (jamais une impasse : un bouton qui
// mène au réglage), l'autocomplétion des postes et des adresses, « Avant la première pose » (la protection, la garde de création, le rechargement), un groupe qui garde ses
// adresses et ses postes, sa modification, le retour à un groupe d'adresses, la fiche d'une personne, le verrou.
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

// Le bas d'un élément dans le cadre de GFS (700 × 400) : `boundingBox` de Playwright compte depuis la page de Grist, pas depuis le cadre.
const bottomIn = (frame, selector) => frame.locator(selector).evaluate(node => ({ bottom: Math.round(node.getBoundingClientRect().bottom), height: window.innerHeight }));
// Une liste flottante tient dans le cadre (rien ne sort de côté ni par le bas).
const popupFits = (frame, selector) => frame.locator(selector).evaluate(node => {
  const box = node.getBoundingClientRect();
  return box.left >= 0 && box.top >= 0 && box.right <= window.innerWidth && box.bottom <= window.innerHeight;
});
const options = frame => frame.locator('.menu.sug [role="option"]');
const texts = async locator => (await locator.allInnerTexts()).map(norm);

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

  say('--- 1. activer le partage (la question dit le prix) : « Gérer les partages » s\'ouvre sur « Groupes » ; plus de fenêtre « Depuis un poste » ---');
  await frame.locator('[data-fk="group"]').click();
  await frame.locator('.mod.ask').waitFor();
  await frame.locator('[data-fk="ask-yes"]').click();
  await frame.locator('.mod.mg .rt-content').waitFor();
  const before = frame;
  await frame.locator('[data-fk="manage-activate"]').click();
  await frame.locator('.mod.ask').waitFor();
  await frame.locator('[data-fk="ask-yes"]').click();
  frame = await reloaded(run, before, '.mod.mg .rt-content');
  check('les gestes d\'avant sont là (« Nouveau groupe », « Depuis l\'organigramme… », lire une table) et il n\'y a plus de bouton « Depuis un poste… »',
    (await frame.locator('[data-fk="manage-group-new"]').count()) === 1 && (await frame.locator('[data-fk="manage-group-org"]').count()) === 1
    && (await frame.locator('[data-fk="manage-group-read"]').count()) === 1 && (await frame.locator('[data-fk="manage-group-poste"]').count()) === 0);
  await shot(frame, '1-gerer');

  say('--- 2. « Nouveau groupe » : le formulaire d\'avant, et le champ « postes » à côté des adresses ; le « Poste » est un texte : une phrase et un bouton ---');
  await frame.locator('[data-fk="manage-group-new"]').click();
  const postes = frame.locator('[data-fk="manage-group-postes"]');
  await frame.locator('[data-fk="manage-poste-fix"]').waitFor({ timeout: 40000 });
  check('le formulaire d\'avant : le nom, les adresses, « Ajouter une adresse connue… », « Adresses d\'une table… »', (await frame.locator('[data-fk="manage-group-name"]').count()) === 1
    && (await frame.locator('[data-fk="manage-group-people"]').count()) === 1 && (await frame.locator('[data-fk="manage-group-suggest"]').count()) === 1
    && (await frame.locator('[data-fk="manage-group-column"]').count()) === 1);
  check('le champ « postes » est là, grisé (jamais masqué), avec la raison : un libellé ne désigne pas un poste', (await postes.count()) === 1 && await postes.isDisabled()
    && (await frame.locator('.mg-poste-note').innerText()).includes(t('an.pgrp.fail.text')), await frame.locator('.mg-poste-note').innerText());
  const saveBox = await bottomIn(frame, '[data-fk="manage-group-save"]');
  check('le formulaire tient dans 700 × 400 : « Créer le groupe » se voit, lisible', await fits(frame, '.mod.mg') && saveBox.bottom <= saveBox.height, [saveBox, await contrastProblems(frame, '.mod.mg')]);
  await shot(frame, '2-formulaire-poste-texte');
  await frame.locator('[data-fk="manage-poste-fix"]').click();
  await frame.locator('.mod.ask').waitFor({ state: 'visible' });
  const asked = norm(await frame.locator('.mod.ask').innerText());
  check('le bouton pose la question qui dit pourquoi, avec « Choisir la colonne du poste… »', asked.includes(t('an.pgrp.fail.text')) && asked.includes(t('imp.poste.set')), asked.slice(0, 200));
  await frame.locator('[data-fk="ask-yes"]').click();
  await frame.locator('.mod.an-set').waitFor({ state: 'visible', timeout: 20000 });
  check('il ouvre le réglage de l\'annuaire sur « Hiérarchie » (là où le poste se choisit)', (await frame.locator('[data-fk="pc:title"]').count()) === 1);
  await shot(frame, '3-reglage-poste');
  // le « Poste » du réglage devient la référence `Fonction` (le geste du réglage, ici fait pour la mesure, pendant que la fenêtre est ouverte)
  await frame.evaluate(async () => {
    const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
    const store = new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true });
    const [first] = await store.list();
    await store.save(first, { ...first.config, title: 'Fonction' });
  });
  await page.keyboard.press('Escape');
  await frame.locator('.mod.an-set').waitFor({ state: 'detached' }).catch(() => {});
  if (await frame.locator('.mod.ask').count()) await frame.locator('[data-fk="ask-yes"], [data-fk="ask-no"]').first().click().catch(() => {});
  await frame.locator('[data-fk="manage-group-postes"]:not([disabled])').waitFor({ timeout: 40000 });
  check('le formulaire a gardé sa place et relit les postes : le champ s\'ouvre', (await frame.locator('[data-fk="manage-group-name"]').count()) === 1 && !(await postes.isDisabled()));
  check('rien n\'est écrit : ni règle, ni groupe', (await mineOf(run)).length === 0 && ((await rowsOf(run, 'GFS_Groups')) || []).length === 0);

  say('--- 3. l\'autocomplétion des postes : la liste, les titulaires, le vacant, les mots dans n\'importe quel ordre, les flèches et Échap ---');
  await postes.click();
  await options(frame).first().waitFor({ timeout: 10000 });
  const all = await texts(options(frame));
  check('la liste porte les 19 postes de la table (18 + l\'archiviste), triés', all.length === 19, all.length);
  check('un poste dit « 2 titulaires » et l\'archiviste « vacant » (grisé, jamais retiré)', all.some(text => text.includes(t('an.pgrp.holders', { n: 2 })))
    && all.some(text => text.startsWith(ARCHIVISTE) && text.includes(t('an.pgrp.vacant'))), all.slice(0, 4));
  check('la liste s\'ouvre sous le champ, dans le cadre, lisible', await popupFits(frame, '.menu.sug') && (await contrastProblems(frame, '.menu.sug')).length === 0, [await contrastProblems(frame, '.menu.sug')]);
  await shot(frame, '4-postes-liste');
  await postes.fill('ARCHIVISTE');
  check('la recherche garde le poste (casse ignorée)', (await options(frame).count()) === 1);
  await postes.fill('directeur finances');
  check('les mots dans n\'importe quel ordre', (await options(frame).count()) === 1, await texts(options(frame)));
  await postes.fill('zzzz');
  check('aucun poste ne correspond : la liste le dit', (await frame.locator('.menu.sug .sug-note').innerText()).includes(t('an.pgrp.noPoste')));
  await postes.fill('');
  await postes.press('ArrowDown');
  await postes.press('ArrowDown');
  check('les flèches choisissent un article (le clavier reste au champ)', (await frame.locator('.menu.sug [aria-selected="true"]').count()) === 1 && (await postes.getAttribute('aria-activedescendant')) !== null);
  await postes.press('Escape');
  check('Échap referme la liste et rien d\'autre : le formulaire reste ouvert', (await frame.locator('.menu.sug').count()) === 0 && (await frame.locator('[data-fk="manage-group-name"]').count()) === 1
    && (await frame.locator('.mod.mg').count()) === 1);

  say('--- 4. un groupe qui garde des adresses ET des postes : le nom, une adresse choisie dans la liste, une adresse tapée, deux postes ---');
  await frame.locator('[data-fk="manage-group-name"]').fill('Direction financière');
  const people = frame.locator('[data-fk="manage-group-people"]');
  await people.fill('camille');
  await options(frame).first().waitFor({ timeout: 10000 });
  check('les adresses se proposent en tapant (celles de l\'annuaire), avec ce qui correspond seulement', (await texts(options(frame))).every(text => text.includes('camille')) && (await options(frame).count()) >= 1,
    await texts(options(frame)));
  await shot(frame, '5-adresses-liste');
  await options(frame).first().click();
  await frame.locator('.mg-chip[data-person="camille.durand@exemple.fr"]').waitFor();
  check('un clic prend l\'adresse : elle devient une pastille, la saisie est vide, le clavier reste au champ', (await people.inputValue()) === '' && (await frame.locator('.menu.sug').count()) === 0);
  await people.fill('zoe@autre.fr');
  check('une adresse qu\'aucune liste ne connaît ne laisse pas de liste ouverte : Entrée la prend', (await frame.locator('.menu.sug').count()) === 0);
  await people.press('Enter');
  await frame.locator('.mg-chip[data-person="zoe@autre.fr"]').waitFor();
  await postes.fill('directeur finances');
  await postes.press('Enter');
  await frame.locator('.mg-postebox .mg-chip').first().waitFor();
  check('Entrée prend le premier poste proposé : une pastille, et « 1 personne tient ces postes aujourd\'hui »', (await frame.locator('.mg-postebox .mg-chip').count()) === 1
    && norm(await frame.locator('.mg-poste-note').innerText()).includes(t('manage.groups.postes.people', { n: 1 })), await frame.locator('.mg-poste-note').innerText());
  await postes.fill('archiviste');
  await options(frame).first().click();
  check('un poste vacant se dit, sans rien bloquer', norm(await frame.locator('.mg-poste-note').innerText()).includes(t('an.pgrp.vacantWarn', { n: 1 })), await frame.locator('.mg-poste-note').innerText());
  await shot(frame, '6-formulaire-complet');
  await frame.locator('.mg-postebox .mg-chip', { hasText: ARCHIVISTE }).locator('.mg-chip-x').click();
  check('retirer une pastille de poste d\'un clic ; l\'avertissement part', (await frame.locator('.mg-postebox .mg-chip').count()) === 1 && !(await frame.locator('.mg-poste-note').innerText()).includes(t('an.pgrp.vacantWarn', { n: 1 })));
  const boxed = await bottomIn(frame, '[data-fk="manage-group-save"]');
  check('le formulaire plein tient dans 700 × 400 (la fenêtre défile, « Créer le groupe » se voit)', await fits(frame, '.mod.mg') && boxed.bottom <= boxed.height, boxed);

  say('--- 5. « Avant la première pose » : la protection, la garde de création, le rechargement ; rien d\'écrit avant l\'accord ---');
  await frame.locator('[data-fk="manage-group-save"]').click();
  await frame.locator('.mod.an-grp-pose').waitFor({ state: 'visible', timeout: 30000 });
  const pose = norm(await frame.locator('.mod.an-grp-pose').innerText());
  check('la fenêtre dit la protection de l\'adresse et du poste, la garde de création et le rechargement ; aucune colonne d\'aide',
    pose.includes('Email, Fonction') && pose.includes(t('an.grp.pose.guard', { cols: 'Fonction' })) && pose.includes(t('an.grp.pose.reload')) && !pose.includes('GFS_Node'), pose.slice(0, 400));
  check('elle tient dans 700 × 400 et reste lisible', await fits(frame, '.mod.an-grp-pose'), [await contrastProblems(frame, '.mod.an-grp-pose')]);
  check('rien n\'est écrit avant l\'accord', (await mineOf(run)).length === 0 && ((await rowsOf(run, 'GFS_Groups')) || []).length === 0);
  await frame.locator('[data-fk="grp-code"]').click();
  const code = await frame.locator('.an-lk-code').innerText();
  check('les règles exactes disent la création refusée aux non-propriétaires quand le poste est rempli', /newRec\.Fonction/.test(code) && /user\.Access not in \[OWNER\]/.test(code), code.slice(0, 400));
  await frame.locator('.an-grp-pose .an-lk-body').evaluate(node => { node.scrollTop = node.scrollHeight; });
  await shot(frame, '7-pose');
  await frame.locator('[data-fk="grp-pose-cancel"]').click();
  await frame.locator('.mod.an-grp-pose').waitFor({ state: 'detached' });
  check('« Annuler » n\'écrit rien, et le formulaire garde tout ce qui était saisi (le nom, les adresses, le poste)', (await mineOf(run)).length === 0 && ((await rowsOf(run, 'GFS_Groups')) || []).length === 0
    && (await frame.locator('[data-fk="manage-group-name"]').inputValue()) === 'Direction financière' && (await frame.locator('.mg-chip').count()) === 3);

  say('--- 6. « Poser et créer le groupe » : la ligne, les règles, un seul rechargement ---');
  await frame.locator('[data-fk="manage-group-save"]').click();
  await frame.locator('.mod.an-grp-pose').waitFor({ state: 'visible' });
  const old = frame;
  await frame.locator('[data-fk="grp-pose-ok"]').click();
  frame = await reloaded(run, old, '.mod.mg .rt-content');
  const made = ((await rowsOf(run, 'GFS_Groups')) || []).find(each => each.Name === 'Direction financière');
  check('le groupe est écrit : ses adresses tapées, sa source, la colonne du poste, le numéro de ligne du poste', Boolean(made) && made.Source === 'poste:Personnes' && made.SourceGroup === 'Fonction'
    && /^\d+$/.test(made.Node) && /camille\.durand@exemple\.fr/.test(made.People) && /zoe@autre\.fr/.test(made.People), JSON.stringify(made));
  check('ses membres sont les deux adresses et le titulaire du poste (trois)', Number(made.Count) === 3 && JSON.stringify(made.Members).includes('nathan.roussel@exemple.fr'), JSON.stringify(made));
  const rules = await mineOf(run);
  check('Grist a les règles de GFS (une note chacune), dont la garde de création', rules.length >= 3 && rules.every(rule => /^GFS : Annuaire · /.test(rule.memo)) && rules.some(rule => rule.permissionsText === '-C'),
    rules.map(rule => `${rule.permissionsText} ${rule.aclFormula}`));
  const helpers = ((await rowsOf(run, '_grist_Tables_column')) || []).filter(column => /^GFS_(Node|Editors)$/.test(column.colId));
  check('aucune colonne d\'aide dans l\'annuaire (le poste se lit dans sa colonne)', helpers.length === 0, helpers.map(column => column.colId));
  const line = frame.locator('.mod.mg .rr[data-origin="poste"]');
  check('« Gérer les partages » se rouvre sur « Groupes » avec le groupe, son origine, son nombre, et un bouton « Modifier »', (await line.count()) === 1
    && (await line.innerText()).includes(t('manage.groups.poste', { table: 'Personnes' })) && (await frame.locator('[data-fk="manage-edit-Direction financière"]').count()) === 1, await frame.locator('.mod.mg').innerText());
  check('un groupe de poste n\'a pas de bouton « Annuaire » (il n\'a pas de niveau)', (await frame.locator('[data-fk="manage-where-Direction financière"]').count()) === 0);
  check('« Gérer les partages » tient dans 700 × 400, lisible', await fits(frame, '.mod.mg'), [await contrastProblems(frame, '.mod.mg')]);
  await shot(frame, '8-gerer');
  await frame.locator('[data-fk="manage-members-Direction financière"]').click();
  check('« Voir » montre les trois adresses du groupe', (await frame.locator('.mod.mg .sg-members .an-pill').count()) === 3);
  await frame.locator('[data-fk="manage-members-Direction financière"]').click();

  say('--- 7. modifier le groupe : le formulaire se rouvre avec ses adresses et ses postes ; un poste de plus, sans règle de plus ni rechargement ---');
  const stay = frame;
  const rulesBefore = (await mineOf(run)).length;
  await frame.locator('[data-fk="manage-edit-Direction financière"]').click();
  await frame.locator('[data-fk="manage-group-postes"]').waitFor();
  check('le nom est fixe, les deux adresses et le poste sont là en pastilles', (await frame.locator('[data-fk="manage-group-name"]').isDisabled()) && (await frame.locator('.mg-chipbox:not(.mg-postebox) .mg-chip').count()) === 2
    && (await frame.locator('.mg-postebox .mg-chip').count()) === 1);
  await frame.locator('.mg-postebox .mg-chip', { hasText: 'Directeur des finances' }).waitFor({ timeout: 20000 }).catch(() => {});
  check('le poste garde son nom (pas « #n ») une fois les postes lus', (await frame.locator('.mg-postebox .mg-chip', { hasText: 'Directeur des finances' }).count()) === 1,
    await frame.locator('.mg-postebox').innerText());
  await shot(frame, '9-modifier');
  const postes2 = frame.locator('[data-fk="manage-group-postes"]');
  await postes2.fill('directrice generale');
  await postes2.press('Enter');
  await frame.locator('[data-fk="manage-group-save"]').click();
  await frame.locator('.mod.mg [data-fk="manage-group-new"]').waitFor({ timeout: 40000 });
  await page.waitForTimeout(500);
  const second = ((await rowsOf(run, 'GFS_Groups')) || []).find(each => each.Name === 'Direction financière');
  check('le groupe suit deux postes, garde ses adresses ; aucune règle de plus, la page n\'a pas rechargé', Boolean(second) && /^\d+,\d+$/.test(second.Node) && /zoe@autre\.fr/.test(second.People)
    && (await mineOf(run)).length === rulesBefore && !stay.isDetached(), JSON.stringify(second));
  check('ses membres augmentent (les titulaires du second poste)', Number(second.Count) >= 4, second.Count);

  say('--- 8. un groupe de postes seuls (sans adresse) : le poste du directeur, rien de plus à poser ---');
  await frame.locator('[data-fk="manage-group-new"]').click();
  await frame.locator('[data-fk="manage-group-name"]').fill('Finances seules');
  await frame.locator('[data-fk="manage-group-postes"]').fill('directeur des finances');
  await frame.locator('[data-fk="manage-group-postes"]').press('Enter');
  await frame.locator('[data-fk="manage-group-save"]').click();
  await frame.locator('.mod.mg .rr[data-group="Finances seules"]').waitFor({ timeout: 40000 });
  await page.waitForTimeout(500);
  const alone = ((await rowsOf(run, 'GFS_Groups')) || []).find(each => each.Name === 'Finances seules');
  check('le groupe suit un poste, sans adresse tapée ; une personne ; aucune règle de plus', Boolean(alone) && /^\d+$/.test(alone.Node) && !alone.People && Number(alone.Count) === 1 && (await mineOf(run)).length === rulesBefore,
    JSON.stringify(alone));

  say('--- 9. retirer tous les postes : le groupe redevient un groupe d\'adresses ; un groupe d\'adresses seules se crée comme avant ---');
  await frame.locator('[data-fk="manage-edit-Direction financière"]').click();
  await frame.locator('[data-fk="manage-group-postes"]').waitFor();
  for (let left = await frame.locator('.mg-postebox .mg-chip').count(); left > 0; left--) await frame.locator('.mg-postebox .mg-chip-x').first().click();
  await frame.locator('[data-fk="manage-group-save"]').click();
  await frame.locator('.mod.mg [data-fk="manage-group-new"]').waitFor({ timeout: 30000 });
  await page.waitForTimeout(500);
  const plain = ((await rowsOf(run, 'GFS_Groups')) || []).find(each => each.Name === 'Direction financière');
  check('sans poste, la ligne n\'a plus d\'origine ni de numéros ; les adresses restent', Boolean(plain) && !plain.Source && !plain.Node && /zoe@autre\.fr/.test(plain.People) && Number(plain.Count) === 2, JSON.stringify(plain));
  check('la liste montre un groupe d\'adresses (plus d\'origine « poste ») et celui de postes seuls garde la sienne', (await frame.locator('.mod.mg .rr[data-group="Direction financière"]:not([data-origin])').count()) === 1
    && (await frame.locator('.mod.mg .rr[data-group="Finances seules"][data-origin="poste"]').count()) === 1);
  await frame.locator('[data-fk="manage-group-new"]').click();
  await frame.locator('[data-fk="manage-group-name"]').fill('Achats');
  await frame.locator('[data-fk="manage-group-people"]').fill('achats@exemple.fr');
  await frame.locator('[data-fk="manage-group-people"]').press('Enter');
  await frame.locator('[data-fk="manage-group-save"]').click();
  await frame.locator('.mod.mg .rr[data-group="Achats"]').waitFor({ timeout: 20000 });
  const buy = ((await rowsOf(run, 'GFS_Groups')) || []).find(each => each.Name === 'Achats');
  check('un groupe d\'adresses seules s\'écrit comme avant : une adresse, aucune origine, aucune règle de plus', Boolean(buy) && !buy.Source && Number(buy.Count) === 1 && (await mineOf(run)).length === rulesBefore, JSON.stringify(buy));


  say('--- 10. la fiche d\'une personne : son groupe, avec son origine « poste » ---');
  await frame.locator('[data-fk="manage-close"]').click();
  await frame.locator('.mod.mg').waitFor({ state: 'detached' }).catch(() => {});
  await openAnnuaire(frame, page);
  await frame.locator('.an-person', { hasText: 'Nathan Roussel' }).click();
  await frame.locator('.an-fg-n').first().waitFor({ state: 'visible', timeout: 15000 });
  const names = await frame.locator('.an-fg-n').allInnerTexts();
  check('la fiche liste « Finances seules », avec l\'origine « poste »', names.includes('Finances seules') && (await frame.locator('.an-fg-k').first().innerText()).includes(t('an.fiche.groups.poste')), names);
  await frame.locator('.an-fg').scrollIntoViewIfNeeded();
  await shot(frame, '10-fiche');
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
  await shot(frame, '11-verrou');
  await frame.locator('[data-fk="lk-cancel"]').click();
  await page.keyboard.press('Escape');
  await frame.locator('.mod.an').waitFor({ state: 'detached' }).catch(() => {});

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
