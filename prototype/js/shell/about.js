// « À propos de Grist Factory Suite » : ce que la charte met dans le panneau « Crédits » d'un widget (section 1, « Marque » : version, auteur, site, licence).
// L'éditeur affiché est Grist Factory, jamais un compte personnel. Pas de « Bio » (à écrire par le porteur) ni de logo (un fichier à obtenir de lui) tant
// qu'ils ne sont pas là ; pas de lien vers le dépôt public tant que celui de l'organisation n'existe pas. La version est celle que GFS donne déjà aux apps
// (`hote.version`, contrats 5.2).

import { HOST } from '../broker/context.js';
import { NOMS } from '../../kit/js/noms.js';

export const CREDITS = Object.freeze({ auteur: NOMS.marque, site: NOMS.site, licence: 'GNU GPL v3.0' });

// Les quatre lignes de la fenêtre, dans la langue de `t`. Sans la marque (`marque=0`, décision du porteur, 04/12) : la version et la licence, ni l'auteur ni le
// site.
export const aboutItems = (t, { whiteLabel = false } = {}) => (whiteLabel
  ? [t('about.version', { value: HOST.version }), t('about.license', { value: CREDITS.licence })]
  : [t('about.version', { value: HOST.version }), t('about.author', { value: CREDITS.auteur }), t('about.site', { value: CREDITS.site }),
    t('about.license', { value: CREDITS.licence })]);

// La ligne « À propos » du menu « Réglages » : une fenêtre du widget (`ask`, js/ui/ask-window.js) qui n'a que son bouton « Fermer ». Sans la marque, sans
// phrase d'introduction.
export const openAbout = ({ t, ask, whiteLabel = false }) => void ask({ title: t('about.title'), message: t('about.text'), items: aboutItems(t, { whiteLabel }),
  confirmLabel: t('about.close') });
