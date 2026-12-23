# Guide des apps Grist Factory : être prête pour GFS

Version 1 du 14 octobre 2026. Pour le projet de chaque app, Publipostage+ d'abord. Ce guide dit ce qu'une app doit
respecter pour tourner dans Grist Factory Suite (GFS) sans rien perdre quand elle tourne seule. Le pourquoi est dans le
cahier des charges (`cahier-des-charges-gfs.md`) ; ses numéros de section sont cités entre parenthèses. Le tableau d'ensemble
(ce qu'est GFS, ce qui est en jeu) est dans `gfs-en-bref.md`.

## En bref

- Une app reste **complète et autonome** : GFS ne lui retire rien, il l'héberge.
- **Dès maintenant, sans attendre GFS**, dix-sept règles qui ne coûtent presque rien et évitent de la dette (section 1.1).
- **Une seule licence, la GPL 3.0**, dans le dépôt de chaque app (section 1.3).
- **Neuf règles de sécurité, S1 à S9**, écrites le 18/11 pour toutes les apps, présentes et à venir : une politique de sécurité qui ferme les appels sortants, des scripts nommés, des bibliothèques déclarées, des dépendances suivies (section 1.4). GFS les contrôle et les montre dans la fenêtre « Dépendances ».
- **Pour Publipostage+, une seule chose est urgente** : la garde « type inconnu », avant que quiconque écrive un nouveau
  type de modèle dans sa table (section 2.2).
- **Quand GFS arrive** : le kit en sous-module, le manifeste `gfs.json`, la liste unique des bibliothèques natives, le
  contexte et le stockage par le kit, les extensions, dont la bibliothèque n'est plus dans le dépôt de l'app mais portée par
  GFS, la langue de GFS, la zone de sa barre à laisser libre, l'adresse e-mail de la personne si elle la déclare et l'ambiance choisie (section 1.2).

---

## 1. Règles communes à toutes les apps

### 1.1 À respecter dès maintenant

1. **Aucun import du code d'une autre app.** Ce qui sert à deux apps va dans le kit (cahier 4.5) ; en attendant le kit, on
   le note, on ne le copie pas.
2. **Le contenu de l'app vit dans des tables préfixées par l'app** (un modèle, un formulaire, un graphe, un tableau de bord).
   Les réglages de la vue ne gardent que ce qui se refait en un clic. Toute clé de réglage nouvelle porte le préfixe de
   l'app (cahier 5.5). Une clé déclarée dans `reglages` sert aussi à l'arrivée : une vue qui en porte une, avec une valeur,
   s'ouvre sur ton app dans GFS (cahier 6.2, point 2) ; pour retirer un choix, écris `null` ou retire la clé, les deux
   disent « pas de choix ». **Seulement les clés qui disent quoi ouvrir** : si une clé n'est qu'un réglage (des droits, une
   colonne, une date), ne la compte pas à l'arrivée en la laissant hors de `reglagesArrivee` (contrats 2.5, point 5) : une vue
   qui n'a que celle-là arrive sur l'explorateur, pas sur la page de départ de ton app. Un choix que tu coupes sans le
   retirer s'écrit avec `enabled: false`, il ne compte pas non plus.
3. **Préserver l'inconnu** : un fichier d'un type que l'app ne sait pas ouvrir est listé grisé, jamais ouvert, jamais
   réenregistré, jamais proposé comme fichier de départ ; un nœud ou un attribut inconnu dans un contenu est gardé tel quel à
   l'enregistrement (cahier 5.4).
4. **Données** : changements additifs seulement ; tolérer les colonnes inconnues ; ne jamais écrire une colonne absente ;
   relire l'identifiant réel après un `AddTable` ; créer une table seulement avec l'accord de la personne, et préférer une
   ligne réservée d'une table existante (cahier 5.3). **La page de la table neuve** (règle du porteur du 03/12 : « à chaque fois que tu ajoutes une
   table, tu l'indentes sous une table existante, par défaut celle où est installé le widget, sinon là où GFS met les siennes ») : seule, l'app la
   range elle-même sous la page de son widget (`indentation` et `pagePos` de `_grist_Pages`) ; **dans GFS, c'est GFS qui la range**, pour toutes les
   apps (contrats 6.2, point 5), et l'app ne lit ni n'écrit `_grist_Pages` ni `_grist_Views_section` pour cela quand `GfsLink` est là (le courtier
   refuse ces lectures, qui ne sont pas déclarées, et en avertit).
5. **Ne rien déduire de `document.referrer` ni de sa propre adresse** (page, instance, document). Une seule fonction de
   l'app le fait, facile à remplacer par le kit (cahier 5.6).
6. **Stockage du navigateur** : chaque accès dans un `try/catch`, et l'app marche sans lui. Dans GFS, l'app tourne dans une
   origine opaque où `localStorage` lève une erreur (cahier 5.7) : GFS garde ses choix à sa place, par `contexte.stockage` à
   la lecture et `stockage.ecrire` à l'écriture (contrats 5.3), un espace de 1 Mo par app, rangé dans le document pour chaque personne
   (un autre document a ses propres choix ; la réponse `retenu: false` dit qu'un choix ne vaut que pour la page). Même cause : une extension du
   navigateur qui travaille dans la page (LanguageTool) peut ne pas travailler dans ce cadre : elle n'y travaille pas sous
   Firefox 140 (PC du porteur au travail, avec LanguageTool 11.3.1, la dernière version publiée) et y travaille sous Firefox 158 (son PC de
   la maison), puis au travail après la mise à jour de Firefox (28/10) (faits vérifiés 11) : la cause tenait à la version du navigateur, et
   l'app ne peut pas compter sur une extension. Le porteur a décidé le 28/10 (cahier 2) de ne donner
   d'adresse propre à aucune app pour cela : une app ne demande pas à GFS de sortir de l'isolement pour une extension du navigateur. La
   correction de l'orthographe du navigateur reste (rapporté par le porteur, 23/10).
7. **Messages** : `addEventListener('message')` en vérifiant `event.source`, jamais `window.onmessage =`. Cette affectation
   remplacerait l'écoute du script d'API de Grist (`grist-plugin-api.ts`, ligne 520) et couperait l'app de Grist.
8. **Tables internes de Grist** (`_grist_*`) : aucune écriture sans une raison écrite. Elle devra être déclarée dans le
   manifeste, sinon le courtier la refusera.
9. **Une bibliothèque nouvelle** : si l'app ne marche pas seule sans elle (native, comme celles de l'éditeur et des
   exports), une version exacte, inscrite dans la liste de l'app, chargée au premier usage si elle est lourde, jamais par
   un lien CDN non figé. Si c'est celle d'une extension (non native), elle ne s'inscrit ni dans la liste, ni dans l'import
   map de l'app : l'extension dit seulement l'identifiant et la version exacte qu'elle exige, et GFS porte le reste (cahier
   4.7). Seule la CSP de la page garde l'adresse exacte que le catalogue de GFS donne pour le mode CDN : GFS ne peut imposer
   aucune politique à un sous-cadre (mesuré à l'étape 2), et sans cette adresse le navigateur refuse le CDN. L'app le lui
   demande dans son `GFS-ETAT.md` et ne pousse jamais chez GFS (`consignes/LISEZ-MOI.md`, « Demander à GFS »).
10. **Une fonction lourde nouvelle naît comme une extension** : son code dans un dossier à part, atteint seulement à son
    premier usage ; ses points d'entrée (bouton, ligne de menu, type, export) déclarés à un seul endroit ; le grisé dessiné
    par le socle, pas par chaque point d'entrée (cahier 4.6). Le code de la fonction reste dans l'app ; sa bibliothèque lui
    vient de GFS, par un seul point d'accès dans l'extension (règle 9).
11. **CSP stricte** : une adresse s'ajoute à la politique de sécurité de la page consciemment, avec ce qu'elle sert à faire. **Le script d'API de Grist** y figure par son
    adresse entière (`https://docs.getgrist.com/grist-plugin-api.js`, jamais toute l'origine) **avec `'unsafe-eval'`**, que ce fichier exige : c'est un bundle de développement qui
    s'évalue par `eval()`. Sans cela le script s'arrête, `window.grist` reste vide et l'app ne dit jamais « prête » : GFS écrit « ne répond pas » (faits vérifiés 27). Un script
    d'API qui n'évalue rien (celui d'un Grist Docker) ne le montre pas : l'essai de l'app le lui fait servir sous la forme `eval(…)`.
12. **La charte Grist Factory** (cahier 3.4 ; `contexte/charte-ui-ux-grist-factory.md`, section 1). **Les textes français vouvoient** (les apps le font ; GFS aussi depuis le 09/11, décision du porteur).
13. **Ne jamais écrire** qu'activer ou cocher un module rend l'app plus sûre.
14. **Publier un formulaire, c'est ouvrir une porte à toute personne qui a le lien, sans compte, et sans passer par GFS** (contrats 3.7,
    point 8, et 11.9). Un lien lit la colonne entière de chaque Référence de ses formulaires, champs cachés compris, et ajoute des
    lignes dans toutes les colonnes de la table de chaque formulaire de sa page. Une app qui publie : ne laisse lire à un lien que la
    définition de son seul formulaire (jamais celle des autres, ni leurs clés) ; donne à chaque formulaire sa page et sa table de
    réception, sans colonne de gestion ; dit à la personne ce que le lien ouvre avant de publier ; traite toute ligne reçue comme un
    texte non fiable ; prend un refus de GFS (`GFS_ANNULE` : la personne ; `GFS_REFUSE` : une table protégée) sans laisser de section à
    moitié faite. GFS demande l'accord de la personne à chaque publication (contrats 3.3, point 9). **Depuis le 11/11**, une app qui déclare `partage` (contrats 3.4, point 8) peut poser
    elle-même le partage de la page de son formulaire (la recette du bouton « Publier » de Grist) : poser le partage n'ouvre rien, l'accord se demande à la publication ; un refus de la
    personne (`GFS_ANNULE`) n'est pas un échec de l'app, elle le dit comme tel et laisse la personne recommencer ou publier à la main. Un lien commun à deux formulaires ne se propose que
    **décoché**, et la personne le confirme dans une fenêtre de GFS (3.4, point 8 d).
15. **Tout en anglais dès le départ** (décision du porteur, 25/11) : une app nouvelle écrit en anglais son code (variables, fonctions,
    fichiers), ses **tables** et leurs **colonnes** (`Tuesday_Projects`, `Name`, `ModifiedAt`), sans attendre une bascule. Seule l'interface
    reste en français et en anglais. Une app déjà sortie dont les noms sont encore en français bascule **sur place** (`RenameTable`,
    `RenameColumn` et le libellé, dans **un seul lot**, tout ou rien : jamais une table de plus, jamais une ligne copiée) **par la fenêtre commune du kit**
    (`NamesUpdate.run({ port, plan, appName })`, kit 0.29.1, `css/names-update.css` à charger : bloquante, ouverte pour qui est propriétaire seulement, « quelques secondes »,
    « vos données ne changent pas », vérifiée avant et après ; jamais en silence ; l'app lui donne son lot `plan(schema)` recalculé d'après les noms du document et un `port`
    dont `isOwner` est `contexte.role.proprietaire` dans GFS, la preuve du moteur de partage seule ; faits vérifiés 162) ; elle **lit
    les deux jeux de noms dans la version même qui renomme** (décision du porteur, 25/11 : les gens sont toujours sur le dernier lien, pas de sortie en deux temps), ne crée jamais la table
    anglaise quand la française existe, ne renomme pas un document qui porte déjà les deux jeux, et annonce ses noms dans « Changements qui
    touchent GFS » **avant** de renommer (contrats 2.4, point 6 : `noms` du manifeste). Dans GFS, le courtier ne laisse renommer que l'app qui déclare la capacité
    `renommage` (contrats 3.3, point 10) et seulement ses propres tables et colonnes (le libellé par `ModifyColumn`, rien d'autre) ; Grist **ne refuse pas** un nom cible déjà
    pris, il ajoute « 2 » : l'app relit les noms juste avant d'envoyer et ne renomme rien si un nom cible existe (faits vérifiés 158). **Elle ne renomme jamais une table
    ni une colonne qu'un partage de Sync+ utilise** : renommée, une table rend le lien muet et une colonne le fait envoyer du vide (faits vérifiés 160) ; elle les garde et renomme
    le reste. **Une écriture qui répond « table introuvable »** (ou « colonne introuvable ») pendant ou juste après un renommage, venu d'un autre onglet, d'une autre personne
    ou d'une restauration : l'app relit les noms du document et recommence **une fois**, sinon elle dit « Rechargez la page » sans rien écrire de plus. **Le compte des lignes
    (`rowCount` de la fenêtre) ne se donne pas pour une table qui peut être lourde** (lire la table entière : quelques secondes à 100 Mo, un échec vers 500 Mo, faits vérifiés 161) ;
    sans lui, la fenêtre dit « Terminé » sans le nombre et les noms relus prouvent le lot. Un nom qui voyage entre deux documents (le
    protocole de Sync+) ne change qu'avec un numéro de version majeur ; **Sync+ ne migre aucun lien existant** (décision du porteur, 25/11) :
    seuls les nouveaux partages prennent les noms anglais. **GFS lit toujours les deux jeux de noms, sans date de fin** (un document jamais rouvert
    dans la nouvelle version, ou restauré d'une sauvegarde, reste lisible) ; il ne retire cette lecture que sur l'accord du porteur.
16. **Toujours enregistré** (décision du porteur du 03/12, après un texte perdu dans un « Nouveau » jamais enregistré : « il faut absolument commencer à sauvegarder au premier caractère
    tapé », puis « on est cloud : dès que la personne fait une action, on enregistre, toujours, quitte à avoir des fichiers temporaires ; ça doit être dans le kit pour toutes les apps » ;
    contrats 5.4, point 1 ; kit 0.42.0, `js/autosave.js`). **Rien de ce que la personne fait ne reste dans la seule mémoire de la page** : Grist recharge la page, ou la personne la
    quitte et y revient, et le cadre de l'app est détruit avec ce qu'il contenait, sans prévenir (mesuré, faits vérifiés 188). Donc : (a) **un fichier neuf existe dès le premier geste**
    (« Nouveau », « Depuis un modèle », « Importer » : une ligne dans le document, sous un nom provisoire que la personne change quand elle veut, « Sans titre » et ce que le fichier ou le
    modèle de départ donne) ; une personne qui n'a rien fait ne laisse rien ; (b) **chaque geste est écrit** sans geste de la personne, un instant après (2,5 s au plus de frappe continue),
    jamais deux écritures à la fois ; (c) **une écriture refusée se réessaie et se dit** (« non enregistré » tant que c'est vrai), jamais en silence ; (d) **quitter** (appel `fermer`, point 19
    de 1.2) écrit d'abord, et ne propose « Abandonner » que pour une écriture que Grist refuse ; (e) un réglage « enregistrement automatique » peut exister, il ne coupe jamais la création du
    fichier neuf. Le kit a le moteur (`Autosave` : `touch()`, `flush()`, `onState`, `guardPage`, `provisionalName`) : une app qui a déjà le sien le garde, la règle porte sur ce qu'il fait.
    **GFS, de son côté, retient le fichier que l'app vient d'écrire comme le fichier ouvert** : la page reconstruite rouvre ce même fichier, avec ce que l'app en avait écrit. GFS le
    mesure dans un vrai Grist (`labo/run-nouveau-reprise.mjs`).
17. **Jamais d'impasse** (décision du porteur du 04/12, après la capture d'une fenêtre « Aucun annuaire à lire dans ce document : créez-en un… » sans aucun bouton : « Jamais d'impasse pour l'utilisateur.
    Toujours un bouton pour le rediriger entre les apps quand il y a besoin », et « l'interopérabilité entre les apps, c'est le cœur de GFS » ; contrats 1.6). **Un état où la personne ne peut pas continuer**
    (liste vide, fonction grisée, refus, erreur, « créez d'abord… », « ouvrez … ») **dit pourquoi par une phrase et quoi faire par un bouton** : le bouton fait le geste, ou emmène là où il se fait (créer le
    premier élément, ouvrir l'autre app, installer l'extension, ouvrir le réglage). Donc : (a) **une phrase qui renvoie ailleurs sans bouton est un défaut**, qu'on corrige à sa cause commune (une aide qui
    sert partout), pas écran par écran ; (b) **le bouton n'est jamais masqué** : quand la personne ne peut pas le prendre (elle n'administre pas, le document est en lecture, l'app n'est pas installée), il
    est grisé avec sa raison, et un clic la redit (« grisé, jamais masqué ») ; (c) **le geste fait, ou abandonné, la personne revient là où elle était** (la fenêtre de choix rouverte, le formulaire
    intact), jamais à un écran vide ; (d) **entre les apps, le bouton passe par le kit** : un fichier d'une autre app `GfsLink.openFile` (l'app absente : GFS ouvre sa fenêtre des apps sur sa ligne, la
    personne l'active, le fichier s'ouvre), le choix d'un fichier `GfsLink.choose`, une fonction grisée `GfsLink.install`, une personne `GfsLink.choosePerson` (GFS propose lui-même « Créer un annuaire… » et
    « Ajouter des personnes… », puis rouvre le choix), un annuaire à poser dans l'app `GfsLink.createDirectory`, la table des lieux `GfsLink.createPlaces`, un fichier fabriqué par une autre app `GfsLink.fabriquer` (avec ses `valeurs` : des textes que le modèle pose), la langue ou l'apparence `GfsLink.openSettings({ section: 'langue' | 'theme' })` (kit 0.49.0), la fenêtre des apps `GfsLink.openApps()` (quand `install` est refusé), une autre app dans ce document `GfsLink.openApp(id)`, un fichier à retrouver dans la liste `GfsLink.showFile({ app, id, type })`, « rechargez la page » `GfsLink.reload()` (l'app s'enregistre dans `onClose`, raison `rechargement`, et déclare `ouverture.rechargement` pour retrouver son document) ; **jamais le code d'une autre app** (règle 1) ; (e) **un geste que le kit n'offre pas encore ne
    se contourne pas** : l'app le dit dans « Demandes à GFS » de son `GFS-ETAT.md`, GFS l'ajoute au contrat et au kit ; (f) **seule**, hors de GFS, le bouton ouvre l'explication « passer à GFS » (section 5), jamais
    un cul-de-sac ; (g) **la seule exception** est ce que seul Grist peut faire (le niveau d'accès du widget : GFS ne peut pas le changer) : la phrase dit où cliquer dans Grist, avec les mots de son
    panneau ; (h) **une phrase qui explique pourquoi un élément est vide** (« Ajoutez des lignes dans Grist pour le voir rempli », « Cliquez une ligne dans Grist, puis créez le courriel ») **n'est pas une
    impasse** : la table est à côté du widget, la phrase dit quoi faire, et **il n'y a pas de lien « Ouvrir dans Grist »** (décidé par le porteur le 04/12 : ces phrases ont du sens, le bouton n'apporterait rien ; GFS ne
    pose aucun appel du kit pour elles). **Fait quand** : chaque état vide, grisé ou en refus de l'app a son bouton ou sa raison, listés dans « Impasses » de son `GFS-ETAT.md` (état, bouton, appel du kit) ; mesuré dans un vrai Grist, à la
    vraie souris, en français et en anglais. GFS tient le relevé de ses propres impasses dans `docs/impasses.md`.

