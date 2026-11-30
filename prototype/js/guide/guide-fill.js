// Remplit un nœud de ses enfants en laissant de côté ceux qui n'existent pas : `replaceChildren(null)` écrit le mot « null » dans la page (retour du porteur,
// 30/11 : des « null » entre les champs de « Modifier la démarche »). Toutes les fenêtres du guide passent par ici.
export const fill = (node, ...kids) => node.replaceChildren(...kids.flat().filter(kid => kid !== null && kid !== undefined && kid !== false));
