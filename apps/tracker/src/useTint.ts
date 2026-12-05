import { useEffect } from "react";
import { clampChannel } from "./listening";

const FALLBACK: [string, string] = ["#ff4d6d", "#7a5cff"];

function hsvToHex(h: number, s: number, v: number): string {
  const f = (n: number) => {
    const k = (n + h / 60) % 6;
    return v - v * s * Math.max(0, Math.min(k, 4 - k, 1));
  };
  const hex = (x: number) => clampChannel(x * 255).toString(16).padStart(2, "0");
  return `#${hex(f(5))}${hex(f(3))}${hex(f(1))}`;
}

function rgbToHsv(r: number, g: number, b: number): [number, number, number] {
  r /= 255; g /= 255; b /= 255;
  const max = Math.max(r, g, b);
  const min = Math.min(r, g, b);
  const d = max - min;
  let h = 0;
  if (d) {
    if (max === r) h = ((g - b) / d) % 6;
    else if (max === g) h = (b - r) / d + 2;
    else h = (r - g) / d + 4;
    h *= 60;
    if (h < 0) h += 360;
  }
  return [h, max ? d / max : 0, max];
}

/** Finds the most characteristic vivid colour of a cover and a companion shade. */
function paletteFromImage(img: HTMLImageElement): [string, string] | null {
  const size = 28;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) return null;
  ctx.drawImage(img, 0, 0, size, size);
  const { data } = ctx.getImageData(0, 0, size, size); // throws if the image is not CORS-readable
  const buckets = new Array(12).fill(0);
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 200) continue;
    const [h, s, v] = rgbToHsv(data[i], data[i + 1], data[i + 2]);
    if (s < 0.28 || v < 0.28) continue; // greys and near-blacks say nothing about a cover
    buckets[Math.floor(h / 30) % 12] += s * v;
  }
  const top = buckets.indexOf(Math.max(...buckets));
  if (buckets[top] <= 0) return null;
  const hue = top * 30 + 15;
  return [hsvToHex(hue, 0.78, 1), hsvToHex((hue + 48) % 360, 0.7, 0.95)];
}

/**
 * Tints the whole page from a cover image. Falls back to Afterglow's rose and violet when the
 * cover is missing, unreadable, or grey. Colours animate because --tint-a/-b are registered
 * custom properties (see styles.css).
 */
export function useTint(imageUrl: string | null | undefined) {
  useEffect(() => {
    const root = document.documentElement;
    const apply = (pair: [string, string]) => {
      root.style.setProperty("--tint-a", pair[0]);
      root.style.setProperty("--tint-b", pair[1]);
    };
    if (!imageUrl) {
      apply(FALLBACK);
      return;
    }
    let cancelled = false;
    const img = new Image();
    img.crossOrigin = "anonymous";
    img.onload = () => {
      if (cancelled) return;
      try {
        apply(paletteFromImage(img) ?? FALLBACK);
      } catch {
        apply(FALLBACK);
      }
    };
    img.onerror = () => {
      if (!cancelled) apply(FALLBACK);
    };
    img.src = imageUrl;
    return () => {
      cancelled = true;
    };
  }, [imageUrl]);

  useEffect(
    () => () => {
      document.documentElement.style.removeProperty("--tint-a");
      document.documentElement.style.removeProperty("--tint-b");
    },
    [],
  );
}
