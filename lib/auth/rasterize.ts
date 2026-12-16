/**
 * Paints a piece of the page into a canvas so it can be used as a WebGL texture (the black hole
 * bends a picture of the verified code page). Covers what that page uses: background colours,
 * borders, rounded corners, opacity, text (word by word, so wrapping matches), input values,
 * canvases (the starry sky), <img>, inline <svg>, and CSS mask images (the logo).
 * Gradients, shadows and blurs are skipped: the real page stays on top while the picture takes over.
 */

type Loaded = Map<Element, CanvasImageSource>;

const TRANSPARENT = /^(transparent|rgba\([^)]*,\s*0\))$/;
const isVisibleColor = (c: string) => !!c && !TRANSPARENT.test(c.replace(/\s+/g, " ").trim()) && !/\/\s*0\)$/.test(c);

function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    const img = new Image();
    img.decoding = "async";
    img.onload = () => resolve(img);
    img.onerror = () => resolve(null);
    img.src = src;
  });
}

function maskUrl(cs: CSSStyleDeclaration): string | null {
  const m = (cs.getPropertyValue("mask-image") || cs.getPropertyValue("-webkit-mask-image") || "").match(/url\(["']?([^"')]+)["']?\)/);
  return m ? m[1] : null;
}

/** Load everything that has to be decoded before painting (svg icons, mask images). */
async function preload(root: Element): Promise<Loaded> {
  const loaded: Loaded = new Map();
  const jobs: Promise<void>[] = [];
  root.querySelectorAll("*").forEach((el) => {
    if (el instanceof SVGSVGElement) {
      const color = getComputedStyle(el).color;
      const clone = el.cloneNode(true) as SVGSVGElement;
      const r = el.getBoundingClientRect();
      clone.setAttribute("width", String(r.width));
      clone.setAttribute("height", String(r.height));
      clone.setAttribute("xmlns", "http://www.w3.org/2000/svg");
      const xml = new XMLSerializer().serializeToString(clone).replace(/currentColor/g, color);
      jobs.push(loadImage(`data:image/svg+xml;charset=utf-8,${encodeURIComponent(xml)}`).then((img) => void (img && loaded.set(el, img))));
      return;
    }
    const url = maskUrl(getComputedStyle(el));
    if (url) jobs.push(loadImage(url).then((img) => void (img && loaded.set(el, img))));
  });
  await Promise.all(jobs);
  return loaded;
}

function radiusOf(cs: CSSStyleDeclaration, w: number, h: number) {
  const raw = cs.borderTopLeftRadius;
  const v = parseFloat(raw) || 0;
  return Math.min(raw.endsWith("%") ? (v / 100) * Math.min(w, h) : v, w / 2, h / 2);
}

function roundRect(ctx: CanvasRenderingContext2D, x: number, y: number, w: number, h: number, r: number) {
  ctx.beginPath();
  if (r > 0 && ctx.roundRect) ctx.roundRect(x, y, w, h, r);
  else ctx.rect(x, y, w, h);
}

