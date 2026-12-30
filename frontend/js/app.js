// App shell: login gate, sidebar, top bar and a tiny hash router (#/dashboard, #/history ...).
import { api, auth } from "./api.js";
import { $, $$, esc, icon, toast } from "./ui.js";
import { brandMark, shield, card } from "./art.js";
import { renderLogin } from "./pages/login.js";

const ROUTES = {
  dashboard: { label: "Dashboard", icon: "home", load: () => import("./pages/dashboard.js") },
  analyze: { label: "Analyze Transaction", icon: "search", load: () => import("./pages/analyze.js") },
  history: { label: "Transaction History", icon: "history", load: () => import("./pages/history.js") },
  risk: { label: "Risk Assessment", icon: "shieldCheck", load: () => import("./pages/risk.js") },
  alerts: { label: "Fraud Alerts", icon: "bell", load: () => import("./pages/alerts.js"), badge: true },
  protection: { label: "User Protection", icon: "shield", load: () => import("./pages/protection.js") },
  settings: { label: "Settings", icon: "gear", load: () => import("./pages/settings.js") },
  support: { label: "Bank Support", icon: "phone", load: () => import("./pages/support.js") },
};

const app = $("#app");
let user = null, cleanup = null, navToken = 0;

export function parseHash() {
  const [path, query = ""] = location.hash.replace(/^#\/?/, "").split("?");
  return { page: path || "dashboard", params: Object.fromEntries(new URLSearchParams(query)) };
}
export const go = (path) => { location.hash = "#/" + path; };

function shell() {
  const initials = user.full_name.split(" ").map(w => w[0]).slice(0, 2).join("");
  app.innerHTML = `<div class="shell">
    <aside class="sidebar" id="side">
      <div class="brand">${brandMark()}<h1>PayGuard <span>AI</span></h1><p>Smart. Secure. Safe.</p></div>
      <nav class="nav" aria-label="Main">
        ${Object.entries(ROUTES).map(([k, r]) => `<a href="#/${k}" data-route="${k}">${icon(r.icon)}<span>${r.label}</span>${r.badge ? '<span class="badge hidden" id="nav-badge">0</span>' : ""}</a>`).join("")}
        <button id="logout">${icon("logout")}<span>Logout</span></button>
      </nav>
      <div class="side-art">${card()}</div>
    </aside>
    <div class="main">
      <header class="topbar">
        <button class="menu-btn" id="menu" aria-label="Open menu">${icon("menu")}</button>
        <form class="search" id="gsearch" role="search">${icon("search")}<input id="gq" placeholder="Search transactions, merchants, users..." aria-label="Search transactions"></form>
        <div class="top-right">
          <button class="icon-btn" id="bell" aria-label="Fraud alerts">${icon("bell")}<span class="dot hidden" id="bell-dot">0</span></button>
          <div class="profile"><div class="avatar">${esc(initials)}</div><div><b>${esc(user.full_name)}</b><small>${esc(user.role)}</small></div></div>
        </div>
      </header>
      <main id="view" tabindex="-1"></main>
    </div></div>`;
  $("#logout").onclick = logout;
  $("#bell").onclick = () => go("alerts");
  $("#menu").onclick = () => $("#side").classList.toggle("open");
  $("#side").addEventListener("click", (e) => { if (e.target.closest("a")) $("#side").classList.remove("open"); });
  $("#gsearch").addEventListener("submit", (e) => { e.preventDefault(); const q = $("#gq").value.trim(); go("history" + (q ? `?q=${encodeURIComponent(q)}` : "")); });
}

export async function refreshBadge() {
  try {
    const { open_count } = await api.alerts("open");
    for (const el of [$("#nav-badge"), $("#bell-dot")]) {
      if (!el) continue;
      el.textContent = open_count > 99 ? "99+" : open_count; el.classList.toggle("hidden", !open_count);
    }
  } catch { /* badge is optional */ }
}

async function route() {
  if (!user) return;
  const { page, params } = parseHash();
  const def = ROUTES[page] || ROUTES.dashboard, key = ROUTES[page] ? page : "dashboard";
  const mine = ++navToken;
  $$(".nav a").forEach(a => a.classList.toggle("active", a.dataset.route === key));
  document.title = `${def.label} | PayGuard AI`;
  if (typeof cleanup === "function") cleanup();
  cleanup = null;
  const view = $("#view");
  view.innerHTML = `<div class="skeleton" style="height:240px"></div>`;
  try {
    const mod = await def.load();
    if (mine !== navToken) return;  // user navigated away while loading
    view.innerHTML = "";
    cleanup = await mod.render(view, { user, params, go, refreshBadge });
  } catch (ex) {
    if (mine === navToken) view.innerHTML = `<div class="card empty"><h3>Something went wrong</h3><p>${esc(ex.message)}</p></div>`;
  }
  refreshBadge();
}

function logout() { auth.token = null; user = null; location.hash = ""; start(); }

async function start() {
  if (auth.token) {
    try { user = await api.me(); } catch { auth.token = null; }
  }
  if (!user) return renderLogin(app, (u) => { user = u; start(); });
  shell(); route();
}

window.addEventListener("hashchange", route);
window.addEventListener("pg-logout", () => { if (user) { toast("Session expired. Please sign in again.", true); logout(); } });
start();
