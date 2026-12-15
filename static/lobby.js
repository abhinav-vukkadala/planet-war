document
  .querySelector("[data-signout]")
  ?.addEventListener("click", async (event) => {
    const button = event.currentTarget;
    button.disabled = true;
    try {
      await api("/logout", {});
      location.assign("/");
    } catch (error) {
      document.querySelector("#notice").textContent = error.message;
      button.disabled = false;
    }
  });

const el = (id) => document.getElementById(id);
const selectedTraits = new Set();
let selectedFamily = "",
  defaultShips = [
    [0, 0, 0],
    [0, 0, 0],
  ],
  presets = [];
let changes = 0,
  active,
  busy = false,
  previous = "";

function draftError() {
  if (!Object.hasOwn(FAMILIES, selectedFamily)) return "Choose a ship family.";
  if (selectedTraits.size !== 2) return "Choose two different traits.";
  if (
    defaultShips.some((row) => row.some((n) => !Number.isInteger(n) || n < 0))
  )
    return "Ship counts must be whole numbers, zero or more.";
  if (defaultShips.some((row) => row.reduce((total, n) => total + n, 0) > 10))
    return "Each battlefield can hold up to 10 ships.";
  const spent = defaultShips
    .flatMap((row) =>
      row.map((n, ci) => n * shipCost(ci, [...selectedTraits], selectedFamily)),
    )
    .reduce((total, n) => total + n, 0);
  return spent > 20
    ? "Your default deployment exceeds the shared 20-energy budget."
    : "";
}

function updateSetup() {
  for (const id of selectedTraits)
    if (!traitAllowed(id, selectedFamily)) selectedTraits.delete(id);
  el("traitPicker").disabled = !selectedFamily;
  el("deploymentPicker").disabled = !selectedFamily;
  el("traitCount").textContent = selectedTraits.size + " / 2 traits selected";
  el("traitChoices")
    .querySelectorAll("input")
    .forEach((input) => {
      const allowed = traitAllowed(input.value, selectedFamily);
      input.parentElement.hidden = !allowed;
      input.checked = selectedTraits.has(input.value);
      input.disabled = !allowed || (selectedTraits.size === 2 && !input.checked);
    });
  const error = draftError(),
    valid = !error;
  document
    .querySelectorAll("[data-mode],#join button,#rooms button")
    .forEach((button) => (button.disabled = !valid));
  el("savePresetButton").disabled = !valid || !el("presetName").value.trim();
  el("savePresetButton").textContent = el("presetSelect").value
    ? "Update preset"
    : "Save preset";
  el("deletePreset").disabled = !el("presetSelect").value;
  if (!selectedFamily) {
    el("deploymentBudget").textContent =
      "Choose a family to plan your deployment.";
    return;
  }
  const totals = defaultShips.map((row) =>
    row.reduce((total, n) => total + n, 0),
  );
  const spent = defaultShips
    .flatMap((row) =>
      row.map((n, ci) => n * shipCost(ci, [...selectedTraits], selectedFamily)),
    )
    .reduce((total, n) => total + n, 0);
  el("deploymentBudget").textContent =
    error && selectedTraits.size === 2
      ? error
      : spent +
        " / 20 energy · Alpha " +
        totals[0] +
        " / 10 ships · Beta " +
        totals[1] +
        " / 10 ships";
  el("defaultDeployment")
    .querySelectorAll("[data-cost]")
    .forEach((label) => {
      const ci = Number(label.dataset.cost);
      label.textContent =
        getShip(ci, selectedFamily).name +
        " · " +
        shipCost(ci, [...selectedTraits], selectedFamily) +
        " energy";
    });
}

function renderDeployment() {
  el("defaultDeployment").replaceChildren();
  if (!selectedFamily) return;
  ["Alpha", "Beta"].forEach((field, fi) => {
    const section = document.createElement("div"),
      heading = document.createElement("h3");
    section.className = "default-field";
    heading.textContent = field;
    section.append(heading);
    for (let ci = 0; ci < 3; ci++) {
      const label = document.createElement("label"),
        name = document.createElement("span"),
        input = document.createElement("input");
      label.className = "default-ship";
      name.dataset.cost = ci;
      input.type = "number";
      input.min = 0;
      input.max = 10;
      input.step = 1;
      input.value = defaultShips[fi][ci];
      input.setAttribute(
        "aria-label",
        field + " " + getShip(ci, selectedFamily).name + " count",
      );
      input.oninput = () => {
        defaultShips[fi][ci] = input.value === "" ? 0 : Number(input.value);
        updateSetup();
      };
      label.append(name, input);
      section.append(label);
    }
    el("defaultDeployment").append(section);
  });
}

for (const [id, family] of Object.entries(FAMILIES)) {
  const label = document.createElement("label"),
    input = document.createElement("input"),
    text = document.createElement("span");
  const name = document.createElement("strong"),
    ships = document.createElement("small");
  label.className = "family-option";
  input.type = "radio";
  input.name = "family";
  input.value = id;
  name.textContent = family.name;
  ships.textContent = family.ships.map((ship) => ship.name).join(" · ");
  input.onchange = () => {
    selectedFamily = id;
    renderDeployment();
    updateSetup();
  };
  text.append(name, ships);
  label.append(input, text);
  el("familyChoices").append(label);
}

