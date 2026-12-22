// « Accès d'une personne », lot 2 (22/12 ; contrats 11.7, point 13.q) : les gestes « Retirer », « Remplacer par… », « Retirer du groupe », « Exception : aucun
// accès ici » de l'onglet « Personnes ». Chacun relit la ligne au geste (jamais l'état d'il y a dix minutes), dit ce qui va s'écrire dans une question du
// widget, puis écrit en UNE `applyUserActions` ; l'onglet relit alors la personne (aucun calcul de droit ici : js/sharing/people-plan.js dit les lignes, Grist
// les droits). Un geste qu'une personne n'a pas le droit de faire est grisé dans l'onglet, avec sa raison ; ici, le refus est dit une seconde fois (la ligne a
// pu changer).

import { ask } from '../ui/ask-window.js';
import { GROUPS_TABLE, SHARES_TABLE, groupsOf } from './sharing-model.js';
import { lineOf } from './people-model.js';
import { canEditGroup, canWriteLine, givenLost, planException, planExceptionRemove, planGroupMember, planRemoveLine, planReplaceLine } from './people-plan.js';

const lower = value => String(value ?? '').trim().toLowerCase();

export class PeopleActions {
  #o;

  // opts : { t, container, inertTargets, ask?(options), choose(state, { title, text, skip }) → l'adresse choisie ou null, write(actions) → { ok, message? },
  //   rows(table) → les lignes lues (ou null), identity() }
  constructor(opts) { this.#o = opts; }

  #say(key, values) { return { ok: false, message: this.#o.t(key, values) }; }

  #ask(title, message, confirm) {
    const { container, inertTargets, t } = this.#o;
    return (this.#o.ask || ask)({ container, inertTargets, title, message: message.filter(Boolean).join(' '), confirmLabel: confirm,
      cancelLabel: t('rights.ask.cancel'),
      safeFirst: true });
  }

  // La ligne d'à présent (relue) ; `{ answer }` quand elle a changé ou ne se lit plus : rien ne s'écrit d'après ce qu'on ne connaît plus.
  async #fresh(line, person) {
    const rows = await this.#o.rows(SHARES_TABLE);
    if (!rows) return { answer: this.#say('manage.unreadable') };
    const found = rows.find(row => row.id === line.id);
    const now = found ? lineOf(found) : null;
    if (!now || now.target !== line.target || now.whoL !== lower(person)) return { answer: this.#say('people.act.stale') };
    return { line: now, rows };
  }

  // Un geste : { kind: 'remove' | 'replace', line, label } (une ligne), { kind: 'group-remove' | 'group-replace', group } (un groupe tapé),
  // { kind: 'exception' | 'exception-remove', space } (un espace de la vue). Rend { ok, message? } ou null quand la personne renonce.
  run(state, view, act) {
    const handlers = { remove: () => this.#remove(state, view, act), replace: () => this.#replace(state, view, act),
      'group-remove': () => this.#group(state, view, act, false), 'group-replace': () => this.#group(state, view, act, true),
      exception: () => this.#exception(state, view, act), 'exception-remove': () => this.#exceptionRemove(state, view, act) };
    return handlers[act.kind] ? handlers[act.kind]() : Promise.resolve(this.#say('people.act.unknown'));
  }

  async #remove(state, view, { line, label }) {
    const { t } = this.#o;
    const fresh = await this.#fresh(line, view.person);
    if (fresh.answer) return fresh.answer;
    if (!canWriteLine(state, fresh.line)) return this.#say('people.act.denied');
    const now = fresh.line;
    const lost = givenLost(now, view.given);
    const mine = lower(this.#o.identity ? this.#o.identity() : '') === view.person && now.right === 'admin';
    const values = { what: label, right: t(`share.right.${now.right}`), person: view.person, n: lost };
    const yes = await this.#ask(t('people.remove.title'), [t('people.remove.message', values), lost ? t('people.remove.lost', values) : '',
      mine ? t('people.remove.self') : ''], t('people.remove.confirm'));
    return yes ? this.#o.write(planRemoveLine(now).actions) : null;
  }

  async #replace(state, view, { line, label }) {
    const { t } = this.#o;
    const first = await this.#fresh(line, view.person);
    if (first.answer) return first.answer;
    if (!canWriteLine(state, first.line)) return this.#say('people.act.denied');
    const to = await this.#o.choose(state, { title: t('people.replace.pick', { person: view.person }),
      text: t('people.replace.pickText', { person: view.person }),
      skip: [view.person] });
    if (!to) return null;
    // La ligne se relit après le choix : la liste peut rester ouverte longtemps.
    const fresh = await this.#fresh(line, view.person);
    if (fresh.answer) return fresh.answer;
    const plan = planReplaceLine({ line: fresh.line, to, shares: fresh.rows });
    if (!plan.ok) return this.#say(`people.act.${plan.reason}`, { to, what: label });
    const lost = givenLost(fresh.line, view.given);
    const values = { what: label, right: t(`share.right.${fresh.line.right}`), person: view.person, to,
      best: t(`share.right.${plan.merge ? plan.merge.right : fresh.line.right}`), n: lost };
    const yes = await this.#ask(t('people.replace.title', values), [t(plan.merge ? 'people.replace.merge' : 'people.replace.message', values),
      lost ? t('people.remove.lost', values) : ''], t('people.replace.confirm'));
    return yes ? this.#o.write(plan.actions) : null;
  }

  // Le groupe d'à présent, relu : { group } (avec les adresses tapées) ou { answer }.
  async #freshGroup(state, group) {
    if (!canEditGroup(state, { origin: group.origin })) return { answer: this.#say(state.owner === true ? 'people.act.table' : 'people.act.owners') };
    const rows = await this.#o.rows(GROUPS_TABLE);
    if (!rows) return { answer: this.#say('manage.unreadable') };
    const row = rows.find(item => item.id === group.id);
    return row ? { group: { ...group, ...groupsOf([row])[0] } } : { answer: this.#say('people.act.stale') };
  }

  async #group(state, view, { group }, replace) {
    const { t } = this.#o;
    const first = await this.#freshGroup(state, group);
    if (first.answer) return first.answer;
    const to = replace ? await this.#o.choose(state, { title: t('people.replace.pick', { person: view.person }), skip: [view.person],
      text: t('people.group.replace.pickText', { person: view.person, name: group.name }) }) : null;
    if (replace && !to) return null;
    const fresh = replace ? await this.#freshGroup(state, group) : first;
    if (fresh.answer) return fresh.answer;
    const plan = planGroupMember({ group: fresh.group, person: view.person, to });
    if (!plan.ok) return this.#say('people.act.stale');
    const values = { person: view.person, to, name: group.name, n: group.opens };
    const message = replace ? t(plan.already ? 'people.group.replace.merged' : 'people.group.replace.message', values) :
      t('people.group.remove.message', values);
    const yes = await this.#ask(t(replace ? 'people.group.replace.title' : 'people.group.remove.title', values), [message],
      t(replace ? 'people.group.replace.confirm' : 'people.group.remove.confirm'));
    return yes ? this.#o.write(plan.actions) : null;
  }

  async #spaceLine(state, view, space) {
    const rows = await this.#o.rows(SHARES_TABLE);
    if (!rows) return { answer: this.#say('manage.unreadable') };
    const lines = rows.map(lineOf).filter(line => line.kind === 'space' && line.space === space.key && line.whoL === view.person);
    return { direct: lines.find(line => line.right !== 'aucun') || null, exception: lines.find(line => line.right === 'aucun') || null };
  }

  async #exception(state, view, { space }) {
    const { t } = this.#o;
    if (!canWriteLine(state, { kind: 'space', space: space.key })) return this.#say('people.act.denied');
    const fresh = await this.#spaceLine(state, view, space);
    if (fresh.answer) return fresh.answer;
    const plan = planException({ space: { ...space, direct: fresh.direct, exception: fresh.exception }, person: view.person });
    if (!plan.ok) return this.#say('people.act.already', { name: space.name });
    const values = { person: view.person, name: space.name, right: plan.replaces ? t(`share.right.${plan.replaces.right}`) : '' };
    const yes = await this.#ask(t('people.exception.title', values), [t('people.exception.message', values),
      plan.replaces ? t('people.exception.replaces', values) : ''], t('people.exception.confirm'));
    return yes ? this.#o.write(plan.actions) : null;
  }

  async #exceptionRemove(state, view, { space }) {
    const { t } = this.#o;
    if (!canWriteLine(state, { kind: 'space', space: space.key })) return this.#say('people.act.denied');
    const fresh = await this.#spaceLine(state, view, space);
    if (fresh.answer) return fresh.answer;
    const plan = planExceptionRemove({ space: { exception: fresh.exception } });
    if (!plan.ok) return this.#say('people.act.stale');
    const values = { person: view.person, name: space.name };
    const yes = await this.#ask(t('people.exception.remove.title'), [t('people.exception.remove.message', values)], t('people.exception.remove.confirm'));
    return yes ? this.#o.write(plan.actions) : null;
  }
}
