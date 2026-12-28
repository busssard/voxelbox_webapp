// The starting worlds of the Sandbox. fill(material, (x, y, z) => true where it goes), later ones cover earlier ones.
// spring({...}) lets something in again and again: in "lasts" of every "every" steps (30 are a second), with "chance" per step,
// as long as there is less than "most" of it. Either at x, y, z, thrown up by "toss", or from a cloud all over the top.
const out = (x, z) => Math.hypot(x - 9.5, z - 9.5); // how far from the middle

export const WORLDS = {
  volcano({ fill, spring, random }) {
    const rough = Array.from({ length: 400 }, () => random() * 1.4), cone = (x, y, z) => out(x, z) < 1.6 + (y - 7) * 0.72 + rough[x + z * 20];
    fill('water', (x, y) => y > 15);
    fill('stone', (x, y, z) => y > 18 || (y > 6 && cone(x, y, z)));
    fill('lava', (x, y, z) => y > 7 && y < 18 && out(x, z) < 1.5);
    fill('nothing', (x, y, z) => y < 8 && out(x, z) < 1.5);
    spring({ material: 'lava', x: 9, y: 6, z: 9, every: 420, lasts: 90, chance: 0.8, most: 300, toss: 7 });
  },
  garden({ fill, spring, random }) {
    const pond = (x, z) => Math.hypot(x - 13.5, z - 6) < 4.2, seeds = new Set();
    while (seeds.size < 26) { const x = Math.floor(random() * 20), z = Math.floor(random() * 20); if (!pond(x, z)) seeds.add(x + z * 20); }
    fill('sand', (x, y, z) => y > 16 && !(pond(x, z) && y < 19));
    fill('water', (x, y, z) => y > 16 && y < 19 && pond(x, z));
    fill('seed', (x, y, z) => y === 16 && seeds.has(x + z * 20));
    spring({ material: 'water', cloud: true, every: 600, lasts: 300, chance: 0.4, most: 150 });
  },
  hourglass({ fill, spring }) {
    const wide = y => Math.max(1, Math.min(8.6, (Math.abs(y - 9.5) - 0.5) * 0.9 + 0.7)), neck = (x, y, z) => (y === 9 || y === 10) && (x === 9 || x === 10) && z === 9;
    fill('sand', (x, y, z) => y > 1 && y < 9 && out(x, z) < wide(y));
    fill('glass', (x, y, z) => Math.abs(out(x, z) - wide(y) - 0.6) < 0.62 || (y > 7 && y < 12 && out(x, z) < 2 && (y === 9 || y === 10 || z > 10)));
    fill('nothing', neck);
    spring({ turn: 420 });
  },
};
