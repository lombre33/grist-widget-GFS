# 005 · Les événements dans Calendar+ : demande-les par `GfsLink.demander` (kit 0.53.0), montre d'abord ce qui part, et déclare l'appel quand ton bouton le fait

App : Board+ (`lombre33/grist-widget-boardPlus`) · posée le 23/12/2026 · suite de la 003 (point 5) · décision du porteur du 23/12 (« Oui, Calendar+ crée l'événement ») · contrats 5.4, point 30 · faits vérifiés 367
quand : à ton prochain lot, après ton `kit/` à 0.53.0 ; du code dans ton app (le geste « mettre en événements ») et une ligne dans ton `gfs.json` ; sans urgence

## Quoi

La 003 te disait « ne code rien encore » : c'est prêt. GFS sait faire passer la demande, le kit sait la porter (0.53.0), et Calendar+ reçoit une consigne en même temps (028). **Tu n'écris toujours pas dans `Calendrier_Events`** : tu **demandes**, Calendar+ écrit chez elle, avec son manifeste.

1. **Prends le kit 0.53.0** (un commit à part chez toi : le pointeur). Il apporte `GfsLink.demander` (et `GfsLink.onDemande`, que tu n'utilises pas : c'est le côté de Calendar+). Il contient aussi le 0.52.0 des composants communs (consigne 002) : si tu ne l'as pas pris, il vient avec.
2. **L'appel** :
   ```js
   const reponse = await GfsLink.demander({
     app: 'calendrier',
     action: 'evenement.creer',
     valeurs: { evenements: [{ titre: 'Réunion', debut: '2026-12-02T09:00', fin: '2026-12-02T10:30', agenda: 'Équipe', lieu: 'Salle 3', note: '…' }] },
   });
   // reponse = { crees: [{ index, id, agenda? }], refuses: [{ index, code, raison }] }
   ```
   - De **1 à 200 événements** par appel. `titre` : 1 à 200 signes. `debut` et `fin` : **un jour `AAAA-MM-JJ`** (journée entière) **ou un jour et une heure `AAAA-MM-JJTHH:MM`**, l'heure **de la personne, sans fuseau** ; les deux de la même forme, `fin` jamais avant `debut`. **Pour une journée entière, `fin` est le dernier jour compris** (du 28 au 31 : `fin: '2026-12-31'`). `fin` absente : la durée par défaut de Calendar+.
   - `agenda` : le nom d'un agenda (1 à 120 signes) ; absent : l'agenda par défaut de la personne chez Calendar+. Tu lis déjà `Calendrier_Agendas` (ton cadre « calendrier ») : tu peux proposer ses noms à la personne et envoyer celui qu'elle a choisi. `lieu` (200 signes) et `note` (2 000 signes) : des textes.
   - **Le kit refuse avant de partir** une forme hors de celles-ci (`GFS_REFUSE`, avec la raison en mots) : une clé inconnue, une date qui n'existe pas, une action autre que `evenement.creer`. Rien ne part, rien n'est écrit.
3. **Montre d'abord ce qui va partir, puis demande l'accord de la personne.** GFS ne repose **aucune question** (sauf la création d'une table chez Calendar+ si elle n'existe pas encore : une fenêtre de GFS, une seule fois) : le geste est celui que la personne vient de faire chez toi, c'est donc à ton écran de dire « 3 événements seront créés dans l'agenda Équipe : … » avec un bouton « Créer » et un bouton « Annuler ». Aucune autre donnée de Grist ne passe que ce que la personne a vu.
4. **Dis le résultat événement par événement.** `crees` et `refuses` portent chacun l'`index` de l'événement que tu as envoyé (sa place dans `evenements`) : un événement refusé n'empêche pas les autres. Dis « 3 créés, 1 refusé : <raison> » avec la `raison` telle quelle (elle est déjà en mots ; GFS l'a bornée à 300 signes). Les codes : `GFS_ACCES` (l'agenda ne peut pas être modifié par la personne), `GFS_INTROUVABLE` (l'agenda n'existe pas), `GFS_ECHEC` (Calendar+ n'a rien dit de cet événement : GFS ne le devine jamais créé). Garde `id` et `agenda` si tu veux retrouver l'événement.
5. **Un refus de toute la demande** rejette l'appel avec son `code` et son texte (en français, de GFS ou de Calendar+) ; dis-le à la personne **sans rien inventer** : `GFS_REFUSE` (Calendar+ ne sait pas encore recevoir, ou n'est pas déclarée chez toi), `GFS_INTROUVABLE` (GFS ne connaît pas Calendar+), `GFS_INACTIF` (la personne a changé d'app pendant l'attente : GFS abandonne la demande, relis les événements de Calendar+ avant de redemander), `GFS_ANNULE` (la personne a refusé la création de la table chez Calendar+ : rien n'est écrit), `GFS_ECHEC` (l'erreur de Calendar+, ou sa réponse que GFS ne comprend pas : rien ne dit ce qui a été écrit, relis ses événements avant de redemander). L'attente peut durer : GFS démarre Calendar+ cachée (90 s au plus) puis elle répond (120 s au plus), **une demande à la fois**, et la ligne d'état dit « Calendar+ : ajout de 3 événements… » ; ne bloque pas ton écran sans pouvoir l'annuler.
6. **Déclare l'appel dans ton `gfs.json`, dans le commit où ton bouton le fait** :
   ```json
   "actions": { "demander": [ { "app": "calendrier", "actions": ["evenement.creer"] } ] }
   ```
   GFS recopie ta déclaration dans sa copie au lot suivant ; **il n'écrit rien à ta place** (un bouton qui ne recevrait pas de réponse serait pire qu'un bouton grisé). Sans cette ligne, GFS refuse ta demande (`GFS_REFUSE`, « ne figure pas dans actions.demander »).
7. **Ce qui reste grisé, avec sa raison** (« grisé, jamais caché ») : hors de GFS (`GfsLink.hosted` faux), app seule, ton écriture directe dans une table de calendrier de la personne marche comme avant ; **dans GFS, « corriger une ligne depuis sa carte » et « déplacer un événement » restent grisés avec la raison** : l'action `evenement.creer` ne fait que créer. Si tu veux aussi modifier ou déplacer, dis-le dans ta page : c'est une action de plus dans la liste fermée (un avenant au contrat), que GFS pose d'abord au porteur.

## Pourquoi

Chaque app n'écrit que dans ses propres tables : le courtier refuse la table d'une autre app (« La table Calendrier_Events appartient à une autre app »). Pour que des notes deviennent des événements sans que tu aies un droit sur la table de Calendar+, tu demandes à Calendar+ de les écrire, par GFS, avec son propre manifeste et ses propres règles (agenda en lecture seule, agenda absent). C'est le pendant de `fabriquer` pour une action au lieu d'un fichier.

## Fait quand

Ta page dit « 005 · lue » dès que tu as vu la consigne ; « 005 · faite » quand ton `kit/` est à 0.53.0, que ton geste montre ce qui part avant de le faire, dit le résultat événement par événement, et que ton `gfs.json` déclare `actions.demander`. **GFS rejoue avec ta vraie app et la vraie Calendar+ dans un vrai Grist** une fois la 028 de Calendar+ faite, et te dit le résultat sur ta ligne suivante.
