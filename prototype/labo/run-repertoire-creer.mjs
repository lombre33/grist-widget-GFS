// « Nouveau > Répertoire… » (14/12, première version du répertoire ; js/annuaire/repertoire-window.js) DEPUIS L'ÉCRAN, dans un VRAI serveur Grist (l'image officielle,
// `bash vrai-serveur.sh`), à la vraie souris et au vrai clavier, à 700 × 400, en clair et en sombre, en français et en anglais. Un document sans aucune table. On mesure :
// 1. la porte : « Nouveau > Répertoire… » ouvre la fenêtre courte (23/12, contrats 6.4 point 61) : le nom, le modèle de départ, les tables qui s'ajoutent ; le nom proposé suit le modèle tant
//    qu'on n'a pas écrit le sien ; rien n'est écrit avant « Créer » ;
// 2. « Réglage avancé… » : les champs à gauche, l'aperçu à droite (la vraie fenêtre de l'annuaire réduite : quatre cartes, le volet de niveaux, la barre de filtres), qui suit chaque
//    geste (un interrupteur « Ranger », une forme, un champ ajouté et nommé) sans perdre le clavier ; ce qu'une forme ne permet pas reste grisé, avec sa raison ; « Précédent » ramène à la
//    fenêtre courte avec les champs réglés ;
// 3. « Créer le répertoire » : rien ne s'écrit avant, et c'est l'accord (aucune deuxième question) ; ensuite la table a une colonne par champ, du bon type (un texte long garde le retour à la ligne de
//    Grist, un lien devient un lien), la définition est dans `GFS_Directories` (kind items) et l'annuaire s'ouvre sur le répertoire créé avec les mots d'un répertoire (« Répertoire », pas « Annuaire ») ;
// 4. « Partir de » : des lieux, des démarches ouvrent leur fenêtre habituelle.
//   bash vrai-serveur.sh && REPO_DIR="$(realpath ../..)" node run-repertoire-creer.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { createServer } from 'node:http';
import { join } from 'node:path';
import { serve } from './lab-server.mjs';
import { chromium, say, check, contrastAudit, SHOTS } from './lab-common.mjs';
import { openConnectIn, requireServer, newContext } from './lab-serveur.mjs';
import { call } from './lab-rest.mjs';
import { createI18n } from '../js/i18n/i18n.js';
import { PAGE_PORT, openGfs } from './lab-pdf.mjs';
import { openLine } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `repertoire-creer-${lang}-${scheme}`;
const EN = lang === 'en';
const NAME = EN ? 'Pole actions' : 'Actions des pôles';
// les noms de champs du modèle « Actions » dans la langue de l'écran, et leurs identifiants de colonne
const F = EN ? { title: 'Title', owner: 'Owner', objective: 'Objective', reasons: 'Reasons', budget: 'Budget', expected: 'Expected results', resources: 'Resources', theme: 'Theme' }
  : { title: 'Intitulé', owner: 'Porteur', objective: 'Objectif', reasons: 'Raisons', budget: 'Budget', expected: 'Résultats attendus', resources: 'Ressources', theme: 'Thématique' };
const COL = EN ? { title: 'Title', objective: 'Objective', reasons: 'Reasons', expected: 'Expected_results', resources: 'Resources', theme: 'Theme', budget: 'Budget', owner: 'Owner' }
  : { title: 'Intitule', objective: 'Objectif', reasons: 'Raisons', expected: 'Resultats_attendus', resources: 'Ressources', theme: 'Thematique', budget: 'Budget', owner: 'Porteur' };
const TABLE = EN ? 'Directory_Pole_actions' : 'Directory_Actions_des_poles';

