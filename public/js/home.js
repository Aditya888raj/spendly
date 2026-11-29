const grid = document.getElementById("tileGrid");
const modal = document.getElementById("quickModal");
const form = document.getElementById("quickForm");
const errorMsg = document.getElementById("quickError");
const catTitle = document.getElementById("quickCat");
const quickCategory = document.getElementById("quickCategory");
const amountInput = document.getElementById("quickAmount");
const dateInput = document.getElementById("quickDate");
const noteInput = document.getElementById("quickNote");
const confirmBtn = document.getElementById("quickConfirm");
const voiceHeard = document.getElementById("voiceHeard");

let selectedCategory = null;

// ---------- Dates ----------
function fmtDate(d) {
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

// 0 = today, -1 = yesterday
function localDate(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  return fmtDate(d);
}

// ---------- Category boxes ----------
const CATEGORY_NAMES = Object.keys(CATEGORY_STYLE);

grid.innerHTML = CATEGORY_NAMES.map(
  (name, i) => `
    <button type="button" class="tile" data-cat="${name}"
            style="--tile-color:${categoryColor(name)}; animation-delay:${i * 0.05}s">
      <span class="tile-icon">${categoryIcon(name)}</span>
      <span class="tile-name">${name}</span>
    </button>`
).join("");

quickCategory.innerHTML = CATEGORY_NAMES.map(
  (name) => `<option value="${name}">${categoryIcon(name)} ${name}</option>`
).join("");

// ---------- Quick add window ----------
function showError(text) {
  errorMsg.textContent = text;
  errorMsg.style.display = "block";
}

function setCategory(category) {
  selectedCategory = category;
  quickCategory.value = category;
  catTitle.textContent = `${categoryIcon(category)} ${category}`;
}

function openQuick(category) {
  form.reset();
  setCategory(category);
  dateInput.value = localDate(0);
  errorMsg.style.display = "none";
  voiceHeard.style.display = "none";
  modal.classList.add("show");
  setTimeout(() => amountInput.focus(), 60);
}

function closeQuick() {
  modal.classList.remove("show");
}

grid.addEventListener("click", function (event) {
  const tile = event.target.closest(".tile");
  if (tile) openQuick(tile.dataset.cat);
});

quickCategory.addEventListener("change", () => setCategory(quickCategory.value));

document.getElementById("quickClose").addEventListener("click", closeQuick);
document.getElementById("quickCancel").addEventListener("click", closeQuick);
modal.addEventListener("click", (e) => {
  if (e.target === modal) closeQuick();
});
document.addEventListener("keydown", (e) => {
  if (e.key === "Escape") closeQuick();
});

document.getElementById("chipToday").addEventListener("click", () => {
  dateInput.value = localDate(0);
});
document.getElementById("chipYesterday").addEventListener("click", () => {
  dateInput.value = localDate(-1);
});

// ---------- Confirm ----------
form.addEventListener("submit", async function (event) {
  event.preventDefault();

  const amount = parseFloat(amountInput.value);
  const date = dateInput.value;
  const note = noteInput.value.trim();

  if (isNaN(amount) || amount <= 0) {
    showError("Enter an amount greater than 0.");
    return;
  }
  if (!date) {
    showError("Please choose a date.");
    return;
  }

  confirmBtn.disabled = true;
  try {
    await addExpense({
      title: note || selectedCategory,
      amount,
      category: selectedCategory,
      date,
    });
    closeQuick();
    showToast(`${categoryIcon(selectedCategory)} ${formatMoney(amount)} added to ${selectedCategory}`);
  } catch (err) {
    showError(err.message);
  } finally {
    confirmBtn.disabled = false;
  }
});

// =====================================================
// Voice entry (uses the browser's built-in speech recognition)
// =====================================================
const SpeechRec = window.SpeechRecognition || window.webkitSpeechRecognition;
const voiceCard = document.getElementById("voiceCard");
const voiceTitle = document.getElementById("voiceTitle");
const voiceHint = document.getElementById("voiceHint");
const VOICE_HINT = 'Say "250 for lunch yesterday"';

const VOICE_MONTHS = { jan: 0, feb: 1, mar: 2, apr: 3, may: 4, jun: 5, jul: 6, aug: 7, sep: 8, oct: 9, nov: 10, dec: 11 };

const VOICE_WORDS = {
  Food: ["lunch", "dinner", "breakfast", "snack", "snacks", "food", "pizza", "burger", "coffee", "tea", "chai", "swiggy", "zomato", "restaurant", "cafe", "grocery", "groceries", "biryani", "meal", "juice", "icecream"],
  Travel: ["uber", "ola", "rapido", "taxi", "cab", "auto", "rickshaw", "petrol", "diesel", "fuel", "bus", "metro", "train", "flight", "ticket", "travel", "toll", "parking"],
  Shopping: ["shopping", "clothes", "shirt", "shoes", "amazon", "flipkart", "myntra", "mall", "bag", "gift"],
  Bills: ["bill", "electricity", "recharge", "rent", "wifi", "internet", "water", "gas", "emi", "subscription", "insurance"],
  Entertainment: ["movie", "movies", "cinema", "netflix", "game", "games", "concert", "party", "spotify"],
  Books: ["book", "books", "novel", "notebook", "stationery", "textbook", "magazine"],
  Health: ["medicine", "medicines", "pharmacy", "doctor", "hospital", "medical", "gym", "dentist", "clinic"],
};

const VOICE_FILLER = new Set([
  "rupees", "rupee", "rs", "inr", "bucks", "spent", "spend", "paid", "pay", "add", "added", "for", "on", "of", "at",
  "in", "the", "a", "an", "i", "my", "me", "to", "and", "with", "was", "were", "it", "expense", "cost", "costs",
  "bought", "buy", "got", "get",
]);

function dateFromMonthDay(monthIndex, day) {
  if (day < 1 || day > 31) return null;
  const now = new Date();
  let d = new Date(now.getFullYear(), monthIndex, day);
  if (d.getMonth() !== monthIndex) return null; // invalid day for this month
  if (d > now) d = new Date(now.getFullYear() - 1, monthIndex, day);
  return fmtDate(d);
}

function parseSpoken(raw) {
  let text = raw.toLowerCase().replace(/(\d),(\d{3})/g, "$1$2"); // 1,200 -> 1200
  let date = null;
  let m;

  // Date words
  if (/day before yesterday/.test(text)) {
    date = localDate(-2);
    text = text.replace(/day before yesterday/, " ");
  } else if (/\byesterday\b/.test(text)) {
    date = localDate(-1);
    text = text.replace(/\byesterday\b/, " ");
  } else if (/\btoday\b/.test(text)) {
    date = localDate(0);
    text = text.replace(/\btoday\b/, " ");
  } else if ((m = text.match(/(\d+)\s+days?\s+ago/))) {
    date = localDate(-Number(m[1]));
    text = text.replace(m[0], " ");
  }

  // "12 november" or "november 12"
  if (!date) {
    const mon = "jan|feb|mar|apr|may|jun|jul|aug|sep|oct|nov|dec";
    const dayFirst = new RegExp(`(\\d{1,2})(?:st|nd|rd|th)?\\s+(?:of\\s+)?(${mon})[a-z]*`);
    const monthFirst = new RegExp(`(${mon})[a-z]*\\s+(\\d{1,2})(?:st|nd|rd|th)?`);
    if ((m = text.match(dayFirst))) {
      date = dateFromMonthDay(VOICE_MONTHS[m[2]], Number(m[1]));
      if (date) text = text.replace(m[0], " ");
    } else if ((m = text.match(monthFirst))) {
      date = dateFromMonthDay(VOICE_MONTHS[m[1]], Number(m[2]));
      if (date) text = text.replace(m[0], " ");
    }
  }

  // Amount ("250", "1.5k", "2k")
  let amount = null;
  if ((m = text.match(/(\d+(?:\.\d+)?)\s*k\b/))) {
    amount = parseFloat(m[1]) * 1000;
    text = text.replace(m[0], " ");
  } else if ((m = text.match(/(\d+(?:\.\d+)?)/))) {
    amount = parseFloat(m[1]);
    text = text.replace(m[0], " ");
  }

  // Category
  let category = "";
  for (const [name, words] of Object.entries(VOICE_WORDS)) {
    if (new RegExp("\\b(" + words.join("|") + ")\\b").test(text)) {
      category = name;
      break;
    }
  }

  // Note: whatever is left after removing filler words
  const note = text
    .replace(/[₹.,!?]/g, " ")
    .split(/\s+/)
    .filter((w) => w && !VOICE_FILLER.has(w))
    .join(" ");

  return {
    amount,
    date,
    category,
    note: note ? note.charAt(0).toUpperCase() + note.slice(1) : "",
  };
}

function resetVoiceUi() {
  voiceCard.classList.remove("listening");
  voiceTitle.textContent = "Speak an expense";
  voiceHint.textContent = VOICE_HINT;
}

function handleSpoken(text) {
  const r = parseSpoken(text);

  if (!r.amount || r.amount <= 0) {
    showToast(`Heard "${text}" but found no amount. Try "250 for lunch".`, "error");
    return;
  }

  openQuick(r.category || "Other");
  amountInput.value = r.amount;
  if (r.date) dateInput.value = r.date;
  noteInput.value = r.note.slice(0, 60);

  voiceHeard.textContent =
    `Heard: "${text}"` + (r.category ? "" : " (no category found, please check it)");
  voiceHeard.style.display = "block";
}

const VOICE_ERRORS = {
  "no-speech": "I didn't hear anything. Try again.",
  "not-allowed": "Microphone access is blocked. Allow it in your browser settings.",
  "service-not-allowed": "Microphone access is blocked. Allow it in your browser settings.",
  "audio-capture": "No microphone found.",
  network: "Voice input needs an internet connection.",
};

let recognizer = null;

voiceCard.addEventListener("click", function () {
  if (!SpeechRec) {
    showToast("Voice input isn't supported in this browser. Try Chrome.", "error");
    return;
  }
  if (recognizer) {
    recognizer.stop(); // tapping again stops listening
    return;
  }

  const rec = new SpeechRec();
  recognizer = rec;
  rec.lang = "en-IN";
  rec.interimResults = true;
  rec.maxAlternatives = 1;
  rec.continuous = false;

  let heard = "";

  rec.onstart = () => {
    voiceCard.classList.add("listening");
    voiceTitle.textContent = "Listening...";
    voiceHint.textContent = "Speak now (tap to stop)";
  };

  rec.onresult = (event) => {
    let text = "";
    for (let i = 0; i < event.results.length; i++) {
      text += event.results[i][0].transcript;
    }
    heard = text;
    voiceHint.textContent = `"${text}"`;
  };

  rec.onerror = (event) => {
    heard = "";
    if (event.error !== "aborted") {
      showToast(VOICE_ERRORS[event.error] || `Voice input failed (${event.error})`, "error");
    }
  };

  rec.onend = () => {
    recognizer = null;
    resetVoiceUi();
    if (heard.trim()) handleSpoken(heard.trim());
  };

  try {
    rec.start();
  } catch (err) {
    recognizer = null;
    resetVoiceUi();
  }
});

document.getElementById("logoutBtn").addEventListener("click", logout);

// Streak chip
(async function () {
  const chip = document.getElementById("streakChip");
  if (!chip) return;
  try {
    const st = loggingStreak(await getExpenses());
    chip.textContent =
      st.current > 0
        ? `🔥 ${st.current}-day streak${st.loggedToday ? "" : " · log today to keep it"}`
        : "🔥 Log an expense to start a streak";
    chip.style.display = "inline-block";
  } catch (e) { /* ignore */ }
})();