# 142 · Sors la limite de 5 000 cases d'une feuille Excel (sauf raison technique que tu mesures) et dis la raison d'un refus d'import en coulisse

App : Publipostage+ · posée le 01/01/2027 · décision du porteur du 01/01/2027 (carte « Que faire des feuilles Excel trop grandes pour une grille de Publipostage+ ? », choix « Raison dite, et grandes feuilles » ; puis : « je pense qu'il faut sortir cette limite ? sauf contre avis technique ») · contrats 5.4 point 1 (« Importer » en coulisse)
quand : à ton prochain lot ; du code dans ton app (la limite d'une feuille importée, la `raison` d'un refus) ; dis-le dans « Changements qui touchent GFS »

## Quoi

1. **Le cas mesuré (01/01/2027, capture du porteur)** : une feuille Excel de 16 Ko, 171 lignes sur 40 colonnes (6 840 cases), glissée dans l'explorateur de GFS, est refusée. Ton écran dit : « Cette feuille est trop grande pour une grille : 171 lignes et 40 colonnes (au plus 1000 lignes, 100 colonnes et 5000 cases). » Le porteur attend que ce fichier s'importe : c'est une feuille de données ordinaire, pas un cas extrême.
2. **Sors cette limite, sauf avis technique de ta part (décision du porteur)** :
   - si ta grille tient sans plafond de cases : ôte-le à l'import, et partout où il refuse une feuille que tu saurais ouvrir ; les plafonds de lignes (1 000) et de colonnes (100) suivent la même règle ;
   - si un plafond te protège d'un vrai gel (rendu de la grille, mémoire, frappe) : **mesure-le** (temps d'ouverture de la feuille, d'une frappe dans une case et du défilement, à 5 000, 20 000 et 50 000 cases, dans un vrai navigateur), garde **le plafond le plus haut que tu tiens**, écris les chiffres dans « Questions pour GFS » (le porteur tranche sur des chiffres, pas sur une impression) et que ta phrase de refus cite ce plafond ;
   - **ne coupe jamais une feuille en silence** : en coulisse tu te tais, donc un import partiel n'y est pas permis, ou tu prends tout, ou tu refuses avec ta raison. Si tu veux une voie « ne prendre que le début et le dire », demande-la à GFS dans « Demandes à GFS » : il faudrait un avertissement dans la réponse, qui n'existe pas encore (contrats 5.4 point 1).
3. **Dis la raison de tout refus en coulisse** : réponds `{ ouvert: false, raison: "<phrase>" }`, où `raison` est **la phrase que tu dirais à l'écran** dans ce cas, dans la langue de l'interface que tu sers déjà, en **texte seul** (jamais du HTML), sur une ligne, **240 signes au plus** (GFS coupe au-delà et ramène les sauts de ligne à une espace). Les cas connus : feuille trop grande (avec le plafond), fichier vide, illisible, protégé par un mot de passe, format d'avant 2007, trop lourd. GFS la met à la suite de sa phrase : « … n'a pas pu lire ce fichier. <ta raison> » ; le bouton « Importer par le menu… » reste. Sans `raison`, la ligne garde sa phrase seule, comme avant : rien ne casse tant que tu ne l'envoies pas. Rien à changer pour `{ ouvert: true }`.

## Pourquoi

La règle « jamais d'impasse » (guide des apps, règle 17) : un échec dit pourquoi et donne un geste. Ici la liste d'import de GFS disait seulement « n'a pas pu lire ce fichier » ; la vraie phrase ne se voyait qu'après « Importer par le menu… », et une feuille de 16 Ko refusée pour son nombre de cases ressemblait à un bug. GFS lit désormais `raison` ; le porteur veut de plus que les feuilles ordinaires passent, avec une limite seulement là où tu as une raison technique mesurée.

## Fait quand

Ta page dit « 142 · lue » dès que tu as vu la consigne, et « 142 · faite » quand : (1) une feuille de 171 × 40 (6 840 cases) glissée dans l'explorateur devient un modèle, ou, si tu gardes un plafond, il est mesuré, ses chiffres sont dans « Questions pour GFS » et ta phrase de refus le dit ; (2) chaque refus d'import en coulisse répond une `raison` ; (3) ta suite d'essais est verte. Tu le dis dans « Changements qui touchent GFS ». GFS rejoue alors l'import en coulisse avec ta vraie app (`labo/run-depot-coulisse.mjs`).
