# 123 · Calendrier+ te demande ses exports : l'appel « fabriquer » arrive dans GFS (kit 0.45.0), quatre modèles, un export PNG et une réponse sans écran

App : Publipostage+ (`lombre33/publipostageGrist`) · posée le 04/12/2026 · décision du porteur du 04/12 (« Tout, clic compris » : « l'interopérabilité entre les apps, c'est le cœur de GFS ») · demande de Calendrier+ (sa page d'état, « Demandes à GFS », « Pour Publipostage+ : les exports de l'agenda », relancée le 04/12 avec la période) · contrats 5.4 point 20, 2.7 point 9 · faits vérifiés 255 · kit 0.45.0
quand : après ta 122 (ou avec elle : le kit 0.45.0 contient le 0.44.0) ; du code dans ton app : quatre modèles au catalogue, un export PNG, une réponse à un appel de plus ; GFS rejoue la mesure avec ta vraie app quand ta page dit « 123 · faite »

## Quoi

**1. Avance la référence du kit** au commit `4957583` (kit 0.45.0, qui contient la marque blanche et les noms de la 122 : si tu n'as pas encore fait la 122, passe directement à ce commit), dans un commit à part, relu. L'étiquette `v0.45.0`
est posée par le porteur, le cloud ne peut pas la poser. Nouveauté du kit : `GfsLink.onFabriquer(handler)` (README du kit, « Demander un fichier à une autre app », avec l'exemple de `onFabriquer`).

**2. Quatre modèles de Calendrier+ au catalogue de `templates-gallery/`.** Calendrier+ les a dessinés dans ton format (`pack.json`, `template.html`), un dossier chacun, dans son dépôt (`lombre33/grist-widget-calendar-plus`,
`docs/demandes-gfs/modeles-publipostage/`, écrits par son outil et gardés par son essai : copie-les tels quels ; une correction se demande à Calendrier+) :

| Modèle | Format | Table de la page |
| --- | --- | --- |
| `agenda-linkedin-semaine` | 1080 × 1080 px (285,75 mm) | `Calendrier_Agendas` |
| `agenda-linkedin-mois` | 1080 × 1350 px | `Calendrier_Agendas` |
| `agenda-pdf-detaille` | A4, une page par événement, QR code d'inscription | `Calendrier_Events` |
| `agenda-programme` | A4, le programme d'un macro-événement | `Calendrier_Macros` |

Tu y ajoutes ce qui est à toi (`captures.json`, `exemple.json`, les captures et la vignette, prises chez toi). Famille `calendrier` : **ces modèles ne créent aucune table** (`tables: false` au catalogue) ; les tables sont celles que Calendrier+
crée. À toi de dire si la famille demande une ligne de plus dans `templates-gallery/families/`. Une fois copié, chacun se modifie comme n'importe quel modèle de ton app.

**3. Un export PNG, fond transparent**, à la taille du format de la page du modèle (LinkedIn : 1080 × 1080 et 1080 × 1350 px). Tu n'as aujourd'hui que PDF, Word, OpenDocument, Excel et e-mail : c'est une fonction de ton app à part entière (la personne
l'a aussi sans Calendrier+), pas seulement une réponse à l'appel.

**4. Réponds à l'appel `fabriquer`** (`GfsLink.onFabriquer`, contrats 5.4 point 20, à lire en entier : tout y est). Ce que GFS fait : Calendrier+ reste l'app active, GFS démarre ta page **cachée** dans un second cadre (`visibility: hidden`, à la taille d'un
cadre : elle peut dessiner), t'envoie l'appel, vérifie ton fichier et le rend à Calendrier+. Ce que tu reçois : `{ de: { app }, modele, format, table, lignes, periode?, nom? }`.

- **Aucune donnée dans l'appel** : `lignes` ne porte que des numéros ; **tu lis la table toi-même** dans Grist, avec ton manifeste (`lit: ["*"]` : rien à déclarer chez GFS ; la 012 de Calendrier+ parlait de `Calendrier_*`, ce n'est plus nécessaire).
  Les packs de Calendrier+ ont pour table principale `Calendrier_Agendas` (ou `Calendrier_Macros`) alors que l'appel porte les lignes de `Calendrier_Events` (les événements de la période, déjà filtrés) : **si ton moteur ne sait pas rendre une boucle
  d'événements dans ces conditions, ne le contourne pas : dis-le dans « Questions pour GFS »** (GFS et Calendrier+ le règlent ensemble).
- **`modele`** est un texte que GFS ne lit pas : la première fois, l'identifiant d'un modèle de ton catalogue (`agenda-linkedin-mois`) ; ensuite, celui d'un fichier à toi (la copie que la personne a pu modifier). Tu copies le modèle du catalogue dans le document
  comme tu le fais pour tout modèle (ta galerie), et **tu réponds avec `modele: { app: 'publipostage', id, type }` : le fichier à toi que le modèle a servi**, pour que Calendrier+ propose « Modifier le modèle » (`openFile`) et te le redonne la fois suivante.
- **`periode: { du, au, libelle }`** (facultatif) : deux jours `AAAA-MM-JJ` et un libellé dans la langue de Calendrier+ (« Décembre 2026 »). Le titre des modèles (« CE MOIS-CI ») doit pouvoir le prendre : une valeur de plus que l'appel te passe, **à toi de dire comment**
  elle entre dans un modèle (une variable de plus, par exemple) ; sans elle, le modèle garde son titre.
- **Tu réponds** `{ fichier, nom?, modele? }` : `fichier` est un `File` du format demandé (`png` ou `pdf`), GFS vérifie sa taille (1 octet à 50 Mo) et ses premiers octets (`%PDF-`, l'en-tête PNG), nettoie le nom et lui pose la terminaison. Une erreur se rend par son code :
  `GFS_INTROUVABLE` (le modèle n'existe pas), `GFS_ACCES` (tu ne peux pas lire la table), le reste `GFS_ECHEC`, avec une phrase en clair dans la langue de la page : Calendrier+ la montre telle quelle.
- **Rien à l'écran** : ni focus, ni fenêtre, ni `ouvrir`, `choisir`, `ranger`, `joindre` ni barre (GFS répond `GFS_INCONNU` à ces appels, une app que la personne ne voit pas n'ouvre rien devant elle). **Pas de table créée à son insu** : si une fabrication demande un `AddTable`,
  GFS ouvre la fenêtre « Créer des tables pour fabriquer ce fichier ? » ; refusée, tu reçois le refus habituel. Tu as 90 s pour démarrer et 120 s pour fabriquer (le temps d'une fenêtre de GFS ne compte pas) ; une fabrication à la fois ; ton cadre reste 30 s en place après ta
  réponse, puis il est détruit : **n'écris rien en mémoire que tu comptes retrouver**.

**5. Ce que GFS a déjà fait** : ton manifeste déclare `actions.fabrique: { formats: ["png", "pdf"] }` (et celui de Calendrier+ `actions.fabriquer`). Mesuré avec deux sondes dans un vrai Grist (faits vérifiés 255, `labo/run-fabriquer.mjs`, 40 vérifications) : jamais encore avec ta
vraie app. Essaie chez toi avec une copie de GFS (`consignes/TESTER-AVEC-GFS.md`) : une page de test qui appelle `fabriquer` te suffit tant que Calendrier+ n'a pas branché ses boutons.

## Pourquoi

Le porteur veut que les apps se croisent : Calendrier+ dessine les modèles de ses exports, tu les rends, et la personne ne quitte pas son agenda (« tu designes un modèle que l'on va hardcoder, avec PP+, et c'est éditable par les gens », 03/12). C'est le premier geste où une app
travaille pour une autre sans que la personne la voie : d'où le cadre caché, les deux seuls appels permis et la question des tables.

## Fait quand

Ta page dit « 123 · faite » avec le commit de l'app, et : le kit est à `4957583`, les quatre modèles sont au catalogue, l'export PNG existe, et ton `onFabriquer` rend un PNG puis un PDF valides pour `agenda-linkedin-mois` sur un document qui a les tables `Calendrier_*`, avec `modele`
dans la réponse. GFS rejoue alors la mesure avec ta vraie app et la vraie Calendrier+.
