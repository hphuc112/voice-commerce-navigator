// Help: the "Anywhere" commands come from the voice engine itself, so this
// page can't drift from what the engine actually understands.

document.querySelector("[data-global-commands]").replaceChildren(
  ...Voice.commands().map(({ title, description, examples }) => {
    const card = document.createElement("article");
    card.className = "command-card card";
    card.innerHTML = `<h3></h3><p></p><div class="chip-row"></div>`;
    card.querySelector("h3").textContent = title;
    card.querySelector("p").textContent = description;
    card.querySelector(".chip-row").replaceChildren(
      ...examples.map((example) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "chip chip-say";
        chip.textContent = example;
        chip.title = "Run this command";
        chip.addEventListener("click", () => Voice.run(example));
        return chip;
      })
    );
    return card;
  })
);
