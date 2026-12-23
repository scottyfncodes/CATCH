// The land is a picture: the ball bounces and people stand at y = 0. So it must
// be exactly flat wherever two players can be, and never dip under them.
import { describe, expect, it } from 'vitest';
import { FLAT, groundHeight, roadX } from '../../src/client/scene/terrain';

describe('the land', () => {
  it('is dead flat everywhere a pair can play: the whole straight of the road, out past a full dive', () => {
    for (let z = -80; z <= 80; z += 0.5) for (let off = -FLAT; off <= FLAT; off += 0.2) expect(groundHeight(roadX(z) + off, z)).toBe(0);
  });
  it('only ever rises, and gently: no step a rolling ball would be seen to jump', () => {
    for (let z = -80; z <= 80; z += 1) for (let x = -40; x <= 40; x += 0.5) {
      const h = groundHeight(x, z);
      expect(h).toBeGreaterThanOrEqual(0);
      expect(Math.abs(groundHeight(x + 0.5, z) - h)).toBeLessThan(0.35);
    }
  });
});
