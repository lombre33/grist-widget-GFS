// Les gestes de l'onglet « Personnes » de « Gérer les partages » (js/sharing/manage-window.js) : choisir la personne, lire ses accès, déplier ce qu'elle a
// donné, retirer ou remplacer un accès (lot 2 : js/sharing/people-actions.js pose la question et écrit).
// `opts` : les `on…` de la fenêtre ; `draw` redessine, `reload` relit la fenêtre, `report` dit le résultat d'une écriture. Une lecture qui arrive après un
//   autre choix est jetée.

export function peopleGestures(ctx, opts, { draw, reload, report }) {
  ctx.readPerson = async () => {
    const person = ctx.person;
    if (!person) return;
    ctx.view = null;
    ctx.unreadable = false;
    draw();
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
}
