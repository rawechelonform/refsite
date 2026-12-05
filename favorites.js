// favorites.js — saved (bookmarked) items, by UniqueID
//
// Signed out: kept in this browser (localStorage).
// Signed in:  saved to the account in Firestore (users/<uid>.favorites), so they
//             follow the person to any device. Anything saved while signed
//             out is merged into the account at sign-in.
//
// window.refFavorites: has(id), toggle(id), list(), onChange(fn), heartButton(id) (a bookmark icon)

import "./account.js?v=5";

const SDK = "https://www.gstatic.com/firebasejs/10.12.0/";
const LOCAL_KEY = "ref_favorites";
const acct = window.refAccount;
const listeners = new Set();

let favs = new Set(acct.configured ? [] : readLocal());
let remote = null; // { db, ref, fs } when signed in and Firestore is reachable

function readLocal() {
  try {
    const v = JSON.parse(localStorage.getItem(LOCAL_KEY) || "[]");
    return Array.isArray(v) ? v.map(String) : [];
  } catch { return []; }
}
function writeLocal() {
  try { localStorage.setItem(LOCAL_KEY, JSON.stringify([...favs])); } catch {}
}
function emit() {
  document.querySelectorAll("[data-fav-id]").forEach(paintButton);
  listeners.forEach((fn) => { try { fn([...favs]); } catch (e) { console.error(e); } });
}

// ----- account sync -----
async function connect(user) {
  remote = null;
  if (!user || !acct.app) return;
  try {
    const fs = await import(SDK + "firebase-firestore.js");
    const db = fs.getFirestore(acct.app);
    const ref = fs.doc(db, "users", user.uid);
    // give up after a few seconds (e.g. database not set up) → device copy only
    const snap = await Promise.race([
      fs.getDoc(ref),
      new Promise((_, no) => setTimeout(() => no(new Error("favorites sync timed out")), 5000)),
    ]);
    const saved = (snap.exists() && Array.isArray(snap.data().favorites)) ? snap.data().favorites.map(String) : [];
    const local = [...favs];
    favs = new Set([...saved, ...local]);
    remote = { fs, ref };
    let pending = null;
    try { pending = sessionStorage.getItem(PENDING_KEY); sessionStorage.removeItem(PENDING_KEY); } catch {}
    if (pending && !favs.has(pending)) { favs.add(pending); local.push(pending); }
    // push anything saved while signed out up to the account
    if (local.some((id) => !saved.includes(id))) {
      await fs.setDoc(ref, { favorites: [...favs], updated: fs.serverTimestamp() }, { merge: true });
    }
    writeLocal();
    emit();
  } catch (e) {
    console.warn("[favorites] account sync unavailable, using this device only", e);
    favs = new Set([...favs, ...readLocal()]);
    emit();
    // still honour a bookmark tapped before signing in
    try {
      const pending = sessionStorage.getItem(PENDING_KEY);
      if (pending) { sessionStorage.removeItem(PENDING_KEY); favs.add(pending); writeLocal(); emit(); }
    } catch {}
  }
  synced = true;
  window.dispatchEvent(new Event("ref-favorites-synced"));
}
let synced = false;

let wasSignedIn = false;
if (acct.configured) {
  acct.onChange((user) => {
    if (!user) {
      remote = null;
      // favorites belong to the account → nothing is saved when signed out
      // (and the device copy is cleared so the next person doesn't see them)
      favs = new Set();
      writeLocal();
      wasSignedIn = false;
      emit();
    } else {
      wasSignedIn = true;
      // show what this device has straight away; the account copy merges in
      favs = new Set([...favs, ...readLocal()]);
      emit();
      connect(user);
    }
  });
}

// ----- public -----
function has(id) { return favs.has(String(id)); }

const PENDING_KEY = "ref_pending_fav";

// Not signed in → send them to sign in; the item is saved once they're back.
function goSignIn(id) {
  try { sessionStorage.setItem(PENDING_KEY, String(id)); } catch {}
  const next = location.pathname.split("/").pop() + location.search + location.hash;
  location.href = "account.html?next=" + encodeURIComponent(next || "shop.html");
}

async function toggle(id) {
  id = String(id);
  if (acct.configured && !acct.user) { goSignIn(id); return false; }
  const on = !favs.has(id);
  on ? favs.add(id) : favs.delete(id);
  writeLocal();
  emit();
  if (remote) {
    const { fs, ref } = remote;
    try {
      await fs.setDoc(ref, {
        favorites: on ? fs.arrayUnion(id) : fs.arrayRemove(id),
        updated: fs.serverTimestamp(),
      }, { merge: true });
    } catch (e) {
      console.warn("[favorites] couldn't save to account", e);
    }
  }
  return on;
}

// ----- the bookmark icon -----
// A plain ribbon shape. Not saved: thin outline. Saved: filled in.
const BOOKMARK = "M2.5 1.5h9v10l-4.5-3-4.5 3z";

function paintButton(btn) {
  const on = has(btn.dataset.favId);
  btn.classList.toggle("is-fav", on);
  btn.setAttribute("aria-pressed", on ? "true" : "false");
  btn.setAttribute("aria-label", on ? "Saved — remove from favorites" : "Save to favorites");
  btn.title = on ? "Saved" : "Save";
  const path = btn.querySelector("path");
  path.setAttribute("fill", on ? "currentColor" : "none");
}

function heartButton(id) {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "fav-heart";
  btn.dataset.favId = String(id);
  btn.innerHTML =
    '<svg viewBox="0 0 14 13" width="13" height="12" aria-hidden="true">' +
    '<path d="' + BOOKMARK + '" stroke="currentColor" stroke-width="1.2" stroke-linejoin="round"/></svg>';
  btn.addEventListener("click", (e) => {
    e.preventDefault();
    e.stopPropagation(); // don't open the product when tapping the bookmark
    toggle(id);
  });
  btn.addEventListener("keydown", (e) => e.stopPropagation()); // Enter/Space on a card opens it
  paintButton(btn);
  return btn;
}

window.refFavorites = {
  has, toggle, heartButton,
  get synced() { return synced; },
  list: () => [...favs],
  onChange(fn) { listeners.add(fn); fn([...favs]); return () => listeners.delete(fn); },
};
window.dispatchEvent(new Event("ref-favorites-ready"));
