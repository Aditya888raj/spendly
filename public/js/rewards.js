let expenses = [];
let budget = 0;

const now = new Date();
let reportMonth = new Date(now.getFullYear(), now.getMonth(), 1);
const reportCanvas = document.getElementById("reportCanvas");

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
function rupees(n) {
  return formatMoney(Math.round(n));
}
function scoreColor(n) {
  return n >= 70 ? "#1fa971" : n >= 50 ? "#f59e0b" : "#e5383b";
}
function gradeOf(n) {
  return n >= 85 ? "Excellent" : n >= 70 ? "Good" : n >= 50 ? "Fair" : "Needs work";
}

// Numbers for any month
function monthStats(year, month) {
  const today = new Date();
  const isCurrent = year === today.getFullYear() && month === today.getMonth();
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const elapsed = isCurrent ? today.getDate() : daysInMonth;
  const key = `${year}-${pad(month + 1)}`;

  const items = expenses.filter((e) => e.date.startsWith(key));
  const spent = sum(items);

  const perDay = {};
  const cats = {};
  items.forEach((e) => {
    const d = Number(e.date.slice(8, 10));
    perDay[d] = (perDay[d] || 0) + e.amount;
    cats[e.category] = (cats[e.category] || 0) + e.amount;
  });

  const limit = budget > 0 ? budget / daysInMonth : 0;
  let daysLogged = 0;
  let underDays = 0;
  for (let d = 1; d <= elapsed; d++) {
    if (perDay[d]) daysLogged++;
    if (limit > 0 ? (perDay[d] || 0) <= limit : !perDay[d]) underDays++;
  }

  return {
    year, month, key, isCurrent, daysInMonth, elapsed, items, spent, cats,
    daysLogged, underDays,
    projected: isCurrent ? (spent / elapsed) * daysInMonth : spent,
  };
}

// 0 to 100: budget pace (40) + tracking habit (30) + daily control (30)
function moneyScore(s) {
  if (s.items.length === 0) return null;

  let budgetPts = 20; // neutral when no budget is set
  if (budget > 0) {
    const over = s.projected / budget - 1;
    budgetPts = over <= 0 ? 40 : Math.max(0, 40 - over * 100);
  }
  const habitPts = (s.daysLogged / s.elapsed) * 30;
  const controlPts = (s.underDays / s.elapsed) * 30;

  return {
    total: Math.min(100, Math.round(budgetPts + habitPts + controlPts)),
    budgetPts: Math.round(budgetPts),
    habitPts: Math.round(habitPts),
    controlPts: Math.round(controlPts),
  };
}

// =====================================================
// Score card
// =====================================================
function renderScore() {
  const body = document.getElementById("scoreBody");
  const s = monthStats(now.getFullYear(), now.getMonth());
  const sc = moneyScore(s);

  if (!sc) {
    body.innerHTML = '<p class="empty">Log some expenses this month to get your score.</p>';
    return;
  }

  let tip = "Great work. Keep it up!";
  if (budget <= 0) tip = "Set a monthly budget on the dashboard to unlock the full score.";
  else if (sc.budgetPts < 30) tip = "You're on pace to go over budget. Slowing down a little would lift your score.";
  else if (sc.habitPts < 18) tip = "Log your spending more days of the month to build a better tracking habit.";
  else if (sc.controlPts < 18) tip = "More days within your daily share of the budget will raise your score.";

  const C = 2 * Math.PI * 64;
  const part = (label, pts, max) => `
    <div>
      <div class="part-top"><span>${label}</span><strong>${pts}/${max}</strong></div>
      <div class="part-bar"><i style="width:${(pts / max) * 100}%"></i></div>
    </div>`;

  body.innerHTML = `
    <div class="score-wrap">
      <div class="ring">
        <svg viewBox="0 0 160 160">
          <circle class="ring-bg" cx="80" cy="80" r="64"></circle>
          <circle class="ring-fg" id="ringFg" cx="80" cy="80" r="64"
                  stroke-dasharray="${C}" stroke-dashoffset="${C}" style="stroke:${scoreColor(sc.total)}"></circle>
        </svg>
        <div class="ring-text"><strong>${sc.total}</strong><span>${gradeOf(sc.total)}</span></div>
      </div>
      <div class="score-parts">
        ${part("Budget pace", sc.budgetPts, 40)}
        ${part("Tracking habit", sc.habitPts, 30)}
        ${part("Daily control", sc.controlPts, 30)}
      </div>
    </div>
    <p class="score-tip">${tip}</p>`;

  setTimeout(() => {
    const ring = document.getElementById("ringFg");
    if (ring) ring.style.strokeDashoffset = C * (1 - sc.total / 100);
  }, 60);
}

