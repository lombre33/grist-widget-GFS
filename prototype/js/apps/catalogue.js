// Le catalogue : les apps livrées avec cette version de GFS (contrats 2.1). Un id hors catalogue n'est jamais chargé.
// Provisoire : tant que les apps n'ont pas leur `gfs.json`, le manifeste de chacune est écrit ici, dans manifestes/ ; il passera à la
// racine du dépôt de chaque app (la ligne `manifeste` disparaît alors, et le dossier de l'app suffit).
//
// `dossier` est le sous-module Git de l'app : sa copie figée à la référence que GFS a relue. `site` est son site en ligne (GitHub Pages),
// à la racine de l'origine de GFS, un seul segment : les essais ouvrent l'app là, telle qu'elle est en ligne (le porteur, 22/10), et gardent
// la copie pour leurs mesures et en repli. L'adresse du sous-cadre est toujours calculée à partir de ces lignes, jamais lue dans un réglage,
// une table ou un message (contrats 1.3, point 2).
//
// `fenetres` : l'app garde le droit d'ouvrir des fenêtres (`allow-popups`, js/broker/frames.js `sandboxFor`) ; sans cette ligne, elle ne l'a pas et demande à
//   GFS d'ouvrir un lien (`ouvrirLien`, contrats 5.4 point 31). Seul ce catalogue le donne, jamais un manifeste ni un message d'app (audit de sécurité du
//   23/12).
//   `'diaporama'` : Publipostage+ ouvre une vraie deuxième fenêtre pour sa présentation, durable (son réseau est déjà ouvert) ;
//   `'transition'` : l'app n'a pas encore pris le geste `ouvrirLien` du kit, la ligne s'en va le jour où elle le prend (consigne de la porte, `docs/apps.md`).

export const CATALOGUE = Object.freeze([
  Object.freeze({ id: 'publipostage', dossier: 'apps/publipostage/', site: 'publipostageGrist/', manifeste: 'manifestes/publipostage.json',
    fenetres: 'diaporama' }),
  Object.freeze({ id: 'automation', dossier: 'apps/automation/', site: 'GRIST_automation/', manifeste: 'manifestes/automation.json', fenetres: 'transition' }),
  Object.freeze({ id: 'form', dossier: 'apps/form/', site: 'FormPlus/', manifeste: 'manifestes/form.json', fenetres: 'transition' }),
  Object.freeze({ id: 'bi', dossier: 'apps/bi/', site: 'Grist-BI/', manifeste: 'manifestes/bi.json', fenetres: 'transition' }),
  Object.freeze({ id: 'calendrier', dossier: 'apps/calendrier/', site: 'grist-widget-calendar-plus/', manifeste: 'manifestes/calendrier.json',
    fenetres: 'transition' }),
  Object.freeze({ id: 'board', dossier: 'apps/board/', site: 'grist-widget-boardPlus/', manifeste: 'manifestes/board.json', fenetres: 'transition' }),
]);
