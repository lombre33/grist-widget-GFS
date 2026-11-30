// Un module chargé au geste (l'annuaire, le guide : js/shell/annuaire-entry.js, guide-entry.js) qui ne se charge pas (30/11, retour du porteur : « l'annuaire
// ne s'ouvre pas », console « Loading module from …/annuaire-setup-table.js was blocked because of a disallowed MIME type (text/html) »). C'est le défaut du
// 27/11 (faits vérifiés 194, contrats 1.5) : le CDN de GitHub Pages garde un 404 par chemin, et le navigateur peut retenir l'échec d'un module pour toute la
// page (Firefox) ; relu ou non, le fichier reste refusé tant que le CDN garde sa réponse : un second clic, ou « réessayez », échoue pareil. La garde de
// démarrage (js/shell/boot-guard.js) ne couvre que les modules que la page charge à l'ouverture, pas ceux-ci : ils ne sont dans aucun préchargement, exprès
// (GFS ne paie pas l'annuaire avant le premier clic). Ce que fait ce module : reconnaître un échec de chargement (et non une erreur du code de l'annuaire),
// puis proposer à la personne de recharger GFS sous une adresse neuve, celle que la garde sait reprendre (`prototype//index.html`, que le CDN n'a jamais vue).
// Pas de rechargement tout seul : une app ouverte dans GFS perdrait ce qui n'est pas enregistré.

// Les phrases de chaque navigateur : Firefox « error loading dynamically imported module: <adresse> », Chrome « Failed to fetch dynamically imported
// module: <adresse> », Safari « Importing a module script failed. ».
const LOAD_FAILURE = /dynamically imported module|importing a module script failed/i;

// Vrai pour un module qui ne se lit pas (réponse refusée, hôte injoignable) ou qui ne s'accorde pas avec ses voisins (une page d'hier avec un fichier
// d'aujourd'hui : « does not provide an export named… », une SyntaxError) : dans les deux cas recharger la page est le remède. Une autre erreur est celle d'un
// code qui tourne : elle n'est pas notre affaire.
export function isLoadFailure(error) {
  return error instanceof SyntaxError || (error instanceof TypeError && LOAD_FAILURE.test(String(error.message)));
}

// Recharge GFS à une adresse neuve : la garde le fait quand elle est là (elle lit d'abord la page de rechange), sinon la page est relue telle quelle.
export function reloadGfs(win = window) {
  const guard = win.GFSBootGuard;
  if (guard && typeof guard.reload === 'function') return guard.reload();
  return win.location.reload();
}

// Dit la panne à la personne. `c` est le contrôleur ; `sentenceKey` la phrase de la porte quand l'erreur n'est pas un échec de chargement. Rend vrai quand GFS
// se recharge.
export async function reportLoadFailure(c, error, sentenceKey, reload = reloadGfs) {
  if (!isLoadFailure(error)) {
    c.notice(c.t(sentenceKey));
    return false;
  }
  const again = await c.ask({ title: c.t('lazy.title'), message: c.t('lazy.text'), confirmLabel: c.t('lazy.reload'), cancelLabel: c.t('lazy.later') });
  if (again) reload();
  return again;
}