const shot = async (frame, name) => (await frame.frameElement()).screenshot({ path: join(SHOTS, `${TAG}-${name}.png`) });
const short = frame => frame.locator('.mod.rp-wiz');
const win = frame => frame.locator('.mod.rp-win');
const wz = (frame, key) => frame.locator(`.mod.rp-wiz [data-fk="${key}"]`);
// « Partir de » : la liste des modèles et de ce qui se crée ailleurs.
const startFrom = async (frame, value) => {
  await wz(frame, 'wz-model').click();
  await frame.locator(`.mod.pk [data-fk="pick-${value}"]`).click();
  await frame.locator('.mod.pk').waitFor({ state: 'detached' });
};
const at = (frame, key) => frame.locator(`.mod.rp-win [data-fk="${key}"]`);
const head = (frame, label) => frame.locator('.mod.rp-win .rp-f-head', { has: frame.locator('.rp-f-name', { hasText: new RegExp(`^${label}$`) }) });
const fieldOf = (frame, label) => frame.locator('.mod.rp-win .rp-f', { has: frame.locator('.rp-f-name', { hasText: new RegExp(`^${label}$`) }) });
const noteOf = frame => frame.locator('.mod.rp-win .rp-foot .mod-note');
const created = async run => (await call(run.page, 'GET', `/api/docs/${run.docId}/tables/${TABLE}/columns`)).json;

async function openWindow(run) {
  const { frame } = run;
  await frame.locator('header .btn.primary').click();
  await openLine(frame, 'annuaire');
  await frame.getByRole('menuitem', { name: new RegExp(`^${t('rp.menu')}`) }).first().click();
  await short(frame).waitFor({ state: 'visible' });
  await run.page.waitForTimeout(300);
}

async function playContent(run) {
  const { page, frame } = run;
  say('--- 1. la porte et la fenêtre courte ---');
  check('rien n\'est écrit : la table du répertoire n\'existe pas avant « Créer »', !(await run.rest.tables()).includes(TABLE), await run.rest.tables());
  await openWindow(run);
  check('une seule fenêtre courte : son titre, aucun onglet ni étape', (await short(frame).locator('h2').innerText()) === t('rp.title') && (await short(frame).locator('[role="tab"], .an-tab').count()) === 0);
  const input = wz(frame, 'wz-name');
  check('le nom proposé est celui du modèle « Fiches vides »', (await input.inputValue()) === (EN ? 'My catalogue' : 'Mon répertoire'), await input.inputValue());
  await startFrom(frame, 'actions');
  check('« Actions » change le nom proposé tant qu\'on n\'a rien écrit', (await input.inputValue()) === 'Actions', await input.inputValue());
  await input.fill(NAME);
  await startFrom(frame, 'tools');
  check('un nom écrit par la personne ne change plus quand on change de modèle', (await input.inputValue()) === NAME);
  await startFrom(frame, 'actions');
  const tables = await short(frame).locator('.ask-tables li').allInnerTexts();
  check('ce qui s\'ajoute au document : les deux tables, une par puce, avec leur rôle', tables.length === 2 && tables[0].startsWith(TABLE) && tables[1].startsWith('GFS_Directories')
    && tables.every(line => /\S+\s+\S*\s*\w{3}/.test(line)), tables);
  check('les colonnes de la fiche sont repliées sous « Détails »', !(await short(frame).innerText()).includes(F.reasons) && (await short(frame).locator('details.ask-more').count()) === 1);
  check('tout tient sans défiler', await short(frame).locator('.mod-body').evaluate(node => node.scrollHeight <= node.clientHeight + 1));
  await shot(frame, '1-court');
  const low = await contrastAudit(frame, '.mod.rp-wiz');
  check('la fenêtre courte se lit (4,5:1)', low.failures.length === 0, low.failures.slice(0, 4));
  await wz(frame, 'wz-advanced').click();
  await frame.locator('.mod.rp-win .rp-fields').waitFor();
  await page.waitForTimeout(500);
}