for (const [id, trait] of Object.entries(TRAITS)) {
  const label = document.createElement("label"),
    input = document.createElement("input"),
    text = document.createElement("span");
  const name = document.createElement("strong"),
    description = document.createElement("small");
  label.className = "trait-option";
  input.type = "checkbox";
  input.value = id;
  name.textContent = trait.name;
  description.textContent = trait.description;
  input.onchange = () => {
    if (input.checked) selectedTraits.add(id);
    else selectedTraits.delete(id);
    updateSetup();
  };
  text.append(name, description);
  label.append(input, text);
  el("traitChoices").append(label);
}

function renderPresets(selected = "") {
  const blank = document.createElement("option");
  blank.value = "";
  blank.textContent = "Choose a preset, or build your own";
  el("presetSelect").replaceChildren(
    blank,
    ...presets.map((preset) => {
      const option = document.createElement("option");
      option.value = preset.id;
      option.textContent = preset.name + " · " + FAMILIES[preset.family].name;
      return option;
    }),
  );
  el("presetSelect").value = String(selected);
  updateSetup();
}

el("presetSelect").onchange = () => {
  const preset = presets.find(
    (item) => String(item.id) === el("presetSelect").value,
  );
  if (preset) {
    selectedFamily = preset.family;
    selectedTraits.clear();
    preset.traits.forEach((id) => selectedTraits.add(id));
    defaultShips = preset.ships.map((row) => [...row]);
    el("presetName").value = preset.name;
    el("familyChoices")
      .querySelectorAll("input")
      .forEach((input) => (input.checked = input.value === selectedFamily));
    renderDeployment();
  }
  updateSetup();
};
el("presetName").oninput = updateSetup;
el("savePreset").onsubmit = async (event) => {
  event.preventDefault();
  if (busy) return;
  const error = draftError();
  if (error) {
    el("notice").textContent = error;
    return;
  }
  busy = true;
  el("setup").inert = true;
  el("notice").textContent = "";
  try {
    const saved = await api("/presets", {
      ...(el("presetSelect").value
        ? { id: Number(el("presetSelect").value) }
        : {}),
      name: el("presetName").value.trim(),
      family: selectedFamily,
      traits: [...selectedTraits],
      ships: defaultShips,
    });
    presets = await api("/presets");
    renderPresets(saved.id);
    el("notice").textContent = "Preset saved.";
  } catch (error) {
    el("notice").textContent = error.message;
  } finally {
    busy = false;
    el("setup").inert = false;
  }
};
el("deletePreset").onclick = async () => {
  if (busy || !el("presetSelect").value) return;
  busy = true;
  el("setup").inert = true;
  el("notice").textContent = "";
  try {
    await api("/presets/" + el("presetSelect").value, { action: "delete" });
    presets = await api("/presets");
    renderPresets();
    el("notice").textContent =
      "Preset deleted. Your current selections are unchanged.";
  } catch (error) {
    el("notice").textContent = error.message;
  } finally {
    busy = false;
    el("setup").inert = false;
  }
};

async function refresh() {
  const revision = changes,
    data = await api("/rooms");
  if (busy || revision !== changes) return;
  active = data.active;
  if (active?.phase === "live") {
    location.replace("/games/" + active.id);
    return;
  }
  document.querySelector(".site").hidden = !!active;
  el("setup").hidden = !!active;
  el("waiting").hidden = !active;
  if (active) {
    el("roomTitle").textContent = "Waiting for opponent";
    el("code").textContent =
      active.phase === "private"
        ? "Invite code · " + active.code
        : "Your room is listed publicly.";
    const family =
      active.families?.[active.mine] || active.family || selectedFamily;
    el("waitingFamily").textContent =
      FAMILIES[family]?.name || "Choose before confirming round 1";
    const traits = active.traits?.[active.mine] || [...selectedTraits];
    el("waitingTraits").replaceChildren(
      ...traits.map((id) => {
        const tag = document.createElement("span");
        tag.textContent = TRAITS[id]?.name || id;
        return tag;
      }),
    );
  }
  const key = JSON.stringify(data.rooms);
  if (previous === key) return;
  previous = key;
  el("rooms").textContent = data.rooms.length
    ? ""
    : "No open rooms. Host one to play.";
  for (const room of data.rooms) {
    const button = document.createElement("button");
    button.textContent = "Join " + room.name;
    button.onclick = () => submitRoom({ mode: "join", id: room.id });
    el("rooms").append(button);
  }
  updateSetup();
}

async function submitRoom(body) {
  if (busy) return;
  const error = body ? draftError() : "";
  if (error) {
    el("notice").textContent = error;
    return;
  }
  changes++;
  busy = true;
  el("notice").textContent = "";
  el("setup").inert = true;
  try {
    if (body)
      await api("/rooms", {
        ...body,
        family: selectedFamily,
        traits: [...selectedTraits],
        ships: defaultShips,
      });
    else await api("/rooms/" + active.id, { action: "cancel" });
  } catch (error) {
    el("notice").textContent = error.message;
  } finally {
    busy = false;
    el("setup").inert = false;
  }
  await refresh().catch((error) => (el("notice").textContent = error.message));
}

document
  .querySelectorAll("[data-mode]")
  .forEach(
    (button) =>
      (button.onclick = () => submitRoom({ mode: button.dataset.mode })),
  );
el("join").onsubmit = (event) => {
  event.preventDefault();
  submitRoom({ mode: "join", code: event.target.querySelector("input").value });
};
el("cancel").onclick = () => submitRoom(null);
async function poll() {
  try {
    if (!busy) await refresh();
  } catch (error) {
    el("notice").textContent = error.message;
  }
  setTimeout(poll, 1500);
}
updateSetup();
api("/presets")
  .then((data) => {
    presets = data;
    renderPresets();
  })
  .catch((error) => (el("notice").textContent = error.message));
poll();
