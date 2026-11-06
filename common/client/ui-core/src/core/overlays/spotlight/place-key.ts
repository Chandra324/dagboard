import type { BrickPlace } from '../../../functions/utils/brick-signature.ts';

/** A place as one key, which its bricks share, and which orders the places. */
export const placeKey = (place: BrickPlace | undefined) =>
  place === undefined ? '' : place.path.join('/');
