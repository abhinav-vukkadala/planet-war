async function api(path, body) {
  const options =
    body === undefined
      ? {}
      : {
          method: "POST",
          headers: { "Content-Type": "application/json", "X-Planet-War": "1" },
          body: JSON.stringify(body),
        };
  // Only time out reads. A submitted order may still be committed by the server.
  if (body === undefined && typeof AbortSignal.timeout === "function")
    options.signal = AbortSignal.timeout(12000);
  let response;
  try {
    response = await fetch("/api" + path, options);
  } catch (error) {
    if (error.name === "TimeoutError")
      throw new Error("The match server took too long to respond.");
    throw new Error(
      "Could not reach Planet War. Check your connection and retry.",
    );
  }
  const data = await response.json().catch(() => ({}));
  if (!response.ok) {
    if (
      response.status === 401 &&
      path !== "/login" &&
      !document.querySelector("#auth")
    )
      location.assign("/lobby");
    throw new Error(data.error || "Could not reach the server. Try again.");
  }
  return data;
}

document.querySelectorAll("[data-manual]").forEach((button) => {
  button.addEventListener("click", () =>
    document.querySelector("#manual").showModal(),
  );
});