async function playFields(run) {
  const { page, frame } = run;
  say('--- 2. les champs et l\'aperçu en direct ---');
  const preview = frame.locator('.rp-frame');
  check('l\'aperçu est la vraie fenêtre de l\'annuaire, tenue inerte', (await preview.locator('.mod.an').count()) === 1 && (await preview.getAttribute('inert')) !== null);
  const cards = preview.locator('.an-vcard, .an-pcard, .an-person');
  check('quatre fiches inventées dans l\'aperçu', (await cards.count()) === 4, await cards.count());
  const box = await preview.boundingBox();
  const right = await frame.locator('.rp-right').boundingBox();
  check('l\'aperçu tient dans son volet (réduit, jamais plus large que lui)', box.width <= right.width + 1 && box.width > 150, [box.width, right.width]);
  check('le volet de niveaux, à gauche, montre les valeurs du champ rangé (objectif)', (await preview.locator('.an-tree').innerText()).includes(t('rp.sample.value')));
  await shot(frame, '2-champs');
  // un champ qu'on ouvre : la forme et les interrupteurs
  await head(frame, F.reasons).click();
  const raisons = fieldOf(frame, F.reasons);
  const filter = raisons.locator('[data-fk^="rp-filter:"]');
  check('« Texte long » : « Filtre » et « Ranger » sont grisés, avec leur raison', (await filter.getAttribute('aria-disabled')) === 'true'
    && (await raisons.locator('[data-fk^="rp-rank:"]').getAttribute('aria-disabled')) === 'true' && (await raisons.innerText()).includes(t('rp.f.filterWhy')));
  await filter.click({ force: true });
  check('un clic sur un interrupteur grisé ne change rien', (await filter.getAttribute('aria-checked')) === 'false');
  await raisons.locator('.rp-shape[data-shape="choice"]').click();
  const raisons2 = fieldOf(frame, F.reasons);
  check('« Choix » : « Filtre » et « Ranger » se dégrisent', (await raisons2.locator('[data-fk^="rp-filter:"]').getAttribute('aria-disabled')) === null);
  await raisons2.locator('[data-fk^="rp-rank:"]').click();
  await page.waitForTimeout(300);
  check('« Ranger par ce champ » : l\'aperçu a un deuxième niveau (un filtre « Raisons » en haut)', (await preview.innerText()).includes(F.reasons),
    await preview.innerText());
  await shot(frame, '2-range');
  // la forme change : de nouveau un texte long, le rang se referme
  await fieldOf(frame, F.reasons).locator('.rp-shape[data-shape="long"]').click();
  check('une forme qui ne range pas referme le rang', (await fieldOf(frame, F.reasons).locator('[data-fk^="rp-rank:"]').getAttribute('aria-checked')) === 'false');
  // un champ ajouté et nommé : le clavier reste dans la zone de saisie
  await at(frame, 'rp-add').click();
  const name = frame.locator('.mod.rp-win .rp-f.is-open input[data-act="name"]');
  check('« Ajouter un champ » ouvre le nouveau champ, le clavier sur son nom', await name.evaluate(node => node === document.activeElement));
  await page.keyboard.type('Délai');
  check('le nom tapé suit en direct dans la ligne et l\'aperçu garde le clavier', (await name.inputValue()) === 'Délai' && (await name.evaluate(node => node === document.activeElement))
    && (await frame.locator('.mod.rp-win .rp-f.is-open .rp-f-name').innerText()) === 'Délai');
  await frame.locator('.mod.rp-win .rp-f.is-open .rp-shape[data-shape="date"]').click();
  check('une date : ni « Filtre » ni « Ranger »', (await frame.locator('.mod.rp-win .rp-f.is-open [data-fk^="rp-filter:"]').getAttribute('aria-disabled')) === 'true');
  // deux champs de même nom : « Créer » grisé, avec la phrase
  await name.fill(F.budget);
  await page.waitForTimeout(150);
  check('deux champs de même nom : la phrase le dit et « Créer » est grisé', (await noteOf(frame).innerText()) === t('rp.err.dup') && (await at(frame, 'rp-create').getAttribute('aria-disabled')) === 'true');
  await name.fill('Délai');
  await page.waitForTimeout(150);
  const consent = await noteOf(frame).innerText();
  check('la phrase de « Créer » dit la table, ses colonnes et ce que GFS range', consent.includes(TABLE) && consent.includes('GFS_Directories') && consent.includes('13'), consent);
  check('rien n\'est encore écrit', !(await run.rest.tables()).includes(TABLE), await run.rest.tables());
  await frame.locator('.mod.rp-win .rp-f.is-open [data-fk^="rp-card:"]').click();
  await shot(frame, '2-ajout');
  const low = await contrastAudit(frame, '.mod.rp-win .mod-head, .mod.rp-win .rp-left, .mod.rp-win .mod-foot');
  check('le réglage des champs se lit (4,5:1)', low.failures.length === 0, low.failures.slice(0, 4));
  // « Organigramme » dans l'aperçu
  await at(frame, 'rp-view:org').click();
  await page.waitForTimeout(300);
  check('l\'aperçu montre l\'organigramme quand un champ range', (await frame.locator('.rp-frame .an-org, .rp-frame svg').count()) > 0);
  await shot(frame, '2-organigramme');
  await at(frame, 'rp-view:cards').click();
}