18. **Les composants communs : un seul jeu de boutons, de grisés, d'écrans vides, d'onglets et de titres** (décision du porteur du 23/12, après l'audit de Grist-BI : 26 sortes de boutons, 134 écrans sur 159 avec
    au moins deux bleus pleins, cinq rendus du grisé dont un à 1,5:1 ; « le kit, pour toutes les apps, pour qu'elles prennent les bonnes pratiques dès le départ et se mettent ensuite à jour » ; kit 0.52.0,
    `css/composants.css` et `js/composants.js`). Tu **prends** ces composants au lieu d'écrire les tiens, et tu retires les tiens : (a) **le bouton**, trois tailles (24 px dans une ligne ou une tuile, 26 px dans une
    barre, 30 px dans une fenêtre), une graisse, un rayon ; **un seul bleu plein par écran, à l'action** ; « Annuler » et « Fermer » neutres, à droite ; une action qui détruit n'est jamais en bleu plein ;
    (b) **le grisé**, un seul rendu : bord en pointillé, texte discret, aucune transparence (au moins 4,5:1, 5,4:1 en clair et 6,3:1 en sombre sur le fond d'une fenêtre), jamais caché (règle 17), `aria-disabled` et
    jamais `disabled`, la raison en infobulle et au clic (`Components.grey`) ; une fenêtre du kit grise un de ses boutons avec `reason` (`Dialogs.choose`) ou `confirmReason` (`prompt`, `confirm`) ; (c) **l'écran
    vide** : une icône au trait, un titre, une phrase, un bouton (règle 17) ; (d) **l'onglet**, une seule forme (le soulignement d'accent) ; (e) **le titre de section**, 13 px, demi-gras, casse normale.
    Les couleurs viennent des jetons, comme partout. Une app qui monte sa référence du kit reçoit les évolutions ; un rendu qui reste à toi doit être dit dans ton `GFS-ETAT.md`, avec la raison, et attend l'accord du
    porteur. **Fait quand** : dans ton app, mesurée à 700 × 400, en clair et en sombre, en français et en anglais, il n'y a qu'un bleu plein par écran, qu'un rendu du grisé (4,5:1 au moins) et plus de style de
    bouton, d'écran vide, d'onglet ou de titre à toi ; ce que tu gardes est listé dans ton `GFS-ETAT.md`.

19. **Choisir une dépendance : le moins possible, une qui est déjà dans la suite, sinon la plus à jour et maintenue** (décision du porteur du 23/12 : « le moins possible ; reprendre celles déjà utilisées dans GFS et ses apps ;
    toujours en prendre une la plus à jour et maintenue »). Une bibliothèque est du code qu'un autre a écrit, qu'un avis de sécurité peut atteindre demain (S5, S7) et qui pèse sur l'ouverture : elle se choisit dans cet ordre.
    (a) **Le moins possible.** D'abord sans : le navigateur, Grist, le kit (qui n'importe rien) et quelques dizaines de lignes à toi. Une bibliothèque se prend quand elle fait ce que ces lignes ne feront pas bien (lire un PDF,
    écrire un `.docx`, dessiner un graphique), pas pour un geste de dix lignes ; retirer une dépendance qui ne sert plus vaut autant que d'en ajouter une (Grist-BI a retiré pdfmake le 18/11 pour un `pdf-writer.js` sans
    bibliothèque). Une bibliothèque lourde ne se charge qu'au premier usage (règle 9). (b) **Reprendre celle que la suite a déjà.** Avant d'en choisir une, regarde ce que GFS sert (sa fenêtre « Dépendances » ; `GfsLink.library(id)` et
    `GfsLink.native(id)` du kit) et ce que les autres apps déclarent (« Bibliothèques que l'app charge elle-même », point 24 de la section 1.2) : si l'une fait le travail, prends-la, **à la même version** (une seule version dans la suite,
    un seul avis de sécurité à suivre : ExcelJS 4.4.0 est déjà la même chez GFS, Publipostage+ et Grist-BI, docx 9.15.1 chez GFS et Publipostage+, ECharts 6.1.0 chez GFS et Grist-BI). Ton app tourne seule et garde sa copie ou son CDN : ce que demande (b), c'est le même
    choix, pas l'import du code d'une autre app. Tu ne sais pas si la suite en a une : demande-le à GFS dans « Demandes à GFS » de ton `GFS-ETAT.md`. (c) **Sinon, la plus à jour et maintenue.** La dernière version stable publiée (jamais
    une ancienne gardée par habitude, ni une version `beta` ou `rc`), d'un projet vivant : une publication récente, un dépôt non archivé, ses avis de sécurité traités (à vérifier le jour du choix, dans le registre npm et sur le
    dépôt), une licence compatible avec la GPL 3.0 (section 1.3). Entre deux bibliothèques qui font le travail, la maintenue passe avant la plus légère. À la montée de version, S7 s'applique. (d) **Quand (b) et (c) se contredisent**
    (la bibliothèque de la suite n'est plus maintenue, ou une version plus récente casse une autre app) : n'en ajoute pas une deuxième à côté ; dis-le dans « Demandes à GFS » : GFS pose la question au porteur sur une carte, et la
    suite change d'un seul coup. **Fait quand** : chaque bibliothèque que ton app charge, ou famille (un éditeur et ses dépendances : une ligne), a sa ligne « pourquoi celle-là » dans une section « Dépendances : pourquoi celle-là »
    de ton `GFS-ETAT.md` (ce qu'elle fait, ce que tu as essayé sans, sa version, la date de sa dernière publication) ; aucune n'est plus ancienne que celle qu'une autre app de la suite utilise pour la même fonction sans que la raison
    soit dite ; aucune n'est abandonnée. Pour une app qui existe déjà, deux temps : **tout de suite, elle signale au porteur** celles de ses bibliothèques d'aujourd'hui qui sortent de (a), (b) ou (c) (décision du porteur du 23/12 : « elles doivent me signaler si actuellement elle utilise une dépendance qui ne respecte pas ses règles »), par un message ou une carte de son projet et dans sa section « Dépendances : pourquoi celle-là », « rien à signaler » compris ; **elle ne change rien d'elle-même** : retirer, remplacer ou monter une bibliothèque est la décision du porteur (un avis de sécurité publié se monte « avant le reste », S7) ; ensuite la règle vaut à chaque ajout ou changement de bibliothèque.

20. **Les tables d'une app : une seule façon de les créer, celle du kit** (décision du porteur du 23/12, après l'audit des tables des sept apps : une seule façon de faire, des ajouts clairs au kit, et un audit individuel de chaque app). La règle 4
    dit quoi (l'accord, l'identifiant réel, jamais une colonne absente, la page rangée) ; **le kit 0.56.0 le fait, une seule fois** : `Tables` (`kit/js/tables.js`, README du kit, « Créer les tables d'une app »). L'audit a trouvé cinq façons de
    demander l'accord, des noms rendus par Grist lus par quatre apps sur sept et jamais un double retiré, quatre codes qui rangent une page : ce qui se fait pareil dans chaque app va dans le kit (règle 1). (a) **Une table naît par `Tables.create`**
    (ou, si ton lot écrit aussi des lignes dans le même geste atomique, par ses pièces : `plan`, `actions`, `settle`, `nestAction`) ; tu écris ta liste de tables (nom en anglais préfixé par l'app, rôle, colonnes), pas ta façon de les créer.
    (b) **L'accord est demandé avant tout envoi, au premier geste qui a besoin de la table**, jamais à l'ouverture ni au chargement (un commentaire, une sonde d'identité, un journal ne naissent pas parce que l'app s'ouvre) : la fenêtre est celle du kit,
    avec la liste de tables (`Dialogs.confirm({ tables })` : une puce, le nom puis le rôle) ; refusé, rien ne naît et l'app dit ce qu'elle ne fait pas sans la table, avec un bouton qui emmène ailleurs (règle 17). Une colonne ajoutée à une table qui
    existe est additive : elle ne demande rien. (c) **Ce que Grist rend fait foi** : si Grist a dû nommer la table « Nom2 », celle que ton lot vient de créer est retirée et celle qui existait est gardée ; ton code lit l'identifiant réel que le kit rend,
    jamais un nom deviné, et ne laisse jamais un double. (d) **Les colonnes** : seulement celles qui manquent, après relecture des colonnes de la table ; jamais une colonne absente écrite. (e) **La page de la table neuve** : seule, rangée sous la page de
    ton widget par le kit ; dans GFS, rien (GFS la range, contrats 6.2 point 5) : ton app ne lit ni n'écrit `_grist_Pages` ni `_grist_Views_section` quand `GfsLink` est là. (f) **Chaque table est déclarée à GFS** : son rôle dans `tables.roles` de ton
    `gfs.json` (contrats 2.3 point 4, la même phrase que dans ta fenêtre) et, quand elle suit un fichier de l'app (des événements d'un agenda, des versions d'un tableau, des commentaires d'un modèle), sa liaison dans `fichiers` (`suppression.liees`,
    `poids.liees`, `partage.liees`, contrats 2.4) : sans elle, la suppression définitive, le poids et le partage du fichier ne la suivent pas. (g) **Le moins de tables possible** (cahier 2, décision du 08/10) : une ligne réservée d'une table qui existe
    avant une table de plus ; une table par publication (un formulaire publié) seulement pour une raison écrite. **Fait quand** : ton `GFS-ETAT.md` a une section « Tables : mon audit » qui dit, pour chaque table de ton app (nom, rôle, où et quand elle
    naît) et pour chaque point (a) à (g), ce que ton app fait (fichier), ce qui manque et pourquoi ; ce qui contredit la règle 4 est corrigé ; ce qui se fait avec les pièces du kit n'est plus écrit à côté (code repris, jamais copié : le doublon est
    retiré) ; une table que ton app crée autrement (le fichier de la personne la nomme : un import) est dite et justifiée. Pour une app qui existe déjà, **audit d'abord, sans rien changer au passage** ; ensuite, ce qui contredit la règle 4 (écrite
    avant) se corrige au prochain lot, et le reste se reprend du kit quand tu touches à la création.

### 1.2 Quand GFS arrive (étapes 3 à 5 du plan, cahier 10)

1. Référencer le kit en sous-module (`kit/`) et remplacer ses propres copies par celles du kit, une à une, sans changer
   l'interface : accès à Grist, traduction, jetons et thème, fenêtres, liste avec recherche, couches, consentement des
   tables, rappel « Enregistrer ».
2. Écrire `gfs.json` à la racine du dépôt (cahier 5.1).
3. Passer à la liste unique des bibliothèques natives (`package.json` à la racine, versions exactes) et à l'outil du kit
   (`kit/outils/bibliotheques.mjs`, kit 0.16.0 ; son `README.md`, « Les bibliothèques d'une app ») qui en tire le catalogue des
   empreintes, la carte d'importation, le `script-src` de la politique de sécurité (avec l'empreinte des scripts en ligne), les
   empreintes écrites dans le code et le miroir des essais ; activer Dependabot (`npm`). Celles des extensions n'y sont pas :
   elles sont à GFS. **Leur copie figée** (décision du porteur du 11/11 : « chez GFS, comme pour Plotly », « fonction par fonction ») est
   aussi chez GFS (`vendor/`, 2.6 point 14) : l'app range ses bibliothèques par **fonction** (Export PDF, Word, Excel, divers), GFS met
   ce rangement dans son manifeste (`natives`) quand l'app lit le choix, et l'app lit `GfsLink.native(id)` (kit 0.18.0, 5.2 point 12) :
   `{ version, src, integrite, forme }` si la personne a choisi la copie figée de cette fonction, `null` sinon. **Compare `version` à
   celle de ta liste** : égale, charge la copie par `src` avec `integrite` ; différente ou `null`, charge par **ton** CDN (celui que ta
   CSP nomme déjà : GFS ne te donne jamais l'adresse d'un CDN pour tes natives). Seule (sans GFS), l'app n'a pas la copie : elle charge par son CDN. **L'éditeur** (TipTap), dont la « copie » est une carte d'importation (une seule par page sous Firefox), a sa copie **dans ton dépôt** (décision du porteur, 11/11) :
   GFS ne la sert pas, il écrit `copie=editeur` dans l'adresse de ton cadre quand la personne l'a choisie (`GfsLink.copies()`, kit 0.19.0 :
   lu tout de suite, avant que GFS réponde) ; le choix prend effet au prochain démarrage de ton app. **Tu la fabriques avec l'outil du kit 0.20.0**
   (`gfs.copie` dans ta liste, puis `node kit/outils/bibliotheques.mjs --copies` : le dossier commité, ses licences et ses empreintes) ; ta page garde
   alors **deux cartes d'importation en données et un script** qui pose la bonne au démarrage (copie quand l'adresse dit `copie=editeur`, CDN sinon) ;
   l'outil tient le bloc et la politique (consigne 066, faits vérifiés 98).
   **Le secours d'un CDN** (décision du porteur, 25/11 : « la copie figée en back-up », jamais un deuxième CDN ; kit 0.31.0, 5.2 point 14) : pour tout ce que l'app
   charge par un CDN et que GFS a en copie (ses bibliothèques natives restées au CDN et celles de ses extensions), `GfsLink.secours(id, version)` rend la copie de GFS
   (`{ version, src, integrite, forme }`, ou `null`). **`loadScript(lib, { secours })`** (kit, `js/script-loader.js`) charge par le CDN, puis par cette copie quand le CDN échoue
   (hôte mort, empreinte refusée, adresse que la politique ne nomme pas) ou ne répond pas en 3 secondes ; la politique de l'app ne nomme rien de plus (`'self'`).
   Sans GFS, ou sans copie, `secours` est `null` et rien ne change.
