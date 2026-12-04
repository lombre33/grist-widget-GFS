// L'annuaire des lieux (module Annuaire ; décision du porteur du 04/12, « Tout, avec libre / occupée » : un annuaire des lieux relié à Calendar+), DEPUIS L'ÉCRAN, dans un vrai Grist
// (grist-static), à 700 × 400, à la vraie souris. Un annuaire dont la table est la table des lieux (`Directory_Places`, avec ses équipements) et un annuaire de personnes dont le plan est cette table :
//   1. les mots : « lieux » et non « personnes », dans la langue de la personne (fenêtre, pied, recherche) ; les champs prêts à l'emploi (genre, usage, places, équipements) sans rien régler ;
//   2. les valeurs dites dans la langue (« Salle de réunion », « Visio ») et le filtre « 8 places ou plus » qui garde les salles d'au moins 8 places ;
//   3. la fiche d'un lieu : où il est, qui y est installé (les personnes de l'autre annuaire) ; une salle de réunion n'installe personne ; ni Groupes, ni Démarches, ni « Ma présence » ;
//   4. les boutons que le mode ne sert pas sont grisés avec leur raison (jamais masqués), la vue « Plan » aussi ;
//   5. la lisibilité et la tenue dans 700 × 400.
// LAB_LANG=fr|en, LAB_SCHEME=light|dark. Non mesuré sous Firefox (consigne du porteur du 27/11 : pas d'essai Firefox sauf bug précis).
import { startLab } from './lab-setup.mjs';
import { say, check, contrastAudit } from './lab-common.mjs';
import { isGfsWarning } from './sondes-muettes.mjs';
import { closeModules } from './lab-gestes.mjs';
import { createI18n } from '../js/i18n/i18n.js';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const { t } = createI18n(lang);
const TAG = `annuaire-lieux-${lang}-${scheme}`;

const lab = await startLab({ lang, colorScheme: scheme });
const { page } = lab;
const warnings = [];
page.on('console', m => { if (m.type() === 'warning' && isGfsWarning(m.text())) warnings.push(m.text()); });
page.on('pageerror', error => warnings.push(error.message));
await lab.fitPanel(undefined, 700, 400);
let frame = lab.frame;
await frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
await closeModules(page, frame);
await page.waitForTimeout(2000);
frame = lab.frame;
const settle = () => page.waitForTimeout(300);

