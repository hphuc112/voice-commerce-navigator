// Products page: product grid, search, add to cart, and page voice commands

const productList = document.getElementById("productList");
const searchInput = document.getElementById("searchInput");
const resultsMeta = document.getElementById("resultsMeta");
const noResults = document.getElementById("noResults");
const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

let catalog = [];

// === Product Grid ===
fetch("./backend/products.json")
  .then((res) => {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  })
  .then((products) => {
    catalog = products;
    productList.replaceChildren(...products.map(createCard));
    applySearch();
    openLinkedSearch();
  })
  .catch((err) => {
    console.error("Error loading products:", err);
    resultsMeta.textContent = "Couldn't load products. Please refresh the page.";
  });

function createCard(product, index) {
  const card = document.createElement("article");
  card.className = "product-card";
  card.dataset.productId = product.id;
  card.dataset.words = toWords(`${product.name} ${product.keywords.join(" ")}`).join(" ");
  card.dataset.price = product.priceCents / 100;
  card.innerHTML = `
    <div class="product-media"><img loading="lazy" /></div>
    <span class="product-number" title="Say this number">${index + 1}</span>
    <div class="product-body">
      <h3 class="product-name"></h3>
      <p class="product-price">${CartStore.formatPrice(product.priceCents / 100)}</p>
      <div class="product-actions">
        <select class="select quantity-select">
          ${[1, 2, 3, 4, 5].map((n) => `<option value="${n}">${n}</option>`).join("")}
        </select>
        <button type="button" class="btn btn-primary add-to-cart">${Icons.plus}<span>Add</span></button>
      </div>
    </div>`;

  const img = card.querySelector("img");
  img.src = product.image;
  img.alt = product.name;
  card.querySelector(".product-name").textContent = product.name;

  const select = card.querySelector(".quantity-select");
  select.setAttribute("aria-label", `Quantity of ${product.name}`);
  card
    .querySelector(".add-to-cart")
    .addEventListener("click", () => addProduct(product, +select.value, card));

  return card;
}

// === Search ===
// Badges are renumbered so the number on screen is always the one to say.
searchInput.addEventListener("input", applySearch);

const FILLER_WORDS = new Set(
  "a an the some any for me my with and or in of that are is cost costs priced please product products item items thing things under below over above between".split(" ")
);

