// ---------- Elements ----------
const tbody = document.getElementById("expenseBody");
const totalLine = document.getElementById("totalLine");
const searchInput = document.getElementById("searchInput");
const filterCategory = document.getElementById("filterCategory");
const filterMonth = document.getElementById("filterMonth");
const sortBy = document.getElementById("sortBy");

const modal = document.getElementById("modal");
const modalTitle = document.getElementById("modalTitle");
const expenseForm = document.getElementById("expenseForm");
const errorMsg = document.getElementById("errorMsg");

const receiptInput = document.getElementById("receiptInput");
const scanStatus = document.getElementById("scanStatus");
const receiptPreview = document.getElementById("receiptPreview");
const receiptModal = document.getElementById("receiptModal");
const receiptImg = document.getElementById("receiptImg");

let allExpenses = [];   // everything loaded from the server
let editingId = null;   // null = adding, otherwise the id being edited

// Receipt state for the open form
let receiptData = null;     // a newly chosen image (data URL), or null
let hadReceipt = false;     // the expense being edited already has a receipt
let removeReceipt = false;  // the user chose to remove it

// ---------- Load from server ----------
async function loadExpenses() {
  try {
    allExpenses = await getExpenses();
    renderExpenses();
  } catch (err) {
    showToast(err.message, "error");
  }
}

// ---------- Render (filter + sort, no server call) ----------
function renderExpenses() {
  let list = [...allExpenses];

  const term = searchInput.value.trim().toLowerCase();
  if (term) {
    list = list.filter((e) => e.title.toLowerCase().includes(term));
  }
  if (filterCategory.value) {
    list = list.filter((e) => e.category === filterCategory.value);
  }
  if (filterMonth.value) {
    list = list.filter((e) => e.date.startsWith(filterMonth.value));
  }

  switch (sortBy.value) {
    case "oldest": list.sort((a, b) => new Date(a.date) - new Date(b.date)); break;
    case "high":   list.sort((a, b) => b.amount - a.amount); break;
    case "low":    list.sort((a, b) => a.amount - b.amount); break;
    case "title":  list.sort((a, b) => a.title.localeCompare(b.title)); break;
    default:       list.sort((a, b) => new Date(b.date) - new Date(a.date));
  }

  const total = list.reduce((sum, e) => sum + e.amount, 0);
  totalLine.textContent = `${list.length} expense(s), total ${formatMoney(total)}`;

  if (list.length === 0) {
    tbody.innerHTML = '<tr><td colspan="5" class="empty">No expenses found.</td></tr>';
    return;
  }

  tbody.innerHTML = list
    .map(
      (e) => `
      <tr>
        <td>${escapeHtml(e.title)}</td>
        <td><span class="badge cat-${e.category}">${categoryIcon(e.category)} ${e.category}</span></td>
        <td>${e.date}</td>
        <td>${formatMoney(e.amount)}</td>
        <td>
          ${e.hasReceipt ? `<button class="action-btn view" data-id="${e.id}">📎 Receipt</button>` : ""}
          <button class="action-btn edit" data-id="${e.id}">Edit</button>
          <button class="action-btn delete" data-id="${e.id}">Delete</button>
        </td>
      </tr>`
    )
    .join("");
}

// ---------- Receipt area inside the form ----------
function setScanStatus(text, isError) {
  scanStatus.textContent = text;
  scanStatus.classList.toggle("bad", !!isError);
}

function renderReceiptArea() {
  if (receiptData) {
    receiptPreview.innerHTML = `
      <img src="${receiptData}" alt="Receipt preview" />
      <button type="button" class="action-btn delete" id="removeReceiptBtn">Remove</button>`;
  } else if (hadReceipt && !removeReceipt) {
    receiptPreview.innerHTML = `
      <span>📎 Receipt attached</span>
      <button type="button" class="action-btn delete" id="removeReceiptBtn">Remove</button>`;
  } else {
    receiptPreview.innerHTML = "";
  }
}

receiptPreview.addEventListener("click", function (event) {
  if (event.target.id !== "removeReceiptBtn") return;
  receiptData = null;
  removeReceipt = hadReceipt; // if one is saved on the server, remove it on save
  receiptInput.value = "";
  setScanStatus("");
  renderReceiptArea();
});

// Choose a photo: shrink it, read it, fill the form
receiptInput.addEventListener("change", async function () {
  const file = receiptInput.files[0];
  if (!file) return;

  setScanStatus("Preparing image...");
  try {
    receiptData = await compressImage(file);
    removeReceipt = false;
    renderReceiptArea();
  } catch (err) {
    setScanStatus(err.message, true);
    return;
  }

  try {
    setScanStatus("Reading receipt... 0%");
    const text = await readText(receiptData, (p) => setScanStatus(`Reading receipt... ${p}%`));
    const found = parseReceipt(text);

    let filled = 0;
    if (found.title)    { document.getElementById("title").value = found.title; filled++; }
    if (found.amount)   { document.getElementById("amount").value = found.amount; filled++; }
    if (found.date)     { document.getElementById("date").value = found.date; filled++; }
    if (found.category) { document.getElementById("category").value = found.category; filled++; }

    setScanStatus(
      filled > 0
        ? "Done. Please check the details below before saving."
        : "Could not find any details. Please fill them in yourself.",
      filled === 0
    );
  } catch (err) {
    // the image is still attached, so the user can enter the details by hand
    setScanStatus(err.message || "Could not read the receipt. Enter the details yourself.", true);
  }
});

