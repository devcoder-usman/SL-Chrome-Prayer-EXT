const zoneSelect = document.getElementById("zoneSelect");
const adhanToggle = document.getElementById("adhanToggle");
const prayerListEl = document.getElementById("prayerList");
const audioSelectorsEl = document.getElementById("audioSelectors");
const liveClockEl = document.getElementById("liveClock");
const nextNameEl = document.getElementById("nextPrayerName");
const nextCountdownEl = document.getElementById("nextPrayerCountdown");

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
  audioSelectorsEl.innerHTML = PRAYERS.map((prayer) => {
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

      // If a previously saved file was deleted, fall back to the default
      const validFiles = new Set(audioOptions.map((o) => o.file));
      for (const prayer of PRAYERS) {
        if (!validFiles.has(prayerSounds[prayer])) {
          prayerSounds[prayer] = DEFAULT_ADHAN;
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
    adhanEnabled: adhanToggle.checked,
    prayerSounds,
    darkMode: document.body.classList.contains("dark")
  });
}

function renderAndSave() {
  saveStorageState();
  updateCountdownAndList();
}

function updateCountdownAndList() {
  const now = sriLankaNow();
  liveClockEl.textContent = now.toISOString().slice(11, 19);
  const nowSec = now.getUTCHours() * 3600 + now.getUTCMinutes() * 60 + now.getUTCSeconds();

  const entries = Object.entries(getPrayerTimes(zoneSelect.value, now));
  let nextPrayer = entries.find(([, minutes]) => minutes * 60 > nowSec);
  let diffSec;

  if (nextPrayer) {
    diffSec = nextPrayer[1] * 60 - nowSec;
  } else {
    // After Isha: next is tomorrow's Fajr
    const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000);
    nextPrayer = ["Fajr", getPrayerTimes(zoneSelect.value, tomorrow).Fajr];
    diffSec = 24 * 3600 - nowSec + nextPrayer[1] * 60;
  }

  nextNameEl.textContent = `${nextPrayer[0]} (${formatMinutes(nextPrayer[1])})`;
  const h = Math.floor(diffSec / 3600);
  const m = Math.floor((diffSec % 3600) / 60);
  const s = diffSec % 60;
  nextCountdownEl.textContent = `${String(h).padStart(2, "0")}:${String(m).padStart(2, "0")}:${String(s).padStart(2, "0")}`;

  prayerListEl.innerHTML = entries
    .map(([name, minutes]) => `
      <div class="prayer-row ${name === nextPrayer[0] ? "active" : ""}">
        <span>${name}</span>
        <span class="prayer-time">${formatMinutes(minutes)}</span>
      </div>
    `).join("");
}

zoneSelect.addEventListener("change", renderAndSave);
adhanToggle.addEventListener("change", saveStorageState);

document.getElementById("themeBtn").addEventListener("click", () => {
  document.body.classList.toggle("dark");
  saveStorageState();
});
