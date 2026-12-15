import { useMemo, useRef } from 'react';
import { useFrame } from '@react-three/fiber';
import * as THREE from 'three';
import type { SkillAnimationType } from '../data/gameData';

export interface ActiveVfxEvent {
  id: string;
  type: SkillAnimationType;
  from: [number, number, number];
  targets: Array<[number, number, number]>;
  color: string;
  createdAt: number;
  impactDelayMs: number;
  durationMs: number;
}

// ============================================================================
// Shared Module-Level Geometries (zero per-attack allocations -> 60 FPS!)
// ============================================================================
const GEO_SLASH_ARC = new THREE.RingGeometry(0.42, 0.96, 18, 1, 0, Math.PI * 1.15);
const GEO_TORUS_SHOCKWAVE = new THREE.TorusGeometry(0.7, 0.085, 8, 28);
const GEO_RUNE_RING_OUTER = new THREE.RingGeometry(0.68, 0.86, 24);
const GEO_RUNE_RING_INNER = new THREE.RingGeometry(0.38, 0.46, 6);
const GEO_SPHERE_ORB = new THREE.SphereGeometry(0.24, 14, 14);
const GEO_SPHERE_SPARK = new THREE.OctahedronGeometry(0.085, 0);
const GEO_SPHERE_TRAIL = new THREE.SphereGeometry(0.06, 8, 8);
const GEO_ARROW_SHAFT = new THREE.CylinderGeometry(0.022, 0.022, 0.72, 6);
const GEO_ARROW_TIP = new THREE.ConeGeometry(0.068, 0.2, 5);
const GEO_PILLAR_OUTER = new THREE.CylinderGeometry(0.48, 0.58, 6.2, 14, 1, true);
const GEO_PILLAR_CORE = new THREE.CylinderGeometry(0.16, 0.22, 6.2, 10, 1, true);
const GEO_LIGHT_COLUMN = new THREE.CylinderGeometry(0.62, 0.68, 3.2, 16, 1, true);
const GEO_SHIELD_SPHERE = new THREE.SphereGeometry(0.95, 16, 16);
const GEO_GROUND_FLASH = new THREE.CircleGeometry(0.45, 16);

