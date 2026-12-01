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
  const petalPath = [
      "M24 25C17 21 16 12 24 6c8 6 7 15 0 19Z",
      "M24 26C18 20 17 12 24 7c7 5 6 13 0 19Z",
      "M24 27 21 21l-5-3 5-3 3-9 3 9 5 3-5 3Z",
      "M24 27C18 20 19 11 24 5c5 7 6 15 0 22Z",
    ][style.shape],
    petalHighlight = petalPath.replaceAll("24", "23.5");
  const petals = Array.from({ length: style.petals }, (_, index) => {
    const angle = (index * 360) / style.petals;
    return `<g transform="rotate(${angle} 24 24)"><path d="${petalPath}" fill="${style.petal}" stroke="#594d48" stroke-opacity=".78" stroke-width="1.35" stroke-linejoin="round"/><path d="${petalHighlight}" fill="none" stroke="#fff8e6" stroke-opacity=".52" stroke-width="1.1" stroke-linecap="round"/></g>`;
  }).join("");
  return `<svg xmlns="http://www.w3.org/2000/svg" viewBox="0 0 48 48" aria-hidden="true"><ellipse cx="24" cy="44" rx="8" ry="2.2" fill="#304e3c" opacity=".18"/><path d="M24 25q-4 8-3 19m2-11q-8-7-12-1 6 6 13 4m-1-3q7-8 12-3-4 7-12 6" fill="${style.leaf}" stroke="#3c7149" stroke-width="1.5" stroke-linejoin="round"/><path d="m12 32 8 3m16-3-8 4" fill="none" stroke="#d7e6a3" stroke-opacity=".78" stroke-width="1.1" stroke-linecap="round"/>${petals}<circle cx="24" cy="24" r="5.2" fill="${style.center}" stroke="#594d48" stroke-width="1.35"/><circle cx="22.6" cy="22.5" r="1.5" fill="#fff7d9"/><circle cx="26.2" cy="24" r=".8" fill="#fff1ad"/><circle cx="22.1" cy="25.6" r=".7" fill="#d18449"/></svg>`;
}

export function flowerArtwork(name) {
  return `<span class="flower-art" title="${name}" aria-label="${name}">${flowerSvg(name)}</span>`;
}

const clothingPalettes = [
  ["#79a95d", "#4e7544", "#f6d878"],
  ["#5c9ad0", "#3c6b9b", "#e8f4ff"],
  ["#a46cba", "#75498b", "#f1d8ff"],
  ["#d99b42", "#a66a2b", "#fff0a8"],
  ["#d77972", "#a84f58", "#ffe4c7"],
  ["#59a99b", "#34766e", "#d9fff0"],
  ["#c66d98", "#93476f", "#ffe0ef"],
  ["#586f9e", "#394a72", "#dfeaff"],
];

export function clothingPalette(styleIndex) {
  const [main, shade, trim] =
    clothingPalettes[((styleIndex % clothingPalettes.length) + clothingPalettes.length) % clothingPalettes.length];
  return { main, shade, trim };
}

