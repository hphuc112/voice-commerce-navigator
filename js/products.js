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
  })
  .catch((err) => {
    console.error("Error loading products:", err);
    resultsMeta.textContent = "Couldn't load products. Please refresh the page.";
  });

function createCard(product, index) {
  const card = document.createElement("article");
  card.className = "product-card";
  card.dataset.productId = product.id;
  card.dataset.keywords = product.keywords.join(" ");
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

function applySearch() {
  const term = searchInput.value.trim().toLowerCase();
  let shown = 0;

  for (const card of productList.children) {
    const haystack = `${card.dataset.keywords} ${
      card.querySelector(".product-name").textContent
    }`.toLowerCase();
    card.hidden = !haystack.includes(term);
    if (!card.hidden) card.querySelector(".product-number").textContent = ++shown;
  }

  noResults.hidden = shown > 0 || catalog.length === 0;
  resultsMeta.textContent = term
    ? `${shown} of ${catalog.length} products match “${term}”`
    : `${catalog.length} products`;
  return shown;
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

// "search for headphones"
Voice.register({
  hint: "search for shoes",
  patterns: [/^search for (.+)$/],
  handler: ([, term]) => {
    searchInput.value = term;
    const shown = applySearch();
    return shown
      ? `Showing ${shown} result${shown === 1 ? "" : "s"} for “${term}”.`
      : { error: true, text: `Nothing matches “${term}”. Say "show all" to reset.` };
  },
});

// "show all", "clear search"
Voice.register({
  patterns: [/^(?:show all(?: products)?|clear search|reset search)$/],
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
