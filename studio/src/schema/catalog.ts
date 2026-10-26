// Pure data shared by the validator, the writer prompt and the renderer (no React here).
import { z } from 'zod';

export const SCENE_KINDS = ['bedroom', 'window', 'building', 'street', 'door', 'doorSide', 'switch', 'bathroom', 'closet', 'mirror', 'hallway', 'elevator', 'stairwell', 'phone.lock', 'phone.thread', 'phone.photo', 'face', 'hand', 'split', 'black', 'lighthouse', 'lamproom', 'spiral', 'radio', 'logbook', 'gallery', 'woods', 'cabin', 'looming', 'tracks',
  'basement', 'kitchen', 'attic', 'ward', 'church', 'car', 'nursery', 'livingroom'] as const;
export type SceneKind = typeof SCENE_KINDS[number];

export const SCENE_DESCRIPTIONS: Record<SceneKind, string> = {
  bedroom: 'side view of a bedroom at night: window with moon, bed, nightstand lamp',
  window: 'close-up of the bedroom window, moon and skyline; params shut (curtain closed), creature (+creatureAt, form): the tall creature at the glass, or its shadow on a shut curtain',
  building: 'facade of the building across the street, grid of windows (can light up / cascade)',
  street: 'street level with a parked car; the very tall thin figure can appear',
  door: 'front door from inside: light slit or cone under it, foot shadows, peephole',
  doorSide: 'three-quarter view of a door opening with a wedge of light',
  switch: 'a light switch on the wall, an arm reaches toward it',
  bathroom: 'tiled bathroom with a round wall clock and a bathtub',
  closet: 'wardrobe; closed, open, or inside view with a crouched figure',
  mirror: 'fogged mirror that writes text letter by letter (params.text)',
  hallway: 'apartment corridor with doors; characters walk or run along it',
  elevator: 'closed elevator doors with a floor indicator and call panel',
  stairwell: 'concrete stairwell with handrail and a dim emergency light',
  'phone.lock': 'phone lock screen with a notification banner (needs phone.notification)',
  'phone.thread': 'messages thread with bubbles and typing dots (needs phone.thread)',
  'phone.photo': 'full-screen night-vision photo that match-cuts to a cold "NOW" version',
  face: 'head-and-shoulders close-up of the first char, in a coloured set matching the last place (eyes glance, blink, breathe; shock = sweat). Use it for every strong emotion. params set hall|bedroom|forest|cabin|car|kitchen|ward|bath|church|street|attic (optional, else automatic), peephole true = seen through a door peephole (fisheye, dark edge)',
  hand: 'bandaged hand close-up with a red spot',
  split: 'split screen: phone thread on the left, door with light on the right',
  black: 'a black breath beat before a reveal',
  lighthouse: 'storm lighthouse on a sea rock: sweeping beam, swell, spray, keeper cottage; params ship/shipLights/approach, lightOff/lightOn fx stop/start the lamp',
  lamproom: 'inside the lantern room: turning lens, rain on the glass, storm sea; params handprint/handAt, hatch (lift|open), outside figure in lightning, ship',
  spiral: 'looking down the iron spiral stair; params below/belowAt (eyes at the bottom)',
  radio: 'VHF radio desk with live waveform, porthole storm, logbook and mug; params voice, static 0-1, channel',
  logbook: 'top-down keeper log; params lines[] written in pencil from revealFrom, date header, writeAt',
  woods: 'moonlit pine forest with fog; the 10 ft creature far/mid/near between the trees (params creature, creatureX, creatureAt, eyesOnly, cabin, cabinDark, fire, torch, form, lean, leanAt, tilt, reachAt, mouthAt)',
  cabin: 'log cabin interior: fireplace and a big window onto the trees; params peek legs|face|hand at peekAt (the creature is taller than the window), fire, fireOutAt, form',
  looming: 'low-angle reveal: the 10 ft creature towers over you next to a 7 ft doorframe, with a 10 FT height ruler; params setting forest|room|road, form, lean, leanAt, reachAt, mouthAt, ruler, tilt',
  tracks: 'top-down ground with huge three-toed prints next to your boot for scale; params snow, count, fresh',
  basement: 'concrete basement: stairs down on the left, a bare bulb swinging on its cord, furnace glow, shelves of jars; params bulbOff (anchor), swing, flicker, furnace, her+herAt (she stands under the stairs)',
  kitchen: 'kitchen at night: fridge, back door with a glass pane, wall clock, knife block; params fridgeOpen+fridgeAt, outside+outsideAt (her shape behind the glass), knife (one missing)',
  attic: 'attic under the roof: rafters, round moon window, boxes, a sheet over something, a rocking chair, the lit hatch; params rocking+rockAt, her+herAt (she sits in the chair), hatchOpen',
  ward: 'hospital ward at night: humming tubes, a curtained bed, heart monitor, drip stand; params curtain open|shut|shadow (+shadowAt: her shadow on the curtain), flatline (anchor), flicker',
  church: 'empty church nave: stained-glass window, altar candles, pews; params candlesOut (anchor), her+herAt (she sits in the front pew)',
  car: 'driver seat at night: windscreen onto a dark road, dashboard, wheel, rear-view mirror; params mirror+mirrorAt (her in the back seat), figureRoad+roadAt, rain, wipers, headlights',
  nursery: 'baby nursery: crib, turning mobile, star wallpaper, nightlight, moon window; params mobile, cribEmpty, rocking+rockAt, her+herAt (she leans over the crib)',
  livingroom: 'living room lit only by the TV: sofa from behind, curtains; params tv on|static|off, tvHer+tvAt (she appears on the screen), lampOn, sofa',
  gallery: 'outside on the gallery rail high above the sea, slanted rain, beam overhead; params ship/shipLights/approach/turning, stern text + sternAt',
};