4. Passer le contexte et le stockage par le client du courtier du kit (avec ses replis quand l'app est seule).
5. Ranger les fonctions lourdes dans `extensions/`, avec le registre et le grisé du kit, et retirer leurs bibliothèques de la
   liste et de l'import map de l'app : GFS les porte (la CSP garde l'adresse du mode CDN, règle 9).
6. Montrer, dans l'app seule, la fenêtre du grisé (section 5).
7. Ajouter les tests du contrat (section 4) et vérifier avec l'outil d'audit ce que compte la surface de l'app seule : l'outil lit
   un `import()` dont le chemin commence par un texte fixe, il ne lit pas une adresse calculée (mesuré à l'étape 2). Une
   extension chargée par une adresse calculée sort donc de la surface, et son code n'est relu par aucun audit : le mode de
   chargement des extensions se décide avec GFS (cahier 3.3, point 2, question 12).
8. Suivre la langue de GFS (contrats 5.2, point 6) : dans GFS, la langue de l'app est `contexte.langue` (`fr` ou `en`) à
   chaque démarrage, et l'événement `langue` la change en cours de vie ; l'app se retraduit, ou se recharge d'elle-même
   après sa question d'enregistrement s'il y a des modifications en attente (Enregistrer, Abandonner, Annuler) et rouvre ce
   qu'elle avait ouvert. Son propre choix de langue y est grisé avec la raison (« La langue se choisit dans Grist Factory
   Suite »), jamais masqué ; seule, l'app garde son choix.
9. Laisser libre la zone de la barre de GFS (contrats 5.2, point 7). Dans GFS, `contexte.barre` dit de quel bord la barre recouvre
   le cadre et le rectangle à garder libre (`zone`, en pixels du cadre) ; l'événement `barre` le redit à chaque changement (le
   bord choisi par la personne, la taille du cadre, l'explorateur ouvert ou fermé), sans recharger le cadre. La personne place
   la barre à gauche, en haut, à droite ou en bas : aucune interface de l'app ne suppose un bord. Ce que l'app pose près d'un
   bord (barre d'outils, bulle, menu, fenêtre, bande de diapositives, volet, repères fixes des coins) s'écarte de la zone, sans
   bande réservée : hors de la zone, tout le cadre est à l'app. Une app qui masque la barre (un diaporama plein cadre) le
   demande par `barre.masquer` et offre elle-même la sortie, puisque la barre n'est plus là pour ouvrir l'explorateur.
10. Ne jamais remettre un ancien nom (contrats 6.3, point 2) : dans GFS, la personne peut renommer un fichier depuis
    l'explorateur pendant que l'app le tient ouvert ; GFS n'écrit alors que la colonne du nom (`colonnes.nom`), et refuse un nom
    qu'un autre fichier de la même table porte déjà. L'app ne met donc le nom dans la ligne qu'elle écrit qu'à la création du
    fichier et quand la personne l'a changé chez elle ; sinon il reste hors du lot (le relire avant chaque enregistrement
    coûterait la table entière, qui peut peser des mégaoctets). À la prochaine ouverture, l'app lit le nom de la table. Une app
    qui n'écrit pas de nom n'a rien à faire. Les favoris et les dossiers que la personne pose dans GFS sont à GFS
    (`GFS_Rangement`) : l'app garde les siens. **Depuis le 04/11**, GFS peut aussi retirer la ligne d'un fichier (la corbeille) et en ajouter une
    (la copie) quand le manifeste en déclare la recette (`suppression`, `copie`, contrats 2.4) : l'app accepte une ligne qu'elle n'a pas écrite,
    sans jeton (elle en donne un au premier besoin, sans écraser celui d'une ligne qui en a un), et retrouve une ligne restaurée à son numéro d'avant.
    Une app seule, sans GFS, garde sa propre gestion de ses fichiers.
11. Rester en ligne là où GFS l'ouvre (décision du porteur du 22/10 : « servir les dépôts live, pas une copie figée »). Dans GFS,
    la personne ouvre ton app sur son site GitHub Pages, tel qu'il est en ligne (contrats 1.3, point 2) : garde l'adresse du site et
    l'entrée de ton manifeste, et ne pousse pas un changement de contrat (ce que GFS lit ou te donne, les tables, colonnes, clés
    de réglages et de stockage que tu écris, les adresses, bibliothèques, CSP, poids des extensions) sans le dire, dans le même
    envoi, dans ton `GFS-ETAT.md` (« Changements qui touchent GFS » : ce que GFS doit rejouer). La référence du sous-module ne
    sert plus qu'aux mesures de GFS et de repli : la ligne « à avancer à … » de ta page n'a plus lieu d'être, celle de ton en-tête
    (le dernier commit de code que la page décrit) dit où GFS rejoue ses essais.
    **Garde ce site publié** (décision du porteur du 02/11) : un fichier vide `.nojekyll` à la racine du dépôt (sans lui,
    Pages passe les `.md` dans Jekyll, et une accolade double non fermée fait échouer la publication : le site reste sur
    l'ancienne version sans rien montrer, comme celui d'Automation+ du 21/10 au 02/11) ; à chaque lot, le run « pages build
    and deployment » vert et un changement du lot vu en ligne (faits vérifiés, section 5).
12. Recevoir le fichier d'un « Nouveau > Importer » (décision du porteur du 22/10 ; contrats 2.7, point 4, et 5.4, point 1). Une app qui
    sait lire un fichier d'un autre logiciel (un classeur, un Markdown, un PowerPoint) le déclare dans `actions.importer` (une
    `valeur`, un `nom` en français et en anglais, le `type` du modèle qu'il crée, les `extensions`) : GFS en fait le sous-menu
    « Importer » du menu « Nouveau », ouvre lui-même le sélecteur de fichier, et donne le `File` à l'app avec l'ouverture
    (`raison: importer`, `importation: { valeur, fichier }`) ou, quand elle est déjà ouverte, avec l'appel `ouvrir`. L'app prend ce
    fichier **par le chemin de son propre menu d'import** : mêmes lectures, mêmes refus dits dans son coin d'état, même question
    « Enregistrer / Abandonner / Annuler » avant de quitter un modèle modifié, un modèle vierge sans nom qui naît à son premier
    « Enregistrer » ; elle répond `{ ouvert: true }` quand il est ouvert à la fin, `{ ouvert: false }` si la personne annule ou si le
    fichier est refusé. Elle ne le prend **jamais pour un « Nouveau » du type** (`fichier: null` et un `type`) : elle ouvrirait un
    modèle vierge et dirait `ouvert`. Elle garde `importation` dans sa lecture de l'ouverture (le `normalizeOpening` du kit la
    gardera dans sa prochaine version), ne lit le `File` qu'une fois (GFS ne le rend qu'une fois) et vérifie son contenu comme celui
    de son sélecteur : la terminaison est déjà contrôlée par GFS, rien d'autre. Tant que GFS n'a pas lu dans le `GFS-ETAT.md` de l'app
    que la consigne est faite, ses formats sont grisés (« Pas encore »).
    **En coulisse** (01/12, « Un modèle déjà fait » : un fichier glissé de l'ordinateur dans l'explorateur ne doit rien ouvrir) : une app qui sait en faire
    un modèle **sans rien afficher ni demander** le dit par `enCoulisse: true` sur ce format de `actions.importer`. GFS lui envoie alors `ouvrir` avec
    `raison: importer-en-coulisse` (même `importation: { valeur, fichier }`) ; elle enregistre le modèle sous le nom du fichier sans sa terminaison, sans
    fenêtre ni message ni focus, sans toucher au modèle qu'elle a ouvert, et répond `{ ouvert: true }` une fois le modèle écrit, `{ ouvert: false }` (rien
    écrit) si le fichier est refusé. N'est déclaré que ce que l'app sait faire sans une question ; sans `enCoulisse`, GFS refuse le format au dépôt avec une
    phrase (contrats 2.7, point 4, et 5.4, point 1).
13. Lier un fichier d'une autre app, et offrir les tiens à lier (décision du porteur du 03/11 ; contrats 5.4, point 7). **Pour lier** :
    `GfsLink.choose({ types, apps?, titre? })` (kit 0.3.0) fait ouvrir à GFS son explorateur en mode choix et rend `{ app, id, nom, type }`,
    ou `null` si la personne annule ; garde la clé `{ app, id, type }` (le `nom` n'est qu'une étiquette : un fichier renommé garde son
    `id`) et rends-la à `GfsLink.openFile(clé)` pour l'ouvrir. Un lien n'est jamais supprimé par l'app : un fichier disparu
    (`GFS_INTROUVABLE`) ou une app que la personne ne débloque pas (`GFS_ANNULE`) se montre grisé, avec la raison, et la personne le retire
    ou le refait. Seule, l'app grise « Lier un fichier », avec la phrase commune (section 5). **Pour être liée** : déclare dans
    `actions.choisir` les types que l'on peut désigner (pas ceux qui n'ont pas de sens hors de l'app : un e-mail, une macro) et dans
    `actions.ouvrir` ceux que tu sais ouvrir ; réponds à l'appel `ouvrir` comme au double-clic de l'explorateur (une raison que tu ne
    connais pas, `lien` par exemple, ne change rien à ce que tu ouvres).
14. Connaître la personne qui est là (décision du porteur du 03/11 ; contrats 3.4, point 6, et 5.2, point 9). Une app qui a besoin de
    l'adresse e-mail de la personne (« Mes tâches », « qui peut modifier quoi ») la **déclare** dans son manifeste :
    `"permissions": { "identite": { "pourquoi": { "fr": "…", "en": "…" } } }`, avec une raison que la personne comprend (la fenêtre
    d'installation la montrera, et un client pourra lister les apps qui la reçoivent). GFS ne la donne qu'à celles-là : elle arrive dans
    `contexte.identite` (`{ email }`), puis par l'événement `identite` quand GFS ne l'apprend qu'après le contexte (la table du
    rangement naît pendant la session). Dans le kit : `GfsLink.identity()` et `GfsLink.onIdentity(fn)` (kit 0.4.0). **Le repli est
    obligatoire** : `null` veut dire « pas déclarée », « GFS ne la connaît pas encore » ou « app seule », sans que l'app puisse le
    distinguer ; elle fait alors comme seule (sa propre table d'essai, créée avec l'accord de la personne, ou un « Je suis… » que la
    personne choisit et que `GfsLink.storageSet` retient). L'adresse sert à montrer, filtrer et griser, jamais à décider d'un droit :
    seul Grist refuse (contrats 11.1) ; quand elle sert de clé, elle se compare en minuscules (contrats 11.1, point 7).
