// Every place, once, as data. The stickman and the 3D style both build from this table: [item, x, options]. x runs 0..1080 across a phone frame (wider for landscape).
export const PLACES = {
  living_room: { wall: ['#F3D9B1', '#E9C48F'], floor: ['#C99F7A', '#B0835E'], items: [['window', 230], ['picture', 560, { c: '#E2654E' }], ['picture', 770, { c: '#3E8AD8', s: 0.8 }], ['sofa', 760], ['lamp', 1050], ['plant', 60], ['shelf', -200], ['door', 1330], ['window', -470]] },
  bedroom: { wall: ['#C9C3E8', '#AFA6DA'], floor: ['#B98F6E', '#9F7655'], items: [['window', 300], ['bed', 820], ['picture', 800, { c: '#F4B23C', s: 0.8 }], ['lamp', 540], ['shelf', 20], ['door', -260], ['plant', 1200]] },
  kitchen: { wall: ['#FFE3A0', '#F7CC6B'], floor: ['#E9EEF0', '#C6D2D6'], tile: 1, items: [['fridge', 110], ['counter', 640], ['window', 610], ['shelf_wall', 940], ['clock', 330], ['door', 1290], ['plant', -140]] },
  office: { wall: ['#D5E3EE', '#B4CBDD'], floor: ['#8FA0B5', '#76889F'], tile: 1, items: [['window', 200], ['window', 560], ['desk_pc', 860], ['shelf', 20], ['board', 930, { t: 'chart' }], ['plant', 420], ['door', 1300], ['desk_pc', -260]] },
  classroom: { wall: ['#DDEBCB', '#BFD8A2'], floor: ['#CFA87E', '#B58B60'], items: [['blackboard', 540], ['clock', 960], ['shelf', 1010], ['school_desk', 130], ['picture', 90, { c: '#F4B23C', s: 0.7 }], ['window', -250], ['door', 1310]] },
  shop: { wall: ['#FFD5C2', '#F7B79A'], floor: ['#EFE6D6', '#D8C9AE'], tile: 1, items: [['goods', 150], ['goods', 520], ['till', 890], ['sign', 540, { t: 'SHOP' }], ['goods', -220], ['door', 1260]] },
  hospital: { wall: ['#DDF1F1', '#BFE0E2'], floor: ['#D7E2E8', '#BACBD4'], tile: 1, items: [['window', 210], ['bed', 780, { c: '#8CCFD6' }], ['monitor', 520], ['curtain', 1030], ['sign', 560, { t: '+', c: '#D8362F', s: 0.8 }], ['door', -190], ['shelf_wall', 1300]] },
  courtroom: { wall: ['#C89A6A', '#A97C4E'], floor: ['#8E5F3C', '#74492B'], items: [['bench_judge', 540], ['flag', 200], ['flag', 890], ['picture', 540, { c: '#F4C23C', s: 0.8, y: 480 }], ['column', -40], ['column', 1120], ['column', 1400], ['column', -320]] },
  lab: { wall: ['#CFE4EA', '#A9CCD6'], floor: ['#B7C6CF', '#9CAEB9'], tile: 1, items: [['lab_bench', 760], ['shelf_wall', 760], ['board', 270, { t: 'formula' }], ['rack', 60], ['window', -230], ['door', 1310]] },
  control_room: { wall: ['#5F82A6', '#4A6B8E'], floor: ['#5C6F8C', '#43536E'], tile: 1, items: [['big_screen', 540], ['rack', 10], ['rack', 1070], ['console', 220], ['console', 880], ['beacon', 40], ['rack', -230], ['rack', 1310]] },
  prison: { wall: ['#9AA3AE', '#7F8994'], floor: ['#7B828C', '#676E78'], tile: 1, items: [['window_bars', 540], ['bed', 830, { c: '#8D97A5' }], ['bars', 60], ['bars', -260], ['bars', 1250]] },
  street: { out: 1, sky: ['#6FB7F2', '#D8F0FF'], floor: ['#8A919E', '#777E8B'], road: 1, items: [['house', 130, { c: '#E8A87C' }], ['house', 500, { c: '#85C1E9' }], ['house', 870, { c: '#F2C14E' }], ['streetlight', 320], ['car', 760, { c: '#D8362F' }], ['tree', 1060], ['house', -260, { c: '#A78BD0' }], ['house', 1260, { c: '#7CC58B' }], ['cloud', 260], ['cloud', 800]] },
  city: { out: 1, sky: ['#5E9BE6', '#FFE1B8'], floor: ['#8F9BB5', '#7986A2'], road: 1, items: [['tower', 40], ['tower', 260, { h: 1.3 }], ['tower', 520, { h: 0.9 }], ['tower', 760, { h: 1.45 }], ['tower', 1000], ['tower', -220, { h: 1.1 }], ['tower', 1260, { h: 1.2 }], ['streetlight', 150], ['streetlight', 930], ['car', 640, { c: '#F4C23C' }]] },
  park: { out: 1, sky: ['#6CC0F5', '#E4F6FF'], floor: ['#7CC465', '#63AC4E'], items: [['tree', 90], ['tree', 960, { s: 1.15 }], ['bench', 640], ['bush', 330], ['bush', 1090], ['cloud', 230], ['cloud', 760], ['tree', -260], ['tree', 1330], ['fence', 540]] },
  forest: { out: 1, sky: ['#7FC9A8', '#DDF3DD'], floor: ['#5E8F4A', '#4B7A3A'], items: [['pine', 40, { s: 1.2 }], ['pine', 250], ['pine', 860, { s: 1.1 }], ['pine', 1050, { s: 1.35 }], ['rock', 640], ['bush', 420], ['pine', -200, { s: 1.3 }], ['pine', 1290], ['pine', 560, { s: 0.75 }]] },
  farm: { out: 1, sky: ['#5FA9EE', '#FFE9BE'], floor: ['#E0B95C', '#C99B3E'], items: [['barn', 820], ['fence', 300], ['hay', 180], ['tree', 40], ['cloud', 320], ['cloud', 900], ['tree', 1220], ['hay', -200]] },
  beach: { out: 1, sky: ['#4FB4EE', '#DDF5FF'], floor: ['#F2D79B', '#E0BE78'], sea: 1, items: [['palm', 930], ['palm', 60, { s: 0.85 }], ['umbrella', 660], ['cloud', 280], ['cloud', 760], ['palm', 1300], ['rock', -160]] },
  desert: { out: 1, sky: ['#F2A65A', '#FFE7B8'], floor: ['#E8B96A', '#D39D4B'], items: [['dune', 250], ['dune', 850], ['cactus', 890], ['cactus', 120, { s: 0.75 }], ['rock', 640], ['pyramid', 520], ['cactus', 1270]] },
  ancient_town: { out: 1, sky: ['#7DB4E8', '#FFE6C0'], floor: ['#CDB48C', '#B5996D'], items: [['castle', 560], ['hut', 90], ['hut', 990], ['stall', 780], ['tree', -190], ['hut', 1290], ['cloud', 250]] },
  war_camp: { out: 1, sky: ['#8A9BB0', '#E6D3B8'], floor: ['#8E8660', '#77704E'], items: [['tent', 150], ['tent', 900], ['campfire', 560], ['flag', 390], ['crate', 720], ['tent', -260], ['tent', 1310]] },
  museum: { wall: ['#7A3340', '#642834'], floor: ['#C9A27A', '#AC865F'], items: [['picture', 180, { c: '#E2654E', s: 1.5 }], ['picture', 540, { c: '#3E8AD8', s: 1.9 }], ['picture', 900, { c: '#57B36A', s: 1.5 }], ['column', -40], ['column', 1120], ['bench', 640], ['plant', 60], ['picture', -300, { c: '#F4B23C', s: 1.4 }], ['picture', 1380, { c: '#A78BD0', s: 1.4 }]] },
  restaurant: { wall: ['#F6C9A0', '#E8AE7C'], floor: ['#9C6B48', '#815536'], items: [['window', 210], ['shelf_wall', 880], ['counter', 800], ['school_desk', 200], ['lamp', 470], ['picture', 540, { c: '#E2654E', s: 0.8 }], ['plant', -120], ['door', 1300]] },
  temple: { wall: ['#E9D5A8', '#D2B97F'], floor: ['#B7A184', '#9C876B'], tile: 1, items: [['column', 90], ['column', 380], ['column', 700], ['column', 990], ['flag', 540, { c: '#8E2B3C' }], ['plant', 230], ['column', -210], ['column', 1290]] },
  dungeon: { wall: ['#5A5F73', '#474C5F'], floor: ['#5B5F6E', '#474B59'], tile: 1, items: [['bars', 120], ['window_bars', 560], ['crate', 880], ['flag', 760, { c: '#8E2B3C' }], ['shelf', 1040], ['crate', -150], ['door', 1300]] },
  ship: { out: 1, sky: ['#5DAFE6', '#DDF3FF'], floor: ['#B88A5C', '#9C7146'], sea: 1, deck: 1, items: [['mast', 540], ['rail', 540], ['cloud', 200], ['cloud', 860], ['crate', 930], ['crate', 60], ['mast', -330], ['mast', 1400]] },
  storm_sea: { out: 1, sky: ['#3E4C6B', '#8FA0B8'], floor: ['#8A6A4A', '#735638'], sea: 1, deck: 1, items: [['mast', 540], ['rail', 540], ['cloud', 160], ['cloud', 520], ['cloud', 880], ['crate', 950], ['mast', 1400]] },
  space: { special: 'space' }, stage: { special: 'stage' },
};
export const PLACE_IDS = Object.keys(PLACES);
/** where people sit on a wooden bench; everywhere else they sit on a chair */
export const onBench = (place) => { const p = PLACES[place]; return !!p && (!!p.out || ['museum', 'temple', 'courtroom', 'prison', 'dungeon'].includes(place)); };
export const SKINS = { light: ['#FFF3E2', '#F1D9BC'], tan: ['#EBC094', '#D3A273'], brown: ['#B57F52', '#96633B'], dark: ['#7E5233', '#653F25'] };
const H = { black: '#241D1C', brown: '#6B4A2F', blonde: '#D9A441', red: '#9A3F2E', grey: '#A9ABB3', white: '#E9EAEE' };
// clothes: one entry per role; a story's character = role + skin + hair + optional colour
export const ROLES = {
  man: { top: '#3E8AD8', shade: '#2F6FB3', legs: '#3B4560', legsShade: '#2E374E', shoes: '#3A2A22', hairStyle: 'quiff', collar: 1 },
  woman: { top: '#E8735A', shade: '#C95B44', legs: '#4C3F63', legsShade: '#3C3150', shoes: '#2A2430', hairStyle: 'long', collar: 1 },
  boy: { top: '#F2B33C', shade: '#D29422', legs: '#3E6FA8', legsShade: '#305A8A', shoes: '#D8362F', hairStyle: 'crop', scale: 0.78 },
  girl: { top: '#C77BD6', shade: '#A861B7', legs: '#5A4E8C', legsShade: '#483E73', shoes: '#F4F6FA', hairStyle: 'long', scale: 0.78 },
  old_man: { top: '#8A6B4E', shade: '#70553C', legs: '#59616F', legsShade: '#474E5B', shoes: '#2B2320', hairStyle: 'bald', moustache: 1, hairDef: 'grey', collar: 1 },
  old_woman: { top: '#7A9E8A', shade: '#628371', legs: '#5C5470', legsShade: '#4A435C', shoes: '#2B2320', hairStyle: 'bun', glasses: 1, hairDef: 'grey', collar: 1 },
  boss: { top: '#2E3A52', shade: '#222C40', legs: '#2E3A52', legsShade: '#222C40', shoes: '#15161F', hairStyle: 'quiff', tie: '#D8362F', suit: 1 },
  businesswoman: { top: '#44506E', shade: '#343F59', legs: '#44506E', legsShade: '#343F59', shoes: '#15161F', hairStyle: 'bun', suit: 1, collar: 1 },
  worker: { top: '#F08A3C', shade: '#D06F26', legs: '#3E5A86', legsShade: '#30476B', shoes: '#6B4A2F', hairStyle: 'crop', hat: 'hardhat', vest: '#F2D43C' },
  scientist: { top: '#F4F7FA', shade: '#CBD5DF', legs: '#4B5870', legsShade: '#3B465B', shoes: '#2A2430', hairStyle: 'quiff', glasses: 1, coat: 1, tie: '#3E8AD8' },
  doctor: { top: '#F4F7FA', shade: '#CBD5DF', legs: '#5FB3B8', legsShade: '#4A969B', shoes: '#F4F6FA', hairStyle: 'crop', coat: 1, badge: 1, collar: 1 },
  police: { uniform: 1, coat: 1, top: '#2F4E86', shade: '#243D6B', legs: '#25355A', legsShade: '#1C2947', shoes: '#15161F', boots: 1, trim: '#F4C23C', hat: 'cap', capTop: '#2F4E86', capBand: '#1B2540' },
  officer: { uniform: 1, coat: 1, top: '#5E7F4E', shade: '#4A683E', legs: '#3F5A3A', legsShade: '#32482F', shoes: '#20222C', boots: 1, stripe: '#D8362F', trim: '#D8362F', hat: 'cap', capTop: '#5E7F4E', capBand: '#D8362F' },
  soldier: { uniform: 1, top: '#7A7F55', shade: '#626744', legs: '#6B7049', legsShade: '#555A39', shoes: '#4A3626', boots: 1, trim: '#5B5F3C', hat: 'helmet' },
  judge: { top: '#23242F', shade: '#191A23', legs: '#23242F', legsShade: '#191A23', shoes: '#15161F', hairStyle: 'crop', robe: 1, hairDef: 'white', collar: 1 },
  king: { top: '#8E2B3C', shade: '#6F1F2E', legs: '#5B2A6B', legsShade: '#472054', shoes: '#6B4A2F', hairStyle: 'crop', robe: 1, hat: 'crown', beard: 1, belt: '#F4C23C', trim: '#F4C23C' },
  queen: { top: '#7A3E9A', shade: '#61307B', legs: '#7A3E9A', legsShade: '#61307B', shoes: '#F4C23C', hairStyle: 'long', robe: 1, hat: 'crown', belt: '#F4C23C', trim: '#F4C23C' },
  villager: { top: '#B08A5A', shade: '#947146', legs: '#7A5B3C', legsShade: '#64492F', shoes: '#4A3626', hairStyle: 'crop', robe: 1, belt: '#5B3A22' },
  monk: { top: '#C96A2E', shade: '#A85522', legs: '#C96A2E', legsShade: '#A85522', shoes: '#6B4A2F', hairStyle: 'bald', robe: 1, belt: '#7A3A16' },
  thief: { top: '#2B2F3C', shade: '#1F222C', legs: '#2B2F3C', legsShade: '#1F222C', shoes: '#15161F', hairStyle: 'hood', mask: 1 },
  astronaut: { top: '#EEF2F7', shade: '#C7D0DC', legs: '#EEF2F7', legsShade: '#C7D0DC', shoes: '#8E99AA', boots: 1, hat: 'space', badge: 1, trim: '#F08A3C' },
  athlete: { top: '#D8362F', shade: '#B52A25', legs: '#23283A', legsShade: '#1A1E2C', shoes: '#F4F6FA', hairStyle: 'crop', number: '7' },
};
export const ROLE_IDS = Object.keys(ROLES);
/** {role, skin, hair, color} → a full outfit both styles understand */
export function outfit(c) { const r = ROLES[c.role] || ROLES.man, sk = SKINS[c.skin] || SKINS.light, hair = H[c.hair] || H[r.hairDef] || H.brown; const o = { ...r, role0: c.role, topShade: r.shade, skin: sk[0], skin2: sk[1], hair }; if (/^#[0-9a-f]{6}$/i.test(c.color || '') && !r.uniform) { o.top = c.color; o.topShade = '#' + [1, 3, 5].map((i) => Math.round(parseInt(c.color.slice(i, i + 2), 16) * 0.8).toString(16).padStart(2, '0')).join(''); if (r.robe || r.suit) { o.legs = o.top; o.legsShade = o.topShade; } } if (r.hat === 'cap') o.cap = { top: r.capTop, shade: o.topShade, band: r.capBand }; if (r.moustache || r.beard) o.moustache = hair; o.cuff = o.cuff || (r.uniform || r.robe ? o.trim || o.topShade : r.suit || r.coat || r.collar ? '#FFFFFF' : o.topShade); return o; }
