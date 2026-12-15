(async () => {
  const list = document.getElementById("entries");
  try {
    const rows = await api("/log");
    list.replaceChildren();
    function entry(result, name, detail) {
      const row = document.createElement("article"),
        title = document.createElement("b"),
        desc = document.createElement("span");
      title.textContent = result;
      title.className =
        result === "Victory" ? "p" : result === "Defeat" ? "e" : "";
      desc.textContent = name + " · " + detail;
      row.append(title, desc);
      list.append(row);
    }
    for (const r of rows)
      entry(
        r.result,
        "vs " + r.names[r.mine === "p" ? "e" : "p"],
        r.detail + " · " + new Date(r.time).toLocaleString(),
      );
    try {
      const old = JSON.parse(
        localStorage.getItem(
          "pw-v1-" + document.body.dataset.pilot + "-results",
        ) || "[]",
      );
      for (const r of old)
        entry(
          ["Defeat", "Draw", "Victory"][r.result],
          "Earlier solo match",
          r.round + " rounds · " + r.left + " ships left",
        );
    } catch {}
    if (!list.children.length)
      list.textContent =
        "No battles yet. Choose Play from the main menu to start.";
  } catch (e) {
    list.textContent = e.message;
  }
})();
