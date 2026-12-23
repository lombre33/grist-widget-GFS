// La porte de la console (demande du porteur du 23/12) : le bouton de la barre l'ouvre ici. Le module (js/console/) ne se charge qu'au premier clic : GFS ne
// paie ni son code ni sa lecture tant que la personne n'ouvre pas la console. Le contrôleur (`c`) garde le contrôle monté (`c.consoleTool`) pour que la langue
// le suive.

import { reportLoadFailure } from './lazy-failure.js';

async function control(c) {
  if (!c.consoleTool) {
    const { createConsole } = await import('../console/console-control.js');
    c.consoleTool ??= createConsole(c);
  }
  return c.consoleTool;
}

// Ouvre la console ; un module qui ne se charge pas (le réseau, un fichier absent) se dit à la personne, sans rien casser.
export async function openConsole(c) {
  try {
    await (await control(c)).open();
  } catch (error) {
    console.error('GFS : la console ne s\'ouvre pas', error);
    await reportLoadFailure(c, error, 'cs.loadFailed');
  }
}
