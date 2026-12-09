(() => {
  "use strict";

  const DATA = window.PROJECT_DATA;
  const SIZE = DATA.meta.resolucionEntrada; // 640
  const PAD_VAL = DATA.meta.rellenoLetterbox; // 114
  const STORAGE_KEY = "tomateai_app_state_v1";

  // Configuración ONNX Runtime Web 100% local offline
  if (window.ort) {
    ort.env.wasm.wasmPaths = new URL("vendor/ort/", window.location.href).href;
    ort.env.wasm.numThreads = 1;
    ort.env.wasm.simd = true;
  }

  // Colores RGB para mapa de madurez (1: Verde, 2: Semimaduro, 3: Maduro)
  const MATURITY_RGB = {
    1: [34, 197, 94],
    2: [245, 158, 11],
    3: [239, 68, 68]
  };

  // Mapeo de clase (1..6) -> etapa de madurez (1..3) y grupo
  const CLASS_TO_MATURITY = [0, 1, 2, 3, 1, 2, 3];
  const CLASS_TO_SIZE = ["", "Grande", "Grande", "Grande", "Cherry", "Cherry", "Cherry"];

  // Estado global de la aplicación
  const state = {
    sessions: { yolo: null, unet: null },
    loadingModel: false,
    activeSampleId: null,
    activeImageName: "test_000059.jpg",
    sourceCanvas: document.createElement("canvas"), // 640x640 letterboxed
    letterbox: { padX: 0, padY: 0, newW: SIZE, newH: SIZE, origW: SIZE, origH: SIZE },
    viewMode: "maturity",
    lastResult: null,
    webcamStream: null,
    store: loadStore()
  };

  state.sourceCanvas.width = SIZE;
  state.sourceCanvas.height = SIZE;

  // ==================== PERSISTENCIA MULTI-USUARIO ====================
  function defaultStore() {
    return {
      activeUserId: "u_est",
      users: [
        { id: "u_est", name: "Estudiante", role: "Modo Aprendizaje" },
        { id: "u_doc", name: "Docente / Investigador", role: "Evaluación Académica" },
        { id: "u_prod", name: "Productor Agrícola", role: "Control de Cosecha" }
      ],
      history: []
    };
  }

  function loadStore() {
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return defaultStore();
      const parsed = JSON.parse(raw);
      if (!parsed.users || !parsed.users.length) return defaultStore();
      if (!parsed.history) parsed.history = [];
      return parsed;
    } catch {
      return defaultStore();
    }
  }

  function saveStore() {
    try {
      localStorage.setItem(STORAGE_KEY, JSON.stringify(state.store));
    } catch (e) {
      // Si se llena localStorage, recortar vistas previas más antiguas manteniendo métricas
      if (state.store.history.length > 5) {
        for (let i = state.store.history.length - 1; i >= 5; i--) {
          state.store.history[i].thumbOriginal = "";
          state.store.history[i].thumbMap = "";
        }
        try {
          localStorage.setItem(STORAGE_KEY, JSON.stringify(state.store));
        } catch {
          alert("Almacenamiento local lleno. Exporta un respaldo CSV/JSON y limpia registros antiguos.");
        }
      }
    }
    updateUserHeader();
    renderHistory();
  }

  function getActiveUser() {
    return state.store.users.find(u => u.id === state.store.activeUserId) || state.store.users[0];
  }

  // ==================== INICIALIZACIÓN UI ====================
  document.addEventListener("DOMContentLoaded", () => {
    bindNavigation();
    bindUserModal();
    bindLabControls();
    bindHistoryControls();
    renderSamplesGallery();
    renderComparisonTab();
    renderGuideTab();
    updateUserHeader();
    renderHistory();

    // Cargar primera muestra equilibrada (test_000059) al iniciar
    const defaultSample = DATA.muestrasTest.find(s => s.id === "test_000059") || DATA.muestrasTest[0];
    if (defaultSample) {
      loadSample(defaultSample, false);
    }
  });

  function bindNavigation() {
    document.querySelectorAll(".nav-btn").forEach(btn => {
      btn.addEventListener("click", () => {
        const target = btn.dataset.tab;
        document.querySelectorAll(".nav-btn").forEach(b => b.classList.toggle("active", b === btn));
        document.querySelectorAll(".tab-panel").forEach(p => p.classList.toggle("active", p.id === `tab-${target}`));
      });
    });
  }

  // ==================== PERFILES MULTI-USUARIO ====================
  function updateUserHeader() {
    const user = getActiveUser();
    document.getElementById("active-user-avatar").textContent = (user.name[0] || "U").toUpperCase();
    document.getElementById("active-user-name").textContent = user.name;
    document.getElementById("active-user-role").textContent = user.role;
    const count = state.store.history.filter(h => h.userId === user.id).length;
    document.getElementById("history-count-badge").textContent = String(count);
  }

  function bindUserModal() {
    const modal = document.getElementById("user-modal");
    document.getElementById("btn-open-users").addEventListener("click", () => {
      renderProfilesList();
      modal.classList.add("open");
    });
    document.getElementById("btn-close-users").addEventListener("click", () => modal.classList.remove("open"));
    modal.addEventListener("click", e => {
      if (e.target === modal) modal.classList.remove("open");
    });

    document.getElementById("btn-create-user").addEventListener("click", () => {
      const nameInput = document.getElementById("new-user-name");
      const roleSelect = document.getElementById("new-user-role");
      const name = nameInput.value.trim();
      if (!name) {
        nameInput.focus();
        return;
      }
      const newUser = {
        id: "u_" + Date.now().toString(36),
        name,
        role: roleSelect.value
      };
      state.store.users.push(newUser);
      state.store.activeUserId = newUser.id;
      nameInput.value = "";
      saveStore();
      renderProfilesList();
      modal.classList.remove("open");
    });
  }

  function renderProfilesList() {
    const container = document.getElementById("profiles-list");
    const active = getActiveUser();
    container.innerHTML = "";
    state.store.users.forEach(u => {
      const count = state.store.history.filter(h => h.userId === u.id).length;
      const div = document.createElement("div");
      div.className = "profile-item" + (u.id === active.id ? " active" : "");
      div.innerHTML = `
        <div>
          <strong>${escapeHtml(u.name)}</strong>
          <div class="small muted">${escapeHtml(u.role)} · ${count} análisis guardados</div>
        </div>
        <div style="display:flex; gap:6px; align-items:center;">
          ${u.id === active.id ? '<span class="badge badge-green">Activo</span>' : '<span class="btn btn-sm">Usar</span>'}
          ${state.store.users.length > 1 ? `<button class="btn btn-sm" data-del-user="${u.id}" title="Eliminar perfil">🗑️</button>` : ""}
        </div>
      `;
      div.addEventListener("click", e => {
        const delBtn = e.target.closest("[data-del-user]");
        if (delBtn) {
          e.stopPropagation();
          const delId = delBtn.dataset.delUser;
          if (!confirm(`¿Eliminar el perfil "${u.name}" y su historial local?`)) return;
          state.store.users = state.store.users.filter(x => x.id !== delId);
          state.store.history = state.store.history.filter(h => h.userId !== delId);
          if (state.store.activeUserId === delId) {
            state.store.activeUserId = state.store.users[0].id;
          }
          saveStore();
          renderProfilesList();
          return;
        }
        state.store.activeUserId = u.id;
        saveStore();
        renderProfilesList();
        document.getElementById("user-modal").classList.remove("open");
      });
      container.appendChild(div);
    });
  }

  // ==================== CONTROLES DEL LABORATORIO ====================
  function bindLabControls() {
    const dropzone = document.getElementById("dropzone");
    const fileInput = document.getElementById("file-input");

    dropzone.addEventListener("click", () => fileInput.click());
    dropzone.addEventListener("keydown", e => {
      if (e.key === "Enter" || e.key === " ") { e.preventDefault(); fileInput.click(); }
    });
    dropzone.addEventListener("dragover", e => {
      e.preventDefault();
      dropzone.classList.add("dragover");
    });
    dropzone.addEventListener("dragleave", () => dropzone.classList.remove("dragover"));
    dropzone.addEventListener("drop", e => {
      e.preventDefault();
      dropzone.classList.remove("dragover");
      if (e.dataTransfer.files && e.dataTransfer.files[0]) {
        handleUploadedFile(e.dataTransfer.files[0]);
      }
    });
    fileInput.addEventListener("change", e => {
      if (e.target.files && e.target.files[0]) {
        handleUploadedFile(e.target.files[0]);
        fileInput.value = "";
      }
    });

    // Webcam
    const btnWebcam = document.getElementById("btn-webcam");
    const btnCapture = document.getElementById("btn-capture-cam");
    const webcamBox = document.getElementById("webcam-box");
    const video = document.getElementById("webcam-video");

    btnWebcam.addEventListener("click", async () => {
      if (state.webcamStream) {
        stopWebcam();
        return;
      }
      if (!navigator.mediaDevices || !navigator.mediaDevices.getUserMedia) {
        alert("Este navegador no permite acceso a la cámara web.");
        return;
      }
      try {
        state.webcamStream = await navigator.mediaDevices.getUserMedia({ video: { facingMode: "environment" } });
        video.srcObject = state.webcamStream;
        webcamBox.classList.add("open");
        btnCapture.style.display = "inline-flex";
        btnWebcam.textContent = "⏹️ Cerrar Cámara";
      } catch (err) {
        alert("No se pudo abrir la cámara web: " + err.message);
      }
    });

    btnCapture.addEventListener("click", () => {
      if (!state.webcamStream) return;
      const cap = document.createElement("canvas");
      cap.width = video.videoWidth || 640;
      cap.height = video.videoHeight || 480;
      cap.getContext("2d").drawImage(video, 0, 0, cap.width, cap.height);
      const stamp = new Date().toISOString().slice(11, 19).replace(/:/g, "");
      loadImageSource(cap, `camara_${stamp}.jpg`, null);
      stopWebcam();
      runActiveInference();
    });

    function stopWebcam() {
      if (state.webcamStream) {
        state.webcamStream.getTracks().forEach(t => t.stop());
        state.webcamStream = null;
      }
      webcamBox.classList.remove("open");
      btnCapture.style.display = "none";
      btnWebcam.textContent = "🎥 Usar Cámara Web";
    }

    // Sliders y motor
    const confRange = document.getElementById("conf-range");
    const confVal = document.getElementById("conf-val");
    confRange.addEventListener("input", () => {
      confVal.textContent = Number(confRange.value).toFixed(2);
    });

    const opacityRange = document.getElementById("opacity-range");
    const opacityVal = document.getElementById("opacity-val");
    opacityRange.addEventListener("input", () => {
      opacityVal.textContent = Math.round(Number(opacityRange.value) * 100) + "%";
      renderCurrentCanvas();
    });

    document.getElementById("engine-select").addEventListener("change", e => {
      const showConf = e.target.value !== "unet";
      document.getElementById("yolo-conf-group").style.display = showConf ? "block" : "none";
    });

    // Modos de visualización
    document.querySelectorAll(".seg-pill").forEach(btn => {
      btn.addEventListener("click", () => {
        document.querySelectorAll(".seg-pill").forEach(b => b.classList.toggle("active", b === btn));
        state.viewMode = btn.dataset.view;
        renderCurrentCanvas();
      });
    });

    document.getElementById("btn-run-inference").addEventListener("click", runActiveInference);
    document.getElementById("btn-save-history").addEventListener("click", () => {
      if (state.lastResult) saveCurrentToHistory(true);
    });
    document.getElementById("btn-quick-pdf").addEventListener("click", () => {
      if (!state.lastResult) return;
      const tempRecord = buildHistoryRecord(state.lastResult);
      openPrintReport([tempRecord], "Reporte Individual de Inspección");
    });
  }

  function renderSamplesGallery() {
    const grid = document.getElementById("sample-grid");
    grid.innerHTML = "";
    DATA.muestrasTest.forEach(sample => {
      const btn = document.createElement("button");
      btn.type = "button";
      btn.className = "sample-thumb";
      btn.dataset.sampleId = sample.id;
      btn.title = `${sample.titulo} — ${sample.descripcion}`;
      btn.innerHTML = `<img src="${sample.archivo}" alt="${escapeHtml(sample.titulo)}" loading="lazy" /><span>${sample.id.replace("test_", "#")}</span>`;
      btn.addEventListener("click", () => loadSample(sample, true));
      grid.appendChild(btn);
    });
  }

  async function handleUploadedFile(file) {
    try {
      let source;
      if (window.createImageBitmap) {
        source = await createImageBitmap(file, { imageOrientation: "from-image" });
      } else {
        source = await loadImgElement(URL.createObjectURL(file));
      }
      loadImageSource(source, file.name, null);
      if (source.close) source.close();
      await runActiveInference();
    } catch (err) {
      alert("No se pudo leer la imagen seleccionada: " + err.message);
    }
  }

  async function loadSample(sample, autoRun) {
    try {
      const img = await loadImgElement(sample.archivo);
      loadImageSource(img, `${sample.id}.jpg`, sample);
      if (autoRun) await runActiveInference();
    } catch (err) {
      setStatus("⚠️ No se pudo cargar la muestra " + sample.id + ": " + err.message);
    }
  }

  function loadImgElement(src) {
    return new Promise((resolve, reject) => {
      const img = new Image();
      img.onload = () => resolve(img);
      img.onerror = () => reject(new Error("Error cargando imagen"));
      img.src = src;
    });
  }

  function loadImageSource(source, name, sampleObj) {
    const origW = source.width || source.videoWidth;
    const origH = source.height || source.videoHeight;
    const scale = Math.min(SIZE / origW, SIZE / origH);
    const newW = Math.round(origW * scale);
    const newH = Math.round(origH * scale);
    const padX = Math.floor((SIZE - newW) / 2);
    const padY = Math.floor((SIZE - newH) / 2);

    const ctx = state.sourceCanvas.getContext("2d", { willReadFrequently: true });
    ctx.fillStyle = `rgb(${PAD_VAL},${PAD_VAL},${PAD_VAL})`;
    ctx.fillRect(0, 0, SIZE, SIZE);
    ctx.drawImage(source, padX, padY, newW, newH);

    state.letterbox = { padX, padY, newW, newH, origW, origH };
    state.activeImageName = name;
    state.activeSampleId = sampleObj ? sampleObj.id : null;
    state.lastResult = null;

    document.querySelectorAll(".sample-thumb").forEach(el => {
      el.classList.toggle("active", el.dataset.sampleId === state.activeSampleId);
    });

    document.getElementById("active-image-subtitle").textContent =
      sampleObj ? `${sampleObj.titulo} · ${sampleObj.descripcion}` : `Imagen cargada: ${name} (${origW}×${origH} → letterbox 640×640)`;

    const refBox = document.getElementById("nb08-reference-box");
    if (sampleObj) {
      refBox.style.display = "block";
      refBox.innerHTML = `<strong>Referencia oficial del proyecto (Test NB07/NB08):</strong> Conteo NB08 = <strong>${sampleObj.nb08.total}</strong> frutos (${sampleObj.nb08.verde} verdes, ${sampleObj.nb08.semimaduro} semimaduros, ${sampleObj.nb08.maduro} maduros · Fracción madura ${(sampleObj.nb08.fraccion * 100).toFixed(1)}%). IoU frutos NB07: YOLO <code>${sampleObj.nb07IoU.yolo.toFixed(3)}</code> · DeepLabV3 <code>${sampleObj.nb07IoU.deeplab.toFixed(3)}</code> · U-Net <code>${sampleObj.nb07IoU.unet.toFixed(3)}</code>.`;
    } else {
      refBox.style.display = "none";
    }

    document.getElementById("btn-save-history").disabled = true;
    document.getElementById("btn-quick-pdf").disabled = true;
    renderCurrentCanvas();
  }

  // ==================== INFERENCIA ONNX EN CPU ====================
  async function getSession(kind) {
    if (state.sessions[kind]) return state.sessions[kind];
    if (!window.ort) throw new Error("ONNX Runtime Web no se cargó correctamente.");

    const modelPath = kind === "yolo" ? "models/yolo11n_seg.onnx" : "models/unet_tomato.onnx";
    const label = kind === "yolo" ? "YOLO11n-seg" : "U-Net";
    setStatus(`📦 Cargando pesos ONNX de ${label} en memoria local...`);
    document.getElementById("model-ready-pill").textContent = "Cargando...";

    const session = await ort.InferenceSession.create(modelPath, {
      executionProviders: ["wasm"],
      graphOptimizationLevel: "all"
    });
    state.sessions[kind] = session;
    document.getElementById("model-ready-pill").textContent = "Listo";
    return session;
  }

  function canvasToNCHWTensor(canvas) {
    const ctx = canvas.getContext("2d", { willReadFrequently: true });
    const imgData = ctx.getImageData(0, 0, SIZE, SIZE).data;
    const nPix = SIZE * SIZE;
    const floatData = new Float32Array(3 * nPix);
    for (let i = 0; i < nPix; i++) {
      const p = i * 4;
      floatData[i] = imgData[p] / 255.0;
      floatData[nPix + i] = imgData[p + 1] / 255.0;
      floatData[2 * nPix + i] = imgData[p + 2] / 255.0;
    }
    return new ort.Tensor("float32", floatData, [1, 3, SIZE, SIZE]);
  }

  async function runActiveInference() {
    if (state.loadingModel) return;
    state.loadingModel = true;
    const runBtn = document.getElementById("btn-run-inference");
    runBtn.disabled = true;

    const engine = document.getElementById("engine-select").value;
    const confThr = Number(document.getElementById("conf-range").value);
    const nmsThr = DATA.meta.umbralNmsDefault;

    try {
      const inputTensor = canvasToNCHWTensor(state.sourceCanvas);

      if (engine === "yolo") {
        const res = await inferYolo(inputTensor, confThr, nmsThr);
        state.lastResult = { mode: "yolo", primary: res, yolo: res, unet: null };
      } else if (engine === "unet") {
        const res = await inferUnet(inputTensor);
        state.lastResult = { mode: "unet", primary: res, yolo: null, unet: res };
      } else {
        const resYolo = await inferYolo(inputTensor, confThr, nmsThr);
        const resUnet = await inferUnet(inputTensor);
        state.lastResult = { mode: "both", primary: resYolo, yolo: resYolo, unet: resUnet };
      }

      updateAnalyticsUI(state.lastResult);
      renderCurrentCanvas();

      document.getElementById("btn-save-history").disabled = false;
      document.getElementById("btn-quick-pdf").disabled = false;

      if (document.getElementById("autosave-toggle").checked) {
        saveCurrentToHistory(false);
      }
    } catch (err) {
      console.error(err);
      setStatus("❌ Error durante la inferencia: " + err.message);
      document.getElementById("model-ready-pill").textContent = "Error";
    } finally {
      state.loadingModel = false;
      runBtn.disabled = false;
    }
  }

  async function inferYolo(inputTensor, confThr, nmsThr) {
    const session = await getSession("yolo");
    setStatus("🧠 Ejecutando YOLO11n-seg sobre 640×640 en CPU...");
    const t0 = performance.now();
    const feeds = {};
    feeds[session.inputNames[0]] = inputTensor;
    const outputs = await session.run(feeds);

    const outDet = outputs[session.outputNames[0]]; // [1, 42, 8400]
    const outProto = outputs[session.outputNames[1]]; // [1, 32, 160, 160]

    const detData = outDet.data;
    const channels = outDet.dims[1]; // 42
    const numAnchors = outDet.dims[2]; // 8400
    const numClasses = 6;
    const numMaskCoeffs = channels - 4 - numClasses; // 32

    const candidates = [];
    for (let i = 0; i < numAnchors; i++) {
      let bestCls = -1;
      let bestScore = 0;
      for (let c = 0; c < numClasses; c++) {
        const s = detData[(4 + c) * numAnchors + i];
        if (s > bestScore) {
          bestScore = s;
          bestCls = c;
        }
      }
      if (bestScore < confThr) continue;

      const cx = detData[0 * numAnchors + i];
      const cy = detData[1 * numAnchors + i];
      const w = detData[2 * numAnchors + i];
      const h = detData[3 * numAnchors + i];
      const x1 = Math.max(0, cx - w / 2);
      const y1 = Math.max(0, cy - h / 2);
      const x2 = Math.min(SIZE, cx + w / 2);
      const y2 = Math.min(SIZE, cy + h / 2);
      if (x2 <= x1 || y2 <= y1) continue;

      const coeffs = new Float32Array(numMaskCoeffs);
      for (let m = 0; m < numMaskCoeffs; m++) {
        coeffs[m] = detData[(4 + numClasses + m) * numAnchors + i];
      }
      candidates.push({ x1, y1, x2, y2, score: bestScore, classIdx: bestCls, coeffs });
    }

    const kept = nonMaxSuppression(candidates, nmsThr, DATA.meta.maxDet);

    // Proyectar máscaras a mapa semántico 640x640 (mayor confianza gana solapamientos, igual que NB04/NB07)
    const protoData = outProto.data;
    const protoH = outProto.dims[2]; // 160
    const protoW = outProto.dims[3]; // 160
    const protoArea = protoH * protoW;
    const { padX, padY, newW, newH } = state.letterbox;
    const validX2 = padX + newW;
    const validY2 = padY + newH;

    const classMask = new Uint8Array(SIZE * SIZE); // 0..6
    const instanceMask = new Int16Array(SIZE * SIZE).fill(-1);

    // Calcular en orden ascendente o descendente: recorremos de mayor a menor confianza y solo pintamos si classMask===0
    for (let idx = 0; idx < kept.length; idx++) {
      const det = kept[idx];
      const clsId = det.classIdx + 1;
      const ix1 = Math.max(padX, Math.floor(det.x1));
      const iy1 = Math.max(padY, Math.floor(det.y1));
      const ix2 = Math.min(validX2, Math.ceil(det.x2));
      const iy2 = Math.min(validY2, Math.ceil(det.y2));

      // Evaluar prototipo 160x160 en el bounding box reducido
      const px1 = Math.max(0, Math.floor(ix1 / 4) - 1);
      const py1 = Math.max(0, Math.floor(iy1 / 4) - 1);
      const px2 = Math.min(protoW - 1, Math.ceil(ix2 / 4) + 1);
      const py2 = Math.min(protoH - 1, Math.ceil(iy2 / 4) + 1);

      const cropW = px2 - px1 + 1;
      const cropH = py2 - py1 + 1;
      const logitsCrop = new Float32Array(cropW * cropH);

      for (let py = py1; py <= py2; py++) {
        const rowOff = (py - py1) * cropW;
        for (let px = px1; px <= px2; px++) {
          let sum = 0;
          const pIdx = py * protoW + px;
          for (let m = 0; m < numMaskCoeffs; m++) {
            sum += det.coeffs[m] * protoData[m * protoArea + pIdx];
          }
          logitsCrop[rowOff + (px - px1)] = 1 / (1 + Math.exp(-sum));
        }
      }

      // Upsample bilineal a 640x640 dentro de [ix1, iy1, ix2, iy2)
      let pixCount = 0;
      for (let y = iy1; y < iy2; y++) {
        const fy = (y + 0.5) / 4 - 0.5;
        const y0 = Math.max(py1, Math.min(py2, Math.floor(fy)));
        const y1b = Math.max(py1, Math.min(py2, y0 + 1));
        const wy = Math.max(0, Math.min(1, fy - y0));
        const r0 = (y0 - py1) * cropW;
        const r1 = (y1b - py1) * cropW;

        for (let x = ix1; x < ix2; x++) {
          const fx = (x + 0.5) / 4 - 0.5;
          const x0 = Math.max(px1, Math.min(px2, Math.floor(fx)));
          const x1b = Math.max(px1, Math.min(px2, x0 + 1));
          const wx = Math.max(0, Math.min(1, fx - x0));

          const v00 = logitsCrop[r0 + (x0 - px1)];
          const v01 = logitsCrop[r0 + (x1b - px1)];
          const v10 = logitsCrop[r1 + (x0 - px1)];
          const v11 = logitsCrop[r1 + (x1b - px1)];
          const prob = (1 - wy) * ((1 - wx) * v00 + wx * v01) + wy * ((1 - wx) * v10 + wx * v11);

          if (prob >= 0.5) {
            const p = y * SIZE + x;
            if (classMask[p] === 0) {
              classMask[p] = clsId;
              instanceMask[p] = idx;
            }
            pixCount++;
          }
        }
      }
      det.maskPixels = pixCount;
    }

    const latencyMs = performance.now() - t0;
    return summarizeResult("YOLO11n-seg", latencyMs, classMask, kept, confThr);
  }

  async function inferUnet(inputTensor) {
    const session = await getSession("unet");
    setStatus("🧠 Ejecutando U-Net semántica sobre 640×640 en CPU...");
    const t0 = performance.now();
    const feeds = {};
    feeds[session.inputNames[0]] = inputTensor;
    const outputs = await session.run(feeds);
    const out = outputs[session.outputNames[0]]; // [1, 7, 640, 640]
    const data = out.data;
    const nPix = SIZE * SIZE;
    const { padX, padY, newW, newH } = state.letterbox;
    const validX2 = padX + newW;
    const validY2 = padY + newH;

    const classMask = new Uint8Array(nPix);
    for (let y = padY; y < validY2; y++) {
      for (let x = padX; x < validX2; x++) {
        const p = y * SIZE + x;
        let bestC = 0;
        let bestV = data[p];
        for (let c = 1; c < 7; c++) {
          const v = data[c * nPix + p];
          if (v > bestV) {
            bestV = v;
            bestC = c;
          }
        }
        classMask[p] = bestC;
      }
    }

    // Estimación aproximada de regiones conexas para métricas orientativas por etapa
    const components = countConnectedComponents(classMask, padX, padY, validX2, validY2);
    const latencyMs = performance.now() - t0;
    return summarizeResult("U-Net", latencyMs, classMask, components, null);
  }

  function nonMaxSuppression(boxes, iouThr, maxDet) {
    boxes.sort((a, b) => b.score - a.score);
    const kept = [];
    for (let i = 0; i < boxes.length && kept.length < maxDet; i++) {
      const a = boxes[i];
      let suppress = false;
      for (let j = 0; j < kept.length; j++) {
        const b = kept[j];
        // NMS estándar por clase (como Ultralytics por defecto)
        if (a.classIdx !== b.classIdx) continue;
        if (boxIoU(a, b) > iouThr) {
          suppress = true;
          break;
        }
      }
      if (!suppress) kept.push(a);
    }
    return kept;
  }

  function boxIoU(a, b) {
    const ix1 = Math.max(a.x1, b.x1);
    const iy1 = Math.max(a.y1, b.y1);
    const ix2 = Math.min(a.x2, b.x2);
    const iy2 = Math.min(a.y2, b.y2);
    const inter = Math.max(0, ix2 - ix1) * Math.max(0, iy2 - iy1);
    if (inter <= 0) return 0;
    const areaA = (a.x2 - a.x1) * (a.y2 - a.y1);
    const areaB = (b.x2 - b.x1) * (b.y2 - b.y1);
    return inter / (areaA + areaB - inter + 1e-6);
  }

  function countConnectedComponents(mask, x1, y1, x2, y2) {
    // Muestreo en rejilla 2x2 para rapidez en JS al estimar regiones U-Net
    const step = 2;
    const gw = Math.ceil((x2 - x1) / step);
    const gh = Math.ceil((y2 - y1) / step);
    const visited = new Uint8Array(gw * gh);
    const detections = [];
    const stack = [];

    for (let gy = 0; gy < gh; gy++) {
      for (let gx = 0; gx < gw; gx++) {
        const gIdx = gy * gw + gx;
        if (visited[gIdx]) continue;
        const cls = mask[(y1 + gy * step) * SIZE + (x1 + gx * step)];
        if (cls === 0) continue;

        visited[gIdx] = 1;
        stack.push(gx, gy);
        let count = 0;
        let minX = gx, maxX = gx, minY = gy, maxY = gy;

        while (stack.length > 0) {
          const cy = stack.pop();
          const cx = stack.pop();
          count++;
          if (cx < minX) minX = cx;
          if (cx > maxX) maxX = cx;
          if (cy < minY) minY = cy;
          if (cy > maxY) maxY = cy;

          const dirs = [[1, 0], [-1, 0], [0, 1], [0, -1]];
          for (const [dx, dy] of dirs) {
            const nx = cx + dx, ny = cy + dy;
            if (nx < 0 || nx >= gw || ny < 0 || ny >= gh) continue;
            const nIdx = ny * gw + nx;
            if (visited[nIdx]) continue;
            const nCls = mask[(y1 + ny * step) * SIZE + (x1 + nx * step)];
            if (nCls === cls) {
              visited[nIdx] = 1;
              stack.push(nx, ny);
            }
          }
        }

        // Filtrar micro-ruido menor a ~40 px reales
        if (count >= 10) {
          detections.push({
            classIdx: cls - 1,
            score: 1.0,
            x1: x1 + minX * step,
            y1: y1 + minY * step,
            x2: x1 + (maxX + 1) * step,
            y2: y1 + (maxY + 1) * step,
            isRegion: true
          });
        }
      }
    }
    return detections;
  }

  function summarizeResult(modelName, latencyMs, classMask, detections, confThr) {
    const classPixels = new Array(7).fill(0);
    const { padX, padY, newW, newH } = state.letterbox;
    const validArea = newW * newH;

    for (let y = padY; y < padY + newH; y++) {
      for (let x = padX; x < padX + newW; x++) {
        classPixels[classMask[y * SIZE + x]]++;
      }
    }

    const classCounts = new Array(7).fill(0);
    let verde = 0, semimaduro = 0, maduro = 0, grande = 0, cherry = 0;

    detections.forEach(d => {
      const clsId = d.classIdx + 1;
      classCounts[clsId]++;
      const mat = CLASS_TO_MATURITY[clsId];
      if (mat === 1) verde++;
      else if (mat === 2) semimaduro++;
      else if (mat === 3) maduro++;

      if (CLASS_TO_SIZE[clsId] === "Grande") grande++;
      else cherry++;
    });

    const total = detections.length;
    const fruitPixels = classPixels.slice(1).reduce((a, b) => a + b, 0);
    const maduroPixels = classPixels[3] + classPixels[6];
    const areaFrutoPct = validArea > 0 ? (fruitPixels / validArea) * 100 : 0;

    // Fracción madura: por instancias (en YOLO) o por área de píxeles si es U-Net
    const fraccionMadura = modelName === "U-Net"
      ? (fruitPixels > 0 ? maduroPixels / fruitPixels : 0)
      : (total > 0 ? maduro / total : 0);

    let prioridad = "Monitoreo";
    let prioridadClass = "monitoreo";
    let recomendacion = "Predominan frutos verdes o en maduración temprana. Mantener riego y monitorear en 4–6 días.";

    if (total === 0 && fruitPixels < 150) {
      prioridad = "Sin frutos visibles";
      prioridadClass = "monitoreo";
      recomendacion = "No se detectaron tomates con el umbral actual. Prueba reducir el umbral de confianza o verificar iluminación.";
    } else if (fraccionMadura >= 0.60) {
      prioridad = "Cosecha Inmediata";
      prioridadClass = "inmediata";
      recomendacion = "Alta proporción de tomates maduros (≥60%). Recomendado programar cosecha inmediata para evitar sobremaduración.";
    } else if (fraccionMadura >= 0.30) {
      prioridad = "Cosecha Selectiva";
      prioridadClass = "selectiva";
      recomendacion = "Madurez mixta (30%–59%). Se sugiere recolección selectiva de los frutos rojos marcados en el mapa de madurez.";
    }

    return {
      modelName,
      latencyMs,
      confThr,
      classMask,
      detections,
      classPixels,
      classCounts,
      validArea,
      areaFrutoPct,
      total,
      verde,
      semimaduro,
      maduro,
      grande,
      cherry,
      fraccionMadura,
      prioridad,
      prioridadClass,
      recomendacion
    };
  }

  // ==================== RENDERIZADO DE CANVAS ====================
  function renderCurrentCanvas() {
    const mainCanvas = document.getElementById("main-canvas");
    const compareStage = document.getElementById("compare-stage");
    const opacity = Number(document.getElementById("opacity-range").value);

    if (state.lastResult && state.lastResult.mode === "both") {
      mainCanvas.style.display = "none";
      compareStage.style.display = "grid";
      drawResultOnCanvas(document.getElementById("compare-yolo-canvas"), state.lastResult.yolo, state.viewMode, opacity);
      drawResultOnCanvas(document.getElementById("compare-unet-canvas"), state.lastResult.unet, state.viewMode, opacity);
    } else {
      compareStage.style.display = "none";
      mainCanvas.style.display = "block";
      const res = state.lastResult ? state.lastResult.primary : null;
      drawResultOnCanvas(mainCanvas, res, state.viewMode, opacity);
    }
  }

  function drawResultOnCanvas(canvas, result, viewMode, opacity) {
    const ctx = canvas.getContext("2d");
    ctx.clearRect(0, 0, SIZE, SIZE);
    ctx.drawImage(state.sourceCanvas, 0, 0);

    if (!result || viewMode === "original") return;

    if (viewMode === "maturity" || viewMode === "classes") {
      const overlay = document.createElement("canvas");
      overlay.width = SIZE;
      overlay.height = SIZE;
      const octx = overlay.getContext("2d");
      const imgData = octx.createImageData(SIZE, SIZE);
      const d = imgData.data;
      const mask = result.classMask;
      const alpha = Math.round(opacity * 255);

      for (let i = 0; i < SIZE * SIZE; i++) {
        const cls = mask[i];
        if (cls === 0) continue;
        let rgb;
        if (viewMode === "maturity") {
          rgb = MATURITY_RGB[CLASS_TO_MATURITY[cls]];
        } else {
          rgb = DATA.clases[cls].rgb;
        }
        const p = i * 4;
        d[p] = rgb[0];
        d[p + 1] = rgb[1];
        d[p + 2] = rgb[2];
        d[p + 3] = alpha;
      }
      octx.putImageData(imgData, 0, 0);
      ctx.drawImage(overlay, 0, 0);
    }

    // Dibujar cajas y etiquetas en vista 'instances' o contornos suaves en 'maturity'
    if (viewMode === "instances" || (viewMode === "maturity" && result.modelName === "YOLO11n-seg")) {
      const showBoxes = viewMode === "instances";
      if (showBoxes) {
        // Sombra suave de máscara por clase en vista instancias
        const overlay = document.createElement("canvas");
        overlay.width = SIZE;
        overlay.height = SIZE;
        const octx = overlay.getContext("2d");
        const imgData = octx.createImageData(SIZE, SIZE);
        const d = imgData.data;
        const mask = result.classMask;
        const alpha = Math.round(opacity * 170);
        for (let i = 0; i < SIZE * SIZE; i++) {
          const cls = mask[i];
          if (cls === 0) continue;
          const rgb = DATA.clases[cls].rgb;
          const p = i * 4;
          d[p] = rgb[0]; d[p + 1] = rgb[1]; d[p + 2] = rgb[2]; d[p + 3] = alpha;
        }
        octx.putImageData(imgData, 0, 0);
        ctx.drawImage(overlay, 0, 0);
      }

      ctx.font = "bold 11px Segoe UI, sans-serif";
      result.detections.forEach((det, idx) => {
        const clsInfo = DATA.clases[det.classIdx + 1];
        const color = viewMode === "maturity"
          ? `rgb(${MATURITY_RGB[CLASS_TO_MATURITY[det.classIdx + 1]].join(",")})`
          : clsInfo.color;

        if (showBoxes) {
          ctx.strokeStyle = color;
          ctx.lineWidth = 2;
          ctx.strokeRect(det.x1, det.y1, det.x2 - det.x1, det.y2 - det.y1);

          const label = det.isRegion
            ? `${clsInfo.nombre}`
            : `#${idx + 1} ${clsInfo.nombre} ${Math.round(det.score * 100)}%`;
          const tw = ctx.measureText(label).width + 8;
          const ty = Math.max(15, det.y1);
          ctx.fillStyle = "rgba(15, 23, 42, 0.82)";
          ctx.fillRect(det.x1, ty - 15, tw, 15);
          ctx.fillStyle = "#fff";
          ctx.fillText(label, det.x1 + 4, ty - 4);
        } else {
          // Etiqueta numérica compacta sobre el centroide en Mapa de Madurez
          const cx = (det.x1 + det.x2) / 2;
          const cy = (det.y1 + det.y2) / 2;
          ctx.fillStyle = "rgba(15, 23, 42, 0.72)";
          ctx.beginPath();
          ctx.arc(cx, cy, 9, 0, Math.PI * 2);
          ctx.fill();
          ctx.fillStyle = "#fff";
          ctx.textAlign = "center";
          ctx.textBaseline = "middle";
          ctx.fillText(String(idx + 1), cx, cy);
        }
      });
      ctx.textAlign = "left";
      ctx.textBaseline = "alphabetic";
    }
  }

  function updateAnalyticsUI(resBundle) {
    const r = resBundle.primary;
    const totalLatency = resBundle.mode === "both"
      ? resBundle.yolo.latencyMs + resBundle.unet.latencyMs
      : r.latencyMs;

    setStatus(
      resBundle.mode === "both"
        ? `✅ Comparación completa: YOLO11n-seg (${resBundle.yolo.latencyMs.toFixed(0)} ms) vs U-Net (${resBundle.unet.latencyMs.toFixed(0)} ms).`
        : `✅ Análisis completado con ${r.modelName} sobre "${state.activeImageName}".`
    );
    document.getElementById("latency-badge").textContent = `Latencia: ${totalLatency.toFixed(0)} ms`;

    document.getElementById("kpi-total").textContent = r.modelName === "U-Net" ? `${r.total} reg.` : String(r.total);
    document.getElementById("kpi-size-split").textContent = `${r.grande} Grande · ${r.cherry} Cherry · Área ${r.areaFrutoPct.toFixed(1)}%`;

    const denom = Math.max(1, r.total);
    document.getElementById("kpi-verde").textContent = String(r.verde);
    document.getElementById("kpi-verde-pct").textContent = `${((r.verde / denom) * 100).toFixed(1)}% de frutos`;

    document.getElementById("kpi-semi").textContent = String(r.semimaduro);
    document.getElementById("kpi-semi-pct").textContent = `${((r.semimaduro / denom) * 100).toFixed(1)}% de frutos`;

    document.getElementById("kpi-maduro").textContent = String(r.maduro);
    document.getElementById("kpi-maduro-pct").textContent = `Fracción madura: ${(r.fraccionMadura * 100).toFixed(1)}%`;

    const badge = document.getElementById("harvest-priority-badge");
    badge.textContent = r.prioridad;
    badge.className = "badge " + (r.prioridadClass === "inmediata" ? "badge-red" : r.prioridadClass === "selectiva" ? "badge-amber" : "badge-green");

    const banner = document.getElementById("harvest-banner");
    banner.className = "harvest-banner " + r.prioridadClass;
    document.getElementById("harvest-title").textContent = `${r.prioridad} · Fracción madura visual: ${(r.fraccionMadura * 100).toFixed(1)}%`;
    document.getElementById("harvest-desc").textContent =
      r.recomendacion + " (Nota científica: madurez estimada por apariencia visual, no medición química de grados Brix).";

    const tbody = document.getElementById("live-class-breakdown");
    tbody.innerHTML = "";
    DATA.clases.forEach((cls, idx) => {
      const pxPct = r.validArea > 0 ? (r.classPixels[idx] / r.validArea) * 100 : 0;
      const tr = document.createElement("tr");
      tr.innerHTML = `
        <td><span class="legend-dot" style="background:${cls.color}; vertical-align:middle; margin-right:6px;"></span>${cls.nombre}</td>
        <td>${idx === 0 ? "—" : r.classCounts[idx]}</td>
        <td>${pxPct.toFixed(2)}%</td>
      `;
      tbody.appendChild(tr);
    });
  }

  function setStatus(msg) {
    document.getElementById("inference-status").textContent = msg;
  }

  // ==================== HISTORIAL Y EXPORTACIÓN CSV / PDF ====================
  function makeThumbDataUrl(canvas, type = "image/jpeg", quality = 0.72) {
    const tmp = document.createElement("canvas");
    tmp.width = 280;
    tmp.height = 280;
    tmp.getContext("2d").drawImage(canvas, 0, 0, 280, 280);
    return tmp.toDataURL(type, quality);
  }

  function buildHistoryRecord(resBundle) {
    const user = getActiveUser();
    const r = resBundle.primary;
    const mapCanvas = document.createElement("canvas");
    mapCanvas.width = SIZE;
    mapCanvas.height = SIZE;
    drawResultOnCanvas(mapCanvas, r, "maturity", 0.6);

    return {
      id: "rec_" + Date.now().toString(36) + "_" + Math.random().toString(36).slice(2, 6),
      timestamp: new Date().toISOString(),
      userId: user.id,
      userName: user.name,
      userRole: user.role,
      imageName: state.activeImageName,
      modelName: resBundle.mode === "both" ? "YOLO11n-seg + U-Net" : r.modelName,
      latencyMs: Math.round(resBundle.mode === "both" ? (resBundle.yolo.latencyMs + resBundle.unet.latencyMs) : r.latencyMs),
      confThr: r.confThr ?? null,
      total: r.total,
      verde: r.verde,
      semimaduro: r.semimaduro,
      maduro: r.maduro,
      grande: r.grande,
      cherry: r.cherry,
      areaFrutoPct: Number(r.areaFrutoPct.toFixed(2)),
      fraccionMadura: Number(r.fraccionMadura.toFixed(4)),
      prioridad: r.prioridad,
      recomendacion: r.recomendacion,
      notes: document.getElementById("lab-notes").value.trim(),
      classCounts: r.classCounts,
      thumbOriginal: makeThumbDataUrl(state.sourceCanvas),
      thumbMap: makeThumbDataUrl(mapCanvas)
    };
  }

  function saveCurrentToHistory(manualClick) {
    if (!state.lastResult) return;
    const rec = buildHistoryRecord(state.lastResult);
    state.store.history.unshift(rec);
    saveStore();
    if (manualClick) {
      setStatus(`💾 Análisis guardado en el historial de ${rec.userName}.`);
    }
  }

  function bindHistoryControls() {
    ["hist-search", "hist-filter-priority", "hist-filter-scope"].forEach(id => {
      document.getElementById(id).addEventListener("input", renderHistory);
      document.getElementById(id).addEventListener("change", renderHistory);
    });

    document.getElementById("btn-export-csv").addEventListener("click", exportFilteredCSV);
    document.getElementById("btn-export-pdf").addEventListener("click", () => {
      const list = getFilteredHistory();
      if (!list.length) {
        alert("No hay registros en el historial para generar el reporte PDF.");
        return;
      }
      openPrintReport(list, "Reporte Consolidado de Inspección y Madurez");
    });

    document.getElementById("btn-export-json").addEventListener("click", () => {
      const blob = new Blob([JSON.stringify(state.store, null, 2)], { type: "application/json" });
      triggerDownload(blob, `TomateAI_Respaldo_${todaySlug()}.json`);
    });

    document.getElementById("import-json-input").addEventListener("change", async e => {
      const file = e.target.files?.[0];
      if (!file) return;
      try {
        const text = await file.text();
        const data = JSON.parse(text);
        if (!Array.isArray(data.users) || !Array.isArray(data.history)) {
          throw new Error("Formato de respaldo inválido.");
        }
        state.store = data;
        saveStore();
        alert(`Respaldo importado: ${data.users.length} perfiles y ${data.history.length} inspecciones.`);
      } catch (err) {
        alert("No se pudo importar el JSON: " + err.message);
      }
      e.target.value = "";
    });

    document.getElementById("btn-clear-history").addEventListener("click", () => {
      const scope = document.getElementById("hist-filter-scope").value;
      const active = getActiveUser();
      const msg = scope === "all"
        ? "¿Eliminar TODO el historial de todos los usuarios en este equipo?"
        : `¿Eliminar todo el historial del usuario "${active.name}"?`;
      if (!confirm(msg)) return;
      state.store.history = scope === "all" ? [] : state.store.history.filter(h => h.userId !== active.id);
      saveStore();
    });
  }

  function getFilteredHistory() {
    const active = getActiveUser();
    const q = document.getElementById("hist-search").value.trim().toLowerCase();
    const prio = document.getElementById("hist-filter-priority").value;
    const scope = document.getElementById("hist-filter-scope").value;

    return state.store.history.filter(item => {
      if (scope === "current" && item.userId !== active.id) return false;
      if (prio !== "all" && item.prioridad !== prio) return false;
      if (q) {
        const hay = `${item.imageName} ${item.notes} ${item.userName} ${item.modelName} ${item.timestamp}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }

  function renderHistory() {
    const list = getFilteredHistory();
    const active = getActiveUser();

    document.getElementById("hist-kpi-count").textContent = String(list.length);
    document.getElementById("hist-kpi-user").textContent =
      document.getElementById("hist-filter-scope").value === "all" ? "Todos los perfiles" : `Perfil: ${active.name}`;

    const totalFruits = list.reduce((s, x) => s + (x.total || 0), 0);
    document.getElementById("hist-kpi-fruits").textContent = String(totalFruits);

    if (list.length) {
      const avgMat = list.reduce((s, x) => s + x.fraccionMadura, 0) / list.length;
      const sortedLat = [...list].map(x => x.latencyMs).sort((a, b) => a - b);
      const medLat = sortedLat[Math.floor(sortedLat.length / 2)];
      document.getElementById("hist-kpi-mature").textContent = (avgMat * 100).toFixed(1) + "%";
      document.getElementById("hist-kpi-latency").textContent = medLat + " ms";
    } else {
      document.getElementById("hist-kpi-mature").textContent = "--%";
      document.getElementById("hist-kpi-latency").textContent = "-- ms";
    }

    const tbody = document.getElementById("history-tbody");
    if (!list.length) {
      tbody.innerHTML = '<tr><td colspan="8" class="muted">No hay registros que coincidan con el filtro actual. Analiza una imagen en el Laboratorio para registrarla aquí.</td></tr>';
      return;
    }

    tbody.innerHTML = "";
    list.forEach(item => {
      const tr = document.createElement("tr");
      const dateFmt = new Date(item.timestamp).toLocaleString("es-EC", { dateStyle: "short", timeStyle: "short" });
      const prioCls = item.prioridad === "Cosecha Inmediata" ? "badge-red" : item.prioridad === "Cosecha Selectiva" ? "badge-amber" : "badge-green";
      tr.innerHTML = `
        <td>
          ${item.thumbMap ? `<img src="${item.thumbMap}" class="thumb-mini" alt="Mapa" />` : "—"}
        </td>
        <td>
          <strong>${escapeHtml(dateFmt)}</strong>
          <div class="small muted">${escapeHtml(item.userName)} (${escapeHtml(item.userRole)})</div>
        </td>
        <td>
          <strong>${escapeHtml(item.imageName)}</strong>
          <div class="small muted">${item.notes ? escapeHtml(item.notes) : "Sin notas"}</div>
        </td>
        <td>
          <strong>${escapeHtml(item.modelName)}</strong>
          <div class="small muted">${item.latencyMs} ms · Área ${item.areaFrutoPct}%</div>
        </td>
        <td>
          <span class="badge badge-green">V:${item.verde}</span>
          <span class="badge badge-amber">S:${item.semimaduro}</span>
          <span class="badge badge-red">M:${item.maduro}</span>
          <div class="small muted">Total: ${item.total} (${item.grande}G / ${item.cherry}C)</div>
        </td>
        <td><strong>${(item.fraccionMadura * 100).toFixed(1)}%</strong></td>
        <td><span class="badge ${prioCls}">${escapeHtml(item.prioridad)}</span></td>
        <td>
          <div style="display:flex; gap:5px;">
            <button class="btn btn-sm" data-pdf-id="${item.id}" title="Exportar este registro en PDF">🖨️</button>
            <button class="btn btn-sm" data-note-id="${item.id}" title="Editar nota">✏️</button>
            <button class="btn btn-sm" data-del-id="${item.id}" title="Eliminar registro">🗑️</button>
          </div>
        </td>
      `;

      tr.querySelector(`[data-pdf-id="${item.id}"]`).addEventListener("click", () => {
        openPrintReport([item], `Reporte Individual · ${item.imageName}`);
      });
      tr.querySelector(`[data-note-id="${item.id}"]`).addEventListener("click", () => {
        const updated = prompt("Editar nota de campo / laboratorio:", item.notes || "");
        if (updated !== null) {
          item.notes = updated.trim();
          saveStore();
        }
      });
      tr.querySelector(`[data-del-id="${item.id}"]`).addEventListener("click", () => {
        state.store.history = state.store.history.filter(x => x.id !== item.id);
        saveStore();
      });

      tbody.appendChild(tr);
    });
  }

  function exportFilteredCSV() {
    const list = getFilteredHistory();
    if (!list.length) {
      alert("No hay análisis en el historial para exportar a CSV.");
      return;
    }
    const headers = [
      "ID", "Fecha_ISO", "Usuario", "Rol", "Imagen", "Modelo", "Latencia_ms",
      "Total_Frutos", "Verde", "Semimaduro", "Maduro", "Grande", "Cherry",
      "Area_Fruto_Pct", "Fraccion_Madura", "Prioridad_Cosecha", "Notas"
    ];
    const rows = list.map(r => [
      r.id, r.timestamp, r.userName, r.userRole, r.imageName, r.modelName, r.latencyMs,
      r.total, r.verde, r.semimaduro, r.maduro, r.grande, r.cherry,
      r.areaFrutoPct, r.fraccionMadura, r.prioridad, r.notes || ""
    ]);
    const csvLines = [headers, ...rows].map(row =>
      row.map(val => `"${String(val).replace(/"/g, '""')}"`).join(",")
    );
    // BOM UTF-8 para compatibilidad inmediata con Microsoft Excel en español
    const blob = new Blob(["\uFEFF" + csvLines.join("\r\n")], { type: "text/csv;charset=utf-8;" });
    const userSlug = getActiveUser().name.replace(/[^a-zA-Z0-9_-]/g, "_");
    triggerDownload(blob, `TomateAI_Historial_${userSlug}_${todaySlug()}.csv`);
  }

  function openPrintReport(records, subtitle) {
    const user = getActiveUser();
    const totalFrutos = records.reduce((s, r) => s + r.total, 0);
    const totalMaduros = records.reduce((s, r) => s + r.maduro, 0);
    const avgFraccion = records.length ? records.reduce((s, r) => s + r.fraccionMadura, 0) / records.length : 0;

    const container = document.getElementById("print-report");
    container.innerHTML = `
      <div class="print-header">
        <div>
          <h1 style="margin:0; font-size:18pt;">🍅 TomateAI · Reporte Técnico de Madurez</h1>
          <p style="margin:3px 0 0; color:#475569;">${escapeHtml(subtitle)} · Proyecto Tomate Grupo 4 (UTMACH)</p>
        </div>
        <div style="text-align:right; font-size:9.5pt;">
          <strong>Usuario:</strong> ${escapeHtml(user.name)} (${escapeHtml(user.role)})<br/>
          <strong>Fecha emisión:</strong> ${escapeHtml(new Date().toLocaleString("es-EC"))}
        </div>
      </div>

      <div class="print-kpis">
        <div class="print-kpi"><small>Inspecciones</small><div style="font-size:15pt;font-weight:700;">${records.length}</div></div>
        <div class="print-kpi"><small>Frutos Totales</small><div style="font-size:15pt;font-weight:700;">${totalFrutos}</div></div>
        <div class="print-kpi"><small>Frutos Maduros</small><div style="font-size:15pt;font-weight:700;">${totalMaduros}</div></div>
        <div class="print-kpi"><small>Fracción Madura Prom.</small><div style="font-size:15pt;font-weight:700;">${(avgFraccion * 100).toFixed(1)}%</div></div>
      </div>

      ${records.map((r, i) => `
        <div class="print-record">
          <div style="display:flex; justify-content:space-between; align-items:center;">
            <strong>#${i + 1} · ${escapeHtml(r.imageName)}</strong>
            <span>${escapeHtml(new Date(r.timestamp).toLocaleString("es-EC"))} · ${escapeHtml(r.modelName)} (${r.latencyMs} ms)</span>
          </div>
          <p style="margin:5px 0;">
            <strong>Conteo:</strong> ${r.total} frutos (${r.verde} Verde, ${r.semimaduro} Semimaduro, ${r.maduro} Maduro · ${r.grande} Grande / ${r.cherry} Cherry) ·
            <strong>Fracción madura:</strong> ${(r.fraccionMadura * 100).toFixed(1)}% ·
            <strong>Prioridad:</strong> ${escapeHtml(r.prioridad)}
          </p>
          <p style="margin:3px 0; font-size:9.5pt; color:#334155;">
            <strong>Recomendación:</strong> ${escapeHtml(r.recomendacion)}
            ${r.notes ? `<br/><strong>Notas:</strong> ${escapeHtml(r.notes)}` : ""}
          </p>
          ${(r.thumbOriginal || r.thumbMap) ? `
            <div class="print-imgs">
              <div><small>Imagen entrada (640×640)</small><img src="${r.thumbOriginal}" /></div>
              <div><small>Mapa de Madurez (Verde / Semimaduro / Maduro)</small><img src="${r.thumbMap}" /></div>
            </div>
          ` : ""}
        </div>
      `).join("")}

      <div style="margin-top:14px; border-top:1px solid #cbd5e1; padding-top:8px; font-size:8.5pt; color:#475569;">
        <strong>Alcance científico (NB07/NB08):</strong> Modelo entrenado con Laboro Tomato (CC BY-NC-SA 4.0). La madurez reportada refleja apariencia visual externa, no composición química (grados Brix o licopeno).
      </div>
    `;

    setTimeout(() => window.print(), 120);
  }

  // ==================== PESTAÑA COMPARACIÓN NB07 ====================
  function renderComparisonTab() {
    // 1. Gráfico global + IC95% Bootstrap
    const globalEl = document.getElementById("chart-global-models");
    const models = DATA.modelos.filter(m => m.nombre !== "Solo fondo");
    const colors = { "YOLO11n-seg": "#16a34a", "DeepLabV3": "#2563eb", "U-Net": "#d97706" };

    globalEl.innerHTML = models.map(m => `
      <div style="margin-bottom:14px;">
        <div style="display:flex; justify-content:space-between; font-size:0.86rem; margin-bottom:4px;">
          <strong>${m.nombre} <span class="small muted">(${(m.parametros / 1e6).toFixed(2)}M params · ${m.latenciaMedianaMs.toFixed(0)} ms CPU)</span></strong>
          <span><strong>mIoU ${(m.miou6 * 100).toFixed(2)}%</strong> <span class="small muted">[IC95%: ${(m.ic95Inf * 100).toFixed(1)}–${(m.ic95Sup * 100).toFixed(1)}%]</span></span>
        </div>
        <div class="bar-track" style="height:12px;">
          <div class="bar-fill" style="width:${(m.miou6 * 100).toFixed(1)}%; background:${colors[m.nombre]};"></div>
        </div>
        <div class="small muted" style="margin-top:3px;">
          Dice frutos: ${(m.dice6 * 100).toFixed(2)}% · Precision: ${(m.precisionMacro * 100).toFixed(1)}% · Recall: ${(m.recallMacro * 100).toFixed(1)}% · ${m.resumen}
        </div>
      </div>
    `).join("");

    // 2. Madurez 3 etapas
    const matEl = document.getElementById("chart-maturity-stages");
    const stages = ["Verde", "Semimaduro", "Maduro", "Macro 3 madureces"];
    matEl.innerHTML = stages.map(st => {
      return `
        <div style="margin-bottom:12px;">
          <div style="font-weight:700; font-size:0.86rem; margin-bottom:4px;">${st}</div>
          ${["YOLO11n-seg", "DeepLabV3", "U-Net"].map(mod => {
            const row = DATA.metricasMadurezTest[mod].find(r => r.clase === st);
            return `
              <div style="display:grid; grid-template-columns:105px 1fr 56px; align-items:center; gap:8px; margin-bottom:3px; font-size:0.78rem;">
                <span>${mod}</span>
                <div class="bar-track"><div class="bar-fill" style="width:${(row.iou * 100).toFixed(1)}%; background:${colors[mod]};"></div></div>
                <strong style="text-align:right;">${(row.iou * 100).toFixed(1)}%</strong>
              </div>
            `;
          }).join("")}
        </div>
      `;
    }).join("");

    // 3. Por subclase (selector)
    const metricSel = document.getElementById("cmp-metric-select");
    const renderPerClass = () => {
      const metric = metricSel.value;
      const el = document.getElementById("chart-per-class");
      const classIndices = [1, 2, 3, 4, 5, 6];
      el.innerHTML = classIndices.map(cid => {
        const cname = DATA.clases[cid].nombre;
        return `
          <div style="margin-bottom:10px;">
            <div style="font-weight:600; font-size:0.82rem; margin-bottom:3px;">${cname}</div>
            ${["YOLO11n-seg", "DeepLabV3", "U-Net"].map(mod => {
              const row = DATA.metricasPorClaseTest[mod][cid];
              const val = row[metric];
              return `
                <div style="display:grid; grid-template-columns:100px 1fr 52px; align-items:center; gap:8px; margin-bottom:2px; font-size:0.76rem;">
                  <span>${mod}</span>
                  <div class="bar-track"><div class="bar-fill" style="width:${(val * 100).toFixed(1)}%; background:${colors[mod]};"></div></div>
                  <span style="text-align:right; font-weight:700;">${(val * 100).toFixed(1)}%</span>
                </div>
              `;
            }).join("")}
          </div>
        `;
      }).join("");
    };
    metricSel.addEventListener("change", renderPerClass);
    renderPerClass();

    // 4. Matriz de confusión
    const cmModel = document.getElementById("cm-model-select");
    const cmNorm = document.getElementById("cm-norm-select");
    const renderCM = () => {
      const mod = cmModel.value;
      const mode = cmNorm.value;
      const mat = DATA.matricesConfusion[mod];
      const labels = DATA.matricesConfusion.etiquetas;
      let html = `<table class="cm-table"><thead><tr><th>Real \\ Pred</th>${labels.map(l => `<th>${l}</th>`).join("")}</tr></thead><tbody>`;
      mat.forEach((row, i) => {
        const rowSum = row.reduce((a, b) => a + b, 0) || 1;
        html += `<tr><th>${labels[i]}</th>`;
        row.forEach((val, j) => {
          const pct = (val / rowSum) * 100;
          const intensity = mode === "row" ? Math.min(0.85, pct / 100) : Math.min(0.85, Math.log10(val + 1) / 7);
          const bg = i === j
            ? `rgba(22, 163, 74, ${0.12 + intensity * 0.68})`
            : (pct > 3 ? `rgba(239, 68, 68, ${Math.min(0.5, pct / 40)})` : "transparent");
          const txt = mode === "row" ? `${pct.toFixed(1)}%` : val.toLocaleString("es-EC");
          html += `<td style="background:${bg}; font-weight:${i === j ? 700 : 400};" title="Real: ${labels[i]} → Pred: ${labels[j]} (${val.toLocaleString("es-EC")} px)">${txt}</td>`;
        });
        html += `</tr>`;
      });
      html += `</tbody></table>`;
      document.getElementById("cm-container").innerHTML = html;
    };
    cmModel.addEventListener("change", renderCM);
    cmNorm.addEventListener("change", renderCM);
    renderCM();

    // 5. Pruebas pareadas
    const pairedBody = document.getElementById("paired-tests-tbody");
    pairedBody.innerHTML = DATA.pruebasPareadas.map(p => `
      <tr>
        <td><strong>${p.modeloA}</strong> vs <strong>${p.modeloB}</strong></td>
        <td style="font-weight:700; color:${p.diff >= 0 ? "#15803d" : "#b91c1c"};">${p.diff >= 0 ? "+" : ""}${p.diff.toFixed(4)}</td>
        <td>[${p.icInf.toFixed(4)}, ${p.icSup.toFixed(4)}]</td>
        <td>${p.pPerm.toFixed(4)}</td>
        <td><strong>${p.pHolm.toFixed(4)}</strong></td>
        <td><span class="badge ${p.sig ? "badge-green" : "badge-slate"}">${p.sig ? "Sí (p < 0.05)" : "No"}</span></td>
      </tr>
    `).join("");
  }

  // ==================== PESTAÑA GUÍA DIDÁCTICA ====================
  function renderGuideTab() {
    const edaChart = document.getElementById("eda-classes-chart");
    const maxAnot = Math.max(...DATA.eda.clasesTrainVal.map(c => c.anotaciones));
    edaChart.innerHTML = DATA.eda.clasesTrainVal.map(c => `
      <div style="margin-bottom:8px;">
        <div style="display:flex; justify-content:space-between; font-size:0.81rem; margin-bottom:3px;">
          <span><strong>${c.nombre}</strong> (${c.code})</span>
          <span><strong>${c.anotaciones.toLocaleString("es-EC")}</strong> anotaciones</span>
        </div>
        <div class="bar-track">
          <div class="bar-fill" style="width:${((c.anotaciones / maxAnot) * 100).toFixed(1)}%; background:${c.madurez === "Verde" ? "#22c55e" : c.madurez === "Semimaduro" ? "#f59e0b" : "#ef4444"};"></div>
        </div>
      </div>
    `).join("");

    document.getElementById("limitations-list").innerHTML = DATA.limitaciones
      .map(l => `<li>${escapeHtml(l)}</li>`)
      .join("");
  }

  // ==================== UTILIDADES ====================
  function triggerDownload(blob, filename) {
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = filename;
    document.body.appendChild(a);
    a.click();
    a.remove();
    setTimeout(() => URL.revokeObjectURL(url), 1000);
  }

  function todaySlug() {
    return new Date().toISOString().slice(0, 10);
  }

  function escapeHtml(str) {
    return String(str)
      .replace(/&/g, "&amp;")
      .replace(/</g, "&lt;")
      .replace(/>/g, "&gt;")
      .replace(/"/g, "&quot;");
  }
})();
