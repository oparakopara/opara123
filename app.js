const routes = [
  {
    id: "gniezdziska-kielce",
    from: "Gnieździska",
    to: "Kielce",
    schedules: {
      week: ["4:35","5:40","5:55","6:20","7:00","7:50","8:40","9:40","10:40","11:20","12:20","12:45","13:55","14:15","14:45","15:45","16:40","17:20","19:20","20:45"],
      sat: ["5:20","7:05","9:15","14:00","16:05","18:05"],
      sun: ["5:50","8:05","10:15","13:10","15:15","17:40"]
    }
  },
  {
    id: "kielce-gniezdziska",
    from: "Kielce",
    to: "Gnieździska",
    schedules: {
      week: ["6:40","7:35","8:40","9:50","11:00","12:10","12:50","13:35","14:15","14:55","15:30","16:10","16:50","17:45","18:30","20:10","22:25"],
      sat: ["6:25","8:10","10:30","14:45","17:15","19:05"],
      sun: ["7:15","9:00","11:45","14:10","16:10","19:05"]
    }
  }
];

const stopOptions = [...new Set(routes.flatMap((route) => [route.from, route.to]))];
const tabLabels = {
  week: "Poniedziałek - Piątek",
  sat: "Sobota",
  sun: "Niedziela / Święta"
};

let currentTab = "week";
let nextDeparturesExpanded = false;

function toMin(t) {
  const [h, m] = t.split(":").map(Number);
  return h * 60 + m;
}

function normalizeText(value) {
  return value
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z0-9]/g, "")
    .trim();
}

function scoreSuggestion(query, option) {
  const q = normalizeText(query);
  const target = normalizeText(option);

  if (!q) return 1;
  if (target === q) return 200;
  if (target.startsWith(q)) return 140 - (target.length - q.length);
  if (target.includes(q)) return 110 - target.indexOf(q);

  let score = 0;
  let pointer = 0;

  for (const char of q) {
    const foundAt = target.indexOf(char, pointer);
    if (foundAt === -1) return 0;
    score += foundAt === pointer ? 14 : 8;
    pointer = foundAt + 1;
  }

  score -= Math.max(0, target.length - q.length);
  return score;
}

function getSuggestions(query) {
  return stopOptions
    .map((option) => ({ option, score: scoreSuggestion(query, option) }))
    .filter((item) => item.score > 0)
    .sort((a, b) => b.score - a.score)
    .map((item) => item.option)
    .slice(0, 6);
}

function renderSuggestions(inputId, boxId) {
  const input = document.getElementById(inputId);
  const box = document.getElementById(boxId);
  const matches = getSuggestions(input.value);

  if (!input.value.trim() || matches.length === 0) {
    box.classList.add("hidden");
    box.innerHTML = "";
    return;
  }

  box.innerHTML = matches
    .map((option) => `<button type="button" class="suggestion-item block w-full px-4 py-3 text-left text-sm transition hover:bg-blue-50 dark:hover:bg-slate-800">${option}</button>`)
    .join("");
  box.classList.remove("hidden");

  box.querySelectorAll(".suggestion-item").forEach((button) => {
    button.addEventListener("mousedown", (event) => {
      event.preventDefault();
      input.value = button.textContent;
      box.classList.add("hidden");
      search();
    });
  });
}

function findRoute(from, to) {
  const start = normalizeText(from);
  const end = normalizeText(to);
  return routes.find((route) =>
    normalizeText(route.from) === start && normalizeText(route.to) === end
  ) || null;
}

function detectInitialTab() {
  const day = new Date().getDay();
  if (day >= 1 && day <= 5) return "week";
  if (day === 6) return "sat";
  return "sun";
}

function getNextTabForSearch(tab) {
  if (tab === "sat") return "sun";
  if (tab === "sun") return "week";
  return "week";
}

function getNextScheduleDate(tab) {
  const date = new Date();
  date.setHours(0, 0, 0, 0);

  for (let i = 1; i <= 8; i += 1) {
    const candidate = new Date(date);
    candidate.setDate(date.getDate() + i);
    const day = candidate.getDay();
    const candidateTab = day >= 1 && day <= 5 ? "week" : day === 6 ? "sat" : "sun";
    if (candidateTab === tab) {
      return candidate;
    }
  }

  return null;
}

function formatNextScheduleLabel(tab) {
  const date = getNextScheduleDate(tab);
  if (!date) return tabLabels[tab];
  return date.toLocaleDateString("pl-PL", {
    weekday: "long",
    day: "numeric",
    month: "long"
  });
}

function getNextAvailableTrip(route, fromTime, startTab = currentTab) {
  const sameDay = route.schedules[startTab].find((t) => toMin(t) >= fromTime);
  if (sameDay) {
    return {
      tab: startTab,
      time: sameDay,
      sameDay: true
    };
  }

  const nextTab = getNextTabForSearch(startTab);
  return {
    tab: nextTab,
    time: route.schedules[nextTab][0],
    sameDay: false
  };
}

