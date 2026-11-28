// ---------- 1. Shrink the photo (keeps storage small, speeds up OCR) ----------
function loadImage(file) {
  return new Promise((resolve, reject) => {
    const url = URL.createObjectURL(file);
    const img = new Image();
    img.onload = () => { URL.revokeObjectURL(url); resolve(img); };
    img.onerror = () => reject(new Error("Could not open this image."));
    img.src = url;
  });
}

async function compressImage(file) {
  const img = await loadImage(file);
  const canvas = document.createElement("canvas");
  const ctx = canvas.getContext("2d");

  let maxSize = 1400;
  let quality = 0.75;
  let dataUrl = "";

  // keep shrinking until the result is small enough
  for (let i = 0; i < 6; i++) {
    const scale = Math.min(1, maxSize / Math.max(img.width, img.height));
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    ctx.fillStyle = "#ffffff";
    ctx.fillRect(0, 0, canvas.width, canvas.height);
    ctx.drawImage(img, 0, 0, canvas.width, canvas.height);

    dataUrl = canvas.toDataURL("image/jpeg", quality);
    if (dataUrl.length < 500000) return dataUrl;

    maxSize -= 200;
    quality -= 0.08;
  }
  throw new Error("This image is too large. Try a smaller photo.");
}

// ---------- 2. Read the text (OCR) ----------
async function readText(image, onProgress) {
  if (typeof Tesseract === "undefined") {
    throw new Error("The scanner could not load. Check your internet connection.");
  }
  const result = await Tesseract.recognize(image, "eng", {
    logger: (m) => {
      if (m.status === "recognizing text" && onProgress) {
        onProgress(Math.round(m.progress * 100));
      }
    },
  });
  return result.data.text;
}

// ---------- 3. Find amount, date, merchant, category ----------
const MONTHS = {
  jan: 1, feb: 2, mar: 3, apr: 4, may: 5, jun: 6,
  jul: 7, aug: 8, sep: 9, oct: 10, nov: 11, dec: 12,
};

function pad(n) {
  return String(n).padStart(2, "0");
}

function validDate(y, m, d) {
  if (y < 100) y += 2000;
  if (y < 2000 || y > 2100 || m < 1 || m > 12 || d < 1 || d > 31) return "";
  return `${y}-${pad(m)}-${pad(d)}`;
}

function findDate(text) {
  let m;

  // 2026-11-24 or 2026/11/24
  m = text.match(/(\d{4})[-\/](\d{1,2})[-\/](\d{1,2})/);
  if (m) {
    const d = validDate(+m[1], +m[2], +m[3]);
    if (d) return d;
  }

  // 24/11/2026, 24-11-26, 24.11.2026 (day first, as on Indian receipts)
  m = text.match(/(\d{1,2})[-\/.](\d{1,2})[-\/.](\d{2,4})/);
  if (m) {
    const d = validDate(+m[3], +m[2], +m[1]);
    if (d) return d;
  }

  // 24 Nov 2026, 24-Nov-26
  m = text.match(/(\d{1,2})[\s-]*([A-Za-z]{3})[a-z]*[\s,.-]*(\d{2,4})/);
  if (m && MONTHS[m[2].toLowerCase()]) {
    const d = validDate(+m[3], MONTHS[m[2].toLowerCase()], +m[1]);
    if (d) return d;
  }

  return "";
}

function findAmount(lines) {
  const numberRe = /\d[\d,]*\.\d{2}/g;
  const toNumber = (s) => parseFloat(s.replace(/,/g, ""));

  // 1st choice: the largest number on lines that mention a total
  const keyword = /total|amount|net|payable|pay|due|grand/i;
  let best = 0;
  lines.forEach((line) => {
    if (!keyword.test(line)) return;
    (line.match(numberRe) || []).forEach((s) => {
      const n = toNumber(s);
      if (n > best) best = n;
    });
  });
  if (best > 0) return best;

  // fallback: the largest amount anywhere
  lines.forEach((line) => {
    (line.match(numberRe) || []).forEach((s) => {
      const n = toNumber(s);
      if (n > best) best = n;
    });
  });
  return best > 0 ? best : null;
}

function findTitle(lines) {
  for (const line of lines) {
    if (/[A-Za-z]{3,}/.test(line)) {
      return line.replace(/[^A-Za-z0-9 &'.-]/g, "").trim().slice(0, 40);
    }
  }
  return "";
}

const CATEGORY_WORDS = {
  Food: ["restaurant", "cafe", "coffee", "pizza", "burger", "bakery", "swiggy", "zomato", "dominos", "kitchen", "dhaba", "hotel", "mess"],
  Travel: ["uber", "ola", "rapido", "taxi", "cab", "petrol", "diesel", "fuel", "irctc", "railway", "bus", "metro", "flight"],
  Bills: ["electricity", "recharge", "broadband", "water bill", "gas", "postpaid", "insurance"],
  Shopping: ["mart", "mall", "store", "supermarket", "fashion", "amazon", "flipkart", "retail"],
  Entertainment: ["cinema", "movie", "pvr", "inox", "netflix", "game", "concert"],
  Books: ["bookstore", "book store", "books", "stationery", "crossword", "library"],
  Health: ["pharmacy", "medical", "chemist", "hospital", "clinic", "apollo", "medplus", "diagnostic"],
};

function guessCategory(text) {
  const lower = text.toLowerCase();
  for (const [category, words] of Object.entries(CATEGORY_WORDS)) {
    if (words.some((w) => lower.includes(w))) return category;
  }
  return "";
}

function parseReceipt(text) {
  const lines = text.split("\n").map((l) => l.trim()).filter(Boolean);
  return {
    title: findTitle(lines),
    amount: findAmount(lines),
    date: findDate(text),
    category: guessCategory(text),
  };
}