// DRIFTLINE — sprites.js
// Loads the painted sprites (AI-painted on magenta #FF00FF, chroma-keyed to PNG with
// alpha) and the nebula chart painting. whenSpritesReady waits for every sprite
// before the boot screenshot is taken, so no frame is ever half empty. If a sprite
// fails to load, the vector fallback in fallbackSprite keeps the game playable.
export const SPRITE_FILES = {
  kestrel: 'assets/kestrel.png',
  cradle: 'assets/cradle.png',
  relic: 'assets/relic.png',
  wreck: 'assets/wreck.png',
  cache: 'assets/cache.png',
  terran: 'assets/terran.png',
  ember: 'assets/ember.png',
  ice: 'assets/ice.png',
  garden: 'assets/garden.png',
  // One UNIQUE painted face per named site (48 worlds, 48 faces — banding,
  // rings, moons and palettes differ inside each type family; the R3 scale
  // package's new faces are palette variants of the family's own painted
  // portraits, so the shading and the one sun stay exactly as painted).
  // If a variant file ever fails to load, loadSprites aliases it to the
  // type portrait above, so a site is never faceless.
  'terran-v1': 'assets/terran-v1.png', 'terran-v2': 'assets/terran-v2.png',
  'terran-v3': 'assets/terran-v3.png', 'terran-v4': 'assets/terran-v4.png',
  'terran-v5': 'assets/terran-v5.png', 'terran-v6': 'assets/terran-v6.png', 'terran-v7': 'assets/terran-v7.png',
  'ember-v1': 'assets/ember-v1.png', 'ember-v2': 'assets/ember-v2.png', 'ember-v3': 'assets/ember-v3.png',
  'ember-v4': 'assets/ember-v4.png', 'ember-v5': 'assets/ember-v5.png',
  'ember-v6': 'assets/ember-v6.png', 'ember-v7': 'assets/ember-v7.png',
  'ice-v1': 'assets/ice-v1.png', 'ice-v2': 'assets/ice-v2.png', 'ice-v3': 'assets/ice-v3.png',
  'ice-v4': 'assets/ice-v4.png', 'ice-v5': 'assets/ice-v5.png', 'ice-v6': 'assets/ice-v6.png', 'ice-v7': 'assets/ice-v7.png',
  'garden-v1': 'assets/garden-v1.png', 'garden-v2': 'assets/garden-v2.png', 'garden-v3': 'assets/garden-v3.png',
  'garden-v4': 'assets/garden-v4.png', 'garden-v5': 'assets/garden-v5.png', 'garden-v6': 'assets/garden-v6.png',
  'relic-v1': 'assets/relic-v1.png', 'relic-v2': 'assets/relic-v2.png', 'relic-v3': 'assets/relic-v3.png',
  'relic-v4': 'assets/relic-v4.png', 'relic-v5': 'assets/relic-v5.png', 'relic-v6': 'assets/relic-v6.png',
  'wreck-v1': 'assets/wreck-v1.png', 'wreck-v2': 'assets/wreck-v2.png', 'wreck-v3': 'assets/wreck-v3.png',
  'wreck-v4': 'assets/wreck-v4.png', 'wreck-v5': 'assets/wreck-v5.png',
  'wreck-v6': 'assets/wreck-v6.png', 'wreck-v7': 'assets/wreck-v7.png',
  'cache-v1': 'assets/cache-v1.png', 'cache-v2': 'assets/cache-v2.png',
  'cache-v3': 'assets/cache-v3.png', 'cache-v4': 'assets/cache-v4.png',
  'cache-v5': 'assets/cache-v5.png', 'cache-v6': 'assets/cache-v6.png', 'cache-v7': 'assets/cache-v7.png',
  nebula: 'assets/nebula.jpg',
  veiled1: 'assets/veiled1.png',
  veiled2: 'assets/veiled2.png',
  veiled3: 'assets/veiled3.png',
  veiled4: 'assets/veiled4.png',
  rover: 'assets/rover.png',
  land: 'assets/land.jpg',
  // One painted surface per world type (v-next fix: every landing looks like
  // its own planet). 'land' above stays as the fallback if one fails to load.
  'land-terran': 'assets/land-terran.jpg',
  'land-ember': 'assets/land-ember.jpg',
  'land-ice': 'assets/land-ice.jpg',
  'land-garden': 'assets/land-garden.jpg',
  'land-relic': 'assets/land-relic.jpg',
  'land-wreck': 'assets/land-wreck.jpg',
  'land-cache': 'assets/land-cache.jpg',
  'land-cradle': 'assets/land-cradle.jpg',
  // The painted ground itself (v4.2): one ember cross-section in the
  // backdrops' own hand — sunlit crust, basalt strata, ember cracks —
  // hue-turned per world family below, as the backdrops are.
  'ground-ember': 'assets/ground-ember.jpg',
};

