# Étude : un annuaire des lieux, lié à Calendrier+ (04/12/2026)

Étude, **rien n'est codé** : le porteur demande si, avec les outils déjà en place pour les bureaux (le plan des bâtiments), on peut avoir un **annuaire des lieux**
(salles de réunion, bureaux…), rattachables à une personne mais pas forcément, pour voir par exemple les salles de réunion disponibles, et le **relier à
Calendrier+**. Lecture du dépôt de GFS et de celui de Calendrier+ (référence `90c3ab6`, 0.47.0), deux mesures (faits vérifiés 252). Le bouton « Rattacher mes
événements existants » a été refusé : il n'est pas reproposé.

## En bref

- **Oui, et la moitié existe déjà.** Les lieux sont dans une table du document (`Directory_Places`), avec le genre (site, bâtiment, étage, local), l'usage
  (bureau, **salle de réunion**, circulation, technique), le nombre de places, l'adresse, le plan et le tracé. Une personne y est reliée par sa colonne « Bureau » ;
  un lieu peut n'avoir personne, ou plusieurs personnes (places).
- **Mesuré dans le labo « vrai Grist » : un annuaire posé sur la table des lieux marche déjà, sans une ligne de code** (« Nouvel annuaire », table des lieux).
  On a la liste, la recherche (« visio » trouve la salle équipée), les filtres (genre, usage, équipements) et la fiche. Mais il parle de « personnes », garde
  des sections qui n'ont pas de sens pour une salle (Groupes, Démarches), n'a pas de filtre « au moins 8 places » et ne dit pas qui est installé dans le lieu.
- **Une salle de réunion est aujourd'hui traitée comme un bureau** : sa carte dit « 0 sur 12 places » et on peut la choisir comme « Bureau » d'une personne.
- **Le lien avec Calendrier+ n'existe pas encore, mais rien ne l'empêche.** Mesuré avec le vrai manifeste de Calendrier+ : le courtier de GFS laisse déjà l'app lire la
  table des lieux, créer une colonne « Lieu » qui la vise (avec son nom affiché) et l'écrire. Ce qui manque est de l'autre côté : Calendrier+ n'a pas de « Lieu » lié
  (son modèle « salles » est une liste de choix figée : « Salle 1 », « Salle 2 »…).
- **La disponibilité n'est calculée nulle part.** Calendrier+ ne signale pas les chevauchements, n'a pas de vue « par salle », ni de « trouver un créneau libre » (ses
  idées « en attente » du 03/12). Où la lire est la vraie question (section 5) : je conseille Calendrier+, qui doit de toute façon savoir si deux réservations se chevauchent.

## 1. Ce qui existe déjà dans GFS

| Besoin | Ce qu'il y a | Où |
|---|---|---|
| Une table des lieux | `Directory_Places` : `Name`, `Kind` (Site, Building, Floor, Room), `Use` (Office, Meeting, Circulation, Service), `Address`, `Lat`, `Lng`, `Capacity`, `Plan` (image), `Shape` (tracé), `Parent` (le lieu qui le contient). Créée par GFS **avec l'accord** de la personne, ou une table qui a déjà `Name`, `Kind` et `Parent`. Une table ordinaire du document, pas une table de GFS | contrats 11.16 points 1 et 6 |
| Rattacher un lieu à une personne | une colonne « Bureau » (référence) dans la table des personnes ; à choisir ou créer sur place. Un lieu sans personne est normal ; plusieurs personnes peuvent avoir le même lieu | 11.16 point 2 |
| Lieu sans personne | la vue « Plan » liste tous les lieux, avec ou sans occupant ; un lieu vide dit « Personne n'est installé ici pour l'instant » | `annuaire-plan-view.js` |
| Voir les lieux | la vue « Plan » : l'arbre des lieux, l'image du plan avec les locaux tracés, le décompte des personnes, les filtres de l'annuaire qui estompent les lieux, un fond de carte OpenStreetMap en option | 11.16 points 3 à 17 |
| Situer une personne | la fiche d'une personne montre le chemin de son bureau et « Voir sur le plan » | 11.16 point 5 |
| Un annuaire d'autre chose que des personnes | **n'importe quelle table du document** peut être la « table des personnes » d'un annuaire (`isPeopleTable` ne refuse que `_grist_` et `GFS_`) : mesuré, section 3 | `annuaire-schema.js` |
| Dire où est la table des lieux à une app | rien pour les lieux. Pour les personnes : l'appel `annuaires` et `choisirPersonne` (`actions.personnes`) | contrats 5.4 point 17 |

## 2. Ce que Calendrier+ sait déjà (lu dans son dépôt, `90c3ab6`)

- **Une colonne « Lieu » lue** (rôle `place`) : colonne Texte, Choix ou **Référence**, jamais écrite par l'app ; son libellé est montré dans la bulle de l'événement
  (`app/grist/mapping.js`, `entries.js`). Le volet de gauche fait une **rubrique de filtres par colonne Référence** : cocher une salle ne montre que ses événements.
