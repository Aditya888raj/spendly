let expenses = [];
let budget = 0;
let calMonth = new Date(new Date().getFullYear(), new Date().getMonth(), 1);
let selectedDate = null;

const WEEKDAYS = ["Sunday", "Monday", "Tuesday", "Wednesday", "Thursday", "Friday", "Saturday"];

// ---------- Helpers ----------
function pad(n) {
  return String(n).padStart(2, "0");
}

function ymd(d) {
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
}

function sum(list) {
  return list.reduce((s, e) => s + e.amount, 0);
}

function shortMoney(n) {
  if (n < 1000) return String(Math.round(n));
  const k = n / 1000;
  return (k >= 10 ? Math.round(k) : k.toFixed(1).replace(".0", "")) + "k";
}

function rupees(n) {
  return formatMoney(Math.round(n));
}

// Numbers for the current month
function monthInfo() {
  const now = new Date();
  const year = now.getFullYear();
  const month = now.getMonth();
  const today = now.getDate();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const key = `${year}-${pad(month + 1)}`;
  const mine = expenses.filter((e) => e.date.startsWith(key));
  const spent = sum(mine);
  const avg = spent / today;
  return {
    year, month, today, daysInMonth, key, mine, spent, avg,
    projected: avg * daysInMonth,
    daysLeft: daysInMonth - today + 1,
  };
}

// =====================================================
// 1. Forecast
// =====================================================
function renderForecast() {
  const s = monthInfo();
  const box = document.getElementById("forecastBody");

  if (s.spent === 0) {
    box.innerHTML = '<p class="empty">Add some expenses this month to see a forecast.</p>';
    return;
  }

  let note = "";
  let tone = "";
  if (budget > 0) {
    if (s.spent > budget) {
      note = `You are already over budget by ${rupees(s.spent - budget)}.`;
      tone = "bad";
    } else if (s.projected > budget) {
      const runOut = Math.min(s.daysInMonth, Math.max(s.today, Math.ceil(budget / s.avg)));
      note = `At this pace you'll overspend by about ${rupees(s.projected - budget)}, and your budget runs out around day ${runOut}.`;
      tone = "bad";
    } else {
      note = `On track. You're projected to finish about ${rupees(budget - s.projected)} under budget.`;
      tone = "good";
    }
  } else {
    note = "Set a monthly budget on the dashboard to see if you're on track.";
  }

  const scale = Math.max(s.projected, budget, s.spent) * 1.05;
  const pct = (v) => Math.min(100, (v / scale) * 100).toFixed(1);

  box.innerHTML = `
    <div class="fc-label">Projected spending by month end</div>
    <div class="fc-big">${rupees(s.projected)}</div>
    <div class="fc-label">${rupees(s.avg)} a day so far &middot; day ${s.today} of ${s.daysInMonth}</div>
    <div class="fc-bar">
      <div class="fc-spent" style="width:${pct(s.spent)}%"></div>
      <div class="fc-mark proj" style="left:${pct(s.projected)}%"></div>
      ${budget > 0 ? `<div class="fc-mark bud" style="left:${pct(budget)}%"></div>` : ""}
    </div>
    <div class="fc-legend">
      <span><i class="dot-spent"></i>Spent ${rupees(s.spent)}</span>
      <span><i class="dot-proj"></i>Projected</span>
      ${budget > 0 ? `<span><i class="dot-bud"></i>Budget ${rupees(budget)}</span>` : ""}
    </div>
    <p class="fc-note ${tone}">${note}</p>`;
}

