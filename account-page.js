// account-page.js — account.html: sign in / create account / forgot, and order history
import "./account.js?v=1"; // same URL menubar.js loads → shared, not loaded twice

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

wire("formSignin", ({ email, password }) => acct.signIn(email.trim(), password));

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
    box.innerHTML = '<p class="account-note">no orders yet. orders you place while signed in show up here.</p>';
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

    const list = document.createElement("ul");
    list.className = "account-order-items";
    o.items.forEach((it) => {
      const li = document.createElement("li");
      const bits = [it.size, it.color].filter(Boolean).join(" · ");
      li.textContent = `${it.quantity} × ${it.name}` + (bits ? ` — ${bits}` : "");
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
  box.innerHTML = '<p class="account-note">loading orders…</p>';
  try {
    const token = await acct.getIdToken();
    const res = await fetch(ORDERS_URL, { headers: { Authorization: "Bearer " + token } });
    if (!res.ok) throw new Error("HTTP " + res.status);
    renderOrders((await res.json()).orders || []);
  } catch (e) {
    console.error("[account] orders", e);
    box.innerHTML = '<p class="account-error">couldn\'t load your orders right now. try again later.</p>';
  }
}

// ----- react to sign in / out -----
if (!acct.configured) {
  showPanel("acctOff");
} else {
  acct.onChange((user) => {
    if (!user) {
      showPanel("acctSignedOut");
      if (location.hash === "#signup") showTab("signup");
      return;
    }
    $("acctName").textContent = (user.displayName || acct.firstName() || "").toUpperCase();
    $("acctEmail").textContent = user.email || "";
    showPanel("acctSignedIn");
    loadOrders();
  });
}
