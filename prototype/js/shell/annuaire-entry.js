// La porte du module Annuaire (demande du porteur du 25/11) : le bouton de la barre et celui de l'explorateur l'ouvrent ici. Le module (js/annuaire/) ne se
// charge qu'au premier clic : GFS ne paie ni son code ni sa lecture tant que la personne n'ouvre pas l'annuaire. Le contrôleur (`c`) garde le contrôle monté
// (`c.annuaire`) pour que la langue le suive.

import { reportLoadFailure } from './lazy-failure.js';
import { newGuide } from './guide-entry.js';

// Le contrôle de l'annuaire, monté au premier besoin : le module ne se charge qu'au premier geste.
async function control(c) {
  if (!c.annuaire) {
    const { createAnnuaire } = await import('../annuaire/annuaire-control.js');
    c.annuaire ??= createAnnuaire(c);
  }
  return c.annuaire;
}

// Ouvre l'annuaire (celui de la ligne `row` quand l'explorateur le demande, sinon le dernier vu) ; un module qui ne se charge pas (le réseau, un fichier
// absent) se dit à la personne, sans rien casser.
export async function openAnnuaire(c, row = null) {
  try {
    await control(c);
    await c.annuaire.open(row);
  } catch (error) {
    console.error('GFS : l\'annuaire ne s\'ouvre pas', error);
    await reportLoadFailure(c, error, 'an.loadFailed');
  }
}

// « Nouveau > Annuaire » de l'explorateur (retour du porteur, 25/11) : le réglage du premier annuaire du document, ou un sous-annuaire de celui qu'on voit ;
// même porte que l'ouverture (le module se charge au geste, une erreur se dit sans rien casser).
export async function newAnnuaire(c) {
  try {
    await control(c);
    await c.annuaire.createNew();
  } catch (error) {
    console.error('GFS : l\'annuaire ne se crée pas', error);
    await reportLoadFailure(c, error, 'an.loadFailed');
  }
}

// « Nouveau > Répertoire… » de l'explorateur (14/12) : la fenêtre qui demande ce qu'on répertorie (js/annuaire/repertoire-window.js). Des démarches : le
// réglage du guide, comme « Nouveau > Guide » (le module du guide reste tel qu'il est dans cette première version).
export async function newRepertoire(c) {
  try {
    await control(c);
    if ((await c.annuaire.createRepertoire()) === 'guide') await newGuide(c);
  } catch (error) {
    console.error('GFS : le répertoire ne se crée pas', error);
    await reportLoadFailure(c, error, 'an.loadFailed');
  }
}

// « Choisir une personne dans l'annuaire » pour une app (contrats 5.4, point 16) : la fenêtre de choix s'ouvre par-dessus l'app. Rend la personne choisie ({
// nom, email, titre, telephone, annuaire }) ou `null` (annulé, ou le module ne se charge pas : la personne en est prévenue).
export async function pickPerson(c, opts) {
  try {
    await control(c);
    return await c.annuaire.pick(opts);
  } catch (error) {
    console.error('GFS : le choix d\'une personne n\'aboutit pas', error);
    await reportLoadFailure(c, error, 'an.loadFailed');
    return null;
  }
}

// Le nom et le poste d'une adresse, d'après les annuaires du document (« Personnes » de « Gérer les partages », 23/12) : { name, title }, ou null. Un
// complément : un module ou une lecture qui échoue ne dérange pas la personne, son adresse reste affichée.
export async function namePerson(c, address) {
  try {
    await control(c);
    return await c.annuaire.named(address);
  } catch (error) {
    console.warn('GFS : le nom d\'une adresse ne se lit pas dans l\'annuaire', error);
    return null;
  }
}

// Les annuaires du document que l'app peut viser par une colonne Référence (contrats 5.4, point 17) : [{ nom, table, colonneNom }]. Même porte que le choix :
// le module se charge à l'appel ; un module qui ne se charge pas se dit à la personne et ne donne aucun annuaire.
export async function directories(c) {
  try {
    await control(c);
    return await c.annuaire.directories();
  } catch (error) {
    console.error('GFS : la liste des annuaires n\'aboutit pas', error);
    await reportLoadFailure(c, error, 'an.loadFailed');
    return [];
  }
}

