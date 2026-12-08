import { createColors, toneInk } from './tokens';

function contrastRatio(foreground, background) {
  const luminance = (hex) => {
    const channels = [1, 3, 5].map((index) => parseInt(hex.slice(index, index + 2), 16) / 255);
    const linear = channels.map((channel) => (
      channel <= 0.04045 ? channel / 12.92 : ((channel + 0.055) / 1.055) ** 2.4
    ));
    return linear[0] * 0.2126 + linear[1] * 0.7152 + linear[2] * 0.0722;
  };
  const values = [luminance(foreground), luminance(background)].sort((a, b) => b - a);
  return (values[0] + 0.05) / (values[1] + 0.05);
}

describe('theme color palettes', () => {
  it('keeps readable text and primary button contrast in both schemes', () => {
    for (const scheme of ['light', 'dark']) {
      const colors = createColors(scheme);
      expect(contrastRatio(colors.text, colors.background)).toBeGreaterThan(7);
      expect(contrastRatio(colors.textOnPrimary, colors.primary)).toBeGreaterThan(4.5);
    }
  });

  it('preserves distinct status colors in dark mode', () => {
    const colors = createColors('dark');
    expect(toneInk(colors, 'success').fg).not.toBe(colors.primary);
    expect(toneInk(colors, 'info').fg).toBe(colors.info);
    expect(colors.warning).not.toBe(colors.danger);
  });
});
