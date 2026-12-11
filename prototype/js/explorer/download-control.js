// « Télécharger en ZIP » dans l'explorateur (demande du porteur du 10/12 : prévoir un export ZIP quand quelqu'un télécharge plusieurs fichiers ou un dossier) :
// ce que le menu d'un dossier et le menu d'un choix de plusieurs lignes offrent, quand l'article est grisé et pourquoi, et le départ de la tâche
// (js/files/downloads.js). Le ZIP se fait dans le navigateur et ne s'écrit nulle part : aucune table, aucun accord à demander. Ce qui s'y met : les fichiers
// que GFS sait télécharger (`can`), un dossier avec ses sous-dossiers ; le reste (un document d'app, un raccourci) reste dehors, et une phrase le dit.
//
// Dans « Pièces jointes de Grist » (lot 2 du 10/12) les fichiers sont ceux des tables lues (js/explorer/pj-folder.js) : une table se lit à la demande, au
// départ, quand elle ne l'a pas encore été (le compte d'un dossier non lu est un tiret : on ne sait pas, l'article reste ouvert).
//
// Quand rien ne peut entrer (jamais d'impasse, contrats 1.6) : la phrase nomme l'app qui ne sait pas exporter et le document, et son bouton « Ouvrir le
// fichier » ouvre ce document dans son app, où la personne l'exporte elle-même (`offerOpen`) ; une app éteinte dit sa raison, avec le même bouton.
//
// x : { jobs (js/files/downloads.js), files() (les fichiers vivants de la liste), folders() (les dossiers gardés sans fichier), can(file) (vrai pour un fichier
//   que GFS télécharge), view() (la vue de l'explorateur), pj (js/explorer/pj-folder.js : `files()`, `folders()`, `statusOf(chemin)`, `visit(chemin)`),
//   t(clé, variables), notice(texte), now(), locale, appName(id) (facultative), lockOf(fichier) (facultative : la raison d'une app éteinte),
//   offerOpen(fichier, texte) (facultative : la phrase avec son bouton « Ouvrir le fichier » ; sans elle, un avis) }

import { planDownload, safePart } from '../files/download-plan.js';

const isFolder = key => key.startsWith('dir:');
const pad = number => String(number).padStart(2, '0');
const tableOf = root => root.folder.split('/')[0];

export class DownloadControl {
  #x;
  #reading = false; // les tables des pièces jointes se lisent avant le départ

