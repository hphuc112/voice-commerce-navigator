// Slide-in mini cart shown after adding a product. It doesn't block the page:
// it closes on Esc, the close button, or by itself after a few seconds unless
// the pointer or focus is inside it.

const CartDrawer = (() => {
  const AUTO_CLOSE_MS = 5000;
  let drawer, list, subtotal, closeTimer, lastAddedId;

  function build() {
    drawer = document.createElement("aside");
    drawer.className = "drawer";
    drawer.setAttribute("aria-label", "Cart preview");
    drawer.inert = true;
    drawer.innerHTML = `
      <div class="drawer-head">
        <div>
          <p class="eyebrow">Added to cart</p>
          <h2 class="drawer-title">Your cart</h2>
        </div>
        <button type="button" class="icon-btn" data-close aria-label="Close cart preview">${Icons.close}</button>
      </div>
      <div class="drawer-body"><ul class="mini-list" role="list" data-list></ul></div>
      <div class="drawer-foot">
        <p class="summary-line"><span>Subtotal</span><strong data-subtotal></strong></p>
        <a class="btn btn-primary btn-lg btn-block" href="checkout.html">Checkout${Icons.arrowRight}</a>
        <a class="btn btn-secondary btn-block" href="cart.html">View cart</a>
      </div>`;

    list = drawer.querySelector("[data-list]");
    subtotal = drawer.querySelector("[data-subtotal]");
    drawer.querySelector("[data-close]").addEventListener("click", close);
    drawer.addEventListener("pointerenter", () => clearTimeout(closeTimer));
    drawer.addEventListener("pointerleave", scheduleClose);
    drawer.addEventListener("focusin", () => clearTimeout(closeTimer));
    document.addEventListener("keydown", (e) => {
      if (e.key === "Escape") close();
    });
    CartStore.subscribe(() => {
      if (isOpen()) render();
    });

    document.body.appendChild(drawer);
  }

  function render() {
    const items = CartStore.items();
    list.replaceChildren(
      ...items.map((item) => {
        const row = document.createElement("li");
        row.className = "mini-item";
        row.classList.toggle("is-new", item.id === lastAddedId);
        row.innerHTML = `
          <img alt="" />
          <div>
            <p class="mini-item-name"></p>
            <p class="mini-item-qty">Qty ${item.quantity}</p>
          </div>
          <p class="mini-item-total">${CartStore.formatPrice(item.price * item.quantity)}</p>`;
        row.querySelector("img").src = item.image;
        row.querySelector(".mini-item-name").textContent = item.name;
        return row;
      })
    );
    subtotal.textContent = CartStore.formatPrice(CartStore.total(items));
    list.querySelector(".is-new")?.scrollIntoView({ block: "nearest" });
  }

  function isOpen() {
    return drawer?.classList.contains("is-open");
  }

  function open(addedId) {
    if (!drawer) build();
    lastAddedId = addedId;
    render();
    drawer.inert = false;
    drawer.classList.add("is-open");
    scheduleClose();
  }

  function close() {
    if (!isOpen()) return false;
    clearTimeout(closeTimer);
    drawer.classList.remove("is-open");
    drawer.inert = true;
    return true;
  }

  function scheduleClose() {
    clearTimeout(closeTimer);
    closeTimer = setTimeout(close, AUTO_CLOSE_MS);
  }

  return { open, close };
})();
