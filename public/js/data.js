const API_URL = "/api/expenses";

// ---------- Login helpers ----------
function getToken() {
  return localStorage.getItem("token");
}

function logout() {
  localStorage.removeItem("token");
  localStorage.removeItem("user");
  clearApiCache().finally(function () {
    window.location.href = "login.html";
  });
}

// If there is no token, send the visitor to the login page
if (!getToken()) {
  window.location.href = "login.html";
}

// Every request to the API carries the token
function authHeaders() {
  return {
    "Content-Type": "application/json",
    Authorization: "Bearer " + getToken(),
  };
}

// Handles errors; a 401 means the token is missing, wrong, or expired
async function checkResponse(res) {
  if (res.status === 401) {
    logout();
    throw new Error("Please log in again.");
  }
  if (!res.ok) {
    const data = await res.json();
    throw new Error(data.message || "Something went wrong");
  }
}

// ---------- Expense API ----------
async function getExpenses() {
  const res = await fetch(API_URL, { headers: authHeaders() });
  await checkResponse(res);
  const list = await res.json();
  // MongoDB uses _id, so copy it to id for the rest of the frontend
  return list.map((e) => ({ ...e, id: e._id }));
}

async function addExpense(expense) {
  if (!navigator.onLine) return queueExpense(expense);

  let res;
  try {
    res = await fetch(API_URL, {
      method: "POST",
      headers: authHeaders(),
      body: JSON.stringify(expense),
    });
  } catch (err) {
    return queueExpense(expense); // network failure
  }
  await checkResponse(res);
}

async function updateExpense(id, changes) {
  const res = await fetch(`${API_URL}/${id}`, {
    method: "PUT",
    headers: authHeaders(),
    body: JSON.stringify(changes),
  });
  await checkResponse(res);
}

async function deleteExpense(id) {
  const res = await fetch(`${API_URL}/${id}`, {
    method: "DELETE",
    headers: authHeaders(),
  });
  await checkResponse(res);
}

async function getBudget() {
  const res = await fetch("/api/budget", { headers: authHeaders() });
  await checkResponse(res);
  const data = await res.json();
  return data.amount;
}

async function saveBudget(amount) {
  const res = await fetch("/api/budget", {
    method: "PUT",
    headers: authHeaders(),
    body: JSON.stringify({ amount }),
  });
  await checkResponse(res);
}

// ---------- Shared helpers ----------
function formatMoney(amount) {
  const sign = amount < 0 ? "-" : "";
  return sign + "₹" + Math.abs(amount).toLocaleString("en-IN");
}

function escapeHtml(text) {
  const div = document.createElement("div");
  div.textContent = text;
  return div.innerHTML;
}

// Show "Hi, <name>" in the navbar if the page has a #greeting element
document.addEventListener("DOMContentLoaded", function () {
  const el = document.getElementById("greeting");
  const user = JSON.parse(localStorage.getItem("user") || "null");
  if (el && user) el.textContent = "Hi, " + user.name;
});

// ---------- Category icons and colors ----------
const CATEGORY_STYLE = {
  Food:          { icon: "🍔", color: "#f97316" },
  Travel:        { icon: "✈️", color: "#0ea5e9" },
  Shopping:      { icon: "🛍️", color: "#ec4899" },
  Bills:         { icon: "💡", color: "#f59e0b" },
  Entertainment: { icon: "🎬", color: "#8b5cf6" },
  Books:         { icon: "📚", color: "#14b8a6" },
  Health:        { icon: "💊", color: "#ef4444" },
  Other:         { icon: "📦", color: "#6b7280" },
};

function categoryIcon(category) {
  return (CATEGORY_STYLE[category] || CATEGORY_STYLE.Other).icon;
}

function categoryColor(category) {
  return (CATEGORY_STYLE[category] || CATEGORY_STYLE.Other).color;
}

// ---------- Toast messages ----------
function showToast(message, type = "success") {
  let box = document.getElementById("toastBox");
  if (!box) {
    box = document.createElement("div");
    box.id = "toastBox";
    document.body.appendChild(box);
  }

  const toast = document.createElement("div");
  toast.className = "toast " + type;
  toast.textContent = message;
  box.appendChild(toast);

  setTimeout(() => {
    toast.classList.add("hide");
    setTimeout(() => toast.remove(), 300);
  }, 2800);
}

