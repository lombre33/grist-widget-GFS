# Grist Factory Suite (GFS) : cahier des charges

Version 1 du 14 octobre 2026. Rien n'est codé : ce document fixe ce que GFS doit faire, ce qui est déjà décidé,
l'architecture retenue et l'ordre de réalisation. Il remplace, pour lancer le chantier, la lecture des études du 12 et
du 14 octobre (rangées dans `contexte/`, qui gardent le détail et les preuves).

Il sert à deux équipes :

- **le projet qui code GFS** : dépôt de GFS, kit commun, courtier, explorateur ;
- **le projet de chaque app** (Publipostage+ d'abord), qui suit le guide des apps (`guide-des-apps.md`) pour pouvoir
  tourner dans GFS sans rien perdre seule.

« Le porteur » désigne le porteur du projet Grist Factory : c'est lui qui décide.

## En bref

1. **GFS est un widget Grist « chef d'orchestre ».** Il installe des apps Grist Factory, en fait tourner une à la fois dans
   son cadre et permet de passer de l'une à l'autre par un **explorateur de fichiers** toujours présent. Un fichier, c'est
   un modèle de Publipostage+, un formulaire de Form+, un automatisme d'Automation+…
2. **Chaque app reste un dépôt public complet, qui tourne seule.** GFS n'apporte rien qu'une app ne sache faire seule sur
   ses propres données ; il ajoute l'explorateur, le passage d'une app à l'autre et les extensions.
3. **GFS référence le dépôt de chaque app à un commit précis** (sous-module Git) : aucune copie. Dependabot propose
   d'avancer la référence quand l'app avance.
4. **Bibliothèques : CDN par défaut, version vendorisée pour les RSSI qui l'exigent.** Les deux se fabriquent depuis une
   liste que Dependabot surveille pour les failles : celle de l'app pour ses bibliothèques natives, celle de GFS pour les
   bibliothèques non natives, que GFS porte seul pour que les dépôts des apps restent propres.
5. **Le gain de sécurité vient de l'isolement** : chaque app tourne dans un sous-cadre sans `allow-same-origin`, et GFS,
   seul à parler à Grist, ne laisse passer que ce que le manifeste de l'app autorise.
6. **Interopérables par la donnée et par des contrats écrits** (manifeste `gfs.json`, actions « ouvrir », « choisir »,
   « insérer », « fermer »), jamais en important le code d'une app dans une autre.
7. **Aller-retour sans perte** entre une app seule et GFS : on change l'adresse dans le champ du panneau de droite de Grist
   (jamais par la galerie), les définitions vivent dans des tables, le contenu inconnu reste intact.
8. **Ordre** : contrats, prototype du courtier, kit commun, listes des bibliothèques, apps prêtes, GFS v0, puis
   extensions et nouvelles apps. Chaque étape se livre seule (section 10).

---

## 1. Vision et périmètre

### 1.1 Ce que fait GFS

- Installer et désinstaller des apps, activer et désactiver leurs extensions, dans une section Grist.
- Montrer dans un explorateur les fichiers de toutes les apps installées : parcourir, chercher, filtrer par type, trier,
  ranger (dossiers, favoris).
- Ouvrir un fichier : activer l'app qui le possède, sur ce fichier.
- Passer d'une app à l'autre sans quitter le widget, et revenir là où l'on était.
- Offrir aux apps des actions communes : ouvrir un fichier, en choisir un, insérer ce qu'une autre app produit.

### 1.2 Les apps

| App | Dépôt de développement | État au 14/10 | Ses fichiers dans l'explorateur | Place dans GFS |
|---|---|---|---|---|
| Publipostage+ | `lombre33/publipostageGrist` | mûre ; bêta 1.0.0-beta.1 publiée le 05/10 (`grist-factory/Publipostage-Plus`) | modèles : document, e-mail, macro-modèle, grille ; présentation à venir | app native (documents, grilles) ; extensions : diapositives, écriture en temps réel, graphique |
| Form+ | `lombre33/FormPlus` | preuve de concept | formulaires | app ; sa définition doit passer des réglages de la vue à une table |
| Automation+ | `lombre33/GRIST_automation` | preuve de concept | automatismes | app ; son graphe doit passer en table ; ne tourne que vue ouverte |
| Grist-BI | `lombre33/Grist-BI` | preuve de concept ; au catalogue de GFS depuis le 04/11 | rapports BI (type « Rapport BI », une ligne nommée de `BI_Dashboard_Config`) | app, sans fusion de code avec les autres |
| Dashboard | à créer | — | tableaux de bord | app à part de Grist-BI (question 6, tranchée le 04/11) |
| Thusday | à créer | — | projets (gestion de projet à la Monday ou ClickUp) | naîtra sur le kit, prête pour GFS |

Slides+ (`lombre33/SlidesPlus`) n'est pas une app de GFS : les diapositives deviennent une extension de Publipostage+
(une diapositive est une page 16:9 du même éditeur) et Slides+ reste une référence (étude du 12/10, section 3).

### 1.3 Ce que GFS n'est pas

- **Pas une fusion des apps** : aucune app n'importe le code d'une autre.
- **Pas une sécurité par cases à cocher** : dans un même cadre, tout le code a les mêmes droits. Ne jamais écrire, dans un
  README ou une interface, que « cocher un module » rend plus sûr. Ce qui protège, c'est l'isolement en sous-cadres.
- **Pas un moteur de calcul** : les valeurs se calculent dans Grist (colonnes à formule) ; les apps les mettent en forme.
- **Pas de serveur** : des pages statiques servies par GitHub Pages, ou hébergées par le client en mode vendorisé, sans
  étape de construction pour les servir.
- **Pas de navigation entre les pages de Grist** : un widget n'a aucune commande pour changer de page ni ouvrir une autre
  section (vérifié le 12/10 dans `grist-plugin-api.js`). On arrive dans un usage par la page Grist, réglée pour cet usage.

### 1.4 Vocabulaire

- **App** : un widget Grist Factory complet, dans son dépôt public, qui tourne seul.
- **GFS** : le widget qui héberge les apps. C'est son adresse qu'on met dans Grist.
- **Kit** : le code commun aux apps et à GFS (accès à Grist, traduction, jetons de la charte, fenêtres, liste avec
  recherche, empilement des couches, client du courtier…), versionné, sans bibliothèque tierce.
- **Extension** : une fonction d'une app qui demande une bibliothèque lourde (graphique, diapositives, temps réel,
  PowerPoint). Son code vit dans le dépôt de l'app ; sa bibliothèque est portée par GFS ; elle n'est active que dans GFS.
- **Courtier** : la partie de GFS qui relaie l'API de Grist entre Grist et l'app active, et la filtre.
- **Sous-cadre** : l'iframe dans laquelle GFS fait tourner une app.
- **Manifeste** : le fichier `gfs.json` d'une app, qui dit ce qu'elle possède, ce qu'elle demande et ce qu'elle offre.
- **Fichier** : ce que l'explorateur liste. Dans Publipostage+, un fichier est un **modèle**, et le mot reste « modèle »
  dans son interface.
- **Mode CDN, mode vendorisé** : les bibliothèques chargées depuis un CDN (le défaut) ou servies avec l'app (pour un RSSI
  qui interdit les CDN).
- **Bibliothèque native, non native** : une bibliothèque est native quand l'app ne marche pas seule sans elle (l'éditeur,
  les exports) ; elle reste dans l'app, dans la liste de l'app. Elle est non native quand c'est celle d'une extension (Plotly
  pour le graphique) : GFS la porte, avec sa liste, son chargement, ses empreintes et sa version vendorisée ; la CSP de l'app n'en garde que l'adresse du
  mode CDN.
- **Adresse** : l'URL d'un widget, celle qu'on écrit dans le champ du panneau de droite de Grist.

---

## 2. Décisions prises (ne pas rouvrir)