function updateNextBus(cur) {
  const candidates = [];
  const preview = document.getElementById("nextRoutesPreview");

  routes.forEach((route) => {
    const nextTime = route.schedules[currentTab].find((t) => toMin(t) >= cur);
    if (nextTime) {
      candidates.push({ route, time: nextTime, minutes: toMin(nextTime) });
    }
  });

  preview.innerHTML = routes
    .map((route) => `${route.from} -> ${route.to}`)
    .join(" • ");

  if (candidates.length) {
    candidates.sort((a, b) => a.minutes - b.minutes);
    const best = candidates[0];
    document.getElementById("nextBus").innerText = `${best.route.from} -> ${best.route.to} o ${best.time}`;
    document.getElementById("nextInfo").innerText = `Rozkład: ${tabLabels[currentTab]}`;
    document.getElementById("nextDeparturesList").innerHTML = routes
      .map((route) => {
        const times = route.schedules[currentTab];
        const highlighted = times.find((time) => toMin(time) >= cur) || times[0];
        const chips = times
          .map((time) => {
            const active = time === highlighted;
            return `<span class="rounded-full px-3 py-1 text-xs font-semibold ${active ? "bg-white text-blue-700" : "bg-white/10 text-white"}">${time}</span>`;
          })
          .join("");

        return `<div class="rounded-2xl bg-white/10 px-3 py-3">
          <div class="font-semibold">${route.from} -> ${route.to}</div>
          <div class="mt-1 text-sm text-blue-100">Najbliższy kurs: ${highlighted}</div>
          <div class="mt-3 flex flex-wrap gap-2">${chips}</div>
        </div>`;
      })
      .join("");
    return;
  }

  document.getElementById("nextBus").innerText = "Dziś już nic nie jedzie";
  document.getElementById("nextInfo").innerText = "Wyszukiwarka pokaże pierwszy kurs kolejnego dnia z rozkładu.";
  document.getElementById("nextDeparturesList").innerHTML = routes
    .map((route) => {
      const firstTime = route.schedules[currentTab][0];
      return `<div class="rounded-2xl bg-white/10 px-3 py-3">
        <div class="font-semibold">${route.from} -> ${route.to}</div>
        <div class="mt-1 text-sm text-blue-100">Pierwszy kurs w tej zakładce: ${firstTime}</div>
        <div class="mt-3 flex flex-wrap gap-2">${route.schedules[currentTab].map((time) => `<span class="rounded-full bg-white/10 px-3 py-1 text-xs font-semibold text-white">${time}</span>`).join("")}</div>
      </div>`;
    })
    .join("");
}

function toggleNextDepartures() {
  nextDeparturesExpanded = !nextDeparturesExpanded;
  document.getElementById("nextDeparturesPanel").classList.toggle("hidden", !nextDeparturesExpanded);
  document.getElementById("nextDeparturesToggleLabel").innerText = nextDeparturesExpanded ? "Zwiń" : "Rozwiń";
}

function render() {
  const now = new Date();
  const cur = now.getHours() * 60 + now.getMinutes();
  updateNextBus(cur);
}

function setActiveTabButton(tab, btn) {
  document.querySelectorAll(".tabBtn").forEach((button) => {
    button.classList.remove("bg-blue-600", "text-white");
    button.classList.add("bg-slate-200", "dark:bg-slate-800");
  });

  btn.classList.remove("bg-slate-200", "dark:bg-slate-800");
  btn.classList.add("bg-blue-600", "text-white");
}

function showTab(tab, btn) {
  currentTab = tab;
  setActiveTabButton(tab, btn);
  render();
  if (document.getElementById("from").value || document.getElementById("to").value || document.getElementById("time").value) {
    search();
  }
}

function useCurrentTime() {
  const now = new Date();
  const formatted = `${String(now.getHours()).padStart(2, "0")}:${String(now.getMinutes()).padStart(2, "0")}`;
  document.getElementById("time").value = formatted;
  search();
}

function swapStops() {
  const from = document.getElementById("from");
  const to = document.getElementById("to");
  const temp = from.value;
  from.value = to.value;
  to.value = temp;
  search();
}

function setQuickTime(value) {
  document.getElementById("time").value = value;
  search();
}

function renderQuickTimes() {
  const quickTimes = ["06:00", "07:00", "08:00", "12:00", "15:00", "18:00", "20:00"];
  const container = document.getElementById("quickTimes");
  container.innerHTML = quickTimes
    .map((time) => `<button type="button" class="rounded-full bg-slate-200 px-3 py-2 text-sm font-semibold transition hover:bg-slate-300 dark:bg-slate-800 dark:hover:bg-slate-700" data-time="${time}">${time}</button>`)
    .join("");

  container.querySelectorAll("button").forEach((button) => {
    button.addEventListener("click", () => setQuickTime(button.dataset.time));
  });
}

