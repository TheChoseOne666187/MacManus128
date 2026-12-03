  // app.js runs in the browser and communicates with Netlify Functions via fetch().

    let allItems = [];
    let editingId = null;

    function escapeHtml(value) {
      return String(value ?? "")
        .replaceAll("&", "&amp;")
        .replaceAll("<", "&lt;")
        .replaceAll(">", "&gt;")
        .replaceAll('"', "&quot;")
        .replaceAll("'", "&#39;");
    }

    function updateTelemetry(modeText, actuationText) {
      const padded = String(allItems.length).padStart(2, "0");

      const q1CountEl = document.getElementById("q1-telemetry-count");
      const q1ModeEl = document.getElementById("q1-telemetry-mode");
      const q1ActuationEl = document.getElementById("q1-telemetry-actuation");

      if (q1CountEl) {
        q1CountEl.textContent = padded;
      }
      if (q1ModeEl && modeText) {
        q1ModeEl.textContent = modeText;
      }
      if (q1ActuationEl && actuationText) {
        q1ActuationEl.textContent = actuationText;
      }
    }

    function showFormMessage(text, type = "") {
      const messageEl = document.getElementById("form-message");
      if (!messageEl) {
        return;
      }
      messageEl.textContent = text;
      messageEl.className = type ? `form-message ${type}` : "form-message";
    }

    function applySwitchPreset(presetValue) {
      const lower = String(presetValue).toLowerCase();
      const actuation = lower.includes("hall effect") ? "0.1" : lower.includes("clicky") ? "1.8" : "2.0";

      if (editingId !== null) {
        const editSwitchInput = document.getElementById(`edit-switch-${editingId}`);
        if (editSwitchInput) {
          editSwitchInput.value = presetValue;
          editSwitchInput.focus();
          updateTelemetry(null, actuation);
          return;
        }
      }

      const switchInput = document.getElementById("switch-input");
      if (switchInput) {
        switchInput.value = presetValue;
        switchInput.focus();
      }
      updateTelemetry(null, actuation);
    }

    function getFilteredItems() {
      const searchInput = document.getElementById("search-input");
      const query = searchInput ? searchInput.value.trim().toLowerCase() : "";

      if (!query) {
        return allItems;
      }

      return allItems.filter((item) => {
        const title = String(item.title ?? "").toLowerCase();
        const switchType = String(item.switch_type ?? "").toLowerCase();
        return title.includes(query) || switchType.includes(query);
      });
    }

    function renderItems() {
      const list = document.getElementById("item-list");
      const countBadge = document.getElementById("item-count");
      const filtered = getFilteredItems();

      if (countBadge) {
        countBadge.textContent =
          filtered.length === allItems.length
            ? `${allItems.length} ${allItems.length === 1 ? "keyboard" : "keyboards"}`
            : `${filtered.length} of ${allItems.length} shown`;
      }

      if (editingId !== null) {
        updateTelemetry(`EDIT #${editingId}`);
      } else if (filtered.length !== allItems.length) {
        updateTelemetry("FILTER");
      } else {
        updateTelemetry("READY");
      }

      if (allItems.length === 0) {
        list.innerHTML = `
          <li class="empty-state">
            No keyboards saved yet. Add your first keyboard build on the left!
          </li>
        `;
        return;
      }

      if (filtered.length === 0) {
        list.innerHTML = `
          <li class="empty-state">
            No matching keyboards found. Try a different model name or switch type.
          </li>
        `;
        return;
      }

      list.innerHTML = filtered
        .map((item) => {
          const safeTitle = escapeHtml(item.title);
          const safeSwitch = escapeHtml(item.switch_type || "Custom");

          if (editingId === item.id) {
            return `
              <li class="keyboard-card is-editing">
                <form class="inline-edit-form" onsubmit="event.preventDefault(); saveEdit(${item.id});" novalidate>
                  <div class="inline-edit-grid">
                    <div class="field">
                      <label for="edit-title-${item.id}">Keyboard Model / Build Name</label>
                      <input
                        type="text"
                        id="edit-title-${item.id}"
                        value="${safeTitle}"
                        maxlength="120"
                        required
                      >
                    </div>
                    <div class="field">
                      <label for="edit-switch-${item.id}">Switch &amp; Build Customization</label>
                      <input
                        type="text"
                        id="edit-switch-${item.id}"
                        list="switch-presets"
                        value="${safeSwitch}"
                        maxlength="120"
                        required
                      >
                    </div>
                  </div>
                  <div class="inline-edit-actions">
                    <button type="button" class="btn btn-secondary" onclick="cancelEdit()">Cancel</button>
                    <button type="submit" class="btn btn-primary">Save Changes</button>
                  </div>
                </form>
              </li>
            `;
          }

          return `
            <li class="keyboard-card">
              <div class="keyboard-info">
                <h3 class="keyboard-title">${safeTitle}</h3>
                <div class="keyboard-spec">
                  <span class="spec-label">Switch / Spec:</span>
                  <span>${safeSwitch}</span>
                </div>
              </div>
              <div class="card-actions">
                <button type="button" class="btn btn-edit" onclick="editItem(${item.id})">Customize</button>
                <button type="button" class="btn btn-delete" onclick="deleteItem(${item.id})">Delete</button>
              </div>
            </li>
          `;
        })
        .join("");
    }

    // READ: get all keyboards from the database and display them
    async function loadItems() {
      try {
        updateTelemetry("SYNC");
        const response = await fetch("/api/get-items");
        if (!response.ok) {
          throw new Error("Failed to load keyboards.");
        }

        allItems = await response.json();
        renderItems();
      } catch (error) {
        console.error(error);
        updateTelemetry("FAULT");
        showFormMessage("Could not load keyboards from the database.", "error");
      }
    }

    function filterItems() {
      renderItems();
    }

    // CREATE: validate both inputs and insert into database
    async function addItem() {
      const titleInput = document.getElementById("title-input");
      const switchInput = document.getElementById("switch-input");
      const title = titleInput.value.trim();
      const switchType = switchInput.value.trim();

      if (!title || !switchType) {
        showFormMessage("Please enter both a keyboard name and a switch customization.", "error");
        if (!title) {
          titleInput.focus();
        } else {
          switchInput.focus();
        }
        return;
      }

      try {
        updateTelemetry("WRITE");
        const response = await fetch("/api/add-item", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ title: title, switch_type: switchType }),
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          updateTelemetry("ERROR");
          showFormMessage(errData.error || "Could not add keyboard.", "error");
          return;
        }

        titleInput.value = "";
        switchInput.value = "";
        showFormMessage("Keyboard saved to KeyCraft Studio.", "success");
        await loadItems();
      } catch (error) {
        console.error(error);
        updateTelemetry("FAULT");
        showFormMessage("Network error while adding keyboard.", "error");
      }
    }

    // UPDATE: open inline editor for an existing keyboard
    function editItem(id) {
      editingId = id;
      showFormMessage("");
      renderItems();

      const titleField = document.getElementById(`edit-title-${id}`);
      if (titleField) {
        titleField.focus();
      }
    }

    function cancelEdit() {
      editingId = null;
      renderItems();
    }

    async function saveEdit(id) {
      const titleField = document.getElementById(`edit-title-${id}`);
      const switchField = document.getElementById(`edit-switch-${id}`);

      if (!titleField || !switchField) {
        return;
      }

      const newTitle = titleField.value.trim();
      const newSwitchType = switchField.value.trim();

      if (!newTitle || !newSwitchType) {
        showFormMessage("Keyboard name and switch customization cannot be empty.", "error");
        if (!newTitle) {
          titleField.focus();
        } else {
          switchField.focus();
        }
        return;
      }

      try {
        updateTelemetry("UPDATE");
        const response = await fetch("/api/update-item", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: id, title: newTitle, switch_type: newSwitchType }),
        });

        if (!response.ok) {
          const errData = await response.json().catch(() => ({}));
          updateTelemetry("ERROR");
          showFormMessage(errData.error || "Could not update keyboard.", "error");
          return;
        }

        editingId = null;
        showFormMessage("Keyboard customization updated.", "success");
        await loadItems();
      } catch (error) {
        console.error(error);
        updateTelemetry("FAULT");
        showFormMessage("Network error while updating keyboard.", "error");
      }
    }

    // DELETE: remove a keyboard record
    async function deleteItem(id) {
      if (!confirm("Are you sure you want to delete this keyboard build?")) {
        return;
      }

      try {
        updateTelemetry("PURGE");
        const response = await fetch("/api/delete-item", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ id: id }),
        });

        if (!response.ok) {
          updateTelemetry("ERROR");
          showFormMessage("Could not delete keyboard.", "error");
          return;
        }

        if (editingId === id) {
          editingId = null;
        }

        showFormMessage("Keyboard deleted.", "success");
        await loadItems();
      } catch (error) {
        console.error(error);
        updateTelemetry("FAULT");
        showFormMessage("Network error while deleting keyboard.", "error");
      }
    }

    // Smooth scroll-driven 3D rotation for the SVG Keychron Q1 Pro keyboard
    function initHeroScroll() {
      const heroScroll = document.getElementById("hero-scroll");
      if (!heroScroll) {
        return;
      }

      const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");
      let prefersReduced = reducedMotionQuery.matches;
      let targetProgress = 0;
      let currentProgress = 0;
      let rafId = null;
      let lastTime = 0;
      const maxTiltDeg = 44;
      const tiltEndProgress = 0.35;

  function computeScrollProgress() {
            const rect = heroScroll.getBoundingClientRect();
            const scrollable = heroScroll.offsetHeight - window.innerHeight;
            if (scrollable <= 16) {
              const fallbackRange = Math.max(240, window.innerHeight * 0.65);
              return Math.min(1, Math.max(0, window.scrollY / fallbackRange));
            }
            return Math.min(1, Math.max(0, -rect.top / scrollable));
          }

          function applyProgress(progress) {
            heroScroll.style.setProperty("--hero-progress", progress.toFixed(4));

            if (prefersReduced) {
              heroScroll.style.setProperty("--hero-rot-x", "0deg");
              heroScroll.style.setProperty("--hero-rot-y", "0deg");
              return;
            }

            // Phase 1 (0 -> 0.35): pitch from flat (0deg) to horizontal perspective (44deg)
            const tiltProgress = Math.min(1, progress / tiltEndProgress);
            const rotX = tiltProgress * maxTiltDeg;

            // Phase 2 (0.35 -> 1.0): hold horizontal perspective and spin 360deg continuously
            const spinProgress = progress > tiltEndProgress
              ? (progress - tiltEndProgress) / (1 - tiltEndProgress)
              : 0;
            const rotY = spinProgress * 360;

            heroScroll.style.setProperty("--hero-rot-x", `${rotX.toFixed(3)}deg`);
            heroScroll.style.setProperty("--hero-rot-y", `${rotY.toFixed(3)}deg`);
          }

      function tick(now) {
        if (!lastTime) {
          lastTime = now;
        }
        const dt = Math.min(0.033, Math.max(0.001, (now - lastTime) / 1000));
        lastTime = now;

        const diff = targetProgress - currentProgress;
        if (Math.abs(diff) > 0.0004) {
          currentProgress += diff * Math.min(1, dt * 10);
          applyProgress(currentProgress);
          rafId = window.requestAnimationFrame(tick);
        } else {
          currentProgress = targetProgress;
          applyProgress(currentProgress);
          rafId = null;
          lastTime = 0;
        }
      }

      function onScroll() {
        targetProgress = computeScrollProgress();
        if (prefersReduced) {
          currentProgress = targetProgress;
          applyProgress(currentProgress);
          return;
        }
        if (rafId === null) {
          lastTime = 0;
          rafId = window.requestAnimationFrame(tick);
        }
      }

      if (typeof reducedMotionQuery.addEventListener === "function") {
        reducedMotionQuery.addEventListener("change", (event) => {
          prefersReduced = event.matches;
          onScroll();
        });
      }

      targetProgress = computeScrollProgress();
      currentProgress = targetProgress;
      applyProgress(currentProgress);

      window.addEventListener("scroll", onScroll, { passive: true });
      window.addEventListener("resize", onScroll, { passive: true });
    }

    initHeroScroll();
    loadItems();