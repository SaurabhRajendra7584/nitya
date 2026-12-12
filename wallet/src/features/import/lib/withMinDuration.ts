/**
 * Runs `promise`, then pads out the wait so it never resolves in under
 * `minMs` — a small CSV parses or a handful of rows commit in a few
 * milliseconds, too fast for the loading animation around it to ever be
 * seen. This isn't fake progress, just a floor on how briefly the loading
 * state can flash.
 */
export async function withMinDuration<T>(promise: Promise<T>, minMs: number): Promise<T> {
  const startedAt = Date.now()
  const result = await promise
  const remaining = minMs - (Date.now() - startedAt)

  if (remaining > 0) {
    await new Promise((resolve) => setTimeout(resolve, remaining))
  }

  return result
}
