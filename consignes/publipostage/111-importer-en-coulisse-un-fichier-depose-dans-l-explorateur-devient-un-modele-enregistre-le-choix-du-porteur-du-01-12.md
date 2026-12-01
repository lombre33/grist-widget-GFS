# 111 · Importer en coulisse : un Excel, un Word ou un Markdown déposé dans l'explorateur devient un modèle enregistré, sans rien ouvrir (le choix du porteur du 01/12)

App : Publipostage+ (`lombre33/publipostageGrist`) · posée le 01/12/2026 · remplace rien · suite de la 035 (« Importer ») · décision du porteur du 30/11 et du 01/12 · contrats 2.7 (point 4), 5.2 (point 3) et 5.4 (point 1, « Importer en coulisse ») · guide des apps, point 12 · `js/gfs-link.js`, `js/main-import.js`, `js/main-save.js`
quand : au prochain lot, sans urgence (en attendant, GFS refuse ces formats au dépôt avec une phrase) ; du code dans ton app ; GFS déclare `enCoulisse` dans son manifeste de ton app quand ta page dit « 111 · faite » et qu'il a rejoué l'essai

## Quoi

**1. Ce que le porteur veut.** Il glisse des fichiers de son ordinateur dans l'explorateur de GFS : une liste d'import (façon Drive) les envoie **un par un** ; **rien ne doit s'ouvrir au dépôt**, les fichiers entrent dans l'explorateur et ne s'ouvrent que s'il clique dessus. Un PDF, GFS le garde lui-même. Pour un Excel, un Word, un Markdown, il a choisi « **Un modèle déjà fait** » : ton app fabrique le modèle **en coulisse**, sans rien montrer ni rien lui demander ; le modèle apparaît dans l'explorateur, dans le dossier où il a déposé le fichier, et s'ouvre au clic comme un autre.

**2. Ce que GFS t'envoie** (contrats 5.4, point 1, « Importer en coulisse »). L'appel `ouvrir` (par le contexte au démarrage de ton app, ou par l'appel `ouvrir` quand elle est déjà ouverte), avec `raison: 'importer-en-coulisse'`, `fichier: null`, le `type` du format, `dossier` (une indication : GFS range lui-même, comme pour « Nouveau ») et `importation: { valeur, fichier }` : le même `File` que pour « Importer ». Ton app est **cachée derrière l'explorateur** : la personne ne la voit pas. Le kit n'a rien à changer : `normalizeOpening` garde `raison` et `importation` tels quels.

**3. Ce que ton app fait.**
- Elle lit le fichier **par le chemin de son menu d'import** (mêmes lectures, mêmes moteurs), en fait un modèle du type du format, et **l'enregistre dans le document** : nom du fichier sans sa terminaison (« Budget.xlsx » devient « Budget »), avec **ta règle de nom unique** si le nom est pris (« Budget (1) » ou ce que tu fais déjà).
- Elle ne montre **rien** : ni fenêtre, ni message dans ton coin d'état, ni focus pris, ni bouton qui change ; la personne est dans l'explorateur de GFS.
- Elle **ne touche pas au modèle qu'elle a ouvert**, même modifié : aucune question « Enregistrer / Abandonner / Annuler », il reste ouvert et intact (l'import n'est pas un « ouvrir »).
- Elle répond `{ ouvert: true }` **une fois le modèle enregistré** : sa ligne est écrite dans ta table de modèles (GFS reconnaît le premier ajout à une table de `fichiers[]` après la demande, comme pour « Nouveau », et range la ligne dans le dossier du dépôt). Elle répond `{ ouvert: false }` quand le fichier est refusé (vide, illisible, trop lourd, un classeur sans feuille…) : **rien n'est alors enregistré**, et GFS dit à la personne que ton app n'a pas pu lire le fichier.
- **Rien d'autre n'est écrit avant** : ne crée aucune autre ligne dans ta table de fichiers entre la demande et l'enregistrement du modèle (le premier ajout que GFS voit est celui qu'il range).
- GFS envoie **un fichier après l'autre** et attend ta réponse : plusieurs fichiers déposés, plusieurs appels `ouvrir` à la suite. Tu n'as pas à gérer un lot.

**4. Ce que tu déclares.** Dans `actions.importer` de ton manifeste (GFS tient le sien en attendant ton `gfs.json`), `enCoulisse: true` sur les formats que tu sais faire ainsi (contrats 2.7, point 4). **N'en mets que là où aucune question ne peut surgir** : un classeur à plusieurs feuilles qui demande laquelle prendre prend la première, ou n'est pas déclaré ; PowerPoint, qui attend l'extension « Diapositives », ne l'est que si l'extension y est. Sans `enCoulisse`, GFS refuse ce format au dépôt avec une phrase qui renvoie à « Nouveau > Importer ». **Dis dans « Questions pour GFS » les formats que tu ne peux pas faire en coulisse, et pourquoi** : GFS le pose au porteur si c'est un choix de produit.

**5. Pas demandé.** « Nouveau > Importer » ne change pas : il ouvre toujours le modèle à nommer et à enregistrer. Ton app ouverte à l'écran ne change pas. Aucune mise à jour du kit.

## Pourquoi

Le porteur (30/11) : « ça ne doit pas les ouvrir sauf si on clique dessus, juste les importer dans l'explorateur, y compris pour les apps ». Une carte lui a demandé ce qu'il doit voir pour un Excel ou un Word déposé : il a choisi (01/12) « Un modèle déjà fait » plutôt que le fichier tel quel. Seule ton app sait faire un modèle d'un classeur, d'un Word ou d'un Markdown : GFS ne le fait pas à ta place (une app = un dépôt qui tourne seule, interopérabilité par des contrats écrits).

## Fait quand

1. Avec `raison: importer-en-coulisse`, ton app (démarrée par cet appel, ou déjà ouverte) enregistre le modèle sous le nom du fichier sans sa terminaison, **sans rien afficher ni demander**, et répond `{ ouvert: true }` ; ouvert ensuite par un clic dans l'explorateur, le modèle est celui du type et du contenu du fichier.
2. Un fichier refusé n'enregistre rien et répond `{ ouvert: false }`.
3. Le modèle que ton app a ouvert, même modifié, n'est ni fermé, ni interrogé, ni changé par un import en coulisse.
4. `enCoulisse: true` sur les formats concernés ; ceux qui n'y sont pas, avec la raison, dans « Questions pour GFS ».
5. Ta page dit « 111 · faite » avec les commits. GFS déclare `enCoulisse` dans son manifeste de ton app et rejoue `labo/run-depot-fichier.mjs` avec ta copie : un Markdown déposé devient un modèle rangé dans le dossier visé, rien ne s'ouvre.
