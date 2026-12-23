// « Accès d'une personne », lot 3 (22/12 ; contrats 11.7, point 13.s) : ce que le contrôleur fait de « Tout transférer à… », « Retirer tous ses accès… » et du
// retour en
// arrière : choisir l'autre personne, lire les tables, montrer l'aperçu (js/sharing/transfer-window.js), écrire en UNE `applyUserActions` (avec la ligne qui
//   garde l'état d'avant), relire, revenir en arrière. Réservé aux propriétaires (l'auteur des fichiers et le rangement de « Moi » ne s'écrivent que par eux :
//   mesuré, faits vérifiés 352). Le plan est js/sharing/transfer-plan.js, le retour js/sharing/transfer-undo.js : ici, rien ne se décide.

import { ask } from '../ui/ask-window.js';
import { rowsOf } from '../rights/rights.js';
import { authorTargets } from './authorless.js';
import { GROUPS_TABLE, SHARES_TABLE } from './sharing-model.js';
import { FILING, planTransfer, statsOf } from './transfer-plan.js';
import { planUndo, readReprises, repriseRecord, reprisesToDrop } from './transfer-undo.js';
import { openTransfer } from './transfer-window.js';
import { openReprises } from './transfer-list-window.js';

// Au-delà, l'état d'avant ne tient plus raisonnablement dans une cellule : la reprise s'écrit, sans retour en arrière (l'aperçu le dit).
const MAX_STEPS = 4000;

export class TransferControl {
  #o;

  // opts : { t, locale(), container, inertTargets, port, rangement?, targets(), identity(), rows(table), write(actions) → { ok, message? }, people
  //   (PeopleControl), choose(state, options),
  //   ask?(options), openTransferWindow?(options), openRepriseWindow?(options) (les fenêtres ; par défaut js/sharing/transfer-window.js et
  //   transfer-list-window.js) }
  constructor(opts) { this.#o = opts; }

  async #fetch(table) {
    try { return await this.#o.port.doc.fetchTable(table); } catch (error) { return null; }
  }

  // Ce que le plan lit, relu à chaque fois : les partages, les groupes, le rangement, les tables de fichiers. Null quand les partages ou les groupes ne se
  // lisent pas.
  async #read() {
    const targets = this.#o.targets();
    const [shares, groups, filing] = await Promise.all([SHARES_TABLE, GROUPS_TABLE, FILING].map(table => this.#fetch(table)));
    if (!shares || !groups) return null;
    const tables = {};
    for (const target of authorTargets(targets)) {
      const data = await this.#fetch(target.table);
      if (data) tables[target.table] = data;
    }
    return { shares: rowsOf(shares), groupRows: rowsOf(groups), filing: filing ? rowsOf(filing) : [], keepable: Boolean(filing && 'Value' in filing), tables,
      targets };
  }

  // Le rangement n'a pas la table ou la colonne qui garde l'état d'avant : on les demande (avec l'accord de la personne, comme pour tout rangement), sinon la
  // reprise se fait sans retour en arrière (l'aperçu le dit).
  async #ensured(data) {
    if (data.keepable || !this.#o.rangement) return data;
    try { await this.#o.rangement.writeChoices(() => []); } catch (error) { return data; }
    return (await this.#read()) || data;
  }

  #plan(data, ctx, options) {
    return planTransfer({ mode: ctx.mode, from: ctx.from, to: ctx.to, operator: this.#o.identity ? this.#o.identity() : '', shares: data.shares,
      groupRows: data.groupRows,
      filing: data.filing, targets: data.targets, tables: data.tables, options });
  }

  #pair(data, ctx) {
    const of = person => statsOf({ person, shares: data.shares, groupRows: data.groupRows, targets: data.targets, tables: data.tables });
    return { from: of(ctx.from), to: ctx.to ? of(ctx.to) : null };
  }

  // Le geste entier. Rend null quand la personne renonce (aucune écriture), { ok: false, message } quand rien ne peut se faire, { ok: true } quand quelque
  // chose a été écrit ou défait (la fenêtre « Personnes » se relit).
  async run(state, view, mode) {
    const { t } = this.#o;
    const from = view.person;
    const to = mode === 'transfer' ? await this.#o.choose(state, { title: t('transfer.pick.title'), text: t('transfer.pick.text', { person: from }),
      skip: [from] }) : '';
    if (mode === 'transfer' && !to) return null;
    let data = await this.#read();
    if (!data) return { ok: false, message: t('transfer.unreadable') };
    const ctx = { mode, from, to: to || '' };
    let last = null;
    const commit = async (shown, options) => {
      let fresh = await this.#read();
      if (fresh && !fresh.keepable) fresh = await this.#ensured(fresh);
      if (!fresh) return { ok: false, message: t('transfer.unreadable') };
      const plan = this.#plan(fresh, ctx, options);
      if (!plan.ok || JSON.stringify(plan.actions) !== JSON.stringify(shown.actions)) { data = fresh; return { stale: true }; }
      const written = await this.#write(fresh, ctx, plan);
      if (written.ok) { data = written.data || fresh; last = written.at; }
      return written;
    };
    const undo = async () => this.#undoAt(ctx, last);
    const done = await (this.#o.openTransferWindow || openTransfer)({ container: this.#o.container, inertTargets: this.#o.inertTargets, t,
      locale: this.#o.locale ? this.#o.locale() : 'fr',
      ctx,
      handRules: view.handRules || [], label: this.#o.people.labeller(state, data.filing),
      plan: options => this.#plan(data, ctx, options), commit, undo, maxSteps: MAX_STEPS });
    return done ? { ok: true } : null;
  }

  // L'écriture : le plan, plus la ligne qui garde l'état d'avant (et le retrait des plus anciennes), en une seule fois.
  async #write(data, ctx, plan) {
    const keep = data.keepable && plan.steps.length <= MAX_STEPS;
    const at = new Date().toISOString();
    const actions = [...plan.actions];
    if (keep) {
      actions.push(['AddRecord', FILING, null, repriseRecord({ at, by: this.#o.identity ? this.#o.identity() : '', from: ctx.from, to: ctx.to, mode: ctx.mode,
        total: plan.total, steps: plan.steps })]);
      const old = reprisesToDrop(data.filing);
      if (old.length) actions.push(old.length === 1 ? ['RemoveRecord', FILING, old[0]] : ['BulkRemoveRecord', FILING, old]);
    }
    const answer = await this.#o.write(actions);
    if (!answer.ok) return answer;
    const after = await this.#read();
    return { ok: true, at, kept: keep, total: plan.total, before: this.#pair(data, ctx), after: after ? this.#pair(after, ctx) : null, data: after };
  }

  // Les lignes lues d'à présent des tables qu'une reprise a touchées (pour savoir ce qui a changé depuis).
  #currentRows(data, saved) {
    const current = { [SHARES_TABLE]: data.shares, [GROUPS_TABLE]: data.groupRows, [FILING]: data.filing };
    for (const table of new Set(saved.steps.map(step => step.t))) {
      if (current[table] || !data.tables[table]) continue;
      const wanted = new Set(saved.steps.filter(step => step.t === table).map(step => step.id));
      const columns = [...new Set(saved.steps.filter(step => step.t === table && step.k === 'set').flatMap(step => Object.keys(step.c)))];
      const source = data.tables[table];
      current[table] = source.id.map((id, i) => ({ id, ...Object.fromEntries(columns.filter(column => Array.isArray(source[column])).map(column =>
        [column, source[column][i]])) }))
        .filter(row => wanted.has(row.id));
    }
    return current;
  }

