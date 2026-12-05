// product-buybar.js — phones: a purchase bar that floats at the bottom of the
// product page (like Zara): [ ADD ] + price.
//   - pick a size on the page, then ADD puts it in the bag (the page's own
//     ADD TO BAG logic, so sold-out / sales caps still apply)
//   - no size picked → the page scrolls to the sizes and says so
//   - before pre-orders open it says COMING SOON; after the batch closes,
//     NOTIFY ME (→ Glitch Report); SOLD OUT when an item hits its sales cap
// The page's own ADD TO BAG button + price are hidden on phones (product.css).
// Desktop is unchanged. Look: product.css (.buybar).

(function () {
  const mq = window.matchMedia("(max-width: 800px)");
  const buy = document.querySelector(".buy-button");
  const titleEl = document.getElementById("prodTitle");
  const priceEl = document.getElementById("prodPrice");
  const sizeRow = document.getElementById("sizeRow");
  const errorEl = document.getElementById("productError");
  if (!buy || !titleEl || !priceEl) return;

  const bar = document.createElement("div");
  bar.className = "buybar";
  bar.innerHTML =
    '<div class="buybar-row">' +
      '<button type="button" class="buybar-add">ADD</button>' +
      '<div class="buybar-price"></div>' +
    "</div>";
  document.body.appendChild(bar);
  const barPrice = bar.querySelector(".buybar-price");
  const barAdd = bar.querySelector(".buybar-add");

  // keep in step with the page (price loads in; button may become
  // COMING SOON or SOLD OUT)
  function sync() {
    const t = (titleEl.textContent || "").trim();
    barPrice.innerHTML = priceEl.innerHTML;
    const off = buy.disabled;
    barAdd.disabled = off;
    // disabled (COMING SOON / SOLD OUT) or NOTIFY ME → same words as the page
    const own = off || buy.classList.contains("is-notify");
    barAdd.textContent = own ? (buy.textContent || "").trim() : "ADD";
    bar.classList.toggle("is-off", off);
    bar.hidden = !t || t === "Loading…" || t === "PRODUCT NOT FOUND";
  }
  const mo = new MutationObserver(sync);
  [titleEl, priceEl, buy].forEach((el) =>
    mo.observe(el, { childList: true, subtree: true, characterData: true, attributes: true }));
  sync();

  barAdd.addEventListener("click", () => {
    if (barAdd.disabled) return;
    if (buy.classList.contains("is-notify")) { buy.click(); return; } // → Glitch Report
    if (errorEl) errorEl.textContent = "";
    buy.click();                                   // adds the size picked on the page
    const err = errorEl ? errorEl.textContent.trim() : "";
    if (err && sizeRow) sizeRow.scrollIntoView({ behavior: "smooth", block: "center" }); // e.g. "please choose a size."
    if (!err) {
      barAdd.classList.add("is-success");
      setTimeout(() => barAdd.classList.remove("is-success"), 600);
    }
  });

  // only on phones
  const apply = () => document.documentElement.classList.toggle("has-buybar", mq.matches);
  mq.addEventListener ? mq.addEventListener("change", apply) : mq.addListener(apply);
  apply();
})();
