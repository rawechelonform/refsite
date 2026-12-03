// product-scroll.js — desktop product page: the page itself stays still and
// scrolling (mouse wheel / trackpad anywhere) moves the product photos.
//   - the photo column is sized to fill the screen under the menubar
//   - the info panel still scrolls on its own when the mouse is over it
//     (if its text runs long); the bag drawer + size guide are left alone
// Phones / narrow windows (≤ 800px, where the layout stacks) scroll normally.

(function () {
  const pane = document.getElementById("imageStack");
  if (!pane) return;
  const mq = window.matchMedia("(min-width: 801px)");
  const BOTTOM_GAP = 24; // px of space under the photos

  function fit() {
    const root = document.documentElement;
    if (!mq.matches) {
      root.classList.remove("product-fit");
      pane.style.removeProperty("height");
      return;
    }
    root.classList.add("product-fit");
    const y = window.scrollY;
    if (y) window.scrollTo(0, 0);
    const top = pane.getBoundingClientRect().top;
    pane.style.height = Math.max(240, window.innerHeight - top - BOTTOM_GAP) + "px";
  }

  // Wheel anywhere (outside places that scroll themselves) → photos
  window.addEventListener("wheel", (e) => {
    if (!mq.matches || e.ctrlKey) return; // ctrl+wheel = zoom
    const t = e.target;
    if (t.closest && t.closest("#imageStack, .product-info, .cart-drawer, .size-guide, .cart-drawer-overlay, .zoom-view")) return;
    pane.scrollBy({ top: e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY });
    e.preventDefault();
  }, { passive: false });

  let queued = false;
  const queue = () => { if (!queued) { queued = true; requestAnimationFrame(() => { queued = false; fit(); }); } };
  window.addEventListener("resize", queue);
  window.addEventListener("load", queue);
  mq.addEventListener ? mq.addEventListener("change", queue) : mq.addListener(queue);
  // menubar + countdown spacer arrive a moment after the page
  const page = document.querySelector(".page");
  if (page) new MutationObserver(queue).observe(page, { childList: true, subtree: false });
  const slot = document.querySelector("[data-menubar]");
  if (slot) new MutationObserver(queue).observe(slot, { childList: true, subtree: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(queue);
  fit();
})();
