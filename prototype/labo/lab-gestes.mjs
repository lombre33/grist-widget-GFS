// Les gestes que les passes du labo à sondes (run-ouverts, run-fermer, run-composite, run-annuler, run-stockage, run-barre, run-langue, run-theme…) répétaient chacune de leur côté : compter les
// avertissements de GFS, attendre un état, remplir les tables de fichiers d'une sonde, rouvrir GFS après un semis, lire une sonde. Une correction de l'un se fait ici, une fois.
import { say } from './lab-common.mjs';
import { isGfsWarning } from './sondes-muettes.mjs';
import { COLUMNS } from '../js/files/rangement.js';

// Les avertissements de la console que la passe compte (`accept` : le filtre, celui qui écarte les sondes muettes par défaut, sondes-muettes.mjs).
export function collectWarnings(page, accept = isGfsWarning) {
  const warnings = [];
  page.on('console', message => { if (message.type() === 'warning' && accept(message.text())) warnings.push(message.text()); });
  return warnings;
}

// La table du rangement, telle que GFS la crée (js/files/rangement.js `COLUMNS`), posée avant le geste : un choix de la personne ne s'écrit sans table que pour un propriétaire prouvé
// (broker/app-storage-sync.js), et grist-static n'en prouve aucun. Sans effet quand elle existe.
export const seedFiling = frame => frame.evaluate(async columns => {
  if (!(await grist.docApi.listTables()).includes('GFS_Filing')) await grist.docApi.applyUserActions([['AddTable', 'GFS_Filing', columns]]);
}, COLUMNS.map(({ id, type, ...more }) => ({ id, type, ...more })));

// La question « créer la table ? » de GFS (js/files/own-table.js) : la personne répond « Créer » à la vraie souris, si elle est posée (un document qui a déjà la table ne la pose pas).
// Rend `true` quand la question a été posée et close.
export async function acceptTableAsk(frame, wait = 2500) {
  const yes = frame.locator('[data-fk="ask-yes"]');
  try { await yes.waitFor({ state: 'visible', timeout: wait }); } catch (error) { return false; }
  await yes.click();
  await frame.locator('.ask').waitFor({ state: 'detached' }).catch(() => {});
  return true;
}

// `waitFor(label, test, tries)` : attend que `test()` soit vrai (un coup de 100 ms par essai, `tries` essais), sinon le dit et rend faux.
export const waiter = (page, defaultTries = 60) => async (label, test, tries = defaultTries) => {
  for (let i = 0; i < tries; i++) {
    if (await test()) return true;
    await page.waitForTimeout(100);
  }
  say(`(pas arrivé : ${label})`);
  return false;
};

// Les fichiers d'une sonde : une table du préfixe de l'app, remplie par GFS (accès complet) ; GFS les relit en repartant. `tables` : { Table: [[nom, type, secondes avant maintenant], …] }.
// Rend l'instant du semis (en secondes) : la date d'un fichier est cet instant moins son âge.
export async function seedProbeFiles(lab, tables) {
  const now = Math.floor(Date.now() / 1000);
  await lab.frame.evaluate(async ([stamp, tableRows]) => {
    const columns = [{ id: 'Nom', type: 'Text' }, { id: 'Type', type: 'Text' }, { id: 'DateModif', type: 'DateTime' }];
    await grist.docApi.applyUserActions(Object.keys(tableRows).map(name => ['AddTable', name, columns]));
    await grist.docApi.applyUserActions(Object.entries(tableRows).map(([name, rows]) => ['BulkAddRecord', name, rows.map(() => null), {
      Nom: rows.map(row => row[0]), Type: rows.map(row => row[1]), DateModif: rows.map(row => stamp - row[2]),
    }]));
  }, [now, tables]);
  return now;
}