// ---------- Modal ----------
function todayString() {
  const d = new Date();
  const month = String(d.getMonth() + 1).padStart(2, "0");
  const day = String(d.getDate()).padStart(2, "0");
  return `${d.getFullYear()}-${month}-${day}`;
}

function openModal(expense) {
  errorMsg.style.display = "none";
  receiptData = null;
  removeReceipt = false;
  receiptInput.value = "";
  setScanStatus("");

  if (expense) {
    editingId = expense.id;
    hadReceipt = !!expense.hasReceipt;
    modalTitle.textContent = "Edit expense";
    document.getElementById("title").value = expense.title;
    document.getElementById("amount").value = expense.amount;
    document.getElementById("category").value = expense.category;
    document.getElementById("date").value = expense.date;
  } else {
    editingId = null;
    hadReceipt = false;
    modalTitle.textContent = "Add expense";
    expenseForm.reset();
    document.getElementById("date").value = todayString();
  }

  renderReceiptArea();
  modal.classList.add("show");
}

function closeModal() {
  modal.classList.remove("show");
}

// ---------- Events ----------
document.getElementById("addBtn").addEventListener("click", () => openModal(null));
document.getElementById("closeModal").addEventListener("click", closeModal);
document.getElementById("cancelBtn").addEventListener("click", closeModal);

modal.addEventListener("click", (event) => {
  if (event.target === modal) closeModal();
});

// Receipt viewer
document.getElementById("closeReceipt").addEventListener("click", () => {
  receiptModal.classList.remove("show");
});
receiptModal.addEventListener("click", (event) => {
  if (event.target === receiptModal) receiptModal.classList.remove("show");
});

// Save (add or edit)
expenseForm.addEventListener("submit", async function (event) {
  event.preventDefault();

  const title = document.getElementById("title").value.trim();
  const amount = parseFloat(document.getElementById("amount").value);
  const category = document.getElementById("category").value;
  const date = document.getElementById("date").value;

  if (title.length === 0) {
    errorMsg.textContent = "Please enter a title.";
    errorMsg.style.display = "block";
    return;
  }
  if (isNaN(amount) || amount <= 0) {
    errorMsg.textContent = "Amount must be greater than 0.";
    errorMsg.style.display = "block";
    return;
  }

  const data = { title, amount, category, date };
  if (receiptData) data.receipt = receiptData;
  else if (removeReceipt) data.removeReceipt = true;

  const wasEditing = editingId !== null;

  try {
    if (wasEditing) {
      await updateExpense(editingId, data);
    } else {
      await addExpense(data);
    }
  } catch (err) {
    errorMsg.textContent = err.message;
    errorMsg.style.display = "block";
    return;
  }

  closeModal();
  await loadExpenses();
  showToast(wasEditing ? "Expense updated" : "Expense added");
});

// Receipt / Edit / Delete buttons in the table
tbody.addEventListener("click", async function (event) {
  const btn = event.target.closest(".action-btn");
  if (!btn) return;

  const id = btn.dataset.id;

  if (btn.classList.contains("view")) {
    try {
      receiptImg.src = await getReceipt(id);
      receiptModal.classList.add("show");
    } catch (err) {
      showToast(err.message, "error");
    }
  }

  if (btn.classList.contains("edit")) {
    const expense = allExpenses.find((e) => e.id === id);
    if (expense) openModal(expense);
  }

  if (btn.classList.contains("delete")) {
    if (!confirm("Delete this expense?")) return;
    try {
      await deleteExpense(id);
      await loadExpenses();
      showToast("Expense deleted");
    } catch (err) {
      showToast(err.message, "error");
    }
  }
});

// Search, filters, sort: re-render instantly
searchInput.addEventListener("input", renderExpenses);
filterCategory.addEventListener("change", renderExpenses);
filterMonth.addEventListener("change", renderExpenses);
sortBy.addEventListener("change", renderExpenses);

document.getElementById("clearFilters").addEventListener("click", () => {
  searchInput.value = "";
  filterCategory.value = "";
  filterMonth.value = "";
  sortBy.value = "newest";
  renderExpenses();
});

document.getElementById("logoutBtn").addEventListener("click", logout);

// ---------- Start ----------
loadExpenses();

window.addEventListener("expenses-synced", loadExpenses);