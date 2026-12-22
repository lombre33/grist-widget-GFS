// Le suivi des colonnes renommées de l'annuaire (module Annuaire, demande du porteur du 22/12 : « des colonnes ont changé de nom et l'annuaire ne fonctionne plus »),
// dans un VRAI Grist (grist-static, Chromium), à 700 × 400, à la vraie souris. Le document est celui de `jeu-annuaire.mjs` ; l'annuaire est créé par le magasin (il écrit
// les numéros de colonne avec sa définition). On renomme des colonnes DANS Grist (`RenameColumn`, comme le ferait la personne) puis on mesure :
// 1. Grist garde le numéro de chaque colonne renommée (le suivi repose là-dessus) ;
// 2. l'annuaire rouvert montre la même chose qu'avant : même arbre, mêmes personnes, le poste, l'adresse et le contrat qu'une colonne renommée portait ;
// 3. lire n'écrit rien : aucune action, la définition enregistrée garde ses anciens noms ;
// 4. le réglage montre les noms d'aujourd'hui ; « Enregistrer » les écrit avec les mêmes numéros ; un deuxième renommage se suit aussi ;
// 5. une colonne SUPPRIMÉE n'est pas suivie (limite connue : rien n'est inventé) ; un annuaire écrit avant le suivi (sans numéros) se lit comme avant ;
// 6. rien dans la console.
//   REPO_DIR="$(realpath ../..)" node lab-server.mjs & REPO_DIR="$(realpath ../..)" node run-annuaire-colonne-renommee.mjs        (LAB_LANG=fr|en, LAB_SCHEME=light|dark)
import { startLab } from './lab-setup.mjs';
import { say, check, constat } from './lab-common.mjs';
import { seedAnnuaire } from './jeu-annuaire.mjs';
import { closeModules } from './lab-gestes.mjs';

const lang = process.env.LAB_LANG || 'fr';
const scheme = process.env.LAB_SCHEME || 'light';
const run = `annuaire-colonne-renommee-${lang}-${scheme}`;
const CONFIG = {
  v: 1, name: 'Nom', title: 'Poste', email: 'Email', phone: 'Tel', lead: 'Chef', manager: 'Responsable', relations: [], columns: ['email'],
  levels: [{ label: 'Pôle', path: ['Structure', 'Pole'] }, { label: 'Direction', path: ['Structure', 'Direction'] }, { label: 'Service', path: ['Service'] }],
  fields: [{ col: 'Contrat', filter: true, list: true }, { col: 'Competences', filter: true }, { col: 'Teletravail', filter: true }],
};
const lab = await startLab({ lang, colorScheme: scheme });
const { page } = lab;
const problems = [];
page.on('console', m => { if ((m.type() === 'warning' || m.type() === 'error') && /^GFS|Refused|CSP|Content Security/.test(m.text())) problems.push(m.text()); });
page.on('pageerror', error => problems.push(error.message));
await lab.fitPanel(undefined, 700, 400);
const frame = lab.frame;
await frame.waitForFunction(() => document.body.dataset.gfsFirstRun === 'done', null, { timeout: 30000 }).catch(() => {});
await closeModules(page, frame);
await seedAnnuaire(frame);
await frame.evaluate(async config => {
  const { AnnuaireStore } = await import('/prototype/js/annuaire/annuaire-store.js');
  const store = new AnnuaireStore({ port: { doc: grist.docApi }, consent: async () => true });
  await store.create({ name: 'Annuaire de l’établissement', table: 'Personnes', config });
}, CONFIG);
const win = frame.locator('.mod.an');
const squeeze = text => text.replace(/\s+/g, ' ').trim();

// Les numéros de colonne de Grist : { 'Table.colonne': numéro }.
const numbers = () => frame.evaluate(async () => {
  const meta = await grist.docApi.fetchTable('_grist_Tables_column');
  const tables = await grist.docApi.fetchTable('_grist_Tables');
  return Object.fromEntries(meta.id.map((id, i) => [`${tables.tableId[tables.id.indexOf(meta.parentId[i])]}.${meta.colId[i]}`, id]));
});
const stored = () => frame.evaluate(async () => { const rows = await grist.docApi.fetchTable('GFS_Directories'); return JSON.parse(rows.Config[0]); });
const rename = (...actions) => frame.evaluate(list => grist.docApi.applyUserActions(list.map(([table, from, to]) => ['RenameColumn', table, from, to])), actions);
// La fenêtre de l'annuaire, ouverte à la vraie souris puis relue (la première ouverture relit la liste des annuaires), et fermée à Échap.
async function snapshot() {
  await frame.locator('.ex-title-row button', { has: frame.locator('use[href="#i-annuaire"]') }).click();
  await win.waitFor({ state: 'visible' });
  await page.waitForTimeout(1800);
  const text = squeeze(await win.innerText());
  await page.keyboard.press('Escape');
  await win.waitFor({ state: 'detached' }).catch(() => {});
  await page.waitForTimeout(400);
  return text;
}
await snapshot(); // la première ouverture relit la liste ; on mesure à partir de la seconde
const before = await snapshot();
check('au départ : trois niveaux (pôles, direction, service), des personnes, un poste, une adresse', /Pôle Numérique/.test(before) && /Pôle Ressources/.test(before) &&
  /adam\.nicolas@exemple\.fr/.test(before) && /Directeur de la vie étudiante/.test(before) && /Titulaire/.test(before), before.slice(0, 300));
