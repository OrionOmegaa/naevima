// Symboles dessinés sur une grille de 100 x 100. f = papier + trait, s = ombre, l = trait, k = encre pleine.
export const STAMPS = {
  mountain: ['Montagne', 'f', 'M3 88L38 20Q46 6 54 20L97 88Z', 's', 'M49 12L60 38 51 54 66 88H97L54 20Z', 'l', 'M37 30Q31 48 38 60M26 62L20 78'],
  hill: ['Colline', 'f', 'M4 82Q26 36 50 40Q78 42 96 82Z', 's', 'M58 41Q80 48 96 82H72Q74 56 58 41Z', 'l', 'M22 72Q30 56 40 52'],
  volcano: ['Volcan', 'f', 'M3 90L34 32Q42 39 50 32Q58 39 66 32L97 90Z', 's', 'M58 36L66 32 97 90H68Z', 'k', 'M40 36Q46 54 36 70Q52 60 50 34Z', 'l', 'M50 26Q38 18 50 12T54 1'],
  rock: ['Rochers', 'f', 'M8 84L20 46 40 36 54 84Z', 'f', 'M44 84L58 54 78 50 92 84Z', 's', 'M40 36L54 84H36Z M78 50L92 84H74Z'],
  pine: ['Sapin', 'l', 'M50 70V94', 'f', 'M50 6L72 40H63L82 74H18L37 40H28Z', 's', 'M50 6L72 40H63L82 74H56Z'],
  tree: ['Arbre', 'l', 'M50 62V94', 'f', 'M50 10Q76 6 80 30Q96 48 76 62Q50 76 26 62Q4 48 20 30Q26 8 50 10Z', 's', 'M68 13Q80 18 80 30Q96 48 76 62Q62 70 46 69Q78 52 68 13Z'],
  palm: ['Palmier', 'l', 'M48 94Q44 62 54 38', 'f', 'M54 38Q30 22 10 46Q34 36 54 38Q40 10 18 16Q42 18 54 38Q66 8 88 18Q66 22 54 38Q80 30 94 54Q74 40 54 38Z'],
  swamp: ['Roseaux', 'l', 'M30 88V34M50 88V18M70 88V40M12 88H88M50 60Q62 50 64 40M30 64Q20 56 18 48', 'k', 'M27 20H33V42H27Z M47 6H53V28H47Z M67 26H73V48H67Z'],
  village: ['Village', 'f', 'M12 86V58H44V86Z M54 86V62H88V86Z', 's', 'M6 60L28 36 50 60Z M48 64L71 42 94 64Z', 'l', 'M6 60L28 36 50 60Z M48 64L71 42 94 64Z', 'k', 'M24 86V72H33V86Z M66 86V74H75V86Z'],
  city: ['Ville', 'f', 'M12 58V34L24 18 36 34V58Z M40 58V24L52 4 64 24V58Z M68 58V38L79 24 90 38V58Z', 's', 'M24 18L36 34H12Z M52 4L64 24H40Z M79 24L90 38H68Z', 'f', 'M5 88V56H95V88Z', 'k', 'M42 88V74Q51 62 60 74V88Z'],
  castle: ['Château', 'f', 'M14 90V36H22V44H30V36H38V52H62V36H70V44H78V36H86V90Z', 's', 'M66 52V36H70V44H78V36H86V90H70Z', 'k', 'M42 90V72Q50 60 58 72V90Z', 'l', 'M26 36V8L44 15 26 22'],
  tower: ['Tour', 'f', 'M34 92L38 38H62L66 92Z M30 38V20H39V27H46V20H54V27H61V20H70V38Z', 's', 'M54 38H62L66 92H56Z', 'k', 'M46 50H54V64H46Z'],
  port: ['Port', 'l', 'M50 26V90M30 40H70M14 62Q20 90 50 90Q80 90 86 62M14 62L8 74M14 62L24 70M86 62L92 74M86 62L76 70', 'f', 'M50 8A9 9 0 1 0 50.1 8Z'],
  temple: ['Temple', 'f', 'M6 40L50 10 94 40Z M16 40H28V80H16Z M44 40H56V80H44Z M72 40H84V80H72Z M6 80H94V91H6Z', 's', 'M50 10L94 40H60Z'],
  ruin: ['Ruines', 'f', 'M14 88V42L22 35 30 44V88Z M44 88V60L51 52 59 60V88Z M70 88V24H86V88Z M65 15H91V24H65Z', 'l', 'M4 88H96'],
  cave: ['Grotte', 'f', 'M5 88Q8 32 50 22Q92 32 95 88Z', 's', 'M50 22Q92 32 95 88H78Q84 44 50 22Z', 'k', 'M30 88Q32 50 50 48Q68 50 70 88Z'],
  camp: ['Campement', 'f', 'M8 86L50 20 92 86Z', 's', 'M50 20L92 86H66Z', 'k', 'M50 46L64 86H36Z', 'l', 'M44 10L50 20 56 10'],
  bridge: ['Pont', 'f', 'M4 54Q50 24 96 54V68H82Q76 48 64 68H58Q50 46 42 68H36Q24 48 18 68H4Z'],
  crystal: ['Cristal', 'f', 'M50 6L68 32 58 90H42L32 32Z M20 54L30 46 36 90H24Z M80 50L70 44 64 90H77Z', 's', 'M50 6L68 32 58 90H52Z'],
  skull: ['Danger', 'f', 'M50 10Q88 10 88 46Q88 62 72 68V88H28V68Q12 62 12 46Q12 10 50 10Z', 'k', 'M34 38A9 9 0 1 0 34.1 38Z M66 38A9 9 0 1 0 66.1 38Z M50 58L56 68H44Z', 'l', 'M42 88V78M50 88V78M58 88V78'],
  ship: ['Navire', 'f', 'M10 64H90Q84 88 68 88H32Q16 88 10 64Z M48 58V10Q20 28 16 56Z M54 58V16Q82 32 82 56Z', 'l', 'M51 64V6'],
  serpent: ['Monstre marin', 'f', 'M8 84V40Q8 12 28 14L42 24 28 30Q22 32 22 42V84Z M34 84Q34 46 50 46Q66 46 66 84H56Q56 62 50 62Q44 62 44 84Z M72 84Q72 58 82 58Q93 58 93 84H86Q86 70 82 70Q79 70 79 84Z', 'k', 'M22 21A3 3 0 1 0 22.1 21Z', 'l', 'M2 88Q14 80 26 88T50 88T74 88T98 88'],
  compass: ['Rose des vents', 'f', 'M50 2L60 40 98 50 60 60 50 98 40 60 2 50 40 40Z', 's', 'M50 2L60 40 50 50Z M98 50L60 60 50 50Z M50 98L40 60 50 50Z M2 50L40 40 50 50Z', 'l', 'M50 22A28 28 0 1 0 50.1 22Z'],
  door: ['Porte', 'f', 'M8 38H92V62H8Z', 'l', 'M50 38V62', 'k', 'M42 48H46V52H42Z M54 48H58V52H54Z'],
  stairs: ['Escalier', 'f', 'M14 8H86V92H14Z', 'l', 'M14 22H86M14 36H86M14 50H86M14 64H86M14 78H86'],
  chest: ['Coffre', 'f', 'M12 44Q12 22 30 22H70Q88 22 88 44V82H12Z', 's', 'M12 44H88V56H12Z', 'k', 'M44 42H56V58H44Z'],
  table: ['Table', 'f', 'M12 26H88V74H12Z', 'f', 'M28 6H46V19H28Z M56 6H74V19H56Z M28 81H46V94H28Z M56 81H74V94H56Z'],
  bed: ['Lit', 'f', 'M22 6H78V94H22Z M30 12H70V30H30Z', 's', 'M22 42H78V94H22Z'],
  column: ['Colonne', 'f', 'M14 14H86V86H14Z', 's', 'M50 22A28 28 0 1 0 50.1 22Z', 'l', 'M50 22A28 28 0 1 0 50.1 22Z'],
  barrel: ['Tonneau', 'f', 'M50 10A40 40 0 1 0 50.1 10Z', 'l', 'M50 20A30 30 0 1 0 50.1 20Z M36 24V76M50 20V80M64 24V76'],
  fire: ['Feu', 'f', 'M50 6Q82 38 74 66Q66 90 50 90Q32 90 26 68Q22 48 38 40Q38 52 46 52Q54 34 50 6Z', 'k', 'M50 56Q64 72 56 84H44Q36 72 50 56Z'],
  trap: ['Piège', 'f', 'M8 8H92V92H8Z', 'l', 'M8 8L92 92M92 8L8 92', 'k', 'M50 34L58 50 50 66 42 50Z'],
  well: ['Puits', 'f', 'M50 8A42 42 0 1 0 50.1 8Z', 'k', 'M50 24A26 26 0 1 0 50.1 24Z'],
  statue: ['Statue', 'f', 'M22 78H78V94H22Z M36 78L40 44Q28 44 30 32H70Q72 44 60 44L64 78Z M50 6A13 13 0 1 0 50.1 6Z'],
};
const LEAVES = new Set(['pine', 'tree', 'palm', 'swamp']);
const cache = {};
const parts = (id) => (cache[id] ||= STAMPS[id].slice(1).reduce((a, v, i, all) => (i % 2 ? [...a, [all[i - 1], new Path2D(v)]] : a), []));

export function drawStamp(ctx, id, x, y, size, c, flip = false, rot = 0) {
  if (!STAMPS[id]) return;
  const k = size / 100;
  const leaf = LEAVES.has(id) && c.leaf;
  ctx.save();
  ctx.translate(x, y);
  if (rot) ctx.rotate((rot * Math.PI) / 180);
  ctx.scale(flip ? -k : k, k);
  ctx.translate(-50, -50);
  ctx.lineJoin = ctx.lineCap = 'round';
  ctx.lineWidth = 3.6;
  ctx.strokeStyle = c.ink;
  for (const [t, p] of parts(id)) {
    if (t !== 'l') { ctx.fillStyle = { f: leaf ? c.leaf[0] : c.paper, s: leaf ? c.leaf[1] : c.shade, k: c.ink }[t]; ctx.fill(p); }
    if (t === 'f' || t === 'l') ctx.stroke(p);
  }
  ctx.restore();
}
