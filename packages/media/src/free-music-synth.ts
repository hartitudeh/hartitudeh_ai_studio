/**
 * Generates an upbeat modern commercial beat + warm synth pad WAV buffer (~105 BPM).
 * Uses subtle low-end pulse, crisp soft hi-hat groove, and warm minor7/add9 chord stabs.
 */
export function synthesizeAmbientCommercialBedWav(durationSeconds = 16): Buffer {
  const sampleRate = 22050;
  const totalSamples = Math.max(sampleRate * 4, Math.round(durationSeconds * sampleRate));
  const pcm = Buffer.alloc(totalSamples * 2);

  // Rhythmic commercial chord progression (105 BPM -> 1 bar = 2.2857s)
  const bpm = 105;
  const beatSec = 60 / bpm; // ~0.5714s
  const eighthSec = beatSec / 2;
  const chords: number[][] = [
    [146.83, 220.0, 261.63, 329.63], // Dm9
    [130.81, 196.0, 246.94, 293.66], // Cmaj9
    [116.54, 174.61, 220.0, 261.63], // Bbmaj7
    [110.0, 164.81, 196.0, 246.94],  // Am7
  ];
  const barSec = durationSeconds / chords.length;

  // Deterministic pseudo-noise generator for crisp soft shaker/hat ticks
  let rngState = 1337;
  const nextNoise = () => {
    rngState = (rngState * 1664525 + 1013904223) >>> 0;
    return (rngState / 0xffffffff) * 2 - 1;
  };

  for (let i = 0; i < totalSamples; i++) {
    const t = i / sampleRate;
    const chordIdx = Math.min(chords.length - 1, Math.floor(t / barSec));
    const localBarPos = (t % barSec) / barSec;
    const notes = chords[chordIdx];

    // Warm rhythmic synth pad with subtle eighth-note sidechain pump
    const beatPos = (t % beatSec) / beatSec;
    const sidechain = 0.45 + 0.55 * Math.min(1, beatPos * 2.2);
    const barEnv =
      localBarPos < 0.08 ? localBarPos / 0.08 : localBarPos > 0.92 ? (1 - localBarPos) / 0.08 : 1.0;

    let pad = 0;
    for (let n = 0; n < notes.length; n++) {
      pad += Math.sin(2 * Math.PI * notes[n] * t) * (n === 0 ? 0.25 : 0.14);
    }
    pad *= sidechain * barEnv;

    // Punchy warm kick / sub pulse on every beat (exponential pitch drop 115Hz -> 48Hz)
    const kickTime = t % beatSec;
    const kickEnv = Math.exp(-kickTime * 18);
    const kickFreq = 48 + 68 * Math.exp(-kickTime * 34);
    const kick = Math.sin(2 * Math.PI * kickFreq * kickTime) * kickEnv * 0.42;

    // Subtle crisp off-beat hi-hat tick on eighth off-beats
    const eighthIdx = Math.floor(t / eighthSec);
    const eighthTime = t % eighthSec;
    const hat = eighthIdx % 2 === 1 ? nextNoise() * Math.exp(-eighthTime * 65) * 0.09 : 0;

    // Warm rim/clap accent on beats 2 and 4
    const beatInBar = Math.floor(t / beatSec) % 4;
    const snare =
      (beatInBar === 1 || beatInBar === 3) && kickTime < 0.12
        ? nextNoise() * Math.exp(-kickTime * 36) * 0.14
        : 0;

    const fadeIn = Math.min(1, t / 0.35);
    const fadeOut = Math.min(1, (durationSeconds - t) / 0.4);
    const mixed = (pad + kick + hat + snare) * 0.42 * fadeIn * fadeOut;
    const clamped = Math.max(-0.95, Math.min(0.95, mixed));
    pcm.writeInt16LE(Math.round(clamped * 32767), i * 2);
  }

  const header = Buffer.alloc(44);
  header.write('RIFF', 0);
  header.writeUInt32LE(36 + pcm.byteLength, 4);
  header.write('WAVE', 8);
  header.write('fmt ', 12);
  header.writeUInt32LE(16, 16);
  header.writeUInt16LE(1, 20);
  header.writeUInt16LE(1, 22);
  header.writeUInt32LE(sampleRate, 24);
  header.writeUInt32LE(sampleRate * 2, 28);
  header.writeUInt16LE(2, 32);
  header.writeUInt16LE(16, 34);
  header.write('data', 36);
  header.writeUInt32LE(pcm.byteLength, 40);

  return Buffer.concat([header, pcm]);
}
