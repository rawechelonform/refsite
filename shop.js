// shop.js — Cafeteria grid

(() => {
  // Items come from the Google Sheet CSV (see products-data.js).
  // Grid photo = assets/shop/products/<UniqueID>/<UniqueID>_1.png
  // Items with no _1 photo yet are hidden automatically.

  const grid = document.getElementById("shopGrid");

  function makeItem(row) {
    const id = row["UniqueID"];
    // Display name: Title + StyleCode + [Color] → "Girl Monday Long Sleeve [White]"
    const color = (row["ColorDescription"] || "").trim();
    const title = [row["Title"], (row["StyleCode"] || "").replace(/_/g, " "), color ? `[${color}]` : ""]
      .map((part) => (part || "").trim())
      .filter(Boolean)
      .join(" ");
    const card = document.createElement("article");
    card.className = "item";
    card.dataset.id = id;

    const img = document.createElement("img");
    img.src = window.REFProducts.imagePath(id, 1);
    img.alt = title || id;
    img.loading = "lazy";
    img.decoding = "async";

    // Remove the card if the image fails to load
    img.addEventListener("error", () => card.remove(), { once: true });

    // Hover: swap to the 2nd photo (the back, where the art usually is)
    const media = document.createElement("div");
    media.className = "item-media";
    media.appendChild(img);

    const back = document.createElement("img");
    back.className = "item-hover";
    back.src = window.REFProducts.imagePath(id, 2);
    back.alt = "";
    back.setAttribute("aria-hidden", "true");
    back.loading = "lazy";
    back.decoding = "async";
    back.addEventListener("error", () => back.remove(), { once: true }); // no _2 → no swap
    media.appendChild(back);

    const meta = document.createElement("div");
    meta.className = "meta";

    const name = document.createElement("div");
    name.className = "meta-name";
    // Brackets get their own span so they can use a plainer font (see shop.css)
    const bracket = (ch) => {
      const b = document.createElement("span");
      b.className = "meta-bracket";
      b.textContent = ch;
      return b;
    };
    const base = title.replace(/\s*\[[^\]]*\]$/, "");
    name.append(base);
    if (color) {
      name.append(" ", bracket("["), color, bracket("]"));
    }

    const price = document.createElement("div");
    price.className = "meta-price";
    window.REFProducts.renderPrice(price, row);

    meta.appendChild(name);
    meta.appendChild(price);
    card.appendChild(media);
    card.appendChild(meta);

    // Make the whole card clickable → product.html?id=101
    const targetUrl = "product.html?id=" + encodeURIComponent(id);
    // Phones: press and hold → flip to the back photo (like hovering);
    // let go → front again. A quick tap still opens the product page.
    let holdTimer = null, held = false;
    const unflip = () => { clearTimeout(holdTimer); card.classList.remove("is-flipped"); };
    card.addEventListener("touchstart", () => {
      held = false;
      holdTimer = setTimeout(() => { held = true; card.classList.add("is-flipped"); }, 250);
    }, { passive: true });
    card.addEventListener("touchmove", unflip, { passive: true });   // scrolling, not holding
    card.addEventListener("touchcancel", unflip);
    card.addEventListener("touchend", (e) => {
      if (held) e.preventDefault(); // a hold isn't a tap → don't open the page
      unflip();
    });
    card.addEventListener("contextmenu", (e) => e.preventDefault());

    // Product pages are closed outside the allocation window (shop-settings.js)
    if (window.REFProducts.orderingOpen()) {
      card.addEventListener("click", () => {
        window.location.href = targetUrl;
      });
    }

    // Keyboard accessibility (Enter / Space)
    card.tabIndex = 0;
    card.addEventListener("keypress", (e) => {
      if (e.key === "Enter" || e.key === " ") {
        e.preventDefault();
        window.location.href = targetUrl;
      }
    });

    return card;
  }

  function render(rows) {
    if (!grid) return;
    rows.forEach((row) => grid.appendChild(makeItem(row)));

    // Sales cap: swap the price for "sold out" once an item hits Max Items
    window.REFProducts.loadStock().then((stock) => {
      rows.forEach((row, i) => {
        if (window.REFProducts.remainingFor(stock, row) > 0) return;
        const card = grid.querySelector(`[data-id="${CSS.escape(row["UniqueID"])}"] .meta-price`);
        if (card) {
          card.textContent = "sold out";
          card.classList.add("is-sold-out");
        }
      });
    });
  }

  if (!grid || !window.REFProducts) return;
  window.REFProducts.loadProducts()
    .then(render)
    .catch((err) => console.error("Error loading products:", err));
})();

