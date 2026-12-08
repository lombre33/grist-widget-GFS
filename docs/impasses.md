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

## À régler dans les apps (lu dans leur code le 04/12 ; une consigne posée à chacune)

Chaque app tient sa propre liste « Impasses » dans son `GFS-ETAT.md` (état, bouton et appel du kit, « exception » ou « geste manquant au kit »). Ici, le début relevé par GFS, en quatre familles.

| Famille | Cas relevés | Qui | Consigne |
|---|---|---|---|
| **Le kit sait déjà le faire** : un bouton à poser | carte « Personne » sans annuaire (`createDirectory`) et « Réessayer » ; lecture de PDF non activée (`install('lecture-pdf')`) ; tuile « nuage de mots » (`requestInstall`) ; tag d'une personne sans adresse (`choosePerson` de nouveau) ; modèle refusé sans table (dire quoi faire) | Calendrier+, Publipostage+, Grist-BI | Calendrier+ 019, Publipostage+ 124, Grist-BI 039 |
| **Renvoi vers GFS sans geste au kit** : Réglages, fenêtre Thème, montrer un fichier dans l'explorateur, « Nouveau » d'une autre app | langue et couleurs (Publipostage+), « Déplace-le depuis la liste » (Publipostage+), `choosePerson` qui échoue en silence | Publipostage+ | 124 : « geste manquant au kit », à demander dans « Demandes à GFS » |
| **Phrases qui disent quoi faire dans Grist** (une page, une table, une colonne, une formule) | une vingtaine de phrases comptées à la lecture : « Ajoutez des lignes dans Grist pour le voir rempli », « Cliquez une ligne dans Grist, puis créez le courriel », ajouter une vue, déplacer le widget… | les cinq apps (surtout Form+) | **exception voulue (porteur, 04/12) : la phrase explique pourquoi l'élément est vide, sans bouton ni lien vers Grist** |
| **Exceptions voulues** | niveau d'accès du widget ; « n'est disponible que dans {nom.gfs} » hors de GFS | toutes | dit où cliquer, avec les mots du panneau de Grist |

Les phrases « faites-le dans Grist » restent des phrases, **sans bouton « Ouvrir dans Grist »** (décidé par le porteur le 04/12 : elles expliquent pourquoi un élément est vide, la table est à côté du widget, un lien n'apporterait rien). **Mesuré le 04/12 (fait vérifié 263, rien codé)**, au cas où un vrai besoin apparaîtrait : GFS peut ouvrir, dans un nouvel onglet et avec la session de la personne, le document, une page, les données brutes, la table brute d'une table (`#a1.s<section>`) ou un widget ; une app peut le lui demander par un clic dans son propre cadre. Le bouton ne ferait pas le geste lui-même (déplacer, renommer, ajouter une colonne restent à la personne, dans Grist). Les consignes 019, 034, 039, 044 et 124 disent encore « liste-les sous geste manquant au kit » : sans danger (l'app ne code rien), et la phrase juste (guide 1.1 règle 17 point h, contrats 1.6 point 5) est reprise dans la prochaine consigne de chaque app.

## Atelier PDF (08/12, lot 1) : chaque état bloquant a son bouton

Les deux premiers états sont mesurés dans un vrai Grist, à la vraie souris, à 700 × 400 (clair et sombre, français et anglais : `labo/run-atelier.mjs`) ; les autres sont couverts par `test/atelier-save.test.mjs` et `test/atelier-modules.test.mjs`.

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
