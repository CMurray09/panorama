export interface PanoramaSettings {
  haov?: number;
  vaov?: number;
  vOffset?: number;
  yaw?: number;
  pitch?: number;
  hfov?: number;
}

export function panoramaCoverage(imageRatio: number, settings?: PanoramaSettings): { haov: number; vaov: number } {
  const horizontal = settings?.haov;
  const vertical = settings?.vaov;
  const hasHorizontal = horizontal !== undefined && Number.isFinite(horizontal) && horizontal > 0;
  const hasVertical = vertical !== undefined && Number.isFinite(vertical) && vertical > 0;
  const target = hasHorizontal ? horizontal : (hasVertical ? vertical : 60) * imageRatio;
  // Only an explicitly configured full-width image can wrap at the seam.
  const maxHorizontal = hasHorizontal && horizontal >= 360 ? 360 : 359;
  const haov = Math.min(target, maxHorizontal, 180 * imageRatio);
  return { haov, vaov: haov / imageRatio };
}

export function legacyPanorama(link?: string): { source?: string; settings?: PanoramaSettings } {
  if (!link) return {};

  try {
    const url = new URL(link);
    const params = new URLSearchParams(url.hash.slice(1));
    const number = (key: string) => {
      const value = params.get(key);
      return value && Number.isFinite(Number(value)) ? Number(value) : undefined;
    };
    const source = params.get('panorama') || undefined;
    const haov = number('haov');
    const vaov = number('vaov');
    // The old embeds could carry Pannellum's default angles for a cropped image.
    const settings: PanoramaSettings = {};
    if (haov !== undefined && haov !== 360) settings.haov = haov;
    if (vaov !== undefined && vaov !== 180) settings.vaov = vaov;
    for (const key of ['vOffset', 'yaw', 'pitch', 'hfov'] as const) {
      const value = number(key);
      if (value !== undefined) settings[key] = value;
    }
    return {
      source: source && /^https?:\/\//i.test(source) ? source : undefined,
      settings
    };
  } catch {
    return {};
  }
}

export function panoramaSource(url?: string | string[]): string {
  return (Array.isArray(url) ? url[0] : url) || '';
}
