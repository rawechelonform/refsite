// reg-banner.js — after signing up, the sign-up page sends people back here:
//   ?registration=complete (Glitch Report) → "registration complete." at the bottom
//   ?registration=list (NOTIFY ME / batch alerts) → "You're on the list." at the top
// It shows for a moment, then the address is tidied. (The artist page has its own copy of this.)
(function () {
  const params = new URLSearchParams(location.search);
  const kind = params.get("registration");
  if (kind !== "complete" && kind !== "list") return;
  const list = kind === "list";           // NOTIFY ME (batch alerts) sign-up
  const banner = document.createElement("div");
  banner.className = list ? "reg-banner is-top" : "reg-banner";
  banner.setAttribute("role", "status");
  banner.textContent = list ? "You're on the list." : "registration complete.";
  document.body.appendChild(banner);
  requestAnimationFrame(() => banner.classList.add("show"));
  setTimeout(() => banner.classList.remove("show"), list ? 3200 : 2200);
  setTimeout(() => {
    banner.remove();
    params.delete("registration");
    const qs = params.toString();
    history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
  }, list ? 3600 : 2600);
})();
