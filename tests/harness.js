// Loads a page's own scripts, in the order its HTML lists them, against a
// minimal fake DOM. Commands can then be run exactly as if they were spoken.

const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const read = (file) => fs.readFileSync(path.join(root, file), "utf8");

class FakeElement {
  constructor() {
    this.children = [];
    this.dataset = {};
    this.style = { setProperty() {} };
    this.classList = { add() {}, remove() {}, toggle() {}, contains: () => false };
    this.textContent = "";
    this.value = "";
    this.hidden = false;
    this.found = new Map();
  }
  // The same selector always returns the same element, so state sticks
  querySelector(selector) {
    if (!this.found.has(selector)) this.found.set(selector, new FakeElement());
    return this.found.get(selector);
  }
  querySelectorAll() {
    return [];
  }
  replaceChildren(...children) {
    this.children = children;
  }
  appendChild(child) {
    this.children.push(child);
  }
  addEventListener() {}
  setAttribute() {}
  scrollIntoView() {}
  focus() {}
  after() {}
  remove() {}
  insertBefore() {}
  requestSubmit() {}
  checkValidity() {
    return true;
  }
}

function fakeStorage(initial = {}) {
  const data = new Map(Object.entries(initial));
  return {
    getItem: (key) => data.get(key) ?? null,
    setItem: (key, value) => data.set(key, String(value)),
    removeItem: (key) => data.delete(key),
  };
}

/**
 * @param {string} page e.g. "cart.html"
 * @param {{ cart?: object[], signedIn?: boolean, search?: string }} [options]
 */
async function loadPage(page, { cart = [], signedIn = true, search = "" } = {}) {
  const document = new FakeElement();
  const html = read(page);
  document.getElementById = (id) =>
    html.includes(`id="${id}"`) ? document.querySelector(`#${id}`) : null;
  document.createElement = () => new FakeElement();
  document.body = new FakeElement();

  const window = {
    location: { pathname: `/${page}`, search, href: page },
    addEventListener() {},
    matchMedia: () => ({ matches: true }),
    scrolls: [],
    scrollBy: (options) => window.scrolls.push(options.top),
    scrollTo: (options) => window.scrolls.push(options.top),
    innerHeight: 800,
    print() {},
  };

  const context = vm.createContext({
    window,
    document,
    location: window.location,
    history: { replaceState() {} },
    localStorage: fakeStorage({
      vcn2_cartItems: JSON.stringify(cart),
      ...(signedIn && { vcn2_currentUser: JSON.stringify({ id: "demo", firstName: "Demo" }) }),
    }),
    sessionStorage: fakeStorage(),
    fetch: async (url) => ({ ok: true, json: async () => JSON.parse(read(url)) }),
    console,
    setTimeout: () => 0,
    clearTimeout() {},
    queueMicrotask,
    URLSearchParams,
  });

  const scripts = [...html.matchAll(/<script src="([^"]+)"/g)]
    .map((match) => match[1])
    // The header and dock markup need a real DOM; the engine only needs the dock
    .filter((src) => src !== "js/layout.js");
  for (const src of scripts) vm.runInContext(read(src), context, { filename: src });
  await new Promise(setImmediate); // let the product list load

  const evaluate = (code) => vm.runInContext(code, context);
  const dock = document.querySelector("[data-voice-dock]");
  const reply = dock.querySelector("[data-voice-reply]");

  return {
    window,
    evaluate,
    cart: () => evaluate("CartStore.items()"),
    chips: () => dock.querySelector("[data-voice-chips]").children.map((c) => c.textContent),
    href: () => window.location.href,
    /** Runs a command as if spoken; returns the reply and whether it worked */
    say(text) {
      reply.textContent = "";
      reply.dataset.tone = "";
      window.Voice.run(text);
      return { text: reply.textContent, ok: reply.dataset.tone !== "warn" };
    },
  };
}

module.exports = { loadPage, read };
