// « Choisir dans l'organigramme » du formulaire « Nouveau groupe » (23/12, « faciliter la sélection de personnes avec une colonne d'organigramme et des cases ; Ctrl, Maj, tout
// cocher à chaque niveau ; ajouter plusieurs postes à la fois ») DEPUIS L'ÉCRAN, dans un VRAI serveur Grist (`bash vrai-serveur.sh`), à 700 × 400, à la vraie souris et au vrai clavier.
// Mesure : la liste à cocher du champ « postes » (plusieurs postes d'un coup, Maj + clic, « Cocher les n postes », « Fermer »), le bouton sans niveaux (« Régler l'organigramme… », jamais
// une impasse), la fenêtre (arbre, cases à trois états, Maj et Ctrl, « Tout cocher », personnes sans adresse grisées avec leur raison, recherche, « Chercher dans tout
// l'organigramme », clavier), ce que « Ajouter au groupe » met dans le formulaire, et le groupe écrit dans Grist (les postes suivis, les adresses choisies).
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-choix-organigramme.mjs        LAB_LANG=fr|en, LAB_SCHEME=light|dark
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, contrastProblems } from './lab-pdf.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';
import { gfsFrame, fits } from './lab-droits.mjs';
import { openAnnuaire, reloaded, bottomIn, popupFits, norm } from './lab-groupes.mjs';
import { rowsOf } from './lab-rest.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `choix-organigramme-${lang}-${scheme}`;
const LEVELS = [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }];
const CONFIG = { v: 1, name: 'Nom', title: 'Fonction', email: 'Email', phone: 'Tel', lead: 'Chef', manager: 'Responsable', relations: [], columns: ['email'],
  levels: LEVELS, fields: [], edit: { self: true } };
// Ce que le document donne (jeu-annuaire.mjs + deux postes de plus) : le pôle Ressources compte 8 postes (dont celui d'une personne sans adresse), la direction des finances 4, le
// service Budget 2 ; au total 20 postes, dont l'un est vacant (il se range à la racine, la table des postes n'a pas de structure).
const COUNTS = { pole: 8, direction: 4, service: 2, all: 20 };

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const LIGHT_READER_OFF = /la lecture légère des fichiers est éteinte pour cette session/;
const unexpected = run => run.problems.filter(problem => !run.allow.some(known => known.test(problem)) && !LIGHT_READER_OFF.test(problem));
const nodeOf = (frame, name) => frame.locator('.op-tn', { has: frame.locator('.op-nm > span', { hasText: new RegExp(`^${name}$`) }) });
const ticked = frame => frame.locator('.op-row.is-on').count();
const summary = async frame => norm(await frame.locator('.op-sum b').innerText());
// Le champ « postes » se résume au-delà de six pastilles (quatre et « + n autres… ») : le nombre de postes est celui des pastilles montrées plus n.
const chips = { count: async frame => {
  const more = frame.locator('.mg-postebox [data-fk="manage-poste-more"]');
  return (await frame.locator('.mg-postebox .mg-chip:not(.is-more)').count()) + ((await more.count()) ? Number((await more.innerText()).match(/\d+/)[0]) : 0);
} };
const groupOf = async (run, name) => ((await rowsOf(run, 'GFS_Groups')) || []).find(each => each.Name === name);

