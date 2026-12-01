import assert from "node:assert/strict";
import test from "node:test";
import {
  flowerBundlePrice,
  flowerBundleSize,
  gardenCapacity,
  gardenGrowthGameMinutes,
  getQuestReward,
  recipes,
} from "../src/game-data.js";
import { GameState } from "../src/game-state.js";

globalThis.localStorage = {
  getItem: () => null,
  setItem: () => {},
};

function createState() {
  return new GameState(recipes);
}

test("quest rewards increase for harder items and larger quantities", () => {
  const meadowReward = getQuestReward("flower", "Sunpetal", 5),
    snowReward = getQuestReward("flower", "Frostlace", 4),
    potionReward = getQuestReward("potion", "Thunderbud Tonic", 2);

  assert.ok(snowReward.xp > meadowReward.xp);
  assert.ok(snowReward.gold > meadowReward.gold);
  assert.ok(potionReward.xp > snowReward.xp);
  assert.ok(potionReward.gold > snowReward.gold);
  assert.ok(
    getQuestReward("flower", "Sunpetal", 6).xp > meadowReward.xp,
  );
});

test("completed quests cannot progress or be accepted again", () => {
  const state = createState();

  assert.equal(state.acceptQuest("mira-sunpetals"), true);
  assert.deepEqual(state.advanceQuest("mira-sunpetals", 3, 5), {
    progress: 3,
    completed: false,
  });
  assert.deepEqual(state.advanceQuest("mira-sunpetals", 2, 5), {
    progress: 5,
    completed: true,
  });
  assert.equal(state.advanceQuest("mira-sunpetals", 1, 5), null);
  assert.equal(state.acceptQuest("mira-sunpetals"), false);
});

test("garden consumes seeds, caps at 200, and harvests after two game days", () => {
  const state = createState();
  state.houseOwned = true;
  state.seeds = { Sunpetal: gardenCapacity + 1 };

  for (let index = 0; index < gardenCapacity; index++) {
    assert.equal(state.plantGardenSeed("Sunpetal", 100), "planted");
  }
  assert.equal(state.gardenPlants.length, gardenCapacity);
  assert.equal(state.seeds.Sunpetal, 1);
  assert.equal(state.plantGardenSeed("Sunpetal", 100), "full");
  assert.equal(
    state.harvestGardenFlowers(
      "Sunpetal",
      100 + gardenGrowthGameMinutes - 1,
    ),
    0,
  );
  assert.equal(
    state.harvestGardenFlowers("Sunpetal", 100 + gardenGrowthGameMinutes),
    gardenCapacity,
  );
  assert.equal(state.gardenPlants.length, 0);
});

test("flower bundles sell for 50 gold only with 10 of the same flower", () => {
  const state = createState();
  state.flowers = { Sunpetal: 5, Moonbell: 5 };
  const startingCoins = state.coins;

  assert.equal(state.sellFlowerBundle("Sunpetal"), false);
  assert.equal(state.sellFlowerBundle("Moonbell"), false);
  assert.equal(state.coins, startingCoins);

  state.flowers.Sunpetal = flowerBundleSize - 1;
  assert.equal(state.sellFlowerBundle("Sunpetal"), false);
  assert.equal(state.flowers.Sunpetal, flowerBundleSize - 1);
  assert.equal(state.coins, startingCoins);

  state.flowers.Sunpetal++;
  assert.equal(state.sellFlowerBundle("Sunpetal"), true);
  assert.equal(state.flowers.Sunpetal, undefined);
  assert.equal(state.coins, startingCoins + flowerBundlePrice);
});

test("older saves load without house, quest, or seed data", () => {
  const state = createState();
  state.restore({
    coins: 25,
    potions: [],
    player: { x: 2000, y: 1500 },
  });

  assert.equal(state.houseOwned, false);
  assert.deepEqual(state.quests, {});
  assert.deepEqual(state.seeds, {});
  assert.deepEqual(state.gardenPlants, []);
});
