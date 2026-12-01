# Layla's Potion Garden

A peaceful 2D browser game about exploring, gathering flowers and crystals, crafting potions, and collecting outfits.

## Run locally

1. Install [Node.js](https://nodejs.org/).
2. From this folder, run `npm install`.
3. Run `npm run dev` and open the local URL printed by Vite.

Use `npm run build` to create a production build in `dist/`, or `npm run preview` to test that build locally.

## Project layout

- `index.html` contains the game page and modal markup.
- `src/main.js` contains the `PotionGardenGame` controller, input handling, and game interactions.
- `src/game-data.js` contains flower, recipe, crystal, and clothing definitions.
- `src/game-state.js` contains the `GameState` model and browser save/load logic.
- `src/game-world.js` contains the `GameWorld` model, map generation, biomes, resources, and collision rules.
- `src/artwork.js` contains the reusable flower and clothing artwork generators.
- `src/styles.css` contains the game styles.

The existing local saves remain compatible: the game continues to use `willowPotionGarden` for autosaves and `willowPotionGardenSave` for manual saves.
