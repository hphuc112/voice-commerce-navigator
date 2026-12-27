// Single source of truth for the cart. Subscribers are notified of changes
// made on this page and in other tabs.
//
// Items are stored as { id, name, image, price, quantity } with price in dollars.

const CartStore = (() => {
  const key = STORAGE_KEYS.cartItems;
  const listeners = new Set();

  function items() {
    try {
      return JSON.parse(localStorage.getItem(key)) || [];
    } catch {
      return [];
    }
  }

  function save(next) {
    localStorage.setItem(key, JSON.stringify(next));
    notify(next);
  }

  function notify(list = items()) {
    listeners.forEach((fn) => fn(list));
  }

  function add({ id, name, image, price }, quantity) {
    const list = items();
    const existing = list.find((item) => item.id === id);
    if (existing) existing.quantity += quantity;
    else list.push({ id, name, image, price, quantity });
    save(list);
  }

  function setQuantity(id, quantity) {
    if (quantity < 1) return remove(id);
    save(items().map((item) => (item.id === id ? { ...item, quantity } : item)));
  }

  function remove(id) {
    save(items().filter((item) => item.id !== id));
  }

  // Puts back a list previously returned by items()
  function restore(list) {
    save(list);
  }

  function clear() {
    localStorage.removeItem(key);
    notify([]);
  }

  const count = (list = items()) =>
    list.reduce((sum, item) => sum + item.quantity, 0);

  const total = (list = items()) =>
    list.reduce((sum, item) => sum + item.price * item.quantity, 0);

  const formatPrice = (dollars) => `$${dollars.toFixed(2)}`;

  // One-sentence summary for voice replies
  function describe() {
    const list = items();
    if (list.length === 0) return "Your cart is empty.";
    const n = count(list);
    return `Your cart has ${n} item${n === 1 ? "" : "s"}, ${formatPrice(total(list))} in total.`;
  }

  function subscribe(fn) {
    listeners.add(fn);
    return () => listeners.delete(fn);
  }

  window.addEventListener("storage", (e) => {
    if (e.key === key || e.key === null) notify();
  });

  return {
    items,
    add,
    setQuantity,
    remove,
    restore,
    clear,
    count,
    total,
    formatPrice,
    describe,
    subscribe,
  };
})();
