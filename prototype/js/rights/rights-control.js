// Ce que le contrôleur fait des droits (étape 6, contrats 11.4 point 7 ; 5.2 point 8) : le lecteur (js/rights/rights-reader.js), l'écrivain
// (js/rights/rights-writer.js), « Partager » et « Gérer les partages » qui s'en servent, et la reprise d'après un rechargement ; le fichier est à part pour que
// le contrôleur ne grossisse que de quelques lignes. La fenêtre « Permissions » et le mot « Pas protégé » du pied de l'explorateur n'existent plus (retirés les
// 12 et 13/11, choix du porteur).

import { RightsReader } from './rights-reader.js';
import { RightsWriter, RESUME_KEY } from './rights-writer.js';
import { targetsOf } from '../sharing/sharing-model.js';
import { AuthorlessControl } from '../sharing/authorless-control.js';
import { UpkeepControl } from '../sharing/upkeep-control.js';
import { fileSpecsOf } from '../files/file-specs.js';
import { IndexControl } from './index-control.js';
import { ShareControl } from '../sharing/share-control.js';
import { ManageControl } from '../sharing/manage-control.js';
import { LinkControl } from '../sharing/link-control.js';
import { keyStore } from '../shell/stored-choice.js';

export class RightsControl {
  #opts;
  reader;
  writer;
  sharing;

  // opts : { port, transfer, manifests() → les manifestes des apps valides (leurs préfixes de table, leurs tables
  //   de fichiers : `targetsOf`, js/sharing/sharing-model.js), now(), container, inertTargets(), t(clé, variables), fullAccess(), locale(), identity(),
  //   writeBlock(),
  //   appName(id), other(file, state) → l'onglet « Dans un autre document Grist » ou null, otherLinks(), otherStop(lien) (js/sharing/share-other.js) }
  constructor(opts) {
    this.#opts = opts;
    const manifests = opts.manifests || (() => []);
    this.targets = () => targetsOf(manifests());
    this.reader = new RightsReader({ port: opts.port, transfer: opts.transfer, now: opts.now, targets: () => targetsOf(manifests()),
      specs: () => fileSpecsOf(manifests()) });
    this.writer = new RightsWriter({ port: opts.port, reader: this.reader, store: opts.container ?
      keyStore(opts.container.ownerDocument.defaultView, RESUME_KEY) : { read: () => null, write: () => false } });
    // « Partager » : le même lecteur et le même écrivain, pour la fenêtre du fichier (js/sharing/share-control.js).
    // Les fichiers sans auteur (js/sharing/authorless-control.js) : le bouton des Options et la proposition qui suit un lien ou un partage.
    this.authorless = new AuthorlessControl({ ...opts, targets: this.targets, reader: this.reader });
    // La remise en ordre d'un document déjà partagé, à l'ouverture (js/sharing/upkeep-control.js) : le propriétaire n'a pas à chercher les boutons des Options.
    this.upkeep = new UpkeepControl({ ...opts, targets: this.targets, reader: this.reader, authorless: this.authorless, store: async () => {
      const id = opts.docId && opts.container ? await opts.docId() : null;
      return id ? keyStore(opts.container.ownerDocument.defaultView, `gfs.upkeep.${id}`) : null;
    } });
    this.manage = new ManageControl({ ...opts, reader: this.reader, writer: this.writer, authorless: this.authorless });
    this.sharing = new ShareControl({ ...opts, targets: this.targets, reader: this.reader, writer: this.writer, other: opts.other || (() => null),
      manage: this.manage, authorless: this.authorless });
    // Les liens entre espaces (js/sharing/link-control.js).
    this.links = new LinkControl({ ...opts, reader: this.reader, manage: this.manage, authorless: this.authorless });
    // L'index des noms (js/rights/index-control.js) : le geste du propriétaire, « Index des noms… » du menu « Réglages ».
    this.index = new IndexControl({ ...opts, writer: this.writer });
  }

  // À chaque affichage de l'explorateur : la remise en ordre d'un document déjà partagé (`upkeep.once()`, une fois par ouverture), puis le retour du
  // rechargement que Grist impose après une pose (contrats 11.5, point 3).
  // Ce que GFS avait retenu de rouvrir : « Gérer les partages », ou la fenêtre « Partager » d'un fichier (que l'explorateur n'a peut-être pas encore lu : on
  // attend ses fichiers un instant).
  // `again` : ce que d'autres gestes de GFS rouvrent, par le mot que `RightsWriter.apply` a retenu (`annuaire` : le module Annuaire,
  //   js/annuaire/annuaire-sub-control.js).
  resume(explorer, again = {}) {
    void this.upkeep.once(); // le document d'avant se remet en ordre seul, une fois par ouverture (js/sharing/upkeep-control.js)
    const wanted = this.writer.take();
    if (wanted === 'manage' || (wanted && wanted.startsWith('manage:'))) void this.manage.open(wanted.slice(7) || undefined);
    else if (wanted && typeof again[wanted] === 'function') again[wanted]();
    else if (wanted && wanted.startsWith('share:')) void this.#reopenShare(explorer, wanted.slice(6));
  }

  async #reopenShare(explorer, key) {
    for (let tries = 0; tries < 40; tries++) {
      const file = (explorer.files || []).find(item => item.key === key);
      if (file) { await this.sharing.open(file); return; }
      await new Promise(resolve => setTimeout(resolve, 250));
    }
  }
}
