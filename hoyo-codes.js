// Hoyo Codes API integration.
// Fetching and normalization are kept separate from notification delivery.

const HOYO_CODES_API = "https://hoyo-codes.seria.moe/codes";

const HOYO_CODES_GAMES = {
  genshin: "genshin",
  hsr: "hkrpg",
  zzz: "nap",
  petit: "hyg"
};

// Fetches the public code list for one supported game.
// The API returns { codes: [...], game: "..." }.
async function fetchHoyoCodes(gameKey) {
  const apiGame = HOYO_CODES_GAMES[gameKey];
  if (!apiGame) {
    throw new Error(`Unsupported Hoyo Codes game: ${gameKey}`);
  }

  const data = await fetchJson(
    `${HOYO_CODES_API}?game=${encodeURIComponent(apiGame)}`
  );

  if (
    !data ||
    data.game !== apiGame ||
    !Array.isArray(data.codes)
  ) {
    throw new Error(`Hoyo Codes returned an unexpected response for ${gameKey}`);
  }

  return data.codes
    .filter(item =>
      item &&
      item.status === "OK" &&
      typeof item.code === "string" &&
      item.code.trim()
    )
    .map(item => ({
      code: item.code.trim(),
      rewards: typeof item.rewards === "string" ? item.rewards.trim() : "",
      sourceId: item.id ?? null,
      sourceGame: typeof item.game === "string" ? item.game : apiGame
    }));
}
