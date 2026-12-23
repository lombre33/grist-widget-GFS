// Les scripts Python enregistrés, vus comme des fichiers de l'explorateur (console, lot 3 du 23/12 : « les gens puissent aussi créer un script, uniquement en
// interaction à la donnée, pour faire du traitement automatisé »). Ils vivent dans la table `GFS_Scripts` que GFS crée avec l'accord de la personne
// (js/console/script-store.js) : une ligne par script, son texte dans une colonne de texte. Ce module est tout ce que le reste de GFS en sait, sans charger la
// console (qui ne se charge qu'au premier clic) : le manifeste « intégré » qui les fait lister par l'explorateur comme les fichiers d'une app, la clé du script
// dans l'explorateur et le rangement, et les noms. Du code sans effet de bord.

export const SCRIPTS_APP = 'gfs-scripts';
export const SCRIPTS_TABLE = 'GFS_Scripts';
export const SCRIPT_TYPE = 'script';
export const SCRIPT_EXTENSION = '.py';
// Les colonnes de la table à sa création : le nom, le texte, la date, et l'auteur que Grist écrit lui-même à la création de la ligne (`GFS_Author`, une formule
// déclenchée sur `user.Email`, comme pour les PDF de GFS : js/files/gfs-files.js, `stampColumn`). Un script a donc son auteur dès le premier enregistrement,
// avant même que le partage existe ; le partage (js/sharing/sharing-model.js, `SCRIPTS_TARGET`) pose ensuite ses colonnes d'aide sans la changer. Une table
// d'avant (créée le 23/12 sans cette colonne) la reçoit avec le partage.
export const SCRIPT_AUTHOR = 'GFS_Author';
export const SCRIPT_COLUMNS = Object.freeze([Object.freeze({ id: 'Name', type: 'Text' }), Object.freeze({ id: 'Code', type: 'Text' }),
  Object.freeze({ id: 'Date', type: 'DateTime:UTC' }),
  Object.freeze({ id: SCRIPT_AUTHOR, type: 'Text', isFormula: false, formula: 'user.Email', recalcWhen: 0, recalcDeps: null })]);
// Le plus long script qu'on garde : au-delà, la ligne du document devient lourde à chaque lecture de la table.
export const SCRIPT_MAX = 200000;

const bilingual = (fr, en) => Object.freeze({ fr, en });

// Le manifeste de ces fichiers, de la forme de celui d'une app (contrats 2.4, 2.7) : le fichier est la ligne du script (son numéro, `id`, en est
// l'identifiant), son nom est la colonne `Name`, sa date celle de son dernier enregistrement ; l'auteur est celui que Grist écrit quand le partage a étendu la
// table. Sans
// `couleur` : un script n'a pas de famille de couleur (l'icône et le mot « Script Python » vont ensemble). `integre` : il est dans le code de GFS, hors du
// catalogue des apps.
export const SCRIPTS_MANIFEST = Object.freeze({
  id: SCRIPTS_APP,
  nom: bilingual('Script Python', 'Python script'),
  integre: true,
  fichiers: Object.freeze([Object.freeze({
    table: SCRIPTS_TABLE,
    colonnes: Object.freeze({ id: 'id', nom: 'Name', date: 'Date', par: SCRIPT_AUTHOR }),
    typeParDefaut: SCRIPT_TYPE,
    types: Object.freeze([Object.freeze({ valeur: SCRIPT_TYPE, nom: bilingual('Script Python', 'Python script'), icone: 'terminal' })]),
    // un script est une ligne : la corbeille la garde et la remet, la copie en ajoute une (js/files/app-files.js ; contrats 2.4, 6.7)
    suppression: Object.freeze({ ligne: true }),
    copie: Object.freeze({ ligne: true }),
  })]),
});

// La forme que la lecture des fichiers attend pour une app installée (`{ manifest }`, js/explorer/explorer-data.js).
export const SCRIPTS_ENTRY = Object.freeze({ manifest: SCRIPTS_MANIFEST });

// La clé d'un script dans l'explorateur, le rangement et le partage : `gfs-scripts:<numéro de ligne>`.
export const scriptKey = row => `${SCRIPTS_APP}:${row}`;

const sameName = (a, b) => String(a ?? '').trim().toLowerCase() === String(b ?? '').trim().toLowerCase();

// Le nom d'un nouveau script : « Script », puis « Script (2) », (3)… au premier numéro libre parmi les noms `taken` (casse et blancs autour ignorés).
export function freeScriptName(base, taken) {
  const stem = String(base || 'Script').trim() || 'Script';
  if (!taken.some(name => sameName(name, stem))) return stem;
  for (let n = 2; ; n++) {
    const candidate = `${stem} (${n})`;
    if (!taken.some(name => sameName(name, candidate))) return candidate;
  }
}

// Le nom d'un script tel que la personne le tape : sans blancs autour, sans « .py » (l'icône et le type disent déjà ce que c'est) ; vide quand il ne reste
// rien.
export function cleanScriptName(text) {
  const name = String(text ?? '').trim();
  return name.toLowerCase().endsWith(SCRIPT_EXTENSION) ? name.slice(0, -SCRIPT_EXTENSION.length).trim() : name;
}