// =====================================================
// 2. Can I afford this?
// =====================================================
function renderAfford() {
  const out = document.getElementById("affordResult");
  const amt = parseFloat(document.getElementById("affordAmount").value);
  const name = document.getElementById("affordName").value.trim();

  out.className = "verdict";
  if (isNaN(amt) || amt <= 0) {
    out.innerHTML = "";
    return;
  }

  const s = monthInfo();
  const label = name ? escapeHtml(name) : "this";
  const after = s.spent + amt;
  const projAfter = s.projected + amt;

  if (budget <= 0) {
    out.classList.add("tight");
    out.innerHTML = `Buying ${label} would bring this month's spending to ${rupees(after)}. Set a monthly budget on the dashboard to get a proper verdict.`;
    return;
  }

  const left = budget - after;
  if (left < 0) {
    out.classList.add("bad");
    out.innerHTML = `<strong>Not this month.</strong> ${label} would put you ${rupees(-left)} over your budget.`;
  } else if (projAfter > budget) {
    out.classList.add("tight");
    out.innerHTML = `<strong>You can, but it's tight.</strong> You'd have ${rupees(left)} left, but at your current pace you'd still overspend by about ${rupees(projAfter - budget)}.`;
  } else {
    out.classList.add("ok");
    out.innerHTML = `<strong>Yes, you can afford it.</strong> You'd have ${rupees(left)} left, about ${rupees(left / s.daysLeft)} a day for the next ${s.daysLeft} day(s).`;
  }
}

// =====================================================
// 3. Smart insights
// =====================================================
function totalsByCategory(list) {
  const t = {};
  list.forEach((e) => {
    t[e.category] = (t[e.category] || 0) + e.amount;
  });
  return t;
}

// Titles that repeat once a month at a similar amount (subscriptions, rent, EMIs)
function findRecurring() {
  const groups = {};
  expenses.forEach((e) => {
    const key = e.title.trim().toLowerCase();
    if (!key || key === e.category.toLowerCase()) return; // skip generic quick-add titles
    (groups[key] = groups[key] || []).push(e);
  });

  const found = [];
  Object.values(groups).forEach((items) => {
    const months = new Set(items.map((e) => e.date.slice(0, 7)));
    if (months.size < 2 || months.size !== items.length) return; // 2+ months, one per month
    const avg = sum(items) / items.length;
    if (items.every((e) => Math.abs(e.amount - avg) <= avg * 0.15)) {
      found.push({ title: items[0].title, amount: avg });
    }
  });
  return found.sort((a, b) => b.amount - a.amount);
}

function buildInsights() {
  const list = [];
  if (expenses.length === 0) return list;

  const s = monthInfo();
  const prev = new Date(s.year, s.month - 1, 1);
  const prevKey = `${prev.getFullYear()}-${pad(prev.getMonth() + 1)}`;
  const prevSame = expenses.filter(
    (e) => e.date.startsWith(prevKey) && Number(e.date.slice(8, 10)) <= s.today
  );
  const prevSameTotal = sum(prevSame);

  // Compared with the same point last month
  if (s.spent > 0 && prevSameTotal > 0) {
    const pct = Math.round(((s.spent - prevSameTotal) / prevSameTotal) * 100);
    if (pct === 0) {
      list.push({ icon: "⚖️", tone: "info", title: "Same as last month", text: `You're spending about the same as at this point last month (${rupees(s.spent)}).` });
    } else {
      list.push({
        icon: pct > 0 ? "📈" : "📉",
        tone: pct > 0 ? "up" : "down",
        title: `${Math.abs(pct)}% ${pct > 0 ? "more" : "less"} than last month`,
        text: `By day ${s.today} you've spent ${rupees(s.spent)}, versus ${rupees(prevSameTotal)} at the same point last month.`,
      });
    }

    const cur = totalsByCategory(s.mine);
    const old = totalsByCategory(prevSame);
    let jump = null;
    let drop = null;
    Object.keys(cur).forEach((c) => {
      const diff = cur[c] - (old[c] || 0);
      if (diff > 0 && (!jump || diff > jump.diff)) jump = { c, diff, old: old[c] || 0 };
    });
    Object.keys(old).forEach((c) => {
      const diff = (cur[c] || 0) - old[c];
      if (diff < 0 && (!drop || diff < drop.diff)) drop = { c, diff };
    });
    if (jump) {
      list.push({
        icon: categoryIcon(jump.c), tone: "up",
        title: `${jump.c} is up ${rupees(jump.diff)}`,
        text: jump.old > 0
          ? `That's ${Math.round((jump.diff / jump.old) * 100)}% more than at this point last month.`
          : "You didn't spend on this category at this point last month.",
      });
    }
    if (drop) {
      list.push({ icon: categoryIcon(drop.c), tone: "down", title: `${drop.c} is down ${rupees(-drop.diff)}`, text: "Nice, you're spending less here than at this point last month." });
    }
  }

  // Top category this month
  if (s.spent > 0) {
    const cur = totalsByCategory(s.mine);
    const top = Object.keys(cur).sort((a, b) => cur[b] - cur[a])[0];
    list.push({ icon: categoryIcon(top), tone: "info", title: `Top category: ${top}`, text: `${Math.round((cur[top] / s.spent) * 100)}% of this month's spending (${rupees(cur[top])}).` });

    const big = s.mine.reduce((a, b) => (b.amount > a.amount ? b : a));
    list.push({ icon: "💸", tone: "info", title: `Biggest expense: ${rupees(big.amount)}`, text: `${escapeHtml(big.title)} on ${big.date}.` });
  }

  // Recurring costs
  const rec = findRecurring();
  if (rec.length > 0) {
    const total = rec.reduce((n, r) => n + r.amount, 0);
    const names = rec.slice(0, 3).map((r) => `${escapeHtml(r.title)} (${rupees(r.amount)})`).join(", ");
    list.push({ icon: "🔁", tone: "info", title: `Recurring costs: about ${rupees(total)} a month`, text: `Looks like subscriptions or fixed bills: ${names}.` });
  }

  // Priciest weekday
  if (expenses.length >= 7) {
    const byDay = {};
    expenses.forEach((e) => {
      const wd = new Date(e.date + "T00:00:00").getDay();
      byDay[wd] = byDay[wd] || { total: 0, dates: new Set() };
      byDay[wd].total += e.amount;
      byDay[wd].dates.add(e.date);
    });
    let best = null;
    Object.keys(byDay).forEach((d) => {
      const avg = byDay[d].total / byDay[d].dates.size;
      if (!best || avg > best.avg) best = { d, avg };
    });
    if (best) {
      list.push({ icon: "🗓️", tone: "info", title: `${WEEKDAYS[best.d]} is your priciest day`, text: `On days you spend, ${WEEKDAYS[best.d]}s average ${rupees(best.avg)}.` });
    }
  }

  return list;
}