// ---------- Receipt image ----------
async function getReceipt(id) {
  const res = await fetch(`${API_URL}/${id}/receipt`, { headers: authHeaders() });
  await checkResponse(res);
  const data = await res.json();
  return data.receipt;
}

// ---------- Logging streak ----------
function dayNumber(dateStr) {
  const [y, m, d] = dateStr.split("-").map(Number);
  return Math.round(Date.UTC(y, m - 1, d) / 86400000);
}

function loggingStreak(list) {
  const days = [...new Set(list.map((e) => e.date))].map(dayNumber).sort((a, b) => a - b);
  if (days.length === 0) return { current: 0, best: 0, loggedToday: false };

  let best = 1;
  let run = 1;
  for (let i = 1; i < days.length; i++) {
    run = days[i] === days[i - 1] + 1 ? run + 1 : 1;
    if (run > best) best = run;
  }

  const now = new Date();
  const today = Math.round(Date.UTC(now.getFullYear(), now.getMonth(), now.getDate()) / 86400000);
  const set = new Set(days);
  const loggedToday = set.has(today);

  // the streak stays alive until the end of today
  let cursor = loggedToday ? today : today - 1;
  let current = 0;
  while (set.has(cursor)) {
    current++;
    cursor--;
  }
  return { current, best, loggedToday };
}

// =====================================================
// Offline support: queue expenses and sync them later
// =====================================================
function clearApiCache() {
  if (!("caches" in window)) return Promise.resolve();
  return caches
    .keys()
    .then(function (keys) {
      return Promise.all(
        keys.filter(function (k) { return k.startsWith("spendly-api"); })
            .map(function (k) { return caches.delete(k); })
      );
    })
    .catch(function () {});
}

// One queue per user, so accounts never mix on a shared device
function queueKey() {
  let id = "me";
  try {
    const u = JSON.parse(localStorage.getItem("user") || "null");
    if (u && u.id) id = u.id;
  } catch (e) { /* ignore */ }
  return "spendly_queue_" + id;
}

function getQueue() {
  try {
    return JSON.parse(localStorage.getItem(queueKey()) || "[]");
  } catch (e) {
    return [];
  }
}

function saveQueue(q) {
  localStorage.setItem(queueKey(), JSON.stringify(q));
}

function queueExpense(expense) {
  if (expense.receipt) {
    throw new Error("You're offline. Receipts can only be saved when you're online.");
  }
  const q = getQueue();
  q.push({
    title: expense.title,
    amount: expense.amount,
    category: expense.category,
    date: expense.date,
  });
  saveQueue(q);
  updateOfflineBanner();
  showToast("Offline: saved on this device. It will sync when you're back online.");
}

function updateOfflineBanner() {
  let bar = document.getElementById("offlineBar");
  const pending = getQueue().length;
  const offline = !navigator.onLine;

  if (!offline && pending === 0) {
    if (bar) bar.remove();
    return;
  }
  if (!bar) {
    bar = document.createElement("div");
    bar.id = "offlineBar";
    document.body.prepend(bar);
  }
  bar.className = offline ? "offline-bar" : "offline-bar syncing";
  bar.textContent = offline
    ? "You're offline. " +
      (pending ? pending + " expense(s) waiting to sync." : "New expenses will sync when you're back online.")
    : pending + " expense(s) syncing...";
}

let flushing = false;

async function flushQueue() {
  if (flushing || !navigator.onLine || !getToken()) return;
  const queue = getQueue();
  if (queue.length === 0) return;

  flushing = true;
  const left = [];
  let done = 0;

  for (let i = 0; i < queue.length; i++) {
    try {
      const res = await fetch(API_URL, {
        method: "POST",
        headers: authHeaders(),
        body: JSON.stringify(queue[i]),
      });
      if (res.ok) {
        done++;
      } else if (res.status === 401 || res.status >= 500) {
        left.push(...queue.slice(i)); // keep them and try again later
        break;
      }
      // any other error means the saved expense is invalid, so it is dropped
    } catch (err) {
      left.push(...queue.slice(i));
      break;
    }
  }

  saveQueue(left);
  flushing = false;
  updateOfflineBanner();
  if (done > 0) {
    showToast(done + " offline expense(s) synced");
    window.dispatchEvent(new Event("expenses-synced"));
  }
}

window.addEventListener("online", function () {
  updateOfflineBanner();
  flushQueue();
});
window.addEventListener("offline", updateOfflineBanner);

document.addEventListener("DOMContentLoaded", function () {
  updateOfflineBanner();
  flushQueue();
});