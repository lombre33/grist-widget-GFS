# Contrats de GFS (version 0)

Version 0 du 14 octobre 2026. Étape 1 du plan (cahier, section 10) : aucun code n'est écrit. Ce document met au propre la
section 5 du cahier (`cahier-des-charges-gfs.md`) à partir des faits vérifiés (`faits-verifies.md`) et d'un relevé fait le
14/10 dans le code de Grist (branche principale de `grist-core`) et dans quatre apps : Publipostage+ (`e4a239c`), Form+
(`b073d03`), Automation+ (`ee8f0a9`) et Grist-BI (`c8c819f`). Il attend la relecture du porteur : sa réponse (go ou
changements) ferme l'étape 1. La section 11, les permissions des personnes, s'y est ajoutée le 22/10 (version 0).

Il sert à deux équipes : le projet qui code GFS (courtier, explorateur, kit) et le projet de chaque app, qui y trouve ce que
son manifeste doit dire, ce que GFS lui garantit et ce qu'il lui refuse.

## Lire ce document

Chaque règle porte une étiquette :

- **[T]** tranché : décision du porteur (cahier, section 2) ou fait lu dans le code de Grist, ou mesuré ;
- **[D]** défaut pris ici, à confirmer à la relecture ;
- **[M]** à mesurer au prototype (étape 2), dans un vrai Grist ;
- **[Q]** question au porteur.

Les règles sont numérotées dans chaque sous-section pour que les tests les citent (« contrats 3.2, point 4 »). Les clés du
manifeste et des messages sont en français, comme dans l'exemple du cahier. Le numéro de contrat (`contrat`) reste 0 tant
que GFS v0 (étape 6) n'est pas publié : d'ici là, rien n'est publié et le contrat change librement. Ensuite, ajouter
(un champ facultatif, un verbe autorisé) ne change pas le numéro ; retirer ou changer un sens le fait passer au suivant, et
GFS grise une app dont le numéro ne lui est pas connu.

Trois mots à retenir : la **tranche** d'une app est l'ensemble des clés de réglages que son manifeste déclare ; l'**app
active** est celle dont le sous-cadre est relié à Grist ; un **type inconnu** est un type de fichier que le socle de l'app ne
connaît pas.

---

## En bref

1. **Deux conversations séparées.** GFS parle à Grist comme n'importe quel widget ; chaque app parle à GFS comme si GFS
   était Grist, avec le script d'API de Grist, inchangé. Le courtier ne recopie jamais un message : il reçoit un appel, le
   contrôle, fait son propre appel à Grist et rend sa propre réponse (section 1).
2. **Ce qui n'est pas déclaré dans `gfs.json` est refusé** : tables lues et écrites, clés de réglages, tables internes de
   Grist (par table et par colonne). Trois capacités contournent un filtre de tables, donc se déclarent avec une raison : le
   jeton d'accès, les formules, la structure des pages (sections 2 et 3). Une déclaration de plus ne contourne rien : `identite`
   donne l'adresse e-mail de la personne aux seules apps qui la demandent (3.4, point 6 ; 5.2, point 9).
3. **Listes fermées, tenues par GFS** : les verbes d'écriture que le courtier laisse passer ; sept tables internes
   (règles d'accès, partages, rappels, réglages du document) qu'aucune app n'écrit, quoi qu'elle déclare ; la colonne
   `options` de `_grist_Views_section`, qui porte l'adresse et l'accès de chaque widget, GFS compris (section 3).
4. **Messages propres à GFS** (contexte, stockage, barre, ambiance, correcteurs, actions « ouvrir », « choisir », « ranger », « joindre », « insérer », « installer », « fermer ») :
   une enveloppe à part, sans `mtype`, que le script d'API de Grist ignore (sections 4 et 5).
5. **Installer ne télécharge rien** : le code de toutes les apps livrées est déjà dans le site de GFS ; installer inscrit
   l'identifiant de l'app dans une table du document (sections 6.4 et 7.4). La bibliothèque d'une extension n'est pas dans
   l'app : GFS la porte et donne sa source (2.6, 5.2).
6. **Réglages de la vue** : une tranche par app, mêmes clés seule ou dans GFS ; les clés de GFS commencent par `gfs.`.
   **Question 9, tranchée le 16/10** : les apps installées se retiennent dans une table du document, `GFS_Rangement`
   (section 7.4) ; l'installation s'enregistre tout de suite, sans « Enregistrer ». **Décision du porteur, 03/11** : dans GFS, les
   réglages d'une app s'écrivent aussi dans la vue sans « Enregistrer » : GFS les écrit lui-même et le dit à l'app (7.3, points 4 à 6).
7. **Ce qu'un filtre de tables ne peut pas garantir** est écrit en toutes lettres (section 3.7).
8. **À mesurer à l'étape 2** : liste en section 9.
9. **Les permissions des personnes** (section 11, version 0 du 22/10) : seul Grist arrête une personne, par les règles d'accès
   qu'un propriétaire pose ; deux zones (les tables de données restent à Grist, celles de GFS et des apps sont encadrées) ; trois
   niveaux (Ouvert, Partagé, Encadré) ; un responsable d'espace entre le propriétaire et l'éditeur ; chaque app déclare la
   classe de ses tables (`classes`, 11.2). Rien n'est codé ; la structure du document reste une carte ouverte du porteur.

## Ce qui change par rapport au brouillon du cahier (à relire en premier)

1. **Le courtier ne renumérote pas : il tient deux conversations** (cahier 4.3, « Renuméroter »). Même effet, aucune
   collision de numéros d'appel, sans table de correspondance ni message recopié (1.1, point 3).
2. **Le filtre ferme davantage** que « tables lisibles, tables modifiables, `_grist_*` sur déclaration » : verbes d'écriture
   en liste fermée ; tables internes déclarées par table et par colonne ; sept tables internes et une colonne jamais écrites
   par une app ; trois capacités à déclarer (`jeton`, `formules`, `structure`) (section 3).
3. **Les lectures de tables internes se déclarent aussi** (`gristInterne`) : Publipostage+ en lit huit (la huitième, `_grist_DocInfo`,
   depuis le 21/10), Grist-BI deux. Le
   brouillon ne parlait que des écritures, et n'en comptait qu'une pour Publipostage+ (`_grist_Tables_column`, cahier 8) : il
   en fait deux, car `js/page-tree.js` écrit aussi `_grist_Pages` pour ranger les pages que Grist crée avec ses tables.
4. **Form+ ne pourra plus écrire la colonne `options` de ses sections** (trois endroits de `poc/js/grist-meta.js`) : c'est
   le chemin par lequel une app réécrirait l'adresse et l'accès de GFS. Son marqueur et ses réglages passent dans une table,
   comme le cahier le décide déjà pour les définitions (section 8). Il ne retrouvera pas non plus tout seul la clé de partage
   d'un formulaire publié (`findExistingShareKey` lit `_grist_Shares`, qu'aucune app ne lit, 3.2) : la personne colle le
   lien, ce que Form+ prévoit déjà en repli.
5. **`pourquoi` devient bilingue** (`{ fr, en }`) : GFS le montre à la personne à l'installation.
6. **`inserer` devient `{ produit, recoit }`** dans le manifeste (le brouillon avait une liste vide). Son déroulement complet
   attend l'étape 7 : ici, seulement la forme du rendu et ses règles de sûreté (5.4).
7. **Un appel de plus, `installer`** : une app demande à GFS d'ouvrir l'installation d'une extension quand on clique sur une
   fonction grisée. Le cahier le suppose (3.1 point 8, 6.4) sans le nommer.
8. **« Nouveau » est `ouvrir` sans fichier**, avec un type : aucune cinquième action.
9. **Les messages propres à GFS ont leur enveloppe** (choix que le cahier 4.3 laissait aux contrats) et **les clés de GFS dans
   les réglages commencent par `gfs.`** (comme dans `CLAUDE.md`).
10. **Le contexte gagne `adresseWidget`** : Publipostage+ compare l'adresse de ses sections à la sienne
    (`chart-source.js`, `isOwnWidget`) pour ne pas se proposer comme graphique ; dans GFS, cette adresse est celle de GFS.
    `section` devient « au mieux » : Grist ne dit pas à un widget quelle est sa section.
11. **Le rejeu de l'état à l'app qui devient prête est obligatoire** : Grist ne renvoie l'état initial (réglages, thème, table)
    qu'au `ready` de GFS, pas à chaque app (4.2).
12. **La bibliothèque d'une extension est à GFS** (décision du porteur, 14/10 ; cahier 4.7) : le contrat en tire `bibliotheques`
    dans l'entrée de l'extension (2.6), un catalogue tenu par GFS, et la source donnée à l'app par le contexte et l'événement
    `extensions` (5.2). Mesuré à l'étape 2 : en CDN, la CSP de l'app nomme l'adresse du catalogue ; la copie de GFS passe sans
    rien nommer (2.6, point 4).
13. **Les apps installées se retiennent dans `GFS_Rangement`** (décision du porteur, 16/10, question 9) : une ligne réservée
    et une colonne `Valeur` de plus (6.4, 7.4). Le conseil du cahier était les réglages de la section, qui restent un brouillon
    jusqu'à « Enregistrer » (sauf dans GFS depuis le 03/11 : point 18).
14. **Une bibliothèque d'extension peut être un fichier assemblé par GFS** (décision du porteur, 16/10, sur la demande d'écriture
    en direct de Publipostage+) : plusieurs paquets npm dans un seul module, qui laisse en noms nus les bibliothèques natives de
    l'app (2.6, points 8 à 11 ; 5.2, points 4 et 5). Sans lui, le curseur des autres disparaît sans erreur.
15. **La table d'un direct n'est pas prévenue par Grist** : seule la table de la section l'est. GFS ne promet pas de canal plus
    rapide que la table ; il fixe le rythme de la relecture et donne ce qu'elle coûte, mesuré (5.5).
16. **Les permissions des personnes ont leur section** (11, 22/10) : le brouillon du cahier ne parlait que du filtre des apps (3).
    Le manifeste gagne `classes` (2.2, 11.2), le contexte gagne `role` (5.2, point 8), et les règles de Grist que GFS posera sont
    écrites (11.4). La sonde de l'adresse a sa règle sous « Partagé » (6.4, point 9), mesurée.
17. **« Importer » est `ouvrir` avec le fichier que la personne a choisi** (décision du porteur, 22/10, « Nouveau > Importer ») : comme
    « Nouveau » (point 8), aucune action de plus. Le manifeste gagne `actions.importer` (2.7, point 4), l'ouverture gagne `importation`
    (5.2, point 3) et GFS ouvre lui-même le sélecteur de fichier (5.4, point 1). Mesuré avec une app d'essai : le `File` arrive lisible
    dans le cadre isolé.
18. **Les réglages d'une app s'écrivent dans la vue, sans « Enregistrer »** (décision du porteur, 03/11, « GFS l'écrit dans la vue ») :
    le courtier écrit lui-même les réglages de la section au lieu du brouillon de Grist, retrouve sa section par son adresse et sa
    table, dit à l'app que c'est fait (événement `reglages`, 5.1) et se replie sur le brouillon quand il ne peut pas (7.3, points 4 à 6).
    Le contexte ne donne pas la page : sur une instance ordinaire `page` vaut `null` (5.2 ; faits vérifiés, 18).
19. **GFS dit à l'app quelle est sa section : l'appel `section`** (décision du porteur, 24/11, « Oui, GFS dit à l'app où il est » ; 5.4, point 15 ; faits
    vérifiés 150). Sous GFS, toutes les sections de GFS ont la même adresse : une app qui retrouve la sienne par son adresse ne sait pas laquelle est la sienne dès que
    deux GFS partagent la table (Publipostage+, export en lot : « plusieurs widgets de cette table ont la même adresse que lui »). `contexte.section` reste `null`
    (il se donne au démarrage, sans écrire dans le document) ; l'app qui en a besoin le demande.

---

## 1. Principes : les deux conversations

```
Grist (la page)
   │  messages du protocole des widgets, par le script d'API de Grist
GFS (le cadre du widget) ── le courtier : point d'arrivée pour l'app, client pour Grist
   │  mêmes messages, même script d'API (inchangé) + messages propres à GFS (section 5)
L'app (sous-cadre sans allow-same-origin)
```

### 1.1 Qui parle à qui

1. [T] Pour Grist, GFS est un widget ordinaire : il charge le script d'API de l'instance, appelle `grist.ready()` une fois et
   n'emploie que l'API publique (`grist.docApi`, `grist.viewApi`, `grist.setOption`…).
2. [T] Pour une app, GFS est ce que Grist serait : elle charge le même script d'API, appelle les mêmes fonctions, reçoit les
   mêmes événements. Une app n'a rien à changer pour parler à Grist.
3. [D] Le courtier **ne retransmet aucun message**. Un appel de l'app est lu, comparé au manifeste, exécuté par GFS comme son
   propre appel à Grist, puis sa réponse part dans la conversation de l'app avec le numéro que l'app attend. Un événement de
   Grist est lu, filtré, puis reconstruit avec les seuls champs connus. Pourquoi : un message recopié emporte les champs
   qu'on n'a pas lus (`mdest`, champs inconnus) et mêle les numéros d'appel de deux conversations.
4. [T] La conversation avec l'app est celle de `grain-rpc` 0.1.7 : `mtype` 1 appel, 2 réponse, 3 erreur, 4 message, 5 prêt ;
   `mdest` vide ou `grist` désigne le courtier lui-même, tout autre `mdest` reçoit l'erreur `RPC_UNKNOWN_FORWARD_DEST` ; un
   message dont le `mtype` est inconnu, ou qui n'est pas un objet, est ignoré ; un appel sans `reqId` n'a pas de réponse.

### 1.2 Qui GFS écoute, et dans quel ordre

1. [T] **Le routeur de GFS est un écouteur `message` enregistré avant le script d'API de Grist.** Mesuré le 14/10 dans Chromium
   141 : le script d'API affecte `window.onmessage` ; un écouteur enregistré **après** passe après lui, phase de capture
   comprise, et le script d'API de GFS voit alors le message d'un sous-cadre (une fausse réponse portant un `reqId` connu
   suffirait). Un écouteur enregistré **avant** passe avant lui et l'arrête par `stopImmediatePropagation()`. La phase de capture
   ne protège donc pas : c'est l'ordre d'enregistrement qui décide (contrôle fait avec le vrai script d'API de Grist : si le
   routeur s'enregistre après lui, un faux message d'un cadre voisin arrive à Grist). [M] Reprendre dans Firefox et WebKit
   (seul Chromium est installé dans le labo du cloud : la page de mesure du porteur, rapport de l'étape 2, section 7).
2. [T] Le routeur applique trois cas, dans cet ordre : (a) `event.source === window.parent` : c'est Grist, il laisse passer ;
   (b) `event.source` est la fenêtre du sous-cadre actif : il traite le message lui-même (le courtier) et arrête la
   propagation ; (c) tout autre cas : il arrête la propagation et jette le message. Mesuré : un sous-cadre isolé peut écrire
   à son parent et à ses voisins (`parent.frames[i]`) ; `event.origin` y vaut `"null"` mais `event.source` identifie le cadre.
3. [T] Dans l'app, le kit enregistre, avant le script d'API de Grist, une garde du même genre : tout message dont la source
   n'est pas `window.parent` est jeté. Sans elle, un cadre voisin parle au script d'API de l'app (mesuré).
4. [T] Les messages partent avec `targetOrigin "*"` de GFS vers l'app (une origine opaque ne peut pas être visée).
   **De l'app vers GFS (kit 0.27.0, 19/11)** : la demande de `contexte` (le premier message, sans donnée) part à `"*"`, l'app ne
   sachant pas encore d'où elle est cadrée ; dès le premier message valide de GFS (venu du cadre parent, au contrat de GFS), l'app
   retient `event.origin` (un `http(s)://hôte` sans chemin ; `"null"`, une adresse avec chemin ou rien ne sont pas retenus) et ses
   envois suivants la visent : le navigateur jette un message que le cadre parent, passé à une autre origine, ne devrait pas lire.
   [M] Chromium, Firefox 160 et un vrai Grist (faits vérifiés 138). L'identification se fait par `event.source`, jamais par
   `event.origin` : l'origine retenue ne sert qu'à viser.

### 1.3 Le sous-cadre

1. [T] `sandbox="allow-scripts allow-forms allow-popups allow-modals allow-downloads"`, jamais `allow-same-origin` (décision du
   16/10, question 3). [D] `allow="clipboard-write"`, comme le cadre de Grist. Mesuré dans Chromium (rapport de l'étape 2,
   section 3) : avec ces permissions, `window.print`, les téléchargements, les fenêtres et les liens en nouvel onglet,
   l'écriture dans le presse-papiers marchent ; l'impression par un cadre caché, les cinq stockages du navigateur, la lecture du
   presse-papiers et le plein écran sont refusés ; un lien `mailto:` dans le même cadre le fait mourir, `frame-src` de GFS ne
   le connaissant pas. [D] Pour un lien `mailto:` ou `tel:`, l'app ouvre un nouvel onglet (`target="_blank"`), ce qui ne demande
   rien de plus à GFS ; les ajouter à `frame-src` de GFS serait l'autre voie, à confirmer à l'étape 6. [M] Plein écran (demande de
   Publipostage+ du 21/10) : `fullscreen` ajouté à `allow` du seul sous-cadre ne change rien (« Disallowed by permissions
   policy »), pas plus que dans le seul cadre de Grist ; le navigateur le veut dans chaque cadre au-dessus de l'app, celui que
   Grist donne à GFS compris, qui n'a que `clipboard-write`. Avec les deux ajoutés (labo seulement, `run-capacites.mjs`,
   `CAP_CONFIG=pleinDeux`), la demande aboutit. GFS n'ajoute donc rien tant que Grist ne laisse pas passer le plein écran ; le jour
   où il le fait, c'est un mot de plus dans `allow`. [Rapporté] (Publipostage+, 24/10, un banc à trois sites, Firefox 128 ESR, 140 ESR et 158 et Chromium 153 ;
   non remesuré par GFS) : sous Firefox, `fullscreen` seul ne suffit pas pour un sous-cadre d'origine nulle ; le mot à poser serait `fullscreen *` (ou
   `allowfullscreen`) dans le `allow` du sous-cadre de GFS, avec `fullscreen` toujours sur le cadre de Grist. [M] Avec l'interrupteur « Plein écran » du menu ▾ de « Présenter » de Publipostage+
   (`4dfcd0c`, mesuré le 22/10 avec `865afa3` : `run-barre-ecartee`, partie `presenter`) : dans GFS le cadre de l'app dit que le plein
   écran n'est pas permis (`document.fullscreenEnabled` faux), la ligne est grisée avec sa raison, un clic dessus ne change rien
   et le diaporama prend le panneau. [M] **Fenêtre à part** (Publipostage+ à `b9184cf`, mesuré le 27/10 : `run-barre-ecartee`, partie `presenter`, et `run-capacites`, essais
   `fenetre`) : `window.open`, appelé dans le geste depuis le sous-cadre, ouvre la fenêtre (`allow-popups`) ; elle **hérite du bac à sable** (origine nulle, stockage refusé),
   **garde `window.opener` et le nom demandé**, donne le plein écran au premier clic et se ferme par un bouton de sa page. GFS n'ajoute ni `allow-popups-to-escape-sandbox` ni
   `noopener`. Cela vaut pour un Grist ordinaire : celui du labo (grist-static) ajoute `credentialless` à son cadre, ce qui, sous Chromium, coupe l'ouvreur et le nom (faits vérifiés 1) ;
   Firefox ne connaît pas cet attribut. Une instance qui l'ajouterait ôterait l'ouvreur à toute fenêtre d'une app : une app qui ouvre une fenêtre garde donc un repli pour
   `window.open` qui rend `null`. [M] **Firefox 140 (Windows), la page d'essai du porteur, 23/10** (`labo/essais-navigateur/`,
   faits vérifiés 11) : (a) un fichier fabriqué dans un cadre (adresse `blob:` ou `data:`, ancre `download`) n'est pas enregistré
   tant que `frame-src` de la page qui porte le cadre ne le nomme pas, cadre isolé ou non ; Chromium ne regarde pas `frame-src`
   pour un téléchargement. **GFS ajoute `blob:` à son `frame-src`**, pour cette seule raison (les exports de Publipostage+,
   `downloadBlob`) : `index.html`, contrôlé par `test/csp.test.mjs` ; l'export Word dans GFS sous Firefox reste à confirmer par le
   porteur. (b) **Sur le PC du travail du porteur (Firefox 140), LanguageTool ne travaille dans aucun cadre à origine opaque** (23/10 et
   27/10 : le cadre isolé comme celui de GFS, à un ou deux niveaux, au nom du site comme au nom avec le point final) **et travaille dans
   un cadre isolé qui garde sa vraie origine** (`allow-same-origin`) quand elle n'est pas celle de la page qui le porte (cadre P3 du
   27/10 : origine `https://lombre33.github.io.`, aucune lecture de la page porteuse ; faits vérifiés 11). [M] **Sur son PC de la maison
   (Firefox 158, 23/10, 21 h 17 et 21 h 50) il travaille dans tous les cadres essayés, le réglage actuel de GFS compris** : GFS n'a rien
   à changer pour lui. L'écart entre les deux postes tenait à la version de Firefox : au travail, LanguageTool fonctionne dans GFS tel quel
   depuis la mise à jour de Firefox (28/10, rapporté par le porteur, version d'arrivée non donnée). Le nom avec le point final ne rend donc
   pas LanguageTool à lui seul : il donne au cadre une origine qui n'est ni celle de GFS ni celle de Grist, et c'est la vraie origine qui
   compte au travail. **Le porteur a tranché le 28/10 de ne donner d'adresse propre à aucune app** (carte du 28/10) : l'isolement reste tel
   quel, sans `allow-same-origin`. Une app à part serait un cas particulier (sur GitHub Pages, le nom à point final ne donne qu'une adresse
   de plus, et la copie figée livrée à un client resterait isolée) ; Firefox 158 refuse de nommer ce nom dans `frame-src`, donc GFS devrait
   ouvrir cette règle à tout `https:` ; et la séparation entre GFS et l'app tiendrait à l'écriture du nom du site, non plus au bac à sable.
   Une extension du navigateur peut donc manquer dans le cadre d'une app, selon la version du navigateur (LanguageTool 11.3.1 au travail,
   la dernière version publiée : absent sous Firefox 140, présent après la mise à jour de Firefox, 28/10 ; faits vérifiés 11).
   [M] Safari : la page de mesure du porteur (`labo/navigateur/`).
2. [T] **L'adresse du sous-cadre est calculée par GFS**, d'après le catalogue et le manifeste livrés avec lui ; elle n'est jamais lue
   dans un réglage, une table ou un message (cahier 3.2, point 3). Deux formes, selon `live` dans l'adresse du widget :
   - **le site en ligne de l'app** (le défaut des essais, décision du porteur du 22/10 : « servir les dépôts live, pas une copie
     figée ») : `/<site>/<entree>` à la racine de l'origine de GFS, `<site>` étant la ligne `site` du catalogue (le site GitHub
     Pages du dépôt de développement de l'app : `publipostageGrist/`, `GRIST_automation/`, `FormPlus/`) et `<entree>` celle du
     manifeste (`index.html`, `poc/widget.html`). GitHub Pages sert tous les sites d'un compte sur la même origine (faits vérifiés,
     section 5) : `frame-src 'self'` les laisse passer, **la CSP de GFS ne change pas** ; si GFS et une app étaient un jour sur
     deux comptes, cette ligne devrait nommer l'autre origine, et ce serait un choix fait en connaissance de cause. Ce que l'app
     pousse est ce que la personne ouvre, au cache de Pages près (10 minutes).
   - **la copie figée** (`live=0`, et le repli ci-dessous) : `apps/<id>/<entree>` sur le site de GFS, le sous-module à la référence
     que GFS a relue. C'est ce que mesure le labo (`startLab`, `live: false` par défaut), et ce que GFS livrera à un client.
   Un site en ligne qui n'a pas dit `ready` au bout de 15 secondes (1.4, point 2) : GFS ouvre la copie figée dans le même cadre et le
   dit (« {app} : la dernière version ne répond pas, GFS ouvre sa copie figée. »). `data-app-source` du corps de la page de GFS
   vaut `live` ou `pinned` (les essais le lisent). Mesuré : `run-live.mjs`.
3. [T] Elle porte les six paramètres que Grist ajoute à l'adresse d'un widget (`access`, `readonly`, `language`, `culture`,
   `timeZone`, `currency` : `WidgetFrame.ts`, `_urlWithAccess`), **avec les mêmes noms**, les valeurs de GFS, sauf `access` :
   le niveau de l'**app** (3.1), et `language` : la langue que la personne a choisie dans GFS (`fr` ou `en`, 5.2 point 6),
   ou à défaut celle de Grist, telle qu'elle est quand le cadre est créé. Publipostage+ lit `readonly` dans son adresse
   (`isReadOnlyAddress`). S'y ajoute `gfs=<n>` (le numéro de contrat de GFS) : c'est ainsi qu'une app sait, tout de suite,
   qu'elle est hébergée. **Et, seulement quand la personne l'a choisi, `copie=<fonction>[,<fonction>]`** (11/11) : les fonctions de
   bibliothèques natives dont la copie figée est rangée dans l'app (l'éditeur : 2.6, point 14). Une page qui doit choisir sa carte
   d'importation avant que GFS ait répondu ne peut pas attendre le contexte : le choix est dans l'adresse. Sans choix, le paramètre
   n'y est pas (l'adresse d'avant) ; le kit le lit par `GfsLink.copies()`.
   **Et, seulement quand l'adresse de GFS porte `marque=0`** (marque blanche, décidé le 04/12 : « tout disparaît, sauf la licence, rien n'est mis à la place »),
   `marque=0` : GFS le recopie dans l'adresse du cadre, comme `copie=`, puisqu'il ne peut rien changer dans un cadre isolé. L'app le lit tout de suite, avant toute
   réponse de GFS (kit 0.43.0 : `whiteLabel(location.search)`, `Marque.start()`), et une app posée seule le lit dans sa propre adresse : un seul lecteur sert aux deux cas.
   Seule la valeur `0` compte ; sans elle, l'adresse est celle d'avant. Pas de message de plus : le réglage est fixé au chargement du cadre, et ce n'est pas un verrou.

### 1.4 Un sous-cadre à la fois

1. [D] Un seul sous-cadre est relié à Grist. L'explorateur le masque sans le débrancher. Ouvrir un fichier d'une autre app
   le détruit après « fermer » (5.4), puis en crée un neuf. L'action « insérer » (étape 7) en gardera deux, dont un suspendu :
   le contrat se complète alors. **Un second sous-cadre, caché, existe le temps d'une fabrication** (`fabriquer`, 5.4, point 20, 04/12) : l'app qui fabrique, que la personne ne voit pas, pendant que l'app qui demande reste l'app active. **Décidé le 02/11 (porteur, par le projet de Tuesday)** : Automation+ pourra tourner caché derrière
   l'app active, dès que le document a au moins une automatisation (cahier, section 2 et section 12, ligne 4) ; ce sera un second
   sous-cadre, relié à Grist lui aussi, que le courtier devra servir en même temps que l'app active. Le contrat se complète à l'étape 6.
2. [D] Un sous-cadre qui n'a pas dit `ready` au bout de 15 secondes est signalé à la personne (« l'app ne répond pas »), avec
   « Recharger ». Durée à confirmer à l'étape 6. Pour un site en ligne (1.3, point 2), la première échéance ouvre d'abord la copie
   figée ; « ne répond pas » vient si elle tarde aussi.
3. [T] Mesuré dans Chromium (rapport de l'étape 2, section 3) : un sous-cadre peut aller sur une autre page du site de GFS sans
   perdre son canal ; il ne peut pas aller sur un autre site (`frame-src 'self'` s'applique à ses navigations : le cadre
   meurt), ni renvoyer la page de Grist ailleurs (aucun `allow-top-navigation`). [M] Firefox et Safari : la page de mesure du
   porteur.

### 1.5 La page de GFS qui ne charge pas : la garde de démarrage (27/11)

1. [T] **`prototype/js/shell/boot-guard.js` est un script classique, posé dans `index.html` après le routeur et avant le script d'API de Grist et le module
   d'entrée.** Si le module d'entrée ne charge pas (l'événement `error` de son `<script type="module">`, ou une `SyntaxError` levée avant que la page se déclare
   prête : un module d'hier avec un fichier d'aujourd'hui), la page dit le défaut au lieu de rester blanche : une phrase dans le corps de la page (`#boot-failure`,
   français ou anglais selon le paramètre `language` de Grist, le choix de la personne, puis le navigateur), le nom du fichier refusé, le code et le type que le
   serveur a rendus (la garde relit chaque module du préchargement). Elle n'agit que pour une page qui ne démarre pas : une erreur d'un code qui tourne n'est pas
   de son ressort.
2. [T] **La reprise : la même page sous une adresse du même dossier, avec une barre de plus avant le nom de la page** (`prototype//index.html`, puis
   `prototype///index.html`…). Le CDN de GitHub Pages garde une réponse par chemin, sans tenir compte de la `?v=` (faits vérifiés 194) : un autre chemin est une autre
   entrée, jamais vue, que le serveur de Pages sert avec les mêmes octets. Tout ce que la page cite en relatif suit le dossier. La garde ne reprend qu'après avoir lu
   la page de rechange (un hébergeur qui ne fusionne pas les barres rendrait une page d'erreur : la personne reste sur sa page, avec la phrase et le bouton), trois
   fois au plus d'elle-même ; le nombre de barres est le compteur, rien n'est gardé dans le navigateur. Après trois reprises, la phrase finale et un bouton
   « Recharger », qui essaie une adresse neuve.
3. [T] **L'adresse du widget ne change pas pour ce qui la lit** : `addressOf` (la section de la vue, `js/broker/view-options.js`) et `widgetAddress` (le contexte des
   apps, `js/broker/app-context.js`) ramènent les barres doublées à une seule : une page reprise sous `prototype//index.html` a la même adresse que celle que la
   personne a saisie dans Grist.
4. [M] Firefox 161 (`test/demarrage-firefox.test.mjs`) et un vrai Grist (`labo/run-demarrage-garde.mjs`, grist-static : le cadre navigue vers la page reprise, GFS se
   déclare prêt, l'API des widgets répond, `addressOf` rend l'adresse saisie) : faits vérifiés 194. **Pas mesuré** : l'instance de la DINUM et docs.getgrist.com ;
   la durée d'un 404 gardé par le CDN (123 s au moins) ; ce qui fait rendre un 404 à Pages pour un fichier qui existe.
5. [T] **Un module que GFS charge au premier clic (l'annuaire, le guide : les `import()` de `js/shell/annuaire-entry.js` et `guide-entry.js`) n'est dans aucun
   préchargement, donc hors de la garde (30/11, retour du porteur : « l'annuaire ne s'ouvre pas »).** S'il ne se charge pas, `js/shell/lazy-failure.js` reconnaît
   l'échec de chargement (la `TypeError` « dynamically imported module » de Firefox et de Chrome, « Importing a module script failed » de Safari, ou la `SyntaxError`
   d'un fichier qui ne s'accorde pas avec ses voisins) et pose la question **« GFS doit se recharger »** (« Recharger GFS » / « Plus tard ») à la place de « Rechargez
   la page, puis réessayez », qui échouait de la même façon tant que le CDN gardait sa réponse. « Recharger GFS » reprend la page comme la garde (`GFSBootGuard.reload` :
   l'adresse de l'essai suivant, après lecture de la page de rechange). **Jamais de rechargement tout seul** : une app ouverte dans GFS perdrait ce qui n'est pas
   enregistré, et la question le dit. Une autre erreur (un code qui tourne) garde la phrase de la porte.
6. [M] Vrai Grist 1.7.19 (`labo/run-annuaire-charge-tardive.mjs`, Chromium 700 × 400 à la vraie souris, français clair et anglais sombre, 13 vérifications) : faits vérifiés
   206. **Pas mesuré** : Firefox (le texte de l'erreur est celui de la console du porteur) ; l'instance de la DINUM ; les autres `import()` de GFS (le moteur de partage, la
   palette de couleurs) gardent leur chemin.

### 1.6 Jamais d'impasse (décision du porteur du 04/12)

Le porteur, devant une fenêtre « Aucun annuaire à lire dans ce document : créez-en un… » sans aucun bouton : « **Jamais d'impasse pour l'utilisateur. Toujours un bouton pour le rediriger entre les apps quand il y a
besoin.** » puis « l'interopérabilité entre les apps, c'est le cœur de GFS ». Cela vaut **des deux côtés du contrat**, pour GFS comme pour chaque app (guide des apps, 1.1, règle 17).

1. [D] **La règle.** Un état où la personne ne peut pas continuer (liste vide, fonction grisée, refus, erreur, « il faut d'abord… ») **dit pourquoi par une phrase et quoi faire par un bouton** : le bouton fait le geste, ou
   emmène là où il se fait ; **le geste fait, ou abandonné, la personne revient là où elle était**. Un bouton qu'elle ne peut pas prendre (elle n'administre pas, le document est en lecture, l'app n'est pas installée) reste
   là, **grisé avec sa raison** (« grisé, jamais masqué »), et un clic la redit.
2. [D] **Les gestes qui existent**, ce que l'app appelle pour que le bouton aille quelque part (le kit les enveloppe ; **jamais le code d'une autre app**) :

   | Ce qui manque à la personne | Le geste (appel de l'app → ce que GFS fait) | Contrat |
   |---|---|---|
   | un fichier d'une autre app | `ouvrir` (`GfsLink.openFile`) → l'app visée s'ouvre sur le fichier ; **app non installée : la fenêtre des apps s'ouvre sur sa ligne**, la personne l'active, le fichier s'ouvre | 5.4, point 7 |
   | un fichier à lier | `choisir` (`GfsLink.choose`) → la fenêtre de choix de fichier de GFS | 5.4, point 7 |
   | une fonction d'extension grisée | `installer` (`GfsLink.install`) → la fenêtre « Apps et extensions » sur la ligne de l'extension | 5.4 |
   | une personne | `choisirPersonne` (`GfsLink.choosePerson`) → **GFS propose lui-même « Créer un annuaire… » (document sans annuaire) et « Ajouter des personnes… » (annuaire vide)**, fait le geste, puis rouvre le choix ; la réponse n'est `null` que si la personne annule | 5.4, point 16 |
   | un annuaire à poser dans l'app elle-même | `creerAnnuaire` → la fenêtre « Nouvel annuaire » de GFS par-dessus l'app (**kit 0.47.0**, `GfsLink.createDirectory()`) | 5.4, point 19 |
   | un fichier fait par une autre app | `fabriquer` (`GfsLink.fabriquer`) → l'app qui fabrique tourne cachée ; app non installée : la fenêtre des apps s'ouvre sur sa ligne | 5.4, point 20 |
   | un fichier que GFS garde parmi les siens | `ranger` (`GfsLink.deposit`) → le PDF est rangé dans l'explorateur | 5.4, points 6 et 9 |

3. [D] **Un geste qui manque ne se contourne pas.** Si une app a un état sans issue et qu'aucun appel du tableau ne l'emmène où il faut, elle le dit dans « Demandes à GFS » de son `GFS-ETAT.md` (l'état, ce que la personne
   devrait pouvoir faire en un clic) : GFS ajoute l'appel au contrat (5.4) et au kit, et répond par une consigne. L'app n'ouvre pas l'autre app par une adresse, ne copie pas son code, ne demande pas à la personne
   d'« aller dans l'explorateur » sans bouton.
4. [D] **Hors de GFS**, ces boutons sont grisés avec leur raison, et un clic explique comment passer à GFS (changer l'adresse du widget dans le panneau de droite de Grist, jamais par la galerie ; guide des apps, section 5) : le
   même geste, jamais un cul-de-sac.
5. [D] **La seule exception** : ce que **seul Grist** peut faire. Le niveau d'accès du widget (« accès complet au document ») ne se change pas depuis GFS : la phrase dit où cliquer dans Grist, avec les mots de son panneau
   (`an.needsAccess`, `gd.needsAccess`). Toute autre phrase qui renvoie ailleurs sans bouton est un défaut ; GFS tient le relevé des siens dans `docs/impasses.md`.
   [D] **Ne sont pas des renvois** les phrases qui expliquent pourquoi un élément est vide et disent quoi faire dans Grist (ajouter des lignes, cliquer une ligne) : elles restent des phrases, **sans appel « ouvrir dans
   Grist »** au kit (décidé le 04/12 ; la mesure de ce que GFS saurait ouvrir est dans `docs/faits-verifies.md`, fait 263, au cas où un vrai besoin apparaîtrait).
6. [M] **Mesuré** (`labo/run-choisir-sans-impasse.mjs`, vrai Grist 1.7.19, faits vérifiés 260) : « Choisir une personne ». Les phrases de GFS même (guide, annuaire, groupe, espace, partage, plan, tracé, liste vide, « ouvrez le fichier ») ont leur bouton, par une seule
   fenêtre « question + geste » (`js/ui/redirect.js`) ; mesuré dans `labo/run-impasses-gfs.mjs` (faits vérifiés 261). Le relevé, avec ce qui reste, est dans `docs/impasses.md`.

---

## 2. Le manifeste `gfs.json`

### 2.1 Où il est et qui le lit

1. [T] `gfs.json` est à la racine du dépôt de chaque app (pas `manifest.json` : nom des catalogues de widgets de Grist, que
   l'outil d'audit lit comme pages d'entrée).
2. [T] GFS le lit sur son propre site (`apps/<id>/gfs.json`, même origine que le code). L'outil d'envoi de GFS vérifie le
   manifeste de chaque sous-module avant de l'inscrire au **catalogue** : la liste des `id` livrés avec cette version de GFS,
   écrite dans un fichier commité. Un `id` hors catalogue n'est jamais chargé.
3. [D] Un manifeste invalide ne fait pas échouer GFS : l'app est listée grisée, avec le motif.

### 2.2 Les champs

| Champ | Type | Oblig. | Règle |
|---|---|---|---|
| `contrat` | entier | oui | Numéro du contrat suivi (ici 0). GFS grise une app dont le numéro lui est inconnu. |
| `id` | chaîne | oui | `[a-z][a-z0-9-]{1,23}`, unique au catalogue, jamais changé ni réutilisé : il nomme `apps/<id>/`, l'espace de stockage et l'entrée de la liste installée. |
| `nom` | `{ fr, en }` | oui | Nom affiché. |
| `version` | chaîne | oui | Version de l'app. |
| `entree` | chaîne | oui | Page d'entrée : chemin relatif, sans `..`, sans segment qui commence par « _ » ou « . » (Pages ne les sert pas). |
| `tables` | objet | oui | `{ "prefixe": "Publipostage_" }` : le préfixe des tables possédées (2.3). |
| `fichiers` | liste | non | Les tables de fichiers que l'explorateur lit (2.4). |
| `noms` | objet | non | Les autres noms que le document peut donner aux tables et aux colonnes que `fichiers` lit (2.4, point 6) : `{ "<table du manifeste>": { aussi: [autres noms de la table], colonnes: { "<colonne du manifeste>": [autres noms] } } }`. |
| `reglages` | liste | non | Les clés de réglages de la vue que l'app lit et écrit (2.5). |
| `arrivee` | objet | non | Où GFS lit, dans une table du document, que la section est celle de l'app quand la vue n'a aucun réglage : `{ table, colonne, lignes }` (2.5, point 4). |
| `reglagesArrivee` | liste | non | Celles des clés de `reglages` dont une valeur fait s'ouvrir l'app à l'arrivée ; sans elle, toutes les clés de `reglages` comptent (2.5, point 5). |
| `permissions` | objet | oui | Accès, tables, tables internes, capacités (section 3). |
| `extensions` | liste | non | Les extensions de l'app (2.6). |
| `dependances` | chaîne | non | Chemin de la liste des bibliothèques **natives** de l'app (`package.json`) : celles d'une extension n'y figurent pas (2.6, point 4). |
| `natives` | liste | non | Les bibliothèques natives de l'app **rangées par fonction**, pour le choix « CDN ou copie figée » : `[ { "id", "nom": { "fr", "en" }, "bibliotheques": [ { "id", "version" } ] } ]` (2.6, point 14 ; 5.2, point 12). Une bibliothèque n'est que dans une fonction, sa version est exacte. L'app le déclare quand elle lit le choix ; sans `natives`, rien n'est proposé et l'app reste au CDN. Une fonction dont la copie figée est **dans le dépôt de l'app** (l'éditeur) s'écrit `{ "id", "nom", "copieDansApp": true, "poids": <octets> }`, sans `bibliotheques` ; avec `"sansCdn": true` (facultatif, booléen), la copie est son **seul mode** : GFS grise « CDN » avec sa raison, la fonction est toujours dans `copie=` et ne compte pas dans « toutes » (2.6, point 14). |
| `portees` | liste | non | Les bibliothèques que l'app **charge elle-même** (18/11, demande du porteur : « Oui, déclaré par chaque app »), que la fenêtre « Dépendances » montre sous l'app comme « Portées par l'app » : `[ { "id", "nom", "version"?, "adresse", "quand": "demarrage" \| "usage" \| "option", "contient"?, "paquet"?, "note"?: { "fr", "en" } } ]` (2.6, point 17). Une liste vide : l'app dit n'en charger aucune ; le champ absent : elle n'a encore rien déclaré. GFS les écrit d'après la section de son `GFS-ETAT.md` et n'en vérifie rien. |
| `securite` | objet | non | `{ "exceptions": [ { directive, source, decision, pourquoi } ] }` : les adresses larges que le porteur a voulues à la règle S3 (2.6, point 19) ; décidées par lui, écrites par GFS, jamais par l'app. |
| `actions` | objet | non | Ce que l'app accepte de la part des autres (2.7). |
| `ouverture` | objet | non | Ce que l'app sait faire d'une ouverture que GFS lui passe : `{ "fichier": true, "nouveau": true, "importer": true, "lire": true, "modele": true, "personne": true, "reservation": true }` (5.2, point 3 ; 5.4, points 1, 8, 13, 16 et 22). Un genre absent vaut faux : GFS ouvre alors l'app sur son modèle habituel et le dit, et grise « Importer », « Lire », les modèles de « Depuis un modèle », « Insérer dans… » de la fiche d'une personne ou « Réserver » de la fiche d'une salle. |
| `permanente` | booléen | non | `true` : l'app ne se retire pas de la fenêtre « Apps et extensions » (Publipostage+). |
| `vitrine` | objet | non | Ce que la fenêtre « Apps et extensions » montre de l'app (17/11, mosaïque « Vitrine ») : `{ "description": { "fr", "en" }, "captures": [ { "fichier": "publipostage/1.webp", "legende": { "fr", "en" } } ] }`. `description` : plus longue que `texte`, montrée sur la fiche (sinon `texte`). `captures` : six au plus, des fichiers de GFS rangés dans `vitrine/` (`fichier` est relatif à ce dossier : chemin sûr, `.webp`, `.png` ou `.jpg`), car la politique de sécurité du contenu ne charge une image que de GFS ; la première illustre la carte, toutes la fiche. Sans capture, ou si le fichier ne se charge pas, la carte et la fiche montrent l'icône et le nom de l'app. |
| `maturite` | chaîne | non | Le niveau de l'app, que la mosaïque et la fiche montrent par une pastille à côté du nom (18/11, demande du porteur : « indiquer clairement si les widgets sont en alpha, bêta ou V1 et plus ») : `"alpha"`, `"beta"`, ou sa version stable, `"v1"` ou `"v1.1"` (la pastille dit « V1.1 »). C'est le porteur qui le décide, dans le manifeste que GFS tient pour l'app : l'app ne se donne pas son niveau. Absent : aucune pastille (GFS n'invente jamais un niveau) ; mal formé : le manifeste est invalide. Une app stable ne montre pas en plus la ligne « Version » de sa fiche. |
| `modeles` | objet | non | Où sont les modèles de départ de l'app (18/11, « Nouveau > Depuis un modèle », choix « Une galerie commune ») : `{ "catalogue": "publipostage/modeles.json" }`, le chemin relatif sûr (2.1) d'un fichier JSON rangé dans le dossier `modeles/` de GFS, avec ses vignettes à côté. Le catalogue est une liste d'entrées `{ id, type, nom, description?, etiquettes?, vignette?, extensions?, tables? }` (5.4, point 13). Sans `modeles`, l'app garde sa pastille dans la fenêtre « Depuis un modèle », grisée « bientôt ». **`modeles.type`** (facultatif, 18/11, pour une app **sans type de fichier** : Automation+, dont un automatisme est une ligne de sa table) : `{ "valeur": "automatisme", "nom": { "fr", "en" }, "icone"? }`, le type que GFS donne aux entrées de son catalogue (qui n'ont alors pas de `type`) ; il n'ouvre rien d'autre (ni « Nouveau » ni une ligne de l'explorateur), et sa valeur n'est pas celle d'un type de fichier de l'app. **Un manifeste `integre` (un module de GFS : le guide) peut aussi déclarer `modeles`** (10/12) : son catalogue entre dans la galerie par `Controller.templateSources`, ses types sont ceux de ses `fichiers`, et il crée lui-même (11.17, point 14). |
| `classes` | objet | non | La classe de chaque table de l'app pour les règles des personnes (11.2) ; une table non déclarée est du travail courant. |

Un champ inconnu est ignoré (le contrat s'étend par ajout) ; un champ obligatoire absent ou mal formé invalide le manifeste.

*Le 09/11, `ouverture` et `permanente` remplacent deux listes écrites par nom d'app dans le contrôleur de GFS (`ACCEPTS_OPEN` et `ALWAYS_ON`, provisoires depuis l'étape 2) : plus bas, `ACCEPTS_OPEN.<app>.<genre>` se lit `ouverture.<genre>` du manifeste de l'app. Les quatre manifestes sont encore tenus par GFS (`manifestes/`) ; quand une app publie son propre `gfs.json`, elle déclare ces deux champs elle-même.*

### 2.3 Le préfixe des tables

1. [T] Grist retire les « _ » de tête d'un identifiant de table, met la première lettre en capitale et numérote un nom pris
   sans tenir compte de la casse (faits vérifiés, 3). Donc : le préfixe commence par une capitale, ne contient que des
   lettres sans accent et des chiffres, finit par « _ » (`Publipostage_`, `Automation_`, `BI_`) ; il n'est le début d'aucun
   autre préfixe du catalogue (`A_` et `A_B_` ne coexistent pas) ; toute comparaison de noms de tables est insensible à la
   casse.
2. [T] `GFS_` est réservé à GFS (3.2).
3. [T] Le préfixe possédé est lisible et modifiable par son app sans autre déclaration.
4. [T] **`tables.roles`** (facultatif, 23/12) : `{ "<Table>": { fr, en } }`, à quoi sert chaque table de l'app, en quelques mots et sans majuscule (« vos modèles et vos documents »). Le nom de la table commence par le
   préfixe, sous son nom d'aujourd'hui (celui que l'app crée) ; un document qui porte encore un autre nom de `noms` lit le même rôle. GFS s'en sert dans toute fenêtre qui nomme ces tables (6.4 point 51) ; une table sans rôle
   y garde son nom seul.

### 2.4 Les fichiers

Une entrée de `fichiers` par table de fichiers :

| Champ | Contenu |
|---|---|
| `table` | Une table possédée (elle commence par le préfixe de l'app). |
| `colonnes` | `{ id, nom, type, dossier, date }` : noms de colonnes. `id` et `nom` obligatoires ; `type`, `dossier` (chemin séparé par « / »), `date` (colonne Date ou DateTime, en secondes comme Grist la rend), `par` (qui a modifié en dernier), `propositions` (le nombre de propositions de modification en attente, 11.18 point 6) facultatifs. |
| `typeParDefaut` | Le type d'un fichier dont la cellule de type est vide (Publipostage+ : `document`). |
| `types` | Liste de `{ valeur, nom: { fr, en }, icone, couleur, extension }`. `couleur` : `document`, `grille`, `presentation`, `pdf` ou `email` (les cinq familles du cahier 6.5), `annuaire` et `guide` (les types que GFS garde), `formulaire`, `rapport` ou `agenda` (le rose framboise de Form+, l'or de Grist-BI, l'indigo de Calendar+ : 03/12, « une couleur pour tous les types ») ; `macro` pour un type dont l'icône porte les trois feuilles du document, de la grille et de la présentation (24/11) ; sinon neutre. `icone` : identifiant d'une icône du kit [D]. `extension` : l'extension qui possède ce type (absente : le socle). |
| `exclure` | `{ "<colonne>": [valeurs] }` : lignes que l'explorateur ignore (les lignes réservées, comme `reglages`). |
| `commentaires` | La table des commentaires du fichier, pour les notifications (11.18, point 5) : `{ table, fichier, auteur, date, texte }`. GFS la lit, l'app ne change rien. Facultatif. |
| `rangement` | Le rangement propre à l'app (3.1 point 7 du cahier), s'il y en a un : `{ table, utilisateur, fichier, dossier, epingle, ecriture }`, des noms de colonnes. L'explorateur le lit comme point de départ (6.4, point 8). **`ecriture`** (facultatif, décision du porteur du 17/11) : `{ dossiers }`, l'app laisse GFS écrire ce rangement ; alors **la table de l'app fait foi** pour ses fichiers, GFS la lit et l'écrit, et une app ouverte seule montre la même liste que l'explorateur (6.4, point 8). `dossiers` (facultatif, un entier ou un texte) : la valeur de la colonne `fichier` qui marque une ligne d'état de dossier (Publipostage+ : `0`, la colonne `ModeleId`) ; absent, l'app n'a pas de ligne pour un dossier vide et GFS ne lui en écrit pas. GFS n'ajoute jamais une colonne ni une table à l'app : si l'une des quatre colonnes manque, ou la table, GFS range comme avant dans `GFS_Rangement`. Un seul `fichiers[]` par manifeste déclare `ecriture`. |
| `corbeille` | `{ date, par }` : les deux colonnes où GFS marque un fichier mis à la corbeille (la date en secondes comme Grist la rend, la personne), facultatif (décision du porteur du 04/11). Une ligne dont `date` est positive n'est plus listée dans l'explorateur mais dans sa vue « Corbeille », avec son dossier et son rangement. **Seule la table que GFS écrit lui-même en a** (`GFS_Fichiers`, 6.6, point 10) : aucune app ne déclare ces colonnes, GFS n'en ajoute à aucune table d'app. |
| `suppression` | `{ ligne: true, uniques, exclusives, remettre, appel }` : comment GFS retire et remet un fichier de cette table depuis l'explorateur (la corbeille des fichiers d'une app, décision du porteur du 04/11), facultatif. `ligne: true` (le seul mode) : un fichier est une ligne de la table, la retirer le supprime et la remettre le restaure. `uniques` : colonnes dont la valeur désigne un fichier (un jeton) : si une ligne de la table la porte déjà, il n'y a rien à restaurer. `exclusives` : colonnes booléennes qu'une seule ligne peut porter (« le modèle par défaut ») : le fichier restauré ne la reprend pas si une autre ligne l'a. `remettre` : `{ colonne: valeur }` posées à la restauration à la place des valeurs gardées. `appel: true` : le fichier tient à plus qu'une ligne (un formulaire, sa section, son lien public : Form+) ; avant de retirer la ligne, GFS demande à l'app ouverte de fermer ce qui y est lié (l'appel `supprimer`, 5.4, point 10), et grise le geste tant que cette app n'est pas ouverte. Sans recette, « Mettre à la corbeille » est grisé pour les fichiers de cette table et un clic dit pourquoi.  **`liees: [{ table, colonne, fichier }]` (23/12, Board+ ; 6.4, point 44)** : ce qui part avec le fichier quand il est supprimé pour de bon (jamais à la corbeille) : les lignes de ces tables de l'app (du préfixe) dont `colonne` porte la clé que `fichier`, une colonne de la table du fichier, portait dans la copie gardée par la corbeille ; même forme que `poids.liees`. **Une app seule, sans GFS, garde sa propre gestion de ses fichiers** : seul GFS lit cette recette (6.7). |
| `copie` | `{ ligne: true, uniques, exclusives, valeurs, appel }` : comment GFS copie un fichier de cette table depuis l'explorateur (« Dupliquer », Ctrl+C puis Ctrl+V ; décision du porteur du 04/11), facultatif. `ligne: true` (le seul mode) : un fichier est une ligne de la table, le copier, c'est ajouter une ligne qui a les mêmes valeurs. `uniques` : colonnes dont la valeur désigne un fichier (un jeton) : la copie les a vides (l'app lui en donne un quand elle en a besoin). `exclusives` : colonnes booléennes qu'une seule ligne peut porter (« le modèle par défaut ») : la copie ne la porte pas. `valeurs` : `{ colonne: valeur }` posées à la place de celles de l'original (elles passent en dernier : l'app décide). Le nom de la copie est le premier nom libre (« Contrat (1) ») ; la date et l'auteur restent ceux de l'original (le contenu est le même : l'app les met à jour quand elle enregistre) ; les pièces jointes restent **citées** par les deux lignes (rien n'est envoyé : Grist garde une pièce tant qu'une cellule la cite). `appel: true` (seul, sans `ligne`, il suffit) : le fichier tient à plus qu'une ligne ; c'est l'app ouverte qui le copie (l'appel `dupliquer`, 5.4, point 11) sous le nom que GFS a calculé, et GFS n'écrit rien dans la table. Sans recette, « Dupliquer » est grisé pour les fichiers de cette table et un clic dit où le faire. **Une app seule, sans GFS, garde sa propre gestion de ses fichiers** : seul GFS lit cette recette. |
| `poids` | `{ pieces: { colonne, taille }, liees: [{ table, colonne, fichier }] }` : ce que pèse un fichier de cette table en plus de sa ligne (le poids dans l'explorateur, demande du porteur du 04/11), facultatif. `pieces` : le fichier EST une pièce jointe (un PDF de GFS) ; `colonne` est la colonne de pièces jointes, `taille` celle qui dit sa taille en octets. Le poids du fichier est celui de sa ligne plus cette taille, et deux fichiers qui citent la même pièce (une copie) ne la comptent qu'une fois dans une somme. `liees` : des lignes d'une AUTRE table de l'app (son préfixe, comme `table`) qui suivent le fichier, par une clé (les versions d'un modèle de Publipostage+) ; `table` est cette table, `colonne` la colonne qui porte la clé dans la table liée, `fichier` la colonne du fichier qui porte la même clé. Le poids du fichier compte, en plus, les octets de toutes les lignes liées dont la clé est la sienne ; une clé vide ne rattache rien ; une table liée absente ou illisible ne compte rien (GFS le dit dans la console) ; deux fichiers de même clé (une copie qui n'aurait pas vidé la sienne) ne comptent ces lignes qu'une fois dans une somme. **Les tables que GFS écrit lui-même (`GFS_Fichiers`) ont `pieces` ; une app déclare `liees` dans le manifeste que GFS garde d'elle**, jamais `pieces` : ses lignes pèsent ce que leurs cellules pèsent (les pièces jointes qu'une ligne d'app cite ne sont pas comptées avec elle). |
| `partage` | `{ liees: [{ table, colonne, fichier?, acces? }] }` : les tables de l'app (son préfixe, comme `table`) dont chaque ligne renvoie à la ligne du fichier par une **Référence** (`colonne`), ou par **la même clé de texte** quand `fichier` dit la colonne du fichier qui la porte (les versions de Publipostage+, rangées par `Jeton`), et suit son partage (11.19), facultatif : les événements d'un agenda de Calendrier+, les versions de Publipostage+ et de Board+. `acces: 'ecriture'` (seul mot permis) **retire la règle des lecteurs** : la table n'est lue ni écrite que de ceux qui **écrivent ou administrent** le fichier, un lecteur n'y lit rien (les versions : le passé d'un fichier n'est pas à qui ne fait que le lire, 11.19 point 9). GFS recopie sur la table liée les six listes du fichier et lui pose les règles du fichier, adaptées, dans la même liasse que celles du fichier ; il ne touche pas à une table liée qui porte déjà des règles d'un autre auteur, ni à une colonne qui n'est pas une Référence vers la table du fichier. L'app ne change rien : elle ne lit ni n'écrit les colonnes `GFS_…`. |

1. [T] L'identifiant d'un fichier est la valeur de `colonnes.id`, prise comme texte (pour Publipostage+, le numéro de ligne).
2. [T] GFS lit la table entière (l'API de Grist n'a pas de projection par colonne), ne garde que les colonnes déclarées, et n'y
   écrit que le nom d'un fichier que la personne renomme dans l'explorateur (6.3, point 2). Une colonne déclarée mais absente
   de la table se lit comme vide : un document ancien n'a pas toutes les colonnes. Coût mesuré à l'étape 2 dans un document
   lourd (Publipostage+ y range le contenu des modèles : 118 modèles, environ 20 Mo) : l'explorateur est prêt 2,7 s après le
   démarrage (première lecture 2,9 s), puis 0,2 à 1,6 s ; Grist ne sait pas lire une partie d'une table, donc la lecture prend
   toute la table.
3. [T] Un fichier dont le type n'est pas dans `types` est listé grisé, jamais ouvert (section 6.5).
4. [T] **`suppression` est ce que l'app dit, pas ce que GFS devine.** GFS ne retire jamais la ligne d'un fichier d'une app sans recette déclarée, et ne retire que la ligne du fichier : ce que l'app garde ailleurs (les fils de commentaires, le rangement propre, les choix d'export, souvent accrochés au numéro de ligne) reste en place, et GFS restaure la ligne **au même numéro** quand il est libre, pour que tout se raccroche. Ce qui est accroché au fichier par une autre clé (l'historique des versions de Publipostage+, rangé par `Jeton`) n'est pas suivi par la recette `ligne` : l'app qui le purge comme orphelin le perd (6.7, point 6). Un fichier qui tient à plus qu'une ligne (un formulaire, sa section et son lien public, comme Form+) déclare `appel: true` : la recette n'écrit pas à la place de l'app, elle demande à l'app ouverte de fermer ce qui est lié avant que GFS retire la ligne (5.4, point 10). **La même règle vaut pour `copie`** : GFS n'ajoute jamais la ligne d'un fichier d'une app sans recette déclarée, n'écrit que les colonnes de données que Grist rend (jamais une formule, jamais une colonne absente : une seule action en échec annule tout le lot), et ce que l'app accroche à l'original par une autre clé (l'historique des versions de Publipostage+, rangé par `Jeton`) n'est pas copié : la copie a un jeton vide, donc son propre historique, à venir. Ce qui renvoie à la même ligne source (les règles « Tables liées » d'un modèle) est repris tel quel.

5. [T] **Le poids est une estimation, jamais ce que Grist compte pour sa limite.** Le poids d'un fichier est la somme des octets de ses cellules telles que GFS les a lues (texte en UTF-8, entier de 1 à 8 octets, flottant 8, booléen 1, rien 0 ; toutes les colonnes de la table, déclarées ou non, sauf l'identifiant et le rang), plus, pour un fichier qui est une pièce jointe, la taille de la pièce (`poids.pieces`). Un dossier pèse la somme de ses fichiers, sous-dossiers compris ; le pied de fenêtre, celle de ce que la liste montre ; une pièce citée par plusieurs fichiers n'y compte qu'une fois.
   À la corbeille, un fichier d'app pèse sa ligne de `GFS_Corbeille` (6.7), dont la copie JSON de la ligne fait presque tout. L'estimation ne compte ni l'historique des actions de Grist ni les pages libres du fichier : sur un vrai Grist 1.7.19, elle est à 0,1 % de l'octet exact pour de gros textes (les modèles) et de 16 à 47 % en dessous pour de toutes petites lignes, jamais au-dessus (faits vérifiés, 32). Rien n'est écrit dans le document : le poids se recalcule à chaque lecture. Le total du site, lui, n'est pas lisible depuis un widget.
   La case « + pièces jointes » du pied de fenêtre ajoute au total **les pièces jointes du document qu'aucun fichier de l'explorateur ne cite** (vivants ou à la corbeille) : **La case est cochée par défaut** (demande du porteur, 25/11) : GFS lit `_grist_Attachments` par son port (accès complet) derrière la liste, à l'ouverture de l'explorateur et à chaque relecture des fichiers tant qu'il se voit (jamais explorateur fermé), et, décochée par la personne, ne lit plus rien ; il lit une seule fois par cochage et par relecture des fichiers, et compte, comme Grist, une pièce par `fileIdent` distinct, sans les lignes dont `timeDeleted` n'est pas vide, à la plus grande taille (une pièce que plus aucune cellule ne cite compte jusqu'au passage de Grist, toutes les heures). Elle ne dépend pas de la vue, n'est pas retenue d'une ouverture à l'autre et n'écrit rien ; sans accès complet, ou si la lecture échoue, elle est grisée et dit pourquoi (faits vérifiés, 39).
   **La fenêtre « Poids du document »** (lot 4) : le total du pied est un bouton (arrêt de Tab, `aria-haspopup="dialog"`) ; un clic ouvre une fenêtre qui dit d'abord ce que la liste montre (l'estimation ci-dessus, avec les pièces jointes si
   la case est cochée), puis ce que Grist garde, lu dans sa base (6.6, point 14) : le fichier entier, les tables (somme), les pièces jointes (**leur poids d'abord**, comme Grist les compte, puis ce que le fichier en garde : « 146,7 Mo · dans le fichier : 0 o » ; le poids vient de
   la base et, quand elle ne le donne pas (lecture refusée par un pare-feu), de la table des pièces jointes lue par l'API des widgets, comme le chiffre de la liste, case cochée ou non ; décidé le 10/12 ; le nom de la ligne dit, entre parenthèses, où Grist range les pièces : « Pièces jointes (stockage externe) », interne ou mixte, lu par `GET /attachments/transferStatus` avec le jeton en lecture seule, le réglage du document
   (`GET /attachments/store`) ne servant que quand aucune pièce n'est rangée ; rien de lisible : le nom seul), l'historique des modifications, le reste (pages
   libres, index et tables internes de Grist) ; enfin chaque table avec son poids exact, **du plus lourd au plus léger, lues l'une après l'autre** (Grist coupe une lecture de plus d'une seconde). Rien n'est écrit ni gardé : tout se relit à chaque ouverture, et
   fermer la fenêtre arrête la lecture. Une table que Grist coupe dit « trop longue » sans retenir les autres. **Sans le droit de tout copier** (403) ou si Grist ne répond pas, la fenêtre reste, grisée, avec la raison ; l'estimation reste. Elle ne
   donne aucun « x % de 15 Go » : le total du site n'est pas lisible depuis un widget, et ce que compte la limite (les pièces jointes de tous les documents, ou les fichiers entiers) n'est pas connu ; les deux chiffres sont dans la fenêtre (faits vérifiés, 43).
   Les lignes liées (`poids.liees`) sont lues avec les fichiers, à chaque ouverture de l'explorateur et à chaque relecture, par `fetchTable` de la table liée (une seule fois par déclaration, jamais une lecture par fichier) : leur coût est celui de la table (Publipostage+ plafonne ses versions à 3 Mo pour tout le document : moins de 0,4 s de plus à l'ouverture, dans le bruit de la mesure, faits vérifiés, 41). À la corbeille, l'entrée d'un fichier pèse sa ligne de `GFS_Corbeille` seule : ses lignes liées restent dans leur table, et l'app décide de les garder ou de les retirer (6.7, point 6).
   **La liste ne lit pas les cellules lourdes : dès la toute première visite, et tant que le document n'est pas connu léger** (25/11, choix du porteur après la mesure d'un GFS très chargé : faits vérifiés, 161 et 166). L'explorateur demande à Grist, par une lecture SQL **en lecture seule** (la route de la fenêtre « Poids du document », `js/explorer/explorer-sql.js`), les seules colonnes que le manifeste déclare plus les octets des autres, en une lecture de la structure puis une lecture par table lancées ensemble, pour les seules tables de fichiers que le document a : un modèle de 500 Ko n'est pas lu pour afficher son nom. Les fichiers et leurs poids sont ceux de la lecture complète, à l'octet près. Ce que la lecture a compté choisit la suivante : 4 Mo de fichiers ou plus, la lecture légère reste ; moins, la lecture complète la remplace (un document léger se lit plus vite en entier : aucune lecture SQL à attendre ; le démarrage prépare quand même le cadre d'envoi et un jeton, `Transfer.warm`, un aller-retour que la liste n'attend pas). GFS en garde un souvenir, un seul nombre par document (le poids de ses fichiers) sous la clé `gfs.heavy.<identifiant du document>` du navigateur de GFS, sans contenu ni nom : la visite suivante prend d'emblée la bonne lecture ; sans souvenir (première visite, navigateur qui refuse de garder, Grist qui tarde à dire le nom du document), la lecture légère sert d'abord. Les tables de fichiers des apps ne se lisent pas en entier derrière la liste : l'app qu'on ouvre lit la sienne quand elle en a besoin (une lecture en fond, essayée le 24/11, retardait la demande de jeton de l'app et chargeait le serveur à chaque rafraîchissement, faits vérifiés, 151 et 153). **Sans le droit de tout copier (403, un document à règles d'accès), au moindre refus ou serveur muet, la lecture légère s'éteint pour la session** et la lecture complète reprend, sans jeton qui peut écrire (faits vérifiés, 86).
   **Une lecture complète que Grist coupe n'est pas redemandée sans fin** (le garde-fou, `js/explorer/read-guard.js` ; faits vérifiés, 166). Au-delà d'environ 500 Mo dans une table, Grist ne sait plus l'envoyer en entier : il coupe la connexion de la page et reconstruit le cadre de GFS, qui redémarrait et redemandait la table toutes les 8 s. GFS note chaque lecture complète d'une table de fichiers avant de la lancer, et efface la note dès qu'elle rend (`sessionStorage` de GFS, clé `gfs.reading.<identifiant du document>.<table>` : un compte et une date, par onglet, sans contenu). Une page qui démarre et trouve une note relit cette table seule (plusieurs tables sont en vol quand Grist coupe : lue seule, celle qui coupe se désigne) ; **après trois lectures de suite sans fin, elle ne la relance plus d'elle-même** : la liste se montre sans les fichiers de cette app, et le dit (« fichiers non listés… GFS réessaiera dans quelques minutes »). GFS réessaie après deux minutes, doublées à chaque nouvel échec, une demi-heure au plus. Rien ne distingue une coupure d'une page que la personne recharge pendant la lecture (mesuré) : trois rechargements de suite pendant une lecture lente donnent la même phrase, pour deux minutes. Sans stockage, ou sans identifiant de document, il n'y a pas de garde-fou. Il ne couvre que la liste : une app qui demande elle-même toute sa table fait encore couper la connexion ; GFS revient alors à la liste, sans boucle (mesuré).
   **Une lecture SQL que le serveur refuse n'est pas redemandée, et un document à règles d'accès se lit avec le jeton qui peut écrire** (`js/broker/sql-gate.js`, essai `test/sql-gate.test.mjs` ; faits vérifiés, 173 et 43). Les deux lectures que GFS fait sans geste de la personne par `GET /sql` (le nombre de lignes d'une table que le document porte sous deux noms, et la lecture légère des fichiers ci-dessus) passent par une même mémoire. Elles partent d'abord avec le jeton **en lecture seule**. Un document à règles d'accès le refuse (403 lisible) même à son propriétaire, et ne rend `/sql` qu'au jeton qui peut écrire, au propriétaire seul : un éditeur et un lecteur sont refusés des deux façons (mesuré, faits vérifiés 43 et 173). **Après ce premier refus, la page passe au jeton qui peut écrire** (choix du porteur du 25/11 : « Lecture rapide avec le jeton du poids » ; un document de 147 Mo à règles d'accès se lisait en 20 s, en entier) : la lecture refusée repart avec lui, une fois, et toutes les suivantes partent d'emblée avec lui ; l'onglet se souvient 30 minutes que le jeton prudent est refusé (`gfs.sql.<identifiant du document>` = `writable:<date>`), et la console ne reçoit plus le refus. Ce jeton ne lit que des `SELECT` que GFS écrit (jamais un texte lu d'ailleurs), va au serveur du document dans l'adresse de la requête, comme celui du poids, n'est jamais donné à une app, jamais écrit, et jamais gardé plus de 15 secondes en mémoire de la page (voir « Le départ de la liste » plus bas) ; il ne donne au propriétaire que ce que Grist lui rend déjà, les règles d'accès ne sont pas contournées (Grist décide). **Un refus de ce jeton-là ferme la lecture pour la page** (un éditeur, un lecteur : `denied`, 30 minutes sur l'onglet) ; l'explorateur lit alors les tables en entier, comme avant. **Une page qui n'a encore rien vu passer ne lance qu'une lecture à la fois** (23/12, relecture du lot « première ouverture », faits vérifiés 371) : la première part seule, les autres attendent son sort (si elle est refusée, aucune ne part ; si elle aboutit, toutes partent ensemble) ; un serveur qui refuse ne reçoit donc qu'**un** refus par page, pas un par table (mesuré dans un vrai Grist : 4 refus avant ce garde-fou, 1 après), et la console ne reçoit pas une ligne rouge par table. Une lecture qui a abouti laisse sur l'onglet la note `ok` (`gfs.sql.<identifiant du document>` = `ok:<date>`, 30 minutes, sans requête ni nom ni jeton) : les pages suivantes de l'onglet lancent leurs lectures ensemble, comme la note `writable` le fait. Une erreur de réseau (un pare-feu qui refuse sans en-tête CORS ressemble à un serveur éteint) ferme aussi la lecture et se garde 10 minutes ; un délai dépassé ou une réponse sans lignes ne ferment que la page, une lecture coupée par Grist (400) ne ferme rien. Sans cela, le navigateur écrivait dans la console de la personne chaque requête refusée, à chaque affichage de l'explorateur puis à chaque rechargement. La fenêtre « Poids du document » et la surveillance du poids ont leur propre lecture (`escalating` : elles partent d'emblée avec le jeton qui peut écrire quand cette mémoire sait le refus, `denied()`).

   **L'index des noms : Grist tient une table-résumé de chaque table de fichiers, que le propriétaire demande** (26/11, choix du porteur : « Index tenu par Grist » ; `js/explorer/index-model.js`, `index-reader.js`, `js/rights/index-control.js` ; faits vérifiés, 182). Pour un gros document à règles d'accès, que Grist ne laisse lire qu'en entier, la liste ne se relisait pas toute seule (lire un contenu pour rafraîchir un nom est exactement ce qu'on évite). Le propriétaire (seul) choisit « Index des noms… » dans « Réglages » : une fenêtre dit les tables concernées et ce que Grist ajoute (une table de plus par table de fichiers, une colonne d'aide `GFS_Key` = numéro de ligne pour une table dont l'identifiant est `id`, une page par résumé que GFS range sous la sienne), puis GFS écrit en un ou deux gestes. Le résumé est groupé par l'identifiant du fichier ; ses colonnes sont celles que la lecture légère garde, sans le contenu, plus `GFS_Row` (le numéro de ligne d'origine) et `GFS_Weight` (les octets de la ligne, calculés par le moteur de Grist comme `cellBytes`, y compris ceux des tables liées, `poids.liees`, qui ont leur résumé). **Les règles d'accès de GFS sur la table sont recopiées sur son résumé, en lecture seule** (sans elles, le résumé laisserait voir les noms des fichiers des autres) ; une table qui porte des règles que GFS n'a pas écrites n'a pas d'index. Le résumé se lit en quelques millisecondes (`fetchTable`, sans API REST, sans lire un contenu) : l'explorateur se rafraîchit alors toutes les 5 s, créations, renommages et suppressions comprises. **Une lecture par l'index se refuse (l'explorateur lit comme avant) dès qu'elle risquerait de cacher un fichier** : résumé absent ou illisible, colonne que l'explorateur demande et que le résumé n'a pas, clé d'un fichier non unique. La corbeille de GFS (`GFS_Trash`) n'a pas d'index. Rien n'est créé sans l'accord du propriétaire ; rien ne se perd si l'index est retiré.

   **Le départ de la liste : deux échanges de moins** (23/12, choix du porteur « ok pour A et B » ; `js/explorer/explorer-sql.js` `schemaFromStructure`, `js/broker/transfer.js` `#sqlToken` et `warm`, faits vérifiés, 371). (1) **La première lecture légère d'une page tire la structure de ce que GFS a déjà lu au départ** (`_grist_Tables` et `_grist_Tables_column`, la vague de `warmStructure`, partagée 3 s par `broker/startup-reads.js`) au lieu de la redemander à Grist par un `SELECT` (la première lecture de lignes d'une page part alors seule tant que l'onglet n'a rien vu passer, paragraphe précédent : ce qui coûte un tour de plus à la toute première visite d'un onglet, mesuré dans les faits vérifiés 371) : mêmes tables, mêmes colonnes, mêmes types, même ordre que `schemaStatement` (`manualSort` et `gristHelper_*` écartés ; un essai compare les deux). Une table absente, une colonne illisible, une lecture refusée : la structure demandée par SQL reprend, comme avant. Les passages suivants (rafraîchissement toutes les 5 s, retour sur l'onglet) lisent la structure par SQL, car une table ou une colonne a pu naître depuis. (2) **Le jeton d'une lecture SQL est gardé en mémoire de la page, 15 secondes au plus** (la moitié de sa vie quand Grist dit `ttlMsecs`, `SQL_TOKEN_REUSE_MS`) : les lectures d'un même passage, et celle qui suit de près, partent avec le même au lieu d'en demander un chacune (un aller-retour de réseau chacune). Un jeton en lecture seule et un jeton qui peut écrire sont gardés à part ; un jeton que Grist refuse de donner n'est pas gardé ; `close()` les oublie. **Le contrat « jamais gardé » du jeton devient « jamais écrit, jamais donné à une app, jamais gardé plus de 15 secondes »** : il reste dans un champ privé de la page de GFS, que ni une app (sous-cadre sans `allow-same-origin`) ni un message ne lit. (3) **`transfer.warm()` prépare le cadre d'envoi et ce jeton dès `grist.ready`**, pendant que la structure se lit, au lieu d'attendre la première lecture ; un échec est silencieux (la lecture le redemande). Le jeton est demandé à chaque démarrage, même quand la lecture légère ne servira pas (un document connu léger : un `getAccessToken` de plus par ouverture, sans effet sur le temps) ; aucune lecture de plus qu'avant, aucune écriture.

   **L'index des noms est proposé, une fois, quand la lecture légère est refusée** (23/12, même choix ; `js/explorer/index-offer.js`, `js/rights/index-control.js` `possible()`, essai `test/index-offer.test.mjs`, labo `run-index-offre.mjs`). Quand la lecture légère est fermée **parce que le serveur l'a refusée** (Grist, 403 : `denied`, ou un pare-feu sans en-tête CORS : `network`, `SqlGate.refused()` puis `stats.refused` ; **pas** pour un délai dépassé, un jeton qui ne vient pas, un cadre d'envoi qui ne se charge pas ou une lecture coupée par Grist, 400 : le bandeau dirait un refus qui n'a pas eu lieu, relecture du 23/12), que l'explorateur a donc lu des fichiers en entier (`stats.bytes` de 10 Mio ou plus) et qu'il n'y a pas d'index (`stats.indexed` faux), la zone d'avis de l'explorateur porte un bandeau : « La lecture rapide est refusée : la liste lit les fichiers en entier, environ {n} s à chaque ouverture ou rafraîchissement. L'index des noms l'accélère. » (trois lignes à 700 × 400), avec « Créer l'index des noms… » (la fenêtre de « Réglages » > « Index des noms… », **qui demande toujours l'accord : rien n'est créé par le bandeau**) et « Plus tard » (le bandeau ne revient pas dans cet onglet, mais revient dans un onglet neuf : `gfs.indexoffer.<identifiant du document>` = `later` dans le stockage de session ; sans stockage, il revient à chaque ouverture). Il n'apparaît **que si l'index est possible** (propriétaire du document, aucune règle d'accès d'autrui : `IndexControl.possible()`, une seule vérification par page) : jamais une impasse, jamais pour un éditeur. Il disparaît quand l'index existe ou que la lecture n'est plus coûteuse. Rien n'est écrit dans les réglages de la vue.

6. [T] **Une app qui renomme ses tables ou ses colonnes dit les deux jeux de noms (`noms`, décision du porteur du 18/11 : « ne laisse pas de chantier en attente »).** Publipostage+ passe de `Publipostage_Modeles` et `Nom` à `Publipostage_Templates` et `Name` ; un document porte l'un ou l'autre jeu, ou un mélange le temps du renommage (une table renommée, une autre pas encore). Le manifeste garde les noms d'avant dans `fichiers` et dit les autres dans `noms` ; **GFS lit le document** (`_grist_Tables`, `_grist_Tables_column`, une fois avant chaque lecture des fichiers, seulement quand un manifeste dit `noms`) **et réécrit les noms de `fichiers` en ceux que le document porte** (`js/apps/doc-names.js`) : la liste de l'explorateur, le rangement de l'app, le poids et ses tables liées, le renommage, la corbeille, la copie et le partage parlent tous au document par ses vrais noms. Cinq règles :
   - le manifeste lu n'est jamais modifié : la copie réécrite garde `canonique` (le nom de table du manifeste) et `renommees` (les colonnes que le document nomme autrement) ;
   - **ce que GFS garde pour lui s'écrit sous les noms du manifeste, quel que soit le jeu du document** : la colonne `Table` de `GFS_Corbeille` et les clés de l'instantané d'une ligne mise de côté. Un modèle mis à la corbeille AVANT le renommage d'un document se restaure donc APRÈS, sous les noms que le document porte alors (mesuré, faits vérifiés 129) ;
   - un nom que le document ne porte pas ne change rien : la table (que l'app n'a pas encore créée) ou la colonne (un document ancien) garde le nom du manifeste, et la lecture dit « vide » comme avant ;
   - **quand le document porte plusieurs noms d'une même table (le nom du manifeste ET un autre), GFS lit la table qui a des lignes ; si les deux en ont, ou si aucune, ou si le nombre est inconnu, l'autre nom du manifeste (`aussi`, celui où l'app va)** : c'est la règle que l'app applique elle-même (consigne Publipostage+ 096, livrée le 25/11, faits vérifiés 158) ; une colonne qui porte deux noms : l'autre nom ; GFS le dit dans la console (un avertissement). Le manifeste garde donc, dans `noms`, **l'ancien nom en nom du manifeste et les noms où l'app va dans `aussi`**. **GFS lit toujours les deux jeux, sans date de fin** (décision du porteur, 25/11) ;
   - **l'app dit à GFS quand ses noms changent** (un nom ajouté, une table de plus que GFS lit) : « Changements qui touchent GFS » ; le manifeste est la copie que GFS en tient, et un nom que `noms` ne donne pas est un nom que GFS ne sait pas lire. Sans `noms`, rien ne change : les manifestes d'avant se lisent comme avant.

### 2.5 Les réglages

1. [T] `reglages` liste les clés de la tranche de l'app. Un réglage garde ce qui se refait en un clic, jamais une définition
   (cahier 5.5).
2. [T] Une clé n'est pas déclarée par deux apps du catalogue (l'outil d'envoi le vérifie) et ne commence pas par `gfs.`. Si deux
   apps existantes portaient la même clé, le cas se décide avec le porteur.
3. [T] Les clés existantes sont gardées telles quelles ; toute clé nouvelle porte le préfixe de son app (Publipostage+ : `pp_`).
4. [T] **`arrivee`** (facultatif) : une app qui range de quoi rouvrir sa vue dans une table du document, et non dans les réglages de la
   vue (Automation+ 0.15.0 : son graphe est la ligne `Workflow` de la table `Automation`, et elle n'écrit plus la clé `workflow` quand
   la table existe), le dit ainsi : `{ "table": "Automation", "colonne": "Table", "lignes": { "Type": "Workflow" } }`. `table` est une
   table que l'app lit (`permissions.lit`) ; `colonne`, celle de ses colonnes qui dit la table de la vue ; `lignes` (facultatif), les
   valeurs que doit porter la ligne (des textes, comparés tels quels, `Type` = `Workflow` : un `Log` ou un `Lock` ne désigne pas la
   vue). GFS ne s'en sert qu'à l'arrivée, aux conditions de 7.4, point 7 ; il ne fait que comparer, il ne lit jamais une valeur comme
   du code ni comme une adresse. L'app qui garde aussi une clé de réglage (`reglages`) reste reconnue par elle d'abord.
   **`aussi`** (facultatif, 25/11, décision du porteur : « tout en anglais » et « GFS lit les deux jeux de noms, sans date de fin ») : les autres noms de la
   table, celui d'avant le passage à l'anglais (Automation+ : `{ "table": "Automation_Store", "aussi": ["Automation"], … }`). Une liste non vide de noms, jamais
   celui de `table`, que `permissions.lit` couvre ; ils peuvent être hors du préfixe de l'app (un nom d'avant sa règle de préfixe). GFS lit **la table qui a des lignes** ;
   si plusieurs en ont, ou aucune, la première de la liste (`table`) : même règle que `noms` (2.4, point 6). La table d'avant n'est lue que si la nouvelle est absente ou vide.
5. [T] **`reglagesArrivee`** (facultatif, décidé par le porteur le 12/11) : parmi les clés de `reglages`, celles dont **une valeur dit à GFS d'ouvrir l'app à
   l'arrivée** (7.4, point 7). Une clé de `reglages` qui n'y est pas se lit, s'écrit et se retire comme les autres, mais ne désigne pas l'app : une vue qui n'a
   que celle-là arrive sur l'explorateur, et non sur la page de départ de l'app. Publipostage+ : `["modeleDeLaVue", "modeleSelonLigne"]` (un modèle choisi pour la
   vue, ou une règle qui en choisit un selon la ligne) ; ses droits d'accès, la colonne de la date du dernier export et celle des pièces jointes (`droitsAcces`,
   `dateDernierExport`, `pp_attach_column`, `pp_attach_mode`) ne disent pas quoi ouvrir. Sans `reglagesArrivee`, toutes les clés de `reglages` comptent (Automation+ :
   `workflow`). Chaque entrée est une clé de `reglages` de la même app (le manifeste est refusé sinon) ; une liste vide : aucune clé ne fait ouvrir l'app.

### 2.6 Les extensions

Une entrée par extension : `{ id, nom: { fr, en }, texte: { fr, en }, poids, dossier, pointsEntree, bibliotheques }`.

1. [T] `dossier` est un chemin relatif à l'app (`extensions/graphique/`) ; `poids` est une indication en Ko pour la fenêtre
   d'installation.
2. [T] `pointsEntree` liste ce que l'extension ajoute à l'app : `{ genre, id }` où `genre` vaut `bouton`, `menu`, `type` ou
   `export`. Le socle de l'app dessine le grisé de chacun (cahier 4.6) ; un `type` renvoie à `fichiers[].types[].extension`.
3. [T] Une extension n'a aucun effet dans l'app seule : `contexte.extensions` y est vide.
4. [T] **La bibliothèque d'une extension est non native : GFS la porte** (décision du porteur, 14/10 ; cahier 4.7). Le code de
   l'extension, c'est-à-dire la façon dont l'app se sert de la bibliothèque, reste dans l'app ; la bibliothèque, son
   chargement, sa liste et ses empreintes sont à GFS. Le dépôt de l'app ne la nomme ni dans sa liste (`dependances`), ni dans
   son import map. **Sa CSP garde l'adresse exacte du CDN que donne le catalogue, et rien d'autre** : GFS ne peut imposer
   aucune politique à un sous-cadre (3.7, point 4), donc sans cette adresse le navigateur refuse le CDN ; la copie de GFS
   passe avec `'self'`, sans rien nommer (5.2, point 5). Confirmé par le porteur (14/10) : l'éditeur et les exports restent
   natifs, avec leurs bibliothèques dans la liste de l'app.
5. [D] `bibliotheques` liste ce que le code de l'extension exige : `{ id, version }`, par exemple
   `{ "id": "plotly", "version": "2.13.2" }` (la version de Grist, celle pour laquelle le dessin du graphique est écrit).
   Ni adresse, ni empreinte, ni mode : elles sont à GFS. Une extension peut en exiger plusieurs : `graphique` exige depuis le
   03/11 `plotly` 2.13.2 (l'import des graphiques de Grist) **et** `echarts` 6.1.0 (Apache-2.0, le moteur des graphiques que l'app
   crée, « Créer un graphique… » ; demande de Publipostage+ du 02/11, réponse : consigne 042). Les deux suivent le même mode, CDN ou copie de GFS, et
   l'extension n'est servie que si le catalogue les a toutes : sans ECharts, « graphique » reste grisée avec ce qui manque, jamais
   servie à moitié. **22/12 : Plotly est sorti** (la consigne 131 de Publipostage+ : le graphique de la page se dessine par le module graphique du kit) ; `graphique`
   n'exige plus que `echarts` 6.1.0, et GFS ne sert plus Plotly (fait 341). L'exemple ci-dessus reste celui d'une déclaration.
6. [D] GFS tient un catalogue des bibliothèques d'extensions : pour chacune, `id`, `version`, l'adresse du CDN avec son
   empreinte (`cdn: { src, integrite }`, ou `cdn: null` au point 11) et le fichier de la version vendorisée avec la sienne
   (`vendorise: { chemin, integrite }`), tirés par son outil d'une liste de son dépôt (`package.json`). Le catalogue est publié
   avec GFS : la source d'une bibliothèque n'est jamais lue dans un réglage, une table ou un message d'une app (cahier 3.2,
   point 3). Une extension dont une bibliothèque exigée manque au catalogue (identifiant ou version) est grisée dans GFS, avec
   la raison.
7. [D] Le mode, CDN (le défaut, sauf `cdnAccepte: false`, point 15) ou vendorisé, se choisit dans GFS, à l'activation de l'extension ; l'app ne le connaît pas.
   [Q] Où se retient ce choix (par extension, ou pour toute la section) : cahier, question 11.
8. [T] **Un fichier assemblé, quand plusieurs paquets doivent partager leurs instances avec l'éditeur natif de l'app** (choix du
   porteur, 16/10, sur la demande d'écriture en direct de Publipostage+). Les six paquets de cette demande importent
   `prosemirror-*` et `@tiptap/core` : si l'extension apporte sa propre copie de ProseMirror, le texte se synchronise mais les
   curseurs des autres disparaissent sans une erreur, et une carte d'importation posée à l'exécution est refusée par la CSP de
   l'app (faits vérifiés, 9). GFS construit donc **un seul fichier module**, qui contient les paquets demandés et leurs
   dépendances (par exemple `lib0`) et laisse en noms nus les bibliothèques natives de l'app, que la carte d'importation de
   l'app nomme déjà. L'entrée du catalogue (point 6) porte alors `forme: "module"`, `contient` (les paquets npm et leurs
   versions exactes), `modules` (les paquets que l'extension prend dans le fichier) et `externes` (les noms nus que le fichier
   laisse à l'app) :

   ```json
   { "id": "edition-live", "version": "1.0.0", "forme": "module", "poids": 145862,
     "contient": [ { "paquet": "yjs", "version": "13.6.33" }, … ],
     "modules": [ "yjs", "y-protocols/awareness", "@tiptap/y-tiptap", "@tiptap/extension-collaboration",
                  "@tiptap/extension-collaboration-caret" ],
     "externes": [ "@tiptap/core", "prosemirror-model", "prosemirror-state", "prosemirror-transform", "prosemirror-view" ],
     "cdn": { "src": "https://cdn.jsdelivr.net/gh/<propriétaire>/<dépôt>@<commit complet>/prototype/vendor/edition-live/1.0.0/edition-live.js",
              "integrite": "sha384-…" },
     "vendorise": { "chemin": "vendor/edition-live/1.0.0/edition-live.js", "integrite": "sha384-…" } }
   ```

   L'app ne nomme toujours aucun de ces paquets dans sa liste ni dans sa carte d'importation (point 4) ; elle garde, comme avant,
   les `externes`, qui sont ses bibliothèques natives. Une entrée sans `forme` est un script classique (Plotly).
9. [D] **Le fichier se range sous une clé de GFS.** Chargé, il pose `globalThis.GfsPaquets[id] = { version, modules }`, où
   `modules` associe à chaque paquet npm de `modules` son espace de noms (`modules['yjs']` vaut `import * as … from 'yjs'`) :
   l'extension prend ce qu'elle veut sous les noms qu'elle connaît déjà. Le fichier ne pose rien d'autre sur la fenêtre, à une exception
   près, quand un paquet ne tourne pas sans : celui de pdf.js pose aussi `globalThis.pdfjsWorker` (point 12).
10. [D] **Construit par l'outil de GFS, jamais à la main.** La liste de GFS (`bibliotheques/package.json`) donne les versions
    exactes des paquets et, sous `gfs.bibliotheques.<id>.assemble`, ce que le fichier est : `version` (celle de GFS), `paquets`,
    `modules`, `externes` et `alias` (les `@tiptap/pm/<x>` renvoyés à `prosemirror-<x>`). L'outil tire les paquets (`npm pack`,
    avec l'intégrité du registre), les assemble (esbuild, version exacte, épinglée dans `prototype/package.json`) en un fichier
    minifié, calcule son empreinte (sha384), garde la copie vendorisée (`vendor/<id>/<version>/<id>.js` : `.js`, pour qu'il soit
    servi comme du JavaScript partout) et écrit l'entrée du catalogue. **La version est celle de GFS** (`1.0.0` au départ ; le
    troisième nombre monte quand une version contenue change) et `contient` dit ce qu'elle contient. L'extension exige
    `{ id, version }` comme pour toute bibliothèque (point 5).
    L'outil **refuse** le fichier qui contiendrait un paquet que la liste ne nomme pas, ou dont les noms nus ne seraient pas
    exactement les `externes` de la liste : une seconde copie d'une bibliothèque de l'app entrerait sans bruit dans le fichier
    (faits vérifiés, 9). Il recopie les licences des paquets contenus (MIT) dans `vendor/<id>/<version>/LICENCES.txt`, à côté.
11. [T] **Le CDN d'un fichier assemblé est jsDelivr, qui sert le dépôt public de GFS à un commit épinglé** (cahier, question 5 ;
    choix du porteur, 16/10 pour la copie de GFS d'abord, 19/10 pour le CDN). Un fichier assemblé n'est le fichier d'aucun paquet npm :
    jsDelivr le sert depuis le dépôt de GFS, octet pour octet, à l'adresse
    `https://cdn.jsdelivr.net/gh/<propriétaire>/<dépôt>@<commit>/<dossier de GFS>vendor/<id>/<version>/<id>.js`. La liste de GFS dit où
    (`gfs.publication` de `bibliotheques/package.json` : `depot`, `commit`, `racine`, le dossier de GFS dans le dépôt, `prototype/`).
    **Le commit est complet** (40 chiffres hexadécimaux, jamais une branche ni une étiquette, qui bougent sous l'empreinte) et **porte
    exactement la copie vendorisée** : l'outil le lit dans git, sans réseau (`--verifier` le contrôle ; l'adresse ne s'écrit pas sinon),
    puis `--catalogue` écrit `cdn: { src, integrite }` avec la même empreinte que la copie. La copie se commite donc d'abord, puis
    son commit entre dans la liste : le commit épinglé précède celui du catalogue. Le catalogue refuse à son tour une adresse `/gh/` qui
    ne nomme pas un commit complet (`js/apps/libraries.js`). jsDelivr n'est joignable ni du cloud ni du labo : `--verifier-cdn` (réseau, sur
    une machine qui y accède) compare au CDN réel les octets, l'en-tête CORS et le type JavaScript, sans quoi un module à empreinte est
    refusé dans un sous-cadre à origine opaque.
    **Les apps nomment l'adresse exacte dans leur CSP**, comme pour Plotly (consigne 007) : sans elle, le navigateur de l'app refuse le
    CDN ; la copie de GFS passe avec `'self'`, sans rien nommer (5.2, point 5). L'adresse change avec le commit épinglé et avec le dépôt
    (le dépôt public définitif de GFS aura la sienne, question 5) : chaque changement est une consigne aux apps. Sans `gfs.publication`
    (un GFS sans dépôt public, une copie d'essai), l'entrée porte `cdn: null` : la copie de GFS est alors le seul mode, la fenêtre
    « Apps et extensions » ne propose pas le CDN pour cette bibliothèque et le dit.
    **Un petit dépôt dédié, décidé par le porteur le 18/11** (« Petit dépôt dédié aux fichiers CDN ») : pour ne pas attendre la bascule de GFS
    sous `grist-factory`, ni lier l'adresse que chaque app nomme à l'historique d'un dépôt qu'un outil d'envoi reconstruit (nouveaux commits),
    les fichiers servis par CDN vivent dans un petit dépôt public à part (`grist-factory/gfs-bibliotheques`, nom modifiable), à la racine
    (`vendor/<id>/<version>/<id>.js` et son `LICENCES.txt`). `outils/depot-cdn.mjs <dossier>` en fabrique le dossier d'après le catalogue (il
    refuse une copie qui n'a plus l'empreinte du catalogue, et un dossier qui contient autre chose) ; la personne qui pousse sur `grist-factory`
    l'envoie de sa machine, jamais du cloud, et donne le commit. La liste le dit par `gfs.publication` : `{ depot, commit, racine: "", dedie: true }`.
    **`dedie: true`** : ce commit n'est jamais dans le clone de GFS, l'outil ne le lit pas (`--catalogue` écrit l'adresse sans lecture) ; la preuve est
    alors `--verifier-cdn`, qui compare ce que jsDelivr sert à l'empreinte du catalogue, puis le navigateur de l'app, qui contrôle l'empreinte à chaque
    chargement. **Une seule adresse à nommer pour toutes les apps** : `https://cdn.jsdelivr.net/gh/<dépôt dédié>@<commit>/`. Le commit ne change que
    quand un fichier du petit dépôt change, donc rarement. [D]
    [M] **Mesuré le 19/10 avec Publipostage+** (la version que GFS référence, `da919fc` ; `run-edition.mjs`, à 700 × 400, à la vraie
    souris et au vrai clavier, en français / clair et en anglais / sombre) : par défaut (« Depuis un CDN », rien d'écrit dans le
    document), l'app reçoit l'adresse jsDelivr et l'empreinte du catalogue ; **tant que sa CSP ne nomme pas cette adresse, le
    navigateur refuse le script** (`script-src-elem`, à l'adresse exacte), l'app dit « Écriture en direct impossible » avec la raison, la
    ligne reste grisée pour réessayer, rien n'est posé et aucune table n'est créée, et le choix de « Copie de GFS » remet le direct en
    marche au clic suivant ; **avec l'adresse dans sa CSP** (la page servie à l'essai seulement), le direct démarre par le CDN comme
    par la copie (un seul `<script type="module" integrity crossorigin="anonymous">`, aucun refus, les cinq modules, la table du
    direct née puis vidée à l'arrêt) ; **avec une fausse empreinte du CDN**, la CSP laisse passer et le navigateur refuse le fichier.
    Le labo n'atteint pas jsDelivr : à l'adresse du CDN, son miroir rend les octets exacts de la copie de GFS, avec l'en-tête CORS et
    le type JavaScript que `--verifier-cdn` contrôle sur le vrai CDN. [M]
12. [D] **Une bibliothèque sans CDN, même quand GFS a un dépôt public** (`sansCdn: true` dans `gfs.bibliotheques.<id>.assemble`, 03/11 ;
    la première est pdf.js). L'outil ne calcule alors aucune adresse pour elle : l'entrée porte `cdn: null` (point 11, dernière
    phrase), la copie de GFS est son seul mode, et la fenêtre « Apps et extensions » grise l'option CDN avec sa raison. **Pourquoi** :
    l'adresse d'un fichier assemblé dépend du commit épinglé (`gfs.publication.commit`), le même pour tous les fichiers assemblés ;
    le déplacer changerait l'adresse d'`edition-live` que la CSP de Publipostage+ nomme déjà (consignes 016 et 021 : elle ne bouge
    pas jusqu'à la bascule vers le dépôt public définitif). Une bibliothèque de plus ne doit pas obliger une app à changer sa CSP :
    en copie, `'self'` suffit (5.2, point 5). À la bascule, une seule consigne donnera toutes les adresses et retirera `sansCdn`.
    L'outil et ses tests le contrôlent (`--verifier` : l'entrée n'a pas de CDN, le catalogue publié est celui que la liste donne).
    **pdf.js** (`pdfjs` 1.0.0, demande de lecture des PDF, 03/11) contient `pdfjs-dist` 6.5.438 (Apache-2.0, sa licence est recopiée
    dans `vendor/pdfjs/1.0.0/LICENCES.txt`), `modules` `pdfjs-dist/build/pdf.min.mjs` (`getDocument`, `TextLayer`) et
    `pdfjs-dist/build/pdf.worker.min.mjs`, `externes` vide, 1,64 Mo. Un sous-cadre à origine opaque ne peut pas créer de vrai `Worker`
    (`SecurityError`, faits vérifiés, 19) : pdf.js retombe sur son « faux Worker », qui exécute le moteur dans la page et le cherche dans
    `globalThis.pdfjsWorker` avant tout `import()`. Le fichier assemblé contient le moteur et le pose lui-même en se chargeant : aucune
    adresse de plus, aucun `import()`, rien à nommer dans la CSP de l'app. **L'extension passe `verbosity: 0`** (sans quoi pdf.js
    écrit « Setting up fake worker. » en console à chaque document) **et `isEvalSupported: false`** (aucune CSP d'app n'accepte
    `unsafe-eval`). **Limites** : les polices standard, les CMap et le décodeur JPEG 2000 (wasm) sont des fichiers à part que le
    paquet ne met pas dans le fichier assemblé : un PDF qui en dépend s'affiche avec les polices de repli, ou sans l'image ; un PDF
    scanné, sans texte, n'a pas de couche de texte ; la lecture se fait dans la page, donc une page très lourde fige l'interface
    quelques dixièmes de seconde (mesuré à 0,16 s au plus, faits vérifiés, 19).
    **d3-cloud** (`d3-cloud` 1.0.1 depuis le 07/12, demande de Grist-BI acceptée par le porteur le 18/11) est la seconde : il contient `d3-cloud` 2.0.1 (BSD-3-Clause,
    aucune dépendance, **ESM seul** : son fichier ne se sert pas comme un script classique), `modules` `d3-cloud` (l'export par défaut est la
    classe `CloudLayout`, qui ne fait que placer des mots), `externes` vide, 14 755 octets. Grist-BI prend d3-cloud par l'extension `nuage-de-mots`
    et la copie de pdf.js, la même que Publipostage+, par `mots-cles-pdf` ; l'app lit `GfsPaquets['d3-cloud'].modules['d3-cloud'].default`
    après avoir chargé `src` en `<script type="module" integrity crossorigin>`, sans import map (faits vérifiés, 123).
13. [D] **La licence suit chaque copie vendorisée** (03/11, avec ECharts). L'outil pose `vendor/<id>/<version>/LICENCES.txt` à côté de toute
    copie : le texte de la licence de chaque paquet contenu et, quand le paquet livre un fichier `NOTICE`, son texte à la suite (la
    licence Apache 2.0, article 4 d, veut que la copie redistribuée porte les deux ; ECharts en livre un). Un paquet sans fichier de
    licence, ou sans licence déclarée, ne se vendorise pas : l'outil s'arrête en le disant. Un fichier de paquet qui en embarque un autre (PptxGenJS embarque JSZip 3.10.1, ExcelJS aussi) le dit dans la liste (`embarque`, des paquets de la liste, à version exacte) : l'outil recopie leur licence dans le même `LICENCES.txt` et `--verifier` garde qu'elle y reste (10/12). `--verifier` contrôle que ce fichier est
    là et nomme chaque paquet de la copie (Plotly en a un depuis cette date).

14. [D] **Les copies figées des bibliothèques natives d'une app, chez GFS** (choix du porteur, 11/11 : « chez GFS, comme pour Plotly » ; étude
    `docs/etude-cdn-ou-copie.md`). La liste de l'app dit toujours quelles bibliothèques elle emploie (point 4, confirmé le 14/10) ; GFS en
    garde en plus une copie figée, que le porteur peut choisir à la place du CDN, fonction par fonction (fenêtre « Apps et
    extensions », 7.3, point 3 ; ce que l'app reçoit : 5.2, point 12). Dans la liste de GFS, une telle entrée porte `natifDe` (l'id de l'app) et la même forme que les autres (`paquet`, `fichier`) ;
    **sa version suit celle de l'app, jamais celle de Dependabot** (`.github/dependabot.yml` les ignore, un essai de `test/hygiene.test.mjs`
    le garde) : l'app monte sa version, le dit dans « Changements qui touchent GFS » de sa page d'état, et GFS réécrit sa copie dans le lot
    qui lit la demande. Le catalogue donne à chacune la copie (`vendorise`) et, comme pour toute entrée de paquet npm, l'adresse jsDelivr du
    même fichier (`cdn`) ; **une app ne reçoit jamais cette adresse** : son CDN, en mode CDN, est le sien (celui que sa CSP nomme déjà), la
    copie de GFS passe par `'self'`. Publipostage+ en a neuf (`docx`, `docx-charts`, `exceljs`, `jszip`, `marked`, `pdf-lib`, `pdfmake`,
    `pdfmake-polices`, `qrcode-generator`), 5,0 Mo de plus dans `vendor/`. Grist-BI en a une depuis le 10/12 (`pptxgenjs` 4.0.1, la fonction « Export PowerPoint » de son manifeste ; le fichier `dist/pptxgen.bundle.js` du paquet, script classique qui pose `window.PptxGenJS`, forme `script`). **Deux licences que l'outil ne lisait pas** : JSZip livre
    `LICENSE.markdown` (le nom est maintenant reconnu) ; `qrcode-generator` ne livre aucun fichier de licence, l'avis MIT est l'en-tête de
    `qrcode.js` : la liste le dit (`licenceDansLeFichier: true`), l'outil vérifie que l'en-tête nomme la licence que le paquet déclare et le
    dit dans `LICENCES.txt`. **L'éditeur (TipTap, ProseMirror) est le seul morceau dont la copie est dans le dépôt de l'app** (choix du porteur,
    11/11 : « dans le dépôt de Publipostage+ ») : sa « copie » n'est pas un fichier mais une carte d'importation, que la page pose au démarrage
    (Firefox n'en prend qu'une : faits vérifiés 88), et la copie de l'app ne nomme jamais GFS dans sa politique : ses adresses sont relatives,
    `'self'` suffit. L'outil du kit 0.20.0 la fabrique dans le dépôt de l'app (`--copies`, section `gfs.copie` de sa liste) et tient la page : deux cartes
    d'importation en données et un script qui pose l'une des deux (faits vérifiés 98). GFS ne la sert pas : la fonction `editeur` du manifeste est `copieDansApp` (2.2), la fenêtre n'y vérifie rien (jamais
    grisée), le choix se retient comme les autres (`natif:editeur`) et part **dans l'adresse du cadre** (`copie=editeur`, 1.3 point 3), à
    son démarrage. **Il prend effet au prochain démarrage de l'app** : GFS ne recharge rien en cours de route (rien à perdre), la ligne le dit. [M]
    **Sans CDN pour la fonction** (`sansCdn: true`, choix du porteur du 25/11, faits vérifiés 168 : le `+esm` de jsDelivr charge jusqu'à sept copies de ProseMirror, esm.sh
    n'a pas les octets de npm) : la copie de l'app est le seul mode, que l'app tient avec le kit 0.30.0 (`gfs.copie.cdn: null` : une carte d'importation ordinaire, ni carte de CDN ni
    script de choix). La fenêtre grise « CDN » pour cette fonction avec la phrase « Indisponible : cette fonction n'a pas de CDN. Sa copie figée est dans l'app et sert seule. »,
    et elle ne compte pas dans « toutes ». **GFS ne déclare `sansCdn` qu'une fois l'app passée à la 0.30.0.** Le CDN reviendra par jsDelivr, qui sert à un commit épinglé les
    fichiers de cette même copie (une seule construction, une seule copie de ProseMirror) : une consigne le dira. [M]

15. [D] **`cdnAccepte` : l'app dit que sa politique de sécurité ne nomme pas encore l'adresse du CDN d'une extension** (13/11, demande du porteur : « que cela fonctionne dans les
    deux cas, et qu'un des deux soit réglé par défaut à l'activation »). Champ facultatif de l'entrée de l'extension, booléen ; GFS l'écrit dans le manifeste de l'app d'après ce
    qu'il lit de sa CSP (point 4 : l'adresse exacte du CDN, ou rien). **`false`** : le navigateur refuse le fichier à son adresse de CDN (mesuré avec la vraie Publipostage+, Chromium et
    Firefox 160 : faits vérifiés 108), l'app dit « le fichier n'a pas pu être chargé (empreinte, réseau ou politique de sécurité) ». GFS en tire trois choses : (1) **le défaut de
    l'extension est la copie de GFS** (point 7) : cocher l'extension suffit, la copie passe par `'self'` et marche ; (2) **le CDN reste un choix libre**, jamais grisé (grisé, jamais masqué),
    et, une fois choisi, la fenêtre « Apps et extensions » écrit sous les deux choix que l'app ne nomme pas encore l'adresse et conseille « Copie de GFS » ; (3) **un seul mode s'écrit
    quand il n'est pas le défaut de l'extension** : choisir le CDN s'écrit (`modes.<extension>: "cdn"`), choisir la copie, qui est le défaut, n'écrit rien. **Absent ou `true`** :
    le défaut est le CDN, comme avant. Le jour où l'app nomme l'adresse (la consigne qui remplace la 016 pour Publipostage+), GFS retire le champ : le défaut redevient le CDN, sans
    toucher aux choix déjà écrits. L'app ne lit jamais ce champ : il est à GFS. [M]

16. [D] **La fenêtre « Sécurité » (ex « Dépendances ») : ce que GFS sert, version par version, avec le choix de la source et l'export du rapport** (demande du porteur, 18/11 : « transparent pour les utilisateurs et simple à
    comprendre et à auditer » ; « pas de mode administration, mais le plus d'options possible sur les dépendances, clarté et audit de sécurité »). Une ligne « Sécurité… » du menu
    « Réglages » ouvre une fenêtre sur la base commune (7.3), qui liste **un paquet par ligne** (16 au 18/11 : les paquets que le catalogue sert, ceux d'un fichier assemblé comptés
    un à un), avec : ce qui l'utilise et son état (voir « La liste » plus bas), la version que GFS sert (celle du contenu du fichier, jamais le numéro de
    l'entrée), ses modes (copie figée toujours, CDN quand le catalogue en a une), la dernière version stable et l'écart (correctif, mineure, majeure ; en 0.x une mineure compte pour
    une majeure), l'avis de sécurité le plus grave, et un lien vers le site ou le dépôt. Le détail d'une bibliothèque donne son **audit** : qui l'utilise, les fichiers servis et leur empreinte SHA-384,
    **« Vérifier la copie »** (GFS relit le fichier qu'il sert et recalcule l'empreinte : intacte, différente ou illisible ; un fichier vérifié intact n'est pas relu), les adresses que
    le navigateur contacte en mode CDN (ou « aucune »), les avis (niveau, titre, fiche, version qui corrige), la licence face à la GPL 3.0 de GFS (d'après l'identifiant SPDX :
    « compatible » ou « à vérifier », jamais « incompatible » par ignorance) et les liens. **Les versions et les avis ne se lisent pas dans le navigateur** (choix du porteur,
    « relevé par GFS, sans appel externe ») : ils viennent de `bibliotheques/releve.json`, que l'outil `outils/releve-dependances.mjs` écrit d'après le registre npm et que GFS
    commite ; le pied de la fenêtre en dit la date. Un relevé fait pour une autre version que celle servie ne dit rien de sûr : ni avis ni écart, la ligne le signale ; sans relevé
    (fichier absent), la fenêtre montre ce que GFS sert et le dit. Les liens sont des adresses `https` du relevé (jamais d'un réglage, d'une table ou d'un message), dans un nouvel
    onglet, sans rien transmettre (`noopener`). **La liste** (onglet « Bibliothèques », maquette validée le 23/12) : d'abord ce que **les réglages font charger** (une extension ajoutée d'une app
    installée), puis des volets : chargées par les apps **quand on s'en sert** (les fonctions natives d'une app installée), **que les apps chargent elles-mêmes** (point 17), **désactivées** (une
    extension retirée) et **pour aucune de vos apps** (app non installée, ou bibliothèque qu'aucune app ne demande). Une bibliothèque est **une seule ligne** même commune à deux apps (elle nomme leurs
    fonctions et leurs apps) ; une ligne dit en un mot et une icône : faille, plus récente (avec la version), à jour, ou rien (rien n'est chargé). La recherche (mots dans n'importe quel ordre) et « En
    retard » (une faille, ou une version plus récente de ce qui se charge) filtrent et ouvrent les volets. Un clic ouvre le **détail**, à la place de la liste (le retour rend la ligne et sa place) :
    l'état, « Désactiver « … » » ou « Activer « … » » (une extension, par app ; « Annuler » au pied remet l'extension avec son choix de source), « Enregistrer le signalement » quand elle a une faille,
    la source (ci-dessous) et, repliés, licence et vérification de la copie. Code : `js/apps/security-shelf.js` (les groupes), `security-libs.js` (la liste), `security-library.js` (le détail).
    **La source** (lot 3, 18/11) : le détail d'une bibliothèque offre le **même segment « CDN | Copie figée » que la fiche d'une app**, pour la bibliothèque. Le choix n'est pas par bibliothèque mais par
    fonction (une extension d'une app, ou une fonction native, points 12 et 14) : celui d'une bibliothèque vaut pour **chaque fonction qui l'utilise** et s'écrit dans la même table (`modes`), **une seule
    écriture par app** (`AppsState.setSources`) ; les autres bibliothèques de ces fonctions suivent, et le détail le dit. Grisé, jamais masqué, avec sa raison : le CDN d'une fonction dont une bibliothèque
    n'a pas d'adresse publique (pdf.js), la copie d'une fonction native dont GFS n'a pas toutes les bibliothèques, une app non installée, une extension non ajoutée, le document en lecture seule ou sans
    accès complet (la raison de `writeBlock`). Rien ne s'écrit sans un geste de la personne ; un refus de la table se dit et l'état revient à ce qu'elle dit. **« Tout en copie figée »** (pied de la
    fenêtre) : le réglage des réseaux fermés ; une question (une fenêtre du widget) dit les apps et leurs fonctions, « Annuler » n'écrit rien, confirmer écrit une fois par app ; quand chaque fonction qui le
    peut y est déjà, le bouton devient « Tout en ligne » (le retour, avec sa question). **« Exporter »** : deux fichiers JSON fabriqués dans le navigateur, sans rien envoyer : le rapport de GFS
    (`gfs-dependances-AAAA-MM-JJ.json` : ce que la fenêtre montre, source retenue comprise) et l'inventaire **CycloneDX 1.5** (`….cdx.json` : un composant par bibliothèque avec `purl`, licence, empreinte
    SHA-384 en hexadécimal quand un seul fichier la porte seul, adresses du CDN avec leur empreinte, avis du relevé en `vulnerabilities`). **Les bibliothèques que chaque app porte
    elle-même** : point 17. Code : `js/apps/dependencies-model.js` (lignes), `-source.js` (ce qui se choisit, le plan d'écriture), `-source-view.js`, `-foot.js`, `-export.js`,
    `-cyclonedx.js`, `-audit.js`, `-detail.js`, `-carried-view.js`, `-window.js`, `-control.js`, `licences.js`, `version-gap.js` (la règle de l'écart, partagée avec l'outil). Mesuré dans un vrai Grist (faits vérifiés 119, `labo/run-dependances.mjs`) : le choix s'écrit et revient au rechargement, la question de « Tout… » rend la fenêtre inerte, la lecture seule n'écrit rien. [M]


    **Refonte « Sécurité » (maquette validée par le porteur le 23/12).** La ligne du menu s'appelle « Sécurité… » (bouclier) et porte, au bout, le nombre de points à régler. La fenêtre a un
    titre et des onglets sur une rangée ; elle s'ouvre sur **« Aperçu »** : les **points à régler** (`js/apps/security-points.js` : une faille d'une bibliothèque que les réglages font charger,
    un écart de ce que GFS sert, les règles non tenues d'une app **installée** (l'ouverture de sa page à toute adresse à part, le reste ensemble), les appels signalés depuis l'ouverture),
    ou « Rien à régler » (seulement si le contrôle et le relevé se sont lus, et en disant les apps installées pas encore contrôlées), puis **ce que les réglages chargent** (une tuile par
    extension ajoutée) et deux liens : les bibliothèques chargées à l'usage (onglet « Bibliothèques ») et **toutes les vérifications, règle par règle** (la vue d'avant, entière). « Voir »
    ouvre le détail d'un point : à qui revient la correction, « Enregistrer le signalement » (un fichier texte, rien n'est envoyé), « Ouvrir la fiche de l'app » et les détails techniques
    repliés ; une faille mène à sa ligne dans « Bibliothèques ». **« Bibliothèques »** est la liste décrite ci-dessus. Le pied dit la date du contrôle (ou du relevé sur la liste) ;
    « Tout en copie figée » n'est offert que sur la liste.
    **« Accès »** (`js/apps/security-access.js`) dit, des permissions du manifeste de chaque app installée (celles que le courtier applique, `js/broker/filter.js`), d'abord ce qu'elles
    peuvent sur les tables (toutes, certaines ou aucune, jamais plus que les droits de la personne), puis une carte par app, et une pour GFS dont la liste est écrite dans ce fichier, avec ce
    qu'elle peut faire en plus : formulaires, formules, adresse e-mail, pièces jointes, tables et pages, vidéos, hôtes hors de sa politique, règles d'accès, partages. Une carte s'ouvre à la
    fois. Le pied n'exporte rien et offre « Accès d'une personne… », qui ferme la fenêtre et ouvre l'onglet « Personnes » des partages (grisé, avec la raison de « Gérer les partages », sans
    accès complet).
    **« Audit »** (`js/apps/security-audit.js`) montre la note de GW Audit de GFS et de chaque app du catalogue (les installées d'abord) : la note sur 100, le verdict, la date de la
    mesure, les six parties, puis les constats d'une partie (ceux que l'outil dit majeurs ou mineurs, pas ses « info »), chacun avec une phrase simple et, quand GFS a un avis vérifié,
    « Voulu » ou « Fausse alerte » avec sa raison. Ces notes sont un instantané commité, `bibliotheques/notes-audit.json`, écrit par `outils/notes-audit.mjs` des rapports
    `gwaudit --json` (avis à la main dans `bibliotheques/avis-audit.json`) : rien ne se mesure ni ne s'appelle depuis le navigateur. Une remesure se fait à la main. Mesuré dans un vrai Grist (`labo/run-dependances.mjs`, français et anglais, clair et sombre, lecture seule) et sous Firefox à 700 × 400 (`test/securite-fenetre-firefox.mjs`).
17. [D] **« Portées par l'app » : ce que chaque app charge elle-même** (demande du porteur, 18/11 : « es-tu sûr que ta fenêtre est exhaustive ? », puis la carte « Afficher aussi ce que chaque app charge elle-même ? » : « Oui, déclaré par chaque app »).
    La fenêtre du point 16 ne listait que ce que GFS sert : elle ne disait rien de ce qu'une app charge de son côté (l'éditeur de Publipostage+ depuis esm.sh, ses bibliothèques d'export depuis cdnjs, l'API de Grist depuis
    docs.getgrist.com, Leaflet de Form+…). Le champ `portees` du manifeste (2.2) le dit, app par app : une liste de `{ id, nom, version?, adresse, quand, contient?, paquet?, note? }`. `id` : minuscules, chiffres et tirets,
    unique dans la liste. `nom` : 60 signes au plus ; une famille est **une entrée**, pas cinquante (« TipTap », avec `contient` : « ProseMirror », « linkifyjs »…, douze noms au plus). `version` : exacte (ni intervalle ni `latest`),
    absente pour un service sans numéro (l'API de Grist). `adresse` : `https`, un nom d'hôte avec un point, sans identifiants ni port ; c'est ce que le navigateur contacte, ou le site de l'app elle-même pour une copie qu'elle garde
    dans son dépôt. `quand` : `demarrage` (à l'ouverture de l'app), `usage` (au premier usage de la fonction qui la demande) ou `option` (seulement si la personne active l'option qui la demande). `paquet` : le nom npm, facultatif ;
    il sert à dire que GFS en garde aussi une copie, et à ôter l'entrée quand GFS sert ce paquet à cette même app (sa ligne est alors celle de la fenêtre, avec la source à choisir). `note` : `{ fr, en }`, 240 signes au plus.
    Une liste vide dit que l'app n'en charge aucune ; le champ absent, qu'elle n'a encore rien déclaré (la fenêtre le dit sous sa liste). **Qui écrit quoi** : l'app déclare dans la section « Bibliothèques que l'app charge
    elle-même » de son `GFS-ETAT.md` (guide des apps 1.2, point 24 ; `consignes/LISEZ-MOI.md`), GFS recopie dans le manifeste qu'il tient pour elle (le contrat s'étend par ajout) ; **GFS n'en vérifie rien** (ni la version,
    ni l'adresse, ni l'empreinte) et n'offre aucun choix de source : c'est l'app qui charge. La fenêtre l'écrit en toutes lettres (« déclarée par l'app » : sous le titre du bloc, sur la note, dans le détail) et **n'offre aucune
    adresse déclarée en lien** : elle vient de l'app, pas du relevé de GFS. **Rangement** (23/12) : le volet « Que les apps chargent elles-mêmes » de l'onglet « Bibliothèques » (point 16) : une ligne
    par déclaration, avec l'app et le moment ; la note du volet dit ce que le contrôle a vérifié (l'adresse retrouvée dans le code de l'app) ; le détail donne l'origine, la version, ce que la
    bibliothèque contient, l'adresse, le moment, la précision de l'app et, quand `paquet` en est un que GFS garde, « GFS garde aussi une copie figée ». La recherche les trouve par nom, version, hôte
    et contenu ; « En retard » ne les garde que si le contrôle a retrouvé une faille ou une version plus récente ; le compte du bas de la liste dit combien les apps en déclarent.
    **L'export les garde** : le rapport de GFS porte une clé `declarees` (par app, `nombre` et la liste, chaque entrée
    `declaree_par: "app"` et `verifiee: false`) ; l'inventaire CycloneDX un composant `gfs:declared:<app>:<id>` sans `purl`, sans licence et sans empreinte, avec les propriétés `gfs:declared-by-app`, `gfs:verified` (`false`) et
    `gfs:loaded`. **Pas encore** (second lot) : la dernière version stable et les avis de ces bibliothèques, que le relevé ne couvre pas. Code : `js/apps/manifest-carried.js` (la validation), `dependencies-carried.js` (le modèle),
    `dependencies-carried-view.js` (son détail). Mesuré sous Firefox à 700 × 400 (`test/securite-fenetre-firefox.mjs`) et dans un vrai Grist (`labo/run-dependances.mjs` :
    le manifeste de Publipostage+ en déclare neuf, la fenêtre n'appelle aucune des adresses déclarées ; faits vérifiés 132). [M]

18. [D] **Le contrôle de sécurité des apps : `bibliotheques/securite.json`** (choix du porteur, 18/11, « Idem + alertes relayées par les apps » ; cahier 3.2.1 et 3.2.2 ; guide des apps 1.4 ; faits
    vérifiés 133). Le fichier est écrit par `outils/controle-securite.mjs` (à la main, ou chaque lundi par `.github/workflows/controle-securite.yml`, qui pousse une branche `controle-securite-AAAAMMJJ` (en `--force` : une 2e exécution le même jour remplace la 1re ; jamais une demande de fusion : choix du porteur, 25/11) si autre chose que la date
    change) et commité ; **la fenêtre « Sécurité » le lit, le navigateur de la personne n'appelle rien**. `{ contrat: 0, controle: <date ISO>, origine: 'local' | 'actions', apps: { <id>: … } }`, une entrée par app du
    catalogue : `depot`, `reference` (le commit du sous-module), `entree` (la page que le manifeste ouvre : celle qui compte, pas la page d'accueil), `lecture` (`page`, `code` : GFS a lu la copie de l'app
    et pas seulement sa page, `etat` : son `GFS-ETAT.md` a les sections de sécurité, `empreintes` : recalculées à ce passage), `pages` (nombre de scripts, de feuilles, d'entrées de carte d'importation,
    de scripts en ligne et de politiques), **`regles`** (`S1` à `S9`, chacune `{ etat: tenue | a-noter | non-tenue | non-verifiable, motifs: [{ code, gravite, … }], notes? }` : des codes et leurs paramètres,
    jamais un texte ; la fenêtre les met en phrases, en français et en anglais), `permis` (les directives d'appel laissées ouvertes et les hôtes que la politique laisse atteindre), `declaration` (ce que l'app dit
    d'elle-même dans la section « Sécurité » de son `GFS-ETAT.md` : `{ S1: { etat: tenue | en-cours | non-tenue, texte } }`, ou null ; affiché à côté du jugement de GFS, jamais mêlé), `enLigne` (le site en
    ligne : `{ lue: false }`, `{ lue: true, identique: true }` ou, quand sa politique diffère de la référence, `regles` pour S1 à S4), `bibliotheques` (les bibliothèques déclarées avec un paquet npm et une
    version exacte : dernière stable, écart, avis), `empreintes` (`{ url, sha384, octets, vu }` : ce que le CDN servait au premier jour `vu` ; un changement d'empreinte pour une même adresse est un signal : « non tenue »
    chez un CDN qui sert un fichier figé, cdnjs et jsDelivr, « à noter » chez les autres, qui peuvent reconstruire) et `empreintesLe`, `adressesTrouvees` (les hôtes de CDN que GFS a retrouvés dans la page et le code de l'app : la fenêtre en tire « Adresse retrouvée / non retrouvée par GFS » pour chaque bibliothèque que l'app déclare). **La fenêtre « Dépendances » a deux vues** (boutons « Bibliothèques » et « Sécurité », js/apps/dependencies-security.js et dependencies-security-view.js) : « Sécurité » montre, pour chaque app, ses neuf règles (état en mot et en icône, motifs, origine du jugement : « Vérifié par GFS », « Déclaré par l'app » ou « Pas vérifié ») ; sans le fichier, la vue le dit au lieu de disparaître. **Ce que le contrôle ne fait pas** : il ne fetch que des adresses de CDN connus
    (`CDN_HOSTS`), en https, sans joker, trois redirections au plus vers ces mêmes hôtes ; il ne pousse rien dans un dépôt d'app ; il ne lit pas ce qu'une app construirait à l'exécution. **Les limites sont dites
    dans la fenêtre** (cahier 3.2.2). **La partie `catalogue`** (choix du porteur, 25/11, « CDN vérifié, secours chez GFS » ; faits vérifiés 164), additive : `{ cdn: { lu: <date> | null, entrees: [{ id, url, attendu, vu, octets, etat: identique |
    different | non-lu }] }, npm: { releve, paquets, valides, nonVerifiees, provenance, problemes: [{ paquet, version, signature }] } }`. `cdn` : chacune des adresses de CDN du catalogue
    (`bibliotheques/catalogue.json`, `cdn.src`) relue chez le CDN à chaque `--empreintes` et comparée à l'empreinte `cdn.integrite` que GFS garde ; sans `--empreintes`, la dernière lecture reste avec sa date.
    `npm` : l'état de la signature du registre de chaque paquet du relevé (`releve.json` : `signature` valide | invalide | absente | cle-inconnue | non-verifiee ; `provenance` : le paquet porte une preuve de
    publication), ECDSA SHA-256 sur `<paquet>@<version>:<intégrité>` avec les clés du registre (`outils/signatures-npm.mjs`). Un fichier sans cette partie reste lisible (la vue n'affiche pas la section). Une
    adresse « different » et une signature « invalide », « absente » ou « cle-inconnue » comptent dans le nombre du bouton « Sécurité » ; « non-lu » et « non-verifiee » n'en comptent pas.
    `node outils/controle-securite.mjs --catalogue [--empreintes]` refait cette partie seule, sans relire les apps. `--verifier` dit hors réseau si le fichier couvre le catalogue ; `test/securite-controle.test.mjs` garde la lecture d'une politique, les neuf jugements et le fichier commité.

19. [D] **Une adresse large voulue par le porteur est une exception que GFS note dans le manifeste** (décision du porteur, 03/12 : « tout garder, joker iCloud accepté » ; faits vérifiés 228). `securite.exceptions` : une liste de
    `{ directive, source, decision, pourquoi }` (`directive` : une directive d'appel, `connect-src`, `img-src`, `font-src`, `media-src`, `frame-src` ou `worker-src` ; `source` : l'adresse large telle que la politique de l'app la porte, `https://*.icloud.com` ;
    `decision` : la date AAAA-MM-JJ ; `pourquoi` : une phrase en français et en anglais). **Seul le porteur les décide, GFS les écrit : une app ne se déclare pas d'exception.** La règle S3 du contrôle (`gradeS3`, `js/apps/security-policy.js`) ne change
    que le jugement de l'adresse nommée, pour cette directive seulement : « non tenue » devient « à noter », motif `exception-voulue` (`{ directive, sources, decision }`, que la fenêtre dit « une exception voulue par le porteur (décision du …) »). Une autre adresse large,
    ou la même sous une autre directive, reste « non tenue » ; une exception que la politique ne porte plus ne change rien. Validation : `js/apps/manifest-security.js` ; lecture : `outils/controle-securite.mjs`. Le contrôle ne déclare jamais « tenue » à la place de la politique de l'app : l'exception reste visible.

### 2.7 Les actions acceptées

```json
{
  "actions": {
    "ouvrir":  ["document", "grille", "email", "macro"],
    "choisir": ["document", "grille"],
    "importer": [
      { "valeur": "excel", "type": "grille", "nom": { "fr": "Excel", "en": "Excel" }, "extensions": [".xlsx", ".xlsm"] }
    ],
    "lire": [ { "type": "pdf", "extension": "lecture-pdf" } ],
    "ranger": ["pdf"],
    "inserer": { "produit": [], "recoit": [] },
    "personnes": { "choisir": true, "inserer": { "fr": "destinataire d'un envoi", "en": "recipient of a mailing" } },
    "fabriquer": [ { "app": "publipostage", "formats": ["png", "pdf"] } ],
    "fabrique": { "formats": ["png", "pdf"] },
    "demander": [ { "app": "calendrier", "actions": ["evenement.creer"] } ],
    "accepte": [ { "action": "evenement.creer" } ],
    "exporter": { "document": "docx", "grille": "xlsx", "presentation": "pptx", "email": "eml" }
  }
}
```

1. [T] `ouvrir` : les types de fichiers que l'app sait ouvrir.
2. [T] `choisir` : les types de **ses** fichiers qu'une autre app peut faire choisir (l'explorateur en mode choix les montre). Un type qui n'a
   pas de sens hors de l'app n'y figure pas (Publipostage+ : document, grille et présentation, ni l'e-mail ni la macro). [D] Un type
   offert à choisir figure aussi dans `ouvrir` : un lien vers un type que l'app ne sait pas ouvrir est refusé (`GFS_REFUSE`, 5.4, point 7).
3. [D] `inserer` : `produit` liste les rendus portables que l'app sait fournir, `recoit` ceux qu'elle sait accepter ; vides tant
   que l'étape 7 n'a pas écrit le déroulement (5.4).
4. [D] `importer` (facultatif ; décision du porteur du 22/10, « Nouveau > Importer ») : les formats de fichier d'un autre logiciel
   (un classeur Excel, un Markdown, un PowerPoint) que l'app sait lire pour en faire un modèle vierge. GFS en fait le sous-menu
   « Importer » du menu « Nouveau » de l'explorateur : un article par format, au nom du format (`nom`), que suivent le type qu'il crée
   (`type`, un type de `actions.ouvrir`) et l'app quand il y en a plusieurs. `valeur` nomme le format auprès de l'app (une chaîne
   qui ne se répète pas dans la liste) ; `extensions` sont les terminaisons que le sélecteur de fichier propose et que GFS contrôle
   avant d'ouvrir l'app. Sans `importer`, l'app n'a pas d'article. Le déroulement est en 5.4, point 1.
   [D] **`extensions` est la liste de ce que le lecteur de l'app lit vraiment, pas celle de son sélecteur** (08/12 : GFS avait recopié la liste du seul bouton « + » de Publipostage+ ;
   `.xltx`, `.xltm`, `.pptm` et `.potm`, que ses lecteurs lisent, étaient refusés par GFS ; ils sont déclarés depuis). Une app qui lit une extension de plus la déclare ;
   une extension déclarée que son lecteur ne lit pas ferait échouer un import annoncé. **Un ancien format d'Office** (`.doc`, `.dot`, `.xls`, `.xlt`, `.ppt`, `.pps`, `.pot` : le
   conteneur OLE d'avant 2007) **n'est déclaré par aucune app** (Publipostage+ le refuse exprès : « enregistrez-le en .docx ») ; GFS le reconnaît à son nom
   (`js/files/legacy-formats.js`), lit les quatre premiers octets et, si c'est bien un conteneur OLE, le dit avec le format et l'extension où l'enregistrer, et propose « Choisir le fichier converti… »
   (le sélecteur des extensions du format) ; **un `.doc` qui est en fait un `.docx` (un zip) passe**, l'app lit le contenu et non le nom. Le sélecteur de « Nouveau > Importer »
   propose aussi ces anciens noms, pour que la personne voie son fichier et reçoive la même explication au lieu d'un fichier grisé. Un ancien format n'est donc jamais
   envoyé à une app. `labo/run-formats-reels.mjs` compare, sur des fichiers réels (`labo/formats-reels/`), ce que GFS décide et ce que les lecteurs de Publipostage+ en font.
   [D] `enCoulisse` (facultatif, un booléen ; décision du porteur du 01/12, « Un modèle déjà fait ») : l'app sait fabriquer, de ce format, un
   modèle **enregistré** sans rien afficher ni demander. C'est ce que GFS lui demande quand la personne glisse un fichier de ce format de son ordinateur
   dans l'explorateur (la liste d'import) : rien ne s'ouvre au dépôt, le modèle apparaît dans la liste et s'ouvre au clic. Sans `enCoulisse` (ou à
   `false`), un fichier de ce format déposé est refusé avec une phrase qui renvoie à « Nouveau > Importer » (GFS n'ouvre jamais une app au dépôt) ;
   « Nouveau > Importer » ne change pas. Le déroulement est en 5.4, point 1 (« en coulisse »). **Un format dont le type demande une extension (PowerPoint, « Diapositives »)
   reste grisé tant que l'extension est éteinte** : le dépôt est refusé avec la phrase de l'extension, rien n'est envoyé à l'app ; `enCoulisse` y est donc conditionnel de
   lui-même (mesuré en test d'entrées, le 01/12, avec le manifeste de Publipostage+ à ses six formats déclarés).
5. [D] `lire` (facultatif ; demande du porteur du 03/11, « lire un PDF dans le mode Lecture de Publipostage+ ») : les types de fichiers
   **que GFS garde** (6.6 ; aujourd'hui `pdf`) que l'app sait lire. Une entrée `{ type, extension? }` : `type` est le type du fichier
   (un mot en minuscules, comme `pdf`) ; `extension` est l'identifiant d'une extension de l'app (déclarée dans `extensions`) qui apporte
   la lecture : sans elle, c'est le socle de l'app qui lit. GFS en fait le geste principal d'un fichier gardé : « Lire » à la place de
   « Télécharger », qui reste dans le menu de la ligne ; quand aucune app du catalogue ne lit le type, le fichier se télécharge comme
   avant (6.6, point 7). Plusieurs apps peuvent lire un même type : la première qui est prête sert, sinon la première déclarée dit
   ce qui manque. Le déroulement est en 5.4, point 8. L'app ne reçoit jamais le droit d'écrire ce que GFS garde.
6. [D] `ranger` (facultatif ; demande du porteur du 03/11, « les exports en PDF de Publipostage+ vont se ranger parmi les fichiers ») :
   les types de fichiers **que GFS garde** (6.6 ; aujourd'hui `pdf`) que l'app sait lui donner à ranger après les avoir fabriqués.
   Une liste de mots en minuscules (comme le `type` de `lire`), `["pdf"]`. Sans cette déclaration, l'appel `ranger` de l'app est
   refusé (`GFS_REFUSE`, 5.4, point 9) : GFS ne range que pour une app qui l'a dit. L'app ne reçoit jamais le droit d'écrire ce que
   GFS garde : elle donne le fichier et son nom, GFS seul l'écrit. Le déroulement est en 5.4, point 9.
7. [D] `joindre` (facultatif ; demande du porteur du 06/11, « enregistrer le PDF généré en pièce jointe dans la ligne Grist », **« GFS joint
   lui-même » choisi le même jour**) : les types de fichiers que l'app sait donner à GFS pour qu'il les joigne à la cellule « Pièces
   jointes » d'une ligne de ses tables (aujourd'hui `pdf`). Une liste de mots en minuscules, `["pdf"]`. Sans cette déclaration, l'appel
   `joindre` est refusé (`GFS_REFUSE`, 5.4, point 12). **L'app ne reçoit aucun jeton d'écriture pour cela** (`permissions.jeton` reste en
   lecture seule, 3.4, point 1) : elle donne les octets, GFS seul les envoie à Grist et écrit la cellule. Le déroulement est en 5.4, point 12.
8. [D] `personnes` (facultatif ; demande du porteur du 25/11, « liens avec les autres apps, dans les deux sens », scène 15 de la maquette du module Annuaire) :
   `{ "choisir": true, "inserer": { "fr": "…", "en": "…" }, "reference": true }`. `choisir` : l'app peut demander à GFS de faire choisir une personne dans les annuaires du
   document (`choisirPersonne`, 5.4, point 16) ; sans lui l'appel est refusé (`GFS_REFUSE`). `inserer` : l'app accepte qu'on lui pose une personne de l'annuaire
   (l'ouverture `personne`, 5.2, point 3, qu'elle déclare aussi par `ouverture.personne`) et dit en quelques mots, en français et en anglais, **où** elle la pose
   (« destinataire d'un envoi », « liste de choix », « responsable d'une tâche ») : GFS le montre sous son nom dans le menu « Insérer dans… » de la fiche. Sans
   `inserer`, l'app n'est pas dans ce menu. `reference` (booléen, 02/12, avenant « Personne » de Calendrier+) : l'app pose une colonne Référence vers la table d'un annuaire ; GFS lui
   dit alors quelles tables sont des annuaires (`annuaires`), la table et la ligne de la personne choisie, et laisse passer la colonne d'aide `$colonne.colonne` de cette
   Référence sans la capacité `formules` (5.4, point 17 ; 3.4, point 9) ; sans lui, rien de cela. **L'app ne reçoit jamais l'annuaire** : seulement la personne choisie ou posée
   (5.4, point 16), et, avec `reference`, le nom des tables d'annuaire qu'elle lit déjà et la ligne de la personne choisie (point 17), jamais leur définition.
9. [D] `fabriquer` et `fabrique` (facultatifs ; décision du porteur du 04/12, carte « Calendrier+ veut ses exports (image LinkedIn, PDF) faits par Publipostage+ : on lance ? », option « Tout, clic compris » ;
   5.4, point 20) : demander un fichier à une autre app sans l'ouvrir, et en fabriquer un pour elle. `fabriquer` (l'app qui demande) : une liste `[ { "app": "publipostage", "formats": ["png", "pdf"] } ]`,
   une ligne par app qu'elle interroge et les formats qu'elle lui demande. `fabrique` (l'app qui fabrique) : `{ "formats": ["png", "pdf"] }`, ceux qu'elle sait rendre. `formats` est une **liste fermée**,
   `png` et `pdf` ; un format de plus s'ajoute par un avenant à ce contrat, avec les premiers octets que GFS vérifiera (5.4, point 20). Sans la déclaration des deux côtés, GFS refuse l'appel (`GFS_REFUSE`).
   L'app qui fabrique déclare aussi, dans `permissions.lit` (3.2, point 2), les tables qu'on lui demande de lire (`Calendrier_*` pour Publipostage+).
   **`demander` et `accepte` (facultatifs ; décision du porteur du 23/12, « Calendar+ crée l'événement » ; 5.4, point 30)** : demander à une autre app d'**écrire chez elle**, sans que l'app qui demande
   touche à ses tables. `demander` (l'app qui demande) : `[ { "app": "calendrier", "actions": ["evenement.creer"] } ]`, une ligne par app interrogée ; `accepte` (l'app qui reçoit) :
   `[ { "action": "evenement.creer" } ]`, ce qu'elle sait faire. `actions` est une **liste fermée** (`evenement.creer` aujourd'hui) : une action de plus s'ajoute par un avenant, avec la forme de ses valeurs.
   Sans la déclaration des deux côtés, GFS refuse l'appel (`GFS_REFUSE`) ; **GFS ne les écrit pour une app que quand elle dit qu'elle sait** (comme `exporter`).
   **`exporter` (facultatif ; décision du porteur du 10/12, « Télécharger en ZIP », option « Word ou Excel d'origine » ; 5.4, point 29)** : l'app dont les documents peuvent revenir **un à un, dans leur format
   naturel**, quand la personne télécharge un dossier ou un choix en ZIP. Un objet `{ "<type de fichier>": "<format>" }` : chaque clé est un type que l'app déclare dans `fichiers[].types`, chaque valeur un
   format de la **liste fermée** `docx`, `xlsx`, `pptx`, `eml`, `json`, `pdf` (un format de plus : un avenant, avec ses premiers octets) ; **depuis le 23/12 (Board+, « les deux »), la valeur peut être une liste de formats** (`"tableau": ["json", "pdf"]`, sans doublon, trois au plus) : le document donne alors un fichier par format (5.4, point 29). Un type absent de la liste reste hors du ZIP (le macro-modèle de Publipostage+). Pas de
   `fabrique` pour cela : l'appel ne porte ni table ni ligne.

10. [D] `lieux` (facultatif ; décision du porteur du 04/12, carte « Choisir par quoi commencer pour l'annuaire des lieux relié à Calendar+ ») : `{ "reference": true }`. `reference` (booléen) : l'app pose une
   colonne Référence vers la table des lieux de GFS (11.16) ; GFS lui dit alors où est cette table (`lieux`, 5.4, point 21) et laisse passer la colonne d'aide `$colonne.colonne` de cette Référence sans la
   capacité `formules` (5.4, point 21 ; 3.4, point 9). Sans lui, rien de cela. Une clé de plus dans `lieux` n'est pas refusée (un manifeste plus récent que GFS ne grise pas l'app) ; `reference` doit être
   un booléen. **L'app ne reçoit jamais l'annuaire des lieux** : le nom des tables de lieux qu'elle lit déjà et leurs trois colonnes, jamais leur définition.
   `reserver` (facultatif ; décision du porteur du 09/12, « Oui, avec la salle et le créneau ») : un texte en français et en anglais, `{ "fr": "agenda de la salle", "en": "room calendar" }`, qui dit **où** l'app pose
   une réservation. Elle apparaît alors dans le menu « Réserver » de la fiche d'une salle de réunion (11.23, point 12) et reçoit l'ouverture `reservation` (5.2, point 3 ; 5.4, point 22), qu'elle déclare aussi par
   `ouverture.reservation` : sans elle, sa ligne reste dans le menu, grisée, « pas encore » (même règle que `personnes.inserer`).

### 2.8 Validation

1. [D] L'outil d'envoi de GFS valide chaque manifeste à la construction ; GFS le revalide au chargement. Une erreur de la
   liste suivante invalide le manifeste :
   - un champ obligatoire absent ou d'un autre type ; un `id` ou un préfixe hors format, déjà pris, ou égal à `GFS_` ;
   - `fichiers[].table` hors du préfixe ; une colonne de `colonnes` qui n'est pas une chaîne ;
   - une clé de `reglages` qui commence par `gfs.` ou que le catalogue donne à une autre app ;
   - `reglagesArrivee` (2.5, point 5) : autre chose qu'une liste de chaînes, une entrée qui n'est pas une clé de `reglages` de la même app ;
   - dans `actions.personnes` (2.7, point 8) : autre chose qu'un objet, un `choisir` qui n'est pas un booléen, un `inserer` qui ne porte pas un texte en français et en anglais ;
   - dans `actions.fabriquer` (2.7, point 9) : autre chose qu'une liste d'objets `{ app, formats }`, une `app` vide, qui est l'app elle-même ou qui revient deux fois, des `formats` absents, vides ou hors de `png` et `pdf` ;
   - dans `actions.fabrique` (2.7, point 9) : autre chose qu'un objet `{ formats }`, des `formats` absents, vides ou hors de `png` et `pdf` ;
   - dans `actions.demander` (2.7, point 9) : autre chose qu'une liste d'objets `{ app, actions }`, une `app` vide, qui est l'app elle-même ou qui revient deux fois, des `actions` absentes, vides, en double ou hors de la liste fermée ;
   - dans `actions.accepte` (2.7, point 9) : autre chose qu'une liste d'objets `{ action }`, une `action` hors de la liste fermée ou en double ;
   - dans `ouverture` : autre chose qu'un objet, un genre (`fichier`, `nouveau`, `importer`, `lire`, `modele`, `personne`, `reservation`) qui n'est pas un booléen ; dans `actions.lieux`, `reserver` qui n'est pas un texte en français et en anglais ; `permanente` qui n'est pas un booléen ;
   - dans `arrivee` (2.5, point 4) : autre chose qu'un objet, une `table` ou une `colonne` qui n'est pas une chaîne, une `table` que
     `permissions.lit` ne couvre pas, des `lignes` qui ne sont pas un objet de chaînes, des `aussi` qui ne sont pas une liste non vide de noms
     que `lit` couvre et qui ne sont pas celui de `table` ;
   - dans `permissions` : une règle de la section 3 non tenue (un motif `ecrit` que `lit` ne couvre pas, un `pourquoi` absent,
     une table ou une colonne de la liste fermée 3.3, une entrée `gristInterne` qui lit `_grist_Shares` ou `_grist_Triggers`,
     qui écrit sans `lit: true` ou qui écrit plus d'une table, `lit`/`ecrit`/`gristInterne`/capacités avec un accès autre que
     `full`) ; dans `permissions.lienPublic` (3.4, point 5) : un `pourquoi` sans français ou sans anglais, une liste de motifs absente
     ou vide, un motif hors du préfixe de l'app, qui couvre toutes ses tables (`FormPlus_*`) ou la table de ses fichiers ou de son
     rangement ; dans `permissions.identite` (3.4, point 6) : un `pourquoi` absent, sans français ou sans anglais ; dans `permissions.lecteurs` (3.4, point 7) : un `pourquoi`
     absent, sans français ou sans anglais, des `fournisseurs` absents, vides, hors de `youtube` et `vimeo` ou en double ;
   - une extension dont le `dossier` sort de l'app, ou dont une entrée de `bibliotheques` n'a pas d'`id` ou n'a pas une
     `version` exacte (un intervalle, `latest`) ;
   - dans `portees` (2.6, point 17) : autre chose qu'une liste, une entrée qui n'est pas un objet ou qui porte un champ inconnu, un `id` hors format ou déjà pris, un `nom` vide ou de plus de 60 signes, une `version`
     qui n'est pas exacte, une `adresse` qui n'est pas en `https` (ou porte des identifiants, un port, un nom d'hôte sans point), un `quand` hors de `demarrage`, `usage` et `option`, un `contient` de plus de douze noms,
     un `paquet` qui n'est pas un nom npm, une `note` sans français ou sans anglais ;
   - dans `actions.importer` (2.7, point 4) : une entrée sans `valeur` ou sans `nom` en français et en anglais, une `valeur` déjà
     prise, un `type` qui n'est pas dans `actions.ouvrir`, des `extensions` qui ne sont pas une liste non vide de terminaisons (un
     point, puis un à huit caractères ou chiffres : `.xlsx`), un `enCoulisse` qui n'est pas un booléen ;
   - dans `actions.lire` (2.7, point 5) : une entrée qui n'est pas un objet ou dont le `type` n'est pas un mot en minuscules (une
     lettre, puis des lettres, des chiffres ou des tirets, 24 signes au plus), un `type` déclaré deux fois, une `extension` qui n'est
     pas déclarée dans `extensions` ;
   - dans `actions.ranger` (2.7, point 6) : une valeur qui n'est pas une liste, une entrée qui n'est pas un mot en minuscules (la règle
     du `type` de `lire`), un type déclaré deux fois ;
   - dans `actions.joindre` (2.7, point 7) : les mêmes règles que `actions.ranger` ;
   - dans `classes` (11.2) : une table hors du préfixe de l'app, une classe inconnue, un champ de la classe absent (`personne`
     pour `personnel`, les quatre rôles de `etiquette` pour `reserve`, `de` et `lien` pour `derivee`), une table `derivee` dont
     `de` n'est pas une table `reserve`, un `secrets` qui n'est pas une liste de noms de colonnes.

### 2.9 Exemple : Publipostage+

D'après son code du 14/10 (`e4a239c`). Les sept tables internes qu'il lit viennent de `chart-source.js`, `schema-renames.js`,
`page-tree.js`, `grist-api.js` et `settings-columns.js` ; les deux qu'il écrit, de `template-pack.js` (`visibleCol` de
`_grist_Tables_column`) et de `page-tree.js` (`indentation`, `pagePos` et `options` de `_grist_Pages`). Une entrée qui écrit
nomme une seule table et porte aussi `lit: true` (3.3, point 5). Depuis le 21/10, une huitième lecture : `_grist_DocInfo`, pour
la langue et la devise du document (demande de l'app, `32822d6`) ; elle ne s'écrit jamais (3.3, point 6). Depuis le 22/10,
`actions.importer` déclare les imports que l'app fait par son menu « + » (`js/main-import.js` : `onImportXlsx`, `onImportMd`,
`onImportPptx`, `onImportDocx`, `onImportHtml` et `onImportOdf`) : Excel (une grille), Markdown (un document), PowerPoint (une présentation,
le type de l'extension « Diapositives », absente de cet exemple, qui n'en montre que les deux premiers), Word, HTML (une page web, ou son archive
`.zip`) et OpenDocument (une seule valeur pour un texte, un tableur et une présentation : l'app choisit son moteur d'après le contenu du fichier,
et le `type` déclaré, `document`, est celui du texte, le genre le plus courant). GFS grise les formats d'une app qui ne sait pas encore recevoir
le fichier de lui, avec « Pas encore » (5.4, point 1) ; Publipostage+ le sait depuis sa consigne 035 (`d76430c`, 23/10).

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
    "gristInterne": [
      {
        "tables": ["_grist_Tables"],
        "lit": true,
        "pourquoi": {
          "fr": "Connaître les tables du document et repérer celles que des règles d'accès cachent.",
          "en": "Know the document's tables and spot those hidden by access rules."
        }
      },
      {
        "tables": ["_grist_Tables_column"],
        "lit": true,
        "ecrit": ["visibleCol"],
        "pourquoi": {
          "fr": "Connaître les colonnes et leurs types, et régler la colonne affichée d'une Référence que la galerie de modèles vient de créer.",
          "en": "Know the columns and their types, and set the displayed column of a Reference that the template gallery has just created."
        }
      },
      {
        "tables": ["_grist_Pages"],
        "lit": true,
        "ecrit": ["indentation", "pagePos", "options"],
        "pourquoi": {
          "fr": "Ranger dans le volet des pages celles que Grist crée avec les tables du widget, et replier la page des modèles.",
          "en": "Tidy, in the page panel, the pages Grist creates with the widget's tables, and collapse the templates page."
        }
      },
      {
        "tables": ["_grist_Views", "_grist_Views_section", "_grist_Views_section_field", "_grist_Filters"],
        "lit": true,
        "pourquoi": {
          "fr": "Retrouver les sections de la page et leurs filtres pour proposer un graphique du document, et pour que l'export en lot et la Boucle suivent la vue liée par « Sélectionner par ».",
          "en": "Find the page's sections and their filters to offer a chart of the document, and so that the batch export and the loop follow the view linked by “Select by”."
        }
      },
      {
        "tables": ["_grist_DocInfo"],
        "lit": true,
        "pourquoi": {
          "fr": "Connaître la langue et la devise du document pour écrire un nombre ou une date comme sa colonne dans Grist.",
          "en": "Know the document's language and currency to write a number or a date as its column does in Grist."
        }
      }
    ],
    "formules": {
      "pourquoi": {
        "fr": "La galerie crée des colonnes à formule et la colonne affichée des Références, et l'identification de la personne lit user.Email par une formule.",
        "en": "The gallery creates formula columns and the displayed column of References, and the person's identification reads user.Email through a formula."
      }
    },
    "jeton": {
      "lectureSeule": true,
      "pourquoi": {
        "fr": "Télécharger les pièces jointes du document et nommer le document par son adresse d'interface de programmation.",
        "en": "Download the document's attachments and name the document by its API address."
      }
    }
  },
  "extensions": [
    {
      "id": "graphique", "nom": { "fr": "Graphique", "en": "Chart" }, "dossier": "extensions/graphique/",
      "bibliotheques": [{ "id": "plotly", "version": "2.13.2" }]
    }
  ],
  "dependances": "package.json",
  "actions": {
    "ouvrir": ["document", "grille", "email", "macro"],
    "choisir": ["document", "grille"],
    "importer": [
      { "valeur": "excel", "type": "grille", "nom": { "fr": "Excel", "en": "Excel" }, "extensions": [".xlsx", ".xlsm"] },
      { "valeur": "markdown", "type": "document", "nom": { "fr": "Markdown", "en": "Markdown" }, "extensions": [".md", ".markdown", ".mdown", ".mkd", ".txt"] }
    ],
    "inserer": { "produit": [], "recoit": [] }
  }
}
```

---

## 3. Permissions et filtre du courtier

### 3.1 Le niveau d'accès

1. [T] Grist connaît trois niveaux : `none`, `read table`, `full` (chaînes exactes de `settings.accessLevel`). Le niveau vaut
   pour tout le cadre de GFS ; seul le courtier peut restreindre une app.
2. [D] GFS demande toujours `full` (`grist.ready({ requiredAccess: 'full' })`) : lire les tables de fichiers des apps pour
   l'explorateur exige `full`, même pour lui (`GristDocAPI`, sauf `getDocName`). La personne peut accorder moins.
3. [T] Le niveau d'une app est le plus bas entre `permissions.acces` et le niveau accordé à GFS. Les apps de ce contrat
   déclarent `full` ; une app qui ne fait qu'afficher la ligne choisie peut déclarer `read table` ou `none`.
4. [T] Un niveau accordé inférieur à `full` ne casse rien : GFS marche sans explorateur ni installation (gestes grisés, avec le
   texte qui explique), et chaque app reçoit son niveau.
5. [T] Le niveau que l'app lit dans l'événement d'options (`settings.accessLevel`, comme Publipostage+) est son niveau, pas
   celui de GFS.
6. [T] Un changement d'accès **reconstruit le cadre de GFS** (mesuré, faits vérifiés 2) : GFS repart de zéro, avec ses
   sous-cadres. Une app doit donc pouvoir être rechargée à tout moment sans perte, comme seule. Ajouter une section à la page le
   fait aussi (mesuré le 19/10, faits vérifiés 2, `run-section-ajoutee.mjs`, avec ou sans GFS : c'est Grist qui recharge le cadre) ;
   GFS ne peut pas le garder en place.

### 3.2 Les tables lisibles

`permissions.lit` est une liste de motifs : un nom (`Clients`), un préfixe suivi de `*` (`Publipostage_*`) ou `*` seul.

1. [T] Lire une table par `fetchTable` exige `full` chez Grist. Le courtier refuse (`GFS_REFUSE`) la table qu'aucun motif de
   `lit` ne couvre, hors du préfixe possédé (2.3, point 3).
2. [D] **`*` désigne les tables de la personne** : toute table dont le nom ne commence ni par `GFS_` ni par le préfixe d'une app
   du catalogue, et aucune table `_grist_*`. Un nom ou un préfixe écrit en toutes lettres (`Publipostage_Modeles`) désigne ces
   tables-là : lire la table d'une autre app est une lecture déclarée, jamais une lecture par `*`.
3. [T] Les tables `GFS_*` sont à GFS seul : une app ne les lit ni ne les écrit, quoi qu'elle déclare.
4. [D] Les tables internes de Grist (`_grist_*`) se lisent seulement par une entrée `gristInterne` avec `lit: true`, table par
   table (aucun motif). `_grist_Shares` (les clés de partage, qui donnent accès aux pages publiées) et `_grist_Triggers` (les
   déclencheurs de rappels vers l'extérieur) ne se lisent jamais.
5. [D] `listTables` rend la liste des tables lisibles de la personne (point 2), triée. `fetchTable('_grist_Tables')`, quand elle
   est déclarée, rend la table entière, lignes au nom vide comprises : Grist laisse la ligne d'une table que des règles d'accès
   cachent à la personne, avec un nom blanchi, et Publipostage+ les compte pour ne pas dire qu'une table « n'existe plus » à
   qui n'a simplement pas le droit de la lire (`js/settings-columns.js`). Le courtier ne retire donc aucune ligne d'une table
   interne : celles-ci se déclarent par table et par colonne, jamais par ligne.
6. [D] `GristView` (les lignes de la section) n'est pas soumis à `lit` : la table de la section est le choix de la personne, et
   `lit` ne gouverne que `GristDocAPI`.

### 3.3 Les écritures

`permissions.ecrit` est une liste de motifs, comme `lit`, et chaque motif doit être couvert par `lit` (on n'écrit pas ce qu'on
ne lit pas).

1. [T] Grist rejoue un lot d'actions en entier ou pas du tout. Le courtier fait de même : si une seule action est refusée, tout
   le lot l'est (`GFS_REFUSE`, avec le rang de l'action et le motif), sans appeler Grist.
2. [D] **Verbes autorisés** (liste fermée de la v0 : ceux que les quatre apps emploient). Tout autre verbe est refusé, dont
   `ApplyDocActions` et `ApplyUndoActions` (des actions de bas niveau qui échapperaient au contrôle), `ReplaceTableData`,
   `AddView`, `AddViewSection`, `RemoveView`, `RemoveViewSection`. `RenameTable`, `RenameColumn` et `ModifyColumn` ne passent que par
   la capacité `renommage` (point 10).

   | Classe | Verbes | Table visée |
   |---|---|---|
   | Lignes | `AddRecord`, `BulkAddRecord`, `UpdateRecord`, `BulkUpdateRecord`, `RemoveRecord`, `BulkRemoveRecord`, `AddOrUpdateRecord`, `BulkAddOrUpdateRecord` | 1er argument |
   | Colonnes | `AddColumn`, `AddVisibleColumn`, `AddHiddenColumn`, `RemoveColumn`, `SetDisplayFormula` | 1er argument |
   | Tables | `AddTable`, `RemoveTable`, `RenameTable` (capacité `renommage`, point 10) | le nom demandé ; `RenameTable` : l'ancien et le nouveau |
   | Renommage | `RenameColumn`, `ModifyColumn` (libellé seul), capacité `renommage` (point 10) | 1er argument |
   | Structure | `CreateViewSection` (avec `permissions.structure`) | la table de la ligne `table_ref` (1er argument), que le courtier retrouve dans `_grist_Tables` ; si `table_ref` vaut 0, le nom du 5e argument, comme pour `AddTable` ; une section de synthèse (`groupby_colrefs` non nul) est refusée en v0 |

3. [D] **Tables possédées et tables de la personne.** Une action qui vise une table possédée passe. Une action qui vise une
   autre table passe si un motif de `ecrit` la couvre. Dans tous les cas : jamais une table `GFS_*`, jamais la table d'une
   autre app (pas de contrat d'écriture croisée en v0 : l'échange passe par la lecture, ou par un avenant décidé avec le
   porteur).
4. [D] **Noms normalisés.** Grist change le nom qu'on lui donne (accents enlevés, caractères autres que lettres et chiffres
   remplacés, « _ » de tête retirés, capitale initiale, numéro si le nom est pris). Le courtier juge donc un nom après avoir
   retiré les « _ » de tête, sans tenir compte de la casse, **et** contrôle l'identifiant réel que Grist donne à **chaque table
   que CE lot crée ou renomme** (`AddTable`, `RenameTable`, et `CreateViewSection` avec la table 0, qui crée une table) : s'il lit
   `GFS_` ou le préfixe d'une autre app, il retire la table créée (ou rend son nom à la table renommée) et refuse. Le contrôle lit
   **la réponse de Grist** (`js/broker/table-names.js`), pas le document : `AddTable` rend `{ id, table_id, columns, views }`,
   `RenameTable` l'identifiant réel, en texte (un nom pris reçoit un numéro : `Prise` rend `Prise2`), `CreateViewSection` avec la
   table 0 `{ tableRef, viewRef, sectionRef }` (le numéro de ligne de la table : son nom se lit dans `_grist_Tables` par ce numéro),
   dans l'ordre des actions. **Une table que quelqu'un d'autre crée au même instant (GFS, une autre app, un collègue) n'est pas
   celle du lot : elle n'est jamais jugée, ni retirée, ni renommée à sa place** (audit du 15/12, défaut 3). **Le contrôle ne
   s'éteint jamais** : avant tout lot qui crée ou renomme une table, le courtier lit la carte de `_grist_Tables` (numéro de ligne
   -> identifiant) ; si la réponse de Grist ne dit ni le nom ni le numéro de ligne d'une table du lot (ce que Grist 1.7.19 et
   grist-static n'ont jamais fait), le lot est jugé à l'ancienne, sur le document, **par numéro de ligne** (toute table nouvelle,
   tout renommage retrouvé par son numéro), avec un avertissement : la course d'avant revient alors, jamais « non contrôlé ».
   Si le retour arrière échoue (une table déjà renommée plus loin dans le même lot), le courtier reprend les tables une par une
   et l'app reçoit un refus qui dit quelle table reste dans le document, jamais l'erreur de Grist. Mesuré à l'étape 2 : 27 noms,
   aucun écart dangereux ; même avec un jugement volontairement affaibli, le contrôle de l'identifiant réel arrête chaque nom
   réservé et retire la table. [M] **Mesuré le 17/12** (faits vérifiés, 321 ; `labo/run-noms-concurrence.mjs` dans grist-static
   avec la vraie Publipostage+, `labo/run-noms-vue.mjs` avec la vraie Form+, `labo/run-noms-retour-reel.mjs` dans le vrai serveur
   Grist 1.7.19) : avant la correction, une table `GFS_*` créée par l'hôte pendant le lot d'une app était retirée à chacun des cinq
   décalages essayés (0 à 100 ms) et l'app recevait `GFS_REFUSE` ; pendant un renommage, la table de l'hôte prenait même l'ancien
   nom de la table de l'app ; une table créée par `CreateViewSection` avec la table 0 n'était contrôlée par rien après coup
   (écart ancien). Après : aucune table retirée, aucune erreur, le renommage garde le numéro de ligne de sa table ; `Gfs_vue`
   (jugement affaibli) est refusée et retirée sans laisser une page, une vue ni une section orpheline.
5. [D] **Tables internes.** Une écriture dans `_grist_*` n'est permise que par une entrée `gristInterne` qui nomme la table et
   la liste de ses colonnes (`ecrit`). Le courtier compare les clés des objets de valeurs (`AddRecord`, `BulkAddRecord`,
   `UpdateRecord`, `BulkUpdateRecord`, `AddOrUpdateRecord`, `BulkAddOrUpdateRecord` : ses deux objets `require` et `col_values`) à
   cette liste ; une clé de plus refuse le lot. Retirer des lignes (`RemoveRecord`, `BulkRemoveRecord`) demande en plus
   `"retire": true` dans l'entrée. Une entrée qui écrit demande aussi `lit: true`, et ne nomme qu'une table. Les verbes des
   classes « Colonnes » et « Tables » refusent toute table `_grist_*`.
6. [T] **Jamais écrites par une app, quoi que le manifeste déclare** (liste fermée de GFS, à relire contre le schéma de
   l'instance visée [M]) :
   - `_grist_ACLRules`, `_grist_ACLResources`, et les deux anciennes tables `_grist_ACLPrincipals`, `_grist_ACLMemberships` :
     les règles d'accès ;
   - `_grist_Shares` : les partages publics (**exception : la capacité `partage`**, 3.4 point 8, qui ne laisse faire que la recette du bouton « Publier » de Grist) ;
   - `_grist_Triggers` : les déclencheurs de rappels vers l'extérieur (webhooks) : les modifier change ce qui sort du
     document ;
   - `_grist_DocInfo` : les réglages du document ;
   - la colonne `options` de `_grist_Views_section`, sur n'importe quelle ligne : elle contient `customView`, donc l'adresse et
     l'accès de chaque widget, GFS compris. Une app qui l'écrirait pourrait remplacer GFS par un autre code, avec l'accès
     de son choix, et ce changement survivrait à son retrait ;
   - la colonne `shareRef` de `_grist_Pages` : elle lie une page à un partage, donc ouvre au public les formulaires publiés de la
     page (point 9). Une app peut la lire ; la poser ou la changer est un geste de la personne, dans Grist, **ou celui d'une app qui déclare `partage`**
     (3.4, point 8), dans la seule forme et aux seules conditions de ce point.
7. [D] Du deuxième argument de `applyUserActions`, le courtier ne transmet que `desc` et `parseStrings` [M : relire
   `ApplyUAOptions` dans l'instance visée].
8. [T] En **lecture seule** (`readonly=true` dans l'adresse de GFS), toute écriture est refusée sans appeler Grist
   (`GFS_LECTURE_SEULE`), réglages compris (cahier 3.1, point 10).
9. [D] **Publier un formulaire demande l'accord de la personne** (décision du porteur du 22/10 : « Form+ et GFS »). Le lien d'un
   formulaire publié (une section dont `shareOptions` porte `publish` et `form`, sur une page partagée) ouvre à qui l'a, sans passer
   par GFS : **l'ajout de lignes** dans la table de chaque formulaire publié de la page, dans toutes ses colonnes (celles que le
   formulaire ne montre pas, celles qu'on ajoutera ensuite), et **la lecture de toutes les lignes** de la colonne affichée
   (`visibleCol`) de la table que vise chaque Référence de leurs champs, champs cachés compris ; rien d'autre (3.7, point 8). Le
   courtier ne laisse donc rien s'ouvrir sans elle :
   - un lot qui écrit `_grist_Tables_column`, `_grist_Views_section` ou `_grist_Views_section_field` est rejoué sur une copie de leurs
     lignes (et de celles de `_grist_Tables`, qu'il lit), avant et après ; la différence est ce que le lot ouvre **de nouveau**, sans
     regarder si une page est partagée (un drapeau posé aujourd'hui ouvre dès qu'elle l'est, et la personne peut la partager sans GFS) :
     une table de plus ouverte à l'ajout (avec ses colonnes que le formulaire ne montre pas), une colonne de plus lue ;
   - **avant même de demander**, le courtier refuse (`GFS_REFUSE`, avec la raison, sans fenêtre) d'ouvrir à l'ajout une table de GFS,
     d'une autre app ou de l'app qui publie, d'ouvrir à la lecture une table de GFS ou d'une autre app, et ce que le manifeste de
     l'app ne lui laisserait pas écrire (ou lire) elle-même (11.9, point 4c). **Parmi les tables de l'app qui publie, un lien public ne lit
     que les petites tables que son manifeste déclare** (`permissions.lienPublic`, 3.4 point 5 ; choix du porteur du 03/11) : la lecture de
     toute autre table de l'app est refusée sans fenêtre, la table qui garde la définition et la clé de partage de tous les formulaires
     (Form+ : `FormPlus_Formulaires`) en tête ; celle d'une petite table déclarée (Form+ : `FormPlus_Pub_<vsId>`, la définition d'UN
     formulaire) passe par l'accord. Les classes protégées de 11.2 et le propriétaire seul (11.9, points 4c et 7) viendront avec la
     section 11 : GFS ne connaît pas encore le rôle de la personne ;
   - s'il y a une différence, la personne en décide dans une fenêtre de GFS qui dit, dans cet ordre (11.9, point 6) : que le lien est
     public (toute personne qui l'a, sans compte), les tables qu'il remplit (avec les colonnes que le formulaire ne montre pas mais que
     le lien pourra remplir), les colonnes qu'il rend lisibles, que rien ne limite le nombre de lignes ni ne contrôle ce qu'elles
     contiennent, comment le fermer (« Dépublier » le formulaire, dans Grist) ; le clavier y part sur « Refuser » ; « Refuser » ou Échap
     (un clic à côté ne ferme rien, décidé le 09/11) : `GFS_ANNULE`, rien n'est envoyé à Grist ; « Autoriser » : le lot passe ;
   - ce qui est déjà ouvert ne se redemande pas ; les lots qui publient passent **un par un** par session (le suivant est jugé sur un
     document où le précédent est posé) ; un lot qui ne touche pas ces trois tables ne coûte aucune lecture ;
   - **GFS échoue fermé** : une session sans moyen de demander, une structure illisible, un verbe que le courtier ne sait pas juger
     sur ces trois tables (`AddOrUpdateRecord`, `BulkAddOrUpdateRecord`, une forme `Bulk…` sans les valeurs attendues) refusent le lot
     (`GFS_REFUSE`).
   [M] Mesuré le 22/10, à 700 × 400, à la vraie souris et au vrai clavier, en français / clair, anglais / sombre, français / sombre et
   anglais / clair : `run-publication.mjs` (30 vérifications : la fenêtre et ce qu'elle dit, les trois refus par souris, Entrée et
   Échap, l'accord, le lot rejoué sans fenêtre, le champ Référence ajouté à une section publiée, la deuxième section sur la même table
   sans fenêtre, une autre table, trois tables protégées refusées sans fenêtre, un verbe refusé) et `run-form.mjs` avec Form+ non
   modifiée à `c249c4a` (son enregistrement par le lien ouvre deux fenêtres : la table des réponses à l'ajout, puis la lecture de
   `FormPlus_Formulaires.Definition` ; le second formulaire, aucune). **Non mesuré** : ce que Grist ouvre vraiment à qui a le lien,
   grist-static n'a pas de partages (faits vérifiés 10.11 ; la mesure est celle de Form+, sur un vrai Grist, et les six mesures du porteur).
10. [D] **Renommer sur place : la capacité `renommage`** (décision du porteur du 25/11, carte « Faire dire à chaque app, dans sa fiche, qu'elle renomme ses
    tables ? » : « Oui, une ligne dans la fiche ») : `{ "pourquoi": { … } }` (3.4). Pour passer les noms d'une app à l'anglais, dans un document qui a déjà ses
    tables, sans copier une ligne (guide des apps 1.1, point 15). Sans elle, `RenameTable`, `RenameColumn` et `ModifyColumn` sont refusés (`GFS_REFUSE`, « demande la
    capacité « renommage » »). Avec elle :
    - **seulement les tables de l'app** (son préfixe), avant comme après : jamais une table de la personne, même si un motif de `ecrit` la couvre ; jamais un nom
      de GFS (`GFS_`) ni le préfixe d'une autre app ; jamais une table interne (`_grist_*`) ;
    - `RenameColumn` : `[table, ancien, nouveau]`, trois noms ; `ModifyColumn` : **le libellé seul** (`{ "label": … }`), jamais un type, une formule, une option ;
      Grist ne renomme pas le libellé d'une colonne qu'on renomme : l'app le fait, dans le même lot ;
    - le lot est jugé en entier (point 1) ; après un lot qui renomme une table, le courtier lit le nom que Grist rend pour ce renommage et fait retrouver son nom
      à une table que Grist aurait nommée comme un nom interdit (point 4).
    [M] **Mesuré le 25/11** dans un vrai Grist (grist-static, 700 × 400 ; `labo/run-noms-courtier.mjs`, 24 vérifications) avec la vraie Publipostage+ : son lot
    (`SchemaColumns.planRenames` : 2 `RenameTable`, 11 `RenameColumn`, 11 `ModifyColumn`) passe par le courtier, en entier ; cinq modèles et deux préférences gardent
    leurs numéros et leur contenu ; les libellés suivent ; neuf refus (table de la personne, colonne d'une table de la personne, nom de GFS, nom d'une autre app,
    table interne, type changé, formule posée, nom manquant, lot dont une action est refusée) ne changent rien ; Automation+, qui ne la déclare pas, est refusée
    sur les trois verbes. **Ce que le courtier ne juge pas** : si le nom cible est libre (Grist ajoute un « 2 » à un nom pris au lieu de refuser, faits vérifiés 158) : c'est
    à l'app de relire les noms juste avant d'envoyer. Déclarée dans GFS pour Publipostage+, Form+ et Grist-BI (celles dont GFS a écrit les noms anglais, `noms`) ;
    une app qui ne renomme pas ne la déclare pas.

### 3.4 Les capacités à déclarer

Trois capacités contournent un filtre de tables. L'app les déclare, avec une raison en français et en anglais ; GFS les montre
à la personne dans la fenêtre d'installation, en mots simples. Cinq déclarations de plus se font de la même façon : `lienPublic` resserre un filtre (point 5),
`identite` donne une donnée que GFS seul sait (point 6), `lecteurs` fait poser par GFS un lecteur de vidéo par-dessus le cadre de l'app (point 7), et `partage` lève,
dans une forme très étroite, deux des interdictions de 3.3 point 6 (point 8) ; `renommage` (3.3 point 10) laisse l'app passer les noms de ses propres tables et colonnes à
l'anglais.

1. [D] **`jeton`** : `{ "lectureSeule": true, "pourquoi": { … } }`. Sans elle, `getAccessToken` est refusé. Avec elle, le
   courtier force `readOnly: true` sauf `lectureSeule: false`, et transmet `route` tel quel. Un jeton ouvre l'API REST sur
   tout ce que la personne peut lire dans le document, donc au-delà de `lit` (3.7).
2. [D] **`formules`** : `{ "pourquoi": { … } }`. Sans elle, le courtier refuse toute colonne qui porte une formule
   (`formula` non vide, qu'`isFormula` soit vrai ou non : une formule déclenchée s'exécute aussi), dans `AddColumn`,
   `AddVisibleColumn`, `AddHiddenColumn` et les colonnes d'`AddTable`, ainsi que `SetDisplayFormula` (**sauf** la colonne d'aide d'une Référence vers l'annuaire, pour une app qui
   déclare `actions.personnes.reference` : point 9). [M] **Mesuré le 22/10 avec Form+ à `c249c4a`**
   (`run-form.mjs`) : son mode interne pose `FormPlus_Repondants` et sa colonne `Email`, une formule déclenchée `user.Email` ; sans la
   capacité, le courtier la refusait (« Une colonne à formule demande la capacité « formules » ») ; avec elle, déclarée dans le manifeste
   de l'app, la table et la colonne naissent, sans refus. [M] **Automation+ la déclare depuis le 09/11** (décision du porteur, carte « Remplir la colonne Auteur du journal ? ») : sa colonne `Auteur` du journal est une formule déclenchée `user.Email` posée à la création de sa table ; mesuré avec la vraie app dans un vrai Grist (`labo/run-auteur-automation.mjs`, faits vérifiés 63) : la table naît avec la formule et Grist y met l'adresse de la personne du moment, sans que l'app écrive d'auteur ni que GFS lui donne l'adresse (`identite` reste non déclarée). Une table créée avant la déclaration garde sa colonne sans formule.
3. [D] **`structure`** : `{ "pourquoi": { … } }`. Sans elle, les verbes de la classe « Structure » du tableau 3.3
   (`CreateViewSection` en v0) sont refusés : une app qui crée des sections change les pages de la personne.
4. [D] **Les entrées de `gristInterne`** ont la forme `{ "tables": [ … ], "lit": true, "ecrit": [ "colonne", … ], "retire": true,
   "pourquoi": { "fr": "…", "en": "…" } }`. `tables` et `pourquoi` sont obligatoires ; `lit`, `ecrit` et `retire` sont
   facultatifs, au moins un des trois. Une entrée qui écrit (`ecrit` ou `retire`) nomme une seule table et porte aussi
   `lit: true` (3.3, point 5). Le `pourquoi` est montré à la personne comme celui des capacités. [M] **Form+ (09/11, demande de sa page d'état)** :
   `{ tables: ["_grist_Views"], lit: true, ecrit: ["name"] }` pour renommer la page qu'un `CreateViewSection` vient de créer (Grist l'appelle « New page »
   et la range tout en bas) en « Formulaire <table> » ; le nom seulement, un seul `UpdateRecord` dans son propre lot (un refus n'arrête rien : l'app garde « New page » et le dit). Mesuré avec
   la vraie Form+ (faits vérifiés 65).
5. [T] **`lienPublic`** : `{ "lit": [ "FormPlus_Pub_*" ], "pourquoi": { "fr": "…", "en": "…" } }`. Pas une capacité qui contourne un filtre :
   une déclaration qui en **resserre** un. Elle nomme les tables **de l'app** qu'un lien public, celui d'un formulaire que l'app publie,
   peut lire si la personne y consent (3.3, point 9 ; 11.9, point 4c) ; **sans elle, aucune table de l'app n'est lisible par un lien
   public**. Chaque motif est un nom de table ou un préfixe suivi de « * » (comme 3.2), écrit sans accent, **dans le préfixe de l'app** et
   plus précis que lui (`FormPlus_*` couvre toutes ses tables : refusé), et il ne couvre **jamais** la table de ses fichiers
   (`fichiers[].table`) ni celle de son rangement (`rangement.table`) : le validateur de manifeste (2.8) le contrôle, un manifeste qui s'y
   refuse est invalide (2.1, point 3). « * » seul ne désigne pas les tables de l'app. Elle demande `acces: full` comme le reste. Le `pourquoi`
   est montré à la personne comme celui des capacités. Form+ : `["FormPlus_Pub_*"]`, la petite table d'une ligne de CHAQUE formulaire (la
   définition de ce formulaire seul, consigne 013). Codé le 03/11 (`js/broker/filter.js` : `publiclyReadable` ; `js/broker/publication.js` : `whyNot` ;
   `js/apps/manifest.js` : `checkPublicLink`).
6. [T] **`identite`** : `{ "pourquoi": { "fr": "…", "en": "…" } }`. Pas une capacité qui contourne un filtre : elle ouvre une
   donnée que GFS seul sait, l'adresse e-mail de la personne qui a le document ouvert (5.2, point 9). Choix du porteur du 03/11
   (« Aux apps qui le déclarent ») : GFS ne la donne **qu'aux apps qui la déclarent**, chacune disant pourquoi en français et en
   anglais ; la fenêtre d'installation montre cette raison comme celle des autres capacités, et un client peut lister les apps
   qui reçoivent l'adresse (`node outils/capacites.mjs --identite` ; sans filtre, toutes les capacités déclarées, avec leur
   raison). Sans la déclaration, `contexte.identite` vaut `null` et aucun événement n'est envoyé : l'app ne peut pas savoir si
   GFS connaît la personne. Elle ne demande pas `acces: full` : l'adresse ne passe par aucune table de l'app. Le validateur
   (2.8) exige le `pourquoi` en deux langues. Codé le 03/11 (`js/apps/manifest.js` : `checkCapabilities`, `listCapabilities` ;
   `js/broker/filter.js` : `makePolicy` ; `js/broker/context.js` : `identityFor`).
7. [T] **`lecteurs`** : `{ "fournisseurs": [ "youtube", "vimeo" ], "pourquoi": { "fr": "…", "en": "…" } }`. Pas une capacité qui contourne un filtre : elle
   fait **poser par GFS, par-dessus le cadre de l'app, le lecteur d'une vidéo** que l'app ne peut pas jouer elle-même (le bac à sable d'une app donne
   l'origine « null » à tout cadre qu'elle contient, et un lecteur de YouTube ou de Vimeo y échoue : faits vérifiés 50). Demande de Slides+ (Publipostage+, 06/11),
   étude `docs/etude-lecteur-video.md`, **choix du porteur du 07/11, « Politique élargie »** : la politique de sécurité de GFS nomme les deux sites dans `frame-src`
   (`https://www.youtube-nocookie.com` et `https://player.vimeo.com`, pas un de plus ; `blob:` s'y ajoutait déjà, 1.3) et le cadre du lecteur est posé directement dans
   la page de GFS, sans page relais. `fournisseurs` est une liste non vide de sites que GFS sait jouer (`youtube`, `vimeo`), sans doublon ; un nom inconnu ou un doublon
   invalide le manifeste (2.8). Le `pourquoi` est montré à la personne comme celui des capacités. Sans la déclaration, `contexte.lecteurs` vaut `[]` et les quatre appels
   `lecteur.*` sont refusés (`GFS_REFUSE`) : l'app ouvre alors la vidéo sur son site, dans un onglet. Elle ne demande pas `acces: full` : aucune table de l'app n'est en jeu.
   `node outils/capacites.mjs` la liste avec les sites. Les appels et leurs règles : 5.2, point 11. Codé le 07/11 (`js/broker/player.js`, `js/broker/player-sites.js`, `js/apps/manifest.js` : `checkPlayers`,
   `js/broker/filter.js` : `makePolicy`, `js/broker/context.js`).

8. [T] **`partage`** : `{ "pourquoi": { "fr": "…", "en": "…" } }`. **Décidé par le porteur le 11/11** (« Avec accord » : « Laisser Form+ publier le formulaire à ta place, avec ton accord à chaque
   fois ») ; **« Au choix, non coché » pour un lien commun à deux formulaires** (même jour). Elle laisse l'app poser le partage de la page de son formulaire, c'est-à-dire
   la recette du bouton « Publier » de Grist (`app/client/components/Forms/FormView.ts`, lu dans la 1.7.19 : `AddRecord _grist_Shares`, `UpdateRecord _grist_Pages.shareRef`,
   puis `shareOptions`), et rien d'autre. Elle ne demande pas la lecture de `_grist_Shares` (qui reste interdite, 3.2 point 4) et ne se déclare pas par `gristInterne`
   (le validateur refuse toujours `_grist_Shares` et `shareRef` dans une entrée, 3.3 point 5) ; elle demande `acces: full`. Sans elle, 3.3 point 6 vaut tel quel. Avec elle, le courtier juge :
   a. [T] **La forme** (`js/broker/sharing-rules.js`) : `AddRecord _grist_Shares` porte `linkId` (un identifiant de 8 à 64 caractères, lettres, chiffres, « - » et « _ ») et `options`
      valant exactement `{"publish":true}`, et rien d'autre ; `UpdateRecord _grist_Shares` ne change que `options`, exactement `{"publish":true}` ou `{"publish":false}` ;
      `UpdateRecord _grist_Pages` écrit `shareRef` seule, vers un partage (positif : détacher un partage n'est pas permis) ; aucun autre verbe, aucune forme `Bulk…` ni « ajouter ou mettre à
      jour », jamais `RemoveRecord` (un partage ne se retire pas). Les autres colonnes de `_grist_Pages` et les autres tables de 3.3 point 6 restent fermées.
   b. [T] **Ce que dit le document** (`js/broker/sharing.js`, `_grist_Pages`, `_grist_Shares`, `_grist_Views_section` lus par GFS seul, jamais par l'app ; un document illisible refuse le lot,
      GFS échoue fermé) : la page et le partage existent ; la page n'a pas déjà un partage ; **la page ne porte pas déjà un formulaire marqué publié** (`shareOptions` avec `publish` et `form` :
      lui rattacher un partage l'ouvrirait sans l'accord de la personne) ; rouvrir un partage fermé (`publish` à vrai) est refusé si une page qui le porte a un formulaire marqué publié
      (la personne l'avait fermé). Un lot est jugé action par action, chacune sur le document que les précédentes laisseraient.
   c. [T] **Rien de ceci n'ouvre quoi que ce soit.** Un formulaire ne s'ouvre à qui a le lien que par `shareOptions` : c'est CE geste qui demande l'accord de la personne (3.3, point 9, inchangé). Un
      partage posé sans formulaire publié ne donne ni le formulaire ni l'ajout de lignes (mesuré, faits vérifiés 95). Si la personne refuse à la publication, le partage reste posé sur la page,
      sans effet (l'app reçoit `GFS_ANNULE`) ; GFS ne le retire pas.
   d. [D] **Un lien commun à deux formulaires** (11.9, point 4a, modifié) : rattacher à une page un partage qui est déjà celui d'une autre page n'est pas refusé, **il est demandé** : une fenêtre
      de GFS (« Un seul lien pour deux formulaires ? ») nomme la page qui prend le lien, celles qui l'ont déjà et les tables de leurs formulaires, dit qu'une seule adresse les ouvre tous et que si
      elle fuit elle les ouvre tous ; « Refuser » est le défaut au clavier (`GFS_ANNULE`, rien n'est écrit) ; « Même lien » rattache. Sans moyen de demander, le lot est refusé. La publication du
      second formulaire passe ensuite par son propre accord (3.3, point 9), qui nomme sa table. **C'est à l'app de proposer ce choix, décoché, à la personne** : GFS ne l'impose jamais.
   Le `pourquoi` est montré à la personne comme celui des capacités. `node outils/capacites.mjs` la liste. Codé le 11/11 (`js/broker/sharing-rules.js`, `js/broker/sharing.js`, `js/broker/filter.js` : `makePolicy`,
   `internalWriteRefusal` ; `js/broker/broker.js` : `agreeSharedLink` ; `js/broker/publication-window.js` : `sharedLinkQuestion` ; `js/apps/manifest.js` : `checkCapabilities`). Mesuré dans un vrai Grist 1.7.19 avec la vraie
   Form+ (`labo/run-publier-form.mjs`, faits vérifiés 95).

9. [D] **`actions.personnes.reference` : la colonne d'aide d'une Référence vers l'annuaire passe sans `formules`** (avenant « Personne » de Calendrier+ du 01/12 ; **décision du porteur,
   02/12** : « l'interopérabilité c'est le cœur de GFS », option « Oui, formule limitée » de la carte ; `js/broker/filter.js` : `displayFormulaRefusal`, `batchSetsDisplay` ;
   `js/broker/broker.js` : `columnMap`, `applyActions` ; `js/apps/manifest.js` : `checkPeople`). Ce n'est pas une capacité de la fenêtre d'installation : elle ne donne rien que l'app ne
   lise déjà (la table d'un annuaire est une table de la personne, que `lit` couvre, 3.2 point 2) ; c'est une déclaration d'`actions` (2.7, point 8). Sans elle, le point 2 vaut tel quel.
   Avec elle, `SetDisplayFormula` ne passe que si :
   a. [T] **la formule est exactement `$colonne.colonne`** : deux identifiants, un point, rien d'autre (ni opération, ni appel de fonction, ni espace, ni saut de ligne) ;
   b. [T] **le numéro de colonne est celui d'une colonne de la table nommée, qui s'appelle comme la formule le dit** (GFS lit `_grist_Tables` et `_grist_Tables_column` lui-même, jamais
      l'app ; un numéro inconnu est refusé : la colonne se pose d'abord, `AddColumn` d'un `Ref:<table>` avec `visibleCol`, Grist rend son numéro, et la colonne d'aide vient dans un second lot) ;
   c. [T] **la colonne est une Référence ou une Liste de références** (`Ref:` ou `RefList:`) ;
   d. [T] **la table visée est une table que l'app lit** (`lit`, 3.2) : une Référence vers une table de GFS, d'une autre app ou une table interne non déclarée est refusée.
   **`actions.lieux.reference` (2.7, point 10 ; 5.4, point 21) ouvre la même porte**, avec les mêmes quatre conditions : la colonne d'aide d'une Référence vers la table des lieux passe de même, que l'app
   déclare `actions.personnes.reference` ou non ; l'une ou l'autre déclaration suffit, aucune ne donne autre chose que cette forme.
   Tout le reste du point 2 est inchangé : une colonne qui porte une formule, un `AddColumn` ou un `AddTable` à formule, une autre formule d'aide restent refusés sans `formules`.
   [M] Mesuré le 02/12 dans un vrai Grist avec une app écrite avec le kit 0.38.0 (`labo/run-reference.mjs`, faits vérifiés 223) : la colonne d'aide `$Intervenant.Nom` passe, Grist pose la colonne
   `gristHelper_Display` et montre le nom de la personne ; `$Intervenant.Nom + "x"`, `UPPER(...)`, une colonne de texte, un numéro inconnu et une Référence vers `GFS_Filing` sont refusés.

### 3.5 Les clés de réglages

Voir 7.2 : le courtier réduit chaque appel de `WidgetAPI` à la tranche de l'app.

### 3.6 Les erreurs

Le courtier répond à l'app par une erreur du protocole (`mtype` 3, avec `mesg` et `code`).

| Code | Quand |
|---|---|
| `GFS_REFUSE` | table, verbe, colonne, clé ou capacité non déclarée dans `gfs.json`, ou dans une liste fermée ; une demande d'action hors règle, ou un type que le manifeste ne déclare pas (`ranger`, 5.4, point 9 ; `joindre`, point 12) ; un fichier vide ou qui n'est pas du type annoncé |
| `GFS_ACCES` | niveau de l'app insuffisant ; `mesg` reprend le texte de Grist (« Access not granted. Current access level … ») |
| `GFS_LECTURE_SEULE` | écriture dans un document en lecture seule |
| `GFS_CLE_NON_DECLAREE` | écriture d'une clé de réglage hors de la tranche |
| `GFS_INCONNU` | interface, méthode, action ou événement que GFS ne connaît pas |
| `GFS_INACTIF` | appel venu d'un sous-cadre qui n'est pas l'app active ; `fabriquer` (5.4, point 20) : l'app qui demandait n'est plus l'app active |
| `GFS_ANNULE` | la personne a annulé ou refusé : elle n'a pas débloqué l'app que visait `ouvrir` (5.4, point 7), elle a refusé d'ouvrir un formulaire au public, ou de créer la table où GFS garde ses fichiers (`ranger`, 5.4, point 9)… Un `choisir` annulé ne rend pas d'erreur : il rend `null` ; un `ranger` dont la personne ne veut pas non plus (`statut: ignore`) |
| `GFS_INTROUVABLE` | ce que l'appel désigne n'existe pas : une app que GFS ne connaît pas, ou un fichier que la table de l'app visée ne contient plus (`ouvrir`, 5.4, point 7) |
| `GFS_QUOTA` | espace de stockage plein |
| `GFS_ECHEC` | ce que GFS devait faire pour l'app n'a pas pu se faire, sans que ce soit un refus : Grist ou le cadre d'envoi n'a pas répondu, le serveur refuse le fichier (trop gros…) (`ranger`, 5.4, point 9 ; `joindre` ne s'en sert pas : il le dit dans `probleme`, point 12) ; `message` dit la raison en mots ; `fabriquer` (5.4, point 20) : l'app qui fabrique n'a pas répondu à temps, ou n'a pas rendu un fichier du format demandé |

### 3.7 Ce que le filtre ne garantit pas

À écrire tel quel dans le README de GFS et dans la fenêtre d'installation : le gain de sécurité est l'isolement et le filtrage,
mesurés, pas une promesse (cahier 1.3, 8).

1. [T] Un **jeton** d'accès lit par l'API REST tout ce que la personne peut lire dans le document. Pour une app qui en déclare un,
   `lit` n'est qu'une indication.
2. [T] Une **formule** s'exécute dans le bac à sable de Grist et peut lire n'importe quelle table du document. Une app qui peut
   en poser une peut faire apparaître, dans une colonne qu'elle lit, des données qu'elle ne pourrait pas lire directement :
   `formules` dit qui le peut, rien de plus.
3. [T] Une app qui écrit une table peut y écrire n'importe quoi : le schéma additif et la tolérance aux colonnes inconnues
   sont des règles testées dans chaque app, pas imposées par le courtier.
4. [T] **L'isolement n'empêche pas une app d'envoyer à un site extérieur ce qu'elle a le droit de lire** : le bac à sable ne
   coupe pas le réseau. La politique de sécurité du contenu de sa page le limite tant que son code est sain, mais elle est
   dans la page de l'app, donc retirée par une app compromise ; GitHub Pages ne permet pas d'imposer une politique au
   sous-cadre par un en-tête. Chez un client qui héberge GFS (mode vendorisé), son serveur peut imposer les en-têtes.
   Mesuré à l'étape 2 : aucune voie ne le permet depuis GFS. L'attribut `csp` du cadre est refusé tant que le serveur de
   l'enfant n'envoie pas l'en-tête `Allow-CSP-From` (Pages ne le fait pas) ; un cadre fabriqué par `srcdoc` ou `blob:` hérite
   de la politique de GFS et perd les scripts en ligne de l'app ; `blob:` est refusé par `frame-src 'self'` tant qu'on ne
   l'ajoute pas. Chez un client qui héberge GFS, son serveur peut envoyer l'accord, et l'attribut impose alors la politique.
5. [T] Le filtre limite ce qu'une app compromise peut atteindre ; il ne rend pas son code digne de confiance. Une app qui
   déclare `*` voit toutes les données de la personne dans le document.
6. [T] **Lire une table interne, c'est lire la structure de tout le document.** `_grist_Tables` et `_grist_Tables_column` donnent
   les noms, les colonnes, les types, les formules et les choix de toutes les tables, y compris celles que `lit` ne couvre
   pas ; `_grist_Views_section` et ses voisines, les pages et leurs filtres. `gristInterne` dit qui peut le lire, rien de plus.
7. [T] **Le filtre n'arrête pas une personne.** Il borne le code d'une app ; ce qu'une personne lit et écrit, ce sont les règles
   d'accès de Grist qui le décident (section 11), et un verrou d'interface n'en tient pas lieu.
8. [T] **Un formulaire publié est une porte ouverte à toute personne qui a le lien, et GFS n'est pas sur son chemin.** Elle parle à
   Grist directement. Le lien ouvre à l'ajout **toutes** les colonnes de la table du formulaire (celles qu'il ne montre pas, celles
   qu'on ajoutera ensuite : Grist le note lui-même), et à la lecture la colonne affichée de chaque table qu'une Référence de ses champs
   vise, **sur toutes les lignes**, champs cachés compris. Une clé de partage porte sur la **page** : chaque lien ouvre les tables de
   tous les formulaires publiés de sa page. L'accord de 3.3, point 9, ne couvre que ce qu'une app publie par GFS : un formulaire publié
   depuis l'interface de Grist, ou avant ce contrôle, n'est jamais soumis à la personne. Ce qui réduit l'ouverture, c'est la conception
   de l'app (consigne 013 de Form+) : une table faite pour les réponses, sans colonne de travail ; le moins de Références possible,
   aucune qui montre la définition d'autres formulaires ; des formulaires qui n'écrivent pas dans les mêmes tables sur des pages
   différentes.

---

## 4. Le protocole du courtier

### 4.1 Le démarrage de GFS

1. [T] GFS enregistre son routeur (1.2), puis charge le script d'API de Grist, puis appelle `grist.ready()` une fois, avec
   `requiredAccess: 'full'` et un gestionnaire `onEditOptions`. Grist garde alors tout ce qu'il envoie à GFS jusqu'à ce
   `ready` (`queueOutgoingUntilReadyMessage`).
2. [T] GFS s'abonne aux événements de Grist par l'API publique et tient, dans une copie en mémoire, le **dernier** message de
   chacun : `options` (avec `settings`), `theme`, état de la table (`onRecords`) et ligne courante (`onRecord`).
3. [T] GFS lit ensuite les réglages de sa section, décide de l'app à ouvrir (cahier 6.2 ; la règle est au point 7 de 7.4) et
   crée le sous-cadre.
4. [T] **Les lectures de la structure du document se partagent pendant les trois premières secondes de la page** (27/11, `prototype/js/broker/startup-reads.js`,
   faits vérifiés 197). Au démarrage, GFS et ses modules lisaient la liste des tables, le nom du document et les tables internes (`_grist_Tables`, `_grist_Tables_column`,
   `_grist_Views`, `_grist_Views_section`, `_grist_Pages`, `_grist_Attachments`) jusqu'à cinq fois chacune, l'une après l'autre. Désormais GFS les lance toutes ensemble dès
   `grist.ready()`, et la première lecture de chacune sert celles qui suivent (en vol ou finies), **chacune avec sa copie**. Ce qui est partagé : `listTables`, `getDocName` et
   `fetchTable` d'une table dont le nom commence par `_grist_`, rien d'autre : **les tables de la personne ne sont jamais partagées**. Ce qui l'arrête : **toute écriture**
   (`applyUserActions`) par le courtier efface ce qui est gardé, avant et après elle (une lecture qui était en vol pendant l'écriture n'est pas gardée) ; la première écriture du
   moteur de partage (qui passe par `grist.docApi`) y met fin pour de bon ; et les trois secondes. Une lecture qui échoue n'est pas gardée. **Pour une app** : une lecture de ces tables, dans les trois premières secondes
   de la page, peut rendre la réponse qu'une lecture de GFS venait d'obtenir ; jamais après qu'une écriture est passée par GFS ; ce qui change dans le document par une autre
   voie (la personne, dans Grist) n'est vu qu'au-delà de ces trois secondes.
5. [M] Vrai Grist 1.7.19 (Docker), relais de 40 et de 120 ms d'aller-retour, Chromium, médiane de cinq rechargements (`labo/run-lecture-unique.mjs`) : avant la lecture de la liste,
   chaque table interne, `listTables` et `getDocName` partent **une fois** chez Grist (le démarrage d'avant : `_grist_Tables` cinq fois, `listTables` trois, les colonnes trois, 23
   appels en tout contre 10) ; la liste est visible **455 → 194 ms** (40 ms) et **942 → 347 ms** (120 ms) après la création du port, les mêmes lignes dans les deux cas, la console
   muette. Faits vérifiés 197.
6. [T] **Avant que GFS ait lu le document, la page montre un squelette de l'explorateur** (27/11, `prototype/index.html` `#boot`, `css/gfs.css` `.boot`, `js/shell/boot-skeleton.js`) :
   des barres de gris sur la grille de l'explorateur, sans texte, caché des lecteurs d'écran, sous les cadres des apps et sous l'explorateur (`z-index` 0). **Aucune app ne le voit** :
   il est dans la page de GFS, pas dans le sous-cadre d'une app. GFS le retire quand il est prêt, hors de Grist, quand son démarrage échoue et quand la garde de démarrage (1.5)
   parle. [M] première image 344 ms avant celle de l'explorateur (40 ms d'aller-retour, vrai Grist), même place au pixel que l'explorateur (0 px d'écart à 700 × 400), Firefox 161 à 700,
   520 et 380 px, clair et sombre. Faits vérifiés 198.
7. [T] **Après un rechargement, l'app du fichier retenu démarre pendant que la liste vérifie** (27/11, `prototype/js/broker/resume-early.js`, `resume.js`) : le souvenir d'un fichier d'app
   (5.2, point 3) dit aussi l'app, le numéro et le type du fichier (`app`, `id`, `type`) ; au rechargement, GFS ouvre l'app sur ce fichier **sans attendre** la lecture de la liste, comme à un
   double-clic, puis la liste dit si le fichier existe encore, si la personne peut l'ouvrir et si le souvenir est bien le sien. Le même fichier : rien d'autre, l'app est déjà là. Sinon
   (fichier supprimé, caché, grisé, type changé, souvenir d'une autre personne, liste vide) : l'app est refermée, « Ouverts » oublie le fichier, et la reprise suit son chemin d'avant (la phrase
   ou l'explorateur). L'app lit le document avec les droits de la personne, comme à toute ouverture : même le temps de la vérification elle ne montre que ce que Grist lui laisse lire. Un
   souvenir d'avant le lot (sans `app`, `id` ni `type`), un fichier que GFS garde lui-même et un annuaire n'ouvrent rien tôt. [M] vrai Grist 1.7.19 (Docker), Chromium, la vraie
   Publipostage+ (`labo/run-reprise-tot.mjs`, 18 vérifications ; `labo/run-reprise.mjs`, 47) : modèle montré 101 ms plus tôt à 40 ms d'aller-retour, 293 ms plus tôt à 120 ms (médianes
   de 9 et de 7 rechargements, contre la même GFS sans le lot). Faits vérifiés 199.

### 4.2 Le sous-cadre, de la création au `ready`

1. [T] Comme Grist, le courtier **garde tout ce qu'il envoie à l'app, réponses comprises, jusqu'au message `ready` (`mtype` 5)
   de l'app**. L'app envoie `ready` par `grist.ready()`, puis un appel `configure` (4.3).
2. [T] À la réception de `ready`, le courtier **rejoue** à l'app, dans cet ordre, le dernier `options`, le dernier `theme` et
   l'état de la table (avec `dataChange: true` et `mappingsChange: true`), avec `fromReady: true` (le champ qui déclenche
   `themeInitialized` chez le script d'API). Sans ce rejeu, une app qui démarre après GFS n'apprendrait jamais le nom de
   sa table : `grist.getTable()` et `onRecords` en dépendent. **La ligne de ce rejeu est la ligne d'à présent**, pas celle du
   dernier message de table : au `ready`, Grist ne dit la ligne que dans son message de table, et ne le refait que quand la table
   change ; la ligne que la personne choisit ensuite, dans le widget que la section suit (« Select by »), n'arrive que dans
   un message de ligne. GFS garde donc le plus récent des deux messages et rejoue la ligne de celui-là (`GristState.tableNow`).
   Mesuré le 19/10 (labo, `run-select-by.mjs`) : en rejouant le message de table tel quel, une app ouverte après le choix d'une
   ligne lisait la ligne du démarrage de GFS (le mode lecture de Publipostage+ montrait le premier client).
   **Le rejeu suit chaque `ready`**, pas seulement le premier : comme Grist, qui redéclenche « ready » à chaque message `ready`
   (`WidgetFrame._onMessage`, sources de grist-static 0.1.6), si bien qu'un cadre qui se recharge sur place (Publipostage+ au
   changement de langue, 5.2 point 3) retrouve ses réglages, son thème et sa table. [M] **Mesuré le 21/10** (labo,
   `run-recharge.mjs`, en français clair et en anglais sombre) avec Form+, qui attend ses réglages pour démarrer : rechargée sur
   place, elle retrouve ses départs, le thème de Grist et la table de la section ; avec le courtier d'avant, qui ne rejouait
   qu'au premier `ready`, elle tombait sur son écran « widget seul », sans thème ni table.
3. [T] Ensuite, chaque événement de Grist est transmis dès qu'il arrive, reconstruit selon 4.3. Un événement de réglages dont le
   contenu pour l'app n'a pas changé (une clé de GFS ou d'une autre app dans les réglages) n'est pas transmis. Ce contenu est
   **la tranche de l'app et le lien « Select by » de la section** (`settings.linking`) : un changement du lien seul est transmis,
   car c'est ainsi que Grist dit à une app que sa section vient d'être reliée à un autre widget, ou ne l'est plus
   (`getLinkState()` de Publipostage+). Mesuré le 19/10 (labo, `run-select-by.mjs`) : en ne comparant que la tranche, une app
   ouverte gardait le lien qu'elle avait à l'ouverture.
4. [T] Les appels de l'app avant `ready` sont reçus et exécutés ; seule leur réponse attend `ready`.
5. [T] Un appel venu d'un sous-cadre qui n'est pas le sous-cadre actif reçoit `GFS_INACTIF` (3.6), sauf la réponse à un appel que
   GFS lui a fait (par exemple `fermer`) : un sous-cadre qu'on remplace ne parle plus à Grist pendant qu'il se ferme.

### 4.3 Les interfaces, une à une

Le niveau minimal est celui que Grist exige de GFS (`CustomView.ts`, `WidgetFrame.ts`) ; le courtier l'applique à l'app avec
**son** niveau (3.1).

| Interface et méthode | Niveau minimal | Traitement par le courtier |
|---|---|---|
| `GristDocAPI@grist` : `getDocName` | `read table` | Relayé : rend l'identifiant du document |
| `listTables` | `full` | Relayé, liste réduite aux tables lisibles (3.2) |
| `fetchTable` | `full` | Relayé si la table est lisible (3.2) |
| `applyUserActions` | `full` | Relayé si tout le lot est permis (3.3) |
| `getAccessToken` | `full` | Refusé sans `permissions.jeton` ; `readOnly` forcé (3.4) |
| `GristView` : `fetchSelectedTable`, `fetchSelectedRecord`, `allowSelectBy`, `setSelectedRows`, `setCursorPos` | `read table` | Relayé ; `includeColumns` autre que `shown` demande `full`, comme chez Grist |
| `WidgetAPI` : `getOptions`, `setOptions`, `clearOptions`, `setOption`, `getOption` | `none` | Tranche de l'app (7.2) |
| `CustomSectionAPI` : `configure` | `none` | Absorbé (voir plus bas) |
| `CustomSectionAPI` : `mappings` | `none` | Rend `null` en v0 |
| `CommandAPI` : `run` | selon la commande | Refusé en v0 : aucune des quatre apps ne s'en sert |
| Toute autre interface ou méthode | | `GFS_INCONNU` |

**Les événements de Grist vers l'app** sont reconstruits champ par champ :

| Événement (`mtype` 4) | Champs transmis |
|---|---|
| ligne courante (`onRecord`) et table (`onRecords`) | `tableId`, `rowId`, `dataChange`, `mappingsChange` ; niveau minimal `read table` |
| réglages (`onOptions`) | `options` : la tranche de l'app, ou `null` ; `settings` : `accessLevel` de l'**app** et `linking` tel que Grist le dit pour la section (transmis à chaque changement du lien, 4.2 point 3) ; `fromReady` |
| thème | `theme` et `fromReady`, tels que Grist les envoie : le script d'API de l'app applique les variables de thème de lui-même, comme aujourd'hui |

**`configure`** (envoyé par `grist.ready()` de l'app) n'est jamais relayé. Le courtier répond sans erreur et :
- compare `requiredAccess` au manifeste : une demande plus haute que `permissions.acces` est ignorée (GFS a déjà demandé
  `full` pour lui) ;
- retient `hasCustomOptions` pour l'app : c'est lui qui décide de l'effet de `editOptions` (ci-dessous) ;
- ignore `columns` et `allowSelectBy` en v0 (aucune app ne s'en sert) ; `mappings` rend alors `null`.

**`themeInitialized`**, envoyé par l'app après son premier thème, est absorbé : GFS a fait le sien.

**`print`** : Grist appelle `print` sur GFS. Le script d'API de GFS en a enregistré un qui imprime la page de GFS ; GFS le
remplace (`unregisterFunc`, puis `registerFunc`) par un qui appelle `print` sur l'app active et, sans app active (l'explorateur
est au premier plan), imprime sa propre page. [D] Le relais attend l'app 10 secondes au plus. Mesuré à l'étape 2 : « Print widget »
de Grist arrive à l'app active et GFS n'imprime pas ; sans app, GFS imprime sa page ; une app sans fonction `print` ne répond
pas, et au bout de 10 secondes la page de GFS s'imprime, l'app dedans.

**`editOptions`** : GFS déclare `onEditOptions` à Grist. L'appel est transmis à l'app active si elle a déclaré
`hasCustomOptions` ; sinon GFS ouvre sa propre fenêtre d'installation [D].

### 4.4 Les messages propres à GFS

Voir la section 5. Ils portent la clé `gfs` et jamais de `mtype` : le script d'API de Grist, dans GFS comme dans l'app, les
ignore (mesuré dans `grain-rpc` 0.1.7 : `_dispatch` n'agit que sur les `mtype` connus). Aucun champ d'un message `gfs` ne porte
un nom que le script d'API lit (`tableId`, `rowId`, `settings`, `theme`, `options`).

### 4.5 La table de travail : une table, et au besoin sa ligne, choisies dans GFS

Décidée par le porteur le 21/10 (« Oui, le construire dans GFS »), après la mesure du même jour (faits vérifiés, 1 ; labo,
`run-travail.mjs`). Sans elle, la section de GFS décide de la table et de la ligne de chaque app (4.2, 4.3) : il faut un GFS par
table, réglé dans le panneau de Grist.

1. [T] **Le geste.** Le bouton « Table de travail » de la barre de GFS (5.2, point 7) ouvre une fenêtre du widget : la liste des
   tables, avec recherche. Un clic sur une table la choisit, et c'est l'essentiel (le porteur, 21/10 : « la core feature c'est la
   table ») ; sa ligne est alors celle d'une section qui s'ouvre : la première du tableau, ou la ligne d'ajout (`new`) d'une table
   vide. Le bouton « Ligne » d'une table (ou la flèche droite) mène, pour qui le veut, à la liste de ses lignes, avec recherche.
   Choisir de nouveau la même table, sans ligne, ne change rien. Le premier article, « La table de la page », rend la main à la
   section : c'est l'état de départ, celui d'avant 4.5 ; sa ligne se complète ou se choisit (point 7). La liste des tables ne montre ni les tables internes de Grist
   (`_grist_*`), ni celles de GFS (`GFS_*`), ni celles des apps (leur préfixe, 2.3, le préfixe sans son « _ » final, et les
   tables de leurs fichiers, 2.4). Une table que l'app ouverte ne peut pas lire (3.2) est grisée, avec la raison.
2. [T] **Ce que l'app reçoit.** Tant qu'une table de travail est choisie, le courtier présente à l'app la table et la ligne
   choisies comme celles de sa section : le message de table et de ligne (4.3) porte leur `tableId` et leur `rowId`, au `ready`
   comme ensuite ; ceux de Grist pour la section ne passent plus. `fetchSelectedTable` et `fetchSelectedRecord` sont rendus
   depuis la table choisie, lue par GFS (`fetchTable`), sous la forme de la vue de Grist (faits vérifiés, 1) : colonnes visibles
   (sans `manualSort` ni colonnes d'aide), Référence par sa colonne affichée (`expandRefs`, vrai par défaut), nombre d'une colonne
   Date, DateTime ou Référence encodé, lignes dans l'ordre du tableau (`manualSort`). Sans section, il n'y a ni filtre ni tri de
   la personne : toutes les lignes. `setCursorPos` d'une ligne de la table choisie change la ligne de travail ;
   `setSelectedRows` ne fait rien. L'app n'a rien à changer : elle lit sa table par `getSelectedTableId`, `onRecord` et
   `onRecords`, que le script d'API tire de ces messages et de ces appels.
3. [T] **Une autre table, l'app est rouverte.** Changer de table (ou revenir à celle de la page) ferme l'app active et la rouvre :
   une app peut lire sa table une seule fois, au démarrage (Automation+). Changer de ligne dans la même table envoie un message
   de ligne, sans rouvrir.
4. [D] **Relire pour voir les changements.** Grist ne prévient pas GFS des changements d'une autre table que celle de sa section
   (5.5, point 1). Tant qu'une app est ouverte sur une table de travail, GFS relit la table choisie et envoie un message de table
   (`dataChange`) quand elle a changé : toutes les **2 s** jusqu'à 5 000 lignes, toutes les **5 s** jusqu'à 20 000, toutes les
   **10 s** au-delà ; à l'arrêt quand la page est cachée. Mesuré le 21/10 (labo, sans réseau) : une relecture coûte 11 à 14 ms
   pour 1 000 lignes, 38 ms pour 5 000, 135 à 166 ms pour 20 000 ; à 20 000 lignes relues toutes les 1,5 s, la page de Grist
   accroche à chaque relecture (0,19 s au plus). Deux lectures demandées en même temps n'en font qu'une.
5. [T] **Ce que le courtier refuse.** Une table que l'app ne peut pas lire (3.2) n'est jamais présentée : la fenêtre la grise, et
   une app ouverte ensuite qui ne peut pas la lire suit la page, et GFS le dit.
6. [D] **Ce qui est retenu.** Rien, dans le document comme dans le navigateur : la table de travail vaut pour le cadre de GFS
   ouvert, et se perd quand Grist le recharge (changement de page, d'accès). La plus prudente des réponses, en attendant
   l'usage.
7. [T] **La table de la page, sa ligne.** Décidé par le porteur le 03/11 (« j'aimerais que GFS prenne la main là-dessus » : le widget
   n'est pas relié par « Select by », et Publipostage+, ouverte en Lecture sur « La table de la page », n'avait aucune ligne). La
   table reste celle de la section, la ligne reste celle de Grist, avec deux compléments. (a) Quand Grist ne dit **aucune ligne**
   (le curseur de la section n'en a plus : filtre qui les écarte toutes, ou ligne d'ajout `new`) et que la section **n'est pas
   reliée** (`settings.linking.asTarget`, faits vérifiés 1 : une chaîne quand elle l'est ; sans cette information, elle est tenue
   pour non reliée), GFS donne **la première ligne du tableau** (lue par `fetchTable`, dans l'ordre du tableau, redonnée si elle a
   été retirée) : le message de table et le message de ligne que reçoit l'app la portent, au `ready` comme ensuite. Une table vide
   n'en donne aucune : la ligne d'ajout reste à Grist. Une section reliée n'a jamais d'autre ligne que celle de Grist. (b) Le bouton
   « Ligne » du premier article choisit une ligne de la table de la page : l'app la reçoit tout de suite (sans être rouverte, sauf
   si une autre table de travail était choisie), au `ready` comme à chaque message de table (un changement de données), jusqu'à ce
   que **Grist dise une autre ligne** (un message de ligne ou de table qui porte un autre numéro que le dernier qu'il a dit : la sienne
   passe toujours avant), que la personne revienne à la page ou choisisse une autre table de travail, ou que Grist recharge GFS (point 6). La
   barre le dit : bouton enfoncé, info-bulle « celle de la page (Table), ligne … ». Mesuré dans un vrai Grist (labo,
   `run-page-ligne.mjs`, faits vérifiés 1) : un filtre enregistré qui écarte toutes les lignes laissait Publipostage+ sur « Reliez ce
   widget » ; elle reçoit la première ligne, la ligne choisie résiste à un changement de données, `setCursorPos` dans la section la
   remplace.
8. [T] **Le lien « Select by », posé par GFS.** Décidé par le porteur le 10/11 (« je choisis la table, celle de la page par défaut, et ça fonctionne » ; carte « Quand GFS
   relie-t-il le widget à ta grille ? », option « Automatique, avec un mot dans la barre »). Grist ne dit à un widget que la ligne de **sa propre section**, ou de celle à
   laquelle il est relié (faits vérifiés 1) : sans lien, « La table de la page » reste sur la première ligne, quelle que soit la ligne que la personne clique dans la grille.
   GFS écrit donc **lui-même** le lien de sa section vers la grille de la même table (`js/broker/view-link.js` : un `UpdateRecord` sur `_grist_Views_section`, `linkSrcSectionRef`, avec
   `linkSrcColRef` et `linkTargetColRef` à 0, ce que fait le panneau de droite de Grist ; mesuré le 21/10 puis le 10/11), **une seule fois par section**, à l'ouverture, sans geste,
   quand : (a) GFS a le niveau `full` et le document s'écrit ; (b) la page décide de la table (aucune autre table de travail choisie) ; (c) la section n'est pas reliée
   (`settings.linking.asTarget`, point 7) ; (d) la marque `gfs.grille` est absente des réglages de la vue ; (e) GFS reconnaît sa section (`js/broker/view-options.js`, 7.3 point 4) ;
   (f) la page n'a **qu'une** grille, fiche ou liste de fiches de la même table (une fiche déjà liée à la grille suit son curseur et ne compte pas) ; (g) Grist confirme le lien
   dans les réglages de la section (`asTarget` devient une chaîne) : sinon l'écriture est défaite. **Plusieurs candidates** : GFS le dit (`link.several`) et n'écrit aucun lien.
   La marque `gfs.grille` (`lie` ou `plusieurs` ; une clé de GFS, 7.1 point 3) garde que c'est fait ou dit : **une personne qui retire le lien dans Grist ne le voit jamais
   revenir**. GFS dit son geste une fois (`link.done`, phrase qui disparaît seule). Le choix d'une ligne à la main (point 7, b) reste, et la ligne que Grist dit passe toujours
   devant. `?grille=0` dans l'adresse du widget coupe la fonction (les passes du labo qui mesurent une section non reliée). Un document sans droit d'écrire la structure : Grist
   refuse, GFS n'insiste pas, rien ne change. Mesuré dans un vrai Grist (faits vérifiés 77, `labo/run-lien-grille.mjs`).
9. [M] **À mesurer sur un Grist en ligne** : le coût d'une relecture par le réseau, et un repère léger « le document a changé »
   (l'historique du document par l'API REST) qui éviterait de relire une table qui n'a pas changé. De même pour le lien du point 8 : la version de Grist du porteur.

---

## 5. Les messages propres à GFS

### 5.1 L'enveloppe

```json
{ "gfs": 0, "type": "appel",     "id": 7, "nom": "ouvrir", "args": { } }
{ "gfs": 0, "type": "reponse",   "id": 7, "data": { } }
{ "gfs": 0, "type": "erreur",    "id": 7, "code": "GFS_REFUSE", "message": "…" }
{ "gfs": 0, "type": "evenement", "nom": "extensions", "data": { } }
```

Les noms de la v0 :

| Nom | Sens | Corps (`args` ou `data`) | Réponse |
|---|---|---|---|
| `contexte` | app → GFS | aucun | le contexte (5.2) |
| `stockage.ecrire` | app → GFS | `{ cle, valeur }` (5.3) | aucune sans `id` ; avec un `id`, `{ retenu }` (5.3, point 3) |
| `barre.masquer` | app → GFS | `{ masquee }`, vrai ou faux (5.2, point 7) | aucune sans `id` ; avec un `id`, `{ masquee }`, l'état qui vaut (5.2, point 7) |
| `lecteur.afficher` | app → GFS | `{ id, fournisseur, video, debut?, rect, zone }` (5.2, point 11) | aucune ; un refus se lit en console |
| `lecteur.deplacer` | app → GFS | `{ id, rect, zone }` (5.2, point 11) | aucune ; un refus se lit en console |
| `lecteur.masquer` | app → GFS | `{ id, masque }`, vrai ou faux (5.2, point 11) | aucune ; un refus se lit en console |
| `lecteur.fermer` | app → GFS | `{ id }` (5.2, point 11) | aucune ; un refus se lit en console |
| `securite` | app → GFS | 5.4, point 14 : `{ quoi: 'relais', kit }` ou `{ quoi: 'bloque', directive, cible, source, disposition, fois }` | aucune |
| `ouvrir` | app → GFS, puis GFS → app active | 5.4 | 5.4 |
| `choisir` | app → GFS | 5.4 | 5.4 |
| `ranger` | app → GFS | 5.4 | 5.4 |
| `joindre` | app → GFS | 5.4, point 12 | 5.4, point 12 |
| `inserer` | app → GFS, puis GFS → app qui fournit | 5.4 | 5.4 |
| `installer` | app → GFS | 5.4 | 5.4 |
| `fermer` | GFS → app active | 5.4 | 5.4 |
| `rester` | GFS → app active | 5.4, point 3 | 5.4, point 3 |
| `extensions` (événement) | GFS → app | `{ extensions: [ … ], bibliotheques: { … } }` (5.2) | aucune |
| `langue` (événement) | GFS → app | `{ langue }` (5.2, point 6) | aucune |
| `barre` (événement) | GFS → app | `{ barre }` : `{ bord, epaisseur, zone }` ou `null` (5.2, point 7) | aucune |
| `ambiance` (événement) | GFS → app | `{ ambiance }` : le message d'ambiance, ou `null` (5.2, point 10) | aucune |
| `correcteurs` (événement) | GFS → app | `{ correcteurs }` : `{ coupes }`, vrai quand la personne a coupé LanguageTool et les correcteurs du navigateur dans les apps (5.2, point 13) | aucune |
| `reglages` (événement) | GFS → app | `{ enregistres }` : vrai quand le réglage que l'app vient d'écrire est dans la vue, faux quand il reste un brouillon ; dit aussi d'avance, à la demande de `contexte`, ce que deviendront ses réglages (7.3, point 5) | aucune |

1. [D] `gfs` est le numéro de contrat de l'émetteur (pour l'app, celui de son manifeste). Un message sans `gfs` entier, ou d'un
   numéro que le destinataire ne connaît pas, est ignoré.
2. [D] `id` est un entier propre à l'émetteur, à partir de 1 ; la réponse ou l'erreur le reprend. Un appel sans `id` n'attend
   pas de réponse (comme un appel sans `reqId` chez `grain-rpc`).
3. [D] Un appel de `nom` inconnu reçoit `GFS_INCONNU` ; un événement inconnu est ignoré. Les erreurs de 3.6 valent ici aussi.
4. [D] Délais : l'app attend `contexte` 5 secondes au plus ; les appels qui attendent une personne (`ouvrir`, `choisir`,
   `ranger`, `joindre`, `installer`, `inserer`) n'ont pas de délai ; `stockage.ecrire`, `barre.masquer` et les quatre appels `lecteur.*` n'attendent pas de réponse pour continuer.
5. [T] Le courtier attribue chaque message à une app par la fenêtre qui l'a envoyé (1.2), jamais par un champ du message.

### 5.2 Le contexte

L'app ne déduit ni sa page, ni l'instance, ni le document de `document.referrer` ni de sa propre adresse : elle le demande au
kit, qui le lit dans Grist quand l'app est seule et auprès du courtier dans GFS (cahier 5.6). L'app le demande par
l'appel `contexte` dès son démarrage ; GFS rend :

| Champ | Contenu | Dans GFS | Quand l'app est seule |
|---|---|---|---|
| `contrat` | numéro de contrat de GFS | 0 | absent |
| `hote` | `{ nom, version }` de GFS | oui | `null` |
| `instance` | adresse de l'instance de Grist (origine) | calculée par le code du kit (la correction `fixBaseUrl` de Publipostage+), une fois, par GFS | calculée par le kit |
| `document` | identifiant du document (`getDocName`) | oui | lu dans Grist |
| `page` | numéro de la page, ou `null` | au mieux, d'après le référent de GFS : **`null` sur une instance ordinaire**, le référent d'un cadre d'une autre origine ne porte que l'origine de Grist (faits vérifiés, 18) | au mieux |
| `section` | numéro de la section, ou `null` | `null` : Grist ne le dit pas au widget, et GFS ne l'écrit pas au démarrage (la retrouver peut demander une marque dans le document, 7.3, point 4) ; **l'app la demande par l'appel `section`** (5.4, point 15) | au mieux |
| `adresseWidget` | adresse du widget dans Grist, sans requête | celle de GFS | celle de l'app |
| `langue` | `fr` ou `en` | le choix de la personne dans GFS, sinon la langue de Grist (point 6) | le choix de l'app, sinon l'adresse |
| `culture`, `fuseau`, `devise` | paramètres `culture`, `timeZone`, `currency` de l'adresse | ceux de GFS | ceux de l'adresse |
| `lectureSeule` | `readonly` de l'adresse | celui de GFS | celui de l'adresse |
| `acces` | niveau de **cette app** (3.1) | oui | celui de Grist |
| `extensions` | identifiants des extensions actives de l'app | liste de la section | `[]` |
| `bibliotheques` | source de chaque bibliothèque que les extensions actives exigent : `{ "<id>": { src, integrite, forme } }` (2.6) ; `forme` vaut toujours `script` ou `module` | oui | `{}` |
| `secours` | la copie de GFS de ce que l'app charge par un CDN : `{ "<id>": { version, src, integrite, forme } }` (point 14) | oui, relue à chaque appel ; additif (un GFS d'avant n'en parle pas) | `{}` |
| `ouverture` | pourquoi et sur quoi l'app s'ouvre, ou `null` (5.4) | oui | `null` |
| `stockage` | copie de l'espace de cette app, `{ clé: valeur }` (5.3) | oui, relue à chaque appel | contenu du navigateur |
| `barre` | la barre de GFS qui recouvre le cadre de l'app, `{ bord, epaisseur, zone }`, ou `null` quand rien ne le recouvre (point 7) | oui, mesurée à chaque appel | `null` |
| `lecteurs` | les sites dont GFS pose le lecteur de vidéo pour cette app, `["youtube", "vimeo"]` (point 11) | seulement pour une app qui déclare `lecteurs` (3.4, point 7), `[]` pour toute autre ; relue à chaque appel | `[]` |
| `ambiance` | l'ambiance et la couleur que la personne a choisies pour GFS et ses apps, ou `null` quand rien n'est choisi (point 10) | oui, relue à chaque appel | `null` |
| `correcteurs` | `{ coupes }` : vrai quand la personne a coupé les correcteurs du navigateur (LanguageTool) dans les apps par le bouton de la barre (point 13) | oui, relue à chaque appel | `{ coupes: false }` |
| `role` | ce que GFS sait de la personne, `{ proprietaire, responsableDe }` (point 8) | oui, à chaque appel ; la preuve se garde pour la vie de la page, 1,5 s d'attente au plus | `{ proprietaire: null, responsableDe: [] }` |
| `liensPublics` | **pas encore rendu** (décidé le 06/11, 11.7, point 11) : `{ connu, tables }`, les tables qu'un lien public remplit ; `connu` faux (ni propriétaire prouvé, ni lecture possible) = l'app attend un geste sur toute ligne reçue | oui, une fois codé | `{ connu: false, tables: [] }` |
| `identite` | l'adresse e-mail de la personne, `{ email }`, ou `null` (point 9) | seulement pour une app qui déclare `identite` (3.4, point 6), `null` pour toute autre ; relue à chaque appel | `null` (l'app garde sa propre sonde, 11.6, point 5) |

1. [T] Les six paramètres de l'adresse (1.3) et le contexte disent la même chose : l'adresse existe pour le code des apps
   qui la lit déjà, le contexte pour le kit. Une seule différence dans le temps : la langue de l'adresse est celle du cadre
   quand il a été créé, et le contexte dit la langue qui vaut maintenant (point 6).
2. [D] Sept événements en cours de vie. `extensions` (`{ "extensions": [ … ], "bibliotheques": { … }, "natives": { … }, "secours": { … } }`), quand la personne
   active ou désactive une extension dans GFS, ou change le mode d'une bibliothèque native (point 12) : l'app charge alors l'extension au premier usage, comme ses moteurs d'export.
   `langue` (`{ "langue": "fr" | "en" }`), quand la personne change la langue de GFS (point 6). `barre` (`{ "barre": { … } | null }`),
   quand la barre de GFS change de bord, de taille, ou disparaît et revient (point 7). `identite` (`{ "identite": { "email": … } | null }`),
   quand GFS apprend l'adresse de la personne pendant que l'app qui la déclare est ouverte (point 9). `ambiance` (`{ "ambiance": { … } | null }`),
   quand la personne change l'ambiance ou la couleur de GFS (point 10). `correcteurs` (`{ "correcteurs": { "coupes": true | false } }`), quand la personne coupe ou rallume les correcteurs du navigateur par le bouton de la barre, ou le montre ou le cache (point 13). `reglages` (`{ "enregistres": true | false }`), après chaque écriture
   d'un réglage de l'app : vrai si GFS l'a écrit dans la vue (rien à enregistrer dans Grist), faux s'il est resté un brouillon ; et **d'avance**, une fois
   par demande de `contexte`, pour une app qui déclare des clés `reglages` (7.3, point 5).
3. [D] `ouverture` : `null` quand l'app s'ouvre sans consigne (elle applique son propre ordre d'arrivée, cahier 6.2, point 4 : c'est
   le cas du bouton « Ouvrir » de la fenêtre « Apps et extensions » et de l'arrivée sur une vue qui porte ses réglages, 7.4, point 7) ;
   sinon `{ fichier, type, dossier, raison }` où `fichier` est `{ id, type }` (ou `null` pour « Nouveau »), `type` le type
   demandé quand `fichier` est `null`, `dossier` le dossier courant de l'explorateur (une indication), `raison` l'un de
   `explorateur`, `nouveau`, `lien`, `importer`, `importer-en-coulisse`, `lire`, `modele`, `personne`, `reservation`, `rechargement`. **`rechargement`** (10/12, retour de Publipostage+ : « le cadre que tu rouvres retrouve son document ») : quand la personne change la table de travail (4.5, point 3), GFS ferme puis refait le cadre de l'app ; une app qui déclare `ouverture.rechargement` (2.2) reçoit `{ fichier: null, type: null, dossier: '', raison: 'rechargement' }` à la place de ce que GFS avait gardé : elle sait quel document elle avait à l'écran, GFS non, et c'est à elle de le rouvrir (elle peut en garder l'identifiant dans son stockage, 5.1). Une app qui ne le déclare pas reçoit ce qu'elle recevait avant (le fichier du premier clic, ou rien). Avec `reservation`, l'ouverture porte de plus `reservation: { lieu: { nom, table, ligne }, debut, fin }` : la salle et le créneau que « Réserver » pose dans l'app (5.4, point 22 ; `fichier` et `type` valent `null`, `dossier` est vide ; `debut` et `fin` en secondes UTC) ; elle part une seule fois, une réouverture de l'app ne la reprend pas. Avec `importer-en-coulisse`, l'ouverture porte la même `importation` que `importer` (5.4, point 1, « en coulisse »). Avec `personne`, l'ouverture porte de plus `personne: { nom, email, titre, telephone, annuaire }` : la personne que l'annuaire pose dans l'app (5.4, point 16 ; `fichier` et `type` valent `null`, `dossier` est vide) ; elle part une seule fois, une réouverture de l'app ne la reprend pas. Avec `modele`, l'ouverture porte de plus `modele: { id }` : l'identifiant d'une entrée du catalogue de l'app (5.4, point 13 ; le `fichier` de l'ouverture reste `null`, `type` est celui du modèle). Avec `importer`, l'ouverture porte de plus `importation: { valeur, fichier }` :
   `valeur` est celle d'un format de `actions.importer` (2.7, point 4) et `fichier` l'objet `File` que la personne a choisi dans le
   sélecteur de GFS (le `fichier` de l'ouverture reste `null`, `type` est celui du format) ; le sous-cadre le lit comme tout fichier
   choisi (`name`, `size`, `type`, `text()`, `arrayBuffer()`), GFS ne le lit ni ne le garde (5.4, point 1). Avec `lire`, l'ouverture porte
   `lecture: { id, fichier }` : `id` est l'identifiant du fichier chez GFS (`Identifiant` de `GFS_Fichiers`, 6.6 : il ne change ni au
   renommage ni au remplacement, c'est la clé où l'app peut accrocher ce qu'elle garde, des commentaires par exemple), `fichier`
   l'objet `File` des octets, que GFS a téléchargés lui-même ; le `fichier` de l'ouverture reste `null` et `type` est celui du fichier
   lu (5.4, point 8). L'app affiche elle-même
   la raison dans son coin d'état (« par la ligne… », « depuis l'explorateur »). **GFS ne la rend qu'une fois**, au premier `contexte` de l'app qu'il vient d'activer : un cadre rechargé sur
   place (Publipostage+ le fait au changement de langue, de caractère de déclenchement et au premier contact) redemande son
   contexte et reçoit `null`, donc reprend son ordre d'arrivée habituel, au lieu de refaire un « Nouveau » déjà fait (le modèle
   vierge enregistré reviendrait vierge) ou de rouvrir le fichier du dernier clic. Une app déjà ouverte n'a pas de seconde
   `ouverture` : elle reçoit l'appel `ouvrir` (5.4, point 1). [M] **Mesuré le 19/10** dans un vrai Grist, avec la sonde O et
   avec Publipostage+ (`71287c4`) : le cadre rechargé retrouve l'ordre habituel, et les deux essais échouent sur l'ancien
   comportement (l'ouverture rendue à chaque `contexte`). Une app peut garder elle-même le modèle ouvert à travers un
   rechargement qu'elle déclenche : Publipostage+ (`dc00b9d`) laisse l'identifiant du modèle dans le fragment de l'adresse de
   son cadre (`#pp-open=<id>`, que GFS ne touche pas, sans aucun stockage), l'efface au démarrage et rouvre ce modèle avant
   tout le reste, `ouverture` comprise. [M] **Mesuré le 20/10** avec cette app : Réglages, Déclencheur, « Recharger
   maintenant » la rouvre sur le modèle où la personne était (non sur le ★), GFS ne dit rien, l'adresse du cadre redevient
   celle que GFS a donnée (`access`, `gfs`) et rien n'est écrit dans le document ; l'essai échoue avec l'app à `71287c4`. À
   `dc00b9d`, le choix de langue de l'app restait refusé dans GFS (le cadre n'a pas de stockage : la case revenait sur la
   langue de la page, sans rechargement) ; depuis `f6d3fd0` il est grisé et la langue est celle de GFS (point 6).
   **Après un rechargement de la page de Grist (27/11, cahier 6.2, point 6 ; faits vérifiés 188)**, GFS rouvre le fichier que la personne avait ouvert :
   c'est une **ouverture comme un double-clic**, de raison `explorateur` (aucune raison de plus, le contrat ne change pas), rendue une fois au premier
   `contexte` de l'app à froid, ou par l'appel `ouvrir` d'une app déjà là. GFS ne la lance qu'après avoir lu la liste des fichiers de la personne et y
   avoir trouvé le fichier : une app lancée à froid sur un numéro absent ou que les règles cachent ouvre une page blanche (« Nouveau modèle », mesuré le
   26/11), jamais rouvert à l'aveugle. L'app n'a rien à faire de plus ; elle applique, à cette ouverture, ce qu'elle applique à toute ouverture (le mode
   Lecture ou Édition de la vue pour Publipostage+, faits vérifiés 186).
   **Une app ouverte sans fichier que GFS connaisse (23/12, retour du porteur : « Calendar+ semble monopoliser les écrans de retour » ; faits vérifiés 353)** : la fenêtre des apps, un
   « Nouveau » pas encore écrit, l'arrivée par la vue. Le souvenir de l'onglet dit alors `lieu: 'app'` **et le nom de l'app** (`app`) ; au rechargement la même app se rouvre, sans fichier
   (`ouverture` `null`, elle applique son ordre d'arrivée), l'explorateur caché, après l'adresse de la personne comme à l'arrivée par la vue. Avant, le souvenir ne disait pas laquelle :
   la reprise n'avait rien à rouvrir et l'arrivée par les réglages de la vue ouvrait l'app qu'ils désignent, donc **toujours Calendrier+ une fois réglée** (elle écrit `cal_table` et
   `cal_mapping` dans la vue, 7.3) quelle que soit l'app quittée. Un souvenir d'avant le 23/12 (sans `app`), une app retirée ou qui ne s'ouvre pas : rien à rouvrir, l'arrivée est celle d'avant.
   Un onglet neuf, lui, suit toujours les réglages de la vue (7.4, point 7). Aucune app n'a rien à changer. **Pas fait, exprès** : un fichier supprimé ou grisé dit sa phrase puis laisse
   l'arrivée par la vue ouvrir l'app des réglages (voir 6.2 point 6 du cahier) : à décider avec le porteur.
   **Dans un onglet du navigateur ouvert par un clic molette, un Ctrl+clic dans le volet de gauche ou Ctrl+Entrée (04/12, demande du porteur ; 6.4, point 18 ; faits vérifiés 249)**, c'est la
   même ouverture, de la même raison `explorateur` : le contrat ne change pas, l'app ne sait pas qu'elle a été ouverte dans un autre onglet.
4. [D] `bibliotheques` : GFS cherche dans son catalogue (2.6, point 6) les bibliothèques qu'exigent les extensions actives de
   l'app et donne, pour chacune, l'adresse du mode choisi (CDN ou vendorisé) et son empreinte. L'extension charge la
   bibliothèque par cette adresse, avec l'empreinte (`integrity`) et `crossorigin="anonymous"`, au premier usage, et ne charge
   rien d'autre qui ne soit dans son dossier, dans la liste de son app ou dans ce champ. Le message vient de GFS seul
   (`event.source`, 1.2), et l'adresse vient du catalogue de GFS, jamais d'une app.
   Une bibliothèque de forme `script` (Plotly) se charge par `<script src>` et pose son nom global ; une de forme `module`
   (le fichier assemblé, 2.6, point 8) par `<script type="module" src>`, puis l'extension lit `globalThis.GfsPaquets[id]`
   (2.6, point 9). Aucune des deux par `import()` : une empreinte ne se pose pas sur un import dynamique (faits vérifiés, 9).
   Sans CDN (2.6, point 11), `src` est celui de la copie de GFS. `forme` est un ajout du 16/10 : une app qui ne lit que `src` et
   `integrite` (Plotly, consignes 005 et 007) n'a rien à changer.
5. [T] **Ce que la CSP de l'app doit autoriser** (mesuré à l'étape 2 avec six CSP d'app ; cahier, question 11 tranchée le
   14/10 : CDN d'abord). En mode copie, rien : `'self'` suffit. En mode CDN, l'adresse exacte que donne le catalogue (ou son
   empreinte), et rien d'autre. Une CSP qui n'en dit rien (`script-src 'self'`), ou qui ferme les connexions quand l'extension
   charge le texte avant de l'exécuter, refuse le CDN ; une fausse empreinte est toujours refusée.
   [D] Quand le chargement échoue (CSP, réseau, empreinte), l'extension reste grisée avec la raison, jamais muette.
   Pour un fichier de forme `module`, mesuré le 16/10 dans un cadre isolé (origine nulle, `sandbox` de GFS) sous
   `script-src 'self'` : une bonne empreinte charge le fichier, une mauvaise le refuse et rien n'est posé (faits vérifiés, 9).
6. [D] `langue` : **un seul choix de langue par personne, pour GFS et pour toutes ses apps** (décision du porteur, 20/10).
   La ligne « Langue » du menu « Réglages » de l'explorateur (le dernier bouton de la ligne du titre, à icône seule ; décision du
   porteur, 04/11) offre « Comme Grist » (par défaut : le paramètre `language` de Grist, sinon la
   langue du navigateur), « Français » et « English ». Le choix est retenu dans le `localStorage` de GFS (clé `gfs.langue`),
   jamais dans le document ni dans une table, et toutes les sections de GFS d'une même page le suivent (événement `storage`
   du navigateur) ; un navigateur qui refuse de le retenir n'empêche rien : le choix vaut pour la page, et GFS le dit.
   `contexte.langue` vaut `fr` ou `en` et fait foi à chaque appel `contexte` ; le paramètre `language` de l'adresse du cadre
   n'en est que la valeur à sa création. Quand la langue qui vaut change, GFS envoie à l'app ouverte l'événement `langue`,
   une seule fois, sans toucher à son cadre : choisir la langue que Grist donne déjà ne change pas la langue, donc n'envoie
   rien. L'app décide comment suivre : se retraduire, ou se recharger après sa question d'enregistrement s'il y a des
   modifications en attente (point 3) ; une app qui n'écoute pas l'événement garde sa langue jusqu'à son prochain démarrage.
   Dans GFS, l'app n'offre plus de choix de langue à elle : le sien est grisé avec la raison, jamais masqué. `culture` reste
   celle de Grist (celle du document) ; seules les dates de GFS lui-même suivent la langue choisie. [M] **Mesuré le 20/10**
   dans un vrai Grist, à 700 × 400, à la vraie souris et au vrai clavier, en clair et en sombre, en français et en anglais
   (`prototype/labo/run-langue.mjs`, 37 vérifications par combinaison) avec la sonde L, qui fait ce que fera l'app : la
   langue de l'adresse et du contexte au départ ; l'événement à chaque changement qui compte, une seule fois ; rien quand le
   choix redit la langue de Grist ; son cadre jamais rechargé ; une app ouverte après le choix la reçoit dès son départ ;
   deux sections de GFS dans la page se suivent, la fenêtre « Apps et extensions » ouverte comprise ; un navigateur qui
   refuse d'écrire laisse le choix valable pour la page et le dit dans la langue choisie.
   [M] **Mesuré le 20/10 avec Publipostage+ à `f6d3fd0`** (consigne 019 ; `prototype/labo/run-langue-publipostage.mjs`, 25
   vérifications en français clair et en anglais sombre ; avec l'app à `dc00b9d`, qui ne lit pas la langue, l'essai s'arrête
   dès le départ) : l'app démarre dans la langue de GFS, grise ses deux cases de langue avec la phrase qui dit où choisir ;
   quand GFS change la sienne, l'app se recharge d'elle-même dans l'autre langue et rouvre le même modèle (non le ★), sans que
   GFS touche à son cadre (l'adresse garde la langue de sa création) et sans rien écrire dans le document ; après un F5 du
   cadre, elle repart dans la langue de son adresse puis rattrape celle de GFS ; quand des modifications attendent, elle pose
   d'abord sa question « Enregistrer / Abandonner / Annuler » (« Annuler » garde la langue d'avant, « Abandonner » ne garde pas
   ce qui a été tapé, « Enregistrer » enregistre avant de recharger) ; une langue redite ne pose aucune question. **À connaître** :
   l'explorateur ouvert cache le cadre de l'app et le rend inerte, donc cette question est posée derrière lui et ne se voit
   qu'en le fermant (elle y attend, rien n'est perdu). **Non mesuré** : deux onglets de Grist (même mécanisme du navigateur que
   deux sections, non joué), Firefox, Safari.
7. [D] `barre` : **la barre de GFS recouvre un petit morceau du cadre de l'app, et l'app laisse libre la place qu'elle y prend**
   (décision du porteur, 21/10 : la barre se place à gauche, en haut, à droite ou en bas, à la guise de la personne ; les apps
   adaptent leur interface aux quatre emplacements sans recouvrement ; l'emprise reste minimale, donc pas de bande en plus, mais
   un recouvrement de l'espace que les apps laissent vide). Elle porte cinq boutons à icône seule (« Fichiers », « Fichiers ouverts »,
   6.4 point 14, depuis le 11/11, « Apps et extensions », « Table de travail », 4.5, depuis le 21/10 au soir, et « Position de la barre »), de 34 × 154 px au bord
   gauche ou droit et de 154 × 34 px en haut ou en bas (**34 × 184 avec le sixième bouton, « LanguageTool », que la personne ajoute par le réglage du même nom, point 13**, entre « Table de travail » et « Position de la barre » ; 34 × 124 avec quatre boutons, jusqu'au 11/11 ; 34 × 94 avec les trois premiers), à 4 px du bord et centrée sur lui ; elle remplace les deux boutons que GFS posait au coin bas droit. **Le 04/12, deux flèches « Précédent » et « Suivant » prennent la tête de la barre** (6.4, point 19) : **34 × 274 px avec les neuf boutons du labo** (les deux flèches, « Fichiers », « Fichiers ouverts », « Apps et extensions », « Table de travail », « Annuaire », « Guide » et « Position de la barre » ; 304 px avec « LanguageTool » ; 346 px en accessibilité renforcée, où les cibles font 36 px), zone `{ "y": 59, "hauteur": 282 }` à 700 × 400 ; l'app ne change rien, elle lit la zone qu'on lui donne. **Le 23/12 la barre prend les modules de la barre de l'explorateur, dans le même ordre** (6.4, point 43) : dix boutons, **34 × 304 px** (334 avec « LanguageTool » ; 42 × 384 en accessibilité renforcée), zone `{ "y": 44, "hauteur": 312 }` à 700 × 400 ; « Position de la barre » n'est plus un bouton mais une ligne du menu « Réglages », que le dernier bouton de la barre ouvre ; **sur un bord trop court pour tous ses boutons la barre prend une deuxième rangée** au lieu de sortir du cadre (64 px d'épaisseur au lieu de 34, zone de 72) : là encore l'app lit la zone qu'on lui donne. Le cadre de l'app reste plein :
   rien ne le réduit. `contexte.barre` dit ce qui est recouvert :
   `{ "bord": "gauche", "epaisseur": 42, "zone": { "x": 0, "y": 119, "largeur": 42, "hauteur": 162 } }` (l'exemple d'un cadre de
   700 × 400 avec la barre à gauche ; la taille de la barre peut changer, l'app lit toujours la zone qu'on lui donne : elle a grandi de 30 px le 11/11 avec le 5e bouton,
   sans qu'aucune app ait rien à changer). `bord` vaut `gauche`, `haut`, `droite` ou `bas` ; `zone` est le rectangle à laisser libre,
   en pixels du cadre de l'app (origine en haut à gauche) : la barre et 4 px tout autour, bornés par le cadre ; `epaisseur` est la
   largeur de la zone (bords gauche et droit) ou sa hauteur (haut et bas), la profondeur dont l'app écarte ce qu'elle pose à ce
   bord. Hors de la zone, le cadre est à l'app, coins compris. L'app ne suppose aucun bord : les menus, bulles, fenêtres et bandes
   qu'elle pose près d'un bord s'écartent de la zone, quel que soit le bord (cahier 6.3).
   `barre` vaut `null` quand rien ne recouvre le cadre : l'explorateur est ouvert (le cadre de l'app est caché derrière lui),
   l'app a demandé à ne pas avoir la barre (plus bas), ou GFS ne l'affiche pas ; une app seule n'a pas de barre non plus. L'app la
   lit dans chaque `contexte`, et l'événement `barre` (`{ "barre": { … } | null }`) lui dit chaque changement, une seule fois :
   la personne choisit un autre bord (ou une autre section de GFS dans la page le change), le cadre change de taille (la barre est
   centrée sur son bord, la zone bouge avec elle), l'explorateur s'ouvre ou se ferme, l'app masque la barre ou la rend. L'app
   s'adapte sans recharger son cadre.
   `barre.masquer` (`{ "masquee": true | false }`) : l'app demande à ne pas avoir la barre (le diaporama plein cadre de
   Publipostage+), puis la rend ; avec un `id`, la réponse est `{ masquee }`, l'état qui vaut. **La demande ne vaut que pendant
   que l'app est montrée** : elle tombe quand l'explorateur s'ouvre ou quand l'app se ferme, et tout `contexte` remet la barre (un
   cadre qui se recharge repart avec elle). Une app qui masque la barre offre elle-même la sortie (la touche Échap), puisque la
   barre n'est plus là pour ouvrir l'explorateur. Un argument qui n'est pas vrai ou faux reçoit `GFS_REFUSE` et, comme pour
   `stockage.ecrire`, GFS le dit en console (avertissement : l'app, le code, la raison).
   Le bord est un choix de la personne : GFS le garde dans son `localStorage` (clé `gfs.barre`, `gauche` tant que rien n'est
   retenu), jamais dans le document ni dans une table, et n'écrit rien sans un geste de sa part ; toutes les sections de GFS d'une
   même page le suivent (événement `storage`) ; un navigateur qui refuse de le retenir n'empêche rien : le choix vaut pour la
   page et GFS le dit (même mécanisme que la langue, point 6).
   [M] **Mesuré le 21/10** dans un vrai Grist, à 700 × 400, à la vraie souris et au vrai clavier, en français clair et en anglais
   sombre (`prototype/labo/run-barre.mjs`, 82 vérifications par combinaison, aucune en échec) avec la sonde R
   (`labo/sondes/r-barre/`), qui fait ce que fera Publipostage+ : aux quatre bords la barre mesure 34 × 94 px (94 × 34 en haut et
   en bas), à 4 px du bord et centrée ; la zone que reçoit l'app (dans `contexte` et dans l'événement, un seul événement par
   changement) est exactement la barre mesurée dans la page, 4 px autour : `{ x: 0, y: 149, largeur: 42, hauteur: 102 }` à gauche,
   `{ x: 658, … }` à droite, `{ x: 299, y: 0, largeur: 102, hauteur: 42 }` en haut (trois boutons ; avec le quatrième, 4.5, le même essai
   mesure 34 × 124 px et `{ x: 0, y: 134, largeur: 42, hauteur: 132 }` à gauche, le 21/10 au soir) ; le menu de position s'ouvre à côté de la
   barre sans la recouvrir (à droite, au-dessous, à gauche ou au-dessus d'elle selon le bord) et se manie au clavier (Entrée,
   flèches, Échap, le focus revient au bouton) ; les coins et les trois autres milieux de côté de l'app restent cliquables à la
   vraie souris, à travers le cadre de GFS, pas le milieu du côté de la barre ; un cadre de 560 × 300 déplace la zone avec la barre
   et l'app le sait ; `barre.masquer` va et vient (la réponse dit l'état, l'app reçoit `null`, un argument hors règle reçoit
   `GFS_REFUSE` avec ou sans `id` et l'avertissement se lit en console) ; l'explorateur efface la barre, l'app l'apprend, et une
   demande de masquer faite pendant ce temps ne tient pas ; un cadre rechargé repart avec la barre ; le bord choisi tient au
   rechargement de GFS, une valeur inconnue du navigateur est ignorée, une autre section de GFS qui change la clé est suivie sans
   rechargement ; un navigateur qui refuse d'écrire donne la phrase d'avertissement (au-dessus de la barre quand elle est en bas)
   et le choix vaut pour la page ; GFS n'écrit rien sans un geste, et le document ne reçoit aucune écriture. [M] **Avec
   Publipostage+ à `fcca7b4`** (`prototype/labo/run-diapositives.mjs`, 51 vérifications, aucune en échec) : le bouton ▶
   « Présenter », recouvert par les deux anciens boutons de GFS dans les passes précédentes, se clique maintenant à la vraie
   souris ; la barre, à gauche par défaut, recouvre le début de la bande des diapositives, ce que l'app écarte (consigne 025).
   **Non mesuré** : un second onglet de Grist (même mécanisme du navigateur que deux sections), Firefox, Safari, l'adaptation de
   Publipostage+ elle-même (elle n'a pas encore le code).
8. `role` (22/10, permissions, 11.6 point 4) : `{ "proprietaire": true | false | null, "responsableDe": [ "<clé d'espace>", … ] }`.
   [T] **Codé et mesuré le 04/11** (faits vérifiés, 40). `proprietaire` vaut `true` ou `false` quand GFS l'a prouvé et `null` sinon, ce
   qui est le cas de départ. **La preuve** : `GET /webhooks` de l'API REST, avec le jeton du widget qui peut écrire (`getAccessToken({ readOnly: false })`),
   par le cadre d'envoi de GFS (6.6) ; Grist le rend aux propriétaires seuls : **200** pour un propriétaire, **403 « No owner access »** pour un
   éditeur et pour un lecteur, avec ou sans règle dans le document (Grist 1.7.19). GFS ne lit que le code de la réponse, jamais le corps (la liste des
   webhooks du document). Tout autre cas (pas de jeton, pas de réponse, un 404 d'une autre version de Grist, un 403 qui ne parle pas des propriétaires)
   donne `null`. Ce que GFS **ne prend pas** pour une preuve : la lecture des tables de règles (un éditeur les lit tant qu'aucune règle ne lui refuse la
   lecture d'une table) et la liste des utilisateurs du document (le jeton du widget n'ouvre ni `/access` ni le document : 403 pour tous, propriétaire compris).
   Une preuve sûre se garde pour la vie de la page (une règle posée la recharge) ; un `null` se redemande au bout de 30 secondes.
   [D] `responsableDe` liste les clés des espaces dont l'adresse de la personne est dans `Responsables` de `GFS_Espaces` (11.3) ;
   **vide** sans adresse résolue, sans espace, ou pour une app seule, donc toujours tant que les espaces ne sont pas construits (étape 7). L'app s'en sert pour **griser, jamais pour décider** : elle ne
   grise que si `proprietaire` est `false`, et c'est Grist qui accepte ou refuse. Le champ est relu à chaque appel `contexte`,
sans événement : seule une règle posée recharge la page (11.5, point 3), et qui voit quoi est une donnée.
9. [T] `identite` (03/11, choix du porteur « Aux apps qui le déclarent ») : `{ "email": "<adresse>" }`, ou `null`. **Qui la reçoit** :
   seule l'app dont le manifeste déclare `permissions.identite` (3.4, point 6). Pour toute autre, le champ est là et vaut `null`, et
   l'événement n'est jamais envoyé : elle ne peut pas distinguer « pas déclarée » de « GFS ne connaît pas la personne ». **D'où
   elle vient** : de la lecture que GFS fait déjà pour son rangement, la ligne-sonde (6.4, point 9) ; GFS ne lit rien de plus et ne
   crée aucune table pour cela. Elle vaut donc `null` tant que GFS ne l'a pas : la table `GFS_Rangement` n'existe pas encore (elle
   naît d'un geste de la personne, avec son accord, 6.4), le document est en lecture seule, ou Grist ne donne pas d'adresse de
   personne (les cas de 6.4, point 9 : l'anonyme de Grist, une valeur vide, une erreur, une valeur qui n'a pas la forme
   `nom@domaine`). **Comment elle arrive** : dans chaque `contexte` ; quand GFS l'apprend ensuite (la table naît pendant que l'app
   est ouverte), par l'événement `identite`, **une seule fois**, à l'app active qui la déclare et qui a déjà son contexte. Une
   valeur déjà donnée n'est jamais renvoyée ; un cadre qui se recharge redemande son contexte et la retrouve. L'adresse est celle
   de Grist, à la lettre près (casse comprise) ; l'app qui s'en sert comme clé la compare en minuscules (11.1, point 7). GFS ne la
   met dans l'adresse d'aucun cadre et n'en garde rien dans le navigateur (6.4, point 9). **Ce que l'app en fait** : elle montre
   (« Mes tâches »), filtre ou grise pour la raison qu'elle a déclarée, et ne décide jamais d'un droit : seul Grist refuse (11.1).
   Elle vit sans quand le champ vaut `null` : son repli est son propre mécanisme, ou demander à la personne qui elle est et le
   retenir dans son espace de stockage (5.3). Seule, l'app n'a pas cette valeur : le kit la rend `null` hors de GFS. Dans le kit :
   `GfsLink.identity()` et `GfsLink.onIdentity(rappel)` (version 0.4.0, `a793837`). [M] **Mesuré le 03/11** dans un vrai Grist
   (`prototype/labo/run-personne.mjs`, 34 vérifications, aucune en échec, en français clair, anglais clair, français sombre et
   anglais sombre, à 700 × 400 et à la vraie souris) avec trois sondes (`labo/sondes/v-personne/`) : V déclare l'identité, W non,
   X est écrite avec le vrai client du kit. Sans la table, V reçoit `null` et aucun événement ; l'étoile d'un fichier fait naître
   la table et V reçoit UN événement avec l'adresse de Grist (casse gardée), sans autre écriture de GFS que la table, la sonde, son
   retrait et la ligne de la personne, et un geste de plus ne le répète pas ; à la réouverture le contexte porte l'adresse (la
   sonde seule est écrite, l'adresse n'est dans l'adresse d'aucun cadre) ; W reçoit `null` dans tous les cas, sans événement ; X
   lit l'adresse par `GfsLink.identity()` et son abonné est rappelé une fois ; une autre personne reçoit la sienne, jamais celle
   de la précédente ; l'anonyme de Grist, une personne sans adresse et un document en lecture seule donnent `null`. Même limite
   que 6.4, point 9 : grist-static n'a pas de compte, le labo donne la personne au moteur de données.
   **22/12 : le nom** (choix du porteur, carte « Donner votre nom aux apps qui le demandent », « Oui, le nom »). Le champ devient `{ "email": "<adresse>", "nom": "<nom>" }` ; `nom` est **facultatif** : absent quand
   Grist n'en donne pas, jamais vide. Il part **avec l'adresse, aux mêmes apps** (celles qui déclarent `identite`), jamais seul, et il suit la même route : GFS le lit par la ligne-sonde, dont la colonne `Name`
   (formule déclenchée `user.Name`, 6.4 point 9) se remplit comme `Address` ; aucune autre lecture, rien ne s'écrit de plus que la sonde (retirée aussitôt). Sans chevrons, 120 signes au plus (la limite du kit,
   `GfsLink.identity()` 0.51.0, qui l'accepte déjà) ; une app dont le kit est plus ancien n'en voit que l'adresse. Une colonne `Name` absente d'un document d'avant est ajoutée au passage de la sonde ; si elle ne
   peut pas l'être, l'adresse est lue quand même et le nom reste absent. [M] Mesuré dans un vrai Grist (`labo/run-personne.mjs`, `user.Name`) : l'événement, le contexte et `GfsLink.identity()` portent
   `{ email, nom }` pour Ana, puis ceux de Ben pour Ben ; l'anonyme de Grist reste `null`. **Limite** : le nom est celui que Grist connaît du compte, pas celui d'une fiche de l'annuaire.

10. [D] `ambiance` : **un seul choix d'ambiance et de couleur par personne, pour GFS et pour toutes ses apps** (décision du porteur,
   02/11 et 03/11). La ligne « Thème… » du menu « Réglages » de l'explorateur ouvre une fenêtre : cinq ambiances (Grist Factory, celle d'origine, bleu et
   gris ; Pop ; Papier ; Brut ; **Comme Grist**, qui remplace Enseigne depuis le 01/12 : Enseigne avait remplacé Néon le 04/11), chacune avec sa propre direction artistique (couleurs, arrondis, traits, ombres, polices,
   fond, filet), et, au choix, **la couleur de la personne**, qui remplace celle de l'ambiance sans toucher à sa forme (le sélecteur
   de couleur des documents de Publipostage+, passé au kit en 0.5.0 : la palette sous le bouton « Choisir ma couleur », « Personnalisé… »
   pour la fenêtre du carré, de la teinte et du code, « Celle de l'ambiance » pour rendre la couleur à l'ambiance ; si le kit de GFS ne se
   charge pas, « La mienne » est grisée avec sa raison, jamais cachée ; avec « Comme Grist », dont les couleurs sont celles de l'instance, elle l'est aussi, et la couleur choisie plus tôt est gardée pour les autres ambiances). Le clair et le sombre restent ceux de Grist (le message `theme`, 4.2) : une ambiance a ses deux modes. Le choix est
   gardé **dans le document, avec les autres choix de la personne** (décidé par le porteur le 14/12, « tout défini dans le kit : thème individuel, défaut de
   l'admin, changeable ») : l'espace `gfs` de sa ligne de `GFS_Filing` (`App = gfs-choix`, `File = gfs`, le même mécanisme que les choix des apps, 5.3), clés
   `theme` (l'identifiant de l'ambiance), `couleur` (`#rrggbb`, ou `aucune` : « celle de l'ambiance » écrit exprès pour passer devant celle du document) et
   `acces` (`renforcee`). **Trois couches, de la plus proche à la plus lointaine : le choix de la personne, le thème du document, l'aspect d'origine.** Le
   thème du document (`{ ambiance, couleur }`) est une ligne réservée de `GFS_Filing` (`User = @document`, `App = gfs`, `File = theme`, Value en JSON) que tout
   le monde lit et que **seul un propriétaire** pose ou retire (règles d'accès de « Partagé », 11.4 point 2 ; la fenêtre « Thème du document », ouverte par la
   fenêtre « Thème », grise les gestes de qui ne l'est pas, avec la raison) ; une personne qui n'a rien choisi le suit, celle qui a choisi garde le sien et peut
   « Prendre celui du document » (son choix s'efface) ; qui pose le thème du document le suit à son tour. **L'accessibilité renforcée reste à chacun** : elle n'est
   jamais dans le thème du document. Les apps ne changent pas : elles reçoivent le même message `ambiance`, quelle que soit la couche, et ne gardent aucun choix de
   thème à elles. Sans table, seul un propriétaire est interrogé pour la créer (5.3) ; un document en lecture seule, une personne dont GFS ne connaît pas l'adresse,
   un refus de Grist : le choix vaut pour la page, et GFS le dit (la fenêtre « Thème »). Aucune ligne n'est écrite sans un geste de la fenêtre « Thème » ; le
   démarrage lit (au plus 4 s) avant de montrer la page, pour qu'elle ne change pas d'aspect sous les yeux. Les choix que le navigateur gardait avant (`gfs.theme`,
   `gfs.couleur`, `gfs.acces`) ne sont plus lus ; une ancienne ambiance retirée (`neon`, `enseigne`) lue dans le document se lit comme Grist Factory.
   `contexte.ambiance` et l'événement `ambiance` (`{ "ambiance": { … } | null }`) portent le même message. Il vaut **`null` quand
   rien n'est choisi** (Grist Factory sans couleur) : l'app garde alors ses propres couleurs, celles de la charte, et retire celles
   qu'elle avait posées. Sinon :
   ```json
   { "id": "pop", "couleur": "#6d4fd6", "ajustee": false,
     "clair":  { "--bg": "#f0ecff", "--surface": "#ffffff", "…": "…" },
     "sombre": { "--bg": "#1c1830", "…": "…" },
     "forme":  { "--radius-md": "14px", "--shadow-panel": "0 1px 2px color-mix(…)", "…": "…" } }
   ```
   `id` : `defaut`, `pop`, `papier`, `brut` ou `grist`, et `renforcee` quand l'accessibilité renforcée est allumée (voir plus bas : l'ambiance choisie dessous ne s'y lit plus) ; `couleur` : la couleur libre (`#rrggbb`), ou `null` ; `ajustee` : la couleur
   libre a dû être éclaircie ou assombrie pour que le texte reste lisible ; `clair` et `sombre` : **dix-neuf jetons de couleur
   chacun**, tous des `#rrggbb` en minuscules, les quinze de la charte (`--bg`, `--surface`, `--surface-sunken`, `--border`,
   `--border-strong`, `--text`, `--text-muted`, `--accent`, `--accent-hover`, `--accent-solid`, `--accent-solid-hover`, `--on-accent`,
   `--accent-ink`, `--accent-soft`, `--accent-soft-border`) et quatre de décor (`--accent-2`, `--accent-3`, `--accent-end`, le bout du
   dégradé du bouton plein, et `--hard`, l'ombre dure) ; `forme` : les jetons de forme que l'ambiance redit (arrondis `--radius-*`,
   traits `--bw`, `--divider*`, `--bar-w`, ombres `--shadow-*`, polices `--font-*`, `--fw-head`, `--fs-head`, `--tt-*`, `--ls-*`,
   fonds `--ex-bg`, `--main-bg`, `--wash`, `--wash-size`, `--stripe*`, `--avatar-*`, bouton plein `--fill*`), des textes de CSS écrits **en
   termes des jetons de couleur** (`var(--accent)`, `color-mix(…)`), si bien qu'une seule forme sert au clair comme au sombre ; ceux
   qu'une ambiance ne redit pas n'y sont pas : l'app garde alors sa valeur d'origine. Les couleurs d'état (`--danger*`, `--good*`, `--warn*`) ne
   changent jamais d'une ambiance à l'autre. Les couleurs de type (`--t-*`) sont celles de l'explorateur de GFS : elles suivent l'ambiance sur la page de GFS (décision du porteur, 04/11 ;
   table `js/theme/ambiance-types.js`, posée par le CSSOM avec l'ambiance), mais **elles ne sont pas dans le message** : une app n'en reçoit aucune et garde celles de la charte (cahier 6.5).
   **Le contraste est tenu par GFS** : pour chaque ambiance et pour toute couleur libre, les textes (`--text`, `--text-muted`,
   `--accent-ink`, `--on-accent` sur son bouton) gardent **4,5:1 au moins** sur les fonds où l'app les pose, en clair comme en sombre,
   et le bouton plein se distingue de sa carte ; GFS éclaircit ou assombrit la couleur libre pour y arriver (`ajustee`) et la fenêtre
   le dit. L'app n'a donc rien à recalculer.
   **« Comme Grist »** (`id` `grist`, décision du porteur, 01/12, « utiliser les variables CSS natives de Grist… pour que le thème se fonde dans une instance parfaitement » ; faits vérifiés 217 et 218) est la seule ambiance dont les valeurs ne sont pas écrites par GFS mais **lues chez Grist** :
   le script d'API de Grist pose dans la page de GFS une feuille `<style id="grist-theme">` (ses variables `--grist-theme-*`) et les attributs `data-grist-theme` et `data-grist-appearance` ; la politique de GFS (`style-src 'self'`) refuse d'appliquer la feuille, mais GFS en **lit le texte** (`js/theme/grist-sheet.js`) et n'en exécute ni n'en charge rien.
   Il en tire les dix-neuf jetons de couleur de chaque mode (fond de la page, carte, traits, texte, vert de Grist, avertissement, information, ombre), la **police de l'interface** et l'**arrondi des boutons** de l'instance, et le message est celui de toute ambiance : **une app n'a rien à lire chez Grist** (Automation+ non plus, dont la politique lui refuse la feuille). Chaque valeur lue est vérifiée (une couleur `#rrggbb` ou `rgb()` ;
   un arrondi en px ; une liste de noms de polices sans guillemet ni point-virgule, 400 caractères au plus), sinon c'est celle des thèmes standard de Grist (GristLight, GristDark). Grist ne donne que son thème du moment : l'autre mode prend les valeurs standard. La page suit Grist **en direct** (le thème ou le mode de Grist change : le message `ambiance` repart, une fois, sans recharger le cadre de l'app).
   Les couleurs de Grist ne tiennent pas toutes le contraste (son vert `primary` donne 2,7:1 sous un texte blanc) : GFS n'écrit que celles qui le tiennent (le bouton plein est la couleur du bouton principal de l'instance, `control-primary-bg`, quand elle tient 4,5:1 sous le texte du bouton, sinon sa variante `primary-dim` : un thème bleu garde son bleu, le vert de Grist prend son vert foncé ; `primary-emphasis` en sombre, un texte discret mélangé) et ne déplace une valeur, par la clarté seulement, que si elle ne le tient pas ; `ajustee` le dit alors. `couleur` est toujours `null` (les couleurs sont celles de l'instance ; la couleur libre est grisée). Les 4,5:1 comme les 7:1 de l'accessibilité renforcée sont tenus.
   Rien de protégé n'est repris : ni logo, ni icône, ni fichier de police de Grist (la police est la liste de noms de polices du système que Grist donne) ; le code de Grist (grist-core, Apache 2.0, Grist Labs Inc.) est cité dans l'en-tête de `js/theme/ambiance-grist.js` (fait 218).
   **L'accessibilité renforcée** (décision du porteur, 04/11, « un réglage à part » ; premier temps) est un interrupteur de la fenêtre « Thème », combinable avec toute ambiance et avec la couleur libre : elle ne
   change ni les jetons ni le message, seulement leurs valeurs. Quand elle est allumée, le message a l'`id` **`renforcee`** (jamais l'ambiance choisie dessous : une règle écrite pour une ambiance, par GFS ou par une app, ne s'y accroche pas), `ajustee` dit, comme plus haut,
   si une couleur a dû bouger pour y arriver et `couleur` est la couleur libre ou `null`. Les mêmes dix-neuf jetons de couleur y tiennent **7:1 au moins** pour tout texte (WCAG 1.4.6) sur les mêmes fonds (`--text`, `--text-muted`, `--accent-ink`, `--on-accent` sur son bouton),
   et **3:1 au moins** pour le trait de chaque commande (champ, bouton, case, vignette : `--border-strong` sur `--surface`, `--bg` et `--surface-sunken`, le bouton plein contre sa carte, WCAG 1.4.11), pour chaque ambiance et toute couleur libre. La `forme` est celle du
   mode renforcé : arrondis courts, `--bw` à 2 px, `--bar-w` à 6 px, `--divider-w` à 2 px, ni ombre, ni trame, ni filet (`--shadow-*`, `--wash`, `--stripe` à `none`), ni capitales ni lettres espacées (`--tt-head` à `none`, `--ls-head` et `--ls-label` à `normal`), le bouton plein uni
   (`--fill` : `var(--accent-solid)`, `--fill-line` : `var(--border-strong)`), et rien d'autre que les jetons de forme du kit (aucune clé nouvelle : le kit 0.6.0 pose le message tel quel). **Ce que fait GFS pour ses propres états**, que l'app peut faire de même : le texte
   d'erreur, d'avertissement, de « bon » et de type, dont les couleurs fixes ne sont pas dans les dix-neuf jetons, prend la couleur du texte (`--text`), et la couleur reste à l'icône ; le mot dit toujours l'état ou le type. « Revenir à Grist Factory » laisse l'accessibilité
   allumée (un besoin, pas un goût). **Le second temps** (feu vert du porteur, 10/11 ; `css/acces.css`) est l'interface de GFS seule : le message ne change pas et **aucun jeton ne s'ajoute** (`--fs-min` et `--target` sont à GFS, pas des jetons de forme). Texte : plancher de 14 px (`--fs-min`, 0 d'origine ; toute taille de GFS sous 14 px s'écrit
   `max(Npx, var(--fs-min))`, gardé par `test/acces.test.mjs`). Cibles : 36 px (une case de 22 px compte avec son nom, qui fait 36 px). Anneau de focus : contour de 3 px de la couleur du texte, 2 px de la page entre lui et la commande, dessiné dedans dans une zone qui défile.
   Aucun mouvement : ni transition, ni animation, ni défilement doux. Barre de la ligne choisie : une bordure de `--bar-w` (6 px), transparente d'avance. Barre de GFS au-dessus d'une app : 36 px par bouton, soit 42 × 156 px au lieu de 34 × 124 ; `contexte.barre.zone` dit la barre mesurée et 4 px autour
   (le cadre de GFS relit la barre quand sa taille change, pas seulement celle du cadre). **Le contraste forcé du système** (`forced-colors: active`) et **« réduire les animations »** (`prefers-reduced-motion: reduce`) valent pour toute ambiance, interrupteur allumé ou non. **Les apps** n'ont rien à faire (aucun jeton, aucune consigne) et GFS ne touche
   pas à leur interface ; ce que le système force (le contraste forcé) s'applique de lui-même à chacune, dans son propre cadre.
   **Ce que fait l'app** : le kit en fait la pose (kit 0.6.0) : l'app qui a le lien du kit appelle `Ambiance.start()` (`js/ambiance.js` du kit) une fois à son démarrage ; celle qui
   garde son propre lien appelle `createAmbiance({ link, isDark })` (`js/ambiance-pose.js`, qui ne connaît aucun lien : deux liens dans un même cadre se prendraient les réponses) ;
   aucune n'écrit la sienne. Ce qui suit est ce que le kit fait pour elle (et ce qu'une app sans le kit devrait refaire : elle prend le kit, guide des apps 1.2, points 1 et 4, et règle 15).
   Elle lit `contexte.ambiance` à son démarrage et l'événement `ambiance` ensuite, sans recharger son cadre. Elle
   pose les jetons **par le CSSOM** (`document.documentElement.style.setProperty`, jamais un attribut `style` ni une feuille de style écrits
   à partir du message : sa politique de sécurité du contenu les refuse), ceux du mode qu'elle affiche (`clair` ou `sombre`, d'après le message `theme` de
   Grist, 4.2), et **ne pose que les jetons qu'elle connaît** (sa liste, celle du kit), après avoir vérifié que chaque nom est de la forme
   `--[a-z0-9-]+` et chaque couleur un `#rrggbb` ; une valeur de forme qui contient `;`, `{`, `}`, `url(` ou `@import` est ignorée. Elle retire tout ce
   qu'elle avait posé quand elle reçoit `null` (ou une autre ambiance), au lieu de laisser des restes. Une app qui ne lit pas un jeton de
   forme **garde sa forme et prend les couleurs** : rien ne casse, et l'ambiance d'une app peut être plus sobre que celle de GFS. L'ambiance
   ne vaut que pour ce que l'app affiche à la personne : **jamais pour ce qu'elle produit** (un e-mail, un document, un PDF, un
   formulaire public), qui garde la charte de l'app ou du modèle (comme le thème sombre, cahier 3.4).
   GFS envoie l'événement **une seule fois par geste** (un geste qui change l'ambiance et la couleur à la fois n'en envoie qu'un), rien
   quand le choix redit ce qui vaut déjà ; un changement de mode (clair, sombre) n'en envoie aucun, puisque le message porte les deux.
   Le nom est `ambiance` et non `theme` pour ne pas se confondre avec le message `theme` de Grist, que GFS relaie tel quel.
   Une app seule n'a pas d'ambiance de GFS : `null`, elle garde ses couleurs (ou son propre choix de couleur, s'il en est).
   [M] **Mesuré le 03/11** (avec Néon, remplacé par Enseigne le 04/11 : les mesures qui le nomment sont celles de l'ancienne ambiance, refaites pour Enseigne dans le dernier paragraphe de ce point) dans un vrai Grist, à la vraie souris et au vrai clavier, en français et en anglais, en clair et en sombre :
   `run-theme.mjs` et la sonde M (une app minimale qui fait ce que feront les apps avec leur consigne) passent leurs 86 vérifications
   (38 pour les ambiances, 42 pour la couleur libre et 6 pour un kit introuvable, plus bas) dans chacune des quatre combinaisons à 700 × 400, et dans une cinquième à 420 de large. Sans choix, la page ne porte aucun jeton de GFS
   (le seul réglage en ligne est le `color-scheme` que le script d'API de Grist pose lui-même, faits vérifiés 17) et garde son aspect
   d'origine ; chaque choix se pose tout de suite sur la page (de 36 à 47 jetons selon l'ambiance : dix-neuf de couleur, le reste de forme), se retient dans les deux
   clés, repart dans la même ambiance au rechargement, et « Revenir à Grist Factory » les retire toutes. La fenêtre tient dans le panneau
   (349 à 358 de haut, sans défilement) dans les cinq ambiances ; le clavier y entre sur la vignette choisie, les flèches choisissent,
   Tab la traverse sans s'arrêter sur chaque vignette, Échap rend le clavier au bouton « Réglages ». Chaque texte de l'explorateur et de la
   fenêtre garde 4,5:1 au moins, mesuré sur les couleurs affichées (fonds superposés mélangés, arrêts pleins d'un dégradé compris), dans les cinq ambiances. L'app ouverte reçoit
   l'ambiance dans son `contexte` (dix-neuf jetons par mode et la forme), puis un seul événement `ambiance` par geste, `null` au
   retour à l'origine, rien quand le choix redit ce qui vaut déjà, et son cadre n'est jamais reconstruit. Un navigateur qui refuse
   le stockage garde le choix pour la page, et la fenêtre le dit.
   [M] **Mesuré le 03/11, la couleur libre** (même essai, mêmes combinaisons, sélecteur de couleur du kit 0.5.0, `4d7f556`, chargé à la
   première ouverture de la fenêtre « Thème » depuis `prototype/kit/`) : « Choisir ma couleur » ouvre la palette (50 pastilles, 419 × 171 à
   700 × 400) au-dessus du bouton, dans le panneau, sans défilement, sans cacher son bouton ; une pastille pose la couleur tout de suite (les
   dix-neuf jetons de couleur de chaque mode et rien d'autre : la `forme` de Grist Factory est vide), la retient (clé `couleur` de la ligne de la personne, en minuscules,
   absente au retrait) et la fait suivre à l'app ouverte par **un seul** événement `ambiance` (`couleur` : la couleur choisie, `null` à son
   retrait avec l'ambiance d'origine). Les flèches, Début et Fin (sans bouclage), Tab (qui sort de la palette en la refermant), Entrée, Échap
   (qui ne ferme que la palette, ou que la fenêtre « Couleur personnalisée », jamais celle du dessous), le clic ailleurs et le clic sur le voile
   se comportent comme ceux d'un menu. « Personnalisé… » ouvre « Couleur personnalisée » (480 × 290, sans défilement) par-dessus la fenêtre
   « Thème », qui devient inerte ; Tab y tourne sans en sortir ; un code faux marque le champ et grise « Appliquer » ; « Annuler » et Échap
   n'appliquent rien ; Entrée dans le code applique. « Celle de l'ambiance » rend la couleur, « La mienne » reprend la dernière couleur à soi
   de la fenêtre ouverte (faute de l'avoir, elle ouvre la palette ; refermée sans choix, la fenêtre redit la vérité). Une couleur qui ne tient pas
   le contraste est éclaircie ou assombrie (`ajustee`) et la fenêtre le dit ; sans stockage, la couleur vaut pour la page seulement. Chaque texte
   de la palette et de la fenêtre garde 4,5:1 au moins. Un kit qui ne se charge pas (le sous-module n'est pas servi) grise « La mienne » et son
   bouton, dit la raison dans la fenêtre et une seule fois dans la console, et les ambiances marchent : le navigateur garde l'échec d'un `import()`
   jusqu'au rechargement de la page, la fenêtre le dit (« Recharge la page pour réessayer ») et, rechargée, la palette s'ouvre.
   [M] **Mesuré le 03/11, une app écrite avec le kit** (`run-ambiance-kit.mjs` et la sonde N, `labo/sondes/n-ambiance-kit/` : une app qui démarre `Ambiance.start()` du
   kit 0.6.0 (`8afa569`), dont la feuille lit les jetons de la charte et de forme ; sous la politique d'une app hébergée, `default-src 'none'; script-src 'self'; style-src 'self';
   base-uri 'none'; form-action 'none'`, dans le cadre isolé de GFS ; 18 vérifications dans chacune des quatre combinaisons à 700 × 400, aucune en échec). Sans choix, le kit
   n'a rien posé (seule reste la propriété de page que l'app s'est donnée) et `ready` s'est réglé sans repeindre. Pop arrive par un seul événement ; le kit pose les dix-neuf jetons
   de couleur du mode de l'app et les 28 de forme (48 propriétés avec celle de l'app), et les valeurs calculées de la page sont celles du message (l'accent, la carte, le bouton plein,
   l'arrondi, la police du titre). Le mode de l'app change (la préférence du système) : les jetons suivent sans événement de GFS, la forme reste, rien de plus n'est posé. Chaque texte
   de l'app (sept mesurés : le titre, les textes, le lien, les deux boutons) garde 4,5:1 au moins dans les quatre ambiances, en clair et en sombre. Une pastille de la palette du kit
   change l'accent de l'app par un seul événement, avec la forme de Pop ; « Revenir à Grist Factory » : l'app reçoit `null`, le kit retire tout ce qu'il avait posé et rien d'autre, la
   page retrouve les couleurs de la charte ; une app ouverte après le choix (Néon) reçoit l'ambiance dans son contexte et la pose avant que `ready` se règle (46 propriétés). Le cadre de
   l'app n'est jamais reconstruit et elle ne voit aucun refus de la politique de sécurité du contenu (le CSSOM passe sous `style-src 'self'`). Deux pièges vus : un fond de page écrit
   `--main-bg` (le fond de la carte de GFS, `transparent` chez Néon) laisse un titre clair à 1,10:1 en sombre (le guide dit `--bg`), et le décor `--wash` sur un élément plus court que la
   page se répète à chaque hauteur de contenu (`min-height: 100vh`).
   [M] **Mesuré le 04/11, les vraies apps** (`run-ambiance-apps.mjs`, faits vérifiés 23 : Form+ à `0de37ac` et Automation+ à `bb8a8dd`, servies par GFS dans un vrai Grist, 700 × 400, huit passes en français et en anglais, en clair et en sombre).
   Dans chaque écran où passe une personne (quatre chez Automation+, sept chez Form+) et chacune des quatre ambiances, le kit pose les dix-neuf jetons de couleur du mode tels que GFS les calcule, le fond de la page est `--bg` et chaque texte garde
   4,5:1 au moins (32 mesures par passe chez Automation+, 56 chez Form+, aucune en échec) ; la couleur libre, « Revenir à Grist Factory » (l'app retrouve ses couleurs, dans le même cadre) et l'app ouverte après le choix passent. Une app qui attend
   l'ambiance avant de s'afficher (Automation+ : `html[data-gfs-pending]`, levé par `ready`, 2 s au plus) porte déjà Néon à son premier affichage ; une qui ne l'attend pas (Form+) se montre de 66 à 100 ms dans ses couleurs d'origine avant de les
   changer : un constat, pas un manquement (le guide dit d'appeler `Ambiance.start()` avant d'afficher, il ne dit pas de retenir l'affichage). L'en-tête d'un déclencheur et celui d'une action d'Automation+ restent distincts dans les quatre ambiances, en clair et en sombre (écart de couleur OKLab de 0,145 au plus bas, Papier en sombre ; l'app seule : 0,299 en sombre).
   [M] **Mesuré le 04/11, Enseigne et l'accessibilité renforcée** (faits vérifiés 37 : `run-theme.mjs` dans un vrai Grist, quatre passes à 700 × 400, 110 vérifications chacune, aucune en échec ; `test/interfaces-firefox.test.mjs` dans un vrai Firefox 159 ; `test/ambiance.test.mjs` et `test/theme.test.mjs`).
   **Enseigne** pose 50 jetons en ligne (dix-neuf de couleur, 31 de forme ; 66 avec les couleurs de type de GFS, qui ne vont pas aux apps), l'app ouverte la reçoit dans son contexte (31 jetons de forme), chaque texte y garde 4,5:1 (67 textes). **L'accessibilité renforcée** : l'interrupteur
   tient sur une ligne de 30 px dans la fenêtre « Thème », qui reste dans 700 × 400 sans défilement du corps (354 px de haut sur chacune des cinq ambiances) ; allumé, la page porte `data-ambiance="renforcee"` et 52 jetons (dix-neuf de couleur, 33 de forme), la clé `acces` de la ligne de la personne est écrite et rien d'autre ; chaque texte de
   l'explorateur et de la fenêtre y garde 7:1 au moins (4,5:1 pour un grand texte) et chaque commande un trait à 3:1 au moins, sur chacune des cinq ambiances (67 textes et 23 traits par ambiance). L'app ouverte reçoit un message d'`id` `renforcee` (dix-neuf jetons par mode, 33 de forme, sans couleur
   libre), un seul événement par geste ; éteint, elle reçoit l'ambiance choisie ; « Revenir à Grist Factory » défait l'ambiance et laisse l'accessibilité ; le cadre de l'app n'est jamais reconstruit. Le kit 0.6.0 prend le message tel quel (`normalizeAmbiance`). Le moteur le tient pour toute couleur libre :
   7,050:1 au plus bas pour le texte et 3,050:1 pour le trait, sur les cinq ambiances et 169 couleurs. **Non mesuré** : les vraies apps (Form+, Automation+, Publipostage+) en accessibilité renforcée ; le clavier sous le Firefox du porteur.
   [M] **Mesuré le 01/12, « Comme Grist »** (faits vérifiés 217 et 218 ; `run-theme.mjs` dans un vrai Grist (grist-static), quatre passes (français et anglais, clair et sombre) à 700 × 400, 123 vérifications chacune, aucune en échec ; `test/ambiance-grist.test.mjs`, dont des thèmes lus dans un vrai Grist). Dans ce Grist, la page de GFS prend **les valeurs que Grist dit** : fond, carte, traits, avertissement, information et ombre sont ceux de ses
   `--grist-theme-*`, la police de l'interface est sa liste (et la police calculée par le texte de la page est celle de Grist), l'arrondi des boutons est le sien (4 px) ; quand Grist passe du clair au sombre, GFS repose les couleurs du nouveau mode sans recharger la page ; chaque texte de la fenêtre et de l'explorateur y garde 4,5:1 et 7:1 avec l'accessibilité renforcée ; la fenêtre « Thème » reste dans 700 × 400 sans défilement (351 px de haut, 372 px avec l'accessibilité
   renforcée) ; l'app ouverte reçoit l'`id` `grist` (dix-neuf jetons par mode, douze de forme, `couleur` à `null`), un seul événement par changement ; « La mienne » et son bouton sont grisés, le titre du groupe dit « celle de votre Grist ». Une ligne de la personne à `theme: enseigne` ouvre sur l'aspect d'origine, sans erreur. **Non mesuré dans un vrai Grist** : un thème d'instance personnalisé (les essais unitaires l'éprouvent avec les trois thèmes lus dans un vrai Grist, GristLight, GristDark et le contraste élevé, et avec des thèmes inventés très mal contrastés) ; Firefox (le porteur le teste lui-même).

11. [T] `lecteur.afficher`, `lecteur.deplacer`, `lecteur.masquer`, `lecteur.fermer` : **GFS pose le lecteur d'une vidéo par-dessus le cadre de l'app** (demande de Slides+, 06/11 ;
   étude `docs/etude-lecteur-video.md` ; choix du porteur du 07/11, « Politique élargie » ; déclaration : 3.4, point 7). Le cadre isolé d'une app ne peut pas jouer une vidéo de
   YouTube ou de Vimeo (faits vérifiés 50) ; l'app dit donc à GFS **quoi** jouer et **où** se trouve sa vignette, GFS monte l'adresse et pose le cadre. Les quatre appels n'ont pas
   d'`id` d'appel (GFS ne répond rien) ; un refus (`GFS_REFUSE`) se lit en console (avertissement : l'app, l'appel, la raison). Chaque appel porte l'`id` de la lecture, un mot en
   minuscules (`^[a-z][a-z0-9_-]{0,63}$`) que l'app choisit.
   - `lecteur.afficher { id, fournisseur, video, debut?, rect, zone }` : `fournisseur` est l'un de ceux que l'app a déclarés ; `video` est **l'identifiant seul** de la vidéo
     (YouTube : 11 signes, lettres, chiffres, `_` et `-` ; Vimeo : les chiffres, avec au besoin `/<clé>` pour une vidéo non listée), **jamais une adresse** : GFS monte lui-même
     l'adresse (`https://www.youtube-nocookie.com/embed/<video>?rel=0&playsinline=1&autoplay=1[&start=<debut>]`, ou `https://player.vimeo.com/video/<numéro>[?h=<clé>]&autoplay=1[#t=<debut>s]`) ;
     `debut` est un nombre entier de secondes (0 à 360 000) ; `rect` est le rectangle de la vignette et `zone` celui où elle peut se voir (la part visible de son défilement), tous deux
     `{ x, y, largeur, hauteur }` en pixels du cadre de l'app (origine en haut à gauche), nombres finis, largeur et hauteur au moins 0. **Un seul lecteur à la fois** : un nouvel
     `afficher` remplace le précédent.
   - `lecteur.deplacer { id, rect, zone }` : la vignette a bougé (défilement, zoom, redimensionnement) ; `lecteur.masquer { id, masque }` : cache (`true`) ou remontre (`false`) le lecteur sans
     l'arrêter, quand la vignette sort de la vue ou qu'un menu de l'app la recouvre ; `lecteur.fermer { id }` : le retire. Un `id` qui n'est pas celui du lecteur de cette app ne
     change rien, sans refus : **une app ne touche qu'à son propre lecteur**.
   - **Où GFS le pose** : dans la page de GFS, dans le repère des cadres, à `rect` rogné à `zone` et au cadre de l'app (la partie qui se voit ; le cadre du fournisseur garde sa taille
     entière, décalé de la part coupée) ; rien à montrer, il est caché sans être arrêté. Il passe sous la barre, les fenêtres et les menus de GFS. Un cadre qui change de taille
     (le panneau) le déplace du même écart. **Il disparaît quand l'app est cachée** (l'explorateur s'ouvre) **ou fermée** : une vidéo ne joue pas derrière lui, et
     rien ne revient seul.
   - **Le cadre du fournisseur** : `sandbox="allow-scripts allow-same-origin allow-presentation allow-popups allow-popups-to-escape-sandbox"` (il garde l'origine de son site, dont il a
     besoin pour son stockage ; il ne peut ni naviguer GFS, ni ouvrir de fenêtre modale, ni envoyer de formulaire), `allow="autoplay; encrypted-media; picture-in-picture; fullscreen"`,
     `referrerpolicy="strict-origin-when-cross-origin"` (YouTube refuse un lecteur sans référent). Grist ne délègue à GFS que `clipboard-write` (faits vérifiés 50) : la liste d'`allow` ci-dessus
     est ce que GFS demande, pas ce qu'il obtient. Mesuré avec un faux lecteur, `autoplay`, `encrypted-media` et `fullscreen` sont **refusés** au cadre du lecteur : attendre que la vidéo démarre
     sans un second clic sur le ▶ du fournisseur, ou qu'elle passe en plein écran, serait promettre ce que personne ne peut tenir ; ce que les vrais sites font sans eux reste à mesurer (plus bas).
   - **Pas encore construit** : l'événement `lecteur { id, etat }` (`lecture`, `pause`, `fin`, `erreur`), qui demanderait au routeur une troisième classe de source (le cadre du fournisseur,
     ni app ni GFS) ; sans lui, l'app garde sa vignette ouverte à la fin de la vidéo et ne retombe pas sur l'onglet quand le fournisseur refuse (le lecteur affiche alors le message du site).
     L'app qui l'écoute (`GfsLink.onPlayerEvent`) ne reçoit simplement rien. `Escape` et le clic ailleurs sont à l'app : elle appelle `lecteur.fermer`.
   [M] **Mesuré le 07/11** (faits vérifiés 56) avec la vraie Publipostage+ à `987a338` dans un vrai Grist 1.7.19 (Chromium, 700 × 400, `prototype/labo/run-lecteur.mjs`, 36 vérifications, aucune en échec, en français clair et en
   anglais sombre), les pages de YouTube et de Vimeo étant remplacées par une page d'essai (`page.route` ; le cloud n'atteint pas ces sites) : `GfsLink.players()` rend `["youtube", "vimeo"]` ; `afficher` pose un cadre
   dont l'adresse et les attributs sont ceux ci-dessus, à l'endroit exact de la vignette dans la page (320 × 180 à 100, 80 du cadre de l'app) ; la politique de GFS le laisse passer (le navigateur demande la page
   aux deux sites) et refuse un troisième (témoin, Dailymotion) ; `deplacer` rogne la fenêtre à la zone (110 × 140 pour une vignette de 320 × 180 coupée en haut et à droite, le cadre du fournisseur décalé de
   −40 px) et la cache quand la zone ne touche pas la vignette ; `masquer` cache et remontre ; Vimeo remplace YouTube (un seul lecteur), avec la clé de la vidéo non listée ; une adresse à la place d'un identifiant,
   un site inconnu et un rectangle mal formé sont refusés, dits en console, sans rien changer ; à la vraie souris, le milieu de la vignette trouve le lecteur et le reste du cadre trouve l'app ; le panneau passé de 700 × 400
   à 760 × 440 déplace le lecteur avec le cadre de l'app ; le bouton « Fichiers » de la barre retire le lecteur, et l'app rouverte n'en retrouve aucun. **Le clavier dans le lecteur (mesuré le 07/11, section 8 de `run-lecteur.mjs`, 43 vérifications au total, aucune
   en échec)** : après un clic dans le lecteur, l'élément actif de la page de GFS est le cadre du fournisseur ; la touche Échap, tapée à la vraie touche, arrive à ce cadre
   et à lui seul : ni la page de GFS, ni l'app, ni la page de Grist ne la reçoivent (trois écoutes en capture). **Aucune touche tapée dans le lecteur n'atteint donc GFS ni l'app,
   et rien de leur côté ne peut la capter** ; ce qui ferme le lecteur est le clic ailleurs dans l'app (son écoute de la souris), le changement de diapositive, le bouton « Fichiers »
   de la barre et `lecteur.fermer`. Un bouton « Fermer » posé par GFS, ou la fermeture quand le focus revient à la page de GFS, ne sont pas construits (interface de plus : le porteur
   choisit après son essai avec une vraie vidéo, avec l'événement `lecteur`). **Non mesuré** : les vrais YouTube et Vimeo (démarrage, son, lecture
   automatique, plein écran : le porteur, sous Firefox, avec une vraie vidéo), Firefox dans un vrai Grist (sans Grist, le lecteur est mesuré sous Firefox 160 depuis le 10/11 : faits vérifiés 78, sauf la touche Échap dans le lecteur), le Grist de la DINUM, l'événement `lecteur` (pas construit).

12. [T] **`natives`** (choix du porteur, 11/11 : « chez GFS, comme pour Plotly » et « fonction par fonction » ; étude `docs/etude-cdn-ou-copie.md` ;
    mesuré le 11/11 dans un vrai Grist, faits vérifiés 93) : `{ "<id de bibliothèque>": { "version", "src", "integrite", "forme" } }`, dans le
    contexte et dans l'événement `extensions` (point 2), **seulement pour les bibliothèques natives dont la personne a choisi la copie figée** ;
    `{}` quand tout est au CDN (le défaut). L'app qui lit ce champ compare `version` à celle de sa liste : égale, elle charge la copie par `src`,
    avec `integrite` et `crossorigin="anonymous"` (`'self'` suffit, point 5) ; différente ou absente, elle charge par **son** CDN, celui que sa CSP
    nomme déjà. **GFS ne donne jamais l'adresse d'un CDN pour une bibliothèque native** (2.6, point 14) : l'app qui ne lit pas le champ reste au
    CDN, comme avant. Pour une fonction, GFS ne dit « copie figée » que si **toutes** ses bibliothèques sont dans son catalogue à la version que le
    manifeste déclare ; sinon la fonction reste au CDN et la fenêtre la grise avec la raison (7.3, point 3). Ce que la personne choisit se retient
    dans `modes` de la table de GFS, sous la clé `natif:<fonction>` (7.4, point 1). Côté app, le kit rend `GfsLink.native(id)` (0.18.0) et appelle
    `onExtensions` quand seule une copie figée change. **L'éditeur (TipTap, ProseMirror) n'est pas dans ce champ** : sa copie est une carte
    d'importation rangée dans l'app, que sa page pose avant la réponse de GFS ; le choix lui arrive dans l'adresse du cadre
    (`copie=editeur`, 1.3 point 3 ; `GfsLink.copies()`, kit 0.19.0), pas dans le contexte ni par événement, et prend effet au prochain démarrage.

13. [D] `correcteurs` : **le bouton « LanguageTool » de la barre** (demande du porteur, 12/11 ; mesuré le même jour, faits vérifiés 104). Un correcteur du navigateur
    (LanguageTool) juge chaque cadre d'après sa propre adresse : son interrupteur « pour ce site » ne coupe donc rien dans le cadre d'une app (l'adresse de l'app n'est pas
    celle de Grist), et un gros document le fait ramer. **GFS ne peut ni couper l'extension ni toucher au texte d'une app** (cadre isolé) : il retient deux choix de la personne
    et le dit à l'app. La ligne **« Bouton LanguageTool »** du sous-menu « Réglages avancés » du menu « Réglages » (une case à cocher, éteinte au départ) met un sixième bouton dans la barre, entre « Table de travail » et
    « Position de la barre » ; enfoncé, LanguageTool travaille ; relevé, il est coupé dans les apps ; son nom et son info-bulle disent l'état. **Sans le bouton rien n'est coupé** : GFS
    laisse les correcteurs comme le navigateur les fait ; le choix de couper est gardé et reprend quand le bouton revient. Retenu dans le `localStorage` de GFS (jamais dans le document ;
    clés `gfs.langtool` : le bouton est dans la barre, et `gfs.correcteurs` : coupé ; absentes tant que la personne n'a rien voulu), suivi d'un onglet ou d'une section à l'autre ;
    si le navigateur refuse de retenir, le choix vaut pour la page et GFS le dit (comme la langue). **Le message** : `{ "coupes": true | false }`, dans `contexte.correcteurs` (relu à chaque
    appel, `{ "coupes": false }` pour une app seule ou sans choix) et dans l'événement `correcteurs` (`{ "correcteurs": { "coupes": … } }`), **une seule fois par changement de `coupes`** : cocher
    la ligne ou la décocher alors que le choix de couper est éteint n'envoie rien. **Ce que fait l'app** : sur chacun de ses éléments éditables **eux-mêmes** (`[contenteditable]` qui n'est pas
    `"false"`, `textarea`, `input` de texte), présents et à venir, elle pose `data-lt-active="false"` quand `coupes` est vrai et la retire quand il est faux, à chaud, sans recharger
    son cadre (le porteur l'a mesuré : LanguageTool relit la marque à chaud ; posée sur un élément qui entoure la zone, elle ne coupe rien). Le kit en fait la pose : `Correcteurs.start()`
    (`js/correcteurs.js`, kit 0.22.0), qui lit `contexte.correcteurs` à son démarrage et l'événement ensuite, et surveille les zones qui naissent après. Une app qui ne l'appelle pas
    n'est pas touchée : le bouton est sans effet sur elle (GFS ne le grise pas : il n'a aucun moyen de savoir si l'app lit le champ). [M] **Mesuré le 12/11** dans un vrai Grist (`labo/run-correcteurs.mjs`,
    sonde ZL qui pose la marque comme le fera le kit : 29 vérifications en français et en anglais, en clair et en sombre) et sous Firefox 160 sans écran (menu « Réglages » à cinq lignes, barre à
    six boutons sur les quatre bords) ; la réponse de LanguageTool lui-même est celle du porteur (faits vérifiés 104).

14. [D] **`secours`** (choix du porteur, 25/11 : « oui très bien, copie figée en back-up », jamais un deuxième CDN ; faits vérifiés 170 ; kit 0.31.0) : `{ "<id de bibliothèque>": { "version", "src", "integrite", "forme" } }`,
    dans le contexte et dans l'événement `extensions` (point 2). **Additif** : `bibliotheques` et `natives` ne changent pas d'un octet, un GFS d'avant ne l'envoie pas, une app d'avant ne le lit pas
    et charge comme avant. Pour chaque bibliothèque que l'app charge **par un CDN**, c'est **la copie de GFS** (la même que le mode « copie figée » aurait donnée : `src` à côté de GFS, sa
    propre `integrite`, sa `forme`), jamais l'adresse d'un CDN. Il couvre (a) les bibliothèques des extensions restées au CDN, quand leur entrée a un CDN (sans CDN, la copie est déjà le seul mode : elle
    est dans `bibliotheques`, pas dans `secours`), et (b) les bibliothèques natives des fonctions restées au CDN, quand le catalogue les a, à la version du manifeste (une bibliothèque que le
    catalogue n'a pas n'a pas de secours) ; **pas** l'éditeur, dont la copie est dans l'app. Une bibliothèque que la copie sert déjà n'y est pas ; si l'id est à la fois d'une extension et d'une
    fonction native, c'est l'entrée de l'extension qui vaut. Chaque entrée dit sa `version` : l'app ne la prend que si c'est celle que son code attend, comme pour `natives`.
    **Ce que fait l'app** : elle charge par son CDN, comme toujours ; quand la balise lève `error` (un hôte mort, des octets que l'empreinte refuse et une adresse que sa politique de sécurité ne nomme
    pas lèvent le même événement), ou que rien n'est arrivé en 3 secondes (un hôte muet ne lève rien), elle charge la copie, avec sa propre empreinte et `crossorigin="anonymous"`. La politique de l'app ne nomme rien
    de plus : `'self'` suffit (point 5). Le kit en fait l'aide : `GfsLink.secours(id, version)` et `loadScript(lib, { secours })` (`js/script-loader.js`). Une app qui ne l'adopte pas n'est pas touchée.
    [M] **Mesuré le 25/11** : sous Firefox 160, dans un cadre isolé (`sandbox="allow-scripts"`, sans `allow-same-origin`), avec le vrai `loadScript` du kit (`test/secours-firefox.test.mjs`, six essais) : un CDN qui
    charge ne fait jamais demander la copie ; des octets changés chez le CDN sont refusés par l'empreinte, le code changé ne s'exécute jamais, la copie charge (5 ms) ; un hôte mort (4 ms) et une adresse que la
    politique ne nomme pas (12 ms) donnent la copie tout de suite ; un hôte muet la donne après 3 004 ms ; sans secours l'erreur remonte, et une copie dont les octets sont changés est refusée à son tour ;
    un fichier assemblé (forme `module`) suit la même route. Dans un vrai Grist (grist-static) avec la vraie Publipostage+ (`labo/run-graphique.mjs`, au CDN puis en copie figée) : l'événement `extensions`
    porte les neuf natives et, au CDN, Plotly et ECharts (11 entrées) ; en copie figée, neuf (Plotly et ECharts n'y sont plus), jamais une adresse de jsDelivr. **Non mesuré** : le chargement par la vraie
    Publipostage+ avec le kit 0.31.0 (son kit est celui d'avant : elle ne lit pas encore `secours`) ; la copie sous la politique d'une app d'un autre site que GFS (les essais mettent l'app et la copie à la même origine, comme sur le site de `grist-factory`).

### 5.3 Le stockage des choix de chaque personne

Dans un sous-cadre à origine opaque, les cinq stockages (`localStorage`, `sessionStorage`, cookies, `indexedDB`, cache) sont
refusés (mesuré à l'étape 2, décision d'isolement du 16/10). GFS garde donc à leur place les choix de chaque app (thème,
raccourcis, zoom…) et les lui rend. **Le porteur a demandé le 21/10 de le faire tout de suite**, sans attendre l'étape 5 ;
**le 03/12 il a décidé de les ranger dans Grist, non dans le navigateur** (carte « Où GFS garde-t-il, dans Grist, les choix de
chaque personne dans une app ? », option « Table de GFS » : « pas de choix gardés dans le navigateur, on les range dans
Grist »). Le courtier et ses messages n'ont pas changé ; seul change l'endroit où GFS les garde (points 4 à 6).

1. [T] La lecture est immédiate, dans une copie en mémoire remplie au premier `contexte` de la page : par le navigateur quand
   l'app est seule, par `contexte.stockage` dans GFS, un objet `{ clé: valeur }` qui est l'espace de **cette** app. GFS le relit
   à chaque appel `contexte` : un cadre qui se recharge retrouve ce qu'il avait écrit. L'écriture suit : `stockage.ecrire` avec
   `{ cle, valeur }` (`valeur: null` retire la clé).
2. [D] Les clés sont des chaînes de 1 à 64 caractères parmi `A-Z a-z 0-9 _ . : -`, les valeurs des chaînes (la chaîne vide en
   est une), comme `localStorage`. Le courtier range tout sous l'`id` de l'app, déduit de la fenêtre qui écrit (1.2), jamais
   d'un champ du message : une app ne voit, ne change et ne vide que son espace.
3. [D] Un appel sans `id` n'attend rien (5.1, point 2). Avec un `id`, la réponse est `{ retenu: true | false }` : `true` dit que
   le choix est dans le document ; `false` dit qu'il ne vaut que pour la page (point 5). Une clé, une valeur ou un identifiant
   hors règle reçoit `GFS_REFUSE`, un espace qui dépasserait son quota `GFS_QUOTA` (3.6) : rien ne change. Sans `id`, l'app
   n'apprend rien ; GFS le dit en console (avertissement : l'app, le code et la raison), ce que lit l'auteur de l'app.
4. [D] **Où.** Dans le document, sans table de plus : une ligne du rangement de la personne (`GFS_Filing`, 6.4 point 17), app
   `gfs-choix`, `User` l'adresse de la personne, `File` l'identifiant de l'app, `Value` le JSON `{ clé: valeur }` de son
   espace. Une ligne par personne et par app. GFS lit les lignes de la personne une fois par page, avant de rendre le premier
   `contexte` (une lecture de plus de `GFS_Filing`, que l'explorateur lit déjà). Le premier choix d'une app qui n'a pas de ligne
   écrit tout son espace ; les suivants ne réécrivent que la clé touchée, sur la ligne telle que le document la porte à cet
   instant (un autre onglet a pu en écrire d'autres) ; un choix qui ne change rien n'écrit rien (`retenu: true`) ; l'espace
   vidé emporte la ligne. Les écritures d'une même app partent l'une après l'autre, dans l'ordre. **Quota : 1 Mo par app**, soit
   1 048 576 caractères, clés et valeurs comptées (des unités UTF-16) : celui de la cellule `Value`, mesuré plein. Un
   remplacement qui n'agrandit pas l'espace passe toujours : une app au-dessus de son quota peut se vider. Les douze clés de
   Publipostage+ font une dizaine de ko ; `pp_schema_…` (un instantané du schéma par document, lourd) n'y entre pas, à voir à
   l'étape 5.
5. [D] **Quand le choix ne vaut que pour la page** (`retenu: false`, jamais une erreur : l'app marche sans, point 7). Le contexte
   le rend jusqu'au rechargement de la page de GFS, pas au-delà : document en lecture seule, ou sans accès complet (6.4 point 4) ;
   personne dont Grist ne dit pas l'adresse (rien n'est écrit à la place de quelqu'un) ; table du rangement absente et refusée
   par la personne (la question n'est posée qu'une fois par page) ou absente quand la personne n'est pas propriétaire prouvée
   (elle ne pourrait pas la créer : GFS ne la dérange pas) ; document d'une structure plus récente que GFS ou encore sous ses
   noms d'avant (6.8) ; Grist qui refuse l'écriture (une phrase en console, le choix refusé repart avec le suivant).
6. [D] **Portée.** Par personne (son adresse) et par document : on retrouve ses choix dans tout navigateur qui ouvre ce
   document, et personne d'autre ne lit les siens (la ligne porte son adresse ; les règles de « Partagé », 11.4 point 2, ne
   laissent à chacun que ses lignes : **non mesuré avec cette ligne**, à un seul compte au labo). **Un autre document a ses
   propres choix** : le thème choisi dans un document ne suit pas dans un autre. Les onglets déjà ouverts ne sont pas prévenus ;
   l'app relit au prochain `contexte`. Ce que le navigateur gardait avant le 03/12 (`gfs.stockage.<id>.<clé>`) **sert de départ**
   à une app qui n'a pas encore de ligne : GFS le lit, le première écriture le copie dans la ligne, **jamais il ne l'efface ni ne
   le réécrit** ; une ligne du document passe devant (ses clés seules font l'espace). Un navigateur partagé par deux personnes
   donne donc ce départ à la première qui écrit. Les préférences de GFS lui-même (langue, thème de GFS, `gfs.rouvrir`…) restent
   dans le navigateur : ce ne sont pas des choix d'une app.
7. [T] Un choix gardé (thème, zoom, raccourcis) reste un confort : l'app marche sans lui (cahier 5.7). La langue en est sortie :
   c'est un seul choix par personne, que GFS garde lui-même (5.2, point 6). L'espace de GFS n'est pas celui de l'app seule :
   un réglage fait seule ne suit pas dans GFS, et c'est sans perte de données.
8. [M] **Mesuré le 03/12** dans un vrai Grist (grist-static), à 700 × 400, en français clair et en anglais sombre
   (`prototype/labo/run-stockage.mjs`, 36 vérifications par combinaison) avec deux sondes, S et T (`labo/sondes/s-stockage/`),
   Ana étant la personne du moment : le sous-cadre refuse son propre `localStorage` ; le contexte rend un espace vide au
   départ ; un appel sans `id` n'a aucune réponse, avec un `id` il reçoit `{ retenu: true }` ; **une ligne `gfs-choix` à
   l'adresse d'Ana naît dans `GFS_Filing`**, le navigateur n'a rien reçu et aucune autre ligne du document n'a bougé ; le cadre
   de l'app rechargé, puis GFS rechargé, retrouvent les valeurs ; un choix changé met la même ligne à jour ; T a sa ligne et ne
   voit rien de celle de S, même quand son message nomme l'app S ; `null` retire la clé, la dernière clé emporte la ligne ; une
   clé ou une valeur hors règle reçoit `GFS_REFUSE` sans rien écrire ; pile 1 048 576 caractères passe (la cellule porte
   1 Mo, relue en entier au rechargement), un de plus reçoit `GFS_QUOTA` ; **Bea ne lit pas les choix d'Ana et écrit sa ligne
   sans toucher la leur** ; une personne sans adresse a `{ retenu: false }` et rien n'est écrit ; ce que le navigateur gardait
   sert de départ (copié dans la ligne de Bea à sa première écriture, le navigateur intact), une ligne passe devant. Les 12
   essais unitaires de `test/app-storage-sync.test.mjs` jouent le reste : lecture seule, table refusée (une seule question),
   propriétaire interrogé et autre personne non, Grist qui refuse, écritures rapprochées, lecture qui échoue.
   **Non mesuré** : la question « Créer la table GFS_Filing ? » quand une app est déjà ouverte (une app ne s'ouvre qu'une fois
   installée, et l'installation crée la table : au labo la question n'est jamais posée par un choix) ; le propriétaire prouvé
   par l'API REST (grist-static n'en a pas) ; **deux comptes dans un vrai serveur** (les règles de « Partagé » avec cette
   ligne) ; le temps de l'ouverture d'une app avec une lecture de plus ; un second onglet ; Firefox, Safari.
   **Avec l'app** : Publipostage+ avait été mesurée avec l'ancien stockage (21/10, `487d66b`, 12 clés puis `865afa3`, 22/10 :
   thème, zoom, « Mise en forme » arrivaient sous `gfs.stockage.publipostage.*`). `run-stockage-publipostage` et
   `run-ranger-publipostage` lisent maintenant la ligne du document ; **elles n'ont pas été rejouées le 03/12** (la première ne
   démarre pas l'app dans le labo du cloud, déjà avant ce changement ; la seconde veut le serveur Docker, absent du cloud).

### 5.4 Les actions

| Action | Appel | Réponse | Dans l'app seule |
|---|---|---|---|
| **ouvrir** | app → GFS : `{ app, fichier: { id, type }, raison? }` ; GFS → app active : `{ fichier, type, dossier, raison, importation?, lecture? }` | `{ ouvert: true \| false }` (`false` si la personne annule la question de l'app) | l'app ouvre ses propres fichiers ; ceux d'une autre app sont grisés, texte commun |
| **choisir** | app → GFS : `{ types, apps?, titre? }` | `{ app, id, nom, type }`, ou `null` si la personne annule | la liste avec recherche de l'app, sur ses propres fichiers |
| **ranger** | app → GFS : `{ fichier, nom, type?, lot?, suivants?, dossier? }` | `{ statut, id, nom }` : `statut` vaut `ajoute`, `remplace`, `copie` ou `ignore` | l'app donne le fichier à télécharger, comme avant |
| **inserer** | app qui reçoit → GFS : `{ formats, types? }` ; GFS → app qui fournit : même corps | `{ rendu }` (ci-dessous) | grisé, texte commun |
| **installer** | app → GFS : `{ extension, fonction? }` | `{ actives: [ … ] }` : les extensions actives après le choix de la personne | la fenêtre du grisé (guide des apps, section 5) |
| **fermer** | GFS → app active : `{ raison }` | `{ ferme: true \| false }` | sans objet |
| **rester** | GFS → app active : `{ raison }` (celle du `fermer` auquel elle avait dit oui) | `{ repris: true \| false }` | sans objet (`GFS_INCONNU` : l'app n'a rien arrêté qu'elle sache) |
| **supprimer** | GFS → app active : `{ fichier: { id, type }, raison }` | `{ fait: true \| false, dit? }` | sans objet (l'app garde sa gestion) |
| **dupliquer** | GFS → app active : `{ fichier: { id, type }, nom }` | `{ id, nom?, dit? }`, ou `{ dit }` sans `id` | sans objet (l'app garde sa gestion) |
| **fabriquer** | app → GFS : `{ app, modele, format, table, lignes, periode?, nom?, valeurs? }` ; GFS → app qui fabrique : `{ de, … }`, le même corps | `{ fichier, nom, type, modele? }` | l'export reste grisé, avec sa raison |
| **reglages** | app → GFS : `{ section }` (`langue` ou `theme`) | `{ ferme: true }` à la fermeture de la fenêtre | le texte de l'app, sans bouton |
| **ouvrirApps** | app → GFS : `{}` | `{ ferme: true }` à la fermeture de la fenêtre des apps | le texte de l'app, sans bouton |
| **ouvrirApp** | app → GFS : `{ app }` | `{ ouvert: true \| false }` | le texte de l'app, sans bouton |
| **montrer** | app → GFS : `{ app, fichier: { id, type } }` | `{ montre: true }` | le texte de l'app, sans bouton |
| **recharger** | app → GFS : `{}` | `{ recharge: false }` (si l'app reste) ; sinon le cadre est refait et rien ne revient | « Rechargez la page » |
| **creerLieux** | app → GFS : `{}` | `{ cree: true }` ou `{ cree: false, raison }` | « créez la table des lieux dans l'explorateur » |

1. [T] **ouvrir** : GFS ferme d'abord l'app active (« fermer »), active l'app du fichier et lui passe `ouverture` (5.2). Si
   l'app du fichier est déjà active, GFS lui envoie l'appel `ouvrir` : elle ouvre le fichier, après sa propre question
   d'enregistrement. Le type demandé doit figurer dans `actions.ouvrir` du manifeste de l'app visée ; une app non installée
   est listée grisée avec « Installer ». « Nouveau » est `ouvrir` avec `fichier: null` et un `type` : l'app ouvre un fichier
   vierge de ce type et le crée à son premier enregistrement ; si son manifeste déclare `colonnes.dossier`, elle y écrit
   `dossier` (sinon le fichier arrive à la racine). [D] **Le fichier neuf va dans le dossier où la personne était, quoi que l'app fasse de `dossier`**
   (25/11, demande du porteur : « quand on fait Nouveau, ça met à la racine et pas là où l'on est dans l'arborescence » ; faits vérifiés, 176) : `dossier`
   n'est qu'une indication (5.2, point 3), Publipostage+ ne la lit pas et un dossier d'espace ne s'écrit que par GFS. GFS range donc lui-même, comme un PDF
   importé : après chaque ouverture qui crée (`nouveau`, `modele`, `importer`) que l'app a faite, il retient le dossier ouvert (**la racine quand la vue n'est
   pas un dossier** : « Récents », « Favoris », « Ouverts », « Partagés », la corbeille) ; le courtier, qui voit l'app écrire, reconnaît le **premier ajout
   (`AddRecord` ou `BulkAddRecord`) à une table de `fichiers[]` de l'app active** et le numéro que Grist rend (`retValues`), et range ce numéro dans le dossier
   retenu, une seule fois (`Filing.rangeNew` : la ligne de rangement de la personne, ou celle que la table de rangement de l'app déclare ; **un dossier d'espace
   devient une ligne de `GFS_Placement`, par un propriétaire seulement**, sinon le fichier reste à la racine et la phrase du refus est dite). L'app n'attend pas
   le rangement, qui s'écrit derrière elle ; un rangement qui échoue laisse le fichier à la racine (un avertissement). Rien n'est écrit tant que l'app n'a pas
   créé son fichier : un modèle vierge qu'on n'enregistre pas ne laisse rien. **L'attente se pose quand GFS envoie l'ouverture, avant la réponse de l'app**
   (11/12, demande du porteur : « j'ai créé un calendrier depuis GFS en faisant Nouveau et il n'apparaît pas dans l'explorateur » ; faits vérifiés, 303) : une app
   déjà ouverte qui demande d'abord un nom (Calendrier+, fenêtre « Nouvel agenda ») ne répond à `ouvrir` qu'une fois son fichier écrit (`{ ouvert: true }`) ou
   annulé (`{ ouvert: false }`) ; son lot arrive donc au courtier AVANT la réponse, et une attente posée à la réponse l'aurait manqué : l'agenda restait à la
   racine alors que la personne était dans un dossier. Une réponse `{ ouvert: false }` (ou une erreur) retire l'attente et rend celle d'avant ; le fichier neuf ne
   devient « le fichier ouvert » qu'une fois la réponse donnée. L'attente s'oublie quand la personne ouvre autre chose (un fichier précis, un
   PDF à lire, une personne à insérer), quand l'app active change, et après le premier fichier. Aucune app n'a rien à changer ; une app qui lirait un jour
   `dossier` et le rangerait elle-même ne gêne pas (la même ligne est réécrite). `js/broker/created-files.js`, crochet `onApplied` de `js/broker/broker.js`.
   Quand l'app est déjà active, GFS (prototype V0.3) n'envoie l'appel qu'à une app qui a déjà demandé son `contexte` : avant, elle
   y lit l'`ouverture`, celle du dernier clic, rendue une seule fois (5.2, point 3). L'appel n'a pas de délai. `{ ouvert: false }`
   (la personne a annulé dans l'app) ne se commente pas ; `GFS_INCONNU` (l'app n'a pas la porte) vaut la phrase provisoire ;
   toute autre erreur est dite avec le texte de l'app ; une app retirée ou remplacée pendant l'attente abandonne l'appel sans
   rien dire. [D] **Mesuré le 16/10** dans un vrai Grist, à la vraie souris, avec une app d'essai (sonde O, `run-ouvrir.mjs`) :
   le double-clic, « Nouveau », l'annulation, l'erreur, l'appel inconnu, l'attente sans réponse et le retrait de l'app pendant
   l'attente ; les messages vont et reviennent par le routeur jusqu'à un cadre isolé. [M] **Mesuré le 19/10 avec Publipostage+**
   (la version que GFS référençait alors, `abfb600` ; `run-ouvrir-publipostage.mjs`, à 700 × 400, à la vraie souris, en français
   et en anglais, en clair et en sombre) : le double-clic lance l'app sur le modèle cliqué, avant le ★ ; l'app déjà ouverte
   change de modèle dans son cadre, sans rechargement ; le modèle déjà ouvert ne change rien ; avec des modifications en
   attente, l'app pose sa question dans le panneau et GFS attend sans rien dire (« Annuler » : l'app reste, « Abandonner » :
   elle ouvre, « Enregistrer » : son écriture passe par GFS pendant que l'appel attend, puis elle ouvre) ; un fichier rangé
   dans un dossier s'ouvre aussi ; l'ouverture n'écrit rien dans le document (ni modèle, ni ★, ni réglage de la vue). [M] **«
   Nouveau » mesuré le 19/10 avec Publipostage+ à `71287c4`** (sa consigne 014, `bfbe112` ; `run-ouvrir-publipostage.mjs` et
   `run-diapositives.mjs`, mêmes conditions) : l'app ouvre un modèle vierge du type demandé, pour les cinq types (le document
   au démarrage de l'app, à la place du ★ ; la grille, l'e-mail et le macro-modèle quand elle est déjà ouverte ; la
   présentation avec l'extension « Diapositives » cochée). Le coin d'état garde son avertissement « modèle non enregistré ».
   Avec des modifications en attente, l'app pose sa question (Enregistrer, Abandonner, Annuler) et GFS attend sans rien dire.
   Rien n'est écrit dans le document avant le premier « Enregistrer » de la personne. `ACCEPTS_OPEN` passe donc `nouveau` à
   `true` pour Publipostage+ : GFS ne dit plus sa phrase provisoire pour cette app, et la garde pour une app qui n'accepte
   pas l'ouverture (Automation+ aujourd'hui). **Décision du porteur du 03/12 (un texte perdu : l'app n'écrivait son fichier qu'au premier « Enregistrer » nommé, et la page avait été reconstruite) : ce
   n'est plus vrai pour l'app qui tient la règle 16 du guide des apps.** Un fichier neuf naît au premier geste de la personne, sous un nom provisoire (consigne Publipostage+ 120 ; kit 0.42.0, `js/autosave.js`) ;
   une personne qui n'a rien fait ne laisse rien. **Ce que GFS en fait** (`js/broker/created-files.js`, `adopt`) : le premier ajout à la table de fichiers de l'app après un « Nouveau », un modèle de départ ou un « Importer »
   est rangé dans le dossier ouvert (point 1 plus haut), puis **retenu comme le fichier ouvert** : il entre dans « Ouverts » et dans le souvenir de l'onglet (5.2, point 3), si la personne est restée dans l'app qui l'a
   créé, pour un seul fichier (pas une importation de plusieurs) et jamais pour un import en coulisse. La page reconstruite rouvre alors ce même fichier dans l'app, avec ce que l'app en avait écrit, et non l'explorateur
   (faits vérifiés 242). [M] **Mesuré le 22/10 avec Form+ à `c249c4a`** (sa consigne 010 ;
   `run-ouvrir-form.mjs`, mêmes conditions, sur la copie et sur le site en ligne) : le menu « Nouveau » gagne « Formulaire »
   (grisé tant que l'app n'est pas installée, un clic dit pourquoi) ; dans un document sans formulaire, « Nouveau » lance l'app
   sur son écran de départ, sans phrase de GFS, et la table `FormPlus_Formulaires` n'existe toujours pas ensuite ; le
   double-clic d'un formulaire lance l'app sur CE formulaire (son titre, ses questions), l'app déjà ouverte change de formulaire
   dans son cadre sans le recharger, le même deux fois ne change rien ; le changement de langue recharge l'app, qui rouvre son
   formulaire (la ligne ouverte est gardée chez GFS, `formplus_open_row`). `ACCEPTS_OPEN` passe donc `fichier` et `nouveau` à
   `true` pour Form+. **Deux écarts de l'app, dits à Form+ (sa consigne 012, point 4)** : avec des formulaires enregistrés, « Nouveau »
   lancé quand l'app n'est pas ouverte rouvre un ancien formulaire au lieu de l'écran de départ (`onOptions` ne lit pas
   `raison: nouveau` : elle prend le formulaire gardé ouvert, sinon `resolveMyDefinition()`, ambiguë dans GFS puisque toutes
   les lignes portent la section partagée de l'hôte) ; l'app déjà ouverte montre bien l'écran de départ, mais laisse l'éditeur
   du formulaire précédent affiché dessous (`showConfig()` ne cache `#editor` que par « Changer de formulaire source »). Le
   labo les écrit en `CONSTAT`, sans les exiger.

   « Importer » (décision du porteur du 22/10) est `ouvrir` avec `fichier: null`, le `type` du format, `raison: importer` et
   `importation: { valeur, fichier }` (5.2, point 3), où `fichier` est le `File` que la personne a choisi. L'app le lit par le
   chemin de son propre menu d'import (mêmes lectures, mêmes refus dits dans son coin d'état, même question « Enregistrer /
   Abandonner / Annuler » avant de quitter un modèle modifié), en fait un modèle vierge du type, sans nom, qui naît à son premier
   « Enregistrer », et répond `{ ouvert: true }` quand ce modèle est ouvert à la fin, `{ ouvert: false }` quand la personne annule
   ou que le fichier est refusé. [D] **GFS ouvre lui-même le sélecteur de fichier** : un champ `file` caché, cliqué dans le geste
   de la personne (un sous-cadre isolé n'a pas ce geste), qui propose les `extensions` du manifeste. Annuler le sélecteur ne change
   rien ; un fichier d'une autre terminaison est refusé par GFS, qui dit celles que le format attend et n'ouvre pas l'app. Le
   fichier part une seule fois : avec l'ouverture, ou avec l'appel `ouvrir` quand l'app est déjà ouverte. **Une app qui ne sait pas
   encore le recevoir** a ses formats grisés, jamais masqués, avec « Pas encore » et, au clic, la phrase qui dit d'importer depuis
   le menu de l'app (`ACCEPTS_OPEN.<app>.importer`, la ligne provisoire de `fichier` et `nouveau` : elle passe à `true` quand le
   `GFS-ETAT.md` de l'app dit la consigne faite et que GFS l'a rejouée). La précaution compte : l'app d'aujourd'hui lit
   « `fichier: null` et un `type` » comme un « Nouveau » ; elle ouvrirait un modèle vierge, dirait `{ ouvert: true }`, et le fichier
   de la personne serait perdu sans un mot. Le kit (`gfs-link.js`, `normalizeOpening`) comme le `gfs-link.js` de Publipostage+ d'avant
   la consigne 035 ne gardent que `fichier`, `type`, `dossier` et `raison` : ils laissent tomber `importation`. Publipostage+ la garde
   depuis `d76430c` (consigne 035 faite le 23/10) ; le kit la garde, avec `lecture`, depuis sa version 0.7.0 (03/11). [M] **Mesuré le 22/10** dans un vrai Grist, à 700 × 400, à la vraie
   souris et au vrai clavier, en français et en anglais, en clair et en sombre (`run-importer.mjs`, avec la sonde P : une app
   d'essai qui fait ce que fera Publipostage+ et qui lit ce qu'elle reçoit ; le labo seul la range dans `ACCEPTS_OPEN`) : « Nouveau »
   gagne « Importer » après un séparateur, avec la flèche des sous-menus ; le sous-menu s'ouvre au clic, à Entrée et à la flèche
   droite, se referme à Échap et à la flèche gauche (le focus revient sur « Importer ») et à un clic à côté ; il se pose à côté du
   menu sans recouvrir « Importer » (le menu « Nouveau » est large : le sous-menu se rétrécit à la place qui reste, ses mentions se
   coupent par « … » et l'infobulle dit la raison en entier) ; les cinq formats du labo sont d'abord grisés (Publipostage+ : « Pas
   encore » pour Excel et Markdown, l'extension « Diapositives » pour PowerPoint ; la sonde, non installée : l'app à installer) et
   leur clic ouvre la phrase ou la fenêtre des apps, jamais un sélecteur de fichier ; la sonde installée, ses deux formats se
   dégrisent, avec leur type et le nom de l'app ; le sélecteur propose les terminaisons du manifeste et un seul fichier ;
   **l'app qui démarre reçoit le `File` dans la réponse à `contexte`, l'app déjà ouverte dans l'appel `ouvrir`, dans le même cadre
   non rechargé : un vrai `File` (`instanceof File`, nom, taille, type, texte accents compris) dans un cadre sans
   `allow-same-origin`** ; un fichier d'une autre terminaison est dit (nom, format, terminaisons) sans rien envoyer ; GFS n'écrit
   aucun avertissement.
   [D] **« Importer » en coulisse** (01/12, demande du porteur : « quand je glisse un fichier dans l'explorateur, ça doit lancer son import », « ça ne
   doit pas les ouvrir sauf si on clique dessus, juste les importer dans l'explorateur, y compris pour les apps » ; choix « Un modèle déjà fait » du 01/12) :
   un fichier de l'ordinateur déposé dans l'explorateur entre dans la **liste d'import** de GFS (un fichier à la fois, façon Drive). Un PDF est gardé par
   GFS lui-même (6.6). Un fichier d'un format que l'app déclare avec `enCoulisse: true` (2.7, point 4) part vers l'app par `ouvrir` avec
   `raison: importer-en-coulisse`, `fichier: null`, le `type` du format, `dossier` (le dossier du dépôt : une indication, GFS range lui-même) et
   `importation: { valeur, fichier }` (le même `File` que « Importer », que le kit garde tel quel). **L'app est cachée derrière l'explorateur : la personne
   ne la voit pas.** L'app lit le fichier par le chemin de son menu d'import (mêmes lectures), en fait un modèle, **l'enregistre dans le document** sous le
   nom du fichier sans sa terminaison (son propre nom unique si le nom est pris) et ne montre rien : ni fenêtre, ni message, ni focus pris ; elle ne touche
   pas au modèle qu'elle a ouvert (même modifié : aucune question « Enregistrer / Abandonner / Annuler », il reste ouvert et intact). Elle répond
   `{ ouvert: true }` **une fois le modèle enregistré** (sa ligne écrite dans une table de ses `fichiers[]`), `{ ouvert: false }` quand le fichier est refusé
   (vide, illisible, trop lourd) : **rien n'est alors enregistré**, GFS dit à la personne que l'app n'a pas pu lire le fichier. GFS reconnaît l'écriture comme
   pour « Nouveau » (le premier ajout à une table de fichiers de l'app, ci-dessus) et range le modèle neuf dans le dossier du dépôt ; il envoie un fichier après
   l'autre et attend la réponse. Les règles de « quitter l'app active » (point 3) valent : une autre app active est d'abord invitée à se fermer. GFS n'envoie
   `importer-en-coulisse` qu'à une app qui a déclaré `enCoulisse` pour ce format ; une app qui ne le sait pas le lirait comme un « Nouveau » du type et perdrait
   le fichier (la précaution d'« Importer », ci-dessus). Le kit n'a rien à changer : `normalizeOpening` garde `raison` et `importation` tels quels.
   **Une app que la personne ne voit pas ne crée pas de table à son insu** (01/12, demande du porteur : « avoir une fenêtre qui pop pour confirmer la création des
   tables ») : tant qu'un import en coulisse dure, depuis le démarrage de l'app jusqu'à sa réponse, le premier lot qui contient un `AddTable` ouvre une fenêtre de
   GFS (« Créer des tables pour importer ce fichier ? » : le nom de l'app, celui du fichier, les tables ; le clavier commence sur « Refuser » ; un clic hors de la
   fenêtre ne la ferme pas). Une seule question par fichier déposé : accordée, les lots suivants du même import passent ; refusée (« Refuser », Échap), ce lot et
   les suivants sont refusés par `GFS_ANNULE`, GFS ne repose pas la question. **Si le modèle n'a pas pu s'écrire, la ligne dit que le fichier n'est pas importé, quelle que soit la réponse de
   l'app ; si l'app n'avait pas besoin de la table refusée (la table de liens qu'elle pose en démarrant, par exemple), le modèle s'écrit dans les tables déjà là, la
   ligne dit « Importé » et rien n'est créé** (mesuré le 01/12 avec la vraie Publipostage+). Le délai de l'app (démarrage, réponse) ne court pas pendant que la fenêtre est ouverte. L'app n'a rien à faire de plus : une ouverture normale (app
   visible) crée ses tables comme avant, sans cette fenêtre. L'app démarrée en coulisse reste gardée après sa réponse, jusqu'à ce que la personne la montre (elle finit son démarrage : sa table de
   reconnaissance de la personne, par exemple), et le refus tient pour tout ce qu'elle crée jusque-là (js/broker/quiet-import.js, `agreeTables` ; `AppSession.behind` ; js/broker/broker.js).
   [M] **Mesuré le 01/12, côté GFS** (vrai Grist, Chromium 700 × 400, `labo/run-depot-coulisse.mjs`, 29 vérifications, faits vérifiés 210) avec la Publipostage+ d'avant la consigne 111,
   à qui l'essai fait déclarer `enCoulisse` pour Markdown : le cadre de l'app reste caché tout l'import, l'explorateur reste, ni fenêtre ni phrase de GFS ; une app qui
   répond `ouvert` sans rien écrire est dite en échec (« n'a enregistré aucun modèle ») ; le dépôt suivant repart avec l'app déjà là. **Le chemin qui réussit est mesuré avec la vraie app
   (voir le [M] suivant).** La fenêtre des tables est mesurée : elle sort avant toute création, « Créer » crée, « Refuser » (Échap) ne crée rien, même après la réponse de l'app.
   [M] **Mesuré le 01/12 avec la vraie Publipostage+** (`bb595ad`, consigne 111 faite, `enCoulisse` déclaré pour ses six formats ; vrai serveur Grist, Chromium 700 × 400, à la vraie souris,
   `labo/run-depot-coulisse.mjs`, faits vérifiés 219) : un Markdown déposé dans un document aux noms anglais fait démarrer l'app derrière l'explorateur ; la fenêtre de GFS
   demande de créer `Publipostage_TableLinks` ; accordé, la ligne dit « Importé » en quelques secondes ; le modèle est dans `Publipostage_Templates` (nom sans la terminaison, type
   `document`, le texte du fichier) ; l'app n'est jamais visible, l'explorateur ne part jamais, aucune fenêtre ni phrase de GFS en dehors de la question ; le dépôt suivant repart avec
   l'app déjà là, sans nouvelle question ; un nom pris devient « Premier (2) ». **Refusé (Échap) : aucune table n'est créée, et l'import, qui n'en a pas besoin, réussit.** **Un document
   aux noms d'avant : l'app ouvre sa fenêtre « Mise à jour des noms de vos tables » dans son cadre caché** (contraire à « ne montre rien ») et GFS dit « n'a pas répondu » au bout de
   121 s : consigne 117. Un PowerPoint déposé sans l'extension « Diapositives » est refusé avec la phrase de l'extension. Pas rejoué avec la vraie app : un PowerPoint avec l'extension
   active.
   [D] **Jamais d'impasse dans la liste d'import** (08/12, règle du 04/12 ; le relevé d'un `.doc` glissé, refusé sans geste) : toute ligne en échec porte son bouton. Un refus d'avance
   (un dossier, un format que personne ne reçoit) : « Choisir un autre fichier… » (le sélecteur sur toutes les extensions que « Importer » reçoit, un seul fichier, qui suit
   la voie d'un dépôt dans le même dossier) ; un format d'app que la liste ne garde pas encore : « Importer par le menu… » ; un ancien format d'Office : « Choisir le fichier converti… » ;
   un échec de l'import en coulisse (l'app a refusé le fichier, n'a pas répondu, ne s'est pas ouverte) : « Importer par le menu… », qui ouvre l'app à l'écran, où elle dit elle-même
   ce que l'import en coulisse taisait (un `.docx` protégé par un mot de passe est un conteneur OLE sous un nom moderne : GFS le laisse partir, l'app le refuse) ; un PDF vide ou qui n'en est
   pas un : « Choisir un autre fichier… ». **Seule exception** : la personne a refusé que l'app crée ses tables, c'est son choix, la ligne le dit sans bouton. Choisi par « Nouveau > Importer »
   (le sélecteur de l'ordinateur laisse choisir « Tous les fichiers »), un mauvais format ou un ancien format ouvre une fenêtre qui le dit, avec « Annuler » et le même bouton (js/ui/redirect.js).
   [M] **Mesuré le 08/12** (`labo/run-depot-ancien-format.mjs`, vrai serveur Grist 1.7.19, vraie Publipostage+, Chromium 700 × 400 à la vraie souris, français clair et anglais sombre ; fait vérifié 264, 33 vérifications par passe) : un `.doc` et un `.xls` déposés donnent deux lignes en échec, chacune avec sa phrase et son bouton, rien d'écrit ni d'ouvert ;
   le bouton ouvre le sélecteur du format de sa ligne ; le `.docx` choisi devient un modèle en coulisse ; un `.docx` nommé `.doc` est importé ; `.csv` : « Choisir un autre fichier… » ; « Nouveau > Importer > Word » :
   `.doc .dot` proposés, fenêtre « Ancien format de fichier » ; un `.docx` protégé (conteneur OLE simulé) : « Importer par le menu… », puis l'app dit elle-même « Format .doc d'avant 2007 ou fichier protégé… ».
   [M] **Mesuré le 08/12 sur des fichiers réels** (`labo/run-formats-reels.mjs`) : les lecteurs de Publipostage+ lisent `.xltx .xltm .pptm .potm .ppsm` et refusent `.doc .dot .xls .xlt .ppt .pps .pot` (« ancien format »).
   [M] **Mesuré le 23/10 avec la vraie Publipostage+** (`0c37c4b`, `run-importer-pp.mjs`, 33 vérifications dans chacune des quatre
   combinaisons langue × thème, à 700 × 400, à la vraie souris et au vrai clavier) : Excel et Markdown ne sont plus grisés (le type de
   chacun en mention, sa couleur), PowerPoint attend l'extension « Diapositives » puis se dégrise ; **au démarrage**, l'app ouvre le ★ puis
   le fichier le remplace (un document, une grille de trois lignes et deux colonnes, une présentation de deux diapositives et leur bande),
   sans nom ni modèle courant, avec la phrase « … importé. Nommez le modèle puis enregistrez-le. » ; **déjà ouverte** (appel `ouvrir`),
   elle pose sa question « Modifications non enregistrées » dans le panneau (sans « Enregistrer » : le modèle importé n'a pas de nom),
   « Annuler » ne change rien, « Ne pas enregistrer » ouvre le fichier, dans le même cadre non rechargé ; un fichier illisible
   (`faux.xlsx`) est dit par l'app, qui garde son document, sans question ni phrase de GFS ; l'explorateur se ferme et GFS ne dit rien
   à chaque fois, l'app n'ouvre aucun sélecteur de plus de toute la passe, et les imports n'écrivent rien dans le document (les modèles, les
   réglages de la vue).
2. [T] **choisir** : l'explorateur s'ouvre en mode choix, filtré par `types` (et `apps` si elle est donnée), parmi les types que
   les manifestes déclarent dans `actions.choisir`. Un fichier d'une app non installée est grisé, avec « Installer ». `titre`
   est un texte déjà traduit, montré par GFS. [T] **Construit et mesuré le 03/11** (point 7, `run-liens.mjs`) :
   - **La demande** : `types` est une liste de 1 à 16 noms, `apps` (facultative) de même, `titre` un texte, qu'une seule ligne montre,
     de 120 signes au plus. Une forme hors règle est refusée (`GFS_REFUSE`) avant que rien ne s'ouvre ; sous le niveau complet,
     `GFS_ACCES` ; un second `choisir` pendant le premier, `GFS_REFUSE` (le premier continue). L'explorateur ne montre que les
     fichiers dont le type est demandé **et** offert par leur app (`actions.choisir`) : dans Publipostage+, un e-mail ou une macro
     ne se désigne pas, une présentation, oui (`actions.choisir` : document, grille, présentation).
   - **L'explorateur en mode choix** : le titre est celui de l'app (sinon « Choisir un fichier »), précédé de l'icône du lien ;
     « Ouvrir » devient « Choisir » (le bouton principal), « Retour à l'app » (ex-« Fermer », renommé le 25/11) devient « Annuler », « Nouveau » est grisé et dit
     pourquoi ; la barre d'information explique le geste tant que rien n'est sélectionné ; la personne se déplace comme
     d'habitude (dossiers, recherche, filtre de type, vues). Un fichier d'une app non installée, ou d'une extension éteinte, est
     grisé comme partout, jamais caché : un double-clic ouvre la fenêtre des apps sur la bonne ligne, et le choix continue
     une fois la fenêtre fermée.
   - **La réponse** : `{ app, id, nom, type }` par le double-clic, Entrée sur le fichier sélectionné ou « Choisir » ; `id` est un
     texte et `nom` le nom du jour (« (sans nom) » à défaut). Annuler (« Annuler », Échap) rend `null`. L'explorateur se
     referme sur l'app, sauf s'il était déjà ouvert avant la demande. Si l'app qui demandait est retirée ou remplacée pendant le
     choix, il s'arrête sans rien rendre et l'explorateur redevient celui de toujours.
3. [D] **fermer** : GFS l'envoie à l'app active, avec `{ raison }`, avant qu'une autre app prenne sa place : `app` (la fenêtre des
   apps), `explorateur`, `nouveau`, `importer` ou `lire` (un fichier d'une autre app, depuis l'explorateur) et `lien` (un lien entre
   apps, point 7) ; il ne détruit son cadre qu'après `{ ferme: true }`. L'app **enregistre avant de répondre** (demande du porteur
   le 04/11 : « gérer les enregistrements automatiques en cas de swap d'app ou de fichier » ; la règle qui suit en est la lecture de GFS) : rien en attente, ou enregistrement
   automatique allumé, elle enregistre ce qui attend (et laisse finir une écriture en cours) puis répond `oui` sans question ; si
   l'écriture échoue, ou si l'enregistrement automatique est coupé et que des modifications attendent, elle pose sa propre question
   (Enregistrer, Abandonner, Annuler) : Enregistrer et Abandonner répondent `oui`, Annuler répond `non` et tout reste en place
   (l'explorateur est refermé pour que sa question se voie). **GFS ne ferme jamais tout seul** : sans réponse au bout de 10 secondes,
   ou si l'app répond par une erreur (une réponse qui n'est ni `oui` ni `non` en est une), une fenêtre de GFS nomme l'app et demande à
   la personne « Fermer quand même » (les modifications non enregistrées sont perdues) ou « Attendre » (sans réponse) / « Rester »
   (sur une erreur) ; « Attendre » suit la réponse de l'app quand elle vient. Une app qui ne connaît pas l'appel (`GFS_INCONNU`, la réponse
   que 5.1, point 3, demande à tout appel inconnu) part comme avant, sans question ; une app qui ne répond à rien, pas même `GFS_INCONNU`, fait
   attendre les 10 secondes puis la question de GFS ; une app qui n'a pas encore demandé son contexte n'a rien à enregistrer, GFS ne lui demande rien. Si
   la personne repart dans l'explorateur avant la réponse, la réponse tardive n'ouvre rien, et **GFS dit « tu restes » à l'app qui vient de répondre `oui`** (choix du porteur le 09/11 : « GFS le lui dit ») : l'appel `rester { raison }`, avec la raison du `fermer`, répond `{ repris: true | false }`. Une app qui a dit `oui` a pu lever son verrou et couper ce qui tournait (Automation+ : son exécution) : à `rester`, elle reprend ce qu'elle avait arrêté. GFS l'envoie à l'app qui a dit `oui` et que la personne garde (retour à l'explorateur avant la réponse, ou « Fermer quand même » puis retour), jamais à une app qui a dit `non` (elle n'a rien arrêté), ni à une app déjà remplacée ; une app qui ne connaît pas l'appel répond `GFS_INCONNU` et GFS n'ajoute rien (ni fenêtre, ni phrase, ni avertissement), `GFS_INACTIF` de même. GFS ne cherche pas la réponse `repris` pour la montrer à la personne. **Pas encore gardés** : le changement de
   la table de travail (4.5, point 7) et le retrait de l'app active du registre recréent le cadre sans « fermer ». **Le kit répond pour
   les apps qui s'en servent** : `GfsLink.onClose(fn)` (kit 0.9.0) rappelle `fn({ raison })` et rend l'`oui` ou le `non` de l'app ; `GfsLink.onStay(fn)` (kit 0.13.0) rappelle `fn({ raison })` à `rester` et rend vrai quand l'app a repris ; sans abonné, le
   kit répond `GFS_INCONNU` comme avant. [M] Mesuré le 04/11 dans un vrai Grist (faits vérifiés, section 29) ; « tu restes » mesuré le 09/11 (section 64).
4. [T] **installer** : GFS ouvre sa fenêtre d'installation à la ligne de l'extension ; rien ne se télécharge (7.3). L'app
   charge l'extension quand elle reçoit l'événement `extensions`.
5. [D] **inserer** : seule la forme du rendu et ses règles sont arrêtées ici ; le déroulement (GFS active l'app qui fournit au
   premier plan, la personne y choisit, GFS la ferme et rend le rendu) demande deux sous-cadres à la fois et s'écrit à l'étape 7.
   Le **rendu portable** est :

   ```json
   {
     "format": "svg",
     "donnees": "<svg …>",
     "largeur": 640,
     "hauteur": 360,
     "texteAlternatif": "…",
     "source": { "app": "bi", "id": "7", "type": "tuile", "version": "1.2.0" }
   }
   ```

   `format` vaut `svg`, `png` (données en base64) ou `valeur` (`donnees` est alors une valeur JSON simple, sans dimensions).
   L'app qui reçoit garde le rendu **et** `source` ; sans l'app source, le rendu reste affiché et sa mise à jour est
   grisée. Taille maximale : à fixer à l'étape 7.
6. [T] Une app qui reçoit un rendu ne charge jamais le code de l'app qui l'a produit, et **traite `donnees` comme une donnée
   non fiable** : un SVG s'affiche par `<img src="data:image/svg+xml…">` (ou un canevas), jamais en l'insérant dans la page,
   car un SVG inséré exécute ses scripts.
7. [T] **Lier un fichier d'une autre app** (demande de Tuesday, 02/11 ; **construit le 03/11** : le courtier a `choisir` et `ouvrir`
   côté app, le kit 0.3.0 les offre par `GfsLink.choose` et `GfsLink.openFile`). L'app qui lie garde la clé `{ app, id, type }`
   que rend `choisir` ; le nom reçu n'est qu'une étiquette, celle du moment du choix. Un fichier renommé garde son `id` : `ouvrir`
   l'ouvre sous son nom du jour. Un fichier disparu, ou une app non installée, n'efface jamais le lien : l'app le montre grisé, avec la
   raison, et la personne le retire ou le refait. Relire le nom à l'ouverture serait un champ de plus dans la réponse de `ouvrir`
   (additif) : seulement si une app le demande. Consignes 002 et 005 à Tuesday.
   - **`ouvrir` depuis une app** : `{ app, fichier: { id, type }, raison? }` ; `id` est un texte (un nombre est pris comme tel), `raison`
     ne peut valoir que `lien` (GFS donne lui-même la raison à l'app visée : `lien`, 5.2 point 3). Les refus ont leur code (3.6) :
     `GFS_REFUSE` (forme, ou type absent de `actions.ouvrir` de l'app visée), `GFS_ACCES`, `GFS_INTROUVABLE` (app inconnue, ou fichier
     que la table de l'app visée ne contient plus : GFS le dit à la personne, « Sonde O n'a plus ce fichier : le lien ne peut pas
     s'ouvrir », l'app qui appelait reste ouverte et garde son lien), `GFS_ANNULE`, `GFS_INACTIF` (l'app qui appelait n'est plus l'app active).
   - **La ligne est relue** dans la table de l'app visée à chaque appel (pas la liste de l'explorateur, qui peut dater) : un fichier
     ajouté depuis s'ouvre, un fichier retiré dit son absence.
   - **Une app non installée** (ou un type d'une extension éteinte) : la fenêtre des apps s'ouvre sur sa ligne, l'appel attend ; la personne
     coche puis ferme la fenêtre, et le fichier s'ouvre ; elle ferme sans cocher, et l'app reçoit `GFS_ANNULE`, rien ne s'ouvre.
   - **L'app visée** devient l'app active et reçoit l'ouverture (`ouverture.raison: "lien"`) à son premier `contexte`, celle qui
     appelait s'en va (une seule app à la fois, 1.4) : sa promesse ne se règle donc pas, son cadre n'existe plus. **GFS lui envoie
     « fermer » d'abord** (point 3, `raison: "lien"`) : elle enregistre ou pose sa question avant de partir ; si elle répond `non`
     (ou si la personne reste), rien ne s'ouvre et l'appel `openFile` rend `{ ouvert: false }`. Si l'app visée est
     celle qui appelle, elle reçoit l'appel `ouvrir` de GFS (point 1) et sa réponse `{ ouvert }` revient à l'appelante, après sa
     question d'enregistrement s'il y en a une. Une app qui ne connaît pas encore l'ouverture d'un fichier précis
     (`ACCEPTS_OPEN`, provisoire) s'ouvre sur son modèle habituel avec la phrase provisoire de GFS.
   - [M] **Mesuré le 03/11** dans un vrai Grist, à 700 × 400, à la vraie souris et au vrai clavier, en français et en anglais, en clair
     et en sombre : avec les sondes Q (qui appelle) et O (dont les fichiers se lient), 33 vérifications dans chacune des quatre
     combinaisons (`run-liens.mjs`) ; avec **la vraie Publipostage+** (`run-liens-publipostage.mjs`, 12 vérifications dans chacune) :
     seuls les documents, les grilles et la présentation se listent, la présentation grisée jusqu'à ce que la personne coche
     « Diapositives » dans la fenêtre que le double-clic ouvre sur sa ligne, la grille et la présentation désignées s'ouvrent dans
     l'app, qui ne dit pas « Ouvert depuis l'explorateur » (la raison est `lien`) ; avec **le vrai client du kit**
     (`run-liens-kit.mjs`, 12 vérifications dans chacune) : `GfsLink.choose` rend la clé, `null` à l'annulation, `GFS_REFUSE` sans type ou pendant
     un autre choix, `GfsLink.openFile` rejette un fichier disparu par `GFS_INTROUVABLE` et ouvre l'app visée.

8. [T] **Lire un fichier que GFS garde** (demande du porteur du 03/11, lot 2 de l'étude PDF ; **construit et mesuré le 03/11**).
   `actions.lire` (2.7, point 5) dit quelles apps lisent quel type. Devant un fichier gardé (6.6), GFS prend la première app prête
   qui le lit :
   - **Le geste** : « Lire » est le geste principal (le bouton du pied, Entrée, le double-clic, le premier article du menu de la
     ligne) ; « Télécharger » passe dans le menu ; la barre d'information dit « S'ouvre dans <app> ». Quand aucune app ne lit le
     type, rien ne change (6.6, point 7).
   - **Grisé, jamais masqué** : l'app n'est pas installée, l'extension qui lit est éteinte, ou l'app ne reçoit pas encore le fichier
     (`ACCEPTS_OPEN.<app>.lire`, la ligne provisoire de `fichier`, `nouveau` et `importer`, qui passe à `true` quand le `GFS-ETAT.md` de
     l'app dit la consigne faite et que GFS l'a rejouée). « Lire » reste là, grisé, et la barre dit ce qui manque ; au clic, la
     fenêtre « Apps et extensions » s'ouvre sur la ligne qui le débloque (l'app, puis l'extension), ou la phrase « <app> ne lit pas
     encore les PDF de GFS : télécharge-le pour l'ouvrir » est dite, sans fenêtre. GFS n'ouvre jamais une app qui ne sait pas le
     recevoir : elle prendrait `fichier: null` pour un « Nouveau », ouvrirait un modèle vierge, et le PDF serait perdu sans un mot.
   - **L'ouverture** : GFS télécharge **lui-même** le PDF par le cadre d'envoi (6.6, point 5), en fait un `File` à son nom, et ouvre
     l'app avec `{ fichier: null, type: "pdf", dossier, raison: "lire", lecture: { id, fichier } }` (5.2, point 3), dans la réponse à
     `contexte` ou, quand l'app est déjà ouverte, par l'appel `ouvrir` (point 1). L'app ne reçoit aucun jeton et n'appelle jamais
     l'API de Grist pour cela. Le fichier part une seule fois. Si le transfert échoue, la phrase le dit (« « Facture.pdf » n'a pas pu
     être ouvert : le serveur Grist n'a pas répondu… »), l'explorateur reste ouvert et l'app n'est pas touchée.
   - **Ce que l'app fait** : elle lit `lecture.fichier` comme tout fichier choisi (`arrayBuffer()`), charge pdf.js par la bibliothèque
     `pdfjs` que GFS lui donne (2.6, point 12 ; extension « Lecture de PDF »), le montre dans son mode Lecture, et répond `{ ouvert: true }`
     quand le PDF est ouvert, `{ ouvert: false }` quand la personne annule ou que le fichier est refusé. **Elle garde `lecture` dans son
     `normalizeOpening`** : le kit jusqu'à sa version 0.6.0 et le `gfs-link.js` de Publipostage+ ne gardent que `fichier`, `type`, `dossier`, `raison` (et
     `importation` pour le second) et laisseraient tomber le fichier ; le kit garde `lecture` depuis sa version 0.7.0. Elle ne renvoie jamais les octets à GFS.
   - **Ce que l'app garde sur ce PDF** (demande du porteur du 03/11, lot 4 de l'étude PDF : des commentaires dans le mode Lecture de
     Publipostage+ ; consigne 045 ; **rien n'est construit chez GFS**). C'est à l'app : ses fils vivent dans ses tables (6.1), accrochés à
     `lecture.id`, et GFS n'en garde aucun, n'écrit jamais la table d'une app (3.3, point 3) et ne les voit pas. La clé ne change ni au
     renommage ni au remplacement (6.6, point 3) ; « Garder les deux » donne un autre fichier, donc une autre clé. Quand GFS met un fichier à la
     corbeille ou le supprime pour de bon (6.6, points 7 et 10), il ne le dit à aucune app : ses fils restent dans la table de l'app, et l'app ne
     les efface pas d'elle-même ; restauré, le fichier garde son identifiant, donc sa clé, et ses fils reviennent avec lui. Les règles d'accès de ces lignes (sans `ModeleId`) attendent l'étape 5 (11.7, point 3). Le guide dit le reste (point 18).
   - **Une pièce jointe de Grist se lit aussi** (demande du porteur du 08/12, « au double-clic, juste les ouvrir » ; réponse « le lire dans Publipostage+ » ;
     dossier « Pièces jointes de Grist », lecture seule : faits vérifiés 264 à 266) : dans ce dossier, le double-clic, Entrée et le bouton du pied sur un PDF (ou une pièce sans nom, que son contenu
     juge : il doit commencer par `%PDF-`) font le même geste, avec la même app, le même grisé et les mêmes phrases ; « Télécharger » reste dans le menu de la
     ligne, avec « Atelier PDF ». GFS télécharge la pièce lui-même (le jeton qui peut écrire si le serveur refuse l'autre, fait 266), en fait un `File` à son nom (`.pdf`
     ajouté à une pièce sans nom) et ouvre l'app avec **la même ouverture**, sauf deux champs : `lecture.id` est le numéro de la pièce chez Grist **en négatif, écrit comme
     un texte** (`"-12"` : un identifiant de fichier que GFS garde est fait de chiffres et de lettres, sans « - », donc une pièce ne se confond jamais avec un PDF de GFS ;
     la clé ne change pas tant que la cellule garde la pièce) et `dossier` est la racine (`""`) : le dossier « Table/Colonne » de la vue n'est pas un dossier de GFS. Aucune
     ligne n'est écrite, aucune table créée, et la pièce ne va pas dans « Ouverts ». **Une app qui accroche ses fils à `lecture.id` n'a rien à changer** tant qu'elle traite
     la clé comme un texte opaque ; elle ne suppose pas qu'elle est celle d'une ligne de `GFS_Fichiers` (consigne 125). Une pièce qu'aucune app ne lit (une image, un
     tableur) se télécharge comme avant, au double-clic. [M] Mesuré le 08/12 dans un vrai Grist 1.7.19, à 700 × 400, en français clair et en anglais sombre
     (`prototype/labo/run-pj-lire.mjs`, 29 vérifications) avec la sonde Y : « Lire » grisé avant l'app (la barre dit ce qui manque, le double-clic ouvre « Apps et
     extensions » sur sa ligne), puis le double-clic et Entrée ouvrent la sonde, qui reçoit un vrai `File` de même empreinte que la pièce du serveur, la clé `"-1"`
     et la raison `lire` ; l'app déjà ouverte reçoit l'appel `ouvrir` avec une autre clé ; la même pièce rouverte garde la sienne ; rien n'est écrit ; un refus du
     serveur est dit.
   - [M] **Mesuré le 03/11** dans un vrai serveur Grist 1.7.19 (Docker), à 700 × 400, à la vraie souris et au vrai clavier, en français
     clair et en anglais sombre (`prototype/labo/run-lire.mjs`, 43 vérifications dans chacune, aucune en échec), avec la sonde Y
     (`labo/sondes/y-lire-pdf/`), qui fait ce que fera Publipostage+ : le labo seul la range dans `ACCEPTS_OPEN`. Avant l'app, « Lire »
     est grisé, la barre demande l'app, un clic ouvre la fenêtre sur sa ligne, puis sur celle de l'extension (la copie de GFS est le
     seul mode de pdf.js, le CDN est grisé avec sa raison). L'app prête, « Lire » ferme l'explorateur et l'app reçoit **un vrai `File`**
     (`instanceof File`, nom, taille, type `application/pdf`, mêmes octets : même empreinte SHA-256 que le PDF choisi) **dans un cadre sans
     `allow-same-origin`** ; pdf.js 6.5.438 se charge par la source que GFS donne (la copie de GFS, empreinte `sha384`, un
     `<script type="module">` sous `script-src 'self'`, aucune violation de politique) ; le PDF de trois pages s'ouvre, son texte
     (accents compris) et son encre sont là, la couche de texte porte le même texte et un double-clic y sélectionne un mot ; la page suivante
     se tourne à la souris et à la flèche droite ; **l'app déjà ouverte reçoit l'appel `ouvrir`** (raison `lire`, même cadre non rechargé)
     et lit le second PDF ; Entrée et le double-clic lisent ; « Télécharger » du menu rend le PDF octet pour octet ; **lire n'écrit rien dans
     le document** (mêmes lignes, mêmes pièces jointes, mêmes tables) ; un transfert refusé est dit en mots et n'ouvre rien ; avec
     `lire: false`, « Lire » reste grisé, la phrase « ne lit pas encore » est dite au clic, sans fenêtre ni app ouverte ; les textes du pied
     et de la barre tiennent la charte (4,5:1) ; aucune erreur ni avertissement en console. **Non mesuré** : Firefox, l'instance de la
     DINUM, un PDF protégé par un mot de passe, un PDF de centaines de pages, la vraie Publipostage+ (mesurée le 04/11, ci-dessous).
   - [M] **Mesuré le 04/11 avec la vraie Publipostage+** (`3064a29`, extension `lecture-pdf` déclarée dans le manifeste de GFS, `ACCEPTS_OPEN.publipostage.lire`
     à `true` : consigne 044), dans un vrai serveur Grist 1.7.19 (Docker), à 700 × 400, à la vraie souris et au vrai clavier, en français et en
     anglais, en clair et en sombre (`prototype/labo/run-lire-publipostage.mjs`, 33 vérifications dans chacune des quatre passes, aucune en échec).
     Avant l'extension, « Lire » est grisé (« Demande l'extension Lecture de PDF »), un clic ouvre la fenêtre sur la ligne de l'extension, la copie de GFS
     est le seul mode de pdf.js. Cochée, « Lire » ouvre l'app : **au premier démarrage d'un document neuf, la question « Créer les tables du widget dans
     ce document ? » est celle de l'app** (une fois, GFS n'en pose aucune) et ses quatre tables naissent ; l'app tient `lecture.id` (l'identifiant que GFS
     a donné au PDF), montre le PDF dans son mode Lecture (coin d'état « PDF « Facture.pdf » : 3 pages. »), première page dessinée (de l'encre, du texte
     noir), couche de texte avec les accents, pdf.js 6.5.438 de la copie de GFS (source, empreinte `sha384`, forme `module`, chargé sans refus) ; la
     molette et le clavier font défiler, la page 3 se dessine en approchant, un double-clic y sélectionne un mot ; **l'appel `ouvrir`** : même cadre non
     rechargé, le second PDF remplace le premier ; Entrée et le double-clic lisent ; « Télécharger » rend le PDF octet pour octet ; lire n'écrit rien dans
     les PDF de GFS ; aucune erreur ni avertissement en console, hors deux messages connus du labo (`KNOWN_MESSAGES` de `prototype/labo/lab-pdf.mjs`). **Un navigateur ancien** : pdf.js 6 attend `getOrInsertComputed` de Map et de WeakMap
     (Chrome et Edge 145, Firefox 144, Safari 26.2 ; le Chromium du cloud, 141, ne les a pas : le labo les pose, `LAB_NAVIGATEUR_ANCIEN=1` ne les pose pas) ;
     sans elles l'app dit « Ce navigateur est trop ancien pour lire un PDF : mettez-le à jour. », reste sur son modèle et GFS n'a rien de cassé (13
     vérifications). **Non mesuré** : Firefox, l'instance de la DINUM, un PDF protégé par un mot de passe, un PDF de centaines de pages.

9. [T] **Ranger un fichier que l'app a fabriqué** (demande du porteur du 03/11, lot 3 de l'étude PDF : « que des exports de Publipostage+ en
   PDF aillent directement se ranger parmi les fichiers, avec le choix d'écraser l'existant ou d'avoir une copie avec un (1) derrière le
   nom » ; **construit et mesuré le 03/11**). `actions.ranger` (2.7, point 6) dit quels types l'app donne à GFS. Elle ne reçoit aucun
   jeton et n'écrit jamais ce que GFS garde (6.6) : elle donne les octets et un nom, GFS les écrit. Le niveau d'accès de l'app, même
   `none`, n'y change rien.
   - **L'appel** : `ranger { fichier, nom, type?, lot?, suivants?, dossier? }`. `fichier` : un `File` ou un `Blob` fabriqué dans le cadre
     de l'app (les octets passent par la copie du message) ; `nom` : le nom pour GFS, de 1 à 200 signes (un « .pdf » manquant est
     ajouté, un retour à la ligne devient une espace) ; `type` : `pdf`, le seul que GFS garde et celui qu'il prend sans mention ; `lot` : un
     texte de 1 à 64 signes qui nomme un export en lot ; `suivants` : un entier de 0 ou plus, combien de fichiers l'app rangera encore après
     celui-ci ; `dossier` : un chemin de 200 signes au plus (normalisé comme celui de l'explorateur : « Factures/2026 »), le dossier de la
     personne où va un fichier **nouveau** (un fichier remplacé garde sa place). Une demande hors de ces formes, un type que
     `actions.ranger` ne déclare pas, un fichier vide ou qui ne commence pas comme un PDF (6.6, point 4) : `GFS_REFUSE`, avec la raison en
     mots, avant que rien ne s'écrive.
   - **La réponse** : `{ statut, id, nom }`. `ajoute` : le fichier est nouveau ; `remplace` : le fichier de ce nom a pris le contenu (même
     `id`, même nom, même place) ; `copie` : le nom était pris et la personne a gardé les deux, `nom` est celui de la copie
     (« Facture (1).pdf ») ; `ignore` : la personne n'en veut pas, `id` et `nom` sont `null` et rien n'est écrit (ce n'est pas une
     erreur). `id` est l'`Identifiant` du fichier (6.6) : la clé où l'app peut accrocher ce qu'elle garde.
   - **Ce que la personne voit** : la fenêtre « Ce nom est déjà pris » de 6.6, point 3, et rien d'autre. Elle **nomme l'app** (« <app>
     range un fichier dans GFS, mais GFS garde déjà un fichier « Facture.pdf ». Que faire du nouveau ? » ; le nom est celui du manifeste
     dans la langue de la personne, jamais un texte du message), décrit le fichier gardé, et propose Garder les deux (le clavier y est),
     Remplacer et Annuler (« le nouveau n'est pas rangé dans GFS »). Échap vaut Annuler ; un clic à côté ne ferme rien (décidé le 09/11). **GFS ne dit rien par-dessus
     l'app**, ni phrase ni notice : c'est l'app qui rend compte, dans son coin d'état, de ce que dit la réponse ou l'erreur.
   - **Un export en lot** : les fichiers d'un même export portent le même `lot` et chacun son `suivants` (11, 10… 0). Tant qu'il en reste,
     la fenêtre offre la case « Faire pareil pour les suivants » : cochée, la réponse (Remplacer, Garder les deux ou Annuler) vaut pour
     les noms pris suivants du lot, sans nouvelle fenêtre. Le dernier fichier (`suivants: 0`) n'offre pas la case, et un fichier sans
     `lot` est seul. GFS ne retient que le dernier lot de l'app active : un autre nom de lot, ou une autre app, repart de zéro. Ce qui vaut
     pour tout le lot : la réponse cochée, la table refusée, le rangement refusé.
   - **Une fenêtre à la fois** : les dépôts passent l'un après l'autre, dans l'ordre des appels, même lancés ensemble ; un second fichier
     du même nom attend le premier et voit son résultat (copie « (1) »). Une app qui n'est plus l'app active quand son tour vient reçoit
     `GFS_INACTIF`, sans rien écrire. Pas de délai (5.1, point 4) : la personne répond quand elle veut.
   - **Les accords et les échecs** : la table `GFS_Fichiers` n'existe pas encore : GFS demande l'accord de la personne (6.6, point 1 ; la
     fenêtre dit que les apps y rangent aussi). Refusée, rien n'est créé : l'app reçoit `GFS_ANNULE`, et les fichiers suivants du même
     lot aussi, sans nouvelle question. Un document en lecture seule : `GFS_LECTURE_SEULE` ; ouvert sans l'accès complet : `GFS_ACCES` ;
     rien ne s'écrit. Le serveur Grist qui refuse le fichier (413) ou ne répond pas : `GFS_ECHEC`, avec la raison en mots, rien n'est
     écrit, et le dépôt suivant n'est pas bloqué. Un rangement dans un dossier qui échoue ne perd pas le fichier : il est gardé, à la racine.
   - **`Origine`** (6.6) : la ligne dit l'`id` de l'app qui l'a rangée, pris à la session de l'app et jamais à un champ du message (5.1,
     point 5) ; un fichier remplacé garde son `Origine`.
   - **Dans l'app seule** : l'app télécharge son fichier comme avant, et grise « Ranger dans GFS » avec le texte commun (guide des apps,
     section 5). Une impression par le navigateur ne fabrique pas de fichier : elle ne se range pas. Un GFS plus ancien répond
     `GFS_INCONNU` : l'app le dit et télécharge.
   - [M] **Mesuré le 03/11** dans un vrai serveur Grist 1.7.19 (Docker), à 700 × 400, à la vraie souris et au vrai clavier, en français
     clair et en anglais sombre (`prototype/labo/run-ranger-pdf.mjs`, 62 vérifications dans chacune, aucune en échec), avec la sonde Z
     (`labo/sondes/z-ranger-pdf/`), qui fait ce que fera Publipostage+ : le labo seul la range dans `ACCEPTS_OPEN`. **La même mesure avec le
     vrai client du kit 0.7.0** (`LAB_KIT=1`, la sonde Z kit, `GfsLink.deposit` du sous-module `prototype/kit` : 62 vérifications dans
     chacune, aucune en échec) rend les mêmes réponses et les mêmes codes. Sans la table, GFS
     demande l'accord avant tout et refuse proprement (rien n'est créé, `GFS_ANNULE`, trois fichiers d'un lot refusés sans seconde
     question). Accordée, **le `File` fabriqué dans le cadre isolé de l'app** (sans `allow-same-origin`) **est celui que Grist garde,
     octet pour octet** (même empreinte SHA-256, type `application/pdf`) ; la ligne dit l'identifiant rendu, le nom, la taille, l'app
     dans `Origine` et la date du jour ; l'app reçoit `{ statut: ajoute, id, nom }` et GFS ne dit rien par-dessus elle ; la liste de
     l'explorateur montre le PDF. Le dossier donné (` Factures // 2026/ `) devient « Factures/2026 », sans favori. Un nom pris : la
     fenêtre nomme l'app, décrit le fichier gardé, tient dans le panneau, ses textes tiennent la charte (4,5:1), le clavier est sur « Garder
     les deux », rien n'est écrit avant la réponse ; **Remplacer** garde l'identifiant, la ligne et le dossier et prend le contenu
     (`remplace`), **Garder les deux** crée « Facture (1).pdf » (`copie`) sans toucher à l'ancien, **Annuler**, Échap et un appui à côté
     rendent `ignore` sans rien écrire. Un lot de cinq fichiers dont trois noms sont pris : une seule fenêtre quand la case est cochée
     (au clavier : Tab, Espace, Tab, Tab, Entrée), « Annuler » avec la case passe les noms pris et range les autres, un nouveau lot ne
     reprend pas la réponse de l'ancien, le dernier fichier n'a pas de case. Deux dépôts lancés ensemble : une seule fenêtre, `[ajoute,
     copie]` dans l'ordre. Des demandes hors règle (un contenu qui n'est pas un PDF, un fichier vide, un type non déclaré, un texte à la
     place du fichier, pas de fichier, un nom vide, un lot vide) : `GFS_REFUSE` avec la raison, rien d'écrit, aucune fenêtre. Un envoi qui
     échoue (413, réseau coupé) : `GFS_ECHEC` avec la raison en mots, puis le dépôt suivant réussit. Aucune erreur ni avertissement en
     console. **La vraie Publipostage+** (`6a22dee`, sa consigne 043 faite) **est mesurée le 04/11** : son manifeste dans GFS déclare
     `actions.ranger: ["pdf"]` (sans cette ligne GFS répond `GFS_REFUSE` et l'app télécharge en le disant), et son menu « Destination du
     PDF » range un PDF seul (la table naît avec l'accord de la personne), une copie « (1) », un remplacement, un refus, le PDF téléchargé
     et rangé avec les mêmes octets, et une archive de trois PDF (un `ranger` par PDF sous le nom de son entrée de l'archive, une seule
     fenêtre pour trois noms pris) : `labo/run-ranger-publipostage.mjs`, 38 vérifications dans chacune de quatre passes (faits vérifiés,
     section 33). **Non mesuré** : Firefox avec la vraie app, l'instance de la DINUM, un PDF de plus de 12 Mo, le refus de créer la table
     du rangement (essais sous Node seulement : elle existe dès qu'une app est installée).

10. [T] **Mettre à la corbeille un fichier qui tient à plus qu'une ligne : `supprimer`** (demande du porteur du 04/11 : « tout se fait depuis
   l'explorateur, pour toutes les apps » ; **construit et mesuré le 04/11**, pour Form+, que GFS ne sait pas fermer seul : un formulaire est une
   ligne, sa section de formulaire, sa table de réponses et son lien public). Le manifeste déclare `suppression.appel: true` (2.4) ; l'appel part de
   GFS vers **l'app active seulement**, celle du fichier : `supprimer { fichier: { id, type }, raison }` (`id` : l'identifiant du fichier
   (point 1 de 2.4), `type` : sa valeur de `colonnes.type` ; `raison` vaut `corbeille`, la seule). L'app répond `{ fait: true }` quand ce qui est
   public est fermé (elle a fini d'écrire), `{ fait: false, dit }` quand elle ne peut pas, ou une erreur. `dit` est une phrase d'une ligne, de
   200 signes au plus (le reste est coupé, les retours à la ligne deviennent des espaces) : GFS l'ajoute à la sienne.
   - **L'ordre** : la table `GFS_Corbeille` est accordée **avant** l'appel (6.7, point 1) : un lien n'est jamais fermé pour un fichier que GFS ne
     peut pas garder ; la ligne est relue après la réponse ; puis **un seul lot** (`AddRecord` dans `GFS_Corbeille`, `RemoveRecord` dans la table
     de l'app). `{ fait: false }` : rien n'est écrit, la phrase de l'app est dite (vide : GFS dit seulement qu'il n'a rien fait). Ce que l'app
     garde ailleurs (la table de réponses, les sections) n'est pas suivi : restaurer remet la ligne, la personne republie à la main.
   - **L'app n'est pas là** : seule l'app active répond. Quand l'app du fichier n'est pas ouverte, ou n'a pas encore dit « prête » (4.2,
     point 3), l'article « Mettre à la corbeille » est **grisé, jamais masqué**, et un clic dit « Ouvre <app> pour … » (`trash.openApp`).
     Si l'app disparaît pendant l'attente : `GFS_INACTIF`, dit « <app> s'est fermée avant de répondre » ; si elle ne connaît pas l'appel :
     `GFS_INCONNU`, dit « <app> ne sait pas encore faire ce geste » ; **sans réponse au bout de 20 secondes**, GFS ne l'attend plus, n'écrit rien
     et dit « <app> ne répond pas » (une réponse tardive n'écrit rien).
   - **Ni restaurer, ni supprimer pour de bon, ni vider la corbeille** n'appellent l'app (6.7) : le lien est fermé depuis la mise à la corbeille.
   - **Dans l'app seule** : sans objet ; l'app garde sa propre gestion de ses formulaires.
11. [T] **Copier un fichier qui tient à plus qu'une ligne : `dupliquer`** (même demande ; **construit et mesuré le 04/11**). Le manifeste déclare
   `copie.appel: true` (2.4) ; l'appel part de GFS vers l'app active : `dupliquer { fichier: { id, type }, nom }`, où `nom` est **le premier
   nom libre** que GFS a calculé (« Inscription (1) »). L'app copie le fichier en entier, sous ce nom, et répond `{ id, nom?, dit? }` : `id`
   est l'identifiant de la copie (un nombre ou un texte, pris comme texte), `nom` seulement si elle l'a changé, `dit` une phrase (200 signes
   au plus). Une réponse **sans `id`** (`{ dit }`) : l'app n'a rien copié, GFS dit sa phrase et ne range rien. **La copie n'est pas publiée**
   (un lien public reçoit des réponses de n'importe qui : l'app ouvre une copie fermée et le dit dans `dit`) ; GFS n'écrit rien dans la table de
   l'app, relit la liste, range la copie dans le dossier de l'original (6.4) et lui donne le clavier. Les mêmes cas qu'au point 10 : grisé et
   « Ouvre <app> pour dupliquer … » (`copy.openApp`) quand l'app n'est pas ouverte, `GFS_INACTIF`, `GFS_INCONNU`, 20 secondes sans réponse.
   [M] **Mesuré le 04/11** (faits vérifiés, section 34) dans un vrai Grist, avec la sonde ZF (`labo/sondes/zf-composite/`) qui répond comme
   Form+ et le vrai manifeste : `labo/run-composite.mjs`, 38 vérifications en français clair et en anglais sombre, aucune en échec (la table
   accordée avant l'appel, un seul lot, la phrase de l'app, `{ fait: false }`, l'app muette, la restauration au même numéro, la copie qui prend
   le clavier, la plus longue phrase dans le panneau de 700 × 400). **Avec la vraie Form+ (mesuré le 07/11,
   faits vérifiés 58)** : ses consignes 020 et 021 faites (`7057309`, `GfsLink.onDelete` et `GfsLink.onDuplicate` du kit 0.10.0), GFS déclare `suppression: { ligne: true,
   appel: true }` et `copie: { appel: true }` dans `manifestes/form.json` et rejoue les deux gestes avec elle (`labo/run-composite-form.mjs`, grist-static, 25 vérifications en
   français clair et en anglais sombre, aucune en échec) : la copie est un formulaire de la liste, sa section à elle, son lien fermé, SA table de réponses vide
   (`<table>_copie`) ; la corbeille ferme le lien avant que la ligne parte ; restaurer remet la même ligne, le lien reste fermé. **Non mesuré** : Firefox avec la
   vraie app, le Grist de la DINUM, un formulaire publié par le geste « Publier » de l'app (l'essai pose `shareOptions` à la main), la copie d'un formulaire dont une
   question écrit dans une autre table que la principale (limite connue de l'app : cette table reste partagée avec l'original). **La table de la copie est créée sans
   fenêtre d'accord** (guide, règle 4) : question posée à l'app (consigne Form+ 026).

12. [D] **Joindre un fichier à la cellule « Pièces jointes » d'une ligne : `joindre`** (demande du porteur du 06/11 : « enregistrer le PDF généré
   en pièce jointe dans la ligne Grist » ; **le porteur a choisi « GFS joint lui-même » le 06/11**, à la carte « Laisser Publipostage+ joindre
   le PDF d'une ligne à sa cellule ? » : l'app n'a pas de jeton d'écriture, et lui confie les octets comme pour
   `ranger`). **Livré côté GFS le 06/11** (`prototype/js/broker/attach.js`, mesuré dans un vrai Grist, [M] ci-dessous) ; **GFS déclare `actions.joindre: ["pdf"]`
   dans `manifestes/publipostage.json` depuis le 07/11** (la page de l'app dit sa consigne 053 faite). **Où garder la colonne et le mode : « Dans la vue »**
   (carte du porteur, 07/11) : `pp_attach_column` et `pp_attach_mode` sont deux clés de `reglages` du manifeste de l'app, écrites dans la vue au geste
   de la personne comme toutes les clés de réglages (7.3), sans « Enregistrer » de Grist, partagées par tous ceux du document [M, faits vérifiés 54].
   Les [Q] attendent le porteur.
   - [D] **Déclaration** : `actions.joindre` (2.7, point 7), la liste des types de fichier que l'app joint (`["pdf"]`). Sans elle, ou pour un
     autre type : `GFS_REFUSE`, rien d'envoyé.
   - [T] **L'appel** (app → GFS, sans délai) : `joindre { table, colonne, mode?, fichiers: [{ ligne, fichier, nom }] }`. `table` et `colonne` :
     les identifiants de Grist ; `ligne` : le numéro de la ligne (un entier d'au moins 1) ; `fichier` : un `File` ou un `Blob` fabriqué dans le cadre
     de l'app (les octets, jamais un jeton) ; `nom` : le nom que Grist garde (1 à 200 signes, « .pdf » ajouté s'il manque) ; `mode` : `remplacer`
     (**par défaut** : un fichier de même nom déjà cité par la cellule en sort, le nouveau prend sa place) ou `ajouter` (le fichier s'ajoute à la suite,
     même nom compris). Plusieurs entrées d'une même `ligne` vont dans la même cellule, dans l'ordre reçu (« un document par valeur » de
     Publipostage+). Au plus 200 entrées par appel [Q 1].
   - [T] **Ce que GFS vérifie avant d'envoyer quoi que ce soit** : la forme ; que le type est déclaré et que les octets sont ceux d'un PDF (comme
     `ranger`, point 9) ; que `table` est une table que le manifeste de l'app laisse **lire et écrire** (3.2 et 3.3 : ni `GFS_`, ni une table d'une
     autre app, ni `_grist_*`) ; que le document n'est pas en lecture seule ; que l'app est toujours l'app active. Un seul échec de ces contrôles
     refuse tout l'appel, avec son code : `GFS_REFUSE` (forme, type non déclaré, table, fichier qui n'est pas un PDF), `GFS_LECTURE_SEULE`,
     `GFS_INACTIF`. **La colonne** (elle existe, est de type `Attachments`, n'est ni une formule ni une colonne déclenchée) est vérifiée ensuite, **sans
     rien envoyer** : un défaut n'est pas une erreur de l'appel, c'est `probleme` (`absente` ou `inutilisable`) dans la réponse, chaque fichier est
     un échec du même mot.
   - [T] **Ce que GFS fait** : chaque fichier est envoyé à Grist par le cadre d'envoi de GFS (6.6, un jeton jeté aussitôt) ; puis **un seul lot**
     `BulkUpdateRecord` sur la table, écrit après tous les envois sur une **relecture de la colonne juste avant** (une pièce jointe que la personne
     a ajoutée entre-temps dans Grist n'est pas perdue) : la cellule vaut `['L', …numéros]`. GFS écrit comme la personne : les règles d'accès de
     Grist s'appliquent ; si elles refusent, la réponse porte `probleme: 'refus'` (jamais une erreur de l'appel). Les envois se font un fichier après
     l'autre : un envoi que Grist refuse arrête le lot, les fichiers pas encore envoyés sont des échecs du même mot, et **rien n'est écrit** si aucun
     fichier n'est parti. **Sauf la taille** (décidé le 06/11, question de Publipostage+ à sa 053) : un fichier que Grist trouve trop gros (413) est un échec à lui seul
     (`trop-gros`), les suivants partent et sont joints. Deux appels `joindre` de la même app se suivent l'un après l'autre (une file), un échec n'arrête pas la file. Une pièce jointe remplacée **n'est pas supprimée du document** : elle reste dans la liste
     des pièces jointes de Grist (mesuré le 03/11 pour un remplacement), la cellule ne la cite plus.
   - [T] **La réponse** : `{ colonne, probleme, joints, echecs }`. `probleme` vaut `null`, ou ce qui a arrêté tout le lot : `absente`
     (la colonne n'existe plus), `inutilisable` (elle n'est plus de type Pièces jointes), `refus` (Grist refuse : droits, règles d'accès), `injoignable` (le serveur ne répond pas), `echec` (autre). `joints` : `[{ index, remplace }]`, une entrée par
     fichier joint (`index` : sa place dans `fichiers`, `remplace` vrai quand il a pris la place d'un fichier de même nom). `echecs` : `[{ index, raison }]`
     pour les fichiers que GFS n'a pas pu joindre (`raison` : `ligne` quand la ligne n'existe plus, `trop-gros` quand Grist refuse la taille de ce fichier, ou l'un des mots de `probleme`). GFS ne dit rien par-dessus
     l'app : elle écrit ces phrases dans son coin d'état. Les vérifications qui échouent d'avance rendent plutôt un refus (`GFS_REFUSE`, `GFS_LECTURE_SEULE`,
     `GFS_INACTIF`) avec sa phrase.
   - [T] **Ce que la personne voit de GFS** : rien, pas de question. Le geste est celui qu'elle a fait dans l'app (la case « Joindre à la ligne » du menu
     Exporter, puis l'export) ; GFS n'ajoute pas de fenêtre à un geste qu'elle vient de faire [Q 2].
   - [T] **Dans l'app seule** : l'app joint par ses propres moyens (le jeton d'écriture que Grist lui donne, jeté après l'export) ou grise la case ;
     dans GFS elle ne demande jamais ce jeton (3.4, point 1). Un GFS plus ancien répond `GFS_INCONNU` : l'app le dit et garde son PDF téléchargé.
   - [Q] **1. Combien de fichiers par appel ?** 200 (le lot d'un export de ZIP) est proposé ; `ranger` en prend 64 par lot, un par appel.
     **2. Une question avant la première jointure d'un document ?** Défaut : non (le geste de la personne suffit, comme l'export lui-même) ; l'autre
     voie : la fenêtre « Joindre à la colonne … ? » une fois par document et par app, comme la publication d'un formulaire (3.3, point 9).
   - [M] **Mesuré le 06/11** dans un vrai serveur Grist 1.7.19 (image officielle, Chromium, fr clair et en sombre ; `prototype/labo/run-joindre.mjs`, 35
     vérifications, avec une sonde qui fabrique ses PDF dans son cadre isolé, comme le fera Publipostage+) : les octets que Grist garde sont ceux de
     l'app (même empreinte SHA-256, type PDF, le nom donné) ; `remplacer` retire de la cellule le fichier de même nom (casse ignorée), garde les autres et
     met le nouveau à la fin, **l'ancien reste dans la liste des pièces jointes du document** ; `ajouter` garde tout ; trois fichiers sur deux lignes
     dans un appel : l'ordre reçu est gardé dans chaque cellule ; une ligne supprimée : échec `ligne`, les autres sont jointes ; colonne absente, de type
     Texte ou à formule : rien n'est envoyé ni écrit ; table de GFS, table interne, contenu qui n'est pas un PDF, ligne qui n'est pas un numéro :
     `GFS_REFUSE` ; le réseau tombe : `injoignable`, rien n'est écrit, l'appel suivant réussit ; le serveur répond 413 : `trop-gros` pour ce fichier, `probleme` reste null (mesuré le 06/11 dans la nuit : les autres fichiers du lot, avant et après lui, sont joints, `run-joindre.mjs`, 37 vérifications) ; une pièce jointe
     ajoutée dans Grist **pendant** l'envoi reste dans la cellule, avant la nôtre ; une règle d'accès qui refuse d'écrire la colonne : Grist répond
     « Blocked by column update access rules », la réponse porte `refus`, aucune cellule ne change, et **Grist reconstruit le cadre de GFS** quand une règle
     d'accès change (l'app est alors à rouvrir). **Pas mesuré** : Firefox (aucune interface dans ce geste), l'instance de la DINUM, la vraie app de
     Publipostage+ (elle n'appelle pas encore `joindre`).

13. [D] **Ouvrir un modèle de départ : `modele`** (demande du porteur du 18/11, « Nouveau > Depuis un modèle » : les modèles que chaque app met à disposition, réunis dans une
   fenêtre ; **le porteur a choisi « Une galerie commune » le 18/11**, contre un sous-menu par app et contre l'ouverture de la galerie de l'app). **Construit côté GFS le
   18/11** ; Publipostage+ a déjà une galerie de 22 modèles (`templates-gallery/`), Slides+ seule et les autres apps n'en ont pas encore.
   - [D] **Déclaration** : le champ `modeles` du manifeste (2.2) nomme un catalogue rangé dans le dossier `modeles/` de GFS (`modeles/<id de l'app>/modeles.json`) ; l'app range
     le sien dans son dépôt (`modeles/modeles.json` et une vignette par modèle) et GFS le copie avec `outils/modeles.mjs`, comme les captures de la vitrine (guide, 1.2 point 23) :
     la politique de sécurité du contenu de GFS ne charge une image que de lui (`img-src 'self'`) et ne lit que lui (`connect-src 'self'`), donc **aucune adresse de plus**, et la
     fenêtre s'affiche même quand aucune app n'est ouverte (une seule app tourne à la fois, 1.4). Le catalogue est une liste d'entrées :
     `{ "id": "facture", "type": "document", "nom": { "fr", "en" }, "description": { "fr", "en" }, "etiquettes": [ { "fr", "en" } ], "vignette": "facture.webp", "extensions": [ "graphique" ], "tables": true }`.
     `id` : `[a-z0-9][a-z0-9._-]{0,63}`, unique dans le catalogue, jamais changé ni réutilisé (l'app retrouve son modèle par lui) ; `type` : un type de `actions.ouvrir` de l'app
     (l'icône, la couleur et l'extension du type viennent du manifeste, comme pour « Nouveau ») ; **une app sans type de fichier** (Automation+) n'écrit pas de `type` : GFS donne à ses entrées celui de `modeles.type` (2.2), et ce type porte l'icône et le mot de ses cartes ; `nom` : bilingue, 60 signes au plus ; `description` (facultative) : bilingue, 140 signes
     au plus ; `etiquettes` (facultatives) : des mots bilingues que la recherche lit ; `vignette` (facultative) : un fichier du dossier du catalogue (`.webp`, `.png` ou `.jpg`,
     240 × 320 px, 12 Ko conseillés), sans quoi la carte montre l'icône du type ; `extensions` (facultatif) : les extensions de l'app que le modèle demande **en plus** de celle de son
     type ; `tables: true` : le modèle vient avec des tables, que l'app peut créer dans le document après l'accord de la personne (la fenêtre le dit). Une entrée mal formée est écartée avec un avertissement, les autres restent.
   - [T] **L'ouverture** : `{ fichier: null, type, dossier, raison: 'modele', modele: { id } }` (5.2, point 3), rendue **une seule fois** comme les autres (au premier `contexte`, ou par l'appel
     `ouvrir` quand l'app tourne : elle pose d'abord sa question « Enregistrer / Abandonner / Annuler »). L'app ouvre un modèle **non enregistré** fait d'après le modèle `id`, comme son « Nouveau » :
     **GFS n'écrit rien dans le document et l'app non plus avant un geste de la personne**. Si le modèle crée des tables (`tables: true`), l'app demande l'accord de la personne avant d'en
     créer une (cahier 3.1) ; un refus ou « Annuler » rend `{ ouvert: false }`. Un `id` que l'app ne connaît pas, ou un type que sa garde refuse : rien n'est ouvert, `{ ouvert: false }`, **jamais
     un modèle vierge à la place**. `ouverture.modele: true` (2.2) dit que l'app le sait faire.
   - [T] **Le grisé, jamais masqué** : un modèle est grisé, avec sa raison dite au clic, quand GFS n'a pas l'accès complet, quand l'app n'est pas installée, quand l'extension de son type ou l'une
     de ses `extensions` n'est pas active (le clic ouvre la fenêtre « Apps et extensions » sur sa ligne) et quand l'app ne déclare pas `ouverture.modele` (« pas encore »). Une app sans `modeles`
     garde sa pastille de filtre, grisée « bientôt » ; un catalogue illisible aussi, avec la raison.
   - [D] **La fenêtre** (maquette du 18/11) : l'article « Depuis un modèle… » du menu « Nouveau », entre les types à créer et « Importer » ; une recherche (mots dans n'importe quel ordre, accents
     ignorés : le nom, la description, les étiquettes, le type et l'app), un filtre par app, une carte par modèle (vignette, nom, type, app), « Créer » qui ferme la fenêtre et ouvre l'app. Pas
     d'aperçu en grandes captures dans ce premier lot (celui de la galerie de Publipostage+ reste dans l'app).
   - [M] Mesuré le 18/11 dans un vrai Grist, à 700 × 400, à la vraie souris, en français et en anglais (`labo/run-modeles.mjs`, 18 vérifications) : une sonde qui déclare `ouverture.modele` et répond à `ouvrir` comme l'app, avec le catalogue de Publipostage+ (grisé « pas encore » tant que cette app ne déclare pas `ouverture.modele`) ; l'ouverture n'est rendue qu'une fois ; le grisé et « Voir dans Apps » ; sous Firefox (`test/modeles-firefox.mjs`, jouée par `test/interfaces-firefox.test.mjs` : 700 × 400, 520 et 400 px, clair et sombre, contraste 4,5:1, clavier). Le **kit 0.24.0** (`7aa030c`) garde `modele` dans l'ouverture : sans lui, `GfsLink.opening()` l'écartait comme toute clé inconnue. Le catalogue de Publipostage+ que GFS porte est **provisoire** (établi d'après sa galerie, consigne 075).
   - [D] **Un modèle d'automatisme sur une table qui porte déjà un automatisme** (choix du porteur, 18/11, « L'app demande ») : **l'app demande avant de remplacer** l'automatisme existant et rend `{ ouvert: false }` si la personne refuse (rien n'est ouvert ni écrit) ; GFS ne repère pas ces tables et ne grise pas le modèle pour cela. Les cinq modèles d'Automation+ sont déclarés (`modeles` et `modeles.type`, catalogue copié le 18/11) mais **restent grisés « pas encore »** tant que son manifeste ne dit pas `ouverture.modele` : sa copie du kit est en 0.13.0, qui écarte `modele` de l'ouverture (consigne 021).

14. [D] **Dire à GFS les appels que la politique de l'app bloque : `securite`** (demande du porteur du 18/11 : « une alerte si une librairie se met à faire un appel externe autre que les liens prévus dans la CSP », choix « alertes relayées par les apps » ; cahier 3.2.1 règle S8 et 3.2.2 ; faits vérifiés 135 ; kit 0.25.0). GFS ne voit un cadre d'app que de l'extérieur : une violation de politique (`securitypolicyviolation`) ne se lève que dans le cadre qui la subit (faits vérifiés 133). Le kit (`Violations.start()`, `violations-start.js`) l'écoute dans l'app et poste à GFS, **sans réponse attendue** (appel sans `id`, 5.1 point 2), deux sortes de corps :
    - `{ quoi: 'relais', kit: '0.25.0' }`, une fois au départ : le relais de cette app est actif pour la session ;
    - `{ quoi: 'bloque', directive, cible, source, disposition, fois }` : `directive` un nom de directive de la politique (`connect-src`, `img-src`, `script-src-elem`…) ou `autre` ; `cible` ce qui a été bloqué : **le nom d'hôte seul**, ou un mot du navigateur (`inline`, `eval`, `data`, `blob`, `self`…) ou `autre` ; `source` qui l'a demandé : `app` (le code de l'app), un nom d'hôte (une bibliothèque), `inconnue` ou `autre` ; `disposition` `enforce` (bloqué) ou `report` ; `fois` le compte (la même violation ne repart qu'à la 1re, 10e, 100e et 1000e fois).
    **L'app est tenue pour non fiable** (`js/broker/security-relay.js`) : chaque champ est réduit à cette forme fermée avant d'être gardé (un champ hors forme vaut `autre`), le compte est plafonné (99 999), au plus 50 alertes différentes par app, trois avis à la personne par app (et aucun pour `report`) ; **jamais d'adresse entière, de chemin ni de paramètres** (ni le kit ne les envoie, ni GFS ne les garderait) ; rien n'est écrit dans le document, rien ne survit à la session, rien ne s'affiche comme lien. Un message inconnu est ignoré, un appel `securite` n'a jamais de réponse (un refus n'apprendrait rien à un code piraté). **Cela informe, cela ne protège pas** : la protection est la politique de l'app, appliquée par le navigateur ; un code piraté peut taire son relais, et un appel que la politique permet ne lève aucun événement : la fenêtre « Dépendances » le dit. La fenêtre montre les alertes de la session et, dans la section de chaque app, « Relais actif depuis l'ouverture » ou « Aucun signal de relais reçu ».

15. [D] **Dire à l'app quelle est sa section : `section`** (décision du porteur du 24/11 : « Oui, GFS dit à l'app où il est », après qu'il a vu, dans un document de la DINUM sous Firefox, la fenêtre « Quelles lignes exporter ? » de Publipostage+ dire « Le widget ne sait pas quelle vue de la page lui est liée par « Sélectionner par » : plusieurs widgets de cette table ont la même adresse que lui » ; faits vérifiés 150 ; `js/broker/own-section.js`, `js/broker/view-options.js`, `locate`). **Pourquoi** : Grist ne dit pas à un widget quelle est sa section, et sous GFS toutes les sections de GFS portent **l'adresse de GFS** (5.2, `adresseWidget`). Une app qui retrouve la sienne dans `_grist_Views_section` par son adresse ne sait donc pas laquelle est la sienne dès que deux GFS partagent la table sans être liés à la même vue, ce que le lien automatique de GFS (4.5, point 8) rend fréquent : deux pages avec chacune leur grille et leur GFS, ce sont deux GFS liés à deux grilles. Ce que Grist dit déjà à l'app (`settings.linking`) ne suffit pas : les deux sont « reliés ». GFS, lui, retrouve sa section (la même recherche que pour écrire ses réglages, 7.3, point 4).
    - **Appel** (app → GFS) : `section`, sans argument (ceux que l'app donne sont ignorés : elle ne choisit pas la section). **Réponse** : `{ id }`, le numéro de la ligne de `_grist_Views_section` où GFS se trouve ; ou `{ id: null, raison }` quand GFS n'en est pas sûr : `acces` (GFS n'a pas l'accès complet au document, il ne lit pas les sections), `lecture-seule` (plusieurs GFS pareils sur la table et un document qui ne s'écrit pas : seule une marque le dirait), `inconnue` (aucune section reconnue, un brouillon posé dans la vue, une lecture refusée). Jamais une erreur : l'app qui ne reçoit pas d'identifiant garde sa conduite d'avant (Publipostage+ : la fenêtre qui dit qu'elle ne sait pas, et « Toute la table »). Une app qui lit un GFS plus ancien reçoit `GFS_INCONNU` : même conduite.
    - **Sûr, ou rien** : GFS ne rend un numéro que s'il est certain. Une seule section de la table à l'adresse de GFS : c'est elle, sans écrire. Plusieurs : une marque aléatoire est posée un instant dans chaque candidate et GFS relit ses propres réglages (7.3, point 4) ; celle qu'il voit est la sienne, les marques sont retirées. **Même une candidate seule qui s'accorde avec ce que Grist dit à GFS passe par la marque quand la table en porte d'autres** : un brouillon posé dans la section de GFS ferait coïncider ce que Grist lui dit avec une autre section, et rien n'est écrit ici qui le confirmerait par l'écho. La réponse est gardée pour la vie du cadre de GFS : la deuxième demande n'écrit rien. Les demandes passent dans la file des écritures de la vue, jamais deux à la fois.
    - **Ce que l'app reçoit, et pas plus** : l'identifiant d'une section. Ni le nom de sa table (une app dont `lit` ne couvre pas cette table n'apprend pas qu'elle existe : l'app compare `tableRef` de la section à ce qu'elle lit déjà), ni son titre, ni ses réglages. Il ne donne aucun droit : lire `_grist_Views_section` reste soumis au manifeste (3.2, `lit`), que Publipostage+ déclare déjà pour son export en lot.
    - **Ce que l'app en fait** (consigne GFS 097 à Publipostage+) : prendre cette section au lieu de « toutes les sections de la table à l'adresse de GFS », lire son lien (`linkSrcSectionRef`) et proposer par défaut « Celles de la vue « … » » ; la fenêtre ne dit « plusieurs widgets… » que quand GFS n'a pas pu répondre.
    - **Ce que cela écrit dans le document** : au plus une marque posée puis retirée dans chaque section de GFS de la table (mesuré, deux candidates : quatre écritures de section en 33 ms, aucune marque ne reste, aucune barre « Enregistrer », aucun cadre reconstruit), et seulement à la première demande de la session. **Une app seule, sans GFS, garde sa recherche par adresse** : seul GFS répond à cet appel.
    - **Mesuré** (24/11, labo grist-static 0.1.6, vraie Publipostage+ à `6fd6eec`, `labo/run-pp-vue-ambigue.mjs`) : deux pages, chacune avec sa grille et son GFS : Publipostage+ répond `ambiguous` ; l'appel `section` posté depuis son cadre rend 6 pour le deuxième GFS et 4 pour le premier, chacun lié à la grille de sa page ; un troisième GFS non relié rend 8 parmi trois candidates. [M]

16. [D] **Choisir une personne dans l'annuaire et en poser une dans l'app : `choisirPersonne` et l'ouverture `personne`** (demande du porteur du 25/11, « liens avec les autres apps, dans les deux sens » : « insérer depuis l'annuaire, ou choisir une personne depuis une app », scène 15 de la maquette du module Annuaire ; `js/broker/links.js`, `js/annuaire/annuaire-pick.js`, `js/broker/openings.js`). **Pourquoi** : une personne se saisit une fois, dans l'annuaire du document, et les apps s'y reportent (le destinataire d'un envoi, une liste de choix de formulaire, le responsable d'une tâche) sans copier la table des personnes ni en demander la lecture ; l'app ne reçoit que la personne qu'on lui désigne.
    - **La personne** (la même dans les deux sens) : `{ nom, email, titre, telephone, annuaire }`, des textes (vides quand l'annuaire ne les dit pas) ; `annuaire` est le nom de l'annuaire d'origine. **Jamais** d'autre champ de la fiche, de numéro de ligne, ni de table : l'app garde ce qu'elle a reçu, l'annuaire reste dans GFS (une app qui voudrait lire les personnes demande la lecture de leur table, 3.2, et la personne la lui accorde ou non).
    - **De l'app vers l'annuaire** (`choisirPersonne`, app → GFS) : `{ titre? }`, `titre` un texte déjà traduit de 120 signes au plus, que GFS montre dans sa fenêtre. L'app doit déclarer `actions.personnes.choisir` (2.7, point 8) : sinon `GFS_REFUSE`. GFS ouvre « Choisir une personne dans l'annuaire », une fenêtre à lui par-dessus l'app (qui reste en place, rien n'est fermé) : la liste des personnes des annuaires que **la personne lit** (ce que Grist lui montre : un sous-annuaire qu'elle ne lit pas n'y est pas), une recherche (mots dans n'importe quel ordre, accents et casse ignorés) et le choix de l'annuaire (« Tous mes annuaires » quand il y en a plusieurs : une adresse e-mail ne fait qu'une personne). **Réponse** : la personne choisie, ou `null` quand elle annule (« Annuler », Échap). Sous le niveau d'accès complet, `GFS_ACCES` ; un second `choisirPersonne` pendant le premier, `GFS_REFUSE` ; un document sans annuaire, ou une personne qui n'en lit aucun, **n'est jamais une impasse** (règle du porteur du 04/12) : la fenêtre le dit et propose « Créer un annuaire… » (la fenêtre « Nouvel annuaire » de GFS, comme `creerAnnuaire`, point 19) ; un annuaire sans personne propose « Ajouter des personnes… » (la fenêtre d'ajout de l'annuaire). Le geste fait, ou abandonné, la fenêtre de choix revient d'elle-même, et la réponse n'est `null` que si la personne annule. Un bouton que la personne ne peut pas prendre (elle n'administre pas le document, c'est une copie, le document est en lecture) reste là, grisé, et un clic dit pourquoi. Si l'app qui demandait est remplacée pendant le choix, la fenêtre se ferme sans rien rendre. Le **kit** l'enveloppe en `GfsLink.choosePerson({ titre })` (**kit 0.32.0**, `bdf0a6a`, 01/12 : les apps ne parlent pas au courtier directement).
    - **De l'annuaire vers l'app** (« Insérer dans… », GFS → app) : la fiche d'une personne a un bouton « Insérer dans… » dont le menu liste les apps qui déclarent `actions.personnes.inserer` (2.7, point 8), chacune avec les mots où elle pose la personne ; une app non installée y est grisée avec « Installer » (grisé, jamais masqué), une app qui ne déclare pas `ouverture.personne` (2.2) y est grisée « pas encore ». Le clic ouvre l'app comme tout lien (point 1 : la première se ferme avant, point 3) avec l'ouverture `{ fichier: null, type: null, dossier: '', raison: 'personne', personne }` (5.2, point 3) ; l'app active la reçoit par l'appel `ouvrir` (même forme), sans l'avoir demandée. **L'app pose la personne là où elle l'attend et le dit** ; ce qu'elle ne sait pas poser (une app sans l'endroit qu'elle a déclaré, un document qui ne s'écrit pas) elle le dit à la personne dans sa propre interface : GFS n'écrit rien pour elle.
    - **Ce que GFS n'écrit jamais** : l'annuaire ne reçoit rien de l'app (les deux sens ne portent que des personnes lues) ; aucune table n'est créée, aucun réglage de la vue n'est écrit. Le kit écarte aujourd'hui tout ce que `ouverture` ne nomme pas : **le kit apprend `personne`** (`GfsLink.opening()` et `onOpen`, comme `modele`, 5.2 point 3 ; **kit 0.32.0**, 01/12) : une app peut maintenant recevoir et demander une personne.
    - **Consignes** : seule Publipostage+ (109 : le destinataire d'un envoi) en reçoit une, parce qu'elle est dans l'alpha et qu'un destinataire est une personne (décision du porteur du 25/11 : « uniquement les apps de l'alpha, les autres plus tard ») ; Grist-BI, dans l'alpha, n'a pas de champ de personne à remplir. Les autres apps (Form+, Tuesday, Automation+) recevront la leur quand elles entreront dans le périmètre : le contrat est le même pour toutes. Tant qu'une app ne déclare pas `actions.personnes`, rien ne change pour elle.

17. [D] **Une personne de l'annuaire en Référence : `annuaires`, `table` et `ligne` de la personne choisie** (avenant « Personne » de Calendrier+, `docs/demandes-gfs/annuaire-reference.md`
    de son dépôt à `2300b6c`, 01/12 ; **décision du porteur, 02/12**, carte « La colonne « Personne » de Calendar+ doit-elle pointer vers l'annuaire de GFS ? », option « Oui, formule limitée » :
    « l'interopérabilité c'est le cœur de GFS » ; `js/broker/links.js`, `js/annuaire/annuaire-directories.js`, `js/annuaire/annuaire-pick.js`, `js/annuaire/annuaire-merge.js`). **Pourquoi** : « Nouvel
    attribut › Personne » de Calendrier+ crée une colonne Référence vers la table des personnes d'un annuaire, pas une colonne de noms : une personne se saisit une fois, dans l'annuaire, et les
    autres tables y pointent (l'interopérabilité par la donnée, cahier 2). Le point 16 ne donnait à l'app ni la table, ni la ligne ; trois choses de plus, pour une app qui déclare
    `actions.personnes.reference` (2.7, point 8). **Sans cette déclaration, rien ne change** : `annuaires` est refusé (`GFS_REFUSE`), `choisirPersonne` rend ses cinq textes, la colonne d'aide reste refusée.
    - **A : les annuaires** (`annuaires`, app → GFS, sans argument) rend `[{ nom, table, colonneNom }]` : `nom`, celui de l'annuaire ; `table`, le nom de sa table dans le document ; `colonneNom`, la colonne
      qui porte le nom de la personne **quand c'est une colonne simple** de cette table (ni un prénom à part, ni un chemin vers une autre table), `null` sinon (l'app choisit alors sa colonne d'aide).
      **Seuls les annuaires principaux que la personne lit** (Grist refuse la lecture d'une table que ses droits lui ferment) **et que l'app lit aussi** (`lit`, 3.2 : une table que son manifeste ne couvre pas
      n'est pas dite). **Un sous-annuaire n'y est jamais** : c'est une copie figée, aucune table du document ne la porte, une Référence ne peut pas la viser (la question de l'app : il n'y figure pas, pas
      même sous sa table principale). Rien d'autre de leur définition (`Config`, `GFS_Directories` : 3.2, point 3). L'accès complet est requis (`GFS_ACCES` sinon). **Un appel, pas un champ du contexte**
      (5.2) : la liste change en cours de session (un annuaire créé, une table que la personne ne lit plus) et le contexte ne se renvoie pas. Le kit : `GfsLink.directories()` (0.38.0) ; un GFS d'avant rejette
      `GFS_INCONNU`, l'app garde alors son nom en texte.
    - **B : la ligne de la personne choisie** : la réponse de `choisirPersonne` (point 16) porte aussi `table` (la table de l'annuaire d'origine) et `ligne` (le numéro de ligne dans cette table, un entier
      positif). **`null` et `null`** quand la personne vient de la copie d'un sous-annuaire (ses numéros sont ceux de la copie), ou d'une table que l'app ne lit pas. Dans « Tous mes annuaires », une personne citée
      par plusieurs annuaires prend la source du premier annuaire principal de la liste qui la cite. Le kit (`GfsLink.choosePerson`, 0.38.0) rend toujours les deux clés, `null` et `null` quand GFS ne les dit pas.
    - **C : la colonne d'aide** : `SetDisplayFormula` `$colonne.colonne`, sans `formules` (3.4, point 9).
    - **Ce que GFS n'écrit jamais** : aucun de ces appels n'écrit dans le document ; la colonne Référence, sa colonne d'aide et la ligne de la personne sont écrites par l'app, par le courtier (3.3).
    - **Mesuré** (02/12, labo grist-static, `labo/run-reference.mjs`, la vraie fenêtre de l'annuaire à la souris, le vrai client du kit 0.38.0 et le vrai script d'API de Grist ; faits vérifiés 223) : l'app qui ne
      déclare pas `reference` reçoit un refus d'`annuaires` et une réponse sans `table` ni `ligne` ; celle qui la déclare reçoit trois annuaires principaux (la copie d'un sous-annuaire n'y est pas), `colonneNom` à
      `null` pour un prénom à part, la vraie ligne du document pour une personne choisie (relue), `null` et `null` pour la copie d'un sous-annuaire, et Grist montre le nom de la personne dans la colonne Référence.

18. [D] **Dire à l'app d'où vient chacun de ses fichiers et ce que la personne y peut : `origines`** (décision du porteur du 03/12, carte « Que montre Calendrier+ de l'origine et du droit de chaque agenda ? », option « Groupes et droits » ; `js/broker/file-origins.js`, `js/sharing/file-access.js`, `labo/run-agendas-origines.mjs`, `test/file-access.test.mjs`, faits vérifiés 232). **Pourquoi** : un agenda de Calendrier+ est un fichier de l'explorateur (11.19) ; la personne en voit de trois sortes, les siens, ceux qu'on lui a donnés et ceux d'un Espace, avec trois droits (lecture, écriture, administration). L'app en fait son volet (« Mes agendas », « Partagés avec moi », « De l'Espace X ») et grise d'avance l'agenda qu'elle sait ne pas pouvoir écrire. GFS le sait déjà (c'est ce que son explorateur lit) : il le dit, **sans droit nouveau, sans table, sans fenêtre de plus** (« pas une usine à gaz », porteur, 03/12).
    - **Appel** (app → GFS) : `origines`, sans argument (ceux que l'app donne sont ignorés). **Réponse** : `{ partage, fichiers: [{ id, type, origine, espace?, droit }] }`, un élément par fichier vivant de l'app (hors corbeille) que la personne lit ; `id` et `type` sont ceux de `fichiers[]` (2.4) ; `partage` vaut `true` quand le partage de GFS couvre ces fichiers, `false` sinon (alors tout est `moi` et `ecriture` : Grist décide seul). Quand GFS ne peut pas dire : `{ partage: false, fichiers: null, raison }`, `raison` fermée : `acces` (GFS n'a pas l'accès complet au document), `lecture` (la table des fichiers de l'app est illisible), `inconnue` (le reste). Une app qui ne déclare aucun `fichiers` reçoit `{ partage: false, fichiers: [] }`. **Jamais une erreur** : l'app qui ne reçoit rien (ou `GFS_INCONNU` d'un GFS d'avant) garde sa conduite d'avant, tout est « Mes agendas » et modifiable. Aucune déclaration au manifeste : l'appel est ouvert à toute app qui déclare `fichiers`.
    - **`origine`** : `espace` (le fichier est rangé dans un Espace que la personne voit ; `espace` en porte le nom), `partage` (une autre personne l'a créé et le lui a donné, par son adresse, un groupe ou une catégorie ; **le propriétaire du document qui lit l'agenda d'une autre personne le voit aussi `partage`**), `moi` (elle l'a créé, ou le document n'a pas de partage de GFS). Rien d'un nom de personne, d'une adresse, ni du détail du partage : l'app ne reçoit ni qui l'a donné, ni à qui d'autre.
    - **`droit`** : `admin`, `ecriture` ou `lecture`, ce que « Partager… » donne à la personne sur ce fichier (11.7, point 13) : le propriétaire du document administre tout, un document ouvert en lecture seule est `lecture` pour tous, sinon le droit se lit dans les listes que le partage recopie sur la ligne du fichier (`GFS_Admins`, `GFS_Writers`, `GFS_CatsWrite`) comme `SubControl.can` le fait pour l'annuaire. **Aucune notion de droit nouvelle.**
    - **Une indication, jamais une décision** : Grist reste **seul à refuser** (11.1) ; l'app grise d'avance ce qu'elle sait ne pas pouvoir écrire et dit pourquoi (« Cet agenda est en lecture seule pour vous : la personne qui vous l'a partagé ne vous donne que la lecture. »), mais n'empêche rien et n'invente aucun droit (5.2, point 9). Un partage donné ou retiré joue à la relecture : GFS ne garde rien en mémoire, l'app redemande (à l'ouverture du volet, après un partage, au retour dans la page).
    - **Ce que GFS lit et n'écrit jamais** : la table des fichiers de l'app, en entier pour cette seule app, et les tables de partage, d'espaces et de placement qu'il lit déjà ; il n'écrit rien dans le document. Deux demandes qui se suivent n'en font qu'une lecture. Un GFS qui n'a pas l'accès complet répond `acces`.
    - **Le kit** : l'app n'appelle pas le courtier directement ; **`GfsLink.origins()`** (kit, une enveloppe comme `directories()` de 0.38.0, additive) rend la réponse telle quelle ; un GFS d'avant la rejette `GFS_INCONNU`, comme `directories()`. Le correctif se demande au projet de Calendrier+ (consigne 008, patch 0008) ; GFS le pose tel quel (circuit « Je code, GFS pousse »).
    - **Mesuré** (03/12) : avec un vrai Grist 1.7.19 et six comptes, l'origine et le droit calculés sont ceux du tableau **et** s'accordent avec ce que Grist accepte vraiment (écrire la ligne ; gérer les partages de l'agenda) : voir faits vérifiés 232. La vraie Calendrier+ 0.25.0 pose l'appel depuis son cadre isolé dans le labo grist-static (`labo/run-calendrier-agendas.mjs`).

19. [D] **Ouvrir « Nouvel annuaire » depuis l'app quand le document n'en a aucun : `creerAnnuaire`** (décision du porteur du 03/12, carte « Calendrier+ peut-il ouvrir « Nouvel annuaire » quand il n'y en a pas ? », option « Ouvrir la création » ; `js/broker/links.js`, `js/annuaire/annuaire-control.js` (`createFirst`), `js/shell/annuaire-entry.js`, `labo/run-creer-annuaire.mjs`, `test/links.test.mjs`, faits vérifiés 233). **Pourquoi** : la carte « Personne » de Calendrier+ pose une colonne Référence vers l'annuaire (point 17) ; sans annuaire dans le document, l'app n'avait qu'un cul-de-sac (« va dans l'explorateur »). L'Annuaire n'est pas une app mais un module de GFS (ses fichiers sont des lignes de `GFS_Directories`) : l'app ne peut pas l'ouvrir par `ouvrir`, GFS lui prête sa fenêtre.
    - **Appel** (app → GFS) : `creerAnnuaire`, sans argument. **Réponse** : `{ cree: true }`, ou `{ cree: false, raison }`, `raison` **fermée** : `acces` (GFS n'a pas l'accès complet au document), `existe` (le document a déjà un annuaire : l'app relit `annuaires`, point 17 ; rien ne s'ouvre), `ecriture` (le document ne s'écrit pas : lecture seule), `annule` (la personne a renoncé : au réglage, ou à la création de la table `GFS_Directories`), `inconnue` (le reste, dont un module qui ne se charge pas). **Jamais autre chose de la fenêtre** : ni le nom ni la table de l'annuaire créé, l'app les lit par `annuaires`.
    - **Ce que la personne voit** : la fenêtre « Nouvel annuaire » de GFS (celle de « Nouveau › Annuaire » de l'explorateur : le même réglage en onglets) s'ouvre **par-dessus l'app**, qui reste en place ; la fenêtre de l'annuaire n'est ni ouverte ni relue derrière. Elle remplit le réglage (nom, table des personnes, colonnes) et crée : **GFS demande alors son accord pour créer la table `GFS_Directories`** (cahier : aucune table sans l'accord de la personne) ; « Annuler » à l'une ou l'autre rend `annule`, **sans rien écrire**. La page de la table nouvelle se range sous celle de GFS, comme pour toute table que GFS crée.
    - **Qui peut l'appeler** : une app qui déclare `actions.personnes.reference` (2.7, point 8), comme `annuaires` ; sinon `GFS_REFUSE`. L'accès complet est requis (`GFS_ACCES` sinon). **Une fenêtre d'annuaire à la fois** (avec `choisirPersonne`) : un second appel pendant qu'une fenêtre est ouverte est refusé (`GFS_REFUSE`) ; l'app remplacée pendant la fenêtre n'a plus de destinataire (`GFS_INACTIF`).
    - **Seulement le premier annuaire** : quand le document en a déjà un, `existe` (un sous-annuaire ou un second annuaire se créent dans la fenêtre de l'annuaire, par la personne, pas par une app). GFS n'écrit **que** ce que la fenêtre fait quand la personne l'a demandé.
    - **Le kit** : l'app n'appelle pas le courtier directement ; **`GfsLink.createDirectory()`** (kit, une enveloppe comme `directories()` de 0.38.0, additive) rend la réponse telle quelle ; un GFS d'avant la rejette `GFS_INCONNU`, l'app garde alors son chemin d'aujourd'hui (« crée un annuaire dans l'explorateur »). Le correctif se demande au projet de Calendrier+ (consigne 009) ; GFS le pose tel quel (circuit « Je code, GFS pousse »).
    - **Mesuré** (03/12, labo grist-static, `labo/run-creer-annuaire.mjs`, 16 vérifications, clair/sombre, français/anglais, la vraie fenêtre à la vraie souris, 700 × 400 ; faits vérifiés 233) : l'app sans la déclaration est refusée sans fenêtre ; « Annuler » du réglage et « Annuler » de la table rendent `annule` sans rien écrire ; « Créer la table » rend `{ cree: true }`, la table naît avec sa ligne, `annuaires` rend le nouvel annuaire ; un second appel rend `existe` sans fenêtre.
20. [D] **Demander un fichier à une autre app sans l'ouvrir : `fabriquer`** (décision du porteur du 04/12, carte « Calendrier+ veut ses exports (image LinkedIn, PDF) faits par Publipostage+ : on lance ? »,
    option « Tout, clic compris » : « l'interopérabilité entre les apps, c'est le cœur de GFS » ; demande de Calendrier+ du 30/11, relancée le 04/12 avec la période). Une app (Calendrier+) demande à une autre
    (Publipostage+) de lui fabriquer un fichier d'après un modèle et des lignes de Grist : **la personne ne quitte pas l'app qui demande**, l'autre tourne cachée. `actions.fabriquer` pour celle qui
    demande, `actions.fabrique` pour celle qui fabrique (2.7, point 9).
    - **Appel** (app → GFS) : `fabriquer { app, modele, format, table, lignes, periode?, nom?, valeurs? }`. `app` : l'identifiant de l'app qui fabrique ; `modele` : un texte de 1 à 200 signes que GFS ne lit pas
      (l'app qui fabrique sait ce qu'il désigne : un modèle de son catalogue, un de ses fichiers) ; `format` : `png` ou `pdf` ; `table` : l'identifiant de la table d'où viennent les lignes (1 à 100 signes) ;
      `lignes` : de 0 à 5 000 numéros de ligne (des entiers positifs) ; `periode` (facultatif) : `{ du, au, libelle }`, deux jours `AAAA-MM-JJ` et un libellé de 1 à 120 signes dans la langue de l'app qui
      demande (« Décembre 2026 »), que le modèle peut poser dans son titre ; `nom` (facultatif) : le nom proposé, de 1 à 120 signes, sans terminaison ; `valeurs` (facultatif, **kit 0.49.0**, demande de Publipostage+ du 04/12) : un objet de TEXTES, nom → valeur (au plus 200 noms de 1 à 100
      signes, chaque valeur de 2 000 signes au plus, vide permise), indépendants des colonnes : ce que le modèle pose et que Grist ne dit pas (un titre, la salle, une note). GFS les passe à l'app qui fabrique sans les
      lire ni les garder ; un nombre, un tableau, un objet dans l'objet, un nom vide ou trop long, un texte trop long : `GFS_REFUSE`. Une forme hors de celles-ci : `GFS_REFUSE`, avec la raison
      en mots, avant que rien ne démarre.
    - **Les données ne passent pas par le message** : `lignes` ne porte que des numéros. L'app qui fabrique lit la table elle-même dans Grist, par le courtier, **avec son manifeste** : elle doit la
      déclarer dans `permissions.lit` (3.2, point 2), sinon sa lecture est refusée comme celle de toute app et elle rend l'erreur. Ce que la personne ne peut pas lire dans Grist ne se fabrique pas.
    - **Réponse** : `{ fichier, nom, type, modele? }`. `fichier` : un `File` du format demandé, fabriqué dans le cadre de l'app qui fabrique (les octets passent par la copie du message, comme en point 9) ;
      `nom` : son nom, terminaison comprise ; `type` : `png` ou `pdf` ; `modele` (facultatif) : `{ app, id, type }`, le fichier de l'app qui fabrique que le modèle a servi, pour que l'app qui demande offre
      « Modifier le modèle » (`openFile`, point 7). **L'app qui demande en fait ce qu'elle veut** : le télécharger, ou le donner à `ranger` (point 9 : GFS ne garde que le PDF).
    - **Qui peut demander** : une app dont `actions.fabriquer` nomme l'app visée **et** le format, et dont l'app visée déclare le format dans `actions.fabrique` ; sinon `GFS_REFUSE`. Une app ne se demande pas
      à elle-même (`GFS_REFUSE`). **L'app qui demande doit pouvoir lire `table` elle-même** (sa `permissions.lit`, 3.2) : sinon `GFS_ACCES`. Une app ne se fait pas rendre en image, par une app qui
      lit plus large, ce qu'elle n'a pas le droit de lire. L'app qui demande doit être l'app active (`GFS_INACTIF` sinon ; quand la personne part ailleurs pendant l'attente, la fabrication est abandonnée et son sous-cadre fermé). Une app
      visée que GFS ne connaît pas : `GFS_INTROUVABLE`. **Une app non installée, ou dont l'extension est éteinte**, se traite comme pour `ouvrir` (point 7) : la fenêtre des apps s'ouvre sur sa ligne, l'appel
      attend ; sans choix, `GFS_ANNULE`.
    - **Le second sous-cadre** : GFS démarre l'app qui fabrique **cachée** (`visibility: hidden`, à la taille d'un cadre : elle peut dessiner), **en plus** de l'app qui demande, qui reste l'app active, visible et
      reliée à Grist comme avant (1.4, point 1). Le routeur (1.2) reconnaît ses messages comme ceux d'un cadre de plus, jamais comme ceux de l'app active. **Ce qu'elle peut demander à GFS est réduit à `contexte`
      et `stockage`** : tout le reste de 5.1 (ouvrir, choisir, ranger, joindre, installer, la barre, le lecteur) lui est inconnu (`GFS_INCONNU`), une app que la personne ne voit pas n'ouvre rien devant elle. Ses
      lectures et ses écritures de Grist passent par le courtier avec son manifeste, comme celles de toute app. **Une app que la personne ne voit pas ne crée pas de table à son insu** : le premier lot de l'app
      qui fabrique avec un `AddTable` ouvre la fenêtre de GFS « Créer des tables pour fabriquer ce fichier ? » (celle de l'import en coulisse, point 1, avec son texte) ; refusée, ce lot et les suivants sont refusés
      par `GFS_ANNULE`, et la demande reçoit `GFS_ANNULE`.
    - **L'appel que reçoit l'app qui fabrique** (GFS → app, comme `fermer`, point 3) : `fabriquer { de, modele, format, table, lignes, periode?, nom?, valeurs? }`, `de` valant `{ app }`, l'app qui demande. GFS ne l'envoie
      qu'après le `contexte` de l'app (point 1) ; une app qui ne connaît pas l'appel répond `GFS_INCONNU` et la demande le reçoit. L'app répond `{ fichier, nom?, modele? }`, ou par une erreur : son texte est dit à
      l'app qui demande, avec son code (`GFS_INTROUVABLE` : le modèle n'existe pas ; `GFS_ACCES` : elle ne peut pas lire la table). **Délais** : l'app démarre en 90 s au plus et fabrique en 120 s au plus (le temps où
      la personne lit une fenêtre de GFS ne compte pas) ; passé le délai, `GFS_ECHEC`.
    - **Ce que GFS vérifie au retour** : la réponse porte un `File` ou un `Blob` de 1 octet à 50 Mo qui **commence comme le format annoncé** (`png` : l'en-tête PNG ; `pdf` : `%PDF-`) ; sinon `GFS_ECHEC`
      (« n'a pas fabriqué un fichier {format} ») et rien n'est rendu. Le nom : GFS retire les retours à la ligne et les barres, le borne à 200 signes et lui pose la terminaison du format.
    - **Une fabrication à la fois** : les demandes suivantes attendent leur tour, dans l'ordre d'arrivée. L'app qui fabrique reste en place 30 s après sa réponse (une deuxième demande ne la redémarre pas), puis
      son sous-cadre est détruit ; il l'est aussitôt quand l'app qui demande n'est plus l'app active.
    - **Ce que la personne voit** : ce que l'app qui demande montre, et la phrase de GFS « Fabrication de « {nom} » par {app}… » dans la ligne d'état tant que l'app travaille ; la fenêtre des apps quand l'app
      visée manque ; la fenêtre des tables ; une erreur est dite par l'app qui demande, avec le texte rendu. Rien n'est écrit dans Grist par GFS.
    - [M] **Mesuré le 04/12** dans un vrai serveur Grist 1.7.19 (image officielle, Chromium, fr et en, 700 × 400 ; `prototype/labo/run-fabriquer.mjs`, 40 vérifications ; sonde Q qui demande et sonde W qui fabrique, toutes
      deux par le vrai client du kit 0.45.0, `GfsLink.fabriquer` et `GfsLink.onFabriquer`) : un PNG rendu avec ses huit octets d'en-tête, un `File` de type `image/png` nommé d'après la période ; la sonde W reçoit
      `de`, `modele`, `format`, `table`, `lignes`, `periode` et rien d'autre, lit elle-même les lignes demandées, et son cadre est `visibility: hidden` derrière celui de la sonde Q ; `choisir`, `ranger` et `ouvrir` lui
      répondent `GFS_INCONNU` ; un PDF, un nom à barres nettoyé, le même cadre pour trois fabrications ; refusés avant de démarrer (rien n'arrive à la sonde W) : une app qui ne déclare pas `fabrique`, une app
      inconnue (`GFS_INTROUVABLE`), une app qui se demande à elle-même, une table de GFS (`GFS_ACCES`), une période à l'envers ; une erreur de la sonde W garde son code, un faux PNG donne `GFS_ECHEC`, l'appel suivant
      réussit ; la fenêtre « Créer des tables pour fabriquer ce fichier ? » nomme les deux apps et la table (« Refuser » : `GFS_ANNULE`, rien de créé ; « Créer » : le fichier est rendu), et un second lot de la même
      fabrication ne la repose pas ; deux demandes d'un coup se font l'une après l'autre (4 s pour deux fois 2 s) ; le cadre caché est détruit dans la seconde où l'app qui demande est remplacée, et après 32 s sans
      demande ; une demande suivante le redémarre. **Pas mesuré dans le vrai Grist** : les délais de 90 s et 120 s et leur pause pendant une fenêtre (`test/fabrication.test.mjs`, horloge réduite) ; Publipostage+ et
      Calendrier+ eux-mêmes (leurs appels n'existent pas encore) ; Firefox ; `docs.getgrist.com`.
    - **Le kit** : `GfsLink.fabriquer(demande)` (l'app qui demande : rend la réponse, ou rejette avec le code) et `GfsLink.onFabriquer(fn)` (l'app qui fabrique : `fn(demande)` rend `{ fichier, nom?, modele? }`),
      additifs, kit 0.45.0. Un GFS d'avant rejette `GFS_INCONNU` : l'app garde ses boutons grisés avec leur raison.

21. [D] **Dire à l'app où sont les lieux : `lieux`** (décision du porteur du 04/12, carte « Choisir par quoi commencer pour l'annuaire des lieux relié à Calendar+ », option « Tout, avec « libre / occupée » » ;
    étude `docs/etude-annuaire-des-lieux.md`, faits vérifiés 252 et 256 ; `js/broker/links.js`, `js/annuaire/annuaire-directories.js` : `placesOf`, `js/apps/manifest-places.js`). **Pourquoi** : une réunion se
    tient dans une salle de la table des lieux (11.16), pas dans un texte retapé ; une app qui pose une colonne « Lieu » en Référence vers cette table (Calendrier+ : l'attribut « Lieu », le modèle
    « Réservation de salles ») a besoin de son nom et de ses colonnes, comme `annuaires` (point 17) le dit des personnes. Même mécanique : un appel, une déclaration, la colonne d'aide sans `formules`.
    - **`lieux`** (app → GFS, sans argument) rend `[{ nom, table, colonneNom, colonneUsage, colonneCapacite }]` : `nom`, celui de l'annuaire qui désigne la table ; `table`, son nom dans le document ;
      `colonneNom`, `colonneUsage` et `colonneCapacite`, les colonnes `Name`, `Use` et `Capacity` de la table des lieux de GFS (11.16, point 1) **quand la table les a**, `null` sinon (une table de lieux désignée
      à la main : `colonneNom` retombe sur la colonne du nom de l'annuaire quand elle est simple ; l'app choisit alors ce qu'elle montre). **La valeur `Meeting` de la colonne d'usage désigne une salle de
      réunion** (les valeurs de `Use` sont les mêmes dans toutes les langues, 11.16 point 1) : l'app qui ne veut proposer que les salles filtre sur elle, GFS ne le fait pas pour elle.
    - **Quelles tables** : celle que le plan d'un annuaire principal désigne (`plan.table`) et celle d'un annuaire de lieux (11.22), **une seule fois chacune** (le premier annuaire de la liste donne son nom) ;
      **jamais celle d'un sous-annuaire** (copie figée) ; **seulement celles que la personne lit** (Grist refuse la lecture d'une table que ses droits lui ferment) **et que l'app lit aussi** (`lit`, 3.2 : une table
      que son manifeste ne couvre pas n'est pas dite). Rien d'autre de la définition de l'annuaire (`Config`, `GFS_Directories` : 3.2, point 3).
    - **Déclaration et accès** : l'app déclare `actions.lieux.reference` (2.7, point 10), sinon `GFS_REFUSE` (même avec `actions.personnes.reference` : les personnes et les lieux se déclarent chacun). L'accès
      complet est requis (`GFS_ACCES` sinon). **Un appel, pas un champ du contexte** (5.2) : la liste change en cours de session (un annuaire créé, un plan réglé, une table que la personne ne lit plus).
      Une app remplacée pendant l'attente n'a plus de destinataire (`GFS_INACTIF`). Le kit : `GfsLink.places()` (**0.46.0**) ; un GFS d'avant rejette `GFS_INCONNU`, l'app garde alors son lieu en texte.
    - **La colonne d'aide** : `SetDisplayFormula` `$colonne.colonne` sur la Référence vers les lieux passe comme pour les personnes, avec `actions.lieux.reference` seul (3.4, point 9) : même forme, même table lue.
    - **Ce que GFS n'écrit jamais** : l'appel n'écrit rien ; la colonne Référence, sa colonne d'aide et la ligne du lieu sont écrites par l'app, par le courtier (3.3). GFS ne crée aucune table de lieux pour elle :
      sans table de lieux, `lieux` rend `[]` et l'app grise son attribut avec la raison (grisé, jamais masqué).
    - **[M] Mesuré** (04/12, labo grist-static, `labo/run-lieux.mjs`, 23 vérifications, le vrai client du kit 0.46.0 et le vrai script d'API de Grist, faits vérifiés 258) : une app sans la déclaration reçoit `GFS_REFUSE`
      (le motif nomme `actions.lieux.reference`) et sa colonne d'aide reste refusée ; avec elle, `lieux` rend la table des lieux **une seule fois** quand deux annuaires la désignent (la copie d'un sous-annuaire
      n'y est pas, ni la table d'un annuaire de personnes), avec `Name`, `Use` et `Capacity`, sans rien écrire ; `annuaires` reste refusé ; la Référence (et la Liste de références) vers les lieux se pose avec
      `visibleCol`, sa colonne d'aide `$Salle.Name` passe sans `formules`, Grist montre le nom de la salle ; toute autre formule d'aide reste refusée.

22. [D] **Poser une réservation dans l'app : l'ouverture `reservation`, depuis « Réserver » sur une salle libre** (décision du porteur du 09/12, carte « Ajouter « Réserver » sur une salle libre, qui ouvre Calendar+ ? », option « Oui, avec la salle et le créneau » ; `js/annuaire/annuaire-reserve.js`, `annuaire-link-tools.js`, `js/files/import-file.js` : `reservationOpening`, `js/broker/openings.js` : `openReservation`, `js/broker/entries.js` : `reserveTargets`, `js/apps/manifest-places.js`). **Pourquoi** : le porteur veut voir une salle libre et la réserver d'un geste ; la réservation est un événement de l'agenda, que seule l'app écrit (3.3) : GFS ne lui passe que la salle et l'heure. Même mécanique que « Insérer dans… » (point 16) : une déclaration, une ouverture qui part une seule fois, des lignes grisées sinon.
    - **La déclaration** : `actions.lieux.reserver` (2.7, point 10) dit où l'app pose une réservation ; `ouverture.reservation` (2.2) dit qu'elle sait la recevoir. Une app qui ne déclare que la première reste dans le menu, grisée, « pas encore », avec « {app} ne sait pas encore recevoir une réservation de salle » (jamais masquée) ; une app non installée est « à activer ». `reserveTargets` (même forme que `personTargets`) en tient la liste.
    - **Le geste** : « Réserver » est sur la fiche d'une **salle de réunion** (`Use` = `Meeting`) ; un bureau n'a pas ce bouton. **Grisé, jamais masqué** : sans agenda qui désigne les lieux (11.23, point 1), il dit comment en avoir un et un clic le redit au pied de la fenêtre. Quand aucune app n'est prête, le clic ouvre le menu des apps (grisées, ou « Aucune app disponible » qui ouvre « Apps et extensions »). Sinon la fenêtre du créneau s'ouvre (jour et deux heures, le créneau choisi dans le filtre « Libre … » d'abord, sinon la prochaine heure pleine) ; **un créneau passé, pris par un événement ou par une série que GFS ne lit pas est refusé dans la fenêtre**, qui reste ouverte et dit pourquoi. **Une seule app prête** : elle s'ouvre tout de suite ; plusieurs : un menu.
    - **Ce que l'app reçoit** : l'ouverture (`opening()` du kit, `onOpen`) vaut `{ fichier: null, type: null, dossier: '', raison: 'reservation', reservation: { lieu: { nom, table, ligne }, debut, fin } }`. `lieu.nom` : le nom de la salle ; `lieu.table` : le nom de la table des lieux ; `lieu.ligne` : le numéro de la ligne de la salle (entier positif) : de quoi poser une Référence (comme `choisirPersonne` pour les personnes, point 17) ; `null` quand GFS ne les connaît pas. `debut` et `fin` : des **instants en secondes depuis le 01/01/1970 UTC** (comme les cellules Date et heure de Grist), `fin` après `debut`. **Rien d'autre** (ni capacité, ni équipements, ni occupants). **L'ouverture part une seule fois** : une réouverture de l'app (`activate` avec l'ouverture gardée) ne la reprend pas ; une app déjà ouverte la reçoit par l'appel `ouvrir` (point 1). Une app qui ne déclare pas `ouverture.reservation` s'ouvre sur son modèle habituel et GFS le dit (`ex.notice.reservation`).
    - **Ce que GFS n'écrit jamais** : l'événement. L'app prépare un événement à ces heures, avec cette salle ; **la personne le confirme dans l'app**, et c'est l'app qui l'écrit par le courtier. GFS ne dit pas « réservée » : il dit « libre » avant, l'agenda le dit après (11.23).
    - **Le kit** : `GfsLink.opening()` et `onOpen` portent `reservation` (**0.48.0**, `normalizeReservation`) ; une forme illisible (créneau à l'envers, salle sans nom ni ligne) n'ajoute pas la clé. Un GFS d'avant n'ouvre jamais l'app avec cette raison.
    - **[M] Mesuré** (09/12, labo grist-static, `labo/run-annuaire-lieux.mjs`, deux sondes qui déclarent `actions.lieux.reserver`, faits vérifiés 284) : voir 11.23, point 12.

23. [D] **Ouvrir « Langue » ou « Thème » depuis l'app : `reglages`** (décision du porteur du 10/12, « Tous, d'affilée », après sa règle du 04/12, « toujours un bouton pour rediriger entre les apps » ; `js/broker/redirections.js`, `js/shell/language-window.js`, `js/theme/theme-open.js`, `js/shell/redirect-assembly.js`, `labo/run-redirections.mjs`, `test/redirections.test.mjs`). Une phrase de l'app qui dit « la langue se choisit dans GFS » ou « l'apparence suit GFS » a son bouton.
    - **Appel** (app → GFS) : `reglages { section }`, `section` valant `langue` ou `theme` (une autre : `GFS_REFUSE`, avec la liste). **Réponse** : `{ ferme: true }`, rendue **à la fermeture** de la fenêtre (« Fermer », Échap) : l'appel se tient jusque-là.
    - **Ce que la personne voit** : la fenêtre « Langue » (trois choix : « Comme Grist », Français, English ; la ligne « Langue » du menu « Réglages » de l'explorateur, sur la base commune des fenêtres) ou la fenêtre « Thème » (celle du menu « Réglages ») s'ouvre **par-dessus l'app**, qui reste en place. Un choix s'applique tout de suite : l'app le reçoit par ses événements habituels (`langue`, `ambiance`, 5.2), la fenêtre se redit dans la langue qui vaut. Rien n'est lu ni écrit dans Grist par l'appel lui-même.
    - **Qui peut l'appeler** : toute app, **sans déclaration** (comme `installer`, point 4). **Une fenêtre de GFS à la fois pour les apps** (avec `ouvrirApps`) : un second appel pendant qu'elle est ouverte est refusé (`GFS_REFUSE`) ; l'app remplacée pendant la fenêtre n'a plus de destinataire (`GFS_INACTIF`).
    - **Le kit** : `GfsLink.openSettings({ section })` (**0.49.0**, `js/gfs-redirections.js`) ; un GFS d'avant rejette `GFS_INCONNU` : l'app garde son bouton grisé avec sa raison.
24. [D] **Ouvrir « Apps et extensions » depuis l'app : `ouvrirApps`** (même décision ; quand `installer` est refusé, ou qu'une phrase dit « installez l'app… dans GFS »). **Appel** : `ouvrirApps`, sans argument ; **réponse** : `{ ferme: true }` à la fermeture de la fenêtre des apps (la mosaïque, sans ligne choisie : `installer` ouvre la fiche d'une extension, point 4). L'app reste en place derrière. Mêmes règles que point 23 (aucune déclaration, une fenêtre à la fois). **Kit** : `GfsLink.openApps()` (0.49.0).
25. [D] **Ouvrir une autre app dans ce document : `ouvrirApp`** (même décision ; « ouvrez Calendrier+ dans ce document »). **Appel** : `ouvrirApp { app }` (l'identifiant d'une app du catalogue). **Réponse** : `{ ouvert: true }` : l'app s'est ouverte, **sans fichier**, sur son accueil (son ordre habituel d'ouverture, 5.2, point 3) ; celle qui demandait s'enregistre d'abord (`fermer`, point 3) puis part, comme avec `ouvrir` : une seule app à la fois (1.4). **`{ ouvert: false }`** : la personne a annulé la question de l'app qui demandait. Une app que GFS ne connaît pas : `GFS_INTROUVABLE` ; l'accès complet est requis (`GFS_ACCES`) ; l'app qui se demande à elle-même : `{ ouvert: true }`, rien ne change. **Une app non installée, ou dont l'extension est éteinte**, se traite comme `ouvrir` (point 7) : la fenêtre des apps s'ouvre **sur sa ligne (la carte est amenée dans la fenêtre, le clavier sur son bouton)**, l'appel attend la fermeture ; si l'app n'est toujours pas disponible, `GFS_ANNULE`, l'app qui demandait reste en place. **Sans déclaration**. **Kit** : `GfsLink.openApp(id)` (0.49.0) : la promesse ne se règle pas quand l'app est remplacée.
26. [D] **Montrer un fichier dans l'explorateur : `montrer`** (même décision ; « déplacez le document depuis la liste », « le document est rangé dans… »). **Appel** : `montrer { app, fichier: { id, type } }` (la forme d'`ouvrir`, point 1). **Réponse** : `{ montre: true }`. L'explorateur s'ouvre **sur le dossier du fichier, sa ligne choisie** (`originOf` : le dossier du fichier, ou « Partagés avec moi » pour une arrivée) ; **l'app reste en place derrière lui** (le bouton « Retour à l'app » la ramène). GFS relit la liste avant de chercher : le fichier que l'app vient d'écrire s'y trouve. Un fichier qui n'est plus dans la liste : `GFS_INTROUVABLE`, et la phrase « {app} n'a plus ce fichier » est dite à la personne (comme `ouvrir`). L'accès complet est requis (`GFS_ACCES`). **Sans déclaration**. **Kit** : `GfsLink.showFile({ app, id, type })` (0.49.0).
27. [D] **Recharger l'app d'un clic : `recharger`** (même décision ; « rechargez la page »). **Appel** : `recharger`, sans argument. GFS demande à l'app de se fermer (`fermer`, raison **`rechargement`**, point 3) : elle enregistre ce qui attend ou pose sa question. **Réponse** : `{ recharge: false }` quand la personne reste (l'app a répondu non à `fermer` : rien ne bouge) ; sinon **le cadre de l'app est refait** et la réponse ne revient pas (comme `ouvrir` vers une autre app). L'app qui déclare `ouverture.rechargement` (2.2) retrouve le document qu'elle montrait : l'ouverture `{ fichier: null, type: null, dossier: '', raison: 'rechargement' }` (5.2, point 3, comme au changement de table de travail) ; les autres reçoivent ce que `opening` valait à leur ouverture. **Sans déclaration**. **Kit** : `GfsLink.reload()` (0.49.0).
28. [D] **Créer l'annuaire des lieux depuis l'app : `creerLieux`** (même décision ; la demande de Calendrier+ « créez la table des lieux dans l'explorateur » ; jumelle de `creerAnnuaire`, point 19 ; `js/annuaire/annuaire-places-create.js`, `js/broker/links.js`). **Appel** : `creerLieux`, sans argument. **Réponse** : `{ cree: true }`, ou `{ cree: false, raison }`, `raison` **fermée** comme au point 19 : `acces`, `existe` (le document a déjà un annuaire de lieux : l'app relit `lieux`, point 21), `ecriture`, `annule` (la personne a renoncé), `inconnue`.
    - **Ce que la personne voit** : la fenêtre « Créer la table des lieux » (celle du réglage du plan : nom proposé `Directory_Places`, colonnes dites, texte) s'ouvre **par-dessus l'app** ; « Annuler » n'écrit rien. « Créer la table » écrit la table **vide** (`AddTable`, puis la colonne `Parent`), **puis GFS demande son accord pour créer `GFS_Directories`** si elle n'existe pas (comme le point 19) et inscrit l'annuaire « Lieux » ; refusée, la table reste dans le document, sans annuaire : un nouvel appel reprend là (la fenêtre propose le nom suivant).
    - **Qui peut l'appeler** : une app qui déclare `actions.lieux.reference` (2.7, point 10) ; sinon `GFS_REFUSE`. L'accès complet est requis. **Une fenêtre d'annuaire à la fois** (avec `creerAnnuaire` et `choisirPersonne`). **Kit** : `GfsLink.createPlaces()` (0.49.0).
    - [M] **Mesuré** (10/12, labo grist-static, `labo/run-redirections.mjs`, 66 vérifications par passe, clair/sombre, français/anglais, 700 × 400, la vraie souris, les sondes ZG et ZH par le vrai client du kit 0.49.0 ; faits vérifiés 299) : voir les faits ; les six gestes, `valeurs` et le défilement de la carte demandée y sont mesurés.

29. [D] **L'explorateur demande à une app UN de ses documents, dans son format naturel : `exporter` (« Télécharger en ZIP » des documents d'apps ; décision du porteur du 10/12, option « Word ou Excel d'origine » : « chaque document revient dans son format d'import, Publipostage+ doit d'abord apprendre à les fabriquer pour GFS » ; `js/broker/fabrication.js` `exportFile`, `js/explorer/download-assembly.js`)**.
    - **Le geste** : « Télécharger le dossier (ZIP) » et « Télécharger en ZIP (n) » (6.4, point 30) prennent aussi les documents des apps qui savent les rendre : chacun entre dans le ZIP sous son nom et la terminaison de son format
      (`Courrier.docx`, `Budget.xlsx`, `Atelier.pptx`, `Annonce.eml`). Un document qu'aucun format ne couvre (un macro-modèle) ou d'une app éteinte reste dehors, et la phrase le compte (`zip.left.apps`).
    - **« D'origine »** : Publipostage+ ne retient pas le format qu'on a importé ; c'est le **format naturel du type** qui revient (document → Word, grille → Excel, présentation → PowerPoint, e-mail → `.eml`), dit au porteur le 10/12.
    - **Qui demande** : l'explorateur de GFS, pas une app (`de: { app: 'gfs' }`) ; **aucune app active n'est requise**. C'est le **même appel `fabriquer`**, la même file (une fabrication à la fois), le même second cadre caché
      (90 s pour démarrer, 120 s par fichier, 30 s de garde entre deux fichiers : une suite de documents d'une app n'en ouvre qu'un seul) ; l'app active qui se ferme ne le détruit pas. Pas de ligne d'état (le panneau du ZIP dit où
      il en est) et **aucune fenêtre pour allumer une app** au milieu d'un lot : une app non installée ou éteinte est un refus en clair, et le document est laissé dehors d'avance.
    - **L'appel que l'app reçoit** (`GfsLink.onFabriquer`) : `{ de: { app: 'gfs' }, modele: '<identifiant du fichier, en texte>', format: 'docx' | 'xlsx' | 'pptx' | 'eml', nom: '<nom du document>' }`, **sans `table` ni `lignes`** : le
      kit les lit `''` et `[]` (`normalizeFabrication`, déjà dans le kit 0.48.0, aucun changement de kit). `modele` est la ligne du fichier dans la table que l'app déclare dans `fichiers` ; `format` est celui que
      `actions.exporter` donne pour le type du fichier (GFS le tire du manifeste, jamais de l'explorateur). L'app rend `{ fichier }` comme pour `fabriquer` ; son `nom` ne sert pas, GFS nomme l'entrée du ZIP d'après le document.
    - **Ce que GFS vérifie** : de 1 octet à 50 Mo ; `docx`, `xlsx`, `pptx` commencent par `PK\x03\x04` (archive ZIP) ; `eml` commence par une ligne d'en-tête (`Nom: valeur`). Sinon `GFS_ECHEC` « {app} n'a pas fabriqué un fichier docx ».
    - **Le document « tel qu'il est écrit »** : aucune ligne n'est donnée. Ce que l'app ne peut pas faire sans ligne (un champ lié à une ligne), elle le dit par une erreur `GFS_ECHEC` et **sa phrase en clair** : le panneau du ZIP la montre, avec
      « Télécharger ce qui est prêt », « Réessayer » et « Annuler » (jamais une impasse). La règle du porteur du 10/12 sur « Exporter en PDF » (« s'il y a des variables liées à une ligne la feature me semble pas pertinente ») n'est
      pas tranchée pour un Word : l'app dit ce qu'elle fait de ses champs (consigne 130).
    - **Une table à créer** : la question de GFS (« Créer des tables pour fabriquer ce fichier ? ») nomme « l'explorateur » comme demandeur ; refusée, le document n'est pas fabriqué.
    - **Déclaration** : `actions.exporter` (2.7, point 9). GFS ne la pose dans le manifeste d'une app que quand l'app dit qu'elle sait (Publipostage+ : consigne 130, `consignes/publipostage/`, faite le 11/12 au commit `e6ebc5f0`, **déclarée le 11/12** : `document` → `docx`, `grille` → `xlsx`, `presentation` → `pptx`, `email` → `eml`, pas le macro-modèle) : jusque-là ses documents restaient dehors.
    - **Avenant du 23/12 : plusieurs formats pour un même type** (Board+ ; décision du porteur : « les deux », un `.json` que l'app rouvre par « Importer » et un PDF, seul ou dans un ZIP). `actions.exporter[type]` est un format ou
      une **liste** de formats ; `json` (commence, passé l'éventuelle marque d'ordre des octets et les blancs, par `{` ou `[`) et `pdf` (`%PDF-`) rejoignent la liste fermée. GFS interroge l'app **une fois par format** (même cadre
      caché, même file) : l'appel porte `format: 'json' | 'pdf'` (`exportFile` accepte `format`, un format que l'app ne déclare pas pour ce type est refusé avant que rien ne démarre ; sans lui, le premier). Dans le plan du ZIP,
      le document fait un élément par format sous le même nom (`Rétro.json`, `Rétro.pdf` : l'extension est **toujours** posée, même sur un nom qui la porte déjà, pour que deux formats ne se confondent jamais) ; « Télécharger » d'un
      tel document (menu d'un fichier) n'est plus un fichier seul mais **un petit ZIP du nom du document** ; un format qui échoue n'enlève pas l'autre (« Réessayer » ne redemande que lui). GFS ne déclare `exporter` pour Board+
      que lorsque l'app répond à `onFabriquer` (consigne 001 de Board+) : un « Télécharger » qui ne répondrait pas serait pire qu'un article grisé. [T] `test/fabrication.test.mjs`, `test/download-assembly.test.mjs`.
    - [M] **Mesuré** (10/12, vrai Grist 1.7.19, Chromium, 700 × 400, vraie souris, `labo/run-zip-app.mjs`, la sonde E par le vrai client du kit 0.48.0 ; faits vérifiés 300) ; puis, le 11/12, avec la vraie Publipostage+ (`labo/run-zip-pp.mjs`, faits vérifiés 302) : voir les faits.

30. [D] **Demander à une autre app d'écrire chez elle, `demander` (CODÉ côté GFS le 23/12, `js/broker/fabrication.js` `demander`, `js/broker/demande-file.js` ; le kit et les deux apps suivent)** (décision du porteur du 23/12, carte « Laisser Board+ créer des événements dans Calendar+ depuis ses notes ? », réponse
    « Oui, Calendar+ crée l'événement » ; demande de Board+ 0.9.0, `GFS-ETAT.md`). **Le principe ne bouge pas : une app n'écrit que dans ses propres tables** (3.2 et 3.3). Board+ ne peut pas écrire
    `Calendrier_Events` (« La table Calendrier_Events appartient à une autre app ») ; elle **demande**, et Calendar+ écrit dans son agenda, avec son manifeste. C'est le pendant de `fabriquer` (point 20) pour une
    action au lieu d'un fichier, et il en reprend la mécanique :
    - **Le second sous-cadre caché, les délais, la file et les refus** sont ceux du point 20 : l'app qui reçoit tourne cachée, ne peut demander à GFS que `contexte` et `stockage`, démarre en 90 s au plus et répond
      en 120 s au plus, une demande à la fois ; app non installée ou extension éteinte : la fenêtre des apps s'ouvre sur sa ligne ; l'app qui demande doit être l'app active (`GFS_INACTIF` sinon) ; **une app cachée ne crée
      pas de table à l'insu de la personne** (la fenêtre « Créer des tables… » du point 20, `GFS_ANNULE` si refusée).
    - **Une liste fermée d'actions** (comme la liste fermée des formats du point 20) : chaque action a un identifiant et une forme de valeurs que ce contrat fixe ; une de plus s'ajoute par un avenant. La première :
      **`evenement.creer`**.
    - **Appel** (app → GFS) : `demander { app, action, valeurs }`. `app` : l'app qui reçoit (`calendrier`) ; `action` : un identifiant de la liste ; `valeurs` : pour `evenement.creer`, `{ evenements: [ { titre, debut, fin?,
      agenda?, lieu?, note? } ] }`, de 1 à 200 événements. `titre` : 1 à 200 signes ; `debut` et `fin` : un jour `AAAA-MM-JJ` (journée entière) ou un jour et une heure `AAAA-MM-JJTHH:MM`, **heure de la personne, sans
      fuseau** (Calendar+ l'entend comme elle entend ses propres saisies) ; `fin` absente : la durée par défaut de l'app qui reçoit ; `agenda` : le nom d'un agenda (1 à 120 signes), absent : l'agenda par défaut de la personne
      chez Calendar+ ; `lieu` (1 à 200 signes) et `note` (jusqu'à 2 000 signes) : des textes. Une forme hors de celles-ci : `GFS_REFUSE`, avec la raison en mots, avant que rien ne démarre. **Aucune donnée de Grist ne passe
      par le message** que la personne n'ait elle-même choisie dans l'app qui demande.
    - **Qui peut demander** : une app dont `actions.demander` nomme l'app visée **et** l'action, et dont l'app visée déclare l'action dans `actions.accepte` ; sinon `GFS_REFUSE`. Une app ne se demande pas à elle-même.
      Board+ n'a besoin d'aucun droit sur `Calendrier_Events` pour demander.
    - **L'appel que reçoit l'app visée** (GFS → app, comme `fabriquer`) : `demande { de, action, valeurs }`, `de` valant `{ app }`. Elle écrit **avec son propre manifeste** ; elle refuse ce qu'elle ne peut pas écrire (un agenda
      que la personne ne peut pas modifier : `GFS_ACCES`, un agenda inconnu : `GFS_INTROUVABLE`). **GFS ne repose pas la question à la personne** : le geste est celui qu'elle vient de faire dans l'app qui demande
      (« Mettre en événements »), et cette app dit ce qui va partir avant de le faire.
    - **Réponse** : `{ crees: [ { index, id, agenda } ], refuses: [ { index, code, raison } ] }`, un élément par événement demandé ; un événement refusé n'empêche pas les autres. GFS vérifie la forme (les index sont ceux de la
      demande, au plus 200 éléments, des textes courts) ; une réponse mal formée : `GFS_ECHEC`. L'app qui demande peut garder `id` et `agenda` pour retrouver l'événement.
    - **Déclaration** (2.7, point 9) : `actions.demander: [ { "app": "calendrier", "actions": [ "evenement.creer" ] } ]` pour l'app qui demande, `actions.accepte: [ { "action": "evenement.creer" } ]` pour celle qui reçoit.
      **GFS ne les déclare pour une app que quand elle dit qu'elle sait** (comme `exporter`) : un bouton qui ne recevrait pas de réponse serait pire qu'un bouton grisé.
    - **Précisé en codant (23/12)** : une journée entière a pour `fin` **le dernier jour compris** (`debut` et `fin` ont la même forme : deux jours, ou deux jours et heures ; `fin` jamais avant `debut`) ; une clé d'événement
      que ce contrat ne nomme pas est refusée (`GFS_REFUSE`, un avenant d'abord) ; un événement **sans élément dans la réponse** est rendu dans `refuses` avec `GFS_ECHEC` (GFS ne le devine jamais créé) ; un code de refus qui
      n'est pas de la forme `GFS_…` devient `GFS_ECHEC`, une raison est bornée à 300 signes ; si la personne refuse la fenêtre « Créer des tables… » (titre « Créer des tables pour recevoir cette demande ? »), `GFS_ANNULE`
      et rien n'est écrit ; la ligne d'état dit « Calendar+ : ajout de 3 événements… » pendant l'attente. Le même cadre caché sert `fabriquer` et `demander` ; une seule demande à la fois, dans l'ordre d'arrivée.
    - [T] **Fait** : validation des deux déclarations (`js/apps/manifest-fabrication.js`), lecture de la demande et de la réponse (`js/broker/demande-file.js`), routage de l'appel dans le courtier (même sous-cadre,
      `demander` à côté de `fabriquer`), essais `test/demande.test.mjs` ; **le kit 0.53.0** (`GfsLink.demander`, `GfsLink.onDemande`, `js/demande-message.js`, `js/demande-link.js`), prêt, publié après le « oui » du porteur ;
      **l'essai avec deux apps de test dans un vrai Grist** (`labo/run-demander.mjs`, 49 contrôles, fait 367). **À faire** : Board+ (`actions.demander`, le bouton) et Calendar+ (`actions.accepte`, `onDemande`) par leurs
      consignes, puis un essai avec les deux vraies apps.

### 5.5 La table d'un direct : être prévenu quand une autre table change

Une app qui fait passer un travail à plusieurs par une table du document (l'écriture en direct de Publipostage+ : une ligne par
paquet de frappes, une par personne pour la présence) doit savoir quand cette table change.

1. [T] **Grist ne prévient un widget que des changements de la table de sa section** (`TableNotifier`, `WidgetFrame.ts` ; faits
   vérifiés, 2). La table du direct est une autre table que celle de la section de GFS : aucun événement ne l'annonce, quelle
   que soit la façon dont GFS relaie. `fetchTable` est un appel au serveur du document, pas la lecture de la copie en mémoire
   qu'est `onRecords`.
2. [T] **Mesuré le 16/10** (labo, `run-direct.mjs`, **sans réseau**) : écrite par un cadre, une ligne arrive à un autre cadre
   en 20 ms (médiane) par la prévenance de Grist, 21 ms par un relais, **156 ms (p90 244) par une relecture toutes les 250 ms**,
   55 ms (p90 99) toutes les 100 ms, 265 ms toutes les 500 ms, 515 ms toutes les secondes : la prévenance plus la moitié de
   l'intervalle. Un réseau simulé à 50 ms par sens ne change pas cet écart (+108 ms à 250 ms). Une relecture coûte 5 à 9 ms pour
   14 à 54 Ko, 18 ms pour 280 Ko (faits vérifiés, 2).
3. [D] **L'app relit la table du direct par `fetchTable`, à ce rythme** : toutes les **250 ms** tant qu'une autre personne est
   présente (une ligne de présence récente) et que la page est visible ; toutes les **2 s** quand elle est seule ; jamais plus
   vite que toutes les **100 ms** ; à l'arrêt quand la page est cachée ou que l'app n'est plus active (`GFS_INACTIF`, 4.2,
   point 5). La table est déclarée dans `permissions.lit` (et `ecrit` pour y écrire) et le courtier relaie : GFS n'a rien à
   ajouter. Le délai que cela ajoute à celui de la prévenance de Grist est de **125 ms en moyenne et de 250 ms au plus**, pas de
   0,5 à 1,5 s. Défaut à confirmer sur un Grist en ligne (point 6).
4. [D] **Quand la table du direct est celle de la section** (la personne a lié la section de GFS à cette table), l'app n'a rien à
   relire : la prévenance de Grist arrive par `onRecords` (4.3). Le canal de l'app reste un détail interne (le `connect(rappel)`
   de son essai) : relecture ou prévenance, le rappel reçoit la liste complète des lignes.
5. [Q] **Une vignette relais** (une seconde section de GFS, liée à la table du direct, que Grist prévient et qui passe
   l'information à GFS par un canal local à la page) ramènerait le délai à celui de la prévenance (+1 ms mesuré). Elle coûte à
   la personne une vignette de plus à ajouter à la page et à garder, et à GFS un second mode d'ouverture. Elle ne se construit
   que si une mesure sur un Grist en ligne montre que la relecture ne suffit pas, et s'ajoute alors derrière le même canal de
   l'app.
6. [M] **À mesurer sur un Grist en ligne** : l'aller-retour réel d'une relecture, la charge de quatre relectures par seconde et
   par personne qui écrit, la charge de fond du point 7 (une lecture toutes les 3 s par page ouverte), les plafonds de l'offre,
   le délai de bout en bout entre deux navigateurs.
7. [M] **La lecture de fond de l'entrée automatique** (Publipostage+ à `71287c4`, `js/live-entry.js`). Une page qui n'écrit pas
   en direct n'est pas prévenue (point 1) : pour rejoindre seule le salon qu'une autre personne allume, l'app relit de loin en
   loin, et seulement quand rejoindre aurait un sens (l'extension « Édition collaborative » est active, un modèle enregistré
   de type document est à l'écran, la page est visible, rien n'est à perdre à l'écran, la personne n'a pas quitté le direct).
   Sans la table du direct : `listTables` toutes les 3 s. Une fois la table vue : sa lecture (`fetchTable`) toutes les 3 s, ou
   toutes les 10 s quand elle ne porte que des restes (une page fermée sans prévenir) ; après une lecture en échec, 6 s, 12 s
   puis 30 s. Dans un salon, les cadences du point 3 ne changent pas. Le courtier n'y ajoute rien : un appel de l'app est un
   appel à Grist (4.3), sans file, sans cadence ni plafond propres à GFS. **Mesuré le 19/10** (labo, `run-edition.mjs`, vrai Grist,
   avec la vraie app, une seule page, sans réseau, en français clair et en anglais sombre) : 4 `listTables` en 13 s tant que la table
   n'existe pas ; 4 lectures de `Publipostage_Direct` en 13 s une fois la table créée, vide et le modèle rouvert, de 8 à 12 ms chacune de
   l'app à Grist et retour ; aucune lecture de cette table dans les 13 s qui suivent l'arrêt du direct par la personne elle-même
   (elle n'y est pas ramenée avant d'avoir rouvert le modèle). À l'échelle : une page ouverte dans ces conditions lit une fois
   toutes les 3 s, donc N pages lisent N/3 fois par seconde (30 pages : 10 lectures par seconde), même quand personne n'écrit.
   Le plafond d'un Grist en ligne face à cette charge reste à mesurer (point 6) ; cadence et conditions sont celles de l'app, et
   GFS ne les limite pas.

---

## 6. Les données

### 6.1 Propriété et schémas

1. [T] Chaque app possède les tables de son préfixe et n'écrit pas celles d'une autre ; GFS possède `GFS_*`.
2. [T] Schémas versionnés, changements additifs seulement : jamais renommer ni supprimer une colonne publiée. Une colonne de
   sonde qu'une app ajoute puis retire dans la même opération (Form+ le fait pour tester le droit de modifier le schéma) n'est
   pas une colonne publiée ; `RemoveColumn` reste donc dans la liste de 3.3.
3. [T] Tolérer les colonnes inconnues ; ne jamais écrire une colonne absente : une seule `UpdateRecord` ou `AddRecord` sur une
   colonne inconnue annule tout le lot ; `AddColumn` sur un identifiant pris le renomme (`Replie2`).
4. [T] Une table lue par `fetchTable` rend toutes ses colonnes, dont les colonnes d'aide que Grist range dans la table
   (`gristHelper_…`) : les ignorer, comme les colonnes `GFS_…` que GFS ajoute aux tables classées (11.2, point 5). Une colonne
   ajoutée par `AddColumn` est masquée dans la section : la lire avec `includeColumns: 'normal'` (niveau `full`).

### 6.2 Créer une table

1. [T] Seulement avec l'accord de la personne (la question « Créer les tables du widget dans ce document ? » de Publipostage+,
   reprise par le kit) ; le courtier ne la pose pas, c'est le kit, dans l'app comme dans GFS. Préférer une ligne réservée d'une
   table existante (la ligne `reglages` de `Publipostage_Modeles`) à une table de plus (cahier, section 2).
2. [T] Après un `AddTable`, relire l'identifiant réellement créé (3.3, point 4 pour les noms ; chaque `AddTable` crée aussi une
   page dans le document).
3. [T] Une table créée par la galerie de Publipostage+ n'est pas préfixée : elle appartient à la personne (d'où `ecrit: ["*"]`).
4. [T] **La page que Grist crée pour une table de GFS** (préfixe `GFS_`, 25/11, demande du porteur : « une table principale, les autres dessous, repliée par
   défaut »). Grist pose chaque page au premier niveau, en bas du volet : GFS les range sous la page qui porte GFS (`UpdateRecord` sur `_grist_Pages`,
   `indentation` + 1 et `pagePos` juste après les dernières sous-pages, la position que calcule `placeBelow` du kit) et replie cette page par défaut
   (`_grist_Pages.options` = `{"collapsed": true}`, les autres clés de `options` gardées). Une seule fois par table : la marque `gfs.pages` (7.1, point 4) dit
   celles que GFS a déjà rangées ou vues ; une table qu'elle ne connaît pas se range (une table créée, un partage reçu, un document d'avant), une table qu'elle
   connaît ne se touche plus (la personne qui sort une page ou déplie la page ne la voit jamais revenir) ; la page de GFS ne se replie qu'au premier
   rangement. GFS ne touche ni une page déjà sous une autre page, ni une page qui montre autre chose que la table, ni quoi que ce soit quand il n'est pas sûr de sa
   propre page (section non reconnue, niveau sans accès complet, document en lecture seule ou « plus récent »). **Le repli se voit à l'ouverture suivante du
   document** : Grist lit `collapsed` une fois, à la création de la ligne de page (mesuré, faits vérifiés 175). `js/files/page-tree.js` ; déclenché à l'ouverture,
   après chaque `AddTable` d'une `OwnTable` (`onTableCreated`, js/files/own-table.js) et à chaque arrivée d'un partage.
5. [T] **La page que Grist crée pour une table qu'une APP crée** (03/12, choix du porteur « GFS les range », carte « Qui range, en retrait sous une page, les tables que
   Calendrier+ crée dans un document ? », règle : « à chaque fois que tu ajoutes une table, tu l'indentes sous une table existante, par défaut celle où est installé
   le widget, sinon là où GFS met les siennes »). Le courtier apprend ce que Grist rend après le lot de l'app (`onApplied`, `retValues` : pour chaque `AddTable`,
   `{ id, table_id, columns, views }`) et la page de chaque table neuve, qui vient à plat tout en bas du volet, passe sous la page de GFS, comme celles de GFS
   (point 4) : `UpdateRecord` sur `_grist_Pages`, `indentation` + 1 et `pagePos` juste après les dernières sous-pages. **Dans GFS, le widget installé est celui de GFS** :
   sa page est celle des tables de l'app. Une seule fois, à la naissance de la table : la marque `gfs.pages` ne les note pas (elles ne sont pas à GFS), la page de GFS
   ne se replie pas à cause d'elles, et une page que la personne ou l'app a déjà mise sous une autre, ou qui montre autre chose que la table, n'est pas touchée. Aucune
   lecture ni écriture n'est demandée à l'app : **elle ne lit ni n'écrit `_grist_Pages` ni `_grist_Views_section` pour cela dans GFS** (le courtier refuse ces lectures,
   non déclarées, `permissions.gristInterne`). Même règle pour toutes les apps et pour une table sans préfixe (3.3, point 2 ; point 3 ci-dessus). Un lot sans `AddTable`
   ne coûte aucune lecture. `js/files/page-tree.js` (`createdTables`, `PageTree.adopt`), `js/controller.js` (`onApplied`) ; mesuré dans un vrai Grist avec la vraie
   Calendrier+ (`labo/run-modeles-calendrier.mjs`, faits vérifiés 238).

### 6.3 Les lignes réservées

1. [T] Une ligne réservée d'une table de fichiers se déclare dans `exclure` (2.4) : l'explorateur l'ignore, l'app ne la montre
   jamais comme un fichier.
2. [T] GFS n'écrit jamais dans la table d'une app, sauf le nom d'un fichier (le porteur, 21/10) : quand la personne renomme un
   fichier dans l'explorateur, GFS écrit le nouveau nom, et lui seul, dans la colonne `colonnes.nom` de sa ligne (2.4), après
   avoir vérifié que la colonne existe ; ni date ni auteur. Un nom qu'un autre fichier de la même table porte déjà (casse et
   espaces autour ignorés, la règle de Publipostage+) est refusé dans la fenêtre. Une app ne réécrit donc jamais un nom périmé :
   elle ne met le nom dans la ligne qu'elle écrit qu'à la création du fichier et quand la personne l'a changé chez elle (guide
   des apps). **Réécrit le 04/11** (le porteur : « tout doit pouvoir se faire depuis l'explorateur, pour tous les fichiers de toutes les
   apps, avec une corbeille », la ligne du 21/10 « dupliquer et supprimer restent à l'app » est rouverte) : supprimer et dupliquer
   viennent aux fichiers des apps par une **recette que le manifeste déclare** (`suppression`, 2.4), jamais par un geste que GFS invente :
   **la corbeille d'une table d'app est livrée le 04/11** (lot 2 : `GFS_Corbeille` garde une copie de la ligne, 6.7) ; **la copie (« Dupliquer », Ctrl+C puis Ctrl+V)
   l'est aussi** (lot 3 : recette `copie`, 2.4 ; elle ajoute une ligne, comme l'app le ferait, et range la copie dans le dossier ouvert, 6.4, point 10). **Une app seule, sans GFS, garde sa propre gestion de ses fichiers** : GFS n'agit que d'après le manifeste, et
   seulement quand l'app est servie par lui. « Mettre à la corbeille » et « Dupliquer » sont grisés pour une app qui n'a pas de recette,
   et un clic dit pourquoi (`trash.appOnly`, `ex.notice.appOnly`) ; pour les PDF que GFS garde, la corbeille existe aussi (6.6, point 10). Une exception de plus est proposée, non tranchée :
   les colonnes d'aide `GFS_…` des tables classées, additives (11.7, point 6).

### 6.4 `GFS_Rangement`, le rangement commun

Dossiers et favoris, communs à toutes les apps, par personne (cahier 3.1 point 7, 6.7 point 3), et les apps installées du
document (7.4). Une seule table, créée avec l'accord de la personne à la première installation d'une app ou à la première
rangée d'un fichier, selon ce qui vient d'abord.

| Colonne | Type Grist | Contenu |
|---|---|---|
| `Utilisateur` | Text | Adresse e-mail de la personne ; vide si son identité n'est pas résolue (le rangement est alors partagé, comme `Utilisateur = ''` de Publipostage+) |
| `App` | Text | `id` de l'app ; vide sur une ligne d'état de dossier |
| `Fichier` | Text | Identifiant du fichier (2.4) ; vide sur une ligne d'état de dossier |
| `Favori` | Bool | Épinglé par la personne : un fichier, ou, sur une ligne d'état de dossier, le dossier (point 11) |
| `Dossier` | Text | Chemin séparé par « / » (`Factures/Clients A`) ; vide = racine |
| `Replie` | Bool | Lignes d'état de dossier seulement : dossier replié par défaut |
| `Valeur` | Text | Lignes réservées de GFS seulement (point 6) : un texte JSON |
| `Adresse` | Text | Colonne à formule déclenchée (point 9) : Grist y écrit l'adresse de la personne pour la ligne-sonde, rien pour les autres |
| `Name` | Text | Née le 22/12, déjà en anglais (aucun nom d'avant) : colonne à formule déclenchée (point 9) où Grist écrit `user.Name` pour la ligne-sonde, rien pour les autres |

1. [D] Une ligne par (personne, app, fichier) qui a un dossier ou un favori ; une ligne d'état par (personne, dossier) que la
   personne garde sans fichier (point 11). Un dossier existe tant qu'une ligne le nomme, celle d'un fichier ou celle d'un état ;
   les dossiers parents d'un chemin existent d'office.
2. [D] Modèle : `Publipostage_PreferencesModeles` (`js/template-preferences.js`), qui range déjà, par personne, l'épingle, le
   dossier (chemin avec « / ») et l'état replié.
3. [T] Changements additifs seulement, colonnes inconnues gardées ; désinstaller une app n'efface aucune ligne ; une ligne dont
   le fichier n'existe plus est ignorée.
4. [D] L'identité de la personne (`Utilisateur`) vient du mécanisme de Publipostage+ (une ligne ajoutée dont une formule
   déclenchée lit `user.Email`, point 9), que GFS lit lui-même : le porteur a choisi, le 22/10, un rangement « à soi seul », et
   non commun à tout le document. Sans identité (anonyme, adresse illisible, document en lecture seule, table pas encore
   créée), repli vide, jamais bloquant : le rangement est alors commun au document, et l'explorateur le dit (« Rangement
   commun au document »). Les lignes écrites sans identité (`Utilisateur` vide) restent dans la table, intactes ; une personne
   identifiée ne les voit plus, quiconque n'est pas identifié les voit toujours. Cette même adresse est donnée aux apps qui
   déclarent `identite` (3.4, point 6 ; 5.2, point 9), et à elles seules.
5. [T] Le rangement propre à une app (les dossiers personnels de Publipostage+) reste valable dans l'app ; l'explorateur de GFS
   le lit (champ `fichiers[].rangement`, 2.4) et ne l'écrit que si le manifeste le déclare (`rangement.ecriture`, point 8).
6. [T] Une ligne dont `Utilisateur` commence par `@` est une ligne réservée de GFS : l'état du document, jamais le rangement
   d'une personne. Trois à ce jour : `@document` / `gfs` / `apps`, les apps installées (7.4), `@document` / `gfs` / `structure`,
   le numéro de structure (point 16), et `@sonde`, la ligne-sonde (point 9), qui n'existe que le temps d'une lecture. Le
   rangement ignore toute ligne en « @ ». Une app n'écrit jamais cette
   table (6.1, point 1).
7. [D] GFS écrit ces lignes sur un geste de la personne dans l'explorateur, avant qu'aucune app ne soit ouverte (le porteur,
   21/10) : épingler un fichier, le déplacer, créer, renommer, déplacer ou supprimer un dossier (créer et supprimer : point 11).
   Chaque geste relit la table puis écrit en un seul lot ; un dossier renommé ou déplacé réécrit la ligne de chaque fichier qu'il
   contient et celle de chaque dossier gardé sans fichier, sous-dossiers compris ; un dossier ne va ni en lui-même ni dans un de
   ses sous-dossiers. Deux dossiers voisins ne portent pas le même nom (comparé
   comme la recherche) : renommer vers le nom d'un voisin est refusé, déplacer dans un dossier qui a déjà ce nom les réunit.
8. [D] **Qui fait foi (décision du porteur, 17/11, qui remplace celle du 21/10).** Le porteur a vu un dossier créé ou un fichier
   déplacé dans GFS ne pas se retrouver dans Publipostage+ (mesuré : faits vérifiés, 111) : deux listes pour un même document,
   alors que l'app doit rester utilisable seule. Pour une app dont le manifeste déclare `rangement.ecriture` (2.4), **la table
   de l'app fait foi**. GFS la lit et l'écrit : pour un fichier, il met à jour la ligne de la personne (toutes, s'il y en a
   plusieurs : l'app lit la dernière, GFS la première) ou en ajoute une, avec les seules colonnes déclarées (`utilisateur`,
   `fichier`, `dossier`, `epingle`), dans le même lot que ses propres lignes ; l'identifiant d'un fichier s'écrit en nombre quand
   la colonne est un entier. `GFS_Rangement` ne garde pour cette app que le repli (point suivant) et les lignes d'état de dossier.
   **Les dossiers sans fichier se gardent aux deux endroits** (point 11) : une ligne d'état dans `GFS_Rangement` et, si
   `ecriture.dossiers` est déclaré, une ligne d'état dans la table de l'app (la colonne du fichier porte la marque ; la colonne
   du dossier, le chemin) ; supprimer un dossier vide retire les deux. **Reprise** : au premier rangement d'un fichier de cette
   app, les lignes de `GFS_Rangement` que GFS avait écrites pour la personne passent dans la table de l'app (la première ligne de
   chaque fichier, comme la lecture ; une ligne sans dossier ni favori n'est reprise que si l'app a déjà une ligne pour ce
   fichier) et sont retirées de `GFS_Rangement`, dans le même lot : une ligne qui y resterait pourrait défaire plus tard un
   rangement fait dans l'app ; les dossiers sans fichier de `GFS_Rangement` passent chez l'app aussi. **Repli** : si la table
   de l'app ou l'une de ses quatre colonnes manque, GFS range comme avant, dans `GFS_Rangement`, et n'écrit rien chez l'app (une
   colonne absente annulerait tout le lot). Pour une app sans `ecriture`, rien ne change : la ligne de GFS d'un fichier passe
   devant le rangement propre de l'app, qui reste le point de départ sans elle ; GFS ne réécrit pas celui de l'app, et un fichier
   rangé dans GFS peut avoir une autre place dans l'app. **Ce que l'app fait de son côté** (consigne 072) : relire sa liste au
   retour de GFS (elle la charge au démarrage : une ligne que GFS écrit pendant qu'elle est ouverte pourrait doubler la sienne),
   et montrer les lignes d'état comme des dossiers vides. GFS n'ajoute jamais de colonne à l'app (6.1, point 3 pour sa table à
   lui seulement), ne donne aucune porte nouvelle au courtier (l'écriture est la sienne, par sa propre connexion, comme
   `suppression` et `copie`), et ne lit pas une ligne qui n'est pas celle de la personne. [M] Mesuré le 17/11 dans un vrai Grist
   (`prototype/labo/run-rangement-app.mjs`, 19 vérifications) : faits vérifiés, 111.
9. [T] **La sonde de l'adresse.** La colonne `Adresse` porte une formule déclenchée (`recalcWhen: 0`, `recalcDeps: null` : calculée
   à la création d'une ligne, jamais ensuite) : `user.Email if $Utilisateur == '@sonde' else ''`. Une fois à chaque ouverture
   de GFS, avant la première lecture du rangement ou à la première écriture, GFS ajoute une ligne `Utilisateur = '@sonde'`,
   relit `Adresse` par `fetchTable`, puis retire la ligne : en cas d'échec, un seul avertissement, et la ligne est retirée
   quand même. Seule la ligne-sonde reçoit une adresse (minimisation : aucune ligne de rangement n'en porte). La réponse,
   avec adresse ou sans, est gardée dans la mémoire de la page, jamais dans le navigateur (une autre personne sur le même poste
   doit être reconnue) ; sans table (la sonde ne la crée jamais), en lecture seule (la sonde n'écrirait que des refus) ou sur
   une erreur, rien n'est gardé et le geste suivant réessaie. Ne sont pas une adresse : une valeur vide, une erreur de la
   formule, `anon@getgrist.com` (l'anonyme de Grist), une valeur en « @ », ou qui n'a pas la forme `nom@domaine`. L'adresse
   se compare à la lettre près, telle que Grist la donne : Publipostage+ écrit la même chaîne (`user.Email`) dans
   `Publipostage_PreferencesModeles.Utilisateur`. Une table d'avant sans `Adresse` reçoit la colonne (6.1, point 3 : additif).
   GFS écrit cette formule par sa propre connexion : la capacité `formules` (3.4) ne concerne que les apps. [M] **Mesuré le
   22/10** dans le vrai moteur de Grist (grist-static, Pyodide ; `prototype/labo/run-identite.mjs`, 41 vérifications, fr/clair
   et en/sombre) : voir `faits-verifies.md`, section 3. Sous le niveau « Partagé » (11.4, point 2), une règle laisse chaque
   personne ajouter, lire et retirer sa seule ligne-sonde ; sans elle, la sonde est refusée à tout non-propriétaire. [M] Mesuré
   le 22/10 : faits vérifiés, 10.8. **Une ligne-sonde restée** (26/11) : le retrait part sans attendre ; si Grist refait la page entre
   l'ajout et le retrait, ou si l'onglet se ferme, il est perdu et la ligne reste. GFS la retire alors **en tâche de fond, 8 secondes après
   qu'il est prêt** (jamais au démarrage, une seule fois par ouverture, d'un seul lot, seulement s'il y en a) : celles dont `Address`
   est l'adresse de la personne, jamais celle d'une autre (elle retire les siennes à son tour), ni en lecture seule, ni dans un document
   qu'une version plus récente a préparé (point 16). Une ligne-sonde que la page lit puis ne retrouve pas (retirée par une autre page de
   la personne) ne dit pas que la personne est inconnue : rien n'est gardé, le geste suivant réessaie. [M] Mesuré le 26/11 : faits
   vérifiés, 185.
10. [T] **Copier, couper, coller** (décision du porteur, 04/11). Le presse-papiers de l'explorateur est **à lui** (une seule chose à
    la fois, en mémoire de la page : ni le presse-papiers du système, ni le navigateur ; il se vide à la fermeture de l'explorateur,
    parce que ce qui y attendait a pu changer pendant que la personne était dans une app). **Ctrl/⌘+C** copie un fichier (un dossier
    ne se copie pas : la phrase dit de le couper), **Ctrl/⌘+X** coupe un fichier ou un dossier, **Ctrl/⌘+V** colle dans le dossier
    ouvert : la vue « Moi » et ses dossiers, jamais « Récents », « Favoris » ni la corbeille (la phrase le dit). Une copie se colle
    autant de fois que la personne veut ; ce qui est coupé, une fois (**couper puis coller déplace** : c'est le rangement du point
    7, une ligne par fichier, le favori garde sa place, rien n'est dupliqué ; un dossier suit avec tout ce qu'il contient, et ne va
    ni en lui-même ni chez lui). Le fichier collé (ou copié) est rangé par une ligne de cette table pour la personne : la copie d'un
    fichier d'une app a sa propre ligne (`App`, `Fichier` = l'identifiant de la copie, `Dossier`), sans favori ; à la racine, aucune
    ligne n'est écrite. Un fichier copié qui a disparu entre-temps (supprimé ou mis à la corbeille par une autre personne) n'est pas
    collé : la phrase le dit. Le geste est refusé, avec sa raison, dans un document en lecture seule, pendant le choix d'un fichier
    pour une app (les gestes d'écriture y sont grisés), et dans un champ de saisie (la touche reste au texte, qui se copie comme
    avant) ; quand du texte est sélectionné, Ctrl+C copie ce texte. **Ctrl+D duplique d'un geste** (demande du porteur, 12/11 ; elle
    était laissée au marque-page du navigateur jusque-là) : même geste que « Dupliquer » du menu de la ligne (clic droit, Maj+F10,
    « Plus d'actions »), qui dit « Ctrl+D » ; la copie est rangée dans le dossier de l'original (pas dans le dossier ouvert), prend le
    clavier, et ne touche pas à ce qui est copié ou coupé. L'explorateur retient l'événement (`preventDefault`) pour que le navigateur
    n'ajoute pas de marque-page ; dans un champ de saisie (la recherche), Ctrl+D reste au navigateur. Un dossier ne se duplique pas
    (la phrase dit de le couper), ni à la corbeille ni pendant le choix d'un fichier, ni un fichier que l'app seule sait copier (mêmes
    phrases que Ctrl+C). Une touche tenue enfoncée ne fait qu'une copie ; deux appuis qui se suivent font deux copies, l'une après
    l'autre (la seconde lit le dossier quand la première y est rangée : deux noms différents).
11. [D] **Créer, garder et supprimer un dossier, même vide** (décision du porteur, 04/11 : « créer des dossiers et sous-dossiers », tout
    se fait depuis l'explorateur). Un dossier sans fichier tient à une **ligne d'état** : `App` et `Fichier` vides, `Dossier` = son chemin,
    `Utilisateur` = la personne (point 1). Un sous-dossier n'a que sa propre ligne : ses parents existent d'office. Une ligne d'une autre
    personne, une ligne réservée (point 6) ou un chemin vide n'est pas un dossier de la personne.
    - **Créer.** « Nouveau dossier » est le premier article du menu « Nouveau » de l'explorateur : le dossier naît dans le dossier ouvert (à la
      racine quand la vue n'est pas un dossier : « Récents », « Favoris », la corbeille), et la personne y est conduite. Une fenêtre du widget
      demande le nom et dit où il naît ; un nom vide, ou celui d'un voisin (comparé comme la recherche, point 7), y est refusé. La table
      `GFS_Rangement` est créée avec l'accord de la personne s'il n'y en a pas encore (6.2) ; le geste n'écrit que la ligne d'état. Pendant le
      choix d'un fichier pour une app, « Nouveau dossier » est refusé comme les autres gestes d'écriture, et les dossiers sans fichier ne sont
      pas montrés. **Quand rien ne peut s'enregistrer** (17/12, fait 333 : `writeBlock` : lecture seule, accès incomplet, tables aux anciens noms, version plus récente), l'article est
      grisé, jamais masqué, avec une mention courte et la raison en infobulle et au clic : sans l'accès complet, la mention et la phrase des types grisés
      de ses voisins, et « Depuis un modèle… » et « Importer » le sont aussi ; dans les trois autres cas, « Lecture seule » et la phrase de `writeBlock`, et
      seul le dossier est grisé (les types, la galerie et « Importer » ouvrent l'app, qui sait elle-même qu'elle est en lecture seule). **Le clic droit dans le vide de la liste** (demande du porteur, 02/12, go du 03/12) ouvre ce même menu « Nouveau », sous le
      pointeur, au dossier ouvert : mêmes articles, même ordre, mêmes raisons de grisé, aussi à la corbeille et dans « Partagés avec moi », où le
      bouton l'ouvre déjà. Le vide, c'est la zone de la liste hors d'une ligne, d'un titre de colonne, d'un bouton et de la barre de défilement :
      sous les dernières lignes, entre les vignettes, la phrase d'une liste vide. Ailleurs rien ne change : une ligne garde son menu, le volet des
      dossiers et les titres de colonne gardent celui du navigateur. Pendant le choix d'un fichier pour une app, le clic droit dans le vide dit
      la phrase du bouton grisé et n'ouvre aucun menu. Maj+F10 ou la touche Menu dans une liste vide l'ouvre aussi, quand le navigateur donne un
      point dans la liste (Chromium : le centre de la liste) ; sinon le menu du navigateur s'affiche, comme avant. Le menu ne tient pas dans un
      panneau de 700 × 400 sous le pointeur ni au-dessus : il est ramené dans le panneau, comme celui du bouton. [M] Faits vérifiés, 239.
    - **Rester.** Un dossier que la personne vide ne disparaît pas. Le geste qui le laisse sans fichier (déplacer, couper-coller, renommer ou
      déplacer un dossier) écrit sa ligne d'état **dans le même lot** ; **mettre à la corbeille** son dernier fichier l'écrit dans un lot à
      part, **silencieux** : sans la table `GFS_Rangement` (ou sans une de ses colonnes), GFS ne la crée pas et ne pose aucune question pour
      garder un dossier. La limite est dite : le dossier qu'un fichier tenait seul (un modèle que l'app range elle-même) disparaît alors avec
      lui, et revient avec le fichier restauré ; le lot échoue sans bruit (un avertissement) si Grist le refuse, le fichier est à la corbeille.
    - **Supprimer.** Un dossier **sans fichier**, sous-dossiers compris, se supprime (menu de la ligne, Suppr) : sa ligne d'état et celles de ses
      sous-dossiers sont retirées en un lot, **sans question** (rien n'est perdu : la corbeille est pour les fichiers) ; la phrase dit qu'il est
      supprimé. Un dossier qui a un fichier ne se supprime pas : l'article du menu est grisé (un clic redit pourquoi, comme Suppr) ; la personne
      vide le dossier d'abord. Un dossier que plus rien ne nomme (une autre personne l'a supprimé entre-temps) reçoit la phrase « Ce dossier n'existe plus ».
    - **Par personne.** Chacun voit ses dossiers sans fichier, jamais ceux d'un autre ; en supprimer un ne touche pas ceux d'un autre. Le
      rangement propre de l'app (point 5) n'est jamais écrit.
    - **Mettre un dossier en favori** (demande du porteur, 27/11 ; choix : « Dans Favoris, avant les fichiers » ; lot 1, les dossiers de « Moi »). La colonne `Favori`
      d'une **ligne d'état** dit que la personne a épinglé ce dossier (elle valait toujours faux jusque-là : une ancienne version de GFS la lit sans en tenir compte,
      seul le chemin compte). Aucune table ni colonne de plus. `setFiling` reçoit `pin` et `unpin` (des chemins) à côté de `add`, `drop`, `moved` et `merged`. **Épingler**
      un dossier qui a déjà sa ligne d'état allume `Favori` sur cette ligne (le même numéro) ; un dossier que ses fichiers seuls font exister reçoit **une ligne
      d'état**, épinglée, dans le même lot ; **retirer** éteint la ligne, sans l'effacer (le dossier reste ce qu'il était). **Renommer ou déplacer** le dossier
      garde sa ligne et son numéro : l'épingle suit (celle des sous-dossiers aussi). **Fusionner** un dossier épinglé dans un dossier qui existe : l'épingle passe au
      dossier d'arrivée. **Supprimer** un dossier épinglé retire sa ligne, et l'épingle avec elle ; Ctrl+Z remet la ligne **et** l'épingle (l'inverse de chaque geste est
      calculé avant l'écriture, comme pour le reste), Ctrl+Y la retire de nouveau. L'épingle s'affiche **avant** d'être écrite, comme les autres gestes de rangement
      (js/explorer/pending.js : `pinFolders`, `followPins`), et se défait si Grist refuse. **Favoris** montre les dossiers épinglés **avant** les fichiers épinglés,
      par nom, chacun avec son dossier du dessus à côté du nom ; la recherche les filtre comme les fichiers, un filtre de type les cache ; Entrée et le double clic
      ouvrent le dossier ; le compte du volet les ajoute aux fichiers. Un dossier épinglé qui n'existe plus (aucun fichier, aucune ligne : une autre personne l'a
      supprimé) n'est pas listé, et n'est pas compté. Celle d'un espace et d'un de ses dossiers est posée (lot 2,
      paragraphe suivant), celle d'un dossier reçu d'un autre document aussi (lot 3, après le lot 2). Le rangement propre d'une app (point 5) laisse la ligne d'état de GFS, et son épingle, en place.
    - **Mettre un espace, ou un de ses dossiers, en favori** (lot 2 de la même demande, 09/12 ; la même place : dans « Favoris », avant les fichiers). Un espace n'a pas de ligne
      d'état de « Moi » : l'épingle est **une ligne de plus du rangement de la personne**, sous l'app réservée `gfs-espaces` : `App = gfs-espaces`, `Fichier` = la **clé
      stable** de l'espace (`<clé>`) ou celle d'un de ses dossiers (`<clé>//<dossier>`, le chemin sous l'espace), `Favori` vrai, `Valeur` = `{"name": "<nom de l'espace au moment
      de l'épingle>"}`. Aucune table ni colonne de plus (`Valeur` existe déjà) ; **aucun droit n'est donné** (la ligne est celle de la personne, que les règles du partage ne
      laissent lire et écrire qu'à elle) ; `GFS_Spaces` et `GFS_Placement` ne sont pas touchées, une personne qui ne fait que lire l'espace l'épingle comme un propriétaire. `setFiling`
      reçoit `spacePin` (`[{ file, name }]`) et `spaceUnpin` (`[{ file, path }]`) à côté de `pin` et `unpin` : `splitWrites` (js/sharing/spaces-filing.js) trie les chemins
      épinglés entre ceux de « Moi » et ceux d'un espace, et lit la clé de l'espace dans `GFS_Spaces` (jamais de son nom : un espace renommé garde son épingle, qui montre alors son nouveau nom).
      **Épingler** une ligne qui existe déjà (éteinte) l'allume (`UpdateRecord` de `Valeur`), sinon `AddRecord` ; **retirer** efface la ligne (`RemoveRecord`) : une épingle d'espace n'est
      pas une ligne d'état, il n'y a rien à garder. « Espaces » seul ne s'épingle pas (la racine : article grisé, un clic dit pourquoi). **Une épingle perdue**
      (l'espace n'est plus lu : supprimé, ou l'accès retiré, Grist cache les deux pareil ; ou le dossier n'existe plus dans l'espace) **reste dans la table, jamais effacée toute seule**,
      et s'affiche **grisée** dans « Favoris » : cadenas, « Indisponible », ni poids ni date, et la phrase entière au survol, au double clic, à Entrée et dans la barre du bas (« Supprimé, ou votre accès
      a été retiré » pour l'espace ; « N'existe plus dans l'espace » pour le dossier). Rien d'autre n'agit sur une ligne grisée (ni F2, ni Suppr, ni glisser, ni partager) :
      seul « Retirer des favoris » l'efface. Son nom est celui de l'épingle (`Valeur.name`, le nom au moment où elle a été posée) ; si l'accès revient, ou si l'espace est recréé
      **sous la même clé**, elle se rallume sans geste. **Ctrl+Z** d'un retrait remet la ligne quand l'espace est lu (même grisée, s'il s'agit d'un dossier disparu), **pas** quand il ne l'est plus : la clé
      ne se devine pas. En mode « choisir un fichier » d'une app, les lignes grisées ne sont pas montrées. Le compte du volet les compte, comme les autres.
      **Limites connues** : une épingle perdue dont l'ancien nom est celui d'un autre espace lu peut s'afficher comme lui (le nom ne lève pas l'ambiguïté d'une clé disparue) ; une épingle
      posée par une version de GFS d'avant le 09/12 n'existe pas (rien à lire, rien à migrer).
    [M] Mesuré le 09/12 dans un vrai serveur Grist 1.7.19 (`labo/run-favoris-espaces.mjs`, quatre passages : propriétaire, éditeur, retrait de l'accès, éditeur après le retrait) : faits vérifiés, section 281.
    - **Mettre un dossier reçu d'un autre document en favori** (lot 3, 09/12 : « dossier et volet de gauche » ; le volet de gauche est décrit juste après). Un dossier reçu (« Partagés avec moi »,
      point 17 de 6.6) n'a pas d'identité stable : l'envoyeur ne donne à ses fichiers que le **nom** du dossier. L'épingle est une ligne du rangement de la personne sous l'app
      `gfs-dossiers-recus` (pas `gfs-recus`, qui est celle des fichiers reçus) : `Fichier` = l'identifiant du dossier reçu (`<table d'arrivée>:<nom>`), `Valeur` = `{"name": "<nom>"}`, `Favori`
      vrai ; aucune table ni colonne de plus, aucun droit, la table des arrivées n'est pas touchée. Dans la liste des dossiers en favori, son chemin est `grp:<identifiant>` (la clé de sa
      ligne) : `setFiling` l'aiguille (`pin`, `unpin`) vers cette ligne au lieu d'une ligne d'état. L'épingle est sur la ligne du dossier dans « Partagés avec moi » et dans son menu ;
      « Favoris » le liste comme une ligne de « Partagés avec moi » (« Partagés avec moi » à côté du nom, « À accepter » tant que des fichiers attendent, Entrée et le double clic l'ouvrent dans
      cette vue, d'où que l'on vienne). **S'il n'est plus reçu** (l'envoyeur l'a renommé, ou retiré ; tous ses fichiers sont refusés) l'épingle est **grisée** comme celle d'un espace perdu (cadenas,
      « Indisponible », « N'est plus reçu : l'envoyeur l'a renommé ou retiré, ou tous ses fichiers sont refusés »), jamais effacée toute seule, et se rallume si un dossier de même nom arrive de nouveau ;
      « Retirer des favoris » l'efface ; **Ctrl+Z la remet** (l'identifiant est connu, même grisée). Pendant le choix d'un fichier par une app, ces lignes ne sont pas montrées. **Limite** : un dossier
      renommé chez l'envoyeur ne garde pas son épingle (le nouveau nom est un autre dossier : il est à épingler de nouveau) ; l'ancienne reste, grisée, jusqu'à ce que la personne la retire.
    [M] Mesuré le 09/12 dans un vrai serveur Grist 1.7.19 (`labo/run-favoris-recus.mjs`, français clair et anglais sombre, aucune vérification en échec) : faits vérifiés, section 283.
    - **Les dossiers en favori dans le volet de gauche** (lot 3b, 09/12 : le porteur a choisi « Favoris avant "Moi" » sur la carte « Choisir où mettre "Moi" dans le volet de gauche avec les favoris »).
      Le bloc du haut (Ouverts, Récents, Favoris, Partagés avec moi, Corbeille, Pièces jointes de Grist) **ne change pas** : il reste collé en haut du volet. Les dossiers en favori ouvrent la zone qui
      défile, **avant « Moi »**, un trait les sépare de lui ; sans favori, ni ligne ni trait de plus (le volet est celui d'avant). Ce sont les mêmes lignes que « Favoris » (un dossier de « Moi », un
      espace ou un de ses dossiers, un dossier reçu d'un autre document, les épingles grisées), par nom puis par chemin ; le nom est écrit seul, son chemin entier (ou, pour une épingle grisée, la phrase
      entière) vient au survol. Un clic ouvre le dossier (un dossier reçu s'ouvre dans « Partagés avec moi », comme le double clic de « Favoris ») et la ligne du dossier ouvert est marquée ; le clic
      d'une ligne **grisée** dit sa phrase (même texte que le double clic de la liste) sans rien ouvrir. Le clic molette et le Ctrl+clic ouvrent un dossier dans un onglet du navigateur (point 18 ;
      `explorer-newtab.js`, `treeTarget`) ; un dossier reçu dit qu'il s'ouvre depuis « Partagés avec moi », une épingle grisée dit qu'elle n'est plus disponible (`otab.why.lost`, aussi pour la
      ligne grisée de « Favoris »). Pendant le choix d'un fichier par une app, aucune ligne grisée ni dossier reçu (comme « Favoris »). Rien ne s'écrit : le volet ne fait que lire les épingles.
      **Limites** : à 700 × 400 le bloc fixe prend 168 des 258 px du volet, la zone qui défile n'en laisse que 90 (trois lignes et demie) : avec quatre favoris, « Moi » se rejoint à la molette ou au
      défilement ; le volet ne limite pas le nombre de favoris (plus il y en a, plus « Moi » descend). On ne dépose rien sur une ligne en favori du volet : la ligne du dossier dans « Moi » ou dans
      « Espaces », plus bas, reste la cible.
    [M] Mesuré le 09/12 dans un vrai serveur Grist 1.7.19 (`labo/run-favoris-volet.mjs`, français clair, anglais sombre et français sombre, 26 vérifications chacune, aucune en échec) : faits vérifiés, section 287.
    [M] Mesuré le 27/11 dans un vrai serveur Grist 1.7.19 (`labo/run-favoris-dossiers.mjs`, 21 vérifications dans chacune des quatre combinaisons, aucune en échec) et dans
    un vrai Firefox (`test/favoris-dossiers-firefox.mjs`) : faits vérifiés, section 193.
    [M] Mesuré le 04/11 dans un vrai serveur Grist 1.7.19 avec les modèles de Publipostage+ (`labo/run-dossiers.mjs`, 44 vérifications dans
    chacune des quatre combinaisons, aucune en échec) et dans un vrai Firefox 159 (`test/dossiers-firefox.mjs`) : faits vérifiés, section 31.
12. [T] **Glisser-déposer un fichier ou un dossier sur un dossier** (demande du porteur, 04/11 : « drag & drop des fichiers dans des dossiers,
    en amont, en aval »). C'est une autre façon de demander **le déplacement du point 10** (couper puis coller) : le même rangement,
    les mêmes lignes écrites, les mêmes phrases (« Contrat est déplacé dans Facturation »), rien de plus. La ligne tenue est un fichier ou un
    dossier de la liste (ligne ou vignette) ; elle se dépose sur **un dossier de la liste** (en aval), **une ligne du volet des dossiers**
    (« Moi » comprise) ou **un lien du fil d'Ariane** (en amont : la racine, un ancêtre). Un dossier fermé du volet qu'on survole 700 ms
    s'ouvre, pour que son sous-dossier devienne une cible. La cible qui accepterait la ligne s'éclaire (le bleu de la sélection, cerné d'un
    trait plein) et le curseur dit « déplacer » ; **une cible qui ne changerait rien n'est pas acceptée** (le curseur dit « interdit », rien
    ne s'éclaire) : le dossier où est déjà le fichier ou le dossier, un dossier sur lui-même ou dans un de ses sous-dossiers, son dossier
    parent. Le glissement part des fichiers de « Récents » et de « Favoris » comme de ceux d'un dossier ; **il ne part pas de la corbeille**
    ni pendant le choix d'un fichier pour une app, et ce qu'un autre programme glisse sur l'explorateur (un fichier de l'ordinateur) n'est
    pas accepté. Rien ne se dépose sur « Corbeille » : mettre à la corbeille reste le geste de la corbeille (6.6, point 10 ; 6.7). La ligne tenue n'est gardée que
    dans la page, jamais dans le presse-papiers du système ; un fichier coupé (Ctrl+X) reste coupé après un dépôt. Les mêmes refus que le
    point 10 : lecture seule, accès incomplet (la phrase le dit). Au clavier, le même déplacement est Ctrl+X puis Ctrl+V, ou « Déplacer »
    dans le menu de la ligne ; le glisser est un raccourci pour la souris, jamais le seul chemin. [M] **Mesuré le 04/11** sous Chromium,
    dans un vrai Grist (grist-static), à 700 × 400, à la vraie souris (le bouton appuyé, la souris tirée, le bouton relâché ; le
    navigateur lance lui-même le glissement), en français clair et en anglais sombre (`labo/run-glisser-explorateur.mjs`, 30
    vérifications dans chacune, aucune en échec) : faits vérifiés, section 38. **Sous Firefox sans écran le dépôt n'aboutit pas au banc**
    (ni `drop` ni `dragend`, faits vérifiés 25) : `test/glisser-firefox.mjs` mesure ce qui s'y mesure (les lignes se tiennent, le départ, la
    cible qui accepte ou refuse) ; le dépôt à la vraie souris sous Firefox est à essayer chez le porteur.
13. [T] **Ctrl+Z (⌘+Z) défait le dernier geste de l'explorateur, Ctrl+Y (ou Ctrl+Maj+Z) le rétablit** (demande du porteur, 04/11 : « Ctrl+Z doit aussi
    faire revenir un fichier supprimé, et plus globalement toutes les modifications : renommage, déplacement, etc. » ; puis, à sa carte, « Oui, au clavier
    seulement » pour le rétablissement). L'explorateur garde une **pile des gestes qui ont
    abouti** (les 50 derniers, js/files/undo-stack.js) ; chaque appui défait **un seul geste, le plus récent**, dans l'ordre inverse, et dit ce qui
    est revenu (« Annulé : le nom « Contrat » est revenu », ou la phrase de la corbeille). Ce qui se défait : **mettre à la corbeille** (le
    fichier est restauré, à son numéro), **restaurer** (il retourne à la corbeille), **renommer** un fichier, **épingler ou désépingler**,
    **déplacer** un fichier ou un dossier (par le menu, couper-coller ou glisser-déposer, point 12), **renommer un dossier**, **créer un
    dossier** (il est supprimé), **supprimer un dossier** (il revient, avec sa ligne d'état), **copier ou dupliquer** (la copie va à la corbeille).
    **Défaire écrit comme le geste d'origine** (le rangement, le nom, la corbeille : mêmes lignes, mêmes refus : lecture seule, accès incomplet,
    table refusée). **Rétablir** : ce que Ctrl+Z vient de défaire se refait, un geste par appui, dans l'ordre inverse (« Rétabli : « Contrat » est de nouveau
    dans « Facturation » ») ; ce que Ctrl+Z écrit dépose de quoi le refaire dans une **seconde pile** (les 50 derniers), et ce que Ctrl+Y écrit dépose de quoi le défaire
    de nouveau : Ctrl+Z, Ctrl+Y, Ctrl+Z avancent d'un cran chacun, sans tourner en rond. **Un geste neuf vide cette seconde pile** : ce qu'on avait défait ne
    se refait plus (« Rien à rétablir »). **Rien de nouveau à l'écran** : ni bouton « Annuler » ni « Rétablir », seulement les touches (le menu de la ligne et
    la barre ne changent pas) ; **Ctrl+Maj+Z est Ctrl+Y** (⌘+Maj+Z sur Mac), et Ctrl+Maj+Y n'est pas lié. **Ce qui ne se défait pas** : « Supprimer définitivement » et « Vider la corbeille » (la fenêtre le dit avant) ; Ctrl+Z
    d'un geste qui portait sur un fichier supprimé pour de bon depuis dit « n'est plus là » et n'écrit rien. **Une annulation relit les
    fichiers d'aujourd'hui avant d'écrire** : un fichier qui n'est plus là (supprimé pour de bon depuis), dont le nom a changé depuis (par une autre
    personne ou une app), ou dont l'ancien nom est pris n'est pas touché, la phrase dit pourquoi ; **le rangement (dossier, étoile) est remis tel qu'il
    était avant le geste**, sans chercher si une autre personne l'a changé depuis ; un second appui pendant l'écriture est ignoré. **Remettre à la corbeille** un fichier qui tient à plus
    qu'une ligne (point 2.4, `appel` : un formulaire de Form+) attend l'app ouverte, comme le geste d'origine : la phrase dit d'ouvrir l'app, rien n'est
    écrit et **le geste reste à défaire (ou à refaire)** ; restaurer n'a pas besoin de l'app. La pile vit autant que la page (elle survit à la fermeture de
    l'explorateur et au passage d'une app à l'autre). **Dans un champ de saisie** (la recherche, une fenêtre), Ctrl+Z et Ctrl+Y restent ceux du texte ;
    pendant le choix d'un fichier pour une app, ils sont grisés comme le reste (la phrase le dit). [M] **Mesuré le 04/11** dans un vrai Grist
    (`labo/run-annuler.mjs`) et sous Firefox (`test/annuler-firefox.mjs`) : faits vérifiés, section 42.

14. [D] **« Ouverts » : revenir à un fichier déjà ouvert, sans repartir de l'arborescence** (demande du porteur, 04/11 : « un système d'onglet pour
    revenir sur un fichier ouvert et pouvoir faire des A/R entre plusieurs fichiers sans repartir à zéro dans l'arborescence » ; choix « la liste d'abord,
    les onglets vivants après » ; « pas d'ajout sur la barre flottante » dit le 04/11 d'un autre sujet, les réglages, puis la carte « où poser la liste » : le 10/11 l'option conseillée, la liste
    seulement dans l'explorateur, avait été prise ; **le 11/11 le porteur a choisi « Un 5e bouton sur la barre »** : la liste vit dans l'explorateur **et** sur la
    barre). Le volet a une première ligne, « Ouverts », avant « Récents » ; son nombre est celui des fichiers ouverts que la liste montre (aucun nombre quand il n'y en a pas).
    **Ce qui y entre** : un fichier précis que GFS a ouvert dans une app et que l'app a ouvert (le double-clic, Entrée, un lien entre apps, « Lire » un PDF que
    GFS garde). N'y entrent pas : un fichier vierge (« Nouveau », « Importer »), ce qu'une app ouvre toute seule (GFS ne le sait pas), ni un refus (la
    personne a annulé dans l'app, ou l'app ne connaît pas l'appel `ouvrir`). **La liste** : les huit derniers (un neuvième fait sortir le plus ancien), à
    plat (tous les dossiers, le dossier en indice), triée comme les favoris (par nom ; la tête de colonne change l'ordre) : son ordre ne bouge pas quand on
    passe d'un fichier à l'autre, c'est ce qui fait un aller-retour. Elle ne garde que des clés `app:id`, **rien dans Grist ni dans le navigateur** : le
    nom, le type, la date, le dossier et le poids sont ceux des fichiers d'aujourd'hui (un fichier renommé ou déplacé y est à jour, un fichier mis à la
    corbeille ou disparu n'y est plus) ; quand Grist recharge le widget, tous les cadres meurent et la liste est vide. **Le mot « affiché »** (jamais
    une couleur seule) est sur le fichier que l'app active montre, tant que c'est la session d'app que GFS a ouverte sur lui ; il s'efface quand l'app est
    remplacée ou qu'un fichier vierge s'ouvre. **Revenir à un fichier** : double-clic ou Entrée, comme partout (une autre app est d'abord priée de se
    fermer, point 5.4 point 3 ; la même app reçoit l'appel `ouvrir`) ; si l'app refuse, rien ne change et le fichier n'entre pas dans la liste.
    **« Retirer des ouverts »** est le deuxième article du menu d'une ligne, dans cette vue seulement : la ligne sort de la liste, le fichier et l'app ne
    bougent pas, la ligne suivante prend le clavier. Pendant le choix d'un fichier pour une app, la vue ne montre que ceux que l'app accepte. **Le 5e bouton de la barre, « Fichiers ouverts »**
    (11/11 ; `js/explorer/opened-bar.js`, `js/shell/dock.js`, 5.2 point 7) : le deuxième de la barre, entre « Fichiers » et « Apps » ; icône pile, **pastille qui porte le nombre**
    (le nombre est aussi dans le nom du bouton, « Fichiers ouverts : 3 ») ; **grisé, jamais masqué**, quand rien n'est ouvert, et son menu le dit (un article grisé dont
    le clic explique). Son menu (titre « Fichiers ouverts ») liste les mêmes fichiers **du plus récent au plus ancien** (le dernier ouvert en tête : l'aller-retour
    entre deux fichiers garde les mêmes places ; l'explorateur trie par nom) : l'icône du type (sans couleur : elle est réservée à l'explorateur), le nom (coupé par « … »
    avec son texte entier au survol), l'app en indice, et le fichier que l'app montre **en gras, avec un trait et son mot « affiché »** pour un lecteur d'écran. Un clic sur un
    autre fichier l'ouvre comme dans l'explorateur (une autre app est d'abord priée de se fermer, 5.4 point 3) ; **un clic sur le fichier affiché referme le menu sans
    rien relancer**. **La croix de la ligne (ou Suppr)** retire le fichier de la liste sans le fermer, et le menu se rouvre sans lui, le clavier sur la ligne qui prend sa
    place, **sauf pour le fichier que l'app affiche** (23/11, retour du porteur : « ça n'a pas trop de sens » de pouvoir retirer le fichier en cours) : sa croix reste, **grisée**,
    et son clic (ou Suppr) dit pourquoi sans rien retirer ; elle redevient une croix dès que l'app montre un autre fichier. **Un clic ailleurs referme le menu** (23/11, comme tout
    menu de GFS), **y compris dans le cadre de l'app** : un clic dans un sous-cadre ne remonte pas à la page de GFS (aucun `pointerdown`), donc le cadre ne prend plus la souris
    le temps du menu (`:root:has(.menu) .app-frame`, `css/gfs.css` : le premier clic ferme le menu, l'app ne le reçoit pas) et la fenêtre qui perd le focus (`blur` : un clic sur la page de
    Grist autour du widget) le referme aussi ; faits vérifiés, section 145 ; **« Rechercher un fichier… »** (demande du porteur, 23/11 : « ouvrir un document en recherchant
    son nom sans repasser par l'explorateur, dans l'onglet actif ou dans un nouvel onglet, par défaut l'onglet actif et une icône pour le nouvel onglet ») est l'article qui
    précède « Ouvrir un autre fichier… » : il ouvre la fenêtre « Ouvrir un fichier » (la liste avec recherche de la charte, `js/ui/pick-window.js`) sur **tous les fichiers
    vivants** de l'explorateur (la corbeille n'y est pas), par leur nom (mots dans n'importe quel ordre, accents, casse et ponctuation ignorés), l'app en indice, la coche sur le
    fichier que l'app affiche. **Un clic ou Entrée** ouvre le fichier **dans l'onglet actif** : il prend la place du fichier affiché, qui sort de la liste des ouverts, mais seulement
    quand le nouveau s'est bien ouvert (un refus, ou une annulation dans l'app, ne change rien) ; **le « + » de la ligne** (icône `tab-plus`, que la souris atteint et → au clavier,
    hors de Tab) ou **Ctrl+Entrée** l'ouvre **dans un nouvel onglet** : le fichier affiché reste dans la liste. Entrée dans la recherche ouvre le premier fichier trouvé. Le
    fichier déjà affiché ne se rouvre pas. Un fichier grisé, gardé par GFS ou d'une app absente passe par les mêmes gestes que dans l'explorateur (`Openings.openFile`, qui rend la
    promesse de `true` quand le fichier s'est ouvert). **Les onglets restent des lignes de la liste** : une seule app est vivante à la fois (les onglets vivants ne sont pas faits) ; au clavier, → va à la croix, ← revient, ↓ et ↑ ne s'y arrêtent pas, Début et Fin vont au premier et au dernier article. **« Ouvrir un autre fichier… »** montre
    l'explorateur, comme « Fichiers ». La barre est une barre d'app : elle s'efface sous l'explorateur, et le menu s'ouvre à côté d'une barre verticale, au-dessous ou au-dessus
    d'une barre horizontale, sans la recouvrir. **Les onglets
    vivants** (plusieurs cadres d'app gardés ensemble) **ne sont pas faits** : une seule app est vivante à la fois. [M] **Mesuré le 10/11** dans un vrai Grist
    (`labo/run-ouverts.mjs`) et sous Firefox (`test/ouverts-firefox.mjs`) : faits vérifiés, section 79 ; **le 5e bouton, le 11/11** (`labo/run-ouverts-barre.mjs`,
    `test/barre-ouverts-firefox.mjs`) : faits vérifiés, section 97.
15. [T] **Une liste longue ne construit que ce qu'on voit** (décision du porteur, 10/11, audit vitesse et poids : « Afficher seulement les lignes
    visibles »). À partir de 200 lignes (liste) ou vignettes (`WINDOW_FROM`, `js/explorer/explorer-window.js`), l'explorateur construit les lignes visibles et huit
    rangées de part et d'autre ; l'espace des autres est tenu par le remplissage du conteneur : la barre de défilement, Début, Fin, la molette et la position
    gardée au redessin sont ceux d'une liste entière. **Ce que cela impose** : toutes les lignes d'une vue ont la même hauteur (mesurée à l'exécution, 28 px,
    37 px en accessibilité renforcée ; le nom d'une vignette réserve deux lignes) ; le clavier, la sélection, le presse-papiers et « Ouverts » lisent les
    données de la vue, non le DOM (`reveal(index)` construit et amène à l'écran la ligne voulue) ; le clavier reste à la liste quand la ligne qui l'avait sort de
    la fenêtre ; `aria-rowcount` et `aria-rowindex` annoncent le vrai nombre de lignes et leur rang ; un glissement en cours tient les lignes en place jusqu'à sa
    fin. **Ce que cela ne fait pas** : la recherche Ctrl+F du navigateur ne trouve pas une ligne qui n'est pas construite (le champ de recherche de l'explorateur,
    lui, cherche dans toutes les données). [M] **Mesuré le 10/11** dans un vrai Grist et sous Firefox à 700 × 400 : faits vérifiés, section 87.

16. [T] **Le numéro de structure du document** (décision du porteur, 18/11 : « Oui, avec ton accord », pour que la bêta relise les documents de l'alpha).
    Une ligne réservée de plus dans `GFS_Rangement` (`Utilisateur` = `@document`, `App` = `gfs`, `Fichier` = `structure`, point 6), dont `Valeur` est le JSON
    `{ "structure": 2 }` (1 avant le passage aux noms anglais, 6.8) : un entier de 1 ou plus, la forme que cette version de GFS donne à ses tables dans CE document. Aucune table de plus, aucune colonne de
    plus (`js/files/structure.js`, `js/files/rangement.js`).
    - **Quand il s'écrit** : après un geste de la personne qui a écrit dans `GFS_Rangement` (installer une app, ranger ou épingler un fichier, créer un dossier),
      dans un lot à part qui part APRÈS celui du geste ; jamais avant, jamais seul, jamais plus d'une fois par ouverture, jamais dans un document en lecture
      seule. La table n'est créée, comme toujours, qu'avec l'accord de la personne (6.2, point 1) : le numéro n'ajoute aucune question. Le lot de la note ne fait
      jamais échouer le geste : sur un document où la personne n'est pas propriétaire (les lignes `@document` ne s'écrivent qu'aux propriétaires, 11.4, point 2),
      Grist refuse la note, GFS écrit un avertissement et n'insiste pas. Un document sans numéro (celui d'avant) n'est pas « ancien » : il se lit et s'écrit
      comme avant, et le numéro est noté au premier geste.
    - **Ce qu'il dit** : une version de GFS qui lit un numéro **plus grand que le sien** (`isNewer`) lit tout ce qu'elle sait lire et **n'écrit plus dans les
      tables de GFS** : les gestes qui écrivent sont grisés avec leur raison (`#writeBlock` du contrôleur, comme la lecture seule), une phrase le dit à
      l'ouverture, `Rangement` refuse d'écrire (`DocumentNewer`) et ne touche à aucune colonne. La phrase : « Ce document a été préparé par une version plus
      récente de GFS : il se lit, mais rien ne s'y enregistre. Pour y écrire, mettez l'adresse de la dernière version de GFS dans le champ du panneau de droite de
      Grist. » Seule exception, la ligne-sonde (point 9) : ajoutée puis retirée aussitôt, elle apprend l'adresse de la personne, sans quoi son rangement ne se
      lirait pas ; elle ne reste jamais dans la table. Une version qui n'a pas ce code (celles d'avant l'alpha) ignore la ligne (point 6) : elle n'est pas
      protégée, et c'est pourquoi le numéro commence avec l'alpha.
    - **Quand il monte** (`STRUCTURE`, `js/files/structure.js`) : quand une version change ce qu'une version plus ancienne ne sait ni relire ni ignorer : une
      colonne renommée, une ligne dont le sens change, un format de valeur qui n'est plus lisible. **Un ajout seul ne le monte pas** (une colonne, une ligne, une
      clé de plus : 6.1 point 3, 6.5 point 4) ; on ne le baisse jamais. Il vaut 1 pour toute l'alpha ; le premier lot qui le monte le dit dans son commit et dans
      la section des faits vérifiés, et ajoute au jeu de documents de référence de l'alpha (rejoué à chaque version) le cas qu'il rend illisible.
    - **Ce qu'il ne fait pas** : il ne migre rien (une migration se propose à la personne dans une fenêtre, avec son accord) ; il ne dit rien des tables des apps
      (chacune garde les siennes) ni du contrat GFS ↔ app (`contrat`, `gfs=`) ; il ne protège pas un document où GFS n'a encore rien écrit dans `GFS_Rangement`
      (les tables du partage se complètent par leurs colonnes, `extend: 'upgrade'`). [M] **Mesuré le 18/11** dans un vrai Grist (`labo/run-structure.mjs`, français
      clair et anglais sombre : 26 vérifications sur 26) et sous Firefox pour la phrase (`test/bulle-firefox.mjs`) : faits vérifiés, section 116.

17. [D] **Les choix de chaque personne dans les apps** (décision du porteur, 03/12 ; 5.3). Une sorte de ligne de plus : `App` =
    `gfs-choix` (`CHOICES_APP`, `js/files/app-choices.js`), `User` l'adresse de la personne, `File` l'identifiant de l'app,
    `Value` le JSON `{ clé: valeur }` (des chaînes) de son espace dans cette app ; `Folder` vide, `Favorite` faux. Une ligne par
    (personne, app), jamais sans adresse. Colonnes de la liasse existante (`User`, `App`, `File`, `Value`), aucune de plus,
    aucune table de plus. L'explorateur et le reste de GFS ignorent cette ligne comme celles de `gfs-shortcut`, `gfs-watch` et
    `gfs-suivi` ; une ligne illisible, un tableau ou une valeur qui n'est pas une chaîne y sont ignorés. Deux lignes pour une même
    (personne, app) : la première fait foi.

18. [T] **Un fichier ou un dossier dans un onglet du navigateur : clic molette, Ctrl+clic (⌘ sur Mac), Ctrl+Entrée** (demande du porteur, 04/12 : « un clic
    molette dans l'explorateur et dans la barre flottante » ; choix « fichiers et dossiers » ; `js/broker/new-tab.js`, `js/explorer/explorer-newtab.js`). Rien
    n'est écrit dans le document, aucune table de plus. **Changé le 08/12 (carte « Ctrl+clic choisit », point 20) : sur la liste de l'explorateur, Ctrl+clic
    choisit plusieurs lignes et n'ouvre plus d'onglet ; l'onglet y reste au clic molette, à Ctrl+Entrée et à l'article du menu. Le Ctrl+clic ne vaut plus que
    dans le volet de gauche et dans le menu « Fichiers ouverts ».**
    - **Où.** Sur une ligne de la liste de l'explorateur (liste et vignettes : le clic molette, plus le Ctrl+clic), sur une ligne du volet de gauche (un dossier,
      « Récents », « Favoris », « Partagés avec moi », la corbeille : clic molette ou Ctrl+clic), sur un fichier du menu « Fichiers ouverts » de la barre (le
      fichier que l'app affiche aussi : un clic simple ne le rouvrirait pas, un onglet à part le montre). Au clavier : Ctrl+Entrée (⌘+Entrée) sur la ligne choisie. Pour la souris sans molette, le toucher et
      le clavier : l'article « Ouvrir dans un onglet du navigateur » du menu de la ligne, juste sous « Ouvrir ». Alt+clic et Maj+clic gardent leur sens (rien
      ne s'ouvre). Un bouton de la ligne (☆, ⋯, rétablir, la flèche d'un dossier) garde son clic. Le bouton du milieu enfoncé est retenu (`preventDefault`) pour
      que le navigateur n'y mette pas son défilement automatique (Windows). Dans le menu « Fichiers ouverts », le menu reste ouvert, comme après un clic
      molette sur un lien.
    - **Quoi.** Un fichier vivant (un raccourci ouvre son fichier visé) : l'onglet l'ouvre comme un double-clic. Un dossier ou une vue : l'explorateur s'y place.
      Grisé avec une phrase (« grisé, jamais masqué »), et aucun onglet : ce qui vient d'un autre document (« Partagés avec moi » : il s'ouvre ici), les lignes de
      la corbeille, un raccourci dont le fichier n'est plus accessible, un fichier disparu, la vue « Ouverts » (sa liste est celle de l'onglet), un fichier verrouillé
      (app absente, extension éteinte, accès insuffisant : la phrase de son verrou, comme à l'ouverture), et le choix d'un fichier pour une app en cours.
    - **Comment.** Un nouvel onglet rouvre tout le document Grist, et c'est le GFS de ce nouvel onglet qui ouvre. L'adresse est celle de la page de Grist qui porte
      GFS : l'adresse REST du jeton (`…/o/<équipe>/api/docs/<document>`, bâtie sur l'adresse d'accueil du serveur) devient `…/o/<équipe>/doc/<document>/p/<page>`, où
      `<page>` est la vue de la section de GFS (`_grist_Views_section.parentId` ; sans `/p/N` Grist ouvre la première page, où GFS n'est pas ; Grist la ramène à son
      adresse courte). Ce qu'il faut ouvrir passe par un **souvenir court** sur le navigateur, dans le `localStorage` du cadre de GFS (clé
      `gfs.ouvrir.<document>.<table>`, la forme du souvenir de la reprise, 5.2 point 3, avec l'heure `at`) : le cadre est dans la même partition du navigateur
      dans les deux onglets. Le nouvel onglet le lit **avant tout autre départ** (le souvenir de l'onglet, le réglage de la vue, la racine ; même quand « Rouvrir au
      rechargement » est coupé : la personne vient de le demander), le **jette dès qu'il l'a lu**, et refuse un souvenir de plus d'une minute, du futur (au-delà de cinq
      secondes d'écart d'horloge) ou d'une autre personne (`who`). L'onglet s'ouvre avec `noopener` : sans lui le navigateur lui copie le `sessionStorage`, donc le
      souvenir de « Rouvrir » de l'onglet d'origine, et le nouvel onglet relancerait le fichier de l'origine ; avec lui, `window.open` ne rend rien et un blocage par
      le navigateur ne se voit pas (le souvenir expire alors tout seul). Sans accès complet, sans page de GFS reconnue, sans stockage du navigateur, ou si le
      navigateur refuse : aucun onglet, et une phrase qui le dit.
    - **Le geste doit partir dans le clic.** L'adresse est lue une fois (garde dix minutes) : le premier geste d'une session attend cette lecture avant d'ouvrir,
      les suivants ouvrent tout de suite. [M] Chromium laisse ouvrir après cette attente ; **Firefox et Safari n'ont pas été mesurés**.
    - **Le même fichier dans deux onglets** : le dernier enregistrement gagne (décidé par le porteur le 04/12, comme pour deux personnes) ; une seule personne et
      deux onglets ont chacun leur app, qui dit « modifié ailleurs » à l'autre. [M] vrai Grist 1.7.19 (Docker), Chromium, la vraie Publipostage+, 700 × 400, à la
      vraie souris et au vrai clavier (`labo/run-nouvel-onglet.mjs`, **30 vérifications**, français clair et anglais sombre) : le clic molette, le Ctrl+clic, Ctrl+Entrée,
      l'article du menu, le volet de gauche et le menu « Fichiers ouverts » ouvrent le bon fichier ou le bon dossier ; l'onglet d'origine ne bouge pas ; le nouvel
      onglet est sans lien avec lui (`window.opener` vide) ; le souvenir est jeté ; le bandeau « modifié ailleurs » apparaît dans l'onglet d'origine quand l'autre
      enregistre, et « Recharger la dernière version » rend le texte de l'autre. Faits vérifiés, 249. **Depuis le 08/12, le script `run-nouvel-onglet.mjs` met le
      clic molette là où il mettait le Ctrl+clic de la liste ; il n'a pas été rejoué depuis (vrai serveur Docker et vraie Publipostage+).**

19. [D] **Les flèches « Précédent » et « Suivant »** (demande du porteur, 04/12 : « vu que l'on tourne dans grist on ne change pas d'url ca rends donc les aller/retour
    plus compliqué » ; choix « Oui, avec la liste des endroits » sur la carte du même jour ; faits vérifiés 253 ; `js/broker/place-history.js`, `place-moves.js`,
    `js/shell/place-steps.js`). Deux boutons à icône seule (`chev-left`, `chev-right`) **dans la barre au-dessus d'une app** (en tête, 5.2, point 7) **et dans
    l'explorateur** (à gauche du fil d'Ariane : la barre s'efface sous l'explorateur), sur un seul historique. **Un endroit** est ce que la reprise après un
    rechargement retient (5.2, point 3) : un fichier (`key`, `name`) ou l'explorateur (la vue, le dossier) ; jamais le contenu d'un fichier, la recherche, le tri ni la
    position dans l'app. Un endroit que rien ne retrouve (un « Nouveau » pas encore écrit, une page que l'app a choisie elle-même) n'entre pas dans la liste.
    **L'historique** : 20 endroits au plus ; aller ailleurs coupe ce qui était « après » (comme un navigateur) ; revenir par une flèche ne dépose rien ; le même endroit
    deux fois de suite n'en fait qu'un ; une ouverture de fichier ne laisse pas l'explorateur « de passage » dans la liste. **Où il est gardé** : sur l'onglet
    (`sessionStorage`, `gfs.historique.<document>.<table>`, une fois la personne et ses 20 endroits : 3,5 Ko), **jamais dans le document**, avec le même interrupteur que
    « Rouvrir au rechargement » (coupé : ce qui était gardé est effacé et la liste ne vit que dans la page) ; un texte d'une autre personne ne sert pas. **Aller à un
    endroit** : la flèche rouvre le fichier dans son app (au prix d'une ouverture par « Fichiers ouverts » : le temps de l'app) ou montre l'explorateur au même endroit ; un
    fichier disparu ou caché par une règle dit la phrase de la reprise (`resume.gone`, `resume.locked`) et la personne reste où elle était ; un dossier disparu ramène au
    dossier du dessus. **Les pièces jointes de Grist** sont un endroit comme les autres (retour du porteur, 08/12 : « la flèche retour du panneau flottant ramène à la
    racine et pas au bon endroit dans l'arbo, là où était le fichier » ; faits vérifiés 273 ; `js/explorer/explorer-place.js`, `explorer-pj-place.js`) : la vue
    et son dossier « Table/Colonne » (`{ view: 'pj', path }`) ; depuis une pièce lue dans l'app, la flèche ramène à ce dossier et relit sa table, un dossier qui n'existe
    plus ramène à sa table, puis à la racine de la vue ; un rechargement de la page le retient aussi (5.2, point 3). **Le clic droit** (ou Maj+F10) sur l'une ou l'autre flèche montre la liste des endroits (le plus récent en haut, celui où la personne est marqué par un
    trait, du gras et le mot « ici » pour un lecteur d'écran) ; un clic sur une ligne y va ; depuis la barre, la liste s'ouvre à côté d'elle sans la recouvrir. **Grisées,
    jamais masquées** : sans endroit avant ou après, la flèche reste à sa place et un clic dit pourquoi. **L'historique du navigateur n'est pas touché** : GFS n'y ajoute
    aucune entrée (elles ne se retirent pas : mesuré, faits vérifiés 253). [M] Mesuré le 04/12 dans un vrai Grist, à 700 × 400, à la vraie souris et au vrai clavier, en clair et
    en sombre, en français et en anglais : faits vérifiés, section 253 (**Chromium seulement**).

20. [T] **Choisir plusieurs lignes de l'explorateur et les ranger d'un geste** (demande du porteur, 08/12 : « Ctrl+clic et Maj+clic pour gérer les fichiers dans
    l'explorateur », puis le rectangle tiré à la souris ; cartes du jour : « Ctrl+clic choisit », « Seulement dans le vide » (le rectangle : lot 2, pas encore codé),
    « Ranger, plus Atelier PDF » ; lot 1 : `js/explorer/explorer-selection.js` (le modèle), `explorer-pick.js` (la souris, le clavier, la peinture), `explorer-batch.js`
    (les gestes), `js/files/undo-stack.js` (`grouped`) ; étude : `docs/etude-selection-multiple.md`). Choisir n'écrit rien : un choix ne change aucun document.
    - **Choisir.** Un clic choisit une ligne et elle seule. Ctrl+clic (⌘+clic sur Mac, où Ctrl+clic est le menu) ajoute une ligne au choix ou l'en retire ; Maj+clic choisit
      de la ligne de départ à celle-ci (Ctrl+Maj+clic ajoute la plage) ; Maj+flèche, Maj+Début, Maj+Fin étendent ; Ctrl+A (⌘+A) choisit tout ce que la liste montre
      (pas dans le champ de recherche) ; **Espace** choisit la ligne du clavier comme un clic, **Ctrl+Espace** (⌘+Espace) l'ajoute au choix ou l'en retire, **Maj+Espace**
      choisit de la ligne de départ à elle (Ctrl+Maj+Espace ajoute la plage), sauf sur un bouton de la ligne et dans un champ de saisie (demande de Publipostage+ du 08/12 : les deux
      explorateurs sont identiques ; sur Mac, le système peut réserver ⌘+Espace et Ctrl+Espace : non mesuré) ; Échap vide le choix à partir de deux lignes (avec une seule, ou aucune, il ferme comme avant). Un choix vidé ne vise rien : Suppr,
      Entrée, F2 et Ctrl+C n'agissent pas sur la ligne où le clavier est resté (avant tout choix, la ligne du clavier répond encore : Entrée dès l'ouverture). Les lignes sont
      désignées par leur clé (fichier, `dir:chemin`, `grp:id`), jamais par le DOM : la liste fenêtrée (point 15) tient un choix de lignes non construites. Ce que la liste ne montre
      plus (autre dossier, recherche, filtre, fichier parti) sort du choix. `state.sel` reste la ligne du clavier : ce qui le lisait continue de marcher. Pendant le choix d'un
      fichier pour une app (5.4, point 2), une seule ligne : Ctrl+clic, Maj+clic, Ctrl+A choisissent la ligne et la phrase dit de n'en choisir qu'un. Le pied dit « n éléments
      choisis · poids », avec un bouton « Vider le choix » (une croix) qui vide le choix et rend le clavier à la ligne qui l'avait (la somme des fichiers, dossiers compris ; une pièce jointe citée deux fois n'y compte qu'une fois) et le rappel des touches.
    - **Gestes en lot.** Suppr : les fichiers vont à la corbeille (sans question : rien ne s'efface), un raccourci est retiré (le fichier n'est pas touché), un dossier se
      supprime quand plus rien n'y est (après les fichiers du même lot), le reste reste en place et la phrase le dit (un dossier qui n'est pas vide, un fichier que seule son
      app sait supprimer : 2.4 `suppression.appel`). À la corbeille : Entrée ou « Restaurer (n) » restaure tout ; Suppr supprime pour de bon après UNE question (le nombre,
      les cinq premiers noms) ; rien de cela ne s'annule. Ctrl+X, Ctrl+C, Ctrl+V : ce qui peut l'être est retenu (un dossier se coupe, il ne se copie pas), la phrase dit combien ne
      l'a pas été ; le collage range les lignes rangées dans le choix. Ctrl+D duplique chaque fichier dans son dossier. « Déplacer… » ouvre la fenêtre des dossiers UNE fois.
      « Épingler en favori (n) » : si l'une des lignes ne l'est pas encore, toutes le deviennent, sinon plus aucune ; raccourcis et espaces sont laissés (une phrase le dit quand rien
      ne peut l'être). Glisser une ligne du choix emmène tout le choix (une pastille « n éléments choisis » suit le curseur) ; un dossier du choix ne le reçoit pas ; une ligne hors du choix part
      seule. Un dossier qui part avec des fichiers du même lot ne les déplace pas une seconde fois.
    - **Un seul Ctrl+Z, un seul Ctrl+Y par geste en lot** (`UndoStack.grouped`) : tout ce que chaque fichier dépose pour se défaire, pendant le geste et jusqu'à ce que les
      écritures parties soient finies (un geste affiché d'avance ne dépose qu'une fois écrit : `settle`), forme UNE entrée ; son annulation en dépose une seule pour le
      rétablissement ; un fichier qui n'a rien déposé n'y est pas. Chaque geste dit UNE phrase de bilan (combien, et combien restent en place).
    - **Grisé, jamais masqué.** Le menu d'une ligne du choix est celui de tout le choix : « Épingler (n) », « Dupliquer (n) », « Déplacer… (n) », « Mettre à la corbeille (n) » ; « Ouvrir »,
      « Ouvrir dans un onglet », « Partager… » et « Renommer » y restent, grisés, et le clic dit de n'en choisir qu'un (Entrée, F2 et Ctrl+Entrée de même, sauf Entrée à la corbeille).
      Dans « Partagés avec moi » et « Pièces jointes de Grist » (lectures seules), les gestes en lot sont grisés avec leur phrase.
    - **Le rectangle tiré à la souris** (lot 2, 09/12 ; cartes « Seulement dans le vide » puis « Marge à droite » ; `js/explorer/explorer-lasso.js`). Il ne part QUE du vide : la
      **marge de 18 px à droite des lignes** (`.ex-list`), le dessous de la dernière ligne, l'espace entre deux vignettes ; jamais d'une ligne (tirer une ligne déplace toujours
      le fichier), ni de l'en-tête, d'un bouton, de la barre de défilement. Les lignes qu'il coupe prennent le choix (calculées par la géométrie de la grille : aussi les lignes
      d'une liste fenêtrée que la page n'a pas construites) ; avec Ctrl, ⌘ ou Maj tenu au départ, elles s'ajoutent au choix d'avant ; un clic dans le vide, sans mouvement, vide le
      choix ; Échap pendant le tirage rend le choix d'avant ; près du bord haut ou bas de la liste, elle défile (de plus en plus vite) et le rectangle la suit. Il demande 4 px de
      mouvement (au-dessous, c'est un clic). Pendant un choix de fichier pour une app (une seule ligne), il dit d'en choisir un. Au toucher, on fait défiler : pas de rectangle.
    - **Hors de ce lot** : partager plusieurs fichiers d'un coup (droits, Sync+), l'Atelier PDF sur plusieurs PDF (lot 3, au fil de l'Atelier PDF).
    - [M] vrai Grist (grist-static), Chromium, 700 × 400, à la vraie souris et au vrai clavier (`labo/run-selection-multiple.mjs`, `labo/run-rectangle.mjs`, français clair et anglais
      sombre) : faits vérifiés, 269. **Firefox, Safari, ⌘+clic sur Mac et le toucher ne sont pas mesurés dans un navigateur.**

21. [T] **La recherche reste dans le dossier ouvert tant que la personne n'a pas dit « Partout »** (demande du porteur, 08/12 : « le bouton pour chercher par nom en haut ne tient pas
    compte du dossier, il cherche dans tout Grist », carte « Ce dossier, avec "Partout" » : « ce dossier d'abord »). Dans un dossier de « Moi » (ou des Espaces), et dans un
    dossier des pièces jointes de Grist, le champ « Rechercher » et le filtre de type ne cherchent que **ce dossier et ses sous-dossiers** (`searchesHere`,
    `js/explorer/explorer-model.js`). Un bouton **« Partout »** sort du dossier (tous les dossiers du document), enfoncé tant que c'est le cas, et un second clic revient à « ce
    dossier » ; il est entre le fil d'Ariane et le champ, caché sans recherche et à la racine (là, tout est déjà cherché, comme avant). Le fil d'Ariane dit où ça cherche
    (« Moi › Contrats › Résultats », puis « Moi › Résultats » partout). Une recherche sans résultat dans le dossier le dit (« Aucun fichier de « Contrats » ne correspond. ») et
    propose « Chercher partout » (jamais une impasse). **« Partout » est l'endroit où la personne l'a dit** (la vue et le dossier : `state.wide`) : un autre dossier repart de « ce
    dossier », et la recherche finie (champ vide, aucun type) la suivante aussi ; effacer le champ en tapant par-dessus un autre mot garde « Partout ». Récents, Favoris, Ouverts,
    la corbeille et « Partagés avec moi » sont déjà des listes à plat : rien ne change. **Dans les pièces jointes de Grist**, « Partout » lit d'abord les tables à pièces qui ne l'étaient
    pas encore (une à la fois, la phrase « Lecture des pièces jointes de toutes les tables… » tient la place d'un « Aucun fichier » trompeur), puis la recherche les couvre ; une table qui ne se lit pas
    est dite (« 1 table ne se lit pas : la recherche ne la couvre pas. »). [M] Mesuré le 08/12 dans un vrai Grist 1.7.19, à 700 × 400, en français clair et en anglais sombre
    (`prototype/labo/run-recherche-dossier.mjs`, 27 vérifications) : « contrat » cherché dans « Contrats » trouve ses fichiers et ceux de « Archives », pas celui de la racine ; « Partout »
    le fait entrer, le second clic le retire ; la barre tient à 700 × 400 (le bouton, le champ et « Nouveau » entiers) ; la phrase d'une liste vide nomme le dossier ; un autre dossier et la
    racine se comportent comme dit ; les pièces jointes lisent « Factures » à « Partout ».

22. [T] **Modifier le texte déjà écrit d'un PDF (Atelier PDF, lot 4d-1, demande du porteur du 08/12 : « la killer feature, ce sera de pouvoir modifier le contenu déjà présent »)**.
    Aucune action de plus ni de capacité : tout se passe dans l'Atelier, dans son cadre isolé (`prototype/atelier/`, sans `allow-same-origin`), et rien n'est écrit dans le document Grist
    avant « Enregistrer ». Une retouche est une entrée de `page.edits` (la liste des ajouts du lot 4a), de genre `retext` : `{ k: 'retext', id, key, was, now, align }`, où `key` désigne
    la ligne (sa place dans le PDF, donnée par le moteur), `was` son texte d'origine (la retouche est refusée si la ligne n'est plus celle-là), `now` le texte tapé et `align`
    (`left`, `center`, `right`) ce qui reste en place quand la ligne change de longueur (centre et droite : une ligne d'un seul morceau seulement). Une retouche dont le texte est redevenu
    celui d'origine disparaît. Le texte tapé est dans le plan et le brouillon durable **dès le premier caractère** ; la page se redessine 350 ms plus tard (depuis le 09/12, lot 4d-3, à la sortie du
      texte : point 24). Depuis le même jour, la fenêtre n'a plus de volet de droite ni de liste : un clic dans le texte de la page y pose le curseur (point 24).
    - **Lecture** (`atelier/retext-*.js`) : le flux de contenu de la page est rejoué (état de texte, matrices, `Tj` `TJ` `'` `"`), chaque opération « montrer du texte » est rapprochée, dans
      l'ordre, de celle que donne pdf.js ; si les deux listes n'ont pas la même longueur (texte rangé dans un objet formulaire, par exemple), la page est dite illisible et la fenêtre propose
      « Modifier la page ». Les largeurs viennent du dictionnaire de police du PDF, jamais de pdf.js. Les lignes sont rangées par la géométrie du texte, penché ou non.
    - **Écriture** : le mot retiré disparaît du fichier (il n'est ni caché dessous, ni cherchable) ; le texte neuf s'écrit dans la police du document quand toutes ses lettres y sont déjà
      (un sous-ensemble ne garde que les lettres utilisées), sinon dans la police standard voisine (Helvetica, Times, Courier) avec l'avertissement `font` ; hors de cette police, « ? »
      (`chars`) ; une ligne qui dépasse de la page (`edge`). Une ligne écrite en plusieurs morceaux se réécrit, et les morceaux qui la suivent sont décalés de la différence de largeur
      (elle ne se centre pas). Une ligne grisée dit pourquoi : invisible (texte caché sous un scan), police dessinée lettre par lettre (Type 3), écriture verticale, codes non lisibles, texte
      écrit deux fois l'un sur l'autre (gras simulé), texte penché.
    - **Ordre** : la retouche du texte est faite avant les ajouts du lot 4a et avant la rotation de la page ; les coordonnées sont celles de la page droite, en points, origine en haut à gauche.
    - [M] vrai Grist 1.7.19, Chromium, 700 × 400, vraie souris et vrai clavier (`labo/run-atelier-retext.mjs`, 63 vérifications, français et anglais, clair et sombre) : faits vérifiés, 275.
      **Pas mesurés** : Firefox, un PDF chiffré, un vrai PDF de Word ou de PowerPoint, le texte vertical, les polices Type 3, un texte rangé dans un objet formulaire (illisible, dit), les
      scans (aucun texte : pas de reconnaissance de caractères), un PDF de plusieurs pages à pages de tailles différentes.

23. [T] **Modifier un paragraphe en entier, qui se réorganise (Atelier PDF, lot 4d-2, choix du porteur du 08/12 : « Aussi réorganiser les paragraphes »)**.
    Même cadre que le point 22 (rien n'est écrit dans Grist avant « Enregistrer », tout dans le cadre isolé de l'Atelier), même liste `page.edits`, même entrée `retext` : `{ k: 'retext', id, key, was, now, align }`
    avec, pour un paragraphe, `key` = `'p/'` + la clé de sa première ligne (40 caractères au plus), `was` son texte d'une pièce, `now` le texte tapé (un retour à la ligne tapé, Maj + Entrée, coupe le
    paragraphe à cet endroit ; une ligne blanche garde sa place) et `align` toujours `left`. Le texte tapé est dans le plan et le brouillon durable **dès le premier caractère**.
    - **Reconnaître un paragraphe** (`atelier/retext-para.js`, le moteur envoie `paras` avec `lines`) : au moins deux lignes horizontales (dans la page vue, tournée ou non) de même police, même taille, même
      couleur, alignées à gauche (la première peut être en retrait), à intervalles réguliers, et dont chaque ligne s'est arrêtée parce que le premier mot de la suivante n'y tenait plus. Au moindre doute,
      ce sont des lignes : une phrase qui finit au bout de la ligne suivie d'une majuscule (signature, adresse), une ligne qui a une voisine sur la même ligne de base (cellule de tableau, deux colonnes),
      une écriture mêlée (une amorce en gras), un texte de moins de 12 fois la taille de large ou de moins de la moitié de la largeur du texte de la page, un texte de plus de 2800 caractères.
      La police est reconnue par la police du dictionnaire (une même police sous plusieurs noms de ressource, comme en fait pdf-lib, reste la même). Un paragraphe justifié l'est quand toutes ses lignes
      pleines finissent au même bord droit (avec deux lignes : quand ses espaces sont plus larges que celles de la dernière).
    - **Recouper** (`atelier/retext-reflow.js`) : le texte est coupé à la largeur d'origine, glouton, à l'écart d'origine entre les lignes (les lignes qui existaient reprennent leur place exacte, les
      suivantes s'alignent dessous), dans la police du document quand toutes ses lettres y sont, sinon dans la police standard voisine pour tout le paragraphe (`font`). Un paragraphe justifié reste
      justifié (les espaces de chaque ligne pleine s'élargissent jusqu'au bord droit, d'une fois et demie au plus) ; la dernière ligne et celle d'avant un retour à la ligne tapé gardent leur largeur
      naturelle. Toutes les lettres des anciennes lignes sont retirées du fichier. Avertissements : `below` (nouveau : le paragraphe plus long passe sur le texte d'en dessous), `edge`, `font`, `chars`.
    - **La fenêtre** : « Par paragraphe » (au départ) ou « Par ligne ». Par paragraphe, la liste a chaque paragraphe d'une pièce (étiquette « n lignes ») et les lignes qui n'en font pas partie ;
      par ligne, toutes les lignes. « Par paragraphe » est grisé sur une page sans paragraphe (un clic dit pourquoi). Un paragraphe reste aligné à gauche (centre et droite grisés). Une retouche de ligne
      et une de paragraphe ne touchent jamais les mêmes lignes : un paragraphe retouché en entier absorbe les retouches de ses lignes (le texte montré les contenait), et ses lignes sont grisées
      « par ligne » (un clic dit : passer à « Par paragraphe » ou remettre l'original). « Annuler » revient dans la façon de choisir du geste défait.
    - [M] vrai Grist 1.7.19, Chromium, 700 × 400, vraie souris et vrai clavier (`labo/run-atelier-retext.mjs`, 96 vérifications dont la partie 7, français et anglais, clair et sombre) : faits vérifiés, 276.
      **Pas mesurés** : Firefox, un PDF chiffré, un vrai PDF de Word ou de PowerPoint, un paragraphe d'écriture mêlée (reste par ligne), un texte sur deux colonnes ou en tableau (reste par ligne),
      les scans, un PDF dont les polices sont des sous-ensembles sans les lettres nouvelles (police voisine, dit).

24. [T] **Modifier le texte directement dans la page (Atelier PDF, lot 4d-3, retour du porteur du 09/12 : « juste avoir le curseur dans le texte que l'on veut modifier, comme un document modifiable classiquement, sans le volet à droite »)**.
    Le modèle des points 22 et 23 ne change pas (même entrée `retext`, même brouillon durable dès le premier caractère, même moteur) ; seule la fenêtre change : elle n'a plus de volet à droite ni de liste.
    - **Ouverture** : la page est montrée à la largeur de la scène, comme un document (ses lettres se lisent, on la fait défiler) ; « Page entière » (touche 0) la montre entière. Chaque texte a sa boîte
      (pointillée pour un texte grisé : jamais cachée) ; le clavier va de boîte en boîte aux flèches, Entrée choisit.
    - **Un clic dans un texte** (ou à moins de 6 pixels de sa boîte : la boîte est minuscule quand la page est entière) le choisit, agrandit la page dessus quand ses lettres font moins de 10 pixels
      (on vise 15, jamais plus de six fois la page entière, sans que le texte sorte de la scène) et pose **un champ opaque exactement sur lui** : même taille de lettres, même place, même largeur (un paragraphe garde
      sa largeur et se recoupe), le fond de la couleur la plus fréquente sous le texte dans l'image du moteur, **le curseur à l'endroit cliqué**. Un clic sur un texte grisé le choisit et dit pourquoi en bas, sans champ.
    - **Pendant la frappe**, la page derrière le champ montre le texte choisi **effacé** (une retouche au texte vide, que le moteur sait écrire : ligne et paragraphe) : aucune lettre de l'ancien dessin ne
      dépasse du champ. 350 ms après la dernière lettre le moteur est rappelé pour son seul rapport (l'image est jetée) : les avertissements `font`, `chars`, `edge`, `below` s'affichent en bas, en rouge, en direct.
    - **Fin de la saisie** : un clic ailleurs ou sur un bouton de la barre, Échap (un second Échap défait le choix, un troisième ferme la fenêtre), Entrée pour une ligne ; **dans un paragraphe Entrée coupe une ligne**
      (le « Maj + Entrée » du point 23 n'est plus nécessaire, il fait de même). La page se redessine aussitôt, dans la police du document.
    - **La barre** : « Par paragraphe » / « Par ligne », les trois alignements, « Remettre l'original » (son infobulle redit le texte d'origine), le compte ; grisés, jamais masqués, un clic dit pourquoi
      (la phrase du bas). Les boîtes se mettent à jour sur place : une boîte que la souris vient d'enfoncer ne disparaît pas avant le clic (sans quoi Chrome ne rend pas le clic).
    - [M] vrai Grist 1.7.19, Chromium, 700 × 400, vraie souris et vrai clavier (`labo/run-atelier-retext.mjs`, 109 vérifications, français et anglais, clair et sombre) : faits vérifiés, 277.
      **Pas mesurés** : Firefox, un PDF chiffré, un vrai PDF de Word ou de PowerPoint, un PDF à fond sombre (la couleur du fond est vérifiée sur des données, pas sur une page de ce genre), le toucher.
      **À savoir** : le champ s'écrit dans la police du système (Helvetica, Arial), pas dans celle du document : seule la page, redessinée à la sortie, montre la vraie police.

25. [T] **Poser une image ou sa signature sur une page de l'Atelier PDF (lot 4b-1, demande du porteur du 09/12 : « images, signature simple »)**.
    Aucune action de plus ni de capacité : tout se passe dans la fenêtre « Modifier la page » (lot 4a) et dans l'Atelier, dans son cadre isolé (`prototype/atelier/`, sans `allow-same-origin`) ; rien n'est
    écrit dans le document Grist avant « Enregistrer ». Deux gestes de plus dans la colonne d'outils (des actions, pas des outils : ils n'ont pas d'état) : « Poser une image » (touche I) et « Poser ma signature » (touche S).
    - **Le modèle** : une entrée de `page.edits`, de genre `image` : `{ k: 'image', id, ref, x, y, w, h }`, en points, origine en haut à gauche, dans le repère de la page droite avant la rotation du plan (comme les autres
      ajouts). `ref` est une référence de la réserve (`^[a-z0-9]{1,24}$`) : **les octets de l'image ne sont jamais dans le plan**, ils vivent dans la réserve (`atelier-pictures.js`), une fois par image quel que soit
      le nombre de pages qui la posent. Une référence abîmée refuse tout le plan ; une boîte sans taille est écartée.
    - **La réserve** : le moteur prépare chaque image (`pictures.js` : l'orientation EXIF appliquée, 3000 pixels de côté au plus, PNG ou JPEG ; GIF, WebP, BMP, AVIF deviennent un PNG), la réserve garde les octets
      pour le moteur, un aperçu en adresse `data:` pour la fenêtre (la politique de GFS n'accepte pas `blob:`) et les octets pour le brouillon. **Les mêmes octets (empreinte SHA-256) sont la même image**, même choisis
      deux fois ; une signature dessinée n'est jamais prise pour une image choisie. Limites : 40 images par travail, 12 Mo par image préparée, 60 Mo en tout, 40 Mo par fichier ; au-delà, une phrase dit pourquoi
      (`at.ed.image.many|size|read|engine`) et rien n'est posé.
    - **Vers le moteur** : l'image part avec la **première** demande (aperçu, mesure, rendu, fabrication) qui la nomme, une seule fois par moteur (`pics: [{ ref, mime, bytes }]`, contrôlé à l'arrivée) ; le
      PDF fabriqué l'embarque **une fois par document** (clé `image:<ref>`) même posée sur dix pages. Une image dont les octets manquent ne dessine rien et ne fait rien échouer.
    - **La pose** : au milieu de la page, à la moitié de ses pixels (144 points par pouce), jamais plus de la moitié de la page de chaque côté, au moins 12 points. On la déplace, on la tire par un coin (ses proportions
      restent, le coin opposé reste en place, le plus grand des deux gestes décide), on la retire, « Annuler » la défait.
    - **La signature** : un cadre où l'on dessine (souris, stylet, doigt ; noir ou bleu), « Placer sur la page » rogne le tracé en un PNG transparent posé à la moitié de sa largeur d'écran, « Reprendre » repose la
      dernière de ce travail sans la redessiner. **Ce n'est pas une signature électronique au sens légal** (ni certificat, ni horodatage) : le cadre le dit. Grisés, jamais masqués : « Effacer », « Placer » sans tracé,
      « Reprendre » sans signature ; un clic dit pourquoi.
    - **Brouillon durable** : les octets de chaque image posée sont écrits une fois, avant le plan qui la nomme (une clé par image dans la base `gfs-atelier`) ; les images qu'aucun point de retour ne pose plus
      sont effacées. Au rechargement, une image dont les octets ont disparu n'est jamais reprise : ses modifications sont retirées et comptées, et la reprise le dit (`at.resume.lostPics`).
    - [M] vrai Grist 1.7.19, Chromium, 700 × 400, vraie souris et vrai clavier (`labo/run-atelier-picture.mjs`, 64 vérifications, français et anglais, clair et sombre ; PDF enregistré lu par `pdfimages` et `pdftoppm`) :
      faits vérifiés, 282. **Pas mesurés** : Firefox, un PDF chiffré, une image CMJN ou à profil exotique, le toucher.
    - Le caviardage est le point 26, les formulaires le point 27.

26. [T] **Caviarder une zone d'une page de l'Atelier PDF (lot 4b-2, demande du porteur du 09/12)**.
    Un outil de plus dans « Modifier la page » (touche C) ; rien n'est écrit dans le document Grist avant « Enregistrer ». Même cadre isolé que les points 22 à 25.
    - **Le modèle** : une entrée de `page.edits` de genre `redact` : `{ k: 'redact', id, x, y, w, h }`, en points, origine en haut à gauche, repère de la page droite avant la rotation du plan ; pas de réglage (noir plein).
      Une boîte sans taille ou hors des bornes est écartée. Un clic pose une zone de 160 × 16 points centrée sur le clic ; on la déplace, on la tire, on la retire, « Annuler » la défait (comme un rectangle).
    - **Le vrai caviardage, à l'enregistrement** : une page qui porte une zone est **refaite en une seule image JPEG** (200 points par pouce, 9000 pixels de côté au plus, qualité 0,88) : la page est fabriquée seule, sans zone et
      sans rotation, rendue par pdf.js, le noir est peint à la taille de chaque zone arrondie vers l'extérieur, puis l'image est posée sur une page de la taille d'origine. **La page d'origine n'est pas recopiée dans le nouveau
      fichier** (ses objets, texte compris, n'y sont pas) ; la rotation du plan s'applique après. Seuls `build` et `measure` caviardent pour de bon ; l'aperçu et la page en image gardent la page et dessinent un rectangle noir.
      Une page déjà refaite avec les mêmes zones n'est pas refaite pour la mesure des poids (cache borné à 100 Mo).
    - **Dire ce qui se passe** : l'outil le dit dans son mode d'emploi et au pied de la fenêtre ; la fenêtre d'enregistrement compte les pages caviardées (« {n} pages caviardées deviennent une image… ») et **dit que le PDF d'origine
      n'est pas modifié** (il garde ce qui était caché tant qu'on le garde dans ce document). Rien n'est caviardé en silence.
    - **Ce que la compression voit** : le flux d'une image posée ou refaite est lu après un `flush` (sans lui, « Compresser » ne voyait aucune image).
    - [M] vrai Grist 1.7.19, Chromium, 700 × 400, vraie souris et vrai clavier (`labo/run-atelier-redact.mjs`, 45 vérifications, français et anglais, clair et sombre ; PDF enregistré lu octet par octet, par `pdftotext`,
      `pdfimages` et `pdftoppm`) : faits vérifiés, 286. **Pas mesurés** : Firefox, un PDF chiffré, le toucher, une très grande page dans Grist.
      **À savoir** : la page caviardée n'est plus du texte et pèse plus (242 Ko pour deux pages d'un contrat de 2 Ko) ; pas de reconnaissance de texte.

27. [T] **Remplir un formulaire PDF dans l'Atelier (lot 4c, demande du porteur du 09/12)**.
    Un bouton de plus dans la barre de l'Atelier, « Remplir le formulaire » (touche F), qui ouvre sa propre fenêtre ; rien n'est écrit dans le document Grist avant « Enregistrer ». Même cadre isolé que les points 22 à 26.
    - **Le modèle** : une entrée de `page.edits` de genre `field` : `{ k: 'field', id, name, value }` ; `name` est le nom complet du champ dans le PDF (200 caractères au plus), `value` un texte (4000 au plus),
      un choix de la liste, le nom d'export du bouton radio choisi, ou vrai/faux pour une case. Une entrée par champ et par page ; remettre le champ comme le PDF le donnait retire l'entrée. Elle suit la page
      (brouillon, « Annuler », copie de page) comme les autres modifications ; « Modifier la page » et « Modifier le texte » la gardent telle quelle sans la montrer.
    - **Lire les champs** (message `fields` du moteur, `atelier/forms.js`) : pdf.js rend chaque champ de la page, dans la page vue (points, origine en haut à gauche), avec son genre (`text`, `check`, `radio`, `choice`,
      `signature`), sa valeur, ses choix, sa taille de lettres, et ce qui l'empêche de se remplir (`readonly`, `signature`, `multiselect`). La page contrôle la réponse (`readFields`) et la range de haut en bas, de gauche
      à droite : c'est l'ordre de Tab.
    - **La fenêtre** : la page s'ouvre à la largeur de la scène, les champs sont posés sur leur place (un champ texte, une case, un bouton radio, une liste), le curseur dans le premier qu'on peut remplir ; on clique et
      on tape, Tab et Entrée passent au champ suivant (Entrée coupe une ligne dans un champ à plusieurs lignes), la page s'agrandit sur un champ aux lettres trop petites. Un champ verrouillé est grisé (pointillés,
      jamais caché) et un clic dit pourquoi ; une lettre que la police ne trace pas est signalée pendant la frappe. Chaque geste se garde tout de suite (règle absolue du porteur).
    - **À l'enregistrement** : le PDF d'origine est **relu à part**, ses champs remplis, puis **tous ses champs sont aplatis** (leur dessin entre dans la page, ils ne se remplissent plus) ; les renvois cassés que pdf-lib
      laisse dans `/Annots` sont retirés. Le PDF d'origine n'est jamais modifié. La fenêtre d'enregistrement compte les champs remplis et le dit (`at.save.filled`). Un texte s'écrit en Helvetica ; les lettres hors du
      jeu Windows deviennent « ? ».
    - [M] vrai Grist 1.7.19, Chromium, 700 × 400, vraie souris et vrai clavier (`labo/run-atelier-form.mjs`, 53 vérifications, français et anglais, clair et sombre ; PDF enregistré lu par `pdftotext`, `pdfinfo`, pdf-lib et en
      pixels) : faits vérifiés, 288. **Pas mesurés** : un vrai formulaire administratif (polices incorporées, scripts), Firefox, un PDF chiffré, le toucher.
      **À savoir** : le formulaire est aplati en entier dès qu'un champ est rempli ; ni signature de champ, ni choix multiple, ni script, ni XFA ; on ne crée pas de champ.

28. [T] **L'Atelier PDF sur plusieurs PDF choisis dans l'explorateur (lot 3 du choix de plusieurs fichiers, demande du porteur du 08/12 : « Ranger, plus Atelier PDF »)**.
    - **Le geste** : avec deux fichiers ou plus choisis, le bouton « Atelier PDF » de la barre et l'article **« Atelier PDF (n) »** du menu du choix (clic droit sur une ligne du choix) ouvrent l'atelier sur **les PDF du
      choix, assemblés** : toutes les pages du premier, puis du deuxième, **dans l'ordre de la liste de l'explorateur** (pas celui des clics). Un fichier seul choisi se comporte comme avant (une ligne à son nom).
    - **Ce que l'atelier prend** (`explorer/explorer-atelier.js`, `atelierKind`) : un PDF que GFS garde (ni raccourci, ni à la corbeille) et une pièce jointe de Grist, sauf une pièce dont le nom dit déjà que ce n'est
      pas un PDF ; une pièce sans extension se juge sur son contenu à la lecture. Un dossier du choix est mis de côté sans bruit ; un autre fichier est compté dans la phrase (`at.merged.skipped`) et reste où il est.
    - **Une seule ligne** : l'assemblage est **une ligne de plus, sans original** (comme « Nouveau PDF » où l'on dépose des PDF), nommée « PDF assemblé » ; ses pages viennent des PDF lus, qui ne sont pas touchés. C'est
      le document final quand l'atelier n'avait encore rien ; **sinon la ligne s'ajoute au travail sans lui prendre le document final** (un clic sur son bouton rond le change). Un seul geste d'historique (« Assemblage de n PDF » :
      un seul Ctrl+Z retire toute la ligne) ; le brouillon la garde comme toute ligne. L'enregistrer écrit **un PDF neuf** : jamais par-dessus l'un des PDF assemblés.
    - **La lecture** (`Sources.fromMany`) : les PDF se lisent l'un après l'autre, dans l'ordre ; un PDF déjà ouvert dans l'atelier n'est pas relu (c'est la même source). **Un PDF que le moteur refuse (protégé, abîmé) ne pose
      pas sa question** (elle couperait le geste) : les autres entrent et la phrase nomme celui qui ne s'est pas lu (`at.merged.failed`). Une seule lecture réussie : une ligne à son nom, comme un ajout, avec la phrase.
    - **Grisé, jamais masqué** : si aucun fichier du choix n'est un PDF, l'article du menu est grisé et le clic dit pourquoi (`at.merged.none`) ; le bouton de la barre s'ouvre quand même. Le geste lit seulement : il est permis
      aussi dans une vue qui se lit seulement (les pièces jointes de Grist), et absent d'un choix de fichier pour une app.
    - [M] vrai Grist 1.7.19, Chromium, 700 × 400, vraie souris (`labo/run-atelier-merge.mjs`, 29 vérifications, français et anglais, clair et sombre) : faits vérifiés, 289. **Pas mesurés** : des pièces jointes choisies à plusieurs
      (le code les prend, comme le bouton le fait pour une seule), Firefox, de très gros PDF (lecture l'un après l'autre : le temps croît avec leur nombre), le toucher.
      **À savoir** : les PDF assemblés ne forment pas chacun leur ligne (pour retrouver un PDF seul, « Ajouter un PDF » le remet) ; pas de choix de l'ordre avant l'ouverture (on le change dans l'atelier).

29. [T] **Ce que dit l'Atelier PDF pendant qu'un PDF se lit (retour du porteur du 10/12 : « on voit en fond la page d'accueil de l'atelier, c'est assez perturbant »)**.
    - Tant que l'atelier n'a **aucune ligne** et qu'un PDF se lit (celui qu'on vient de choisir dans l'explorateur, un PDF choisi dans « Ajouter un PDF », un PDF de l'ordinateur, des images, une pièce jointe de Grist),
      le corps de la fenêtre dit **« Ouverture de X… »** (ou « Lecture de n images… ») avec un tourniquet, **à la place de l'accueil** : l'accueil dirait « Aucun PDF dans l'atelier » et proposerait d'en ajouter un alors
      que le PDF arrive. La phrase vient de `Sources` (option `reading`, dite avant le téléchargement, retirée quand la lecture finit, réussie ou non, même sur une erreur).
    - **L'accueil reste** quand rien ne se lit (l'atelier ouvert sans PDF, ou après « Abandonner ce travail ») et pendant qu'on choisit dans la fenêtre « Ajouter un PDF ». Avec des lignes déjà là, rien ne change.
    - [M] vrai Grist 1.7.19, 700 × 400, téléchargement ralenti à 4 s (`labo/run-atelier-fond.mjs`, 14 vérifications, français et anglais, clair et sombre) : faits vérifiés, 290.

30. [T] **« Télécharger en ZIP » : un dossier, ou plusieurs fichiers choisis, en un seul téléchargement (demande du porteur du 10/12 : « prévoir un export zip lorsque quelqu'un veut télécharger plusieurs fichiers ou dossier »)**.
    - **Le geste** : l'article **« Télécharger le dossier (ZIP) »** du menu d'un dossier, et l'article **« Télécharger en ZIP (n) »** du menu d'un choix de plusieurs lignes (fichiers et dossiers mêlés). Rien ne s'écrit dans
      le document : pas de table, pas d'accord à demander (`explorer/download-control.js`).
    - **Ce qui entre** (`files/download-plan.js`, `planDownload`) : les fichiers que GFS sait télécharger — **les PDF qu'il garde** (y compris les reçus acceptés) ; un dossier désigné prend ses sous-dossiers. Un document
      d'app **entre** quand son app sait le rendre dans son format (`actions.exporter`, 5.4, point 29 : lot 3 du même jour) ; sinon, comme un raccourci, il reste dehors et **la phrase le compte** (`zip.left.apps`, `zip.left.shortcuts`). **Quand rien ne peut entrer** (11/12, jamais d'impasse, 1.6 ; l'article reste grisé, jamais masqué) la phrase **nomme l'app et le document** (`zip.none.apps` : « Publipostage+ ne sait pas encore exporter ces documents. Ouvrez « Fiche » dans son app… ») et sa fenêtre porte « Ouvrir le fichier », qui ouvre ce document dans son app (`offerOpen`, comme « Dupliquer » quand seule l'app sait le faire) ; une app éteinte dit sa raison (`zip.none.locked`, même bouton) ; un raccourci dit où aller (`zip.none.shortcuts`). **Les pièces jointes de Grist** (lot 2, le même jour) : l'article est aussi dans le menu d'une table et d'une colonne de ce dossier, et dans le menu d'un choix de pièces (la vue se lit seulement : un ZIP n'y change rien).
      Une table que la liste n'a pas encore lue **se lit au départ** (une seule : celle que le dossier désigne ; « Lecture de la table… », et si elle ne se lit pas `pj.tableFailed` et rien ne part) ; l'article reste ouvert
      tant qu'on ne sait pas ce qu'elle porte, et se grise quand une table lue n'a aucun fichier. Chaque pièce se télécharge comme le fait « Télécharger » (le 403 d'une règle d'accès est refait avec le jeton qui peut écrire) ;
      une pièce sans nom lisible reçoit, dans le ZIP seulement, l'extension que dit son contenu. Une colonne sans pièce est un dossier vide du ZIP.
    - **L'arborescence** : le dossier désigné est le premier dossier du ZIP (l'ouvrir ne répand rien dans le dossier où l'on extrait) ; les sous-dossiers sont gardés, **un dossier vide est une entrée de dossier**. Des fichiers
      choisis seuls sont à la racine du ZIP. Deux noms identiques au même endroit prennent un numéro (« Facture (1).pdf », comme une copie, casse et blancs ignorés). Les noms sont rendus sûrs pour tous les systèmes
      (jamais « .. », ni un signe que Windows refuse, ni un nom d'appareil, 150 signes au plus, extension gardée).
    - **Le nom** : celui du dossier quand il est seul, sinon « Fichiers choisis 2026-12-10 ». La date de chaque fichier est la sienne.
    - **La tâche** (`files/downloads.js`) : les fichiers se lisent **un par un** (comme les imports, jamais deux à la fois) ; un panneau en bas à droite de la liste dit « Préparation du ZIP · k sur n », le fichier en cours,
      et offre « Annuler » (rien ne part, les lectures en route sont ignorées). **Une seule tâche à la fois** : les articles sont grisés pendant l'une (`zip.busy`). **Un fichier qui ne se lit pas ne fait pas perdre les
      autres** : le panneau nomme le fichier et dit pourquoi (la phrase du serveur, avec son code), et offre « Télécharger ce qui est prêt (n) », « Réessayer » (ne relit que ce qui a échoué) et « Annuler » : jamais une phrase seule.
    - **Le ZIP** (`files/zip-store.js`, `zipBlob`) : sans bibliothèque, sans compression (les PDF le sont déjà), noms en UTF-8, assemblé comme un `Blob` de morceaux : seule la somme de contrôle se lit, par morceaux, donc
      jamais tous les octets dans la mémoire du script. Limites du format (65 535 entrées, 4 Gio) : **un lot plus gros se coupe en plusieurs ZIP d'au plus 2 Gio** (« Nom (1 sur 2).zip »), `planParts`.
    - **Grisé, jamais masqué** : l'article est là quand rien ne peut entrer (« Il n'y a aucun fichier à télécharger ici. » ; « Rien de ceci ne peut entrer dans un ZIP… » quand il ne reste que des documents d'apps), pendant
      un choix de fichier pour une app, et dans « Partagés avec moi » (les arrivées d'un autre document ne s'y téléchargent pas) ; le clic dit pourquoi.
    - [M] vrai Grist 1.7.19, Chromium, 700 × 400, vraie souris (`labo/run-zip.mjs`, 42 vérifications, français clair et anglais sombre ; chaque ZIP relu par Python `zipfile`, octet pour octet comme le serveur) : faits
      vérifiés, 297 ; pièces jointes de Grist : `labo/run-zip-pj.mjs`, 20 vérifications, mêmes langues et thèmes, faits vérifiés 298). **Mesuré hors Grist** (Chromium) : 200 fichiers de 5 Mo (1 Go) en un ZIP en 3,3 s, tas du script ≈ 120 Mo au plus. **Pas mesurés** : un lot de cette taille lu d'un vrai Grist (les lectures prennent leur temps), Firefox, Safari, le toucher. **Suite décidée** : les documents de Publipostage+ dans leur format Word ou Excel (lot 3, qui demande une consigne à l'app et une nouvelle version du kit).
    - **Un seul document d'app, sans ZIP (11/12, décidé par le porteur sur carte : « un fichier = un fichier », comme un PDF)** : le menu d'un fichier d'app (hors PDF gardé, qui a déjà son « Télécharger ») porte
      l'article **« Télécharger »** juste après « Ouvrir » (`explorer-menus.js` `downloadFileItem`, `DownloadControl.fileItem`). Il suit le **même chemin** que le ZIP (même plan d'un seul fichier, même demande à l'app,
      `actions.exporter`, 5.4 point 29 ; même panneau, mêmes « Réessayer » et « Annuler », une seule tâche à la fois) mais le document **part seul** (`Downloads.start(plan, nom, { single: true })`) : sous son nom et
      l'extension de son format (« Contrat.docx », « Grille.xlsx », « Message.eml »), le type du fichier fabriqué, jamais un ZIP. Le panneau et les phrases ne parlent pas de ZIP (`zip.one.*` : « Préparation de « X »… »,
      barre indéterminée, « « X » n'est pas prêt », « « X.docx » est téléchargé : 9 Ko. »). **Grisé, jamais masqué** : une app qui ne sait pas exporter ce type, ou éteinte, laisse l'article grisé ; le clic dit l'app et le
      document (« {app} ne sait pas encore exporter ce document. Ouvrez « {nom} » dans son app… ») avec le bouton « Ouvrir le fichier » ; pendant un choix de fichier pour une app, comme les autres gestes. Rien ne s'écrit
      dans le document. Le document d'une app absente (non installée) reste grisé de la même façon. [M] vrai Grist 1.7.19, vraie Publipostage+ (`labo/run-zip-pp.mjs`, phase 4), faits vérifiés 306.

31. [T] **Où en est un fichier qui part, dans la liste d'import (demande du porteur du 11/12 : un document de 718 Ko a pris une trentaine de secondes sans aucun signe d'avancement, « j'aurais aimé savoir si c'était bloqué ou en progression » ; choix : « Étapes, secondes et barre »)**.
    - **Ce que dit la ligne** d'un fichier qui part (`explorer/import-list.js`) : sa **phrase d'étape**, les **secondes** écoulées à partir de la troisième (« · 12 s », « · 1 min 05 s » ; `elapsedText`), et une **barre** (`<progress class="imp-bar">`, `max` 100).
      Les étapes : « Démarrage de {app}… » (l'app n'est pas encore ouverte), « {app} lit le fichier… », « Enregistrement du modèle… » (une app, en coulisse : `broker/quiet-import.js`) ; « Envoi… {n} % » puis
      « Enregistrement du fichier… » (un PDF que GFS garde : `files/kept-files.js`, `explorer/import-work.js`) ; « En attente de votre réponse » pendant que **la personne** lit une fenêtre de GFS (le nom pris ; la création de
      `GFS_Files` ou des tables d'une app) : le compteur de secondes **continue** (la personne voit que ce n'est pas bloqué), et l'étape d'avant revient dès que la fenêtre se ferme, jamais un blanc.
    - **La barre ne ment pas** : elle porte un `value` **seulement** quand l'envoi se mesure (le pourcentage d'un PDF, ci-dessous) ; pour une app, rien ne dit où elle en est, la barre est **indéterminée** (sans `value`)
      et GFS **n'invente aucun pourcentage**. Un pourcentage réel d'une app demanderait une consigne à l'app (carte du 11/12 : option non choisie).
    - **Le mécanisme** : `ImportQueue` (un fichier à la fois, inchangé) donne à `run(item, batch, report)` une fonction `report({ key, vars, percent })` ; l'élément prend `since`, `step: { key, vars }` et `percent`
      pendant qu'il part et les perd quand il finit ; un rapport tardif (fichier déjà fini) est ignoré ; `percent` est arrondi dans 0..100 ou `null`. `within()` (`broker/within.js`) a une option `tick` rappelée à chaque tour.
    - **Le pourcentage d'un PDF est celui du navigateur** : `Transfer.upload(file, name, onProgress)` (`broker/transfer.js`) envoie `progress: true` au cadre d'envoi **seulement si on lui donne un rappel** ; le cadre
      (`transfer/transfer.js`) fait alors l'envoi par `XMLHttpRequest` (avec `X-Requested-With`, point 6 de 6.6) au lieu de `fetch`, répète `{ id, progress: 0..1 }` sur le canal privé (`xhr.upload.onprogress`), puis
      répond comme avant. Sans `progress`, ou sans `XMLHttpRequest`, rien ne change (`fetch`). Un rappel qui échoue n'interrompt pas l'envoi (avertissement). **Le dernier pour cent n'est pas « fini »** : le navigateur
      dit 100 % quand les octets sont partis, avant que Grist ait répondu ; la phrase passe alors à « Enregistrement du fichier… ».
    - **Un panneau redessiné fait perdre le clic** (trouvé à la mesure) : le compteur, les pour cent et les étapes se **mettent à jour sur place** (`#patch`) ; le panneau ne se redessine que quand sa **forme** change (une
      ligne de plus, un état, une phrase d'échec, un bouton, le pli). Mesuré : un bouton enfoncé, puis relâché 1,3 s plus tard sur un nœud neuf, ne fait pas de clic ; l'envoi d'un PDF passe de « Envoi… » à
      « Enregistrement du fichier… » en moins de 100 ms, soit pendant un clic un peu long sur « Réduire ».
    - [M] vrai Grist 1.7.19, vraie Publipostage+, Chromium 700 × 400, vraie souris, un PDF de 700 Ko à 150 Ko/s puis un Word (`labo/run-import-avancement.mjs`, français clair et sombre, anglais clair et sombre) : faits
      vérifiés, 305.

32. [T] **Les couleurs de l'Atelier PDF : le sélecteur de couleur de GFS, et « sans contour » (retour du porteur du 11/12 : « partout pour les couleurs il faut reprendre le code de GFS, j'ai même pas de blanc » ; « ici aussi l'option de ne pas avoir de contour »)**.
    - **Un seul sélecteur** : tout réglage de couleur de l'atelier (le texte, le surlignage, le contour et le fond d'un rectangle ou d'une ellipse, le trait et la flèche, l'encre de la signature) est un **bouton qui dit la couleur prise** (le code `#RRGGBB`, ou « Sans contour » / « Sans remplissage ») et ouvre le sélecteur du kit (`js/ui/color-pick.js`, le même que la fenêtre « Thème ») : la palette de cinquante pastilles du noir au **blanc**, « Personnalisé… » (n'importe quel `#rrggbb`, par la fenêtre « Couleur personnalisée » posée par-dessus), et, pour le contour et le fond d'une forme seulement, « Sans contour » / « Sans remplissage ». Le texte, le trait, la flèche, le surlignage et l'encre ont toujours une couleur : pas de bouton « sans couleur ».
    - **Rien ne change dans le modèle** : une couleur est `#rrggbb` (minuscules), `''` pour « sans » (`tintOrNone`, `atelier-edits.js`) ; le moteur n'écrit ni trait sans contour ni fond sans remplissage. Une forme **sans contour ni remplissage** reste permise (elle ne se voit pas dans le PDF ; la fenêtre le dit tant que c'est le cas) : elle se choisit par son bord.
    - **Les couleurs de départ sont des pastilles du sélecteur** (le rouge `#b91c1c`, le jaune `#fde047`, le noir) : `test/atelier-edits.test.mjs` le garde, avec les cinquante pastilles acceptées partout.
    - **Fermeture** : un second clic sur le bouton, Échap (le clavier revient au bouton, la fenêtre reste ouverte) ou un clic ailleurs referme le menu ; la fenêtre « Couleur personnalisée » ne se ferme que par « Appliquer », « Annuler » ou Échap.
    - **Sans le sélecteur du kit** (fichier non servi) : le bouton dit « Le sélecteur de couleur ne se charge pas. Rechargez la page pour le retrouver. » ; le reste de la fenêtre marche.
    - [M] vrai Grist 1.7.19, 700 × 400 (`labo/run-atelier-couleurs.mjs`, français et anglais, clair et sombre) : faits vérifiés, 307.

33. [T] **« Ouvrir comme document dans {app} » : un PDF s'ouvre comme un document dans l'app qui reçoit les fichiers Word (demande du porteur du 11/12 : « ouvrir un PDF en mode document dans PP+ via une conversion qui conserverait un maximum de la mise en page » ; lots 1 et 2)**.
    - **L'article** : le menu d'un PDF (un PDF que GFS garde, ou une pièce jointe de Grist qui n'est pas dite « pas un PDF ») porte « Ouvrir comme document dans {app} » juste après « Atelier PDF ». `{app}` est l'app de l'article `word` de « Importer » (2.7, point 4 ; `wordEntryOf`, `js/files/import-file.js` : une app prête de préférence, sinon la première, grisée). **Grisé, jamais masqué**, quand cet article l'est (app à installer, accès) : le clic ouvre la fenêtre « Apps et extensions » sur sa ligne, comme le grisé de « Importer ». Sans aucune app qui déclare `word`, l'article se grise aussi et le clic le dit. Absent pendant un choix de fichier pour une app et dans l'explorateur seul (pas de porte `onDocument`).
    - **La conversion** : un cadre isolé de l'atelier à part (le même `prototype/atelier/index.html`, indépendant de la fenêtre de l'atelier, fermé après une minute sans demande) reçoit les octets du PDF (`open`) puis `document` : le moteur (`atelier/docconv*.js`) rend `{ buffer, report }` (le fichier Word et le compte rendu : pages, mots, titres, listes, liens, polices remplacées, ce qui se perd) ou `{ failed, reason }` (`notext` : aucun texte, un scan ; `big` : plus de 300 pages ; `library` : le moteur ne démarre pas ; `error`). Rien n'est lu par GFS que ce que `atelier-document-report.js` contrôle (entiers bornés, noms courts, huit polices au plus). Le PDF protégé ou abîmé est refusé avec les phrases de l'atelier. La phrase « Conversion de « {nom} » en document… » se redit toutes les trois secondes tant que la conversion dure.
    - **Le compte rendu** : une fenêtre, **avant d'ouvrir et seulement quand quelque chose se perd** (images non reprises : fond, trop lourdes, illisibles ; tableaux non repris ; plus de quatre colonnes ; texte clair sur un fond coloré hors tableau et hors colonne ; lignes penchées ; texte mal lu ; PDF qui ressemble à une présentation) : une phrase par perte, puis les polices remplacées, puis « {app} vous dira à son tour ce qu'elle n'a pas pu garder » ; « Ouvrir quand même » ouvre, « Annuler » n'ouvre ni ne range rien. Des polices remplacées seules ne la déclenchent pas.
    - **Jamais d'impasse** : un PDF qui ne se convertit pas dit pourquoi avec un bouton : « Ouvrir dans l'Atelier PDF » (le PDF y reste lisible) ou « Réessayer » quand un nouvel essai peut réussir (le moteur qui ne démarre pas), et « Fermer » ; une pièce jointe qui ne se télécharge pas, ou qui n'est pas un PDF, le dit avec « Fermer ».
    - **La remise à l'app** : le `.docx` (nommé comme le PDF, sans son extension) part comme un « Importer > Word » (`openings.openDocumentFile` : `importOpening(entry, fichier, dossier)`, 5.4, point 1, le même appel `ouvrir` si l'app est déjà ouverte). **GFS n'écrit rien dans le document Grist** ; ce que l'app range d'elle-même lui appartient (Publipostage+ nomme le document d'après le fichier et l'enregistre aussitôt).
    - **Le lot 2 (11/12, « oui tu lance stp »)** reprend trois choses, que le moteur rend dans `report.kept` (`{ tables, images, columns }`) et dans `report.lost` pour ce qu'il ne peut pas reprendre :
      **les tableaux à bordures** (`docconv-tables.js` : les traits fins et les cadres tracés qui se touchent forment une grille ; une case se ferme par un trait, sinon elle fusionne ; fond de case, de rangée ou de colonne ; un bandeau plein posé contre le haut de la grille est une rangée de plus ; chaque case garde ses paragraphes, ses listes, ses images ; une grille dont une ligne déborde de sa case, qui a plus de 1 500 traits ou qui est un cadre de page n'est pas un tableau : `lost.tables` la compte quand du texte débordait),
      **les images** (`docconv-images.js` : posées à leur place dans le flux ; réduites à 2 points d'image par point de page et jamais agrandies ; PNG écrit sans bibliothèque, JPEG par le canevas du navigateur pour une photo ; une image qui couvre 85 % de la page sous du texte est un fond, au plus 30 images par page et 8 Mo pour tout le document : le reste est dit dans `lost.images`, avec les images en masque),
      **les colonnes côte à côte** (de deux à quatre : un tableau d'une rangée, sans bordure, une case par colonne, la colonne gardant le fond plein qu'elle a derrière elle et son texte clair ; un logo à côté d'une adresse ou une figure à côté du texte en font autant ; plus de quatre colonnes sont remises à la suite : `lost.columns`).
      Le texte clair sur un fond sombre **dans une case ou une colonne** garde sa couleur ; hors case, il passe toujours en noir (`lost.pale`). Word ne met pas d'espace avant un tableau : l'écart va dans le paragraphe d'avant ; deux tableaux de suite sont séparés par un paragraphe d'un point ; une page qui commence par un tableau porte son saut de page dans un paragraphe d'un point.
    - **Ce que les lots 1 et 2 ne reprennent pas** : les tableaux sans bordure et les filets de titre (lot 3), les notes de bas de page (texte simple), les formulaires, les images répétées en en-tête (elles restent dans le corps), un tableau qui continue sur la page suivante (chaque page garde le sien, entête répété compris), les fonds qui sortent de la marge ; les polices que l'app n'a pas sont remplacées (Arial, Times New Roman, Calibri, Georgia, Courier New). La lecture du texte d'un scan (OCR) et « un PDF de présentation devient une présentation » sont d'autres études.
    - [M] vrai Grist 1.7.19 avec la vraie Publipostage+, 700 × 400 (`labo/run-pdf-document.mjs` pour le lot 1, `labo/run-pdf-document-blocs.mjs` pour le lot 2, français et anglais, clair et sombre) : faits vérifiés, 309 et 310.
34. [T] **Suppr sur plusieurs fichiers d'une app : un lot, pas un tour complet par fichier (demande du porteur du 11/12 : « 7 fichiers à supprimer + un import et ça ne semble pas vraiment avancer, c'est super long… surtout les suppressions, ça devrait aller vite non ? »)**.
    - **Le geste** : `Trash.moveMany(fichiers, onDone)` (`files/trash.js`, appelé par `ExplorerBatch.trash` par la corbeille entourée de `explorer/explorer-undo.js`). Les fichiers d'un même gardien qui sait écrire un lot (`trashMany(fichiers)` : `AppFiles`, `files/app-files.js`) et n'a rien à demander (`instant(fichier)` : la table de la corbeille existe, l'app n'a pas à répondre : `appel`) partent de la liste **ensemble** (un changement affiché d'avance par fichier, le dossier qu'un fichier laisse vide se compte d'après la liste déjà amputée de ceux qui partent avant lui), puis **une seule tâche** de la file des écritures les écrit et relit la liste **une fois**. Les autres (un seul fichier, un gardien sans `trashMany` comme celui des PDF, la table de la corbeille à créer, une app qui doit répondre) passent **un à un** par `move` ; après chacun, ce qui reste est jugé de nouveau : la table de la corbeille vient de naître, tout le reste part en un lot.
    - **Ce que fait le lot** (`AppFiles.trashMany`) : chaque table d'app est lue **une** fois (avant : deux fois par fichier), ses colonnes une fois, la table de la corbeille préparée une fois **sans lire ses lignes** (`OwnTable.ready(colonnes, { data: false })` : l'existence et les colonnes viennent de `_grist_Tables` et de `_grist_Tables_column`, la table n'est lue en entier qu'en repli ; elle garde la copie de chaque fichier supprimé et grossit de 2 Mo par modèle de 1,6 Mo), puis les copies s'écrivent par `applyUserActions` en **un lot** (`AddRecord` de `GFS_Trash` et `RemoveRecord` de la table de l'app, par fichier) ; plusieurs envois seulement quand les copies pèsent plus de 8 000 000 signes (jamais un message de dizaines de Mo ; une copie plus lourde part seule). Chaque fichier garde son **tout ou rien** (sa copie et le retrait de sa ligne dans le même lot) ; un fichier qui échoue (pièces jointes, lot refusé par Grist) n'arrête pas les autres : il **revient** dans la liste avec sa phrase ; une ligne qui n'est plus dans la table de l'app reste hors de la liste (« n'est plus là »). Le geste d'un seul fichier (`AppFiles.trash`) ne relit plus la corbeille en entier, ni la ligne quand rien n'a été demandé entre-temps (la personne a répondu à la question de la table, l'app a répondu : alors la ligne est relue, comme avant).
    - **Une phrase** : celle du geste (`multi.trashed`, « 4 fichiers sont à la corbeille. ») ; seul un échec est dit, fichier par fichier. **Un seul Ctrl+Z** les rend tous (chaque fichier dépose de quoi se défaire dans l'entrée du geste), **un seul Ctrl+Y** les remet ; et **Ctrl+Y puis Ctrl+Z** les rend tous aussi : un geste groupé rejoué attend les dépôts de ses écritures affichées d'avance avant de fermer son entrée (`UndoStack`, `#compose` : avant, un fichier seul revenait).
    - **Ce que le lot ne change pas** : restaurer plusieurs fichiers et supprimer pour de bon passent encore fichier par fichier (chacun relit la corbeille et la table de l'app : même coût qu'avant, non traité) ; le gardien des PDF n'a pas `trashMany`.
    - [M] vrai Grist 1.7.19 avec la vraie Publipostage+, 700 × 400, vraie souris et vrai clavier (`labo/run-suppression-lot.mjs`, 19 contrôles, français et anglais, clair et sombre ; l'étude : `labo/etude-import-enregistrement.mjs`) : faits vérifiés, 311.

35. [T] **Un PDF demandé à l'Atelier PDF s'y montre avec ses pages, même quand le travail gardé le connaissait déjà vidé (retour du porteur du 15/12 : « j'ouvre un pdf d'une page et là elle a disparu » ; capture : une ligne au nom du PDF, « 0 page · environ 0 o »)**.
    - **La cause** : le travail gardé sur le navigateur (le brouillon, 30 jours) garde chaque PDF lu comme une **source** du plan, même quand toutes ses pages en sont sorties (Ctrl+A, Suppr : la ligne reste, vide, à son nom) ou que sa ligne a été retirée. Redemander ce PDF à l'atelier le trouvait « déjà là » (`#has`) et n'ajoutait rien : on voyait l'ancienne ligne vide, ou rien.
    - **Le geste** : `AtelierControl.#bring(file)` (`js/atelier/atelier-control.js`) : un PDF jamais lu est lu et entre comme une ligne ; un PDF **déjà dans le plan avec au moins une page** n'entre pas deux fois (l'atelier le montre) ; un PDF **connu mais sans plus aucune page dans le plan** revient avec toutes ses pages (`plan.reopenSource`, `js/atelier/atelier-plan.js`) : dans la ligne de ce PDF que ses pages ont quittée, sinon dans une ligne de plus ; il devient le document final quand celui-ci n'a plus de page ; un point de retour (`at.step.addLine`) : « Annuler » rend la ligne vidée, rien n'est perdu. La phrase du geste est celle d'un PDF ajouté (`at.added`). `Sources.opened(file)` dit si un PDF est déjà une source.
    - **Ce que cela ne change pas** : un travail gardé qui montre déjà des pages de ce PDF se reprend tel quel (même modifié) ; une pièce jointe ou un PDF de l'ordinateur se relit chaque fois (une ligne de plus, comme avant) ; le PDF d'origine n'a jamais été touché par l'atelier.
    - [T] essais : `test/atelier-plan.test.mjs` (+3, `showsSource`, `reopenSource`). [M] vrai Grist 1.7.19, 700 × 400, vraie souris et vrai clavier : `labo/run-atelier-reouvrir.mjs` (pages retirées, ligne retirée, après un rechargement de GFS : 14 contrôles ; l'ancien code échoue sur les trois), fait 320.

36. [T] **Déplacer un texte sur la page, dans « Modifier le texte » de l'Atelier PDF (demande urgente du porteur du 15/12 : « drag and drop les champs de texte où je veux sur le pdf »)**.
    - **Le modèle** : la même entrée `retext` (points 22 à 24) porte, en plus, un décalage `dx`, `dy` en **points, dans la page telle qu'on la voit** (x vers la droite, y vers le bas, depuis la place d'origine ; absent quand il vaut 0, arrondi à 2 décimales, borné à ± 5000 par `MAX_MOVE` dans `atelier-edits.js`, le moteur et le nettoyage de l'hôte). Une retouche ne disparaît que si son texte est celui d'origine, son alignement celui d'origine **et** sa place celle d'origine (« Remettre l'original » rend aussi la place). Taper après avoir déplacé garde le décalage ; déplacer après avoir tapé garde le texte. Une page tournée (90, 180, 270) est traitée : le décalage vu est converti en décalage du PDF (`userVector`, `retext-lines.js`).
    - **Le moteur** (cadre isolé) : une ligne déplacée perd **toutes** ses lettres d'origine (elles ne sont pas masquées : retirées du flux) et est redessinée entière à sa nouvelle place, par morceaux de la même police, du même corps et de la même couleur, les espaces entre morceaux gardés (`retext-plan.js` : `pieces`, `tiled`, `carried`) ; la position du flux n'est pas touchée (le reste de la page ne bouge pas). Un paragraphe déplacé garde ses coupures de lignes d'origine, justification comprise (`retext-reflow.js` `kept`) ; s'il est aussi retapé, il se recoupe à sa largeur. Un avertissement existant (`edge`) dit quand le texte sort de la page ; « partagé » (ligne mêlée à une autre) reste refusé.
    - **Le geste** (`js/atelier/atelier-retext-drag.js`, `RetextDrag`) : on tire le texte **par sa boîte** (après 5 px de souris) ou par la **poignée** ronde de 22 px à gauche du texte choisi (icône `text-move`) ; l'écran suit avec une copie du texte, la place d'origine est effacée à l'écran, le texte reste dans la page (jamais au-delà de ses bords) ; la page défile quand le pointeur touche le bord de l'écran ; le champ ouvert suit le texte ; Échap annule le geste en cours (avant de fermer quoi que ce soit) ; au clavier, la poignée prend les flèches (1 pt, 10 pt avec Maj) ; un clic qui suit un glissement ne choisit rien. Chaque lâcher est un seul point de retour (« Annuler » / « Rétablir ») ; les flèches répétées sur la même ligne se fondent en un. Rien n'est écrit dans le PDF avant « Enregistrer », le décalage est dans le brouillon dès le lâcher.
    - **Ce que cela ne fait pas** : pas d'aimantation aux autres textes ni aux bords ; un texte ne passe pas d'une page à l'autre ; une ligne qui contient des glyphes de ligature peut être redessinée dans une police voisine (l'avertissement `font` existant le dit) ; depuis le champ ouvert, Tab ne va pas à la poignée (la fenêtre n'y mène pas : Échap, puis Tab).
    - [T] essais : `test/atelier-retext-move.test.mjs` (14 : bornes, 4 rotations, trois PDF d'origines différentes à ± 0,06 pt, déplacer et retaper, deux polices dans une ligne, lettres vraiment retirées, paragraphe qui garde ses coupures, avertissements), `test/atelier-retext-move-session.test.mjs` (12 : modèle, session, annuler, rétablir, flèches fondues), `test/atelier-retext-drag.test.mjs` (4 : seuil, cible, pas, défilement). [M] vrai Grist 1.7.19, Chromium, 700 × 400, vraie souris et vrai clavier (`labo/run-atelier-retext-deplacer.mjs`, 53 contrôles, français et anglais, clair et sombre) : faits vérifiés, 324.
37. [T] **« Ouvrir comme document dans Publipostage+ », lot 3a : des rangées de textes alignées en colonnes, sans un trait, deviennent un vrai tableau sans bordure (retour du porteur du 17/12 : « 18 paragraphes avec des taquets de tabulation personnalisés : tabulations de largeur standard »)**.
    - **La cause** : le moteur lisait ces rangées comme des paragraphes à tabulations et leur donnait le retrait du texte ; or l'importeur Word de Publipostage+ ne fait des colonnes d'un paragraphe à tabulations que **sans aucun retrait** et si chaque texte tient, à son estime, avant le cran suivant ; sinon il garde des crans « de largeur standard » et le dit dans son compte rendu.
    - **Ce que le moteur fait** (`atelier/docconv-grid.js`, `NS.textGrids`) : des rangées qui se suivent (lignes sur la même ligne de base, au plus 3 fois la taille entre deux rangées), d'au moins deux morceaux chacune, dont les colonnes s'alignent à gauche ou à droite à 3 points près, avec des textes courts (30 caractères en moyenne), font un tableau `{ t: 'table', borderless: true, pad: 0 }` de la même forme que celui des grilles à filets : la première colonne commence où le texte commence, une colonne à droite finit où ses textes finissent, un texte plus large qu'une colonne fait une case fusionnée, une case manquante reste vide. Deux gardes : une puce ou un numéro seul en tête de rangée est une liste, pas une colonne ; une ligne de la même taille juste au-dessus ou au-dessous qui commence au bord d'une colonne la prolonge (colonne latérale de CV : ce n'est pas un tableau). Une rangée seule reste un paragraphe à tabulations.
    - **Dans le fichier Word** : cases sans marge (`w:tblCellMar` à 0 : Publipostage+ choisit alors « Sans marge »), sans bordure, texte en haut, hauteur de rangée = écart entre lignes de base ; **Publipostage+ ne lit pas le retrait d'un tableau** (`w:tblInd`, mesuré) : un tableau qui ne commence pas à la marge, de quelque genre qu'il soit (à filets, colonnes côte à côte, sans bordure), commence par une **colonne vide** de la largeur de ce retrait. Une ligne à tabulations seule et en retrait : retrait de 20 points ou plus = une tabulation devant le texte sur un cran à gauche ; en dessous, le retrait est perdu (Publipostage+ ne fait pas de colonne vide de moins de 19 points).
    - **Ce que cela ne fait pas** : une rangée dont une case passe à la ligne (le texte plus bas dans la même colonne prolonge la colonne : le tableau est refusé et les lignes redeviennent des paragraphes à tabulations) ; un cran centré ou décimal (le bord n'est ni à gauche ni à droite : refusé) ; les points de conduite d'un sommaire (restent des points dans le texte) ; une rangée seule.
    - [T] essais : `test/atelier-docconv-grid.test.mjs` (9 : colonnes au point près, chiffres à droite, case vide, case fusionnée, rangée seule, liste, colonne latérale, colonnes de texte long). [M] vrai Grist 1.7.19 avec la vraie Publipostage+ (`effe724`), 700 × 400, vraie souris (`labo/run-pdf-document-grille.mjs`, 15 contrôles, français clair et anglais sombre ; `run-pdf-document-blocs.mjs` rejoué : 15 sur 15) : faits vérifiés, 325.
38. [T] **Tab atteint les zones de texte, les listes et les liens d'une fenêtre (audit du 15/12, défaut n° 2 : « Tab n'atteint pas les `textarea` » : le guide (Étapes, Détails), le groupe (la zone « plusieurs adresses »), « Modifier » une fiche (un champ long), la fenêtre du code d'invitation)**.
    - **La cause** : cinq copies de la liste de ce qui prend Tab (`openModal` et `trapTab` de `js/ui/modal.js`, le panneau de `js/ui/menu.js`, « Apps et extensions », « Table de travail », « Depuis un modèle »), qui n'avaient ni `textarea` ni `select` (`a[href]` manquait à la première) : Tab sautait la zone de texte, qui ne se prenait plus qu'à la souris ; et deux filtres de mise en page différents (`openModal` : l'attribut `hidden` seulement ; `trapTab` : `getClientRects`).
    - **Le geste** : une seule liste, `js/ui/tab-stops.js` (`TAB_STOP`, `tabStops`, `windowStops(racine)`), reprise par `js/ui/modal.js` (qui la réexporte) et par les cinq : liens, boutons, champs, zones de texte, listes à choisir, `summary`, `tabindex="0"` ; **jamais** ce qui est grisé (`disabled`), un champ `type="hidden"`, ce qu'un `tabindex` négatif met hors du clavier, ni ce qui est caché (`hidden`, `display: none`) : un seul filtre, celui de la mise en page (un champ caché par une classe ne retient plus Tab, `focus()` n'y faisait rien). Un groupe de radios n'a qu'un arrêt. Tab et Maj+Tab tournent. Un module à part pour que le menu la lise sans prendre la base des fenêtres (`test/css-classes.test.mjs` classe d'après les imports). **Une fenêtre n'écrit pas sa propre liste.**
    - **Un détail fermé n'a que son titre pour arrêt** : ce que cache un `<details>` fermé garde une place pour `getClientRects` mais `focus()` n'y fait rien (Tab restait sur le titre, Maj+Tab sur le bouton d'après) ; `windowStops` écarte ce qu'il cache, titre excepté, détails emboîtés compris. Défaut d'AVANT le lot, mesuré sur main : la fiche d'une app dans « Apps et extensions », dont le « détail par fonction » est fermé au départ.
    - **Ce que cela change à l'Atelier PDF** (mesuré, mêmes essais avant et après) : rien d'autre qu'un point : dans « Modifier la page », Tab dans la saisie posée sur la page quitte le champ vers le **contrôle suivant** (la taille), et non plus vers le premier outil ; le texte est gardé dans le brouillon dans les deux cas. Les champs du formulaire gardaient déjà leur `tabindex="0"` : le tour de « Remplir le formulaire » ne change pas.
    - [T] essai : `test/modal-tab.test.mjs` (9, Chromium et Playwright, **vrai clavier** : `openModal` et `trapTab` sur une fenêtre qui mêle zone de texte, liste, lien, champ grisé, caché, `tabindex="-1"` et `display: none`, Tab et Maj+Tab ; le vrai champ des adresses d'un groupe avec sa case « plusieurs adresses » ; un « détail » fermé puis ouvert, Entrée sur son titre ; l'ancien code échoue sur les 9 ; sauté sans navigateur) ; `test/tab-stops.test.mjs` (3, en Node seul, donc aux Essais GitHub : aucune liste d'arrêts de Tab écrite hors de `js/ui/tab-stops.js`, les cinq lecteurs, la liste nomme `textarea`, `select`, `a[href]`). [M] vrai Grist 1.7.19 (Docker), 700 × 400, vrai clavier, tour complet comparé à un oracle écrit à part (`labo/lab-tab.mjs`) : `labo/run-tab-fenetres.mjs` (la démarche du guide, « Modifier » une fiche à champ long, le code d'invitation, « Modifier la page », « Nouveau groupe » une adresse à la fois, case cochée, puis décochée, et la fiche d'une app dont le « détail par fonction » est fermé puis ouvert : 35 contrôles ; **9 échouent sur l'ancien code**), fait 326.

39. [T] **« Ouvrir comme document dans Publipostage+ », lot 3b : chaque ligne retombe sur sa ligne de base (retour du porteur du 17/12 : « pour que ça soit pixel perfect la conversion »)**.
    - **La cause du décalage** (mesuré dans la vraie Publipostage+ : un texte courant de 11 points dérivait de 26 points par page) : (1) l'interligne d'un paragraphe se compte en multiple de la taille de sa **marque** de paragraphe (`data-mark-size`) : sans marque écrite, le style par défaut en met une de 10 points (16 pour un titre) et une ligne de 11 points sous une marque de 10 prenait 10 % de plus ; (2) le haut d'une ligne était estimé à 0,82 fois la taille au-dessus de la ligne de base, alors que le navigateur centre le texte dans la ligne (ligne de base à H/2 + k × taille du haut de la ligne, k = (ascendante − descendante)/2 de la police).
    - **Ce que le moteur fait** (`atelier/docconv-metrics.js`, nouveau : polices, `lineBox(taille, interligne, police)`, `boxOfLine`, `boxTop`, `boxBottom`, `CELL`) : chaque paragraphe écrit **sa marque à la taille et dans la police de son texte** (`w:pPr/w:rPr`), son interligne est celui du PDF (au moins la ligne simple de la police ; une ligne seule : 1,2 fois la taille), et `p.top` / `p.bottom` sont le haut et le bas de ses lignes **dans Publipostage+** ; l'espace avant un paragraphe est l'écart entre le haut de sa première ligne et le bas de ce qui précède (paragraphe, tableau, image), la marge haute de la page celle du haut du premier bloc. Les rangées d'un tableau sans bordure se posent de la même façon.
    - **Tableaux à bordures** : l'importeur ne lit que les marges **du tableau** (`w:tblCellMar`), jamais celles d'une case : le tableau prend le niveau « Compact » de Publipostage+ (3 px sur les côtés, 1 px en haut et en bas : `NS.CELL`, 2,25 et 0,75 point), le texte d'une case est placé par son retrait, toujours en haut de la case avec l'espace avant qu'il faut (plus de centrage ni d'alignement en bas : la ligne de base du PDF). Avant, les marges de Word (5,4 points) tenaient 4,8 points de moins que les cases du PDF et renvoyaient à la ligne les montants près du bord : 99 points de dérive sur une facture. Un tableau qui dépasse la marge à gauche (Word retire la marge de la case) est rogné à la marge : le texte reste à sa place à 2,25 points près.
    - **Colonnes côte à côte** : aucune marge dans le tableau ; le texte d'une colonne est placé par le retrait de ses paragraphes (écart entre le bord de la case et celui de sa colonne de texte ; le bord droit seulement pour un texte à droite, centré ou justifié : le bord droit d'une colonne de texte à gauche n'est que sa ligne la plus longue, y borner le texte le faisait passer à la ligne). **Deux images côte à côte** font des colonnes (elles se mettaient l'une sous l'autre). Le paragraphe d'une image a une marque d'un point (la marque de 10 points mettait 4 points d'air sous l'image).
    - **Listes** : une liste dont le texte n'est pas à 36 points du bord de sa zone (colonne de CV, case de tableau, retrait particulier) a **sa propre liste** (`docconv-doc.js` `numberingOf` : référence `puces-<texte>-<retrait>`) ; les autres gardent celle de tout le monde. Premier niveau seulement.
    - **Ce que cela ne fait pas** : les polices hors de la liste de Publipostage+ changent la largeur des textes, donc les coupures de lignes ; un paragraphe dont les lignes ont plusieurs tailles garde la taille du texte courant ; un tableau qui dépasse la marge à gauche perd 2,25 points sur sa première colonne ; une image étirée dans le PDF reprend son rapport d'origine (l'éditeur ne lit que la largeur) ; les notes de bas de page, les points de conduite et les filets de paragraphe ne sont pas encore repris.
    - [T] essais : `test/atelier-docconv-lignes.test.mjs` (7, tous en échec sur l'ancien moteur). [M] vrai Grist 1.7.19 avec la vraie Publipostage+ (`effe724`), 700 × 400, vraie souris : `labo/run-pdf-document-grille.mjs` (texte, titres et liste à 1 pt près ; tableaux à 2,2 pt), `run-pdf-document-ecarts.mjs` (mesure sur n'importe quel PDF), `run-pdf-document-blocs.mjs` et `run-pdf-document.mjs` rejoués : verts ; faits vérifiés, 328.
40. [T] **« Ouvrir comme document dans Publipostage+ », lot 3c : un trait posé sur toute la largeur du texte devient le trait horizontal de Publipostage+ (suite de la demande du 17/12 : « pixel perfect »)**.
    - **Ce que le moteur fait** (`atelier/docconv-rules.js`, nouveau) : un trait posé qui ne souligne rien et ne borde aucun tableau lu, qui couvre au moins 85 % de la largeur du texte, entre deux blocs de la page, sans en couper un, devient un bloc `rule` ; il s'écrit en **paragraphe vide à filet en bas** (`w:pBdr/w:bottom`), que Publipostage+ lit comme son trait (`<hr>` de 15,75 points, le trait au milieu). L'espace entre le bloc d'avant et le trait est posé après le paragraphe d'avant (comme devant un tableau), celui d'après avant le paragraphe suivant ; si le bloc de Publipostage+ mord sur ses voisins (jusqu'à 6 points), le texte d'après rend ce qu'il doit (`ctx.owed`) ; au-delà de 6 points, ou pour un trait court, au-dessus du premier bloc, au-dessous du dernier ou dans la place d'un tableau non lu, **pas de filet**.
    - **Notes de bas de page** (`atelier/docconv-notes.js`, nouveau) : un exposant de chiffres dans le texte dont le même numéro ouvre une note plus bas dans la page (dans les 40 % du bas) devient un renvoi (`w:footnoteReference`), le texte de la note (plusieurs lignes jointes) part dans `word/footnotes.xml` en texte brut, et ses lignes **sortent du corps** : Publipostage+ garde la note avec son renvoi, et le texte d'après ne descend plus du blanc qui séparait la note du reste (202 points dans le guide d'essai). Un exposant sans note (x²) reste dans le texte ; `kept.notes` du compte rendu compte les notes, sans fenêtre de plus.
    - **Ce que cela ne fait pas** : la couleur et l'épaisseur du trait du PDF (Publipostage+ n'a qu'un trait) ; un trait court ou posé contre le texte n'est pas repris **et n'est pas dit dans le compte rendu** (un ornement ne mérite pas la fenêtre « Ouvrir quand même » : `lossy` ne change pas) ; les bordures de paragraphe (cadre autour d'un texte) ; les points de conduite ; une note qui continue sur la page d'après, ou qui a une mise en forme (la note est du texte brut) ; la place de la note à l'écran (Publipostage+ la montre à sa façon).
    - [T] essais : `test/atelier-docconv-filets.test.mjs` (4, deux échouent sur l'ancien moteur : les deux autres gardent le refus du trait court, collé ou hors du corps), `test/atelier-docconv-notes.test.mjs` (3). [M] vrai Grist 1.7.19 avec la vraie Publipostage+, 700 × 400, vraie souris : `labo/run-pdf-document-grille.mjs` (étape 4, `Filets.pdf` : texte à 0,6 pt), `run-pdf-document-ecarts.mjs` sur `guide-court.pdf` (1,5 pt jusqu'à la note) ; faits vérifiés, 330 et 331.
41. [T] **La liste qui se relit toute seule attend la réponse de Grist avant de relire (audit de charge du 22/12, défaut n° 1 ; choix du porteur, 22/12 : « le frein seul »)**.
    - **La règle** (`js/explorer/live-list.js`) : **une seule relecture automatique est en route à la fois**. La suivante ne part qu'une fois la précédente rentrée, réussie ou en échec, jamais sur la seule minuterie. Son pas
      se compte d'après la durée **vraie** de celle-là, du départ à la réponse, et le plus long des deux compte : cette durée ou la mesure que la lecture a rendue (`stats.ms`, qui manque quand une lecture lancée par un geste
      a pris la place de la relecture en route : la plus récente fait seule foi, `js/explorer/file-refresh.js`, et la réponse de la dépassée n'est pas posée). La promesse que rend `controller.refreshFiles` finit avec la
      lecture elle-même, dépassée ou non, réussie ou non, sans refus : c'est ce qui permet de la mesurer d'ici.
    - **Une réponse qui ne vient jamais** (connexion coupée, onglet endormi) ne tait pas la liste pour toujours : une relecture sans réponse depuis **2 minutes** (`LIVE_LOST`), ou depuis cinq fois la durée de la **dernière** réponse
      reçue si c'est plus, est tenue pour perdue ; une minuterie y veille, une autre part au tour suivant. Tant qu'elle n'est pas tenue pour perdue, rien ne la double, pas même le retour sur l'onglet ni le premier geste après un
      calme ; une fois perdue, l'un ou l'autre en relance une tout de suite. Une réponse qui arrive après qu'on
      l'a tenue pour perdue n'en clôt aucune autre : elle règle seulement le pas suivant. Fermer l'explorateur oublie la relecture en route.
    - **Ce que cela ne change pas** : la lecture qui suit un geste part tout de suite et fait foi ; les raisons de se taire (explorateur fermé, accès incomplet, page cachée, menu ou fenêtre ouverts, cinq minutes sans geste, document
      lourd lu en entier) sont celles d'avant ; `LIVE_EVERY` (5 s), `LIVE_EVERY_REST` (15 s), `LIVE_SLOWER` (5 fois la durée) et `LIVE_IDLE` (5 minutes) ne bougent pas.
    - **Ce que cela coûte** : après une relecture lente, la suivante attend cinq fois sa durée, **même si Grist a repris sa vitesse entre-temps** (le défaut 7 du rapport, « cinq fois la durée d'une seule lecture lente »,
      n'est pas traité : pas de go). Une page ouverte sur un Grist qui répond à 14 s relit toutes les 70 s, au lieu de toutes les 5 s sans jamais rien poser.
    - [T] essais : `test/live-list.test.mjs` (sept de plus, trois échouent sur l'ancien code : une lecture de 7 s sous un pas de 5 s, la durée d'une lecture dépassée par un geste, la relance d'une réponse perdue),
      `test/file-refresh.test.mjs` (la promesse finit avec la lecture). [M] vrai Grist 1.7.19 (Docker, relais qui retarde chaque sens), 232 fichiers : faits vérifiés 337.
42. [T] **L'explorateur sur une rangée en haut et une ligne en bas, les modules dans une barre à gauche (23/12, audit de l'interface du 22/12, changement 1 ; go du porteur du 23/12 : « avance en autonomie sur les 11 changements »)**.
    - **Le cadre** (`js/explorer/explorer-view.js` `buildShell`, `css/explorer.css`) : `section.ex` est une grille. La barre des modules `nav.ex-rail` tient la gauche sur toute la hauteur : « Fichiers » (enfoncé, `aria-current="page"` :
      c'est là qu'on est ; son clic donne le clavier à la liste), « Apps », « Annuaire », « Guide », « Atelier PDF », un vide, puis « Réglages » en bas. Chaque bouton a son icône et son nom dessous ; la barre fait 52 px et
      s'élargit d'elle-même si un nom ne tient pas (56 px en anglais) : un nom n'est jamais coupé. L'en-tête n'a qu'une rangée : flèches, fil d'Ariane, « Partout », recherche, type, cloche, « Nouveau ». Le titre
      (`h2#ex-title`) reste le nom de la région pour un lecteur d'écran, hors de la vue ; il ne se montre que pendant le choix d'un fichier (`.ex--choose`), où il dit l'app qui demande. Le pied n'a qu'une ligne :
      l'information (le nom, puis les faits tant qu'il leur reste 140 px ; le tout au survol), le total, l'affichage (liste ou vignettes), « Ouvrir », « Fermer ».
    - **Ce qui cède quand la place manque** : dans la rangée du haut, la recherche se serre (de 150 à 118 px ; 104 de 640 à 699 px) avant le fil d'Ariane ; dans le fil d'Ariane, les dossiers du milieu se coupent avant
      « Moi » et avant le dossier où l'on est, et chacun dit son nom au survol ; le bouton du type écrit « Type » sous 820 px au lieu de « Tous les types ».
    - **Les largeurs** : dès 700 px, tout (volet des dossiers 156 px, cinq colonnes) ; de 600 à 699 px (640 : le portable du porteur) le volet fait 132 px et la liste n'a plus « Par » ; sous 640 px l'en-tête prend deux
      rangées ; sous 600 px la barre ne garde que ses icônes (36 px, le titre de chaque bouton dit son nom) et la liste perd « Modifié » ; sous 520 px la barre passe en haut sur une rangée, le pied prend deux lignes et les
      vues épinglées du volet défilent de côté. **En hauteur** : sous 320 px la barre debout ne tient plus (six boutons : 288 px, 315 en accessibilité renforcée) ; elle se couche en haut à toute largeur, le nom de
      chaque bouton à côté de son icône.
    - **La case « + pièces jointes » a quitté le pied** : elle est dans la fenêtre « Poids du document » (`js/weight/weight-pj.js`), qu'un clic sur le total ouvre, sous la phrase de ce que la liste montre : « Compter les
      pièces jointes du document dans le total de la liste », cochée de départ (25/11), avec dessous ce que le total compte, la lecture en cours ou la raison du grisé. Grisée, jamais masquée (`aria-disabled`, la raison
      écrite sans attendre un clic) ; elle suit la case de l'explorateur (`PiecesBox.watch`) : le total du pied change derrière la fenêtre.
    - **Le menu « Réglages »** s'ouvre à côté de la barre quand elle est debout, sous elle quand elle est couchée (`railMenuPlace`).
    - **Ce que cela ne change pas** : aucun geste, aucun texte de bouton, l'ordre des modules, le choix d'un fichier par une app ; l'accessibilité renforcée garde ses cibles de 36 px (barre de 68 px, en-tête sur deux
      rangées sous 900 px) ; l'ambiance « Pop », qui sépare ses panneaux, a un volet de 132 px de 700 à 899 px.
    - **Ce que cela coûte** : à 700 px le nom d'un fichier passe de 138 à 120 px (117 en anglais) et le volet de 172 à 156 px ; de 600 à 699 px la colonne « Par » ne se voit plus (l'auteur reste dans la ligne du bas
      quand on choisit le fichier, au survol s'il est coupé) : les deux autres partages possibles (la barre en icônes et toutes les colonnes ; tout garder et 84 px pour le nom) ont été écartés par le porteur le 23/12 (carte : « Noms des modules, sans « Par » »).
    - [T] essais : `test/explorer-shell.test.mjs` (7), `test/weight-pj.test.mjs` (6), `test/explorer-pj.test.mjs` (`watch`), `test/boot-skeleton.test.mjs`. [M] vrai Grist 1.7.19, de 400 à 700 px, vraie souris, clair et
      sombre, français et anglais : `labo/run-explorateur-une-rangee.mjs` (69 contrôles), `labo/run-poids.mjs` (52) ; faits vérifiés, 359.

43. [T] **Une seule barre de modules : la barre posée sur une app reprend celle de l'explorateur (23/12, audit de l'interface du 22/12, changement 2).** Avant, deux navigations : six boutons avec leur nom dans l'explorateur, neuf icônes
    dans un autre ordre sur une app, où manquaient l'Atelier PDF et les réglages ; « Position de la barre » était aux deux endroits.
    - **L'ordre** (`index.html`, `js/shell/dock.js`) : trois groupes séparés d'un trait, puis les réglages : se déplacer (« Précédent », « Suivant ») ; ce document (« Fichiers », « Fichiers ouverts », « Table de travail ») ; les modules
      (« Apps », « Annuaire », « Guide », « Atelier PDF ») ; « LanguageTool » quand la personne l'a voulu (5.2, point 13) ; « Réglages ». Les modules communs aux deux barres ont la même icône et se suivent dans le même ordre. Sur une
      app les noms restent des info-bulles (les écrire coûterait 50 px de largeur à chaque app).
    - **« Réglages »** ouvre, à côté de la barre, le menu de l'explorateur (`c.settingsMenu`, `js/shell/settings-menu.js`) : ses fenêtres (« Thème », « Gérer les partages », « Sécurité », « À propos ») s'ouvrent par-dessus l'app.
      « Position de la barre » n'est plus un bouton de la barre : c'est la ligne du menu, avec ses quatre bords en sous-menu. **Cela revient sur « pas d'ajout sur la barre flottante » du 04/11** (cahier, section 2) : le porteur a
      validé la planche qui le montre (23/12) ; une carte lui redit ce point à la livraison.
    - **« Atelier PDF »** ouvre l'atelier par-dessus l'app, sans fichier (`openAtelier(c)`).
    - **Le point rouge de « Réglages »** (`js/shell/risk-mark.js`), sur les deux barres : il reste des points de sécurité à régler (`controller.securityCount`, `showRisk`). Le nom du bouton et son info-bulle disent le nombre
      (« Réglages de … (sécurité : 2 points à régler) », `set.tipRisk`), la ligne « Sécurité… » du menu aussi : la couleur ne le dit jamais seule. Le point tient quand la langue change (`data-risk`).
    - **La taille** : 34 × 304 px à 700 × 400 (274 avant ; 334 avec « LanguageTool » ; 42 × 384 en accessibilité renforcée). Les traits des groupes sont dans l'écart de 2 px entre deux boutons : ils n'allongent pas la barre.
    - **Un bord trop court** (défaut d'avant : la barre de 274 px sortait d'un panneau de moins de 282 px de haut, ses premiers et derniers boutons ne s'atteignaient plus) : la barre passe à la rangée (`css/gfs.css` : une file qui
      passe à la ligne ; debout, elle s'écrit de haut en bas par `writing-mode`, seul moyen mesuré pour que la barre s'élargisse avec sa deuxième rangée). 64 × 292 à 300 px de haut, 94 × 132 à 140 px ; couchée, deux rangées dans un
      panneau de 300 px de large ; en accessibilité renforcée avec « LanguageTool », deux rangées dès 400 px (80 × 392). Le trait d'un bouton qui finit sa rangée s'efface (`data-sep="end"`). L'app reçoit la zone mesurée (5.2, point 7).
    - [T] essais : `test/dock-bar.test.mjs` (7). [M] vrai Grist (grist-static), 700 × 400, vraie souris et vrai clavier, français clair : `labo/run-barre.mjs` (103 contrôles : ordre, traits, quatre bords, menu et sous-menu dans le
      cadre, clavier, deux rangées à 560 × 300, « Atelier PDF », « Thème » et « Sécurité » par-dessus l'app), `labo/run-ouverts-barre.mjs` (55), `labo/run-barre-apps.mjs` (30, la vraie Form+ aux quatre bords),
      `labo/run-barre-publipostage.mjs` (7) ; Firefox : `test/barre-ouverts-firefox.mjs` ; faits vérifiés, 362.
44. [T] **Supprimer définitivement emporte ce qui tient au fichier (23/12, Board+ ; décision du porteur : « tout part avec lui, mais par le système de la corbeille »)**. Un tableau de Board+ tient à six tables
    (éléments, images, commentaires, votes, réponses de sondage, présence), liées par une clé en texte (`BoardKey` ↔ `Key`) que Grist ne vide pas quand la ligne du tableau part (sa Référence `Board`, elle, est vidée).
    - **La recette** : `suppression.liees: [{ table, colonne, fichier }]` (2.4), même forme que `poids.liees`. Elle ne se lit qu'à « Supprimer définitivement » (`js/files/gfs-purge.js`, `AppFiles.empty`).
    - **À la corbeille** : rien d'autre que la ligne ne bouge ; le contenu reste dans le document et **restaurer rend tout** (l'app retrouve ses lignes par la clé). **Supprimé pour de bon** : les lignes liées partent dans
      **le même lot** que l'entrée de `GFS_Trash` (Grist applique tout ou rien : jamais l'entrée partie et des lignes restées). La clé est celle que la corbeille a gardée dans la copie de la ligne ; elle n'est jamais retirée
      quand une ligne vivante de la table du fichier la porte encore ; une table liée absente du document (table facultative) ou sans la colonne n'est pas un échec ; une lecture qui échoue fait échouer le geste entier.
    - **Lecture légère** : les colonnes `colonne` des tables liées se lisent à l'instant par la lecture SQL de l'explorateur quand elle sert (`read(table, colonnes, { fresh: true })` : ni les images ni les textes lourds), sinon par
      la table entière ; une table lourde se déclare aussi dans `poids.liees` (elle entre alors dans la lecture légère de l'explorateur).
    - [M] vrai Grist (grist-static) avec la vraie Board+ (0.6.0, puis 0.10.0 à `a7d01b4`), 700 × 400, vraie souris, français clair et anglais sombre (`labo/run-board-app.mjs`) : un tableau avec une note, un commentaire, un vote, une image de 50 Ko et une réponse
      de sondage ; à la corbeille puis restauré, rien n'a bougé ; supprimé pour de bon, **les cinq tables sont vides pour sa clé** et le tableau d'à côté garde toutes ses lignes (la lecture légère, elle, n'est mesurée que par essai :
      `/sql` n'est pas dans grist-static). [T] `test/app-files-liees.test.mjs` (11).

45. [T] **La console SQL : lire les données du document en SQL, sans rien écrire (23/12, demande du porteur : « une console Python et pareil en SQL » ; décisions du porteur le même jour : une seule app « Console » pour le SQL, le Python et les commandes de fichiers, code interne à GFS, un script n'écrit dans le document que sur son geste) — lot 1 : le SQL en lecture**. Un module de GFS (`js/console/`, chargé au premier clic, comme l'Atelier PDF et le guide), pas une app : aucun dépôt de plus, aucun sous-module.
    - **Où elle s'ouvre** : le bouton « Console » de la barre des modules de l'explorateur et celui de la barre posée sur une app, au même rang, après l'Atelier PDF (6.4 point 43). Le départ n'écrit rien, ne crée aucune table, ne demande aucun accord.
    - **Ce qu'elle laisse partir** (`console-guard.js`) : une seule instruction, qui commence par `SELECT`, `WITH` ou `VALUES`, de 6 000 signes au plus, sans guillemet ni commentaire resté ouvert ; une table que Grist garde pour lui (`_grist_Shares`, `_grist_Triggers`, `_gristsys_*`) est refusée avec son nom, même dans une chaîne ou entre guillemets. Les autres tables internes (`_grist_Tables`, `_grist_Tables_column`) se lisent : ce sont elles qui disent les tables et colonnes du document. Tout autre ordre (`UPDATE`, `INSERT`, `DELETE`, `DROP`, `PRAGMA`, `ATTACH`…) est refusé **par GFS avant l'envoi**, avec la phrase « La console lit seulement » ; Grist les refuse aussi (fait 365).
    - **Comment elle lit** (`console-sql.js`) : `GET /sql` par le cadre d'envoi (`c.transfer.sql`), avec le jeton que la page a déjà appris ; au premier refus (403, ou 401) d'un document à règle d'accès, un seul nouvel essai avec le jeton qui peut écrire, comme la lecture légère de l'explorateur (6.4 point 21 et fait 173). Chaque refus se dit avec sa cause : droit refusé (Grist ne donne `/sql` qu'à qui peut tout copier du document), réponse perdue (certains pare-feu coupent « case when », « or 1=1 », « drop table » sans message : la phrase le dit), coupure à 1 s (« ajoutez une condition ou LIMIT »), requête refusée par SQLite (avec le texte de Grist). Jamais une impasse : la requête reste dans l'éditeur.
    - **Ce qu'elle montre** : à gauche les tables et colonnes du document (lues dans `_grist_Tables` et `_grist_Tables_column`, sans SQL ; les colonnes d'aide `manualSort` et `gristHelper_*` sont cachées, une colonne à formule porte « ƒ »), avec la recherche des mots dans n'importe quel ordre ; un clic sur une table ou une colonne écrit son nom dans la requête (entre guillemets quand c'est un mot que SQL réserve : « Order »). À droite l'éditeur, « Exécuter » (Ctrl+Entrée), « Copier » (tabulations) et « CSV » (`;`, BOM, nom `resultat-AAAA-MM-JJ.csv`, protégés contre les formules par `formulaSafe`), grisés jusqu'à un résultat. Seules les 500 premières lignes se dessinent ; « Copier » et « CSV » prennent les 20 000 gardées. Les valeurs sont celles que Grist rend, sans traduction (une date est un nombre de secondes, une liste un texte JSON, une référence un numéro de ligne) ; `select *` montre aussi `id` et `manualSort`.
    - **L'onglet Python est là, grisé**, avec sa raison au clic (« pas encore là ») : jamais masqué. Les commandes de fichiers et les scripts enregistrés viennent dans des lots à part, chacun sur le go du porteur ; le SQL qui modifie est le point 47.
    - **Aucun texte tapé n'est perdu** : la requête est gardée à chaque caractère (en mémoire, puis dans `sessionStorage`, clé `gfs.console.sql`), à la fermeture comme au rechargement de la page. Échap ferme ; un clic sur le voile ne ferme rien.
    - [M] vrai Grist 1.7.19, 700 × 400, vraie souris et vrai clavier, français et anglais, clair et sombre (`labo/run-console-sql.mjs`, 41 contrôles par passe) : la fenêtre liste `Clients`, `Personnes`, `Secrets` et aucune table `_grist*` ; Ctrl+Entrée et le bouton lancent la requête ; un compte par service rend 5 lignes ; `UPDATE`, `DELETE`, deux instructions, `_grist_Shares` et un guillemet ouvert sont refusés, le document garde ses 25 lignes et ses tables ; la requête survit à la fermeture et au rechargement ; « Copier » met l'en-tête et les lignes (tabulations) dans le presse-papiers, « CSV » enregistre `resultat-AAAA-MM-JJ.csv` ; un pare-feu simulé qui coupe « case when » donne la phrase du réseau ; avec une règle d'accès (`Secrets` réservée au propriétaire), le premier envoi est refusé (403) et le second, avec le jeton qui peut écrire, rend la ligne ; aucune table créée, aucun avertissement de GFS dans la console du navigateur. Sous Firefox (`test/console-firefox.test.mjs`) : la fenêtre tient à 700 px et à 360 px, le tableau défile sous un en-tête fixe, Ctrl+Entrée lance, le refus se lit, la requête est là à la réouverture. [T] `test/console-sql.test.mjs` (17), `test/console-result.test.mjs` (5 : un résultat réussi ne se lit plus comme l'invitation du départ, défaut trouvé dans le vrai Grist).

46. [T] **Le bleu va à l'action : un seul bouton bleu plein par écran, « Fermer » et « Annuler » neutres, les boutons d'une fenêtre à droite (23/12, audit de l'interface du 22/12, changement 4 ; les mots du bouton du
    kit 0.52.0, `kit/css/composants.css` : « À L'ACTION : un seul par écran »).** L'audit comptait « Fermer » en bleu dans cinq fenêtres et en blanc dans six autres, quatre « Installer » bleus côte à côte, deux boutons
    bleus dans l'Atelier PDF, et deux fenêtres aux boutons à gauche.
    - **Un écran** : la page de l'explorateur, une fenêtre, un menu ouvert, un formulaire. Une fenêtre posée sur une autre compte seule (celle du dessous est inerte).
    - **Le bouton plein** (`.btn.primary`) est l'action de l'écran, une seule. « Fermer » et « Annuler » ne le sont jamais et restent à droite. Une fenêtre où tout est déjà enregistré (« Thème », « Thème du document »,
      « Langue », « Poids du document », « Partager », « Gérer les partages ») n'a de bouton plein que le geste du moment : « Activer le partage… », « Nouveau groupe », « Nouvel espace », « Choisir une personne… »,
      puis « Créer le groupe » dans son formulaire.
    - **Un compte rendu** : une question (`ask`, `js/ui/ask-window.js`) sans « Annuler » n'a que son bouton qui ferme, neutre (« À propos », les comptes rendus) ; avec « Annuler », le bouton qui confirme est plein.
    - **Plusieurs gestes de même rang côte à côte** : aucun n'est plein. Les « Installer » et « Ouvrir » des cartes de la mosaïque des apps sont au trait ; la fiche d'une app garde son bouton plein (`mainButton`, `solid`).
    - **Atelier PDF** : le plein va à « Enregistrer… » ; tant qu'il n'y a pas de page, « Enregistrer… » est grisé et le plein va à « Un PDF de ce document… ». « Ajouter un PDF », dans la barre, garde son nom écrit, au
      trait. **Aucune coche devant un bouton qui valide** (« Terminé », « Appliquer », « Enregistrer », « Poser ») : le plein suffit à le dire.
    - **Le pied d'une fenêtre** : ses boutons sont à droite (`.mod-foot` en `justify-content: flex-end`), qu'une phrase (`.mod-note`) les précède ou non : « Nouveau répertoire » et « Compresser le PDF » les avaient à
      gauche.
    - Un essai ou un scénario ne cherche plus un bouton par sa couleur quand elle n'est pas son rôle : `[data-act="install"]`, `[data-fk="close"]`.
    - Pas dans ce point : le rendu d'un bouton plein grisé (changement 5), les tailles de bouton et les largeurs de fenêtre (changement 7).
    - [T] `test/un-seul-bleu.test.mjs` (7, rouges sur le code d'avant). [M] vrai Grist 1.7.19, 700 × 400, vraie souris et vrai clavier, français clair et anglais sombre : `labo/run-un-seul-bleu.mjs` (23 contrôles :
      l'explorateur, six fenêtres, la mosaïque et la fiche d'une app, l'Atelier PDF vide, « Nouveau répertoire », « Partager », puis les six onglets de « Gérer les partages » une fois le partage activé),
      `labo/run-atelier-compress.mjs` (le pied) ; faits vérifiés, 366.

47. [T] **La console SQL qui modifie : `INSERT`, `UPDATE` et `DELETE` avec un aperçu, un seul clic pour écrire, un journal et le retour en arrière (23/12, le porteur : « pour la console n'est pas en lecture/écriture ? » puis « go sur tous les lots » ; lot 5 de l'étude des consoles)**. Grist ne lit en SQL que (`GET /sql` : `SELECT` et `WITH`, fait 365) : une modification ne part donc **jamais** en SQL. La console la **traduit en actions de Grist** (`applyUserActions`), les mêmes que celles de son tableau, avec ses droits : une règle d'accès qui interdit l'écriture refuse l'action, et la phrase de Grist est dite telle quelle.
    - **Ce qu'elle comprend** (`console-write-parse.js`, avec le même découpage en mots que la garde : guillemets, crochets et commentaires reconnus, parenthèses comptées) : `INSERT INTO t (a, b) VALUES (…), (…)`, `INSERT INTO t (a, b) SELECT …` (ou `WITH …`), `UPDATE t SET a = …, b = … [WHERE …]`, `DELETE FROM t [WHERE …]`. Les colonnes de l'`INSERT` se nomment. Le reste d'SQLite (`OR REPLACE`, `ON CONFLICT`, `RETURNING`, `UPDATE … FROM`, `ORDER BY`, `LIMIT`, une table précédée d'un schéma, `DEFAULT VALUES`) se dit « pas géré » avec le mot en cause : rien de ce qui n'est pas compris n'est deviné. `CREATE`, `DROP`, `ALTER`, `PRAGMA` restent refusés (la console ne crée ni ne retire de table).
    - **Ce qu'elle ne modifie jamais** (`console-write-plan.js`) : une table de Grist (`_grist_*`, `_gristsys_*`) ou de GFS (`GFS_*`) ; une colonne à formule (Grist la calcule) ; `id` et `manualSort` ; une colonne qui n'existe pas, nommée deux fois, ou absente de la liste d'un `INSERT`. Les noms se trouvent sans tenir compte de la casse (comme SQLite) et s'écrivent comme Grist les nomme. Plafond : **5 000 lignes d'un geste** (au-delà : « ajoutez une condition WHERE »).
    - **Comment elle prépare** : la requête devient une **lecture** que SQLite fait côté Grist (les expressions `SET`, les `VALUES` et le `WHERE` sont le texte de la personne, que SQLite calcule : `n + 1`, `upper(Nom)`, `(SELECT …)` marchent) ; chaque expression se ferme par un retour à la ligne avant sa parenthèse (un commentaire `--` tapé à la fin ne mange pas la suite) ; la garde juge la lecture bâtie (une table interdite à la lecture l'est aussi dans une modification). `UPDATE` : le numéro, la valeur d'avant et celle d'après de chaque colonne, et seules les lignes qui **changent vraiment** sont écrites ; `DELETE` : le numéro, l'ordre et toutes les colonnes qui ne sont pas à formule ; `INSERT` : les valeurs calculées.
    - **Les valeurs** (`console-write-values.js`) : SQLite rend un booléen en 0 ou 1, une liste en texte JSON, une date en secondes (fait 365) ; Grist veut `true` ou `false`, `['L', …]` pour `ChoiceList`, `RefList` et `Attachments`. La traduction suit le type de la colonne, dans les deux sens (ce qu'on écrit, ce qu'on remet) ; un nombre écrit en texte devient un nombre dans une colonne numérique, une date ou une référence ; une valeur qui n'a pas la forme du type reste telle quelle (Grist la montre en rouge dans son tableau).
    - **Trois gestes, jamais un seul** (`console-write.js`) : (1) « Exécuter » ne fait que l'**aperçu** : « 5 lignes seront modifiées dans « Personnes » », avec l'avant et l'après de chaque colonne ; rien n'est écrit, et seul « Appliquer » est bleu (point 46). (2) « Appliquer » **relit** les lignes, refuse si elles ne sont plus celles de l'aperçu (l'**empreinte** porte ce qui s'écrirait ET ce que les lignes valaient : une valeur écrite d'avance, `SET Age = 50`, ne cache pas un avant qui a changé), puis envoie **une seule** `applyUserActions` : tout ou rien. (3) « Annuler cette modification » ou le bouton du **journal** remet les lignes comme avant.
    - **Le retour en arrière n'écrase rien** : `UPDATE` rend les valeurs d'avant à condition que chaque ligne soit encore comme la console l'a laissée ; `INSERT` retire les lignes ajoutées (leurs numéros viennent de la réponse de Grist) à la même condition ; `DELETE` remet les lignes **sous leur numéro et leur rang** (`BulkAddRecord` avec `manualSort`), à moins qu'un numéro ait été repris. Une ligne retouchée depuis : l'annulation se refuse et le dit, rien n'est changé. Seule la **dernière** modification s'annule (les autres sont grisées avec leur raison : l'ordre est la seule façon de ne rien écraser sans le savoir).
    - **Le journal** (`console-journal.js`) : les modifications faites d'ici, la plus récente d'abord, avec leur requête. Les lignes d'avant sont gardées **en mémoire** (le navigateur n'en garde pas cinq mille, et les mettre dans une table du document serait créer une table sans l'accord de la personne) ; un rechargement de la page garde le journal (`sessionStorage`, `gfs.console.journal`, 50 entrées, la requête coupée à 600 signes) mais plus de quoi annuler : « grisé avec sa raison », l'historique d'activité de Grist reste le recours.
    - **Aucun texte tapé n'est perdu** : la requête reste dans la fenêtre, gardée à chaque caractère, à l'aperçu comme à l'application. L'application part de la requête **vue à l'aperçu**, pas de ce qui a été retapé depuis.
    - **Pas mesuré** : le Ctrl+Z de Grist après une écriture venue de la console ; plus de 5 000 lignes (refusées) ; un compte éditeur sans le droit de lire `/sql` ; le pare-feu de la DINUM sur ces lectures (les formes `case when`, `or 1=1` y sont coupées, fait 365 : une expression `SET` qui les porte rend la phrase du réseau).
    - [T] `test/console-write.test.mjs` (20) : le découpage (virgules et parenthèses dans les expressions, noms entre guillemets, commentaires), les refus nommés, les valeurs, les plans des trois formes, le plafond, l'aperçu sans écriture, l'application qui relit, l'annulation qui n'écrase rien, le journal ; l'empreinte d'une valeur écrite d'avance est le test qui échoue sur l'ancien code. [T] `test/console-firefox.mjs` (Firefox, 700 × 400 et 360 × 400, français clair et anglais sombre : l'aperçu, « Appliquer » à la vraie souris, le journal, l'annulation). [M] vrai Grist 1.7.19, 700 × 400, vraie souris et vrai clavier, français et anglais, clair et sombre (`labo/run-console-sql.mjs`, 80 contrôles par passe) : l'aperçu n'écrit rien, « Appliquer » écrit, l'annulation rend les valeurs, `INSERT … WITH RECURSIVE` (3 lignes, puis plus de 5 000 : refusé), `DELETE` puis retour sous le même numéro, les types (booléen, liste, référence, date, colonne à formule qui se recalcule), une ligne retouchée depuis (l'annulation se refuse), un aperçu périmé, une règle d'accès qui interdit la modification (la phrase de Grist) ; faits vérifiés, 368.
48. [T] **Les commandes de fichiers : l'onglet « Fichiers » de la console agit sur l'explorateur par ses propres gestes (23/12, le porteur : « j'ai aussi la partie commande linux ou pas ? » puis « go sur tous les lots » ; lot 4 de l'étude des consoles)**. Une ligne tapée (`ls -l`, `mkdir Factures/2025`, `mv "Facture mars.pdf" Archives`) fait **le même geste que la souris**, avec la même corbeille, la même annulation (`undo` = Ctrl+Z de l'explorateur) et les mêmes phrases ; la console n'ajoute aucun moyen d'écrire.
    - **Les commandes** (`shell-commands.js`, `shell-moves.js`) : `pwd`, `ls` (`-l` : type, application, date), `cd` (`..`, `-`, `/`, un chemin relatif ou absolu), `mkdir` (`-p`), `mv`, `cp`, `rm` (`-r`), `rmdir`, `undo`, `redo`, `clear`, `help`. Les chemins sont ceux de l'explorateur (la racine est « Moi », `Espaces/…` les espaces), les noms avec espaces s'écrivent entre guillemets, les jokers `*` et `?` ignorent la casse et les accents (`shell-paths.js`). Une ligne qui porte `|`, `;`, `>`, `<`, `&&` ou un guillemet ouvert est **refusée avec une phrase** (`shell-parse.js`) : rien ne part à moitié.
    - **Rien n'est écrasé, rien n'est effacé pour de bon** : un nom déjà pris est dit (« Le nom « X » est déjà pris »), jamais remplacé ; `rm` met les fichiers à la **corbeille** (celle de l'explorateur, qui pose la même question avant de créer `GFS_Trash`) ; `rm -r` et `rmdir` ne retirent qu'un dossier **vide** ; un dossier n'est pas copié ; un fichier à renommer et à déplacer est fait en deux étapes (deux lignes). `mv` juge **avant le premier geste** quels fichiers partent avec leur dossier, pour ne pas les déplacer deux fois.
    - **Un seul retour en arrière par ligne** : tous les gestes d'une ligne sont groupés (`explorer.gestures.undo.grouped`), `undo` les défait ensemble, `redo` les refait. Les phrases que l'explorateur dit en chemin (`c.notice`) sont reprises dans le journal, dans l'ordre, par `tapNotices`.
    - **Une porte, pas un second explorateur** (`explorer/explorer-door.js`) : la console ne touche ni `#files` ni `#bin` ; elle appelle les gestes publics de `Filing` (`makeFolder`, `renameFolderTo`, `renameFileTo`, `moveFileTo`, `moveFolderTo`, `deleteFolder`, `settled`) et `explorer.gestures` (corbeille, copie, annulation). Avant une écriture la liste est relue (`refreshFiles({quiet:true})`) : une commande ne travaille pas sur ce qu'un autre a déjà changé. La corbeille est « affichée d'avance » : on attend `filing.settled()` avant de compter ce qui est parti.
    - **Les droits sont ceux de l'explorateur** : une personne en lecture seule ou sans accès complet lit (`pwd`, `ls`, `cd`) et se voit refuser toute écriture avec la phrase de l'explorateur (`writeLockOf`). La première création de dossier demande « Créer la table GFS_Filing ? », comme l'explorateur : rien n'est créé avant la réponse.
    - **`cd` suit l'explorateur** : changer de dossier dans la console change celui de la liste (`goTo`) et l'invite le dit (`/Factures $`) ; l'inverse aussi.
    - **Aucun texte tapé n'est perdu** : la ligne en cours est gardée à chaque caractère (`gfs.console.files`), les 100 dernières lignes lancées se rappellent par ↑ et ↓ (`gfs.console.history`, gardées **avant** l'exécution), le journal garde 400 lignes tant que la page vit, l'onglet choisi se retrouve à la réouverture (gardé en mémoire d'abord : le navigateur peut refuser son stockage).
    - **Pas fait** : tube, redirection, complétion par Tab, copie d'un dossier ; pas mesuré : un compte en lecture seule dans un vrai Grist (le refus est essayé sur la porte), Safari.
    - [T] `test/console-shell.test.mjs` (22, sur une porte de doublure `test/fake-door.mjs`) : découpage, jokers, chaque commande, l'ordre des phrases, `undo` en un geste, le verrou d'écriture ; `test/console-firefox.mjs` (l'onglet, l'invite, Entrée et « Exécuter », le journal qui défile, la ligne gardée, ↑ et ↓, à 700 et 360 px) ; `labo/run-console-fichiers.mjs` (vrai Grist, quatre passes).
49. [T] **L'annuaire à la place de la liste des fichiers, dans le cadre de l'explorateur (23/12, audit de l'interface du 22/12, changement 3 ; le porteur le 23/12 : « ok »)**. L'annuaire n'est plus une fenêtre posée sur la liste avec son voile, son titre, son pied et sa croix : la barre des modules reste, « Annuaire » y est enfoncé, et le module remplit la place de l'en-tête, de la liste et du pied.
    - **La place d'un module** (`explorer/explorer-module.js`, `ModuleSlot`) : un seul module à la fois, dans `.ex-module`, juste après la barre (la touche Tab y entre d'abord). Pendant ce temps la liste est cachée (`.ex[data-module]`), donc sans clic, sans clavier et sans glisser. La place est libérée quand la personne va ailleurs : « Fichiers », un autre dossier, le choix d'un fichier pour une app, la fermeture de l'explorateur. L'explorateur remontré alors qu'il est déjà là (la fin du démarrage de GFS) ne la libère pas, et l'arrivée n'emmène plus dans son dernier fichier une personne qui a déjà ouvert un module. Un autre module qui voudra la même place l'aura par le même objet, jamais par une seconde fenêtre.
    - **Où l'annuaire se pose** (`shell/annuaire-place.js`) : dans le cadre, sauf quand une autre fenêtre est ouverte (« Gérer les partages » ouvre l'annuaire par-dessus elle) ou pendant un choix de fichier ; il garde alors sa fenêtre, avec « Retour ». Depuis une app, l'explorateur vient avec lui et « Retour à l'app » (ou Échap) rend l'app comme elle était.
    - **On en sort** par la barre (« Fichiers » ou un autre module) ou par Échap : pas de « Fermer », pas de croix, pas de pied. Un bouton de retour ne se montre que s'il ramène ailleurs qu'à la liste.
    - **Une rangée en haut, la même pour les quatre vues** (46 px, comme l'explorateur) : l'annuaire, la recherche, les outils, les vues (icônes seules, leur nom en info-bulle et pour un lecteur d'écran), le réglage, « Ajouter » tout à droite, le seul bouton bleu (point 46), grisé avec sa raison sinon. Changer de vue ne déplace aucun bouton. Le nom de l'annuaire se resserre d'abord, puis la recherche.
    - **Une personne sur deux lignes** : le nom et le poste à gauche, une adresse et sa structure à droite ; une valeur qui se dit d'elle-même (une adresse, un téléphone) n'a plus son libellé. Six personnes se lisent à 700 × 400, contre deux.
    - **La ligne du bas ne vient que si elle a quelque chose à dire** (`.an-foot`, `data-quiet`) : un filtre choisi, une adresse copiée, la raison d'un bouton grisé.
    - Largeurs : à 640 px tout tient ; sous 600 px la barre des modules est en haut et la rangée de l'annuaire en prend deux ; le plein écran de l'organigramme (11.36, point 5) couvre tout le cadre, barre comprise.
    - [T] `test/annuaire-cadre.test.mjs`. [M] `labo/run-annuaire-cadre.mjs` (700 × 400, 640, 500 et 1180 px, vraie souris, français clair et anglais sombre), `labo/run-un-seul-bleu.mjs` (le bouton bleu de l'annuaire, vrai Grist).
50. [T] **La console mieux outillée : Tab, couleur des fichiers, console « Fichiers » fixée en bas, dossier suivi ou non (23/12, retours du porteur après le lot 4 : « de l'auto-complétion dans la console », « une légère coloration des fichiers par type quand on fait un ls », « une option pour la snap en bas de GFS, elle reste partout avec nous dans l'explorateur, et une option pour que son dossier se mette à jour ou pas en fonction d'où on est dans l'explorateur »)**. Rien de tout cela n'ajoute un moyen d'écrire : ce sont des aides à la saisie, une couleur et un emplacement.
    - **Tab dans la ligne de commande** (`console/shell-complete.js`, pur : l'arbre des fichiers est donné par `shell-paths.js` `makeTree`) : au premier mot ce sont les commandes ; après `cd`, `rmdir`, `mkdir` les dossiers ; après `ls`, `mv`, `cp`, `rm` les dossiers et les fichiers ; après `help` les commandes. Un seul choix s'écrit en entier (un dossier prend sa `/`, un fichier une espace) ; plusieurs, jusqu'où ils se ressemblent, et quand plus rien ne s'écrit ils **se listent dans le journal**, sous la ligne telle qu'elle est (comme un terminal). La casse et les accents ne comptent pas pour chercher, le nom s'écrit tel qu'il est ; un nom qui en a besoin est entre apostrophes (ou entre le guillemet que la personne avait ouvert). Une option (`-l`), un mot à joker, une commande sans nom (`pwd`, `undo`) : rien ne bouge.
    - **Tab dans la requête SQL** (`console/sql-complete.js`, pur) : le mot que le curseur touche se complète par les tables après `FROM`, `JOIN`, `INTO`, `UPDATE` ; par les colonnes de la table après `Table.` ; sinon par les colonnes du document, les tables et les mots de SQL (en capitales si le mot tapé l'est). Un nom qui a besoin de guillemets s'écrit entre guillemets. Plusieurs noms restent : ils se lisent sur **une ligne sous la requête** (la liste entière en info-bulle), qui disparaît à la frappe suivante.
    - **Le clavier n'est jamais enfermé** : Tab ne fait « quelque chose » que quand il y a un nom à écrire ou à lister (ligne vide, curseur après une espace, avec Maj, un mot sans suite : il passe au bouton suivant, comme avant). La fenêtre décide (`ConsoleWindow.#tabKey`) : son écoute de Tab est celle du document, en capture, **avant** celle du champ ; c'est elle qui appelle `ShellPane.completeKey`, puis garde le piège du clavier (`trapTab`).
    - **La couleur de `ls`** : le nom d'un fichier de l'explorateur est écrit dans la teinte de sa famille (document, grille, PDF… : `data-fam` et les jetons `--tc-ink` de l'explorateur), jamais un dossier ni un fichier sans famille. `ls -l` colore aussi le **mot du type** : la couleur ne dit jamais le type seule. Un fichier de GFS n'a pas d'extension : le mot du type de `ls -l` tient ce rôle. **Exception décidée par le porteur le 23/12** à « couleurs par type dans l'explorateur seulement ». Contraste mesuré à 4,5:1 au moins en clair et en sombre.
    - **La console fixée en bas** (`console/console-dock.js`) : un clic sur « Fixer en bas » (pied de la fenêtre, onglet « Fichiers » ; grisé devant la requête, avec sa raison) ferme la fenêtre et pose un **panneau, non une fenêtre** : ni voile, ni piège du clavier ; l'explorateur ou l'app ouverte reste utilisable au-dessus. Il se pose **après la scène** dans la page, qui devient une colonne (`body[data-cs-dock]`) : la scène garde tout ce qu'elle a (explorateur, cadres des apps, barre flottante) et perd **seulement la hauteur du panneau**, donc la barre dit aux apps ce qu'elle recouvre (contrats 5.2, point 7) sans rien changer ; fermé, la page est exactement celle d'avant. Même journal, même ligne tapée, même historique que la fenêtre. Hauteur : un tiers de la page entre 140 et 240 px au départ (à 700 × 400 : 140 px, la scène en garde 260, la barre de GFS passe alors sur deux colonnes), au moins 120 px, la scène garde au moins 160 px ; la poignée du haut se tire à la souris, ou aux flèches ↑ ↓ (16 px), Début et Fin ; la hauteur est gardée sur l'onglet. En-tête : « Suivre l'explorateur », « Dans une fenêtre », « Fermer ». Échap rend le clavier à la page sans fermer le panneau (et l'explorateur, qui se ferme sur Échap, ne le voit pas). Une fenêtre modale qui s'ouvre rend le panneau inerte comme le reste de la page (`controller.inertTargets`). « Exécuter » n'y est **pas** un bouton plein (l'explorateur a déjà le sien : un seul bleu par écran, point 46). Le bouton de la barre, panneau posé, rend le clavier au panneau ; pour ouvrir « SQL », « Dans une fenêtre » d'abord.
    - **« Suivre l'explorateur »** (`console/shell-follow.js`) : allumé au départ (comme avant le retour), la console et l'explorateur n'ont qu'un dossier : `cd` déplace l'explorateur et l'invite suit chaque dossier que l'explorateur ouvre (`explorer-door.js` `watch`, appelé à chaque dessin de l'explorateur par `notifyPlace`, qui ne fait rien si le dossier est le même). Éteint (gardé sur l'onglet, `gfs.console.follow`), la console **garde son dossier** : `cd` ne bouge pas l'explorateur, l'explorateur ne bouge pas la console ; les fichiers restent ceux de l'explorateur (un `mv` ou un `rm` agit sur les vrais fichiers, avec la corbeille et Ctrl+Z). Éteindre garde le dossier où l'on est ; allumer reprend celui de l'explorateur ; un dossier gardé qui n'existe plus (renommé ou supprimé à la souris) ramène à la racine, sans dossier fantôme. Le même interrupteur est dans le pied de la fenêtre et dans l'en-tête du panneau (`aria-pressed`, contour et gras : jamais la seule couleur).
    - **Pas fait** : le panneau ne se rouvre pas seul après un rechargement de la page ; pas de panneau pour l'onglet « SQL » ; Tab ne complète pas le chemin d'un dossier dont le nom contient `*` ou `?` (joker) ; pas mesuré : Safari.
    - [T] `test/console-shell-complete.test.mjs` (11, complétion et couleur de `ls`), `test/console-sql-complete.test.mjs` (8), `test/console-shell-follow.test.mjs` (6) ; `test/console-firefox.mjs` (Tab à la vraie touche dans les deux onglets, la couleur et son contraste, le panneau : la scène perd sa hauteur, la ligne tapée passe, la poignée à la souris et aux flèches, « Suivre l'explorateur », « Dans une fenêtre », « Fermer », 700 et 360 px, clair et sombre) ; `labo/run-console-fichiers.mjs` (vrai Grist, quatre passes : le panneau, l'ouverture d'un dossier à la souris dans l'explorateur, la poignée à la vraie souris) ; `labo/run-console-barre.mjs` (grist-static, la sonde R : le panneau devant une app et sa barre, la zone dite à l'app, la barre au bord du bas au-dessus du panneau).
51. [T] **Une fenêtre qui crée des tables les dit en liste, une puce par table : son nom, puis son rôle (23/12, demande du porteur : « la lecture des tables comme ça fait pâté illisible, peut-être une liste à puce avec le nom de la table et son rôle » ; changement 9 de l'audit du 22/12)**.
    - **Une seule forme** (`ui/ask-tables.js`, `tablesAsk`, dessinée par `ui/ask-window.js`) : un titre en mots, sans nom de table ; « GFS ajoute ces tables à votre document : » ; la liste ; une ou deux phrases qui aident à décider, qui finissent par « Vos autres tables ne changent pas. » ; le reste replié sous « Détails ». Un nom de table n'est écrit qu'une fois.
    - **Le rôle est écrit à un seul endroit** : `tbl.<table>` (`i18n/i18n-tables.js`) pour une table de GFS, `tables.roles` du manifeste (2.3 point 4) pour celle d'une app. Aucune phrase n'aligne plus des noms de tables (`test/ask-tables.test.mjs`).
    - **Les fenêtres** : le rangement, les PDF, la corbeille, les annuaires, les guides, la table des démarches d'un guide, le guide de démonstration, les tables d'une app en arrière-plan (5.4 points 1, 20 et 30 : douze au plus, le reste compté), l'index des noms et l'activation du partage.
    - **« Activer le partage dans ce document ? »** : en clair, ce qui change pour les personnes (la structure, les apps à ouvrir d'abord, les fichiers déjà là, le prix de la première règle), les tables créées et le rechargement ; dans le détail, chaque protection posée, les tables d'apps qui reçoivent des colonnes d'aide et où retrouver les règles. Rien n'a été retiré. Une mise à jour qui n'ajoute que des protections les dit en clair : elle n'a rien d'autre à dire.
    - Ce qu'on déplie vient à la vue ; les boutons ne bougent pas.
    - [T] `test/ask-tables.test.mjs`. [M] `labo/run-tables-questions.mjs` (vrai Grist, six fenêtres ouvertes par leur geste, français clair et anglais sombre).
52. [T] **La console Python : un script lit le document et PROPOSE, rien ne s'écrit sans le clic « Appliquer » (23/12, le porteur : « une console Python pour lire/écrire des scripts en lien avec la gestion de sa donnée », puis « oui, seulement sur ton geste », « interne à GFS, en cadre isolé », « ok pour la lib » et « go sur tous les lots » ; lot 2 de l'étude des consoles)**. Ce n'est pas un moteur de calcul dans un affichage : un script lancé par la personne, dont le résultat s'écrit dans Grist après un aperçu, est permis (lecture du porteur de « pas de calcul dans le widget », CLAUDE.md et cahier 2) ; aucun calcul ne tourne en permanence.
    - **Où ça vit** : code interne à GFS (`js/console/console-python*.js`, `python-frame.js`, `python-read.js`, `python-edit.js`) et un cadre isolé `prototype/python/` (`index.html`, `engine.js`, `worker.js`, `gfs-module.js`, `pyodide.json`) ; aucun dépôt, aucun sous-module (exception décidée par le porteur le 23/12, comme l'Atelier PDF). Pyodide **314.0.8** (Python 3.14.2, MPL-2.0), épinglé, jamais une alpha, lu sur `cdn.jsdelivr.net/pyodide/v314.0.8/full/` (CDN par défaut) ; pandas à la demande, par Pyodide. `node outils/python.mjs` écrit dans la page le bloc de politique et d'empreintes d'après `python/pyodide.json` (`--empreintes` les relit au CDN) ; `test/python-page.test.mjs` refuse un bloc périmé.
    - **Le cadre** : `sandbox="allow-scripts"` **sans** `allow-same-origin` (origine opaque), un canal privé (`MessageChannel`) remis au chargement, rien d'autre ne le traverse ; politique `default-src 'none'; script-src 'self' blob: 'wasm-unsafe-eval' <pyodide.js exact>; worker-src blob:; connect-src <dossier exact de Pyodide>` (jamais `unsafe-eval` : mesuré, WebAssembly n'exige que `wasm-unsafe-eval`, Chromium et Firefox). Le script n'a donc **aucune sortie** : `fetch`, image, balise, WebSocket, fenêtre, navigation, travailleur ne partent nulle part (essai : un serveur ennemi ne reçoit rien) ; WebRTC, que la politique ne couvre pas, est retiré avant que Python démarre.
    - **Un travailleur, pas le fil du cadre** (mesuré le 23/12, Chromium : une boucle `while True: pass` sur le fil du cadre **gèle toute la page de GFS**, « Arrêter » compris) : `engine.js` ne fait que relayer ; Pyodide et le script tournent dans un travailleur fabriqué d'un `blob:` par le cadre (`worker.js`, `worker-src blob:`). Une boucle ne gèle que lui ; « Arrêter » retire le cadre, le travailleur s'en va avec (mesuré : plus aucun travailleur), le lancement suivant en refait un.
    - **Les empreintes** : chaque fichier de départ de Pyodide (`pyodide.js`, `pyodide.asm.mjs`, `pyodide.asm.wasm`, `python_stdlib.zip`, `pyodide-lock.json`) a son sha384 dans `pyodide.json`. Le **cadre** lit et compare (un travailleur d'origine opaque n'est pas un contexte sûr : pas de `crypto.subtle`, mesuré) et ne rend les octets qu'une fois comparés ; un fichier que le descripteur ne nomme pas n'est jamais lu. Un fichier changé d'un octet : Pyodide ne démarre pas, le fichier est nommé (essai : les quatre) ; une roue (numpy) changée d'un octet : le script ne tourne pas (Pyodide compare au `sha256` du fichier de verrouillage, lui-même comparé).
    - **Le module `gfs`** (`gfs-module.js`) : `gfs.tables()`, `gfs.columns(table)`, `await gfs.read(table)` (un tableau pandas indexé par numéro de ligne, dates en dates, listes en listes, tous les types de Grist traduits ; les scripts écrivent `await` au premier niveau), et trois fonctions qui **proposent** : `gfs.update(table, tableau)` (seules les cellules changées), `gfs.insert(table, lignes)`, `gfs.delete(table, numéros)`. Aucune n'écrit : le cadre rend un texte JSON de ce qui est proposé. Lire passe par GFS, seul à parler à Grist (`/sql` de lecture, la porte de la console SQL, 200 000 lignes au plus) ; une table de Grist (`_grist*`) ne se lit pas, celles de GFS se lisent comme en SQL.
    - **Ce que GFS refuse** (`console-python-plan.js`) : une table de Grist ou de GFS, une colonne à formule, `id` ou `manualSort`, une colonne ou une table inconnue, plus de **5 000 lignes** d'un coup (le plafond du SQL qui modifie), un texte que `gfs` n'a pas écrit ; chaque refus est dit avec son mot, rien n'est écrit.
    - **Les trois gestes** : (1) « Lancer » (Ctrl+Entrée) ne fait que l'**aperçu**, de la même forme que le SQL qui modifie (un pas par groupe de colonnes pour `update` et `insert`, un pas pour `delete`, l'avant et l'après de chaque ligne) ; (2) « Appliquer » **relit**, compare l'empreinte des lignes à celle de l'aperçu (une ligne retouchée entre-temps : refusé et dit) puis écrit **en un seul envoi** (`applyUserActions`) : les droits sont ceux de Grist, sa phrase de refus est dite (essai : une règle `-U`) ; (3) le journal (le même que celui du SQL, entrée `python`) annule d'un seul envoi, dans l'ordre inverse, **tous les pas contrôlés avant qu'un seul soit écrit** ; une ligne retouchée depuis n'est jamais écrasée. Un script qui supprime puis ajoute reprend les numéros libérés : les lignes ajoutées s'en vont avant que les supprimées reviennent (défaut trouvé dans un vrai Grist : l'annulation était refusée à tort, « des lignes recréées »).
    - **Une erreur de Python** se montre en rouge, avec la trace du script seulement (pas les entrailles de Pyodide) ; rien n'est écrit. La sortie (`print`) est coupée à 2 000 caractères par ligne et 200 000 en tout.
    - **Aucun texte tapé n'est perdu** : le script est gardé à chaque caractère (`gfs.console.python`, onglet), Tab et Entrée gardent les retraits (Tab ne décale que devant le texte ou sur plusieurs lignes ; ailleurs il passe au bouton suivant), l'éditeur survit à « Arrêter », à Échap et au rechargement.
    - **Aucune table créée**, aucune écriture de réglage : ouvrir l'onglet, lancer, lire ne touchent pas au document. Le moteur ne charge qu'à la première ouverture de l'onglet (une dizaine de Mo, mis en cache ensuite).
    - **Limites dites** : un script ne tourne que **navigateur ouvert** (pas de « toutes les nuits » : lot 6) ; les fichiers de script enregistrés dans l'explorateur sont le lot 3 ; Pyodide vient d'un CDN que le pare-feu d'un client peut refuser (la phrase le dit : « Il vient de cdn.jsdelivr.net ») ; pas mesuré : Pyodide depuis le réseau de la DINUM, Safari, 500 000 lignes.
    - [T] `test/console-python-plan.test.mjs` (10), `test/python-frame.test.mjs` (6), `test/python-edit.test.mjs` (3), `test/python-page.test.mjs` (4) ; `test/console-firefox.mjs` (l'onglet, Tab, Entrée, aperçu, « Appliquer », sous Firefox). [M] `labo/run-python-moteur.mjs` (le vrai Pyodide dans son cadre isolé : démarrage, lecture, proposition, fuites vers un serveur ennemi, boucle et arrêt, fichiers changés d'un octet, Chromium), `labo/run-console-python.mjs` (vrai Grist + vrai Pyodide, 700 × 400, vraie souris, français clair et anglais sombre ; `labo/run-python-firefox.mjs` (le moteur sous Firefox, d'après une copie locale de Pyodide : `PYODIDE_MIROIR`)).
53. [T] **Un seul grisé, écrit une fois (23/12, changement 5 de l'audit de l'interface du 22/12)**.
    - **Une seule feuille** : `css/greyed.css`, chargée après celles des fenêtres et avant `acces.css`. Aucune autre feuille n'écrit de règle pour `aria-disabled` ou `:disabled`, ni un pointeur « interdit » (`test/greyed.test.mjs` le refuse). Les valeurs sont celles de `.gf-greyed` du kit, comparées une à une par le même essai : texte `--text-muted`, fond transparent, bord en pointillé, opacité 1, pointeur « aide ».
    - **Trois formes, un seul rendu** : un contrôle qui a son propre dessin (bouton, champ, liste) prend le pointillé ; un morceau d'un ensemble (ligne de menu, segment, icône seule dans une rangée) garde son bord et ne change que de texte, sinon une rangée grisée ferait une grille de pointillés ; ce qui est choisi **et** grisé garde un fond en creux (`--surface-sunken`), pour qu'on voie encore le choix.
    - **Le pointillé dit « indisponible », rien d'autre** : une proposition que l'on peut cliquer (suggestion de champ, « ajouter un regroupement ») a un trait plein.
    - **Jamais d'opacité sur un texte** ; elle ne reste que sur une image ou une pastille de couleur, qui ne se lisent pas.
    - **Un contrôle grisé dit sa raison au survol** (`title`, ou la mention d'une ligne de menu) et la redit au clic (guide des apps, règle 17). Raisons ajoutées dans ce lot : « Ouvrir » de l'explorateur, « Enregistrer… » de l'Atelier PDF (`plan.saveWhy`), le nom d'un annuaire déjà créé, « Créer » de la fenêtre des modèles, « Relire… » d'une fiche, « Remettre » du thème, les listes de diffusion.
    - **Échap, sans rien à fermer dans l'explorateur, ne dit plus rien.**
    - [T] `test/greyed.test.mjs`, `test/annuaire-cadre.test.mjs`, `test/atelier-plan.test.mjs`. [M] `labo/run-grise.mjs` (vrai Grist : explorateur, menus, fenêtres et annuaire ; français clair et anglais sombre).

### 6.5 Préserver l'inconnu

1. [T] Le socle de chaque app connaît la forme de tous ses objets, même ceux d'une extension absente. Un graphique dans un
   document ouvert sans l'extension s'affiche grisé et se réenregistre intact.
2. [T] Un type de fichier inconnu est listé grisé, jamais ouvert, jamais réenregistré, jamais proposé comme fichier de départ.
   Deux textes : « Demande l'extension {nom} (Grist Factory Suite) » pour un type qui renvoie à une extension du manifeste,
   où {nom} est le `nom` de cette extension (2.6) dans la langue de l'interface, jamais son `id` ;
   « Créé avec une version plus récente de {app} » pour un type absent du manifeste (guide des apps, 2.2).
3. [T] GFS applique la même règle dans l'explorateur : un type absent de `types`, ou d'une extension non active, est grisé avec
   un cadenas, sans couleur.
4. [T] GFS préserve aussi ses propres champs inconnus : quand il réécrit la ligne `apps` ou une autre ligne de `GFS_Rangement`,
   il garde ce qu'une version plus récente de GFS y a ajouté.

### 6.6 `GFS_Fichiers`, les fichiers que GFS garde lui-même

Les PDF : ceux que la personne importe (« Nouveau > Importer > PDF ») et ceux qu'une app range (5.4, point 9). Choix du
porteur, le 03/11 : **GFS garde les PDF**, dans le document, et aucune app n'écrit jamais ce que GFS garde. Une seule table, le
fichier lui-même en pièce jointe de Grist.

| Colonne | Type Grist | Contenu |
|---|---|---|
| `Identifiant` | Text | 12 caractères hexadécimaux tirés au hasard, jamais changés : il nomme le fichier dans `GFS_Rangement` (`App = gfs-fichiers`) |
| `Nom` | Text | Le nom, avec son « .pdf » ; unique, casse et espaces autour ignorés (la règle de 6.3, point 2) |
| `Type` | Text | `pdf` |
| `Date` | DateTime:UTC | Le dernier dépôt, en secondes comme Grist les rend |
| `Auteur` | Text | L'adresse de la personne qui l'a déposé, telle que GFS la connaît (6.4, point 9) ; vide tant qu'elle ne l'est pas |
| `Contenu` | Attachments | Le PDF : une pièce jointe de Grist (`['L', numéro]`) |
| `Taille` | Int | En octets |
| `Origine` | Text | `import`, ou l'`id` de l'app qui l'a rangé (5.4, point 9) ; un fichier remplacé garde la sienne |
| `SupprimeLe` | DateTime:UTC | Vide tant que le fichier est là ; sinon le moment où la personne l'a mis à la corbeille, en secondes (point 10) |
| `SupprimePar` | Text | L'adresse de la personne qui l'y a mis, telle que GFS la connaît (comme `Auteur`) ; vide tant qu'elle ne l'est pas |

1. [T] La table naît avec l'accord de la personne (6.2), au premier PDF gardé, **avant tout envoi** : la fenêtre « Créer la table
   GFS_Fichiers ? » dit ce qu'elle garde ; un refus ne laisse rien derrière lui (ni table ni pièce jointe). Après l'`AddTable`,
   GFS relit l'identifiant réel (6.2, point 2) ; Grist ajoute une page pour elle. Une table d'avant à qui il manque une colonne la
   reçoit (6.1, point 3) ; une colonne absente n'est jamais écrite. [M] Mesuré le 03/11 sur un vrai serveur Grist 1.7.19
   (`prototype/labo/run-pdf.mjs`) : les huit colonnes et leurs types, la page. Les deux colonnes de la corbeille (point 10) s'ajoutent à une
   table d'avant au premier geste (mesuré le 04/11, `run-corbeille.mjs`).
2. [T] **Le manifeste de ces fichiers est dans GFS** (`js/files/gfs-files.js`, `id` `gfs-fichiers`, `integre`) : il n'est pas un
   sous-module, il ne passe ni par le catalogue ni par l'installation, aucune app n'y est liée. L'explorateur le lit comme celui
   d'une app (2.4) : `colonnes` `{ id: Identifiant, nom: Nom, type: Type, date: Date, par: Auteur }`, un seul type (`pdf`, de couleur `pdf` (le rouge, 04/11),
   un mot et une icône). Le rangement de ces fichiers (favoris, dossiers) est celui de GFS (6.4) sous `App = gfs-fichiers`, à
   la personne ; renommer écrit `Nom` seulement (6.3, point 2) en gardant le « .pdf ».
3. [T] **Un nom pris.** Importer un fichier dont le nom est déjà gardé ouvre une seule fenêtre, sur la base commune des fenêtres :
   « Remplacer » (la ligne garde son identifiant, son nom, sa place et ses favoris ; le contenu et la date changent), « Garder
   les deux » (le nouveau prend le premier nom libre, « Nom (1).pdf » ; un « (n) » déjà en fin de nom est remplacé, pas empilé ;
   la casse du nouveau nom est gardée) ou rien (Annuler, Échap ; un clic à côté ne ferme rien). Le clavier est sur « Garder les deux » : un Entrée
   distrait n'écrase rien. Un fichier qu'une app range sous un nom pris ouvre la même fenêtre, qui nomme l'app (5.4, point 9). Le nom libre et le nom pris sont recalculés sur la table **relue au moment d'écrire** : un fichier
   déposé ou retiré par une autre personne pendant que celle-ci décidait est pris en compte, jamais écrasé. L'ancienne pièce
   jointe d'un fichier remplacé n'est plus citée : Grist l'efface seul au bout de 7 jours (faits vérifiés, 14).
4. [T] **Ce que GFS vérifie avant d'envoyer** : l'extension « .pdf » (le nom saisi est mis en forme : un « .pdf » manquant est
   ajouté), un fichier non vide, `%PDF-` dans ses 1024 premiers octets. Un fichier qui ne passe pas est dit à la personne et
   n'est ni envoyé ni écrit.
5. [T] **Le cadre d'envoi.** La page de GFS ne peut atteindre que sa propre origine (`connect-src 'self'`) : l'envoi et le
   téléchargement des pièces jointes passent par un sous-cadre caché, `transfer/index.html`, de GFS (`js/broker/transfer.js`),
   `sandbox="allow-scripts"` seul (origine opaque, comme un cadre d'app, 1.3), sous sa propre politique de sécurité du contenu
   (`default-src 'none'; script-src 'self'; connect-src https:` : l'adresse du serveur n'est connue qu'à l'exécution). Il parle à
   GFS par un canal privé (`MessageChannel`, remis par le premier message, le routeur n'écoute aucune autre fenêtre) ; GFS
   lui donne chaque adresse, avec le jeton d'accès que Grist lui remet (`getAccessToken`, par sa propre connexion : la capacité
   de 3.4 ne concerne que les apps), en `?auth=`. Une app qui veut ranger un PDF le demande à GFS (5.4, point 9) : elle ne reçoit aucun
   jeton pour cela et n'a aucun accès à ce cadre. **L'envoi peut dire où il en est** (6.4, point 31) : demandé par `progress: true`, il passe par `XMLHttpRequest` et répète `{ id, progress }`.
6. [T] **L'en-tête `X-Requested-With: XMLHttpRequest` à l'envoi.** Sans lui, Grist 1.7.19 répond 401 **sans en-têtes CORS** à toute
   écriture d'une page d'une autre origine : le navigateur ne rapporte que « NetworkError » (c'est ce que la sonde du 03/11 a vu
   chez le porteur). Le cadre l'ajoute à l'envoi ; le téléchargement, une lecture simple, n'en a pas besoin. [M] Mesuré le
   03/11 (faits vérifiés, 14).
7. [T] **Ouvrir un PDF**, c'est le **lire** dans l'app dont le manifeste le déclare (`actions.lire`, 2.7, point 5 ; 5.4, point 8) :
   « Lire » est alors le geste principal et « Télécharger » reste dans le menu de la ligne. Quand aucune app du catalogue ne le lit,
   c'est le télécharger sous son nom (un lien invisible cliqué ; le bouton du pied et le menu disent « Télécharger »). Dupliquer copie la
   ligne (point 13) ; supprimer passe par la corbeille (point 10), et GFS le fait lui-même (6.3, point 2, ne vaut que pour les
   tables d'une app). **Jusqu'au 04/11**, supprimer retirait la ligne tout de suite, après une question : c'est devenu « Supprimer
   définitivement », qui ne se fait que depuis la corbeille.
8. [T] Un document en lecture seule, ou ouvert sans l'accès complet, grise « PDF » dans « Importer » avec sa raison : rien ne
   s'écrit sans un geste de la personne, rien ne s'envoie sans la table. Le dépôt d'une app y est refusé de même
   (`GFS_LECTURE_SEULE`, `GFS_ACCES`, 5.4, point 9).
9. [M] **Restent à mesurer chez le porteur** : la passerelle et la taille maximale d'une pièce jointe de l'instance de la DINUM
   (le serveur local accepte 12 Mo ; un refus 413 est dit en mots, sans écrire de ligne), et le Firefox des deux postes (le
   cadre en bac à sable, le téléchargement par lien) : le labo n'a que Chromium.
10. [T] **La corbeille** (décision du porteur, 04/11 : « prévoir une corbeille pour les éléments supprimés »). **Mettre à la corbeille**
    (menu de la ligne, ou Suppr) écrit `SupprimeLe` (maintenant, en secondes) et `SupprimePar` sur la ligne, et rien d'autre : la
    ligne, son `Identifiant`, son `Nom`, son contenu, ses favoris et son dossier restent ; la pièce jointe reste **citée**, donc Grist
    ne l'efface pas (il efface seul, au bout de 7 jours, ce qui n'est plus cité : faits vérifiés, 14). Pas de question : rien ne s'efface.
    Un fichier à la corbeille n'est plus listé ailleurs, ne se télécharge pas, ne compte pas dans le nom pris (un nouveau fichier peut
    reprendre son nom) et ne peut ni être renommé ni déplacé ; GFS ne dit rien aux apps (leurs fils, accrochés à l'`Identifiant`,
    restent dans leurs tables, 5.4, point 8). **La vue « Corbeille »**, à côté de « Récents » et « Favoris », est commune au
    document : elle liste les fichiers de toutes les personnes, avec la date et la personne (colonne « Supprimé », « Par »), le
    dossier où le fichier reviendra et un bouton « Restaurer » ; elle est grisée quand l'explorateur sert à choisir un fichier pour
    une app (un fichier supprimé ne se choisit pas). **Restaurer** (bouton, Entrée, menu) efface les deux colonnes (`SupprimeLe` redevient
    vide, mesuré `null` chez Grist) : la ligne et son identifiant sont ceux d'avant ; si un autre fichier a pris le nom entre-temps,
    le fichier revient sous le premier nom libre (« Nom (1).pdf ») et la phrase le dit. **Supprimer définitivement** (menu, ou Suppr
    dans la corbeille) et **Vider la corbeille** passent par une fenêtre du widget, le clavier sur « Annuler » ; seul `RemoveRecord`
    retire une ligne, et seulement une ligne déjà à la corbeille : « Vider » ne retire que les fichiers que la personne a sous les yeux
    (un autre fichier mis à la corbeille pendant la fenêtre reste), en **un seul lot**. Aucune purge automatique : la corbeille se
    vide à la main. Le geste d'un document en lecture seule est refusé avec sa raison (`trash.readonly`), avant toute question.
11. [T] **Les gardiens.** `js/files/trash.js` ne sait pas où vit un fichier : il le demande à un « gardien » (`manages`, `lock`, `trash`,
    `restore`, `empty`), le seul qui sache l'écrire. `js/files/kept-files.js` est celui de `GFS_Fichiers`. Un fichier qu'aucun gardien ne
    connaît n'a pas de corbeille depuis GFS : l'article est grisé et un clic dit pourquoi. `js/files/app-files.js` est le gardien des
    fichiers des apps (recette déclarée dans le manifeste, 2.4 ; table `GFS_Corbeille`, 6.7), branché le 04/11 sans toucher au reste.
    Une erreur d'un gardien qui porte `expected: true` est un refus voulu (la personne a refusé une table, une ligne ne se garde pas) :
    la phrase l'explique, la console reste muette.
12. [M] **Mesuré le 04/11** dans un vrai serveur Grist 1.7.19 (Docker), à 700 × 400, à la vraie souris et au vrai clavier, en français
    clair et en anglais sombre (`prototype/labo/run-corbeille.mjs`, 46 vérifications dans chacune, aucune en échec), et dans un vrai Firefox 159
    sans écran (`prototype/test/corbeille-firefox.mjs`) : une table d'une version plus ancienne reçoit les deux colonnes au premier
    geste (`AddColumn` sur une table qui a déjà des lignes, sans demande, sans nouvelle table) ; une cellule de date jamais écrite est
    `null` pour l'API REST, et `UpdateRecord` avec `null` la vide ; la date écrite revient en secondes ; **plusieurs `RemoveRecord`
    dans un seul `applyUserActions` passent** (vider) ; la pièce jointe d'un fichier supprimé pour de bon reste sur le serveur ;
    le clavier arrive au panneau dans le cadre de Grist dès qu'un clic l'y a posé (↓ ↑ Suppr Entrée F2 Maj+F10, clic droit).
13. [T] **Dupliquer et copier-coller un PDF** (décision du porteur, 04/11). « Dupliquer » (menu de la ligne) et Ctrl+C puis Ctrl+V
    ajoutent une ligne à `GFS_Fichiers` : un nouvel `Identifiant`, le premier nom libre (« Facture (1).pdf »), la **même pièce
    jointe** (`['L', n]` : aucun octet n'est envoyé ni copié ; Grist garde une pièce tant qu'une cellule la cite, donc l'original
    peut être supprimé pour de bon sans abîmer la copie), la même taille et la même origine ; la copie est de la personne,
    d'aujourd'hui (l'auteur de l'original ne passe pas à la copie). Un fichier à la corbeille ne se copie pas (il se restaure
    d'abord) ; un fichier sans contenu non plus (la phrase le dit). La copie va dans le dossier ouvert (Ctrl+V) ou à côté de
    l'original (« Dupliquer ») : une ligne de `GFS_Rangement` (6.4, point 10), sans favori. [M] Mesuré le 04/11 dans un vrai Grist
    1.7.19 (faits vérifiés, 28) : même pièce jointe citée deux fois, le nombre de pièces du document ne bouge pas, la copie se
    télécharge octet pour octet après la suppression définitive de l'original.

14. [T] **Le cadre d'envoi lit aussi le poids exact du document** (lot 4 du poids, demande du porteur du 04/11). Une opération de plus, `json` : un `GET` dont le JSON revient tel quel, qui ne sert qu'à la lecture SQL du
    document (`GET <adresse du document>/sql?q=…`, jeton **en lecture seule** d'abord, que GFS demande à chaque lecture et ne garde pas ; **le jeton qui peut écrire seulement après un refus (403) du premier**, et alors pour toute la lecture de cette ouverture (un refus que GFS a déjà vu sur ce document, par la mémoire des refus `/sql` de `js/broker/sql-gate.js`, page ou onglet depuis moins de 30 min, compte comme ce refus : la lecture part alors d'emblée avec lui, sans refaire la requête que la console écrirait en rouge, faits vérifiés 174) : dans un document à règles d'accès, Grist refuse `/sql` au jeton en lecture seule même au propriétaire, et ne le rend qu'au jeton qui peut écrire). Le cadre ne fait toujours que ce que GFS lui demande, requête par requête ; GFS n'écrit dans une
    lecture que des `SELECT` écrits dans `js/weight/weight-reader.js`, et le nom d'une table (un identifiant de Grist : lettres, chiffres, soulignés) n'y entre qu'après la vérification de sa forme. La fenêtre « Poids du document »
    (2.4, point 5) en est le premier usage (la surveillance du poids, plus bas, le second) : le fichier entier (`pragma_page_count × pragma_page_size`, écrit sans sous-requête : le pare-feu de la DINUM refuse la forme à `(SELECT …)`, faits vérifiés 174), l'historique (`SUM(LENGTH(body))` de `_gristsys_ActionHistory`), les pièces jointes stockées (`_gristsys_Files`) et comptées
    comme Grist les compte, et **chaque table, seule** (`dbstat`, `name = '<table>'`). [M] Mesuré dans un vrai Grist 1.7.19 (faits vérifiés, 43) : Grist coupe toute lecture de plus d'une seconde (400 : « a slow statement resulted in
    a database interrupt ») et le document ne répond plus à rien d'autre pendant ce temps, donc le poids de toutes les tables d'un coup est interdit ; `/sql` n'est rendu qu'à qui peut tout copier (un propriétaire, ou un
    éditeur ou un lecteur d'un document sans règle de lecture) : le refus (403) de la première lecture, avec les deux jetons, grise la fenêtre avec cette raison, et l'estimation reste.
    **La surveillance du poids** (`js/weight/weight-guard.js`, demande du porteur du 25/11 : « au-delà de 12 Go, un message d'erreur » ; la limite est celle de La Suite numérique, 15 Go pour tous ses services ; choix : le fichier entier du document). **Elle ne part que dans une instance de La Suite numérique** : avant toute lecture du poids, GFS lit l'adresse REST du document (`Transfer.baseUrl()`, celle que Grist donne avec tout jeton) ; son hôte doit être `numerique.gouv.fr` ou dessous (`inSuite`) ; sinon la surveillance s'arrête sans rien lire. Le réglage `suite=<hôte>[,<hôte>]` de l'adresse de GFS ajoute des hôtes (pour les essais : le Grist d'essai est en 127.0.0.1). Trois lectures
    courtes (le fichier entier, les pièces jointes stockées, les pièces jointes comptées par Grist ; jamais une table), par le même cadre et les mêmes jetons (lecture seule d'abord), **5 s après que GFS est prêt**, puis toutes les 30 min
    tant que la page est ouverte et se voit (page cachée : on revoit dans une minute). Le poids est le fichier entier plus ce que Grist compte en pièces jointes et que le fichier ne garde pas (un stockage externe) ; quand un pare-feu refuse la lecture de ce que Grist compte (la DINUM), ce poids vient de la table des pièces jointes lue par l'API des widgets, sans quoi les pièces rangées dehors ne pèseraient rien (la limite de 15 Go les compte toutes ; décidé le 10/12). **Au-dessus de 12 Go
    (strictement), un bandeau rouge** paraît en tête de l'explorateur (« Ce document pèse 12,4 Go. La limite de 15 Go de La Suite numérique est partagée par tous ses services : au-delà, les autres apps risquent d'être bloquées. », bouton « Voir le détail » qui ouvre la fenêtre « Poids du document ») et reste tant que le poids
    reste au-dessus ; l'explorateur fermé (une app est ouverte), un message bref le dit une fois. **GFS avertit, il ne bloque rien.** Un échec de lecture reste silencieux et se retente à la lecture suivante, **sauf celui des pièces jointes qu'un pare-feu refuse par une erreur de réseau (403 sans en-tête CORS, la DINUM) : elles ne sont plus demandées sur l'onglet** (`skipMemory`, `sessionStorage`, `gfs.weight.<document>.attachments`, une date, six heures ; le fichier seul fait alors le poids, faits vérifiés 174) ; **un refus de droits
    (403) arrête la surveillance** : qui ne peut pas tout copier ne verra jamais le bandeau. Rien n'est écrit ni gardé. 1 Go = 1 024³ octets, comme partout dans GFS : 12 Go = 12 884 901 888 octets (12,9 milliards : sous 15 Go décimaux comme sous 15 Gio). [M] Faits vérifiés, 154 et 156.
15. [T] **Le cadre d'envoi fait aussi les requêtes REST du moteur de partage** (partage d'un dossier ou d'un fichier entre deux documents qui ont GFS, décision du porteur du 06/11 ; consigne 003 à Sync+). Une opération de plus, `rest` : un `GET`,
    `POST`, `PATCH` ou `DELETE` (rien d'autre) dont l'adresse est celle que GFS a bâtie, **sans cookie**, avec l'en-tête `X-Requested-With` sur tout ce qui n'est pas une lecture (sans lui Grist répond 401 sans en-têtes CORS) et un corps JSON
    quand GFS en donne un ; la réponse revient en `{ status, body }` (le JSON de la réponse, sinon son texte). Deux entrées dans `Transfer` (js/broker/transfer.js) : `rest(method, path, { body, writable, params })` (l'adresse REST du document + `path`, avec
    un jeton de `getAccessToken`, en écriture par défaut : la liste des webhooks n'est rendue qu'à un propriétaire, avec un jeton qui peut écrire) et `anonymous(method, url, { body })` (sans jeton : la lecture d'un document public et l'envoi de lignes
    à l'adresse d'un formulaire publié ; **seulement vers le serveur du document** : le lien d'une autre instance ne part pas, le cadre ne reçoit rien). Un refus du serveur revient en `TransferError` « http » avec son code, un serveur muet en « network ».
    Aucune adresse de plus dans la politique de GFS : le cadre garde son `connect-src https:`. [M] Mesuré dans un vrai Grist 1.7.19 depuis le vrai cadre (faits vérifiés, 59) : le cycle d'un webhook (créer avec sa condition, lister, désactiver, vider sa file,
    effacer) passe, Grist livre l'ajout d'une ligne à l'adresse du webhook, un refus garde son code (404), la lecture d'un document public et l'envoi de lignes à un document public en édition passent sans jeton avec `Origin: null` ; **Grist garde
    quelques secondes le refus qu'il a donné à une personne anonyme** (lecture rendue à +5 s après avoir rendu le document public), donc le moteur réessaie au cycle suivant et ne conclut pas d'un premier refus.
    `rest` et `anonymous` prennent aussi `timeout` (millisecondes, 60 s par défaut : l'avis de fin d'un webhook en veut dix), et `baseUrl()` rend l'adresse REST du document (sans jeton, demandée une fois).
16. [T] **Le port de GFS pour le moteur de partage** (`prototype/js/sharing/sync-port.js`, `createSyncPort(deps)` et `startSyncEngine(deps)` ; le moteur est une copie de celui de Sync+ dans le kit, `kit/js/synchro/`, mise à jour par `outils/reprendre-synchro.mjs`).
    Il remplit chaque fonction de `PORT_SHAPE` (`kit/js/synchro/port.js`) avec ce que GFS a déjà : lignes, actions et schéma par `grist.docApi` (valeurs décodées), tout le REST par le cadre d'envoi (point 15), `navigator.locks`,
    la langue de GFS (`js/sharing/sync-port-text.js` : les textes du moteur, `error.*` et `recv.*`, plus six clés du port ; une clé inconnue est rendue telle quelle, sans avertissement, car le moteur s'en sert pour reconnaître une erreur
    prévue), `gfs.synchro.` pour les deux préférences. Les tables du moteur portent le préfixe `GFS_`. **Un seul moteur par page** (le port est global) et il ne se charge qu'au premier partage : `sync-port.js` n'est importé qu'à ce moment,
    et la carte d'importation de `index.html` nomme les modules de `kit/js/synchro/` (`outils/versions.mjs`). Une requête anonyme ne part jamais vers un autre serveur que celui du document (`otherInstance`). Le port a aussi `shareInfo` (le document qu'une clé de formulaire désigne : le contrôle d'un lien collé), `publicAccess` et `journalStats`, que les écrans de Sync+ appellent hors de `PORT_SHAPE`
    (consigne 005). **Depuis le moteur 2.x (kit 0.14.0)** le REST n'est plus écrit par GFS : `createRestPort({ docApi: { fetchRows }, http })` (`kit/js/synchro/rest-port.js`) le rend tout entier (webhooks, `/compare`, SQL, envois directs,
    lecture publique, fiche d'un partage, pièces jointes), et GFS ne donne que `http` : `request` (le jeton qui écrit quand `full`), `anonymous` (sans jeton ; une adresse d'un autre serveur n'est pas suivie : `otherInstance`), `download`, `upload` et
    `docBaseUrl`, sur le cadre d'envoi. Un refus du serveur lève une erreur qui porte son `status` et le début (200 signes) de ce que Grist en dit ; le reste (cadre, jeton, réseau, délai, réponse inattendue) n'a pas de `status` et se
    dit dans la langue de la personne ; une réponse vide est `null`. `isOwner` reste celui de GFS (le code seul de `GET /webhooks`). [M] 40 vérifications dans un vrai Grist (faits vérifiés, 60 et 66), 16 essais du port sans Grist
    (`test/sync-port.test.mjs`).
17. [T] **« Partager > Dans un autre document Grist » : un fichier, un document, un niveau** (décisions du 07/11 et du 09/11 ; premier lot : les PDF de `GFS_Fichiers`, propriétaire du document). La fenêtre « Partager » a deux onglets, « Dans ce document »
    et **« Dans un autre document Grist »**, grisé (jamais masqué) avec sa raison pour un fichier d'app, pour un dossier, ou pour qui n'est pas propriétaire ; dégrisé pour le propriétaire **même quand les droits de GFS ne sont pas activés**. L'onglet liste les
    **documents reliés** (`js/sharing/share-links.js`) avec le niveau **de ce fichier** : « Pas partagé », « Copie à jour », et par le menu « Une copie, une fois », « Arrêter la copie » (grisé, avec sa raison, pour un fichier pas partagé) ; un lien qui attend la
    réponse de l'autre document est verrouillé (un clic dit pourquoi). « **Relier un nouveau document…** » ouvre le premier envoi (`js/sharing/share-other-window.js`, par-dessus « Partager »). **Un document relié est un export du moteur dont la condition nomme les
    fichiers partagés** (`Identifiant in […]` sur `GFS_Fichiers`, jamais vide : un identifiant fictif quand le dernier fichier sort, car une condition sans valeur envoie tous les fichiers : faits vérifiés, 70). « Copie à jour » = le fichier est dans la
    condition ; « Une copie, une fois » = il y entre, part, puis en sort (condition relue à ce moment-là) ; « Pas partagé » = il en sort. **GFS reçoit toujours « en archive »** : un fichier qui sort du partage **reste chez l'autre**, marqué `Supprimee_a_la_source`.
    **Un fichier de plus de 25 Mo ne part pas** (limite `FILE_MAX` du moteur, que `js/sharing/share-links.js` nomme `SEND_MAX` et qu'un test garde égale) : GFS le dit **avant l'envoi** (décision du 18/11, « Prévenir avant l'envoi » ; faits vérifiés, 125) : « Partager » sur ce fichier garde l'onglet mais grise « Relier un nouveau document… », « Une copie, une fois » et « Copie à jour » avec la raison (poids et limite), « Arrêter la copie » reste libre ; un dossier garde ses PDF légers, dit combien restent chez lui (`other-toobig`) et, quand tous sont trop gros, se grise avec sa raison ; le suivi d'un dossier n'y ajoute pas un gros PDF. Le poids est celui de la pièce jointe du fichier (`Taille`). Le premier envoi suit `js/sharing/share-other-flow.js` : le choix (une copie une fois ou qui se met à jour ; le nom du lien est celui du document pour le second), l'accord (ce que GFS ajoute : la table `GFS_Synchro`, trois colonnes d'aide `id_sync`, `MajLe`, `RecalculLe`
    dans `GFS_Fichiers` qui restent, un webhook ; **rien n'est écrit avant**), le code d'invitation, la réponse collée par l'autre personne (**le moteur juge le lien et le code, GFS n'en juge rien** : décision du porteur du 09/11), le document qui répond dit par
    Grist avec le code de contrôle (**« Exiger la comparaison du code » est coché au départ à chaque envoi** — décision du porteur du 09/11, audit de sécurité : l'invitation est alors en sécurité renforcée du moteur, la case « J'ai comparé ce code avec celui de l'autre document » grise « Envoyer » tant qu'elle n'est pas cochée et le moteur refuse sans elle, `codeNotCompared` ; décochée, le code reste affiché et l'envoi part sans confirmation ; le réglage n'est pas retenu d'un envoi à l'autre), l'envoi ; « une fois » arrête ensuite le partage, « à jour » **garde le lien** (les fichiers suivants partent par le menu, sans nouveau code). Fermer la fenêtre avant l'envoi défait ce qui était préparé ; la fermer en cours
    d'envoi laisse l'envoi se poursuivre (un avis le dit à la fin). **« Gérer les partages > Autres documents »** liste les liens avec leur état (à jour, en pause, bloqué, en attente) ; « Arrêter » (« Annuler » pour une invitation en attente) **demande d'abord**,
    puis défait l'export, son webhook et ses lignes : **ce qui est arrivé reste chez l'autre**. **Le moteur ne se charge que pour un document qui partage ou a reçu, ou à l'ouverture d'un onglet ou d'une fenêtre qui en parle** (`js/sharing/sync-service.js`) : à
    l'ouverture de la page, `js/sharing/sync-resume.js` lit la liste des tables et relance la boucle d'envoi (table `GFS_Synchro`) ou de réception (un `GFS_Journal_…`), sans quoi le contenu d'un fichier ne passerait pas quand l'une des deux pages était fermée. **Les tables techniques ne sont lisibles que des propriétaires** (décision du porteur du 09/11, audit de sécurité ; faits vérifiés, 76) : `js/sharing/sync-rules.js` pose, avec la note « GFS : Partages · … », `GFS_Synchro` en `+CRUD` pour les propriétaires et `-CRUD` pour les autres, un journal `GFS_Journal_…` en `+CRUD` / `-RUD` (la création reste ouverte, c'est par elle que le formulaire de réception écrit) ; `GFS_Recus…` reste lisible. Les règles se posent à la fermeture de la fenêtre de l'envoi, de la réception ou de « Relier » (Grist recharge alors la page) et à l'ouverture de la page ; **à la fermeture de la fenêtre, la structure du document se ferme dans la même écriture** (décision du 18/11, « Oui, dans la même question » : `user.Access != OWNER` → `-S` sur `*`/`*`, comme à l'activation du partage ; l'accord le dit avec les mots de la question d'activation ; une seule fois, quand des tables se protègent à cet appel, **jamais à l'ouverture** : un propriétaire qui l'a rouverte la garde ouverte ; faits vérifiés, 126) ; seuls les propriétaires, prouvés tels, font tourner les boucles du moteur : **les fichiers ne se recopient que lorsqu'un propriétaire ouvre le document**.
    **Le côté qui reçoit** : « Nouveau > Importer > **D'un autre document Grist…** » (`js/sharing/share-receive-window.js`, parcours `js/sharing/share-receive-flow.js`, fonctions du moteur `kit/js/synchro/target/receive.js` ; grisé avec sa raison quand rien ne peut s'écrire
    ou pour qui n'est pas propriétaire). Quatre écrans sur la base commune des parcours (`js/sharing/steps-window.js`) : le code d'invitation collé (le moteur le lit ; un code d'une autre sorte, un lien public ou un échange, est refusé ; **un code d'un autre serveur Grist est refusé là, avec le nom du serveur, avant que rien soit créé** : décision du 18/11, faits vérifiés 122), **l'accord** (ce que GFS ajoute :
    une table et un journal technique avec la page de son formulaire ; **rien n'est écrit avant « Accepter »**), le **lien du formulaire** que la personne copie dans Grist (Grist ne donne pas la clé d'un formulaire à un widget ; le moteur vérifie que le lien
    écrit bien dans ce journal), puis **la réponse** à donner à l'envoyeur et le même code de contrôle que chez lui. GFS reçoit **toujours en archive** (70) ; la boucle de réception démarre dès la réponse. **Si Grist recharge la page pendant que la fenêtre attend le lien** (publier le formulaire la recharge ; retour du 25/11, faits vérifiés 178) : « Accepter » note dans la note du journal (`gfsAwaiting`, additif : la réception est « en attente de la réponse », avec les tables qu'elle a créées) ; au démarrage de la page, une fois les règles du journal posées (`js/sharing/sync-resume.js`, `resumeReception`), la fenêtre se rouvre sur le lien, sans redemander le code ; la réponse rendue efface la note, « Annuler » défait ce que la réception avait créé (ou, pour une réception qui existait avant, n'efface que la note). **Où arrivent les fichiers** : une destination ne reçoit
    les fichiers que d'un seul partage (règle du moteur, `destTaken`, mesurée) : `GFS_Recus` pour le premier, puis `GFS_Recus_2`, `GFS_Recus_3`… (la première table libre, jamais une table qui existe déjà) ; un partage déjà reçu de ce document reprend sa
    réception (même table, même journal) avec la nouvelle invitation. Fermée avant la réponse, la fenêtre défait ce qu'elle a créé (le journal, la page, la table encore vide) ; après la réponse, rien n'est défait. **Relier sans fichier** (le modèle du porteur en deux étapes : le setup qui lie les deux documents, avec ou sans fichier, puis les partages par fichier) : « Gérer les partages > Autres documents > **Relier un document…** » ouvre la même
    fenêtre sans fichier (la condition nomme l'identifiant fictif de GFS, rien ne part, le lien reste ; faits vérifiés, 71 et essai `labo/run-relier-sans-fichier.mjs`) ; chaque fichier se partage ensuite par « Partager » sans nouveau code. **« Partagés avec moi »** (09/11 ; une vue du volet de gauche, entre « Favoris » et « Corbeille » : `js/sharing/received-files.js`, `js/sharing/received-control.js`, `js/sharing/received-window.js`) : la liste à plat de tout ce qui arrive dans
    les tables `GFS_Recus`, `GFS_Recus_2`… (toutes, par leur nom), jamais mêlée aux fichiers vivants (`loadFiles` les rend à part, `received` : choisir, ouvrir, lire, ranger et chercher d'une app ne les voient pas, et les marques de
    rangement de GFS ne les touchent pas). Une arrivée est **à accepter** (ni `Accepte` ni `Refuse` : grisée, cadenas, mot « À accepter », sans étoile ; le volet porte leur nombre), **acceptée** (`Accepte` vrai : elle se lit comme un PDF que GFS garde,
    « Lire » ou « Télécharger » ; ni corbeille, ni copie, ni renommage : la table est celle du partage) ou **refusée** (`Refuse` vrai : plus montrée). La question « Accepter « X » ? » (Entrée, double clic, « Ouvrir », menu « ⋯ ») est
    **un oui ou un non pour ce fichier seulement** : Échap n'écrit rien ; la marque s'écrit sur la seule ligne, après le geste (`OwnTable` ajoute les deux colonnes Bool `Accepte` et `Refuse` à la table reçue avant d'écrire, jamais
    de `AddTable` ; l'accord de la réception les annonce). **Refuser masque, n'efface pas** : une ligne effacée reviendrait à la mise à jour de l'envoyeur (72). Un document en lecture seule dit pourquoi, sans fenêtre ; sans arrivée, la vue dit quoi faire.
    **La cloche Notifications** (09/11) : à droite de l'en-tête de l'explorateur (icône `bell`, à ajouter à la charte), une pastille dit le nombre d'arrivées à accepter, et le menu les nomme (« « Contrat.pdf » de X, à accepter » ; six au plus, puis « Voir N autres… ») avant « Ouvrir « Partagés avec moi » » ; un clic sur une arrivée pose sa question. Elle lit la liste déjà chargée : **elle n'écrit rien et ne crée aucune table** ; sans notification la ligne reste, grisée, et son clic dit ce qui s'annonce ici ; pendant le choix d'un fichier la cloche est grisée. La table `GFS_Notifications` ne viendra que pour une notification qu'il faut retenir (lue ou non, un partage demandé avant tout fichier), avec l'accord de la personne.
    **L'arrivée automatique** (09/11) : la boucle qui reçoit (celle du moteur, qui tourne tant que la page est ouverte, `js/sharing/sync-service.js`) dit à GFS quand un passage a changé quelque chose (`whenReceived`) ; si l'explorateur est ouvert, la liste des arrivées, le nombre du volet et la cloche se relisent seuls (`Explorer.setReceived`, rien d'autre ne bouge ; la ligne choisie reste choisie). Explorateur fermé : rien ne se relit, l'ouverture relit tout.
    **Les dossiers reçus** (11/11, choix du porteur : « le dossier, à accepter d'un coup »). Le nom du dossier voyage avec chaque fichier dans **une colonne de plus** de `GFS_Fichiers`, `Dossier_partage` (`SHARED_FOLDER_COLUMN`, `js/files/gfs-files.js` : ce n'est pas une colonne de base, un document qui ne partage aucun dossier ne l'a pas) ; la table reçue l'a avec les valeurs, même ajoutée **après** le premier partage, sans que rien soit renvoyé de zéro, et ses changements suivent (99). « Partagés avec moi » regroupe les arrivées de même nom **dans la même table reçue** (`js/sharing/received-folders.js`, `receivedFolders` : deux documents qui envoient chacun un dossier « Contrats » sont deux dossiers) : les dossiers en tête (lignes de dossier, clé `grp:<table>:<nom>`, jamais `dir:` — un dossier reçu ne se renomme, ne se déplace ni ne se supprime, le clavier non plus), puis les fichiers sans dossier (partage d'un fichier seul, fichier donné par une adresse). **Un dossier est grisé tant qu'un de ses fichiers attend** et le dit en mot (« 2 à accepter ») ; on y entre (double clic, Entrée, « Ouvrir le dossier » ; fil d'Ariane « Moi › Partagés avec moi › Contrats », Retour arrière) et une **barre** y propose « Accepter le dossier… ». La question (`ReceivedControl.askFolder`) est la même fenêtre qu'un fichier, avec le texte du dossier : **un oui ou un non pour tous les fichiers qui attendent**, écrit en **une seule action** (`answerFolder`, `BulkUpdateRecord` des marques `Accepte` / `Refuse` ; les deux colonnes sont ajoutées d'abord, jamais de `AddTable`) ; Échap n'écrit rien ; un fichier déjà répondu seul n'est pas retouché ; un fichier **ajouté plus tard au dossier arrive seul, grisé**, les autres gardent leur état ; un fichier refusé seul n'est plus montré, donc ni compté ni accepté avec le dossier, et un dossier dont tous les fichiers sont refusés disparaît. La cloche a **une ligne par dossier** (« Dossier « Contrats » de X : 3 fichiers à accepter ») qui pose la question du dossier. La recherche et le filtre de type remettent tous les fichiers reçus à plat.
    **L'envoi d'un dossier** (11/11, même choix : « un seul lien par document »). « Partager… » sur un dossier de « Moi » est libre (`ShareControl.whyNotFolder` ne grise plus que la racine, « Espaces » et un espace entier ; `folderFile(path)` rend `{ key, name, path, mine: true }` pour « Moi », avec `shared` pour un dossier d'espace ; `load()` rend `mine: true` sans lire les partages) : la fenêtre s'ouvre sur **« Dans un autre document Grist »** (`startTab`), l'onglet « Dans ce document » dit que « Moi » n'a pas de droits à donner (`share.folder.mine`). Le **niveau du dossier est celui de TOUS ses fichiers** (`levelOf(link, ids)` : « Copie à jour » quand tous sont dans la condition du lien, « Une partie du dossier » quand certains seulement, « Pas partagé » sinon) ; un fichier du dossier se partage aussi seul. Ce qui part : **les PDF de GFS rangés dans ce dossier même** (`filesOfFolder` : ni à la corbeille, ni reçus, ni donnés par une adresse ; ni sous-dossiers, ni fichiers d'une app, dits en une ligne : « 2 fichiers d'apps ne partent pas ») ; un dossier sans PDF est grisé avec sa raison. Le geste (`share-other.js`, `buildTab`) : **la colonne `Dossier_partage` est ajoutée au besoin (une seule action, jamais avant que le fichier existe) et reçoit le dernier mot du chemin du dossier sur les lignes du dossier, AVANT la condition** (le moteur ne compose ses colonnes que d'après la table au moment de l'enregistrement : `SENT_COLUMNS` nomme la colonne d'avance) ; puis la condition du lien reçoit tous les fichiers d'un coup (`applyLevel` accepte une liste). **Le nom reste écrit** quand le dossier s'arrête (« Arrêter la copie », ou « Une copie, une fois » une fois partie) : effacé après la sortie de la condition, il partait chez l'autre avec l'archive de la copie (mesuré, 100) ; la copie garde son dossier chez l'autre, et un fichier qui repart seul plus tard garde le nom de son dernier dossier partagé (le prix de « un seul nom par fichier »). « Relier un nouveau document… » depuis un dossier relie seulement (aucun fichier n'est envoyé : le niveau se choisit ensuite). Un fichier rangé dans un dossier se partageait mal (`whyNot` le prenait pour un dossier) : réglé. Faits vérifiés, 100.
    **Le suivi « à jour »** (11/11). « Copie à jour » sur un dossier **retient qu'il est suivi** : une ligne de `GFS_Rangement` par (personne, lien, dossier) — `App` = `gfs-suivi` (`FOLLOW_APP`), `Fichier` = l'export du lien, `Dossier` = le chemin, `Valeur` = la liste JSON des fichiers du dossier au dernier passage (`Rangement.followed / follow / unfollow` ; sans la table du rangement, rien ne s'écrit et rien ne se demande : la fenêtre dit que le dossier n'est pas suivi, `so.follow.off`). À chaque lecture des fichiers (`onLoaded` du contrôleur), tant que la page est ouverte, que la personne est propriétaire et que le document a un dossier suivi, `createFollower` (`js/share-follow.js`) compare le dossier d'aujourd'hui à celui du dernier passage (`planFollow`) : **un PDF nouveau dans le dossier** (ajouté, déplacé dedans, restauré) **entre dans la condition** avec le nom du dossier (écrit d'abord) et arrive chez l'autre grisé, seul, « à accepter » ; **un PDF qui n'y est plus** (déplacé, à la corbeille) **sort de la condition** (sa copie reste chez l'autre, en archive) ; **un PDF retiré à part n'est pas rajouté** (seuls les fichiers nouveaux entrent) ; **un dossier sans fichier** (vidé, ou renommé : ses fichiers ont un autre chemin) **ne change rien** : le suivi attend, il ne suit pas un renommage. « Arrêter la copie » et « Une copie, une fois » ne suivent plus ; un lien arrêté ne suit plus rien (ses lignes sont oubliées au passage suivant). Un seul passage à la fois, jamais d'erreur vers la page (un avertissement). Faits vérifiés, 100.
    **« Gérer les partages » et « Partager » : vitesse et exactitude** (12/11, faits vérifiés 107). Les tables d'une fenêtre se lisent **ensemble** (un aller-retour avec Grist) ; « Gérer les partages » lit les règles d'accès une fois par ouverture, sans les tables de fichiers (`RightsReader.raw({ files: false })`, `RightsWriter.plansFrom`), et un groupe ou un espace écrit ne relit que les quatre tables du partage ; à la fermeture, si une écriture a réussi, l'explorateur relit ses fichiers (un espace créé s'y voit). **La personne qui crée un espace y entre** (`planSpaceAdd(…, creator)` : une ligne de partage en écriture, dans la même écriture). L'étape obligatoire avant de partager (activer, mettre à jour) se montre au milieu de la fenêtre : son titre, pourquoi elle est nécessaire, et son bouton (« Activer le partage… », « Mettre à jour le partage… » ; `data-fk="share-need"`). **Accès direct** : la ligne « Gérer les partages… » du menu « Réglages » (après « Thème ») ouvre la même fenêtre sans la fenêtre « Partager » dessous ; sans l'accès complet elle reste grisée et un clic en donne la raison.
    **Ce que l'envoyeur ne peut pas écrire chez l'autre** (audit « contournement » du 11/11, faits vérifiés 101). Les marques `Accepte` et `Refuse` sont à la personne qui reçoit : le moteur remplit pourtant la table reçue avec les colonnes que l'envoyeur déclare, et recopie une colonne envoyée dans la colonne de même nom d'ici, si bien qu'un envoyeur qui rangeait une colonne `Accepte` vraie dans son export faisait arriver ses fichiers **déjà acceptés** (mesuré). Deux gestes ferment le trou (`js/sharing/received-marks.js`) : à la réception, une colonne envoyée qui porte le nom d'une marque (casse ignorée) arrive sous un autre nom (`Accepte_envoye`, correspondance passée au moteur) ; les deux colonnes Bool de marque sont créées **dès la réception** (`ensureMarks`, additif, jamais une table), et à l'ouverture de la page par un propriétaire pour les réceptions d'avant. Le type et le nom d'un fichier reçu sont des données de l'envoyeur : un fichier reçu non encore connu de GFS ne choisit jamais l'app qui l'ouvre (`readerOf`), et son nom de téléchargement est nettoyé (`receivedName`). La colonne `Dossier_partage` n'est plus envoyée qu'avec un lien qui reçoit un dossier (un lien de fichier seul ne dit rien des dossiers de l'envoyeur ; `carriesFolder`).
    **Pas encore** : le suivi d'un dossier renommé ou déplacé (le chemin retenu ne suit pas), un dossier d'espace sans table du rangement, les sous-dossiers, un partage demandé avant tout fichier (la cloche le dira quand `GFS_Notifications` existera). [M] 24 vérifications dans un vrai Grist pour l'envoi (faits vérifiés, 68), 10 pour le retrait d'un fichier et la condition jamais vide, et la vie d'un lien dans
    les fenêtres de GFS (70), 19 pour la réception de bout en bout (71), la liste « Partagés avec moi » et sa cloche dans un vrai Grist (`labo/run-partages-recus.mjs`, 75), la colonne du dossier (`labo/run-dossier-colonne.mjs`), les dossiers reçus (`labo/run-dossiers-recus.mjs`, 99) et l'envoi d'un dossier de bout en bout (`labo/run-partager-dossier.mjs`, 100), 0 écart sous Firefox (`test/partager-autre-firefox.mjs`, `test/partager-recevoir-firefox.mjs`, `test/partages-recus-firefox.mjs`, `test/partager-firefox.mjs`), essais sans Grist du parcours, des liens et de la reprise.

### 6.7 `GFS_Corbeille`, la corbeille des fichiers des apps

La corbeille des fichiers que GFS ne garde pas lui-même : ceux des tables d'apps dont le manifeste déclare une recette `suppression` (2.4).
Une app n'ajoute aucune colonne à ses tables pour cela, et n'écrit jamais cette table. Créée avec l'accord de la personne, au premier fichier
d'app mis à la corbeille (6.2), jamais avant.

| Colonne | Type Grist | Contenu |
|---|---|---|
| `Identifiant` | Text | Le nom de l'entrée : douze signes hexadécimaux tirés au hasard |
| `App` | Text | L'identifiant de l'app (`publipostage`) |
| `Table` | Text | La table de l'app d'où la ligne vient (`fichiers[].table`) |
| `FichierId` | Text | L'identifiant du fichier tel que l'app le désigne (`colonnes.id`, pris comme texte : le numéro de ligne) |
| `Nom`, `Type`, `Date`, `Auteur` | Text, Text, DateTime:UTC, Text | Ce que l'explorateur montre, tel que c'était (`colonnes.nom`, `type`, `date`, `par`) |
| `SupprimeLe` | DateTime:UTC | Le moment où la personne a mis le fichier à la corbeille, en secondes |
| `SupprimePar` | Text | L'adresse de la personne (vide tant que GFS ne la connaît pas, 6.4) |
| `Instantane` | Text | La ligne de l'app en JSON : `{ format: 1, id, valeurs }` |

1. [T] **Mettre à la corbeille** relit la ligne (c'est elle qui compte, pas la liste que la personne avait sous les yeux), la copie dans
   `GFS_Corbeille` et la retire de la table de l'app en **un seul `applyUserActions`** : `AddRecord` puis `RemoveRecord`. Grist applique
   le lot en entier ou pas du tout (mesuré : un lot dont une action échoue est défait en entier) : un fichier n'est jamais à la fois dans
   l'app et à la corbeille, ni perdu. Si la table n'existe pas, la personne est d'abord interrogée (une fenêtre du widget qui dit ce que
   GFS y garde) ; un refus ne supprime rien, et la phrase le dit. La ligne est relue **après** la réponse : la personne a pu être longue, et
   une autre a pu modifier ou supprimer la ligne (la copie garde l'état d'après, jamais celui d'avant). Un document en lecture seule, ou
   sans l'accès complet (les tables internes de Grist ne se lisent pas sans lui), est refusé avec sa raison avant toute question.
2. [T] **L'instantané** ne garde que les colonnes de **données** : celles que `_grist_Tables_column` ne donne pas pour des formules,
   hors `manualSort` et les colonnes `gristHelper_…` de Grist (Grist refuse d'écrire une formule). Une ligne dont une colonne
   `Attachments` n'est pas vide **n'est pas mise à la corbeille** : la copie en JSON ne citerait plus la pièce jointe, et Grist
   l'effacerait au bout de sept jours (faits vérifiés, 14) ; la phrase le dit (`trash.attachments`). Les lignes que le manifeste exclut
   (`exclure`) ne sont pas des fichiers : jamais copiées.
3. [T] **Restaurer** remet la ligne (`AddRecord`) **au même numéro** quand il est libre — les commentaires, le rangement et les choix
   d'export d'une app le désignent —, sinon sous un numéro neuf ; l'entrée part dans le même lot. Mesuré : Grist **refuse** un
   `AddRecord` à un numéro déjà pris (`AssertionError … existing record`), rien n'est écrasé. Le nom pris par un autre fichier pendant
   ce temps donne le premier nom libre (« Nom (1) ») sans traiter un point comme une extension, et la phrase le dit. Une colonne
   `uniques` (un jeton) déjà portée par une ligne de la table dit que l'app a déjà remis le fichier : rien n'est écrit, l'entrée part.
   Une colonne `exclusives` (le modèle par défaut) n'est pas reprise si une autre ligne l'a. L'entrée visée est celle dont le numéro,
   l'app, le fichier **et la date du geste** sont ceux que la personne avait sous les yeux : un fichier remis puis re-supprimé entre-temps
   n'est pas touché.
4. [T] **Supprimer pour de bon** et **Vider la corbeille** retirent l'entrée (`RemoveRecord`), jamais une ligne de l'app, et seulement
   celles que la personne a sous les yeux (6.6, point 10). Les écritures de GFS se font l'une après l'autre : deux gestes à la fois sur
   le même fichier s'enchaînent, le second voit qu'il n'est plus là.
5. [T] **La lecture** : l'explorateur lit `GFS_Corbeille` une fois par relecture (`js/explorer/explorer-data.js`) et range chaque entrée avec le
   dossier et le favori que le rangement avait gardés (le rangement n'a pas bougé : celui de l'app par numéro de fichier, celui de GFS
   par « app:fichier »). Une table illisible ne cache aucun fichier vivant, et la console le dit.
6. [M] **Ce que la corbeille d'une ligne ne suit pas** : tout ce qui n'est pas dans la ligne. Publipostage+ range l'historique des
   versions d'un modèle dans `Publipostage_Versions`, par `Jeton` : une version dont le modèle est absent est purgée comme orpheline à la
   prochaine ouverture d'un historique (après une grâce pour les récentes) ; un modèle restauré après cela a perdu son historique. La suite
   possible est une clé `liees` de la recette `suppression` (les lignes d'une autre table qui suivent le fichier par une colonne) ; elle n'est pas décidée. Le poids, lui, les compte déjà avec le modèle (`poids.liees`, 2.4) mais ne les suit pas dans la corbeille : l'entrée pèse sa ligne de `GFS_Corbeille` seule, et le modèle restauré retrouve ses versions tant que l'app ne les a pas purgées (faits vérifiés, 41).
   Un fichier composite (Form+ : la ligne, la section de formulaire, les colonnes et la table du formulaire, le lien public) déclare
   `appel: true` (2.4, point 4) : l'app ouverte ferme le lien avant que la ligne parte (5.4, point 10) ; **restaurer**, **supprimer pour de bon** et
   **vider la corbeille** ne l'appellent pas (le lien est fermé depuis la mise à la corbeille ; ce que l'app garde ailleurs reste à la personne).
7. [M] **Mesuré le 04/11** dans un vrai serveur Grist 1.7.19 avec les modèles et la vraie Publipostage+, à 700 × 400, souris et clavier réels
   (`prototype/labo/run-corbeille-apps.mjs`, 40 vérifications dans chacune des quatre passes, aucune en échec) : voir faits vérifiés, 26.
8. [T] **Mettre à la corbeille s'affiche avant d'être écrit** (choix du porteur, 24/11 : « oui, sauf si l'app doit répondre »). Quand rien ne reste à demander,
   la ligne part de la liste à l'instant et l'écriture suit, à son rang dans la file des écritures de rangement (une à la fois, dans l'ordre des gestes) :
   la phrase « est à la corbeille » est dite quand elle a abouti, la liste est relue sans rien dire, et la pile d'annulation ne reçoit de quoi défaire le geste
   qu'à cet instant (Ctrl+Z attend l'écriture). Si Grist refuse (une ligne avec des pièces jointes, un échec), la ligne revient et la phrase dit pourquoi. **Rien
   ne reste à demander** quand : la table `GFS_Corbeille` existe (sa lecture la plus récente le dit ; la créer demande l'accord de la personne, donc le premier
   fichier s'écrit d'abord), le document s'écrit (pas de lecture seule, accès complet) et le fichier ne passe pas par l'app ouverte (`appel`, point 6 : elle
   peut refuser, et GFS l'attend jusqu'à vingt secondes) ; un PDF que GFS garde s'affiche toujours d'avance. **Restaurer, supprimer pour de bon et vider la
   corbeille s'écrivent toujours d'abord.** [M] Mesuré le 24/11 (faits vérifiés, 148).

---

### 6.8 Les noms de GFS en anglais (structure 2, décision du porteur du 25/11)

**Tout ce que GFS met dans un document porte un nom anglais** : tables, colonnes, colonnes d'aide du partage, table reçue. Les points 6.2 à 6.7 et 11
ci-dessus gardent les noms d'avant (`GFS_Rangement`, `Utilisateur`, `GFS_Fichiers`…) : lire un nom d'avant comme son nom d'arrivée, dans la table
ci-dessous. Ce qui ne change pas : les **valeurs** que GFS écrit (les droits `lecture`, `ecriture`, `admin`, `aucun` ; les catégories `editeurs`, `tous` ; les
clés `dossier:…`, `espace:…`, `gfs-fichiers:…`), qui sont des données et non des noms, et le nom des **apps** et de leurs tables (celui du manifeste).

1. [T] **Les tables et leurs colonnes** (`js/files/gfs-names.js`, `GFS_RENAMES`). Une colonne qui n'y est pas ne change pas (`Type`, `Date`, `App`, `Table`,
   `Config`, `Parent`, `Source`, `SourceEmail`, `Download`…).

   | Avant | Maintenant | Colonnes qui changent |
   |---|---|---|
   | `GFS_Rangement` | `GFS_Filing` | `Utilisateur` `User`, `Fichier` `File`, `Favori` `Favorite`, `Dossier` `Folder`, `Replie` `Collapsed`, `Valeur` `Value`, `Adresse` `Address` |
   | `GFS_Groupes` | `GFS_Groups` | `Nom` `Name`, `NomL` `NameL`, `PersonnesIci` `People`, `SourceGroupe` `SourceGroup`, `Membres` `Members`, `Nb` `Count` |
   | `GFS_Espaces` | `GFS_Spaces` | `Cle` `Key`, `Nom` `Name`, `Voit` `Sees` |
   | `GFS_Placement` | `GFS_Placement` | `Cible` `Target`, `Espace` `Space`, `Dossier` `Folder`, `Voit` `Sees`, `Lien` `Link`, `Partages` `Shares` |
   | `GFS_Partages` | `GFS_Shares` | `Cible` `Target`, `Personne` `Person`, `Droit` `Right`, `Telecharger` `Download`, `Fin` `End`, `Auteur` `Author`, `AuteurAcces` `AuthorAccess`, `PersonneL` `PersonL`, `Actif` `Active`, `Valide1` `AuthorOwner`, `Valide` `Valid`, `AdminsCible` `AdminsTarget` |
   | `GFS_Corbeille` | `GFS_Trash` | `Identifiant` `EntryId`, `FichierId` `FileId`, `Nom` `Name`, `Auteur` `Author`, `SupprimeLe` `DeletedAt`, `SupprimePar` `DeletedBy`, `Instantane` `Snapshot` |
   | `GFS_Annuaires` | `GFS_Directories` | `Nom` `Name`, `Fiches` `Copy` |
   | `GFS_Notifications` | `GFS_Notifications` | `Pour` `Recipient`, `Cible` `Target`, `Par` `By`, `Cle` `Key`, `Quand` `When`, `Lu` `Read` |
   | `GFS_Fichiers` | `GFS_Files` | `Identifiant` `FileId`, `Nom` `Name`, `Auteur` `Author`, `Contenu` `Content`, `Taille` `Size`, `Origine` `Origin`, `SupprimeLe` `DeletedAt`, `SupprimePar` `DeletedBy`, `Dossier_partage` `SharedFolder` |
   | `GFS_Recus`, `_2`… | `GFS_Received`, `_2`… | les colonnes de l'envoyeur (point 4) ; marques `Accepte` `Accepted`, `Refuse` `Refused` |

2. [T] **Les colonnes d'aide du partage** (`js/sharing/helper-names.js`), posées sur les tables de fichiers de GFS et sur celles des apps : `GFS_Auteur`
   `GFS_Author`, `GFS_Dossier` `GFS_Folder`, `GFS_Lecteurs` `GFS_Readers`, `GFS_Ecrivains` `GFS_Writers`, `GFS_Refus` `GFS_Denied`, `GFS_CatsEcrit`
   `GFS_CatsWrite`, `GFS_Directs` `GFS_Direct`, `GFS_Vus` `GFS_Seen`. `GFS_Ids`, `GFS_Calc`, `GFS_Admins` et `GFS_Cats` n'ont pas changé. **Le code de GFS ne
   parle qu'anglais** ; deux endroits connaissent le français : la lecture d'une table (`aliased` rend les colonnes d'aide sous leur nom d'arrivée) et l'écriture
   sur une table restée au jeu d'avant (`inSet` met en français la formule, la règle ou le nom d'une colonne qu'on lui ajoute : jamais deux colonnes pour la
   même chose, jamais une règle qui lit une colonne absente). Une table porte **un seul des deux jeux** (`helperSetOf`).

3. [T] **Ce que Sync+ tient garde ses noms** (décision du porteur, 25/11 : un lien de Sync+ ne se rompt jamais ; faits vérifiés 160). `GFS_Fichiers` quand elle
   est envoyée, `GFS_Recus*`, `GFS_Synchro`, `GFS_Journal_*`, avec leurs colonnes et les colonnes d'aide que GFS pose dessus. Le kit les écarte du lot (`keepOut`).
   GFS lit et écrit alors **les deux jeux** de la table des fichiers (`FILES_NAMES.en` / `.fr`, `js/files/gfs-files.js` : `filesNames()`, `useFilesNames`,
   `filesNamesOfTables`, `filesNamesOfColumns`) : le jeu est celui de la table du document, une table reçue prend celui de son envoyeur. Les noms que le moteur de
   Sync+ écrit lui-même (`id_sync`, `MajLe`, `RecalculLe`, `Supprime`, `Supprimee_a_la_source`, `Synchro`, `Journal_*`) sont **son protocole** : ils attendent les
   consignes de Sync+ (007, 008). Un lien neuf n'a pas ce souci : un document sans lien reçoit tout en anglais.

4. [T] **Les réceptions** : un document qui reçoit crée `GFS_Received`, puis `GFS_Received_2`… (les `GFS_Recus*` d'avant restent à leurs liens ; les deux
   familles se lisent). Les colonnes de la table reçue sont celles de l'envoyeur ; les marques « accepté » et « refusé » prennent **le jeu de l'envoyeur**
   (`Accepted`/`Refused` ou `Accepte`/`Refuse`), les deux étant réservés : une colonne envoyée qui porte l'un de ces noms arrive sous `<nom>_sent`.

5. [M] **La mise à jour d'un document d'avant** (`js/files/names-update.js`, la fenêtre commune du kit, `NamesUpdate`) : un seul lot atomique (renommages de
   tables, de colonnes, colonnes d'aide), proposé à l'ouverture, bloquant ; « Continuer sans mettre à jour » (comme un refus de Grist, ou une personne qui n'est pas
   propriétaire) laisse le document tel quel : GFS n'y lit pas ses tables d'avant, n'y crée ni n'y écrit rien et le dit (`doc.legacy`) ; la mise à jour se
   propose de nouveau à l'ouverture suivante. **Ce que Grist suit tout seul** (mesuré dans Grist 1.7.19 : règles d'accès, `$colonne`, `rec.colonne`, les
   arguments de `lookupOne`) et **ce qu'il ne suit pas** (les variables d'une boucle ; une variable réaffectée dans plusieurs branches, qu'il ne suit que pour la
   première table ; les titres de pages) : GFS reprend ces formules et ces titres lui-même, en un lot (`mendDocument`), à l'ouverture suivante si besoin ; les
   formules obtenues sont, à l'octet près, celles que le nouveau GFS écrit (`test/golden/formules-apres-renommage.json`, mesuré). Rien ne se perd : mêmes lignes,
   mêmes valeurs, mêmes pages.

6. [T] **Le numéro de structure passe à 2** (point 16 de 6.4) : une version de GFS d'avant ne lit plus un document qui l'a ; un document sans numéro ou à 1 est un
   document d'avant, que la mise à jour propose de passer.

Mesures : `labo/run-noms-gfs.mjs` (un document bâti avec le code d'avant, rouvert avec celui d'aujourd'hui, avec et sans Sync+ : tables, colonnes, lignes,
formules, règles, pages), faits vérifiés 181.

## 7. Les réglages de la vue

### 7.1 Ce qu'un réglage garde

1. [T] Ce qui se refait en un clic (le modèle de la vue, les règles d'ouverture, l'accès), jamais une définition (un
   formulaire, un graphe d'automatisation) : une définition vit dans une table (cahier 5.5).
2. [T] Les mêmes clés seule et dans GFS ; le courtier les transmet sans les renommer (aller-retour, cahier 7).
3. [T] Toutes les clés d'une section sont dans un seul objet, celui de Grist (`customView.widgetOptions`). Celles de GFS
   commencent par `gfs.`.
4. [T] Les clés de GFS : `gfs.grille` (4.5, point 8 : `lie` ou `plusieurs`), `gfs.pages` (6.2, point 4 : la liste des identifiants des tables de GFS dont la
   page a été rangée ou vue ; écrite sans geste, comme `gfs.grille`, par la même écriture de la section qui n'affiche aucun « Enregistrer »), `gfs.sonde` (la
   marque d'une recherche de section, retirée aussitôt). Aucune n'est transmise à une app.

### 7.2 La tranche de l'app

1. [T] `getOptions()` rend les clés déclarées présentes dans l'objet, ou `null` s'il n'y en a aucune. `getOption(k)` rend la
   valeur d'une clé déclarée, ou rien pour une clé non déclarée.
2. [T] `setOption(k, v)` écrit la clé `k` si l'app l'a déclarée, sinon `GFS_CLE_NON_DECLAREE`.
3. [D] `setOptions(objet)` remplace la tranche : les clés déclarées de l'objet sont écrites, les clés déclarées absentes de
   l'objet sont retirées, les clés non déclarées sont ignorées (Form+ appelle `setOptions` avec tout son objet) ; GFS
   avertit dans la console. Les clés de GFS et des autres apps ne bougent pas.
4. [T] `clearOptions()` retire les clés déclarées de l'app, rien d'autre.
5. [T] Le courtier écrit les clés de l'app **dans la vue**, en une seule écriture de la section (7.3, point 4), jamais par le
   `setOptions` de Grist, qui remplacerait tout l'objet. Quand il ne peut pas (7.3, point 6), il se replie sur le `setOption` de
   Grist, clé par clé : un brouillon, comme avant.
6. [T] Les appels de l'app et ceux de GFS passent par la même connexion à Grist, et les écritures d'une même GFS s'enchaînent dans
   une file : aucune écriture ne s'en perd. Deux GFS d'un même document écrivent chacune dans sa vue ; une écriture relit le texte
   de la section juste avant de le réécrire (7.3, point 8 pour ce que cela ne couvre pas).

### 7.3 Brouillon, « Enregistrer », écriture dans la vue et installation

1. [T] **Le brouillon de Grist.** Un réglage qu'un widget écrit avec le `setOption` de Grist n'est qu'un **brouillon** tant que la
   personne n'a pas cliqué « Enregistrer » dans Grist ; Grist ne prévient pas le widget de cet enregistrement (mesuré le 09/10).
   D'où le rappel « Enregistrer » du kit : c'est le cas d'une app **seule** (point 9) et, dans GFS, du repli du point 6.
2. [T] Un widget n'écrit jamais un réglage sans geste de la personne : en brouillon, Grist afficherait « Enregistrer » pour rien ;
   écrit dans la vue (point 4), le réglage changerait le document sans qu'elle l'ait voulu. Cela vaut pour GFS et ses clés `gfs.`.
3. [T] **Installer ne télécharge rien** : le code de toutes les apps livrées est déjà dans le site de GFS (sous-modules). Installer
   une app, c'est inscrire son `id` dans la liste du document (7.4) ; activer une extension, l'inscrire à la ligne de l'app ;
   désinstaller, retirer l'inscription. Désinstaller ne supprime aucune donnée (cahier 3.1, point 1) : réinstaller retrouve
   tout. **Le mode d'une bibliothèque** (11/11 ; CDN par défaut, ou copie figée de GFS) se choisit dans la même fenêtre : pour une extension
   qui en a, et, pour une app dont le manifeste déclare `natives` (2.2), **fonction par fonction** (Export PDF, Export Word…), avec un raccourci
   « toutes » qui dit « mélange » quand les fonctions diffèrent. La ligne s'ouvre repliée (le choix de toutes), le détail se déplie à la souris
   et reste déplié après un choix ; la copie figée d'une fonction à qui il manque une bibliothèque du catalogue (ou sa version) est **grisée avec
   sa raison**, jamais cachée (2.6, point 14) ; en lecture seule, tout est grisé. Les mots sont les mêmes partout : « CDN » et « Copie figée ». La ligne de l'éditeur (copie dans l'app, 2.6 point 14) n'est jamais grisée pour une copie manquante et dit que son choix prend effet au prochain démarrage de l'app.
4. [T] **GFS écrit les réglages des apps dans la vue, sans « Enregistrer »** (décision du porteur, 03/11, « GFS l'écrit dans la
   vue » ; construit le même jour, `js/broker/view-options.js`). Quand une app écrit un réglage de sa tranche (`setOption`, `setOptions`,
   `clearOptions`, 7.2), le courtier :
   - **écrit la section.** Il met à jour le texte JSON de la colonne `options` de la section de GFS (`_grist_Views_section`,
     `UpdateRecord`) : seules les clés de `customView.widgetOptions` changent ; l'adresse, l'accès et le reste sont relus juste avant
     et gardés tels quels, et un objet vide redevient `null`, sa forme d'origine. C'est GFS qui écrit, jamais l'app : la colonne
     `options` reste interdite aux apps (3.3), et l'app n'écrit que les clés que son manifeste déclare (7.2). Une écriture qui ne
     change rien n'écrit rien ;
   - **n'affiche rien.** Aucune barre « Enregistrer / Retour », le cadre n'est pas reconstruit, et Grist redit les réglages au widget
     (`onOptions`, 4.3) : l'app les relit comme avant ;
   - **retrouve sa section.** Un widget ne sait ni sa page ni sa section (5.2 ; faits vérifiés, 18). GFS cherche les sections de même
     adresse (origine et chemin, sans la requête, sans `index.html` ni barre finale) et de même table que la sienne ; ses
     **candidates** sont celles dont les réglages enregistrés disent ce que Grist lui dit (`getOptions`, hors marques de recherche).
     Une seule : c'est la sienne. Plusieurs (deux GFS sur la même table dont les vues disent la même chose, par exemple sans
     aucun réglage) : une **marque** aléatoire
     est posée dans chaque candidate, en une seule écriture (clé `gfs.sonde`), et le cadre reconnaît la sienne en relisant ses
     réglages ; une marque d'un autre le fait recommencer après une attente aléatoire, jamais prendre la section d'un autre ; sans
     marque au bout de 1,5 s il renonce ; les marques sont toujours retirées, en relisant les textes avant, sans rien écraser. La
     réponse est gardée pour la vie du cadre. Les marques et les clés de GFS ne sont pas transmises aux apps (4.2, point 3) ;
   - **vérifie.** GFS attend que Grist redise les réglages écrits (3 secondes au plus). Sans cet écho il défait son écriture
     (seulement si le texte est toujours celui qu'il a écrit), écarte cette section et se replie (point 6).
5. [T] **L'app en est prévenue.** Après chaque écriture de ses réglages, GFS lui envoie l'événement `reglages` `{ enregistres }`
   (5.1) : vrai si le réglage est dans la vue, faux s'il est resté un brouillon. Une app qui rappelle « Enregistrer » à la personne
   (Publipostage+) tait son rappel quand `enregistres` est vrai ; une app qui ignore l'événement, ou qui est seule, n'a rien à changer.
   **Et d'avance** (décision du porteur, 10/11, « GFS le dit dès l'ouverture ») : une app qui ne sait rien avant son premier réglage montrait,
   dans GFS, son rappel un instant à chaque premier réglage, et deux phrases qui demandent d'enregistrer la vue tant qu'aucun réglage n'avait
   été écrit. À chaque demande de `contexte` d'une app qui déclare des clés `reglages` (pas en lecture seule), GFS **lit sa section, sans rien
   écrire** (les mêmes sections candidates que pour écrire, point 4) et envoie `reglages` : **vrai** quand une seule section dit ce que Grist
   dit à GFS (ou que la recherche a déjà reconnu la sienne) ; **faux** quand il sait déjà qu'il se repliera (accès pas `full`, aucune section,
   brouillon déjà posé : la raison est dite en console, comme à l'écriture) ; **rien** quand il ne sait pas (plusieurs sections pareilles :
   seule une marque le dirait, et une marque s'écrit). Les droits de structure ne se lisent pas : une annonce vraie se corrige par la première
   écriture que Grist refuse (`enregistres: false`). Une écriture qui part avant la réponse de la lecture la dépasse : l'annonce n'est alors
   pas envoyée. Aucune consigne aux apps : celles qui écoutent `reglages` (Publipostage+) le reprennent comme un événement de plus.
6. [T] **Le repli sur le brouillon.** GFS écrit alors un brouillon, clé par clé (point 1, comme avant), dit `enregistres: false`, et
   avertit une fois par raison dans la console, quand : l'accès de GFS n'est pas `full` ; aucune
   section n'est retrouvée (aucune candidate, ou recherche sans réponse) ; le texte de la section est illisible ; **un brouillon est
   déjà posé dans la section** (écrire dans la vue le cacherait, Grist rendant le brouillon avant le réglage enregistré : GFS le
   rejoint plutôt que de le masquer, et « Enregistrer » ou « Retour » le libère) ; Grist refuse l'écriture (une règle d'accès
   réserve la structure du document) ; l'écho manque. **En lecture seule**, le courtier refuse l'écriture (`GFS_LECTURE_SEULE`) avant tout : ni vue
   ni brouillon, et aucun événement `reglages` (une app qui montre un rappel à l'écriture le garde alors, sans rien d'enregistré).
7. [M] **Mesuré le 03/11** dans un vrai Grist (grist-static 0.1.6, Chromium, 700 × 400, souris et clavier réels) avec Publipostage+ :
   le geste « Utiliser le modèle ouvert pour cette vue » et « Retirer » ne montrent aucune barre ; l'arrivée rouvre la vue sur le modèle
   retenu ; deux GFS sur la même table gardent chacune son modèle, sans marque qui reste ; un brouillon déjà posé reste un brouillon
   et se libère par « Retour » (faits vérifiés, 18). Non mesuré : un vrai serveur et une règle d'accès qui refuse (le repli est couvert
   par les tests, contre un faux port), Firefox, ce que « Annuler » (Ctrl+Z) de Grist fait d'une écriture de la vue.
   **Mesuré le 10/11** (annonce d'ouverture, faits vérifiés 85) : avant l'annonce, la vraie Publipostage+ montrait son rappel au premier
   réglage et les deux phrases demandaient d'enregistrer ; avec elle, `GfsLink.settingsSaved()` est vrai dès l'ouverture, les deux phrases
   n'y demandent rien et le rappel ne paraît à aucun moment.
8. [T] **Ce que cela ne garantit pas.** Une écriture réécrit tout le texte de la section (accès et adresse compris) : un autre
   changement de la même section dans les quelques millisecondes qui suivent la relecture serait perdu. Elle demande le droit de
   modifier la structure du document, sinon c'est le repli du point 6. Et elle ne règle rien pour une app **seule** (point 9).
9. [D] **L'app seule** écrit toujours un brouillon, avec le rappel « Enregistrer » (point 1) : le même geste côté kit (retrouver sa
   section, écrire) viendra plus tard, sur le go du porteur.

### 7.4 Question 9, tranchée le 16/10 : les apps installées se retiennent dans une table du document

Le conseil du cahier était les réglages de la section, avec le rappel « Enregistrer ». Le porteur a choisi une table pour tout
le document, pour que l'installation s'enregistre tout de suite.

1. [T] **Où.** Une ligne réservée de `GFS_Rangement` (6.4) : `Utilisateur` = `@document`, `App` = `gfs`, `Fichier` = `apps`,
   et dans `Valeur` un texte JSON `{ "<id>": { "extensions": [ "…" ], "modes": { "<extension>": "cdn" | "vendorise", "natif:<fonction>": "vendorise" } } }`
   (`modes` est facultatif, le défaut est le CDN : question 11 ; la clé `natif:<fonction>` est celle d'une fonction de bibliothèques natives de l'app,
   2.6 point 14 : elle n'existe que pour la copie figée, le CDN n'est jamais écrit ; une clé que cette version de GFS ne connaît pas est gardée). La ligne n'existe qu'après la première installation.
2. [T] **Immédiat.** Installer, désinstaller, activer une extension, choisir son mode : l'écriture de la ligne suffit, sans
   « Enregistrer ». Le rappel ne vaut plus que pour les réglages d'une app **seule**, ou quand GFS se replie sur le brouillon (7.3,
   points 6 et 9), pas pour ceux de GFS.
3. [T] **Pour tout le document.** Les sections GFS d'un document partagent la liste des apps. GFS la relit au chargement de
   la section et juste avant d'écrire. [D] Un widget ne reçoit pas les changements d'une table qui n'est pas la sienne : une
   autre section ne voit un changement qu'à son prochain chargement. [M]
4. [T] **L'accord de la personne** (6.2, point 1) se demande au premier geste d'installation, puisque la table doit alors
   exister : une fenêtre du widget, jamais `confirm()`, qui dit le nom de la table, qu'elle vaut pour tout le document et que
   Grist ajoute une page pour elle. [D] Si la personne refuse, rien ne s'installe, la case revient et la question se repose au
   geste suivant ; Publipostage+, toujours là dans le prototype, marche sans table.
5. [D] **Sans droit d'écrire** (document en lecture seule, accès du widget insuffisant, règle d'accès de Grist qui refuse
   l'écriture) : les cases sont grisées, avec la raison ; une écriture refusée rend la liste à ce que la table disait en dernier.
6. [T] **Lire ne crée rien.** Au chargement, GFS lit `GFS_Rangement` si elle existe ; sinon la liste est celle par défaut.
7. [T] **L'aller-retour** (cahier 6.2, point 2) : une section sans app de départ, mais dont les réglages portent des clés
   qu'un manifeste déclare, ouvre cette app sans rien écrire, que la table existe ou non. **Construit le 22/10** (`js/broker/arrival.js`),
   sur le choix du porteur, « comme avant GFS » : le modèle de la vue de Publipostage+ (un document, une grille ou une
   présentation) s'ouvre à l'arrivée, comme dans l'app seule. La règle :
   - une clé compte quand elle a une valeur : `null` et le texte vide, par lesquels une app retire un choix (Publipostage+,
     « Retirer » du modèle de la vue : `setWidgetOption(clé, null)`), ne comptent pas ; `0`, `false` et un objet comptent ; **un objet
     qui dit `enabled: false` ne compte pas** (un choix coupé mais gardé : le « modèle selon la ligne » décoché de Publipostage+ garde
     ses règles pour qu'on les retrouve) ; **seules les clés `reglagesArrivee` du manifeste comptent** quand il les déclare (2.5, point 5 ;
     sinon toutes ses clés de `reglages`) : pour Publipostage+, le modèle de la vue et le modèle selon la ligne, pas les droits
     d'accès, la date du dernier export ni les pièces jointes (complété le 12/11, voir plus bas) ;
   - ne comptent que les apps qu'on peut ouvrir ici : installées (rien ne s'installe à l'arrivée) et dont l'accès demandé ne
     dépasse pas celui que Grist a donné à GFS ;
   - une seule app servie par la section : elle s'ouvre **sans consigne** (`ouverture` à `null`, 5.2, point 3 : elle applique
     son propre ordre d'arrivée, pour Publipostage+ la ligne, le modèle de la vue, puis le ★) ; aucune, ou deux (la section a servi
     plusieurs apps tour à tour) : l'explorateur, GFS ne devine pas ;
   - rien n'est écrit : ni réglage, ni table, ni page, ni clé `gfs.` ;
   - la fenêtre « Apps et extensions » du premier lancement ne s'ouvre pas par-dessus une app qui s'ouvre toute seule ; sans app,
     elle s'ouvre comme avant.

   Pas fait : « une seule app installée : elle s'ouvre » (cahier 6.2, point 3) ; sans clé d'une app, l'explorateur, le plus prudent.
   [M] **Mesuré le 22/10** (labo grist-static 0.1.6, Chromium, panneau 700 × 400, à la vraie souris et au vrai clavier ;
   `run-arrivee.mjs`, avec les vraies apps : Publipostage+ à `2d9d4ed`, Automation+ à `f3ab8d6`) : 25 vérifications sur 25 en
   français / clair et en anglais / sombre, 20 sur 20 en lecture seule. Sans réglage, avec `null`, avec un texte vide, avec des
   clés de GFS ou inconnues seules : l'explorateur, comme avant. Le modèle de la vue, un document ou une grille : Publipostage+
   s'ouvre dessus ; une présentation avec l'extension « Diapositives » cochée : la présentation, éteinte : le ★, comme dans
   l'app seule, et la vue garde son choix ; un modèle disparu : le ★ ; une autre clé de l'app (`dateDernierExport`) sans modèle :
   le ★. Rien n'est écrit : les modèles, les réglages enregistrés, les tables, les pages, la table du rangement et les réglages de
   la section sont les mêmes avant et après ; GFS ne dit rien. La fenêtre du premier lancement ne vient pas par-dessus l'app, et
   vient comme avant sans app. « Fichiers » (la barre) ouvre l'explorateur, Échap ramène au même modèle, dans le même cadre.
   Automation+ : le graphe dans la vue et l'app non installée, l'explorateur ; installée, elle s'ouvre ; servies toutes deux avec
   Publipostage+ : l'explorateur. Aucun avertissement du courtier, aucune erreur de script, aucun refus de la politique de
   sécurité (hors le style en ligne que le script d'API de Grist pose chez GFS, accepté : rapport du prototype). En lecture seule,
   l'app s'ouvre aussi ; ses écritures de migration sont refusées par le courtier (`GFS_LECTURE_SEULE`), l'arrivée n'en fait
   aucune. L'essai échoue sur l'ancien contrôleur : l'explorateur s'ouvre, avec la fenêtre du premier lancement.

   **Complété le 04/11 : une app qui garde sa vue dans une table** (choix du porteur, « GFS lit sa table » ; `arrivee` du manifeste,
   2.5, point 4 ; `js/broker/arrival.js`, `js/broker/arrival-table.js`). Automation+ 0.15.0 range son graphe dans la ligne `Workflow` de sa table
   `Automation` et n'écrit plus la clé `workflow` (ses réglages de vue ne servent plus qu'à défaut de table). La règle :
   - **un réglage de la section parle avant la table** : si une app qu'on peut ouvrir ici est servie par un réglage (la règle
     ci-dessus), la table n'est pas lue ; la vue d'un modèle de Publipostage+ reste à Publipostage+, même sur la table de Grist
     dont Automation+ a un graphe ;
   - sans réglage qui désigne une app, GFS lit la table que déclare `arrivee`, pour chaque app qu'on peut ouvrir et qui la
     déclare, par sa propre connexion à Grist (`listTables`, puis `fetchTable` de cette seule table) ; une table absente, vide ou
     illisible ne dit rien (un avertissement pour l'illisible) ; GFS ne crée jamais la table pour la chercher ;
   - la section est celle de l'app quand une ligne porte, dans `colonne`, l'identifiant de la table de la section (comparé sans la
     casse) et, dans chaque colonne de `lignes`, la valeur exacte demandée (`Type` = `Workflow` : une ligne `Log` ou `Lock` ne
     désigne rien) ; une seule app reconnue s'ouvre, sans consigne ; deux, GFS ne devine pas : l'explorateur ;
   - la table de la section est celle du dernier message de table de Grist (`GristState.whenTable`, 1,5 s au plus ; une section sans
     table n'a pas de message : l'explorateur) ; rien n'est écrit ; une valeur lue n'est comparée qu'à un texte, jamais lue comme
     du code ni comme une adresse.
   [M] **Mesuré le 04/11** (labo grist-static 0.1.6, Chromium, 700 × 400, à la vraie souris ; `run-arrivee.mjs`, partie 6, avec la
   vraie Automation+ 0.15.0 à `597fe02` et la vraie Publipostage+ à `6a22dee` ; français / clair et anglais / sombre, 36 vérifications
   sur 36 chacune) : sans la table, l'explorateur et aucune table créée ; l'app, à la souris, demande l'accord, crée `Automation` et
   range le graphe dans une ligne `Workflow` (`Table` = `Clients`) **sans écrire la clé `workflow`** (les réglages de la section
   restent vides) ; le cadre de GFS rechargé s'ouvre sur Automation+ (explorateur fermé, barre là) ; l'arrivée n'écrit ni table, ni
   réglage de la vue, ni rangement (le moteur ne reçoit que la ligne-sonde d'identité de GFS, 6.4 point 6, comme à chaque
   démarrage) ; le modèle de la vue de Publipostage+ ajouté, c'est Publipostage+ qui s'ouvre ; la ligne passée à une autre table, ou
   à `Log` : l'explorateur ; rétablie : Automation+. Coût : GFS se déclare prêt 229 à 310 ms après le chargement de son cadre, avec
   ou sans la lecture de la table (la table n'a qu'une ligne : le journal n'est pas élagué par l'app, la lecture grandira avec lui,
   11 à 14 ms pour 1 000 lignes mesurés le 21/10). Pas mesuré : Firefox (aucune interface de plus ; la comparaison est la même),
   une table `Automation` de plusieurs milliers de lignes.

   **Complété le 12/11 : seulement un modèle choisi** (choix du porteur, « Seulement si un modèle est choisi » ; `reglagesArrivee` du
   manifeste, 2.5, point 5). Une vue dont le seul réglage de Publipostage+ était sa date du dernier export, ses droits d'accès ou ses
   pièces jointes arrivait sur la page blanche de l'app (sans modèle ni ★) : rien ne disait quoi ouvrir. Désormais seuls
   `modeleDeLaVue` et `modeleSelonLigne` désignent Publipostage+ ; un objet qui dit `enabled: false` (le modèle selon la ligne décoché, ses
   règles gardées) ne compte pas. Conséquence pour la table : sans modèle, la table d'Automation+ est lue (un réglage de droits ou de date
   ne parle plus avant elle). Rien n'est écrit, rien ne change pour une app qui ne déclare pas `reglagesArrivee` (Automation+ : `workflow`).
   [M] **Mesuré le 12/11** (`run-arrivee.mjs`, labo grist-static 0.1.6, Chromium, 700 × 400 à la vraie souris, vraie Publipostage+ à `de63f27`
   et vraie Automation+ à `aaad9bf` ; **français / clair et anglais / sombre : 41 vérifications sur 42 chacune**, la 42e est un avertissement
   de GFS (« un brouillon est déjà posé ») que le labo produit aussi sur le code d'avant : voir faits vérifiés, 103) : la date du dernier
   export seule, les droits d'accès et les pièces jointes seuls, puis le modèle selon la ligne décoché : l'explorateur, sans app ni barre ;
   le modèle selon la ligne coché : Publipostage+ s'ouvre, sur son ordre habituel (le ★) ; le modèle de la vue avec les droits et la date :
   Publipostage+ s'ouvre sur le modèle ; le graphe d'Automation+ avec seulement la date et les droits de Publipostage+ : Automation+ s'ouvre
   (une seule app servie) ; la date et les droits ne parlent pas avant la table : Automation+ s'ouvre par sa ligne `Workflow`. **Sur l'ancien code,
   cinq de ces vérifications échouent** (la vue s'ouvre sur Publipostage+, ou l'explorateur quand Automation+ était aussi servie).
8. [D] **L'app de départ** (`gfs.depart`) reste un réglage de la section, écrit seulement sur un geste de la personne ; personne
   ne l'écrit encore. Quand GFS l'écrira, ce sera comme les réglages des apps (7.3, point 4), sans « Enregistrer ».
9. [D] **L'ancienne clé `gfs.apps`** du prototype V0.2 n'est plus ni lue ni écrite ; une section qui la porte n'est pas modifiée.
10. [T] **Mesuré le 16/10** dans un vrai Grist (labo grist-static 0.1.6, Chromium, panneau 700 × 400, V0.3 du prototype ;
    `run-modules.mjs` et `run-reconstruit.mjs`). Lire ne crée rien : sans geste, ni table ni page de plus. Le premier geste
    d'installation pose la question (le nom de la table, qu'elle vaut pour tout le document, qu'une page s'ajoute) ; Échap
    ou « Annuler » la refusent (un clic hors de la fenêtre ne la ferme pas) : la case revient, aucune table ni page n'est créée, la personne en est
    avertie, et la question se repose au geste suivant. Accord donné : `AddTable` rend `{ id, table_id, columns, views }` (GFS
    relit l'identifiant dans `table_id`), la table a ses sept colonnes, **Grist ajoute une page pour elle**, et la ligne
    réservée est écrite par `AddRecord`. Les gestes suivants ne posent plus de question et écrivent par `UpdateRecord` après une
    relecture de la ligne. Le cadre de GFS rechargé retrouve les apps installées, n'ouvre pas la fenêtre tout seul et ne récrit
    rien ; reconstruit avec la section, il retrouve la table. Un document en lecture seule, ou un accès du widget inférieur à
    `full`, grise les cases avec la raison (`run-modules.mjs` avec `LAB_READONLY=1`, `run-acces-none.mjs`). Une table
    `GFS_Rangement` plus ancienne, sans la colonne `Valeur` (`run-rangement.mjs`) : aucune question, `AddColumn` ajoute la
    colonne avant l'écriture, la ligne d'un autre auteur n'est pas touchée, aucune page de plus ; une app et un champ que cette
    version ne connaît pas restent dans `Valeur` après un geste (6.5, point 4) ; ce qu'une autre section a écrit entre deux
    gestes n'est pas défait, la ligne étant relue avant chaque écriture.
    [M] Non mesuré : une écriture que refuse une règle d'accès de Grist (le labo n'en pose pas) ; le test unitaire la couvre
    contre un port qui refuse, pas contre Grist.

---

## 8. Ce que le contrat demande à chaque app

Relevé du 14/10, pour que le projet de chaque app relise ce qui le touche (cahier 11) ; le détail est dans le guide des apps.

| App | À changer ou à déclarer |
|---|---|
| Publipostage+ | Déclarer les sept lectures de `_grist_*` et ses deux écritures (`visibleCol` de `_grist_Tables_column` ; `indentation`, `pagePos` et `options` de `_grist_Pages`), le jeton en lecture seule, les formules ; lire l'adresse du widget (`isOwnWidget`), l'instance et le document dans le contexte (`fixBaseUrl`, `documentKey`) ; ranger ses clés `pp_*` dans le stockage du kit ; garde `source` avant le script d'API ; garde « type inconnu » (guide 2.2) ; graphique en extension, sans Plotly dans sa liste ni son import map (sa CSP garde l'adresse du CDN, 2.6 point 4), avec `bibliotheques` dans l'entrée de l'extension (2.6) |
| Form+ | Cesser d'écrire `_grist_Views_section.options` (marqueur `formplusDuplicate`, réglages : `poc/js/grist-meta.js` lignes 191, 270, 290) : une table `FormPlus_…` ; déclarer `structure` (`CreateViewSection`), la lecture de cinq tables internes et les écritures qu'il fait : `shareOptions` de `_grist_Views_section`, `parentId`, `colRef` et `widgetOptions` de `_grist_Views_section_field` (avec `retire`, pour les champs que Grist ajoute tout seuls), `visibleCol` de `_grist_Tables_column` ; ne plus lire `_grist_Shares` (`findExistingShareKey` : la clé se colle) ; prendre la page et l'instance dans le contexte ; ses clés de réglages passent d'un `setOptions` de tout l'objet à une tranche déclarée |
| Automation+ | Clé `workflow` déclarée en attendant que le graphe passe dans une table `Automation_…` ; lit et écrit des tables de la personne (`*`) ; section à part dans GFS (cahier, question 4) |
| Grist-BI | Déclarer la lecture de `_grist_Tables` et `_grist_Tables_column` (et, depuis le 18/11, de `_grist_DocInfo` : la langue et la devise du document, lecture seule, faits vérifiés 124) ; préfixe `BI_` (`BI_Dashboard_Config`, `BI_StressTest`, `BI_Dashboard_Comments`) ; ses `RenameTable` visent des tables qu'il possède déjà, ou que `ecrit` couvre |

Depuis le 22/10, chaque app déclare aussi la classe de ses tables (`classes`, 11.2) et suit 11.6, au lot de l'étape 5 et après
les mesures de 11.8 ; la ligne de chaque app est en 11.6, point 8.

---

## 9. À mesurer au prototype (étape 2)

Dans un vrai Grist (labo `outils/labo-grist-reel/`), avec Publipostage+ et Automation+ non modifiés. Les dix points du cahier
(section 9) restent ; ce document en précise ou ajoute. Résultats du 14/10 : `prototype/rapport.md` ; ils entrent dans ce
document en petits commits, les points 8 (cadre qui navigue, politique imposable) et 11 (bibliothèque d'extension) d'abord :

1. **Rejeu à la reprise** (4.2) : une app qui démarre après GFS apprend sa table et ses réglages (`getTable`, `onRecords`,
   `onOptions`, `themeInitialized`).
2. **`configure` absorbé** (4.3) : `grist.ready()` de l'app ne change rien à l'accès de la section ; `hasCustomOptions` de GFS
   reste vrai.
3. **Impression** (4.3) : remplacer le `print` du script d'API de GFS par un relais vers l'app active.
4. **Ordre des écouteurs** (1.2) : le mesurer aussi dans Firefox et WebKit.
5. **Jeton depuis un sous-cadre opaque** (cahier 9, point 6) par le courtier : `getAccessToken` relayé, téléchargement d'une pièce
   jointe par l'adresse rendue.
6. **Noms normalisés** (3.3, point 4) : `AddTable` d'un nom normalisé vers `GFS_`, contrôle de l'identifiant rendu, retrait
   de la table créée ; relecture de `_grist_Tables` après `RenameTable`.
7. **Liste des verbes, tables internes interdites et `ApplyUAOptions`** (3.3) contre l'instance visée
   (`grist.numerique.gouv.fr`) : le code lu est celui de la branche principale.
8. **Cadre qui navigue** (1.4, point 3) et politique imposable au sous-cadre (3.7, point 4).
9. **Coût de la lecture des tables de fichiers** (2.4) dans un document lourd.
10. **Cadre reconstruit** (3.1, point 6) : GFS repart, l'app aussi, sans perte, comme seule.
11. **Bibliothèque d'extension** (2.6, 5.2) : Plotly reçu de GFS par adresse et empreinte dans un sous-cadre isolé, en CDN comme
    en vendorisé ; la CSP du sous-cadre qui l'autorise sans que le dépôt de l'app le nomme (GitHub Pages n'impose aucun en-tête
    à un sous-cadre, 3.7 point 4) ; le graphique qui tourne avec cette bibliothèque (`Plotly.toImage`). **Mesuré le 14/10** :
    en CDN la CSP de l'app doit nommer l'adresse du catalogue, la copie de GFS passe sans rien nommer (2.6 point 4, 5.2 point 5).
12. **Table du document** (6.4, 7.4) : création de `GFS_Rangement` avec l'accord de la personne, écriture et relecture de la ligne
    `apps`, refus de l'accord, écriture refusée par Grist. **Mesuré le 16/10** avec la V0.3 du prototype (7.4 point 10), sauf
    l'écriture refusée par une règle d'accès de Grist.
13. **La table d'un direct** (5.5) : prévenance, relais et relecture d'une table qui n'est pas celle de la section. **Mesuré le
    16/10** dans le labo, sans réseau (5.5, point 2) ; à refaire sur un Grist en ligne (5.5, point 6).
14. **Un fichier assemblé en cadre isolé** (2.6, points 8 à 11 ; 5.2) : chargé par empreinte, rangé sous `GfsPaquets`, deux
    éditeurs de l'app synchronisés. **Mesuré le 16/10** hors Grist, dans un cadre isolé (faits vérifiés, 9) ; à refaire avec le
    vrai fichier de GFS, dans un sous-cadre de GFS du labo, quand l'outil l'aura construit.

## 10. Laissé aux étapes suivantes

- **Étape 3 (kit)** : où vit la table-sonde de l'identité quand le kit la partage (dans GFS, l'adresse vient de GFS : 5.2, point 9 ;
  reste l'app seule) ; liste des icônes (`icone`) ; le texte commun
  du grisé et la fenêtre d'installation.
- **Étape 5 (apps)** : où vivent les instantanés `pp_schema_…` (le quota de 1 Mo de 5.3 est fixé) ; le contenu de chaque `gfs.json` ; la sortie de `_grist_*` pour
  Form+ ; les classes de tables et les colonnes de l'étiquette (11.2, 11.6), après les mesures de 11.8.
- **Étape 6 (GFS v0)** : le rangement propre à une app dans l'explorateur ; « Fermer quand même » ; « Recharger » ; la
  fenêtre d'installation qui montre `pourquoi` (celui d'`identite` compris, 3.4, point 6) ; le panneau « Permissions » en lecture, le pied honnête et `contexte.role`
  (11.4, point 7 ; 5.2, point 8) : **codés et mesurés dans un vrai Grist le 04/11** (faits vérifiés, 40).
- **Étape 7 (extensions et nouvelles apps)** : poser et retirer un niveau de règles, les espaces et leurs responsables, le
  contrôle d'ensemble des règles (11.5, 11.7) ; le déroulement d'« insérer » (deux sous-cadres), la taille du rendu ; le
  mappage de colonnes pour une app qui en demanderait ; qui fait suivre un renommage de colonne aux modèles d'un type
  d'extension (le socle ne réécrit jamais un type inconnu, guide 2.2 ; relire le schéma ne montre pas le renommage, dont les
  anciens noms ne sont que dans l'instantané de l'app, `pp_schema_…`), à fixer avec la première extension de modèle.
- **Une fois GFS v0 publié** : le numéro de contrat passe à 1, et le tableau des changements du contrat s'ouvre dans ce document.

---

## 11. Les permissions des personnes (version 0 du 22/10)

Les sections 2 et 3 règlent ce qu'une **app** peut faire par le courtier. Celle-ci règle ce qu'une **personne** peut faire du
document : qui lit quoi, qui écrit quoi, qui administre un espace. Elle est écrite sur le go du porteur du 22/10, après ses
réponses du 21/10 (deux zones, un responsable d'espace). Rien n'est codé : GFS v0 (étape 6) lit les règles et les montre,
l'étape 7 les pose. L'étude, avec ses mesures, est le document « Permissions de Grist Factory : la stratégie » (fichiers du
projet) ; les preuves, avec le fichier et la ligne du code de Grist, sont dans `faits-verifies.md`, section 10.

Cette section est en **version 0** : elle ne devient définitive qu'après les dix mesures sur le Grist du porteur (11.8), qui
peuvent changer une règle de 11.4. Une carte reste ouverte, celle de la structure du document (11.7, point 1) : rien ici n'en
dépend, sauf un mot du pied de GFS. Les liens publics et les formulaires publiés, que les règles de GFS n'atteignent pas, ont
leur sous-section : 11.9.

### 11.1 Les principes

1. [T] **Deux frontières, une seule arrête une personne.** Une personne passe par les règles d'accès de Grist. Le code d'une app
   passe d'abord par le courtier (section 3), puis par les mêmes règles, avec les droits de la personne qui l'a ouverte. Seule
   la première arrête une personne, et seul Grist la tient : un verrou d'interface n'est jamais une protection (le porteur,
   21/10). Le droit réel est le plus petit des deux : un lecteur nommé responsable d'espace lit son espace et n'écrit rien (« Only
   owners or editors can modify documents », mesuré).
2. [T] **Deux zones** (le porteur, 21/10). *Les tables de données* (ce que la personne a créé ou importé, le travail courant des
   apps compris) restent à Grist : GFS n'y pose aucune règle, n'y guide rien, n'y montre rien. *Les tables de GFS et des apps*
   (rangement, contenus réservés et leurs versions, espaces, workflows, journaux) sont encadrées par des règles qu'un propriétaire
   pose, sur ces tables seulement. Une table que son app ne déclare pas (11.2) est du travail courant : zone de données.
   **Une exception, voulue par le porteur (26/11, « Oui, sur demande, avec aperçu »)** : la table des personnes d'un annuaire (11.10), seulement sur la demande d'un propriétaire, après un aperçu des règles.
3. [T] **Une seule source par fait.** GFS ne recopie jamais ce que Grist sait : il n'y a pas de table des personnes avec leur
   rôle. Le rôle sur le document vient de la base d'accueil de Grist ; les règles, de `_grist_ACLRules` et `_grist_ACLResources` ;
   l'étiquette d'un contenu, de colonnes de sa table (11.2) ; les espaces, d'une table de GFS (11.3). L'identité d'une personne
   n'est rangée nulle part : Grist la calcule à chaque demande (faits vérifiés, 10.1).
4. [T] **Trois niveaux de règles sur les tables de GFS et des apps**, qu'un propriétaire pose en un clic et retire en un clic :
   *Ouvert* (aucune règle), *Partagé* (chacun garde ses affaires : le rangement et les tables de classe `personnel`), *Encadré*
   (en plus : contenus réservés, espaces et workflows selon les rôles). Le niveau posé se lit dans les règles elles-mêmes, par
   leur note (« GFS : Encadré »), non dans une table à part : il ne peut pas se désynchroniser. **La structure fermée n'est pas
   un niveau** : c'est la case « Droits d'édition de la structure » de Grist, qui vaut pour tout le document (11.7).
5. [T] **Rien n'est posé sans le geste d'un propriétaire**, ni à l'ouverture d'un document ni par une app. GFS ne retire que ses
   propres règles, reconnues à leur note ; la règle d'un autre auteur ne part que par une case « Retirer » cochée.
6. [T] **La règle des propriétaires passe toujours en premier**, sans option : un propriétaire est soumis aux règles comme les
   autres, et sans elle il s'enferme dehors (mesuré).
7. [T] **L'adresse e-mail est la clé de toute personne**, comparée en minuscules des deux côtés (11.4, point 1). Limite : une
   personne qui change d'adresse perd ses affaires, ses contenus d'auteur et ses espaces tant qu'un propriétaire n'a pas mis les
   listes à jour.
8. [T] **Ce qu'aucune règle ne garantit.** Qui peut utiliser un contenu peut le lire, le copier et le capturer : « utiliser sans
   voir » n'existe pas dans un widget (comme 3.7 pour les apps). Un propriétaire hérité de l'espace de travail de Grist voit
   tout. Un contenu réservé n'est *secret* que si la structure est fermée ; sinon il est *discret* : une ligne cachée n'arrive pas
   chez la personne, mais un éditeur qui pose une colonne-formule la lit encore (mesuré, 10.2). Un lien public échappe à toutes les règles (11.9).

### 11.2 Les classes de tables : `classes` dans `gfs.json`

> **Remplacé le 03/12 (11.19)** : ces classes sont celles du 22/10, écrites avant le partage de fichiers ; aucun manifeste ne les déclare et aucun code ne les lit. Ce qui en reste vivant, une table qui suit un fichier (`derivee`), est la déclaration `partage.liees` de 2.4. Les autres classes ne se codent pas telles quelles : le partage de fichiers (11.7, point 13) et le verrou de l'annuaire (11.10) couvrent ce qu'elles voulaient dire.

Un champ facultatif du manifeste (2.2) : en ajouter un ne change pas le numéro de contrat. Il dit à GFS de quoi est faite
chaque table de l'app, pour que les règles des personnes (11.4) la couvrent. **Il ne donne aucun droit à l'app** : ce que l'app
peut lire et écrire reste `permissions` (section 3), et le courtier ne lit pas `classes`.

| Classe | Une table qui… | Champs de l'entrée | Règles posées |
|---|---|---|---|
| `travail` | contient le travail courant de l'app (courriers produits, réponses d'un formulaire) ; **c'est la classe de toute table non déclarée** | aucun | aucune, jamais |
| `personnel` | a une ligne par personne (préférences, dossiers, favoris) | `personne` : la colonne qui porte l'adresse | Partagé |
| `reserve` | contient des contenus dont une étiquette dit qui peut les voir | `etiquette` : les colonnes `visibilite`, `personnes`, `auteur`, `espace` | Encadré |
| `derivee` | dépend d'une table `reserve` et en suit l'étiquette (versions, commentaires, écriture en direct) | `de` : la table `reserve` ; `lien` : sa colonne de référence vers elle | Encadré |
| `proprietaires` | ne s'écrit que par les propriétaires, tout le monde la lit (workflows) | `lignes` : `{ colonne, valeur }`, facultatif (sans lui, toute la table) | Encadré |

Toute entrée sauf `travail` peut porter `secrets` : la liste des colonnes qu'un non-propriétaire ne lit ni ne modifie (11.6,
point 7). Les noms de colonnes sont ceux de l'app ; leurs rôles sont ceux du contrat.

```json
{
  "classes": {
    "Publipostage_Modeles": {
      "classe": "reserve",
      "etiquette": { "visibilite": "Visibilite", "personnes": "Personnes", "auteur": "Auteur", "espace": "Espace" },
      "secrets": ["MotDePassePdf"]
    },
    "Publipostage_PreferencesModeles": { "classe": "personnel", "personne": "Utilisateur" },
    "Automation": { "classe": "proprietaires", "lignes": { "colonne": "Type", "valeur": "Workflow" } }
  }
}
```

1. [D] **Forme d'exemple, noms à fixer au lot de l'étape 5** : aucune app ne l'écrit avant les mesures de 11.8, ni n'ajoute une
   colonne avant la consigne qui la nomme (11.6, point 6).
2. [T] Une app ne classe que les tables de son préfixe (2.3) : jamais une table d'une autre app, jamais une table de la personne
   (la zone de données n'est pas à l'app).
3. [D] Les valeurs de `visibilite` : `tous`, `espace` (les membres de l'espace que dit `espace`), `nommees` (les adresses de
   `personnes`) ; toute autre valeur, vide comprise, veut dire *privé* : l'auteur, le responsable de l'espace s'il y en a un, et
   les propriétaires. Les contenus d'avant l'activation reçoivent `tous` : rien ne disparaît par surprise, le propriétaire réserve
   ensuite un contenu à la fois. (Le document de stratégie dit « propriétaires seulement » : l'auteur garde la lecture de son
   propre contenu, 11.4, règle 4.) Une ligne à `personne` vide, dans une table `personnel`, n'est lue que par les propriétaires.
4. [D] `auteur` est rempli à la création avec l'adresse de la personne, par une formule déclenchée `user.Email` ou par l'app avec
   l'adresse que la sonde de l'identité lui a donnée. La règle de création refuse tout autre auteur que la personne, sauf pour le
   responsable de l'espace, dans son espace (mesuré). La sonde d'une app (`Publipostage_UserProbe`) reste de classe `travail` :
   aucune règle ne la touche.
5. [D] `espace` porte la **clé** de l'espace (`Cle` de `GFS_Espaces`, 11.3), non son nom : renommer un espace ne réécrit alors
   aucune table d'app (6.3, point 2). **Les colonnes d'aide sont à GFS**, pas à l'app : des colonnes à formule nommées
   `GFS_Resp`, `GFS_Memb` et `GFS_PersonnesL` sur une table `reserve`, et `GFS_Visibilite`, `GFS_PersonnesL`, `GFS_Resp` et
   `GFS_Memb` sur une table `derivee` (formules en 11.4, point 4). Elles ne se créent qu'une fois `GFS_Espaces` née, et GFS les
   crée avec l'accord du propriétaire, quand il pose Encadré (11.5, point 4) ; l'exception à 6.3, point 2 est proposée, non
   tranchée (11.7, point 6).

### 11.3 Les espaces et le responsable d'espace

Le porteur veut, entre le propriétaire et l'éditeur, un statut comme celui d'animateur de Résana : une personne qui n'a pas les
grosses fonctions et administre un espace (21/10). Grist n'a que trois rôles : ce statut se construit avec des règles de lignes,
donc c'est Grist qui l'impose, jamais l'interface.

1. [T] **Un espace** est un dossier partagé de l'explorateur : une clé, un nom, un ou plusieurs responsables, des membres. Un
   contenu est dans un espace ou dans aucun ; une personne peut être dans plusieurs espaces. Les espaces remplacent les équipes
   de la première étude, dont la table devenait un privilège qu'un éditeur utilisait pour s'y ajouter (mesuré).
2. [T] **Jusqu'où va le responsable** (le porteur, 21/10 : « Membres et contenu de son espace ») :

   | Il peut… | Propriétaire | Responsable d'espace | Membre | Autre éditeur |
   |---|---|---|---|---|
   | Voir ce que l'espace réserve à ses membres | oui | oui | oui | non |
   | Créer un contenu dans l'espace | oui | oui | oui, à son nom | non |
   | Modifier ou supprimer le contenu d'un autre membre | oui | oui | non | non |
   | Ajouter ou retirer des membres de l'espace | oui | oui | non | non |
   | Sortir un contenu vers un espace qui n'est pas le sien | oui | non | non | non |
   | Créer, renommer ou supprimer un espace, nommer un responsable | oui | non | non | non |
   | Installer une app, poser ou retirer des règles, écrire un workflow, fermer la structure | oui | non | non | non |

3. [D] **`GFS_Espaces`**, une table de GFS (le préfixe `GFS_` est à lui, 2.3), créée avec l'accord d'un propriétaire (6.2),
   au plus tard quand il pose Encadré, même sans espace. Colonnes : `Cle` (texte court, jamais changé), `Nom`, `Responsables` et
   `Membres` (des listes d'adresses, tapées comme on veut), `RespL` et `MembL` (formules : les mêmes adresses, nettoyées et en
   minuscules). Une seule table pour tous les espaces, séparée du rangement (11.7, point 5).
4. [T] **Seuls les propriétaires écrivent `Responsables`** : c'est le privilège du système, une personne qui s'y ajouterait
   deviendrait responsable. Un responsable écrit `Membres` de son espace, rien d'autre.
5. [T] **Qui voit quoi est une donnée, pas une règle.** Aucune règle ne nomme une personne ou un espace : elles lisent les
   colonnes d'aide, qui suivent `GFS_Espaces`. Ajouter ou retirer un membre, nommer un responsable, changer la visibilité d'un
   contenu, le déplacer, en créer un ne recharge aucune page ; la personne concernée voit les contenus apparaître ou disparaître
   en direct (mesuré, 10.6). **`GFS_Espaces` n'est jamais déclarée « attribut de personne »** : c'est la seule façon de la
   brancher qui recharge la page de la personne dont la ligne change, et elle ne lui montre pas un nouvel accès avant son prochain
   chargement.
6. [T] Un responsable ou un membre qui n'a pas ou plus accès au document : rien, Grist l'arrête avant les règles. Un responsable
   retiré de la liste perd ses pouvoirs à son action suivante et reste membre s'il y est encore (mesuré).
7. [D] L'écran « Espaces » est dans l'explorateur de GFS (étape 7) : un propriétaire crée un espace et nomme ses responsables ;
   un responsable ajoute et retire les membres du sien. Les boutons qu'une personne ne peut pas utiliser sont grisés avec la
   raison, jamais masqués.

### 11.4 Les règles, niveau par niveau

Les règles de GFS sont celles du labo (faits vérifiés, 10.4 à 10.8). « Reste » est la règle sans condition ; Grist exige qu'elle
soit la dernière de sa ressource. Les droits s'écrivent comme Grist les range (`+CRUD`, `-R`, `-S`…). Dans les tableaux,
`<visibilite>`, `<auteur>`, `<espace>` et `<personnes>` sont les colonnes que le manifeste nomme sous `etiquette` ; les colonnes
`GFS_…` sont celles de 11.2, point 5.

1. [T] **Écrire une règle.** (a) Toute règle qui compare une adresse commence par `user.Email and …`, qui écarte une adresse
   absente. (b) L'adresse se compare en minuscules des deux côtés : `user.Email.lower()` contre une colonne d'aide en minuscules ;
   `lower()` et `upper()` sont les deux seuls appels de méthode que Grist accepte dans une condition. Pourquoi : `user.Email` est
   l'adresse affichée quand la demande vient de l'interface et l'adresse en minuscules quand elle vient de l'API, et une liste
   tapée « Editor1@Example.COM » ôte tout à son responsable (mesuré, 10.5). (c) **Une règle qui donne la lecture ne cite que
   `rec`** ; seules les règles de création, de modification et de suppression citent `newRec` (sans quoi Grist n'envoie pas à la
   personne la ligne qu'elle vient de créer : « Unexpected row removal », mesuré, 10.7). Pour une création ou une suppression,
   `rec` et `newRec` sont la même ligne, donc une règle qui ne cite que `rec` y suffit. (d) Aucune règle ne nomme une personne ou
   un espace (11.3, point 5). (e) Aucune règle sur une table de données (11.1, point 2), **sauf le verrou de la table des personnes d'un annuaire (11.10)** ; aucun « attribut de personne », verrou compris.
2. [T] **Partagé** : le rangement de GFS (`GFS_Rangement`, 6.4) et toute table `personnel` (alors sans les règles 2 et 5, et avec
   la colonne `personne` à la place de `Utilisateur`).

   | # | Condition | Droits |
   |---|---|---|
   | 1 | `user.Access in [OWNER]` | `+CRUD` |
   | 2 | `rec.Utilisateur == "@document"` | `+R` |
   | 3 | `user.Email and rec.Utilisateur and rec.Utilisateur.lower() == user.Email.lower()` | `+R` |
   | 4 | `user.Email and rec.Utilisateur and rec.Utilisateur.lower() == user.Email.lower() and newRec.Utilisateur.lower() == user.Email.lower()` | `+CUD` |
   | 5 | `rec.Utilisateur == "@sonde" and user.Email and rec.Adresse and rec.Adresse.lower() == user.Email.lower()` | `+CRD` |
   | 6 | reste | `-CRUD` |

   La règle 5 est celle de **la ligne-sonde** (6.4, point 9). Sans elle, la sonde est refusée à tout éditeur : il ne connaît plus
   son adresse et n'écrit plus aucune ligne de rangement. Avec une règle plus large, l'adresse de la personne partirait en direct
   chez les autres, ou une ligne forgée au nom d'un autre serait acceptée. Avec celle-ci, l'adresse reste chez son propriétaire,
   une ligne forgée est refusée et personne ne retire la ligne d'un autre. [M] Mesuré le 22/10 (faits vérifiés, 10.8). Une
   personne dont l'adresse n'est pas résolue n'a pas de rangement sous Partagé ni Encadré (les lignes à `Utilisateur` vide
   restent, mais seuls les propriétaires les voient) : l'explorateur le dit, l'app continue sans.
3. [T] **Encadré** : tout Partagé, plus ce qui suit.

   *Une table `reserve`* :

   | # | Condition | Droits |
   |---|---|---|
   | 1 | `user.Access in [OWNER]` | `+CRUD` |
   | 2 | `user.Email and user.Email.lower() in rec.GFS_Resp` | `+R` |
   | 3 | `user.Email and user.Email.lower() in rec.GFS_Resp and user.Email.lower() in newRec.GFS_Resp` | `+CUD` |
   | 4 | `user.Email and rec.<auteur> and rec.<auteur>.lower() == user.Email.lower() and (not rec.<espace> or user.Email.lower() in rec.GFS_Memb or user.Email.lower() in rec.GFS_Resp)` | `+R` |
   | 5 | `user.Email and rec.<auteur> and rec.<auteur>.lower() == user.Email.lower() and newRec.<auteur>.lower() == user.Email.lower() and (not newRec.<espace> or user.Email.lower() in newRec.GFS_Memb or user.Email.lower() in newRec.GFS_Resp)` | `+CUD` |
   | 6 | `rec.<visibilite> == "tous"` | `+R` |
   | 7 | `user.Email and rec.<visibilite> == "espace" and user.Email.lower() in rec.GFS_Memb` | `+R` |
   | 8 | `user.Email and rec.<visibilite> == "nommees" and rec.GFS_PersonnesL and user.Email.lower() in rec.GFS_PersonnesL` | `+R` |
   | 9 | reste | `-CRUD` |

   Chaque colonne de `secrets`, sur sa propre ressource : `user.Access != OWNER` → `-RU`.

   *Une table `derivee`* : les règles 1 à 3 et 6 à 9 ci-dessus, sur ses colonnes d'aide (`GFS_Visibilite` à la place de
   `<visibilite>`, `GFS_PersonnesL`, `GFS_Resp`, `GFS_Memb`) ; les droits d'écriture propres à l'app s'ajoutent avant le reste
   (11.7, point 3).

   *Une table `proprietaires`* : `user.Access in [OWNER]` → `+CRUD`, puis `rec.Type == "Workflow" or newRec.Type == "Workflow"`
   (la condition de `lignes` ; la règle « reste » sans `lignes`) → `-CUD`. Pas de règle de fin : tous lisent, et le reste de la
   table (le journal, le verrou d'exécution) reste ouvert à tous (mesuré avec Automation+).

   *`GFS_Espaces`* : sur la colonne `Membres`, `user.Email and user.Email.lower() in rec.RespL` → `+U` ; sur la table, `user.Access
   in [OWNER]` → `+CRUD`, `user.Email and (user.Email.lower() in rec.RespL or user.Email.lower() in rec.MembL)` → `+R`, reste → `-CRUD`.
   Les règles d'une colonne passent avant celles de sa table, puis la règle par défaut du document (lu, 10.4).
4. [T] **Les colonnes d'aide** (formules mesurées). `GFS_Espaces` : `RespL` vaut `tuple(str(x).strip().lower() for x in
   ($Responsables or ()))`, et `MembL` de même pour `Membres`. Une table `reserve` : `GFS_Resp` vaut `tuple(GFS_Espaces.lookupOne(Cle=
   $<espace>).RespL or ())`, `GFS_Memb` de même avec `MembL`, `GFS_PersonnesL` vaut `tuple(str(x).strip().lower() for x in
   ($<personnes> or ()))`. Une table `derivee` : `GFS_Visibilite` vaut `$<lien>.<visibilite>` du contenu, et `GFS_PersonnesL`,
   `GFS_Resp`, `GFS_Memb` recopient ceux du contenu (`$<lien>.GFS_Resp`…). Les listes que les gens tapent restent telles quelles ;
   les règles ne comparent que ces copies. [M] **Mesuré le 22/10** avec ces noms : mêmes résultats que le jeu d'essai sans préfixe
   (faits vérifiés, 10.5), pour une table `reserve` ; la table `derivee` a été mesurée avant les espaces, avec des colonnes qui
   copient le contenu.
5. [T] **Structure fermée** (la case de Grist, pas un niveau) : une seule règle, sur la ressource « toutes les tables » (`*` / `*`, celle que l'interface de Grist écrit ; **mesuré le 06/11 sur
   Grist 1.7.19** : la ressource vide que Grist crée avec un document neuf n'est qu'un reste, une règle posée dessus ne ferme rien) :
   `user.Access != OWNER` → `-S`. Posée sur une table ou une colonne, Grist l'écarte sans erreur. Un éditeur ne peut alors plus
   ajouter ni supprimer une table, une colonne ou une page, ni changer l'adresse d'un widget, ni poser une formule, ni enregistrer
   un réglage partagé de la vue ; ses lignes restent écrivables et les responsables d'espace continuent d'administrer leur espace
   (mesuré, 10.2). GFS ne la pose pas de lui-même (11.7, point 1).
6. [T] **Ce qu'un éditeur peut**, tel que Grist l'applique (mesuré ou lu : faits vérifiés, 10.2 et 10.3) :

   | Un éditeur peut… | Ouvert | Partagé | Encadré | Encadré, structure fermée |
   |---|---|---|---|---|
   | Saisir et modifier ses données (zone de données : Grist seul) | oui | oui | oui | oui |
   | Lire ou changer le rangement d'une autre personne, changer la liste des apps | oui | non | non | non |
   | Lire un contenu que son étiquette réserve | oui | oui | non, sauf par une formule | non |
   | Changer l'adresse d'un widget, supprimer une table ou une section, enregistrer un réglage partagé de la vue | oui | oui | oui | non |
   | Ajouter une page, une table ou une colonne, poser une formule qui lit tout, faire un tableau de synthèse | oui | oui | oui | non |
   | Importer un fichier, télécharger ou copier le document entier | oui | non | non | non |

   La dernière ligne vient de n'importe quelle règle du document, même une seule : la première règle posée coûte l'import et la
   copie aux éditeurs, et le niveau choisi n'y change rien. Les propriétaires ne perdent ni l'un ni l'autre.
7. [T] **Le pied de GFS** ne parle que des tables de GFS et des apps (celles qui commencent par `GFS_` ou par le préfixe d'une app), jamais des
   tables de données. Quatre mots, **codés le 04/11** (faits vérifiés, 40) : *Pas protégé* (au moins une de ces tables sans aucune règle), *Protégé en partie*
   (Partagé, ou Encadré avec la structure ouverte), *Protégé* (Encadré partout ET structure fermée) et *Règles de Grist* (des règles que GFS n'a pas posées : il ne dit pas si elles
   protègent) ; « Permissions » tant qu'il n'a rien lu ou qu'il n'a rien à juger. Le niveau d'une table se lit à la note de ses règles (« GFS : Encadré »), jamais à leur contenu. **Seulement quand
   un propriétaire a lu les règles** (la preuve est celle de `contexte.role`, 5.2, point 8) : mesuré, dès qu'une règle refuse la lecture d'une table à une personne, les tables de règles
   lui arrivent **vides**, et vides elles ne disent pas « aucune règle » ; à toute autre personne le pied dit « Permissions », et le panneau en donne la raison.
   **Retiré le 12/11, supprimé le 13/11 (choix du porteur, cartes « Pas protégé » : « Retirer », puis « Permissions, sans porte » : « si elle ne sert plus à rien et est redondante on supprime »)** : le pied de
   l'explorateur ne porte plus ni la pastille ni son mot, et la fenêtre « Permissions » (liste des liens publics du document, « Partagé » du rangement, structure) n'existe plus ; le lecteur n'en lit plus ni les règles
   pour un mot, ni les liens publics. Restent, parce que « Gérer les partages… » et « Partager… » s'en servent : les plans de pose (`rights-plan.js`), `runAction` et l'écrivain, dont la fermeture et la réouverture de la
   structure et l'activation du partage ; les gestes « Partagé » et « Retirer les règles de GFS » n'ont plus de porte (code à retirer quand le partage n'y touche plus). Qui veut les liens publics ou le « Partagé » du rangement
   les trouve dans Grist.

### 11.5 Poser et retirer

1. [T] **Qui et quand.** Un propriétaire, par un geste de sa part. Au premier lancement (GFS est installé par un propriétaire,
   dont le widget en accès complet peut écrire les règles, mesuré), GFS peut proposer la mise en place en un clic, jamais en
   silence. Seul le rangement existe alors : Grist refuse une règle sur une table absente (« Invalid tables in rules », mesuré),
   donc les règles des espaces et des contenus se posent quand leur table naît.
2. [T] **Une seule liasse.** Les règles d'un niveau sont posées en un seul `applyUserActions` : `AddRecord` dans
   `_grist_ACLResources` et `BulkAddRecord` dans `_grist_ACLRules`, avec des identifiants et des `rulePos` explicites ; Grist
   applique tout ou rien. Un non-propriétaire reçoit « Only owners can modify access rules » (mesuré, 10.4).
3. [T] **Poser recharge la page de tout le monde.** Toute action sur `_grist_ACLRules` ou `_grist_ACLResources` renvoie à chaque
   personne connectée l'ordre de recharger le document, celle qui pose comprise ; même une action qui ne change rien (lu et
   mesuré, 10.6). GFS le dit au propriétaire avant, range ce qu'il faisait (le navigateur de GFS, jamais le document ; [D] clé
   `gfs.reprise`, 5.3) et le reprend après le rechargement. Rien d'autre ne recharge : qui voit quoi est une donnée (11.3, point 5).
4. [T] **Avant de poser**, GFS : relit les règles en place (seul un propriétaire le peut) et ne touche qu'aux siennes ; vérifie
   que chaque table de règles commence par celle des propriétaires ; dit ce que la première règle coûte aux éditeurs (l'import et
   la copie, 11.4, point 6) ; avant de fermer la structure, liste les tables dont les apps installées ont besoin et qui n'existent
   pas, puisqu'un éditeur ne pourra plus les créer. [D] **Pour Encadré, dans cet ordre**, avec l'accord du propriétaire (ce sont
   des changements de structure, additifs, qui ne rechargent personne, 10.6) : `GFS_Espaces` et ses deux colonnes d'aide ; puis
   les colonnes d'aide `GFS_…` des tables classées (une colonne créée avant la table qu'elle nomme garde l'erreur pour les lignes
   existantes, 10.5) ; puis la liasse de règles, après avoir vérifié que chaque table et chaque colonne qu'elle nomme existe
   (sinon GFS le dit et ne pose pas).
5. [D] **La note.** Chaque règle de GFS porte en `memo` « GFS : <niveau> » (`Partagé`, `Encadré`) ; c'est ainsi que GFS reconnaît
   les siennes, lit le niveau posé et ne retire que celles-là. Le refus de Grist qui cite une règle emporte sa note (lu, 10.2) :
   l'explication de l'app et de GFS peut la reprendre.
6. [T] **Après**, GFS relit les règles ; il ne dit « Protégé » que quand un propriétaire a prouvé la lecture (11.4, point 7).
7. [T] **Ne jamais** : donner à tous le droit de copier le document entier (cela rend ce que les règles cachent) ; poser un jeu de
   règles sans celle des propriétaires en tête ; retirer la règle d'un autre auteur sans case « Retirer » cochée ; ranger un
   secret ; écrire dans une table de données (hors les colonnes d'aide et les règles du verrou de l'annuaire, 11.10) ; déclarer un attribut de personne ; écrire une règle de lecture qui cite `newRec` ;
   fermer la structure sans le dire (11.7, point 1 : l'activation du partage la ferme, et sa question le dit) ; laisser publier un formulaire qui remplit une table protégée (11.9, point 4).
8. [D] Une nouvelle table de classe (une app installée plus tard) demande de poser ses règles : c'est une action sur les tables
   de règles, donc la même liasse, le même avertissement, le même rechargement.
9. [T] **Codé le 06/11 (étape 7, lot a)** : dans le panneau « Permissions » (supprimé le 13/11 : seules la structure et l'activation du partage ont gardé une porte, par « Gérer les partages… » ; `js/rights/rights-plan.js`, `rights-writer.js`, `rights-actions.js`), un propriétaire prouvé pose ou retire **Partagé sur le rangement** (les six règles de
   11.4, point 2, en une liasse, note « GFS : Partagé · … ») et **ferme ou rouvre la structure** (11.7, point 1). Chaque geste passe par une fenêtre du widget qui dit son prix (la première règle du document, le rechargement,
   ce que coûte la structure fermée), avec « Annuler » au clavier ; GFS relit les règles juste avant d'écrire (un plan périmé n'écrit rien), retient `gfs.reprise` dans le navigateur et rouvre le panneau après le rechargement.
   Un geste impossible reste à l'écran, grisé, avec sa raison (rangement absent ou sans la colonne `Adresse`, règles écrites à la main sur le rangement, structure déjà fermée à la main). Pas encore codé : Encadré, les
   espaces, les colonnes d'aide. Ce que GFS ne peut pas faire seul : lister, avant de fermer la structure, les tables dont les apps ont besoin (11.5, point 4) : le manifeste ne donne que le préfixe (2.3), la fenêtre le dit
   donc en général. Mesuré dans un vrai Grist (faits vérifiés, 44).

### 11.6 Ce que le contrat demande à chaque app

Tout est additif, rien ne se code avant les mesures de 11.8, et une app seule n'a rien de plus à faire : ses tables restent sous
les droits de Grist. [D] **Quand : au lot de l'étape 5**, avec `gfs.json`.

1. [D] **Dire la classe de chaque table** (11.2). Une table non déclarée est du travail courant : ni cachée, ni verrouillée,
   aucune règle.
2. [T] **Tolérer l'absence.** Une ligne cachée, une colonne protégée, une table qu'un éditeur ne peut plus créer : l'app continue
   sans, et ne présente jamais une liste ou un total comme complet quand une partie n'est pas lisible.
3. [T] **Expliquer chaque refus.** Quand Grist répond « Blocked by … » ou « Only owners … », l'app affiche ce que dit la brique
   « refus » du kit : qui refuse (Grist, l'app, le document), pourquoi, à qui s'adresser. La fonction reste grisée, jamais cachée.
4. [D] **Réserver aux propriétaires ce qui touche tout le monde.** Réglage partagé, conception, création de table : l'éditeur voit
   la fonction grisée avec « seul un propriétaire peut… ». L'app lit `contexte.role` (5.2, point 8) pour griser, **jamais pour
   décider** : Grist décide. Elle ne grise que si `proprietaire` vaut `false` ; `null` veut dire « on ne sait pas » et laisse la
   fonction utilisable.
5. [T] **Ne rien croire sur l'identité.** L'adresse de la personne vient de Grist, par la table-sonde (6.4, point 9 pour GFS ; la
   sienne pour l'app, puis celle du kit), jamais d'un champ qu'un éditeur peut changer. La ligne d'une sonde se relit par
   l'identifiant que rend l'ajout, jamais en cherchant « la ligne-sonde ». Depuis le 03/11, GFS donne l'adresse aux apps qui déclarent `identite` (5.2, point 9) : c'est la
   même lecture de Grist, non un champ que la personne a tapé.
6. [D] **L'app tient les colonnes de l'étiquette** (`visibilite`, `personnes`, `auteur`, `espace`) : additives (6.1), tolérées
   absentes. **Les colonnes d'aide `GFS_…` ne sont pas à l'app** : elle les tolère (6.1, points 3 et 4), les ignore et ne les écrit
   jamais. Les noms de l'étiquette viennent dans une consigne à part, après les mesures : aucune app n'ajoute de colonne avant. **07/11 : cette consigne ne viendra pas pour
   `visibilite`, `personnes` ni `espace`** : le partage d'un contenu vit dans `GFS_Partages` (11.7, point 13) et GFS pose lui-même ses colonnes d'aide `GFS_…` avec l'accord du
   propriétaire, dont `GFS_Auteur` que **Grist** écrit à la création (l'app n'écrit aucun auteur ; consignes 058, 025, 014, 011, 015 du 07/11, **remplacées** le même jour par 060 Publipostage+, 027 Form+, 015 Automation+, 012 Grist-BI, 016 Tuesday).
7. [T] **Aucun secret rangé en clair par GFS ; une app qui en garde un le déclare** (`secrets`) et vit sans quand il est illisible.
8. [D] **App par app** (relevé du 22/10) :

   | App | Ce qu'on lui demande |
   |---|---|
   | Publipostage+ | Déclarer `classes` : ses modèles (`reserve`), ses versions, commentaires et écriture en direct (`derivee`), ses préférences par personne (`personnel`) ; ajouter l'étiquette (quatre colonnes) ; vivre sans la colonne du mot de passe commun d'un PDF protégé (la saisir à chaque export, ce que l'app propose déjà) ; dire « seul un propriétaire enregistre ce réglage » pour les quatre réglages de sa vue quand la structure est fermée ; présenter son tableau de droits comme un confort : il masque des boutons, il ne protège rien ; **décidé par le porteur le 04/11 : l'usage seul et l'usage dans GFS se séparent** (seul, l'app garde son tableau tel quel ; dans GFS, c'est GFS qui repasse dessus : le tableau de l'app est grisé et les droits se règlent de façon centrale, à l'échelle de GFS, puis s'écrivent dans Grist à l'étape 7). Aucune consigne avant le contrat de l'étape 7 |
   | Form+ | Dire que concevoir ou republier un formulaire est un geste de propriétaire dès que la structure est fermée : il écrit dans la structure ; pour un lien public (11.9 ; consigne 013) : un partage et une table de réception par formulaire, aucune colonne de gestion écrite dans cette table, la définition de son seul formulaire dans ce que le lien peut lire, des réponses traitées comme non fiables ; sa page des répondants écrit avec la session anonyme du partage : sa tenue structure fermée est à mesurer (11.8) |
   | Automation+ | Déclarer `proprietaires` pour ses lignes `Workflow` (le type de ligne est déjà là) : un workflow s'exécute avec les droits de la personne qui a l'onglet ouvert, donc un workflow qu'un éditeur pourrait changer s'exécuterait chez un propriétaire, avec ses droits |
   | Grist-BI | Vivre sans sa table-sonde si un éditeur ne peut plus la créer (dans GFS, l'identité vient de GFS par le kit : 5.2, point 9 ; seule, l'app garde la sienne) ; dire que les chiffres sont ceux que la personne a le droit de lire, pour que deux personnes qui voient deux totaux sachent pourquoi |

9. [D] **Les liens publics** (11.9) : toute app traite une valeur de donnée comme du texte non fiable (elle l'échappe, ne la prend
   jamais pour du code), et ne déclenche rien d'elle-même sur les lignes d'une table qu'un lien public remplit. Publipostage+,
   Automation+ et Grist-BI le disent dans leur état ; la réponse du porteur est tombée le 04/11 (11.7, point 9) : consignes posées le 04/11 (Publipostage+ 046, Automation+ 009, Grist-BI 005).

### 11.7 Ce qui n'est pas décidé

1. [D] **Ce que GFS fait de la structure du document** (la case de Grist) : **le porteur a choisi le 04/11 (15 h 57) de la proposer d'un clic**
   (avec son prix, dit avant le clic : import et copie perdus pour les éditeurs, pages, tables et colonnes fermées ; le bouton rouvre de même).
   **Le porteur a choisi le 18/11 (10 h 35) de la fermer aussi « dans la même question » que l'activation du partage** : [T] activer le partage
   écrit, dans la même liasse, la règle de la structure (`user.Access != OWNER` → `-S` sur `*` / `*`, note « GFS : Structure fermée · … ») et la
   question le dit (« seuls les propriétaires ajoutent, retirent ou changent des tables, des colonnes et des pages, tables de données comprises ; les
   éditeurs gardent la saisie des lignes », plus le prix des tables qu'une app voudrait créer plus tard) à la place de « rien ne change pour les tables de
   données ». Elle ne se referme pas à « Compléter le partage… » (une personne a pu la rouvrir : la question n'en parle pas) ; « Retirer les règles du partage »
   la laisse fermée (« Gérer les partages… », Options, la rouvre). Hors partage, [T] GFS ne la ferme jamais de lui-même ; il
   dit, dans le pied, si elle est ouverte ou fermée et ce que cela change. Seul « Protégé » (11.4, point 7) et le caractère
   *secret* des contenus réservés (11.1, point 8) en dépendent. Grist décoche la case de lui-même quand un propriétaire active les
   Permissions avancées (lu), et le porteur a confirmé qu'elle se décoche sur son instance (21/10). Elle pèse aussi sur les liens publics : structure ouverte,
   un éditeur peut écrire les tables qui publient un formulaire (11.9, point 7), ce qu'il reste à mesurer (10.11, mesure 4).
2. [D] **Qui écrit l'étiquette d'un contenu : GFS, par « Partager »** (fenêtre du menu d'un fichier, point 13 ; décision du 06/11 : « partage libre, invitation demandée », colonnes d'aide
   posées avec l'accord du propriétaire à chaque fois). L'app n'écrit ni visibilité, ni personnes, ni espace, ni auteur : GFS pose `GFS_Auteur`, que Grist remplit (consignes du 07/11, 11.6 point 6). *(Question
   ouverte jusqu'au 06/11 : l'app dans son interface, ou GFS dans l'explorateur.)*
3. [Q] **Les tables dérivées** : ce que l'auteur d'un contenu lit et écrit de ses versions et de ses commentaires (versions à
   l'auteur et aux propriétaires, commentaires à ceux qui lisent le contenu, d'après le document de stratégie) n'est pas mesuré.
   À fixer avec Publipostage+ à l'étape 5 et à mesurer. S'y ajoutent les fils d'un PDF (5.4, point 8 ; consigne 045) : leurs lignes
   portent la clé du fichier et pas de `ModeleId`, la colonne par laquelle la classe `derivee` suit son modèle ; aucune table `reserve`
   ne se trouve derrière elles (le PDF est une ligne de `GFS_Fichiers`, sans étiquette), donc qui les lit et qui les écrit reste à dire.
   **03/12 : la mécanique existe (11.19)** pour une table qui renvoie à son fichier par une Référence ; elle n'est pas encore posée pour les versions et commentaires de Publipostage+ (clé de texte `Jeton`) ni pour les fils d'un PDF.
4. [Q] **Les lignes réservées d'une table `reserve`** (la ligne `reglages` de Publipostage+, 6.3) : visibles de tous, écrites par
   qui ? Sous Encadré, seuls son auteur, le responsable de son espace et les propriétaires écrivent une ligne. À fixer avec
   Publipostage+.
5. [D] **`GFS_Espaces` à part** plutôt que des lignes réservées du rangement : le cahier préfère limiter les tables, mais les deux
   n'ont pas les mêmes règles (une personne lit ses lignes de rangement, un responsable lit sa ligne d'espace). Se tranche à
   l'étape 7, avant que la table existe.
6. [D] **GFS ajoute les colonnes d'aide dans la table d'une app** (**le porteur a choisi « oui, avec ton accord à chaque pose » le 06/11** ; rien n'est codé, c'est le lot b : l'exception à 6.3, point 2 est accordée, additive, jamais une donnée) —, ce que 6.3, point 2 ne permet pas aujourd'hui (le porteur n'a
   donné que le nom d'un fichier, 21/10). Les deux autres voies tiennent mal : l'app les crée (mesuré : une colonne créée avant
   `GFS_Espaces` garde l'erreur ; et l'app n'est pas ouverte quand le propriétaire pose Encadré), ou les règles lisent autre
   chose (une table « attribut de personne » recharge la page, 11.3, point 5). Défaut pris : GFS les crée, avec l'accord du
   propriétaire, additives, sans toucher à une donnée. Une carte au porteur au moment de l'étape 7.
7. [Q] **Le changement d'adresse e-mail** (une personne perd ses affaires) : GFS pourrait signaler les adresses des listes qui ne
   sont plus celles d'un utilisateur du document, par la liste des utilisateurs que l'API rend aux propriétaires (11.8).
8. **Le jeu complet** (rangement, contenus, espaces, workflows) n'a pas été mesuré d'un seul bloc : les règles des espaces et du
   responsable l'ont été sur les contenus, les personnes nommées et les tables dérivées avant les espaces. Un contrôle d'ensemble
   fait partie de l'étape 7.
9. [T] **Que reçoit un lien public : la table du formulaire, cloisonnée.** **Tranché le 04/11** (le porteur, carte « Choisir où
   arrivent les réponses d'un formulaire public », posée le 22/10) : (b) *la table du formulaire*, une par formulaire, colonnes de
   gestion écartées (11.9, point 4b) et accord à la publication (3.3, point 9, codé), que le panneau de GFS montre en entier, lien
   par lien (11.9, point 8). La consigne 013 la demande à Form+. (a) *La boîte aux lettres* (une table à **une seule colonne**, qu'une
   personne valide avant que l'app répartisse les réponses ; aucune table ouverte, aucune colonne lue ni forgée) n'est pas retenue
   pour l'instant : Form+ ne répartit rien après coup, il écrit chaque table directement à l'envoi (lu à `cc21a27`, `respond.js`), ce
   serait un ajout. (c) *Rien de plus que l'accord* : écartée.
10. [Q] **Fermer ou renouveler un lien depuis GFS** (une écriture, étape 7) : dépublier (`publish` à faux), ou renouveler (retirer le
    partage et en créer un autre, donc une autre clé, ce qui rend inutile un lien qui a circulé : à vérifier). À décider avec les
    autres écritures de GFS dans la structure.
11. [D] **GFS dit aux apps quelles tables un lien public remplit** (**le porteur a répondu « oui, GFS donne la liste » le 06/11, 21 h 10**, à la
    carte posée après la réponse d'Automation+ à sa 009 : un workflow actif lance ses actions sans geste sur toute ligne que sa vue reçoit, lien
    public compris, tant que l'onglet est ouvert et tient son verrou). Rien n'est codé ; le champ s'ajoute au contexte (5.2) avec le panneau des liens
    (11.9, point 8), à l'étape 7. Le contrat :
    a. [D] Le champ `liensPublics` du contexte vaut `{ connu, tables }`. `tables` est la liste des identifiants de table que **au moins un lien
       public** remplit (une table de réception, 11.9, point 4b, plus toute table qu'un partage publié cible), lue par GFS dans les partages du
       document avec la lecture du panneau (11.9, point 8) ; `connu` est vrai quand GFS l'a lue.
    b. [D] **Seul un propriétaire prouvé lit les partages** (11.9, point 8) : pour toute autre personne, ou quand les tables sont illisibles
       (structure fermée, règles posées), `connu` est faux et `tables` vide. **Une app qui reçoit `connu: false` fait comme si toute ligne reçue
       venait d'un lien** : elle attend le geste d'une personne avant d'agir sur une ligne qu'elle n'a pas écrite elle-même. Jamais l'inverse : un
       champ absent ou illisible ne vaut pas « aucun lien ».
    c. [D] **Ce que l'app en fait** : sur une ligne d'une table de `tables` (ou de toute table si `connu` est faux), elle n'agit pas sans geste
       (11.9, point 5, et 11.6, point 9) ; sur toute autre table, elle garde son comportement. La liste ne dit jamais qui a écrit une ligne (la
       colonne d'auteur n'est pas fiable, 11.9, point 3) : elle dit seulement quelles tables **peuvent** recevoir des lignes d'un lien.
    d. [T] GFS relit les partages à chaque `contexte` (au plus une fois toutes les 30 s) et n'envoie pas d'événement de plus au départ : une app
       qui agit sur une ligne reçue redemande le contexte avant de lancer. Aucune clé de lien n'est jamais dans le champ (11.9, point 8).
    e. [M] **À mesurer à l'étape 7** : qu'un propriétaire garde `connu: vrai` quand les règles de Partagé et la structure fermée sont posées
       (ses tables de partages lui restent lisibles) ; ce qu'un éditeur dont le widget a l'accès complet lirait de lui-même (point 8 : la clé
       de partage l'est, d'où la structure fermée) ; un formulaire publié par l'interface de Grist plutôt que par GFS.
    La consigne à Automation+ (013 et suivantes) et à Publipostage+ se rédige quand le champ est livré, avec ce qui l'est.
12. [D] **Qui voit un PDF que GFS garde, et une entrée de la corbeille ?** (trou vu le 04/11) **Le porteur a choisi le 06/11 « privé par défaut » (a, b et c ci-dessous) ; rien n'est codé, les règles de ces deux tables se posent avec Encadré.** `GFS_Fichiers` (6.6) et `GFS_Corbeille`
    (6.7) sont deux tables de GFS que 11.2 ne classe pas : sous Encadré, aucune règle ne les couvre, donc tout éditeur y lit tous les
    PDF (les exports d'une app compris, faits avec ce que la personne avait le droit de lire) et l'instantané complet de tout fichier
    d'app mis à la corbeille, qui est la ligne entière de l'app (`Instantane`, 6.7) : un modèle réservé (`reserve`, 11.2) qu'on
    supprime devient lisible de tous, ce que son étiquette interdisait. Le pied de GFS ne doit pas dire « Protégé » tant que ce trou
    est ouvert (11.4, point 7). Défaut proposé, à confirmer par une carte à l'étape qui pose les règles : (a) classer `GFS_Fichiers`
    en `reserve` (colonnes d'étiquette **additives**, 6.1 : `Visibilite`, `Espace`, `Personnes`, avec `Auteur`, déjà là) : un nouveau
    fichier n'est lu que de son auteur, du responsable de son espace et des propriétaires, et les fichiers d'avant gardent `tous` (comme
    11.2, point 3) ; (b) la corbeille recopie l'étiquette de la ligne qu'elle reçoit dans des colonnes à elle (une règle ne lit pas du
    JSON), et, quand la table d'origine n'a pas d'étiquette, n'est lue que de qui l'a supprimée et des propriétaires ; (c) « Restaurer »,
    « Supprimer pour de bon » et « Vider la corbeille » ne touchent que ce que la personne peut lire (6.7, point 4 : « celles qu'elle a
    sous les yeux »). Rien n'est écrit avant la carte, et rien ne fuit aujourd'hui de plus qu'au niveau Ouvert : aucune règle n'est posée.
13. [D] **Partager sans être propriétaire** (cahier d'Antoine du 06/11 : « Partager » depuis « ⋯ », quatre droits par fichier ou dossier, héritage vers le bas par
    défaut, groupes, catégories, e-mails ; maquettes validées le 06/11 : `maquette-partager.html`). Grist n'autorise que les propriétaires à écrire les règles et à inviter dans le
    document (11.4). **Le porteur a choisi le 06/11 (21 h 23) « partage libre, invitation demandée »** : les règles, posées une fois par un propriétaire, lisent une table de
    partages de GFS (fichier ou dossier, personne ou groupe ou catégorie, droit, date de fin) ; un administrateur de fichier, propriétaire ou non, partage avec les personnes
    **déjà dans le document** en y ajoutant une ligne, sans propriétaire. Pour une adresse **pas encore dans le document**, GFS envoie une demande d'invitation à un propriétaire ;
    la ligne de partage prend effet dès que la personne est invitée dans Grist. Les lignes de partage ne sont lisibles que de l'administrateur du fichier, de la personne
    concernée et des propriétaires (un nom de dossier peut être confidentiel). **Premier lot codé le 07/11** (point g) ; le reste (dossiers, groupes, catégories de la table d'équipe,
    demande d'invitation, menu « Gérer les partages ») n'est pas codé.
    a. [D] **Droits** : lecture seule, lecture + commentaires (ceux des apps : une règle sur leur table de commentaires liée au fichier, 11.7, point 3, pas le rôle de commentateur de
       Grist), dépôt seul (ajouter sans voir ni modifier l'existant), écriture, administration (changer qui a accès). Cases : « peut télécharger » ; « accès jusqu'au » (date de fin).
    b. [D] **Fin d'accès** : une règle de Grist ne lit pas l'heure, une colonne-formule sur `TODAY()` si (faits vérifiés, 46) : l'accès s'arrête à la date **dès que Grist recharge le
       document** ; la fenêtre le dit à l'ajout (un document ouvert sans interruption peut aller un peu au-delà) et la ligne passe en « échu » sans que GFS retire rien. [M] À mesurer : le
       rechargement d'un document ouvert au-delà de minuit.
    c. [D] **Un fichier ou un dossier sans droit est invisible** dans l'explorateur, non grisé (décision du porteur, 06/11 : les noms peuvent être confidentiels ; la règle « grisé, jamais
       masqué » vaut pour les gestes, non pour les données). Limite à dire : les noms de tables et de pages de Grist restent visibles de qui a accès au document.
    d. [D] **Héritage** : un dossier partagé donne ses droits à ce qu'il contient, vers le bas, par défaut ; les droits s'additionnent, sans refus explicite ; « ne plus hériter »
       restreint un fichier.
    f. [T] **Mesuré le 06/11 (faits vérifiés, 46)** : des règles posées une seule fois, qui ne lisent que la ligne (`rec`), suffisent : tout le reste passe par des colonnes-formules (`Lecteurs`,
       `Valide`, `AdminsCible`) ; un administrateur de dossier partage sans propriétaire ; un partage hors de son dossier est écrit mais ne vaut rien ; l'héritage vers le bas se calcule dans la formule ;
       deux niveaux de validité seulement (un administrateur désigné par un propriétaire nomme, la délégation ne descend pas plus bas).
    e. [T] **La liste des invités n'est pas lisible par un widget** (faits vérifiés, 45) : GFS propose les adresses qu'il connaît (le rangement, les tables d'équipes désignées) et
       l'adresse tapée ; le reste passe par « Demander l'invitation ». « Voir en tant que » existe déjà dans Grist et les widgets en tiennent compte : GFS n'en refait rien.

    g. [T] **Premier lot livré le 07/11** (`js/sharing/sharing-model.js`, `js/sharing/share-window.js`, `js/sharing/share-control.js`, `css/share.css`) : la ligne « Partager… » du menu d'un PDF que GFS garde
       (`GFS_Fichiers` ; les fichiers d'une app attendent leurs colonnes d'aide) ; trois droits (lecture seule, écriture, administration ; « commentaires » et « dépôt seul » sont dans le
       menu, grisés, avec leur raison) ; par adresse, par catégorie (« tous les éditeurs », « tout le document ») ; « peut télécharger » (confort) ; fin d'accès. **Activer** est un geste de
       propriétaire (`rights.act.sharing`), avec la question qui dit le prix (tables, cinq colonnes d'aide, première règle, rechargement de la page de tous) ; GFS rouvre la fenêtre du même fichier après
       le rechargement. L'activation crée aussi `GFS_Rangement` s'il manque : sans lui GFS ne connaît pas l'adresse d'un éditeur, et son PDF serait refusé (mesuré dans un vrai Grist,
       `labo/run-partager-fenetre.mjs`) ; les PDF déjà rangés restent lisibles de tous (une ligne « tout le document » par PDF). Chacun lit les lignes qui le concernent, catégories
       comprises. Mesuré : vrai Grist à trois comptes (`labo/run-partager.mjs` 25, `labo/run-partager-fenetre.mjs` 26), 700 × 400 à la vraie souris, clair et sombre, français et anglais ;
       Firefox (`test/partager-firefox.mjs`).
       **Rien de choisi ou de tapé ne se perd sans le dire (25/11, constaté : « Terminé » avait fermé la fenêtre sur une personne choisie pour un dossier de « Moi », jamais ajoutée).** Une personne choisie et
       pas encore ajoutée : le bas de la fenêtre dit « Pas encore ajouté… » (et non « enregistrés tout de suite ») ; « Terminé » ne ferme rien, dit quoi faire et met le clavier sur « Ajouter » ; Échap ferme d'abord
       le formulaire et dit que rien n'est enregistré (la touche suivante ferme la fenêtre) ; une adresse tapée sans avoir été choisie n'est pas laissée tomber par « Terminé » ; le droit, « Peut télécharger » et la
       date saisis survivent à un redessin (autre onglet, « Gérer les partages… »). Code : `holdClose` (`js/sharing/share-window.js`), option `keepOpen` de `openModal` (`js/ui/modal.js`) ; mesuré sous Firefox
       (`test/partager-firefox.mjs`).

    h. [T] **Fichiers des apps livrés le 07/11** (lot 2 ; `appTargets` et `targetsOf` de `js/sharing/sharing-model.js`, d'après `fichiers[]` des manifestes). Pour chaque table de fichiers d'une app **présente dans le document** : GFS ajoute `GFS_Auteur`
       (colonne déclenchée, `user.Email`, écrite par Grist ; jamais rétro-remplie : les lignes d'avant n'ont pas d'auteur) et les cinq colonnes d'aide, pose les règles (création à son nom d'après `newRec.GFS_Auteur`, `-U` sur
       `GFS_Auteur`), laisse **ouvertes** les lignes que `exclure` écarte (les réglages) et rend les fichiers d'avant lisibles de tous (une ligne « tout le document » par ligne de la table). La clé d'un fichier est
       `<id de l'app>:<identifiant>`, le numéro de ligne quand `colonnes.id` vaut `id`. Une table d'app qui porte déjà une règle d'un autre auteur est laissée. Une app ajoutée après l'activation : « Étendre le partage à
       cette app… » (la question dit « compléter »). Mesuré dans un vrai Grist à trois comptes avec la table de Publipostage+ (`labo/run-partager-apps.mjs`, 34 vérifications ; Form+ ajouté ensuite) : l'éditeur ne lit pas
       le modèle privé du propriétaire, crée le sien (Grist écrit son adresse), ne triche pas sur l'auteur, écrit un modèle ouvert en écriture et pas un modèle en lecture, garde la ligne de réglages ; le lecteur n'écrit
       rien. **Pas mesuré** : avec les vraies apps sous règles (leur comportement devant un refus d'écriture) ; les tables liées (versions, commentaires) ne sont pas couvertes ; le numéro de ligne peut être réutilisé par Grist
       après une suppression (les partages d'un fichier supprimé attendent un nettoyage) ; la corbeille (point 12).
       **Corrigé le 09/11 (audit de sécurité, faits vérifiés 73)** : l'auteur d'un PDF de GFS est lui aussi `GFS_Auteur` (écrit par Grist, `-U` pour qui n'est pas propriétaire), plus la colonne « Auteur » : l'explorateur
       réécrit « Auteur » à chaque remplacement du contenu, et un porteur du droit « écriture » devenait ainsi auteur, donc administrateur, du PDF d'un autre (effacer, donner l'administration). Les PDF d'avant gardent leur
       auteur : la colonne reprend « Auteur » une fois, à la reprise du partage (« Compléter »).

    i. [T] **Groupes et « Gérer les partages » livrés le 07/11** (lot 3 ; `GROUPS_TABLE`, `groupColumns`, `planGroupAdd`, `planGroupsRead` de `js/sharing/sharing-model.js` ; `js/sharing/manage-window.js`, `js/sharing/manage-control.js`, `js/ui/pick-window.js`).
       La table `GFS_Groupes` naît avec le partage (ou à la reprise d'un partage d'avant, qui relit alors les colonnes d'aide) : `Nom`, `NomL`, `PersonnesIci` (adresses tapées), `Source`, `SourceEmail`, `SourceGroupe`
       (un groupe lu d'une table du document) et deux colonnes que Grist calcule, `Membres` et `Nb`. Un partage vise un groupe par `#nom` ; les colonnes d'aide de chaque fichier développent `#nom` par `Membres` (une règle de
       Grist ne lit pas une autre table). Règles : les propriétaires font tout, un éditeur lit `Nom`, `NomL`, `Nb` et `Source` (pour proposer un groupe), jamais les adresses, le reste est refusé. L'administration d'un fichier se donne
       à une personne ou à un groupe, jamais à une catégorie (13/11, point n). « Gérer les partages… » (bouton de la fenêtre « Partager » et du panneau « Permissions », propriétaire seulement ; clé de reprise `manage`) : **Options** (fermer ou rouvrir la structure, avec la
       question du panneau ; les liens publics se créent dans Grist), **Groupes** (créer un groupe tapé, le modifier, le supprimer, **lire les groupes d'une table** : trois listes avec recherche, un groupe par valeur distincte,
       les identifiants vérifiés avant d'entrer dans une formule, les noms pris laissés), **Catégories** (un droit sur tout le document pour les éditeurs et pour tout le monde : une ligne de partage dont la cible est la racine `*`).
       Mesuré dans un vrai Grist à trois comptes (`labo/run-partager-groupes.mjs`, 32 vérifications) et sous Firefox (`test/partager-firefox.mjs`, 700 × 400 à la vraie souris). Une formule de `Membres` qui contenait un saut de ligne
       dans une chaîne (« \n » écrit en vrai saut) rendait `Membres` vide sans erreur visible : trouvé par le labo, gardé par un test. **Limites** : une colonne de groupes de type liste de choix n'est pas lue (la recherche
       de Grist compare une valeur) ; un groupe supprimé laisse ses partages sans effet (ils ne donnent plus accès à personne) ; les membres d'un groupe lu d'une table suivent la table mais pas par les apps.

    j. [T] **Espaces et « le plus précis gagne » : cœur livré le 09/11** (lot 4a ; décision du porteur du 09/11, comme Google Drive : des **espaces partagés** dont l'accès passe par des groupes seulement — plusieurs groupes, chacun son rôle —,
       et dans l'espace des droits différents par personne ou par groupe sur un dossier ou un fichier ; « Partagés avec moi » pour le partage direct entre personnes, lot 4c). `GFS_Espaces` (`Cle`, `Nom`, `Voit` : qui y a accès, groupes
       développés) et `GFS_Placement` (`Cible` : le fichier, `Espace`, `Dossier`) naissent avec le partage ; un partage vise `espace:<clé>`, `dossier:<clé>/<chemin>` ou un fichier. **Le droit le plus précis gagne** (choix du porteur,
       09/11 : « si Marc est dans un groupe qui a un espace et que je retire la lecture pour cacher un fichier, Marc n'y a plus accès ») : le fichier avant son dossier, le dossier avant l'espace, l'espace avant le document entier ; à
       précision égale, la personne avant le groupe, le groupe avant la catégorie ; **à égalité entre deux groupes, le droit le plus large** (choix du porteur, 09/11). Nouveau droit **« Aucun accès »** (`aucun`, pour une
       personne ou un groupe, jamais une catégorie) : une règle `-CRUD` sur la liste `GFS_Refus` passe juste après les propriétaires. Une colonne cachée `GFS_Calc` calcule les six listes (lecteurs, écrivains, administrateurs, refus,
       catégories qui lisent et qui écrivent) que les règles lisent ; un fichier sans placement garde les règles d'avant (le document, puis lui-même). **Un document partagé avant** est repris : « Partager… » dit « Compléter le partage… »,
       GFS ajoute `GFS_Calc` et `GFS_Refus`, reprend les formules d'aide, retire puis repose les règles de fichiers, crée les deux tables, sans repartager aucun fichier. Mesuré dans un vrai Grist à trois comptes
       (`labo/run-partager-espaces.mjs`, 23 vérifications ; `labo/run-partager-reprise.mjs`, 19 vérifications avec l'ancienne version servie depuis une copie du dépôt). **Pas fait** : « Partagés avec moi » (4c), le partage d'un dossier par la fenêtre, la gestion d'un espace par un administrateur de groupe (aujourd'hui seuls les propriétaires écrivent les espaces, les placements et les
       partages d'un espace ou d'un dossier), le renommage d'un dossier (ses partages le suivraient mal).
    k. [T] **L'écran des espaces : livré le 09/11** (lot 4b, première partie). « Gérer les partages… » a un onglet **Espaces** : liste, « Nouvel espace » (nom demandé dans une fenêtre du widget), détail avec les groupes de l'espace
       et leur rôle (lecture, écriture, retirer ; un groupe s'ajoute par la liste avec recherche), suppression avec question (les partages de l'espace et de ses dossiers partent, les fichiers restent, hors de l'espace ; **les lignes qui partent se lisent au geste, jamais d'après l'état de la fenêtre**, et la création d'un espace retire dans la même écriture les partages et les placements qui visent déjà sa clé : voir faits vérifiés 332). La fenêtre
       « Partager… » propose **« Aucun accès »** (grisé pour une catégorie) et affiche les droits hérités avec leur origine (« Hérité : espace “…” », « Hérité : dossier “…” »). Mesuré à la vraie souris dans un vrai Grist
       (`labo/run-partager-espaces.mjs`, étape 4 de la phase propriétaire) et sous Firefox (`test/partager-firefox.mjs`).
    l. [T] **Les espaces dans l'explorateur : livrés le 09/11** (lot 4b, seconde partie ; choix du porteur : « Espaces à côté de “Moi” »). « Espaces » est une **racine du volet**, après « Moi », avec les espaces que la personne lit,
       leurs dossiers et leurs dossiers vides ; « Moi » ne la liste pas, et le fil d'Ariane d'un espace ne passe pas par « Moi ». Pour tout ce qui range (arbre, « Déplacer vers… », couper-coller, glisser-déposer, Ctrl+Z), un
       espace est un dossier de plus : le fichier a pour dossier « Espaces/<espace>/<dossier> » (`js/sharing/spaces-filing.js`), et seule l'écriture sait la différence. **Un fichier placé dans un espace est une ligne de `GFS_Placement`**
       (`Cible` = la clé du fichier, `Espace`, `Dossier`), partagée avec ceux qui voient l'espace ; **le rangement de la personne (`GFS_Rangement`) ne reçoit jamais un chemin d'espace** : il garde le dossier à elle (le fichier y
       retourne quand il sort de l'espace) et le favori. Un dossier vide d'espace est une ligne de placement sans `Cible`. **Seul un propriétaire range dans un espace** (ou en sort un fichier, ou y garde un dossier) : les règles de
       `spaceRules` n'ouvrent l'écriture des placements qu'à eux ; une autre personne lit la phrase « Seul un propriétaire du document range dans un espace partagé » et rien n'est écrit. Un fichier neuf (copie, PDF importé) créé
       dans un dossier d'espace y est placé par un propriétaire, sinon il va à la racine de la personne. **Refusés pour l'instant, avec une phrase** : renommer ou déplacer un dossier d'espace (les partages portent son chemin et ne le
       suivraient pas : un refus ciblé perdu ouvrirait le dossier), supprimer ou créer un espace d'ici (« Gérer les partages… », onglet Espaces), nommer « Espaces » un dossier de « Moi ». Mesuré dans un vrai Grist à trois comptes
       (`labo/run-partager-espaces.mjs`, étape 5 : ranger, parcourir, ressortir, remettre à la souris ; l'éditeur voit la racine et le fichier, ne peut pas en sortir un) et sous Firefox (`test/dossiers-firefox.mjs`, « Espaces »).
       **« Partager… » sur un dossier d'espace : livré le 09/11.** Le menu d'un dossier a « Partager… » : dégrisé pour un dossier à l'intérieur d'un espace (cible `dossier:<clé>/<chemin>`), grisé avec sa phrase pour « Espaces »,
       un espace (ses groupes se règlent dans « Gérer les partages… », onglet Espaces) et un dossier de « Moi ». La fenêtre est celle des fichiers (personne, groupe, « Aucun accès ») et marque « Hérité » ce qui vient de l'espace
       et des dossiers au-dessus ; un droit donné se lit tout de suite dans les listes de chaque fichier du dossier (mesuré : `labo/run-partager-espaces.mjs`, étape 5, 43 vérifications ; Firefox : `test/dossiers-firefox.mjs`).
       **Livré le 25/11** : la création d'un fichier d'une app directement dans un dossier d'espace (5.4, point 1 : placé par un propriétaire). **Pas fait** : les fichiers à la corbeille (ils gardent leur place dans l'espace).
    m. [T] **« Partagés avec moi » : ce qu'on m'a donné par mon adresse, livré le 11/11** (lot 4c ; choix du porteur, 11/11 : « ce qu'on m'a donné par mon adresse »). La vue est celle des fichiers reçus d'un autre document (contrats 6.6,
       point 17) ; elle montre aussi les fichiers dont **le droit vient d'une ligne de partage à l'adresse de la personne, sur le fichier ou sur un dossier d'espace, écrite par quelqu'un d'autre**. Ni un groupe, ni une catégorie
       (« éditeurs », « tous »), ni la racine, ni un espace entier n'y comptent ; un fichier déjà rangé dans un espace que la personne voit reste dans l'espace. Grist le calcule : une colonne cachée de plus, **`GFS_Directs`**
       (« adresse>auteur du partage », septième liste de `GFS_Calc` ; le droit gagnant d'une personne doit être une ligne de personne au niveau d'un dossier ou du fichier). Le fichier garde son menu ordinaire (ouvrir, partager…) ; la
       colonne « Par » dit celui qui l'a donné ; **à la racine de « Moi » il ne figure pas tant que la personne ne l'a pas rangé dans un dossier**. Un lecteur ne peut pas apprendre son adresse par la sonde du rangement (il n'écrit
       rien) : GFS la lit alors dans les partages qu'il lit (« chacun lit les partages qui le concernent »), si une seule adresse de personne y figure. **Un document partagé avant** reçoit la colonne par « Compléter le partage… »
       (mesuré : `labo/run-partager-reprise.mjs`). Mesuré dans un vrai Grist à trois comptes (`labo/run-partager-espaces.mjs`) et sous Firefox (`test/dossiers-firefox.mjs`, « Partagés avec moi »).
       **Pas fait** : l'acceptation ou le refus d'un fichier donné (un droit donné se retire dans « Partager… » par celui qui l'a donné), la lecture légère des gros documents n'est pas mesurée.

    n. [T] **Administrer par un groupe, partager un dossier de « Moi », suggestions d'adresses : livrés le 13/11** (trois cartes du porteur, 13/11 ; mesuré dans un vrai Grist à trois comptes,
       `labo/run-partager-moi.mjs`, 77 vérifications, faits vérifiés 109). Contrainte du porteur : **de vrais verrous sur la donnée brute** (les tables des apps et de GFS), pas un grisé de l'interface : chaque verrou
       a donc été attaqué par l'API REST de Grist avec la session d'un éditeur, sans passer par GFS.
       a. **« Administration » : une personne ou un groupe, pas une catégorie** (« personnes et groupes, sans catégories »). `AdminsBase` et `AdminsCible` développent le groupe par `Membres` ; un éditeur membre d'un
          groupe administrateur partage le fichier (sa ligne est valide, la fenêtre l'y autorise), un éditeur qui n'a que la catégorie « éditeurs » non (la ligne est écrite, sans effet d'administration).
       b. **Un dossier de « Moi » se partage dans ce document** (« le dossier et ses futurs fichiers »). La cible est `dossier:moi:<adresse du propriétaire du dossier>//<numéro de la ligne d'état du dossier>` (jusqu'au 17/11 : `…/<chemin>`, toujours lue ; point g). Une colonne d'aide de plus, `GFS_Dossier`,
          lit le rangement du **propriétaire du fichier** (`GFS_Auteur`) : le fichier hérite des partages du dossier où son auteur l'a rangé, et d'aucun autre ; le fichier qu'une autre personne range dans son propre dossier
          n'hérite de rien. Un fichier rangé plus tard dans le dossier est partagé aussitôt (c'est une formule de Grist, aucune page n'a à s'ouvrir) ; un fichier qui sort du dossier ne l'est plus. Le droit le plus précis gagne
          comme ailleurs (le dossier de « Moi » compte comme un dossier d'espace). Les destinataires le voient dans « Partagés avec moi » ; la fenêtre « Partager… » s'ouvre sur « Dans ce document », la personne y est
          « propriétaire du dossier » (ligne fixe). Un propriétaire du document peut aussi donner un dossier de « Moi » (sa ligne est valide) ; un éditeur donne le sien.
       c. **Le rangement de chacun est protégé à l'activation du partage** : six règles « GFS : Partagé · … » sur `GFS_Rangement` (les propriétaires gardent la main, la liste des apps se lit par tous, chacun lit et
          écrit son propre rangement et jamais celui d'un autre, la ligne-sonde, le reste refusé), posées par l'activation et reprises par « Compléter le partage… ». Sans elles, un éditeur écrivait une ligne de rangement
          au nom d'un autre et faisait entrer un fichier dans un dossier partagé. Des règles d'un autre auteur sur cette table : l'activation s'arrête (« étrangères »), rien n'est écrit.
       d. **Il faut aussi fermer la structure : l'activation du partage la ferme depuis le 18/11** (choix du porteur, « Oui, dans la même question » ; « Gérer les partages… », Options, la rouvre ou la referme ;
          un document activé avant le 18/11 la garde ouverte jusqu'à ce geste). Mesuré : tant qu'elle est ouverte (le réglage par défaut de Grist), un éditeur peut changer la formule d'une colonne d'aide
          (`ModifyColumn` répondu 200), ce qui annule les partages par dossier. Structure fermée, il ne peut ni changer ni retirer une colonne d'aide, ni retirer la table des partages, ni retirer une règle d'accès.
          Le verrou sur la donnée brute est donc **le partage activé et la structure fermée**.
       e. **Limites** : un PDF importé avant que GFS ait appris l'adresse de la personne n'a pas d'auteur (`GFS_Auteur` vide) : un dossier de « Moi » ne lui donne rien (échec fermé : le rangement seul ne prouve pas à qui
          est le fichier) tant qu'un propriétaire n'écrit pas son auteur ; la délégation reste à deux niveaux ; la réception par un groupe n'apparaît dans « Partagés avec moi » que pour un dossier de « Moi » ;
          renommer ou déplacer un dossier de « Moi » partagé ne perd plus ses partages (point g, 18/11) ; le dossier d'un **espace** se renomme et se déplace sans ses partages et reste, lui, sans identité.
       f. **Suggestions d'adresses dans un groupe** (choix « connues + une colonne d'e-mails »). Le formulaire d'un groupe tapé a « Ajouter une adresse connue… » (liste avec recherche des adresses que GFS a déjà lues : la
          personne, les partages et leurs auteurs, les membres des groupes tapés, le rangement de chacun — un propriétaire le lit en entier) et « Adresses d'une table… » (une table, puis une colonne d'adresses : ses
          valeurs deviennent des suggestions le temps de la fenêtre, rien n'est écrit dans la table). Grist ne donne pas la liste des personnes du document à un widget (`/access` : 403, faits vérifiés 107).
       g. **Un dossier de « Moi » partagé a une identité : le numéro de sa ligne d'état, livré le 18/11** (choix du porteur : « l'id de ligne de Grist », qui est déjà une valeur gérée par Grist, plutôt qu'une clé de plus ;
          mesuré dans un vrai Grist à trois comptes, `labo/run-renommer-dossier.mjs`, faits vérifiés 128). Un dossier n'existe que par le texte du chemin que portent ses fichiers : un partage écrit avec ce texte se
          perdait au premier renommage. Un dossier de « Moi » partagé ou lié a désormais sa **ligne d'état** (ni app ni fichier, le chemin dans `Dossier`, dans `GFS_Rangement`, comme un dossier gardé sans fichier) et
          la cible du partage est `dossier:moi:<adresse>//<numéro de cette ligne>` (deux « / » de suite : un chemin n'en a jamais, aucun nom de dossier ne s'y confond). Renommer ou déplacer le dossier change le texte
          de sa ligne **sur place** ; le numéro, donc le partage et le lien, ne bouge pas. Une colonne d'aide de plus, `GFS_Ids` (les numéros des lignes d'état de l'**auteur** dans la chaîne des dossiers du fichier),
          alimente `GFS_Calc` et `GFS_Vus` : une ligne d'état d'une autre personne au même chemin ne compte pas. Un document activé avant le 18/11 passe en « à compléter » (« Compléter le partage… » ajoute la colonne).
          1. **Les partages posés avant** (`dossier:moi:<adresse>/<chemin>`) restent lus par la formule ; le **premier renommage ou déplacement** du dossier crée sa ligne et les convertit au numéro, dans le même lot
             (`js/sharing/folder-identity.js`, `js/sharing/folder-shares.js`). Le lot passe par la personne à qui est le dossier : Grist la tient pour administratrice de ses propres partages (une ligne sur un dossier dont
             elle est propriétaire est valide, `AdminsCible`). Un lien à l'ancienne mode ne se convertit que par un propriétaire du document ; sinon la phrase `ex.folderLinked` demande de le retirer d'abord.
          2. **Fusion** : un dossier déplacé sur un dossier qui existe déjà (par ses fichiers ou par sa ligne d'état) s'y fond ; le dossier d'arrivée garde ses partages, ceux du dossier déplacé sont retirés dans le
             même lot et la phrase le dit (`ex.folderMerged`, avec leur nombre). Un dossier qui n'ouvre à d'autres que ce qu'on y a rangé n'est pas ouvert parce qu'on y a déplacé un autre dossier.
          3. **Suppression** : supprimer un dossier emporte ses lignes de partage dans le même lot (`ex.folderDeletedShared`) : Grist **redonne le numéro de la dernière ligne supprimée** à la ligne suivante, un partage
             resté en place s'ouvrirait au dossier suivant. Un dossier qu'un lien montre ne se supprime pas (`ex.folderLinked`) ; il se renomme, le lien suit par son numéro.
          4. **Limite** : la personne qui supprime elle-même, à la main dans Grist, la ligne d'état d'un dossier partagé laisse un partage orphelin ; si Grist redonne ce numéro à un nouveau dossier, le partage l'ouvre.
             Un dossier d'espace n'a pas d'identité (il garde le chemin) ; les modèles que Publipostage+ range dans sa propre table n'héritaient pas des partages d'un dossier de « Moi » (leur `GFS_Dossier` était vide) : **limite levée le 11/12, point p**.
    o. [T] **Lier un dossier ou un fichier dans un autre espace, avec son droit : livré le 13/11** (demande du porteur : « une référence vers un fichier [...] accessible depuis un espace B sans avoir à gérer deux
          copies, le groupe B peut avoir l'écriture ou juste la lecture » ; réponse à la carte : « au moment de créer un raccourci, créer les droits qui vont avec », donc « Un lien avec son droit » ; mesuré dans un
          vrai Grist à trois comptes, `labo/run-liens-espaces.mjs`, faits vérifiés 110). C'est le même dossier ou le même fichier, jamais une copie : le lien n'ajoute ni fichier ni octet.
       a. **Un lien est une ligne de `GFS_Placement` sans `Cible`** (comme le marqueur d'un dossier vide), avec deux colonnes de plus : `Lien` (la source : la clé du fichier, ou `dossier:<espace>/<chemin>` ; un dossier
          `dossier:moi:…` marche aussi), `Espace` (l'espace B), `Dossier` (le nom du dossier lié pour un dossier ; le dossier qui reçoit le fichier pour un fichier, vide = la racine), et `Partages` (la liste des
          groupes `#…` dont le lien a **ajouté** la ligne de partage). Les colonnes naissent par « Compléter le partage… » (un document plus ancien passe en « à compléter »).
       b. **Le lien ne donne aucun droit par lui-même : sa création écrit des lignes de partage ordinaires** sur la source, une par groupe de l'espace B, au droit choisi (Lecture ou Écriture ; un seul niveau pour tous
          les groupes de B, à affiner ensuite dans « Partager… » sur l'original, où ces lignes sont des lignes comme les autres). Un groupe qui a déjà un droit plus faible le voit relevé ; un droit plus large (ou
          l'administration) est gardé. Seules les lignes **ajoutées** sont inscrites dans `Partages` et retirées avec le lien : « Retirer le lien » ne retire ni un droit qui existait avant, ni un fichier, ni un autre lien.
          Un seul propriétaire du document crée un lien (comme il active le partage). Un groupe qui n'a aucun membre ou un espace sans groupe : refus dit en clair, rien n'est écrit.
       c. **Tout est calculé par Grist, avec les mêmes verrous que le reste.** `GFS_Vus` (une colonne d'aide de plus sur chaque table de fichiers, formule de Grist) liste, pour chaque dossier de la chaîne du fichier,
          `<espace>/<chemin>` pour chaque lien dont la source est ce dossier ou le fichier lui-même ; le reste du chemin sous le dossier lié est gardé (sous-dossiers). `GFS_Lecteurs` et `GFS_Ecrivains` sont ceux des partages
          ordinaires : une personne ne lit que les fichiers où elle a un droit, donc ne voit une copie du lien que pour ceux-là. Un éditeur qui forge un lien, retire un lien, change ou retire la ligne de partage
          posée par le lien, réécrit `GFS_Vus` ou ajoute une colonne au placement est refusé par Grist (placement réservé aux propriétaires, partages valides seulement s'ils viennent d'un propriétaire, structure fermée).
       d. **L'explorateur** ajoute, après le rangement direct (`applyLinks`, après `applyDirect`), une copie de chaque fichier pour chaque espace que la personne lit : même clé, même ligne (`space: null`,
          `linked: { space }`), donc toute action par clé (ouvrir, partager, corbeille) agit sur le vrai fichier. L'original est caché à la racine de « Moi » pour qui n'est pas son auteur (un éditeur qui reçoit le lien n'a pas
          à voir, dans « Moi », des fichiers qui ne sont pas à lui) et reste visible pour son auteur. Menu d'un dossier : « Lier dans un espace… » (trois fenêtres du widget : l'espace, le nom du dossier lié ou le
          dossier de réception du fichier, le droit) ; menu d'un dossier lié : ouvrir, « Retirer le lien » (une question dit que rien n'est supprimé) ; renommer, déplacer et partager sont grisés avec leur raison
          (`slink.fixed`, `share.folder.link`).
       e. **Refus dans le code** : rien ne se range ni ne se crée dans un dossier lié (`ex.linkTarget`) ; un dossier lié ne se renomme, ne se déplace, ne se supprime ni ne se partage (la source se travaille dans son espace) ;
          le marqueur d'un dossier vide ignore les lignes de lien ; le même lien (même source, même espace, même nom) deux fois est refusé (`exists`) ; lier un dossier dans son propre espace est refusé dès le choix de l'espace (`sameSpace`), avant les autres questions.
       f. **Limites** : trois questions pour créer un lien ; le niveau est commun aux groupes de B ; une personne qui est dans A et dans B voit deux entrées (l'original et le lien) ; un fichier sans auteur
          (`GFS_Auteur` vide) n'est jamais caché à la racine de « Moi » ; un dossier d'espace, source d'un lien, ne se renomme ni ne se déplace (refusé avec sa phrase, `ex.spaceFolderFixed`), mais un dossier de « Moi » source d'un lien ou partagé se renomme et se déplace en gardant le lien et les partages, qui portent le numéro de sa ligne d'état (point 13.n.g ; il ne se supprime pas tant qu'un lien le montre) ; la source d'un lien n'est pas
          vérifiée à la lecture (un lien dont la source a disparu ne montre rien).
    p. [T] **Un fichier = un fichier : un dossier de « Moi » partagé ou lié emporte tous ses fichiers, quelle que soit leur app, et l'auteur d'un fichier s'écrit dès son import (11/12).** Retour du porteur : « je partage un dossier personnel en
          mode lecture dans un espace, le dossier apparaît mais pas les fichiers dedans » ; puis « même en créant un nouveau fichier de PP+ dans le dossier il n'apparaît toujours pas » et « un fichier = un fichier quel que soit son type ».
          Choix sur la carte « Comment donner un auteur aux fichiers qui n'en ont pas ? » : **« Auteur dès l'import, anciens attribués »**. Mesuré dans un vrai Grist 1.7.19 à deux comptes (un propriétaire, un éditeur du groupe de l'espace), à 700 × 400,
          à la vraie souris, en français clair puis en anglais sombre : faits vérifiés 304. Deux causes, indépendantes l'une de l'autre :
       a. **Cause 1 : un fichier sans auteur ne suit aucun dossier de « Moi ».** Le dossier d'un fichier (`GFS_Dossier`, `GFS_Folder`) est celui que **son auteur** lui a donné ; sans auteur, la formule rend « » et ni `GFS_Ids` ni `GFS_Vus` ne
          suivent un partage ou un lien de dossier. Un fichier importé avant que GFS connaisse l'adresse de la personne (document neuf : l'import précède la première ligne de rangement, `Auteur` reste vide) n'avait donc ni auteur ni dossier :
          le dossier lié se montrait, vide, et le fichier traînait à la racine de « Moi » de tout le monde.
       b. **L'auteur dès l'import.** La table des PDF naît avec `GFS_Author` (`stampColumn`, `filesTableColumns`, `js/files/gfs-files.js` : la même formule déclenchée `user.Email` que celle du partage, `isFormula: false`, `recalcWhen: 0`), que Grist
          écrit à la création de la ligne, avant et sans que GFS connaisse l'adresse ; `filesColumns` (les colonnes que Sync+ envoie, `rights-plan`, `share-folder`) ne change pas. Une table **d'avant** la reçoit au premier PDF ajouté (`FilesStore#stamp`,
          après la décision de la personne : renoncer n'écrit rien) : la colonne naît en formule `$Auteur`/`$Author` puis devient la colonne déclenchée (`OwnTable.addColumn(id, présentes)`, `backfill` : mesuré le 09/11, les valeurs restent). Seul un
          propriétaire change le schéma : pour un éditeur l'ajout échoue sans bruit et le fichier s'ajoute comme avant. Les tables des apps reçoivent la leur avec le partage (inchangé) ; l'activation du partage n'ajoute pas une seconde colonne.
       c. **Les anciens, par un propriétaire** (`js/sharing/authorless.js`, `authorless-control.js`, `manage-authorless.js`, `manage-gestures.js`, textes `i18n-authorless.js`). « Gérer les partages… > Options > Fichiers sans auteur » : « Attribuer les fichiers
          sans auteur… » lit les tables de fichiers du document (celles des PDF et des apps ; **jamais l'annuaire**, un annuaire principal reste ouvert à tous ; jamais les lignes de réglages qu'une app déclare par `exclure`), dit combien et à quelle
          adresse (la fenêtre de question), puis écrit en **une** écriture par table `GFS_Author` (et `Auteur`/`Author`, la colonne affichée des PDF, quand elle est vide) à l'adresse de la personne ; elle l'apprend par la sonde du rangement si GFS ne la
          connaît pas encore. Quand rien n'est à attribuer, le clic le dit (« Tous les fichiers ont un auteur »), sans rien demander. **Après un lien ou un partage d'un dossier de « Moi »** (`LinkControl.open`, `ShareControl.add`), une proposition
          « Fichiers sans auteur dans « <dossier> » » (propriétaire seulement ; les fichiers de ce dossier et de ses sous-dossiers que l'explorateur montre, jamais ceux d'un espace, d'une copie de lien ou donnés par adresse) : « Attribuer à mon nom » ou
          « Plus tard » (ne se redemande pas pour ce dossier pendant la page ; le bouton des Options reste). La phrase du résultat se dit **après** la fenêtre : posée avant, elle couvrait ses boutons à 700 × 400. Les droits déjà donnés ne changent pas (les
          lignes `@tous` posées à l'activation pour les fichiers d'avant restent) ; l'auteur devient le propriétaire qui le demande : la question le nomme.
       d. **Cause 2 : le rangement que l'app tient elle-même.** Publipostage+ déclare `rangement.ecriture` (2.4) : GFS écrit le dossier d'un modèle dans **la table de l'app** (`Publipostage_PreferencesModeles`, `js/files/app-filing.js`), qui fait foi devant
          `GFS_Filing` (`appFirst`). La formule de `GFS_Folder` ne lisait que `GFS_Filing` : un modèle rangé chez l'app n'avait jamais de dossier, auteur ou non. Elle lit maintenant la table de l'app d'abord (la **première** ligne de l'auteur pour ce fichier,
          comme l'explorateur ; l'identifiant entier se cherche en nombre puis en texte), puis `GFS_Filing` pour un fichier que l'app n'a pas rangé (`js/sharing/app-folder.js`, `appTargets` : `filing` et `exclude` sur la cible). **La table de l'app n'entre
          dans la formule que si elle est là avec ses quatre colonnes** (la règle de `usable`) : une formule qui nomme une table absente ne se recalcule jamais quand elle arrive. Une table d'app qui arrive **après** l'activation, ou un document partagé avant
          ce lot, passe par « Renforcer le partage… » (`appFolderStep`, la protection `appfolder`, une `ModifyColumn` de `GFS_Folder` par table ; la question la dit). Aucun texte libre n'entre dans la formule (les noms passent `isIdent`).
       e. **Limites** : un fichier d'app dont la table de rangement n'existe pas encore (rien n'est rangé chez l'app) suit `GFS_Filing` comme avant ; un dossier créé **seulement** dans l'app (sans ligne d'état dans `GFS_Filing`) n'a pas d'identité pour un
          partage ou un lien (inchangé) ; « Partager dans un autre document » (Sync+) et « Partager un dossier » vers un autre document ne portent que les PDF (`share.other.why.pdf`, `skippedInFolder`) ; un fichier sans auteur qu'un **éditeur**
          avait importé devient celui du propriétaire qui l'attribue (la question le dit) : un propriétaire ne peut pas deviner à qui il était.
       f. **La remise en ordre à l'ouverture, sans question ni phrase** (11/12, retour du porteur : « j'aimerais que ça soit bien plus fluide » ; carte « Attribuer les fichiers sans auteur à ton nom, sans te demander ? » : **« Sans question, avec une phrase »**,
          puis « donc ok sans message » : aucune phrase non plus ; GFS n'est déployé que chez lui). `js/sharing/upkeep.js` (les lectures légères), `upkeep-control.js` (`UpkeepControl.once()`, appelé par `RightsControl.resume` à chaque affichage de
          l'explorateur, une fois par ouverture). Environ 2,5 s après la liste, **pour le propriétaire seul** (`isOwner` prouvé), quand le partage est activé (`GFS_Shares`) et que l'écriture est permise (`writeBlock` : ni lecture seule, ni noms d'avant, ni document
          plus récent) : (1) `appFolderPlan` (`sharing-model.js`) : une `ModifyColumn` de `GFS_Folder` par table que son app range elle-même, quand la formule n'est pas celle que GFS écrirait aujourd'hui ; (2) une lecture légère par table de fichiers
          (`SELECT COUNT(*) … WHERE TRIM(COALESCE("GFS_Author", '')) = ''`, hors les lignes que `exclure` déclare, jamais la table en entier ; refusée ou coupée : rien n'est compté, le bouton des Options reste) ; s'il y en a, `AuthorlessControl.assign()` attribue
          à l'adresse du propriétaire (le plan de `authorless.js`, une écriture par table), puis relit les fichiers de l'explorateur. **Rien ne s'affiche** (ni fenêtre, ni phrase) ; un échec ne se dit que dans la console. Rien d'écrit pour un éditeur, un lecteur,
          un partage non activé, un document en lecture seule. « Gérer les partages… > Options » (« Renforcer le partage… », « Attribuer les fichiers sans auteur… ») reste le seul endroit où le propriétaire règle le partage à la main.
       g. **Rien à demander aux apps ni au kit** : tout vient du manifeste (`fichiers[].table` et `exclure` pour les fichiers sans auteur, `rangement.ecriture` pour le dossier). Une app qui n'a pas de rangement à elle (Grist-BI, Calendrier, Form+) est couverte par
          `GFS_Filing` ; seule Publipostage+ déclare `rangement.ecriture`. Une app qui en déclarerait un autre est reprise de la même façon.
       h. **Piège de la mise à jour des noms de GFS** (mesuré dans un vrai Grist 1.7.19, `labo/run-remise-en-ordre.mjs` ; faits vérifiés 308) : `rewriteFormula` (`js/files/gfs-names.js`) réécrit `r.<ancien nom>` en nom d'arrivée sur toute formule d'aide, sous l'idée que `r` boucle sur `GFS_Filing`.
          La boucle de la table de l'app s'appelait aussi `r` : dans un document dont la table de l'app porte encore ses noms d'avant (`Publipostage_PreferencesModeles`, colonne `Utilisateur`), `r.Utilisateur` devenait `r.User` à l'ouverture, la formule tombait en erreur et
          le dossier des modèles revenait vide. **La boucle de la table de l'app s'appelle `own`** (`appFolderLines`), jamais `r`, `p` ni `l` ; `appFolderStep` compare la formule à celle que GFS écrirait (au blanc près) et non plus à la seule présence de la table de l'app :
          une formule d'avant, ou abîmée, est reprise.
    q. [T] **« Personnes » : voir tout ce qu'une personne a dans le document (22/12, demande du porteur : « un endroit où l'on puisse, en tant qu'admin, choisir un user et voir tous les groupes
       auxquels il a accès, espaces et "partagé avec moi" qui pointe sur lui »).** Lot 1 sur 3 (le lot 2 retire et remplace, le lot 3 transfère : rien de cela n'est écrit ici). Un onglet de plus dans
       « Gérer les partages… » (`js/sharing/people-window.js`, le modèle `people-model.js`, la lecture `people-control.js`) ; **il ne calcule aucun droit et n'écrit rien** : il lit les lignes que
       l'écran des partages lit déjà, plus les fichiers (auteur, dossier) et les règles écrites à la main. Pour une adresse choisie (liste avec recherche : adresses connues, annuaire, ou tapée) :
       **ses groupes** (saisi dans GFS, lu d'une table, lu de l'organigramme, avec le nombre d'accès qu'ils ouvrent), **ses espaces** (le droit, d'où il vient : l'adresse, un groupe nommé, un groupe
       qu'on ne peut pas nommer avec ses candidats, l'exception posée, les dossiers donnés), **ses partages reçus** (fichier, dossier, dossier de « Moi », le document ; de qui, jusqu'à quand), **ce
       qu'elle a créé** (fichiers, où ils sont rangés, combien sont donnés) et **ce qu'elle a donné** (les lignes écrites en son nom, qui se déplient) ; en dessous, **ce que GFS ne voit pas et ne change
       pas** (son accès au document dans Grist, les règles écrites à la main qui citent son adresse, listées sans jamais être modifiées, ses données dans les apps). Pas de lien « Ouvrir dans Grist » (refusé
       le 04/12). Qui voit quoi : le propriétaire tout ; **un administrateur du document** (ligne `*` en `admin`) lit toutes les lignes mais ni les adresses des groupes ni les noms d'espaces (clé
       à la place) ; **un administrateur d'espace** ne lit que les lignes posées sur ses espaces (et celles de leurs dossiers, `dossier:<clé>/…`, depuis le 23/12 : point t ; avant, `AdminsTarget` comparait la cible à elle-même seule), les
       groupes en nom seulement : la fenêtre le dit, et dit « ne se lit que des administrateurs du document » là où « aucun » serait faux (reçus, donnés), jamais un zéro inventé. Un éditeur sans rôle
       n'a pas l'onglet. Le partage non activé garde son geste « Activer ». Essais : `test/people-*.test.mjs` (modèle, lecture, fenêtre), `test/personnes-firefox.mjs` (700 × 400, vraie souris,
       clair/sombre, FR/EN), `labo/run-acces-personne-lecture.mjs` (vrai Grist 1.7.19, 7 comptes : faits vérifiés 348).
    r. [T] **« Personnes » : retirer, remplacer (lot 2 sur 3, 22/12 ; suite du point q, même demande : « un moyen de supprimer, remplacer par qqun d'autre »).** Les lignes de l'onglet ont des gestes
       (`js/sharing/people-buttons.js` pour les boutons, `people-actions.js` pour ce qu'ils font, `people-plan.js` pour les lignes à écrire, pur) : **Retirer** et **Remplacer par…** sur une ligne
       d'espace, de dossier de l'espace ou de partage reçu écrite à l'adresse de la personne ; **Retirer du groupe** et **Remplacer par…** sur un groupe saisi dans GFS (les propriétaires seuls : eux
       seuls écrivent `GFS_Groups`) ; pour un accès qui passe par un groupe, **Comment retirer ?** déplie trois façons (la retirer du groupe, écrire l'exception « Aucun accès ici », ne rien changer) ;
       un administrateur d'espace, qui ne lit pas les adresses des groupes, a **Exception : aucun accès ici** (grisé quand une exception existe : « Retirer l'exception » la défait) et **Demander à un
       propriétaire…** (un message prêt dans la messagerie de la personne, jamais envoyé d'ici). **Un geste qu'on n'a pas le droit de faire est grisé, avec sa raison dite dans le pied au clic** :
       groupe lu d'une table, groupe qui suit un poste (le poste se change sur la fiche de la personne), rôle trop faible. Le groupe de l'organigramme ne s'écrit pas ici : « Ouvrir l'annuaire sur ce niveau ».
       **Remplacer = `UpdateRecord` de `Person`** : la ligne garde son numéro, son auteur (jamais réécrit), son droit, sa fin et son droit de télécharger ; si l'autre personne a déjà une ligne sur la même
       cible, elles se fondent (le droit le plus fort, la fin la plus lointaine, le téléchargement si l'une l'avait) et l'ancienne ligne part ; une ligne « Aucun accès » ne se transfère pas d'un côté
       seulement (listée comme conflit). Retirer l'administration de quelqu'un rend sans effet ce qu'il a donné (`Valid`) : la question le **compte** avant d'écrire. Chaque geste **relit la ligne au geste**
       (changée entre-temps : rien n'est écrit, la personne est relue), dit en une question du widget ce qui va s'écrire, puis écrit en **une** `applyUserActions`. Essais : `test/people-plan.test.mjs`,
       `people-actions.test.mjs`, `people-window.test.mjs`, `test/personnes-firefox.mjs` (les gestes à la vraie souris, la question dans la page, clair/sombre, FR/EN), `labo/run-acces-personne-ecriture.mjs`
       (vrai Grist 1.7.19, 7 comptes : faits vérifiés 351).
    s. [T] **« Personnes » : tout transférer, tout retirer, revenir en arrière (lot 3 sur 3, 22/12 ; suite des points q et r, même demande : « tout migrer d'un coup vers qqun d'autre »).** Trois gestes en bas
       de l'onglet (`js/sharing/people-transfer-row.js`) : **Tout transférer à…**, **Retirer tous ses accès…** et **Dernières reprises (N)**, grisés avec leur raison pour qui n'est pas propriétaire (seuls les
       propriétaires écrivent l'auteur des fichiers et le rangement de « Moi » : faits vérifiés 352). Le plan est pur (`js/sharing/transfer-plan.js`, `transfer-ops.js`) : il dit **tout ce qui s'écrit** et
       de quoi l'aperçu parle. **Ce qui passe à l'autre personne** : ses lignes de partage (`Person` ; une ligne que l'autre a déjà sur la même cible se fond, le droit le plus fort, la fin la plus lointaine ; une
       exception « Aucun accès » d'un seul côté reste et se liste), son adresse dans les groupes saisis dans GFS (remplacée, ou retirée si l'autre y est déjà), les fichiers qu'elle a créés (`GFS_Author`, et
       l'auteur affiché d'un PDF de GFS quand c'était le sien), son rangement de « Moi » (`GFS_Filing.User`) et les partages de ses dossiers de « Moi » (la cible `dossier:moi:<adresse>/…` change d'adresse ; celle par
       numéro de ligne, `//numéro`, garde son numéro, ou suit le dossier de l'autre quand les deux se fondent). Un dossier de même chemin chez l'autre **se fond** (rien n'est écrasé) : le dossier « Reprise de … »
       de la maquette n'est pas fait (un dossier rangé par une app et le numéro des partages s'y perdaient). Un partage de dossier de « Moi » écrit par un éditeur est **repris au nom de qui fait la reprise**
       (`Author`, `AuthorAccess`, qu'un propriétaire écrit) : sans cela il ne vaudrait plus. **Ce qu'elle a donné** (les lignes dont elle est l'auteur) : « Les laisser » ou « Les retirer » ; ce que « Les laisser »
       rendrait sans effet se dit avant. **« Retirer tous ses accès »** : mêmes lignes et groupes, ni fichiers ni destinataire (ses fichiers restent à elle : un accès n'est pas un auteur). **Ne change pas, à faire
       ailleurs** (listé, jamais caché) : les groupes lus d'une table, de l'organigramme ou d'un poste, les exceptions, ses favoris et dossiers suivis, ses règles d'accès écrites à la main, son accès dans Grist,
       sa fiche d'annuaire, ses données dans les apps ; GFS **ne peut pas vérifier** que l'autre a accès au document dans Grist (l'aperçu le dit). **Une seule `applyUserActions`** : le plan, plus la ligne
       `@reprise` de `GFS_Filing` (propriétaire seul : lit et écrit) qui garde l'état d'avant de chaque cellule et de chaque ligne retirée, plus le retrait de la plus ancienne au-delà de dix ; au-delà de 4 000 lignes
       à changer la reprise s'écrit sans retour en arrière (l'aperçu le dit) ; la table ou la colonne de rangement manquante se demande **à l'écriture**, pas avant l'aperçu. Au clic sur « Écrire » le contrôleur
       **relit et recalcule le plan** : s'il diffère de l'aperçu, rien n'est écrit, l'aperçu se redessine (« Le document a changé »). Le compte rendu est **relu dans Grist** (partages directs, groupes saisis,
       fichiers créés, avant → après, pour chaque personne), pas calculé. **Revenir en arrière** (compte rendu, ou « Annuler cette reprise » de la liste des dix dernières, après une question) : une cellule revient
       seulement si elle vaut encore ce que la reprise y a écrit (sinon elle reste, et la phrase le dit : retour partiel) ; une ligne retirée se remet **sous son numéro** (Grist l'accepte quand il est libre, sinon un
       autre) avec son auteur et son accès d'origine (fait 55). Essais : `test/transfer-plan.test.mjs`, `transfer-control.test.mjs` (moteur de tables `test/fake-doc.mjs`), `test/personnes-reprise-firefox.mjs` (700 × 400,
       vraie souris, clair/sombre, FR/EN), `labo/run-acces-personne-reprise.mjs` (vrai Grist 1.7.19, 7 comptes : faits vérifiés 352).
    t. [T] **Un administrateur d'espace gère aussi les partages des dossiers de son espace (23/12 ; suite des points q à s : le défaut voisin signalé le 22/12, corrigé sur le choix du porteur « Oui, corriger maintenant »).** Les deux formules de `GFS_Shares` qui disent qui administre une cible, `AdminsBase` (qui rend une ligne valable) et `AdminsTarget` (que la règle `+RUD` des administrateurs lit), comparaient la cible d'une ligne à elle-même et à `*` : l'administrateur de l'espace `<k>` ne lisait ni n'écrivait aucune ligne `dossier:<k>/…`, alors qu'il administrait déjà les fichiers rangés dans cet espace (la chaîne des droits, `GFS_Calc`, compte l'espace avant ses dossiers). Elles comptent maintenant, pour une cible `dossier:<k>/…`, la ligne d'administration de `espace:<k>` en plus (`js/sharing/admins-step.js`, `adminKeysLines` : la liste `keys`, au plus trois cibles : la cible, `*`, l'espace du dossier). **Jamais** un dossier de « Moi » (`dossier:moi:…` n'a pas d'espace) ni un dossier d'un autre espace ; l'administration d'un dossier ne vaut pas encore pour ses sous-dossiers (pas demandé). L'écran « Personnes » suit : `inScope` et `canWriteLine` (`js/sharing/people-model.js`, `people-plan.js`) comptent les lignes `dossier:<k>/…` des espaces administrés (« Retirer », « Remplacer par… » sur les dossiers de son espace, comme sur l'espace) ; la phrase des limites ne dit plus « les dossiers de vos espaces ». **Un document déjà partagé** reprend les deux formules à **« Renforcer le partage… »** (onglet Options de « Gérer les partages » ; `adminsStep` de `hardeningPlan`, `hardening: ['admins']`) : deux `ModifyColumn` sur des colonnes d'aide de GFS, la question le dit (`rights.ask.sharing.harden.admins`), rien d'autre n'est touché ; une formule qu'on ne lit pas, ou une table aux noms d'avant l'anglais, n'est pas jugée ; **pas en silence** à l'ouverture (contrairement à `GFS_Folder`, point p) : cela élargit un droit, la personne le sait. Un partage activé après ce jour a les formules d'emblée. Essais : `test/admins-step.test.mjs`, `people-model.test.mjs`, `people-plan.test.mjs`, `labo/run-acces-dossiers-espace.mjs` (vrai Grist 1.7.19, sept comptes : avant, la reprise, après, la vraie fenêtre, la perte de l'administration : faits vérifiés 354). **La cible d'une ligne ne se déplace pas (même jour, choix du porteur « Oui, corriger maintenant »)** : un administrateur d'espace changeait la **cible** d'une ligne qu'il administre (aucune règle ne la gardait) : posée sur `*`, avec la personne et le droit dans la même action, il se donnait l'administration du document (mesuré sur une ligne d'espace, donc déjà possible avant le point t). Une règle de colonne sur `GFS_Shares.Target` (`frozenTargetRules`, `js/sharing/hardening.js`) : `user.Access not in [OWNER] and rec.AuthorOwner` → `-U` : **la cible d'une ligne que des propriétaires ont écrite ne change que par un propriétaire**. Le geste normal (changer la personne ou le droit, retirer, poser) ne touche pas `Target` : rien ne change pour lui ; la ligne qu'un administrateur a écrite lui-même se déplace (hors de son périmètre elle ne vaut plus, `Valid`) ; une personne qui fait passer la ligne de partage de son dossier de « Moi » de son chemin à son numéro de ligne (`js/sharing/folder-identity.js`) le peut toujours (sa ligne n'est pas d'un propriétaire). Posée avec le partage (avant la règle `*`, comme celle de l'auteur) ; **un document déjà partagé la reçoit à « Renforcer le partage… »** (`targetStep` de `hardeningPlan`, `hardening: ['target']`, `rights.ask.sharing.harden.target`), comme les formules : une question, pas en silence. Essais : `test/target-guard.test.mjs`, `labo/run-acces-cible-gardee.mjs` (vrai Grist : avant, la reprise, après).
14. [D] **Les trois protections que l'audit du 25/11 a trouvées manquantes autour des fichiers** (défauts 1, 4 et 5 ; demande du porteur du 04/12 : « Les 8 défauts de droits du partage relevés le 25/11 ne sont toujours pas corrigés … à corriger » ; lot 1, `js/sharing/hardening.js`, `js/sharing/rules-notes.js`, `js/files/trash-table.js`). Des règles seules, aucune colonne d'aide de plus : rien ne change à l'écran de celui qui n'a rien à cacher.
    a. **La corbeille des fichiers d'app (`GFS_Trash`)** : quatre règles posées avec le partage, dans l'ordre : les propriétaires font tout (`+CRUD`) ; chacun lit et retire les entrées qu'il a mises (`rec.DeletedBy` égal à son adresse, `+RD`) ; un éditeur n'y met une entrée qu'à son nom (`newRec.DeletedBy`, `+C`) ; le reste est refusé (`-CRUD`). Avant, tout membre du document, lecteur compris, lisait l'instantané complet d'un modèle privé supprimé et un éditeur vidait la corbeille des autres (point 12 : « privé par défaut », enfin tenu). Une table `GFS_Corbeille` d'un document d'avant l'anglais n'en reçoit pas une seconde (ses noms passent d'abord) ; une table qui porte déjà des règles d'un autre auteur est laissée.
    b. **L'identifiant d'un fichier de GFS ne change pas** (`FileId` de `GFS_Files`, `-U` pour qui n'est pas propriétaire ; la création reste permise : le fichier neuf a son identifiant). Seule la table des PDF de GFS : une app tient ses jetons. Un éditeur qui pouvait écrire le fichier le déplaçait dans un espace ou le faisait disparaître pour les autres.
    c. **Une ligne de partage qui n'est pas valable est refusée à la création** : la règle de création des lignes de `GFS_Shares` finit par `and newRec.Valid` (une colonne-formule se lit sur `newRec` : mesuré). Sinon la ligne se réveillait quand un propriétaire nommait son auteur administrateur.
    d. **Où elles se posent** : « Activer le partage » les pose avec le reste (la question les dit : la corbeille, l'identifiant) ; un document déjà partagé les rattrape par « Gérer les partages… » > Options > « Renforcer le partage… » (grisé, jamais masqué, quand tout est posé, avec sa raison), et par « Mettre à jour le partage », qui rend le même plan (`planSharing`, `hardening`, `onlyHardening` : la question dit « Renforcer le partage de ce document ? » quand des protections seules manquent : celles-ci et celles des points 15 et 16). Un second passage ne trouve plus rien. Un propriétaire défait toute règle en un appel : rien ne verrouille un autre propriétaire.
    e. [M] **Mesuré** dans un vrai Grist 1.7.19 (Docker, une session par personne, 2 propriétaires, 2 éditeurs, 1 lecteur) : le document neuf et le document d'avant rattrapé donnent les mêmes 58 cas conformes ; le témoin, le document d'avant sans le rattrapage, montre les 9 défauts de l'audit. Par l'interface de GFS (page complète, 700 × 400, vraie souris, français clair, anglais sombre) : l'activation neuve pose les règles et la table, le bouton rattrape un document d'avant et se grise ensuite, la fenêtre se rouvre sur « Options », la console ne dit rien. Sous Firefox : `test/partager-firefox.mjs` (la section et son bouton, clair et sombre, français et anglais).
    f. **Ce que ce lot ne fait pas** (la suite de la demande du 04/12, un lot à la fois) : les lignes de partage retirées à la suppression (défaut 2 : point 15), les fichiers reçus d'un autre Grist et les listes d'adresses (défauts 7 et 3 : point 16), les anciens propriétaires (défaut 6, étude d'abord). Le doublon d'identifiant (défaut 4b) ne se refuse pas par une règle : Grist n'en laisse pas lire d'autres lignes.
15. [D] **Un fichier qui part à la corbeille emporte ses lignes de partage** (défaut 2 de l'audit du 25/11 ; choix du porteur, 04/12 : « Retiré, le fichier revient privé » ; `js/sharing/file-shares.js`, `js/files/trash.js`). Grist redonne le numéro de la dernière ligne supprimée à la ligne suivante : sans cela, le fichier que quelqu'un crée ensuite héritait des partages de l'ancien (mesuré : un groupe lisait le brouillon privé d'un éditeur).
    a. **Le geste** : quand GFS met un fichier à la corbeille (tous les gardiens : PDF de GFS, fichiers d'app), ou constate qu'il n'est plus dans la table de l'app, il retire dans un seul lot les lignes de `GFS_Shares` dont la cible est la clé du fichier (`<app>:<identifiant>`), après la mise à la corbeille. La phrase le dit (« … est à la corbeille. 2 partages sont retirés. »). Un fichier que l'app ne ferme pas (`declined`) garde ses partages : rien n'est à la corbeille.
    b. **Restaurer** rend le fichier **sans partage** (un accès que personne n'a relu ne se rouvre jamais tout seul) ; « Supprimer pour de bon » et « Vider la corbeille » n'y touchent plus. Garder les partages dans l'entrée de la corbeille et les rétablir est possible plus tard (la copie JSON de la ligne peut les porter) : à décider et à mesurer, rien n'est codé.
    c. **Qui peut** : qui n'administre pas le fichier ne peut pas retirer les lignes d'un autre (Grist refuse, le fichier part quand même, la console avertit, le nombre dit 0). Dans ce cas la fenêtre de reprise du numéro reste ouverte jusqu'au ménage d'un propriétaire : un ménage des lignes orphelines n'est pas codé (il retirerait un partage valable si une app n'était pas lue : à décider).
    d. [M] **Mesuré** dans un vrai Grist 1.7.19 (propriétaire, deux éditeurs, interface de GFS, 700 × 400, vraie souris, français clair et anglais sombre) : le modèle privé partagé à un éditeur est mis à la corbeille, la phrase dit « 1 partage est retiré », la ligne est partie ; un autre éditeur crée un modèle qui reprend le même numéro et le premier éditeur ne le lit pas. Le témoin (la ligne remise à la main) montre l'ancien défaut.

16. [D] **Les fichiers reçus d'un autre Grist et les listes d'adresses ne se lisent plus de tout le document** (défauts 7 et 3 de l'audit du 25/11 ; choix du porteur, 04/12 : « Les propriétaires seulement » pour les arrivées, « Cacher les refusés et les lecteurs » pour les adresses ; `js/sharing/hardening.js` : `receivedStep`, `listsStep` ; `js/sharing/received-protect.js`, `js/sharing/received-table.js`). Deux protections de plus, que « Renforcer le partage… » dit en clair (`received`, `lists`).
    a. **Les fichiers reçus** (`GFS_Received`, `GFS_Received_2`…, et `GFS_Recus*` d'avant l'anglais) : trois règles, dans l'ordre : les propriétaires font tout (`+CRUD`) ; une ligne **acceptée** (la marque de la table : `Accepted`, ou `Accepte` d'avant) est lue (`+R`) par qui a une adresse et n'est pas dans la colonne `GFS_Denied` de la ligne ; le reste est refusé (`-CRUD`). Une arrivée en attente, ou refusée, n'est donc lue ni répondue que des propriétaires ; **personne d'autre qu'un propriétaire ne modifie, n'ajoute ni n'efface une ligne reçue** (le moteur de Sync+ ne tourne que chez les propriétaires). Les marques manquantes et la colonne `GFS_Denied` s'ajoutent à la table reçue dans la même écriture (additif ; une table qui porte déjà ses marques n'en reçoit pas).
    b. **La colonne `GFS_Denied`** (formule) : les adresses de qui a « aucun accès » sur tout le document (`GFS_Shares`, cible `*`), directement ou par un groupe ; jamais une catégorie. Elle lit les tables des partages et des groupes : une table de partage d'avant l'anglais (sans `PersonL`, `Valid`, `Active`) ne la reçoit pas, les tables reçues attendent la mise à jour des noms.
    c. **Les listes d'adresses** (`GFS_Readers`, `GFS_Denied`, `GFS_Folder`, `GFS_Ids`, `GFS_Calc`, `GFS_Cats` ; noms d'avant l'anglais pris dans `target.set`) : une règle de colonnes par table de fichiers (celle de GFS et celles des apps que le plan retient), `-R` pour qui n'est pas propriétaire. **Ce qui reste lu** : `GFS_Writers`, `GFS_Admins`, `GFS_CatsWrite`, `GFS_Author`, `GFS_Direct`, `GFS_Seen` : l'explorateur y lit de quoi griser les gestes et ranger les fichiers (« Grisé, jamais masqué » : un éditeur voit encore les mêmes fichiers, avec les mêmes gestes). Un lecteur ne lit donc plus les adresses des autres lecteurs, des personnes refusées, ni le dossier privé de l'auteur.
    d. **Où elles se posent** : avec l'activation et « Renforcer le partage… » (le plan du partage, comme le point 14) ; **et à la réception** : `accept()` (`js/sharing/share-receive-flow.js`) pose les règles de la table qui vient d'arriver, après le mot qui permet de reprendre si Grist recharge ; la reprise à l'ouverture de la page par un propriétaire (`resumeSharing`) pose celles d'une table reçue qui n'en a pas, après les marques, et laisse la reprise de la réception à l'ouverture suivante quand Grist recharge. Sans partage activé (pas de table des partages), rien ne se pose : la colonne des refus n'aurait rien à lire.
    e. [M] **Mesuré** dans un vrai Grist 1.7.19 (Docker, une session par personne : 2 propriétaires, 2 éditeurs, 1 lecteur, 1 éditeur sans accès) : 35 vérifications conformes, le témoin (sans les règles) en montre 15 défauts ; par l'interface de GFS (700 × 400, vraie souris, français et anglais, clair et sombre) : l'onglet « Options » et la question disent les deux protections et tiennent dans la fenêtre, le bouton rattrape un document d'avant et se grise, l'éditrice voit les mêmes fichiers qu'avant et pas l'arrivée en attente, la console ne dit rien. **La réception de bout en bout** (`labo/run-recevoir-reprise.mjs`, `LAB_RECEIVER_SHARED=1`, faits vérifiés 250) : un document déjà partagé accepte un partage, Grist recharge la page à la pose des règles, la fenêtre reprend sur le lien, le fichier arrive chez le propriétaire ; une réception d'avant reçoit ses règles à la réouverture de la page.
    f. **Limites** : aucun ménage des lignes orphelines (point 15.c) ; une table reçue n'est protégée que si le partage est activé (et sa table d'avant l'anglais, une fois les noms passés) ; qui a déjà lu une arrivée avant la protection l'a lue (rien ne défait une lecture) ; une table reçue qui porte déjà une règle d'un autre auteur est laissée ; l'instance de la DINUM n'est pas mesurée.
17. [D] **Un fichier ne prend pas le numéro d'un autre** (défauts 4b et 8 de l'audit du 25/11 ; `js/sharing/duplicates.js`, `fileRuleParts().dup` et `rulesActions` (`into`, `before`) de `js/sharing/sharing-model.js`, `js/sharing/hardening.js`) : un éditeur qui lisait un fichier pouvait ajouter une ligne au même identifiant (`FileId` pour les PDF de GFS, le jeton d'une app) ; la copie prenait en apparence son rangement et ses partages, et l'envoi de Sync+ la faisait partir chez un autre document comme un fichier de l'envoyeur.
    a. **La colonne `GFS_Dup`** (formule, `Bool`) sur chaque table de fichiers qui porte son identifiant dans une colonne (`target.id` : les PDF de GFS et les tables d'app dont le manifeste déclare `colonnes.id` autre que `id`) : vraie quand une autre ligne de la table porte le même identifiant, jamais sur un identifiant vide. Une table dont l'identifiant est le numéro de ligne n'a ni colonne ni règle (un numéro de ligne est unique par construction). Elle ne compte pas parmi les colonnes d'aide (`HELPERS`) : un document déjà partagé la reçoit à « Renforcer le partage… » sans que ses tables soient reposées.
    b. **La règle de refus** : `user.Access not in [OWNER] and newRec.GFS_Dup` → `-C`, **première règle de la table entière** (devant les propriétaires, les administrateurs et la création). Un lot qui contient un doublon est refusé en entier ; un propriétaire n'est jamais bridé ; la règle de création à son nom est inchangée. **La place compte** (mesuré, point e) : plus loin dans la liste, ou sous la forme d'une clause `and not newRec.GFS_Dup` ajoutée à la règle de création, la règle ne refuse rien. Le résumé de l'index des noms (§ « L'index des noms », 26/11) ne la recopie pas (il n'a pas la colonne et on n'y crée rien).
    c. **Une table d'app qui tient ses jetons** (l'app peut les réécrire) : une règle sur sa colonne d'identifiant, `user.Access not in [OWNER] and newRec.GFS_Dup` → `-U` : un non-propriétaire n'écrit pas un jeton déjà pris. L'identifiant d'un PDF de GFS ne change jamais (point 14) : pas de règle de plus.
    d. **Où ils se posent** : avec l'activation (la colonne naît avec la table, la règle avec les autres) et à « Renforcer le partage… » pour un document déjà partagé (la colonne, **puis** la règle, ajoutée à la ressource de la table devant sa première règle : Grist refuse une règle qui nomme une colonne absente) ; la question dit « un éditeur ne peut plus créer un fichier au numéro d'un autre ». Un second passage ne trouve rien.
    e. [M] **Mesuré** dans un vrai Grist 1.7.19 (Docker, une session par personne : 1 propriétaire, 2 éditeurs, 1 lecteur) : document neuf et document « d'avant » rattrapé par le plan lui-même, 36 vérifications conformes (un éditeur ne crée pas un doublon d'un fichier qu'il lit ni du sien, un lot de 300 fichiers neufs passe, un lot qui contient un doublon est refusé en entier, un fichier au numéro neuf passe, le renommage passe, un éditeur ne prend pas le jeton d'un autre ni par la création ni par la modification) ; le témoin (état d'avant, sans rattrapage) en montre 5 défauts ; par l'interface de GFS (700 × 400, vraie souris, français clair, anglais sombre) : la question d'activation et l'onglet « Options » le disent, « Renforcer » le rattrape, le bouton se grise ensuite, 18 vérifications vertes chacune. **Quatre formes de la règle mesurées** (`k11-variantes.mjs`) : refus `-C` en tête, `-CU` en tête : refusent ; `-U` seul, refus `-C` placé devant la règle de création, clause ajoutée à la règle de création : laissent passer.
    f. **Limites** : les doublons déjà là restent (la règle ne défait rien ; `GFS_Dup` les montre) ; un propriétaire peut encore créer un doublon (il n'est pas bridé : ce sont les mêmes personnes qui administrent) ; une table d'app dont le fichier n'a pas de colonne d'identifiant n'est pas concernée ; un document d'avant l'anglais reçoit la colonne et la règle sous leurs noms neufs (`GFS_Dup` n'a pas de nom d'avant) ; l'instance de la DINUM n'est pas mesurée.
18. [D] **Retirer ce qu'un ancien propriétaire a donné ou s'est donné** (défaut 6 de l'audit du 25/11 ; choix du porteur, 04/12 : « Un écran pour les retirer » ; `js/sharing/former-owner.js`, `js/sharing/manage-former.js`, `ManageControl.formerOwner` de `js/sharing/manage-control.js`). **Le défaut** : une ligne de partage garde le rôle que son auteur avait en l'écrivant (`AuthorAccess`, écrit par Grist, jamais changé ; `AuthorOwner` en découle). Un propriétaire qu'on rétrograde garde donc ce qu'il a donné, et ce qu'il s'est donné (une administration de tout le document, `Target = *`) : devenu éditeur, il lit et change encore les fichiers privés des autres.
    a. **Pas de règle possible** : Grist ne dit pas à GFS qui est propriétaire (le jeton d'un widget ne lit pas `/api/docs/{id}/access` : 403, mesuré) et une règle ne lit pas cette liste. Seule la personne qui rétrograde sait qui l'est devenu.
    b. **L'écran** : « Gérer les partages… > Options > Retirer les partages d'un ancien propriétaire… » (sous « Renforcer le partage… »). La liste avec recherche propose les adresses qui ont écrit au moins une ligne en propriétaire (`AuthorOwner`), avec leur nombre de lignes, la plus nombreuse d'abord ; la sienne porte « vous ». La question dit combien de lignes partent ; une seule écriture (`BulkRemoveRecord` de `GFS_Shares`) retire toutes les lignes que cette personne a écrites en propriétaire, celles qu'elle a données et celles qu'elle s'est données. **Grisé, jamais masqué**, avec sa raison, quand aucune ligne n'a été écrite en propriétaire.
    c. **Ce qui ne change pas** : les fichiers eux-mêmes ; les lignes d'un autre propriétaire (y compris celles qui visent cette personne) ; les lignes que cette personne a écrites quand elle était simple éditeur (leur validité se lit dans les administrateurs du fichier, qui ne comptent plus les siennes).
    d. [M] **Mesuré** dans un vrai Grist 1.7.19 (Docker, une session par personne : 2 propriétaires, 1 éditeur, 1 lecteur) par l'interface de GFS (700 × 400, vraie souris, français clair et anglais sombre, 21 vérifications vertes chacun) : le second propriétaire se donne l'administration de tout le document et partage un fichier privé à l'éditeur ; rétrogradé, il lit toujours le fichier privé et l'éditeur aussi (le défaut) ; l'écran retire ses deux lignes ; ensuite il ne lit plus le fichier, l'éditeur non plus, la propriétaire garde le sien ; la console de la page ne dit rien.
    e. **Limites** : GFS ne sait pas qui est encore propriétaire : un propriétaire en titre peut se retirer lui-même par erreur (la question le dit en clair pour sa propre adresse) ; ce qu'une personne a donné en propriétaire et que d'autres lisent légitimement part avec le reste (on le redonne) ; l'instance de la DINUM n'est pas mesurée.

### 11.8 À mesurer sur le Grist du porteur

Le labo (grist-static 0.1.6) n'a ni lien public, ni téléchargement, ni historique d'actions, ni les messages d'erreur de la page
de Grist, et n'est pas l'instance du porteur. Les dix points sont dans `faits-verifies.md`, 10.10, avec deux ou trois comptes (un
propriétaire, des éditeurs) : session de lien public ou de formulaire publié structure fermée ; texte du refus d'un réglage de
vue ; note d'une règle dans le refus ; rechargements à deux comptes ; qui est vraiment propriétaire ; téléchargement et copie
refusés ; historique des actions ; version de Grist et libellé de la case ; jeton du widget et liste des utilisateurs du
document ; adresse que voient les règles par l'interface et par l'API, ligne-sonde comprise. Chacun peut changer une règle de
11.4, un champ de `contexte.role` (5.2, point 8) ou la preuve du pied (11.4, point 7). Cette section sort de la version 0 quand
ils sont faits. **Faits le 04/11 sur un vrai Grist 1.7.19 (Docker, trois comptes, faits vérifiés 40)** : qui est vraiment propriétaire (la preuve `GET /webhooks`) ; le jeton du widget et la liste
des utilisateurs du document (le jeton n'ouvre pas `/access` : 403 pour tous) ; la version (1.7.19 seule : celle de la DINUM reste à relever). **Pas faits** : le reste, sur l'instance du porteur.

S'y ajoutent les six mesures des liens publics (faits vérifiés, 10.11), à faire dans la même séance avec un vrai lien de formulaire
publié. La première, une session de partage écrit-elle une table interne ou un réglage de widget ?, passe avant toutes : elle dit
si un lien peut plus que créer des lignes (11.9, point 2).

### 11.9 Les liens publics et les formulaires publiés

Un lien public (un formulaire publié, natif de Grist ou de Form+) laisse n'importe qui écrire dans le document sans y avoir de
compte. Le porteur, le 22/10 : un formulaire est « une porte d'entrée pour venir écrire des bêtises dans un document », et il faut
« segmenter et limiter les droits d'écriture d'un formulaire », avec une vigilance de tous les instants. Les preuves sont dans
`faits-verifies.md`, 10.11. L'accord demandé à chaque publication est codé dans le courtier depuis le 22/10 (3.3, point 9 : la
fenêtre, les refus sans demander, l'échec fermé) ; la consigne 013 est faite (Form+ à `fd5384a`) et, depuis le 03/11, un lien ne lit que
les petites tables que le manifeste de l'app déclare (point 4c) ; cette sous-section en donne le cadre et dit ce qui reste. Un formulaire qu'on remplit dans le document, connecté, n'est pas un lien public : il passe par les règles des
personnes (11.4). **Codé le 04/11** : le panneau de toutes les portes (point 8, étape 6). **Pas encore codé** : le propriétaire seul (point 7), les classes protégées de 11.2 (point 4c). **Tranché le 04/11** : un lien reçoit la table du formulaire, cloisonnée, et non une boîte aux lettres
(11.7, point 9 ; points 4a et 4b ci-dessous). **Pas mesuré** : ce que Grist ouvre vraiment à qui a le lien (le
labo n'a pas de partages, 10.11).

1. [T] **Un lien ne passe ni par le courtier ni par les règles de GFS.** Le visiteur parle à Grist, dans une session de partage
   anonyme, et Grist rend muettes pour lui toutes les règles posées (10.11). Aucun niveau (11.4), aucune classe (11.2), aucun
   espace (11.3) ne l'arrête ; un verrou d'interface encore moins (11.1, point 1). Aucune règle ne peut resserrer un lien après
   coup : seul ce qu'on publie (quelle table, quelles colonnes, quelles Références) fixe ce qu'il peut.
2. [T] **Ce qu'un lien a, au plus** (lu, 10.11) : créer des lignes, dans **toutes** les colonnes, des tables que ciblent les
   sections de formulaire publiées de sa page ; lire la colonne entière que montre chaque Référence de ces formulaires ; rien
   d'autre : ni lire une ligne existante, ni la modifier, ni la supprimer, ni toucher à la structure. [M] À mesurer avec un vrai
   lien (10.11, mesures 1 à 3) : un rapport de Form+ (16/09) dit qu'une session de partage a écrit les réglages d'un widget sur
   l'instance de la DINUM.
3. [T] **Grist ne vérifie rien de ce qu'un lien écrit** (mesuré au moteur, 10.11). Une colonne que le formulaire ne montre pas, une
   colonne à formule déclenchée (une date de réception, un auteur), un choix hors de la liste, une référence vers une ligne
   absente, du texte dans un nombre : tout est gardé tel quel. Seule une colonne-formule pure refuse d'être écrite. Aucune limite
   de nombre, de taille ni de débit propre à un lien n'est connue (mesure 5). **Toute ligne venue d'un lien est une entrée non
   fiable**, même dans une colonne que l'app croit remplir elle-même.
4. **Segmenter : une porte, sa table de réception.**
   a. [T] Un formulaire publié a **son partage** (sa page) et n'ouvre que **les tables qu'il remplit**, dites une à une dans
      l'accord (point 6) : **un partage par page** (**modifié le 11/11, « Au choix, non coché » : deux pages ne partagent un partage que si la personne l'accepte dans une fenêtre
      de GFS, qui reste sur « Refuser », 3.4 point 8 d** ; le défaut reste un lien par formulaire), jamais un lien qui écrit dans la table d'un autre formulaire que ceux de son partage.
   b. [T] La table qu'un lien remplit est une **table de réception** : elle reçoit, et ce qu'on en tire (valider, publipostage,
      workflow) se fait après le geste d'une personne (point 5). Ce que le formulaire ne montre pas (statut, note, état de
      traitement) n'y est pas une colonne de donnée : c'est une colonne-formule pure, ou une colonne d'une autre table liée à la
      ligne reçue. Tant que ce n'est pas le cas, l'accord liste ces colonnes (« le lien pourrait les remplir ») et le propriétaire
      accepte ou annule. **Tranché le 04/11** (le porteur) : une table de réception par formulaire, jamais une boîte aux lettres
      (11.7, point 9).
   c. [T] **Une table protégée n'est jamais ouverte à un lien**, parce que ses règles seraient muettes pour la création : une
      table de GFS (`GFS_Espaces` : un visiteur y écrirait la liste des responsables d'un espace), une table de classe `personnel`,
      `reserve`, `derivee` ou `proprietaires` (11.2), une table qui porte les colonnes de l'étiquette (11.2, point 4), une table de
      l'app qui publie (`FormPlus_…`). [D] GFS **refuse** la publication d'un formulaire qui en remplirait une, sans la proposer à
      l'accord. [T] Codé le 22/10 (3.3, point 9) : une table de GFS, d'une autre app ou de l'app qui publie, à l'ajout ; une table de
      GFS ou d'une autre app, à la lecture. Les classes de 11.2 viendront avec cette section.
      [T] **Tranché le 03/11 (le porteur, carte « Petites tables déclarées seulement »).** La 013 est faite (Form+ à `fd5384a`) et elle a pris la piste
      « une petite table par formulaire publié, que sa seule Référence vise » (sa propre liste, point 1) : le lien lit donc `FormPlus_Pub_<vsId>`, une
      ligne, la définition de CE formulaire, et le formulaire public ne s'afficherait pas sans cette lecture. Refuser toute lecture d'une table de l'app
      qui publie casserait donc tout formulaire public de Form+ ; GFS fait autrement : **parmi les tables de l'app qui publie, un lien public ne lit
      que les petites tables que le manifeste de l'app déclare** (`permissions.lienPublic`, 3.4 point 5 ; Form+ : `FormPlus_Pub_*`). La lecture d'une
      petite table déclarée passe par l'accord (la fenêtre dit la colonne `Definition` de la petite table) ; **toute autre table de l'app est refusée
      sans fenêtre** (`GFS_REFUSE` : « c'est une table de l'app que son manifeste ne déclare pas lisible par un lien public »), à commencer par celle qui
      garde toutes les définitions, `FormPlus_Formulaires` (clés de partage comprises), qu'un lien ne doit jamais lire : un manifeste dont un motif la
      couvrirait, ou couvrirait la table de rangement de l'app, est invalide (2.8). Un manifeste sans `lienPublic` n'ouvre aucune table de l'app à un
      lien. Codé et mesuré le 03/11 dans un vrai Grist : `run-publication.mjs` (36 vérifications, dont le refus de `FormPlus_Formulaires` sans
      fenêtre et la fenêtre de `FormPlus_Pub_9`) et `run-form.mjs` avec Form+ à `fd5384a` (48 : l'enregistrement par le lien ouvre les mêmes deux
      fenêtres, rien n'est refusé de ce que l'app fait).
   d. [D] Une **Référence** rend lisible, pour toute personne qui a le lien, la colonne entière qu'elle montre (lu) : l'accord la
      liste, et refuse une table protégée (c). Un formulaire de Form+ peut garder la liste des choix dans sa propre définition au
      moment de la publication, et le lien ne lit alors aucune autre table (à mesurer) ; pour un formulaire natif de Grist, ce n'est
      pas possible.
5. [T] **Ce qu'une app fait d'une ligne reçue.** Elle la traite comme du texte non fiable : elle l'échappe, ne la prend jamais pour
   du code, une formule ou une adresse de script (comme 10.9 pour un modèle), et ne croit aucune colonne d'auteur ni de date.
   [D] Elle ne lance aucun envoi, workflow ni document à partir d'elle sans le geste d'une personne (11.6, point 9).
6. [D] **Ce que l'accord à la publication dit**, dans cet ordre, en mots simples : que le lien est **public** et que toute personne
   qui l'a peut écrire ; les **tables** qu'il remplit ; les **colonnes qu'il pourrait remplir sans les montrer** ; les **colonnes
   qu'il rend lisibles** (Références) ; que **rien ne limite** le nombre de lignes qu'il ajoute ni ne contrôle ce qu'elles
   contiennent ; comment le fermer. Si une table est protégée (point 4c), il n'y a pas d'accord : la publication est refusée,
   avec la raison.
7. [D] **Qui ouvre et ferme une porte.** Seul un propriétaire publie ou dépublie un formulaire, comme dans l'interface de Grist
   (lu). Une app n'écrit jamais `_grist_Shares` ni `_grist_Pages.shareRef` (3.3, point 6) : partager la page est un geste de la
   personne, dans Grist. Ce qu'une app écrit, c'est ce qui rend un formulaire publiable (une colonne, une section et ses champs :
   les tables que juge 3.3, point 9), et GFS le tient lui-même : le courtier ne laisse passer ce lot que pour un propriétaire connu
   (`contexte.role.proprietaire` vrai), après l'accord. C'est un refus de plus que Grist n'en fait (structure ouverte, un éditeur
   peut écrire ces tables, même si son interface ne lui montre pas « Publier »), jamais une permission de plus : l'exception à 11.6,
   point 4 tient parce que c'est le courtier, non l'app, qui décide. Pas encore codé : GFS ne connaît pas le rôle de la personne
   (5.2, point 8).
8. [T] **Voir toutes les portes, d'où qu'elles viennent** (codé le 04/11, étape 6). Un propriétaire peut publier par l'interface de Grist, sans GFS, donc
   sans accord. Le panneau « Permissions » (en lecture) liste **tous** les partages du document, publiés ou non (lecture de
   `_grist_Shares`, `_grist_Pages`, `_grist_Views`, `_grist_Views_section` et ses champs) : la page qui porte chacun, la table qu'il remplit et son nombre de lignes, les colonnes qu'il peut
   remplir **sans les montrer**, celles qu'il rend lisibles, et, en rouge, une table de GFS ou d'une app qu'il ouvrirait (point 4c). **La clé du lien n'est jamais lue ni montrée** (mesuré : un lecteur dont le
   widget a l'accès complet la lit dans `_grist_Shares`, faits vérifiés, 40). Seul un propriétaire **prouvé** (5.2, point 8) les voit ; toute autre personne lit « seul un propriétaire voit les liens publics », et
   GFS ne lit alors aucune de ces tables. Il rattrape ce que l'accord (3.3, point 9) ne voit pas : un formulaire publié depuis l'interface de Grist, ou avant le 22/10 (3.7, point 8). [M] Joué dans un vrai Grist avec un partage posé
   par action (une page partagée, une section marquée `publish` et `form`) ; **pas mesuré** avec un formulaire que l'interface de Grist a publié ni avec les adresses statiques de Form+ (`#form=`, point 2 de l'état de Form+).
   Fermer ou renouveler un lien depuis GFS est une écriture : étape 7 (11.7, point 10).
9. [T] **Ce que GFS ne sait pas faire** : limiter le nombre ou le débit des lignes d'un lien, valider une valeur, reconnaître un
   robot. Grist n'offre rien de tel pour un partage et GFS n'est pas là quand son widget est fermé. La seule parade immédiate est
   de fermer le lien. Un contrôle fait dans la page d'un formulaire (champ obligatoire, longueur) est un confort : un lien s'écrit
   sans la page (11.1, point 1).
10. [T] **Rien de sensible chez un visiteur.** Ce qu'une app range dans les réglages d'un widget ou dans une table interne peut se
    lire dans la session d'un visiteur (10.11). Une app qui publie n'y range que ce que le lien peut lire sans dommage : la
    définition de **son seul formulaire**, jamais celle des autres ni les clés de leurs liens.

### 11.10 Le verrou de la table des personnes d'un annuaire (décidé par le porteur le 26/11 ; `js/annuaire/annuaire-lock*.js`, `labo/run-annuaire-verrou.mjs`, faits vérifiés, 184)

Le module Annuaire dit « qui modifie les fiches » (administrateurs, chacun sa fiche, sa structure avec ou sans celles du dessous, une personne cochée dans une colonne de rôle). Cette règle est d'abord celle de GFS : « Modifier » reste grisé pour les autres, et un verrou d'interface n'est jamais une protection (11.1, point 1). Le porteur a voulu qu'elle puisse aussi **tenir dans Grist**, à la demande d'un propriétaire, avec un aperçu. C'est la seule règle que GFS pose sur une table de données (11.1, point 2).

1. [D] **Qui et quand.** Un propriétaire prouvé (11.4, point 7), par un bouton du réglage de l'annuaire (« Options », « Verrou dans Grist »), jamais à l'ouverture ni par une app (11.5, point 1). La fenêtre montre d'abord l'état (aucun verrou, posé, à mettre à jour, règles d'un autre auteur, impossible à poser et pourquoi), les règles en phrases, ce que cela change, et les règles exactes telles que Grist les range. **Rien n'est écrit sans l'accord de la personne**, et tout se retire (point 7). Le verrou suit le réglage **enregistré** de l'annuaire : un brouillon qui en diffère grise le bouton, avec sa raison.
2. [T] **Les règles** (une liasse, 11.5 point 2). *Colonnes qui donnent des droits* (l'adresse, le rôle, la première colonne de chaque niveau de la hiérarchie) : propriétaires `+U`, tous les autres `-U` ; sans elles, une personne qui modifie sa fiche se donnerait la structure ou le rôle d'une autre. *Colonne de « Ma présence »* : propriétaires `+U`, la personne sur sa propre fiche `+U` (`user.Email and rec.<adresse> and rec.<adresse>.lower() == user.Email.lower()`), tous les autres `-U`. *Toute la table* : propriétaires `+CRUD`, puis, quand le réglage désigne des éditeurs, `user.Email and user.Email.lower() in rec.GFS_Editors` `+U`, puis `-U` pour le reste. **Ajouter et supprimer une fiche ne changent pas** : Grist en décide comme avant (mesuré). Chaque règle porte en `memo` « GFS : Annuaire · <phrase dans la langue de qui pose> » (11.5, point 5).
3. [T] **Deux colonnes d'aide sur la table des personnes**, des formules (elles ne rechargent personne, 11.5 point 4) : `GFS_Node` (la place de la fiche dans la hiérarchie : les niveaux remplis, `\x1f<rang>:<valeur>`, comme le code de GFS) et `GFS_Editors` (le n-uplet des adresses en minuscules qui peuvent modifier cette fiche : elle-même, les gens du même nœud, ceux des nœuds au-dessus quand « en dessous » est choisi, ceux dont la colonne de rôle est cochée). Aucune règle n'appelle de méthode hors `lower()` (11.4, point 1). **Aucun attribut de personne** (11.4, point 1 e) : tout se lit dans la ligne. Elles sont créées (ou corrigées) avant la liasse, avec l'accord du point 1 ; une règle sur une colonne absente serait refusée.
4. [T] **Le verrou n'est complet que si la structure est fermée** (11.7, point 1). Tant qu'un éditeur peut modifier une colonne, il peut réécrire la formule de `GFS_Editors` et se donner la fiche des autres (mesuré). La fenêtre propose de fermer la structure **dans la même écriture** (interrupteur allumé), dit ce que cela coûte (plus d'ajout de table, de colonne ni de page pour un éditeur), et le geste « Fermer la structure » existe seul quand le verrou est posé et la structure ouverte.
5. [T] **Ce que GFS ne sait pas poser, il le dit et ne pose rien** : l'adresse e-mail n'est pas une colonne de la table (Grist ne la lit pas dans une table liée) ; un niveau de la hiérarchie est une liste (une règle ne sait pas la lire) ; la colonne du rôle ou de la présence n'existe plus ; la table n'existe plus ; une règle d'un autre auteur existe déjà sur la table (GFS n'y touche pas, 11.1 point 5).
6. [T] **Ce que cela coûte** : la première règle du document coûte l'import et la copie aux éditeurs (11.4, point 6) ; **tout outil qui écrit dans cette table** (formulaire, publipostage, automatisation) suit les mêmes règles ; la personne est reconnue à son adresse e-mail (sans adresse dans le document, aucun droit) ; la page de tout le monde se recharge (11.5, point 3) et GFS rouvre l'annuaire en disant ce qui s'est fait (`gfs.reprise`, valeurs `annuaire:lock`, `annuaire:unlock`, `annuaire:close`) ; **ajouter des fiches en nombre est plus lent** (chaque fiche recalcule `GFS_Editors` : 200 fiches en 0,9 s, contre 3000 en 0,3 s sans verrou) : un import de masse se fait verrou retiré (faits 184).
7. [T] **Retirer** : les règles de GFS, les ressources qui n'en gardent plus, et les deux colonnes d'aide, en une seule écriture, après une fenêtre qui demande (« Annuler » d'abord). Ne partent jamais : la règle d'un autre auteur, la fermeture de la structure (c'est un geste à part, 11.7). Ce que fait Grist sans le verrou est ce qu'il faisait avant.
8. [M] Mesuré dans un vrai Grist 1.7.19, quatre comptes (propriétaire, deux éditeurs, lecteur), 3000 personnes : faits vérifiés, 184. **Pas mesuré** : l'instance de la DINUM (son pare-feu refuse certaines lectures SQL ; le verrou lit les tables internes en `fetchTable`, pas en SQL) ; docs.getgrist.com.

### 11.11 Ajouter des personnes à un annuaire (décidé par le porteur le 27/11 : « Plusieurs à la suite, un seul ajout » ; `js/annuaire/annuaire-add*.js`, `labo/run-annuaire-ajout-ui.mjs`, faits vérifiés, 189)

1. [D] **La forme.** Un bouton « Ajouter » dans la barre de la liste et de l'organigramme ouvre la fenêtre « Modifier », **à vide** : mêmes champs, mêmes contrôles, mêmes colonnes grisées. Une rangée de pastilles porte les fiches préparées à la suite (« Ajouter une autre personne » en prépare une de plus, la croix en retire une, jamais la dernière) ; **une seule relecture** (une carte par fiche) ; **une seule écriture** (11.1, point 2 : additive, sur le geste « Ajouter » de la relecture, jamais avant).
2. [T] **L'action.** Une `BulkAddRecord` de la table des personnes, des numéros neufs (`null`), rien que les colonnes où une fiche au moins a une valeur ; les colonnes que Grist calcule restent grisées ; jamais une colonne absente. Une fiche vide est ignorée ; le nom est obligatoire (une personne sans nom disparaîtrait de l'annuaire).
3. [D] **Qui.** Les administrateurs du document seuls (défaut prudent ; à élargir sur demande). Grisé, jamais masqué, avec sa raison : pas administrateur, liste fusionnée, copie (sous-annuaire), document en lecture. Grist garde le dernier mot : son refus est dit tel quel, la fenêtre reste.
4. [D] **Doublons.** L'adresse e-mail déjà prise (par l'annuaire ou par une autre fiche préparée) empêche de relire ; le nom déjà pris est signalé dans la relecture sans empêcher.
5. [M] Mesuré dans un vrai Grist 1.7.19 (propriétaire) et sous Firefox : faits vérifiés, 189. **Pas mesuré** : un non-propriétaire dans le vrai GFS ; l'instance de la DINUM.

### 11.12 Les raccourcis de fichiers dans « Moi » (demande du porteur le 27/11 : « le bouton pour créer des raccourcis de fichier doit fonctionner partout, pas juste sur Espaces » ; étude du 25/11 ; `js/files/shortcuts.js`, `js/explorer/shortcut-gestures.js`, `labo/run-raccourcis.mjs`, `test/raccourcis-firefox.mjs`, faits vérifiés, 190)

1. [D] **La forme.** « Créer un raccourci… » (icône `shortcut`, **à ajouter à la charte**) est dans le menu de **tout fichier, dans toutes les vues** : « Moi », « Récents », « Favoris », « Ouverts », « Partagés avec moi » (un fichier donné par une adresse, une arrivée d'un autre document **acceptée**) et un espace. Une fenêtre choisit le dossier **de « Moi »** (la liste avec recherche, un dossier neuf permis, jamais « Espaces »), le raccourci s'y montre, **le fichier reste où il est**. Grisé, avec sa phrase au clic : pendant un choix de fichier, sur un raccourci (on le crée depuis le fichier d'origine), sur une arrivée pas encore acceptée. « Lier dans un espace… » (point 13.o de 11.7) ne change pas : il vise un espace, reste réservé aux propriétaires et donne des droits ; le raccourci est à la personne seule et n'en donne aucun.
2. [T] **Le stockage.** Une ligne de plus de `GFS_Filing`, app `gfs-shortcut` : `File` le numéro du raccourci (`s…`), `Folder` son dossier de « Moi », `Favorite` faux, `Value` le JSON `{ target, name, type }` (la clé du fichier visé, le nom du raccourci, le type que la cible avait à la création : une clé réutilisée par un fichier d'un autre type ne se laisse pas prendre pour la même). Aucune table ni colonne de plus ; la table du rangement naît, quand elle manque, avec l'accord de la personne comme pour tout rangement ; sans l'adresse de la personne, rien ne s'écrit.
3. [D] **Les droits.** La ligne tombe sous les règles de « Partagé » de `GFS_Filing` (11.4, point 2 : « chacun lit son propre rangement », « chacun écrit son propre rangement ») : aucune autre personne ne la lit. Ce que la personne lit de la cible, Grist le décide (lignes de partage et règles), comme pour le fichier lui-même. **Une cible qu'elle ne lit plus** (partage retiré, fichier supprimé, refusé ou à la corbeille, type différent de celui d'avant) **grise le raccourci avec sa phrase : il n'est jamais effacé tout seul**, et il se rallume si l'accès revient.
4. [T] **Ce que la liste en fait.** Le raccourci se montre **dans son dossier** seulement (pas dans Récents, Favoris, Ouverts, une recherche, ni dans les totaux et le filtre de type : le fichier visé y est déjà), sous le nom que la personne lui a donné, avec le mot « Raccourci · type », un tiret pour le poids et sans étoile. Ouvrir (Entrée, double clic) ouvre le fichier visé comme le ferait le fichier ; « Aller au fichier d'origine » ouvre « Moi » ou « Partagés avec moi » sur lui. Renommer ne change que le nom du raccourci. Suppr le retire, **sans corbeille** (le fichier n'est pas touché). Il se range, se déplace, se coupe-colle et se glisse comme un fichier, **jamais dans un espace** (refusé avec sa phrase) ; il ne se copie pas, ne se partage pas, ne part pas avec un dossier partagé. Un dossier qui n'a plus qu'un raccourci ne se supprime pas. Chaque geste dépose son annulation (Ctrl+Z, Ctrl+Y).
5. [D] **Défauts prudents, dits au porteur.** Les **raccourcis de dossiers** ne sont pas faits (carte du 25/11 toujours ouverte : un dossier de « Moi » partagé reste invisible chez l'invité). Un raccourci d'un raccourci est refusé. Une version de GFS qui ne connaît pas les raccourcis ignore la ligne (ni fichier ni dossier gardé : `test/shortcuts.test.mjs`).
6. [M] Mesuré dans un vrai Grist 1.7.19 (propriétaire) et sous Firefox : faits vérifiés, 190. **Pas mesuré** : un second compte (la règle de lecture est celle des autres lignes du rangement, mesurée le 18/11 et le 25/11), « Partagés avec moi » dans un vrai Grist (fichier donné, arrivée acceptée : le menu et le modèle sont testés sans Grist), une version plus ancienne de GFS dans un vrai Grist, l'instance de la DINUM.

### 11.13 Modifier un champ de la fiche d'un annuaire (décidé par le porteur le 27/11 : « Valeurs, type et nom affiché » ; `js/annuaire/annuaire-field-*.js`, `js/annuaire/annuaire-values-editor.js`, `labo/run-annuaire-champ-ui.mjs`, `labo/run-annuaire-champ-conversions.mjs`, faits vérifiés, 191)

1. [D] **La forme.** Un crayon sur chaque ligne de « Champs de la fiche » (réglage de l'annuaire) ouvre « Modifier le champ » : le nom du champ, la colonne, le type et les valeurs. Les deux premiers appartiennent à l'annuaire, les deux autres à la colonne de Grist ; la fenêtre le dit (« Dans Grist : la colonne … de la table … »).
2. [D] **Le nom du champ n'est pas celui de la colonne.** Le champ de la définition de l'annuaire gagne `label` (sa clé reste `col`) : vide, c'est le nom de la dernière colonne du chemin. Ce nom sert partout où l'annuaire écrit le champ (liste, filtres, fiche, tri, colonne de l'export CSV). L'identifiant de la colonne dans Grist n'est **jamais renommé** ; rien ne s'écrit dans Grist pour un nom ; deux champs ne portent pas le même nom. Il s'enregistre avec le réglage (« Enregistrer » de la fenêtre du réglage).
3. [D] **La colonne.** Une autre colonne par la liste avec recherche (les colonnes déjà prises par un autre champ n'y sont pas), ou une nouvelle (« Créer une colonne », avec ses valeurs quand c'est un choix). Rien ne s'écrit dans Grist pour ce choix, la création mise à part.
4. [T] **Ce qui s'écrit dans Grist, et quand.** Seulement au bouton « Écrire dans Grist » (il se nomme « Enregistrer » tant qu'il n'y a rien à écrire), après un résumé de ce qui s'écrira : un `ModifyColumn` (le type, et les options **fusionnées** : Grist remplace `widgetOptions` en entier, GFS garde les autres clés, couleurs et alignement compris), suivi, **dans le même lot**, d'un `BulkUpdateRecord` quand les cellules doivent suivre (texte vers choix multiple : GFS découpe aux virgules et points-virgules). Jamais une colonne absente.
5. [D] **Quels changements de type s'ouvrent** (`typeVerdict`). Une colonne **vide** : les six types (texte, choix, choix multiple, oui/non, date, nombre). Une colonne **qui a des valeurs** : seulement depuis du texte ou un choix (texte et choix s'échangent sans rien perdre ; choix multiple : GFS écrit les listes ; nombre, oui/non, date : Grist convertit ce qu'il comprend, le reste garde son texte et s'affiche en rouge, sans rien perdre). Tout autre changement est **grisé avec sa raison écrite sous les types** (jamais masqué, jamais dans une seule bulle) : Grist abîme ces cellules (faits vérifiés, 191). **Verrouillés** avec leur raison : une colonne de formule, un lien vers une autre table, un type que GFS ne connaît pas.
6. [D] **Qui.** Celle ou celui qui règle l'annuaire. Grist garde le dernier mot : son refus (une règle d'accès sur la structure) est dit tel quel, la fenêtre reste, on peut réessayer, rien n'est écrit.
7. [M] Mesuré dans un vrai Grist 1.7.19 (propriétaire) et sous Firefox : faits vérifiés, 191. **Pas mesuré** : l'instance de la DINUM et docs.getgrist.com. **Pas fait** : créer un lien vers une autre table depuis cette fenêtre (la question des « Tags » du porteur : sa carte attend) ; le renommage d'une colonne de Grist.

### 11.14 L'apparence des dossiers de « Moi » et des espaces : couleur, icône ou émoji (demande du porteur le 27/11 ; étude et maquette validées le 27/11, choix : « Dans la fenêtre Apparence » ; `js/files/folder-looks.js`, `js/sharing/space-looks.js`, `js/explorer/look-window.js`, `js/explorer/look-gestures.js`, `css/folder-looks.css`, `labo/run-apparence.mjs`, `labo/run-apparence-espaces.mjs`, `test/apparence-firefox.mjs`, faits vérifiés, 192 et 195)

1. [D] **La forme.** « Apparence… » (icône `droplet`) est dans le menu d'un dossier de « Moi », **juste après « Renommer »** (les apps comprises : le dossier de Publipostage+ en est un). Une fenêtre sur la base commune (titre et boutons fixes, Échap ferme, un clic à côté ne ferme rien) donne **trois choix** : la couleur (huit pastilles : « par défaut », qui garde l'accent de l'ambiance, puis sept teintes), l'icône (le dossier ou un des douze repères dessinés dedans) et l'émoji (un champ où l'on colle **un seul émoji**, qui prend la place de l'icône). Un aperçu suit les choix ; « Appliquer », « Rétablir » (l'aspect d'origine) et « Annuler ». **Le nom du dossier et l'ordre alphabétique ne changent pas** : l'émoji n'est jamais collé dans le nom (choix du porteur).
2. [T] **Le stockage.** La ligne d'état du dossier dans `GFS_Filing` (ni app ni fichier, 6.4 point 11) : `Value` porte le JSON `{ "look": { "color", "glyph", "emoji" } }` ; les autres clés de la cellule sont gardées, la cellule est vide quand il ne reste rien. Aucune table ni colonne de plus. Un dossier qui n'a pas de ligne en reçoit une au premier choix (il est alors « gardé » : il ne disparaît plus quand on le vide, comme un dossier créé par « Nouveau dossier »). Renommer, déplacer ou fondre un dossier change `Folder` sur cette même ligne (`movedActions`) : **l'apparence suit**, celle d'un dossier supprimé s'en va avec sa ligne. Sans l'adresse de la personne, rien ne s'écrit ; la table, quand elle manque, naît avec l'accord de la personne.
3. [D] **Les couleurs.** Sept valeurs : `gray`, `red`, `orange`, `green`, `teal`, `blue`, `purple`, qui reprennent les six teintes de type de la charte (`--t-pdf`, `--t-slides`, `--t-grid`, `--t-annuaire`, `--t-doc`, `--t-email`) et le gris du texte discret : **aucune couleur neuve**, tout par les jetons. Seule l'icône change (trait et remplissage ; fond de la vignette en vignettes) : le nom garde la couleur du texte. **Point de charte signalé au porteur** : les teintes de type servent aussi de couleurs personnelles ; la couleur d'un dossier ne dit donc rien du type de ses fichiers. L'émoji : un émoji seul (un graphème, un drapeau, une famille ou une teinte de peau compris) ; une lettre, un chiffre, une ponctuation ou deux émojis sont refusés avec leur phrase, comme dans Grist (un chiffre au début d'un nom reste un chiffre).
4. [D] **Qui voit quoi.** L'apparence est **à la personne seule** (règles de « Partagé » de `GFS_Filing`, 11.4 point 2). Un dossier reçu d'un autre document garde son aspect d'origine. **Un espace** a la sienne, à tous ses membres (points 8 et 9). **Un dossier à l'intérieur d'un espace : « Apparence… » reste là, grisé**, sa phrase dit que ce n'est pas encore disponible ; la racine « Espaces » aussi, avec sa phrase. Une version de GFS qui ne connaît pas l'apparence ignore la valeur : la ligne reste un dossier gardé (`test/folder-looks.test.mjs`). **L'apparence ne se voit que dans GFS** : l'app seule n'a pas cette ligne.
5. [T] **Ce que la liste en fait.** La ligne, le volet, la vignette et la barre d'information montrent la couleur (`data-look`) et l'icône ou l'émoji (un `span.fe` de la taille de l'icône, `aria-hidden`) ; l'apparence **s'affiche tout de suite** (`js/explorer/pending.js`, opérations `look` et `moveLooks`) puis se confirme à la relecture ; un changement fait dans une autre fenêtre redessine la liste (`listSignature`). Chaque changement dépose son annulation (Ctrl+Z, Ctrl+Y) ; un dossier qui n'existe plus n'est pas ressuscité par Ctrl+Z.
6. [D] **Limites dites.** (a) Ctrl+Z après la suppression d'un dossier vide qui avait une apparence le rend **avec** elle (et celle de ses sous-dossiers) : l'annulation écrit la cellule `Value` dans le même lot que la ligne recréée (`folders.looks`, `lookValue`), la colonne ajoutée avant si elle manque. (b) Un dossier déplacé sur un chemin qui a déjà sa ligne d'état perd la sienne : celle du dossier d'arrivée reste. (c) Les émojis se peignent avec la police du système : leur aspect change d'un système à l'autre.
7. [M] **Les dossiers de « Moi »** : mesuré dans un vrai Grist (grist-static 0.1.6, Ana comme personne du moment) à 700 × 400 et sous Firefox : faits vérifiés, 192. **Pas mesuré** : un second compte pour la ligne d'état de « Moi », l'instance de la DINUM et docs.getgrist.com, l'accessibilité renforcée et le contraste forcé, l'émoji sous Windows et macOS.
8. [T] **L'apparence d'un espace** (lot 2 ; `js/sharing/space-looks.js`). Elle est à **tous les membres** de l'espace (c'est l'espace qui est colorié, pas la vue d'une personne) : elle est dans la colonne `Style` de `GFS_Spaces`, sur la ligne de l'espace, en JSON `{ "look": {…} }` (la même forme que `Value`). Les règles de la table (`spaceRules`) disent déjà qui lit et qui écrit : les propriétaires du document écrivent, ceux qui ont accès à l'espace lisent, les autres ne le voient pas ; **aucune règle de plus**, et `planSharing` ne change pas (les espaces naissent sans la colonne). La clé de l'espace ne change pas quand on le renomme : l'apparence le suit ; elle part avec lui s'il est supprimé. La colonne manque dans un document d'avant : au premier choix GFS **demande l'accord** (« Ajouter une colonne « Style » »), l'ajoute **seule d'abord** (jamais écrire une colonne absente : une seule annule le lot), puis écrit la valeur ; un refus ne change rien et le dit ; rétablir un espace qui n'a jamais eu d'apparence n'ajoute rien.
9. [D] **Qui peut changer un espace.** Un propriétaire du document seul (la sonde `transfer.isOwner`, partie dès que les espaces sont lus). Pour un membre « Apparence… » est **grisé**, un clic dit « Seul un propriétaire du document change l'apparence d'un espace » ; tant que la sonde n'est pas revenue l'article n'est pas grisé à tort, et la réponse fait foi au clic. La fenêtre dit « Apparence de l'espace » et « Espace partagé · vu de tous ses membres ». L'apparence d'un espace **ne s'affiche qu'une fois écrite** (la colonne peut devoir être demandée d'abord) ; Ctrl+Z et Ctrl+Y marchent, avec leur phrase (« l'espace « X » a repris son apparence »). **Limite dite** : un dossier à l'intérieur d'un espace n'a pas encore d'apparence (renommer ou déplacer un dossier d'espace réécrit ses lignes de placement : à étudier avant).
10. [M] **Les espaces** : mesuré dans un vrai Grist 1.7.19 (l'image officielle, Docker), trois comptes un à la fois (propriétaire, éditeur dans l'espace, lecteur hors espace), à 700 × 400, en français clair et en anglais sombre, et sous Firefox : faits vérifiés, 195.

### 11.15 La photo d'une personne et le logo d'une carte de l'annuaire, en pièces jointes de Grist (demande du porteur le 27/11 : « un avatar » et « un logo qui apparaît à droite en haut de la carte » ; choix : « les pièces jointes », envoyées depuis le widget ; `js/annuaire/annuaire-images.js`, `js/annuaire/annuaire-model.js`, `js/annuaire/annuaire-edit*.js`, `labo/run-annuaire-images-ui.mjs`, `test/annuaire-images-firefox.mjs`, faits vérifiés, 196)

1. [D] **Deux réglages, dans l'onglet « Personnes » (section « Images »).** `avatar` : la colonne « Pièces jointes » de la personne qui porte sa photo. `logo` : un chemin écrit comme le poste (`Structure › Direction › Logo`) : la colonne « Pièces jointes » de la personne, ou celle d'une table qu'une de ses références vise ; le niveau de la hiérarchie qui porte le logo se déduit du chemin (le niveau dont le chemin est celui du logo moins sa dernière colonne ; aucun niveau : le logo est celui de la personne). Les deux sont facultatifs et vides par défaut ; les listes de colonnes ne montrent que des colonnes « Pièces jointes » (créables sur place). Une colonne de ce genre n'est pas proposée comme champ de la fiche : seule la photo s'écrit.
2. [D] **Où ça se voit.** La photo remplace les initiales dans le rond (liste 32 px, carte 40 px, fiche 48 px, organigramme et sélecteur de personne) ; les initiales restent quand il n'y a pas de photo ou qu'elle ne vient pas. Le logo est une pastille **blanche** (les logos sont dessinés pour le clair : `--image-ground`, dans les deux thèmes) en haut à droite de la carte de contact, au bout de l'en-tête de la fiche et sur le bord haut de la carte de son niveau dans l'organigramme ; sans logo, aucune pastille. La copie d'un sous-annuaire garde `avatar`, `logo`, la cellule qui porte le logo (`logoAt`) et le niveau (`logoLevel`), comme la lecture ; la vue fusionnée garde la photo et le logo de chaque annuaire.
3. [T] **Lecture : aucune image n'est demandée à un site.** La politique de contenu garde `img-src 'self' data:` (ni `blob:`, ni site tiers) ; seul le lot 5 du plan des bâtiments y ajoute une adresse, celle des tuiles d'OpenStreetMap (11.16, point 16). Le contenu d'une pièce jointe se télécharge par le cadre d'envoi de GFS (`js/broker/transfer.js` : `GET /attachments/<numéro>/download` avec le jeton dans l'adresse, depuis l'origine opaque du cadre), est **réduit** dans un canvas (photo : carré de 128 px rogné au centre ; logo : 192 × 96 au plus, sans agrandir ; un JPEG reste un JPEG, le reste devient un PNG, qui garde la transparence ; un SVG de 200 Ko au plus se garde tel quel) et se montre en `data:`. Il se charge **quand il devient visible** (`IntersectionObserver`), trois à la fois, **une seule fois par session** (500 images réduites gardées en mémoire, un échec aussi : rien n'est redemandé). Une pièce qui ne vient pas (refus, fichier qui n'est pas une image) laisse les initiales ou rien, sans message ni exception. Grist n'a pas de miniature : la pièce entière est lue puis jetée, une grosse photo allonge donc la première ouverture.
4. [D] **Envoi : « Modifier » et « Ajouter ».** Quand l'annuaire a une colonne `avatar`, le formulaire a une ligne « Photo » (groupe Identité) : l'aperçu, « Choisir une image… » (« Remplacer l'image… » quand il y en a une) et « Retirer ». Le fichier choisi est jugé tout de suite : une image que le navigateur sait lire, de 20 Mo au plus, sinon la raison est dite dans le pied (`an.img.unreadable`, `an.img.tooBig`) et rien ne change. Il est **réduit à 512 px de grand côté** avant l'envoi (JPEG reste JPEG, le reste devient PNG ; un SVG, ou une image légère de 512 px au plus, part telle quelle ; jamais plus lourd que l'original) : un choix de GFS pour que chaque lecture ultérieure soit légère.
5. [T] **Quand Grist reçoit quelque chose.** Jamais avant le dernier bouton (« Enregistrer » ou « Ajouter »). Alors : `POST /attachments` par le cadre d'envoi (la pièce jointe, son numéro), puis **la même `UpdateRecord`** (ou `BulkAddRecord`) que le reste de la fiche, avec la cellule `['L', numéro]` ; « Retirer » écrit `null`. La photo réduite est gardée en mémoire sous le numéro rendu : la liste la montre sans la retélécharger. Remplacer écrit **une seule** pièce jointe dans la cellule (les autres, s'il y en avait, ne sont pas conservées dans cette colonne).
6. [D] **Refus.** Si l'envoi échoue (Grist, le cadre, le réseau), le pied le dit (`an.img.uploadFailed`, « Grist n'a pas reçu l'image « … » : … »), rien n'est écrit, la fenêtre reste, on peut réessayer (l'image déjà envoyée n'est pas renvoyée). Si l'écriture de la cellule est refusée après l'envoi (règle d'accès sur la colonne), la phrase de Grist est dite telle quelle (« Grist n'a pas enregistré la fiche : Blocked by column update access rules ») ; la pièce jointe envoyée reste dans le document, sans cellule qui la cite (Grist la ramasse). Sans cadre d'envoi, « Choisir une image… » est grisé avec sa raison (`an.img.noUpload`).
7. [M] Mesuré dans un vrai Grist 1.7.19 (propriétaire, cadre d'envoi, Chromium 700 × 400, fr/clair) et sous Firefox 161 (700, 520, 400 px, clair et sombre, fr et en) : faits vérifiés, 196. **Pas mesuré** : docs.getgrist.com et l'instance de la DINUM (le CORS du cadre d'envoi y est à vérifier après Ctrl+F5, comme pour tout envoi) ; un non-propriétaire qui envoie ; le sélecteur de fichiers du système sous Firefox (il n'existe pas sans écran : le clic est mesuré, le fichier est posé par la page). **Pas fait** : le logo d'une structure ne s'envoie pas depuis la fiche de la structure (une colonne « Pièces jointes » de Grist, ou l'écran des structures, le fait) ; les adresses web (ouvrir `img-src` à tout site est une décision à part).

### 11.16 Le plan des bâtiments de l'annuaire : les lieux, la vue « Plan », le bureau d'une personne (demande du porteur le 27/11 : « une cartographie des bâtiments liée à l'annuaire pour situer le bureau d'une personne » ; décisions : « le plan comme base », sans dépendance, « un fond OpenStreetMap en option choisie » au dernier lot, choix du 01/12 : « une case dans le réglage de l'annuaire » ; lots 1 à 5 ; `js/annuaire/annuaire-plan*.js`, `js/annuaire/annuaire-setup-plan.js`, `css/annuaire-plan.css`, `labo/run-annuaire-plan.mjs`, `test/annuaire-plan.test.mjs`, `test/annuaire-plan-map.test.mjs`, `test/annuaire-plan-shape.test.mjs`, `test/annuaire-trace.test.mjs`, `js/annuaire/annuaire-trace*.js`, `js/annuaire/annuaire-plan-nav.js`, `js/annuaire/annuaire-geo*.js`, `carte/`, `outils/carte.mjs`, `test/annuaire-geo*.test.mjs`, `test/annuaire-geo-tiles.test.mjs`, `test/carte-cadre.test.mjs`, faits vérifiés, 200 à 203, 205 et 212)

1. [D] **Une seule table de lieux** : `Directory_Places` (un nom proposé, modifiable), créée par GFS avec l'accord de la personne (fenêtre « Créer la table des lieux », qui dit les colonnes écrites) ou désignée parmi les tables qui ont déjà `Name`, `Kind` et `Parent`. Colonnes : `Name` (texte), `Kind` (Site, Building, Floor, Room), `Use` (Office, Meeting, Circulation, Service), `Address`, `Lat`, `Lng`, `Capacity` (places), `Plan` (pièce jointe : le plan du lieu) et `Shape` (texte : le tracé du lieu sur le plan de son parent), et `Parent`, une référence à la même table. `Plan` sert depuis le lot 2 (point 7) ; `Shape` sert depuis le lot 3 (points 11 et 12). Les valeurs de `Kind` et de `Use` sont les mêmes dans toutes les langues ; l'écran les traduit, et le code reconnaît aussi les mots qu'une personne a pu écrire à la main (« bâtiment », « étage », « local », « couloir »…). Un lieu sans nom est ignoré ; un parent qui n'existe plus, ou qui ferait une boucle, laisse le lieu au sommet.
2. [D] **Le bureau d'une personne** : une colonne « référence » de la table des personnes vers la table des lieux (`plan.office` dans le réglage de l'annuaire, avec `plan.table`), à choisir ou à créer sur place (nom proposé « Bureau » en français, « Office » en anglais). Le plan n'est allumé que si les deux sont dites (`planReady`).
3. [D] **Les crans de zoom sont la profondeur dans l'arbre** (tous les lieux, puis un clic descend d'un cran : le site, le bâtiment et ses étages, l'étage et ses locaux, le local et ses occupants) ; le fil d'Ariane remonte ; Échap remonte d'un cran avant de fermer la fenêtre. Un document sans site commence aux bâtiments (rien ne fixe le nombre de crans). Les décomptes (« 5 personnes », « 2 sur 2 places ») sont calculés à la lecture d'après **les personnes que l'annuaire montre** (recherche, filtres et « Ma présence » déjà appliqués) : le plan ne montre jamais une personne que l'annuaire cache. Les personnes sans bureau (ou dont le bureau n'existe plus) sont comptées en bas du premier cran. Aucun calcul dans Grist, aucun géocodage, aucune adresse réseau.
4. [D] **Grisé, jamais masqué** : un lieu de passage ou de service (usage Circulation ou Service : couloir, escalier, sanitaires, local technique) se montre, grisé, sans occupant ; un clic dit pourquoi. La vue « Plan » reste dans la barre des vues, grisée avec sa raison quand le plan n'est pas réglé, que la table a disparu, dans un sous-annuaire (copie figée) ou dans la vue réunie.
5. [D] **La fiche et « Modifier »** : la fiche d'une personne a une section « Lieu » (le chemin du bureau, du site au local, chaque lieu un cran sous le précédent ; un tiret sans bureau) et le bouton « Voir sur le plan », qui ouvre la vue sur l'étage de la personne et repère son bureau. « Modifier » a une ligne « Bureau » (groupe Informations) : la liste avec recherche propose les lieux en chemin entier (« Siège › Bâtiment A › Étage 1 › Bureau 101 » : deux « Étage 1 » de bâtiments différents ne se confondent pas), sans les lieux de passage ou de service ; le changement s'écrit avec le reste de la fiche, en une seule `UpdateRecord`.
6. [T] **Ce qui s'écrit, et quand.** Rien avant « Créer la table » et « Créer la colonne ». La table : `AddTable` avec les colonnes ci-dessus (l'identifiant que Grist rend est relu), puis `AddColumn Parent` de type `Ref:<table>` avec `visibleCol` = la colonne `Name` (sans lui, Grist ne montre que des numéros dans la colonne), puis `SetDisplayFormula`. Le réglage (`plan.table`, `plan.office`) ne s'écrit qu'à « Enregistrer ». Si `Parent` échoue, la table reste créée sans lui et l'erreur est dite.
7. [D] **L'image du plan d'un lieu (lot 2).** Un lieu peut porter l'image de son plan dans sa colonne `Plan` (pièce jointe de la table des lieux, créée avec la table). La vue la montre dans un cadre à gauche des lieux (à droite d'elle quand la fenêtre dépasse 640 px et que la fiche est fermée, sinon au-dessus), qu'on agrandit de 1× à 8× et qu'on déplace : molette (autour du pointeur), boutons « Agrandir », « Réduire » et « Tout le plan », glisser à la souris, double-clic, et au clavier quand le cadre a le focus « + », « − », « 0 » et les flèches (elles ne déplacent que d'une image agrandie). L'image recouvre toujours le cadre ; l'agrandissement survit au redessin du volet (recherche, filtres) et repart de l'image entière en changeant de lieu. Un bouton sans effet reste là, grisé. Une image qui ne vient pas laisse le cadre avec sa phrase (`an.plan.mapFailed`) : la liste des lieux marche sans.
8. [T] **Lecture et envoi.** Même mécanique que la photo (point 3 de 11.15) : le cadre d'envoi de GFS télécharge la pièce jointe (jeton dans l'adresse, origine opaque), la page la réduit à **2048 px de grand côté au plus** (JPEG reste JPEG, le reste devient PNG, un SVG de 2 Mo au plus se garde tel quel) et la montre en `data:` : la politique de contenu ne bouge pas. Six plans au plus restent en mémoire (une image de plan pèse plus que mille photos). L'envoi : « Image du plan… » (« Remplacer l'image… » et « Retirer » quand il y en a une) ouvre le sélecteur de fichiers du système ; l'image choisie (20 Mo au plus, une image que le navigateur sait lire) est réduite à 2048 px, envoyée par le cadre, puis **une seule `UpdateRecord`** cite la pièce jointe dans `Plan` (`['L', numéro]`) ; « Retirer » écrit `null`. Rien ne part avant le geste ; un fichier refusé (pas une image, trop lourd) est dit dans le pied sans rien écrire ; un refus de Grist (règle d'accès) est dit tel quel (`an.plan.imgRefused`).
9. [D] **Qui peut le faire : les administrateurs du document** (GFS l'a prouvé : `isOwner`), quand la table a sa colonne `Plan` et que GFS sait envoyer un fichier ; sinon les boutons sont **grisés avec leur raison** (`an.plan.imgAdmin`, `an.plan.noPlanCol`, `an.img.noUpload`), un clic la dit : jamais masqués, jamais écrits sur une colonne absente. Grist garde le dernier mot.
10. [M] Mesuré dans un vrai Grist 1.7.19 (propriétaire, Chromium 700 × 400 à la vraie souris, français clair et anglais sombre, console de GFS muette) : faits vérifiés, 200 (lot 1), 201 (lot 2) et 202 (lot 3). **Non mesuré sous Firefox** (consigne du porteur du 27/11 : pas d'essai Firefox sauf bug précis à reproduire). **Pas mesuré** : docs.getgrist.com et l'instance de la DINUM ; un non-propriétaire (ses boutons grisés sont essayés en code seulement) ; le pincement au doigt. **Pas fait (lots suivants)** : l'éditeur de tracé (point 13), le sélecteur d'étage avec décompte et les filtres sur le plan, le lien « Voir sur une carte en ligne » et le fond OpenStreetMap en option (extension « Fond de carte », grisée sans elle).
11. [D] **Le tracé d'un lieu (lot 3).** Chaque lieu peut porter son tracé dans `Shape` (texte JSON), posé sur le plan **de son parent** : un rectangle `{"t":"r","x":120,"y":80,"w":300,"h":200}` ou un polygone `{"t":"p","p":[[120,80],[420,80],[420,280]]}`, en **unités du plan** : la largeur de l'image vaut 1000, la hauteur suit son rapport (un plan remplacé par le même en plus net garde ses tracés). Un texte qu'on ne comprend pas (pas du JSON, un nombre qui n'en est pas un, moins de trois angles, plus de 64, aucune surface) donne un lieu sans tracé : il reste dans la liste, jamais une erreur, jamais un texte lu comme du code. Les nombres s'écrivent au dixième.
12. [D] **Ce que la vue dessine.** Un lieu montre l'image qu'il porte, sinon celle de son plus proche ancêtre qui en porte une (un local se montre sur le plan de son étage). Par-dessus l'image, un calque SVG (caché aux lecteurs d'écran et hors du clavier : les cartes des lieux et les lignes des personnes, à côté, font les mêmes gestes) : chaque lieu tracé se **clique comme sa carte** (descendre dans le lieu ; un lieu de passage ou de service est grisé, en pointillés, et dit pourquoi) ; le bureau à repérer est plein ; son nom et son décompte (« 2/3 ») s'écrivent dans la forme **à taille d'écran** (12 px, quel que soit l'agrandissement : `--px` dit combien d'unités vaut un pixel), entiers sur une ligne ou sur deux entre deux mots, **jamais coupés** (« Bureau 1… » ne dirait pas lequel) : quand rien ne tient, la forme garde son nom en survol et au zoom. **Au cran du local** (le lieu ouvert n'a pas d'image à lui) le plan de l'étage se **cadre** sur lui (`focusView`, avec de la marge, jamais plus que 8×), les autres lieux s'estompent et le local montre ses places : une pastille pleine par occupant (un clic ouvre sa fiche), une vide par place libre (`Capacity`), au milieu du tracé et jamais dans le creux d'un L. Les trois boutons de zoom sont dans une colonne **à côté** du cadre (jamais sur l'image : un tracé en haut à droite resterait cliquable). Un glisser ne commence qu'au-delà de 4 px : un clic simple reste un clic, même agrandi.
13. [D] **Tracer les locaux (lot 3b ; demande du porteur du 27/11 : « tracer les bâtiments, les étages et les locaux sur l'image », « créer un local : nom, usage, places »).** Le bouton « Tracer les locaux… » (colonne de boutons à côté du cadre du plan, grisé avec sa raison, jamais masqué) ouvre la fenêtre de tracé du lieu dont on voit l'image : le plan à gauche, la liste des locaux de ce lieu à droite (avec recherche, état « tracé », « à tracer » ou « nouveau »). **Réservé aux administrateurs** du document (la preuve de GFS, jamais devinée ; Grist garde le dernier mot par ses règles d'accès) et à une table qui a sa colonne `Shape` ; sinon grisé, un clic dit pourquoi. **Rien ne s'écrit avant « Enregistrer le tracé »** : le brouillon (`annuaire-trace.js`, `Draft`) garde les tracés posés, retirés ou ajustés et les locaux créés ; Échap, « Annuler » et un refus de Grist n'écrivent rien (Échap avec un brouillon demande avant d'abandonner, et dit combien de changements se perdraient). **Gestes** : « Choisir et ajuster » (déplacer un tracé, tirer un angle, flèches par cran de grille, Suppr), « Rectangle » (tirer), « Polygone » (cliquer les angles, Entrée, double clic ou premier point pour fermer, Retour arrière retire le dernier angle), grille aimantée de 10 unités (un centième de la largeur du plan) qu'on coupe, annuler et rétablir (cent gestes, Ctrl+Z et Ctrl+Y), zoom et déplacement (molette, boutons, Espace ou bouton du milieu). Un rectangle de moins de 10 unités de côté et un polygone sans surface ne se posent pas, et le dit. **« Nouveau local… »** : une fenêtre du widget (nom, usage bureau, salle de réunion, circulation ou technique, places) ; un usage de passage n'a pas de places (champ grisé, avec sa raison) ; un nom déjà porté par un autre local du lieu est signalé, pas refusé. **Ce que Grist reçoit, d'un coup** (`applyUserActions`, une seule liste) : une `UpdateRecord` par tracé changé (un tracé retiré s'écrit vide), une `AddRecord` par local créé (`Name`, `Kind` d'après la profondeur du lieu (local sous un étage), `Use`, `Capacity` si le lieu a des places, `Parent` = le lieu, `Shape`), jamais une colonne que la table n'a pas (une seule annulerait le lot). Un local se trace sur l'image du lieu qui la porte ; un lieu sans image ne propose pas le tracé. Le pointeur se lit dans le cadre **sans son liseré** (un pixel de trop valait deux unités et demie du plan : trouvé dans le vrai Grist).
14. [D] **Se déplacer, filtrer, situer sur une carte (lot 4 ; demande du porteur du 27/11 : « voir sur le plan » soigné, sélecteur d'étage, filtres).** **Les lieux du même cran** : aux crans « bâtiments » et « étages », une rangée de boutons au-dessus du plan nomme les lieux frères (les bâtiments du site, les étages du bâtiment), chacun avec son décompte de personnes, celui où l'on est enfoncé (`aria-pressed`) ; un clic y va sans remonter. Elle est rangée dans l'en-tête du volet (jamais sous le plan, qu'on ne verrait pas à 700 × 400) ; un local ou un lieu sans frère n'en a pas. **Les filtres de l'annuaire se voient sur le plan** : quand la recherche ou un filtre écarte des personnes, les lieux (cartes et tracés) où plus personne ne correspond sont **estompés, jamais cachés** (le local grisé de passage ou de service ne change pas, ni celui où l'on est) ; le décompte ne compte que les personnes retenues ; la recherche effacée, tout revient. **« Voir sur une carte en ligne »** : un lien (`<a>`, nouvel onglet, `rel="noopener noreferrer"`) vers OpenStreetMap, **rien n'est chargé dans GFS** : pas de bibliothèque, pas de fond de carte, aucune adresse ajoutée à la politique de contenu ; le lien se calcule sur le lieu ou, à défaut, sur son plus proche ancêtre qui en porte un (un étage se situe par l'adresse de son site) : par les coordonnées (`Lat` et `Lng`, `?mlat=…&mlon=…#map=18/…`) quand elles sont posées, sinon par l'adresse (`search?query=`, texte encodé). **Des coordonnées (0, 0) valent « pas de coordonnées »** (une cellule numérique vide vaut 0 dans Grist : sans cette règle, tout lieu sans coordonnées serait situé au large de l'Afrique), de même hors de ±90° / ±180°. Ni l'un ni l'autre : le bouton reste là, grisé, un clic dit quelles colonnes remplir (`an.plan.noGeo`). Les lieux et leurs adresses sont lus de la table des lieux : une adresse ne part vers OpenStreetMap qu'au clic de la personne, et la bulle d'aide le dit (`an.plan.geoHint`).
15. [D] **Le fond de carte OpenStreetMap (lot 5 ; demande du porteur du 27/11 : « une option pour que ça puisse être connecté sur OpenStreetMap au lieu d'un fond de carte fixe » ; choix du 01/12 : « une case dans le réglage de l'annuaire »).** Une case « Fond de carte OpenStreetMap » dans l'onglet « Lieux » du réglage (`plan.map`, **décochée par défaut**, grisée avec sa raison tant que la table des lieux n'est pas choisie) ouvre un bouton « Carte » sur la vue « Plan » (à côté du lien « Voir sur une carte en ligne »). Le texte de la case dit **ce qui sort du navigateur et quand** : rien ne se charge avant que quelqu'un appuie sur « Carte » ; son navigateur télécharge alors la bibliothèque de carte depuis `cdn.jsdelivr.net` (avec la copie de GFS en secours) et les tuiles depuis `tile.openstreetmap.org` ; ces services voient son adresse IP et la zone regardée ; aucun nom, personne ni adresse de l'annuaire ne leur est envoyé. **Ce que la carte montre** : les lieux du cran où l'on est qui ont leur position (colonnes `Lat` et `Lng`, aucun géocodage : une adresse seule ne place rien ; (0, 0) = cellule vide, point 14), chacun avec son décompte de personnes (les personnes que l'annuaire montre) ; au premier cran, tous les bâtiments et sites placés (un site sans position montre ses bâtiments) ; au cran d'un site ou d'un bâtiment, ses enfants placés, sinon lui-même (ou son plus proche ancêtre placé : la carte dit où il se trouve) ; le bureau à repérer est en évidence, un lieu où plus personne ne correspond à la recherche est estompé (comme sur le plan). Un clic (ou Entrée) sur un repère va au lieu, comme la carte du lieu. À un étage ou un local la carte n'a rien à dire (son plan se voit) : « Carte » est **grisé avec sa raison** (`an.geo.off`, `an.geo.deep`, `an.geo.none`), jamais masqué ; il reste enfoncé tant que la personne ne l'a pas éteinte.
16. [T] **Le cadre de la carte.** La carte se dessine dans `carte/index.html`, un cadre de GFS **isolé** (`sandbox="allow-scripts"`, sans `allow-same-origin` : origine opaque, ni la page de GFS ni le stockage ne lui sont accessibles) et qui n'existe que tant que la carte est montrée (le cadre est retiré quand on éteint « Carte » ou qu'on change de cran : la page, Leaflet et les tuiles ne sont plus demandés). GFS ne peut imposer aucune politique à un sous-cadre : la page porte la sienne, écrite par `outils/carte.mjs` d'après `bibliotheques/catalogue.json` (une seule source pour les adresses et les empreintes) : `default-src 'none'`, `script-src 'self'` + l'adresse exacte de `leaflet.js` au CDN, `style-src 'self'` + celle de `leaflet.css`, **aucune image**, ni `connect-src`, ni cadre, ni formulaire, ni style en ligne. **Les tuiles sont chargées par la page de GFS, pas par le cadre** (`js/annuaire/annuaire-geo-tiles.js`, décision du porteur du 01/12 : « GFS charge les tuiles ») : un document d'origine opaque n'envoie **aucun en-tête Referer** (mesuré dans Chromium avec un serveur d'images indépendant : aucun Referer, ni avec `<meta name="referrer">`, ni avec `referrerpolicy`, alors que `allow-same-origin` ou l'absence de `sandbox` l'envoient), et la politique d'usage des serveurs de tuiles d'OpenStreetMap exige un Referer valide. Le cadre demande donc `{ type: 'tile', id, z, x, y }` (trois entiers, jamais une adresse ; GFS refuse un zoom hors de 0 à 19 ou une colonne ou ligne hors des 2^zoom du monde), GFS charge `https://tile.openstreetmap.org/z/x/y.png` (huit à la fois, soixante-quatre en attente au plus, l'adresse du site seule pour Referer, **en mode CORS** : une image d'un autre site demandée sans lui donne une image décodée que le navigateur refuse de transférer, `DataCloneError`, mesuré ; les tuiles d'OpenStreetMap répondent avec `Access-Control-Allow-Origin: *`) et lui rend l'image décodée (`ImageBitmap`, transférée par le canal), que le cadre dessine sur un canevas ; le cadre qui part ou se recharge abandonne ce qui se charge. **La seule ligne ajoutée à la politique de la page de GFS** : `img-src 'self' data: https://tile.openstreetmap.org` (des images, de cette adresse seule ; `test/csp.test.mjs`). **Leaflet 1.9.4** vient du CDN avec son empreinte (SRI sha384) ; s'il ne répond pas, ou si le fichier ne correspond pas à l'empreinte, **la copie de GFS** (`vendor/leaflet/`, `vendor/leaflet-css/`, même empreinte) prend le relais ; si elle manque aussi, le cadre dit la panne. Licence de Leaflet : BSD-2-Clause (compatible GPL 3.0), `LICENCES.txt` à côté de chaque copie. GFS et le cadre se parlent par un **canal privé** (`MessageChannel`, un port remis à chaque chargement du cadre : aucun message de la page ne le traverse, le courtier n'en voit aucun) ; GFS envoie `{ type: 'show', points, labels, tokens, fit }` (au plus 500 repères, des textes seulement, jamais du HTML : les noms entrent par `textContent`), reçoit `ready`, `fail`, `pick` (un numéro de lieu entier), `link` (la mention « © OpenStreetMap » : **c'est GFS qui ouvre** la page du droit d'auteur, le cadre n'a aucun droit de fenêtre), `escape` (un cadre qui a le clavier le garde et GFS ne voit pas ses touches : Échap rend le clavier au bouton « Carte » de la page, un second Échap remonte d'un cran) et `tile` (ci-dessus). Les couleurs sont celles de la charte, résolues pour le thème courant et envoyées sous forme de jetons (une valeur qui n'a pas la forme d'une couleur est ignorée). Quand les tuiles ne viennent pas, la carte le dit (une note, les repères restent). Le volet qui se redessine (la recherche) **ne retire pas le cadre** (`js/ui/sync-children.js` : un `iframe` déplacé recharge sa page), et la carte ne se recadre que quand l'ensemble des repères change.
17. [M] Mesuré dans un vrai Grist 1.7.19 (propriétaire, Chromium 700 × 400 à la vraie souris et au vrai clavier, français clair et anglais sombre, console de GFS muette) : faits vérifiés, 212. **Non mesuré sous Firefox** (consigne du porteur du 27/11). **Pas mesuré** : les vraies tuiles d'OpenStreetMap et l'acceptation de leur Referer (le nuage n'atteint pas ce serveur : le laboratoire sert les tuiles et la bibliothèque à l'adresse que la page appelle, avec les octets de la copie ; ce qui est mesuré, c'est que la page de GFS envoie `http://…/` pour Referer et que le cadre n'en envoie aucun), le vrai CDN jsDelivr, docs.getgrist.com et l'instance de la DINUM (un pare-feu qui bloquerait `tile.openstreetmap.org` ou `cdn.jsdelivr.net` donne la note « les tuiles ne s'affichent pas » ou le secours par la copie, mais pas essayé chez eux).


### 11.17 Le guide des démarches : qui contacter pour quoi (demande du porteur le 27/11 : « une cartographie des procédures, genre qui contacter pour faire ci ou ça », liée à l'annuaire ; choix : « Champs par type, plus un texte libre » ; lots 1 à 4a ; `js/guide/*.js`, `js/shell/guide-entry.js`, `js/files/guide-files.js`, `js/files/doc-tools.js`, `js/i18n/i18n-guide.js`, `css/guide.css`, `labo/run-guide.mjs`, `test/guide*.test.mjs`, `test/pages/guide.js`, faits vérifiés, 204)

1. [D] **Un guide = une ligne de `GFS_Guides`** (`Name`, `Table`, `Config` en JSON, `Parent` et `Copy` réservées aux sous-guides), table que GFS crée avec l'accord de la personne. Les démarches restent dans **une table du document** que la personne désigne ; GFS peut la créer (`Guide_Procedures` : `Title`, `Keywords`, `Steps`, `Details`, puis `Parent`, une référence à la table elle-même), avec l'accord donné dans une fenêtre qui nomme ses colonnes. Ouvrir ou lire ne crée rien.
2. [D] **La démarche mère et les thèmes.** Une démarche sans mère est un thème. Une mère absente ne rattache pas (la démarche reste à la racine) ; une boucle met ses membres à la racine et se dit dans « À vérifier ».
3. [D] **Qui contacter : un rôle = une colonne.** Le type de la colonne dit ce qu'elle désigne : une référence à la table de l'annuaire du guide = une personne ; une autre référence = un service (on retrouve son ou ses responsables dans l'annuaire) ; du texte = un poste (ceux qui le tiennent) ou, sans annuaire, un texte simple. Réglages de rôle : « Pour demander », « Pour faire valider », « En cas de problème », « À défaut », ou un rôle à soi. **Héritage** : un rôle vide prend celui de la mère, de proche en proche ; en choisir un remplace celui de la mère pour la démarche et ce qui est dessous. **« À défaut »** remplace un contact introuvable (poste vacant, service sans responsable, fiche supprimée ou masquée par « Ma présence »). Les coordonnées ne sont jamais retapées : elles viennent de l'annuaire, vu comme le voit un lecteur ordinaire.
4. [D] **Les types de démarche (option A).** `Config` porte `kind` (la colonne du type), `fields` (`{ id, label, col, shape }` ; formes : ligne, paragraphe, liste, adresse web) et `types` (`{ id, label, glyph, fields, roles }`), au plus 16 champs et 12 types, un identifiant `^[a-z][a-z0-9]{0,23}$`, une colonne ne sert qu'à un seul usage. Six types livrés (Demande, Information, Signalement, Rendez-vous, Parcours, Contact seul) et treize champs livrés s'installent d'un geste, **en créant des colonnes de texte seulement avec l'accord de la personne** ; la personne écrit les siens. Un champ d'un autre type n'est ni montré ni écrit. Une adresse web ne devient un lien que si elle commence par `http://` ou `https://` (ouverte à part, `rel="noopener"`). Un parcours range ses sous-démarches par jour relatif (`J−90`, `J+15`). « Voir sur la carte » est grisé (lien futur avec le plan des bâtiments, 11.16).
5. [D] **Écrire une démarche** (administrateurs et éditeurs : ce que Grist laisse faire) : « Nouvelle démarche » / « Modifier » / « Supprimer ». **Seuls les champs changés s'écrivent, jamais une colonne absente** (une seule colonne inconnue annulerait tout le lot) ; supprimer une démarche passe ses filles à la racine dans le même lot ; la mère proposée exclut la démarche et ce qui est dessous (une mère sous soi ferait une boucle). Un champ dont la colonne manque ou n'est pas d'un type que GFS écrit est **grisé avec sa raison**.
6. [D] **Les vues.** Thèmes (tuiles), Liste (arbre et lignes), **Plan** (arbre de gauche à droite en HTML, sans bibliothèque ; contact plein = propre, pointillé = repris de la mère, thème sans contact en rouge ; replié au-delà de 40 démarches), **Contacts** (à l'envers : chaque interlocuteur avec les démarches qui le citent, les introuvables en tête), **À vérifier**. La recherche porte sur le titre, les mots-clés et les étapes (mots dans n'importe quel ordre, accents et casse ignorés).
7. [D] **L'annuaire reste ignorant du guide.** La fiche d'une personne a une section « Démarches » et un bouton « Voir les démarches » ; il ne sait qu'une chose : le document a une table `GFS_Guides`. Sans elle, le bouton est **grisé, un clic dit pourquoi**. Au clic, le guide qui s'appuie sur cet annuaire s'ouvre sur les démarches où la personne est le contact (par son nom, son poste ou le service dont elle est responsable ; « hérité » dit quand la démarche tient ce contact de sa mère) ; aucun guide ne s'y appuie : la phrase le dit. **La fenêtre de l'annuaire se ferme juste avant l'ouverture du guide** (fermée après, elle laissait la page de GFS non cliquable : mesuré, cause non relue dans le code).
8. [D] **« À vérifier ».** Points relevés, du plus grave au moins grave : boucle ; contact introuvable (fiche, poste vacant, service sans responsable : dit par la démarche qui nomme le rôle, pas par chacune de ses filles) ; aucun contact (dit une fois, sur la démarche du haut) ; pas relue depuis `reviewMonths` mois (12 par défaut, 0 : jamais ; demande la colonne « Vérifiée le ») ; brouillon. Le brouillon est une case (ou un texte « brouillon », « draft », « oui », « true ») : **un confort, pas un verrou** (seul Grist arrête).
9. [D] **Le seul geste d'écriture de la vue : « Marquer vérifiée »** : écrit la date du jour dans la colonne « Vérifiée le » de la démarche (secondes depuis 1970 à minuit UTC pour une colonne de date, « aaaa-mm-jj » pour une colonne de texte), rien d'autre. Grisé, un clic dit pourquoi, sans colonne de relecture, sur un document en lecture seule ou sur une colonne d'un autre type.
10. [T] **Les ouvertures.** Le module ne se charge qu'au premier clic (bouton de la barre, bouton de l'explorateur, « Nouveau > Guide ») ; le type de fichier « Guide » est magenta (7e famille, `--t-guide*`). La fenêtre prend `--win-l` (`--win-xl` reste à l'Annuaire).
11. [D] **Retour du porteur du 30/11 : l'interface des démarches** (carte « Les deux » choisie). (a) **Plus de « null » à l'écran** : `replaceChildren(null)` écrit le texte « null » ; toute fenêtre du guide remplit son corps par `fill()` (`js/guide/guide-fill.js`), qui laisse de côté `null`, `undefined` et `false` ; `test/guide-null.test.mjs` le garde et le labo balaie l'écran de chaque étape. (b) **L'assistant « Nouveau guide »** (`js/guide/guide-wizard.js`) : une page, le nom et l'annuaire ; le bouton « Créer le guide » est l'accord de la personne (une seule question, au lieu d'une par table) ; il crée la table des démarches, une colonne « Contact » qui vise l'annuaire choisi et `GFS_Guides` ; « Réglages avancés » mène au réglage complet. (c) **La saisie d'une démarche se fait dans la fenêtre du guide**, pas dans une fenêtre par-dessus : deux colonnes (le contenu ; la place, le statut et les contacts), « Annuler » et Échap quittent, des saisies non enregistrées demandent confirmation (« Abandonner » / « Continuer la saisie »), la saisie **reste** si l'écriture échoue ; pendant la saisie, la vue, la recherche, le changement de guide et le réglage sont grisés. (d) **L'ajout rapide** (liste du guide) : un titre, Entrée ; la démarche naît sous la démarche dont la liste montre le dessous (un thème sans nœud), **seuls le titre, la mère et le statut s'écrivent** ; avec une colonne de statut que GFS sait écrire, elle naît en brouillon (elle n'a rien d'autre à dire encore) ; grisé, il dit pourquoi.
12. [D] **Un guide neuf n'est pas vide (retour du porteur du 01/12, carte « Types + Tuto + exemples »)** : l'assistant crée, avec le même accord, les quatorze colonnes de texte des six types livrés (installés dans la configuration), puis écrit un « Tuto GFS » (un thème de six sous-démarches : trouver, écrire, ranger, dire qui contacter, garder à jour, retirer) et cinq exemples (Arriver au travail et ses quatre étapes J−30 à J+30, Poser un congé, Réserver un véhicule, Signaler un incident, Qui contacter pour un souci informatique ?) : seize démarches, dans la langue de GFS (`js/guide/guide-starter.js` pour la structure, `js/i18n/i18n-guide-starter.js` pour les mots). Le **contact** de chaque exemple est écrit **en texte seulement quand la colonne « Contact » est du texte** (guide sans annuaire) ; avec un annuaire elle reste vide : GFS ne choisit pas une personne à la place de la personne. La configuration garde les numéros de ligne écrits (`starter`, au plus 100) ; tant qu'il en reste, l'accueil montre un bandeau « Retirer le tuto et les exemples » : après confirmation, ces lignes partent **d'un seul lot, même modifiées** ; les démarches de la personne qui étaient dessous passent à la racine. Grisé comme le reste quand le document ne s'écrit pas. Le réglage avancé ne crée ni types ni tuto. **Sans annuaire** le guide marche entièrement (contacts en texte, boutons de l'annuaire grisés). Les jours d'un parcours se lisent « J−30 » ou « D−30 ».
13. [M] Mesuré dans un vrai Grist (propriétaire, Chromium 700 × 400 à la vraie souris, français clair et anglais sombre, console de GFS muette) : faits vérifiés, 204, 207 et 209.
14. [D] **Un modèle de démonstration dans « Nouveau > Depuis un modèle » (demande du porteur, 10/12 : « un template de guide permettant de démontrer la feature, il créera ses tables »).** Le guide est un module de GFS (`integre`), pas une app : son manifeste (`GUIDES_MANIFEST`) déclare `modeles.catalogue` comme celui d'une app (2.2), le contrôleur le passe à la galerie (`templateSources`), et la pastille « Guide » porte la carte « Guide de démonstration » (`modeles/guide/modeles.json`, un modèle `tables: true`). Un manifeste `integre` n'a ni app à installer ni extension à attendre ni `ouverture.modele` : sa carte n'est grisée que sans l'accès complet (`lockOf`), son nom d'app est celui de la suite (`{nom.gfs}`) et son pied de page dit que GFS annonce ce qu'il ajoute (`tp.idleModule`, `tp.chosenModule`). « Créer » n'ouvre aucune app : `openTemplate` appelle `newGuideDemo` (`js/shell/guide-entry.js`), le guide s'ouvre, **une seule question nomme les tables** (`Demo_Services`, `Demo_People`, `Demo_Procedures`, et `GFS_Directories` et `GFS_Guides` si elles manquent ; les noms prennent un numéro quand ils sont pris), dit les nombres (6 services, 10 personnes, 14 démarches) et que les adresses sont en `@demo.example` ; « Créer la démonstration » est l'accord (aucune autre question), « Annuler » n'écrit rien et referme la fenêtre que la démonstration a ouverte. L'écriture (`js/guide/guide-demo-run.js`, d'après le plan pur de `js/guide/guide-demo.js`) : les services (pôle, service), les personnes (annuaire : poste, « responsable », service, niveaux pôle puis service), la ligne de l'annuaire, la table des démarches avec ses rôles (une personne, un service, un poste, « À défaut »), son brouillon et sa relecture, les colonnes des six types, la ligne du guide, puis les démarches **une profondeur après l'autre** (la mère avant la fille). Les personnes sont **inventées** (adresses en `demo.example`, domaine réservé aux exemples). Le contenu montre chaque mécanisme : héritage (« Poser un congé » reprend « Ressources humaines »), parcours aux jours relatifs, poste vacant qui retombe sur « À défaut », service sans responsable, brouillon, démarche jamais relue : « À vérifier » n'est pas vide. Le guide de démonstration n'écrit pas le journal du tuto (pas de bandeau « Retirer le tuto ») : ce sont des tables à garder ou à supprimer dans Grist. Essais : `test/guide-demo.test.mjs` (12), `test/entries.test.mjs` (la carte), `labo/run-guide-demo.mjs` (36 vérifications, quatre passes), faits vérifiés, 293.
15. [N] **Pas décidé, rien codé** : les sous-guides (copie + verrou de Grist + « Actualiser », comme les sous-annuaires, 11.10) ; « insérer » et « choisir » une démarche dans une app (aucune app ne le demande ; une app qui le voudra l'écrit dans la section « Demandes à GFS » de son `GFS-ETAT.md`).

### 11.18 Les notifications : suivre un fichier, ses commentaires, ses propositions, et les tags d'annuaire (demande du porteur le 01/12 : « un vrai module de notifications », carte « Tout : suivre, commentaires, tags » ; `js/sharing/watch-*.js`, `js/sharing/tags.js`, consignes Publipostage+ 112, 113 et 114, Grist-BI 031 et 032)

La cloche (11.7, « La cloche Notifications », et `GFS_Notifications`, faits vérifiés 179) annonçait ce qu'on vous partage. Elle annonce aussi, depuis ce lot, ce qui se passe sur un fichier **suivi**, et ce qui **vous cite**. Les commentaires et les propositions de modification restent à l'app (guide des apps, section PDF : « GFS n'écrit jamais la table d'une app et ne reçoit aucun commentaire ») : **GFS lit, avec les droits de la personne, ce que l'app a déclaré, et l'annonce ; l'app n'envoie rien à GFS.**

1. [D] **Suivre un fichier** : « Suivre » / « Ne plus suivre » dans le menu d'un fichier d'app. Une ligne de `GFS_Filing` par (personne, fichier suivi), écrite par la personne seule : `App` = `gfs-watch`, `File` = la clé du fichier (`app:identifiant`), `Value` = ce que la personne sait déjà, en JSON (`{ at, by, c, p }` : la date et l'auteur de la dernière modification, le dernier commentaire, le nombre de propositions). Au premier « Suivre », cet état est celui du jour : rien du passé n'est annoncé. Un lecteur du document (Grist refuse toute écriture) a l'article **grisé, un clic dit pourquoi**. Aucune table de plus.
2. [D] **Ce que GFS annonce d'un fichier suivi** : (a) **modifié** : la date ou l'auteur de la dernière modification a changé et l'auteur n'est pas la personne (`colonnes.date` et `colonnes.par`, déjà lues, rien de plus) ; (b) **commentaire** : une ligne de plus dans la table que l'app déclare (point 5), écrite par un autre ; (c) **proposition** : le nombre de propositions de modification en attente a augmenté (`colonnes.propositions`, point 6). GFS ne lit jamais le contenu d'un fichier : rien d'autre n'est annoncé.
3. [D] **Une ligne par nouveauté, écrite chez la personne seule** (comme les partages, 11.7) : `GFS_Notifications`, `Type` = `modifie`, `commentaire`, `proposition` ou `mention`, `Target` = la clé du fichier, `By` = l'auteur, `Key` = ce qui la rend unique (`modifie|fichier|auteur|quart d'heure` : une série d'enregistrements d'une même personne fait **une** ligne par quart d'heure ; `commentaire|fichier|numéro de ligne` ; `proposition|fichier|nombre` ; `mention|fichier|numéro de ligne`). Elle n'existe que si GFS est ouvert chez la personne : **ni GFS ni le document ne peuvent la joindre quand elle n'est pas là** (étude du 25/11, section 2). Un lecteur du document n'écrit rien : ses notifications se calculent comme avant et son « lu » reste dans son navigateur.
4. [D] **La cloche range par fichier** (retour du porteur du 01/12 : « une notif mère « x modifications sur le document X », et en dessous, au clic, le détail »). Plusieurs nouveautés du même fichier font **une ligne mère**, repliée (« 3 modifications sur « Contrat » », ou « 4 nouveautés sur « Contrat » » quand elles sont de sortes différentes), dont le clic déplie le détail en dessous, en retrait (« Anne a modifié », « Bruno a commenté », l'heure à droite) ; un clic sur un détail ouvre le fichier et le marque lu. Une seule nouveauté reste une ligne simple.
5. [D] **`commentaires` : la table de commentaires que l'app déclare** (GFS écrit la déclaration dans le manifeste, 2.4 ; l'app ne change rien à ses commentaires pour cela) : `{ table, fichier, auteur, date, texte }`, les noms de colonnes de l'app (`noms`, 2.4, point 6, s'y applique) ; `fichier` porte l'`id` de la ligne du fichier. L'auteur est une adresse, ou « Nom <adresse> » ; la date, une date Grist en secondes ou un texte ISO 8601. Une ligne sans fichier ou sans date est ignorée. Une table absente, illisible ou refusée ne gêne rien : rien n'est annoncé. GFS la relit au plus toutes les 15 secondes (une minute quand la dernière lecture a été longue), jamais page cachée. **Le manifeste est refusé** quand une de ces cinq clés manque ou n'est pas du texte, ou quand `table` sort du préfixe de l'app. **Publipostage+ la déclare** (`Publipostage_Commentaires`, ou `Publipostage_Comments` dans un document aux noms anglais : GFS adapte les noms comme pour les fichiers) ; les lignes d'un fil de PDF, qui n'ont pas de modèle, ne disent rien d'un fichier.
6. [D] **`colonnes.propositions` : le nombre de propositions de modification en attente d'un fichier** (Publipostage+ : le suivi des modifications) : une colonne entière du fichier que **l'app tient** à chaque enregistrement et à chaque « Accepter » ou « Refuser ». Facultative : une colonne absente, vide ou non entière ne dit rien. **Jamais lue pour l'index des noms** : une app qui l'ajoute ne rend pas incomplet un index déjà créé (11.18 point 9).
7. [D] **Le tag d'une personne dans un texte** : `@[Nom](adresse)`, où `Nom` est un texte de 80 signes au plus sans `]` ni retour à la ligne et `adresse` une adresse e-mail sans espace ni parenthèse. C'est ce que l'app **écrit** dans le texte du commentaire quand la personne en tague une ; elle le montre en pastille avec `Nom`. La personne vient de l'annuaire du document par `choisirPersonne` (5.4, point 16 ; `GfsLink.choosePerson` du kit 0.32.0, qui rend aussi le rôle du propriétaire dans `context().role`, 5.2 point 8) : l'app ne lit jamais l'annuaire. Publipostage+ et Grist-BI déclarent `actions.personnes.choisir` (2.7, point 8). GFS cherche **votre adresse** (majuscules ignorées) dans les tags de tous les commentaires déclarés que vous lisez, suivis ou non, et vous annonce `mention` (jamais pour le commentaire que vous avez écrit vous-même). Une personne citée qui n'a pas accès au document n'est pas prévenue : GFS n'y a pas de voie (point 3).
8. [D] **Le « @ » est réservé aux personnes** (décision du porteur du 01/12 : « réserver le @ pour les tags, comme partout, et trouver un autre caractère pour les valeurs dans PP+ ») : dans une app qui en offre, taper « @ » en début de mot ouvre le choix d'une **personne** de l'annuaire. Publipostage+ y citait une fiche de n'importe quelle table : cette citation passe à **« & »** (réglable avec « # » et « § ») ; les pastilles déjà posées sont des pastilles, pas du texte tapé : aucun modèle existant ne change (consigne 112).
9. [D] **Les colonnes de notification ne rendent jamais un index incomplet** : la lecture par l'index des noms (11.7) ne refuse plus l'index quand il lui manque une colonne que seules les notifications demandent (`propositions`) ; les fichiers sont lus par l'index, sans proposition annoncée, jusqu'à ce que le propriétaire complète l'index. Les nouveaux index la portent.
10. [N] **Pas décidé, rien codé** : l'e-mail qui part tout seul (GFS n'envoie rien, « Prévenir par e-mail » reste un `mailto:`) ; les préférences par type (« ne plus m'annoncer les modifications ») ; suivre un dossier ou un espace ; une annonce quand le fichier suivi est supprimé ; l'annonce des commentaires d'un fichier que la personne ne lit pas.

### 11.19 Les tables liées à un fichier suivent son partage : les événements d'un agenda (décidé par le porteur le 03/12 : « Lots 1 et 2 d'un bloc » ; `js/sharing/sharing-linked.js`, `labo/run-agendas-liees.mjs`, `test/sharing-linked.test.mjs`, faits vérifiés, 231)

Un agenda de Calendrier+ est un fichier de l'explorateur (`fichiers[]`, 2.4) ; ses événements sont les lignes d'une autre table. Sans règle, quiconque lit le document les lit tous (mesuré). La réponse n'ajoute ni table, ni droit, ni fenêtre : **un seul socle de droits, le partage de fichiers** (11.7, point 13). L'annuaire (11.10) garde sa source de qui modifie une fiche (l'organigramme) et partage la mécanique (colonnes d'aide `GFS_…`, aperçu, une écriture, notes « GFS : … », retrait, structure fermée).

1. [D] **Le manifeste dit la table liée** : `fichiers[].partage.liees: [{ table, colonne }]` (2.4). La table est du préfixe de l'app et sa `colonne` est une Référence vers la table du fichier. Les noms sont ceux du document (l'adaptation des noms, 2.4, y passe comme pour `poids`).
2. [M] **Une règle d'accès de Grist ne traverse pas une Référence** (`rec.Agenda.Name` est faux, `rec.Agenda == 1` est vrai ; ni un indice, ni un appel de fonction : refus à la pose). GFS recopie donc sur la table liée les six listes que lisent les règles du fichier, **sous les mêmes noms** : `GFS_Readers`, `GFS_Writers`, `GFS_Admins`, `GFS_Denied`, `GFS_Cats`, `GFS_CatsWrite`, chacune `tuple($<colonne>.<liste> or ())`.
3. [D] **Les règles sont celles du fichier** (`fileRuleParts`, une seule source), avec deux changements : celui qui écrit ou administre ne **sort** pas une ligne de son fichier (la condition porte aussi sur `newRec`), et l'on n'**ajoute** une ligne qu'à un fichier où l'on écrit ou administre (`newRec`) ; plus de règle « à son nom », ni de lignes réservées. Sept règles, comme le fichier ; chacune porte la note « GFS : Partages · … » : « Retirer le partage » les retire avec les autres, les colonnes restent.
4. [D] **Une liasse, un aperçu** : le plan « Activer le partage » (ou « Compléter le partage… » quand la table liée arrive après) pose les colonnes du fichier, puis celles de la table liée, puis les règles ; la question du propriétaire dit les tables liées touchées (« Les tables liées à ces fichiers (…) reçoivent six colonnes d'aide et les mêmes règles »). La structure se ferme dans la même écriture à l'activation (11.7, point 13.n.d : sans cela un éditeur réécrit la formule d'une colonne d'aide, mesuré aussi sur la table liée).
5. [M] **Mesuré** (vrai Grist 1.7.19, sept comptes, 46 vérifications, faits vérifiés 231) : lecture, écriture et administration d'un agenda donnent les mêmes droits sur ses événements ; sans partage, rien ; groupe, « aucun accès » (la personne passe avant le groupe), Espace, catégories `@tous` et `@editeurs` ; un partage donné ou retiré joue aussitôt ; une personne en écriture ne déplace pas un événement vers l'agenda d'un autre et n'en crée pas sans agenda.
6. [T] **Ce que l'app doit tenir** : toujours créer un événement avec son agenda (un événement sans agenda n'est lisible que d'un propriétaire) ; vivre avec des agendas ou des événements qu'elle ne lit pas ; ne jamais lire ni écrire les colonnes `GFS_…`.
7. [D] **La corbeille ne purge rien** : mettre un agenda à la corbeille retire sa ligne (`suppression: { ligne: true }`) ; ses événements restent, renvoient à une ligne absente et ne sont lisibles que d'un propriétaire ; restaurer l'agenda remet sa ligne **au même numéro** quand il est libre (2.4, point 4) et tout se raccroche. Dupliquer un agenda (`copie: { ligne: true }`) copie la ligne seule : la copie a ses propres événements, vides. Un agenda supprimé pour de bon laisse des événements orphelins, que seule l'app peut proposer de purger.
8. [D] **Le volet « Mes agendas / Partagés avec moi / De l'Espace X » et le droit visible : décidé le 03/12** (option « Groupes et droits » de la carte « Que montre Calendrier+ de l'origine et du droit de chaque agenda ? ») : GFS dit à l'app l'origine et le droit de chaque agenda par l'appel `origines` (5.4, point 18, faits vérifiés 232) ; l'app en fait son volet et grise l'agenda en lecture seule, avec la phrase qui dit comment l'avoir en écriture ; Grist reste seul à refuser. **Pas décidé, rien codé** : le coût sur plusieurs milliers de lignes ; docs.getgrist.com et l'instance de la DINUM (mesuré sur 1.7.19). La table liée par une clé de texte et non par une Référence (les versions de Publipostage+, rangées par `Jeton`) est décidée au point 9.
9. [D] **Les versions d'un fichier : lues et écrites seulement par ceux qui écrivent le fichier (23/12, étude « Historique des modifications par app » ; le porteur : « Sécuriser d'abord, puis le magasin » ; `js/sharing/sharing-linked.js`, `labo/run-versions-partage.mjs`, `test/sharing-linked.test.mjs`, faits vérifiés 373)**. Mesuré le jour même (vrai Grist 1.7.19, quatre comptes) : les tables de versions de Publipostage+ (`Publipostage_Versions`, clé de texte `Jeton`) et de Board+ (`Board_Versions`, hors de `partage.liees` depuis la consigne 003) n'avaient **aucune règle** : tout le document les lisait (propriétaire, éditeur sans partage, même une lectrice du document), y compris le contenu d'un fichier non partagé et le texte « retiré avant le partage », et un éditeur y ajoutait (auteur forgé), modifiait et effaçait les versions d'un fichier où il n'a rien. Trois changements, tous additifs :
   - a. **Une clé de texte relie la table liée** : `partage.liees[].fichier` dit la colonne du fichier qui porte la même clé que `colonne` ; la colonne d'aide se lit `return tuple(($<colonne> and <fichiers>.lookupOne(<fichier>=$<colonne>).<liste>) or ())` (la garde `$<colonne> and` empêche une clé vide d'accrocher la première ligne du fichier sans clé). Le lien par clé ne demande **aucune colonne Référence** à l'app : Publipostage+ ne change rien. Il n'est posé que si la table liée porte la colonne et le fichier la colonne `fichier` (sinon rien n'est touché). L'adaptation des noms (2.4, `noms`) y passe : `colonne` et `fichier`.
   - b. **`acces: 'ecriture'`** : les règles sont celles du point 3 **sans la règle des lecteurs** (six règles au lieu de sept) ; un lecteur du fichier, qui lit le fichier, **ne lit pas ses versions**. Celui qui écrit ou administre le fichier lit, ajoute, renomme et élague **les versions de ce fichier seulement** ; personne ne déplace une version vers un autre fichier (`newRec`), n'en crée sans fichier ni sans clé.
   - c. **La suppression définitive emporte les versions** : Publipostage+ déclare `suppression.liees` pour ses versions (clé `Jeton`), comme Board+ (`Board_Versions`) ; sans cela `gfs-purge.js`, qui ne retire que les tables déclarées, les laissait. Board+ compte aussi `Board_Versions` dans `poids.liees` ; Publipostage+ les compte déjà.
   Mesuré (vrai Grist, sept comptes, vraie `planSharing`, vrais manifestes, 34 vérifications pour Publipostage+, 33 et un constat pour Board+) : avant « Compléter le partage… » une éditrice lit les six versions dont celles du fichier B ; après, le propriétaire lit tout, **ana (lecture sur A) rien**, bob (écriture) et cat (administration) les versions de A seulement, eve (écriture sur B) celles de B seulement, dan (aucun partage) et zoe (lectrice du document) rien ; bob ajoute, renomme et élague chez A, **pas chez B** (ajout, modification, déplacement, suppression refusés) ; l'ajout d'un fichier et de sa version **dans la même liasse** passe pour la clé de texte (Publipostage+) ; un partage donné, retiré ou « aucun accès » joue aussitôt.
   **Ce que cela ne fait pas, dit** : l'auteur et l'heure d'une version restent ce que l'app écrit (falsifiables par un éditeur du fichier) jusqu'au magasin du kit, qui les mettra par formule de Grist ; une table de versions créée par l'app **après** l'activation du partage n'est protégée qu'au « Compléter le partage… » du propriétaire ; `linkedCovered` ne voit pas un changement de mode (lecture vers écriture seulement) sur une table déjà couverte ; avec une Référence (Board+), une version ne naît pas dans la même liasse que son tableau (la Référence vise une ligne qui n'existe pas encore : refus mesuré, l'app enregistre d'abord le tableau) ; la phrase de la question du propriétaire (« six colonnes d'aide et les mêmes règles ») ne dit pas la règle des lecteurs en moins. **À dire aux apps** : consignes PP+ 137 (déclarer `partage.liees` en clé de texte et en écriture seulement, `suppression.liees`) et Board+ 007 (déclarer `Board_Versions` dans `partage.liees` et `poids.liees`) ; GFS les déclare dans sa copie du manifeste en attendant.

### 11.20 Les groupes de l'organigramme : un groupe qui suit un niveau de l'annuaire (demande du porteur le 03/12 : « harmoniser la gestion des permissions avec l'annuaire », « s'appuyer sur les niveaux hiérarchiques pour les groupes » ; maquette interactive validée le 03/12 : « c'est parfait go ! », option 1 seule ; `js/annuaire/annuaire-group*.js`, `js/annuaire/annuaire-lock*.js`, `js/sharing/sharing-model.js`, `labo/run-groupes-organigramme.mjs`, `labo/run-groupes-organigramme-ui.mjs`, `test/annuaire-groupes-*.test.mjs`, faits vérifiés, 240)

Un groupe de GFS réunit des personnes (11.3). Celui-ci prend ses personnes **dans un niveau de l'organigramme d'un annuaire** : « Pôle Ressources › Direction des finances », avec ou sans ses services. La personne qui change de service change de groupe, sans rien recharger. **La table de l'annuaire reste une table de données** : aucun attribut de personne (11.4, point 1 e), donc aucun rechargement à chaque modification d'une fiche.

1. [D] **Une ligne de la table des groupes**, deux colonnes de plus : `Node` (le niveau : la chaîne `\x1f<rang>:<valeur>`, la même que `nodeId` et que la colonne d'aide `GFS_Node` de l'annuaire) et `Scope` (`only` pour « ce niveau seulement », vide pour « ce niveau et dessous »). `Source` vaut `org:<table des personnes>` et `SourceEmail` dit la colonne des adresses ; la colonne `Members` (une formule) lit `GFS_Node` de la table des personnes : le niveau et ce qui est dessous, ou lui seul. Un groupe lu d'une colonne (11.3) ne change pas ; la formule garde chaque source quand les deux se mêlent.
2. [T] **Le niveau est un chemin, jamais un nom** : deux directions de même nom sous deux pôles ne se mêlent pas (la colonne lue du groupe d'avant les confondait : 1003 personnes au lieu de 502) ; « Pôle A » n'est pas le début de « Pôle AB » (la fenêtre compare au séparateur près). La fenêtre dit les homonymes, hors du groupe.
3. [T] **La première pose ne recharge qu'une fois, et dit pourquoi avant d'écrire**. Dans l'ordre : la colonne d'aide `GFS_Node`, les deux colonnes de la table des groupes, la formule des membres et la ligne du groupe (des formules et une ligne : **rien ne recharge**), puis **une seule liasse de règles** : l'adresse et les colonnes de niveau de l'annuaire ne se modifient plus que par les propriétaires (`user.Access in [OWNER]` `+U`, puis `-U`). Sans elle, une personne qui modifie sa propre fiche se rangerait dans un autre groupe et lirait ses fichiers (constaté : avec « chacun sa fiche » seul, une éditrice change sa direction). **Aucune règle sur la table entière** : les autres champs (téléphone…) restent modifiables comme avant, l'ajout et la suppression de fiches aussi. Grist recharge alors la page de tout le monde, **une fois** (11.5, point 3) ; GFS rouvre l'annuaire (`annuaire:group`) ou « Gérer les partages » sur l'onglet « Groupes » (`manage:groups`) en disant ce qui s'est fait. Le deuxième groupe, et les suivants, ne posent plus rien.
4. [D] **Rien n'est écrit sans l'accord de la personne** : la fenêtre « Avant la première pose » dit les colonnes ajoutées, la protection, le rechargement et les règles exactes (volet replié), « Annuler » d'abord. Seul un **propriétaire prouvé** (11.4, point 7) crée un groupe ; les autres voient le bouton **grisé**, avec la raison au survol (jamais masqué). Pas de groupe depuis la liste fusionnée de tous les annuaires ni depuis une copie (sous-annuaire) : le groupe se crée dans l'annuaire d'origine.
5. [D] **Les gestes** : le bouton « Groupe » de la barre de l'annuaire (le niveau vu est choisi d'avance), « Depuis l'organigramme… » dans « Gérer les partages » › « Groupes » (l'annuaire se choisit d'abord, une liste avec recherche), et, dans la liste des groupes, « Voir » (les adresses, lisibles des seuls propriétaires, 11.3), « Annuaire » (ouvre l'annuaire sur ce niveau) et « Supprimer ». Le groupe se **partage** comme un autre (sélecteur « Partager », origine « Organigramme »). Le partage n'est pas activé : une question qui mène à « Gérer les partages » (jamais une impasse).
6. [T] **Le verrou (11.10) en tient compte** : un groupe de l'organigramme demande **toujours** que l'adresse et les niveaux soient aux propriétaires seuls, quel que soit « qui modifie les fiches » ; seule cette protection posée, l'état du verrou est « groupes » (pas de verrou complet). **Retirer le verrou garde la protection et la colonne `GFS_Node`** tant qu'un groupe la lit (`planUnlock` avec `keep`) ; il ne reste « rien à retirer » une fois le verrou complet retiré. Supprimer le dernier groupe ne retire pas la protection : elle se retire par la fenêtre du verrou (défaut connu, voir ci-dessous).
7. [M] Mesuré dans un vrai Grist 1.7.19, quatre comptes puis l'écran seul : faits vérifiés, 240. **Ce que cela ne fait pas, et qui reste à décider** : la fiche d'une personne qui montre ses groupes, et « qui modifie les fiches » qui accepte un groupe (option 2 de la maquette, **codée ensuite : 11.21**) ; un niveau supprimé de l'annuaire laisse un groupe vide (dit « 0 personne » : « le niveau n'existe plus ») ; la protection reste posée quand le dernier groupe s'en va.

### 11.21 « Personnes d'un groupe » : un groupe de l'organigramme modifie les fiches, et la fiche montre ses groupes (option 2 de la maquette du 03/12 : « oui pour option 2 » ; `js/annuaire/annuaire-edit-rights.js`, `annuaire-lock.js`, `annuaire-setup-group.js`, `annuaire-fiche-groups.js`, `annuaire-groups-control.js`, `labo/run-groupes-editeurs.mjs`, `labo/run-groupes-organigramme-ui.mjs`, `test/annuaire-setup-group.test.mjs`, faits vérifiés, 241)

Suite de 11.20 : le groupe créé depuis un niveau sert maintenant à **dire qui modifie les fiches** de l'annuaire, et la fiche dit à quels groupes la personne appartient. Un seul vocabulaire, les groupes, entre l'annuaire et le partage.

1. [D] **Le réglage** : « Modification des fiches » a une règle de plus, « Personnes d'un groupe » (`config.edit.group = { name, node, scope }`, après « chacun sa fiche » et le rôle, avant la structure). Les personnes du groupe modifient **toutes** les fiches ; elles changent avec l'annuaire. Seuls les groupes de l'organigramme **de cet annuaire** se proposent (une liste avec recherche, le chemin sous le nom quand le nom a changé) ; un groupe de table ou de saisie n'a pas de niveau à suivre. La ligne est **grisée, avec sa raison**, quand l'annuaire n'est pas encore enregistré ou que la personne n'est pas propriétaire (les adresses d'un groupe ne se lisent que d'eux) ; le partage pas activé, la liste le dit. Un groupe supprimé reste dans la ligne et la liste dit qu'il n'existe plus (« remplacez-le ou retirez-le »).
2. [D] **Le nom se relit, le niveau se copie** : Grist cache les colonnes `Node`, `Scope` et `Members` d'un groupe à qui n'est pas propriétaire (11.20), alors qu'une éditrice doit voir « Modifier » ouvert ou grisé. Le réglage garde donc le **nom** (le groupe se relit par lui à chaque calcul, un groupe renommé ou supprimé n'ouvre plus rien) et une **copie du nœud et de la portée** (de quoi décider côté GFS sans lire la table des groupes). Une écriture à moitié faite (un nom sans nœud) n'en fait pas un groupe.
3. [T] **Côté GFS** (le bouton « Modifier » grisé, `editRight`) : l'ordre est administrateur, sa fiche, le rôle, **le groupe**, la structure ; la personne est dans le groupe quand le chemin de son niveau est le nœud, ou, sauf « ce niveau seulement », dessous (le séparateur compte : « Pôle A » n'est pas le début de « Pôle AB »).
4. [T] **Côté Grist** (le verrou, 11.10) : la colonne d'aide `GFS_Editors` ajoute les membres du groupe (`GFS_Groups.lookupOne(NameL=<nom en minuscules>).Members`, sous `try … except NameError` : sans table des groupes, ni erreur ni droit donné) ; la règle de la table ne change pas (`user.Email.lower() in rec.GFS_Editors`). La clé du verrou suit le groupe : changer de groupe dans le réglage fait proposer « Mettre à jour » ; la fenêtre du verrou dit le prix (« relu à chaque calcul… »). Le verrou partiel (protection des groupes seule) ne porte pas le groupe.
5. [D] **La fiche** : deux sections nouvelles, « Groupes » (ceux de la personne, avec leur origine : organigramme, table lue, saisie) et « Fiche modifiable par » (les administrateurs, et les règles allumées du réglage, groupe compris). **Grisé, jamais masqué** : une personne qui n'est pas propriétaire voit la section « Groupes » avec la raison (elle ne lit pas les adresses) ; le partage pas activé, la section le dit ; **pas de section** sur la liste fusionnée et sur une copie (l'information n'y a pas de sens).
6. [T] **Ce que cela coûte** : la colonne `GFS_Editors` de **chaque fiche** porte toute la liste des membres : ajouter des personnes coûte de plus en plus à mesure que le groupe grossit (mesuré : 200 ajouts en 0,3 s à 200 membres, 0,8 s à 400, 2 s à 600 ; faits vérifiés, 241). À garder pour des groupes de quelques centaines ; pour plus, désigner des personnes ou une structure.
7. [M] Mesuré dans un vrai Grist 1.7.19 (cinq comptes, pages ouvertes), puis à l'écran à 700 × 400, souris réelle, clair et sombre, français et anglais : faits vérifiés, 241. **Pas mesuré** : plus de mille personnes dans un groupe ; l'instance de la DINUM et docs.getgrist.com ; Firefox (aucun bug signalé). **Décidé en passant** (à rouvrir par une carte si le porteur veut autre chose) : un groupe de table ou de saisie ne désigne pas les éditeurs ; le nom se relit en direct, le niveau se copie ; le verrou partiel ne porte pas le groupe.

### 11.22 L'annuaire des lieux : un annuaire dont la table est la table des lieux (décision du porteur du 04/12 : « un annuaire des lieux, relié à Calendar+ », option « Tout, avec « libre / occupée » » ; étude `docs/etude-annuaire-des-lieux.md` ; `js/annuaire/annuaire-places.js`, `annuaire-fiche-ctx.js`, `annuaire-plan.js` : `isShared`, `labo/run-annuaire-plan.mjs`, `labo/run-annuaire-lieux.mjs`, `test/annuaire-places.test.mjs`, faits vérifiés 252, 256 et 257)

Les salles de réunion, les bureaux et les sites du document se voient dans la fenêtre Annuaire comme les personnes, et Calendrier+ peut y lier un événement (5.4, point 21). Aucune table de plus, aucune clé de réglage de plus : c'est un annuaire comme un autre, posé sur la table des lieux (11.16).

1. [D] **Un annuaire des lieux se reconnaît à la forme de sa table** (`looksLikePlaces` : les colonnes `Name`, `Kind` et `Parent`, celles que le réglage du plan demande déjà pour proposer une table de lieux), jamais à un réglage : une personne qui crée un annuaire sur `Directory_Places` (« Nouvel annuaire », la table des lieux) l'obtient, sans autre geste que de dire le nom. **Natif de Grist** : la table et ses colonnes ; **créé par GFS** : l'annuaire (une ligne de `GFS_Directories`), sa lecture, ses mots.
2. [D] **Une salle de réunion n'est pas un bureau** (`SHARED` : `Use` = Meeting). On y vient, on n'y a pas son bureau : sa carte dit sa taille (« 12 places »), jamais « 0 sur 12 places », et elle n'est plus proposée comme « Bureau » d'une personne ; une personne que le document y a déjà installée y reste comptée et visible. Circulation et technique restent sans place de travail.
3. [D] **Les mots disent « lieux »** : la recherche, le compte (« 9 lieux »), le pied (« 3 sur 9 lieux »), les listes vides, la fenêtre « Ajouter » et la fenêtre « Modifier » (`placesT`, `PLACES_WORDS` : un texte de plus par clé remplacée, français et anglais dans le même lot). **Les champs sont prêts à l'emploi** quand la personne n'en a réglé aucun : genre, usage, places, équipements, adresse (ceux que la table a, jamais une colonne absente), avec un filtre sur le genre, l'usage, les places et les équipements. Ils ne s'écrivent nulle part : une lecture ; dès qu'un champ est réglé, ce sont ceux de la personne, et un nom écrit par la personne est gardé.
4. [D] **Les valeurs se disent dans la langue de la personne** : `Kind`, `Use` et `Equipment` s'écrivent en anglais dans la table (les mêmes dans toutes les langues, 11.16, point 1) et se lisent « Salle de réunion », « Visio »… (un mot que la table a écrit autrement, en français à la main par exemple, se reconnaît ; un mot inconnu reste tel quel). **`Equipment`** (Choix multiple : Screen, Video, Whiteboard, Phone, Projector) est une colonne de plus de la table que GFS crée ; **une table déjà créée ne la reçoit pas** (additif seulement) : la personne l'ajoute à la main, et sans elle l'annuaire n'a simplement pas de champ « Équipements ».
5. [D] **« Au moins N places »** : un nombre ne se filtre pas comme un choix. Le filtre des places (`@M:Capacity`, jamais une colonne : même principe que « @L0 ») propose 2, 4, 6, 8, 10, 12, 20, 30, 50, 100 (ceux qu'au moins un lieu atteint) : un lieu porte tous les seuils qu'il atteint, choisir « 8 places ou plus » garde les lieux d'au moins 8, et le décompte de chaque seuil est celui de ces lieux. Une capacité à 0 (ce que Grist écrit dans une colonne d'entiers que personne n'a remplie) est une capacité absente, pas « 0 place ».
6. [D] **La fiche d'un lieu** dit où il est (« Siège › Bâtiment A › Étage 1 ») et **qui y est installé** : les personnes des annuaires de personnes dont le plan est cette table (celles que « Ma présence » masque n'y sont pas, comme dans l'annuaire où elles se cachent), chacune une seule fois. Une salle de réunion, un couloir et un local technique n'installent personne : pas de ligne « Installé ici » ; un lieu où personne n'est installé le dit. **La fiche n'a ni Groupes, ni Démarches, ni « Ma présence », ni « Insérer dans… »** : ils parlent de personnes.
7. [D] **Grisé, jamais masqué, avec sa raison** : la vue « Plan » (« Le plan se voit dans l'annuaire des personnes : il y montre les lieux avec leurs occupants »), l'organigramme (« Les lieux se rangent par le plan »), « Écrire » (un lieu n'a pas d'adresse e-mail), « Groupe » et « À vérifier » (ils se font dans l'annuaire des personnes). « Ajouter » et « Modifier » restent ouverts à qui peut écrire : un lieu s'ajoute et se modifie comme une personne.
8. [D] **Sans hiérarchie, la liste prend toute la largeur** (défaut corrigé le 04/12) : la grille de la fenêtre réservait la colonne de gauche à la hiérarchie même cachée, et une liste sans niveau (le cas par défaut d'un annuaire neuf, et celui des lieux) tenait dans 190 px ; la fenêtre dit maintenant si la hiérarchie est montrée (`data-tree`).
9. [M] **Mesuré** (04/12, labo grist-static, `labo/run-annuaire-lieux.mjs`, 34 vérifications dans les quatre ambiances : français et anglais, clair et sombre ; 700 × 400, souris réelle ; faits vérifiés 257) : « 9 lieux » et non « personnes », les colonnes usage et places, « Salle de réunion » et « Visio » dans la langue, « 8 places ou plus » ne garde que la salle de 12 places, « Tableau blanc » ne garde que la salle qui en a un, la fiche d'un bureau dit son emplacement et ses deux occupants (l'autre annuaire), celle d'une salle n'en dit aucun, la vue Plan, l'organigramme, « Écrire » et « Groupe » sont grisés avec leur raison, les textes se lisent (4,5:1), la fenêtre tient et aucune ligne ne déborde, l'annuaire de personnes garde ses mots et sa vue Plan. **Pas mesuré** : les fenêtres « Ajouter » et « Modifier » d'un lieu dans un vrai Grist (l'utilisateur du labo grist-static n'est pas administrateur : leurs textes sont couverts par `test/annuaire-places.test.mjs`) ; un annuaire de personnes masqué par « Ma présence » dans la fiche d'un lieu ; la recherche d'un équipement par son mot traduit (« visio » ne trouve pas `Video`) ; Firefox (consigne du 27/11).
10. [P] **Pas encore** : « Voir sur le plan » depuis la fiche d'un lieu (le plan reste dans l'annuaire des personnes). « Libre » et « occupée jusqu'à 15 h » : 11.23.

### 11.23 « Libre » et « occupée jusqu'à 15 h » : ce que GFS dit d'une salle d'après un agenda qui la désigne (décision du porteur du 04/12, lot 3 de « Tout, avec « libre / occupée » »)

Suite de 11.22 et de 5.4, point 21 : une salle de réunion de l'annuaire des lieux dit si elle est libre, d'après les événements de l'agenda dont la colonne « Lieu » la désigne (consigne 018 à Calendar+).

1. [D] **L'agenda se reconnaît à sa forme, rien n'est déclaré ni réglé** (`occupationSource`, `js/annuaire/annuaire-occupation.js`) : une table qui n'est pas celle des lieux, avec les colonnes `Start` et `End` **avec heure** (`DateTime` ; un jour sans heure ne dit pas si la salle est libre) et une colonne Référence ou Liste de références vers la table des lieux ; la première par ordre alphabétique si plusieurs (`Calendrier_Events` pour Calendar+). La répétition se lit dans `Repeat` et `RepeatUntil` (noms de Calendar+, sans accents ni casse ; `repetition`, `recurrence` et `rrule` aussi). Même principe que 11.22, point 1.
2. [D] **GFS calcule, jamais l'app, jamais le document** : aucune colonne à formule, aucune écriture, aucune table. Les événements se lisent avec l'annuaire (`fetchTable` de la table de l'agenda, en lecture) ; **le « maintenant » se recompte à chaque affichage** d'après l'heure de la machine : une fenêtre restée ouverte ne garde pas un « libre » périmé. Un événement créé pendant ce temps se voit à la réouverture de l'annuaire.
3. [D] **Seules les salles de réunion ont une disponibilité** (`Use` = `Meeting`, 11.22, point 2). Un bureau n'a ni pastille ni ligne : on y a sa place, on ne le réserve pas.
4. [D] **Jamais un « libre » faux.** « Occupée » : un événement qui ne se répète pas recouvre le moment, ou **un passage d'une série** (point 14) ; « jusqu'à 15 h » enchaîne les événements qui se suivent sans trou. « Libre » : « libre jusqu'à 16 h » dit le début du prochain passage ou événement. **« À vérifier »** dans deux cas seulement : une série dont **GFS ne lit pas la règle** (un texte de la colonne `Repeat` que le kit ne comprend pas) ou que le dépliage n'a pas pu finir (trop de passages à compter), qui a commencé avant la fin de la fenêtre et quand rien ne prend la salle de façon certaine. Le premier passage d'une série est toujours su, même d'une règle illisible. Une série qui a pris fin (`RepeatUntil` plus un jour passé) ne compte plus ; une série qui commence plus tard ne prend pas le temps d'avant. Un événement sans lieu, sans début ou sans fin plus tard que son début est ignoré. **« Libre » veut dire « libre d'après les événements que la personne lit »** : les événements suivent le partage de leur agenda (11.19), donc la salle n'est « libre » pour tous que si un **agenda commun des salles** est partagé avec tous.
5. [D] **Ce que l'écran en montre** : une pastille dans la liste et les cartes (« Occupée jusqu'à 13:49 », « Libre jusqu'à 15:19 », « À vérifier » : deux mots, la place d'une pastille), la ligne « Disponibilité » de la fiche (avec la raison complète de « À vérifier » et l'heure du relevé : « relevé à 12:20, d'après les événements que vous pouvez lire »), et le filtre « Disponibilité » : « Libre maintenant » (une minute), « Libre pendant 1 h » et « Libre pendant 2 h », **seulement ce dont GFS est sûr** (une salle « à vérifier » n'y est jamais). Le filtre n'existe que si un agenda désigne les lieux. L'heure se dit dans la langue de la personne.
6. [D] **Grisé, jamais masqué** : sans agenda qui désigne les lieux, la fiche d'une salle de réunion garde sa ligne « Disponibilité » et dit comment en avoir un (« dans l'agenda, posez l'attribut « Lieu » sur les événements »).
7. [D] **Ce que Calendar+ doit garder** (consigne 018) : les colonnes `Start`, `End` (avec heure), `Repeat` et `RepeatUntil` de sa table d'événements, et la colonne « Lieu » en Référence vers la table des lieux (consigne 017). Les renommer rendrait la salle « libre » à tort : le dire à GFS d'abord.
8. [M] **Mesuré** (04/12, labo grist-static, `labo/run-annuaire-lieux.mjs`, 45 vérifications dans les quatre ambiances ; 700 × 400, souris réelle ; faits vérifiés 259) : la table `Calendrier_Events` posée après coup dans un vrai Grist est reconnue sans rien régler ; la salle prise dit « Occupée jusqu'à… », celle qui a un événement plus tard « Libre jusqu'à… », celle d'une série « À vérifier » ; le bureau n'a pas de pastille ; « Libre maintenant » ne garde que la salle sûrement libre ; la fiche dit la disponibilité avec l'heure du relevé ; aucune pastille n'est coupée ; les textes se lisent (4,5:1) ; sans agenda, la fiche dit comment en avoir un. **Défaut trouvé et corrigé** : la pastille tenait dans 140 px et « Occupée jusqu'à 13:… » était coupée (la colonne vaut 200 px dans une liste de lieux ; « À vérifier : une réservation se répète » est devenu « À vérifier » dans la liste, la fiche garde la phrase).
9. [D] **Un créneau précis** (décision du porteur du 04/12, lot 3b, livré le 09/12) : le filtre « Disponibilité » a, sous ses trois fenêtres, « Un créneau précis… » (`filter-slot`). La fenêtre (`annuaire-slot-window.js`, sur la base commune : Échap ferme, un clic à côté ne ferme rien) demande **un jour et deux heures** dans l'heure de la machine ; elle propose la prochaine heure pleine, ou le créneau déjà choisi ; une fin qui ne vient pas après le début, le même jour, est refusée avec sa phrase, la fenêtre reste ouverte. Le créneau est **une valeur du filtre comme « now » ou « 1h »** (`slot:<début>:<fin>`, en secondes) : il se coche, se retire, se lit dans le pied (« Libre le jeu. 10 déc., de 10:30 à 11:30 ») et se combine avec les autres filtres (« et » entre filtres). **Un seul créneau à la fois** (le nouveau remplace l'ancien ; les fenêtres « maintenant », « 1 h », « 2 h » restent). La salle y est **sûrement libre** (même règle qu'au point 4 : « à vérifier » n'y figure jamais) ; une série dont `RepeatUntil` est passé avant le créneau ne la rend plus « à vérifier ». La pastille d'une salle libre au créneau le redit (« Libre de 10:30 à 11:30 ») ; celle d'une salle qui ne l'est pas garde son état de maintenant. **Les trois fenêtres restent dans le filtre même quand aucune salle n'est libre** (« 0 » dit qu'aucune ne l'est) tant que la liste a une salle de réunion, et un créneau choisi y reste à 0 quand aucune salle n'est libre : la personne le décoche d'un clic, jamais un filtre qui disparaît en laissant une liste vide.
10. [M] **Mesuré** (09/12, labo grist-static, `labo/run-annuaire-lieux.mjs`, 58 vérifications dans les quatre ambiances ; 700 × 400, souris réelle ; faits vérifiés 278) : la fenêtre s'ouvre depuis le filtre, propose une heure pleine, refuse une fin avant le début, rend le créneau déjà choisi, se ferme à Échap sans toucher au filtre ; « libres demain de 10 h 30 à 11 h 30 » ne garde que la salle sûrement libre (une réunion de demain la prend à 10 h, la série est « à vérifier ») ; de 11 h à 12 h, la salle prise reste libre dès la fin de sa réunion ; le nouveau créneau remplace l'ancien ; « Réinitialiser » le retire. **Défauts trouvés et corrigés** : la fenêtre portait la classe d'une autre pièce de l'annuaire (`an-slot`, la place de l'organigramme) et s'affichait transparente, texte bleu ; et, depuis les listes de diffusion (11.24), « Écrire » n'était plus grisé dans un annuaire de lieux et parlait de « personnes » : il est regrisé (une salle n'a pas d'adresse e-mail).
11. [P] **Pas mesuré** : l'instance de la DINUM et `docs.getgrist.com` ; Firefox (consigne du 27/11) ; un agenda de plusieurs milliers d'événements (la lecture entière de la table d'événements se fait à l'ouverture de l'annuaire).
12. [D] **« Réserver »** (décision du porteur du 09/12, livré le 09/12) : la fiche d'une salle de réunion a le bouton « Réserver » (5.4, point 22) : la fenêtre du créneau, puis l'app qui reçoit les réservations s'ouvre avec la salle (nom, table, ligne) et le créneau en secondes. **Grisé, jamais masqué** (sans agenda qui désigne les lieux, sans app prête). Le créneau est **vérifié par GFS dans la fenêtre** d'après les événements lus : passé, pris (un passage d'une série compris, point 14), ou pris par une série que GFS ne lit pas → refusé avec sa raison, jamais un « libre » faux. L'événement n'est écrit que par l'app, sur le geste de la personne ; consigne 020 à Calendar+.
13. [M] **Mesuré** (09/12, labo grist-static, `labo/run-annuaire-lieux.mjs`, 72 vérifications dans les quatre ambiances ; 700 × 400, souris réelle ; faits vérifiés 284) : sans agenda « Réserver » est grisé avec comment en avoir un et un clic le redit ; un bureau n'a pas le bouton ; avec un agenda il est utilisable ; aucune app installée : le menu garde les deux sondes grisées « à activer » ; une sonde installée sans `ouverture.reservation` : « pas encore » et un clic dit pourquoi ; une seule app prête : la fenêtre du créneau s'ouvre sans menu, titrée du nom de la salle ; demain de 10 h 30 à 11 h 30 (réunion en cours) et hier sont refusés dans la fenêtre, qui reste ouverte ; de 12 h à 13 h, la sonde s'ouvre avec `raison: reservation`, la salle (nom, table, ligne) et le créneau exact en secondes, et l'annuaire se referme.
14. [D] **Les séries se déplient avec la règle de Calendar+, que le kit porte** (décision du porteur du 09/12, « Calendar+ partage sa règle » ; kit 0.48.0 : `js/calendrier/noyau/repetitions.js`, `intervallesDeSerie` ; consigne 021 à Calendar+). GFS n'écrit pas la règle une seconde fois : il importe celle du kit. Une salle prise par « Chaque semaine », « Toutes les 2 semaines », « Jours ouvrés » ou une règle RRULE (`FREQ` = `DAILY`, `WEEKLY`, `MONTHLY`, `YEARLY`, `INTERVAL`, `COUNT`, `UNTIL`, `BYDAY`, `BYMONTHDAY`, `BYMONTH`) est dite **occupée à chaque passage**, **libre entre deux**, et « libre jusqu'à… » dit le prochain passage. Le dépliage se fait **en heure murale dans le fuseau de la colonne `Start`** (`DateTime:Europe/Paris` ; UTC si elle n'en a pas) : une réunion de 14 h reste à 14 h après le changement d'heure. La fenêtre dépliée va jusqu'à 35 jours après la fin de celle qu'on demande, gardée par événement et par jours entiers (les filtres « maintenant », « 1 h », « 2 h » et chaque salle la partagent). Un texte de `Repeat` que le kit ne lit pas ou un dépliage coupé (plus de 2 000 passages, ou une série de plus d'un siècle) reste « à vérifier ». Aucune écriture, aucune colonne ajoutée.
15. [M] **Mesuré** (09/12, labo grist-static, `labo/run-annuaire-lieux.mjs`, 74 vérifications dans les quatre ambiances ; 700 × 400, souris réelle ; faits vérifiés 285) : dans cinq jours de 10 h 30 à 11 h 30, la salle dont une série « Chaque jour » tombe à 16 h reste libre ; de 15 h 30 à 17 h 30, un passage lointain de la série la prend ; une règle que le kit ne lit pas reste « à vérifier » ; en code, une réunion de 14 h à Paris reste à 14 h après le passage à l'heure d'été.

### 11.24 Les listes de diffusion de l'annuaire : des listes d'adresses sur mesure, rangées dans la définition de l'annuaire (demande du porteur du 08/12 : « que l'annuaire puisse servir pour gérer des listes de diffusion », « soit en reprenant la hiérarchie ou les tags, et choisir si relié à un poste ou à une personne » ; cartes du 08/12 : « Structure, tag, poste ou personne », « Celles de l'annuaire, pour tous », « Tout en un seul lot » ; maquette du 08/12 ; `js/annuaire/annuaire-lists*.js`, `annuaire-formats.js`, `labo/run-annuaire-lists.mjs`, `test/annuaire-lists.test.mjs`, `test/annuaire-formats.test.mjs`, faits vérifiés, 274)

L'envoi d'e-mails reste en pause : il s'agit de **lister et d'exporter** des adresses, jamais d'envoyer.

1. [D] **Une liste = une entrée de `lists` dans la `Config`** de la ligne de l'annuaire dans `GFS_Directories` (aucune table de plus, clé additive : `readConfig` la lit toujours, une version plus ancienne la perd à la réécriture). Forme : `{ id, name, include: [ligne], except: [ligne] }`, 200 listes, 100 lignes par liste, 80 caractères de nom au plus (`readLists`, `js/annuaire/annuaire-lists.js`). Les listes sont **celles de l'annuaire, pour tous** : les administrateurs les créent et les modifient, tout le monde les lit (lire une liste ne demande aucun droit d'écriture). Pas de liste personnelle (non décidé).
2. [D] **Quatre sortes de lignes** : `node` (une structure, avec ou sans ce qui est dessous ; `where` = des tags qui la restreignent, **ET**), `tag` (un champ et ses valeurs, **OU** entre les valeurs d'un même champ), `post` (un titre de poste dans une structure : **suit celui qui l'occupe**), `person` (une ligne de l'annuaire : **reste**, quel que soit son poste). Les lignes de `include` s'additionnent (**OU**) ; `except` retire ; seules les restrictions `where` coupent (**ET**). Une personne qui entre par plusieurs lignes n'est comptée qu'une fois, et ses adresses sans doublon (`resolveList`, `annuaire-lists-resolve.js`).
3. [D] **Jamais retiré en silence** : un poste vacant (« Poste vacant ») et une personne qui n’est plus dans l’annuaire (« Introuvable ») **restent dans la liste, en gris, avec un bouton qui ouvre la liste pour la régler** ; une personne sans adresse reste membre, signalée « Sans adresse ». La liste de gauche porte une icône ambre quand elle a une ligne sans personne.
4. [D] **Droits et lectures grisées** : écrire une liste demande d'administrer l'annuaire (`read.admin`) et passe par `updateLists` qui **relit la ligne et n'écrit que `Config`** (deux administrateurs qui modifient deux listes ne s'écrasent pas). Dans la vue « Tous mes annuaires » il n'y a pas de liste ; dans la copie d'un sous-annuaire et pour qui n'administre pas, « Nouvelle liste » et « Modifier » sont **grisés avec leur raison**, jamais masqués. Aucune table n'est créée.
5. [D] **Les formats** (`annuaire-formats.js`) : une adresse par ligne ; avec séparateur (`; `, `, `, espace, ou 5 caractères au choix) ; tableau (TSV, à coller dans un tableur) ; CSV (`;`, avec l'octet d'ordre, comme celui de « Écrire »). « Avec les noms » écrit `Nom <adresse>` (le nom entre guillemets s'il porte un des signes que le courrier réserve : virgule, point-virgule, deux-points, `< > @ ( ) [ ] \\` ou un guillemet) ; les colonnes du tableau et du CSV se choisissent. Une cellule qui commence par `=`, `+`, `-`, `@` ou une tabulation reçoit une apostrophe devant : le tableur ne la lit pas comme une formule. Le format choisi est retenu **sur le navigateur** (`gfs.annuaire.listFormat`) : c'est un réglage de l'interface de GFS, pas un choix d'app (même statut que la langue).
6. [D] **« Écrire » ouvre « Listes de diffusion »** (il n'est plus jamais grisé) : à gauche « Personnes affichées » (ce que la recherche et les filtres laissent, comme avant) puis les listes de l'annuaire ; à droite le format, « Copier », « Télécharger » et « Écrire… », qui ouvre la fenêtre d'envoi d'avant (jauge de 1 800 caractères, lots de 40, un seul message) avec le titre de la liste. « Enregistrer comme liste… » garde le nœud choisi **et** ses filtres (une ligne structure restreinte par les tags, **ET**), pas la recherche tapée ; elle ouvre l'éditeur rempli, jamais d'écriture sans « Enregistrer la liste ». « Échap » avec des changements demande avant d'abandonner.
7. [M] **Mesuré** dans un vrai Grist 1.7.19 sous Chromium, 700 × 400, vraie souris (faits vérifiés, 274) : voir le fait.
8. [P] **Pas encore** : des listes personnelles (dans la ligne `gfs-choix` de la personne) ; l'envoi par GFS ; le tag « @ » d'une liste dans une app.
### 11.25 L'annuaire du 14/12 : « Ma présence » dans les deux sens, « Ma fiche », menus à niveaux, logo qui filtre, « Modifier » en fiche (retours du porteur du 14/12 ; tout est **générique** : aucun réglage ne porte le nom d'un autre outil)

1. [D] **« Ma présence » a deux sens** (`config.presence.mode`, clé additive, `hide` au départ : les réglages d'avant ne changent pas) : `hide` = case cochée = masquée (colonne « Masquée ») ; `show` = case cochée = **apparaît** (colonne « Fiche visible »). En `show`, une colonne oui/non neuve est « faux » partout : personne n'apparaît tant que la case n'est pas cochée, et le réglage le dit. Une personne ajoutée en `show` reçoit sa case cochée (`appearsOnAdd`), jamais une colonne absente du document.
2. [D] **« Ma fiche »** : un bouton de la barre de l'annuaire ouvre la fiche de la personne reconnue à son adresse (`mineState`). Grisé avec sa raison quand l'adresse est inconnue de GFS ou absente de l'annuaire : jamais d'impasse.
3. [D] **Groupes de valeurs d'un champ** (`field.groups`, clé additive, 4 niveaux au plus, rien écrit dans Grist) : réglés dans « Modifier le champ » ; le menu du filtre montre les groupes d'abord (repliés), une case qui coche tout ce qui est dessous (`mixed` quand une partie), une flèche qui déplie, les valeurs sans groupe dessous ; une recherche tapée remet les valeurs à plat. Le nombre est celui des personnes **distinctes**.
4. [D] **Le logo d'une structure filtre** comme les autres éléments de la carte (`logoFilter`) ; la Vitrine règle le nombre de cartes par ligne et la taille des logos (`look.cols`, `look.logoSize`) ; la fiche s'ouvre dans le volet de droite, y compris en « Cartes larges ».
5. [D] **« Modifier » une fiche** : le haut du formulaire (photo, nom, poste, qui suivent la frappe), chaque ligne changée marquée du mot « Modifié » (jamais la couleur seule), les groupes sur deux colonnes à partir de 760 px. **« Relire la fiche »** montre la fiche telle qu'elle sera (`cardModel`) : chaque valeur changée avec l'avant barré et l'après en gras, les autres lisibles sans marque ; deux gestes, « Revenir à la fiche » (le formulaire revient avec ce qui était écrit, rien n'est écrit) et « Valider et enregistrer » (une ligne, les seules colonnes changées).
6. [M] **Mesuré** dans un vrai Grist 1.7.19, Chromium, 700 × 400 puis 1100 × 700, vraie souris : fait 312.
7. [P] **Pas encore** : (le niveau du logo choisi est livré : 11.26) la demande de fiche par la personne elle-même, la fiche d'une structure tenue par ses responsables, le départ avec reprise des valeurs, le thème par défaut de l'administrateur.


### 11.26 Le niveau du logo (retour du porteur du 14/12 : une personne d'un laboratoire, rattachée à l'établissement, montre le logo de l'établissement et filtre sur lui ; **générique**)

1. [D] **`config.logoLevel`** (clé additive, **écrite seulement quand elle est choisie** : une ligne écrite avant se relit et se réécrit à l'identique) : le chemin du niveau de la hiérarchie dont le logo s'affiche, écrit comme dans l'onglet « Hiérarchie » (« Structure › Direction »). Un niveau qui n'existe plus est ignoré : le chemin du logo décide de nouveau, comme avant.
2. [D] **La colonne du logo reste celle de l'onglet « Personnes »** (son dernier mot, « Logo ») ; le niveau choisi dit **où** la lire. Le logo d'une personne est celui du niveau choisi ; **sans logo à ce niveau** (la ligne est vide, ou la personne n'a pas ce niveau), celui du niveau juste au-dessus, puis du suivant ; un niveau plus profond que le choix n'est jamais regardé ; quand le logo du chemin est une colonne de la personne, c'est le dernier recours (`logoOf`, `js/annuaire/annuaire-logo-level.js`). Rien ne s'écrit dans Grist.
3. [D] **Un clic sur le logo filtre sur le niveau qui le porte** (`person.logoLevel` est celui qui a donné le logo) : la personne rattachée plus haut est comptée dans ce niveau, celle d'un laboratoire sous l'établissement comprise. Le bandeau montre un logo par image, tous niveaux confondus.
4. [D] **Où se règle** : la ligne « Niveau du logo » du bloc « Logos et largeur des cartes » de l'onglet « Apparence » (liste avec recherche : « Celui du chemin du logo » puis les niveaux) ; valable pour tous les styles. Grisée avec sa raison, jamais masquée, tant qu'aucun logo ni aucun niveau n'est réglé, avec le bouton qui mène à « Personnes » ou à « Hiérarchie ». Écrite au clic sur « Enregistrer ».
5. [M] **Mesuré** dans un vrai Grist 1.7.19, Chromium, 700 × 400, vraie souris, fr clair et en sombre : `labo/run-annuaire-logo-niveau.mjs` (45 contrôles par passe), essais `test/annuaire-logo-level.test.mjs` : fait 313.
6. [P] **Le rattachement lui-même** (une personne dont le domaine d'adresse n'est pas celui de l'établissement) n'est pas traité ici : il suit l'étude « accès, rattachement et permissions ».

### 11.27 La fiche se lit (14/12, première version du répertoire : « un texte long se lit en paragraphes, une adresse se clique » ; **générique** : aucun réglage ne porte le nom d'un usage)

1. [D] **Aucune clé de réglage de plus.** La forme d'une valeur de la fiche se déduit de ce que la personne a déjà réglé **dans Grist** et de la valeur elle-même : la colonne de texte a « Retour à la ligne » (`widgetOptions.wrap`) → **texte long** ; elle a le widget « Lien hypertexte » (`widgetOptions.widget = HyperLink`) → **lien** ; une valeur de texte qui contient un saut de ligne ou dépasse 80 caractères (`LONG_AT`) est aussi un texte long ; une valeur qui est une adresse en `http` ou `https`, seule ou précédée de son libellé (« Guide interne https://… », la forme du widget de Grist), est un lien. Tout le reste reste en pastilles, **comme avant** : une ligne de l'annuaire écrite avant se relit à l'identique, rien n'est écrit dans le document ni dans la définition.
2. [D] **Où cela vit** : `annuaire-schema.js` (`long` et `link` sur la colonne du schéma, **seulement quand ils sont vrais**), `annuaire-shapes.js` (code pur : `longText`, `paragraphsOf`, `partsOf`, `linkOf`), `annuaire-shapes-view.js` (les nœuds), `annuaire-model.js` (`person.long` : { colonne: [texte long] }). **`person.fields` reste aplati** : la liste, les colonnes, les filtres, les cartes, l'export et la recherche lisent le même texte qu'avant ; la fiche lit `person.long`. La copie d'un sous-annuaire garde `long` (`annuaire-sub.js`) ; une copie d'avant n'en a pas et montre le texte en pastille.
3. [D] **Dans la fiche** : un texte long est un paragraphe par bloc (une ligne vide les sépare, un saut de ligne simple reste dans son paragraphe), chaque adresse du texte est un lien (`target="_blank"`, `rel="noopener noreferrer"`) ; une adresse d'un champ est un lien court (sans « https:// »), ou son libellé quand la cellule en a un ; **jamais d'autre schéma que `http` et `https`** (`javascript:` et `data:` restent du texte) ; la ponctuation de fin de phrase n'est pas dans le lien. Une très longue adresse sans espace passe à la ligne (pas de défilement de côté). Un champ vide garde sa ligne et son tiret.
4. [D] **« Modifier » : un champ « Retour à la ligne » s'écrit dans une zone de plusieurs lignes** (`textarea`), pas dans une ligne de saisie qui aplatirait les sauts de ligne (aucun texte tapé ne se perd). Entrée écrit un saut de ligne ; changer un autre champ n'écrit **que** cette colonne, le texte long garde ses sauts de ligne. Un texte long sans « Retour à la ligne » réglé dans Grist garde la ligne de saisie : l'activer dans Grist (ou le réglage du champ, plus tard) donne la zone.
5. [M] **Mesuré** dans un vrai Grist 1.7.19, Chromium, 700 × 400, vraie souris, fr clair et en sombre, en clair/en : `labo/run-annuaire-fiche-lisible.mjs` (24 contrôles par passe), essais `test/annuaire-shapes.test.mjs` : fait 315.
6. [P] **Pas encore** (lots suivants du répertoire) : les pièces jointes listées dans la fiche, les nombres mis en forme, les mots neutres hors personnes (« fiche(s) » au lieu de « personne(s) »), le choix de la forme d'un champ à la main, « Nouveau > Répertoire… ».

### 11.28 Les mots d'un répertoire de fiches (14/12, première version du répertoire : « l'annuaire devient un répertoire, mais c'est transparent » ; **générique**)

1. [D] **`config.kind`** (clé additive, **écrite seulement quand elle vaut `items`** : une ligne écrite avant se relit et se réécrit à l'identique) : le répertoire n'est pas fait de personnes. Aucune autre valeur n'est lue. Un annuaire des lieux garde ses mots de lieux (`data.places` passe avant).
2. [D] **Ce que `items` change : les mots, rien d'autre.** La fenêtre dit « Répertoire » (titre), « fiche(s) » (compte, pied, recherche, ajout, vide de la liste, vide de la fiche, organigramme, « Voir les fiches »), « Modifier cette fiche » ; « Écrire » se grise avec sa raison quand le répertoire n'a pas de colonne d'adresse e-mail. La hiérarchie, les filtres, les cartes, l'organigramme, « Modifier » et le verrou sont ceux de l'annuaire. Les textes de personnes ne changent pas.
3. [D] **Où cela vit** : `annuaire-kind.js` (`wording`, qui remplace `placesWording` aux trois endroits où la fenêtre prend ses mots ; `ITEMS_WORDS` : la table clé de personne → clé de fiche ; `mailBlock`), `i18n-annuaire-items.js` (`an.it.*`, français au vouvoiement et anglais « card » dans le même lot). Une clé d'un mot de personne qu'on ajoute plus tard et qui n'est pas dans la table reste dite comme pour une personne : **grisé, jamais masqué** ne se casse pas, mais le mot est celui d'avant.
4. [P] **Gestes de personnes** (« Ma fiche », « À vérifier », « Groupe », « Ma présence », « Démarches » de la fiche) : encore **tels quels** dans un répertoire de fiches ; les griser avec leur raison est le travail du chantier « accès » de l'annuaire (`config.kind` est lisible par lui).
5. [M] **Mesuré** dans un vrai Grist 1.7.19, Chromium, 700 × 400, fr clair et en sombre : `labo/run-annuaire-fiche-lisible.mjs` (section 1b), essais `test/annuaire-kind.test.mjs` : fait 316.

### 11.29 « Nouveau > Répertoire… » : la porte et la création d'un répertoire de fiches (14/12, première version du répertoire ; retours du porteur : « les champs d'abord, avec une vue en direct, le vrai écran » ; **générique**)

1. [D] **La porte.** « Nouveau » a un article de plus, **« Répertoire… »** (`kind: 'repertoire'` dans `broker/entries.js` `newTypes`, après « Annuaire » et « Guide » ; module de GFS, aucune app : il prend le type et les droits de l'annuaire, grisé avec sa raison sans l'accès complet). Rien n'est retiré : « Annuaire » et « Guide » restent au menu, tels quels.
2. [D] **Deux étapes, une fenêtre** (`annuaire/repertoire-window.js`) : **« Contenu »** (quatre choix : des personnes, des lieux, des démarches, autre chose ; pour « autre chose », le nom et le point de départ : fiches vides, actions, outils, des exemples de champs que la personne change, retire ou complète, **nommés dans la langue de l'écran au moment où le brouillon se fait** : `rp.lang`) puis **« Champs de la fiche »** (les champs à gauche, l'aperçu en direct à droite). Trois des quatre choix se règlent dans la fenêtre qu'ils ont déjà : « Continuer » ferme celle-ci et ouvre `createNew()` (personnes), `createPlaces()` (lieux) ou `newGuide()` (démarches ; **le guide reste tel quel dans cette version**, sa conversion en répertoire viendra plus tard, avec un bouton et l'accord de la personne).
3. [D] **L'aperçu est le vrai écran** : la vraie `AnnuaireWindow`, posée sans voile ni focus (`mount` : une option de plus, `mountEmbedded` dans `repertoire-preview.js`) dans un cadre `inert` de 700 × 380 px réduit à la largeur du volet (variable `--k`, posée par le CSSOM, aucun attribut `style`), devant **quatre fiches inventées** lues par les mêmes fonctions que la vraie lecture (`repertoire-sample.js` : `schemaOf`, `readConfig`, `buildPeople`, `buildTree`). Rien n'est lu dans le document ; les boutons Cartes / Organigramme du volet commandent l'aperçu (l'organigramme est grisé, avec sa raison, tant qu'aucun champ ne range).
4. [D] **Les champs** (`repertoire-spec.js`, pur, essayé sous Node) : une forme par champ (texte court, texte long, choix, choix multiple, nombre, date, oui/non, lien) qui dit le **type de colonne** (`Text`, `Text` + `wrap`, `Choice`, `ChoiceList`, `Numeric`, `Date`, `Bool`, `Text` + `HyperLink`) ; **trois interrupteurs** : « Ranger par ce champ » (texte court, choix, oui/non : une fiche n'a qu'une valeur à ranger ; un champ rangé devient un niveau, dans l'ordre des rangs), « Filtre » (choix, choix multiple, oui/non ; un champ rangé a déjà le sien), « Sur la carte » (allume le style Vitrine seulement si un champ le demande). **Grisé, jamais masqué** : ce qu'une forme ne permet pas reste là, grisé, avec sa raison. Le premier champ est le titre (texte court, il ne se retire ni ne bouge). Un nom, un nom de champ vide ou deux noms pareils (sans accents ni casse) grisent « Créer le répertoire » et disent pourquoi.
5. [D] **Créer = accord, et la phrase dit mot pour mot ce qui s'écrit** : « …{nom.gfs} ajoute la table « Directory_… » (vide, N colonnes) et range le répertoire dans « GFS_Directories » (créée au besoin, avec votre accord). Rien d'autre ne change. » Rien ne s'écrit avant. Ensuite : **`AddTable` avec toutes les colonnes d'un coup** (`store.addTable(nom, colonnes)`, la forme à `widgetOptions`), puis **une ligne de `GFS_Directories`** (`config` : `kind: 'items'`, le titre, les niveaux des champs rangés, `filterMode: 'bar'`, les champs, le style Vitrine si une carte le demande), dont la table naît avec l'accord de la personne comme pour tout annuaire (question « Créer la table GFS_Directories ? » posée par-dessus la fenêtre, qui reste ouverte). L'écriture se fait **dans** la fenêtre : une erreur se lit dans son pied sans rien perdre de ce qui est tapé ; si la définition échoue après la table, la phrase le dit (la table reste) et réessayer **reprend la table** au lieu d'en créer une deuxième (tant que les colonnes ne changent pas). Le nom de la table est `Directory_` + le nom du répertoire sans accent (`Directory_Actions_des_poles`), « _2 »… tant qu'une table le porte ; un nom de répertoire déjà pris grise « Créer ».
6. [D] **Après « Créer »** : l'annuaire s'ouvre sur le répertoire créé (`AnnuaireControl.open(row)` relit maintenant l'annuaire demandé quand la fenêtre était déjà ouverte), avec les mots de contrats 11.28.
7. [P] **Hors de cette première version** (décidé par le porteur, 15:22Z : « ok pour une première sans, pour valider les concepts, puis chantier en suivant ») : l'emboîtement de plusieurs répertoires et les champs propres à un sous-ensemble ; la conversion du guide ; un responsable ou un référent relié à l'annuaire des personnes (texte simple ici) ; un filtre sur un nombre ; griser les gestes de personnes d'un répertoire de fiches (chantier « accès » de l'annuaire).
8. [M] **Mesuré** dans un vrai Grist 1.7.19, Chromium, 700 × 400, fr/en, clair/sombre : `labo/run-repertoire-creer.mjs` ; essais `test/repertoire-spec.test.mjs`, `test/repertoire-sample.test.mjs`, `test/entries.test.mjs` : fait 317.

### 11.30 Le format du numéro de téléphone (demande du porteur du 15/12 : « un format français par défaut qui saute tous les 2 caractères, mais prévoir dans les paramètres du champ téléphone de pouvoir changer : l'indicatif par défaut, le format US, etc. » ; **générique**)

1. [D] **`config.phoneFormat` = `{ country, intl }`** (clé additive, **écrite seulement quand le réglage n'est pas celui de départ**, « France, sans indicatif » : une définition écrite avant se relit et se réécrit à l'identique). `country` : `FR`, `CH`, `ES`, `US` (États-Unis et Canada) ou `none` (« Aucun format » : le numéro reste tel qu'il est saisi) ; `intl` : écrire l'indicatif (« +33 6 12 34 56 78 »). Une valeur inconnue se relit comme la valeur de départ (`js/annuaire/annuaire-phone.js`).
2. [D] **Montré partout au format** (liste, fiche, vitrine : `buildPeople`) : la table n'est pas touchée, c'est un affichage. Un numéro **qu'on ne sait pas lire n'est jamais touché** (des lettres, un nombre de chiffres qui ne convient pas, deux numéros, un poste, l'indicatif d'un autre pays) ; avec le réglage « national », un numéro écrit avec « + » ou « 00 » reste tel quel ; avec l'indicatif, il se réécrit comme les autres (« +33 (0)6… » devient « +33 6… »).
3. [D] **À la frappe** (fenêtres « Modifier » et « Ajouter », `EditWindow` : `applyTyping`) : les chiffres se groupent au fil de la frappe (« 06 12 34 56 78 » par défaut, « (555) 123-4567 » pour les États-Unis), un numéro collé se remet au format, un texte (« poste 4321 ») n'est pas touché ; le curseur reste devant les mêmes chiffres quand on tape au milieu ; Retour arrière efface un chiffre et ne bute jamais sur un séparateur ; avec l'indicatif, « +33 » vient dès le premier chiffre, le zéro de tête s'efface, et vider le champ le vide tout à fait.
4. [D] **« Modifier » n'écrit rien de plus** : le numéro s'ouvre au format et la valeur d'avant est lue au même format, donc tant que la personne ne change pas le numéro la fenêtre ne propose rien à enregistrer et la table garde sa valeur (« 0102030411 »). Ce qui s'écrit est ce qui est montré, une fois le numéro changé.
5. [D] **Où se règle** : onglet « Personnes » du réglage, sous la colonne du téléphone (deux lignes : le pays par une liste avec recherche et son exemple, l'interrupteur « Écrire l'indicatif », puis un exemple qui suit les deux) ; grisé avec sa raison, jamais masqué, pour « Aucun format » ; absent tant qu'aucune colonne de téléphone n'est choisie. Écrit au clic sur « Enregistrer », jamais avant, et sans toucher une table, une colonne ni une personne.
6. [D] **Une app qui reçoit une personne** (« Choisir une personne », `annuaire-pick.js`) reçoit le numéro **tel qu'il est montré** ; le lien d'appel (`telHref`) lit les chiffres et le « + », donc un numéro avec indicatif s'appelle comme les autres.
7. [P] **Pas fait** : un pays de plus est une ligne de `PHONE_COUNTRIES` (quatre pour l'instant) ; « tout reformater » dans la table n'existe pas (la table ne change que numéro par numéro, quand la personne le corrige) ; les numéros de plusieurs pays dans une même table se reconnaissent par leur « + » seulement avec le réglage « national ».
8. [M] **Mesuré** dans un vrai Grist 1.7.19, Chromium, 700 × 400, vraie souris et vrai clavier, fr/en, clair/sombre : `labo/run-annuaire-telephone.mjs` (40 contrôles par passe) ; essais `test/annuaire-phone.test.mjs` (14) : fait 318.

### 11.31 Organigramme : « Noms entiers » et boutons « − » / « + N » (14-15/12 ; retour du porteur : « prévoir que dans l'organigramme les noms entiers puissent s'afficher et des boutons +/− pour re/dé plier » ; **générique**)

1. [D] **« Noms entiers »** (`look.org.names`, case de l'organigramme, **éteinte au départ**) : le nom d'une structure et celui d'une personne passent à la ligne au lieu d'être coupés (deux lignes pour une structure, une pour une personne sans la case). La classe `is-names` lève la coupe et les cartes **grandissent**, toutes de la même hauteur dans leur sorte : la hauteur est mesurée (11.38, point 4).
2. [D] **Les cinq cartes** grandissent de la même façon (11.38).
3. [D] **Un répertoire de fiches commence avec « Noms entiers » allumé** (`repertoire-spec.js` `configOf` écrit `look.org.names: true` : les intitulés d'un répertoire sont des phrases) ; un annuaire de personnes garde la case éteinte.
4. [D] **Les boutons de repli** : une branche **ouverte** porte un « − » (l'icône `minus`, la même quel que soit le sens de lecture : plus de flèche), une branche **repliée** « + N » (N : ce qu'elle cache) ; « Tout replier » et « Tout déplier » sont un « − » et un « + » (info-bulle et nom pour la lecture d'écran inchangés). Le geste n'a pas changé : « Tout replier » garde les racines ouvertes.
5. [M] **Mesuré** dans un vrai Grist 1.7.19, Chromium, 700 × 400, fr/en, clair/sombre : `labo/run-annuaire-org-noms.mjs` ; essais `test/annuaire-org-look.test.mjs` : fait 319.

### 11.32 Le nom écrit comme on le tape (demande du porteur du 22/12 : « laisser la personne entrer un formatage manuel, par exemple qu'elle puisse taper PRENOM-nom » ; **générique**)

1. [D] **`config.order` gagne une quatrième valeur, `custom` (« Sur mesure »), et `config.nameFormat`** garde le format tapé (60 caractères au plus). `nameFormat` n'est **écrit qu'avec `custom`** : une définition écrite avant se relit et se réécrit à l'identique, un ordre prêt n'écrit pas de format. Comme les trois ordres prêts, l'ordre « sur mesure » ne vaut que **quand le prénom est une colonne à part** (un nom complet dans une seule colonne s'écrit comme la table l'écrit).
2. [D] **Ce que le format lit** (`js/annuaire/annuaire-name-format.js`) : on tape « Prénom » et « Nom » dans l'ordre voulu, avec ses séparateurs ; **la casse de chaque mot tapé est celle du résultat** (PRÉNOM en capitales, prénom en minuscules, Prénom ou Nom tel qu'il est écrit dans la table : « PRENOM-nom » écrit « CAMILLE-durand »). Les accents, la langue et le nombre de lettres tapées ne comptent pas : `prenom`, `first`, `firstname`, `given` désignent le prénom ; `nom`, `last`, `lastname`, `surname`, `family` le nom de famille. Tout le reste (espaces, tirets, virgules, parenthèses, autres mots, une lettre seule) est repris tel quel (« Dr Prénom NOM » écrit « Dr Camille DURAND »).
3. [D] **Un format sans « Nom » ne se lit pas** : l'annuaire garde l'ordre de départ (« Prénom Nom ») ; la fenêtre de réglage le dit sous la case (« Il manque « Nom »… ») et « Enregistrer » ramène le clavier sur la case avec sa phrase (jamais un format qui ne fait rien en silence). Une personne sans prénom s'écrit avec son seul nom, jamais « -durand ».
4. [D] **Le tri ne bouge pas** : toujours par nom de famille, tel qu'il est écrit dans la table, quel que soit le format ; les initiales non plus. Le format n'écrit que le nom **montré** (liste, cartes, fiche, organigramme, en-tête de « Modifier » et de « Ajouter », qui suit la frappe).
5. [D] **Où se règle** : la ligne « Écrire le nom » de l'onglet « Personnes » a un quatrième choix, « Sur mesure » ; il ouvre la case « Format du nom », déjà remplie du nom d'avant (on le corrige au lieu de partir d'une case vide), avec **l'aperçu juste dessous** (la fenêtre défile) ; « Nom de famille en capitales » est grisé avec sa raison (on tape NOM) ; revenir à un ordre prêt puis à « Sur mesure » garde le format tapé tant que la fenêtre est ouverte. Écrit au clic sur « Enregistrer », sans toucher une table, une colonne ni une personne.
6. [P] **Pas fait** : l'initiale seule (« P. Nom »), le nom d'usage, les noms à particule rangés autrement (« de La Fontaine » reste entier, jamais recoupé) ; le réglage du nom reste dans « Personnes » en attendant la refonte « un champ, un seul endroit » (maquette du 15/12, pas encore validée).
7. [M] **Mesuré** dans un vrai Grist 1.7.19, Chromium, 700 × 400, vraie souris et vrai clavier, fr/en, clair/sombre : `labo/run-annuaire-nom-format.mjs` (26 contrôles par passe) ; essais `test/annuaire-name-format.test.mjs` (9) : fait 336.

### 11.33 « Afficher aussi les structures sans personne » (demande du porteur du 22/12 : « afficher la structure hiérarchique des structures même sans les personnes » ; **générique**)

1. [D] **Avant : l'arbre se construit d'après les personnes.** `buildTree(people, levels, nom)` crée un nœud pour chaque valeur de niveau qu'une personne porte ; une structure que personne n'occupe (une ligne de la table des structures sans personne rangée dessous) n'y est jamais, ni dans l'arbre de la fenêtre, ni dans l'organigramme, ni dans l'aperçu du réglage. Aucun réglage ne le changeait.
2. [D] **`config.emptyStructures`** (booléen) : l'arbre montre aussi, **sans personne** (un compte de 0), chaque ligne de la table que lisent les niveaux. Écrit **seulement quand il est allumé** : une définition écrite avant se relit et se réécrit à l'identique ; éteindre le réglage retire la clé.
3. [D] **La table des structures** (`structureSource`, `js/annuaire/annuaire-schema.js`) est celle qu'on atteint par les colonnes qui **précèdent la dernière** de chaque chemin de niveau (« Poste › Structure › Pôle » et « Poste › Structure › Direction » : la table que vise « Structure »), à condition que ces colonnes soient **les mêmes pour tous les niveaux** et suivent des références simples. Sinon l'option est **grisée, jamais masquée**, et dit pourquoi : aucun niveau, niveaux qui sont des colonnes de la personne (toutes leurs lignes sont déjà là), niveaux qui ne lisent pas la même table, lien qui n'est pas une référence simple ou table disparue (quatre phrases, `an.hier.emptiesNo.*`). Une option déjà écrite dont les niveaux ne remplissent plus ces conditions reste dans la définition, ne fait rien, et se rallume d'elle-même si les niveaux redeviennent lisibles.
4. [D] **Comment une ligne se range** (`structureRows`, `js/annuaire/annuaire-model.js`) : pour chaque ligne de la table des structures, la valeur de chaque niveau est lue dans sa **dernière colonne** (comme pour une personne : la valeur de la colonne que Grist montre pour une référence) ; un niveau sans valeur est **sauté**, comme pour une personne ; une ligne sans **aucune** valeur est écartée. Les nœuds ont **les mêmes identifiants** que ceux des personnes (`descend`, partagé par les deux boucles de `buildTree`) : une structure qui a des personnes n'est jamais doublée, et un nœud d'avant ne change ni d'identifiant ni de compte (le total de personnes ne bouge pas).
5. [D] **Ce que la donnée doit dire** : une ligne n'est rangée que d'après ses colonnes de niveau. Une structure de niveau k remplit les niveaux 1 à k, son propre nom dans le niveau k. Une ligne qui répète son nom dans un niveau plus bas que le sien (le niveau 1 vide et le niveau 2 égal au nom) se range au niveau 2, à la racine, sans passer par le niveau 1 ; une ligne dont les niveaux sont des listes de références n'est rangée que sous la **première** valeur de la liste (une personne, ou une structure, n'a jamais deux parents dans l'arbre).
6. [D] **Où l'option agit** : l'arbre de la fenêtre (compte de 0, repli et dépli comme les autres), l'organigramme des structures (la carte n'écrit pas de compte à 0), l'aperçu du réglage (les comptes « n valeurs » par niveau comptent aussi ces lignes), la liste de choix d'un groupe ou d'une liste de diffusion. Elle **n'agit pas** quand la recherche ou un filtre réduit l'arbre (`reducedTree` le refait des seules personnes qui passent), ni dans un sous-annuaire (copie de personnes). « Ma présence » garde les structures vides (`read.empties`).
7. [D] **La liste d'une structure sans personne** dit « Personne n'est rangé dans cette structure. » (`an.list.nobody`) et non « Personne ne correspond à cette recherche. ».
8. [D] **Où se règle** : l'onglet « Hiérarchie », juste sous « Ajouter un niveau » (une ligne interrupteur comme celles de « Options »). Rien n'est écrit dans le document que la définition, au clic sur « Enregistrer » ; aucune table, colonne ni structure n'est créée.
9. [P] **Pas fait** : montrer ces structures dans la liste des personnes (elles n'y sont pas des personnes) ; ranger une structure sous plusieurs parents (une liste de références n'en garde qu'un) ; lire la table des structures quand les niveaux passent par des tables différentes.
10. [M] **Mesuré** dans un vrai Grist 1.7.19, Chromium, 700 × 400, vraie souris et vrai clavier, fr/en, clair/sombre : `labo/run-annuaire-structures-vides.mjs` (28 contrôles par passe) ; essais `test/annuaire-structures-vides.test.mjs` (6) : fait 338.

### 11.34 Le suivi des colonnes renommées (demande du porteur du 22/12 : « des colonnes ont changé de nom et l'annuaire ne fonctionne plus » ; « coder le suivi automatique des renommages pour la suite » ; **générique**)

1. [D] **`config.refs` garde, à côté de chaque chemin de colonnes de la définition, le numéro que Grist a donné à chaque colonne du chemin** (`_grist_Tables_column.id`, qui ne change pas quand on renomme) : `{ "Structure › Pole": [17, 10], "Poste": [14] }`. Écrit **seulement quand il n'est pas vide** : une définition écrite avant se relit et se réécrit à l'identique. Les numéros s'écrivent **à la création de l'annuaire et à chaque « Enregistrer »** (`AnnuaireStore.create` et `save`, js/annuaire/annuaire-renames.js `stampRefs`), **jamais à la lecture**, ni par `updateLists`, ni pour un sous-annuaire (copie figée).
2. [D] **À la lecture, un nom qui n'existe plus est remplacé EN MÉMOIRE** par le nom que porte aujourd'hui la colonne de ce numéro, dans la même table (`AnnuaireStore.list` : seuls les annuaires qui ont des `refs` demandent la lecture des deux tables internes de Grist ; refusée, la liste est lue comme avant). **Un nom qui existe toujours gagne** (une colonne supprimée puis recréée sous le même nom est celle qu'on lit) ; un chemin dont le numéro ne retrouve rien reste tel qu'il est écrit (rien n'est inventé). Aucune écriture : la définition enregistrée garde ses anciens noms **jusqu'au prochain « Enregistrer »**, qui écrit ceux d'aujourd'hui avec les mêmes numéros.
3. [D] **Tous les endroits où la définition nomme une colonne sont suivis**, par une seule liste (`mapPaths`) : le nom, le prénom, le poste, l'adresse, le téléphone, le responsable de structure, le responsable direct, la photo, le logo, chaque niveau de la hiérarchie, chaque champ (colonne ou chemin), chaque relation, chaque lien à une structure, la date de départ, la colonne de « Ma présence », celle du rôle qui modifie, celle du bureau du plan. Les clés qui en dérivent suivent aussi : la clé d'un champ (`col`), les filtres des listes de diffusion (`key`, `where`), le niveau du logo (`logoLevel`), les `refs` elles-mêmes. Un endroit de plus qui nomme une colonne **s'ajoute à `mapPaths`**, sinon il ne suit pas.
4. [D] **Un annuaire écrit avant ce suivi n'a pas de `refs`** : il se lit comme avant (une colonne renommée y est silencieusement vide) jusqu'à son prochain « Enregistrer ».
5. [P] **Pas fait** : la table des personnes renommée (déjà attrapée par la phrase « La table … n'existe plus » et le bouton « Régler l'annuaire », `MissingTable`), la table des lieux du plan (`plan.table`), une colonne SUPPRIMÉE (le numéro ne retrouve rien), un bandeau « colonne introuvable » dans l'annuaire et une pastille dans le réglage (non demandés : le porteur a choisi le suivi seul), une écriture des numéros à la lecture pour les annuaires d'avant.
6. [M] **Mesuré** dans un vrai Grist (grist-static, Chromium, 700 × 400) : `labo/run-annuaire-colonne-renommee.mjs` (14 contrôles) ; essais `test/annuaire-renames.test.mjs` (18) : fait 340.

### 11.35 La fiche d'une structure montre ses personnes, et le volet de droite suit la largeur (retours du porteur du 22/12 : « le bouton "Voir les personnes" n'a pas de sens, les afficher par défaut » ; « rendre le volet de droite un peu plus large pour faciliter la lecture et éviter les retours à la ligne » ; **générique**)

1. [D] **Un clic sur une carte de structure de l'organigramme ouvre sa fiche et la liste de ses personnes** (`js/annuaire/annuaire-node-people.js`) : celles de la structure et de toutes celles qui sont dessous (le nombre de la fiche), par nom, les mêmes lignes que la liste du milieu (`personRow`, fiche masquée grisée comprise). Un clic ou Entrée sur une ligne ouvre la fiche de la personne ; ↑ et ↓ vont d'une ligne à l'autre (un seul arrêt de Tab, la première ligne), ↑ sur la première rend « Fermer la fiche ». **Le bouton « Voir les personnes » et son geste `node-list` n'existent plus** (la structure reste un nœud de la hiérarchie de la liste).
2. [D] **Une grosse structure reste légère** : `LIST_SHOWN` (200) lignes au plus, puis la phrase de la liste (« Les 200 premières sur 748 : affinez la recherche »). **Une structure sans personne garde sa phrase** (« Personne n'est rangé dans cette structure. » ; « La table ne contient encore personne. » pour la racine d'un annuaire vide). La pastille du niveau n'est pas dessinée dans le volet (elle prendrait la place du nom) ; son chemin est dans l'info-bulle de la ligne.
3. [D] **La fiche d'une autre personne ou d'une autre structure s'ouvre en haut du volet** (`#sideFor` de la fenêtre) : sans cela, une ligne cliquée en bas de la liste ouvrait la fiche défilée, et « Fermer la fiche » (posé en haut, qui défile avec le contenu) sortait de l'écran. La même fiche redessinée garde sa place.
4. [D] **La colonne du volet de droite est une seule mesure, `--an-side`** (`css/annuaire.css`, reprise par l'organigramme et le plan) : 190 à 230 px dans un cadre de 780 px et moins (250 px au plus pour la liste, comme avant : le panneau de 700 px ne change pas), puis de 230 à 360 px, 26 % de la largeur du cadre, au-delà de 780 px (230 px à 880 px, 286 px à 1 100 px, 340 px à 1 300 px). « Cartes larges » garde sa mesure (300 à 380 px).
5. [M] **Mesuré** sous Firefox 700 / 520 / 400 px, clair et sombre, français et anglais (`test/annuaire-node-people-firefox.mjs`, dans `annuaire-firefox.mjs`) : une ligne par personne, autant que le nombre de la fiche ; rien ne sort du volet ni ne défile de côté ; un seul arrêt de Tab ; les flèches ; un clic ouvre la bonne fiche, en haut du volet ; le volet à 1 400 px mesure 300 à 360 px et les boutons « Écrire », « Modifier », « Insérer dans… » tiennent sur une ligne ; essais Node `test/annuaire-node-people.test.mjs` (10) : fait 343. **Pas mesuré** : un vrai Grist (aucune donnée lue ou écrite de plus), une structure de plusieurs centaines de personnes dans l'interface (le plafond est essayé en Node).

### 11.36 Naviguer dans un grand organigramme : centrage, un étage à la fois, zoom qui s'adapte, plein écran (demandes du porteur du 22/12 ; **générique**)

1. [D] **Le dessin est au milieu de la zone** : de haut en bas, au milieu en largeur et en haut ; de gauche à droite, à gauche (là où la lecture commence) et au milieu en hauteur. La feuille de style centre un dessin plus petit que la zone (`.an-org-sheet`), `OrgView.#centre` fait défiler au milieu un dessin plus large.
2. [D] **Le zoom s'adapte tout seul, sans trop réduire** (`autoZoom`, `js/annuaire/annuaire-org-reveal.js`) : le plus grand cran qui montre tout, jamais sous 67 % (`AUTO_MIN`) ni au-dessus de 100 %. Il se recalcule à l'ouverture, à chaque dépliage et repli, après un filtre ou une recherche et quand le plein écran s'allume ou s'éteint. Dès que la personne règle le zoom (« − », « + » ou Ctrl + molette), il ne change plus tout seul ; « Tout voir » montre tout (jusqu'à 25 %) et rend la main à l'adaptation.
3. [D] **Un étage à la fois** : replier une carte replie aussi ce qu'elle porte ; la déplier ne montre que l'étage du dessous. L'ouverture de l'organigramme ne change pas (tout déplié dans la limite d'aujourd'hui, `defaultOpen`).
4. [D] **La vue suit le geste** (`revealScroll`) : après un repli, la carte reste où elle était ; après un dépliage, elle se met au milieu avec ses enfants (en largeur de haut en bas, en hauteur de gauche à droite), la rangée des enfants visible quand elle tient.
5. [D] **Plein écran** (`OrgFull`, `js/annuaire/annuaire-org-full.js`) : l'annuaire remplit tout le cadre de GFS, sans sa rangée du haut ni la barre des modules (6.4, point 49). Un bouton à la fin de la barre de zoom (icône à deux flèches, distincte de « Tout voir ») ; allumé, il dit « Quitter le plein écran » en toutes lettres. Échap sort du plein écran sans fermer la fenêtre ; changer d'affichage ou fermer en sort aussi. Le plein écran du navigateur n'est demandé que si `document.fullscreenEnabled` le permet : sous Grist il est refusé (section sur le bac à sable, « Plein écran »), il reste le cadre rempli.
6. [M] **Mesuré** sous Firefox 162 sans écran, 700 × 400, clair et sombre (`test/annuaire-organigramme-firefox.mjs`) ; essais `test/annuaire-org-reveal.test.mjs` : fait 345.


### 11.37 « Regrouper par » : des groupes de GFS au-dessus d'un niveau, dans le volet et l'organigramme (demande du porteur du 22/12 : « regrouper certains établissements par groupe, par exemple les membres du PUI, les CR, à gauche dans le volet mais aussi sur l'organigramme, en plus de la hiérarchie classique » ; « on parle des groupes des permissions de GFS » ; **générique**)

1. [D] **Le réglage** : `config.levels[i].groupBy` (liste de noms de groupes, douze au plus, l'ordre du choix est l'ordre d'affichage). Écrit **seulement quand il y a des groupes** : une définition écrite avant se relit et se réécrit à l'identique ; retirer le dernier groupe retire la clé. Où il se règle : l'onglet « Hiérarchie », ligne « Regrouper par » de chaque niveau (pastilles et bouton qui ouvre la liste avec recherche des groupes du document, sans ceux déjà pris). Rien n'est écrit tant que la personne n'a pas cliqué sur « Enregistrer ».
2. [D] **Les groupes sont ceux de `GFS_Groups`** (les groupes des partages, décision du porteur : « je m'en ressert ici »). **Rien ne change côté droits** : aucun groupe, aucune règle d'accès, aucune ligne de `GFS_Groups` n'est écrit ; un groupe supprimé n'y compte plus.
3. [D] **Le sens est par personne, « ses membres »** : sous un groupe, ses membres rangés par la hiérarchie habituelle ; un établissement y figure s'il a **au moins un membre**, avec ses seuls membres. Une personne dans deux groupes figure sous chacun, et **n'est comptée qu'une fois** dans les totaux (`settle`, `js/annuaire/annuaire-group-layer.js` : comptes de personnes distinctes). Une personne d'aucun groupe choisi va sous « Sans groupe », à la fin, **jamais caché** ; une structure vide (`emptyStructures`, 11.33) n'a aucun membre : elle est sous « Sans groupe » avec un compte de 0. Une personne qui n'a pas de valeur au niveau regroupé reste où elle était (rien à regrouper). Plusieurs niveaux avec des groupes : le produit des étages, dans l'ordre des niveaux.
4. [D] **Une couche d'affichage, jamais l'identité** : `read().view` est un second arbre (`null` sans regroupement) ; `read().tree` reste celui de la hiérarchie. Un nœud de groupe a le niveau -2 et un identifiant `parent + \u001fg<n>:<nom>` ; `realId()` le retire. Les identifiants des nœuds réels ne changent jamais : les groupes de partage par nœud, les listes et `GFS_Node` continuent de marcher. Le volet, la liste, l'organigramme, la fiche d'une structure et l'aperçu du réglage lisent `shownTree(data)` ; « créer un groupe depuis ce niveau » lit l'identifiant réel (`nodeId`).
5. [D] **La colonne d'aide `GFS_GroupBy`** (type liste de choix, **calculée par Grist**, dans la table des personnes) : les adresses d'un groupe ne se lisent que des propriétaires (`GROUP_PUBLIC`, 11.5) ; pour que **tous** voient le regroupement, GFS pose cette colonne, qui liste pour chaque personne **seulement les groupes choisis** dont elle est membre (adresse comparée sans majuscules ni espaces, comme celles du groupe). Ni les adresses des groupes, ni les autres groupes ne s'y lisent. Elle sert à tous les annuaires de la même table : sa formule porte l'union de leurs groupes choisis. Sans la table des groupes, la formule rend une liste vide (elle ne casse pas).
6. [D] **Poser la colonne demande l'accord** : à « Enregistrer », une fenêtre dit la colonne ajoutée (ou mise à jour), ce que voient ceux qui lisent la table, les groupes choisis avec leur nombre, ce qui ne change pas, et montre la formule à la demande. « Annuler » n'écrit rien et laisse le réglage ouvert. Une colonne du même nom qui n'est pas celle de GFS (sa formule ne porte pas la ligne `chosen = [...]`) **n'est jamais écrasée** : le réglage est refusé avec sa raison. Une colonne n'est jamais retirée (additif seulement) : choisir moins de groupes resserre sa formule, retirer tous les groupes laisse la colonne.
7. [D] **Grisé, jamais masqué, toujours une raison** : « Regrouper par » est grisé quand la personne n'est pas propriétaire (elle seule lit les adresses des groupes), que l'annuaire n'est pas encore enregistré, ou que l'adresse n'est pas une colonne de la table des personnes ; sans groupe à choisir, un bouton mène à « Groupes » ou à l'activation du partage (`redirect`). Un propriétaire voit l'**aperçu** de l'arbre regroupé avant que la colonne existe (`previewRead` : les adresses des groupes, lues de lui).
8. [D] **Sans la colonne** (retirée à la main, ou pas encore posée), la hiérarchie s'affiche **comme avant** et une phrase au-dessus du volet dit que le regroupement n'est pas affiché, nomme ses groupes et propose « Comment l'activer ? » (jamais une impasse).
9. [D] **Ce que l'écran montre** : dans le volet et la liste, le groupe est un nœud comme un autre (nom, compte) ; dans l'organigramme, une carte « Groupe » ; sur la fiche d'une personne, une ligne « Groupes » dans « Rattachement » (PUI · CR). Un même pôle sous deux groupes est dessiné deux fois (identifiants d'affichage distincts).
10. [P] **Pas fait** : réordonner les pastilles (l'ordre est celui du choix) ; dire « aussi dans … » sur les cartes de l'organigramme et sur les lignes du volet (seule la fiche le dit) ; un groupe qui se range dans un sous-annuaire ou un annuaire fusionné (pas de couche) ; retirer la colonne d'aide ; une couleur par groupe.
11. [M] **Mesuré** dans un vrai Grist 1.7.19 : `labo/run-annuaire-regroupement.mjs` (31 contrôles, un compte par personne : propriétaire, éditeur, lecteur) et, à l'écran, `labo/run-annuaire-regroupement-ui.mjs` (39 contrôles par passe, Chromium, 700 × 400, vraie souris, fr/en, clair/sombre) ; essais `test/annuaire-regroupement.test.mjs` (13) et `test/annuaire-regroupement-colonne.test.mjs` (13) : fait 347.

### 11.38 Les cinq cartes de l'organigramme (demandes du porteur du 22/12 : « une petite refonte UI des cartes pour améliorer fortement les options d'affichage », puis « on va rationaliser un peu », maquette validée ; **générique**)

1. [D] **Cinq cartes** (`look.org.style`) : `classic` (la sobre, aérée), `vitrine` (liseré en tête, visuel rond, contacts ; options `banner` « bandeau plein » et `inside` « personnes dans la carte »), `detail` (tuile carrée, responsable en pied), `profile` (visage en tête, centré), `label` (une ligne). **Les anciens styles sont lus** (`readOrgLook`) : `compact` devient `label`, `band` devient `vitrine` avec `banner` et `inside` ; rien n'est réécrit sans « Enregistrer ».
2. [D] **Un socle commun** : les coins suivent le thème (`--radius-lg`), le nom est gras sur deux lignes, le nombre de personnes a la même pastille, le choix le même cadre, ce qui est hors de la lignée choisie est estompé, le repli est le même bouton. **Les réglages** : `size` (`s`, `m`, `l`), `corners` (`sharp`, `round`, `soft`), `relief` (`line`, `flat`, `shadow`), `visual` (`square`, `round`, `face`, `none`), `number` (`pill`, `text`, `gauge`, `none`), `type`, `resp`, `contact`, `field` (un champ de la fiche), `center`, `names`. Une valeur absente est celle de la carte choisie (`shown`, `js/annuaire/annuaire-org-look.js`).
3. [D] **Grisé, jamais masqué** (`orgRules`) : « Profil » n'a qu'un visuel rond, pas de jauge, ni contact ni champ (pas de place) ; « Étiquette » ni type, ni responsable, ni contact ni champ, et une pastille ou rien ; bandeau, personnes dans la carte et texte centré sont à « Vitrine ».
4. [D] **La hauteur des cartes est mesurée** : `OrgView.#measure` prend la plus haute de chaque sorte (structure, structure qui porte ses personnes, personne), puis refait la mise en page une fois ; un dessin caché garde ce qu'on savait.
5. [D] **« Écrire » et « Appeler »** sont des liens posés à côté du bouton de la carte (un bouton n'en contient pas), à la place que la carte leur réserve.
6. [D] **Une carte de groupe** (11.37) est une carte comme les autres, sans responsable, ni visage, ni contact ; deux bords dépassent sous elle pour dire qu'elle en réunit plusieurs.
7. [M] **Mesuré** sous Firefox (`test/annuaire-organigramme-firefox.mjs`) et dans un vrai Grist (`labo/run-annuaire-organigramme.mjs`), 700 × 400, clair et sombre, français et anglais : fait 349.
8. [D] **Les vignettes de style montrent la vraie carte** (demande du porteur du 23/12 : « rendre plus visuel les différentes options » ; `js/annuaire/annuaire-setup-org-previews.js`) : chaque vignette est la carte de son style (`structureCard` avec `preview` : ni bouton ni lien, la vignette étant déjà un bouton), écrite avec des exemples (l'Étiquette en montre trois), avec les réglages en cours (teinte, coins, relief, cases, champ au choix). Les vignettes des couleurs, des traits et du sens de lecture restent de petits organigrammes dessinés. Rien n'est coupé ni ne dépasse à 700 px (mesuré sous Firefox).

### 11.39 Le groupe d'un poste et la garde de création des fiches (demande du porteur du 22/12 : « pouvoir choisir sur quelle donnée on fixe la relation, par poste : si la personne change, on change juste le poste » ; carte « Poste et garde », option conseillée ; **retouché le 23/12 : le choix des postes est un champ du formulaire « Nouveau groupe », pas une fenêtre à part ; puis le choix par l'organigramme, point 11, et « Service entier », « Cocher plusieurs… », les titulaires au survol et « Personnes du groupe », points 12 à 18** ; **générique**)

1. [D] **Une quatrième origine de groupe, « Un poste »** (`Source = poste:<table de la personne>`, `SourceEmail` = la colonne des adresses, `SourceGroup` = la colonne du poste de la table des personnes). Les membres sont **les personnes dont la colonne du poste vaut l'un des postes choisis** ; leur adresse est celle de leur fiche. **L'identité d'un poste est le numéro de sa ligne, jamais son libellé** : renommer un poste ne casse rien. Les numéros sont rangés dans `Node` (virgules), la colonne que les groupes de l'organigramme utilisent déjà : **aucune colonne de plus** dans `GFS_Groups`, aucune colonne d'aide dans la table des personnes. **Depuis le 23/12 un groupe de postes garde aussi ses adresses tapées** (`People`) : la formule `Members` réunit les adresses tapées et les titulaires des postes (un groupe peut mélanger les deux ; une personne qui est dans les deux compte une fois).
2. [D] **Aucune règle d'accès n'est écrite pour le groupe lui-même** : `Members` est une formule (`membersFormula`, `lookupRecords(<colonne du poste>=<numéro>)`, donc indexée), comme pour un groupe d'organigramme. Les partages (`#nom`), les espaces et « Gérer les partages » le lisent comme les autres ; changer le poste d'une personne dans la table la fait entrer ou sortir du groupe **sans recharger sa page** (mesuré). Un poste vacant donne un groupe vide, sans erreur ; plusieurs postes se réunissent (une personne qui tient deux d'entre eux compte une fois).
3. [D] **V1 : une référence simple.** La colonne « Poste » de l'annuaire (`config.title`, réglée dans l'onglet « Hiérarchie ») doit être une référence vers une table de postes. Sinon le champ « postes » du formulaire est **grisé, jamais masqué** : la phrase dessous dit pourquoi (`no-title`, `no-column`, `text`, `list`, `formula`, `an.pgrp.fail.*`) et **un bouton « Choisir la colonne du poste… »** ouvre le réglage de l'annuaire sur « Hiérarchie » (règle « jamais d'impasse », `docs/impasses.md`) ; la colonne choisie, le champ se relit et s'ouvre sans quitter le formulaire (rien de ce qui était tapé n'est perdu). Un libellé n'est pas un poste sûr ; une liste de références (plusieurs postes par personne) n'est pas gérée. Quand plusieurs annuaires du document ont une colonne de poste utilisable, **le premier** est lu.
4. [D] **Le formulaire « Nouveau groupe » d'avant est gardé** (nom, adresses une à une en pastilles, « Plusieurs adresses à la fois », « Ajouter une adresse connue… », « Adresses d'une table… » ; **un second champ, « postes », se pose juste sous celui des adresses** (visible sans défiler à 700 × 400) : des pastilles de postes qu'on cherche en tapant. **L'autocomplétion est celle des deux champs** (`js/ui/suggest-list.js`, un combobox ARIA : flèches, Entrée prend l'article choisi ou, dans le champ des postes, le premier, Échap ferme la liste **et rien d'autre**, la souris ne vole pas le clavier) : les **postes** avec leurs titulaires (« 2 titulaires », « vacant » : jamais retiré, une phrase dit ce que cela change), mots dans n'importe quel ordre, accents et casse ignorés ; les **adresses** connues (celles de l'annuaire, celles des groupes, celle de la colonne choisie) dès le premier caractère, une adresse qu'aucune liste ne connaît se prend à Entrée. La liste défile dans la place du cadre (jamais hors de l'écran) et ne se rouvre pas toute seule sur « Créer le groupe » après un clic sur une pastille. Sous le champ : « n personnes tiennent ces postes aujourd'hui ». `leaveGuard` garde ce qui est tapé (règle « aucun texte perdu »). Le formulaire d'un groupe qu'on crée depuis un **espace** reste aux adresses.
5. [D] **La garde de création** (décision du porteur : « la garde, aussi pour les groupes d'organigramme existants »). **Le trou** (mesuré dans un vrai Grist 1.7.19) : la protection `-U` d'une colonne n'arrête pas la **création** d'une ligne ; un éditeur peut créer une fiche à sa propre adresse avec le poste voulu et entrer dans le groupe. **Le correctif** : une règle de table `user.Access not in [OWNER] and (newRec.<colonne> or …)` en `-C` (`guard`), placée **après** les règles `+CRUD` des propriétaires, sur les colonnes qui donnent un accès (poste, niveaux de l'organigramme, rôle). Un éditeur peut toujours créer une fiche **sans** ces colonnes remplies ; il ne peut ni la créer avec, ni les remplir après (la protection `-U` reste). En pose partielle, la table n'a que cette règle (une ressource `*` seule).
6. [D] **La garde reste quand on retire le verrou complet** (`planUnlock` avec `keep`) : tant qu'un groupe d'organigramme ou de poste existe, retirer le verrou laisse la protection des colonnes d'accès et la garde ; la fenêtre du verrou le dit (`an.lock.removeKeeps`). **Rien n'est écrit sans l'accord** : « Avant la première pose » dit la garde en plus de la protection et du rechargement des pages (la première pose de règles recharge la page de tous, une fois).
7. [D] **Ce qui est lisible** : sur la fiche d'une personne, une ligne « Groupes » qui nomme les groupes de poste comme ceux de l'organigramme ; dans « Gérer les partages », la ligne dit « Poste de « <table> » » avec un bouton **« Modifier »** (propriétaire seulement : le formulaire se rouvre avec les adresses et les postes en pastilles ; ajouter un poste n'écrit aucune règle et ne recharge rien) ; **retirer tous les postes** rend un groupe d'adresses (`Source`, `SourceEmail`, `SourceGroup` et `Node` vidés ; les règles ne bougent pas) ; la fenêtre de partage dit que le groupe suit les titulaires (`share.group.hint.poste`). **L'ancienne fenêtre « Depuis un poste… » et son bouton n'existent plus** (23/12 : « ça n'a pas de sens, il faut garder ce que l'on avait avant »).
8. [P] **Pas fait ou dit** : l'accès suit **l'adresse de la fiche**, pas le compte de Grist (un alias, une adresse fonctionnelle sans compte n'ouvre rien) ; la garde ne couvre que les colonnes **nommées directement** (une colonne source calculée par formule n'est pas gardée) ; seuls les propriétaires changent la colonne du poste (si les ressources humaines doivent affecter les postes sans être propriétaires : question à poser, un groupe « qui affecte » pourrait se donner tout accès) ; une personne partie dont la fiche garde son poste garde son accès ; les partages posés « à la personne » (écran « Accès d'une personne ») ne suivent pas le poste ; le sens inverse (une colonne « titulaire » dans la table des postes) n'est pas fait ; « Regrouper par » (11.37) propose **aussi** les groupes de poste (il lit `Members` sans regarder l'origine du groupe : relevé du chantier voisin, joué sous Node avec l'aperçu, `test/annuaire-groupes-poste.test.mjs`) ; la colonne d'aide `GFS_GroupBy` avec un groupe de poste n'est pas encore mesurée dans un vrai Grist.
9. [M] **Mesuré** dans un vrai Grist 1.7.19 : `labo/run-groupes-poste.mjs` (un compte par rôle : la garde refuse la fiche à son adresse avec un poste, accepte la fiche sans poste, le propriétaire crée avec poste ; changement de poste en direct, poste vacant, plusieurs postes, renommage, verrou complet puis retrait), `labo/run-groupes-organigramme.mjs` et `labo/run-groupes-editeurs.mjs` (la garde pour l'organigramme), `labo/run-annuaire-verrou.mjs` (neuf règles) ; à l'écran à 700 × 400, vraie souris, français clair et anglais sombre : `labo/run-groupes-poste-ui.mjs` (réécrit le 23/12 pour le champ du formulaire) ; essais `test/annuaire-groupes-poste.test.mjs` (dont la formule jouée en Python avec adresses et poste), `test/annuaire-lock-creation.test.mjs` (7) : faits 350 et 360.
10. [P] **Limites du champ (23/12)** : le premier annuaire dont la colonne du poste est utilisable fournit les postes (pas de choix entre deux annuaires) ; les adresses proposées viennent de ce même annuaire ; seuls les propriétaires ouvrent « Gérer les partages », donc seuls eux affectent un poste à un groupe ; le formulaire d'un groupe créé depuis un espace reste aux adresses ; **Firefox non rejoué** (décidé le 27/11, seulement pour un bug).
11. [D] **« Choisir dans l'organigramme… » (23/12, demande du porteur : « faciliter la sélection de personnes en affichant une colonne d'organigramme, des cases, Ctrl et Maj, tout cocher à chaque niveau ; ajouter plusieurs postes à la fois » ; maquette validée le jour même : arbre à gauche, postes vacants cochables)** : un **troisième bouton** du formulaire « Nouveau groupe » (`manage-group-org-pick`, à côté de « Ajouter une adresse connue… » et « Adresses d'une table… ») ouvre une fenêtre à deux colonnes sur la base commune `ui/modal.js` (`sharing/org-pick-window.js`) : **à gauche l'organigramme de l'annuaire**, chaque nœud avec une case à **trois états** (pleine : tout ce qui est dessous est coché, un trait : une partie, vide) et le nombre de lignes cochées (`2/8`) ; **à droite** les postes (avec leur titulaire, « vacant » sinon) ou les personnes du nœud vu, une case par ligne, une recherche (mots dans n'importe quel ordre, aussi sur le titulaire), « Tout cocher (n) » qui ne coche **que ce que la liste montre**, **Maj + clic = une plage**, **Ctrl + clic = une ligne de plus** (ou une de moins), clavier dans l'arbre (↑ ↓ → ←, Espace coche le nœud). La phrase du pied dit « 4 postes · 2 personnes ». **Elle ne décide de rien** : elle rend les numéros de poste et de ligne cochés, ou `null` (Échap, « Annuler »).
   - **Données** : `annuaire/annuaire-poste-tree.js` (`posteTree`, pur) range chaque poste **là où se trouvent ses titulaires** dans l'arbre des niveaux (`buildTree`, les mêmes que l'organigramme) ; un poste **vacant** se range par le chemin du niveau si la colonne du poste est elle-même un maillon de ce chemin, sinon **à la racine** (la table des postes n'a pas de structure dans le cas courant : il reste cochable et se trouve par la recherche, « Chercher dans tout l'organigramme »). Les gestes purs (lignes, cases, plages, états, phrase du pied) sont dans `sharing/org-pick-model.js` ; essai `test/org-pick.test.mjs` (11).
   - **Elle remplace, elle n'ajoute pas seulement** : elle part de ce que le formulaire a déjà (les pastilles de postes du champ, les adresses de personnes de l'annuaire déjà tapées) ; « Ajouter au groupe » remplace les postes **connus de l'arbre** (un poste inconnu, par exemple d'un autre annuaire, reste) et ajoute ou retire les adresses des personnes de l'annuaire (**une adresse tapée qui n'est celle de personne y reste**). Rien n'est écrit dans Grist avant « Créer le groupe » / « Enregistrer » (la pose et ses accords sont ceux de 11.39 points 5 et 6). Un groupe suit toujours des **postes** (le titulaire change : le groupe suit) ; une personne cochée est une **adresse tapée** (elle ne suit pas son poste).
   - **Une personne sans adresse e-mail est grisée, avec sa raison** (`orgpick.noMail`), jamais masquée ; le poste qu'elle tient reste cochable (ses autres titulaires comptent).
   - **Jamais une impasse (contrats 1.6)** : sans niveaux réglés, le bouton pose la question (`an.grp.noLevels`) avec « Régler l'organigramme… » (`orgFix`, `GroupsControl.posteSource()`), ouvre le réglage, puis **la fenêtre s'ouvre d'elle-même** quand les niveaux sont réglés ; une recherche sans réponse propose « Chercher dans tout l'organigramme » ; une colonne du poste qui n'est pas une référence garde le réglage du point 3.
   - **Plusieurs postes d'un coup dans le champ « postes » lui-même** (`ui/suggest-multi.js`, `attachMulti`) : la liste d'autocomplétion du point 4 devient une **liste à cocher qui reste ouverte** (une case par poste, les postes cochés restent dans la liste), Maj + clic coche une plage, **« Cocher les n postes de la liste »** coche ce que la recherche montre, **« Fermer »** (ou Échap) referme ; la liste **couvre le bas du formulaire tant qu'elle est ouverte** (le bouton « Enregistrer » se prend après « Fermer »). `claimSuggest`, `releaseSuggest`, `place`, `markActive` de `ui/suggest-list.js` sont exportés pour la partager.
12. [D] **« Service entier » (lot 2, 23/12 ; choix du porteur : une option « Postes actuels / Service entier » en bas de l'arbre, le groupe suit le service, un poste ou une personne ajoutés plus tard y entrent tout seuls)** : une colonne **additive**, `Follow` (texte), sur `GFS_Groups` garde les nœuds suivis, leurs chemins (`GFS_Node`, les mêmes identifiants que l'arbre de l'annuaire et de `posteTree`) séparés par `\x1e` (`group-sources.js` `followIdsOf`, `followText`). Une ligne `poste:` mêle donc **des postes** (`Node`), **des services suivis** (`Follow`) et **des adresses tapées** (`People`) : une ligne n'a qu'une `Source`, la colonne en plus évite d'en inventer une cinquième.
   - **`Members`** (`sharing-model.js` `followBlock`) ajoute les personnes dont `GFS_Node` est le service suivi ou un chemin dessous (`n == f or n.startswith(f + "\x1f")`) : une fiche créée plus tard dans le service entre toute seule, une fiche qui change de service sort, sans toucher au groupe ni recharger la page de la personne. Les chemins viennent de la colonne d'aide `GFS_Node` de la table des personnes (celle des groupes d'organigramme) ; **la protection et la garde de création** (point 5) comptent aussi les lignes à `Follow` (`orgGroupsOn`, `groups: true`).
   - **Rien n'est écrit sans l'accord** : une table `GFS_Groups` neuve a déjà `Follow` (`groupColumns`) ; une table plus ancienne l'apprend par un `AddColumn` **que « Avant la première pose » nomme** (`an.grp.pose.groups.follow`), avec `GFS_Node` quand elle manque. Aucune colonne absente n'est écrite (un seul refus annule le lot).
   - **La fenêtre « Choisir dans l'organigramme »** (`org-pick-window.js`, `org-pick-model.js` `followToggled`, `coveredBy`, `nodeStateOf`) : sous l'arbre, deux boutons **« Postes actuels »** (`orgpick-fm-now`, les postes du nœud, comme au lot 1) et **« Service entier »** (`orgpick-fm-whole`, le nœud entier est suivi) ; le nœud suivi dit **« suit »**, les lignes qu'il couvre sont **cochées et grisées** (on ne les coche pas une à une) ; cliquer encore sur le service cesse de le suivre. La phrase du pied compte « 1 service suivi · 1 poste · 1 personne » (`summaryOf`). À la réouverture sur un groupe qui suit un service, la fenêtre s'ouvre sur « Service entier ».
   - **Le formulaire** : le service suivi est une pastille « Direction des finances · suit le service » (`poste-field.js`) ; la phrase compte les personnes **une seule fois** (un poste du service suivi ne compte pas deux fois) ; la croix de la pastille cesse de suivre ; `planPosteGroup` accepte `follow` (raison `no-level` quand le groupe demande à suivre un service sans niveaux réglés : le bouton « Régler l'organigramme… », jamais une impasse).
13. [M] **Mesuré** dans un vrai Grist 1.7.19, Chromium, 700 × 400, vraie souris et vrai clavier, fr clair et en sombre : `labo/run-choix-organigramme.mjs` (51 contrôles par passe : le bouton sans niveaux, la liste à cocher du champ, l'arbre à trois états, Maj, Ctrl, « Tout cocher », les personnes sans adresse, la recherche élargie, le clavier, Échap, « Ajouter au groupe », la réouverture, le groupe écrit puis modifié) et `labo/run-groupes-poste-ui.mjs` (52) ; `run-partager-groupes.mjs` phase propriétaire (28) : fait 364. **Firefox non rejoué** (décidé le 27/11, seulement pour un bug).
14. [D] **« Cocher plusieurs… » dans la fenêtre « Nouveau groupe depuis l'organigramme » (retour du porteur le 23/12 : « j'aimerais pouvoir créer un groupe basé sur l'organigramme, je ne peux pas cocher plusieurs éléments »)** : la fenêtre de l'annuaire (`annuaire-groups-window.js`) a un bouton **« Cocher plusieurs… »** (`grp-multi`, dans l'en-tête de la colonne des niveaux) qui ouvre le **même choix à cases** (point 11, bouton « Utiliser ce choix ») ; le niveau choisi y est déjà **suivi**. Au retour, la colonne des niveaux est **grisée** (`.an-grp-tree.is-off`, `aria-disabled`) et un clic dessus dit pourquoi (`an.grp.multi.locked`) sans rien défaire ; la phrase du choix remplace celle du niveau ; **« Créer le groupe » écrit un groupe de poste** (`Source = poste:`, `Follow` pour les services suivis, `Node` pour les postes), pas un groupe d'organigramme (`annuaire-groups-multi.js`, `GroupsControl.#pickMany` et `#saveMany`, `savePoste`). Sortir avec ce choix non enregistré pose la question « Abandonner la saisie ? ».
    - **Deux défauts de la même fenêtre, corrigés** : (1) un **vide** entre la recherche et la liste des niveaux quand la fenêtre est plus haute que son contenu (`.inp-search.an-grp-search { flex: none }`) ; (2) un **faux avertissement** « ADERA › ADERA porte le même nom : hors de ce groupe » quand un pôle et un de ses services portent le même nom et que le groupe prend « et dessous » : `twinsOf` ne compte plus les descendants quand la portée est « et dessous » (`annuaire-groups-view.js`).
15. [D] **Les titulaires au survol (23/12, retour du porteur : « quand j'ai "3 titulaires", il faudrait que je puisse les voir au survol »)** : sur chaque poste (liste du champ « postes », pastille, ligne et étiquette du choix à cases), une info-bulle donne **les noms des titulaires, un par ligne, par ordre alphabétique, quinze au plus puis « … et n autres »** (`sharing/holders-tip.js`, `posteChoices` rend `names`, `title` des lignes de `ui/suggest-multi.js`). Un poste vacant garde « vacant ».
16. [D] **Le champ « postes » se résume, et « Personnes du groupe » est un vrai listing (23/12, retour du porteur : « un mur de 28 pastilles dans une boîte de 112 px, la phrase coupée par la barre des boutons : il faut un listing propre, un par ligne, des filtres, pour voir qui est présent dans un groupe »)** :
    - **Le champ** (`poste-field.js`) : au-delà de **six** pastilles il n'en montre que **quatre** et une dernière, **« + n autres… »** (`manage-poste-more`), qui ouvre le choix à cases **sur « Cochés »** (`orgpick-only`, un bouton qui ne montre que ce que le groupe prend : lignes cochées, ou couvertes par un service suivi ; son compte est dans son nom ; « Tout afficher » revient à la liste du nœud ; `rowsFor` avec `only` et `ticked`). La phrase « n personnes tiennent ces postes » se pose avec une marge sous la boîte (`.mg-poste-note`) et finit **au-dessus** de la barre collante des boutons (mesuré après avoir fait défiler le formulaire).
    - **« Voir les personnes »** (`manage-poste-people`, au bout de la phrase ; grisé sans organigramme réglé, avec sa raison) ouvre **« Personnes du groupe »** (`sharing/group-people-window.js`, modèle pur `group-people-model.js` `peopleOfGroup`, `viewOf`, `countsOf`) : **une personne par ligne** (nom, poste, service, **origine** : par poste, par service suivi, adresse tapée), une personne une seule fois même si trois chemins l'y mettent ; **recherche** (mots dans n'importe quel ordre, accents et casse ignorés) ; **filtre par origine** (Tous, Par poste, Par service, Adresses : chacun avec son compte, grisé quand il est à zéro) ; **tri par colonne** dans les deux sens (`aria-sort` dit la colonne triée), par nom au départ ; le pied dit « n personnes » ou « n sur N » ; une personne **sans adresse** est dite et grisée (`gp.noMail`), jamais masquée ; une recherche sans réponse propose « Tout afficher » ; **« Modifier la sélection… »** ouvre le choix à cases sur ce que le groupe prend déjà ; « Fermer » (neutre, point 46 de 6.4) referme. Rien n'est écrit : c'est une lecture.
17. [P] **Pas fait ou dit (lot 2)** : le lot ne lit pas Firefox (décidé le 27/11, seulement pour un bug) ; la liste de « Personnes du groupe » dessine toutes les lignes (quelques centaines : pas de défilement virtuel) ; un service suivi qui est ensuite **supprimé** de l'annuaire laisse une ligne `Follow` sans personne (le groupe est vide pour lui, rien n'est retiré) ; une **personne sans fiche à l'adresse du compte** n'entre pas par un service (l'accès suit l'adresse de la fiche, point 8) ; les groupes d'**espace** gardent leur formulaire d'adresses.
18. [M] **Mesuré** dans un vrai Grist 1.7.19, Chromium, 700 × 400, vraie souris et vrai clavier, fr clair et en sombre : `labo/run-choix-service.mjs` (le survol, « Service entier », la première pose avec `Follow`, le groupe qui suit, la modification, le champ résumé, « Personnes du groupe », « Cochés », « Cocher plusieurs… », la hauteur de la recherche), `labo/run-choix-organigramme.mjs` rejoué, `run-groupes-poste-ui.mjs` (52, français clair), `run-partager-groupes.mjs` propriétaire (28) ; essais Node `annuaire-groupes-service`, `org-pick`, `annuaire-groupes-fenetre` : fait 370. **Firefox non rejoué** (décidé le 27/11, seulement pour un bug).

### 11.40 Pourquoi des personnes sont à la racine de l'arbre, et les exemples jusqu'à la quatrième table (demande du porteur du 22/12 : « corriger l'aperçu vide et les exemples qui s'arrêtent avant l'établissement » ; **générique**)

1. [D] **Avant : un arbre vide ne disait rien.** Quand les personnes n'avaient aucune valeur de niveau (un poste non rempli, une structure sans établissement…), l'aperçu de « Hiérarchie » n'affichait que le nom de l'annuaire, sans erreur ni phrase : une impasse au sens de la règle « jamais d'impasse » (contrats 1.6).
2. [D] **L'aperçu dit pourquoi** (`js/annuaire/annuaire-hier-gaps.js`, `hierarchyGaps` ; la phrase est celle de `gapsNote` dans `annuaire-setup-levels.js`, au-dessus de l'arbre) : « Sur 18 personnes, 1 n'est rangée sous aucun niveau. », puis jusqu'à trois lignes, du lien le plus fréquent au moins fréquent : « Le lien « Structure » est vide pour 1 personne. ». Une personne est « rangée nulle part » quand **aucun** de ses niveaux n'a de valeur (celles que `buildTree` laisse à la racine) ; rien n'est dit quand tout le monde est rangé.
3. [D] **Où le chemin s'arrête** (`cutOf`) : pour chaque niveau, on suit le chemin de la personne colonne après colonne et on s'arrête au premier maillon qui ne tient pas. Quatre causes, une phrase chacune (`an.hier.gap.*`) : `link` (la référence est vide : « Le lien « Poste » est vide… »), `follow` (le maillon n'est pas une référence à une seule ligne, une liste de références par exemple : « … le chemin s'arrête là »), `gone` (la ligne visée est introuvable dans la table lue : supprimée ou **masquée par une règle d'accès** de Grist ; la phrase nomme la table), `end` (tous les liens tiennent, la dernière colonne est vide : « … ne donne aucune valeur »). Quand plusieurs niveaux lisent des chemins différents, **on garde celui qui va le plus loin** (le plus proche de la réussite) ; une colonne disparue du chemin ne dit rien (c'est le sujet des colonnes renommées, ailleurs).
4. [D] **Une table sans personne le dit aussi** : « Aucune personne à ranger : la table est vide, ou la colonne du nom ne donne rien. » (`an.hier.gap.nobody`) — les personnes sans nom ne comptent pas, comme dans la fenêtre.
5. [D] **Rien n'est lu de plus ni écrit** : le compte se fait sur les tables que l'aperçu a déjà lues (`read().data`) ; l'aperçu se redessine seul, comme l'arbre (`paintPreview`), sans toucher la saisie.
6. [D] **Les exemples du choix de colonne vont jusqu'à la quatrième table** (`js/annuaire/annuaire-sample.js`). Avant, `Sampler` ne lisait d'emblée que les tables à `SAMPLE_HOPS` = 2 références de la table des personnes : « Poste › Structure › Établissement » n'avait donc aucun exemple, même rempli (la table des établissements est la quatrième, alors que les chemins vont jusqu'à `MAX_PATH` = 4 colonnes). Maintenant les deux premières références restent lues d'emblée (la liste s'ouvre aussi vite) ; **un chemin qui en lit d'autres les demande à la demande**, une fois chacune (`tablesOf` dit lesquelles : celle de la dernière colonne comprise, quand c'est une référence), par le même cache que l'aperçu ; la liste se redessine à l'arrivée (`onMore`, retiré à la fermeture) et l'exemple paraît. Une lecture qui échoue laisse le chemin sans exemple, sans bruit et sans nouvelle tentative.
7. [P] **Pas fait** : le compte des personnes à la racine par niveau (une seule phrase pour tout l'arbre) ; la correction d'un lien depuis l'aperçu (la phrase dit quoi regarder, elle n'ouvre pas la table) ; les exemples de la recherche d'un coup (« Poste › Structure › Etab ») ne se lisent pas avant qu'on les cherche.
8. [M] **Mesuré** dans un vrai Grist 1.7.19, Chromium, 700 × 400, vraie souris, fr/en, clair/sombre : `labo/run-annuaire-hierarchie-lien.mjs` (18 contrôles par passe) ; essais `test/annuaire-hier-gaps.test.mjs` (8) : fait 356.

### 11.41 « Adresse fonctionnelle » : un champ que le réglage suggère (demande du porteur du 22/12 : des adresses sans personne fixe derrière, « Accueil CNRS », « Juriste IOGS », dans les personnes ; réponse du 23/12 : « rien à part un champ suggéré » ; **générique**)

1. [D] **Une adresse fonctionnelle est une ligne de plus de la table des personnes**, pas une table à part : l'arbre et l'organigramme ne lisent qu'une table (la vue fusionnée de « Tous mes annuaires » n'est qu'une liste, sans arbre ni organigramme : `annuaire-merge.js`), et une ligne à elle a déjà son poste, sa structure et son établissement comme toute personne. Son libellé va dans la colonne du nom, le prénom reste vide : l'annuaire l'écrit tel quel, sans majuscules ni inversion (`nameOf`, `js/annuaire/annuaire-model.js`).
2. [D] **Ce qui la distingue est un champ, rien de plus.** Dans l'onglet « Champs de la fiche », la suggestion « Adresse fonctionnelle » (`offersFunctional`, `js/annuaire/annuaire-functional.js` ; bouton `sug-functional` de `annuaire-setup-fields.js`) ouvre la fenêtre « Créer une colonne » (`createWindow`, `annuaire-setup-path.js`, désormais exportée) : le nom est déjà écrit **dans la langue de la personne** (« Adresse_fonctionnelle », « Functional_address »), un seul type (oui/non : pas de choix de type), la phrase de ce qui s'écrit dans le document et, dessous, celle de ce qu'est la colonne (`hint` du type). **Rien n'est écrit avant « Créer la colonne »** ; « Annuler » ne touche à rien et ramène le clavier sur la suggestion. La colonne créée (une seule, `Bool`, vide) devient un champ avec son filtre allumé, comme tout champ : sur la fiche, en filtre (un interrupteur dans la barre quand l'interrupteur est allumé).
3. [D] **Quand elle se propose** : la table n'a aucune colonne dont le nom dise « fonctionnel » ou « functional » (une « Fonction » ou un « Poste » ne comptent pas) ; elle ne se propose ni pour un répertoire de fiches (`kind: 'items'`) ni pour un annuaire des lieux. Une colonne de ce nom qui existe déjà se propose comme toute colonne libre, ou est déjà un champ : jamais deux colonnes pour la même chose.
4. [D] **Aucun autre effet** (choix du porteur, 23/12) : ni pictogramme à la place des initiales, ni compte à part (« 42 personnes · 5 adresses fonctionnelles »), ni mention sous le nom, ni modèle de relation « Titulaires / Assure » dans l'onglet « Relations ». Qui est derrière une adresse se règle à la main, par une colonne « liste de personnes » déclarée dans « Relations » (qui sait déjà dire « Titulaires » et « Assure », et tracer le lien en pointillés dans l'organigramme).
5. [P] **Pas fait** : le compte « n personnes » compte aussi ces lignes ; une adresse fonctionnelle garde ses initiales ; l'accès d'un groupe suit l'adresse de la fiche (11.39) : une adresse sans compte n'ouvre rien ; l'adresse sur le poste (un poste = un siège, cas du porteur) n'est pas proposée : la donnée d'une adresse partagée par plusieurs personnes ou par une structure n'y tiendrait pas ; une colonne « fonctionnelle » de type texte déjà dans la table ne devient pas un oui/non.
6. [M] **Mesuré** dans un vrai Grist 1.7.19, Chromium, 700 × 400, vraie souris, fr/en, clair/sombre : `labo/run-annuaire-champ-suggere.mjs` (26 contrôles par passe) ; essai `test/annuaire-functional.test.mjs` (5) : fait 357.
