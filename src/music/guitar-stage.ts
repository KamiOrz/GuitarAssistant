import type { Instrument, StringPosition } from './fretboard.ts';

export type Point = readonly [x: number, y: number];
type Endpoint = readonly [x: number, treble: number, bass: number];
export type GuitarView = 'whole' | 'neck' | 'strings';

type SceneId = 'steel' | 'nylon' | 'single-coil' | 'humbucker' | 'bass' | 'electric' | 'ukulele';

export interface GuitarScene {
  id: SceneId;
  size: Point;
  nut: Endpoint;
  saddle: Endpoint;
  frets: readonly number[];
  pick: readonly [number, number];
  legacy?: { clip: string; scale: number };
}

const steel: GuitarScene = {
  id: 'steel', size: [1450, 1450 / 3], nut: [336, 219, 262], saddle: [1093, 200, 282],
  frets: [381, 421, 459, 494, 528, 560, 590, 618, 644, 669, 693, 715, 737, 757, 776, 794, 810, 826, 841, 855],
  pick: [873, 1057],
};
const nylon: GuitarScene = {
  id: 'nylon', size: [1150, 1150 / 3], nut: [272, 174, 215], saddle: [893, 156, 227],
  frets: [308, 341, 371, 401, 428, 454, 478, 502, 523, 544, 563, 582, 599, 616, 631, 646, 659, 672, 685],
  pick: [704, 866],
};
const singleCoil: GuitarScene = {
  id: 'single-coil', size: [1150, 1150 / 3], nut: [225, 159, 207], saddle: [980, 152, 215],
  frets: [266, 304, 340, 373, 405, 435, 464, 491, 517, 542, 565, 587, 608, 628, 647, 665, 683, 699, 714, 729, 743, 756],
  pick: [775, 948],
};
const humbucker: GuitarScene = {
  id: 'humbucker', size: [1150, 391], nut: [236, 175, 214], saddle: [918, 155, 235],
  frets: [277, 313, 347, 379, 409, 438, 465, 490, 514, 537, 558, 579, 598, 616, 633, 648, 664, 678, 691, 704, 716, 727],
  pick: [748, 894],
};
const bass: GuitarScene = {
  id: 'bass', size: [1150, 1150 / 3], nut: [232, 175, 210], saddle: [1102, 165, 228],
  frets: [276, 315, 355, 391, 427, 461, 493, 523, 551, 576, 595, 618, 642, 666, 689, 712, 733, 754, 773, 792],
  pick: [831, 1057],
};