function renderInsights() {
  const grid = document.getElementById("insightGrid");
  const list = buildInsights();

  if (list.length === 0) {
    grid.innerHTML = '<p class="empty">Add a few expenses and your insights will show up here.</p>';
    return;
  }

  grid.innerHTML = list
    .map(
      (i, n) => `
      <div class="insight ${i.tone}" style="animation-delay:${n * 0.05}s">
        <span class="i-icon">${i.icon}</span>
        <div><strong>${i.title}</strong><span>${i.text}</span></div>
      </div>`
    )
    .join("");
}

// =====================================================
// 4. Calendar heatmap
// =====================================================
// Days in a row (up to today) that stayed within the daily share of the budget
function underBudgetStreak() {
  if (budget <= 0 || expenses.length === 0) return null;

  const now = new Date();
  const limit = budget / new Date(now.getFullYear(), now.getMonth() + 1, 0).getDate();
  const perDate = {};
  expenses.forEach((e) => {
    perDate[e.date] = (perDate[e.date] || 0) + e.amount;
  });
  const earliest = expenses.map((e) => e.date).sort()[0];

  let streak = 0;
  const d = new Date();
  for (let i = 0; i < 400; i++) {
    const key = ymd(d);
    if (key < earliest) break;
    if ((perDate[key] || 0) <= limit) streak++;
    else break;
    d.setDate(d.getDate() - 1);
  }
  return { streak, limit };
}

