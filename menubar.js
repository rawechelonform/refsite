// menubar.js — puts the shared menubar (menubar.html) into every page's
// [data-menubar] slot, marks the current page, then loads accounts.
//
// After changing menubar.html, bump the ?v= below (and in each page's
// menubar.js?v= tag) — the deploy also stamps a fresh one on every push.

(function () {
  async function injectMenu() {
    const slot = document.querySelector('[data-menubar]');
    if (!slot) return;

    try {
      const res = await fetch('menubar.html?v=mb33');
      if (!res.ok) return;

      const tmp = document.createElement('div');
      tmp.innerHTML = (await res.text()).trim();
      const menuRoot = tmp.querySelector('.top-margin') || tmp.firstElementChild;
      if (menuRoot) slot.replaceWith(menuRoot);

      markCurrentPage();

      // 🔔 Tell other scripts (like cart.js) that the menubar is ready
      window.dispatchEvent(new Event('ref-menubar-ready'));

      // Accounts: fills in SIGN IN / the user's name (loaded once per page)
      import('./account.js?v=5').catch((e) => console.error('[menubar] account', e));
    } catch (e) {
      console.error('[menubar]', e);
    }
  }

  // "shop", "shop.html", "/shop" → "shop" (Neocities serves pages without .html)
  const pageName = (path) =>
    (path.split('?')[0].split('#')[0].split('/').pop() || 'index').replace(/\.html$/, '');

  function markCurrentPage() {
    let here = pageName(location.pathname);
    if (here === 'index') here = 'main'; // the home page alias
    document.querySelectorAll('.menu a.menu-link').forEach((a) => {
      const isCurrent = pageName(a.getAttribute('href') || '') === here;
      a.classList.toggle('is-current', isCurrent);
      if (isCurrent) a.setAttribute('aria-current', 'page');
      else a.removeAttribute('aria-current');
    });
  }

  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', injectMenu);
  } else {
    injectMenu();
  }
})();
