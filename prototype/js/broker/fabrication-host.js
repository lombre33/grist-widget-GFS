// Ce que la fabrication d'un fichier pour une autre app demande au contrôleur (js/broker/fabrication.js ; contrats 5.4, point 20), rassemblé ici pour que
// js/controller.js reste sous les seuils de l'outil d'audit. `c` : le contrôleur ; `told` : ce que GFS a dit aux apps (js/broker/app-context.js).

import { AppSession } from './session.js';
import { storageHandlers } from './app-storage.js';
import { quietState } from './fabrication.js';

export function fabricationHost(c, told) {
  return {
    session: () => c.session, appById: id => c.appById(id), appName: c.appName, appTableRole: c.appTableRole, t: c.t, say: text => c.status.say(text),
      ask: opts => c.ask(opts),
    lockOf: c.lockOf, unlock: lock => c.unlock(lock), router: c.router,
    // Le second cadre : la session de toute app, avec ce qui la rend invisible et muette : l'état de Grist sans abonnement, pas de table de travail, ni de
    // publication, ni de réglages de vue à écrire ; ses tables créées passent par la fenêtre de GFS (`agreeTables`).
    openService: (app, parts) => new AppSession({ ...c.sessionContext(app, { state: quietState(c.state), port: c.port }), ...parts,
      authorize: undefined, viewOptions: undefined }),
    contextFor: session => told.contextFor(session),
    storage: session => storageHandlers(c.appStorage, session.id, console.warn, c.storageSync),
  };
}
