// La porte « ouvrir le lien » (contrats 5.4, point 31 ; audit de sécurité du 23/12) : ce que GFS fait quand une app demande à ouvrir une adresse. La question
// est dans la page de GFS, jamais dans le cadre de l'app, et montre l'adresse ENTIÈRE (le nom du site en gras), sans rien de l'app que son nom ; le clavier est
// sur « Annuler » (un Entrée déjà parti ne confirme rien) et « Ouvrir » ne répond qu'après une demi-seconde (un double clic non plus). L'onglet est ouvert par
// GFS, au clic, sans lien avec l'app (`noopener`, `noreferrer`). La liste des schémas, la question unique et la pause après « Annuler » sont dans
// js/broker/open-link.js.

export const OPEN_DELAY_MS = 500;

// Ce qui compte pour décider, en une phrase : http non chiffré, nom de site à caractères spéciaux, ou ce que fait un mailto: ou un tel:.
export function linkNote(t, link) {
  const notes = [];
  if (link.plain) notes.push(t('weblink.plain'));
  if (link.idn) notes.push(t('weblink.idn'));
  if (link.href.startsWith('mailto:')) notes.push(t('weblink.mail'));
  if (link.href.startsWith('tel:')) notes.push(t('weblink.tel'));
  return notes.join(' ');
}

// Un lien neuf que GFS « clique » lui-même, dans le geste de la personne : le même chemin pour une page web, un mailto: et un tel:, sans fenêtre vide laissée
// par `window.open` pour ces deux-là.
export function openInNewTab(doc, href) {
  const anchor = doc.createElement('a');
  anchor.href = href;
  anchor.target = '_blank';
  anchor.rel = 'noopener noreferrer';
  anchor.click();
}

// La porte : `c.ask` pose la question (au-dessus de tout, le fond inerte, y compris le cadre de l'app) ; `true` ouvre l'onglet. `abort` ferme la question quand
// l'app qui demandait n'est plus là.
export function createLinkDoor(c, { open = href => openInNewTab(c.$('stage').ownerDocument, href), delay = OPEN_DELAY_MS } = {}) {
  let controller = null;
  return {
    async ask({ link, app }) {
      controller = new AbortController();
      const { t } = c;
      try {
        const yes = await c.ask({ title: t('weblink.title'), message: t('weblink.lead', { app }), address: link.parts, note: linkNote(t, link),
          confirmLabel: t('weblink.open'), cancelLabel: t('weblink.cancel'), safeFirst: true, confirmDelay: delay, abort: controller.signal });
        if (yes) open(link.href);
        return yes;
      } finally {
        controller = null;
      }
    },
    cancel() { if (controller) controller.abort(); },
  };
}
