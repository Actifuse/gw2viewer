// ==============================================
// Main Element Count: 5
// Minimum Required: 5
// 1. DOMContentLoaded & element selectors
// 2. Spinner generator
// 3. Load categories / render level1 tabs
// 4. Render level2 and verify achievements
// 5. Achievement details & seasonal panel logic
// ==============================================

// File: frontend/static/script.js
// Full frontend logic: level1 tabs, immediate level2 display, verification colors, spinner, seasonal panel.

document.addEventListener("DOMContentLoaded", () => {
  const level1Container = document.getElementById("level1-categories");
  const level2Container = document.getElementById("level2-categories");
  const achievementDetails = document.getElementById("achievement-details");
  const seasonalPanel = document.getElementById("seasonal-panel");

  const STATUS = {
    LOADING: "loading",   // blue (CSS)
    VERIFIED: "verified", // black (default)
    FAILED: "failed"      // red
  };

  // Simple spinner node generator
  function makeSpinner() {
    const s = document.createElement("span");
    s.className = "spinner";
    s.setAttribute("aria-hidden", "true");
    return s;
  }

  // Load categories mapping from backend (/api/categories)
  async function loadCategories() {
    level1Container.innerHTML = ""; // clear
    const spinner = makeSpinner();
    level1Container.appendChild(spinner);

    try {
      const res = await fetch("/api/categories");
      const mapping = await res.json();

      level1Container.innerHTML = "";
      const keys = Object.keys(mapping);
      if (!keys.length) {
        level1Container.textContent = "No categories found.";
        return;
      }

      // Render level1 tabs
      keys.forEach((k, i) => {
        const btn = document.createElement("button");
        btn.className = "level1-tab";
        btn.textContent = k;
        btn.dataset.key = k;
        btn.addEventListener("click", () => {
          // visually select
          document.querySelectorAll(".level1-tab").forEach(b => b.classList.remove("selected"));
          btn.classList.add("selected");
          renderLevel2(k, mapping[k]);
        });
        level1Container.appendChild(btn);
        // auto-click first later
        if (i === 0) {
          // use setTimeout to ensure DOM ready
          setTimeout(() => {
            btn.click();
          }, 0);
        }
      });
    } catch (err) {
      level1Container.innerHTML = "<span class='error'>Failed to load categories</span>";
      console.error("Error loading categories:", err);
    }
  }

  // Render level2 immediately (fixed list) and verify each via API
  function renderLevel2(level1Name, level2List) {
    level2Container.innerHTML = ""; // clear left panel
    if (!Array.isArray(level2List) || level2List.length === 0) {
      level2Container.innerHTML = "<p class='muted'>No Level 2 items</p>";
      return;
    }

    level2List.forEach(name => {
      const row = document.createElement("div");
      row.className = "level2-row " + STATUS.LOADING; // start in loading state (blue)
      row.textContent = name;

      // small spinner appended
      const spin = makeSpinner();
      row.appendChild(spin);

      // click handler to show details (if verified later)
      row.addEventListener("click", () => {
        showAchievement(name);
      });

      level2Container.appendChild(row);

      // start verification (lazy)
      verifyAchievement(name, row);
    });
  }

  // Verify a single achievement/leaf by name; update row color
  async function verifyAchievement(name, rowEl) {
    // Keep spinner visible while loading (CSS handles color)
    try {
      const res = await fetch("/api/achievement/" + encodeURIComponent(name));
      if (res.ok) {
        const data = await res.json();
        rowEl.classList.remove(STATUS.LOADING);
        rowEl.classList.add(STATUS.VERIFIED);
        // store data on element for quick access
        rowEl.dataset._ach = JSON.stringify(data);
      } else {
        rowEl.classList.remove(STATUS.LOADING);
        rowEl.classList.add(STATUS.FAILED);
        rowEl.removeChild(rowEl.querySelector(".spinner"));
      }
    } catch (err) {
      rowEl.classList.remove(STATUS.LOADING);
      rowEl.classList.add(STATUS.FAILED);
      const spinner = rowEl.querySelector(".spinner");
      if (spinner) spinner.remove();
      console.error("Verification error for", name, err);
    }
  }

  // Show achievement details in the right panel
  function showAchievement(name) {
    // find the row and check stored data
    const rows = Array.from(level2Container.querySelectorAll(".level2-row"));
    const row = rows.find(r => r.textContent && r.textContent.trim().startsWith(name));
    if (!row) {
      achievementDetails.innerHTML = `<p class="muted">No data for ${name}</p>`;
      return;
    }

    if (row.classList.contains(STATUS.FAILED)) {
      achievementDetails.innerHTML = `<p class="error">Failed to load data for "${name}".</p>`;
      return;
    }

    if (row.dataset._ach) {
      let obj;
      try { obj = JSON.parse(row.dataset._ach); } catch(e){ obj = null; }
      if (obj) {
        achievementDetails.innerHTML = renderAchievementHTML(name, obj);
        return;
      }
    }

    // If not cached, try fetch now
    achievementDetails.innerHTML = "<p class='loading'>Loading details...</p>";
    fetch("/api/achievement/" + encodeURIComponent(name))
      .then(r => {
        if (!r.ok) throw new Error("Not found");
        return r.json();
      })
      .then(obj => {
        achievementDetails.innerHTML = renderAchievementHTML(name, obj);
      })
      .catch(err => {
        achievementDetails.innerHTML = `<p class="error">Failed to fetch details for "${name}".</p>`;
        console.error("Error fetching details:", err);
      });
  }

  function renderAchievementHTML(name, obj) {
    // Render a compact readable view of the achievement entry
    let html = `<h2>${name}</h2>`;
    if (obj.description) html += `<p>${obj.description}</p>`;
    if (obj.requirement) html += `<p><strong>Requirement:</strong> ${obj.requirement}</p>`;
    if (obj.rewards) {
      html += "<p><strong>Rewards:</strong></p><ul>";
      obj.rewards.forEach(r => html += `<li>${typeof r === "string" ? r : JSON.stringify(r)}</li>`);
      html += "</ul>";
    }
    // show raw object fallback
    html += `<pre class="raw">${JSON.stringify(obj, null, 2)}</pre>`;
    return html;
  }

  // Floating seasonal panel placeholder (can be updated dynamically)
  function initSeasonalPanel() {
    seasonalPanel.style.display = "none";
    seasonalPanel.className = "seasonal-panel";
    // you can later call showSeasonalPanel([...]) to populate.
  }

  function showSeasonalPanel(items) {
    if (!items || !items.length) {
      seasonalPanel.style.display = "none";
      return;
    }
    seasonalPanel.innerHTML = "<strong>Seasonal/Events</strong><ul>" + items.map(i => `<li>${i}</li>`).join("") + "</ul>";
    seasonalPanel.style.display = "block";
  }

  // Init
  initSeasonalPanel();
  loadCategories();
});