export const POSES = ['stand', 'standHoldPhone', 'sitUp', 'lieAsleep', 'crouchHide', 'reachForward', 'pointUp', 'lookUp', 'grabThroat', 'coverMouth', 'coverFace', 'armsUp', 'hunch', 'kneel', 'walk', 'run', 'sit'] as const;
export const POSE_ALIASES: Record<string, typeof POSES[number]> = {
  lying: 'lieAsleep', asleep: 'lieAsleep', sit: 'sitUp', sitting: 'sitUp', crouch: 'crouchHide', reach: 'reachForward',
  point: 'pointUp', phone: 'standHoldPhone', holdPhone: 'standHoldPhone', cower: 'hunch', standing: 'stand',
};
export const FACES = ['neutral', 'calm', 'worried', 'shock', 'asleep', 'scream', 'smile', 'doppel', 'blank'] as const;

export const ICONS = ['phone', 'door', 'person', 'fist', 'stairs', 'elevator', 'key', 'light', 'eye', 'car', 'mirror', 'bed', 'moon', 'hand', 'closet', 'run', 'hide'] as const;
export const FX_NAMES = ['lightOn', 'lightOff', 'lightCascade', 'shake', 'doorOpen', 'handDraw', 'dipToBlack', 'flashRed', 'fogIn', 'bloom', 'sepia', 'coldWhite', 'flash', 'vignettePulse', 'glitch', 'lightFlicker', 'zoomPunch', 'blackout', 'rain', 'dust', 'crossfade', 'lightning'] as const;
export const SFX_CUE_NAMES = ['knock', 'ding', 'buzz', 'whoosh', 'thump', 'drone', 'notify', 'sent', 'riser', 'heartbeat', 'click', 'waves', 'foghorn', 'squelch', 'thunder', 'ironStep', 'motor', 'glassTap', 'stomp', 'growl', 'branch', 'crackle', 'snowStep', 'pencil',
  'creak', 'scream', 'drip', 'musicBox', 'phoneRing', 'glassBreak', 'scrape', 'static', 'beep', 'flatline', 'slam', 'bell', 'doorOpen', 'deadbolt', 'whisper', 'breath', 'stepWood', 'stepTile', 'stepConcrete', 'sting', 'wind', 'fabric', 'siren', 'bark', 'moan', 'caw', 'carPass', 'screamGirl', 'screamMan'] as const;
export const CAM_NAMES = ['static', 'drift', 'handheld', 'slowPush', 'pushIn', 'pullOut', 'panLeft', 'panRight', 'creep'] as const;

