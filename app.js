const ZONES = [
  { id: "z01", name: "Zone 01 — Colombo / Gampaha / Kalutara", lat: 6.9271, lng: 79.8612 },
  { id: "z02", name: "Zone 02 — Jaffna / Nallur", lat: 9.6615, lng: 80.0255 },
  { id: "z03", name: "Zone 03 — Mullaitivu / Kilinochchi", lat: 9.2671, lng: 80.8142 },
  { id: "z04", name: "Zone 04 — Mannar / Vavuniya", lat: 8.7542, lng: 80.4982 },
  { id: "z05", name: "Zone 05 — Anuradhapura / Polonnaruwa", lat: 8.3114, lng: 80.4037 },
  { id: "z06", name: "Zone 06 — Kurunegala / Puttalam", lat: 7.4863, lng: 80.3623 },
  { id: "z07", name: "Zone 07 — Kandy / Matale / Nuwara Eliya", lat: 7.2906, lng: 80.6337 },
  { id: "z08", name: "Zone 08 — Batticaloa / Ampara", lat: 7.7310, lng: 81.6747 },
  { id: "z09", name: "Zone 09 — Trincomalee", lat: 8.5874, lng: 81.2152 },
  { id: "z10", name: "Zone 10 — Badulla / Monaragala", lat: 6.9934, lng: 81.0550 },
  { id: "z11", name: "Zone 11 — Ratnapura / Kegalle", lat: 6.7056, lng: 80.3847 },
  { id: "z12", name: "Zone 12 — Galle / Matara", lat: 6.0535, lng: 80.2210 },
  { id: "z13", name: "Zone 13 — Hambantota", lat: 6.1429, lng: 81.1212 }
];

const DEFAULT_PRAYER_SOUNDS = {
  Fajr: "audio/fajr-adhan.mp3",
  Dhuhr: "audio/standard-adhan.mp3",
  Asr: "audio/standard-adhan.mp3",
  Maghrib: "audio/standard-adhan.mp3",
  Isha: "audio/standard-adhan.mp3"
};

function rad(d) { return (d * Math.PI) / 180; }
function deg(r) { return (r * 180) / Math.PI; }
function fixHour(a) { return ((a % 24) + 24) % 24; }

function julianDate(year, month, day) {
  if (month <= 2) { year -= 1; month += 12; }
  const A = Math.floor(year / 100);
  const B = 2 - A + Math.floor(A / 4);
  return Math.floor(365.25 * (year + 4716)) + Math.floor(30.6001 * (month + 1)) + day + B - 1524.5;
}

function sunPosition(jd) {
  const D = jd - 2451545.0;
  const g = (357.529 + 0.98560028 * D) % 360;
  const q = (280.459 + 0.98564736 * D) % 360;
  const L = (q + 1.915 * Math.sin(rad(g)) + 0.020 * Math.sin(rad(2 * g))) % 360;
  const e = 23.439 - 0.00000036 * D;
  const RA = deg(Math.atan2(Math.cos(rad(e)) * Math.sin(rad(L)), Math.cos(rad(L)))) / 15;
  const d = deg(Math.asin(Math.sin(rad(e)) * Math.sin(rad(L))));
  const eqt = q / 15 - fixHour(RA);
  return { decl: d, eqt };
}

function hourAngle(lat, decl, angle) {
  const val = (-Math.sin(rad(angle)) - Math.sin(rad(lat)) * Math.sin(rad(decl))) /
              (Math.cos(rad(lat)) * Math.cos(rad(decl)));
  return deg(Math.acos(Math.max(-1, Math.min(1, val)))) / 15;
}

function asrHourAngle(lat, decl, factor = 1) {
  const angle = -deg(Math.atan(1 / (factor + Math.tan(Math.abs(rad(lat - decl))))));
  return hourAngle(lat, decl, angle);
}

function formatHHMM(h) {
  const fixed = fixHour(h);
  let hrs = Math.floor(fixed);
  let mins = Math.round((fixed - hrs) * 60);
  if (mins === 60) { hrs = (hrs + 1) % 24; mins = 0; }
  return `${String(hrs).padStart(2, "0")}:${String(mins).padStart(2, "0")}`;
}

function calculatePrayers(date, lat, lng) {
  const tz = 5.5;
  const jd = julianDate(date.getFullYear(), date.getMonth() + 1, date.getDate()) - lng / (15 * 24);
  const { decl, eqt } = sunPosition(jd + 0.5);
  const dhuhr = fixHour(12 + tz - lng / 15 - eqt);

  return {
    Fajr: formatHHMM(dhuhr - hourAngle(lat, decl, 18)),
    Dhuhr: formatHHMM(dhuhr),
    Asr: formatHHMM(dhuhr + asrHourAngle(lat, decl, 1)),
    Maghrib: formatHHMM(dhuhr + hourAngle(lat, decl, 0.833)),
    Isha: formatHHMM(dhuhr + hourAngle(lat, decl, 18))
  };
}

