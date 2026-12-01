// Night architectural-viz short. One 3D street, a drone spline, a cellar cutaway,
// and a hard Part-1 card. Deterministic: every pose comes from the Remotion frame.
import React, { useMemo } from 'react';
import { AbsoluteFill, Audio, staticFile, useCurrentFrame, useVideoConfig } from 'remotion';
import { ThreeCanvas } from '@remotion/three';
import { useThree } from '@react-three/fiber';
import * as THREE from 'three';
import type { VizFocus, VizProps } from './types.ts';

const NAVY = '#070B1A';
const CREAM = '#F4F1EA';
const AMBER = '#E9A23B';
const MOON = '#d5e2ff';

// Locked cast. Part 2 uses the same bodies.
const HERO = { shirt: '#243044', pants: '#141820', skin: '#e4c2a4', hair: '#1a120c' };
const NEIGHBOUR = { shirt: '#8d3a3a', pants: '#3e4450', skin: '#e7c7aa', hair: '#2a2118' };

function rnd(seed: number) {
  let a = seed >>> 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function smooth(t: number) {
  const x = Math.min(1, Math.max(0, t));
  return x * x * (3 - 2 * x);
}

function paint(seed: number, base: string, lines: boolean): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = 256;
  c.height = 256;
  const g = c.getContext('2d')!;
  const r = rnd(seed);
  g.fillStyle = base;
  g.fillRect(0, 0, 256, 256);
  for (let i = 0; i < 700; i++) {
    const v = Math.floor(r() * 28) - 14;
    g.fillStyle = `rgba(${40 + v},${50 + v},${40 + v},0.35)`;
    g.fillRect(r() * 256, r() * 256, 2 + r() * 3, lines ? 2 : 5 + r() * 8);
  }
  if (lines) {
    g.strokeStyle = 'rgba(0,0,0,0.18)';
    for (let y = 8; y < 256; y += 14) {
      g.beginPath();
      g.moveTo(0, y);
      g.lineTo(256, y);
      g.stroke();
    }
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.colorSpace = THREE.SRGBColorSpace;
  return t;
}

function Person({
  position, rot = 0, shirt, pants, skin, hair, pose, frame,
}: {
  position: [number, number, number]; rot?: number; shirt: string; pants: string; skin: string; hair: string;
  pose: 'pour' | 'lean' | 'stand'; frame: number;
}) {
  // Characters on twos. Camera stays at full frame rate.
  const f = Math.floor(frame / 2);
  const step = Math.sin(f * 0.45) * (pose === 'stand' ? 0.35 : 0.08);
  const lean = pose === 'pour' ? 0.55 : pose === 'lean' ? -0.35 : 0;
  return (
    <group position={position} rotation={[0, rot, 0]}>
      <mesh position={[0, 0.02, 0]} rotation={[-Math.PI / 2, 0, 0]}>
        <circleGeometry args={[0.38, 16]} />
        <meshBasicMaterial color="#05070d" transparent opacity={0.45} />
      </mesh>
      <mesh position={[-0.1, 0.42, 0]} rotation={[step, 0, 0]} castShadow>
        <capsuleGeometry args={[0.07, 0.28, 3, 8]} />
        <meshStandardMaterial color={pants} roughness={0.8} />
      </mesh>
      <mesh position={[0.1, 0.42, 0]} rotation={[-step, 0, 0]} castShadow>
        <capsuleGeometry args={[0.07, 0.28, 3, 8]} />
        <meshStandardMaterial color={pants} roughness={0.8} />
      </mesh>
      <group position={[0, 0.95, 0]} rotation={[lean, 0, 0]}>
        <mesh castShadow>
          <capsuleGeometry args={[0.16, 0.42, 4, 10]} />
          <meshStandardMaterial color={shirt} roughness={0.72} />
        </mesh>
        <mesh position={[-0.22, 0.05, 0.05]} rotation={[0, 0, pose === 'pour' ? 1.1 : 0.4]} castShadow>
          <capsuleGeometry args={[0.05, 0.28, 3, 6]} />
          <meshStandardMaterial color={shirt} roughness={0.72} />
        </mesh>
        <mesh position={[0.22, 0.02, 0.08]} rotation={[pose === 'pour' ? 0.8 : 0.2, 0, -0.5]} castShadow>
          <capsuleGeometry args={[0.05, 0.28, 3, 6]} />
          <meshStandardMaterial color={shirt} roughness={0.72} />
        </mesh>
        <mesh position={[0, 0.48, 0]} castShadow>
          <sphereGeometry args={[0.16, 16, 14]} />
          <meshStandardMaterial color={skin} roughness={0.62} />
        </mesh>
        <mesh position={[0, 0.56, -0.02]}>
          <sphereGeometry args={[0.15, 14, 12]} />
          <meshStandardMaterial color={hair} roughness={0.85} />
        </mesh>
      </group>
    </group>
  );
}

function House({
  x, siding, cracked, cut, frame,
}: { x: number; siding: string; cracked: number; cut: number; frame: number }) {
  const flicker = 0.75 + 0.25 * (0.5 + 0.5 * Math.sin(frame * 0.7 + x));
  const wall = useMemo(() => paint(x * 10 + 3, siding, true), [siding, x]);
  wall.repeat.set(1.2, 1.4);
  const open = cut; // 0..1, front of the cellar slides away
  return (
    <group position={[x, 0, -1.6]}>
      <mesh position={[0, 1.7, 0]} castShadow receiveShadow>
        <boxGeometry args={[4.4, 3.2, 4.2]} />
        <meshStandardMaterial map={wall} roughness={0.86} />
      </mesh>
      <mesh position={[0, 3.55, 0]} rotation={[0, Math.PI / 4, 0]} castShadow>
        <coneGeometry args={[3.3, 1.3, 4]} />
        <meshStandardMaterial color="#2a2420" roughness={0.9} />
      </mesh>
      <mesh position={[0, 0.7, 2.2]}>
        <boxGeometry args={[2.2, 0.12, 1.1]} />
        <meshStandardMaterial color="#cfc6b8" roughness={0.7} />
      </mesh>
      {[-1.1, 1.1].map((wx) => (
        <mesh key={wx} position={[wx, 2.15, 2.12]}>
          <boxGeometry args={[0.7, 0.9, 0.06]} />
          <meshStandardMaterial color={AMBER} emissive={AMBER} emissiveIntensity={0.55 * flicker} />
        </mesh>
      ))}
      <mesh position={[0, 1.15, 2.14]}>
        <boxGeometry args={[0.7, 1.5, 0.08]} />
        <meshStandardMaterial color="#4a1c1c" roughness={0.6} />
      </mesh>
      {/* cellar, revealed as the soil face slides */}
      <group position={[0, -1.15, 0]}>
        <mesh receiveShadow>
          <boxGeometry args={[4.2, 2.1, 4]} />
          <meshStandardMaterial color="#6d6256" roughness={1} />
        </mesh>
        <mesh position={[0, 0, 2.02 * (1 - open * 0.15)]} visible={open < 0.85}>
          <boxGeometry args={[4.3, 2.2, 0.18]} />
          <meshStandardMaterial color="#5c5348" roughness={1} />
        </mesh>
        <mesh position={[1.7 + open * 2.4, 0, 0]}>
          <boxGeometry args={[0.35, 2.3, 4.3]} />
          <meshStandardMaterial color="#7a6a52" roughness={1} />
        </mesh>
        {/* soil strata */}
        <mesh position={[2.4 + open * 1.2, 0.35, 0]}>
          <boxGeometry args={[0.9, 0.45, 4]} />
          <meshStandardMaterial color="#3d4a32" roughness={1} />
        </mesh>
        <mesh position={[2.4 + open * 1.2, -0.15, 0]}>
          <boxGeometry args={[0.9, 0.5, 4]} />
          <meshStandardMaterial color="#8a7048" roughness={1} />
        </mesh>
        <mesh position={[2.4 + open * 1.2, -0.7, 0]}>
          <boxGeometry args={[0.9, 0.55, 4]} />
          <meshStandardMaterial color="#6a5a48" roughness={1} />
        </mesh>
      </group>
      {/* fracture shards on the neighbour once the payoff starts */}
      {cracked > 0 && [0, 1, 2, 3, 4].map((i) => {
        const k = cracked * (0.4 + i * 0.15);
        return (
          <mesh key={i} position={[1.8 + k * 0.8, 1.4 - i * 0.15, 2.2 + k]} rotation={[k, k * 0.4, i]}>
            <boxGeometry args={[0.7, 0.28, 0.12]} />
            <meshStandardMaterial color="#d9d3c8" roughness={0.8} />
          </mesh>
        );
      })}
    </group>
  );
}

function Spray({ frame, on }: { frame: number; on: number }) {
  const pts = useMemo(() => {
    const r = rnd(7);
    return new Array(70).fill(0).map(() => new THREE.Vector3((r() - 0.5) * 0.3, -r() * 0.2, (r() - 0.5) * 0.3));
  }, []);
  const geo = useMemo(() => new THREE.BufferGeometry().setFromPoints(pts), [pts]);
  const t = (frame % 18) / 18;
  return (
    <points geometry={geo} position={[-0.85, 1.15 - t * 0.55, 2.65]} scale={on}>
      <pointsMaterial color="#cfe6ff" size={0.045} transparent opacity={0.85 * on} depthWrite={false} />
    </points>
  );
}

function Motes({ frame }: { frame: number }) {
  const geo = useMemo(() => {
    const r = rnd(99);
    const arr = new Float32Array(180 * 3);
    for (let i = 0; i < 180; i++) {
      arr[i * 3] = (r() - 0.5) * 28;
      arr[i * 3 + 1] = r() * 6;
      arr[i * 3 + 2] = (r() - 0.5) * 22;
    }
    const g = new THREE.BufferGeometry();
    g.setAttribute('position', new THREE.BufferAttribute(arr, 3));
    return g;
  }, []);
  return (
    <points geometry={geo} position={[0, Math.sin(frame * 0.02) * 0.2, 0]}>
      <pointsMaterial color="#9eb0c8" size={0.035} transparent opacity={0.45} depthWrite={false} />
    </points>
  );
}

// Drone anchors, all outside the houses. The path flies the street, the fence, then down into the cellar.
const LOOK: Record<VizFocus, { pos: THREE.Vector3; at: THREE.Vector3 }> = {
  hook: { pos: new THREE.Vector3(2.4, 2.6, 8.4), at: new THREE.Vector3(-0.6, 1.0, 2.2) },
  street: { pos: new THREE.Vector3(5.5, 7.2, 13.5), at: new THREE.Vector3(2.2, 1.3, 0.5) },
  sceptic: { pos: new THREE.Vector3(5.2, 2.15, 7.4), at: new THREE.Vector3(7.4, 1.35, 2.4) },
  cutaway: { pos: new THREE.Vector3(5.4, 0.35, 2.4), at: new THREE.Vector3(0.6, -0.95, -1.6) },
  payoff: { pos: new THREE.Vector3(3.6, 4.4, 12.2), at: new THREE.Vector3(4.2, 1.1, 0.4) },
  end: { pos: new THREE.Vector3(2.2, 8.6, 16.5), at: new THREE.Vector3(3.2, 1.4, 0) },
};

function focusAt(phrases: VizProps['phrases'], t: number): { a: VizFocus; b: VizFocus; u: number } {
  if (!phrases.length) return { a: 'street', b: 'street', u: 0 };
  let i = 0;
  for (; i < phrases.length; i++) if (t < phrases[i].end) break;
  i = Math.min(i, phrases.length - 1);
  const cur = phrases[i];
  const next = phrases[Math.min(phrases.length - 1, i + 1)];
  const span = Math.max(0.001, cur.end - cur.start);
  const u = smooth((t - cur.start) / span);
  return { a: cur.focus, b: next.focus, u: i === phrases.length - 1 ? 0 : u * 0.85 };
}

function Rig({ phrases, duration, frame, fps }: { phrases: VizProps['phrases']; duration: number; frame: number; fps: number }) {
  const cam = useThree((s) => s.camera);
  const t = frame / fps;
  const { a, b, u } = focusAt(phrases, Math.min(t, duration));
  const A = LOOK[a], B = LOOK[b];
  const pos = A.pos.clone().lerp(B.pos, u);
  const at = A.at.clone().lerp(B.at, u);
  // Handheld drift so a held shot never freezes.
  pos.x += Math.sin(frame / 17) * 0.045;
  pos.y += Math.sin(frame / 23) * 0.03;
  cam.position.copy(pos);
  cam.lookAt(at);
  if ((cam as THREE.PerspectiveCamera).fov) {
    const pc = cam as THREE.PerspectiveCamera;
    // Fast linear push in the first 1.5s, then a slow breathe.
    const hook = t < 1.5 ? 48 - (t / 1.5) * 10 : 38 + Math.sin(frame / 40) * 0.4;
    if (Math.abs(pc.fov - hook) > 0.05) { pc.fov = hook; pc.updateProjectionMatrix(); }
  }
  return null;
}

function World({ frame, cut, cracked, hose }: { frame: number; cut: number; cracked: number; hose: number }) {
  const grass = useMemo(() => {
    const t = paint(4, '#1d4630', false);
    t.repeat.set(10, 10);
    return t;
  }, []);
  const road = useMemo(() => paint(11, '#3a4046', false), []);
  const waterY = -1.85 + cut * 0.7 + Math.sin(frame / 10) * 0.02;
  return (
    <>
      <color attach="background" args={['#0c1730']} />
      <fogExp2 attach="fog" args={['#0c1730', 0.032]} />
      <hemisphereLight args={['#8ea6cc', '#14110c', 0.38]} />
      <directionalLight position={[14, 22, 10]} intensity={1.55} color={MOON} castShadow shadow-mapSize-width={512} shadow-mapSize-height={512} shadow-bias={-0.0004} />
      <pointLight position={[0.2, 2.4, 2.8]} intensity={1.4} color={AMBER} distance={8} />
      <pointLight position={[8.2, 2.4, 2.4]} intensity={0.8} color={'#ffb089'} distance={7} />
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[2, 0, 1]} receiveShadow>
        <planeGeometry args={[48, 40]} />
        <meshStandardMaterial map={grass} roughness={1} />
      </mesh>
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[2, 0.01, 8]}>
        <planeGeometry args={[40, 6]} />
        <meshStandardMaterial map={road} roughness={0.95} />
      </mesh>
      <House x={0} siding="#e7e1d6" cracked={0} cut={cut} frame={frame} />
      <House x={8.2} siding="#c5d0dc" cracked={cracked} cut={0} frame={frame} />
      {/* fence between the yards */}
      {Array.from({ length: 10 }, (_, i) => (
        <mesh key={i} position={[3.2 + i * 0.42, 0.45, 3.5]} castShadow>
          <boxGeometry args={[0.06, 0.9, 0.06]} />
          <meshStandardMaterial color="#f2efe8" roughness={0.6} />
        </mesh>
      ))}
      <mesh position={[5.1, 0.85, 3.5]}>
        <boxGeometry args={[4.3, 0.08, 0.08]} />
        <meshStandardMaterial color="#f2efe8" />
      </mesh>
      {/* well the hero is filling, in front of the cellar window */}
      <mesh position={[-1.15, 0.35, 2.55]}>
        <cylinderGeometry args={[0.42, 0.48, 0.7, 12]} />
        <meshStandardMaterial color="#6e655c" roughness={0.9} />
      </mesh>
      <mesh position={[-0.55, 0.82, 2.85]} rotation={[0.15, 0, 0.85]}>
        <cylinderGeometry args={[0.04, 0.04, 1.8, 6]} />
        <meshStandardMaterial color="#1d4c86" />
      </mesh>
      <Spray frame={frame} on={hose} />
      {/* rising cellar water */}
      <mesh position={[0, waterY, -1.6]}>
        <boxGeometry args={[3.6, 0.12, 3.4]} />
        <meshStandardMaterial color="#1c4c66" transparent opacity={0.78} roughness={0.2} metalness={0.1} />
      </mesh>
      {/* tin can analogy, crushed as the cutaway explains the empty wall */}
      <mesh position={[1.6, -0.55, -1.2]} scale={[1, 1 - cut * 0.72, 1]}>
        <cylinderGeometry args={[0.16, 0.16, 0.38, 10]} />
        <meshStandardMaterial color="#b9c0c6" metalness={0.6} roughness={0.35} />
      </mesh>
      <Person position={[-0.7, 0, 2.7]} rot={-0.5} {...HERO} pose="pour" frame={frame} />
      <Person position={[7.15, 0, 3.05]} rot={2.5} {...NEIGHBOUR} pose="lean" frame={frame} />
      {/* trees */}
      {[[-6, -3], [-4, 4], [13, -2], [14, 3], [3, -6], [-2, -7]].map(([tx, tz], i) => (
        <group key={i} position={[tx, 0, tz]}>
          <mesh position={[0, 0.8, 0]}>
            <cylinderGeometry args={[0.12, 0.16, 1.6, 6]} />
            <meshStandardMaterial color="#3a2a1c" />
          </mesh>
          <mesh position={[0, 2.1, 0]}>
            <sphereGeometry args={[0.9, 10, 8]} />
            <meshStandardMaterial color={i % 2 ? '#1e4a30' : '#163c28'} roughness={1} />
          </mesh>
        </group>
      ))}
      <Motes frame={frame} />
    </>
  );
}

