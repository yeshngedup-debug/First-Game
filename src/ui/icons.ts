/** Hand-drawn 24px line icons. `f` marks a soft fill, the rest is stroke. */
const f = (d: string, o = 0.28) => `<path d="${d}" fill="currentColor" fill-opacity="${o}" stroke="none"/>`;
const p = (d: string) => `<path d="${d}"/>`;
const c = (x: number, y: number, r: number, fill = 0) => `<circle cx="${x}" cy="${y}" r="${r}"${fill ? ` fill="currentColor" fill-opacity="${fill}"` : ''}/>`;
const shape = (d: string, o = 0.28) => `<path d="${d}" fill="currentColor" fill-opacity="${o}"/>`;

const I: Record<string, string> = {
  // Materials
  gem: shape('M7 4h10l4 6-9 11L3 10z') + p('M3 10h18M9 10l3 11 3-11-3-6z'),
  leaf: shape('M5 19C3 10 9 4 20 4c1 11-5 17-15 15z') + p('M4 21C8 14 12 11 16 8'),
  bamboo: shape('M8 2h4v6H8zM8 9h4v6H8zM8 16h4v6H8z') + p('M12 9c3-1 5-3 7-5M12 15c3 0 5-1 8-3'),
  ore: shape('M4 17l3-8 6-4 6 5 1 7-6 3H7z') + p('M7 9l5 4 7-3M12 13l-1 7'),
  flower: shape('M12 20c-5 0-8-3-9-7 3 0 5 1 6 2-1-4 0-8 3-11 3 3 4 7 3 11 1-1 3-2 6-2-1 4-4 7-9 7z') + p('M12 20c-2-2-3-3-3-5M12 20c2-2 3-3 3-5'),
  orb: c(12, 12, 8, 0.28) + p('M8 11c0-2 2-4 4-4') + c(12, 12, 3, 0.5),
  tusk: shape('M5 3c0 10 5 16 15 18C15 15 13 10 13 4c-2 2-6 2-8-1z') + p('M7 7c2 1 4 1 6 0'),
  flame: shape('M12 2c1 5 6 7 6 13a6 6 0 0 1-12 0c0-3 2-4 3-7 1 1 2 2 2 4 1-3 2-6 1-10z') + p('M12 21c-2-1-3-3-1-6 1 2 3 3 1 6z'),
  feather: shape('M20 3C10 4 5 9 5 18c9 0 14-6 15-15z') + p('M3 21L15 9M9 15h5M12 12V8'),
  snow: p('M12 2v20M3.5 7l17 10M20.5 7l-17 10M9 4l3 3 3-3M9 20l3-3 3 3'),
  heart: shape('M12 21C4 15 3 11 3 8a4.5 4.5 0 0 1 9-1 4.5 4.5 0 0 1 9 1c0 3-1 7-9 13z') + p('M12 7l-2 4 4 2-2 4'),
  pill: c(12, 12, 7.5, 0.28) + p('M8 9c1-2 3-3 5-3M12 12c2 0 3 1 3 2.500s-2 2.5-4 2.5'),
  // Sword arts
  crescent: shape('M4 18C16 20 21 12 19 3c-2 7-7 11-15 15z', 0.4) + p('M3 13c4-1 7-3 9-6'),
  rain: p('M7 2v10M4.5 9.500L7 15l2.5-5.500zM17 2v7M14.5 6.500L17 12l2.5-5.500zM12 8v9M9.5 14.500L12 20l2.5-5.500z') + p('M4 22h16'),
  array: c(12, 12, 3, 0.4) + p('M12 1v6M10.5 5h3M12 23v-6M10.5 19h3M1 12h6M5 10.500v3M23 12h-6M19 10.500v3M4.2 4.200l4 4M19.8 19.800l-4-4M19.8 4.200l-4 4M4.2 19.800l4-4'),
  palm: shape('M7 21c-3-3-4-6-4-8 0-1.5 2-1.5 2.5 0L7 15V5c0-2 2.5-2 2.5 0v6V3.500c0-2 2.5-2 2.5 0V11V4.500c0-2 2.5-2 2.5 0V12V7c0-2 2.5-2 2.5 0v8c0 3-1 5-2 6z'),
  // Buildings
  hall: shape('M2 9c4 0 8-2 10-6 2 4 6 6 10 6l-2 3H4z') + p('M5 12v8M19 12v8M9 12v8M15 12v8M3 20h18'),
  cauldron: shape('M4 9h16c0 6-2 10-8 10S4 15 4 9z') + p('M6 18l-2 4M18 18l2 4M3 9h18M9 6c-1-1 0-2 0-4M14 6c-1-1 0-2 0-4'),
  lotus: c(12, 6, 2.6, 0.4) + shape('M6 17c0-5 2-7 6-7s6 2 6 7z') + p('M3 18c3 3 15 3 18 0M3 18c2-2 5-2 9 0 4-2 7-2 9 0'),
  people: c(8, 8, 3, 0.28) + c(17, 9, 2.4, 0.28) + p('M2 20c0-5 3-7 6-7s6 2 6 7M16 13c3 0 6 2 6 6'),
  anvil: shape('M3 7h18c0 3-3 5-6 5v3l3 4H6l3-4v-3C6 12 4 10 3 7z') + p('M12 2v2M7 3l1 1.500M17 3l-1 1.5'),
  shield: shape('M12 2l8 3c0 8-2 13-8 17C6 18 4 13 4 5z') + p('M12 7v9M8.5 10.500h7'),
  // Actions
  sword: shape('M20.5 3.500L10 15.5 8.5 14l12-10.500z', 0.5) + p('M6 12l6 6M8.5 15.500L4 20'),
  dodge: p('M3 8h11a3 3 0 1 0-3-3M3 12h16a3 3 0 1 1-3 3M3 16h8a2.5 2.5 0 1 1-2.5 2.5'),
  jump: p('M5 12l7-8 7 8M7 19l5-6 5 6'),
  fly: shape('M2 15L20 9l2-2-1 4L4 17z', 0.5) + p('M7 10a2 2 0 1 0-2-2M11 7a2.5 2.5 0 1 0-2-4M5 21h9M10 18.500h9'),
  sit: c(12, 5, 2.6, 0.4) + shape('M8 16c0-5 1-7 4-7s4 2 4 7z') + p('M3 19c4-4 14-4 18 0-4 2-14 2-18 0z'),
  hand: shape('M7 21c-3-3-4-6-4-8 0-1.5 2-1.5 2.5 0L7 15V5c0-2 2.5-2 2.5 0v6V3.500c0-2 2.5-2 2.5 0V11V4.500c0-2 2.5-2 2.5 0V12V7c0-2 2.5-2 2.5 0v8c0 3-1 5-2 6z'),
  // Menu
  dao: c(12, 12, 9) + f('M12 3a9 9 0 0 1 0 18 4.5 4.5 0 0 1 0-9 4.5 4.5 0 0 0 0-9z', 0.6) + c(12, 7.5, 1, 1) + c(12, 16.5, 1),
  bag: shape('M6 9h12c3 5 2 12-6 12S3 14 6 9z') + p('M7 9c0-2 2-2 2-4l-2-2h10l-2 2c0 2 2 2 2 4M9 5h6'),
  bond: c(9, 12, 6, 0.18) + c(15, 12, 6, 0.18),
  map: shape('M3 6l6-3 6 3 6-3v15l-6 3-6-3-6 3z', 0.18) + p('M9 3v15M15 6v15'),
  gear: c(12, 12, 3.2, 0.28) + p('M12 2v4M12 18v4M2 12h4M18 12h4M5 5l2.8 2.800M16.2 16.200L19 19M19 5l-2.8 2.800M7.8 16.200L5 19'),
  close: p('M5 5l14 14M19 5L5 19'),
  lock: shape('M5 11h14v10H5z') + p('M8 11V7a4 4 0 0 1 8 0v4'),
  bolt: shape('M13 2L4 14h7l-1 8 10-13h-7z', 0.45),
  check: p('M4 13l5 5L20 6'),
  plus: p('M12 5v14M5 12h14'),
  minus: p('M5 12h14'),
  shrine: shape('M8 21l1-11h6l1 11z') + c(12, 6, 3, 0.5) + p('M5 21h14'),
  skull: shape('M4 11a8 8 0 0 1 16 0c0 3-1 4-3 5v4H7v-4c-2-1-3-2-3-5z') + c(9, 11, 1.6, 0.9) + c(15, 11, 1.6, 0.9),
};
export const icon = (id: string, cls = '') => `<svg class="ic ${cls}" viewBox="0 0 24 24" aria-hidden="true">${I[id] ?? I.orb}</svg>`;
