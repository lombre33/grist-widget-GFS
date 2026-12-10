// Le montage des boutons « jamais d'impasse » (contrats 5.4, points 23 à 27, js/broker/redirections.js) : ce que le contrôleur prête à `Redirections`, sorti du
// contrôleur pour qu'il reste sous les 600 lignes de code de l'outil d'audit. Avec la réouverture d'une app, que la table de travail partage.

import { Redirections } from '../broker/redirections.js';
import { reopeningFor } from '../files/import-file.js';
import { originOf } from '../files/shortcuts.js';
import { openLanguageWindow } from './language-window.js';

// Le cadre de l'app `id` est refait : l'app ouverte part, la même revient. L'app qui déclare `ouverture.rechargement` retrouve le document qu'elle montrait
// (contrats 5.2, point 3) ; les autres reçoivent ce que `c.opening` valait à leur première ouverture.
export function reopenApp(c, id) {
  c.closeSession();
  c.activate(id, reopeningFor(c.opening, c.manifestOf(id)));
}

export function buildRedirections(c) {
  return new Redirections({
    session: () => c.session, fullAccess: () => c.fullAccess, t: c.t, notice: text => c.notice(text), appById: id => c.appById(id), appName: c.appName,
    lockOf: c.lockOf, unlock: lock => c.unlock(lock), openTheme: () => c.openTheme(), openModules: () => c.openModules(), openApp: id => c.openApp(id),
    openLanguage: () => openLanguageWindow({ container: c.$('stage'), inertTargets: c.inertTargets, t: () => c.t, choose: choice => c.chooseLanguage(choice),
      language: () => ({ choice: c.language.choice, grist: c.language.grist }) }),
    showExplorer: () => c.showExplorer(), refreshFiles: () => c.refreshFiles(), files: () => c.explorer.files,
    showFile: file => c.explorer.goTo(originOf(file), file.key), leaveToReload: () => c.openings.leaveToReload(), reopen: id => reopenApp(c, id),
  });
}
