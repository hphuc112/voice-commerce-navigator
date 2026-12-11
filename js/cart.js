// Cart page: numbered line items with quantity steppers, and the order summary

const cartLayout = document.querySelector("[data-cart-layout]");
const itemsContainer = document.querySelector("[data-cart-items]");
const summaryContainer = document.querySelector("[data-cart-summary]");
const emptyState = document.querySelector("[data-cart-empty]");
const cartLede = document.querySelector("[data-cart-lede]");
const { formatPrice } = CartStore;

function renderCart() {
  const items = CartStore.items();
  const isEmpty = items.length === 0;

  cartLayout.hidden = isEmpty;
  emptyState.hidden = !isEmpty;
  const count = CartStore.count(items);
  cartLede.textContent = isEmpty
    ? ""
    : `${count} item${count === 1 ? "" : "s"} ready to check out.`;
  if (isEmpty) return;

  // Re-rendering replaces the buttons, so keep keyboard focus where it was
  const focusKey = document.activeElement?.dataset?.focusKey;

  itemsContainer.replaceChildren(...items.map(createRow));
  renderSummary(items);

  if (focusKey) document.querySelector(`[data-focus-key="${focusKey}"]`)?.focus();
}

function createRow(item, index) {
  const row = document.createElement("article");
  row.className = "cart-row";
  row.innerHTML = `
    <span class="cart-row-number" title="Item number">${index + 1}</span>
    <div class="cart-row-media"><img alt="" /></div>
    <div class="cart-row-info">
      <h3 class="cart-row-name"></h3>
      <p class="cart-row-unit">${formatPrice(item.price)} each</p>
    </div>
    <div class="stepper" role="group">
      <button type="button" data-step="-1" data-focus-key="${item.id}:dec">${Icons.minus}</button>
      <output>${item.quantity}</output>
      <button type="button" data-step="1" data-focus-key="${item.id}:inc">${Icons.plus}</button>
    </div>
    <p class="cart-row-total">${formatPrice(item.price * item.quantity)}</p>
    <button type="button" class="icon-btn is-danger cart-row-remove" data-remove>${Icons.trash}</button>`;

  row.querySelector("img").src = item.image;
  row.querySelector(".cart-row-name").textContent = item.name;
  row.querySelector(".stepper").setAttribute("aria-label", `Quantity of ${item.name}`);
  row.querySelector('[data-step="-1"]').setAttribute("aria-label", `Decrease ${item.name}`);
  row.querySelector('[data-step="1"]').setAttribute("aria-label", `Increase ${item.name}`);
  row.querySelector("[data-remove]").setAttribute("aria-label", `Remove ${item.name}`);

  row.querySelectorAll("[data-step]").forEach((button) =>
    button.addEventListener("click", () =>
      CartStore.setQuantity(item.id, item.quantity + Number(button.dataset.step))
    )
  );
  row
    .querySelector("[data-remove]")
    .addEventListener("click", () => CartStore.remove(item.id));

  return row;
}

function renderSummary(items) {
  const total = CartStore.total(items);
  summaryContainer.innerHTML = `
    <h2 class="summary-title">Order summary</h2>
    <dl class="summary-lines">
      <div><dt>Items</dt><dd>${CartStore.count(items)}</dd></div>
      <div><dt>Subtotal</dt><dd>${formatPrice(total)}</dd></div>
      <div><dt>Shipping</dt><dd class="text-accent">Free</dd></div>
    </dl>
    <p class="summary-total"><span>Total</span><strong>${formatPrice(total)}</strong></p>
    <a class="btn btn-primary btn-lg btn-block" href="checkout.html">Checkout${Icons.arrowRight}</a>
    <button type="button" class="btn btn-ghost btn-block" data-clear>Clear cart</button>`;

  summaryContainer
    .querySelector("[data-clear]")
    .addEventListener("click", () => CartStore.clear());
}

CartStore.subscribe(renderCart);
renderCart();
