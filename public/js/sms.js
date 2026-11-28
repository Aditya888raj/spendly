// ---------- Parsing ----------
function splitMessages(raw) {
  // messages are separated by a blank line
  const chunks = raw.split(/\n\s*\n/).map((s) => s.trim()).filter(Boolean);

  // if everything was pasted as single lines, treat each line as one message
  if (chunks.length === 1) {
    const lines = chunks[0].split("\n").map((l) => l.trim()).filter(Boolean);
    if (lines.length > 1 && lines.every((l) => /(?:rs\.?|inr|₹)\s*\d/i.test(l))) {
      return lines;
    }
  }
  return chunks;
}

function titleCase(s) {
  return s.toLowerCase().replace(/\b[a-z]/g, (c) => c.toUpperCase());
}

// First money amount that is not a balance
function smsAmount(text) {
  const re = /(?:rs\.?|inr|₹)\s*([\d,]+(?:\.\d{1,2})?)/gi;
  let m;
  while ((m = re.exec(text)) !== null) {
    const before = text.slice(Math.max(0, m.index - 25), m.index).toLowerCase();
    if (/bal|limit|avl|available/.test(before)) continue;
    const n = parseFloat(m[1].replace(/,/g, ""));
    if (n > 0) return n;
  }
  return null;
}

// Shop or person name
function smsMerchant(text) {
  let name = "";

  // UPI/123456789012/ZOMATO
  let m = text.match(/UPI[\/-]\d+[\/-]([A-Za-z][A-Za-z0-9 ]{2,30})/i);
  if (m) name = m[1];

  // "at DOMINOS PIZZA", "to VPA uber@axisbank", "Info: SWIGGY"
  if (!name) {
    m = text.match(/\b(?:at|to|towards|info:?)\s+([A-Za-z0-9@._&'* -]{3,40})/i);
    if (m) name = m[1];
  }

  if (name) {
    const lower = name.toLowerCase();
    const stops = [" on ", " via ", " ref", " upi", " txn", " avl", " bal", " from ", " using ", " for ", " by ", " is ", ".", ",", " -"];
    let cut = name.length;
    stops.forEach((s) => {
      const i = lower.indexOf(s);
      if (i > 0 && i < cut) cut = i;
    });
    name = name
      .slice(0, cut)
      .replace(/^vpa\s+/i, "")
      .split("@")[0]
      .replace(/[^A-Za-z0-9 &'*-]/g, " ")
      .replace(/\s+/g, " ")
      .trim();
  }

  return name.length >= 2 ? titleCase(name.slice(0, 40)) : "";
}

// Turns one SMS into an expense, or says why it was skipped
// (uses findDate and guessCategory from scan.js)
function parseSms(raw) {
  const text = raw.replace(/\s+/g, " ").trim();

  if (/\botp\b|one[- ]time password/i.test(text)) return { skip: "OTP message" };

  const amount = smsAmount(text);
  if (!amount) return { skip: "No amount found" };

  const isDebit = /\b(?:debited|spent|paid|sent|withdrawn|purchase|payment of|deducted|charged)\b/i.test(text);
  if (!isDebit) {
    const received = /credited|received|deposited|refund/i.test(text);
    return { skip: received ? "Money received (not an expense)" : "Not a spending message" };
  }

  const title = smsMerchant(text) || "Bank transaction";
  return {
    title,
    amount,
    date: findDate(text) || todayString(),
    category: guessCategory(text + " " + title) || "Other",
  };
}

// ---------- Import window ----------
const SMS_CATEGORIES = ["Food", "Travel", "Shopping", "Bills", "Entertainment", "Books", "Health", "Other"];

const smsModal = document.getElementById("smsModal");
const smsInput = document.getElementById("smsInput");
const smsResults = document.getElementById("smsResults");
const smsImportBtn = document.getElementById("smsImportBtn");

let smsItems = [];

function openSms() {
  smsInput.value = "";
  smsResults.innerHTML = "";
  smsItems = [];
  smsImportBtn.style.display = "none";
  smsModal.classList.add("show");
}

function closeSms() {
  smsModal.classList.remove("show");
}

function updateImportButton() {
  const n = smsItems.filter((i) => !i.skip && i.checked).length;
  smsImportBtn.textContent = `Import ${n} selected`;
  smsImportBtn.disabled = n === 0;
}

function renderSmsResults() {
  smsResults.innerHTML = smsItems
    .map((item, i) => {
      if (item.skip) {
        return `
          <div class="sms-row skipped">
            <div class="sms-raw">${escapeHtml(item.raw.slice(0, 90))}...</div>
            <div class="sms-reason">Skipped: ${item.skip}</div>
          </div>`;
      }
      const options = SMS_CATEGORIES.map(
        (c) => `<option ${c === item.category ? "selected" : ""}>${c}</option>`
      ).join("");
      return `
        <div class="sms-row">
          <input type="checkbox" class="sms-check" data-i="${i}" ${item.checked ? "checked" : ""} />
          <div class="sms-main">
            <strong>${escapeHtml(item.title)}</strong>
            <span class="sms-meta">${item.date} &middot; ${formatMoney(item.amount)}</span>
            ${item.dup ? '<span class="sms-dup">Possible duplicate</span>' : ""}
          </div>
          <select class="sms-cat" data-i="${i}">${options}</select>
        </div>`;
    })
    .join("");

  smsImportBtn.style.display = smsItems.some((i) => !i.skip) ? "inline-block" : "none";
  updateImportButton();
}

// ---------- Events ----------
document.getElementById("smsBtn").addEventListener("click", openSms);
document.getElementById("smsClose").addEventListener("click", closeSms);
document.getElementById("smsCancel").addEventListener("click", closeSms);
smsModal.addEventListener("click", (e) => {
  if (e.target === smsModal) closeSms();
});

document.getElementById("smsReadBtn").addEventListener("click", function () {
  const messages = splitMessages(smsInput.value);
  if (messages.length === 0) {
    showToast("Paste at least one SMS", "error");
    return;
  }

  smsItems = messages.map((raw) => {
    const r = parseSms(raw);
    if (r.skip) return { skip: r.skip, raw };
    const dup = allExpenses.some((e) => e.amount === r.amount && e.date === r.date);
    return { ...r, dup, checked: !dup };
  });

  renderSmsResults();
});

smsResults.addEventListener("change", function (event) {
  const el = event.target;
  const i = Number(el.dataset.i);
  if (el.classList.contains("sms-check")) smsItems[i].checked = el.checked;
  if (el.classList.contains("sms-cat")) smsItems[i].category = el.value;
  updateImportButton();
});

smsImportBtn.addEventListener("click", async function () {
  const chosen = smsItems.filter((i) => !i.skip && i.checked);
  if (chosen.length === 0) return;

  smsImportBtn.disabled = true;
  let done = 0;

  try {
    for (const item of chosen) {
      await addExpense({
        title: item.title,
        amount: item.amount,
        category: item.category,
        date: item.date,
      });
      done++;
    }
  } catch (err) {
    showToast(err.message, "error");
  }

  await loadExpenses();
  closeSms();
  if (done > 0) showToast(`${done} expense(s) imported`);
});

// Opened from the Home page: expenses.html?action=sms or ?action=scan
(function () {
  const action = new URLSearchParams(location.search).get("action");
  if (action === "sms") openSms();
  if (action === "scan") openModal(null);
  if (action) history.replaceState(null, "", "expenses.html");
})();