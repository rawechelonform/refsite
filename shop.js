// shop.js — Cafeteria grid

(() => {
  // Each item maps to a row in the CSV via UniqueID
  // id = UniqueID from your Google Sheet
  const ITEMS = [
    { id: "101", image: "shirt1.png", title: "Shirt 1", price: "$60" }, // Shirt 1 black
    { id: "102", image: "shirt1_white.png", title: "Shirt 1", price: "$60" }, // Shirt 1 white (if you want it visible separately)
    { id: "103", image: "shirt2.png", title: "Shirt 2", price: "$60" },
    { id: "104", image: "shirt3.png", title: "Shirt 3", price: "$60" },
    { id: "105", image: "shirt4.png", title: "Shirt 4", price: "$60" },
    { id: "106", image: "shirt5.png", title: "Shirt 5", price: "$60" },
    { id: "107", image: "shirt6.png", title: "Shirt 6", price: "$60" },
    { id: "108", image: "shirt7.png", title: "Shirt 7", price: "$60" },
    { id: "109", image: "shirt8.png", title: "Shirt 8", price: "$60" },
    { id: "110", image: "shirt9.png", title: "Shirt 9", price: "$60" }
  ];

  const grid = document.getElementById("shopGrid");

  function makeItem(it) {
    const card = document.createElement("article");
    card.className = "item";

    const img = document.createElement("img");
    img.src = "assets/shop/" + it.image;   // thumbnail image
    img.alt = it.title || it.image;
    img.loading = "lazy";
    img.decoding = "async";

    // Remove the card if the image fails to load
    img.addEventListener("error", () => card.remove(), { once: true });

    const meta = document.createElement("div");
    meta.className = "meta";

    const name = document.createElement("div");
    name.className = "meta-name";
    name.textContent = it.title || "";

    const price = document.createElement("div");
    price.className = "meta-price";
    price.textContent = it.price || "";

    meta.appendChild(name);
    meta.appendChild(price);
    card.appendChild(img);
    card.appendChild(meta);

    // Make the whole card clickable → product.html?id=101
    const targetUrl = "product.html?id=" + encodeURIComponent(it.id);
    card.style.cursor = "pointer";

    card.addEventListener("click", () => {
      window.location.href = targetUrl;
    });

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

  function render() {
    if (!grid) return;
    ITEMS.forEach(it => grid.appendChild(makeItem(it)));
  }

  render();
})();

// Phone layout: equal gaps around "COMMON HALL" + pin the background to it
(() => {
  const mq = window.matchMedia("(max-width: 600px)");
  const title = document.querySelector(".coming-soon");
  const text = title && title.querySelector("span");
  const grid = document.getElementById("shopGrid");
  if (!title || !text || !grid) return;

  function layout() {
    if (!mq.matches) {
      title.style.marginTop = "";
      title.style.marginBottom = "";
      document.body.style.removeProperty("--hall-title-y");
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
  }

  // Menubar is injected async; fonts change the title size — re-run on all of it
  const slot = document.querySelector("[data-menubar]");
  if (slot) new MutationObserver(layout).observe(slot, { childList: true, subtree: true });
  if (document.fonts && document.fonts.ready) document.fonts.ready.then(layout);
  window.addEventListener("load", layout);
  window.addEventListener("resize", layout);
  mq.addEventListener ? mq.addEventListener("change", layout) : mq.addListener(layout);
  layout();
})();
