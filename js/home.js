// Home: the looping voice demo in the hero, and the "Start talking" button

document.querySelector("[data-start-voice]").addEventListener("click", () => {
  if (Voice.available) Voice.start();
  else Voice.reply("Voice input needs Chrome or Edge. Tap a suggestion instead.", "warn");
});

(() => {
  // Replies match what the real commands say for the current catalog
  const script = [
    { said: "show me products", reply: "Opening products…" },
    { said: "search for shoes", reply: "Showing 4 results for “shoes”." },
    { said: "add 2 quantity 3", reply: "Added 3 × Women's Knit Ballet Flat." },
    { said: "what's in my cart", reply: "Opening your cart…" },
  ];

  const card = document.querySelector("[data-demo]");
  const wave = card.querySelector("[data-demo-wave]");
  const said = card.querySelector("[data-demo-said]");
  const reply = card.querySelector("[data-demo-reply]");
  const replyText = card.querySelector("[data-demo-reply-text]");
  const counter = card.querySelector("[data-demo-count]");
  const steps = card.querySelector("[data-demo-steps]");

  const BARS = 32;
  for (let i = 0; i < BARS; i++) {
    const bar = document.createElement("span");
    // Taller in the middle, with some jitter
    const envelope = Math.sin((Math.PI * (i + 0.5)) / BARS);
    bar.style.setProperty("--i", i);
    bar.style.setProperty("--h", (0.25 + envelope * 0.75 * (0.6 + Math.random() * 0.4)).toFixed(2));
    wave.appendChild(bar);
  }
  script.forEach(() => steps.appendChild(document.createElement("span")));

  function show(index, { typed = script[index].said, replied = false } = {}) {
    counter.textContent = `${index + 1} / ${script.length}`;
    [...steps.children].forEach((step, i) => step.classList.toggle("is-active", i <= index));
    said.textContent = typed;
    replyText.textContent = script[index].reply;
    reply.classList.toggle("is-visible", replied);
  }

  if (window.matchMedia("(prefers-reduced-motion: reduce)").matches) {
    show(2, { replied: true });
    return;
  }

  const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms));

  async function loop() {
    for (let index = 0; ; index = (index + 1) % script.length) {
      const { said: line } = script[index];
      card.dataset.phase = "listening";
      show(index, { typed: "" });
      await sleep(500);
      for (let n = 1; n <= line.length; n++) {
        show(index, { typed: line.slice(0, n) });
        await sleep(45 + Math.random() * 45);
      }
      await sleep(450);
      card.dataset.phase = "done";
      show(index, { replied: true });
      await sleep(2400);
    }
  }

  loop();
})();