// Phone layout: equal gaps around "COMMON HALL" + pin the background to it
(() => {
  const mq = window.matchMedia("(max-width: 600px)");
  const title = document.querySelector(".coming-soon");
  const text = title && title.querySelector("span");
  const grid = document.getElementById("shopGrid");
  if (!title || !text || !grid) return;

  // Desktop: keep the title where it is, and move the shirts so the space
  // below "COMMON HALL" matches the space above it (menubar → title).
  function layoutDesktop() {
    title.style.marginTop = "";
    document.body.style.removeProperty("--hall-title-y");
    // Measure from the menubar's reserved slot: it's there before the menubar
    // loads and doesn't move when you scroll, so this works right away and
    // at any scroll position (e.g. a reload that lands mid-page).
    const slot = document.querySelector("[data-menubar]");
    if (!slot) return;
    const t = text.getBoundingClientRect();
    const above = t.top - slot.getBoundingClientRect().bottom;
    const mb = parseFloat(getComputedStyle(title).marginBottom) || 0;
    title.style.marginBottom = Math.max(0, mb + above - (grid.getBoundingClientRect().top - t.bottom)) + "px";
  }

  function layout() {
    if (!mq.matches) {
      layoutDesktop();
      window.dispatchEvent(new Event("hall-layout"));
      return;
    }
    const menu = document.querySelector(".site-header");
    const gap = parseFloat(getComputedStyle(title).getPropertyValue("--hall-gap")) || 118;
    const scrollY = window.scrollY;

    // Equalize: menubar → title  ==  title → first shirt
    // (only at the top of the page — the menubar is sticky, so once you
    //  scroll its position no longer reflects the layout)
    if (menu && scrollY < 1) {
      const menuBottom = menu.getBoundingClientRect().bottom;
      const t = text.getBoundingClientRect();
      const mt = parseFloat(getComputedStyle(title).marginTop) || 0;
      title.style.marginTop = Math.max(0, mt + gap - (t.top - menuBottom)) + "px";
    }
    if (scrollY < 1) {
      const t2 = text.getBoundingClientRect();
      const mb = parseFloat(getComputedStyle(title).marginBottom) || 0;
      title.style.marginBottom = Math.max(0, mb + gap - (grid.getBoundingClientRect().top - t2.bottom)) + "px";
    }

    // Tell the CSS background where the title's center is (page coords)
    const t3 = text.getBoundingClientRect();
    const centerY = t3.top + t3.height / 2 + scrollY;
    document.body.style.setProperty("--hall-title-y", centerY + "px");
    window.dispatchEvent(new Event("hall-layout"));
  }

  // Menubar is injected async; fonts change the title size — re-run on all of it
  const slot = document.querySelector("[data-menubar]");
  if (slot) new MutationObserver(layout).observe(slot, { childList: true, subtree: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  window.addEventListener("load", layout);
  window.addEventListener("resize", layout);
  mq.addEventListener ? mq.addEventListener("change", layout) : mq.addListener(layout);
  layout();

  // Shirts stay hidden for the first moment (shop.css) until the title's font
  // has loaded and the spacing above is set — so they never jump into place.
  const reveal = () => { layout(); document.documentElement.classList.add("hall-ready"); };
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(reveal);
  setTimeout(reveal, 1500); // never stay hidden
})();
