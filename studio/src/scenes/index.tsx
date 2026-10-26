import React from 'react';
import type { SceneCtx } from './ctx.ts';
import type { SceneKind } from '../schema/catalog.ts';
import { Bedroom, WindowScene, Building, Street } from './Exterior.tsx';
import { Door, DoorSide, Switch, Closet } from './Door.tsx';
import { Bathroom, Mirror, Hallway, Elevator, Stairwell, FaceScene, Hand, Black } from './Interior.tsx';
import { LighthouseScene, LampRoom, SpiralStairs, RadioDesk, Logbook, Gallery } from './Lighthouse.tsx';
import { Woods, Cabin, Looming, Tracks } from './Creature.tsx';
import { Basement, Kitchen, Attic, Ward, Church, CarInterior, Nursery, LivingRoom } from './Horror.tsx';
import { FaceV3 } from './FaceV3.tsx';
import { PhoneLock, PhoneThread, PhonePhoto, Split } from './PhoneScenes.tsx';

export const SCENES: Record<SceneKind, React.FC<{ ctx: SceneCtx }>> = {
  bedroom: Bedroom, window: WindowScene, building: Building, street: Street,
  door: Door, doorSide: DoorSide, switch: Switch, bathroom: Bathroom, closet: Closet, mirror: Mirror,
  hallway: Hallway, elevator: Elevator, stairwell: Stairwell,
  'phone.lock': PhoneLock, 'phone.thread': PhoneThread, 'phone.photo': PhonePhoto,
  face: FaceV3, hand: Hand, split: Split, black: Black,
  lighthouse: LighthouseScene, lamproom: LampRoom, spiral: SpiralStairs, radio: RadioDesk, logbook: Logbook, gallery: Gallery,
  woods: Woods, cabin: Cabin, looming: Looming, tracks: Tracks,
  basement: Basement, kitchen: Kitchen, attic: Attic, ward: Ward, church: Church, car: CarInterior, nursery: Nursery, livingroom: LivingRoom,
};

/** Tension beats get a heavier vignette. */
export function vignetteFor(kind: string, hasRuleOrKnock: boolean): number {
  if (kind === 'black' || hasRuleOrKnock) return 0.6;
  if (kind.startsWith('phone.')) return 0.38;
  return 0.42;
}
