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

  const totalEl = document.getElementById("telemetry-total");
  const modeEl = document.getElementById("telemetry-mode");
  const q1CountEl = document.getElementById("q1-telemetry-count");
  const q1ModeEl = document.getElementById("q1-telemetry-mode");
  const q1ActuationEl = document.getElementById("q1-telemetry-actuation");

  if (totalEl) {
    totalEl.textContent = padded;
  }
  if (q1CountEl) {
    q1CountEl.textContent = padded;
  }
  if (modeEl && modeText) {
    modeEl.textContent = modeText;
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
  switchInput.value = presetValue;
  switchInput.focus();
  updateTelemetry(null, actuation);
}

function selectPresetAndScroll(presetValue) {
  applySwitchPreset(presetValue);

  const workbench = document.getElementById("workbench");
  if (workbench) {
    workbench.scrollIntoView({ behavior: "smooth", block: "start" });
  }

  showFormMessage(`Staged switch profile: ${presetValue}`, "success");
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

  countBadge.textContent =
    filtered.length === allItems.length
      ? `${allItems.length} ${allItems.length === 1 ? "keyboard" : "keyboards"}`
      : `${filtered.length} of ${allItems.length} shown`;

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
        NO BUILDS LOGGED IN REGISTRY. COMMIT YOUR FIRST KEYBOARD BUILD IN MODULE 01.
      </li>
    `;
    return;
  }

  if (filtered.length === 0) {
    list.innerHTML = `
      <li class="empty-state">
        NO MATCHING BUILDS FOUND. ADJUST QUERY OR CLEAR FILTER.
      </li>
    `;
    return;
  }

  list.innerHTML = filtered
    .map((item, idx) => {
      const safeTitle = escapeHtml(item.title);
      const safeSwitch = escapeHtml(item.switch_type || "Custom");
      const slotCode = String(idx + 1).padStart(3, "0");

      if (editingId === item.id) {
        return `
          <li class="keyboard-card is-editing">
            <form class="inline-edit-form" onsubmit="event.preventDefault(); saveEdit(${item.id});" novalidate>
              <div class="keyboard-meta-row">
                <span class="keyboard-index">UNIT_${slotCode}</span>
                <span>ID // ${item.id}</span>
                <span>EDIT MODE</span>
              </div>
              <div class="inline-edit-grid">
                <div class="field">
                  <label for="edit-title-${item.id}">
                    <span class="label-index">01</span>
                    <span>Keyboard Model / Build Name</span>
                  </label>
                  <input
                    type="text"
                    id="edit-title-${item.id}"
                    value="${safeTitle}"
                    maxlength="120"
                    required
                  >
                </div>
                <div class="field">
                  <label for="edit-switch-${item.id}">
                    <span class="label-index">02</span>
                    <span>Switch &amp; Build Customization</span>
                  </label>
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
            <div class="keyboard-meta-row">
              <span class="keyboard-index">UNIT_${slotCode}</span>
              <span>DB_ID // ${item.id}</span>
            </div>
            <h4 class="keyboard-title">${safeTitle}</h4>
            <div class="keyboard-spec">
              <span class="spec-label">SWITCH //</span>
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

// READ: get all keyboards from the server and display them on the page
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

// CREATE: add a new keyboard using both input fields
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

// Unified 3D Topographic Wave (spring physics + mouse/touch drag) & Smoothed Scroll Keyboard Rotation
function initMotionEngine() {
  const topoGrid = document.getElementById("topo-grid");
  const heroScroll = document.getElementById("hero-scroll");
  const reducedMotionQuery = window.matchMedia("(prefers-reduced-motion: reduce)");

  let prefersReduced = reducedMotionQuery.matches;
  let tiles = [];
  let cols = 0;
  let rows = 0;
  let rafId = null;
  let lastTime = 0;
  let resizeTimer = null;

  // Pointer state
  let pointerActive = false;
  let isDragging = false;
  let pointerX = -9999;
  let pointerY = -9999;

  // Scroll rotation state (0 = flat horizontal at top, 1 = widthwise horizontal perspective)
  let targetScrollProgress = 0;
  let currentScrollProgress = 0;
  const maxTiltDeg = 44;

  function getGridDimensions() {
    const w = window.innerWidth;
    const h = window.innerHeight;
    return {
      cols: w >= 1100 ? 16 : w >= 700 ? 12 : 8,
      rows: h >= 800 ? 10 : h >= 600 ? 8 : 6,
    };
  }

  function measureTileCenters() {
    for (const tile of tiles) {
      const rect = tile.el.getBoundingClientRect();
      tile.cx = rect.left + rect.width * 0.5;
      tile.cy = rect.top + rect.height * 0.5;
    }
  }

  function renderStaticTopology() {
    for (const tile of tiles) {
      const staticZ =
        Math.sin(tile.nx * 5.2) * Math.cos(tile.ny * 4.4) * 14 +
        Math.sin((tile.nx + tile.ny) * 6.0) * 8;
      const opacity = Math.min(0.45, Math.max(0.05, 0.16 + staticZ * 0.01));
      tile.z = staticZ;
      tile.vz = 0;
      tile.wake = 0;
      tile.lastZ = staticZ;
      tile.lastOpacity = opacity;
      tile.el.style.transform = `translate3d(0, 0, ${staticZ.toFixed(2)}px)`;
      tile.cap.style.opacity = opacity.toFixed(3);
    }
  }

  function buildGrid(force = false) {
    if (!topoGrid) {
      return;
    }

    const next = getGridDimensions();
    if (!force && next.cols === cols && next.rows === rows && tiles.length > 0) {
      measureTileCenters();
      return;
    }

    cols = next.cols;
    rows = next.rows;
    topoGrid.style.setProperty("--topo-cols", String(cols));
    topoGrid.style.setProperty("--topo-rows", String(rows));

    const fragment = document.createDocumentFragment();
    tiles = [];

    for (let r = 0; r < rows; r++) {
      for (let c = 0; c < cols; c++) {
        const el = document.createElement("div");
        el.className = "topo-tile";

        const cap = document.createElement("span");
        cap.className = "topo-cap";
        el.appendChild(cap);

        fragment.appendChild(el);
        tiles.push({
          el,
          cap,
          nx: cols > 1 ? c / (cols - 1) : 0.5,
          ny: rows > 1 ? r / (rows - 1) : 0.5,
          cx: 0,
          cy: 0,
          z: 0,
          vz: 0,
          wake: 0,
          lastZ: 999,
          lastOpacity: -1,
        });
      }
    }

    topoGrid.replaceChildren(fragment);
    measureTileCenters();

    if (prefersReduced) {
      renderStaticTopology();
    }
  }

  function computeScrollProgress() {
    if (!heroScroll) {
      return 0;
    }
    const rect = heroScroll.getBoundingClientRect();
    const scrollable = heroScroll.offsetHeight - window.innerHeight;
    if (scrollable <= 16) {
      const fallbackRange = Math.max(240, window.innerHeight * 0.65);
      return Math.min(1, Math.max(0, window.scrollY / fallbackRange));
    }
    return Math.min(1, Math.max(0, -rect.top / scrollable));
  }

  function applyScrollStyle(progress) {
    if (!heroScroll) {
      return;
    }
    heroScroll.style.setProperty("--hero-progress", progress.toFixed(4));
    const rotDeg = prefersReduced ? 0 : progress * maxTiltDeg;
    heroScroll.style.setProperty("--hero-rot-x", `${rotDeg.toFixed(3)}deg`);
  }

  function tick(now) {
    if (!lastTime) {
      lastTime = now;
    }
    const dt = Math.min(0.033, Math.max(0.001, (now - lastTime) / 1000));
    lastTime = now;
    const t = now * 0.001;

    // Smooth keyboard scroll progress toward target
    const diff = targetScrollProgress - currentScrollProgress;
    if (Math.abs(diff) > 0.0004) {
      currentScrollProgress += diff * Math.min(1, dt * 9.5);
      applyScrollStyle(currentScrollProgress);
    } else if (currentScrollProgress !== targetScrollProgress) {
      currentScrollProgress = targetScrollProgress;
      applyScrollStyle(currentScrollProgress);
    }

    // Update 3D topographic wave & spring-damper pointer physics
    if (!prefersReduced && tiles.length > 0) {
      const hoverRadius = isDragging ? 290 : 210;
      const hoverRadiusSq = hoverRadius * hoverRadius;
      const liftAmp = isDragging ? 72 : 36;
      const stiffness = 155;
      const damping = Math.pow(0.035, dt);
      const wakeDecay = Math.pow(0.22, dt);

      for (let i = 0; i < tiles.length; i++) {
        const tile = tiles[i];

        const waveZ =
          Math.sin(tile.nx * 5.4 + t * 0.92) * Math.cos(tile.ny * 4.5 - t * 0.68) * 18 +
          Math.sin((tile.nx + tile.ny) * 6.4 - t * 0.54) * 10;

        let pointerLift = 0;
        if (pointerActive) {
          const dx = pointerX - tile.cx;
          const dy = pointerY - tile.cy;
          const distSq = dx * dx + dy * dy;
          if (distSq < hoverRadiusSq) {
            const falloff = 1 - Math.sqrt(distSq) / hoverRadius;
            const influence = falloff * falloff;
            pointerLift = liftAmp * influence;
            if (isDragging) {
              tile.wake = Math.max(tile.wake, influence * 52);
            }
          }
        }

        if (tile.wake > 0.05) {
          tile.wake *= wakeDecay;
        } else {
          tile.wake = 0;
        }

        const targetZ = waveZ + pointerLift + tile.wake;
        tile.vz = (tile.vz + (targetZ - tile.z) * stiffness * dt) * damping;
        tile.z += tile.vz * dt;

        // Normalized elevation shading mapped strictly to grayscale opacity
        const shade = Math.min(0.92, Math.max(0.04, 0.16 + (tile.z + 24) / 108));

        if (Math.abs(tile.z - tile.lastZ) > 0.08) {
          tile.lastZ = tile.z;
          tile.el.style.transform = `translate3d(0, 0, ${tile.z.toFixed(2)}px)`;
        }
        if (Math.abs(shade - tile.lastOpacity) > 0.005) {
          tile.lastOpacity = shade;
          tile.cap.style.opacity = shade.toFixed(3);
        }
      }
    }

    if (!prefersReduced) {
      rafId = window.requestAnimationFrame(tick);
    } else {
      rafId = null;
    }
  }

  function startLoop() {
    if (prefersReduced || rafId !== null) {
      return;
    }
    lastTime = 0;
    rafId = window.requestAnimationFrame(tick);
  }

  function stopLoop() {
    if (rafId !== null) {
      window.cancelAnimationFrame(rafId);
      rafId = null;
    }
  }

  function onScroll() {
    targetScrollProgress = computeScrollProgress();
    if (prefersReduced) {
      currentScrollProgress = targetScrollProgress;
      applyScrollStyle(currentScrollProgress);
    }
  }

  function onPointerDown(event) {
    if (prefersReduced) {
      return;
    }
    pointerActive = true;
    isDragging = true;
    pointerX = event.clientX;
    pointerY = event.clientY;
  }

  function onPointerMove(event) {
    if (prefersReduced) {
      return;
    }
    pointerActive = true;
    pointerX = event.clientX;
    pointerY = event.clientY;
    if (event.buttons > 0) {
      isDragging = true;
    }
  }

  function onPointerUp(event) {
    isDragging = false;
    if (event.pointerType === "touch") {
      pointerActive = false;
    }
  }

  function onPointerCancel() {
    isDragging = false;
    pointerActive = false;
  }

  function onResize() {
    window.clearTimeout(resizeTimer);
    resizeTimer = window.setTimeout(() => {
      buildGrid(false);
      onScroll();
    }, 90);
  }

  function onMotionPreferenceChange(event) {
    prefersReduced = event.matches;
    if (prefersReduced) {
      stopLoop();
      pointerActive = false;
      isDragging = false;
      renderStaticTopology();
      currentScrollProgress = computeScrollProgress();
      targetScrollProgress = currentScrollProgress;
      applyScrollStyle(currentScrollProgress);
    } else {
      startLoop();
    }
  }

  buildGrid(true);
  targetScrollProgress = computeScrollProgress();
  currentScrollProgress = targetScrollProgress;
  applyScrollStyle(currentScrollProgress);

  window.addEventListener("scroll", onScroll, { passive: true });
  window.addEventListener("resize", onResize, { passive: true });
  window.addEventListener("pointerdown", onPointerDown, { passive: true });
  window.addEventListener("pointermove", onPointerMove, { passive: true });
  window.addEventListener("pointerup", onPointerUp, { passive: true });
  window.addEventListener("pointercancel", onPointerCancel, { passive: true });
  document.addEventListener("mouseleave", onPointerCancel, { passive: true });

  if (typeof reducedMotionQuery.addEventListener === "function") {
    reducedMotionQuery.addEventListener("change", onMotionPreferenceChange);
  }

  if (!prefersReduced) {
    startLoop();
  }
}

// Scroll-driven section reveals & active nav pill tracking
function initScrollEffects() {
  const revealNodes = document.querySelectorAll("[data-reveal]");
  const navLinks = document.querySelectorAll(".nav-link[data-nav-target]");
  const sections = document.querySelectorAll("[data-section]");

  if ("IntersectionObserver" in window) {
    const revealObserver = new IntersectionObserver(
      (entries, observer) => {
        for (const entry of entries) {
          if (entry.isIntersecting) {
            entry.target.classList.add("is-visible");
            observer.unobserve(entry.target);
          }
        }
      },
      { threshold: 0.12 }
    );

    for (const node of revealNodes) {
      node.classList.add("reveal-ready");
      revealObserver.observe(node);
    }

    const navObserver = new IntersectionObserver(
      (entries) => {
        for (const entry of entries) {
          if (!entry.isIntersecting) {
            continue;
          }
          const activeName = entry.target.getAttribute("data-section");
          for (const link of navLinks) {
            link.classList.toggle("is-active", link.getAttribute("data-nav-target") === activeName);
          }
        }
      },
      { rootMargin: "-30% 0px -55% 0px" }
    );

    for (const section of sections) {
      navObserver.observe(section);
    }
  } else {
    for (const node of revealNodes) {
      node.classList.add("is-visible");
    }
  }
}

initMotionEngine();
initScrollEffects();
loadItems();
