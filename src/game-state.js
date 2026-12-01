import { activeSaveKey } from "./game-data.js";

function newWeatherState(gameMinutes) {
  return {
    type: "clear",
    endsAt: 0,
    nextAt: gameMinutes + 120 + Math.random() * 60,
    nextPuddleAt: 0,
  };
}

function normalizeWeather(weather, gameMinutes) {
  if (
    !weather ||
    typeof weather !== "object" ||
    Array.isArray(weather) ||
    !["clear", "rain", "snow"].includes(weather.type) ||
    !Number.isFinite(weather.endsAt) ||
    weather.endsAt < 0 ||
    !Number.isFinite(weather.nextAt) ||
    weather.nextAt < 0 ||
    !Number.isFinite(weather.nextPuddleAt) ||
    weather.nextPuddleAt < 0
  )
    return newWeatherState(gameMinutes);
  return {
    type: weather.type,
    endsAt: weather.endsAt,
    nextAt: weather.nextAt,
    nextPuddleAt: weather.nextPuddleAt,
  };
}

function normalizePuddles(puddles, gameMinutes) {
  if (!Array.isArray(puddles)) return [];
  return puddles
    .filter(
      (puddle) =>
        puddle &&
        Number.isFinite(puddle.x) &&
        Number.isFinite(puddle.y) &&
        Number.isFinite(puddle.size) &&
        puddle.size > 0 &&
        Number.isFinite(puddle.expiresAt) &&
        puddle.expiresAt > gameMinutes,
    )
    .slice(-80)
    .map(({ x, y, size, expiresAt }) => ({ x, y, size, expiresAt }));
}

function normalizeFlowerRespawns(respawns, gameMinutes) {
  if (!respawns || typeof respawns !== "object" || Array.isArray(respawns))
    return {};
  return Object.fromEntries(
    Object.entries(respawns).filter(
      ([id, respawnAt]) =>
        id.length > 0 &&
        Number.isFinite(respawnAt) &&
        respawnAt > gameMinutes,
    ),
  );
}

export class GameState {
  constructor(recipes) {
    this.recipes = recipes;
    this.reset();
    this.loadActiveSave();
  }

  reset() {
    this.coins = 25;
    this.flowers = {};
    this.potions = [];
    this.crystals = {};
    this.collected = new Set();
    this.discoveredFlowers = new Set();
    this.gameMinutes = 8 * 60;
    this.weather = newWeatherState(this.gameMinutes);
    this.puddles = [];
    this.flowerRespawns = {};
    this.tab = "alchemy";
    this.onlyAvailable = false;
    this.player = { x: 2000, y: 1500 };
    this.clothes = {};
    this.equipped = {};
    this.horseOwned = false;
    this.riding = false;
    this.transformation = null;
    this.mixing = null;
  }

  snapshot() {
    return {
      coins: this.coins,
      gameMinutes: this.gameMinutes,
      weather: { ...this.weather },
      puddles: this.puddles.map((puddle) => ({ ...puddle })),
      flowerRespawns: { ...this.flowerRespawns },
      flowers: this.flowers,
      discoveredFlowers: [...this.discoveredFlowers],
      potions: this.potions,
      crystals: this.crystals,
      collected: [...this.collected],
      clothes: this.clothes,
      equipped: this.equipped,
      player: this.player,
      horseOwned: this.horseOwned,
      riding: this.riding,
      transformation: this.transformation,
      mixing: this.mixing
    };
  }

  save() {
    localStorage.setItem(activeSaveKey, JSON.stringify(this.snapshot()));
  }

  loadActiveSave() {
    const saved = localStorage.getItem(activeSaveKey);
    if (!saved) return;

    try {
      const data = JSON.parse(saved);
      if (data.mixing && (!Number.isInteger(data.mixing.recipeIndex) || !this.recipes[data.mixing.recipeIndex] || !Number.isFinite(data.mixing.startedAt))) {
        throw new Error("The saved potion mix is not valid.");
      }
      this.coins = data.coins ?? 25;
      this.gameMinutes =
        Number.isFinite(data.gameMinutes) && data.gameMinutes >= 0
          ? data.gameMinutes
          : 8 * 60;
      this.weather = normalizeWeather(data.weather, this.gameMinutes);
      this.puddles = normalizePuddles(data.puddles, this.gameMinutes);
      this.flowerRespawns = normalizeFlowerRespawns(
        data.flowerRespawns,
        this.gameMinutes,
      );
      this.flowers = data.flowers || {};
      this.potions = data.potions || [];
      this.crystals = data.crystals || {};
      this.collected = new Set(data.collected || []);
      this.discoveredFlowers = new Set(data.discoveredFlowers || Object.keys(data.flowers || {}));
      this.clothes = data.clothes || {};
      this.equipped = data.equipped || {};
      this.player = data.player || this.player;
      this.horseOwned = data.horseOwned ?? false;
      this.riding = data.riding ?? false;
      this.transformation = data.transformation || null;
      this.mixing = data.mixing || null;
    } catch (error) {
      console.warn("Saved garden could not be loaded.", error);
    }
  }

  restore(snapshot) {
    if (!snapshot || typeof snapshot !== "object" || Array.isArray(snapshot)) {
      throw new Error("The save file is not a valid game.");
    }
    if (!Number.isFinite(snapshot.coins) || !Array.isArray(snapshot.potions) || !snapshot.player || !Number.isFinite(snapshot.player.x) || !Number.isFinite(snapshot.player.y)) {
      throw new Error("The save file is missing required game data.");
    }
    if (snapshot.transformation && (!snapshot.transformation.flower || !snapshot.transformation.crystal || !Number.isFinite(snapshot.transformation.startedAt))) {
      throw new Error("The saved transformation is not valid.");
    }
    if (snapshot.mixing && (!Number.isInteger(snapshot.mixing.recipeIndex) || !this.recipes[snapshot.mixing.recipeIndex] || !Number.isFinite(snapshot.mixing.startedAt))) {
      throw new Error("The saved potion mix is not valid.");
    }

    this.coins = snapshot.coins;
    this.gameMinutes =
      Number.isFinite(snapshot.gameMinutes) && snapshot.gameMinutes >= 0
        ? snapshot.gameMinutes
        : 8 * 60;
    this.weather = normalizeWeather(snapshot.weather, this.gameMinutes);
    this.puddles = normalizePuddles(snapshot.puddles, this.gameMinutes);
    this.flowerRespawns = normalizeFlowerRespawns(
      snapshot.flowerRespawns,
      this.gameMinutes,
    );
    this.flowers = snapshot.flowers || {};
    this.discoveredFlowers = new Set(snapshot.discoveredFlowers || Object.keys(snapshot.flowers || {}));
    this.potions = snapshot.potions;
    this.crystals = snapshot.crystals || {};
    this.collected = new Set(Array.isArray(snapshot.collected) ? snapshot.collected : []);
    this.clothes = snapshot.clothes || {};
    this.equipped = snapshot.equipped || {};
    this.player = snapshot.player;
    this.horseOwned = snapshot.horseOwned === true;
    this.riding = this.horseOwned && snapshot.riding === true;
    this.transformation = snapshot.transformation || null;
    this.mixing = snapshot.mixing || null;
  }
}
