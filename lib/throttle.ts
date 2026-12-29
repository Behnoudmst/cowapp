/**
 * Runs at most once per `pause`. The first call runs right after the current event, and calls during the pause
 * share one run at its end, so the last one always counts.
 */
export function throttle(run: () => void, pause: number) {
  let timer: ReturnType<typeof setTimeout> | undefined;
  let lastRun = 0;

  return {
    call() {
      if (timer) return;
      // The upper limit matters when the device's clock is set back.
      const wait = Math.min(pause, Math.max(0, lastRun + pause - Date.now()));
      timer = setTimeout(() => {
        timer = undefined;
        lastRun = Date.now();
        run();
      }, wait);
    },
    cancel() {
      clearTimeout(timer);
      timer = undefined;
    },
  };
}
