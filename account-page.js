// account-page.js — account.html: sign in / create account / forgot, and order history
import "./account.js?v=5"; // same URL menubar.js loads → shared, not loaded twice
import "./favorites.js?v=9";

const ORDERS_URL = "https://ref-payments-backend.vercel.app/api/orders";
const acct = window.refAccount;

const $ = (id) => document.getElementById(id);
const panels = ["acctLoading", "acctOff", "acctSignedOut", "acctSignedIn"];
function showPanel(id) {
  panels.forEach((p) => { $(p).hidden = p !== id; });
}

// ----- tabs: sign in / create account / forgot -----
function showTab(name) {
  document.querySelectorAll(".account-tab").forEach((t) => {
    t.classList.toggle("is-current", t.dataset.tab === name);
  });
  document.querySelectorAll(".account-form").forEach((f) => {
    f.hidden = f.dataset.pane !== name;
    f.querySelectorAll(".account-error, .account-msg").forEach((el) => (el.textContent = ""));
  });
  const first = document.querySelector(`.account-form[data-pane="${name}"] input`);
  if (first) first.focus();
}
document.addEventListener("click", (e) => {
  const t = e.target.closest("[data-tab]");
  if (t) showTab(t.dataset.tab);
});

function wire(formId, run) {
  const form = $(formId);
  form.addEventListener("submit", async (e) => {
    e.preventDefault();
    const err = form.querySelector(".account-error");
    const btn = form.querySelector(".account-button");
    err.textContent = "";
    btn.disabled = true;
    try {
      await run(Object.fromEntries(new FormData(form)), form);
    } catch (ex) {
      err.textContent = acct.friendlyError(ex);
    } finally {
      btn.disabled = false;
    }
  });
}

wire("formSignin", ({ email, password, remember }) =>
  acct.signIn(email.trim(), password, remember === "on"));

wire("formSignup", ({ first, last, email, password }) => {
  if (!first.trim()) throw new Error("ENTER YOUR FIRST NAME.");
  if (!last.trim()) throw new Error("ENTER YOUR LAST NAME.");
  // saved as "First Last"; the menubar shows the first name
  return acct.signUp(first.trim() + " " + last.trim(), email.trim(), password);
});

wire("formForgot", async ({ email }, form) => {
  if (!email.trim()) throw new Error("ENTER YOUR EMAIL.");
  await acct.resetPassword(email.trim());
  form.querySelector(".account-msg").textContent = "RESET LINK SENT. CHECK YOUR INBOX.";
});

$("btnSignOut").addEventListener("click", () => acct.signOut());

// ----- order history -----
function money(cents, currency) {
  return new Intl.NumberFormat("en-US", { style: "currency", currency: (currency || "usd").toUpperCase() })
    .format((cents || 0) / 100);
}

function renderOrders(orders) {
  const box = $("orders");
  box.innerHTML = "";
  if (!orders.length) {
    box.innerHTML = '<p class="account-note">No orders.</p>';
    return;
  }
  orders.forEach((o) => {
    const card = document.createElement("article");
    card.className = "account-order";

    const head = document.createElement("div");
    head.className = "account-order-head";
    const date = new Date(o.created * 1000).toLocaleDateString("en-US", { year: "numeric", month: "short", day: "numeric" });
    head.innerHTML = `<span></span><span></span>`;
    head.children[0].textContent = date;
    head.children[1].textContent = money(o.total, o.currency);
    card.appendChild(head);

    // status (processing / shipped / refunded …) + tracking if there is one
    const status = document.createElement("p");
    status.className = "account-order-status";
    status.textContent = "status: " + (o.status || "processing");
    if (o.tracking) {
      status.append(" · tracking: ");
      if (/^https?:\/\//i.test(o.tracking)) {
        const t = document.createElement("a");
        t.href = o.tracking;
        t.target = "_blank";
        t.rel = "noopener";
        t.textContent = "track package";
        status.appendChild(t);
      } else {
        status.append(o.tracking);
      }
    }
    card.appendChild(status);

    const list = document.createElement("ul");
    list.className = "account-order-items";
    o.items.forEach((it) => {
      const li = document.createElement("li");
      li.className = "account-order-item";
      const bits = [it.size, it.color].filter(Boolean).join(" · ");

      // photo: by product number, or (older orders) matched by name + colour
      let id = it.id;
      if (!id && productsById) {
        const hit = Object.values(productsById).find((r) =>
          (r["Title"] || "") === it.name && (!it.color || (r["ColorDescription"] || "") === it.color));
        if (hit) id = hit["UniqueID"];
      }
      if (id) {
        const a = document.createElement("a");
        a.className = "account-order-thumb";
        a.href = "product.html?id=" + encodeURIComponent(id);
        const img = document.createElement("img");
        img.src = window.REFProducts.imagePath(id, 1);
        img.alt = it.name;
        img.loading = "lazy";
        img.addEventListener("error", () => a.remove(), { once: true });
        // flips to the back (photo 2) on hover, like the common hall
        const back = document.createElement("img");
        back.className = "account-order-back";
        back.src = window.REFProducts.imagePath(id, 2);
        back.alt = "";
        back.setAttribute("aria-hidden", "true");
        back.loading = "lazy";
        back.addEventListener("error", () => back.remove(), { once: true });
        a.append(img, back);
        li.appendChild(a);
      }
      const text = document.createElement("span");
      text.textContent = `${it.quantity} × ${it.name}` + (bits ? ` — ${bits}` : "");
      li.appendChild(text);
      list.appendChild(li);
    });
    card.appendChild(list);

    const ref = document.createElement("p");
    ref.className = "account-order-ref";
    ref.textContent = "order " + o.ref;
    card.appendChild(ref);

    box.appendChild(card);
  });
}

