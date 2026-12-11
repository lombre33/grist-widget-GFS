// Ce que le contrôleur fait des liens entre espaces (contrats 11.7, point 13.o) : l'assistant « Lier dans un espace… » (l'espace, le nom ou le dossier du lien,
// le droit des groupes de cet espace : trois fenêtres du widget, sans rien de nouveau à dessiner), et « Retirer le lien » avec sa question. Seul un
// propriétaire écrit placements et partages : la phrase le dit aux autres. Le calcul est dans js/sharing/space-links.js ; GFS ne fait qu'écrire les lignes, et
// c'est Grist qui décide ensuite qui lit et qui écrit.

import { rowsOf } from '../rights/rights.js';
import { writeActions } from '../rights/rights-actions.js';
import { askName } from '../explorer/filing-window.js';
import { ask } from '../ui/ask-window.js';
import { pickFrom } from '../ui/pick-window.js';
import { redirect } from '../ui/redirect.js';
import { PLACE_TABLE, SHARES_TABLE, SPACES_TABLE, spacesOf } from './sharing-model.js';
import { LINK_RIGHTS, groupsOfSpace, inSpace, linkAt, planLink, planLinkRemove } from './space-links.js';

const lastPart = path => String(path || '').split('/').filter(Boolean).pop() || '';

export class LinkControl {
  #o;

