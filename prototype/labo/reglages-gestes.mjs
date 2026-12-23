// Le menu « Réglages » de l'explorateur, à la vraie souris, pour les essais du labo que se partagent run-langue.mjs, run-theme.mjs (par theme-gestes.mjs), run-liste.mjs, run-ouvrir-form.mjs et
// run-langue-publipostage.mjs. Depuis le 04/11 (le porteur : « ok pour la capture 1 ») la langue, le thème, la position de la barre et « À propos » sont ses lignes (et, depuis le 12/11, « Réglages avancés », un sous-menu où est « Bouton LanguageTool ») : les boutons « Langue » et
// « Thème » de la ligne du titre n'existent plus. Les lignes se désignent par leur rang, pas par leur texte, qui change avec la langue. `target` est le cadre de GFS (ou une autre section de GFS).

// Les rangs des lignes du menu (26/11 : « Gérer les partages… », « Index des noms… » et « Sécurité… » s’y sont ajoutées, les rangs d'avant étaient périmés ; 23/12 : « Adresses à autoriser… » après « Sécurité… »).
export const ROW = Object.freeze({ language: 0, theme: 1, manage: 2, index: 3, security: 4, addresses: 5, advanced: 6, place: 7, about: 8 });

// Le bouton « Réglages » : le bouton à menu de la ligne du titre qui n'est pas la cloche Notifications.
export const settingsButton = target => target.locator('.ex-rail .tb:not(.tb-bell)[aria-haspopup="menu"]');

// Le bouton « Réglages » de la barre posée sur une app (23/12 : le dernier bouton de la barre ouvre le même menu que celui de l'explorateur).
export const dockSettingsButton = target => target.locator('#floater-settings');

// Les lignes du menu « Réglages » (pas celles d'un sous-menu) et celles du sous-menu ouvert.
export const settingsRows = target => target.locator('.menu:not(.menu-sub) .menu-item');
export const subRows = target => target.locator('.menu-sub .menu-item');

export async function openSettings(target) {
  await settingsButton(target).click();
  await target.locator('.menu:not(.menu-sub)').waitFor();
}

// Ouvre le menu et clique sa ligne `row` (ROW).
export async function clickSettingsRow(target, row) {
  await openSettings(target);
  await settingsRows(target).nth(row).click();
}

// Les rangs des quatre bords dans le sous-menu « Position de la barre ».
export const EDGE_ROWS = Object.freeze({ gauche: 0, haut: 1, droite: 2, bas: 3 });

// Le sous-menu « Position de la barre » ouvert depuis une app : « Réglages » dans la barre, puis sa ligne (le bouton de position a quitté la barre le 23/12).
export async function openBarPlaceMenu(target) {
  await dockSettingsButton(target).click();
  await target.locator('.menu:not(.menu-sub)').waitFor();
  await settingsRows(target).nth(ROW.place).click();
  await target.locator('.menu-sub').waitFor();
}

// Choisit le bord de la barre comme la personne, depuis une app, à la vraie souris.
export async function chooseBarEdge(target, edge) {
  await openBarPlaceMenu(target);
  await subRows(target).nth(EDGE_ROWS[edge]).click();
}

// Le sous-menu « Réglages avancés » ouvert, à côté de sa ligne : « Bouton LanguageTool » (le porteur, 12/11 : trop niche pour le niveau des autres réglages) et « Rouvrir au rechargement » (27/11).
export async function openAdvancedMenu(target) {
  await clickSettingsRow(target, ROW.advanced);
  await target.locator('.menu-sub').waitFor();
}

// La fenêtre « Thème », par sa ligne « Thème… » (l'explorateur doit être ouvert).
export async function openThemeWindow(target) {
  await clickSettingsRow(target, ROW.theme);
  await target.locator('.th-win').waitFor();
}

// Le sous-menu « Langue » ouvert, à côté de sa ligne : « Comme Grist », un séparateur, Français, English.
export async function openLanguageMenu(target) {
  await clickSettingsRow(target, ROW.language);
  await target.locator('.menu-sub').waitFor();
}

// Choisit une langue : `name` est le texte exact de l'article (« Français », « English »), ou `null` pour « Comme Grist ».
export async function chooseLanguage(target, name = null) {
  await openLanguageMenu(target);
  const rows = subRows(target);
  await (name === null ? rows.first() : rows.filter({ hasText: new RegExp(`^${name}$`) })).click();
}
