// Shared voice engine: owns the page's single SpeechRecognition instance and
// drives the assistant dock that layout.js renders.
//
// Pages add commands with Voice.register(). Page commands are always tried
// before the global ones below, so a page can override e.g. "checkout".
// Without the dock, Voice is a harmless no-op. Without speech support the mic
// is disabled, but suggestion chips (and Voice.run) still execute commands.

const Voice = (() => {
  // ---------- Spoken numbers ----------

  // Digits or words up to ninety-nine. Recognizers often write "two" as "to"
  // and "four" as "for", so those count as numbers too.
  const numberWords = { to: 2, too: 2, for: 4 };
  "one two three four five six seven eight nine ten eleven twelve thirteen fourteen fifteen sixteen seventeen eighteen nineteen"
    .split(" ")
    .forEach((word, i) => (numberWords[word] = i + 1));
  const tensWords = {};
  "twenty thirty forty fifty sixty seventy eighty ninety"
    .split(" ")
    .forEach((word, i) => (tensWords[word] = (i + 2) * 10));

  // Regex source with one capture group, for building command patterns
  const NUMBER =
    `(\\d+|(?:${Object.keys(tensWords).join("|")})(?:[ -](?:one|two|three|four|five|six|seven|eight|nine))?` +
    `|${Object.keys(numberWords).join("|")})`;

  function parseNumber(text) {
    if (/^\d+$/.test(text)) return parseInt(text, 10);
    return text
      .split(/[ -]/)
      .reduce((sum, word) => sum + (tensWords[word] ?? numberWords[word] ?? NaN), 0);
  }

  // "search for shoes", "find me a blender", "show me towels under $30". The
  // looser verbs skip phrases that mean a page, like "show me my cart".
  const SEARCH_PATTERNS = [
    /^search(?: for)? (.+)$/,
    /^(?:find|look for|show)(?: me)? (?!(?:(?:me|all|the|my|your|voice|shopping|main) )*(?:all|everything|products?|items|catalog|cart|bag|total|help|commands|home|homepage|menu|page)$)(.+)$/,
  ];

  const dock = document.querySelector("[data-voice-dock]");

  const inert = {
    available: false,
    register() {},
    run() {},
    reply() {},
    say() {},
    navigate(url) {
      window.location.href = url;
    },
    start() {},
    stop() {},
    toggle() {},
    isListening: () => false,
    commands: () => [],
    SEARCH_PATTERNS,
    NUMBER,
    parseNumber,
  };

  if (!dock) return inert;

  const orb = dock.querySelector("[data-voice-toggle]");
  const heardEl = dock.querySelector("[data-voice-heard]");
  const replyEl = dock.querySelector("[data-voice-reply]");
  const chipsEl = dock.querySelector("[data-voice-chips]");
  const muteButton = dock.querySelector("[data-voice-mute]");

  const IDLE_PROMPT = window.matchMedia("(pointer: coarse)").matches
    ? "Tap the mic, then speak."
    : "Tap the mic or press Space, then say a command.";
  const MAX_CHIPS = 5;
  const RESUME_WITHIN_MS = 10000;
  const reducedMotion = window.matchMedia("(prefers-reduced-motion: reduce)").matches;

  const pageCommands = [];
  const globalCommands = [];

  // What the user asked for, vs. what the browser is currently doing. The
  // browser ends continuous sessions on its own after silence, so we restart
  // until the user turns voice off.
  let wantListening = false;
  let running = false;
  // The reply being read aloud. The mic is paused meanwhile, so the app never
  // hears itself.
  let utterance = null;
  // Listening was resumed after a voice navigation, without a click on this page
  let resumedWithoutClick = false;

  const Recognition = window.SpeechRecognition || window.webkitSpeechRecognition;
  const recognition = Recognition ? new Recognition() : null;

  // ---------- Caption ----------

  function showPrompt(text) {
    heardEl.textContent = text;
    heardEl.className = "dock-heard is-placeholder";
  }

  function showHeard(text, interim = false) {
    heardEl.textContent = text;
    heardEl.className = interim ? "dock-heard is-interim" : "dock-heard";
  }

  function reply(message, tone = "ok") {
    replyEl.textContent = message;
    replyEl.dataset.tone = tone;
  }

  // Shows a reply and, while voice is on, reads it aloud
  function say(message, tone = "ok") {
    reply(message, tone);
    speak(message);
  }

  function clearCaption() {
    showPrompt(wantListening ? "Listening…" : IDLE_PROMPT);
    reply("");
  }

  let flashTimer;
  function flash(className) {
    dock.classList.remove("is-understood", "is-missed");
    void dock.offsetWidth; // restart the animation
    dock.classList.add(className);
    clearTimeout(flashTimer);
    flashTimer = setTimeout(() => dock.classList.remove(className), 600);
  }

  // ---------- Spoken replies ----------

  const canSpeak = Boolean(recognition && window.speechSynthesis);
  let muted = localStorage.getItem(STORAGE_KEYS.voiceMuted) === "1";
  let speechTimeout;

  function speak(message) {
    if (!canSpeak || muted || !wantListening) return;
    const text = message.replace(/ × /g, " ").replace(/["“”…]/g, "").trim();
    if (!text) return;

    const next = new SpeechSynthesisUtterance(text);
    next.lang = "en-US";
    // Ignore events from a reply that a newer one has already replaced
    const done = () => {
      if (utterance === next) finishSpeaking();
    };
    next.addEventListener("end", done);
    next.addEventListener("error", done);

    utterance = next;
    recognition.abort();
    updateOrb();
    window.speechSynthesis.cancel();
    window.speechSynthesis.speak(next);
    // Browsers sometimes never report the end; don't leave the mic paused
    clearTimeout(speechTimeout);
    speechTimeout = setTimeout(done, 3000 + text.length * 120);
  }

  function finishSpeaking() {
    if (!utterance) return;
    utterance = null;
    clearTimeout(speechTimeout);
    window.speechSynthesis.cancel();
    updateOrb();
    if (wantListening) start();
  }

  function setMuted(next) {
    muted = next;
    localStorage.setItem(STORAGE_KEYS.voiceMuted, muted ? "1" : "0");
    updateMuteButton();
    if (muted) finishSpeaking();
  }

  function updateMuteButton() {
    const label = muted ? "Turn on spoken replies" : "Turn off spoken replies";
    muteButton.innerHTML = muted ? Icons.volumeOff : Icons.volume;
    muteButton.setAttribute("aria-label", label);
    muteButton.title = label;
  }

  // ---------- Listening state ----------

  function start() {
    if (!recognition) return;
    wantListening = true;
    updateOrb();
    // The mic comes back by itself once the current reply has been read
    if (!running && !utterance) {
      try {
        recognition.start();
      } catch (err) {
        // InvalidStateError: already starting; the "start" event will follow.
      }
    }
    startMeter();
  }

  function stop() {
    if (!recognition) return;
    wantListening = false;
    finishSpeaking();
    updateOrb();
    recognition.stop();
    stopMeter();
  }

  function toggle() {
    wantListening ? stop() : start();
  }

  function updateOrb() {
    dock.dataset.state = !wantListening ? "idle" : utterance ? "speaking" : "listening";
    orb.setAttribute("aria-pressed", String(wantListening));
    orb.setAttribute(
      "aria-label",
      wantListening ? "Turn off voice control" : "Turn on voice control"
    );
    if (heardEl.classList.contains("is-placeholder")) {
      showPrompt(wantListening ? "Listening…" : IDLE_PROMPT);
    }
  }

  // ---------- Live mic level for the orb ring ----------
  // Optional: if the browser won't give us a second audio stream, the CSS
  // pulse animation is used instead.

  const meter = { stream: null, context: null, frame: 0, starting: false };

  async function startMeter() {
    if (reducedMotion || meter.stream || meter.starting) return;
    if (!navigator.mediaDevices?.getUserMedia) return;
    meter.starting = true;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (!wantListening) {
        stream.getTracks().forEach((track) => track.stop());
        return;
      }
      const context = new AudioContext();
      const analyser = context.createAnalyser();
      analyser.fftSize = 256;
      context.createMediaStreamSource(stream).connect(analyser);
      const samples = new Uint8Array(analyser.fftSize);

      meter.stream = stream;
      meter.context = context;
      dock.dataset.level = "";

      const tick = () => {
        analyser.getByteTimeDomainData(samples);
        let sum = 0;
        for (const sample of samples) {
          const x = (sample - 128) / 128;
          sum += x * x;
        }
        const level = Math.min(1, Math.sqrt(sum / samples.length) * 5);
        orb.style.setProperty("--level", level.toFixed(3));
        meter.frame = requestAnimationFrame(tick);
      };
      tick();
    } catch (err) {
      // Keep the CSS pulse fallback.
    } finally {
      meter.starting = false;
    }
  }

  function stopMeter() {
    cancelAnimationFrame(meter.frame);
    meter.stream?.getTracks().forEach((track) => track.stop());
    meter.context?.close();
    meter.stream = null;
    meter.context = null;
    delete dock.dataset.level;
    orb.style.setProperty("--level", 0);
  }

  // ---------- Recognition ----------

  if (recognition) {
    recognition.lang = "en-US";
    recognition.continuous = true;
    recognition.interimResults = true;

    recognition.addEventListener("start", () => {
      running = true;
    });

    recognition.addEventListener("end", () => {
      running = false;
      if (wantListening) start();
    });

    recognition.addEventListener("error", (e) => {
      if (resumedWithoutClick && e.error === "not-allowed") {
        // Some browsers need a click before listening again on a new page.
        resumedWithoutClick = false;
        wantListening = false;
        updateOrb();
        stopMeter();
        showPrompt("Tap the mic to keep talking.");
        return;
      }

      const fatal = {
        "not-allowed":
          "Microphone access is blocked. Allow it in your browser's site settings.",
        "service-not-allowed":
          "Speech recognition isn't allowed here. Try Chrome or Edge on localhost or https.",
        "audio-capture": "No microphone was found.",
        network: "Speech recognition needs an internet connection.",
      };
      if (fatal[e.error]) {
        wantListening = false;
        updateOrb();
        stopMeter();
        reply(fatal[e.error], "warn");
      }
      // "no-speech" and "aborted" are routine; the "end" handler restarts.
    });

    recognition.addEventListener("result", (e) => {
      resumedWithoutClick = false;
      let interim = "";
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const result = e.results[i];
        if (result.isFinal) {
          run(result[0].transcript.trim());
        } else {
          interim += result[0].transcript;
        }
      }
      if (interim.trim()) showHeard(interim.trim(), true);
    });

    orb.addEventListener("click", () => {
      resumedWithoutClick = false;
      toggle();
    });

    // Space toggles the mic, unless the user is typing or on a control
    document.addEventListener("keydown", (e) => {
      if (e.code !== "Space" || e.repeat || e.ctrlKey || e.metaKey || e.altKey) return;
      if (e.target.closest?.("input, textarea, select, button, a, [contenteditable]")) return;
      e.preventDefault();
      resumedWithoutClick = false;
      toggle();
    });
  }

  // ---------- Matching ----------

  // Runs a command from text, exactly as if it had been spoken
  function run(heard) {
    const text = normalize(heard);
    if (!text) return;
    showHeard(heard);

    const match = bestMatch(pageCommands, text) || bestMatch(globalCommands, text);
    if (!match) {
      flash("is-missed");
      say(`No command matched. Try "what can I say".`, "warn");
      return;
    }

    reply("");
    const result = match.command.handler(match.groups, text);
    const failed = Boolean(result?.error);
    flash(failed ? "is-missed" : "is-understood");
    if (typeof result === "string") say(result);
    else if (result?.text) say(result.text, failed ? "warn" : "ok");
  }

  function normalize(text) {
    return text
      .toLowerCase()
      .replace(/’/g, "'")
      .replace(/[,!?;:"“”]|\.(?!\d)/g, "") // keeps the point in "19.99"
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

  function toCommand({ patterns = [], phrases = [], handler, hint, title, description, examples, target, when }) {
    return {
      patterns,
      phrases: phrases.map(normalize),
      handler,
      hint,
      title,
      description,
      examples: examples ?? phrases.slice(0, 3),
      target,
      when,
    };
  }

  /**
   * Add a command for the current page.
   * @param {object} command
   * @param {RegExp[]} [command.patterns] tested against the lowercased,
   *   punctuation-free transcript; anchor them with ^ and $
   * @param {string[]} [command.phrases] matched as whole words anywhere in it
   * @param {string} [command.hint] example shown as a suggestion chip; it
   *   must itself match this command
   * @param {() => boolean} [command.when] hides the chip while it returns false
   * @param {(groups: string[], text: string) => string | {text: string, error?: boolean} | void} command.handler
   *   may return a reply for the caption; { error: true } shows it as a miss
   */
  function register(command) {
    pageCommands.push(toCommand(command));
    scheduleChips();
  }

  // Global commands with a title, for the help page
  function commands() {
    return globalCommands
      .filter((command) => command.title)
      .map(({ title, description, examples }) => ({ title, description, examples }));
  }

  // ---------- Suggestion chips ----------

  let chipsQueued = false;
  function scheduleChips() {
    if (chipsQueued) return;
    chipsQueued = true;
    queueMicrotask(() => {
      chipsQueued = false;
      renderChips();
    });
  }

  function renderChips() {
    const hints = [...pageCommands, ...globalCommands]
      .filter((c) => c.hint && c.target !== currentPage() && (!c.when || c.when()))
      .slice(0, MAX_CHIPS)
      .map((c) => c.hint);

    chipsEl.replaceChildren(
      ...hints.map((hint) => {
        const chip = document.createElement("button");
        chip.type = "button";
        chip.className = "chip chip-say";
        chip.textContent = hint;
        chip.title = "Run this command";
        chip.addEventListener("click", () => run(hint));
        return chip;
      })
    );
  }

  // ---------- Navigation ----------

  function currentPage() {
    return window.location.pathname.split("/").pop() || "index.html";
  }

  function isSignedIn() {
    return Boolean(
      localStorage.getItem(STORAGE_KEYS.currentUser) ||
        sessionStorage.getItem(STORAGE_KEYS.currentUser)
    );
  }

  // Voice stays on across page changes, whether by command, link, or redirect.
  // The timestamp keeps it from switching on again after a detour elsewhere.
  function rememberListening() {
    if (wantListening) sessionStorage.setItem(STORAGE_KEYS.voiceResume, String(Date.now()));
  }

  function resumeListening() {
    const leftAt = Number(sessionStorage.getItem(STORAGE_KEYS.voiceResume));
    sessionStorage.removeItem(STORAGE_KEYS.voiceResume);
    if (Date.now() - leftAt > RESUME_WITHIN_MS) return;
    resumedWithoutClick = true;
    start();
    // Confirm where the user landed. Page scripts run after this, so a page
    // can replace it with something more useful.
    say(document.title.split(" · ")[0]);
  }

  // Returns a reply only when there's nowhere to go
  function navigate(url, label) {
    if (currentPage() === url) return "You're already here.";
    rememberListening();
    stop();
    reply(`Opening ${label}…`);
    window.location.href = url;
  }

  // ---------- Global commands ----------

  function addGlobal(command) {
    globalCommands.push(toCommand(command));
  }

  addGlobal({
    title: "Go home",
    description: "Back to the start page.",
    examples: ["go home", "take me home", "start over"],
    hint: "go home",
    target: "index.html",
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
    title: "Browse products",
    description: "Open the catalog, where every product has a number.",
    examples: ["show products", "browse products", "what do you sell"],
    hint: "show products",
    target: "products.html",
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
      "keep shopping",
      "continue shopping",
    ],
    handler: () => navigate("products.html", "products"),
  });

  // The products page replaces this with a search that doesn't reload
  addGlobal({
    title: "Search the catalog",
    description: "By name, keyword, or price, from any page.",
    examples: ["search for shoes", "find men's shirts", "show me towels under $30"],
    hint: "search for shoes",
    target: "products.html",
    patterns: SEARCH_PATTERNS,
    handler: ([, term]) =>
      navigate(`products.html?q=${encodeURIComponent(term)}`, `results for “${term}”`),
  });

  addGlobal({
    title: "Open your cart",
    description: "Review items and check out.",
    examples: ["go to my cart", "what's in my cart", "checkout"],
    hint: "open my cart",
    target: "cart.html",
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
      "check out",
      "review cart",
    ],
    handler: () => navigate("cart.html", "your cart"),
  });

  addGlobal({
    title: "Hear your total",
    description: "How many items you have and what they cost.",
    examples: ["what's my total", "how much is my cart"],
    hint: "what's my total",
    when: () => CartStore.count() > 0,
    phrases: [
      "my total",
      "the total",
      "cart total",
      "total price",
      "how much is my cart",
      "how much is my order",
      "how much do i owe",
    ],
    handler: () => CartStore.describe(),
  });

  function scrollPage(options) {
    window[options.by ? "scrollBy" : "scrollTo"]({
      top: options.by ?? options.to,
      behavior: reducedMotion ? "auto" : "smooth",
    });
  }

  addGlobal({
    title: "Scroll the page",
    description: "Move around without touching the mouse.",
    examples: ["scroll down", "scroll up", "back to top"],
    patterns: [
      /^(?:scroll|page|go) (down|up)$/,
      /^(?:(?:scroll|go) )?(?:back )?to (?:the )?(top|bottom)$/,
    ],
    handler: ([, where]) => {
      const step = window.innerHeight * 0.7;
      if (where === "down") scrollPage({ by: step });
      if (where === "up") scrollPage({ by: -step });
      if (where === "top") scrollPage({ to: 0 });
      if (where === "bottom") scrollPage({ to: document.documentElement.scrollHeight });
    },
  });

  addGlobal({
    title: "See every command",
    description: "Open this help page.",
    examples: ["what can I say", "help", "show commands"],
    hint: "what can I say",
    target: "help.html",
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
    title: "Sign in",
    description: "Open the sign-in page. You need an account to check out.",
    examples: ["sign in", "log in"],
    hint: "sign in",
    target: "login.html",
    when: () => !isSignedIn(),
    phrases: ["sign in", "log in", "login", "sign me in", "log me in"],
    handler: () => {
      if (isSignedIn()) return "You're already signed in.";
      return navigate("login.html", "sign in");
    },
  });

  addGlobal({
    title: "Sign out",
    description: "Sign out of your account.",
    examples: ["log out", "sign out"],
    hint: "log out",
    when: isSignedIn,
    phrases: ["log out", "logout", "log me out", "sign out", "sign me out"],
    handler: () => {
      if (!isSignedIn()) return { error: true, text: "You're not signed in." };
      stop();
      reply("Signing you out…");
      window.auth.logout();
    },
  });

  addGlobal({
    title: "Mute or unmute replies",
    description: "Choose whether replies are read aloud. The caption always shows them.",
    examples: ["mute", "unmute"],
    patterns: [/^(un)?mute(?: replies| voice)?$/],
    handler: ([, un]) => {
      if (!canSpeak) return { error: true, text: "This browser can't read replies aloud." };
      setMuted(!un);
      return un ? "Replies are on." : "Replies are muted.";
    },
  });

  addGlobal({
    title: "Clear the caption",
    description: "Reset what's shown in the voice bar.",
    examples: ["clear"],
    patterns: [/^clear(?: the)?(?: screen| transcript| text| caption)?$/],
    handler: clearCaption,
  });

  // ---------- Init ----------

  showPrompt(IDLE_PROMPT);
  scheduleChips();
  CartStore.subscribe(scheduleChips);

  if (canSpeak) {
    updateMuteButton();
    muteButton.hidden = false;
    muteButton.addEventListener("click", () => setMuted(!muted));
  }

  if (!recognition) {
    orb.disabled = true;
    orb.setAttribute("aria-label", "Voice input needs Chrome or Edge");
    orb.title = "Voice input needs Chrome or Edge";
    dock.dataset.state = "unsupported";
    showPrompt("Voice input needs Chrome or Edge. Tap a suggestion to try a command.");
  } else {
    window.addEventListener("pagehide", () => {
      rememberListening();
      stop();
    });
    window.addEventListener("pageshow", (e) => {
      if (e.persisted) resumeListening();
    });
    // A protected page is about to redirect to the login page; resume there.
    const redirecting = window.pageProtection && !window.pageProtection.isLoggedIn();
    if (!redirecting) resumeListening();
  }

  return {
    available: Boolean(recognition),
    register,
    run,
    reply,
    say,
    navigate,
    start,
    stop,
    toggle,
    isListening: () => wantListening,
    commands,
    SEARCH_PATTERNS,
    NUMBER,
    parseNumber,
  };
})();

window.Voice = Voice;
