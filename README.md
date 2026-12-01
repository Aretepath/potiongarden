# Layla's Potion Garden

A peaceful 2D browser game about exploring, gathering flowers and crystals, crafting potions, and collecting outfits.

## Run locally

1. Install [Node.js](https://nodejs.org/).
2. From this folder, run `npm install`.
3. Run `npm run dev` and open the local URL printed by Vite.

Use `npm run build` to create a production build in `dist/`, or `npm run preview` to test that build locally.

## Controls and world time

- Move with WASD or the arrow keys, or tap/click the map to walk there.
- Tap/click a flower or crystal to gather it.
- Walking directly over an unpicked flower tramples it; it regrows after one in-game hour (about 2.5 real minutes).
- Drag with the middle mouse button to pan; pinch on a touch screen to zoom from 50% to 400%.
- Trees block movement, so walk around their canopies.
- The game starts at 08:00. One real hour is one in-game day; 20:00–00:00 is moonlit night.
- The Clothes Shop has 48 outfit pieces, with eight designs for each clothing slot.
- Rain or snow arrives at random 2–3 in-game-hour intervals and lasts 20 in-game minutes. Rain leaves puddles for 30 minutes; walk through one to make a splash.

## Experience and levels

- Gather a flower for 4 XP, finish mixing a potion for 10 XP, and buy a clothing item for 15 XP.
- Reading each lore story grants 50 XP once.
- Level 1 requires 30 XP; each next level requires 20% more XP, up to level 60.
- Each level grants 10 coins. The on-screen XP bar shows progress toward the next level.

## Project layout

- `index.html` contains the game page and modal markup.
- `src/main.js` contains the `PotionGardenGame` controller, input handling, and game interactions.
- `src/game-data.js` contains flower, recipe, crystal, and clothing definitions.
- `src/game-state.js` contains the `GameState` model and browser save/load logic.
- `src/game-world.js` contains the `GameWorld` model, map generation, biomes, resources, and collision rules.
- `src/artwork.js` contains the reusable flower and clothing artwork generators.
- `src/styles.css` contains the game styles.

The existing local saves remain compatible: the game continues to use `willowPotionGarden` for autosaves and `willowPotionGardenSave` for manual saves.