// =====================================================
// Streak card
// =====================================================
function renderStreak() {
  const body = document.getElementById("streakBody");
  const st = loggingStreak(expenses);
  const next = [3, 7, 14, 30, 60, 100, 365].find((m) => m > st.current);

  let msg = "Log an expense to start a streak.";
  if (st.current > 0) {
    msg = st.loggedToday
      ? "You've logged today. Come back tomorrow to keep it going!"
      : "Log an expense today to keep your streak alive.";
  }

  // last 7 days
  const logged = new Set(expenses.map((e) => e.date));
  let dots = "";
  for (let i = 6; i >= 0; i--) {
    const d = new Date();
    d.setDate(d.getDate() - i);
    const on = logged.has(ymd(d));
    dots += `<div class="wd ${on ? "on" : ""} ${i === 0 ? "today" : ""}">
               <span>${d.toLocaleDateString("en-IN", { weekday: "short" }).slice(0, 2)}</span>
               <b>${on ? "✓" : ""}</b>
             </div>`;
  }

  body.innerHTML = `
    <div class="streak-big">🔥 <strong>${st.current}</strong> <span>day${st.current === 1 ? "" : "s"}</span></div>
    <p class="streak-msg">${msg}</p>
    <div class="week-dots">${dots}</div>
    <div class="streak-foot">
      <span>Best streak: <strong>${st.best} day${st.best === 1 ? "" : "s"}</strong></span>
      ${next ? `<span>Next goal: <strong>${next} days</strong></span>` : ""}
    </div>
    ${next ? `<div class="part-bar"><i style="width:${Math.min(100, (st.current / next) * 100)}%"></i></div>` : ""}`;
}

// =====================================================
// Badges
// =====================================================
// Month-by-month results for completed months, judged against the current budget
function budgetHistory() {
  const out = { under: 0, run: 0, saver: 0 };
  if (budget <= 0 || expenses.length === 0) return out;

  const first = expenses.map((e) => e.date).sort()[0];
  const today = new Date();
  let y = Number(first.slice(0, 4));
  let m = Number(first.slice(5, 7)) - 1;
  let run = 0;

  while (y < today.getFullYear() || (y === today.getFullYear() && m < today.getMonth())) {
    const s = monthStats(y, m);
    const under = s.items.length > 0 && s.spent <= budget;
    if (under) {
      out.under++;
      run++;
      if (run > out.run) out.run = run;
      if (s.spent <= budget * 0.8) out.saver++;
    } else {
      run = 0;
    }
    m++;
    if (m > 11) { m = 0; y++; }
  }
  return out;
}

const BADGES = [
  { id: "first",   icon: "🌱", name: "First step",     desc: "Log your first expense",              test: (c) => c.count >= 1 },
  { id: "ten",     icon: "📝", name: "Getting going",  desc: "Log 10 expenses",                     test: (c) => c.count >= 10,   prog: (c) => `${Math.min(c.count, 10)}/10` },
  { id: "hundred", icon: "💯", name: "Centurion",      desc: "Log 100 expenses",                    test: (c) => c.count >= 100,  prog: (c) => `${Math.min(c.count, 100)}/100` },
  { id: "budget",  icon: "🎯", name: "Budget setter",  desc: "Set a monthly budget",                test: (c) => c.budget > 0 },
  { id: "s3",      icon: "🔥", name: "3-day streak",   desc: "Log on 3 days in a row",              test: (c) => c.best >= 3,     prog: (c) => `${Math.min(c.best, 3)}/3` },
  { id: "s7",      icon: "⚡", name: "Week warrior",   desc: "Log on 7 days in a row",              test: (c) => c.best >= 7,     prog: (c) => `${Math.min(c.best, 7)}/7` },
  { id: "s30",     icon: "👑", name: "Habit master",   desc: "Log on 30 days in a row",             test: (c) => c.best >= 30,    prog: (c) => `${Math.min(c.best, 30)}/30` },
  { id: "receipt", icon: "🧾", name: "Receipt keeper", desc: "Attach a receipt to an expense",      test: (c) => c.receipts >= 1 },
  { id: "cats",    icon: "🧭", name: "Explorer",       desc: "Use 5 different categories",          test: (c) => c.cats >= 5,     prog: (c) => `${Math.min(c.cats, 5)}/5` },
  { id: "under1",  icon: "✅", name: "Under budget",   desc: "Finish a month within budget",        test: (c) => c.under >= 1 },
  { id: "under3",  icon: "🏆", name: "Triple win",     desc: "Stay within budget 3 months running", test: (c) => c.run >= 3,      prog: (c) => `${Math.min(c.run, 3)}/3` },
  { id: "saver",   icon: "💎", name: "Big saver",      desc: "Finish a month at 80% of budget or less", test: (c) => c.saver >= 1 },
];