  // opts : { port, reader, t, container, inertTargets(), fullAccess(), writeBlock(), spaces() → ce que disent les espaces (js/sharing/spaces-filing.js) ou
  //   null,
  //   files() → les fichiers montrés, notice(texte), refresh() → relire les fichiers de l'explorateur, pick, askName, ask (pour les essais),
  //   manage (js/sharing/manage-control.js : `activate(onglet)`, `open(onglet)`, ce que « Activer le partage… » et « Créer un espace… » appellent),
  //   authorless? (js/sharing/authorless-control.js : `offer(chemin, nom)`) }
  constructor(opts) { this.#o = opts; }

  // Ce qui empêche de lier depuis ici : 'access' (pas l'accès complet), 'off' (le partage n'est pas activé : pas de table d'espaces), 'space' (aucun espace),
  // ou null.
  #cause() {
    if (!this.#o.fullAccess()) return 'access';
    const info = this.#o.spaces ? this.#o.spaces() : null;
    if (!info) return 'off';
    return info.spaces.length ? null : 'space';
  }

  // Pourquoi on ne lie rien depuis ici (une phrase), ou null : pas l'accès complet, le partage n'est pas activé (pas de table d'espaces), aucun espace.
  whyNot() {
    const { t } = this.#o;
    const cause = this.#cause();
    return cause ? t({ access: 'share.noAccess', off: 'slink.why.off', space: 'slink.why.noSpace' }[cause]) : null;
  }

  // Jamais une impasse : le partage pas activé propose « Activer le partage… » (la même question que « Partager… », le widget se recharge et « Gérer les
  // partages » se rouvre sur les espaces) ; aucun espace propose « Créer un espace… » (« Gérer les partages » sur les espaces), puis l'assistant reprend là où
  // il était. Le niveau d'accès du widget ne se change que dans Grist : une phrase, comme avant. Rend vrai quand le lien s'est écrit.
  async #offer(source, cause) {
    const { t, notice, manage } = this.#o;
    if (cause === 'access' || !manage) { notice(this.whyNot()); return false; }
    const off = cause === 'off';
    const owner = (await this.#o.reader.owner()) === true;
    const made = await redirect({ ask: this.#o.ask || (opts => ask({ container: this.#o.container, inertTargets: this.#o.inertTargets, ...opts })), t,
      title: t(off ? 'imp.share.title' : 'imp.space.title'), message: t(off ? 'slink.why.off' : 'slink.why.noSpace'),
      label: t(off ? 'imp.share.activate' : 'imp.space.create'), blocked: owner ? '' : t('slink.why.owner'),
      go: async () => {
        if (off) { const why = await manage.activate('spaces'); if (why) notice(why); return; }
        await manage.open('spaces');
        if (this.#o.refresh) await Promise.resolve(this.#o.refresh()).catch(() => {});
      } });
    return made && !off && !this.#cause() ? this.open(source) : false;
  }

  // Le lien que montre ce dossier de l'explorateur (le dossier du lien lui-même), ou null.
  linkAt(path) { return linkAt(this.#o.spaces ? this.#o.spaces() : null, path); }

  // Ce chemin est-il déjà pris dans l'espace (`where` : l'espace tel que le lisent les espaces partagés) : un dossier, un lien, ou un fichier rangé dedans ?
  #taken(where, path) {
    const full = `${where.path}/${path}`;
    const inside = folder => folder === full || String(folder).startsWith(`${full}/`);
    return this.#o.spaces().folders.some(inside) || (this.#o.files ? this.#o.files() : []).some(file => inside(file.folder));
  }

  // Écrit, puis fait relire les fichiers de l'explorateur : le lien (ou son retrait) se voit tout de suite.
  async #write(actions) {
    const done = await writeActions(this.#o, actions);
    if (done.ok && this.#o.refresh) await Promise.resolve(this.#o.refresh()).catch(error => console.warn('GFS : la relecture après un lien a échoué', error));
    return done;
  }

  async #read() {
    const read = async table => { try { return rowsOf(await this.#o.port.doc.fetchTable(table)); } catch (error) { return []; } };
    const [spaceRows, shareRows, placeRows] = await Promise.all([read(SPACES_TABLE), read(SHARES_TABLE), read(PLACE_TABLE)]);
    return { spaces: spacesOf(spaceRows, shareRows), shareRows, placeRows };
  }

  // L'assistant : `source` { target (la clé du fichier ou `dossier:<clé>/<chemin>`), name, kind ('folder' ou 'file'), mine et path (un dossier de « Moi » : son
  //   chemin) }. Rend true quand le lien est écrit.
  async open(source) {
    const { t, notice } = this.#o;
    const cause = this.#cause();
    if (cause) return this.#offer(source, cause);
    if ((await this.#o.reader.owner()) !== true) { notice(t('slink.why.owner')); return false; }
    const state = await this.#read();
    const space = await this.#chooseSpace(source, state.spaces);
    if (!space) return false;
    if (!groupsOfSpace(space).length) { notice(t('slink.err.noGroup', { space: space.name })); return false; }
    // dit tout de suite, avant les autres questions
    if (inSpace(source.target, space)) { notice(t('slink.err.sameSpace', { space: space.name })); return false; }
    const folder = await this.#chooseFolder(source, space);
    if (folder === null) return false;
    const right = await this.#chooseRight(source, space);
    if (!right) return false;
    const plan = planLink({ source: source.target, space, folder, right, shareRows: state.shareRows, placeRows: state.placeRows, kind: source.kind });
    if (!plan.ok) { notice(t(`slink.err.${plan.reason}`, { space: space.name })); return false; }
    const done = await this.#write(plan.actions);
    // Un dossier de « Moi » : ses fichiers sans auteur ne le suivraient pas, la personne peut les attribuer d'un clic (js/sharing/authorless-control.js). La
    // phrase du lien se dit après la fenêtre : posée avant, elle couvrirait ses boutons.
    const extra = done.ok && source.mine && this.#o.authorless ? await this.#o.authorless.offer(source.path, source.name).catch(() => null) : null;
    const said = done.ok ? t('slink.done', { name: source.name, space: space.name, right: t(`slink.right.${right}.short`) }) : done.message;
    notice(extra && extra.note ? `${said} ${extra.note}` : said);
    return done.ok;
  }

  async #chooseSpace(source, spaces) {
    const { t, container } = this.#o;
    const key = await (this.#o.pick || pickFrom)({ container, inertTargets: this.#o.inertTargets, t, title: t('slink.pick.title', { name: source.name }),
      text: t('slink.pick.text'), none: t('pick.none'), items: spaces.map(space => ({ value: space.key, label: space.name, glyph: 'folder' })) });
    return key ? spaces.find(space => space.key === key) || null : null;
  }

  // Un dossier se lie sous un nom (qui n'existe pas encore dans l'espace) ; un fichier se range dans un dossier de l'espace (ou à sa racine), choisi dans la
  // liste. Rend le chemin du dossier de l'espace ('' : la racine, pour un fichier), ou null quand la personne renonce.
  async #chooseFolder(source, space) {
    const { t, container } = this.#o;
    const base = { container, inertTargets: this.#o.inertTargets, t };
    const info = this.#o.spaces();
    const where = info.spaces.find(item => item.key === space.key);
    if (!where) return null;
    if (source.kind === 'folder') {
      const name = await (this.#o.askName || askName)({ ...base, title: t('slink.name.title', { space: space.name }), label: t('slink.name.label'),
        value: source.name, confirmLabel: t('slink.name.confirm'), clean: text => text.replace(/\s+/g, ' ').replace(/\//g, '').trim(),
        refuse: text => (!text ? t('slink.err.invalid') : (this.#taken(where, text) ? t('slink.err.nameTaken') : null)) });
      return name || null;
    }
    const prefix = `${where.path}/`;
    const folders = info.folders.filter(folder => folder.startsWith(prefix)).map(folder => folder.slice(prefix.length));
    return (this.#o.pick || pickFrom)({ ...base, title: t('slink.dir.title', { space: space.name }), text: t('slink.dir.text'), none: t('pick.none'),
      items: [{ value: '', label: t('slink.dir.root'), glyph: 'folder' }, ...folders.map(folder => ({ value: folder, label: folder, glyph: 'folder' }))] });
  }

  async #chooseRight(source, space) {
    const { t, container } = this.#o;
    return (this.#o.pick || pickFrom)({ container, inertTargets: this.#o.inertTargets, t, title: t('slink.right.title', { space: space.name }),
      text: t('slink.right.text', { name: source.name, groups: groupsOfSpace(space).join(', ') }), none: t('pick.none'),
      items: LINK_RIGHTS.map(right => ({ value: right, label: t(`slink.right.${right}`), glyph: right === 'lecture' ? 'read' : 'edit' })) });
  }

  // Retirer le lien (`link` : un lien de `spaces()`), après la question : sa ligne et les droits qu'il avait posés ; aucun fichier n'est touché.
  async remove(link) {
    const { t, container, notice } = this.#o;
    if ((await this.#o.reader.owner()) !== true) { notice(t('slink.why.owner')); return false; }
    const name = lastPart(link.folder) || link.space.name;
    if (!(await (this.#o.ask || ask)({ container, inertTargets: this.#o.inertTargets, title: t('slink.remove.title', { name }),
      message: t('slink.remove.message',
      { space: link.space.name }), confirmLabel: t('slink.remove.confirm'), cancelLabel: t('rights.ask.cancel'), safeFirst: true }))) return false;
    const { shareRows } = await this.#read();
    const plan = planLinkRemove(link, shareRows);
    const done = plan.ok ? await this.#write(plan.actions) : { ok: false, message: t('slink.err.invalid') };
    notice(done.ok ? t('slink.removed', { name }) : done.message);
    return done.ok;
  }
}
