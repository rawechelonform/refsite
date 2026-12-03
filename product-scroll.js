// product-scroll.js — desktop product page: scrolling (mouse wheel / trackpad,
// anywhere on the page) first moves through the product photos; once you
// reach the last photo, the page itself scrolls on down to "YOU MIGHT LIKE…".
// Scrolling back up returns to the top of the page, then back through photos.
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
    const topInPage = pane.getBoundingClientRect().top + window.scrollY;
    pane.style.height = Math.max(240, window.innerHeight - topInPage - BOTTOM_GAP) + "px";
  }

  const paneAtBottom = () => pane.scrollTop + pane.clientHeight >= pane.scrollHeight - 1;
  const paneAtTop = () => pane.scrollTop <= 0;

  window.addEventListener("wheel", (e) => {
    if (!mq.matches || e.ctrlKey) return; // ctrl+wheel = zoom
    const t = e.target;
    if (t.closest && t.closest(".product-info, .cart-drawer, .size-guide, .cart-drawer-overlay, .zoom-view, .similar")) return;
    const dy = e.deltaMode === 1 ? e.deltaY * 16 : e.deltaY;
    if (dy > 0) {
      // down: photos first, then the page
      if (window.scrollY > 0 || paneAtBottom()) return; // let the page scroll
      pane.scrollBy({ top: dy });
      e.preventDefault();
    } else if (dy < 0) {
      // up: the page back to the top first, then the photos
      if (window.scrollY > 0 || paneAtTop()) return;
      pane.scrollBy({ top: dy });
      e.preventDefault();
    }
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
