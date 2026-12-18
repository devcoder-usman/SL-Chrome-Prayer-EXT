chrome.runtime.onMessage.addListener((msg) => {
  if (msg.type === "PLAY_ADHAN") {
    const audio = new Audio(msg.src);
    audio.volume = msg.volume ?? 1.0;
    audio.play().catch((err) => console.error("Adhan playback failed:", err));
  }
});