// ----- Le document : la table des lieux telle que GFS la crée (PLAN_COLUMNS, avec ses équipements), une équipe installée dans deux bureaux, un annuaire d'équipe dont le plan est cette table,
// et l'annuaire des lieux (sa « table des personnes » est la table des lieux : rien d'autre n'est réglé que le nom).
await frame.evaluate(async () => {
  const api = grist.docApi;
  const choices = list => JSON.stringify({ choices: list });
  await api.applyUserActions([['AddTable', 'Directory_Places', [{ id: 'Name', type: 'Text' }, { id: 'Kind', type: 'Choice', widgetOptions: choices(['Site', 'Building', 'Floor', 'Room']) },
    { id: 'Use', type: 'Choice', widgetOptions: choices(['Office', 'Meeting', 'Circulation', 'Service']) }, { id: 'Address', type: 'Text' }, { id: 'Lat', type: 'Numeric' },
    { id: 'Lng', type: 'Numeric' }, { id: 'Plan', type: 'Attachments' }, { id: 'Shape', type: 'Text' }, { id: 'Capacity', type: 'Int' },
    { id: 'Equipment', type: 'ChoiceList', widgetOptions: choices(['Screen', 'Video', 'Whiteboard', 'Phone', 'Projector']) }, { id: 'Parent', type: 'Ref:Directory_Places' }]]]);
  const meta = await api.fetchTable('_grist_Tables_column');
  const tables = await api.fetchTable('_grist_Tables');
  const tableRow = tables.id[tables.tableId.indexOf('Directory_Places')];
  const col = id => meta.id.find((each, i) => meta.parentId[i] === tableRow && meta.colId[i] === id);
  await api.applyUserActions([['UpdateRecord', '_grist_Tables_column', col('Parent'), { visibleCol: col('Name') }]]);
  const rows = [['Siège', 'Site', '', 0, 0, null], ['Bâtiment A', 'Building', '', 1, 0, null], ['Étage 1', 'Floor', '', 2, 0, null], ['Bureau 101', 'Room', 'Office', 3, 2, null],
    ['Bureau 102', 'Room', 'Office', 3, 1, null], ['Salle Atlas', 'Room', 'Meeting', 3, 12, ['L', 'Screen', 'Video']], ['Salle Boréal', 'Room', 'Meeting', 3, 6, ['L', 'Whiteboard']],
    ['Salle Cèdre', 'Room', 'Meeting', 3, 4, ['L', 'Screen']], ['Couloir', 'Room', 'Circulation', 3, 0, null]];
  await api.applyUserActions([['BulkAddRecord', 'Directory_Places', rows.map(() => null), { Name: rows.map(r => r[0]), Kind: rows.map(r => r[1]), Use: rows.map(r => r[2]),
    Parent: rows.map(r => r[3]), Capacity: rows.map(r => r[4]), Equipment: rows.map(r => r[5]) }]]);
  await api.applyUserActions([['AddTable', 'Equipe', [{ id: 'Nom', type: 'Text' }, { id: 'Bureau', type: 'Ref:Directory_Places' }]]]);
  const places = await api.fetchTable('Directory_Places');
  const desk = name => places.id[places.Name.indexOf(name)];
  await api.applyUserActions([['BulkAddRecord', 'Equipe', [null, null, null], { Nom: ['Camille Durand', 'Théo Lambert', 'Emma Rolland'], Bureau: [desk('Bureau 101'), desk('Bureau 101'), desk('Salle Atlas')] }]]);
  const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
  const store = new AnnuaireStore({ port: { doc: api }, consent: async () => true });
  const base = { v: 1, email: '', columns: [], levels: [], fields: [], relations: [] };
  await store.create({ name: 'Lieux', table: 'Directory_Places', config: { ...base, name: 'Name' } });
  await store.create({ name: 'Équipe', table: 'Equipe', config: { ...base, name: 'Nom', plan: { table: 'Directory_Places', office: 'Bureau' } } });
});
await settle();
await frame.evaluate(() => location.reload());
await page.waitForTimeout(1500);
frame = await lab.gfsFrame(/access=full/);
await lab.gfsReady(frame);
await frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
await closeModules(page, frame);
await page.waitForTimeout(1500);
const win = frame.locator('.mod.an');
const textOf = async locator => (await locator.innerText()).replace(/\s+/g, ' ');
const names = () => frame.locator('.an-person .an-pe-name').allInnerTexts();
const pick = async text => {
  const item = frame.locator('.mod.pk [data-fk^="pick-"]', { hasText: text }).first();
  await item.waitFor({ state: 'visible', timeout: 8000 }).catch(async () => say('liste de choix :', await frame.locator('.mod').allInnerTexts()));
  await item.click();
  await page.waitForTimeout(250);
};

await frame.locator('.ex-title-row button', { has: frame.locator('use[href="#i-annuaire"]') }).click();
await win.waitFor({ state: 'visible' });
await frame.locator('.an-person').first().waitFor({ timeout: 25000 });
await settle();
// Avec deux annuaires la fenêtre s'ouvre sur « Tous mes annuaires » : « Un seul annuaire » ouvre la liste où choisir.
const only = async name => {
  await frame.locator('[data-fk="switch"]').click();
  if (await frame.locator('[data-fk="mp-one"]').count()) await frame.locator('[data-fk="mp-one"]').click();
  await pick(name);
  await frame.locator('.an-person').first().waitFor({ timeout: 25000 });
  await settle();
};
await only('Lieux');

say('--- 1. les mots et les champs prêts à l\'emploi ---');
const foot = await textOf(win.locator('.mod-foot .mod-note'));
const wordsOf = text => text.replace(/Personne pour l’instant|No one for now/g, '');
check('le pied compte des lieux, pas des personnes', lang === 'fr' ? /9 lieux/.test(foot) && !/personne/i.test(foot) : /9 places/.test(foot) && !/people|person/i.test(foot), foot);
check('la recherche et la barre parlent d\'un lieu', (await win.locator('[data-fk="search"]').getAttribute('aria-label')) === t('an.pl.searchLabel'), await win.locator('[data-fk="search"]').getAttribute('aria-label'));
const heads = (await win.locator('.an-cols-head .an-ch-t').allInnerTexts()).map(each => each.toLowerCase());
check('la liste a les colonnes « usage » et « places » dans la langue de la personne', heads.includes(t('an.pl.f.use').toLowerCase()) && heads.includes(t('an.pl.f.capacity').toLowerCase()), heads);
check('les neuf lieux sont listés', (await names()).length === 9, await names());
const widths = await frame.evaluate(() => ({ main: document.querySelector('.an-main').getBoundingClientRect().width, body: document.querySelector('.an-body').getBoundingClientRect().width }));
check('sans hiérarchie, la liste prend toute la largeur du panneau de 700 px (et non la colonne vide de la hiérarchie)', widths.main > widths.body - 30, widths);
await lab.shotPanel(TAG, '1-liste');