function toMinutes(hhmm) {
  const [h, m] = hhmm.split(":").map(Number);
  return h * 60 + m;
}

const zoneSelect = document.getElementById("zoneSelect");
const adhanToggle = document.getElementById("adhanToggle");
const prayerListEl = document.getElementById("prayerList");
const audioSelectorsEl = document.getElementById("audioSelectors");
const liveClockEl = document.getElementById("liveClock");
const nextNameEl = document.getElementById("nextPrayerName");
const nextCountdownEl = document.getElementById("nextPrayerCountdown");

let todayPrayers = {};
let prayerSounds = { ...DEFAULT_PRAYER_SOUNDS };
let previewAudio = null;
let previewBtn = null; // button whose Adhan is currently playing

const PLAY_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M8 5v14l11-7z"/></svg>';
const STOP_ICON = '<svg viewBox="0 0 24 24" width="14" height="14" fill="currentColor" aria-hidden="true"><path d="M6 6h12v12H6z"/></svg>';

function setPreviewButton(btn, playing) {
  const label = `${playing ? "Stop" : "Play"} ${btn.dataset.prayer} Adhan`;
  btn.innerHTML = playing ? STOP_ICON : PLAY_ICON;
  btn.title = label;
  btn.setAttribute("aria-label", label);
  btn.classList.toggle("playing", playing);
}

function stopPreview() {
  if (previewAudio) previewAudio.pause();
  if (previewBtn) setPreviewButton(previewBtn, false);
  previewAudio = null;
  previewBtn = null;
}

ZONES.forEach((z) => {
  const opt = document.createElement("option");
  opt.value = z.id;
  opt.textContent = z.name;
  zoneSelect.appendChild(opt);
});

// Converts "fajr-adhan_01.mp3" -> "Fajr Adhan 01"
function formatAudioTitle(filename) {
  return filename
    .replace(/\.[^/.]+$/, "") // strip extension
    .replace(/[-_]+/g, " ")   // dashes/underscores -> spaces
    .replace(/\b\w/g, (c) => c.toUpperCase());
}

// Dynamically reads all audio files inside the extension's audio/ folder
function loadAudioFilesFromFolder() {
  return new Promise((resolve) => {
    const fallback = [{ label: "Notification Only (No Audio)", file: "" }];

    if (!chrome?.runtime?.getPackageDirectoryEntry) {
      resolve(fallback);
      return;
    }

    chrome.runtime.getPackageDirectoryEntry((root) => {
      root.getDirectory(
        "audio",
        { create: false },
        (dirEntry) => {
          const reader = dirEntry.createReader();
          const audioFiles = [];

          const readEntries = () => {
            reader.readEntries(
              (entries) => {
                if (!entries.length) {
                  audioFiles.sort((a, b) => a.label.localeCompare(b.label));
                  audioFiles.push({ label: "Notification Only (No Audio)", file: "" });
                  resolve(audioFiles);
                  return;
                }
                for (const entry of entries) {
                  if (entry.isFile && /\.(mp3|wav|ogg|m4a)$/i.test(entry.name)) {
                    audioFiles.push({
                      label: formatAudioTitle(entry.name),
                      file: `audio/${entry.name}`
                    });
                  }
                }
                readEntries(); // keep reading in case there are many files
              },
              () => resolve(fallback)
            );
          };

          readEntries();
        },
        () => resolve(fallback) // audio/ folder missing
      );
    });
  });
}

let audioOptions = [];

function renderAudioSelectors() {
  const prayers = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];
  audioSelectorsEl.innerHTML = prayers.map((prayer) => {
    const optionsHtml = audioOptions.map((opt) =>
      `<option value="${opt.file}" ${prayerSounds[prayer] === opt.file ? "selected" : ""}>${opt.label}</option>`
    ).join("");

    return `
      <div class="audio-row">
        <span>${prayer}</span>
        <select data-prayer="${prayer}">${optionsHtml}</select>
        <button class="btn test-prayer-btn" type="button" data-prayer="${prayer}"></button>
      </div>
    `;
  }).join("");

  // Save when dropdown changes
  audioSelectorsEl.querySelectorAll("select").forEach((sel) => {
    sel.addEventListener("change", (e) => {
      prayerSounds[e.target.dataset.prayer] = e.target.value;
      saveStorageState();
    });
  });

  // Play that specific prayer's selected audio; click again to stop
  audioSelectorsEl.querySelectorAll(".test-prayer-btn").forEach((btn) => {
    setPreviewButton(btn, false);
    btn.addEventListener("click", () => {
      const wasPlaying = previewBtn === btn;
      stopPreview();
      if (wasPlaying) return;

      const file = prayerSounds[btn.dataset.prayer];
      if (!file) return; // "Notification Only" selected

      const audio = new Audio(chrome.runtime.getURL(file));
      previewAudio = audio;
      previewBtn = btn;
      setPreviewButton(btn, true);

      audio.addEventListener("ended", () => {
        if (previewAudio === audio) stopPreview();
      });
      audio.play().catch((err) => {
        if (previewAudio !== audio) return; // stopped before it started
        console.error("Audio error:", err);
        stopPreview();
      });
    });
  });
}

