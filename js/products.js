// Products page: product grid, search, cart count, and page voice commands

let catalog = [];

// === Product Grid Generation ===
fetch("./backend/products.json") // ① Adjust path to match your folder structure
  .then((res) => {
    if (!res.ok) throw new Error(`HTTP ${res.status}`);
    return res.json();
  })
  .then((products) => {
    catalog = products;
    const productList = document.getElementById("productList");
    // Clear existing products
    productList.innerHTML = "";

    products.forEach((product, index) => {
      const card = document.createElement("div");
      card.className = "product-item";
      card.dataset.productId = product.id;
      card.dataset.keywords = product.keywords.join(" ");

      // Number badge
      const numberBadge = document.createElement("div");
      numberBadge.className = "product-number";
      numberBadge.textContent = index + 1; // Show 1-based index
      card.appendChild(numberBadge);

      // — Image Wrapper + <img> —
      const imgWrapper = document.createElement("div");
      imgWrapper.className = "product-img-wrapper";

      const img = new Image();
      img.className = "product-img";
      img.src = product.image;
      img.alt = product.name;

      imgWrapper.appendChild(img);
      card.appendChild(imgWrapper);

      // — Name & Price —
      const nameEl = document.createElement("h3");
      nameEl.className = "product-name";
      nameEl.textContent = product.name;
      card.appendChild(nameEl);

      const priceEl = document.createElement("p");
      priceEl.className = "product-price";
      priceEl.textContent = `$${(product.priceCents / 100).toFixed(2)}`;
      card.appendChild(priceEl);

      // — Quantity & Add to Cart —
      const controls = document.createElement("div");
      controls.className = "product-controls";

      const select = document.createElement("select");
      select.className = "quantity-select";
      [1, 2, 3, 4, 5].forEach((n) => {
        const opt = document.createElement("option");
        opt.value = n;
        opt.textContent = n;
        select.appendChild(opt);
      });
      controls.appendChild(select);

      const btn = document.createElement("button");
      btn.className = "add-to-cart";
      btn.textContent = "Add to Cart";
      btn.addEventListener("click", () =>
        addToCart(product.id, +select.value, product)
      );
      controls.appendChild(btn);

      card.appendChild(controls);

      productList.appendChild(card);
    });

    // Initialize search now that products exist in the DOM
    initSearch();
  })
  .catch((err) => console.error("Error loading products:", err));

// === Search ===
// Badges are renumbered so the number on screen is the number to say.
function initSearch() {
  const searchInput = document.getElementById("searchInput");

  searchInput.addEventListener("input", () => {
    const term = searchInput.value.trim().toLowerCase();
    let visibleNumber = 0;

    document.querySelectorAll(".product-item").forEach((card) => {
      const searchContent = [
        card.dataset.keywords,
        card.querySelector(".product-name").textContent,
      ]
        .join(" ")
        .toLowerCase();

      const visible = searchContent.includes(term);
      card.style.display = visible ? "" : "none";
      if (visible) {
        card.querySelector(".product-number").textContent = ++visibleNumber;
      }
    });
  });
}

function getVisibleCards() {
  return Array.from(document.querySelectorAll(".product-item")).filter(
    (card) => card.style.display !== "none"
  );
}

// === Cart Count Logic ===
const cartCountElement = document.getElementById("cartCount");
// Read initial count (default 0)
let cartCount = parseInt(localStorage.getItem(STORAGE_KEYS.cartCount), 10) || 0;
updateCartCount(cartCount);

function updateCartCount(count) {
  cartCount = count;
  localStorage.setItem(STORAGE_KEYS.cartCount, cartCount);
  cartCountElement.textContent = cartCount;
}

// Keep the count in sync when the cart changes in another tab
window.addEventListener("storage", (e) => {
  if (e.key === STORAGE_KEYS.cartItems || e.key === STORAGE_KEYS.cartCount) {
    const items = JSON.parse(localStorage.getItem(STORAGE_KEYS.cartItems)) || [];
    const newCount = items.reduce((sum, item) => sum + item.quantity, 0);
    updateCartCount(newCount);
  }
});

// === Add to Cart ===
function addToCart(productId, quantity, product) {
  updateCartCount(cartCount + quantity);

  const existing =
    JSON.parse(localStorage.getItem(STORAGE_KEYS.cartItems)) || [];

  const idx = existing.findIndex((item) => item.id === productId);

  if (idx > -1) {
    existing[idx].quantity += quantity;
  } else {
    existing.push({
      id: productId,
      name: product.name,
      image: product.image,
      price: product.priceCents / 100,
      quantity: quantity,
    });
  }

  localStorage.setItem(STORAGE_KEYS.cartItems, JSON.stringify(existing));

  // Visual feedback
  const card = document.querySelector(`[data-product-id="${productId}"]`);
  if (card) {
    card.classList.add("added-to-cart");
    setTimeout(() => card.classList.remove("added-to-cart"), 1000);
  }
}

// === Voice Commands ===
const numberWords = {
  one: 1,
  two: 2,
  three: 3,
  four: 4,
  five: 5,
  six: 6,
  seven: 7,
  eight: 8,
  nine: 9,
  ten: 10,
};
const spokenNumber = `(\\d+|${Object.keys(numberWords).join("|")})`;

function parseSpokenNumber(input) {
  return numberWords[input] ?? parseInt(input, 10);
}

// productNumber is the badge number of a currently visible product
function addVisibleProduct(productNumber, qty) {
  const cards = getVisibleCards();
  const card = cards[productNumber - 1];

  if (!card) {
    return `There's no product ${productNumber} on screen (showing ${cards.length}).`;
  }
  if (!(qty >= 1 && qty <= 5)) {
    return "Quantity must be between 1 and 5.";
  }

  const product = catalog.find((p) => p.id === card.dataset.productId);
  card.querySelector(".quantity-select").value = qty;
  addToCart(product.id, qty, product);

  card.classList.add("cart-pulse");
  setTimeout(() => card.classList.remove("cart-pulse"), 2000);

  return `Added ${qty} × ${product.name} to your cart.`;
}

// "search for headphones"
Voice.register({
  patterns: [/^search for (.+)$/],
  handler: ([, term]) => {
    const searchInput = document.getElementById("searchInput");
    searchInput.value = term;
    searchInput.dispatchEvent(new Event("input"));
    return `Filtering for "${term}": ${getVisibleCards().length} products shown.`;
  },
});

// "a1q2", "add 1 quantity 2"
Voice.register({
  patterns: [/^(?:a|add) ?(\d+) ?(?:q|quantity)? ?(\d+)$/],
  handler: ([, product, qty]) =>
    addVisibleProduct(parseInt(product, 10), parseInt(qty, 10)),
});

// "adding product number three", "adding product number 2 quantity four"
Voice.register({
  patterns: [
    new RegExp(
      `^adding product number ${spokenNumber}(?: quantity ${spokenNumber})?$`
    ),
  ],
  handler: ([, product, qty]) =>
    addVisibleProduct(
      parseSpokenNumber(product),
      qty ? parseSpokenNumber(qty) : 1
    ),
});
