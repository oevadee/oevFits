import type { Category } from '@/wardrobe/types';

/**
 * A line drawing of one garment. Only the left half is drawn (x from 0 to width / 2); the right half
 * is its mirror image, which keeps every guide symmetric.
 *
 * The drawing touches all sides of its width x height box, like a trimmed cutout does, and has the
 * proportions of a real garment. So `placeInFrame` puts both in the same place.
 * Paths use absolute M, L, C and Z only, which is what the tests can measure.
 */
export type Outline = {
  width: number;
  height: number;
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

const coat: Outline = {
  width: 152,
  height: 220,
  shape:
    'M 76 4 C 68 4 62 3 57 0 L 51 7 C 42 10 34 11 27 15 C 17 21 13 33 11 50 C 6 84 2 116 0 146 L 19 150 C 24 120 30 92 35 70 C 36 110 33 164 28 214 C 42 218 58 220 76 220',
  detail:
    'M 57 0 C 60 24 67 48 76 66 M 51 7 L 43 34 L 53 38 L 49 45 C 56 56 66 64 76 66 M 76 66 L 76 220 M 68 84 L 71 84 M 68 108 L 71 108 M 68 132 L 71 132 M 40 134 L 59 138 M 1 133 L 21 137',
};

const trousers: Outline = {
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

const skirt: Outline = {
  width: 190,
  height: 176,
  shape: 'M 95 0 L 52 0 C 50 10 47 20 43 32 C 32 72 14 122 0 162 C 28 171 60 176 95 176',
  detail: 'M 49 14 L 95 14 M 66 34 C 60 76 48 122 36 160 M 84 34 C 82 78 78 126 73 167',
};

const dress: Outline = {
  width: 140,
  height: 220,
  shape:
    'M 70 30 C 57 30 50 18 48 0 L 37 0 C 39 20 36 36 27 46 C 31 62 36 76 36 92 C 30 130 12 172 0 206 C 20 215 44 220 70 220',
  detail: 'M 36 92 C 47 96 58 97 70 97 M 52 108 C 46 140 36 174 26 206 M 64 110 C 62 144 58 178 54 211',
};

const shoes: Outline = {
  width: 160,
  height: 200,
  shape:
    'M 42 0 C 60 0 71 18 72 46 C 72 72 65 90 65 118 C 65 136 67 150 66 166 C 65 188 54 200 38 200 C 21 200 10 188 8 166 C 6 146 7 128 5 108 C 3 88 0 76 0 54 C 0 22 18 0 42 0 Z',
  detail:
    'M 37 106 C 51 106 56 118 56 140 C 57 168 52 186 38 186 C 24 186 18 168 17 140 C 17 118 22 106 37 106 Z M 8 46 C 20 32 52 30 66 42 M 18 120 C 16 98 16 76 22 58 C 30 52 46 52 53 57 C 59 76 58 98 55 120 M 22 64 L 54 72 M 54 64 L 22 72 M 20 79 L 56 87 M 56 79 L 20 87 M 20 94 L 56 102 M 56 94 L 20 102',
};

const hat: Outline = {
  width: 168,
  height: 190,
  shape:
    'M 84 0 C 40 0 12 32 12 80 C 12 94 13 106 16 116 C 2 134 -1 152 1 164 C 3 174 12 178 22 181 C 40 187 60 190 84 190',
  detail:
    'M 16 116 C 34 130 58 136 84 136 M 84 58 L 84 0 M 76 66 C 54 72 36 92 30 124 M 77 61 C 58 48 42 34 32 22 M 84 58 C 79 58 76 61 76 66 C 76 71 79 74 84 74 M 84 74 L 84 136 M 12 160 C 34 172 58 176 84 176',
};

const bag: Outline = {
  width: 164,
  height: 200,
  shape:
    'M 82 72 L 14 72 C 12 110 5 150 0 186 C 0 195 4 200 13 200 L 82 200 M 42 72 C 42 24 56 0 82 0 M 53 72 C 53 34 62 12 82 12',
  detail: 'M 13 86 L 82 86 M 42 72 L 42 104 L 53 104 L 53 72',
};

const other: Outline = {
  width: 164,
  height: 199,
  shape: 'M 82 0 L 24 0 C 10 0 0 10 0 24 L 0 175 C 0 189 10 199 24 199 L 82 199',
  detail: '',
};

export const OUTLINES: Record<Category, Outline> = {
  tshirt, shirt, sweater, hoodie, jacket, coat, trousers, shorts, skirt, dress, shoes, hat, bag, other,
};
