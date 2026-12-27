// Voice command tests. Run with: node --test tests/commands.test.js

const test = require("node:test");
const assert = require("node:assert/strict");
const { loadPage, read } = require("./harness.js");

const cart = () => [
  { id: "a", name: "Sneaker", image: "", price: 10, quantity: 1 },
  { id: "b", name: "Blender", image: "", price: 20.5, quantity: 2 },
];
const quantities = (page) => Object.fromEntries(page.cart().map((i) => [i.id, i.quantity]));

test("spoken numbers", async () => {
  const { evaluate } = await loadPage("index.html");
  const parse = (text) => evaluate(`Voice.parseNumber(${JSON.stringify(text)})`);
  const expected = { 7: 7, 42: 42, one: 1, nineteen: 19, twenty: 20, "forty two": 42, to: 2, for: 4 };
  for (const [text, value] of Object.entries(expected)) assert.equal(parse(text), value, text);
});

test("add to cart by number", async (t) => {
  const cases = {
    "add 1 quantity 2": [1, 2],
    "Add two quantity three.": [2, 3],
    "add 1 quantity to": [1, 2],
    "add for": [4, 1],
    "add 12": [12, 1],
    "add product three": [3, 1],
    "add twenty one": [21, 1],
    "add 5 to my cart": [5, 1],
    "adding product number two quantity four": [2, 4],
    a1q2: [1, 2],
    "a 1 q 2": [1, 2],
  };
  for (const [said, [number, quantity]] of Object.entries(cases)) {
    await t.test(said, async () => {
      const page = await loadPage("products.html");
      assert.equal(page.say(said).ok, true);
      const [item] = page.cart();
      assert.equal(item.id, page.evaluate(`catalog[${number - 1}].id`));
      assert.equal(item.quantity, quantity);
    });
  }

  await t.test("rejects numbers that aren't on screen", async () => {
    const page = await loadPage("products.html");
    assert.equal(page.say("add 99").ok, false);
    assert.equal(page.say("add 1 quantity 9").ok, false);
    assert.equal(page.cart().length, 0);
  });
});

test("cart commands", async (t) => {
  const cases = {
    "remove item 2": { a: 1 },
    "delete the item to": { a: 1 },
    "change item 1 to 3": { a: 3, b: 2 },
    "change item one to two": { a: 2, b: 2 },
    "change item 1 to to": { a: 2, b: 2 },
    "change item 1 2 3": { a: 3, b: 2 },
    "set item 2 quantity 5": { a: 1, b: 5 },
    "change the quantity of item 1 to 4": { a: 4, b: 2 },
    "change item 1 to 0": { b: 2 },
    "clear cart": {},
    "remove everything": {},
  };
  for (const [said, expected] of Object.entries(cases)) {
    await t.test(said, async () => {
      const page = await loadPage("cart.html", { cart: cart() });
      assert.equal(page.say(said).ok, true);
      assert.deepEqual(quantities(page), expected);
      assert.equal(page.say("undo").ok, true);
      assert.deepEqual(quantities(page), { a: 1, b: 2 });
      assert.equal(page.say("undo").ok, false);
    });
  }

  await t.test("undo doesn't revert changes made by hand", async () => {
    const page = await loadPage("cart.html", { cart: cart() });
    page.say("remove item 1");
    page.evaluate(`CartStore.setQuantity("b", 7)`);
    assert.equal(page.say("undo").ok, false);
    assert.deepEqual(quantities(page), { b: 7 });
  });

  await t.test("rejects bad rows and quantities", async () => {
    const page = await loadPage("cart.html", { cart: cart() });
    assert.equal(page.say("remove item 3").ok, false);
    assert.equal(page.say("change item 1 to 300").ok, false);
    assert.deepEqual(quantities(page), { a: 1, b: 2 });
  });

  await t.test("reads the total and the items", async () => {
    const page = await loadPage("cart.html", { cart: cart() });
    assert.equal(page.say("what's my total").text, "Your cart has 3 items, $51.00 in total.");
    assert.match(page.say("what’s in my cart").text, /Item 1: 1 × Sneaker\. Item 2: 2 × Blender\.$/);
  });
});

