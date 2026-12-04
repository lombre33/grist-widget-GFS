// La protection des tables reçues d'un autre document (contrats 11.7, point 16 ; défaut 7 de l'audit du 25/11) posée à la réception et à l'ouverture de la page
// par un propriétaire : tant qu'une arrivée n'est pas acceptée, seuls les propriétaires la lisent ; acceptée, le document la lit, sauf qui n'a aucun accès.
// Sans elle, une réception qui arrive dans un document déjà partagé restait lisible de tous jusqu'à la prochaine mise à jour du partage. Le plan est celui du
// partage (`planReceived`, js/sharing/sharing-model.js) : les marques, la colonne des refus et les règles, dans une seule écriture. À n'appeler que par un
// propriétaire que GFS a prouvé tel : Grist recharge alors le document, comme pour toute règle d'accès. Un échec d'écriture est dit en avertissement, jamais
// levé.

import { rowsOf } from '../rights/rights.js';
import { planReceived } from './sharing-model.js';

// Rend { changed, tables } : les tables protégées à cet appel ; sans effet (et sans bruit) quand le partage n'est pas activé ou que tout est posé.
export async function protectReceived(docApi) {
  try {
    const [resources, rules, tables, columns] = await Promise.all(['_grist_ACLResources', '_grist_ACLRules', '_grist_Tables',
      '_grist_Tables_column'].map(async name => rowsOf(await docApi.fetchTable(name))));
    const plan = planReceived({ resources, rules, tables, columns });
    if (!plan.ok) return { changed: false, tables: [] };
    await docApi.applyUserActions(plan.actions);
    return { changed: true, tables: plan.tables };
  } catch (error) {
    console.warn('GFS : les règles des fichiers reçus ne se posent pas', error);
    return { changed: false, tables: [] };
  }
}