// ============================================================================
// 1. MELEE SLASH: Rotating 3D luminous crescent half-moon + impact sparks
// ============================================================================
function MeleeSlashVfx({ vfx }: { vfx: ActiveVfxEvent }) {
  const arcRef = useRef<THREE.Mesh>(null);
  const arcMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const sparksRef = useRef<THREE.Group>(null);

  const target = vfx.targets[0] ?? vfx.from;
  const dir = target[0] >= vfx.from[0] ? 1 : -1;

  const sparkSeeds = useMemo(
    () =>
      Array.from({ length: 10 }, (_, i) => {
        const ang = (i / 10) * Math.PI * 2 + Math.random() * 0.4;
        return {
          vx: Math.cos(ang) * (1.8 + Math.random() * 1.6),
          vy: 1.0 + Math.random() * 1.8,
          vz: Math.sin(ang) * (1.8 + Math.random() * 1.6),
        };
      }),
    []
  );

  useFrame(() => {
    const elapsed = performance.now() - vfx.createdAt;
    const afterImpact = elapsed - vfx.impactDelayMs;

    if (arcRef.current && arcMatRef.current) {
      if (afterImpact < -30 || afterImpact > 360) {
        arcRef.current.visible = false;
      } else {
        arcRef.current.visible = true;
        const p = Math.max(0, Math.min(1, (afterImpact + 30) / 360));
        // Rapid crescent sweep rotation + crisp fade-out
        arcRef.current.rotation.z = dir * (-1.35 + p * 2.55);
        arcRef.current.scale.setScalar(0.85 + p * 0.55);
        arcMatRef.current.opacity = Math.max(0, (1 - p) * 0.95);
      }
    }

    if (sparksRef.current) {
      if (afterImpact < 0) {
        sparksRef.current.visible = false;
      } else {
        sparksRef.current.visible = true;
        const tSec = afterImpact / 1000;
        const p = Math.min(1, afterImpact / 420);
        sparksRef.current.children.forEach((child, idx) => {
          const s = sparkSeeds[idx];
          child.position.set(
            s.vx * tSec,
            s.vy * tSec - 2.6 * tSec * tSec,
            s.vz * tSec
          );
          child.scale.setScalar(Math.max(0.001, 1 - p));
        });
      }
    }
  });

  return (
    <group position={[target[0], target[1] + 1.05, target[2]]}>
      <mesh
        ref={arcRef}
        geometry={GEO_SLASH_ARC}
        rotation={[0.42, dir > 0 ? 0.35 : -0.35, 0]}
        visible={false}
      >
        <meshBasicMaterial
          ref={arcMatRef}
          color={vfx.color}
          transparent
          opacity={0.95}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      <group ref={sparksRef} visible={false}>
        {sparkSeeds.map((_, i) => (
          <mesh key={i} geometry={GEO_SPHERE_SPARK}>
            <meshBasicMaterial
              color={vfx.color}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}

// ============================================================================
// 2. HEAVY SLAM: Expanding 3D Shockwave Torus Ring on floor + debris sparks
// ============================================================================
function HeavySlamVfx({ vfx }: { vfx: ActiveVfxEvent }) {
  const torusRef = useRef<THREE.Mesh>(null);
  const torusMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const ringMatRef = useRef<THREE.MeshBasicMaterial>(null);
  const debrisRef = useRef<THREE.Group>(null);

  const target = vfx.targets[0] ?? vfx.from;

  const debrisSeeds = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const ang = (i / 14) * Math.PI * 2;
        const spd = 2.0 + Math.random() * 2.2;
        return {
          vx: Math.cos(ang) * spd,
          vy: 1.8 + Math.random() * 2.0,
          vz: Math.sin(ang) * spd,
        };
      }),
    []
  );

  useFrame(() => {
    const elapsed = performance.now() - vfx.createdAt;
    const afterImpact = elapsed - vfx.impactDelayMs;

    if (afterImpact < 0) {
      if (torusRef.current) torusRef.current.visible = false;
      if (ringRef.current) ringRef.current.visible = false;
      if (debrisRef.current) debrisRef.current.visible = false;
      return;
    }

    const p = Math.min(1, afterImpact / 460);

    if (torusRef.current && torusMatRef.current) {
      torusRef.current.visible = p < 1;
      const sc = 0.25 + p * 2.9;
      torusRef.current.scale.set(sc, sc, Math.max(0.2, 1.1 - p * 0.8));
      torusMatRef.current.opacity = Math.max(0, (1 - p) * 0.92);
    }

    if (ringRef.current && ringMatRef.current) {
      ringRef.current.visible = p < 0.8;
      const p2 = Math.min(1, afterImpact / 320);
      ringRef.current.scale.setScalar(0.35 + p2 * 2.1);
      ringMatRef.current.opacity = Math.max(0, (1 - p2) * 0.65);
    }

    if (debrisRef.current) {
      debrisRef.current.visible = p < 1;
      const tSec = afterImpact / 1000;
      debrisRef.current.children.forEach((child, idx) => {
        const s = debrisSeeds[idx];
        child.position.set(
          s.vx * tSec,
          Math.max(0.05, s.vy * tSec - 4.8 * tSec * tSec),
          s.vz * tSec
        );
        child.rotation.x += 0.2;
        child.scale.setScalar(Math.max(0.001, 1 - p));
      });
    }
  });

  return (
    <group position={[target[0], 0.08, target[2]]}>
      <mesh
        ref={torusRef}
        geometry={GEO_TORUS_SHOCKWAVE}
        rotation={[Math.PI / 2, 0, 0]}
        visible={false}
      >
        <meshBasicMaterial
          ref={torusMatRef}
          color={vfx.color}
          transparent
          opacity={0.9}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      <mesh
        ref={ringRef}
        geometry={GEO_RUNE_RING_OUTER}
        rotation={[-Math.PI / 2, 0, 0]}
        visible={false}
      >
        <meshBasicMaterial
          ref={ringMatRef}
          color="#ffffff"
          transparent
          opacity={0.65}
          side={THREE.DoubleSide}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </mesh>
      <group ref={debrisRef} visible={false}>
        {debrisSeeds.map((_, i) => (
          <mesh key={i} geometry={GEO_SPHERE_SPARK}>
            <meshBasicMaterial
              color={i % 2 === 0 ? vfx.color : '#fef08a'}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}

// ============================================================================
// 3. ARROW SHOT: Stylized 3D arrow traveling in fast parabolic arc + glowing trail
// ============================================================================
function ArrowShotVfx({ vfx }: { vfx: ActiveVfxEvent }) {
  const arrowRef = useRef<THREE.Group>(null);
  const trailRef = useRef<THREE.Group>(null);
  const burstRef = useRef<THREE.Group>(null);

  const startPos = useMemo(
    () => new THREE.Vector3(vfx.from[0] + (vfx.targets[0][0] >= vfx.from[0] ? 0.55 : -0.55), vfx.from[1] + 1.05, vfx.from[2]),
    [vfx.from, vfx.targets]
  );
  const endPos = useMemo(
    () => new THREE.Vector3(vfx.targets[0][0], vfx.targets[0][1] + 0.95, vfx.targets[0][2]),
    [vfx.targets]
  );
  const tmpPos = useMemo(() => new THREE.Vector3(), []);
  const tmpNext = useMemo(() => new THREE.Vector3(), []);
  const tmpDir = useMemo(() => new THREE.Vector3(), []);
  const upAxis = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const tmpQuat = useMemo(() => new THREE.Quaternion(), []);

  const launchStartMs = 190;
  const flightMs = Math.max(120, vfx.impactDelayMs - launchStartMs);

  const evalArc = (u: number, out: THREE.Vector3) => {
    out.lerpVectors(startPos, endPos, u);
    out.y += Math.sin(u * Math.PI) * 0.72;
    return out;
  };

  useFrame(() => {
    const elapsed = performance.now() - vfx.createdAt;
    const inFlight = elapsed >= launchStartMs && elapsed <= vfx.impactDelayMs + 40;

    if (arrowRef.current) {
      if (!inFlight) {
        arrowRef.current.visible = false;
      } else {
        arrowRef.current.visible = true;
        const u = Math.min(1, (elapsed - launchStartMs) / flightMs);
        evalArc(u, tmpPos);
        evalArc(Math.min(1, u + 0.04), tmpNext);
        arrowRef.current.position.copy(tmpPos);
        tmpDir.subVectors(tmpNext, tmpPos).normalize();
        if (tmpDir.lengthSq() > 0.0001) {
          tmpQuat.setFromUnitVectors(upAxis, tmpDir);
          arrowRef.current.quaternion.copy(tmpQuat);
        }
      }
    }

    if (trailRef.current) {
      if (!inFlight) {
        trailRef.current.visible = false;
      } else {
        trailRef.current.visible = true;
        const u = Math.min(1, (elapsed - launchStartMs) / flightMs);
        trailRef.current.children.forEach((child, idx) => {
          const tu = Math.max(0, u - (idx + 1) * 0.075);
          evalArc(tu, tmpPos);
          child.position.copy(tmpPos);
          child.scale.setScalar(Math.max(0.01, (1 - idx * 0.16) * (u > 0.05 ? 1 : 0)));
        });
      }
    }

    if (burstRef.current) {
      const afterImpact = elapsed - vfx.impactDelayMs;
      if (afterImpact < 0 || afterImpact > 320) {
        burstRef.current.visible = false;
      } else {
        burstRef.current.visible = true;
        const p = afterImpact / 320;
        burstRef.current.scale.setScalar(0.4 + p * 1.4);
        burstRef.current.rotation.z += 0.12;
      }
    }
  });

  return (
    <group>
      <group ref={arrowRef} visible={false}>
        <mesh geometry={GEO_ARROW_SHAFT}>
          <meshStandardMaterial color="#854d0e" roughness={0.6} />
        </mesh>
        <mesh geometry={GEO_ARROW_TIP} position={[0, 0.42, 0]}>
          <meshBasicMaterial color={vfx.color} />
        </mesh>
      </group>
      <group ref={trailRef} visible={false}>
        {[0, 1, 2, 3, 4].map((i) => (
          <mesh key={i} geometry={GEO_SPHERE_TRAIL}>
            <meshBasicMaterial
              color={vfx.color}
              transparent
              opacity={0.75 - i * 0.13}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>
      <group ref={burstRef} position={endPos} visible={false}>
        <mesh geometry={GEO_SLASH_ARC}>
          <meshBasicMaterial
            color={vfx.color}
            transparent
            opacity={0.75}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      </group>
    </group>
  );
}

// ============================================================================
// 4. ARROW RAIN: 6 diagonal arrows raining down on enemy group + ground flashes
// ============================================================================
function ArrowRainVfx({ vfx }: { vfx: ActiveVfxEvent }) {
  const arrowsRef = useRef<THREE.Group>(null);
  const flashesRef = useRef<THREE.Group>(null);

  const arrowSpecs = useMemo(() => {
    const count = 6;
    const baseTargets = vfx.targets.length > 0 ? vfx.targets : [[2.4, 0, 0] as [number, number, number]];
    return Array.from({ length: count }, (_, i) => {
      const t = baseTargets[i % baseTargets.length];
      const ox = (Math.random() - 0.5) * 0.85;
      const oz = (Math.random() - 0.5) * 0.85;
      const end = new THREE.Vector3(t[0] + ox, 0.15, t[2] + oz);
      const start = new THREE.Vector3(end.x - 1.9, 5.4 + (i % 3) * 0.5, end.z - 0.35);
      return {
        start,
        end,
        delayMs: 180 + i * 48,
        fallMs: 260,
      };
    });
  }, [vfx.targets]);

  const upAxis = useMemo(() => new THREE.Vector3(0, 1, 0), []);
  const tmpDir = useMemo(() => new THREE.Vector3(), []);
  const tmpQuat = useMemo(() => new THREE.Quaternion(), []);

  useFrame(() => {
    const elapsed = performance.now() - vfx.createdAt;

    if (arrowsRef.current) {
      arrowsRef.current.children.forEach((child, idx) => {
        const spec = arrowSpecs[idx];
        const localT = elapsed - spec.delayMs;
        if (localT < 0 || localT > spec.fallMs + 140) {
          child.visible = false;
        } else {
          child.visible = true;
          const u = Math.min(1, localT / spec.fallMs);
          child.position.lerpVectors(spec.start, spec.end, u);
          tmpDir.subVectors(spec.end, spec.start).normalize();
          tmpQuat.setFromUnitVectors(upAxis, tmpDir);
          child.quaternion.copy(tmpQuat);
        }
      });
    }

    if (flashesRef.current) {
      flashesRef.current.children.forEach((child, idx) => {
        const spec = arrowSpecs[idx];
        const hitElapsed = elapsed - (spec.delayMs + spec.fallMs);
        if (hitElapsed < 0 || hitElapsed > 280) {
          child.visible = false;
        } else {
          child.visible = true;
          const p = hitElapsed / 280;
          child.scale.setScalar(0.35 + p * 1.5);
          const mesh = child as THREE.Mesh;
          const mat = mesh.material as THREE.MeshBasicMaterial;
          mat.opacity = Math.max(0, (1 - p) * 0.85);
        }
      });
    }
  });

  return (
    <group>
      <group ref={arrowsRef}>
        {arrowSpecs.map((_, i) => (
          <group key={i} visible={false}>
            <mesh geometry={GEO_ARROW_SHAFT}>
              <meshBasicMaterial color={vfx.color} />
            </mesh>
            <mesh geometry={GEO_ARROW_TIP} position={[0, 0.42, 0]}>
              <meshBasicMaterial color="#ffffff" />
            </mesh>
          </group>
        ))}
      </group>
      <group ref={flashesRef}>
        {arrowSpecs.map((spec, i) => (
          <mesh
            key={i}
            geometry={GEO_GROUND_FLASH}
            position={[spec.end.x, 0.07, spec.end.z]}
            rotation={[-Math.PI / 2, 0, 0]}
            visible={false}
          >
            <meshBasicMaterial
              color={vfx.color}
              transparent
              opacity={0.85}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}

// ============================================================================
// 5. MAGIC BOLT: Spinning runic floor ring + orb with orbiting sparks + burst
// ============================================================================
function MagicBoltVfx({ vfx }: { vfx: ActiveVfxEvent }) {
  const runeRef = useRef<THREE.Group>(null);
  const orbGroupRef = useRef<THREE.Group>(null);
  const orbitsRef = useRef<THREE.Group>(null);
  const burstRef = useRef<THREE.Group>(null);

  const startPos = useMemo(
    () => new THREE.Vector3(vfx.from[0], vfx.from[1] + 1.15, vfx.from[2]),
    [vfx.from]
  );
  const endPos = useMemo(
    () => new THREE.Vector3(vfx.targets[0][0], vfx.targets[0][1] + 1.0, vfx.targets[0][2]),
    [vfx.targets]
  );

  const burstSeeds = useMemo(
    () =>
      Array.from({ length: 14 }, (_, i) => {
        const th = (i / 14) * Math.PI * 2;
        const phi = (Math.random() - 0.3) * Math.PI * 0.7;
        const spd = 2.0 + Math.random() * 1.9;
        return {
          vx: Math.cos(th) * Math.cos(phi) * spd,
          vy: Math.sin(phi) * spd + 1.1,
          vz: Math.sin(th) * Math.cos(phi) * spd,
        };
      }),
    []
  );

  const launchMs = 210;
  const flightMs = Math.max(140, vfx.impactDelayMs - launchMs);

  useFrame((_, delta) => {
    const elapsed = performance.now() - vfx.createdAt;

    // Rotating runic floor circle beneath caster
    if (runeRef.current) {
      const p = Math.min(1, elapsed / (vfx.durationMs * 0.8));
      runeRef.current.visible = p < 1;
      runeRef.current.rotation.y += delta * 3.8;
      const sc = p < 0.2 ? p / 0.2 : 1 - Math.max(0, p - 0.65) / 0.35;
      runeRef.current.scale.setScalar(Math.max(0.001, sc));
    }

    // Flying spherical projectile + 3 orbiting spark particles
    if (orbGroupRef.current && orbitsRef.current) {
      if (elapsed < launchMs || elapsed > vfx.impactDelayMs) {
        orbGroupRef.current.visible = false;
      } else {
        orbGroupRef.current.visible = true;
        const u = Math.min(1, (elapsed - launchMs) / flightMs);
        orbGroupRef.current.position.lerpVectors(startPos, endPos, u);
        orbGroupRef.current.position.y += Math.sin(u * Math.PI) * 0.35;
        orbitsRef.current.rotation.z += delta * 14;
        orbitsRef.current.rotation.x += delta * 10;
      }
    }

    // Spark explosion upon impact
    if (burstRef.current) {
      const afterImpact = elapsed - vfx.impactDelayMs;
      if (afterImpact < 0 || afterImpact > 420) {
        burstRef.current.visible = false;
      } else {
        burstRef.current.visible = true;
        const tSec = afterImpact / 1000;
        const p = afterImpact / 420;
        burstRef.current.children.forEach((child, idx) => {
          const s = burstSeeds[idx];
          child.position.set(
            s.vx * tSec,
            s.vy * tSec - 2.8 * tSec * tSec,
            s.vz * tSec
          );
          child.scale.setScalar(Math.max(0.001, 1 - p));
        });
      }
    }
  });

  return (
    <group>
      {/* Runic ring under caster */}
      <group ref={runeRef} position={[vfx.from[0], 0.06, vfx.from[2]]}>
        <mesh geometry={GEO_RUNE_RING_OUTER} rotation={[-Math.PI / 2, 0, 0]}>
          <meshBasicMaterial
            color={vfx.color}
            transparent
            opacity={0.85}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
        <mesh geometry={GEO_RUNE_RING_INNER} rotation={[-Math.PI / 2, 0, 0]}>
          <meshBasicMaterial
            color="#ffffff"
            transparent
            opacity={0.75}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* Flying arcane orb + orbiting sparks */}
      <group ref={orbGroupRef} visible={false}>
        <mesh geometry={GEO_SPHERE_ORB}>
          <meshBasicMaterial
            color={vfx.color}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
        <group ref={orbitsRef}>
          {[0, 1, 2].map((i) => {
            const a = (i / 3) * Math.PI * 2;
            return (
              <mesh
                key={i}
                geometry={GEO_SPHERE_SPARK}
                position={[Math.cos(a) * 0.42, Math.sin(a) * 0.42, 0]}
              >
                <meshBasicMaterial
                  color="#ffffff"
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                />
              </mesh>
            );
          })}
        </group>
      </group>

      {/* Impact burst sparks */}
      <group ref={burstRef} position={endPos} visible={false}>
        {burstSeeds.map((_, i) => (
          <mesh key={i} geometry={GEO_SPHERE_SPARK}>
            <meshBasicMaterial
              color={i % 2 === 0 ? vfx.color : '#ffffff'}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>
    </group>
  );
}

// ============================================================================
// 6. MAGIC AOE: Caster runic circle + vertical energy pillars/bolts on all targets
// ============================================================================
function MagicAoeVfx({ vfx }: { vfx: ActiveVfxEvent }) {
  const runeRef = useRef<THREE.Group>(null);
  const pillarsRef = useRef<THREE.Group>(null);

  useFrame((_, delta) => {
    const elapsed = performance.now() - vfx.createdAt;

    if (runeRef.current) {
      const p = Math.min(1, elapsed / (vfx.durationMs * 0.85));
      runeRef.current.visible = p < 1;
      runeRef.current.rotation.y += delta * 4.5;
      const sc = p < 0.2 ? p / 0.2 : 1 - Math.max(0, p - 0.7) / 0.3;
      runeRef.current.scale.setScalar(Math.max(0.001, sc * 1.15));
    }

    if (pillarsRef.current) {
      const strikeStart = vfx.impactDelayMs - 140;
      const strikeElapsed = elapsed - strikeStart;
      if (strikeElapsed < 0 || strikeElapsed > 520) {
        pillarsRef.current.visible = false;
      } else {
        pillarsRef.current.visible = true;
        const p = strikeElapsed / 520;
        const widthScale = p < 0.22 ? 0.2 + (p / 0.22) * 1.05 : Math.max(0.01, 1.25 - (p - 0.22) * 1.55);
        pillarsRef.current.children.forEach((pillarGroup) => {
          pillarGroup.scale.set(widthScale, 1, widthScale);
          pillarGroup.rotation.y += delta * 6.5;
        });
      }
    }
  });

  return (
    <group>
      {/* Caster runic ring */}
      <group ref={runeRef} position={[vfx.from[0], 0.06, vfx.from[2]]}>
        <mesh geometry={GEO_RUNE_RING_OUTER} rotation={[-Math.PI / 2, 0, 0]}>
          <meshBasicMaterial
            color={vfx.color}
            transparent
            opacity={0.9}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
        <mesh geometry={GEO_RUNE_RING_INNER} rotation={[-Math.PI / 2, 0, 0]}>
          <meshBasicMaterial
            color="#ffffff"
            transparent
            opacity={0.85}
            side={THREE.DoubleSide}
            blending={THREE.AdditiveBlending}
            depthWrite={false}
          />
        </mesh>
      </group>

      {/* Vertical energy pillars hitting every target simultaneously */}
      <group ref={pillarsRef} visible={false}>
        {vfx.targets.map((pos, idx) => (
          <group key={idx} position={[pos[0], 0, pos[2]]}>
            <mesh geometry={GEO_PILLAR_OUTER} position={[0, 3.1, 0]}>
              <meshBasicMaterial
                color={vfx.color}
                transparent
                opacity={0.55}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>
            <mesh geometry={GEO_PILLAR_CORE} position={[0, 3.1, 0]}>
              <meshBasicMaterial
                color="#ffffff"
                transparent
                opacity={0.9}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>
            <mesh
              geometry={GEO_RUNE_RING_OUTER}
              position={[0, 0.08, 0]}
              rotation={[-Math.PI / 2, 0, 0]}
            >
              <meshBasicMaterial
                color={vfx.color}
                transparent
                opacity={0.9}
                side={THREE.DoubleSide}
                blending={THREE.AdditiveBlending}
                depthWrite={false}
              />
            </mesh>
          </group>
        ))}
      </group>
    </group>
  );
}

// ============================================================================
// 7. HEAL_BUFF & SHIELD: Translucent vertical light column + rising particles
//    + shimmering wireframe/translucent shield sphere for 'shield'
// ============================================================================
function SupportColumnVfx({ vfx }: { vfx: ActiveVfxEvent }) {
  const columnsRef = useRef<THREE.Group>(null);
  const particlesRef = useRef<THREE.Group>(null);
  const spheresRef = useRef<THREE.Group>(null);
  const isShield = vfx.type === 'shield';

  const particleOffsets = useMemo(
    () =>
      Array.from({ length: 10 }, (_, i) => {
        const ang = (i / 10) * Math.PI * 2;
        return {
          x: Math.cos(ang) * (0.32 + (i % 3) * 0.14),
          z: Math.sin(ang) * (0.32 + (i % 3) * 0.14),
          speed: 1.7 + (i % 4) * 0.45,
          phase: (i % 5) * 0.12,
        };
      }),
    []
  );

  useFrame((_, delta) => {
    const elapsed = performance.now() - vfx.createdAt;
    const p = Math.min(1, elapsed / vfx.durationMs);
    const fade = p < 0.2 ? p / 0.2 : Math.max(0, 1 - (p - 0.2) / 0.8);

    if (columnsRef.current) {
      columnsRef.current.children.forEach((col) => {
        col.rotation.y += delta * 2.2;
        const sc = 0.75 + Math.sin(p * Math.PI) * 0.35;
        col.scale.set(sc, 1, sc);
        const mesh = col as THREE.Mesh;
        const mat = mesh.material as THREE.MeshBasicMaterial;
        mat.opacity = fade * 0.34;
      });
    }

    if (particlesRef.current) {
      const tSec = elapsed / 1000;
      particlesRef.current.children.forEach((targetGroup) => {
        targetGroup.children.forEach((dot, idx) => {
          const o = particleOffsets[idx];
          const y = ((tSec * o.speed + o.phase) % 2.4) + 0.15;
          dot.position.set(o.x, y, o.z);
          dot.scale.setScalar(Math.max(0.001, fade * 0.85));
        });
      });
    }

    if (isShield && spheresRef.current) {
      spheresRef.current.children.forEach((sphereGroup) => {
        sphereGroup.rotation.y += delta * 2.5;
        const pulse = 0.85 + Math.sin(p * Math.PI) * 0.32;
        sphereGroup.scale.setScalar(pulse);
        sphereGroup.children.forEach((m) => {
          const mat = (m as THREE.Mesh).material as THREE.MeshBasicMaterial;
          mat.opacity = fade * (mat.wireframe ? 0.75 : 0.22);
        });
      });
    }
  });

  return (
    <group>
      {/* Translucent vertical light columns */}
      <group ref={columnsRef}>
        {vfx.targets.map((pos, idx) => (
          <mesh
            key={idx}
            geometry={GEO_LIGHT_COLUMN}
            position={[pos[0], 1.6, pos[2]]}
          >
            <meshBasicMaterial
              color={vfx.color}
              transparent
              opacity={0.34}
              side={THREE.DoubleSide}
              blending={THREE.AdditiveBlending}
              depthWrite={false}
            />
          </mesh>
        ))}
      </group>

      {/* Rising luminous particles */}
      <group ref={particlesRef}>
        {vfx.targets.map((pos, tIdx) => (
          <group key={tIdx} position={[pos[0], 0, pos[2]]}>
            {particleOffsets.map((_, pIdx) => (
              <mesh key={pIdx} geometry={GEO_SPHERE_SPARK}>
                <meshBasicMaterial
                  color={pIdx % 2 === 0 ? vfx.color : '#fef9c3'}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                />
              </mesh>
            ))}
          </group>
        ))}
      </group>

      {/* Brief shimmering wireframe + translucent shield sphere */}
      {isShield && (
        <group ref={spheresRef}>
          {vfx.targets.map((pos, idx) => (
            <group key={idx} position={[pos[0], 1.05, pos[2]]}>
              <mesh geometry={GEO_SHIELD_SPHERE}>
                <meshBasicMaterial
                  color={vfx.color}
                  transparent
                  opacity={0.22}
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                />
              </mesh>
              <mesh geometry={GEO_SHIELD_SPHERE}>
                <meshBasicMaterial
                  color="#e0f2fe"
                  transparent
                  opacity={0.75}
                  wireframe
                  blending={THREE.AdditiveBlending}
                  depthWrite={false}
                />
              </mesh>
            </group>
          ))}
        </group>
      )}
    </group>
  );
}

// ============================================================================
// Main <AttackVFX /> Dispatcher
// ============================================================================
export function AttackVFX({ events }: { events: ActiveVfxEvent[] }) {
  return (
    <group>
      {events.map((vfx) => {
        switch (vfx.type) {
          case 'melee_slash':
            return <MeleeSlashVfx key={vfx.id} vfx={vfx} />;
          case 'heavy_slam':
            return <HeavySlamVfx key={vfx.id} vfx={vfx} />;
          case 'arrow_shot':
            return <ArrowShotVfx key={vfx.id} vfx={vfx} />;
          case 'arrow_rain':
            return <ArrowRainVfx key={vfx.id} vfx={vfx} />;
          case 'magic_bolt':
            return <MagicBoltVfx key={vfx.id} vfx={vfx} />;
          case 'magic_aoe':
            return <MagicAoeVfx key={vfx.id} vfx={vfx} />;
          case 'heal_buff':
          case 'shield':
            return <SupportColumnVfx key={vfx.id} vfx={vfx} />;
          default:
            return null;
        }
      })}
    </group>
  );
}

export default AttackVFX;
