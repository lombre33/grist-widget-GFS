// Ce que « Ouvrir » fait d'une ligne de l'explorateur (js/explorer/explorer.js) : où le fichier s'ouvre (`opensIn` : dans son app, ou sur l'ordinateur pour ce
// que GFS garde) et le geste principal du bouton et du menu (`openAs` : « Ouvrir », « Lire », « Télécharger », « Restaurer »…). Sorti de l'explorateur pour
// qu'il reste sous les 600 lignes de code de l'outil d'audit. Rien ne s'y garde : l'explorateur donne, par des fonctions, ce qu'il montre à l'instant de la
// question.
//
// x : { t, appName(id), view(), choice() (un mode choix est ouvert), kept() (js/files/kept-files.js), shared() (js/sharing/received-control.js), targetOf(file)
//   (le
//   fichier que vise un raccourci, ou rien) }

export class OpenAs {
  #x;

  constructor(x) { this.#x = x; }

  // Où s'ouvre le fichier : dans son app, ou, pour un fichier que GFS garde, sur l'ordinateur de la personne.
  opensIn(file) {
    const x = this.#x;
    if (file.pj) return x.t('pj.opensIn');
    if (file.shortcut) { const target = x.targetOf(file); return target ? this.opensIn(target) : ''; } // un raccourci s'ouvre où s'ouvre son fichier
    return x.kept().has(file) ? x.kept().opensIn(file) : x.t('ex.opensIn', { app: x.appName(file.app) });
  }

  // Le geste principal d'un fichier : « Ouvrir », ou celui d'un fichier que GFS garde (js/files/kept-files.js) ; à la corbeille : « Restaurer ».
  openAs(file) {
    const x = this.#x;
    if (file && file.shortcut) { // un raccourci fait ce que fait son fichier ; grisé quand on ne le lit plus
      const target = x.targetOf(file);
      return target ? this.openAs(target) : { label: x.t('ex.open'), icon: 'open', greyed: true };
    }
    if (x.view() === 'trash') return { label: x.t('trash.restore'), icon: 'restore', greyed: false };
    if (x.view() === 'pj' && file) return { label: x.t('pj.download'), icon: 'download', greyed: false };
    const answer = x.view() === 'shared' && file && x.shared().openAs(file);
    if (answer) return answer;
    if (!x.choice() && file && x.kept().has(file)) return x.kept().openAs(file);
    return { label: x.t('ex.open'), icon: 'open', greyed: false };
  }
}
