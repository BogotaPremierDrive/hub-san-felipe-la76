import fs from 'node:fs';
import path from 'node:path';

// Generates a warm, elegant, loop-friendly ambient electric-piano / acoustic pad WAV (48 kHz stereo, 42 s)
const outPath = path.resolve('c:\\Users\\PC\\Documents\\Origen y alquimia\\propuesta_san_felipe\\video\\ambient_san_felipe.wav');
const sampleRate = 48000;
const durationSec = 42;
const totalSamples = sampleRate * durationSec;

// Warm jazz/lounge progression in F major / D minor (suitable for coffee + design + automotive hub)
// Each chord lasts 5.25 s (8 chords = 42 s)
const chords = [
  [174.61, 220.00, 261.63, 329.63, 392.00], // Fmaj9
  [146.83, 174.61, 220.00, 261.63, 329.63], // Dm9
  [116.54, 174.61, 220.00, 293.66, 349.23], // Bbmaj7
  [130.81, 196.00, 246.94, 293.66, 349.23], // C9sus4
  [164.81, 196.00, 246.94, 293.66, 392.00], // Em7(add11)
  [110.00, 164.81, 196.00, 246.94, 329.63], // Am9
  [116.54, 174.61, 207.65, 293.66, 349.23], // Bbmaj7/warm alt
  [130.81, 196.00, 261.63, 329.63, 392.00], // Cadd9 -> resolves smoothly
];
const bassNotes = [87.31, 73.42, 58.27, 65.41, 82.41, 55.00, 58.27, 65.41];
const chordLen = durationSec / chords.length;

// Gentle plucked Rhodes-like arpeggio notes per chord
const left = new Float32Array(totalSamples);
const right = new Float32Array(totalSamples);

function softClip(x) {
  return Math.tanh(x * 0.9) * 0.85;
}

for (let i = 0; i < totalSamples; i++) {
  const t = i / sampleRate;
  const chordIdx = Math.min(chords.length - 1, Math.floor(t / chordLen));
  const localT = t - chordIdx * chordLen;
  const notes = chords[chordIdx];

  // Smooth attack/release envelope per chord (crossfade feel)
  const attack = Math.min(1, localT / 0.85);
  const release = Math.min(1, (chordLen - localT) / 1.15);
  const env = Math.sin(attack * Math.PI * 0.5) * Math.sin(release * Math.PI * 0.5);

  // Subtle slow stereo chorus / breathing
  const lfo = 0.5 + 0.5 * Math.sin(2 * Math.PI * 0.14 * t);

  let padL = 0;
  let padR = 0;

  for (let n = 0; n < notes.length; n++) {
    const f = notes[n];
    const detune = (n % 2 === 0 ? 1 : -1) * 0.0022;
    const toneL = Math.sin(2 * Math.PI * f * (1 + detune) * t) + 0.22 * Math.sin(2 * Math.PI * f * 2 * t) * Math.exp(-localT * 0.55);
    const toneR = Math.sin(2 * Math.PI * f * (1 - detune) * t) + 0.22 * Math.sin(2 * Math.PI * f * 2 * t) * Math.exp(-localT * 0.55);
    const pan = 0.35 + 0.3 * (n / (notes.length - 1));
    padL += toneL * (1 - pan * 0.5) * 0.09;
    padR += toneR * (0.5 + pan * 0.5) * 0.09;
  }

  // Deep warm bass root
  const bf = bassNotes[chordIdx];
  const bass = Math.sin(2 * Math.PI * bf * t) * 0.14 * (0.85 + 0.15 * Math.sin(2 * Math.PI * 0.3 * t));

  // Soft Rhodes-like bell arpeggio (gentle movement)
  const stepDur = chordLen / 4;
  const stepIdx = Math.floor(localT / stepDur);
  const stepT = localT - stepIdx * stepDur;
  const arpFreq = notes[Math.min(notes.length - 1, (stepIdx + 1) % notes.length)] * 2;
  const arpEnv = Math.exp(-stepT * 2.2) * Math.min(1, stepT / 0.025);
  const arp = (Math.sin(2 * Math.PI * arpFreq * t) + 0.18 * Math.sin(2 * Math.PI * arpFreq * 3 * t)) * arpEnv * 0.038;
  const arpPan = stepIdx % 2 === 0 ? 0.3 : 0.7;

  // Global fade-in / fade-out
  const masterFadeIn = Math.min(1, t / 2.2);
  const masterFadeOut = Math.min(1, (durationSec - t) / 3.0);
  const master = masterFadeIn * masterFadeOut;

  left[i] = softClip(((padL * (0.85 + 0.15 * lfo)) * env + bass * env + arp * (1 - arpPan)) * master);
  right[i] = softClip(((padR * (1.0 - 0.15 * lfo)) * env + bass * env + arp * arpPan) * master);
}

// Simple stereo reverb / delay tap for lounge spaciousness
const delaySamplesL = Math.floor(sampleRate * 0.28);
const delaySamplesR = Math.floor(sampleRate * 0.37);
for (let i = 0; i < totalSamples; i++) {
  if (i >= delaySamplesL) left[i] += right[i - delaySamplesL] * 0.22;
  if (i >= delaySamplesR) right[i] += left[i - delaySamplesR] * 0.20;
}

// Write 16-bit PCM WAV
const numChannels = 2;
const bytesPerSample = 2;
const dataSize = totalSamples * numChannels * bytesPerSample;
const buf = Buffer.alloc(44 + dataSize);

buf.write('RIFF', 0);
buf.writeUInt32LE(36 + dataSize, 4);
buf.write('WAVE', 8);
buf.write('fmt ', 12);
buf.writeUInt32LE(16, 16);
buf.writeUInt16LE(1, 20); // PCM
buf.writeUInt16LE(numChannels, 22);
buf.writeUInt32LE(sampleRate, 24);
buf.writeUInt32LE(sampleRate * numChannels * bytesPerSample, 28);
buf.writeUInt16LE(numChannels * bytesPerSample, 32);
buf.writeUInt16LE(16, 34);
buf.write('data', 36);
buf.writeUInt32LE(dataSize, 40);

let offset = 44;
for (let i = 0; i < totalSamples; i++) {
  const sL = Math.max(-1, Math.min(1, left[i]));
  const sR = Math.max(-1, Math.min(1, right[i]));
  buf.writeInt16LE(Math.round(sL * 32767), offset);
  buf.writeInt16LE(Math.round(sR * 32767), offset + 2);
  offset += 4;
}

fs.writeFileSync(outPath, buf);
console.log(`Generated ${outPath} (${(buf.length / 1024 / 1024).toFixed(2)} MB, ${durationSec}s)`);
