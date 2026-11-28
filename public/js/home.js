const grid = document.getElementById("tileGrid");
const modal = document.getElementById("quickModal");
const form = document.getElementById("quickForm");
const errorMsg = document.getElementById("quickError");
const catTitle = document.getElementById("quickCat");
const amountInput = document.getElementById("quickAmount");
const dateInput = document.getElementById("quickDate");
const noteInput = document.getElementById("quickNote");
const confirmBtn = document.getElementById("quickConfirm");

let selectedCategory = null;

// Date as YYYY-MM-DD in local time (0 = today, -1 = yesterday)
function localDate(offsetDays) {
  const d = new Date();
  d.setDate(d.getDate() + offsetDays);
  const m = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${m}-${day}`;
}

// ---------- Build the category boxes ----------
grid.innerHTML = Object.keys(CATEGORY_STYLE)
  .map(
    (name, i) => `
    <button type="button" class="tile" data-cat="${name}"
            style="--tile-color:${categoryColor(name)}; animation-delay:${i * 0.05}s">
      <span class="tile-icon">${categoryIcon(name)}</span>
      <span class="tile-name">${name}</span>
    </button>`
  )
  .join("");

// ---------- Quick add window ----------
function showError(text) {
  errorMsg.textContent = text;
  errorMsg.style.display = "block";
}

function openQuick(category) {
  selectedCategory = category;
  catTitle.textContent = `${categoryIcon(category)} ${category}`;
  form.reset();
  dateInput.value = localDate(0);
  errorMsg.style.display = "none";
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

document.getElementById("logoutBtn").addEventListener("click", logout);