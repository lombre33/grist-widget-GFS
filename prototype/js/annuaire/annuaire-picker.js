// Le choix d'une personne demandé par une app (`choisirPersonne`, contrats 5.4, point 15) : les groupes de la fenêtre « Choisir une personne », la fenêtre, les
// gestes qu'elle propose quand le document n'a pas d'annuaire ou que l'annuaire est vide (jamais d'impasse, règle du 04/12). Sorti de `annuaire-control.js`
// pour qu'il reste sous les 600 lignes de code de l'outil d'audit (audit du 15/12, défaut n° 23 ; coupe du 17/12, corps inchangés). Ce que cette classe garde :
// la fenêtre ouverte et « l'app qui demandait est partie » ; le reste, `annuaire-control.js` le donne par des fonctions.
//
// x : { o() (les options du contrôleur), store(), proof() (la preuve que la personne administre le document), createFirst(), readFor(annuaire), addTo(lecture,
//   dire) }

import { PickWindow } from './annuaire-pick.js';
import { presenceView } from './annuaire-presence.js';
import { orderAnnuaires, isSub } from './annuaire-sub.js';
import { mergeReads } from './annuaire-merge.js';
import { sourceOf } from './annuaire-directories.js';
import { addBlock } from './annuaire-add.js';

export class Picking {
  #x;
  #picker = null; // la fenêtre « Choisir une personne » qu'une app a demandée (js/annuaire/annuaire-pick.js)
  #abandoned = false; // l'app qui demandait le choix n'est plus là : le choix ne revient pas après un geste de la fenêtre

  constructor(x) { this.#x = x; }

  // `choisirPersonne` d'une app : la fenêtre s'ouvre par-dessus l'app ; rend la personne choisie, ou null (annulé). Une seule à la fois. Jamais d'impasse
  // (règle du porteur du 04/12) : devant un document sans annuaire, ou un annuaire sans personne, la fenêtre propose le geste qui le règle (« Créer un
  // annuaire… », « Ajouter des personnes… ») ; ce geste fait, ou refusé, la fenêtre revient au choix, jusqu'à ce que la personne choisisse ou renonce.
  async pick({ title = '', app = '', own = false } = {}) {
    if (this.#picker) return null;
    this.#abandoned = false;
    for (;;) {
      const answer = await this.#once({ title, app, own });
      if (!answer || !answer.redirect) return answer;
      await this.#go(answer);
      if (this.#abandoned) return null; // l'app qui demandait est partie pendant le geste
    }
  }

  async #once({ title, app, own }) {
    const x = this.#x;
    const { t } = x.o();
    let groups = [];
    let problem = '';
    let none = false; // le document n'a aucun annuaire à lire : « Créer un annuaire… » sort de l'impasse
    try {
      groups = x.o().fullAccess() ? await this.#groups() : [];
      if (!x.o().fullAccess()) problem = t('an.needsAccess');
      else if (!groups.length) { problem = t('an.pick.noAnnuaire'); none = true; }
    } catch (error) {
      console.error('GFS : lecture des personnes impossible', error);
      problem = t('an.pick.failed', { reason: String(error && error.message ? error.message : error) });
    }
    const blocked = (x.o().writeBlock && x.o().writeBlock()) || '';
    const redirects = { create: none ? { label: t('an.pick.create'), tip: t('an.pick.createTip'), blocked } : null,
      add: { label: t('an.pick.add'), blocked, tip: name => t('an.pick.addTip', { name }) } };
    this.#picker = new PickWindow({ container: x.o().container, inertTargets: x.o().inertTargets, t, title, app, own, groups, problem,
      redirects });
    try { return await this.#picker.run(); } finally { this.#picker = null; }
  }

  // Le geste que la personne a pris depuis la fenêtre de choix : la création du premier annuaire, ou l'ajout de personnes à l'annuaire vide. Ce qui l'empêche
  // (un annuaire en lecture, une table refusée) est dit par une notice ; la fenêtre de choix revient dans tous les cas.
  async #go({ redirect, annuaire }) {
    const x = this.#x;
    const { t } = x.o();
    if (redirect === 'create') {
      const made = await x.createFirst();
      if (!made.cree && made.raison === 'existe') x.o().notice(t('an.pick.existsHidden'));
      return;
    }
    const read = annuaire ? await x.readFor(annuaire) : null;
    if (read) await x.addTo(read, text => x.o().notice(text));
  }

  // Les groupes de la fenêtre « Choisir une personne » : « Tous mes annuaires » (quand il y en a plusieurs : une adresse e-mail ne fait qu'une personne), puis
  // chaque annuaire que la personne lit, vu comme dans la fenêtre de l'annuaire (sans les fiches masquées, sauf pour un administrateur).
  async #groups() {
    const x = this.#x;
    const { t } = x.o();
    const admin = (await x.proof()) === true;
    const identity = x.o().identity();
    const list = orderAnnuaires(await x.store().list());
    const settled = await Promise.all(list.map(async annuaire => {
      try { return { annuaire, read: presenceView(await x.store().read(annuaire), { admin, identity }) }; } catch (error) { return null; }
    }));
    const sources = settled.filter(Boolean);
    const labels = { origin: t('an.merge.origin'), path: t('an.merge.path') };
    const path = person => person.levels.filter(Boolean).join(' · ');
    // Ce qui empêche d'ajouter des personnes à un annuaire vide (la raison du bouton grisé : contrats 5.4, point 16) : une copie, un document en lecture, la
    // personne qui n'administre pas.
    const writeBlock = x.o().writeBlock ? x.o().writeBlock() : null;
    const addBlocked = annuaire => addBlock({ sub: isSub(annuaire), admin }, writeBlock, t);
    const groups = sources.map(({ annuaire, read }) => ({ label: annuaire.name, people: read.people, path, origin: () => annuaire.name, annuaire,
      addBlocked: addBlocked(annuaire), source: person => sourceOf(annuaire, person) }));
    if (sources.length < 2) return groups;
    const merged = mergeReads(sources, labels);
    return [{ label: t('an.merge.title'), people: merged.people, path: person => (person.fields[labels.path] || []).join(' ; '), annuaire: sources[0].annuaire,
      addBlocked: addBlocked(sources[0].annuaire), origin: person => (person.fields[labels.origin] || [])[0] || '', source: person => person.source || null },
    ...groups];
  }

  // Le nom et le poste d'une adresse : la première fiche qui la porte, dans les annuaires que la personne lit. { name, title }, ou null.
  async named(address) {
    if (!this.#x.o().fullAccess()) return null;
    const wanted = String(address || '').trim().toLowerCase();
    for (const { people } of await this.#groups()) {
      const found = people.find(person => String(person.email || '').trim().toLowerCase() === wanted);
      if (found) return { name: found.name, title: found.title || '' };
    }
    return null;
  }

  // L'app qui demandait n'est plus là : la fenêtre se ferme sans rien rendre.
  cancel() {
    this.#abandoned = true;
    if (this.#picker) this.#picker.cancel();
  }
}