  constructor(x) { this.#x = x; }

  get busy() { return this.#reading || this.#x.jobs.busy; }

  get #inPj() { return Boolean(this.#x.pj) && this.#x.view() === 'pj'; }

  // Les lignes désignées (les clés de la liste : « dir:<chemin> » pour un dossier) : [{ folder } | { file }] ; une ligne qui n'est ni l'un ni l'autre (un
  // dossier reçu, une épingle perdue) est ignorée.
  rootsOf(keys, fileFor) {
    return keys.map(key => (isFolder(key) ? { folder: key.slice(4) } : { file: fileFor(key) })).filter(root => root.folder !== undefined || root.file);
  }

  plan(roots) {
    const { files, folders, can, pj } = this.#x;
    return this.#inPj ? planDownload({ roots, files: pj.files(), spare: pj.folders(), can: file => Boolean(file.pj),
      topFallback: this.#x.t('zip.folderName') }) :
      planDownload({ roots, files: files(), spare: folders(), can, topFallback: this.#x.t('zip.folderName') });
  }

  // Le nom du ZIP, sans « .zip » : celui du dossier quand c'est lui seul qui est désigné, sinon « Fichiers choisis 2026-12-10 ».
  name(roots) {
    const { t, now } = this.#x;
    if (roots.length === 1 && roots[0].folder !== undefined) return safePart(roots[0].folder.split('/').filter(Boolean).pop(), t('zip.folderName'));
    const date = now();
    return t('zip.chosenName', { date: `${date.getFullYear()}-${pad(date.getMonth() + 1)}-${pad(date.getDate())}` });
  }

  // Les tables des pièces jointes que les dossiers désignés demandent et qui ne sont pas lues : elles se liront au départ.
  #unread(roots) {
    if (!this.#inPj) return [];
    const tables = new Set(roots.filter(root => root.folder !== undefined).map(tableOf));
    return [...tables].filter(table => this.#x.pj.statusOf(table).phase !== 'ok');
  }

  // Rien ne peut entrer, dit avec ce qui reste dehors : le premier document d'une app que son app n'exporte pas (le bouton l'ouvre), ou un raccourci, ou rien.
  #none(plan) {
    const { t, locale, appName, lockOf } = this.#x;
    const { apps, shortcuts } = plan.leftFiles;
    if (apps.length) {
      const first = apps[0];
      const lock = typeof lockOf === 'function' ? lockOf(first) : null;
      if (lock && lock.text) return { text: t('zip.none.locked', { reason: lock.text }), file: first };
      const named = [...new Set(apps.map(file => (typeof appName === 'function' ? appName(file.app) : file.app)))];
      const list = new Intl.ListFormat(locale || 'fr', { style: 'long', type: 'conjunction' }).format(named);
      return { text: t('zip.none.apps', { apps: list, a: named.length, n: apps.length, name: first.name }), file: first };
    }
    return { text: shortcuts.length ? t('zip.none.shortcuts', { n: shortcuts.length }) : t('zip.empty') };
  }

  // Pourquoi rien ne se télécharge : { text, file? } (`file` : le document que le bouton ouvre), ou null quand quelque chose part. Pendant un choix de fichier
  // pour une app, pendant une autre tâche, quand rien ne peut entrer (la phrase dit ce qui reste dehors) et quand il n'y a rien du tout.
  #reason(roots, choice) {
    const { t } = this.#x;
    if (choice) return { text: t('ex.choose.newOff') };
    if (this.busy) return { text: t('zip.busy') };
    const plan = this.plan(roots);
    if (plan.items.length || this.#unread(roots).length) return null;
    return this.#none(plan);
  }

  // La phrase, rendue à la personne : avec son bouton quand elle renvoie à un document, en avis sinon.
  #say(reason) {
    const { offerOpen, notice } = this.#x;
    if (reason.file && typeof offerOpen === 'function') offerOpen(reason.file, reason.text);
    else notice(reason.text);
  }

  // Pourquoi rien ne se télécharge, dit à la personne, ou null quand quelque chose part.
  why(roots, choice) {
    const reason = this.#reason(roots, choice);
    return reason ? reason.text : null;
  }

  // L'article de menu : toujours là, grisé avec sa raison quand il ne peut rien faire (le clic la dit, et offre d'ouvrir le document quand c'est lui qui
  // bloque).
  item({ roots, label, choice = false }) {
    const reason = this.#reason(roots, choice);
    return { label, icon: 'download', greyed: reason !== null, run: () => (reason ? this.#say(reason) : void this.start(roots)) };
  }

  // L'article du menu d'un dossier.
  folderItem(path, choice) { return this.item({ roots: [{ folder: path }], label: this.#x.t('zip.menu.folder'), choice }); }

  // Lit les tables qui ne l'étaient pas (une à la fois, comme la liste) ; rend faux quand l'une ne se lit pas : la phrase le dit, rien ne part.
  async #read(roots) {
    const { pj, t, notice } = this.#x;
    for (const table of this.#unread(roots)) {
      notice(t('zip.pj.reading', { table }));
      await pj.visit(table);
      const status = pj.statusOf(table);
      if (status.phase !== 'ok') { notice(t('pj.tableFailed', { table, reason: status.reason })); return false; }
    }
    return true;
  }

  // Lance la tâche (js/files/downloads.js) : elle dit elle-même où elle en est.
  async start(roots) {
    const first = this.#reason(roots, false);
    if (first) { this.#say(first); return false; }
    if (this.#unread(roots).length) {
      this.#reading = true;
      try { if (!(await this.#read(roots))) return false; } finally { this.#reading = false; }
      const again = this.#reason(roots, false);
      if (again) { this.#say(again); return false; }
    }
    return this.#x.jobs.start(this.plan(roots), this.name(roots));
  }
}
