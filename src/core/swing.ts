/**
 * Where the baton is between two beats: 0 at one, 1 at the next. It is timed by when the next beat
 * will actually sound; a tempo changed during the beat moves that moment, and the baton then goes
 * on from where it is, faster or slower, instead of jumping.
 */
export class Swing {
  /** From this time and this far along, the baton is on its way to `arrives`. */
  private from = 0
  private progress = 0
  private arrives = 0

  /** A beat sounded at `time`, and the next is due at `next`. */
  strike(time: number, next: number): void {
    this.from = time
    this.progress = 0
    this.arrives = next
  }

  /** How far along the baton is at `now`, the next beat being due at `next`. */
  at(now: number, next: number): number {
    if (next !== this.arrives) {
      this.progress = this.progressAt(now)
      this.from = now
      this.arrives = next
    }
    return this.progressAt(now)
  }

  private progressAt(now: number): number {
    const left = this.arrives - this.from
    const travelled = left > 0 ? (now - this.from) / left : 1
    return Math.min(1, Math.max(0, this.progress + (1 - this.progress) * travelled))
  }
}