function search() {
  const from = document.getElementById("from").value.trim();
  const to = document.getElementById("to").value.trim();
  const time = document.getElementById("time").value;
  const result = document.getElementById("result");

  if (!from || !to || !time) {
    result.className = "mt-5 rounded-3xl border border-amber-200 bg-amber-50 px-4 py-4 text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/40 dark:text-amber-200";
    result.innerHTML = "Uzupełnij skąd, dokąd i godzinę, a od razu policzymy najbliższy kurs.";
    return;
  }

  const route = findRoute(from, to);
  if (!route) {
    const hints = getSuggestions(from).concat(getSuggestions(to)).filter((value, index, arr) => arr.indexOf(value) === index).slice(0, 3);
    result.className = "mt-5 rounded-3xl border border-red-200 bg-red-50 px-4 py-4 text-red-800 dark:border-red-900/60 dark:bg-red-950/40 dark:text-red-200";
    result.innerHTML = `Tej trasy nie rozpoznaję. Spróbuj jednej z nazw: <strong>${hints.join(", ") || stopOptions.join(", ")}</strong>.`;
    return;
  }

  const requested = toMin(time);
  const sameDayTimes = route.schedules[currentTab].filter((t) => toMin(t) >= requested).slice(0, 3);

  if (sameDayTimes.length) {
    result.className = "mt-5 rounded-3xl border border-emerald-200 bg-emerald-50 px-4 py-4 text-emerald-900 dark:border-emerald-900/60 dark:bg-emerald-950/40 dark:text-emerald-100";
    result.innerHTML = `
      <div class="text-xs uppercase tracking-[0.18em] opacity-70">Wynik wyszukiwania</div>
      <div class="mt-2 text-xl font-black">${route.from} -> ${route.to}</div>
      <div class="mt-2">Najbliższe kursy: <strong>${sameDayTimes.join(", ")}</strong></div>
      <div class="mt-2 text-sm opacity-80">Dzień rozkładu: ${tabLabels[currentTab]}.</div>
    `;
    return;
  }

  const fallback = getNextAvailableTrip(route, requested, currentTab);
  result.className = "mt-5 rounded-3xl border border-blue-200 bg-blue-50 px-4 py-4 text-blue-900 dark:border-blue-900/60 dark:bg-blue-950/40 dark:text-blue-100";
  result.innerHTML = `
    <div class="text-xs uppercase tracking-[0.18em] opacity-70">Brak kursu tego dnia</div>
    <div class="mt-2 text-xl font-black">${route.from} -> ${route.to}</div>
    <div class="mt-2">Po godzinie <strong>${time}</strong> nie ma już kursu w zakładce <strong>${tabLabels[currentTab]}</strong>.</div>
    <div class="mt-2">Najbliższy kurs kolejnego dnia z rozkładu: <strong>${fallback.time}</strong> (${tabLabels[fallback.tab]}).</div>
    <div class="mt-2 text-sm opacity-80">Orientacyjnie: ${formatNextScheduleLabel(fallback.tab)}.</div>
  `;
}

function updateClock() {
  const now = new Date();
  document.getElementById("clock").innerText = now.toLocaleTimeString("pl-PL", {
    hour: "2-digit",
    minute: "2-digit",
    second: "2-digit"
  });
  document.getElementById("todayLabel").innerText = now.toLocaleDateString("pl-PL", {
    weekday: "long",
    day: "numeric",
    month: "long"
  });
}

function applySavedTheme() {
  const savedTheme = localStorage.getItem("oparka-theme");
  if (savedTheme === "dark") {
    document.documentElement.classList.add("dark");
  }
  updateThemeButton();
}

function updateThemeButton() {
  const dark = document.documentElement.classList.contains("dark");
  document.getElementById("themeToggle").innerText = dark ? "Tryb dzienny" : "Tryb nocny";
}

function toggleTheme() {
  document.documentElement.classList.toggle("dark");
  const dark = document.documentElement.classList.contains("dark");
  localStorage.setItem("oparka-theme", dark ? "dark" : "light");
  updateThemeButton();
}

function bindSuggestionInput(inputId, boxId) {
  const input = document.getElementById(inputId);
  input.addEventListener("input", () => renderSuggestions(inputId, boxId));
  input.addEventListener("focus", () => renderSuggestions(inputId, boxId));
  input.addEventListener("blur", () => {
    setTimeout(() => document.getElementById(boxId).classList.add("hidden"), 120);
  });
}

function bindLiveSearch() {
  ["from", "to", "time"].forEach((id) => {
    document.getElementById(id).addEventListener("change", search);
  });
}

applySavedTheme();
renderQuickTimes();
bindSuggestionInput("from", "fromSuggestions");
bindSuggestionInput("to", "toSuggestions");
bindLiveSearch();
updateClock();
setInterval(updateClock, 1000);

const initialTab = detectInitialTab();
const initialBtn = document.querySelector(`[onclick="showTab('${initialTab}', this)"]`);
currentTab = initialTab;
setActiveTabButton(initialTab, initialBtn);
render();
