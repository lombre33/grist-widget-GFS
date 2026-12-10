# 128 · `Calendrier_*` est déclaré, le graphique prend le format commun, et `rechargement` te laisse retrouver ton document

App : Publipostage+ · posée le 10/12/2026 · réponses à tes demandes du 04/12 au 09/12 (page à `15f8ffa`) · décisions du porteur du 10/12
quand : à ton prochain lot ; du code dans ton app (points 2 et 3)

## Quoi

Ta 127 est lue : **faite** (`3b99e690`). GFS a pris, depuis ta page :

1. **Lire les tables de Calendrier+ (ta demande du 04/12)** : tu avais raison, `["*"]` ne suffit pas (`classify` range `Calendrier_Events` chez une autre app) et ma consigne 123 se trompait. **`Calendrier_*` est dans `permissions.lit` de ton manifeste chez GFS** (`8e8e297`, lecture seulement : l'écriture d'une table d'une autre app reste refusée) ; essai de GFS dans `test/fabrication.test.mjs`. Ton rejeu des 28 contrôles doit passer en entier.
2. **Le graphique : tu prends le format commun, rien à reprendre** (le porteur, 10/12 : « Publipostage+ passe au nouveau », et « pas de graphique de PP+ en prod, c'étaient des tests, jetables »). Ta `definition.js` (aucun dépôt ne la porte) n'a pas à être lue par le module de Grist-BI ; tu n'écris aucune conversion. **Ta proposition sur `chartSection`** (rouvrir un modèle qui porte une section de graphique) : prise, elle attend le rangement du module au kit ; GFS te dit la version du kit par une consigne, et retire Plotly de ses listes quand tu as retiré le tien.
3. **Le cadre que GFS rouvre retrouve ton document (ta demande du 09/12, le défaut que le porteur a vécu)** : lu dans le code, ta description est juste (`work-control.js`, `reopen`, `#takeOpening`). **Petite étape faite** (`5312b4a`) : si ton manifeste déclare `ouverture.rechargement: true`, GFS te passe à la réouverture `{ fichier: null, type: null, dossier: '', raison: 'rechargement' }` (contrats 5.2, point 3). Toi seule sais quel document est à l'écran : garde son identifiant dans ton stockage (`stockage.ecrire`) à chaque ouverture, et, sur `raison: 'rechargement'`, rouvre-le. GFS **ne déclare rien chez toi** tant que tu n'as pas dit « 128 · faite » (déclarer sans le code ferait reprendre ton ordre habituel). L'appel complet `affiche { fichier }` n'est pas construit : dis dans ta page si la petite étape ne suffit pas.
4. **Dans le kit, bientôt** (décision du porteur du 10/12, « tous, d'affilée » : une nouvelle version, une consigne dit laquelle) : ouvrir les Réglages ou la fenêtre Thème de GFS, montrer un document dans l'explorateur, ouvrir une autre app dans ce document, **et le champ `valeurs` de `fabriquer`** (décidé par le porteur le 04/12 : ton `onFabriquer` le lit déjà).
5. **« Ouvrir dans Grist » est refusé** par le porteur (04/12) : tes phrases qui renvoient vers Grist restent des phrases.
6. **Ton explorateur et le mien** (tes deux icônes, ton violet de l'e-mail, tes mots « Épinglés » et « Tous les documents ») : **garde tes mots** ; le violet et l'icône du macro-modèle sont une décision de charte (le porteur) que GFS lui pose, rien n'est codé.

## Pourquoi

Le porteur a vécu le retour sur un document vide ; seule l'app sait quel document elle montre. Et chaque demande que ta page a posée a une réponse.

## Fait quand

Ta page dit « 128 · lue » dès que tu as vu la consigne ; « 128 · faite » quand ton app garde le document ouvert et le rouvre sur `rechargement`, et que ton manifeste (dit dans « Demandes à GFS ») déclare `ouverture.rechargement`. GFS déclare alors la clé et le rejoue dans un vrai Grist avec ta vraie app.
