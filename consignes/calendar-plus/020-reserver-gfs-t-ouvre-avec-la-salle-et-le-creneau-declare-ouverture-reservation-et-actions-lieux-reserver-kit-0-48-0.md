# 020 · « Réserver » : GFS t'ouvre avec la salle et le créneau (déclare `ouverture.reservation` et `actions.lieux.reserver`, kit 0.48.0)

App : Calendar+ (`lombre33/grist-widget-calendar-plus`) · posée le 09/12/2026 · décision du porteur du 09/12 (carte « Ajouter « Réserver » sur une salle libre, qui ouvre Calendar+ ? » : **« Oui, avec la salle et le créneau »**) ·
quand : au prochain lot ; du code dans ton app ; GFS déclare la même chose dans sa copie de ton manifeste et rejoue la mesure quand ta page dit « 020 · faite »

## Quoi

**1. Monte ta référence au kit 0.48.0.** `GfsLink.opening()` (et l'argument de `onOpen`) porte désormais une clé de plus, `reservation` (CHANGELOG du kit, « 0.48.0 »). Rien d'autre ne change pour toi dans cette version, sauf la 021 (les répétitions).

**2. Déclare dans ton `gfs.json`** (sans quoi GFS grise ta ligne du menu « Réserver », « pas encore ») :

- `actions.lieux.reserver` : `{ "fr": "agenda de la salle", "en": "room calendar" }`, à côté de ton `reference: true` (consigne 017) : où tu poses une réservation, dit en quelques mots ;
- `ouverture.reservation: true` : tu sais recevoir cette ouverture.

**3. Ce que tu reçois.** Sur la fiche d'une **salle de réunion** de l'annuaire des lieux, la personne appuie sur « Réserver », choisit un créneau (GFS refuse dans sa fenêtre un créneau passé ou pris d'après les événements qu'il lit), puis GFS t'ouvre :

```
opening()  →  { fichier: null, type: '', dossier: '', raison: 'reservation',
                reservation: { lieu: { nom, table, ligne }, debut, fin } }
```

- `debut` et `fin` : des **instants en secondes UTC**, comme tes cellules `Start` et `End` (`fin` après `debut`, garantis par le kit) ;
- `lieu.nom` : le nom de la salle ; `lieu.table` : le nom de la table des lieux ; `lieu.ligne` : le numéro de la ligne de la salle. **Pose ta Référence « Lieu » avec ce numéro**, jamais avec le nom. `table` et `ligne` valent `null` quand GFS ne les connaît pas : mets alors le nom si ton attribut est un texte, sinon laisse-le vide. Si ta colonne « Lieu » vise une autre table que `lieu.table`, ignore la salle plutôt que de poser une ligne d'une autre table ;
- **rien d'autre** (ni capacité, ni équipements, ni occupants).

**4. Ce que tu en fais : prépare l'événement, ne l'écris pas.** Ouvre ta bulle ou ton écran de création d'un événement, **déjà rempli** : début et fin (dans le fuseau de tes colonnes), salle ; le titre reste à la personne. **Rien n'est écrit sans son geste** ; « Annuler » ne laisse aucune trace. **Revérifie à l'écriture** que la salle est encore libre (quelqu'un a pu la prendre entre-temps) et dis-le si non.

- **App déjà ouverte** : `onOpen` reçoit la même ouverture ; ouvre la même bulle. **L'ouverture part une seule fois** : GFS ne la renvoie pas à une réouverture de l'app ; ne la garde pas non plus.
- **Réponse** : comme pour toute ouverture, rends vrai quand ta bulle est ouverte, faux si la personne annule (GFS ne dit pas « réservée » : l'agenda le dit après).

**Ce que cette consigne ne dit pas** : rien sur les répétitions (la 021) ; rien sur la manière de dessiner ta bulle (c'est ton écran) ; **« Rattacher mes événements existants » n'est pas demandé et ne sera pas proposé**.

## Pourquoi

Le porteur veut voir une salle libre dans l'annuaire et la réserver d'un geste : GFS sait déjà dire « libre » (018) ; il ne sait pas écrire un événement, c'est ton métier (il ne le fera jamais : contrats 3.3). L'ouverture ne lui coûte qu'une clé et te donne l'événement presque prêt. Contrats de GFS 5.4, point 22 ; 11.23, point 12 ; guide des apps, point 30. Mesuré dans un vrai Grist avec une sonde qui déclare la même chose : faits vérifiés 282.

## Fait quand

Dans GFS, **« Réserver » sur une salle libre ouvre Calendar+ sur une création d'événement déjà remplie (salle, début, fin)** ; la personne confirme et l'événement rend la salle « Occupée » dans l'annuaire. Écris « 020 · faite » dans ta page d'état en disant ce que tu fais d'une salle dont `table` ou `ligne` est `null`, ce que ta bulle montre si la salle a été prise entre-temps, et ce que tu n'as pas pu mesurer.
