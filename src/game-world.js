import { allFlowers, biomeFlowerNames, crystals } from "./game-data.js";

export const MAP_WIDTH = 21466;
export const MAP_HEIGHT = 15202;

export function seededRandom(seed) {
  const value = Math.sin(seed * 127.1 + 311.7) * 43758.5453;
  return value - Math.floor(value);
}

function blockedByObject(x, y, fromX, fromY, objectX, objectY, radius) {
  const nextDistance = Math.hypot(x - objectX, y - objectY);
  const currentDistance = Math.hypot(fromX - objectX, fromY - objectY);
  return nextDistance < radius && nextDistance <= currentDistance;
}

export class GameWorld {
  constructor() {
    this.width = MAP_WIDTH;
    this.height = MAP_HEIGHT;
    this.biomeZones = {
      meadow: { x0: 0, y0: 0, x1: this.width / 2, y1: this.height / 2 },
      snow: { x0: this.width / 2, y0: 0, x1: this.width, y1: this.height / 2 },
      sand: { x0: 0, y0: this.height / 2, x1: this.width / 2, y1: this.height },
      mountain: {
        x0: this.width / 2,
        y0: this.height / 2,
        x1: this.width,
        y1: this.height,
      },
    };
    this.shops = [
      { x: 2420, y: 1640, label: "Potion Cottage", icon: "🏡" },
      { x: 970, y: 930, label: "Clothes Shop", icon: "🧵" },
      { x: 3800, y: 2550, label: "Market Stall", icon: "🪙" },
      { x: 3340, y: 940, label: "Horse Stable", icon: "🐴" },
    ];
    this.biomeInfo = {
      meadow: {
        name: "Sunny Meadow",
        icon: "🌼",
        description: "Bright, friendly flowers thrive along the grassy paths.",
      },
      snow: {
        name: "Frostfall Snowfields",
        icon: "❄️",
        description: "Hardy blooms hide among icy hills and snowdrifts.",
      },
      sand: {
        name: "Suncup Dunes",
        icon: "🏜️",
        description: "Desert flowers grow around warm dunes and the oasis.",
      },
      mountain: {
        name: "Skyreach Mountains",
        icon: "🏔️",
        description: "Alpine blossoms grow among high rocky peaks.",
      },
    };
    this.loreObjects = [
      {
        id: "listening-willow",
        x: 1710,
        y: 850,
        icon: "🌳",
        radius: 48,
        biome: "meadow",
        title: "The Listening Willow",
        story:
          "The oldest tree in Sunny Meadow grew from a seed carried by a kind spring breeze. Its leaves remember every friendly visitor. People say a quiet wish beneath its branches helps flowers grow brave and bright.",
      },
      {
        id: "pondside-story-stone",
        x: 950,
        y: 3060,
        icon: "🪨",
        radius: 44,
        biome: "meadow",
        title: "The Pondside Story Stone",
        story:
          "Long ago, the Crystal Pond was a tiny puddle where a moonbeam landed. The moonbeam left a crystal behind, and the pond has sparkled ever since. The little ripples are the pond telling its story.",
      },
      {
        id: "frostbell-arch",
        x: 13750,
        y: 1850,
        icon: "🔔",
        radius: 45,
        biome: "snow",
        title: "The Frostbell Arch",
        story:
          "Snow flowers once chimed softly in the winter wind. Their music made a safe path through the snow for anyone who felt lost. If you listen carefully, the icy arch still seems to ring.",
      },
      {
        id: "aurora-lookout",
        x: 17300,
        y: 4920,
        icon: "🌌",
        radius: 46,
        biome: "snow",
        title: "The Aurora Lookout",
        story:
          "The colorful lights above Frostfall are called the Aurora. The first snow gardeners followed them here and discovered flowers that could bloom even in the cold. The lights always point toward home.",
      },
      {
        id: "sun-cup-arch",
        x: 3980,
        y: 8620,
        icon: "🏛️",
        radius: 48,
        biome: "sand",
        title: "The Sun Cup Arch",
        story:
          "Desert travelers made this arch to share shade and stories. They planted Suncup flowers nearby so nobody would forget that even a hot, sandy place can be full of color and kindness.",
      },
      {
        id: "quiet-oasis",
        x: 1820,
        y: 11100,
        icon: "💧",
        radius: 46,
        biome: "sand",
        title: "The Quiet Oasis",
        story:
          "A gentle rain cloud rested here a very long time ago. When it floated away, it left a pool for thirsty flowers and animals. The oasis is a reminder to stop, rest, and care for one another.",
      },
      {
        id: "cloudstep-cairn",
        x: 12800,
        y: 8860,
        icon: "🪨",
        radius: 48,
        biome: "mountain",
        title: "The Cloudstep Cairn",
        story:
          "Mountain walkers stack stones here to thank the trail and help the next traveler find the way. Each stone stands for a helpful deed. Layla can add a kind thought of her own.",
      },
      {
        id: "sky-nest",
        x: 18050,
        y: 12400,
        icon: "🪺",
        radius: 46,
        biome: "mountain",
        title: "The Sky Nest",
        story:
          "High above the clouds, tiny skybirds build a nest from soft grass and fallen feathers. They carry mountain seeds from peak to peak, helping new flowers find a place to bloom.",
      },
    ];
    this.decor = [];
    this.nodes = [];
    this.generateResources();
  }