const images = {};
let readyPromise = null;

export function loadSprites() {
  if (readyPromise) return readyPromise;
  const jobs = Object.entries(SPRITE_FILES).map(([key, file]) => new Promise((resolve) => {
    const img = new Image();
    img.onload = () => { images[key] = img; resolve(true); };
    img.onerror = () => { images[key] = null; resolve(false); };
    img.src = file;
  }));
  readyPromise = Promise.all(jobs).then((results) => {
    // Variant faces fall back to their type portrait if a file is missing.
    for (const key of Object.keys(SPRITE_FILES)) {
      if (!images[key] && key.includes('-v')) images[key] = images[key.split('-v')[0]] || null;
    }
    // The sector tripled to 144 worlds (the R3 sprint): each family's roll
    // runs to twenty-odd named sites, but only seven faces per family were
    // ever painted as files. The rest are minted here, at load, from the
    // family's own painted portraits — photometric variants (hue turn, a
    // breath of brightness), the same method the R3 package used to make
    // v1–v7 from the first portraits, so every named world flies a face of
    // its own family and no two sites share one exactly. Deterministic in
    // the variant number: a world's face is the same on every load.
    for (const type of ['terran', 'ember', 'ice', 'garden', 'relic', 'wreck', 'cache']) {
      for (let n = 8; n <= 21; n += 1) {
        const key = `${type}-v${n}`;
        if (images[key]) continue;
        const base = images[`${type}-v${((n - 1) % 7) + 1}`] || images[type];
        if (!base) continue;
        try {
          const cv = document.createElement('canvas');
          cv.width = 256; cv.height = 256;
          const cx = cv.getContext('2d');
          const deg = ((n * 47) % 72) - 36;
          cx.filter = `hue-rotate(${deg}deg) saturate(${n % 3 === 0 ? 1.12 : 0.94}) brightness(${n % 4 === 0 ? 1.07 : 1})`;
          const sc = Math.min(256 / base.width, 256 / base.height);
          const dw = base.width * sc; const dh = base.height * sc;
          cx.drawImage(base, (256 - dw) / 2, (256 - dh) / 2, dw, dh);
          images[key] = cv;
        } catch { images[key] = base; }
      }
    }
    const loaded = results.filter(Boolean).length;
    return { loaded, total: jobs.length, missing: Object.keys(SPRITE_FILES).filter((k, i) => !results[i]) };
  });
  return readyPromise;
}

// The painted surface a landing flies, under one of its four lightings
// (SURFACE.variants): variant 0 is the painting itself; the others are
// hue-turned copies minted on first landing and cached — a site always
// lands under the same lighting, and only lightings actually flown are
// ever built. Returns an image or canvas, or null before sprites load.
const backdropCache = {};
// Kept inside each painting's own colour family: a full turn would push
// the ember painting's oranges into green, and a surface must still read
// as its planet — the lightings differ in warmth and hour, not in world.
const BACKDROP_TURNS = [0, -14, 12, 26];
export function surfaceBackdrop(type, variant) {
  const base = images[`land-${type}`] || images.land || null;
  if (!base) return null;
  const v = ((variant % BACKDROP_TURNS.length) + BACKDROP_TURNS.length) % BACKDROP_TURNS.length;
  if (v === 0) return base;
  const key = `land-${type}-v${v}`;
  if (backdropCache[key]) return backdropCache[key];
  try {
    const cv = document.createElement('canvas');
    cv.width = base.width; cv.height = base.height;
    const cx = cv.getContext('2d');
    cx.filter = `hue-rotate(${BACKDROP_TURNS[v]}deg) saturate(${v === 2 ? 0.92 : 1.08})`;
    cx.drawImage(base, 0, 0);
    backdropCache[key] = cv;
    return cv;
  } catch { return base; }
}