| Décision du porteur | Quand | Ce qu'elle implique |
|---|---|---|
| Une app = un dépôt public complet, qui tourne seule | 14/10 | Audit possible app par app |
| GFS **référence** le dépôt de chaque app, sans copie figée (« du code dupliqué, plus de maintenance ») | 14/10, 11 h 14 | Sous-modules Git à un commit précis |
| Pas « tout vendoriser » : une copie dont personne ne corrige la faille | 14/10, 11 h 15 | Pas de copie permanente des bibliothèques dans GFS |
| **CDN par défaut ; version vendorisée si le RSSI d'un client l'exige** | 14/10, 11 h 15 | Les deux modes depuis une liste : celle de l'app (natives) ou celle de GFS (non natives, ligne suivante) |
| **Pour chaque bibliothèque d'une app, CDN ou copie figée, au choix dans la fenêtre « Apps et extensions »**, Publipostage+ comprise ; **la copie des bibliothèques natives est chez GFS** (« comme pour Plotly ») et le choix se fait **fonction par fonction** (Export PDF, Word…), avec un raccourci « toutes » | 10/11 (demande), 11/11 (les deux cartes) | Le CDN reste le défaut (« pas tout vendoriser » tient) ; contrats 2.6 point 14 et 5.2 point 12 ; étude `docs/etude-cdn-ou-copie.md` ; **la copie de l'éditeur (TipTap) est dans le dépôt de l'app** (11/11, « dans le dépôt de Publipostage+ » : sa copie est une carte d'importation, adresses relatives, sa politique ne nomme pas GFS) ; le choix lui arrive dans l'adresse du cadre et prend effet au prochain démarrage |
| **GFS porte la partie dépendance des bibliothèques non natives** : « les dépôts des apps doivent rester clean ». Le code d'une fonction (la façon dont Publipostage+ gère ses graphiques) reste dans l'app ; la bibliothèque (Plotly), son chargement, sa CSP, sa liste et ses empreintes sont à GFS | 14/10 | Section 4.7 ; le dépôt d'une app n'a ni la liste, ni l'import map d'une bibliothèque d'extension, et sa CSP n'en garde que l'adresse du mode CDN (précisé le 14/10 d'après la mesure du prototype et la réponse « CDN d'abord » à la question 11 : GFS ne peut imposer aucune politique à un sous-cadre). Confirmé par le porteur : l'éditeur et les exports, sans lesquels l'app ne marche pas seule, gardent leurs bibliothèques dans l'app |
| Une fonction dont la dépendance n'est pas activée est grisée, et un clic explique comment passer à l'adresse de GFS | 14/10 | Texte commun du grisé (guide des apps, section 5) |
| On passe d'une app seule à GFS et on revient sans perte de données | 14/10 | Section 7 |
| GFS charge l'app sans changer l'adresse du widget | 14/10 | Sous-cadre servi depuis le site de GFS |
| Pas de calcul dans le widget : les valeurs se calculent dans Grist | 09/10 | Aucun moteur de formules dans une app. Lu le 23/12 par le porteur (console Python) : pas de calcul **permanent dans un affichage** ; un script lancé par la personne, écrit dans Grist après aperçu et sur son clic, est permis |
| Limiter le nombre de tables créées dans le document | 08/10 | Une ligne réservée d'une table existante avant une table de plus |
| Reprendre le code, ne pas dupliquer ; une refonte est acceptée si elle évite des copies | 08/10 et 12/10 | Kit commun |
| Charte Grist Factory : monochrome, un seul bleu d'accent, police du système, grisé jamais masqué, panneau de 700 × 400, français et anglais dans le même lot | 18/09 au 12/10 | Section 3.4 et `contexte/charte-ui-ux-grist-factory.md` |
| Couleurs par type, dans l'explorateur seulement : document bleu, grille vert, présentation orange ; **le PDF est rouge, et ces quatre couleurs comme le trait des icônes de type suivent l'ambiance** (la règle « elles ne changent jamais d'une ambiance à l'autre » est levée) ; **l'e-mail est violet, le macro-modèle a trois feuilles** (bleu, vert, orange) | 12/10, 04/11, 24/11 | Section 6.5 |
| Notes = un document ; diapositives d'abord ; PowerPoint précis et OnlyOffice libre « très importants » | 12/10 | Extensions de Publipostage+ ; cadres libres avant PowerPoint |
| Barre d'outils de Publipostage+ gelée : aucun bouton de plus | 12/10 | Dans Publipostage+, l'entrée de l'explorateur est « Organiser » |
| **Isolement : chaque app dans un sous-cadre sans `allow-same-origin`** ; un domaine par app seulement si un audit l'exige. Critères du porteur : interopérabilité par GFS, bonne performance, code clair et modulaire, sécurité maximale | 16/10 | Rapport de l'étape 2, section 3 ; trois prix, chacun à un seul endroit : stockage par le kit, impression de Publipostage+ par sa propre page, lien e-mail dans un nouvel onglet |
| **Les apps installées se retiennent dans une table du document** (`GFS_Rangement`), créée avec l'accord de la personne | 16/10 | Contrats 6.4 et 7.4 : l'installation s'enregistre tout de suite, sans « Enregistrer », et vaut pour tout le document |
| **Ouvrir le fichier cliqué : une petite porte dans l'app** (l'`ouverture` du contexte et l'appel `ouvrir`) | 16/10 | Consigne 010 à Publipostage+ ; contrats 5.2, point 3, et 5.4 |
| **Deux environnements séparés** : les dépôts de développement (`lombre33`) et les dépôts publics (`grist-factory`) ; le GFS public référence les seconds, où le porteur ne pousse que des versions propres | 16/10 | Section 4.2 ; question 1 tranchée |
| **Premier client du kit commun : Form+**, et non Automation+, trop éloigné du périmètre de Publipostage+ | 16/10 | Sections 4.5 et 10 (étape 3, lancée et livrée le 21/10) |
| **Les six bibliothèques de l'écriture en direct de Publipostage+ : un seul fichier module, assemblé par GFS**, qui laisse en noms nus les bibliothèques natives de l'app (son éditeur) ; la copie de GFS d'abord, le CDN une fois l'adresse publique fixée | 16/10 | Section 4.7 ; contrats 2.6 (points 8 à 11) et 5.2 ; consigne 012 à Publipostage+ |
| **Le CDN de ce fichier assemblé : jsDelivr, qui le sert depuis le dépôt public de GFS, à un commit épinglé** ; l'adresse change avec le dépôt définitif, et chaque app qui l'accueille la nomme dans sa CSP | 19/10 | Section 4.7 ; contrats 2.6 (point 11) ; consigne 016 à Publipostage+ |
| **Un seul choix de langue pour GFS et toutes ses apps** : « Comme Grist » (par défaut), Français ou English, retenu sur le navigateur, suivi par les apps ouvertes | 20/10 | Contrats 1.3, 5.2 (point 6) et 5.3 (point 4) ; section 5.7 ; consigne 019 à Publipostage+ |
| **Licence : GNU GPL version 3 dans tous les dépôts de la suite** (GFS, kit, apps, outil d'audit) ; le code d'un tiers garde sa licence, compatible (MIT, BSD, Apache 2.0) | 21/10 | `LICENSE` (texte officiel) à la racine de chaque dépôt, `GPL-3.0-only` dans les `package.json` ; guide des apps, section 1.3 ; consignes à Form+ (Apache 2.0 jusque-là) et à Automation+ (fichier absent) ; l'outil d'audit (MIT jusque-là) : le porteur a dit oui le 21/10, message à coller dans le projet de l'outil |
| **Épingler, ranger et renommer un fichier se font dans l'explorateur de GFS, avant d'ouvrir aucune app** : favoris et dossiers dans `GFS_Rangement` ; renommer écrit le nom seul dans la table de l'app (« Oui, le nom seul ») ; dupliquer et supprimer restent à l'app, grisés dans l'explorateur (**rouvert par le porteur le 04/11, ligne suivante**) | 21/10 | Contrats 6.3 (point 2) et 6.4 (points 7 et 8) ; guide des apps, section 1.2 (point 10) ; consignes à Publipostage+ et à Form+ (relire le nom avant d'enregistrer) |
| **Tout se fait depuis l'explorateur, pour tous les fichiers de toutes les apps, avec une corbeille** (rouvre la ligne du 21/10) : « supprimer » met à la corbeille (rien ne s'efface seul ; « Supprimer définitivement » et « Vider la corbeille » passent par une fenêtre du widget), « restaurer » le remet, puis dupliquer, déplacer ; au clavier aussi (↑ ↓ Entrée, F2, Suppr, Retour arrière, « / », menu par clic droit ou Maj+F10). **Une app seule, sans GFS, garde sa propre gestion de ses fichiers** : GFS n'agit que d'après ce que le manifeste déclare, et seulement quand l'app est servie par lui. Ctrl+D duplique d'un geste (demande du 12/11 ; l'explorateur retient la touche, le navigateur n'ajoute pas de marque-page) ; Ctrl+C, Ctrl+X et Ctrl+V copient, coupent et collent dans le dossier ouvert (un dossier se coupe, il ne se copie pas), Ctrl+Z défait le dernier geste, Ctrl+Y le rétablit, « Dupliquer » est dans le menu de la ligne | 04/11 | Contrats 2.4 (`corbeille`, `suppression`, `copie`), 6.3 (point 2), 6.4 (points 10 et 11), 6.6 (points 7 et 10 à 13), 6.7 ; lot 1 livré (les PDF de GFS, la vue « Corbeille », le clavier), lot 2 livré (les fichiers des apps par une recette du manifeste et `GFS_Corbeille` : Publipostage+ d'abord, mesuré avec la vraie app), lot 3 livré (dupliquer et copier-coller : une recette `copie` du manifeste, un presse-papiers propre à l'explorateur ; mesuré dans un vrai Grist, avec la vraie app, et sous Firefox) ; lot 4 livré (créer, renommer, déplacer, couper-coller et supprimer des dossiers et des sous-dossiers, même vides : « Nouveau dossier » est le premier article du menu « Nouveau », le dossier que la personne vide ne disparaît pas, même quand son dernier fichier part à la corbeille, un dossier sans fichier se supprime sans question et un dossier plein ne se supprime pas ; chaque dossier vide tient à une ligne d'état de `GFS_Rangement`, par personne ; mesuré dans un vrai Grist, avec les modèles de Publipostage+, et sous Firefox) ; un fichier qui tient à plus qu'une ligne (Form+ : un formulaire, sa section, son lien public) passe par l'app ouverte, que GFS appelle (`supprimer`, `dupliquer` ; recettes `appel` du manifeste, contrats 2.4 et 5.4 points 10 et 11) : grisé, avec « Ouvre l'app », tant qu'elle n'est pas ouverte ; construit et mesuré dans un vrai Grist avec une sonde qui répond comme Form+ (faits vérifiés, 34), consignes 020 et 021 posées, et `appel` n'est déclaré dans le manifeste de Form+ qu'après sa réponse ; **glisser-déposer** (demande du 04/11 : « dans des dossiers, en amont, en aval ») : une ligne (fichier ou dossier) se dépose sur un dossier de la liste, du volet ou du fil d'Ariane, c'est le déplacement du couper-coller par la souris (contrats 6.4, point 12 ; mesuré à la vraie souris sous Chromium dans un vrai Grist, le dépôt sous Firefox est à essayer chez le porteur) ; **Ctrl+Z** (demande du 04/11 : « faire revenir un fichier supprimé, et plus globalement toutes les modifications ») : un geste défait par appui, dans l'ordre inverse (corbeille et restauration, renommage, épingle, déplacement, dossiers créés, renommés, déplacés ou supprimés, copie), jamais « Supprimer définitivement » ni « Vider la corbeille » ; **Ctrl+Y et Ctrl+Maj+Z rétablissent** ce que Ctrl+Z vient de défaire (un cran par appui ; un geste neuf vide le rétablissement ; **au clavier seulement**, choix du porteur du 04/11 : aucun bouton) (contrats 6.4, point 13 ; mesuré dans un vrai Grist et sous Firefox, faits vérifiés 42) |
| **Les droits des personnes sont ceux de Grist, jamais un verrou d'interface** : seul Grist arrête une personne ; les règles de GFS sont des règles d'accès de Grist, que GFS pose depuis un widget ouvert par un propriétaire du document | 21/10, 12 h 35 | Contrats 11.1 et 11.5 ; faits vérifiés, section 10 (10.1 et 10.4) |
| **Deux zones** : les tables de données restent à Grist (GFS n'y guide rien et n'y pose aucune règle) ; les tables que GFS et les apps créent sont encadrées | 21/10, 16 h 45 | Contrats 11.1 et 11.2 (les classes de tables dans `gfs.json`) ; guide des apps |
| **Un « responsable d'espace »** : une personne sans les grandes fonctions qui gère les **membres et le contenu de son espace** (dossier ou autre) | 21/10, 17 h 52 | Contrats 11.3 et 11.4 ; la table `GFS_Espaces` ; consigne 031 à Publipostage+ |
| **Changer qui voit quoi ne doit pas recharger Grist pour tout le monde** : les règles se posent une fois, et les droits varient avec des données (membres, responsables, visibilité), jamais avec une table d'appareillage qui touche les règles | 22/10, 5 h 26 | Contrats 11.4 (colonnes d'aide `GFS_…`) ; faits vérifiés 10.6 : seule une action sur les tables de règles recharge tout le monde |
| **Le contrat des permissions (version 0) est écrit, sur papier seulement** : aucun code de GFS avant les mesures sur le Grist du porteur ; la case « structure fermée » reste à trancher (carte ouverte) | 22/10, 7 h 42 | Contrats 11 ; faits vérifiés 10.10 ; consigne 031 à Publipostage+ (à lire maintenant, à faire au lot de l'étape 5) |
| **LanguageTool : GFS ne donne d'adresse propre à aucune app, l'isolement reste tel quel.** Une app à part serait un cas particulier (une seule app peut en profiter sur GitHub Pages, la copie figée d'un client resterait isolée) et ouvrirait `frame-src` à tout `https:` ; une extension du navigateur peut manquer dans le cadre d'une app selon le poste ; l'écart entre les deux PC du porteur venait de la version de Firefox (140 au travail), réglé par sa mise à jour le 28/10 | 28/10, 19 h 11 | Aucun code. Guide des apps, section 1.1 (règle 6) ; contrats 1.3 (point 1) ; faits vérifiés, section 11 ; question 3 de la section 12 |
| **Chaque app garde son site en ligne publié et en vérifie la version à chaque lot.** Le site d'Automation+ est resté à la 0.9.0 du 21/10 au 02/11 (publication en échec, une accolade double dans un document) et GFS l'ouvrait ainsi depuis le 22/10 ; un fichier vide `.nojekyll` coupe la panne, et le numéro vu en ligne se compare à celui du dépôt | 02/11, 21 h 15 | Aucun code de GFS. Guide des apps, 1.2 point 11 ; faits vérifiés, section 5 ; consignes 037 à Publipostage+, 014 à Form+ et 003 à Grist-BI |
| **Automation+ tourne en fond, caché derrière l'app active, mais seulement quand le document a au moins une automatisation** : sans automatisation, GFS ne crée aucun second sous-cadre. Raison : Automation+ ne tourne que vue ouverte et GFS n'active qu'une app par section, alors qu'une automatisation doit pouvoir faire évoluer le kanban de Tuesday ou ajouter des tâches à l'agenda | 02/11 (décision du porteur, relayée par le projet de Tuesday ; collée chez GFS à 22 h 14) | Section 12, ligne 4 ; contrats 1.4, point 1 (deux sous-cadres reliés à Grist, à écrire à l'étape 6) ; consigne 004 à Tuesday. Aucun code avant l'étape 6 |
| **Un lien public ne lit, parmi les tables de l'app qui publie, que les petites tables que le manifeste de cette app déclare** (Form+ : `FormPlus_Pub_*`, la définition d'UN formulaire) ; toute autre table de l'app est refusée sans demander à la personne, en tête celle qui garde la définition et la clé de partage de tous les formulaires (`FormPlus_Formulaires`). Raison : un lien lit la colonne entière que montre une Référence de ses formulaires, sans passer par GFS ni par ses règles | 03/11 (carte « Petites tables déclarées seulement ») | Contrats 3.3 (point 9), 3.4 (point 5) et 11.9 (point 4c) ; consigne 015 à Form+ ; mesuré dans un vrai Grist (`labo/run-publication.mjs`, `labo/run-form.mjs`) |
| **Un lien public de formulaire écrit dans la table du formulaire, cloisonnée** : une table de réception par formulaire, aucune colonne de gestion écrite dedans (une colonne-formule pure, ou une autre table liée à la ligne reçue), l'accord de la personne à chaque publication, et un panneau de GFS qui montre tout ce que chaque lien ouvre. La boîte aux lettres (une table à une seule colonne, qu'une personne valide avant que l'app répartisse les réponses) n'est pas retenue pour l'instant. Raison : un formulaire est une porte d'entrée pour venir écrire dans un document, Grist ne vérifie rien de ce qu'un lien écrit, et Form+ écrit déjà chaque table directement à l'envoi | 04/11, 9 h 44 (carte « Choisir où arrivent les réponses d'un formulaire public », option B ; l'accord à chaque publication date du 22/10) | Contrats 3.3 (point 9), 11.7 (point 9) et 11.9 (points 4a, 4b et 8) ; faits vérifiés 10.11 ; consigne 013 à Form+ |
| **Les liens entre apps sont construits** : une app demande à GFS de lui faire désigner un fichier d'une autre app (`choisir`, l'explorateur en mode choix) puis de l'ouvrir (`ouvrir`) ; elle garde la clé `{ app, id, type }`, le nom n'est qu'une étiquette, et un lien n'est jamais supprimé par GFS ni par l'app. Les types offerts à choisir sont ceux que chaque app déclare (Publipostage+ : documents, grilles et présentations, jamais un e-mail ni une macro) | 03/11 (carte « Construire maintenant ») | Contrats 3.6 (`GFS_INTROUVABLE`) et 5.4 (points 2 et 7) ; kit 0.3.0 (`GfsLink.choose`, `openFile`) ; guide des apps, 1.2 point 13 ; mesuré dans un vrai Grist (`labo/run-liens.mjs`, `run-liens-publipostage.mjs`, `run-liens-kit.mjs`) ; consigne 005 à Tuesday |
| **Le calendrier de Tuesday est un module du kit, monté par Tuesday et par Calendar+ (voie A)** : écrit dans le dépôt de Calendar+ (`calendrier/`, qui n'importe que le kit et ne parle jamais à Grist), déplacé par GFS dans une version du kit (`js/calendrier/`, `css/calendrier.css`) que les deux apps référencent ; aucune app n'importe le code de l'autre. Raison : le porteur veut le calendrier dans l'écran de Tuesday, et un calendrier qui marche seul ; la voie B (Calendar+ ouvert par GFS) aurait changé d'app à chaque passage du kanban au calendrier | 03/11 (carte « Kit commun ») | Section 4.5 ; consigne 006 à Tuesday (et à son fil Calendar+). **Rangé dans le kit le 04/11 (0.8.0, `336baf4` ; « Oui, maintenant » du porteur)**, consignes 011 (Tuesday) et 012 (Calendar+). Qui écrit dans le kit ensuite : seul GFS, sur demande (006, point 6), tant que le porteur n'en décide pas autrement |
| **GFS donne l'adresse e-mail de la personne connectée aux seules apps qui le déclarent** : chaque app dit dans son manifeste pourquoi elle la veut (`permissions.identite`, une raison en français et en anglais) ; GFS la lit comme il le fait déjà pour son rangement (la ligne-sonde de `GFS_Rangement`) et la donne dans le contexte, puis par un événement si elle n'arrive qu'en cours de session ; la fenêtre d'installation montrera la raison, et un client peut lister les apps qui la reçoivent (`outils/capacites.mjs --identite`). Raison : Tuesday veut « Mes tâches » et savoir qui peut modifier quoi, et trois apps lisent déjà l'e-mail chacune par une table d'essai à elle. Seul Grist refuse un droit à quelqu'un : l'adresse sert à montrer, filtrer et griser, jamais à décider | 03/11 (carte « Donner aux apps l'adresse e-mail de la personne connectée ? », choix « Aux apps qui le déclarent ») | Contrats 3.4 (point 6), 5.2 (point 9) ; kit 0.4.0 (`GfsLink.identity`, `onIdentity`) ; guide des apps, 1.2 point 14 ; mesuré dans un vrai Grist (`labo/run-personne.mjs`) ; consigne 008 à Tuesday. Les apps qui lisent l'e-mail par leur table d'essai (Form+, Grist-BI) la gardent : leur en proposer une autre voie attend une carte |
| **GFS garde les PDF** : une table de GFS (`GFS_Fichiers`, créée avec l'accord de la personne), le PDF en pièce jointe de Grist, listé dans l'explorateur comme un fichier d'app (le manifeste de ces fichiers est dans GFS) ; une seule fenêtre « Remplacer » / « Garder les deux » quand le nom est pris ; aucune app n'écrit ce que GFS garde ni ne reçoit de jeton pour cela : elle demande à GFS de ranger (action commune, dans le kit). Raison : un seul endroit pour tous les PDF, une seule règle pour le nom pris, et aucune app n'a besoin d'un droit d'écriture sur le document pour cela | 03/11 (carte « PDF dans GFS », option A ; « gère tout seul dans ton Grist », 12 h 59) | Contrats 6.6 ; faits vérifiés 14 et 16 ; lot 1 construit et mesuré dans un vrai serveur Grist (`labo/run-pdf.mjs`) ; **lot 2 construit et mesuré le 03/11** (« Lire » : une app qui déclare `actions.lire` reçoit le PDF, pdf.js est porté par GFS sans CDN ; contrats 2.6 point 12, 2.7 point 5, 5.4 point 8 ; `labo/run-lire.mjs`) ; **lot 3 construit et mesuré le 03/11** (« ranger » : une app qui déclare `actions.ranger` donne son export en PDF à GFS, qui pose seul la question du nom pris, en nommant l'app, avec la case « Faire pareil pour les suivants » dans un lot ; le client du kit 0.7.0, `GfsLink.deposit` ; contrats 2.7 point 6, 5.4 point 9 ; `labo/run-ranger-pdf.mjs`, aussi avec le vrai client du kit) ; **lot 3 déclaré pour Publipostage+ et mesuré avec la vraie app le 04/11** (sa consigne 043 faite : `actions.ranger: ["pdf"]` dans son manifeste, ses exports PDF se rangent parmi les fichiers, même par archive de plusieurs PDF ; `labo/run-ranger-publipostage.mjs` ; faits vérifiés 33) ; **lot 4 (commentaires sur un PDF) posé le 04/11, rien à construire chez GFS** (les fils sont à l'app, dans sa table, accrochés à l'identifiant du PDF ; contrats 5.4 point 8, guide 18 ; consigne 045 à Publipostage+) |
| **Un seul thème pour GFS et toutes ses apps** : cinq ambiances (Grist Factory, l'aspect d'origine, bleu et gris ; Pop ; Papier ; Brut ; **Comme Grist, qui remplace Enseigne le 01/12** : Enseigne avait remplacé Néon le 04/11), chacune avec sa direction artistique (couleurs, arrondis, traits, ombres, polices, fond) ; « Comme Grist » reprend les variables natives de l'instance (couleurs, police, arrondi des boutons, lues dans la feuille que Grist pose) et se fond dans son aspect, sans logo ni police de Grist (faits vérifiés 217 et 218), et au choix la couleur de la personne, choisie avec le sélecteur de couleur des documents (celui du kit) ; retenu sur le navigateur, suivi par les apps ouvertes, qui le posent par le kit (`Ambiance.start()`, kit 0.6.0) ; le contraste de 4,5:1 est tenu par GFS | 03/11, 04/11 | Contrats 5.2 (point 10) ; sections 3.4 et 5.7 ; consignes aux apps (Publipostage+ en premier) |
| **Accessibilité renforcée : un réglage à part, un interrupteur de la fenêtre « Thème »** (le porteur, 04/11, « un réglage à part » ; premier temps, puis second temps livré le 10/11) : combinable avec n'importe quelle ambiance et avec la couleur libre ; le texte à 7:1 (WCAG 1.4.6) et le trait de chaque commande à 3:1 (1.4.11), des cadres de 2 px et une barre de 6 px, ni trame, ni ombre, ni filet, ni dégradé, ni capitales ; les apps la reçoivent par le même message (`id` `renforcee`, mêmes jetons : aucune consigne). **Second temps (feu vert du porteur, 10/11)** : cibles de 36 px, texte de 14 px, anneau de focus de 3 px à deux couleurs, aucun mouvement, barre de sélection en vrai trait ; le contraste forcé du système vaut pour toute ambiance, interrupteur allumé ou non ; tout cela est l'interface de GFS : aucun jeton de plus, aucune consigne aux apps | 04/11 | Contrats 5.2 (point 10) ; section 3.4 |
| **Les réglages de GFS sont réunis dans un seul menu « Réglages » du panneau de l'explorateur** : un bouton à icône seule (curseurs), le dernier de la ligne du titre, avec « Langue » (Comme Grist, Français, English), « Thème… », « Position de la barre » et « À propos… » (version, éditeur, site, licence) ; les boutons « Langue » et « Thème » de l'explorateur disparaissent, **la barre flottante ne change pas** (elle garde ses trois boutons). Raison : une seule commande pour un réglage, au même endroit (charte, section 1). **23/12 : le même menu s'ouvre aussi du dernier bouton de la barre posée sur une app**, qui a pris depuis dix boutons et reprend l'ordre de la barre de l'explorateur ; « Position de la barre » n'est plus un bouton, seulement la ligne du menu (audit de l'interface du 22/12, changement 2 : planche validée par le porteur le 23/12 ; dit au porteur à la livraison : cela remplace « aucun réglage sur la barre » du 04/11, il peut y revenir ; contrats 6.4, point 43) | 04/11 (étude et carte des menus, réponse « ok pour la capture 1 / pas d'ajout sur la barre flottante ») | Sections 3.4 et 6.3 ; contrats 5.2 (points 6 et 10) ; mesuré sous Firefox (`test/interfaces-firefox.test.mjs`) et dans un vrai Grist (`labo/run-langue.mjs`, `labo/run-theme.mjs`) |
| **« Nouveau > Depuis un modèle » est une galerie commune** : un article du menu « Nouveau » ouvre une seule fenêtre qui réunit les modèles de départ de toutes les apps (une carte par modèle avec sa vignette, une recherche, un filtre par app, « Créer »), contre un sous-menu par app et contre l'ouverture de la galerie de chaque app | 18/11 | **Le catalogue est déclaré dans le dépôt de chaque app (`modeles/modeles.json`) et copié par GFS** dans `modeles/<app>/` (comme les captures de la vitrine : aucune adresse de plus dans la politique de sécurité) ; « Créer » ouvre l'app sur **un modèle non enregistré** (`ouverture` `raison: 'modele'`, `modele: { id }`, kit 0.24.0), jamais un modèle vierge à la place ; grisé, jamais masqué (app ou extension absente, app qui ne sait pas encore ; une app sans modèle garde sa pastille « bientôt ») ; Publipostage+ a déjà sa galerie (22 modèles, catalogue provisoire dans GFS), Form+, Automation+ et Grist-BI sont invitées à en avoir (consignes 033, 020 et 016) ; contrats 2.2, 5.2 point 3, 5.4 point 13 ; mesuré sous Firefox (`test/modeles-firefox.mjs`) et dans un vrai Grist (`labo/run-modeles.mjs`) |
| **Des règles de sécurité écrites pour toutes les apps, présentes et surtout à venir, et un tableau de bord de sécurité dans la fenêtre « Dépendances »** (le porteur, 18/11, « Idem + alertes relayées par les apps » : verdict par app, contrôle automatique chaque semaine, alertes d'appels bloqués relayées par les apps ; « Publipostage+ va limiter ses appels sortants, Grist-BI écrit sa politique ») | 18/11 | Sections 3.2.1 (règles S1 à S9) et 3.2.2 (le tableau de bord) ; guide des apps 1.4 ; consignes à chaque app ; faits vérifiés 133 |
| **Le CDN de la suite est jsDelivr, chaque fichier se vérifie de bout en bout, et le secours est la copie figée de GFS, jamais un deuxième CDN** (le porteur, 25/11 : « ok pour basculer sur le code vendorisé en back-up plutôt qu'un deuxième CDN », puis « Oui, banc complet » et « les consignes aux apps pour préparer et faire la migration vers le CDN retenu ») : jsDelivr reste le CDN par défaut des bibliothèques de GFS et des apps, à une version exacte, l'empreinte prise sur l'archive npm ; les apps qui chargent encore depuis cdnjs ou unpkg passent à jsDelivr ; un fichier qu'un service fabrique à la demande (esm.sh, une variante minifiée par le CDN) ne permet aucune empreinte contrôlable, et seule une copie se vérifie. **TipTap de Publipostage+ tranché le 25/11** (question 2, section 12) : ni esm.sh ni le `+esm` de jsDelivr, mais **la copie figée, servie par l'app puis par jsDelivr à un commit épinglé**, les mêmes octets par les deux routes et le choix gardé au menu des apps ; d'ici le dépôt dédié, la copie est le seul mode (kit 0.30.0, consigne Publipostage+ 107) | 25/11 | Faits vérifiés 163, 164 et 167 ; section 4.7 ; guide des apps 1.4, règle S5 ; consignes Publipostage+ 106 et 107 et Form+ 041 ; faits vérifiés 168 et 169 ; le secours (champ `secours`, kit 0.31.0) est livré le 25/11 ; l'adresse à préfixe vient après le dépôt dédié |
| **Calendar+ est une app à part de Tuesday ; Tuesday implique toujours Calendar+, qui s'ajoute avec lui, et GFS le dit** (le porteur, 01/12 : « calendar+ a son propre dépôt et son propre projet, deux apps à part » ; « les gens pourront avoir Calendar+ sans Tuesday, par contre Tuesday impliquera forcément Calendar+ » ; carte du 01/12, option « L'ajouter avec, en le disant ») : deux dépôts, deux projets, deux dossiers de consignes (`consignes/calendar-plus/`, `consignes/tuesday/`), deux entrées au catalogue ; l'ajout de Tuesday ajoute aussi Calendar+, et la fenêtre dit pourquoi, sans question à la personne ; Calendar+ s'ajoute seul. **Pas encore construit** : GFS n'a aujourd'hui aucun lien d'une app à une autre, et ni l'une ni l'autre n'est au catalogue ; le champ du manifeste (qui le déclare, comment la fenêtre le dit) s'écrit dans les contrats et se mesure dans un vrai Grist quand Tuesday entre au catalogue | 01/12 | Le catalogue distingue deux apps ; un besoin d'une app envers une autre est déclaré par la première (celle de Tuesday), jamais deviné ; le calendrier du kit reste monté par chacune, sans que l'une importe le code de l'autre |
| **Les choix de chaque personne dans une app se gardent dans Grist, pas dans le navigateur** : une ligne du rangement (`GFS_Filing`, app `gfs-choix`) par personne et par app, sans table de plus ; un autre document a ses propres choix ; en lecture seule ou sans adresse, un choix ne vaut que pour la page (le porteur, 03/12, règle « pas de choix gardés dans le navigateur » et carte « Où GFS garde-t-il, dans Grist, les choix de chaque personne dans une app ? », option « Table de GFS ») | 03/12 | Contrats 5.3 points 4 à 6, 6.4 point 17 ; faits vérifiés 236 |
| **Choisir une dépendance : le moins possible, une qui est déjà dans la suite (même bibliothèque, même version), sinon la plus à jour et maintenue** (le porteur, 23/12 : « le moins possible » ; « reprendre celles déjà utilisées dans GFS et ses apps » ; « toujours en prendre une la plus à jour et maintenue ») | 23/12 | Règle 19 du guide des apps ; une bibliothèque de la suite qui n'est plus maintenue se remplace pour toute la suite, sur une carte, jamais par une deuxième à côté ; chaque app signale tout de suite au porteur celles de ses bibliothèques d'aujourd'hui qui n'y répondent pas (« elles doivent me signaler si actuellement elle utilise une dépendance qui ne respecte pas ses règles », 23/12) sans rien changer d'elle-même ; la règle vaut ensuite à chaque ajout |
| **Les tables d'une app : une seule façon de les créer, celle du kit** (le porteur, 23/12, après l'audit des tables des sept apps : un audit de la gestion des tables, des ajouts clairs au kit, un audit individuel par app) | 23/12 | Règle 20 du guide des apps ; kit 0.56.0 (`Tables` : l'accord avant l'envoi, l'identifiant réel que Grist rend, le double retiré, la page rangée sauf dans GFS, les colonnes qui manquent) ; chaque app audite la sienne (« Tables : mon audit » de son `GFS-ETAT.md`) avant de rien changer au passage ; la liste des tables (nom, rôle) est `tables.roles` du manifeste (contrats 2.3 point 4) |

Si un fait nouveau remet en cause une de ces lignes, le dire au porteur avec ce fait, sur une carte de décision. Ne jamais
proposer l'inverse de son propre chef.

---

## 3. Exigences

Numérotées pour que les tests les citent (« 3.1, point 4 »).

### 3.1 Fonctionnelles

1. Installer, désinstaller une app ; activer, désactiver une extension. Désinstaller ne supprime aucune donnée.
2. L'explorateur liste les fichiers des apps installées, d'après leurs manifestes : nom, type (icône et mot, plus la couleur
   pour document, grille et présentation), dossier, date de modification. On y parcourt, cherche, filtre par type, trie.
   La recherche est celle de Publipostage+ : des mots dans n'importe quel ordre, accents, casse et ponctuation ignorés.
3. Ouvrir un fichier active son app sur ce fichier. Un fichier dont l'app n'est pas installée est listé grisé, avec
   « Installer ».
4. On passe d'un fichier ouvert à l'explorateur et on revient au même fichier, tel qu'on l'a laissé (« Retour », Échap).
5. Ouvrir le fichier d'une autre app ferme d'abord l'app active par l'action « fermer » : si son enregistrement automatique est
   allumé, elle enregistre d'abord, sans question ; sinon, avec des modifications en attente, elle pose sa question (Enregistrer,
   Abandonner, Annuler) et « Annuler » laisse tout en place. Une app qui se tait, GFS ne la ferme pas seul : la personne choisit
   (contrats 5.4, point 3). « Enregistre d'abord, sans question » est la lecture par GFS de la demande du porteur du 04/11
   (« gérer les enregistrements automatiques en cas de swap d'app ou de fichier »).
6. « Nouveau » crée un fichier de n'importe quel type des apps installées ; il se range dans le dossier courant.
7. Ranger : dossiers et favoris communs à toutes les apps, dans une seule table de GFS. Le rangement propre à une app (les
   dossiers personnels de Publipostage+) reste valable, et **quand l'app le laisse écrire (son manifeste le déclare), il fait foi
   pour ses fichiers** : GFS le lit et l'écrit, de sorte que l'app ouverte seule et l'explorateur montrent la même liste (décision
   du porteur du 17/11, contrats 6.4 point 8) ; les dossiers vides se gardent aux deux endroits.
8. Une fonction qui demande une extension non active est grisée, jamais cachée. Dans GFS, un clic ouvre l'installation ;
   dans l'app seule, un clic explique comment passer à GFS (guide des apps, section 5).
9. À l'arrivée, GFS ouvre l'app de la section, puis l'app applique son propre ordre d'arrivée (section 6.2).
10. Un compte Lecteur de Grist voit tout en lecture : rien ne s'installe, rien ne s'écrit, les gestes d'écriture sont grisés.
11. Toute l'interface existe en français et en anglais ; ce que GFS écrit dans le document suit la langue de l'interface. La
    langue est un seul choix par personne, pour GFS et pour toutes ses apps (section 5.7).
12. Tout tient et se manie dans un panneau de 700 × 400, à la souris et au clavier (Tab, Échap), en thème clair et sombre.

### 3.2 Sécurité

1. Chaque app tourne dans un sous-cadre `sandbox="allow-scripts allow-forms allow-popups allow-modals allow-downloads"`,
   **sans** `allow-same-origin` (liste exacte confirmée par le prototype, section 9).
2. GFS est le seul à parler à Grist. Le courtier relaie et filtre d'après le manifeste : tables lisibles, tables modifiables,
   niveau d'accès maximal. L'écriture des tables internes de Grist (`_grist_*`) est refusée sauf déclaration.
3. GFS ne charge jamais de code depuis une adresse lue dans des réglages, une table ou un message : le code des apps vient
   des sous-modules publiés avec GFS.
4. Une app ne peut changer ni l'accès de la section, ni les réglages des autres apps, ni ses propres permissions.
5. Toute bibliothèque tierce figure dans une liste, à une version exacte, avec son empreinte quand le CDN le permet : celle
   de son app si elle est native, celle de GFS si elle est non native (4.7).
6. GFS et chaque app ont une politique de sécurité du contenu (CSP) stricte.
7. Aucune page de démonstration ni de test n'est publiée sur l'origine de production.
8. Le courtier reste petit (quelques centaines de lignes), sans bibliothèque, couvert par ses propres tests.
9. Les règles de sécurité des apps (3.2.1) sont exigées de toute app qui entre dans la suite ; GFS les contrôle et montre où chacune en est (3.2.2).

#### 3.2.1 Règles de sécurité des apps (décidé le 18/11 : « des règles de sécurité dans le cahier des charges de toutes les apps, présentes et surtout à venir »)

Neuf règles, numérotées S1 à S9. Le guide des apps (1.4) dit comment les tenir ; le tableau de bord (3.2.2) montre où chaque app en est.
**S1 à S7 sont exigées.** Une app nouvelle n'entre dans la suite (catalogue, manifeste, référence) que si elle les tient à sa première référence. Une app déjà dans la suite reçoit
une consigne datée : elle dit où elle en est dans la section « Sécurité » de son `GFS-ETAT.md`, et GFS montre l'écart sans rien bloquer. **S8 et S9 sont attendues.**

| N° | Règle | Ce que GFS en contrôle |
|---|---|---|
| S1 | Une politique de sécurité du contenu (CSP) dans la page de l'app, en balise `<meta http-equiv="Content-Security-Policy">` (GitHub Pages ne sert aucun en-tête), dès la première version publiée | la page de l'app, à sa référence et en ligne |
| S2 | Aucune directive de récupération laissée ouverte : `default-src 'none'`, puis seulement ce que l'app utilise ; `object-src 'none'`, `base-uri 'none'`, `form-action 'none'` | les directives lues |
| S3 | Appels sortants fermés : `connect-src`, `img-src`, `font-src`, `media-src`, `frame-src` et `worker-src` n'ouvrent que `'self'` et des adresses exactes, jamais `*`, `https:` ni `http:` ; chaque adresse est dite avec sa raison (section « Adresses que l'app appelle » du `GFS-ETAT.md`) ; exception dite : une app qui appelle le serveur Grist de la personne avec un jeton ne peut pas nommer cet hôte et ouvre `connect-src https:`, en le disant (« à noter », jamais « tenue ») | les adresses ouvertes, comparées à celles que l'app dit |
| S4 | Scripts nommés : `script-src` ne garde que `'self'`, le script d'API de Grist (adresse entière, avec `'unsafe-eval'` que ce fichier exige : guide 1.1, règle 11) et les adresses exactes et versionnées des bibliothèques ; jamais `'unsafe-inline'`, `*`, `https:`, `data:` ni `blob:` (un script en ligne se garde par son empreinte) ; `'wasm-unsafe-eval'` et `worker-src blob:` seulement pour une bibliothèque qui l'exige, dits dans le `GFS-ETAT.md` | les directives lues |
| S5 | Chaque bibliothèque chargée de l'extérieur est déclarée (guide 1.2, point 24), à une version exacte ; elle porte son empreinte (`integrity`, `crossorigin="anonymous"`) quand le CDN le permet | les adresses retrouvées dans la page, l'import map et la politique, comparées à la déclaration ; l'empreinte du CDN, relevée à chaque contrôle |
| S6 | Rien ne quitte le document sans un geste de la personne : aucune donnée du document ni de la personne n'est envoyée à un service tiers, ni mesure d'audience, ni journal d'erreurs envoyé ; aucun secret (clé, jeton) dans le dépôt | déclarée par l'app ; GFS montre ce que la politique permettrait d'atteindre |
| S7 | Les dépendances sont suivies : Dependabot (ou un outil équivalent) est actif sur le dépôt ; une montée de version se dit dans « Changements qui touchent GFS » ; une version qui a un avis de sécurité publié se monte avant le reste | `.github/dependabot.yml` du dépôt, avis du registre npm |
| S8 | L'app relaie à GFS, par le kit (0.25.0 ou après : `import './kit/js/violations-start.js'` en tête du module d'entrée), les appels que sa politique bloque | l'import ou l'appel du relais, lu dans la page ou le code ; à l'usage, « relais actif » (l'app l'a dit) et les alertes reçues |
| S9 | Un fichier `SECURITY.md` à la racine du dépôt dit où signaler une faille, en privé | le fichier |