  generateResources() {
    Object.entries(this.biomeZones).forEach(([biome, zone], zoneIndex) => {
      for (let index = 0; index < 110; index++) {
        const x =
          zone.x0 +
          100 +
          seededRandom(10000 + zoneIndex * 1000 + index) *
            (zone.x1 - zone.x0 - 200);
        const y =
          zone.y0 +
          100 +
          seededRandom(20000 + zoneIndex * 1000 + index) *
            (zone.y1 - zone.y0 - 200);
        this.decor.push({
          x,
          y,
          type: index % 5,
          size: 8 + seededRandom(30000 + zoneIndex * 1000 + index) * 15,
          biome,
        });
      }
      for (let index = 0; index < 150; index++) {
        const x =
          zone.x0 +
          110 +
          seededRandom(40000 + zoneIndex * 1000 + index) *
            (zone.x1 - zone.x0 - 220);
        const y =
          zone.y0 +
          110 +
          seededRandom(50000 + zoneIndex * 1000 + index) *
            (zone.y1 - zone.y0 - 220);
        const flower =
          biomeFlowerNames[biome][index % biomeFlowerNames[biome].length];
        this.nodes.push({
          x,
          y,
          kind: allFlowers.indexOf(flower),
          flower,
          id: biome === "meadow" ? "f" + index : biome + "-f" + index,
          type: "flower",
          biome,
        });
      }
      const crystalCount = biome === "meadow" ? 38 : 24;
      for (let index = 0; index < crystalCount; index++) {
        const x =
          zone.x0 +
          120 +
          seededRandom(60000 + zoneIndex * 1000 + index) *
            (zone.x1 - zone.x0 - 240);
        const y =
          zone.y0 +
          120 +
          seededRandom(70000 + zoneIndex * 1000 + index) *
            (zone.y1 - zone.y0 - 240);
        this.nodes.push({
          x,
          y,
          kind: index % crystals.length,
          id: biome === "meadow" ? "c" + index : biome + "-c" + index,
          type: "crystal",
          biome,
        });
      }
    });
  }

  biomeAt(x, y) {
    return y >= this.height / 2
      ? x >= this.width / 2
        ? "mountain"
        : "sand"
      : x >= this.width / 2
        ? "snow"
        : "meadow";
  }

  isBlocked(x, y, fromX, fromY) {
    for (const object of this.loreObjects) {
      if (
        blockedByObject(
          x,
          y,
          fromX,
          fromY,
          object.x,
          object.y,
          object.radius + 16,
        )
      )
        return true;
    }
    for (const item of this.decor) {
      if (
        item.type === 0 &&
        blockedByObject(
          x,
          y,
          fromX,
          fromY,
          item.x,
          item.y,
          item.size * 0.9 + 14,
        )
      )
        return true;
      if (
        item.type === 2 &&
        blockedByObject(x, y, fromX, fromY, item.x, item.y, item.size + 14)
      )
        return true;
    }
    return false;
  }
}
