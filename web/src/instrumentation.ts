export async function register() {
  if (process.env.NEXT_RUNTIME !== "nodejs") return;
  const { maybeRunFridayHandicapSync } = await import("./lib/handicap-sync");
  const tick = () => {
    void maybeRunFridayHandicapSync().catch((error) => {
      console.error("[handicap-sync] Friday DotGolf refresh failed:", error);
    });
  };
  tick();
  setInterval(tick, 60_000);
}
