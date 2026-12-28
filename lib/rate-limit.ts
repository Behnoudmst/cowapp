const WINDOW = 15 * 60_000;
const attempts = new Map<string, { count: number; resetAt: number }>();

/** Counts an attempt and returns false once the limit for this key is used up. */
export function allowAttempt(key: string, limit: number, now = Date.now()) {
  for (const [oldKey, { resetAt }] of attempts) {
    if (resetAt <= now) attempts.delete(oldKey);
  }
  const entry = attempts.get(key) ?? { count: 0, resetAt: now + WINDOW };
  entry.count += 1;
  attempts.set(key, entry);
  return entry.count <= limit;
}

export function clearAttempts(key: string) {
  attempts.delete(key);
}
