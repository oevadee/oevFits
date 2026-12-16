import type { Category } from '@/wardrobe/types';

/**
 * A line drawing of one garment. Only the left half is drawn (x from 0 to width / 2); the right half
 * is its mirror image, which keeps every guide symmetric. Or, with `shift`, an exact copy.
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

const shoes: Outline = {
  width: 160,
  height: 200,
  shape:
    'M 42 0 C 60 0 71 18 72 46 C 72 72 65 90 65 118 C 65 136 67 150 66 166 C 65 188 54 200 38 200 C 21 200 10 188 8 166 C 6 146 7 128 5 108 C 3 88 0 76 0 54 C 0 22 18 0 42 0 Z',
  detail:
    'M 37 106 C 51 106 56 118 56 140 C 57 168 52 186 38 186 C 24 186 18 168 17 140 C 17 118 22 106 37 106 Z M 8 46 C 20 32 52 30 66 42 M 18 120 C 16 98 16 76 22 58 C 30 52 46 52 53 57 C 59 76 58 98 55 120 M 22 64 L 54 72 M 54 64 L 22 72 M 20 79 L 56 87 M 56 79 L 20 87 M 20 94 L 56 102 M 56 94 L 20 102',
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

export const OUTLINES: Record<Category, Outline> = {
  tshirt, shirt, sweater, hoodie, jacket, pants, shorts, socks, shoes, hat, beanie,
};