async function init() {
  audioOptions = await loadAudioFilesFromFolder();

  if (chrome?.storage?.local) {
    chrome.storage.local.get(["zoneId", "adhanEnabled", "prayerSounds", "darkMode"], (data) => {
      if (data.zoneId) zoneSelect.value = data.zoneId;
      if (typeof data.adhanEnabled === "boolean") adhanToggle.checked = data.adhanEnabled;
      if (data.prayerSounds) prayerSounds = { ...DEFAULT_PRAYER_SOUNDS, ...data.prayerSounds };
      if (data.darkMode) document.body.classList.add("dark");

      // If a previously saved file was deleted, fall back to the first available file
      const validFiles = new Set(audioOptions.map((o) => o.file));
      for (const prayer of ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"]) {
        if (!validFiles.has(prayerSounds[prayer])) {
          prayerSounds[prayer] = audioOptions[0]?.file || "";
        }
      }

      renderAudioSelectors();
      renderAndSave();
    });
  } else {
    renderAudioSelectors();
    renderAndSave();
  }
}

init();
setInterval(updateCountdownAndList, 1000);
function saveStorageState() {
  if (!chrome?.storage?.local) return;
  const zone = ZONES.find((z) => z.id === zoneSelect.value) || ZONES[0];
  chrome.storage.local.set({
    zoneId: zone.id,
    todayPrayers,
    adhanEnabled: adhanToggle.checked,
    prayerSounds,
    darkMode: document.body.classList.contains("dark")
  });
}

function renderAndSave() {
  const zone = ZONES.find((z) => z.id === zoneSelect.value) || ZONES[0];
  todayPrayers = calculatePrayers(new Date(), zone.lat, zone.lng);
  saveStorageState();
  updateCountdownAndList();
}

function updateCountdownAndList() {
  const now = new Date();
  liveClockEl.textContent = now.toTimeString().slice(0, 8);
  const nowSec = now.getHours() * 3600 + now.getMinutes() * 60 + now.getSeconds();

  const entries = Object.entries(todayPrayers);
  if (!entries.length) return;

  let nextPrayer = entries[0];
  let diffSec = 0;

  for (const [name, time] of entries) {
    const tSec = toMinutes(time) * 60;
    if (tSec > nowSec) {
      nextPrayer = [name, time];
      diffSec = tSec - nowSec;
      break;
    }
  }
  if (diffSec === 0) {
    diffSec = 24 * 3600 - nowSec + toMinutes(entries[0][1]) * 60;
  }

  nextNameEl.textContent = `${nextPrayer[0]} (${nextPrayer[1]})`;
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  nextCountdownEl.textContent = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;

  prayerListEl.innerHTML = entries
    .map(([name, time]) => `
      <div class="prayer-row ${name === nextPrayer[0] ? "active" : ""}">
        <span>${name}</span>
        <span class="prayer-time">${time}</span>
      </div>
    `).join("");
}

zoneSelect.addEventListener("change", renderAndSave);
adhanToggle.addEventListener("change", saveStorageState);

document.getElementById("themeBtn").addEventListener("click", () => {
  document.body.classList.toggle("dark");
  saveStorageState();
});

// document.getElementById("testAdhanBtn").addEventListener("click", () => {
//   const file = prayerSounds.Fajr || "audio/standard-adhan.mp3";
//   if (!file) return;
//   if (previewAudio) {
//     previewAudio.pause();
//     previewAudio.currentTime = 0;
//   }
//   previewAudio = new Audio(chrome.runtime.getURL(file));
//   previewAudio.play().catch((err) => console.error("Audio error:", err));
// });

if (chrome?.storage?.local) {
  chrome.storage.local.get(["zoneId", "adhanEnabled", "prayerSounds", "darkMode"], (data) => {
    if (data.zoneId) zoneSelect.value = data.zoneId;
    if (typeof data.adhanEnabled === "boolean") adhanToggle.checked = data.adhanEnabled;
    if (data.prayerSounds) prayerSounds = { ...DEFAULT_PRAYER_SOUNDS, ...data.prayerSounds };
    if (data.darkMode) document.body.classList.add("dark");
    renderAudioSelectors();
    renderAndSave();
  });
} else {
  renderAudioSelectors();
  renderAndSave();
}

setInterval(updateCountdownAndList, 1000);