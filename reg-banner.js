// reg-banner.js — after signing up for the Glitch Report, the sign-up page
// sends people back here with ?registration=complete → show
// "registration complete." at the bottom of the screen for a moment, then tidy
// the address. (The artist page has its own copy of this.)
(function () {
  const params = new URLSearchParams(location.search);
  if (params.get("registration") !== "complete") return;
  const banner = document.createElement("div");
  banner.className = "reg-banner";
  banner.setAttribute("role", "status");
  banner.textContent = "registration complete.";
  document.body.appendChild(banner);
  requestAnimationFrame(() => banner.classList.add("show"));
  setTimeout(() => banner.classList.remove("show"), 2200);
  setTimeout(() => {
    banner.remove();
    params.delete("registration");
    const qs = params.toString();
    history.replaceState(null, "", location.pathname + (qs ? "?" + qs : "") + location.hash);
  }, 2600);
})();
