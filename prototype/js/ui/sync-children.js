// Mettre à jour les enfants d'un nœud sans retirer ceux qui restent. `replaceChildren` détache tous les enfants puis les remet : un `iframe` (ou ce qui en
// contient un) y est détruit et recharge sa page. Ici seuls les enfants qui ne figurent plus dans `nodes` sont retirés, les nouveaux sont insérés à leur place,
// et un enfant déjà bien placé n'est pas touché : le cadre de la carte (js/annuaire/annuaire-geo-map.js) garde sa page, son agrandissement et ses tuiles quand
// le volet se redessine.

export function syncChildren(parent, nodes) {
  const wanted = new Set(nodes);
  for (const child of [...parent.childNodes]) if (!wanted.has(child)) child.remove();
  nodes.forEach((node, i) => {
    const at = parent.childNodes[i];
    if (at !== node) parent.insertBefore(node, at || null);
  });
}
