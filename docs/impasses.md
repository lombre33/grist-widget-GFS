# Les impasses : ce que la personne voit sans bouton (relevé du 04/12)

Règle du porteur (04/12) : **« Jamais d'impasse pour l'utilisateur. Toujours un bouton pour le rediriger entre les apps quand il y a besoin. »** Elle est écrite en trois endroits : le guide des apps (1.1, règle 17), les contrats (1.6) et les consignes
génériques de développement (sections 9.6, 10 et 11). Ce fichier est le **relevé vivant** : chaque état où une phrase renvoie la personne ailleurs sans bouton, son état, et ce qui le règle. On le met à jour à chaque lot, jamais en silence.

Un état est une **impasse** quand la personne ne peut pas continuer et que le texte lui dit d'aller faire quelque chose ailleurs (créer, ouvrir, installer, activer) sans lui donner le geste. Ce n'est pas une impasse : un bouton grisé qui dit pourquoi et qu'**elle ne peut
vraiment pas** prendre (document en lecture), ni ce que seul Grist peut faire.

## Réglé

| État | Ce que la personne a maintenant | Mesuré |
|---|---|---|
| « Choisir une personne » dans un document sans annuaire (la capture du porteur, Calendrier+) | « Créer un annuaire… » ; « Annuler » ou le geste fait ramènent au choix | `labo/run-choisir-sans-impasse.mjs`, fait vérifié 260 |
| « Choisir une personne » dans un annuaire sans personne | « Ajouter des personnes… » ; retour au choix avec la personne ajoutée | idem |
| Le même bouton quand la personne ne peut pas ajouter (elle n'administre pas, copie, document en lecture) | grisé avec sa raison, un clic la redit | idem (fenêtre construite à la main avec la raison du contrôle) |
| Un document sans annuaire, depuis une app qui pose sa propre carte « Personne » | `GfsLink.createDirectory()` (kit 0.47.0) : la fenêtre « Nouvel annuaire » s'ouvre par-dessus l'app | `labo/run-creer-annuaire.mjs` (fait vérifié 233) ; l'enveloppe du kit a son essai |
| Une phrase d'app « la langue se choisit dans GFS » / « l'apparence suit GFS » | `GfsLink.openSettings({ section })` (kit 0.49.0) : la fenêtre « Langue » ou « Thème » s'ouvre par-dessus l'app, qui reçoit le choix tout de suite | `labo/run-redirections.mjs`, faits vérifiés 299 |
| « Installez l'app dans GFS » quand `install` est refusé | `GfsLink.openApps()` : la fenêtre « Apps et extensions » s'ouvre par-dessus l'app | idem |
| « Ouvrez Calendar+ dans ce document » | `GfsLink.openApp(id)` : l'app s'ouvre, l'app d'avant s'enregistre ; non installée, la fenêtre des apps s'ouvre sur sa carte (amenée dans la fenêtre, fait 299) | idem |
| « Déplacez le document depuis la liste » | `GfsLink.showFile({ app, id, type })` : l'explorateur s'ouvre sur le dossier du fichier, sa ligne choisie, l'app reste derrière | idem |
| « Rechargez la page » | `GfsLink.reload()` : l'app s'enregistre (`onClose`, `rechargement`), son cadre est refait, elle retrouve son document | idem |
| Calendar+ : « créez la table des lieux dans l'explorateur » | `GfsLink.createPlaces()` : la fenêtre « Créer la table des lieux » s'ouvre par-dessus l'app, puis l'annuaire des lieux se pose | idem |
| Un fichier d'une app non installée (`openFile`, `fabriquer`) | la fenêtre des apps s'ouvre sur sa ligne, la personne l'active, le geste continue | faits vérifiés 255 et `run-liens.mjs` |
| Une fonction d'extension grisée | `GfsLink.install` ouvre la fenêtre des apps sur l'extension | contrats 5.4 |
| Fiche d'une personne, « Voir les démarches » grisé : le document n'a pas de guide (`an.guide.none`, `gd.person.noGuide`) | un clic propose « Créer un guide… » ; l'assistant s'ouvre avec l'annuaire de la fiche, le guide créé s'ouvre sur la personne ; « Annuler » laisse la fiche | `labo/run-impasses-gfs.mjs`, fait vérifié 261 |
| Groupes de l'organigramme : le document n'a pas d'annuaire (`an.grp.noAnnuaire`) | « Créer un annuaire… » (la fenêtre « Nouvel annuaire »), puis retour à « Gérer les partages » ; « Annuler » ne fait rien | idem |
| Dupliquer ou mettre à la corbeille un fichier que seule son app sait traiter (`ex.notice.appOnly`, `trash.appOnly`, `copy.openApp`, `trash.openApp`) | la phrase est une question avec « Ouvrir le fichier » (l'app s'ouvre, ou la fenêtre des apps si elle n'est pas installée) ; « Annuler » ne fait rien | idem |
| Lien vers un espace : le partage n'est pas activé, ou aucun espace n'existe (`slink.why.off`, `slink.why.noSpace`) | « Activer le partage… » (même question que « Partager… », la page se recharge, « Gérer les partages » s'ouvre sur les espaces) ; « Créer un espace… », puis l'assistant « Lier dans un espace » reprend | idem |
| Options d'un annuaire, « Les personnes d'un groupe » : le partage n'est pas activé, ou aucun groupe (`an.opt.reGroupOff`, `an.opt.reGroupNone`) | « Activer le partage… » (la question prévient qu'un réglage non enregistré serait perdu au rechargement) ; « Créer un groupe… » (la fenêtre du groupe s'ouvre sur l'annuaire) | idem |
| Plan des bâtiments sans lieu (`an.plan.noPlaces`) | « Ajouter un lieu… » : l'annuaire des lieux s'ouvre sur « Ajouter des lieux » ; sans annuaire des lieux, la question propose de le créer | idem |
| Tracé des locaux d'un lieu sans local (`an.tr.noRooms`) | « Nouveau local… » à côté de la phrase | idem |
| Liste vide de l'explorateur (`ex.emptyAll`) | le bouton « Nouveau » à côté de « Aucun fichier », même menu que celui de la barre | idem |
| Annuaire sans niveau : « réglez d'abord son organigramme » (`an.grp.noLevels`, `an.org.noLevels`, `an.opt.reNoLevels`) | « Régler l'organigramme… » dans la vue Organigramme, avec « Groupe » et dans le réglage (« Qui modifie les fiches ») : le réglage de l'annuaire s'ouvre sur « Hiérarchie » ; les niveaux posés, la vue ou le groupe reprend | `labo/run-impasses-gfs.mjs` (document 4), fait vérifié 262 |
| Un `.doc`, `.xls`, `.ppt` (ancien Office) glissé dans l'explorateur : « n'est pas un format que {nom.gfs} sait importer », sans geste (`ex.drop.unknown`, relevé du 08/12) | la phrase dit que c'est un ancien format Word, Excel ou PowerPoint (avant 2007), qu'aucune app ne le lit, et à quelle extension l'enregistrer ; « Choisir le fichier converti… » ouvre le sélecteur sur les extensions du format ; un `.doc` qui est un `.docx` passe | `labo/run-depot-ancien-format.mjs`, fait vérifié 264 |
| Le même fichier choisi par « Nouveau > Importer > Word » (le sélecteur ne montrait que `.docx`, un « Tous les fichiers » finissait en bandeau, `ex.import.wrong`) | le sélecteur propose aussi `.doc` et `.dot` ; un ancien format ou un mauvais format ouvre une fenêtre qui le dit, avec « Annuler » et « Choisir le fichier converti… » ou « Choisir un autre fichier… » | idem |
| Un dossier ou un format que personne ne reçoit glissé dans l'explorateur (`ex.drop.folder`, `ex.drop.unknown`) | « Choisir un autre fichier… » : le sélecteur propose toutes les extensions de « Importer », le fichier suit la voie d'un dépôt dans le même dossier | idem |
| Un format d'app que la liste ne garde pas encore (`ex.drop.later`) | « Importer par le menu… » (le même sélecteur que « Nouveau > Importer ») ; aucune app de la suite n'y est encore, atteint seulement par une app qui déclare un import sans `enCoulisse` | test `test/explorer-drop.test.mjs` |
| L'import en coulisse échoue : l'app « n'a pas pu lire ce fichier », « n'a pas répondu », « ne s'est pas ouverte », « n'a pas voulu se fermer », « ne sait pas encore recevoir ce fichier » (`ex.imp.refused`, `ex.imp.silent`, `ex.imp.noStart`, `ex.imp.stay`, `ex.imp.unknown`, `ex.imp.error`) | « Importer par le menu… » : l'app s'ouvre à l'écran et dit elle-même ce que la coulisse taisait (un `.docx` protégé par un mot de passe : « Format .doc d'avant 2007 ou fichier protégé : enregistrez-le en .docx sans mot de passe ») | `labo/run-depot-ancien-format.mjs` section 6 |
| Un PDF vide, ou qui n'en est pas un, déposé (`files.empty`, `files.notPdf`) | « Choisir un autre fichier… » (le sélecteur sur `.pdf`) | test `test/kept-files.test.mjs` |

## Exceptions voulues (seul Grist peut agir)

| État | Pourquoi pas de bouton |
|---|---|
| « L'annuaire a besoin de l'accès complet au document » (`an.needsAccess`), « Le guide a besoin… » (`gd.needsAccess`) | le niveau d'accès du widget ne se change que dans le panneau de Grist ; la phrase dit où cliquer, avec les mots de son panneau |
| « Cette fonction demande {nom.gfs} » hors de GFS | seule, l'app ne sait pas ouvrir GFS ; la fenêtre explique le passage (changer l'adresse du widget dans Grist, jamais par la galerie) |