15. Lire un fichier que GFS garde, un PDF (demande du porteur du 03/11 ; contrats 2.7, point 5, et 5.4, point 8). Une app qui sait lire le type
    le **déclare** dans `actions.lire` (`[{ "type": "pdf", "extension": "lecture-pdf" }]`, l'`extension` étant celle de l'app qui apporte
    la lecture, déclarée dans `extensions` avec sa bibliothèque `{ id: "pdfjs", version: "1.0.0" }`) : GFS fait de « Lire » le geste du PDF, grisé
    tant que l'app ou l'extension manque ou que `ouverture.lire` n'est pas déclaré dans le manifeste (la consigne faite). GFS **télécharge lui-même** le PDF et le donne à l'app avec
    l'ouverture (`raison: lire`, `lecture: { id, fichier }`) ou, quand elle est déjà ouverte, avec l'appel `ouvrir` : l'app ne reçoit aucun jeton, ne
    demande rien à l'API de Grist, ne renvoie jamais les octets. Elle **garde `lecture` dans sa lecture de l'ouverture** (le `normalizeOpening` du kit
    la garde depuis sa version 0.7.0 ; celui de Publipostage+ ne garde aujourd'hui que `fichier`, `type`, `dossier`, `raison`, `importation`), lit `lecture.fichier` comme
    tout fichier choisi (`arrayBuffer()`), charge pdf.js par la source de `contexte.bibliotheques.pdfjs` (un `<script type="module" src integrity
    crossorigin="anonymous">`, puis `GfsPaquets.pdfjs.modules['pdfjs-dist/build/pdf.min.mjs']` : jamais `import()`, jamais le CDN d'un autre site ; la
    copie de GFS passe avec `'self'`, rien à ajouter à la CSP de l'app), ouvre le document avec `verbosity: 0` et `isEvalSupported: false`, ferme le
    précédent par sa tâche de chargement (`destroy()`), et répond `{ ouvert: true }` quand le PDF est ouvert, `{ ouvert: false }` si la personne annule ou
    si le fichier est refusé. `lecture.id` est l'identifiant du fichier chez GFS, qui ne change ni au renommage ni au remplacement : c'est la clé où
    accrocher ce que l'app garde sur ce PDF (des commentaires). Le texte d'un PDF scanné manque, un PDF protégé demande son mot de passe (`onPassword`) ;
    l'app le dit, elle ne plante pas. Le moteur tourne dans la page (faux Worker) : lire page par page, jamais tout le document d'un coup.

15. Suivre l'ambiance de GFS (décision du porteur du 02/11 et du 03/11 ; contrats 5.2, point 10 ; kit 0.6.0). Dans GFS, `contexte.ambiance` dit
    l'ambiance et la couleur que la personne a choisies pour GFS et ses apps (`null` : rien n'est choisi, l'app garde ses couleurs) ;
    l'événement `ambiance` les change en cours de vie, sans recharger le cadre. **Le kit fait la pose, l'app ne l'écrit pas** : elle appelle
    `Ambiance.start()` (`js/ambiance.js` du kit) une fois, dans son module d'entrée, avant d'afficher. Le kit lit le message avec méfiance
    (`js/ambiance-message.js` : les jetons qu'il connaît, des `#rrggbb`, rien qui sorte de sa déclaration), pose par le CSSOM les dix-neuf jetons
    de couleur du mode que l'app affiche (son thème, puis celui de Grist, puis le système : il suit le mode sans événement de GFS) et les jetons de
    forme, et retire tout ce qu'il avait posé, et rien d'autre, quand GFS dit `null`. Une app qui n'a pas encore le kit le prend (1.2, points 1 et 4 : le
    sous-module et le lien avec GFS du kit) au lieu de recopier la pose. **Une app qui garde son propre lien avec GFS** (Publipostage+ : `reglages`) n'appelle
    pas `Ambiance.start()`, qui démarrerait le lien du kit à côté du sien : deux liens dans un même cadre numéroteraient chacun leurs appels depuis 1 et
    prendraient les réponses l'un de l'autre (lu dans `js/gfs-link.js` du kit, non mesuré). Elle prend la même pose sans le lien du kit : `createAmbiance({ link, isDark })`
    de `js/ambiance-pose.js`, où `link` est le sien (il donne `ambiance()`, `onAmbiance(fn)` et sa promesse `ready`, par `normalizeAmbiance` de `js/ambiance-message.js`) et
    `isDark()` dit le mode qu'elle affiche. Ce que l'app écrit, c'est ses feuilles :
    - **Les couleurs par les jetons de la charte, jamais en dur** : sinon l'ambiance ne les change pas. GFS tient le contraste de 4,5:1 de ces paires, dans les
      deux modes : `--text` et `--text-muted` sur `--bg`, `--surface`, `--surface-sunken` et `--accent-soft` ; `--accent-ink` sur `--surface`, `--accent-soft` et
      `--bg` ; `--on-accent` sur `--accent-solid`, `--accent-solid-hover` et `--accent-end` ; `--accent` seul (une icône, un trait, un lien) sur `--surface` et `--bg`.
      Une paire que l'app invente garde son propre contraste.
    - **Le fond de la page est `--bg`**, sur un élément qui couvre la page (`min-height: 100vh`), jamais `--main-bg` (le fond de la carte de GFS : il
      vaut `transparent` chez Néon, ambiance remplacée par Enseigne le 04/11 (un mélange à 90 % de `--surface` chez elle ; retirée à son tour le 01/12) : un titre clair y tombait à 1,10:1, mesuré). Le décor `--wash` se pose en `background-image` de ce même fond, avec
      `--wash-size` ; sur un élément plus court que la page, il se répète à chaque hauteur de contenu (vu).
    - **Les jetons de forme que l'app a en équivalent** : `--radius-xs`, `-sm`, `-md`, `-lg`, `-pill`, `-btn`, `-input`, `-panel` (arrondis des étiquettes, contrôles,
      cartes, fenêtres, pastilles, boutons, saisies, grands panneaux) ; `--bw` (trait des contrôles et des cartes) ; `--shadow-ctl`, `--shadow-panel`, `--shadow-float`
      (un contrôle, une carte, une fenêtre ou un menu flottant) ; `--font-ui`, `--font-head` (avec `--fs-head`, `--fw-head`, `--ls-head`, `--tt-head`), `--font-label`
      (avec `--ls-label`) ; `--stripe` et `--stripe-h` (le filet en haut d'une carte ou d'une fenêtre) ; `--fill`, `--fill-hover`, `--fill-line` (le bouton plein, un
      dégradé chez Pop : `--accent-solid` sinon) ; `--avatar-*` ; `--bar-w` (la barre de la ligne choisie). Chacun avec sa valeur d'origine en repli
      (`var(--radius-md, 10px)`) : sans ambiance, la page est celle de l'app. **À ne pas lire** : `--ex-bg`, `--main-bg`, `--main-overflow`, `--gap`,
      `--divider`, `--divider-w`, la mise en page de GFS. Une app qui ne lit pas un jeton garde sa forme et prend les couleurs : rien ne casse.
    - **« Comme Grist » (`id` `grist`, 01/12) : sous GFS, l'app n'a rien de plus à faire et n'a pas à lire les variables de Grist.** GFS lit chez Grist ses couleurs, la police de son interface et l'arrondi de ses boutons
      (`--grist-theme-*`, dans la feuille que le script d'API de Grist pose) et les envoie par le même message, dans les mêmes jetons (`--font-ui`, `--radius-btn`, `--radius-md`, `--radius-lg` y portent la police et l'arrondi de l'instance) ; une app
      dont la politique de contenu refuse cette feuille (Automation+) est peinte tout de même. Hors de GFS, une app peut lire elle-même ces variables si elle veut suivre l'instance (Publipostage+ a son thème « Grist » pour cela) ; sous GFS, c'est l'ambiance qui passe devant.
    - **L'accessibilité renforcée arrive par le même message** (décision du 04/11, premier temps ; contrats 5.2, point 10) : quand la personne allume l'interrupteur de la fenêtre « Thème », `contexte.ambiance.id` vaut `renforcee`, avec les mêmes
      dix-neuf jetons de couleur (le texte à 7:1 sur les mêmes paires, le trait des commandes à 3:1 : `--border-strong` sur `--surface`, `--bg` et `--surface-sunken`) et les mêmes jetons de forme (`--bw` à 2 px, `--bar-w` à 6 px, ni ombre, ni trame, ni filet, ni capitales). L'app ne fait rien
      de plus : elle lit des jetons, **jamais l'`id`** (une règle écrite pour une ambiance ne s'applique pas à `renforcee`). Ce que GFS fait de ses propres couleurs d'état et de type, qui ne sont pas dans les dix-neuf jetons : le texte (erreur, avertissement, « bon », type) prend `--text`, la couleur reste à l'icône.
      **Le second temps (10/11) est l'interface de GFS seule** : cibles de 36 px, texte de 14 px, anneau de focus de 3 px, aucun mouvement, barre de sélection en vrai trait. Aucun jeton ne le dit, donc **l'app n'a rien à changer** (et GFS ne touche pas à son cadre) ; si elle veut le même confort dans ses propres
      écrans, c'est son choix et sa mesure, et le dire à GFS pour qu'un jeton existe si l'on veut qu'elle le suive. Une chose se fait toute seule : le contraste forcé du système et « réduire les animations » valent dans chaque cadre, et une app qui retire ses couleurs (`forced-colors: active`) doit rester lisible sans elles.
    - **Seulement ce qu'elle affiche à la personne**, jamais ce qu'elle produit (un e-mail, un PDF, un document, un formulaire public).
    Seule, l'app garde ses couleurs. Quand l'app propose elle-même un choix de couleur (une couleur de modèle, de document, de thème de présentation), elle prend
    **le sélecteur de couleur du kit** (`createColorPalette`, `ColorEditor` et `ColorDialog`, kit 0.5.0, tiré de celui de Publipostage+) et n'en garde pas de copie :
    c'est le même que GFS ouvre pour « La mienne », avec ses rangées de couleurs gardées par l'app (en lecture seule quand elles viennent d'ailleurs), ses textes
    français et anglais, et ses couleurs posées par le CSSOM, jamais par un attribut `style` (la politique de sécurité du contenu d'une app le refuse).
16. Taire le rappel « Enregistrer » quand GFS a enregistré le réglage (décision du porteur du 03/11 ; contrats 7.3, points 4 à 6). Dans
    GFS, les réglages que l'app écrit avec `setOption`, `setOptions` ou `clearOptions` (les clés de son manifeste, rien d'autre) sont écrits
    dans la vue par GFS : la personne n'a rien à enregistrer dans Grist, et l'app relit ses réglages par l'écho de Grist (`onOptions`),
    comme avant. Après chaque écriture, GFS envoie l'événement `reglages` `{ enregistres }` (contrats 5.1) : **vrai**, l'app n'affiche
    ni son rappel « Enregistrer » ni la phrase qui l'annonce ; **faux** (GFS s'est replié sur le brouillon de Grist : un brouillon était
    déjà posé, ou la structure du document est réservée), elle garde son rappel, qui n'est vrai que là. Avant le premier événement,
    et seule, elle le garde aussi. Elle n'écrit toujours aucun réglage sans geste de la personne (section 2.4).
17. Ranger dans GFS un fichier que l'app vient de fabriquer, un export en PDF (demande du porteur du 03/11 ; contrats 2.7, point 6, et 5.4,
    point 9). Une app qui sait donner ses exports à GFS le **déclare** dans `actions.ranger` (`["pdf"]`) ; sans cela GFS refuse l'appel
    (`GFS_REFUSE`). L'app n'écrit rien chez GFS : elle appelle `ranger { fichier, nom, lot?, suivants?, dossier? }` avec le `File` qu'elle vient
    de fabriquer, **un fichier par appel**, et GFS le garde (`GFS_Fichiers`, 6.6) ; elle n'a ni jeton ni droit d'écriture pour cela. C'est GFS qui
    pose à la personne la question « Ce nom est déjà pris » (Remplacer, Garder les deux, Annuler) : l'app ne refait pas cette fenêtre et ne
    devine pas le nom libre (sa propre numérotation reste à elle, pour ses téléchargements). Pour un export de plusieurs fichiers, elle donne le
    même `lot` à tous et, à chacun, le nombre de `suivants` à ranger encore (0 pour le dernier) : la personne peut alors répondre une fois pour
    tous. L'app laisse la personne choisir la destination de son export, **télécharger**, **ranger dans GFS** ou les deux, et garde ce choix
    (`GfsLink.storageSet`) ; seule, « Ranger dans GFS » est grisé, jamais masqué, avec le texte commun (section 5). Elle lit la réponse
    `{ statut, id, nom }` (`ajoute`, `remplace`, `copie`, `ignore` : la personne n'en veut pas) et **dit elle-même ce qui s'est passé** dans son
    coin d'état, car GFS ne dit rien par-dessus l'app ; une erreur arrive avec son code et sa phrase (`GFS_ANNULE` : la personne a refusé de
    créer la table des fichiers ; `GFS_ECHEC` : le serveur n'a pas pris le fichier ; `GFS_LECTURE_SEULE`, `GFS_ACCES`, `GFS_REFUSE`, `GFS_INACTIF` ;
    `GFS_INCONNU` : un GFS qui ne sait pas encore ranger) et ne fait jamais échouer l'export. Une impression par le navigateur ne fabrique pas de
    fichier : elle ne se range pas. Le kit 0.7.0 offre `GfsLink.deposit(...)` ; une app qui a son propre lien (Publipostage+) écrit le même appel.

18. Commenter un PDF que GFS garde (demande du porteur du 03/11 : lire les PDF « via le mode lecture de Publipostage+ comme ça on a aussi les
    commentaires et l'UI qui reste la même » ; contrats 5.4, point 8, et 6.6). Les fils d'un PDF sont **à l'app** : GFS ne garde que le fichier,
    n'écrit jamais la table d'une app et ne reçoit aucun commentaire. Ils s'accrochent à `lecture.id`, l'`Identifiant` du fichier, que ni un
    renommage ni un remplacement ne changent (« Garder les deux » en donne un autre : c'est un autre fichier), dans une table que l'app a déjà
    (pas de table de plus), par des colonnes de plus ajoutées **au premier fil publié** : par `AddColumn` seulement (le courtier refuse
    `ModifyColumn` et `RenameColumn`), après avoir relu les colonnes présentes (un `AddColumn` sur un identifiant pris le renomme), sans jamais
    écrire une colonne absente ; un refus de Grist (structure fermée) est dit avec sa raison, jamais perdu en silence. **Ouvrir un PDF n'écrit
    rien** : ni table, ni colonne, ni ligne, et aucune question à la personne. L'ancre d'un fil est du **texte, jamais des pixels** : la page,
    les positions et la citation dans le texte que donne pdf.js (réduit aux mêmes espaces), avec un peu de texte autour. Elle se calcule sans la
    couche de texte, qu'une page hors de l'écran n'a pas ; la marque se redessine chaque fois que la page se dessine (défilement, zoom) ; elle se
    retrouve dans une version remplacée du PDF, page par page. Un passage qui ne se retrouve plus est dit « introuvable » : le fil reste lisible,
    résoluble et supprimable, et **l'app ne l'efface jamais de son propre chef**, pas plus que les fils d'un PDF que GFS a supprimé (l'app ne
    le sait pas). Un PDF sans texte (un scan) ne se commente pas : « Commenter » est grisé avec sa raison, jamais masqué. Les règles d'accès de
    ces fils (leurs lignes n'ont pas de `ModeleId`) attendent l'étape 5 (contrats 11.7, point 3) : l'app n'en écrit aucune d'ici là.

19. Répondre à `fermer` avant de laisser la place (demande du porteur du 04/11 : « gérer les enregistrements automatiques en cas de swap
    d'app ou de fichier », que GFS lit ainsi ; contrats 5.4, points 3 et 7). Dans GFS, quand la personne ouvre une autre app (la fenêtre des apps), le fichier
    d'une autre app (l'explorateur) ou suit un lien vers une autre app, GFS appelle `fermer { raison }` sur l'app active (`raison` : `app`,
    `explorateur`, `nouveau`, `importer`, `lire` ou `lien`) et ne détruit son cadre qu'après sa réponse `{ ferme: true }`. L'app répond
    selon l'état de ses données : **rien en attente** : `{ ferme: true }` tout de suite ; **enregistrement automatique allumé** : elle
    enregistre ce qui attend (et laisse finir une écriture en cours), puis répond `{ ferme: true }` **sans poser de question** ;
    **l'écriture échoue, ou l'enregistrement automatique est coupé et des modifications attendent** : elle pose sa propre question
    (Enregistrer, Abandonner, Annuler) : Enregistrer ou Abandonner répondent `{ ferme: true }`, Annuler répond `{ ferme: false }` et tout
    reste en place. Elle ne se ferme pas d'elle-même : GFS détruit le cadre après le `oui`. Aucun délai à tenir : sans réponse au bout de
    10 secondes, ou sur une erreur, GFS demande à la personne (« Fermer quand même », qui perd ce qui n'est pas enregistré, ou « Attendre » /
    « Rester ») ; une app qui pose sa question et dont la personne tarde à répondre n'a rien à faire de plus que de répondre quand elle le
    peut. Une app qui ne connaît pas l'appel répond `GFS_INCONNU` (contrats 5.1, point 3 ; le comportement d'avant : elle part sans rien enregistrer, d'où cette
    règle) ; celle qui ne répond à rien, pas même cela, fait attendre dix secondes avant que GFS pose sa question à la personne. Même règle, déjà, quand GFS appelle `ouvrir` sur l'app active pour un autre fichier de la même app : sa question d'enregistrement
    vient avant `{ ouvert }`. Une app écrite avec le kit répond par `GfsLink.onClose(async ({ raison }) => …)` (kit 0.9.0 : vrai laisse partir, faux garde l'app, une erreur remonte à la personne) ; sans cet abonné, le kit répond `GFS_INCONNU`. **« Tu restes »** (choix du porteur du 09/11, contrats 5.4, point 3) : si l'app a répondu `{ ferme: true }` et que la personne est revenue à l'explorateur avant que GFS détruise le cadre (ou a fait « Fermer quand même » puis est revenue), GFS appelle `rester { raison }` (la raison du `fermer` auquel l'app a dit oui) et l'app **reprend ce que `fermer` avait arrêté** (un verrou levé, une exécution coupée : Automation+) puis répond `{ repris: true }` ; une app qui n'a rien arrêté n'a rien à faire (ni abonné, ni réponse : `GFS_INCONNU` ne produit aucune phrase). Écrite avec le kit : `GfsLink.onStay(async ({ raison }) => resume())` (kit 0.13.0, vrai quand l'app a repris). Seule, hors de GFS, l'app garde sa propre sortie (`beforeunload`, « Enregistrer » du kit).