function renderCalendar() {
  const y = calMonth.getFullYear();
  const m = calMonth.getMonth();
  const key = `${y}-${pad(m + 1)}`;
  const now = new Date();
  const isCurrent = y === now.getFullYear() && m === now.getMonth();
  const daysInMonth = new Date(y, m + 1, 0).getDate();
  const offset = (new Date(y, m, 1).getDay() + 6) % 7; // Monday first

  document.getElementById("calMonth").textContent = calMonth.toLocaleString("en-IN", { month: "long", year: "numeric" });
  document.getElementById("calNext").disabled = isCurrent;

  // Total per day
  const totals = {};
  expenses.forEach((e) => {
    if (e.date.startsWith(key)) {
      const d = Number(e.date.slice(8, 10));
      totals[d] = (totals[d] || 0) + e.amount;
    }
  });
  const values = Object.values(totals);
  const max = values.length ? Math.max(...values) : 0;
  const lastDay = isCurrent ? now.getDate() : daysInMonth;

  let noSpend = 0;
  for (let d = 1; d <= lastDay; d++) if (!totals[d]) noSpend++;

  let busiest = "";
  if (max > 0) {
    const day = Object.keys(totals).find((d) => totals[d] === max);
    busiest = `<span>Highest day: <strong>${day} ${calMonth.toLocaleString("en-IN", { month: "short" })}, ${rupees(max)}</strong></span>`;
  }

  const st = underBudgetStreak();
  document.getElementById("calSummary").innerHTML = `
    <span>Total: <strong>${rupees(values.reduce((a, b) => a + b, 0))}</strong></span>
    <span>No-spend days: <strong>${noSpend}</strong></span>
    ${busiest}
    ${st ? `<span>🔥 Under-budget streak: <strong>${st.streak} day${st.streak === 1 ? "" : "s"}</strong> (within ${rupees(st.limit)} a day)</span>` : ""}`;

  // Cells
  let html = "";
  for (let i = 0; i < offset; i++) html += '<div class="cal-blank"></div>';

  for (let d = 1; d <= daysInMonth; d++) {
    const total = totals[d] || 0;
    const ratio = max > 0 ? total / max : 0;
    const level = total === 0 ? 0 : ratio < 0.25 ? 1 : ratio < 0.5 ? 2 : ratio < 0.75 ? 3 : 4;
    const dateStr = `${key}-${pad(d)}`;
    const classes = [
      "cal-day", `lvl${level}`,
      isCurrent && d === now.getDate() ? "today" : "",
      dateStr === selectedDate ? "sel" : "",
      isCurrent && d > now.getDate() ? "dim" : "",
    ].join(" ");

    html += `<button type="button" class="${classes}" data-date="${dateStr}" title="${d}: ${rupees(total)}">
      <span class="n">${d}</span>
      <span class="amt">${total ? shortMoney(total) : ""}</span>
    </button>`;
  }
  document.getElementById("calGrid").innerHTML = html;
}

function renderDayDetail() {
  const box = document.getElementById("dayDetail");
  if (!selectedDate) {
    box.innerHTML = "";
    return;
  }

  const items = expenses.filter((e) => e.date === selectedDate);
  const label = new Date(selectedDate + "T00:00:00").toLocaleDateString("en-IN", {
    weekday: "long", day: "numeric", month: "long",
  });

  if (items.length === 0) {
    box.innerHTML = `<h3>${label}</h3><p class="empty">No expenses on this day.</p>`;
    return;
  }

  box.innerHTML = `
    <h3>${label} &middot; ${rupees(sum(items))}</h3>
    ${items
      .map(
        (e) => `
      <div class="day-row">
        <span>${categoryIcon(e.category)} ${escapeHtml(e.title)}</span>
        <strong>${formatMoney(e.amount)}</strong>
      </div>`
      )
      .join("")}`;
}

// ---------- Events ----------
document.getElementById("affordAmount").addEventListener("input", renderAfford);
document.getElementById("affordName").addEventListener("input", renderAfford);

document.getElementById("calPrev").addEventListener("click", () => {
  calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() - 1, 1);
  selectedDate = null;
  renderCalendar();
  renderDayDetail();
});

document.getElementById("calNext").addEventListener("click", () => {
  calMonth = new Date(calMonth.getFullYear(), calMonth.getMonth() + 1, 1);
  selectedDate = null;
  renderCalendar();
  renderDayDetail();
});

document.getElementById("calGrid").addEventListener("click", function (event) {
  const cell = event.target.closest(".cal-day");
  if (!cell) return;
  selectedDate = selectedDate === cell.dataset.date ? null : cell.dataset.date;
  renderCalendar();
  renderDayDetail();
});

document.getElementById("logoutBtn").addEventListener("click", logout);

// ---------- Start ----------
async function init() {
  try {
    expenses = await getExpenses();
    budget = await getBudget();
  } catch (err) {
    showToast(err.message, "error");
    return;
  }
  renderForecast();
  renderInsights();
  renderCalendar();
  renderDayDetail();
}

init();