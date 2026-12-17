// Les liens « Écrire » d'une personne (sa fiche, sa carte « Vitrine », une démarche du guide) : l'adresse vient du document, donc d'une personne ; elle est protégée comme
// celles d'un groupe (js/annuaire/annuaire-mail.js, `mailHref`). Sans cela, « a@b.fr?bcc=x@y.fr » faisait un lien `mailto:a@b.fr?bcc=x@y.fr` : un destinataire de plus, en copie
// cachée, que la personne ne voit pas (audit du 15/12). Les quatre endroits sont rendus pour de bon (doublure de DOM) et leurs liens lus.
import { test } from 'node:test';
import assert from 'node:assert/strict';
import { installFakeDocument } from './fake-dom.mjs';
import { createI18n } from '../js/i18n/i18n.js';

installFakeDocument();

const { mailHref } = await import('../js/annuaire/annuaire-mail.js');
const { fiche } = await import('../js/annuaire/annuaire-panes.js');
const { cardFactory } = await import('../js/annuaire/annuaire-vitrine.js');
const { LOOK_DEFAULT } = await import('../js/annuaire/annuaire-look.js');
const { contactsPane } = await import('../js/guide/guide-panes.js');

const { t } = createI18n('fr');
const TRAP = 'a@b.fr?bcc=x@y.fr';
const SAFE = 'mailto:a@b.fr%3Fbcc%3Dx@y.fr';

// Les liens `mailto:` d'un arbre de nœuds, dans l'ordre.
function mailLinks(node, found = []) {
  if (!node || typeof node === 'string') return found;
  const href = node.attrs && node.attrs.href;
  if (typeof href === 'string' && href.startsWith('mailto:')) found.push(href);
  for (const child of node.children || []) mailLinks(child, found);
  return found;
}

test('mailHref : « @ » reste lisible, tout ce qui ouvrirait un champ de plus est protégé ; sans adresse, rien', () => {
  assert.equal(mailHref('camille.durand@exemple.fr'), 'mailto:camille.durand@exemple.fr');
  assert.equal(mailHref(TRAP), SAFE);
  assert.equal(mailHref('a@b.fr&cc=x@y.fr'), 'mailto:a@b.fr%26cc%3Dx@y.fr');
  assert.equal(mailHref('a@b.fr,c@d.fr'), 'mailto:a@b.fr%2Cc@d.fr', 'une virgule n\'ajoute pas de destinataire');
  assert.equal(mailHref(' a@b.fr '), 'mailto:a@b.fr');
  assert.deepEqual([mailHref(''), mailHref('   '), mailHref(null), mailHref(undefined)], [null, null, null, null]);
});

test('la fiche d\'une personne : « Écrire » et la ligne « E-mail » portent l\'adresse protégée', () => {
  const person = { row: 1, name: 'Camille', email: TRAP, levels: [], groups: [], fields: {}, extra: {} };
  const links = mailLinks(fiche(person, { t, config: { fields: [] }, levels: [], people: [person], genres: {} }));
  assert.deepEqual(links, [SAFE, SAFE]);
});

test('la carte « Vitrine » : la ligne d\'e-mail porte l\'adresse protégée', () => {
  const person = { row: 1, name: 'Camille', email: TRAP, levels: [], groups: [], fields: {}, extra: {}, initials: 'C' };
  const config = { fields: [], look: { ...LOOK_DEFAULT, style: 'vitrine' } };
  const card = cardFactory({ t, config, genres: {} })(person, { selected: false, tabStop: false });
  assert.equal(card.className.includes('an-vcard'), true, 'c\'est bien la carte « Vitrine »');
  assert.deepEqual(mailLinks(card), [SAFE]);
});

test('une démarche du guide : l\'action « Écrire » d\'une personne porte l\'adresse protégée', () => {
  const answer = [{ role: { label: 'Contact' }, kind: 'person', own: true, entries: [{ label: 'Camille', found: true, people: [{ name: 'Camille', email: TRAP, title: '', phone: '' }] }] }];
  const links = mailLinks(contactsPane(answer, { t, titleOf: () => '' }));
  assert.deepEqual(links, [SAFE]);
});
