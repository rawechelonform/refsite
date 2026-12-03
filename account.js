// account.js — REF shop accounts (Firebase Auth, email + password)
//
// Loaded on every page by menubar.js. Keeps the menubar's SIGN IN cell in sync
// (shows the user's first name when signed in) and exposes window.refAccount
// for the account page and the bag (checkout links orders to the account).

import { firebaseConfig } from "./firebase-config.js?v=1";

const SDK = "https://www.gstatic.com/firebasejs/10.12.0/";
const listeners = new Set();
let current = null;   // signed-in user, or null
let ready = false;    // first auth state has arrived
let api = null;       // firebase-auth functions + auth instance

function firstName(user) {
  const name = (user && (user.displayName || "").trim()) || "";
  if (name) return name.split(/\s+/)[0];
  return user && user.email ? user.email.split("@")[0] : "";
}

// pixel person (head ring + shoulders)
const PERSON_ICON = (() => {
  // 13×13 grid drawn at 9px → thinner lines, closer to the menubar font
  const rows = [
    "....#####....",
    "...#.....#...",
    "...#.....#...",
    "...#.....#...",
    "...#.....#...",
    "....#####....",
    "....#...#....",
    "...#.....#...",
    "..#.......#..",
    ".#.........#.",
    "#...........#",
    "#...........#",
    "#############",
  ];
  let r = "";
  rows.forEach((row, y) => [...row].forEach((c, x) => {
    if (c === "#") r += `<rect x="${x}" y="${y}" width="1" height="1" fill="currentColor"/>`;
  }));
  return `<svg class="acct-icon" viewBox="0 0 13 13" aria-hidden="true">${r}</svg>`;
})();

// Show the icon instead of the name when the name doesn't fit its cell
function fitAccountLinks() {
  document.querySelectorAll("[data-account-link].is-signed-in").forEach((a) => {
    a.classList.remove("name-overflows");
    if (a.scrollWidth > a.clientWidth + 1) a.classList.add("name-overflows");
  });
}
window.addEventListener("resize", () => requestAnimationFrame(fitAccountLinks));
if (document.fonts && document.fonts.ready) document.fonts.ready.then(fitAccountLinks);

function updateMenubar() {
  document.querySelectorAll("[data-account-link]").forEach((a) => {
    if (current) {
      const n = firstName(current);
      // name, plus a pixel person icon that replaces it when the name
      // doesn't fit (phones) — see fitAccountLinks()
      a.innerHTML = '<span class="acct-name"></span>' + PERSON_ICON;
      a.querySelector(".acct-name").textContent = n;
      a.title = "Account — " + (current.displayName || current.email || "");
      a.setAttribute("aria-label", "Account: " + n);
      a.classList.add("is-signed-in");
    } else {
      a.textContent = "SIGN IN";
      a.classList.remove("name-overflows");
      a.title = "Sign in";
      a.removeAttribute("aria-label");
      a.classList.remove("is-signed-in");
    }
  });
  requestAnimationFrame(fitAccountLinks);
}

function emit() {
  updateMenubar();
  listeners.forEach((fn) => { try { fn(current); } catch (e) { console.error(e); } });
}

const configured = !!(firebaseConfig && firebaseConfig.apiKey);

const ready$ = (async () => {
  if (!configured) { ready = true; emit(); return; }
  const [{ initializeApp }, auth] = await Promise.all([
    import(SDK + "firebase-app.js"),
    import(SDK + "firebase-auth.js"),
  ]);
  const app = initializeApp(firebaseConfig);
  const instance = auth.getAuth(app);
  api = { ...auth, auth: instance, app };
  await new Promise((resolve) => {
    auth.onAuthStateChanged(instance, (user) => {
      current = user;
      ready = true;
      emit();
      resolve();
    });
  });
})().catch((e) => { console.error("[account] init failed", e); ready = true; emit(); });

function need() {
  if (!configured) throw new Error("Sign-in isn't set up yet.");
  if (!api) throw new Error("Still loading — try again in a second.");
  return api;
}

function friendly(e) {
  const map = {
    "auth/invalid-email": "INVALID EMAIL ADDRESS.",
    "auth/user-not-found": "NO ACCOUNT WITH THAT EMAIL.",
    "auth/wrong-password": "INCORRECT PASSWORD.",
    "auth/invalid-credential": "INVALID EMAIL OR PASSWORD.",
    "auth/email-already-in-use": "EMAIL ALREADY REGISTERED. TRY SIGNING IN.",
    "auth/weak-password": "PASSWORD TOO WEAK — MIN 6 CHARACTERS.",
    "auth/missing-password": "ENTER A PASSWORD.",
    "auth/too-many-requests": "TOO MANY TRIES. WAIT A MINUTE AND TRY AGAIN.",
    "auth/network-request-failed": "NETWORK ERROR. CHECK YOUR CONNECTION.",
  };
  return map[e && e.code] || (e && e.message) || "SOMETHING WENT WRONG.";
}

window.refAccount = {
  configured,
  get user() { return current; },
  get ready() { return ready; },
  get app() { return api ? api.app : null; }, // Firebase app (favorites.js uses it for Firestore)
  whenReady: () => ready$,
  firstName: () => firstName(current),
  friendlyError: friendly,

  onChange(fn) {
    listeners.add(fn);
    if (ready) fn(current);
    return () => listeners.delete(fn);
  },

  // ID token for the backend (proves who is signed in). null when signed out.
  async getIdToken() {
    await ready$;
    return current ? current.getIdToken() : null;
  },

  // remember = true → stay signed in on this device until they sign out
  // remember = false → signed out when the browser tab/window closes
  async signIn(email, password, remember = true) {
    const a = need();
    await a.setPersistence(a.auth, remember ? a.browserLocalPersistence : a.browserSessionPersistence);
    await a.signInWithEmailAndPassword(a.auth, email, password);
  },

  async signUp(name, email, password) {
    const a = need();
    const cred = await a.createUserWithEmailAndPassword(a.auth, email, password);
    if (name) {
      await a.updateProfile(cred.user, { displayName: name });
      await cred.user.reload();
      current = a.auth.currentUser;
      emit();
    }
  },

  async resetPassword(email) {
    const a = need();
    await a.sendPasswordResetEmail(a.auth, email);
  },

  async signOut() {
    const a = need();
    await a.signOut(a.auth);
  },
};

// menubar is injected after page load — fill it in whenever it (re)appears
window.addEventListener("ref-menubar-ready", updateMenubar);
updateMenubar();
