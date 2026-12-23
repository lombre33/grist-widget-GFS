// La porte des scripts Python enregistrés (console, lot 3 du 23/12) : le double-clic sur un script de l'explorateur et « Nouveau > Script Python » arrivent
// ici. Un script est un fichier que la console de GFS montre, aucune app : le module (js/console/) ne se charge qu'au premier clic, comme la console. Le
// contrôleur (`c`) garde le contrôle monté (`c.consoleTool`, le même que celui du bouton de la barre) pour que la langue le suive.

import { reportLoadFailure } from './lazy-failure.js';

async function control(c) {
  if (!c.consoleTool) {
    const { createConsole } = await import('../console/console-control.js');
    c.consoleTool ??= createConsole(c);
  }
  return c.consoleTool;
}

// Ouvre le script de la ligne `row` dans la console ; un module qui ne se charge pas se dit à la personne, sans rien casser.
export async function openScript(c, row) {
  try {
    await (await control(c)).openScript(row);
  } catch (error) {
    console.error('GFS : le script ne s\'ouvre pas', error);
    await reportLoadFailure(c, error, 'cs.loadFailed');
  }
}

// « Nouveau > Script Python » : un fichier vide, nommé, que la console montre ; même porte que l'ouverture.
export async function newScript(c) {
  try {
    await (await control(c)).newScript();
  } catch (error) {
    console.error('GFS : le script ne se crée pas', error);
    await reportLoadFailure(c, error, 'cs.loadFailed');
  }
}