- **Un modèle « Réservation de salles et de matériel »** : sa colonne `Resource` est un **Choix** à quatre valeurs d'exemple (Salle 1, Salle 2, Amphithéâtre,
  Vidéoprojecteur), plus le nombre de participants et le statut (Demandée, Confirmée, Annulée). Les salles ne viennent donc d'aucune table : on les retape.
- **Personne en référence vers l'annuaire** (consigne 004, kit 0.38.0) : c'est le modèle à suivre pour « Lieu en référence vers les lieux » (l'app demande à GFS où est
  la table, crée la colonne en deux lots, GFS laisse passer la colonne d'aide).
- **Pas de « Lieu » parmi les attributs** (Niveau, Places, Inscription, Date limite, Accessible, Consignes, Personnes, Réponse, Macro), pas de vue par salle (ses vues :
  jour, semaine, mois, année, liste, Gantt), **« chevauchements signalés », « vue par personne ou par salle (kit) » et « trouver un créneau libre » : en attente**
  (`docs/idees.md`, 14).
- Les agendas sont des fichiers de l'explorateur : leurs événements **suivent le partage de l'agenda** (consigne 007, contrats 11.19). Ce détail pèse sur la disponibilité (section 5).

## 3. Ce qui a été essayé (faits vérifiés 252)

1. **Le courtier, avec le vrai manifeste de Calendrier+** (`sonde-courtier-lieu.mjs`, code réel de `js/broker/filter.js`) : lire `Directory_Places` passe (la table est « de la
   personne »), `AddColumn Ref:Directory_Places` passe, `SetDisplayFormula $Place.Name` passe (le drapeau `actions.personnes.reference` n'est pas limité aux personnes : il demande
   seulement que l'app lise la table visée), écrire la colonne passe. **Rien à changer dans le courtier pour que Calendrier+ relie un événement à un lieu.**
2. **Un annuaire sur la table des lieux, par l'écran, dans le labo « vrai Grist »** (`sonde-annuaire-lieux.mjs`, grist-static, 700 × 400, souris) : huit lieux (une salle équipée
   d'un écran et de la visio, deux autres salles, un bureau, un couloir…). « Nouvel annuaire », la table des lieux est proposée, le nom est `Name`, cinq champs (`Kind`, `Use`, `Capacity`, `Equipment`, `Address`). Résultat : les huit
   lieux en liste (« 8 personnes dans l'annuaire »), la recherche « visio » ne garde que la salle équipée, le panneau de filtres propose `Kind` (4 valeurs), `Use` (3 valeurs : « Meeting 3 »,
   « Circulation 1 », « Office 1 ») et `Equipment` (3), la fiche montre genre, usage, places, équipements et adresse. **Ce qui ne va pas** : le mot « personnes » ; les sections Groupes (« réservé aux propriétaires : eux seuls lisent les groupes d'une personne ») et Démarches (le guide des démarches) qui n'ont
   pas de sens pour un lieu ; **ni la capacité ni l'adresse ne se filtrent** (seuls Choix, Choix multiple, oui/non et Référence se
   filtrent) ; **pas d'arbre** (un niveau est une colonne, pas une profondeur variable : « Siège › Bâtiment A › Étage 1 » ne s'y range pas) ; aucun lien vers les personnes installées.

## 4. Ce qui manque

1. **Un annuaire des lieux prêt à l'emploi** : aujourd'hui il faut le régler à la main, et il parle de personnes.
2. **Des filtres de lieu** : « au moins N places » (un nombre ne se filtre pas) ; les équipements (écran, visio, tableau blanc) n'ont pas de colonne dans la table des lieux.
3. **Une salle de réunion n'est pas un bureau** : plus de « 0 sur 12 places », absente de la liste des bureaux d'une fiche (`officeChoices` ne retire que circulation et technique).
4. **La fiche d'un lieu** : son chemin, ses places, ses équipements, **qui y est installé** (les personnes dont c'est le bureau : le calcul existe déjà pour le plan), « Voir sur le plan ».
5. **Le lien avec Calendrier+** : (a) GFS dit à l'app où est la table des lieux (un appel comme `annuaires`) ; (b) Calendrier+ gagne un attribut « Lieu » en référence vers elle et branche son
   modèle « salles » dessus ; (c) le filtre par salle du volet de gauche existe déjà.
6. **La disponibilité** (section 5) et **réserver depuis la fiche d'un lieu** (ouvrir Calendrier+ avec la salle déjà choisie : un geste qui n'existe pas).

## 5. La disponibilité : où la lire

Trois voies, une seule vraie question : **qui sait si deux réservations se chevauchent ?**