async function loadOrders() {
  const box = $("orders");
  box.innerHTML = "";
  try {
    const token = await acct.getIdToken();
    const res = await fetch(ORDERS_URL, { headers: { Authorization: "Bearer " + token } });
    if (!res.ok) throw new Error("HTTP " + res.status);
    const data = await res.json();
    if (!productsById) {
      try {
        const rows = await window.REFProducts.loadProducts();
        productsById = Object.fromEntries(rows.map((r) => [r["UniqueID"], r]));
      } catch { productsById = {}; }
    }
    renderOrders(data.orders || []);
  } catch (e) {
    console.error("[account] orders", e);
    box.innerHTML = '<p class="account-note">No orders.</p>'; // couldn't load → no error message
  }
}

// ----- favorites -----
let productsById = null;
let stockCache = null;

// Add one of this item, in this size, to the bag (same rules as the product page)
function addToBag(row, size, remaining) {
  let cart;
  try {
    cart = JSON.parse(localStorage.getItem("ref_cart") || "[]");
    if (!Array.isArray(cart)) cart = [];
  } catch { cart = []; }

  const priceId = row["StripePriceId"] || "";
  const inBag = cart.filter((it) => it.priceId === priceId)
    .reduce((n, it) => n + (Number(it.quantity) || 1), 0);
  if (inBag + 1 > remaining) {
    return remaining <= 0 ? "sold out." : `only ${remaining} left — your bag already has ${inBag}.`;
  }

  const color = row["ColorDescription"] || "";
  const existing = cart.find((it) => it.priceId === priceId && it.size === size && (it.color || "") === color);
  if (existing) existing.quantity = (existing.quantity || 1) + 1;
  else cart.push({
    id: row["UniqueID"] || "",
    priceId,
    title: row["Title"] || "",
    displayPrice: row["Price"] || "",
    file: window.REFProducts.cartImageFile(row["UniqueID"]),
    size,
    color,
    colorCode: "",
    quantity: 1,
  });
  localStorage.setItem("ref_cart", JSON.stringify(cart));
  if (window.refCart) {
    if (typeof window.refCart.render === "function") window.refCart.render();
    if (typeof window.refCart.openPanelTemporarily === "function") window.refCart.openPanelTemporarily(3000);
  }
  return "";
}

function availableSizes(row) {
  const P = window.REFProducts;
  return P.SIZE_ORDER.filter((size) => {
    const col = Object.keys(row).find((k) => P.normSize(k) === size);
    const v = col ? (row[col] || "").trim() : "";
    return v && v !== "0";
  });
}

