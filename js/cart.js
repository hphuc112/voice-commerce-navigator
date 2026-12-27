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
      <h2 class="cart-row-name"></h2>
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

// === Voice Commands ===
if (Voice.isListening()) Voice.say(CartStore.describe());

// Items are named by the number shown on their row.
const MAX_SPOKEN_QUANTITY = 99; // guards against misheard numbers
const itemRef = `(?:the )?(?:item |product )?(?:number )?${Voice.NUMBER}`;
const hasItems = () => CartStore.count() > 0;

// The cart as it was before the last voice change. Any other change to the
// cart makes it stale.
let undoItems = null;
CartStore.subscribe(() => (undoItems = null));

function changeByVoice(change) {
  const before = CartStore.items();
  change();
  undoItems = before;
}

// Calls fn with the item on row number `spoken`, or explains why it can't
function withItem(spoken, fn) {
  const items = CartStore.items();
  if (items.length === 0) return { error: true, text: "Your cart is empty." };
  const number = Voice.parseNumber(spoken);
  const item = items[number - 1];
  if (item) return fn(item);
  return {
    error: true,
    text: `There's no item ${number}. Your cart has ${items.length} row${items.length === 1 ? "" : "s"}.`,
  };
}

function removeByVoice(item) {
  changeByVoice(() => CartStore.remove(item.id));
  return `Removed ${item.name}. Say "undo" to bring it back.`;
}

// "checkout", "place my order"
Voice.register({
  hint: "checkout",
  when: hasItems,
  phrases: ["checkout", "check out", "place my order", "place order", "place the order"],
  handler: () => {
    if (!hasItems()) return { error: true, text: "Your cart is empty." };
    return Voice.navigate("checkout.html", "checkout");
  },
});

// "remove item 2"
Voice.register({
  hint: "remove item 1",
  when: hasItems,
  patterns: [new RegExp(`^(?:remove|delete) ${itemRef}$`)],
  handler: ([, number]) => withItem(number, removeByVoice),
});

// "change item 1 to 3", "set item two quantity four"
Voice.register({
  hint: "change item 1 to 2",
  when: hasItems,
  patterns: [
    new RegExp(
      `^(?:change|set|update|make) (?:the )?(?:quantity of )?${itemRef} (?:quantity )?(?:(?:to|two|2) )?${Voice.NUMBER}$`
    ),
  ],
  handler: ([, number, spokenQuantity]) =>
    withItem(number, (item) => {
      const quantity = Voice.parseNumber(spokenQuantity);
      if (quantity === 0) return removeByVoice(item);
      if (quantity > MAX_SPOKEN_QUANTITY) {
        return { error: true, text: `Quantity must be ${MAX_SPOKEN_QUANTITY} or less.` };
      }
      changeByVoice(() => CartStore.setQuantity(item.id, quantity));
      return `Changed ${item.name} to ${quantity}.`;
    }),
});

// "clear cart", "remove everything"
Voice.register({
  patterns: [
    /^(?:clear|empty)(?: the| my)? (?:cart|bag)$/,
    /^(?:remove|delete) (?:everything|all|all items)$/,
  ],
  handler: () => {
    if (!hasItems()) return "Your cart is already empty.";
    changeByVoice(() => CartStore.clear());
    return `Cart cleared. Say "undo" to bring it back.`;
  },
});

// "undo" (the last voice change)
Voice.register({
  patterns: [/^undo(?: that| it)?$/],
  handler: () => {
    if (!undoItems) return { error: true, text: "There's nothing to undo." };
    CartStore.restore(undoItems);
    return "Undone.";
  },
});

// "what's in my cart", "read my cart"
Voice.register({
  phrases: ["what's in my cart", "what is in my cart", "read my cart", "list my items"],
  handler: () => {
    const lines = CartStore.items().map(
      (item, i) => `Item ${i + 1}: ${item.quantity} × ${item.name}.`
    );
    return [CartStore.describe(), ...lines].join(" ");
  },
});
