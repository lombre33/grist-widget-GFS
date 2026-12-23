// « Service entier » du choix par l'organigramme, la fenêtre « Nouveau groupe depuis l'organigramme » de l'annuaire (« Cocher plusieurs… ») et les titulaires au survol
// (23/12) DEPUIS L'ÉCRAN, dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris. Mesure : le groupe SUIT un service (une personne ou un poste ajouté
// plus tard au service entre dans `Members` sans aucun geste, une personne qui change de service sort), la colonne `Follow`, la pastille « … · suit le service », les lignes
// grisées « Suivi par … », la première pose (la colonne d'aide `GFS_Node`, `Follow`), la modification d'un groupe (on cesse de suivre), la fenêtre du niveau de l'annuaire avec son bouton
// « Cocher plusieurs… » (le choix à cases, le nom, le retour à un seul niveau, le vide sous la recherche, l'homonyme sous le niveau qui n'en est pas un) et les noms des titulaires au survol.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-choix-service.mjs        LAB_LANG=fr|en, LAB_SCHEME=light|dark
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, contrastProblems, fitPanel } from './lab-pdf.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';
import { gfsFrame, fits } from './lab-droits.mjs';
import { openAnnuaire, reloaded, bottomIn, norm } from './lab-groupes.mjs';
import { rowsOf } from './lab-rest.mjs';
import { abandonLeave } from './lab-saisie.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `choix-service-${lang}-${scheme}`;
const LEVELS = [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }];
const CONFIG = { v: 1, name: 'Nom', title: 'Fonction', email: 'Email', phone: 'Tel', lead: 'Chef', manager: 'Responsable', relations: [], columns: ['email'],
  levels: LEVELS, fields: [], edit: { self: true } };
const FINANCES = 'Direction des finances', RESSOURCES = 'Pôle Ressources', RH = 'Direction des ressources humaines';

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const LIGHT_READER_OFF = /la lecture légère des fichiers est éteinte pour cette session/;
const unexpected = run => run.problems.filter(problem => !run.allow.some(known => known.test(problem)) && !LIGHT_READER_OFF.test(problem));
const nodeOf = (frame, name) => frame.locator('.op-tn', { has: frame.locator('.op-nm > span', { hasText: new RegExp(`^${name}$`) }) });
const summary = async frame => norm(await frame.locator('.op-sum b').innerText());
const groupOf = async (run, name) => ((await rowsOf(run, 'GFS_Groups')) || []).find(each => each.Name === name);
const membersOf = async (run, name) => JSON.stringify(((await groupOf(run, name)) || {}).Members || []);
const FIN_ID = `\u001f0:${RESSOURCES}\u001f1:${FINANCES}`;

async function seed(run) {
  await seedAnnuaire(run.frame);
  await run.frame.evaluate(async config => {
    await grist.docApi.applyUserActions([
      // trois titulaires pour le poste de la directrice générale (le survol les nomme) ; une personne dont le service porte le nom de son pôle (l'homonyme « ADERA › ADERA »)
      ['AddRecord', 'Personnes', null, { Nom: 'Alice Doublon', Poste: 'Adjointe', Email: 'alice.doublon@exemple.fr', Fonction: 1 }],
      ['AddRecord', 'Personnes', null, { Nom: 'Bruno Doublon', Poste: 'Adjoint', Email: 'bruno.doublon@exemple.fr', Fonction: 1 }],
      ['AddRecord', 'Personnes', null, { Nom: 'Jumeau Test', Poste: 'Chargé', Email: 'jumeau.test@exemple.fr', Structure: 2, Service: 'Pôle Numérique' }]]);
    const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
    const store = new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true });
    await store.create({ name: 'Annuaire de l’établissement', table: 'Personnes', config });
  }, CONFIG);
}