const b = z.boolean().optional();
const n01 = z.number().min(0).max(1).optional();
/** Per-kind params schemas (all optional, strict). */
export const SCENE_PARAMS: Record<SceneKind, z.ZodTypeAny> = {
  bedroom: z.object({ wardrobe: b, lampOn: b, dim: n01, moon: b, bedOccupied: b }).strict(),
  window: z.object({ moon: b, shut: b, creature: b, creatureAt: z.string().optional(), form: z.enum(['antlers', 'smooth', 'hollow']).optional() }).strict(),
  building: z.object({ lit: z.union([z.literal('none'), z.literal('all'), z.array(z.object({ col: z.number().int().min(0).max(4), row: z.number().int().min(0).max(9) }).strict())]).optional(), litWindow: z.object({ col: z.number().int().min(0).max(4), row: z.number().int().min(0).max(9) }).strict().optional(), cascade: b, rows: z.number().int().min(4).max(10).optional(), lightOffAt: z.string().optional() }).strict(),
  street: z.object({ tall: b, headTurn: z.number().min(0).max(90).optional() }).strict(),
  door: z.object({ light: z.enum(['none', 'slit', 'cone']).optional(), shadows: b, shadowsAt: z.string().optional(), peephole: z.enum(['dark', 'glow']).optional(), warm: n01, thumbTurn: z.number().min(0).max(90).optional(), coldWhite: b, ajar: n01, arm: b }).strict(),
  doorSide: z.object({ angle: z.number().min(10).max(60).optional(), coldWhite: b }).strict(),
  switch: z.object({ arm: b, on: b }).strict(),
  bathroom: z.object({ tubOccupied: b }).strict(),
  closet: z.object({ open: b, inside: b, knobGlow: b, label: z.string().max(40).optional() }).strict(),
  mirror: z.object({ text: z.string().min(1).max(24).optional(), ghost: b }).strict(),
  hallway: z.object({ grade: z.enum(['night', 'sepia', 'warm', 'cold']).optional(), doors: z.number().int().min(2).max(6).optional() }).strict(),
  elevator: z.object({ lightOn: b, floor: z.string().max(3).optional(), extra: z.string().max(3).optional(), open: b }).strict(),
  stairwell: z.object({ flicker: b, landing: z.string().max(3).optional() }).strict(),
  'phone.lock': z.object({}).strict(),
  'phone.thread': z.object({}).strict(),
  'phone.photo': z.object({ photo: z.string().max(40).optional(), crossfadeAt: z.string().optional(), nowTag: z.string().max(24).optional() }).strict(),
  face: z.object({ sweat: b, set: z.enum(['hall', 'bedroom', 'forest', 'cabin', 'car', 'kitchen', 'ward', 'bath', 'church', 'street', 'attic', 'plain']).optional(), peephole: b }).strict(),
  hand: z.object({}).strict(),
  split: z.object({}).strict(),
  black: z.object({}).strict(),
  lighthouse: z.object({ ship: b, shipLights: z.number().int().min(1).max(14).optional(), approach: b, shipHidesInLight: b, stairLight: b, lampOn: b }).strict(),
  lamproom: z.object({ handprint: b, handAt: z.string().optional(), hatch: z.enum(['lift', 'open']).optional(), outside: b, ship: b, shipLights: z.number().int().min(1).max(14).optional(), lampOn: b, slowing: b }).strict(),
  spiral: z.object({ below: b, belowAt: z.string().optional(), lampOn: b }).strict(),
  radio: z.object({ voice: b, static: n01, channel: z.string().max(8).optional(), lampOn: b }).strict(),
  logbook: z.object({ lines: z.array(z.string().min(1).max(26)).min(1).max(4), revealFrom: z.number().int().min(0).max(4).optional(), date: z.string().max(40).optional(), writeAt: z.string().optional(), lampOn: b }).strict(),
  gallery: z.object({ ship: b, shipLights: z.number().int().min(1).max(14).optional(), approach: b, turning: b, stern: z.string().max(16).optional(), sternAt: z.string().optional(), lampOn: b, slowing: b }).strict(),
  woods: z.object({ walk: b, walkDir: z.enum(['left', 'right']).optional(), creature: z.enum(['none', 'far', 'mid', 'near']).optional(), creatureX: n01, creatureAt: z.string().optional(), eyesOnly: b, cabin: b, cabinDark: b, fire: b, torch: b, form: z.enum(['antlers', 'smooth', 'hollow']).optional(), lean: n01, leanAt: z.string().optional(), tilt: z.number().min(-40).max(40).optional(), reachAt: z.string().optional(), mouthAt: z.string().optional() }).strict(),
  cabin: z.object({ peek: z.enum(['none', 'legs', 'face', 'hand']).optional(), peekAt: z.string().optional(), fire: b, fireOutAt: z.string().optional(), form: z.enum(['antlers', 'smooth', 'hollow']).optional(), tilt: z.number().min(-40).max(40).optional(), mouthAt: z.string().optional() }).strict(),
  looming: z.object({ setting: z.enum(['forest', 'room', 'road']).optional(), form: z.enum(['antlers', 'smooth', 'hollow']).optional(), lean: n01, leanAt: z.string().optional(), reachAt: z.string().optional(), mouthAt: z.string().optional(), ruler: b, tilt: z.number().min(-40).max(40).optional(), creatureAt: z.string().optional() }).strict(),
  tracks: z.object({ snow: b, count: z.number().int().min(2).max(6).optional(), fresh: b }).strict(),
  basement: z.object({ bulbOff: z.string().optional(), swing: b, flicker: b, furnace: b, her: b, herAt: z.string().optional() }).strict(),
  kitchen: z.object({ fridgeOpen: b, fridgeAt: z.string().optional(), outside: b, outsideAt: z.string().optional(), knife: b }).strict(),
  attic: z.object({ rocking: b, rockAt: z.string().optional(), her: b, herAt: z.string().optional(), hatchOpen: b }).strict(),
  ward: z.object({ curtain: z.enum(['open', 'shut', 'shadow']).optional(), shadowAt: z.string().optional(), flatline: z.string().optional(), flicker: b }).strict(),
  church: z.object({ candlesOut: z.string().optional(), her: b, herAt: z.string().optional() }).strict(),
  car: z.object({ mirror: b, mirrorAt: z.string().optional(), figureRoad: b, roadAt: z.string().optional(), rain: b, wipers: b, headlights: b }).strict(),
  nursery: z.object({ mobile: b, cribEmpty: b, nightlight: b, her: b, herAt: z.string().optional(), rocking: b, rockAt: z.string().optional() }).strict(),
  livingroom: z.object({ tv: z.enum(['on', 'static', 'off']).optional(), tvHer: b, tvAt: z.string().optional(), lampOn: b, sofa: b }).strict(),
};