say('--- 2. les valeurs dites dans la langue, et « 8 places ou plus » ---');
const atlas = frame.locator('.an-person', { hasText: 'Salle Atlas' });
const row = await textOf(atlas);
check('la ligne d\'une salle dit son usage dans la langue de la personne', row.includes(t('an.plan.use.meeting')) && !/Meeting\b/.test(row) || lang === 'en' && /Meeting room/.test(row), row);
check('la ligne d\'une salle dit ses places', /12/.test(row), row);
await frame.locator('[data-fk="filters"]').click();
const panel = frame.locator('.an-fpanel');
await panel.waitFor({ state: 'visible' });
await settle();
const open = async col => { if ((await frame.locator(`[data-fk="fs:${col}"]`).getAttribute('aria-expanded')) !== 'true') await frame.locator(`[data-fk="fs:${col}"]`).click(); };
await open('@M:Capacity');
await open('Equipment');
await settle();
const panelText = (await textOf(panel)).toLowerCase();
for (const key of ['an.pl.f.kind', 'an.pl.f.use', 'an.pl.f.capacity', 'an.pl.f.equipment']) check(`le panneau de filtres a « ${t(key)} »`, panelText.includes(t(key).toLowerCase()), panelText.slice(0, 200));
check('le filtre des équipements dit « Visio » dans la langue', panelText.includes(t('an.pl.eq.video').toLowerCase()) && (lang === 'en' || !/\bvideo\b/.test(panelText)), panelText.slice(0, 400));
check('le filtre des places propose « 8 places ou plus »', panelText.includes(t('an.pl.min', { n: 8 }).toLowerCase()), panelText.slice(0, 400));
await lab.shotPanel(TAG, '2-filtres');
await frame.locator('[data-fk="fl:@M:Capacity:8"]').click();
await settle();
check('choisir « 8 places ou plus » ne garde que la salle d\'au moins 8 places', JSON.stringify(await names()) === JSON.stringify(['Salle Atlas']), await names());
const footMin = await textOf(win.locator('.mod-foot .mod-note'));
check('le pied dit le filtre choisi dans la langue', footMin.includes(t('an.pl.min', { n: 8 })), footMin);
await frame.locator('[data-fk="fl:@M:Capacity:8"]').click();
await frame.locator('[data-fk="fl:Equipment:Whiteboard"]').click();
await settle();
check('choisir « Tableau blanc » ne garde que la salle qui en a un', JSON.stringify(await names()) === JSON.stringify(['Salle Boréal']), await names());
await page.keyboard.press('Escape');
await frame.locator('[data-fk="filters"]').click().catch(() => {});
await frame.locator('[data-act="filters-reset"]').first().click().catch(() => {});
await settle();