export function clothingArt(slot, rarityIndex, styleIndex = 0) {
  const { main, shade, trim: gold } = clothingPalette(styleIndex);
  const outline = "#514a40";
  const silhouettes = {
    Hat: [
      `<path d="M36 53 40 31Q45 21 56 18q11 6 16 15l4 20Z" fill="${main}"/><path d="M32 51Q55 45 80 51q3 2 0 7-22 8-47 0-5-3-1-7Z" fill="${shade}"/>`,
      `<path d="M38 43Q38 24 57 20q17 2 22 17-11-3-20 1-10 5-21 5Z" fill="${main}"/><path d="M43 40q17-9 34-3l11 8q-19 2-38 8Z" fill="${shade}"/>`,
      `<path d="m39 49 4-25 8 8 5-16 7 16 9-8 4 25Z" fill="${main}"/><path d="M35 48q21-5 45 0l4 8q-26 8-53 0Z" fill="${shade}"/>`,
      `<path d="M36 53Q38 22 56 17q20 7 22 36l-9-5-6 7-8-7-8 7-5-7Z" fill="${main}"/><path d="M34 52q22-7 46 0v7q-25 7-47 0Z" fill="${shade}"/>`,
    ],
    Scarf: [
      `<path d="M34 22Q54 31 74 21l-5 15Q62 44 61 53l12 15-12 8-15-19 4-16Q36 38 34 22Z" fill="${main}"/><path d="M37 28q17 8 34 0" fill="none" stroke="${gold}" stroke-width="4"/>`,
      `<path d="M35 24q20 13 40 0l-3 17q-18 10-35-1Z" fill="${main}"/><path d="m41 39-2 28 11 3 5-27m11-7 4 5" fill="none" stroke="${shade}" stroke-width="9" stroke-linecap="round"/>`,
      `<path d="M30 23q26 15 52 0l-8 15q-16 8-34 0Z" fill="${main}"/><path d="m40 37-6 27 12 4 9-23m13-8 10 23-10 6-14-23" fill="${shade}"/>`,
      `<path d="M34 25q21 13 40 0l-6 15q-14 8-29 0Z" fill="${main}"/><path d="M45 37q-8 12-7 32l10 4 8-25 8 25 10-4q0-20-9-32Z" fill="${shade}"/><path d="m53 39 5 7 6-7-6-5Z" fill="${gold}"/>`,
    ],
    Coat: [
      `<path d="m41 20 15-6 15 7 11 14-9 9-5-7 3 32H34l3-32-5 7-9-9 12-14Z" fill="${main}"/><path d="m46 19 10 14 10-13-7 35-6-4-6 4Z" fill="${shade}"/><path d="M56 34v34" fill="none" stroke="${gold}" stroke-width="3"/>`,
      `<path d="m41 20 15-6 15 7 10 12-9 8-6-6 2 31H35l2-31-6 6-9-8 10-12Z" fill="${main}"/><path d="M42 20q-6 20 1 43m27-42q9 22 0 42l-14 1V32Z" fill="${shade}"/><path d="m48 28 8 9 9-10" fill="none" stroke="${gold}" stroke-width="3"/>`,
      `<path d="m41 20 15-6 15 7 10 14-9 9-6-7 2 32H34l3-32-6 7-9-9 10-14Z" fill="${main}"/><path d="m46 20 10 13 10-13-5 20H51Z" fill="${shade}"/><path d="M44 48h24m-23 8h22" stroke="${gold}" stroke-width="2.5"/>`,
      `<path d="m41 20 15-6 15 7 12 13-9 9-7-7 4 37H31l4-37-7 7-9-9 12-13Z" fill="${main}"/><path d="M43 18q-8 25-2 53m29-53q8 25 2 53" fill="none" stroke="${shade}" stroke-width="5"/><path d="M46 35q10 8 20 0m-20 10q10 8 20 0" fill="none" stroke="${gold}" stroke-width="2.5"/>`,
    ],
    Gloves: [
      `<path d="M32 31q0-5 5-5t5 5v8-19q0-5 5-5t5 5v18-22q0-5 5-5t5 5v23-18q0-5 5-5t5 5v24q0 12-12 17l-13-3q-10-4-10-14Z" fill="${main}"/><path d="M69 34q0-5 5-5t5 5v8-15q0-5 5-5t5 5v17q0 13-11 19l-10-5q-7-5-7-13Z" fill="${shade}"/>`,
      `<path d="M31 34q0-6 6-6t6 6v-17q0-6 6-6t6 6v20-24q0-6 6-6t6 6v24-19q0-6 6-6t6 6v25q0 13-13 18l-15-4q-12-4-12-17Z" fill="${main}"/><path d="M35 51q17 8 34 0" fill="none" stroke="${gold}" stroke-width="4"/>`,
      `<path d="M33 35q0-5 5-5t5 5V17q0-5 5-5t5 5v23-27q0-5 5-5t5 5v26-21q0-5 5-5t5 5v25q0 12-12 16l-13-3q-10-4-10-15Z" fill="${main}"/><path d="M68 40q0-5 5-5t5 5V22q0-5 5-5t5 5v22q0 12-12 17l-10-5Z" fill="${shade}"/>`,
      `<path d="M30 36q0-6 6-6t6 6V18q0-6 6-6t6 6v24-28q0-6 6-6t6 6v28-22q0-6 6-6t6 6v26q0 12-13 17l-15-4q-12-4-12-17Z" fill="${shade}"/><path d="M35 48q16 8 34 0v8q-17 9-34 0Z" fill="${gold}"/>`,
    ],
    Trousers: [
      `<path d="M35 17h42l-3 28 8 34H61l-7-27-7 27H30l8-34Z" fill="${main}"/><path d="M37 18h38l-2 12H38Z" fill="${shade}"/><path d="M55 29v23" fill="none" stroke="${gold}" stroke-width="3"/>`,
      `<path d="M35 17h42l-3 27 8 35H61l-7-27-7 27H30l8-35Z" fill="${main}"/><path d="M37 18h38v14H37Z" fill="${shade}"/><path d="M44 17v21m23-21v21M44 38h23" fill="none" stroke="${gold}" stroke-width="3"/>`,
      `<path d="M35 17h42l-3 30 9 32H62l-8-26-8 26H29l9-32Z" fill="${main}"/><path d="M37 18h38v12H37Z" fill="${shade}"/><path d="m38 52 11 3m16-3 10 3" stroke="${gold}" stroke-width="3"/>`,
      `<path d="M35 17h42l-3 28 8 34H61l-7-27-7 27H30l8-34Z" fill="${main}"/><path d="M37 18h38v12H37Z" fill="${shade}"/><path d="M40 36h11m11 0h11m-32 8h11m11 0h11" stroke="${gold}" stroke-width="2"/>`,
    ],
    Shoes: [
      `<path d="M31 20h17l2 27q2 8 17 10 8 2 8 10v6H28q-6-2-4-8l7-9Z" fill="${main}"/><path d="M60 25h17l1 22q2 8 16 12 7 3 6 10v4H59q-6-2-4-8l7-9Z" fill="${shade}"/><path d="M27 67h66" stroke="${gold}" stroke-width="4"/>`,
      `<path d="M31 20h17l2 27q2 8 17 10 8 2 8 10v6H28q-6-2-4-8l7-9Z" fill="${main}"/><path d="M60 25h17l1 22q2 8 16 12 7 3 6 10v4H59q-6-2-4-8l7-9Z" fill="${shade}"/><path d="m33 58 16 3m12 2 22 2m-48 5h60" stroke="${gold}" stroke-width="3"/>`,
      `<path d="M33 22h15l2 27q3 8 17 10 8 2 8 9v5H27q-6-3-3-9l7-9Z" fill="${main}"/><path d="M61 27h15l1 22q2 8 16 12 7 3 6 9v3H59q-6-2-4-8l7-9Z" fill="${shade}"/><path d="M28 68h62" stroke="${gold}" stroke-width="4"/>`,
      `<path d="M30 18h19l1 29q2 9 17 11 8 2 8 10v5H27q-6-2-4-8l7-9Z" fill="${main}"/><path d="M60 22h19l1 25q2 9 16 12 7 3 6 9v5H58q-6-2-4-8l7-9Z" fill="${shade}"/><path d="M31 58h17m13 4h26m-59 8h61" stroke="${gold}" stroke-width="3"/>`,
    ],
  };
  const shape = silhouettes[slot]?.[styleIndex % 4];
  if (!shape) throw new Error(`Unknown clothing slot: ${slot}`);
  const motif = [
    `<path d="m49 44 7-5 7 5-7 6Z" fill="${gold}" stroke="${outline}" stroke-width="1.5"/>`,
    `<path d="M45 44q11-10 22 0m-22 6q11-10 22 0" fill="none" stroke="${gold}" stroke-width="2.5"/>`,
    `<g fill="${gold}" stroke="${outline}" stroke-width="1"><circle cx="52" cy="43" r="2.5"/><circle cx="60" cy="43" r="2.5"/><circle cx="56" cy="49" r="2.5"/></g>`,
    `<path d="m56 39 2.5 6 6.5.5-5 4 1.5 6-5.5-3.5-5.5 3.5 1.5-6-5-4 6.5-.5Z" fill="${gold}" stroke="${outline}" stroke-width="1.5" stroke-linejoin="round"/>`,
  ][styleIndex % 4];
  const accent = rarityIndex === 0
    ? `<g fill="${gold}" stroke="${outline}" stroke-width="1"><circle cx="56" cy="38" r="3"/><circle cx="50" cy="41" r="3"/><circle cx="62" cy="41" r="3"/><circle cx="53" cy="46" r="3"/><circle cx="59" cy="46" r="3"/></g>`
    : rarityIndex === 1
      ? `<path d="M50 44 64 34m-12 17 14-10" stroke="#e8f4ff" stroke-width="3" stroke-linecap="round"/>`
      : rarityIndex === 2
        ? `<path d="m49 45 7-13 7 13-7 6Z" fill="${gold}" stroke="${outline}" stroke-width="2"/>`
        : `<path d="m56 31 3.5 9 9.5.5-7.5 6 2.5 9L56 50l-8 5 2.5-9-7.5-6 9.5-.5Z" fill="${gold}" stroke="${outline}" stroke-width="2" stroke-linejoin="round"/>`;
  return `<svg viewBox="0 0 112 96" role="img" aria-label="${rarities[rarityIndex]} ${slot.toLowerCase()} illustration"><ellipse cx="56" cy="83" rx="34" ry="5" fill="#46634a" opacity=".22"/><g stroke="${outline}" stroke-width="3" stroke-linejoin="round" stroke-linecap="round">${shape}</g>${motif}${accent}<path d="M37 23q6-7 13-8" fill="none" stroke="#fff4dd" stroke-width="3" opacity=".8" stroke-linecap="round"/></svg>`;
}