## Vu en les mesurant (04/12)

| État | Ce qui en est | Où |
|---|---|---|
| Raccourci vers un fichier reçu pas encore accepté (`sc.why.pending`) | **Pas une impasse atteignable** : le menu d'une arrivée en attente n'offre que « Répondre à l'arrivée… » (`rx.answer.menu`), jamais « Créer un raccourci… » ; la phrase est un garde-fou du geste, qu'aucun menu n'atteint. Rien n'a été ajouté. | `explorer/explorer-menus.js` (`sharedItems`), `sharing/received-control.js` |

*Les neuf phrases que le porteur a choisi de régler d'affilée (« Toutes, d'affilée », 04/12) : huit sont réglées ci-dessus, une n'était pas atteignable. Une dixième, vue en les mesurant (l'annuaire sans niveau), est réglée aussi (« Oui, les trois », 04/12).*

## Reste dans l'import de fichiers (relevé du 08/12, rien de codé)

| État | Pourquoi il reste | Ce qui le réglerait |
|---|---|---|
| « Nouveau > Importer > PDF » : un fichier qui n'est pas un PDF, ou vide, choisi par « Tous les fichiers » : un bandeau (`files.notPdf`, `files.empty`, `ex.import.wrong` dans `kept-files.js`), sans bouton | la voie du PDF (`kept.importFile`) n'a pas la fenêtre que les formats d'app ont reçue ; le même fichier **déposé** a son bouton | la même fenêtre `redirect` que `openings.importFile` (un lot à part, une carte si on le veut) |
| Un `.docx` protégé par un mot de passe glissé : la ligne dit « n'a pas pu lire ce fichier » (l'app se tait en coulisse, `if (quiet) return null`) | GFS ne peut pas lire le contenu d'un fichier d'app ; **la ligne porte « Importer par le menu… »**, où l'app dit pourquoi | que Publipostage+ réponde `{ ouvert: false }` avec une raison lisible par GFS (une consigne, si le porteur la veut) |

