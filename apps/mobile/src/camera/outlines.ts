import type { Category } from '@oevfits/core/wardrobe/types';

/**
 * A line drawing of one garment. Only the left half is drawn (x from 0 to width / 2); the right half
 * is its mirror image, which keeps the guide symmetric. `shift` and `whole` are the exceptions.
 *
 * The drawing touches all sides of its width x height box, like a trimmed cutout does, and has the
 * proportions of a real garment. So `placeInFrame` puts both in the same place.
 * Paths use absolute M, L, C and Z only, which is what the tests can measure.
 */
export type Outline = {
  width: number;
  height: number;
  /** Draws the second of a pair this far to the right instead of mirroring it. */
  shift?: number;
  /** The drawing is complete as it is, because the garment is seen at an angle. */
  whole?: boolean;
  /** The silhouette. */
  shape: string;
  /** Seams and edges that make it recognisable, drawn thinner. */
  detail: string;
};

const SLEEVES_DOWN = 'C 20 19 15 34 12 54 C 7 92 2 136 0 176 L 22 181 C 28 144 35 106 42 74';

const tshirt: Outline = {
  width: 200,
  height: 180,
  shape:
    'M 100 20 C 86 20 77 12 74 0 C 64 4 54 7 46 11 C 35 16 28 23 22 34 L 0 76 L 34 92 L 49 66 C 51 100 50 140 49 176 C 65 179 82 180 100 180',
  detail:
    'M 100 27 C 82 27 71 17 67 3 M 74 0 C 82 5 91 6 100 6 M 4 69 L 38 85 M 49 169 C 65 172 82 173 100 173',
};

const shirt: Outline = {
  width: 180,
  height: 199,
  shape:
    `M 90 4 C 82 4 74 3 68 0 L 60 8 C 48 11 38 12 31 16 ${SLEEVES_DOWN} C 44 112 43 146 42 178 C 50 182 58 198 90 199`,
  detail:
    'M 68 0 L 60 8 L 72 34 L 90 18 C 80 14 73 8 68 0 M 84 24 L 84 199 M 86 48 L 90 48 M 86 76 L 90 76 M 86 104 L 90 104 M 86 132 L 90 132 M 86 160 L 90 160 M 2 160 L 25 165',
};

const sweater: Outline = {
  width: 180,
  height: 199,
  shape:
    `M 90 16 C 78 16 70 10 66 0 C 54 6 41 9 31 15 ${SLEEVES_DOWN} C 44 112 43 156 43 197 C 58 199 74 199 90 199`,
  detail:
    'M 90 25 C 74 25 63 17 58 4 M 66 0 C 74 4 82 5 90 5 M 2 160 L 25 165 M 7 161 L 5 177 M 13 162 L 11 178 M 19 163 L 17 179 M 43 181 C 58 183 74 183 90 183 M 52 182 L 52 198 M 62 183 L 62 198 M 72 183 L 72 199 M 82 183 L 82 199',
};

const hoodie: Outline = {
  width: 180,
  height: 199,
  shape:
    'M 90 0 C 69 0 56 15 56 40 C 56 45 57 49 58 52 C 48 55 39 57 32 62 C 20 71 15 84 12 100 C 7 126 2 154 0 180 L 22 185 C 28 160 35 134 42 112 C 44 140 43 170 43 197 C 58 199 74 199 90 199',
  detail:
    'M 90 11 C 75 11 67 22 67 39 C 67 53 77 63 90 70 M 58 52 C 65 62 77 68 90 70 M 81 64 L 80 96 M 90 132 L 68 132 L 56 158 L 56 176 L 90 176 M 2 166 L 25 171 M 43 185 C 58 187 74 187 90 187',
};

const jacket: Outline = {
  width: 180,
  height: 199,
  shape:
    `M 90 3 C 80 3 72 2 66 0 L 60 8 C 48 11 38 12 31 16 ${SLEEVES_DOWN} C 44 112 43 156 43 197 C 58 199 74 199 90 199`,
  detail:
    'M 60 8 C 68 18 78 22 90 22 M 90 3 L 90 199 M 72 122 L 60 150 M 2 162 L 25 167 M 43 182 C 58 184 74 184 90 184',
};

