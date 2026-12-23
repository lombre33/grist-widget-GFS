// Ce que le contrôleur fait de la fenêtre « Adresses à autoriser » (réglages) : lit le serveur Grist du document (l'adresse du jeton de la session ; une
// lecture qui échoue laisse la ligne de côté, la fenêtre s'ouvre quand même) et ouvre la fenêtre (js/apps/addresses-window.js). Rien ne s'écrit.

import { openAddresses } from './addresses-window.js';

// c : le contrôleur (js/controller.js) : `$`, `t`, `transfer.baseUrl()`, `inertTargets`. `origin` : l'adresse de la page (GFS et ses apps en ligne sont servis
//   de là).
export async function openAddressesFor(c, { origin = globalThis.location && globalThis.location.origin } = {}) {
  let gristBase = null;
  try { gristBase = await c.transfer.baseUrl(); } catch { gristBase = null; }
  return openAddresses({ container: c.$('stage'), t: c.t, inertTargets: c.inertTargets, origin, gristBase });
}
