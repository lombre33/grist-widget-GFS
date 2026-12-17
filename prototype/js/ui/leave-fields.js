// Ce que la personne a changé dans les champs d'une fenêtre : le `dirty` de `leaveGuard` (js/ui/leave-guard.js) pour une fenêtre dont la saisie est faite
// de champs (texte, nombre, date, zone de texte, liste, case). `fieldsChanged(root)` se pose une fois la fenêtre bâtie ; elle se souvient de ce que chaque
// champ valait à l'ouverture (un champ ajouté plus tard : à son premier clic, ou vide quand on le remplit sans l'avoir touché) et dit vrai tant qu'un champ
// vaut autre chose. Un champ retiré de la page par un redessin garde son dernier état : une saisie ne s'oublie pas parce que la fenêtre s'est redessinée.
// Les recherches ne comptent pas (rien d'enregistré), ni les boutons, ni les fichiers.
const SKIP = new Set(['search', 'file', 'hidden', 'button', 'submit', 'reset', 'color', 'range', 'image']);
const watched = node => node && (node.tagName === 'TEXTAREA' || node.tagName === 'SELECT' || (node.tagName === 'INPUT' && !SKIP.has(node.type)));
const valueOf = node => (node.type === 'checkbox' || node.type === 'radio' ? String(node.checked) : node.value);

export function fieldsChanged(root) {
  const start = new Map();
  const moved = new Set();
  const note = (node, initial) => { if (watched(node) && !start.has(node)) start.set(node, initial); };
  for (const node of root.querySelectorAll('input, textarea, select')) note(node, valueOf(node));
  root.addEventListener('focusin', event => note(event.target, valueOf(event.target)), true);
  const typed = event => {
    const node = event.target;
    if (!watched(node)) return;
    note(node, '');
    if (valueOf(node) === start.get(node)) moved.delete(node); else moved.add(node);
  };
  root.addEventListener('input', typed, true);
  root.addEventListener('change', typed, true);
  return () => [...start].some(([node, initial]) => (node.isConnected ? valueOf(node) !== initial : moved.has(node)));
}