say('--- 3. la fiche d\'un lieu ---');
await frame.locator('.an-person', { hasText: 'Bureau 101' }).click();
await settle();
const side = frame.locator('.an-side');
const desk = await textOf(side);
check('la fiche d\'un bureau dit où il est (« Siège › Bâtiment A › Étage 1 ») et qui y est installé', desk.includes('Siège › Bâtiment A › Étage 1') && desk.includes('Camille Durand') && desk.includes('Théo Lambert'), desk);
check('la fiche d\'un lieu n\'a ni groupes, ni démarches, ni « Ma présence », ni « Insérer »', !/Groupes|Groups|Démarches|Procedures|Apparaître|Appear in|Insérer|Insert/i.test(desk), desk);
await lab.shotPanel(TAG, '3-fiche-bureau');
await frame.locator('.an-person', { hasText: 'Salle Boréal' }).click();
await settle();
const room = await textOf(side);
check('une salle de réunion n\'installe personne : pas de ligne « Installé ici »', room.toLowerCase().includes(t('an.pl.in').toLowerCase()) && !room.toLowerCase().includes(t('an.pl.occupants').toLowerCase()), room);
check('la fiche d\'une salle dit ses équipements dans la langue', room.includes(t('an.pl.eq.whiteboard')), room);
check('la fiche d\'un lieu ne parle pas de personnes', !/personne|person\b|people/i.test(room.replace(t('an.pl.nobody'), '')), room);
await frame.locator('.an-person', { hasText: 'Siège' }).click();
await settle();
check('la fiche d\'un site sans usage dit « personne pour l\'instant »', (await textOf(side)).includes(t('an.pl.nobody')), await textOf(side));
await frame.locator('.an-person', { hasText: 'Salle Atlas' }).click();
await settle();
check('une personne que le document a installée dans une salle de réunion y reste comptée (Emma Rolland n\'est pas dite : la salle n\'installe personne)', !(await textOf(side)).includes('Emma Rolland'), await textOf(side));

say('--- 4. les boutons que ce mode ne sert pas sont grisés, avec leur raison ---');
const greyed = async fk => ({ disabled: await frame.locator(`[data-fk="${fk}"]`).first().getAttribute('aria-disabled'), why: await frame.locator(`[data-fk="${fk}"]`).first().getAttribute('title') });
const plan = await greyed('v:plan');
check('la vue « Plan » est grisée et dit où elle se voit', plan.disabled === 'true' && plan.why === t('an.pl.noPlan'), plan);
const org = await greyed('v:org');
check('l\'organigramme est grisé et dit que les lieux se rangent par le plan', org.disabled === 'true' && org.why === t('an.pl.org.noHierarchy'), org);
const mail = await greyed('mail');
check('« Écrire » est grisé : un lieu n\'a pas d\'adresse e-mail', mail.disabled === 'true' && mail.why === t('an.pl.mail.noAddress'), mail);
const add = await greyed('add');
check('« Ajouter » parle de lieux, jamais de personnes', add.disabled === 'true' ? add.why === t('an.pl.add.whyAdmins') : add.why === t('an.pl.add.tip'), add);
const group = await greyed('group');
check('« Groupe » est grisé et dit pourquoi (les propriétaires, puis l\'organigramme d\'un annuaire de personnes)', group.disabled === 'true' && [t('an.grp.whyAdmins'), t('an.pl.grp.noLevels')].includes(group.why), group);

say('--- 5. la lisibilité et la tenue dans 700 × 400 ---');
await frame.locator('.an-side-x').click().catch(() => {});
await settle();
const low = await contrastAudit(frame, '.mod.an');
check('les textes de l\'annuaire des lieux se lisent (4,5:1)', low.failures.length === 0, low.failures.slice(0, 4));
const fits = await frame.evaluate(() => {
  const win = document.querySelector('.mod.an').getBoundingClientRect();
  const rows = [...document.querySelectorAll('.an-person')].map(each => each.scrollWidth > each.clientWidth + 1);
  return { inside: win.right <= window.innerWidth + 1 && win.bottom <= window.innerHeight + 1, overflowing: rows.filter(Boolean).length };
});
check('la fenêtre tient dans 700 × 400 et aucune ligne ne déborde', fits.inside && fits.overflowing === 0, fits);
await lab.shotPanel(TAG, '4-liste-finale');

say('--- 6. l\'annuaire de personnes ne change pas ---');
await only('Équipe');
const people = await textOf(win.locator('.mod-foot .mod-note'));
check('un annuaire de personnes garde ses mots (« personnes »)', lang === 'fr' ? /3 personnes/.test(people) : /3 people/.test(people), people);
await frame.locator('.an-person', { hasText: 'Camille' }).click();
await settle();
check('la fiche d\'une personne garde sa section « Lieu » (bureau 101)', (await textOf(frame.locator('.an-side'))).includes('Bureau 101'), await textOf(frame.locator('.an-side')));
check('la vue « Plan » d\'un annuaire de personnes reste ouverte', (await greyed('v:plan')).disabled !== 'true', await greyed('v:plan'));

check('aucun avertissement ni erreur de GFS dans la console', warnings.length === 0, warnings.slice(0, 4));
await lab.close?.();
process.exit(0);
