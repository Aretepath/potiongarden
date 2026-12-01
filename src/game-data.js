export const flowers = [
  "Sunpetal", "Moonbell", "Starblossom", "Honeybud", "Dewdrop Daisy", "Rosewhistle", "Cloudcap", "Berrybloom", "Glowfern", "Mossmallow",
  "Cloverkiss", "Peach Poppy", "Snowkiss", "Ember Tulip", "Rainlily", "Windflower", "Dream Orchid", "Bumblecup", "Silverleaf", "Coralbell",
  "Bluebell", "Goldenrod", "Foxglove", "Lavender Lace", "Jade Mint", "Ruby Rose", "Frostbud", "Twilight Iris", "Comet Bloom", "Willow Waltz"
];
export const snowFlowers = ["Icebell", "Snowdrop Star", "Glacier Lily", "Aurora Poppy", "Frostlace", "Icicle Iris", "Polar Peony", "Winterglow", "Bluefrost Bloom", "Silver Snowcap", "Chillberry", "Tundra Tulip", "Crystal Flake", "Northwind Daisy", "Moonfrost Orchid"];
export const sandFlowers = ["Duneblossom", "Suncup", "Mirage Lily", "Cactus Rose", "Golden Sandstar", "Oasis Orchid", "Amber Poppy", "Desert Bell", "Sunscale Bloom", "Dune Daisy", "Prickly Pearl", "Heatwave Hibiscus", "Saffron Sprout", "Sandstone Sage", "Twilight Cactus"];
export const mountainFlowers = ["Cliffrose", "Peak Iris", "Cloudberry Bell", "Craggy Poppy", "Summit Star", "Eagle Fern", "Highland Heather", "Granite Glow", "Skyreach Orchid", "Windcrest Bloom", "Alpine Aster", "Stonecrop Spark", "Ridge Lily", "Thunderbud", "Avalanche Violet"];

export const biomeFlowerNames = {
  meadow: flowers,
  snow: snowFlowers,
  sand: sandFlowers,
  mountain: mountainFlowers
};
export const allFlowers = Object.values(biomeFlowerNames).flat();
export const crystals = ["Rose Quartz", "Moonstone", "Sunstone", "Amethyst", "Jade Crystal", "Skyglass", "Amber Shard", "Frost Crystal", "Opal", "Starlight Crystal"];
export const variants = ["Crystal Sunpetal", "Moonlit Moonbell", "Stardust Starblossom", "Honeyglow Honeybud", "Dewshine Daisy", "Rose Quartz Rosewhistle", "Cloudglass Cloudcap", "Berryglint Berrybloom", "Glowstone Glowfern", "Mosscrystal Mossmallow", "Cloverstone Cloverkiss", "Peachlight Poppy", "Snowglow Snowkiss", "Emberglass Tulip", "Raincrystal Rainlily", "Windstone Windflower", "Dreamglass Orchid", "Bumbleglow Bumblecup", "Silverspark Silverleaf", "Coralglow Coralbell"];
export const meadowPotions = ["Sunshine Sip", "Moonbeam Mist", "Starlight Tonic", "Honeyheart Potion", "Dewdrop Draught", "Rosewhistle Remedy", "Cloudfloat Elixir", "Berrybloom Brew", "Glowfern Glow", "Mossmallow Magic", "Cloverkiss Calm", "Peachy Potion", "Snowkiss Chill", "Ember Tulip Tonic", "Rainlily Refresh", "Windflower Whirl", "Dream Orchid Dream", "Bumblecup Boost", "Silverleaf Shimmer", "Coralbell Courage", "Bluebell Breeze", "Goldenrod Glow", "Foxglove Fizz", "Lavender Lullaby", "Jade Mint Cooler", "Ruby Rose Radiance", "Frostbud Fizz", "Twilight Iris Tonic", "Comet Bloom Blast", "Willow Waltz Wonder"];
export const potionNames = [
  ...meadowPotions,
  ...snowFlowers.map(name => name + " Chill"),
  ...sandFlowers.map(name => name + " Cooler"),
  ...mountainFlowers.map(name => name + " Tonic")
];
export const rarities = ["Common", "Rare", "Epic", "Legendary"];
export const slots = ["Hat", "Scarf", "Coat", "Gloves", "Trousers", "Shoes"];
export const prices = { Common: 20, Rare: 60, Epic: 150, Legendary: 350 };
export const flowerRespawnGameMinutes = 60;
export const housePrice = 5000;
export const gardenCapacity = 200;
export const gardenGrowthGameMinutes = 2 * 24 * 60;
export const flowerBundleSize = 10;
export const flowerBundlePrice = 50;
export const clothingNames = {
  Hat: [
    "Daisy Hat", "Bluebell Beret", "Moonbeam Crown", "Sunshine Tiara",
    "Clover Cap", "Starweaver Hood", "Rose Garden Bonnet", "Aurora Feather Hat"
  ],
  Scarf: [
    "Clover Scarf", "Sky Ribbon", "Starry Wrap", "Golden Sash",
    "Rosebud Neckwarmer", "Frostfall Muffler", "Honeycomb Shawl", "Moonlit Bow"
  ],
  Coat: [
    "Meadow Coat", "Cloud Cape", "Velvet Robe", "Aurora Mantle",
    "Rosewood Jacket", "Rainkeeper Cloak", "Starlight Duster", "Sunpatch Cardigan"
  ],
  Gloves: [
    "Gardener Gloves", "Crystal Mittens", "Dreamweaver Gloves", "Starlight Gauntlets",
    "Berryknit Mitts", "Fernkeeper Gloves", "Moonlace Gloves", "Sunbeam Cuffs"
  ],
  Trousers: [
    "Comfy Breeches", "River Trousers", "Twilight Leggings", "Royal Slacks",
    "Meadow Patch Pants", "Frosted Overalls", "Cloudskip Culottes", "Trailblazer Trousers"
  ],
  Shoes: [
    "Daisy Boots", "Cloudstep Shoes", "Moonwalkers", "Golden Wings",
    "Berrytrail Boots", "Fernstep Sandals", "Starlight Sneakers", "Frostpaw Boots"
  ]
};
export const activeSaveKey = "willowPotionGarden";
export const manualSaveKey = "willowPotionGardenSave";

function recipePartner(index) {
  if (index < 30) return (index + 1) % 30;
  if (index < 45) return index === 44 ? 30 : index + 1;
  if (index < 60) return index === 59 ? 45 : index + 1;
  return index === 74 ? 60 : index + 1;
}

export const recipes = potionNames.map((name, index) => ({
  name,
  a: index,
  b: recipePartner(index),
  epic: index % 5 === 2
}));

export function getQuestReward(itemType, itemName, quantity) {
  if (!Number.isInteger(quantity) || quantity < 1) {
    throw new RangeError("Quest quantity must be a positive whole number.");
  }
  const itemIndex =
    itemType === "flower"
      ? allFlowers.indexOf(itemName)
      : itemType === "potion"
        ? recipes.findIndex((recipe) => recipe.name === itemName)
        : -1;
  if (itemIndex < 0) {
    throw new RangeError("Quest item is not available in the garden.");
  }
  const tier =
    itemIndex < 30 ? 1 : itemIndex < 45 ? 2 : itemIndex < 60 ? 3 : 4;
  return {
    xp: 20 + quantity * 10 * tier + 20 * (tier - 1),
    gold: 20 + quantity * 12 * tier + 20 * (tier - 1),
  };
}
