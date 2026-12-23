// Le menu « Réglages » de GFS (décision du porteur, 04/11 : les réglages de la suite sous un seul bouton de l'explorateur), en deux groupes titrés depuis le
// 23/12 (changement 10 de l'audit de l'interface du 22/12, contrats 6.4 point 60) : ce que chacun règle pour soi, puis ce qui vaut pour tout le document.
//   « Pour moi » : la langue (un sous-menu), le thème (sa fenêtre), la position de la barre (un sous-menu), « Autres préférences » (un sous-menu : le bouton
//   « LanguageTool » de la barre, contrats 5.2 point 13, et « Rouvrir au rechargement » ; le porteur, 12/11 : « c'est beaucoup trop niche pour être au même
//   niveau
//   que les autres réglages »).
//   « Pour ce document » : « Gérer les partages… » (12/11, une porte directe), « Index des noms… », « Sécurité… » (avec le nombre de points à régler),
//   « Adresses à autoriser… ».
//   Puis « À propos… », seul en bas. Une ligne nouvelle entre dans le groupe de ce qu'elle règle.
// Aucun DOM ici : le contrôleur dit ce que chaque ligne fait, ce module en fait la liste d'articles de js/ui/menu.js.

import { LANGUAGE_NAMES } from './language.js';

// opts : { t, language() → { choice, grist }, onLanguage(choice), onTheme(), langtool() → { shown, toggle() } (js/shell/correcteurs.js), place() → la ligne
//   « Position de la barre » (js/shell/dock.js), onAbout(), security() → { count (les points à régler), open() }, manage() → { why (la raison pour laquelle
//   « Gérer les partages… » est grisé, ou
//   null), open(),
//   notice(texte) }, index() → la même chose pour « Index des noms… » (js/rights/index-control.js), reopen() → { on, toggle() } la ligne « Rouvrir au
//   rechargement »
//   (js/broker/resume.js), onAddresses() la fenêtre « Adresses à autoriser » (js/apps/addresses-control.js, 23/12) }
export function settingsItems({ t, language, onLanguage, onTheme, langtool, reopen, place, onAbout, onAddresses, security, manage, index }) {
  const { choice, grist } = language();
  const pick = (value, label) => ({ label, check: choice === value, run: () => onLanguage(value) });
  const sharing = manage();
  const names = index();
  const risk = security();
  return [
    { heading: t('set.group.me') },
    // « Comme Grist » d'abord, séparé des deux langues, comme dans l'ancien menu du bouton « Langue ».
    { label: t('lang.menu'), icon: 'globe', title: t('lang.tip'), submenu: [pick('auto', t('lang.auto', { name: LANGUAGE_NAMES[grist] })), '-',
      pick('fr', LANGUAGE_NAMES.fr), pick('en', LANGUAGE_NAMES.en)] },
    { label: t('set.theme'), icon: 'palette', title: t('theme.tip'), run: () => onTheme() },
    place(),
    // Les préférences qu'on touche rarement vont ici, une par ligne : « more » (plus d'articles), l'icône des « Plus d'actions » de l'explorateur, dit la même
    // chose.
    { label: t('set.advanced'), icon: 'more', title: t('set.advanced.tip'), submenu: [
      { label: t('set.langtool'), icon: 'spell', title: t('langtool.tip'), check: langtool().shown, toggle: true, run: () => langtool().toggle() },
      // La reprise après un rechargement (26/11, demande du porteur) : allumée, GFS rouvre le fichier ou l'endroit de l'explorateur où l'on était
      // (js/broker/resume.js).
      { label: t('set.reopen'), icon: 'refresh', title: t('set.reopen.tip'), check: reopen().on, toggle: true, run: () => reopen().toggle() },
    ] },
    { heading: t('set.group.document') },
    // Grisé avec sa raison, jamais caché : un clic la dit. Le propriétaire est vérifié par la fenêtre elle-même (qui dit à qui s'adresser).
    { label: t('manage.open'), icon: 'users', title: sharing.why || t('manage.open.hint'), greyed: Boolean(sharing.why),
      run: () => (sharing.why ? sharing.notice(sharing.why) : sharing.open()) },
    // L'index des noms (26/11, choix du porteur) : un geste de propriétaire, grisé avec sa raison comme le précédent ; il dit à qui s'adresser quand on ne
    // l'est pas.
    { label: t('set.index'), icon: 'table', title: names.why || t('set.index.tip'), greyed: Boolean(names.why),
      run: () => (names.why ? names.notice(names.why) : names.open()) },
    // La fenêtre « Sécurité » (js/apps/dependencies-window.js) : ce qui mérite l'attention, les bibliothèques que GFS sert.
    { label: t('secw.menu'), icon: 'shield', title: t('secw.menu.tip'), badge: risk.count ? { count: risk.count, label: t('secw.badge', { n: risk.count }) } :
      null,
      run: () => risk.open() },
    // La liste des adresses que le service informatique d'un client qui filtre les sorties doit laisser passer (23/12, choix du porteur : « liste + fenêtre »).
    { label: t('addr.menu'), icon: 'link', title: t('addr.menu.tip'), run: () => onAddresses() },
    '-',
    { label: t('set.about'), icon: 'info', run: () => onAbout() },
  ];
}