const pants: Outline = {
  width: 108,
  height: 220,
  shape:
    'M 54 0 L 15 0 C 14 12 11 24 9 38 C 4 84 1 152 0 218 L 38 220 C 43 172 49 124 54 84',
  detail:
    'M 14 13 L 54 13 M 54 0 L 54 84 M 54 62 C 49 60 46 54 46 46 L 46 13 M 29 13 C 27 26 20 34 9 38 M 1 208 L 39 210',
};

const shorts: Outline = {
  width: 190,
  height: 168,
  shape: 'M 95 0 L 30 0 C 28 18 22 40 17 62 C 10 94 4 126 0 156 L 82 168 C 86 138 91 110 95 86',
  detail:
    'M 28 15 L 95 15 M 95 15 L 95 86 M 52 15 C 49 36 37 50 18 56 M 2 144 L 84 156 M 91 15 C 85 24 80 34 82 48',
};

const socks: Outline = {
  width: 170,
  height: 163,
  shift: 90,
  shape:
    'M 2 0 L 42 0 C 42 30 41 60 41 84 C 42 98 50 107 60 114 C 73 122 80 131 80 144 C 80 157 71 164 58 162.5 C 42 160 28 154 16 144 C 4 134 0 122 0 106 C 2 70 2 34 2 0 Z',
  detail:
    'M 2 22 L 42 22 M 12 1 L 12 21 M 22 1 L 22 21 M 32 1 L 32 21 M 1 102 C 18 104 27 122 20 146 M 65 118 C 54 128 50 146 56 162',
};

/** Seen from the front at an angle, as in a shop: toes to the lower right, the far shoe behind. */
const shoes: Outline = {
  width: 200,
  height: 177.5,
  whole: true,
  shape:
    'M 0 27.5 C 1.1 16.1 11.4 11.5 25.2 12.1 C 37.7 13.2 44.6 24.1 53.8 30.9 C 60.6 35.5 70.9 33.2 78.9 34.4 C 88.1 36.7 92.6 42.4 98.4 48.1 C 113.2 64.1 135 83.6 155 99.6 C 164.7 106.4 175 113.3 181.9 124.7 C 189.9 133.9 191 143 186.4 153.3 C 179.6 168.2 162.4 176.2 140.7 177.4 C 115.5 178.5 92.6 169.3 72.1 155.6 C 60.6 146.5 53.8 132.7 44.6 122.5 C 35.5 113.3 18.3 107.6 9.2 98.4 C 5.7 80.1 0 51.5 0 27.5 Z M 47.5 26.4 C 44.6 12.6 51.5 -1.1 65.2 0.1 C 75.5 2.4 77.8 16.1 88.1 19.5 C 97.2 20.7 104.1 14.9 113.2 18.4 C 121.2 21.8 124.7 30.9 131.5 39 C 144.1 51.5 163.6 61.8 184.2 72.1 C 196.7 79 202.5 88.1 199 98.4 C 195.6 108.7 186.4 113.3 176.7 116.7',
  detail:
    'M 53.8 30.9 C 44.6 37.8 42.3 43.5 44.6 49.2 C 35.5 47 26.3 56.1 17.2 52.7 C 9.2 48.1 4.6 36.7 6.3 24.1 M 4.6 63 C 13.7 80.1 32 98.4 50.3 115.6 C 60.6 132.7 67.5 141.9 78.9 147.6 C 100.7 161.3 123.5 168.2 146.4 167.1 C 169.3 165.9 181.9 156.8 189.3 141.9 M 68.6 141.9 C 94.9 137.3 117.8 149.9 146.4 151 C 164.7 151 163.6 125.9 170.4 112.2 M 44.6 49.2 C 60.6 56.1 67.5 67.6 76.6 81.3 C 89.2 99.6 102.9 114.4 121.2 125.9 M 64.1 63 L 97.2 53.8 M 76.6 79 L 109.8 67.6 M 90.4 95 L 123.5 81.3 M 105.2 109.9 L 137.3 93.9 M 120.1 123.6 L 151 105.3 M 52.6 9.2 C 51.5 21.8 61.8 32.1 74.3 32.1 M 143 89.3 C 167 96.1 189.9 92.7 199.5 85.9 M 116.7 51.5 L 135 43.5 M 128.1 60.7 L 147.5 51.5 M 140.7 69.8 L 161.3 59.5',
};