// These two front-on photos are framed from their own vertical 300 × 600 reference plane.
function legacyScene(id: SceneId, ratio: number, nut: Endpoint, saddle: Endpoint, frets: number[], pick: [number, number], clip: string): GuitarScene {
  const scale = ratio * 2;
  const rotate = ([x, treble, bassEdge]: Endpoint): Endpoint => [x, (300 - treble) * scale, (300 - bassEdge) * scale];
  return { id, size: [600, 300 * scale], nut: rotate(nut), saddle: rotate(saddle), frets, pick, legacy: { clip, scale } };
}
const electric24 = legacyScene('electric', 813 / 2100, [108, 160, 139], [495, 156, 126],
  [128, 148, 166, 184, 201, 217, 232, 247, 260, 273, 285, 296, 307, 318, 325, 337, 345, 353, 361, 373, 382, 388, 394, 399], [408, 478],
  '175,14 175,33 174,65 180,84 164,98 165,122 167,314 166,360 174,383 187,393 204,394 221,385 230,370 234,346 239,346 244,360 245,372 240,389 231,408 225,427 227,442 232,455 241,476 249,497 256,515 256,528 252,542 247,553 234,562 213,569 184,572 170,576 157,577 152,574 108,574 81,572 57,565 42,554 33,545 25,534 22,521 21,513 22,502 26,488 34,474 44,457 52,443 57,430 59,415 57,401 51,384 47,369 44,352 44,337 47,323 52,315 61,306 70,301 73,302 67,308 66,320 69,339 79,355 97,366 111,363 126,354 134,108 126,97 117,90 114,83 119,77 121,66 127,60 129,52 135,43 139,33 148,23',
);
const ukulele = legacyScene('ukulele', 716 / 2100, [117, 157, 120], [503, 173, 116],
  [140, 160, 179, 198, 215, 231, 246, 260, 274, 287, 299, 310, 321, 331, 341, 350, 359, 367, 374], [391, 478],
  '154,6 174,5 182,9 185,17 184,27 178,40 176,48 182,54 182,63 178,75 173,94 168,115 170,329 193,338 228,346 238,354 245,362 249,371 251,379 250,389 248,399 244,410 239,418 235,427 233,435 234,444 249,451 258,459 262,468 269,475 274,483 279,491 283,499 287,507 289,515 291,524 291,532 290,539 287,549 283,557 276,565 267,573 253,582 236,589 207,593 187,595 142,596 105,594 74,587 52,579 38,571 27,563 20,555 14,546 11,537 10,527 9,521 10,514 12,505 15,497 20,489 25,483 33,475 41,467 50,458 57,450 61,443 61,434 59,427 55,419 50,410 46,402 42,392 40,384 40,377 42,369 47,360 53,353 64,346 83,339 110,332 114,115 106,104 92,99 88,94 93,87 105,84 103,76 98,70 101,65 107,62 116,63 125,51 115,47 113,41 118,37 128,39 135,27 125,24 124,20 130,17 141,20',
);

export const guitarScenes: Record<Instrument, readonly GuitarScene[]> = {
  acoustic: [steel, nylon], electric: [singleCoil, humbucker, electric24], ukulele: [ukulele], bass: [bass],
};

export function stringY(scene: GuitarScene, string: number, count: number, x: number) {
  const [nutX, nutUpper, nutLower] = scene.nut;
  const [bridgeX, bridgeUpper, bridgeLower] = scene.saddle;
  const along = (x - nutX) / (bridgeX - nutX);
  const across = (string - 1) / (count - 1);
  return (nutUpper + across * (nutLower - nutUpper)) * (1 - along)
    + (bridgeUpper + across * (bridgeLower - bridgeUpper)) * along;
}

export function fretBounds(scene: GuitarScene, fret: number): readonly [number, number] {
  const [nut] = scene.nut;
  return fret === 0 ? [nut - (scene.frets[0] - nut) * .65, nut]
    : [scene.frets[fret - 2] ?? nut, scene.frets[fret - 1]];
}

export function fretPoint(scene: GuitarScene, position: StringPosition, count: number): Point {
  const [start, end] = fretBounds(scene, position.fret);
  const x = (start + end) / 2;
  return [x, stringY(scene, position.string, count, x)];
}

export function nearestString(scene: GuitarScene, count: number, [x, y]: Point) {
  const treble = stringY(scene, 1, count, x);
  const bassEdge = stringY(scene, count, count, x);
  return Math.max(1, Math.min(count, 1 + Math.round((count - 1) * (y - treble) / (bassEdge - treble))));
}

export function viewBounds(scene: GuitarScene, view: GuitarView, first: number, last: number, portrait: boolean) {
  if (view === 'whole') return [0, 0, ...scene.size] as const;
  const [start, end] = view === 'strings' ? scene.pick : [fretBounds(scene, first)[0], fretBounds(scene, last)[1]];
  const [, treble, bassEdge] = view === 'neck' ? scene.nut : scene.saddle;
  const padding = view === 'neck' ? 32 : 34;
  const cross = (treble + bassEdge) / 2;
  const height = (bassEdge - treble) + padding;
  return [start - 12, cross - height / 2, end - start + 24, portrait ? height : Math.max(height, (end - start) * .42)] as const;
}