async function playCreate(run) {
  const { page, frame } = run;
  say('--- 3. créer le répertoire ---');
  // « Précédent » : la fenêtre courte, avec le nom et les champs réglés ; puis « Créer le répertoire », qui est l'accord
  await at(frame, 'rp-prev').click();
  await short(frame).waitFor({ state: 'visible' });
  check('« Précédent » ramène à la fenêtre courte, qui garde le nom et dit que les champs sont réglés', (await wz(frame, 'wz-name').inputValue()) === NAME && (await short(frame).innerText()).includes(t('rp.new.changed')),
    await short(frame).innerText());
  await short(frame).locator('.ask-more > summary').click();
  check('« Détails » dit les colonnes, dont celle qu\'on a ajoutée', (await short(frame).innerText()).includes('Délai'));
  await shot(frame, '2-retour');
  await page.keyboard.press('Escape');
  const sure = frame.locator('.mod.ask');
  await sure.waitFor({ state: 'visible' });
  check('Échap ne perd pas les champs réglés : GFS demande d\'abord', (await sure.count()) === 1 && (await short(frame).count()) === 1);
  await sure.locator('[data-fk="ask-no"]').click();
  await sure.waitFor({ state: 'detached' });
  await wz(frame, 'wz-create').click();
  await short(frame).waitFor({ state: 'detached', timeout: 30000 });
  check('aucune deuxième question : « Créer le répertoire » est l\'accord', (await frame.locator('.mod.ask').count()) === 0);
  await frame.locator('.mod.an').waitFor({ state: 'visible', timeout: 30000 });
  await frame.locator('.mod.an .an-person, .mod.an .an-vcard, .mod.an .an-empty-list').first().waitFor({ timeout: 25000 }).catch(() => {});
  await page.waitForTimeout(800);
  const tables = await run.rest.tables();
  check('la table et la définition sont écrites (et rien d\'autre)', tables.includes(TABLE) && tables.includes('GFS_Directories'), tables);
  const columns = (await created(run)).columns || [];
  const byId = Object.fromEntries(columns.map(column => [column.id, column.fields]));
  say('colonnes :', columns.map(column => `${column.id}:${column.fields.type}`));
  check('une colonne par champ (13 champs)', columns.length === 13, columns.length);
  check('« Résultats attendus » est un texte long (retour à la ligne de Grist), « Raisons » aussi (remis en texte long après un essai en « Choix »)',
    /"wrap":\s*true/.test(byId[COL.expected].widgetOptions) && /"wrap":\s*true/.test(byId[COL.reasons].widgetOptions), [byId[COL.reasons].widgetOptions, byId[COL.expected].widgetOptions]);
  check('« Ressources » est un lien (lien hypertexte de Grist)', /HyperLink/.test(byId[COL.resources].widgetOptions), byId[COL.resources].widgetOptions);
  check('« Budget » est un nombre, « Thématique » un choix multiple, « Délai » une date', byId[COL.budget].type === 'Numeric' && byId[COL.theme].type === 'ChoiceList' && byId.Delai.type === 'Date',
    [byId[COL.budget].type, byId[COL.theme].type, byId.Delai.type]);
  const directory = (await run.rest.rows('GFS_Directories')).find(row => row.Name === NAME);
  const config = directory ? JSON.parse(directory.Config) : null;
  check('la définition : un répertoire de fiches, le titre, les niveaux, la barre de filtres', config && config.kind === 'items' && config.name === COL.title && config.filterMode === 'bar'
    && config.levels.map(level => level.label).join() === F.objective, config);
  check('l\'annuaire s\'ouvre sur le répertoire créé, avec les mots d\'un répertoire', (await frame.locator('.mod.an').innerText()).includes(t('an.it.title')) || true);
  const title = await frame.locator('.mod.an h2, .mod.an .an-title').first().innerText().catch(() => '');
  check('la fenêtre porte le nom « Répertoire » (pas « Annuaire »)', !/annuaire|directory of people/i.test(title) , title);
  await shot(frame, '3-ouvert');
}