`'unsafe-eval'` est permis parce que le script d'API de Grist l'exige (faits vérifiés 27) ; `style-src 'unsafe-inline'` est toléré, noté « à noter » au tableau de bord, tant que S3 est tenue (une
feuille injectée n'atteint alors aucune adresse).

#### 3.2.2 Le tableau de bord de sécurité (choix du porteur, 18/11)

La fenêtre « Dépendances » devient le tableau de bord de sécurité de la suite : pour chaque app, S1 à S9 une à une (tenue, à noter, non tenue, non vérifiable, ou « l'app dit : en cours »), et pour
chaque bibliothèque que l'app déclare, ce que GFS a retrouvé dans son code. Trois sources, toujours dites comme telles :

1. **Ce que GFS vérifie lui-même** (marqué « Vérifié par GFS », avec la date du contrôle) : S1 à S5, S7 à S9, d'après la page de l'app à sa référence et sur son site en ligne, son dépôt, le registre npm
   et l'empreinte que le CDN sert ce jour-là.
2. **Ce que l'app déclare** (marqué « Déclaré par l'app ») : S6, et chaque ligne de « Portées par l'app » tant que GFS n'a pas retrouvé son adresse et sa version dans le code.
3. **Ce que GFS voit pendant l'usage** : les appels que la politique d'une app bloque, quand l'app les relaie (S8, kit 0.25.0 ; contrats 5.4, point 14), pour la session seulement, à titre d'information : le nom de l'app, la directive, l'**hôte** bloqué (jamais l'adresse entière : le chemin et les paramètres sont ce qu'un code piraté cherchait à envoyer), qui l'a demandé, le compte ; un avis à la personne (trois au plus par app) et une ligne dans la fenêtre. L'app est tenue pour non fiable : GFS réduit chaque champ à une forme fermée, n'écrit rien dans le document et ne garde rien après la session.

**Ce que GFS sert lui-même** (choix du porteur, 25/11, « CDN vérifié, secours chez GFS ») : une section de la même fenêtre, après les appels bloqués, dit si chacune des adresses de CDN du catalogue rend,
le jour du contrôle, exactement le fichier dont GFS garde l'empreinte, et si le registre npm a signé chaque paquet que GFS sert (signature valide, et preuve de publication quand l'auteur en a publié une).
Un écart (un fichier différent chez le CDN, une signature invalide ou absente) se dit en clair, avec un mot et une icône, conseille de passer la bibliothèque en copie figée et compte dans le nombre du
bouton « Sécurité » ; une adresse que le contrôle n'a pas pu lire se dit aussi, sans compter. Tant que le contrôle du lundi n'a pas lu les adresses chez le CDN, la section le dit (du cloud de
développement, jsDelivr n'est pas joignable ; GitHub l'est).
**Le script d'API de Grist** (choix du porteur, 09/12, « garder l'appel, le surveiller ») : GFS et les apps le demandent à `docs.getgrist.com`, l'éditeur de Grist, à une adresse sans version. Le contrôle du lundi le relit (empreinte, taille, et s'il
évalue du texte : c'est ce qui oblige à `'unsafe-eval'`, faits vérifiés 27 et 280) et le dit dans le fichier quand il change ; il ne bloque rien et ne remplace rien. Mesuré le 09/12 : le script d'un Grist Docker 1.7.19 n'évalue rien et GFS démarre sans `'unsafe-eval'`
avec lui ; une copie chez GFS reste possible si le porteur la choisit un jour.

