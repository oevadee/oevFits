/**
 * Drawn behind clothes, 300 by 400. Clothes cover the middle, so what there is to see stands at the
 * sides. Everything is of middling brightness and low contrast: black clothes and white shoes must
 * both stand out on it.
 *
 * Pictures and not drawings, as the wardrobe shows dozens at a time. Each is made from the .svg
 * beside it, 1080 px wide.
 */
export const SCENES = {
  room: require('../../assets/backdrops/room.webp') as number,
  park: require('../../assets/backdrops/park.webp') as number,
  city: require('../../assets/backdrops/city.webp') as number,
  snow: require('../../assets/backdrops/snow.webp') as number,
} as const;
