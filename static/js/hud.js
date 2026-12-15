/* Planet War: HUD
   Status text, ship-count badges on the battle screen, battlefield cards, and the warplan lists. */

function ui(msg) {
  const displayRound =
    SINGLE_ROUND && typeof matchState !== "undefined"
      ? matchState.round
      : round;
  if (SINGLE_ROUND && msg?.startsWith("Round "))
    msg = "Round " + displayRound + ": fleets open fire.";
  if (msg) $("log").textContent = msg;
  $("status").textContent =
    state === "ready"
      ? "Deploying"
      : state === "running"
        ? "Round " + displayRound
        : "Battle complete";
  $("status").className = "pill " + state;

  $("seed").textContent = seed;
}
function hud() {
  const number = (n) => Number(n.toFixed(2));
  FIELDS.forEach((fd, fi) => {
    const sum = {};
    for (const side of ["p", "e"]) {
      const list = alive(side, fi),
        hp = list.reduce((n, s) => n + s.hp, 0),
        mx = ships
          .filter((s) => s.side === side && s.fi === fi)
          .reduce((n, s) => n + s.max, 0);
      const by = [0, 1, 2].map((ci) => list.filter((s) => s.ci === ci).length);
      sum[side] = { n: list.length, hp, mx, by };
      const b = $("b" + fi + side);
      b.innerHTML =
        "<b>" +
        list.length +
        "</b><span>" +
        (list.length === 1 ? "ship" : "ships") +
        '</span><em><i style="width:' +
        (mx ? (hp / mx) * 100 : 0) +
        '%"></i></em>';
      b.classList.toggle("gone", !list.length);
    }
    const tot = sum.p.hp + sum.e.hp,
      share = tot ? (sum.p.hp / tot) * 100 : 50;
    const st =
      sum.p.n && sum.e.n
        ? "Contested"
        : sum.p.n
          ? "Held by " + labels.p
          : sum.e.n
            ? "Held by " + labels.e
            : "Unclaimed";
    const comp = (side, s) =>
      s.by
        .map((c, ci) =>
          c
            ? c +
              " " +
              getShip(ci, FAMILY_BY_SIDE[side]).name +
              (c > 1 ? "s" : "")
            : "",
        )
        .filter(Boolean)
        .join(", ") || "No ships";
    $("f" + fi).innerHTML =
      '<div class="fh"><b>' +
      fd.name +
      '</b><span class="st ' +
      (owner[fi] || "") +
      '">' +
      st +
      "</span></div>" +
      '<div class="tug"><i style="width:' +
      share +
      '%"></i></div>' +
      '<div class="side p"><b>' +
      labels.p +
      "</b><span>" +
      sum.p.n +
      (sum.p.n === 1 ? " ship" : " ships") +
      " · " +
      number(sum.p.hp) +
      "/" +
      number(sum.p.mx) +
      " HP</span><small>" +
      comp("p", sum.p) +
      "</small></div>" +
      '<div class="side e"><b>' +
      labels.e +
      "</b><span>" +
      sum.e.n +
      (sum.e.n === 1 ? " ship" : " ships") +
      " · " +
      number(sum.e.hp) +
      "/" +
      number(sum.e.mx) +
      " HP</span><small>" +
      comp("e", sum.e) +
      "</small></div>";
  });
}

// Fill the deployment lists in both warplan panels from PLAN.
function deployment() {
  for (const [side, id] of [
    ["p", "depP"],
    ["e", "depE"],
  ]) {
    $(id).innerHTML = FIELDS.map((fd, fi) => {
      const by = [0, 1, 2].map(
        (ci) => PLAN[side][fi].filter((ship) => shipClass(ship) === ci).length,
      );
      return (
        "<div><b>" +
        fd.name +
        "</b><span>" +
        (by
          .map((c, ci) =>
            c
              ? c +
                " " +
                getShip(ci, FAMILY_BY_SIDE[side]).name +
                (c > 1 ? "s" : "")
              : "",
          )
          .filter(Boolean)
          .join(", ") || "No ships") +
        "</span></div>"
      );
    }).join("");
  }
}
