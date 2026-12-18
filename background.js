const ALARM_NAME = "checkPrayerTime";

chrome.runtime.onInstalled.addListener(() => {
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: 1 });
});

chrome.runtime.onStartup.addListener(() => {
  chrome.alarms.create(ALARM_NAME, { periodInMinutes: 1 });
});

chrome.alarms.onAlarm.addListener(async (alarm) => {
  if (alarm.name !== ALARM_NAME) return;

  const data = await chrome.storage.local.get([
    "todayPrayers",
    "lastNotified",
    "adhanEnabled",
    "prayerSounds"
  ]);

  if (!data.todayPrayers) return;

  const now = new Date();
  const currentHHMM = now.toTimeString().slice(0, 5);

  for (const [prayer, time] of Object.entries(data.todayPrayers)) {
    const notifyKey = `${now.toDateString()}-${prayer}`;

    if (time === currentHHMM && data.lastNotified !== notifyKey) {
      chrome.notifications.create({
        type: "basic",
        iconUrl: "icon.png",
        title: `Time for ${prayer}`,
        message: `It is now ${time} (Sri Lanka Time).`
      });

      await chrome.storage.local.set({ lastNotified: notifyKey });

      if (data.adhanEnabled !== false) {
        const soundFile = data.prayerSounds?.[prayer] || "audio/standard-adhan.mp3";
        if (soundFile) {
          await playBackgroundAdhan(chrome.runtime.getURL(soundFile));
        }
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