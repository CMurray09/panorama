import { legacyPanorama, panoramaCoverage } from './panorama-settings';

describe('Panorama coverage', () => {
  it('scales automatically with image proportions', () => {
    expect(panoramaCoverage(2)).toEqual({ haov: 120, vaov: 60 });
    expect(panoramaCoverage(3)).toEqual({ haov: 180, vaov: 60 });
    expect(panoramaCoverage(4)).toEqual({ haov: 240, vaov: 60 });
    expect(panoramaCoverage(10).haov).toBeLessThan(360);
    expect(panoramaCoverage(10).vaov).toBeCloseTo(35.9);
  });

  it('derives the other angle from the supplied angle and image proportions', () => {
    expect(panoramaCoverage(4, { haov: 160, vaov: 80 })).toEqual({ haov: 160, vaov: 40 });
    expect(panoramaCoverage(4, { vaov: 30 })).toEqual({ haov: 120, vaov: 30 });
    expect(panoramaCoverage(0.5, { haov: 120 })).toEqual({ haov: 90, vaov: 180 });
    expect(panoramaCoverage(2, { haov: 360 })).toEqual({ haov: 360, vaov: 180 });
  });

  it('uses image proportions for saved links with default coverage', () => {
    const base = 'https://cdn.pannellum.org/viewer.htm#panorama=https%3A%2F%2Fexample.com%2Fimage.jpg';
    const explicitDefaults = legacyPanorama(base + '&haov=360&vaov=180&yaw=10');
    expect(explicitDefaults.source).toBe('https://example.com/image.jpg');
    expect(explicitDefaults.settings?.yaw).toBe(10);
    expect(panoramaCoverage(3, explicitDefaults.settings).haov).toBe(180);
    expect(panoramaCoverage(3, legacyPanorama(base).settings).haov).toBe(180);
    expect(panoramaCoverage(3, legacyPanorama(base + '&haov=150').settings).haov).toBe(150);
    expect(panoramaCoverage(3, legacyPanorama(base + '&haov=360&vaov=70').settings).haov).toBe(210);
  });
});
