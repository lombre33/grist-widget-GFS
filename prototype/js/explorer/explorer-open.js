// Ce que « Ouvrir » fait d'une ligne de l'explorateur (js/explorer/explorer.js) : où le fichier s'ouvre (`opensIn` : dans son app, ou sur l'ordinateur pour ce
// que GFS garde) et le geste principal du bouton et du menu (`openAs` : « Ouvrir », « Lire », « Télécharger », « Restaurer »…). Sorti de l'explorateur pour
// qu'il reste sous les 600 lignes de code de l'outil d'audit. Rien ne s'y garde : l'explorateur donne, par des fonctions, ce qu'il montre à l'instant de la
// question.
//
// x : { t, appName(id), view(), choice() (un mode choix est ouvert), kept() (js/files/kept-files.js), shared() (js/sharing/received-control.js), pjReader(file)
//   (qui lit une pièce jointe de Grist : { app, name, lock } ou null, js/explorer/pj-folder.js), targetOf(file)
//   (le
//   fichier que vise un raccourci, ou rien) }

export class OpenAs {
  #x;

  constructor(x) { this.#x = x; }

  // Où s'ouvre le fichier : dans son app, ou, pour un fichier que GFS garde, sur l'ordinateur de la personne.
  opensIn(file) {
    const x = this.#x;
    if (file.pj) { const reader = x.pjReader(file); return reader ? this.#readerSays(reader) : x.t('pj.opensIn'); }
    if (file.shortcut) { const target = x.targetOf(file); return target ? this.opensIn(target) : ''; } // un raccourci s'ouvre où s'ouvre son fichier
    return x.kept().has(file) ? x.kept().opensIn(file) : x.t('ex.opensIn', { app: x.appName(file.app) });
  }

  // Ce que dit la barre d'un fichier qu'une app lit : le grisé de l'app pas prête, sinon « S'ouvre dans <app> ».
  #readerSays(reader) { return reader.lock ? reader.lock.text : this.#x.t('ex.opensIn', { app: reader.name }); }

  // Le geste principal d'un fichier : « Ouvrir », ou celui d'un fichier que GFS garde (js/files/kept-files.js) ; à la corbeille : « Restaurer ».
  openAs(file) {
    // l'épingle grisée d'un espace qu'on ne lit plus (js/explorer/explorer-lost.js) : « Ouvrir » grisé
    return file && file.lost ? { label: this.#x.t('ex.open'), icon: 'open', greyed: true } : this.#primary(file);
  }

  #primary(file) {
    const x = this.#x;
    if (file && file.shortcut) { // un raccourci fait ce que fait son fichier ; grisé quand on ne le lit plus
      const target = x.targetOf(file);
      return target ? this.openAs(target) : { label: x.t('ex.open'), icon: 'open', greyed: true };
    }
    if (x.view() === 'trash') return { label: x.t('trash.restore'), icon: 'restore', greyed: false };
    if (x.view() === 'pj' && file) {
      const reader = x.pjReader(file); // « Lire » dans l'app qui lit les PDF, grisé tant qu'elle n'est pas prête ; sinon « Télécharger »
      return reader ? { label: x.t('files.read'), icon: 'read', greyed: Boolean(reader.lock) } : { label: x.t('pj.download'), icon: 'download', greyed: false };
    }
    const answer = x.view() === 'shared' && file && x.shared().openAs(file);
    if (answer) return answer;
    if (!x.choice() && file && x.kept().has(file)) return x.kept().openAs(file);
    return { label: x.t('ex.open'), icon: 'open', greyed: false };
  }
}
