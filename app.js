const STORAGE_KEY = "unitn_exam_hub_public_v1";

let state = {
  subjects: [], // { id, name, short, color, cfu, link, passed, grade }
  exams: [],    // { id, subjectId, label, module, weight, mode, scritto, orale, time, location, planned, note, result }
  topics: [],   // { id, subjectId, week, text, missing, done }
  calYear: new Date().getFullYear(),
  calMonth: new Date().getMonth(),
  activeWeek: null,
  selectedCalDate: null,
  datesSubjectFilter: "ALL",
  hideDoneTopics: false
};

const DEMO_DATA = {
  subjects: [
    { id: "sub_geo", name: "Geometria I", short: "Geometria", color: "#38bdf8", cfu: 9, link: "", passed: false, grade: "" },
    { id: "sub_fis", name: "Fisica Generale I", short: "Fisica I", color: "#f59e0b", cfu: 12, link: "", passed: false, grade: "" },
    { id: "sub_ana", name: "Analisi Matematica I", short: "Analisi I", color: "#a855f7", cfu: 12, link: "", passed: false, grade: "" },
    { id: "sub_prog", name: "Programmazione Scientifica", short: "Prog. Sci.", color: "#10b981", cfu: 6, link: "", passed: false, grade: "" }
  ],
  exams: [
    { id: "ex_p1", subjectId: "sub_ana", label: "1° Parziale", module: "", weight: 50, mode: "solo_scritto", scritto: "2026-12-18", orale: "", time: "10:00", location: "Aula Magna", planned: true, note: "Limiti, continuità e derivate", result: "" },
    { id: "ex_1", subjectId: "sub_geo", label: "1° Appello", module: "", weight: null, mode: "scritto_orale", scritto: "2027-01-12", orale: "2027-01-20", time: "09:00", location: "Aula A101", planned: true, note: "", result: "" },
    { id: "ex_2", subjectId: "sub_fis", label: "1° Appello", module: "Meccanica", weight: null, mode: "solo_scritto", scritto: "2027-01-19", orale: "", time: "14:30", location: "Aula Magna", planned: true, note: "Portare calcolatrice scientifica", result: "" },
    { id: "ex_proj", subjectId: "sub_prog", label: "Progetto", module: "", weight: 40, mode: "solo_orale", scritto: "", orale: "2027-01-28", time: "15:00", location: "Lab Informatico", planned: true, note: "Consegna repository + discussione codice", result: "" },
    { id: "ex_3", subjectId: "sub_ana", label: "2° Appello", module: "", weight: null, mode: "scritto_orale", scritto: "2027-02-08", orale: "2027-02-22", time: "09:30", location: "Aule B101-B102", planned: true, note: "", result: "" }
  ],
  topics: [
    { id: "top_1", subjectId: "sub_geo", week: "07/12 - 13/12", text: "Spazi vettoriali, basi e dimensione", missing: false, done: true },
    { id: "top_2", subjectId: "sub_geo", week: "07/12 - 13/12", text: "Applicazioni lineari e teorema del rango", missing: false, done: false },
    { id: "top_3", subjectId: "sub_fis", week: "07/12 - 13/12", text: "Dinamica dei sistemi di punti materiali", missing: false, done: false },
    { id: "top_4", subjectId: "sub_ana", week: "07/12 - 13/12", text: "Studio di funzione e sviluppi di Taylor", missing: true, done: false },
    { id: "top_5", subjectId: "sub_ana", week: "14/12 - 20/12", text: "Simulazioni prove d'esame 1° Parziale", missing: false, done: false },
    { id: "top_6", subjectId: "sub_fis", week: "14/12 - 20/12", text: "Termodinamica: primo e secondo principio", missing: false, done: false }
  ]
};

document.addEventListener("DOMContentLoaded", () => {
  if ("serviceWorker" in navigator) {
    navigator.serviceWorker.register("./sw.js").catch(() => {});
  }

  loadState();
  autoPositionCalendar();
  setupListeners();
  renderAll();
});

