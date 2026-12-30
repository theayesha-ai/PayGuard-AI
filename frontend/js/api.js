// All communication with the FastAPI backend lives here.
const TOKEN_KEY = "pg_token";

export const auth = {
  get token() { return sessionStorage.getItem(TOKEN_KEY); },
  set token(v) { v ? sessionStorage.setItem(TOKEN_KEY, v) : sessionStorage.removeItem(TOKEN_KEY); },
};

async function request(path, { method = "GET", body, raw = false } = {}) {
  const headers = {};
  if (body) headers["Content-Type"] = "application/json";
  if (auth.token) headers.Authorization = `Bearer ${auth.token}`;
  let res;
  try {
    res = await fetch(`/api${path}`, { method, headers, body: body ? JSON.stringify(body) : undefined });
  } catch {
    throw new Error("Cannot reach the PayGuard server. Is uvicorn running?");
  }
  if (res.status === 401 && !path.startsWith("/auth/login")) {
    auth.token = null;
    window.dispatchEvent(new Event("pg-logout"));
  }
  if (!res.ok) {
    let msg = `Request failed (${res.status})`;
    try {
      const j = await res.json();
      if (typeof j.detail === "string") msg = j.detail;
      else if (Array.isArray(j.detail)) msg = j.detail.map(d => `${(d.loc || []).slice(1).join(".")}: ${d.msg}`).join("; ");
    } catch { /* keep default message */ }
    throw new Error(msg);
  }
  return raw ? res : res.json();
}

const qs = (o) => new URLSearchParams(Object.entries(o).filter(([, v]) => v !== "" && v != null)).toString();

export const api = {
  login: (username, password) => request("/auth/login", { method: "POST", body: { username, password } }),
  register: (username, full_name, password) => request("/auth/register", { method: "POST", body: { username, full_name, password } }),
  me: () => request("/auth/me"),
  analyze: (tx) => request("/transactions/analyze", { method: "POST", body: tx }),
  simulate: (tx) => request("/risk/simulate", { method: "POST", body: tx }),
  transactions: (p) => request(`/transactions?${qs(p)}`),
  transaction: (id) => request(`/transactions/${encodeURIComponent(id)}`),
  exportCsv: (p) => request(`/transactions/export.csv?${qs(p)}`, { raw: true }),
  summary: (range) => request(`/dashboard/summary?range=${range}`),
  insights: () => request("/insights"),
  alerts: (status = "") => request(`/alerts?${qs({ status })}`),
  setAlert: (id, status) => request(`/alerts/${id}`, { method: "PATCH", body: { status } }),
  settings: () => request("/settings"),
  saveSettings: (s) => request("/settings", { method: "PUT", body: s }),
  scanMessage: (text) => request("/protection/scan-message", { method: "POST", body: { text } }),
};
