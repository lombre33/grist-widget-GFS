// Le modèle de démonstration du guide (demande du porteur, 10/12) dans un vrai Grist (grist-static), à 700 × 400, à la vraie souris et au vrai clavier :
// « Nouveau > Depuis un modèle » a une pastille « Guide » (un module de GFS, aucune app à installer) avec une carte « Guide de démonstration » ; « Créer » pose une question
// qui dit les tables et le nombre de lignes, rien n'est écrit avant l'accord, « Annuler » n'écrit rien ; l'accord crée les trois tables, l'annuaire inventé, le guide
// et ses démarches, puis ouvre le guide ; les contacts viennent de l'annuaire (personne, service, poste, « À défaut »), les vues Plan, Contacts et « À vérifier » les montrent.
// LAB_LANG=fr|en, LAB_SCHEME=light|dark.
import { startLab } from './lab-setup.mjs';
import { check } from './lab-common.mjs';
import { closeModules } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const WORDS = lang === 'fr'
  ? { menu: 'Depuis un modèle…', card: 'Guide de démonstration', directory: 'Annuaire de démonstration', ask: /Créer le guide de démonstration \?/, create: 'Créer la démonstration', lead: 'Camille Durand', hr: 'Ressources humaines', leave: 'Poser un congé',
    arrive: 'Arriver au travail', done: /14 démarches/ }
  : { menu: 'From a template…', card: 'Demo guide', directory: 'Demo directory', ask: /Create the demo guide\?/, create: 'Create the demo', lead: 'Camille Durand', hr: 'Human resources', leave: 'Request leave',
    arrive: 'Starting work', done: /14 procedures/ };
