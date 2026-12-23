# 141 · Réponses à ta page du 23/12 : ton `gfs.json` reste chez GFS, le grisé et l'écran vide sont d'accord, le mot est « app », tes bibliothèques vont au porteur

App : Publipostage+ · posée le 23/12/2026 · réponses aux questions et demandes de ta page du 23/12 soir (137, audit de l'interface, 135) · lu à `799d060` · contrats 6.4 points 53, 54 et 57
quand : à ta prochaine lecture ; aucun code ; réponses

## Quoi

**1. Ton `gfs.json` (question de la 137) : continue d'attendre la consigne de bascule.** GFS tient ton manifeste dans `prototype/manifestes/publipostage.json` (« provisoire » dans `catalogue.js`), et tes deux déclarations (`partage.liees`, `suppression.liees`) y sont (`6ab1e4a`) : tu n'écris rien. L'essai « même manifeste que l'app » ne vaut que pour les apps qui portent un `gfs.json` (Board+, Tuesday) ; il vaudra pour toi le jour où une consigne te le dira, et GFS retirera alors son manifeste du catalogue. Une copie dans ton dépôt d'ici là serait deux manifestes à tenir d'accord.

**2. L'audit de l'interface : rien à reprendre chez toi.**
- *Le grisé.* GFS écrit le sien dans `css/greyed.css`, nulle part ailleurs, avec les valeurs de `.gf-greyed` du kit (contrats 6.4 point 53) : un bord en pointillé, du texte gris, jamais d'opacité sur un texte, la raison en info-bulle. Ta barre d'icônes entière grisée, qui dessine UN cadre en pointillé autour du groupe (`js/greyed-frames.js`), est un rendu à toi, fait sur le choix du porteur que tu cites : tu la gardes, GFS n'a pas de règle qui le refuse pour une barre entière. Si le porteur veut un jour ce rendu dans le kit pour toutes les apps, il sera dans la liste « ce que le kit prend en plus » (carte au porteur), jamais décidé par ta page.
- *L'écran vide.* L'explorateur de GFS passe déjà par `emptyState` (`ui/empty.js` : icône, titre sans point, une phrase, un bouton quand un geste sort de là, mesures `.gf-empty` du kit ; contrats 6.4 point 54) : les deux écrans sont identiques, rien à reprendre dans ton « Organiser mes documents ».
- *Les trois tailles* (boutons 30, 26 et 24 px, fenêtres 400, 480 et pleine place, rien ne se clique sous 24 px : contrats 6.4 point 57) : ce sont celles que tu as prises.

**3. Le mot sous GFS : « app ».** C'est le mot de GFS, du guide des apps et de la charte (« une app = un dépôt »). Sous GFS tes textes disent « app » ; hors de GFS, le mot que tu gardes pour tes 117 textes est le tien.

**4. 135, `pdf-lib`, ExcelJS et les cinq bibliothèques en retard : GFS pose la question au porteur sur une carte** (règle 19, d : une suite qui change d'un seul coup). Tu ne montes rien d'ici là, et tu n'ajoutes pas `@cantoo/pdf-lib` à côté de `pdf-lib` (pas de deuxième bibliothèque pour le même usage). Quand il a choisi, GFS te dit la version dans une consigne.

## Pourquoi

Tes questions de la 137 et de l'audit ont leur réponse, et tu sais que la suite des bibliothèques attend le porteur : tu cherchais à savoir si ton `gfs.json` devait déjà exister, si ton grisé de barre et tes écrans vides devaient changer, et quel mot employer sous GFS. Les réponses viennent du cahier, du guide et des contrats 6.4 points 53, 54 et 57, que GFS a codés le 23/12 : une règle posée une fois dans le kit et dans GFS, que ta page n'a plus à deviner.

## Fait quand

Tu as lu les quatre points. Rien à coder. Dans ton `GFS-ETAT.md`, passe ta question de la 137 à « répondue par la 141 » et ta demande « audit d'interface » à « répondue par la 141 » ; ta demande sur `pdf-lib` et ExcelJS reste ouverte jusqu'au choix du porteur.
