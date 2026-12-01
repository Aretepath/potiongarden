import { activeSaveKey } from "./game-data.js";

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
