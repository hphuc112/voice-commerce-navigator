// Renders the shared header, assistant dock, and footer, so each page's HTML
// only contains its <main>. Load it as the first script inside <body> (after
// storage-keys.js, icons.js and cart-store.js in <head>) and before
// voice-engine.js, which drives the dock.

(() => {
  const page = window.location.pathname.split("/").pop() || "index.html";
  const user = readSignedInUser();

  const navLinks = [
    { href: "index.html", label: "Home" },
    { href: "products.html", label: "Products" },
    { href: "cart.html", label: "Cart", badge: true },
    { href: "help.html", label: "Help" },
  ];

  function readSignedInUser() {
    const raw =
      localStorage.getItem(STORAGE_KEYS.currentUser) ||
      sessionStorage.getItem(STORAGE_KEYS.currentUser);
    try {
      return raw ? JSON.parse(raw) : null;
    } catch {
      return null;
    }
  }

  function fromHtml(html) {
    const template = document.createElement("template");
    template.innerHTML = html.trim();
    return template.content.firstElementChild;
  }

  function escapeHtml(text) {
    const div = document.createElement("div");
    div.textContent = text;
    return div.innerHTML;
  }

  function accountHtml() {
    if (!user) {
      return page === "login.html"
        ? `<a class="btn btn-secondary btn-sm" href="register.html">Create account</a>`
        : `<a class="btn btn-secondary btn-sm" href="login.html">Sign in</a>`;
    }
    const first = user.firstName ?? "";
    const initials = (first.charAt(0) + (user.lastName ?? "").charAt(0)).toUpperCase();
    return `
      <span class="avatar" aria-hidden="true">${escapeHtml(initials || "?")}</span>
      <span class="account-name">${escapeHtml(first)}</span>
      <button type="button" class="btn btn-ghost btn-sm" data-logout aria-label="Log out">${Icons.logout}<span>Log out</span></button>`;
  }

  const navHtml = navLinks
    .map(({ href, label, badge }) => {
      const current = href === page ? ' aria-current="page"' : "";
      const count = badge ? ' <span class="cart-badge" data-cart-count data-count="0">0</span>' : "";
      return `<a href="${href}"${current}>${label}${count}</a>`;
    })
    .join("");

  const skipLink = fromHtml(`<a class="skip-link" href="#main">Skip to content</a>`);

  const header = fromHtml(`
    <header class="site-header">
      <div class="container">
        <a class="brand" href="index.html" aria-label="Voice Commerce Navigator, home">
          <span class="brand-mark">${Icons.mic}</span>
          <span class="brand-text">Voice Commerce <span class="brand-muted">Navigator</span></span>
        </a>
        <nav class="site-nav" aria-label="Main">${navHtml}</nav>
        <div class="site-account">${accountHtml()}</div>
      </div>
    </header>`);

  const dock = fromHtml(`
    <section class="dock" data-voice-dock data-state="idle" aria-label="Voice assistant">
      <div class="dock-chips" data-voice-chips role="group" aria-label="Suggested commands"></div>
      <div class="dock-bar">
        <button type="button" class="mic-orb" data-voice-toggle aria-pressed="false" aria-label="Turn on voice control">
          <span class="mic-orb-ring" aria-hidden="true"></span>${Icons.mic}
        </button>
        <div class="dock-caption">
          <p class="dock-heard is-placeholder" data-voice-heard></p>
          <p class="dock-reply" data-voice-reply aria-live="polite"></p>
        </div>
        <button type="button" class="icon-btn dock-mute" data-voice-mute hidden></button>
        <span class="dock-hint"><kbd class="kbd">Space</kbd> to talk</span>
      </div>
    </section>`);

  const footer = fromHtml(`
    <footer class="site-footer">
      <div class="container">
        <p>Voice Commerce Navigator · A thesis project by <a href="https://github.com/hphuc112">hphuc112</a></p>
        <nav aria-label="Project links">
          <a href="https://github.com/hphuc112/voice-commerce-navigator">Source code</a>
          <a href="v1/index.html">v1.0 demo</a>
          <a href="https://drive.google.com/file/d/18Qc-Nd5Cza-4ciu5AfU5wTjmh1E1n-oj/view?usp=sharing">Thesis report</a>
        </nav>
      </div>
    </footer>`);

  // This script runs before <main> is parsed: the header and dock go first,
  // the footer is appended once the rest of the page exists.
  document.body.prepend(skipLink, header, dock);
  document.addEventListener("DOMContentLoaded", () => document.body.append(footer));

  header
    .querySelector("[data-logout]")
    ?.addEventListener("click", () => window.auth.logout());

  // Fade the suggestion chips while scrolling down so the dock covers less of
  // the page; they come back on scroll up.
  let lastScrollY = window.scrollY;
  window.addEventListener(
    "scroll",
    () => {
      const y = window.scrollY;
      if (Math.abs(y - lastScrollY) < 8) return;
      dock.classList.toggle("is-compact", y > lastScrollY && y > 80);
      lastScrollY = y;
      queueCoverCheck();
    },
    { passive: true }
  );

  // While voice is off, the chips also step aside when they'd sit on top of
  // something clickable. Hovering or focusing the dock brings them back.
  const chips = dock.querySelector("[data-voice-chips]");
  let coverTimer;
  function queueCoverCheck() {
    clearTimeout(coverTimer);
    coverTimer = setTimeout(() => {
      const boxes = [...chips.children].map((chip) => chip.getBoundingClientRect());
      const controls = document.querySelectorAll(
        "main a, main button, main input, main select, main summary"
      );
      const covering = [...controls].some((control) => {
        const c = control.getBoundingClientRect();
        return boxes.some(
          (b) => c.left < b.right && c.right > b.left && c.top < b.bottom && c.bottom > b.top
        );
      });
      dock.classList.toggle("is-covering", covering);
    }, 120);
  }
  // Runs when the chips render, and when the page's content or size changes
  const coverObserver = new ResizeObserver(queueCoverCheck);
  coverObserver.observe(chips);
  coverObserver.observe(document.body);
  window.addEventListener("resize", queueCoverCheck);

  // ---------- Cart badge ----------

  const cartLink = header.querySelector('a[href="cart.html"]');
  const badge = header.querySelector("[data-cart-count]");

  function updateBadge(list) {
    const count = CartStore.count(list);
    badge.textContent = count;
    badge.dataset.count = count;
    cartLink.setAttribute("aria-label", `Cart, ${count} item${count === 1 ? "" : "s"}`);
  }

  updateBadge();
  CartStore.subscribe((list) => {
    updateBadge(list);
    badge.classList.remove("bump");
    void badge.offsetWidth; // restart the animation
    badge.classList.add("bump");
  });
})();
