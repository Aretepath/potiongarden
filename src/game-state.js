import {
  activeSaveKey,
  flowerBundlePrice,
  flowerBundleSize,
  gardenCapacity,
  gardenGrowthGameMinutes,
} from "./game-data.js";

export const MAX_LEVEL = 60;

export function xpRequiredForLevel(level) {
  if (!Number.isInteger(level) || level < 1 || level > MAX_LEVEL) {
    throw new RangeError("Level must be between 1 and 60.");
  }
  return Math.ceil(30 * 1.2 ** (level - 1));
}

function normalizeProgression(levelValue, xpValue) {
  const level =
      Number.isInteger(levelValue) &&
      levelValue >= 1 &&
      levelValue <= MAX_LEVEL
        ? levelValue
        : 1,
    xp =
      Number.isFinite(xpValue) && xpValue >= 0
        ? Math.floor(xpValue)
        : 0;
  return {
    level,
    xp:
      level === MAX_LEVEL
        ? 0
        : Math.min(xp, xpRequiredForLevel(level) - 1),
  };
}

function normalizeLoreRead(loreRead) {
  return new Set(
    Array.isArray(loreRead)
      ? loreRead.filter((id) => typeof id === "string" && id.length > 0)
      : [],
  );
}

function normalizeItemCounts(value) {
  if (!value || typeof value !== "object" || Array.isArray(value)) return {};
  return Object.fromEntries(
    Object.entries(value).filter(
      ([name, count]) =>
        name.length > 0 && Number.isInteger(count) && count > 0,
    ),
  );
}

function normalizeGardenPlants(plants) {
  if (!Array.isArray(plants)) return [];
  return plants
    .filter(
      (plant) =>
        plant &&
        typeof plant.flower === "string" &&
        plant.flower.length > 0 &&
        Number.isFinite(plant.plantedAt) &&
        plant.plantedAt >= 0,
    )
    .slice(0, gardenCapacity)
    .map(({ flower, plantedAt }) => ({ flower, plantedAt }));
}