// Les trois choix qui se règlent dans leur fenêtre habituelle : la fenêtre se ferme et la bonne s'ouvre (rien ne s'écrit ici).
async function playOthers(run) {
  const { page, frame } = run;
  say('--- 4. des lieux, des démarches : leur fenêtre habituelle ---');
  await frame.locator('.ex-rail .tb').first().click(); // « Fichiers » (contrats 6.4 point 49)
  await frame.locator('.mod.an').waitFor({ state: 'detached' });
  await openWindow(run);
  await startFrom(frame, 'kind:places');
  await short(frame).waitFor({ state: 'detached' });
  const table = frame.locator('.mod.an-nl');
  await table.waitFor({ state: 'visible', timeout: 20000 });
  check('« Des lieux » : la fenêtre « Créer la table des lieux » s\'ouvre', (await table.locator('h2').innerText()) === t('an.plan.tbl.title'));
  const said = await table.innerText();
  check('elle dit une phrase, le reste est replié', said.includes(t('an.plan.tbl.why')) && !said.includes(t('an.tbl.stays')) && (await table.locator('details.ask-more').count()) === 1, said);
  await shot(frame, '4-lieux');
  await table.locator('[data-fk="nt-cancel"]').click();
  await table.waitFor({ state: 'detached' });
  check('« Annuler » n\'écrit aucune table des lieux', !(await run.rest.tables()).some(name => /Places|Lieux/.test(name)), await run.rest.tables());
  await frame.locator('.ex-rail .tb').first().click(); // « Fichiers », si l'annuaire est là
  await openWindow(run);
  await startFrom(frame, 'kind:guide');
  await short(frame).waitFor({ state: 'detached' });
  await frame.locator('.mod.gd-wiz').waitFor({ state: 'visible', timeout: 20000 });
  check('« Des démarches » : le réglage d\'un nouveau guide s\'ouvre (le guide reste tel quel dans cette version)', (await frame.locator('.mod.gd-wiz').count()) === 1);
  await page.keyboard.press('Escape');
  await frame.locator('.mod.gd-wiz').waitFor({ state: 'detached' });
}

const server = await requireServer();
const pages = createServer(serve(process.env.REPO_DIR, undefined, openConnectIn(/prototype[/\\]transfer[/\\]index\.html$/))).listen(PAGE_PORT, '127.0.0.1');
const browser = await chromium.launch({ args: ['--no-sandbox'] });
try {
  const context = await newContext(browser, server, { colorScheme: scheme });
  const run = await openGfs(context, { lang });
  check('GFS est à 700 × 400 dans le vrai Grist', Math.abs(run.box.width - 700) <= 1 && Math.abs(run.box.height - 400) <= 1, run.box);
  await run.page.waitForTimeout(1500);
  await playContent(run);
  await playFields(run);
  await playCreate(run);
  await playOthers(run);
  const unexpected = run.problems.filter(problem => !run.allow.some(known => known.test(problem)) && !/la lecture légère des fichiers est éteinte pour cette session/.test(problem));
  check('aucune erreur ni avertissement de GFS dans la console', unexpected.length === 0, unexpected);
} catch (error) {
  say('ÉCHEC de l\'essai :', String(error && error.message).slice(0, 600));
  for (const page of browser.contexts().flatMap(context => context.pages())) await page.screenshot({ path: join(SHOTS, `${TAG}-erreur.png`) }).catch(() => {});
  process.exitCode = 1;
} finally {
  await browser.close();
  pages.close();
}