function uid(prefix) {
  return `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
}

function getCurrentMondaySundayStr() {
  const now = new Date();
  const day = now.getDay();
  const diffToMon = (day === 0 ? -6 : 1 - day);
  const mon = new Date(now.getFullYear(), now.getMonth(), now.getDate() + diffToMon);
  const sun = new Date(mon.getFullYear(), mon.getMonth(), mon.getDate() + 6);
  const fmt = d => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
  return `${fmt(mon)} - ${fmt(sun)}`;
}

function normalizeSubject(s) {
  return {
    cfu: null,
    link: "",
    passed: false,
    grade: "",
    ...s
  };
}

function normalizeExam(ex) {
  let mode = ex.mode;
  if (!mode) {
    mode = ex.soloScritto ? "solo_scritto" : "scritto_orale";
  }
  return {
    module: "",
    weight: null,
    result: "",
    ...ex,
    mode,
    scritto: mode === "solo_orale" ? "" : (ex.scritto || ""),
    orale: mode === "solo_scritto" ? "" : (ex.orale || "")
  };
}

function getPrimaryExamDate(ex) {
  if (ex.mode === "solo_orale") return ex.orale || ex.scritto || "";
  return ex.scritto || ex.orale || "";
}

function formatExamTitleBadge(ex) {
  return ex.module ? `${ex.label} (${ex.module})` : ex.label;
}

function isPartialOrProject(label) {
  const l = String(label || "").toLowerCase();
  return l.includes("parziale") || l.includes("progetto") || l.includes("modulo");
}

function loadState() {
  const raw = localStorage.getItem(STORAGE_KEY);
  if (!raw) {
    state.subjects = [];
    state.exams = [];
    state.topics = [];
    return;
  }
  try {
    const parsed = JSON.parse(raw);
    state.subjects = (parsed.subjects || []).map(normalizeSubject);
    state.exams = (parsed.exams || []).map(normalizeExam);
    state.topics = parsed.topics || [];
  } catch (e) {
    state.subjects = [];
    state.exams = [];
    state.topics = [];
  }
}

function saveState() {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({
    subjects: state.subjects,
    exams: state.exams,
    topics: state.topics
  }));
}

function switchTab(targetId) {
  document.querySelectorAll(".nav-btn, .tab-view").forEach(el => el.classList.remove("active"));
  const navBtn = document.querySelector(`.nav-btn[data-target="${targetId}"]`);
  const tabEl = document.getElementById(targetId);
  if (navBtn) navBtn.classList.add("active");
  if (tabEl) tabEl.classList.add("active");
}

function syncExamFormVisibility() {
  const label = document.getElementById("exam-label").value;
  const isProj = label.toLowerCase().includes("progetto");
  document.getElementById("scritto-date-label").textContent = isProj ? "Scadenza Consegna" : "Data Scritto";
  document.getElementById("orale-date-label").textContent = isProj ? "Data Discussione / Orale" : "Data Orale";

  const mode = document.getElementById("exam-mode").value;
  const scrWrap = document.getElementById("scritto-date-wrap");
  const scrInput = document.getElementById("exam-scritto");
  const oraWrap = document.getElementById("orale-date-wrap");
  const oraInput = document.getElementById("exam-orale");

  if (mode === "solo_scritto") {
    scrWrap.style.opacity = "1";
    scrInput.disabled = false;
    scrInput.required = true;
    oraWrap.style.opacity = "0.35";
    oraInput.disabled = true;
    oraInput.required = false;
  } else if (mode === "solo_orale") {
    scrWrap.style.opacity = "0.35";
    scrInput.disabled = true;
    scrInput.required = false;
    oraWrap.style.opacity = "1";
    oraInput.disabled = false;
    oraInput.required = true;
  } else {
    scrWrap.style.opacity = "1";
    scrInput.disabled = false;
    scrInput.required = true;
    oraWrap.style.opacity = "1";
    oraInput.disabled = false;
    oraInput.required = false;
  }
}

function shiftWeekInput(deltaDays) {
  const input = document.getElementById("topic-week");
  const raw = input.value.trim();
  if (!raw) {
    input.value = getCurrentMondaySundayStr();
    return;
  }
  const rangeMatch = raw.match(/^(\d{1,2})\s*[\/.-]\s*(\d{1,2})\s*[-–—]\s*(\d{1,2})\s*[\/.-]\s*(\d{1,2})$/);
  if (!rangeMatch) {
    alert("I tasti -1/+1 sett. funzionano sul formato GG/MM - GG/MM (es. 14/12 - 20/12).");
    return;
  }
  const r = parseWeekRange(raw);
  if (!r) return;
  const nextStart = new Date(r.start.getTime() + deltaDays * 86400000);
  const nextEnd = new Date(r.end.getTime() + deltaDays * 86400000);
  const fmt = d => `${String(d.getDate()).padStart(2, "0")}/${String(d.getMonth() + 1).padStart(2, "0")}`;
  input.value = `${fmt(nextStart)} - ${fmt(nextEnd)}`;
}

function setupListeners() {
  document.querySelectorAll(".nav-btn").forEach(btn => {
    btn.addEventListener("click", () => switchTab(btn.dataset.target));
  });
  document.getElementById("quick-add-btn")?.addEventListener("click", () => switchTab("tab-manage"));

  // Navigazione Mese Calendario + Tasto Oggi
  document.getElementById("prev-month-btn")?.addEventListener("click", () => {
    state.calMonth--;
    if (state.calMonth < 0) { state.calMonth = 11; state.calYear--; }
    renderCalendar();
  });
  document.getElementById("next-month-btn")?.addEventListener("click", () => {
    state.calMonth++;
    if (state.calMonth > 11) { state.calMonth = 0; state.calYear++; }
    renderCalendar();
  });
  document.getElementById("today-month-btn")?.addEventListener("click", () => {
    const now = new Date();
    state.calYear = now.getFullYear();
    state.calMonth = now.getMonth();
    renderCalendar();
  });

  // Toggle Nascondi completati nel Piano di Studio
  document.getElementById("toggle-hide-done")?.addEventListener("change", e => {
    state.hideDoneTopics = e.target.checked;
    renderStudyView();
  });

  document.getElementById("btn-new-exam-from-dates")?.addEventListener("click", () => {
    if (!state.subjects.length) {
      alert("Crea prima almeno una materia nella sezione 1!");
      switchTab("tab-manage");
      return;
    }
    resetExamForm();
    switchTab("tab-manage");
    document.getElementById("card-manage-exams")?.scrollIntoView({ behavior: "smooth", block: "start" });
  });

  document.getElementById("btn-export-ics")?.addEventListener("click", exportExamsIcs);

  // Selettore colori materia
  const swatches = document.querySelectorAll(".color-swatch");
  const customColorInput = document.getElementById("subj-custom-color");
  swatches.forEach(sw => {
    sw.addEventListener("click", () => {
      swatches.forEach(s => s.classList.remove("active"));
      sw.classList.add("active");
      if (customColorInput) customColorInput.value = sw.dataset.color;
    });
  });
  customColorInput?.addEventListener("input", () => {
    swatches.forEach(s => s.classList.remove("active"));
  });

  // Toggle Voto se Materia Superata
  document.getElementById("subj-passed")?.addEventListener("change", e => {
    document.getElementById("subj-grade-wrap")?.classList.toggle("hidden", !e.target.checked);
  });

  // Form Materia
  document.getElementById("form-subject")?.addEventListener("submit", e => {
    e.preventDefault();
    const editId = document.getElementById("subj-edit-id").value;
    const name = document.getElementById("subj-name").value.trim();
    const short = document.getElementById("subj-short").value.trim() || name.slice(0, 12);
    const cfuVal = document.getElementById("subj-cfu").value;
    const cfu = cfuVal ? Number(cfuVal) : null;
    const link = document.getElementById("subj-link").value.trim();
    const passed = document.getElementById("subj-passed").checked;
    const grade = passed ? document.getElementById("subj-grade").value : "";
    const color = customColorInput ? customColorInput.value : "#38bdf8";

    if (!name) return;
    const payload = { id: editId || uid("sub"), name, short, color, cfu, link, passed, grade };
    if (editId) {
      const idx = state.subjects.findIndex(s => s.id === editId);
      if (idx !== -1) state.subjects[idx] = payload;
    } else {
      state.subjects.push(payload);
    }
    resetSubjectForm();
    saveState();
    renderAll();
  });
  document.getElementById("btn-cancel-subj")?.addEventListener("click", resetSubjectForm);

  // Cambio Tipo Appello & Modalità + Preset Peso %
  document.getElementById("exam-label")?.addEventListener("change", syncExamFormVisibility);
  document.getElementById("exam-mode")?.addEventListener("change", syncExamFormVisibility);
  document.querySelectorAll(".weight-preset").forEach(btn => {
    btn.addEventListener("click", () => {
      document.getElementById("exam-weight").value = btn.dataset.w;
    });
  });

  // Form Prova / Appello / Modulo / Parziale / Progetto
  document.getElementById("form-exam")?.addEventListener("submit", e => {
    e.preventDefault();
    const editId = document.getElementById("exam-edit-id").value;
    const subjectId = document.getElementById("exam-subject").value;
    const label = document.getElementById("exam-label").value;
    const module = document.getElementById("exam-module").value.trim();
    const rawWeight = document.getElementById("exam-weight").value;
    const weight = (rawWeight !== "" && !isNaN(Number(rawWeight)) && Number(rawWeight) > 0) ? Number(rawWeight) : null;
    const mode = document.getElementById("exam-mode").value;
    const scritto = mode === "solo_orale" ? "" : document.getElementById("exam-scritto").value;
    const orale = mode === "solo_scritto" ? "" : document.getElementById("exam-orale").value;
    const time = document.getElementById("exam-time").value;
    const location = document.getElementById("exam-location").value.trim();
    const planned = document.getElementById("exam-planned").checked;
    const note = document.getElementById("exam-note").value.trim();

    if (!subjectId || (!scritto && !orale)) return;
    const existingResult = editId ? (state.exams.find(x => x.id === editId)?.result || "") : "";
    const payload = { id: editId || uid("ex"), subjectId, label, module, weight, mode, scritto, orale, time, location, planned, note, result: existingResult };

    if (editId) {
      const idx = state.exams.findIndex(ex => ex.id === editId);
      if (idx !== -1) state.exams[idx] = payload;
    } else {
      state.exams.push(payload);
    }
    resetExamForm();
    document.getElementById("exam-subject").value = subjectId;
    autoPositionCalendar();
    saveState();
    renderAll();
  });
  document.getElementById("btn-cancel-exam")?.addEventListener("click", resetExamForm);

  // Pulsanti -1 sett. e +1 sett.
  document.getElementById("btn-prev-week")?.addEventListener("click", () => shiftWeekInput(-7));
  document.getElementById("btn-next-week")?.addEventListener("click", () => shiftWeekInput(7));

  // Form Piano di Studio
  document.getElementById("form-topic")?.addEventListener("submit", e => {
    e.preventDefault();
    const editId = document.getElementById("topic-edit-id").value;
    const subjectId = document.getElementById("topic-subject").value;
    const week = document.getElementById("topic-week").value.trim();
    const rawLines = document.getElementById("topic-lines").value;
    const missing = document.getElementById("topic-missing").checked;

    const lines = rawLines.split("\n").map(l => l.trim()).filter(Boolean);
    if (!subjectId || !week || !lines.length) return;

    if (editId) {
      const idx = state.topics.findIndex(t => t.id === editId);
      if (idx !== -1) {
        state.topics[idx] = {
          ...state.topics[idx],
          subjectId,
          week,
          text: lines.join(" "),
          missing
        };
      }
      resetTopicForm();
    } else {
      lines.forEach(line => {
        state.topics.push({
          id: uid("top"),
          subjectId,
          week,
          text: line,
          missing,
          done: false
        });
      });
      document.getElementById("topic-lines").value = "";
      document.getElementById("topic-missing").checked = false;
    }

    state.activeWeek = week;
    saveState();
    renderAll();
  });
  document.getElementById("btn-cancel-topic")?.addEventListener("click", resetTopicForm);

  document.getElementById("manage-topic-filter")?.addEventListener("change", renderManageTopicsList);

  // Export / Import / Demo / Clear
  document.getElementById("btn-export-json")?.addEventListener("click", exportJson);
  document.getElementById("btn-toggle-import")?.addEventListener("click", () => {
    document.getElementById("import-box")?.classList.toggle("hidden");
  });
  document.getElementById("btn-confirm-import")?.addEventListener("click", () => {
    importJsonString(document.getElementById("import-textarea").value);
  });
  document.getElementById("import-file-input")?.addEventListener("change", e => {
    const file = e.target.files[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = ev => importJsonString(ev.target.result);
    reader.readAsText(file);
  });
  document.getElementById("btn-load-demo")?.addEventListener("click", () => {
    if (!confirm("Caricare i dati di esempio? I dati attuali verranno sostituiti.")) return;
    state.subjects = structuredClone(DEMO_DATA.subjects);
    state.exams = structuredClone(DEMO_DATA.exams);
    state.topics = structuredClone(DEMO_DATA.topics);
    state.activeWeek = null;
    autoPositionCalendar();
    saveState();
    renderAll();
  });
  document.getElementById("btn-clear-all")?.addEventListener("click", () => {
    if (!confirm("Vuoi davvero cancellare tutte le materie, gli esami e il piano di studio?")) return;
    state.subjects = [];
    state.exams = [];
    state.topics = [];
    state.activeWeek = null;
    saveState();
    renderAll();
  });
}

function getSubject(id) {
  return state.subjects.find(s => s.id === id) || { id, name: "Materia rimossa", short: "N/D", color: "#38bdf8", passed: false };
}

function parseAnyDate(dateStr) {
  if (!dateStr) return null;
  const s = String(dateStr).trim();
  if (/^\d{4}-\d{2}-\d{2}$/.test(s)) {
    const [y, m, d] = s.split("-").map(Number);
    return new Date(y, m - 1, d);
  }
  const parsed = new Date(s);
  return isNaN(parsed.getTime()) ? null : new Date(parsed.getFullYear(), parsed.getMonth(), parsed.getDate());
}

function daysUntil(dateStr) {
  const target = parseAnyDate(dateStr);
  if (!target) return 9999;
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  return Math.round((target - today) / (1000 * 60 * 60 * 24));
}

function formatItDate(dateStr) {
  const parsed = parseAnyDate(dateStr);
  if (!parsed) return "-";
  const giorno = parsed.toLocaleDateString("it-IT", { weekday: "short" });
  const data = parsed.toLocaleDateString("it-IT", { day: "2-digit", month: "2-digit", year: "numeric" });
  return `${giorno.charAt(0).toUpperCase() + giorno.slice(1)} ${data}`;
}

function formatLogistics(ex) {
  const parts = [];
  if (ex.time) parts.push(`🕒 Ore ${ex.time}`);
  if (ex.location) parts.push(`📍 ${ex.location}`);
  return parts.join(" • ");
}

function renderDatesRowHtml(ex) {
  const isProj = String(ex.label || "").toLowerCase().includes("progetto");
  if (ex.mode === "solo_scritto") {
    return `
      <span>${isProj ? "Consegna" : "Scritto"}: <strong>${formatItDate(ex.scritto)}</strong></span>
      <span>Modalità: <em>${isProj ? "Solo consegna" : "Solo scritto"}</em></span>
    `;
  }
  if (ex.mode === "solo_orale") {
    return `
      <span>${isProj ? "Discussione" : "Orale"}: <strong>${formatItDate(ex.orale)}</strong></span>
      <span>Modalità: <em>${isProj ? "Solo discussione" : "Solo orale"}</em></span>
    `;
  }
  return `
    <span>${isProj ? "Consegna" : "Scritto"}: <strong>${formatItDate(ex.scritto)}</strong></span>
    <span>${isProj ? "Discussione" : "Orale"}: <strong>${formatItDate(ex.orale)}</strong></span>
  `;
}

function autoPositionCalendar() {
  const activeExams = state.exams.filter(e => !getSubject(e.subjectId).passed);
  const planned = activeExams
    .filter(e => e.planned && daysUntil(getPrimaryExamDate(e)) >= 0)
    .sort((a, b) => daysUntil(getPrimaryExamDate(a)) - daysUntil(getPrimaryExamDate(b)));
  const fallback = activeExams
    .filter(e => daysUntil(getPrimaryExamDate(e)) >= 0)
    .sort((a, b) => daysUntil(getPrimaryExamDate(a)) - daysUntil(getPrimaryExamDate(b)));
  const target = planned[0] || fallback[0];
  if (target) {
    const d = parseAnyDate(getPrimaryExamDate(target));
    if (d) {
      state.calYear = d.getFullYear();
      state.calMonth = d.getMonth();
    }
  }
}

function parseWeekRange(weekStr) {
  const raw = String(weekStr || "").trim();
  const now = new Date();
  const curYear = now.getFullYear();
  const curMonth = now.getMonth() + 1;
  const resolveYear = m => {
    if (curMonth >= 9 && m < 9) return curYear + 1;
    if (curMonth < 9 && m >= 9) return curYear - 1;
    return curYear;
  };

  const rangeMatch = raw.match(/(\d{1,2})\s*[\/.-]\s*(\d{1,2})\s*[-–—]\s*(\d{1,2})\s*[\/.-]\s*(\d{1,2})/);
  if (rangeMatch) {
    const [, d1, m1, d2, m2] = rangeMatch.map(Number);
    const y1 = resolveYear(m1);
    const y2 = m2 < m1 ? y1 + 1 : y1;
    return {
      start: new Date(y1, m1 - 1, d1, 0, 0, 0),
      end: new Date(y2, m2 - 1, d2, 23, 59, 59)
    };
  }

  const singleMatch = raw.match(/^(\d{1,2})\s*[\/.-]\s*(\d{1,2})$/);
  if (singleMatch) {
    const [, d1, m1] = singleMatch.map(Number);
    const y1 = resolveYear(m1);
    return {
      start: new Date(y1, m1 - 1, d1, 0, 0, 0),
      end: new Date(y1, m1 - 1, d1 + 6, 23, 59, 59)
    };
  }

  const monthsMap = [
    [/gen/i, 1], [/feb/i, 2], [/mar/i, 3], [/apr/i, 4],
    [/mag/i, 5], [/giu/i, 6], [/lug/i, 7], [/ago/i, 8],
    [/set/i, 9], [/ott/i, 10], [/nov/i, 11], [/dic/i, 12]
  ];
  for (const [regex, m] of monthsMap) {
    if (regex.test(raw)) {
      const y = resolveYear(m);
      const weekNumMatch = raw.match(/(\d)/);
      const wIdx = weekNumMatch ? Math.max(0, Math.min(3, Number(weekNumMatch[1]) - 1)) : 0;
      const startDay = weekNumMatch ? (1 + wIdx * 7) : 1;
      const endDay = weekNumMatch ? Math.min(28, startDay + 6) : new Date(y, m, 0).getDate();
      return {
        start: new Date(y, m - 1, startDay, 0, 0, 0),
        end: new Date(y, m - 1, endDay, 23, 59, 59)
      };
    }
  }

  return null;
}

function findStudyWeekForDate(dateObj) {
  const weeks = getAllWeeksSorted();
  for (const w of weeks) {
    const r = parseWeekRange(w);
    if (r && dateObj >= r.start && dateObj <= r.end) {
      const items = state.topics.filter(t => t.week === w && !getSubject(t.subjectId).passed);
      const pending = items.filter(t => !t.done);
      return { week: w, total: items.length, pending: pending.length, pendingItems: pending };
    }
  }
  return null;
}

function renderAll() {
  renderHeroAndExams();
  renderHomeWeekWidget();
  renderCalendar();
  renderProgress();
  renderStudyView();
  renderAllDates();
  renderManageTab();
}

function renderExamCardHtml(ex, { showQuickPlanBtn = false, showInteractiveActions = false } = {}) {
  const s = getSubject(ex.subjectId);
  const primaryDate = getPrimaryExamDate(ex);
  const left = daysUntil(primaryDate);
  const leftBadge = s.passed ? "Superato" : (left === 0 ? "OGGI" : (left > 0 ? `-${left} gg` : "Passato"));
  const logistics = formatLogistics(ex);
  const titleBadge = formatExamTitleBadge(ex);

  return `
    <div class="exam-card ${ex.planned && !s.passed ? "" : "unplanned-card"}" style="--subj-color:${s.color}">
      <div class="exam-top">
        <span class="exam-name">${s.name}</span>
        <div style="display:flex; align-items:center; gap:5px; flex-wrap:wrap; justify-content:flex-end;">
          ${ex.result ? `<span class="badge passed-subj">Esito: ${ex.result}</span>` : ""}
          ${ex.weight ? `<span class="badge weight">Peso ${ex.weight}%</span>` : ""}
          ${showQuickPlanBtn && !s.passed ? `<button class="mini-btn ok" onclick="toggleExamPlanned('${ex.id}')">+ Pianifica</button>` : ""}
          <span class="badge ${s.passed || left === 0 ? "passed-subj" : ""}">${titleBadge} • ${leftBadge}</span>
        </div>
      </div>
      <div class="exam-dates">
        ${renderDatesRowHtml(ex)}
      </div>
      ${logistics ? `<div class="exam-logistics">${logistics}</div>` : ""}
      ${ex.note ? `<div class="exam-note">${ex.note}</div>` : ""}
      ${showInteractiveActions ? `
        <div class="exam-card-actions">
          <button class="mini-btn ${ex.result ? "ok" : ""}" onclick="promptExamResult('${ex.id}')">
            ${ex.result ? `✏️ Esito: ${ex.result}` : "📝 Esito Prova"}
          </button>
          <button class="mini-btn ${s.passed ? "ok" : ""}" onclick="promptSubjectGrade('${s.id}')">
            ${s.passed ? `✓ Voto Esame: ${s.grade || "Idoneo"}` : "🎓 Verbalizza"}
          </button>
          ${!s.passed ? `
            <button class="mini-btn ${ex.planned ? "ok" : ""}" onclick="toggleExamPlanned('${ex.id}')">
              ${ex.planned ? "✓ Pianificato" : "+ Pianifica"}
            </button>
          ` : ""}
          <button class="mini-btn" onclick="openEditExamFromCal('${ex.id}')">Modifica</button>
          <button class="mini-btn del" onclick="deleteExam('${ex.id}')">Elimina</button>
        </div>
      ` : ""}
    </div>
  `;
}

function renderHeroAndExams() {
  const heroEl = document.getElementById("hero-countdown");
  const listEl = document.getElementById("exams-list");
  const otherSection = document.getElementById("other-exams-section");
  const otherListEl = document.getElementById("other-exams-list");

  const activeExams = state.exams.filter(e => !getSubject(e.subjectId).passed);

  const plannedExams = activeExams
    .filter(e => e.planned)
    .sort((a, b) => daysUntil(getPrimaryExamDate(a)) - daysUntil(getPrimaryExamDate(b)));

  const unplannedExams = activeExams
    .filter(e => !e.planned)
    .sort((a, b) => daysUntil(getPrimaryExamDate(a)) - daysUntil(getPrimaryExamDate(b)));

  if (!plannedExams.length) {
    heroEl.style.setProperty("--accent", "#38bdf8");
    heroEl.innerHTML = `
      <div class="hero-title">Nessuna prova pianificata</div>
      <div class="hero-sub" style="margin-top:6px;">Aggiungi o seleziona appelli, moduli o progetti dalla scheda <strong>Gestione</strong>, da <strong>Esami</strong> o cliccando sul calendario.</div>
      <div style="margin-top:14px;">
        <button class="btn btn-primary" onclick="switchTab('tab-manage')">⚙️ Configura Esami</button>
      </div>
    `;
    listEl.innerHTML = "";
  } else {
    const next = plannedExams.find(e => daysUntil(getPrimaryExamDate(e)) >= 0) || plannedExams[0];
    const nextDate = getPrimaryExamDate(next);
    const subj = getSubject(next.subjectId);
    const dLeft = Math.max(0, daysUntil(nextDate));
    const weeks = Math.floor(dLeft / 7);
    const remDays = dLeft % 7;
    const breakdown = dLeft === 0 ? "Oggi!" : (weeks > 0 ? `${weeks} sett. e ${remDays} gg` : `${dLeft} giorni`);
    const logistics = formatLogistics(next);
    const isProj = String(next.label || "").toLowerCase().includes("progetto");
    const provaTypeLabel = isProj
      ? "Prossimo Progetto"
      : (next.mode === "solo_orale" ? "Prossimo Orale" : "Prossimo Scritto");
    const titleBadge = formatExamTitleBadge(next);
    const weightBadge = next.weight ? ` • Peso ${next.weight}%` : "";

    heroEl.style.setProperty("--accent", subj.color);
    heroEl.innerHTML = `
      <div class="hero-top">
        <div>
          <span class="hero-badge">${provaTypeLabel} • ${titleBadge}${weightBadge}</span>
          <div class="hero-title">${subj.name}</div>
          <div class="hero-sub">Data: <strong>${formatItDate(nextDate)}</strong></div>
          ${logistics ? `<div class="hero-meta-line">${logistics}</div>` : ""}
        </div>
        <div class="hero-counter">
          <strong>${dLeft}</strong>
          <span>${dLeft === 1 ? "giorno" : "giorni"}</span>
        </div>
      </div>
      <div class="hero-footer">
        <span>Tempo rimanente</span>
        <strong>${breakdown}</strong>
      </div>
    `;

    listEl.innerHTML = plannedExams.map(ex => renderExamCardHtml(ex, { showQuickPlanBtn: false })).join("");
  }

  if (unplannedExams.length) {
    otherSection.classList.remove("hidden");
    otherListEl.innerHTML = unplannedExams.map(ex => renderExamCardHtml(ex, { showQuickPlanBtn: true })).join("");
  } else {
    otherSection.classList.add("hidden");
    otherListEl.innerHTML = "";
  }
}

function renderHomeWeekWidget() {
  const widget = document.getElementById("home-week-widget");
  const weeks = getAllWeeksSorted();
  if (!weeks.length) {
    widget.classList.add("hidden");
    return;
  }
  const curW = detectCurrentWeek(weeks);
  if (!curW || curW === "ALL") {
    widget.classList.add("hidden");
    return;
  }
  const items = state.topics.filter(t => t.week === curW && !getSubject(t.subjectId).passed);
  if (!items.length) {
    widget.classList.add("hidden");
    return;
  }
  const done = items.filter(i => i.done).length;
  const pct = Math.round((done / items.length) * 100);
  const nextTopic = items.find(i => !i.done);

  widget.classList.remove("hidden");
  widget.innerHTML = `
    <div class="week-widget-top" onclick="jumpToStudyWeek('${curW}')">
      <span>📚 Piano Studio (${curW})</span>
      <strong>${done}/${items.length} completati (${pct}%) ›</strong>
    </div>
    <div class="bar-bg">
      <div class="bar-fill" style="width:${pct}%; background:var(--ok)"></div>
    </div>
    ${nextTopic ? `
      <div class="week-widget-next">
        <span class="week-widget-next-text">Prossimo: <strong>${getSubject(nextTopic.subjectId).short}</strong> — ${nextTopic.text}</span>
        <button class="mini-btn ok" onclick="toggleTopic('${nextTopic.id}')">✓ Fatto</button>
      </div>
    ` : ""}
  `;
}

function toggleExamPlanned(id) {
  const ex = state.exams.find(x => x.id === id);
  if (!ex) return;
  ex.planned = !ex.planned;
  saveState();
  renderAll();
}

function promptExamResult(examId) {
  const ex = state.exams.find(x => x.id === examId);
  if (!ex) return;
  const s = getSubject(ex.subjectId);
  const titleBadge = formatExamTitleBadge(ex);
  const input = prompt(
    `Inserisci voto o esito per ${s.short} (${titleBadge}) — es. 16, 27, 30L, Ammesso (lascia vuoto per rimuovere):`,
    ex.result || ""
  );
  if (input === null) return;
  ex.result = input.trim();
  saveState();
  renderAll();
}

function promptSubjectGrade(subjectId) {
  const s = state.subjects.find(x => x.id === subjectId);
  if (!s) return;

  const msg = s.passed
    ? `Modifica voto verbalizzato per ${s.name} (18-30 o 30L), lascia vuoto per "Idoneo", oppure scrivi "no" per rimetterlo da dare:`
    : `Inserisci il voto finale verbalizzato per ${s.name} (18-30 o 30L) oppure lascia vuoto per segnare "Idoneo / Superato":`;

  const input = prompt(msg, s.grade || "");
  if (input === null) return;

  const val = input.trim().toUpperCase();
  if (val === "NO" || val === "ANNULLA" || val === "RIMUOVI") {
    s.passed = false;
    s.grade = "";
  } else {
    if (val !== "" && val !== "30L" && (isNaN(Number(val)) || Number(val) < 18 || Number(val) > 30)) {
      alert("Per il voto verbalizzato inserisci un valore tra 18 e 30, 30L, oppure lascia vuoto per Idoneità. (Per parziali sotto al 18 usa il tasto 'Esito Prova').");
      return;
    }
    s.passed = true;
    s.grade = val;
  }

  saveState();
  renderAll();
}

function renderCalendar() {
  const year = state.calYear;
  const month = state.calMonth;
  const monthName = new Date(year, month, 1).toLocaleDateString("it-IT", { month: "short", year: "numeric" });
  document.getElementById("current-month-label").textContent = monthName;

  document.getElementById("calendar-legend").innerHTML = state.subjects
    .filter(s => !s.passed)
    .map(s => `<span><i class="dot" style="background:${s.color}"></i>${s.short}</span>`)
    .join("");

  const firstDay = new Date(year, month, 1);
  const daysInMonth = new Date(year, month + 1, 0).getDate();
  const startOffset = (firstDay.getDay() + 6) % 7;

  const eventsMap = {};
  state.exams.forEach(ex => {
    const s = getSubject(ex.subjectId);
    if (s.passed) return;
    const isPartialOrProj = isPartialOrProject(ex.label);
    const weightTxt = ex.weight ? ` [${ex.weight}%]` : "";
    const titleBadge = formatExamTitleBadge(ex);

    if (ex.scritto && ex.mode !== "solo_orale") {
      eventsMap[ex.scritto] = eventsMap[ex.scritto] || [];
      eventsMap[ex.scritto].push({
        examId: ex.id,
        color: s.color,
        planned: ex.planned,
        isPartialOrProj,
        label: `${titleBadge}${weightTxt} ${s.name}${ex.time ? ` • ${ex.time}` : ""}`
      });
    }
    if (ex.orale && ex.mode !== "solo_scritto") {
      eventsMap[ex.orale] = eventsMap[ex.orale] || [];
      eventsMap[ex.orale].push({
        examId: ex.id,
        color: s.color,
        planned: ex.planned,
        isPartialOrProj,
        label: `Orale/Disc. ${titleBadge}${weightTxt} ${s.name}${ex.mode === "solo_orale" && ex.time ? ` • ${ex.time}` : ""}`
      });
    }
  });

  const slots = [];
  for (let i = 0; i < startOffset; i++) slots.push(null);
  for (let d = 1; d <= daysInMonth; d++) slots.push(d);
  while (slots.length % 7 !== 0) slots.push(null);

  const now = new Date();
  const todayStr = `${now.getFullYear()}-${String(now.getMonth() + 1).padStart(2, "0")}-${String(now.getDate()).padStart(2, "0")}`;
  let html = "";

  for (let r = 0; r < slots.length; r += 7) {
    const weekDays = slots.slice(r, r + 7);
    const validDays = weekDays.filter(Boolean);
    const midDay = validDays[Math.floor(validDays.length / 2)] || 1;
    const midDate = new Date(year, month, midDay);

    const studyInfo = findStudyWeekForDate(midDate);
    const pendingCount = studyInfo ? studyInfo.pending : 0;

    let hasPartialInRow = false;
    weekDays.forEach(d => {
      if (!d) return;
      const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      if ((eventsMap[iso] || []).some(e => e.isPartialOrProj)) hasPartialInRow = true;
    });

    let weekEmoji = "";
    let weekTooltip = "Nessun blocco di studio";
    if (hasPartialInRow) {
      weekEmoji = "📝";
      weekTooltip = "Settimana con Modulo/Parziale/Progetto";
    } else if (pendingCount >= 5) {
      weekEmoji = "🔥";
      weekTooltip = `Carico intenso: ${pendingCount} argomenti da fare`;
    } else if (pendingCount >= 3) {
      weekEmoji = "⚡";
      weekTooltip = `Carico medio: ${pendingCount} argomenti da fare`;
    } else if (pendingCount >= 1) {
      weekEmoji = "🌿";
      weekTooltip = `Carico leggero: ${pendingCount} argomenti da fare`;
    } else if (studyInfo && studyInfo.total > 0) {
      weekEmoji = "✅";
      weekTooltip = "Settimana completata!";
    }

    html += `<div class="week-emoji-cell" title="${weekTooltip}">${weekEmoji}</div>`;

    weekDays.forEach(d => {
      if (!d) {
        html += `<div class="day-cell empty"></div>`;
        return;
      }
      const iso = `${year}-${String(month + 1).padStart(2, "0")}-${String(d).padStart(2, "0")}`;
      const evs = eventsMap[iso] || [];
      const dots = evs.map(e => `<i class="dot ${e.planned ? "" : "unplanned"}" style="background:${e.color}"></i>`).join("");
      const classes = ["day-cell"];
      if (iso === todayStr) classes.push("today");
      if (iso === state.selectedCalDate) classes.push("selected");
      if (evs.length) classes.push("has-exam");

      const dayStudy = findStudyWeekForDate(new Date(year, month, d));
      if (dayStudy && dayStudy.pending > 0) {
        if (dayStudy.pending >= 5) classes.push("load-high");
        else if (dayStudy.pending >= 3) classes.push("load-med");
        else classes.push("load-low");
      }

      html += `
        <div class="${classes.join(" ")}" data-date="${iso}">
          <span>${d}</span>
          <div class="dots-row">${dots}</div>
        </div>
      `;
    });
  }

  const grid = document.getElementById("calendar-grid");
  grid.innerHTML = html;

  grid.querySelectorAll(".day-cell[data-date]").forEach(cell => {
    cell.addEventListener("click", () => {
      state.selectedCalDate = cell.dataset.date;
      grid.querySelectorAll(".day-cell").forEach(c => c.classList.remove("selected"));
      cell.classList.add("selected");
      renderDayInspector(state.selectedCalDate, eventsMap[state.selectedCalDate] || []);
    });
  });

  if (state.selectedCalDate && state.selectedCalDate.startsWith(`${year}-${String(month + 1).padStart(2, "0")}`)) {
    renderDayInspector(state.selectedCalDate, eventsMap[state.selectedCalDate] || []);
  }
}

function renderDayInspector(isoDate, evs) {
  const inspector = document.getElementById("day-inspector");
  inspector.classList.remove("hidden");

  const eventsHtml = evs.length
    ? `<div class="inspector-events">
        ${evs.map(e => `
          <div class="inspector-ev-row">
            <span><i class="dot" style="background:${e.color}; margin-right:6px;"></i>${e.label}</span>
            <button class="mini-btn" onclick="openEditExamFromCal('${e.examId}')">Modifica</button>
          </div>
        `).join("")}
      </div>`
    : `<div style="color:var(--muted); font-size:0.8rem;">Nessuna prova registrata in questa data.</div>`;

  const dateObj = parseAnyDate(isoDate);
  const studyInfo = dateObj ? findStudyWeekForDate(dateObj) : null;
  const studyFooterHtml = studyInfo
    ? `<div class="inspector-study-bar">
        <span>📚 Sett. ${studyInfo.week}: <strong>${studyInfo.pending}</strong> da fare su ${studyInfo.total}</span>
        <button class="mini-btn" onclick="jumpToStudyWeek('${studyInfo.week}')">Apri settimana ›</button>
      </div>`
    : "";

  inspector.innerHTML = `
    <div class="inspector-head">
      <strong>${formatItDate(isoDate)}</strong>
      <button class="mini-btn ok" onclick="openAddExamFromCal('${isoDate}')">+ Aggiungi prova</button>
    </div>
    ${eventsHtml}
    ${studyFooterHtml}
  `;
}

function jumpToStudyWeek(weekStr) {
  state.activeWeek = weekStr;
  switchTab("tab-study");
  renderStudyView();
}

function openAddExamFromCal(isoDate) {
  if (!state.subjects.length) {
    alert("Crea prima almeno una materia nella sezione 1!");
    switchTab("tab-manage");
    document.getElementById("subj-name").focus();
    return;
  }
  resetExamForm();
  document.getElementById("exam-scritto").value = isoDate;
  switchTab("tab-manage");
  document.getElementById("card-manage-exams").scrollIntoView({ behavior: "smooth", block: "start" });
}

function openEditExamFromCal(examId) {
  switchTab("tab-manage");
  editExam(examId);
  document.getElementById("card-manage-exams").scrollIntoView({ behavior: "smooth", block: "start" });
}

function renderProgress() {
  const container = document.getElementById("progress-overview");
  const labelEl = document.getElementById("progress-section-label");
  const activeSubjects = state.subjects.filter(s => !s.passed);
  if (!activeSubjects.length) {
    container.innerHTML = "";
    labelEl.classList.add("hidden");
    return;
  }
  labelEl.classList.remove("hidden");
  container.innerHTML = activeSubjects.map(subj => {
    const items = state.topics.filter(t => t.subjectId === subj.id);
    const done = items.filter(i => i.done).length;
    const pct = items.length ? Math.round((done / items.length) * 100) : 0;

    return `
      <div class="prog-box">
        <div class="prog-box-head">
          <span>${subj.short}</span>
        </div>
        <div class="prog-box-nums">
          <strong>${pct}%</strong>
          <small>${done}/${items.length} tot.</small>
        </div>
        <div class="bar-bg">
          <div class="bar-fill" style="width:${pct}%; background:${subj.color}"></div>
        </div>
      </div>
    `;
  }).join("");
}

function getAllWeeksSorted() {
  const weekSet = new Set(state.topics.map(t => t.week).filter(Boolean));
  return Array.from(weekSet).sort((a, b) => {
    const ra = parseWeekRange(a);
    const rb = parseWeekRange(b);
    if (ra && rb) return ra.start - rb.start;
    if (ra && !rb) return -1;
    if (!ra && rb) return 1;
    return a.localeCompare(b);
  });
}

function detectCurrentWeek(weeks) {
  if (!weeks.length) return "ALL";
  const now = new Date();
  const active = weeks.find(w => {
    const r = parseWeekRange(w);
    return r && now >= r.start && now <= r.end;
  });
  if (active) return active;

  const upcoming = weeks.find(w => {
    const r = parseWeekRange(w);
    return r && r.start >= now;
  });
  return upcoming || weeks[weeks.length - 1];
}

function toggleTopic(topicId) {
  const item = state.topics.find(t => t.id === topicId);
  if (!item) return;
  item.done = !item.done;
  saveState();
  renderProgress();
  renderStudyView();
  renderCalendar();
  renderHomeWeekWidget();
}

function rescheduleTopicToCurrentWeek(event, topicId) {
  event.stopPropagation();
  const item = state.topics.find(t => t.id === topicId);
  if (!item) return;
  const weeks = getAllWeeksSorted();
  const targetWeek = detectCurrentWeek(weeks) || getCurrentMondaySundayStr();
  item.week = targetWeek === "ALL" ? getCurrentMondaySundayStr() : targetWeek;
  saveState();
  renderAll();
}

function renderTopicCard(item, showWeekBadge = false, allowReschedule = false) {
  return `
    <div class="topic-item ${item.done ? "done" : ""}" onclick="toggleTopic('${item.id}')">
      <div class="checkbox">${item.done ? "✓" : ""}</div>
      <div class="topic-body">
        ${showWeekBadge ? `<span class="backlog-week-tag">Sett. ${item.week}</span>` : ""}
        ${item.missing ? `<span class="tag-missing">Materiale mancante</span>` : ""}
        ${(showWeekBadge || item.missing) ? "<br>" : ""}
        <span class="topic-text">${item.text}</span>
      </div>
      ${allowReschedule ? `<button class="mini-btn" onclick="rescheduleTopicToCurrentWeek(event, '${item.id}')" title="Sposta alla settimana corrente">↪ Sposta</button>` : ""}
    </div>
  `;
}

function renderStudyView() {
  const filtersEl = document.getElementById("week-filters");
  const toolbarEl = document.getElementById("study-toolbar");
  const container = document.getElementById("checklist-container");
  const backlogEl = document.getElementById("backlog-container");

  if (!state.topics.length) {
    filtersEl.innerHTML = "";
    toolbarEl?.classList.add("hidden");
    backlogEl.classList.add("hidden");
    container.innerHTML = `
      <div class="empty-state-box">
        <h3>Piano di studio vuoto</h3>
        <p>Aggiungi i capitoli o gli argomenti settimanali dalla scheda <strong>Gestione</strong>.</p>
        <button class="btn btn-primary" style="margin-top:12px;" onclick="switchTab('tab-manage')">+ Aggiungi Argomenti</button>
      </div>
    `;
    return;
  }

  toolbarEl?.classList.remove("hidden");
  const weeks = getAllWeeksSorted();
  const currentWeek = detectCurrentWeek(weeks);
  if (!state.activeWeek || (state.activeWeek !== "ALL" && !weeks.includes(state.activeWeek))) {
    state.activeWeek = currentWeek;
  }

  filtersEl.innerHTML = weeks.map(w => {
    const isActive = state.activeWeek === w ? "active" : "";
    const isCurrent = w === currentWeek ? "current-week" : "";
    return `<button class="pill ${isActive} ${isCurrent}" data-week="${w}">${w}</button>`;
  }).join("") + `<button class="pill ${state.activeWeek === "ALL" ? "active" : ""}" data-week="ALL">Tutte</button>`;

  filtersEl.querySelectorAll(".pill").forEach(btn => {
    btn.addEventListener("click", () => {
      state.activeWeek = btn.dataset.week;
      renderStudyView();
    });
  });

  const activeBtn = filtersEl.querySelector(".pill.active");
  if (activeBtn) {
    activeBtn.scrollIntoView({ behavior: "smooth", inline: "center", block: "nearest" });
  }

  let mainHtml = "";
  let totalItemsInWeek = 0;

  state.subjects.filter(s => !s.passed).forEach(subj => {
    const allSubjItems = state.topics.filter(t => t.subjectId === subj.id);
    const filtered = state.activeWeek === "ALL"
      ? allSubjItems
      : allSubjItems.filter(it => it.week === state.activeWeek);

    if (!filtered.length) return;
    totalItemsInWeek += filtered.length;

    const visibleItems = state.hideDoneTopics ? filtered.filter(it => !it.done) : filtered;
    const sortedItems = [...visibleItems].sort((a, b) => Number(a.done) - Number(b.done));
    const doneCount = filtered.filter(it => it.done).length;
    const isAllDone = doneCount === filtered.length;
    const scopePrefix = state.activeWeek === "ALL" ? "Tot." : "Sett.";

    if (state.hideDoneTopics && !sortedItems.length) return;

    const linkBtnHtml = subj.link
      ? `<a href="${subj.link}" target="_blank" rel="noopener" class="material-link-btn" onclick="event.stopPropagation()">🔗 Materiali</a>`
      : "";

    mainHtml += `
      <div class="subject-block">
        <div class="subject-header" style="--subj-color:${subj.color}">
          <span>${subj.name}</span>
          <div style="display:flex; align-items:center; gap:6px;">
            ${linkBtnHtml}
            <span class="subject-count ${isAllDone ? "week-done" : ""}">${scopePrefix} ${doneCount}/${filtered.length}${isAllDone ? " ✓" : ""}</span>
          </div>
        </div>
        ${sortedItems.map(it => renderTopicCard(it, state.activeWeek === "ALL", false)).join("")}
      </div>
    `;
  });

  container.innerHTML = mainHtml
    ? mainHtml
    : `<div class="empty-week-box">${totalItemsInWeek > 0 ? "Tutti gli argomenti di questa selezione sono completati! 🎉" : "Nessun argomento pianificato per questa settimana."}</div>`;

  // Sezione Arretrati: solo settimane realmente già concluse prima di oggi
  if (state.activeWeek === "ALL") {
    backlogEl.classList.add("hidden");
    return;
  }

  const todayStart = new Date();
  todayStart.setHours(0, 0, 0, 0);
  const pastWeeks = new Set(weeks.filter(w => {
    const r = parseWeekRange(w);
    return r && r.end < todayStart;
  }));

  let backlogHtml = "";
  let backlogCount = 0;

  if (pastWeeks.size > 0) {
    state.subjects.filter(s => !s.passed).forEach(subj => {
      const overdue = state.topics.filter(
        it => it.subjectId === subj.id && !it.done && pastWeeks.has(it.week)
      );
      if (!overdue.length) return;
      backlogCount += overdue.length;

      backlogHtml += `
        <div class="subject-block">
          <div class="subject-header" style="--subj-color:${subj.color}">
            <span>${subj.name}</span>
            <span class="subject-count">${overdue.length} da recuperare</span>
          </div>
          ${overdue.map(it => renderTopicCard(it, true, true)).join("")}
        </div>
      `;
    });
  }

  if (backlogCount > 0) {
    backlogEl.classList.remove("hidden");
    backlogEl.innerHTML = `
      <div class="backlog-header">
        <span class="backlog-title">⚠️ Arretrati da recuperare</span>
        <span class="backlog-badge">${backlogCount}</span>
      </div>
      ${backlogHtml}
    `;
  } else {
    backlogEl.classList.add("hidden");
  }
}

/* --- TAB 3: ESAMI, PARZIALI, PROGETTI & LIBRETTO --- */
function renderLibrettoSummary() {
  const el = document.getElementById("libretto-summary");
  const totalCfu = state.subjects.reduce((acc, s) => acc + (Number(s.cfu) || 0), 0);
  const passedSubjs = state.subjects.filter(s => s.passed);
  const earnedCfu = passedSubjs.reduce((acc, s) => acc + (Number(s.cfu) || 0), 0);

  let weightedSum = 0;
  let gradedCfu = 0;
  passedSubjs.forEach(s => {
    const numGrade = s.grade === "30L" ? 30 : Number(s.grade);
    const cfu = Number(s.cfu) || 0;
    if (numGrade >= 18 && cfu > 0) {
      weightedSum += numGrade * cfu;
      gradedCfu += cfu;
    }
  });
  const avg = gradedCfu > 0 ? (weightedSum / gradedCfu).toFixed(2) : "-";

  if (!totalCfu && !passedSubjs.length) {
    el.classList.add("hidden");
    return;
  }

  el.classList.remove("hidden");
  el.innerHTML = `
    <div class="lib-stat">
      <span>Superati</span>
      <strong>${passedSubjs.length}/${state.subjects.length}</strong>
    </div>
    <div class="lib-stat">
      <span>CFU Acquisiti</span>
      <strong>${earnedCfu}${totalCfu ? `/${totalCfu}` : ""}</strong>
    </div>
    <div class="lib-stat">
      <span>Media Pond.</span>
      <strong>${avg}</strong>
    </div>
  `;
}

function renderAllDates() {
  renderLibrettoSummary();

  const filtersEl = document.getElementById("dates-subject-filters");
  const container = document.getElementById("all-dates-container");

  filtersEl.innerHTML = `<button class="pill ${state.datesSubjectFilter === "ALL" ? "active" : ""}" data-subj="ALL">Tutte (${state.exams.length})</button>` +
    state.subjects.map(s => {
      const count = state.exams.filter(e => e.subjectId === s.id).length;
      return `<button class="pill ${state.datesSubjectFilter === s.id ? "active" : ""}" data-subj="${s.id}">${s.short} (${count})</button>`;
    }).join("");

  filtersEl.querySelectorAll(".pill").forEach(btn => {
    btn.addEventListener("click", () => {
      state.datesSubjectFilter = btn.dataset.subj;
      renderAllDates();
    });
  });

  const filtered = state.datesSubjectFilter === "ALL"
    ? state.exams
    : state.exams.filter(e => e.subjectId === state.datesSubjectFilter);

  if (!filtered.length) {
    container.innerHTML = `<div class="empty-state-box">Nessuna prova trovata per questa selezione.</div>`;
    return;
  }

  const sorted = [...filtered].sort((a, b) => daysUntil(getPrimaryExamDate(a)) - daysUntil(getPrimaryExamDate(b)));
  container.innerHTML = sorted.map(ex => renderExamCardHtml(ex, { showInteractiveActions: true })).join("");
}

/* --- ESPORTAZIONE CALENDARIO .ICS --- */
function exportExamsIcs() {
  const activeExams = state.exams.filter(ex => !getSubject(ex.subjectId).passed);
  if (!activeExams.length) {
    alert("Non ci sono prove attive da esportare.");
    return;
  }

  const pad = n => String(n).padStart(2, "0");
  const toIcsDate = iso => iso.replace(/-/g, "");
  const nextDayIcs = iso => {
    const d = parseAnyDate(iso);
    if (!d) return "";
    d.setDate(d.getDate() + 1);
    return `${d.getFullYear()}${pad(d.getMonth() + 1)}${pad(d.getDate())}`;
  };
  const esc = str => String(str || "").replace(/,/g, "\\,").replace(/;/g, "\\;").replace(/\n/g, "\\n");

  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    "PRODID:-//Exam Hub//UniTN//IT",
    "CALSCALE:GREGORIAN"
  ];

  const stamp = new Date().toISOString().replace(/[-:]/g, "").split(".")[0] + "Z";

  const addEvent = (uidSuffix, dateIso, timeStr, summary, location, desc) => {
    if (!dateIso) return;
    lines.push("BEGIN:VEVENT");
    lines.push(`UID:examhub-${uidSuffix}@examhub.local`);
    lines.push(`DTSTAMP:${stamp}`);

    if (timeStr && /^\d{2}:\d{2}$/.test(timeStr)) {
      const [hh, mm] = timeStr.split(":").map(Number);
      const startDt = `${toIcsDate(dateIso)}T${pad(hh)}${pad(mm)}00`;
      const endH = (hh + 2) % 24;
      const endDt = `${toIcsDate(dateIso)}T${pad(endH)}${pad(mm)}00`;
      lines.push(`DTSTART:${startDt}`);
      lines.push(`DTEND:${endDt}`);
    } else {
      lines.push(`DTSTART;VALUE=DATE:${toIcsDate(dateIso)}`);
      lines.push(`DTEND;VALUE=DATE:${nextDayIcs(dateIso)}`);
    }

    lines.push(`SUMMARY:${esc(summary)}`);
    if (location) lines.push(`LOCATION:${esc(location)}`);
    if (desc) lines.push(`DESCRIPTION:${esc(desc)}`);
    lines.push("BEGIN:VALARM", "TRIGGER:-P1D", "ACTION:DISPLAY", `DESCRIPTION:Promemoria: ${esc(summary)}`, "END:VALARM");
    lines.push("END:VEVENT");
  };

  activeExams.forEach(ex => {
    const s = getSubject(ex.subjectId);
    const titleBadge = formatExamTitleBadge(ex);
    const weightTxt = ex.weight ? ` (Peso ${ex.weight}%)` : "";
    const statusTxt = ex.planned ? "Prova pianificata" : "Appello alternativo";
    const desc = [statusTxt, ex.note].filter(Boolean).join(" - ");

    if (ex.scritto && ex.mode !== "solo_orale") {
      const prefix = String(ex.label).toLowerCase().includes("progetto") ? "Consegna" : "Scritto";
      addEvent(`${ex.id}-scr`, ex.scritto, ex.time, `${prefix} ${s.name} — ${titleBadge}${weightTxt}`, ex.location, desc);
    }
    if (ex.orale && ex.mode !== "solo_scritto") {
      const prefix = String(ex.label).toLowerCase().includes("progetto") ? "Discussione" : "Orale";
      const timeToUse = ex.mode === "solo_orale" ? ex.time : "";
      addEvent(`${ex.id}-ora`, ex.orale, timeToUse, `${prefix} ${s.name} — ${titleBadge}${weightTxt}`, ex.location, desc);
    }
  });

  lines.push("END:VCALENDAR");

  const blob = new Blob([lines.join("\r\n")], { type: "text/calendar;charset=utf-8" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "esami-universita.ics";
  a.click();
  URL.revokeObjectURL(url);
}

/* --- TAB 4: FUNZIONI DI GESTIONE & CRUD --- */
function renderManageTab() {
  const subjOptions = state.subjects.length
    ? state.subjects.map(s => `<option value="${s.id}">${s.name}</option>`).join("")
    : `<option value="">-- Crea prima una materia --</option>`;
  document.getElementById("exam-subject").innerHTML = subjOptions;
  document.getElementById("topic-subject").innerHTML = subjOptions;

  const weekInput = document.getElementById("topic-week");
  if (weekInput && !weekInput.value && !document.getElementById("topic-edit-id").value) {
    weekInput.value = getCurrentMondaySundayStr();
  }

  const filterSelect = document.getElementById("manage-topic-filter");
  const currentFilter = filterSelect.value || "ALL";
  filterSelect.innerHTML = `<option value="ALL">Tutte le materie (${state.topics.length})</option>` +
    state.subjects.map(s => `<option value="${s.id}">${s.name}</option>`).join("");
  filterSelect.value = currentFilter;

  const weeks = getAllWeeksSorted();
  document.getElementById("existing-weeks-list").innerHTML = weeks.map(w => `<option value="${w}">`).join("");

  document.getElementById("manage-subjects-list").innerHTML = state.subjects.map(s => `
    <div class="manage-item">
      <div class="manage-item-info">
        <i class="dot" style="background:${s.color}; width:10px; height:10px; flex-shrink:0;"></i>
        <span class="manage-item-text">
          <strong>${s.name}</strong> (${s.short})
          ${s.cfu ? `<span style="color:var(--muted);"> • ${s.cfu} CFU</span>` : ""}
          ${s.passed ? `<span class="badge passed-subj" style="margin-left:4px;">✓ ${s.grade || "Idoneo"}</span>` : ""}
        </span>
      </div>
      <div class="manage-actions">
        <button class="mini-btn" onclick="editSubject('${s.id}')">Modifica</button>
        <button class="mini-btn del" onclick="deleteSubject('${s.id}')">Elimina</button>
      </div>
    </div>
  `).join("");

  document.getElementById("manage-exams-list").innerHTML = state.exams.map(ex => {
    const s = getSubject(ex.subjectId);
    const mainDate = getPrimaryExamDate(ex);
    const titleBadge = formatExamTitleBadge(ex);
    const weightTxt = ex.weight ? ` (${ex.weight}%)` : "";
    const extra = [ex.time, ex.location].filter(Boolean).join(" • ");
    return `
      <div class="manage-item">
        <div class="manage-item-info">
          <i class="dot ${ex.planned ? "" : "unplanned"}" style="background:${s.color}; width:10px; height:10px; flex-shrink:0;"></i>
          <span class="manage-item-text">
            <strong>${s.short}</strong> • ${titleBadge}${weightTxt} (${formatItDate(mainDate)})
            ${extra ? `<span style="color:var(--muted);"> — ${extra}</span>` : ""}
          </span>
        </div>
        <div class="manage-actions">
          <button class="mini-btn ${ex.planned ? "ok" : ""}" onclick="toggleExamPlanned('${ex.id}')" title="Attiva/Disattiva Pianificato">
            ${ex.planned ? "✓ Vado" : "Opzionale"}
          </button>
          <button class="mini-btn" onclick="duplicateExam('${ex.id}')" title="Duplica prova">📋</button>
          <button class="mini-btn" onclick="editExam('${ex.id}')">Modifica</button>
          <button class="mini-btn del" onclick="deleteExam('${ex.id}')">✕</button>
        </div>
      </div>
    `;
  }).join("");

  renderManageTopicsList();
}

function renderManageTopicsList() {
  const filterVal = document.getElementById("manage-topic-filter").value || "ALL";
  const filtered = filterVal === "ALL"
    ? state.topics
    : state.topics.filter(t => t.subjectId === filterVal);

  document.getElementById("manage-topics-list").innerHTML = filtered.map(t => {
    const s = getSubject(t.subjectId);
    return `
      <div class="manage-item">
        <div class="manage-item-info">
          <i class="dot" style="background:${s.color}; width:8px; height:8px; flex-shrink:0;"></i>
          ${t.missing ? `<span class="mini-tag-miss">Manca mat.</span>` : ""}
          <span class="manage-item-text">[${t.week}] ${t.text}</span>
        </div>
        <div class="manage-actions">
          <button class="mini-btn" onclick="editTopic('${t.id}')">Modifica</button>
          <button class="mini-btn del" onclick="deleteTopic('${t.id}')">✕</button>
        </div>
      </div>
    `;
  }).join("");
}

function editSubject(id) {
  const s = state.subjects.find(x => x.id === id);
  if (!s) return;
  document.getElementById("subj-edit-id").value = s.id;
  document.getElementById("subj-name").value = s.name;
  document.getElementById("subj-short").value = s.short;
  document.getElementById("subj-cfu").value = s.cfu || "";
  document.getElementById("subj-link").value = s.link || "";
  document.getElementById("subj-passed").checked = Boolean(s.passed);
  document.getElementById("subj-grade-wrap").classList.toggle("hidden", !s.passed);
  document.getElementById("subj-grade").value = s.grade || "";
  document.getElementById("subj-custom-color").value = s.color;
  document.getElementById("btn-save-subj").textContent = "Aggiorna";
  document.getElementById("btn-cancel-subj").classList.remove("hidden");
  document.getElementById("card-manage-subjects").scrollIntoView({ behavior: "smooth", block: "start" });
}

function resetSubjectForm() {
  document.getElementById("form-subject").reset();
  document.getElementById("subj-edit-id").value = "";
  document.getElementById("subj-grade-wrap").classList.add("hidden");
  document.getElementById("btn-save-subj").textContent = "Aggiungi";
  document.getElementById("btn-cancel-subj").classList.add("hidden");
}

function deleteSubject(id) {
  if (!confirm("Eliminare questa materia e tutti i suoi appelli/argomenti collegati?")) return;
  state.subjects = state.subjects.filter(s => s.id !== id);
  state.exams = state.exams.filter(e => e.subjectId !== id);
  state.topics = state.topics.filter(t => t.subjectId !== id);
  saveState();
  renderAll();
}

function duplicateExam(id) {
  const ex = state.exams.find(x => x.id === id);
  if (!ex) return;
  const copy = {
    ...structuredClone(ex),
    id: uid("ex"),
    result: ""
  };
  state.exams.push(copy);
  saveState();
  renderAll();
  editExam(copy.id);
  document.getElementById("card-manage-exams").scrollIntoView({ behavior: "smooth", block: "start" });
}

function editExam(id) {
  const ex = state.exams.find(x => x.id === id);
  if (!ex) return;
  document.getElementById("exam-edit-id").value = ex.id;
  document.getElementById("exam-subject").value = ex.subjectId;
  const labelSelect = document.getElementById("exam-label");
  if (!Array.from(labelSelect.options).some(o => o.value === ex.label)) {
    labelSelect.add(new Option(ex.label, ex.label));
  }
  labelSelect.value = ex.label;
  document.getElementById("exam-module").value = ex.module || "";
  document.getElementById("exam-weight").value = ex.weight || "";
  document.getElementById("exam-mode").value = ex.mode || "scritto_orale";
  syncExamFormVisibility();
  document.getElementById("exam-scritto").value = ex.scritto || "";
  document.getElementById("exam-orale").value = ex.orale || "";
  document.getElementById("exam-time").value = ex.time || "";
  document.getElementById("exam-location").value = ex.location || "";
  document.getElementById("exam-planned").checked = ex.planned;
  document.getElementById("exam-note").value = ex.note || "";
  document.getElementById("btn-save-exam").textContent = "Aggiorna Prova";
  document.getElementById("btn-cancel-exam").classList.remove("hidden");
}

function resetExamForm() {
  document.getElementById("form-exam").reset();
  document.getElementById("exam-edit-id").value = "";
  document.getElementById("exam-label").value = "1° Appello";
  document.getElementById("exam-module").value = "";
  document.getElementById("exam-mode").value = "scritto_orale";
  syncExamFormVisibility();
  document.getElementById("exam-planned").checked = true;
  document.getElementById("btn-save-exam").textContent = "Salva Prova";
  document.getElementById("btn-cancel-exam").classList.add("hidden");
}

function deleteExam(id) {
  state.exams = state.exams.filter(e => e.id !== id);
  saveState();
  renderAll();
}

function editTopic(id) {
  const t = state.topics.find(x => x.id === id);
  if (!t) return;
  document.getElementById("topic-edit-id").value = t.id;
  document.getElementById("topic-subject").value = t.subjectId;
  document.getElementById("topic-week").value = t.week;
  document.getElementById("topic-lines").value = t.text;
  document.getElementById("topic-missing").checked = Boolean(t.missing);
  document.getElementById("btn-save-topic").textContent = "Aggiorna Voce";
  document.getElementById("btn-cancel-topic").classList.remove("hidden");
  document.getElementById("card-manage-topics").scrollIntoView({ behavior: "smooth", block: "start" });
}

function resetTopicForm() {
  document.getElementById("form-topic").reset();
  document.getElementById("topic-edit-id").value = "";
  document.getElementById("topic-week").value = getCurrentMondaySundayStr();
  document.getElementById("btn-save-topic").textContent = "Aggiungi Argomenti";
  document.getElementById("btn-cancel-topic").classList.add("hidden");
}

function deleteTopic(id) {
  state.topics = state.topics.filter(t => t.id !== id);
  saveState();
  renderAll();
}

/* --- EXPORT / IMPORT JSON --- */
function exportJson() {
  const payload = JSON.stringify({
    app: "Exam Hub",
    version: 6,
    subjects: state.subjects,
    exams: state.exams,
    topics: state.topics
  }, null, 2);

  if (navigator.clipboard) {
    navigator.clipboard.writeText(payload).catch(() => {});
  }

  const blob = new Blob([payload], { type: "application/json" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = "exam-hub-config.json";
  a.click();
  URL.revokeObjectURL(url);
  alert("Configurazione JSON copiata negli appunti e scaricata!");
}

function importJsonString(rawText) {
  try {
    const parsed = JSON.parse(rawText.trim());
    if (!Array.isArray(parsed.subjects) || !Array.isArray(parsed.exams)) {
      throw new Error("Formato non valido");
    }
    state.subjects = parsed.subjects.map(normalizeSubject);
    state.exams = parsed.exams.map(normalizeExam);
    state.topics = Array.isArray(parsed.topics) ? parsed.topics : [];
    state.activeWeek = null;
    autoPositionCalendar();
    saveState();
    document.getElementById("import-textarea").value = "";
    document.getElementById("import-box").classList.add("hidden");
    renderAll();
    switchTab("tab-calendar");
  } catch (err) {
    alert("Errore nell'importazione: assicurati di aver incollato un JSON valido esportato dall'app.");
  }
}