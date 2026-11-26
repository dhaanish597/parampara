/**
 * Local pre-error interrupt audio player (BUILD_PLAN 17.5, T-014).
 * Pre-caches hazard clips on session start and plays within 300 ms,
 * falling back to window.speechSynthesis (hi-IN) if no audio file is set.
 */

export interface HazardAudioItem {
  readonly hazard_id: string;
  readonly url: string;
}

export interface HazardAudioPlayer {
  play(hazardId: string, fallbackHindiText: string): void;
  dispose(): void;
}

export function createHazardAudioPlayer(
  items: readonly HazardAudioItem[],
  callbacks: { onDuckStart?: () => void; onDuckEnd?: () => void } = {},
): HazardAudioPlayer {
  const cache = new Map<string, HTMLAudioElement>();
  if (typeof Audio !== "undefined") {
    for (const item of items) {
      if (!item.url) continue;
      const el = new Audio(item.url);
      el.preload = "auto";
      cache.set(item.hazard_id, el);
    }
  }

  function speakFallback(text: string): void {
    if (typeof window === "undefined" || !("speechSynthesis" in window)) {
      callbacks.onDuckEnd?.();
      return;
    }
    try {
      window.speechSynthesis.cancel();
      const utt = new SpeechSynthesisUtterance(text);
      utt.lang = "hi-IN";
      utt.rate = 1.05;
      utt.onend = () => callbacks.onDuckEnd?.();
      utt.onerror = () => callbacks.onDuckEnd?.();
      window.speechSynthesis.speak(utt);
    } catch {
      callbacks.onDuckEnd?.();
    }
  }

  return {
    play(hazardId, fallbackHindiText) {
      callbacks.onDuckStart?.();
      const el = cache.get(hazardId);
      if (el) {
        el.currentTime = 0;
        el.onended = () => callbacks.onDuckEnd?.();
        el.onerror = () => speakFallback(fallbackHindiText);
        void el.play().catch(() => speakFallback(fallbackHindiText));
        return;
      }
      speakFallback(fallbackHindiText);
    },
    dispose() {
      for (const el of cache.values()) {
        el.pause();
        el.src = "";
      }
      cache.clear();
    },
  };
}