function renderBadges() {
  const hist = budgetHistory();
  const ctx = {
    count: expenses.length,
    budget,
    best: loggingStreak(expenses).best,
    receipts: expenses.filter((e) => e.hasReceipt).length,
    cats: new Set(expenses.map((e) => e.category)).size,
    under: hist.under,
    run: hist.run,
    saver: hist.saver,
  };

  const unlocked = BADGES.filter((b) => b.test(ctx));
  document.getElementById("badgeCount").textContent = `${unlocked.length} of ${BADGES.length} unlocked`;

  document.getElementById("badgeGrid").innerHTML = BADGES.map((b, i) => {
    const on = b.test(ctx);
    return `
      <div class="rbadge ${on ? "on" : "off"}" style="animation-delay:${i * 0.04}s">
        <span class="rb-icon">${b.icon}</span>
        <strong>${b.name}</strong>
        <span class="rb-desc">${b.desc}</span>
        ${on ? '<span class="rb-tag">Unlocked</span>'
             : `<span class="rb-tag locked">${b.prog ? b.prog(ctx) : "Locked"}</span>`}
      </div>`;
  }).join("");

  // Toast for badges unlocked since the last visit
  try {
    const user = JSON.parse(localStorage.getItem("user") || "null");
    const key = "spendly_badges_" + (user && user.id ? user.id : "me");
    const seen = JSON.parse(localStorage.getItem(key) || "null");
    if (seen) {
      unlocked.filter((b) => !seen.includes(b.id)).forEach((b, i) => {
        setTimeout(() => showToast(`${b.icon} Badge unlocked: ${b.name}`), 400 + i * 900);
      });
    }
    localStorage.setItem(key, JSON.stringify(unlocked.map((b) => b.id)));
  } catch (e) { /* storage unavailable, skip */ }
}

