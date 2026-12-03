# 120 · Un fichier neuf existe dès le premier geste : plus aucun texte qui n'existe que dans la page (le choix du porteur du 03/12)

App : Publipostage+ (`lombre33/publipostageGrist`) · posée le 03/12/2026 · décision du porteur du 03/12 (« il faut absolument commencer à sauvegarder au premier caractère tapé », puis « on est cloud : dès que la personne fait une action, on enregistre, toujours, quitte à avoir des fichiers temporaires ») · guide des apps règle 16 · contrats 5.4 point 1
quand : **avant le reste** (le porteur a perdu un texte) ; du code dans ton app ; GFS rejoue la mesure quand ta page dit « 120 · faite »

## Quoi

**1. Ce que GFS a mesuré** (rien à faire chez toi pour cette partie). Le porteur a tapé beaucoup de texte dans un « Nouveau » document, la page a été reconstruite (Grist recharge la page, ou on la quitte et on y revient : le cadre de l'app est détruit avec ce qu'il contient), et le texte a disparu : `Récents` et la corbeille n'avaient rien. GFS l'a rejoué dans un vrai Grist (1.7.19) avec ta vraie app (`3488084`, celle qu'il référence), à la vraie souris : « Nouveau > Document », du texte tapé, quatre secondes d'attente (plus que ton passage de 2,5 s), **aucune ligne n'est écrite dans `Publipostage_Templates`** ; la page rechargée ramène à l'explorateur. La cause est dans ton code : « jamais de création automatique, un modèle tout neuf passe d'abord par un Enregistrer manuel » (`js/main-autosave.js`, commentaire de l'enregistrement automatique, et `if (!id) return` dans `autosaveTick`), et `askBeforeLeaving` (`js/main-leave.js`) n'offre même pas « Enregistrer » à un modèle sans nom, seulement « Abandonner ».

**2. Ce que GFS demande.** Un modèle qui n'est pas encore une ligne de ta table (« Nouveau » de chaque type, « Depuis un modèle », « Importer ») **devient une ligne au premier geste de la personne**, sous un nom provisoire, puis ton enregistrement automatique existant prend le relais :
 - **le premier geste écrit tout de suite** (pas après 2,5 s) : un seul caractère tapé suffit ; pour « Importer » et « Depuis un modèle », qui arrivent avec un contenu, la ligne est écrite dès l'ouverture ;
 - **nom provisoire** : celui du fichier importé, celui du modèle de départ, sinon « Sans titre » (« Untitled »), numéroté quand il est pris (« Sans titre (2) ») ; le kit 0.42.0 donne `provisionalName` et `UNTITLED` ; la personne le change quand elle veut (crayon, « Enregistrer sous… ») ;
 - **« Enregistrer » ne demande plus de nom** à un modèle qui a déjà sa ligne (`askFirstName`, `js/main-save.js`, ne sert plus qu'à un modèle sans ligne, c'est-à-dire plus jamais) ; la phrase rouge « modèle non enregistré » (`status.unsavedTemplateWarning`) n'a plus d'objet ;
 - **un modèle jamais touché ne laisse rien** : « Nouveau » puis rien = aucune ligne ;
 - **quitter** (appel `fermer` de GFS, changer de modèle, « Nouveau ») : tout est écrit avant de répondre ; la question « Enregistrer / Abandonner / Annuler » ne reste que pour une écriture que Grist **refuse**, avec « Réessayer » (jamais « Abandonner » sans que la personne sache que son texte n'est pas écrit) ;
 - **une écriture refusée se réessaie** (1 s, 3 s, 8 s) et le coin d'état dit « non enregistré » tant que c'est vrai.
 Le kit 0.42.0 apporte le moteur de cette règle (`js/autosave.js` : `Autosave`, `guardPage`, `provisionalName`) : tu peux le prendre, ou garder ton moteur (conflits, versions, macro-modèle) à condition que les six points ci-dessus tiennent.

**3. Ce qui ne change pas.** Le réglage « Enregistrement automatique » reste (rien ne se retire sans l'accord du porteur ; GFS lui demande s'il doit disparaître) ; un modèle **neuf** naît pourtant à son premier geste, réglage coupé ou non, parce que sans ligne il n'y a rien à protéger ni à rouvrir. Tes écrans « Créer les tables » restent devant le premier geste. La détection de conflit, la lecture seule et les modèles « macro » (qui s'éditent dans leur fenêtre) gardent leurs règles.

**4. Ce que GFS fait de son côté** (déjà fait, rien à faire chez toi) : dès que ta ligne neuve apparaît, GFS la retient comme le fichier ouvert (liste « Ouverts », souvenir de l'onglet) : la page reconstruite **rouvre ce même modèle, avec ce que tu en avais écrit**, et non l'explorateur. Mesuré avec ta vraie app aujourd'hui (après un « Enregistrer » nommé ; avec ta 120, au premier geste).

## Pourquoi

Un texte tapé ne doit plus jamais exister dans la seule mémoire de la page : la page peut être reconstruite sans prévenir, par Grist, à tout moment (guide, règle 16). Le porteur : « ça ne doit plus jamais, jamais, jamais arriver ».

## Fait quand

`GFS-ETAT.md` donne « 120 · faite » avec le commit. GFS rejoue `labo/run-nouveau-reprise.mjs` avec ta vraie app dans un vrai Grist : (1) **un seul caractère tapé** dans un « Nouveau » → une ligne existe dans la table dans les trois secondes, avec ce caractère ; (2) la page rechargée rouvre CE modèle avec son texte ; (3) pareil pour « Importer » et « Depuis un modèle » ; (4) un « Nouveau » jamais touché ne laisse aucune ligne ; (5) une écriture refusée (Grist en lecture seule pour la personne) : le coin d'état le dit et la question de départ propose « Réessayer ».
