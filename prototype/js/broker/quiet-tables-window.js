// La question « Créer des tables pour importer ce fichier ? » (demande du porteur du 01/12 : « avoir une fenêtre qui pop pour confirmer la création des tables
// », à propos d'une app démarrée en coulisse que la personne ne voit pas ; contrats 5.4, point 1, « Importer en coulisse »), dans la fenêtre commune des
// questions (js/ui/ask-window.js). Les noms de tables viennent de l'app : ils entrent dans la fenêtre comme du texte. Le clavier commence sur « Refuser » : une
// table ne se crée pas d'un Entrée distrait.

const LISTED = 6;

// opts : { t, app (le nom de l'app), name (le fichier déposé), tables (les noms de tables que le lot crée) }. Rend les réglages de `ask`.
export function tablesQuestion({ t, app, name, tables }) {
  const listed = tables.slice(0, LISTED).map(table => t('ex.imp.tables.item', { table }));
  if (tables.length > LISTED) listed.push(t('ex.imp.tables.more', { n: tables.length - LISTED }));
  return { title: t('ex.imp.tables.title'), message: t('ex.imp.tables.text', { app, name, n: tables.length }), items: listed,
    note: t('ex.imp.tables.note', { app }),
    confirmLabel: t('ex.imp.tables.allow'), cancelLabel: t('ex.imp.tables.refuse'), safeFirst: true };
}