// Recharge `frame` (le cadre du widget par défaut : GFS relit ses tables au démarrage) et rend le cadre de GFS, prêt ; `settle` : le temps de se peindre.
export async function reopenGfs(lab, frame = lab.frame, settle = 800) {
  await frame.evaluate(() => location.reload());
  await lab.page.waitForTimeout(1000);
  const gfs = await lab.gfsFrame(/access=full/);
  await lab.gfsReady(gfs);
  await lab.page.waitForTimeout(settle);
  return gfs;
}

// Les cadres des sondes et ce qu'une sonde dit d'elle-même (`body[data-sonde]`).
export function probeTools(page) {
  const frameOf = re => page.frames().find(each => re.test(each.url()));
  const count = re => page.frames().filter(each => re.test(each.url())).length;
  const readProbe = each => each.evaluate(() => JSON.parse(document.body.dataset.sonde || '{}')).catch(() => ({}));
  return { frameOf, count, readProbe };
}

// L'explorateur vu du cadre de GFS (`currentFrame()` : le cadre courant, que remplace un rechargement) : une ligne par son nom, les fichiers et les dossiers affichés, la phrase d'état,
// l'étoile et le compte des favoris, une table lue par la connexion de GFS, et `until(probe)` qui attend (huit secondes au plus) ce que le geste doit montrer, l'explorateur se relisant après chaque geste.
export function explorerTools(currentFrame, page) {
  const row = text => currentFrame().locator('.ls-row', { hasText: text }).first();
  const folderRow = name => currentFrame().locator('.ls-row.folder', { has: currentFrame().locator('.t', { hasText: new RegExp(`^${name}$`) }) });
  const fileNames = () => currentFrame().locator('.ls-row:not(.folder) .t').allInnerTexts();
  const folderNames = () => currentFrame().locator('.ls-row.folder .t').allInnerTexts();
  const toast = async () => ((await currentFrame().locator('#toast').isVisible()) ? (await currentFrame().locator('#toast').innerText()) : '');
  const starOn = async name => (await row(name).locator('.rb.pin').getAttribute('class')).includes(' on');
  const favCount = async () => Number(await currentFrame().locator('.tr-row[data-view="fav"] .cnt').innerText());
  const table = name => currentFrame().evaluate(tableName => grist.docApi.fetchTable(tableName), name);
  const until = async (probe, timeout = 8000) => {
    const end = Date.now() + timeout;
    let value;
    while (Date.now() < end) { value = await probe().catch(() => false); if (value) return value; await page.waitForTimeout(150); }
    return value;
  };
  return { row, folderRow, fileNames, folderNames, toast, starOn, favCount, table, until };
}

// « Apps et extensions » en vitrine (décisions du 17/11, « A · Vitrine » puis « A · Page produit ») : une app se pose par le bouton « Installer » de sa carte (puis la carte dit « Ouvrir »),
// se retire sur sa fiche, et ses extensions (des cartes avec « Ajouter » / « Retirer »), leurs modes (un segment « CDN | Copie figée ») et ses bibliothèques (deux cartes) sont sur sa fiche
// (un clic sur son nom). Ces gestes remplacent les anciennes cases de la liste (`[data-fk="app:…"]`).
// `frame` : le cadre de GFS ; la fenêtre est ouverte (`lab.openModules`).
export async function installApp(frame, id) {
  const button = frame.locator(`[data-fk="app:${id}"]`);
  if (await button.count()) await button.click(); // sinon elle est déjà installée : la carte dit « Ouvrir »
}

// La fiche de l'app (`id`), ouverte à la vraie souris par son nom ; sans effet quand c'est déjà la fiche de cette app.
export async function showFiche(frame, id) {
  const current = await frame.locator('.fp-page').count() ? await frame.locator('.fp-page').getAttribute('data-app') : null;
  if (current === id) return;
  if (current) await backToGrid(frame);
  await frame.locator(`[data-fk="name:${id}"]`).click();
  await frame.locator(`.fp-page[data-app="${id}"]`).waitFor();
}

