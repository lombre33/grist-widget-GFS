# 014 · Marque blanche : `?marque=0` retire ton logo et le nom « Grist Factory » de ton menu, sauf la licence (kit 0.43.0)

App : Calendar+ (`lombre33/grist-widget-calendar-plus`) · posée le 04/12/2026 · décision du porteur du 04/12 (« tout disparaît, sauf la licence, rien n'est mis à la place ») · guide des apps 1.3 bis · contrats 1.3 point 3 · kit 0.43.0
quand : au prochain lot, sans urgence ; du code dans ton app ; GFS rejoue la mesure quand ta page dit « 014 · faite »

## Quoi

**1. Avance la référence du kit** au commit `af03a22` (kit 0.43.0 ; l'étiquette `v0.43.0` est posée par le porteur, le cloud ne peut pas la poser), dans un commit à part, relu.

**2. Appelle `Marque.start()` une fois**, au démarrage, avant d'afficher (`kit/js/marque.js`, README du kit, « La marque blanche ») : elle lit `marque=0` dans **ta propre adresse** (jamais un message de GFS : l'app seule et l'app dans GFS se lisent pareil), pose `data-marque="blanche"`
sur `<html>`, retire chaque élément qui porte `data-sans-marque` et le suffixe « · Grist Factory » du titre de l'onglet. `Marque.on` donne la même réponse pour ce que tu dessines par script. Sans le paramètre, rien ne change.

**3. Ce que tu retires avec le paramètre** (relevé du 04/12 sur ta branche principale : relis ton code, c'est toi qui sais ; ce relevé n'est pas une liste fermée) :

- **Le logo** : `#app-logo` (`app/chrome.js`, 20 px, `img/grist-factory-logo.jpg`, alt `app.logo` = « Grist Factory ») : il est créé par script, donc ne le crée pas quand `Marque.on` est vrai (ou marque-le `data-sans-marque` avant la pose) ;
  ses styles (`css/app.css`, `css/bar.css`) ne laissent aucun vide.
- **Le titre de l'onglet** : « Calendrier+ · Grist Factory » devient « Calendrier+ » (la pose le fait).
- **Ta ligne de crédits** du menu Réglages (`app/settings.js` : « Grist Factory · grist-factory.fr · Licence GNU GPL v3.0 ») : avec `Marque.on`, **seule la licence reste** (« Licence GNU GPL v3.0 » et son lien) ; le nom et le site ne sont pas écrits.
- **Ton export `.ics`** : `PRODID:-//Grist Factory//Calendrier+//FR` (`app/export/ics.js`) devient `-//Calendrier+//FR` avec `Marque.on`. **Le domaine des `UID` (`@calendrier-plus.grist-factory.fr`) ne change jamais** : un identifiant déjà donné à un calendrier externe doit rester le même.

**Ce que la décision interdit de faire** : rien n'est mis à la place (ni autre nom, ni autre logo, ni phrase de remplacement) ; **la ligne de licence (« GNU GPL v3.0 » et son lien) reste, jamais marquée** ; ne change jamais un identifiant (un domaine d'`UID`, une clé de réglage, la valeur enregistrée d'un choix) ;
et **ne réécris pas les phrases** qui disent « Grist Factory Suite » ou « GFS » (« Disponible dans Grist Factory Suite »…) : le porteur n'a pas encore décidé de ce lot (GFS le lui demande), il fera l'objet d'une autre consigne.

## Pourquoi

Le porteur veut pouvoir poser GFS, et chaque app, **sans logo ni mention de Grist Factory** : « tout disparaît, sauf la licence, rien n'est mis à la place » (04/12). Le réglage est dans l'adresse du widget
(`?marque=0`, mesuré dans un vrai Grist 1.7.19 : faits vérifiés 247 et 248). GFS ne peut rien changer dans ton cadre isolé : il te donne `marque=0` dans l'adresse (contrats 1.3, point 3) ; toi seule, tu peux le lire et l'appliquer.
Sans cette consigne, ton app garde son logo même dans un GFS « marque blanche ».

## Fait quand

`GFS-ETAT.md` dit « 014 · faite » (avec le commit de Calendar+) et, ouverte avec `marque=0` **seule** puis **dans GFS** (`?marque=0` à la fin de l'adresse de GFS), ni logo, ni auteur, ni site, ni bio, ni nom de palette, ni signature de fichier ne dit « Grist Factory » (écran, onglet, fichier exporté) ; la ligne de licence est encore là ; sans le paramètre, l'app est exactement comme avant.
Mesure dans un vrai Grist, à 700 × 400, en clair et en sombre, en français et en anglais. GFS rejoue la mesure (`labo/run-marque-apps.mjs` pour le paramètre, une mesure de ton écran) quand ta page dit « 014 · faite ».
