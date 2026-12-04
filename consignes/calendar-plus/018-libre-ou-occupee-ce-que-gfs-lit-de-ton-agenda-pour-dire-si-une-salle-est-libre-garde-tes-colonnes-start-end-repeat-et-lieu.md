# 018 · Libre ou occupée : ce que GFS lit de ton agenda pour dire si une salle est libre (garde tes colonnes `Start`, `End`, `Repeat` et « Lieu »)

App : Calendar+ (`lombre33/grist-widget-calendar-plus`) · posée le 04/12/2026 · décision du porteur du 04/12 (« un annuaire des lieux, relié à Calendar+ » ; option « Tout, avec libre / occupée », le troisième lot : « Libre » et « Occupée jusqu'à 15 h ») ·
quand : tout de suite pour ne rien renommer, au prochain lot pour le reste ; **aucun code à écrire pour que ça marche** (rien à déclarer, aucun appel de plus) ; GFS rejoue la mesure avec ta table quand ta page dit « 018 · faite »

## Quoi

**1. Ne change rien : GFS lit déjà ta table.** Dans l'annuaire des lieux de GFS, une salle de réunion dit « Libre jusqu'à 15 h », « Occupée jusqu'à 13 h 50 » ou « À vérifier », d'après les événements de ta table (contrats 11.23). Rien n'est déclaré dans ton `gfs.json` et GFS ne te demande aucun appel : il **reconnaît ta table à sa forme**, en lecture seule, avec ce que ton courtier lui laisse lire d'un agenda partagé.

**2. Garde ces noms et ces types** (les renommer rendrait la salle « libre » à tort ; si tu dois le faire, une consigne de plus de ta part d'abord, et GFS suit) :

- **`Start` et `End`**, des `DateTime` (**avec heure** : un événement « jour entier » en `Date` ne dit pas quelle heure la salle est prise ; GFS l'ignore) ;
- **ta colonne « Lieu »** (consigne 017), en Référence (ou Liste de références) vers la table des lieux ;
- **`Repeat`** (vide ou « Jamais » : l'événement ne se répète pas ; tout autre texte : une série) et **`RepeatUntil`** (le jour où la série prend fin ; sans lui, elle ne finit jamais).

**3. Ce que GFS fait de tes lignes** (pour que tu saches quoi attendre) : un événement qui ne se répète pas prend la salle de `Start` à `End` ; des événements qui se suivent sans trou ne font qu'une occupation (« jusqu'à » la fin du dernier) ; un événement qui n'a pas de lieu, de début ou de fin plus tard que son début n'est pas pris. **Une série n'est pas dépliée** (la règle serait écrite deux fois) : une salle qu'une série a commencé à prendre est dite **« À vérifier »**, jamais « Libre » ; une série dont `RepeatUntil` est passé ne compte plus. GFS n'écrit rien dans ton agenda.

**4. Pour que « libre » vaille pour tout le monde**, les réservations des salles vont dans **un agenda commun des salles** partagé comme un fichier (contrats 11.19 : les événements suivent le partage de l'agenda) : un événement qu'une personne ne lit pas ne rend pas la salle « occupée » à ses yeux. C'est un conseil d'usage pour le modèle « Réservation de salles » (017) : à ton choix de le dire dans ton écran.

**Ce que cette consigne ne dit pas** : rien sur le créneau précis (« libres de 14 h à 15 h »), ni sur un bouton « Réserver » qui te dirait la salle et le créneau, ni sur les répétitions dépliées par GFS : ce sont des questions que le porteur tranchera (carte posée), chacune sera une consigne de plus si elle est retenue ; **« Rattacher mes événements existants » n'est pas demandé et ne sera pas proposé**.

## Pourquoi

Le porteur veut voir d'un coup d'œil, dans l'annuaire, **quelles salles de réunion sont libres** (04/12). Les réservations vivent dans ton agenda : GFS les lit pour le dire, sans que tu aies à les lui envoyer. Ce qu'il te faut, c'est ne pas casser la forme que GFS reconnaît. Mesuré dans un vrai Grist avec une table `Calendrier_Events` de ta forme : faits vérifiés 259.

## Fait quand

Dans GFS, **une salle de réunion qui a un événement de ta table dit « Occupée jusqu'à… » et « Libre jusqu'à… » sans autre réglage**, le filtre « Libre maintenant » ne garde que les salles sûrement libres, et **une série dit « À vérifier »**. Écris « 018 · faite » dans ta page d'état en disant si tes colonnes ont gardé leurs noms (et lesquels ne les ont pas), et ce que tu n'as pas pu mesurer.
