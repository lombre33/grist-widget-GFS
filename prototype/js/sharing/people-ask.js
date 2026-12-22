// « Demander à un propriétaire… » (« Accès d'une personne », lot 2, 22/12 ; contrats 11.7, point 13.q) : ce qu'un administrateur d'espace ne peut pas écrire
// (retirer quelqu'un d'un groupe : seuls les propriétaires lisent et écrivent les groupes) se demande par un message prêt, dans la messagerie de la personne ;
// {nom.gfs} n'envoie rien. Les destinataires sont les propriétaires que {nom.gfs} connaît : ceux qui ont écrit des lignes de partage en tant que propriétaires
// (Grist ne dit pas qui l'est : js/sharing/former-owner.js). Du code pur (test/people-actions.test.mjs).

import { MAILTO_LIMIT, mailLink } from '../annuaire/annuaire-mail.js';
import { ownerAuthors } from './former-owner.js';

// { href } ou { why } (la clé de la phrase qui dit pourquoi le message ne se prépare pas). `what` : ce dont il s'agit (« l'espace « Direction » ») ; `rows` :
// les lignes de `GFS_Shares` lues.
export function askOwners({ t, rows, person, what }) {
  const owners = ownerAuthors(rows).map(item => item.address).slice(0, 10);
  const subject = t('people.ask.subject', { person });
  const body = [t('people.ask.hello'), '', t('people.ask.body', { person, what }), '', t('people.ask.thanks')].join('\n');
  const base = owners.length ? mailLink(owners, 'to') : 'mailto:';
  const href = `${base}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  if (href.length <= MAILTO_LIMIT) return { href, owners };
  const short = `${base}?subject=${encodeURIComponent(subject)}`;
  return short.length <= MAILTO_LIMIT ? { href: short, owners } : { why: 'people.ask.long' };
}
