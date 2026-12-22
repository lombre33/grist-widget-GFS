// « Tout transférer à… », « Retirer tous ses accès… » et « Dernières reprises » sous Firefox (22/12 ; contrats 11.7, point 13.s ; règle du 03/11 : toute nouvelle interface ajoute ses mesures à
// test/interfaces-firefox.test.mjs). Les vraies fenêtres (js/sharing/transfer-window.js, transfer-list-window.js, people-transfer-row.js) et le vrai contrôleur (js/sharing/transfer-control.js) sur un petit
// moteur de tables (test/fake-doc.mjs ; la page : `window.__reprise(role)` de test/pages/explorateur.js). À 700 × 400, à la vraie souris : la rangée de trois boutons au bas de l'onglet (grisés pour un
// administrateur d'espace, avec leur raison dans le pied), l'aperçu (titre et pied en place, rien qui sorte, le clavier sur « Annuler »), les cases qui redessinent l'aperçu et le nombre de lignes du bouton
// « Écrire », une seule écriture, le compte rendu relu, « Revenir en arrière », la liste des reprises avec « Annuler cette reprise » et sa question, « Retirer tous ses accès… ».
import { createI18n } from '../js/i18n/i18n.js';
import { Run } from './corbeille-firefox.mjs';

// Ce que la page montre : la fenêtre « Personnes » dessous, la fenêtre à étapes dessus, la question du widget, et ce que le contrôleur a écrit.
function repriseState() {
  const text = node => (node ? node.textContent.replace(/\s+/g, ' ').trim() : '');
  const out = { mg: null, win: null, ask: null, acts: window.__repriseActs || [], tables: null };
  const mg = document.querySelector('.mod.mg');
  if (mg) out.mg = { keys: [...mg.querySelectorAll('[data-fk]')].map(node => node.dataset.fk), greyed: [...mg.querySelectorAll('[aria-disabled="true"]')].map(node => node.dataset.fk), foot: text(mg.querySelector('.mod-foot')),
    body: text(mg.querySelector('.sh-body')) };
  const so = document.querySelector('.mod.so');
  if (so) {
    const box = so.getBoundingClientRect();
    const head = so.querySelector('.mod-head').getBoundingClientRect();
    const foot = so.querySelector('.mod-foot').getBoundingClientRect();
    const body = so.querySelector('.sh-body');
    const outside = node => { const at = node.getBoundingClientRect(); return at.width > 0 && (at.right > box.right + 1 || at.left < box.left - 1); };
    const active = document.activeElement;
    out.win = { title: text(so.querySelector('.mod-head h2')), sub: text(so.querySelector('.mod-count')), foot: text(so.querySelector('.mod-foot .mod-note')), body: text(body),
      keys: [...so.querySelectorAll('[data-fk]')].map(node => node.dataset.fk), greyed: [...so.querySelectorAll('[aria-disabled="true"]')].map(node => node.dataset.fk), focus: active && active.dataset ? active.dataset.fk || null : null,
      inside: so.contains(active), inPage: box.left >= 0 && box.top >= 0 && box.right <= window.innerWidth + 1 && box.bottom <= window.innerHeight + 1,
      sticky: head.bottom <= foot.top + 1 && foot.bottom <= box.bottom + 1 && head.top >= box.top - 1, footDown: Math.abs(foot.bottom - box.bottom) <= 2,
      outside: [...so.querySelectorAll('.sh-body *, .mod-foot *, .mod-head *')].filter(outside).map(node => node.className || node.tagName).slice(0, 5), scrolls: body.scrollHeight > body.clientHeight + 1,
      write: text(so.querySelector('[data-fk="transfer-write"]')), files: (so.querySelector('[data-fk="transfer-files"]') || {}).checked, given: [...so.querySelectorAll('input[name="transfer-given"]')].find(node => node.checked) ?
        [...so.querySelectorAll('input[name="transfer-given"]')].find(node => node.checked).value : null,
      lines: [...so.querySelectorAll('.tr-line, .tr-list li, .tr-note, .rr')].map(text) };
  }
  const yes = document.querySelector('[data-fk="ask-yes"]');
  if (yes) { const dlg = yes.closest('.mod'); const at = dlg.getBoundingClientRect(); out.ask = { text: text(dlg), inPage: at.left >= 0 && at.top >= 0 && at.right <= window.innerWidth + 1 && at.bottom <= window.innerHeight + 1,
    focus: document.activeElement && document.activeElement.dataset ? document.activeElement.dataset.fk || null : null }; }
  const doc = window.__repriseDoc;
  if (doc) out.tables = { writes: doc.writes.length, shares: doc.tables.GFS_Shares.PersonL.slice(), author: doc.tables.GFS_Files.GFS_Author.slice(), filing: doc.tables.GFS_Filing.User.slice(), groups: doc.tables.GFS_Groups.People.slice() };
  return out;
}