/** The painted ground strip for a world family, under one of its lightings:
 * the ember painting hue-turned inside each family's own range (an ice
 * world's ground cools to blue basalt, a garden's to mossed umber), plus
 * the variant turn its backdrop takes, so ground and sky stay one planet.
 * Minted on first drive and cached, like the backdrops. Null pre-load. */
const GROUND_TURNS = { ember: 0, relic: 16, cradle: 24, wreck: -10, terran: 152, garden: 92, ice: 182, cache: 192 };
const groundCache = {};
export function groundStrip(type, variant) {
  const base = images['ground-ember'] || null;
  if (!base) return null;
  const v = ((variant % BACKDROP_TURNS.length) + BACKDROP_TURNS.length) % BACKDROP_TURNS.length;
  const deg = (GROUND_TURNS[type] || 0) + BACKDROP_TURNS[v];
  if (!deg) return base;
  const key = `ground-${type}-v${v}`;
  if (groundCache[key]) return groundCache[key];
  try {
    const cv = document.createElement('canvas');
    cv.width = base.width; cv.height = base.height;
    const cx = cv.getContext('2d');
    cx.filter = `hue-rotate(${deg}deg) saturate(${type === 'cache' ? 0.55 : type === 'ice' ? 0.82 : 1})`;
    cx.drawImage(base, 0, 0);
    groundCache[key] = cv;
    return cv;
  } catch { return base; }
}

/** The sprite key a site flies everywhere (chart, panels, cards). */
export function siteSpriteKey(site) { return site.spriteKey || site.type; }

export function sprite(key) { return images[key] || null; }
export function hasSprite(key) { return !!images[key]; }

/** Vector fallback: a simple painted-look disc/ship drawn when a sprite is missing. */
export function drawFallbackSprite(ctx, key, x, y, size) {
  const r = size / 2;
  ctx.save();
  ctx.translate(x, y);
  if (key === 'kestrel') {
    ctx.fillStyle = '#F97A1E';
    ctx.beginPath();
    ctx.moveTo(r, 0); ctx.lineTo(-r * 0.7, -r * 0.45); ctx.lineTo(-r * 0.4, 0); ctx.lineTo(-r * 0.7, r * 0.45);
    ctx.closePath(); ctx.fill();
    ctx.fillStyle = '#FFF3D6';
    ctx.beginPath(); ctx.arc(r * 0.25, 0, r * 0.18, 0, Math.PI * 2); ctx.fill();
  } else {
    const grad = ctx.createRadialGradient(-r * 0.3, -r * 0.3, r * 0.1, 0, 0, r);
    grad.addColorStop(0, '#D9F2FB');
    grad.addColorStop(0.5, '#2E8FE8');
    grad.addColorStop(1, '#06254E');
    ctx.fillStyle = grad;
    ctx.beginPath(); ctx.arc(0, 0, r, 0, Math.PI * 2); ctx.fill();
    ctx.strokeStyle = 'rgba(245, 198, 29, 0.8)';
    ctx.lineWidth = 2;
    ctx.stroke();
  }
  ctx.restore();
}

/** Draw a sprite (or its fallback) centred at x,y with width w, rotated by angle. */
export function drawSprite(ctx, key, x, y, w, angle = 0) {
  const img = images[key];
  if (!img) { drawFallbackSprite(ctx, key, x, y, w); return; }
  const h = (w * img.height) / img.width;
  ctx.save();
  ctx.translate(x, y);
  if (angle) ctx.rotate(angle);
  ctx.drawImage(img, -w / 2, -h / 2, w, h);
  ctx.restore();
}
