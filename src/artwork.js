import { allFlowers, biomeFlowerNames, rarities, variants } from "./game-data.js";

export function flowerStyle(name) {
  let biome = "meadow";
  let index = allFlowers.indexOf(name);
  const variantIndex = variants.indexOf(name);
  if (index < 0 && variantIndex >= 0) index = variantIndex;
  if (index < 0) index = 0;
  for (const [region, names] of Object.entries(biomeFlowerNames)) {
    const found = names.indexOf(name);
    if (found >= 0) {
      biome = region;
      index = found;
      break;
    }
  }
  const hueStart = { meadow: 6, snow: 176, sand: 24, mountain: 245 }[biome];
  const hueStep = { meadow: 27, snow: 22, sand: 19, mountain: 23 }[biome];
  const defaultHue = hueStart + index * hueStep;
  const hueHints = [
    [/rose|poppy|coral|berry|tulip|hibiscus|peony|ruby|blossom|cliffrose/i, 350],
    [/sun|gold|honey|amber|saffron|ember|peach|sand|dune|heat|sunscale|suncup/i, 42],
    [/moon|twilight|dream|lavender|violet|iris|orchid|aurora|star|comet/i, 274],
    [/ice|snow|frost|glacier|polar|winter|chill|tundra|northwind|blue|silver|cloud|rain|dew|wind|sky|river|crystal|water/i, 205],
    [/fern|moss|clover|jade|mint|leaf|sage|sprout|eagle|stonecrop|willow|granite|ridge|peak|summit/i, 125]
  ];
  const hue = hueHints.find(([pattern]) => pattern.test(name))?.[1] + (index % 4 - 1.5) * 6 || defaultHue;
  const shape = /star|aster/i.test(name) ? 2 : /bell/i.test(name) ? 1 : /lily|iris|orchid/i.test(name) ? 3 : index % 4;
  const petals = /daisy|aster/i.test(name) ? 8 : shape === 2 ? 5 : 5 + index % 4;
  return {
    petal: `hsl(${(hue + (variantIndex >= 0 ? 47 : 0) + 360) % 360} 74% 66%)`,
    center: `hsl(${(hue + 38 + 360) % 360} 88% 55%)`,
    leaf: biome === "snow" ? "#548a80" : biome === "sand" ? "#68854c" : biome === "mountain" ? "#47775c" : "#69a85e",
    petals,
    shape
  };
}

export function flowerSvg(name) {
  const style = flowerStyle(name);
  const petals = Array.from({ length: style.petals }, (_, index) => {
    const angle = index * 360 / style.petals;
    return `<ellipse cx="24" cy="15" rx="${style.shape === 1 ? 3.5 : style.shape === 2 ? 3.8 : 5}" ry="${style.shape === 2 ? 8 : style.shape === 3 ? 9 : 7}" transform="rotate(${angle} 24 24)" fill="${style.petal}" stroke="#724c47" stroke-width="1.5"/>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><path d="M24 28q-4 9-3 16m2-9q-8-7-12-1 6 6 13 4m-1-3q7-8 12-3-4 7-12 6" fill="${style.leaf}" stroke="#3c7149" stroke-width="1.6" stroke-linejoin="round"/>${petals}<circle cx="24" cy="24" r="4.3" fill="${style.center}" stroke="#946938" stroke-width="1.4"/><circle cx="22.8" cy="22.6" r="1.2" fill="#fff1a7"/></svg>`;
}

export function flowerArtwork(name) {
  return `<span class="flower-art" title="${name}" aria-label="${name}">${flowerSvg(name)}</span>`;
}

export function clothingArt(slot, rarityIndex) {
  const main = ["#79a95d", "#5c9ad0", "#a46cba", "#d99b42"][rarityIndex];
  const shade = ["#4e7544", "#3c6b9b", "#75498b", "#a66a2b"][rarityIndex];
  const gold = "#f6d878";
  const outline = "#514a40";
  const shapes = {
    Hat: `<path d="M36 53 40 31Q45 21 56 18q11 6 16 15l4 20Z" fill="${main}"/><path d="M32 51Q55 45 80 51q3 2 0 7-22 8-47 0-5-3-1-7Z" fill="${shade}"/>`,
    Scarf: `<path d="M34 22Q54 31 74 21l-5 15Q62 44 61 53l12 15-12 8-15-19 4-16Q36 38 34 22Z" fill="${main}"/><path d="M37 28q17 8 34 0" fill="none" stroke="${gold}" stroke-width="4"/>`,
    Coat: `<path d="m41 20 15-6 15 7 11 14-9 9-5-7 3 32H34l3-32-5 7-9-9 12-14Z" fill="${main}"/><path d="m46 19 10 14 10-13-7 35-6-4-6 4Z" fill="${shade}"/><path d="M56 34v34" fill="none" stroke="${gold}" stroke-width="3"/>`,
    Gloves: `<path d="M32 31q0-5 5-5t5 5v8-19q0-5 5-5t5 5v18-22q0-5 5-5t5 5v23-18q0-5 5-5t5 5v24q0 12-12 17l-13-3q-10-4-10-14Z" fill="${main}"/><path d="M69 34q0-5 5-5t5 5v8-15q0-5 5-5t5 5v17q0 13-11 19l-10-5q-7-5-7-13Z" fill="${shade}"/>`,
    Trousers: `<path d="M35 17h42l-3 28 8 34H61l-7-27-7 27H30l8-34Z" fill="${main}"/><path d="M37 18h38l-2 12H38Z" fill="${shade}"/><path d="M55 29v23" fill="none" stroke="${gold}" stroke-width="3"/>`,
    Shoes: `<path d="M31 20h17l2 27q2 8 17 10 8 2 8 10v6H28q-6-2-4-8l7-9Z" fill="${main}"/><path d="M60 25h17l1 22q2 8 16 12 7 3 6 10v4H59q-6-2-4-8l7-9Z" fill="${shade}"/><path d="M27 67h66" stroke="${gold}" stroke-width="4"/>`
  };
  const accent = rarityIndex === 0
    ? `<g fill="${gold}" stroke="${outline}" stroke-width="1"><circle cx="56" cy="38" r="3"/><circle cx="50" cy="41" r="3"/><circle cx="62" cy="41" r="3"/><circle cx="53" cy="46" r="3"/><circle cx="59" cy="46" r="3"/></g>`
    : rarityIndex === 1
      ? `<path d="M50 44 64 34m-12 17 14-10" stroke="#e8f4ff" stroke-width="3" stroke-linecap="round"/>`
      : rarityIndex === 2
        ? `<path d="m49 45 7-13 7 13-7 6Z" fill="${gold}" stroke="${outline}" stroke-width="2"/>`
        : `<path d="m56 31 3.5 9 9.5.5-7.5 6 2.5 9L56 50l-8 5 2.5-9-7.5-6 9.5-.5Z" fill="${gold}" stroke="${outline}" stroke-width="2" stroke-linejoin="round"/>`;
  return `<svg viewBox="0 0 112 96" role="img" aria-label="${rarities[rarityIndex]} ${slot.toLowerCase()} illustration"><ellipse cx="56" cy="83" rx="34" ry="5" fill="#46634a" opacity=".22"/><g stroke="${outline}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${shapes[slot]}</g>${accent}<path d="M37 23q6-7 13-8" fill="none" stroke="#fff4dd" stroke-width="3" opacity=".8" stroke-linecap="round"/></svg>`;
}
