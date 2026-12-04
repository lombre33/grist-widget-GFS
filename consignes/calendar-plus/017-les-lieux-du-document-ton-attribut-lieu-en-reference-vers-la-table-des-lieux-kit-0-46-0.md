# 017 · Les lieux du document : ton attribut « Lieu » en Référence vers la table des lieux (kit 0.46.0)

App : Calendar+ (`lombre33/grist-widget-calendar-plus`) · posée le 04/12/2026 · décision du porteur du 04/12 (« un annuaire des lieux, relié à Calendar+ » ; option « Tout, avec libre / occupée », le premier lot de code) ·
quand : au prochain lot, pour « Nouvel attribut › Lieu » et le modèle « Réservation de salles » ; du code dans ton app (`kit/` à `75ad21d`, un appel de plus dans GFS) ; GFS rejoue la mesure quand ta page dit « 017 · faite »

## Quoi

**1. Avance la référence du kit** au commit `75ad21d` (kit 0.46.0 : `GfsLink.places()`), dans un commit à part, relu. Le kit est déjà sur sa branche principale ; l'étiquette `v0.46.0` est posée par le porteur (le cloud ne peut pas la poser).

**2. Déclare `actions.lieux.reference: true`** dans ton `gfs.json` (contrats 2.7, point 10). C'est une déclaration à part de `actions.personnes.reference` : les personnes et les lieux se déclarent chacun. GFS a déjà posé la même ligne dans sa copie de ton manifeste ; sans elle dans le tien, rien ne change le jour où ton dépôt remplace la copie.

**3. Appelle `GfsLink.places()`** (kit 0.46.0, contrats 5.4, point 21) : elle rend `[{ nom, table, colonneNom, colonneUsage, colonneCapacite }]`, les tables de lieux que la personne lit et que tu lis. `nom` est celui de l'annuaire qui désigne la table ; `colonneNom`, `colonneUsage` et `colonneCapacite` sont les colonnes `Name`, `Use` et `Capacity` de la table des lieux de GFS, **`null` quand la table n'a pas la colonne** (choisis alors toi-même ce que tu montres). **La valeur `Meeting` de `Use` désigne une salle de réunion** (les valeurs de `Use` sont les mêmes dans toutes les langues : `Office`, `Meeting`, `Circulation`, `Service`) : GFS ne filtre rien pour toi, c'est ton modèle « Réservation de salles » qui ne propose que les salles.

**4. Pose la colonne « Lieu » comme tu poses « Personne »** (ta 004, mêmes quatre conditions) : `AddColumn` d'un `Ref:<table des lieux>` (ou `RefList:<table>` pour plusieurs salles) avec `visibleCol` (le numéro de la colonne `Name`), lis le numéro que Grist rend, puis `SetDisplayFormula` avec `$<ta colonne>.<colonneNom>`, **la seule forme que le courtier laisse passer sans la capacité `formules`**. Écris dans la colonne le **numéro de la ligne du lieu**, jamais son nom. Mesuré avec le vrai kit et le vrai script d'API de Grist : faits vérifiés 253.

**5. Ce que ça te donne côté écran** (à toi de dessiner, GFS ne fait que dire où sont les lieux) :

- **« Nouvel attribut › Lieu »** : ouvert quand `places()` rend au moins une table, **grisé avec sa raison sinon** (« Le document n'a pas encore de lieux : créez un annuaire des lieux ou réglez le plan dans GFS » : à écrire dans ta langue de texte, avec `{nom.gfs}`), jamais masqué. **GFS ne crée aucune table de lieux pour toi** : sans table, `places()` rend `[]`.
- **Le modèle « Réservation de salles »** pioche dans les salles de la table des lieux (`Use` = `Meeting`) au lieu d'une liste figée (`Resource` en Choix), et le volet de gauche a une rubrique « Lieu » : cocher « Salle Atlas » ne montre que ses créneaux (même mécanique que la rubrique « Personne »).
- **Un agenda commun des salles** est un agenda comme un autre, partagé comme un fichier (contrats 11.19 : les événements suivent le partage de l'agenda) ; ce qui concerne « libre » et « occupée jusqu'à 15 h » sera une consigne de plus (018), pas celle-ci.

**6. Seule, sans GFS** (ou un GFS d'avant : `places()` rejette `GFS_INCONNU`) : l'attribut « Lieu » reste grisé avec la phrase commune, ton lieu en texte continue de marcher.

**Ce que cette consigne ne dit pas** : rien sur les chevauchements, la vue par salle ni le créneau libre (tes idées 14 du `docs/idees.md`, « en attente ») ; rien sur la recherche d'un lieu dans ton propre menu ; **« Rattacher mes événements existants » n'est pas demandé et ne sera pas proposé**.

## Pourquoi

Le porteur veut un annuaire des lieux (les salles de réunion, les bureaux) **relié à Calendar+** : une réunion se tient dans une salle qui existe dans le document, pas dans un texte retapé (04/12). Côté GFS, l'annuaire des lieux est livré (contrats 11.22 : les mots, les places, les équipements, les occupants) et l'appel qui te dit où sont les lieux l'est aussi (5.4, point 21). Il manque ton côté : sans cette consigne, la colonne « Lieu » n'existe pas et rien ne relie un événement à une salle (faits vérifiés 252 : ton courtier laisse déjà passer la colonne, ton agenda n'a pas encore la sienne).

## Fait quand

Dans GFS, **« Nouvel attribut › Lieu » pose une colonne Référence vers la table des lieux** d'un agenda, Grist y montre le nom de la salle choisie, le modèle « Réservation de salles » ne propose que les salles de la table, cocher une salle dans le volet de gauche ne montre que ses créneaux, **et rien ne change dans un document sans table de lieux ni pour un GFS d'avant**. Écris « 017 · faite » dans ta page d'état et dis ce que tu n'as pas pu mesurer.
