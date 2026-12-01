import "./styles.css";
import {
  allFlowers,
  biomeFlowerNames,
  clothingNames,
  crystals,
  flowerBundlePrice,
  flowerBundleSize,
  flowerRespawnGameMinutes,
  gardenCapacity,
  gardenGrowthGameMinutes,
  getQuestReward,
  housePrice,
  manualSaveKey,
  prices,
  rarities,
  recipes,
  slots,
  variants,
} from "./game-data.js";
import {
  clothingPalette,
  clothingArt,
  flowerArtwork,
  flowerSvg,
} from "./artwork.js";
import {
  GameState,
  MAX_LEVEL,
  xpRequiredForLevel,
} from "./game-state.js";
import { GameWorld, seededRandom } from "./game-world.js";

class PotionGardenGame {
  constructor() {
    this.state = new GameState(recipes);
    this.world = new GameWorld();
    this.start();
  }

  start() {
    const state = this.state;
    const world = this.world;
    const canvas = document.getElementById("world"),
      ctx = canvas.getContext("2d"),
      panel = document.getElementById("panel");
    const layout = document.querySelector(".layout"),
      rightMenu = document.getElementById("right-menu"),
      menuToggle = document.getElementById("menu-toggle"),
      weatherStatus = document.getElementById("weather-status");
    const flowerImages = new Map();
    const gameDayRealTime = 60 * 60 * 1000,
      minZoom = 0.5,
      maxZoom = 4,
      activeTouches = new Map();
    const {
      width: W,
      height: H,
      nodes,
      decor,
      biomeZones,
      shops,
      biomeInfo,
      loreObjects,
      characters,
      homeSite,
    } = world;
    const keys = {},
      movementCodes = [
        "ArrowUp",
        "ArrowDown",
        "ArrowLeft",
        "ArrowRight",
        "KeyW",
        "KeyA",
        "KeyS",
        "KeyD",
      ];
    let vw = 0,
      vh = 0,
      zoom = minZoom,
      cameraX = state.player.x,
      cameraY = state.player.y,
      cameraFollowsPlayer = true,
      panPointerId = null,
      panStart = null,
      pinchStart = null,
      suppressMapClickUntil = 0,
      lastClockUpdate = performance.now(),
      lastClockMinute = -1,
      lastSavedGameHour = Math.floor(state.gameMinutes / 60),
      noticeTimer,
      celebrationTimer,
      transformTimer = null,
      mixTimer = null,
      mixFeedbackTimer = null,
      mixFeedback = null,
      gathering = null,
      puddlePlayerIsIn = null,
      splash = null,
      walkTarget = null,
      moving = false,
      currentCharacter = null;
    const characterModal = document.getElementById("character-modal");
    const rand = seededRandom;
    function gameSnapshot() {
      return state.snapshot();
    }
    function escapeHtml(value) {
      return String(value).replace(/[&<>"']/g, (character) => {
        const entities = {
          "&": "&amp;",
          "<": "&lt;",
          ">": "&gt;",
          '"': "&quot;",
          "'": "&#39;",
        };
        return entities[character];
      });
    }
    function flowerIsTrampled(node) {
      return (
        node.type === "flower" &&
        state.flowerRespawns[node.id] > state.gameMinutes
      );
    }
    function nodeUnavailable(node) {
      return state.collected.has(node.id) || flowerIsTrampled(node);
    }
    function trampleFlowersOnPath(fromX, fromY, toX, toY) {
      const dx = toX - fromX,
        dy = toY - fromY,
        lengthSquared = dx * dx + dy * dy;
      if (!lengthSquared) return;
      let trampledCount = 0;
      nodes.forEach((node) => {
        if (node.type !== "flower" || nodeUnavailable(node)) return;
        const progress = Math.max(
            0,
            Math.min(
              1,
              ((node.x - fromX) * dx + (node.y - fromY) * dy) /
                lengthSquared,
            ),
          ),
          distance = Math.hypot(
            node.x - (fromX + progress * dx),
            node.y - (fromY + progress * dy),
          );
        if (distance <= 20) {
          state.flowerRespawns[node.id] =
            state.gameMinutes + flowerRespawnGameMinutes;
          trampledCount++;
        }
      });
      if (trampledCount) {
        save();
        tell(
          trampledCount === 1
            ? "A flower was trampled. It will bloom again in 1 game hour."
            : `${trampledCount} flowers were trampled. They will bloom again in 1 game hour.`,
        );
      }
    }
    function save() {
      state.save();
    }
    function restoreSnapshot(data) {
      state.restore(data);
    }
    function tell(text) {
      const n = document.getElementById("notice");
      n.textContent = text;
      n.classList.add("show");
      clearTimeout(noticeTimer);
      noticeTimer = setTimeout(() => n.classList.remove("show"), 1900);
    }
    function awardExperience(amount, activity) {
      if (state.level >= MAX_LEVEL) return;
      const levelsGained = state.earnExperience(amount);
      save();
      updateHeader();
      if (levelsGained > 0) {
        const gold = levelsGained * 10;
        celebrate(
          "coins",
          "Level up!",
          `Level ${state.level} · +${gold} gold`,
          "⭐",
        );
        tell(`Level ${state.level}! +${gold} gold!`);
      } else tell(`+${amount} XP · ${activity}`);
    }
    function celebrate(kind, title, message, icon) {
      const box = document.getElementById("celebration");
      box.className = "celebration " + kind;
      document.getElementById("celebration-icon").textContent = icon;
      document.getElementById("celebration-title").textContent = title;
      document.getElementById("celebration-message").textContent = message;
      box.setAttribute("aria-hidden", "false");
      void box.offsetWidth;
      box.classList.add("show");
      clearTimeout(celebrationTimer);
      celebrationTimer = setTimeout(() => {
        box.classList.remove("show");
        box.setAttribute("aria-hidden", "true");
      }, 1700);
    }
    function resize() {
      const r = canvas.getBoundingClientRect();
      const dpr = Math.min(devicePixelRatio || 1, 2);
      canvas.width = Math.floor(r.width * dpr);
      canvas.height = Math.floor(r.height * dpr);
      ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
      vw = r.width;
      vh = r.height;
    }
    function cameraView() {
      const visibleWidth = vw / zoom,
        visibleHeight = vh / zoom,
        halfWidth = visibleWidth / 2,
        halfHeight = visibleHeight / 2;
      cameraX =
        visibleWidth >= W
          ? W / 2
          : Math.max(halfWidth, Math.min(W - halfWidth, cameraX));
      cameraY =
        visibleHeight >= H
          ? H / 2
          : Math.max(halfHeight, Math.min(H - halfHeight, cameraY));
      return {
        sx: cameraX - halfWidth,
        sy: cameraY - halfHeight,
        visibleWidth,
        visibleHeight,
      };
    }
    function randomWeatherInterval() {
      return 120 + Math.random() * 60;
    }
    function createPuddle(createdAt) {
      const angle = Math.random() * Math.PI * 2,
        distance = 90 + Math.random() * 220,
        x = Math.max(
          35,
          Math.min(W - 35, state.player.x + Math.cos(angle) * distance),
        ),
        y = Math.max(
          35,
          Math.min(H - 35, state.player.y + Math.sin(angle) * distance),
        );
      state.puddles.push({
        x,
        y,
        size: 12 + Math.random() * 10,
        expiresAt: createdAt + 30,
      });
      if (state.puddles.length > 80) state.puddles.shift();
    }
    function updateWeather() {
      let changed = false;
      const now = state.gameMinutes,
        remainingPuddles = state.puddles.filter(
          (puddle) => puddle.expiresAt > now,
        );
      if (remainingPuddles.length !== state.puddles.length) {
        state.puddles = remainingPuddles;
        changed = true;
      }
      if (state.weather.type !== "clear" && now >= state.weather.endsAt) {
        state.weather.type = "clear";
        state.weather.endsAt = 0;
        state.weather.nextPuddleAt = 0;
        changed = true;
      }
      if (state.weather.type === "clear" && now >= state.weather.nextAt) {
        const startsAt = state.weather.nextAt;
        if (now < startsAt + 20) {
          state.weather.type = Math.random() < 0.5 ? "rain" : "snow";
          state.weather.endsAt = startsAt + 20;
          state.weather.nextPuddleAt =
            state.weather.type === "rain" ? startsAt : 0;
          state.weather.nextAt = startsAt + randomWeatherInterval();
        } else {
          state.weather.nextAt = startsAt + randomWeatherInterval();
          while (state.weather.nextAt <= now)
            state.weather.nextAt += randomWeatherInterval();
        }
        changed = true;
      }
      if (state.weather.type === "rain") {
        while (
          state.weather.nextPuddleAt < state.weather.endsAt &&
          state.weather.nextPuddleAt <= now
        ) {
          if (state.weather.nextPuddleAt + 30 > now)
            createPuddle(state.weather.nextPuddleAt);
          state.weather.nextPuddleAt += 2;
          changed = true;
        }
      }
      return changed;
    }
    function updateGameClock(now) {
      const elapsed = Math.max(0, now - lastClockUpdate);
      lastClockUpdate = now;
      state.gameMinutes += (elapsed * 1440) / gameDayRealTime;
      const weatherChanged = updateWeather();
      const totalMinutes = Math.floor(state.gameMinutes),
        minuteOfDay = totalMinutes % 1440,
        hour = Math.floor(minuteOfDay / 60),
        minute = minuteOfDay % 60,
        isNight = hour >= 20;
      if (totalMinutes !== lastClockMinute) {
        const day = Math.floor(totalMinutes / 1440) + 1,
          time = `${String(hour).padStart(2, "0")}:${String(minute).padStart(2, "0")}`,
          clock = document.getElementById("game-clock");
        clock.textContent = `${isNight ? "🌙" : "☀️"} ${time} · Day ${day}`;
        clock.classList.toggle("night", isNight);
        clock.setAttribute(
          "aria-label",
          `Day ${day}, ${time}, ${isNight ? "moonlit night" : "daytime"}`,
        );
        lastClockMinute = totalMinutes;
        if (state.tab === "home") refreshHomePanel();
      }
      const gameHour = Math.floor(state.gameMinutes / 60);
      if (gameHour !== lastSavedGameHour || weatherChanged) {
        state.save();
        lastSavedGameHour = gameHour;
      }
      return isNight;
    }
    function drawMoonlight() {
      const radius = Math.max(vw, vh) * 0.9,
        light = ctx.createRadialGradient(
          vw / 2,
          vh / 2,
          radius * 0.08,
          vw / 2,
          vh / 2,
          radius,
        );
      light.addColorStop(0, "rgba(12, 21, 54, 0.12)");
      light.addColorStop(0.55, "rgba(12, 21, 54, 0.32)");
      light.addColorStop(1, "rgba(12, 21, 54, 0.56)");
      ctx.fillStyle = light;
      ctx.fillRect(0, 0, vw, vh);
    }
    function drawPuddles(sx, sy, visibleWidth, visibleHeight) {
      state.puddles.forEach((puddle) => {
        if (
          puddle.x < sx - puddle.size ||
          puddle.x > sx + visibleWidth + puddle.size ||
          puddle.y < sy - puddle.size ||
          puddle.y > sy + visibleHeight + puddle.size
        )
          return;
        ctx.fillStyle = "#397a7955";
        ctx.strokeStyle = "#477f7966";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.ellipse(
          puddle.x,
          puddle.y,
          puddle.size,
          puddle.size * 0.48,
          -0.08,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = "#e3f6e4aa";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.ellipse(
          puddle.x - puddle.size * 0.2,
          puddle.y - puddle.size * 0.08,
          puddle.size * 0.42,
          puddle.size * 0.13,
          -0.08,
          Math.PI * 1.08,
          Math.PI * 1.82,
        );
        ctx.stroke();
      });
    }
    function drawPuddleSplash(t) {
      if (!splash) return;
      const progress = (t - splash.started) / 420;
      if (progress >= 1) {
        splash = null;
        return;
      }
      ctx.save();
      ctx.globalAlpha = 1 - progress;
      ctx.strokeStyle = "#e7ffff";
      ctx.lineWidth = 2;
      for (let wave = 0; wave < 2; wave++) {
        const waveProgress = Math.max(0, progress - wave * 0.3);
        ctx.beginPath();
        ctx.ellipse(
          splash.x,
          splash.y + 28,
          5 + waveProgress * 15,
          2 + waveProgress * 7,
          0,
          0,
          Math.PI * 2,
        );
        ctx.stroke();
      }
      ctx.fillStyle = "#efffff";
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.arc(
          splash.x + side * (5 + progress * 10),
          splash.y + 24 - progress * (8 + (side > 0 ? 5 : 0)),
          1.5,
          0,
          Math.PI * 2,
        );
        ctx.fill();
      }
      ctx.restore();
    }
    function updatePuddleSplash() {
      const puddle = state.puddles.find(
        (item) =>
          Math.hypot(item.x - state.player.x, item.y - state.player.y) <
          item.size + 10,
      );
      if (puddle === puddlePlayerIsIn) return;
      puddlePlayerIsIn = puddle || null;
      if (puddle) {
        splash = {
          x: state.player.x,
          y: state.player.y,
          started: performance.now(),
        };
        tell("Splash! 💦");
      }
    }
    function drawWeatherEffects(t) {
      const type = state.weather.type;
      if (type === "clear") return;
      ctx.save();
      if (type === "rain") {
        ctx.strokeStyle = "#e1f4ff99";
        ctx.lineWidth = 1.5;
        for (let index = 0; index < 90; index++) {
          const x = (seededRandom(1100 + index) * vw + t * 0.16) % vw,
            y = (seededRandom(2200 + index) * vh + t * 0.42) % vh;
          ctx.beginPath();
          ctx.moveTo(x, y);
          ctx.lineTo(x - 4, y + 11);
          ctx.stroke();
        }
      } else {
        ctx.fillStyle = "#fffdf0dd";
        for (let index = 0; index < 45; index++) {
          const x =
              (seededRandom(3300 + index) * vw +
                Math.sin(t / 900 + index) * 14 +
                vw) %
              vw,
            y = (seededRandom(4400 + index) * vh + t * 0.025) % vh,
            radius = 1.5 + seededRandom(5500 + index) * 2;
          ctx.beginPath();
          ctx.arc(x, y, radius, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.restore();
    }
    function updateWeatherStatus() {
      const weather = state.weather;
      if (weather.type === "clear") {
        weatherStatus.hidden = true;
        return;
      }
      const label =
          weather.type === "rain" ? "🌧 Rain" : "❄ Snow",
        remaining = Math.ceil(Math.max(0, weather.endsAt - state.gameMinutes)),
        text = `${label} · ${remaining} min left`;
      weatherStatus.hidden = false;
      if (weatherStatus.textContent !== text)
        weatherStatus.textContent = text;
    }
    window.addEventListener("resize", resize);
    resize();
    function flowerImage(n) {
      let image = flowerImages.get(n.flower);
      if (!image) {
        image = new Image();
        image.src =
          "data:image/svg+xml;charset=utf-8," +
          encodeURIComponent(flowerSvg(n.flower));
        flowerImages.set(n.flower, image);
      }
      return image;
    }
    function drawFlower(n) {
      const image = flowerImage(n);
      if (image.complete && image.naturalWidth)
        ctx.drawImage(image, n.x - 20, n.y - 20, 40, 40);
    }
    function drawTrampledFlower(n) {
      const image = flowerImage(n);
      if (!image.complete || !image.naturalWidth) return;
      ctx.save();
      ctx.globalAlpha = 0.42;
      ctx.fillStyle = "#594a3b";
      ctx.beginPath();
      ctx.ellipse(n.x + 2, n.y + 13, 17, 4, -0.12, 0, Math.PI * 2);
      ctx.fill();
      ctx.translate(n.x, n.y + 12);
      ctx.scale(1, 0.38);
      ctx.drawImage(image, -20, -20, 40, 40);
      ctx.restore();
    }
    function drawCrystal(n, t) {
      const x = n.x,
        y = n.y - 2,
        colors = [
          "#c58af0",
          "#62d6e0",
          "#f18caa",
          "#80cf9c",
          "#78aef2",
          "#ffc875",
        ],
        c = colors[n.kind % colors.length];
      ctx.fillStyle = "#4a7547";
      ctx.beginPath();
      ctx.ellipse(x, y + 25, 16, 5, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.save();
      ctx.translate(x, y);
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(15, -7);
      ctx.lineTo(12, 15);
      ctx.lineTo(0, 23);
      ctx.lineTo(-13, 13);
      ctx.lineTo(-16, -7);
      ctx.closePath();
      ctx.fillStyle = c;
      ctx.strokeStyle = "#43536b";
      ctx.lineWidth = 2.5;
      ctx.lineJoin = "round";
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(1, 2);
      ctx.lineTo(-16, -7);
      ctx.closePath();
      ctx.fillStyle = "#fff7db88";
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(0, -24);
      ctx.lineTo(15, -7);
      ctx.lineTo(1, 2);
      ctx.closePath();
      ctx.fillStyle = "#ffffff99";
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(-16, -7);
      ctx.lineTo(1, 2);
      ctx.lineTo(-13, 13);
      ctx.closePath();
      ctx.fillStyle = "#00000012";
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(15, -7);
      ctx.lineTo(12, 15);
      ctx.lineTo(1, 2);
      ctx.closePath();
      ctx.fillStyle = "#00000020";
      ctx.fill();
      ctx.restore();
      const sparkle = 0.45 + 0.35 * (0.5 + 0.5 * Math.sin(t / 370 + n.kind));
      ctx.globalAlpha = sparkle;
      ctx.fillStyle = "#fff9db";
      ctx.beginPath();
      ctx.arc(x + 19, y - 17, 2.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 1;
    }
    function drawTree(d) {
      const x = d.x,
        y = d.y,
        s = d.size;
      ctx.fillStyle = "#426846";
      ctx.beginPath();
      ctx.ellipse(x + 3, y + s * 0.72, s * 1.35, s * 0.48, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#805c3c";
      ctx.strokeStyle = "#4a543c";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(x - s * 0.19, y - s * 0.08, s * 0.38, s * 1.02, 5);
      ctx.fill();
      ctx.stroke();
      const greens = ["#477d50", "#5d9655", "#70a658"];
      [
        [-0.55, -0.35, 0.72],
        [0.18, -0.63, 0.88],
        [0.69, -0.28, 0.68],
        [-0.13, 0.05, 0.79],
      ].forEach((a, i) => {
        const cx = x + a[0] * s,
          cy = y + a[1] * s,
          r = s * a[2];
        ctx.beginPath();
        ctx.arc(cx, cy, r, 0, Math.PI * 2);
        ctx.fillStyle = greens[(i + d.type) % greens.length];
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#426846";
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(cx - r * 0.28, cy - r * 0.32, r * 0.25, 0, Math.PI * 2);
        ctx.fillStyle = "#b3cc75";
        ctx.globalAlpha = 0.48;
        ctx.fill();
        ctx.globalAlpha = 1;
      });
    }
    function drawBush(d) {
      const x = d.x,
        y = d.y,
        s = d.size;
      ctx.fillStyle = "#54814c";
      ctx.beginPath();
      ctx.ellipse(x, y + 4, s * 1.4, s * 0.62, 0, 0, Math.PI * 2);
      ctx.fill();
      [
        [-0.65, 0, 0.65],
        [0, -0.3, 0.8],
        [0.63, 0.03, 0.62],
      ].forEach((a, i) => {
        ctx.beginPath();
        ctx.arc(x + a[0] * s, y + a[1] * s, s * a[2], 0, Math.PI * 2);
        ctx.fillStyle = ["#5c9853", "#75ad5c", "#679c50"][i];
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#416b48";
        ctx.stroke();
      });
    }
    function drawDecor(d) {
      if (d.type === 0) {
        drawTree(d);
        return;
      }
      if (d.type === 1) {
        drawBush(d);
        return;
      }
      if (d.type === 2) {
        ctx.fillStyle = "#56734d";
        ctx.beginPath();
        ctx.ellipse(
          d.x,
          d.y + 3,
          d.size * 1.2,
          d.size * 0.7,
          0,
          0,
          Math.PI * 2,
        );
        ctx.fill();
        ctx.beginPath();
        ctx.moveTo(d.x - d.size, d.y + 3);
        ctx.lineTo(d.x - d.size * 0.45, d.y - d.size * 0.65);
        ctx.lineTo(d.x + d.size * 0.35, d.y - d.size * 0.8);
        ctx.lineTo(d.x + d.size, d.y + 2);
        ctx.quadraticCurveTo(d.x, d.y + d.size * 0.72, d.x - d.size, d.y + 3);
        ctx.fillStyle = "#9a9872";
        ctx.fill();
        ctx.lineWidth = 2;
        ctx.strokeStyle = "#586a4e";
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(d.x - d.size * 0.32, d.y - d.size * 0.42);
        ctx.lineTo(d.x + d.size * 0.24, d.y - d.size * 0.58);
        ctx.strokeStyle = "#c6bd91";
        ctx.lineWidth = 2;
        ctx.stroke();
        return;
      }
      if (d.type === 3) {
        for (let i = 0; i < 3; i++) {
          const x = d.x + (i - 1) * 8,
            y = d.y + Math.sin(i * 2) * 4;
          ctx.strokeStyle = "#4b834b";
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(x, y + 9);
          ctx.quadraticCurveTo(x - 3, y, x + (i - 1) * 3, y - 9);
          ctx.stroke();
          ctx.fillStyle = i % 2 ? "#f1cb65" : "#e99791";
          ctx.beginPath();
          ctx.arc(x + (i - 1) * 3, y - 9, 3.2, 0, Math.PI * 2);
          ctx.fill();
        }
      } else {
        ctx.strokeStyle = "#729856";
        ctx.lineWidth = 2;
        for (let i = -1; i <= 1; i++) {
          ctx.beginPath();
          ctx.moveTo(d.x + i * 4, d.y + 5);
          ctx.quadraticCurveTo(d.x + i * 8, d.y - 2, d.x + i * 10, d.y - 9);
          ctx.stroke();
        }
      }
    }
    function drawLoreObject(object, t) {
      const pulse = 0.55 + 0.18 * Math.sin(t / 430 + object.x * 0.01),
        bob = Math.sin(t / 520 + object.y * 0.01) * 3,
        x = object.x,
        y = object.y,
        color = {
          meadow: "#e9c665",
          snow: "#91dce7",
          sand: "#f2ae54",
          mountain: "#b9a2ed",
        }[object.biome];
      ctx.save();
      ctx.translate(x, y + bob);
      ctx.fillStyle = "#405e46";
      ctx.beginPath();
      ctx.ellipse(0, 39, 65, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = 0.3 + pulse * 0.3;
      ctx.strokeStyle = color;
      ctx.lineWidth = 3;
      ctx.beginPath();
      const ringProgress = (t / 1500) % 1;
      ctx.ellipse(0, 34, 37 + ringProgress * 27, 8 + ringProgress * 5, 0, 0, Math.PI * 2);
      ctx.stroke();
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#d9c28b";
      ctx.strokeStyle = "#6b604b";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(0, 30, 55, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      if (object.id === "listening-willow") {
        ctx.fillStyle = "#86563a";
        ctx.beginPath();
        ctx.roundRect(-13, -35, 26, 67, [9, 9, 4, 4]);
        ctx.fill();
        ctx.stroke();
        ctx.lineWidth = 8;
        ctx.lineCap = "round";
        ctx.strokeStyle = "#86563a";
        ctx.beginPath();
        ctx.moveTo(-2, -15);
        ctx.quadraticCurveTo(-31, -42, -39, -57);
        ctx.moveTo(2, -17);
        ctx.quadraticCurveTo(32, -40, 40, -59);
        ctx.stroke();
        [
          [-29, -53, 26, "#709665"],
          [0, -68, 34, "#88aa69"],
          [29, -53, 26, "#789c61"],
          [-6, -45, 28, "#9ab976"],
        ].forEach(([cx, cy, radius, leafColor]) => {
          ctx.fillStyle = leafColor;
          ctx.beginPath();
          ctx.arc(cx, cy, radius, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#526c4b";
          ctx.lineWidth = 2;
          ctx.stroke();
        });
        for (let index = 0; index < 7; index++) {
          const angle = (index / 7) * Math.PI * 2 + t / 1800,
            fx = Math.cos(angle) * 47,
            fy = -47 + Math.sin(angle) * 24;
          ctx.fillStyle = index % 2 ? "#f5d875" : "#fff3c2";
          ctx.beginPath();
          ctx.arc(fx, fy, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      } else if (object.id === "pondside-story-stone") {
        const stone = ctx.createLinearGradient(-34, -60, 34, 28);
        stone.addColorStop(0, "#d5d2c0");
        stone.addColorStop(0.55, "#898f83");
        stone.addColorStop(1, "#58685d");
        ctx.fillStyle = stone;
        ctx.beginPath();
        ctx.moveTo(-39, 25);
        ctx.lineTo(-34, -23);
        ctx.lineTo(-13, -57);
        ctx.lineTo(13, -63);
        ctx.lineTo(35, -29);
        ctx.lineTo(40, 25);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#bedfc5";
        ctx.beginPath();
        ctx.arc(0, -19, 16, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#f8e9ae";
        ctx.lineWidth = 3;
        for (const radius of [23, 31]) {
          ctx.beginPath();
          ctx.ellipse(0, -19, radius, radius * 0.62, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
      } else if (object.id === "frostbell-arch") {
        ctx.strokeStyle = "#536f82";
        ctx.lineWidth = 17;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-43, 26);
        ctx.lineTo(-43, -22);
        ctx.quadraticCurveTo(-42, -70, 0, -70);
        ctx.quadraticCurveTo(42, -70, 43, -22);
        ctx.lineTo(43, 26);
        ctx.stroke();
        ctx.strokeStyle = "#b4e7e8";
        ctx.lineWidth = 9;
        ctx.stroke();
        ctx.strokeStyle = "#e5f7f1";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.save();
        ctx.translate(0, -48);
        ctx.rotate(Math.sin(t / 420) * 0.16);
        ctx.fillStyle = "#f4d276";
        ctx.beginPath();
        ctx.moveTo(-13, -6);
        ctx.quadraticCurveTo(-12, 3, -8, 9);
        ctx.lineTo(8, 9);
        ctx.quadraticCurveTo(12, 3, 13, -6);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#806444";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(0, -6, 13, Math.PI, 0);
        ctx.stroke();
        ctx.restore();
      } else if (object.id === "aurora-lookout") {
        for (let band = 0; band < 3; band++) {
          ctx.globalAlpha = 0.38 + pulse * 0.25;
          ctx.strokeStyle = ["#92ded0", "#a9b5ed", "#f0ca78"][band];
          ctx.lineWidth = 8;
          ctx.beginPath();
          ctx.ellipse(0, -38, 48 - band * 7, 26 + band * 2, band * 0.25, Math.PI * 1.08, Math.PI * 1.92);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#647b76";
        ctx.beginPath();
        ctx.moveTo(-47, 28);
        ctx.lineTo(-28, -11);
        ctx.lineTo(-12, 9);
        ctx.lineTo(7, -28);
        ctx.lineTo(31, 10);
        ctx.lineTo(43, -4);
        ctx.lineTo(53, 28);
        ctx.closePath();
        ctx.fill();
        ctx.strokeStyle = "#435852";
        ctx.lineWidth = 2;
        ctx.stroke();
        ctx.fillStyle = "#f5d984";
        ctx.beginPath();
        ctx.arc(7, -28, 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (object.id === "sun-cup-arch") {
        const sand = ctx.createLinearGradient(-45, -60, 45, 25);
        sand.addColorStop(0, "#efd097");
        sand.addColorStop(1, "#ad7744");
        ctx.fillStyle = sand;
        ctx.strokeStyle = "#755337";
        ctx.lineWidth = 3;
        ctx.beginPath();
        ctx.moveTo(-43, 28);
        ctx.lineTo(-43, -18);
        ctx.quadraticCurveTo(-42, -67, 0, -67);
        ctx.quadraticCurveTo(42, -67, 43, -18);
        ctx.lineTo(43, 28);
        ctx.lineTo(23, 28);
        ctx.lineTo(23, -18);
        ctx.quadraticCurveTo(22, -43, 0, -43);
        ctx.quadraticCurveTo(-22, -43, -23, -18);
        ctx.lineTo(-23, 28);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#f4d577";
        ctx.beginPath();
        ctx.arc(0, -47, 9 + pulse * 4, 0, Math.PI * 2);
        ctx.fill();
      } else if (object.id === "quiet-oasis") {
        ctx.fillStyle = "#638b69";
        ctx.beginPath();
        ctx.ellipse(0, 21, 49, 17, 0, 0, Math.PI * 2);
        ctx.fill();
        const water = ctx.createLinearGradient(0, 4, 0, 39);
        water.addColorStop(0, "#a9e3d5");
        water.addColorStop(1, "#4c9fa0");
        ctx.fillStyle = water;
        ctx.beginPath();
        ctx.ellipse(0, 17, 39, 12, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#e3fff1";
        ctx.lineWidth = 2;
        for (let ripple = 0; ripple < 3; ripple++) {
          const width = 8 + ((t / 55 + ripple * 13) % 29);
          ctx.globalAlpha = 1 - width / 40;
          ctx.beginPath();
          ctx.ellipse(0, 15, width, 3 + width * 0.13, 0, 0, Math.PI * 2);
          ctx.stroke();
        }
        ctx.globalAlpha = 1;
        ctx.fillStyle = "#f4d577";
        ctx.beginPath();
        ctx.arc(0, -26 + Math.sin(t / 260) * 5, 8, 0, Math.PI * 2);
        ctx.fill();
      } else if (object.id === "cloudstep-cairn") {
        const stones = [
          [-1, 13, 39, 20, "#778b83"],
          [0, -5, 32, 18, "#a3b4a9"],
          [-2, -22, 23, 16, "#738a80"],
          [0, -39, 14, 14, "#b8c5a5"],
        ];
        stones.forEach(([cx, cy, width, height, stoneColor]) => {
          ctx.fillStyle = stoneColor;
          ctx.beginPath();
          ctx.ellipse(cx, cy, width / 2, height / 2, -0.08, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#495e58";
          ctx.lineWidth = 2;
          ctx.stroke();
        });
        ctx.fillStyle = "#e6d58d";
        ctx.beginPath();
        ctx.moveTo(0, -70);
        ctx.lineTo(10, -48);
        ctx.lineTo(0, -40);
        ctx.lineTo(-10, -48);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else {
        ctx.strokeStyle = "#654c3d";
        ctx.lineWidth = 8;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(-49, 23);
        ctx.quadraticCurveTo(-20, 10, 4, 17);
        ctx.quadraticCurveTo(27, 24, 49, 8);
        ctx.stroke();
        ctx.fillStyle = "#aa774c";
        ctx.beginPath();
        ctx.ellipse(0, -4, 43, 23, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = "#634634";
        ctx.lineWidth = 3;
        ctx.stroke();
        ctx.fillStyle = "#e2c78e";
        ctx.beginPath();
        ctx.ellipse(0, -10, 32, 13, 0, 0, Math.PI * 2);
        ctx.fill();
        for (const side of [-1, 1]) {
          ctx.fillStyle = side < 0 ? "#d9e8e2" : "#ecd194";
          ctx.beginPath();
          ctx.ellipse(side * 11, -16, 7, 10, side * -0.18, 0, Math.PI * 2);
          ctx.fill();
          ctx.strokeStyle = "#6d5943";
          ctx.lineWidth = 1.5;
          ctx.stroke();
        }
      }
      ctx.globalAlpha = 0.65 + pulse * 0.35;
      ctx.fillStyle = "#fff2bc";
      for (let index = 0; index < 4; index++) {
        const angle = t / 900 + (index * Math.PI) / 2,
          sx = Math.cos(angle) * 53,
          sy = -35 + Math.sin(angle) * 22;
        ctx.beginPath();
        ctx.arc(sx, sy, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.globalAlpha = 1;
      ctx.fillStyle = "#fff4d8";
      ctx.strokeStyle = "#6a5433";
      ctx.lineWidth = 2;
      ctx.font = "bold 11px system-ui";
      ctx.textAlign = "center";
      const labelWidth = Math.max(72, ctx.measureText(object.title).width + 20);
      ctx.beginPath();
      ctx.roundRect(-labelWidth / 2, 45, labelWidth, 20, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#526b49";
      ctx.fillText(object.title, 0, 55);
      ctx.textBaseline = "alphabetic";
      ctx.restore();
    }
    function renderCharacterDialog() {
      if (!currentCharacter) return;
      document.getElementById("character-name").textContent =
        currentCharacter.name;
      document.getElementById("character-role").textContent =
        currentCharacter.role;
      document.getElementById("character-dialogue").textContent =
        currentCharacter.dialogue;
      const portrait = document.getElementById("character-portrait"),
        task = document.getElementById("character-task"),
        taskTitle = document.getElementById("character-task-title"),
        taskCopy = document.getElementById("character-task-copy"),
        taskProgress = document.getElementById("character-task-progress"),
        taskReward = document.getElementById("character-task-reward"),
        taskAction = document.getElementById("character-task-action"),
        gardenAction = document.getElementById("character-open-garden"),
        vendorItems = document.getElementById("character-vendor-items");
      portrait.textContent = currentCharacter.name.slice(0, 1);
      portrait.style.backgroundColor = currentCharacter.coatColor;
      task.hidden = false;
      taskAction.hidden = true;
      taskAction.disabled = false;
      gardenAction.hidden = true;
      vendorItems.hidden = true;
      vendorItems.innerHTML = "";

      if (currentCharacter.vendor) {
        const availableFlowers = Object.entries(state.flowers).filter(
          ([, count]) => count >= flowerBundleSize,
        );
        taskTitle.textContent = "Flower trader";
        taskCopy.textContent = `Sell a bundle of ${flowerBundleSize} matching flowers for ${flowerBundlePrice} gold.`;
        taskProgress.textContent = "Your gathered bag is checked for bundles.";
        taskReward.textContent = "Every bundle must contain the same flower.";
        vendorItems.hidden = false;
        vendorItems.innerHTML = availableFlowers.length
          ? availableFlowers
              .map(
                ([flower, count]) =>
                  `<div class="garden-seed-row"><span class="name">${allFlowers.includes(flower) || variants.includes(flower) ? flowerEmoji(flower) : "🌼"} ${escapeHtml(flower)} · ×${count}</span><button class="action" data-sell-flowers="${escapeHtml(flower)}">Sell ${flowerBundleSize} · ${flowerBundlePrice}g</button></div>`,
              )
              .join("")
          : `<div class="empty">Gather ${flowerBundleSize} of the same flower to sell a bundle.</div>`;
      } else if (currentCharacter.homeBroker) {
        if (state.houseOwned) {
          taskTitle.textContent = "Your meadow home";
          taskCopy.textContent =
            "Your house is built. Gather flowers for seeds, then plant them in the garden.";
          taskProgress.textContent = `${state.gardenPlants.length}/${gardenCapacity} garden spaces filled`;
          taskReward.textContent = "";
          gardenAction.hidden = false;
        } else {
          taskTitle.textContent = "Build a home";
          taskCopy.textContent =
            "Rowan can build a home on the fixed meadow lot. Its garden can hold up to 200 flowers.";
          taskProgress.textContent = `Your gold: ${state.coins} · House price: ${housePrice}`;
          taskReward.textContent = "Garden flowers grow in two in-game days.";
          taskAction.textContent = `Buy house · ${housePrice} gold`;
          taskAction.disabled = state.coins < housePrice;
          taskAction.hidden = false;
        }
      } else {
        const quest = currentCharacter.quest,
          progress = state.quests[quest.id],
          reward = getQuestReward(
            quest.itemType,
            quest.itemName,
            quest.amount,
          ),
          verb = quest.itemType === "flower" ? "Collect" : "Brew";
        taskTitle.textContent =
          progress?.status === "complete"
            ? "Quest complete"
            : progress
              ? "Quest in progress"
              : "A new quest";
        taskCopy.textContent = `${verb} ${quest.amount} ${quest.itemName}.`;
        taskProgress.textContent = progress
          ? `${progress.progress}/${quest.amount} ${quest.itemName}${progress.status === "complete" ? " · Complete" : ""}`
          : "Progress starts after you accept this quest.";
        taskReward.textContent = `Reward: ${reward.xp} XP and ${reward.gold} gold`;
        if (!progress) {
          taskAction.textContent = "Accept quest";
          taskAction.hidden = false;
        }
      }
      characterModal.hidden = false;
    }
    function openCharacter(character) {
      stopMovement();
      gathering = null;
      currentCharacter = character;
      renderCharacterDialog();
      document.getElementById("character-close").focus();
    }
    function closeCharacter() {
      characterModal.hidden = true;
      currentCharacter = null;
      canvas.focus();
    }
    function buyHouse() {
      if (state.houseOwned) {
        tell("You already have a home.");
        return;
      }
      if (state.coins < housePrice) {
        tell(`You need ${housePrice} gold to build a house.`);
        renderCharacterDialog();
        return;
      }
      state.coins -= housePrice;
      state.houseOwned = true;
      celebrate(
        "clothes",
        "Home sweet home!",
        "Your meadow house and garden are ready.",
        "⌂",
      );
      update();
      renderCharacterDialog();
    }
    function sellFlowerBundle(flower) {
      if (!state.sellFlowerBundle(flower)) {
        tell(`Collect ${flowerBundleSize} ${flower} first.`);
        renderCharacterDialog();
        return;
      }
      celebrate(
        "coins",
        "Flower bundle sold!",
        `+${flowerBundlePrice} gold`,
        "🪙",
      );
      update();
      renderCharacterDialog();
      tell(`Sold ${flowerBundleSize} ${flower} for ${flowerBundlePrice} gold.`);
    }
    function recordQuestProgress(itemType, itemName, amount = 1) {
      let changed = false;
      characters.forEach((character) => {
        const quest = character.quest;
        if (
          !quest ||
          quest.itemType !== itemType ||
          quest.itemName !== itemName
        )
          return;
        const result = state.advanceQuest(
          quest.id,
          amount,
          quest.amount,
        );
        if (!result) return;
        changed = true;
        if (result.completed) {
          const reward = getQuestReward(
              quest.itemType,
              quest.itemName,
              quest.amount,
            ),
            xpEarned = state.level >= MAX_LEVEL ? 0 : reward.xp,
          levelsGained = state.earnExperience(reward.xp);
          state.coins += reward.gold;
          celebrate(
            "coins",
            "Quest complete!",
            `+${xpEarned} XP · +${reward.gold} gold${levelsGained ? ` · Level ${state.level}` : ""}`,
            "✦",
          );
          tell(
            `Quest complete! +${xpEarned} XP and +${reward.gold} gold.`,
          );
        } else
          tell(
            `${character.name}'s quest: ${result.progress}/${quest.amount} ${quest.itemName}.`,
          );
      });
      if (changed) {
        updateHeader();
        save();
        if (state.tab === "home") refreshHomePanel();
        if (!characterModal.hidden) renderCharacterDialog();
      }
    }
    function refreshHomePanel() {
      if (state.tab !== "home") return;
      const scrollTop = panel.scrollTop;
      panel.innerHTML = renderHome();
      panel.scrollTop = scrollTop;
    }
    function approachCharacter(character) {
      const distance = Math.hypot(
        character.x - state.player.x,
        character.y - state.player.y,
      );
      cameraFollowsPlayer = true;
      if (distance > 155) {
        gathering = null;
        walkTarget = {
          x: character.x,
          y: character.y,
          stopDistance: 105,
          character,
        };
        tell(`Walking to speak with ${character.name}...`);
      } else openCharacter(character);
    }
    function openLore(object) {
      stopMovement();
      gathering = null;
      document.getElementById("lore-icon").textContent = object.icon;
      document.getElementById("lore-place").textContent =
        biomeInfo[object.biome].name;
      document.getElementById("lore-title").textContent = object.title;
      document.getElementById("lore-story").textContent = object.story;
      document.getElementById("lore-modal").hidden = false;
      document.getElementById("lore-close").focus();
      if (!state.loreRead.has(object.id)) {
        state.loreRead.add(object.id);
        awardExperience(50, "Lore read");
      }
    }
    function closeLore() {
      document.getElementById("lore-modal").hidden = true;
      canvas.focus();
    }
    function drawShop(s, index) {
      const x = s.x,
        y = s.y,
        palettes = [
          { roof: "#bd6658", wall: "#f0d7a4", shade: "#d9b778", trim: "#fff0cb" },
          { roof: "#568c91", wall: "#f3dfb9", shade: "#d9bd8f", trim: "#fff1d2" },
          { roof: "#d49a4e", wall: "#e7c181", shade: "#c4965a", trim: "#fff0c4" },
          { roof: "#a84f4b", wall: "#e7c994", shade: "#c8a36d", trim: "#fff0d0" },
        ],
        palette = palettes[index],
        roof = ctx.createLinearGradient(x, y - 64, x, y + 1),
        wall = ctx.createLinearGradient(x - 45, y - 15, x + 45, y + 53);
      roof.addColorStop(0, palette.roof);
      roof.addColorStop(1, "#654b48");
      wall.addColorStop(0, "#fff5d8");
      wall.addColorStop(0.55, palette.wall);
      wall.addColorStop(1, palette.shade);
      if (index === 3) {
        ctx.strokeStyle = "#795940";
        ctx.lineWidth = 5;
        [-1, 1].forEach((side) => {
          ctx.beginPath();
          ctx.moveTo(x + side * 72, y + 8);
          ctx.lineTo(x + side * 112, y + 8);
          ctx.moveTo(x + side * 72, y + 31);
          ctx.lineTo(x + side * 112, y + 31);
          ctx.stroke();
          [0, 1].forEach((post) => {
            ctx.beginPath();
            ctx.moveTo(x + side * (78 + post * 30), y - 2);
            ctx.lineTo(x + side * (78 + post * 30), y + 43);
            ctx.stroke();
          });
        });
      }
      ctx.fillStyle = "#385b4370";
      ctx.beginPath();
      ctx.ellipse(x + 2, y + 48, 91, 17, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#769361";
      ctx.beginPath();
      ctx.ellipse(x, y + 42, 77, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = wall;
      ctx.strokeStyle = "#594d45";
      ctx.lineWidth = 3.5;
      ctx.beginPath();
      ctx.roundRect(x - 55, y - 16, 110, 67, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fff4d5";
      ctx.beginPath();
      ctx.roundRect(x - 45, y - 8, 90, 8, 4);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x - 69, y - 7);
      ctx.quadraticCurveTo(x - 38, y - 34, x - 5, y - 57);
      ctx.quadraticCurveTo(x, y - 61, x + 5, y - 57);
      ctx.lineTo(x + 69, y - 7);
      ctx.quadraticCurveTo(x, y + 4, x - 69, y - 7);
      ctx.closePath();
      ctx.fillStyle = roof;
      ctx.fill();
      ctx.strokeStyle = "#594d45";
      ctx.lineWidth = 3.5;
      ctx.stroke();
      ctx.strokeStyle = palette.trim;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x - 56, y - 7);
      ctx.quadraticCurveTo(x, y - 1, x + 56, y - 7);
      ctx.stroke();
      ctx.fillStyle = "#8ac6c0";
      ctx.strokeStyle = "#594d45";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(x - 41, y + 3, 26, 24, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#e7f2dc";
      ctx.beginPath();
      ctx.roundRect(x - 38, y + 6, 8, 8, 3);
      ctx.fill();
      ctx.beginPath();
      ctx.moveTo(x - 28, y + 3);
      ctx.lineTo(x - 28, y + 27);
      ctx.moveTo(x - 41, y + 15);
      ctx.lineTo(x - 15, y + 15);
      ctx.stroke();
      ctx.fillStyle = "#9c684c";
      ctx.beginPath();
      ctx.roundRect(x + 10, y + 8, 29, 43, [9, 9, 2, 2]);
      ctx.fill();
      ctx.strokeStyle = "#594d45";
      ctx.lineWidth = 2.5;
      ctx.stroke();
      ctx.strokeStyle = "#d9ad70";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 18, y + 12);
      ctx.lineTo(x + 18, y + 48);
      ctx.stroke();
      ctx.fillStyle = "#f4d378";
      ctx.beginPath();
      ctx.arc(x + 33, y + 30, 2, 0, Math.PI * 2);
      ctx.fill();
      if (index === 1 || index === 2) {
        ctx.fillStyle = index === 1 ? "#c86c75" : "#f1d274";
        ctx.beginPath();
        ctx.moveTo(x - 47, y + 1);
        ctx.lineTo(x + 47, y + 1);
        for (let stripe = 0; stripe < 6; stripe++) {
          const stripeX = x - 47 + stripe * 19;
          ctx.moveTo(stripeX, y + 1);
          ctx.lineTo(stripeX + 9.5, y + 1);
          ctx.lineTo(stripeX + 9.5, y + 9);
          ctx.quadraticCurveTo(stripeX + 4.7, y + 15, stripeX, y + 9);
          ctx.closePath();
        }
        ctx.fill();
      }
      if (index === 3) {
        ctx.fillStyle = "#a77750";
        ctx.strokeStyle = "#594d45";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(x - 27, y + 6, 34, 43, 4);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x - 10, y + 7);
        ctx.lineTo(x - 10, y + 48);
        ctx.moveTo(x - 26, y + 29);
        ctx.lineTo(x + 6, y + 11);
        ctx.moveTo(x - 26, y + 11);
        ctx.lineTo(x + 6, y + 29);
        ctx.stroke();
        ctx.fillStyle = "#e4c378";
        ctx.beginPath();
        ctx.ellipse(x - 10, y + 39, 15, 5, 0, 0, Math.PI * 2);
        ctx.fill();
      } else {
        ctx.fillStyle = "#45694a";
        ctx.beginPath();
        ctx.roundRect(x - 42, y + 28, 29, 7, 3);
        ctx.fill();
        for (let bloom = 0; bloom < 3; bloom++) {
          const bx = x - 37 + bloom * 9;
          ctx.fillStyle = ["#f1d274", "#dc8191", "#f7e6be"][bloom];
          ctx.beginPath();
          ctx.arc(bx, y + 26 - (bloom % 2) * 3, 2.5, 0, Math.PI * 2);
          ctx.fill();
        }
      }
      ctx.fillStyle = "#fff3d4";
      ctx.strokeStyle = "#594d45";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x - 66, y - 80, 132, 23, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#3e5a48";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "900 11px system-ui";
      ctx.fillText(["✦", "✿", "◇", "★"][index], x - 52, y - 68);
      ctx.font = "bold 11px system-ui";
      ctx.fillText(s.label, x + 5, y - 68);
      ctx.textBaseline = "alphabetic";
    }
    function drawCharacter(character) {
      const { x, y } = character;
      ctx.fillStyle = "#385b4370";
      ctx.beginPath();
      ctx.ellipse(x, y + 20, 20, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#503e38";
      ctx.lineWidth = 2.5;
      ctx.lineCap = "round";
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x + side * 6, y + 12);
        ctx.lineTo(x + side * 7, y + 24);
        ctx.strokeStyle = "#503e38";
        ctx.lineWidth = 7;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + side * 6, y + 12);
        ctx.lineTo(x + side * 7, y + 23);
        ctx.strokeStyle = "#e9cba1";
        ctx.lineWidth = 4;
        ctx.stroke();
      }
      ctx.fillStyle = character.coatColor;
      ctx.strokeStyle = "#503e38";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(x - 14, y - 15, 28, 32, [8, 8, 4, 4]);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = character.scarfColor;
      ctx.beginPath();
      ctx.roundRect(x - 13, y - 17, 26, 7, 3);
      ctx.fill();
      ctx.stroke();
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x + side * 11, y - 9);
        ctx.lineTo(x + side * 16, y + 7);
        ctx.strokeStyle = "#503e38";
        ctx.lineWidth = 7;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + side * 11, y - 9);
        ctx.lineTo(x + side * 16, y + 6);
        ctx.strokeStyle = character.coatColor;
        ctx.lineWidth = 4;
        ctx.stroke();
      }
      ctx.fillStyle = character.skinColor;
      ctx.strokeStyle = "#503e38";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y - 30, 13, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = character.hairColor;
      ctx.beginPath();
      ctx.moveTo(x - 13, y - 31);
      ctx.quadraticCurveTo(x - 13, y - 48, x, y - 45);
      ctx.quadraticCurveTo(x + 14, y - 45, x + 13, y - 30);
      ctx.quadraticCurveTo(x + 4, y - 37, x - 4, y - 31);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#fffdf3";
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.ellipse(x + side * 4, y - 30, 2.5, 3, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#354a45";
        ctx.beginPath();
        ctx.arc(x + side * 4, y - 30, 1.4, 0, Math.PI * 2);
        ctx.fill();
        ctx.fillStyle = "#fffdf3";
      }
      ctx.fillStyle = "#fff4d5";
      ctx.strokeStyle = "#594d45";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x - 34, y - 67, 68, 18, 7);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#3e5a48";
      ctx.font = "bold 11px system-ui";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.fillText(character.name, x, y - 58);
      if (character.vendor) {
        ctx.fillStyle = "#fff1c8";
        ctx.strokeStyle = "#8b6842";
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(x - 39, y - 88, 78, 16, 6);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#765332";
        ctx.font = "900 8px system-ui";
        ctx.fillText("FLOWER TRADE", x, y - 80);
        ctx.fillStyle = "#a87149";
        ctx.beginPath();
        ctx.roundRect(x + 12, y + 3, 14, 11, [2, 2, 5, 5]);
        ctx.fill();
        ctx.strokeStyle = "#694d38";
        ctx.lineWidth = 1.5;
        ctx.stroke();
        ctx.strokeStyle = "#62844e";
        ctx.lineWidth = 1.5;
        for (const side of [-1, 0, 1]) {
          ctx.beginPath();
          ctx.moveTo(x + 18, y + 5);
          ctx.lineTo(x + 18 + side * 4, y - 1 - Math.abs(side) * 2);
          ctx.stroke();
        }
        ctx.fillStyle = "#e9c665";
        ctx.beginPath();
        ctx.arc(x + 18, y + 4, 2.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.textBaseline = "alphabetic";
    }
    function drawHome() {
      const {
        x,
        y,
        gardenX,
        gardenY,
        columns,
        rows,
        spacingX,
        spacingY,
      } = homeSite;
      ctx.fillStyle = "#385b4370";
      ctx.beginPath();
      ctx.ellipse(x, y + 44, 115, 22, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff1c8";
      ctx.strokeStyle = "#594d45";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(x - 76, y - 25, 152, 72, 10);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ad6654";
      ctx.beginPath();
      ctx.moveTo(x - 92, y - 19);
      ctx.lineTo(x - 4, y - 82);
      ctx.quadraticCurveTo(x, y - 86, x + 4, y - 82);
      ctx.lineTo(x + 92, y - 19);
      ctx.quadraticCurveTo(x, y - 7, x - 92, y - 19);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#9c684c";
      ctx.beginPath();
      ctx.roundRect(x - 17, y + 1, 34, 46, [9, 9, 2, 2]);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#8ac6c0";
      for (const side of [-1, 1]) {
        ctx.beginPath();
        ctx.roundRect(x + side * 40 - 9, y - 3, 18, 20, 4);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = "#5f7c4c";
      ctx.beginPath();
      ctx.roundRect(
        gardenX - 10,
        gardenY - 12,
        columns * spacingX + 8,
        rows * spacingY + 13,
        10,
      );
      ctx.fill();
      ctx.fillStyle = "#9b7955";
      ctx.beginPath();
      ctx.roundRect(
        gardenX - 6,
        gardenY - 8,
        columns * spacingX,
        rows * spacingY + 5,
        7,
      );
      ctx.fill();
      state.gardenPlants.forEach((plant, index) => {
        const progress = Math.min(
            1,
            Math.max(
              0,
              (state.gameMinutes - plant.plantedAt) / gardenGrowthGameMinutes,
            ),
          ),
          px = gardenX + (index % columns) * spacingX,
          py = gardenY + Math.floor(index / columns) * spacingY,
          image = flowerImage({ flower: plant.flower });
        if (image.complete && image.naturalWidth) {
          ctx.save();
          ctx.globalAlpha = 0.45 + progress * 0.55;
          const size = 8 + progress * 9;
          ctx.drawImage(image, px - size / 2, py - size / 2, size, size);
          ctx.restore();
        }
      });
    }
    function drawHorse(t) {
      const x = state.player.x,
        y = state.player.y,
        gait = moving ? Math.sin(t / 130) : 0,
        outline = "#503e38",
        coat = "#bd8059",
        mane = "#65463e";
      ctx.fillStyle = "#385b4377";
      ctx.beginPath();
      ctx.ellipse(x, y + 31, 39, 8, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = mane;
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      ctx.beginPath();
      ctx.moveTo(x - 26, y - 4);
      ctx.quadraticCurveTo(x - 43, y - 12, x - 38, y - 28);
      ctx.stroke();
      ctx.fillStyle = "#8c5a47";
      ctx.beginPath();
      ctx.arc(x - 38, y - 28, 4, 0, Math.PI * 2);
      ctx.fill();
      for (const leg of [
        { offset: -21, phase: 0 },
        { offset: -11, phase: Math.PI },
        { offset: 13, phase: Math.PI },
        { offset: 24, phase: 0 },
      ]) {
        const swing = moving ? Math.sin(t / 130 + leg.phase) * 3 : 0;
        ctx.save();
        ctx.translate(x + leg.offset + swing, y + 7);
        ctx.fillStyle = leg.offset < 0 ? "#a66b4d" : "#b77751";
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(-4, 0, 8, 22, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#493b37";
        ctx.beginPath();
        ctx.roundRect(-5, 17, 10, 7, [2, 2, 4, 4]);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      ctx.fillStyle = coat;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x, y - 1, 32, 19, -0.04, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 14, y - 14);
      ctx.quadraticCurveTo(x + 24, y - 23, x + 26, y - 43);
      ctx.quadraticCurveTo(x + 33, y - 47, x + 40, y - 37);
      ctx.lineTo(x + 44, y - 22);
      ctx.quadraticCurveTo(x + 39, y - 10, x + 31, y - 4);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = mane;
      ctx.beginPath();
      ctx.moveTo(x + 13, y - 15);
      ctx.quadraticCurveTo(x + 22, y - 26, x + 19, y - 36);
      ctx.lineTo(x + 27, y - 34);
      ctx.lineTo(x + 24, y - 45);
      ctx.lineTo(x + 34, y - 38);
      ctx.quadraticCurveTo(x + 28, y - 24, x + 27, y - 12);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = coat;
      ctx.beginPath();
      ctx.ellipse(x + 39, y - 36, 12, 14, -0.25, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = mane;
      ctx.beginPath();
      ctx.moveTo(x + 31, y - 45);
      ctx.lineTo(x + 29, y - 57);
      ctx.quadraticCurveTo(x + 37, y - 54, x + 38, y - 45);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = coat;
      ctx.beginPath();
      ctx.moveTo(x + 38, y - 46);
      ctx.lineTo(x + 44, y - 56);
      ctx.quadraticCurveTo(x + 48, y - 49, x + 45, y - 41);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#e9c39c";
      ctx.beginPath();
      ctx.ellipse(x + 47, y - 29, 8, 6, 0.18, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = outline;
      ctx.beginPath();
      ctx.arc(x + 42, y - 38, 2.2, 0, Math.PI * 2);
      ctx.arc(x + 51, y - 29, 1.4, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fff7e2";
      ctx.beginPath();
      ctx.arc(x + 42.6, y - 38.8, 0.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#f4d18a";
      ctx.beginPath();
      ctx.ellipse(x - 5, y - 18, 20, 7, 0, Math.PI, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.stroke();
      ctx.fillStyle = "#82609a";
      ctx.beginPath();
      ctx.roundRect(x - 20, y - 17, 29, 8, [5, 5, 2, 2]);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#e5bd68";
      ctx.beginPath();
      ctx.roundRect(x - 20, y - 11, 29, 3, 2);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "#d9b866";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 43, y - 36);
      ctx.quadraticCurveTo(x + 25, y - 30, x + 8, y - 17);
      ctx.stroke();
    }
    function drawPlayer(riding = false, t = performance.now()) {
      const x = state.player.x,
        gait = moving ? Math.sin(t / 130) : 0,
        bodyBob = moving ? (1 - Math.cos(t / 130)) * 0.8 : 0,
        y = state.player.y - (riding ? 25 : 0) - bodyBob,
        gatheringNode =
          gathering && nodes.find((node) => node.id === gathering.id),
        mixing = Boolean(state.transformation || state.mixing),
        outline = "#354a45",
        skin = "#f2c99e",
        hair = "#754538",
        equippedStyle = (slot, fallbackColor) => {
          const index = clothingNames[slot].indexOf(state.equipped[slot]);
          return index < 0
            ? {
                index: -1,
                main: fallbackColor,
                shade: fallbackColor,
                trim: "#f6d878",
              }
            : { index, ...clothingPalette(index) };
        },
        coatStyle = equippedStyle("Coat", "#6d9d70"),
        trouserStyle = equippedStyle("Trousers", "#567a72"),
        shoeStyle = equippedStyle("Shoes", "#895b42"),
        hatStyle = equippedStyle("Hat", "#88b765"),
        scarfStyle = equippedStyle("Scarf", "#dc766c"),
        gloveStyle = equippedStyle("Gloves", skin),
        coatColor = coatStyle.main,
        trouserColor = trouserStyle.main,
        shoeColor = shoeStyle.main,
        hatColor = hatStyle.main,
        scarfColor = scarfStyle.main,
        gloveColor = gloveStyle.main,
        coatIndex = coatStyle.index,
        trouserIndex = trouserStyle.index,
        shoeIndex = shoeStyle.index,
        hatIndex = hatStyle.index,
        scarfIndex = scarfStyle.index,
        gloveIndex = gloveStyle.index,
        hasGloves = gloveIndex >= 0;
      if (!riding) {
        ctx.fillStyle = "#385b4388";
        ctx.beginPath();
        ctx.ellipse(x, y + 36, 20, 6, 0, 0, Math.PI * 2);
        ctx.fill();
      }
      for (const side of [-1, 1]) {
        ctx.save();
        const step = gait * side;
        ctx.translate(x + side * 6, y + 15 - Math.max(0, step) * 4);
        ctx.rotate(step * 0.28);
        ctx.fillStyle = trouserColor;
        ctx.strokeStyle = outline;
        ctx.lineWidth = 2;
        ctx.beginPath();
        ctx.roundRect(
          trouserIndex === 6 ? -6 : -5,
          -1,
          trouserIndex === 6 ? 12 : 10,
          18,
          4,
        );
        ctx.fill();
        ctx.stroke();
        ctx.strokeStyle = trouserStyle.trim;
        ctx.lineWidth = 1.5;
        if (trouserIndex === 1 || trouserIndex === 5) {
          ctx.beginPath();
          ctx.moveTo(-4, 2);
          ctx.lineTo(-4, 16);
          ctx.moveTo(4, 2);
          ctx.lineTo(4, 16);
          ctx.stroke();
        } else if (trouserIndex === 2 || trouserIndex === 7) {
          ctx.beginPath();
          ctx.moveTo(0, 2);
          ctx.lineTo(0, 16);
          ctx.stroke();
        }
        if (trouserIndex === 4) {
          ctx.fillStyle = trouserStyle.trim;
          ctx.beginPath();
          ctx.roundRect(-3, 5, 6, 6, 2);
          ctx.fill();
        }
        if (trouserIndex >= 0) {
          ctx.strokeStyle = trouserStyle.trim;
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(-4, 15);
          ctx.lineTo(4, 15);
          ctx.stroke();
        }
        ctx.fillStyle = shoeColor;
        ctx.beginPath();
        ctx.roundRect(-7, 12, 14, 10, shoeIndex === 5 ? [5, 5, 2, 2] : 4);
        ctx.fill();
        ctx.stroke();
        if (shoeIndex === 5) {
          ctx.strokeStyle = shoeStyle.trim;
          ctx.lineWidth = 2;
          ctx.beginPath();
          ctx.moveTo(-5, 14);
          ctx.lineTo(5, 18);
          ctx.moveTo(-5, 18);
          ctx.lineTo(5, 14);
          ctx.stroke();
        } else {
          ctx.strokeStyle = shoeIndex >= 0 ? shoeStyle.trim : "#f3d9a3";
          ctx.lineWidth = 1.5;
          ctx.beginPath();
          ctx.moveTo(-5, 19);
          ctx.quadraticCurveTo(0, 21, 6, 19);
          ctx.stroke();
          if (shoeIndex === 3) {
            ctx.beginPath();
            ctx.moveTo(-7, 15);
            ctx.lineTo(-12, 12);
            ctx.moveTo(7, 15);
            ctx.lineTo(12, 12);
            ctx.stroke();
          } else if (shoeIndex === 6) {
            ctx.beginPath();
            ctx.moveTo(-3, 14);
            ctx.lineTo(4, 17);
            ctx.moveTo(-3, 17);
            ctx.lineTo(4, 20);
            ctx.stroke();
          } else if (shoeIndex === 7) {
            ctx.fillStyle = shoeStyle.trim;
            ctx.beginPath();
            ctx.arc(-2, 15, 1.4, 0, Math.PI * 2);
            ctx.arc(2, 15, 1.4, 0, Math.PI * 2);
            ctx.arc(0, 18, 1.5, 0, Math.PI * 2);
            ctx.fill();
          }
        }
        ctx.restore();
      }
      ctx.fillStyle = coatColor;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      if (coatIndex === 1 || coatIndex === 3 || coatIndex === 5) {
        ctx.moveTo(x - 13, y - 15);
        ctx.lineTo(x + 13, y - 15);
        ctx.lineTo(x + 17, y - 5);
        ctx.lineTo(x + 19, y + 20);
        ctx.lineTo(x + 9, y + 24);
        ctx.lineTo(x, y + 20);
        ctx.lineTo(x - 9, y + 24);
        ctx.lineTo(x - 19, y + 20);
        ctx.lineTo(x - 17, y - 5);
        ctx.closePath();
      } else if (coatIndex === 4) {
        ctx.roundRect(x - 14, y - 15, 28, 32, 9);
      } else if (coatIndex === 6) {
        ctx.moveTo(x - 13, y - 15);
        ctx.lineTo(x + 13, y - 15);
        ctx.lineTo(x + 14, y + 12);
        ctx.lineTo(x + 10, y + 25);
        ctx.lineTo(x + 2, y + 20);
        ctx.lineTo(x, y + 27);
        ctx.lineTo(x - 2, y + 20);
        ctx.lineTo(x - 10, y + 25);
        ctx.lineTo(x - 14, y + 12);
        ctx.closePath();
      } else {
        ctx.roundRect(x - 14, y - 15, 28, 37, 10);
      }
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#ffffff28";
      ctx.beginPath();
      ctx.roundRect(x - 10, y - 11, 6, 24, 3);
      ctx.fill();
      ctx.strokeStyle = coatStyle.trim;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (coatIndex === 7) {
        ctx.moveTo(x, y - 11);
        ctx.lineTo(x, y + 17);
        ctx.moveTo(x - 8, y + 10);
        ctx.lineTo(x - 2, y + 10);
      } else if (coatIndex === 2 || coatIndex === 3) {
        ctx.moveTo(x - 8, y - 10);
        ctx.lineTo(x, y - 2);
        ctx.lineTo(x + 8, y - 10);
        ctx.moveTo(x - 7, y + 11);
        ctx.lineTo(x + 7, y + 11);
      } else {
        ctx.moveTo(x - 8, y - 10);
        ctx.lineTo(x, y - 2);
        ctx.lineTo(x + 8, y - 10);
      }
      ctx.stroke();
      if (coatIndex === 4 || coatIndex === 5 || coatIndex === 6) {
        ctx.beginPath();
        ctx.moveTo(x, y - 1);
        ctx.lineTo(x, y + 14);
        ctx.stroke();
      }
      if (coatIndex === 7) {
        ctx.fillStyle = coatStyle.trim;
        ctx.beginPath();
        ctx.roundRect(x - 10, y + 5, 5, 5, 1);
        ctx.fill();
      }
      for (const side of [-1, 1]) {
        if (
          mixing ||
          (gatheringNode &&
            side === (gatheringNode.x < x ? -1 : 1))
        )
          continue;
        const swing = moving ? gait * -side * 5 : 0;
        ctx.lineCap = "round";
        ctx.beginPath();
        ctx.moveTo(x + side * 10, y - 10);
        ctx.quadraticCurveTo(
          x + side * 18,
          y - 3 + swing,
          x + side * 16,
          y + 8 + swing,
        );
        ctx.strokeStyle = outline;
        ctx.lineWidth = 10;
        ctx.stroke();
        ctx.strokeStyle = coatColor;
        ctx.lineWidth = 7;
        ctx.stroke();
        ctx.fillStyle = hasGloves ? gloveColor : skin;
        ctx.beginPath();
        ctx.arc(x + side * 16, y + 9 + swing, 4.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.strokeStyle = outline;
        ctx.lineWidth = 1.5;
        ctx.stroke();
        if (hasGloves) {
          ctx.strokeStyle = gloveStyle.trim;
          ctx.lineWidth = 1.4;
          ctx.beginPath();
          ctx.arc(x + side * 16, y + 9 + swing, 4.5, 0.1, Math.PI - 0.1);
          ctx.stroke();
        }
      }
      ctx.fillStyle = "#dce9c5";
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x - 9, y - 13);
      ctx.lineTo(x, y - 5);
      ctx.lineTo(x - 2, y + 1);
      ctx.lineTo(x - 11, y - 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 9, y - 13);
      ctx.lineTo(x, y - 5);
      ctx.lineTo(x + 2, y + 1);
      ctx.lineTo(x + 11, y - 9);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#f1d88b";
      for (const buttonY of [y + 3, y + 11]) {
        ctx.beginPath();
        ctx.arc(x, buttonY, 1.5, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.fillStyle = skin;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.roundRect(x - 4, y - 21, 8, 9, 3);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = scarfColor;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x - 12, y - 18, 24, 8, 4);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = scarfStyle.trim;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      if (scarfIndex === 1 || scarfIndex === 7) {
        ctx.ellipse(x - 13, y - 12, 5, 3, -0.5, 0, Math.PI * 2);
        ctx.ellipse(x + 13, y - 12, 5, 3, 0.5, 0, Math.PI * 2);
        ctx.moveTo(x + 8, y - 11);
        ctx.lineTo(x + 14, y - 3);
        ctx.moveTo(x - 8, y - 11);
        ctx.lineTo(x - 14, y - 3);
      } else if (scarfIndex === 4) {
        for (let loop = -1; loop <= 1; loop++) {
          ctx.moveTo(x + loop * 5 - 2, y - 10);
          ctx.quadraticCurveTo(x + loop * 5, y - 15, x + loop * 5 + 2, y - 10);
        }
      } else if (scarfIndex === 5) {
        ctx.moveTo(x - 2, y - 12);
        ctx.lineTo(x - 4, y + 7);
        ctx.lineTo(x + 4, y + 6);
      } else if (scarfIndex === 6) {
        ctx.moveTo(x - 11, y - 12);
        ctx.lineTo(x - 15, y + 1);
        ctx.lineTo(x + 15, y + 1);
        ctx.lineTo(x + 11, y - 12);
      } else if (scarfIndex === 3) {
        ctx.moveTo(x - 8, y - 14);
        ctx.lineTo(x + 8, y - 14);
        ctx.moveTo(x + 3, y - 11);
        ctx.lineTo(x + 11, y + 1);
      } else {
        ctx.moveTo(x + 7, y - 12);
        ctx.lineTo(x + 12, y + 1);
        ctx.lineTo(x + 5, y - 2);
        ctx.closePath();
      }
      ctx.stroke();
      if (scarfIndex === 3) {
        ctx.fillStyle = scarfStyle.trim;
        ctx.beginPath();
        ctx.roundRect(x - 12, y - 15, 24, 2, 1);
        ctx.fill();
      }
      if (scarfIndex === 2 || scarfIndex === 5) {
        ctx.fillStyle = scarfStyle.shade;
        ctx.beginPath();
        ctx.roundRect(scarfIndex === 2 ? x - 12 : x - 4, y - 4, 7, 12, 3);
        ctx.fill();
        ctx.strokeStyle = outline;
        ctx.lineWidth = 1.2;
        ctx.stroke();
      }
      function drawReach(points) {
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(points[0], points[1]);
        ctx.quadraticCurveTo(points[2], points[3], points[4], points[5]);
        ctx.strokeStyle = outline;
        ctx.lineWidth = 8;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(points[0], points[1]);
        ctx.quadraticCurveTo(points[2], points[3], points[4], points[5]);
        ctx.strokeStyle = coatColor;
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.fillStyle = hasGloves ? gloveColor : skin;
        ctx.beginPath();
        ctx.arc(points[4], points[5], 4, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = outline;
        ctx.stroke();
      }
      if (gatheringNode) {
        const dx = gatheringNode.x - x,
          dy = gatheringNode.y - state.player.y,
          length = Math.max(1, Math.hypot(dx, dy)),
          vx = dx / length,
          vy = dy / length,
          side = dx < 0 ? -1 : 1,
          bob = Math.sin(t / 85) * 2;
        drawReach([
          x + side * 10,
          y - 7,
          x + side * 17 + vx * 3,
          y - 3 + vy * 4,
          x + side * 20 + vx * 12,
          y + vy * 10 + bob,
        ]);
      } else if (mixing) {
        const bob = Math.sin(t / 100) * 2;
        drawReach([x - 10, y - 6, x - 17, y - 1, x - 8, y + 7 + bob]);
        drawReach([x + 10, y - 6, x + 17, y - 1, x + 8, y + 7 - bob]);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = "16px system-ui";
        ctx.fillText("🧪", x, y + 8);
        ctx.textBaseline = "alphabetic";
      }
      ctx.fillStyle = hair;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.ellipse(x, y - 29, 15, 15, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      for (const side of [-1, 1]) {
        ctx.fillStyle = skin;
        ctx.beginPath();
        ctx.arc(x + side * 12, y - 28, 3.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      }
      ctx.fillStyle = skin;
      ctx.beginPath();
      ctx.ellipse(x, y - 29, 12, 13, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#d88b7d";
      ctx.beginPath();
      ctx.arc(x - 7, y - 25, 2, 0, Math.PI * 2);
      ctx.arc(x + 7, y - 25, 2, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#fffdf3";
      ctx.beginPath();
      ctx.ellipse(x - 4, y - 30, 2.5, 3.2, 0, 0, Math.PI * 2);
      ctx.ellipse(x + 4, y - 30, 2.5, 3.2, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = "#354a45";
      ctx.beginPath();
      ctx.arc(x - 3.5, y - 30, 1.5, 0, Math.PI * 2);
      ctx.arc(x + 4.5, y - 30, 1.5, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = hair;
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.moveTo(x - 7, y - 35);
      ctx.quadraticCurveTo(x - 4, y - 37, x - 2, y - 35);
      ctx.moveTo(x + 2, y - 35);
      ctx.quadraticCurveTo(x + 5, y - 37, x + 7, y - 35);
      ctx.stroke();
      ctx.fillStyle = "#d99478";
      ctx.beginPath();
      ctx.arc(x, y - 26, 1.7, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#9c5146";
      ctx.lineWidth = 1.7;
      ctx.beginPath();
      ctx.arc(x, y - 24, 3.5, 0.2, Math.PI - 0.2);
      ctx.stroke();
      ctx.fillStyle = hair;
      ctx.beginPath();
      ctx.moveTo(x - 13, y - 31);
      ctx.quadraticCurveTo(x - 15, y - 42, x - 6, y - 43);
      ctx.quadraticCurveTo(x + 4, y - 47, x + 12, y - 38);
      ctx.lineTo(x + 10, y - 33);
      ctx.quadraticCurveTo(x + 5, y - 37, x + 1, y - 34);
      ctx.quadraticCurveTo(x - 5, y - 38, x - 13, y - 31);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = hatColor;
      ctx.strokeStyle = outline;
      ctx.lineWidth = 2;
      if (hatIndex === 2) {
        ctx.beginPath();
        ctx.moveTo(x - 12, y - 42);
        ctx.lineTo(x - 10, y - 53);
        ctx.lineTo(x - 3, y - 47);
        ctx.lineTo(x, y - 55);
        ctx.lineTo(x + 4, y - 47);
        ctx.lineTo(x + 11, y - 53);
        ctx.lineTo(x + 12, y - 42);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.roundRect(x - 13, y - 43, 26, 4, 2);
        ctx.fill();
        ctx.stroke();
      } else if (hatIndex === 3) {
        ctx.beginPath();
        ctx.moveTo(x - 13, y - 42);
        ctx.quadraticCurveTo(x - 11, y - 50, x - 5, y - 45);
        ctx.lineTo(x, y - 55);
        ctx.lineTo(x + 5, y - 45);
        ctx.quadraticCurveTo(x + 11, y - 50, x + 13, y - 42);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.roundRect(x - 13, y - 43, 26, 4, 2);
        ctx.fill();
        ctx.stroke();
      } else if (hatIndex === 1) {
        ctx.beginPath();
        ctx.ellipse(x - 1, y - 47, 14, 8, -0.2, Math.PI, Math.PI * 2);
        ctx.lineTo(x + 14, y - 43);
        ctx.ellipse(x, y - 43, 14, 3, 0, 0, Math.PI);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
      } else if (hatIndex === 5) {
        ctx.beginPath();
        ctx.moveTo(x - 13, y - 42);
        ctx.quadraticCurveTo(x - 20, y - 54, x - 5, y - 56);
        ctx.quadraticCurveTo(x + 13, y - 57, x + 13, y - 42);
        ctx.lineTo(x + 8, y - 38);
        ctx.quadraticCurveTo(x, y - 43, x - 8, y - 38);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = hatStyle.shade;
        ctx.beginPath();
        ctx.ellipse(x - 13, y - 43, 4, 7, -0.3, 0, Math.PI * 2);
        ctx.ellipse(x + 13, y - 43, 4, 7, 0.3, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
      } else if (hatIndex === 6) {
        ctx.beginPath();
        ctx.ellipse(x, y - 47, 13, 9, 0, Math.PI, Math.PI * 2);
        ctx.lineTo(x + 17, y - 42);
        ctx.quadraticCurveTo(x, y - 38, x - 17, y - 42);
        ctx.closePath();
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x - 11, y - 43);
        ctx.quadraticCurveTo(x, y - 38, x + 11, y - 43);
        ctx.strokeStyle = hatStyle.trim;
        ctx.lineWidth = 2;
        ctx.stroke();
      } else {
        ctx.beginPath();
        ctx.roundRect(x - 10, y - 53, 20, 12, [7, 7, 3, 3]);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.ellipse(x, y - 42, 17, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        if (hatIndex === 4) {
          ctx.fillStyle = hatStyle.shade;
          ctx.beginPath();
          ctx.ellipse(x + 11, y - 43, 9, 3, 0.15, 0, Math.PI * 2);
          ctx.fill();
          ctx.stroke();
        } else if (hatIndex === 7) {
          ctx.strokeStyle = hatStyle.trim;
          ctx.lineWidth = 3;
          ctx.beginPath();
          ctx.moveTo(x + 3, y - 49);
          ctx.quadraticCurveTo(x + 18, y - 55, x + 12, y - 69);
          ctx.quadraticCurveTo(x + 6, y - 60, x + 3, y - 49);
          ctx.stroke();
        }
      }
      ctx.fillStyle = hatStyle.trim;
      if (hatIndex === 0 || hatIndex === 6) {
        ctx.beginPath();
        ctx.arc(x + 8, y - 46, 2, 0, Math.PI * 2);
        ctx.arc(x + 12, y - 46, 2, 0, Math.PI * 2);
        ctx.arc(x + 10, y - 49, 2, 0, Math.PI * 2);
        ctx.arc(x + 10, y - 44, 1.3, 0, Math.PI * 2);
        ctx.fill();
      } else if (hatIndex === 2 || hatIndex === 3 || hatIndex === 7) {
        ctx.beginPath();
        ctx.arc(x + 1, y - 47, 2, 0, Math.PI * 2);
        ctx.fill();
      } else if (hatIndex === 4) {
        ctx.beginPath();
        ctx.arc(x + 2, y - 46, 1.6, 0, Math.PI * 2);
        ctx.arc(x + 5, y - 46, 1.6, 0, Math.PI * 2);
        ctx.arc(x + 3.5, y - 48.5, 1.6, 0, Math.PI * 2);
        ctx.fill();
      }
      ctx.textAlign = "center";
      ctx.font = "bold 11px system-ui";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#38533e";
      ctx.strokeText("Layla", x, y - 59);
      ctx.fillStyle = "#fff3cd";
      ctx.fillText("Layla", x, y - 59);
    }
    function drawBiomeGround() {
      const palette = {
        meadow: ["#6fae83", "#99c98f", "#c2daa0"],
        snow: ["#7daab5", "#b7d5d9", "#e5eee0"],
        sand: ["#c99559", "#e2bb70", "#f3d996"],
        mountain: ["#627e79", "#93b8a2", "#c5d5b6"],
      };
      Object.entries(biomeZones).forEach(([biome, zone], zoneIndex) => {
        const colors = palette[biome],
          ground = ctx.createLinearGradient(
            zone.x0,
            zone.y0,
            zone.x1,
            zone.y1,
          );
        ground.addColorStop(0, colors[0]);
        ground.addColorStop(0.55, colors[1]);
        ground.addColorStop(1, colors[2]);
        ctx.fillStyle = ground;
        ctx.fillRect(zone.x0, zone.y0, zone.x1 - zone.x0, zone.y1 - zone.y0);
        for (let i = 0; i < 22; i++) {
          const x =
              zone.x0 + rand(80000 + zoneIndex * 100 + i) * (zone.x1 - zone.x0),
            y =
              zone.y0 + rand(81000 + zoneIndex * 100 + i) * (zone.y1 - zone.y0);
          const glade = ctx.createRadialGradient(x, y, 0, x, y, 390);
          glade.addColorStop(0, colors[i % 2 ? 1 : 0] + "44");
          glade.addColorStop(1, colors[2] + "00");
          ctx.beginPath();
          ctx.ellipse(
            x,
            y,
            150 + rand(82000 + i) * 220,
            80 + rand(83000 + i) * 110,
            rand(84000 + i) * 3,
            0,
            Math.PI * 2,
          );
          ctx.fillStyle = glade;
          ctx.fill();
        }
        ctx.strokeStyle =
          biome === "snow"
            ? "#ffffff26"
            : biome === "sand"
              ? "#fff2ca2e"
              : "#e8f4d02b";
        ctx.lineWidth = 3;
        ctx.beginPath();
        for (let contour = 0; contour < 7; contour++) {
          const y =
              zone.y0 +
              (contour + 1) * ((zone.y1 - zone.y0) / 8) +
              rand(93500 + zoneIndex * 20 + contour) * 180,
            wave = 150 + rand(94000 + zoneIndex * 20 + contour) * 220;
          ctx.moveTo(zone.x0, y);
          ctx.bezierCurveTo(
            zone.x0 + (zone.x1 - zone.x0) * 0.3,
            y - wave,
            zone.x0 + (zone.x1 - zone.x0) * 0.68,
            y + wave,
            zone.x1,
            y - wave * 0.18,
          );
        }
        ctx.stroke();
        if (biome === "sand") {
          for (let i = 0; i < 12; i++) {
            const x = zone.x0 + (i * (zone.x1 - zone.x0)) / 10,
              y = zone.y0 + rand(85000 + i) * (zone.y1 - zone.y0);
            ctx.beginPath();
            ctx.ellipse(x, y, 420, 115, rand(86000 + i) * 0.2, 0, Math.PI * 2);
            ctx.fillStyle = i % 2 ? "#f1d99666" : "#b98d4a36";
            ctx.fill();
          }
        }
        if (biome === "mountain") {
          for (let i = 0; i < 10; i++) {
            const x = zone.x0 + (i * (zone.x1 - zone.x0)) / 8,
              y = zone.y0 + rand(87000 + i) * (zone.y1 - zone.y0),
              height = 250 + rand(88000 + i) * 500;
            ctx.beginPath();
            ctx.moveTo(x - 360, y + height * 0.48);
            ctx.lineTo(x, y - height * 0.52);
            ctx.lineTo(x + 390, y + height * 0.48);
            ctx.closePath();
            ctx.fillStyle = i % 2 ? "#526d6a55" : "#d4d7c266";
            ctx.fill();
            ctx.beginPath();
            ctx.moveTo(x - 100, y - height * 0.24);
            ctx.lineTo(x, y - height * 0.52);
            ctx.lineTo(x + 115, y - height * 0.22);
            ctx.closePath();
            ctx.fillStyle = "#f1eee0a6";
            ctx.fill();
          }
        }
        if (biome === "snow") {
          ctx.fillStyle = "#f3f5e866";
          for (let i = 0; i < 22; i++) {
            const x = zone.x0 + rand(89000 + i) * (zone.x1 - zone.x0),
              y = zone.y0 + rand(90000 + i) * (zone.y1 - zone.y0);
            ctx.beginPath();
            ctx.ellipse(
              x,
              y,
              90 + rand(91000 + i) * 120,
              45,
              rand(92000 + i),
              0,
              Math.PI * 2,
            );
            ctx.fill();
          }
        }
      });
      ctx.strokeStyle = "#516c5266";
      ctx.lineWidth = 18;
      ctx.beginPath();
      ctx.moveTo(W / 2, 0);
      ctx.lineTo(W / 2, H);
      ctx.moveTo(0, H / 2);
      ctx.lineTo(W, H / 2);
      ctx.stroke();
      const labels = [
        ["🌼 SUNNY MEADOW", W * 0.25, H * 0.5 - 170, "#426343"],
        ["❄️ FROSTFALL SNOWFIELDS", W * 0.75, H * 0.5 - 170, "#496b77"],
        ["🏜️ SUNCUP DUNES", W * 0.25, H * 0.5 + 230, "#88632e"],
        ["🏔️ SKYREACH MOUNTAINS", W * 0.75, H * 0.5 + 230, "#405f5b"],
      ];
      labels.forEach(([text, x, y, color]) => {
        ctx.textAlign = "center";
        ctx.font = "900 42px system-ui";
        ctx.lineWidth = 7;
        ctx.strokeStyle = "#fff5ddaa";
        ctx.strokeText(text, x, y);
        ctx.fillStyle = color;
        ctx.fillText(text, x, y);
      });
    }
    function drawTrail(path) {
      [
        ["#596c4d", 105],
        ["#cbb885", 87],
        ["#e2d09e", 74],
      ].forEach(([color, width]) => {
        ctx.beginPath();
        path();
        ctx.strokeStyle = color;
        ctx.lineWidth = width;
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.stroke();
      });
    }
    function drawGatheringBar(t) {
      if (!gathering) return;
      const node = nodes.find((n) => n.id === gathering.id);
      if (!node || nodeUnavailable(node)) {
        gathering = null;
        return;
      }
      const progress = Math.min(1, (t - gathering.started) / 1000),
        label = node.type === "flower" ? node.flower : crystals[node.kind];
      if (progress >= 1) {
        state.collected.add(node.id);
        gathering = null;
        if (node.type === "flower") {
          const name = node.flower;
          state.flowers[name] = (state.flowers[name] || 0) + 1;
          state.seeds[name] = (state.seeds[name] || 0) + 1;
          state.discoveredFlowers.add(name);
          recordQuestProgress("flower", name);
          tell("Picked a " + name + "! 🌸");
          awardExperience(4, "Flower gathered");
        } else {
          const name = crystals[node.kind];
          state.crystals[name] = (state.crystals[name] || 0) + 1;
          tell("Found a " + name + "! 💎");
        }
        update();
        return;
      }
      const x = node.x,
        y = node.y - 39,
        w = 76,
        h = 11;
      ctx.save();
      ctx.fillStyle = "#344b3b";
      ctx.strokeStyle = "#fff4d8";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x - w / 2 - 2, y - 2, w + 4, h + 4, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#d4c59c";
      ctx.beginPath();
      ctx.roundRect(x - w / 2, y, w, h, 4);
      ctx.fill();
      if (progress > 0) {
        ctx.fillStyle = "#9fdf68";
        ctx.beginPath();
        ctx.roundRect(x - w / 2, y, w * progress, h, 4);
        ctx.fill();
      }
      ctx.textAlign = "center";
      ctx.font = "bold 11px system-ui";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#344b3b";
      ctx.strokeText("Gathering " + label + "...", x, y - 7);
      ctx.fillStyle = "#fff7df";
      ctx.fillText("Gathering " + label + "...", x, y - 7);
      ctx.restore();
    }
    function draw(t) {
      const isNight = updateGameClock(t);
      if (cameraFollowsPlayer) {
        cameraX = state.player.x;
        cameraY = state.player.y;
      }
      const { sx, sy, visibleWidth, visibleHeight } = cameraView();
      ctx.clearRect(0, 0, vw, vh);
      ctx.save();
      ctx.translate(vw / 2, vh / 2);
      ctx.scale(zoom, zoom);
      ctx.translate(-cameraX, -cameraY);
      drawBiomeGround();
      drawPuddles(sx, sy, visibleWidth, visibleHeight);
      drawTrail(() => {
        ctx.moveTo(-60, 800);
        ctx.bezierCurveTo(900, 600, 850, 1800, 1900, 1500);
        ctx.bezierCurveTo(2700, 1250, 2800, 2100, 3600, 1770);
        ctx.bezierCurveTo(4200, 1500, 4400, 2400, 4900, 2200);
        ctx.bezierCurveTo(6800, 2500, 8700, 2200, 10800, 1800);
        ctx.bezierCurveTo(12400, 1500, 13700, 2100, 15100, 1800);
      });
      drawTrail(() => {
        ctx.moveTo(2600, 2500);
        ctx.bezierCurveTo(3000, 3800, 2400, 5200, 3100, 7300);
        ctx.bezierCurveTo(3500, 8500, 4500, 9600, 4800, 11300);
      });
      drawTrail(() => {
        ctx.moveTo(7200, 4700);
        ctx.bezierCurveTo(8500, 5500, 9600, 6500, 10800, 7700);
        ctx.bezierCurveTo(12100, 9000, 13900, 9300, 15700, 10400);
      });
      ctx.beginPath();
      ctx.ellipse(1450, 2650, 355, 190, -0.25, 0, Math.PI * 2);
      ctx.fillStyle = "#547c60";
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(1450, 2643, 340, 175, -0.25, 0, Math.PI * 2);
      const water = ctx.createLinearGradient(1200, 2510, 1700, 2780);
      water.addColorStop(0, "#87cfc3");
      water.addColorStop(0.55, "#61aaa7");
      water.addColorStop(1, "#528e91");
      ctx.fillStyle = water;
      ctx.fill();
      ctx.lineWidth = 7;
      ctx.strokeStyle = "#b2dbc2";
      ctx.stroke();
      ctx.strokeStyle = "#d2eee0";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(1400, 2620, 90, 25, -0.25, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(1540, 2692, 55, 14, -0.25, 0, Math.PI * 2);
      ctx.stroke();
      decor.forEach((d) => {
        if (
          d.x > sx - 70 &&
          d.x < sx + visibleWidth + 70 &&
          d.y > sy - 70 &&
          d.y < sy + visibleHeight + 70
        )
          drawDecor(d);
      });
      loreObjects.forEach((object) => {
        if (
          object.x > sx - 110 &&
          object.x < sx + visibleWidth + 110 &&
          object.y > sy - 110 &&
          object.y < sy + visibleHeight + 110
        )
          drawLoreObject(object, t);
      });
      shops.forEach((s) => {
        if (
          s.x > sx - 150 &&
          s.x < sx + visibleWidth + 150 &&
          s.y > sy - 150 &&
          s.y < sy + visibleHeight + 150
        )
          drawShop(s, shops.indexOf(s));
      });
      if (state.houseOwned) drawHome();
      characters.forEach((character) => {
        if (
          character.x > sx - 55 &&
          character.x < sx + visibleWidth + 55 &&
          character.y > sy - 80 &&
          character.y < sy + visibleHeight + 55
        )
          drawCharacter(character);
      });
      nodes.forEach((n) => {
        if (
          state.collected.has(n.id) ||
          n.x < sx - 50 ||
          n.x > sx + visibleWidth + 50 ||
          n.y < sy - 50 ||
          n.y > sy + visibleHeight + 50
        )
          return;
        if (n.type === "crystal") drawCrystal(n, t);
        else if (flowerIsTrampled(n)) drawTrampledFlower(n);
        else drawFlower(n);
      });
      drawGatheringBar(t);
      if (state.riding && state.horseOwned) drawHorse(t);
      drawPlayer(state.riding && state.horseOwned, t);
      drawPuddleSplash(t);
      ctx.restore();
      if (isNight) {
        ctx.save();
        drawMoonlight();
        ctx.restore();
        ctx.save();
        ctx.translate(vw / 2, vh / 2);
        ctx.scale(zoom, zoom);
        ctx.translate(-cameraX, -cameraY);
        nodes.forEach((n) => {
          if (
            n.type === "flower" &&
            !state.collected.has(n.id) &&
            !flowerIsTrampled(n) &&
            n.x > sx - 50 &&
            n.x < sx + visibleWidth + 50 &&
            n.y > sy - 50 &&
            n.y < sy + visibleHeight + 50
          )
            drawFlower(n);
        });
        ctx.restore();
      }
      drawWeatherEffects(t);
      updateWeatherStatus();
      const near = shops.find(
          (s) => Math.hypot(s.x - state.player.x, s.y - state.player.y) < 170,
        ),
        nearCharacter = characters.find(
          (character) =>
            Math.hypot(
              character.x - state.player.x,
              character.y - state.player.y,
            ) < 125,
        ),
        storyNear = loreObjects.find(
          (object) =>
            Math.hypot(object.x - state.player.x, object.y - state.player.y) <
            155,
        ),
        biome = world.biomeAt(state.player.x, state.player.y);
      document.getElementById("location").textContent = near
        ? "📍 " + near.label
        : nearCharacter
          ? "👋 " + nearCharacter.name
        : storyNear
          ? "📖 " + storyNear.title
          : biome === "meadow" &&
              Math.hypot(1450 - state.player.x, 2650 - state.player.y) < 450
            ? "🌊 Crystal Pond"
            : biomeInfo[biome].icon + " " + biomeInfo[biome].name;
      requestAnimationFrame(draw);
    }
    function flowerEmoji(name) {
      return flowerArtwork(typeof name === "number" ? allFlowers[name] : name);
    }
    function stopMovement() {
      movementCodes.forEach((code) => (keys[code] = false));
      walkTarget = null;
      moving = false;
    }
    function move() {
      let dx =
          (keys.ArrowRight || keys.KeyD ? 1 : 0) -
          (keys.ArrowLeft || keys.KeyA ? 1 : 0),
        dy =
          (keys.ArrowDown || keys.KeyS ? 1 : 0) -
          (keys.ArrowUp || keys.KeyW ? 1 : 0);
      if (dx || dy) {
        walkTarget = null;
      } else if (walkTarget) {
        const distance = Math.hypot(
          walkTarget.x - state.player.x,
          walkTarget.y - state.player.y,
        );
        if (distance <= walkTarget.stopDistance) {
          const target = walkTarget;
          walkTarget = null;
          if (target.nodeId) {
            const node = nodes.find((item) => item.id === target.nodeId);
            if (node && !nodeUnavailable(node))
              gathering = { id: target.nodeId, started: performance.now() };
          } else if (target.story) {
            openLore(target.story);
          } else if (target.character) {
            openCharacter(target.character);
          }
        } else {
          dx = walkTarget.x - state.player.x;
          dy = walkTarget.y - state.player.y;
        }
      }
      moving = false;
      if (dx || dy) {
        let l = Math.hypot(dx, dy),
          speed = state.riding && state.horseOwned ? 3.3 : 1.65,
          oldX = state.player.x,
          oldY = state.player.y,
          nextX = Math.max(35, Math.min(W - 35, oldX + (dx / l) * speed)),
          nextY = Math.max(35, Math.min(H - 35, oldY + (dy / l) * speed));
        if (!world.isBlocked(nextX, oldY, oldX, oldY, state.houseOwned))
          state.player.x = nextX;
        if (
          !world.isBlocked(
            state.player.x,
            nextY,
            state.player.x,
            oldY,
            state.houseOwned,
          )
        )
          state.player.y = nextY;
        moving = state.player.x !== oldX || state.player.y !== oldY;
        if (moving)
          trampleFlowersOnPath(oldX, oldY, state.player.x, state.player.y);
        if (!moving && walkTarget) {
          walkTarget = null;
          tell("That spot is blocked. Tap another place to move there.");
        }
        if (gathering) {
          gathering = null;
          tell("Gathering paused. Stay still and click the item again.");
        }
      }
      updatePuddleSplash();
      requestAnimationFrame(move);
    }
    function updatePinchZoom() {
      if (activeTouches.size < 2 || !pinchStart) return;
      const points = [...activeTouches.values()].slice(0, 2),
        midpointX =
          (points[0].clientX + points[1].clientX) / 2 -
          canvas.getBoundingClientRect().left,
        midpointY =
          (points[0].clientY + points[1].clientY) / 2 -
          canvas.getBoundingClientRect().top,
        distance = Math.hypot(
          points[0].clientX - points[1].clientX,
          points[0].clientY - points[1].clientY,
        );
      zoom = Math.max(
        minZoom,
        Math.min(maxZoom, (pinchStart.zoom * distance) / pinchStart.distance),
      );
      cameraX = pinchStart.worldX - (midpointX - vw / 2) / zoom;
      cameraY = pinchStart.worldY - (midpointY - vh / 2) / zoom;
      suppressMapClickUntil = performance.now() + 500;
    }
    function releaseMapPointer(event) {
      if (event.pointerId === panPointerId) {
        panPointerId = null;
        panStart = null;
        canvas.classList.remove("panning");
        suppressMapClickUntil = performance.now() + 500;
      }
      if (activeTouches.has(event.pointerId)) {
        activeTouches.delete(event.pointerId);
        if (pinchStart) suppressMapClickUntil = performance.now() + 500;
        if (activeTouches.size < 2) pinchStart = null;
      }
    }
    canvas.addEventListener("pointerdown", (event) => {
      if (event.pointerType === "mouse" && event.button === 1) {
        event.preventDefault();
        if (cameraFollowsPlayer) {
          cameraX = state.player.x;
          cameraY = state.player.y;
        }
        cameraFollowsPlayer = false;
        panPointerId = event.pointerId;
        panStart = {
          clientX: event.clientX,
          clientY: event.clientY,
          cameraX,
          cameraY,
        };
        canvas.classList.add("panning");
        canvas.setPointerCapture(event.pointerId);
        return;
      }
      if (event.pointerType !== "touch") return;
      activeTouches.set(event.pointerId, {
        clientX: event.clientX,
        clientY: event.clientY,
      });
      canvas.setPointerCapture(event.pointerId);
      if (activeTouches.size === 2) {
        event.preventDefault();
        if (cameraFollowsPlayer) {
          cameraX = state.player.x;
          cameraY = state.player.y;
        }
        cameraFollowsPlayer = false;
        const points = [...activeTouches.values()],
          midpointX =
            (points[0].clientX + points[1].clientX) / 2 -
            canvas.getBoundingClientRect().left,
          midpointY =
            (points[0].clientY + points[1].clientY) / 2 -
            canvas.getBoundingClientRect().top,
          { sx, sy } = cameraView();
        pinchStart = {
          distance: Math.max(
            1,
            Math.hypot(
              points[0].clientX - points[1].clientX,
              points[0].clientY - points[1].clientY,
            ),
          ),
          zoom,
          worldX: sx + midpointX / zoom,
          worldY: sy + midpointY / zoom,
        };
        suppressMapClickUntil = performance.now() + 500;
      }
    });
    canvas.addEventListener("pointermove", (event) => {
      if (event.pointerId === panPointerId && panStart) {
        cameraX = panStart.cameraX - (event.clientX - panStart.clientX) / zoom;
        cameraY = panStart.cameraY - (event.clientY - panStart.clientY) / zoom;
        suppressMapClickUntil = performance.now() + 500;
        return;
      }
      if (!activeTouches.has(event.pointerId)) return;
      activeTouches.set(event.pointerId, {
        clientX: event.clientX,
        clientY: event.clientY,
      });
      updatePinchZoom();
    });
    canvas.addEventListener("pointerup", releaseMapPointer);
    canvas.addEventListener("pointercancel", releaseMapPointer);
    canvas.addEventListener("click", (e) => {
      if (performance.now() < suppressMapClickUntil) return;
      const rect = canvas.getBoundingClientRect(),
        { sx, sy } = cameraView();
      const x = sx + (e.clientX - rect.left) / zoom,
        y = sy + (e.clientY - rect.top) / zoom;
      cameraFollowsPlayer = true;
      const character = characters
        .map((person) => ({
          person,
          distance: Math.hypot(person.x - x, person.y - y),
        }))
        .filter((item) => item.distance < 48)
        .sort((a, b) => a.distance - b.distance)[0];
      if (character) {
        approachCharacter(character.person);
        return;
      }
      if (
        state.houseOwned &&
        x >= homeSite.gardenX - 18 &&
        x <= homeSite.gardenX + homeSite.columns * homeSite.spacingX &&
        y >= homeSite.gardenY - 18 &&
        y <=
          homeSite.gardenY + homeSite.rows * homeSite.spacingY
      ) {
        setActiveTab("home");
        update();
        return;
      }
      const story = loreObjects
        .map((object) => ({
          object,
          distance: Math.hypot(object.x - x, object.y - y),
        }))
        .filter((item) => item.distance < item.object.radius + 24)
        .sort((a, b) => a.distance - b.distance)[0];
      if (story) {
        const distance = Math.hypot(
          story.object.x - state.player.x,
          story.object.y - state.player.y,
        );
        if (distance > 170) {
          gathering = null;
          walkTarget = {
            x: story.object.x,
            y: story.object.y,
            stopDistance: 145,
            story: story.object,
          };
        } else {
          openLore(story.object);
        }
        return;
      }
      const target = nodes
        .filter((n) => !nodeUnavailable(n))
        .map((n) => ({ node: n, distance: Math.hypot(n.x - x, n.y - y) }))
        .filter((item) => item.distance < 24)
        .sort((a, b) => a.distance - b.distance)[0];
      if (!target) {
        gathering = null;
        walkTarget = { x, y, stopDistance: 8 };
        return;
      }
      const distance = Math.hypot(
        target.node.x - state.player.x,
        target.node.y - state.player.y,
      );
      if (distance > 85) {
        gathering = null;
        walkTarget = {
          x: target.node.x,
          y: target.node.y,
          stopDistance: 75,
          nodeId: target.node.id,
        };
      } else {
        walkTarget = null;
        gathering = { id: target.node.id, started: performance.now() };
      }
      tell(
        distance > 85
          ? "Walking to gather... 🌸"
          : "Gathering... Layla will pick this up in 1 second!",
      );
    });
    window.addEventListener("keydown", (e) => {
      if (!document.getElementById("lore-modal").hidden) {
        if (e.key === "Escape") closeLore();
        return;
      }
      if (
        e.target instanceof Element &&
        e.target.closest("input,select,textarea,[contenteditable=true]")
      )
        return;
      if (movementCodes.includes(e.code)) {
        e.preventDefault();
        cameraFollowsPlayer = true;
        keys[e.code] = true;
      } else if (e.code === "Space") {
        e.preventDefault();
      }
    });
    window.addEventListener("keyup", (e) => {
      if (movementCodes.includes(e.code)) {
        e.preventDefault();
        keys[e.code] = false;
      }
    });
    window.addEventListener("blur", stopMovement);
    window.addEventListener("pagehide", stopMovement);
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) stopMovement();
    });
    window.addEventListener("pointerdown", stopMovement);
    function countPotions() {
      return state.potions.reduce((n, p) => n + p.qty, 0);
    }
    function updateHeader() {
      document.getElementById("coins").textContent = state.coins;
      document.getElementById("potion-total").textContent = countPotions();
      const level = document.getElementById("player-level"),
        xpText = document.getElementById("xp-text"),
        progress = document.getElementById("xp-progress"),
        fill = document.getElementById("xp-fill"),
        required =
          state.level < MAX_LEVEL ? xpRequiredForLevel(state.level) : 0,
        percent =
          state.level >= MAX_LEVEL
            ? 100
            : Math.floor((state.xp / required) * 100);
      level.textContent = `Level ${state.level}`;
      xpText.textContent =
        state.level >= MAX_LEVEL
          ? "MAX LEVEL"
          : `${state.xp}/${required} XP · ${percent}%`;
      progress.setAttribute("aria-valuenow", String(percent));
      progress.setAttribute(
        "aria-valuetext",
        state.level >= MAX_LEVEL
          ? "Maximum level reached"
          : `Level ${state.level}, ${state.xp} of ${required} XP, ${percent}%`,
      );
      fill.style.width = `${percent}%`;
    }
    function flowerOptions(index) {
      return [
        allFlowers[index],
        index < variants.length ? variants[index] : null,
      ].filter((n) => n && (state.flowers[n] || 0) > 0);
    }
    function flowerCount(index) {
      return flowerOptions(index).reduce(
        (total, name) => total + state.flowers[name],
        0,
      );
    }
    function hasIngredients(r) {
      const optsA = flowerOptions(r.a),
        optsB = flowerOptions(r.b);
      if (r.a !== r.b) return optsA.length > 0 && optsB.length > 0;
      return optsA.reduce((n, name) => n + state.flowers[name], 0) >= 2;
    }
    function takeFlower(index) {
      const name = flowerOptions(index)[0];
      if (name) state.flowers[name]--;
    }
    function recipeList() {
      const available = recipes.filter(hasIngredients),
        shown = state.onlyAvailable ? available : recipes;
      return shown.length
        ? shown
            .map((r) => {
              const i = recipes.indexOf(r),
                a = flowerCount(r.a),
                b = flowerCount(r.b);
              return `<div class="recipe"><div><strong>${r.name}</strong><small>${flowerEmoji(allFlowers[r.a])} ${a} + ${flowerEmoji(allFlowers[r.b])} ${b}${r.epic ? " · ✨ Epic chance" : ""}</small></div><button class="make" data-craft="${i}" ${!hasIngredients(r) || state.transformation || state.mixing ? "disabled" : ""}>Mix</button></div>`;
            })
            .join("")
        : `<div class="empty">No recipes are ready yet. Gather the flowers shown in the recipes to start mixing! 🌼</div>`;
    }
    function transformProgress() {
      return state.transformation
        ? Math.min(
            1,
            Math.max(0, (Date.now() - state.transformation.startedAt) / 5000),
          )
        : 0;
    }
    function potionMixProgress() {
      return state.mixing
        ? Math.min(1, Math.max(0, (Date.now() - state.mixing.startedAt) / 3000))
        : 0;
    }
    function stopPotionMixTimer() {
      if (mixTimer !== null) {
        clearInterval(mixTimer);
        mixTimer = null;
      }
    }
    function finishPotionMix() {
      const work = state.mixing;
      if (!work) return;
      const recipe = recipes[work.recipeIndex];
      if (!recipe) {
        console.error("The saved potion mix refers to a missing recipe.");
        state.mixing = null;
        stopPotionMixTimer();
        tell("This potion mix could not finish.");
        update();
        return;
      }
      const success = Math.random() >= 0.1;
      state.mixing = null;
      stopPotionMixTimer();
      mixFeedback = { success, name: recipe.name };
      if (success) {
        const epic = recipe.epic && Math.random() < 0.08,
          existing = state.potions.find(
            (potion) => potion.name === recipe.name && potion.epic === epic,
          );
        if (existing) existing.qty++;
        else state.potions.push({ name: recipe.name, epic, qty: 1 });
        recordQuestProgress("potion", recipe.name);
        celebrate(
          "potion",
          epic ? "Epic potion!" : "Potion mixed!",
          recipe.name,
          epic ? "🟣" : "🧪",
        );
      } else tell("Oh no! The mix fizzled. The flowers were used up. 💨");
      awardExperience(10, "Potion mixed");
      update();
      clearTimeout(mixFeedbackTimer);
      mixFeedbackTimer = setTimeout(() => {
        mixFeedback = null;
        mixFeedbackTimer = null;
        update();
      }, 2300);
    }
    function updatePotionMixProgress() {
      if (!state.mixing) {
        stopPotionMixTimer();
        return;
      }
      const percent = Math.floor(potionMixProgress() * 100),
        bar = document.getElementById("potion-mix-progress"),
        fill = document.getElementById("potion-mix-progress-fill"),
        status = document.getElementById("potion-mix-status"),
        recipe = recipes[state.mixing.recipeIndex];
      if (bar) {
        bar.setAttribute("aria-valuenow", String(percent));
        if (fill) fill.style.width = percent + "%";
      }
      if (status && recipe)
        status.textContent =
          "Mixing " +
          recipe.name +
          "... " +
          Math.ceil(
            Math.max(0, 3000 - (Date.now() - state.mixing.startedAt)) / 1000,
          ) +
          " seconds left";
      if (percent >= 100) finishPotionMix();
    }
    function startPotionMix(index) {
      if (state.mixing || state.transformation) return;
      const recipe = recipes[index];
      if (!recipe) {
        tell("That recipe is not available.");
        return;
      }
      if (!hasIngredients(recipe)) {
        tell("You need both flowers to mix this potion.");
        return;
      }
      clearTimeout(mixFeedbackTimer);
      mixFeedbackTimer = null;
      mixFeedback = null;
      takeFlower(recipe.a);
      takeFlower(recipe.b);
      state.mixing = { recipeIndex: index, startedAt: Date.now() };
      update();
      tell("Mixing started! It takes 3 seconds. Keep your fingers crossed!");
      mixTimer = setInterval(updatePotionMixProgress, 50);
      updatePotionMixProgress();
    }
    function resumePotionMix() {
      stopPotionMixTimer();
      if (!state.mixing) return;
      if (
        !Number.isInteger(state.mixing.recipeIndex) ||
        !recipes[state.mixing.recipeIndex] ||
        !Number.isFinite(state.mixing.startedAt)
      ) {
        console.error("The saved potion mix could not be resumed.");
        state.mixing = null;
        tell("The saved potion mix could not be resumed.");
        update();
        return;
      }
      mixTimer = setInterval(updatePotionMixProgress, 50);
      updatePotionMixProgress();
    }
    function stopTransformationTimer() {
      if (transformTimer !== null) {
        clearInterval(transformTimer);
        transformTimer = null;
      }
    }
    function finishTransformation() {
      const work = state.transformation;
      if (!work) return;
      const flowerIndex = allFlowers.indexOf(work.flower),
        crystalIndex = crystals.indexOf(work.crystal);
      if (
        (state.flowers[work.flower] || 0) < 1 ||
        (state.crystals[work.crystal] || 0) < 1 ||
        (flowerIndex < 0 && variants.indexOf(work.flower) < 0) ||
        crystalIndex < 0
      ) {
        console.error("The flower transformation lost one of its ingredients.");
        state.transformation = null;
        stopTransformationTimer();
        tell(
          "Transformation could not finish because an ingredient is missing.",
        );
        update();
        return;
      }
      const sourceIndex =
          flowerIndex < 0
            ? variants.indexOf(work.flower) % 30
            : flowerIndex % 30,
        variant = variants[(sourceIndex + crystalIndex * 2) % 20];
      state.flowers[work.flower]--;
      state.crystals[work.crystal]--;
      state.flowers[variant] = (state.flowers[variant] || 0) + 1;
      state.discoveredFlowers.add(variant);
      state.transformation = null;
      stopTransformationTimer();
      celebrate("potion", "Flower transformed!", variant, "✨");
      update();
    }
    function updateTransformationProgress() {
      if (!state.transformation) {
        stopTransformationTimer();
        return;
      }
      const percent = Math.floor(transformProgress() * 100),
        bar = document.getElementById("transform-progress-fill"),
        progress = document.getElementById("transform-progress"),
        status = document.getElementById("transform-status");
      if (bar) bar.style.width = percent + "%";
      if (progress) progress.setAttribute("aria-valuenow", String(percent));
      if (status)
        status.textContent =
          "Transforming " +
          state.transformation.flower +
          "... " +
          Math.ceil(
            Math.max(0, 5000 - (Date.now() - state.transformation.startedAt)) /
              1000,
          ) +
          " seconds left";
      if (percent >= 100) finishTransformation();
    }
    function resumeTransformation() {
      stopTransformationTimer();
      if (state.transformation) {
        transformTimer = setInterval(updateTransformationProgress, 50);
        updateTransformationProgress();
      }
    }
    function startTransformation(flower, crystal) {
      if (state.transformation || state.mixing) return;
      state.transformation = { flower, crystal, startedAt: Date.now() };
      update();
      tell("Transformation started! Your flower will be ready in 5 seconds.");
      resumeTransformation();
    }
    function renderBagInventory() {
      const flowers = Object.entries(state.flowers).filter(([, count]) => count > 0),
        crystalsFound = Object.entries(state.crystals).filter(
          ([, count]) => count > 0,
        );
      return `<div class="section-title">Flowers (${flowers.reduce((total, [, count]) => total + count, 0)})</div>${flowers.length ? `<div class="inventory">${flowers.map(([name, count]) => `<div class="item"><span class="dot">${flowerEmoji(name)}</span><span class="name">${name}</span><span class="count">×${count}</span></div>`).join("")}</div>` : `<div class="empty">Your flower bag is empty. Tap a flower in the garden to gather it. 🌷</div>`}
    <div class="section-title">Crystals (${crystalsFound.reduce((total, [, count]) => total + count, 0)})</div>${crystalsFound.length ? `<div class="inventory">${crystalsFound.map(([name, count]) => `<div class="item"><span class="dot">💎</span><span class="name">${name}</span><span class="count">×${count}</span></div>`).join("")}</div>` : `<div class="empty">Your crystal bag is empty. Tap a crystal in the garden to gather it. 💎</div>`}`;
    }
    function renderAlchemy() {
      let f = Object.entries(state.flowers).filter(([, n]) => n > 0),
        c = Object.entries(state.crystals).filter(([, n]) => n > 0),
        p = state.potions.filter((x) => x.qty > 0),
        progress = transformProgress(),
        mixPercent = Math.floor(potionMixProgress() * 100),
        mixRecipe = state.mixing && recipes[state.mixing.recipeIndex];
      return `<h2>🧪 Alchemy Workshop</h2><p class="sub">Use flowers and crystals from your bag to transform blooms and brew potions.</p>${mixRecipe ? `<div class="card"><strong>🧪 Mixing ${mixRecipe.name}</strong><div class="mix-progress" id="potion-mix-progress" role="progressbar" aria-label="Potion mixing progress" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${mixPercent}"><div class="mix-progress-fill" id="potion-mix-progress-fill" style="width:${mixPercent}%"></div></div><p class="mix-status" id="potion-mix-status">Mixing... ${Math.ceil(Math.max(0, 3000 - (Date.now() - state.mixing.startedAt)) / 1000)} seconds left</p></div>` : mixFeedback ? `<div class="card"><strong>${mixFeedback.success ? "🧪 Mix complete!" : "💨 Mix fizzled!"}</strong><div class="mix-progress" role="progressbar" aria-label="Potion mixing result" aria-valuemin="0" aria-valuemax="100" aria-valuenow="100"><div class="mix-progress-fill ${mixFeedback.success ? "" : "failed"}" style="width:100%"></div></div><p class="mix-status ${mixFeedback.success ? "" : "failed"}">${mixFeedback.success ? mixFeedback.name + " was brewed successfully!" : "The mix failed. The flowers were used up."}</p></div>` : ""}
    <div class="section-title">Crystal Flower Magic</div><p class="sub">Use a crystal on a flower to discover one of 20 special crystal flowers. Transformation takes 5 seconds.</p>${f.length && c.length ? `<div class="cards"><div class="card"><select id="infuse-flower" aria-label="Choose flower" ${state.transformation || state.mixing ? "disabled" : ""}>${f.map(([n]) => `<option value="${n}">${n}</option>`).join("")}</select> <select id="infuse-crystal" aria-label="Choose crystal" ${state.transformation || state.mixing ? "disabled" : ""}>${c.map(([n]) => `<option value="${n}">${n}</option>`).join("")}</select><button class="action" id="infuse" ${state.transformation || state.mixing ? "disabled" : ""}>✨ Transform</button>${state.transformation ? `<div class="transform-progress" id="transform-progress" role="progressbar" aria-label="Flower transformation" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${Math.floor(progress * 100)}"><div class="transform-progress-fill" id="transform-progress-fill" style="width:${Math.floor(progress * 100)}%"></div></div><p class="transform-status" id="transform-status">Transforming ${state.transformation.flower}... ${Math.ceil(Math.max(0, 5000 - (Date.now() - state.transformation.startedAt)) / 1000)} seconds left</p>` : ""}</div></div>` : ""}
    <div class="section-title">Potion Recipes (${recipes.length})</div><p class="sub">Mixing takes 3 seconds. There is a 10% chance the mix will fail, and the flowers are used up either way. Crystal flowers can stand in for their original kind. Some special recipes may also make a purple Epic potion!</p><label class="filter-toggle"><input id="available-only" type="checkbox" ${state.onlyAvailable ? "checked" : ""}> Show only available to mix <span class="ready-count">${recipes.filter(hasIngredients).length} ready</span></label>${recipeList()}
    <div class="section-title">Potions</div>${p.length ? `<div class="cards">${p.map((x) => `<div class="item"><span class="dot">${x.epic ? "🟣" : "🧪"}</span><span class="name">${x.name}${x.epic ? " (Epic)" : ""}</span><span class="count">×${x.qty}</span></div>`).join("")}</div>` : `<div class="empty">Your potion shelf is waiting for its first brew. 🧪</div>`}`;
    }
    function renderLibrary() {
      const discoveredCount = allFlowers.filter((name) =>
          state.discoveredFlowers.has(name),
        ).length,
        variantCount = variants.filter((name) =>
          state.discoveredFlowers.has(name),
        ).length;
      const sections = Object.entries(biomeFlowerNames)
        .map(
          ([biome, names]) =>
            `<div class="section-title">${biomeInfo[biome].icon} ${biomeInfo[biome].name} (${names.filter((name) => state.discoveredFlowers.has(name)).length}/${names.length})</div><div class="library-group"><p class="sub">${biomeInfo[biome].description}</p><div class="library-grid">${names.map((name) => `<div class="library-entry ${state.discoveredFlowers.has(name) ? "" : "undiscovered"}">${flowerEmoji(name)}<span class="name">${name}</span></div>`).join("")}</div></div>`,
        )
        .join("");
      const crystalEntries = variants
        .map(
          (name, index) =>
            `<div class="library-entry ${state.discoveredFlowers.has(name) ? "" : "undiscovered"}">${flowerEmoji(name)}<span class="name">${name}</span></div>`,
        )
        .join("");
      return `<h2>📖 Flower Library</h2><p class="sub">A field guide to all 75 garden flowers. Gather a flower to record it here, and use crystals to discover 20 special transformed blooms. Each flower keeps its own colors and petal pattern in the world and your bag.</p><div class="section-title">Collection progress</div><div class="empty">🌷 Garden flowers: ${discoveredCount}/75 · ✨ Crystal flowers: ${variantCount}/20</div>${sections}<div class="section-title">✨ Crystal Flowers (${variantCount}/20)</div><div class="library-group"><p class="sub">Transform a gathered flower with a crystal in your bag to discover these rare garden forms.</p><div class="library-grid">${crystalEntries}</div></div>`;
    }
    function renderMarket() {
      let p = state.potions
        .map((potion, index) => ({ potion, index }))
        .filter(({ potion }) => potion.qty > 0);
      return `<h2>🪙 Potion Market</h2><p class="sub">Sell your lovely potions for coins. Epic purple potions are worth a little more!</p><div class="section-title">Your potions</div>${p.length ? `<div class="cards">${p.map(({ potion, index }) => `<div class="card"><div class="cardhead"><span>${potion.epic ? "🟣" : "🧪"} ${potion.name}</span><span class="rarity ${potion.epic ? "epic" : "common"}">${potion.epic ? "EPIC" : "COMMON"}</span></div><p>In your bag: ${potion.qty} · ${potion.epic ? 30 : 10} coins each</p><div class="card-actions"><button class="action" data-sell="${index}">Sell one · 🪙 ${potion.epic ? 30 : 10}</button><button class="action soft" data-sellall="${index}">Sell all</button></div></div>`).join("")}</div>` : `<div class="empty">Brew a potion first, then bring it to the market stall! 🏪</div>`}<div class="section-title">How to earn</div><div class="empty">Mix Common potions for 10 coins each or Epic potions for 30 coins each.</div>`;
    }
    function openClothingPreview(name, slot, rarityIndex, styleIndex) {
      const rarity = rarities[rarityIndex],
        modal = document.getElementById("clothing-preview"),
        action = document.getElementById("preview-action");
      document.getElementById("preview-art").innerHTML = clothingArt(
        slot,
        rarityIndex,
        styleIndex,
      );
      document.getElementById("preview-name").textContent = name;
      const badge = document.getElementById("preview-rarity");
      badge.textContent = rarity;
      badge.className = "rarity " + rarity.toLowerCase();
      action.dataset.name = name;
      action.dataset.slot = slot;
      action.dataset.price = prices[rarity];
      action.dataset.style = styleIndex;
      const owned = Boolean(state.clothes[name]);
      action.textContent = owned
        ? state.equipped[slot] === name
          ? "Wearing"
          : "Wear this"
        : "Buy · 🪙 " + prices[rarity];
      action.disabled = owned && state.equipped[slot] === name;
      modal.hidden = false;
      document.querySelector(".preview-close").focus();
    }
    function closeClothingPreview() {
      document.getElementById("clothing-preview").hidden = true;
    }
    function buyClothing(name, slot, price) {
      if (state.coins < price) {
        tell("You need more coins. Sell some potions!");
        return;
      }
      state.coins -= price;
      state.clothes[name] = true;
      state.equipped[slot] = name;
      celebrate("clothes", "New outfit!", name + " is yours!", "✨");
      awardExperience(15, "Clothing purchased");
      update();
    }
    function wearClothing(name, slot) {
      state.equipped[slot] = name;
      tell("Outfit changed! 🌟");
      update();
    }
    function renderClothes() {
      let owned = Object.entries(state.clothes),
        itemCount = Object.values(clothingNames).reduce(
          (total, names) => total + names.length,
          0,
        );
      return `<h2>🧣 Clothes Shop</h2><p class="sub">Explore ${itemCount} colorful pieces across six outfit slots. Tap any illustration to preview it.</p><div class="section-title">What Layla is wearing</div><div class="wardrobe">${slots.map((s) => `<div class="slot"><b>${s}</b>${state.equipped[s] || "Nothing yet"}</div>`).join("")}</div><div class="section-title">Clothes to buy</div><div class="cards">${slots
        .map(
          (s) =>
            `<div class="card"><div class="cardhead">${s} ${state.equipped[s] ? "· Wearing " + state.equipped[s] : ""}</div><div class="cloth-options">${clothingNames[
              s
            ]
              .map((name, styleIndex) => {
                const rarityIndex = styleIndex % rarities.length,
                  rarity = rarities[rarityIndex],
                  isOwned = state.clothes[name];
                return `<div class="cloth-option"><button class="cloth-thumb ${rarity.toLowerCase()}" type="button" data-preview="${name}" data-slot="${s}" data-rarity="${rarityIndex}" data-style="${styleIndex}" aria-label="Preview ${name}">${clothingArt(s, rarityIndex, styleIndex)}</button><div class="cloth-info"><div class="cloth-name">${name}</div><div class="cloth-meta"><span class="rarity ${rarity.toLowerCase()}">${rarity}</span></div><div class="cloth-actions">${isOwned ? `<button class="action soft" data-equip="${name}" data-slot="${s}">${state.equipped[s] === name ? "Wearing" : "Wear"}</button>` : `<button class="action" data-buy="${name}" data-slot="${s}" data-price="${prices[rarity]}">Buy · 🪙 ${prices[rarity]}</button>`}</div></div></div>`;
              })
              .join("")}</div></div>`,
        )
        .join(
          "",
        )}</div><div class="section-title">Owned pieces</div>${owned.length ? `<div class="inventory">${owned.map(([n]) => `<div class="item"><span class="name">${n}</span></div>`).join("")}</div>` : `<div class="empty">Earn coins by selling potions, then pick a favorite outfit! 👗</div>`}<p class="sub" style="margin-top:12px">Common 20 · Rare 60 · Epic 150 · Legendary 350 coins</p>`;
    }
    function atStable() {
      return (
        Math.hypot(shops[3].x - state.player.x, shops[3].y - state.player.y) <
        220
      );
    }
    function renderStable() {
      return `<h2>🐴 Meadow Stable</h2><p class="sub">Meet a trusty horse to explore the garden together. Riding doubles Layla's walking speed.</p><div class="section-title">Stable</div>${state.horseOwned ? `<div class="card"><div class="cardhead"><span>🌟 Your horse</span><span class="rarity rare">BEST FRIEND</span></div><p>Your horse is ready for an adventure. Ride to travel twice as fast!</p><button class="action" data-toggle-riding>${state.riding ? "Get off and walk" : "🐎 Saddle up and ride"}</button></div>` : `<div class="card"><div class="cardhead"><span>🐴 Meadow horse</span><span class="rarity epic">SPECIAL</span></div><p>A gentle horse who will carry Layla around the garden at double speed.</p><p><strong>600 coins</strong> · No outfit requirements.</p>${atStable() ? "" : `<p>Visit the Horse Stable on the map to buy your horse.</p>`}<button class="action" data-buy-horse ${!atStable() || state.coins < 600 ? "disabled" : ""}>Buy horse · 🪙 600</button></div>`}<div class="section-title">Your coins</div><div class="empty">You have 🪙 ${state.coins}. ${state.coins < 600 && !state.horseOwned ? "Sell potions at the market to save up for a horse." : ""}</div>`;
    }
    function renderHome() {
      const questCards = characters
          .filter((character) => character.quest)
          .map(({ name, quest }) => {
            const progress = state.quests[quest.id],
              reward = getQuestReward(
                quest.itemType,
                quest.itemName,
                quest.amount,
              );
            return `<div class="quest-card"><strong>${name} · ${quest.itemName}</strong><p>${progress ? `${progress.progress}/${quest.amount} ${quest.itemName} · ${progress.status === "complete" ? "Complete" : "In progress"}` : "Not accepted yet · Talk to this character on the map."}</p><p>Reward: ${reward.xp} XP and ${reward.gold} gold</p></div>`;
          })
          .join(""),
        seeds = Object.entries(state.seeds).filter(([, count]) => count > 0),
        plantsByFlower = new Map();
      state.gardenPlants.forEach((plant) => {
        const group = plantsByFlower.get(plant.flower) || [];
        group.push(plant);
        plantsByFlower.set(plant.flower, group);
      });
      const plantRows = [...plantsByFlower.entries()]
        .map(([flower, plants]) => {
          const mature = plants.filter(
              (plant) =>
                plant.plantedAt + gardenGrowthGameMinutes <= state.gameMinutes,
            ).length,
            earliest = Math.min(...plants.map((plant) => plant.plantedAt)),
            progress = Math.floor(
              Math.min(
                1,
                Math.max(
                  0,
                  (state.gameMinutes - earliest) / gardenGrowthGameMinutes,
                ),
              ) * 100,
            );
          return `<div class="garden-plant-row"><div class="garden-plant-info"><div><span class="name">${flowerEmoji(flower)} ${escapeHtml(flower)}</span><span class="garden-plant-count">${mature} ready · ${plants.length} planted</span></div><div class="garden-progress" role="progressbar" aria-label="${escapeHtml(flower)} garden growth" aria-valuemin="0" aria-valuemax="100" aria-valuenow="${progress}"><div class="garden-progress-fill" style="width:${progress}%"></div></div></div><button class="action" data-harvest-garden="${escapeHtml(flower)}" ${mature ? "" : "disabled"}>Harvest${mature ? ` · ${mature}` : ""}</button></div>`;
        })
        .join("");
      return `<h2>🏡 Home & Garden</h2><p class="sub">Your seed bag and garden live here, separate from your wildflower collection.</p><div class="section-title">Your home</div>${state.houseOwned ? `<div class="empty">Your meadow home is built. Garden: ${state.gardenPlants.length}/${gardenCapacity} spaces · Gold: ${state.coins}</div>` : `<div class="empty">Meet Rowan at the meadow plot to build a home for ${housePrice} gold. Your seeds are saved until then.</div>`}<div class="section-title">Quests</div>${questCards}<div class="section-title">Flower seeds (${seeds.reduce((total, [, count]) => total + count, 0)})</div>${seeds.length ? `<div class="garden-seed-list">${seeds.map(([flower, count]) => `<div class="garden-seed-row"><span class="name">${flowerEmoji(flower)} ${escapeHtml(flower)} · ×${count}</span><button class="action" data-plant="${escapeHtml(flower)}" ${!state.houseOwned || state.gardenPlants.length >= gardenCapacity ? "disabled" : ""}>Plant one</button></div>`).join("")}</div>` : `<div class="empty">Gather wild flowers or harvest your garden to collect seeds.</div>`}<div class="section-title">Garden flowers · ${state.gardenPlants.length}/${gardenCapacity}</div>${state.houseOwned ? plantRows || `<div class="empty">Your garden is empty. Plant a seed and it will be ready in two in-game days.</div>` : `<div class="empty">Build your home to unlock the 200-plot garden.</div>`}`;
    }
    function plantGardenSeed(flower) {
      const result = state.plantGardenSeed(flower, state.gameMinutes);
      if (result !== "planted") {
        tell(
          result === "no-house"
            ? "Build your meadow home before planting seeds."
            : result === "full"
              ? "Your garden is full. Harvest a flower before planting more."
              : "You don't have that flower seed.",
        );
        return;
      }
      tell(`${flower} planted! It will be ready in two in-game days.`);
      update();
    }
    function harvestGardenFlowers(flower) {
      const harvested = state.harvestGardenFlowers(flower, state.gameMinutes);
      if (!harvested) {
        tell(`${flower} is still growing.`);
        return;
      }
      state.flowers[flower] = (state.flowers[flower] || 0) + harvested;
      state.seeds[flower] = (state.seeds[flower] || 0) + harvested;
      state.discoveredFlowers.add(flower);
      recordQuestProgress("flower", flower, harvested);
      awardExperience(harvested * 4, "Garden flowers harvested");
      tell(`Harvested ${harvested} ${flower}${harvested === 1 ? "" : "s"} and collected ${harvested} seeds.`);
      update();
    }
    function update() {
      updateHeader();
      panel.innerHTML =
        state.tab === "alchemy"
          ? renderAlchemy()
          : state.tab === "market"
            ? renderMarket()
            : state.tab === "home"
              ? renderHome()
            : state.tab === "clothes"
              ? renderClothes()
              : state.tab === "stable"
                ? renderStable()
                : renderLibrary();
      const bagModal = document.getElementById("bag-modal");
      if (!bagModal.hidden)
        document.getElementById("bag-inventory").innerHTML =
          renderBagInventory();
      save();
    }
    function setMenuCollapsed(collapsed) {
      rightMenu.classList.toggle("collapsed", collapsed);
      layout.classList.toggle("menu-collapsed", collapsed);
      menuToggle.textContent = collapsed ? "☰" : "◀ Hide";
      menuToggle.setAttribute("aria-expanded", String(!collapsed));
      menuToggle.setAttribute(
        "aria-label",
        collapsed ? "Show menu" : "Hide menu",
      );
      menuToggle.title = collapsed ? "Show menu" : "Hide menu";
      requestAnimationFrame(resize);
    }
    function setActiveTab(tab) {
      state.tab = tab;
      document
        .querySelectorAll(".tab")
        .forEach((button) =>
          button.classList.toggle("active", button.dataset.tab === tab),
        );
    }
    function openGameMenu() {
      const raw = localStorage.getItem(manualSaveKey),
        status = document.getElementById("save-status"),
        loadButton = document.querySelector('[data-game-action="load"]');
      document.getElementById("new-game-confirm").hidden = true;
      document.getElementById("game-menu-actions").hidden = false;
      if (raw) {
        let savedAt = "";
        try {
          const data = JSON.parse(raw);
          savedAt = data.savedAt ? new Date(data.savedAt).toLocaleString() : "";
        } catch (e) {
          console.error("The saved game summary could not be read.", e);
        }
        status.textContent = savedAt
          ? "Saved adventure available · " + savedAt
          : "A saved adventure is available.";
      } else {
        status.textContent =
          "No saved game yet. Save your current adventure to create one.";
      }
      loadButton.disabled = !raw;
      document.getElementById("game-menu-modal").hidden = false;
    }
    function closeGameMenu() {
      document.getElementById("game-menu-modal").hidden = true;
      document.getElementById("open-game-menu").focus();
    }
    function openBag() {
      document.getElementById("bag-inventory").innerHTML = renderBagInventory();
      document.getElementById("bag-modal").hidden = false;
      document.getElementById("bag-close").focus();
    }
    function closeBag() {
      document.getElementById("bag-modal").hidden = true;
      document.getElementById("open-bag").focus();
    }
    function saveManualGame() {
      try {
        localStorage.setItem(
          manualSaveKey,
          JSON.stringify({
            ...gameSnapshot(),
            savedAt: new Date().toISOString(),
          }),
        );
        openGameMenu();
        tell("Adventure saved! 💾");
      } catch (error) {
        console.error("Could not save the game.", error);
        document.getElementById("save-status").textContent =
          "Could not save. Check that browser storage is available.";
        tell("Could not save the game.");
      }
    }
    function startNewGame() {
      state.reset();
      stopTransformationTimer();
      stopPotionMixTimer();
      clearTimeout(mixFeedbackTimer);
      mixFeedbackTimer = null;
      mixFeedback = null;
      gathering = null;
      walkTarget = null;
      Object.keys(keys).forEach((key) => (keys[key] = false));
      setActiveTab("alchemy");
      setMenuCollapsed(false);
      closeGameMenu();
      update();
      tell("A brand-new adventure begins! 🌱");
    }
    function loadManualGame() {
      const raw = localStorage.getItem(manualSaveKey);
      if (!raw) {
        tell("There isn't a saved game to load yet.");
        return;
      }
      try {
        restoreSnapshot(JSON.parse(raw));
        state.onlyAvailable = false;
        walkTarget = null;
        setActiveTab("alchemy");
        setMenuCollapsed(false);
        closeGameMenu();
        update();
        resumeTransformation();
        resumePotionMix();
        tell("Saved adventure loaded! 🌿");
      } catch (error) {
        console.error("Could not load the saved game.", error);
        document.getElementById("save-status").textContent =
          "This save could not be loaded. It may be damaged.";
        tell("Could not load the saved game.");
      }
    }
    document.querySelectorAll(".tab").forEach((b) =>
      b.addEventListener("click", () => {
        setActiveTab(b.dataset.tab);
        update();
      }),
    );
    menuToggle.addEventListener("click", () =>
      setMenuCollapsed(!rightMenu.classList.contains("collapsed")),
    );
    document
      .getElementById("open-game-menu")
      .addEventListener("click", openGameMenu);
    document.getElementById("open-bag").addEventListener("click", openBag);
    document.getElementById("bag-modal").addEventListener("click", (e) => {
      if (e.target.closest("[data-close-bag]")) closeBag();
    });
    document
      .getElementById("game-menu-modal")
      .addEventListener("click", (e) => {
        if (e.target.closest("[data-close-game-menu]")) {
          closeGameMenu();
          return;
        }
        const action = e.target.closest("[data-game-action]");
        if (action) {
          if (action.dataset.gameAction === "save") saveManualGame();
          else if (action.dataset.gameAction === "load") loadManualGame();
          else {
            document.getElementById("game-menu-actions").hidden = true;
            document.getElementById("new-game-confirm").hidden = false;
            document.getElementById("confirm-new-game").focus();
          }
        }
        if (e.target.id === "confirm-new-game") startNewGame();
        if (e.target.id === "cancel-new-game") {
          document.getElementById("new-game-confirm").hidden = true;
          document.getElementById("game-menu-actions").hidden = false;
        }
      });
    document.getElementById("lore-modal").addEventListener("click", (e) => {
      if (e.target.closest("[data-close-lore]")) closeLore();
    });
    characterModal.addEventListener("click", (e) => {
      if (e.target.closest("[data-close-character]")) {
        closeCharacter();
        return;
      }
      if (e.target.closest("#character-open-garden")) {
        closeCharacter();
        setActiveTab("home");
        update();
        return;
      }
      const flowerSale = e.target.closest("[data-sell-flowers]");
      if (flowerSale) {
        sellFlowerBundle(flowerSale.dataset.sellFlowers);
        return;
      }
      if (!e.target.closest("#character-task-action") || !currentCharacter)
        return;
      if (currentCharacter.homeBroker) {
        buyHouse();
        return;
      }
      const quest = currentCharacter.quest;
      if (quest && state.acceptQuest(quest.id)) {
        tell(`${currentCharacter.name}'s quest accepted!`);
        update();
        renderCharacterDialog();
      }
    });
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!document.getElementById("bag-modal").hidden) closeBag();
        else if (!characterModal.hidden) closeCharacter();
        else if (!document.getElementById("lore-modal").hidden) closeLore();
        else if (!document.getElementById("game-menu-modal").hidden)
          closeGameMenu();
        else if (!document.getElementById("clothing-preview").hidden)
          closeClothingPreview();
      }
    });
    panel.addEventListener("change", (e) => {
      if (e.target.id === "available-only") {
        const scrollTop = panel.scrollTop;
        state.onlyAvailable = e.target.checked;
        update();
        panel.scrollTop = scrollTop;
      }
    });
    panel.addEventListener("click", (e) => {
      const plant = e.target.closest("[data-plant]");
      if (plant) {
        plantGardenSeed(plant.dataset.plant);
        return;
      }
      const harvest = e.target.closest("[data-harvest-garden]");
      if (harvest) {
        harvestGardenFlowers(harvest.dataset.harvestGarden);
        return;
      }
      const preview = e.target.closest("[data-preview]");
      if (preview) {
        openClothingPreview(
          preview.dataset.preview,
          preview.dataset.slot,
          Number(preview.dataset.rarity),
          Number(preview.dataset.style),
        );
        return;
      }
      const buyHorse = e.target.closest("[data-buy-horse]");
      if (buyHorse) {
        if (!atStable()) {
          tell("Visit the Horse Stable on the map first!");
          return;
        }
        if (state.coins < 600) {
          tell("You need 600 coins to buy a horse.");
          return;
        }
        state.coins -= 600;
        state.horseOwned = true;
        state.riding = true;
        celebrate(
          "clothes",
          "New companion!",
          "Your horse is ready to ride!",
          "🐴",
        );
        update();
        return;
      }
      const toggleRiding = e.target.closest("[data-toggle-riding]");
      if (toggleRiding) {
        state.riding = !state.riding;
        tell(
          state.riding
            ? "Saddle up! You can travel twice as fast. 🐎"
            : "You are walking with your horse.",
        );
        update();
        return;
      }
      const craft = e.target.closest("[data-craft]");
      if (craft) {
        startPotionMix(Number(craft.dataset.craft));
        return;
      }
      const infusion = e.target.closest("#infuse");
      if (infusion) {
        const flower = document.getElementById("infuse-flower").value,
          crystal = document.getElementById("infuse-crystal").value;
        if (!state.flowers[flower] || !state.crystals[crystal]) {
          tell("Choose a flower and a crystal first.");
          return;
        }
        startTransformation(flower, crystal);
        return;
      }
      const sell = e.target.closest("[data-sell]");
      const sellAll = e.target.closest("[data-sellall]");
      if (sell || sellAll) {
        let index = Number(
            (sell || sellAll).dataset.sell ??
              (sellAll && sellAll.dataset.sellall),
          ),
          p = state.potions[index];
        if (!p || p.qty <= 0) return;
        let amount = sellAll ? p.qty : 1;
        state.coins += amount * (p.epic ? 30 : 10);
        p.qty -= amount;
        celebrate(
          "coins",
          "Potion sold!",
          "+" + amount * (p.epic ? 30 : 10) + " coins",
          "🪙",
        );
        update();
        return;
      }
      const buy = e.target.closest("[data-buy]");
      if (buy) {
        buyClothing(
          buy.dataset.buy,
          buy.dataset.slot,
          Number(buy.dataset.price),
        );
        return;
      }
      const equip = e.target.closest("[data-equip]");
      if (equip) {
        wearClothing(equip.dataset.equip, equip.dataset.slot);
      }
    });
    document
      .getElementById("clothing-preview")
      .addEventListener("click", (e) => {
        if (e.target.closest("[data-close-preview]")) {
          closeClothingPreview();
          return;
        }
        if (e.target.id === "preview-action") {
          const action = e.target,
            name = action.dataset.name,
            slot = action.dataset.slot;
          closeClothingPreview();
          if (state.clothes[name]) wearClothing(name, slot);
          else buyClothing(name, slot, Number(action.dataset.price));
        }
      });
    window.addEventListener("keydown", (e) => {
      if (
        e.key === "Escape" &&
        !document.getElementById("clothing-preview").hidden
      )
        closeClothingPreview();
    });
    update();
    resumeTransformation();
    resumePotionMix();
    draw(performance.now());
    move();
  }
}

new PotionGardenGame();
