// Les textes de « Ouvrir dans un onglet du navigateur » (js/broker/new-tab.js, js/explorer/explorer-newtab.js), en français (vouvoiement) et en anglais dans le
// même lot. « Onglet du navigateur » et jamais « nouvel onglet » seul : dans GFS, « nouvel onglet » veut déjà dire « ajouter à la liste des fichiers ouverts ».
// Ils rejoignent ceux de GFS par js/i18n/i18n.js.

export const NEWTAB_STRINGS = Object.freeze({
  fr: {
    'otab.menu': 'Ouvrir dans un onglet du navigateur',
    'otab.tip': 'Clic molette ou Ctrl+clic : s’ouvre dans un onglet du navigateur.',
    'otab.done': '« {name} » s’ouvre dans un onglet du navigateur.',
    'otab.noStorage': 'Ce navigateur ne laisse pas {nom.gfs} confier le fichier au nouvel onglet (stockage du navigateur refusé) : rien ne s’ouvre.',
    'otab.blocked': 'Le navigateur a refusé d’ouvrir l’onglet. Autorisez les fenêtres de ce site, puis recommencez.',
    'otab.noPage': '{nom.gfs} ne retrouve pas sa page dans ce document : l’onglet ne peut pas s’ouvrir.',
    'otab.noAddress': '{nom.gfs} n’a pas pu lire l’adresse de ce document : l’onglet ne s’ouvre pas. Réessayez dans un instant.',
    'otab.why.received': 'Ce qui vient d’un autre document s’ouvre ici, depuis « Partagés avec moi » : pas dans un onglet à part.',
    'otab.why.trash': 'La corbeille ne s’ouvre pas fichier par fichier : restaurez d’abord le fichier.',
    'otab.why.gone': 'Ce fichier n’existe plus.',
    'otab.why.lost': 'Ce dossier en favori est grisé : il n’est plus disponible, rien ne s’ouvre.',
    'otab.why.opened': 'La liste « Ouverts » est celle de cet onglet : un autre onglet a la sienne.',
    'key.ctrlEnter': 'Ctrl+Entrée',
  },
  en: {
    'otab.menu': 'Open in a browser tab',
    'otab.tip': 'Middle click or Ctrl+click: opens in a browser tab.',
    'otab.done': '“{name}” opens in a browser tab.',
    'otab.noStorage': 'This browser does not let {nom.gfs} hand the file to the new tab (browser storage refused): nothing opens.',
    'otab.blocked': 'The browser refused to open the tab. Allow pop-ups for this site, then try again.',
    'otab.noPage': '{nom.gfs} cannot find its page in this document: the tab cannot open.',
    'otab.noAddress': '{nom.gfs} could not read this document’s address: the tab does not open. Try again in a moment.',
    'otab.why.received': 'What comes from another document opens here, from “Shared with me”: not in a separate tab.',
    'otab.why.trash': 'The trash does not open file by file: restore the file first.',
    'otab.why.gone': 'This file no longer exists.',
    'otab.why.lost': 'This favorite folder is greyed out: it is no longer available, so nothing opens.',
    'otab.why.opened': 'The “Open” list belongs to this tab: another tab has its own.',
    'key.ctrlEnter': 'Ctrl+Enter',
  },
});
