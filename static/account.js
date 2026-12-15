(() => {
  const form = document.querySelector("#account-form");
  const tabs = [...document.querySelectorAll("[data-account]")];
  const error = document.querySelector("#account-error");
  const button = form.querySelector("button[type=submit]");
  let action = "login";
  for (const tab of tabs)
    tab.addEventListener("click", () => {
      action = tab.dataset.account;
      for (const other of tabs) {
        other.classList.toggle("active", other === tab);
        other.setAttribute("aria-pressed", String(other === tab));
      }
      form.elements.password.autocomplete =
        action === "signup" ? "new-password" : "current-password";
      document.querySelector("#account-hint").hidden = action !== "signup";
      button.textContent = action === "signup" ? "Create account" : "Sign in";
      error.textContent = "";
    });
  form.addEventListener("submit", async (event) => {
    event.preventDefault();
    button.disabled = true;
    error.textContent = "";
    try {
      await api("/" + action, {
        username: form.elements.username.value,
        password: form.elements.password.value,
      });
      location.replace(location.pathname);
    } catch (failure) {
      error.textContent = failure.message;
    } finally {
      button.disabled = false;
    }
  });
})();
