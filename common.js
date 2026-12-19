// Shared by the popup (index.html) and the service worker (background.js).
const PRAYERS = ["Fajr", "Dhuhr", "Asr", "Maghrib", "Isha"];

const ZONES = [
  { id: "z01", name: "Zone 01 — Colombo / Gampaha / Kalutara" },
  { id: "z02", name: "Zone 02 — Jaffna / Nallur" },
  { id: "z03", name: "Zone 03 — Mullaitivu / Kilinochchi / Vavuniya" },
  { id: "z04", name: "Zone 04 — Mannar / Puttalam" },
  { id: "z05", name: "Zone 05 — Anuradhapura / Polonnaruwa" },
  { id: "z06", name: "Zone 06 — Kurunegala" },
  { id: "z07", name: "Zone 07 — Kandy / Matale / Nuwara Eliya" },
  { id: "z08", name: "Zone 08 — Batticaloa / Ampara" },
  { id: "z09", name: "Zone 09 — Trincomalee" },
  { id: "z10", name: "Zone 10 — Badulla / Monaragala / Padiyatalawa / Dehiattakandiya" },
  { id: "z11", name: "Zone 11 — Ratnapura / Kegalle" },
  { id: "z12", name: "Zone 12 — Galle / Matara" },
  { id: "z13", name: "Zone 13 — Hambantota" }
];

const DEFAULT_ADHAN = "audio/Adhan by Aaqib Azeez.mp3";
const DEFAULT_PRAYER_SOUNDS = Object.fromEntries(PRAYERS.map((p) => [p, DEFAULT_ADHAN]));

// Default file names saved by older versions; these files never existed
const OLD_DEFAULT_SOUNDS = ["audio/fajr-adhan.mp3", "audio/standard-adhan.mp3"];

// "" means "Notification Only", so only missing or old values get the default
function resolveSound(file) {
  return file == null || OLD_DEFAULT_SOUNDS.includes(file) ? DEFAULT_ADHAN : file;
}

// Current Sri Lanka time (UTC+5:30, no DST), whatever time zone the computer uses.
// Read the result with the getUTC* methods only.
function sriLankaNow() {
  return new Date(Date.now() + 5.5 * 60 * 60 * 1000);
}

// Prayer times for a date from sriLankaNow(), as { Fajr: minutes after midnight, ... }
function getPrayerTimes(zoneId, slDate) {
  const table = PRAYER_TABLES[zoneId] || PRAYER_TABLES[ZONES[0].id];
  const row = table[slDate.getUTCMonth()][slDate.getUTCDate() - 1];
  return Object.fromEntries(PRAYERS.map((p, i) => [p, row[i]]));
}

function formatMinutes(total) {
  return `${String(Math.floor(total / 60)).padStart(2, "0")}:${String(total % 60).padStart(2, "0")}`;
}
