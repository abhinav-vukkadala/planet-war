(() => {
  const archive = document.querySelector("#archive");
  document
    .querySelector("[data-open-hangar]")
    .addEventListener("click", () => archive.showModal());
  const items = [...document.querySelectorAll(".menu-items .menu-action")];
  for (const [index, item] of items.entries()) {
    item.addEventListener("keydown", (event) => {
      if (!["ArrowDown", "ArrowUp", "Home", "End"].includes(event.key)) return;
      event.preventDefault();
      const next =
        event.key === "Home"
          ? 0
          : event.key === "End"
            ? items.length - 1
            : (index + (event.key === "ArrowDown" ? 1 : -1) + items.length) %
              items.length;
      items[next].focus();
    });
  }
})();
