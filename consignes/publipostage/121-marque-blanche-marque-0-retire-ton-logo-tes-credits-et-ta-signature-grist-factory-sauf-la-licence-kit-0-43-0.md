# 121 · Marque blanche : `?marque=0` retire ton logo, tes Crédits et ta signature « Grist Factory », sauf la licence (kit 0.43.0)

App : Publipostage+ (`lombre33/publipostageGrist`) · posée le 04/12/2026 · décision du porteur du 04/12 (« tout disparaît, sauf la licence, rien n'est mis à la place ») · guide des apps 1.3 bis · contrats 1.3 point 3 · kit 0.43.0
quand : au prochain lot, sans urgence ; du code dans ton app ; GFS rejoue la mesure quand ta page dit « 121 · faite »

## Quoi

**1. Avance la référence du kit** au commit `af03a22` (kit 0.43.0 ; l'étiquette `v0.43.0` est posée par le porteur, le cloud ne peut pas la poser), dans un commit à part, relu.

**2. Appelle `Marque.start()` une fois**, au démarrage, avant d'afficher (`kit/js/marque.js`, README du kit, « La marque blanche ») : elle lit `marque=0` dans **ta propre adresse** (jamais un message de GFS : l'app seule et l'app dans GFS se lisent pareil), pose `data-marque="blanche"`
sur `<html>`, retire chaque élément qui porte `data-sans-marque` et le suffixe « · Grist Factory » du titre de l'onglet. `Marque.on` donne la même réponse pour ce que tu dessines par script. Sans le paramètre, rien ne change.

**3. Ce que tu retires avec le paramètre** (relevé du 04/12 sur ta branche principale : relis ton code, c'est toi qui sais ; ce relevé n'est pas une liste fermée) :

- **Le logo** : `#v2-brand-logo` (`index.html`, 20 px, `img/grist-factory-logo.jpg`) → `data-sans-marque`.
- **L'icône d'onglet** : le `<link rel="icon">` de `index.html`, de `nouveautes.html` et de `extensions/diapositives/present.html` (même image) → `data-sans-marque`. **Ces deux dernières sont des pages à part** : si ton app les ouvre,
  elle leur passe `marque=0` dans l'adresse et chacune appelle `Marque.start()` ; sinon, dis-le dans ton `GFS-ETAT.md` (la fenêtre du diaporama garderait son icône).
- **Le titre de l'onglet** : « Publipostage+ · Grist Factory » devient « Publipostage+ » (la pose le fait ; vérifie celui de `nouveautes.html`).
- **Les Crédits** (Réglages › Crédits, `index.html`) : les lignes « Auteur », « Site » et « Bio » (`settings-credits-author`, `…-website`, `…-bio`) → `data-sans-marque`. **La ligne de licence reste** ; le titre de la section et la version aussi.
- **Le nom de la palette** : « Grist Factory » (`settings.palette.factory`, valeur `factory`) devient « Par défaut » / « Default » avec `Marque.on` ; la valeur enregistrée (`factory`, clé `pp_palette`) ne change pas ; sa phrase d'introduction
  (`settings.palette.intro` : « « Grist Factory » garde nos couleurs… ») se dit sans le nom.
- **Les fichiers exportés ne sont plus signés « Grist Factory »** : l'auteur du `.xlsx` (`js/xlsx-export.js`, `workbook.creator`), le générateur des `.ods`, `.odp` et `.odt` (`GENERATOR` de `ods-export.js`, `odp-export.js`, `odt-export.js`), l'auteur et le dernier
  modificateur du `.pptx` (`dc:creator`, `cp:lastModifiedBy` de `js/pptx-export.js`) : champ vide avec `Marque.on` (pas ton nom d'app à la place si tu n'en signais pas d'autre). Vérifie aussi le `.docx` et les PDF (métadonnées).

**Ce que la décision interdit de faire** : rien n'est mis à la place (ni autre nom, ni autre logo, ni phrase de remplacement) ; **la ligne de licence (« GNU GPL v3.0 » et son lien) reste, jamais marquée** ; ne change jamais un identifiant (un domaine d'`UID`, une clé de réglage, la valeur enregistrée d'un choix) ;
et **ne réécris pas les phrases** qui disent « Grist Factory Suite » ou « GFS » (« Disponible dans Grist Factory Suite »…) : le porteur n'a pas encore décidé de ce lot (GFS le lui demande), il fera l'objet d'une autre consigne.

## Pourquoi

Le porteur veut pouvoir poser GFS, et chaque app, **sans logo ni mention de Grist Factory** : « tout disparaît, sauf la licence, rien n'est mis à la place » (04/12). Le réglage est dans l'adresse du widget
(`?marque=0`, mesuré dans un vrai Grist 1.7.19 : faits vérifiés 247 et 248). GFS ne peut rien changer dans ton cadre isolé : il te donne `marque=0` dans l'adresse (contrats 1.3, point 3) ; toi seule, tu peux le lire et l'appliquer.
Sans cette consigne, ton app garde son logo même dans un GFS « marque blanche ».

## Fait quand

`GFS-ETAT.md` dit « 121 · faite » (avec le commit de Publipostage+) et, ouverte avec `marque=0` **seule** puis **dans GFS** (`?marque=0` à la fin de l'adresse de GFS), ni logo, ni auteur, ni site, ni bio, ni nom de palette, ni signature de fichier ne dit « Grist Factory » (écran, onglet, fichier exporté) ; la ligne de licence est encore là ; sans le paramètre, l'app est exactement comme avant.
Mesure dans un vrai Grist, à 700 × 400, en clair et en sombre, en français et en anglais. GFS rejoue la mesure (`labo/run-marque-apps.mjs` pour le paramètre, une mesure de ton écran) quand ta page dit « 121 · faite ».
