// Les groupes de l'organigramme (03/12, « Groupes de l'organigramme ») DEPUIS L'ÉCRAN, dans un VRAI serveur Grist (l'image officielle, `bash vrai-serveur.sh`), à 700 × 400, à la vraie souris,
// le propriétaire du document dans le vrai GFS. run-groupes-organigramme.mjs a mesuré ce que Grist répond à chaque personne (les plans de GFS, plusieurs comptes) ; celui-ci mesure le chemin de la
// personne qui crée : le bouton « Groupe », le partage pas encore activé (jamais une impasse), « Gérer les partages » › « Depuis l'organigramme… », la fenêtre du niveau, « Avant la première pose »,
// le rechargement que Grist impose une fois, le deuxième groupe (rien à recharger), les personnes d'un groupe, le verrou par-dessus, la suppression.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-groupes-organigramme-ui.mjs        LAB_LANG=fr|en, LAB_SCHEME=light|dark
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, SHOTS } from './lab-common.mjs';
import { abandonLeave } from './lab-saisie.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs, contrastProblems } from './lab-pdf.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';
import { gfsFrame, fits } from './lab-droits.mjs';
import { rowsOf } from './lab-rest.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `groupes-organigramme-${lang}-${scheme}`;
const CONFIG = {
  v: 1, name: 'Nom', title: 'Poste', email: 'Email', phone: 'Tel', lead: 'Chef', manager: 'Responsable', relations: [], columns: ['email'],
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }],
  fields: [{ col: 'Contrat', filter: true }], edit: { self: true },
};
const FINANCES = 'Direction des finances', RESSOURCES = 'Pôle Ressources', BUDGET = 'Budget';

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const LIGHT_READER_OFF = /la lecture légère des fichiers est éteinte pour cette session/;
const unexpected = run => run.problems.filter(problem => !run.allow.some(known => known.test(problem)) && !LIGHT_READER_OFF.test(problem));
const mineOf = async run => ((await rowsOf(run, '_grist_ACLRules')) || []).filter(rule => String(rule.memo || '').startsWith('GFS : Annuaire'));
const columnsOf = async run => ((await rowsOf(run, '_grist_Tables_column')) || []).filter(column => /^GFS_(Node|Editors)$/.test(column.colId)).map(column => column.colId);
const toastOf = async frame => (await frame.locator('#toast').innerText().catch(() => '')).trim();

// Ouvre la fenêtre de l'annuaire (le bouton du titre de l'explorateur).
async function openAnnuaire(frame, page) {
  await frame.locator('.ex-rail button', { has: frame.locator('use[href="#i-annuaire"]') }).click();
  await frame.locator('.mod.an').waitFor({ state: 'visible' });
  await frame.locator('.an-person').first().waitFor({ timeout: 25000 });
  await page.waitForTimeout(400);
}

// Choisit un niveau dans la hiérarchie de `scope` (le bouton du nom), en dépliant ce qu'il faut.
async function pickLevel(frame, scope, name) {
  const button = frame.locator(`${scope} .an-tb`, { hasText: name }).first();
  for (let i = 0; i < 6 && !(await button.isVisible()); i++) {
    const folded = frame.locator(`${scope} .an-tn[aria-expanded="false"] > button.an-tt`);
    if (!(await folded.count())) break;
    await folded.first().click();
  }
  await button.click();
}

// Un geste qui fait recharger la page à Grist : le cadre de GFS se détache, un autre se rouvre.
async function reloaded(run, frame, selector) {
  for (let i = 0; i < 240 && !frame.isDetached(); i++) await run.page.waitForTimeout(250);
  const next = await gfsFrame(run.page, { keep: true });
  await next.locator(selector).waitFor({ state: 'visible', timeout: 40000 });
  return next;
}

