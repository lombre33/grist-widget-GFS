// « Créer l'annuaire des lieux » depuis une app (contrats 5.4, point 28 ; Calendrier+ : « Ajouter un attribut › Lieu » sans table des lieux). Le pendant de
// `createFirst` (js/annuaire/annuaire-control.js) pour les lieux : la fenêtre « Créer la table des lieux » (js/annuaire/annuaire-setup-table.js : la personne
// y voit le nom et les colonnes de la table, rien ne s'écrit avant « Créer la table ») s'ouvre par-dessus l'app, puis l'annuaire des lieux se pose sur cette
// table (une ligne de `GFS_Directories`, dont la table naît à la demande de la personne). Rend `{ cree: true }` ou `{ cree: false, raison }` (`acces`,
// `existe`, `ecriture`, `annule`, `inconnue` : les raisons de `creerAnnuaire`). Du code sans effet de bord sur la page hors ses fenêtres ; essayé dans un vrai
// Grist (labo/run-redirections.mjs).
//
// x : { store (js/annuaire/annuaire-store.js), fullAccess(), writeBlock(), notice(texte), t, container, inertTargets() }

import { placesOf } from './annuaire-directories.js';
import { NameTaken, TableDeclined } from './annuaire-store.js';
import { createTableWindow, PLAN_SPEC } from './annuaire-setup-table.js';

const NAMES_MAX = 20;

export async function createPlacesDirectory(x) {
  const { store, t } = x;
  if (!x.fullAccess()) return { cree: false, raison: 'acces' };
  const blocked = x.writeBlock();
  if (blocked) { x.notice(blocked); return { cree: false, raison: 'ecriture' }; }
  let list;
  let schema;
  try {
    list = await store.list();
    schema = await store.schema();
    if ((await placesOf(store, list)).length) return { cree: false, raison: 'existe' };
  } catch (error) {
    console.error('GFS : lecture des annuaires impossible', error);
    return { cree: false, raison: 'inconnue' };
  }
  const host = { t, schema, container: x.container, inertTargets: x.inertTargets, writeBlock: x.writeBlock, createPlanTable: name => store.addPlanTable(name) };
  const made = await createTableWindow(host, PLAN_SPEC(host));
  if (!made) return { cree: false, raison: 'annule' };
  // le nom que la fenêtre de l'annuaire montrera : « Lieux », puis « Lieux (2) »… tant qu'un annuaire le porte
  for (let n = 1; n <= NAMES_MAX; n += 1) {
    try {
      await store.create({ name: n === 1 ? t('an.pl.dirName') : `${t('an.pl.dirName')} (${n})`, table: made.id, config: { name: made.name } });
      return { cree: true };
    } catch (error) {
      if (error instanceof NameTaken) continue;
      if (error instanceof TableDeclined) { x.notice(t('an.declined')); return { cree: false, raison: 'annule' }; }
      console.error('GFS : l\'annuaire des lieux ne s\'écrit pas', error);
      x.notice(t('an.saveFailed', { reason: String(error && error.message) }));
      return { cree: false, raison: 'inconnue' };
    }
  }
  return { cree: false, raison: 'existe' };
}