## À régler dans les apps (lu dans leur code le 04/12 ; une consigne posée à chacune)

Chaque app tient sa propre liste « Impasses » dans son `GFS-ETAT.md` (état, bouton et appel du kit, « exception » ou « geste manquant au kit »). Ici, le début relevé par GFS, en quatre familles.

| Famille | Cas relevés | Qui | Consigne |
|---|---|---|---|
| **Le kit sait déjà le faire** : un bouton à poser | carte « Personne » sans annuaire (`createDirectory`) et « Réessayer » ; lecture de PDF non activée (`install('lecture-pdf')`) ; tuile « nuage de mots » (`requestInstall`) ; tag d'une personne sans adresse (`choosePerson` de nouveau) ; modèle refusé sans table (dire quoi faire) | Calendrier+, Publipostage+, Grist-BI | Calendrier+ 019, Publipostage+ 124, Grist-BI 039 |
| **Renvoi vers GFS : le kit 0.49.0 a maintenant le geste** (10/12) : Réglages, fenêtre Thème, montrer un fichier dans l'explorateur, ouvrir une autre app, recharger, créer les lieux ; reste « Nouveau » d'une autre app | langue et couleurs (Publipostage+), « Déplace-le depuis la liste » (Publipostage+), `choosePerson` qui échoue en silence | Publipostage+ | 124 : « geste manquant au kit », à demander dans « Demandes à GFS » |
| **Phrases qui disent quoi faire dans Grist** (une page, une table, une colonne, une formule) | une vingtaine de phrases comptées à la lecture : « Ajoutez des lignes dans Grist pour le voir rempli », « Cliquez une ligne dans Grist, puis créez le courriel », ajouter une vue, déplacer le widget… | les cinq apps (surtout Form+) | **exception voulue (porteur, 04/12) : la phrase explique pourquoi l'élément est vide, sans bouton ni lien vers Grist** |
| **Exceptions voulues** | niveau d'accès du widget ; « n'est disponible que dans {nom.gfs} » hors de GFS | toutes | dit où cliquer, avec les mots du panneau de Grist |