function setFont(ctx: CanvasRenderingContext2D, cs: CSSStyleDeclaration) {
  ctx.font = `${cs.fontStyle} ${cs.fontWeight} ${cs.fontSize} ${cs.fontFamily}`;
  if ("letterSpacing" in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = cs.letterSpacing === "normal" ? "0px" : cs.letterSpacing;
  ctx.fillStyle = cs.color;
}

function transformText(text: string, cs: CSSStyleDeclaration) {
  if (cs.textTransform === "uppercase") return text.toUpperCase();
  if (cs.textTransform === "lowercase") return text.toLowerCase();
  return text;
}

function paintText(ctx: CanvasRenderingContext2D, node: Text, cs: CSSStyleDeclaration, ox: number, oy: number) {
  const text = node.data;
  if (!text.trim()) return;
  setFont(ctx, cs);
  ctx.textBaseline = "middle";
  ctx.textAlign = "left";
  const range = document.createRange();
  // Word by word, so wrapped lines land where the browser put them.
  const re = /\S+/g;
  let m: RegExpExecArray | null;
  while ((m = re.exec(text))) {
    range.setStart(node, m.index);
    range.setEnd(node, m.index + m[0].length);
    const r = range.getClientRects()[0];
    if (!r || r.width === 0) continue;
    ctx.fillText(transformText(m[0], cs), r.left - ox, r.top - oy + r.height / 2);
  }
}

function paint(ctx: CanvasRenderingContext2D, el: Element, ox: number, oy: number, alpha: number, loaded: Loaded) {
  const cs = getComputedStyle(el);
  if (cs.display === "none" || cs.visibility === "hidden") return;
  const a = alpha * (parseFloat(cs.opacity) || 0);
  if (a < 0.01) return;
  const r = el.getBoundingClientRect();
  const x = r.left - ox;
  const y = r.top - oy;
  const w = r.width;
  const h = r.height;
  ctx.globalAlpha = a;

  const rad = radiusOf(cs, w, h);
  const mask = loaded.get(el);
  if (mask && !(el instanceof SVGSVGElement)) {
    // CSS mask (the logo): the background colour shows through the image's shape, fitted "contain".
    const img = mask as HTMLImageElement;
    const s = Math.min(w / img.naturalWidth, h / img.naturalHeight);
    const dw = img.naturalWidth * s;
    const dh = img.naturalHeight * s;
    const off = document.createElement("canvas");
    const dpr = ctx.getTransform().a || 1;
    off.width = Math.max(1, Math.round(dw * dpr));
    off.height = Math.max(1, Math.round(dh * dpr));
    const o = off.getContext("2d")!;
    o.drawImage(img, 0, 0, off.width, off.height);
    o.globalCompositeOperation = "source-in";
    o.fillStyle = cs.backgroundColor;
    o.fillRect(0, 0, off.width, off.height);
    ctx.drawImage(off, x + (w - dw) / 2, y + (h - dh) / 2, dw, dh);
    return;
  }

  if (isVisibleColor(cs.backgroundColor)) {
    ctx.fillStyle = cs.backgroundColor;
    roundRect(ctx, x, y, w, h, rad);
    ctx.fill();
  }
  const bw = parseFloat(cs.borderTopWidth) || 0;
  if (bw > 0 && cs.borderTopStyle !== "none" && isVisibleColor(cs.borderTopColor)) {
    ctx.strokeStyle = cs.borderTopColor;
    ctx.lineWidth = bw;
    roundRect(ctx, x + bw / 2, y + bw / 2, w - bw, h - bw, Math.max(0, rad - bw / 2));
    ctx.stroke();
  }

  if (el instanceof HTMLCanvasElement) {
    try {
      ctx.drawImage(el, x, y, w, h);
    } catch {
      // tainted or lost context: skip
    }
    return;
  }
  if (el instanceof HTMLImageElement) {
    if (el.complete && el.naturalWidth) ctx.drawImage(el, x, y, w, h);
    return;
  }
  if (el instanceof SVGSVGElement) {
    if (mask) ctx.drawImage(mask, x, y, w, h);
    return;
  }
  if (el instanceof HTMLInputElement) {
    if (!el.value) return;
    setFont(ctx, cs);
    ctx.textBaseline = "middle";
    const center = cs.textAlign === "center";
    ctx.textAlign = center ? "center" : "left";
    const px = center ? x + w / 2 : x + (parseFloat(cs.paddingLeft) || 0) + bw;
    ctx.fillText(el.type === "password" ? "•".repeat(el.value.length) : el.value, px, y + h / 2);
    return;
  }

  // Clip to rounded boxes that hide overflow (cards), then paint children in order.
  const clip = cs.overflow !== "visible" && el !== ctx.canvas;
  if (clip) {
    ctx.save();
    roundRect(ctx, x, y, w, h, rad);
    ctx.clip();
  }
  for (const child of Array.from(el.childNodes)) {
    if (child.nodeType === Node.TEXT_NODE) {
      ctx.globalAlpha = a;
      paintText(ctx, child as Text, cs, ox, oy);
    } else if (child instanceof Element) {
      paint(ctx, child, ox, oy, a, loaded);
    }
  }
  if (clip) ctx.restore();
}

/** A canvas (device pixels) holding a picture of `root` as it is on screen right now. */
export async function rasterize(root: HTMLElement, dpr = window.devicePixelRatio || 1): Promise<HTMLCanvasElement> {
  try {
    await document.fonts?.ready;
  } catch {
    // fonts API unavailable: system fallbacks are fine
  }
  const loaded = await preload(root);
  const box = root.getBoundingClientRect();
  const canvas = document.createElement("canvas");
  canvas.width = Math.max(1, Math.round(box.width * dpr));
  canvas.height = Math.max(1, Math.round(box.height * dpr));
  const ctx = canvas.getContext("2d")!;
  ctx.scale(dpr, dpr);
  const bg = getComputedStyle(root).backgroundColor;
  ctx.fillStyle = isVisibleColor(bg) ? bg : "#000";
  ctx.fillRect(0, 0, box.width, box.height);
  for (const child of Array.from(root.children)) paint(ctx, child, box.left, box.top, 1, loaded);
  ctx.globalAlpha = 1;
  return canvas;
}
