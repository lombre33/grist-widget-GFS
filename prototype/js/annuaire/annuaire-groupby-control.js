// Les gestes du regroupement dans le réglage de l'annuaire (module Annuaire, 22/12, « regrouper les établissements », js/annuaire/annuaire-group-layer.js) :
// lire les groupes de GFS (un propriétaire seulement : leurs adresses ne se lisent que de lui), dire, au lieu d'une liste vide, comment en avoir (jamais une
// impasse : un bouton), planifier la colonne d'aide (js/annuaire/annuaire-groupby-plan.js) et l'écrire quand la personne a donné son accord
// (js/annuaire/annuaire-groupby-window.js), et montrer l'aperçu avant que la colonne existe (js/annuaire/annuaire-groupby-preview.js). Rien ne touche aux
// règles d'accès ni aux groupes.

import { groupsOf } from '../sharing/sharing-model.js';
import { chosenOf } from './annuaire-group-layer.js';
import { planGroupBy } from './annuaire-groupby-plan.js';
import { previewRead } from './annuaire-groupby-preview.js';
import { redirect } from '../ui/redirect.js';

const READING = Object.freeze({ files: false }); // le plan ne lit pas la table des fichiers (la plus lourde du document)

export class GroupByControl {
  #o;

  // opts : { t, port ({ doc: { applyUserActions } }), rights ({ reader, manage }), ask(opts) -> Promise<boolean>, notice(texte), schema() -> les tables du
  //   document
  //   (ou null), writeBlock() -> texte ou null, groups (js/annuaire/annuaire-groups-control.js : `rows()`), others(annuaire) -> Promise<les groupes que les
  //   autres
  //   annuaires de la même table choisissent> }
  constructor(opts) { this.#o = opts; }

  // Ce que le réglage de `annuaire` reçoit : `why` (pourquoi « Regrouper par » est grisé : le texte, ou ''), `list()` (les groupes du document : [{ name, count
  // }], ou null quand le partage n'est pas activé), `offer(off)` (le bouton quand il n'y a rien à choisir), `plan(config, table)`, `apply(plan)` et
  // `preview(read)`.
  // `admin` : la personne est propriétaire du document (prouvé).
  forSetup(annuaire, admin) {
    const { t } = this.#o;
    return { why: admin ? '' : t('an.gb.admin'), list: () => this.#list(), offer: off => this.#offer(off),
      plan: (config, table) => this.#plan(annuaire, config, table), apply: plan => this.#o.port.doc.applyUserActions(plan.actions),
      preview: async read => (admin && read.regroup ? previewRead(read, await this.#o.groups.rows()) : read) };
  }

  async #list() {
    const rows = await this.#o.groups.rows();
    return rows === null ? null : groupsOf(rows).map(group => ({ name: group.name, count: group.count }));
  }

  // Jamais une impasse : rien à choisir (le partage n'est pas activé, ou aucun groupe n'existe) : le bouton qui mène aux groupes.
  async #offer(off) {
    const { t, rights, notice } = this.#o;
    await redirect({ ask: this.#o.ask, t, title: t(off ? 'imp.share.title' : 'an.gb.empty.title'), message: t(off ? 'an.opt.reGroupOff' : 'an.gb.empty'),
      note: t('an.gb.empty.note'), label: t(off ? 'imp.share.activate' : 'an.gb.manage'), blocked: off ? this.#o.writeBlock() : '',
      go: async () => {
        if (!off) { void rights.manage.open('groups'); return; }
        const why = await rights.manage.activate('groups');
        if (why) notice(why);
      } });
  }

  // Le plan de la colonne d'aide d'après ce que le document a maintenant, relu à l'instant : { ok, ... } (voir `planGroupBy`), ou { ok: false, reason:
  // 'unreadable' } quand les colonnes du document ne se lisent pas (il faut l'accès complet).
  async #plan(annuaire, config, table) {
    const raw = await this.#o.rights.reader.raw(READING);
    const schema = raw ? await this.#o.schema() : null;
    if (!raw || !schema) return { ok: false, reason: 'unreadable' };
    const others = await this.#o.others(annuaire);
    return planGroupBy({ existing: raw, table, config, schema, others });
  }
}

// Les groupes choisis par les autres annuaires de la même table (la colonne d'aide sert à tous) : `list` : les annuaires, sans les copies.
export const othersOf = (list, annuaire) => [...new Set((list || []).filter(each => each.table === annuaire.table && each.row !== annuaire.row)
  .flatMap(each => chosenOf(each.config.levels)))];