const centerOfKey = key => { const node = document.querySelector(`[data-fk="${key}"]`); if (!node) return null; node.scrollIntoView({ block: 'center', inline: 'nearest' }); const box = node.getBoundingClientRect(); return [box.left + box.width / 2, box.top + box.height / 2]; };
const TO = 'lea.moreau@exemple.fr';
const FROM = 'camille.laurent.de.la.direction.generale@exemple.fr';

export async function repriseProblems(page, language, tag) {
  const found = [];
  const t = createI18n(language).t;
  const run = new Run(page, tag, found, 'reprise');
  const kind = 'reprise';
  const seen = async (what, test) => {
    let now = await page.run(repriseState);
    for (let i = 0; i < 50 && !test(now); i += 1) { await new Promise(resolve => setTimeout(resolve, 75)); now = await page.run(repriseState); }
    if (!test(now)) run.note(kind, `${what} (état : ${JSON.stringify({ ...now, mg: now.mg && { ...now.mg, body: undefined, keys: undefined }, win: now.win && { ...now.win, body: String(now.win.body).slice(0, 160), keys: undefined, lines: undefined } }).slice(0, 900)})`);
    return now;
  };
  const press = async key => {
    const at = await page.run(centerOfKey, key);
    if (!at) { run.note('bouton introuvable', `« ${key} » n'est pas dans la page`); return false; }
    await page.click(...at);
    return true;
  };
  const fits = (what, now) => {
    const win = now.win;
    if (!win) return;
    if (!win.inPage) run.note(kind, `${what} : la fenêtre devait tenir dans la page`);
    if (!win.sticky || !win.footDown) run.note(kind, `${what} : le titre et le pied devaient rester en place`);
    if (win.outside.length) run.note(kind, `${what} : rien ne devait sortir de la fenêtre (sort : ${win.outside.join(', ')})`);
  };
  const open = async role => {
    await run.reset();
    await page.run(name => { window.__reprise(name); }, role);
    await seen('la fenêtre « Personnes » devait s\'ouvrir', s => s.mg && s.mg.keys.includes('people-choose'));
    if (!(await press('people-choose'))) return false;
    const read = await seen('la personne devait se lire, avec la rangée de gestes en bas', s => s.mg && s.mg.keys.includes('people-transfer') && s.mg.keys.includes('people-reprises'));
    return Boolean(read.mg && read.mg.keys.includes('people-transfer'));
  };
  const closeAll = async () => {
    for (let i = 0; i < 3; i += 1) { await page.press('Escape'); await new Promise(resolve => setTimeout(resolve, 150)); }
  };

  // 1. Propriétaire : les trois gestes sont libres sauf « Dernières reprises (0) » ; l'aperçu, les cases, une seule écriture, le compte rendu, le retour en arrière.
  try {
    if (await open('owner')) {
      const row = await page.run(repriseState);
      if (row.mg.greyed.join('|') !== 'people-reprises' && !row.mg.greyed.includes('people-group-Référents RH-remove')) run.note(kind, `un propriétaire n'a de grisé ici que « Dernières reprises » (grisé : ${row.mg.greyed.join(', ')})`);
      if (!row.mg.greyed.includes('people-reprises')) run.note(kind, '« Dernières reprises » devait être grisé tant qu\'aucune reprise n\'est gardée');
      if (row.mg.greyed.includes('people-transfer') || row.mg.greyed.includes('people-retire-all')) run.note(kind, 'un propriétaire peut transférer et retirer : les deux boutons ne devaient pas être grisés');
      await press('people-reprises');
      await seen('« Dernières reprises » grisé devait dire pourquoi dans le pied', s => s.mg && s.mg.foot.includes(t('people.why.noReprise')));
      if (!(await press('people-transfer'))) throw new Error('pas de bouton');
      const preview = await seen('l\'aperçu devait s\'ouvrir (le choix de l\'autre personne, puis la fenêtre)', s => s.win && s.win.keys.includes('transfer-write') && s.win.keys.includes('transfer-files'));
      fits('l\'aperçu', preview);
      const win = preview.win;
      if (!win) throw new Error('pas d\'aperçu');
      if (win.title !== t('transfer.title')) run.note(kind, `le titre devait être « ${t('transfer.title')} » (il est « ${win.title} »)`);
      if (!win.sub.includes(TO)) run.note(kind, `le sous-titre devait dire l'autre adresse (il dit « ${win.sub} »)`);
      if (win.focus !== 'so-cancel') run.note(kind, `le clavier devait être sur « Annuler » (il est sur « ${win.focus} »)`);
      if (!win.files) run.note(kind, 'la case « fichiers » devait être cochée au départ');
      if (win.given !== 'keep') run.note(kind, '« Les laisser » devait être choisi au départ pour ce que la personne a donné');
      if (!win.keys.includes('transfer-access')) run.note(kind, 'l\'avis « GFS ne peut pas vérifier l\'accès à Grist » devait se lire');
      if (!win.keys.includes('transfer-elsewhere')) run.note(kind, 'la liste « ne change pas, à faire ailleurs » devait se lire');
      if (!win.body.includes('Référents RH')) run.note(kind, 'le groupe lu d\'une table devait se lire dans « à faire ailleurs »');
      const n0 = Number((win.write.match(/\d+/) || [0])[0]);
      if (!n0) run.note(kind, `« Écrire » devait dire le nombre de lignes (il dit « ${win.write} »)`);
      // La case « fichiers » décochée redessine l'aperçu : moins de lignes, la phrase « Ses fichiers restent à … ».
      await press('transfer-files');
      const off = await seen('décocher « fichiers » devait redessiner l\'aperçu avec moins de lignes', s => s.win && s.win.files === false && Number((s.win.write.match(/\d+/) || [0])[0]) < n0);
      if (off.win && !off.win.body.includes(t('transfer.files.off', { from: FROM }))) run.note(kind, 'la phrase « ses fichiers restent à… » devait se lire');
      fits('l\'aperçu sans fichiers', off);
      if (off.win && off.win.focus !== 'transfer-files') run.note(kind, `le clavier devait rester sur la case touchée (il est sur « ${off.win.focus} »)`);
      await press('transfer-files');
      await seen('recocher devait rendre les lignes', s => s.win && s.win.files === true && Number((s.win.write.match(/\d+/) || [0])[0]) === n0);
      // « Les retirer » : ce qu'elle a donné part aussi (une ligne de plus dans l'aperçu), et l'avertissement des lignes qui ne vaudraient plus disparaît.
      await press('transfer-given-remove');
      await seen('« Les retirer » devait ajouter des lignes à écrire', s => s.win && s.win.given === 'remove' && Number((s.win.write.match(/\d+/) || [0])[0]) > n0);
      await press('transfer-given-keep');
      await seen('« Les laisser » devait revenir au nombre d\'avant', s => s.win && s.win.given === 'keep' && Number((s.win.write.match(/\d+/) || [0])[0]) === n0);
      // « Annuler » ne ferme que cette fenêtre et n'écrit rien.
      await press('so-cancel');
      const cancelled = await seen('« Annuler » devait fermer l\'aperçu sans rien écrire', s => s.win === null && s.mg);
      if (cancelled.tables && cancelled.tables.writes !== 0) run.note(kind, '« Annuler » ne devait rien écrire');
      // Le geste entier : l'aperçu, « Écrire », une seule écriture, le compte rendu.
      await press('people-transfer');
      await seen('l\'aperçu devait se rouvrir', s => s.win && s.win.keys.includes('transfer-write'));
      await press('transfer-write');
      const done = await seen('« Écrire » devait montrer le compte rendu', s => s.win && s.win.keys.includes('transfer-done'));
      fits('le compte rendu', done);
      if (done.tables && done.tables.writes !== 1) run.note(kind, `une seule écriture devait partir (parties : ${done.tables.writes})`);
      // Seule l'exception « Aucun accès » reste à son adresse (elle n'est pas un accès : elle se liste « à faire ailleurs ») ; ses fichiers sont à l'autre.
      if (done.tables && (done.tables.shares.filter(who => who === FROM).length !== 1 || done.tables.author.includes(FROM))) run.note(kind, 'seule l\'exception « Aucun accès » devait rester au nom de la personne (partages, fichiers)');
      if (done.win && !done.win.body.includes(t('transfer.done.title'))) run.note(kind, 'le compte rendu devait dire « Reprise écrite »');
      if (done.win && !done.win.keys.includes('transfer-stats-' + FROM)) run.note(kind, 'le compte rendu devait dire avant → après de chaque personne, relus dans Grist');
      if (done.win && !done.win.keys.includes('transfer-undo')) run.note(kind, '« Revenir en arrière » devait être là');
      if (done.win && done.win.focus !== 'transfer-close') run.note(kind, `le clavier devait être sur « Fermer » (il est sur « ${done.win.focus} »)`);
      // « Revenir en arrière » : tout revient, la fenêtre le dit.
      await press('transfer-undo');
      const undone = await seen('« Revenir en arrière » devait remettre les lignes et le dire', s => s.win && s.win.keys.includes('transfer-undone'));
      fits('le retour en arrière', undone);
      if (undone.tables && (!undone.tables.shares.includes(FROM) || !undone.tables.author.includes(FROM))) run.note(kind, 'le retour devait rendre ses partages et ses fichiers à la personne');
      await press('transfer-close');
      const back = await seen('« Fermer » devait refermer la fenêtre et relire la personne', s => s.win === null && s.mg && s.mg.keys.includes('people-reprises'));
      if (back.mg && !back.mg.greyed.includes('people-reprises')) run.note(kind, 'la reprise annulée ne devait plus compter : « Dernières reprises » grisé');
      // Une reprise gardée : la liste, « Annuler cette reprise » et sa question.
      await press('people-transfer');
      await seen('l\'aperçu devait se rouvrir', s => s.win && s.win.keys.includes('transfer-write'));
      await press('transfer-write');
      await seen('le compte rendu devait revenir', s => s.win && s.win.keys.includes('transfer-done'));
      await press('transfer-close');
      const kept = await seen('une reprise gardée devait libérer « Dernières reprises (1) »', s => s.win === null && s.mg && s.mg.keys.includes('people-reprises') && !s.mg.greyed.includes('people-reprises'));
      if (kept.mg && !kept.mg.body.includes(t('people.btn.reprises', { n: 1 }))) run.note(kind, `le bouton devait dire « ${t('people.btn.reprises', { n: 1 })} »`);
      await press('people-reprises');
      const list = await seen('la liste des reprises devait s\'ouvrir avec une ligne', s => s.win && s.win.keys.includes('reprise-undo-0'));
      fits('la liste des reprises', list);
      if (list.win && !list.win.body.includes(TO)) run.note(kind, 'la ligne devait dire vers qui');
      await press('reprise-undo-0');
      const asked = await seen('« Annuler cette reprise » devait poser sa question', s => s.ask && s.ask.text.includes(t('transfer.undo.title')));
      if (asked.ask && !asked.ask.inPage) run.note(kind, 'la question devait tenir dans la page');
      await press('ask-yes');
      await seen('« Oui » devait défaire la reprise et vider la liste', s => s.ask === null && s.win && s.win.keys.includes('transfer-list-empty'));
      await press('transfer-list-close');
      await seen('« Fermer » devait revenir à la fenêtre « Personnes »', s => s.win === null && s.mg);
      // « Retirer tous ses accès » : sans choix d'autre personne, l'aperçu dit le retrait et l'écriture se fait en une fois.
      const before = (await page.run(repriseState)).acts.filter(act => act[0] === 'pick').length;
      await press('people-retire-all');
      const retire = await seen('« Retirer tous ses accès… » devait ouvrir son aperçu sans demander d\'autre personne', s => s.win && s.win.keys.includes('transfer-write'));
      fits('l\'aperçu du retrait', retire);
      if (retire.win && retire.win.title !== t('transfer.title.remove')) run.note(kind, `le titre devait être « ${t('transfer.title.remove')} »`);
      if (retire.win && retire.win.keys.includes('transfer-files')) run.note(kind, 'un retrait ne propose pas de fichiers à passer');
      if (retire.acts.filter(act => act[0] === 'pick').length !== before) run.note(kind, 'un retrait ne demande pas d\'autre personne');
      await press('transfer-write');
      const removed = await seen('le retrait devait s\'écrire et se dire', s => s.win && s.win.keys.includes('transfer-done'));
      if (removed.tables && removed.tables.shares.filter(who => who === FROM).length !== 1) run.note(kind, 'après le retrait, seule l\'exception « Aucun accès » devait rester au nom de la personne');
      await press('transfer-close');
      await seen('« Fermer » devait refermer', s => s.win === null);
    }
  } catch (error) {
    run.note('exception', `propriétaire : ${String(error.message || error).slice(0, 300)}`);
  } finally {
    await closeAll();
  }

  // 2. Un administrateur d'espace : les trois boutons sont grisés, un clic dit pourquoi, rien ne s'ouvre.
  try {
    if (await open('space')) {
      const row = await page.run(repriseState);
      for (const key of ['people-transfer', 'people-retire-all', 'people-reprises']) {
        if (!row.mg.keys.includes(key)) run.note(kind, `un administrateur d'espace devait voir « ${key} » (grisé, jamais caché)`);
        else if (!row.mg.greyed.includes(key)) run.note(kind, `« ${key} » devait être grisé pour un administrateur d'espace`);
      }
      await press('people-transfer');
      const said = await seen('le bouton grisé devait dire pourquoi dans le pied', s => s.mg && s.mg.foot.includes(t('people.why.transferOwners')));
      if (said.win) run.note(kind, 'un bouton grisé ne devait ouvrir aucune fenêtre');
    }
  } catch (error) {
    run.note('exception', `administrateur d'espace : ${String(error.message || error).slice(0, 300)}`);
  } finally {
    await closeAll();
  }
  return found;
}