function Captions({ phrases, t }: { phrases: VizProps['phrases']; t: number }) {
  const line = phrases.find((p) => t >= p.start && t < p.end - 0.04);
  if (!line) return null;
  const age = t - line.start;
  const pop = age < 0.12 ? 0.94 + (age / 0.12) * 0.06 : 1;
  const size = line.text.length > 48 ? 44 : line.text.length > 32 ? 52 : 60;
  return (
    <div style={{
      position: 'absolute', left: '8%', width: '84%', bottom: '16%',
      transform: `translateY(0) scale(${pop})`, transformOrigin: '50% 100%',
      textAlign: 'center', color: '#fff', fontFamily: 'Arial, Helvetica, sans-serif',
      fontWeight: 700, fontSize: size, lineHeight: 1.12, letterSpacing: '-0.01em',
      WebkitTextStroke: '7px #000', paintOrder: 'stroke fill',
      textShadow: '0 4px 0 #000',
    } as React.CSSProperties}>{line.text}</div>
  );
}

export const NightViz: React.FC<VizProps> = (props) => {
  const frame = useCurrentFrame();
  const { fps, width, height, durationInFrames } = useVideoConfig();
  const t = frame / fps;
  const phrases = props.phrases ?? [];
  const focus = focusAt(phrases, t).a;
  const rise = (name: VizFocus, attack: number) => {
    const p = phrases.find((x) => x.focus === name);
    return p ? smooth((t - p.start) / attack) : 0;
  };
  const cutClamped = Math.max(rise('cutaway', 1.1) * 0.85, focus === 'payoff' ? 0.25 : 0);
  const cracked = rise('payoff', 0.7);
  const hose = focus === 'hook' ? 1 : 0.12;
  const scare = phrases.some((p) => p.sfx === 'crack' && t >= p.start && t < p.start + 0.12);
  const endAt = Math.max(0, (props.duration || durationInFrames / fps) - 2.3);
  const showEnd = props.endCard && props.part === 1 && t >= endAt;
  return (
    <AbsoluteFill style={{ background: NAVY, fontFamily: 'Arial, Helvetica, sans-serif' }}>
      <ThreeCanvas
        width={width}
        height={height}
        dpr={1}
        gl={{ antialias: true, alpha: false, powerPreference: 'low-power' }}
        camera={{ fov: 40, position: [1.2, 1.4, 4], near: 0.08, far: 80 }}
        shadows
      >
        <Rig phrases={phrases} duration={props.duration} frame={frame} fps={fps} />
        <World frame={frame} cut={cutClamped} cracked={cracked} hose={hose} />
      </ThreeCanvas>
      {props.audio ? <Audio src={staticFile(props.audio)} /> : null}
      <div style={{ position: 'absolute', top: 54, right: 48, color: CREAM, opacity: 0.8, fontWeight: 700, letterSpacing: '0.18em', fontSize: 22 }}>HUSHFLOOR</div>
      <div style={{ position: 'absolute', top: 88, right: 48, color: AMBER, letterSpacing: '0.14em', fontSize: 14 }}>{props.place}</div>
      {!showEnd && <Captions phrases={phrases} t={t} />}
      {scare && <div style={{ position: 'absolute', inset: 0, background: '#fff', opacity: 0.55 }} />}
      {showEnd && (
        <div style={{ position: 'absolute', inset: 0, background: 'rgba(7,11,26,0.45)', display: 'flex', flexDirection: 'column', alignItems: 'center', justifyContent: 'center', gap: 18 }}>
          <div style={{ color: CREAM, fontWeight: 800, fontSize: 42, letterSpacing: '0.12em' }}>{props.title}</div>
          <div style={{ color: '#fff', fontWeight: 900, fontSize: 64, letterSpacing: '0.04em', WebkitTextStroke: '6px #000', paintOrder: 'stroke fill' } as React.CSSProperties}>FOLLOW FOR PART 2</div>
          <div style={{ width: 72, height: 6, background: AMBER }} />
        </div>
      )}
    </AbsoluteFill>
  );
};