/** A 5-panel cap: one wide front panel, so no seam runs down the middle to the brim. */
const hat: Outline = {
  width: 168,
  height: 184,
  shape:
    'M 84 0 C 42 0 14 30 14 76 C 14 92 16 106 20 118 C 8 130 0 146 0 160 C 0 170 6 174 16 176 C 38 181 62 184 84 184',
  detail:
    'M 20 118 C 38 130 60 135 84 135 M 84 55 L 84 0 M 77 61 C 56 70 42 94 38 127 M 78 59 C 58 48 40 40 23 36 M 84 55 C 79 55 76 58 76 63 C 76 68 79 71 84 71 M 11 162 C 34 170 58 173 84 173',
};

const beanie: Outline = {
  width: 170,
  height: 168,
  shape:
    'M 85 0 C 42 0 14 34 12 112 C 4 112 0 115 0 122 L 2 160 C 2 166 5 168 12 168 L 85 168',
  detail:
    'M 12 112 L 85 112 M 34 112 C 35 70 46 32 70 12 M 60 112 C 60 72 66 36 78 14 M 85 112 L 85 16 M 20 113 L 21 167 M 42 113 L 42 167 M 64 113 L 64 167 M 85 113 L 85 167',
};

const cardigan: Outline = {
  ...sweater,
  detail:
    'M 66 0 L 90 64 L 90 199 M 85 84 L 89 84 M 85 112 L 89 112 M 85 140 L 89 140 M 85 168 L 89 168 M 2 160 L 25 165 M 43 183 C 58 185 74 185 90 185',
};

/** Like a jacket, reaching to the knees. */
const coat: Outline = {
  width: 180,
  height: 260,
  shape:
    `M 90 3 C 80 3 72 2 66 0 L 60 8 C 48 11 38 12 31 16 ${SLEEVES_DOWN} C 44 130 40 200 36 258 C 54 260 72 260 90 260`,
  detail:
    'M 60 8 C 68 18 78 22 90 22 M 90 3 L 90 260 M 80 50 L 84 50 M 80 90 L 84 90 M 80 130 L 84 130 M 2 162 L 25 167 M 38 246 C 56 248 72 248 90 248',
};

/** Fitted at the waist, wider at the hem. */
const dress: Outline = {
  width: 180,
  height: 250,
  shape:
    'M 90 14 C 78 14 70 8 66 0 L 56 0 C 52 12 44 18 36 22 C 40 50 46 70 50 96 C 36 150 18 200 0 246 C 30 249 60 250 90 250',
  detail: 'M 66 0 C 74 5 82 6 90 6 M 50 96 C 62 99 76 100 90 100 M 4 238 C 32 241 60 242 90 242',
};

const skirt: Outline = {
  width: 180,
  height: 150,
  shape: 'M 90 0 L 40 0 C 38 30 20 90 0 146 C 30 149 60 150 90 150',
  detail: 'M 40 12 L 90 12 M 6 136 C 34 139 62 140 90 140',
};

const tights: Outline = {
  width: 100,
  height: 230,
  shape: 'M 50 0 L 10 0 C 10 40 14 90 16 140 C 17 180 10 205 0 222 C 6 228 18 230 30 230 C 34 200 36 160 40 120 C 43 100 47 80 50 70',
  detail: 'M 10 12 L 50 12 M 50 12 L 50 70',
};

const handbag: Outline = {
  width: 180,
  height: 170,
  shape: 'M 90 0 C 70 0 56 14 54 40 L 30 40 C 20 40 16 46 14 56 L 0 160 C 0 166 4 170 12 170 L 90 170',
  detail: 'M 90 12 C 74 12 66 24 65 40 M 14 70 L 90 70',
};

export const OUTLINES: Record<Category, Outline> = {
  tshirt, top: tshirt, shirt, sweater, hoodie, cardigan, jacket, coat, dress, pants, shorts, skirt, socks, tights,
  // Every pair stands the same way for the photo, so one drawing fits them all.
  shoes, heels: shoes, flats: shoes, boots: shoes, hat, beanie, handbag,
};