Un contrôle automatique chaque semaine (une tâche GitHub, en lecture seule sur les apps : rien ne se pousse dans leurs dépôts ni chez `grist-factory`) refait les vérifications du point 1 et celles de cette section et garde le
nouveau relevé sur une branche de GFS (`controle-securite-AAAAMMJJ`, poussée en `--force` : une 2e exécution le même jour remplace la 1re, décidé le 07/12 ; **jamais une demande de fusion** : le porteur n'a pas voulu donner à GitHub le droit d'en créer ni d'en approuver, 25/11). **Claude relit la branche et en fait un rapport dans le fil du porteur ; rien n'arrive sur `main`, et aucune correction de sécurité ne se pousse, avant sa validation** (choix du porteur, 25/11 : « ta routine de check, puis un rapport ici, et je valide à la main »). Un relevé dont seule la date change est écrit directement sur `main` ; la fenêtre dit « Dernier contrôle : <date> ».

**Limites, dites dans la fenêtre** (mesurées le 18/11, faits vérifiés 133) : la politique est appliquée par le navigateur, jamais par GFS, qui ne peut en imposer aucune à un sous-cadre ; GFS ne voit ni un
appel vers une adresse autorisée, ni un appel bloqué que l'app ne relaie pas, et un code compromis peut taire son propre relais : **l'alerte informe, elle ne protège pas** ; aucune app n'impose d'empreinte,
GFS dit donc « identique à la dernière fois que GFS a regardé », jamais « conforme à ce que l'app attend » ; le contrôle lit la référence et le site en ligne, pas ce qu'une app construirait à l'exécution.

### 3.3 Audit et maintenance

1. Chaque dépôt public s'audite seul avec `grist-widget-audit` (dépôt `lombre33/Grist-widget-audit`). L'outil compte ce
   qu'atteignent les pages d'entrée du dépôt (`index.html` et celles d'un `manifest.json`), en un seul ensemble.
   Seuils : 4 000 lignes exécutées (mineur) et 12 000 (majeur) pour la règle B-VERB-01 ; fichier de plus de 600 lignes de
   code, fonction de 81 lignes ou plus, complexité au-dessus de 15 (`faits-verifies.md`).
2. Le code d'une extension n'est pas atteint depuis la page d'entrée de l'app seule si l'app le charge par une adresse
   calculée : l'outil lit un `import()` dont le chemin commence par un texte fixe, il ne lit pas une adresse calculée (mesuré
   à l'étape 2 : avec une adresse calculée, 2 fichiers sur 3 dans la surface et les défauts de l'extension, un `eval` et un
   `innerHTML`, n'apparaissent pas ; avec un chemin à début fixe, 3 sur 3, défauts rapportés). Garder les extensions hors de
   la surface comptée a donc un prix : leur code n'est relu par aucun audit. Question 12.
3. Aucune duplication entre dépôts : ce qui sert à deux apps va dans le kit.
4. Une seule liste des bibliothèques natives par app, et la liste de GFS pour les non natives. Import map, CSP, empreintes,
   miroir des tests et version vendorisée en sont tirés par un outil, jamais tenus à la main. Le dépôt d'une app ne garde
   rien d'une bibliothèque d'extension : ni liste, ni import map, et dans sa CSP que l'adresse du mode CDN.
5. Dependabot surveille la liste de chaque app et celle de GFS (`npm` : versions et failles), et les sous-modules
   (`gitsubmodule` : versions).
6. Un audit clone avec `--recurse-submodules`.

### 3.4 Interface (charte Grist Factory)

La charte complète est `contexte/charte-ui-ux-grist-factory.md` ; sa section 1 vaut pour tout widget et se lit en entier
avant toute interface. L'essentiel :

- Base de gris et **un seul bleu d'accent** ; rouge et ambre seulement pour un sens (erreur, attention). Toute couleur passe
  par les jetons de la charte (`--bg`, `--surface`, `--text`, `--accent`…), jamais en dur.
- **Une ambiance à la fois** (décision du 03/11) : le bleu et le gris d'origine sont l'ambiance par défaut (« Grist Factory ») ; la personne
  en choisit une autre, ou sa propre couleur, dans le menu « Réglages » de l'explorateur (ligne « Thème… »), et GFS comme ses apps suivent (contrats 5.2,
  point 10). Une ambiance redit les jetons de la charte (couleurs, mais aussi arrondis, traits, ombres, polices) : le code ne change
  pas, il lit toujours des jetons. GFS tient le contraste de 4,5:1 pour toute ambiance et toute couleur choisie. Dans l'explorateur de
  GFS, les couleurs des types de fichier et le trait de leurs icônes suivent aussi l'ambiance (décision du 04/11 ; section 6.5).
- **Accessibilité renforcée** (décision du 04/11, premier temps ; second temps livré le 10/11) : un interrupteur de la fenêtre « Thème », à part des ambiances, qui se combine avec n'importe laquelle et avec la couleur libre. Il pousse les couleurs de l'ambiance
  choisie jusqu'à 7:1 pour le texte et 3:1 pour le trait de chaque commande, passe les traits à 2 px (la barre de la ligne choisie à 6 px), retire la trame, les ombres, le filet, les dégradés, les halos et les capitales, et
  rend le texte d'état et de type (rouge, vert, ambre, bleu, orange) de la couleur du texte de la page : la couleur reste à l'icône, et le mot dit toujours l'état ou le type. « Revenir à Grist Factory »
  le laisse allumé : c'est un besoin, pas un goût. Le second temps, livré le 10/11, ne change que l'interface de GFS : le texte ne descend pas sous 14 px, chaque commande offre une cible de 36 px (une case de 22 px se coche aussi par son nom,
  qui fait 36 px), l'anneau de focus fait 3 px de la couleur du texte avec 2 px de la page entre lui et la commande, la page n'a plus ni transition, ni animation, ni défilement doux, la barre de la ligne choisie est une vraie
  bordure de 6 px. Les lignes de la liste mesurent 37 px au lieu de 28 : à 700 × 400 il en tient moins, et sous 900 px « Modifié » et « Par » s'effacent de la liste (ils restent dans la barre du bas). Le contraste forcé du système
  (« contraste élevé » de Windows) et le réglage « réduire les animations » valent, eux, pour toute ambiance, interrupteur allumé ou non.
- **Contraste de 4,5:1 au moins**, en clair comme en sombre : texte rouge en `--danger-ink` (jamais `--danger`), bouton
  plein à texte blanc en `--accent-solid`, texte d'accent sur fond teinté en `--accent-ink`.
- **Police du système** (`--font-ui`, qui commence par `system-ui`) ; jamais une police chargée depuis un autre site. Le
  thème sombre ne change que l'interface, jamais le contenu produit.
- **Icônes SVG au trait**, en `mask-image` ; ni emoji ni police d'icônes ; une icône = une fonction.
- **Grisé, jamais masqué**. On ajoute, on ne retire rien sans l'accord du porteur.
- **Fenêtres** sur une seule base (titre et boutons fixes, seul le contenu défile ; largeurs 400, 480 ou grande ; voile
  `--pp-scrim` ; clavier piégé dans la fenêtre). Saisies et confirmations par des fenêtres du widget, jamais `prompt()`
  ni `confirm()`.
- **Couches** : le dernier menu ouvert passe au-dessus (`Layers.raise`, jetons `--z-*`, aucun `z-index` en dur).
- **Tout choix** de colonne, de table, de modèle ou de fichier passe par la liste avec recherche.
- **Panneau de 700 × 400** ; vérifié à la vraie souris et au vrai clavier, en clair et en sombre, en français et en anglais.
- **Français et anglais dans le même lot** ; « modèle », jamais « template » ; pluriels par `{n|singulier|pluriel}` ; le
  vide d'une liste s'écrit « — Choisir … — ».
- Marque **Grist Factory** (jamais le nom d'un compte GitHub personnel) ; logo discret en haut à droite.
- **Un seul menu « Réglages »** (décision du porteur, 04/11) : la langue, le thème, la position de la barre et « À propos » sont réunis
  dans le bouton « Réglages » de l'explorateur (icône à curseurs, le dernier de la ligne du titre). « À propos… » dit la version de GFS,
  l'éditeur (Grist Factory), le site et la licence ; le logo, la présentation de l'auteur et le lien du dépôt public s'y ajouteront
  quand le porteur les donne. La barre flottante n'y gagne aucun bouton de réglage.

### 3.5 Performance

1. Ouvrir une app dans GFS ne doit pas se voir plus lent qu'ouvrir l'app seule : le coût d'un cadre de plus se mesure au
   prototype dans 700 × 400, et le seuil se fixe alors.
2. Une extension et ses bibliothèques ne se chargent qu'au premier usage, comme les moteurs d'export de Publipostage+
   aujourd'hui.

---

## 4. Architecture

### 4.1 Quatre couches

```
Kit commun ........ versionné, sans bibliothèque tierce
  référencé (sous-module) par
Apps .............. une par dépôt public, complète, autonome ; une liste unique de ses bibliothèques natives
  + Extensions .... fonctions à bibliothèque lourde : code dans extensions/ de leur app, bibliothèque à GFS
  référencées (sous-modules) par
GFS ............... courtier, explorateur, installation, références aux versions des apps ; porte les bibliothèques non natives
```

- Le kit n'importe rien. Une app importe le kit, jamais une autre app. Une extension importe son app et le kit, jamais une
  autre extension.
- GFS importe le kit et référence les apps ; il ne charge leur code que dans des sous-cadres.
- Une app seule, c'est son socle natif. Ses extensions ne s'activent que dans GFS.
- **Le code d'une fonction reste dans l'app, la bibliothèque non native est à GFS** (décision du 14/10) : le dépôt d'une app
  reste propre et auditable, sans la liste ni l'import map de la bibliothèque d'une extension ; sa CSP n'en garde que l'adresse du
  mode CDN (4.7).

### 4.2 Dépôts, adresses et publication

- **Dépôts de développement** (compte `lombre33`) : un par app, un pour le kit, un pour GFS. Noms : `grist-widget-GFS`
  pour GFS (créé le 14/10) ; `grist-factory-kit` pour le kit (créé le 21/10, public, GPL 3.0).
- **Dépôts publics** (organisation `grist-factory`) : fabriqués par un outil d'envoi comme `outils/depot-propre/` de
  Publipostage+ (il ne copie que ce qui se publie, refuse un prénom, un lien de session, un secret, et ne pousse jamais),
  puis poussés par le porteur depuis sa machine. Aucune session cloud ne pousse sur `grist-factory`.
- **Sous-modules** : GFS a un dossier `apps/<id>` par app, qui pointe sur un commit du dépôt de l'app ; chaque app a un
  dossier `kit/` qui pointe sur une étiquette du kit. Adresses `https://` de dépôts publics : ce sont les seuls que Pages
  récupère, sous-modules imbriqués compris.
- **Dépôt public de GFS** : chaque sous-module y pointe vers le **dépôt public** de l'app, à son étiquette publiée. Les
  commits d'un dépôt public ne sont pas ceux du dépôt de développement : l'outil d'envoi de GFS fait la correspondance.
- **GitHub Pages** construit le site de GFS avec ses sous-modules ; une app y est servie à `…/apps/<id>/`. Pages répond
  `Access-Control-Allow-Origin: *` et met en cache 10 minutes, sans adresse par version : tout fichier modifié monte son
  `?v=` dans la page qui le charge. Pages ne sert aucun fichier ni dossier dont le nom commence par « _ » ou « . ».
- **Mettre une app à jour dans GFS** : avancer sa référence (une ligne). Dans le dépôt de développement, chaque avance est un
  commit relu, car les apps y sont en chantier. Dans le GFS public, la référence va vers la version que le porteur a publiée
  dans le dépôt public de l'app : son push vaut feu vert et le dépôt public ne reçoit que des versions propres (décision du
  16/10, question 1). Dependabot le propose.
- **L'adresse vivante** d'une app (sa dernière publication, sans référence figée) sert seulement à un canal de test, jamais
  à un client dont le RSSI veut une version fixe.

### 4.3 Le courtier

**Ce que dit le code de Grist** (branche principale de `grist-core`, lue le 14/10 ; détail et lignes :
`faits-verifies.md`) :

- Grist crée le cadre du widget sans `sandbox` et n'accepte que les messages venus de ce cadre ; il répond par
  `postMessage(msg, "*")`.
- Le script d'API d'un widget envoie à `window.parent` et écoute `window.onmessage` sans vérifier l'expéditeur. **Une app
  dans un sous-cadre de GFS parle donc à GFS, qui relaie vers Grist, sans que l'app change.**
- L'accès (aucun, lecture de la table, complet) vaut pour tout le cadre : tout ce qui tourne dans le cadre de GFS a l'accès
  accordé à GFS. Seul le courtier peut restreindre une app.

**Ce qu'il fait** :

- **Relayer** l'API de Grist dans les deux sens. Le protocole est celui de `grain-rpc` 0.1.7 : `mtype` 1 = appel (`iface`,
  `meth`, `args`, `reqId`), 2 = réponse, 3 = erreur, 4 = message, 5 = prêt. Une app appelle `GristDocAPI@grist` (tables),
  `GristView` (lignes de la section), `WidgetAPI` (réglages de la vue), `CustomSectionAPI` (`configure`, mappage) et
  `CommandAPI` ; Grist appelle chez le widget `print` et `editOptions`.
- **Renuméroter** : GFS et l'app numérotent chacun leurs appels à partir de 1 ; le courtier donne un numéro unique à ce
  qu'il relaie et rend chaque réponse au bon cadre (déduit du protocole, à confirmer au prototype).
- **Filtrer** d'après le manifeste de l'app active :
  - lecture (`fetchTable`, `fetchSelectedTable`…) : seulement les tables lisibles déclarées ;
  - écriture (`applyUserActions`) : tout le lot est refusé si une action vise une table non déclarée, ou une table `_grist_*`
    non déclarée (comme Grist, qui rejoue un lot en entier ou pas du tout) ;
  - réglages de la vue : `getOption` et `setOption` ne touchent que les clés déclarées par l'app ; `setOptions` et
    `clearOptions` sont ramenés à ces clés (Form+ appelle aujourd'hui `setOptions` avec tout son objet) ;
  - `configure` (envoyé par `grist.ready()`) n'est pas relayé tel quel : GFS déclare lui-même l'accès de la section ; le
    mappage des colonnes d'une app se tranche au prototype.
- **Fournir ce que l'isolement retire** : le contexte (instance, document, page, section, langue, thème, lecture seule,
  extensions actives, raison de l'ouverture) à la place de `document.referrer` ; un stockage par app à la place de
  `localStorage` ; l'impression (`print` relayé à l'app active) ; les actions communes (section 5.2).
- **Ne parler qu'aux siens** : GFS n'accepte un message que si sa source est le sous-cadre de l'app active (la règle de
  Grist) ; côté app, le kit écoute par `addEventListener('message')` et vérifie `event.source === window.parent`. Jamais
  `window.onmessage =` dans une app : cette affectation remplacerait l'écoute du script d'API de Grist.
