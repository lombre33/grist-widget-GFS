// Le geste « dans un nouvel onglet du navigateur » (demande du porteur, 04/12) : un clic molette (`auxclick`, bouton 1) ou un clic avec Ctrl (⌘ sur Mac), comme
// sur un lien. Ctrl+Entrée sur un article de menu donne un `click` qui porte aussi `ctrlKey` : le même test sert au clavier. Alt et Maj gardent leur sens (rien
// ne s'ouvre). Du code sans effet de bord, partagé par l'explorateur (js/explorer/explorer-newtab.js) et les menus (js/ui/menu.js).

export function isNewTabClick(event) {
  if (event.type === 'auxclick') return event.button === 1;
  return event.type === 'click' && event.button === 0 && (event.ctrlKey || event.metaKey) && !event.altKey && !event.shiftKey;
}
