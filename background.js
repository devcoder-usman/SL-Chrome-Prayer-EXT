importScripts("prayer-tables.js", "common.js");

const ALARM_NAME = "checkPrayerTime";
const GRACE_MINUTES = 2; // still alert if an alarm fires slightly late

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: 1 });
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: 1 });
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== ALARM_NAME) return;

  const data = await chrome.storage.local.get([
    "zoneId",
    "lastNotified",
    "adhanEnabled",
    "prayerSounds"
  ]);

  if (!data.zoneId) return; // popup not opened yet, so no zone chosen

  const now = sriLankaNow();
  const nowMinutes = now.getUTCHours() * 60 + now.getUTCMinutes();
  const times = getPrayerTimes(data.zoneId, now);

  for (const [prayer, minutes] of Object.entries(times)) {
    const late = nowMinutes - minutes;
    if (late < 0 || late > GRACE_MINUTES) continue;

    const notifyKey = `${now.toISOString().slice(0, 10)}-${prayer}`;
    if (data.lastNotified === notifyKey) continue;

    await chrome.storage.local.set({ lastNotified: notifyKey });

    chrome.notifications.create({
      type: "basic",
      iconUrl: "icons/icon128.png",
      title: `Time for ${prayer}`,
      message: `${prayer} is at ${formatMinutes(minutes)} (Sri Lanka Time).`
    });

    if (data.adhanEnabled !== false) {
      const soundFile = resolveSound(data.prayerSounds?.[prayer]);
      if (soundFile) {
        await playBackgroundAdhan(chrome.runtime.getURL(soundFile));
      }
    }
  }
});

async function playBackgroundAdhan(src) {
  const existingContexts = await chrome.runtime.getContexts({
    contextTypes: ["OFFSCREEN_DOCUMENT"]
  });

  if (existingContexts.length === 0) {
    await chrome.offscreen.createDocument({
      url: "offscreen.html",
      reasons: ["AUDIO_PLAYBACK"],
      justification: "Play Adhan audio when a prayer time arrives."
    });
  }

  chrome.runtime.sendMessage({ type: "PLAY_ADHAN", src, volume: 1.0 });
}
