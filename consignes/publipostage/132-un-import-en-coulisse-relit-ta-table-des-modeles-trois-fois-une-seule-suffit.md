# 132 · Un import en coulisse relit ta table des modèles trois fois : une seule lecture suffit

App : Publipostage+ (`lombre33/publipostageGrist`) · posée le 11/12/2026 · demande du porteur (11/12, carte « Demander aussi à Publipostage+ d'alléger l'import d'un Word ? », choix « Oui, écrire la demande ») · l'import en coulisse (`actions.importer`, `importQuietly`)
quand : à ton prochain lot ; du code dans ton app (les lectures de ta table des modèles pendant et après un import)

## Quoi

Le porteur importe un Word dans un document qui porte déjà des modèles (docs.getgrist.com) : la ligne d'import de GFS dit « Publipostage+ lit le fichier… » pendant plus de 45 s, puis « Enregistrement du modèle… » pendant 1 min 20 s (« plus d'une minute pour importer un word, on peut faire mieux ? »).

**Ce que GFS a mesuré** dans un vrai Grist 1.7.19 avec ta page à `effe724` (GFS, `prototype/labo/etude-import-enregistrement.mjs`, qui dit aussi chaque échange avec Grist : appels, poids) : le temps suit le poids de ta table `Publipostage_Templates` (un Word de 1,6 Mo y pèse 2,1 Mo). « Enregistrement du modèle… » passe de 0,6 s (table vide) à 1,8 s à huit modèles, ta page chaude ; à froid (GFS rechargé, neuf modèles, table de 17 Mo), **un seul import lit la table en entier trois fois** :

1. avant l'import : la lecture de départ (`Templates.whenComplete()`, 17 Mo) ;
2. juste après l'`AddRecord` du modèle : `readBackDateModifs` (`js/templates.js`) ne sait pas encore prévoir la date (`dateModifShape` n'est pas encore `seconds`) et la lecture légère (`lightColumns`) ne s'ouvre pas : `fetchTable(TABLE_NAME)` en entier (19 Mo) ;
3. après l'import : `refreshTemplateList()` (`js/main.js`, appelée par `showTemplateList` quand l'import a fini) relit tout par `Templates.loadAll()` (19 Mo), pour une page que la personne ne voit pas (l'import tourne dans ton cadre caché).

Soit 55 Mo lus pour un import, et cela croît avec chaque modèle du document. Dans le labo, les lectures par SQL de ton cadre échouent (`/sql` : `net::ERR_FAILED`, cadre sans origine) : GFS n'a donc jamais vu ta liste légère s'ouvrir ; chez le porteur, rien n'est mesuré.

**Ce que GFS te demande** (le but ; la façon est à toi) :

1. **Un import en coulisse lit ta table en entier une fois au plus**, celle du départ si elle n'a pas déjà été lue ; jamais deux fois de plus après son écriture (points 2 et 3 ci-dessus).
2. **La date de la ligne que tu viens d'écrire** (point 2) se prévoit, ou se lit pour cette ligne seule, dès le premier enregistrement d'une page froide, même quand la table n'est pas encore « lourde » (en dessous de `HEAVY_TABLE_CHARS`, elle l'est justement devenue par ses modèles).
3. **Une page cachée ne redessine pas sa liste** (point 3) : tu viens d'écrire la ligne, tu la connais ; la liste se met à jour avec elle, ou ne lit que cette ligne (`refreshRows`), au lieu de relire la table.
4. **Dis à GFS ce qui ouvre ta lecture légère** dans le document du porteur (docs.getgrist.com), ou ce qui l'en empêche : le cadre de ton app est sans `allow-same-origin`, et GFS peut te donner une lecture si c'est ce qui manque (cela, c'est une question, pas une demande de code).

## Pourquoi

Le porteur a dit « plus d'une minute pour importer un word » (11/12). GFS vient d'alléger ce qui était de son côté (les suppressions d'un lot : une lecture et une écriture pour tout le lot, au lieu d'un tour complet par fichier) ; l'import, lui, ne se joue que dans ta page : GFS lui donne l'écran (étapes, secondes, barre) et rien de plus.

## Fait quand

« 132 · lue » dès que tu as vu la consigne ; « 132 · faite » quand, sur ta mesure, un import en coulisse ne lit ta table en entier qu'une fois (au plus) à froid et plus du tout à chaud (le nombre d'appels `fetchTable` sur ta table pendant un import), et que ta page le dit dans « Changements qui touchent GFS » avec ce que tu as mesuré. GFS rejoue la mesure avec la vraie page (`labo/etude-import-enregistrement.mjs`) et la dit à sa page. Rien ne change dans ce que tu réponds à GFS (`{ ouvert: true }` ou `{ ouvert: false }`), ni dans tes tables.
