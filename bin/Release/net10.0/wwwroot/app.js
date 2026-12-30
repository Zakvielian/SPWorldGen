(() => {
  "use strict";

  const $ = (id) => document.getElementById(id);

  // ---- App State ----
  const app = {
    meta: null,
    config: null,
    biomes: [],
    customBiomeSlots: [],
    tileColors: {},
    defaultTileColors: {},
    roadTypes: [],
    roadColorHex: "#74563a",
    bridgeOverrides: [],
    poiPresets: [],
    backups: [],
    seed: 1337,
    dirty: false,

    selectedBiomeIdx: 0,
    tool: "inspect", // "inspect" | "box" | "anchor" | "brush" | "curve" | "ruler"
    ruler: {
      mode: "segment", // "segment" | "polyline"
      points: [],
      locked: false,
      speed: Number(localStorage.getItem("spwg_ruler_speed")) || 3.7
    },
    curve: {
      layer: "river", // "river" | "road"
      p0: null,
      p1: null,
      p2: null,
      p3: null,
      widthStart: 8,   // tiles
      widthEnd: 12,    // tiles
      waveAmp: 18,     // tiles
      waveFreq: 2.5,
      wavePhase: 0,
      dragHandle: null // "p0" | "p1" | "p2" | "p3" | null
    },
    brush: {
      layer: "continent", // "continent" | "height" | "biome" | "river" | "road"
      mode: "land", // "land" | "ocean" | "raise" | "lower" | "flatten" | "biome" | "paint" | "erase" | "smooth"
      size: 26, // px in map space (512)
      strength: 0.35,
      smoothRadius: 2,
      flatLevel: 0.65,
      biomeHex: "#366c38",
      roadTypeId: "dirt",
      roadColorHex: "#8c6239",
      overlayOpacity: 0.38
    },
    mapsMeta: null,
    mapCanvases: {
      continent: document.createElement("canvas"),
      height: document.createElement("canvas"),
      biome: document.createElement("canvas"),
      river: document.createElement("canvas"),
      road: document.createElement("canvas")
    },
    ambientCanvases: {}, // id -> HTMLCanvasElement
    ambientTintCache: {}, // id -> { canvas, colorHex, dirty }
    mapActive: { continent: false, height: false, biome: false, river: false, road: false },
    mapUndo: { continent: [], height: [], biome: [], river: [], road: [] },
    activeSpawnCurveId: null,
    selectedCurveNodeIdx: -1,
    curveDrag: null, // { mode: "node"|"in"|"out", curveId, nodeIdx, startWorld, orig, beforeSnap, moved }
    curveHoverInsert: null, // { curveId, segIdx, t, wx, wy, sx, sy }
    painting: false,
    lastPaintPx: null,
    anchorDraft: {
      groupId: "MainRiver",
      role: "Start",
      order: 0,
      width: 8,
      captureRadius: 48,
      warpAmplitude: 10
    },
    zoneDraft: {
      shape: "Rect", // "Rect" | "Ellipse"
      name: "",
      registerHub: true
    },
    bridgeDraft: {
      name: "",
      kind: "Auto" // "Auto" | "Wood" | "Stone"
    },
    roadTargetDraft: {
      name: ""
    },
    coverageDraft: {
      name: "",
      prototypeId: "MedievalAmbientMusicForest",
      radius: 16,
      overlapFactor: 0.92,
      shape: "Rect",
      avoidWater: false
    },
    captureSize: 512,
    selectedItem: null, // { kind: "static" | "exclusion" | "coverage" | "roadTarget" | "bridgePoint" | "riverAnchor", index: number }
    linkSourceKey: null, // active road-link mode source node key
    editDrag: null, // { mode: "moveZone" | "resizeZone" | "movePoint", kind, index, handle, startWorld, orig, beforeSnap, moved }
    paintBeforeSnap: null, // ImageData captured before a brush stroke starts
    openSections: new Set(), // remembers which sidebar settings sections user expanded (empty = ALL collapsed by default!)
    history: {
      entries: [], // { id, ts, timeMs, kind: "state"|"map", label, coalesceKey, before, after, layer, beforeImg, afterImg }
      index: -1,
      max: 60,
      restoring: false,
      lastStateSnap: null,
      seq: 1
    },
    staticBoxes: [], // temporary legacy list (kept empty; drawn zones save directly into config.staticZones)
    riverAnchors: [], // { groupId, role, order, x, y, width, captureRadius, warpAmplitude }

    // Camera (world tiles visible)
    cam: { x: 0, y: 0, halfW: 900, halfH: 900 },

    // Latest server frame
    frameCanvas: document.createElement("canvas"),
    frameBounds: null, // { minX, maxX, minY, maxY }
    frameStats: null,
    overlays: null,
    overlayGenVersion: "",
    features: [],
    lastFeatureToken: "",
    inspectData: null,

    // Pointer state
    dragging: false,
    dragMoved: false,
    dragStartPx: null,
    dragStartCam: null,
    dragBoxWorldStart: null,
    dragBoxWorldCurr: null,
    hoverWorld: null,

    // Timers / request guards
    renderTimer: null,
    renderAbort: null,
    renderSeq: 0,
    isRendering: false,
    needsRerender: false
  };

  const BIOME_COLORS = {
    DeepOcean: "#0b121d",
    Beach: "#e0ca8e",
    RockyBeach: "#7c7a7e",
    River: "#3a98c0",
    Swamp: "#42583e",
    Plains: "#6c9c4e",
    Forest: "#366c38",
    Taiga: "#9a7638",
    Hills: "#7e6848",
    Mountain: "#86888e",
    Snow: "#e0ecf6",
    Tundra: "#9cb6ae",
    Savanna: "#b6a64e",
    Desert: "#dabc76",
    Badlands: "#b07248"
  };

  const BIOME_LABELS = {
    DeepOcean: "Океан",
    Beach: "Пляж",
    RockyBeach: "Скальн. пляж",
    River: "Вода (река/озеро)",
    Swamp: "Болото",
    Plains: "Равнины",
    Forest: "Лес",
    Taiga: "Тайга",
    Hills: "Холмы",
    Mountain: "Горы",
    Snow: "Снег",
    Tundra: "Тундра",
    Savanna: "Саванна",
    Desert: "Пустыня",
    Badlands: "Пустоши"
  };

  const TEMP_LABELS = {
    VeryCold: "Очень холодно",
    Cold: "Холодно",
    Normal: "Нормально",
    Warm: "Тепло",
    VeryWarm: "Очень тепло"
  };

  const ROLE_LABELS = {
    Start: "Исток (Start)",
    Waypoint: "Точка (Waypoint)",
    End: "Устье (End)"
  };

  // ---- Utils ----
  function esc(s) {
    return String(s ?? "")
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }

  function showToast(msg, kind = "ok", ms = 3800) {
    const el = $("toast");
    el.textContent = msg;
    el.className = "toast" + (kind === "error" ? " error" : kind === "warn" ? " warn" : "");
    clearTimeout(el._timer);
    el._timer = setTimeout(() => el.classList.add("hidden"), ms);
  }

  function snapshotEditorState() {
    if (!app.config) return null;
    return JSON.stringify({
      config: app.config,
      biomes: app.biomes,
      customBiomeSlots: app.customBiomeSlots,
      tileColors: app.tileColors,
      roadTypes: app.roadTypes,
      roadColorHex: app.roadColorHex,
      bridgeOverrides: app.bridgeOverrides,
      poiPresets: app.poiPresets,
      seed: app.seed
    });
  }

  function formatHistTime(d) {
    return `${String(d.getHours()).padStart(2, "0")}:${String(d.getMinutes()).padStart(2, "0")}:${String(d.getSeconds()).padStart(2, "0")}`;
  }

  function pushHistoryEntry(entry) {
    const h = app.history;
    if (h.restoring) return;
    if (h.index < h.entries.length - 1)
      h.entries.length = h.index + 1;
    h.entries.push(entry);
    if (h.entries.length > h.max)
      h.entries.shift();
    h.index = h.entries.length - 1;
    updateHistoryUi();
  }

  function recordStateChange(label = "Изменение настроек", coalesceKey = null, explicitBefore = null) {
    const h = app.history;
    if (h.restoring || !app.config) return;
    const after = snapshotEditorState();
    const before = explicitBefore ?? h.lastStateSnap;
    if (!before || !after || before === after) {
      if (after) h.lastStateSnap = after;
      return;
    }
    const now = Date.now();
    const top = h.index >= 0 ? h.entries[h.index] : null;
    if (coalesceKey && top && top.kind === "state" && top.coalesceKey === coalesceKey && now - top.timeMs < 800 && h.index === h.entries.length - 1) {
      top.after = after;
      top.timeMs = now;
      top.label = label;
      h.lastStateSnap = after;
      updateHistoryUi();
      return;
    }
    pushHistoryEntry({
      id: h.seq++,
      ts: formatHistTime(new Date(now)),
      timeMs: now,
      kind: "state",
      label,
      coalesceKey,
      before,
      after
    });
    h.lastStateSnap = after;
  }

  function cloneImageData(img) {
    if (!img) return null;
    return new ImageData(new Uint8ClampedArray(img.data), img.width, img.height);
  }

  function captureLayerImageData(layer) {
    const mc = getMapCanvas(layer);
    if (!isMapActive(layer) || !mc || mc.width === 0) return null;
    return cloneImageData(mc.getContext("2d").getImageData(0, 0, mc.width, mc.height));
  }

  function recordMapChange(layer, label, beforeImg, afterImg) {
    const h = app.history;
    if (h.restoring) return;
    pushHistoryEntry({
      id: h.seq++,
      ts: formatHistTime(new Date()),
      timeMs: Date.now(),
      kind: "map",
      layer,
      label,
      beforeImg: cloneImageData(beforeImg),
      afterImg: cloneImageData(afterImg)
    });
  }

  function applyStateSnapshot(snapJson) {
    const parsed = JSON.parse(snapJson);
    app.config = parsed.config;
    app.config.staticZones = app.config.staticZones || [];
    app.config.riverExclusionZones = app.config.riverExclusionZones || [];
    app.config.coverageZones = app.config.coverageZones || [];
    app.config.ambientLayers = app.config.ambientLayers || [];
    app.config.spawnCurves = app.config.spawnCurves || [];
    app.config.roadTargetPoints = app.config.roadTargetPoints || [];
    app.config.roadLinks = app.config.roadLinks || [];
    app.config.blockedRoadLinks = app.config.blockedRoadLinks || [];
    app.config.bridgePoints = app.config.bridgePoints || [];
    app.biomes = parsed.biomes || [];
    app.customBiomeSlots = parsed.customBiomeSlots || [];
    app.tileColors = parsed.tileColors || {};
    app.roadTypes = parsed.roadTypes || [];
    app.roadColorHex = parsed.roadColorHex || "#74563a";
    app.bridgeOverrides = parsed.bridgeOverrides || [];
    app.poiPresets = parsed.poiPresets || [];
    if (typeof parsed.seed === "number") {
      app.seed = parsed.seed;
      if ($("topSeedInput")) $("topSeedInput").value = app.seed;
    }
    app.selectedBiomeIdx = Math.min(app.selectedBiomeIdx, Math.max(0, app.biomes.length - 1));
    app.history.lastStateSnap = snapJson;
    app.dirty = true;
    $("dirtyBadge").classList.toggle("hidden", false);
    renderAllTabs();
    updateLegend();
    scheduleRender(15);
  }

  async function applyMapSnapshot(layer, imgData) {
    if (!imgData) {
      await apiPost("/api/maps/clear", { layer });
      setMapActive(layer, false);
      setMapUndo(layer, []);
      if (isAmbientLayer(layer)) invalidateAmbientTint(ambientIdOf(layer));
    } else {
      const mc = getMapCanvas(layer);
      mc.width = imgData.width;
      mc.height = imgData.height;
      mc.getContext("2d").putImageData(cloneImageData(imgData), 0, 0);
      setMapActive(layer, true);
      if (isAmbientLayer(layer)) invalidateAmbientTint(ambientIdOf(layer));
      await commitMapCanvas(layer, true);
    }
    app.dirty = true;
    $("dirtyBadge").classList.toggle("hidden", false);
    renderMapsTab();
    scheduleRender(15);
  }

  async function undoHistory() {
    const h = app.history;
    if (h.index < 0 || h.restoring) {
      showToast("Буфер Undo пуст.", "warn", 1400);
      return;
    }
    const entry = h.entries[h.index];
    h.restoring = true;
    try {
      h.index--;
      if (entry.kind === "state") applyStateSnapshot(entry.before);
      else if (entry.kind === "map") await applyMapSnapshot(entry.layer, entry.beforeImg);
      showToast(`Отменено: ${entry.label}`, "ok", 1700);
    } finally {
      h.restoring = false;
      updateHistoryUi();
    }
  }

  async function redoHistory() {
    const h = app.history;
    if (h.index >= h.entries.length - 1 || h.restoring) {
      showToast("Нет действий для Redo.", "warn", 1400);
      return;
    }
    const entry = h.entries[h.index + 1];
    h.restoring = true;
    try {
      h.index++;
      if (entry.kind === "state") applyStateSnapshot(entry.after);
      else if (entry.kind === "map") await applyMapSnapshot(entry.layer, entry.afterImg);
      showToast(`Повторено: ${entry.label}`, "ok", 1700);
    } finally {
      h.restoring = false;
      updateHistoryUi();
    }
  }

  async function jumpHistory(targetIndex) {
    const h = app.history;
    if (h.restoring) return;
    while (h.index > targetIndex) await undoHistory();
    while (h.index < targetIndex) await redoHistory();
  }

  function updateHistoryUi() {
    const h = app.history;
    const canUndo = h.index >= 0;
    const canRedo = h.index < h.entries.length - 1;
    if ($("btnUndo")) $("btnUndo").disabled = !canUndo;
    if ($("btnRedo")) $("btnRedo").disabled = !canRedo;
    if ($("btnHistUndo")) $("btnHistUndo").disabled = !canUndo;
    if ($("btnHistRedo")) $("btnHistRedo").disabled = !canRedo;
    if ($("histCount")) $("histCount").textContent = String(h.entries.length);

    const body = $("historyBody");
    if (!body) return;
    if (h.entries.length === 0) {
      body.innerHTML = `<p class="hint" style="padding:6px">Изменений пока нет. Любая правка попадёт сюда (Undo: <code>Ctrl+Z</code>, Redo: <code>Ctrl+Y</code>).</p>`;
      return;
    }
    let html = `<button class="history-item ${h.index === -1 ? "current" : ""}" data-hjump="-1"><span class="history-ts">—</span><span>Исходное состояние</span></button>`;
    for (let i = 0; i < h.entries.length; i++) {
      const e = h.entries[i];
      const cls = i === h.index ? "current" : i > h.index ? "future" : "";
      const icon = e.kind === "map" ? "🖌" : "⚙";
      html += `<button class="history-item ${cls}" data-hjump="${i}"><span class="history-ts">${e.ts}</span><span>${icon} ${esc(e.label)}</span></button>`;
    }
    body.innerHTML = html;
    body.querySelectorAll("[data-hjump]").forEach((btn) => {
      btn.onclick = () => jumpHistory(Number(btn.dataset.hjump));
    });
  }

  function setDirty(flag, label = null, coalesceKey = null) {
    app.dirty = flag;
    $("dirtyBadge").classList.toggle("hidden", !flag);
    if (flag && !app.history.restoring) {
      recordStateChange(label || "Правка параметров", coalesceKey || (label ? null : "auto"));
    }
  }

  function applyCollapsibleSections(host, tabKey) {
    if (!host) return;
    const sections = host.querySelectorAll(":scope > .section");
    sections.forEach((sec, idx) => {
      if (sec.dataset.collapserInit) return;
      const titleEl = sec.querySelector(":scope > .section-title");
      if (!titleEl) return;
      sec.dataset.collapserInit = "1";

      const forceOpen = sec.dataset.autoOpen === "1";
      const rawName = (titleEl.textContent || `sec_${idx}`).trim().slice(0, 42);
      const key = `${tabKey}::${rawName.replace(/\(\d+\)/g, "(#)")}`;
      const isOpen = forceOpen || app.openSections.has(key);

      // Wrap everything except .section-title into .section-body so collapsed view shows ONLY the title + button!
      const body = document.createElement("div");
      body.className = "section-body";
      const children = [...sec.childNodes];
      for (const ch of children) {
        if (ch !== titleEl) body.appendChild(ch);
      }
      sec.appendChild(body);

      titleEl.classList.add("collapsible");
      const toggleBtn = document.createElement("button");
      toggleBtn.type = "button";
      toggleBtn.className = "sec-toggle-btn";
      const syncVis = (open) => {
        sec.classList.toggle("collapsed", !open);
        toggleBtn.textContent = open ? "▾ Скрыть" : "▸ Раскрыть";
      };
      syncVis(isOpen);

      const toggle = () => {
        if (sec.classList.contains("collapsed")) {
          app.openSections.add(key);
          syncVis(true);
        } else {
          app.openSections.delete(key);
          syncVis(false);
        }
      };

      toggleBtn.onclick = (e) => { e.stopPropagation(); toggle(); };
      titleEl.appendChild(toggleBtn);
      titleEl.addEventListener("click", (e) => {
        if (e.target.closest("button,input,select,label,a")) return;
        toggle();
      });
    });
  }

  function getCanvasSize() {
    const wrap = $("canvasWrap");
    return {
      w: Math.max(200, wrap.clientWidth),
      h: Math.max(200, wrap.clientHeight)
    };
  }

  function worldToScreen(wx, wy) {
    const { w, h } = getCanvasSize();
    const minX = app.cam.x - app.cam.halfW;
    const maxY = app.cam.y + app.cam.halfH;
    return {
      x: ((wx - minX) / (app.cam.halfW * 2)) * w,
      y: ((maxY - wy) / (app.cam.halfH * 2)) * h
    };
  }

  function screenToWorld(sx, sy) {
    const { w, h } = getCanvasSize();
    const minX = app.cam.x - app.cam.halfW;
    const maxY = app.cam.y + app.cam.halfH;
    return {
      x: minX + (sx / w) * (app.cam.halfW * 2),
      y: maxY - (sy / h) * (app.cam.halfH * 2)
    };
  }

  function syncCameraAspect() {
    const { w, h } = getCanvasSize();
    const aspect = w / h;
    app.cam.halfW = app.cam.halfH * aspect;
  }

  function fitContinent() {
    const r = Math.max(64, Number(app.config?.islandRadius) || 768);
    app.cam.x = 0;
    app.cam.y = 0;
    app.cam.halfH = r * 1.12;
    syncCameraAspect();
    scheduleRender(10);
  }

  function zoomCenter1to1() {
    const { w, h } = getCanvasSize();
    // ~160 tiles tall so beach/river details and objects are crisp immediately.
    const halfH = Math.min(110, Math.max(48, h * 0.14));
    app.cam.halfH = halfH;
    app.cam.halfW = halfH * (w / h);
    scheduleRender(10);
  }

  function biomeDisplayName(b) {
    if (!b) return "—";
    if (b.displayName && b.displayName.trim()) return b.displayName.trim();
    const stripped = (b.id || "").replace(/^Biome/, "");
    return BIOME_LABELS[stripped] || b.id || "—";
  }

  function guessBiomeColor(b) {
    if (!b) return "#666666";
    if (b.colorHex && /^#[0-9a-fA-F]{3,6}$/.test(b.colorHex.trim())) return b.colorHex.trim();
    const id = b.id || "";
    const stripped = id.replace(/^Biome/, "");
    if (BIOME_COLORS[stripped]) return BIOME_COLORS[stripped];
    if (b.isWater) return "#2f89b6";
    return "#6c8c62";
  }

  function findBiomeByEnum(enumName) {
    const id = app.config?.biomes?.[enumName];
    if (!id) return null;
    return app.biomes.find((x) => x.id === id) || null;
  }

  function biomeColorByEnum(enumName) {
    const b = findBiomeByEnum(enumName);
    if (b) return guessBiomeColor(b);
    return BIOME_COLORS[enumName] || "#666666";
  }

  function biomeNameByEnum(enumName) {
    const b = findBiomeByEnum(enumName);
    if (b && b.displayName && b.displayName.trim()) return b.displayName.trim();
    return BIOME_LABELS[enumName] || enumName;
  }

  function tilePreviewColor(tileId) {
    if (!tileId) return "#9c9c9c";
    if (app.tileColors && app.tileColors[tileId]) return app.tileColors[tileId];
    if (app.defaultTileColors && app.defaultTileColors[tileId]) return app.defaultTileColors[tileId];
    return "#9c9c9c";
  }

  function getAllBiomeSlotIds() {
    const base = app.meta?.enumBiomes || [];
    const custom = (app.customBiomeSlots || []).map((s) => s.id).filter(Boolean);
    return [...base, ...custom];
  }

  function findCustomSlot(slotId) {
    return (app.customBiomeSlots || []).find((s) => s.id === slotId) || null;
  }

  function getSlotLabel(slotId) {
    const cs = findCustomSlot(slotId);
    if (cs) return cs.label || cs.id;
    return BIOME_LABELS[slotId] || slotId;
  }

  function getSlotDefaultColor(slotId) {
    const cs = findCustomSlot(slotId);
    if (cs && cs.hex) return cs.hex;
    return BIOME_COLORS[slotId] || "#666666";
  }

  function formatWalkTime(tiles) {
    const spd = Math.max(0.1, Number(app.ruler?.speed) || 3.7);
    const sec = Math.max(0, Math.round(tiles / spd));
    if (sec < 60) return `${sec} с`;
    const m = Math.floor(sec / 60);
    const s = sec % 60;
    return `${m} мин ${s} с`;
  }

  // ---- API ----
  async function apiGet(url) {
    const res = await fetch(url);
    const data = await res.json();
    if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  async function apiPost(url, body) {
    const res = await fetch(url, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(body)
    });
    const data = await res.json();
    if (!res.ok || data.ok === false) throw new Error(data.error || `HTTP ${res.status}`);
    return data;
  }

  async function loadInitialState(reload = false) {
    try {
      const data = reload
        ? await apiPost("/api/reload", {})
        : await apiGet("/api/state");

      app.meta = data.state;
      app.config = data.state.config;
      app.config.staticZones = app.config.staticZones || [];
      app.config.riverExclusionZones = app.config.riverExclusionZones || [];
      app.config.coverageZones = app.config.coverageZones || [];
      app.config.ambientLayers = app.config.ambientLayers || [];
      app.config.spawnCurves = app.config.spawnCurves || [];
      app.config.roadTargetPoints = app.config.roadTargetPoints || [];
      app.config.roadLinks = app.config.roadLinks || [];
      app.config.blockedRoadLinks = app.config.blockedRoadLinks || [];
      app.config.bridgePoints = app.config.bridgePoints || [];
      ensureAllNodeIds();
      applyZoneRotationsMap(data.state.zoneRotations || {});
      app.roadTypes = data.state.roadTypes || [];
      app.roadColorHex = data.state.roadColorHex || "#74563a";
      if (app.roadTypes.length > 0 && !app.roadTypes.some((rt) => rt.id === app.brush.roadTypeId)) {
        app.brush.roadTypeId = app.roadTypes[0].id;
        app.brush.roadColorHex = app.roadTypes[0].colorHex || "#8c6239";
      }
      app.bridgeOverrides = data.state.bridgeOverrides || [];
      if (app.config.bridgesOnlyOnRoadsOrMarkers === undefined)
        app.config.bridgesOnlyOnRoadsOrMarkers = true;
      app.selectedItem = null;
      app.linkSourceKey = null;
      app.editDrag = null;
      app.biomes = data.state.biomes || [];
      app.customBiomeSlots = data.state.customBiomeSlots || [];
      app.tileColors = data.state.tileColors || {};
      app.defaultTileColors = data.state.defaultTileColors || {};
      app.poiPresets = data.state.poiPresets || [];
      app.backups = data.backups || [];
      app.mapsMeta = data.maps || null;
      if (!reload) app.seed = data.state.defaultSeed || 1337;
      if ($("topSeedInput")) $("topSeedInput").value = app.seed;
      app.selectedBiomeIdx = Math.min(app.selectedBiomeIdx, Math.max(0, app.biomes.length - 1));
      app.overlayGenVersion = "";
      app.overlays = null;
      app.features = [];
      app.lastFeatureToken = "";
      await syncAllMapCanvasesFromServer(data.maps);
      app.history.entries = [];
      app.history.index = -1;
      app.history.lastStateSnap = snapshotEditorState();
      setDirty(false);
      updateHistoryUi();
      renderAllTabs();
      updateLegend();
      if (!reload) fitContinent();
      else scheduleRender(10);
      if (reload) showToast("YAML и карты перечитаны с диска.", "ok");
    } catch (err) {
      showToast("Ошибка загрузки YAML: " + err.message, "error", 6000);
    }
  }

  async function saveToRepo() {
    if (!app.config) return;
    try {
      const res = await apiPost("/api/save", {
        config: app.config,
        biomes: app.biomes,
        customBiomeSlots: app.customBiomeSlots,
        tileColors: app.tileColors,
        roadTypes: app.roadTypes,
        roadColorHex: app.roadColorHex,
        bridgeOverrides: app.bridgeOverrides,
        zoneRotations: buildZoneRotationsMap(),
        poiPresets: app.poiPresets,
        saveConfig: true,
        saveBiomes: true,
        savePois: true
      });
      app.backups = res.backups || app.backups;
      if (res.config) app.config = res.config;
      if (res.maps) app.mapsMeta = res.maps;
      setDirty(false);
      renderMapsTab();
      showToast(res.result.message, "ok", 5500);
    } catch (err) {
      showToast("Ошибка сохранения: " + err.message, "error", 6000);
    }
  }

  // ---- Render Pipeline ----
  function scheduleRender(delayMs = 95) {
    clearTimeout(app.renderTimer);
    drawViewport(); // immediate pan/zoom preview using previous raster + live vector overlays
    app.renderTimer = setTimeout(() => requestRender(), delayMs);
  }

  async function requestRender() {
    if (!app.config) return;
    if (app.isRendering) {
      app.needsRerender = true;
      return;
    }

    const seq = ++app.renderSeq;
    app.isRendering = true;
    app.needsRerender = false;

    const { w, h } = getCanvasSize();
    const spanX = app.cam.halfW * 2;
    const spanY = app.cam.halfH * 2;
    const isLikelyExact = spanX <= ($("forceExact").checked ? 768 : 420) && spanY <= ($("forceExact").checked ? 768 : 420);
    // Keep overview responsive while zoomed-out; exact mode renders crisp 1:1 tiles.
    const maxDim = isLikelyExact ? 680 : 420;
    const scale = Math.min(1, maxDim / Math.max(w, h));
    const reqW = Math.max(96, Math.round(w * scale));
    const reqH = Math.max(96, Math.round(h * scale));

    const bounds = {
      minX: app.cam.x - app.cam.halfW,
      maxX: app.cam.x + app.cam.halfW,
      minY: app.cam.y - app.cam.halfH,
      maxY: app.cam.y + app.cam.halfH
    };

    const payload = {
      config: app.config,
      biomes: app.biomes,
      customBiomeSlots: app.customBiomeSlots,
      tileColors: app.tileColors,
      roadTypes: app.roadTypes,
      roadColorHex: app.roadColorHex,
      bridgeOverrides: app.bridgeOverrides,
      zoneRotations: buildZoneRotationsMap(),
      seed: app.seed,
      viewMode: $("viewMode").value,
      minX: bounds.minX,
      maxX: bounds.maxX,
      minY: bounds.minY,
      maxY: bounds.maxY,
      width: reqW,
      height: reqH,
      forceExact: $("forceExact").checked,
      staticBoxes: app.staticBoxes,
      riverAnchors: app.riverAnchors,
      poiPresets: app.poiPresets
    };

    try {
      const res = await fetch("/api/render", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify(payload)
      });

      if (!res.ok) {
        const err = await res.json().catch(() => ({ error: `HTTP ${res.status}` }));
        throw new Error(err.error || `HTTP ${res.status}`);
      }

      const statsB64 = res.headers.get("X-SPWG-Stats") || "";
      const binStr = atob(statsB64);
      const utf8Bytes = Uint8Array.from(binStr, (c) => c.charCodeAt(0));
      const stats = JSON.parse(new TextDecoder("utf-8").decode(utf8Bytes));
      const buf = new Uint8Array(await res.arrayBuffer());

      if (seq !== app.renderSeq) return;

      if (app.frameCanvas.width !== reqW || app.frameCanvas.height !== reqH) {
        app.frameCanvas.width = reqW;
        app.frameCanvas.height = reqH;
      }
      const fctx = app.frameCanvas.getContext("2d");
      const img = new ImageData(new Uint8ClampedArray(buf.buffer, buf.byteOffset, buf.byteLength), reqW, reqH);
      fctx.putImageData(img, 0, 0);

      app.frameBounds = bounds;
      app.frameStats = stats;

      updateStatsPill(stats);

      // Fetch overlays only when generator version changes.
      if (stats.genVersion !== app.overlayGenVersion) {
        fetchOverlays(stats.genVersion);
      }

      // Fetch exact planned objects if zoomed into exact mode & layer is visible.
      if ($("ovFeatures").checked && stats.exactMode && stats.featureCount > 0 && stats.featureToken) {
        if (stats.featureToken !== app.lastFeatureToken) {
          fetchFeatures(stats.featureToken);
        }
      } else {
        app.features = [];
        app.lastFeatureToken = "";
      }

      drawViewport();
    } catch (err) {
      $("statsPill").textContent = "Ошибка: " + err.message;
    } finally {
      app.isRendering = false;
      if (app.needsRerender) {
        app.needsRerender = false;
        setTimeout(() => requestRender(), 10);
      }
    }
  }

  async function fetchOverlays(expectedVersion) {
    try {
      const data = await apiPost("/api/overlays", {
        config: app.config,
        biomes: app.biomes,
        customBiomeSlots: app.customBiomeSlots,
        roadTypes: app.roadTypes,
        roadColorHex: app.roadColorHex,
        bridgeOverrides: app.bridgeOverrides,
        zoneRotations: buildZoneRotationsMap(),
        seed: app.seed,
        knownGenVersion: app.overlayGenVersion,
        staticBoxes: app.staticBoxes,
        riverAnchors: app.riverAnchors,
        poiPresets: app.poiPresets
      });
      if (!data.unchanged) {
        app.overlays = data;
        app.overlayGenVersion = data.genVersion || expectedVersion;
        drawViewport();
      }
    } catch (err) {
      console.warn("Overlays error:", err);
    }
  }

  async function fetchFeatures(token) {
    try {
      const data = await apiGet(`/api/features?token=${encodeURIComponent(token)}`);
      app.features = data.features || [];
      app.lastFeatureToken = token;
      drawViewport();
    } catch (err) {
      console.warn("Features error:", err);
    }
  }

  function updateStatsPill(s) {
    const modeHtml = s.exactMode
      ? `<span class="badge-exact">● ТОЧНО 1:1</span>`
      : `<span class="badge-overview">◐ ОБЗОР (${s.spanTilesX}×${s.spanTilesY} т.)</span>`;
    const featTxt = s.exactMode && s.featureCount > 0
      ? ` | Объектов: ${s.featureCount}${s.featuresTruncated ? "+" : ""}`
      : "";
    $("statsPill").innerHTML =
      `${modeHtml} | Ген.: <b>${s.genMs}</b> мс | Рендер: <b>${s.renderMs}</b> мс | ` +
      `Реки: <b>${s.riverCount}</b>${s.capturedTributaries ? ` (+${s.capturedTributaries})` : ""} | ` +
      `Мосты: <b>${s.bridgeCount}</b>${featTxt}`;
  }

  // ---- Canvas Drawing ----
  function drawViewport() {
    const canvas = $("mapCanvas");
    const { w, h } = getCanvasSize();
    const dpr = Math.min(2, window.devicePixelRatio || 1);
    const cw = Math.round(w * dpr);
    const ch = Math.round(h * dpr);
    if (canvas.width !== cw || canvas.height !== ch) {
      canvas.width = cw;
      canvas.height = ch;
    }

    const ctx = canvas.getContext("2d");
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.fillStyle = "#080b10";
    ctx.fillRect(0, 0, w, h);

    // 1) Draw cached raster map aligned to world bounds.
    if (app.frameBounds && app.frameCanvas.width > 0) {
      const tl = worldToScreen(app.frameBounds.minX, app.frameBounds.maxY);
      const br = worldToScreen(app.frameBounds.maxX, app.frameBounds.minY);
      ctx.imageSmoothingEnabled = false;
      ctx.drawImage(app.frameCanvas, tl.x, tl.y, br.x - tl.x, br.y - tl.y);
    }

    const pxPerTile = w / (app.cam.halfW * 2);

    // 2) Chunk grid (16x16)
    if ($("ovChunks").checked) {
      const step = pxPerTile < 0.7 ? 128 : pxPerTile < 1.8 ? 64 : 16;
      const minX = app.cam.x - app.cam.halfW;
      const maxX = app.cam.x + app.cam.halfW;
      const minY = app.cam.y - app.cam.halfH;
      const maxY = app.cam.y + app.cam.halfH;

      const x0 = Math.floor(minX / step) * step;
      const y0 = Math.floor(minY / step) * step;

      ctx.strokeStyle = step === 16 ? "rgba(120, 220, 150, 0.22)" : "rgba(120, 220, 150, 0.16)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      for (let x = x0; x <= maxX; x += step) {
        const sx = Math.round(worldToScreen(x, 0).x) + 0.5;
        ctx.moveTo(sx, 0);
        ctx.lineTo(sx, h);
      }
      for (let y = y0; y <= maxY; y += step) {
        const sy = Math.round(worldToScreen(0, y).y) + 0.5;
        ctx.moveTo(0, sy);
        ctx.lineTo(w, sy);
      }
      ctx.stroke();

      // Origin axes
      const ox = Math.round(worldToScreen(0, 0).x) + 0.5;
      const oy = Math.round(worldToScreen(0, 0).y) + 0.5;
      ctx.strokeStyle = "rgba(255, 255, 255, 0.22)";
      ctx.beginPath();
      ctx.moveTo(ox, 0);
      ctx.lineTo(ox, h);
      ctx.moveTo(0, oy);
      ctx.lineTo(w, oy);
      ctx.stroke();
    }

    // 3) River vector overlay (crisp in overview mode, faint outline in exact mode)
    if ($("ovRivers").checked && app.overlays?.rivers) {
      const exact = !!app.frameStats?.exactMode;
      ctx.save();
      ctx.lineCap = "round";
      ctx.strokeStyle = exact ? "rgba(86, 204, 242, 0.24)" : "rgba(72, 188, 226, 0.72)";
      for (const r of app.overlays.rivers) {
        const a = worldToScreen(r[0], r[1]);
        const b = worldToScreen(r[2], r[3]);
        const widthPx = Math.max(exact ? 1 : 1.5, ((r[4] + r[5])) * pxPerTile);
        ctx.lineWidth = widthPx;
        ctx.beginPath();
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
        ctx.stroke();
      }
      ctx.restore();
    }

    // 4) Road vector overlay
    if ($("ovRoads").checked && app.overlays?.roads) {
      const exact = !!app.frameStats?.exactMode;
      ctx.save();
      ctx.strokeStyle = exact ? "rgba(220, 170, 100, 0.35)" : "rgba(228, 172, 92, 0.85)";
      ctx.lineWidth = exact ? 1.2 : Math.max(1.4, (app.config?.roadWidth || 3.2) * pxPerTile * 0.65);
      ctx.setLineDash(exact ? [5, 4] : []);
      ctx.beginPath();
      for (const r of app.overlays.roads) {
        const a = worldToScreen(r[0], r[1]);
        const b = worldToScreen(r[2], r[3]);
        ctx.moveTo(a.x, a.y);
        ctx.lineTo(b.x, b.y);
      }
      ctx.stroke();
      ctx.restore();
    }

    // 5) Bridges overlay (supports rotated & selectable auto-bridges!)
    if ($("ovBridges").checked && app.overlays?.bridges) {
      ctx.save();
      for (const br of app.overlays.bridges) {
        const isSel = isBridgeSelected(br);
        const cx = br.cx !== undefined ? br.cx : (br.minX + br.maxX + 1) * 0.5;
        const cy = br.cy !== undefined ? br.cy : (br.minY + br.maxY + 1) * 0.5;
        const sc = worldToScreen(cx, cy);
        const bw = Math.max(4, (br.maxX - br.minX + 1) * pxPerTile);
        const bh = Math.max(4, (br.maxY - br.minY + 1) * pxPerTile);
        const padPx = Math.max(bw, bh) + 20;
        if (sc.x + padPx < 0 || sc.x - padPx > w || sc.y + padPx < 0 || sc.y - padPx > h) continue;

        const isStone = br.kind === "Stone";
        const isCustom = !!br.overrideId;
        const rotRad = -((br.rotationDeg || 0) * Math.PI / 180);

        if (pxPerTile < 1.2) {
          ctx.beginPath();
          ctx.arc(sc.x, sc.y, isSel ? 6.5 : 4.2, 0, Math.PI * 2);
          ctx.fillStyle = isSel ? "#ffffff" : isStone ? "#dce3eb" : "#f0a64c";
          ctx.fill();
          ctx.strokeStyle = isSel ? "#56d4ff" : isCustom ? "#ffd25a" : "#0b1016";
          ctx.lineWidth = isSel ? 2.2 : 1;
          ctx.stroke();
        } else {
          ctx.save();
          ctx.translate(sc.x, sc.y);
          if (Math.abs(rotRad) > 0.001) ctx.rotate(rotRad);
          ctx.fillStyle = isSel
            ? "rgba(86, 212, 255, 0.34)"
            : isStone ? "rgba(210, 216, 224, 0.25)" : "rgba(218, 146, 74, 0.28)";
          ctx.strokeStyle = isSel ? "#ffffff" : isCustom ? "#56d4ff" : isStone ? "#dfe6ee" : "#f0a64c";
          ctx.lineWidth = isSel ? 2.8 : pxPerTile < 2 ? 1.8 : 1.4;
          if (isCustom && !isSel) ctx.setLineDash([4, 2]);
          ctx.fillRect(-bw * 0.5, -bh * 0.5, bw, bh);
          ctx.strokeRect(-bw * 0.5, -bh * 0.5, bw, bh);
          ctx.restore();
        }
      }
      ctx.restore();
    }

    // 6) Exact planned features / objects (trees, rocks, bushes, cacti, bridge railings)
    if ($("ovFeatures").checked && app.features.length > 0 && pxPerTile >= 1.5) {
      ctx.save();
      const rBase = Math.max(1.6, Math.min(8, pxPerTile * 0.38));
      for (const f of app.features) {
        const p = worldToScreen(f.x + 0.5, f.y + 0.5);
        if (p.x < -10 || p.x > w + 10 || p.y < -10 || p.y > h + 10) continue;

        switch (f.kind) {
          case "tree":
            ctx.fillStyle = "#1f6e33";
            ctx.strokeStyle = "#8fe69a";
            ctx.lineWidth = 0.8;
            ctx.beginPath();
            ctx.arc(p.x, p.y, rBase * 1.15, 0, Math.PI * 2);
            ctx.fill();
            if (pxPerTile >= 5) ctx.stroke();
            break;
          case "rock":
            ctx.fillStyle = "#8f949c";
            ctx.fillRect(p.x - rBase * 0.8, p.y - rBase * 0.8, rBase * 1.6, rBase * 1.6);
            break;
          case "bush":
            ctx.fillStyle = "#89bd55";
            ctx.beginPath();
            ctx.arc(p.x, p.y, rBase * 0.65, 0, Math.PI * 2);
            ctx.fill();
            break;
          case "cactus":
            ctx.fillStyle = "#3ba86b";
            ctx.beginPath();
            ctx.arc(p.x, p.y, rBase * 0.85, 0, Math.PI * 2);
            ctx.fill();
            break;
          case "railing":
            ctx.fillStyle = "#ffd38a";
            ctx.fillRect(p.x - rBase * 0.6, p.y - rBase * 0.6, rBase * 1.2, rBase * 1.2);
            break;
          case "waterfake":
            // hide helper underlay unless zoomed very close
            if (pxPerTile >= 12) {
              ctx.strokeStyle = "rgba(86, 204, 242, 0.5)";
              ctx.strokeRect(p.x - pxPerTile * 0.4, p.y - pxPerTile * 0.4, pxPerTile * 0.8, pxPerTile * 0.8);
            }
            break;
          default:
            ctx.fillStyle = "#e87ae8";
            ctx.fillRect(p.x - rBase * 0.6, p.y - rBase * 0.6, rBase * 1.2, rBase * 1.2);
            break;
        }
      }
      ctx.restore();
    }

    // 7) Object & Zone Overlays (unified under "👁 Слои ▾" popover)
    const showStatics = !!$("ovStatics")?.checked;
    const showExclManual = !!$("ovExcl")?.checked;
    const showExclAuto = !!$("ovExcl")?.checked;
    const showRoadTargets = !!$("ovRoadTargets")?.checked;
    const showRoadLinks = !!$("ovRoadLinks")?.checked;
    const showBridgePoints = !!$("ovBridgePoints")?.checked;
    const showRiverAnchors = false;
    const showCoverage = false;
    const showAmbientMasks = !!$("ovAmbientMasks")?.checked;
    const showAmbientCircles = !!$("ovAmbientCircles")?.checked;
    const showSpawnCurves = !!$("ovSpawnCurves")?.checked;
    const showLocationLines = !!$("ovLocationLines")?.checked;
    const showZoneLabels = !!$("ovZoneLabels")?.checked;

    {
      ctx.save();
      const drawZoneShape = (minX, minY, maxX, maxY, isEllipse, rotDeg = 0) => {
        const p1 = worldToScreen(minX, maxY);
        const p2 = worldToScreen(maxX, minY);
        const w = p2.x - p1.x;
        const h = p2.y - p1.y;
        const cx = p1.x + w * 0.5;
        const cy = p1.y + h * 0.5;
        const rad = -((rotDeg || 0) * Math.PI / 180);
        ctx.save();
        ctx.translate(cx, cy);
        if (Math.abs(rad) > 0.001) ctx.rotate(rad);
        ctx.beginPath();
        if (isEllipse) {
          ctx.ellipse(0, 0, Math.max(1, Math.abs(w) * 0.5), Math.max(1, Math.abs(h) * 0.5), 0, 0, Math.PI * 2);
        } else {
          ctx.rect(-w * 0.5, -h * 0.5, w, h);
        }
        ctx.restore();
        return { cx, cy, w: Math.abs(w), h: Math.abs(h) };
      };
      const drawZoneLabel = (text, cx, cy, w, h, color) => {
        if (!showZoneLabels || !text || w < 22 || h < 14) return;
        ctx.save();
        ctx.font = "bold 11px ui-sans-serif, system-ui, sans-serif";
        const tw = ctx.measureText(text).width;
        const padX = 5;
        const boxW = tw + padX * 2;
        const boxH = 16;
        ctx.fillStyle = "rgba(8, 12, 18, 0.78)";
        ctx.fillRect(cx - boxW * 0.5, cy - boxH * 0.5, boxW, boxH);
        ctx.strokeStyle = color;
        ctx.lineWidth = 1;
        ctx.setLineDash([]);
        ctx.strokeRect(cx - boxW * 0.5, cy - boxH * 0.5, boxW, boxH);
        ctx.fillStyle = color;
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(text, cx, cy + 0.5);
        ctx.restore();
      };

      // Painted multi-layer ambient masks (tinted translucent overlays, independent of brush tool!)
      if (app.config?.ambientLayers && (showAmbientMasks || (app.tool === "brush" && isAmbientLayer(app.brush.layer)))) {
        const rLand = getMapWorldRadius();
        const tl = worldToScreen(-rLand, rLand);
        const br = worldToScreen(rLand, -rLand);
        for (const al of app.config.ambientLayers) {
          if (!al?.id) continue;
          const isBrushingThis = app.tool === "brush" && app.brush.layer === `ambient:${al.id}`;
          if (!isBrushingThis && (!showAmbientMasks || !al.enabled)) continue;
          const fullLayer = `ambient:${al.id}`;
          if (!isMapActive(fullLayer)) continue;
          const tint = getAmbientTintCanvas(al.id, al.colorHex || "#5be39d");
          if (!tint || tint.width === 0) continue;
          ctx.save();
          ctx.globalAlpha = isBrushingThis
            ? Math.max(0.15, Math.min(0.95, app.brush.overlayOpacity || 0.45))
            : Math.max(0.12, Math.min(0.55, (app.brush.overlayOpacity || 0.38) * 0.62));
          ctx.imageSmoothingEnabled = true;
          ctx.drawImage(tint, tl.x, tl.y, br.x - tl.x, br.y - tl.y);
          ctx.restore();
        }
      }

      // Auto-padding outlines around static zones (drawn from server overlays)
      if (showExclAuto && app.overlays?.exclusions) {
        for (const ex of app.overlays.exclusions) {
          if (ex.kind === "manual") continue;
          ctx.setLineDash([3, 4]);
          ctx.lineWidth = 1.1;
          ctx.strokeStyle = "rgba(224, 98, 88, 0.45)";
          drawZoneShape(ex.minX, ex.minY, ex.maxX, ex.maxY, !!ex.isEllipse, ex.rotationDeg || 0);
          ctx.stroke();
        }
      }
      // Manual river exclusion zones (drawn live from app.config for instant 60 FPS drag/resize!)
      if (showExclManual && app.config?.riverExclusionZones) {
        for (let i = 0; i < app.config.riverExclusionZones.length; i++) {
          const ex = app.config.riverExclusionZones[i];
          const isSel = app.selectedItem?.kind === "exclusion" && app.selectedItem.index === i;
          ctx.setLineDash([6, 4]);
          ctx.lineWidth = isSel ? 2.8 : 1.8;
          ctx.strokeStyle = isSel ? "#ffffff" : "#ff6b6b";
          const g = drawZoneShape(ex.minX, ex.minY, ex.maxX, ex.maxY, ex.shape === "Ellipse", ex.rotationDegrees || 0);
          ctx.fillStyle = isSel ? "rgba(255, 107, 107, 0.28)" : "rgba(255, 92, 92, 0.14)";
          ctx.fill();
          ctx.stroke();
          drawZoneLabel(ex.name || `Отступ #${i + 1}`, g.cx, g.cy, g.w, g.h, isSel ? "#ffffff" : "#ff9b9b");
        }
      }
      ctx.setLineDash([]);
      // Runtime (non-config) static zones from POI presets
      if (showStatics && app.overlays?.statics) {
        for (const sb of app.overlays.statics) {
          if (sb.source === "config") continue;
          ctx.fillStyle = "rgba(232, 155, 60, 0.16)";
          ctx.strokeStyle = "#d9943d";
          ctx.lineWidth = 1.5;
          const g = drawZoneShape(sb.minX, sb.minY, sb.maxX, sb.maxY, !!sb.isEllipse, sb.rotationDeg || 0);
          ctx.fill();
          ctx.stroke();
          drawZoneLabel(sb.name || "POI", g.cx, g.cy, g.w, g.h, "#ffd28a");
        }
      }
      // Static zones (drawn live from app.config for instant 60 FPS drag/resize!)
      if (showStatics && app.config?.staticZones) {
        for (let i = 0; i < app.config.staticZones.length; i++) {
          const sb = app.config.staticZones[i];
          const isSel = app.selectedItem?.kind === "static" && app.selectedItem.index === i;
          const key = getZoneKey(sb, i);
          const isLinkSrc = app.linkSourceKey && app.linkSourceKey === key;
          ctx.fillStyle = isLinkSrc ? "rgba(86, 212, 255, 0.26)" : isSel ? "rgba(255, 196, 86, 0.30)" : "rgba(232, 155, 60, 0.18)";
          ctx.strokeStyle = isLinkSrc ? "#56d4ff" : isSel ? "#ffffff" : "#f2aa4c";
          ctx.lineWidth = (isSel || isLinkSrc) ? 2.8 : 1.8;
          const g = drawZoneShape(sb.minX, sb.minY, sb.maxX, sb.maxY, sb.shape === "Ellipse", sb.rotationDegrees || 0);
          ctx.fill();
          ctx.stroke();
          drawZoneLabel(sb.name || `Зона #${i + 1}`, g.cx, g.cy, g.w, g.h, isLinkSrc ? "#a8ebff" : isSel ? "#ffffff" : "#ffd28a");
        }
      }

      // Highlight logical road graph edges (manual = gold solid, auto-MST touching selected = cyan dashed)
      const selRoadKey = getSelectedRoadKey();
      if (showRoadLinks && app.overlays?.roadEdges && app.overlays.roadEdges.length > 0) {
        for (const e of app.overlays.roadEdges) {
          const touchesSel = selRoadKey && (e.fromKey === selRoadKey || e.toKey === selRoadKey);
          if (!e.manual && !touchesSel) continue;
          const pa = worldToScreen(e.ax, e.ay);
          const pb = worldToScreen(e.bx, e.by);
          ctx.save();
          ctx.strokeStyle = e.manual ? "#ffd25a" : "#56d4ff";
          ctx.lineWidth = touchesSel ? 2.6 : 1.6;
          ctx.setLineDash(e.manual ? [] : [6, 4]);
          ctx.beginPath();
          ctx.moveTo(pa.x, pa.y);
          ctx.lineTo(pb.x, pb.y);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Live dashed link line when connecting road nodes on the map
      if (app.linkSourceKey && app.hoverWorld) {
        const srcNode = getAllRoadNodes().find((n) => n.key === app.linkSourceKey);
        if (srcNode) {
          const pa = worldToScreen(srcNode.x, srcNode.y);
          const pb = worldToScreen(app.hoverWorld.x, app.hoverWorld.y);
          ctx.save();
          ctx.strokeStyle = "#56d4ff";
          ctx.lineWidth = 2.2;
          ctx.setLineDash([7, 5]);
          ctx.beginPath();
          ctx.moveTo(pa.x, pa.y);
          ctx.lineTo(pb.x, pb.y);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Draw radius-coverage zones (e.g. ambient music emitters) + computed influence circles
      if (showCoverage && app.config?.coverageZones) {
        for (let i = 0; i < app.config.coverageZones.length; i++) {
          const cz = app.config.coverageZones[i];
          const isSel = app.selectedItem?.kind === "coverage" && app.selectedItem.index === i;
          const isEl = cz.shape === "Ellipse";
          ctx.setLineDash([5, 3]);
          ctx.lineWidth = isSel ? 2.8 : 1.7;
          ctx.strokeStyle = isSel ? "#ffffff" : "#5be39d";
          ctx.fillStyle = isSel ? "rgba(91, 227, 157, 0.22)" : "rgba(91, 227, 157, 0.11)";
          const g = drawZoneShape(cz.minX, cz.minY, cz.maxX, cz.maxY, isEl, cz.rotationDegrees || 0);
          ctx.fill();
          ctx.stroke();
          ctx.setLineDash([]);

          // Prefer exact server emitters; fallback to instant JS hex preview while dragging/resizing
          const srvZone = app.overlays?.coverageZones?.find((z) => z.index === i);
          const pts = app.editDrag?.kind === "coverage" && app.editDrag.index === i
            ? previewHexCoverage(cz)
            : (srvZone ? srvZone.emitters : previewHexCoverage(cz));
          const radPx = Math.max(2, Number(cz.radius || 16) * pxPerTile);
          for (const ep of pts) {
            const sp = worldToScreen(ep[0], ep[1]);
            ctx.strokeStyle = isSel ? "rgba(180, 255, 220, 0.72)" : "rgba(91, 227, 157, 0.48)";
            ctx.lineWidth = 1.1;
            ctx.fillStyle = "rgba(91, 227, 157, 0.08)";
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, radPx, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = isSel ? "#ffffff" : "#7bf5b8";
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, 3.2, 0, Math.PI * 2);
            ctx.fill();
          }
          const lbl = `${cz.name || `Покрытие #${i + 1}`} (${pts.length} шт.)`;
          drawZoneLabel(lbl, g.cx, g.cy, g.w, g.h, isSel ? "#ffffff" : "#8ff7c1");
        }
      }

      // Draw painted ambient-layer emitters (active circles, overlap-suppressed markers, manually disabled markers)
      if (showAmbientCircles && app.overlays?.ambientLayers) {
        for (const al of app.overlays.ambientLayers) {
          const cfgLayer = app.config?.ambientLayers?.find((x) => x.id === al.id);
          if (cfgLayer && !cfgLayer.enabled) continue;
          const col = (cfgLayer?.colorHex || al.colorHex || "#5be39d");
          const radPx = Math.max(2, Number(al.radius || 16) * pxPerTile);
          const rgb = hexToRgb(col);
          // Active emitters
          for (const ep of (al.emitters || [])) {
            const sp = worldToScreen(ep[0] + 0.5, ep[1] + 0.5);
            if (sp.x < -radPx - 10 || sp.x > w + radPx + 10 || sp.y < -radPx - 10 || sp.y > h + radPx + 10) continue;
            ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},0.55)`;
            ctx.fillStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},0.07)`;
            ctx.lineWidth = 1.1;
            ctx.setLineDash([]);
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, radPx, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();

            ctx.fillStyle = col;
            ctx.strokeStyle = "#080b10";
            ctx.lineWidth = 1.3;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, 4, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
          }
          // Suppressed emitters (overridden by higher-priority layer in same exclusiveGroup)
          for (const ep of (al.suppressed || [])) {
            const sp = worldToScreen(ep[0] + 0.5, ep[1] + 0.5);
            if (sp.x < -12 || sp.x > w + 12 || sp.y < -12 || sp.y > h + 12) continue;
            ctx.strokeStyle = "rgba(240, 182, 94, 0.72)";
            ctx.lineWidth = 1.3;
            ctx.setLineDash([2, 2]);
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, 4.5, 0, Math.PI * 2);
            ctx.stroke();
            ctx.setLineDash([]);
          }
          // Manually disabled emitters (click in Выбор mode to re-enable!)
          for (const ep of (al.disabled || [])) {
            const sp = worldToScreen(ep[0] + 0.5, ep[1] + 0.5);
            if (sp.x < -12 || sp.x > w + 12 || sp.y < -12 || sp.y > h + 12) continue;
            ctx.fillStyle = "rgba(22, 16, 18, 0.85)";
            ctx.strokeStyle = "#ff6b6b";
            ctx.lineWidth = 1.5;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, 5, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.beginPath();
            ctx.moveTo(sp.x - 3, sp.y - 3); ctx.lineTo(sp.x + 3, sp.y + 3);
            ctx.moveTo(sp.x + 3, sp.y - 3); ctx.lineTo(sp.x - 3, sp.y + 3);
            ctx.stroke();
          }
        }
      }

      // Draw interactive open/closed spawn curves (weighted variants, upright) and 4-connected location lines
      if ((showSpawnCurves || showLocationLines || app.tool === "spawnCurve") && app.config?.spawnCurves) {
        for (const sc of app.config.spawnCurves) {
          if (!sc?.id) continue;
          const isLocLine = sc.kind === "LocationLine";
          const layerVisible = isLocLine ? showLocationLines : showSpawnCurves;
          const isActive = sc.id === app.activeSpawnCurveId && (app.tool === "spawnCurve" || app.tool === "select");
          if (!layerVisible && !isActive) continue;
          const nodes = sc.nodes || [];
          const col = sc.colorHex || (isLocLine ? "#56d4ff" : "#ff9f43");
          const rgb = hexToRgb(col);
          ctx.save();
          if (sc.enabled === false) ctx.globalAlpha = 0.45;

          // Live preview line from node 0 to cursor when placing Point 2
          if (app.tool === "spawnCurve" && isActive && nodes.length === 1 && app.hoverWorld) {
            const p0 = worldToScreen(nodes[0].x, nodes[0].y);
            const p1 = worldToScreen(app.hoverWorld.x, app.hoverWorld.y);
            ctx.strokeStyle = col;
            ctx.lineWidth = 2;
            ctx.setLineDash([6, 4]);
            ctx.beginPath();
            ctx.moveTo(p0.x, p0.y);
            ctx.lineTo(p1.x, p1.y);
            ctx.stroke();
            ctx.setLineDash([]);
          }

          // Smooth cubic Bezier path
          const segs = getSpawnCurveSegments(sc);
          if (segs.length > 0) {
            ctx.strokeStyle = isActive ? "#ffffff" : `rgba(${rgb.r},${rgb.g},${rgb.b},0.85)`;
            ctx.lineWidth = isActive ? 4.2 : 2.0;
            ctx.beginPath();
            for (let si = 0; si < segs.length; si++) {
              const s = segs[si];
              const sp0 = worldToScreen(s.p0.x, s.p0.y);
              const sp1 = worldToScreen(s.p1.x, s.p1.y);
              const sp2 = worldToScreen(s.p2.x, s.p2.y);
              const sp3 = worldToScreen(s.p3.x, s.p3.y);
              if (si === 0) ctx.moveTo(sp0.x, sp0.y);
              ctx.bezierCurveTo(sp1.x, sp1.y, sp2.x, sp2.y, sp3.x, sp3.y);
            }
            ctx.stroke();

            if (isActive) {
              ctx.strokeStyle = col;
              ctx.lineWidth = 2.2;
              ctx.stroke();
            }
          }

          // Spawned positions: solid 1x1 squares for LocationLine, upright dots for Spawn curves (zero rotation!)
          if (nodes.length >= 2 && sc.enabled !== false) {
            const usePreview = app.curveDrag?.curveId === sc.id;
            const srvCurve = !usePreview ? app.overlays?.spawnCurves?.find((z) => z.id === sc.id) : null;
            const pts = srvCurve ? srvCurve.points : previewSpawnCurvePoints(sc);
            if (isLocLine) {
              const tileSz = Math.max(2, pxPerTile);
              ctx.fillStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},0.48)`;
              ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},0.88)`;
              ctx.lineWidth = pxPerTile >= 4 ? 1 : 0.4;
              for (const pt of pts) {
                const tl = worldToScreen(pt[0], pt[1] + 1);
                if (tl.x + tileSz < -4 || tl.x > w + 4 || tl.y + tileSz < -4 || tl.y > h + 4) continue;
                ctx.fillRect(tl.x, tl.y, tileSz, tileSz);
                if (pxPerTile >= 4) ctx.strokeRect(tl.x, tl.y, tileSz, tileSz);
              }
            } else {
              for (const pt of pts) {
                const sp = worldToScreen(pt[0] + 0.5, pt[1] + 0.5);
                if (sp.x < -12 || sp.x > w + 12 || sp.y < -12 || sp.y > h + 12) continue;
                ctx.fillStyle = col;
                ctx.strokeStyle = "#080b10";
                ctx.lineWidth = 1.2;
                ctx.beginPath();
                ctx.arc(sp.x, sp.y, 3.4, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
              }
            }
          }

          // Label near node 0
          if (showZoneLabels && nodes.length > 0 && sc.name) {
            const lp = worldToScreen(nodes[0].x, nodes[0].y);
            ctx.font = "bold 10.5px ui-sans-serif, system-ui, sans-serif";
            ctx.fillStyle = "#080b10";
            ctx.fillText(sc.name, lp.x + 11, lp.y - 7);
            ctx.fillStyle = col;
            ctx.fillText(sc.name, lp.x + 10, lp.y - 8);
          }

          // Nodes & tangent angle handles for the active curve
          if (isActive) {
            const selIdx = app.selectedCurveNodeIdx;
            if (selIdx >= 0 && selIdx < nodes.length) {
              const nd = nodes[selIdx];
              const sn = worldToScreen(nd.x, nd.y);
              for (const [kind, dx, dy] of [["in", nd.inDx || 0, nd.inDy || 0], ["out", nd.outDx || 0, nd.outDy || 0]]) {
                if (Math.hypot(dx, dy) < 0.01) continue;
                const sh = worldToScreen(nd.x + dx, nd.y + dy);
                ctx.strokeStyle = "rgba(255,255,255,0.78)";
                ctx.lineWidth = 1.4;
                ctx.setLineDash([3, 3]);
                ctx.beginPath();
                ctx.moveTo(sn.x, sn.y);
                ctx.lineTo(sh.x, sh.y);
                ctx.stroke();
                ctx.setLineDash([]);
                ctx.fillStyle = kind === "in" ? "#56d4ff" : "#ffd25a";
                ctx.strokeStyle = "#080b10";
                ctx.lineWidth = 1.5;
                ctx.beginPath();
                ctx.arc(sh.x, sh.y, 5, 0, Math.PI * 2);
                ctx.fill();
                ctx.stroke();
              }
            }

            for (let ni = 0; ni < nodes.length; ni++) {
              const nd = nodes[ni];
              const sn = worldToScreen(nd.x, nd.y);
              const isNodeSel = ni === selIdx;
              ctx.fillStyle = isNodeSel ? "#ffffff" : col;
              ctx.strokeStyle = "#080b10";
              ctx.lineWidth = isNodeSel ? 2.2 : 1.6;
              ctx.beginPath();
              ctx.arc(sn.x, sn.y, isNodeSel ? 6.5 : 5, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = "#ffffff";
              ctx.font = "bold 9.5px ui-monospace, monospace";
              ctx.fillText(String(ni + 1), sn.x + 8, sn.y + 3);
            }
          }
          ctx.restore();
        }

        // Hover "+" ghost dot indicating click-to-insert point right on the curve line
        if (app.curveHoverInsert && !app.curveDrag) {
          const hi = app.curveHoverInsert;
          ctx.save();
          ctx.fillStyle = "rgba(255,255,255,0.92)";
          ctx.strokeStyle = "#080b10";
          ctx.lineWidth = 1.6;
          ctx.beginPath();
          ctx.arc(hi.sx, hi.sy, 6.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.strokeStyle = "#080b10";
          ctx.lineWidth = 1.8;
          ctx.beginPath();
          ctx.moveTo(hi.sx - 3, hi.sy); ctx.lineTo(hi.sx + 3, hi.sy);
          ctx.moveTo(hi.sx, hi.sy - 3); ctx.lineTo(hi.sx, hi.sy + 3);
          ctx.stroke();
          ctx.restore();
        }
      }

      // Draw 8 rotated resize handles + rotation handle (↻) around selected zone or auto-bridge
      if (app.tool === "select" && app.selectedItem) {
        const sk = app.selectedItem.kind;
        if (sk === "static" || sk === "exclusion" || sk === "coverage") {
          const z = getSelectedObject();
          if (z) {
            const handles = getZoneHandles(z);
            const rotH = getRotateHandle(app.selectedItem, z);
            ctx.save();
            ctx.setLineDash([]);
            ctx.strokeStyle = sk === "exclusion" ? "#ff6b6b" : sk === "coverage" ? "#5be39d" : "#f2aa4c";
            ctx.lineWidth = 1.1;
            ctx.beginPath();
            ctx.moveTo(handles[0].x, handles[0].y);
            ctx.lineTo(handles[2].x, handles[2].y);
            ctx.lineTo(handles[4].x, handles[4].y);
            ctx.lineTo(handles[6].x, handles[6].y);
            ctx.closePath();
            ctx.stroke();
            for (const h of handles) {
              ctx.fillStyle = "#ffffff";
              ctx.strokeStyle = "#0b1016";
              ctx.lineWidth = 1.5;
              ctx.fillRect(h.x - 4.5, h.y - 4.5, 9, 9);
              ctx.strokeRect(h.x - 4.5, h.y - 4.5, 9, 9);
            }
            if (rotH) {
              ctx.strokeStyle = "rgba(255, 255, 255, 0.85)";
              ctx.lineWidth = 1.3;
              ctx.beginPath();
              ctx.moveTo(rotH.ax, rotH.ay);
              ctx.lineTo(rotH.hx, rotH.hy);
              ctx.stroke();
              ctx.fillStyle = "#122130";
              ctx.strokeStyle = "#56d4ff";
              ctx.lineWidth = 1.8;
              ctx.beginPath();
              ctx.arc(rotH.hx, rotH.hy, 9.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = "#e8f6ff";
              ctx.font = "bold 12px ui-sans-serif, system-ui, sans-serif";
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillText("↻", rotH.hx, rotH.hy + 0.5);
            }
            ctx.restore();
          }
        } else if (sk === "autoBridge") {
          const br = getSelectedBridgeOverlay();
          if (br) {
            const rotH = getRotateHandle(app.selectedItem, br);
            if (rotH) {
              ctx.save();
              ctx.strokeStyle = "rgba(86, 212, 255, 0.9)";
              ctx.lineWidth = 1.4;
              ctx.beginPath();
              ctx.moveTo(rotH.ax, rotH.ay);
              ctx.lineTo(rotH.hx, rotH.hy);
              ctx.stroke();
              ctx.fillStyle = "#122130";
              ctx.strokeStyle = "#56d4ff";
              ctx.lineWidth = 1.8;
              ctx.beginPath();
              ctx.arc(rotH.hx, rotH.hy, 9.5, 0, Math.PI * 2);
              ctx.fill();
              ctx.stroke();
              ctx.fillStyle = "#e8f6ff";
              ctx.font = "bold 12px ui-sans-serif, system-ui, sans-serif";
              ctx.textAlign = "center";
              ctx.textBaseline = "middle";
              ctx.fillText("↻", rotH.hx, rotH.hy + 0.5);
              ctx.restore();
            }
          }
        }
      }

      // Draw road destination points (live from app.config!)
      if (showRoadTargets && app.config?.roadTargetPoints) {
        for (let i = 0; i < app.config.roadTargetPoints.length; i++) {
          const rt = app.config.roadTargetPoints[i];
          const p = worldToScreen(rt.x, rt.y);
          const isSel = app.selectedItem?.kind === "roadTarget" && app.selectedItem.index === i;
          const key = getRoadTargetKey(rt, i);
          const isLinkSrc = app.linkSourceKey && app.linkSourceKey === key;
          ctx.fillStyle = isLinkSrc ? "#56d4ff" : isSel ? "#ffffff" : "#f4b942";
          ctx.strokeStyle = "#080b10";
          ctx.lineWidth = 1.8;
          const s = (isSel || isLinkSrc) ? 8.5 : 6.5;
          ctx.beginPath();
          ctx.moveTo(p.x, p.y - s);
          ctx.lineTo(p.x + s, p.y);
          ctx.lineTo(p.x, p.y + s);
          ctx.lineTo(p.x - s, p.y);
          ctx.closePath();
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = isLinkSrc ? "#a8ebff" : isSel ? "#ffffff" : "#ffe09e";
          ctx.font = "bold 10px ui-monospace, monospace";
          ctx.fillText(rt.name || `Дорога #${i + 1}`, p.x + 9, p.y + 3);
        }
      }

      // Draw explicit mapper bridge points (live from app.config!)
      if (showBridgePoints && app.config?.bridgePoints) {
        for (let i = 0; i < app.config.bridgePoints.length; i++) {
          const bp = app.config.bridgePoints[i];
          const p = worldToScreen(bp.x, bp.y);
          const isSel = app.selectedItem?.kind === "bridgePoint" && app.selectedItem.index === i;
          ctx.fillStyle = isSel ? "#ffffff" : bp.kind === "Stone" ? "#b8c2d0" : bp.kind === "Wood" ? "#c98549" : "#4de1d6";
          ctx.strokeStyle = "#080b10";
          ctx.lineWidth = 1.6;
          const s = isSel ? 7.5 : 5.5;
          ctx.fillRect(p.x - s, p.y - s, s * 2, s * 2);
          ctx.strokeRect(p.x - s, p.y - s, s * 2, s * 2);
          ctx.fillStyle = isSel ? "#ffffff" : "#c6fff9";
          ctx.font = "bold 10px ui-monospace, monospace";
          const kChar = (bp.kind || "A")[0];
          ctx.fillText(`${bp.name || `Мост #${i + 1}`} [${kChar}]`, p.x + 9, p.y + 3);
        }
      }

      // Draw river anchors + connect by groupId
      if (showRiverAnchors) {
      const groups = new Map();
      for (const a of app.riverAnchors) {
        if (!groups.has(a.groupId)) groups.set(a.groupId, []);
        groups.get(a.groupId).push(a);
      }
      for (const [, list] of groups) {
        const sorted = [...list].sort((a, b) => {
          const ra = a.role === "Start" ? 0 : a.role === "Waypoint" ? 1 : 2;
          const rb = b.role === "Start" ? 0 : b.role === "Waypoint" ? 1 : 2;
          return ra !== rb ? ra - rb : a.order - b.order;
        });
        if (sorted.length >= 2) {
          ctx.strokeStyle = "rgba(110, 232, 255, 0.7)";
          ctx.setLineDash([6, 4]);
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          sorted.forEach((a, idx) => {
            const p = worldToScreen(a.x, a.y);
            if (idx === 0) ctx.moveTo(p.x, p.y);
            else ctx.lineTo(p.x, p.y);
          });
          ctx.stroke();
          ctx.setLineDash([]);
        }
        for (const a of sorted) {
          const p = worldToScreen(a.x, a.y);
          if (a.role === "End") {
            ctx.strokeStyle = "rgba(232, 112, 212, 0.45)";
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.arc(p.x, p.y, a.captureRadius * pxPerTile, 0, Math.PI * 2);
            ctx.stroke();
          }
          ctx.fillStyle = a.role === "Start" ? "#4be07a" : a.role === "End" ? "#e870d4" : "#56d4ff";
          ctx.strokeStyle = "#080b10";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.arc(p.x, p.y, 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          ctx.fillStyle = "#eef6ff";
          ctx.font = "bold 10px ui-monospace, monospace";
          ctx.fillText(`${a.groupId}:${a.role[0]}`, p.x + 8, p.y + 3);
        }
      }
      }
      ctx.restore();
    }

    // 8) Dragging new static/exclusion/coverage zone preview (rect or ellipse)
    if (app.dragBoxWorldStart && app.dragBoxWorldCurr) {
      const a = worldToScreen(app.dragBoxWorldStart.x, app.dragBoxWorldStart.y);
      const b = worldToScreen(app.dragBoxWorldCurr.x, app.dragBoxWorldCurr.y);
      const isExcl = app.tool === "exclZone";
      const isCov = app.tool === "coverageZone";
      const isEl = isCov ? (app.coverageDraft.shape === "Ellipse") : (app.zoneDraft.shape === "Ellipse");
      const rx = Math.abs(b.x - a.x) * 0.5;
      const ry = Math.abs(b.y - a.y) * 0.5;
      ctx.save();
      ctx.fillStyle = isCov ? "rgba(91, 227, 157, 0.20)" : isExcl ? "rgba(255, 92, 92, 0.20)" : "rgba(232, 155, 60, 0.22)";
      ctx.strokeStyle = isCov ? "#5be39d" : isExcl ? "#ff7a7a" : "#ffc273";
      ctx.lineWidth = 2;
      ctx.setLineDash([5, 3]);
      ctx.beginPath();
      if (isEl) ctx.ellipse((a.x + b.x) * 0.5, (a.y + b.y) * 0.5, Math.max(1, rx), Math.max(1, ry), 0, 0, Math.PI * 2);
      else ctx.rect(Math.min(a.x, b.x), Math.min(a.y, b.y), Math.abs(b.x - a.x), Math.abs(b.y - a.y));
      ctx.fill();
      ctx.stroke();
      ctx.restore();
    }

    // 9) Strict outer IslandRadius orange ring
    if ($("ovRing").checked && app.config) {
      const r = Number(app.config.islandRadius) || 768;
      const c = worldToScreen(0, 0);
      ctx.save();
      ctx.strokeStyle = "#f0902c";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.arc(c.x, c.y, r * pxPerTile, 0, Math.PI * 2);
      ctx.stroke();
      ctx.restore();
    }

    // 10) Selected / inspected tile highlight
    if (app.inspectData) {
      const p1 = worldToScreen(app.inspectData.tileX, app.inspectData.tileY + 1);
      const p2 = worldToScreen(app.inspectData.tileX + 1, app.inspectData.tileY);
      ctx.save();
      ctx.strokeStyle = "#ffffff";
      ctx.lineWidth = 2;
      ctx.strokeRect(p1.x - 1, p1.y - 1, Math.max(4, p2.x - p1.x + 2), Math.max(4, p2.y - p1.y + 2));
      ctx.restore();
    }

    // 11) Semi-transparent active painted map layer overlay & LIVE BRUSH PREVIEW DAB
    if (app.tool === "brush" && !isAmbientLayer(app.brush.layer) && isMapActive(app.brush.layer)) {
      const rLand = getMapWorldRadius();
      const mc = getMapCanvas(app.brush.layer);
      if (mc.width > 0) {
        const tl = worldToScreen(-rLand, rLand);
        const br = worldToScreen(rLand, -rLand);
        ctx.save();
        ctx.globalAlpha = Math.max(0, Math.min(1, app.brush.overlayOpacity));
        ctx.imageSmoothingEnabled = app.brush.layer !== "biome";
        ctx.drawImage(mc, tl.x, tl.y, br.x - tl.x, br.y - tl.y);
        ctx.strokeStyle = "rgba(72, 188, 226, 0.55)";
        ctx.globalAlpha = 0.85;
        ctx.lineWidth = 1;
        ctx.strokeRect(tl.x, tl.y, br.x - tl.x, br.y - tl.y);
        ctx.restore();
      }
    }

    if (app.tool === "brush" && app.hoverWorld) {
      const rLand = getMapWorldRadius();
      const layer = app.brush.layer;
      const mode = app.brush.mode;
      const mc = getMapCanvas(layer);
      const mapW = mc.width || 512;
      const worldBrushRadius = (app.brush.size / mapW) * (rLand * 2);
      const radPx = Math.max(3, worldBrushRadius * pxPerTile);
      const c = worldToScreen(app.hoverWorld.x, app.hoverWorld.y);

      const isAmb = isAmbientLayer(layer);
      const ambCfg = isAmb ? getAmbientLayerCfg(ambientIdOf(layer)) : null;

      ctx.save();
      if (mode === "erase") {
        ctx.fillStyle = "rgba(255, 88, 88, 0.24)";
        ctx.strokeStyle = "#ff6b6b";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(c.x, c.y, radPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        const xsz = Math.max(3, Math.min(8, radPx * 0.4));
        ctx.beginPath();
        ctx.moveTo(c.x - xsz, c.y - xsz); ctx.lineTo(c.x + xsz, c.y + xsz);
        ctx.moveTo(c.x + xsz, c.y - xsz); ctx.lineTo(c.x - xsz, c.y + xsz);
        ctx.stroke();
      } else if (mode === "smooth") {
        ctx.fillStyle = "rgba(96, 224, 255, 0.16)";
        ctx.strokeStyle = "#60e0ff";
        ctx.lineWidth = 1.8;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(c.x, c.y, radPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.setLineDash([]);
        const srPx = Math.max(2, ((app.brush.smoothRadius || 2) / mapW) * (rLand * 2) * pxPerTile);
        ctx.strokeStyle = "rgba(200, 248, 255, 0.65)";
        ctx.lineWidth = 1;
        ctx.beginPath();
        ctx.arc(c.x, c.y, srPx, 0, Math.PI * 2);
        ctx.stroke();
      } else if (isAmb) {
        const col = ambCfg?.colorHex || "#5be39d";
        const rgb = hexToRgb(col);
        ctx.fillStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},0.42)`;
        ctx.strokeStyle = col;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(c.x, c.y, radPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        // Dashed preview of one emitter's influence radius right around cursor
        const infPx = Math.max(4, Number(ambCfg?.radius || 16) * pxPerTile);
        ctx.strokeStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},0.72)`;
        ctx.lineWidth = 1.2;
        ctx.setLineDash([5, 4]);
        ctx.beginPath();
        ctx.arc(c.x, c.y, infPx, 0, Math.PI * 2);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (layer === "continent") {
        const isLand = mode !== "ocean";
        const g = ctx.createRadialGradient(c.x, c.y, radPx * 0.35, c.x, c.y, radPx);
        const col = isLand ? "238,246,255" : "10,20,36";
        g.addColorStop(0, `rgba(${col},${isLand ? 0.65 : 0.72})`);
        g.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(c.x, c.y, radPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = isLand ? "#ffffff" : "#56b8ff";
        ctx.lineWidth = 1.8;
        ctx.setLineDash(isLand ? [] : [4, 3]);
        ctx.stroke();
        ctx.setLineDash([]);
      } else if (layer === "height") {
        const alpha = Math.max(0.18, Math.min(0.8, app.brush.strength * 0.75));
        const col = mode === "lower" ? "20,24,30" : mode === "flatten" ? `${Math.round(app.brush.flatLevel * 255)},${Math.round(app.brush.flatLevel * 255)},${Math.round(app.brush.flatLevel * 255)}` : "255,255,255";
        const g = ctx.createRadialGradient(c.x, c.y, 0, c.x, c.y, radPx);
        g.addColorStop(0, `rgba(${col},${alpha})`);
        g.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(c.x, c.y, radPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = mode === "lower" ? "#ff9f7f" : "#ffe2b3";
        ctx.lineWidth = 1.7;
        ctx.stroke();
      } else if (layer === "river") {
        ctx.fillStyle = "rgba(68, 198, 240, 0.56)";
        ctx.strokeStyle = "#7be4ff";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(c.x, c.y, radPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (layer === "road") {
        const rHex = app.brush.mode === "erase" ? "#111111" : (app.brush.roadColorHex || "#e4ac5c");
        const rgb = hexToRgb(rHex);
        ctx.fillStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},0.65)`;
        ctx.strokeStyle = rHex;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(c.x, c.y, radPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else {
        const rgb = hexToRgb(app.brush.biomeHex || "#366c38");
        ctx.fillStyle = `rgba(${rgb.r},${rgb.g},${rgb.b},0.68)`;
        ctx.strokeStyle = app.brush.biomeHex || "#366c38";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(c.x, c.y, radPx, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }

      // Outer dark contrast ring + tiny center dot for precision
      ctx.strokeStyle = "rgba(0,0,0,0.62)";
      ctx.lineWidth = 1;
      ctx.beginPath();
      ctx.arc(c.x, c.y, radPx + 1, 0, Math.PI * 2);
      ctx.stroke();
      ctx.fillStyle = "#ffffff";
      ctx.beginPath();
      ctx.arc(c.x, c.y, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
    }

    // 12) Live adjustable Bezier + meander curve overlay (for River / Road stamping)
    if (app.tool === "curve" && app.curve.p0) {
      const cv = app.curve;
      const endPt = cv.p3 || app.hoverWorld;
      if (endPt) {
        ctx.save();
        const isRiver = cv.layer === "river";
        const s0 = worldToScreen(cv.p0.x, cv.p0.y);
        const s3 = worldToScreen(endPt.x, endPt.y);

        if (cv.p3 && cv.p1 && cv.p2) {
          const s1 = worldToScreen(cv.p1.x, cv.p1.y);
          const s2 = worldToScreen(cv.p2.x, cv.p2.y);

          // Control polygon guides
          ctx.strokeStyle = "rgba(255, 255, 255, 0.35)";
          ctx.setLineDash([4, 4]);
          ctx.lineWidth = 1.2;
          ctx.beginPath();
          ctx.moveTo(s0.x, s0.y); ctx.lineTo(s1.x, s1.y);
          ctx.moveTo(s3.x, s3.y); ctx.lineTo(s2.x, s2.y);
          ctx.stroke();
          ctx.setLineDash([]);

          // Sampled curve preview with true world width tapering
          const pts = sampleCurvePoints(cv, 96);
          ctx.lineCap = "round";
          ctx.lineJoin = "round";
          for (let i = 1; i < pts.length; i++) {
            const a = worldToScreen(pts[i - 1].x, pts[i - 1].y);
            const b = worldToScreen(pts[i].x, pts[i].y);
            const wTiles = (pts[i - 1].w + pts[i].w) * 0.5;
            ctx.strokeStyle = isRiver ? "rgba(68, 198, 240, 0.58)" : "rgba(240, 172, 82, 0.62)";
            ctx.lineWidth = Math.max(2, wTiles * pxPerTile);
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();

            ctx.strokeStyle = isRiver ? "#c4f2ff" : "#ffe6b8";
            ctx.lineWidth = 1.2;
            ctx.beginPath();
            ctx.moveTo(a.x, a.y);
            ctx.lineTo(b.x, b.y);
            ctx.stroke();
          }

          // Control handles P1, P2
          for (const [sp, lbl] of [[s1, "C1"], [s2, "C2"]]) {
            ctx.fillStyle = "#e89b3c";
            ctx.strokeStyle = "#080b10";
            ctx.lineWidth = 1.6;
            ctx.beginPath();
            ctx.arc(sp.x, sp.y, 6, 0, Math.PI * 2);
            ctx.fill();
            ctx.stroke();
            ctx.fillStyle = "#fff3d6";
            ctx.font = "bold 10px ui-monospace, monospace";
            ctx.fillText(lbl, sp.x + 8, sp.y + 3);
          }
        } else {
          // Preview straight line before placing point 2
          ctx.strokeStyle = isRiver ? "rgba(86, 212, 255, 0.8)" : "rgba(240, 172, 82, 0.85)";
          ctx.setLineDash([6, 4]);
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(s0.x, s0.y);
          ctx.lineTo(s3.x, s3.y);
          ctx.stroke();
          ctx.setLineDash([]);
        }

        // Endpoint handles P0, P3
        ctx.fillStyle = "#4be07a";
        ctx.strokeStyle = "#080b10";
        ctx.lineWidth = 1.8;
        ctx.beginPath(); ctx.arc(s0.x, s0.y, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
        ctx.fillStyle = "#ffffff";
        ctx.font = "bold 10px ui-monospace, monospace";
        ctx.fillText("1", s0.x - 3, s0.y + 3.5);

        if (cv.p3) {
          ctx.fillStyle = "#f0689c";
          ctx.beginPath(); ctx.arc(s3.x, s3.y, 7, 0, Math.PI * 2); ctx.fill(); ctx.stroke();
          ctx.fillStyle = "#ffffff";
          ctx.fillText("2", s3.x - 3, s3.y + 3.5);
        }
        ctx.restore();
      }
    }

    // 13) Ruler measurement overlay (2-point segment or multi-point polyline, custom speed)
    if (app.ruler && app.ruler.points && app.ruler.points.length > 0) {
      const pts = app.ruler.points.slice();
      if (!app.ruler.locked && app.tool === "ruler" && app.hoverWorld) {
        pts.push({ x: Math.round(app.hoverWorld.x), y: Math.round(app.hoverWorld.y), preview: true });
      }
      if (pts.length >= 2) {
        let total = 0;
        ctx.save();
        ctx.lineCap = "round";
        ctx.lineJoin = "round";

        // Shadow pass
        ctx.strokeStyle = "#081018";
        ctx.lineWidth = 4.6;
        ctx.beginPath();
        pts.forEach((p, i) => {
          const sp = worldToScreen(p.x, p.y);
          if (i === 0) ctx.moveTo(sp.x, sp.y); else ctx.lineTo(sp.x, sp.y);
        });
        ctx.stroke();

        // Main dashed line
        ctx.strokeStyle = "#ffd166";
        ctx.lineWidth = 2.2;
        ctx.setLineDash([7, 5]);
        ctx.beginPath();
        pts.forEach((p, i) => {
          const sp = worldToScreen(p.x, p.y);
          if (i === 0) ctx.moveTo(sp.x, sp.y); else ctx.lineTo(sp.x, sp.y);
        });
        ctx.stroke();
        ctx.setLineDash([]);

        // Segment labels
        for (let i = 1; i < pts.length; i++) {
          const a = pts[i - 1];
          const b = pts[i];
          const segDist = Math.hypot(b.x - a.x, b.y - a.y);
          total += segDist;
          if (pts.length >= 3 && segDist >= 4 && pts.length <= 14) {
            const sa = worldToScreen(a.x, a.y);
            const sb = worldToScreen(b.x, b.y);
            const smx = (sa.x + sb.x) * 0.5;
            const smy = (sa.y + sb.y) * 0.5;
            const segTxt = `${segDist.toFixed(0)} т.`;
            ctx.font = "bold 10.5px ui-monospace, monospace";
            const stw = ctx.measureText(segTxt).width;
            ctx.fillStyle = "rgba(10, 16, 24, 0.85)";
            ctx.beginPath();
            ctx.roundRect(smx - stw * 0.5 - 5, smy - 8, stw + 10, 16, 4);
            ctx.fill();
            ctx.fillStyle = "#ffd88a";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(segTxt, smx, smy);
          }
        }

        // Vertices
        pts.forEach((p, i) => {
          const sp = worldToScreen(p.x, p.y);
          const isFirst = i === 0;
          const isLast = i === pts.length - 1;
          ctx.fillStyle = isFirst ? "#4be07a" : isLast ? "#ff7a98" : "#56d4ff";
          ctx.strokeStyle = "#080b10";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.arc(sp.x, sp.y, pts.length > 2 ? 6.5 : 5.5, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
          if (pts.length > 2 && !p.preview) {
            ctx.fillStyle = "#081018";
            ctx.font = "bold 9px ui-monospace, monospace";
            ctx.textAlign = "center";
            ctx.textBaseline = "middle";
            ctx.fillText(String(i + 1), sp.x, sp.y + 0.5);
          }
        });

        // Summary badge
        const pFirst = pts[0];
        const pLast = pts[pts.length - 1];
        const spLast = worldToScreen(pLast.x, pLast.y);
        const spFirst = worldToScreen(pFirst.x, pFirst.y);
        const bx = pts.length === 2 ? (spFirst.x + spLast.x) * 0.5 : spLast.x;
        const by = (pts.length === 2 ? (spFirst.y + spLast.y) * 0.5 : spLast.y) - 18;
        const chunks = total / 16;
        const spd = Math.max(0.1, Number(app.ruler.speed) || 3.7);
        const label = pts.length > 2
          ? `Σ ${total.toFixed(1)} т. (${chunks.toFixed(1)} ч.) | ${pts.length} тчк | ~${formatWalkTime(total)} @ ${spd}`
          : `${total.toFixed(1)} т. (${chunks.toFixed(1)} ч.) | Δ ${Math.round(Math.abs(pLast.x - pFirst.x))}, ${Math.round(Math.abs(pLast.y - pFirst.y))} | ~${formatWalkTime(total)} @ ${spd}`;

        ctx.font = "bold 11.5px ui-monospace, monospace";
        const tw = ctx.measureText(label).width;
        const padX = 8;
        ctx.fillStyle = "rgba(10, 16, 24, 0.94)";
        ctx.strokeStyle = "#ffd166";
        ctx.lineWidth = 1.2;
        ctx.beginPath();
        ctx.roundRect(bx - tw * 0.5 - padX, by - 11, tw + padX * 2, 22, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#fff4d2";
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.fillText(label, bx, by);
        ctx.restore();
      } else {
        const sp = worldToScreen(pts[0].x, pts[0].y);
        ctx.save();
        ctx.fillStyle = "#4be07a";
        ctx.strokeStyle = "#080b10";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.arc(sp.x, sp.y, 5.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
    }

    $("stZoom").textContent = `Масштаб: ${pxPerTile.toFixed(2)} px/тайл | Видимо: ${Math.round(app.cam.halfW * 2)}×${Math.round(app.cam.halfH * 2)} т.`;
  }

  // ---- Legend ----
  function updateLegend() {
    const mode = $("viewMode").value;
    const el = $("legend");
    let items = [];
    if (mode === "temperature") {
      items = [
        ["#78c8ff", "Очень холодно"],
        ["#44a0c6", "Холодно"],
        ["#5cb860", "Нормально"],
        ["#e8ae48", "Тепло"],
        ["#da583e", "Очень тепло"]
      ];
    } else if (mode === "elevation") {
      items = [
        ["#16446e", "Вода"],
        ["#2a5c38", "Низины"],
        ["#5c984c", "Равнины"],
        ["#ba9a5c", "Холмы"],
        ["#8a8684", "Горы"],
        ["#f2f5f8", "Вершины"]
      ];
    } else if (mode === "humidity") {
      items = [
        ["#d0a260", "Сухо"],
        ["#70b276", "Умеренно"],
        ["#2c74bc", "Влажно"]
      ];
    } else if (mode === "coastdist") {
      items = [
        ["#163e70", "Открытое море"],
        ["#52d4e8", "Мелководье"],
        ["#f4d670", "Линия берега"],
        ["#6cc670", "Суша"],
        ["#2a583e", "Глубоко внутри"]
      ];
    } else if (mode === "tiles") {
      const merged = { ...(app.defaultTileColors || {}), ...(app.tileColors || {}) };
      items = Object.keys(merged).slice(0, 18).map((tid) => [merged[tid], tid]);
    } else {
      const order = ["DeepOcean", "Beach", "RockyBeach", "Snow", "Tundra", "Taiga", "Plains", "Forest", "Swamp", "Hills", "Mountain", "Savanna", "Badlands", "Desert"];
      const customItems = (app.customBiomeSlots || []).map((cs) => [biomeColorByEnum(cs.id), biomeNameByEnum(cs.id)]);
      items = [
        [biomeColorByEnum("DeepOcean"), `${biomeNameByEnum("DeepOcean")} (Space)`],
        ["#6c92a8", "Мелководье (пуст.)"],
        ["#185680", "Глуб. вода"],
        ["#44a8ca", "Речн. вода"],
        ...order.slice(1).map((eb) => [biomeColorByEnum(eb), biomeNameByEnum(eb)]),
        ...customItems
      ];
    }
    el.innerHTML = items
      .map(([c, lbl]) => `<span class="leg-item"><span class="swatch" style="background:${c}"></span>${lbl}</span>`)
      .join("");
  }

  // ---- Tile Inspector ----
  async function inspectAt(tx, ty) {
    try {
      const res = await apiPost("/api/inspect", {
        config: app.config,
        biomes: app.biomes,
        customBiomeSlots: app.customBiomeSlots,
        roadTypes: app.roadTypes,
        roadColorHex: app.roadColorHex,
        bridgeOverrides: app.bridgeOverrides,
        zoneRotations: buildZoneRotationsMap(),
        seed: app.seed,
        tileX: tx,
        tileY: ty,
        staticBoxes: app.staticBoxes,
        riverAnchors: app.riverAnchors,
        poiPresets: app.poiPresets
      });
      const t = res.tile;
      app.inspectData = t;
      if ($("propPanel")) $("propPanel").classList.add("hidden");
      $("inspector").classList.remove("hidden");
      $("inspectorTitle").textContent = `Тайл (${t.tileX}, ${t.tileY})`;

      const featsHtml = t.features && t.features.length > 0
        ? `<div class="insp-feats"><b>Объекты на тайле (${t.features.length}):</b>` +
          t.features.map((f) =>
            `<div class="insp-feat-item">• <b>${esc(f.prototype)}</b><br/>` +
            `пов.: ${f.rotationDeg}° | блок: ${f.blocksSpawn ? "да" : "нет"}${f.anchor ? " | anchor" : ""}</div>`
          ).join("") +
          `</div>`
        : `<div class="insp-feats" style="color:var(--muted)">Объектов на тайле нет</div>`;

      const flags = [
        t.isWater && "Вода",
        t.isRiver && "Вода (р./оз.)",
        t.isRoad && "Дорога",
        t.isBridge && `Мост (${t.bridgeKind}, изгиб ${t.bridgeArch})`,
        t.inStaticBounds && "Статик-зона",
        t.inRiverExclusion && "Исключение рек"
      ].filter(Boolean).join(", ") || "—";

      $("inspectorBody").innerHTML = [
        ["Чанк (16×16)", `${t.chunkX}, ${t.chunkY} (лок. ${t.localX}, ${t.localY})`],
        ["Биом", `${biomeNameByEnum(t.biome)} (${t.biome})`],
        ["Домин. биом чанка", t.dominantBiome],
        ["Темп. пояс", `${t.temperatureBand}`],
        ["Тайл", t.tileId],
        ["Вода (entity)", t.waterEntity || "—"],
        ["Флаги", flags],
        ["Дист. от центра", `${t.distFromOrigin} т.`],
        ["До берега", `${t.coastDistance} т.`],
        ["Континент.", t.continentalness],
        ["Высота", t.elevation],
        ["Температура", t.temperature],
        ["Влажность", t.humidity],
        ["Шум реки", t.riverNoise]
      ].map(([k, v]) => `<div class="kv"><span class="k">${k}</span><span class="v">${esc(v)}</span></div>`).join("") + featsHtml;

      $("stSample").textContent = `Биом: ${t.biome} | Высота: ${t.elevation} | Темп.: ${t.temperatureBand}`;
      drawViewport();
    } catch (err) {
      showToast("Ошибка инспектора: " + err.message, "error");
    }
  }

  // ---- Form Helpers ----
  function numField(label, code, obj, key, { min, max, step = 1, slider = false, isInt = false, onAfter } = {}) {
    const val = obj[key] ?? 0;
    const id = `f_${Math.random().toString(36).slice(2, 9)}`;
    if (slider) {
      return `
        <div class="field">
          <div class="field-label"><span>${label}</span><code>${code}</code></div>
          <div class="slider-row">
            <input type="range" id="${id}_r" min="${min}" max="${max}" step="${step}" value="${val}" data-bind-range="${id}" />
            <input type="number" id="${id}_n" min="${min}" max="${max}" step="${step}" value="${val}" data-bind-num="${id}" />
          </div>
        </div>`;
    }
    return `
      <div class="field">
        <div class="field-label"><span>${label}</span>${code ? `<code>${code}</code>` : ""}</div>
        <input type="number" id="${id}_n" ${min != null ? `min="${min}"` : ""} ${max != null ? `max="${max}"` : ""} step="${step}" value="${val}" />
      </div>`;
  }

  function makeBinding(container, selector, obj, key, { isInt = false, isFloat = false, isBool = false, nullable = false, onChange } = {}) {
    const el = container.querySelector(selector);
    if (!el) return;
    const ev = isBool ? "change" : "input";
    el.addEventListener(ev, () => {
      if (isBool) obj[key] = el.checked;
      else if (isInt) obj[key] = parseInt(el.value, 10) || 0;
      else if (isFloat) obj[key] = parseFloat(el.value) || 0;
      else obj[key] = nullable && el.value.trim() === "" ? null : el.value;
      setDirty(true);
      if (onChange) onChange(obj[key]);
      scheduleRender(90);
    });
  }

  function bindSliderPair(container, keyName, obj, key, { isInt = false, onChange } = {}) {
    const r = container.querySelector(`[data-sr="${keyName}"]`);
    const n = container.querySelector(`[data-sn="${keyName}"]`);
    if (!r || !n) return;
    const apply = (raw) => {
      const v = isInt ? parseInt(raw, 10) || 0 : parseFloat(raw) || 0;
      obj[key] = v;
      r.value = String(v);
      n.value = String(v);
      setDirty(true);
      if (onChange) onChange(v);
      scheduleRender(85);
    };
    r.addEventListener("input", () => apply(r.value));
    n.addEventListener("input", () => apply(n.value));
  }

  function sliderHtml(label, code, keyName, val, min, max, step) {
    return `
      <div class="field">
        <div class="field-label"><span>${label}</span><code>${code}</code></div>
        <div class="slider-row">
          <input type="range" data-sr="${keyName}" min="${min}" max="${max}" step="${step}" value="${val}" />
          <input type="number" data-sn="${keyName}" min="${min}" max="${max}" step="${step}" value="${val}" />
        </div>
      </div>`;
  }

  function checkHtml(label, code, keyName, checked) {
    return `
      <label class="check-row">
        <span>${label}<code>${code}</code></span>
        <input type="checkbox" data-cb="${keyName}" ${checked ? "checked" : ""} />
      </label>`;
  }

  function textHtml(label, code, keyName, val, placeholder = "") {
    return `
      <div class="field">
        <div class="field-label"><span>${label}</span><code>${code}</code></div>
        <input type="text" data-tx="${keyName}" value="${esc(val ?? "")}" placeholder="${esc(placeholder)}" />
      </div>`;
  }

  function intPairHtml(label, kMin, vMin, kMax, vMax, codeMin, codeMax, min = 0, max = 30) {
    return `
      <div class="field">
        <div class="field-label"><span>${label}</span><code>${codeMin}..${codeMax}</code></div>
        <div class="field-row">
          <input type="number" data-in="${kMin}" min="${min}" max="${max}" step="1" value="${vMin}" title="${codeMin}" />
          <input type="number" data-in="${kMax}" min="${min}" max="${max}" step="1" value="${vMax}" title="${codeMax}" />
        </div>
      </div>`;
  }

  function renderCoastDiagram(host) {
    const c = app.config;
    const b = Math.max(0.5, (c.beachMinTiles + c.beachMaxTiles) * 0.5);
    const sw = Math.max(0.5, (c.coastSandWaterMinTiles + c.coastSandWaterMaxTiles) * 0.5);
    const ds = Math.max(0, c.coastDeepSeabedTiles);
    const shw = Math.max(0, c.coastShallowsWaterTiles);
    const she = Math.max(0, c.coastShallowsEmptyTiles);
    const parts = [
      { w: b, c: "#e0ca8e", t: `Пляж ${c.beachMinTiles}-${c.beachMaxTiles}` },
      { w: sw, c: "#48a8ca", t: `Речн. ${c.coastSandWaterMinTiles}-${c.coastSandWaterMaxTiles}` },
      { w: ds, c: "#21678f", t: ds > 0 ? `Гл.д. ${ds}` : "" },
      { w: shw, c: "#184e78", t: shw > 0 ? `Мелк. ${shw}` : "" },
      { w: she, c: "#7ca2ba", t: she > 0 ? `Пуст. ${she}` : "" },
      { w: 2, c: "#0d1624", t: "Space" }
    ].filter((p) => p.w > 0);
    host.innerHTML = parts
      .map((p) => `<div class="coast-seg" style="flex:${p.w};background:${p.c};color:${p.c === "#0d1624" || p.c === "#184e78" || p.c === "#21678f" ? "#dceeff" : "#101820"}" title="${p.t}">${p.t}</div>`)
      .join("");
  }

  // ---- Render Tabs ----
  function renderAllTabs() {
    if (!app.config) return;
    renderWorldTab();
    renderBiomesTab();
    renderRiversTab();
    renderPoiTab();
    renderBrushPanel();
    renderSelectionPanel();
  }

  function renderWorldTab() {
    const c = app.config;
    const host = $("tab-world");
    const hasContinentMask = !!(app.mapActive.continent && app.mapCanvases.continent.width > 0);
    host.innerHTML = `
      <div class="section">
        <div class="section-title">Размер континента</div>
        ${sliderHtml("Радиус континента (R)", "islandRadius", "islandRadius", c.islandRadius, 128, 2048, 8)}
        <div class="preset-row">
          <button class="btn btn-xs" data-rpreset="256">R=256 (512)</button>
          <button class="btn btn-xs" data-rpreset="512">R=512 (1k)</button>
          <button class="btn btn-xs" data-rpreset="768">R=768 (1.5k)</button>
          <button class="btn btn-xs" data-rpreset="1000">R=1000 (2k)</button>
          <button class="btn btn-xs" data-rpreset="1500">R=1500 (3k)</button>
        </div>
        <div class="hint" id="radiusHint"></div>
      </div>

      ${renderLayerCardHtml("continent")}
      ${renderLayerCardHtml("height")}

      <div class="section ${hasContinentMask ? "proc-dimmed" : ""}">
        <div class="section-title">Форма континента (процедурная)</div>
        ${hasContinentMask ? `<div class="proc-note">Активна ручная маска суши — эти параметры почти не влияют на контур берега.</div>` : ""}
        ${sliderHtml("Переход берега (внутрь)", "islandCoastWidth", "islandCoastWidth", c.islandCoastWidth, 16, 400, 4)}
        ${sliderHtml("Эллиптичность", "continentEllipticity", "continentEllipticity", c.continentEllipticity, 0, 0.45, 0.01)}
        ${sliderHtml("Полуострова", "continentPeninsulaStrength", "continentPeninsulaStrength", c.continentPeninsulaStrength, 0, 0.45, 0.01)}
        ${sliderHtml("Глубина заливов", "continentBayDepth", "continentBayDepth", c.continentBayDepth, 0, 0.45, 0.01)}
        ${sliderHtml("Мелкие бухты", "continentDetailAmplitude", "continentDetailAmplitude", c.continentDetailAmplitude, 0, 0.2, 0.005)}
        ${sliderHtml("Искривление контура", "islandWarpAmplitude", "islandWarpAmplitude", c.islandWarpAmplitude, 0, 400, 4)}
        ${sliderHtml("Частота искривления", "islandWarpFrequency", "islandWarpFrequency", c.islandWarpFrequency, 0.0004, 0.01, 0.0002)}
        ${sliderHtml("Частота ширины пляжа", "coastBandNoiseFrequency", "coastBandNoiseFrequency", c.coastBandNoiseFrequency, 0.005, 0.15, 0.005)}
      </div>

      <div class="section">
        <div class="section-title">Слои берега (тайлы)</div>
        <div id="coastDiagram" class="coast-diagram"></div>
        ${intPairHtml("1) Сухой пляж", "beachMinTiles", c.beachMinTiles, "beachMaxTiles", c.beachMaxTiles, "min", "max", 0, 20)}
        ${intPairHtml("2) Речная вода у берега", "coastSandWaterMinTiles", c.coastSandWaterMinTiles, "coastSandWaterMaxTiles", c.coastSandWaterMaxTiles, "min", "max", 0, 12)}
        <div class="field-row-3">
          <div class="field">
            <div class="field-label"><span>3) Гл. дно</span></div>
            <input type="number" data-in="coastDeepSeabedTiles" min="0" max="10" value="${c.coastDeepSeabedTiles}" title="coastDeepSeabedTiles" />
          </div>
          <div class="field">
            <div class="field-label"><span>4) Мелк.вода</span></div>
            <input type="number" data-in="coastShallowsWaterTiles" min="0" max="10" value="${c.coastShallowsWaterTiles}" title="coastShallowsWaterTiles" />
          </div>
          <div class="field">
            <div class="field-label"><span>5) Пуст.край</span></div>
            <input type="number" data-in="coastShallowsEmptyTiles" min="0" max="10" value="${c.coastShallowsEmptyTiles}" title="coastShallowsEmptyTiles" />
          </div>
        </div>
      </div>

      <div class="section">
        <div class="section-title">Шумы, диффузия и пороги температур</div>
        ${checkHtml("Спавнить объекты окружения", "enableFeatures", "enableFeatures", c.enableFeatures)}
        ${intPairHtml("Размер региона биома", "biomeMinSizeTiles", c.biomeMinSizeTiles, "biomeMaxSizeTiles", c.biomeMaxSizeTiles, "min", "max", 12, 480)}
        ${sliderHtml("Радиус диффузии", "biomeDiffusionRadiusTiles", "biomeDiffusionRadiusTiles", c.biomeDiffusionRadiusTiles, 0, 48, 1)}
        ${sliderHtml("Сила диффузии", "biomeDiffusionStrength", "biomeDiffusionStrength", c.biomeDiffusionStrength, 0, 1, 0.05)}
        ${sliderHtml("Частота диффузии", "biomeDiffusionNoiseFrequency", "biomeDiffusionNoiseFrequency", c.biomeDiffusionNoiseFrequency, 0.02, 0.8, 0.01)}
        <details class="proto-details">
          <summary>Продвинутые шумы и температурные пояса</summary>
          ${sliderHtml("Частота континент.", "continentalFrequency", "continentalFrequency", c.continentalFrequency, 0.0004, 0.01, 0.0002)}
          ${sliderHtml("Частота высоты", "elevationFrequency", "elevationFrequency", c.elevationFrequency, 0.0005, 0.02, 0.0005)}
          ${sliderHtml("Октавы высоты", "elevationOctaves", "elevationOctaves", c.elevationOctaves, 1, 8, 1)}
          ${sliderHtml("Частота темп.", "temperatureFrequency", "temperatureFrequency", c.temperatureFrequency, 0.0002, 0.008, 0.0001)}
          ${sliderHtml("Частота влажн.", "humidityFrequency", "humidityFrequency", c.humidityFrequency, 0.0004, 0.01, 0.0002)}
          ${sliderHtml("Макс. VeryCold", "tempVeryColdMax", "tempVeryColdMax", c.tempVeryColdMax, -1, 1, 0.02)}
          ${sliderHtml("Макс. Cold", "tempColdMax", "tempColdMax", c.tempColdMax, -1, 1, 0.02)}
          ${sliderHtml("Макс. Normal", "tempNormalMax", "tempNormalMax", c.tempNormalMax, -1, 1, 0.02)}
          ${sliderHtml("Макс. Warm", "tempWarmMax", "tempWarmMax", c.tempWarmMax, -1, 1, 0.02)}
          ${sliderHtml("Порог холмов", "hillsThreshold", "hillsThreshold", c.hillsThreshold, -0.5, 1, 0.02)}
          ${sliderHtml("Порог гор", "mountainThreshold", "mountainThreshold", c.mountainThreshold, -0.2, 1.2, 0.02)}
        </details>
      </div>
    `;

    const updRadiusHint = () => {
      const d = Math.round(c.islandRadius * 2);
      const ch = Math.ceil(d / 16);
      $("radiusHint").textContent = `Диаметр континента: ${d}×${d} тайлов (~${ch}×${ch} чанков 16×16).`;
    };
    updRadiusHint();
    renderCoastDiagram($("coastDiagram"));

    host.querySelectorAll("[data-rpreset]").forEach((btn) => {
      btn.onclick = () => {
        c.islandRadius = Number(btn.dataset.rpreset);
        host.querySelector('[data-sr="islandRadius"]').value = c.islandRadius;
        host.querySelector('[data-sn="islandRadius"]').value = c.islandRadius;
        setDirty(true);
        updRadiusHint();
        fitContinent();
      };
    });

    [
      ["islandRadius", false, updRadiusHint],
      ["islandCoastWidth", false],
      ["continentEllipticity", false],
      ["continentPeninsulaStrength", false],
      ["continentBayDepth", false],
      ["continentDetailAmplitude", false],
      ["islandWarpAmplitude", false],
      ["islandWarpFrequency", false],
      ["coastBandNoiseFrequency", false],
      ["biomeDiffusionRadiusTiles", false],
      ["biomeDiffusionStrength", false],
      ["biomeDiffusionNoiseFrequency", false],
      ["continentalFrequency", false],
      ["elevationFrequency", false],
      ["elevationOctaves", true],
      ["temperatureFrequency", false],
      ["humidityFrequency", false],
      ["tempVeryColdMax", false],
      ["tempColdMax", false],
      ["tempNormalMax", false],
      ["tempWarmMax", false],
      ["hillsThreshold", false],
      ["mountainThreshold", false]
    ].forEach(([k, isInt, cb]) => bindSliderPair(host, k, c, k, { isInt, onChange: cb }));

    host.querySelectorAll("[data-in]").forEach((inp) => {
      const k = inp.dataset.in;
      inp.addEventListener("input", () => {
        c[k] = parseInt(inp.value, 10) || 0;
        setDirty(true);
        renderCoastDiagram($("coastDiagram"));
        scheduleRender(85);
      });
    });

    makeBinding(host, '[data-cb="enableFeatures"]', c, "enableFeatures", { isBool: true });
    bindLayerControls(host);
    applyCollapsibleSections(host, "world");
  }

  function renderRiversTab() {
    const c = app.config;
    const host = $("tab-rivers");
    const riversOn = !!c.enableRivers;
    const roadsOn = !!c.enableRoads;
    const bridgesOn = !!c.enableBridges;
    const onlyRoadsOrMarkers = c.bridgesOnlyOnRoadsOrMarkers ?? true;
    host.innerHTML = `
      <div class="section">
        <div class="section-title">Водные преграды (реки и озёра)</div>
        ${checkHtml("Процедурный генератор рек", "enableRivers", "enableRivers", riversOn)}
        ${sliderHtml("Отступ от статик-зон", "riverStaticChunkPadding", "riverStaticChunkPadding", c.riverStaticChunkPadding, 0, 24, 0.5)}
        ${intPairHtml("Берег водоёмов (рек и озёр)", "riverBeachMinTiles", c.riverBeachMinTiles, "riverBeachMaxTiles", c.riverBeachMaxTiles, "min", "max", 0, 8)}
        ${intPairHtml("Мелководье водоёмов (рек и озёр)", "riverShallowMinTiles", c.riverShallowMinTiles, "riverShallowMaxTiles", c.riverShallowMaxTiles, "min", "max", 0, 8)}
        ${riversOn ? `
          ${sliderHtml("Число процедурных рек", "proceduralRiverCount", "proceduralRiverCount", c.proceduralRiverCount, 0, 14, 1)}
          ${sliderHtml("Мин. ширина реки", "riverMinWidth", "riverMinWidth", c.riverMinWidth, 4, 24, 0.5)}
          ${sliderHtml("Макс. ширина реки", "riverMaxWidth", "riverMaxWidth", c.riverMaxWidth, 4, 32, 0.5)}
          ${sliderHtml("Извилистость (меандры)", "riverMeanderStrength", "riverMeanderStrength", c.riverMeanderStrength, 0, 2, 0.05)}
          ${sliderHtml("Частота шума рек", "riverFrequency", "riverFrequency", c.riverFrequency, 0.0005, 0.01, 0.0002)}
          ${sliderHtml("Порог хребта реки", "riverRidgeThreshold", "riverRidgeThreshold", c.riverRidgeThreshold, 0.7, 0.99, 0.005)}
        ` : `<p class="hint">Процедурные реки выключены — используйте маску воды ниже (инструменты 🖌 и 〰 слева от карты).</p>`}
      </div>

      ${renderLayerCardHtml("river")}

      <div class="section">
        <div class="section-title">Дороги</div>
        ${checkHtml("Включить дороги по точкам", "enableRoads", "enableRoads", roadsOn)}
        <div class="field">
          <div class="field-label"><span>Цвет дороги (превью)</span><code>roadColorHex</code></div>
          <div class="color-hex-row">
            <input type="color" id="roadColorPick" value="${esc(app.roadColorHex || "#74563a")}" />
            <input type="text" id="roadColorHexInp" value="${esc(app.roadColorHex || "#74563a")}" placeholder="#74563a" />
            <button class="btn btn-xs" id="btnResetRoadColor" type="button" title="Сбросить цвет на стандартный">↺</button>
          </div>
        </div>
        ${roadsOn ? `
          ${sliderHtml("Ширина дороги", "roadWidth", "roadWidth", c.roadWidth, 1, 10, 0.2)}
          ${sliderHtml("Амплитуда изгиба дороги", "roadWarpAmplitude", "roadWarpAmplitude", c.roadWarpAmplitude, 0, 60, 1)}
          ${sliderHtml("Частота изгиба дороги", "roadWarpFrequency", "roadWarpFrequency", c.roadWarpFrequency, 0.002, 0.06, 0.001)}
        ` : `<p class="hint">Включите для дорог между точками или рисуйте маску дорог ниже (инструменты 🖌 и ═ слева).</p>`}
        <details class="proto-details">
          <summary>Прототипы SS14 (тайлы дорог по умолчанию)</summary>
          <div class="field">
            <div class="field-label"><span>Тайл дороги</span><code>roadTile</code></div>
            <div class="tile-input-row">
              <input type="text" data-tx="roadTile" value="${esc(c.roadTile)}" />
              <input type="color" class="color-mini" data-tc-tile="${esc(c.roadTile)}" value="${esc(tilePreviewColor(c.roadTile))}" title="Цвет ${esc(c.roadTile)} в режиме «Тайлы SS14»" />
            </div>
          </div>
          <div class="field">
            <div class="field-label"><span>Тайл края дороги</span><code>roadEdgeTile</code></div>
            <div class="tile-input-row">
              <input type="text" data-tx="roadEdgeTile" value="${esc(c.roadEdgeTile)}" />
              <input type="color" class="color-mini" data-tc-tile="${esc(c.roadEdgeTile)}" value="${esc(tilePreviewColor(c.roadEdgeTile))}" title="Цвет ${esc(c.roadEdgeTile)} в режиме «Тайлы SS14»" />
            </div>
          </div>
        </details>
      </div>

      ${renderLayerCardHtml("road")}

      <div class="section">
        <div class="section-title">Мосты</div>
        ${checkHtml("Включить мосты", "enableBridges", "enableBridges", bridgesOn)}
        ${bridgesOn ? `
          ${checkHtml("Только по дорогам и маркерам", "bridgesOnlyOnRoadsOrMarkers", "bridgesOnlyOnRoadsOrMarkers", onlyRoadsOrMarkers)}
          ${sliderHtml("Ширина моста", "bridgeWidth", "bridgeWidth", c.bridgeWidth, 2, 10, 0.2)}
          ${!onlyRoadsOrMarkers ? `
            ${sliderHtml("Мин. дистанция (чанки)", "bridgeMinSpacingChunks", "bridgeMinSpacingChunks", c.bridgeMinSpacingChunks, 1, 20, 0.5)}
            ${sliderHtml("Сред. дистанция (чанки)", "bridgeAvgSpacingChunks", "bridgeAvgSpacingChunks", c.bridgeAvgSpacingChunks, 1, 24, 0.5)}
            ${sliderHtml("Макс. дистанция (чанки)", "bridgeMaxSpacingChunks", "bridgeMaxSpacingChunks", c.bridgeMaxSpacingChunks, 2, 32, 0.5)}
          ` : ""}
          ${sliderHtml("Макс. длина пролёта (т.)", "bridgeMaxSpanTiles", "bridgeMaxSpanTiles", c.bridgeMaxSpanTiles, 8, 64, 1)}
          ${sliderHtml("Кривизна центра (тайлы)", "bridgeCurvatureTiles", "bridgeCurvatureTiles", c.bridgeCurvatureTiles, 0, 6, 0.1)}
          ${sliderHtml("Шанс каменного моста", "stoneBridgeChance", "stoneBridgeChance", c.stoneBridgeChance, 0, 1, 0.05)}
          <p class="hint">Кликните любой авто-мост на карте инструментом <b>👆 Выбор</b>, чтобы изменить его материал, ширину, изгиб, поворот или скрыть.</p>
          <details class="proto-details">
            <summary>Прототипы SS14 (тайлы и перила мостов)</summary>
            <div class="field-row">
              ${textHtml("Дерево (тайл)", "woodBridgeTile", "woodBridgeTile", c.woodBridgeTile)}
              ${textHtml("Камень (тайл)", "stoneBridgeTile", "stoneBridgeTile", c.stoneBridgeTile)}
            </div>
            <div class="field-row">
              ${textHtml("Дерев. забор", "woodBridgeRailing", "woodBridgeRailing", c.woodBridgeRailing)}
              ${textHtml("Кам. забор", "stoneBridgeRailing", "stoneBridgeRailing", c.stoneBridgeRailing)}
            </div>
            <div class="field-row">
              ${textHtml("Дер. внешн. угол", "woodBridgeOuterCornerRailing", "woodBridgeOuterCornerRailing", c.woodBridgeOuterCornerRailing)}
              ${textHtml("Кам. внешн. угол", "stoneBridgeOuterCornerRailing", "stoneBridgeOuterCornerRailing", c.stoneBridgeOuterCornerRailing)}
            </div>
            <div class="field-row">
              ${textHtml("Дер. малый угол", "woodBridgeCornerRailing", "woodBridgeCornerRailing", c.woodBridgeCornerRailing)}
              ${textHtml("Кам. малый угол", "stoneBridgeCornerRailing", "stoneBridgeCornerRailing", c.stoneBridgeCornerRailing)}
            </div>
            <div class="field-row">
              ${textHtml("Подложка забора", "bridgeRailingUnderlayEntity", "bridgeRailingUnderlayEntity", c.bridgeRailingUnderlayEntity)}
              ${textHtml("Дно у края моста", "bridgeWaterEdgeTile", "bridgeWaterEdgeTile", c.bridgeWaterEdgeTile)}
            </div>
          </details>
        ` : `<p class="hint">Мосты отключены.</p>`}
      </div>

      ${renderRoadNodesAndBridgesHtml()}
    `;

    makeBinding(host, '[data-cb="enableRivers"]', c, "enableRivers", { isBool: true, onChange: () => renderRiversTab() });
    makeBinding(host, '[data-cb="enableRoads"]', c, "enableRoads", { isBool: true, onChange: () => renderRiversTab() });
    makeBinding(host, '[data-cb="enableBridges"]', c, "enableBridges", { isBool: true, onChange: () => renderRiversTab() });
    makeBinding(host, '[data-cb="bridgesOnlyOnRoadsOrMarkers"]', c, "bridgesOnlyOnRoadsOrMarkers", { isBool: true, onChange: () => renderRiversTab() });

    [
      ["proceduralRiverCount", true], ["riverMinWidth", false], ["riverMaxWidth", false],
      ["riverMeanderStrength", false], ["riverStaticChunkPadding", false],
      ["riverFrequency", false], ["riverRidgeThreshold", false],
      ["roadWidth", false], ["roadWarpAmplitude", false], ["roadWarpFrequency", false],
      ["bridgeWidth", false], ["bridgeMinSpacingChunks", false], ["bridgeAvgSpacingChunks", false],
      ["bridgeMaxSpacingChunks", false], ["bridgeMaxSpanTiles", false],
      ["bridgeCurvatureTiles", false], ["stoneBridgeChance", false]
    ].forEach(([k, isInt]) => bindSliderPair(host, k, c, k, { isInt }));

    host.querySelectorAll("[data-in]").forEach((inp) => {
      const k = inp.dataset.in;
      inp.addEventListener("input", () => {
        c[k] = parseInt(inp.value, 10) || 0;
        setDirty(true);
        scheduleRender(85);
      });
    });

    host.querySelectorAll("[data-tx]").forEach((inp) => {
      const k = inp.dataset.tx;
      inp.addEventListener("input", () => {
        c[k] = inp.value;
        setDirty(true);
        scheduleRender(120);
      });
    });

    const rcPick = $("roadColorPick");
    const rcHex = $("roadColorHexInp");
    const applyRoadDefColor = (hex) => {
      if (!/^#[0-9a-fA-F]{3,6}$/.test(hex.trim())) return;
      const v = hex.trim();
      app.roadColorHex = v;
      if (c.roadTile) {
        app.tileColors = app.tileColors || {};
        app.tileColors[c.roadTile] = v;
      }
      if (rcPick) rcPick.value = v;
      if (rcHex) rcHex.value = v;
      setDirty(true, "Цвет дороги", "road_col");
      scheduleRender(40);
    };
    if (rcPick) rcPick.addEventListener("input", () => applyRoadDefColor(rcPick.value));
    if (rcHex) rcHex.addEventListener("input", () => applyRoadDefColor(rcHex.value));
    if ($("btnResetRoadColor")) {
      $("btnResetRoadColor").onclick = () => {
        app.roadColorHex = "#74563a";
        if (c.roadTile && app.tileColors) delete app.tileColors[c.roadTile];
        setDirty(true, "Сброс цвета дороги");
        renderRiversTab();
        scheduleRender(40);
      };
    }
    host.querySelectorAll("[data-tc-tile]").forEach((inp) => {
      const tid = inp.dataset.tcTile;
      if (!tid) return;
      inp.addEventListener("input", () => {
        app.tileColors = app.tileColors || {};
        app.tileColors[tid] = inp.value;
        setDirty(true, `Цвет тайла ${tid}`, `tcol:${tid}`);
        scheduleRender(40);
      });
    });

    bindLayerControls(host);
    bindRoadNodesAndBridges(host);
    applyCollapsibleSections(host, "rivers");
  }

  function renderBiomesTab() {
    const host = $("tab-biomes");
    const biomes = app.biomes;
    if (biomes.length === 0) {
      host.innerHTML = `<div class="section"><p class="hint">Биомы не загружены.</p></div>`;
      return;
    }
    const b = biomes[app.selectedBiomeIdx] || biomes[0];
    const bands = app.meta?.temperatureBands || ["VeryCold", "Cold", "Normal", "Warm", "VeryWarm"];
    const enumBiomes = getAllBiomeSlotIds();
    const curBindingEntry = Object.entries(app.config.biomes || {}).find(([, pid]) => pid === b.id);
    const curBindingEnum = curBindingEntry ? curBindingEntry[0] : "";
    const boundEnums = Object.keys(app.config.biomes || {});
    const unboundEnums = enumBiomes.filter((eb) => !(eb in (app.config.biomes || {})));
    const allTileIds = Array.from(new Set([
      ...Object.keys(app.defaultTileColors || {}),
      ...Object.keys(app.tileColors || {})
    ])).sort();
    const curBiomeColor = guessBiomeColor(b);

    host.innerHTML = `
      <div class="section">
        <div class="section-title">
          <span>Биомы (${biomes.length})</span>
          <button class="btn btn-xs" id="btnAddBiome">+ Биом</button>
        </div>
        <div class="biome-list">
          ${biomes.map((item, idx) => `
            <button class="biome-btn ${idx === app.selectedBiomeIdx ? "active" : ""}" data-bidx="${idx}" title="${esc(item.id)}">
              <span class="swatch" style="background:${guessBiomeColor(item)}"></span>
              <span style="overflow:hidden;text-overflow:ellipsis;white-space:nowrap">${esc(biomeDisplayName(item))}</span>
            </button>
          `).join("")}
        </div>
      </div>

      <div class="section">
        <div class="section-title">
          <span>${esc(biomeDisplayName(b))} <code style="font-weight:400;opacity:0.7;text-transform:none">${esc(b.id)}</code></span>
          <button class="btn btn-xs btn-danger" id="btnDelBiome">Удалить</button>
        </div>
        ${textHtml("Название в редакторе", "displayName", "displayName", b.displayName || "", biomeDisplayName(b))}
        <div class="field">
          <div class="field-label"><span>Цвет закраски биома</span><code>colorHex</code></div>
          <div class="color-hex-row">
            <input type="color" id="biomeColorPick" value="${esc(curBiomeColor)}" />
            <input type="text" id="biomeColorHex" value="${esc(b.colorHex || curBiomeColor)}" placeholder="#366c38" />
            <button class="btn btn-xs" id="btnResetBiomeColor" type="button" title="Сбросить цвет на стандартный">↺</button>
          </div>
        </div>
        <div class="field">
          <div class="field-label"><span>Слот генератора (быстрая привязка)</span><code>world_gen_configs.yml</code></div>
          <select id="biomeQuickSlot" class="select" style="width:100%">
            <option value="">— не привязан —</option>
            ${enumBiomes.map((eb) => `<option value="${eb}" ${curBindingEnum === eb ? "selected" : ""}>${esc(getSlotLabel(eb))} (${eb})${app.config.biomes[eb] && app.config.biomes[eb] !== b.id ? ` ← занят` : ""}</option>`).join("")}
          </select>
        </div>
        ${textHtml("ID биома (тех. ключ YAML)", "id", "id", b.id)}
        <div class="field">
          <div class="field-label"><span>Основной тайл (база)</span><code>tile</code></div>
          <div class="tile-input-row">
            <input type="text" data-tx="tile" value="${esc(b.tile)}" />
            <input type="color" class="color-mini" data-tc-tile="${esc(b.tile)}" value="${esc(tilePreviewColor(b.tile))}" title="Цвет тайла ${esc(b.tile)} в режиме «Тайлы SS14»" />
          </div>
        </div>
        <div class="field" style="margin-top:8px">
          <div class="field-label">
            <span>Вариации тайлов (${(b.tileVariants && b.tileVariants.length > 0) ? b.tileVariants.length : (b.variantTile ? 1 : 0)})</span>
            <button class="btn btn-xs" id="btnAddTileVariant">+ Вариация</button>
          </div>
          <div id="tileVariantsHint" class="hint"></div>
          <div id="tileVariantsList">
            ${(b.tileVariants && b.tileVariants.length > 0)
              ? b.tileVariants.map((tv, vi) => `
                <div class="feature-card" data-tvi="${vi}" style="padding:6px;margin-bottom:5px">
                  <div style="display:grid;grid-template-columns:1fr 24px 68px 24px;gap:5px;align-items:center">
                    <input type="text" data-tvk="tile" value="${esc(tv.tile)}" placeholder="Floor..." />
                    <input type="color" class="color-mini" data-tc-tile="${esc(tv.tile)}" value="${esc(tilePreviewColor(tv.tile))}" title="Цвет тайла ${esc(tv.tile)} в режиме «Тайлы SS14»" />
                    <input type="number" data-tvk="chance" min="0" max="1" step="0.02" value="${tv.chance}" title="Частота (0..1)" />
                    <button class="btn btn-xs btn-danger" data-del-tv="${vi}" title="Удалить">✕</button>
                  </div>
                </div>
              `).join("")
              : b.variantTile
                ? `
                <div class="feature-card" data-tvi-legacy="1" style="padding:6px;margin-bottom:5px">
                  <div style="display:grid;grid-template-columns:1fr 24px 68px 24px;gap:5px;align-items:center">
                    <input type="text" data-tx="variantTile" value="${esc(b.variantTile)}" placeholder="Floor..." />
                    <input type="color" class="color-mini" data-tc-tile="${esc(b.variantTile)}" value="${esc(tilePreviewColor(b.variantTile))}" title="Цвет тайла ${esc(b.variantTile)}" />
                    <input type="number" data-sn="variantChance" min="0" max="1" step="0.02" value="${b.variantChance ?? 0.35}" title="Частота (0..1)" />
                    <button class="btn btn-xs btn-danger" id="btnDelLegacyVar" title="Удалить">✕</button>
                  </div>
                  <input type="range" data-sr="variantChance" min="0" max="1" step="0.02" value="${b.variantChance ?? 0.35}" style="margin-top:4px" />
                </div>`
                : `<p class="hint subtle">Только основной тайл (100%). Нажмите «+ Вариация», чтобы добавить смесь тайлов.</p>`}
          </div>
        </div>
        <div class="field">
          <div class="field-label"><span>Температурный пояс</span><code>temperatureBand</code></div>
          <select id="biomeTempBand" class="select" style="width:100%">
            ${bands.map((tb) => `<option value="${tb}" ${b.temperatureBand === tb ? "selected" : ""}>${tb} (${TEMP_LABELS[tb] || tb})</option>`).join("")}
          </select>
        </div>
        ${checkHtml("Это вода", "isWater", "isWater", !!b.isWater)}
        <div class="field-row">
          ${textHtml("Вода (entity)", "waterEntity", "waterEntity", b.waterEntity || "", "пусто")}
          ${textHtml("Глуб. вода (entity)", "deepWaterEntity", "deepWaterEntity", b.deepWaterEntity || "", "пусто")}
        </div>
        <div class="field">
          <div class="field-label"><span>Тайл под глуб. водой</span><code>deepWaterTile</code></div>
          <div class="tile-input-row">
            <input type="text" data-tx="deepWaterTile" value="${esc(b.deepWaterTile || "")}" placeholder="InvisibleFloorSpace" />
            <input type="color" class="color-mini" data-tc-tile="${esc(b.deepWaterTile || "InvisibleFloorSpace")}" value="${esc(tilePreviewColor(b.deepWaterTile || "InvisibleFloorSpace"))}" title="Цвет тайла под глубокой водой" />
          </div>
        </div>
      </div>

      ${renderLayerCardHtml("biome")}

      <div class="section">
        <div class="section-title">
          <span>Слои берега (beachLayers)</span>
          <label class="check-row" style="padding:0;font-weight:400;text-transform:none">
            <input type="checkbox" id="cbBeachLayers" ${b.beachLayers ? "checked" : ""} /> Вкл.
          </label>
        </div>
        ${b.beachLayers ? `
          <div class="field-row">
            ${textHtml("Мелк. тайл", "shallowRiverTile", "bl_shallowRiverTile", b.beachLayers.shallowRiverTile)}
            ${textHtml("Мелк. entity", "shallowRiverEntity", "bl_shallowRiverEntity", b.beachLayers.shallowRiverEntity || "")}
          </div>
          <div class="field-row">
            ${textHtml("Глуб. тайл", "deepWaterTile", "bl_deepWaterTile", b.beachLayers.deepWaterTile)}
            ${textHtml("Глуб. entity", "deepWaterEntity", "bl_deepWaterEntity", b.beachLayers.deepWaterEntity || "")}
          </div>
          <div class="field-row">
            ${textHtml("Мелк. вода тайл", "shallowsWaterTile", "bl_shallowsWaterTile", b.beachLayers.shallowsWaterTile)}
            ${textHtml("Мелк. вода ent.", "shallowsWaterEntity", "bl_shallowsWaterEntity", b.beachLayers.shallowsWaterEntity || "")}
          </div>
          <div class="field-row">
            ${textHtml("Пустой край тайл", "shallowsEmptyTile", "bl_shallowsEmptyTile", b.beachLayers.shallowsEmptyTile)}
            ${textHtml("Пустой край ent.", "shallowsEmptyEntity", "bl_shallowsEmptyEntity", b.beachLayers.shallowsEmptyEntity || "")}
          </div>
        ` : `<p class="hint">Отключено. Включите только для пляжных биомов (<code>BiomeBeach</code>, <code>BiomeRockyBeach</code>).</p>`}
      </div>

      <div class="section">
        <div class="section-title">
          <span>Объекты биома (${b.features.length})</span>
          <button class="btn btn-xs" id="btnAddFeature">+ Правило</button>
        </div>
        ${b.features.length === 0
          ? `<p class="hint">Объекты не настроены (пустой <code>features: []</code>).</p>`
          : b.features.map((f, fi) => `
            <div class="feature-card" data-fi="${fi}">
              <div class="card-head">
                <span>${esc(f.id || "rule_" + (fi + 1))}</span>
                <button class="btn btn-xs btn-danger" data-del-feat="${fi}">✕</button>
              </div>
              <div class="field-row">
                <div class="field">
                  <div class="field-label"><span>ID правила</span></div>
                  <input type="text" data-fk="id" value="${esc(f.id)}" />
                </div>
                <div class="field">
                  <div class="field-label"><span>Шанс (0..1)</span></div>
                  <input type="number" data-fk="chance" step="0.005" min="0" max="1" value="${f.chance}" />
                </div>
              </div>
              <div class="field-row-3">
                <div class="field">
                  <div class="field-label"><span>cellSize</span></div>
                  <input type="number" data-fk="cellSize" min="1" max="32" value="${f.cellSize}" />
                </div>
                <div class="field">
                  <div class="field-label"><span>salt</span></div>
                  <input type="number" data-fk="salt" value="${f.salt}" />
                </div>
                <div class="field" style="display:flex;flex-direction:column;justify-content:center;gap:2px;font-size:10.5px">
                  <label><input type="checkbox" data-fk="blocksSpawn" ${f.blocksSpawn ? "checked" : ""} /> blocks</label>
                  <label><input type="checkbox" data-fk="randomRotation" ${f.randomRotation ? "checked" : ""} /> rotate</label>
                </div>
              </div>
              <div class="field">
                <div class="field-label"><span>Прототипы (по одному на строку)</span></div>
                <textarea rows="${Math.max(2, Math.min(6, f.prototypes.length + 1))}" data-fk="prototypes">${esc(f.prototypes.join("\n"))}</textarea>
              </div>
            </div>
          `).join("")}
      </div>

      <div class="section">
        <div class="section-title">
          <span>Слоты / enum (${enumBiomes.length}) и привязки (${boundEnums.length})</span>
        </div>
        <p class="hint">Базовые 15 слотов используются климатическим генератором; <b>пользовательские слоты</b> (byteId 16..254) сразу появляются в палитре кисти биомов и легенде.</p>
        ${boundEnums.length === 0 ? `<p class="hint subtle">Нет активных привязок.</p>` : ""}
        ${boundEnums.map((eb) => {
          const cs = findCustomSlot(eb);
          return `
          <div class="binding-row">
            <span style="font-size:11px;color:${cs ? "#ffd394" : "#b7c4d3"};overflow:hidden;text-overflow:ellipsis;white-space:nowrap" title="${eb}${cs ? ` (byteId=${cs.byteId})` : ""}">${cs ? "★ " : ""}${esc(getSlotLabel(eb))}</span>
            <select class="select" data-bmap="${eb}">
              ${biomes.map((item) => `<option value="${esc(item.id)}" ${app.config.biomes[eb] === item.id ? "selected" : ""}>${esc(biomeDisplayName(item))} (${esc(item.id)})</option>`).join("")}
            </select>
            <button class="btn btn-xs btn-danger" data-del-bmap="${eb}" type="button" title="Убрать привязку ${eb}">✕</button>
          </div>`;
        }).join("")}
        ${unboundEnums.length > 0 ? `
          <div class="binding-row" style="margin-top:8px;padding-top:6px;border-top:1px solid var(--border)">
            <select id="newBindEnum" class="select">
              ${unboundEnums.map((eb) => `<option value="${eb}">${esc(getSlotLabel(eb))}</option>`).join("")}
            </select>
            <select id="newBindBiome" class="select">
              ${biomes.map((item) => `<option value="${esc(item.id)}" ${item.id === b.id ? "selected" : ""}>${esc(biomeDisplayName(item))}</option>`).join("")}
            </select>
            <button class="btn btn-xs btn-primary" id="btnAddBinding" type="button" title="Добавить привязку">+</button>
          </div>
        ` : ""}
        <div style="margin-top:10px;padding-top:8px;border-top:1px solid var(--border)">
          <div class="field-label"><span>Пользовательские слоты (enum)</span><code>${(app.customBiomeSlots || []).length}</code></div>
          ${(app.customBiomeSlots || []).map((cs, ci) => `
            <div class="tile-color-row">
              <input type="color" class="color-mini" data-cs-col="${ci}" value="${esc(cs.hex || "#5be39d")}" title="Цвет слота в PNG biome_map" />
              <input type="text" data-cs-lbl="${ci}" value="${esc(cs.label || "")}" placeholder="Название слота" />
              <span style="font-family:var(--mono);font-size:10px;color:var(--muted)" title="${esc(cs.id)}">#${cs.byteId}</span>
              <button class="btn btn-xs btn-danger" data-cs-del="${ci}" type="button" title="Удалить слот ${esc(cs.id)}">✕</button>
            </div>
          `).join("")}
          <div class="tile-color-row" style="margin-top:6px">
            <input type="color" class="color-mini" id="newSlotColor" value="#c85be3" title="Цвет нового слота" />
            <input type="text" id="newSlotLabel" placeholder="Новый слот (напр. Вулкан)" />
            <span style="font-size:10px;color:var(--muted)">enum</span>
            <button class="btn btn-xs btn-primary" id="btnAddSlot" type="button" title="Создать новый слот">+</button>
          </div>
        </div>
      </div>

      <div class="section">
        <div class="section-title">
          <span>Цвета тайлов (палитра превью)</span>
        </div>
        <p class="hint">В режиме <b>«Тайлы SS14»</b> цвет задаётся таблицей (не случайно). Здесь можно переопределить цвет любого тайла.</p>
        ${allTileIds.map((tid) => {
          const isCustom = !!(app.tileColors && app.tileColors[tid]);
          const col = tilePreviewColor(tid);
          return `
            <div class="tile-color-row">
              <input type="color" class="color-mini" data-tpal-pick="${esc(tid)}" value="${esc(col)}" />
              <span style="font-family:var(--mono);font-size:10.5px;overflow:hidden;text-overflow:ellipsis;white-space:nowrap;color:${isCustom ? "#ffd394" : "#b7c4d3"}" title="${esc(tid)}">${esc(tid)}</span>
              <input type="text" data-tpal-hex="${esc(tid)}" value="${esc(col)}" style="font-family:var(--mono);font-size:10.5px" />
              <button class="btn btn-xs ${isCustom ? "btn-danger" : ""}" data-tpal-reset="${esc(tid)}" type="button" title="Сбросить/удалить" ${isCustom ? "" : "disabled"}>↺</button>
            </div>
          `;
        }).join("")}
        <div class="tile-color-row" style="margin-top:8px;padding-top:6px;border-top:1px solid var(--border)">
          <input type="color" class="color-mini" id="newTileColorPick" value="#7fb069" />
          <input type="text" id="newTileColorId" placeholder="ID тайла (напр. FloorMarble)" />
          <span style="font-size:10px;color:var(--muted)">новый</span>
          <button class="btn btn-xs btn-primary" id="btnAddTileColor" type="button">+</button>
        </div>
      </div>
    `;

    host.querySelectorAll("[data-bidx]").forEach((btn) => {
      btn.onclick = () => {
        app.selectedBiomeIdx = Number(btn.dataset.bidx);
        renderBiomesTab();
      };
    });

    $("btnAddBiome").onclick = () => {
      const n = biomes.length + 1;
      const id = `BiomeCustom${n}`;
      const freeEnum = enumBiomes.find((eb) => !(eb in (app.config.biomes || {})));
      const palettePick = ["#5be39d", "#e8a848", "#56d4ff", "#c586ff", "#ff7a98", "#8be05a"][n % 6];
      biomes.push({
        id,
        displayName: `Новый биом #${n}`,
        colorHex: palettePick,
        tile: "FloorPlanetGrass",
        variantTile: null,
        variantChance: 0.25,
        tileVariants: [],
        waterEntity: null,
        deepWaterTile: null,
        deepWaterEntity: null,
        isWater: false,
        temperatureBand: "Normal",
        beachLayers: null,
        features: []
      });
      if (freeEnum) {
        app.config.biomes[freeEnum] = id;
        showToast(`Создан «Новый биом #${n}» и привязан к слоту ${BIOME_LABELS[freeEnum] || freeEnum}.`, "ok", 2800);
      } else {
        showToast(`Создан «Новый биом #${n}». Выберите слот генератора в его карточке.`, "ok", 2800);
      }
      app.selectedBiomeIdx = biomes.length - 1;
      setDirty(true, "Создание биома");
      renderBiomesTab();
      updateLegend();
      scheduleRender(80);
    };

    $("btnDelBiome").onclick = () => {
      if (biomes.length <= 1) return;
      if (!confirm(`Удалить биом «${biomeDisplayName(b)}» (${b.id})?`)) return;
      const removedId = b.id;
      for (const k of Object.keys(app.config.biomes || {})) {
        if (app.config.biomes[k] === removedId) delete app.config.biomes[k];
      }
      biomes.splice(app.selectedBiomeIdx, 1);
      app.selectedBiomeIdx = Math.max(0, app.selectedBiomeIdx - 1);
      setDirty(true, "Удаление биома");
      renderBiomesTab();
      updateLegend();
      scheduleRender(80);
    };

    const nameInp = host.querySelector('[data-tx="displayName"]');
    if (nameInp) {
      nameInp.addEventListener("input", () => {
        b.displayName = nameInp.value;
        const activeBtn = host.querySelector(`.biome-btn[data-bidx="${app.selectedBiomeIdx}"] span:last-child`);
        if (activeBtn) activeBtn.textContent = biomeDisplayName(b);
        setDirty(true, "Название биома", `bname:${b.id}`);
        updateLegend();
      });
    }

    const colPick = $("biomeColorPick");
    const colHex = $("biomeColorHex");
    const applyBiomeColor = (hex) => {
      if (!/^#[0-9a-fA-F]{3,6}$/.test(hex.trim())) return;
      b.colorHex = hex.trim();
      colPick.value = hex.trim();
      colHex.value = hex.trim();
      const sw = host.querySelector(`.biome-btn[data-bidx="${app.selectedBiomeIdx}"] .swatch`);
      if (sw) sw.style.background = hex.trim();
      setDirty(true, "Цвет биома", `bcol:${b.id}`);
      updateLegend();
      scheduleRender(40);
    };
    if (colPick) colPick.addEventListener("input", () => applyBiomeColor(colPick.value));
    if (colHex) colHex.addEventListener("input", () => applyBiomeColor(colHex.value));
    if ($("btnResetBiomeColor")) {
      $("btnResetBiomeColor").onclick = () => {
        b.colorHex = null;
        const def = guessBiomeColor(b);
        colPick.value = def;
        colHex.value = def;
        setDirty(true, "Сброс цвета биома");
        renderBiomesTab();
        updateLegend();
        scheduleRender(40);
      };
    }

    if ($("biomeQuickSlot")) {
      $("biomeQuickSlot").addEventListener("change", (e) => {
        const chosen = e.target.value;
        for (const k of Object.keys(app.config.biomes || {})) {
          if (app.config.biomes[k] === b.id && k !== chosen) delete app.config.biomes[k];
        }
        if (chosen) app.config.biomes[chosen] = b.id;
        setDirty(true, "Привязка биома к слоту");
        renderBiomesTab();
        updateLegend();
        scheduleRender(60);
      });
    }

    host.querySelectorAll("[data-tc-tile]").forEach((inp) => {
      const tid = inp.dataset.tcTile;
      if (!tid) return;
      inp.addEventListener("input", () => {
        app.tileColors = app.tileColors || {};
        app.tileColors[tid] = inp.value;
        setDirty(true, `Цвет тайла ${tid}`, `tcol:${tid}`);
        updateLegend();
        scheduleRender(40);
      });
    });

    const idInp = host.querySelector('[data-tx="id"]');
    idInp.addEventListener("input", () => {
      const oldId = b.id;
      const newId = idInp.value;
      b.id = newId;
      for (const k of Object.keys(app.config.biomes)) {
        if (app.config.biomes[k] === oldId) app.config.biomes[k] = newId;
      }
      setDirty(true);
      scheduleRender(120);
    });

    makeBinding(host, '[data-tx="tile"]', b, "tile");
    const updTileVarHint = () => {
      const hintEl = $("tileVariantsHint");
      if (!hintEl) return;
      const list = b.tileVariants || [];
      if (list.length === 0) {
        if (b.variantTile) {
          const pctV = Math.round(Math.max(0, Math.min(1, b.variantChance ?? 0.35)) * 100);
          hintEl.textContent = `База: ${100 - pctV}% | ${b.variantTile}: ${pctV}%. Нажмите «+ Вариация», чтобы добавить ещё тайлы.`;
        } else {
          hintEl.textContent = `100% базовый тайл. Нажмите «+ Вариация», чтобы добавить сколько угодно вариаций.`;
        }
        return;
      }
      const sum = list.reduce((s, v) => s + Math.max(0, Number(v.chance) || 0), 0);
      if (sum <= 1.0001) {
        hintEl.textContent = `Вариации: ${Math.round(sum * 100)}% | Остаток базового тайла: ${Math.max(0, Math.round((1 - sum) * 100))}%.`;
      } else {
        hintEl.textContent = `Сумма ${sum.toFixed(2)} > 1.0 — частоты будут автоматически нормализованы как веса (базовый тайл 0%).`;
      }
    };
    updTileVarHint();

    $("btnAddTileVariant").onclick = () => {
      if (!Array.isArray(b.tileVariants)) b.tileVariants = [];
      // Seamlessly migrate legacy single variantTile into the multi-variant list.
      if (b.tileVariants.length === 0 && b.variantTile) {
        b.tileVariants.push({ tile: b.variantTile, chance: b.variantChance ?? 0.35 });
        b.variantTile = null;
      }
      b.tileVariants.push({ tile: b.tile || "FloorPlanetGrass", chance: 0.15 });
      setDirty(true);
      renderBiomesTab();
      scheduleRender(80);
    };

    if (b.tileVariants && b.tileVariants.length > 0) {
      host.querySelectorAll("[data-del-tv]").forEach((btn) => {
        btn.onclick = () => {
          b.tileVariants.splice(Number(btn.dataset.delTv), 1);
          setDirty(true);
          renderBiomesTab();
          scheduleRender(80);
        };
      });
      host.querySelectorAll("[data-tvi]").forEach((card) => {
        const tv = b.tileVariants[Number(card.dataset.tvi)];
        makeBinding(card, '[data-tvk="tile"]', tv, "tile", { onChange: updTileVarHint });
        makeBinding(card, '[data-tvk="chance"]', tv, "chance", { isFloat: true, onChange: updTileVarHint });
      });
    } else if (b.variantTile) {
      makeBinding(host, '[data-tx="variantTile"]', b, "variantTile", { nullable: true, onChange: updTileVarHint });
      bindSliderPair(host, "variantChance", b, "variantChance", { isInt: false, onChange: updTileVarHint });
      if ($("btnDelLegacyVar")) {
        $("btnDelLegacyVar").onclick = () => {
          b.variantTile = null;
          setDirty(true);
          renderBiomesTab();
          scheduleRender(80);
        };
      }
    }
    makeBinding(host, "#biomeTempBand", b, "temperatureBand");
    makeBinding(host, '[data-cb="isWater"]', b, "isWater", { isBool: true });
    makeBinding(host, '[data-tx="waterEntity"]', b, "waterEntity", { nullable: true });
    makeBinding(host, '[data-tx="deepWaterEntity"]', b, "deepWaterEntity", { nullable: true });
    makeBinding(host, '[data-tx="deepWaterTile"]', b, "deepWaterTile", { nullable: true });

    $("cbBeachLayers").addEventListener("change", (e) => {
      b.beachLayers = e.target.checked
        ? {
            shallowRiverTile: "FloorDesert",
            shallowRiverEntity: "FloorWaterEntity",
            deepWaterTile: "InvisibleFloorSpace",
            deepWaterEntity: "MedievalWaterDeepDarkEntity",
            shallowsWaterTile: "InvisibleFloorSpace",
            shallowsWaterEntity: "MedievalWaterDeepDarkEntity",
            shallowsEmptyTile: "InvisibleFloorSpace",
            shallowsEmptyEntity: null
          }
        : null;
      setDirty(true);
      renderBiomesTab();
      scheduleRender(80);
    });

    if (b.beachLayers) {
      [
        ["shallowRiverTile", false], ["shallowRiverEntity", true],
        ["deepWaterTile", false], ["deepWaterEntity", true],
        ["shallowsWaterTile", false], ["shallowsWaterEntity", true],
        ["shallowsEmptyTile", false], ["shallowsEmptyEntity", true]
      ].forEach(([k, nullable]) => {
        makeBinding(host, `[data-tx="bl_${k}"]`, b.beachLayers, k, { nullable });
      });
    }

    $("btnAddFeature").onclick = () => {
      b.features.push({
        id: `${b.id.toLowerCase()}_rule_${b.features.length + 1}`,
        prototypes: ["MedievalFloraTree01"],
        chance: 0.12,
        cellSize: 4,
        blocksSpawn: true,
        randomRotation: true,
        salt: b.features.length + 1
      });
      setDirty(true);
      renderBiomesTab();
      scheduleRender(80);
    };

    host.querySelectorAll("[data-del-feat]").forEach((btn) => {
      btn.onclick = () => {
        b.features.splice(Number(btn.dataset.delFeat), 1);
        setDirty(true);
        renderBiomesTab();
        scheduleRender(80);
      };
    });

    host.querySelectorAll(".feature-card").forEach((card) => {
      const f = b.features[Number(card.dataset.fi)];
      makeBinding(card, '[data-fk="id"]', f, "id");
      makeBinding(card, '[data-fk="chance"]', f, "chance", { isFloat: true });
      makeBinding(card, '[data-fk="cellSize"]', f, "cellSize", { isInt: true });
      makeBinding(card, '[data-fk="salt"]', f, "salt", { isInt: true });
      makeBinding(card, '[data-fk="blocksSpawn"]', f, "blocksSpawn", { isBool: true });
      makeBinding(card, '[data-fk="randomRotation"]', f, "randomRotation", { isBool: true });
      const ta = card.querySelector('[data-fk="prototypes"]');
      ta.addEventListener("input", () => {
        f.prototypes = ta.value.split(/\r?\n/).map((s) => s.trim()).filter(Boolean);
        setDirty(true);
        scheduleRender(120);
      });
    });

    host.querySelectorAll("[data-bmap]").forEach((sel) => {
      sel.addEventListener("change", () => {
        app.config.biomes[sel.dataset.bmap] = sel.value;
        setDirty(true, "Изменение привязки биома");
        renderBiomesTab();
        updateLegend();
        scheduleRender(80);
      });
    });
    host.querySelectorAll("[data-del-bmap]").forEach((btn) => {
      btn.onclick = () => {
        delete app.config.biomes[btn.dataset.delBmap];
        setDirty(true, "Удаление привязки биома");
        renderBiomesTab();
        updateLegend();
        scheduleRender(80);
      };
    });
    if ($("btnAddBinding")) {
      $("btnAddBinding").onclick = () => {
        const eb = $("newBindEnum")?.value;
        const pid = $("newBindBiome")?.value;
        if (!eb || !pid) return;
        app.config.biomes[eb] = pid;
        setDirty(true, "Добавление привязки биома");
        renderBiomesTab();
        updateLegend();
        scheduleRender(80);
      };
    }

    if ($("btnAddSlot")) {
      $("btnAddSlot").onclick = () => {
        const lbl = ($("newSlotLabel")?.value || "").trim() || `Слот ${(app.customBiomeSlots || []).length + 1}`;
        const hex = $("newSlotColor")?.value || "#c85be3";
        app.customBiomeSlots = app.customBiomeSlots || [];
        const used = new Set(app.customBiomeSlots.map((s) => s.byteId));
        let nextByte = 16;
        while (used.has(nextByte) && nextByte < 254) nextByte++;
        if (nextByte >= 254) {
          showToast("Достигнут лимит пользовательских слотов (238).", "error");
          return;
        }
        const id = `Custom_${nextByte}`;
        app.customBiomeSlots.push({ id, byteId: nextByte, label: lbl, hex });
        if (b && b.id) app.config.biomes[id] = b.id;
        setDirty(true, `Добавлен слот «${lbl}»`);
        renderBiomesTab();
        renderMapsTab();
        updateLegend();
        scheduleRender(80);
        showToast(`Создан слот «${lbl}» (#${nextByte}) — уже доступен в кисти биомов!`, "ok", 2800);
      };
    }
    host.querySelectorAll("[data-cs-col]").forEach((inp) => {
      const idx = Number(inp.dataset.csCol);
      inp.addEventListener("input", () => {
        const cs = app.customBiomeSlots?.[idx];
        if (!cs) return;
        cs.hex = inp.value;
        setDirty(true, `Цвет слота ${cs.label}`, `cscol:${cs.id}`);
        renderMapsTab();
        updateLegend();
        scheduleRender(60);
      });
    });
    host.querySelectorAll("[data-cs-lbl]").forEach((inp) => {
      const idx = Number(inp.dataset.csLbl);
      inp.addEventListener("input", () => {
        const cs = app.customBiomeSlots?.[idx];
        if (!cs) return;
        cs.label = inp.value;
        setDirty(true, `Название слота ${cs.id}`, `cslbl:${cs.id}`);
        updateLegend();
      });
    });
    host.querySelectorAll("[data-cs-del]").forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.csDel);
        const cs = app.customBiomeSlots?.[idx];
        if (!cs) return;
        if (!confirm(`Удалить слот «${cs.label || cs.id}» (#${cs.byteId})?`)) return;
        delete app.config.biomes[cs.id];
        app.customBiomeSlots.splice(idx, 1);
        setDirty(true, `Удаление слота ${cs.label || cs.id}`);
        renderBiomesTab();
        renderMapsTab();
        updateLegend();
        scheduleRender(80);
      };
    });

    host.querySelectorAll("[data-tpal-pick]").forEach((inp) => {
      const tid = inp.dataset.tpalPick;
      inp.addEventListener("input", () => {
        app.tileColors = app.tileColors || {};
        app.tileColors[tid] = inp.value;
        const hexInp = host.querySelector(`[data-tpal-hex="${CSS.escape(tid)}"]`);
        if (hexInp) hexInp.value = inp.value;
        setDirty(true, `Цвет тайла ${tid}`, `tcol:${tid}`);
        updateLegend();
        scheduleRender(40);
      });
    });
    host.querySelectorAll("[data-tpal-hex]").forEach((inp) => {
      const tid = inp.dataset.tpalHex;
      inp.addEventListener("input", () => {
        if (!/^#[0-9a-fA-F]{3,6}$/.test(inp.value.trim())) return;
        app.tileColors = app.tileColors || {};
        app.tileColors[tid] = inp.value.trim();
        const pk = host.querySelector(`[data-tpal-pick="${CSS.escape(tid)}"]`);
        if (pk) pk.value = inp.value.trim();
        setDirty(true, `Цвет тайла ${tid}`, `tcol:${tid}`);
        updateLegend();
        scheduleRender(40);
      });
    });
    host.querySelectorAll("[data-tpal-reset]").forEach((btn) => {
      btn.onclick = () => {
        const tid = btn.dataset.tpalReset;
        if (app.tileColors) delete app.tileColors[tid];
        setDirty(true, `Сброс цвета тайла ${tid}`);
        renderBiomesTab();
        updateLegend();
        scheduleRender(40);
      };
    });
    if ($("btnAddTileColor")) {
      $("btnAddTileColor").onclick = () => {
        const tid = ($("newTileColorId")?.value || "").trim();
        const col = $("newTileColorPick")?.value || "#7fb069";
        if (!tid) return;
        app.tileColors = app.tileColors || {};
        app.tileColors[tid] = col;
        setDirty(true, `Новый цвет тайла ${tid}`);
        renderBiomesTab();
        updateLegend();
        scheduleRender(40);
      };
    }

    bindLayerControls(host);
    applyCollapsibleSections(host, "biomes");
  }

  function getMapWorldRadius() {
    if (app.frameStats?.maxLandRadius > 8) return app.frameStats.maxLandRadius;
    const c = app.config || {};
    const outer = (c.coastSandWaterMaxTiles || 0) + (c.coastDeepSeabedTiles || 0) +
                  (c.coastShallowsWaterTiles || 0) + (c.coastShallowsEmptyTiles || 0);
    return Math.max(12, (Number(c.islandRadius) || 768) - outer - 1);
  }

  const AMB_COLORS = ["#5be39d", "#56d4ff", "#e8a848", "#c586ff", "#ff7a98", "#8be05a", "#ffd85a", "#66a8ff"];

  function isAmbientLayer(layer) {
    return typeof layer === "string" && layer.startsWith("ambient:");
  }

  function ambientIdOf(layer) {
    return isAmbientLayer(layer) ? layer.slice("ambient:".length) : "";
  }

  function getAmbientLayerCfg(id) {
    return (app.config?.ambientLayers || []).find((a) => a.id === id) || null;
  }

  function hexToRgb(hex) {
    const h = String(hex || "#5be39d").replace("#", "").trim();
    if (h.length === 3) {
      return {
        r: parseInt(h[0] + h[0], 16) || 91,
        g: parseInt(h[1] + h[1], 16) || 227,
        b: parseInt(h[2] + h[2], 16) || 157
      };
    }
    const n = parseInt(h.padEnd(6, "0").slice(0, 6), 16);
    if (Number.isNaN(n)) return { r: 91, g: 227, b: 157 };
    return { r: (n >> 16) & 255, g: (n >> 8) & 255, b: n & 255 };
  }

  function getMapCanvas(layer) {
    if (isAmbientLayer(layer)) {
      const id = ambientIdOf(layer);
      if (!app.ambientCanvases[id]) app.ambientCanvases[id] = document.createElement("canvas");
      return app.ambientCanvases[id];
    }
    return app.mapCanvases[layer];
  }

  function isMapActive(layer) {
    return !!app.mapActive[layer];
  }

  function setMapActive(layer, active) {
    app.mapActive[layer] = !!active;
  }

  function getMapUndo(layer) {
    if (!app.mapUndo[layer]) app.mapUndo[layer] = [];
    return app.mapUndo[layer];
  }

  function setMapUndo(layer, stack) {
    app.mapUndo[layer] = stack;
  }

  function invalidateAmbientTint(id) {
    if (app.ambientTintCache[id]) app.ambientTintCache[id].dirty = true;
  }

  function getAmbientTintCanvas(id, colorHex) {
    const src = app.ambientCanvases[id];
    if (!src || src.width === 0 || src.height === 0) return null;
    let entry = app.ambientTintCache[id];
    if (entry && !entry.dirty && entry.colorHex === colorHex && entry.canvas.width === src.width && entry.canvas.height === src.height) {
      return entry.canvas;
    }
    if (!entry) {
      entry = { canvas: document.createElement("canvas"), colorHex, dirty: true };
      app.ambientTintCache[id] = entry;
    }
    const w = src.width, h = src.height;
    entry.canvas.width = w;
    entry.canvas.height = h;
    const rgb = hexToRgb(colorHex);
    const sImg = src.getContext("2d").getImageData(0, 0, w, h);
    const tCtx = entry.canvas.getContext("2d");
    const dImg = tCtx.createImageData(w, h);
    const sd = sImg.data, dd = dImg.data;
    for (let i = 0; i < sd.length; i += 4) {
      const a = sd[i];
      if (a < 8) continue;
      dd[i] = rgb.r;
      dd[i + 1] = rgb.g;
      dd[i + 2] = rgb.b;
      dd[i + 3] = a;
    }
    tCtx.putImageData(dImg, 0, 0);
    entry.colorHex = colorHex;
    entry.dirty = false;
    return entry.canvas;
  }

  async function syncMapCanvasFromServer(layer, meta) {
    const info = isAmbientLayer(layer)
      ? meta?.ambient?.[ambientIdOf(layer)]
      : meta?.[layer];
    const mc = getMapCanvas(layer);
    if (!info || !info.active) {
      setMapActive(layer, false);
      setMapUndo(layer, []);
      if (isAmbientLayer(layer)) invalidateAmbientTint(ambientIdOf(layer));
      return;
    }
    const res = await fetch(`/api/maps/image?layer=${encodeURIComponent(layer)}&t=${Date.now()}`);
    if (res.status === 204 || !res.ok) {
      setMapActive(layer, false);
      return;
    }
    const blob = await res.blob();
    const bmp = await createImageBitmap(blob);
    mc.width = bmp.width;
    mc.height = bmp.height;
    const ctx = mc.getContext("2d");
    ctx.clearRect(0, 0, mc.width, mc.height);
    ctx.drawImage(bmp, 0, 0);
    bmp.close();
    setMapActive(layer, true);
    if (isAmbientLayer(layer)) invalidateAmbientTint(ambientIdOf(layer));
  }

  async function syncAllMapCanvasesFromServer(meta) {
    const jobs = [
      syncMapCanvasFromServer("continent", meta),
      syncMapCanvasFromServer("height", meta),
      syncMapCanvasFromServer("biome", meta),
      syncMapCanvasFromServer("river", meta),
      syncMapCanvasFromServer("road", meta)
    ];
    for (const al of (app.config?.ambientLayers || [])) {
      if (al?.id) jobs.push(syncMapCanvasFromServer(`ambient:${al.id}`, meta));
    }
    await Promise.all(jobs);
  }

  function ensureLayerCanvas(layer, size = 512) {
    const mc = getMapCanvas(layer);
    if (isMapActive(layer) && mc.width > 0) return mc;
    mc.width = size;
    mc.height = size;
    const ctx = mc.getContext("2d");
    if (layer === "continent" || layer === "river" || layer === "road" || isAmbientLayer(layer)) {
      ctx.fillStyle = "#000000";
      ctx.fillRect(0, 0, size, size);
    } else if (layer === "height") {
      ctx.fillStyle = "#808080";
      ctx.fillRect(0, 0, size, size);
    } else {
      ctx.clearRect(0, 0, size, size);
    }
    setMapActive(layer, true);
    setMapUndo(layer, []);
    if (isAmbientLayer(layer)) invalidateAmbientTint(ambientIdOf(layer));
    return mc;
  }

  function pushUndoSnapshot(layer) {
    const mc = getMapCanvas(layer);
    if (!isMapActive(layer) || mc.width === 0) return;
    const stack = getMapUndo(layer);
    const snap = mc.getContext("2d").getImageData(0, 0, mc.width, mc.height);
    stack.push(snap);
    if (stack.length > 12) stack.shift();
  }

  async function undoBrush() {
    const layer = app.brush.layer;
    const stack = getMapUndo(layer);
    if (!stack || stack.length === 0) {
      showToast("Нечего отменять в этом слое.", "warn", 1800);
      return;
    }
    const snap = stack.pop();
    const mc = getMapCanvas(layer);
    mc.width = snap.width;
    mc.height = snap.height;
    mc.getContext("2d").putImageData(snap, 0, 0);
    if (isAmbientLayer(layer)) invalidateAmbientTint(ambientIdOf(layer));
    await commitMapCanvas(layer);
    showToast("Шаг кисти отменён.", "ok", 1600);
  }

  async function commitMapCanvas(layer, skipHistory = false) {
    const mc = getMapCanvas(layer);
    if (!isMapActive(layer) || mc.width === 0) return;
    const dataUrl = mc.toDataURL("image/png");
    try {
      const res = await apiPost("/api/maps/set", { layer, pngBase64: dataUrl, roadTypes: layer === "road" ? app.roadTypes : undefined });
      app.mapsMeta = res.maps;
      if (!skipHistory) {
        app.dirty = true;
        $("dirtyBadge").classList.toggle("hidden", false);
      }
      scheduleRender(15);
    } catch (err) {
      showToast("Ошибка применения карты: " + err.message, "error");
    }
  }

  async function uploadMapFile(layer, file) {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = async () => {
      try {
        const res = await apiPost("/api/maps/set", { layer, pngBase64: reader.result, roadTypes: layer === "road" ? app.roadTypes : undefined });
        app.mapsMeta = res.maps;
        await syncMapCanvasFromServer(layer, res.maps);
        setDirty(true);
        renderMapsTab();
        scheduleRender(15);
        showToast(`PNG загружен в слой «${layer}».`, "ok", 2600);
      } catch (err) {
        showToast("Ошибка загрузки PNG: " + err.message, "error");
      }
    };
    reader.readAsDataURL(file);
  }

  async function captureProceduralLayer(layer, size = null) {
    const capSize = size || app.captureSize || 512;
    const beforeImg = captureLayerImageData(layer);
    try {
      const res = await apiPost("/api/maps/capture", {
        layer,
        size: capSize,
        config: app.config,
        biomes: app.biomes,
        seed: app.seed,
        staticBoxes: app.staticBoxes,
        riverAnchors: app.riverAnchors,
        poiPresets: app.poiPresets
      });
      app.mapsMeta = res.maps;
      await syncMapCanvasFromServer(layer, res.maps);
      recordMapChange(layer, `Захват слоя [${layer}]`, beforeImg, captureLayerImageData(layer));
      app.dirty = true;
      $("dirtyBadge").classList.toggle("hidden", false);
      renderMapsTab();
      scheduleRender(15);
      showToast(`Слой «${layer}» заполнен из генератора (${capSize}×${capSize}).`, "ok", 2600);
    } catch (err) {
      showToast("Ошибка захвата: " + err.message, "error");
    }
  }

  async function clearMapLayer(layer) {
    const beforeImg = captureLayerImageData(layer);
    try {
      const res = await apiPost("/api/maps/clear", { layer });
      app.mapsMeta = res.maps;
      setMapActive(layer, false);
      setMapUndo(layer, []);
      if (layer === "continent") app.config.continentMaskPath = null;
      if (layer === "height") app.config.heightmapPath = null;
      if (layer === "biome") app.config.biomeMapPath = null;
      if (layer === "river") app.config.riverMaskPath = null;
      if (layer === "road") app.config.roadMaskPath = null;
      if (isAmbientLayer(layer)) {
        const cfg = getAmbientLayerCfg(ambientIdOf(layer));
        if (cfg) cfg.maskPath = null;
        invalidateAmbientTint(ambientIdOf(layer));
      }
      recordMapChange(layer, `Очистка слоя [${layer}]`, beforeImg, null);
      app.dirty = true;
      $("dirtyBadge").classList.toggle("hidden", false);
      renderMapsTab();
      scheduleRender(15);
      showToast(`Слой «${layer}» очищен.`, "ok", 2000);
    } catch (err) {
      showToast("Ошибка очистки: " + err.message, "error");
    }
  }

  function downloadMapLayer(layer) {
    if (!isMapActive(layer)) return;
    const mc = getMapCanvas(layer);
    const a = document.createElement("a");
    const safeName = layer.replace(/[:\\/*?"<>|]/g, "_");
    a.download = `${app.config?.id || "world"}_${safeName}.png`;
    a.href = mc.toDataURL("image/png");
    a.click();
  }

  function activateBrush(layer, mode, extra = {}) {
    app.brush.layer = layer;
    app.brush.mode = mode;
    Object.assign(app.brush, extra);
    ensureLayerCanvas(layer, 512);
    setTool("brush");
    renderMapsTab();
    drawViewport();
  }

  function startCurveTool(layer) {
    const cv = app.curve;
    cv.layer = layer;
    cv.p0 = null;
    cv.p1 = null;
    cv.p2 = null;
    cv.p3 = null;
    cv.dragHandle = null;
    if (layer === "river") {
      cv.widthStart = 8;
      cv.widthEnd = 12;
      cv.waveAmp = 22;
      cv.waveFreq = 2.5;
    } else {
      cv.widthStart = 4;
      cv.widthEnd = 4;
      cv.waveAmp = 8;
      cv.waveFreq = 1.5;
    }
    ensureLayerCanvas(layer, 512);
    setTool("curve");
    renderMapsTab();
    drawViewport();
  }

  function initCurveHandles(p0, p3) {
    const cv = app.curve;
    cv.p0 = { x: p0.x, y: p0.y };
    cv.p3 = { x: p3.x, y: p3.y };
    const dx = p3.x - p0.x;
    const dy = p3.y - p0.y;
    const len = Math.hypot(dx, dy) || 1;
    const nx = -dy / len;
    const ny = dx / len;
    const bow = Math.min(180, len * 0.22);
    cv.p1 = { x: p0.x + dx * 0.33 + nx * bow, y: p0.y + dy * 0.33 + ny * bow };
    cv.p2 = { x: p0.x + dx * 0.67 - nx * bow, y: p0.y + dy * 0.67 - ny * bow };
  }

  function sampleCurvePoints(cv, steps = 96) {
    const { p0, p1, p2, p3 } = cv;
    const raw = [];
    for (let i = 0; i <= steps; i++) {
      const t = i / steps;
      const mt = 1 - t;
      const x = mt * mt * mt * p0.x + 3 * mt * mt * t * p1.x + 3 * mt * t * t * p2.x + t * t * t * p3.x;
      const y = mt * mt * mt * p0.y + 3 * mt * mt * t * p1.y + 3 * mt * t * t * p2.y + t * t * t * p3.y;
      raw.push({ x, y, t });
    }
    const out = [];
    for (let i = 0; i < raw.length; i++) {
      const curr = raw[i];
      const prev = raw[Math.max(0, i - 1)];
      const next = raw[Math.min(raw.length - 1, i + 1)];
      const tx = next.x - prev.x;
      const ty = next.y - prev.y;
      const len = Math.hypot(tx, ty) || 1;
      const nx = -ty / len;
      const ny = tx / len;
      const env = Math.sin(curr.t * Math.PI); // pin endpoints strictly to P0 and P3
      const wave = cv.waveAmp > 0
        ? Math.sin(curr.t * Math.PI * 2 * cv.waveFreq + cv.wavePhase) * cv.waveAmp * env
        : 0;
      const w = cv.widthStart + (cv.widthEnd - cv.widthStart) * curr.t;
      out.push({ x: curr.x + nx * wave, y: curr.y + ny * wave, w });
    }
    return out;
  }

  function hitCurveHandle(sx, sy) {
    const cv = app.curve;
    if (!cv.p0 || !cv.p3) return null;
    for (const key of ["p0", "p3", "p1", "p2"]) {
      const pt = cv[key];
      if (!pt) continue;
      const sp = worldToScreen(pt.x, pt.y);
      if (Math.hypot(sx - sp.x, sy - sp.y) <= 13) return key;
    }
    return null;
  }

  async function applyCurveToLayer() {
    const cv = app.curve;
    if (!cv.p0 || !cv.p3) {
      showToast("Поставьте 2 точки на карте.", "warn", 2000);
      return;
    }
    const layer = cv.layer;
    const mc = ensureLayerCanvas(layer, 512);
    const beforeImg = captureLayerImageData(layer);
    pushUndoSnapshot(layer);

    const ctx = mc.getContext("2d");
    const rLand = getMapWorldRadius();
    const pts = sampleCurvePoints(cv, 160);
    const toPx = (wx, wy) => ({
      x: ((wx / rLand) * 0.5 + 0.5) * (mc.width - 1),
      y: (0.5 - (wy / rLand) * 0.5) * (mc.height - 1)
    });

    ctx.save();
    ctx.fillStyle = layer === "road" ? (app.brush.roadColorHex || "#ffffff") : "#ffffff";
    for (let i = 1; i < pts.length; i++) {
      const a = toPx(pts[i - 1].x, pts[i - 1].y);
      const b = toPx(pts[i].x, pts[i].y);
      const wPx = Math.max(1, ((pts[i - 1].w + pts[i].w) * 0.5 / (rLand * 2)) * mc.width);
      const dist = Math.hypot(b.x - a.x, b.y - a.y);
      const steps = Math.max(1, Math.ceil(dist / Math.max(0.75, wPx * 0.25)));
      for (let s = 0; s <= steps; s++) {
        const u = s / steps;
        const px = a.x + (b.x - a.x) * u;
        const py = a.y + (b.y - a.y) * u;
        ctx.beginPath();
        ctx.arc(px, py, wPx * 0.5, 0, Math.PI * 2);
        ctx.fill();
      }
    }
    ctx.restore();

    cv.p0 = null; cv.p1 = null; cv.p2 = null; cv.p3 = null;
    await commitMapCanvas(layer);
    recordMapChange(layer, `Кривая [${layer}]`, beforeImg, captureLayerImageData(layer));
    renderMapsTab();
    drawViewport();
    showToast(`Кривая перенесена на слой «${layer === "river" ? "Реки" : "Дороги"}».`, "ok", 2600);
  }

  function paintDabAtWorld(wx, wy, prevPx = null) {
    const layer = app.brush.layer;
    const mc = ensureLayerCanvas(layer, 512);
    const ctx = mc.getContext("2d");
    const rLand = getMapWorldRadius();
    const u = (wx / rLand) * 0.5 + 0.5;
    const v = 0.5 - (wy / rLand) * 0.5;
    const cx = u * (mc.width - 1);
    const cy = v * (mc.height - 1);
    const rad = Math.max(1, app.brush.size * (mc.width / 512));

    const pts = [];
    if (prevPx) {
      const dist = Math.hypot(cx - prevPx.x, cy - prevPx.y);
      const step = Math.max(1, rad * 0.3);
      const steps = Math.min(80, Math.ceil(dist / step));
      for (let i = 1; i <= steps; i++) {
        const t = i / steps;
        pts.push({ x: prevPx.x + (cx - prevPx.x) * t, y: prevPx.y + (cy - prevPx.y) * t });
      }
    } else {
      pts.push({ x: cx, y: cy });
    }

    for (const pt of pts) {
      if (app.brush.mode === "smooth") {
        applySmoothAtPixel(mc, layer, Math.round(pt.x), Math.round(pt.y), Math.round(rad), Math.max(1, Math.min(8, app.brush.smoothRadius || 2)));
        continue;
      }
      ctx.save();
      if (layer === "continent") {
        const isLand = app.brush.mode !== "ocean";
        const g = ctx.createRadialGradient(pt.x, pt.y, rad * 0.35, pt.x, pt.y, rad);
        const col = isLand ? "255,255,255" : "0,0,0";
        g.addColorStop(0, `rgba(${col},1)`);
        g.addColorStop(1, `rgba(${col},0)`);
        ctx.fillStyle = g;
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
        ctx.fill();
      } else if (layer === "river" || isAmbientLayer(layer)) {
        // Crisp round brush so drawn river/ambient masks match the preview circle accurately.
        ctx.fillStyle = app.brush.mode === "erase" ? "#000000" : "#ffffff";
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
        ctx.fill();
        if (isAmbientLayer(layer)) invalidateAmbientTint(ambientIdOf(layer));
      } else if (layer === "road") {
        // Paint crisp solid road type RGB color (or #000000 erase, #ffffff for legacy default road).
        ctx.fillStyle = app.brush.mode === "erase" ? "#000000" : (app.brush.roadColorHex || "#ffffff");
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
        ctx.fill();
      } else if (layer === "height") {
        const alpha = Math.max(0.03, Math.min(1, app.brush.strength));
        if (app.brush.mode === "flatten") {
          const v255 = Math.round(app.brush.flatLevel * 255);
          const g = ctx.createRadialGradient(pt.x, pt.y, rad * 0.2, pt.x, pt.y, rad);
          g.addColorStop(0, `rgba(${v255},${v255},${v255},${alpha})`);
          g.addColorStop(1, `rgba(${v255},${v255},${v255},0)`);
          ctx.fillStyle = g;
        } else {
          const col = app.brush.mode === "lower" ? "0,0,0" : "255,255,255";
          const g = ctx.createRadialGradient(pt.x, pt.y, 0, pt.x, pt.y, rad);
          g.addColorStop(0, `rgba(${col},${alpha * 0.45})`);
          g.addColorStop(1, `rgba(${col},0)`);
          ctx.fillStyle = g;
        }
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
        ctx.fill();
      } else {
        if (app.brush.mode === "erase") {
          ctx.globalCompositeOperation = "destination-out";
          ctx.fillStyle = "rgba(0,0,0,1)";
        } else {
          ctx.fillStyle = app.brush.biomeHex;
        }
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, rad, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.restore();
    }

    return { x: cx, y: cy };
  }

  // ---- Fast Separable Smoothing (Grayscale Blur + Palette-Safe Biome Majority Filter) ----
  function smoothGrayBuffer(src, w, h, radius, passes = 2) {
    let cur = new Float32Array(src.length);
    for (let i = 0; i < src.length; i++) cur[i] = src[i];
    const tmp = new Float32Array(src.length);
    const r = Math.max(1, Math.min(12, Math.round(radius)));

    for (let p = 0; p < passes; p++) {
      // Horizontal pass
      for (let y = 0; y < h; y++) {
        const row = y * w;
        for (let x = 0; x < w; x++) {
          let sum = 0, cnt = 0;
          const x0 = Math.max(0, x - r), x1 = Math.min(w - 1, x + r);
          for (let ix = x0; ix <= x1; ix++) { sum += cur[row + ix]; cnt++; }
          tmp[row + x] = sum / cnt;
        }
      }
      // Vertical pass
      for (let y = 0; y < h; y++) {
        const y0 = Math.max(0, y - r), y1 = Math.min(h - 1, y + r);
        for (let x = 0; x < w; x++) {
          let sum = 0, cnt = 0;
          for (let iy = y0; iy <= y1; iy++) { sum += tmp[iy * w + x]; cnt++; }
          cur[y * w + x] = sum / cnt;
        }
      }
    }

    const out = new Uint8Array(src.length);
    for (let i = 0; i < src.length; i++) out[i] = Math.max(0, Math.min(255, Math.round(cur[i])));
    return out;
  }

  function applySmoothRegion(mc, layer, x0, y0, x1, y1, radius, maskCenter = null) {
    const w = mc.width, h = mc.height;
    x0 = Math.max(0, Math.floor(x0));
    y0 = Math.max(0, Math.floor(y0));
    x1 = Math.min(w - 1, Math.ceil(x1));
    y1 = Math.min(h - 1, Math.ceil(y1));
    const rw = x1 - x0 + 1, rh = y1 - y0 + 1;
    if (rw <= 2 || rh <= 2) return;

    const ctx = mc.getContext("2d");
    const img = ctx.getImageData(x0, y0, rw, rh);
    const d = img.data;
    const rad = Math.max(1, Math.min(8, Math.round(radius)));

    if (layer === "biome" || layer === "road") {
      // Majority-vote mode filter: removes sharp/jagged stair-steps without inventing muddled colors.
      // For road masks, treat black pixels (#000000) as empty.
      const isRoadLayer = layer === "road";
      const copy = new Uint8ClampedArray(d);
      const r2 = rad * rad;
      const br2 = maskCenter ? maskCenter.r * maskCenter.r : 0;
      const counts = new Map();
      for (let ly = 0; ly < rh; ly++) {
        for (let lx = 0; lx < rw; lx++) {
          if (maskCenter) {
            const dx = (x0 + lx) - maskCenter.cx;
            const dy = (y0 + ly) - maskCenter.cy;
            if (dx * dx + dy * dy > br2) continue;
          }
          counts.clear();
          let bestKey = -1, bestCnt = 0;
          const ny0 = Math.max(0, ly - rad), ny1 = Math.min(rh - 1, ly + rad);
          const nx0 = Math.max(0, lx - rad), nx1 = Math.min(rw - 1, lx + rad);
          for (let ny = ny0; ny <= ny1; ny++) {
            const dy = ny - ly;
            for (let nx = nx0; nx <= nx1; nx++) {
              const dx = nx - lx;
              if (dx * dx + dy * dy > r2) continue;
              const o = (ny * rw + nx) * 4;
              if (copy[o + 3] < 32) continue;
              if (isRoadLayer && Math.max(copy[o], copy[o + 1], copy[o + 2]) < 24) continue;
              const key = (copy[o] << 16) | (copy[o + 1] << 8) | copy[o + 2];
              const c = (counts.get(key) || 0) + 1;
              counts.set(key, c);
              if (c > bestCnt) { bestCnt = c; bestKey = key; }
            }
          }
          const idx = (ly * rw + lx) * 4;
          const srcPresent = isRoadLayer ? (copy[idx + 3] >= 32 && Math.max(copy[idx], copy[idx + 1], copy[idx + 2]) >= 24) : (copy[idx + 3] >= 32);
          if (bestKey >= 0 && srcPresent) {
            d[idx] = (bestKey >> 16) & 255;
            d[idx + 1] = (bestKey >> 8) & 255;
            d[idx + 2] = bestKey & 255;
            d[idx + 3] = 255;
          }
        }
      }
      ctx.putImageData(img, x0, y0);
      return;
    }

    const gray = new Uint8Array(rw * rh);
    for (let i = 0; i < gray.length; i++) gray[i] = d[i * 4];
    const blurred = smoothGrayBuffer(gray, rw, rh, rad, maskCenter ? 1 : 2);
    const br2 = maskCenter ? maskCenter.r * maskCenter.r : 0;

    for (let ly = 0; ly < rh; ly++) {
      for (let lx = 0; lx < rw; lx++) {
        const p = ly * rw + lx;
        let v = blurred[p];
        if (maskCenter) {
          const dx = (x0 + lx) - maskCenter.cx;
          const dy = (y0 + ly) - maskCenter.cy;
          const d2 = dx * dx + dy * dy;
          if (d2 > br2) continue;
          const t = 1 - Math.sqrt(d2) / Math.max(1, maskCenter.r);
          const blend = Math.max(0.15, Math.min(1, t * (app.brush.strength || 0.65) * 1.4));
          v = Math.round(gray[p] + (v - gray[p]) * blend);
        }
        const o = p * 4;
        d[o] = v;
        d[o + 1] = v;
        d[o + 2] = v;
        d[o + 3] = 255;
      }
    }
    ctx.putImageData(img, x0, y0);
  }

  function applySmoothAtPixel(mc, layer, cx, cy, brushRad, smoothRad) {
    const pad = smoothRad + 2;
    applySmoothRegion(
      mc, layer,
      cx - brushRad - pad, cy - brushRad - pad,
      cx + brushRad + pad, cy + brushRad + pad,
      smoothRad,
      { cx, cy, r: brushRad }
    );
  }

  async function smoothWholeLayer(layer) {
    if (!isMapActive(layer) || getMapCanvas(layer).width === 0) {
      showToast("Слой пуст — нечего сглаживать.", "warn", 2000);
      return;
    }
    const mc = getMapCanvas(layer);
    const beforeImg = captureLayerImageData(layer);
    pushUndoSnapshot(layer);
    const rad = Math.max(1, Math.min(8, app.brush.smoothRadius || 2));
    applySmoothRegion(mc, layer, 0, 0, mc.width - 1, mc.height - 1, rad, null);
    if (isAmbientLayer(layer)) invalidateAmbientTint(ambientIdOf(layer));
    await commitMapCanvas(layer);
    recordMapChange(layer, `Сглаживание [${layer}]`, beforeImg, captureLayerImageData(layer));
    const names = { continent: "Берег", height: "Рельеф", biome: "Биомы", river: "Реки", road: "Дороги" };
    showToast(`Слой «${names[layer] || (isAmbientLayer(layer) ? "Эмбиент" : layer)}» сглажен (радиус ${rad}).`, "ok", 2200);
  }

  function getActiveTabKey() {
    const active = document.querySelector(".tab.active");
    return active?.dataset?.tab || "world";
  }

  function renderActiveSidebarTab() {
    const key = getActiveTabKey();
    if (key === "world") renderWorldTab();
    else if (key === "biomes") renderBiomesTab();
    else if (key === "rivers") renderRiversTab();
    else if (key === "poi") renderPoiTab();
  }

  function layerStatusLine(layer) {
    const meta = app.mapsMeta || {};
    const info = meta[layer];
    if (app.mapActive[layer] && app.mapCanvases[layer].width > 0) {
      return `<span class="layer-status active">● ${app.mapCanvases[layer].width}×${app.mapCanvases[layer].height} px${info?.resourcePath ? ` (${esc(info.resourcePath)})` : " (не сохранено)"}</span>`;
    }
    return `<span class="layer-status">○ Не задана (процедурная)</span>`;
  }

  function renderLayerCardHtml(layer) {
    const c = app.config;
    const b = app.brush;
    const palette = app.meta?.biomePalette || [];
    const actions = (l) => `
      <div class="layer-actions">
        <button class="btn btn-xs btn-primary" data-cap="${l}">Из генератора</button>
        <button class="btn btn-xs" data-sm="${l}" ${app.mapActive[l] ? "" : "disabled"}>≈ Сгладить</button>
        <label class="btn btn-xs file-btn">PNG<input type="file" accept="image/png,image/*" data-upl="${l}" /></label>
        <button class="btn btn-xs" data-dl="${l}" ${app.mapActive[l] ? "" : "disabled"}>Скачать</button>
        <button class="btn btn-xs btn-danger" data-clr="${l}">Очистить</button>
      </div>`;

    if (layer === "continent") {
      return `
      <div class="section">
        <div class="section-title">Маска суши (кисть / PNG)</div>
        ${layerStatusLine("continent")}
        ${actions("continent")}
        <div class="layer-actions">
          <button class="btn btn-xs ${app.tool === "brush" && b.layer === "continent" && b.mode === "land" ? "btn-active" : ""}" data-bm="continent:land">⬤ Суша</button>
          <button class="btn btn-xs ${app.tool === "brush" && b.layer === "continent" && b.mode === "ocean" ? "btn-active" : ""}" data-bm="continent:ocean">○ Океан</button>
          <button class="btn btn-xs ${app.tool === "brush" && b.layer === "continent" && b.mode === "smooth" ? "btn-active" : ""}" data-bm="continent:smooth">≈ Кисть</button>
        </div>
        ${sliderHtml("Порог суши", "continentMaskThreshold", "continentMaskThreshold", c.continentMaskThreshold ?? 0.5, 0.05, 0.95, 0.02)}
        ${sliderHtml("Шум края берега (т.)", "continentMaskEdgeWarp", "continentMaskEdgeWarp", c.continentMaskEdgeWarp ?? 10, 0, 48, 1)}
      </div>`;
    }
    if (layer === "height") {
      return `
      <div class="section">
        <div class="section-title">Карта высот (кисть / PNG)</div>
        ${layerStatusLine("height")}
        ${actions("height")}
        <div class="layer-actions">
          <button class="btn btn-xs ${app.tool === "brush" && b.layer === "height" && b.mode === "raise" ? "btn-active" : ""}" data-bm="height:raise">▲ Выше</button>
          <button class="btn btn-xs ${app.tool === "brush" && b.layer === "height" && b.mode === "lower" ? "btn-active" : ""}" data-bm="height:lower">▼ Ниже</button>
          <button class="btn btn-xs ${app.tool === "brush" && b.layer === "height" && b.mode === "flatten" ? "btn-active" : ""}" data-bm="height:flatten">═ Ровно</button>
          <button class="btn btn-xs ${app.tool === "brush" && b.layer === "height" && b.mode === "smooth" ? "btn-active" : ""}" data-bm="height:smooth">≈ Кисть</button>
        </div>
        ${sliderHtml("Сила влияния высот", "heightmapBlend", "heightmapBlend", c.heightmapBlend ?? 0.85, 0, 1, 0.05)}
      </div>`;
    }
    if (layer === "biome") {
      return `
      <div class="section">
        <div class="section-title">Карта биомов (кисть / PNG)</div>
        ${layerStatusLine("biome")}
        ${checkHtml("Использовать карту биомов", "biomeMapEnabled", "biomeMapEnabled", c.biomeMapEnabled ?? true)}
        ${actions("biome")}
        <div class="field-label" style="margin-top:6px"><span>Палитра кисти биомов</span><code>клик = кисть</code></div>
        <div class="palette-grid">
          <button class="pal-btn ${app.tool === "brush" && b.layer === "biome" && b.mode === "erase" ? "active" : ""}" data-pal="erase">
            <span class="swatch" style="background:repeating-linear-gradient(45deg,#333 0 4px,#555 4px 8px)"></span>Ластик (авто)
          </button>
          ${palette.map((p) => {
            const dispCol = biomeColorByEnum(p.biome);
            const dispLbl = biomeNameByEnum(p.biome);
            return `<button class="pal-btn ${app.tool === "brush" && b.layer === "biome" && b.mode === "biome" && b.biomeHex === p.hex ? "active" : ""}" data-pal="${p.hex}" title="${esc(dispLbl)} (PNG: ${p.hex})"><span class="swatch" style="background:${dispCol}"></span>${esc(dispLbl)}</button>`;
          }).join("")}
          ${(app.customBiomeSlots || []).map((cs) => {
            const dispCol = biomeColorByEnum(cs.id);
            const dispLbl = cs.label || biomeNameByEnum(cs.id);
            return `<button class="pal-btn ${app.tool === "brush" && b.layer === "biome" && b.mode === "biome" && b.biomeHex === cs.hex ? "active" : ""}" data-pal="${esc(cs.hex)}" title="★ ${esc(dispLbl)} (#${cs.byteId}, PNG: ${cs.hex})"><span class="swatch" style="background:${dispCol}"></span>★ ${esc(dispLbl)}</button>`;
          }).join("")}
        </div>
      </div>`;
    }
    if (layer === "river") {
      return `
      <div class="section">
        <div class="section-title">Маска воды (реки и озёра)</div>
        ${layerStatusLine("river")}
        ${checkHtml("Использовать маску воды", "riverMaskEnabled", "riverMaskEnabled", c.riverMaskEnabled ?? true)}
        ${actions("river")}
        <div class="layer-actions">
          <button class="btn btn-xs ${app.tool === "brush" && b.layer === "river" && b.mode === "paint" ? "btn-active" : ""}" data-bm="river:paint">〰 Вода</button>
          <button class="btn btn-xs ${app.tool === "brush" && b.layer === "river" && b.mode === "erase" ? "btn-active" : ""}" data-bm="river:erase">✕ Стереть</button>
          <button class="btn btn-xs ${app.tool === "brush" && b.layer === "river" && b.mode === "smooth" ? "btn-active" : ""}" data-bm="river:smooth">≈ Кисть</button>
          <button class="btn btn-xs ${app.tool === "curve" && app.curve.layer === "river" ? "btn-active" : ""}" data-curve-start="river">〰 Кривая</button>
        </div>
        ${sliderHtml("Порог воды", "riverMaskThreshold", "riverMaskThreshold", c.riverMaskThreshold ?? 0.5, 0.05, 0.95, 0.02)}
        <p class="hint">Белая кисть = вода (русла рек и пятна озёр на одном слое).</p>
      </div>`;
    }
    if (layer === "road") {
      const rts = app.roadTypes || [];
      return `
      <div class="section">
        <div class="section-title">Маска дорог (кисть / PNG)</div>
        ${layerStatusLine("road")}
        ${checkHtml("Использовать маску дорог", "roadMaskEnabled", "roadMaskEnabled", c.roadMaskEnabled ?? true)}
        ${checkHtml("Авто-мосты через воду", "paintedRoadAutoBridges", "paintedRoadAutoBridges", c.paintedRoadAutoBridges ?? true)}
        ${actions("road")}
        <div class="layer-actions">
          <button class="btn btn-xs ${app.tool === "brush" && b.layer === "road" && b.mode === "paint" ? "btn-active" : ""}" data-bm="road:paint">═ Дорога</button>
          <button class="btn btn-xs ${app.tool === "brush" && b.layer === "road" && b.mode === "erase" ? "btn-active" : ""}" data-bm="road:erase">✕ Стереть</button>
          <button class="btn btn-xs ${app.tool === "brush" && b.layer === "road" && b.mode === "smooth" ? "btn-active" : ""}" data-bm="road:smooth">≈ Кисть</button>
          <button class="btn btn-xs ${app.tool === "curve" && app.curve.layer === "road" ? "btn-active" : ""}" data-curve-start="road">═ Кривая</button>
        </div>
        <div class="field-label" style="margin-top:6px"><span>Палитра типов дорог</span><code>клик = кисть</code></div>
        <div class="palette-grid">
          <button class="pal-btn ${app.tool === "brush" && b.layer === "road" && b.mode === "erase" ? "active" : ""}" data-rpal="erase">
            <span class="swatch" style="background:repeating-linear-gradient(45deg,#333 0 4px,#555 4px 8px)"></span>Ластик
          </button>
          <button class="pal-btn ${app.tool === "brush" && b.layer === "road" && b.mode === "paint" && !b.roadTypeId ? "active" : ""}" data-rpal="default" title="По умолчанию (${esc(c.roadTile)})">
            <span class="swatch" style="background:${esc(app.roadColorHex || "#74563a")}"></span>По умолч.
          </button>
          ${rts.map((rt) => `
            <button class="pal-btn ${app.tool === "brush" && b.layer === "road" && b.mode === "paint" && b.roadTypeId === rt.id ? "active" : ""}" data-rpal="${esc(rt.id)}" title="${esc(rt.tile)}${rt.edgeTile ? ` / ${esc(rt.edgeTile)}` : ""}">
              <span class="swatch" style="background:${esc(rt.colorHex || "#8c6239")}"></span>${esc(rt.name || rt.id)}
            </button>
          `).join("")}
        </div>
        <details class="proto-details" style="margin-top:8px">
          <summary>Настройка типов дорог (${rts.length})</summary>
          <div style="margin-top:6px">
            ${rts.map((rt, ri) => `
              <div class="feature-card" data-rti="${ri}" style="padding:6px;margin-bottom:6px;border-left:3px solid ${esc(rt.colorHex || "#8c6239")}">
                <div style="display:grid;grid-template-columns:24px 1fr 24px;gap:5px;align-items:center;margin-bottom:5px">
                  <input type="color" class="color-mini" data-rtk="colorHex" value="${esc(rt.colorHex || "#8c6239")}" title="Цвет типа дороги и кисти" />
                  <input type="text" data-rtk="name" value="${esc(rt.name || "")}" placeholder="Название (напр. Каменная)" />
                  <button class="btn btn-xs btn-danger" data-rt-del="${ri}" type="button" title="Удалить тип дороги">✕</button>
                </div>
                <div class="field-row" style="margin-bottom:4px">
                  <input type="text" data-rtk="tile" value="${esc(rt.tile || "")}" placeholder="Центр. тайл" title="Тайл центра дороги" />
                  <input type="text" data-rtk="edgeTile" value="${esc(rt.edgeTile || "")}" placeholder="Край (пусто=сплошн.)" title="Тайл края (оставьте пустым для сплошной дороги)" />
                </div>
                <div class="field-label" style="margin:0">
                  <span>Мосты через воду:</span>
                  <select class="select" data-rtk="bridgeKind" style="padding:2px 6px">
                    <option value="Auto" ${rt.bridgeKind === "Auto" ? "selected" : ""}>Авто</option>
                    <option value="Wood" ${rt.bridgeKind === "Wood" ? "selected" : ""}>Деревянный</option>
                    <option value="Stone" ${rt.bridgeKind === "Stone" ? "selected" : ""}>Каменный</option>
                  </select>
                </div>
              </div>
            `).join("")}
            <button class="btn btn-xs btn-primary" id="btnAddRoadType" type="button" style="width:100%">+ Добавить тип дороги</button>
          </div>
        </details>
        ${sliderHtml("Порог дороги", "roadMaskThreshold", "roadMaskThreshold", c.roadMaskThreshold ?? 0.5, 0.05, 0.95, 0.02)}
      </div>`;
    }
    return "";
  }

  function bindLayerControls(host) {
    if (!host) return;
    const c = app.config;
    host.querySelectorAll("[data-bm]").forEach((btn) => {
      btn.onclick = () => {
        const val = btn.dataset.bm;
        const idx = val.lastIndexOf(":");
        activateBrush(val.slice(0, idx), val.slice(idx + 1));
      };
    });
    host.querySelectorAll("[data-curve-start]").forEach((btn) => {
      btn.onclick = () => startCurveTool(btn.dataset.curveStart);
    });
    host.querySelectorAll("[data-pal]").forEach((btn) => {
      btn.onclick = () => {
        const v = btn.dataset.pal;
        if (v === "erase") activateBrush("biome", "erase");
        else activateBrush("biome", "biome", { biomeHex: v });
      };
    });
    host.querySelectorAll("[data-rpal]").forEach((btn) => {
      btn.onclick = () => {
        const v = btn.dataset.rpal;
        if (v === "erase") activateBrush("road", "erase");
        else if (v === "default") activateBrush("road", "paint", { roadTypeId: "", roadColorHex: "#ffffff" });
        else {
          const rt = (app.roadTypes || []).find((x) => x.id === v);
          if (rt) activateBrush("road", "paint", { roadTypeId: rt.id, roadColorHex: rt.colorHex || "#8c6239" });
        }
      };
    });
    if ($("btnAddRoadType")) {
      $("btnAddRoadType").onclick = () => {
        app.roadTypes = app.roadTypes || [];
        const used = new Set(app.roadTypes.map((r) => r.byteId));
        let nextByte = 1;
        while (used.has(nextByte) && nextByte < 254) nextByte++;
        const palette = ["#8c6239", "#7c8ba1", "#b07c48", "#c9975b", "#5c7a5f", "#a66363"];
        const hex = palette[app.roadTypes.length % palette.length];
        const id = `road_${nextByte}_${Date.now().toString(36).slice(-3)}`;
        app.roadTypes.push({
          id, byteId: nextByte,
          name: `Дорога #${app.roadTypes.length + 1}`,
          tile: "FloorDirt", edgeTile: "",
          colorHex: hex, bridgeKind: "Auto"
        });
        setDirty(true, "Добавлен тип дороги");
        renderRiversTab();
        renderBrushPanel();
      };
    }
    host.querySelectorAll("[data-rt-del]").forEach((btn) => {
      btn.onclick = () => {
        const idx = Number(btn.dataset.rtDel);
        const removed = app.roadTypes?.[idx];
        if (!removed) return;
        app.roadTypes.splice(idx, 1);
        if (app.brush.roadTypeId === removed.id) {
          app.brush.roadTypeId = "";
          app.brush.roadColorHex = "#ffffff";
        }
        setDirty(true, "Удалён тип дороги");
        renderRiversTab();
        renderBrushPanel();
        scheduleRender(40);
      };
    });
    host.querySelectorAll("[data-rti]").forEach((card) => {
      const rt = app.roadTypes?.[Number(card.dataset.rti)];
      if (!rt) return;
      const colInp = card.querySelector('[data-rtk="colorHex"]');
      if (colInp) {
        colInp.addEventListener("input", () => {
          rt.colorHex = colInp.value;
          card.style.borderLeftColor = colInp.value;
          if (app.brush.roadTypeId === rt.id) app.brush.roadColorHex = colInp.value;
          setDirty(true, `Цвет дороги ${rt.name || rt.id}`, `rtcol:${rt.id}`);
          scheduleRender(50);
        });
      }
      makeBinding(card, '[data-rtk="name"]', rt, "name");
      makeBinding(card, '[data-rtk="tile"]', rt, "tile");
      makeBinding(card, '[data-rtk="edgeTile"]', rt, "edgeTile");
      makeBinding(card, '[data-rtk="bridgeKind"]', rt, "bridgeKind");
    });
    bindSliderPair(host, "continentMaskThreshold", c, "continentMaskThreshold", { isInt: false });
    bindSliderPair(host, "continentMaskEdgeWarp", c, "continentMaskEdgeWarp", { isInt: false });
    bindSliderPair(host, "heightmapBlend", c, "heightmapBlend", { isInt: false });
    bindSliderPair(host, "riverMaskThreshold", c, "riverMaskThreshold", { isInt: false });
    bindSliderPair(host, "roadMaskThreshold", c, "roadMaskThreshold", { isInt: false });
    makeBinding(host, '[data-cb="biomeMapEnabled"]', c, "biomeMapEnabled", { isBool: true });
    makeBinding(host, '[data-cb="riverMaskEnabled"]', c, "riverMaskEnabled", { isBool: true });
    makeBinding(host, '[data-cb="roadMaskEnabled"]', c, "roadMaskEnabled", { isBool: true });
    makeBinding(host, '[data-cb="paintedRoadAutoBridges"]', c, "paintedRoadAutoBridges", { isBool: true });

    host.querySelectorAll("[data-cap]").forEach((btn) => {
      btn.onclick = () => captureProceduralLayer(btn.dataset.cap, app.captureSize || 512);
    });
    host.querySelectorAll("[data-sm]").forEach((btn) => {
      btn.onclick = () => smoothWholeLayer(btn.dataset.sm);
    });
    host.querySelectorAll("[data-dl]").forEach((btn) => {
      btn.onclick = () => downloadMapLayer(btn.dataset.dl);
    });
    host.querySelectorAll("[data-clr]").forEach((btn) => {
      btn.onclick = () => clearMapLayer(btn.dataset.clr);
    });
    host.querySelectorAll("[data-upl]").forEach((inp) => {
      inp.onchange = (e) => uploadMapFile(inp.dataset.upl, e.target.files?.[0]);
    });
  }

  function renderBrushPanel() {
    const panel = $("brushPanel");
    if (!panel) return;
    if (app.tool !== "brush" && app.tool !== "curve") {
      panel.classList.add("hidden");
      return;
    }
    const b = app.brush;
    panel.classList.remove("hidden");
    if (app.tool === "curve") {
      panel.innerHTML = `
        <div class="section-title">
          <span>Кривая: ${app.curve.layer === "river" ? "Вода" : "Дорога"}</span>
          <div style="display:flex;gap:4px">
            <button class="btn btn-xs" id="btnCurveRand">🎲</button>
            <button class="btn btn-xs" id="btnCurveCancel">✕</button>
          </div>
        </div>
        <p class="hint">${!app.curve.p0 ? "Кликните точку 1 (начало)." : !app.curve.p3 ? "Кликните точку 2 (конец)." : "Тяните 1 / 2 и C1 / C2. Enter — перенести."}</p>
        <div class="field-row">
          ${sliderHtml("Шир. нач.", "start", "cvWS", app.curve.widthStart, 2, 32, 0.5)}
          ${sliderHtml("Шир. кон.", "end", "cvWE", app.curve.widthEnd, 2, 32, 0.5)}
        </div>
        ${sliderHtml("Извилистость (т.)", "waveAmp", "cvWA", app.curve.waveAmp, 0, 120, 1)}
        <div class="field-row">
          ${sliderHtml("Волн", "freq", "cvWF", app.curve.waveFreq, 0, 8, 0.25)}
          ${sliderHtml("Фаза", "phase", "cvWP", app.curve.wavePhase, -3.14, 3.14, 0.1)}
        </div>
        <div class="layer-actions">
          <button class="btn btn-xs btn-primary" id="btnCurveApply" ${app.curve.p3 ? "" : "disabled"}>✓ Перенести</button>
          <button class="btn btn-xs" id="btnCurveReset">Сброс</button>
        </div>`;
      bindSliderPair(panel, "cvWS", app.curve, "widthStart", { isInt: false, onChange: () => drawViewport() });
      bindSliderPair(panel, "cvWE", app.curve, "widthEnd", { isInt: false, onChange: () => drawViewport() });
      bindSliderPair(panel, "cvWA", app.curve, "waveAmp", { isInt: false, onChange: () => drawViewport() });
      bindSliderPair(panel, "cvWF", app.curve, "waveFreq", { isInt: false, onChange: () => drawViewport() });
      bindSliderPair(panel, "cvWP", app.curve, "wavePhase", { isInt: false, onChange: () => drawViewport() });
      $("btnCurveRand").onclick = () => {
        app.curve.wavePhase = Number((Math.random() * Math.PI * 2 - Math.PI).toFixed(2));
        if (app.curve.p0 && app.curve.p3) {
          const dx = app.curve.p3.x - app.curve.p0.x;
          const dy = app.curve.p3.y - app.curve.p0.y;
          const len = Math.hypot(dx, dy) || 1;
          const nx = -dy / len, ny = dx / len;
          const bow = (Math.random() * 0.55 - 0.275) * len;
          app.curve.p1 = { x: app.curve.p0.x + dx * 0.33 + nx * bow, y: app.curve.p0.y + dy * 0.33 + ny * bow };
          app.curve.p2 = { x: app.curve.p0.x + dx * 0.67 - nx * bow, y: app.curve.p0.y + dy * 0.67 - ny * bow };
        }
        renderBrushPanel();
        drawViewport();
      };
      $("btnCurveApply").onclick = applyCurveToLayer;
      $("btnCurveReset").onclick = () => startCurveTool(app.curve.layer);
      $("btnCurveCancel").onclick = () => setTool("inspect");
      return;
    }

    const ambCfg = isAmbientLayer(b.layer) ? getAmbientLayerCfg(ambientIdOf(b.layer)) : null;
    const title = ambCfg ? `Кисть: ${ambCfg.name || ambCfg.id}` : `Кисть: ${{ continent: "Суша", height: "Рельеф", biome: "Биомы", river: "Вода", road: "Дороги" }[b.layer] || b.layer}`;
    panel.innerHTML = `
      <div class="section-title">
        <span>${esc(title)}</span>
        <div style="display:flex;gap:4px">
          <button class="btn btn-xs" id="btnBrushUndo" title="Ctrl+Z">↩</button>
          <button class="btn btn-xs" id="btnBrushOff">✕</button>
        </div>
      </div>
      <div class="brush-grid">
        <button class="btn btn-xs ${b.layer === "continent" && b.mode === "land" ? "btn-active" : ""}" data-bm="continent:land">⬤ Суша</button>
        <button class="btn btn-xs ${b.layer === "continent" && b.mode === "ocean" ? "btn-active" : ""}" data-bm="continent:ocean">○ Океан</button>
        <button class="btn btn-xs ${b.layer === "river" && b.mode === "paint" ? "btn-active" : ""}" data-bm="river:paint">〰 Вода</button>
        <button class="btn btn-xs ${b.layer === "road" && b.mode === "paint" ? "btn-active" : ""}" data-bm="road:paint">═ Дорога</button>
        <button class="btn btn-xs ${b.layer === "height" && b.mode === "raise" ? "btn-active" : ""}" data-bm="height:raise">▲ Выше</button>
        <button class="btn btn-xs ${b.layer === "height" && b.mode === "lower" ? "btn-active" : ""}" data-bm="height:lower">▼ Ниже</button>
        <button class="btn btn-xs ${b.layer === "height" && b.mode === "flatten" ? "btn-active" : ""}" data-bm="height:flatten">═ Ровно</button>
        <button class="btn btn-xs ${b.mode === "erase" ? "btn-active" : ""}" data-bm="${esc(b.layer)}:erase">✕ Ластик</button>
        <button class="btn btn-xs ${b.mode === "smooth" ? "btn-active" : ""}" data-bm="${esc(b.layer)}:smooth">≈ Сглад.</button>
      </div>
      ${b.layer === "road" && (app.roadTypes || []).length > 0 ? `
        <div class="preset-row" style="margin-bottom:6px">
          <button class="btn btn-xs ${b.mode === "paint" && !b.roadTypeId ? "btn-active" : ""}" data-rpal="default" title="По умолчанию"><span class="swatch" style="background:${esc(app.roadColorHex || "#74563a")}"></span></button>
          ${(app.roadTypes || []).map((rt) => `
            <button class="btn btn-xs ${b.mode === "paint" && b.roadTypeId === rt.id ? "btn-active" : ""}" data-rpal="${esc(rt.id)}" title="${esc(rt.name || rt.id)} (${esc(rt.tile)})" style="display:inline-flex;align-items:center;gap:4px">
              <span class="swatch" style="background:${esc(rt.colorHex || "#8c6239")}"></span>${esc(rt.name || rt.id)}
            </button>
          `).join("")}
        </div>
      ` : ""}
      ${sliderHtml("Размер", "px", "brSize", b.size, 1, 110, 1)}
      ${sliderHtml("Сила", "str", "brStr", b.strength, 0.05, 1, 0.05)}
      ${b.mode === "smooth" ? sliderHtml("Радиус сгл.", "px", "brSmRad", b.smoothRadius, 1, 8, 1) : ""}
      ${b.layer === "height" && b.mode === "flatten" ? sliderHtml("Высота", "0..1", "brFlat", b.flatLevel, 0, 1, 0.02) : ""}
      ${sliderHtml("Прозрачность", "ov", "brOp", b.overlayOpacity, 0, 0.9, 0.05)}
      <div class="field-row" style="align-items:center;margin-top:4px">
        <span class="hint" style="margin:0">PNG из ген.:</span>
        <select id="selCaptureSize" class="select">
          ${[256, 512, 1024].map((sz) => `<option value="${sz}" ${app.captureSize === sz ? "selected" : ""}>${sz}×${sz}</option>`).join("")}
        </select>
      </div>`;
    $("btnBrushUndo").onclick = undoBrush;
    $("btnBrushOff").onclick = () => setTool("inspect");
    panel.querySelectorAll("[data-bm]").forEach((btn) => {
      btn.onclick = () => {
        const val = btn.dataset.bm;
        const idx = val.lastIndexOf(":");
        activateBrush(val.slice(0, idx), val.slice(idx + 1));
      };
    });
    panel.querySelectorAll("[data-rpal]").forEach((btn) => {
      btn.onclick = () => {
        const v = btn.dataset.rpal;
        if (v === "default") activateBrush("road", "paint", { roadTypeId: "", roadColorHex: "#ffffff" });
        else {
          const rt = (app.roadTypes || []).find((x) => x.id === v);
          if (rt) activateBrush("road", "paint", { roadTypeId: rt.id, roadColorHex: rt.colorHex || "#8c6239" });
        }
      };
    });
    bindSliderPair(panel, "brSize", b, "size", { isInt: true, onChange: () => drawViewport() });
    bindSliderPair(panel, "brStr", b, "strength", { isInt: false });
    if (panel.querySelector('[data-sr="brSmRad"]')) bindSliderPair(panel, "brSmRad", b, "smoothRadius", { isInt: true });
    if (panel.querySelector('[data-sr="brFlat"]')) bindSliderPair(panel, "brFlat", b, "flatLevel", { isInt: false });
    bindSliderPair(panel, "brOp", b, "overlayOpacity", { isInt: false, onChange: () => drawViewport() });
    if ($("selCaptureSize")) $("selCaptureSize").onchange = (e) => { app.captureSize = parseInt(e.target.value, 10) || 512; };
  }

  function renderRoadNodesAndBridgesHtml() {
    const c = app.config;
    const sel = app.selectedItem;
    return `
            <div class="section">
        <div class="section-title">
          <span>Точки назначения дорог (${c.roadTargetPoints.length})</span>
          ${c.roadTargetPoints.length ? `<button class="btn btn-xs btn-danger" id="btnClearRoadTargets">Очистить</button>` : ""}
        </div>
        ${c.roadTargetPoints.length === 0
          ? `<p class="hint">Выберите «+ Точка дор.» и кликните на карте — затем свяжите нужные точки вручную (автосвязка отключена).</p>`
          : c.roadTargetPoints.map((rt, i) => `
            <div class="item-card" style="${sel?.kind === "roadTarget" && sel.index === i ? "border-color:var(--amber)" : ""}">
              <div class="card-head">
                <span style="cursor:pointer" data-pick-rt="${i}">◆ ${esc(rt.name || `Дорога #${i + 1}`)}</span>
                <button class="btn btn-xs btn-danger" data-del-rt="${i}">✕</button>
              </div>
              <div class="hint">(${Math.round(rt.x)}, ${Math.round(rt.y)})</div>
            </div>
          `).join("")}
      </div>

      <div class="section">
        <div class="section-title">
          <span>Маркеры мостов (${c.bridgePoints.length})</span>
          ${c.bridgePoints.length ? `<button class="btn btn-xs btn-danger" id="btnClearBridgePts">Очистить</button>` : ""}
        </div>
        ${c.bridgePoints.length === 0
          ? `<p class="hint">Мосты строятся только на пересечении дорог с водой или в отмеченных точках «+ Мост». Авто-мосты можно кликнуть в режиме «Выбор».</p>`
          : c.bridgePoints.map((bp, i) => `
            <div class="item-card" style="${sel?.kind === "bridgePoint" && sel.index === i ? "border-color:#4de1d6" : ""}">
              <div class="card-head">
                <span style="cursor:pointer" data-pick-bp="${i}">🌉 ${esc(bp.name || `Мост #${i + 1}`)} [${bp.kind}]</span>
                <button class="btn btn-xs btn-danger" data-del-bp="${i}">✕</button>
              </div>
              <div class="hint">(${Math.round(bp.x)}, ${Math.round(bp.y)})</div>
            </div>
          `).join("")}
      </div>

      ${(app.bridgeOverrides || []).length > 0 ? `
      <div class="section">
        <div class="section-title">
          <span>Настроенные авто-мосты (${app.bridgeOverrides.length})</span>
          <button class="btn btn-xs btn-danger" id="btnClearBrOverrides">Сбросить все</button>
        </div>
        ${app.bridgeOverrides.map((ov, i) => `
          <div class="item-card" style="${ov.disabled ? "opacity:0.75;border-color:#ff6b6b" : "border-color:#56d4ff"}">
            <div class="card-head">
              <span>${ov.disabled ? "🚫 Скрыт" : "🔧"} (${Math.round(ov.x)}, ${Math.round(ov.y)})</span>
              <button class="btn btn-xs" data-del-brov="${i}">${ov.disabled ? "↺ Вернуть" : "↺ Сброс"}</button>
            </div>
            <div class="hint">${ov.disabled ? "Отключён маппером" : `${ov.kind} | ${ov.orientation} | W=${ov.widthTiles || "авто"} | ${Math.round(ov.rotationDegrees || 0)}°`}</div>
          </div>
        `).join("")}
      </div>
      ` : ""}

    `;
  }

  function bindRoadNodesAndBridges(host) {
    if (!host) return;
    const c = app.config;
    if ($("btnClearRoadTargets")) $("btnClearRoadTargets").onclick = () => { c.roadTargetPoints = []; c.roadLinks = []; c.blockedRoadLinks = []; app.selectedItem = null; app.linkSourceKey = null; setDirty(true, "Очистка точек дорог"); renderRiversTab(); renderSelectionPanel(); scheduleRender(40); };
    if ($("btnClearBridgePts")) $("btnClearBridgePts").onclick = () => { c.bridgePoints = []; app.selectedItem = null; setDirty(true, "Очистка маркеров мостов"); renderRiversTab(); renderSelectionPanel(); scheduleRender(40); };
    if ($("btnClearBrOverrides")) $("btnClearBrOverrides").onclick = () => { app.bridgeOverrides = []; if (app.selectedItem?.kind === "autoBridge") app.selectedItem = null; setDirty(true, "Сброс всех авто-мостов"); renderRiversTab(); renderSelectionPanel(); scheduleRender(30); };
    host.querySelectorAll("[data-del-brov]").forEach((b) => b.onclick = () => {
      app.bridgeOverrides.splice(Number(b.dataset.delBrov), 1);
      setDirty(true, "Восстановление авто-моста");
      renderRiversTab();
      renderSelectionPanel();
      scheduleRender(30);
    });
    host.querySelectorAll("[data-pick-rt]").forEach((el) => el.onclick = () => { app.selectedItem = { kind: "roadTarget", index: Number(el.dataset.pickRt) }; renderSelectionPanel(); renderRiversTab(); drawViewport(); });
    host.querySelectorAll("[data-pick-bp]").forEach((el) => el.onclick = () => { app.selectedItem = { kind: "bridgePoint", index: Number(el.dataset.pickBp) }; renderSelectionPanel(); renderRiversTab(); drawViewport(); });
    host.querySelectorAll("[data-del-rt]").forEach((b) => b.onclick = () => {
      const idx = Number(b.dataset.delRt);
      const removed = c.roadTargetPoints[idx];
      if (removed) cleanupLinksForKey(getRoadTargetKey(removed, idx));
      c.roadTargetPoints.splice(idx, 1);
      app.selectedItem = null;
      app.linkSourceKey = null;
      setDirty(true, "Удаление точки дороги");
      renderRiversTab();
      renderSelectionPanel();
      scheduleRender(40);
    });
    host.querySelectorAll("[data-del-bp]").forEach((b) => b.onclick = () => {
      c.bridgePoints.splice(Number(b.dataset.delBp), 1);
      app.selectedItem = null;
      setDirty(true, "Удаление маркера моста");
      renderRiversTab();
      renderSelectionPanel();
      scheduleRender(40);
    });
  }

  function renderSelectionPanel() {
    const panel = $("propPanel");
    const titleEl = $("propPanelTitle");
    const actionsEl = $("propPanelHeadActions");
    const bodyEl = $("propPanelBody");
    if (!panel || !bodyEl || !app.config) return;

    const sel = app.selectedItem;
    let selObj = null;
    const c = app.config;
    if (sel) {
      if (sel.kind === "static") selObj = c.staticZones?.[sel.index];
      else if (sel.kind === "exclusion") selObj = c.riverExclusionZones?.[sel.index];
      else if (sel.kind === "roadTarget") selObj = c.roadTargetPoints?.[sel.index];
      else if (sel.kind === "bridgePoint") selObj = c.bridgePoints?.[sel.index];
      else if (sel.kind === "autoBridge") selObj = getSelectedBridgeOverlay();
      if (!selObj) app.selectedItem = null;
    }

    if (!selObj || !$("historyDrawer")?.classList.contains("hidden")) {
      panel.classList.add("hidden");
      return;
    }

    $("inspector")?.classList.add("hidden");
    panel.classList.remove("hidden");
    const kindNames = {
      static: "Статик-зона",
      exclusion: "Отступ реки",
      roadTarget: "Точка дороги",
      bridgePoint: "Маркер моста",
      autoBridge: "Авто-мост"
    };
    titleEl.textContent = kindNames[sel.kind] || "Свойства";
    const brOv = sel.kind === "autoBridge" ? findBridgeOverride(selObj) : null;
    actionsEl.innerHTML = `
      ${sel.kind === "autoBridge" && brOv ? `<button class="btn btn-xs" id="btnResetAutoBridge" title="Сбросить к авто-генерации">↺</button>` : ""}
      <button class="btn btn-xs btn-danger" id="btnDelSelected" title="Удалить (Delete)">🗑</button>
      <button class="btn btn-xs" id="btnClosePropPanel" title="Снять выделение">✕</button>`;

    bodyEl.innerHTML = `      ${selObj ? (() => {
        const selRoadKey = getSelectedRoadKey();
        const allNodes = getAllRoadNodes();
        const nodeLabelByKey = new Map(allNodes.map((n) => [n.key, n.label]));
        const connectedEdges = selRoadKey
          ? (app.overlays?.roadEdges || []).filter((e) => e.fromKey === selRoadKey || e.toKey === selRoadKey)
          : [];
        const blockedForNode = selRoadKey
          ? (c.blockedRoadLinks || []).filter((bl) => bl.from === selRoadKey || bl.to === selRoadKey)
          : [];
        const otherNodes = selRoadKey ? allNodes.filter((n) => n.key !== selRoadKey) : [];
        const brOv = sel.kind === "autoBridge" ? findBridgeOverride(selObj) : null;
        const brSpanLen = sel.kind === "autoBridge"
          ? (selObj.horiz ? (selObj.maxX - selObj.minX + 1) : (selObj.maxY - selObj.minY + 1))
          : 0;
        const brCurW = sel.kind === "autoBridge"
          ? (selObj.widthTiles || (selObj.horiz ? (selObj.maxY - selObj.minY + 1) : (selObj.maxX - selObj.minX + 1)))
          : 0;
        const brRot = sel.kind === "autoBridge"
          ? Math.round((brOv ? brOv.rotationDegrees : (selObj.rotationDeg || 0)) * 10) / 10
          : Math.round((selObj.rotationDegrees || 0) * 10) / 10;
        const brArchAuto = !brOv || brOv.archOffsetTiles === null || brOv.archOffsetTiles === undefined;
        const brArchVal = brArchAuto ? Number(selObj.arch || 0) : Number(brOv.archOffsetTiles);
        return `
      <div class="prop-inner">
        <div class="section-title">
          <span>Выбрано: ${sel.kind === "static" ? "Статик-зона" : sel.kind === "exclusion" ? "Отступ реки" : sel.kind === "coverage" ? "Зона покрытия" : sel.kind === "roadTarget" ? "Точка дороги" : sel.kind === "riverAnchor" ? "Якорь реки" : sel.kind === "autoBridge" ? "Авто-мост" : "Точка моста"}</span>
          <div style="display:flex;gap:4px">
            ${sel.kind === "autoBridge" && brOv ? `<button class="btn btn-xs" id="btnResetAutoBridge" title="Сбросить к авто-генерации">↺ Сбросить</button>` : ""}
            <button class="btn btn-xs btn-danger" id="btnDelSelected">🗑 Удалить</button>
          </div>
        </div>
        ${sel.kind === "autoBridge" ? `
          <div class="hint" style="margin-bottom:6px">Центр: (${Math.round(selObj.origX ?? selObj.cx)}, ${Math.round(selObj.origY ?? selObj.cy)}) · Размер: ${brCurW}×${brSpanLen} т. · Авто: ${esc(selObj.kind)}</div>
          <div class="field-row">
            <div class="field"><div class="field-label"><span>Материал</span></div>
              <select id="selAutoBrKind" class="select" style="width:100%">
                <option value="Auto" ${(!brOv || brOv.kind === "Auto") ? "selected" : ""}>Авто (${esc(selObj.kind)})</option>
                <option value="Wood" ${brOv?.kind === "Wood" ? "selected" : ""}>Деревянный</option>
                <option value="Stone" ${brOv?.kind === "Stone" ? "selected" : ""}>Каменный</option>
              </select>
            </div>
            <div class="field"><div class="field-label"><span>Ориентация</span></div>
              <select id="selAutoBrOrient" class="select" style="width:100%">
                <option value="Auto" ${(!brOv || brOv.orientation === "Auto") ? "selected" : ""}>Авто (${selObj.horiz ? "Гориз." : "Верт."})</option>
                <option value="Horizontal" ${brOv?.orientation === "Horizontal" ? "selected" : ""}>Горизонтальный (В-З)</option>
                <option value="Vertical" ${brOv?.orientation === "Vertical" ? "selected" : ""}>Вертикальный (С-Ю)</option>
              </select>
            </div>
          </div>
          <div class="field" style="margin-top:5px">
            <div class="field-label"><span>Ширина (т., 0 = авто)</span><span>${brOv?.widthTiles || 0}</span></div>
            <div style="display:grid;grid-template-columns:1fr 62px;gap:6px;align-items:center">
              <input type="range" id="selAutoBrWRng" min="0" max="24" step="1" value="${brOv?.widthTiles || 0}" />
              <input type="number" id="selAutoBrW" min="0" max="24" step="1" value="${brOv?.widthTiles || 0}" />
            </div>
          </div>
          <div class="field" style="margin-top:5px">
            <label class="check-row" style="margin-bottom:3px"><span>Авто-изгиб центра</span><input type="checkbox" id="selAutoBrArchAuto" ${brArchAuto ? "checked" : ""} /></label>
            <div style="display:grid;grid-template-columns:1fr 62px;gap:6px;align-items:center;${brArchAuto ? "opacity:0.45;pointer-events:none" : ""}">
              <input type="range" id="selAutoBrArchRng" min="-12" max="12" step="0.5" value="${brArchVal}" />
              <input type="number" id="selAutoBrArch" min="-12" max="12" step="0.5" value="${brArchVal}" />
            </div>
          </div>
          <div class="field" style="margin-top:5px">
            <div class="field-label"><span>Поворот (°)</span><span>${brRot}°</span></div>
            <div style="display:grid;grid-template-columns:1fr 62px auto;gap:5px;align-items:center">
              <input type="range" id="selRotRng" min="-180" max="180" step="1" value="${brRot}" />
              <input type="number" id="selRotNum" min="-180" max="180" step="1" value="${brRot}" />
              <button class="btn btn-xs" id="btnRotZero" title="Сбросить на 0°">0°</button>
            </div>
            <div style="display:flex;gap:4px;margin-top:4px">
              <button class="btn btn-xs" data-rot-set="-45">-45°</button>
              <button class="btn btn-xs" data-rot-set="0">0°</button>
              <button class="btn btn-xs" data-rot-set="45">45°</button>
              <button class="btn btn-xs" data-rot-set="90">90°</button>
            </div>
          </div>
          <p class="hint" style="margin-top:5px">Тяните голубую ручку <b>↻</b> над мостом для поворота (<code>Shift</code> — шаг 15°). <code>Delete</code> скрывает мост.</p>
        ` : sel.kind === "riverAnchor" ? `
          <div class="hint">${esc(selObj.groupId)} • ${esc(selObj.role)} (${Math.round(selObj.x)}, ${Math.round(selObj.y)}) — перетаскивайте мышью.</div>
        ` : `
          <div class="field"><div class="field-label"><span>Название</span></div><input type="text" id="selName" value="${esc(selObj.name || "")}" /></div>
        `}
        ${(sel.kind === "static" || sel.kind === "exclusion" || sel.kind === "coverage") ? `
          <div class="field-row">
            <div class="field"><div class="field-label"><span>Форма</span></div>
              <select id="selShape" class="select" style="width:100%">
                <option value="Rect" ${selObj.shape !== "Ellipse" ? "selected" : ""}>Прямоугольник</option>
                <option value="Ellipse" ${selObj.shape === "Ellipse" ? "selected" : ""}>Эллипс</option>
              </select>
            </div>
            <div class="hint" style="align-self:end">${Math.round(selObj.maxX - selObj.minX)}×${Math.round(selObj.maxY - selObj.minY)} т.</div>
          </div>
          <div class="field" style="margin-top:5px">
            <div class="field-label"><span>Поворот (°)</span><span>${Math.round((selObj.rotationDegrees || 0) * 10) / 10}°</span></div>
            <div style="display:grid;grid-template-columns:1fr 62px auto;gap:5px;align-items:center">
              <input type="range" id="selRotRng" min="-180" max="180" step="1" value="${Math.round(selObj.rotationDegrees || 0)}" />
              <input type="number" id="selRotNum" min="-180" max="180" step="1" value="${Math.round(selObj.rotationDegrees || 0)}" />
              <button class="btn btn-xs" id="btnRotZero" title="Сбросить на 0°">0°</button>
            </div>
          </div>
          ${sel.kind === "static" ? `<label class="check-row" style="margin-top:4px"><span>Соединять дорогами</span><input type="checkbox" id="selHub" ${selObj.registerHub ? "checked" : ""} /></label>` : ""}
          ${sel.kind === "coverage" ? `
            <div class="field" style="margin-top:5px"><div class="field-label"><span>ID прототипа</span></div><input type="text" id="selCovProto" value="${esc(selObj.prototypeId || "")}" /></div>
            <div class="field-row">
              <div class="field"><div class="field-label"><span>Радиус (т.)</span></div><input type="number" id="selCovRad" min="2" max="200" step="1" value="${selObj.radius}" /></div>
              <div class="field"><div class="field-label"><span>Плотность</span></div><input type="number" id="selCovOv" min="0.45" max="1.6" step="0.05" value="${selObj.overlapFactor}" /></div>
            </div>
            <label class="check-row"><span>Избегать воды</span><input type="checkbox" id="selCovAvoidW" ${selObj.avoidWater ? "checked" : ""} /></label>
          ` : ""}
          <p class="hint" style="margin-top:4px">Тяните за центр для перемещения, за белые квадратики — растянуть, за <b>↻</b> — повернуть (<code>Shift</code> = 15°).</p>
        ` : ""}
        ${sel.kind === "roadTarget" ? `
          <div class="hint">Координаты: (${Math.round(selObj.x)}, ${Math.round(selObj.y)}) — тяните точку мышью для перемещения.</div>
        ` : ""}
        ${sel.kind === "bridgePoint" ? `
          <div class="field"><div class="field-label"><span>Тип моста</span></div>
            <select id="selBridgeKind" class="select" style="width:100%">
              <option value="Auto" ${selObj.kind === "Auto" ? "selected" : ""}>Авто</option>
              <option value="Wood" ${selObj.kind === "Wood" ? "selected" : ""}>Деревянный</option>
              <option value="Stone" ${selObj.kind === "Stone" ? "selected" : ""}>Каменный</option>
            </select>
          </div>
        ` : ""}
        ${selRoadKey ? `
          <div style="margin-top:8px;padding-top:7px;border-top:1px solid var(--border)">
            <div class="field-label"><span>Связи дорог (${connectedEdges.length})</span></div>
            ${!c.enableRoads ? `<p class="hint" style="color:#ff9b9b">⚠ Включите «Дороги» во вкладке «Реки и мосты», чтобы увидеть дороги на карте.</p>` : ""}
            <div class="layer-actions" style="margin-bottom:5px">
              <button class="btn btn-xs ${app.linkSourceKey === selRoadKey ? "btn-active" : "btn-primary"}" id="btnStartLink">
                ${app.linkSourceKey === selRoadKey ? "✕ Отмена связи" : "🔗 Связать на карте"}
              </button>
            </div>
            ${otherNodes.length > 0 ? `
              <div style="display:grid;grid-template-columns:1fr auto;gap:5px;margin-bottom:6px">
                <select id="selLinkTarget" class="select">
                  ${otherNodes.map((n) => `<option value="${esc(n.key)}">${esc(n.label)}</option>`).join("")}
                </select>
                <button class="btn btn-xs" id="btnAddLinkDropdown">+ Связать</button>
              </div>
            ` : ""}
            ${connectedEdges.length === 0
              ? `<p class="hint">Нет активных связей.</p>`
              : connectedEdges.map((e) => {
                const otherKey = e.fromKey === selRoadKey ? e.toKey : e.fromKey;
                const otherLbl = nodeLabelByKey.get(otherKey) || otherKey || "Авто-точка";
                const canBreak = !!otherKey;
                return `
                  <div class="item-card" style="padding:4px 6px;margin-bottom:4px">
                    <div class="card-head">
                      <span style="font-size:11px">${e.manual ? "🟡 Ручн." : "🔵 Авто"} → ${esc(otherLbl)}</span>
                      ${canBreak ? `<button class="btn btn-xs btn-danger" data-break-link="${esc(otherKey)}">✂ Разорвать</button>` : ""}
                    </div>
                  </div>
                `;
              }).join("")}
            ${blockedForNode.length > 0 ? `
              <div class="field-label" style="margin-top:6px"><span>Разорванные (${blockedForNode.length})</span></div>
              ${blockedForNode.map((bl) => {
                const otherKey = bl.from === selRoadKey ? bl.to : bl.from;
                const otherLbl = nodeLabelByKey.get(otherKey) || otherKey;
                return `
                  <div class="item-card" style="padding:4px 6px;margin-bottom:4px;opacity:0.8">
                    <div class="card-head">
                      <span style="font-size:11px">⛔ ${esc(otherLbl)}</span>
                      <button class="btn btn-xs" data-restore-link="${esc(otherKey)}">↺ Вернуть</button>
                    </div>
                  </div>
                `;
              }).join("")}
            ` : ""}
          </div>
        ` : ""}
      </div>`;
      })() : ""}`;
    // Remove duplicate inner header title from reused block (already shown in #propPanel header)
    const innerTitle = bodyEl.querySelector(".section-title");
    if (innerTitle) innerTitle.remove();

    const host = bodyEl;
    if ($("btnClosePropPanel")) {
      $("btnClosePropPanel").onclick = () => {
        app.selectedItem = null;
        app.linkSourceKey = null;
        panel.classList.add("hidden");
        drawViewport();
      };
    }
        if (selObj && $("btnDelSelected")) {
      $("btnDelSelected").onclick = () => deleteSelectedItem();
      if (sel.kind === "autoBridge") {
        if ($("btnResetAutoBridge")) {
          $("btnResetAutoBridge").onclick = () => {
            removeBridgeOverride(selObj);
            setDirty(true, "Сброс настроек моста");
            renderSelectionPanel(); renderActiveSidebarTab();
            scheduleRender(25);
          };
        }
        const applyBrRot = (deg, liveOnly = false) => {
          const val = normalizeDeg(deg);
          const ov = ensureBridgeOverride(selObj);
          ov.rotationDegrees = val;
          selObj.rotationDeg = val;
          if ($("selRotRng")) $("selRotRng").value = val;
          if ($("selRotNum")) $("selRotNum").value = val;
          setDirty(true, "Поворот моста", "br_rot");
          drawViewport();
          if (!liveOnly) scheduleRender(30);
        };
        if ($("selRotRng")) $("selRotRng").oninput = (e) => applyBrRot(parseFloat(e.target.value) || 0, false);
        if ($("selRotNum")) $("selRotNum").oninput = (e) => applyBrRot(parseFloat(e.target.value) || 0, false);
        if ($("btnRotZero")) $("btnRotZero").onclick = () => applyBrRot(0, false);
        host.querySelectorAll("[data-rot-set]").forEach((b) => { b.onclick = () => applyBrRot(parseFloat(b.dataset.rotSet) || 0, false); });
        if ($("selAutoBrKind")) {
          $("selAutoBrKind").onchange = (e) => {
            const ov = ensureBridgeOverride(selObj);
            ov.kind = e.target.value;
            setDirty(true, "Материал моста");
            renderSelectionPanel(); renderActiveSidebarTab();
            scheduleRender(25);
          };
        }
        if ($("selAutoBrOrient")) {
          $("selAutoBrOrient").onchange = (e) => {
            const ov = ensureBridgeOverride(selObj);
            ov.orientation = e.target.value;
            setDirty(true, "Ориентация моста");
            renderSelectionPanel(); renderActiveSidebarTab();
            scheduleRender(25);
          };
        }
        const applyBrW = (w) => {
          const ov = ensureBridgeOverride(selObj);
          const val = Math.max(0, Math.min(24, Math.round(Number(w) || 0)));
          ov.widthTiles = val;
          if ($("selAutoBrWRng")) $("selAutoBrWRng").value = val;
          if ($("selAutoBrW")) $("selAutoBrW").value = val;
          setDirty(true, "Ширина моста", "br_w");
          scheduleRender(40);
        };
        if ($("selAutoBrWRng")) $("selAutoBrWRng").oninput = (e) => applyBrW(e.target.value);
        if ($("selAutoBrW")) $("selAutoBrW").oninput = (e) => applyBrW(e.target.value);
        if ($("selAutoBrArchAuto")) {
          $("selAutoBrArchAuto").onchange = (e) => {
            const ov = ensureBridgeOverride(selObj);
            ov.archOffsetTiles = e.target.checked ? null : (Number($("selAutoBrArch")?.value) || 0);
            setDirty(true, "Изгиб моста");
            renderSelectionPanel(); renderActiveSidebarTab();
            scheduleRender(25);
          };
        }
        const applyBrArch = (v) => {
          const ov = ensureBridgeOverride(selObj);
          const val = Math.max(-12, Math.min(12, parseFloat(v) || 0));
          ov.archOffsetTiles = val;
          if ($("selAutoBrArchRng")) $("selAutoBrArchRng").value = val;
          if ($("selAutoBrArch")) $("selAutoBrArch").value = val;
          setDirty(true, "Изгиб моста", "br_arch");
          scheduleRender(40);
        };
        if ($("selAutoBrArchRng")) $("selAutoBrArchRng").oninput = (e) => applyBrArch(e.target.value);
        if ($("selAutoBrArch")) $("selAutoBrArch").oninput = (e) => applyBrArch(e.target.value);
      } else {
        if ($("selName")) {
          $("selName").oninput = (e) => {
            selObj.name = e.target.value;
            setDirty(true);
            drawViewport();
            scheduleRender(120);
          };
        }
        if ((sel.kind === "static" || sel.kind === "exclusion" || sel.kind === "coverage") && $("selRotRng")) {
          const applyZRot = (deg) => {
            const val = normalizeDeg(deg);
            selObj.rotationDegrees = val;
            if ($("selRotRng")) $("selRotRng").value = val;
            if ($("selRotNum")) $("selRotNum").value = val;
            setDirty(true, "Поворот зоны", "z_rot");
            drawViewport();
            scheduleRender(45);
          };
          $("selRotRng").oninput = (e) => applyZRot(parseFloat(e.target.value) || 0);
          if ($("selRotNum")) $("selRotNum").oninput = (e) => applyZRot(parseFloat(e.target.value) || 0);
          if ($("btnRotZero")) $("btnRotZero").onclick = () => applyZRot(0);
        }
      }
      if ($("selShape")) {
        $("selShape").onchange = (e) => {
          selObj.shape = e.target.value;
          setDirty(true);
          renderSelectionPanel(); renderActiveSidebarTab();
          scheduleRender(30);
        };
      }
      if ($("selHub")) {
        $("selHub").onchange = (e) => {
          selObj.registerHub = !!e.target.checked;
          setDirty(true);
          renderSelectionPanel(); renderActiveSidebarTab();
          scheduleRender(30);
        };
      }
      if ($("selCovProto")) {
        $("selCovProto").oninput = (e) => { selObj.prototypeId = e.target.value; setDirty(true, "Правка зоны покрытия", "cov_proto"); scheduleRender(80); };
      }
      if ($("selCovRad")) {
        $("selCovRad").oninput = (e) => { selObj.radius = Math.max(2, parseFloat(e.target.value) || 16); setDirty(true, "Радиус покрытия", "cov_rad"); drawViewport(); scheduleRender(80); };
      }
      if ($("selCovOv")) {
        $("selCovOv").oninput = (e) => { selObj.overlapFactor = Math.max(0.45, Math.min(1.6, parseFloat(e.target.value) || 0.92)); setDirty(true, "Плотность покрытия", "cov_ov"); drawViewport(); scheduleRender(80); };
      }
      if ($("selCovAvoidW")) {
        $("selCovAvoidW").onchange = (e) => { selObj.avoidWater = !!e.target.checked; setDirty(true, "Вода в зоне покрытия"); scheduleRender(30); };
      }
      if ($("selBridgeKind")) {
        $("selBridgeKind").onchange = (e) => {
          selObj.kind = e.target.value;
          setDirty(true);
          scheduleRender(30);
        };
      }
      const selRoadKey = getSelectedRoadKey();
      if (selRoadKey && $("btnStartLink")) {
        $("btnStartLink").onclick = () => {
          if (app.linkSourceKey === selRoadKey) {
            app.linkSourceKey = null;
          } else {
            app.linkSourceKey = selRoadKey;
            if (app.tool !== "select") app.tool = "select";
          }
          setTool("select");
          drawViewport();
        };
      }
      if (selRoadKey && $("btnAddLinkDropdown")) {
        $("btnAddLinkDropdown").onclick = () => {
          const targetKey = $("selLinkTarget").value;
          if (targetKey) addRoadLink(selRoadKey, targetKey);
        };
      }
      host.querySelectorAll("[data-break-link]").forEach((btn) => {
        btn.onclick = () => breakRoadLink(selRoadKey, btn.dataset.breakLink);
      });
      host.querySelectorAll("[data-restore-link]").forEach((btn) => {
        btn.onclick = () => restoreBlockedLink(selRoadKey, btn.dataset.restoreLink);
      });
    }

  }

  function renderMapsTab() {
    renderActiveSidebarTab();
    renderBrushPanel();
    renderSelectionPanel();
  }

  function renderPoiTab() {
    const host = $("tab-poi");
    const c = app.config;
    const b = app.brush;
    const sel = app.selectedItem;
    c.staticZones = c.staticZones || [];
    c.riverExclusionZones = c.riverExclusionZones || [];
    c.ambientLayers = c.ambientLayers || [];
    c.spawnCurves = c.spawnCurves || [];
    c.fixedPois = c.fixedPois || [];
    c.randomPois = c.randomPois || [];

    host.innerHTML = `
            <div class="section">
        <div class="section-title">
          <span>Статик-зоны (${c.staticZones.length})</span>
          ${c.staticZones.length ? `<button class="btn btn-xs btn-danger" id="btnClearBoxes">Очистить</button>` : ""}
        </div>
        ${c.staticZones.length === 0
          ? `<p class="hint">Выберите «+ Статик» (прямоугольник или эллипс) и проведите по карте.</p>`
          : c.staticZones.map((sb, i) => `
            <div class="item-card" style="${sel?.kind === "static" && sel.index === i ? "border-color:var(--amber)" : ""}">
              <div class="card-head">
                <span style="cursor:pointer" data-pick-static="${i}">${sb.shape === "Ellipse" ? "⬭" : "▭"} ${esc(sb.name || `Зона #${i + 1}`)} (${Math.round(sb.maxX - sb.minX)}×${Math.round(sb.maxY - sb.minY)})</span>
                <button class="btn btn-xs btn-danger" data-del-box="${i}">✕</button>
              </div>
              <div class="hint">(${Math.round(sb.minX)}, ${Math.round(sb.minY)}) → (${Math.round(sb.maxX)}, ${Math.round(sb.maxY)}) ${sb.registerHub ? "• RoadHub" : ""}</div>
            </div>
          `).join("")}
      </div>

      <div class="section">
        <div class="section-title">
          <span>Зоны отступа рек (${c.riverExclusionZones.length})</span>
          ${c.riverExclusionZones.length ? `<button class="btn btn-xs btn-danger" id="btnClearExcl">Очистить</button>` : ""}
        </div>
        ${c.riverExclusionZones.length === 0
          ? `<p class="hint">Выберите «+ Отступ реки», чтобы вручную задать область обхода для рек и озёр.</p>`
          : c.riverExclusionZones.map((ez, i) => `
            <div class="item-card" style="${sel?.kind === "exclusion" && sel.index === i ? "border-color:#ff6b6b" : ""}">
              <div class="card-head">
                <span style="cursor:pointer" data-pick-excl="${i}">${ez.shape === "Ellipse" ? "⬭" : "▭"} ${esc(ez.name || `Отступ #${i + 1}`)} (${Math.round(ez.maxX - ez.minX)}×${Math.round(ez.maxY - ez.minY)})</span>
                <button class="btn btn-xs btn-danger" data-del-excl="${i}">✕</button>
              </div>
              <div class="hint">(${Math.round(ez.minX)}, ${Math.round(ez.minY)}) → (${Math.round(ez.maxX)}, ${Math.round(ez.maxY)})</div>
            </div>
          `).join("")}
      </div>

            <div class="section">
        <div class="section-title">
          <span>6. Карты эмбиента (музыка / эффекты)</span>
          <button class="btn btn-xs btn-primary" id="btnAddAmbientLayer">+ Слой</button>
        </div>
        <p class="hint">Каждый слой — своя маска PNG (можно накладывать произвольные формы и пересекать их). Одинаковая <b>группа</b> + <b>приоритет</b> задают, кто перекрывает кого; пустая группа = звучат одновременно. В режиме <b>Выбор</b> клик по точке эмбиента отключает/включает её.</p>
        ${(c.ambientLayers || []).length === 0 ? `<p class="hint subtle">Слоёв пока нет. Нажмите <b>+ Слой</b>, чтобы начать рисовать зону эмбиента.</p>` : ""}
        ${(c.ambientLayers || []).map((al, ai) => {
          const fullLayer = `ambient:${al.id}`;
          const activeCanvas = isMapActive(fullLayer) && getMapCanvas(fullLayer).width > 0;
          const srv = app.overlays?.ambientLayers?.find((z) => z.id === al.id);
          const actCnt = srv ? srv.emitters.length : 0;
          const supCnt = srv ? srv.suppressed.length : 0;
          const disCnt = (al.disabledEmitters || []).length;
          const isPaintingThis = app.tool === "brush" && b.layer === fullLayer;
          const col = al.colorHex || "#5be39d";
          return `
          <div class="amb-card ${al.enabled === false ? "disabled" : ""}" data-amb-idx="${ai}" style="border-left-color:${esc(col)}">
            <div class="amb-head">
              <input type="checkbox" data-af="enabled" ${al.enabled !== false ? "checked" : ""} title="Включить/выключить спавн всего прототипа" />
              <input type="color" class="amb-color" data-af="colorHex" value="${esc(col)}" title="Цвет слоя на карте" />
              <input type="text" data-af="name" value="${esc(al.name || "")}" placeholder="Название (напр. Лес)" />
              <button class="btn btn-xs btn-danger" data-amb-del="${ai}" title="Удалить слой">🗑</button>
            </div>
            <div class="field">
              <div class="field-label"><span>Прототип</span><code>prototypeId</code></div>
              <input type="text" data-af="prototypeId" value="${esc(al.prototypeId || "")}" placeholder="MedievalAmbientMusicForest" />
            </div>
            <div class="field-row-3">
              <div class="field"><div class="field-label"><span>Радиус (т.)</span></div><input type="number" step="1" min="2" max="128" data-af="radius" value="${al.radius ?? 16}" /></div>
              <div class="field"><div class="field-label"><span>Шаг сетки</span></div><input type="number" step="0.02" min="0.45" max="1.6" data-af="overlapFactor" value="${al.overlapFactor ?? 0.92}" /></div>
              <div class="field"><div class="field-label"><span>Порог</span></div><input type="number" step="0.05" min="0.05" max="0.95" data-af="threshold" value="${al.threshold ?? 0.5}" /></div>
            </div>
            <div class="field-row">
              <div class="field"><div class="field-label"><span>Группа (опц.)</span></div><input type="text" data-af="exclusiveGroup" value="${esc(al.exclusiveGroup || "")}" placeholder="напр. music" /></div>
              <div class="field"><div class="field-label"><span>Приоритет</span></div><input type="number" step="1" min="-100" max="100" data-af="priority" value="${al.priority ?? 0}" /></div>
            </div>
            <label class="check-row"><span>Избегать воды</span><input type="checkbox" data-af="avoidWater" ${al.avoidWater ? "checked" : ""} /></label>
            <div class="amb-stats">
              <span class="layer-status ${activeCanvas ? "active" : ""}">${activeCanvas ? `● ${getMapCanvas(fullLayer).width}×${getMapCanvas(fullLayer).height}` : "○ пусто"}</span>
              <span class="ok">акт: ${actCnt}</span>
              ${supCnt > 0 ? `<span class="sup">подавл: ${supCnt}</span>` : ""}
              ${disCnt > 0 ? `<span class="off">откл: ${disCnt}</span>` : ""}
            </div>
            <div class="layer-actions">
              <button class="btn btn-xs ${isPaintingThis && b.mode === "paint" ? "btn-active" : ""}" data-bm="${esc(fullLayer)}:paint">🖌 Кисть</button>
              <button class="btn btn-xs ${isPaintingThis && b.mode === "erase" ? "btn-active" : ""}" data-bm="${esc(fullLayer)}:erase">✕ Ластик</button>
              <button class="btn btn-xs ${isPaintingThis && b.mode === "smooth" ? "btn-active" : ""}" data-bm="${esc(fullLayer)}:smooth">≈ Сглад.</button>
              <label class="btn btn-xs file-btn">PNG<input type="file" accept="image/png,image/*" data-upl="${esc(fullLayer)}" /></label>
              <button class="btn btn-xs" data-dl="${esc(fullLayer)}" ${activeCanvas ? "" : "disabled"}>Скачать</button>
              <button class="btn btn-xs btn-danger" data-clr="${esc(fullLayer)}">Очист.</button>
              ${disCnt > 0 ? `<button class="btn btn-xs" data-amb-restore="${ai}" title="Вернуть все точечно отключённые объекты этого слоя">↺ Вернуть (${disCnt})</button>` : ""}
            </div>
          </div>`;
        }).join("")}
      </div>

      ${(() => {
        const allCurves = (c.spawnCurves || []).map((sc, ci) => ({ sc, ci }));
        const spawnOnly = allCurves.filter((x) => x.sc.kind !== "LocationLine");
        const locOnly = allCurves.filter((x) => x.sc.kind === "LocationLine");
        const renderCurveCard = ({ sc, ci }) => {
          const isLoc = sc.kind === "LocationLine";
          const isActive = sc.id === app.activeSpawnCurveId && app.tool === "spawnCurve";
          const isSelCurve = sc.id === app.activeSpawnCurveId;
          const nodes = sc.nodes || [];
          const srv = app.overlays?.spawnCurves?.find((z) => z.id === sc.id);
          const ptCnt = srv ? srv.points.length : (nodes.length >= 2 ? previewSpawnCurvePoints(sc).length : 0);
          const col = sc.colorHex || (isLoc ? "#56d4ff" : "#ff9f43");
          const selNode = (isSelCurve && app.selectedCurveNodeIdx >= 0 && app.selectedCurveNodeIdx < nodes.length)
            ? nodes[app.selectedCurveNodeIdx]
            : null;
          const variants = sc.variants || [];
          return `
          <div class="amb-card ${sc.enabled === false ? "disabled" : ""}" data-sc-idx="${ci}" style="border-left-color:${esc(col)}">
            <div class="amb-head">
              <input type="checkbox" data-scf="enabled" ${sc.enabled !== false ? "checked" : ""} title="Включить/выключить" />
              <input type="color" class="amb-color" data-scf="colorHex" value="${esc(col)}" title="Цвет на карте" />
              <input type="text" data-scf="name" value="${esc(sc.name || "")}" placeholder="${isLoc ? "Граница локации" : "Кривая объектов"}" />
              <button class="btn btn-xs btn-danger" data-sc-del="${ci}" title="Удалить">🗑</button>
            </div>
            ${isLoc ? `
            <div class="field">
              <div class="field-label"><span>Прототип (1 на каждый тайл)</span><code>prototypeId</code></div>
              <input type="text" data-scf="prototypeId" value="${esc(sc.prototypeId || "")}" placeholder="MedievalLocationZoneMarker" />
            </div>
            ` : `
            <div class="field">
              <div class="field-label">
                <span>Варианты прототипов (частота)</span>
                <button class="btn btn-xs" data-sc-add-var="${ci}">+ Вариант</button>
              </div>
              ${variants.length === 0 ? `
              <input type="text" data-scf="prototypeId" value="${esc(sc.prototypeId || "")}" placeholder="Базовый прототип (или + Вариант)" />
              ` : variants.map((v, vi) => `
              <div style="display:grid;grid-template-columns:1fr 64px 26px;gap:4px;margin-bottom:3px;align-items:center" data-scv-row="${ci}:${vi}">
                <input type="text" data-scvf="prototypeId" value="${esc(v.prototypeId || "")}" placeholder="PrototypeId" />
                <input type="number" step="0.1" min="0" max="100" data-scvf="weight" value="${v.weight ?? 1}" title="Частота / относительный вес" />
                <button class="btn btn-xs btn-danger" data-sc-del-var="${ci}:${vi}" title="Убрать вариант">✕</button>
              </div>
              `).join("")}
            </div>
            <div class="field-row">
              <div class="field"><div class="field-label"><span>Шаг (т.)</span></div><input type="number" step="0.5" min="0.5" max="128" data-scf="spacing" value="${sc.spacing ?? 4}" /></div>
              <div class="field"><div class="field-label"><span>Разброс шага ±</span></div><input type="number" step="0.5" min="0" max="64" data-scf="spacingJitter" value="${sc.spacingJitter ?? 0}" /></div>
            </div>
            <div class="field-row">
              <div class="field"><div class="field-label"><span>Сдвиг поперёк (т.)</span></div><input type="number" step="0.5" min="-64" max="64" data-scf="lateralOffset" value="${sc.lateralOffset ?? 0}" /></div>
              <div class="field"><div class="field-label"><span>Разброс поперёк ±</span></div><input type="number" step="0.5" min="0" max="64" data-scf="lateralSpread" value="${sc.lateralSpread ?? 0}" /></div>
            </div>
            `}
            <label class="check-row"><span>Избегать воды</span><input type="checkbox" data-scf="avoidWater" ${sc.avoidWater ? "checked" : ""} /></label>
            <label class="check-row"><span>Блокировать другие объекты</span><input type="checkbox" data-scf="blocksSpawn" ${sc.blocksSpawn ? "checked" : ""} /></label>
            <div class="amb-stats">
              <span class="layer-status ${nodes.length >= 2 ? "active" : ""}">узлов: ${nodes.length}</span>
              <span class="ok">${isLoc ? `тайлов: ${ptCnt}` : `точек: ${ptCnt}`}</span>
              ${sc.closed ? `<span class="sup">● кольцо</span>` : ""}
              <span class="layer-status">0° (без поворота)</span>
            </div>
            <div class="layer-actions">
              <button class="btn btn-xs ${isActive ? "btn-active" : "btn-primary"}" data-sc-edit="${ci}">✎ ${isActive ? "Правка..." : "Рисовать"}</button>
              <button class="btn btn-xs ${sc.closed ? "btn-active" : ""}" data-sc-close="${ci}" ${nodes.length >= 2 ? "" : "disabled"}>${sc.closed ? "⌒ Разомкнуть" : "○ Замкнуть"}</button>
              <button class="btn btn-xs" data-sc-smooth="${ci}" ${nodes.length >= 2 ? "" : "disabled"} title="Автоматически сгладить все углы">≈ Сгладить</button>
              <button class="btn btn-xs btn-danger" data-sc-reset="${ci}" ${nodes.length > 0 ? "" : "disabled"}>↺ Сброс</button>
            </div>
            ${selNode ? `
            <div class="hint" style="margin-top:4px;display:flex;align-items:center;justify-content:space-between;gap:4px;flex-wrap:wrap">
              <span>Узел <b>#${app.selectedCurveNodeIdx + 1}</b> (${Math.round(selNode.x)}, ${Math.round(selNode.y)})</span>
              <span>
                <button class="btn btn-xs ${selNode.smooth !== false ? "btn-active" : ""}" data-sc-node-smooth="${ci}">${selNode.smooth !== false ? "∠ Гладкий" : "⊿ Острый"}</button>
                <button class="btn btn-xs" data-sc-node-flat="${ci}" title="Обнулить усики угла">Прямой</button>
                <button class="btn btn-xs btn-danger" data-sc-node-del="${ci}" title="Удалить узел (Delete)">✕</button>
              </span>
            </div>` : ""}
          </div>`;
        };
        return `
        <div class="section">
          <div class="section-title">
            <span>7. Кривые спавна (варианты объектов)</span>
            <button class="btn btn-xs btn-primary" id="btnAddSpawnCurve">+ Кривая</button>
          </div>
          <p class="hint">Варианты прототипов с частотой (весом), отступами/разбросом вдоль и поперёк линии, строго без поворота. Точка 1 → точка 2, клик по линии — добавить узел и настроить углы.</p>
          ${spawnOnly.length === 0 ? `<p class="hint subtle">Кривых спавна пока нет.</p>` : spawnOnly.map(renderCurveCard).join("")}
        </div>
        <div class="section">
          <div class="section-title">
            <span>8. Линии локаций (1×1 без отступов)</span>
            <button class="btn btn-xs btn-primary" id="btnAddLocationLine">+ Линия</button>
          </div>
          <p class="hint">Один прототип непрерывно на <b>каждом тайле</b> вдоль линии или замкнутого кольца (4-связно, без диагональных щелей и без поворота).</p>
          ${locOnly.length === 0 ? `<p class="hint subtle">Линий локаций пока нет.</p>` : locOnly.map(renderCurveCard).join("")}
        </div>`;
      })()}
            <div class="section">
        <div class="section-title">
          <span>POI пресеты (poi_presets.yml)</span>
          <button class="btn btn-xs" id="btnAddPreset">+ Пресет</button>
        </div>
        ${app.poiPresets.length === 0
          ? `<p class="hint">Список пуст. Можно добавить пресет здания/города и сохранить в <code>poi_presets.yml</code>.</p>`
          : app.poiPresets.map((p, i) => `
            <div class="item-card" data-pi="${i}">
              <div class="card-head">
                <span>${esc(p.id)}</span>
                <button class="btn btn-xs btn-danger" data-del-preset="${i}">✕</button>
              </div>
              <div class="field"><div class="field-label"><span>ID</span></div><input type="text" data-pk="id" value="${esc(p.id)}" /></div>
              <div class="field"><div class="field-label"><span>mapPath</span></div><input type="text" data-pk="mapPath" value="${esc(p.mapPath)}" /></div>
              <div class="field-row-3">
                <div class="field"><div class="field-label"><span>radius</span></div><input type="number" data-pk="footprintRadius" value="${p.footprintRadius}" /></div>
                <div class="field"><div class="field-label"><span>exclPad</span></div><input type="number" data-pk="riverExclusionPadding" value="${p.riverExclusionPadding}" /></div>
                <div class="field"><div class="field-label"><span>spacing</span></div><input type="number" data-pk="minSpacing" value="${p.minSpacing}" /></div>
              </div>
              <div style="display:flex;gap:10px;font-size:11px;margin-top:4px">
                <label><input type="checkbox" data-pk="markAsStatic" ${p.markAsStatic ? "checked" : ""} /> Static</label>
                <label><input type="checkbox" data-pk="registerAsRoadHub" ${p.registerAsRoadHub ? "checked" : ""} /> RoadHub</label>
                <label><input type="checkbox" data-pk="allowWater" ${p.allowWater ? "checked" : ""} /> Water</label>
              </div>
            </div>
          `).join("")}
      </div>

      <div class="section">
        <div class="section-title">
          <span>Fixed POIs (${c.fixedPois.length})</span>
          <button class="btn btn-xs" id="btnAddFixed">+ Fixed</button>
        </div>
        ${c.fixedPois.map((fp, i) => `
          <div class="item-card" data-fpi="${i}">
            <div class="card-head">
              <span>${esc(fp.preset || "—")}</span>
              <button class="btn btn-xs btn-danger" data-del-fp="${i}">✕</button>
            </div>
            <div class="field"><input type="text" data-fpk="preset" value="${esc(fp.preset)}" placeholder="ID пресета" /></div>
            <div class="field-row-3">
              <input type="number" data-fpk="x" value="${fp.x}" placeholder="X" />
              <input type="number" data-fpk="y" value="${fp.y}" placeholder="Y" />
              <input type="number" data-fpk="rotationDegrees" step="90" value="${fp.rotationDegrees}" placeholder="°" />
            </div>
          </div>
        `).join("")}
      </div>

      <div class="section">
        <div class="section-title">
          <span>Random POIs (${c.randomPois.length})</span>
          <button class="btn btn-xs" id="btnAddRandom">+ Random</button>
        </div>
        ${c.randomPois.map((rp, i) => `
          <div class="item-card" data-rpi="${i}">
            <div class="card-head">
              <span>${esc(rp.preset || "—")} ×${rp.count}</span>
              <button class="btn btn-xs btn-danger" data-del-rp="${i}">✕</button>
            </div>
            <div class="field"><input type="text" data-rpk="preset" value="${esc(rp.preset)}" placeholder="ID пресета" /></div>
            <div class="field-row-3">
              <input type="number" data-rpk="count" min="1" value="${rp.count}" title="count" />
              <input type="number" data-rpk="minDistanceFromOrigin" value="${rp.minDistanceFromOrigin}" title="minDist" />
              <input type="number" data-rpk="maxDistanceFromOrigin" value="${rp.maxDistanceFromOrigin}" title="maxDist" />
            </div>
          </div>
        `).join("")}
      </div>
    `;

        if ($("btnAddAmbientLayer")) {
      $("btnAddAmbientLayer").onclick = () => {
        c.ambientLayers = c.ambientLayers || [];
        const id = makeNodeId("amb");
        const color = AMB_COLORS[c.ambientLayers.length % AMB_COLORS.length];
        c.ambientLayers.push({
          id,
          name: `Эмбиент #${c.ambientLayers.length + 1}`,
          prototypeId: "",
          radius: 16,
          overlapFactor: 0.92,
          maskPath: null,
          threshold: 0.5,
          colorHex: color,
          enabled: true,
          avoidWater: false,
          exclusiveGroup: "",
          priority: 0,
          disabledEmitters: []
        });
        setDirty(true, "Новый слой эмбиента");
        activateBrush(`ambient:${id}`, "paint");
      };
    }

    host.querySelectorAll("[data-amb-del]").forEach((btn) => {
      btn.onclick = async () => {
        const ai = Number(btn.dataset.ambDel);
        const al = c.ambientLayers?.[ai];
        if (!al) return;
        const fullLayer = `ambient:${al.id}`;
        try { await apiPost("/api/maps/clear", { layer: fullLayer }); } catch { }
        delete app.ambientCanvases[al.id];
        delete app.ambientTintCache[al.id];
        setMapActive(fullLayer, false);
        c.ambientLayers.splice(ai, 1);
        if (app.brush.layer === fullLayer) setTool("inspect");
        setDirty(true, "Удаление слоя эмбиента");
        renderMapsTab();
        scheduleRender(20);
      };
    });

    host.querySelectorAll("[data-amb-restore]").forEach((btn) => {
      btn.onclick = () => {
        const ai = Number(btn.dataset.ambRestore);
        const al = c.ambientLayers?.[ai];
        if (!al) return;
        al.disabledEmitters = [];
        setDirty(true, "Восстановление точек эмбиента");
        renderMapsTab();
        scheduleRender(20);
      };
    });

    host.querySelectorAll(".amb-card").forEach((card) => {
      const al = c.ambientLayers?.[Number(card.dataset.ambIdx)];
      if (!al) return;
      makeBinding(card, '[data-af="enabled"]', al, "enabled", { isBool: true, onChange: () => { card.classList.toggle("disabled", !al.enabled); drawViewport(); } });
      makeBinding(card, '[data-af="name"]', al, "name");
      makeBinding(card, '[data-af="prototypeId"]', al, "prototypeId");
      makeBinding(card, '[data-af="radius"]', al, "radius", { isFloat: true });
      makeBinding(card, '[data-af="overlapFactor"]', al, "overlapFactor", { isFloat: true });
      makeBinding(card, '[data-af="threshold"]', al, "threshold", { isFloat: true });
      makeBinding(card, '[data-af="exclusiveGroup"]', al, "exclusiveGroup");
      makeBinding(card, '[data-af="priority"]', al, "priority", { isInt: true });
      makeBinding(card, '[data-af="avoidWater"]', al, "avoidWater", { isBool: true });
      const colInp = card.querySelector('[data-af="colorHex"]');
      if (colInp) {
        colInp.addEventListener("input", () => {
          al.colorHex = colInp.value;
          card.style.borderLeftColor = colInp.value;
          invalidateAmbientTint(al.id);
          drawViewport();
        });
        colInp.addEventListener("change", () => {
          setDirty(true, "Цвет слоя эмбиента");
        });
      }
    });

    if ($("btnAddSpawnCurve")) {
      $("btnAddSpawnCurve").onclick = () => {
        c.spawnCurves = c.spawnCurves || [];
        const id = makeNodeId("sc");
        const color = AMB_COLORS[(c.spawnCurves.length + 2) % AMB_COLORS.length];
        c.spawnCurves.push({
          id,
          name: `Кривая #${c.spawnCurves.length + 1}`,
          kind: "Spawn",
          prototypeId: "",
          variants: [{ prototypeId: "", weight: 1 }],
          spacing: 4,
          spacingJitter: 0,
          lateralOffset: 0,
          lateralSpread: 0,
          closed: false,
          alignToTangent: false,
          rotationOffsetDegrees: 0,
          enabled: true,
          avoidWater: false,
          blocksSpawn: false,
          colorHex: color,
          nodes: []
        });
        app.activeSpawnCurveId = id;
        app.selectedCurveNodeIdx = -1;
        setDirty(true, "Новая кривая спавна");
        setTool("spawnCurve");
        renderMapsTab();
        drawViewport();
      };
    }

    if ($("btnAddLocationLine")) {
      $("btnAddLocationLine").onclick = () => {
        c.spawnCurves = c.spawnCurves || [];
        const id = makeNodeId("loc");
        const color = "#56d4ff";
        c.spawnCurves.push({
          id,
          name: `Линия локаций #${c.spawnCurves.filter((x) => x.kind === "LocationLine").length + 1}`,
          kind: "LocationLine",
          prototypeId: "",
          variants: [],
          spacing: 1,
          spacingJitter: 0,
          lateralOffset: 0,
          lateralSpread: 0,
          closed: false,
          alignToTangent: false,
          rotationOffsetDegrees: 0,
          enabled: true,
          avoidWater: false,
          blocksSpawn: false,
          colorHex: color,
          nodes: []
        });
        app.activeSpawnCurveId = id;
        app.selectedCurveNodeIdx = -1;
        setDirty(true, "Новая линия локаций");
        setTool("spawnCurve");
        renderMapsTab();
        drawViewport();
      };
    }

    host.querySelectorAll("[data-sc-edit]").forEach((btn) => {
      btn.onclick = () => {
        const sc = c.spawnCurves?.[Number(btn.dataset.scEdit)];
        if (!sc) return;
        app.activeSpawnCurveId = sc.id;
        app.selectedCurveNodeIdx = (sc.nodes || []).length > 0 ? sc.nodes.length - 1 : -1;
        setTool("spawnCurve");
        drawViewport();
      };
    });

    host.querySelectorAll("[data-sc-close]").forEach((btn) => {
      btn.onclick = () => {
        const sc = c.spawnCurves?.[Number(btn.dataset.scClose)];
        if (!sc || (sc.nodes || []).length < 2) return;
        sc.closed = !sc.closed;
        if (sc.closed && sc.nodes.every((nd) => Math.hypot(nd.inDx || 0, nd.inDy || 0) < 0.1 && Math.hypot(nd.outDx || 0, nd.outDy || 0) < 0.1)) {
          autoSmoothCurveHandles(sc);
        }
        setDirty(true, sc.closed ? "Замыкание кривой" : "Размыкание кривой");
        renderMapsTab();
        scheduleRender(20);
      };
    });

    host.querySelectorAll("[data-sc-smooth]").forEach((btn) => {
      btn.onclick = () => {
        const sc = c.spawnCurves?.[Number(btn.dataset.scSmooth)];
        if (!sc || (sc.nodes || []).length < 2) return;
        autoSmoothCurveHandles(sc);
        setDirty(true, "Сглаживание кривой");
        renderMapsTab();
        scheduleRender(20);
      };
    });

    host.querySelectorAll("[data-sc-reset]").forEach((btn) => {
      btn.onclick = () => {
        const sc = c.spawnCurves?.[Number(btn.dataset.scReset)];
        if (!sc) return;
        sc.nodes = [];
        sc.closed = false;
        app.activeSpawnCurveId = sc.id;
        app.selectedCurveNodeIdx = -1;
        setDirty(true, "Сброс узлов кривой");
        setTool("spawnCurve");
        renderMapsTab();
        scheduleRender(20);
      };
    });

    host.querySelectorAll("[data-sc-del]").forEach((btn) => {
      btn.onclick = () => {
        const ci = Number(btn.dataset.scDel);
        const sc = c.spawnCurves?.[ci];
        if (!sc) return;
        c.spawnCurves.splice(ci, 1);
        if (app.activeSpawnCurveId === sc.id) {
          app.activeSpawnCurveId = null;
          app.selectedCurveNodeIdx = -1;
          if (app.tool === "spawnCurve") setTool("inspect");
        }
        setDirty(true, "Удаление кривой спавна");
        renderMapsTab();
        scheduleRender(20);
      };
    });

    host.querySelectorAll("[data-sc-node-smooth]").forEach((btn) => {
      btn.onclick = () => {
        const sc = c.spawnCurves?.[Number(btn.dataset.scNodeSmooth)];
        const nd = sc?.nodes?.[app.selectedCurveNodeIdx];
        if (!nd) return;
        nd.smooth = nd.smooth === false;
        if (nd.smooth) autoSmoothSingleNode(sc, app.selectedCurveNodeIdx);
        setDirty(true, "Режим угла узла");
        renderMapsTab();
        scheduleRender(20);
      };
    });

    host.querySelectorAll("[data-sc-node-flat]").forEach((btn) => {
      btn.onclick = () => {
        const sc = c.spawnCurves?.[Number(btn.dataset.scNodeFlat)];
        const nd = sc?.nodes?.[app.selectedCurveNodeIdx];
        if (!nd) return;
        nd.inDx = 0; nd.inDy = 0; nd.outDx = 0; nd.outDy = 0;
        setDirty(true, "Прямые усики узла");
        renderMapsTab();
        scheduleRender(20);
      };
    });

    host.querySelectorAll("[data-sc-node-del]").forEach((btn) => {
      btn.onclick = () => deleteSelectedCurveNode();
    });

    host.querySelectorAll("[data-sc-add-var]").forEach((btn) => {
      btn.onclick = () => {
        const sc = c.spawnCurves?.[Number(btn.dataset.scAddVar)];
        if (!sc) return;
        sc.variants = sc.variants || [];
        if (sc.variants.length === 0 && sc.prototypeId) {
          sc.variants.push({ prototypeId: sc.prototypeId, weight: 1 });
        }
        sc.variants.push({ prototypeId: "", weight: 1 });
        setDirty(true, "Добавлен вариант прототипа");
        renderMapsTab();
        scheduleRender(20);
      };
    });

    host.querySelectorAll("[data-sc-del-var]").forEach((btn) => {
      btn.onclick = () => {
        const [ci, vi] = btn.dataset.scDelVar.split(":").map(Number);
        const sc = c.spawnCurves?.[ci];
        if (!sc?.variants) return;
        sc.variants.splice(vi, 1);
        setDirty(true, "Удалён вариант прототипа");
        renderMapsTab();
        scheduleRender(20);
      };
    });

    host.querySelectorAll("[data-scv-row]").forEach((row) => {
      const [ci, vi] = row.dataset.scvRow.split(":").map(Number);
      const v = c.spawnCurves?.[ci]?.variants?.[vi];
      if (!v) return;
      makeBinding(row, '[data-scvf="prototypeId"]', v, "prototypeId");
      makeBinding(row, '[data-scvf="weight"]', v, "weight", { isFloat: true });
    });

    host.querySelectorAll("[data-sc-idx]").forEach((card) => {
      const sc = c.spawnCurves?.[Number(card.dataset.scIdx)];
      if (!sc) return;
      makeBinding(card, '[data-scf="enabled"]', sc, "enabled", { isBool: true, onChange: () => { card.classList.toggle("disabled", !sc.enabled); drawViewport(); } });
      makeBinding(card, '[data-scf="name"]', sc, "name");
      makeBinding(card, '[data-scf="prototypeId"]', sc, "prototypeId");
      makeBinding(card, '[data-scf="spacing"]', sc, "spacing", { isFloat: true });
      makeBinding(card, '[data-scf="spacingJitter"]', sc, "spacingJitter", { isFloat: true });
      makeBinding(card, '[data-scf="lateralOffset"]', sc, "lateralOffset", { isFloat: true });
      makeBinding(card, '[data-scf="lateralSpread"]', sc, "lateralSpread", { isFloat: true });
      makeBinding(card, '[data-scf="avoidWater"]', sc, "avoidWater", { isBool: true });
      makeBinding(card, '[data-scf="blocksSpawn"]', sc, "blocksSpawn", { isBool: true });
      const colInp = card.querySelector('[data-scf="colorHex"]');
      if (colInp) {
        colInp.addEventListener("input", () => {
          sc.colorHex = colInp.value;
          card.style.borderLeftColor = colInp.value;
          drawViewport();
        });
        colInp.addEventListener("change", () => setDirty(true, "Цвет кривой"));
      }
    });


    if ($("btnClearBoxes")) $("btnClearBoxes").onclick = () => { c.staticZones = []; c.roadLinks = []; c.blockedRoadLinks = []; app.selectedItem = null; app.linkSourceKey = null; setDirty(true, "Очистка статик-зон"); renderPoiTab(); renderSelectionPanel(); scheduleRender(40); };
    if ($("btnClearExcl")) $("btnClearExcl").onclick = () => { c.riverExclusionZones = []; app.selectedItem = null; setDirty(true, "Очистка отступов"); renderPoiTab(); renderSelectionPanel(); scheduleRender(40); };
    host.querySelectorAll("[data-pick-static]").forEach((el) => el.onclick = () => { app.selectedItem = { kind: "static", index: Number(el.dataset.pickStatic) }; renderSelectionPanel(); renderPoiTab(); drawViewport(); });
    host.querySelectorAll("[data-pick-excl]").forEach((el) => el.onclick = () => { app.selectedItem = { kind: "exclusion", index: Number(el.dataset.pickExcl) }; renderSelectionPanel(); renderPoiTab(); drawViewport(); });
    host.querySelectorAll("[data-del-box]").forEach((b) => b.onclick = () => {
      const idx = Number(b.dataset.delBox);
      const removed = c.staticZones[idx];
      if (removed) cleanupLinksForKey(getZoneKey(removed, idx));
      c.staticZones.splice(idx, 1);
      app.selectedItem = null;
      app.linkSourceKey = null;
      setDirty(true, "Удаление статик-зоны");
      renderPoiTab();
      renderSelectionPanel();
      scheduleRender(40);
    });
    host.querySelectorAll("[data-del-excl]").forEach((b) => b.onclick = () => {
      c.riverExclusionZones.splice(Number(b.dataset.delExcl), 1);
      app.selectedItem = null;
      setDirty(true, "Удаление отступа реки");
      renderPoiTab();
      renderSelectionPanel();
      scheduleRender(40);
    });

        $("btnAddPreset").onclick = () => {
      app.poiPresets.push({
        id: `MedievalPoi${app.poiPresets.length + 1}`,
        mapPath: "/Maps/Imperial/Medieval/Structures/example.yml",
        markAsStatic: true,
        registerAsRoadHub: true,
        roadGateOffsets: [],
        riverExclusionPadding: 12,
        allowedBiomes: [],
        allowWater: false,
        allowRandomRotation: true,
        minSpacing: 64,
        footprintRadius: 24
      });
      setDirty(true);
      renderPoiTab();
    };
    host.querySelectorAll("[data-del-preset]").forEach((b) => b.onclick = () => {
      app.poiPresets.splice(Number(b.dataset.delPreset), 1);
      setDirty(true);
      renderPoiTab();
      scheduleRender(80);
    });
    host.querySelectorAll("[data-pi]").forEach((card) => {
      const p = app.poiPresets[Number(card.dataset.pi)];
      makeBinding(card, '[data-pk="id"]', p, "id");
      makeBinding(card, '[data-pk="mapPath"]', p, "mapPath");
      makeBinding(card, '[data-pk="footprintRadius"]', p, "footprintRadius", { isFloat: true });
      makeBinding(card, '[data-pk="riverExclusionPadding"]', p, "riverExclusionPadding", { isFloat: true });
      makeBinding(card, '[data-pk="minSpacing"]', p, "minSpacing", { isFloat: true });
      makeBinding(card, '[data-pk="markAsStatic"]', p, "markAsStatic", { isBool: true });
      makeBinding(card, '[data-pk="registerAsRoadHub"]', p, "registerAsRoadHub", { isBool: true });
      makeBinding(card, '[data-pk="allowWater"]', p, "allowWater", { isBool: true });
    });

    $("btnAddFixed").onclick = () => {
      c.fixedPois.push({
        preset: app.poiPresets[0]?.id || "MedievalCityExample",
        x: 0,
        y: 0,
        rotationDegrees: 0
      });
      setDirty(true);
      renderPoiTab();
      scheduleRender(80);
    };
    host.querySelectorAll("[data-del-fp]").forEach((b) => b.onclick = () => {
      c.fixedPois.splice(Number(b.dataset.delFp), 1);
      setDirty(true);
      renderPoiTab();
      scheduleRender(80);
    });
    host.querySelectorAll("[data-fpi]").forEach((card) => {
      const fp = c.fixedPois[Number(card.dataset.fpi)];
      makeBinding(card, '[data-fpk="preset"]', fp, "preset");
      makeBinding(card, '[data-fpk="x"]', fp, "x", { isFloat: true });
      makeBinding(card, '[data-fpk="y"]', fp, "y", { isFloat: true });
      makeBinding(card, '[data-fpk="rotationDegrees"]', fp, "rotationDegrees", { isFloat: true });
    });

    $("btnAddRandom").onclick = () => {
      c.randomPois.push({
        preset: app.poiPresets[0]?.id || "MedievalWatchtowerExample",
        count: 4,
        minDistanceFromOrigin: 160,
        maxDistanceFromOrigin: Math.round(c.islandRadius * 0.7),
        maxAttemptsPerPoi: 80
      });
      setDirty(true);
      renderPoiTab();
    };
    host.querySelectorAll("[data-del-rp]").forEach((b) => b.onclick = () => {
      c.randomPois.splice(Number(b.dataset.delRp), 1);
      setDirty(true);
      renderPoiTab();
    });
    host.querySelectorAll("[data-rpi]").forEach((card) => {
      const rp = c.randomPois[Number(card.dataset.rpi)];
      makeBinding(card, '[data-rpk="preset"]', rp, "preset");
      makeBinding(card, '[data-rpk="count"]', rp, "count", { isInt: true });
      makeBinding(card, '[data-rpk="minDistanceFromOrigin"]', rp, "minDistanceFromOrigin", { isFloat: true });
      makeBinding(card, '[data-rpk="maxDistanceFromOrigin"]', rp, "maxDistanceFromOrigin", { isFloat: true });
    });
    applyCollapsibleSections(host, "poi");
  }


  function previewHexCoverage(cz) {
    const minX = Math.min(cz.minX, cz.maxX), maxX = Math.max(cz.minX, cz.maxX);
    const minY = Math.min(cz.minY, cz.maxY), maxY = Math.max(cz.minY, cz.maxY);
    const w = maxX - minX, h = maxY - minY;
    const r = Math.max(1, Number(cz.radius) || 16);
    if (w < 1 || h < 1) return [];
    const cx = (minX + maxX) * 0.5, cy = (minY + maxY) * 0.5;
    const isEl = cz.shape === "Ellipse";
    const maxExt = isEl ? Math.max(w * 0.5, h * 0.5) : Math.hypot(w * 0.5, h * 0.5);
    if (maxExt <= r * 0.99) return [[cx, cy]];
    const ov = Math.max(0.45, Math.min(1.6, Number(cz.overlapFactor) || 0.92));
    const dx = Math.max(1.5, Math.sqrt(3) * r * ov);
    const dy = Math.max(1.5, 1.5 * r * ov);
    const pts = [];
    const halfRows = Math.ceil((h * 0.5 + r) / dy);
    const halfCols = Math.ceil((w * 0.5 + r) / dx);
    for (let row = -halfRows; row <= halfRows && pts.length < 400; row++) {
      const py = cy + row * dy;
      const xo = (Math.abs(row) & 1) ? dx * 0.5 : 0;
      for (let col = -halfCols; col <= halfCols && pts.length < 400; col++) {
        const px = cx + col * dx + xo;
        const nearX = Math.max(minX, Math.min(maxX, px));
        const nearY = Math.max(minY, Math.min(maxY, py));
        const unrotIn = isEl ? ((((nearX - cx) / (w * 0.5)) ** 2 + ((nearY - cy) / (h * 0.5)) ** 2) <= 1) : true;
        if (Math.hypot(px - nearX, py - nearY) <= r * 0.65 && unrotIn) {
          const rp = rotatePt(px, py, cx, cy, cz.rotationDegrees || 0);
          pts.push([rp.x, rp.y]);
        }
      }
    }
    return pts;
  }

  function normalizeDeg(deg) {
    let v = Number(deg) || 0;
    while (v > 180) v -= 360;
    while (v < -180) v += 360;
    return Math.round(v * 10) / 10;
  }

  function rotatePt(px, py, cx, cy, deg) {
    if (!deg || Math.abs(deg) <= 0.05) return { x: px, y: py };
    const rad = deg * Math.PI / 180;
    const cos = Math.cos(rad);
    const sin = Math.sin(rad);
    const dx = px - cx;
    const dy = py - cy;
    return { x: cx + dx * cos - dy * sin, y: cy + dx * sin + dy * cos };
  }

  function pointInZone(wx, wy, z) {
    const minX = Math.min(z.minX, z.maxX), maxX = Math.max(z.minX, z.maxX);
    const minY = Math.min(z.minY, z.maxY), maxY = Math.max(z.minY, z.maxY);
    const cx = (minX + maxX) * 0.5, cy = (minY + maxY) * 0.5;
    const p = rotatePt(wx, wy, cx, cy, -(z.rotationDegrees || 0));
    if (p.x < minX || p.x > maxX || p.y < minY || p.y > maxY) return false;
    if (z.shape !== "Ellipse") return true;
    const rx = (maxX - minX) * 0.5, ry = (maxY - minY) * 0.5;
    if (rx <= 0.1 || ry <= 0.1) return false;
    const dx = (p.x - cx) / rx, dy = (p.y - cy) / ry;
    return dx * dx + dy * dy <= 1;
  }

  function makeNodeId(prefix) {
    return `${prefix}_${Math.random().toString(36).slice(2, 8)}${Date.now().toString(36).slice(-3)}`;
  }

  function ensureAllNodeIds() {
    if (!app.config) return;
    for (const sz of app.config.staticZones || []) {
      if (!sz.id) sz.id = makeNodeId("zone");
    }
    for (const ez of app.config.riverExclusionZones || []) {
      if (!ez.id) ez.id = makeNodeId("excl");
    }
    for (const cz of app.config.coverageZones || []) {
      if (!cz.id) cz.id = makeNodeId("cov");
    }
    for (const rt of app.config.roadTargetPoints || []) {
      if (!rt.id) rt.id = makeNodeId("rt");
    }
  }

  function buildZoneRotationsMap() {
    const map = {};
    if (!app.config) return map;
    const put = (list, prefix) => {
      (list || []).forEach((z, i) => {
        const deg = Number(z.rotationDegrees || 0);
        if (Math.abs(deg) <= 0.05) return;
        const key = z.id || (z.name ? `${prefix}:${z.name}` : `${prefix}:${i}`);
        map[key] = Math.round(deg * 100) / 100;
      });
    };
    put(app.config.staticZones, "zone");
    put(app.config.riverExclusionZones, "excl");
    put(app.config.coverageZones, "cov");
    return map;
  }

  function applyZoneRotationsMap(map) {
    if (!app.config || !map) return;
    const read = (list, prefix) => {
      (list || []).forEach((z, i) => {
        const r = map[z.id] ?? (z.name ? map[`${prefix}:${z.name}`] : undefined) ?? map[`${prefix}:${i}`] ?? 0;
        z.rotationDegrees = Number(r) || 0;
      });
    };
    read(app.config.staticZones, "zone");
    read(app.config.riverExclusionZones, "excl");
    read(app.config.coverageZones, "cov");
  }

  function getBridgeAnchor(br) {
    return {
      x: br.origX !== undefined ? br.origX : (br.cx ?? (br.minX + br.maxX + 1) * 0.5),
      y: br.origY !== undefined ? br.origY : (br.cy ?? (br.minY + br.maxY + 1) * 0.5)
    };
  }

  function findBridgeOverride(br) {
    if (!br || !app.bridgeOverrides) return null;
    if (br.overrideId) {
      const byId = app.bridgeOverrides.find((o) => o.id === br.overrideId);
      if (byId) return byId;
    }
    const anc = getBridgeAnchor(br);
    let best = null;
    let bestSq = 14 * 14;
    for (const o of app.bridgeOverrides) {
      const dSq = (o.x - anc.x) ** 2 + (o.y - anc.y) ** 2;
      if (dSq <= bestSq) { bestSq = dSq; best = o; }
    }
    return best;
  }

  function ensureBridgeOverride(br) {
    let ov = findBridgeOverride(br);
    if (!ov) {
      const anc = getBridgeAnchor(br);
      ov = {
        id: makeNodeId("br"),
        x: Math.round(anc.x * 10) / 10,
        y: Math.round(anc.y * 10) / 10,
        disabled: false,
        kind: "Auto",
        orientation: "Auto",
        widthTiles: 0,
        archOffsetTiles: null,
        rotationDegrees: Number(br.rotationDeg || 0)
      };
      app.bridgeOverrides = app.bridgeOverrides || [];
      app.bridgeOverrides.push(ov);
      br.overrideId = ov.id;
    }
    if (app.selectedItem?.kind === "autoBridge") app.selectedItem.overrideId = ov.id;
    return ov;
  }

  function removeBridgeOverride(br) {
    const ov = findBridgeOverride(br);
    if (!ov) return;
    app.bridgeOverrides = (app.bridgeOverrides || []).filter((o) => o.id !== ov.id);
    if (br) br.overrideId = "";
    if (app.selectedItem?.kind === "autoBridge") app.selectedItem.overrideId = "";
  }

  function isBridgeSelected(br) {
    const sel = app.selectedItem;
    if (!sel || sel.kind !== "autoBridge" || !br) return false;
    if (sel.overrideId && br.overrideId && sel.overrideId === br.overrideId) return true;
    const anc = getBridgeAnchor(br);
    return Math.hypot(anc.x - sel.origX, anc.y - sel.origY) <= 8;
  }

  function getSelectedBridgeOverlay() {
    const sel = app.selectedItem;
    if (!sel || sel.kind !== "autoBridge") return null;
    const list = app.overlays?.bridges || [];
    const hit = list.find((br) => isBridgeSelected(br));
    return hit || sel.bridgeSnapshot || null;
  }

  function pointInBridge(wx, wy, br) {
    const cx = br.cx !== undefined ? br.cx : (br.minX + br.maxX + 1) * 0.5;
    const cy = br.cy !== undefined ? br.cy : (br.minY + br.maxY + 1) * 0.5;
    const p = rotatePt(wx, wy, cx, cy, -(br.rotationDeg || 0));
    const pad = Math.max(1.5, Math.abs(br.arch || 0) + 1.0);
    return p.x >= br.minX - pad && p.x <= br.maxX + 1 + pad &&
           p.y >= br.minY - pad && p.y <= br.maxY + 1 + pad;
  }

  function getZoneKey(sz, idx) {
    if (sz.id) return sz.id;
    return sz.name ? `zone:${sz.name}` : `zone:${idx}`;
  }

  function getRoadTargetKey(rt, idx) {
    if (rt.id) return rt.id;
    return rt.name ? `rt:${rt.name}` : `rt:${idx}`;
  }

  function getSelectedObject() {
    const sel = app.selectedItem;
    if (!sel || !app.config) return null;
    if (sel.kind === "static") return app.config.staticZones[sel.index] || null;
    if (sel.kind === "exclusion") return app.config.riverExclusionZones[sel.index] || null;
    if (sel.kind === "coverage") return app.config.coverageZones[sel.index] || null;
    if (sel.kind === "roadTarget") return app.config.roadTargetPoints[sel.index] || null;
    if (sel.kind === "bridgePoint") return app.config.bridgePoints[sel.index] || null;
    if (sel.kind === "riverAnchor") return app.riverAnchors[sel.index] || null;
    if (sel.kind === "autoBridge") return getSelectedBridgeOverlay();
    return null;
  }

  function getSelectedRoadKey() {
    const sel = app.selectedItem;
    const obj = getSelectedObject();
    if (!sel || !obj) return null;
    if (sel.kind === "roadTarget") return getRoadTargetKey(obj, sel.index);
    if (sel.kind === "static" && obj.registerHub) return getZoneKey(obj, sel.index);
    return null;
  }

  function getAllRoadNodes() {
    const out = [];
    if (!app.config) return out;
    (app.config.staticZones || []).forEach((sz, i) => {
      if (!sz.registerHub) return;
      out.push({
        key: getZoneKey(sz, i),
        label: `▭ ${sz.name || `Зона #${i + 1}`}`,
        kind: "static",
        index: i,
        x: (sz.minX + sz.maxX) * 0.5,
        y: (sz.minY + sz.maxY) * 0.5
      });
    });
    (app.config.roadTargetPoints || []).forEach((rt, i) => {
      out.push({
        key: getRoadTargetKey(rt, i),
        label: `◆ ${rt.name || `Дорога #${i + 1}`}`,
        kind: "roadTarget",
        index: i,
        x: rt.x,
        y: rt.y
      });
    });
    return out;
  }

  function sameEdge(a1, b1, a2, b2) {
    return (a1 === a2 && b1 === b2) || (a1 === b2 && b1 === a2);
  }

  function addRoadLink(keyA, keyB) {
    if (!app.config || !keyA || !keyB || keyA === keyB) return;
    ensureAllNodeIds();
    app.config.roadLinks = app.config.roadLinks || [];
    app.config.blockedRoadLinks = (app.config.blockedRoadLinks || []).filter((l) => !sameEdge(l.from, l.to, keyA, keyB));
    if (!app.config.roadLinks.some((l) => sameEdge(l.from, l.to, keyA, keyB))) {
      app.config.roadLinks.push({ from: keyA, to: keyB });
    }
    app.linkSourceKey = null;
    setDirty(true);
    renderSelectionPanel();
    renderActiveSidebarTab();
    scheduleRender(25);
    showToast("Связь дорог добавлена.", "ok", 1800);
  }

  function breakRoadLink(keyA, keyB) {
    if (!app.config || !keyA || !keyB || keyA === keyB) return;
    app.config.roadLinks = (app.config.roadLinks || []).filter((l) => !sameEdge(l.from, l.to, keyA, keyB));
    app.config.blockedRoadLinks = app.config.blockedRoadLinks || [];
    if (!app.config.blockedRoadLinks.some((l) => sameEdge(l.from, l.to, keyA, keyB))) {
      app.config.blockedRoadLinks.push({ from: keyA, to: keyB });
    }
    setDirty(true);
    renderSelectionPanel();
    renderActiveSidebarTab();
    scheduleRender(25);
    showToast("Связь дорог разорвана.", "ok", 1800);
  }

  function restoreBlockedLink(keyA, keyB) {
    if (!app.config || !keyA || !keyB) return;
    app.config.blockedRoadLinks = (app.config.blockedRoadLinks || []).filter((l) => !sameEdge(l.from, l.to, keyA, keyB));
    setDirty(true);
    renderSelectionPanel();
    renderActiveSidebarTab();
    scheduleRender(25);
    showToast("Связь удалена.", "ok", 1800);
  }

  function cleanupLinksForKey(key) {
    if (!app.config || !key) return;
    app.config.roadLinks = (app.config.roadLinks || []).filter((l) => l.from !== key && l.to !== key);
    app.config.blockedRoadLinks = (app.config.blockedRoadLinks || []).filter((l) => l.from !== key && l.to !== key);
  }

  function getZoneHandles(z) {
    const minX = Math.min(z.minX, z.maxX), maxX = Math.max(z.minX, z.maxX);
    const minY = Math.min(z.minY, z.maxY), maxY = Math.max(z.minY, z.maxY);
    const cx = (minX + maxX) * 0.5, cy = (minY + maxY) * 0.5;
    const rot = z.rotationDegrees || 0;
    const mx = cx, my = cy;
    const raw = [
      { id: "nw", wx: minX, wy: maxY, cursor: "nwse-resize" },
      { id: "n",  wx: mx,   wy: maxY, cursor: "ns-resize" },
      { id: "ne", wx: maxX, wy: maxY, cursor: "nesw-resize" },
      { id: "e",  wx: maxX, wy: my,   cursor: "ew-resize" },
      { id: "se", wx: maxX, wy: minY, cursor: "nwse-resize" },
      { id: "s",  wx: mx,   wy: minY, cursor: "ns-resize" },
      { id: "sw", wx: minX, wy: minY, cursor: "nesw-resize" },
      { id: "w",  wx: minX, wy: my,   cursor: "ew-resize" }
    ];
    return raw.map((h) => {
      const rw = rotatePt(h.wx, h.wy, cx, cy, rot);
      const sp = worldToScreen(rw.x, rw.y);
      return { id: h.id, x: sp.x, y: sp.y, cursor: h.cursor };
    });
  }

  function hitZoneHandle(sx, sy, z) {
    for (const h of getZoneHandles(z)) {
      if (Math.abs(sx - h.x) <= 9 && Math.abs(sy - h.y) <= 9) return h;
    }
    return null;
  }

  function getRotateHandle(item, obj) {
    if (!item || !obj) return null;
    let cx, cy, halfH, rot;
    if (item.kind === "static" || item.kind === "exclusion" || item.kind === "coverage") {
      const minX = Math.min(obj.minX, obj.maxX), maxX = Math.max(obj.minX, obj.maxX);
      const minY = Math.min(obj.minY, obj.maxY), maxY = Math.max(obj.minY, obj.maxY);
      cx = (minX + maxX) * 0.5;
      cy = (minY + maxY) * 0.5;
      halfH = (maxY - minY) * 0.5;
      rot = obj.rotationDegrees || 0;
    } else if (item.kind === "autoBridge") {
      cx = obj.cx !== undefined ? obj.cx : (obj.minX + obj.maxX + 1) * 0.5;
      cy = obj.cy !== undefined ? obj.cy : (obj.minY + obj.maxY + 1) * 0.5;
      halfH = (obj.maxY - obj.minY + 1) * 0.5;
      rot = obj.rotationDeg || 0;
    } else {
      return null;
    }
    const sc = worldToScreen(cx, cy);
    const topW = rotatePt(cx, cy + halfH, cx, cy, rot);
    const topS = worldToScreen(topW.x, topW.y);
    const vx = topS.x - sc.x;
    const vy = topS.y - sc.y;
    const len = Math.hypot(vx, vy);
    const nx = len > 0.01 ? vx / len : 0;
    const ny = len > 0.01 ? vy / len : -1;
    return {
      cx, cy, rot,
      ax: topS.x, ay: topS.y,
      hx: topS.x + nx * 26,
      hy: topS.y + ny * 26
    };
  }

  function hitRotateHandle(sx, sy) {
    const sel = app.selectedItem;
    if (!sel) return null;
    if (sel.kind !== "static" && sel.kind !== "exclusion" && sel.kind !== "coverage" && sel.kind !== "autoBridge") return null;
    const obj = getSelectedObject();
    const rh = getRotateHandle(sel, obj);
    if (!rh) return null;
    return Math.hypot(sx - rh.hx, sy - rh.hy) <= 12 ? rh : null;
  }

  // ---- Interactive Spawn Curve Geometry Helpers ----
  function getSpawnCurveById(id) {
    return (app.config?.spawnCurves || []).find((sc) => sc.id === id) || null;
  }

  function getActiveSpawnCurve() {
    return app.activeSpawnCurveId ? getSpawnCurveById(app.activeSpawnCurveId) : null;
  }

  function getSpawnCurveSegments(sc) {
    const nodes = sc?.nodes || [];
    const n = nodes.length;
    if (n < 2) return [];
    const segCount = sc.closed ? n : n - 1;
    const out = [];
    for (let i = 0; i < segCount; i++) {
      const a = nodes[i];
      const b = nodes[(i + 1) % n];
      out.push({
        segIdx: i,
        aIdx: i,
        bIdx: (i + 1) % n,
        p0: { x: a.x, y: a.y },
        p1: { x: a.x + (a.outDx || 0), y: a.y + (a.outDy || 0) },
        p2: { x: b.x + (b.inDx || 0), y: b.y + (b.inDy || 0) },
        p3: { x: b.x, y: b.y }
      });
    }
    return out;
  }

  function evalCubicPt(p0, p1, p2, p3, t) {
    const mt = 1 - t;
    return {
      x: mt * mt * mt * p0.x + 3 * mt * mt * t * p1.x + 3 * mt * t * t * p2.x + t * t * t * p3.x,
      y: mt * mt * mt * p0.y + 3 * mt * mt * t * p1.y + 3 * mt * t * t * p2.y + t * t * t * p3.y
    };
  }

  function previewSpawnCurvePoints(sc) {
    const segs = getSpawnCurveSegments(sc);
    if (segs.length === 0) return [];
    const isLocLine = sc.kind === "LocationLine";
    if (isLocLine) {
      const maxLine = 4000;
      const seen = new Set();
      const out = [];
      let hasPrev = false, px = 0, py = 0;
      const addTile = (tx, ty) => {
        if (out.length >= maxLine) return;
        const k = `${tx},${ty}`;
        if (seen.has(k)) return;
        seen.add(k);
        out.push([tx, ty, sc.prototypeId || ""]);
      };
      const emit4 = (x0, y0, x1, y1) => {
        let x = x0, y = y0;
        const dx = Math.abs(x1 - x0), dy = Math.abs(y1 - y0);
        const sx = x0 < x1 ? 1 : -1, sy = y0 < y1 ? 1 : -1;
        let err = dx - dy;
        addTile(x, y);
        while ((x !== x1 || y !== y1) && out.length < maxLine) {
          const e2 = err * 2;
          if (e2 > -dy && e2 < dx) {
            addTile(x + sx, y);
            err -= dy; x += sx;
            err += dx; y += sy;
            addTile(x, y);
          } else if (e2 > -dy) {
            err -= dy; x += sx;
            addTile(x, y);
          } else {
            err += dx; y += sy;
            addTile(x, y);
          }
        }
      };
      for (let si = 0; si < segs.length && out.length < maxLine; si++) {
        const s = segs[si];
        const approx = Math.hypot(s.p1.x - s.p0.x, s.p1.y - s.p0.y) +
                       Math.hypot(s.p2.x - s.p1.x, s.p2.y - s.p1.y) +
                       Math.hypot(s.p3.x - s.p2.x, s.p3.y - s.p2.y);
        const steps = Math.max(16, Math.min(300, Math.ceil(approx * 2)));
        for (let k = si === 0 ? 0 : 1; k <= steps && out.length < maxLine; k++) {
          const pt = evalCubicPt(s.p0, s.p1, s.p2, s.p3, k / steps);
          const tx = Math.floor(pt.x), ty = Math.floor(pt.y);
          if (!hasPrev) { addTile(tx, ty); hasPrev = true; }
          else if (tx !== px || ty !== py) emit4(px, py, tx, ty);
          px = tx; py = ty;
        }
      }
      return out;
    }

    const polyPts = [];
    const polyLen = [];
    let totalLen = 0;
    for (let si = 0; si < segs.length; si++) {
      const s = segs[si];
      const approx = Math.hypot(s.p1.x - s.p0.x, s.p1.y - s.p0.y) +
                     Math.hypot(s.p2.x - s.p1.x, s.p2.y - s.p1.y) +
                     Math.hypot(s.p3.x - s.p2.x, s.p3.y - s.p2.y);
      const steps = Math.max(12, Math.min(80, Math.ceil(approx / 2)));
      for (let k = si === 0 ? 0 : 1; k <= steps; k++) {
        const pt = evalCubicPt(s.p0, s.p1, s.p2, s.p3, k / steps);
        if (polyPts.length > 0) {
          const prev = polyPts[polyPts.length - 1];
          totalLen += Math.hypot(pt.x - prev.x, pt.y - prev.y);
        }
        polyPts.push(pt);
        polyLen.push(totalLen);
      }
    }
    const spacing = Math.max(0.5, Number(sc.spacing) || 4);
    const latOff = Number(sc.lateralOffset) || 0;
    const seen = new Set();
    const out = [];
    const maxPts = 1200;
    const sampleAt = (dist) => {
      if (out.length >= maxPts) return;
      const cd = sc.closed && totalLen > 0.001 ? ((dist % totalLen) + totalLen) % totalLen : Math.max(0, Math.min(totalLen, dist));
      let idx = 1;
      while (idx < polyLen.length - 1 && polyLen[idx] < cd) idx++;
      const l0 = polyLen[idx - 1], l1 = polyLen[idx];
      const f = l1 - l0 > 0.0001 ? (cd - l0) / (l1 - l0) : 0;
      const a = polyPts[idx - 1], b = polyPts[idx];
      let x = a.x + (b.x - a.x) * f, y = a.y + (b.y - a.y) * f;
      if (latOff !== 0) {
        const dx = b.x - a.x, dy = b.y - a.y, l = Math.hypot(dx, dy);
        if (l > 0.0001) { x += (-dy / l) * latOff; y += (dx / l) * latOff; }
      }
      const tx = Math.floor(x), ty = Math.floor(y);
      const key = `${tx},${ty}`;
      if (seen.has(key)) return;
      seen.add(key);
      out.push([tx, ty, ""]);
    };
    if (totalLen < 0.5) {
      sampleAt(0);
      return out;
    }
    if (sc.closed) {
      const cnt = Math.max(1, Math.min(maxPts, Math.round(totalLen / spacing)));
      const eff = totalLen / cnt;
      for (let k = 0; k < cnt; k++) sampleAt(k * eff);
    } else {
      let lastD = 0;
      for (let d = 0; d <= totalLen && out.length < maxPts; d += spacing) { sampleAt(d); lastD = d; }
      if (totalLen - lastD >= spacing * 0.45 && out.length < maxPts) sampleAt(totalLen);
    }
    return out;
  }

  function autoSmoothSingleNode(sc, idx) {
    const nodes = sc?.nodes || [];
    const n = nodes.length;
    if (n < 2) return;
    const nd = nodes[idx];
    const hasPrev = sc.closed || idx > 0;
    const hasNext = sc.closed || idx < n - 1;
    const prev = hasPrev ? nodes[(idx - 1 + n) % n] : null;
    const next = hasNext ? nodes[(idx + 1) % n] : null;
    if (prev && next) {
      const dx = next.x - prev.x, dy = next.y - prev.y;
      const len = Math.hypot(dx, dy) || 1;
      const ux = dx / len, uy = dy / len;
      const dPrev = Math.hypot(nd.x - prev.x, nd.y - prev.y) * 0.28;
      const dNext = Math.hypot(next.x - nd.x, next.y - nd.y) * 0.28;
      nd.inDx = -ux * dPrev; nd.inDy = -uy * dPrev;
      nd.outDx = ux * dNext; nd.outDy = uy * dNext;
    } else if (next) {
      nd.inDx = 0; nd.inDy = 0;
      nd.outDx = (next.x - nd.x) * 0.25; nd.outDy = (next.y - nd.y) * 0.25;
    } else if (prev) {
      nd.inDx = (prev.x - nd.x) * 0.25; nd.inDy = (prev.y - nd.y) * 0.25;
      nd.outDx = 0; nd.outDy = 0;
    }
    nd.smooth = true;
  }

  function autoSmoothCurveHandles(sc) {
    const nodes = sc?.nodes || [];
    for (let i = 0; i < nodes.length; i++) autoSmoothSingleNode(sc, i);
  }

  function insertNodeOnCurve(sc, segIdx, t) {
    const nodes = sc.nodes;
    const n = nodes.length;
    const bIdx = (segIdx + 1) % n;
    const a = nodes[segIdx];
    const b = nodes[bIdx];
    const p0 = { x: a.x, y: a.y };
    const p1 = { x: a.x + (a.outDx || 0), y: a.y + (a.outDy || 0) };
    const p2 = { x: b.x + (b.inDx || 0), y: b.y + (b.inDy || 0) };
    const p3 = { x: b.x, y: b.y };

    const lerp = (u, v) => ({ x: u.x + (v.x - u.x) * t, y: u.y + (v.y - u.y) * t });
    const p01 = lerp(p0, p1);
    const p12 = lerp(p1, p2);
    const p23 = lerp(p2, p3);
    const p012 = lerp(p01, p12);
    const p123 = lerp(p12, p23);
    const mid = lerp(p012, p123);

    a.outDx = p01.x - p0.x; a.outDy = p01.y - p0.y;
    b.inDx = p23.x - p3.x; b.inDy = p23.y - p3.y;

    let inDx = p012.x - mid.x, inDy = p012.y - mid.y;
    let outDx = p123.x - mid.x, outDy = p123.y - mid.y;

    // On a straight line between Point 1 and Point 2, immediately give collinear tangent handles
    // so the entry/exit angle handles are visible and draggable right after clicking the line!
    if (Math.hypot(inDx, inDy) < 2 || Math.hypot(outDx, outDy) < 2) {
      const dx = p3.x - p0.x, dy = p3.y - p0.y;
      const chord = Math.hypot(dx, dy) || 1;
      const ux = dx / chord, uy = dy / chord;
      const hLen = Math.max(8, Math.min(48, chord * 0.22));
      inDx = -ux * hLen; inDy = -uy * hLen;
      outDx = ux * hLen; outDy = uy * hLen;
    }

    const newNode = {
      x: Math.round(mid.x * 10) / 10,
      y: Math.round(mid.y * 10) / 10,
      inDx: Math.round(inDx * 10) / 10,
      inDy: Math.round(inDy * 10) / 10,
      outDx: Math.round(outDx * 10) / 10,
      outDy: Math.round(outDy * 10) / 10,
      smooth: true
    };
    const insertIdx = segIdx + 1;
    nodes.splice(insertIdx, 0, newNode);
    app.selectedCurveNodeIdx = insertIdx;
    return insertIdx;
  }

  function hitSpawnCurveHandle(sx, sy) {
    const sc = getActiveSpawnCurve();
    if (!sc || !sc.nodes) return null;
    const idx = app.selectedCurveNodeIdx;
    if (idx < 0 || idx >= sc.nodes.length) return null;
    const nd = sc.nodes[idx];
    for (const [kind, dx, dy] of [["in", nd.inDx || 0, nd.inDy || 0], ["out", nd.outDx || 0, nd.outDy || 0]]) {
      if (Math.hypot(dx, dy) < 0.01) continue;
      const sp = worldToScreen(nd.x + dx, nd.y + dy);
      if (Math.hypot(sx - sp.x, sy - sp.y) <= 11) return { curveId: sc.id, nodeIdx: idx, mode: kind };
    }
    return null;
  }

  function hitSpawnCurveNode(sx, sy, onlyActive = false) {
    const curves = app.config?.spawnCurves || [];
    const active = getActiveSpawnCurve();
    const order = active ? [active, ...curves.filter((c) => c.id !== active.id)] : curves;
    for (const sc of order) {
      if (onlyActive && sc.id !== app.activeSpawnCurveId) continue;
      const isVis = sc.kind === "LocationLine" ? $("ovLocationLines")?.checked : $("ovSpawnCurves")?.checked;
      if (!isVis && sc.id !== app.activeSpawnCurveId) continue;
      const nodes = sc.nodes || [];
      for (let i = nodes.length - 1; i >= 0; i--) {
        const sp = worldToScreen(nodes[i].x, nodes[i].y);
        if (Math.hypot(sx - sp.x, sy - sp.y) <= 11) return { curveId: sc.id, nodeIdx: i };
      }
    }
    return null;
  }

  function hitSpawnCurveLine(sx, sy, onlyCurveId = null) {
    const curves = app.config?.spawnCurves || [];
    let best = null;
    let bestDist = 11;
    for (const sc of curves) {
      if (onlyCurveId && sc.id !== onlyCurveId) continue;
      const isVis = sc.kind === "LocationLine" ? $("ovLocationLines")?.checked : $("ovSpawnCurves")?.checked;
      if (!isVis && sc.id !== app.activeSpawnCurveId) continue;
      const segs = getSpawnCurveSegments(sc);
      for (const s of segs) {
        const steps = 28;
        let prev = evalCubicPt(s.p0, s.p1, s.p2, s.p3, 0);
        let prevS = worldToScreen(prev.x, prev.y);
        for (let k = 1; k <= steps; k++) {
          const t1 = k / steps;
          const t0 = (k - 1) / steps;
          const curr = evalCubicPt(s.p0, s.p1, s.p2, s.p3, t1);
          const currS = worldToScreen(curr.x, curr.y);
          const vx = currS.x - prevS.x, vy = currS.y - prevS.y;
          const l2 = vx * vx + vy * vy;
          const u = l2 > 0.0001 ? Math.max(0, Math.min(1, ((sx - prevS.x) * vx + (sy - prevS.y) * vy) / l2)) : 0;
          const px = prevS.x + vx * u, py = prevS.y + vy * u;
          const d = Math.hypot(sx - px, sy - py);
          if (d < bestDist) {
            bestDist = d;
            const t = t0 + (t1 - t0) * u;
            const wpt = evalCubicPt(s.p0, s.p1, s.p2, s.p3, t);
            best = { curveId: sc.id, segIdx: s.segIdx, t, wx: wpt.x, wy: wpt.y, sx: px, sy: py };
          }
          prev = curr; prevS = currS;
        }
      }
    }
    return best;
  }

  function deleteSelectedCurveNode() {
    const sc = getActiveSpawnCurve();
    if (!sc || !sc.nodes || app.selectedCurveNodeIdx < 0 || app.selectedCurveNodeIdx >= sc.nodes.length) return;
    sc.nodes.splice(app.selectedCurveNodeIdx, 1);
    if (sc.nodes.length < 2) sc.closed = false;
    app.selectedCurveNodeIdx = Math.min(app.selectedCurveNodeIdx, sc.nodes.length - 1);
    setDirty(true, "Удаление узла кривой");
    renderMapsTab();
    scheduleRender(20);
  }

  function hitAmbientEmitter(sx, sy) {
    if (!$("ovAmbientCircles")?.checked || !app.overlays?.ambientLayers) return null;
    for (let li = app.overlays.ambientLayers.length - 1; li >= 0; li--) {
      const al = app.overlays.ambientLayers[li];
      const cfg = getAmbientLayerCfg(al.id);
      if (cfg && !cfg.enabled) continue;
      for (const ep of (al.disabled || [])) {
        const sp = worldToScreen(ep[0] + 0.5, ep[1] + 0.5);
        if (Math.hypot(sx - sp.x, sy - sp.y) <= 10) return { layerId: al.id, x: ep[0], y: ep[1], isDisabled: true };
      }
      for (const ep of (al.emitters || [])) {
        const sp = worldToScreen(ep[0] + 0.5, ep[1] + 0.5);
        if (Math.hypot(sx - sp.x, sy - sp.y) <= 10) return { layerId: al.id, x: ep[0], y: ep[1], isDisabled: false };
      }
    }
    return null;
  }

  function hitMapItem(sx, sy, wp) {
    const c = app.config;
    if (!c) return null;
    if ($("ovBridgePoints")?.checked) {
      for (let i = (c.bridgePoints || []).length - 1; i >= 0; i--) {
        const p = worldToScreen(c.bridgePoints[i].x, c.bridgePoints[i].y);
        if (Math.hypot(sx - p.x, sy - p.y) <= 12) return { kind: "bridgePoint", index: i };
      }
    }
    if ($("ovRoadTargets")?.checked) {
      for (let i = (c.roadTargetPoints || []).length - 1; i >= 0; i--) {
        const p = worldToScreen(c.roadTargetPoints[i].x, c.roadTargetPoints[i].y);
        if (Math.hypot(sx - p.x, sy - p.y) <= 12) return { kind: "roadTarget", index: i };
      }
    }
    if ($("ovBridges")?.checked && app.overlays?.bridges) {
      for (let i = app.overlays.bridges.length - 1; i >= 0; i--) {
        const br = app.overlays.bridges[i];
        const cx = br.cx !== undefined ? br.cx : (br.minX + br.maxX + 1) * 0.5;
        const cy = br.cy !== undefined ? br.cy : (br.minY + br.maxY + 1) * 0.5;
        const sc = worldToScreen(cx, cy);
        if (Math.hypot(sx - sc.x, sy - sc.y) <= 10 || pointInBridge(wp.x, wp.y, br)) {
          const anc = getBridgeAnchor(br);
          return {
            kind: "autoBridge",
            overrideId: br.overrideId || "",
            origX: anc.x,
            origY: anc.y,
            bridgeSnapshot: br
          };
        }
      }
    }
    if ($("ovExcl")?.checked) {
      for (let i = (c.riverExclusionZones || []).length - 1; i >= 0; i--) {
        if (pointInZone(wp.x, wp.y, c.riverExclusionZones[i])) return { kind: "exclusion", index: i };
      }
    }
    if ($("ovStatics")?.checked) {
      for (let i = (c.staticZones || []).length - 1; i >= 0; i--) {
        if (pointInZone(wp.x, wp.y, c.staticZones[i])) return { kind: "static", index: i };
      }
    }
    return null;
  }

  function deleteSelectedItem() {
    const sel = app.selectedItem;
    if (!sel || !app.config) return;
    if (sel.kind === "static") {
      const z = app.config.staticZones[sel.index];
      if (z) cleanupLinksForKey(getZoneKey(z, sel.index));
      app.config.staticZones.splice(sel.index, 1);
    } else if (sel.kind === "exclusion") {
      app.config.riverExclusionZones.splice(sel.index, 1);
    } else if (sel.kind === "coverage") {
      app.config.coverageZones.splice(sel.index, 1);
    } else if (sel.kind === "roadTarget") {
      const rt = app.config.roadTargetPoints[sel.index];
      if (rt) cleanupLinksForKey(getRoadTargetKey(rt, sel.index));
      app.config.roadTargetPoints.splice(sel.index, 1);
    } else if (sel.kind === "bridgePoint") {
      app.config.bridgePoints.splice(sel.index, 1);
    } else if (sel.kind === "autoBridge") {
      const br = getSelectedBridgeOverlay();
      if (br) {
        const ov = ensureBridgeOverride(br);
        ov.disabled = true;
      }
    } else if (sel.kind === "riverAnchor") {
      app.riverAnchors.splice(sel.index, 1);
    }
    app.selectedItem = null;
    app.linkSourceKey = null;
    if (sel.kind !== "riverAnchor") setDirty(true, sel.kind === "autoBridge" ? "Удаление авто-моста" : "Удаление объекта");
    renderSelectionPanel();
    renderPoiTab();
    renderRiversTab();
    scheduleRender(30);
    showToast(sel.kind === "autoBridge" ? "Авто-мост скрыт (можно вернуть в списке мостов)." : "Объект удалён.", "ok", 2000);
  }

  function updateRulerBanner() {
    const banner = $("toolBanner");
    if (app.tool !== "ruler") return;
    const r = app.ruler;
    let total = 0;
    for (let i = 1; i < r.points.length; i++) {
      total += Math.hypot(r.points[i].x - r.points[i - 1].x, r.points[i].y - r.points[i - 1].y);
    }
    const summary = r.points.length >= 2
      ? `<span><b>${total.toFixed(1)} т.</b> (${(total / 16).toFixed(1)} ч.) · ~${formatWalkTime(total)}</span>`
      : r.points.length === 1
        ? `<span>Старт (${r.points[0].x}, ${r.points[0].y})</span>`
        : `<span>Кликните точку 1</span>`;

    banner.innerHTML = `
      <span>📏</span>
      <button type="button" class="btn btn-xs ${r.mode === "segment" ? "btn-active" : ""}" id="rlModeSeg">Отрезок</button>
      <button type="button" class="btn btn-xs ${r.mode === "polyline" ? "btn-active" : ""}" id="rlModePoly">Ломаная</button>
      <span class="ruler-sep">|</span>
      <label style="display:flex;align-items:center;gap:4px;font-weight:400">
        Скорость: <input type="number" id="rlSpeed" min="0.1" max="50" step="0.1" value="${r.speed}" /> т/с
      </label>
      <span class="ruler-sep">|</span>
      ${summary}
      ${r.mode === "polyline" && r.points.length > 0 && !r.locked ? `<button type="button" class="btn btn-xs" id="rlUndoPt" title="Убрать последнюю точку (Backspace)">↩</button><button type="button" class="btn btn-xs btn-primary" id="rlDone" title="Зафиксировать (Enter / ПКМ)">✓</button>` : ""}
      ${r.points.length > 0 ? `<button type="button" class="btn btn-xs btn-danger" id="rlClear" title="Сбросить">✕</button>` : ""}
    `;
    banner.classList.remove("hidden");

    const bind = (id, fn) => {
      const el = $(id);
      if (el) el.onclick = (e) => { e.stopPropagation(); fn(); };
    };
    bind("rlModeSeg", () => { r.mode = "segment"; r.points = []; r.locked = false; updateRulerBanner(); drawViewport(); });
    bind("rlModePoly", () => { r.mode = "polyline"; r.locked = false; updateRulerBanner(); drawViewport(); });
    bind("rlUndoPt", () => { r.points.pop(); r.locked = false; updateRulerBanner(); drawViewport(); });
    bind("rlDone", () => { r.locked = true; updateRulerBanner(); drawViewport(); });
    bind("rlClear", () => { r.points = []; r.locked = false; updateRulerBanner(); drawViewport(); });
    const spdInp = $("rlSpeed");
    if (spdInp) {
      spdInp.addEventListener("mousedown", (e) => e.stopPropagation());
      spdInp.addEventListener("input", () => {
        const val = parseFloat(spdInp.value);
        if (val > 0) {
          r.speed = val;
          try { localStorage.setItem("spwg_ruler_speed", String(val)); } catch {}
          drawViewport();
        }
      });
    }
  }

  function syncToolRail() {
    document.querySelectorAll("#toolRail [data-rail-tool]").forEach((btn) => {
      const rt = btn.dataset.railTool;
      let active = false;
      if (rt === "curve:river") active = app.tool === "curve" && app.curve.layer === "river";
      else if (rt === "curve:road") active = app.tool === "curve" && app.curve.layer === "road";
      else active = app.tool === rt;
      btn.classList.toggle("active", active);
    });
  }

  function setTool(tool) {
    if (tool !== "select") app.linkSourceKey = null;
    if (tool !== "ruler") app.ruler = { ...app.ruler, points: [], locked: false };
    app.tool = tool;
    syncToolRail();
    const canvas = $("mapCanvas");
    canvas.style.cursor = tool === "ruler" ? "crosshair" : "";
    canvas.classList.toggle("mode-box", tool === "box" || tool === "exclZone" || tool === "curve" || tool === "spawnCurve");
    canvas.classList.toggle("mode-anchor", tool === "roadTarget" || tool === "bridgePoint");
    canvas.classList.toggle("mode-brush", tool === "brush");
    const banner = $("toolBanner");
    if (tool === "ruler") {
      updateRulerBanner();
    } else if (tool === "select") {
      banner.textContent = app.linkSourceKey
        ? "Связь дорог: кликните другую точку дороги или статик-зону (Esc — отмена)"
        : "Выбор: клик — свойства | тяните — двигать/растянуть | ↻ — поворот (Shift = 15°) | Delete — удалить";
      banner.classList.remove("hidden");
    } else if (tool === "box") {
      banner.textContent = "Статик-зона: протяните прямоугольник на карте (форму/поворот можно сменить справа)";
      banner.classList.remove("hidden");
    } else if (tool === "exclZone") {
      banner.textContent = "Отступ рек: протяните область на карте, которую должны обходить реки";
      banner.classList.remove("hidden");
    } else if (tool === "roadTarget") {
      banner.textContent = "Точка дороги: кликните на карте (Esc — выход)";
      banner.classList.remove("hidden");
    } else if (tool === "bridgePoint") {
      banner.textContent = "Маркер моста: кликните на реку или озеро (Esc — выход)";
      banner.classList.remove("hidden");
    } else if (tool === "curve") {
      const targetName = app.curve.layer === "river" ? "Реки" : "Дороги";
      banner.textContent = !app.curve.p0
        ? `Кривая [${targetName}]: кликните точку 1 (начало)`
        : !app.curve.p3
          ? `Кривая [${targetName}]: кликните точку 2 (конец)`
          : `Кривая [${targetName}]: тяните 1/2/C1/C2 | Enter — перенести на слой | Esc — выход`;
      banner.classList.remove("hidden");
    } else if (tool === "spawnCurve") {
      const sc = getActiveSpawnCurve();
      const cnt = sc?.nodes?.length || 0;
      const lbl = sc?.name || "Кривая";
      banner.textContent = cnt === 0
        ? `Кривая [${lbl}]: кликните точку 1`
        : cnt === 1
          ? `Кривая [${lbl}]: кликните точку 2 — появится линия`
          : `Кривая [${lbl}]: клик по линии — добавить точку | тяните узлы/усики (Alt — острый угол)`;
      banner.classList.remove("hidden");
    } else if (tool === "brush") {
      const lblMap = { land: "Суша", ocean: "Океан", raise: "Выше", lower: "Ниже", flatten: "Ровно", biome: "Биом", paint: "Рисовать", erase: "Ластик", smooth: "Сглаживание" };
      const ambCfg = isAmbientLayer(app.brush.layer) ? getAmbientLayerCfg(ambientIdOf(app.brush.layer)) : null;
      const layerLbl = ambCfg ? `Эмбиент: ${ambCfg.name || ambCfg.id}` : app.brush.layer;
      banner.textContent = `Кисть [${layerLbl}]: ${lblMap[app.brush.mode] || app.brush.mode} | Shift+ЛКМ/ПКМ — сдвиг | Esc — выход`;
      banner.classList.remove("hidden");
    } else {
      banner.classList.add("hidden");
    }
    renderBrushPanel();
    renderSelectionPanel();
    if (tool === "spawnCurve" || tool === "inspect") renderPoiTab();
  }

  // ---- Command Modal ----
  async function updateCmdModal() {
    const maxR = Math.max(256, parseInt($("cmdMaxRange").value, 10) || 5000);
    const ghostR = Math.max(0, Math.min(12, parseInt($("cmdGhostRadius")?.value, 10) || 4));
    const data = await apiPost("/api/command", {
      islandRadius: app.config?.islandRadius || 768,
      seed: app.seed,
      maxRange: maxR,
      ghostRadius: ghostR,
      configId: app.config?.id || "MedievalDefaultWorldGen"
    });
    $("cmdOutput").textContent = data.command;
    if ($("cmdBakeOutput")) {
      const r = Math.max(24, Math.round(app.config?.islandRadius || 768));
      $("cmdBakeOutput").textContent = `mwgen_bake /Maps/Imperial/MedievalWorld/baked_${r}.yml`;
    }
    if ($("cmdMapOutput")) $("cmdMapOutput").textContent = data.mapCommand;
    if ($("cmdSaveOutput")) $("cmdSaveOutput").textContent = data.saveCommand;
    if ($("cmdRegenOutput")) $("cmdRegenOutput").textContent = data.regenCommand;
    $("cmdStats").textContent = `Континент: ${data.continentSize}×${data.continentSize} т. (${data.chunksAcross}×${data.chunksAcross} чанков) | Граница: ${data.borderSize}×${data.borderSize} т.`;
  }

  // ---- Export PNG ----
  function exportPng() {
    const canvas = $("mapCanvas");
    const a = document.createElement("a");
    a.download = `spworldgen_seed${app.seed}_r${Math.round(app.config?.islandRadius || 0)}.png`;
    a.href = canvas.toDataURL("image/png");
    a.click();
    showToast("PNG сохранён.", "ok", 2200);
  }

  // ---- Event Wiring ----
  function initEvents() {
    // Tabs
    document.querySelectorAll(".tab").forEach((tab) => {
      tab.onclick = () => {
        document.querySelectorAll(".tab").forEach((t) => t.classList.remove("active"));
        document.querySelectorAll(".tab-panel").forEach((p) => p.classList.remove("active"));
        tab.classList.add("active");
        $(`tab-${tab.dataset.tab}`).classList.add("active");
      };
    });

    // Collapse sidebar
    $("btnToggleSidebar").onclick = () => {
      const sb = $("sidebar");
      sb.classList.toggle("collapsed");
      $("btnToggleSidebar").textContent = sb.classList.contains("collapsed") ? "›" : "‹";
      setTimeout(() => { syncCameraAspect(); scheduleRender(30); }, 180);
    };

    // Topbar buttons & compact Seed
    if ($("btnUndo")) $("btnUndo").onclick = undoHistory;
    if ($("btnRedo")) $("btnRedo").onclick = redoHistory;
    if ($("btnHistory")) $("btnHistory").onclick = () => {
      $("historyDrawer").classList.toggle("hidden");
      if (!$("historyDrawer").classList.contains("hidden")) {
        $("inspector")?.classList.add("hidden");
        $("propPanel")?.classList.add("hidden");
      } else {
        renderSelectionPanel();
      }
      updateHistoryUi();
    };
    if ($("btnCloseHistory")) $("btnCloseHistory").onclick = () => {
      $("historyDrawer").classList.add("hidden");
      renderSelectionPanel();
    };
    if ($("btnHistUndo")) $("btnHistUndo").onclick = undoHistory;
    if ($("btnHistRedo")) $("btnHistRedo").onclick = redoHistory;
    if ($("btnHistClear")) $("btnHistClear").onclick = () => {
      app.history.entries = [];
      app.history.index = -1;
      app.history.lastStateSnap = snapshotEditorState();
      updateHistoryUi();
      showToast("Журнал изменений очищен.", "ok", 1600);
    };
    if ($("topSeedInput")) {
      $("topSeedInput").addEventListener("input", (e) => {
        app.seed = parseInt(e.target.value, 10) || 0;
        scheduleRender(60);
      });
    }
    $("btnReload").onclick = () => {
      $("moreMenu")?.classList.add("hidden");
      if (app.dirty && !confirm("Есть несохранённые изменения. Перечитать YAML с диска?")) return;
      loadInitialState(true);
    };
    $("btnSave").onclick = saveToRepo;
    $("btnRandomSeed").onclick = () => {
      app.seed = Math.floor(Math.random() * 999999) + 1;
      if ($("topSeedInput")) $("topSeedInput").value = app.seed;
      scheduleRender(40);
    };
    $("btnExportPng").onclick = () => {
      $("moreMenu")?.classList.add("hidden");
      exportPng();
    };
    if ($("btnMoreMenu") && $("moreMenu")) {
      $("btnMoreMenu").onclick = (e) => {
        e.stopPropagation();
        $("ovMenu")?.classList.add("hidden");
        $("moreMenu").classList.toggle("hidden");
      };
      $("moreMenu").onclick = (e) => e.stopPropagation();
    }
    if ($("chkTechIds")) {
      try {
        const showIds = localStorage.getItem("spwg_show_tech_ids") === "1";
        $("chkTechIds").checked = showIds;
        document.body.classList.toggle("show-tech-ids", showIds);
      } catch {}
      $("chkTechIds").onchange = () => {
        const on = !!$("chkTechIds").checked;
        document.body.classList.toggle("show-tech-ids", on);
        try { localStorage.setItem("spwg_show_tech_ids", on ? "1" : "0"); } catch {}
      };
    }

    // Always-visible vertical Tool Rail
    document.querySelectorAll("#toolRail [data-rail-tool]").forEach((btn) => {
      btn.onclick = () => {
        const rt = btn.dataset.railTool;
        if (rt === "curve:river") startCurveTool("river");
        else if (rt === "curve:road") startCurveTool("road");
        else if (rt === "brush") {
          if (app.tool === "brush") setTool("inspect");
          else activateBrush(app.brush.layer || "river", app.brush.mode || "paint");
        } else if (rt === "ruler") {
          if (app.tool === "ruler") setTool("inspect");
          else { app.ruler = { ...app.ruler, points: [], locked: false }; setTool("ruler"); }
          drawViewport();
        } else {
          setTool(app.tool === rt && rt !== "inspect" ? "inspect" : rt);
        }
      };
    });

    // Command modal
    $("btnCommand").onclick = () => {
      $("cmdModal").classList.remove("hidden");
      updateCmdModal();
    };
    $("btnCloseCmd").onclick = () => $("cmdModal").classList.add("hidden");
    $("cmdMaxRange").oninput = () => updateCmdModal();
    if ($("cmdGhostRadius")) $("cmdGhostRadius").oninput = () => updateCmdModal();
    const bindCopy = (btnId, outId) => {
      if (!$(btnId) || !$(outId)) return;
      $(btnId).onclick = async () => {
        await navigator.clipboard.writeText($(outId).textContent);
        showToast("Команда скопирована в буфер обмена.", "ok", 2200);
      };
    };
    bindCopy("btnCopyCmd", "cmdOutput");
    bindCopy("btnCopyBakeCmd", "cmdBakeOutput");
    bindCopy("btnCopyMapCmd", "cmdMapOutput");
    bindCopy("btnCopySaveCmd", "cmdSaveOutput");
    bindCopy("btnCopyRegenCmd", "cmdRegenOutput");

    // Toolbar & unified Layers popover
    $("viewMode").onchange = () => { updateLegend(); scheduleRender(20); };
    $("forceExact").onchange = () => scheduleRender(20);
    ["ovChunks", "ovRing", "ovRivers", "ovRoads", "ovBridges"].forEach((id) => {
      if ($(id)) $(id).onchange = () => drawViewport();
    });
    const ovIds = ["ovStatics", "ovExcl", "ovRoadTargets", "ovRoadLinks", "ovBridgePoints", "ovAmbientMasks", "ovAmbientCircles", "ovSpawnCurves", "ovLocationLines", "ovZoneLabels"];
    const allOvIds = ["ovChunks", "ovRing", "ovRivers", "ovRoads", "ovBridges", "ovFeatures", ...ovIds];
    ovIds.forEach((id) => {
      if ($(id)) $(id).onchange = () => drawViewport();
    });
    if ($("btnOvMenu") && $("ovMenu")) {
      $("btnOvMenu").onclick = (e) => {
        e.stopPropagation();
        $("moreMenu")?.classList.add("hidden");
        $("ovMenu").classList.toggle("hidden");
      };
      $("ovMenu").onclick = (e) => e.stopPropagation();
      document.addEventListener("click", () => {
        $("ovMenu")?.classList.add("hidden");
        $("moreMenu")?.classList.add("hidden");
      });
    }
    const applyOvSet = (enabledSet) => {
      allOvIds.forEach((id) => { if ($(id)) $(id).checked = enabledSet.has(id); });
      if ($("ovFeatures")?.checked) scheduleRender(20);
      else drawViewport();
    };
    if ($("btnOvPresetClean")) $("btnOvPresetClean").onclick = () => applyOvSet(new Set(["ovRing"]));
    if ($("btnOvPresetRoads")) $("btnOvPresetRoads").onclick = () => applyOvSet(new Set(["ovRing", "ovRivers", "ovRoads", "ovBridges", "ovRoadTargets", "ovRoadLinks", "ovBridgePoints", "ovStatics", "ovZoneLabels"]));
    if ($("btnOvPresetObjects")) $("btnOvPresetObjects").onclick = () => applyOvSet(new Set(["ovChunks", "ovRing", "ovFeatures", "ovStatics", "ovAmbientMasks", "ovAmbientCircles", "ovSpawnCurves", "ovLocationLines", "ovZoneLabels"]));
    if ($("btnOvShowAll")) $("btnOvShowAll").onclick = () => applyOvSet(new Set(allOvIds));
    if ($("btnOvHideAll")) $("btnOvHideAll").onclick = () => applyOvSet(new Set());
    $("ovFeatures").onchange = () => {
      if ($("ovFeatures").checked) scheduleRender(20);
      else drawViewport();
    };
    $("btnFit").onclick = fitContinent;
    $("btnZoom1to1").onclick = zoomCenter1to1;

    // Inspector
    $("btnCloseInspector").onclick = () => {
      $("inspector").classList.add("hidden");
      app.inspectData = null;
      drawViewport();
    };
    $("btnCopyTp").onclick = async () => {
      if (!app.inspectData) return;
      const txt = `tp ${app.inspectData.tileX} ${app.inspectData.tileY}`;
      await navigator.clipboard.writeText(txt);
      showToast(`Скопировано: ${txt}`, "ok", 2000);
    };

    // Canvas mouse interactions
    const canvas = $("mapCanvas");
    canvas.addEventListener("contextmenu", (e) => {
      if (app.tool === "brush" || app.tool === "ruler") e.preventDefault();
    });
    canvas.addEventListener("mousedown", (e) => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const wp = screenToWorld(sx, sy);

      // Ruler tool: segment (2 pts) or polyline (many pts); right-click locks/clears.
      if (app.tool === "ruler" && !e.shiftKey) {
        const r = app.ruler;
        if (e.button === 2) {
          if (r.mode === "polyline" && r.points.length >= 2 && !r.locked) r.locked = true;
          else { r.points = []; r.locked = false; }
          updateRulerBanner();
          drawViewport();
          return;
        }
        if (e.button === 0) {
          const pt = { x: Math.round(wp.x), y: Math.round(wp.y) };
          if (r.mode === "segment") {
            if (r.points.length === 0 || r.locked) {
              r.points = [pt];
              r.locked = false;
            } else {
              r.points.push(pt);
              r.locked = true;
            }
          } else {
            if (r.locked) {
              r.points = [pt];
              r.locked = false;
            } else {
              r.points.push(pt);
            }
          }
          updateRulerBanner();
          drawViewport();
          return;
        }
      }

      // In brush mode: middle/right button or Shift+Left pans; Left paints!
      if (app.tool === "brush" && e.button === 0 && !e.shiftKey) {
        app.paintBeforeSnap = captureLayerImageData(app.brush.layer);
        pushUndoSnapshot(app.brush.layer);
        app.painting = true;
        app.lastPaintPx = paintDabAtWorld(wp.x, wp.y, null);
        drawViewport();
        return;
      }

      // In curve mode: drag handle 1/2/C1/C2, or click point 1 then point 2!
      if (app.tool === "curve" && e.button === 0 && !e.shiftKey) {
        const hit = hitCurveHandle(sx, sy);
        if (hit) {
          app.curve.dragHandle = hit;
          app.dragging = true;
          return;
        }
        if (!app.curve.p0) {
          app.curve.p0 = { x: wp.x, y: wp.y };
          setTool("curve");
          renderMapsTab();
          drawViewport();
          return;
        }
        if (!app.curve.p3) {
          initCurveHandles(app.curve.p0, wp);
          setTool("curve");
          renderMapsTab();
          drawViewport();
          return;
        }
      }

      // In spawnCurve mode: click Point 1 -> Point 2 -> click line to insert node + drag nodes/handles!
      if (app.tool === "spawnCurve" && e.button === 0 && !e.shiftKey) {
        const sc = getActiveSpawnCurve();
        if (sc) {
          sc.nodes = sc.nodes || [];
          const hHit = hitSpawnCurveHandle(sx, sy);
          if (hHit) {
            const nd = sc.nodes[hHit.nodeIdx];
            app.curveDrag = {
              mode: hHit.mode,
              curveId: sc.id,
              nodeIdx: hHit.nodeIdx,
              startWorld: wp,
              orig: { x: nd.x, y: nd.y, inDx: nd.inDx || 0, inDy: nd.inDy || 0, outDx: nd.outDx || 0, outDy: nd.outDy || 0 },
              beforeSnap: snapshotEditorState(),
              moved: false
            };
            return;
          }
          const nHit = hitSpawnCurveNode(sx, sy, true);
          if (nHit) {
            app.selectedCurveNodeIdx = nHit.nodeIdx;
            const nd = sc.nodes[nHit.nodeIdx];
            app.curveDrag = {
              mode: "node",
              curveId: sc.id,
              nodeIdx: nHit.nodeIdx,
              startWorld: wp,
              orig: { x: nd.x, y: nd.y, inDx: nd.inDx || 0, inDy: nd.inDy || 0, outDx: nd.outDx || 0, outDy: nd.outDy || 0 },
              beforeSnap: snapshotEditorState(),
              moved: false
            };
            renderMapsTab();
            drawViewport();
            return;
          }
          if (sc.nodes.length >= 2) {
            const lHit = hitSpawnCurveLine(sx, sy, sc.id);
            if (lHit) {
              const beforeSnap = snapshotEditorState();
              const newIdx = insertNodeOnCurve(sc, lHit.segIdx, lHit.t);
              const nd = sc.nodes[newIdx];
              app.curveDrag = {
                mode: "node",
                curveId: sc.id,
                nodeIdx: newIdx,
                startWorld: wp,
                orig: { x: nd.x, y: nd.y, inDx: nd.inDx || 0, inDy: nd.inDy || 0, outDx: nd.outDx || 0, outDy: nd.outDy || 0 },
                beforeSnap,
                moved: true
              };
              app.curveHoverInsert = null;
              setDirty(true, "Добавление узла на кривой");
              renderMapsTab();
              drawViewport();
              return;
            }
          }
          if (!sc.closed || sc.nodes.length < 2) {
            sc.nodes.push({ x: Math.round(wp.x), y: Math.round(wp.y), inDx: 0, inDy: 0, outDx: 0, outDy: 0, smooth: true });
            app.selectedCurveNodeIdx = sc.nodes.length - 1;
            setDirty(true, `Узел #${sc.nodes.length} кривой`);
            setTool("spawnCurve");
            scheduleRender(20);
            return;
          }
          app.selectedCurveNodeIdx = -1;
          renderMapsTab();
          drawViewport();
          return;
        }
      }

      if (e.button === 1 || e.button === 2 || ((app.tool === "brush" || app.tool === "curve" || app.tool === "spawnCurve") && e.shiftKey)) {
        app.dragging = true;
        app.dragMoved = false;
        app.dragStartPx = { x: e.clientX, y: e.clientY };
        app.dragStartCam = { x: app.cam.x, y: app.cam.y };
        canvas.classList.add("dragging");
        return;
      }

      if (e.button !== 0) return;

      if (app.tool === "select") {
        // 1) If linking mode is active, clicking another road node creates the link!
        if (app.linkSourceKey) {
          const hit = hitMapItem(sx, sy, wp);
          let targetKey = null;
          if (hit?.kind === "roadTarget") targetKey = getRoadTargetKey(app.config.roadTargetPoints[hit.index], hit.index);
          else if (hit?.kind === "static" && app.config.staticZones[hit.index].registerHub) targetKey = getZoneKey(app.config.staticZones[hit.index], hit.index);
          if (targetKey && targetKey !== app.linkSourceKey) {
            addRoadLink(app.linkSourceKey, targetKey);
            setTool("select");
            return;
          }
          app.linkSourceKey = null;
          setTool("select");
          drawViewport();
          return;
        }

        // 2) Check rotate handle (↻) and resize handles on currently selected object first
        const rotHit = hitRotateHandle(sx, sy);
        if (rotHit) {
          const startAng = Math.atan2(wp.y - rotHit.cy, wp.x - rotHit.cx) * 180 / Math.PI;
          app.editDrag = {
            mode: "rotate",
            kind: app.selectedItem.kind,
            index: app.selectedItem.index,
            cx: rotHit.cx,
            cy: rotHit.cy,
            startAngle: startAng,
            origDeg: rotHit.rot || 0,
            beforeSnap: snapshotEditorState(),
            moved: false
          };
          return;
        }
        if (app.selectedItem && (app.selectedItem.kind === "static" || app.selectedItem.kind === "exclusion" || app.selectedItem.kind === "coverage")) {
          const z = getSelectedObject();
          if (z) {
            const h = hitZoneHandle(sx, sy, z);
            if (h) {
              app.editDrag = {
                mode: "resizeZone",
                kind: app.selectedItem.kind,
                index: app.selectedItem.index,
                handle: h.id,
                startWorld: wp,
                orig: {
                  minX: Math.min(z.minX, z.maxX),
                  minY: Math.min(z.minY, z.maxY),
                  maxX: Math.max(z.minX, z.maxX),
                  maxY: Math.max(z.minY, z.maxY),
                  rot: z.rotationDegrees || 0
                },
                beforeSnap: snapshotEditorState(),
                moved: false
              };
              return;
            }
          }
        }

        // 2b) Interact with active/visible spawn curve handles, nodes, or line segments in select mode too!
        const chHit = hitSpawnCurveHandle(sx, sy);
        if (chHit) {
          const sc = getSpawnCurveById(chHit.curveId);
          const nd = sc?.nodes?.[chHit.nodeIdx];
          if (nd) {
            app.curveDrag = {
              mode: chHit.mode,
              curveId: sc.id,
              nodeIdx: chHit.nodeIdx,
              startWorld: wp,
              orig: { x: nd.x, y: nd.y, inDx: nd.inDx || 0, inDy: nd.inDy || 0, outDx: nd.outDx || 0, outDy: nd.outDy || 0 },
              beforeSnap: snapshotEditorState(),
              moved: false
            };
            return;
          }
        }
        const cnHit = hitSpawnCurveNode(sx, sy, false);
        if (cnHit) {
          app.activeSpawnCurveId = cnHit.curveId;
          app.selectedCurveNodeIdx = cnHit.nodeIdx;
          const sc = getSpawnCurveById(cnHit.curveId);
          const nd = sc?.nodes?.[cnHit.nodeIdx];
          if (nd) {
            app.curveDrag = {
              mode: "node",
              curveId: sc.id,
              nodeIdx: cnHit.nodeIdx,
              startWorld: wp,
              orig: { x: nd.x, y: nd.y, inDx: nd.inDx || 0, inDy: nd.inDy || 0, outDx: nd.outDx || 0, outDy: nd.outDy || 0 },
              beforeSnap: snapshotEditorState(),
              moved: false
            };
            renderMapsTab();
            drawViewport();
            return;
          }
        }
        const clHit = hitSpawnCurveLine(sx, sy, null);
        if (clHit) {
          const sc = getSpawnCurveById(clHit.curveId);
          if (sc) {
            const beforeSnap = snapshotEditorState();
            app.activeSpawnCurveId = sc.id;
            const newIdx = insertNodeOnCurve(sc, clHit.segIdx, clHit.t);
            const nd = sc.nodes[newIdx];
            app.curveDrag = {
              mode: "node",
              curveId: sc.id,
              nodeIdx: newIdx,
              startWorld: wp,
              orig: { x: nd.x, y: nd.y, inDx: nd.inDx || 0, inDy: nd.inDy || 0, outDx: nd.outDx || 0, outDy: nd.outDy || 0 },
              beforeSnap,
              moved: true
            };
            app.curveHoverInsert = null;
            setDirty(true, "Добавление узла на кривой");
            renderMapsTab();
            drawViewport();
            return;
          }
        }

        // 2c) Toggle individual ambient emitter on/off (even if positioned inside a static zone!)
        const ambHit = hitAmbientEmitter(sx, sy);
        if (ambHit) {
          const al = getAmbientLayerCfg(ambHit.layerId);
          if (al) {
            al.disabledEmitters = al.disabledEmitters || [];
            if (ambHit.isDisabled) {
              al.disabledEmitters = al.disabledEmitters.filter((d) => !(d.x === ambHit.x && d.y === ambHit.y));
              showToast(`Точка эмбиента (${ambHit.x}, ${ambHit.y}) снова включена.`, "ok", 1800);
            } else {
              if (!al.disabledEmitters.some((d) => d.x === ambHit.x && d.y === ambHit.y))
                al.disabledEmitters.push({ x: ambHit.x, y: ambHit.y });
              showToast(`Точка эмбиента (${ambHit.x}, ${ambHit.y}) отключена.`, "warn", 1800);
            }
            setDirty(true, ambHit.isDisabled ? "Включение точки эмбиента" : "Отключение точки эмбиента");
            renderMapsTab();
            scheduleRender(20);
          }
          return;
        }

        // 3) Hit-test zones/bridges/points; selecting starts an immediate drag-move for zones/points!
        const hit = hitMapItem(sx, sy, wp);
        app.selectedItem = hit;
        if (hit && hit.kind !== "autoBridge") {
          const obj = getSelectedObject();
          if (obj) {
            if (hit.kind === "static" || hit.kind === "exclusion" || hit.kind === "coverage") {
              app.editDrag = {
                mode: "moveZone",
                kind: hit.kind,
                index: hit.index,
                handle: null,
                startWorld: wp,
                orig: { minX: Math.min(obj.minX, obj.maxX), minY: Math.min(obj.minY, obj.maxY), maxX: Math.max(obj.minX, obj.maxX), maxY: Math.max(obj.minY, obj.maxY) },
                beforeSnap: snapshotEditorState(),
                moved: false
              };
            } else {
              app.editDrag = {
                mode: "movePoint",
                kind: hit.kind,
                index: hit.index,
                handle: null,
                startWorld: wp,
                orig: { x: obj.x, y: obj.y },
                beforeSnap: snapshotEditorState(),
                moved: false
              };
            }
          }
        }
        renderSelectionPanel();
        renderPoiTab();
        drawViewport();
        return;
      }

      if (app.tool === "box" || app.tool === "exclZone") {
        app.dragBoxWorldStart = wp;
        app.dragBoxWorldCurr = wp;
        app.dragging = true;
        return;
      }

      if (app.tool === "roadTarget") {
        const list = app.config.roadTargetPoints || (app.config.roadTargetPoints = []);
        const idx = list.length;
        list.push({
          id: makeNodeId("rt"),
          name: (app.roadTargetDraft.name || "").trim() || `Точка #${idx + 1}`,
          x: Math.round(wp.x),
          y: Math.round(wp.y)
        });
        app.selectedItem = { kind: "roadTarget", index: idx };
        setDirty(true, "Добавление точки дороги");
        renderSelectionPanel();
        renderRiversTab();
        scheduleRender(30);
        return;
      }

      if (app.tool === "bridgePoint") {
        const list = app.config.bridgePoints || (app.config.bridgePoints = []);
        const idx = list.length;
        list.push({
          name: (app.bridgeDraft.name || "").trim() || `Мост #${idx + 1}`,
          x: Math.round(wp.x),
          y: Math.round(wp.y),
          kind: app.bridgeDraft.kind || "Auto"
        });
        app.selectedItem = { kind: "bridgePoint", index: idx };
        setDirty(true, "Добавление маркера моста");
        renderSelectionPanel();
        renderRiversTab();
        scheduleRender(30);
        return;
      }

      if (app.tool === "anchor") {
        const d = app.anchorDraft;
        app.riverAnchors.push({
          groupId: (d.groupId || "MainRiver").trim(),
          role: d.role,
          order: d.order,
          x: Math.round(wp.x),
          y: Math.round(wp.y),
          width: d.width,
          captureRadius: d.captureRadius,
          warpAmplitude: d.warpAmplitude
        });
        if (d.role === "Waypoint") d.order++;
        else if (d.role === "Start") d.role = "End";
        setTool("anchor");
        scheduleRender(40);
        return;
      }

      app.dragging = true;
      app.dragMoved = false;
      app.dragStartPx = { x: e.clientX, y: e.clientY };
      app.dragStartCam = { x: app.cam.x, y: app.cam.y };
      canvas.classList.add("dragging");
    });

    window.addEventListener("mousemove", (e) => {
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const wp = screenToWorld(sx, sy);
      app.hoverWorld = wp;

      const tx = Math.floor(wp.x);
      const ty = Math.floor(wp.y);
      const cx = Math.floor(tx / 16);
      const cy = Math.floor(ty / 16);
      const lx = tx - cx * 16;
      const ly = ty - cy * 16;
      $("stCursor").textContent = `Тайл: ${tx}, ${ty} | Чанк: ${cx}, ${cy} | Лок.: ${lx}, ${ly}`;

      if (app.painting) {
        app.lastPaintPx = paintDabAtWorld(wp.x, wp.y, app.lastPaintPx);
        drawViewport();
        return;
      }

      if (app.curve.dragHandle) {
        app.curve[app.curve.dragHandle] = { x: wp.x, y: wp.y };
        drawViewport();
        return;
      }

      if (app.curveDrag) {
        const cd = app.curveDrag;
        const sc = getSpawnCurveById(cd.curveId);
        const nd = sc?.nodes?.[cd.nodeIdx];
        if (nd) {
          if (cd.mode === "node") {
            nd.x = Math.round(cd.orig.x + (wp.x - cd.startWorld.x));
            nd.y = Math.round(cd.orig.y + (wp.y - cd.startWorld.y));
            cd.moved = true;
          } else {
            const hx = Math.round((wp.x - nd.x) * 10) / 10;
            const hy = Math.round((wp.y - nd.y) * 10) / 10;
            if (cd.mode === "in") {
              nd.inDx = hx; nd.inDy = hy;
              if (e.altKey) {
                nd.smooth = false;
              } else if (nd.smooth !== false) {
                const len = Math.hypot(hx, hy) || 1;
                const oppLen = Math.hypot(nd.outDx || 0, nd.outDy || 0) || len;
                nd.outDx = Math.round((-hx / len * oppLen) * 10) / 10;
                nd.outDy = Math.round((-hy / len * oppLen) * 10) / 10;
              }
            } else {
              nd.outDx = hx; nd.outDy = hy;
              if (e.altKey) {
                nd.smooth = false;
              } else if (nd.smooth !== false) {
                const len = Math.hypot(hx, hy) || 1;
                const oppLen = Math.hypot(nd.inDx || 0, nd.inDy || 0) || len;
                nd.inDx = Math.round((-hx / len * oppLen) * 10) / 10;
                nd.inDy = Math.round((-hy / len * oppLen) * 10) / 10;
              }
            }
            cd.moved = true;
          }
          drawViewport();
        }
        return;
      }

      if (app.editDrag) {
        const ed = app.editDrag;
        const dx = wp.x - ed.startWorld.x;
        const dy = wp.y - ed.startWorld.y;
        const obj = getSelectedObject();
        if (obj) {
          if (ed.mode === "rotate") {
            const curAng = Math.atan2(wp.y - ed.cy, wp.x - ed.cx) * 180 / Math.PI;
            let nextDeg = normalizeDeg(ed.origDeg + (curAng - ed.startAngle));
            if (e.shiftKey) nextDeg = normalizeDeg(Math.round(nextDeg / 15) * 15);
            else nextDeg = Math.round(nextDeg);
            if (ed.kind === "autoBridge") {
              const ov = ensureBridgeOverride(obj);
              ov.rotationDegrees = nextDeg;
              obj.rotationDeg = nextDeg;
            } else {
              obj.rotationDegrees = nextDeg;
            }
            ed.moved = true;
          } else if (ed.mode === "movePoint") {
            obj.x = Math.round(ed.orig.x + dx);
            obj.y = Math.round(ed.orig.y + dy);
            ed.moved = true;
          } else if (ed.mode === "moveZone") {
            obj.minX = Math.round(ed.orig.minX + dx);
            obj.maxX = Math.round(ed.orig.maxX + dx);
            obj.minY = Math.round(ed.orig.minY + dy);
            obj.maxY = Math.round(ed.orig.maxY + dy);
            ed.moved = true;
          } else if (ed.mode === "resizeZone") {
            const rot = ed.orig.rot || 0;
            const dLocal = rotatePt(dx, dy, 0, 0, -rot);
            const origCx = (ed.orig.minX + ed.orig.maxX) * 0.5;
            const origCy = (ed.orig.minY + ed.orig.maxY) * 0.5;
            let { minX, minY, maxX, maxY } = ed.orig;
            if (ed.handle.includes("w")) minX += dLocal.x;
            if (ed.handle.includes("e")) maxX += dLocal.x;
            if (ed.handle.includes("s")) minY += dLocal.y;
            if (ed.handle.includes("n")) maxY += dLocal.y;
            if (maxX - minX < 4) {
              if (ed.handle.includes("w")) minX = maxX - 4;
              else maxX = minX + 4;
            }
            if (maxY - minY < 4) {
              if (ed.handle.includes("s")) minY = maxY - 4;
              else maxY = minY + 4;
            }
            if (Math.abs(rot) > 0.05) {
              const newW = maxX - minX;
              const newH = maxY - minY;
              const shiftL = { x: (minX + maxX) * 0.5 - origCx, y: (minY + maxY) * 0.5 - origCy };
              const shiftW = rotatePt(shiftL.x, shiftL.y, 0, 0, rot);
              const newCx = origCx + shiftW.x;
              const newCy = origCy + shiftW.y;
              obj.minX = Math.round(newCx - newW * 0.5);
              obj.maxX = Math.round(newCx + newW * 0.5);
              obj.minY = Math.round(newCy - newH * 0.5);
              obj.maxY = Math.round(newCy + newH * 0.5);
            } else {
              obj.minX = Math.round(minX); obj.maxX = Math.round(maxX);
              obj.minY = Math.round(minY); obj.maxY = Math.round(maxY);
            }
            ed.moved = true;
          }
          drawViewport();
        }
        return;
      }

      if (!app.dragging) {
        if (app.tool === "spawnCurve") {
          const hHit = hitSpawnCurveHandle(sx, sy);
          const nHit = !hHit ? hitSpawnCurveNode(sx, sy, true) : null;
          const sc = getActiveSpawnCurve();
          const lHit = (!hHit && !nHit && sc && (sc.nodes || []).length >= 2) ? hitSpawnCurveLine(sx, sy, sc.id) : null;
          app.curveHoverInsert = lHit;
          canvas.style.cursor = hHit ? "crosshair" : nHit ? "move" : lHit ? "copy" : "crosshair";
          drawViewport();
          return;
        }
        if (app.tool === "select") {
          if (app.linkSourceKey) {
            canvas.style.cursor = "crosshair";
            drawViewport();
          } else {
            let cur = "";
            if (hitRotateHandle(sx, sy)) cur = "grab";
            if (!cur && app.selectedItem && (app.selectedItem.kind === "static" || app.selectedItem.kind === "exclusion" || app.selectedItem.kind === "coverage")) {
              const z = getSelectedObject();
              if (z) {
                const h = hitZoneHandle(sx, sy, z);
                if (h) cur = h.cursor;
              }
            }
            const chHit = !cur ? hitSpawnCurveHandle(sx, sy) : null;
            const cnHit = !cur && !chHit ? hitSpawnCurveNode(sx, sy, false) : null;
            const clHit = !cur && !chHit && !cnHit ? hitSpawnCurveLine(sx, sy, null) : null;
            const hadHover = !!app.curveHoverInsert;
            app.curveHoverInsert = clHit;
            if (chHit) cur = "crosshair";
            else if (cnHit) cur = "move";
            else if (clHit) cur = "copy";
            else if (!cur && hitAmbientEmitter(sx, sy)) cur = "pointer";
            if (!cur) {
              const hit = hitMapItem(sx, sy, wp);
              if (hit) cur = "move";
            }
            canvas.style.cursor = cur;
            if (clHit || hadHover) drawViewport();
          }
          return;
        }
        if (app.curveHoverInsert) app.curveHoverInsert = null;
        if (app.tool === "brush" || app.tool === "ruler" || (app.tool === "curve" && app.curve.p0 && !app.curve.p3)) drawViewport();
        return;
      }

      if ((app.tool === "box" || app.tool === "exclZone" || app.tool === "coverageZone") && app.dragBoxWorldStart) {
        app.dragBoxWorldCurr = wp;
        drawViewport();
        return;
      }

      const dxPx = e.clientX - app.dragStartPx.x;
      const dyPx = e.clientY - app.dragStartPx.y;
      if (Math.hypot(dxPx, dyPx) > 3) app.dragMoved = true;
      const { w, h } = getCanvasSize();
      app.cam.x = app.dragStartCam.x - (dxPx / w) * (app.cam.halfW * 2);
      app.cam.y = app.dragStartCam.y + (dyPx / h) * (app.cam.halfH * 2);
      drawViewport();
    });

    window.addEventListener("mouseup", (e) => {
      if (app.painting) {
        app.painting = false;
        app.lastPaintPx = null;
        const paintLayer = app.brush.layer;
        const beforeImg = app.paintBeforeSnap;
        app.paintBeforeSnap = null;
        const afterImg = captureLayerImageData(paintLayer);
        recordMapChange(paintLayer, `Кисть [${paintLayer}]`, beforeImg, afterImg);
        commitMapCanvas(paintLayer);
        return;
      }

      if (app.editDrag) {
        const ed = app.editDrag;
        app.editDrag = null;
        if (ed.moved) {
          if (ed.kind !== "riverAnchor") {
            const lbl = ed.mode === "rotate" ? "Поворот объекта" : ed.mode === "resizeZone" ? "Растягивание зоны" : ed.mode === "moveZone" ? "Перемещение зоны" : "Перемещение точки";
            app.dirty = true;
            $("dirtyBadge").classList.toggle("hidden", false);
            recordStateChange(lbl, null, ed.beforeSnap);
          }
          renderSelectionPanel();
          renderPoiTab();
          scheduleRender(25);
        }
        return;
      }

      if (app.curveDrag) {
        const cd = app.curveDrag;
        app.curveDrag = null;
        if (cd.moved) {
          const lbl = cd.mode === "node" ? "Перемещение узла кривой" : "Поворот угла кривой";
          app.dirty = true;
          $("dirtyBadge").classList.toggle("hidden", false);
          recordStateChange(lbl, null, cd.beforeSnap);
          renderMapsTab();
          scheduleRender(20);
        }
        return;
      }

      if (app.curve.dragHandle) {
        app.curve.dragHandle = null;
        app.dragging = false;
        return;
      }

      if (!app.dragging) return;
      app.dragging = false;
      canvas.classList.remove("dragging");

      if ((app.tool === "box" || app.tool === "exclZone" || app.tool === "coverageZone") && app.dragBoxWorldStart && app.dragBoxWorldCurr) {
        const a = app.dragBoxWorldStart;
        const b = app.dragBoxWorldCurr;
        app.dragBoxWorldStart = null;
        app.dragBoxWorldCurr = null;
        if (Math.abs(b.x - a.x) >= 4 && Math.abs(b.y - a.y) >= 4) {
          if (app.tool === "coverageZone") {
            const list = app.config.coverageZones || (app.config.coverageZones = []);
            const idx = list.length;
            const cd = app.coverageDraft;
            list.push({
              id: makeNodeId("cov"),
              name: (cd.name || "").trim() || `Покрытие #${idx + 1}`,
              prototypeId: (cd.prototypeId || "").trim(),
              radius: Math.max(2, Number(cd.radius) || 16),
              overlapFactor: Math.max(0.45, Math.min(1.6, Number(cd.overlapFactor) || 0.92)),
              shape: cd.shape || "Rect",
              minX: Math.round(Math.min(a.x, b.x)),
              minY: Math.round(Math.min(a.y, b.y)),
              maxX: Math.round(Math.max(a.x, b.x)),
              maxY: Math.round(Math.max(a.y, b.y)),
              rotationDegrees: 0,
              avoidWater: !!cd.avoidWater
            });
            app.selectedItem = { kind: "coverage", index: idx };
            setDirty(true, "Добавление зоны покрытия");
            renderPoiTab();
            scheduleRender(30);
          } else {
            const isExcl = app.tool === "exclZone";
            const list = isExcl
              ? (app.config.riverExclusionZones || (app.config.riverExclusionZones = []))
              : (app.config.staticZones || (app.config.staticZones = []));
            const idx = list.length;
            const label = (app.zoneDraft.name || "").trim() || (isExcl ? `Отступ #${idx + 1}` : `Зона #${idx + 1}`);
            list.push({
              id: makeNodeId(isExcl ? "excl" : "zone"),
              name: label,
              shape: app.zoneDraft.shape || "Rect",
              minX: Math.round(Math.min(a.x, b.x)),
              minY: Math.round(Math.min(a.y, b.y)),
              maxX: Math.round(Math.max(a.x, b.x)),
              maxY: Math.round(Math.max(a.y, b.y)),
              rotationDegrees: 0,
              registerHub: isExcl ? false : !!app.zoneDraft.registerHub
            });
            app.selectedItem = { kind: isExcl ? "exclusion" : "static", index: idx };
            setDirty(true, isExcl ? "Добавление отступа реки" : "Добавление статик-зоны");
            renderSelectionPanel();
            renderPoiTab();
            scheduleRender(30);
          }
        } else {
          drawViewport();
        }
        return;
      }

      if (app.dragMoved) {
        scheduleRender(40);
      } else {
        const rect = canvas.getBoundingClientRect();
        const wp = screenToWorld(e.clientX - rect.left, e.clientY - rect.top);
        inspectAt(Math.floor(wp.x), Math.floor(wp.y));
      }
    });

    canvas.addEventListener("wheel", (e) => {
      e.preventDefault();
      const rect = canvas.getBoundingClientRect();
      const sx = e.clientX - rect.left;
      const sy = e.clientY - rect.top;
      const before = screenToWorld(sx, sy);

      const factor = e.deltaY > 0 ? 1.2 : 1 / 1.2;
      const newHalfH = Math.min(4000, Math.max(12, app.cam.halfH * factor));
      app.cam.halfH = newHalfH;
      syncCameraAspect();

      const after = screenToWorld(sx, sy);
      app.cam.x += before.x - after.x;
      app.cam.y += before.y - after.y;
      scheduleRender(70);
    }, { passive: false });

    // Resize
    window.addEventListener("resize", () => {
      syncCameraAspect();
      scheduleRender(80);
    });

    // Hotkeys
    window.addEventListener("keydown", (e) => {
      if (e.ctrlKey && e.key.toLowerCase() === "s") {
        e.preventDefault();
        saveToRepo();
        return;
      }
      const focusTag = (document.activeElement?.tagName || "").toLowerCase();
      const inTextInput = focusTag === "input" || focusTag === "textarea";
      if (e.ctrlKey && !e.shiftKey && e.key.toLowerCase() === "z" && !inTextInput) {
        e.preventDefault();
        undoHistory();
        return;
      }
      if (((e.ctrlKey && e.key.toLowerCase() === "y") || (e.ctrlKey && e.shiftKey && e.key.toLowerCase() === "z")) && !inTextInput) {
        e.preventDefault();
        redoHistory();
        return;
      }
      if (e.key === "Enter" && app.tool === "ruler" && app.ruler.mode === "polyline" && app.ruler.points.length >= 2) {
        e.preventDefault();
        app.ruler.locked = true;
        updateRulerBanner();
        drawViewport();
        return;
      }
      if ((e.key === "Backspace" || e.key === "Delete") && app.tool === "ruler" && app.ruler.points.length > 0 && !inTextInput) {
        e.preventDefault();
        app.ruler.points.pop();
        app.ruler.locked = false;
        updateRulerBanner();
        drawViewport();
        return;
      }
      if (e.key === "Enter" && app.tool === "curve" && app.curve.p3) {
        e.preventDefault();
        applyCurveToLayer();
        return;
      }
      if ((e.key === "Delete" || e.key === "Backspace") && app.activeSpawnCurveId && app.selectedCurveNodeIdx >= 0 && (app.tool === "spawnCurve" || !app.selectedItem)) {
        const tag = (document.activeElement?.tagName || "").toLowerCase();
        if (tag !== "input" && tag !== "textarea" && tag !== "select") {
          e.preventDefault();
          deleteSelectedCurveNode();
          return;
        }
      }
      if ((e.key === "Delete" || e.key === "Backspace") && app.selectedItem) {
        const tag = (document.activeElement?.tagName || "").toLowerCase();
        if (tag !== "input" && tag !== "textarea" && tag !== "select") {
          e.preventDefault();
          deleteSelectedItem();
          return;
        }
      }
      if (e.key === "Escape") {
        $("cmdModal").classList.add("hidden");
        if (app.linkSourceKey) {
          app.linkSourceKey = null;
          setTool("select");
          drawViewport();
          return;
        }
        if (app.tool !== "inspect") setTool("inspect");
        return;
      }
      const tag = document.activeElement?.tagName;
      if (tag === "INPUT" || tag === "TEXTAREA" || tag === "SELECT") return;
      if (e.key.toLowerCase() === "f") fitContinent();
      if (e.key.toLowerCase() === "r") $("btnRandomSeed").click();
    });

    window.addEventListener("beforeunload", (e) => {
      if (app.dirty) {
        e.preventDefault();
        e.returnValue = "";
      }
    });
  }

  initEvents();
  loadInitialState(false);
})();
