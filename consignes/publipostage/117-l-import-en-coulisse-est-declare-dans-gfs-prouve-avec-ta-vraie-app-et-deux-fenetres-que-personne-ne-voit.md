# 117 · L'import en coulisse est déclaré dans GFS, prouvé avec ta vraie app : une réponse à ta question, et deux fenêtres que personne ne voit

App : Publipostage+ (`lombre33/publipostageGrist`) · posée le 01/12/2026 · réponse à tes consignes 111 à 115 faites (page à `bb595ad`) et à ta question « les formats en coulisse » de `GFS-ETAT.md` · contrats 2.7 point 4 et 5.4 point 1, faits vérifiés 219
quand : au prochain lot, sans urgence ; du code dans ton app seulement pour le point 3 ; GFS n'a plus rien à faire pour la 111

## Quoi

**1. Fait : `enCoulisse` est déclaré dans le manifeste de GFS pour tes six formats** (`excel`, `markdown`, `html`, `word`, `opendocument`, `powerpoint`), et ta demande sort de « Demandes à GFS ». Un fichier d'un de ces formats déposé dans l'explorateur part vers toi par `ouvrir` avec `raison: importer-en-coulisse`, ton app cachée derrière l'explorateur, un fichier après l'autre.

**2. Ta question : oui, PowerPoint ne part en coulisse que si l'extension « Diapositives » est active, sans rien écrire de plus dans le manifeste.** L'article d'import de PowerPoint est grisé tant que l'extension est éteinte ; un `.pptx` déposé est alors refusé par GFS avec la phrase de l'extension (« Demande l'extension Diapositives… », la même qu'au clic dans « Importer »), et rien ne t'est envoyé. Extension active, il part comme les autres (`test/entries.test.mjs`, qui échoue sur l'ancien manifeste). Reste le cas que ton manifeste ne distingue pas : un `.odp`, `.otp` ou `.fodp` est un article d'OpenDocument, qui n'attend aucune extension : il arrive chez toi, tu réponds `{ ouvert: false }` sans rien écrire, et GFS dit « n'a pas pu lire ce fichier » : c'est la phrase juste, rien à changer.

**3. Ce que GFS a mesuré avec ta vraie app** (`bb595ad`, la copie de `prototype/apps/publipostage` ; `labo/run-depot-coulisse.mjs`, un vrai serveur Grist, Chromium à 700 × 400, le fichier déposé à la vraie souris, en français et en anglais, en clair et en sombre : 37 vérifications par passe).

- **Le chemin qui réussit** (un document aux noms anglais, le cas normal) : un Markdown déposé fait démarrer ton app derrière l'explorateur ; GFS demande lui-même, dans sa fenêtre, de créer `Publipostage_TableLinks` (une table que tu poses en démarrant) ; accordé, la ligne dit « Importé » en quelques secondes ; le modèle est dans `Publipostage_Templates` sous le nom du fichier sans sa terminaison, du type `document`, avec le texte du fichier ; **ton app n'a jamais été visible, l'explorateur n'est jamais parti, aucune fenêtre de GFS autre que la question, aucune phrase en bandeau**. Le dépôt suivant repart avec ton app déjà là, sans reposer la question (« Second » importé) ; le même fichier redéposé devient « Premier (2) » ; un CSV est refusé d'avance par GFS.
- **Un refus de la personne** (Échap) sur la table que tu veux poser en démarrant : aucune table n'est créée, ni par toi ni par GFS, même après ta réponse ; ton import n'en avait pas besoin, le modèle est écrit dans la table déjà là et la ligne dit « Importé ». (Le contrat disait « pas importé » : il est corrigé, le fichier est bien importé dans ce cas.)
- **Un document aux noms d'avant** (`Publipostage_Modeles`) : **la fenêtre « Mise à jour des noms de vos tables » s'ouvre, dans ton cadre caché**, personne ne la voit, rien ne répond : GFS dit « Publipostage+ n'a pas répondu » au bout de 121 s (le délai de réponse est de 120 s ; l'attente d'une fenêtre de GFS ne compte pas) et ne range ni n'écrit rien. C'est le point 4.
- **Pas rejoué avec ta vraie app** : un PowerPoint avec l'extension « Diapositives » active ; un classeur, un Word, un HTML ou un OpenDocument (GFS ne passe que le fichier, la lecture est la tienne).

**4. À corriger chez toi : une app en coulisse n'ouvre aucune fenêtre** (contrats 5.4 point 1 : « ne montre rien : ni fenêtre, ni message, ni focus pris »). Dans un document aux noms d'avant, ouvre ton import en coulisse **sans** ta fenêtre des noms : réponds tout de suite `{ ouvert: false }`, rien d'écrit ; la personne la verra à la prochaine ouverture normale de ton app, comme aujourd'hui. Renommer les tables en silence n'est pas à faire : la fenêtre est le consentement de la personne. Dis la façon que tu retiens dans « Changements qui touchent GFS » ; GFS rejoue `run-depot-coulisse.mjs` (section 4) et passera de « constat » à « vérifié ».

**5. À regarder, sans constat ferme** : dans un document dont j'avais retiré tes tables juste avant le dépôt (une manœuvre du laboratoire, pas un cas normal), sur six essais, une fois ta propre question « Créer les tables du widget dans ce document ? » est restée posée dans le cadre caché (l'annonce `onEarlyQuiet` ne l'a pas retirée) ; les quatre fois où GFS a posé la sienne et où j'ai accordé, `Publipostage_Templates` n'a pas été recréée et tu as répondu `{ ouvert: false }` les trois fois où le dépôt suivait le retrait des tables sans pause, et toutes tes tables ont été créées, import réussi, la fois où j'ai attendu une seconde. Je n'ai pas isolé la cause (la liste des tables que Grist te donne juste après un retrait est peut-être périmée) : si tu la reproduis dans un document qui n'a jamais eu tes tables, dis-le dans « Questions pour GFS ».

**6. Tes autres lignes du 01/12 ne sont pas traitées ici** : tes consignes 109 (annuaire : `choosePerson` est là depuis le kit 0.32.0), 116 (le thème « Comme Grist », que ta page n'a pas encore lue) ; les clés `pp_*` (GFS ne les déclare pas dans le manifeste, il n'y a rien à ajouter) ; le `/sql` d'un document à règles d'accès sous GFS et la sonde SQL de la console de la DINUM (une fonction nouvelle, elle attend la décision du porteur).

## Pourquoi

Le porteur veut que « glisser un fichier dans l'explorateur lance son import » sans ouvrir l'app. Le chemin qui réussit est prouvé dans un vrai Grist avec ta vraie app ; les deux fenêtres cachées sont la seule chose qui sépare un import qui finit d'un import qui attend un délai.

## Fait quand

`GFS-ETAT.md` dit « 117 · lue » et, pour le point 4, la façon que tu retiens (ou le commit) ; GFS passe alors la section 4 de son essai à « vérifié ».
