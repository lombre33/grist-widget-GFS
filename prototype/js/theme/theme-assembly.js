// Le montage du thème de GFS : ses couches (js/theme/theme-layers.js), le réglage, la page qui le porte et la lecture dans le document
// (js/theme/theme-sync.js). Ces deux fonctions sortent du contrôleur (js/controller.js), qui est tout près des seuils de l'outil d'audit.

import { ThemeSetting } from './theme.js';
import { ThemeLayers } from './theme-layers.js';
import { ThemeHost } from './theme-apply.js';
import { ThemeSync } from './theme-sync.js';

// Le thème qui se pose tout de suite : celui de la personne, sinon celui du document, sinon l'aspect d'origine. `onMessage` dit à l'app ouverte (`ambiance`).
export function createTheme(win, onMessage) {
  const layers = new ThemeLayers();
  const setting = new ThemeSetting({ ...layers.stores(), layers });
  const host = new ThemeHost({ win, setting, onMessage });
  host.start();
  return { layers, setting, host };
}

// Sa lecture dans le document (le thème du document, les choix de la personne), au démarrage : le contrôleur donne ce que la lecture demande.
export function createThemeSync(c) {
  return new ThemeSync({ layers: c.themeLayers, rangement: c.rangement, storage: c.appStorage, sync: () => c.storageSync, canRead: () => c.fullAccess,
    canWrite: () => !c.writeBlock(), isOwner: () => c.transfer.isOwner() });
}
