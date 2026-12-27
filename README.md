# Voice-Activated E-Commerce Navigation System

A thesis project that lets you shop with your voice. Search the catalog, fill your cart, and check out hands-free, using the browser's Web Speech API.

**[Live demo](https://hphuc112.github.io/voice-commerce-navigator/)** · [Original v1.0 demo](https://hphuc112.github.io/voice-commerce-navigator/v1/) · [Thesis report (PDF)](https://drive.google.com/file/d/18Qc-Nd5Cza-4ciu5AfU5wTjmh1E1n-oj/view?usp=sharing) · [Video walkthrough](https://drive.google.com/drive/folders/18LI0vDNOfUB4_fFyzvjmr18duwB5qCXl?usp=sharing) (shows v1)

![Home page with the voice dock](docs/screenshots/home.jpg)

## Table of Contents

- [Abstract](#abstract)
- [Try It](#try-it)
- [Voice Commands](#voice-commands)
- [Features](#features)
- [Run Locally](#run-locally)
- [How It Works](#how-it-works)
- [What Changed in v2](#what-changed-in-v2)
- [Thesis Components](#thesis-components)
- [Future Work](#future-work)
- [Acknowledgments](#acknowledgments)

## Abstract

This project adds a voice layer to an e-commerce site, providing:

- Hands-free navigation between and within pages
- Voice-controlled cart management: add, remove, change quantities, undo
- Product search by name, keyword, and price
- A complete purchase by voice, from the home page to the receipt

## Try It

Use **Chrome or Edge**. Speech recognition needs an internet connection and microphone access, and these browsers may process the audio on their own servers.

1. Open the [live demo](https://hphuc112.github.io/voice-commerce-navigator/) and tap the mic, or press <kbd>Space</kbd>.
2. Say "show me shoes under $35".
3. Say "add 1 quantity 2".
4. Say "open my cart". When asked to sign in, say "use demo account".
5. Say "checkout".

In browsers without speech recognition, the suggestion chips above the caption bar run the same commands with a click.

## Voice Commands

| Where | Say | What it does |
| --- | --- | --- |
| Anywhere | "go home", "show products", "open my cart", "help" | Opens that page |
| Anywhere | "search for shoes", "find men's shirts", "show me towels under $30" | Searches the catalog |
| Anywhere | "what's my total" | Reads the item count and total |
| Anywhere | "scroll down", "scroll up", "back to top" | Scrolls the page |
| Anywhere | "sign in", "log out" | Opens sign-in, or signs you out |
| Anywhere | "mute", "unmute" | Turns spoken replies off or on |
| Products | "add 3 quantity 2", "add product five" | Adds the product with that number |
| Products | "show all" | Clears the search |
| Cart | "change item 1 to 3", "remove item 2", "clear cart" | Edits the cart |
| Cart | "undo" | Reverts the last voice change |
| Cart | "read my cart", "checkout" | Reads the items, or places the order |
| Sign in | "use demo account" | Signs in with the demo account |
| Receipt | "print receipt" | Opens the print dialog |

Most commands accept several phrasings. The [help page](https://hphuc112.github.io/voice-commerce-navigator/help.html) has more examples.

## Features

### Voice

- One voice dock on every page, with a live caption, a written reply, and suggestions for the current page
- Replies read aloud with SpeechSynthesis. The mic pauses while they play, so the app doesn't hear itself
- Listening carries on when you move to another page
- Numbers work as digits or words, including common mishearings such as "to" for "two"

![Search results filtered by price](docs/screenshots/search.jpg)

### Shopping

- 42 products loaded from JSON, numbered so they can be picked by voice
- Search that matches words in any order and filters by price, for both typed and spoken searches
- A cart that is saved in the browser and synced across tabs
- Registration, sign-in, and a demo account (`demo@example.com` / `demo123`)
- A checkout receipt with an order number. Nothing is charged

![Cart edited by voice](docs/screenshots/cart.jpg)

### Accessibility

- Keyboard access throughout, visible focus, and a skip link
- Replies announced to screen readers through an ARIA live region
- Reduced-motion support
- No issues reported by axe-core on any page, at desktop and phone widths. Automated checks don't catch everything

> **Prototype only:** accounts are stored unencrypted in your browser's local storage. Don't register with a real password.

## Run Locally

There is no build step. The site needs a local server because it loads products with `fetch`.

```bash
git clone https://github.com/hphuc112/voice-commerce-navigator.git
cd voice-commerce-navigator
npx live-server --port=5500
```

The Live Server extension for VS Code also works.

To run the voice command tests (Node.js 20 or later, nothing to install):

```bash
node --test tests/commands.test.js
```

## How It Works

**Stack:** HTML, CSS, and JavaScript with no framework. Web Speech API (SpeechRecognition and SpeechSynthesis), Web Storage API, and Web Audio API for the mic level.

| File | Role |
| --- | --- |
| `js/voice-engine.js` | The only SpeechRecognition instance, command matching, spoken replies, and global commands |
| `js/layout.js` | Shared header, voice dock, and footer |
| `js/cart-store.js` | Single source of truth for the cart |
| `js/products.js`, `js/cart.js`, `js/login.js`, `js/checkout.js` | Page behavior and page-specific commands |
| `css/tokens.css` | Colors, type, and spacing |
| `backend/products.json` | Product catalog |
| `tests/` | Voice command tests |
| `v1/` | Frozen copy of the original thesis prototype |

Each page registers its own commands with `Voice.register()`. The engine tries those first, then the global ones. An exact pattern beats a phrase, and a longer phrase beats a shorter one.

## What Changed in v2

- One shared voice engine replaces the separate voice code on each page
- Voice covers the whole purchase, including editing the cart, signing in, and checking out
- Spoken replies, price filters, and search from any page
- New design with the voice dock on every page
- Fixes for v1 bugs in the demo account button, sign-in redirects, "Remember me", and the terms checkbox

## Thesis Components

- **Literature Review**: Survey of voice UI in e-commerce and accessibility research (Chapter 2)
- **Methodology**: Agile approach with user stories, sprint planning, and iterative prototyping, plus data collection protocols and participant selection (Chapter 3)
- **Prototype Development**: Implementation details of the voice navigator (Chapter 4)
- **Comparative Analysis**: Evaluation of existing voice-navigation solutions (Chapter 5)
- **User Testing**: Usability study with 50 participants to measure efficiency and satisfaction (Chapter 5)
- **Statistical Analysis**: Task completion times, SUS scores, and ANOVA results (Chapter 5)

### Results

These results come from the thesis study of the original prototype (v1). The v2 interface has not been through a user study.

- **Navigation Efficiency:** Voice navigation achieved approximately 52% faster task completion times compared to traditional UI methods.
- **User Satisfaction:** Measured via System Usability Scale (SUS); results indicate high usability across participant groups.

## Future Work

- **Multilingual Support:** Extend voice commands beyond English to other languages and dialects.
- **Advanced NLP:** Understand free-form requests instead of matching known phrasings.
- **Accessibility Testing:** Test with screen reader users and people with motor impairments.
- **Scalability & Security:** Real accounts, payments, and a server-side catalog.
- **User Study of v2:** Measure the new interface against the original results.

## Acknowledgments

- **Thesis Advisor:** Prof. Ly Tu Nga
- **Web Speech API Documentation Team**
- **Open Source Community**