const run = `guide-demo-${lang}-${scheme}`;
const lab = await startLab({ lang, colorScheme: scheme });
const { page } = lab;
const problems = [];
page.on('console', m => { if ((m.type() === 'warning' || m.type() === 'error') && /^GFS|Refused|CSP|Content Security/.test(m.text())) problems.push(m.text()); });
page.on('pageerror', error => { problems.push(error.message); console.log('PAGEERROR', error.message); });
await lab.fitPanel(undefined, 700, 400);
const frame = lab.frame;
await frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
await closeModules(page, frame);
await page.waitForTimeout(3500); // la lecture partagée du démarrage (3 s, broker/startup-reads.js)
await lab.forgetActions();
const tables = () => frame.evaluate(async () => (await grist.docApi.listTables()).map(String));
const shot = async name => {
  const seen = await frame.locator('body').innerText();
  check(`aucun « null » ni « undefined » à l’écran (${name})`, !/\b(null|undefined|NaN)\b|\[object/.test(seen), seen.match(/.{0,30}\b(null|undefined)\b.{0,30}/));
  await lab.shotPanel(run, name);
};
const gallery = frame.locator('.mod.tp');
const openGallery = async () => {
  await frame.locator('.btn.primary').first().click();
  await frame.locator('.menu-item', { hasText: WORDS.menu }).click();
  await gallery.waitFor({ state: 'visible' });
  await page.waitForTimeout(500);
};

// 1. La galerie : une pastille « Guide » avec ses cartes, libre sans aucune app installée.
await frame.locator('.ex').waitFor({ state: 'visible' });
await openGallery();
const chip = gallery.locator('.tp-chip', { hasText: 'Guide' });
check('la pastille « Guide » existe, dit « 1 » et n’est pas grisée', (await chip.count()) === 1 && (await chip.getAttribute('aria-disabled')) === null && (await chip.innerText()).includes('1'), await gallery.locator('.tp-chips').innerText());
await chip.click();
const card = gallery.locator('.tp-card', { hasText: WORDS.card });
check('la carte « ' + WORDS.card + ' » est là, libre, avec son type « Guide » et le nom de la suite à la place d’une app', (await card.count()) === 1
  && (await card.getAttribute('aria-disabled')) === null && /Guide/.test(await card.innerText()) && /GFS/.test(await card.innerText()), await card.innerText());
check('sur la pastille « Guide », le pied ne promet pas « sans rien enregistrer » : il dit que GFS annonce ce qu’il ajoute', !/rien enregistrer|nothing is saved/.test(await gallery.innerText())
  && /GFS/.test(await gallery.innerText()), await gallery.innerText());
await shot('1-galerie');
await card.click();
const footer = await gallery.innerText();
check('le pied de la fenêtre dit que le module crée les tables', /tables/i.test(footer) && !/Publipostage|Form\+/.test(await card.innerText()), footer);
await shot('2-carte-choisie');

// 2. « Créer » : la question dit ce qui s'écrit ; « Annuler » n'écrit rien.
await gallery.locator('[data-act="create"]').click();
const ask = frame.locator('.mod', { hasText: WORDS.ask }).last();
await ask.waitFor({ state: 'visible', timeout: 15000 });
const askText = await ask.innerText();
check('la question nomme les trois tables et dit les nombres (6 services, 10 personnes, 14 démarches)', /Demo_Services/.test(askText) && /Demo_People/.test(askText) && /Demo_Procedures/.test(askText)
  && /\b6\b/.test(askText) && /\b10\b/.test(askText) && /\b14\b/.test(askText), askText);
check('la question dit que les adresses sont inventées', /demo\.example/.test(askText), askText);
await shot('3-question');
check('rien n’est écrit avant l’accord', (await lab.actions()).length === 0 && !(await tables()).includes('Demo_People'), await lab.actions());
await ask.locator('.btn', { hasText: lang === 'fr' ? 'Annuler' : 'Cancel' }).click();
await ask.waitFor({ state: 'hidden' });
await page.waitForTimeout(800);
check('« Annuler » referme la fenêtre du guide que la démonstration avait ouverte', (await frame.locator('.mod.gd').count()) === 0, await frame.locator('.mod').count());
check('« Annuler » n’écrit rien et ne crée aucune table', (await lab.actions()).length === 0 && !(await tables()).some(name => /^Demo_/.test(name) || /^GFS_/.test(name)), [await lab.actions(), await tables()]);

await shot('3b-apres-annuler');

// 3. L'accord : les tables, l'annuaire, le guide et ses démarches ; le guide s'ouvre.
await openGallery();
await chip.click();
await card.click();
await gallery.locator('[data-act="create"]').click();
await ask.waitFor({ state: 'visible', timeout: 15000 });
await ask.locator('.btn.primary', { hasText: WORDS.create }).click();
const win = frame.locator('.mod.gd');
await win.locator('.gd-tile').first().waitFor({ state: 'visible', timeout: 60000 });
await page.waitForTimeout(1500);
const names = await tables();
check('les trois tables, l’annuaire (GFS_Directories) et le guide (GFS_Guides) sont créés', ['Demo_Services', 'Demo_People', 'Demo_Procedures', 'GFS_Directories', 'GFS_Guides'].every(name => names.includes(name)), names);
const data = name => frame.evaluate(table => grist.docApi.fetchTable(table), name);
const [services, people, procs, guides, directories] = await Promise.all(['Demo_Services', 'Demo_People', 'Demo_Procedures', 'GFS_Guides', 'GFS_Directories'].map(data));
check('6 services, 10 personnes, 14 démarches', services.id.length === 6 && people.id.length === 10 && procs.id.length === 14, [services.id.length, people.id.length, procs.id.length]);
check('toutes les adresses sont sur le domaine réservé aux exemples', people.Email.every(address => /@demo\.example$/.test(address)), people.Email);
const config = JSON.parse(guides.Config[0]);
check('le guide est écrit : son nom, sa table, son annuaire, quatre rôles, les six types', guides.Name.length === 1 && guides.Table[0] === 'Demo_Procedures' && Boolean(config.directory)
  && config.roles.length === 4 && config.types.length === 6, config);
check('l’annuaire est écrit : son nom et sa table', directories.Name.length === 1 && directories.Table[0] === 'Demo_People', directories);
check('la fenêtre du guide montre ses thèmes (cinq racines)', (await win.locator('.gd-tile').count()) === 5, await win.innerText());
await shot('4-guide-cree');
check('la phrase de fin dit les 14 démarches et que l’annuaire est dans l’explorateur', WORDS.done.test(await win.innerText()), await win.innerText());

// 4. Les contacts viennent de l'annuaire.
await win.locator('.gd-tile', { hasText: WORDS.hr }).click();
await page.waitForTimeout(600);
await shot('5-theme');
await win.locator('[data-fk="back"]').click();
await win.locator('[data-fk="search"]').fill(WORDS.arrive);
await page.waitForTimeout(500);
await win.locator('.gd-row', { hasText: WORDS.arrive }).first().click();
await page.waitForTimeout(700);
const fiche = await win.innerText();
check('la fiche d’un parcours nomme ses contacts, repris de l’annuaire (hérités du thème)', /Sam Lef/.test(fiche) && /Camille Durand/.test(fiche), fiche);
await shot('6-fiche-parcours');
await win.locator('[data-fk="back"]').click();
await win.locator('[data-fk="search"]').fill('');
await page.waitForTimeout(400);
for (const [view, word] of [['plan', null], ['contacts', WORDS.lead], ['check', null]]) {
  await win.locator(`[data-fk="v:${view}"]`).click();
  await page.waitForTimeout(700);
  const text = await win.innerText();
  check(`la vue « ${view} » s’affiche sans erreur`, text.length > 20 && !/impossible|failed|Erreur/.test(text), text.slice(0, 300));
  if (word) check(`la vue « ${view} » nomme ${word}`, text.includes(word), text.slice(0, 400));
  await shot(`7-vue-${view}`);
}
const checkText = await win.innerText();
check('« À vérifier » signale au moins le poste vacant et un brouillon', /vacant|vacante/i.test(checkText) && /(brouillon|draft)/i.test(checkText), checkText);

// 5. Le guide et l'annuaire sont dans l'explorateur, comme n'importe quel fichier de GFS.
await closeModules(page, frame);
await frame.locator('.ls-row .t', { hasText: WORDS.card }).first().waitFor({ state: 'visible', timeout: 4000 }).catch(() => {}); // la liste est relue à la création, bien avant les 5 s
const rows = await frame.locator('.ls-row .t').allInnerTexts();
check('l’explorateur liste le guide et l’annuaire créés', rows.includes(WORDS.card) && rows.includes(WORDS.directory), rows);
await shot('8-explorateur');

// 6. Rien d'autre n'est écrit que ce qui a été dit.
const written = await lab.actions();
check('seules les tables dites et les lignes du guide sont écrites', written.every(action => /^(AddTable|AddColumn|ModifyColumn|SetDisplayFormula|AddRecord|BulkAddRecord|UpdateRecord|BulkUpdateRecord|RenameColumn|UpdateSummaryViewSection|RemoveRecord) /.test(action)), written.slice(0, 20));
check('aucun avertissement ni erreur de GFS ou de politique de sécurité', problems.length === 0, problems);
await lab.browser.close();