- **Messages propres à GFS** : sans `mtype` (le script d'API de Grist les ignore), ou par une interface `gfs` du même
  protocole. À choisir à l'étape des contrats.

**Une app active à la fois** par section GFS. Une app qui doit tourner en fond (Automation+) : une section à part pour
commencer, ou un sous-cadre gardé ouvert et caché (question 4, section 12).

### 4.4 L'explorateur

- C'est la seule fonction propre à GFS. Il lit, en lecture seule, les fichiers de chaque app installée d'après son manifeste
  (table ; colonnes de l'identifiant, du nom, du type, du dossier, de la date ; lignes réservées exclues).
- Ouvrir un fichier, c'est activer l'app sur ce fichier (action « ouvrir »). Il sert aussi en **mode choix** (action
  « choisir »), filtré par types : diapositives à réutiliser, modèles d'une règle, tableau de bord à insérer.
- Il montre aussi les **PDF que GFS garde lui-même** (`GFS_Fichiers`, contrats 6.6) : « Nouveau > Importer > PDF », « Lire » à la place d'« Ouvrir » quand une app du catalogue lit ce type (une extension de l'app, grisée tant qu'elle manque), « Télécharger » sinon et toujours dans le menu de la ligne. Ceux qu'une app y range (ses exports en PDF, 5.4 point 9) y sont aussi, avec le nom de l'app dans la colonne « Origine » de la table.
- Le rangement commun (dossiers, favoris) tient dans **une seule table de GFS** (nom proposé : `GFS_Rangement`), créée
  seulement avec l'accord de la personne (la question « Créer les tables du widget dans ce document ? » de Publipostage+,
  reprise par le kit). Sa forme s'écrit avec les contrats.
- Interface : la maquette et la page « Parcours » (`maquettes/`). Volet des dossiers à gauche (172 px ; 132 px de 520 à 699 px de large), liste à droite (Nom, Type, Poids, Modifié, Par ; sous 600 px de large, sans Modifié ni Par) ;
  sous 520 px de large environ, le volet se replie et il reste le fil d'Ariane ; Ouverts, Récents et Favoris toujours visibles (**Ouverts** : les huit derniers fichiers que GFS a ouverts dans une app, pour y revenir d'un double-clic ; en mémoire, rien d'écrit ; demande du porteur du 04/11 ; la liste est aussi sur la barre flottante, 5e bouton « Fichiers ouverts », choix du 11/11 : contrats 6.4, point 14) ;
  vignettes plus tard (d'abord icône du type et deux lignes de début de texte).
- Le **poids** (demande du porteur du 04/11 : une instance de Grist limite l'ensemble des documents à 15 Go) : chaque fichier, chaque dossier (la somme de ses fichiers) et le pied de fenêtre (la somme de ce que la liste montre) disent leur poids estimé en o, Ko, Mo ou Go (1 Ko = 1 024 o) ; la colonne se trie dans les deux sens. C'est une estimation faite avec ce que GFS lit déjà (contrats 2.4, point 5), jamais ce que Grist compte pour sa limite. La case « + pièces jointes » du pied de fenêtre (livrée le 04/11) ajoute au total les pièces jointes du document que nul fichier de l'explorateur ne cite (comptées comme Grist les compte ; grisée avec sa raison quand GFS ne peut pas les lire ; faits vérifiés, 39). **Cochée par défaut** (demande du porteur du 25/11) : la table des pièces jointes se lit derrière la liste, à l'ouverture de l'explorateur et seulement tant qu'il se voit (une table de métadonnées, pas le contenu des pièces) ; la personne peut la décocher, GFS ne retient pas ce choix d'une ouverture de la page à l'autre ; sans l'accès complet, elle reste décochée et grisée, et rien ne se lit (faits vérifiés, 172).
  Les **tables liées** (lot 3, livré le 04/11) : un fichier compte aussi les lignes d'une autre table de l'app qui le suivent par une clé, déclarées dans le manifeste (`poids.liees`, contrats 2.4) ; Publipostage+ en a une, les versions d'un modèle (`Publipostage_Versions`, par `Jeton`), lue avec les fichiers à chaque ouverture (moins de 0,4 s de plus pour 3 Mo, le plafond de l'app ; faits vérifiés, 41). Form+ : les réponses vont dans les tables que la personne choisit, il n'y a pas de lien fixe à compter (carte de décision posée au porteur).
  La fenêtre **« Poids du document »** (lot 4, livré le 04/11) : le total du pied de fenêtre est un bouton ; un clic ouvre une fenêtre qui dit l'estimation de la liste, puis ce que Grist garde réellement, lu dans sa base : le fichier entier, les tables, les pièces jointes (leur poids comme Grist les compte, puis ce que le fichier en garde ; un stockage externe en garde 0 o), l'historique des modifications et le reste, avec le poids exact de chaque table, lues l'une après l'autre (Grist coupe toute lecture de plus d'une seconde). Rien n'est écrit. Sans le droit de tout copier, la fenêtre reste, grisée, avec sa raison ; l'estimation demeure. Aucun « x % de 15 Go » : ce que la limite compte n'est pas lisible depuis un widget (contrats 2.4, point 5, et 6.6, point 14 ; faits vérifiés, 43).
  Le **message d'erreur du poids** (demande du porteur du 25/11, choix « Le fichier entier du document », puis sa précision du même jour : la limite est celle de **La Suite numérique de la DINUM, 15 Go pour tous ses services**,
  pas pour Grist seul) : GFS lit le poids du fichier entier du document 5 s après son départ, puis toutes les 30 min, **dans une instance de La Suite numérique seulement** (l'adresse que Grist donne au document est sous
  `numerique.gouv.fr` ; ailleurs, rien ne se lit et rien ne paraît). **Au-delà de 12 Go, un bandeau rouge en tête de l'explorateur dit « Ce document pèse 12,4 Go. La limite de 15 Go de La Suite numérique est partagée par tous
  ses services : au-delà, les autres apps risquent d'être bloquées. »**, avec un bouton qui ouvre la fenêtre « Poids du document ». GFS avertit avant la limite, pour ne pas bloquer les autres services ; il ne bloque rien ; qui ne
  peut pas tout copier dans le document (un éditeur d'un document à règles d'accès) ne le voit pas. Le total de La Suite (les autres documents, les autres services) reste illisible depuis un widget : le seuil est celui d'un
  document, et il laisse 3 Go aux autres usages. La règle des 15 Go n'est écrite sur aucune des pages publiques lues (contrats 6.6, point 14 ; faits vérifiés, 154 et 156).

### 4.5 Le kit commun

- **Contenu** : accès à Grist (une fabrique paramétrée par un espace de noms, comme `shared/grist-api-core.js` de Slides+),
  traduction (`I18n.t` et ses pluriels), thème et jetons de la charte, fenêtres (`ModalBase`, `Dialogs`), liste avec
  recherche, empilement des couches (`Layers`), consentement à la création des tables, rappel « Enregistrer » des réglages
  de la vue, registre des extensions et dessin du grisé, client du courtier (contexte, stockage, actions), garde « préserver
  l'inconnu », gabarit de CSP, outil de la liste des bibliothèques.
- **Règles** : aucune bibliothèque tierce ; versionné par étiquettes ; chaque app le **référence** en sous-module (`kit/`),
  sans copie. Un changement du kit est une nouvelle version ; Dependabot propose ensuite la mise à jour dans chaque app.
- **Seul et dans GFS** : chaque fonction du client du courtier a un repli quand l'app tourne seule (contexte lu dans Grist,
  stockage du navigateur dans un `try/catch`, « choisir » par la liste avec recherche, actions vers une autre app grisées
  avec le texte commun).
- **Point de départ** : extraire de Publipostage+, le code le plus mûr et déjà conforme à la charte. Premier client :
  **Form+** (choix du porteur, 16/10 : Automation+ est trop éloigné du périmètre de Publipostage+), puis Publipostage+,
  Automation+, Grist-BI. Relevé du 14/10 (`d3c8475`) : Form+ est une preuve de concept d'environ 2 300 lignes en modules ES,
  sans bibliothèque (un script de QR code à lui), mais sans traduction (français seul), avec les fenêtres du navigateur
  (`prompt` et `confirm`) et sa propre palette : l'étape 3 les lui apporte, au lieu de seulement remplacer des copies comme
  chez Automation+.
- **V0.1 (21/10)** : dépôt `lombre33/grist-factory-kit`, version `v0.1.0` (commit `54c48f3`, mode d'emploi : son
  `README.md`). Au périmètre de ce que demande le premier client : les jetons de la charte (clair et sombre), le thème, la traduction français / anglais
  avec ses pluriels, les fenêtres (`ModalBase.create`), les saisies et confirmations (`Dialogs`), les couches (`Layers`) et
  deux petits outils (`h`, et une garde « un module, une adresse »), en modules ES et deux feuilles de style, sans
  bibliothèque. Mesuré : 38 essais sous Node et plus de 200 vérifications dans Chromium à 700 × 400, à la vraie souris et au
  vrai clavier, en clair et en sombre, en français et en anglais, sous la CSP d'une app hébergée. Le reste de la liste
  ci-dessus vient par lots, quand une app en a besoin : le client du courtier (contexte, stockage par app, identité), la
  liste avec recherche et les icônes, le texte commun du grisé, `ModalBase.adopt` (que Publipostage+ emploie) ; l'outil des
  bibliothèques est celui de l'étape 4. Essayé sur une copie de Form+ (`2c0ee50`) : sa suite de 536 essais reste verte en
  français et en anglais ; la consigne est la 005. Appris : la couleur qu'une personne choisit pour son formulaire se pose
  sur la zone du formulaire, jamais sur `<html>`, sinon elle gagne l'écran du concepteur et les fenêtres du kit.
- **Livrée le 21/10 : Form+ tourne avec le kit** (consigne 005 faite à `952fe4c`, relue et mesurée par GFS) : `kit/` est un
  sous-module au commit `54c48f3`, ses jetons, ses fenêtres, son thème et sa traduction française et anglaise viennent du kit,
  plus de `prompt` ni de `confirm` ; ses 542 essais passent en `fr-FR` et en `en-US` (rejoués par GFS) ; son widget, posé tel
  quel dans un vrai Grist à 700 × 400, passe 25 vérifications par combinaison (français et anglais, clair et sombre), sans
  échec. Restent : l'étiquette `v0.1.0`, que le porteur pose (le cloud de GFS ne pousse pas d'étiquette) ; deux ombres en dur
  chez Form+ (consigne 006) ; le client du courtier, la liste avec recherche et le texte commun du grisé, qui viennent par lots.
- **V0.2 (21/10, soir) : le client du courtier** (choix du porteur, « Dans le kit ») : `js/gfs-link.js`, commit `c0c8660`,
  d'après celui de Publipostage+ (`487d66b`), avec la barre de GFS et le stockage par app : le contexte, l'ouverture et l'appel
  « ouvrir », la langue, la barre, les choix de la personne, les extensions et « installer » ; seule, l'app ne parle à personne.
  Mesuré : 56 essais sous Node, dont 18 pour le lien, et 209 vérifications dans Chromium, dont le cadre d'une app isolé comme
  chez GFS face à une page qui joue GFS. Form+ le reprend par la consigne 010 ; GFS ouvre alors sa porte « ouvrir ». Restent
  hors du lien : l'identité, « choisir » et « insérer ». L'étiquette `v0.2.0`, comme la `v0.1.0`, est à poser par le porteur.
- **V0.3 (03/11) : les liens entre apps** (carte du porteur, « Construire maintenant ») : `GfsLink.choose` (faire désigner un fichier d'une
  autre app dans l'explorateur de GFS) et `GfsLink.openFile` (l'ouvrir plus tard), commit `9d17844`, pour Tuesday d'abord. L'app garde la clé
  `{ app, id, type }` ; un fichier disparu, une app non débloquée ou une demande mal formée rejettent avec leur code (`GFS_INTROUVABLE`,
  `GFS_ANNULE`, `GFS_REFUSE`). Mesuré : 60 essais sous Node, dont 22 pour le lien, 212 vérifications dans Chromium, et, dans un vrai Grist avec
  GFS, `run-liens-kit.mjs` (12 vérifications par combinaison). Restent hors du lien : l'identité et « insérer ». L'étiquette `v0.3.0` est à
  poser par le porteur, avec la `v0.1.0` et la `v0.2.0`.
- **V0.4 (03/11) : l'identité** (carte du porteur, « Aux apps qui le déclarent ») : `GfsLink.identity()` (l'adresse e-mail de la personne, `{ email }`, ou `null`) et `GfsLink.onIdentity(rappel)` (rappelé à l'arrivée du contexte et quand GFS apprend l'adresse en cours de session), commit `a793837`. Seule, l'app n'a pas d'identité par le kit : `null`, elle garde sa propre sonde. Mesuré : 62 essais sous Node, dont 2 pour l'identité, et, dans un vrai Grist avec GFS, `run-personne.mjs` (34 vérifications par combinaison). Restent hors du lien : « insérer ». L'étiquette `v0.4.0` est à poser par le porteur, avec les trois précédentes.
- **V0.5 (03/11) : le sélecteur de couleur** (choix du porteur : la couleur libre du thème se choisit avec le même outil que dans les documents) : le menu de couleur et la fenêtre « Couleur personnalisée » de Publipostage+ (`js/color-palette.js`, `js/color-dialog.js`, `js/color-math.js`, `js/color-strings.js`, `css/color-picker.css`) passent au kit, commit `4d7f556`, pour que GFS (la couleur libre de son thème) et les apps aient les mêmes, sans copie ; les rangées de couleurs gardées sont à l'app (en lecture seule quand elles viennent d'ailleurs), les couleurs passent par le CSSOM. Mesuré : 79 essais sous Node, dont 17 pour le sélecteur, 600 vérifications dans Chromium (390 sur sa page d'essai, à la vraie souris et au vrai clavier, en clair et en sombre, en français et en anglais), et, dans un vrai Grist avec GFS, `run-theme.mjs`. L'étiquette `v0.5.0` est à poser par le porteur, avec les quatre précédentes.
- **V0.6 (03/11) : l'ambiance de GFS** (suite du choix du porteur du 03/11 : un seul thème pour GFS et toutes ses apps) : ce qui pose l'ambiance sur la page d'une app est écrit une fois dans le kit, pas dans chaque app. `GfsLink.ambiance()` et `onAmbiance(fn)` donnent le message lu (`js/ambiance-message.js` : les dix-neuf jetons de couleur de chaque mode et les trente-sept de forme, `#rrggbb`, rien qui sorte de sa déclaration). **Deux voies, une seule pose** : `Ambiance.start()` (`js/ambiance.js` du kit) pour une app qui a le lien du kit, et `createAmbiance({ link, isDark })` (`js/ambiance-pose.js`, qui ne connaît aucun lien) pour une app qui garde le sien, comme Publipostage+ avec ses réglages ; la pose, la même, pose les jetons sur `<html>` par le CSSOM, suit GFS et le mode de l'app (son thème, celui de Grist, le système) et retire ce qu'elle avait posé sur `null`. Deux liens dans un même cadre numéroteraient chacun leurs appels depuis 1 et se prendraient les réponses : d'où la seconde voie (lu dans le code, non mesuré). Commit `8afa569`. Mesuré : 101 essais sous Node, 606 vérifications dans Chromium (6 de plus, cadre isolé sous la politique d'une app hébergée), et, dans un vrai Grist avec GFS, `run-ambiance-kit.mjs` (sonde N, une app écrite avec le kit : 18 vérifications par combinaison, rejouées sur ce commit). Un essai de GFS (`test/theme.test.mjs`) accorde les listes de jetons du kit avec celles du moteur de GFS et vérifie que le kit lit chaque message de GFS sans rien perdre. L'étiquette `v0.6.0` est à poser par le porteur, sur `8afa569`, avec les précédentes ; le calendrier, prévu en 0.6.0, passe en 0.7.0.
- **V0.8 (04/11) : le calendrier** (carte « Kit commun », voie A, 03/11 ; « Oui, maintenant » du porteur, 04/11) : le module de Calendar+ (version 2 avec les heures, `531e0cd`) est rangé dans le kit : `js/calendrier/` (`index.js`, `noyau/`, `vue/`, `lien-kit.js`, son seul lien au kit : `h` et `createI18n`) et `css/calendrier.css`, qui ne porte que des jetons, si bien que l'ambiance de GFS la suit. `creerCalendrier({ onOuvrir, onDeplacer, onAjouter, onEtat })` rend `{ element, definir({ lignes, options }), aller, aujourdhui, detruire }` : le mois, la semaine et le jour, le glisser-déposer HTML5 pour changer le jour ou l'heure (des `<div role="button" draggable>` et non des `<button>`, que Firefox avant la 147 ne laisse pas glisser), le plateau « Sans date », la saisie rapide ; le module ne parle jamais à Grist. Rangé sans rien changer pour l'hôte, sauf deux chemins dans `lien-kit.js` et quatre choses que les essais ont montrées (Échap qui levait une erreur dans Chrome, la casse du titre de la liste d'un jour, `creerCalendrier` coupée en quatre pour le seuil de 80 lignes de l'outil d'audit, l'effet du dépôt de la grille horaire que Firefox a montré). Commits `e442f11` à `336baf4`. Mesuré : 187 essais sous Node, 687 vérifications dans Chromium (sur la page d'essai du kit, sous la politique d'une app hébergée, à 700 × 400, à la vraie souris), dans un vrai Grist avec GFS `run-calendrier-kit.mjs` (sonde ZC, une app écrite avec le kit : 41 vérifications et un constat par combinaison, quatre combinaisons) et sous Firefox 159 sans écran (`test/mesures-calendrier.mjs`) : le départ du glisser et l'accueil de la cible, **pas le dépôt**, qu'aucun banc sans écran n'achève (faits vérifiés, section 25). Consignes 011 (Tuesday monte le module du kit) et 012 (Calendar+ retire sa copie). L'étiquette `v0.8.0` est à poser par le porteur, avec les précédentes. Qui écrit dans le kit ensuite : seul GFS, sur demande de l'app (006, point 6).

### 4.6 Les extensions

| Extension | App | Où on en est (14/10) |
|---|---|---|
| Graphique | Publipostage+ | Existe : ≈ 820 lignes, 3 fichiers ; 4 fichiers le citent. Plotly, chargé au premier graphique, passe à GFS (4.7). **C'est le pilote.** |
| Diapositives (type « présentation ») | Publipostage+ | Conçu : une diapositive est une page 16:9 du même éditeur, bande de miniatures, « Présenter », « Réutiliser » (`contexte/etude-slides-explorateur-parcours-2026-10-12.md`, sections 3 et 4) |
| Écriture en temps réel | Publipostage+ | Essai isolé en ligne (`prototypes/edition-live/` du dépôt) : TipTap et Yjs, transport par une table Grist, ≈ 90 ms d'un cadre à l'autre quand la table est celle de la section ; dans GFS, la table du direct est une autre table que celle de la section : Grist ne la pousse pas, l'app la relit toutes les 250 ms, 125 ms de plus en moyenne (contrats 5.5) ; six bibliothèques en un seul fichier assemblé (4.7) ; impact : `contexte/edition-live-impact-2026-10-13.md` |
| PowerPoint et formats Office | Publipostage+ | À l'étude : cadres libres d'abord ; import par le convertisseur d'OnlyOffice en WebAssembly (licence AGPL à lire) ; étude sur cinq vraies présentations proposée |

- Une extension **déclare ses points d'entrée** (bouton, ligne de menu, type de fichier, export) ; le socle de l'app dessine
  le grisé. Un seul code pour tous : dans la maquette du 12/10, une seule extension absente touche huit endroits.
- Absente, une extension ne fait rien disparaître : ce qu'elle a créé reste enregistré et s'affiche grisé.
- **Le code d'une extension reste dans le dépôt de son app ; sa bibliothèque est portée par GFS** (4.7). L'extension la reçoit
  de GFS quand elle est active, et ne la nomme ni dans la liste, ni dans l'import map de l'app ; la CSP de sa page n'en garde que
  l'adresse du mode CDN.

### 4.7 Dépendances : CDN par défaut, vendorisé pour les RSSI

- **Deux listes, aucune copie permanente.** Celle de l'**app** : un `package.json` à la racine, versions exactes, pour ses
  bibliothèques natives. Celle de **GFS** : les bibliothèques non natives, celles des extensions. Pour Publipostage+, la liste
  de l'app existe déjà (`dev-tests/.offline-cache/package.json`, 45 paquets), tenue à la main à côté de l'import map et de la
  CSP ; Plotly, la bibliothèque du graphique, en sort et passe à la liste de GFS.
- **La partie dépendance d'une extension est à GFS** (décision du porteur, 14/10, pour que les dépôts des apps restent
  propres et auditables). L'extension déclare dans son entrée du manifeste ce que son code exige (un identifiant et une
  version exacte, par exemple `plotly` 2.13.2) ; GFS tient la liste, les adresses CDN et leurs empreintes et la version
  vendorisée, et donne à l'extension active la source à charger ; l'adresse que la CSP de la page de l'app doit laisser entrer, en
  mode CDN, est celle de son catalogue. Le code qui se sert de la
  bibliothèque (la façon dont Publipostage+ gère ses graphiques) reste dans l'app. L'app n'a pas à connaître l'adresse : elle
  demande la bibliothèque à GFS par son `GFS-ETAT.md` et ne pousse jamais dans le dépôt de GFS (décision du porteur, 14/10 ;
  `consignes/LISEZ-MOI.md`, « Demander à GFS »).