20. Répondre à `supprimer` et à `dupliquer` quand un fichier de l'app tient à plus qu'une ligne (demande du porteur du 04/11 : « tout se
    fait depuis l'explorateur, pour toutes les apps » ; contrats 2.4, `suppression.appel` et `copie.appel`, et 5.4, points 10 et 11 ; **seulement
    une app dont les fichiers sont plus qu'une ligne** : Form+ (un formulaire, sa section, sa table de réponses, son lien public) ; Publipostage+,
    dont un modèle est une ligne, n'a rien à répondre). Dans GFS, la personne met ce fichier à la corbeille (Suppr, le menu de la ligne) ou le
    duplique (Ctrl+C puis Ctrl+V) depuis l'explorateur : GFS appelle l'app **ouverte** (jamais une autre), qui seule sait le faire en entier ;
    tant qu'elle ne l'est pas, l'article est grisé et dit « Ouvre <app> ». **`supprimer { fichier: { id, type }, raison }`** : ferme ce qui est
    public (le lien d'un formulaire) et réponds `{ fait: true, dit? }` après avoir fini d'écrire, `{ fait: false, dit }` si tu ne peux pas ; **ne retire pas**
    la ligne du fichier (GFS la garde pour la restaurer), ni ses tables ni ses sections, et ne demande rien à la personne : rien ne s'efface, la
    corbeille se vide à la main. **`dupliquer { fichier: { id, type }, nom }`** : copie le fichier en entier sous `nom` (le premier nom libre,
    que GFS a calculé), **sans le publier**, et réponds `{ id, nom?, dit? }` (`id` : l'identifiant de la copie) ; sans `id` (`{ dit }`), tu n'as rien
    copié. `dit` est une phrase d'une ligne (200 signes au plus) que GFS ajoute à la sienne. Aucun délai à tenir à ta charge, mais sans réponse
    au bout de 20 secondes GFS ne t'attend plus et le dit ; `GFS_INCONNU` pour un appel que tu ne connais pas. Tu n'écris ni dans `GFS_Corbeille`
    ni dans `GFS_Rangement`. Seule, hors de GFS, l'app garde sa propre gestion de ses fichiers (ses boutons de suppression et de copie).
21. Couper les correcteurs du navigateur quand GFS le dit (demande du porteur du 12/11 : un bouton de la barre de GFS pour couper LanguageTool dans l'app ; contrats 5.2,
    point 13 ; faits vérifiés 104 ; kit 0.22.0). Un correcteur du navigateur juge ton cadre d'après **ton** adresse, non celle de Grist : son interrupteur « pour ce site » ne coupe rien
    chez toi, et un gros document le fait ramer. GFS ne peut rien toucher dans ton cadre : il te dit `contexte.correcteurs` (`{ coupes }`) et l'événement `correcteurs` quand la personne
    coupe ou rallume par le bouton de la barre. **Le kit fait la pose, tu ne l'écris pas** : appelle `Correcteurs.start()` (`js/correcteurs.js` du kit) une fois, dans ton module d'entrée.
    Il pose `data-lt-active="false"` sur **chaque élément éditable lui-même** (`[contenteditable]` qui n'est pas `"false"`, `textarea`, `input` de texte : la racine de ton éditeur, pas un
    conteneur plus haut, que l'extension ignore), la retire quand GFS dit `coupes: false`, à chaud et sans recharger ton cadre, et surveille les zones qui naissent après (une fenêtre, un
    champ de cellule, un éditeur de champ). Rien à faire d'autre : pas de bouton à toi, pas de réglage à toi, pas de lien avec LanguageTool. **Seule, hors de GFS**, ou si GFS ne dit rien,
    l'app ne pose aucune marque : les correcteurs restent comme le navigateur les fait. Ne marque rien de ta propre initiative : la personne coupe pour **tout** ton cadre, ou pas.
    **Fait quand** : avec le bouton de GFS relevé, chacune de tes zones de texte porte la marque (dans chaque mode de l'app : Publipostage+ en document, en présentation et en grille),
    celles qui naissent ensuite aussi ; enfoncé, aucune ne la porte ; ton cadre n'est jamais rechargé par le bouton.

22. Montrer l'app dans la vitrine de GFS (décision du porteur du 17/11 : « A · Vitrine », la fenêtre « Apps et extensions » en mosaïque, comme un magasin d'apps ; contrats 2.2, champ
    `vitrine`). **Facultatif, et sans effet hors de GFS.** Chaque app a une carte (son icône, son nom, `texte`, « Installer » ou « Ouvrir ») et une fiche. Pour les enrichir, mets dans ton
    dépôt un dossier `vitrine/` à la racine : `vitrine.json` (`{ "description": { "fr", "en" }, "captures": [ { "fichier": "1.webp", "legende": { "fr", "en" } } ] }`, une description de
    280 caractères au plus, des légendes de 60 au plus) et les images (trois conseillées, six au plus). Une image : WebP de préférence (`.png` ou `.jpg` acceptés), 960 × 600 px (16:10),
    60 Ko au plus, l'app seule, prise dans un vrai Grist, en clair, avec des données d'exemple sans nom de personne réel, l'essentiel au centre (la carte rogne un dixième en haut et en
    bas) ; la première illustre la carte. Demande ensuite à GFS (section « Demandes à GFS » de ton `GFS-ETAT.md`, une ligne `vitrine · <commit> · vitrine/vitrine.json · …`). **Les captures
    servies sont des fichiers de GFS**, rangés dans son dossier `vitrine/` : la politique de sécurité du contenu de GFS ne charge une image que de lui, jamais de ton dépôt ni d'un CDN ;
    GFS copie tes images, déclare `vitrine` dans le manifeste de ton app et avance sa référence. Sans capture, la carte montre ton icône et ton nom : rien n'est cassé. **Fait quand** : la
    carte et la fiche de ton app montrent la description et les captures, en français et en anglais, à 700 × 400, en clair et en sombre. **Le niveau de ton app** (« Alpha », « Bêta » ou « V1.1 »,
    la pastille à côté de son nom) n'est pas à toi : c'est le porteur qui le décide, dans le manifeste que GFS tient pour ton app (`maturite`, contrats 2.2). Tu n'as rien à écrire ; si ton
    niveau change, dis-le dans ton `GFS-ETAT.md`.

23. Proposer des modèles de départ dans « Nouveau > Depuis un modèle » de GFS (décision du porteur du 18/11 : « Une galerie commune » ; contrats 2.2, champ `modeles` ; 5.4, point 13).
    **Facultatif, et sans effet hors de GFS.** La fenêtre réunit les modèles de toutes les apps ; une app sans modèle y garde sa pastille, grisée « bientôt ». Pour y figurer, mets dans ton
    dépôt un dossier `modeles/` à la racine : `modeles.json` (une liste `[ { "id", "type", "nom": { "fr", "en" }, "description"?, "etiquettes"?, "vignette"?, "extensions"?, "tables"? } ]`,
    `type` étant un type de ton `actions.ouvrir`, ou absent si ton app n'a aucun type de fichier : GFS le fixe alors dans ton manifeste, `modeles.type`) et une vignette par modèle (WebP de préférence, 240 × 320 px, 12 Ko au plus, prise dans un vrai Grist avec des données d'exemple sans nom de
    personne réel). Ce qu'est un modèle chez toi est ton choix : un document, un formulaire, un automatisme, un rapport. Réponds ensuite à l'ouverture `{ fichier: null, type, raison:
    'modele', modele: { id } }` (comme à « Nouveau » : un modèle **non enregistré**, une question avant de créer des tables, `{ ouvert: false }` pour un `id` inconnu ou une annulation, jamais un
    modèle vierge à la place) et déclare `ouverture.modele` dans ta demande. Demande ensuite à GFS (« Demandes à GFS » de ton `GFS-ETAT.md`, une ligne `modeles · <commit> · modeles/modeles.json
    · …`) : GFS copie le dossier chez lui (`img-src 'self'`), déclare `modeles` dans ton manifeste et avance sa référence. **Fait quand** : tes modèles s'affichent dans la fenêtre, un clic sur
    « Créer » ouvre ton app sur le bon modèle, rien n'est écrit avant un geste de la personne.

24. Dire à GFS ce que l'app charge elle-même (décision du porteur du 18/11 : « Oui, déclaré par chaque app », pour la partie « Portées par l'app » de la fenêtre « Dépendances » ; contrats 2.6, point 17, champ
    `portees`). **Facultatif, sans code, et sans effet hors de GFS.** La fenêtre montre ce que GFS sert ; pour que la personne voie aussi ce que ton app charge de son côté (une bibliothèque d'un CDN, une copie que tu
    gardes dans ton dépôt, un service en ligne comme l'API de Grist), dis-le dans une section « Bibliothèques que l'app charge elle-même » de ton `GFS-ETAT.md` : une ligne par bibliothèque, ou par famille (un
    éditeur et ses dépendances : une ligne, avec `contient : ProseMirror, linkifyjs`, pas cinquante), de la forme `<id> · <nom> · <version exacte, ou —> · <adresse https> · <démarrage | usage | option>`, puis au
    besoin `contient : …`, `paquet : <nom npm>` et une phrase de précision. `démarrage` : chargée à l'ouverture de ton app ; `usage` : au premier usage de la fonction qui la demande ; `option` : seulement si la
    personne active l'option. L'adresse est celle que le navigateur contacte, ou ton propre site pour une copie de ton dépôt. Mets aussi ce que tu as demandé à GFS de servir : la fenêtre n'en montre qu'une ligne
    (celle de GFS) dès que GFS le sert à ton app. « aucune » si ton app ne charge rien. GFS recopie ta liste dans le manifeste qu'il tient pour ton app, **n'en vérifie ni la version ni l'adresse ni l'empreinte**,
    et la montre « déclarée par l'app » ; elle ne ressort donc jamais plus fiable que ta page. Remets la section à jour quand ta liste change (sa date est celle de ta page). **Fait quand** : la fenêtre
    « Dépendances » de GFS montre, sous ton app, le bloc « Portées par l'app » avec tes lignes, ou dit que ton app n'en charge aucune.
    **Depuis le 18/11 cette déclaration est exigée** (règle S5, section 1.4) : elle sert au tableau de bord de sécurité, qui cherche chaque adresse déclarée dans ton code.

25. Demander à GFS quelle est ta section quand tu la cherches par ton adresse (décision du porteur du 24/11 : « Oui, GFS dit à l'app où il est » ; contrats 5.4, point 15, et 5.2, `section`). Dans GFS,
    toutes les sections de GFS ont **l'adresse de GFS** : une app qui retrouve sa section dans `_grist_Views_section` en gardant celles de la table qui portent son adresse ne sait pas laquelle est la sienne dès que
    deux GFS partagent la table sans être liés à la même vue (deux pages, chacune avec sa grille et son GFS : c'est le cas courant, GFS relie chaque section à la grille de sa page). Publipostage+ le dit alors
    à l'export en lot : « plusieurs widgets de cette table ont la même adresse que lui ». **Demande à GFS** par l'appel `section` (sans argument) : il répond `{ id }`, le numéro de la ligne de ta section, ou
    `{ id: null, raison }` (`acces`, `lecture-seule`, `inconnue`) quand il n'en est pas sûr ; prends alors **cette** section, vérifie que son `tableRef` est celui de ta table, et lis son lien et ses filtres comme
    avant. Sans identifiant (GFS ne sait pas, ou GFS plus ancien : `GFS_INCONNU`), garde ta conduite d'avant. **Seule, sans GFS**, tu gardes ta recherche par adresse : il n'y a qu'une section à ton adresse. Ne
    garde pas l'identifiant d'une session à l'autre (il se redemande ; une page recopiée ou une vue défaite en change le numéro). **Fait quand** : dans deux GFS à deux grilles, ton export en lot propose les lignes de la
    vue liée au GFS où tu es, sans dire que tu ne sais pas laquelle est la tienne.

26. Poser une colonne Référence vers l'annuaire du document, plutôt qu'une colonne de noms (décision du porteur du 02/12 : « l'interopérabilité c'est le cœur de GFS » ; contrats 5.4, point 17, 3.4, point 9, et 2.7,
    point 8 ; kit 0.38.0). **Facultatif.** Si ton app a un champ « personne » qui a du sens comme lien (le responsable d'une tâche, la personne d'un événement), déclare `actions.personnes.reference: true`
    (avec `choisir: true`). Alors : (a) `GfsLink.directories()` te dit quelles tables sont des annuaires que la personne lit et que tu lis, `[{ nom, table, colonneNom }]` (jamais un sous-annuaire ; `colonneNom` vaut
    `null` quand le nom est un prénom plus un nom ou un chemin : choisis alors toi-même la colonne montrée) ; (b) `GfsLink.choosePerson()` rend aussi `table` et `ligne`, où la personne s'écrit dans le document
    (`null` et `null` pour la copie d'un sous-annuaire) : écris cette `ligne` dans ta Référence, jamais le nom retrouvé par l'adresse ; (c) pose la colonne en deux temps : `AddColumn` d'un `Ref:<table>` (ou
    `RefList:<table>`) avec `visibleCol` (la colonne du nom), lis le numéro que Grist rend, puis `SetDisplayFormula` avec la formule `$<ta colonne>.<colonneNom>`, **la seule forme que le courtier laisse passer sans
    la capacité `formules`**. Sans cette colonne d'aide Grist montre des numéros, pas des noms. **Seule, sans GFS** : `directories()` rejette (`GFS_INCONNU` chez un GFS d'avant, « GFS absent » seule) ; garde alors
    ta colonne de noms. **Fait quand** : dans GFS, la colonne se pose sur un annuaire du document, Grist y montre le nom de la personne choisie, et rien ne change pour une app qui ne le déclare pas.

27. Montrer d'où vient chaque fichier et ce que la personne y peut, plutôt que de tout dire « à moi » (décision du porteur du 03/12, « Groupes et droits » ; contrats 5.4, point 18, et 11.19, point 8 ; faits vérifiés 232).
    **Facultatif, pour une app dont les fichiers se partagent** (les agendas de Calendrier+). Demande à GFS par l'appel `origines` (sans argument ; le kit l'enveloppera en `GfsLink.origins()`) : il répond
    `{ partage, fichiers: [{ id, type, origine, espace?, droit }] }`, `origine` valant `moi`, `partage` (donné par une autre personne) ou `espace` (rangé dans un Espace, dont `espace` porte le nom), `droit` valant
    `lecture`, `ecriture` ou `admin` (ce que « Partager… » lui donne), ou `{ partage: false, fichiers: null, raison }` (`acces`, `lecture`, `inconnue`). Range ton volet en trois groupes (« Mes agendas », « Partagés avec moi »,
    « De l'Espace X » : cache un groupe vide), grise d'avance l'agenda en `lecture` et dis pourquoi, sans rien empêcher toi-même : **c'est une indication, Grist reste seul à refuser**, et tu n'inventes aucun droit.
    Redemande quand le volet s'ouvre et après un partage (GFS ne garde rien). Sans réponse (GFS plus ancien : `GFS_INCONNU`, ou `raison`), ou **seule, sans GFS** : tout est « Mes agendas » et modifiable, comme avant.
    **Fait quand** : dans GFS, un agenda donné en lecture est grisé avec sa phrase, un agenda d'un Espace est sous son Espace, et rien ne change sans GFS.

28. Ouvrir « Nouvel annuaire » quand le document n'a aucun annuaire, plutôt que renvoyer la personne à l'explorateur (décision du porteur du 03/12, « Ouvrir la création » ; contrats 5.4, point 19 ; faits vérifiés 233).
    **Facultatif, pour une app qui pose une colonne Référence vers l'annuaire** (`actions.personnes.reference`, la carte « Personne » de Calendrier+). Quand `annuaires` (point 17) rend une liste vide, propose « Créer un annuaire » et,
    au clic, demande à GFS l'appel `creerAnnuaire` (sans argument ; **kit 0.47.0** : `GfsLink.createDirectory()`, que GFS a posé lui-même : l'app n'écrit pas de correctif du kit pour cela) : sa fenêtre « Nouvel annuaire » s'ouvre par-dessus ton app, la personne règle et accepte la table
    `GFS_Directories`, et GFS répond `{ cree: true }` ou `{ cree: false, raison }` (`acces`, `existe`, `ecriture`, `annule`, `inconnue`). **Redemande `annuaires` après un `cree: true`** (GFS ne dit rien de l'annuaire créé) ; sur
    `existe`, relis aussi `annuaires` ; sur `annule`, ne dis rien de plus qu'avant ; sur `ecriture` ou `acces`, dis-le comme tu le fais déjà. Tu n'écris rien à la place de GFS : ni la table `GFS_Directories` ni une ligne d'annuaire.
    **Seule, sans GFS** (ou un GFS d'avant : `GFS_INCONNU`) : le chemin d'aujourd'hui, sans bouton. **Fait quand** : dans GFS, sans annuaire, le clic ouvre la fenêtre par-dessus l'app, « Annuler » ne change rien, « Créer la table » fait naître l'annuaire et ta carte le propose aussitôt.

29. Demander un fichier à une autre app, ou en fabriquer un pour elle, sans l'ouvrir (décision du porteur du 04/12, « Tout, clic compris » ; contrats 2.7, point 9, et 5.4, point 20).
    **Pour demander** (Calendrier+ : l'image, le PDF, le programme d'un agenda) : déclare `actions.fabriquer: [{ "app": "publipostage", "formats": ["png", "pdf"] }]` ; au clic, appelle
    `GfsLink.fabriquer({ app, modele, format, table, lignes, periode?, nom? })` (kit 0.45.0). `lignes` ne porte que des numéros de ligne : **tu ne passes aucune donnée**, l'app qui fabrique
    les lit elle-même dans Grist. Tu reçois `{ fichier, nom, type, modele? }` : télécharge le `File`, ou donne-le à `ranger` pour un PDF, et offre « Modifier le modèle » par `openFile`
    avec `modele`. Une erreur a son code (`GFS_REFUSE`, `GFS_INTROUVABLE`, `GFS_ANNULE`, `GFS_ECHEC`, ou celui de l'app qui fabrique) : dis-la avec son texte. **Seule, sans GFS** (ou un GFS d'avant :
    `GFS_INCONNU`) : le bouton reste grisé, avec la phrase commune (section 5).
    **Pour fabriquer** (Publipostage+) : déclare `actions.fabrique: { "formats": ["png", "pdf"] }`, les tables qu'on te demande de lire dans `permissions.lit` (GFS les déclare, contrats 3.2,
    point 2), et inscris-toi par `GfsLink.onFabriquer(fn)`. Tu tournes **cachée, sans que la personne te voie** : ni fenêtre, ni focus, ni message ; le seul appel à GFS qui te reste est
    `contexte` et `stockage` ; tes lectures et écritures de Grist passent par le courtier comme d'habitude, et une table à créer est une question de GFS, pas la tienne. `fn(demande)` rend
    `{ fichier, nom?, modele? }` : un vrai `File` du format demandé (un PNG commence par son en-tête, un PDF par `%PDF-`), de 50 Mo au plus, en 120 s au plus ; une erreur porte son code et sa
    phrase (`GFS_INTROUVABLE` : le modèle n'existe pas). Le modèle que la personne a modifié passe avant celui de ton catalogue ; **`modele` dit lequel de tes fichiers a servi**.
    **Fait quand** : dans GFS, le bouton de l'app qui demande se dégrise, un clic rend le fichier sans qu'aucune autre app s'ouvre, et rien ne change sans GFS.

30. Poser une colonne Référence vers les lieux du document, plutôt qu'un texte de lieu retapé (décision du porteur du 04/12, « Tout, avec libre / occupée » ; contrats 5.4, point 21, 2.7, point 10, et 11.22 ; kit 0.46.0).
    **Facultatif.** Si ton app a un champ « lieu » qui a du sens comme lien (le lieu d'un événement, la salle d'une réunion), déclare `actions.lieux.reference: true` (sans rapport avec `actions.personnes.reference` :
    les personnes et les lieux se déclarent chacun). Alors : (a) `GfsLink.places()` te dit quelles tables de lieux la personne lit et que tu lis, `[{ nom, table, colonneNom, colonneUsage, colonneCapacite }]` (la
    valeur `Meeting` de la colonne d'usage désigne une salle de réunion : filtre dessus si tu ne veux proposer que les salles ; une colonne que la table n'a pas vaut `null`) ; (b) pose la colonne en deux temps,
    comme pour une personne : `AddColumn` d'un `Ref:<table>` (ou `RefList:<table>`) avec `visibleCol` (la colonne du nom), lis le numéro que Grist rend, puis `SetDisplayFormula` avec `$<ta colonne>.<colonneNom>`,
    **la seule forme que le courtier laisse passer sans la capacité `formules`** ; (c) écris le numéro de la ligne du lieu dans ta Référence, jamais son nom. **Sans table de lieux** : `places()` rend `[]` :
    grise ton attribut « Lieu » avec la raison, jamais masqué (GFS ne crée pas de table de lieux pour toi). **Seule, sans GFS** : `places()` rejette (`GFS_INCONNU` chez un GFS d'avant, « GFS absent » seule) ; garde
    ton lieu en texte. **Fait quand** : dans GFS, la colonne se pose sur la table des lieux, Grist y montre le nom de la salle choisie, et rien ne change pour une app qui ne le déclare pas.
    **Si ton app a des événements avec un début et une fin** (Calendar+ : la table `Calendrier_Events`), GFS en tire « libre » ou « occupée jusqu'à 15 h » pour chaque salle de réunion de l'annuaire des lieux (contrats 11.23), **sans rien que tu déclares** : il reconnaît ta table à ses colonnes `Start` et `End` **avec heure** (`DateTime`) et à la colonne qui vise les lieux, et lit `Repeat` et `RepeatUntil` pour les répétitions. Ne renomme pas ces colonnes sans le dire à GFS (la salle serait dite « libre » à tort) ; GFS déplie tes séries avec la règle de répétition du kit (kit 0.48.0 : une salle prise par une série est « occupée » à chaque passage ; seule une règle qu'il ne lit pas reste « À vérifier »), n'écrit rien dans ton agenda et ne pose aucune colonne. Pour que « libre » vaille pour tout le monde, c'est un **agenda commun des salles**, partagé comme un fichier (contrats 11.19), qui porte les réservations.
    **Si ton app sait préparer un événement dans une salle, à une heure** (Calendar+), tu peux recevoir « Réserver » (décision du porteur du 09/12 ; contrats 5.4, point 22, 11.23, point 12) : déclare `actions.lieux.reserver: { "fr": "agenda de la salle", "en": "room calendar" }` (où tu poses la réservation) **et** `ouverture.reservation: true` (tu sais la recevoir). Tu la lis avec le kit 0.48.0 : `GfsLink.opening()` (ou `onOpen`) rend `raison: 'reservation'` et `reservation: { lieu: { nom, table, ligne }, debut, fin }` ; `debut` et `fin` sont des instants en secondes UTC (comme tes cellules `Start` et `End`), `lieu.table` et `lieu.ligne` de quoi poser ta Référence « Lieu » avec le numéro de la ligne (jamais le nom). **Prépare l'événement, ne l'écris pas** : la personne le confirme dans ton écran, et c'est toi qui l'écris par ton courtier. Sans la déclaration, GFS grise ta ligne du menu « pas encore ». GFS a déjà vérifié que la salle est libre au créneau (d'après les événements qu'il lit) mais **revérifie à l'écriture** : quelqu'un a pu la prendre entre-temps.

### 1.3 Licence : GPL 3.0 dans tous les dépôts (décision du porteur, 21/10)

1. **Le texte officiel de la GNU General Public License version 3** est le fichier `LICENSE`, à la racine du dépôt : 674
   lignes, à reprendre octet pour octet de celui du dépôt de GFS. Aucun autre texte de licence ne couvre le code propre de
   l'app.
2. **Chaque `package.json`** dit `"license": "GPL-3.0-only"` ; le README, les docs et un panneau « Crédits » éventuel disent
   « GPL 3.0 ».
3. **Le code d'un tiers** gardé dans le dépôt (un QR code, une bibliothèque copiée) garde sa licence et son avis d'origine,
   à côté du fichier. Elle doit être compatible avec la GPL 3.0 (MIT, BSD et Apache 2.0 le sont) : lire la licence avant
   d'ajouter du code tiers.
4. **Aucun en-tête de licence** n'est demandé dans chaque fichier.

### 1.3 bis Marque blanche : `?marque=0` (décidé par le porteur le 04/12)

Le porteur peut poser GFS, ou une app seule, sans logo ni mention de Grist Factory : il ajoute `marque=0` à l'adresse du widget (le champ « Widget URL » du panneau de droite de Grist). Sa
décision : « **tout disparaît, sauf la licence, rien n'est mis à la place** ». GFS ne peut pas le faire dans ton cadre isolé : il te donne `marque=0` dans l'adresse (contrats 1.3, point 3) et **c'est à toi de l'appliquer**.

1. **Kit 0.43.0 ou après.** Appelle `Marque.start()` (`kit/js/marque.js`) **une fois**, au démarrage, avant d'afficher ; elle lit l'adresse (jamais un message de GFS), pose `data-marque="blanche"` sur `<html>`,
   retire les éléments qui portent `data-sans-marque` et le suffixe « · Grist Factory » du titre de l'onglet. `Marque.on` donne la même réponse pour ce que tu dessines plus tard par script.
2. **Marque `data-sans-marque`** : le logo (rond de la barre), l'icône d'onglet (`<link rel="icon">`), une ligne de Crédits écrite dans la page. **Ce qui est dessiné par script** (Crédits, nom du thème) :
   regarde `Marque.on` et n'écris rien.
3. **Crédits** : sans l'auteur, le site ni la bio ; **la ligne de licence (« GNU GPL v3.0 » et son lien) reste, jamais marquée.** Un panneau qui ne garde que la licence garde son titre et sa version.
4. **Le thème nommé « Grist Factory »** (Publipostage+, Grist-BI) : son nom disparaît avec le paramètre (ton nom d'usage, sans la marque : « Par défaut » ; le réglage enregistré garde son identifiant, jamais son nom).
5. **Les fichiers exportés ne sont pas signés « Grist Factory »** (auteur d'un `.xlsx`, générateur d'un `.ods` ou `.odp`, `PRODID` d'un `.ics`) : un champ vide ou le nom de ton app seul. **Ne change jamais un identifiant** (le domaine des `UID` d'un `.ics` reste).
6. **Sans le paramètre, rien ne change** : le même écran, le même fichier qu'avant. Une app que le porteur n'a pas mise à jour garde son logo, et GFS ne peut pas l'en empêcher.
7. **Le nom de la suite est à un seul endroit : `kit/js/noms.js`** (kit 0.44.0, décidé le 04/12 : « GFS sera peut-être renommé »). **Aucune de tes phrases n'écrit « GFS » ni « Grist Factory Suite »** : elle écrit
   `{nom.gfs}` (« GFS »), `{nom.suite}` (« Grist Factory Suite »), et seulement sur une ligne que `Marque.on` retire `{nom.marque}` (« Grist Factory ») ou `{nom.site}` (« grist-factory.fr »). `I18n.t` du kit les met (les
   noms d'abord, sur le modèle ; puis tes variables) ; une app qui a son propre moteur appelle `Noms.fill(texte, langue)`. **Avec `marque=0`**, `{nom.gfs}` et `{nom.suite}` disent « Explorateur+ » (« Explorer+ » en anglais :
   l'explorateur et la gestion des apps) et « de {nom.gfs} » devient « d’Explorateur+ » tout seul : écris donc des phrases où le nom est un sujet ou suit « de », « par », « chez », « dans », jamais derrière un article
   (« le {nom.gfs} »). Les identifiants restent écrits tels quels : tables `GFS_*`, `gfs.json`, paramètre `gfs=`, clés `gfs.` des réglages, codes `GFS_*`.
8. **Fait quand** : ton app, ouverte avec `marque=0` (seule, puis dans GFS), n'a plus de logo, plus d'auteur ni de site, plus de « Grist Factory » à l'écran, dans l'onglet ni dans un fichier exporté, et garde sa ligne de licence ;
   sans le paramètre, elle est comme avant. Mesure dans un vrai Grist, en français et en anglais, en clair et en sombre.

### 1.4 Règles de sécurité de la suite (décidé le 18/11)

Le porteur, 18/11 : des règles de sécurité dans le cahier des charges de toutes les apps, « présentes et surtout à venir » ; le tableau de bord de la fenêtre « Dépendances » les contrôle (cahier 3.2.1 et 3.2.2).
**S1 à S7 sont exigées** : une app nouvelle les tient dès sa première référence dans GFS ; une app déjà dans la suite dit, dans une section « Sécurité » de son `GFS-ETAT.md`, où elle en est. **S8 et S9 sont attendues.**
GFS ne bloque rien : il montre l'écart.

1. **S1 · Une politique de sécurité dans la page**, en balise `<meta http-equiv="Content-Security-Policy">` (GitHub Pages ne sert aucun en-tête), dès la première version publiée.
2. **S2 · Aucune directive de récupération ouverte.** Pars de `default-src 'none'` et rouvre seulement ce que ton app utilise. Ajoute `object-src 'none'`, `base-uri 'none'` et `form-action 'none'`.
3. **S3 · Appels sortants fermés.** `connect-src`, `img-src`, `font-src`, `media-src`, `frame-src` et `worker-src` n'ouvrent que `'self'` et des adresses exactes (jamais `*`, `https:` ni `http:`). Chaque adresse ouverte est
   dite avec sa raison dans une section « Adresses que l'app appelle » de ton `GFS-ETAT.md`, **et nommée par une ligne de la liste du kit** (`kit/js/adresses.js`, kit 0.55.0 : une ligne `{ id, hotes, besoin, pour }`, ton app dans `pour`) : GFS en tire la fenêtre « Adresses à autoriser » que le service informatique d'un client copie, et un essai de GFS refuse une adresse que la liste ne connaît pas. **C'est la règle qui compte contre une bibliothèque piratée** : une bibliothèque qui ne peut rien appeler d'autre ne peut pas envoyer tes
   données ailleurs, quel que soit son code. **Une exception, dite** : une app qui appelle le serveur Grist de la personne avec un jeton d'accès (lire une pièce jointe, une table par l'API) ne peut pas nommer cet hôte d'avance (chaque
   personne a le sien). Elle ouvre alors `connect-src https:` (et `img-src https:` si elle montre ces images) **et rien d'autre en `https:`**, et écrit dans « Adresses que l'app appelle » la ligne
   `serveur Grist de la personne · connect · <ce qu'elle lit> · oui, après un geste`. GFS note « à noter » au lieu de « non tenue », et la fenêtre dit que toute adresse https est alors joignable : c'est la limite de cette règle, tant que
   GFS ne lit pas lui-même ces pièces jointes à la place des apps (proposition à part).
4. **S4 · Scripts nommés.** `script-src` ne garde que `'self'`, le script d'API de Grist par son adresse entière avec `'unsafe-eval'` (règle 11) et les adresses exactes et versionnées des bibliothèques. Jamais `'unsafe-inline'`,
   `*`, `https:`, `data:` ni `blob:` pour un script ; un script en ligne se garde par son empreinte (`'sha256-…'`). `'wasm-unsafe-eval'` et `worker-src blob:` seulement si une bibliothèque l'exige (DuckDB-WASM), et dis laquelle
   dans ton `GFS-ETAT.md`. `style-src 'unsafe-inline'` est toléré tant que S3 est tenue : GFS le note, sans le compter contre toi.
5. **S5 · Chaque bibliothèque chargée de l'extérieur est déclarée** (point 24 de la section 1.2), à une version exacte, avec son `integrity` et `crossorigin="anonymous"`. **Le CDN de la suite est jsDelivr**
   (`https://cdn.jsdelivr.net/npm/<paquet>@<version exacte>/<fichier>`, décidé le 25/11 ; l'empreinte se prend sur l'archive npm, que l'outil du kit fait avec `{ paquet, fichier }` : faits vérifiés 163 et 167). Une autre adresse
   ne sert qu'une bibliothèque que jsDelivr n'a pas : dis laquelle et pourquoi dans ton `GFS-ETAT.md`. Un fichier qu'un service fabrique à la demande (esm.sh, le `+esm` de jsDelivr, une variante `.min.js` minifiée par le CDN)
   n'a pas les octets de npm : aucune empreinte ne le contrôle, il se garde en copie dans ton dépôt (TipTap de Publipostage+ : en attente du choix du porteur, cahier section 12, question 2). Chaque adresse que ta page contacte doit retrouver sa ligne déclarée.
6. **S6 · Rien ne quitte le document sans un geste de la personne** : aucune donnée du document ni de la personne n'est envoyée à un service tiers, ni mesure d'audience, ni journal d'erreurs envoyé ; aucun secret (clé, jeton)
   dans le dépôt. Une fonction qui envoie quelque chose le dit à la personne avant (comme la publication d'un formulaire, règle 14). GFS ne peut pas le vérifier : tu le déclares, et il montre ce que ta politique permettrait d'atteindre.
7. **S7 · Dépendances suivies** : Dependabot (ou un outil équivalent) actif sur le dépôt, `.github/dependabot.yml` à la racine ; une montée de version se dit dans « Changements qui touchent GFS » de ton `GFS-ETAT.md` ;
   une version qui a un avis de sécurité publié se monte avant le reste (cahier 3.2, « Montée de version »).
8. **S8 · Relayer les appels bloqués** (attendue) : ton app dit à GFS, par le kit, quand sa politique bloque un appel, et GFS l'affiche (contrats 5.4, point 14). Avec le kit 0.25.0 ou après, **une ligne en tête
   du module d'entrée** : `import './kit/js/violations-start.js';` (elle démarre le relais avant que les autres modules s'évaluent : une violation d'avant n'est pas vue) ; ou `Violations.start()` de
   `js/violations.js`. Une app qui a son propre lien avec GFS (Publipostage+) prend `createViolations({ link })` de `js/violations-pose.js`, où `link` sait `hosted` et `tell(nom, args)`. Seul le **nom
   d'hôte** part, jamais le chemin ni les paramètres. Ce relais **informe, il ne protège pas** : un code compromis peut le taire, et un appel que ta politique permet ne lève aucun événement.
9. **S9 · `SECURITY.md`** (attendue) à la racine du dépôt : où signaler une faille, en privé (une adresse ou le signalement privé de GitHub).

**Gabarit de politique** (à partir de lui, rouvre ce qui manque, avec sa raison) :

```html
<meta http-equiv="Content-Security-Policy" content="default-src 'none'; script-src 'self' 'unsafe-eval' https://docs.getgrist.com/grist-plugin-api.js;
  style-src 'self'; img-src 'self' data:; font-src 'self'; connect-src 'self'; frame-src 'none'; worker-src 'none'; object-src 'none'; base-uri 'none'; form-action 'none'">
```

**Avec `style-src 'self'` seul (sans `'unsafe-inline'`)** : le script d'API de Grist pose les couleurs du thème de Grist dans une balise `<style id="grist-theme">` qu'il crée lui-même ; ta politique la refuse, et la console (puis le
relais S8 : une phrase de GFS à chaque ouverture de l'app) le dit. **Ne l'assouplis pas, et n'attends pas que GFS taise la phrase** (décision du porteur du 03/12 : « il faut résoudre le problème à la source »). Pose dans ton
`<head>` (le script cherche dans `document.head`), avant la balise du script de Grist, un élément inerte de ce nom : `<template id="grist-theme"></template>`. Le script cherche `#grist-theme` avant d'en créer une, y écrit sans effet (un `<template>` n'applique aucun
style) et rien n'est refusé ; les attributs `data-grist-appearance` et `data-grist-theme` et la propriété `color-scheme` sont posés comme avant (le sombre du kit les lit), et tes couleurs viennent de ton thème ou de
l'ambiance de GFS, jamais de ces variables. Automation+ le fait déjà (0.15.6, test `E2E-45`) ; mesuré avec Calendrier+ dans GFS : faits vérifiés 234.

**Dans ton `GFS-ETAT.md`**, deux sections (GFS les lit au contrôle et les montre à côté de ce qu'il vérifie) :

```markdown
## Adresses que l'app appelle
- <adresse https exacte> · <connect | img | font | media | frame | worker> · <ce qu'elle sert à faire, une phrase> · <envoie des données de la personne : non | oui, après un geste>
## Sécurité
- S1 · <tenue | en cours, prévue le JJ/MM | non tenue, pourquoi> · <une phrase si utile>
… (une ligne par règle, de S1 à S9)
```

« aucune » dans « Adresses que l'app appelle » si ta politique n'ouvre que `'self'`. Ce que dit ta section « Sécurité » s'affiche comme « L'app dit : … » ; ce que GFS lit dans ta page s'affiche comme « Vérifié par GFS », avec la date
du contrôle ; quand les deux se contredisent, la fenêtre le montre. **Fait quand** : S1 à S7 sont tenues et vérifiées par GFS, ou ta section « Sécurité » dit pour chacune quand elle le sera.

---

## 2. Publipostage+

Relevé sur `main` 92ecd58 (14/10/2026). Le dépôt avance vite : relire les numéros de ligne sur `origin/main` avant de s'en
servir.

### 2.1 Déjà conforme

- Modèles et données dans des tables préfixées `Publipostage_` (`Modeles`, `Commentaires`, `LiensTables`, `Abreviations`,
  `PreferencesModeles`, `FormatsPage`, `UserProbe`).
- Réglages de la vue d'un clic seulement : `modeleDeLaVue`, `modeleSelonLigne`, `droitsAcces`, `dateDernierExport`, avec le
  rappel « Enregistrer » (`js/save-reminder.js`), faux dans GFS depuis le 03/11 : à taire quand GFS dit `enregistres: true` (règle 16 de 1.2).
- Tables créées avec l'accord de la personne (`js/table-consent.js`).
- Stockage du navigateur (`pp_*`) toujours dans des `try/catch` : l'app marche sans.
- Téléchargements par un `<a download>` (`js/export-common.js`, `downloadBlob`, ligne 92). Sous Firefox, cela demande `blob:` dans le
  `frame-src` de GFS : c'est fait (faits vérifiés 11), l'app n'a rien à changer.
- Moteurs d'export chargés au premier usage (`<script type="text/x-lazy-engine">` dans `index.html`,
  `ExportEngines.ensure`) : c'est déjà le patron des extensions.
- Charte : Publipostage+ en est la source.
- Une seule écriture dans une table interne : `_grist_Tables_column` (`js/template-pack.js`, ligne 255, colonne affichée
  d'une Référence créée par la galerie). Elle sera déclarée dans le manifeste.

### 2.2 À faire dès maintenant

**La garde « type inconnu », avant tout nouveau type de modèle.** Aujourd'hui, un modèle dont `TypeModele` vaut une valeur
que l'app ne connaît pas (« presentation », par exemple) s'ouvre comme un document (`js/main.js`, `typeModeleOf`,
ligne 330 ; seul `macro` a sa branche, ligne 270) et peut devenir le modèle de départ (`js/templates.js`,
`canBeDocumentDefault`, ligne 451, n'exclut que `email` et `macro`). S'il est réenregistré, il est abîmé. La garde :

- un type inconnu n'est jamais chargé dans l'éditeur, jamais enregistré, jamais proposé comme ★ ;
- il est listé grisé dans le sélecteur et dans « Organiser », avec deux textes possibles : « Demande l'extension
  {nom} (Grist Factory Suite) » pour un type que le socle connaît mais dont l'extension manque (`{nom}` est le nom lisible de
  l'extension, celui de son manifeste, dans la langue de l'interface), « Créé avec une version plus récente de Publipostage+ »
  pour un type que le socle ne connaît pas ;
- son test échoue sur le code d'aujourd'hui : un modèle `TypeModele = 'presentation'` n'est ni ouvert, ni réenregistré, ni
  proposé comme ★.

**Les règles de la section 1.1, au fil des lots**, en particulier :

- aucune définition nouvelle dans les réglages de la vue ; une clé nouvelle prend le préfixe `pp_`, celui des clés du
  navigateur (défaut pris ici, à changer si le porteur préfère un autre préfixe) ;
- une bibliothèque nouvelle dont l'app a besoin pour marcher seule s'inscrit, comme aujourd'hui, dans l'import map, dans la
  CSP et dans `dev-tests/.offline-cache/package.json` (jusqu'à l'adoption de la liste unique, consigne 063 : ensuite, dans
  `package.json` seul) ; celle d'une extension ne s'y inscrit pas, GFS la porte (règle 9) ;
- aucune lecture nouvelle de `document.referrer` ;
- les fonctions lourdes à venir (diapositives, temps réel, formats Office) naissent en extensions, et le graphique en est le
  pilote : sa consigne est posée (`consignes/publipostage/`), Plotly quitte alors la liste et l'import map de l'app ; la CSP de
  sa page garde l'adresse du mode CDN.

### 2.3 Quand GFS arrive

- **Kit** : Publipostage+ est la source du kit ; elle devient ensuite cliente de son propre code extrait, en rejouant ses
  tests à chaque remplacement (non-régression stricte).
- **Liste unique** : `package.json` à la racine, tiré de `dev-tests/.offline-cache/package.json` (41 paquets que la page
  charge et 4 que seuls les essais lisent ; Plotly et ECharts sont à la liste de GFS avec le graphique) ; l'outil du kit
  régénère l'import map et la CSP d'`index.html`, les empreintes et le miroir des tests. **Rejoué par GFS sur une copie du
  dépôt à `ac9b86d` (faits vérifiés 80), consigne 063.**
- **Où est Grist** : `fixBaseUrl` (`js/grist-api.js`, lignes 930 à 944) lit `document.referrer` pour corriger une instance
  auto-hébergée mal réglée. Dans GFS, le référent est l'adresse de GFS : la fonction passe par le kit.
- **Stockage** : les clés `pp_*` (liste `STORED` de `outils/depot-propre/controles.mjs`) passent par le stockage du kit.
- **Langue** : `initialLang()` lit `contexte.langue` dans GFS (avant `pp_lang` et la langue du navigateur), le gestionnaire
  de messages de `GfsLink` écoute l'événement `langue`, et son choix de langue (Réglages) est grisé dans GFS (consigne 019).
- **Manifeste** : `gfs.json`, d'après l'exemple du cahier (5.1).
- **Importer** : ses six imports (Excel, Markdown, PowerPoint, Word, HTML, OpenDocument) sont déclarés dans `actions.importer` ; le fichier que GFS
  lui donne prend le chemin de son menu « + » (`onImportXlsx`, `onImportMd`, `onImportPptx`, `onImportDocx`, `onImportHtml` et `onImportOdf` de
  `js/main-import.js`), consigne 035 et règle 12 de 1.2. `opendocument` compte pour un seul : trois genres de fichier, neuf terminaisons.
- **Extensions** : le graphique dans `extensions/graphique/` (pilote), puis diapositives, temps réel, formats Office. Leur
  code reste dans l'app ; leur bibliothèque est à GFS : l'entrée du manifeste dit l'identifiant et la version exacte qu'elles
  exigent, rien de plus (contrats 2.6).
- **Publication** : l'outil d'envoi (`outils/depot-propre/`) publie `gfs.json`, `extensions/` et la référence au kit ; la
  carte du code gagne une ligne par extension.

### 2.4 À ne pas faire

- Pas de deuxième page d'entrée dans le dépôt public : l'outil d'audit additionnerait les deux ; la version vendorisée se
  livre à part.
- Pas « tout vendoriser » ; pas de lien CDN non figé.
- Pas de bouton de plus dans la barre d'outils (gelée) : l'explorateur s'ouvre par « Organiser ».
- Pas de calcul dans le widget (pas de calcul permanent dans un affichage ; la console Python de GFS, qui n'écrit qu'au clic de la personne, n'est pas une app et ne change rien pour les apps).
- Pas d'écriture de réglage sans geste de la personne : seule, l'app ferait afficher « Enregistrer » à Grist pour rien ; dans GFS,
  la vue changerait sans que la personne l'ait voulu.

---

## 3. Les autres apps

| App | Ce qui manque pour GFS (relevé le 14/10) | Premier pas |
|---|---|---|
| Form+ (`FormPlus`, `952fe4c`) | Définition entière dans les réglages de la vue, écrite par `grist.setOptions` ; écrit trois tables internes (relevé corrigé le 21/10 à `2c0ee50`, d'après la page d'état de l'app) : `_grist_Views_section` (`shareOptions` et `options` : `poc/js/grist-meta.js`, lignes 114, 216, 295 et 315 ; la colonne `options` ne se déclare jamais, contrats 3.3, point 6), `_grist_Views_section_field` (ajouts, retraits et `widgetOptions` : `poc/js/grist-meta.js`, lignes 85 à 209 ; `poc/js/config-editor.js`, lignes 1066 et 1113) et `_grist_Tables_column` (`visibleCol` : `poc/js/grist-meta.js`, lignes 132 et 157) ; crée des sections (`CreateViewSection`, `poc/js/grist-meta.js`, ligne 70) ; `document.referrer` lu dans `poc/js/links.js` (lignes 79 et 89), `poc/js/plugin-loader.js` (ligne 19 : l'origine d'où charger l'API des widgets) et `poc/js/diag.js` (ligne 12) ; le kit est appliqué depuis `952fe4c` (consigne 005 : sous-module `kit/` à `54c48f3`, jetons, fenêtres, thème et traduction française et anglaise du kit, plus de `prompt` ni de `confirm` ; deux ombres `rgba` restent en dur, `poc/css/widget.css` lignes 80 et 229) ; pas de CSP ; une face publique hors de Grist (`poc/public-form.html`) ; une dépendance externe, Leaflet (le type « Lieu sur carte »), que l'app seule charge depuis un CDN quand la page hôte l'active (`window.FORMPLUS_ENABLE_MAP`, `poc/js/kinds.js`) | Définition dans une table préfixée (`FormPlus_Formulaires`, consigne 007 du 21/10, faite à `038dd1b`, que GFS référence ; un formulaire ne s'y enregistre pas encore, avec ou sans GFS : consigne 008) ; écriture `_grist_*` déclarée et justifiée, ou retirée ; contexte par le kit ; CSP du kit ; Leaflet demandé à GFS (extension, règle 9) |
| Automation+ (`GRIST_automation`, `6eb0165`) | Graphe gardé dans les réglages de la vue (`grist.setOption('workflow', …)`, `js/main.js`) et, depuis `5a166f4` (21/10), dans une table du document créée avec l'accord de la personne : une seule, `Automation` (workflows, journal et verrou d'exécution entre onglets, `js/store.js`), sans le « _ » que le contrat demande à la fin du préfixe (`Automation_`, contrats 2.3) ; une colonne `Auteur` à formule déclenchée (`user.Email`, à la création de la ligne ; repli sans formule si Grist la refuse), dont la capacité `formules` est déclarée par GFS depuis le 09/11 (contrats 3.4, point 2 ; une table créée avant garde sa colonne sans formule) ; lit la ligne sélectionnée (`grist.onRecord` avec `includeColumns: 'all'`, niveau `full`, contrats 4.3) ; fenêtres, traduction, thème et jetons refaits ; ne tourne que vue ouverte ; une CSP (le script de l'API des widgets de `docs.getgrist.com` seul, et `'unsafe-eval'` à cause de lui : `SECURITY.md`) ; écarts à la 1.1 relevés par l'app (consigne 001, `e356021`) : restent la règle 2 (le graphe aussi dans les réglages de la vue, clé `workflow` sans préfixe) et le logo (règle 12) ; corrigés à `6eb0165` : la règle 3 (un graphe illisible n'est plus réécrit : « Workflow conservé tel quel »), la règle 4 (l'identifiant réel est relu après `AddTable`, plus d'écriture dans une colonne absente) et le reste de la 12 (jetons `--z-*`, plus de vert hors de la palette) ; relevé corrigé le 21/10 à `6eb0165`, d'après la page d'état de l'app | Client du kit après Form+ et Publipostage+ (cahier 4.5) ; nommer la table avec le préfixe (`Automation_…`) ; graphe seulement dans la table ; section à part dans GFS (cahier, question 4) |
| Grist-BI (`Grist-BI`, `23647eb`) | Toutes ses bibliothèques vendorisées dans `js/vendor/` (ECharts, DuckDB-WASM de 34 Mo, Arrow, xlsx), pdfmake et PptxGenJS sur cdnjs ; pas de CSP ; son propre accès à Grist ; tables `BI_Dashboard_Config` et `BI_Dashboard_Comments` (les commentaires, depuis le 30/09 : sa page d'état du 22/10 relève l'omission de cette seconde dans ce guide) ; depuis `6a12db9` (21/10) l'app ne crée plus de table de test de charge (`BI_StressTest`) et se connecte à la première table existante ; depuis le 21/10, une table-sonde `BI_Dashboard_UserProbe` (une colonne à formule `user.Email`, pour proposer l'auteur d'un commentaire) créée au démarrage sans demander à la personne (`js/grist-api.js`, `getCurrentUserEmail` : règle 4 ; la formule demandera la capacité `formules`, contrats 3.4) ; lit `_grist_Tables` et `_grist_Tables_column` ; au catalogue de GFS depuis le 04/11 (type « Rapport BI ») : **elle ne démarre pas dans le sous-cadre isolé**, quatre lectures de `localStorage` sont hors d'un `try` (règle 6 ; faits vérifiés 36) | Liste unique, mode CDN par défaut (DuckDB-WASM depuis un CDN : à essayer) ; CSP du kit ; action « insérer » (le rendu portable d'une tuile) ; demander l'accord avant ses trois tables (sa page d'état du 22/10 relève l'écart à la règle 4 pour chacune), ou remplacer la table-sonde par une ligne réservée ; consigne 007 (04/11) : le stockage gardé, un rapport = une ligne nommée de `BI_Dashboard_Config` (`Nom`, `TypeRapport`, `DateModif`, `ModifiePar`), le lien du kit pour l'ouverture |
| Slides+ (`SlidesPlus`, 747a700) | Pas une app de GFS : les diapositives deviennent une extension de Publipostage+ ; son dossier `shared/` est fait de copies adaptées de Publipostage+ | Ne plus l'enrichir ; le garder comme référence |
| Tuesday (`grist-wisget-tuesday`, `99b80e2` ; « Thusday » dans les anciens documents) | Née le 02/11 sur le kit 0.2.0 : `gfs.json` à la racine (valide), `.nojekyll`, GPL 3.0, tables `Tuesday_…`, la barre de GFS déjà lue par une gouttière. Ses liens vers les fichiers d'autres apps passent par `GfsLink.choose` et `GfsLink.openFile` du kit 0.3.0 (contrats 5.4, point 7, construits le 03/11) | Les consignes 001 à 005 (`consignes/tuesday/`) |
| Dashboard | N'existe pas | Naître sur le kit, avec `gfs.json`, une liste unique et la charte dès le premier commit |

---

## 4. Tests du contrat (dans chaque app)

- **Inconnu** : un fichier d'un type inconnu n'est ni ouvert, ni réenregistré, ni proposé par défaut ; un contenu qui porte
  un nœud d'une extension absente se réenregistre à l'identique.
- **Données** : aucune écriture d'une colonne absente (rejoué avec une table à qui il manque une colonne).
- **Réglages** : l'app n'écrit que les clés de son manifeste, et jamais sans un geste.
- **Stockage** : l'app démarre et marche quand `localStorage` lève une erreur.
- **Bibliothèques d'extension** : ni la liste ni l'import map de l'app ne nomment la bibliothèque d'une de ses extensions, et
  la CSP de sa page ne la nomme que par l'adresse du catalogue de GFS (garde de code, comme `codeHygiene`).
- **Contexte et messages** : aucune lecture de `document.referrer` hors de la fonction prévue, aucun `window.onmessage =`
  (gardes de code, comme le groupe `codeHygiene` de Publipostage+).
- **Aller-retour** : seule, puis GFS, puis seule, sans perte, dans un vrai Grist (dès que GFS v0 existe).

---

## 5. Texte du grisé (proposition)

Dans l'app seule, un clic sur une fonction grisée ouvre cette fenêtre (base commune des fenêtres, largeur 400) :

> **Cette fonction demande Grist Factory Suite**
>
> « {fonction} » fait partie de l'extension « {extension} », disponible quand {app} tourne dans Grist Factory Suite.
>
> Pour l'ajouter sans rien perdre : dans le panneau de droite de Grist, remplacez l'adresse du widget par celle de Grist
> Factory Suite : {adresse} (« Copier »). Ne passez pas par la galerie des widgets : elle effacerait les réglages de cette
> vue.
>
> Vos modèles et vos réglages restent tels quels, et vous pourrez revenir à l'adresse de {app} à tout moment.
>
> [Fermer]

> **This feature needs Grist Factory Suite**
>
> "{feature}" is part of the "{extension}" extension, available when {app} runs inside Grist Factory Suite.
>
> To add it without losing anything: in Grist's right panel, replace the widget's address with the Grist Factory Suite
> address: {address} ("Copy"). Do not use the widget gallery: it would erase this view's settings.
>
> Your templates and settings stay as they are, and you can switch back to the {app} address at any time.
>
> [Close]

Les mots exacts du panneau de Grist (nom du champ de l'adresse, en français et en anglais) sont à relever dans un vrai Grist
avant d'écrire le texte définitif.

`{adresse}` (`{address}`) est l'adresse publique du widget de GFS, que GFS donne à chaque app par une consigne quand le porteur l'a choisie
(elle change avec le dépôt public : une app ne la copie pas dans son code, ni dans un réglage). **Tant que GFS ne la donne pas, la fenêtre se
passe d'adresse** : « …remplacez l'adresse du widget par celle de Grist Factory Suite » est une phrase complète, sans le bout « : {adresse}
(« Copier ») » (Grist-BI, 18/11, consigne 022 de GFS).
