// Remplir un formulaire PDF dans l'atelier (lot 4c, demande du porteur : « formulaire » parmi les modifications du lot 4). Script classique chargé avant moteur.js
// (`window.GfsForms`), dans le cadre isolé de l'atelier ; il n'a besoin que de pdf-lib et de pdf.js, que `moteur.js` lui passe.
//
// Deux choses :
//   - LIRE les champs d'une page (message `fields`) : pdf.js rend chaque « widget » de la page (champ texte, case à cocher, bouton radio, liste), avec sa boîte dans la page vue
//     (points, origine en haut à gauche), sa valeur, ses choix, ce qui l'empêche de se remplir (lecture seule, signature, choix multiple). Les boutons d'action ne sont pas des champs
//     qu'on remplit : ils ne sont pas rendus.
//   - ÉCRIRE ce que la personne a rempli : une entrée de `page.edits`, { k: 'field', id, name, value } (`name` : le nom complet du champ, avec ses points ; `value` : un texte, ou
//     vrai/faux pour une case). À la fabrication, le PDF d'origine est relu à part, les champs remplis, puis TOUS ses champs sont « aplatis » (leur dessin entre dans la page, ils
//     ne se remplissent plus) : le PDF d'origine n'est jamais modifié, et la copie ne garde aucun champ qui renvoie à une valeur d'avant. pdf-lib 1.17.1 laisse dans /Annots de la page
//     les renvois vers les champs qu'il vient de supprimer : on les retire (sans cela d'autres lecteurs signalent un fichier abîmé).
// `clean` contrôle tout ; rien de ce qui arrive du plan, d'un brouillon ou d'un message n'est pris tel quel.
(function () {
  'use strict';

  var MAX_FIELDS = 500;
  var MAX_NAME = 200;
  var MAX_VALUE = 4000;
  var MAX_CACHE = 6;
  var WIDGET = 20; // pdf.js : AnnotationType.WIDGET

  var num = function (value) { return typeof value === 'number' && isFinite(value); };
  var round = function (value) { return Math.round(value * 100) / 100; };

  // ---------- ce que la personne a rempli ----------

  // Les remplissages d'une liste de modifications d'un côté, le reste de l'autre : { fills (bruts), rest }.
  function split(list) {
    if (!Array.isArray(list)) return { fills: [], rest: list };
    return { fills: list.filter(function (edit) { return edit && edit.k === 'field'; }), rest: list.filter(function (edit) { return !(edit && edit.k === 'field'); }) };
  }

  // Les remplissages contrôlés : [{ name, value }], ou null quand l'un n'est pas valable (la fabrication est refusée : rien n'est écrit de travers).
  function clean(raw) {
    if (!raw || !raw.length) return [];
    if (raw.length > MAX_FIELDS) return null;
    var out = [];
    for (var i = 0; i < raw.length; i++) {
      var one = raw[i];
      var value = one.value;
      if (typeof one.name !== 'string' || one.name.length < 1 || one.name.length > MAX_NAME) return null;
      if (typeof value === 'string') value = value.slice(0, MAX_VALUE);
      else if (typeof value !== 'boolean') return null;
      out.push({ name: one.name, value: value });
    }
    return out;
  }

  // Les caractères que la police d'écriture (Helvetica) sait tracer ; les autres deviennent « ? » (rien ne casse).
  function safe(text, allowed) {
    var made = '';
    Array.from(String(text)).forEach(function (ch) { made += allowed[ch.codePointAt(0)] ? ch : '?'; });
    return made;
  }

  // La taille de lettres fixée dans le champ (0 : « automatique »).
  function sizeOf(field) {
    var da = field.acroField.getDefaultAppearance();
    var hit = typeof da === 'string' ? /(\d+(?:\.\d+)?)\s+Tf/.exec(da) : null;
    return hit ? parseFloat(hit[1]) : 0;
  }

  // Un champ rempli. Une valeur que le champ refuse (un choix qui n'existe pas) le laisse comme il était.
  function put(PDFLib, form, fill, allowed) {
    var field = null;
    try { field = form.getField(fill.name); } catch (error) { return; }
    try {
      if (field.isReadOnly()) return;
      if (field instanceof PDFLib.PDFTextField) {
        var typed = String(fill.value === true ? '' : fill.value || '').replace(/\r\n?/g, '\n');
        var text = field.isMultiline() ? typed.split('\n').map(function (row) { return safe(row, allowed); }).join('\n') : safe(typed.replace(/\n+/g, ' '), allowed);
        var max = field.getMaxLength();
        if (max > 0) text = Array.from(text).slice(0, max).join('');
        // Un champ à plusieurs lignes dont la taille est « automatique » : pdf-lib prend alors des lettres démesurées ; douze points se lisent partout.
        if (field.isMultiline() && !sizeOf(field)) field.setFontSize(12);
        if (text) field.setText(text); else field.setText(undefined);
      } else if (field instanceof PDFLib.PDFCheckBox) {
        if (fill.value === true) field.check(); else field.uncheck();
      } else if (field instanceof PDFLib.PDFRadioGroup) {
        if (fill.value) field.select(String(fill.value)); else field.clear();
      } else if (field instanceof PDFLib.PDFDropdown || field instanceof PDFLib.PDFOptionList) {
        // pdf-lib rend la liste modifiable dès qu'on lui donne un choix qu'elle n'a pas : seul un choix de la liste, ou n'importe quel texte pour une liste déjà modifiable
        var choice = String(fill.value || '');
        var free = field instanceof PDFLib.PDFDropdown && field.isEditable();
        if (choice && (free || field.getOptions().indexOf(choice) >= 0)) field.select(choice); else if (!choice) field.clear();
      }
    } catch (error) { /* la valeur n'est pas valable pour ce champ : il reste comme il était */ }
  }

  // pdf-lib supprime les champs aplatis mais laisse leurs renvois dans /Annots : ceux qui ne mènent plus à rien sont retirés.
  function dropDangling(PDFLib, doc) {
    doc.getPages().forEach(function (page) {
      var annots = page.node.Annots();
      if (!annots) return;
      for (var i = annots.size() - 1; i >= 0; i--) {
        var ref = annots.get(i);
        if (ref instanceof PDFLib.PDFRef && !doc.context.lookup(ref)) annots.remove(i);
      }
    });
  }

  // Le PDF `source` (un PDF ouvert du moteur : { bytes, forms }) relu à part, ses champs remplis puis aplatis ; gardé pour les mêmes remplissages (une mesure fabrique le PDF quatre
  // fois). Rend un document pdf-lib dont `moteur.js` copie les pages.
  async function filledDocument(PDFLib, source, fills) {
    var key = JSON.stringify(fills);
    var cache = source.forms = source.forms || {};
    if (cache[key]) return cache[key];
    var doc = await PDFLib.PDFDocument.load(source.bytes, { updateMetadata: false, throwOnInvalidObject: false });
    var form = doc.getForm();
    var font = await doc.embedFont(PDFLib.StandardFonts.Helvetica);
    var allowed = {};
    font.getCharacterSet().forEach(function (code) { allowed[code] = true; });
    fills.forEach(function (fill) { put(PDFLib, form, fill, allowed); });
    try {
      form.flatten({ updateFieldAppearances: true });
    } catch (error) {
      try { form.updateFieldAppearances(font); } catch (again) { /* les champs gardent leur dessin d'avant */ }
    }
    dropDangling(PDFLib, doc);
    if (Object.keys(cache).length >= MAX_CACHE) Object.keys(cache).slice(0, 2).forEach(function (old) { delete cache[old]; });
    cache[key] = doc;
    return doc;
  }

  // ---------- les champs d'une page ----------

  function kindOf(annotation) {
    var type = annotation.fieldType;
    if (type === 'Tx') return 'text';
    if (type === 'Ch') return 'choice';
    if (type === 'Sig') return 'signature';
    if (type === 'Btn' && annotation.checkBox) return 'check';
    if (type === 'Btn' && annotation.radioButton) return 'radio';
    return '';
  }

  // Pourquoi un champ ne se remplit pas ici ('' : il se remplit).
  function lockOf(kind, annotation) {
    if (annotation.readOnly) return 'readonly';
    if (kind === 'signature') return 'signature';
    if (kind === 'choice' && annotation.multiSelect) return 'multiselect';
    return '';
  }

  function valueOf(kind, annotation) {
    var value = annotation.fieldValue;
    if (kind === 'check') return Boolean(value) && value !== 'Off';
    if (Array.isArray(value)) value = value[0];
    return typeof value === 'string' ? value.slice(0, MAX_VALUE) : '';
  }

  function optionsOf(annotation) {
    return (annotation.options || []).slice(0, 200).map(function (one) { return { value: String(one.displayValue), label: String(one.displayValue) }; });
  }

  // Un champ rendu au côté de la page : { name, kind, x, y, w, h, value, option, options, multi, max, comb, secret, size, lock }.
  function describe(annotation, view) {
    var kind = kindOf(annotation);
    if (!kind || typeof annotation.fieldName !== 'string' || !annotation.fieldName || annotation.fieldName.length > MAX_NAME || annotation.hidden || !annotation.rect) return null;
    var m = view.transform;
    var at = function (x, y) { return [m[0] * x + m[2] * y + m[4], m[1] * x + m[3] * y + m[5]]; };
    var a = at(annotation.rect[0], annotation.rect[1]);
    var b = at(annotation.rect[2], annotation.rect[3]);
    var w = Math.abs(a[0] - b[0]);
    var h = Math.abs(a[1] - b[1]);
    if (!num(w) || !num(h) || w < 1 || h < 1) return null;
    var size = annotation.defaultAppearanceData && num(annotation.defaultAppearanceData.fontSize) ? annotation.defaultAppearanceData.fontSize : 0;
    return { name: annotation.fieldName, kind: kind, x: round(Math.min(a[0], b[0])), y: round(Math.min(a[1], b[1])), w: round(w), h: round(h), value: valueOf(kind, annotation),
      option: kind === 'radio' ? String(annotation.buttonValue === undefined ? '' : annotation.buttonValue).slice(0, MAX_NAME) : '',
      options: kind === 'choice' ? optionsOf(annotation) : [], combo: kind === 'choice' && annotation.combo === true, multi: kind === 'text' && annotation.multiLine === true,
      max: kind === 'text' && num(annotation.maxLen) && annotation.maxLen > 0 ? annotation.maxLen : 0, secret: kind === 'text' && annotation.password === true,
      size: size > 0 && size <= 72 ? round(size) : 0, lock: lockOf(kind, annotation) };
  }

  // Les champs de la page `page` (une page pdf.js) : dans l'ordre où le PDF les donne, sans doublon d'un même bouton.
  async function read(page) {
    var view = page.getViewport({ scale: 1 });
    var found = [];
    (await page.getAnnotations({ intent: 'display' })).forEach(function (annotation) {
      if (annotation.annotationType !== WIDGET || found.length >= MAX_FIELDS) return;
      var one = describe(annotation, view);
      if (one) found.push(one);
    });
    return { w: round(view.width), h: round(view.height), fields: found };
  }

  // Le message `fields` { req, src, page } : les champs de la page `page` (depuis 0) du PDF `src`, ou { failed: true }.
  async function answer(state, message, send) {
    var one = state.sources[message.src];
    var failed = function () { send({ type: 'fields', req: message.req, failed: true }); };
    if (!one || typeof message.page !== 'number' || !Number.isInteger(message.page) || message.page < 0 || message.page >= one.pages) { failed(); return; }
    try {
      var got = await read(await one.doc.getPage(message.page + 1));
      send({ type: 'fields', req: message.req, w: got.w, h: got.h, fields: got.fields });
    } catch (error) {
      failed();
    }
  }

  window.GfsForms = Object.freeze({ split: split, clean: clean, document: filledDocument, read: read, answer: answer, MAX_FIELDS: MAX_FIELDS });
}());
