// « Personnes d'un groupe » du réglage de l'annuaire (03/12, suite des groupes de l'organigramme : « qui modifie les fiches » accepte un groupe) : la ligne du
// formulaire (grisée avec sa raison, jamais masquée), la liste des groupes de l'organigramme de CET annuaire, et ce que le choix écrit dans le brouillon (le nom,
// le nœud et la portée). Du code pur sur un faux hôte ; le vrai clic, la liste à 700 × 400 et l'enregistrement se mesurent dans le vrai Grist
// (labo/run-groupes-organigramme-ui.mjs, section 9).
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDocument } from './fake-dom.mjs';
import { createI18n } from '../js/i18n/i18n.js';

installFakeDocument();

const { readConfig } = await import('../js/annuaire/annuaire-config.js');
const { groupRow, groupItems, chooseGroup, nodePath } = await import('../js/annuaire/annuaire-setup-group.js');

const US = '\u001f';
const FIN = { name: 'Pôle A › Finances', node: `${US}0:Pôle A${US}1:Finances`, scope: 'below' };
const RENAMED = { name: 'Les comptables', node: `${US}0:Pôle A${US}1:Finances`, scope: 'only' };
const walk = (node, found = []) => { found.push(node); for (const child of node.children || []) if (typeof child !== 'string') walk(child, found); return found; };
const button = row => walk(row).find(each => each.dataset && each.dataset.fk === 'oe:group');

function host({ edit = {}, groups, language = 'fr', pick = async () => null } = {}) {
  const calls = [];
  const { t } = createI18n(language);
  return { calls, t, draft: { config: readConfig({ name: 'Nom', edit }) }, groups, changed: () => calls.push('changed'), focus: key => calls.push(`focus:${key}`),
    list: async options => { calls.push({ list: options }); return pick(options); } };
}
const open = (...rows) => ({ why: '', list: async () => rows });

test('le chemin lisible d\'un nœud va du premier niveau au dernier', () => {
  assert.equal(nodePath(FIN.node), 'Pôle A › Finances');
  assert.equal(nodePath(''), '');
});

test('la ligne est là, ouverte, et dit « — Choisir … — » tant qu\'aucun groupe n\'est choisi', () => {
  const h = host({ groups: open(FIN) });
  const choice = button(groupRow(h));
  assert.notEqual(choice.attrs['aria-disabled'], 'true');
  assert.ok(choice.textContent.includes(h.t('an.set.choose')));
});

test('la ligne choisie porte le nom du groupe', () => {
  const h = host({ edit: { group: FIN }, groups: open(FIN) });
  assert.ok(button(groupRow(h)).textContent.includes(FIN.name));
});

test('grisée, jamais masquée : annuaire pas encore enregistré, ou personne qui n\'est pas propriétaire : chaque raison est dite', () => {
  const unsaved = host({ groups: null });
  assert.equal(button(groupRow(unsaved)).attrs['aria-disabled'], 'true');
  assert.equal(button(groupRow(unsaved)).attrs.title, unsaved.t('an.opt.reGroupNew'));
  const guest = host({ groups: { why: 'Réservé aux propriétaires', list: async () => [] } });
  assert.equal(button(groupRow(guest)).attrs['aria-disabled'], 'true');
  assert.equal(button(groupRow(guest)).attrs.title, 'Réservé aux propriétaires');
  assert.ok(walk(groupRow(guest)).some(each => typeof each.textContent === 'string' && each.textContent === 'Réservé aux propriétaires'), 'la raison est écrite sous la ligne');
});

test('la liste : le chemin n\'est répété que lorsque le nom a changé ; « ce niveau seulement » le dit', () => {
  const { t } = createI18n('fr');
  const [kept, renamed] = groupItems([FIN, RENAMED], { name: '' }, t);
  assert.equal(kept.hint, '', 'le nom proposé est le chemin : le répéter n\'apprend rien');
  assert.equal(renamed.hint, `Pôle A › Finances ${t('an.grp.onlyTag')}`);
  assert.equal(kept.value, `use:${FIN.name}`);
});

test('la liste propose « — Aucune — » seulement quand un groupe est choisi, et garde le groupe choisi qui n\'existe plus (la personne le remplace ou le retire)', () => {
  const { t } = createI18n('fr');
  assert.deepEqual(groupItems([FIN], { name: '' }, t).map(item => item.value), [`use:${FIN.name}`]);
  const chosen = groupItems([FIN], { name: FIN.name }, t);
  assert.deepEqual(chosen.map(item => item.value), ['none', `use:${FIN.name}`]);
  const gone = groupItems([FIN], { name: 'Supprimé' }, t);
  assert.deepEqual(gone.map(item => item.value), ['none', `use:${FIN.name}`, 'use:Supprimé']);
  assert.equal(gone[2].hint, t('an.opt.reGroupGone'));
  assert.deepEqual(groupItems(null, { name: '' }, t), [], 'le partage n\'est pas activé : aucun groupe à proposer');
});

test('choisir un groupe copie son nom, son nœud et sa portée dans le brouillon, prévient et garde le clavier sur la ligne', async () => {
  const h = host({ groups: open(FIN, RENAMED), pick: async () => `use:${RENAMED.name}` });
  await chooseGroup(h);
  assert.deepEqual(h.draft.config.edit.group, { name: RENAMED.name, node: RENAMED.node, scope: 'only' });
  assert.deepEqual(h.calls.filter(call => typeof call === 'string'), ['changed', 'focus:oe:group']);
});

test('« Aucune » retire le groupe ; renoncer ne change rien ; un groupe qui n\'existe plus ne change rien non plus', async () => {
  const none = host({ edit: { group: FIN }, groups: open(FIN), pick: async () => 'none' });
  await chooseGroup(none);
  assert.deepEqual(none.draft.config.edit.group, { name: '', node: '', scope: 'below' });
  const cancelled = host({ edit: { group: FIN }, groups: open(FIN), pick: async () => null });
  await chooseGroup(cancelled);
  assert.equal(cancelled.draft.config.edit.group.name, FIN.name);
  assert.deepEqual(cancelled.calls.filter(call => typeof call === 'string'), []);
  const vanished = host({ edit: { group: FIN }, groups: open(FIN), pick: async () => 'use:Supprimé' });
  await chooseGroup(vanished);
  assert.equal(vanished.draft.config.edit.group.name, FIN.name);
  assert.deepEqual(vanished.calls.filter(call => typeof call === 'string'), []);
});

test('grisé : le geste n\'ouvre pas la liste (annuaire pas enregistré, personne qui n\'est pas propriétaire)', async () => {
  for (const groups of [null, { why: 'Réservé aux propriétaires', list: async () => [FIN] }]) {
    const h = host({ groups, pick: async () => `use:${FIN.name}` });
    await chooseGroup(h);
    assert.equal(h.draft.config.edit.group.name, '');
    assert.deepEqual(h.calls, []);
  }
});

test('sans partage activé, la liste le dit (« activez le partage ») au lieu de se taire', async () => {
  const h = host({ groups: { why: '', list: async () => null } });
  await chooseGroup(h);
  const { list } = h.calls[0];
  assert.equal(list.none, h.t('an.opt.reGroupOff'));
  assert.deepEqual(list.items, []);
});
