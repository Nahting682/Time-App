(function () {
  "use strict";

  const STORAGE_KEY = "timingSheet.entries.v2";
  const PREFS_KEY = "timingSheet.preferences.v2";
  const DRAFT_KEY = "timingSheet.draft.v2";
  const SCHEDULE_JOBS_KEY = "timingSheet.scheduleJobs.v1";
  const SCHEDULE_FILTER_KEY = "timingSheet.scheduleMachineFilter.v1";
  const LEGACY_KEYS = ["timeSheetLogs", "timingSheetLogs", "timeSheetEntries", "timesheetEntries", "entries"];

  const MACHINES = [
    "Waterjet",
    "Gangsaw 1",
    "Gangsaw 2",
    "Mitring",
    "Edging",
    "4K Cut",
    "Wash and Grind",
    "Wash and Chambering",
    "Dropface Gluing",
    "Gluing DFS",
    "Skimmer Lids",
  ];
  const PROCESSES = ["Set Up", "Runtime", "Paperwork"];

  const state = {
    entries: [],
    editingId: null,
    edgeMultiplier: 1,
    activeTimer: null,
    activeEntryId: null,
    activePart: null,
    activeDropfaceTimers: { gluing: null, taping: null },
    tickId: null,
    scheduleJobs: [],
  };

  const $ = (selector) => document.querySelector(selector);
  const $$ = (selector) => Array.from(document.querySelectorAll(selector));

  const els = {
    totalJobs: $("#totalJobs"),
    totalTime: $("#totalTime"),
    totalQuantity: $("#totalQuantity"),
    runningCount: $("#runningCount"),
    formTitle: $("#formTitle"),
    saveStatus: $("#saveStatus"),
    form: $("#jobForm"),
    entryId: $("#entryId"),
    jobNumber: $("#jobNumber"),
    jobNumberSuggestions: $("#jobNumberSuggestions"),
    machine: $("#machine"),
    process: $("#process"),
    quantity: $("#quantity"),
    finalQuantity: $("#finalQuantity"),
    edgingPanel: $("#edgingPanel"),
    taskComment: $("#taskComment"),
    
    corner: $("#corner"),
    tileSide: $("#tileSide"),
    normalTimerPanel: $("#normalTimerPanel"),
    normalTimerDisplay: $("#normalTimerDisplay"),
    startNormalTimer: $("#startNormalTimer"),
    stopTimerButton: $("#stopTimerButton"),
    dropfacePanel: $("#dropfacePanel"),
    activeDropfacePart: $("#activeDropfacePart"),
    gluingTimerDisplay: $("#gluingTimerDisplay"),
    tapingTimerDisplay: $("#tapingTimerDisplay"),
    startGluingTimer: $("#startGluingTimer"),
    startTapingTimer: $("#startTapingTimer"),
    stopGluingTimer: $("#stopGluingTimer"),
    stopTapingTimer: $("#stopTapingTimer"),
    saveJobButton: $("#saveJobButton"),
    completeJobButton: $("#completeJobButton"),
    clearFormButton: $("#clearFormButton"),
    newEntryButton: $("#newEntryButton"),
    searchInput: $("#searchInput"),
    entriesList: $("#entriesList"),
    remakesList: $("#remakesList"),
    emptyEntries: $("#emptyEntries"),
    emptyRemakes: $("#emptyRemakes"),
    exportCsvButton: $("#exportCsvButton"),
    exportJsonButton: $("#exportJsonButton"),
    downloadPanel: $("#downloadPanel"),
    downloadLinks: $("#downloadLinks"),
    deleteAllEntriesButton: $("#deleteAllEntriesButton"),
    toggleEntriesButton: $("#toggleEntriesButton"),
    toggleRemakesButton: $("#toggleRemakesButton"),
    entriesContent: $("#entriesContent"),
    remakesContent: $("#remakesContent"),
    scheduleCsvInput: $("#scheduleCsvInput"),
    scheduleMachineFilter: $("#scheduleMachineFilter"),
    scheduleJobSelect: $("#scheduleJobSelect"),
    scheduleStatus: $("#scheduleStatus"),
  };

  document.addEventListener("DOMContentLoaded", init);

  function init() {
    fillSelects();
    state.entries = loadEntries();
    loadDraft();
    loadScheduleJobs();
    bindEvents();
    handleMachineChange();
    updateFormTimers();
    render();
    startUiTick();
  }


  function getMachineFilterValue() {
    if (els.machine && els.machine.value) return els.machine.value;
    if (els.scheduleMachineFilter && els.scheduleMachineFilter.value) return els.scheduleMachineFilter.value;
    return "";
  }

  function syncScheduleFilterToMachine() {
    if (!els.machine || !els.scheduleMachineFilter) return;

    if (els.machine.value) {
      els.scheduleMachineFilter.value = els.machine.value;
    } else {
      els.scheduleMachineFilter.value = "";
    }

    populateScheduleJobs();
  }

  function syncMachineToScheduleFilter() {
    if (!els.machine || !els.scheduleMachineFilter) return;

    els.machine.value = els.scheduleMachineFilter.value || "";
    handleMachineChange();
    populateScheduleJobs();
    saveDraft();
  }


  function bindEvents() {
    els.jobNumber.addEventListener("input", showJobNumberSuggestions);
    els.jobNumber.addEventListener("focus", showJobNumberSuggestions);
    document.addEventListener("click", hideSuggestionsOnOutsideClick);

    els.jobNumber.addEventListener("input", handleJobNumberInputRequired);

    els.form.addEventListener("input", () => {
      
      saveDraft();
    });
    els.form.addEventListener("change", () => {
      handleMachineChange();
      
      saveOperatorPrefs();
      saveDraft();
    });
    els.form.addEventListener("submit", saveFormEntry);
    els.newEntryButton.addEventListener("click", clearForm);
    if (els.clearFormButton) els.clearFormButton.addEventListener("click", clearForm);
    if (els.completeJobButton) els.completeJobButton.addEventListener("click", completeCurrentEntry);

    $$(".segment[data-edge]").forEach((button) => {
      button.addEventListener("click", () => {
        state.edgeMultiplier = Number(button.dataset.edge);
        $$(".segment[data-edge]").forEach((item) => item.classList.toggle("active", item === button));
        
        saveDraft();
      });
    });

    els.startNormalTimer.addEventListener("click", toggleNormalTimerSave);
    els.startGluingTimer.addEventListener("click", () => toggleIndependentDropfaceTimer("gluing"));
    els.startTapingTimer.addEventListener("click", () => toggleIndependentDropfaceTimer("taping"));
    if (els.stopTimerButton) els.stopTimerButton.addEventListener("click", stopActiveTimer);
    if (els.stopGluingTimer) els.stopGluingTimer.addEventListener("click", () => stopSpecificTimer("gluing"));
    if (els.stopTapingTimer) els.stopTapingTimer.addEventListener("click", () => stopSpecificTimer("taping"));

    els.searchInput.addEventListener("input", renderLists);
    els.entriesList.addEventListener("click", handleCardAction);
    els.remakesList.addEventListener("click", handleCardAction);
    els.exportCsvButton.addEventListener("click", exportCsv);
    els.exportJsonButton.addEventListener("click", exportJson);
    if (els.scheduleCsvInput) els.scheduleCsvInput.addEventListener("change", importScheduleCsv);
    if (els.scheduleMachineFilter) els.scheduleMachineFilter.addEventListener("change", syncMachineToScheduleFilter);
    if (els.scheduleJobSelect) els.scheduleJobSelect.addEventListener("change", () => { if (requireJobNumberBeforeSelectJob()) prefillFromSchedule(); });
    if (els.toggleEntriesButton) els.toggleEntriesButton.addEventListener("click", () => toggleSection(els.entriesContent, els.toggleEntriesButton));
    if (els.toggleRemakesButton) els.toggleRemakesButton.addEventListener("click", () => toggleSection(els.remakesContent, els.toggleRemakesButton));
    if (els.deleteAllEntriesButton) els.deleteAllEntriesButton.addEventListener("click", deleteAllEntries);
    window.addEventListener("beforeunload", stopActiveTimer);
  }


  function toggleSection(contentEl, buttonEl) {
    if (!contentEl || !buttonEl) return;
    const isHidden = contentEl.classList.toggle("hidden");
    buttonEl.textContent = isHidden ? "Show" : "Hide";
    buttonEl.setAttribute("aria-expanded", String(!isHidden));
  }

  function collapseEntriesAfterComplete() {
    if (els.entriesContent && els.toggleEntriesButton) {
      els.entriesContent.classList.add("hidden");
      els.toggleEntriesButton.textContent = "Show";
      els.toggleEntriesButton.setAttribute("aria-expanded", "false");
    }
    if (els.remakesContent && els.toggleRemakesButton) {
      els.remakesContent.classList.add("hidden");
      els.toggleRemakesButton.textContent = "Show";
      els.toggleRemakesButton.setAttribute("aria-expanded", "false");
    }
  }

  function resetTimerDisplayOnly() {
    state.activeTimer = null;
    state.activeEntryId = null;
    state.activePart = null;

    els.normalTimerDisplay.textContent = "00:00:00";
    els.gluingTimerDisplay.textContent = "00:00:00";
    els.tapingTimerDisplay.textContent = "00:00:00";
    els.activeDropfacePart.textContent = "Paused";

    updateFormTimers(null);
  }

  function resetFormAfterComplete() {
    state.activeTimer = null;
    state.activeEntryId = null;
    state.activePart = null;
    state.editingId = null;
    state.edgeMultiplier = 1;

    els.form.reset();
    els.entryId.value = "";
    els.quantity.value = 0;
    // removed finalQuantity.value = "0";
    els.formTitle.textContent = "New Job";

    els.normalTimerDisplay.textContent = "00:00:00";
    els.gluingTimerDisplay.textContent = "00:00:00";
    els.tapingTimerDisplay.textContent = "00:00:00";
    els.activeDropfacePart.textContent = "Paused";

    handleMachineChange();
    updateFormTimers(null);
    localStorage.setItem(DRAFT_KEY, JSON.stringify({}));
  }


  function fillSelects() {
    setOptions(els.machine, ["", ...MACHINES], "Select machine");
    setOptions(els.process, ["", ...PROCESSES], "Select process");
  }

  function setOptions(select, options, blankLabel) {
    select.innerHTML = "";
    options.forEach((value, index) => {
      const option = document.createElement("option");
      option.value = value;
      option.textContent = index === 0 && value === "" ? blankLabel : value;
      select.appendChild(option);
    });
  }

  function loadEntries() {
    const current = readJson(STORAGE_KEY, []);
    const entries = Array.isArray(current) ? current.map(normalizeEntry).filter(Boolean) : [];
    const legacy = [];
    LEGACY_KEYS.forEach((key) => {
      const value = readJson(key, null);
      if (Array.isArray(value)) legacy.push(...value.map(normalizeEntry).filter(Boolean));
      if (value && Array.isArray(value.entries)) legacy.push(...value.entries.map(normalizeEntry).filter(Boolean));
      if (value && Array.isArray(value.logs)) legacy.push(...value.logs.map(normalizeEntry).filter(Boolean));
    });
    const merged = dedupeById([...entries, ...legacy]);
    if (legacy.length || merged.length !== entries.length) saveEntries(merged);
    return merged;
  }

  function readJson(key, fallback) {
    const raw = localStorage.getItem(key);
    if (!raw) return fallback;
    try {
      return JSON.parse(raw);
    } catch (error) {
      console.warn(`Could not parse ${key}; leaving stored value untouched.`, error);
      return fallback;
    }
  }

  function saveEntries(entries) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(entries));
    state.entries = entries;
    markSaved();
  }

  function normalizeEntry(entry) {
    if (!entry || typeof entry !== "object") return null;
    const isDropface = (entry.machine || "") === "Dropface Gluing";
    const normalMs = number(entry.normalMs ?? entry.elapsedMs ?? entry.durationMs ?? (entry.durationMinutes || 0) * 60000);
    const gluingMs = number(entry.gluingMs);
    const tapingMs = number(entry.tapingMs);
    const edgeMultiplier = number(entry.edgeMultiplier ?? entry.edgingMultiplier) || 1;
    const quantity = number(entry.quantity);
    return {
      id: string(entry.id) || makeId(),
      jobNumber: string(entry.jobNumber ?? entry.jobNo ?? entry.job),
      machine: string(entry.machine),
      process: normalizeProcess(entry.process),
      quantity,
      edgeMultiplier,
      finalQuantity: number(entry.finalQuantity ?? entry.quantityCompleted) || quantity * edgeMultiplier,
      taskComment: string(entry.taskComment ?? entry.task ?? entry.comment ?? entry.notes),
      
      corner: string(entry.corner),
      tileSide: string(entry.tileSide),
      normalMs,
      gluingMs,
      tapingMs,
      activePart: null,
      status: entry.status === "Remake" ? "Remake" : entry.status === "Completed" ? "Completed" : "Paused",
      startTime: string(entry.startTime),
      endTime: string(entry.endTime),
      createdAt: string(entry.createdAt) || new Date().toISOString(),
      updatedAt: string(entry.updatedAt) || new Date().toISOString(),
      isDropface,
    };
  }

  function normalizeProcess(value) {
    if (value === "Setup") return "Set Up";
    return PROCESSES.includes(value) ? value : string(value);
  }

  function dedupeById(entries) {
    const seen = new Set();
    return entries.filter((entry) => {
      if (seen.has(entry.id)) return false;
      seen.add(entry.id);
      return true;
    });
  }

  function saveDraft() {
    const draft = readForm(false);
    draft.editingId = state.editingId;
    localStorage.setItem(DRAFT_KEY, JSON.stringify(draft));
    markSaved();
  }

  function loadDraft() {
    const draft = readJson(DRAFT_KEY, null);
    if (!draft || !Object.keys(draft).length || draft.editingId) return;
    fillForm(normalizeEntry(draft), { keepEditing: false });
  }

  function saveOperatorPrefs() {
    // Operators removed.
  }

  function markSaved() {
    els.saveStatus.textContent = `Autosaved ${new Date().toLocaleTimeString([], { hour: "2-digit", minute: "2-digit" })}`;
  }

  function handleMachineChange() {
    const isEdging = els.machine.value === "Edging";
    const isDropface = els.machine.value === "Dropface Gluing";
    els.edgingPanel.classList.toggle("hidden", !isEdging);
    els.dropfacePanel.classList.toggle("hidden", !isDropface);
    els.normalTimerPanel.classList.toggle("hidden", isDropface);
    if (!isEdging) {
      state.edgeMultiplier = 1;
      $$(".segment[data-edge]").forEach((button) => button.classList.toggle("active", button.dataset.edge === "1"));
    }
  }

  function updateFinalQuantity() {
    const multiplier = els.machine.value === "Edging" ? state.edgeMultiplier : 1;
    // removed finalQuantity.value = String(number(els.quantity.value) * multiplier);
  }

  function readForm(assignId = true) {
    const isDropface = els.machine.value === "Dropface Gluing";
    const id = els.entryId.value || (assignId ? makeId() : "");
    const current = id ? state.entries.find((entry) => entry.id === id) : null;
    const edgeMultiplier = els.machine.value === "Edging" ? state.edgeMultiplier : 1;
    return {
      id,
      jobNumber: els.jobNumber.value.trim(),
      machine: els.machine.value,
      process: els.process.value,
      quantity: number(els.quantity.value),
      edgeMultiplier,
      finalQuantity: number(els.quantity.value) * edgeMultiplier,
      taskComment: els.taskComment.value.trim(),
      
      corner: els.corner.value.trim(),
      tileSide: els.tileSide.value.trim(),
      normalMs: current?.normalMs || 0,
      gluingMs: current?.gluingMs || 0,
      tapingMs: current?.tapingMs || 0,
      activePart: current?.activePart || null,
      status: current?.status || "Paused",
      startTime: current?.startTime || "",
      endTime: current?.endTime || "",
      createdAt: current?.createdAt || new Date().toISOString(),
      updatedAt: new Date().toISOString(),
      isDropface,
    };
  }

  function saveFormEntry(event) {
    event.preventDefault();
    const entry = readForm(true);
    const existingIndex = state.entries.findIndex((item) => item.id === entry.id);
    if (existingIndex >= 0) {
      const copy = [...state.entries];
      copy[existingIndex] = { ...copy[existingIndex], ...entry };
      saveEntries(copy);
    } else {
      saveEntries([entry, ...state.entries]);
    }
    state.editingId = entry.id;
    els.entryId.value = entry.id;
    els.formTitle.textContent = `Editing ${entry.jobNumber || "Job"}`;
    localStorage.setItem(DRAFT_KEY, JSON.stringify({}));
    render();
  }

  function fillForm(entry, options = {}) {
    if (!entry) return;
    stopActiveTimer();
    if (els.entryId && els.entryId.value) stopAllIndependentDropfaceTimersForEntry(els.entryId.value);
    state.editingId = options.keepEditing === false ? null : entry.id;
    els.entryId.value = options.keepEditing === false ? "" : entry.id;
    els.jobNumber.value = entry.jobNumber || "";
    els.machine.value = MACHINES.includes(entry.machine) ? entry.machine : "";
    els.process.value = PROCESSES.includes(entry.process) ? entry.process : "";
    els.quantity.value = entry.quantity || 0;
    state.edgeMultiplier = entry.edgeMultiplier || 1;
    els.taskComment.value = entry.taskComment || "";
    // breakdown removed.value = entry.breakdown || "";
    els.corner.value = entry.corner || "";
    els.tileSide.value = entry.tileSide || "";
    $$(".segment[data-edge]").forEach((button) => button.classList.toggle("active", Number(button.dataset.edge) === state.edgeMultiplier));
    els.formTitle.textContent = state.editingId ? `Editing ${entry.jobNumber || "Job"}` : "New Job";
    handleMachineChange();
    
    updateFormTimers(entry);
    window.scrollTo({ top: 0, behavior: "smooth" });
  }

  function clearForm() {
    stopActiveTimer();
    state.editingId = null;
    state.edgeMultiplier = 1;
    els.form.reset();
    els.entryId.value = "";
    els.quantity.value = 0;
    // removed finalQuantity.value = "0";
    els.formTitle.textContent = "New Job";
    handleMachineChange();
    updateFormTimers();
    localStorage.setItem(DRAFT_KEY, JSON.stringify({}));
  }



  function resetFormTimerOnly(part) {
    if (part === "normal") {
      if (els.normalTimerDisplay) els.normalTimerDisplay.textContent = "00:00:00";
      if (els.startNormalTimer) {
        els.startNormalTimer.textContent = "Start Timer";
        els.startNormalTimer.classList.remove("running-toggle");
      }
    }

    if (part === "gluing") {
      if (els.gluingTimerDisplay) els.gluingTimerDisplay.textContent = "00:00:00";
      if (els.startGluingTimer) {
        els.startGluingTimer.textContent = "Start Gluing";
        els.startGluingTimer.classList.remove("running-toggle"); els.startGluingTimer.textContent="Start Gluing";
      }
    }

    if (part === "taping") {
      if (els.tapingTimerDisplay) els.tapingTimerDisplay.textContent = "00:00:00";
      if (els.startTapingTimer) {
        els.startTapingTimer.textContent = "Start Taping";
        els.startTapingTimer.classList.remove("running-toggle"); els.startTapingTimer.textContent="Start Taping";
      }
    }

    const gluingRunning = !!state.activeDropfaceTimers?.gluing;
    const tapingRunning = !!state.activeDropfaceTimers?.taping;
    if (!gluingRunning && !tapingRunning && els.activeDropfacePart) {
      els.activeDropfacePart.textContent = "Paused";
    }
  }


  function toggleIndependentDropfaceTimer(part) {
    const button = part === "gluing" ? els.startGluingTimer : els.startTapingTimer;
    if (!button) return;

    const existing = state.activeDropfaceTimers && state.activeDropfaceTimers[part];

    if (existing) {
      stopIndependentDropfaceTimer(part);
      button.textContent = part === "gluing" ? "Start Gluing" : "Start Taping";
      button.classList.remove("running-toggle");
      return;
    }

    let entry = readForm(true);
    if (!entry.jobNumber || !entry.machine || !entry.process) {
      alert("Enter job number, machine, and process before starting the timer.");
      return;
    }

    if (entry.machine !== "Dropface Gluing") return;

    const existingIndex = state.entries.findIndex((item) => item.id === entry.id);
    if (existingIndex >= 0) {
      entry = { ...state.entries[existingIndex], ...entry };
    }

    if (!entry.startTime) entry.startTime = currentTimeStamp();
    entry.status = "Running";
    entry.activePart = getActiveDropfacePartLabel(part);
    entry.updatedAt = new Date().toISOString();

    upsertEntry(entry);

    state.editingId = entry.id;
    els.entryId.value = entry.id;

    if (!state.activeDropfaceTimers) state.activeDropfaceTimers = { gluing: null, taping: null };
    state.activeDropfaceTimers[part] = {
      entryId: entry.id,
      startedAt: Date.now(),
    };

    button.textContent = part === "gluing" ? "Stop + Save Gluing" : "Stop + Save Taping";
    button.classList.add("running-toggle");

    updateIndependentDropfaceActiveLabel();
    render();
    updateFormTimers(entry);
  }

  function stopIndependentDropfaceTimer(part) {
    if (!state.activeDropfaceTimers || !state.activeDropfaceTimers[part]) return;

    const timer = state.activeDropfaceTimers[part];
    const elapsed = Date.now() - timer.startedAt;
    const entry = state.entries.find((item) => item.id === timer.entryId);

    state.activeDropfaceTimers[part] = null;

    if (entry) {
      if (part === "gluing") entry.gluingMs = number(entry.gluingMs) + elapsed;
      if (part === "taping") entry.tapingMs = number(entry.tapingMs) + elapsed;

      const stillRunning = isAnyIndependentDropfaceTimerRunningForEntry(entry.id);
      entry.status = stillRunning ? "Running" : "Paused";
      entry.activePart = stillRunning ? getActiveDropfacePartLabel() : null;
      entry.endTime = currentTimeStamp();
      entry.updatedAt = new Date().toISOString();

      saveEntries([...state.entries]);
      render();
      updateLiveCardTimersOnly();
    }

    updateIndependentDropfaceActiveLabel();
    resetFormTimerOnly(part);
  }

  function isAnyIndependentDropfaceTimerRunningForEntry(entryId) {
    if (!state.activeDropfaceTimers) return false;
    return ["gluing", "taping"].some((part) => state.activeDropfaceTimers[part]?.entryId === entryId);
  }

  function getActiveDropfacePartLabel(fallbackPart = "") {
    const active = [];
    if (state.activeDropfaceTimers?.gluing) active.push("gluing");
    if (state.activeDropfaceTimers?.taping) active.push("taping");
    if (!active.length && fallbackPart) active.push(fallbackPart);
    return active.join(" + ");
  }

  function updateIndependentDropfaceActiveLabel() {
    if (!els.activeDropfacePart) return;
    const label = getActiveDropfacePartLabel();
    els.activeDropfacePart.textContent = label ? `Running ${label}` : "Paused";
  }

  function stopAllIndependentDropfaceTimersForEntry(entryId) {
    ["gluing", "taping"].forEach((part) => {
      const timer = state.activeDropfaceTimers?.[part];
      if (timer && timer.entryId === entryId) {
        const elapsed = Date.now() - timer.startedAt;
        const entry = state.entries.find((item) => item.id === entryId);
        if (entry) {
          if (part === "gluing") entry.gluingMs += elapsed;
          if (part === "taping") entry.tapingMs += elapsed;
        }
        state.activeDropfaceTimers[part] = null;
      }
    });
    updateIndependentDropfaceActiveLabel();
  }


  function toggleDropfaceTimerSave(part) {
    const button = part === "gluing" ? els.startGluingTimer : els.startTapingTimer;

    if (state.activeTimer && state.activeTimer.part === part && state.activeTimer.entryId === els.entryId.value) {
      completeCurrentEntry();

      if (els.startGluingTimer) {
        els.startGluingTimer.textContent = "Start Gluing";
        els.startGluingTimer.classList.remove("running-toggle"); els.startGluingTimer.textContent="Start Gluing";
      }
      if (els.startTapingTimer) {
        els.startTapingTimer.textContent = "Start Taping";
        els.startTapingTimer.classList.remove("running-toggle"); els.startTapingTimer.textContent="Start Taping";
      }
      return;
    }

    startTimerForCurrentForm(part);

    if (els.startGluingTimer) {
      els.startGluingTimer.textContent = "Start Gluing";
      els.startGluingTimer.classList.remove("running-toggle"); els.startGluingTimer.textContent="Start Gluing";
    }
    if (els.startTapingTimer) {
      els.startTapingTimer.textContent = "Start Taping";
      els.startTapingTimer.classList.remove("running-toggle"); els.startTapingTimer.textContent="Start Taping";
    }

    if (button) {
      button.textContent = part === "gluing" ? "Stop + Save Gluing" : "Stop + Save Taping";
      button.classList.add("running-toggle");
    }
  }

  function toggleNormalTimerSave() {
    if (state.activeTimer && state.activeTimer.part === "normal" && state.activeTimer.entryId === els.entryId.value) {
      completeCurrentEntry();
      els.startNormalTimer.textContent = "Start Timer";
      els.startNormalTimer.classList.remove("running-toggle");
      return;
    }

    startTimerForCurrentForm("normal");
    els.startNormalTimer.textContent = "Stop + Save Entry";
    els.startNormalTimer.classList.add("running-toggle");
  }

  function startTimerForCurrentForm(part) {
    if (state.activeTimer) {
      if (state.activeTimer.entryId === els.entryId.value && state.activeTimer.part === part) return;
      stopActiveTimer();
    }

    let entry = readForm(true);
    if (!entry.jobNumber || !entry.machine || !entry.process) {
      alert("Enter job number, machine, and process before starting the timer.");
      return;
    }
    if (part !== "normal" && entry.machine !== "Dropface Gluing") return;

    const existingIndex = state.entries.findIndex((item) => item.id === entry.id);
    if (existingIndex >= 0) {
      entry = { ...state.entries[existingIndex], ...entry };
    }
    if (!entry.startTime) entry.startTime = currentTimeStamp();
    entry.status = "Running";
    entry.activePart = part;
    entry.updatedAt = new Date().toISOString();
    upsertEntry(entry);

    state.editingId = entry.id;
    els.entryId.value = entry.id;
    state.activeTimer = {
      entryId: entry.id,
      part,
      startedAt: Date.now(),
    };
    state.activeEntryId = entry.id;
    state.activePart = part;
    if (part === "normal" && els.startNormalTimer) {
      els.startNormalTimer.textContent = "Stop + Save Entry";
      els.startNormalTimer.classList.add("running-toggle");
    }
    if (part === "gluing" && els.startGluingTimer) {
      els.startGluingTimer.textContent = "Stop + Save Gluing";
      els.startGluingTimer.classList.add("running-toggle");
    }
    if (part === "taping" && els.startTapingTimer) {
      els.startTapingTimer.textContent = "Stop + Save Taping";
      els.startTapingTimer.classList.add("running-toggle");
    }
    render();
    updateFormTimers(entry);

    // FINAL FIX: detach form from entry so timer display doesn't repopulate
    if (!state.activeDropfaceTimers?.gluing && !state.activeDropfaceTimers?.taping) {
      state.editingId = null;
      if (els.entryId) els.entryId.value = "";
    }

    // force reset visible display
    if (part === "gluing" && els.gluingTimerDisplay) els.gluingTimerDisplay.textContent = "00:00:00";
    if (part === "taping" && els.tapingTimerDisplay) els.tapingTimerDisplay.textContent = "00:00:00";

  }

  function stopActiveTimer() {
    if (!state.activeTimer) return;
    const { entryId, part, startedAt } = state.activeTimer;
    const elapsed = Date.now() - startedAt;
    const entry = state.entries.find((item) => item.id === entryId);
    if (entry) {
      if (part === "gluing") entry.gluingMs += elapsed;
      if (part === "taping") entry.tapingMs += elapsed;
      if (part === "normal") entry.normalMs += elapsed;
      entry.status = entry.status === "Completed" || entry.status === "Remake" ? entry.status : "Paused";
      entry.activePart = null;
      entry.endTime = currentTimeStamp();
      entry.updatedAt = new Date().toISOString();
      saveEntries([...state.entries]);
    }
    state.activeTimer = null;
    state.activeEntryId = null;
    state.activePart = null;
    if (els.startNormalTimer) {
      els.startNormalTimer.textContent = "Start Timer";
      els.startNormalTimer.classList.remove("running-toggle");
    }
    if (els.startGluingTimer) {
      els.startGluingTimer.textContent = "Start Gluing";
      els.startGluingTimer.classList.remove("running-toggle"); els.startGluingTimer.textContent="Start Gluing";
    }
    if (els.startTapingTimer) {
      els.startTapingTimer.textContent = "Start Taping";
      els.startTapingTimer.classList.remove("running-toggle"); els.startTapingTimer.textContent="Start Taping";
    }
    render();
    updateFormTimers(entry);
  }

  function stopSpecificTimer(part) {
    if (!state.activeTimer || state.activeTimer.part !== part) return;
    stopActiveTimer();
  }


  function forceResetVisibleTimers() {
    state.activeTimer = null;
    state.activeEntryId = null;
    state.activePart = null;

    if (els.normalTimerDisplay) els.normalTimerDisplay.textContent = "00:00:00";
    if (els.gluingTimerDisplay) els.gluingTimerDisplay.textContent = "00:00:00";
    if (els.tapingTimerDisplay) els.tapingTimerDisplay.textContent = "00:00:00";
    if (els.activeDropfacePart) els.activeDropfacePart.textContent = "Paused";
    if (els.startNormalTimer) {
      els.startNormalTimer.textContent = "Start Timer";
      els.startNormalTimer.classList.remove("running-toggle");
    }
    if (els.startGluingTimer) {
      els.startGluingTimer.textContent = "Start Gluing";
      els.startGluingTimer.classList.remove("running-toggle"); els.startGluingTimer.textContent="Start Gluing";
    }
    if (els.startTapingTimer) {
      els.startTapingTimer.textContent = "Start Taping";
      els.startTapingTimer.classList.remove("running-toggle"); els.startTapingTimer.textContent="Start Taping";
    }

    document.querySelectorAll("[data-live-total], [data-live-gluing], [data-live-taping]").forEach((item) => {
      item.textContent = "00:00:00";
    });

    document.querySelectorAll(".timer-box.running, .job-card.running").forEach((item) => {
      item.classList.remove("running");
    });
  }

  function resetVisibleTimerOnly() {
    state.activeTimer = null;
    state.activeEntryId = null;
    state.activePart = null;

    if (els.normalTimerDisplay) els.normalTimerDisplay.textContent = "00:00:00";
    if (els.gluingTimerDisplay) els.gluingTimerDisplay.textContent = "00:00:00";
    if (els.tapingTimerDisplay) els.tapingTimerDisplay.textContent = "00:00:00";
    if (els.activeDropfacePart) els.activeDropfacePart.textContent = "Paused";
    if (els.startNormalTimer) {
      els.startNormalTimer.textContent = "Start Timer";
      els.startNormalTimer.classList.remove("running-toggle");
    }
    if (els.startGluingTimer) {
      els.startGluingTimer.textContent = "Start Gluing";
      els.startGluingTimer.classList.remove("running-toggle"); els.startGluingTimer.textContent="Start Gluing";
    }
    if (els.startTapingTimer) {
      els.startTapingTimer.textContent = "Start Taping";
      els.startTapingTimer.classList.remove("running-toggle"); els.startTapingTimer.textContent="Start Taping";
    }

    document.querySelectorAll(".timer-box.running, .job-card.running").forEach((item) => {
      item.classList.remove("running");
    });
  }

  function resetFormTimerDisplaysOnly() {
    if (els.normalTimerDisplay) els.normalTimerDisplay.textContent = "00:00:00";
    if (els.gluingTimerDisplay) els.gluingTimerDisplay.textContent = "00:00:00";
    if (els.tapingTimerDisplay) els.tapingTimerDisplay.textContent = "00:00:00";
    if (els.activeDropfacePart) els.activeDropfacePart.textContent = "Paused";
    if (els.startNormalTimer) {
      els.startNormalTimer.textContent = "Start Timer";
      els.startNormalTimer.classList.remove("running-toggle");
    }
    if (els.startGluingTimer) {
      els.startGluingTimer.textContent = "Start Gluing";
      els.startGluingTimer.classList.remove("running-toggle"); els.startGluingTimer.textContent="Start Gluing";
    }
    if (els.startTapingTimer) {
      els.startTapingTimer.textContent = "Start Taping";
      els.startTapingTimer.classList.remove("running-toggle"); els.startTapingTimer.textContent="Start Taping";
    }
  }

  function completeCurrentEntry() {
    const id = els.entryId.value;
    const now = Date.now();

    let runningEntryId = null;
    let runningPart = null;
    let runningElapsed = 0;

    if (state.activeTimer) {
      runningEntryId = state.activeTimer.entryId;
      runningPart = state.activeTimer.part;
      runningElapsed = now - state.activeTimer.startedAt;
    }

    let entry = id ? state.entries.find((item) => item.id === id) : null;

    if (!entry) {
      entry = readForm(true);
    } else {
      const formData = readForm(true);
      entry = { ...entry, ...formData };
    }

    if (runningEntryId === entry.id && runningElapsed > 0) {
      if (runningPart === "normal") entry.normalMs = number(entry.normalMs) + runningElapsed;
      if (runningPart === "gluing") entry.gluingMs = number(entry.gluingMs) + runningElapsed;
      if (runningPart === "taping") entry.tapingMs = number(entry.tapingMs) + runningElapsed;
    }

    entry.status = "Completed";
    entry.endTime = currentTimeStamp();
    entry.activePart = null;
    entry.updatedAt = new Date().toISOString();

    upsertEntry(entry);

    state.activeTimer = null;
    state.activeEntryId = null;
    state.activePart = null;

    render();
    updateLiveCardTimersOnly();
    resetFormTimerOnly(runningPart || "normal");
    collapseEntriesAfterComplete();
  }

  function upsertEntry(entry) {
    const index = state.entries.findIndex((item) => item.id === entry.id);
    if (index >= 0) {
      const copy = [...state.entries];
      copy[index] = entry;
      saveEntries(copy);
    } else {
      saveEntries([entry, ...state.entries]);
    }
  }

  function updateFormTimers(entry = null) {
    const current = entry || (els.entryId.value ? state.entries.find((item) => item.id === els.entryId.value) : null);
    els.normalTimerDisplay.textContent = formatMs(liveMs(current, "normal"));
    els.gluingTimerDisplay.textContent = formatMs(liveMs(current, "gluing"));
    els.tapingTimerDisplay.textContent = formatMs(liveMs(current, "taping"));
    const active = current?.activePart && current?.status === "Running" ? current.activePart : null;
    els.activeDropfacePart.textContent = active ? `Running ${active}` : "Paused";
    $$("[data-part-box]").forEach((box) => box.classList.toggle("running", box.dataset.partBox === active));
  }

  function startUiTick() {
    if (state.tickId) window.clearInterval(state.tickId);

    state.tickId = window.setInterval(() => {
      const hasNormal = !!state.activeTimer;
      const hasGluing = !!state.activeDropfaceTimers?.gluing;
      const hasTaping = !!state.activeDropfaceTimers?.taping;

      if (!hasNormal && !hasGluing && !hasTaping) return;

      const currentEntryId =
        state.activeTimer?.entryId ||
        state.activeDropfaceTimers?.gluing?.entryId ||
        state.activeDropfaceTimers?.taping?.entryId ||
        els.entryId.value;

      const entry = state.entries.find((item) => item.id === currentEntryId);

      updateFormTimers(entry);
      updateIndependentDropfaceActiveLabel();
      renderDashboard();
      updateLiveCardTimersOnly();
    }, 1000);
  }

  function liveMs(entry, part = null) {
    if (!entry) return 0;

    let total = part === "gluing" ? entry.gluingMs : part === "taping" ? entry.tapingMs : part === "normal" ? entry.normalMs : totalEntryMs(entry);

    if (state.activeTimer?.entryId === entry.id && (!part || state.activeTimer.part === part)) {
      total += Date.now() - state.activeTimer.startedAt;
    }

    if (state.activeDropfaceTimers && entry.isDropface) {
      if ((!part || part === "gluing") && state.activeDropfaceTimers.gluing?.entryId === entry.id) {
        total += Date.now() - state.activeDropfaceTimers.gluing.startedAt;
      }
      if ((!part || part === "taping") && state.activeDropfaceTimers.taping?.entryId === entry.id) {
        total += Date.now() - state.activeDropfaceTimers.taping.startedAt;
      }
    }

    return total;
  }

  function totalEntryMs(entry) {
    return entry.isDropface ? entry.gluingMs + entry.tapingMs : entry.normalMs;
  }

  function render() {
    renderDashboard();
    renderLists();
  }

  function renderDashboard() {
    const entries = state.entries.filter((entry) => entry.status !== "Remake");
    els.totalJobs.textContent = String(entries.length);
    els.totalTime.textContent = formatMs(entries.reduce((total, entry) => total + liveMs(entry), 0));
    els.totalQuantity.textContent = String(entries.reduce((total, entry) => total + number(entry.finalQuantity), 0));
    els.runningCount.textContent = String(state.activeTimer ? 1 : 0);
  }

  function updateLiveCardTimersOnly() {
    state.entries.forEach((entry) => {
      const card = document.querySelector(`[data-card-id="${entry.id}"]`);
      if (!card) return;

      const total = card.querySelector("[data-live-total]");
      if (total) total.textContent = formatMs(liveMs(entry));

      const gluing = card.querySelector("[data-live-gluing]");
      if (gluing) gluing.textContent = formatMs(liveMs(entry, "gluing"));

      const taping = card.querySelector("[data-live-taping]");
      if (taping) taping.textContent = formatMs(liveMs(entry, "taping"));
    });
  }

  function renderLists(resetHtml = true) {
    const needle = els.searchInput.value.trim().toLowerCase();
    const activeEntries = state.entries.filter((entry) => entry.status !== "Remake" && matchesSearch(entry, needle));
    const remakes = state.entries.filter((entry) => entry.status === "Remake" && matchesSearch(entry, needle));

    if (resetHtml) {
      els.entriesList.innerHTML = "";
      els.remakesList.innerHTML = "";
      activeEntries.forEach((entry) => els.entriesList.appendChild(cardFor(entry)));
      remakes.forEach((entry) => els.remakesList.appendChild(cardFor(entry)));
    } else {
      state.entries.forEach((entry) => {
        const card = document.querySelector(`[data-card-id="${entry.id}"]`);
        if (!card) return;
        const time = card.querySelector("[data-live-total]");
        if (time) time.textContent = formatMs(liveMs(entry));
        const gluing = card.querySelector("[data-live-gluing]");
        if (gluing) gluing.textContent = formatMs(liveMs(entry, "gluing"));
        const taping = card.querySelector("[data-live-taping]");
        if (taping) taping.textContent = formatMs(liveMs(entry, "taping"));
      });
    }

    els.emptyEntries.classList.toggle("visible", activeEntries.length === 0);
    els.emptyRemakes.classList.toggle("visible", remakes.length === 0);
  }

  function cardFor(entry) {
    const card = document.createElement("article");
    card.className = `job-card ${entry.status === "Running" ? "running" : ""} ${entry.status === "Remake" ? "remake" : ""}`;
    card.dataset.cardId = entry.id;
    const statusClass = entry.status.toLowerCase();
    card.innerHTML = `
      <div class="job-card-header">
        <div>
          <h3>${escapeHtml(entry.jobNumber || "No job number")}</h3>
          <div class="meta">${escapeHtml(entry.machine || "-")} · ${escapeHtml(entry.process || "-")}</div>
        </div>
        <span class="status ${statusClass}">${escapeHtml(entry.status)}</span>
      </div>
      <div class="job-card-body">
        ${field("Start", entry.startTime || "-")}
        ${field("End", entry.endTime || "-")}
        ${field("Total Time", `<span data-live-total>${formatMs(liveMs(entry))}</span>`, true)}
        ${field("Quantity", entry.finalQuantity)}
        ${field("Corner", entry.corner || "-")}
        ${field("Tile Side", entry.tileSide || "-")}
        ${field("Task / Comment", entry.taskComment || "-")}
        ${field("Breakdown", entry.breakdown || "-")}
        ${
          entry.isDropface
            ? `<div class="dropface-times">
                <div class="${entry.activePart === "gluing" ? "active" : ""}"><span>Gluing Time</span><strong data-live-gluing>${formatMs(liveMs(entry, "gluing"))}</strong></div>
                <div class="${entry.activePart === "taping" ? "active" : ""}"><span>Taping Time</span><strong data-live-taping>${formatMs(liveMs(entry, "taping"))}</strong></div>
              </div>`
            : ""
        }
      </div>
      <div class="job-actions">
        <button type="button" data-action="edit" data-id="${entry.id}">Edit</button>
        ${
          entry.status === "Remake"
            ? `<button type="button" class="primary" data-action="continue" data-id="${entry.id}">Continue Remake</button>`
            : `<button type="button" data-action="remake" data-id="${entry.id}">Remake</button>`
        }
        <button type="button" data-action="complete" data-id="${entry.id}">Complete</button>
        <button type="button" class="danger" data-action="delete" data-id="${entry.id}">Delete</button>
      </div>
    `;
    return card;
  }

  function field(label, value, html = false) {
    return `<div class="field"><span>${escapeHtml(label)}</span><strong>${html ? value : escapeHtml(value)}</strong></div>`;
  }

  function matchesSearch(entry, needle) {
    if (!needle) return true;
    return [
      entry.jobNumber,
      entry.machine,
      entry.process,
      entry.taskComment,
      entry.breakdown,
      entry.corner,
      entry.tileSide,
    ].some((value) => string(value).toLowerCase().includes(needle));
  }

  function handleCardAction(event) {
    const button = event.target.closest("button[data-action]");
    if (!button) return;
    const entry = state.entries.find((item) => item.id === button.dataset.id);
    if (!entry) return;

    if (button.dataset.action === "edit") fillForm(entry);
    if (button.dataset.action === "continue") {
      entry.status = "Paused";
      entry.updatedAt = new Date().toISOString();
      saveEntries([...state.entries]);
      fillForm(entry);
      render();
    }
    if (button.dataset.action === "remake") {
      stopActiveTimer();
      entry.status = "Remake";
      entry.activePart = null;
      entry.updatedAt = new Date().toISOString();
      saveEntries([...state.entries]);
      resetVisibleTimerOnly();
      render();
      collapseEntriesAfterComplete();
    }
    if (button.dataset.action === "complete") {
      stopActiveTimer();
      entry.status = "Completed";
      entry.endTime = currentTimeStamp();
      entry.activePart = null;
      entry.updatedAt = new Date().toISOString();
      saveEntries([...state.entries]);
      render();
    }
    if (button.dataset.action === "delete" && confirm("Delete this job entry?")) {
      if (state.activeEntryId === entry.id) stopActiveTimer();
      saveEntries(state.entries.filter((item) => item.id !== entry.id));
      if (state.editingId === entry.id) clearForm();
      render();
    }
  }



  function deleteAllEntries() {
    const count = state.entries.length;
    if (!count) {
      alert("No entries to delete.");
      return;
    }

    if (!confirm(`Delete all ${count} entries? This cannot be undone.`)) return;

    stopActiveTimer();
    saveEntries([]);
    resetTimerDisplayOnly();
    render();
    collapseEntriesAfterComplete();
  }

  function handleScheduleMachineFilterChange() {
    syncMachineToScheduleFilter();
  }


  function loadScheduleJobs() {
    state.scheduleJobs = readJson(SCHEDULE_JOBS_KEY, []);
    if (!Array.isArray(state.scheduleJobs)) state.scheduleJobs = [];
    populateScheduleMachines();
    populateScheduleJobs();
    updateScheduleStatus();
  }

  function importScheduleCsv(event) {
    const file = event.target.files && event.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function () {
      const rows = parseCsv(String(reader.result || ""));
      if (!rows.length) {
        alert("No rows found in that CSV.");
        return;
      }

      const headers = rows[0].map((header) => string(header));
      const dataRows = rows.slice(1).filter((row) => row.some((cell) => string(cell)));

      state.scheduleJobs = dataRows.map((row, index) => {
        const job = { __rowIndex: index };
        headers.forEach((header, cellIndex) => {
          if (header) job[header] = string(row[cellIndex]);
        });
        return job;
      });

      localStorage.setItem(SCHEDULE_JOBS_KEY, JSON.stringify(state.scheduleJobs));
      populateScheduleMachines();
      populateScheduleJobs();
      updateScheduleStatus();
      markSaved();
    };
    reader.readAsText(file);
  }

  function parseCsv(text) {
    const rows = [];
    let row = [];
    let cell = "";
    let insideQuotes = false;

    for (let i = 0; i < text.length; i += 1) {
      const char = text[i];
      const next = text[i + 1];

      if (char === '"' && insideQuotes && next === '"') {
        cell += '"';
        i += 1;
        continue;
      }

      if (char === '"') {
        insideQuotes = !insideQuotes;
        continue;
      }

      if (char === "," && !insideQuotes) {
        row.push(cell);
        cell = "";
        continue;
      }

      if ((char === "\n" || char === "\r") && !insideQuotes) {
        if (char === "\r" && next === "\n") i += 1;
        row.push(cell);
        rows.push(row);
        row = [];
        cell = "";
        continue;
      }

      cell += char;
    }

    if (cell || row.length) {
      row.push(cell);
      rows.push(row);
    }

    return rows.filter((items) => items.some((item) => string(item)));
  }

  function populateScheduleMachines() {
    if (!els.scheduleMachineFilter) return;

    const savedFilter = localStorage.getItem(SCHEDULE_FILTER_KEY) || els.scheduleMachineFilter.value || "";
    els.scheduleMachineFilter.innerHTML = '<option value="">All Machines</option>';

    const machineNames = Array.from(
      new Set(
        state.scheduleJobs
          .map((job) => getScheduleValue(job, ["Machine", "Work Centre", "Work Center", "Machine Name", "Department", "Process Machine"]))
          .filter(Boolean)
      )
    ).sort();

    machineNames.forEach((machine) => {
      const option = document.createElement("option");
      option.value = machine;
      option.textContent = machine;
      els.scheduleMachineFilter.appendChild(option);
    });

    if (machineNames.includes(savedFilter)) els.scheduleMachineFilter.value = savedFilter;
    else if (!savedFilter) els.scheduleMachineFilter.value = localStorage.getItem(SCHEDULE_FILTER_KEY) || els.scheduleMachineFilter.value || "";
  }

  function populateScheduleJobs() {
    if (!els.scheduleJobSelect) return;

    const selectedMachine = getMachineFilterValue();
    const jobs = state.scheduleJobs.filter((job) => {
      const machine = getScheduleValue(job, ["Machine", "Work Centre", "Work Center", "Machine Name", "Department", "Process Machine"]);
      return !selectedMachine || machine === selectedMachine;
    });

    els.scheduleJobSelect.innerHTML = "";
    const placeholder = document.createElement("option");
    placeholder.value = "";
    placeholder.textContent = state.scheduleJobs.length ? "Select job to prefill" : "Import a schedule first";
    els.scheduleJobSelect.appendChild(placeholder);

    jobs.forEach((job) => {
      const option = document.createElement("option");
      option.value = String(job.__rowIndex);
      const jobNumber = getScheduleValue(job, ["Job Number", "Job No", "Job", "Order No", "Order Number", "Work Order", "WO"]);
      const machine = getScheduleValue(job, ["Machine", "Work Centre", "Work Center", "Machine Name", "Department", "Process Machine"]);
      const qty = getScheduleValue(job, ["Quantity", "Qty", "QTY", "Tiles", "Pieces", "Pcs"]);
      option.textContent = [jobNumber || "No job number", machine, qty ? `Qty ${qty}` : ""].filter(Boolean).join(" · ");
      els.scheduleJobSelect.appendChild(option);
    });

    updateScheduleStatus(jobs.length);
  }


  function showJobNumberSuggestions() {
    if (!els.jobNumberSuggestions || !Array.isArray(state.scheduleJobs) || !state.scheduleJobs.length) return;

    const typed = string(els.jobNumber.value).toLowerCase();
    els.jobNumberSuggestions.innerHTML = "";

    if (!typed) {
      els.jobNumberSuggestions.classList.add("hidden");
      return;
    }

    const selectedMachine = getMachineFilterValue();

    const matches = state.scheduleJobs.filter((job) => {
      const jobNo = getScheduleValue(job, ["Job Number", "Job No", "Job", "Order No", "Order Number", "Work Order", "WO", "JobNumber"]);
      const machine = getScheduleValue(job, ["Machine", "Work Centre", "Work Center", "Machine Name", "Department", "Process Machine"]);
      const machineOk = !selectedMachine || machine === selectedMachine;
      return machineOk && jobNo.toLowerCase().includes(typed);
    }).slice(0, 10);

    if (!matches.length) {
      els.jobNumberSuggestions.classList.add("hidden");
      return;
    }

    matches.forEach((job) => {
      const jobNo = getScheduleValue(job, ["Job Number", "Job No", "Job", "Order No", "Order Number", "Work Order", "WO", "JobNumber"]);
      const machine = getScheduleValue(job, ["Machine", "Work Centre", "Work Center", "Machine Name", "Department", "Process Machine"]);
      const qty = getScheduleValue(job, ["Quantity", "Qty", "QTY", "Tiles", "Pieces", "Pcs"]);

      const button = document.createElement("button");
      button.type = "button";
      button.className = "job-suggestion";
      button.textContent = [jobNo || "No job number", machine, qty ? `Qty ${qty}` : ""].filter(Boolean).join(" · ");
      button.addEventListener("click", () => {
        els.scheduleJobSelect.value = String(job.__rowIndex);
        prefillFromSchedule();
        els.jobNumberSuggestions.classList.add("hidden");
      });

      els.jobNumberSuggestions.appendChild(button);
    });

    els.jobNumberSuggestions.classList.remove("hidden");
  }

  function hideSuggestionsOnOutsideClick(event) {
    if (!els.jobNumberSuggestions || !els.jobNumber) return;
    if (event.target === els.jobNumber || els.jobNumberSuggestions.contains(event.target)) return;
    els.jobNumberSuggestions.classList.add("hidden");
  }



  function clearPrefilledFieldsWhenNoJobNumber() {
    // Clear only prefilled job fields. Do not touch schedule upload/filter/select or timers.
    els.entryId.value = "";
    els.machine.value = "";
    els.process.value = "";
    els.quantity.value = 0;
    els.taskComment.value = "";
    els.corner.value = "";
    els.tileSide.value = "";

    state.edgeMultiplier = 1;
    $$(".segment[data-edge]").forEach((button) => button.classList.toggle("active", button.dataset.edge === "1"));

    handleMachineChange();
    updateFormTimers();
    saveDraft();
    markSaved();
  }

  function handleJobNumberInputRequired() {
    if (!string(els.jobNumber.value)) {
      clearPrefilledFieldsWhenNoJobNumber();
      if (els.scheduleJobSelect) els.scheduleJobSelect.value = "";
      if (els.jobNumberSuggestions) {
        els.jobNumberSuggestions.classList.add("hidden");
        els.jobNumberSuggestions.innerHTML = "";
      }
      return;
    }

    if (typeof showJobNumberSuggestions === "function") {
      showJobNumberSuggestions();
    }
  }



  function requireJobNumberBeforeSelectJob() {
    if (!string(els.jobNumber.value)) {
      if (els.scheduleJobSelect) els.scheduleJobSelect.value = "";
      clearPrefilledFieldsWhenNoJobNumber();
      return false;
    }
    return true;
  }


  function prefillFromSchedule() {
    if (!els.scheduleJobSelect || !els.scheduleJobSelect.value) return;

    const rowIndex = Number(els.scheduleJobSelect.value);
    const job = state.scheduleJobs.find((item) => Number(item.__rowIndex) === rowIndex);
    if (!job) return;

    const machine = getScheduleValue(job, ["Machine", "Work Centre", "Work Center", "Machine Name", "Department", "Process Machine"]);
    const mappedMachine = normalizeMachineName(machine);

    els.jobNumber.value = getScheduleValue(job, ["Job Number", "Job No", "Job", "Order No", "Order Number", "Work Order", "WO"]);
    els.machine.value = MACHINES.includes(mappedMachine) ? mappedMachine : "";
    if (els.scheduleMachineFilter) els.scheduleMachineFilter.value = els.machine.value;
    els.process.value = normalizeProcess(getScheduleValue(job, ["Process", "Operation", "Task Type"])) || "Runtime";
    els.quantity.value = getScheduleValue(job, ["Quantity", "Qty", "QTY", "Tiles", "Pieces", "Pcs"]) || 0;
    els.taskComment.value = getScheduleValue(job, ["Task", "Description", "Item Description", "Notes", "Comment", "Product"]);
    els.corner.value = getScheduleValue(job, ["Corner", "Corners"]);
    els.tileSide.value = getScheduleValue(job, ["Tile Side", "Side", "Edge Type", "Edge", "Sides"]);

    handleMachineChange();
    
    saveDraft();
    markSaved();
  }

  function getScheduleValue(job, possibleHeaders) {
    for (const header of possibleHeaders) {
      if (job[header] !== undefined && string(job[header]) !== "") return string(job[header]);
    }

    const keys = Object.keys(job);
    for (const header of possibleHeaders) {
      const lower = header.toLowerCase().replace(/\s+/g, "");
      const found = keys.find((key) => key.toLowerCase().replace(/\s+/g, "") === lower);
      if (found && string(job[found]) !== "") return string(job[found]);
    }

    return "";
  }

  function normalizeMachineName(value) {
    const raw = string(value);
    const lower = raw.toLowerCase().replace(/[-_]/g, " ").replace(/\s+/g, " ").trim();

    const aliases = {
      "drop face gluing": "Dropface Gluing",
      "dropface": "Dropface Gluing",
      "dropface glue": "Dropface Gluing",
      "dfs gluing": "Gluing DFS",
      "mitre": "Mitring",
      "mitring": "Mitring",
      "edger": "Edging",
      "wash chambering": "Wash and Chambering",
      "wash & chambering": "Wash and Chambering",
      "wash grind": "Wash and Grind",
      "wash & grind": "Wash and Grind",
      "gang saw 1": "Gangsaw 1",
      "gang saw 2": "Gangsaw 2",
      "skimmer": "Skimmer Lids",
      "skimmer lid": "Skimmer Lids",
    };

    if (aliases[lower]) return aliases[lower];

    const exact = MACHINES.find((machine) => machine.toLowerCase() === raw.toLowerCase());
    return exact || raw;
  }

  function updateScheduleStatus(filteredCount = null) {
    if (!els.scheduleStatus) return;
    const count = filteredCount === null ? state.scheduleJobs.length : filteredCount;
    els.scheduleStatus.textContent = state.scheduleJobs.length ? `${count} jobs shown` : "No schedule loaded";
  }


  function exportCsv() {
    const rows = filteredEntriesForExport().map((entry) => [
      entry.jobNumber,
      entry.machine,
      entry.process,
      entry.status,
      entry.quantity,
      entry.finalQuantity,
      entry.taskComment,
      entry.breakdown,
      entry.corner,
      entry.tileSide,
      entry.startTime,
      entry.endTime,
      formatMs(liveMs(entry)),
      formatMs(liveMs(entry, "gluing")),
      formatMs(liveMs(entry, "taping")),
    ]);
    const header = [
      "Job Number",
      "Machine",
      "Process",
      "Status",
      "Base Quantity",
      "Final Quantity",
      "Task / Comment",
      "Breakdown",
      "Corner",
      "Tile Side",
      "Start",
      "End",
      "Total Time",
      "Gluing Time",
      "Taping Time",
    ];
    downloadText(`timing-sheet-${dateStamp()}.csv`, [header, ...rows].map((row) => row.map(csvCell).join(",")).join("\r\n"), "text/csv;charset=utf-8;");
  }

  function exportJson() {
    downloadText(`timing-sheet-${dateStamp()}.json`, JSON.stringify(filteredEntriesForExport(), null, 2), "application/json;charset=utf-8;");
  }

  function filteredEntriesForExport() {
    const needle = els.searchInput.value.trim().toLowerCase();
    return state.entries.filter((entry) => matchesSearch(entry, needle));
  }

  function downloadText(filename, text, type) {
    const blob = new Blob(["\uFEFF" + text], { type });
    const url = URL.createObjectURL(blob);
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.textContent = `Download ${filename}`;
    document.body.appendChild(link);
    link.click();
    link.remove();
    showDownloadLink(filename, url);
  }

  function showDownloadLink(filename, url) {
    const link = document.createElement("a");
    link.href = url;
    link.download = filename;
    link.textContent = filename;
    els.downloadLinks.prepend(link);
    els.downloadPanel.classList.remove("hidden");

    while (els.downloadLinks.children.length > 4) {
      const oldLink = els.downloadLinks.lastElementChild;
      URL.revokeObjectURL(oldLink.href);
      oldLink.remove();
    }
  }

  function csvCell(value) {
    const text = String(value ?? "");
    return /[",\r\n]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
  }

  function formatMs(ms) {
    const totalSeconds = Math.max(0, Math.floor(number(ms) / 1000));
    const hours = Math.floor(totalSeconds / 3600);
    const minutes = Math.floor((totalSeconds % 3600) / 60);
    const seconds = totalSeconds % 60;
    return [hours, minutes, seconds].map((value) => String(value).padStart(2, "0")).join(":");
  }

  function currentTimeStamp() {
    const now = new Date();
    return `${dateStamp()} ${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  }

  function dateStamp() {
    const now = new Date();
    return `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  }

  function makeId() {
    return window.crypto && crypto.randomUUID ? crypto.randomUUID() : `job-${Date.now()}-${Math.random().toString(16).slice(2)}`;
  }

  function title(value) {
    return value.charAt(0).toUpperCase() + value.slice(1);
  }

  function number(value) {
    const parsed = Number(value);
    return Number.isFinite(parsed) ? parsed : 0;
  }

  function string(value) {
    return value === null || value === undefined ? "" : String(value).trim();
  }

  function escapeHtml(value) {
    return String(value ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;")
      .replace(/'/g, "&#039;");
  }
})();
