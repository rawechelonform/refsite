// shop.js — Cafeteria grid

(() => {
  // Items come from the Google Sheet CSV (see products-data.js).
  // Grid photo = assets/shop/products/<UniqueID>/<UniqueID>_2.webp (the back)
  // Items with no _1 photo yet are hidden automatically.

  const grid = document.getElementById("shopGrid");

  // Phones/tablets: each photo is a little strip you can swipe — back ↔
  // front, round and round in either direction. Desktop: hover shows the front.
  const touch = window.matchMedia("(hover: none) and (pointer: coarse)").matches;

  // Endless swipe: [front copy] [back] [front] [back copy]. It starts on the
  // back; when a swipe lands on a copy, it jumps (invisibly) to the real one,
  // so you can keep going left or right forever.
  function loopSwipe(media) {
    const [back, front] = media.children;
    if (!back || !front) return;
    const copy = (el) => {
      const c = el.cloneNode();
      c.alt = "";
      c.setAttribute("aria-hidden", "true");
      return c;
    };
    media.prepend(copy(front));
    media.append(copy(back));

    let at = 1; // which picture is showing (1 = the back)
    const go = (i) => { at = i; media.scrollLeft = i * media.clientWidth; };
    new ResizeObserver(() => go(at)).observe(media); // also the first layout
    let settle = null;
    media.addEventListener("scroll", () => {
      clearTimeout(settle);
      settle = setTimeout(() => {          // once the swipe has come to rest
        const w = media.clientWidth;
        if (!w) return;
        const i = Math.round(media.scrollLeft / w);
        if (i === 0) go(2);                // front copy → the real front
        else if (i === 3) go(1);           // back copy → the real back
        else at = i;
      }, 120);
    }, { passive: true });
  }

  function makeItem(row) {
    const id = row["UniqueID"];
    // Display name: Title + StyleCode + [Color] → "Girl Monday Long Sleeve [White]"
    const color = (row["ColorDescription"] || "").trim();
    const base = [row["Title"], (row["StyleCode"] || "").replace(/_/g, " ")]
      .map((part) => (part || "").trim())
      .filter(Boolean)
      .join(" ");
    const title = color ? `${base} [${color}]` : base;
    const card = document.createElement("article");
    card.className = "item";
    card.dataset.id = id;

    // Back photo first (where the art is); hover — or a swipe, on phones —
    // shows the front. No photos at all → the card is removed.
    const [img, front] = window.REFProducts.photoPair(id, title || id, "item-hover");
    img.addEventListener("error", () => card.remove(), { once: true });
    const media = document.createElement("div");
    media.className = "item-media";
    media.append(img, front);
    if (touch) {
      media.classList.add("is-swipe");
      loopSwipe(media);
    }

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

    card.addEventListener("contextmenu", (e) => e.preventDefault()); // no "save image" menu

    // Whole card opens product.html?id=101 (click, or Enter / Space) —
    // always; outside the pre-order window the page is view only
    const open = () => { window.location.href = "product.html?id=" + encodeURIComponent(id); };
    card.addEventListener("click", open);
    card.tabIndex = 0;
    card.addEventListener("keydown", (e) => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); open(); }
    });

    return card;
  }

  // Phones: the first shirt gives a little nudge sideways — peeking at the
  // other photo — so people know they can swipe. Once, when it's in view
  // (and the Distribution Notice isn't covering it). Look: shop.css (.is-tease)
  function teaseSwipe(media) {
    if (!media || !("IntersectionObserver" in window)) return;
    const notice = document.getElementById("hallNotice");
    const covered = () => notice && !notice.hidden;
    let touched = false;
    media.addEventListener("touchstart", () => { touched = true; media.classList.remove("is-tease"); }, { passive: true });
    const io = new IntersectionObserver(([entry]) => {
      if (!entry.isIntersecting) return;
      io.disconnect();
      const run = () => {
        if (touched) return;                        // they found it already
        if (covered()) return setTimeout(run, 400); // wait for the notice to close
        setTimeout(() => {
          if (touched) return;
          media.classList.add("is-tease");
          setTimeout(() => media.classList.remove("is-tease"), 2400);
        }, 600);
      };
      run();
    }, { threshold: 0.6 });
    io.observe(media);
  }

  function render(rows) {
    const cards = rows.map(makeItem);
    grid.append(...cards);
    if (touch && cards[0]) teaseSwipe(cards[0].querySelector(".item-media"));

    // "Girl Monday Long Sleeve [White] - SOLD OUT" (the price stays)
    const soldOut = (card) => {
      const tag = document.createElement("span");
      tag.className = "meta-sold-out";
      tag.textContent = " - SOLD OUT";
      card.querySelector(".meta-name").append(tag);
    };

    // Batch closed → every item shows "sold out"
    if (window.REFProducts.orderingPhase() === "after") {
      cards.forEach(soldOut);
      return;
    }

    // Sales cap: swap the price for "sold out" once an item hits Max Items
    window.REFProducts.loadStock().then((stock) => {
      rows.forEach((row, i) => {
        if (window.REFProducts.remainingFor(stock, row) <= 0) soldOut(cards[i]);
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
