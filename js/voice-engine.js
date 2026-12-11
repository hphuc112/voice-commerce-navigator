// Shared voice engine: owns the page's single SpeechRecognition instance.
//
// Pages add their own commands with Voice.register(). Page commands are always
// tried before the global ones below, so a page can override e.g. "checkout".
// On pages without #toggleVoiceBtn and .texts, Voice is a harmless no-op.

const Voice = (() => {
  const button = document.getElementById("toggleVoiceBtn");
  const transcriptBox = document.querySelector(".texts");

  const inert = {
    available: false,
    register() {},
    reply() {},
    navigate(url) {
      window.location.href = url;
    },
    start() {},
    stop() {},
    toggle() {},
    isListening: () => false,
  };

  if (!button || !transcriptBox) return inert;

  const Recognition =
    window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!Recognition) {
    button.disabled = true;
    button.textContent = "Voice Unsupported";
    reply(
      "Your browser does not support speech recognition. Please use Chrome or Edge."
    );
    return inert;
  }

  const recognition = new Recognition();
  recognition.lang = "en-US";
  recognition.continuous = true;
  recognition.interimResults = true;

  const pageCommands = [];
  const globalCommands = [];

  // What the user asked for, vs. what the browser is currently doing. The
  // browser ends continuous sessions on its own after silence, so we restart
  // until the user turns voice off.
  let wantListening = false;
  let running = false;

  // ---------- Listening state ----------

  function start() {
    wantListening = true;
    updateButton();
    if (!running) {
      try {
        recognition.start();
      } catch (err) {
        // InvalidStateError: already starting; the "start" event will follow.
      }
    }
  }

  function stop() {
    wantListening = false;
    updateButton();
    recognition.stop();
  }

  function toggle() {
    wantListening ? stop() : start();
  }

  function updateButton() {
    button.textContent = wantListening ? "Turn Off Voice" : "Turn On Voice";
    button.classList.toggle("listening", wantListening);
    button.setAttribute("aria-pressed", String(wantListening));
  }

  recognition.addEventListener("start", () => {
    running = true;
  });

  recognition.addEventListener("end", () => {
    running = false;
    if (wantListening) start();
  });

  recognition.addEventListener("error", (e) => {
    const fatal = {
      "not-allowed":
        "Microphone access is blocked. Allow it in your browser's site settings, then try again.",
      "service-not-allowed":
        "Speech recognition isn't allowed here. Try Chrome or Edge over http://localhost or https.",
      "audio-capture": "No microphone was found.",
      network: "Speech recognition needs an internet connection.",
    };
    if (fatal[e.error]) {
      wantListening = false;
      updateButton();
      reply(fatal[e.error]);
    }
    // "no-speech" and "aborted" are routine; the "end" handler restarts.
  });

  button.addEventListener("click", toggle);
  updateButton();

  // ---------- Transcript box ----------

  function showHeard(text) {
    const p = document.createElement("p");
    p.textContent = text;
    transcriptBox.replaceChildren(p);
  }

  function reply(message) {
    const p = document.createElement("p");
    p.className = "replay";
    p.textContent = message;
    transcriptBox.appendChild(p);
  }

  function clearTranscript() {
    transcriptBox.replaceChildren();
  }

  // ---------- Results ----------

  recognition.addEventListener("result", (e) => {
    let interim = "";
    for (let i = e.resultIndex; i < e.results.length; i++) {
      const result = e.results[i];
      if (result.isFinal) {
        handleFinal(result[0].transcript.trim());
      } else {
        interim += result[0].transcript;
      }
    }
    if (interim.trim()) showHeard(interim.trim());
  });

  function handleFinal(heard) {
    const text = normalize(heard);
    if (!text) return;
    showHeard(heard);

    const match =
      bestMatch(pageCommands, text) || bestMatch(globalCommands, text);
    if (!match) {
      reply(`Sorry, I didn't catch a command. Say "help" to see what you can say.`);
      return;
    }

    const result = match.command.handler(match.groups, text);
    if (typeof result === "string") reply(result);
  }

  function normalize(text) {
    return text
      .toLowerCase()
      .replace(/[.,!?;:"]/g, "")
      .replace(/\s+/g, " ")
      .trim();
  }

  // A regex pattern beats any phrase; among phrases, the longest match wins,
  // so "go to my cart" picks the cart command rather than a shorter trigger.
  function bestMatch(commands, text) {
    let best = null;
    for (const command of commands) {
      const match = matchCommand(command, text);
      if (match && (!best || match.score > best.score)) {
        best = { command, ...match };
      }
    }
    return best;
  }

  function matchCommand(command, text) {
    for (const pattern of command.patterns) {
      const groups = text.match(pattern);
      if (groups) return { groups, score: Infinity };
    }

    // Phrases must appear as whole words: "cart" matches "open my cart" but
    // not "cartoon", and a short utterance never matches a longer trigger.
    const padded = ` ${text} `;
    let longest = "";
    for (const phrase of command.phrases) {
      if (phrase.length > longest.length && padded.includes(` ${phrase} `)) {
        longest = phrase;
      }
    }
    return longest ? { groups: [longest], score: longest.length } : null;
  }

  function toCommand({ patterns = [], phrases = [], handler }) {
    return { patterns, phrases: phrases.map(normalize), handler };
  }

  /**
   * Add a command for the current page.
   * @param {object} command
   * @param {RegExp[]} [command.patterns] tested against the lowercased,
   *   punctuation-free transcript; anchor them with ^ and $
   * @param {string[]} [command.phrases] matched as whole words anywhere in it
   * @param {(groups: string[], text: string) => string | void} command.handler
   *   may return a message to show in the transcript box
   */
  function register(command) {
    pageCommands.push(toCommand(command));
  }

  // ---------- Navigation ----------

  function currentPage() {
    return window.location.pathname.split("/").pop() || "index.html";
  }

  function navigate(url, label) {
    if (currentPage() === url) {
      reply(`You're already on the ${label} page.`);
      return;
    }
    stop();
    reply(`Opening the ${label} page...`);
    window.location.href = url;
  }

  // ---------- Global commands ----------

  function addGlobal(command) {
    globalCommands.push(toCommand(command));
  }

  addGlobal({
    phrases: [
      "home",
      "main page",
      "go home",
      "index",
      "return home",
      "back to home",
      "start over",
      "main menu",
      "home screen",
      "homepage",
      "go to main",
      "take me home",
    ],
    handler: () => navigate("index.html", "home"),
  });

  addGlobal({
    phrases: [
      "products",
      "show products",
      "open products",
      "product page",
      "go to products",
      "view products",
      "see products",
      "browse products",
      "show me products",
      "take me to products",
      "where are products",
      "product list",
      "items list",
      "view items",
      "show items",
      "what do you sell",
      "show catalog",
      "view catalog",
    ],
    handler: () => navigate("products.html", "products"),
  });

  addGlobal({
    phrases: [
      "cart",
      "my cart",
      "view cart",
      "open cart",
      "shopping cart",
      "go to cart",
      "show cart",
      "see my cart",
      "browse cart",
      "where is my cart",
      "shopping bag",
      "view my items",
      "what's in my cart",
      "checkout",
      "review cart",
    ],
    handler: () => navigate("cart.html", "cart"),
  });

  addGlobal({
    phrases: [
      "help",
      "show help",
      "open help",
      "help page",
      "what can i say",
      "voice commands",
      "show commands",
    ],
    handler: () => navigate("help.html", "help"),
  });

  addGlobal({
    phrases: ["log out", "logout", "log me out", "sign out", "sign me out"],
    handler: () => {
      const signedIn =
        localStorage.getItem(STORAGE_KEYS.currentUser) ||
        sessionStorage.getItem(STORAGE_KEYS.currentUser);
      if (!signedIn) return "You're not signed in.";

      stop();
      reply("Signing you out...");
      if (window.pageProtection) window.pageProtection.logout();
      else window.auth.logout();
    },
  });

  addGlobal({
    patterns: [/^clear(?: the)?(?: screen| transcript| text)?$/],
    handler: clearTranscript,
  });

  return {
    available: true,
    register,
    reply,
    navigate,
    start,
    stop,
    toggle,
    isListening: () => wantListening,
  };
})();

window.Voice = Voice;