// La fiche qui porte la ligne `key` (`ext:<app>/<extension>`, `mode:<app>/<extension>/<mode>`, `native:<app>/…`, `nativeall:<app>/…`) ; rend le locator de la ligne.
export async function showRow(frame, key) {
  await showFiche(frame, key.slice(key.indexOf(':') + 1).split('/')[0]);
  return frame.locator(`[data-fk="${key}"]`);
}

export async function backToGrid(frame) {
  if (!await frame.locator('.fp-page').count()) return;
  await frame.locator('[data-fk="back"]').click();
  await frame.locator('.ap-grid').waitFor();
}

// L'extension `key` (`ext:<app>/<extension>`) est ajoutée ? Son bouton dit « Retirer » : il propose `data-on="false"`.
export async function extensionOn(frame, key) {
  return (await (await showRow(frame, key)).getAttribute('data-on')) === 'false';
}

// Ajoute (`on` vrai) ou retire l'extension `key` sur la fiche de son app, à la vraie souris, si elle n'est pas déjà dans cet état.
export async function setExtension(frame, key, on) {
  const button = await showRow(frame, key);
  if ((await button.getAttribute('data-on')) === String(on)) await button.click();
}

// Choisit le mode `key` (`mode:<app>/<extension>/<mode>`, `native:…`) à la vraie souris : le clic va sur le texte du segment (le rond est celui de la carte).
export async function chooseMode(frame, key) {
  await (await showRow(frame, key)).locator('xpath=ancestor::label').click();
}

// Ferme la fenêtre « Apps et extensions » au clavier : Échap revient de la fiche à la mosaïque, un second Échap ferme (jamais plus de trois essais), puis on attend qu'elle ait disparu.
export async function closeModules(page, frame) {
  for (let i = 0; i < 3 && await frame.locator('.mod').count(); i++) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(150);
  }
  await frame.locator('.mod').waitFor({ state: 'hidden' });
}

// Retire l'app sur sa fiche (« Retirer ») puis revient à la mosaïque.
export async function removeApp(frame, id) {
  await showFiche(frame, id);
  await frame.locator(`[data-fk="remove:${id}"]`).click();
  await backToGrid(frame);
}

// Publipostage+ a démarré quand il l'écrit dans sa trace de démarrage (« démarrage : widget prêt », `PerfTrace`) ou quand son coin d'état dit quelque chose. Le coin d'état seul ne suffit plus : il est
// vide pour un modèle jamais enregistré (« Nouveau » dans GFS, depuis `status.savedAt`, js/i18n-texts-status.js). Avant, l'app peut poser sa question « Créer les tables du widget dans ce document ? » : le
// document du labo n'a pas les deux tables qu'elle veut en plus des siennes (`Publipostage_TableLinks` et la sonde qui lui dit qui est la personne, `Publipostage_UserProbe`), et tant que la question
// est à l'écran elle ne démarre pas. Le labo répond comme une personne qui accepte (« Créer les tables ») ; rien d'autre n'est écrit que ces deux tables, que l'app garde cachées. Le document doit porter les
// tables du widget sous leurs noms anglais (`seedFiles(frame, { english: true })`) : sous leur nom d'avant (le défaut de `seed.mjs`), l'app en crée d'autres à côté et pose « Deux tables pour les mêmes données ».
export async function waitAppStarted(app, { timeout = 30000 } = {}) {
  const create = app.getByRole('button', { name: /^(Créer les tables|Create the tables)/ }).first();
  const started = () => app.evaluate(() => {
    const e = document.getElementById('status-msg');
    return Boolean(e && e.textContent) || (typeof PerfTrace !== 'undefined' && PerfTrace.events().some(entry => entry.kind === 'mark' && entry.label === 'démarrage : widget prêt'));
  }).catch(() => false);
  for (const end = Date.now() + timeout; Date.now() < end; await new Promise(resolve => setTimeout(resolve, 200))) {
    if (await started()) return;
    if (await create.isVisible().catch(() => false)) await create.click().catch(() => {});
  }
  throw new Error('Publipostage+ : il n\'a pas fini de démarrer (ni « Widget prêt », ni phrase dans son coin d\'état)');
}

