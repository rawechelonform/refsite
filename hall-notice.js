// hall-notice.js — DISTRIBUTION NOTICE pop-up with a countdown, on top of the
// Common Hall page. Dates/numbers live in shop-settings.js (allocation).
// The wording lives in shop.html (#hallNotice) — edit it there.
//
// Before opening: counts down to opening. Clicking the dimmed background
//                 (or Esc; on phones, a tap anywhere except "Notify me")
//                 closes it to show the Common Hall; it stays
//                 closed for the rest of the visit (this browser tab).
// During:         not shown — the "PRE-ORDER CLOSES IN" bar takes over
//                 (if the page is open at the moment pre-orders open, it
//                 reloads itself to switch over).
// After:          not shown — the "BATCH 001 — CLOSED" bar takes over
//                 (preorder-bar.js).

(function () {
  const s = (window.REFShopSettings || {}).allocation;
  const box = document.getElementById("hallNotice");
  if (!box || !s || !s.show) return;

  const opens = new Date(s.opens);
  const closes = new Date(s.closes);
  if (isNaN(opens) || isNaN(closes)) return;

  // Same open/closed switch as the rest of the shop (incl. ?preview=open)
  const P = window.REFProducts;
  if (!P || P.orderingPhase() !== "before") return; // only before opening

  // Already closed during this visit → don't show it again
  const SEEN_KEY = "ref_hall_notice_closed";
  try { if (sessionStorage.getItem(SEEN_KEY)) return; } catch {}
  // Just signed up from "Notify me" → land on the Common Hall itself
  if (new URLSearchParams(location.search).has("registration")) return;

  // "FEBRUARY 1, 2027 – FEBRUARY 15, 2027"
  const fmt = (d) => d.toLocaleDateString("en-US", {
    month: "long", day: "numeric", year: "numeric", timeZone: "America/New_York",
  }).toUpperCase();
  const dates = `${fmt(opens)} – ${fmt(closes)}`;
  // phones: "FEBRUARY 1 – 15, 2027" (or "JANUARY 25 – FEBRUARY 8, 2027")
  const part = (d, opts) => d.toLocaleDateString("en-US", { ...opts, timeZone: "America/New_York" }).toUpperCase();
  const [m1, d1, m2, d2, y] = [
    part(opens, { month: "long" }), part(opens, { day: "numeric" }),
    part(closes, { month: "long" }), part(closes, { day: "numeric" }), part(closes, { year: "numeric" }),
  ];
  const datesShort = m1 === m2 ? `${m1} ${d1} – ${d2}, ${y}` : `${m1} ${d1} – ${m2} ${d2}, ${y}`;

  const $ = (sel) => box.querySelector(sel);
  const set = (sel, text) => box.querySelectorAll(sel).forEach((el) => { el.textContent = text; });
  set("[data-notice-no]", s.notice);
  // RetroByte's zero has a dot in the middle — show the letter O instead
  // (screen readers still get the real number from aria-label)
  set("[data-notice-batch]", String(s.batch).replace(/0/g, "O"));
  const batchEl = box.querySelector(".hall-notice-batch");
  if (batchEl) batchEl.setAttribute("aria-label", "BATCH " + s.batch);
  set("[data-notice-dates]", dates);
  set("[data-notice-dates-short]", datesShort);

  // DD HH MM SS, with the shared load-in scramble (products-data.js)
  const CELLS = ["[data-clock-d]", "[data-clock-h]", "[data-clock-m]", "[data-clock-s]"];
  P.runCountdown(CELLS.length, (locked) => {
    if (P.orderingPhase() !== "before") { location.reload(); return false; } // pre-orders just opened
    const t = P.timeLeft(opens);
    [t.d, t.h, t.m, t.s].forEach((n, i) => set(CELLS[i], locked(i) ? P.pad2(n) : P.randomDigits(2)));
  });
  box.hidden = false;

  // Click outside the panel (the dimmed background) or press Esc → close
  function close() {
    try { sessionStorage.setItem(SEEN_KEY, "1"); } catch {}
    box.classList.add("is-leaving");
    setTimeout(() => { box.hidden = true; }, 250);
    document.removeEventListener("keydown", onKey);
  }
  const onKey = (e) => { if (e.key === "Escape") close(); };
  // Desktop: only a click on the dimmed background closes it.
  // Phones/tablets: a tap anywhere closes it, except on "Notify me".
  const touchScreen = window.matchMedia("(pointer: coarse)").matches;
  const shouldClose = (e) => e.target === box || (touchScreen && !e.target.closest("a"));
  box.addEventListener("click", (e) => { if (shouldClose(e)) close(); });
  // "Notify me" → the sign-up page; coming back (Back, or after signing up)
  // lands on the Common Hall without the notice
  const notify = box.querySelector(".hall-notice-notify");
  if (notify) notify.addEventListener("click", () => {
    try { sessionStorage.setItem(SEEN_KEY, "1"); } catch {}
  });
  const xBtn = box.querySelector(".hall-notice-close"); // the X box in the corner
  if (xBtn) xBtn.addEventListener("click", close);
  box.addEventListener("touchend", (e) => {
    if (shouldClose(e)) { e.preventDefault(); close(); }
  });
  document.addEventListener("keydown", onKey);
})();
