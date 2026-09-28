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
