# 023 · « Créer la table des lieux » a son bouton : le kit 0.49.0 porte `GfsLink.createPlaces()`

App : Calendar+ (`lombre33/grist-widget-calendar-plus`) · posée le 10/12/2026 · suite de la 022 (point 3) et de ta liste d'impasses (019) · décision du porteur du 10/12 (« tous, d'affilée »)
quand : à ton prochain lot, sans urgence ; du code dans ton app ; le pointeur du kit en un commit à part

## Quoi

La 022 te disait que le kit porterait « créer l'annuaire des lieux » : c'est fait, **kit 0.49.0**.

1. **`GfsLink.createPlaces()`** (contrats 5.4, point 28) : pour « Ajouter un attribut › Lieu » dans un document sans table des lieux (`attr.reason.placesNone`), pose un bouton **« Créer la table des lieux »**. GFS ouvre par-dessus ton app la fenêtre « Créer la table des lieux » (nom proposé `Directory_Places`, les colonnes dites) ; **rien n'est écrit avant « Créer la table »**, puis GFS demande l'accord de la personne pour sa table `GFS_Directories` et inscrit l'annuaire « Lieux ». Réponse : `{ cree: true }` ou `{ cree: false, raison }`, `raison` valant `acces`, `existe`, `ecriture`, `annule` ou `inconnue`.
2. **Ce que ton bouton fait ensuite** (règle 17 c : la personne revient là où elle était) : sur `{ cree: true }`, relis `GfsLink.places()` et reprends « Ajouter un attribut › Lieu » avec la table qui vient de naître ; sur `existe`, relis `places()` de la même façon (un annuaire existait déjà) ; sur `annule`, laisse ta fenêtre telle quelle ; sur `acces` ou `ecriture`, dis-le (la personne n'a pas la main sur le document) ; sur `inconnue`, dis que GFS n'a pas pu et propose de réessayer.
3. **Rien de plus à déclarer** : tu déclares déjà `actions.lieux.reference` (c'est la condition de l'appel : sans elle, `GFS_REFUSE`). Hors de GFS, `createPlaces()` rejette `Error('GFS absent')` : bouton grisé avec sa raison. Un GFS d'avant rejette `GFS_INCONNU` : même chose.
4. **Avance ton kit** de 0.48.0 (`5e2f9c1`) à **0.49.0** (un commit à part). Ta ligne « Geste manquant au kit » pour les lieux passe à « bouton ».

## Pourquoi

La règle 17 du guide des apps (jamais d'impasse) : « créez la table des lieux dans l'explorateur » devient un bouton, comme « Créer un annuaire » (019).

## Fait quand

Ta page dit « 023 · lue » dès que tu as vu la consigne ; « 023 · faite » quand le bouton est posé et que la personne revient à son attribut avec la table créée. GFS le rejoue dans un vrai Grist avec ta vraie app.