- **A. Dans Calendrier+ (conseillé).** Il en a besoin de toute façon (chevauchements signalés, vue par salle, créneau libre : des demandes de l'app, pas de GFS). GFS donne le
  lieu en référence et l'annuaire des lieux ; la personne coche la salle dans Calendrier+ et voit ses créneaux. Rien n'est calculé deux fois.
- **B. Dans l'annuaire des lieux (« libre » ou « occupée jusqu'à 15 h », filtre « libres de 14 h à 15 h »).** GFS lit les événements d'un agenda déclaré par l'app (trois colonnes :
  lieu, début, fin) et calcule à la lecture, comme il le fait déjà pour le décompte des personnes. C'est ce qui répond le mieux à « les salles de réunion disponibles », mais :
  la même règle serait écrite deux fois (ici et dans Calendrier+) ; **les événements suivent le partage de leur agenda** : une salle prise dans un agenda que la personne ne voit
  pas paraîtrait **libre** (il faut donc **un agenda commun des salles**, visible de tous ceux qui réservent) ; il faut un contrat écrit (quelle table, quelles colonnes) et mesurer le
  coût avec des milliers d'événements (non mesuré).
- **C. Une colonne à formule dans la table des lieux** (« occupée maintenant »). Elle ne dit que « maintenant » : une formule n'a pas de paramètre, elle ne peut pas répondre à « de 14 h à 15 h ». Pas
  mesurée ; pas conseillée.

**Dans tous les cas** : les réservations d'une salle se rangent dans un **agenda commun des salles** (le modèle « Réservation de salles et de matériel » de Calendrier+ le fait déjà). Une salle prise dans l'agenda
personnel de quelqu'un ne se voit que par lui.

## 6. Ce que le porteur verrait dans son document

**Avec l'option « lieux + lien Calendrier+ » (A, conseillée)**
- Dans la fenêtre Annuaire, le sélecteur du haut propose « Personnes » et **« Lieux »** : une liste de tous les lieux (« 24 lieux », par exemple), avec la recherche et un panneau de filtres : genre, usage (« Salle de réunion »), **places (au moins 8)**,
  **équipements** (écran, visio, tableau blanc). Les sections qui n'ont pas de sens pour un lieu ne sont pas là.
- La fiche d'une salle : son chemin (« Siège › Bâtiment A › Étage 1 »), ses places, ses équipements, **qui y est installé** (aucun, pour une salle de réunion), « Voir sur le plan ».
- Une salle de réunion n'est plus un bureau : « 12 places », jamais « 0 sur 12 » ; elle n'est plus proposée comme bureau d'une personne.
- Dans Calendrier+ : « Nouvel attribut › **Lieu** » (grisé tant que GFS n'a pas de table des lieux, avec sa raison), le modèle « Réservation de salles » **pioche dans tes salles** au lieu d'une
  liste figée, et le volet de gauche a une rubrique « Lieu » : cocher « Salle Atlas » ne montre que ses créneaux.

**Avec l'option « tout » (B)**, en plus : une pastille « Libre » ou « Occupée jusqu'à 15 h » sur chaque salle, un filtre « Libres de 14 h à 15 h », et un bouton « Réserver » qui ouvre Calendrier+ sur la salle.

## 7. Mots : natif de Grist ou à créer

- **Table des lieux** (`Directory_Places`) : **à créer**, par GFS avec l'accord de la personne (une table ordinaire du document, pas une table de GFS). Déjà créée si le plan est réglé.
- **Colonne Référence, colonne « Bureau », colonne « Lieu »** : le type « Référence » est **natif de Grist** ; la colonne « Bureau » est créée par GFS avec l'accord de la personne, la colonne « Lieu » le serait par Calendrier+.
- **Annuaire des lieux** : **à créer**, pas natif ; un annuaire de plus dans la fenêtre Annuaire de GFS, comme celui des personnes (une ligne dans `GFS_Directories`).
- **Agenda des salles** : **à créer**, pas natif ; un agenda de Calendrier+ (le widget calendrier natif de Grist n'a pas de notion de salle ni de ressource).
- **Formule** : colonne à formule, **native de Grist**. **Disponibilité** : aucun outil natif ne la donne ; elle se calcule.

## 8. Ce qu'une consigne à Calendrier+ dirait (à écrire après le choix, `consignes/calendar-plus/016`)

Jamais de push dans l'app. Quoi : un attribut « Lieu » en référence vers la table des lieux (même mécanique que « Personne », kit 0.38.0), le modèle « Réservation de salles » qui l'utilise au lieu de `Resource` en Choix, un
agenda commun des salles ; et, si le porteur le veut, ses idées « vue par salle » et « trouver un créneau libre ». Pourquoi : le porteur veut l'annuaire des lieux relié à Calendrier+ (04/12). Fait quand : la colonne
« Lieu » d'un agenda est une référence vers les lieux, rejouée avec la vraie app dans le labo. Elle ne dit que ce que cette étude et la décision du porteur disent.

## 9. Pas mesuré

`docs.getgrist.com` et l'instance de la DINUM ; un document de plusieurs milliers d'événements ; Calendrier+ **avec** une colonne « Lieu » en référence (son code est lu, l'app n'est pas rejouée avec : sa colonne n'existe
pas encore) ; Firefox (consigne du 27/11) ; un non-propriétaire dans l'annuaire des lieux (« Modifier » y est grisé au labo). Une formule Grist de disponibilité n'a pas été essayée.