// Lowercase words without apostrophes or a plural "s": "Men's Shoes" → men, shoe
function toWords(text) {
  return text
    .toLowerCase()
    .replace(/['’]/g, "")
    .split(/[^a-z0-9]+/)
    .filter(Boolean)
    .map((word) => (/[^s]s$/.test(word) ? word.slice(0, -1) : word));
}

const AMOUNT = `\\$?${Voice.NUMBER.replace("\\d+", "\\d+(?:\\.\\d+)?")}(?: dollars| bucks)?(?!\\w)`;
const PRICE_FILTERS = [
  [`(?:between|from) ${AMOUNT} (?:and|to) ${AMOUNT}`, (price, min, max) => price >= min && price <= max],
  [`(?:under|below|less than|cheaper than) ${AMOUNT}`, (price, max) => price < max],
  [`(?:up to|at most) ${AMOUNT}`, (price, max) => price <= max],
  [`(?:over|above|more than) ${AMOUNT}`, (price, min) => price > min],
  [`at least ${AMOUNT}`, (price, min) => price >= min],
].map(([source, test]) => ({ pattern: new RegExp(`\\b${source}`), test }));

// Splits "men's shoes under $40" into words to find and price checks to pass
function parseQuery(query) {
  let rest = query.toLowerCase();
  const priceChecks = [];
  for (const { pattern, test } of PRICE_FILTERS) {
    rest = rest.replace(pattern, (_, ...groups) => {
      const amounts = groups
        .filter((group) => typeof group === "string")
        .slice(0, test.length - 1)
        .map((amount) => Number(amount) || Voice.parseNumber(amount));
      priceChecks.push((price) => test(price, ...amounts));
      return " ";
    });
  }
  const words = rest
    .split(/\s+/)
    .filter((word) => !FILLER_WORDS.has(word))
    .flatMap(toWords);
  return { words, priceChecks };
}

// Whole words win, so "pans" doesn't bring up pants. A word nobody has in full
// matches by its beginning, which also covers half-typed searches.
function wordMatcher(word, cards) {
  const has = (card, test) => card.dataset.words.split(" ").some(test);
  const exact = (card) => has(card, (w) => w === word);
  if (cards.some(exact)) return exact;
  return (card) => has(card, (w) => w.startsWith(word) || (word.length > 3 && w.includes(word)));
}

function applySearch() {
  const term = searchInput.value.trim();
  const cards = [...productList.children];
  const { words, priceChecks } = parseQuery(term);
  const matchers = words.map((word) => wordMatcher(word, cards));
  let shown = 0;

  for (const card of cards) {
    card.hidden = !(
      matchers.every((matches) => matches(card)) &&
      priceChecks.every((check) => check(Number(card.dataset.price)))
    );
    if (!card.hidden) card.querySelector(".product-number").textContent = ++shown;
  }

  noResults.hidden = shown > 0 || catalog.length === 0;
  resultsMeta.textContent = term
    ? `${shown} of ${catalog.length} products match “${term}”`
    : `${catalog.length} products`;
  return shown;
}

// Runs a voice search and returns the reply
function searchFor(term) {
  searchInput.value = term;
  const shown = applySearch();
  resultsMeta.scrollIntoView({ block: "nearest" });
  return shown
    ? `Showing ${shown} result${shown === 1 ? "" : "s"} for “${term}”.`
    : { error: true, text: `Nothing matches “${term}”. Say "show all" to reset.` };
}

// A search spoken on another page arrives as products.html?q=shoes
function openLinkedSearch() {
  const term = new URLSearchParams(window.location.search).get("q");
  if (!term) return;
  history.replaceState(null, "", window.location.pathname);
  const result = searchFor(term);
  Voice.say(result.text ?? result, result.error ? "warn" : "ok");
}

function getVisibleCards() {
  return [...productList.children].filter((card) => !card.hidden);
}

// === Add to Cart ===
function addProduct(product, quantity, card) {
  CartStore.add(
    {
      id: product.id,
      name: product.name,
      image: product.image,
      price: product.priceCents / 100,
    },
    quantity
  );

  card.classList.remove("is-added");
  void card.offsetWidth; // restart the animation
  card.classList.add("is-added");
  setTimeout(() => card.classList.remove("is-added"), 1600);

  CartDrawer.open(product.id);
}

// === Voice Commands ===
// productNumber is the badge number of a currently visible product
function addVisibleProduct(productNumber, qty) {
  const cards = getVisibleCards();
  const card = cards[productNumber - 1];

  if (!card) {
    return {
      error: true,
      text: `There's no product ${productNumber} on screen (showing ${cards.length}).`,
    };
  }
  if (!(qty >= 1 && qty <= 5)) {
    return { error: true, text: "Quantity must be between 1 and 5." };
  }

  const product = catalog.find((p) => p.id === card.dataset.productId);
  card.scrollIntoView({ block: "nearest", behavior: reducedMotion ? "auto" : "smooth" });
  addProduct(product, qty, card);

  return `Added ${qty} × ${product.name}.`;
}

// "search for headphones", "show me shoes under $35"
Voice.register({
  hint: "search for shoes",
  patterns: Voice.SEARCH_PATTERNS,
  handler: ([, term]) => searchFor(term),
});

// "show all", "clear search"
Voice.register({
  patterns: [
    /^show(?: me)? (?:all(?: the)?(?: products)?|everything)$/,
    /^(?:clear|reset)(?: the)? search$/,
  ],
  handler: () => {
    searchInput.value = "";
    applySearch();
    return "Showing all products.";
  },
});

// "add 1 quantity 2", "add product three", "adding product number 2 quantity
// four", "add 5 to my cart", and the compact "a1q2". Quantity defaults to 1.
Voice.register({
  hint: "add 1 quantity 2",
  patterns: [
    new RegExp(
      `^(?:add|adding) (?:product |item )?(?:number )?${Voice.NUMBER}` +
        `(?: (?:quantity |q ?)?${Voice.NUMBER})?(?: to (?:my |the )?cart)?$`
    ),
    /^(?:a|add) ?(\d+)(?: ?(?:quantity|q) ?| )(\d+)$/,
  ],
  handler: ([, product, quantity]) =>
    addVisibleProduct(
      Voice.parseNumber(product),
      quantity ? Voice.parseNumber(quantity) : 1
    ),
});

// "close", "close cart" (the drawer, not a page change)
Voice.register({
  patterns: [/^close(?: the)?(?: cart| drawer| preview)?$/],
  handler: () =>
    CartDrawer.close() ? "Closed." : { error: true, text: "Nothing to close." },
});