// Après un rechargement, GFS rouvre l'app ou le dossier où l'onglet était : le souvenir est dans le `sessionStorage` de l'onglet (`gfs.rouvrir.<document>.<table>`, `js/broker/resume.js`, contrats 5.2 point 3) et passe
// avant le réglage de la vue, qui ne vaut que pour un onglet neuf. Un essai qui veut « GFS repart comme dans un onglet neuf » (l'explorateur à la racine, ou l'arrivée que règle la vue) vide ce souvenir avant de recharger.
export const forgetTabMemory = frame => frame.evaluate(() => Object.keys(sessionStorage).filter(key => key.startsWith('gfs.rouvrir.')).forEach(key => sessionStorage.removeItem(key)));

// Un menu court range ce qui sert moins souvent sous une ligne (23/12, contrats 6.4 point 58) : « Plus » au menu d'une ligne (`more`), « Autres types » (`modules`) et « Annuaire, guide,
// répertoire » (`annuaire`) dans « Nouveau ». Ouvre cette ligne, reconnue à son icône ; ses articles sont alors dans la page avec les autres. Ne fait rien quand les articles ne sont pas rangés
// (deux lignes ou moins restent dans le menu).
export async function openLine(frame, glyph) {
  const line = frame.locator('.menu:not(.menu-sub) .menu-item[aria-haspopup="menu"]', { has: frame.locator(`use[href="#i-${glyph}"]`) });
  await frame.locator('.menu .menu-item').first().waitFor();
  if (!(await line.count())) return;
  await line.first().click();
  await frame.locator('.menu-sub').waitFor();
}

// Ferme le menu et son sous-menu (Échap ferme l'un, puis l'autre), quel que soit ce qui est ouvert.
export async function closeMenus(page, frame) {
  for (let i = 0; i < 3 && await frame.locator('.menu').count(); i += 1) {
    await page.keyboard.press('Escape');
    await page.waitForTimeout(120);
  }
  await frame.locator('.menu').first().waitFor({ state: 'detached' });
}

// La fenêtre courte qui crée un annuaire, un guide ou un répertoire (js/annuaire/create-window.js ; contrats 6.4, point 61).
export const SHORT = '.mod.an-new';

// « Nouvel annuaire » rempli à la souris et au clavier : le nom, puis la table des personnes (dont GFS reconnaît les colonnes ; sans `table`, celle qu'il propose). Reste à cliquer « Créer
// l'annuaire » (`wz-create`), qui est l'accord : aucune autre question ne suit.
export async function fillShort(frame, name, table = '') {
  const page = frame.page();
  await frame.locator(`${SHORT} [data-fk="wz-name"]`).click();
  await page.keyboard.press('Control+a');
  await page.keyboard.type(name);
  if (!table) return;
  await frame.locator(`${SHORT} [data-fk="wz-table"]`).click();
  await frame.locator(`[data-fk="pick-${table}"]`).first().click();
  await frame.locator('.mod.pk').waitFor({ state: 'detached' });
}

// « Réglage avancé… » : le réglage complet, avec le nom et la table déjà choisis. Rend sa fenêtre. `table` : `new:` pour partir d'un réglage sans table.
export async function openAdvanced(frame, table = '') {
  if (table) {
    await frame.locator(`${SHORT} [data-fk="wz-table"]`).click();
    await frame.locator(`[data-fk="pick-${table}"]`).first().click();
    await frame.locator('.mod.pk').waitFor({ state: 'detached' });
  }
  await frame.locator(`${SHORT} [data-fk="wz-advanced"]`).click();
  const setup = frame.locator('.mod.an-set:not(.an-new)');
  await setup.waitFor({ state: 'visible' });
  return setup;
}
