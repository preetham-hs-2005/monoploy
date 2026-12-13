let audio: AudioContext | undefined;
let output: GainNode | undefined;
let texture: AudioBuffer | undefined;
let enabled = true;

export function setTableSound(on: boolean) {
  enabled = on;
  if (audio && output) output.gain.setTargetAtTime(on ? 0.42 : 0, audio.currentTime, 0.02);
}

export function unlockTableSound() {
  if (!enabled || !window.AudioContext) return;
  if (!audio) {
    audio = new AudioContext();
    output = audio.createGain();
    output.gain.value = 0.42;
    output.connect(audio.destination);
    texture = audio.createBuffer(1, Math.ceil(audio.sampleRate * 0.13), audio.sampleRate);
    const samples = texture.getChannelData(0);
    for (let i = 0; i < samples.length; i++) samples[i] = Math.random() * 2 - 1;
  }
  if (audio.state === "suspended") void audio.resume().catch(() => {});
}

function tap(at: number, frequency: number, strength: number, length: number) {
  if (!audio || !output || !texture) return;
  const noisy = audio.createBufferSource();
  noisy.buffer = texture;
  const filter = audio.createBiquadFilter();
  filter.type = "bandpass";
  filter.frequency.value = frequency;
  filter.Q.value = 0.85;
  const gain = audio.createGain();
  gain.gain.setValueAtTime(strength, at);
  gain.gain.exponentialRampToValueAtTime(0.0005, at + length);
  noisy.connect(filter).connect(gain).connect(output);
  noisy.start(at);
  noisy.stop(at + length);
}

function bell(at: number, frequency: number, strength: number, decay: number, type: OscillatorType = "sine") {
  if (!audio || !output) return;
  const tone = audio.createOscillator();
  const gain = audio.createGain();
  tone.type = type;
  tone.frequency.value = frequency;
  gain.gain.setValueAtTime(0.0005, at);
  gain.gain.exponentialRampToValueAtTime(strength, at + 0.013);
  gain.gain.exponentialRampToValueAtTime(0.0005, at + decay);
  tone.connect(gain).connect(output);
  tone.start(at);
  tone.stop(at + decay);
}

export function playTableSound(cue: "roll" | "step" | "land" | "purchase" | "countdown") {
  if (!enabled || !audio) return;
  if (audio.state === "suspended") {
    const queuedAt = performance.now();
    void audio.resume().then(() => {
      if (audio?.state === "running" && performance.now() - queuedAt < 150) playTableSound(cue);
    }).catch(() => {});
    return;
  }
  if (audio.state !== "running") return;
  const at = audio.currentTime + 0.008;
  if (cue === "roll") {
    const impacts = [0.016, 0.466, 0.648, 0.762];
    impacts.forEach((delay, index) => {
      tap(at + delay, 820 + index * 118, [0.12, 0.36, 0.23, 0.12][index], 0.075);
      bell(at + delay, 135 - index * 5, 0.11, 0.072, "triangle");
    });
  } else if (cue === "step") {
    tap(at, 1240, 0.10, 0.035);
    bell(at, 305, 0.045, 0.065);
  } else if (cue === "land") {
    tap(at, 650, 0.21, 0.075);
    bell(at + 0.015, 392, 0.12, 0.25, "triangle");
    bell(at + 0.074, 784, 0.067, 0.38);
  } else if (cue === "countdown") {
    bell(at, 660, 0.035, 0.09);
  } else {
    tap(at, 1260, 0.29, 0.085);
    [523.25, 659.25, 783.99, 1046.5].forEach((note, i) => {
      bell(at + i * 0.09, note, 0.18 - i * 0.014, 0.55 + i * 0.07, "triangle");
      bell(at + i * 0.09, note * 2, 0.043, 0.27);
    });
    bell(at + 0.33, 261.63, 0.11, 0.65);
  }
}