async function firstForm(run) {
  const { page } = run;
  await page.reload();
  let frame = await gfsFrame(page);
  await openAnnuaire(frame, page);
  await frame.locator('[data-fk="group"]').click();
  await frame.locator('.mod.ask').waitFor();
  await frame.locator('[data-fk="ask-yes"]').click();
  await frame.locator('.mod.mg .rt-content').waitFor();
  const before = frame;
  await frame.locator('[data-fk="manage-activate"]').click();
  await frame.locator('.mod.ask').waitFor();
  await frame.locator('[data-fk="ask-yes"]').click();
  frame = await reloaded(run, before, '.mod.mg .rt-content');
  await frame.locator('[data-fk="manage-group-new"]').click();
  await frame.locator('[data-fk="manage-group-postes"]:not([disabled])').waitFor({ timeout: 40000 });
  return frame;
}

async function playService(run, frame0) {
  const { page } = run;
  let frame = frame0;
  const org = () => frame.locator('[data-fk="manage-group-org-pick"]');
  say('--- 1. les titulaires au survol : la liste des postes et le choix à cases nomment les trois titulaires ---');
  await frame.locator('[data-fk="manage-group-name"]').fill('Finances suivies');
  await frame.locator('[data-fk="manage-group-postes"]').click();
  const dg = frame.locator('.menu.sug-multi .sug-multi-item', { hasText: 'Directrice générale des services' });
  await dg.waitFor({ timeout: 10000 });
  const tip = (await dg.getAttribute('title')) || '';
  check('la ligne « 3 titulaires » porte leurs noms au survol (un par ligne, par ordre alphabétique)', tip === 'Alice Doublon\nBruno Doublon\nHélène Marchetti', tip);
  await frame.locator('[data-fk="manage-poste-done"]').click();
  await org().click();
  await frame.locator('.mod.op').waitFor({ state: 'visible', timeout: 30000 });
  await frame.locator('.op-row', { hasText: 'Directrice générale des services' }).first().waitFor();
  const who = frame.locator('.op-row', { hasText: 'Directrice générale des services' }).first().locator('.op-who');
  check('dans le choix à cases, « 3 titulaires » dit les noms au survol', (await who.innerText()).includes('3') && (await who.getAttribute('title')) === 'Alice Doublon\nBruno Doublon\nHélène Marchetti',
    await who.getAttribute('title'));

  say('--- 2. « Service entier » : une case de nœud suit le service (étiquette « suit »), ce qui est dessous est grisé, coché, avec sa raison ---');
  check('les deux manières de cocher un service sont là : « Postes actuels » et « Service entier »', (await frame.locator('[data-fk="orgpick-fm-now"]').count()) === 1
    && (await frame.locator('[data-fk="orgpick-fm-whole"]').count()) === 1);
  await frame.locator('[data-fk="orgpick-fm-whole"]').click();
  await nodeOf(frame, RESSOURCES).locator('.op-chev').click();
  await nodeOf(frame, FINANCES).waitFor();
  await nodeOf(frame, FINANCES).locator('.op-cbtn').click();
  check('le nœud dit « suit » à la place de son compte ; la phrase du pied compte un service suivi', (await nodeOf(frame, FINANCES).locator('small.is-follow').innerText()) === t('orgpick.badge')
    && (await summary(frame)) === t('orgpick.sum.follow', { n: 1 }), await summary(frame));
  await nodeOf(frame, FINANCES).locator('.op-chev').click();
  const budget = nodeOf(frame, 'Budget');
  await budget.waitFor();
  check('le service dessous (Budget) a sa case pleine et grisée, avec la raison au survol', (await budget.getAttribute('aria-checked')) === 'true'
    && (await budget.locator('.op-cbtn').getAttribute('aria-disabled')) === 'true' && (await budget.locator('.op-cbtn').getAttribute('title')) === t('orgpick.followed', { name: FINANCES }),
  await budget.locator('.op-cbtn').getAttribute('title'));
  await nodeOf(frame, FINANCES).locator('.op-nm').click();
  const rows = frame.locator('.op-row');
  check('la liste du service montre ses 4 postes cochés et grisés « Suivi par … »', (await rows.count()) === 4 && (await frame.locator('.op-row.is-on.is-locked').count()) === 4
    && (await rows.first().getAttribute('title')) === t('orgpick.followed', { name: FINANCES }), [await rows.count(), await rows.first().getAttribute('title')]);
  const foot = await bottomIn(frame, '[data-fk="orgpick-ok"]');
  check('la fenêtre tient dans 700 × 400 avec son choix « Postes actuels / Service entier », lisible', await fits(frame, '.mod.op') && foot.bottom <= foot.height
    && (await contrastProblems(frame, '.mod.op')).length === 0, [foot, await contrastProblems(frame, '.mod.op')]);
  await shot(frame, '1-service-entier');
  await nodeOf(frame, FINANCES).locator('.op-cbtn').click();
  check('cliquer encore sur le service cesse de le suivre : plus d\'étiquette, plus rien de coché', (await nodeOf(frame, FINANCES).locator('small.is-follow').count()) === 0
    && (await summary(frame)) === t('orgpick.sum.none'), await summary(frame));
  await nodeOf(frame, FINANCES).locator('.op-cbtn').click();
  await frame.locator('[data-fk="orgpick-fm-now"]').click();
  await nodeOf(frame, RH).locator('.op-nm').click();
  await frame.locator('.op-row').first().click();
  await frame.locator('[data-fk="orgpick-mode-people"]').click();
  await frame.locator('.op-tn').first().locator('.op-nm').click();
  await frame.locator('.op-row', { hasText: 'Zoé Mercier' }).click();
  check('un service suivi, un poste et une personne se mêlent : « 1 service suivi · 1 poste · 1 personne »', (await summary(frame)) === `${t('orgpick.sum.follow', { n: 1 })} · ${t('orgpick.sum.postes', { n: 1 })} · ${t('orgpick.sum.people', { n: 1 })}`, await summary(frame));
  await frame.locator('[data-fk="orgpick-ok"]').click();
  await frame.locator('.mod.op').waitFor({ state: 'detached' });
  const chip = frame.locator('.mg-chip.is-follow');
  check('le formulaire montre « Direction des finances · suit le service », le poste et l\'adresse', (await chip.count()) === 1 && norm(await chip.innerText()).includes(t('manage.groups.postes.followChip', { name: FINANCES }))
    && (await frame.locator('.mg-postebox .mg-chip:not(.is-follow)').count()) === 1 && (await frame.locator('.mg-chip[data-person="zoe.mercier@exemple.fr"]').count()) === 1);
  const sentence = norm(await frame.locator('.mg-poste-note').innerText());
  check('la phrase du formulaire compte les personnes : 4 du service, 1 du poste (6 avec l\'adresse tapée ailleurs)', sentence.includes(t('manage.groups.postes.people', { n: 5 })), sentence);
  await shot(frame, '2-formulaire');

  say('--- 3. la première pose dit ce qui s\'ajoute (la colonne d\'aide des chemins, `Follow`) ; le groupe est écrit ---');
  // un document d'avant (sa table des groupes ne porte pas encore `Follow`) : la colonne s'ajoute, sans rien recharger
  await frame.evaluate(async () => { await grist.docApi.applyUserActions([['RemoveColumn', 'GFS_Groups', 'Follow']]); });
  await frame.locator('[data-fk="manage-group-save"]').click();
  await frame.locator('.mod.an-grp-pose').waitFor({ state: 'visible', timeout: 30000 });
  const pose = norm(await frame.locator('.mod.an-grp-pose').innerText());
  check('« Avant la première pose » nomme la colonne d\'aide GFS_Node et la colonne Follow que la table des groupes apprend', pose.includes('GFS_Node')
    && pose.includes(t('an.grp.pose.groups.follow', { names: 'Follow' })), pose.slice(0, 700));
  const old = frame;
  await frame.locator('[data-fk="grp-pose-ok"]').click();
  frame = await reloaded(run, old, '.mod.mg .rt-content');
  const made = await groupOf(run, 'Finances suivies');
  check('la ligne : source « poste », `Follow` = le nœud de la direction, un seul poste dans `Node`, l\'adresse choisie', Boolean(made) && made.Source === 'poste:Personnes' && made.Follow === FIN_ID
    && String(made.Node).split(',').filter(Boolean).length === 1 && /zoe\.mercier@/.test(made.People), JSON.stringify(made));
  const members = await membersOf(run, 'Finances suivies');
  check('ses membres : les 4 personnes du service, la titulaire du poste, l\'adresse ; personne de l\'informatique', /nathan\.roussel@/.test(members) && /camille\.durand@/.test(members)
    && /theo\.lambert@/.test(members) && /ines\.marchand@/.test(members) && /zoe\.mercier@/.test(members) && !/louis\.girard@/.test(members), members);

  say('--- 4. le groupe SUIT le service : une fiche créée plus tard entre toute seule, une fiche qui change de service sort ---');
  await frame.evaluate(async () => {
    await grist.docApi.applyUserActions([['AddRecord', 'Postes', null, { Libelle: 'Gestionnaire de projet', Categorie: 'Catégorie A' }]]);
    const posts = await grist.docApi.fetchTable('Postes');
    await grist.docApi.applyUserActions([['AddRecord', 'Personnes', null, { Nom: 'Nouvelle Recrue', Poste: 'Gestionnaire', Email: 'nouvelle.recrue@exemple.fr', Structure: 10, Service: 'Budget',
      Fonction: posts.id[posts.id.length - 1] }]]);
  });
  await page.waitForTimeout(1500);
  check('la personne ajoutée au service Budget est dans le groupe sans aucun geste', /nouvelle\.recrue@/.test(await membersOf(run, 'Finances suivies')), await membersOf(run, 'Finances suivies'));
  await frame.evaluate(async () => {
    const people = await grist.docApi.fetchTable('Personnes');
    const at = people.Nom.indexOf('Nouvelle Recrue');
    await grist.docApi.applyUserActions([['UpdateRecord', 'Personnes', people.id[at], { Structure: 8, Service: '' }]]);
  });
  await page.waitForTimeout(1500);
  const after = await membersOf(run, 'Finances suivies');
  check('la même personne, passée à une autre direction, sort du groupe ; les autres membres restent', !/nouvelle\.recrue@/.test(after) && /nathan\.roussel@/.test(after) && /zoe\.mercier@/.test(after), after);

  say('--- 5. modifier le groupe : la pastille du service est là, la fenêtre s\'ouvre sur « Service entier » avec « suit », retirer la pastille cesse de suivre ---');
  await frame.locator('[data-fk="manage-edit-Finances suivies"]').click();
  await frame.locator('.mg-chip.is-follow').waitFor({ timeout: 30000 });
  check('le formulaire reprend le service suivi, le poste et l\'adresse', (await frame.locator('.mg-chip.is-follow').count()) === 1 && (await frame.locator('.mg-postebox .mg-chip:not(.is-follow)').count()) === 1);
  await frame.locator('[data-fk="manage-group-org-pick"]').click();
  await frame.locator('.mod.op').waitFor({ state: 'visible' });
  check('le choix à cases s\'ouvre sur « Service entier », le service dit « suit » sans qu\'on déplie rien', (await nodeOf(frame, FINANCES).locator('small.is-follow').count()) === 1
    && (await summary(frame)).includes(t('orgpick.sum.follow', { n: 1 })), await summary(frame));
  await page.keyboard.press('Escape');
  await frame.locator('.mod.op').waitFor({ state: 'detached' });
  await frame.locator(`[data-fk="manage-follow-remove-${FINANCES}"]`).click();
  check('la croix de la pastille retire le service du groupe', (await frame.locator('.mg-chip.is-follow').count()) === 0);
  await frame.locator('[data-fk="manage-group-save"]').click();
  await frame.locator('.mod.mg [data-fk="manage-group-new"]').waitFor({ timeout: 40000 });
  await page.waitForTimeout(800);
  const unfollowed = await groupOf(run, 'Finances suivies');
  check('la ligne ne suit plus rien (`Follow` vide) ; les membres ne sont plus que le poste et l\'adresse', Boolean(unfollowed) && String(unfollowed.Follow || '') === ''
    && !/nathan\.roussel@/.test(JSON.stringify(unfollowed.Members)) && /zoe\.mercier@/.test(JSON.stringify(unfollowed.Members)), JSON.stringify(unfollowed));

  say('--- 5b. un groupe de beaucoup de postes : le champ se résume, la phrase n\'est pas coupée, « Voir les personnes » est un vrai listing, « Cochés » montre ce que le groupe prend ---');
  await frame.locator('[data-fk="manage-group-new"]').click();
  await frame.locator('[data-fk="manage-group-postes"]:not([disabled])').waitFor({ timeout: 40000 });
  await frame.locator('[data-fk="manage-group-name"]').fill('Tous les postes');
  await frame.locator('[data-fk="manage-group-postes"]').click();
  await frame.locator('.menu.sug-multi .sug-multi-item').first().waitFor({ timeout: 10000 });
  const postes = await frame.locator('.menu.sug-multi .sug-multi-item').count();
  await frame.locator('[data-fk="manage-poste-all"]').click();
  await frame.locator('[data-fk="manage-poste-done"]').click();
  const shown = await frame.locator('.mg-postebox .mg-chip').count();
  check('avec tous les postes, le champ montre quatre pastilles et « + n autres… » (plus de mur de pastilles)', shown === 5 && (await frame.locator('[data-fk="manage-poste-more"]').count()) === 1
    && (await frame.locator('[data-fk="manage-poste-more"]').innerText()) === t('gp.more', { n: postes - 4 }),
    [postes, shown]);
  const clear = await frame.evaluate(() => {
    const note = document.querySelector('.mg-poste-note').getBoundingClientRect();
    const bar = document.querySelector('.sg-actions.mg-form');
    let scroller = bar.parentElement;
    while (scroller && scroller.scrollHeight <= scroller.clientHeight + 1) scroller = scroller.parentElement;
    if (scroller) scroller.scrollTop = scroller.scrollHeight;
    const after = document.querySelector('.mg-poste-note').getBoundingClientRect();
    return { noteBottom: Math.round(after.bottom), barTop: Math.round(bar.getBoundingClientRect().top), was: Math.round(note.bottom) };
  });
  check('la phrase « n personnes tiennent ces postes » n\'est pas coupée par la barre des boutons (elle finit au-dessus d\'elle)', clear.noteBottom <= clear.barTop, clear);
  await shot(frame, '5-champ-resume');
  await frame.locator('[data-fk="manage-poste-people"]').click();
  await frame.locator('.mod.gp').waitFor({ state: 'visible', timeout: 20000 });
  await frame.locator('.gp-row').first().waitFor();
  const count = await frame.locator('.gp-row').count();
  check('« Voir les personnes » : une personne par ligne, le compte du pied est celui des lignes ; la fenêtre tient dans 700 × 400, lisible', count >= postes - 2 && norm(await frame.locator('.gp-foot .op-sum b').innerText()) === norm(t('gp.count', { n: count }))
    && await fits(frame, '.mod.gp') && (await contrastProblems(frame, '.mod.gp')).length === 0, [count, await contrastProblems(frame, '.mod.gp')]);
  const names = await frame.locator('.gp-row .gp-name > span').allInnerTexts();
  check('la liste est rangée par nom, dans l\'ordre', JSON.stringify(names) === JSON.stringify([...names].sort((a, b) => a.localeCompare(b, undefined, { sensitivity: 'base' }))), names.slice(0, 4));
  await frame.locator('[data-fk="gp-sort-name"]').click();
  const reversed = await frame.locator('.gp-row .gp-name > span').allInnerTexts();
  check('un second clic sur la colonne inverse le tri (le titre le dit : aria-sort)', reversed[0] === names[names.length - 1] && (await frame.locator('[data-fk="gp-sort-name"]').getAttribute('aria-sort')) === 'descending', reversed[0]);
  await frame.locator('[data-fk="gp-sort-poste"]').click();
  check('trier par poste : la colonne triée le dit', (await frame.locator('[data-fk="gp-sort-poste"]').getAttribute('aria-sort')) === 'ascending' && (await frame.locator('[data-fk="gp-sort-name"]').getAttribute('aria-sort')) === 'none');
  await frame.locator('[data-fk="gp-search"]').fill('mercier zoé');
  check('la recherche prend les mots dans n\'importe quel ordre : une seule ligne, le pied dit « 1 sur n »', (await frame.locator('.gp-row').count()) === 1
    && norm(await frame.locator('.gp-foot .op-sum b').innerText()) === norm(t('gp.countOf', { n: 1, all: count })), norm(await frame.locator('.gp-foot .op-sum b').innerText()));
  await frame.locator('[data-fk="gp-search"]').fill('zzzz');
  check('une recherche sans réponse le dit, avec « Tout afficher » (jamais une impasse)', (await frame.locator('[data-fk="gp-reset"]').count()) === 1);
  await frame.locator('[data-fk="gp-reset"]').click();
  check('« Tout afficher » rend la liste entière', (await frame.locator('.gp-row').count()) === count);
  check('le filtre « Adresses » est grisé quand aucune adresse n\'a été tapée, avec son compte', (await frame.locator('[data-fk="gp-via-address"]').getAttribute('aria-disabled')) === 'true'
    && norm(await frame.locator('[data-fk="gp-via-poste"]').innerText()).endsWith(String(count)));
  await shot(frame, '6-personnes-du-groupe');
  await frame.locator('[data-fk="gp-edit"]').click();
  await frame.locator('.mod.op').waitFor({ state: 'visible', timeout: 20000 });
  check('« Modifier la sélection… » ouvre le choix à cases sur ce que le groupe prend déjà', (await summary(frame)).includes(t('orgpick.sum.postes', { n: postes })), await summary(frame));
  await page.keyboard.press('Escape');
  await frame.locator('.mod.op').waitFor({ state: 'detached' });
  await frame.locator('[data-fk="manage-poste-more"]').click();
  await frame.locator('.mod.op').waitFor({ state: 'visible', timeout: 20000 });
  const only = frame.locator('[data-fk="orgpick-only"]');
  await frame.locator('.op-row').first().waitFor();
  check('« + n autres… » ouvre le choix à cases sur « Cochés » : toutes les lignes montrées sont cochées, le bouton dit leur nombre', (await only.getAttribute('aria-pressed')) === 'true'
    && (await frame.locator('.op-row').count()) === (await frame.locator('.op-row.is-on').count()) && norm(await only.innerText()).endsWith(String(postes)), [await only.innerText(), await frame.locator('.op-row').count()]);
  await shot(frame, '7-coches');
  await only.click();
  check('« Cochés » se désactive d\'un clic (la liste du nœud vu revient)', (await only.getAttribute('aria-pressed')) === 'false');
  await page.keyboard.press('Escape');
  await frame.locator('.mod.op').waitFor({ state: 'detached' });
  await frame.locator('[data-fk="manage-group-cancel"]').click();
  await abandonLeave(frame, t, '« Nouveau groupe » avec tous les postes coches');
  await frame.locator('.mod.mg [data-fk="manage-group-new"]').waitFor({ timeout: 20000 });
  return frame;
}

