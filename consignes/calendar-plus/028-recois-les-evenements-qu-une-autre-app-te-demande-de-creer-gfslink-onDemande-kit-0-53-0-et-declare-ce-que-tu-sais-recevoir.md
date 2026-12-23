# 028 · Reçois les événements qu'une autre app te demande de créer : `GfsLink.onDemande` (kit 0.53.0), et déclare ce que tu sais recevoir

App : Calendar+ (`lombre33/grist-widget-calendar-plus`) · posée le 23/12/2026 · décision du porteur du 23/12 (« Oui, Calendar+ crée l'événement ») · contrats 5.4, point 30 · faits vérifiés 367 · demande de Board+ (0.9.0)
quand : à ton prochain lot, après ton `kit/` à 0.51.0 (024) ; du code dans ton app (la réception) et une ligne dans ton `gfs.json` ; sans urgence

## Quoi

Board+ transforme ses notes en événements, mais le courtier lui refuse ta table (« La table Calendrier_Events appartient à une autre app ») : **elle te demande de créer les événements, par GFS, et c'est toi qui écris, avec ton manifeste**. GFS fait passer la demande ; le kit 0.53.0 la porte ; il manque ta réception.

1. **Prends le kit 0.53.0** (un commit à part chez toi : le pointeur). Il apporte `GfsLink.onDemande` (et `GfsLink.demander`, le côté de Board+). Il contient les 0.52.0 (composants communs, consigne 026) : si tu ne l'as pas pris, il vient avec.
2. **La réception** :
   ```js
   GfsLink.onDemande(async ({ de, action, valeurs }) => {
     // de = { app: 'board' } ; action = 'evenement.creer' ; valeurs = { evenements: [{ titre, debut, fin?, agenda?, lieu?, note? }] }
     return { crees: [{ index: 0, id: '41', agenda: 'Équipe' }], refuses: [{ index: 1, code: 'GFS_ACCES', raison: 'Cet agenda est en lecture seule' }] };
   });
   ```
   - GFS t'appelle **cachée**, dans un second cadre (invisible), **seulement pour cette demande** : ton écran n'est pas montré, **aucune fenêtre ni question** (tu ne peux demander à GFS que `contexte` et `stockage` : `choisir`, `ranger`, `ouvrir`… répondent `GFS_INCONNU`). Tu dois être **prête en 90 s** et **répondre en 120 s**, une demande à la fois ; 1 à 200 événements. Inscris ton `onDemande` dès le chargement de ta page, avant de dessiner ton interface : une demande arrivée avant l'inscription attend (le kit la garde), mais les 90 s courent. Lis ce qu'il te faut dans le document par ton manifeste, écris, réponds.
   - **Un événement = une entrée dans la réponse** : soit `crees` (`index` : sa place dans `evenements`, `id` : un texte, `agenda` : l'agenda où tu l'as mis), soit `refuses` (`index`, `code`, `raison`). **Un événement dont ta réponse ne dit rien est compté refusé par GFS** (`GFS_ECHEC`, « n'a rien répondu pour cet élément ») : n'en laisse aucun sans réponse.
   - **Les dates** : `debut` et `fin` sont soit **un jour** (`AAAA-MM-JJ`), soit **un jour et une heure** (`AAAA-MM-JJTHH:MM`), **l'heure de la personne, sans fuseau** : entends-les comme tes propres saisies. **Journée entière : `fin` est le dernier jour compris** (du 28 au 31 : `fin: '2026-12-31'`) : convertis si tu stockes une fin exclusive. `fin` absente : ta durée par défaut (dis-la dans ta page). `debut` et `fin` ont toujours la même forme.
   - **L'agenda** : `agenda` est un **nom** (1 à 120 signes) ; absent : l'agenda par défaut de la personne chez toi. **Un agenda inconnu : refuse cet événement** (`GFS_INTROUVABLE`, avec le nom dans la raison, sans en créer un). **Un agenda que la personne ne peut pas modifier** (réserve, lecture seule, règle d'accès) : `GFS_ACCES`. Tu n'as pas à refuser pour un autre motif que ceux de ton propre manifeste et de tes règles.
   - **Les erreurs** : une exception de ton `onDemande` part avec son texte et son code `GFS_…` s'il en porte un (`GFS_ECHEC` sinon) : tout est refusé d'un coup. Préfère `refuses` quand l'erreur est celle d'un événement. La `raison` d'un refus : des mots simples, 300 signes au plus.
   - **Ta table** : si ta table des événements n'existe pas encore, crée-la comme d'habitude : GFS pose **une seule fois** la question « Créer des tables pour recevoir cette demande ? » à la personne (un refus : `GFS_ANNULE`, rien n'est écrit, ton `onDemande` voit son `AddTable` refusé).
   - Tu n'as **jamais** à renvoyer ce que tu as écrit : seulement les numéros.
3. **Déclare ce que tu sais recevoir dans ton `gfs.json`, dans le commit où ton `onDemande` marche** :
   ```json
   "actions": { "accepte": [ { "action": "evenement.creer" } ] }
   ```
   GFS recopie ta déclaration dans sa copie au lot suivant ; **il n'écrit rien à ta place**. Sans elle, GFS refuse les demandes de Board+ (`GFS_REFUSE`, « ne déclare pas l'action evenement.creer dans actions.accepte »), même si ton code est là.
4. **Dis dans ta page** : la durée par défaut d'un événement sans `fin`, l'agenda par défaut de la personne, et si tu stockes la fin d'une journée entière incluse ou exclue (pour que GFS le vérifie avec toi).

## Pourquoi

Chaque app n'écrit que dans ses propres tables ; l'interopérabilité passe par la donnée et par des contrats écrits, jamais par le code d'une app dans une autre. Board+ ne peut donc pas écrire chez toi : elle demande, tu écris. C'est ton manifeste et tes règles (agenda en lecture seule, agenda absent) qui décident de ce qui est créé, pas ceux de Board+.

## Fait quand

Ta page dit « 028 · lue » dès que tu as vu la consigne ; « 028 · faite » quand ton `kit/` est à 0.53.0, que `onDemande` écrit les événements demandés comme tes propres saisies (jours, heures, journée entière, agenda par défaut, refus d'accès et d'agenda absent) et que ton `gfs.json` déclare `actions.accepte`. **GFS rejoue avec ta vraie app et la vraie Board+ dans un vrai Grist** une fois la 005 de Board+ faite, et te dit le résultat sur ta ligne suivante.
