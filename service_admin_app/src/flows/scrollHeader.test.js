import { headerVisibilityIntent } from '../utils/scrollHeader';

describe('headerVisibilityIntent', () => {
  it('keeps a hidden header hidden while scrolling up before the top', () => {
    expect(headerVisibilityIntent(64, -1, true)).toBeNull();
  });

  it('reveals the header when the scroll position reaches the top', () => {
    expect(headerVisibilityIntent(0, -1, true)).toBe(true);
    expect(headerVisibilityIntent(-4, 1, true)).toBe(true);
  });

  it('preserves the default reveal-on-up-scroll behavior', () => {
    expect(headerVisibilityIntent(64, -1)).toBe(true);
    expect(headerVisibilityIntent(64, 1)).toBe(false);
  });
});
