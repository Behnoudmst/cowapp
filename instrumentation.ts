export async function register() {
  if (process.env.NEXT_RUNTIME === "nodejs") {
    const { startAllWatchers } = await import("./lib/watcher");
    startAllWatchers();
  }
}