  #when(at) {
    try { return new Intl.DateTimeFormat(this.#o.locale ? this.#o.locale() : 'fr', { dateStyle: 'short', timeStyle: 'short' }).format(new Date(at)); }
      catch (error) { return String(at); }
  }

  // Les reprises gardées (les plus récentes d'abord), lues d'un propriétaire.
  async reprises() {
    const data = await this.#read();
    return data ? readReprises(data.filing) : null;
  }

  async #undoAt(ctx, at) {
    const found = (await this.reprises() || []).find(item => item.at === at);
    return found ? this.undo(found, false) : { ok: false, message: this.#o.t('transfer.unreadable') };
  }

  // Revenir en arrière : ce qui n'a pas changé depuis revient, le reste se dit et reste tel quel. `confirm` : poser la question d'abord (la liste des
  // reprises) ; la fenêtre d'une reprise qui vient de s'écrire l'a déjà posée en montrant son bouton.
  async undo(saved, confirm = true) {
    const { t } = this.#o;
    const data = await this.#read();
    if (!data) return { ok: false, message: t('transfer.unreadable') };
    const plan = planUndo(saved, this.#currentRows(data, saved));
    const when = this.#when(saved.at);
    if (confirm) {
      const message = plan.restored ? [t('transfer.undo.message', { n: plan.restored, when }), plan.skipped.length ?
        t('transfer.undo.skipped', { n: new Set(plan.skipped.map(item => `${item.table}#${item.id}`)).size }) : ''].filter(Boolean).join(' ') :
          t('transfer.undo.nothing', { when });
      const yes = await (this.#o.ask || ask)({ container: this.#o.container, inertTargets: this.#o.inertTargets, title: t('transfer.undo.title'), message,
        confirmLabel: t('transfer.undo.confirm'), cancelLabel: t('rights.ask.cancel'), safeFirst: true });
      if (!yes) return null;
    }
    const answer = await this.#o.write([...plan.actions, ['RemoveRecord', FILING, saved.id]]);
    if (!answer.ok) return answer;
    return { ok: true, restored: plan.restored, skipped: new Set(plan.skipped.map(item => `${item.table}#${item.id}`)).size };
  }

  // La liste des dernières reprises, avec « Annuler cette reprise » ; rend { ok: true } quand une reprise a été annulée (la fenêtre « Personnes » se relit),
  // null sinon.
  async list() {
    const items = await this.reprises();
    if (items === null) return { ok: false, message: this.#o.t('transfer.unreadable') };
    const done = await (this.#o.openRepriseWindow || openReprises)({ container: this.#o.container, inertTargets: this.#o.inertTargets, t: this.#o.t,
      locale: this.#o.locale ? this.#o.locale() : 'fr',
      items, when: at => this.#when(at), undo: saved => this.undo(saved), reload: () => this.reprises() });
    return done ? { ok: true } : null;
  }
}
