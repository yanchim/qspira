import assert from "node:assert/strict";
import test from "node:test";

import { QspAudio } from "../src/lib/qsp-audio.ts";

test("a finished effect stops reporting ISPLAY and a later PLAY starts it again", async () => {
  const tracks: AudioStub[] = [];
  class AudioStub extends EventTarget {
    paused = true;
    loop = false;
    constructor() {
      super();
      tracks.push(this);
    }
    async play() {
      this.paused = false;
    }
  }
  const previous = Object.getOwnPropertyDescriptor(globalThis, "Audio");
  Object.defineProperty(globalThis, "Audio", { configurable: true, value: AudioStub });
  try {
    const audio = new QspAudio();
    await audio.play("ring", "ring.mp3", 30);
    assert.equal(tracks[0].loop, false);
    assert.equal(audio.isPlaying("ring"), true);
    tracks[0].dispatchEvent(new Event("ended"));
    assert.equal(audio.isPlaying("ring"), false);
    await audio.play("ring", "ring.mp3", 30);
    assert.equal(tracks.length, 2);
    assert.equal(audio.isPlaying("ring"), true);
  } finally {
    if (previous) Object.defineProperty(globalThis, "Audio", previous);
    else Reflect.deleteProperty(globalThis, "Audio");
  }
});

test("closing a pending PLAY suppresses only the retired track's abort", async (context) => {
  const requests: ReturnType<typeof Promise.withResolvers<void>>[] = [];
  class PendingAudio extends EventTarget {
    play() {
      const request = Promise.withResolvers<void>();
      requests.push(request);
      return request.promise;
    }
    pause() {}
    removeAttribute() {}
    load() {}
  }
  const previous = Object.getOwnPropertyDescriptor(globalThis, "Audio");
  Object.defineProperty(globalThis, "Audio", { configurable: true, value: PendingAudio });
  context.after(() => {
    if (previous) Object.defineProperty(globalThis, "Audio", previous);
    else Reflect.deleteProperty(globalThis, "Audio");
  });
  const audio = new QspAudio();
  const first = audio.play("street", "street.mp3", 30);
  audio.close();
  const next = audio.play("street", "street.mp3", 30);
  const abort = new DOMException("Playback interrupted", "AbortError");
  requests[0].reject(abort);
  await first;
  requests[1].reject(abort);
  await assert.rejects(next, abort);
  const failed = audio.play("street", "street.mp3", 30);
  audio.close("street");
  const unsupported = new DOMException("Unsupported media", "NotSupportedError");
  requests[2].reject(unsupported);
  await assert.rejects(failed, unsupported);
});
