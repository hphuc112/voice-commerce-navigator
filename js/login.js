// Login page voice commands, so a signed-out shopper can reach checkout
// without touching the keyboard.

const loginForm = document.getElementById("loginForm");

if (Voice.isListening()) Voice.say(`Please sign in. You can say "use demo account".`);

function submitLogin() {
  loginForm.requestSubmit();
  return window.auth.isLoggedIn()
    ? "Signing you in…"
    : { error: true, text: "That email and password don't match an account." };
}

// "use demo account"
Voice.register({
  hint: "use demo account",
  phrases: ["demo account", "use demo", "demo user"],
  handler: () => {
    window.auth.fillDemoCredentials();
    return submitLogin();
  },
});

// "sign in" (with the details already typed)
Voice.register({
  phrases: ["sign in", "log in", "login", "sign me in", "log me in"],
  handler: () =>
    loginForm.checkValidity()
      ? submitLogin()
      : { error: true, text: `Type your email and password, or say "use demo account".` },
});
