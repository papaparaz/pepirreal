// Jobs are unique, in first-use order. A later decode finishing early cannot
// move the scheduler past a missing sound (including simultaneous notes).
export interface SoundJob {
  time: number
  load: () => Promise<void> | undefined
}

export function streamSounds(jobs: SoundJob[], through: number, active: () => boolean, progress: (fraction: number, until: number) => void) {
  const opening = jobs.findIndex(job => job.time > through)
  const required = opening < 0 ? jobs.length : opening
  let ready = 0
  let first = 0
  const done = new Set<number>()
  const queue = jobs.entries()
  let start!: () => void
  const playable = new Promise<void>(resolve => { start = resolve })
  if (!required) start()
  progress(0, jobs[0]?.time ?? Infinity)
  const complete = Promise.all(Array.from({ length: Math.min(8, jobs.length) }, async () => {
    for (const [i, job] of queue) {
      if (!active()) return
      await job.load()
      if (!active()) return
      done.add(i)
      while (done.delete(first)) first++
      if (i < required && ++ready === required) start()
      progress(required ? ready / required : 1, jobs[first]?.time ?? Infinity)
    }
  }))
  // Stop or failure also releases a player still waiting for its opening.
  return { playable: Promise.race([playable, complete]), complete }
}
