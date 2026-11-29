// Runs immediately (before the page paints), so there is no flash of the wrong theme
(function () {
  const saved = localStorage.getItem("theme");
  const prefersDark =
    window.matchMedia && window.matchMedia("(prefers-color-scheme: dark)").matches;
  const theme = saved || (prefersDark ? "dark" : "light");
  document.documentElement.setAttribute("data-theme", theme);
})();

document.addEventListener("DOMContentLoaded", function () {
  const btn = document.createElement("button");
  btn.type = "button";
  btn.className = "theme-toggle";
  btn.setAttribute("aria-label", "Toggle dark mode");

  function updateIcon() {
    const dark = document.documentElement.getAttribute("data-theme") === "dark";
    btn.textContent = dark ? "☀️" : "🌙";
  }

  btn.addEventListener("click", function () {
    const dark = document.documentElement.getAttribute("data-theme") === "dark";
    const next = dark ? "light" : "dark";
    document.documentElement.setAttribute("data-theme", next);
    localStorage.setItem("theme", next);
    updateIcon();
    // lets the dashboard redraw its chart in the new colors
    window.dispatchEvent(new Event("themechange"));
  });

  // Place the button: before Logout if there is one, else in the navbar, else floating
  const logoutBtn = document.getElementById("logoutBtn");
  const navLinks = document.querySelector(".nav-links");

  if (logoutBtn) {
    logoutBtn.parentNode.insertBefore(btn, logoutBtn);
  } else if (navLinks) {
    navLinks.appendChild(btn);
  } else {
    btn.classList.add("floating"); // login and register pages
    document.body.appendChild(btn);
  }

  updateIcon();
});

// Footer year
document.addEventListener("DOMContentLoaded", function () {
  document.querySelectorAll(".year").forEach((el) => {
    el.textContent = new Date().getFullYear();
  });
});

// ---------- App install and offline ----------
if ("serviceWorker" in navigator) {
  window.addEventListener("load", function () {
    navigator.serviceWorker.register("/sw.js").catch(function () {});
  });
}

let installEvent = null;

window.addEventListener("beforeinstallprompt", function (e) {
  e.preventDefault();
  installEvent = e;
  if (localStorage.getItem("installDismissed")) return;
  showInstallChip();
});

window.addEventListener("appinstalled", function () {
  const chip = document.getElementById("installChip");
  if (chip) chip.remove();
});

function showInstallChip() {
  if (document.getElementById("installChip")) return;

  function build() {
    const chip = document.createElement("div");
    chip.id = "installChip";
    chip.innerHTML =
      '<span>📲 Install Spendly on this device</span>' +
      '<button type="button" id="installYes">Install</button>' +
      '<button type="button" id="installNo" aria-label="Dismiss">&times;</button>';
    document.body.appendChild(chip);

    document.getElementById("installYes").addEventListener("click", function () {
      if (!installEvent) return;
      installEvent.prompt();
      installEvent.userChoice.then(function () {
        installEvent = null;
        chip.remove();
      });
    });
    document.getElementById("installNo").addEventListener("click", function () {
      localStorage.setItem("installDismissed", "1");
      chip.remove();
    });
  }

  if (document.body) build();
  else document.addEventListener("DOMContentLoaded", build);
}