async function playAnnuaire(run, frame0) {
  const { page } = run;
  const frame = frame0;
  await page.keyboard.press('Escape');
  await frame.locator('.mod.mg').waitFor({ state: 'detached' }).catch(() => {});
  say('--- 6. la fenêtre « Nouveau groupe depuis l\'organigramme » de l\'annuaire : « Cocher plusieurs… » ---');
  await openAnnuaire(frame, page);
  await frame.locator('[data-fk="group"]').click();
  await frame.locator('.mod.an-grp').waitFor({ state: 'visible', timeout: 20000 });
  check('le bouton « Cocher plusieurs… » est là, dans l\'en-tête de la colonne des niveaux ; la fenêtre tient dans 700 × 400, lisible', (await frame.locator('[data-fk="grp-multi"]').count()) === 1
    && (await frame.locator('[data-fk="grp-multi"]').innerText()) === t('an.grp.multi') && await fits(frame, '.mod.an-grp') && (await contrastProblems(frame, '.mod.an-grp')).length === 0,
  await contrastProblems(frame, '.mod.an-grp'));
  const pickLevel = async name => {
    const button = frame.locator('.an-grp-tree .an-tb', { hasText: name }).first();
    for (let i = 0; i < 6 && !(await button.isVisible()); i++) {
      const folded = frame.locator('.an-grp-tree .an-tn[aria-expanded="false"] > button.an-tt');
      if (!(await folded.count())) break;
      await folded.first().click();
    }
    await button.click();
  };
  await pickLevel('Pôle Numérique');
  check('un pôle dont un service porte son nom : « et dessous », pas d\'avertissement (ce service est dans le groupe)', (await frame.locator('.an-grp-twin').count()) === 0
    && (await frame.locator('[data-fk="grp-name"]').inputValue()) === 'Pôle Numérique', await frame.locator('[data-fk="grp-name"]').inputValue());
  await frame.locator('[data-act="grp-scope"][data-scope="only"]').click();
  check('« ce niveau seulement » : le service du même nom est dehors, la fenêtre le dit', (await frame.locator('.an-grp-twin').count()) === 1, await frame.locator('.an-grp-pv').innerText());
  await frame.locator('[data-act="grp-scope"][data-scope="below"]').click();
  await shot(frame, '3-fenetre-niveau');
  await frame.locator('[data-fk="grp-multi"]').click();
  await frame.locator('.mod.op').waitFor({ state: 'visible', timeout: 40000 });
  check('le choix à cases s\'ouvre avec le niveau choisi déjà suivi (« Service entier », « suit »), son bouton dit « Utiliser ce choix »', (await nodeOf(frame, 'Pôle Numérique').locator('small.is-follow').count()) === 1
    && (await frame.locator('[data-fk="orgpick-ok"]').innerText()) === t('orgpick.use') && (await summary(frame)) === t('orgpick.sum.follow', { n: 1 }), await summary(frame));
  await frame.locator('[data-fk="orgpick-fm-now"]').click();
  await nodeOf(frame, 'Pôle Vie de campus').locator('.op-cbtn').click();
  const sum = await summary(frame);
  await frame.locator('[data-fk="orgpick-ok"]').click();
  await frame.locator('.mod.op').waitFor({ state: 'detached' });
  check('la fenêtre du niveau garde le choix (la phrase du choix), le nom est à donner, « Créer le groupe » est grisé avec sa raison', norm(await frame.locator('[data-fk="grp-multi-sum"]').innerText()) === sum
    && (await frame.locator('[data-fk="grp-ok"]').getAttribute('aria-disabled')) === 'true' && (await frame.locator('.an-grp-why').innerText()).trim() === t('an.grp.p.empty')
    && (await frame.locator('[data-fk="grp-multi"]').innerText()) === t('an.grp.multi.edit'), [sum, await frame.locator('.an-grp-why').innerText()]);
  await frame.locator('.an-grp-tree .an-tb').first().click({ force: true });
  check('un clic sur un niveau grisé explique (le choix à cases remplace le niveau) sans rien défaire', (await frame.locator('.an-grp-why').innerText()).trim() === t('an.grp.multi.locked')
    && (await frame.locator('[data-fk="grp-multi-sum"]').count()) === 1);
  await shot(frame, '4-choix-garde');
  await frame.locator('[data-fk="grp-name"]').fill('Numérique et campus');
  check('le nom tapé ouvre « Créer le groupe »', (await frame.locator('[data-fk="grp-ok"]').getAttribute('aria-disabled')) === 'false');
  await frame.locator('[data-fk="grp-ok"]').click();
  await frame.locator('.mod.an-grp').waitFor({ state: 'detached', timeout: 40000 });
  await page.waitForTimeout(800);
  const created = await groupOf(run, 'Numérique et campus');
  const mem = JSON.stringify((created || {}).Members);
  check('le groupe suit le Pôle Numérique (`Follow`) et garde les postes du Pôle Vie de campus (`Node`) ; ses membres viennent des deux', Boolean(created) && created.Source === 'poste:Personnes'
    && created.Follow === '\u001f0:Pôle Numérique' && String(created.Node).split(',').filter(Boolean).length >= 3 && /louis\.girard@/.test(mem) && /maxime\.colin@/.test(mem) && !/nathan\.roussel@/.test(mem),
  JSON.stringify(created));
  say('--- 7. le vide sous la recherche : la colonne des niveaux ne s\'étire plus quand la fenêtre est plus haute ---');
  await frame.locator('[data-fk="group"]').click();
  await frame.locator('.mod.an-grp').waitFor({ state: 'visible' });
  await fitPanel(page, frame, 700, 900);
  await page.waitForTimeout(500);
  // La fenêtre est plus haute que la colonne des niveaux (la colonne de droite, plus longue, étire la rangée) : la recherche ne prend que sa hauteur, la liste suit juste dessous.
  // `style` en CSSOM (pas un attribut) : la politique de sécurité ne l'interdit pas ; c'est l'état d'une colonne de droite chargée (nom, avertissement, aperçu).
  const gap = await frame.evaluate(() => {
    const right = document.querySelector('.an-grp-body > .an-grp-col:last-child');
    right.style.minHeight = '560px';
    const search = document.querySelector('.an-grp-search').getBoundingClientRect();
    const tree = document.querySelector('.an-grp-tree').getBoundingClientRect();
    return { gap: Math.round(tree.top - search.bottom), search: Math.round(search.height), tree: Math.round(tree.height), high: window.innerHeight };
  });
  check('à 700 × 900, colonne de droite longue : la liste des niveaux suit la recherche (moins de 12 px d\'écart, la recherche ne s\'étire pas)',
    gap.high >= 800 && gap.gap >= 0 && gap.gap <= 12 && gap.search <= 44, gap);
  await fitPanel(page, frame, 700, 400);
  await frame.locator('[data-fk="grp-cancel"]').click();
  check('aucune erreur de GFS dans la console', unexpected(run).length === 0, unexpected(run));
}

const pluginApi = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, pluginApi, { colorScheme: scheme });
  const run = await openGfs(context, { lang });
  await seed(run);
  const frame = await firstForm(run);
  const after = await playService(run, frame);
  await playAnnuaire(run, after);
} catch (error) {
  say('ÉCHEC de l\'essai :', String(error && error.message).slice(0, 400));
  for (const page of browser.contexts().flatMap(context => context.pages())) await page.screenshot({ path: join(SHOTS, `${TAG}-erreur.png`) }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
  pages.close();
}