// « Personnes d'un groupe » (03/12, suite) : le réglage de « Modification des fiches » (la liste avec recherche), le verrou qui désigne le groupe (la fenêtre dit le prix, rien
// n'est écrit avant l'accord, la pose recharge une fois), puis la fiche d'une personne (« Groupes », « Fiche modifiable par »). Rend le cadre de GFS (la pose le reconstruit).
async function editorsGroup(run, first, name) {
  const { page } = run;
  let frame = first;
  say('--- 9. « Personnes d\'un groupe » : le réglage, la liste avec recherche, le verrou qui désigne le groupe ---');
  if (!(await frame.locator('.mod.an-set').isVisible().catch(() => false))) await frame.locator('[data-fk="configure"]').click();
  await frame.locator('[data-fk="tab:options"]').click();
  const choice = frame.locator('[data-fk="oe:group"]');
  await choice.waitFor({ state: 'visible' });
  check('la ligne « Personnes d\'un groupe » est dans « Modification des fiches », ouverte, et dit qu\'aucun groupe n\'est choisi',
    (await choice.getAttribute('aria-disabled')) !== 'true' && (await choice.innerText()).includes(t('an.set.choose')), await choice.getAttribute('title'));
  await choice.scrollIntoViewIfNeeded();
  await frame.locator('#toast').waitFor({ state: 'hidden', timeout: 15000 }).catch(() => {});
  await shot(frame, '12-reglage-groupe');
  check('le réglage tient dans 700 × 400 et reste lisible', await fits(frame, '.mod.an-set'), [await contrastProblems(frame, '.mod.an-set')]);
  await choice.click();
  await frame.locator('.mod.pk').waitFor({ state: 'visible' });
  const labels = (await frame.locator('.mod.pk .wk-item').allInnerTexts()).map(text => text.split('\n')[0].trim());
  check('la liste propose les groupes de l\'organigramme de cet annuaire, chacun avec son chemin', labels.length >= 2 && labels.includes(name), labels);
  await frame.locator('[data-fk="pick-search"]').fill('budget direction');
  check('la recherche garde les mots dans n\'importe quel ordre : un seul groupe', (await frame.locator('.mod.pk .wk-item').count()) === 1, await frame.locator('.mod.pk .wk-item').allInnerTexts());
  await frame.locator('[data-fk="pick-search"]').fill('');
  await shot(frame, '13-liste-groupes');
  check('la liste tient dans 700 × 400 et reste lisible', await fits(frame, '.mod.pk'), [await contrastProblems(frame, '.mod.pk')]);
  await frame.locator('.mod.pk .wk-item').nth(labels.indexOf(name)).click();
  await frame.locator('.mod.pk').waitFor({ state: 'detached' });
  check('le groupe choisi est écrit dans la ligne', (await frame.locator('[data-fk="oe:group"]').innerText()).includes(name), await frame.locator('[data-fk="oe:group"]').innerText());
  await shot(frame, '14-groupe-choisi');
  await frame.locator('[data-fk="set-save"]').click();
  await frame.locator('.mod.an-set').waitFor({ state: 'detached' });
  await page.waitForTimeout(500);
  await frame.locator('[data-fk="configure"]').click();
  await frame.locator('[data-fk="tab:options"]').click();
  check('le réglage est gardé : rouvert, il porte le groupe', (await frame.locator('[data-fk="oe:group"]').innerText()).includes(name), await frame.locator('[data-fk="oe:group"]').innerText());
  await frame.locator('[data-fk="ol:open"]').click();
  await frame.locator('.mod.an-lk').waitFor({ state: 'visible', timeout: 30000 });
  const lock = (await frame.locator('.mod.an-lk').innerText()).replace(/\s+/g, ' ');
  check('la fenêtre du verrou dit le prix du groupe (relu à chaque calcul, supprimé : il n\'ouvre plus rien)', lock.includes(t('an.lock.c.group', { name })), lock.slice(0, 300));
  check('rien n\'est écrit avant l\'accord : pas de colonne des éditeurs', !(await columnsOf(run)).includes('GFS_Editors'));
  await shot(frame, '15-verrou-groupe');
  check('le verrou tient dans 700 × 400 et reste lisible', await fits(frame, '.mod.an-lk'), [await contrastProblems(frame, '.mod.an-lk')]);
  const old = frame;
  await frame.locator('[data-fk="lk-put"]').click();
  frame = await reloaded(run, old, '.mod.an');
  await frame.locator('.an-person').first().waitFor({ timeout: 25000 });
  const editorsColumn = ((await rowsOf(run, '_grist_Tables_column')) || []).find(column => column.colId === 'GFS_Editors');
  check('Grist a la colonne des éditeurs, et sa formule relit la ligne du groupe par son nom', Boolean(editorsColumn) && /GFS_Groups\.lookupOne\(NameL=/.test(editorsColumn.formula || ''), editorsColumn && editorsColumn.formula);
  const rows = (await rowsOf(run, 'Personnes')) || [];
  const wanted = ((await rowsOf(run, 'GFS_Groups')) || []).find(row => row.Name === name).Members;
  const listOf = cell => (Array.isArray(cell) ? (cell[0] === 'L' ? cell.slice(1) : cell) : []);
  check('la colonne des éditeurs de chaque fiche contient les personnes du groupe', rows.length > 0 && rows.every(row => listOf(row.GFS_Editors).length >= listOf(wanted).length), listOf(rows[0] && rows[0].GFS_Editors));

  say('--- 10. la fiche : les groupes de la personne, et qui peut la modifier ---');
  const head = pattern => frame.locator('.an-fs-h', { hasText: new RegExp(`^${pattern}$`, 'i') });
  await frame.locator('.an-person', { hasText: 'Adam Nicolas' }).click();
  await head(t('an.fiche.groups')).waitFor({ state: 'visible' });
  const alone = (await head(t('an.fiche.groups')).locator('xpath=..').innerText()).replace(/\s+/g, ' ');
  check('une personne qui n\'est dans aucun groupe : la section le dit (elle reste là)', alone.toLowerCase().includes(t('an.fiche.groups.none').toLowerCase()), alone);
  await frame.locator('.an-person', { hasText: 'Camille Durand' }).click();
  await frame.locator('.an-fg-n').first().waitFor({ state: 'visible' });
  check('la fiche a ses deux sections : « Groupes » et « Fiche modifiable par »', (await head(t('an.fiche.groups')).count()) === 1 && (await head(t('an.fiche.editable')).count()) === 1);
  const groupNames = await frame.locator('.an-fg-n').allInnerTexts();
  check('« Groupes » liste les deux groupes de la personne (Finances, et Budget dessous), chacun avec son origine',
    groupNames.includes(name) && groupNames.some(each => each.endsWith(BUDGET)) && (await frame.locator('.an-fg-k').first().innerText()).includes(t('an.fiche.groups.org')), groupNames);
  const by = (await frame.locator('.an-fg-by').innerText()).trim();
  check('« Fiche modifiable par » nomme le groupe', by.includes(name), by);
  await frame.locator('.an-fg').scrollIntoViewIfNeeded();
  await shot(frame, '16-fiche-groupes');
  // « Voir les démarches » est grisé ici (le document n'a pas de guide) : un contrôle grisé n'a pas de contraste à tenir.
  const weak = (await contrastProblems(frame, '.mod.an')).filter(problem => problem.text !== t('an.guide.see'));
  check('la fiche reste lisible (contraste de 4,5:1)', weak.length === 0, weak);
  return frame;
}

async function play(run) {
  const { page } = run;
  say('--- 0. le document et l\'annuaire (sans verrou, sans groupe, partage pas activé) ---');
  await seedAnnuaire(run.frame);
  await run.frame.evaluate(async config => {
    const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
    const store = new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true });
    await store.create({ name: 'Annuaire de l’établissement', table: 'Personnes', config });
  }, CONFIG);
  await page.reload();
  let frame = await gfsFrame(page);
  await openAnnuaire(frame, page);
  const button = frame.locator('[data-fk="group"]');
  check('le bouton « Groupe » est dans la barre de la liste, ouvert (propriétaire prouvé)', (await button.count()) === 1 && (await button.getAttribute('aria-disabled')) !== 'true', await button.getAttribute('title'));
  check('aucune règle, aucune colonne d\'aide avant le geste', (await mineOf(run)).length === 0 && (await columnsOf(run)).length === 0);
  await pickLevel(frame, '.mod.an', FINANCES);
  const financesCount = Number(await frame.locator('.mod.an .an-tn', { hasText: FINANCES }).first().locator('.an-pill').innerText());

  say('--- 1. le partage n\'est pas activé : une question, jamais une impasse ---');
  await button.click();
  await frame.locator('.mod.ask').waitFor();
  const asked = (await frame.locator('.mod.ask').innerText()).replace(/\s+/g, ' ');
  check('GFS dit que le partage n\'est pas activé et propose « Gérer les partages »', asked.includes(t('an.grp.off.title')) && asked.includes(t('an.grp.off.confirm')), asked.slice(0, 160));
  await shot(frame, '1-partage-inactif');
  await frame.locator('[data-fk="ask-yes"]').click();
  await frame.locator('.mod.mg .rt-content').waitFor();
  check('« Gérer les partages » s\'ouvre sur l\'onglet « Groupes » et propose d\'activer', (await frame.locator('[data-fk="manage-activate"]').count()) === 1);

  say('--- 2. activer le partage (la question dit le prix), puis « Depuis l\'organigramme… » ---');
  const before = frame;
  await frame.locator('[data-fk="manage-activate"]').click();
  await frame.locator('.mod.ask').waitFor();
  await frame.locator('[data-fk="ask-yes"]').click();
  frame = await reloaded(run, before, '.mod.mg .rt-content');
  check('la fenêtre se rouvre sur « Groupes », vide, avec « Depuis l\'organigramme… »', (await frame.locator('[data-fk="manage-group-org"]').count()) === 1
    && (await frame.locator('.mod.mg .rr[data-group]').count()) === 0);
  await shot(frame, '2-groupes-vide');
  await frame.locator('[data-fk="manage-group-org"]').click();
  await frame.locator('.mod.an-grp').waitFor({ state: 'visible' });
  check('la fenêtre du niveau tient dans 700 × 400, pied et titre en place, lisible', await fits(frame, '.mod.an-grp'), [await contrastProblems(frame, '.mod.an-grp')]);
  check('aucun niveau n\'est choisi : « Créer le groupe » est grisé, avec sa raison', (await frame.locator('[data-fk="grp-ok"]').getAttribute('aria-disabled')) === 'true'
    && (await frame.locator('.an-grp-why').innerText()).trim() === t('an.grp.p.node'));
  await shot(frame, '3-niveau-vide');

  say('--- 3. choisir un niveau : le nom, ce qui entre, « ce niveau seulement » ---');
  await pickLevel(frame, '.mod.an-grp', FINANCES);
  const name = await frame.locator('[data-fk="grp-name"]').inputValue();
  check('le nom proposé est le chemin entier', name === `${RESSOURCES} › ${FINANCES}`, name);
  const people = Number(await frame.locator('.an-grp-big').innerText());
  check('le nombre de personnes est celui du niveau et dessous (celui que l\'annuaire dit)', people === financesCount && people > 0, [people, financesCount]);
  await frame.locator('[data-fk="grp-scope-only"]').click();
  const only = Number(await frame.locator('.an-grp-big').innerText());
  const onlyName = await frame.locator('[data-fk="grp-name"]').inputValue();
  check('« ce niveau seulement » change le nombre et le nom', only < people && onlyName.endsWith(t('an.grp.onlyTag')), [only, onlyName]);
  await shot(frame, '4-niveau-seul');
  await frame.locator('[data-fk="grp-scope-below"]').click();
  check('« Créer le groupe » est ouvert', (await frame.locator('[data-fk="grp-ok"]').getAttribute('aria-disabled')) === 'false');
  await shot(frame, '5-niveau');

  say('--- 4. « Avant la première pose » : ce que GFS ajoute, le prix, rien d\'écrit avant l\'accord ---');
  await frame.locator('[data-fk="grp-ok"]').click();
  await frame.locator('.mod.an-grp-pose').waitFor({ state: 'visible' });
  const pose = (await frame.locator('.mod.an-grp-pose').innerText()).replace(/\s+/g, ' ');
  check('la fenêtre dit la colonne d\'aide, la protection de l\'adresse et des niveaux, et le rechargement', pose.includes('GFS_Node') && pose.includes('Email') && pose.includes(t('an.grp.pose.reload')), pose.slice(0, 300));
  check('elle tient dans 700 × 400 et reste lisible', await fits(frame, '.mod.an-grp-pose'), [await contrastProblems(frame, '.mod.an-grp-pose')]);
  check('rien n\'est écrit avant l\'accord', (await mineOf(run)).length === 0 && (await columnsOf(run)).length === 0);
  await frame.locator('[data-fk="grp-code"]').click();
  const code = await frame.locator('.an-lk-code').innerText();
  check('les règles exactes disent la colonne protégée et GFS_Node (et pas la règle des éditeurs : le verrou réel n\'est pas demandé)', /GFS_Node/.test(code) && /user\.Access in \[OWNER\]/.test(code) && !/GFS_Editors/.test(code), code.slice(0, 220));
  await frame.locator('.an-grp-pose .an-lk-body').evaluate(node => { node.scrollTop = node.scrollHeight; });
  await shot(frame, '6-pose');
  await frame.locator('[data-fk="grp-pose-cancel"]').click();
  await frame.locator('.mod.an-grp-pose').waitFor({ state: 'detached' });
  check('« Annuler » n\'écrit rien et ferme tout (le groupe se recrée d\'un geste)', (await mineOf(run)).length === 0 && (await columnsOf(run)).length === 0 && ((await rowsOf(run, 'GFS_Groups')) || []).length === 0);

  say('--- 5. « Poser et créer le groupe » : la colonne d\'aide, la ligne, la protection, un seul rechargement ---');
  await frame.locator('[data-fk="manage-group-org"]').click();
  await frame.locator('.mod.an-grp').waitFor({ state: 'visible' });
  await pickLevel(frame, '.mod.an-grp', FINANCES);
  await frame.locator('[data-fk="grp-ok"]').click();
  await frame.locator('.mod.an-grp-pose').waitFor({ state: 'visible' });
  const old = frame;
  await frame.locator('[data-fk="grp-pose-ok"]').click();
  frame = await reloaded(run, old, '.mod.mg .rt-content');
  const groups = (await rowsOf(run, 'GFS_Groups')) || [];
  const made = groups.find(row => row.Name === name);
  check('le groupe est écrit : son niveau, son annuaire, ses membres calculés', Boolean(made) && made.Source === 'org:Personnes' && made.Node && Number(made.Count) === people, JSON.stringify(made));
  check('Grist a la colonne d\'aide et les règles de GFS (une note chacune)', (await columnsOf(run)).includes('GFS_Node') && (await mineOf(run)).length >= 2
    && (await mineOf(run)).every(rule => /^GFS : Annuaire · /.test(rule.memo)), (await mineOf(run)).map(rule => rule.permissionsText));
  const whole = ((await rowsOf(run, '_grist_ACLResources')) || []).filter(resource => resource.tableId === 'Personnes' && resource.colIds === '*').map(resource => resource.id);
  const onWhole = ((await rowsOf(run, '_grist_ACLRules')) || []).filter(rule => whole.includes(rule.resource)).map(rule => rule.permissionsText);
  check('sur la table entière, seulement la garde de création (contrats 11.39, point 5) : l\'annuaire reste modifiable comme avant (pas de verrou réel)',
    onWhole.every(rights => rights === '-C'), onWhole);
  check('la fenêtre « Gérer les partages » se rouvre sur « Groupes » avec le groupe, son origine et son nombre', (await frame.locator(`.mod.mg .rr[data-origin="org"]`).count()) === 1
    && (await frame.locator('.mod.mg .rr[data-origin="org"]').innerText()).includes(t('manage.groups.org', { table: 'Personnes' })), await frame.locator('.mod.mg').innerText());
  check('« Gérer les partages » tient dans 700 × 400, lisible', await fits(frame, '.mod.mg'), [await contrastProblems(frame, '.mod.mg')]);
  await shot(frame, '7-gerer');

  say('--- 6. les personnes du groupe, et l\'annuaire sur son niveau ---');
  await frame.locator(`[data-fk="manage-members-${name}"]`).click();
  const chips = await frame.locator('.mod.mg .sg-members .an-pill').count();
  check('« Voir » montre les personnes du groupe (leurs adresses : autant que le groupe en compte)', chips === people, [chips, people]);
  await shot(frame, '8-membres');
  // « Personnes » (23/12) : le nom et le poste viennent de l'annuaire, l'adresse reste dessous.
  const address = (await frame.locator('.mod.mg .sg-members .an-pill').first().innerText()).trim();
  const named = ((await rowsOf(run, 'Personnes')) || []).find(row => Object.values(row).includes(address));
  await frame.locator('[data-fk="manage-tab-people"]').click();
  await frame.locator('[data-fk="people-choose"]').click();
  await frame.locator('.mod.pk [data-fk="pick-@annuaire"]').click(); // « Choisir dans l'annuaire… », en tête de la liste
  await frame.locator('.mod.an-pk').waitFor({ state: 'visible' });
  check('le choix d\'une personne tient ses deux boutons sur une ligne, et ne parle pas d\'une app', (await frame.locator('.an-pk-foot').evaluate(foot =>
    new Set([...foot.querySelectorAll('.btn')].map(node => Math.round(node.getBoundingClientRect().top))).size)) === 1
    && (await frame.locator('.an-pk-only').count()) === 0, address);
  await frame.locator(`.an-pk-row[data-row="${named.id}"]`).click();
  await frame.locator('[data-fk="pk-ok"]').click();
  await frame.locator('[data-fk="people-person"] small').waitFor({ timeout: 25000 });
  const who = (await frame.locator('[data-fk="people-person"] .nm').innerText()).split('\n').map(line => line.trim());
  check('« Personnes » dit le nom de la personne, puis son adresse et son poste', who[0] !== address && !who[0].includes('@') && who[1].startsWith(address), who);
  await shot(frame, '8b-personne');
  await frame.locator('[data-fk="manage-tab-groups"]').click();
  await frame.locator(`[data-fk="manage-where-${name}"]`).click();
  await frame.locator('.mod.an').waitFor({ state: 'visible' });
  await frame.locator('.an-person').first().waitFor({ timeout: 25000 });
  const crumb = (await frame.locator('.an-crumb h3').innerText()).trim();
  check('l\'annuaire s\'ouvre sur le niveau du groupe', crumb === FINANCES, crumb);
  await shot(frame, '9-annuaire');
  const bar = await frame.locator('.an-crumb').evaluate(crumbNode => {
    const box = crumbNode.getBoundingClientRect(), button = crumbNode.querySelector('[data-fk="group"]').getBoundingClientRect();
    return { right: Math.round(box.right), button: Math.round(button.right), scroll: crumbNode.scrollWidth - crumbNode.clientWidth };
  });
  check('la barre de l\'annuaire tient sur une ligne : le bouton « Groupe » est entier, la barre ne défile pas de côté', bar.button <= bar.right && bar.scroll <= 1, bar);

  say('--- 7. un deuxième groupe depuis l\'annuaire : aucune règle de plus, rien ne recharge ---');
  const stay = frame;
  await pickLevel(frame, '.mod.an', BUDGET);
  const rulesBefore = (await mineOf(run)).length;
  await frame.locator('[data-fk="group"]').click();
  await frame.locator('.mod.an-grp').waitFor({ state: 'visible' });
  check('le niveau vu est choisi d\'avance', (await frame.locator('[data-fk="grp-name"]').inputValue()).endsWith(BUDGET), await frame.locator('[data-fk="grp-name"]').inputValue());
  await shot(frame, '10-deuxieme');
  await frame.locator('[data-fk="grp-ok"]').click();
  await frame.locator('.mod.an-grp').waitFor({ state: 'detached' });
  await page.waitForTimeout(800);
  check('pas de fenêtre « avant la pose » (déjà posé), et la page n\'a pas rechargé', (await frame.locator('.mod.an-grp-pose').count()) === 0 && !stay.isDetached());
  const second = ((await rowsOf(run, 'GFS_Groups')) || []).find(row => row.Name.endsWith(BUDGET));
  check('le groupe est écrit, aucune règle de plus', Boolean(second) && (await mineOf(run)).length === rulesBefore, JSON.stringify(second));
  check('la phrase dit que le groupe est créé', (await frame.locator('.mod.an').innerText()).length > 0 && (await toastOf(frame)).includes(second ? second.Name : '?'), await toastOf(frame));
  await pickLevel(frame, '.mod.an', FINANCES);
  await frame.locator('[data-fk="group"]').click();
  await frame.locator('.mod.an-grp').waitFor({ state: 'visible' });
  await frame.locator('[data-fk="grp-name"]').fill(name);
  check('un nom déjà pris est refusé, et le dit', (await frame.locator('[data-fk="grp-ok"]').getAttribute('aria-disabled')) === 'true' && (await frame.locator('.an-grp-why').innerText()).trim() === t('an.grp.p.taken'));
  await frame.locator('[data-fk="grp-cancel"]').click();
  await abandonLeave(frame, t, '« Nouveau groupe » avec un nom déjà pris écrit'); // le nom écrit ne part pas sans question

  say('--- 8. le verrou réel par-dessus : l\'état le dit, retirer garde la protection ---');
  await frame.locator('[data-fk="configure"]').click();
  await frame.locator('[data-fk="tab:options"]').click();
  await frame.locator('[data-fk="ol:open"]').click();
  await frame.locator('.mod.an-lk').waitFor({ state: 'visible', timeout: 30000 });
  const state = (await frame.locator('.an-lk-state').innerText()).trim();
  check('la fenêtre du verrou dit que seule la protection des groupes est posée', state === t('an.lock.state.groups'), state);
  check('« Retirer le verrou » est grisé (rien à retirer que la protection des groupes)', (await frame.locator('[data-fk="lk-remove"]').getAttribute('aria-disabled')) === 'true');
  await shot(frame, '11-verrou');
  await frame.locator('[data-fk="lk-cancel"]').click();

  frame = await editorsGroup(run, frame, name);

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