// =====================================================
// Report card (drawn on a canvas so it can be saved as an image)
// =====================================================
function drawReport() {
  const d = reportMonth;
  const s = monthStats(d.getFullYear(), d.getMonth());
  const sc = moneyScore(s);

  const W = 1080, H = 1400, PAD = 80;
  reportCanvas.width = W;
  reportCanvas.height = H;
  const ctx = reportCanvas.getContext("2d");
  const FONT = 'Inter, "Segoe UI", Arial, sans-serif';

  const text = (t, x, y, size, weight, color, align) => {
    ctx.font = `${weight} ${size}px ${FONT}`;
    ctx.fillStyle = color;
    ctx.textAlign = align || "left";
    ctx.textBaseline = "alphabetic";
    ctx.fillText(t, x, y);
  };

  // Background
  ctx.fillStyle = "#1d2744";
  ctx.fillRect(0, 0, W, H);
  ctx.fillStyle = "#f4573f";
  ctx.fillRect(0, 0, W, 16);
  ctx.save();
  ctx.translate(W - 110, H - 150);
  ctx.rotate(Math.PI / 6);
  ctx.fillStyle = "rgba(255,255,255,0.05)";
  ctx.fillRect(-180, -180, 360, 360);
  ctx.restore();

  // Header
  const user = JSON.parse(localStorage.getItem("user") || "null");
  text("Spendly", PAD, 120, 54, 800, "#ffffff");
  text("MONTHLY REPORT CARD", W - PAD, 112, 24, 600, "rgba(255,255,255,0.6)", "right");
  text(d.toLocaleString("en-IN", { month: "long", year: "numeric" }), PAD, 230, 78, 800, "#ffffff");
  if (user && user.name) text(`for ${user.name}`, PAD, 282, 30, 500, "rgba(255,255,255,0.65)");

  // Total and budget bar
  text("Total spent", PAD, 400, 30, 500, "rgba(255,255,255,0.65)");
  text(formatMoney(s.spent), PAD, 510, 120, 800, "#ffffff");

  const barY = 560;
  const barW = W - PAD * 2;
  ctx.fillStyle = "rgba(255,255,255,0.14)";
  ctx.fillRect(PAD, barY, barW, 26);
  if (budget > 0) {
    const ratio = s.spent / budget;
    ctx.fillStyle = ratio > 1 ? "#e5383b" : "#1fa971";
    ctx.fillRect(PAD, barY, Math.min(1, ratio) * barW, 26);
    text(`${Math.round(ratio * 100)}% of ${formatMoney(budget)} budget`, PAD, barY + 76, 30, 600, ratio > 1 ? "#ff8a8c" : "#7be0b4");
  } else {
    text("No budget set", PAD, barY + 76, 30, 500, "rgba(255,255,255,0.55)");
  }

  // Score ring
  const cx = PAD + 130, cy = 800, r = 105;
  ctx.lineWidth = 26;
  ctx.strokeStyle = "rgba(255,255,255,0.14)";
  ctx.beginPath();
  ctx.arc(cx, cy, r, 0, Math.PI * 2);
  ctx.stroke();
  if (sc) {
    ctx.strokeStyle = scoreColor(sc.total);
    ctx.beginPath();
    ctx.arc(cx, cy, r, -Math.PI / 2, -Math.PI / 2 + (Math.PI * 2 * sc.total) / 100);
    ctx.stroke();
  }
  text(sc ? String(sc.total) : "-", cx, cy + 28, 84, 800, "#ffffff", "center");
  text("MONEY SCORE", cx, cy + r + 70, 22, 600, "rgba(255,255,255,0.6)", "center");
  text(sc ? gradeOf(sc.total) : "No data", cx, cy + r + 110, 32, 700, sc ? scoreColor(sc.total) : "rgba(255,255,255,0.6)", "center");

  // Stats beside the ring
  const topCat = Object.keys(s.cats).sort((a, b) => s.cats[b] - s.cats[a])[0];
  const biggest = s.items.length ? Math.max(...s.items.map((e) => e.amount)) : 0;
  const stats = [
    ["DAYS TRACKED", `${s.daysLogged} of ${s.elapsed}`],
    ["NO-SPEND DAYS", String(s.elapsed - s.daysLogged)],
    ["BIGGEST EXPENSE", biggest ? formatMoney(biggest) : "-"],
  ];
  stats.forEach(([label, value], i) => {
    const y = 740 + i * 100;
    text(label, 470, y, 22, 600, "rgba(255,255,255,0.6)");
    text(value, 470, y + 44, 40, 700, "#ffffff");
  });

  // Top categories
  text("TOP CATEGORIES", PAD, 1100, 22, 600, "rgba(255,255,255,0.6)");
  const top = Object.keys(s.cats).sort((a, b) => s.cats[b] - s.cats[a]).slice(0, 3);
  if (top.length === 0) {
    text("No expenses recorded this month.", PAD, 1170, 30, 500, "rgba(255,255,255,0.55)");
  }
  top.forEach((name, i) => {
    const y = 1165 + i * 68;
    text(`${categoryIcon(name)} ${name}`, PAD, y, 32, 600, "#ffffff");
    text(formatMoney(s.cats[name]), W - PAD, y, 32, 700, "#ffffff", "right");
    ctx.fillStyle = "rgba(255,255,255,0.14)";
    ctx.fillRect(PAD, y + 14, barW, 10);
    ctx.fillStyle = categoryColor(name);
    ctx.fillRect(PAD, y + 14, (s.cats[name] / s.cats[topCat]) * barW, 10);
  });

  text("Know where your money goes.", W / 2, 1362, 24, 500, "rgba(255,255,255,0.5)", "center");

  document.getElementById("repMonth").textContent = d.toLocaleString("en-IN", { month: "long", year: "numeric" });
  document.getElementById("repNext").disabled =
    d.getFullYear() === now.getFullYear() && d.getMonth() === now.getMonth();
}

function downloadReport() {
  const a = document.createElement("a");
  a.href = reportCanvas.toDataURL("image/png");
  a.download = `spendly-${reportMonth.getFullYear()}-${pad(reportMonth.getMonth() + 1)}.png`;
  a.click();
}

async function shareReport() {
  const blob = await new Promise((resolve) => reportCanvas.toBlob(resolve, "image/png"));
  const file = new File([blob], "spendly-report.png", { type: "image/png" });

  if (navigator.canShare && navigator.canShare({ files: [file] })) {
    try {
      await navigator.share({ files: [file], title: "My Spendly report card" });
    } catch (err) {
      if (err.name !== "AbortError") showToast("Could not share. Try Download instead.", "error");
    }
  } else {
    downloadReport();
    showToast("Sharing isn't supported here, so the image was downloaded.");
  }
}

// ---------- Events ----------
document.getElementById("repPrev").addEventListener("click", () => {
  reportMonth = new Date(reportMonth.getFullYear(), reportMonth.getMonth() - 1, 1);
  drawReport();
});
document.getElementById("repNext").addEventListener("click", () => {
  reportMonth = new Date(reportMonth.getFullYear(), reportMonth.getMonth() + 1, 1);
  drawReport();
});
document.getElementById("repDownload").addEventListener("click", downloadReport);
document.getElementById("repShare").addEventListener("click", shareReport);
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

  renderScore();
  renderStreak();
  renderBadges();

  if (document.fonts && document.fonts.ready) await document.fonts.ready;
  drawReport();
}

init();