async function renderFavorites(ids) {
  const box = $("favorites");
  if (!box) return;
  if (!ids.length) {
    box.innerHTML = '<p class="account-note">No saved items.</p>';
    return;
  }
  if (!productsById) {
    try {
      const rows = await window.REFProducts.loadProducts();
      productsById = Object.fromEntries(rows.map((r) => [r["UniqueID"], r]));
    } catch { productsById = {}; }
  }
  if (!stockCache) stockCache = window.REFProducts.loadStock().catch(() => ({}));
  const stock = await stockCache;

  box.innerHTML = "";
  ids.forEach((id) => {
    const row = productsById[id];
    if (!row) return; // item no longer in the shop
    const href = "product.html?id=" + encodeURIComponent(id);
    const color = (row["ColorDescription"] || "").trim();
    const name = [row["Title"], (row["StyleCode"] || "").replace(/_/g, " "), color ? `[${color}]` : ""]
      .filter(Boolean).join(" ");
    const remaining = window.REFProducts.remainingFor(stock, row);
    const sizes = availableSizes(row);

    const card = document.createElement("article");
    card.className = "account-fav";

    // photo — flips to the back (photo 2) on hover, like the common hall
    const media = document.createElement("a");
    media.className = "account-fav-media";
    media.href = href;
    const img = document.createElement("img");
    img.src = window.REFProducts.imagePath(id, 1);
    img.alt = name;
    img.loading = "lazy";
    const back = document.createElement("img");
    back.className = "account-fav-back";
    back.src = window.REFProducts.imagePath(id, 2);
    back.alt = "";
    back.setAttribute("aria-hidden", "true");
    back.loading = "lazy";
    back.addEventListener("error", () => back.remove(), { once: true });
    media.append(img, back);

    // name + bookmark on one row
    const head = document.createElement("div");
    head.className = "account-fav-row";
    const label = document.createElement("a");
    label.className = "account-fav-name";
    label.href = href;
    label.textContent = name;
    head.append(label, window.refFavorites.heartButton(id));

    const price = document.createElement("div");
    price.className = "account-fav-price";
    window.REFProducts.renderPrice(price, row);

    // ADD → pick a size → into the bag
    const add = document.createElement("button");
    add.type = "button";
    add.className = "account-fav-add";
    const soldOut = remaining <= 0 || !sizes.length;
    add.textContent = soldOut ? "SOLD OUT" : "ADD";
    add.disabled = soldOut;

    const picker = document.createElement("div");
    picker.className = "account-fav-sizes";
    picker.hidden = true;
    const msg = document.createElement("p");
    msg.className = "account-fav-msg";

    sizes.forEach((size) => {
      const b = document.createElement("button");
      b.type = "button";
      b.textContent = size;
      b.addEventListener("click", () => {
        const err = addToBag(row, size, remaining);
        msg.textContent = err || `added ${size} to bag.`;
        if (!err) {
          picker.hidden = true;
          add.hidden = false;
        }
      });
      picker.appendChild(b);
    });

    add.addEventListener("click", () => {
      msg.textContent = "";
      add.hidden = true;
      picker.hidden = false;
    });

    card.append(media, head, price, add, picker, msg);
    box.appendChild(card);
  });
  if (!box.children.length) {
    box.innerHTML = '<p class="account-note">No saved items.</p>';
  }
}
window.refFavorites.onChange((ids) => {
  if (!$("acctSignedIn").hidden) renderFavorites(ids);
});

// ----- react to sign in / out -----
if (!acct.configured) {
  showPanel("acctOff");
} else {
  acct.onChange((user) => {
    if (!user) {
      showPanel("acctSignedOut");
      if (location.hash === "#signup") showTab("signup");
      if (new URLSearchParams(location.search).get("next")) {
        const note = $("acctWhy");
        if (note) note.hidden = false;
      }
      return;
    }
    // came here from a heart (account.html?next=…) → save it, then go back
    const next = new URLSearchParams(location.search).get("next");
    // a page on this site: "product.html?id=101", or "product?id=101" (Neocities drops .html)
    if (next && /^[\w-]+(\.html)?([?#].*)?$/.test(next)) {
      const back = () => location.replace(next);
      if (window.refFavorites.synced) back();
      else {
        window.addEventListener("ref-favorites-synced", back, { once: true });
        setTimeout(back, 4000); // don't strand them if saving is slow
      }
      $("acctLoading").hidden = false;
      $("acctSignedOut").hidden = true;
      return;
    }
    $("acctName").textContent = (user.displayName || acct.firstName() || "").toUpperCase();
    $("acctEmail").textContent = user.email || "";
    showPanel("acctSignedIn");
    renderFavorites(window.refFavorites.list());
    loadOrders();
  });
}