// Les tables de lieux du document que l'app peut viser par une colonne Référence (contrats 5.4, point 21) : [{ nom, table, colonneNom, colonneUsage,
// colonneCapacite }]. Même porte que `directories` : un module qui ne se charge pas se dit à la personne et ne donne aucun lieu.
export async function places(c) {
  try {
    await control(c);
    return await c.annuaire.places();
  } catch (error) {
    console.error('GFS : la liste des lieux n\'aboutit pas', error);
    await reportLoadFailure(c, error, 'an.loadFailed');
    return [];
  }
}

// « Nouvel annuaire » pour une app (contrats 5.4, point 19) : la fenêtre de réglage s'ouvre par-dessus l'app quand le document n'a aucun annuaire. Rend `{
// cree: true }` ou `{ cree: false, raison }` ; un module qui ne se charge pas se dit à la personne (`inconnue`).
export async function createDirectory(c) {
  try {
    await control(c);
    return await c.annuaire.createFirst();
  } catch (error) {
    console.error('GFS : l\'annuaire ne se crée pas pour l\'app', error);
    await reportLoadFailure(c, error, 'an.loadFailed');
    return { cree: false, raison: 'inconnue' };
  }
}

// « Créer l'annuaire des lieux » pour une app (contrats 5.4, point 28) : la fenêtre « Créer la table des lieux » s'ouvre par-dessus l'app, puis l'annuaire se
// pose sur cette table. Rend `{ cree: true }` ou `{ cree: false, raison }` ; un module qui ne se charge pas se dit à la personne (`inconnue`).
export async function createPlaces(c) {
  try {
    await control(c);
    return await c.annuaire.createPlaces();
  } catch (error) {
    console.error('GFS : l\'annuaire des lieux ne se crée pas pour l\'app', error);
    await reportLoadFailure(c, error, 'an.loadFailed');
    return { cree: false, raison: 'inconnue' };
  }
}

// Ferme la fenêtre de choix quand l'app qui la demandait n'est plus là.
export function cancelPick(c) {
  if (c.annuaire) c.annuaire.cancelPick();
}

// « Depuis l'organigramme… » de « Gérer les partages » : l'annuaire se choisit, puis le niveau, et le groupe s'écrit (js/annuaire/annuaire-groups-control.js).
// Rend vrai quand un groupe s'est écrit ; un module qui ne se charge pas se dit à la personne.
export async function createOrgGroup(c) {
  try {
    await control(c);
    return await c.annuaire.createGroup();
  } catch (error) {
    console.error('GFS : le groupe de l\'organigramme ne se crée pas', error);
    await reportLoadFailure(c, error, 'an.loadFailed');
    return false;
  }
}

// Le champ « postes » du formulaire d'un groupe de « Gérer les partages » (23/12) : les postes à proposer (js/annuaire/annuaire-groups-control.js) ; le module
// de l'annuaire se charge à ce moment-là. Un module qui ne se charge pas se dit à la personne, et le champ dit qu'il ne lit pas.
export async function posteSource(c) {
  try {
    await control(c);
    return await c.annuaire.posteSource();
  } catch (error) {
    console.error('GFS : les postes ne se lisent pas', error);
    await reportLoadFailure(c, error, 'an.loadFailed');
    return { ok: false, why: c.t('an.pgrp.readFail') };
  }
}

// L'écriture d'un groupe qui suit des postes, depuis ce formulaire. Rend { ok: true }, ou null (renoncé, ou dit dans une fenêtre).
export async function savePosteGroup(c, payload) {
  try {
    await control(c);
    return await c.annuaire.savePoste(payload);
  } catch (error) {
    console.error('GFS : le groupe de postes ne s\'écrit pas', error);
    await reportLoadFailure(c, error, 'an.loadFailed');
    return null;
  }
}

// « Annuaire » d'un groupe de l'organigramme (« Gérer les partages ») : l'annuaire s'ouvre sur le niveau du groupe.
export async function openGroupLevel(c, group) {
  try {
    await control(c);
    await c.annuaire.openAt(group.org);
  } catch (error) {
    console.error('GFS : l\'annuaire ne s\'ouvre pas sur ce niveau', error);
    await reportLoadFailure(c, error, 'an.loadFailed');
  }
}
