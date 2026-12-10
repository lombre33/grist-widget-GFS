// « Télécharger en ZIP » dans l'explorateur (demande du porteur du 10/12 : prévoir un export ZIP quand quelqu'un télécharge plusieurs fichiers ou un dossier) :
// ce que le menu d'un dossier et le menu d'un choix de plusieurs lignes offrent, quand l'article est grisé et pourquoi, et le départ de la tâche
// (js/files/downloads.js). Le ZIP se fait dans le navigateur et ne s'écrit nulle part : aucune table, aucun accord à demander. Ce qui s'y met : les fichiers
// que GFS sait télécharger (`can`), un dossier avec ses sous-dossiers ; le reste (un document d'app, un raccourci) reste dehors, et une phrase le dit.
//
// x : { jobs (js/files/downloads.js), files() (les fichiers vivants de la liste), folders() (les dossiers gardés sans fichier), can(file) (vrai pour un fichier
//   que GFS télécharge), t(clé, variables), notice(texte), now() }

import { planDownload, safePart } from '../files/download-plan.js';

const isFolder = key => key.startsWith('dir:');
const pad = number => String(number).padStart(2, '0');

export class DownloadControl {
  #x;

  constructor(x) { this.#x = x; }

  get busy() { return this.#x.jobs.busy; }

  // Les lignes désignées (les clés de la liste : « dir:<chemin> » pour un dossier) : [{ folder } | { file }] ; une ligne qui n'est ni l'un ni l'autre (un
  // dossier reçu, une épingle perdue) est ignorée.
  rootsOf(keys, fileFor) {
    return keys.map(key => (isFolder(key) ? { folder: key.slice(4) } : { file: fileFor(key) })).filter(root => root.folder !== undefined || root.file);
  }

  plan(roots) {
    const { files, folders, can } = this.#x;
    return planDownload({ roots, files: files(), spare: folders(), can, topFallback: this.#x.t('zip.folderName') });
  }

  // Le nom du ZIP, sans « .zip » : celui du dossier quand c'est lui seul qui est désigné, sinon « Fichiers choisis 2026-12-10 ».
  name(roots) {
    const { t, now } = this.#x;
    if (roots.length === 1 && roots[0].folder !== undefined) return safePart(roots[0].folder.split('/').filter(Boolean).pop(), t('zip.folderName'));
    const date = now();
    return t('zip.chosenName', { date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` });
  }

  // Pourquoi rien ne se télécharge, dit à la personne, ou null quand quelque chose part. Pendant un choix de fichier pour une app, pendant une autre
  // tâche, quand rien ne peut entrer (la phrase dit ce qui reste dehors) et quand il n'y a rien du tout.
  why(roots, choice) {
    const { t } = this.#x;
    if (choice) return t('ex.choose.newOff');
    if (this.busy) return t('zip.busy');
    const plan = this.plan(roots);
    if (plan.items.length) return null;
    return plan.left.apps + plan.left.shortcuts > 0 ? t('zip.none') : t('zip.empty');
  }

  // L'article de menu : toujours là, grisé avec sa raison quand il ne peut rien faire (le clic la dit).
  item({ roots, label, choice = false }) {
    const why = this.why(roots, choice);
    return { label, icon: 'download', greyed: why !== null, run: () => (why ? this.#x.notice(why) : void this.start(roots)) };
  }

  // L'article du menu d'un dossier.
  folderItem(path, choice) { return this.item({ roots: [{ folder: path }], label: this.#x.t('zip.menu.folder'), choice }); }

  // Lance la tâche (js/files/downloads.js) : elle dit elle-même où elle en est.
  async start(roots) {
    const why = this.why(roots, false);
    if (why) { this.#x.notice(why); return false; }
    return this.#x.jobs.start(this.plan(roots), this.name(roots));
  }
}
