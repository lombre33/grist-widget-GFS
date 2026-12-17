// Les repères de la fenêtre « Thème » de GFS que les essais du labo partagent (run-theme.mjs, run-ambiance-kit.mjs), pour la vraie souris. `frame()` rend le cadre de GFS du moment : il change à chaque
// rechargement de la page.
import { openThemeWindow, settingsButton } from './reglages-gestes.mjs';

export function themeGestures(frame) {
  const gestures = {
    // Depuis le 04/11 la fenêtre s'ouvre par la ligne « Thème… » du menu « Réglages » : `button` est ce bouton « Réglages ».
    button: () => settingsButton(frame()),
    tile: id => frame().locator('.amb', { has: frame().locator(`input[value="${id}"]`) }),
    pickButton: () => frame().locator('.th-win [data-fk="col:pick"]'),
    resetButton: () => frame().locator('.th-win [data-fk="reset"]'),
    // L'explorateur doit être ouvert : le bouton « Réglages » y est.
    open: () => openThemeWindow(frame()),
    close: async () => { await frame().locator('.th-win [data-fk="close"]').click(); await frame().locator('.th-win').waitFor({ state: 'detached' }); },
  };
  return gestures;
}

// Le choix d'ambiance de la personne est écrit dans le document un instant après le geste (`GFS_Filing`, ligne `gfs-choix` / `gfs`, contrats 5.2 point 10) : un essai qui recharge GFS
// pour voir ce que le choix devient attend que la ligne dise l'ambiance (4 s au plus). Rend `true` quand elle la dit.
export async function waitChoiceKept(frame, email, theme, timeout = 4000) {
  const end = Date.now() + timeout;
  while (Date.now() < end) {
    const said = await frame().evaluate(async ([who, id]) => {
      const tables = await grist.docApi.listTables();
      if (!tables.includes('GFS_Filing')) return false;
      const data = await grist.docApi.fetchTable('GFS_Filing');
      const at = data.id.findIndex((row, i) => data.User[i] === who && data.App[i] === 'gfs-choix' && data.File[i] === 'gfs');
      return at >= 0 && JSON.parse(data.Value[at]).theme === id;
    }, [email, theme]).catch(() => false);
    if (said) return true;
    await new Promise(done => setTimeout(done, 150));
  }
  return false;
}
