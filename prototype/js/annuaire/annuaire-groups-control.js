// Les gestes d'un groupe de l'organigramme (module Annuaire ; 03/12, « Groupes de l'organigramme », maquette du porteur) : lire les groupes et les règles
// d'accès (un propriétaire prouvé seulement), montrer la fenêtre du niveau (js/annuaire/annuaire-groups-window.js), dire d'abord ce que la première pose
// ajoute, et n'écrire qu'à l'accord de la personne. Dans l'ordre : les colonnes d'aide de l'annuaire et la ligne du groupe (des formules et une ligne : rien ne
// recharge), puis, s'il y en a à poser, les règles de protection en une seule écriture (contrats 11.10) : Grist recharge alors la page de tout le monde, une
// seule fois ; GFS rouvre l'annuaire au retour (`annuaire:group`, le mot que js/controller.js reconnaît ; js/rights/rights-writer.js). Les plans sont à
// js/annuaire/annuaire-group-plan.js.

import { GROUPS_TABLE, GROUP_ORG_COLUMNS, orgGroupsOn, posteColumnsOn, groupsOf } from '../sharing/sharing-model.js';
import { rowsOf } from '../rights/rights.js';
import { planLock, lockResources } from './annuaire-lock.js';
import { planOrgGroup } from './annuaire-group-plan.js';
import { posteColumn, planPosteGroup } from './annuaire-group-poste-plan.js';
import { posteChoices } from './annuaire-groups-poste-view.js';
import { posteTree } from './annuaire-poste-tree.js';
import { keyPath } from './annuaire-config.js';
import { columnOf } from './annuaire-schema.js';
import { codes } from './annuaire-lock-view.js';
import { takenNames, groupBlock } from './annuaire-groups-view.js';
import { openGroupWindow, openPoseWindow } from './annuaire-groups-window.js';
import { multiChoice } from './annuaire-groups-multi.js';
import { openOrgPick } from '../sharing/org-pick-window.js';
import { pickFrom } from '../ui/pick-window.js';
import { redirect } from '../ui/redirect.js';

// Le groupe ne lit pas la table des fichiers (la plus lourde du document) : il n'a besoin que des règles, des tables et de leurs colonnes.
const READING = Object.freeze({ files: false });
export const RESUME = 'annuaire:group';

export class GroupsControl {
  #o;

