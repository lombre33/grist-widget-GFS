// La fenêtre « Thème » du contrôleur, montée à la première ouverture (js/theme/theme-window.js). La promesse rendue se tient jusqu'à la fermeture de la
// fenêtre : l'appel `reglages` d'une app attend que la personne ait fini (contrats 5.4, point 23) ; la ligne « Thème » du menu « Réglages » l'ignore.
// c : le contrôleur (`$`, `i18n`, `locale`, `theme`, `themeSync`, `themeHost`, `inertTargets`, `themeWindow`).

import { ThemeWindow } from './theme-window.js';

const waiting = new WeakMap(); // la liste de ceux qui attendent la fermeture, par contrôleur

export function openThemeWindow(c) {
  if (!waiting.has(c)) waiting.set(c, []);
  const waiters = waiting.get(c);
  if (!c.themeWindow) {
    c.themeWindow = new ThemeWindow({
      container: c.$('stage'), i18n: c.i18n, locale: c.locale, setting: c.theme, sync: c.themeSync, mode: () => c.themeHost.mode, inertTargets: c.inertTargets,
      onClose: () => waiters.splice(0).forEach(resolve => resolve()),
    });
    c.themeHost.onMode(() => c.themeWindow.refresh());
    c.themeHost.onGrist(() => c.themeWindow.refresh());
  }
  const closed = new Promise(resolve => waiters.push(resolve));
  c.themeWindow.open();
  return closed;
}
