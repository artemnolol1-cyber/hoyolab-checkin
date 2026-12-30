// Gachafeed API integration.
// Fetching and normalization are kept separate from notification delivery.

const GACHAFEED_API = "https://gachafeed.moe/api/codes";
const GACHAFEED_TIMEOUT_MS = 15000;

const GACHAFEED_GAMES = {
  genshin: "genshin",
  hsr: "hsr",
  zzz: "zzz",
  petit: "petitplanet",
  hi3: "hi3"
};

// Fetches the public code list for one supported game.
// The API returns { game: "<slug>", codes: [...] }.
async function fetchGachafeedCodes(gameKey) {
  const apiGame = GACHAFEED_GAMES[gameKey];
  if (!apiGame) {
    throw new Error(`Unsupported Gachafeed game: ${gameKey}`);
  }

  const data = await fetchJson(
    `${GACHAFEED_API}/${encodeURIComponent(apiGame)}`,
    { signal: AbortSignal.timeout(GACHAFEED_TIMEOUT_MS) }
  );

  if (
    !data ||
    data.game !== apiGame ||
    !Array.isArray(data.codes)
  ) {
    throw new Error(`Gachafeed returned an unexpected response for ${gameKey}`);
  }

  return data.codes
    .filter(item =>
      item &&
      item.status === "active" &&
      typeof item.code === "string" &&
      item.code.trim()
    )
    .map(item => ({
      code: item.code.trim(),
      rewards: typeof item.rewards === "string" ? item.rewards.trim() : "",
      expiresAt: typeof item.expiresAt === "string" ? item.expiresAt : null,
      firstSeenAt: typeof item.firstSeenAt === "string" ? item.firstSeenAt : null,
      lastSeenAt: typeof item.lastSeenAt === "string" ? item.lastSeenAt : null,
      sources: Array.isArray(item.sources) ? item.sources : [],
      reports: Number.isFinite(item.reports) ? item.reports : 0,
      rewardsFromImage: item.rewardsFromImage === true
    }));
}
