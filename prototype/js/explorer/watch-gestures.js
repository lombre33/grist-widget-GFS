// Suivre un fichier, ne plus le suivre (js/files/watching.js, contrats 11.18 ; demande du porteur le 01/12). Un geste : l'article « Suivre » du menu d'un
// fichier. Comme les raccourcis (js/explorer/shortcut-gestures.js), il s'écrit dans la file des écritures de rangement (`queue`), derrière celles qui sont
// parties, et dépose de quoi se défaire dans la pile d'annulation (Ctrl+Z, Ctrl+Y). Au premier « Suivre », ce que la personne sait du fichier est son état du
// jour : rien du passé n'est annoncé.
//
// opts : { rangement, t, notice(texte), writeBlock() -> texte | null, ready() (la table des notifications existe et s'écrit), comments(file) -> les
//   commentaires
//   du fichier ou null (js/sharing/comments-reader.js), queue(task) -> Promise, undoStack ({ later() }), refresh(opts) -> Promise }

import { TableDeclined } from '../files/rangement.js';
import { watchActions, unwatchActions } from '../files/watching.js';
import { startState } from '../sharing/watch-model.js';

const reasonOf = error => String((error && error.message) || error).slice(0, 120);

export class WatchGestures {
  #o;

  constructor(opts) { this.#o = opts; }

  // Pourquoi on ne suit pas (ou plus) ce fichier, en une phrase, ou null. Cesser de suivre n'a besoin que d'écrire ; suivre demande aussi la table des
  // notifications, où se gardent ce que la cloche annonce.
  whyNot(file) {
    const { t } = this.#o;
    if (file.shortcut) return t('wa.why.shortcut');
    if (file.received) return t('wa.why.received');
    const blocked = this.#o.writeBlock();
    if (blocked) return blocked;
    return file.watched || this.#o.ready() ? null : t('wa.why.noTable');
  }

  // « Suivre » / « Ne plus suivre ». Rend true quand c'est écrit.
  async toggle(file) {
    const { t, notice, comments } = this.#o;
    const why = this.whyNot(file);
    if (why) { notice(why); return false; }
    const name = file.name || t('ex.untitled');
    const on = !file.watched;
    const state = startState(file, comments ? comments(file) : null);
    const follow = ctx => watchActions(ctx, file, state);
    const unfollow = ctx => unwatchActions(ctx, file.key);
    const done = await this.#change({ forward: on ? follow : unfollow, backward: on ? unfollow : follow, name,
      says: on ? { undo: 'undo.watchOn', redo: 'redo.watchOn' } : { undo: 'undo.watchOff', redo: 'redo.watchOff' } });
    if (done) notice(t(on ? 'wa.done' : 'wa.doneOff', { name }));
    return done;
  }

  // Écrit un changement, puis dépose de quoi le défaire (comme `ShortcutGestures`) : `forward` et `backward` rendent les actions d'après la table relue, `says`
  // les deux phrases de l'annulation et du rétablissement ; `phase` : null pour le geste lui-même, 'undo' ou 'redo' quand c'est la pile qui le rejoue.
  #change(change, phase = null) {
    const { t, notice, queue, undoStack, refresh, rangement } = this.#o;
    const deposit = undoStack.later();
    return queue(async () => {
      try {
        if (!(await rangement.writeWatch(change.forward))) {
          if (!rangement.identity) notice(t('wa.noAddress'));
          return phase ? null : false;
        }
      } catch (error) {
        if (error instanceof TableDeclined) { notice(t('ex.filingDeclined')); return phase ? null : false; }
        console.warn('GFS : le suivi n’a pas pu être enregistré', error);
        notice(t('wa.failed', { reason: reasonOf(error) }));
        return phase ? null : false;
      }
      const back = { ...change, forward: change.backward, backward: change.forward };
      deposit({ run: () => this.#change(back, phase === 'undo' ? 'redo' : 'undo') });
      await refresh({ quiet: true });
      return phase ? t(change.says[phase], { name: change.name }) : true;
    });
  }
}
