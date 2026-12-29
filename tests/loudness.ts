/** Loudness as the ear hears it, for comparing the metronome's sounds (ITU-R BS.1770). */

/** The rate the filter coefficients below are for. */
export const SAMPLE_RATE = 48_000

type Coefficients = readonly [number, number, number]

function biquad(input: Float32Array, b: Coefficients, [a1, a2]: readonly [number, number]): Float32Array {
  const output = new Float32Array(input.length)
  let [x1, x2, y1, y2] = [0, 0, 0, 0]
  input.forEach((x, i) => {
    const y = b[0] * x + b[1] * x1 + b[2] * x2 - a1 * y1 - a2 * y2
    ;[x2, x1, y2, y1] = [x1, x, y1, y]
    output[i] = y
  })
  return output
}

/** K-weighting: a lift above 2 kHz for the head, and a roll-off of the lows the ear hardly hears. */
function kWeighted(samples: Float32Array): Float32Array {
  const lifted = biquad(samples, [1.53512485958697, -2.69169618940638, 1.19839281085285], [-1.69065929318241, 0.73248077421585])
  return biquad(lifted, [1, -2, 1], [-1.99004745483398, 0.99007225036621])
}

/** Loudness (LUFS) of the loudest 50 ms: what a short click is judged by. */
export function loudness(samples: Float32Array): number {
  const window = SAMPLE_RATE * 0.05
  const padded = new Float32Array(samples.length + window)
  padded.set(samples)
  const weighted = kWeighted(padded)
  let energy = 0
  let loudest = 0
  for (let i = 0; i < weighted.length; i++) {
    energy += weighted[i]! ** 2
    if (i >= window) energy -= weighted[i - window]! ** 2
    loudest = Math.max(loudest, energy)
  }
  return -0.691 + 10 * Math.log10(loudest / window)
}