Les phrases « faites-le dans Grist » restent des phrases, **sans bouton « Ouvrir dans Grist »** (décidé par le porteur le 04/12 : elles expliquent pourquoi un élément est vide, la table est à côté du widget, un lien n'apporterait rien). **Mesuré le 04/12 (fait vérifié 263, rien codé)**, au cas où un vrai besoin apparaîtrait : GFS peut ouvrir, dans un nouvel onglet et avec la session de la personne, le document, une page, les données brutes, la table brute d'une table (`#a1.s<section>`) ou un widget ; une app peut le lui demander par un clic dans son propre cadre. Le bouton ne ferait pas le geste lui-même (déplacer, renommer, ajouter une colonne restent à la personne, dans Grist). Les consignes 019, 034, 039, 044 et 124 disent encore « liste-les sous geste manquant au kit » : sans danger (l'app ne code rien), et la phrase juste (guide 1.1 règle 17 point h, contrats 1.6 point 5) est reprise dans la prochaine consigne de chaque app.

## Atelier PDF (08/12, lots 1, 2, 2b, 3, 4a, 4d, 4b, 4c et plusieurs PDF choisis) : chaque état bloquant a son bouton

Les deux premiers états sont mesurés dans un vrai Grist, à la vraie souris, à 700 × 400 (clair et sombre, français et anglais : `labo/run-atelier.mjs`, `labo/run-atelier-decor.mjs` pour les repères, `labo/run-atelier-images.mjs` pour les images) ; les autres sont couverts par `test/atelier-save.test.mjs` et `test/atelier-modules.test.mjs`.

| État | Ce que dit la fenêtre | Bouton |
|---|---|---|
| Rien n'a changé depuis l'ouverture | « Rien à enregistrer » (`at.unchanged.*`) | « Continuer le travail » |
| Plus aucune page dans le document final | « Un PDF a besoin d'au moins une page » (`at.zero.*`) | « Annuler le dernier geste » |
| Accès au document sans écriture, ou sans accès complet | « Vous ne pouvez pas enregistrer ici » (`at.readonly.*`) | « Télécharger une copie » (fabriquée sans rien écrire dans le document) |
| Nom déjà pris à l'enregistrement | fenêtre de conflit de GFS | « Remplacer », « Garder les deux », « Ignorer » |
| Échec de fabrication ou d'envoi | « L'enregistrement n'a pas abouti… Votre travail reste dans l'atelier » (`at.save.failed`), dans la fenêtre qui reste ouverte | les boutons se réactivent ; si la fabrication échoue, rien n'est écrit |
| Ligne vierge | « Ligne vierge : glissez-y des pages d'une autre ligne, ou posez une page vierge » (`at.line.empty`) | « Poser une page vierge » |
| Aucun PDF dans l'atelier | « Aucun PDF dans l'atelier » (`at.empty.*`) | « Un PDF de ce document… », « Un PDF de mon ordinateur… » |
| Atelier fermé avec du travail | « Votre travail est gardé » (`at.kept`) | rouvrir l'atelier le reprend ; « Abandonner ce travail » |
| Aucun PDF dans les colonnes « Pièces jointes » (ou Grist refuse de les lire) | « Aucun PDF dans les colonnes Pièces jointes » (`at.pj.none`, `at.pj.failed`) | « Un PDF de mon ordinateur… » |
| Pièce d'une colonne qui ne se télécharge plus (règle d'accès, réseau) | « … n'a pas pu être téléchargé : » + la raison avec le code du serveur (`at.pj.downloadFailed`, `pj.err.*` ; un 403 est d'abord refait avec un jeton qui peut écrire, fait 266) | « Ajouter un PDF » reste là pour en prendre un autre |
| « Numéros, filigrane, infos » sans document final (lot 2) | « Il n'y a pas de document final : ajoutez un PDF ou une ligne vierge d'abord » (`at.decor.none`) | l'écran vide de l'atelier a ses deux boutons « Un PDF de ce document… » et « Un PDF de mon ordinateur… » |
| Document final sans page, dans la fenêtre des repères | « Aucune page à montrer : ajoutez des pages à ce document » (`at.decor.previewNone`) | la fenêtre reste utilisable (les réglages se gardent) ; « Terminé » ramène à l'atelier |
| Aperçu qui ne se dessine pas (moteur indisponible) | « L'aperçu ne s'est pas dessiné. Les réglages sont gardés ; l'enregistrement fabrique le PDF » (`at.decor.previewFailed`) | « Terminé » ; le moteur se relance à l'enregistrement (fenêtre « Réessayer ») |
| Caractère que le PDF ne sait pas écrire (repères) | « Ces caractères ne s'impriment pas dans le PDF, ils y deviennent « ? » : … » (`at.decor.chars`), dit pendant la saisie | la saisie continue ; rien n'échoue |
| Image que le navigateur ne lit pas (HEIC, fichier abîmé), à l'ajout ou au dépôt (lot 2b) | « « scan.heic » n'a pas pu être lue : ce format d'image n'est pas pris en charge (JPG, PNG, WebP, GIF et BMP le sont) » (`at.images.fail`), l'image est nommée | « Choisir d'autres images » rouvre le choix ; « Fermer » ; rien n'entre dans l'atelier (mesuré dans un vrai Grist) |
| « Pages en images » sans page choisie (lot 2b) | « Choisissez d'abord une ou plusieurs pages » (`at.needSel`) ; l'outil est grisé, jamais masqué | un clic sur une vignette, puis l'outil |
| Les images n'ont pas pu être faites (moteur sans réponse, page trop lourde) (lot 2b) | « Les images n'ont pas pu être faites… Rien n'a été téléchargé » (`at.img.failTitle`, `at.img.failText`) | « Réessayer » ou « Fermer » ; les pages restent dans l'atelier |
| PDF fait d'images, tel que fabriqué (lot 2b) | n'est jamais « Rien à enregistrer » : il n'existe nulle part ailleurs | « Enregistrer… » propose son nom (« Images.pdf » ou le nom de l'image) ; « Tout conserver » ne garde pas d'« original » |
| « Compresser » sans document final (lot 3) | « Il n'y a pas de document final : ajoutez un PDF ou une ligne vierge d'abord » (`at.decor.none`) | l'écran vide de l'atelier a ses deux boutons « Un PDF de ce document… », « Un PDF de mon ordinateur… » |
| « Compresser » sur un document final sans page (lot 3) | « Le document final n'a plus aucune page : il n'y a rien à compresser » (`at.cp.noPages`) | « Annuler le dernier geste » ou ajouter une page, puis l'outil |
| Le poids d'un niveau ne se mesure pas (moteur sans réponse, PDF qu'il ne sait pas relire) (lot 3) | « Le poids n'a pas pu être mesuré. Réessayez, ou appliquez un niveau sans connaître son poids » (`at.cp.failed`), dans la fenêtre qui reste ouverte | « Réessayer » ; « Appliquer » reste possible : le PDF est fabriqué avec le niveau à l'enregistrement |
| Un PDF sans image, ou dont aucune image ne peut être refaite (texte, dessins, JBIG2, CCITT, CMJN, images à masque) (lot 3) | « Ce PDF contient peu d'images : il n'y a presque rien à gagner » ou « aucune image dans ce PDF » (`at.cp.light-doc`, `at.cp.noImages`), chaque niveau dit « aucun gain » | la fenêtre reste utilisable : « Telle quelle » ou un niveau, sans effet à craindre ; rien n'est jamais rendu plus lourd |
| Compression choisie, puis l'atelier fermé (lot 3) | le niveau est une marque de la ligne finale : il se garde dans le brouillon, rien ne s'applique en silence | « Compresser » rouvre la fenêtre sur le niveau choisi ; « Telle quelle » le retire |
| « Modifier la page » sans page choisie (lot 4) | « Choisissez d'abord une ou plusieurs pages (un clic sur leur vignette). » (`at.needSel`) ; l'outil est grisé, jamais masqué | un clic sur une vignette, puis l'outil ; ou un double-clic sur la vignette |
| Page qui ne se dessine pas dans la fenêtre « Modifier la page » (moteur indisponible) | « La page n'a pas pu être dessinée ; vos ajouts sont gardés. » (`at.ed.failed`) | « Réessayer » ; les autres pages restent atteignables (précédente, suivante) |
| Page qui n'existe plus quand la fenêtre s'ouvre | « Cette page n'existe plus : rien à modifier. » (`at.ed.noPage`) | « Terminé » |
| Caractère que le PDF ne sait pas écrire dans un texte posé (lot 4) | « Ces caractères ne s'écrivent pas dans un PDF et deviendront « ? » : … » (`at.ed.chars`), dit pendant la frappe | la frappe continue ; le texte est gardé tel quel dans le brouillon, seul le PDF écrit « ? » (mesuré) |
| Texte posé resté vide | rien : il est retiré quand la frappe se termine (jamais un texte tapé : dès le premier caractère il est dans le brouillon) | Annuler / Rétablir |
| Page tournée dans l'atelier (lot 4) | « Cette page est tournée dans l'atelier : elle est montrée droite ici, et tournée avec vos ajouts à l'enregistrement. » (`at.ed.rotated`) | les ajouts suivent la page (mesuré : coordonnées dans la page telle qu'elle s'affiche avant la rotation) |
| Aucun ajout choisi, dans les réglages (lot 4) | « Choisissez un ajout pour régler sa couleur ou sa taille. » (`at.ed.propsNone`) | un clic sur un ajout, ou un outil de tracé : ses réglages se retiennent d'un ajout à l'autre |
| « Modifier le texte » sans page choisie (lot 4d-1) | « Choisissez d'abord une ou plusieurs pages (un clic sur leur vignette). » (`at.needSel`) ; l'outil est grisé, jamais masqué | un clic sur une vignette, puis l'outil (touche T) |
| Page sans texte (un scan, une page vierge) ou dont le texte est rangé d'une façon que l'atelier ne sait pas lire (lot 4d-1) | « Cette page n'a pas de texte à modifier : c'est sans doute une image (un scan) ou une page vierge. » (`at.rt.noText`) ou « Le texte de cette page est rangé dans le PDF d'une façon que l'atelier ne sait pas encore lire. » (`at.rt.mismatch`) | le bouton « Ajouter du texte sur la page » ferme la fenêtre et ouvre « Modifier la page » (les ajouts du lot 4a) |
| Ligne que le PDF ne laisse pas réécrire (texte invisible sous un scan, police dessinée lettre par lettre, écriture verticale, texte écrit deux fois l'un sur l'autre, texte penché) (lot 4d-1) | sa boîte reste sur la page, en pointillés, sans champ ; un clic dit la raison en bas (`at.rt.why.*`) | « Modifier la page » pour poser un texte à côté |
| Centrer ou aligner à droite une ligne écrite en plusieurs morceaux dans le PDF (lot 4d-1) | les deux boutons sont grisés ; un clic dit « Centrer ou aligner à droite demande une ligne écrite d'un seul morceau dans le PDF ; celle-ci en compte plusieurs. » (`at.rt.alignOff`) | « À gauche » (la ligne se réécrit, les morceaux suivants sont décalés) |
| Réécriture d'une ligne avec des lettres que la police du document n'a pas, des caractères hors de la police, ou une ligne qui dépasse de la page (lot 4d-1) | la phrase du bas, en rouge, le dit pendant la frappe (`at.rt.warn.font`, `at.rt.warn.chars`, `at.rt.warn.edge`) ; rien n'est bloqué | corriger le texte, ou garder (police voisine, « ? ») |
| Page qui ne se lit pas dans « Modifier le texte » (moteur indisponible) (lot 4d-1) | « La page n'a pas pu être lue ; vos retouches sont gardées. » (`at.rt.failed`) | « Réessayer » ; les autres pages restent atteignables |
| Retouche d'une ligne devenue périmée (le PDF source a changé, ou une autre retouche touche les mêmes lettres) (lot 4d-1) | la phrase du bas dit « Cette ligne n'est plus celle que vous avez choisie : la retouche n'est pas écrite. » (`at.rt.skip.changed`) ou « Une autre retouche touche la même partie du texte… » (`at.rt.skip.shared`) ; le PDF enregistré garde la ligne d'origine | « Rétablir le texte d'origine », puis retaper |
| Page sans paragraphe repéré dans « Modifier le texte » (lot 4d-2) | « Par paragraphe » est grisé, jamais masqué ; un clic dit « Cette page n'a aucun paragraphe repéré : un texte n'en est un que s'il se coupe tout seul à la fin de chaque ligne. Ses lignes se modifient une à une. » (`at.rt.noPara`) | « Par ligne », déjà pris : chaque ligne se réécrit |
| Lignes d'un paragraphe réécrit en entier, vues « Par ligne » (lot 4d-2) | elles restent sur la page, en pointillés ; un clic dit « Ce paragraphe a été réécrit en entier : ses lignes ne se modifient plus une à une. Passez à « Par paragraphe », ou remettez l'original. » (`at.rt.why.para`) | « Par paragraphe », ou « Remettre l'original » |
| Centrer ou aligner à droite un paragraphe (lot 4d-2) | les deux boutons sont grisés ; la note dit « Aligné à gauche. Maj + Entrée coupe une ligne à la main. » (`at.rt.alignPara`) | « Par ligne » pour centrer une ligne d'un seul morceau |
| Paragraphe réécrit plus long, qui passe sur le texte d'en dessous (lot 4d-2) | la note sous le champ le dit pendant la frappe : « Le paragraphe est plus long qu'avant : ses dernières lignes passent sur le texte qui suit. » (`at.rt.warn.below`) | raccourcir le texte, ou « Remettre l'original » ; rien n'est caché ni coupé |
| Image que le navigateur ne lit pas, trop lourde, trop nombreuse, ou moteur de l'atelier muet, à la pose d'une image (lot 4b-1) | « Cette image ne peut pas être lue. Formats lus : JPEG, PNG, WebP, GIF, BMP et AVIF. » (`at.ed.image.read`) ; trop lourde, trop d'images ou moteur muet : `at.ed.image.size|many|engine` | la phrase est au pied de la fenêtre, rien n'est posé, le geste se relance (mesuré, `labo/run-atelier-picture.mjs`) |
| Page à caviarder, au moment d'enregistrer (lot 4b-2) | « {n} pages caviardées deviennent une image : le dessous du noir est retiré, son texte ne se sélectionne plus. Le PDF d'origine, lui, n'est pas modifié : il garde ce que vous avez caché tant qu'il reste dans ce document. » (`at.save.redacted`) ; l'outil le dit aussi (`at.ed.hint.redact`, `at.ed.rasterNote`) | la note est au-dessus des choix, on enregistre ou on annule ; le PDF d'origine se supprime depuis l'explorateur (mesuré, `labo/run-atelier-redact.mjs`) |
| « Compresser » sur des pages caviardées (lot 4b-2) | les poids sont lus sur les images refaites (« 2 images refaites sur 2 · 47 % de moins ») ; au niveau « Léger » : « 0 image refaite sur 2 · aucun gain » | trois niveaux au choix, le poids se lit avant d'appliquer (mesuré : 242, 242, 129, 62 Ko) |
| Page sans champ de formulaire, à « Remplir le formulaire » (lot 4c) | « Cette page n'a aucun champ de formulaire à remplir. » (`at.fm.none`) | le bouton « Modifier la page » est sous la phrase (mesuré, `labo/run-atelier-form.mjs`) |
| Champ en lecture seule, signature, liste à choix multiples, dans la fenêtre « Remplir le formulaire » (lot 4c) | le champ est grisé (pointillés), un clic dit pourquoi (`at.fm.why.readonly|signature|multiselect`) ; la signature renvoie à « Poser ma signature » de « Modifier la page » | le champ reste comme dans le PDF, on continue à remplir les autres |
| Formulaire rempli, au moment d'enregistrer (lot 4c) | « {n} champs remplis : le formulaire est aplati dans la copie, ses champs ne se remplissent plus. Le PDF d'origine, lui, n'est pas modifié : il reste à remplir. » (`at.save.filled`) | la note est au-dessus des choix, on enregistre ou on annule ; le PDF d'origine garde ses champs à remplir |
| « Placer sur la page » sans rien dessiné, ou « Reprendre » sans signature déjà dessinée dans ce travail (lot 4b-1) | boutons grisés, jamais masqués ; « Dessinez d'abord votre signature dans le cadre. » (`at.sg.empty`) ou « Vous n'avez pas encore dessiné de signature dans ce travail. » (`at.sg.noPrevious`) | dessiner dans le cadre, ou « Poser une image » avec une image de sa signature |
| Signature prise pour une signature électronique (lot 4b-1) | le cadre dit « Ce dessin est une image, pas une signature électronique au sens légal (ni certificat, ni horodatage) » (`at.sg.law`) | « Poser une image » pour qui n'a ni souris ni stylet |
| Brouillon rouvert alors que les octets d'une image ont disparu (lot 4b-1) | « 1 image posée n'a pas pu être reprise. » (`at.resume.lostPics`) ; le reste du travail revient | l'image se repose ; rien n'est perdu en silence (mesuré) |
| Plusieurs fichiers choisis, aucun n'est un PDF que l'atelier lit (lot 3 du choix de plusieurs fichiers) | « Atelier PDF (n) » du menu du choix est grisé, jamais masqué ; le clic dit « Aucun des fichiers choisis n'est un PDF que l'atelier sait lire. » (`at.merged.none`) | choisir au moins un PDF ; le bouton « Atelier PDF » de la barre s'ouvre quand même, avec la même phrase |
| Plusieurs fichiers choisis dont certains ne sont pas des PDF (lot 3 du choix de plusieurs fichiers) | les PDF s'assemblent, la phrase compte les autres (« 2 fichiers choisis ne sont pas des PDF et restent de côté », `at.merged.skipped`) | rien ne s'efface : les fichiers restent dans l'explorateur |
| Un PDF protégé ou abîmé parmi des PDF choisis ensemble (lot 3 du choix de plusieurs fichiers) | aucune fenêtre ne coupe le geste : les autres s'assemblent, la phrase nomme celui qui ne s'est pas lu (« Non lu : X. Ajoutez-le seul à l'atelier pour voir pourquoi. », `at.merged.failed`) | « Ajouter un PDF » le prend seul et dit la raison (mot de passe, fichier abîmé, trop lourd) |

## Dossier « Pièces jointes de Grist » de l'explorateur (08/12) : lecture seule, chaque refus dit où se change la chose

Le dossier lit les cellules « Pièces jointes » du document en direct (rien n'est copié, aucune table créée). Mesuré dans un vrai Grist, à la vraie souris, à 700 × 400, en français clair et en anglais sombre : `labo/run-pj-folder.mjs` (48 contrôles, dont la section 5 : un document à règle d'accès) ; le reste est couvert par `test/pj-folder.test.mjs`.

| État | Ce que la personne lit | Le bouton ou la sortie |
|---|---|---|
| Aucune colonne « Pièces jointes » dans le document | « Aucune colonne « Pièces jointes » dans ce document. Ajoutez-en une dans Grist : ses fichiers apparaîtront ici. » (`pj.none`) | le fil d'Ariane et le volet ramènent à l'explorateur ; la ligne du volet reste là (jamais retirée) ; on ajoute la colonne dans Grist, puis on rouvre le dossier par le volet |
| Colonne sans fichier | « Aucun fichier dans cette colonne. » (`pj.emptyColumn`) | « Retour arrière » ou le fil d'Ariane montent d'un dossier |
| Grist refuse de lire les colonnes du document, ou une table | « Les colonnes « Pièces jointes » du document ne se lisent pas. … » (`pj.failed`) ou « La table « X » ne se lit pas. … » (`pj.tableFailed`), dans une barre | « Réessayer » (`pj.retry`) relit ; les autres tables restent lisibles |
| Comptes pas encore lus | un tiret (« — »), jamais « 0 fichier » | la table se lit à son ouverture ; « Lecture… » pendant ce temps |
| GFS n'a pas l'accès complet au document | la phrase d'accès complet de GFS (`gfs.needsFullAccess`), qui dit quoi régler dans le panneau de droite de Grist | une fois l'accès donné, rouvrir le dossier relit |
| Pièce jointe qu'on ne peut pas nommer (règle d'accès : `_grist_Attachments` vide pour un non-propriétaire) | « Pièce jointe n° N », poids « — » | « Télécharger » la donne tout de même, si Grist l'accorde |
| Téléchargement refusé (règle d'accès, réseau) | « « X » n'a pas pu être téléchargé : » + la raison avec le code du serveur : « Grist refuse cette pièce (code 403) : une règle d'accès la ferme peut-être à votre compte. », « n'a pas répondu (réseau ou pare-feu) »… (`pj.downloadFailed`, `pj.err.*`) ; GFS a déjà refait un refus 403 avec un jeton qui peut écrire (fait 266) | on peut recommencer ; rien n'est écrit dans le document |
| Renommer, déplacer, mettre à la corbeille, couper une pièce ou un dossier de ce volet | « Ce fichier est dans une cellule de Grist : … il se renomme, se déplace et se supprime dans Grist. » (`pj.readOnly`, `pj.folderReadOnly`) | les articles du menu sont grisés, jamais masqués ; F2, Suppr et Ctrl+X disent la même phrase ; un clic sur un article grisé la redit |
| « Ouvrir dans un nouvel onglet » une pièce | « Les pièces jointes de Grist se lisent ici : elles ne s'ouvrent pas dans un onglet à part. » (`otab.why.pj`) | « Télécharger » ou « Atelier PDF » |
| Une pièce ajoutée ou retirée dans Grist pendant que le dossier est ouvert | rien d'ancien ne reste affiché | chaque visite d'un dossier relit la table (mesuré) |
| « Lire » une pièce jointe PDF quand l'app qui lit les PDF n'est pas prête (pas installée, extension éteinte, ne reçoit pas encore le fichier) | la phrase de l'app (`ex.lockedApp`, `ex.lockedExtension`, `files.read.notYet`), « Lire » grisé dans la barre, le menu et le pied | le clic (et le double-clic) ouvre « Apps et extensions » sur la ligne qui débloque ; « Télécharger » reste dans le menu (mesuré, `labo/run-pj-lire.mjs`) |
| Une pièce lue que le serveur refuse ou ne rend pas | « « X » n'a pas pu être ouvert : » + la raison avec le code du serveur (`pj.readFailed`) | l'explorateur reste ouvert, l'app n'est pas touchée ; « Télécharger » du menu réessaie par un autre chemin |
| Une pièce sans nom qui n'est pas un PDF, double-cliquée | « « X » n'est pas un PDF : il est téléchargé sur votre ordinateur. » (`pj.notPdf`) | le fichier part de lui-même, avec l'extension que dit son contenu |
| Recherche sans résultat dans le dossier ouvert (« Aucun fichier de « X » ne correspond. ») | la phrase nomme le dossier (`ex.emptySearchHere`) | « Chercher partout » dans la liste vide, et « Partout » à côté du fil d'Ariane (mesuré, `labo/run-recherche-dossier.mjs`) |
| « Partout » dans les pièces jointes pendant que les autres tables se lisent | « Lecture des pièces jointes de toutes les tables… » (`pj.sweeping`), jamais un « Aucun fichier » trompeur | la liste se complète toute seule ; une table qui ne se lit pas est dite (`pj.sweepFailed`) et « Réessayer » de son dossier la relit |

## « Télécharger en ZIP » de l'explorateur (10/12) : chaque état a son bouton, rien ne se perd

Mesuré dans un vrai Grist, à la vraie souris, à 700 × 400, en français clair et en anglais sombre : `labo/run-zip.mjs` (42 vérifications). Rien ne s'écrit dans le document.

| État | Ce que la personne lit | Le bouton ou la sortie |
|---|---|---|
| Dossier ou choix sans aucun fichier à télécharger | « Il n'y a aucun fichier à télécharger ici. » (`zip.empty`) | l'article reste là, grisé ; le clic dit la phrase |
| Que des documents d'apps ou des raccourcis | « Rien de ceci ne peut entrer dans un ZIP : … Un document d'app s'ouvre dans son app. » (`zip.none`) | l'article grisé ; « Ouvrir » ouvre le document dans son app |
| Une autre tâche en cours | « Un téléchargement en ZIP est déjà en cours : attendez qu'il finisse, ou annulez-le. » (`zip.busy`) | le panneau a « Annuler » |
| Pendant un choix de fichier pour une app | la phrase de ce choix (`ex.choose.newOff`) | choisir ou annuler le choix |
| Lecture en cours | « Préparation du ZIP · k sur n », barre, fichier en cours | « Annuler » : rien ne part (`zip.cancelled`) |
| Un ou plusieurs fichiers que le serveur refuse | « k sur n prêts », le fichier et la raison avec le code du serveur | « Télécharger ce qui est prêt (k) », « Réessayer » (ne relit que les échecs), « Annuler » |
| Aucun fichier ne s'est lu | « Le ZIP n'est pas prêt », la liste des échecs | « Réessayer », « Fermer » |
| Le ZIP lui-même ne se fait pas (mémoire, 4 Gio) | la raison (`zip.err.limit` ou le message) | « Réessayer », « Annuler » ; un lot trop gros se coupe en ZIP de 2 Gio |
| Des documents d'apps ou des raccourcis restés dehors | la phrase de fin les compte (`zip.left.apps`, `zip.left.shortcuts`) | ils s'ouvrent dans leur app |
| Dans « Pièces jointes de Grist » : une table pas encore lue | l'article reste ouvert ; « Lecture de la table « X »… » | la table se lit au départ ; si elle ne se lit pas : « La table « X » ne se lit pas. » + la raison, le même article réessaie |
| Dans « Pièces jointes de Grist » : une colonne lue sans pièce | « Il n'y a aucun fichier à télécharger ici. » (`zip.empty`) | l'article est grisé ; ouvrir la colonne montre le vide |
| Dans « Pièces jointes de Grist » : une pièce que Grist refuse au jeton en lecture seule (règle d'accès) | rien : le jeton qui peut écrire refait la lecture | — ; une pièce refusée pour de bon : le panneau la nomme avec le code du serveur et offre les trois sorties |

