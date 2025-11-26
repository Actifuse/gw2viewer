document.addEventListener("DOMContentLoaded", function() {
  const level1Container = document.getElementById("level1-tabs");
  const level2Container = document.getElementById("level2-list");
  const achievementContainer = document.getElementById("achievement-panel");

  let categories = {};
  let currentLevel1 = null;

  // Helper to create spinner element
  function createSpinner(color) {
    const span = document.createElement("span");
    span.classList.add("spinner", color);
    return span;
  }

  // Load categories from backend
  fetch("/api/categories")
    .then(res => res.json())
    .then(data => {
      categories = data;
      renderLevel1Tabs();
    })
    .catch(err => console.error("Error loading categories:", err));

  function renderLevel1Tabs() {
    level1Container.innerHTML = "";
    Object.keys(categories).forEach((lvl1Name, idx) => {
      const btn = document.createElement("button");
      btn.classList.add("level1-tab");
      if (idx === 0) btn.classList.add("active");
      btn.textContent = lvl1Name;
      btn.prepend(createSpinner("red")); // initially red spinner
      btn.addEventListener("click", () => {
        document.querySelectorAll(".level1-tab").forEach(t => t.classList.remove("active"));
        btn.classList.add("active");
        currentLevel1 = lvl1Name;
        renderLevel2List(lvl1Name);
      });
      level1Container.appendChild(btn);
    });
    // Automatically render first Level1 tab
    if (Object.keys(categories).length > 0) {
      renderLevel2List(Object.keys(categories)[0]);
    }
  }

  function renderLevel2List(level1Name) {
    level2Container.innerHTML = "";
    achievementContainer.innerHTML = "";
    const lvl2List = categories[level1Name];
    lvl2List.forEach(lvl2Name => {
      const btn = document.createElement("button");
      btn.classList.add("level2-btn");
      btn.textContent = lvl2Name;
      btn.addEventListener("click", () => {
        document.querySelectorAll(".level2-btn").forEach(b => b.classList.remove("active"));
        btn.classList.add("active");
        showAchievements(lvl2Name);
      });
      level2Container.appendChild(btn);
    });
  }

  function showAchievements(categoryName) {
    achievementContainer.innerHTML = "";
    const spinner = createSpinner("blue");
    achievementContainer.appendChild(spinner);

    fetch(`/api/achievement/${encodeURIComponent(categoryName)}`)
      .then(res => res.json())
      .then(data => {
        achievementContainer.innerHTML = "";
        if (!data.achievements || data.achievements.length === 0) {
          achievementContainer.textContent = "No achievements found in this category.";
          return;
        }
        data.achievements.forEach(a => {
          const div = document.createElement("div");
          div.classList.add("achievement");
          div.innerHTML = `<strong>${a.name}</strong> - ${a.description}<br>
                           Requirement: ${a.requirement}<br>
                           Points: ${a.points} 
                           <span class="${a.done ? 'done' : ''}">${a.done ? 'Done' : ''}</span>`;
          achievementContainer.appendChild(div);
        });
      })
      .catch(err => {
        achievementContainer.innerHTML = "Error loading achievements.";
        console.error(err);
      });
  }
});
