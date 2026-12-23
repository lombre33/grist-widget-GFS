// Les gestes de l'onglet « Personnes » de « Gérer les partages » (js/sharing/manage-window.js) : choisir la personne, lire ses accès, déplier ce qu'elle a
// donné, retirer ou remplacer un accès (lot 2 : js/sharing/people-actions.js pose la question et écrit).
// `opts` : les `on…` de la fenêtre ; `draw` redessine, `reload` relit la fenêtre, `report` dit le résultat d'une écriture. Une lecture qui arrive après un
//   autre choix est jetée.

export function peopleGestures(ctx, opts, { draw, reload, report }) {
  // Le nom et le poste, d'après l'annuaire : lus à part (le module se charge peut-être), ils arrivent quand ils arrivent ; sans annuaire, l'adresse suffit. Un
  // formulaire ouvert entre-temps dans un autre onglet n'est jamais redessiné.
  const nameOf = async person => {
    if (ctx.card && ctx.card.person === person) return;
    ctx.card = null;
    const card = opts.onNamePerson ? await opts.onNamePerson(person) : null;
    if (!card || ctx.person !== person) return;
    ctx.card = { ...card, person };
    if (!ctx.form) draw();
  };
  ctx.readPerson = async () => {
    const person = ctx.person;
    if (!person) return;
    ctx.view = null;
    ctx.unreadable = false;
    draw();
    void nameOf(person);
    try {
      const view = await opts.onReadPerson(ctx.state, person);
      if (ctx.person === person) ctx.view = view;
    } catch (error) {
      if (ctx.person === person) ctx.unreadable = true;
    }
    draw();
  };
  ctx.choosePerson = async () => {
    const address = await opts.onChoosePerson(ctx.state);
    if (!address) return;
    ctx.person = address;
    ctx.givenOpen = false;
    ctx.howOpen.clear();
    await ctx.readPerson();
  };
  ctx.toggleGiven = () => { ctx.givenOpen = !ctx.givenOpen; draw(); };
  ctx.toggleHow = key => { if (!ctx.howOpen.delete(key)) ctx.howOpen.add(key); draw(); };
  // Un geste d'écriture (retirer, remplacer, exception) : la question et l'écriture sont à `opts.onPeopleAct` ; réussi, la fenêtre se relit, puis la personne.
  ctx.act = async act => {
    const answer = await opts.onPeopleAct(ctx.state, ctx.view, act);
    if (!answer || !report(answer)) return;
    await reload();
    await ctx.readPerson();
  };
  // Lot 3 : « Tout transférer à… » / « Retirer tous ses accès… » (`mode`) et « Dernières reprises » : l'aperçu, l'écriture et le retour en arrière sont à
  // `opts.onTransfer` et `opts.onReprises` (js/sharing/transfer-control.js) ; quelque chose d'écrit ou de défait, la fenêtre se relit, puis la personne.
  const afterTransfer = async answer => {
    if (!answer) return;
    if (!answer.ok) { report(answer); return; }
    await reload();
    await ctx.readPerson();
  };
  ctx.transfer = async mode => { await afterTransfer(await opts.onTransfer(ctx.state, ctx.view, mode)); };
  ctx.openReprises = async () => { await afterTransfer(await opts.onReprises(ctx.state)); };
}
