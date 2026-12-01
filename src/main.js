import "./styles.css";
import {
  allFlowers,
  biomeFlowerNames,
  clothingNames,
  crystals,
  manualSaveKey,
  prices,
  rarities,
  recipes,
  slots,
  variants,
} from "./game-data.js";
import {
  clothingArt,
  flowerArtwork,
  flowerSvg,
} from "./artwork.js";
import { GameState } from "./game-state.js";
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
      menuToggle = document.getElementById("menu-toggle");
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
      zoom = 1,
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
      walkTarget = null,
      moving = false;
    const rand = seededRandom;
    function gameSnapshot() {
      return state.snapshot();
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
    function updateGameClock(now) {
      const elapsed = Math.max(0, now - lastClockUpdate);
      lastClockUpdate = now;
      state.gameMinutes += (elapsed * 1440) / gameDayRealTime;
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
      }
      const gameHour = Math.floor(state.gameMinutes / 60);
      if (gameHour !== lastSavedGameHour) {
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
    window.addEventListener("resize", resize);
    resize();
    function drawFlower(n) {
      let image = flowerImages.get(n.flower);
      if (!image) {
        image = new Image();
        image.src =
          "data:image/svg+xml;charset=utf-8," +
          encodeURIComponent(flowerSvg(n.flower));
        flowerImages.set(n.flower, image);
      }
      if (image.complete && image.naturalWidth)
        ctx.drawImage(image, n.x - 20, n.y - 20, 40, 40);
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
      const pulse = 0.5 + 0.12 * Math.sin(t / 500 + object.x),
        x = object.x,
        y = object.y;
      ctx.save();
      ctx.fillStyle = "#405e46";
      ctx.beginPath();
      ctx.ellipse(x, y + 17, 42, 12, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.globalAlpha = pulse;
      ctx.beginPath();
      ctx.arc(x, y - 8, 38, 0, Math.PI * 2);
      ctx.fillStyle = "#fff1b7";
      ctx.fill();
      ctx.globalAlpha = 1;
      ctx.beginPath();
      ctx.arc(x, y - 8, 32, 0, Math.PI * 2);
      ctx.fillStyle = "#f5e7bd";
      ctx.strokeStyle = "#756442";
      ctx.lineWidth = 3;
      ctx.fill();
      ctx.stroke();
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "43px system-ui";
      ctx.fillText(object.icon, x, y - 7);
      ctx.fillStyle = "#fff4d8";
      ctx.strokeStyle = "#6a5433";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x - 29, y + 27, 58, 18, 6);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#526b49";
      ctx.font = "900 10px system-ui";
      ctx.fillText("READ", x, y + 36);
      ctx.textBaseline = "alphabetic";
      ctx.restore();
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
    }
    function closeLore() {
      document.getElementById("lore-modal").hidden = true;
      canvas.focus();
    }
    function drawShop(s, index) {
      const x = s.x,
        y = s.y;
      ctx.fillStyle = "#405e46";
      ctx.beginPath();
      ctx.ellipse(x, y + 49, 91, 20, 0, 0, Math.PI * 2);
      ctx.fill();
      const roof = ["#bf664e", "#528b88", "#d09148", "#a94f43"][index],
        wall = ["#ecd29c", "#d7bd85", "#c99054", "#e0bd82"][index];
      ctx.fillStyle = wall;
      ctx.strokeStyle = "#564d3d";
      ctx.lineWidth = 4;
      ctx.beginPath();
      ctx.roundRect(x - 54, y - 12, 108, 67, 9);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 69, y - 7);
      ctx.lineTo(x - 4, y - 56);
      ctx.quadraticCurveTo(x, y - 61, x + 5, y - 56);
      ctx.lineTo(x + 69, y - 7);
      ctx.closePath();
      ctx.fillStyle = roof;
      ctx.fill();
      ctx.strokeStyle = "#564d3d";
      ctx.lineWidth = 4;
      ctx.stroke();
      ctx.strokeStyle = "#f0c58c";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - 55, y - 5);
      ctx.lineTo(x + 55, y - 5);
      ctx.stroke();
      ctx.fillStyle = "#79aeb0";
      ctx.strokeStyle = "#554d3e";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.roundRect(x - 42, y + 5, 23, 21, 5);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x - 30.5, y + 5);
      ctx.lineTo(x - 30.5, y + 26);
      ctx.moveTo(x - 42, y + 15);
      ctx.lineTo(x - 19, y + 15);
      ctx.stroke();
      ctx.fillStyle = "#a56f48";
      ctx.beginPath();
      ctx.roundRect(x + 8, y + 14, 29, 41, [8, 8, 2, 2]);
      ctx.fill();
      ctx.strokeStyle = "#554d3e";
      ctx.lineWidth = 3;
      ctx.stroke();
      ctx.fillStyle = "#efcb68";
      ctx.beginPath();
      ctx.arc(x + 29, y + 36, 2, 0, Math.PI * 2);
      ctx.fill();
      if (index === 3) {
        ctx.font = "27px sans-serif";
        ctx.textAlign = "center";
        ctx.fillText("🐴", x + 1, y + 37);
        ctx.strokeStyle = "#805c3c";
        ctx.lineWidth = 5;
        for (let side of [-1, 1]) {
          ctx.beginPath();
          ctx.moveTo(x + side * 75, y + 28);
          ctx.lineTo(x + side * 113, y + 28);
          ctx.moveTo(x + side * 75, y + 47);
          ctx.lineTo(x + side * 113, y + 47);
          ctx.stroke();
          for (let post = 0; post < 2; post++) {
            ctx.beginPath();
            ctx.moveTo(x + side * (82 + post * 28), y + 18);
            ctx.lineTo(x + side * (82 + post * 28), y + 58);
            ctx.stroke();
          }
        }
      }
      ctx.fillStyle = "#fff1c8";
      ctx.strokeStyle = "#6a5433";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.roundRect(x - 63, y - 76, 126, 24, 8);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#405c45";
      ctx.textAlign = "center";
      ctx.textBaseline = "middle";
      ctx.font = "bold 12px system-ui";
      ctx.fillText(s.label, x, y - 64);
      ctx.textBaseline = "alphabetic";
    }
    function drawHorse() {
      const x = state.player.x,
        y = state.player.y;
      ctx.fillStyle = "#3c5a40";
      ctx.beginPath();
      ctx.ellipse(x, y + 21, 37, 9, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#594335";
      ctx.lineWidth = 6;
      ctx.lineCap = "round";
      for (let side of [-1, 1]) {
        ctx.beginPath();
        ctx.moveTo(x + side * 18, y + 3);
        ctx.lineTo(x + side * 20, y + 26);
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + side * 4, y + 5);
        ctx.lineTo(x + side * 3, y + 26);
        ctx.stroke();
      }
      ctx.fillStyle = "#a96c45";
      ctx.strokeStyle = "#563f34";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.ellipse(x, y - 2, 30, 17, -0.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(x + 15, y - 11);
      ctx.quadraticCurveTo(x + 25, y - 24, x + 26, y - 36);
      ctx.lineTo(x + 40, y - 35);
      ctx.quadraticCurveTo(x + 44, y - 23, x + 35, y - 13);
      ctx.lineTo(x + 26, y - 1);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#684237";
      ctx.beginPath();
      ctx.moveTo(x + 25, y - 37);
      ctx.lineTo(x + 23, y - 47);
      ctx.lineTo(x + 30, y - 39);
      ctx.lineTo(x + 36, y - 48);
      ctx.lineTo(x + 37, y - 36);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#493830";
      ctx.beginPath();
      ctx.arc(x + 36, y - 29, 2.1, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#664535";
      ctx.lineWidth = 5;
      ctx.beginPath();
      ctx.moveTo(x - 25, y - 5);
      ctx.quadraticCurveTo(x - 42, y - 16, x - 39, y - 29);
      ctx.stroke();
      ctx.fillStyle = "#805343";
      ctx.strokeStyle = "#553c34";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.roundRect(x - 18, y - 18, 34, 8, 4);
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "#e0b967";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x - 13, y - 17);
      ctx.lineTo(x - 13, y - 11);
      ctx.moveTo(x + 10, y - 17);
      ctx.lineTo(x + 10, y - 11);
      ctx.stroke();
      ctx.strokeStyle = "#dfbd79";
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(x + 32, y - 29);
      ctx.quadraticCurveTo(x + 17, y - 25, x + 9, y - 20);
      ctx.stroke();
    }
    function drawPlayer(riding = false, t = performance.now()) {
      const x = state.player.x,
        y = state.player.y - (riding ? 25 : 0);
      ctx.fillStyle = "#385b43";
      ctx.beginPath();
      ctx.ellipse(x, y + 25, 19, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      const gait = moving ? Math.sin(t / 90) : 0;
      for (const side of [-1, 1]) {
        ctx.save();
        ctx.translate(x + (side < 0 ? -7 : 8), y + 10);
        ctx.rotate(gait * side * 0.28);
        ctx.fillStyle = "#644c3f";
        ctx.strokeStyle = "#403c36";
        ctx.lineWidth = 2.5;
        ctx.beginPath();
        ctx.roundRect(-5, 0, 10, 17, 4);
        ctx.fill();
        ctx.stroke();
        ctx.fillStyle = "#e2bb73";
        ctx.beginPath();
        ctx.ellipse(0, 17, 8, 4, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.stroke();
        ctx.restore();
      }
      // Leaf-shaped traveling cloak
      ctx.fillStyle = "#4b9b87";
      ctx.strokeStyle = "#345345";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - 13, y - 7);
      ctx.quadraticCurveTo(x - 26, y + 2, x - 21, y + 19);
      ctx.quadraticCurveTo(x, y + 26, x + 20, y + 17);
      ctx.quadraticCurveTo(x + 18, y + 2, x + 10, y - 8);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.strokeStyle = "#d5bd71";
      ctx.lineWidth = 3;
      ctx.beginPath();
      ctx.moveTo(x - 13, y + 4);
      ctx.quadraticCurveTo(x, y + 12, x + 16, y + 3);
      ctx.stroke();
      const gatheringNode =
          gathering && nodes.find((node) => node.id === gathering.id),
        mixing = Boolean(state.transformation || state.mixing);
      function drawArm(points) {
        ctx.lineCap = "round";
        ctx.lineJoin = "round";
        ctx.beginPath();
        ctx.moveTo(points[0], points[1]);
        ctx.quadraticCurveTo(points[2], points[3], points[4], points[5]);
        ctx.strokeStyle = "#345345";
        ctx.lineWidth = 8;
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(points[0], points[1]);
        ctx.quadraticCurveTo(points[2], points[3], points[4], points[5]);
        ctx.strokeStyle = "#4b9b87";
        ctx.lineWidth = 5;
        ctx.stroke();
        ctx.beginPath();
        ctx.arc(points[4], points[5], 4, 0, Math.PI * 2);
        ctx.fillStyle = "#edc48b";
        ctx.fill();
        ctx.lineWidth = 1.5;
        ctx.strokeStyle = "#493e3b";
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
        drawArm([
          x + side * 10,
          y - 1,
          x + side * 17 + vx * 3,
          y + 3 + vy * 4,
          x + side * 18 + vx * 13,
          y + 6 + vy * 10 + bob,
        ]);
        drawArm([
          x - side * 10,
          y,
          x - side * 17,
          y + 5,
          x - side * 15,
          y + 12 - bob * 0.35,
        ]);
      } else if (mixing) {
        const bob = Math.sin(t / 100) * 2.5;
        drawArm([x - 9, y - 1, x - 17, y + 4, x - 7, y + 13 + bob]);
        drawArm([x + 9, y - 1, x + 17, y + 4, x + 7, y + 13 - bob]);
        ctx.textAlign = "center";
        ctx.textBaseline = "middle";
        ctx.font = "17px system-ui";
        ctx.fillText("🧪", x, y + 15);
        ctx.textBaseline = "alphabetic";
      } else if (moving) {
        const swing = Math.sin(t / 90) * 6;
        drawArm([x - 9, y, x - 17, y + 2 + swing * 0.5, x - 17, y + 9 + swing]);
        drawArm([x + 9, y, x + 17, y + 2 - swing * 0.5, x + 17, y + 9 - swing]);
      }
      ctx.fillStyle = "#edc48b";
      ctx.strokeStyle = "#493e3b";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.arc(x, y - 12, 12, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#a95e43";
      ctx.beginPath();
      ctx.arc(x - 2, y - 17, 12, Math.PI, Math.PI * 2);
      ctx.lineTo(x + 11, y - 6);
      ctx.quadraticCurveTo(x + 2, y - 8, x - 9, y - 7);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#35463b";
      ctx.beginPath();
      ctx.arc(x - 4, y - 11, 1.6, 0, Math.PI * 2);
      ctx.arc(x + 4, y - 11, 1.6, 0, Math.PI * 2);
      ctx.fill();
      ctx.strokeStyle = "#a45143";
      ctx.lineWidth = 1.5;
      ctx.beginPath();
      ctx.arc(x, y - 8, 3.5, 0.15, Math.PI - 0.15);
      ctx.stroke();
      const hat = state.equipped.Hat || "";
      const hatColor =
        hat.includes("Moon") || hat.includes("Twilight")
          ? "#7957a5"
          : hat.includes("Golden") || hat.includes("Sunshine")
            ? "#d39b39"
            : hat.includes("Bluebell") || hat.includes("Sky")
              ? "#4a83b1"
              : "#588151";
      ctx.fillStyle = hatColor;
      ctx.strokeStyle = "#403b47";
      ctx.lineWidth = 2.5;
      ctx.beginPath();
      ctx.moveTo(x - 15, y - 20);
      ctx.quadraticCurveTo(x - 12, y - 39, x - 3, y - 44);
      ctx.quadraticCurveTo(x + 3, y - 36, x + 8, y - 22);
      ctx.closePath();
      ctx.fill();
      ctx.stroke();
      ctx.beginPath();
      ctx.ellipse(x - 3, y - 20, 19, 4.5, -0.05, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.fillStyle = "#f8d678";
      ctx.beginPath();
      ctx.arc(x - 3, y - 28, 2.5, 0, Math.PI * 2);
      ctx.fill();
      const scarf = state.equipped.Scarf;
      if (scarf) {
        ctx.fillStyle =
          scarf.includes("Star") || scarf.includes("Golden")
            ? "#e8b44e"
            : "#d66e73";
        ctx.strokeStyle = "#59454a";
        ctx.lineWidth = 1.5;
        ctx.beginPath();
        ctx.roundRect(x - 10, y - 2, 20, 6, 3);
        ctx.fill();
        ctx.stroke();
        ctx.beginPath();
        ctx.moveTo(x + 7, y + 1);
        ctx.lineTo(x + 12, y + 12);
        ctx.lineTo(x + 5, y + 11);
        ctx.fill();
        ctx.stroke();
      }
      ctx.textAlign = "center";
      ctx.font = "bold 12px system-ui";
      ctx.lineWidth = 3;
      ctx.strokeStyle = "#38533e";
      ctx.strokeText("Layla", x, y - 51);
      ctx.fillStyle = "#fff3cd";
      ctx.fillText("Layla", x, y - 51);
    }
    function drawBiomeGround() {
      const palette = {
        meadow: ["#8fb768", "#a9c97d", "#c0cf8b"],
        snow: ["#9ebec5", "#d1e0df", "#edf0e3"],
        sand: ["#d0a95f", "#e1c47b", "#f0d794"],
        mountain: ["#718982", "#91a49a", "#acb6a2"],
      };
      Object.entries(biomeZones).forEach(([biome, zone], zoneIndex) => {
        const colors = palette[biome],
          ground = ctx.createLinearGradient(0, zone.y0, 0, zone.y1);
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
          ctx.fillStyle = colors[i % 2 ? 1 : 0] + "55";
          ctx.fill();
        }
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
      if (!node || state.collected.has(node.id)) {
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
          state.discoveredFlowers.add(name);
          tell("Picked a " + name + "! 🌸");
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
          object.x > sx - 80 &&
          object.x < sx + visibleWidth + 80 &&
          object.y > sy - 80 &&
          object.y < sy + visibleHeight + 80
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
        else drawFlower(n);
      });
      drawGatheringBar(t);
      if (state.riding && state.horseOwned) drawHorse();
      drawPlayer(state.riding && state.horseOwned, t);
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
            n.x > sx - 50 &&
            n.x < sx + visibleWidth + 50 &&
            n.y > sy - 50 &&
            n.y < sy + visibleHeight + 50
          )
            drawFlower(n);
        });
        ctx.restore();
      }
      const near = shops.find(
          (s) => Math.hypot(s.x - state.player.x, s.y - state.player.y) < 170,
        ),
        storyNear = loreObjects.find(
          (object) =>
            Math.hypot(object.x - state.player.x, object.y - state.player.y) <
            155,
        ),
        biome = world.biomeAt(state.player.x, state.player.y);
      document.getElementById("location").textContent = near
        ? "📍 " + near.label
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
            if (!state.collected.has(target.nodeId))
              gathering = { id: target.nodeId, started: performance.now() };
          } else if (target.story) {
            openLore(target.story);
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
        if (!world.isBlocked(nextX, oldY, oldX, oldY)) state.player.x = nextX;
        if (!world.isBlocked(state.player.x, nextY, state.player.x, oldY))
          state.player.y = nextY;
        moving = state.player.x !== oldX || state.player.y !== oldY;
        if (!moving && walkTarget) {
          walkTarget = null;
          tell("That spot is blocked. Tap another place to move there.");
        }
        if (gathering) {
          gathering = null;
          tell("Gathering paused. Stay still and click the item again.");
        }
      }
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
      const story = loreObjects
        .map((object) => ({
          object,
          distance: Math.hypot(object.x - x, object.y - y),
        }))
        .filter((item) => item.distance < 48)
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
        .filter((n) => !state.collected.has(n.id))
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
        celebrate(
          "potion",
          epic ? "Epic potion!" : "Potion mixed!",
          recipe.name,
          epic ? "🟣" : "🧪",
        );
      } else tell("Oh no! The mix fizzled. The flowers were used up. 💨");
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
    function openClothingPreview(name, slot, rarityIndex) {
      const rarity = rarities[rarityIndex],
        modal = document.getElementById("clothing-preview"),
        action = document.getElementById("preview-action");
      document.getElementById("preview-art").innerHTML = clothingArt(
        slot,
        rarityIndex,
      );
      document.getElementById("preview-name").textContent = name;
      const badge = document.getElementById("preview-rarity");
      badge.textContent = rarity;
      badge.className = "rarity " + rarity.toLowerCase();
      action.dataset.name = name;
      action.dataset.slot = slot;
      action.dataset.price = prices[rarity];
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
      update();
    }
    function wearClothing(name, slot) {
      state.equipped[slot] = name;
      tell("Outfit changed! 🌟");
      update();
    }
    function renderClothes() {
      let owned = Object.entries(state.clothes);
      return `<h2>🧣 Clothes Shop</h2><p class="sub">Tap a little outfit picture to see it up close before buying.</p><div class="section-title">What Layla is wearing</div><div class="wardrobe">${slots.map((s) => `<div class="slot"><b>${s}</b>${state.equipped[s] || "Nothing yet"}</div>`).join("")}</div><div class="section-title">Clothes to buy</div><div class="cards">${slots
        .map(
          (s) =>
            `<div class="card"><div class="cardhead">${s} ${state.equipped[s] ? "· Wearing " + state.equipped[s] : ""}</div><div class="cloth-options">${clothingNames[
              s
            ]
              .map((name, ri) => {
                const rarity = rarities[ri],
                  isOwned = state.clothes[name];
                return `<div class="cloth-option"><button class="cloth-thumb ${rarity.toLowerCase()}" type="button" data-preview="${name}" data-slot="${s}" data-rarity="${ri}" aria-label="Preview ${name}">${clothingArt(s, ri)}</button><div class="cloth-info"><div class="cloth-name">${name}</div><div class="cloth-meta"><span class="rarity ${rarity.toLowerCase()}">${rarity}</span></div><div class="cloth-actions">${isOwned ? `<button class="action soft" data-equip="${name}" data-slot="${s}">${state.equipped[s] === name ? "Wearing" : "Wear"}</button>` : `<button class="action" data-buy="${name}" data-slot="${s}" data-price="${prices[rarity]}">Buy · 🪙 ${prices[rarity]}</button>`}</div></div></div>`;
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
      return `<h2>🐴 Meadow Stable</h2><p class="sub">Meet a trusty horse to explore the garden together. Riding doubles Layla's walking speed.</p><div class="section-title">Stable</div>${state.horseOwned ? `<div class="card"><div class="cardhead"><span>🌟 Your horse</span><span class="rarity rare">BEST FRIEND</span></div><p>Your horse is ready for an adventure. Ride to travel twice as fast!</p><button class="action" data-toggle-riding>${state.riding ? "Get off and walk" : "🐎 Saddle up and ride"}</button></div>` : `<div class="card"><div class="cardhead"><span>🐴 Meadow horse</span><span class="rarity epic">SPECIAL</span></div><p>A gentle horse who will carry Layla around the garden at double speed.</p><p><strong>600 coins</strong> · More than three Epic clothes items!</p>${atStable() ? "" : `<p>Visit the Horse Stable on the map to buy your horse.</p>`}<button class="action" data-buy-horse ${!atStable() || state.coins < 600 ? "disabled" : ""}>Buy horse · 🪙 600</button></div>`}<div class="section-title">Your coins</div><div class="empty">You have 🪙 ${state.coins}. ${state.coins < 600 && !state.horseOwned ? "Sell potions at the market to save up for a horse." : ""}</div>`;
    }
    function update() {
      updateHeader();
      panel.innerHTML =
        state.tab === "alchemy"
          ? renderAlchemy()
          : state.tab === "market"
            ? renderMarket()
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
        state.tab = b.dataset.tab;
        document
          .querySelectorAll(".tab")
          .forEach((x) => x.classList.toggle("active", x === b));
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
    window.addEventListener("keydown", (e) => {
      if (e.key === "Escape") {
        if (!document.getElementById("bag-modal").hidden) closeBag();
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
      const preview = e.target.closest("[data-preview]");
      if (preview) {
        openClothingPreview(
          preview.dataset.preview,
          preview.dataset.slot,
          Number(preview.dataset.rarity),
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