async function play(run) {
  const { page } = run;
  say('--- 0. le document : 18 postes tenus, un poste vacant (Archiviste), un poste dont la titulaire n\'a pas d\'adresse (Documentaliste)  ; l\'annuaire au départ avec ses niveaux ---');
  await seedAnnuaire(run.frame);
  await run.frame.evaluate(async config => {
    await grist.docApi.applyUserActions([['AddRecord', 'Postes', null, { Libelle: 'Archiviste', Categorie: 'Catégorie B' }],
      ['AddRecord', 'Postes', null, { Libelle: 'Documentaliste', Categorie: 'Catégorie C' }],
      ['AddRecord', 'Personnes', null, { Nom: 'Paul Sansmail', Poste: 'Documentaliste', Email: '', Structure: 5, Fonction: 20 }]]);
    const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
    const store = new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true });
    await store.create({ name: 'Annuaire de l’établissement', table: 'Personnes', config });
  }, CONFIG);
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
  // pour la mesure du bouton sans niveaux : l'annuaire perd ses niveaux (le geste du réglage, fait ici) avant que le premier formulaire ne lise les postes
  await frame.evaluate(async () => {
    const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
    const store = new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true });
    const [first] = await store.list();
    await store.save(first, { ...first.config, levels: [] });
  });
  await frame.locator('[data-fk="manage-group-new"]').click();
  await frame.locator('[data-fk="manage-group-postes"]:not([disabled])').waitFor({ timeout: 40000 });
  const postes = frame.locator('[data-fk="manage-group-postes"]');
  const org = frame.locator('[data-fk="manage-group-org-pick"]');
  check('le formulaire a ses trois boutons : « Ajouter une adresse connue… », « Adresses d\'une table… », « Choisir dans l\'organigramme… »',
    (await frame.locator('[data-fk="manage-group-suggest"]').count()) === 1 && (await frame.locator('[data-fk="manage-group-column"]').count()) === 1 && (await org.count()) === 1
    && norm(await org.innerText()).includes(t('orgpick.button')), await org.count());
  const bar = await bottomIn(frame, '[data-fk="manage-group-save"]');
  check('le formulaire tient dans 700 × 400 avec le troisième bouton (« Créer le groupe » se voit)', await fits(frame, '.mod.mg') && bar.bottom <= bar.height, bar);
  await shot(frame, '1-formulaire');

  say('--- 1. sans niveaux, le bouton n\'est jamais une impasse : il pose la question et mène au réglage de l\'organigramme ---');
  // « Voir les personnes » (au bout de la phrase du champ) pose la même question, sans rien perdre : « Annuler » laisse le formulaire comme il était
  await postes.click();
  await frame.locator('.menu.sug-multi .sug-multi-item').first().click();
  await frame.locator('[data-fk="manage-poste-done"]').click();
  // le bouton est grisé (pas d'organigramme lisible) : Playwright ne clique pas un `aria-disabled`, le clavier le fait (Entrée sur le bouton pris au Tab)
  await frame.locator('[data-fk="manage-poste-people"]').focus();
  await page.keyboard.press('Enter');
  await frame.locator('.mod.ask').waitFor({ state: 'visible', timeout: 20000 });
  const askedPeople = norm(await frame.locator('.mod.ask').innerText());
  check('« Voir les personnes » sans niveaux pose la même question avec « Régler l\'organigramme… » (jamais une impasse)', askedPeople.includes(t('an.grp.noLevels')) && askedPeople.includes(t('imp.levels.set')), askedPeople.slice(0, 200));
  await frame.locator('[data-fk="ask-no"]').click();
  await frame.locator('.mod.ask').waitFor({ state: 'detached' });
  check('« Annuler » laisse le formulaire et sa pastille de poste comme ils étaient', (await chips.count(frame)) === 1 && (await frame.locator('.mod.mg').count()) === 1);
  await frame.locator('.mg-postebox .mg-chip-x').first().click();
  await org.click();
  await frame.locator('.mod.ask').waitFor({ state: 'visible', timeout: 20000 });
  const asked = norm(await frame.locator('.mod.ask').innerText());
  check('la question dit pourquoi (pas de niveaux) et propose « Régler l\'organigramme… »', asked.includes(t('an.grp.noLevels')) && asked.includes(t('imp.levels.set')), asked.slice(0, 220));
  await frame.locator('[data-fk="ask-yes"]').click();
  await frame.locator('.mod.an-set').waitFor({ state: 'visible', timeout: 20000 });
  check('il ouvre le réglage de l\'annuaire (là où les niveaux se choisissent)', (await frame.locator('.mod.an-set').count()) === 1);
  // les niveaux du réglage (le geste du réglage, fait ici pour la mesure, pendant que la fenêtre est ouverte)
  await frame.evaluate(async levels => {
    const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
    const store = new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true });
    const [first] = await store.list();
    await store.save(first, { ...first.config, levels });
  }, LEVELS);
  await page.keyboard.press('Escape');
  await frame.locator('.mod.an-set').waitFor({ state: 'detached' }).catch(() => {});
  if (await frame.locator('.mod.ask').count()) await frame.locator('[data-fk="ask-yes"], [data-fk="ask-no"]').first().click().catch(() => {});
  await frame.locator('.mod.op').waitFor({ state: 'visible', timeout: 40000 });
  check('les niveaux réglés, le formulaire garde sa place et la fenêtre « Choisir dans l\'organigramme » s\'ouvre d\'elle-même', (await frame.locator('.mod.op').count()) === 1);
  await page.keyboard.press('Escape');
  await frame.locator('.mod.op').waitFor({ state: 'detached' });

  say('--- 2. le champ « postes » : plusieurs postes d\'un coup (la liste reste ouverte, Maj + clic, « Cocher les n postes », « Fermer ») ---');
  await frame.locator('[data-fk="manage-group-name"]').fill('Ressources');
  await postes.click();
  await frame.locator('.menu.sug-multi .sug-multi-item').first().waitFor({ timeout: 10000 });
  const rows = frame.locator('.menu.sug-multi .sug-multi-item');
  check('la liste porte les 20 postes, chacun avec sa case ; la phrase dit de cocher autant de postes que l\'on veut',
    (await rows.count()) === COUNTS.all && (await frame.locator('.sug-multi-head').innerText()).includes(t('manage.groups.postes.multi').split(' · ')[0]), await rows.count());
  check('elle tient dans le cadre, lisible', await popupFits(frame, '.menu.sug-multi') && (await contrastProblems(frame, '.menu.sug-multi')).length === 0, [await contrastProblems(frame, '.menu.sug-multi')]);
  await shot(frame, '2-postes-liste');
  await rows.nth(1).click();
  check('un clic coche un poste : la liste reste ouverte, la pastille est là, la case est pleine', (await frame.locator('.menu.sug-multi').count()) === 1 && (await chips.count(frame)) === 1
    && (await frame.locator('.sug-multi-item .sug-cb.is-on').count()) === 1);
  await rows.nth(5).click({ modifiers: ['Shift'] });
  check('Maj + clic coche la plage (du 2e au 6e : cinq postes)', (await chips.count(frame)) === 5 && (await frame.locator('.sug-multi-item .sug-cb.is-on').count()) === 5, await chips.count(frame));
  await frame.locator('[data-fk="manage-poste-all"]').waitFor();
  const label = norm(await frame.locator('[data-fk="manage-poste-all"]').innerText());
  check('« Cocher les n postes » dit le nombre qu\'il reste à cocher', label === norm(t('manage.groups.postes.all', { n: COUNTS.all - 5 })), label);
  await postes.fill('directeur');
  const found = await frame.locator('.menu.sug-multi .sug-multi-item').count();
  await frame.locator('[data-fk="manage-poste-all"]').click();
  check('avec une recherche, « Cocher les n postes » ne coche que ce que la liste montre', found >= 2 && (await chips.count(frame)) >= 5 && (await chips.count(frame)) < COUNTS.all, [found, await chips.count(frame)]);
  await postes.fill('');
  await frame.locator('[data-fk="manage-poste-all"]').click();
  check('sans recherche, il coche tout : les 20 postes sont dans le champ', (await chips.count(frame)) === COUNTS.all, await chips.count(frame));
  check('plus rien à cocher : le bouton « Cocher les n postes » disparaît', (await frame.locator('[data-fk="manage-poste-all"]').count()) === 0);
  await rows.nth(0).click();
  await rows.nth(1).click();
  check('un clic sur un poste coché le décoche (sa pastille part)', (await chips.count(frame)) === COUNTS.all - 2, await chips.count(frame));
  await frame.locator('[data-fk="manage-poste-done"]').click();
  check('« Fermer » referme la liste ; les pastilles restent', (await frame.locator('.menu.sug-multi').count()) === 0 && (await chips.count(frame)) === COUNTS.all - 2);
  for (let left = await chips.count(frame); left > 0; left--) await frame.locator('.mg-postebox .mg-chip-x').first().click();
  check('les pastilles se retirent une à une d\'un clic', (await chips.count(frame)) === 0);

  say('--- 3. la fenêtre : l\'arbre à gauche, les postes à droite, à 700 × 400 ---');
  await org.click();
  await frame.locator('.mod.op').waitFor({ state: 'visible', timeout: 30000 });
  await frame.locator('.op-row').first().waitFor();
  const foot = await bottomIn(frame, '[data-fk="orgpick-ok"]');
  check('la fenêtre tient dans 700 × 400 : « Ajouter au groupe » se voit, lisible', await fits(frame, '.mod.op') && foot.bottom <= foot.height && (await contrastProblems(frame, '.mod.op')).length === 0,
    [foot, await contrastProblems(frame, '.mod.op')]);
  check('l\'arbre montre la racine et les trois pôles ; la liste, tous les postes (20), rien de coché', (await frame.locator('.op-tn').count()) >= 4 && (await frame.locator('.op-row').count()) === COUNTS.all
    && (await ticked(frame)) === 0 && (await summary(frame)) === t('orgpick.sum.none'), [await frame.locator('.op-tn').count(), await frame.locator('.op-row').count()]);
  check('un poste vacant se dit (« vacant »), il se coche comme un autre', (await frame.locator('.op-row', { hasText: 'Archiviste' }).locator('.op-who.is-vacant').count()) === 1);
  await shot(frame, '3-fenetre');

  say('--- 4. la case d\'un nœud coche tout ce qui est dessous ; trois états (pleine, un trait, vide) ---');
  await nodeOf(frame, 'Pôle Ressources').locator('.op-nm').click();
  check('un clic sur le nom montre les postes du pôle (8) : rien n\'est coché', (await frame.locator('.op-row').count()) === COUNTS.pole && (await ticked(frame)) === 0, await frame.locator('.op-row').count());
  await nodeOf(frame, 'Pôle Ressources').locator('.op-cbtn').click();
  check('la case du pôle coche ses 8 postes ; la phrase du pied le dit', (await ticked(frame)) === COUNTS.pole && (await summary(frame)) === t('orgpick.sum.postes', { n: COUNTS.pole }), await summary(frame));
  check('la case du pôle est pleine', (await nodeOf(frame, 'Pôle Ressources').getAttribute('aria-checked')) === 'true');
  await nodeOf(frame, 'Pôle Ressources').locator('.op-chev').click();
  await nodeOf(frame, 'Direction des finances').waitFor();
  check('le pôle se déplie : la direction des finances est cochée aussi (pleine)', (await nodeOf(frame, 'Direction des finances').getAttribute('aria-checked')) === 'true');
  await nodeOf(frame, 'Direction des finances').locator('.op-cbtn').click();
  check('décocher une direction décoche ses 4 postes ; le pôle prend un trait (une partie)', (await summary(frame)) === t('orgpick.sum.postes', { n: COUNTS.pole - COUNTS.direction })
    && (await nodeOf(frame, 'Pôle Ressources').getAttribute('aria-checked')) === 'mixed' && (await nodeOf(frame, 'Direction des finances').getAttribute('aria-checked')) === 'false',
  [await summary(frame), await nodeOf(frame, 'Pôle Ressources').getAttribute('aria-checked')]);
  await shot(frame, '4-arbre');
  await nodeOf(frame, 'Direction des finances').locator('.op-cbtn').click();
  await nodeOf(frame, 'Pôle Ressources').locator('.op-cbtn').click();
  check('recocher la direction puis décocher le pôle vide tout', (await ticked(frame)) === 0 && (await summary(frame)) === t('orgpick.sum.none'), await summary(frame));

  say('--- 5. la liste : Maj + clic (plage), Ctrl + clic (une ligne de plus), « Tout cocher » sur ce que la liste montre ---');
  await nodeOf(frame, 'Pôle Ressources').locator('.op-nm').click();
  const list = frame.locator('.op-row');
  await list.nth(0).click();
  await list.nth(3).click({ modifiers: ['Shift'] });
  check('un clic coche une ligne ; Maj + clic coche la plage (quatre lignes)', (await ticked(frame)) === 4, await ticked(frame));
  await list.nth(6).click({ modifiers: ['Control'] });
  check('Ctrl + clic coche une ligne de plus sans toucher les autres (cinq)', (await ticked(frame)) === 5 && (await list.nth(6).getAttribute('aria-checked')) === 'true', await ticked(frame));
  await list.nth(1).click({ modifiers: ['Control'] });
  check('Ctrl + clic sur une ligne cochée la décoche (quatre)', (await ticked(frame)) === 4 && (await list.nth(1).getAttribute('aria-checked')) === 'false');
  await frame.locator('[data-fk="orgpick-all"]').click();
  check('« Tout cocher (8) » coche les 8 lignes de la liste', (await ticked(frame)) === COUNTS.pole && norm(await frame.locator('[data-fk="orgpick-all"]').innerText()).includes(t('orgpick.untickAll', { n: COUNTS.pole })));
  await frame.locator('[data-fk="orgpick-all"]').click();
  check('le même bouton devient « Tout décocher » et vide la liste', (await ticked(frame)) === 0);
  await frame.locator('[data-fk="orgpick-search"]').fill('directeur');
  const direct = await frame.locator('.op-row').count();
  await frame.locator('[data-fk="orgpick-all"]').click();
  check('avec une recherche, « Tout cocher » ne coche que les lignes montrées', direct >= 1 && direct < COUNTS.pole && (await ticked(frame)) === direct, [direct, await ticked(frame)]);
  await frame.locator('[data-fk="orgpick-all"]').click();
  await frame.locator('[data-fk="orgpick-search"]').fill('zzzz');
  check('une recherche sans réponse le dit, avec « Chercher dans tout l\'organigramme » (jamais une impasse)', (await frame.locator('.op-rows .gf-empty').innerText()).includes(t('orgpick.empty'))
    && (await frame.locator('[data-fk="orgpick-widen"]').count()) === 1);
  await frame.locator('[data-fk="orgpick-widen"]').click();
  await frame.locator('[data-fk="orgpick-search"]').fill('archiviste');
  check('le bouton élargit à tout l\'organigramme : l\'archiviste (à la racine) se trouve', (await frame.locator('.op-row').count()) === 1);
  await frame.locator('[data-fk="orgpick-search"]').fill('');

  say('--- 6. les personnes : une case par personne, la personne sans adresse est grisée avec sa raison (jamais masquée) ---');
  await frame.locator('[data-fk="orgpick-mode-people"]').click();
  await frame.locator('.op-row').first().waitFor();
  const sansmail = frame.locator('.op-row', { hasText: 'Paul Sansmail' });
  check('la liste montre les personnes ; celle qui n\'a pas d\'adresse est grisée et dit pourquoi', (await sansmail.count()) === 1 && (await sansmail.getAttribute('aria-disabled')) === 'true'
    && (await sansmail.getAttribute('title')) === t('orgpick.noMail'));
  await sansmail.click({ force: true });
  check('un clic sur une ligne grisée ne coche rien', (await ticked(frame)) === 0);
  await frame.locator('.op-row', { hasText: 'Zoé Mercier' }).click();
  await frame.locator('.op-row', { hasText: 'Lina Garnier' }).click({ modifiers: ['Control'] });
  check('on coche deux personnes ; la phrase du pied les compte', (await summary(frame)) === t('orgpick.sum.people', { n: 2 }), await summary(frame));
  await shot(frame, '5-personnes');
  await frame.locator('[data-fk="orgpick-mode-postes"]').click();
  await nodeOf(frame, 'Direction des finances').locator('.op-cbtn').click();
  check('postes et personnes se cochent ensemble : « 4 postes · 2 personnes »', (await summary(frame)).includes(t('orgpick.sum.postes', { n: COUNTS.direction })) && (await summary(frame)).includes(t('orgpick.sum.people', { n: 2 })),
    await summary(frame));

  say('--- 7. le clavier : flèches, Espace coche le nœud, Échap renonce sans rien changer au formulaire ---');
  await nodeOf(frame, 'Direction des finances').locator('.op-nm').focus();
  await page.keyboard.press('ArrowDown');
  const focused = await frame.locator('.op-nm:focus').innerText().catch(() => '');
  await page.keyboard.press('Space');
  check('Flèche bas passe au nœud suivant ; Espace le coche', focused !== '' && (await summary(frame)) !== '' && (await frame.locator('.op-tn[aria-checked="true"]').count()) >= 1, focused);
  await page.keyboard.press('Escape');
  await frame.locator('.mod.op').waitFor({ state: 'detached' });
  check('Échap ferme la fenêtre sans rien ajouter : le champ « postes » et les adresses sont comme avant', (await chips.count(frame)) === 0 && (await frame.locator('.mg-chipbox:not(.mg-postebox) .mg-chip').count()) === 0
    && (await frame.locator('[data-fk="manage-group-name"]').inputValue()) === 'Ressources');

  say('--- 8. « Ajouter au groupe » : les postes vont dans le champ, les personnes dans les adresses ---');
  await org.click();
  await frame.locator('.mod.op').waitFor({ state: 'visible' });
  await nodeOf(frame, 'Pôle Ressources').locator('.op-cbtn').click();
  await frame.locator('[data-fk="orgpick-mode-people"]').click();
  await frame.locator('.op-row', { hasText: 'Zoé Mercier' }).click();
  await frame.locator('[data-fk="orgpick-ok"]').click();
  await frame.locator('.mod.op').waitFor({ state: 'detached' });
  check('le champ « postes » reçoit les 8 postes du pôle (pastilles) ; l\'adresse de la personne cochée est une pastille d\'adresse', (await chips.count(frame)) === COUNTS.pole
    && (await frame.locator('.mg-chip[data-person="zoe.mercier@exemple.fr"]').count()) === 1, [await chips.count(frame), await frame.locator('.mg-chipbox:not(.mg-postebox) .mg-chip').count()]);
  check('le formulaire dit ce qui s\'est passé (« 8 postes · 1 personne choisis dans l\'organigramme »)', norm(await frame.locator('.mod.mg .mod-foot .mod-note').innerText()) === norm(t('orgpick.done', { postes: COUNTS.pole, people: 1 })),
    await frame.locator('.mod.mg .mod-foot .mod-note').innerText());
  await shot(frame, '6-formulaire-rempli');
  await org.click();
  await frame.locator('.mod.op').waitFor({ state: 'visible' });
  check('la fenêtre rouverte part de ce que le formulaire a déjà (8 postes, 1 personne cochés)', (await summary(frame)).includes(t('orgpick.sum.postes', { n: COUNTS.pole })) && (await summary(frame)).includes(t('orgpick.sum.people', { n: 1 })),
    await summary(frame));
  await nodeOf(frame, 'Pôle Ressources').locator('.op-cbtn').click();
  await frame.locator('[data-fk="orgpick-mode-people"]').click();
  await frame.locator('.op-row', { hasText: 'Zoé Mercier' }).click();
  await frame.locator('[data-fk="orgpick-ok"]').click();
  await frame.locator('.mod.op').waitFor({ state: 'detached' });
  check('tout décocher puis « Ajouter au groupe » retire du formulaire ces postes et cette adresse (la fenêtre remplace, elle n\'ajoute pas seulement)', (await chips.count(frame)) === 0
    && (await frame.locator('.mg-chip[data-person="zoe.mercier@exemple.fr"]').count()) === 0);
  await org.click();
  await frame.locator('.mod.op').waitFor({ state: 'visible' });
  await nodeOf(frame, 'Pôle Ressources').locator('.op-cbtn').click();
  await frame.locator('[data-fk="orgpick-mode-people"]').click();
  await frame.locator('.op-row', { hasText: 'Zoé Mercier' }).click();
  await frame.locator('[data-fk="orgpick-ok"]').click();
  await frame.locator('.mod.op').waitFor({ state: 'detached' });

  say('--- 9. le groupe : créé depuis le formulaire, il suit les 8 postes (Node) et garde l\'adresse choisie ---');
  await frame.locator('[data-fk="manage-group-save"]').click();
  await frame.locator('.mod.an-grp-pose').waitFor({ state: 'visible', timeout: 30000 });
  const old = frame;
  await frame.locator('[data-fk="grp-pose-ok"]').click();
  frame = await reloaded(run, old, '.mod.mg .rt-content');
  const made = await groupOf(run, 'Ressources');
  const ids = made ? String(made.Node).split(',').filter(Boolean) : [];
  check('la ligne est écrite : source « poste », la colonne du poste, 8 numéros de poste, l\'adresse de la personne choisie', Boolean(made) && made.Source === 'poste:Personnes' && made.SourceGroup === 'Fonction'
    && ids.length === COUNTS.pole && /zoe\.mercier@exemple\.fr/.test(made.People), JSON.stringify(made));
  const members = JSON.stringify(made && made.Members);
  check('ses membres : les titulaires des 8 postes (une personne sans adresse ne compte pas) et l\'adresse choisie ; personne d\'un autre pôle', /nathan\.roussel@/.test(members) && /camille\.durand@/.test(members)
    && /zoe\.mercier@/.test(members) && !/louis\.girard@/.test(members) && Number(made.Count) >= 8, members);
  check('« Gérer les partages » se rouvre sur le groupe, avec son origine « poste » et son bouton « Modifier »', (await frame.locator('.mod.mg .rr[data-origin="poste"]').count()) === 1
    && (await frame.locator('[data-fk="manage-edit-Ressources"]').count()) === 1);
  await shot(frame, '7-gerer');

  say('--- 10. modifier le groupe : la fenêtre part des postes du groupe ; on en retire un par l\'arbre ---');
  await frame.locator('[data-fk="manage-edit-Ressources"]').click();
  await frame.locator('[data-fk="manage-group-org-pick"]').waitFor();
  await frame.locator('.mg-postebox .mg-chip', { hasText: 'Directeur des finances' }).waitFor({ timeout: 20000 });
  await frame.locator('[data-fk="manage-group-org-pick"]').click();
  await frame.locator('.mod.op').waitFor({ state: 'visible' });
  check('la fenêtre s\'ouvre sur les 8 postes du groupe, la case du pôle est pleine', (await summary(frame)).includes(t('orgpick.sum.postes', { n: COUNTS.pole }))
    && (await nodeOf(frame, 'Pôle Ressources').getAttribute('aria-checked')) === 'true', await summary(frame));
  check('l\'arbre s\'ouvre sur ce qui est coché : la direction des finances se voit sans rien déplier', (await nodeOf(frame, 'Direction des finances').count()) === 1);
  await nodeOf(frame, 'Direction des finances').locator('.op-cbtn').click();
  await frame.locator('[data-fk="orgpick-ok"]').click();
  await frame.locator('.mod.op').waitFor({ state: 'detached' });
  check('le champ garde 4 postes (le pôle moins la direction des finances)', (await chips.count(frame)) === COUNTS.pole - COUNTS.direction, await chips.count(frame));
  await frame.locator('[data-fk="manage-group-save"]').click();
  await frame.locator('.mod.mg [data-fk="manage-group-new"]').waitFor({ timeout: 40000 });
  await page.waitForTimeout(500);
  const second = await groupOf(run, 'Ressources');
  check('le groupe suit 4 postes ; rien d\'autre ne bouge (aucune règle de plus, pas de rechargement)', Boolean(second) && String(second.Node).split(',').filter(Boolean).length === COUNTS.pole - COUNTS.direction
    && /zoe\.mercier@exemple\.fr/.test(second.People) && !frame.isDetached(), JSON.stringify(second));
  await shot(frame, '8-modifie');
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
