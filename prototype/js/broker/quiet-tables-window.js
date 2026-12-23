// La question « Créer des tables pour importer ce fichier ? » (demande du porteur du 01/12 : « avoir une fenêtre qui pop pour confirmer la création des tables
// », à propos d'une app démarrée en coulisse que la personne ne voit pas ; contrats 5.4, point 1, « Importer en coulisse »), dans la fenêtre commune des
// questions (js/ui/ask-window.js). Les noms de tables viennent de l'app : ils entrent dans la fenêtre comme du texte. Le clavier commence sur « Refuser » : une
// table ne se crée pas d'un Entrée distrait.

const LISTED = 6;

// La même fenêtre sert à la fabrication d'un fichier pour une autre app (js/broker/fabrication.js, contrats 5.4, point 20) : `kind` vaut alors `fab`, et le
// titre, le texte et la note sont ceux de la fabrication (`fab.tables.*`) ; à une action qu'une autre app demande (point 30) : `dem` (`dem.tables.*`) ; la
// liste, « Créer » et « Refuser » sont les mêmes.
// opts : { t, app (le nom de l'app), name (le fichier déposé, ou fabriqué), tables (les noms de tables que le lot crée), kind? ('imp' par défaut) }, `caller`
//   (le nom de l'app qui a demandé la fabrication). Rend les réglages de `ask`.
export function tablesQuestion({ t, app, name, tables, kind = 'imp', caller = '' }) {
  const listed = tables.slice(0, LISTED).map(table => t('ex.imp.tables.item', { table }));
  if (tables.length > LISTED) listed.push(t('ex.imp.tables.more', { n: tables.length - LISTED }));
  const own = { fab: 'fab.tables', dem: 'dem.tables' }[kind] || 'ex.imp.tables';
  return { title: t(`${own}.title`), message: t(`${own}.text`, { app, name, n: tables.length, caller }), items: listed,
    note: t(`${own}.note`, { app }),
    confirmLabel: t('ex.imp.tables.allow'), cancelLabel: t('ex.imp.tables.refuse'), safeFirst: true };
}
