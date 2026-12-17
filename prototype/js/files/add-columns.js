// Ajouter une colonne qui manque, sans en laisser une seconde quand une autre page l'a ajoutée au même instant (audit du 15/12, suite ; fait 335). Deux pages
// de GFS sur le même document lisent les colonnes, trouvent la même colonne absente, puis envoient chacune `AddColumn` : Grist ne refuse pas la seconde, il la
// crée sous un nom libre (`Accepted2`, mesuré dans un vrai Grist, labo/run-colonnes-deux-pages.mjs) et rend ce nom dans `retValues`. La colonne en trop est
// vide et les écritures suivantes vont à la bonne, mais elle reste : on juge ce que Grist rend (comme le contrôle des noms de tables, fait 321), jamais un nom
// deviné. Si le nom rendu est celui demandé suivi de chiffres, la colonne existait déjà : celle que CET appel vient de créer est retirée, par le nom que Grist
// lui a donné, dans le même geste. Un autre nom rendu (Grist a corrigé un identifiant invalide) n'est pas un doublon : rien n'est retiré.

const escaped = text => String(text).replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

// Le nom rendu pour une colonne demandée est-il le même nom, rendu libre par Grist (« Accepted » devenu « Accepted2 ») ?
export const renamedForConflict = (asked, given) =>
  typeof given === 'string' && given.toLowerCase() !== String(asked).toLowerCase() && new RegExp(`^${escaped(asked)}[0-9]+$`, 'i').test(given);

// `doc` : `{ applyUserActions }` (l'interface brute de Grist) ; `actions` : le lot. Applique le lot comme avant, rend sa réponse, puis retire les colonnes que
// Grist a dû renommer. Un retrait refusé ne lève rien : la colonne en trop reste comme avant, et la phrase du journal le dit.
export async function applyAddingColumns(doc, actions) {
  const result = await doc.applyUserActions(actions);
  const values = result && Array.isArray(result.retValues) ? result.retValues : [];
  const strays = [];
  actions.forEach((action, i) => {
    const given = values[i] && values[i].colId;
    if (action[0] === 'AddColumn' && renamedForConflict(action[2], given)) strays.push(['RemoveColumn', action[1], given]);
  });
  if (strays.length) {
    try { await doc.applyUserActions(strays); } catch (error) {
      console.warn(`GFS : la colonne en double ${strays.map(action => action[2]).join(', ')} n'a pas pu être retirée`, error); }
  }
  return result;
}