const first = await numbers();
const start = await stored();
check('l\'annuaire créé a écrit les numéros de ses colonnes', start.refs?.['Structure › Pole']?.join() === [first['Personnes.Structure'], first['Structures.Pole']].join() &&
  start.refs?.['Poste']?.join() === String(first['Personnes.Poste']), start.refs);

// 1. Renommer dans Grist.
await lab.forgetActions();
await rename(['Personnes', 'Structure', 'Rattachement'], ['Structures', 'Pole', 'PoleParent'], ['Personnes', 'Poste', 'Intitule'], ['Personnes', 'Email', 'Mail'],
  ['Personnes', 'Contrat', 'TypeContrat']);
await page.waitForTimeout(800);
const second = await numbers();
check('Grist garde le numéro de chaque colonne renommée', second['Personnes.Rattachement'] === first['Personnes.Structure'] && second['Structures.PoleParent'] ===
  first['Structures.Pole'] && second['Personnes.Intitule'] === first['Personnes.Poste'] && second['Personnes.Mail'] === first['Personnes.Email'] &&
  second['Personnes.TypeContrat'] === first['Personnes.Contrat'], { avant: first['Personnes.Structure'], apres: second['Personnes.Rattachement'] });
check('l\'ancien nom n\'existe plus dans le document', !('Personnes.Structure' in second) && !('Personnes.Poste' in second));

// 2 et 3. Rouvrir : la même chose, sans rien écrire.
await lab.forgetActions();
const after = await snapshot();
check('l\'annuaire rouvert montre exactement ce qu\'il montrait avant les renommages', after === before, after === before ? '' : [before.slice(0, 400), after.slice(0, 400)]);
check('lire n\'a rien écrit dans Grist', (await lab.actions()).length === 0, await lab.actions());
const unchanged = await stored();
check('la définition enregistrée garde ses anciens noms jusqu\'au prochain « Enregistrer »', unchanged.title === 'Poste' && unchanged.levels[0].path.join() === 'Structure,Pole');

// 4. Le réglage montre les noms d'aujourd'hui ; Enregistrer les écrit.
await frame.locator('.ex-title-row button', { has: frame.locator('use[href="#i-annuaire"]') }).click();
await win.waitFor({ state: 'visible' });
await page.waitForTimeout(1500);
await frame.locator('[data-fk="configure"]').click();
const setup = frame.locator('.mod.an-set');
await setup.waitFor({ state: 'visible' });
await page.waitForTimeout(500);
await frame.locator('[data-fk="tab:hier"]').click();
await page.waitForTimeout(400);
const hier = squeeze(await setup.innerText());
check('le réglage de la hiérarchie dit « Rattachement › PoleParent », pas l\'ancien chemin, et l\'aperçu de l\'arbre garde ses niveaux', hier.includes('Rattachement') &&
  hier.includes('PoleParent') && !hier.includes('Personnes Structure Pole') && !hier.includes('Structure › Pole'), hier.slice(0, 500));
await lab.shotPanel(run, '1-reglage-noms-du-jour');
await frame.locator('.mod.an-set .btn.primary', { hasText: /Enregistrer|Save/ }).click();
await setup.waitFor({ state: 'detached', timeout: 15000 });
await page.waitForTimeout(800);
const saved = await stored();
check('« Enregistrer » écrit les noms d\'aujourd\'hui', saved.title === 'Intitule' && saved.email === 'Mail' && saved.levels[0].path.join() === 'Rattachement,PoleParent' &&
  saved.fields[0].col === 'TypeContrat', { title: saved.title, levels: saved.levels[0].path, field: saved.fields[0].col });
check('… avec les mêmes numéros, sous le nouveau chemin', saved.refs?.['Rattachement › PoleParent']?.join() === [second['Personnes.Rattachement'], second['Structures.PoleParent']].join() &&
  !('Structure › Pole' in (saved.refs || {})), saved.refs);
await page.keyboard.press('Escape');
await win.waitFor({ state: 'detached' }).catch(() => {});

// Un deuxième renommage se suit aussi (la définition enregistrée porte ses numéros).
await rename(['Personnes', 'Rattachement', 'Equipe'], ['Personnes', 'Intitule', 'Fonction_exercee']);
await page.waitForTimeout(800);
const third = await snapshot();
check('un deuxième renommage se suit aussi : même arbre, même poste', third === before, third === before ? '' : third.slice(0, 300));

// 5. Une colonne supprimée n'est pas suivie ; un annuaire d'avant le suivi se lit comme avant.
await frame.evaluate(() => grist.docApi.applyUserActions([['RemoveColumn', 'Personnes', 'Service']]));
await page.waitForTimeout(800);
const gone = await snapshot();
constat('une colonne supprimée n\'est pas suivie : le niveau « Service » disparaît sans rien inventer (limite connue)', !/Budget/.test(gone.split('Filtres')[0] || ''), gone.slice(0, 200));
await frame.evaluate(async () => {
  const rows = await grist.docApi.fetchTable('GFS_Directories');
  const config = JSON.parse(rows.Config[0]);
  delete config.refs;
  await grist.docApi.applyUserActions([['UpdateRecord', 'GFS_Directories', rows.id[0], { Config: JSON.stringify(config) }]]);
});
await rename(['Personnes', 'Equipe', 'Rattachement_bis']);
await page.waitForTimeout(800);
const old = await snapshot();
check('sans numéros (annuaire d\'avant le suivi), la lecture est celle d\'avant : le niveau de la structure est perdu comme avant, et rien n\'est cassé', old !== before && /18 personnes/.test(old), old.slice(0, 200));

check('aucun avertissement ni erreur de GFS ou de politique de sécurité', problems.length === 0, problems);
say('fin :', run);
await lab.browser.close();
