// Checkout: turns the cart into an order, empties the cart, and shows a
// receipt. Reloading the page shows the last order instead of nothing.

const orderView = document.querySelector("[data-order-view]");
const { formatPrice } = CartStore;

function placeOrder() {
  const items = CartStore.items();
  if (items.length === 0) return null;

  const now = new Date();
  const order = {
    number: `VC-${now.getFullYear()}-${now.getTime().toString(36).toUpperCase()}`,
    placedAt: now.toISOString(),
    items,
    total: CartStore.total(items),
  };
  localStorage.setItem(STORAGE_KEYS.lastOrder, JSON.stringify(order));
  CartStore.clear();
  return order;
}

function loadLastOrder() {
  try {
    return JSON.parse(localStorage.getItem(STORAGE_KEYS.lastOrder));
  } catch {
    return null;
  }
}

function renderOrder(order) {
  const placed = new Date(order.placedAt).toLocaleString(undefined, {
    dateStyle: "medium",
    timeStyle: "short",
  });

  orderView.innerHTML = `
    <article class="receipt card">
      <header class="receipt-head">
        <span class="success-mark">${Icons.check}</span>
        <p class="eyebrow">Order confirmed</p>
        <h1 class="page-title">Thanks for your order!</h1>
        <p class="text-muted">This is a demo store, so nothing is charged or shipped.</p>
        <p class="order-number">Order <span>${order.number}</span> · ${placed}</p>
      </header>
      <ul class="receipt-items" role="list"></ul>
      <p class="summary-total"><span>Total paid</span><strong>${formatPrice(order.total)}</strong></p>
      <div class="receipt-actions">
        <a class="btn btn-primary btn-lg" href="products.html">Keep shopping</a>
        <button type="button" class="btn btn-secondary btn-lg" data-print>${Icons.receipt}Print receipt</button>
      </div>
    </article>`;

  orderView.querySelector(".receipt-items").replaceChildren(
    ...order.items.map((item) => {
      const li = document.createElement("li");
      li.className = "receipt-item";
      li.innerHTML = `
        <img alt="" />
        <p><span class="receipt-name"></span> <span class="receipt-qty">× ${item.quantity}</span></p>
        <p class="receipt-line">${formatPrice(item.price * item.quantity)}</p>`;
      li.querySelector("img").src = item.image;
      li.querySelector(".receipt-name").textContent = item.name;
      return li;
    })
  );

  orderView.querySelector("[data-print]").addEventListener("click", () => window.print());
}

function renderNoOrder() {
  orderView.innerHTML = `
    <div class="empty-state">
      <span class="empty-state-icon">${Icons.receipt}</span>
      <h1 class="section-title">No recent order</h1>
      <p>Add something to your cart first. Say <q>show products</q> to start.</p>
      <a class="btn btn-primary" href="products.html">Browse products</a>
    </div>`;
}

// page-protection.js is already redirecting signed-out visitors to the login
// page; don't consume their cart while that happens.
const signedIn = window.pageProtection.isLoggedIn();
const newOrder = signedIn ? placeOrder() : null;
const order = newOrder ?? (signedIn ? loadLastOrder() : null);
if (order) renderOrder(order);
else if (signedIn) renderNoOrder();

if (newOrder && Voice.isListening()) {
  Voice.say(`Order confirmed. Your total is ${formatPrice(newOrder.total)}.`);
}

Voice.register({
  hint: "print receipt",
  patterns: [/^print(?: the| my)?(?: receipt| order)?$/],
  handler: () => {
    if (!order) return { error: true, text: "There's no order to print." };
    window.print();
    return "Opening the print dialog.";
  },
});
