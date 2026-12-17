// Les icônes de l'atelier PDF (js/atelier/, demande du porteur du 08/12) : au trait, une icône = une fonction, jamais d'emoji (charte). `atelier` est celle du
// bouton qui l'ouvre (des pages et un trait de travail) ; `page-blank` pose une page vierge, `marks` ouvre les numéros, le filigrane et les informations,
// `picture` fait des images des pages choisies, `compress` allège le PDF final (lot 3), `page-edit`, `text`, `ellipse`, `stroke`, `arrow`, `highlight`, `bold`
// et `italic` sont ceux de « Modifier la page » (lot 4), `text-edit` (un A et le curseur de texte) ouvre « Modifier le texte » (lot 4d) et `align-left`,
// `align-center` et `align-right` en sont les alignements, `extract` sort des pages vers une ligne neuve, `rotate-left` et `rotate-right` tournent d'un quart
// de tour dans le sens de leur flèche ; `image-add` (une image et un plus) pose une image sur la page et `signature` (un paraphe sur sa ligne) pose sa
// signature (lot 4b) ; `text-move` (quatre flèches) est la poignée qui déplace un texte de « Modifier le texte » (lot 4d-4). Le mot accompagne toujours l'icône
// d'un bouton qui n'a pas d'autre texte (titre et nom accessible).

export const ATELIER_ICONS = {
  atelier: '<rect x="4" y="3" width="10.5" height="14" rx="1.5"/><path d="M8.5 20.5h9A1.5 1.5 0 0 0 19 19V8"/><path d="M7.5 7.5h4.5M7.5 11h4.5"/>',
  'page-blank': '<path d="M7 2h7l4 4v16H7z"/><path d="M14 2v4h4"/><path d="M12.5 11v6M9.5 14h6"/>',
  extract: '<path d="M5 3h8l3 3v4.5"/><path d="M5 3v18h8"/><path d="M12.5 16.5h8.5M17.5 13l3.5 3.5-3.5 3.5"/>',
  'rotate-right': '<path d="M20 12a8 8 0 1 1-2.7-6"/><path d="M20 4v5h-5"/>',
  'rotate-left': '<path d="M4 12a8 8 0 1 0 2.7-6"/><path d="M4 4v5h5"/>',
  paperclip: '<path d="M20 11.5l-7.8 7.8a5 5 0 0 1-7.1-7.1l8.3-8.3a3.4 3.4 0 0 1 4.8 4.8l-8.2 8.2a1.7 1.7 0 0 1-2.4-2.4l7.5-7.5"/>',
  'line-plus': '<path d="M4 6h16M4 12h9"/><path d="M18 13.5v6M15 16.5h6"/>',
  marks: '<path d="M7 2h7l4 4v16H7z"/><path d="M14 2v4h4"/><path d="M9.5 18.5h5"/><path d="M9.5 14.5l5-4"/>',
  picture: '<rect x="3" y="4" width="18" height="16" rx="2"/><circle cx="9" cy="10" r="1.6"/><path d="M4 18l5-5 4 4 3-3 4 4"/>',
  reverse: '<path d="M7 4v16M3.5 16.5 7 20l3.5-3.5M17 20V4M13.5 7.5 17 4l3.5 3.5"/>',
  compress: '<path d="M4 14h6v6M20 10h-6V4"/><path d="M10 14l-7 7M14 10l7-7"/>',
  'page-edit': '<path d="M6 3h8l4 4v4"/><path d="M6 3v18h6"/><path d="M14 3v4h4"/><path d="M12.5 21l.8-3.2 6.2-6.2a1.5 1.5 0 0 1 2.1 2.1l-6.2 6.2z"/>',
  text: '<path d="M5 7V4.5h14V7"/><path d="M12 4.5V20"/><path d="M9 20h6"/>',
  ellipse: '<ellipse cx="12" cy="12" rx="9" ry="6.5"/>',
  stroke: '<path d="M4.5 19.5 19.5 4.5"/>',
  arrow: '<path d="M4.5 19.5 19 5"/><path d="M10 5h9v9"/>',
  highlight: '<path d="M9 18l-4 1 1-4 9.5-9.5 3 3z"/><path d="M13.5 6.5l3 3"/><path d="M4 21.5h16"/>',
  bold: '<path d="M7 4.5h6a3.5 3.5 0 0 1 0 7H7z"/><path d="M7 11.5h7a3.5 3.5 0 0 1 0 8H7z"/>',
  italic: '<path d="M10 4.5h8M6 19.5h8M14.5 4.5l-5 15"/>',
  'form-fill': '<path d="M6 3h9l4 4v14H6z"/><path d="M15 3v4h4"/><rect x="8.5" y="10" width="3" height="3"/><path d="M13.5 11.5h3"/><rect x="8.5" y="15" width="3" height="3"/><path d="M13.5 16.5h3"/>',
  'text-edit': '<path d="M3.5 19l4.5-12 4.5 12"/><path d="M5.3 14.5h5.4"/><path d="M18 5v14"/><path d="M15.5 5h5"/><path d="M15.5 19h5"/>',
  'image-add': '<rect x="3" y="7" width="15" height="13" rx="2"/><circle cx="8" cy="12" r="1.4"/><path d="M4 18l4-4 3 3 2-2 3 3"/><path d="M19 2.5v6M16 5.5h6"/>',
  redact: '<path d="M4 6.5h16M4 17.5h9"/><path d="M4 12h16" stroke-width="5" stroke-linecap="butt"/>',
  signature: '<path d="M3.5 15c1.5-6.5 3-9.5 4.5-9.5s0 9.5 2 9.5 1.5-5 3.5-5 1 3 3 3 1.5-1 3-1"/><path d="M3 20.5h18"/>',
  'text-move': '<path d="M12 3v18M3 12h18"/><path d="M9 6l3-3 3 3M9 18l3 3 3-3M6 9l-3 3 3 3M18 9l3 3-3 3"/>',
  'align-left': '<path d="M4 6h16M4 10.5h10M4 15h16M4 19.5h10"/>',
  'align-center': '<path d="M4 6h16M7 10.5h10M4 15h16M7 19.5h10"/>',
  'align-right': '<path d="M4 6h16M10 10.5h10M4 15h16M10 19.5h10"/>',
};