function normalizeQuests(quests) {
  if (!quests || typeof quests !== "object" || Array.isArray(quests)) return {};
  return Object.fromEntries(
    Object.entries(quests)
      .filter(
        ([id, quest]) =>
          id.length > 0 &&
          quest &&
          ["active", "complete"].includes(quest.status) &&
          Number.isInteger(quest.progress) &&
          quest.progress >= 0,
      )
      .map(([id, quest]) => [
        id,
        { status: quest.status, progress: quest.progress },
      ]),
  );
}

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
    this.level = 1;
    this.xp = 0;
    this.loreRead = new Set();
    this.quests = {};
    this.flowers = {};
    this.seeds = {};
    this.gardenPlants = [];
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
    this.houseOwned = false;
    this.horseOwned = false;
    this.riding = false;
    this.transformation = null;
    this.mixing = null;
  }

  snapshot() {
    return {
      coins: this.coins,
      level: this.level,
      xp: this.xp,
      loreRead: [...this.loreRead],
      quests: Object.fromEntries(
        Object.entries(this.quests).map(([id, quest]) => [id, { ...quest }]),
      ),
      gameMinutes: this.gameMinutes,
      weather: { ...this.weather },
      puddles: this.puddles.map((puddle) => ({ ...puddle })),
      flowerRespawns: { ...this.flowerRespawns },
      flowers: this.flowers,
      seeds: { ...this.seeds },
      gardenPlants: this.gardenPlants.map((plant) => ({ ...plant })),
      discoveredFlowers: [...this.discoveredFlowers],
      potions: this.potions,
      crystals: this.crystals,
      collected: [...this.collected],
      clothes: this.clothes,
      equipped: this.equipped,
      player: this.player,
      houseOwned: this.houseOwned,
      horseOwned: this.horseOwned,
      riding: this.riding,
      transformation: this.transformation,
      mixing: this.mixing,
    };
  }

  earnExperience(amount) {
    if (!Number.isInteger(amount) || amount < 0) {
      throw new RangeError("Experience must be a non-negative whole number.");
    }
    if (amount === 0 || this.level >= MAX_LEVEL) return 0;

    this.xp += amount;
    let levelsGained = 0;
    while (
      this.level < MAX_LEVEL &&
      this.xp >= xpRequiredForLevel(this.level)
    ) {
      this.xp -= xpRequiredForLevel(this.level);
      this.level++;
      this.coins += 10;
      levelsGained++;
    }
    if (this.level === MAX_LEVEL) this.xp = 0;
    return levelsGained;
  }

  sellFlowerBundle(flower) {
    if (typeof flower !== "string" || !flower) {
      throw new TypeError("A flower name is required.");
    }
    if ((this.flowers[flower] || 0) < flowerBundleSize) return false;
    this.flowers[flower] -= flowerBundleSize;
    if (this.flowers[flower] === 0) delete this.flowers[flower];
    this.coins += flowerBundlePrice;
    return true;
  }

  acceptQuest(questId) {
    if (typeof questId !== "string" || !questId) {
      throw new TypeError("Quest ID must be a non-empty string.");
    }
    if (this.quests[questId]) return false;
    this.quests[questId] = { status: "active", progress: 0 };
    return true;
  }

  advanceQuest(questId, amount, target) {
    if (
      typeof questId !== "string" ||
      !Number.isInteger(amount) ||
      amount < 1 ||
      !Number.isInteger(target) ||
      target < 1
    ) {
      throw new RangeError("Quest progress must use positive whole numbers.");
    }
    const quest = this.quests[questId];
    if (!quest || quest.status !== "active") return null;
    quest.progress = Math.min(target, quest.progress + amount);
    if (quest.progress >= target) quest.status = "complete";
    return { progress: quest.progress, completed: quest.status === "complete" };
  }

  plantGardenSeed(flower, gameMinutes) {
    if (
      typeof flower !== "string" ||
      !flower ||
      !Number.isFinite(gameMinutes) ||
      gameMinutes < 0
    ) {
      throw new TypeError("A flower and a valid game time are required.");
    }
    if (!this.houseOwned) return "no-house";
    if (this.gardenPlants.length >= gardenCapacity) return "full";
    if (!(this.seeds[flower] > 0)) return "no-seed";

    this.seeds[flower]--;
    if (this.seeds[flower] === 0) delete this.seeds[flower];
    this.gardenPlants.push({ flower, plantedAt: gameMinutes });
    return "planted";
  }

  harvestGardenFlowers(flower, gameMinutes) {
    if (
      typeof flower !== "string" ||
      !flower ||
      !Number.isFinite(gameMinutes) ||
      gameMinutes < 0
    ) {
      throw new TypeError("A flower and a valid game time are required.");
    }
    if (!this.houseOwned) return 0;
    const remaining = [];
    let harvested = 0;
    this.gardenPlants.forEach((plant) => {
      if (
        plant.flower === flower &&
        plant.plantedAt + gardenGrowthGameMinutes <= gameMinutes
      )
        harvested++;
      else remaining.push(plant);
    });
    this.gardenPlants = remaining;
    return harvested;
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
      ({ level: this.level, xp: this.xp } = normalizeProgression(
        data.level,
        data.xp,
      ));
      this.loreRead = normalizeLoreRead(data.loreRead);
      this.quests = normalizeQuests(data.quests);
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
      this.seeds = normalizeItemCounts(data.seeds);
      this.houseOwned = data.houseOwned === true;
      this.gardenPlants = this.houseOwned
        ? normalizeGardenPlants(data.gardenPlants)
        : [];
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
    ({ level: this.level, xp: this.xp } = normalizeProgression(
      snapshot.level,
      snapshot.xp,
    ));
    this.loreRead = normalizeLoreRead(snapshot.loreRead);
    this.quests = normalizeQuests(snapshot.quests);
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
    this.seeds = normalizeItemCounts(snapshot.seeds);
    this.houseOwned = snapshot.houseOwned === true;
    this.gardenPlants = this.houseOwned
      ? normalizeGardenPlants(snapshot.gardenPlants)
      : [];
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