- **Natif ou non** : une bibliothèque est native quand l'app ne marche pas seule sans elle. Confirmé par le porteur (14/10) :
  l'éditeur et les exports restent natifs, avec leurs bibliothèques dans la liste de l'app.
- **Un outil en tire** : les adresses CDN et leurs empreintes SRI, l'import map, la CSP du mode CDN, le miroir des tests, et
  la **version vendorisée** (fichiers téléchargés, empreintes vérifiées, licences listées dans `NOTICE`, CSP
  `script-src 'self'`). L'outil du kit le fait pour la liste d'une app, celui de GFS pour la liste de GFS. Les fichiers
  produits sont commités : la page servie n'a besoin d'aucune construction.
- **La version vendorisée** se fabrique à chaque version, jamais retouchée à la main. Elle se livre en archive à héberger
  chez soi, ou à une adresse à part ; jamais comme deuxième page d'entrée du même dépôt public (l'outil d'audit
  additionnerait les deux). Pour les bibliothèques de GFS, elle se fabrique de même depuis la liste de GFS, jamais comme une
  copie permanente de son dépôt.
- **Le choix CDN ou vendorisé d'une extension se fait dans GFS**, à son activation (V0.2 du prototype). Mesuré à l'étape 2
  (question 11, répondue le 14/10 : « CDN d'abord ») : la copie de GFS passe sous `script-src 'self'` sans que l'app nomme rien ;
  le CDN ne passe que si la CSP de la page de l'app laisse entrer son adresse, car GFS ne peut imposer aucune politique à un
  sous-cadre. Chaque app qui accueille une extension nomme donc dans sa CSP l'adresse du catalogue de GFS (contrats 2.6 et 5.2).
- **Une faille** se corrige pareil dans les deux modes : en changeant de version dans la liste, puis l'outil régénère tout.
  Dependabot (`npm`) donne les alertes et propose les mises à jour de sécurité.
- **Le CDN de la suite est jsDelivr ; son secours est la copie figée de GFS** (décision du porteur, 25/11 ; faits vérifiés 163, 164
  et 167). Mesuré : les octets de jsDelivr sont ceux de l'archive npm (21 fichiers sur 21, l'empreinte que le CDN publie concorde), ce
  que cdnjs ne tient pas pour tous (15 adresses sur 23, dont une variante minifiée par lui) et que unpkg ne permet pas de recouper ; le contrôle du
  lundi relit les adresses du catalogue et les signatures de npm (3.2.2). Le secours n'est pas un autre CDN : la copie de GFS passe sous
  `script-src 'self'` sans que l'app nomme rien. **Livré le 25/11 (« oui très bien, copie figée en back-up », faits vérifiés 170)** : le champ `secours`
  du contexte et de l'événement `extensions` (contrats 5.2, point 14) et l'aide du kit 0.31.0 (`loadScript`, CDN d'abord, la copie sur erreur ou après 3 s).
- **esm.sh** quitte la suite (choix du porteur, 25/11) : il reconstruit ses fichiers, aucune empreinte n'y est possible, et c'est là que
  sont les 69 bloquants de l'audit de Publipostage+ du 04/10. Le `+esm` de jsDelivr fabrique aussi ses fichiers (mesuré le 25/11 : 55
  fichiers pour TipTap, mais pas les octets de npm, et jusqu'à sept copies de ProseMirror, faits 168) : seule une copie se vérifie.
  TipTap et ProseMirror sont **construits une fois** (la copie de l'app), et la même copie est servie par l'app (copie figée, aucune adresse
  externe) ou par jsDelivr depuis le dépôt dédié à un commit épinglé (adresse à préfixe, empreinte de la copie). Étape 1, livrée côté GFS :
  la copie est le seul mode (kit 0.30.0, « CDN » grisé dans la fenêtre des apps) ; étape 2 : le service par jsDelivr, après le dépôt dédié.
- **Un fichier assemblé quand les bibliothèques d'une extension doivent partager l'éditeur de l'app** (choix du porteur, 16/10,
  écriture en direct de Publipostage+) : GFS construit un seul fichier module, empreinte comprise, qui laisse en noms nus l'éditeur
  natif de l'app (une seule copie de ProseMirror : avec deux, le curseur des autres disparaît sans erreur). L'app n'en nomme aucun
  paquet. La copie de GFS d'abord ; depuis le 19/10 (choix du porteur), le CDN est jsDelivr, qui sert ce fichier depuis le dépôt public de
  GFS à un commit complet épinglé dans la liste de GFS (contrats 2.6, points 8 à 11). L'adresse suit le dépôt : celle du dépôt de
  développement aujourd'hui, celle du dépôt public définitif (question 5) quand il existera, par une consigne à chaque app.
- **Étape 4, livrée côté GFS (10/11)** : l'outil est dans le kit (0.16.0, `kit/outils/bibliotheques.mjs`, mode d'emploi : son `README.md`). D'après le `package.json` d'une app (versions exactes, section `gfs`), il écrit le
  catalogue (l'adresse de CDN et l'empreinte de chaque script : jsDelivr octet pour octet depuis l'archive npm, une autre adresse prise une fois sur son CDN), la carte d'importation, le `script-src` de la politique (les
  adresses du catalogue et l'empreinte de chaque script en ligne, la carte comprise), les empreintes que le code écrit à côté de ses adresses, et le miroir des essais ; `--verifier` relit tout sans réseau, `--verifier-cdn`
  compare au CDN réel. L'outil de GFS pour sa propre liste d'extensions reprend ses primitives (l'empreinte, un fichier de paquet, la comparaison au CDN). **Mesuré sur une copie de Publipostage+ (`ac9b86d`)** : politique, carte,
  empreintes du code et miroir se refont depuis la seule liste, le miroir étant identique octet pour octet à celui de son `build.mjs` (faits vérifiés 80) ; Dependabot surveille la liste de GFS depuis le 10/11. **Reste** :
  l'adoption par Publipostage+ (consigne 063), la question 2 (TipTap : esm.sh ou un fichier figé), la copie vendorisée d'une app et le fichier assemblé d'une app (l'assemblage reste à GFS).
- **Le script d'API de Grist** vient de `docs.getgrist.com` dans les deux modes (validé par la DINUM d'après le README
  d'Automation+).

Exemple de réglage Dependabot pour le dépôt de GFS (à adapter) :

```yaml
version: 2
updates:
  - package-ecosystem: "gitsubmodule"   # avance les références aux apps et au kit
    directory: "/"
    schedule: { interval: "weekly" }
  - package-ecosystem: "npm"            # liste des bibliothèques non natives, portée par GFS
    directory: "/"
    schedule: { interval: "weekly" }
```

---

## 5. Contrats (brouillon v0)

À écrire au propre en premier (étape 1 du plan) et à faire relire par le porteur avant tout code. Ce qui suit est le point
de départ, pas la version finale.

### 5.1 Le manifeste `gfs.json`

Un fichier `gfs.json` à la racine du dépôt de chaque app. Pas `manifest.json` : ce nom est celui des catalogues de widgets
de Grist, que l'outil d'audit lit comme des pages d'entrée.

| Champ | Contenu |
|---|---|
| `contrat` | Version du contrat GFS que l'app suit (GFS refuse, en la grisant, une app d'une version de contrat qu'il ne connaît pas) |
| `id`, `nom`, `version` | Identifiant court (`publipostage`), nom affiché en français et en anglais, version de l'app |
| `entree` | La page d'entrée (`index.html`) |
| `tables` | Le préfixe des tables possédées (`Publipostage_`) |
| `fichiers` | Pour chaque table de fichiers : la table, les colonnes (identifiant, nom, type, dossier, date), les types (valeur, nom, icône, famille de couleur) et les lignes à exclure (lignes réservées) |
| `reglages` | Les clés de réglages de la vue que l'app lit et écrit |
| `permissions` | Accès demandé ; tables lues ; tables écrites ; tables `_grist_*` écrites, avec la raison |
| `extensions` | Pour chacune : identifiant, nom, texte, poids, dossier, points d'entrée, bibliothèques exigées (identifiant et version exacte, sans adresse : elles sont à GFS) |
| `dependances` | Le chemin de la liste des bibliothèques natives de l'app (`package.json`) |
| `actions` | Ce que l'app accepte : « ouvrir » (types), « choisir » (types qu'elle sait montrer), « insérer » (ce qu'elle sait produire et recevoir) |

Exemple pour Publipostage+, d'après son code au 14/10 (`main` 92ecd58) :

```json
{
  "contrat": 0,
  "id": "publipostage",
  "nom": { "fr": "Publipostage+", "en": "Publipostage+" },
  "version": "1.0.0",
  "entree": "index.html",
  "tables": { "prefixe": "Publipostage_" },
  "fichiers": [{
    "table": "Publipostage_Modeles",
    "colonnes": { "id": "id", "nom": "Nom", "type": "TypeModele", "date": "DateModif" },
    "typeParDefaut": "document",
    "types": [
      { "valeur": "document", "nom": { "fr": "Document", "en": "Document" }, "couleur": "document" },
      { "valeur": "grille", "nom": { "fr": "Grille", "en": "Grid" }, "couleur": "grille" },
      { "valeur": "email", "nom": { "fr": "E-mail", "en": "Email" } },
      { "valeur": "macro", "nom": { "fr": "Macro-modèle", "en": "Macro template" } }
    ],
    "exclure": { "TypeModele": ["reglages"] }
  }],
  "reglages": ["modeleDeLaVue", "modeleSelonLigne", "droitsAcces", "dateDernierExport"],
  "permissions": {
    "acces": "full",
    "lit": ["*"],
    "ecrit": ["*"],
    "gristInterne": [{ "table": "_grist_Tables_column", "pourquoi": "colonne affichée d'une Référence créée par la galerie" }]
  },
  "extensions": [
    {
      "id": "graphique", "nom": { "fr": "Graphique", "en": "Chart" }, "dossier": "extensions/graphique/",
      "bibliotheques": [{ "id": "plotly", "version": "2.13.2" }]
    }
  ],
  "dependances": "package.json",
  "actions": { "ouvrir": ["document", "grille", "email", "macro"], "choisir": ["document", "grille"], "inserer": [] }
}
```

Publipostage+ lit toutes les tables (ses variables viennent de n'importe quelle table) et écrit hors de son préfixe sur un
geste de la personne (tables créées par la galerie, date du dernier export) : d'où `"*"`. Une app à portée étroite déclare
des listes courtes, et c'est là que le filtrage du courtier protège.

### 5.2 Les actions

| Action | Qui la demande | Ce qui se passe dans GFS | Ce qui se passe quand l'app est seule |
|---|---|---|---|
| **ouvrir** | l'explorateur, ou une app (« ouvrir ce fichier ») | GFS ferme l'app active si besoin (« fermer »), active l'app du fichier, lui passe le fichier et la raison de l'ouverture | l'app ouvre ses propres fichiers ; ceux d'une autre app sont grisés avec le texte commun |
| **choisir** | une app (réutiliser des diapositives, modèles d'une règle, tableau de bord à insérer) | l'explorateur s'ouvre en mode choix, filtré par types, et rend `{ app, id, nom, type }` ou rien si on annule | la liste avec recherche de l'app, sur ses propres fichiers |
| **insérer** | une app qui reçoit (un document reçoit un graphique de Grist-BI) | l'app qui fournit rend un **rendu portable** (image SVG ou PNG, ou une valeur) avec la référence de sa source ; l'app qui reçoit garde les deux | grisé, texte commun |
| **fermer** | GFS, avant d'activer une autre app | l'app répond « oui » quand elle peut fermer (après sa question d'enregistrement si besoin) ou « non » si la personne annule | sans objet |

Une app qui reçoit un rendu ne charge jamais le code de l'app qui l'a produit. Sans l'app source, le rendu reste affiché et
sa mise à jour est grisée. Une valeur simple (un chiffre) peut aussi se reprendre par la donnée, depuis la définition
enregistrée par l'autre app.

### 5.3 Les données

- Chaque app possède ses tables (préfixe déclaré) et n'écrit pas celles d'une autre, sauf contrat écrit.
- Schémas versionnés ; changements additifs seulement : jamais renommer ni supprimer une colonne.
- Tolérer les colonnes inconnues ; ne jamais écrire une colonne absente. Une seule `UpdateRecord` ou `AddRecord` sur une
  colonne inconnue annule tout le lot ; `AddColumn` sur un identifiant pris le renomme.
- Après un `AddTable`, relire l'identifiant réellement créé. Grist enlève les accents, remplace par « _ » tout ce qui n'est
  ni lettre ni chiffre, **retire les « _ » de tête**, met la première lettre en capitale, et numérote un nom déjà pris sans
  tenir compte de la casse (`Fournisseurs2`). Chaque `AddTable` crée aussi une page dans le document.
- Créer une table seulement avec l'accord de la personne, et préférer une ligne réservée d'une table existante (comme la
  ligne « réglages » de `Publipostage_Modeles`) à une table de plus.

### 5.4 Préserver l'inconnu

- Le socle de chaque app connaît la forme de tous ses objets, même ceux d'une extension absente. Un graphique dans un
  document ouvert sans l'extension s'affiche grisé et se réenregistre intact.
- Un type de fichier inconnu est listé grisé, jamais ouvert, jamais réenregistré, jamais proposé comme fichier de départ.
  Aujourd'hui Publipostage+ ouvre un type inconnu comme un document (`js/main.js`, `typeModeleOf`, ligne 330) et peut en
  faire son modèle de départ (`js/templates.js`, `canBeDocumentDefault`, ligne 451) : la garde se pose avant que quiconque
  écrive un nouveau type dans sa table (guide des apps, 2.2).

### 5.5 Les réglages de la vue

- Ils gardent ce qui se refait en un clic (le modèle de la vue, les règles d'ouverture, l'accès), jamais une définition
  (un formulaire, un graphe d'automatisation) : une définition vit dans une table.
- Chaque app déclare ses clés dans son manifeste ; les clés sont les mêmes seule ou dans GFS, et le courtier les transmet
  sans les renommer. Clés existantes gardées telles quelles ; toute clé nouvelle porte le préfixe de son app.
- Un réglage écrit par le widget n'est qu'un **brouillon** tant que la personne n'a pas cliqué « Enregistrer » dans Grist,
  et Grist ne prévient pas le widget de cet enregistrement (mesuré le 09/10 dans un vrai Grist). D'où le rappel
  « Enregistrer » du kit. Un widget ne doit jamais écrire un réglage sans geste de la personne : Grist afficherait
  « Enregistrer » pour rien.

### 5.6 Le contexte

- Une app ne déduit ni sa page, ni l'instance, ni le document de `document.referrer` ou de sa propre adresse. Elle les
  demande au kit, qui les lit dans Grist quand l'app est seule et auprès du courtier dans GFS.
- Raison de l'ouverture (« par la ligne… », « par la vue », « par le ★ », « à la main », « depuis l'explorateur ») : passée
  par GFS, affichée par l'app dans son coin d'état.
- Langue : celle que la personne a choisie dans GFS (sinon celle de Grist), donnée par le contexte et annoncée aux apps
  ouvertes par l'événement `langue` (contrats 5.2, point 6).
- Identité : l'adresse e-mail de la personne, donnée aux seules apps qui la déclarent (`permissions.identite`, avec leur raison) ;
  `null` pour les autres et tant que GFS ne la connaît pas (contrats 5.2, point 9).

### 5.7 Le stockage du navigateur

- Dans un sous-cadre à origine opaque, `localStorage` lève une erreur. Le kit offre un stockage par app : une lecture
  immédiate dans une copie en mémoire, remplie au démarrage (par le navigateur quand l'app est seule, par le courtier dans
  GFS), et une écriture qui suit.
- **Fait le 21/10** (le porteur l'a demandé tout de suite) : GFS garde les choix de chaque app dans son propre navigateur,
  un espace par app (1 Mo au plus), les mêmes dans tous les documents de la personne sur ce navigateur ; pas d'un
  navigateur ou d'un ordinateur à l'autre, et les onglets déjà ouverts ne sont pas prévenus (contrats 5.3). Cela ne
  touche pas au document : cela marche en lecture seule.
- **Décidé le 03/12** (règle du porteur : « pas de choix gardés dans le navigateur ») : ces choix sont rangés dans le document, une ligne
  du rangement par personne et par app (contrats 5.3 points 4 à 6, 6.4 point 17), et non plus dans le navigateur ; ce qu'il gardait avant
  sert de départ, sans être effacé. Un autre document a ses propres choix.
- Un choix gardé (thème, zoom, raccourcis) reste un confort : l'app marche sans lui.
- **Le thème non plus** (décision du 03/11) : l'ambiance et la couleur choisies sont un seul choix par personne, gardé par GFS dans son
  propre stockage (clés `gfs.theme`, `gfs.couleur` et, depuis le 04/11, `gfs.acces` pour l'accessibilité renforcée), que les apps lisent dans le contexte et suivent par l'événement `ambiance`
  (contrats 5.2, point 10). L'app seule garde ses couleurs. **Depuis le 14/12, le choix est gardé dans le document** (la ligne de la personne, comme celui des apps) et un
  administrateur peut poser un thème par défaut pour le document : le choix de la personne passe devant, puis celui du document, puis l'aspect d'origine (contrats 5.2, point 10).
- **La langue n'en fait plus partie** (décision du 20/10) : un seul choix par personne, gardé par GFS dans son propre
  stockage, que les apps lisent dans le contexte et suivent par un événement (contrats 5.2, point 6). L'app seule garde le
  sien.

---

## 6. Parcours et interface

### 6.1 Qui décide quoi

| | Décide | Précision |
|---|---|---|
| Grist | la page, la table, la ligne choisie, les droits | GFS et les apps les lisent ; ils n'y changent rien |
| GFS | les apps installées, l'app active, le lieu (fichier ouvert ou explorateur) | Une app active à la fois par section |
| L'app active | le fichier ouvert et son mode (édition, lecture) | L'espace de travail dépend du type du fichier, pas d'un onglet |
| Le document | les fichiers, le rangement, les réglages de la vue, les données | Les règles d'accès de Grist s'y appliquent ; un compte Lecteur est en lecture seule d'office |

### 6.2 Arrivée (proposition à valider avec les contrats)

1. GFS lit les apps installées dans `GFS_Rangement` (si la table existe) et les réglages de sa section : app de départ.
2. Sans app de départ, mais avec des clés de réglages qu'un manifeste déclare (la section servait à cette app seule), GFS
   ouvre cette app, sans rien écrire : c'est l'aller-retour sans perte. **Construit au prototype le 22/10** (décision du
   porteur, « comme avant GFS » : le modèle de la vue de Publipostage+, un document, une grille ou une présentation, s'ouvre
   à l'arrivée, comme dans l'app seule) : une clé compte quand elle a une valeur (`null` et le texte vide, par lesquels une
   app retire un choix, ne comptent pas) ; l'app doit être installée et l'accès que Grist a donné à GFS lui suffire ; avec
   deux apps servies par la section, GFS ne devine pas : l'explorateur. Contrats 7.4, point 7.
   **Complété le 04/11** (choix du porteur, « GFS lit sa table ») : une app qui garde sa vue dans une table du document, non
   dans les réglages (Automation+ 0.15.0 : la ligne `Workflow` de `Automation`), se déclare par `arrivee` dans son manifeste
   (contrats 2.5, point 4) ; quand aucun réglage de la section ne désigne une app, GFS lit cette table et ouvre l'app dont une
   ligne porte la table de la section. Un réglage de la vue parle toujours avant la table. Contrats 7.4, point 7.
   **Resserré le 12/11** (choix du porteur, « Seulement si un modèle est choisi », après une vue qui arrivait sur la page blanche de
   Publipostage+ sans aucun modèle choisi) : seules les clés qu'un manifeste dit « d'arrivée » (`reglagesArrivee`) désignent l'app.
   Pour Publipostage+ : le modèle de la vue et le modèle selon la ligne (un choix coupé, décoché, ne compte pas). Ses droits d'accès,
   la colonne de la date du dernier export et celle des pièces jointes ne disent pas quoi ouvrir : une vue qui n'a que ceux-là arrive
   sur l'explorateur. Sans `reglagesArrivee`, toutes les clés de l'app comptent comme avant (Automation+ : `workflow`). Contrats 2.5, point 5.
3. Sinon, une seule app installée : elle s'ouvre. Sinon : l'explorateur. *Pas codé au prototype : « une seule app
   installée : elle s'ouvre » (sans clé d'une app, l'explorateur, le plus prudent), ni le point 1 (rien n'écrit encore
   `gfs.depart`).*
4. L'app applique ensuite son propre ordre d'arrivée. Pour Publipostage+ : la ligne choisie si une règle la retient, puis le
   modèle de la vue, puis le ★ du document, sinon une page blanche (`js/main.js`, démarrage).
5. Une section neuve, sans rien : l'explorateur vide, qui propose « Installer une app ». Rien ne s'installe sans un geste.
6. **Après un rechargement de la page (décidé le 27/11, demande du porteur : « si un fichier d'app est ouvert, on rouvre le même fichier dans
   l'app ; si on était dans l'explorateur, on rouvre le même endroit »)** : ce point passe **avant** les points 1 à 5. Quand Grist recharge la page,
   ou qu'on la quitte pour une autre page de Grist et qu'on y revient, il reconstruit le cadre de GFS (mesuré, faits vérifiés 188). GFS retient donc,
   sur l'onglet seulement (`sessionStorage` du cadre, jamais dans le document ni dans la vue de Grist), où la personne en est : le fichier que GFS
   a fait ouvrir dans une app, ou l'endroit de l'explorateur (la vue, le dossier). Au démarrage : le fichier est rouvert, le même, dans l'app (comme
   un double-clic, raison `explorateur`, contrats 5.2, point 3) s'il existe encore dans la liste de la personne et si son app et son extension le
   permettent ; sinon l'explorateur s'ouvre avec une phrase qui dit pourquoi (jamais la page blanche que Publipostage+ montrerait d'un numéro
   absent) ; l'explorateur revient au même dossier (un dossier disparu ramène au dossier du dessus) ou à la même vue (Récents, Favoris, Partagés
   avec moi, corbeille) ; une app ouverte sans fichier connu (la fenêtre des apps, « Nouveau » pas encore écrit) se rouvre elle aussi, la même, sans fichier (23/12 : avant, c'était l'app
   des réglages de la vue qui s'ouvrait, Calendrier+ une fois réglée ; contrats 5.2, point 3). Sans souvenir (onglet neuf), pour une autre personne, ou sans accès complet : l'arrivée est celle des points 1 à 5, le
   réglage de la vue reste le départ d'un onglet neuf. La ligne « Rouvrir au rechargement » (Réglages ▸ Réglages avancés, allumée de départ) la
   coupe, et efface ce qu'elle retenait. **Limites dites** : GFS ne connaît que les fichiers qu'il a lui-même fait ouvrir (un modèle changé dans le
   sélecteur de l'app, ou un « Nouveau » pas encore enregistré, n'est pas retenu) ; la liste « Fichiers ouverts » repart vide ; un fichier rouvert
   suit le mode Lecture ou Édition de la vue ; ce qui n'était pas enregistré est perdu, comme à tout rechargement.

### 6.3 Navigation

- Deux lieux dans le cadre : **le fichier ouvert** et **l'explorateur** ; par-dessus, des fenêtres (réglages, questions).
- **L'explorateur remplace le cadre**, et « Retour » ou Échap ramène au même fichier, tel quel : le sous-cadre de l'app
  reste vivant, caché, pendant qu'on explore.
- **Dans Publipostage+, l'entrée est « Organiser »** (en tête du sélecteur de modèle, déjà là) : sa barre d'outils est gelée.
  Une app sans équivalent reçoit du kit une entrée « Fichiers » à la place que sa charte prévoit.
- **GFS pose en plus, par-dessus l'app, une petite barre de cinq boutons à icône seule** (« Fichiers », « Fichiers ouverts », « Apps et extensions »,
  « Table de travail » et « Position de la barre » ; **un sixième, « LanguageTool », quand la personne coche « Bouton LanguageTool » dans « Réglages » ▸ « Réglages avancés »** : il coupe ou rallume le correcteur du navigateur dans l'app, demande du porteur du 12/11, contrats 5.2, point 13), que la personne place où elle veut : à gauche (par défaut), en haut, à droite ou en bas. Elle ne
  prend la place de personne : le cadre de l'app reste plein, et chaque app laisse libre, aux quatre bords, la petite zone que la
  barre recouvre et que GFS lui dit (contrats 5.2, point 7). Décision du porteur, 21/10 (question 7, section 12) ; le 5e bouton, « Fichiers ouverts », est son choix du 11/11 (contrats 6.4, point 14).
- **Les réglages de GFS sont dans l'explorateur, pas sur la barre** : un bouton « Réglages » à icône seule, le dernier de la ligne du
  titre, ouvre « Langue », « Thème… », « Position de la barre » et « À propos… » (décision du porteur, 04/11 : « ok pour la capture 1 »,
  « pas d'ajout sur la barre flottante » : aucun réglage n'est sur la barre).
  **Depuis le 23/12 la barre posée sur une app reprend la barre des modules de l'explorateur** (audit de l'interface du 22/12, changement 2) : dix boutons dans le même ordre, en trois groupes (« Précédent », « Suivant » ;
  « Fichiers », « Fichiers ouverts », « Table de travail » ; « Apps », « Annuaire », « Guide », « Atelier PDF »), puis « Réglages », qui ouvre le même menu que dans l'explorateur ; « Position de la barre » y est une ligne et
  n'est plus un bouton (contrats 6.4, point 43).
- Ouvrir un fichier d'une autre app : « fermer » d'abord (section 5.2).
- GFS n'ajoute aucune étape à l'historique du navigateur : « Précédent » reste celui de Grist.
- Deux sections GFS dans une page sont deux cadres indépendants : elles ne se parlent que par la ligne choisie de Grist.

### 6.4 Grisé et passage d'une app seule à GFS

- Dans GFS, une fonction dont l'extension n'est pas active est grisée ; un clic ouvre « Installer » à la bonne ligne.
- Dans l'app seule, un clic ouvre une fenêtre qui dit quoi faire : **changer l'adresse dans le champ du panneau de droite de
  Grist**, jamais en choisissant GFS dans la galerie, qui remet l'accès à « aucun » et efface les réglages de la vue.
  Texte proposé, en français et en anglais : guide des apps, section 5.

### 6.5 Couleurs par type (explorateur seulement)

> Une seule exception (décision du porteur, 04/12) : la carte « Vitrine » de l'annuaire peut, sur une option éteinte au départ (« une couleur par champ »), colorer chaque champ de la carte avec l'une des sept teintes des dossiers (bleu, violet, orange, vert, turquoise, rouge, gris), par les jetons de ce tableau et jamais en dur ; le texte d'une pastille prend l'encre de la teinte (4,5:1).

Le tableau donne l'ambiance d'origine (Grist Factory) ; chaque autre ambiance accorde ces couleurs à son fond (plus bas).

| Type | Clair : icône · texte · fond de pastille · trait | Sombre : icône · texte · fond de pastille · trait |
|---|---|---|
| Document (le bleu d'accent) | `#2f6fed` · `#2558c4` · `#e8f0fe` · `#c7dbfd` | `#5b91f5` · `#74a3f7` · `#24324b` · `#35507d` |
| Grille | `#2e7d32` · `#1f6a24` · `#e7f4e8` · `#bfe0c2` | `#6cc57a` · `#8fd694` · `#16301a` · `#2c5a31` |
| Présentation | `#c7600a` · `#9a4a05` · `#fff0e0` · `#f6cc9d` | `#f0933e` · `#ffb06b` · `#3a2412` · `#6b4420` |
| PDF (gardé par GFS ; rouge carmin, décision du 04/11) | `#d32c4d` · `#af1a3c` · `#ffebeb` · `#f9cacb` | `#f37984` · `#ff989f` · `#422426` · `#733e42` |
| E-mail (violet, décision du 24/11) | `#8c57c9` · `#7243a5` · `#f3edfe` · `#decef8` | `#b68cf1` · `#c8a5fb` · `#312741` · `#574473` |
| Formulaire (Form+ ; rose framboise, décision du 03/12) | `#a3004e` · `#a3004e` · `#ffeff2` · `#ffd0da` | `#fda4d3` · `#fda4d3` · `#38202d` · `#63374f` |
| Rapport BI (Grist-BI ; or, décision du 03/12) | `#886b00` · `#7a6000` · `#fbf3dd` · `#ecddb5` | `#bfb60d` · `#bfb60d` · `#2c2a0e` · `#4d4a11` |
| Agenda (Calendar+ ; indigo, décision du 03/12) | `#3f38c6` · `#3f38c6` · `#f0f3ff` · `#d5dcff` | `#a4bbff` · `#a4bbff` · `#22283a` · `#3b4668` |
| Macro-modèle (trois feuilles, décision du 24/11) | l'icône prend le bleu du document, le vert de la grille et l'orange de la présentation ; texte et pastille neutres | idem |
| Les types des autres apps | neutres | neutres |

- Seulement dans l'explorateur : icône de la ligne, pastille du type, vignettes, barre d'information, menu « Nouveau »,
  filtre de type. L'éditeur et le sélecteur de modèle de Publipostage+ restent monochromes.
- L'icône et le mot du type vont toujours ensemble : la couleur ne porte jamais seule le type.
- Texte coloré à 4,5:1 au moins sur son fond, icône à 3:1, en clair et en sombre. Le vert ne désigne que la grille, jamais un
  état (« enregistré », « actif »).
- Type dont l'app ou l'extension manque : cadenas, pastille grise, aucune couleur.
- **Une couleur pour tous les types** (demande du porteur, 03/12 : Formulaire, Rapport BI et Agenda étaient encore gris) : un rose framboise, un or et un indigo, déclarés par le champ `couleur` du manifeste de chaque app (`formulaire`, `rapport`, `agenda`). La palette est pleine (l'écart de deux types y est d'au moins 0,1 dans OKLab, mesuré dans chaque ambiance, clair et sombre) : ces trois-là jouent donc aussi sur la clarté (framboise et indigo profonds en clair, rose et bleu pâles en sombre). **Le vert reste celui de la grille seule** : l'agenda n'est pas vert.
- **Le PDF est rouge** (décision du porteur, 04/11) : un carmin (teinte OKLCH 16°), à l'écart du rouge d'alerte (25°) pour qu'un PDF ne se lise jamais comme une erreur. Son dessin ne change pas (une page et des lignes) ; le mot « PDF »
  reste dans la pastille et le filtre de type.
- **Les quatre couleurs et le trait des icônes suivent l'ambiance** (décision du porteur, 04/11, après « ne faudrait-il pas adapter les icônes des types de fichier aussi au thème ? » ; elle lève la règle du 12/10, « les couleurs de type
  ne changent jamais d'une ambiance à l'autre »). Chaque ambiance (Pop, Papier, Brut ; « Comme Grist » garde celles de Grist Factory) a ses quatre couleurs, en clair et en sombre, dans un tableau de GFS (`js/theme/ambiance-types.js`, calculé avec le moteur OKLCH : le bleu, le vert,
  l'orange et le rouge se reconnaissent partout, seule leur nuance suit l'ambiance) ; la couleur libre (« La mienne ») ne les change pas. Le trait des icônes de type suit l'ambiance : Pop un peu plus rond, avec un remplissage doux ;
  Papier fin, à angles vifs ; Brut épais et carré (Enseigne, qui avait un halo, est retirée depuis le 01/12). Un fichier grisé n'a ni remplissage ni halo, un dossier garde son dessin. **Rien n'en va aux apps** : le message d'ambiance ne porte pas ces jetons
  (contrats 5.2, point 10), et la règle d'une couleur qui ne porte jamais seule le type tient pour chaque ambiance. **Avec l'accessibilité renforcée** (04/11), la page prend les couleurs d'origine de ce tableau (le message a l'`id`
  `renforcee`, sans couleur de type propre), le trait des icônes est celui d'origine, sans remplissage ni halo, et le texte du type et de la pastille est celui de la page (7:1) : la pastille est unie, à contour de 2 px, et le type se dit
  par l'icône colorée et par le mot ; l'icône tient 3:1 sur les fonds de chaque ambiance renforcée et de toute couleur libre (`test/ambiance.test.mjs`).
- **L'e-mail est violet et le macro-modèle a trois feuilles** (décision du porteur, 24/11, « Oui, les deux », après la demande de Publipostage+ qui voulait les mêmes icônes dans l'explorateur que dans l'app) : le violet est la
  cinquième famille (`email`, teinte OKLCH 300° à 315°, à l'écart du bleu du document, vers 250° à 265°, et du carmin du PDF), avec ses quatre jetons par ambiance, en clair et en sombre, comme les quatre autres. Le macro-modèle
  n'a pas de couleur à lui : son icône est faite de trois feuilles empilées, peintes du bleu du document, du vert de la grille et de l'orange de la présentation **de l'ambiance** (variables `--mc-1` à `--mc-3`, `css/explorer.css`) ;
  sa pastille et son texte restent neutres. Une ligne grisée garde une icône d'une seule couleur (le cadenas ; ailleurs, le trait au repos), et l'accessibilité renforcée garde les couleurs d'origine, le texte du type à 7:1.
  Le champ `couleur` du manifeste dit `email` ou `macro` (Publipostage+ les déclare).
- Contrastes mesurés pour les cinq ambiances et pour toute couleur libre : texte de type à 4,57:1 au moins, icône à 3,18:1 au moins (`test/ambiance.test.mjs`), et dans un vrai Grist, texte par texte (`labo/run-theme.mjs`).
- Couleur des types des autres apps (formulaire, automatisme, rapport BI, tableau de bord, projet) : neutre tant que le porteur n'en
  demande pas (question 8, section 12). Les jetons se déclarent dans le kit, jamais en dur.

### 6.6 Les maquettes : ce qu'elles montrent, ce qui a changé depuis

Dans `maquettes/` (autonomes, sans réseau ; détail dans `maquettes/LISEZ-MOI.md`) :

- `maquette-widget-suite.html` (12/10, v3) : le widget entier dans 700 × 400 (explorateur coloré par type, document, grille,
  présentation, tableau de bord), « Réutiliser », « Présenter », la fenêtre des modules et les fonctions grisées, thème clair
  et sombre.
- `parcours-widget.html` (12/10) : le schéma d'ensemble (qui décide quoi, cas d'arrivée, navigation, cadre en blocs gris,
  quatre choix de parcours).
- `maquette-explorateur-slides.html` (12/10, v1) : première version, cadres libres et explorateur d'origine.

**Ce qui a changé le 14/10** : les maquettes montrent une « Suite » faite de modules dans un seul widget. Depuis, GFS fait
tourner des **apps** dans des sous-cadres. Restent valables : l'explorateur, les couleurs, le parcours, le grisé, le
700 × 400. Change : la « fenêtre des modules » devient l'installation des apps et des extensions de GFS, et un type absent
renvoie à l'installation de son app.

### 6.7 Choix de parcours en attente (un défaut pris pour chacun)

1. **L'explorateur remplace le cadre ou s'ouvre par-dessus ?** Défaut : il remplace le cadre, « Retour » ramène au même
   fichier. (La maquette v3 le montre encore en fenêtre avec « Agrandir ».)
2. **Rien ne désigne de fichier : page blanche ou explorateur ?** Défaut, pour Publipostage+ seul : page blanche, comme
   aujourd'hui ; dans GFS : l'explorateur quand aucune app ne s'impose (6.2).
3. **Dossiers d'équipe en plus du rangement personnel ?** Défaut : personnel d'abord ; un dossier d'équipe se retiendrait
   sur le fichier, pas dans les préférences.
4. **Une page Grist peut-elle s'ouvrir sur un dossier ?** Défaut : non pour l'instant ; une page ouvre un fichier.

---

## 7. Aller-retour entre une app seule et GFS

Quatre conditions, toutes nécessaires :

1. **Changer l'adresse dans le champ du panneau de droite de Grist**, jamais par la galerie : le champ garde les réglages de
   la vue et l'accès, la galerie les efface (`CustomSectionConfig.ts` contre `CustomWidgetGallery.ts`).
2. **Les définitions dans des tables** (5.5). Aujourd'hui, passer par la galerie ferait perdre leur définition à Form+ et à
   Automation+.
3. **Le contenu inconnu gardé intact** (5.4).
4. **Les mêmes clés de réglages** seule ou dans GFS (5.5).

Au retour vers l'app seule : elle retrouve ses tables et ses réglages ; ce qui vient d'une extension s'affiche grisé et reste
enregistré ; la table de rangement de GFS reste dans le document, inutilisée.

Un test de bout en bout le vérifie dans un vrai Grist, pour chaque app : seule, puis GFS, puis seule, sans perte.

---

## 8. Sécurité : enjeux et mesures

| Enjeu | Mesure |
|---|---|
| Tout le code du cadre de GFS a l'accès accordé, souvent « complet » | Sous-cadres isolés ; courtier qui filtre d'après le manifeste ; accès minimal déclaré par app |
| Du code qui change sans que GFS le voie | Références à un commit (sous-modules), avancées par une demande relue ; aucune adresse de code lue dans des réglages, des tables ou des messages. Tant que les essais servent le site en ligne des apps (22/10), la mesure ne vaut que pour la copie livrée : la page d'état de chaque app prévient des changements de contrat, et le filtre du courtier, qui lit le manifeste de GFS, refuse ce que l'app n'a pas déclaré |
| Bibliothèques tierces | Une liste par propriétaire (l'app pour ses bibliothèques natives, GFS pour celles des extensions), versions exactes, empreintes SRI ; Dependabot ; version vendorisée pour les RSSI ; esm.sh retiré (25/11), remplacé par la copie figée de l'app |
| Une seule origine pour tous les sites d'un compte GitHub (`lombre33.github.io`, `grist-factory.github.io`) : des pages de même origine partagent le stockage et, dans des cadres voisins, peuvent agir l'une sur l'autre | Sous-cadres sans `allow-same-origin` ; stockage par app ; aucune page de démonstration ni de test sur l'origine de production ; un domaine par app seulement si un audit l'exige |
| Écriture des tables internes de Grist (`_grist_*`) | Refusée par défaut ; déclarée et justifiée dans le manifeste (Form+ écrit `_grist_Views_section` ; Publipostage+ une fois `_grist_Tables_column`) |
| Apps sans CSP (Form+, Grist-BI) | Gabarit de CSP du kit, appliqué partout |
| Une app dont la politique laisse les appels sortants ouverts (Publipostage+, 18/11) ou n'en a aucune (Grist-BI) : une bibliothèque piratée peut envoyer les données où elle veut | Règles S1 à S9 (3.2.1), consigne à chaque app, tableau de bord (3.2.2) qui montre l'écart ; la mesure réelle reste la politique de l'app, appliquée par le navigateur |
| Le courtier, nouvelle pièce critique | Petit, sans bibliothèque, tests dédiés, audité à chaque version |
| Messages d'un autre cadre | GFS ne lit que les messages de son sous-cadre actif ; le kit ne lit que ceux de son parent |
| Promettre trop | Pas de « cocher un module rend plus sûr » ; la sécurité se décrit par l'isolement et le filtrage, mesurés |

---

## 9. Prototype : à vérifier avant d'écrire GFS

À faire dans un dossier `prototype/` du dépôt de GFS, avec Publipostage+ et Automation+ **non modifiés** en sous-modules.
Les mesures se font dans un vrai Grist (labo `outils/labo-grist-reel/`, grist-static 0.1.6 dans Chromium), jamais contre un
faux Grist écrit par nous.

1. Le relais des messages avec les deux apps : prêt, accès, réglages, `onRecord`, `onRecords`, `docApi`, réponses et erreurs
   rendues au bon cadre.
2. `grist.ready()` de GFS et de l'app dans un même cadre : accès demandé, colonnes à mapper.
3. Impression, téléchargements (`<a download>` de Publipostage+), fenêtres surgissantes et liens `mailto:`, presse-papiers,
   plein écran, dans un sous-cadre isolé.
4. La CSP de l'app (`'self'`, CDN) et les modules ES dans un sous-cadre à origine opaque ; l'import map d'esm.sh ; la CSP de
   GFS lui-même (`frame-src 'self'` pour ses sous-cadres) ; la bibliothèque d'une extension (Plotly) reçue de GFS par adresse
   et empreinte, en CDN comme en vendorisé (question 11 ; mesuré : en CDN, la CSP de l'app doit nommer l'adresse du catalogue,
   en copie `'self'` suffit, rapport point 4).
5. Le stockage du navigateur indisponible en origine opaque : comportement des apps, stockage fourni par le courtier.
6. L'API REST de Grist par jeton (`getAccessToken`, pièces jointes) depuis un sous-cadre isolé. D'après le code de Grist,
   une origine non reconnue, `null` compris, reçoit `Access-Control-Allow-Origin: *` sans identifiants : le jeton passé dans
   l'adresse doit suffire, comme aujourd'hui depuis `github.io`.
7. Un site Pages de GFS construit avec une app en sous-module et le kit en sous-module imbriqué ; avec et sans `.nojekyll`.
8. Le coût d'ouverture d'un cadre de plus dans le panneau de 700 × 400.
9. L'outil d'audit sur une app avec un dossier `extensions/` non atteint par sa page d'entrée.
10. La version de Grist de l'instance visée (grist.numerique.gouv.fr) : le code lu est celui de la branche principale. Seul
    le porteur a accès à ses documents : la mesure se fait avec lui.

**Livrable** : un court rapport, mesure par mesure, et la décision d'isolement (sous-cadres, ou un domaine par app).
Rapport du 14/10 : `prototype/rapport.md` (les mesures qui demandent le navigateur ou le Grist du porteur restent à faire).

---

## 10. Plan de réalisation

Chaque étape se livre seule, avec ses tests, et attend le go du porteur avant la suivante.

| # | Étape | Livrable | Projet | Terminée quand |
|---|---|---|---|---|
| 1 | Contrats | `docs/contrats.md` dans le dépôt de GFS : manifeste, actions, données, réglages, contexte, stockage, protocole du courtier | GFS | Le porteur l'a relu et a dit go |
| 2 | Prototype du courtier | `prototype/` et le rapport de la section 9 | GFS | Les dix points mesurés ; isolement décidé |
| 3 | Kit commun v0 | Dépôt du kit, première étiquette ; Form+ le référence | GFS, puis Form+ | Form+ tourne avec le kit : fenêtres, traduction (français et anglais), thème et jetons viennent du kit, sans copie |
| 4 | Listes des bibliothèques | L'outil (dans le kit) ; `package.json` de Publipostage+ ; la liste de GFS pour les bibliothèques d'extensions ; Dependabot activé | GFS (outil, liste), Publipostage+ (adoption) | Import map, CSP, empreintes et miroir des tests régénérés à l'identique depuis la liste |
| 5 | Apps prêtes pour GFS | Garde « inconnu » ; définitions en tables ; contexte et stockage par le kit ; `gfs.json` | Chaque app (guide des apps) | L'aller-retour seule, GFS, seule passe dans un vrai Grist |
| 6 | GFS v0 | Références aux apps, courtier, explorateur, installation, texte du grisé | GFS | Exigences 3.1 à 3.3 couvertes par des tests ; audit de GFS sous les seuils |
| 7 | Extensions et nouvelles apps | Graphique (pilote), diapositives, temps réel, formats Office ; Dashboard, Thusday | Publipostage+, nouvelles apps | Chacune avec son étude et le go du porteur |

---

## 11. Qui fait quoi

| | Projet GFS | Projet de chaque app | Porteur |
|---|---|---|---|
| Contrats | écrit et tient à jour | relit ce qui le touche | décide |
| Kit, courtier, explorateur, outil des bibliothèques | code et teste | adopte le kit (sous-module) | — |
| Manifeste, garde « inconnu », définitions en tables, contexte et stockage par le kit | aide, fournit les tests du contrat | fait | — |
| Références des apps dans GFS | avance (après Dependabot) | publie ses versions | relit |
| Dépôts publics `grist-factory` | prépare l'envoi | prépare l'envoi | pousse depuis sa machine |
| Mesures dans son vrai Grist | prépare | prépare | les fait |

Quand un projet doit changer un fichier qu'un autre projet possède, il écrit sa proposition dans un fichier à part et la
fait passer par le porteur.

---

## 12. Questions à trancher (une carte au moment d'y aller, pas avant)

| # | Question | Quand | Conseil |
|---|---|---|---|
| 1 | Référence des apps : sous-module ou adresse vivante ? | Étape 2 | Sous-module ; l'adresse vivante pour un canal de test. **Tranché le 16/10 : sous-module** ; le GFS public référence les dépôts publics (`grist-factory`), et le push du porteur vaut feu vert (4.2). **Précisé le 22/10 (porteur : « servir les dépôts live, pas une copie figée »)** : les essais de GFS ouvrent chaque app sur son site en ligne par défaut, `live=0` ramène à la copie du sous-module, qui sert aussi de repli et aux mesures du labo ; ce que GFS livre à un client reste le sous-module (contrats 1.3, point 2) |
| 2 | TipTap en mode CDN : esm.sh, ou un seul fichier figé servi par jsDelivr avec empreinte ? | Étape 4 | Le fichier figé. **Tranché le 25/11 (porteur, carte « Copie figée servie par jsDelivr »)** : la copie figée de l'app, servie par l'app ou par jsDelivr à un commit épinglé, choix gardé au menu ; esm.sh retiré (consigne Publipostage+ 107) |
| 3 | Isolement : sous-cadres sans `allow-same-origin`, ou un domaine par app ? | Fin de l'étape 2 | Sous-cadres ; des domaines seulement si un audit l'exige. **Tranché le 16/10 : sous-cadres** (rapport, section 3). **Rouvert par LanguageTool (carte du 27/10), re-tranché le 28/10 : sous-cadres, aucune adresse propre à une app** (section 2) |
| 4 | Automation+ dans GFS : section à part, ou sous-cadre gardé en fond ? | Étape 6 | Section à part pour commencer. **Tranché le 02/11 (porteur, par le projet de Tuesday) : sous-cadre gardé en fond, caché, seulement dès qu'au moins une automatisation existe** (section 2). À écrire à l'étape 6, avec Automation+ : comment GFS lit « il existe une automatisation active » (Automation+ n'a pas de table de fichiers : sa table `Automation`, au moins une ligne `Workflow` à `Actif` vrai ; un automatisme désactivé ne compte pas, proposé par Tuesday), le coût en mémoire d'un second sous-cadre, la reprise après un rechargement, et l'absence de double exécution quand Automation+ passe au premier plan (son verrou d'exécution existe déjà : à mesurer avec deux sous-cadres) ; contrats 1.4, point 1 |
| 5 | Où publier GFS et les apps ? | Avant la première publication | Organisation `grist-factory`, un dépôt public par app, un pour GFS, un pour le kit ; aucune page de test sur cette origine. Le 19/10, le CDN du fichier assemblé de l'écriture en direct pointe provisoirement le dépôt de développement ; il suivra le dépôt définitif. Le 21/10, le porteur garde les dépôts de `lombre33` tant que le code de GFS y est (les liens vers les apps et l'adresse du CDN comprises) et adaptera les liens à la bascule de GFS sous `grist-factory`, par une consigne à chaque app, sans date ; dépôt public de Publipostage+ : `grist-factory/Publipostage-Plus` |
| 6 | Dashboard et Grist-BI : deux apps, ou une ? | Au lancement de Dashboard | À préciser avec le porteur. **Tranché le 04/11 : deux apps** (le porteur : « une app tableau de bord dédiée verra le jour bientôt »). Les fichiers de Grist-BI sont des « rapports BI » dans l'explorateur, « tableau de bord » est gardé pour l'app dédiée |
| 7 | Entrée de l'explorateur dans chaque app, ou un repère de GFS au-dessus des apps ? | Étape 6 | Dans chaque app (« Organiser » pour Publipostage+), sans barre de plus. **Reprise et tranchée le 21/10 : les deux.** L'entrée de chaque app reste, et GFS pose une barre de trois boutons à icône seule, que la personne place à gauche, en haut, à droite ou en bas ; elle recouvre un espace que les apps laissent libre, sans bande en plus (6.3, contrats 5.2, point 7) |
| 8 | Couleurs des types des autres apps | Étape 6 | Neutres tant qu'il ne les demande pas |
| 9 | Où retenir les apps installées : réglages de la section, ou une table pour tout le document ? | Étape 1 | Réglages de la section, avec le rappel « Enregistrer » ; une table seulement si le réglage doit valoir pour tout le document. **Tranché le 16/10 : une table pour tout le document** (`GFS_Rangement`, contrats 7.4) |
| 10 | Les quatre choix de parcours (6.7) | Étape 6 | Les défauts pris |
| 11 | Comment le sous-cadre reçoit la bibliothèque d'une extension (Plotly), comment sa CSP l'autorise en CDN comme en vendorisé (le dépôt de l'app n'en garde que l'adresse du CDN, mesuré), et où se retient le choix CDN ou vendorisé | V0.2 du prototype | Adresse et empreinte données par GFS, chargées par l'extension (contrats 5.2) ; la CSP se mesure d'abord. **Tranché le 14/10 : CDN d'abord ; chaque app nomme l'adresse du catalogue dans sa CSP** (rapport, point 4) |
| 12 | L'audit des extensions : les garder hors de la surface comptée de l'app (adresse calculée, code relu par personne), ou les compter (chemin à début fixe) | Étape 5 | Les auditer (chemin à début fixe) ; si un seuil de lignes saute, demander à l'outil d'audit de compter les extensions à part (rapport de l'étape 2, section 6) |

---

## 13. Sources

- Études et avis : `contexte/avis-architecture-gfs-2026-10-14.md` (avis complet du 14/10, avec ses preuves),
  `contexte/avis-modules-suite-2026-10-12.md`, `contexte/etude-slides-explorateur-parcours-2026-10-12.md`,
  `contexte/edition-live-impact-2026-10-13.md`.
- Faits vérifiés, avec fichier et ligne : `faits-verifies.md`.
- Charte : `contexte/charte-ui-ux-grist-factory.md` (état du 14/10 ; la référence vivante est dans le dépôt
  `publipostageGrist`, `planning/identite-ui-ux-grist-factory.md`).
- Maquettes et leurs contrôles : `maquettes/`. Labo « vrai Grist » : `outils/labo-grist-reel/`.
- Dépôts lus le 14/10 : `publipostageGrist` (92ecd58), `SlidesPlus` (747a700), `FormPlus` (b073d03), `GRIST_automation`
  (ee8f0a9), `Grist-BI` (c8c819f), `grist-widget-audit`.
