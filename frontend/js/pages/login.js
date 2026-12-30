import { api, auth } from "../api.js";
import { shield } from "../art.js";
import { esc } from "../ui.js";

export function renderLogin(root, onDone) {
  let mode = "login";
  function paint(message = "", success = false) {
    const signup = mode === "signup";
    root.innerHTML = `<div class="login auth-page">
      <section class="left"><div class="auth-brand"><span class="auth-mark">✦</span><b>PayGuard <i>AI</i></b></div>
        <div class="auth-copy"><span class="eyebrow">SMART · SECURE · SAFE</span>
          <h1>Confidence in every payment.</h1>
          <p>Understand transaction risk, spot suspicious activity and find the right support when a payment goes wrong.</p>
          <div class="auth-points"><span>✓ AI-powered risk insights</span><span>✓ Clear transaction history</span><span>✓ Practical safety guidance</span></div>
        </div>${shield()}</section>
      <section class="right"><form id="f" novalidate>
        <div class="auth-heading"><span class="eyebrow">${signup ? "GET STARTED" : "WELCOME BACK"}</span>
          <h2>${signup ? "Create your account" : "Sign in to PayGuard"}</h2>
          <p class="muted">${signup ? "Set up your secure workspace in a few steps." : "Enter your details to continue to your dashboard."}</p></div>
        ${signup ? `<div class="field"><label for="name">Full name</label><input id="name" name="full_name" autocomplete="name" placeholder="Your full name" required maxlength="80"></div>` : ""}
        <div class="field"><label for="u">Username</label><input id="u" name="username" autocomplete="username" placeholder="Enter username" required minlength="3" maxlength="30"></div>
        <div class="field"><label for="p">Password</label><input id="p" name="password" type="password" autocomplete="${signup ? "new-password" : "current-password"}" placeholder="${signup ? "At least 8 characters" : "Enter password"}" required minlength="${signup ? 8 : 1}" maxlength="100"></div>
        ${signup ? `<p class="auth-hint">Use at least 8 characters. Never reuse your bank password or UPI PIN.</p>` : ""}
        <div class="err" id="err" role="alert" style="color:${success ? "var(--safe)" : "var(--danger)"}">${esc(message)}</div>
        <button class="btn auth-submit" id="go">${signup ? "Create account" : "Sign in"} <span>→</span></button>
        <p class="auth-switch">${signup ? "Already have an account?" : "New to PayGuard AI?"} <button type="button" class="link" id="switch">${signup ? "Sign in" : "Create an account"}</button></p>
        ${!signup ? `<div class="hint"><b>Demo account</b><br>Username: <code>ayesha</code> &nbsp; Password: <code>PayGuard@123</code></div>` : ""}
      </form></section></div>`;
    root.querySelector("#switch").onclick = () => { mode = signup ? "login" : "signup"; paint(); };
    const form = root.querySelector("#f"), btn = root.querySelector("#go"), err = root.querySelector("#err");
    form.addEventListener("submit", async (e) => {
      e.preventDefault(); err.textContent = ""; btn.disabled = true; btn.textContent = signup ? "Creating account..." : "Signing in...";
      try {
        if (signup) {
          await api.register(form.username.value.trim(), form.full_name.value.trim(), form.password.value);
          mode = "login"; paint("Account created. Please sign in with your new credentials.", true);
        } else {
          const r = await api.login(form.username.value.trim(), form.password.value);
          auth.token = r.token; onDone(r.user);
        }
      } catch (ex) { err.textContent = ex.message; btn.disabled = false; btn.textContent = signup ? "Create account" : "Sign in"; }
    });
  }
  paint();
}