test("checkout goes through the cart first", async () => {
  const products = await loadPage("products.html", { cart: cart() });
  products.say("checkout");
  assert.equal(products.href(), "cart.html");

  const cartPage = await loadPage("cart.html", { cart: cart() });
  cartPage.say("checkout");
  assert.equal(cartPage.href(), "checkout.html");

  const empty = await loadPage("cart.html");
  assert.equal(empty.say("checkout").ok, false);
  assert.equal(empty.href(), "cart.html");
});

test("search", async (t) => {
  const cases = {
    "search for shoes": 4,
    "find shoes": 4,
    "show me men's shoes": 1,
    "search for womens shoes": 2,
    "show me shoes under $35": 3,
    "show me shoes under thirty dollars": 1,
    "search for shoes over 35": 1,
    "search for shoes between $25 and $33": 2,
    "show me products under $11.50": 1,
    "show me products up to $11.50": 2,
    "find me a blender": 1,
    "search for pans": 1,
    "search for paper towel": 1,
  };
  for (const [said, count] of Object.entries(cases)) {
    await t.test(said, async () => {
      const page = await loadPage("products.html");
      const reply = page.say(said);
      assert.ok(reply.text.startsWith(`Showing ${count} result`), reply.text);
      assert.equal(page.evaluate("getVisibleCards().length"), count);
    });
  }

  await t.test("numbers follow the results, and show all resets", async () => {
    const page = await loadPage("products.html");
    page.say("search for blender");
    page.say("add 1");
    assert.match(page.cart()[0].name, /Blender/);
    assert.equal(page.say("search for spaceship").ok, false);
    page.say("show all");
    assert.equal(page.evaluate("getVisibleCards().length"), 42);
  });

  await t.test("works from other pages", async () => {
    const home = await loadPage("index.html");
    home.say("show me shoes under $35");
    assert.equal(home.href(), "products.html?q=shoes%20under%20%2435");
    const results = await loadPage("products.html", { search: "?q=shoes%20under%20%2435" });
    assert.equal(results.evaluate("getVisibleCards().length"), 3);
  });

  await t.test("page requests aren't mistaken for searches", async () => {
    const expected = {
      "show me products": "products.html",
      "show all products": "products.html",
      "show my cart": "cart.html",
      "show me the cart": "cart.html",
      "show commands": "help.html",
    };
    for (const [said, url] of Object.entries(expected)) {
      const page = await loadPage("index.html");
      page.say(said);
      assert.equal(page.href(), url, said);
    }
  });
});

test("scrolling", async () => {
  const page = await loadPage("help.html");
  for (const said of ["scroll down", "scroll up", "back to top"]) page.say(said);
  assert.deepEqual([...page.window.scrolls].map(Math.sign), [1, -1, 0]);
});

// The examples we show people have to work
test("documented examples match a command", async (t) => {
  const examplesIn = (html) =>
    [...html.matchAll(/<span class="chip chip-say">([^<]+)<\/span>/g)].map((m) => m[1]);
  const check = (page, said) =>
    t.test(`${page}: ${said}`, async () => {
      const loaded = await loadPage(page, { cart: cart() });
      assert.doesNotMatch(loaded.say(said).text, /^No command matched/);
    });

  const help = read("help.html").split("data-commands-for=").slice(1);
  assert.equal(help.length, 4);
  for (const section of help) {
    const page = section.match(/^"([^"]+)"/)[1];
    for (const said of examplesIn(section)) await check(page, said);
  }
  for (const said of examplesIn(read("index.html"))) await check("index.html", said);

  const home = await loadPage("index.html", { cart: cart() });
  const listed = home.evaluate("Voice.commands().flatMap((c) => c.examples)");
  for (const said of [...listed, ...home.chips()]) await check("index.html", said);
  for (const page of ["products.html", "cart.html", "checkout.html"]) {
    for (const said of (await loadPage(page, { cart: cart() })).chips()) await check(page, said);
  }
});