  // opts : { t, container, inertTargets(), ask(opts) -> Promise<boolean>, notice(texte), port ({ doc: { fetchTable, applyUserActions } }), rights ({ reader,
  //   writer, manage }), schema() -> les tables du document, ou null, writeBlock() -> texte ou null, annuaires() -> Promise<les annuaires que la personne
  //   peut lire, sans les copies, ou null (la lecture a échoué : l'appelant l'a dit)>, createAnnuaire() -> Promise (la fenêtre « Nouvel annuaire »),
  //   levels(annuaire, phrase) -> Promise<vrai si le réglage est
  //   enregistré> (« Régler l'organigramme… » : le réglage de l'annuaire sur « Hiérarchie »), poste(annuaire, phrase) -> Promise<vrai si le réglage est
  //   enregistré> (« Choisir la colonne du poste… » : le réglage sur « Hiérarchie »),
  //   read(annuaire) -> Promise<{ tree, config, admin, merged, sub } ou null>
  //   }
  constructor(opts) { this.#o = opts; }

  // Les lignes de la table des groupes, ou null quand le partage n'est pas activé (la table n'existe pas).
  async rows() {
    try { return rowsOf(await this.#o.port.doc.fetchTable(GROUPS_TABLE)); } catch (error) { return null; }
  }

  // Combien de groupes de l'organigramme lisent cette table (le verrou en tient compte : leur protection ne se retire pas avec lui).
  async onTable(table) { return orgGroupsOn(await this.rows(), table).length; }

  // Les colonnes de poste que des groupes d'un poste lisent dans cette table (le verrou en tient compte : leur protection et la garde de création restent).
  async postColumns(table) { return posteColumnsOn(await this.rows(), table); }

  // Les groupes de l'organigramme de cette table (« Les personnes d'un groupe », « qui modifie les fiches ») : [{ name, node, scope }] avec le nœud et la
  // portée à garder dans le réglage (voir `readEditGroup`, js/annuaire/annuaire-config.js), ou null quand le partage n'est pas activé. Seul un groupe de CET
  // annuaire peut modifier ses fiches : ses personnes viennent de colonnes que la protection des groupes réserve aux propriétaires ; un groupe saisi ou lu
  // d'une autre table ne le garantirait pas.
  async choices(table) {
    const rows = await this.rows();
    return rows === null ? null : groupsOf(rows).filter(group => group.org && group.org.table === table && group.org.node)
      .map(group => ({ name: group.name, node: group.org.node, scope: group.org.scope }));
  }

  // Ce que le réglage de l'annuaire reçoit : pourquoi « Les personnes d'un groupe » est grisé (le texte, ou '') et la liste des groupes à choisir.
  forSetup(annuaire, admin) {
    return { why: admin ? '' : this.#o.t('an.opt.reGroupAdmin'), list: () => this.choices(annuaire.table), offer: off => this.#offerGroup(annuaire, off) };
  }

  // Jamais une impasse : la liste est vide (aucun groupe pour cet annuaire, ou le partage n'est pas activé) : le bouton « Créer un groupe… » (la fenêtre du
  // niveau, sur l'annuaire) ou « Activer le partage… ». Quand la première pose recharge la page, un réglage pas encore enregistré est perdu : la fenêtre le
  // dit.
  async #offerGroup(annuaire, off) {
    const { t, rights, notice } = this.#o;
    await redirect({ ask: this.#o.ask, t, title: t(off ? 'imp.share.title' : 'imp.group.title'), message: t(off ? 'an.opt.reGroupOff' : 'an.opt.reGroupNone'),
      note: t('imp.group.reload'), label: t(off ? 'imp.share.activate' : 'imp.group.create'), blocked: this.#o.writeBlock(),
      go: async () => {
        if (off) { const why = await rights.manage.activate('groups'); if (why) notice(why); return; }
        const data = await this.#o.read(annuaire);
        if (data) await this.create({ annuaire, data });
      } });
  }

  // Les groupes pour la fiche d'une personne : la liste (un propriétaire la lit), false (pas propriétaire : les adresses d'un groupe ne se lisent que de lui)
  // ou null (le partage n'est pas activé).
  async forFiche(admin) {
    if (!admin) return false;
    const rows = await this.rows();
    return rows === null ? null : groupsOf(rows);
  }

  // Ce qui empêche de créer un groupe depuis ce niveau : le texte, ou '' (voir `groupBlock`). `data` : ce que la fenêtre de l'annuaire montre.
  block(data) { return groupBlock(data, this.#o.writeBlock(), this.#o.t); }

  // La fenêtre du niveau, puis l'écriture. `annuaire` : { table, name } ; `data` : { tree, config } de cet annuaire ; `node` : le niveau choisi d'avance, ou
  // '' ;
  // `resume` : ce que GFS rouvre au retour du rechargement. Rend vrai quand quelque chose s'est écrit.
  async create({ annuaire, data, node = '', resume = RESUME }) {
    const { t } = this.#o;
    const blocked = this.block(data);
    if (blocked && blocked === t('an.grp.noLevels') && this.#o.levels) return this.#afterLevels({ annuaire, node, resume }, blocked);
    if (blocked) { this.#o.notice(blocked); return false; }
    const base = await this.#prepare();
    if (!base) return false;
    const { rows, raw, schema, say, have } = base;
    const here = { source: null };
    const choice = await openGroupWindow({ container: this.#o.container, inertTargets: this.#o.inertTargets, t, tree: data.tree, levels: data.config.levels,
      annuaire: annuaire.name, node, taken: takenNames(rows), pick: current => this.#pickMany({ annuaire, data }, here, current) });
    if (!choice) return false;
    if (choice.multi) return this.#saveMany({ source: here.source, choice, resume });
    const plan = planOrgGroup({ raw, groupRows: rows, groupColumns: have, table: annuaire.table, config: data.config, schema, ...choice, say });
    if (!plan.ok) return this.#refused(plan.reason);
    if (plan.rules && !(await this.#first(plan, { annuaire, say, groupAdds: GROUP_ORG_COLUMNS.filter(id => !have.has(id)) }))) return false;
    return this.#write(plan, { name: choice.name, say, resume });
  }

  // « Cocher plusieurs… » de la fenêtre du niveau (23/12) : le choix à cases de « Gérer les partages » (js/sharing/org-pick-window.js), sur l'organigramme de
  // CET annuaire. `here.source` garde ce que `#sourceFor` a lu (une seule lecture par fenêtre) ; `current` : { postes, people, follow } à rouvrir. Rend le
  // choix à garder (voir `multiChoice`), ou null quand la personne renonce ou que l'organigramme ne se lit pas (dit : jamais une impasse, le bouton qui règle
  // ce qui manque).
  async #pickMany({ annuaire, data }, here, current) {
    const { t } = this.#o;
    here.source ??= await this.#sourceFor(annuaire);
    const source = here.source;
    if (!source.ok || !source.org) {
      here.source = null;
      const fix = source.ok ? source.orgFix : source.fix;
      const why = source.ok ? t('orgpick.noLevels') : source.why;
      if (fix && (await this.#o.ask({ title: t('an.grp.multi.title'), message: why, confirmLabel: fix.label,
        cancelLabel: t('rights.ask.cancel') }))) await fix.run();
      else if (!fix) this.#o.notice(why);
      return null;
    }
    const org = source.org;
    const [postes, nodes] = [new Set(org.postes.map(poste => poste.id)), new Set(org.nodes.map(node => node.id))];
    const rows = new Set(org.people.map(person => person.row));
    const answer = await openOrgPick({ container: this.#o.container, inertTargets: this.#o.inertTargets, t, tree: org, okKey: 'orgpick.use',
      picked: { postes: current.postes.filter(id => postes.has(id)), follow: current.follow.filter(id => nodes.has(id)),
        people: current.people.filter(row => rows.has(row)) } });
    return answer ? multiChoice({ answer, orgTree: org, tree: data.tree, t }) : null;
  }

  // L'écriture d'un groupe d'après un choix à cases : un groupe de postes (les postes cochés, les services suivis, les adresses des personnes cochées).
  async #saveMany({ source, choice, resume }) {
    const { multi } = choice;
    const wanted = new Set(multi.people);
    const people = [...new Set(source.org.people.filter(person => wanted.has(person.row) && person.email).map(person => person.email))].join('\n');
    const done = await this.savePoste({ source, name: choice.name, people, ids: multi.postes, follow: multi.follow, resume });
    return Boolean(done);
  }

  // Les postes que le formulaire d'un groupe de « Gérer les partages » propose (23/12) : l'annuaire qui a une colonne « Poste » utilisable (le premier, quand
  // plusieurs en ont une), la liste de ses postes avec leurs titulaires, et les adresses de ses personnes (pour l'autocomplétion des adresses). Rend { ok:
  // true, annuaire, data, postes: [{ id, label, holders }], addresses, org (les postes et les personnes rangés dans l'organigramme, ou null) } ou { ok: false,
  // why (la phrase), fix?: { label, run } } : jamais une impasse, le bouton qui mène à « Créer un annuaire… » ou à « Choisir la colonne du poste… » ; `run`
  // rend vrai quand le réglage est fait (le formulaire relit alors les postes).
  async posteSource() {
    const { t } = this.#o;
    const found = await this.#o.annuaires();
    if (found === null) return { ok: false, why: t('an.pgrp.readFail') };
    if (!found.length) return { ok: false, why: t('an.grp.noAnnuaire'), fix: { label: t('imp.dir.create'),
      run: async () => Boolean(await this.#o.createAnnuaire()) } };
    const schema = await this.#o.schema();
    return schema ? this.#sourceFrom(found, schema) : { ok: false, why: t('an.opt.lockWhy.unreadable') };
  }

  // La même lecture, pour un seul annuaire (celui de la fenêtre du niveau) : voir `posteSource`.
  async #sourceFor(annuaire) {
    const schema = await this.#o.schema();
    return schema ? this.#sourceFrom([annuaire], schema) : { ok: false, why: this.#o.t('an.opt.lockWhy.unreadable') };
  }

  async #sourceFrom(found, schema) {
    const { t } = this.#o;
    const usable = await this.#usable(found, schema);
    if (usable.column) {
      const { annuaire, data, column } = usable;
      const read = await this.#postes(annuaire, column, { config: data.config, schema, data });
      // sans niveaux, pas d'organigramme à montrer : « Régler l'organigramme… » (jamais une impasse), que le formulaire propose au clic de son bouton
      const orgFix = read && !read.org && !data.config.levels.length && this.#o.levels ?
        { label: t('imp.levels.set'), run: () => this.#o.levels(annuaire, t('an.grp.noLevels')) } : undefined;
      return read ? { ok: true, annuaire, data, ...read, orgFix } : { ok: false, why: t('an.pgrp.readFail') };
    }
    const failed = usable.failed;
    const fix = failed && failed.annuaire && this.#o.poste ? { label: t('imp.poste.set'), run: () => this.#o.poste(failed.annuaire, failed.why) } : undefined;
    return { ok: false, why: failed ? failed.why : t('an.pgrp.readFail'), fix };
  }

  // Le premier annuaire dont la colonne « Poste » se lit : { annuaire, data, column } ; sinon { failed } : la première raison, et l'annuaire dont la colonne
  // est à régler (null quand l'annuaire ne peut pas porter de groupe : fusionné, copie, lecture seule).
  async #usable(found, schema) {
    const { t } = this.#o;
    let failed = null;
    for (const annuaire of found) {
      const data = await this.#o.read(annuaire);
      if (!data) continue;
      const blocked = groupBlock(data, this.#o.writeBlock(), t, { levels: false });
      const column = blocked ? null : posteColumn({ config: data.config, table: annuaire.table, schema });
      if (column && !column.why) return { annuaire, data, column };
      failed ??= { why: blocked || t(`an.pgrp.fail.${column.why}`), annuaire: blocked ? null : annuaire };
    }
    return { failed };
  }

  // L'écriture d'un groupe qui suit des postes, depuis le formulaire : `source` (ce que `posteSource` a rendu), `group` (le groupe qu'on modifie, ou null), son
  // nom, ses adresses (`people`) et les lignes des postes (`ids`). Même première pose que le groupe de l'organigramme (la protection de la colonne du poste et
  // la garde de création : un seul rechargement, la première fois). Rend { ok: true }, ou null quand la personne renonce ou qu'une fenêtre a dit ce qui ne va
  // pas (le formulaire reste ouvert avec sa saisie).
  async savePoste({ source, group = null, name, people = '', ids, follow = [], resume = 'manage:groups' }) {
    const base = await this.#prepare();
    if (!base) return null;
    const { rows, raw, schema, say, have } = base;
    const plan = planPosteGroup({ raw, groupRows: rows, groupColumns: have, table: source.annuaire.table, config: source.data.config, schema, name, ids, follow,
      people,
      id: group ? group.id : null, say });
    if (!plan.ok) { await this.#refused(plan.reason); return null; }
    const groupAdds = plan.group.filter(action => action[0] === 'AddColumn').map(action => action[2]);
    if (plan.rules && !(await this.#first(plan, { annuaire: source.annuaire, say, groupAdds }))) return null;
    return (await this.#write(plan, { name, say, resume })) ? { ok: true } : null;
  }

  // Ce que les deux gestes lisent avant leur fenêtre : { rows (les groupes), raw (les règles), schema, say (la note de chaque règle), have (les colonnes de la
  // table des groupes) }, ou null (la raison est dite à la personne).
  async #prepare() {
    const { t } = this.#o;
    const rows = await this.rows();
    if (rows === null) { await this.#inactive(); return null; }
    const raw = await this.#o.rights.reader.raw(READING);
    const schema = raw ? await this.#o.schema() : null;
    if (!schema) { if (!raw) this.#o.notice(t('an.opt.lockWhy.unreadable')); return null; }
    return { rows, raw, schema, say: key => t(`an.lock.note.${key}`),
      have: new Set(((schema[GROUPS_TABLE] || {}).columns || []).map(column => column.id)) };
  }

  // Les postes avec leurs titulaires (voir `posteChoices`) et les adresses des personnes : la table des postes et celle des personnes se lisent en entier, par
  // un propriétaire prouvé ; null (dit) quand une lecture échoue.
  async #postes(annuaire, found, { config, schema, data }) {
    const { port, notice, t } = this.#o;
    try {
      const [posts, people] = await Promise.all([port.doc.fetchTable(found.table), port.doc.fetchTable(annuaire.table)]);
      const mail = keyPath(config.email).length === 1 ? columnOf(schema, annuaire.table, keyPath(config.email)[0]) : null;
      const rows = rowsOf(people);
      const addresses = mail ? [...new Set(rows.map(row => String(row[mail.id] || '').trim().toLowerCase()).filter(Boolean))].sort() : [];
      const name = keyPath(config.name).length === 1 ? columnOf(schema, annuaire.table, keyPath(config.name)[0]) : null;
      const postes = posteChoices({ postRows: rowsOf(posts), people: rows, column: found.column, label: found.label, who: name ? name.id : '',
        mail: mail ? mail.id : '' });
      return { postes, addresses, org: this.#orgOf({ annuaire, found, config, schema, data, tables: { [found.table]: posts, [annuaire.table]: people },
        postes }) };
    } catch (error) {
      console.error('GFS : les postes ne se lisent pas', error);
      notice(t('an.pgrp.readFail'));
      return null;
    }
  }

  // Les postes et les personnes rangés dans l'organigramme de l'annuaire (« Choisir dans l'organigramme », js/annuaire/annuaire-poste-tree.js) ; null quand
  // l'annuaire n'a aucun niveau ou que le rangement échoue : le bouton du formulaire reste là, grisé, avec sa raison.
  #orgOf({ annuaire, found, config, schema, data, tables, postes }) {
    if (!config.levels.length) return null;
    try {
      return posteTree({ people: data.people, config, schema, data: { ...data.data, ...tables }, table: annuaire.table, column: found.column,
        posteTable: found.table, postes, rootName: annuaire.name });
    } catch (error) {
      console.error('GFS : l\'organigramme des postes ne se range pas', error);
      return null;
    }
  }

  // Jamais une impasse : un annuaire sans niveau propose « Régler l'organigramme… » ; les niveaux posés, l'annuaire se relit et le groupe reprend là où il
  // était (sans niveau enregistré, la question se repose : la personne la ferme quand elle veut).
  async #afterLevels({ annuaire, node, resume }, message) {
    if (!(await this.#o.levels(annuaire, message))) return false;
    const next = await this.#reread(annuaire);
    return next ? this.create({ ...next, node, resume }) : false;
  }

  // L'annuaire relu après un réglage : { annuaire, data }, ou null.
  async #reread(annuaire) {
    const fresh = ((await this.#o.annuaires()) || []).find(each => each.row === annuaire.row);
    const data = fresh ? await this.#o.read(fresh) : null;
    return data ? { annuaire: fresh, data } : null;
  }

  // Depuis « Gérer les partages » : l'annuaire se choisit d'abord (une liste avec recherche ; un seul annuaire, aucun choix), puis la fenêtre du niveau, sans
  // niveau choisi d'avance. Rend vrai quand quelque chose s'est écrit.
  async fromManage() {
    const { t } = this.#o;
    const found = await this.#o.annuaires();
    if (found === null) return false;
    if (!found.length) return this.#offerDirectory();
    const row = found.length === 1 ? found[0].row : await pickFrom({ container: this.#o.container, inertTargets: this.#o.inertTargets, t,
      title: t('an.grp.which'),
      items: found.map(each => ({ value: String(each.row), label: each.name, glyph: 'annuaire' })), none: t('an.noneFound') });
    if (row === null) return false;
    const annuaire = found.find(each => String(each.row) === String(row));
    const data = annuaire ? await this.#o.read(annuaire) : null;
    if (!data) return false;
    // la fenêtre se rouvre sur l'onglet « Groupes » après le rechargement
    return this.create({ annuaire, data, resume: 'manage:groups' });
  }

  // Jamais une impasse : un document sans annuaire propose « Créer un annuaire… » (la fenêtre « Nouvel annuaire »), puis la personne revient ici, au choix du
  // niveau du groupe ; si elle renonce à l'annuaire, rien de plus ne lui est demandé.
  async #offerDirectory() {
    const { t } = this.#o;
    const made = await redirect({ ask: this.#o.ask, t, title: t('imp.dir.title'), message: t('an.grp.noAnnuaire'), label: t('imp.dir.create'),
      blocked: this.#o.writeBlock(), go: () => this.#o.createAnnuaire() });
    if (!made) return false;
    const found = await this.#o.annuaires();
    return found && found.length ? this.fromManage() : false;
  }

  // La première pose : ce que GFS ajoute avant d'écrire quoi que ce soit. Rend vrai quand la personne accepte.
  #first(plan, { annuaire, say, groupAdds }) {
    const { t } = this.#o;
    return openPoseWindow({ container: this.#o.container, inertTargets: this.#o.inertTargets, t, plan, annuaire: annuaire.name,
      codes: codes(plan.spec, lockResources(plan.spec, say), { t }), groupAdds });
  }

  // L'écriture : les colonnes d'aide et la ligne du groupe, puis les règles (relues au moment même : rien n'est envoyé d'un plan périmé).
  async #write(plan, { name, say, resume }) {
    const { t, rights } = this.#o;
    try { await this.#o.port.doc.applyUserActions([...plan.helpers, ...plan.group]); } catch (error) {
      return this.#failed(String((error && error.message) || error).slice(0, 300));
    }
    if (!plan.rules) { this.#o.notice(t('an.grp.done', { name })); return true; }
    const result = await rights.writer.applyWith(existing => planLock(existing, plan.spec, say), resume, READING);
    if (result.ok) { if (result.written === false) this.#o.notice(t('an.grp.done', { name })); return true; }
    return this.#failed(result.message || '', true);
  }

  // Un échec se dit dans une fenêtre. Après la ligne du groupe, le dire : sans sa protection, le groupe n'est pas encore sûr.
  async #failed(message, grouped = false) {
    const { t } = this.#o;
    const text = message ? t('an.lock.failed', { message }) : t('an.lock.stale');
    await this.#o.ask({ title: t('an.grp.failedTitle'), message: grouped ? `${text} ${t('an.grp.failedGrouped')}` : text, confirmLabel: t('rights.ask.ok') });
    return false;
  }

  // Un plan refusé : la phrase de la raison.
  async #refused(reason) {
    const { t } = this.#o;
    await this.#o.ask({ title: t('an.grp.failedTitle'), message: t(`an.grp.fail.${reason}`), confirmLabel: t('rights.ask.ok') });
    return false;
  }

  // Le partage n'est pas activé : les groupes en sont une partie. Jamais une impasse : « Gérer les partages » propose de l'activer.
  async #inactive() {
    const { t, rights } = this.#o;
    const yes = await this.#o.ask({ title: t('an.grp.off.title'), message: t('an.grp.off.message'), confirmLabel: t('an.grp.off.confirm'),
      cancelLabel: t('rights.ask.cancel'), safeFirst: true });
    if (yes) void rights.manage.open('groups');
    return false;
  }
}
