export class QspAudio {
  private readonly tracks = new Map<string, HTMLAudioElement>();
  private muted = false;

  setMuted(muted: boolean) {
    this.muted = muted;
    for (const audio of this.tracks.values()) audio.muted = muted;
  }

  isPlaying(key: string): boolean {
    const audio = this.tracks.get(key);
    return Boolean(audio && !audio.paused);
  }

  play(key: string, src: string, volume: number): Promise<void> {
    let audio = this.tracks.get(key);
    if (!audio) {
      audio = new Audio(src);
      audio.addEventListener(
        "ended",
        () => {
          if (this.tracks.get(key) === audio) this.tracks.delete(key);
        },
        { once: true },
      );
      this.tracks.set(key, audio);
    }
    audio.muted = this.muted;
    audio.volume = Math.max(0, Math.min(1, volume / 100));
    return audio.play().catch((error: unknown) => {
      // CLOSE can retire this track before its pending PLAY settles.
      if (
        error instanceof DOMException &&
        error.name === "AbortError" &&
        this.tracks.get(key) !== audio
      )
        return;
      throw error;
    });
  }

  close(key = "") {
    for (const [name, audio] of this.tracks) {
      if (key && key !== name) continue;
      audio.pause();
      audio.removeAttribute("src");
      audio.load();
      this.tracks.delete(name);
    }
  }
}
