// Les gestes communs des essais du formulaire « Nouveau groupe » (run-groupes-poste-ui.mjs, run-groupes-organigramme.mjs) : ouvrir l'annuaire, suivre un rechargement de Grist,
// mesurer un élément dans le cadre de GFS (700 × 400). Ils tournent dans un VRAI Grist (`bash vrai-serveur.sh`).
import { gfsFrame } from './lab-droits.mjs';
import { rowsOf } from './lab-rest.mjs';

export const norm = text => text.replace(/\s+/g, ' ');
export const mineOf = async run => ((await rowsOf(run, '_grist_ACLRules')) || []).filter(rule => String(rule.memo || '').startsWith('GFS : Annuaire'));

// Ouvre la fenêtre de l'annuaire (le bouton du titre de l'explorateur).
export async function openAnnuaire(frame, page) {
  await frame.locator('.ex-rail button', { has: frame.locator('use[href="#i-annuaire"]') }).click();
  await frame.locator('.mod.an').waitFor({ state: 'visible' });
  await frame.locator('.an-person').first().waitFor({ timeout: 25000 });
  await page.waitForTimeout(400);
}

// Un geste qui fait recharger la page à Grist : le cadre de GFS se détache, un autre se rouvre.
export async function reloaded(run, frame, selector) {
  for (let i = 0; i < 240 && !frame.isDetached(); i++) await run.page.waitForTimeout(250);
  const next = await gfsFrame(run.page, { keep: true });
  await next.locator(selector).waitFor({ state: 'visible', timeout: 40000 });
  return next;
}

// Le bas d'un élément dans le cadre de GFS (700 × 400) : `boundingBox` de Playwright compte depuis la page de Grist, pas depuis le cadre.
export const bottomIn = (frame, selector) => frame.locator(selector).evaluate(node => ({ bottom: Math.round(node.getBoundingClientRect().bottom), height: window.innerHeight }));
// Une liste flottante tient dans le cadre (rien ne sort de côté ni par le bas).
export const popupFits = (frame, selector) => frame.locator(selector).evaluate(node => {
  const box = node.getBoundingClientRect();
  return box.left >= 0 && box.top >= 0 && box.right <= window.innerWidth && box.bottom <= window.innerHeight;
});
