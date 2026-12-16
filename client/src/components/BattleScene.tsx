import { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, Sparkles, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import {
  getHeroControllerId,
  type BiomeId,
  type HeroClassName,
} from '@shared/types';
import { getAreaConfig } from '@shared/data/areas';
import { BIOMES, resolveBiomeId } from '@shared/data/biomes';
import { findEvolutionById } from '@shared/data/evolutions';
import { getEnemySlotPositions } from '@shared/utils/mapGenerator';
export { getEnemySlotPositions };
import { getClassMeta, resolveRenderableHeroModelPath } from '../data/gameData';
import {
  useBattleStore,
  type BattleCombatant,
  type DamagePopup,
} from '../store/battleStore';
import { useMultiplayerStore } from '../store/multiplayerStore';
import { CombatantModel } from './CombatantModel';
import { AttackVFX } from './AttackVFX';

export type BattleSceneMode = 'menu' | 'setup' | 'battle' | 'campfire' | 'resume';

// Preload all 10 Blender-exported GLB assets (including arena_fogueira.glb!)
const MODEL_PATHS = [
  '/models/arena_floresta.glb',
  '/models/arena_fogueira.glb',
  '/models/hero_cavaleiro.glb',
  '/models/hero_curandeiro.glb',
  '/models/hero_arqueiro.glb',
  '/models/hero_mago.glb',
  '/models/hero_ladino.glb',
  '/models/hero_lanceiro.glb',
  '/models/hero_berserker.glb',
  '/models/hero_bardo.glb',
  '/models/hero_necromante.glb',
  '/models/hero_alquimista.glb',
  '/models/enemy_pedrinha.glb',
  '/models/enemy_fada.glb',
  '/models/enemy_rato.glb',
  '/models/boss_guardiao.glb',
] as const;

MODEL_PATHS.forEach((p) => useGLTF.preload(p));

const BATTLE_CAM_POS = new THREE.Vector3(0, 8.8, 12.2);
const BATTLE_CAM_LOOK = new THREE.Vector3(0, 0.3, 0);
const BATTLE_CAM_POS_LARGE = new THREE.Vector3(0.35, 10.0, 13.85); // ~13.5% pull-back for 4-5 enemies
const BATTLE_CAM_LOOK_LARGE = new THREE.Vector3(0.25, 0.25, 0);
const CAMPFIRE_CAM_POS = new THREE.Vector3(0, 2.3, 6.2);
const CAMPFIRE_CAM_LOOK = new THREE.Vector3(0, 0.8, -0.5);

// 4 Darkest Dungeon-style semicircle log seat positions around the fire [0, 0, 0]
const CAMPFIRE_SEATS: Array<[number, number, number]> = [
  [-2.3, 0.35, -0.3],
  [-1.0, 0.35, -1.6],
  [1.0, 0.35, -1.6],
  [2.3, 0.35, -0.3],
];

// Smooth Cinematic Diorama Camera (Menu / Setup Orbit) -> Seamless Transition to Battle Camera
function CinematicCameraRig({ mode }: { mode: BattleSceneMode }) {
  const { camera } = useThree();
  const cameraShake = useBattleStore((s) => s.cameraShake);
  const enemiesCount = useBattleStore((s) => s.enemies.length);

  const desiredPosRef = useRef(new THREE.Vector3(0, 6.4, 11.6));
  const desiredLookRef = useRef(new THREE.Vector3(0, 0.9, 0));
  const currentLookRef = useRef(new THREE.Vector3(0, 0.9, 0));

  useEffect(() => {
    if (mode === 'battle') {
      const large = enemiesCount >= 4;
      desiredPosRef.current.copy(large ? BATTLE_CAM_POS_LARGE : BATTLE_CAM_POS);
      desiredLookRef.current.copy(large ? BATTLE_CAM_LOOK_LARGE : BATTLE_CAM_LOOK);
    }
  }, [mode, enemiesCount]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;
    const lerpAlpha = 1 - Math.exp(-dt * 3.4);

    if (mode === 'menu') {
      // Gentle panoramic sine orbit around the moonlit forest clearing
      desiredPosRef.current.set(
        Math.sin(t * 0.2) * 3.4,
        6.1 + Math.sin(t * 0.32) * 0.5,
        11.2 + Math.cos(t * 0.2) * 1.25
      );
      desiredLookRef.current.set(
        Math.sin(t * 0.16) * 0.45,
        1.05,
        Math.cos(t * 0.16) * 0.25
      );
      camera.position.lerp(desiredPosRef.current, lerpAlpha);
      currentLookRef.current.lerp(desiredLookRef.current, lerpAlpha);
      camera.lookAt(currentLookRef.current);
      return;
    }

    if (mode === 'campfire') {
      // Low cinematic Darkest Dungeon framing looking straight at the fire & seated semicircle
      desiredPosRef.current.set(
        CAMPFIRE_CAM_POS.x + Math.sin(t * 0.35) * 0.22,
        CAMPFIRE_CAM_POS.y + Math.sin(t * 0.5) * 0.06,
        CAMPFIRE_CAM_POS.z + Math.cos(t * 0.3) * 0.14
      );
      desiredLookRef.current.copy(CAMPFIRE_CAM_LOOK);
      camera.position.lerp(desiredPosRef.current, lerpAlpha);
      currentLookRef.current.lerp(desiredLookRef.current, lerpAlpha);
      camera.lookAt(currentLookRef.current);
      return;
    }

    if (mode === 'setup' || mode === 'resume') {
      // Elevated panoramic showcase framing the selected party in the upper-center arena
      desiredPosRef.current.set(
        -0.4 + Math.sin(t * 0.24) * 1.45,
        5.5 + Math.sin(t * 0.3) * 0.28,
        9.6 + Math.cos(t * 0.24) * 0.65
      );
      desiredLookRef.current.set(-0.35, 0.45, 0.35);
      camera.position.lerp(desiredPosRef.current, lerpAlpha);
      currentLookRef.current.lerp(desiredLookRef.current, lerpAlpha);
      camera.lookAt(currentLookRef.current);
      return;
    }

    // Battle mode: smooth transition into tactical isometric camera + dynamic pull-back for 4-5 enemies + damped hit shake
    const isLargeEncounter = enemiesCount >= 4;
    const targetBattlePos = isLargeEncounter
      ? BATTLE_CAM_POS_LARGE
      : BATTLE_CAM_POS;
    const targetBattleLook = isLargeEncounter
      ? BATTLE_CAM_LOOK_LARGE
      : BATTLE_CAM_LOOK;

    if ((camera as THREE.PerspectiveCamera).isPerspectiveCamera) {
      const persp = camera as THREE.PerspectiveCamera;
      const targetFov = isLargeEncounter ? 43 : 40;
      if (Math.abs(persp.fov - targetFov) > 0.02) {
        persp.fov = THREE.MathUtils.lerp(persp.fov, targetFov, 1 - Math.exp(-dt * 4.0));
        persp.updateProjectionMatrix();
      }
    }

    currentLookRef.current.lerp(targetBattleLook, 1 - Math.exp(-dt * 5.2));

    if (!cameraShake) {
      camera.position.lerp(targetBattlePos, 1 - Math.exp(-dt * 4.5));
      camera.lookAt(currentLookRef.current);
      return;
    }

    const elapsed = performance.now() - cameraShake.startedAt;
    if (elapsed >= cameraShake.durationMs) {
      camera.position.lerp(targetBattlePos, 0.35);
      camera.lookAt(currentLookRef.current);
      return;
    }

    const decay = 1 - elapsed / cameraShake.durationMs;
    const amp = cameraShake.intensity * decay * decay;
    const st = elapsed * 0.065;
    camera.position.set(
      targetBattlePos.x + Math.sin(st * 2.1) * amp,
      targetBattlePos.y + Math.cos(st * 2.7) * amp * 0.75,
      targetBattlePos.z + Math.sin(st * 1.5) * amp * 0.45
    );
    camera.lookAt(targetBattleLook);
  });

  return null;
}

function ArenaFloresta() {
  const { scene } = useGLTF('/models/arena_floresta.glb');

  const arenaScene = useMemo(() => {
    const cloned = scene.clone(true);
    cloned.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
      }
    });
    return cloned;
  }, [scene]);

  return (
    <primitive
      object={arenaScene}
      position={[0, 0, 0]}
      scale={[1.15, 1, 1.15]}
    />
  );
}

// =========================================================================
// Dynamic 60 FPS Low-Poly 3D Environments for all 5 Campaign Biomes
// =========================================================================
const CAVERN_CLUSTERS: Array<{ pos: [number, number, number]; scale: number; rotY: number; color: string }> = [
  { pos: [-9.5, 0, -5.8], scale: 1.35, rotY: 0.4, color: '#22d3ee' },
  { pos: [-5.4, 0, -7.8], scale: 1.15, rotY: 1.2, color: '#a78bfa' },
  { pos: [0.2, 0, -8.5], scale: 1.55, rotY: 2.1, color: '#38bdf8' },
  { pos: [5.8, 0, -7.4], scale: 1.25, rotY: 0.9, color: '#c084fc' },
  { pos: [9.8, 0, -5.2], scale: 1.4, rotY: 2.7, color: '#22d3ee' },
  { pos: [-10.8, 0, 1.2], scale: 1.05, rotY: 1.7, color: '#8b5cf6' },
  { pos: [10.6, 0, 1.5], scale: 1.1, rotY: 0.5, color: '#38bdf8' },
];

const DESERT_OBELISKS: Array<{ pos: [number, number, number]; h: number; r: number; rotY: number }> = [
  { pos: [-9.8, 0, -5.5], h: 5.4, r: 0.72, rotY: 0.3 },
  { pos: [-4.8, 0, -7.8], h: 4.2, r: 0.58, rotY: 0.9 },
  { pos: [0.5, 0, -8.6], h: 6.2, r: 0.85, rotY: 0.2 },
  { pos: [5.4, 0, -7.4], h: 4.6, r: 0.64, rotY: 1.4 },
  { pos: [10.0, 0, -5.0], h: 5.2, r: 0.7, rotY: 0.7 },
  { pos: [-10.5, 0, 2.0], h: 3.1, r: 0.55, rotY: 1.1 },
  { pos: [10.5, 0, 2.2], h: 3.4, r: 0.6, rotY: 2.0 },
];

const ABYSS_PILLARS: Array<{ pos: [number, number, number]; h: number; phase: number; tilt: number }> = [
  { pos: [-9.2, 2.2, -5.8], h: 4.6, phase: 0.0, tilt: 0.14 },
  { pos: [-4.6, 3.0, -8.0], h: 5.4, phase: 1.2, tilt: -0.1 },
  { pos: [0.0, 3.4, -8.8], h: 6.0, phase: 2.4, tilt: 0.08 },
  { pos: [4.8, 2.8, -7.8], h: 5.1, phase: 3.6, tilt: -0.15 },
  { pos: [9.4, 2.3, -5.5], h: 4.5, phase: 4.8, tilt: 0.12 },
  { pos: [-10.8, 1.8, 1.4], h: 3.8, phase: 5.5, tilt: -0.18 },
  { pos: [10.8, 1.9, 1.6], h: 3.9, phase: 0.9, tilt: 0.16 },
];

const VOLCANO_SPIRES: Array<{ pos: [number, number, number]; h: number; r: number; rotY: number }> = [
  { pos: [-9.6, 0, -5.6], h: 4.8, r: 1.35, rotY: 0.4 },
  { pos: [-4.5, 0, -8.2], h: 6.0, r: 1.6, rotY: 1.1 },
  { pos: [0.8, 0, -9.0], h: 6.8, r: 1.9, rotY: 2.2 },
  { pos: [6.0, 0, -7.6], h: 5.4, r: 1.5, rotY: 0.8 },
  { pos: [10.0, 0, -4.8], h: 4.5, r: 1.3, rotY: 1.9 },
  { pos: [-11.0, 0, 1.8], h: 3.6, r: 1.1, rotY: 2.6 },
  { pos: [10.8, 0, 2.0], h: 3.8, r: 1.2, rotY: 0.3 },
];

function AbyssFloatingPillars() {
  const groupRef = useRef<THREE.Group>(null);
  useFrame((state) => {
    if (!groupRef.current) return;
    const t = state.clock.elapsedTime;
    groupRef.current.children.forEach((child, idx) => {
      const cfg = ABYSS_PILLARS[idx];
      if (!cfg) return;
      child.position.y = cfg.pos[1] + Math.sin(t * 0.85 + cfg.phase) * 0.42;
      child.rotation.y = t * 0.14 * (idx % 2 === 0 ? 1 : -1) + cfg.phase;
    });
  });

  return (
    <group ref={groupRef}>
      {ABYSS_PILLARS.map((p, idx) => (
        <group
          key={`abyss-p-${idx}`}
          position={p.pos}
          rotation={[p.tilt, 0, -p.tilt * 0.7]}
        >
          <mesh castShadow receiveShadow>
            <cylinderGeometry args={[0.45, 0.72, p.h, 6]} />
            <meshStandardMaterial
              color="#140b24"
              roughness={0.55}
              metalness={0.35}
            />
          </mesh>
          <mesh position={[0, p.h * 0.18, 0]}>
            <cylinderGeometry args={[0.56, 0.56, 0.22, 6]} />
            <meshStandardMaterial
              color="#c084fc"
              emissive="#a855f7"
              emissiveIntensity={2.0}
              roughness={0.25}
            />
          </mesh>
          <mesh position={[0, -p.h * 0.22, 0]}>
            <cylinderGeometry args={[0.64, 0.64, 0.16, 6]} />
            <meshStandardMaterial
              color="#e879f9"
              emissive="#d946ef"
              emissiveIntensity={1.6}
              roughness={0.25}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

function VolcanoLavaPulseLight() {
  const lightRef = useRef<THREE.PointLight>(null);
  useFrame((state) => {
    if (!lightRef.current) return;
    const t = state.clock.elapsedTime;
    lightRef.current.intensity = 14 + Math.sin(t * 3.2) * 3.5 + Math.cos(t * 5.7) * 1.8;
  });
  return (
    <pointLight
      ref={lightRef}
      position={[0, 0.8, -1.2]}
      color="#ff4d1a"
      intensity={14}
      distance={24}
      decay={1.6}
    />
  );
}

function BiomeArenaEnvironment({ biomeId }: { biomeId: BiomeId }) {
  if (biomeId === 'floresta') {
    return <ArenaFloresta />;
  }

  if (biomeId === 'cavernas') {
    return (
      <group>
        {/* Dark slate-blue cavern stone arena floor */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
          <circleGeometry args={[18, 36]} />
          <meshStandardMaterial color="#1b263b" roughness={0.88} metalness={0.14} />
        </mesh>
        {/* Inner glowing mineral ring */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
          <ringGeometry args={[6.4, 6.85, 36]} />
          <meshStandardMaterial
            color="#22d3ee"
            emissive="#0ea5e9"
            emissiveIntensity={0.85}
            transparent
            opacity={0.42}
          />
        </mesh>
        {/* Cyan & Violet atmospheric point lights */}
        <pointLight position={[-7.5, 3.2, -4.5]} color="#22d3ee" intensity={18} distance={20} decay={1.7} />
        <pointLight position={[7.5, 3.0, -4.2]} color="#a78bfa" intensity={16} distance={20} decay={1.7} />
        {/* Emissive Crystal Clusters around perimeter */}
        {CAVERN_CLUSTERS.map((c, idx) => (
          <group
            key={`cav-c-${idx}`}
            position={c.pos}
            rotation={[0, c.rotY, 0]}
            scale={c.scale}
          >
            <mesh position={[0, 1.3, 0]} castShadow>
              <coneGeometry args={[0.48, 2.6, 5]} />
              <meshStandardMaterial
                color={c.color}
                emissive={c.color}
                emissiveIntensity={1.15}
                roughness={0.22}
                metalness={0.2}
              />
            </mesh>
            <mesh position={[-0.45, 0.85, 0.2]} rotation={[0.15, 0.3, 0.28]} castShadow>
              <coneGeometry args={[0.32, 1.75, 5]} />
              <meshStandardMaterial
                color={c.color}
                emissive={c.color}
                emissiveIntensity={0.9}
                roughness={0.25}
              />
            </mesh>
            <mesh position={[0.42, 0.68, -0.18]} rotation={[-0.12, 0.1, -0.32]} castShadow>
              <coneGeometry args={[0.28, 1.4, 5]} />
              <meshStandardMaterial
                color="#818cf8"
                emissive="#6366f1"
                emissiveIntensity={0.85}
                roughness={0.28}
              />
            </mesh>
          </group>
        ))}
      </group>
    );
  }

  if (biomeId === 'deserto') {
    return (
      <group>
        {/* Warm ochre/golden desert sand floor */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
          <circleGeometry args={[19, 36]} />
          <meshStandardMaterial color="#b48342" roughness={0.94} metalness={0.03} />
        </mesh>
        {/* Sunlit sandstone ritual circle */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.015, 0]}>
          <ringGeometry args={[6.1, 6.65, 32]} />
          <meshStandardMaterial
            color="#f59e0b"
            emissive="#d97706"
            emissiveIntensity={0.35}
            roughness={0.75}
          />
        </mesh>
        {/* Warm golden sun fill */}
        <pointLight position={[0, 6.5, -5.5]} color="#fde68a" intensity={18} distance={26} decay={1.5} />
        {/* Sandstone Obelisks & Columns in the background */}
        {DESERT_OBELISKS.map((ob, idx) => (
          <group key={`des-ob-${idx}`} position={ob.pos} rotation={[0, ob.rotY, 0]}>
            <mesh position={[0, ob.h * 0.5, 0]} castShadow receiveShadow>
              <cylinderGeometry args={[ob.r * 0.65, ob.r, ob.h, 4]} />
              <meshStandardMaterial color="#c89b54" roughness={0.86} metalness={0.06} />
            </mesh>
            <mesh position={[0, ob.h + 0.45, 0]} castShadow>
              <coneGeometry args={[ob.r * 0.65, 0.9, 4]} />
              <meshStandardMaterial
                color="#f59e0b"
                emissive="#b45309"
                emissiveIntensity={0.45}
                roughness={0.35}
                metalness={0.45}
              />
            </mesh>
          </group>
        ))}
      </group>
    );
  }

  if (biomeId === 'abismo') {
    return (
      <group>
        {/* Obsidian dark-purple void floor */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
          <circleGeometry args={[18, 36]} />
          <meshStandardMaterial color="#120a21" roughness={0.62} metalness={0.38} />
        </mesh>
        {/* Glowing void sigil rings */}
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.02, 0]}>
          <ringGeometry args={[6.2, 6.55, 36]} />
          <meshStandardMaterial
            color="#d946ef"
            emissive="#a855f7"
            emissiveIntensity={1.4}
            transparent
            opacity={0.55}
          />
        </mesh>
        <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.018, 0]}>
          <ringGeometry args={[9.2, 9.45, 36]} />
          <meshStandardMaterial
            color="#7c3aed"
            emissive="#6d28d9"
            emissiveIntensity={1.1}
            transparent
            opacity={0.4}
          />
        </mesh>
        <pointLight position={[-6.5, 4.0, -5.0]} color="#c084fc" intensity={16} distance={22} decay={1.6} />
        <pointLight position={[6.5, 4.0, -5.0]} color="#e879f9" intensity={15} distance={22} decay={1.6} />
        <AbyssFloatingPillars />
      </group>
    );
  }

  // 'vulcao': dark basalt ground with glowing orange-lava fissures + pulsing under-light + basalt spires
  return (
    <group>
      {/* Dark charcoal basalt floor */}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0, 0]} receiveShadow>
        <circleGeometry args={[18.5, 36]} />
        <meshStandardMaterial color="#1c1917" roughness={0.92} metalness={0.12} />
      </mesh>
      {/* Emissive orange-lava fissures across the volcanic ground */}
      {[
        { pos: [0, 0.018, -2.5] as [number, number, number], rot: 0.25, len: 13.5, w: 0.26 },
        { pos: [-3.2, 0.018, 1.4] as [number, number, number], rot: -0.62, len: 11.0, w: 0.22 },
        { pos: [3.6, 0.018, 1.1] as [number, number, number], rot: 0.88, len: 10.5, w: 0.22 },
        { pos: [0.4, 0.018, 4.2] as [number, number, number], rot: -0.14, len: 12.0, w: 0.18 },
      ].map((f, idx) => (
        <mesh
          key={`lava-f-${idx}`}
          position={f.pos}
          rotation={[-Math.PI / 2, 0, f.rot]}
        >
          <planeGeometry args={[f.len, f.w]} />
          <meshStandardMaterial
            color="#fb923c"
            emissive="#f97316"
            emissiveIntensity={2.2}
            roughness={0.25}
          />
        </mesh>
      ))}
      <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, 0.016, 0]}>
        <ringGeometry args={[7.2, 7.58, 36]} />
        <meshStandardMaterial
          color="#ef4444"
          emissive="#ea580c"
          emissiveIntensity={1.6}
          transparent
          opacity={0.62}
        />
      </mesh>
      <VolcanoLavaPulseLight />
      <pointLight position={[-7, 2.6, -5]} color="#f97316" intensity={14} distance={20} decay={1.7} />
      <pointLight position={[7, 2.6, -5]} color="#dc2626" intensity={14} distance={20} decay={1.7} />
      {/* Jagged volcanic basalt spires */}
      {VOLCANO_SPIRES.map((sp, idx) => (
        <group key={`volc-sp-${idx}`} position={sp.pos} rotation={[0, sp.rotY, 0]}>
          <mesh position={[0, sp.h * 0.48, 0]} castShadow receiveShadow>
            <coneGeometry args={[sp.r, sp.h, 5]} />
            <meshStandardMaterial color="#292524" roughness={0.95} metalness={0.08} />
          </mesh>
          <mesh position={[0, sp.h * 0.2, sp.r * 0.42]}>
            <boxGeometry args={[0.16, sp.h * 0.42, 0.16]} />
            <meshStandardMaterial
              color="#fb923c"
              emissive="#ea580c"
              emissiveIntensity={2.0}
            />
          </mesh>
        </group>
      ))}
    </group>
  );
}

const GOLD_BLESS_COLOR = new THREE.Color('#fbbf24');
const FALLEN_DIM_COLOR = new THREE.Color('#1e293b');
const CAMPFIRE_ACCENT_REGEX =
  /sword|blade|staff|wand|bow|spear|lance|axe|dagger|lute|harp|flask|potion|orb|gem|crystal|crown|helm|visor|shield|plume|trim|gold|metal|ring|glow|accent|emissive|cape|book|skull/i;

function CampfireSeatedHero({
  hero,
  seatPosition,
  seatIndex,
  blessingAt,
}: {
  hero: BattleCombatant;
  seatPosition: [number, number, number];
  seatIndex: number;
  blessingAt: number;
}) {
  const { scene } = useGLTF(hero.modelPath);
  const wrapRef = useRef<THREE.Group>(null);
  const auraRef = useRef<THREE.Mesh>(null);
  const evoRingRef = useRef<THREE.Group>(null);

  const evolutionDef = useMemo(
    () => (hero.evolutionId ? findEvolutionById(hero.evolutionId) ?? null : null),
    [hero.evolutionId]
  );
  const isEvolved = Boolean(evolutionDef);
  const evoAuraHex = evolutionDef?.auraColor ?? null;
  const evoAuraColor = useMemo(
    () => (evoAuraHex ? new THREE.Color(evoAuraHex) : null),
    [evoAuraHex]
  );

  const { clonedScene, matRecords } = useMemo(() => {
    const clone = scene.clone(true);
    const records: Array<{
      mat: THREE.MeshStandardMaterial;
      baseEmissive: THREE.Color;
      baseEmissiveIntensity: number;
      baseColor: THREE.Color;
      isAccentOrWeapon: boolean;
    }> = [];
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;
        const cloneMat = (m: THREE.Material) => {
          const copy = m.clone();
          if ((copy as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
            const std = copy as THREE.MeshStandardMaterial;
            const isAccentOrWeapon =
              CAMPFIRE_ACCENT_REGEX.test(mesh.name || '') ||
              CAMPFIRE_ACCENT_REGEX.test(std.name || '') ||
              std.metalness >= 0.35 ||
              std.emissiveIntensity > 0.05;
            records.push({
              mat: std,
              baseEmissive: std.emissive.clone(),
              baseEmissiveIntensity: std.emissiveIntensity,
              baseColor: std.color.clone(),
              isAccentOrWeapon,
            });
          }
          return copy;
        };
        if (Array.isArray(mesh.material)) {
          mesh.material = mesh.material.map(cloneMat);
        } else if (mesh.material) {
          mesh.material = cloneMat(mesh.material);
        }
      }
    });
    if (records.length > 0 && !records.some((r) => r.isAccentOrWeapon)) {
      records[records.length - 1].isAccentOrWeapon = true;
    }
    return { clonedScene: clone, matRecords: records };
  }, [scene]);

  useEffect(() => {
    return () => {
      matRecords.forEach((r) => r.mat.dispose());
    };
  }, [matRecords]);

  // Hero forward is +X -> rotate Y by atan2(-dz, dx) so hero faces the campfire at [0, 0.4, 0]
  const yawToFire = Math.atan2(-(0 - seatPosition[2]), 0 - seatPosition[0]);
  const isFallen = hero.hp <= 0;
  const seatScale = 0.96 * (isEvolved ? 1.08 : 1);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime + seatIndex * 1.4;
    const wrap = wrapRef.current;
    if (wrap) {
      if (isFallen) {
        // Fallen hero lies resting on the ground beside the seat until revived
        wrap.position.set(0, -0.22, 0);
        wrap.rotation.set(0, 0, -1.35);
        wrap.scale.set(0.92, 0.92, 0.92);
      } else {
        // Calm seated resting breath & slight relaxed lean toward the warm fire
        const breath = Math.sin(t * 1.8) * 0.022;
        wrap.position.set(0, Math.sin(t * 1.8) * 0.015, 0);
        wrap.rotation.set(0, 0, -0.07 + Math.sin(t * 1.2) * 0.02);
        wrap.scale.set(seatScale, seatScale * (1 + breath), seatScale);
      }
    }

    // Soft golden blessing glow when a campfire action is chosen
    const now = performance.now();
    const blessElapsed = blessingAt > 0 ? (now - blessingAt) / 1000 : 99;
    const blessPulse =
      blessElapsed >= 0 && blessElapsed < 1.8
        ? Math.sin((blessElapsed / 1.8) * Math.PI)
        : 0;

    matRecords.forEach((r) => {
      if (isFallen) {
        r.mat.color.copy(r.baseColor).lerp(FALLEN_DIM_COLOR, 0.58);
        r.mat.emissive.copy(r.baseEmissive);
        r.mat.emissiveIntensity = 0.05;
      } else if (blessPulse > 0.01) {
        r.mat.color.copy(r.baseColor);
        r.mat.emissive.copy(r.baseEmissive).lerp(GOLD_BLESS_COLOR, blessPulse * 0.85);
        r.mat.emissiveIntensity = Math.max(
          r.baseEmissiveIntensity,
          blessPulse * 1.75
        );
      } else if (evoAuraColor && r.isAccentOrWeapon) {
        const evoPulse = 0.22 + Math.sin(t * 2.2) * 0.07;
        r.mat.color.copy(r.baseColor);
        r.mat.emissive.copy(r.baseEmissive).lerp(evoAuraColor, 0.48);
        r.mat.emissiveIntensity = Math.max(r.baseEmissiveIntensity, evoPulse);
      } else {
        r.mat.color.copy(r.baseColor);
        r.mat.emissive.copy(r.baseEmissive);
        r.mat.emissiveIntensity = r.baseEmissiveIntensity;
      }
    });

    if (evoRingRef.current) {
      evoRingRef.current.rotation.y += dt * 0.45;
    }

    if (auraRef.current) {
      auraRef.current.visible = blessPulse > 0.02 && !isFallen;
      if (auraRef.current.visible) {
        auraRef.current.scale.set(
          1 + (1 - blessPulse) * 0.35,
          1 + blessPulse * 0.5,
          1 + (1 - blessPulse) * 0.35
        );
        const m = auraRef.current.material as THREE.MeshBasicMaterial;
        m.opacity = blessPulse * 0.34;
      }
    }
  });

  return (
    <group position={seatPosition} rotation={[0, yawToFire, 0]}>
      <group ref={wrapRef}>
        <primitive object={clonedScene} />
      </group>

      {/* Evolved Hero Runic Ground Ring + Rising Sparkles at the Campfire */}
      {!isFallen && isEvolved && evoAuraHex && (
        <>
          <group ref={evoRingRef} position={[0, -0.31, 0]}>
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.62, 0.7, 28]} />
              <meshBasicMaterial
                color={evoAuraHex}
                transparent
                opacity={0.62}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
            <mesh rotation={[-Math.PI / 2, 0, Math.PI / 6]}>
              <ringGeometry args={[0.44, 0.49, 6]} />
              <meshBasicMaterial
                color={evoAuraHex}
                transparent
                opacity={0.48}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
          </group>
          <Sparkles
            position={[0, 0.95, 0]}
            count={14}
            scale={[1.05, 1.7, 1.05]}
            size={2.1}
            speed={0.38}
            opacity={0.7}
            color={evoAuraHex}
          />
        </>
      )}

      {/* Rising translucent golden light pillar on campfire action */}
      <mesh ref={auraRef} position={[0, 1.05, 0]} visible={false}>
        <cylinderGeometry args={[0.45, 0.62, 2.3, 14, 1, true]} />
        <meshBasicMaterial
          color="#fde047"
          transparent
          opacity={0}
          side={THREE.DoubleSide}
          depthWrite={false}
        />
      </mesh>
    </group>
  );
}

function CampfireDiorama({
  allies,
  blessingAt,
  blessingOwnerId,
}: {
  allies: BattleCombatant[];
  blessingAt: number;
  blessingOwnerId: string | null;
}) {
  const { scene } = useGLTF('/models/arena_fogueira.glb');
  const fireLightRef = useRef<THREE.PointLight>(null);
  const flamesRef = useRef<THREE.Object3D | null>(null);

  const campScene = useMemo(() => {
    const cloned = scene.clone(true);
    let foundFlames: THREE.Object3D | null = null;
    cloned.traverse((child) => {
      if (child.name === 'CampfireFlames') {
        foundFlames = child;
      }
    });
    cloned.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        const isFlamePart =
          child.name.startsWith('Flame') ||
          child.name.startsWith('Ember') ||
          child.parent?.name === 'CampfireFlames';
        mesh.castShadow = !isFlamePart;
        mesh.receiveShadow = !isFlamePart;
      }
    });
    flamesRef.current = foundFlames;
    return cloned;
  }, [scene]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    // Realistic multi-harmonic campfire light flicker at [0, 1.0, 0]
    if (fireLightRef.current) {
      const flicker =
        Math.sin(t * 11.5) * 0.45 +
        Math.sin(t * 19.3 + 1.2) * 0.25 +
        Math.cos(t * 6.4) * 0.35;
      fireLightRef.current.intensity = 10.5 + flicker * 2.2;
      fireLightRef.current.position.set(
        Math.sin(t * 8.2) * 0.045,
        1.02 + Math.sin(t * 13.7) * 0.04,
        Math.cos(t * 9.1) * 0.045
      );
    }

    // Animate CampfireFlames scale.y & subtle sway
    const flames = flamesRef.current;
    if (flames) {
      const pulseY =
        1.0 + Math.sin(t * 10.2) * 0.14 + Math.cos(t * 17.5) * 0.07;
      const pulseXZ = 1.0 + Math.cos(t * 9.4) * 0.06;
      flames.scale.set(pulseXZ, pulseY, pulseXZ);
      flames.rotation.y = Math.sin(t * 3.1) * 0.12;
    }
  });

  // Choose balanced seat slots for 1..4 party members
  const seatIndices =
    allies.length === 1
      ? [1]
      : allies.length === 2
      ? [1, 2]
      : allies.length === 3
      ? [0, 1, 3]
      : [0, 1, 2, 3];

  return (
    <group>
      {/* Dense nocturnal blue-black lighting + warm flickering firelight */}
      <ambientLight color="#60a5fa" intensity={0.2} />
      <hemisphereLight args={['#3b82f6', '#0b0e14', 0.24]} />
      <directionalLight
        position={[-5, 8, -4]}
        color="#60a5fa"
        intensity={0.35}
      />
      <pointLight
        ref={fireLightRef}
        position={[0, 1.0, 0]}
        color="#ff8c2e"
        intensity={10.5}
        distance={14}
        decay={1.55}
        castShadow
        shadow-mapSize={[1024, 1024]}
        shadow-bias={-0.0005}
      />

      {/* Rising orange & yellow campfire embers */}
      <Sparkles
        count={48}
        scale={[1.4, 2.8, 1.4]}
        position={[0, 1.45, 0]}
        size={3.0}
        speed={0.85}
        color="#fb923c"
        opacity={0.9}
      />
      <Sparkles
        count={32}
        scale={[1.1, 2.2, 1.1]}
        position={[0, 1.25, 0]}
        size={2.3}
        speed={1.1}
        color="#fde047"
        opacity={0.85}
      />

      <primitive object={campScene} position={[0, 0, 0]} />

      {/* Party heroes seated around the campfire */}
      {allies.slice(0, 4).map((hero, idx) => {
        const sIdx = seatIndices[idx] ?? idx;
        const heroBlessingAt =
          !blessingOwnerId || getHeroControllerId(hero) === blessingOwnerId
            ? blessingAt
            : 0;
        return (
          <CampfireSeatedHero
            key={hero.id}
            hero={hero}
            seatPosition={CAMPFIRE_SEATS[sIdx]}
            seatIndex={sIdx}
            blessingAt={heroBlessingAt}
          />
        );
      })}
    </group>
  );
}

// Rising Floating Damage Numbers (White normal, larger Yellow CRIT!, Golden/Purple XP, Green heal, Blue shield)
function FloatingDamageNumber({ popup }: { popup: DamagePopup }) {
  const groupRef = useRef<THREE.Group>(null);
  const labelRef = useRef<HTMLDivElement>(null);

  useFrame(() => {
    const elapsed = (performance.now() - popup.createdAt) / 1000;
    const progress = Math.min(1, elapsed / 1.05);
    if (groupRef.current) {
      groupRef.current.position.y = popup.position[1] + progress * 1.25;
    }
    if (labelRef.current) {
      const fade =
        progress < 0.68 ? 1 : Math.max(0, 1 - (progress - 0.68) / 0.32);
      const pop =
        progress < 0.14
          ? 0.65 + (progress / 0.14) * (popup.kind === 'crit' ? 0.65 : 0.45)
          : 1.0;
      labelRef.current.style.opacity = String(fade);
      labelRef.current.style.transform = `scale(${pop})`;
    }
  });

  const colorClass =
    popup.kind === 'crit'
      ? 'text-yellow-300 text-xl font-black drop-shadow-[0_2px_8px_rgba(250,204,21,0.95)]'
      : popup.kind === 'xp'
      ? 'bg-gradient-to-r from-amber-200 via-yellow-300 to-fuchsia-300 bg-clip-text text-transparent text-base font-black drop-shadow-[0_2px_10px_rgba(192,132,252,0.95)]'
      : popup.kind === 'heal'
      ? 'text-emerald-400 text-base font-extrabold drop-shadow-[0_2px_6px_rgba(52,211,153,0.95)]'
      : popup.kind === 'shield'
      ? 'text-sky-300 text-sm font-extrabold drop-shadow-[0_2px_6px_rgba(56,189,248,0.95)]'
      : popup.kind === 'status'
      ? 'text-lime-300 text-xs font-bold drop-shadow-[0_1px_4px_rgba(132,204,22,0.95)]'
      : 'text-white text-base font-extrabold drop-shadow-[0_2px_5px_rgba(0,0,0,0.98)]';

  return (
    <group ref={groupRef} position={popup.position}>
      <Html center zIndexRange={[30, 0]} style={{ pointerEvents: 'none' }}>
        <div
          ref={labelRef}
          className={`pointer-events-none select-none whitespace-nowrap font-mono tracking-tight ${colorClass}`}
        >
          {popup.text}
        </div>
      </Html>
    </group>
  );
}

function VfxPruner() {
  const pruneExpiredVfx = useBattleStore((s) => s.pruneExpiredVfx);
  const accumRef = useRef(0);

  useFrame((_, delta) => {
    accumRef.current += delta;
    if (accumRef.current >= 0.25) {
      accumRef.current = 0;
      pruneExpiredVfx();
    }
  });

  return null;
}

const PREVIEW_PROGRESSION = {
  evolutionId: null as string | null,
  evolutionName: null as string | null,
  evolutionPassiveId: null as string | null,
  evolutionPassiveDesc: null as string | null,
  level: 1,
  xp: 0,
  xpToNext: 30,
  unspentStatPoints: 0,
  allocatedStats: { vit: 0, str: 0, int: 0, fort: 0, agi: 0 },
  learnedClassSkillIds: [] as string[],
  recentlyAutoLearnedSkillIds: [] as string[],
  unlockedSkillIds: [] as string[],
  masterySkillIds: [] as string[],
  pendingRandomSkillOffers: [] as string[][],
  upgradedSkillIds: [] as string[],
  pendingSkillMilestones: [] as number[],
  eventBonuses: { atk: 0, mag: 0, def: 0, res: 0, spd: 0, crit: 0 },
  skillCooldowns: {} as Record<string, number>,
  xpAwarded: false,
};

const MENU_SHOWCASE_ACTORS: BattleCombatant[] = [
  {
    ...PREVIEW_PROGRESSION,
    id: 'preview-cavaleiro',
    name: 'Cavaleiro',
    className: 'Cavaleiro',
    title: 'Tanque',
    team: 'ally',
    modelPath: '/models/hero_cavaleiro.glb',
    position: [-2.8, 0, -2.0],
    hp: 76,
    maxHp: 76,
    mana: 5,
    maxMana: 5,
    shield: 0,
    atk: 14,
    mag: 4,
    def: 16,
    res: 10,
    spd: 9,
    crit: 0.08,
    xpReward: 0,
    goldReward: 0,
    floating: false,
    aiTurnCount: 0,
    isCharging: false,
    tookDamageSinceLastTurn: false,
    skills: [],
    hudHeight: 2.25,
    scale: 1,
    anim: 'idle',
    motion: null,
    lastHitAt: 0,
    statuses: [],
  },
  {
    ...PREVIEW_PROGRESSION,
    id: 'preview-curandeiro',
    name: 'Curandeiro',
    className: 'Curandeiro',
    title: 'Suporte',
    team: 'ally',
    modelPath: '/models/hero_curandeiro.glb',
    position: [-3.2, 0, 1.4],
    hp: 60,
    maxHp: 60,
    mana: 8,
    maxMana: 8,
    shield: 0,
    atk: 7,
    mag: 15,
    def: 10,
    res: 15,
    spd: 11,
    crit: 0.08,
    xpReward: 0,
    goldReward: 0,
    floating: false,
    aiTurnCount: 0,
    isCharging: false,
    tookDamageSinceLastTurn: false,
    skills: [],
    hudHeight: 2.25,
    scale: 0.96,
    anim: 'idle',
    motion: null,
    lastHitAt: 0,
    statuses: [],
  },
  {
    ...PREVIEW_PROGRESSION,
    id: 'preview-arqueira',
    name: 'Arqueira',
    className: 'Arqueira',
    title: 'DPS Físico',
    team: 'ally',
    modelPath: '/models/hero_arqueiro.glb',
    position: [-4.8, 0, -0.5],
    hp: 56,
    maxHp: 56,
    mana: 6,
    maxMana: 6,
    shield: 0,
    atk: 17,
    mag: 6,
    def: 8,
    res: 8,
    spd: 16,
    crit: 0.2,
    xpReward: 0,
    goldReward: 0,
    floating: false,
    aiTurnCount: 0,
    isCharging: false,
    tookDamageSinceLastTurn: false,
    skills: [],
    hudHeight: 2.25,
    scale: 0.95,
    anim: 'idle',
    motion: null,
    lastHitAt: 0,
    statuses: [],
  },
  {
    ...PREVIEW_PROGRESSION,
    id: 'preview-mago',
    name: 'Mago',
    className: 'Mago',
    title: 'DPS Mágico',
    team: 'ally',
    modelPath: '/models/hero_mago.glb',
    position: [-4.9, 0, 2.5],
    hp: 48,
    maxHp: 48,
    mana: 9,
    maxMana: 9,
    shield: 0,
    atk: 5,
    mag: 20,
    def: 6,
    res: 14,
    spd: 12,
    crit: 0.12,
    xpReward: 0,
    goldReward: 0,
    floating: false,
    aiTurnCount: 0,
    isCharging: false,
    tookDamageSinceLastTurn: false,
    skills: [],
    hudHeight: 2.25,
    scale: 0.95,
    anim: 'idle',
    motion: null,
    lastHitAt: 0,
    statuses: [],
  },
  {
    ...PREVIEW_PROGRESSION,
    id: 'preview-pedrinha',
    name: 'Pedrinha',
    className: 'Golem',
    title: 'Golem',
    team: 'enemy',
    modelPath: '/models/enemy_pedrinha.glb',
    position: [4.2, 0, -2.5],
    hp: 58,
    maxHp: 58,
    mana: 6,
    maxMana: 6,
    shield: 0,
    atk: 22,
    mag: 10,
    def: 16,
    res: 8,
    spd: 7,
    crit: 0.08,
    xpReward: 0,
    goldReward: 0,
    floating: true,
    aiTurnCount: 0,
    isCharging: false,
    tookDamageSinceLastTurn: false,
    skills: [],
    hudHeight: 1.95,
    scale: 1,
    anim: 'idle',
    motion: null,
    lastHitAt: 0,
    statuses: [],
  },
  {
    ...PREVIEW_PROGRESSION,
    id: 'preview-fada',
    name: 'Fada',
    className: 'Espírito',
    title: 'Espírito',
    team: 'enemy',
    modelPath: '/models/enemy_fada.glb',
    position: [2.8, 0, 0.2],
    hp: 38,
    maxHp: 38,
    mana: 10,
    maxMana: 10,
    shield: 0,
    atk: 8,
    mag: 22,
    def: 6,
    res: 14,
    spd: 13,
    crit: 0.1,
    xpReward: 0,
    goldReward: 0,
    floating: true,
    aiTurnCount: 0,
    isCharging: false,
    tookDamageSinceLastTurn: false,
    skills: [],
    hudHeight: 1.95,
    scale: 1,
    anim: 'idle',
    motion: null,
    lastHitAt: 0,
    statuses: [],
  },
  {
    ...PREVIEW_PROGRESSION,
    id: 'preview-rato',
    name: 'Rato',
    className: 'Roedor',
    title: 'Roedor',
    team: 'enemy',
    modelPath: '/models/enemy_rato.glb',
    position: [4.4, 0, 2.4],
    hp: 36,
    maxHp: 36,
    mana: 4,
    maxMana: 4,
    shield: 0,
    atk: 21,
    mag: 6,
    def: 6,
    res: 5,
    spd: 15,
    crit: 0.14,
    xpReward: 0,
    goldReward: 0,
    floating: false,
    aiTurnCount: 0,
    isCharging: false,
    tookDamageSinceLastTurn: false,
    skills: [],
    hudHeight: 1.25,
    scale: 1,
    anim: 'idle',
    motion: null,
    lastHitAt: 0,
    statuses: [],
  },
];

// Scenic arc positions for Party Setup 3D live preview (centered-upper arena!)
const SETUP_SHOWCASE_SLOTS: Record<number, Array<[number, number, number]>> = {
  1: [[-0.4, 0, -1.2]],
  2: [
    [-1.6, 0, -1.5],
    [0.8, 0, -0.8],
  ],
  3: [
    [-2.4, 0, -1.5],
    [-0.3, 0, -2.2],
    [1.6, 0, -1.1],
  ],
  4: [
    [-2.9, 0, -1.2],
    [-1.1, 0, -2.3],
    [0.8, 0, -2.1],
    [2.3, 0, -0.9],
  ],
};

function buildSetupPreviewActors(
  entries: Array<{
    className: HeroClassName;
    ownerUsername?: string;
    ownerColor?: string;
  }>
): Array<BattleCombatant & { lobbyOwnerColor?: string }> {
  const count = Math.min(4, entries.length);
  if (count === 0) return [];
  const slots = SETUP_SHOWCASE_SLOTS[count] ?? SETUP_SHOWCASE_SLOTS[4];

  return entries.slice(0, 4).map((entry, idx) => {
    const cls = entry.className;
    const meta = getClassMeta(cls);
    return {
      ...PREVIEW_PROGRESSION,
      id: `setup-hero-${idx}-${cls}-${entry.ownerUsername ?? 'solo'}`,
      name: cls,
      className: cls,
      ownerUsername: entry.ownerUsername,
      lobbyOwnerColor: entry.ownerColor,
      title: meta.title,
      team: 'ally',
      modelPath: resolveRenderableHeroModelPath(cls),
      position: slots[idx] ?? slots[0],
      hp: meta.base.hp,
      maxHp: meta.base.hp,
      mana: meta.base.mana,
      maxMana: meta.base.mana,
      shield: 0,
      atk: meta.base.atk,
      mag: meta.base.mag,
      def: meta.base.def,
      res: meta.base.res,
      spd: meta.base.spd,
      crit: meta.base.crit,
      xpReward: 0,
      goldReward: 0,
      floating: false,
      aiTurnCount: 0,
      isCharging: false,
      tookDamageSinceLastTurn: false,
      skills: [],
      hudHeight: meta.hudHeight,
      scale: idx === 0 ? 1.08 : 1.0,
      anim: 'idle',
      motion: null,
      lastHitAt: 0,
      statuses: [],
    };
  });
}

const LOBBY_OWNER_COLORS = ['#34d399', '#38bdf8', '#fbbf24', '#e879f9'];

export interface BattleSceneProps {
  mode: BattleSceneMode;
}

export function BattleScene({ mode }: BattleSceneProps) {
  const run = useBattleStore((s) => s.run);
  const screen = useBattleStore((s) => s.screen);
  const screenPhase = useBattleStore((s) => s.screenPhase);
  const campfireBlessingAt = useBattleStore((s) => s.campfireBlessingAt);
  const campfireBlessingOwnerId = useBattleStore(
    (s) => s.campfireBlessingOwnerId
  );
  const mpMode = useMultiplayerStore((s) => s.mode);
  const mpMembers = useMultiplayerStore((s) => s.members);
  const myPlayerId = useMultiplayerStore((s) => s.myPlayerId);
  const mpIsHost = useMultiplayerStore((s) => s.isHost);
  const activeBiomeId: BiomeId =
    mode === 'battle' || mode === 'resume'
      ? resolveBiomeId(
          run?.currentBiome ??
            run?.mapStateJson?.biomeId ??
            run?.mapStateJson?.areaId ??
            run?.biome,
          run?.currentAct ?? 1
        )
      : 'floresta';
  const activeBiomeDef = BIOMES[activeBiomeId];
  const areaTheme = getAreaConfig(
    mode === 'battle' || mode === 'resume' ? run?.currentAct ?? 1 : 1,
    activeBiomeId
  );
  const isCampfire = mode === 'campfire';
  const phase = useBattleStore((s) => s.phase);
  const pendingTargetTeam = useBattleStore((s) => s.pendingTargetTeam);
  const activeCombatantId = useBattleStore((s) => s.activeCombatantId);
  const allies = useBattleStore((s) => s.allies);
  const enemies = useBattleStore((s) => s.enemies);
  const setupPartyClasses = useBattleStore((s) => s.setupPartyClasses);
  const selectedTargetId = useBattleStore((s) => s.selectedTargetId);
  const hoveredTargetId = useBattleStore((s) => s.hoveredTargetId);
  const activeVfx = useBattleStore((s) => s.activeVfx);
  const damagePopups = useBattleStore((s) => s.damagePopups);
  const selectTarget = useBattleStore((s) => s.selectTarget);
  const setHoveredTarget = useBattleStore((s) => s.setHoveredTarget);

  const isBattle = mode === 'battle';
  const hideBars = mode !== 'battle';

  const activeHeroUnit = allies.find((a) => a.id === activeCombatantId);
  const activeHeroCtrlId = activeHeroUnit
    ? getHeroControllerId(activeHeroUnit)
    : undefined;
  const canControlActiveHero =
    mpMode !== 'multiplayer' ||
    Boolean(
      activeHeroUnit &&
        (activeHeroCtrlId ? activeHeroCtrlId === myPlayerId : mpIsHost)
    );

  const canTargetEnemy =
    isBattle &&
    screen === 'combat' &&
    canControlActiveHero &&
    ((phase === 'SELECT_TARGET' && pendingTargetTeam === 'enemy') ||
      phase === 'PLAYER_TURN' ||
      phase === 'SELECT_SKILL');
  const canTargetAlly =
    isBattle &&
    screen === 'combat' &&
    canControlActiveHero &&
    phase === 'SELECT_TARGET' &&
    pendingTargetTeam === 'ally';

  const isLobbyShowcase = mode === 'setup' && screenPhase === 'lobby';

  const setupActors = useMemo(() => {
    if (mode !== 'setup') return [];
    if (isLobbyShowcase) {
      const entries: Array<{
        className: HeroClassName;
        ownerUsername?: string;
        ownerColor?: string;
      }> = [];
      mpMembers.forEach((member, mIdx) => {
        const color = LOBBY_OWNER_COLORS[mIdx % LOBBY_OWNER_COLORS.length];
        for (const cls of member.selectedClassesJson ?? []) {
          entries.push({
            className: cls,
            ownerUsername: member.username,
            ownerColor: color,
          });
        }
      });
      return buildSetupPreviewActors(entries);
    }
    return buildSetupPreviewActors(
      setupPartyClasses.map((className) => ({ className }))
    );
  }, [mode, isLobbyShowcase, mpMembers, setupPartyClasses]);

  const activeAllies =
    mode === 'menu'
      ? MENU_SHOWCASE_ACTORS.slice(0, 4)
      : mode === 'setup'
      ? setupActors
      : allies;

  const activeEnemies =
    mode === 'menu'
      ? MENU_SHOWCASE_ACTORS.slice(4)
      : mode === 'setup' || mode === 'resume'
      ? []
      : enemies;

  return (
    <div className="fixed inset-0 z-0">
      <Canvas
        shadows="percentage"
        dpr={[1, 2]}
        camera={{ position: [0, 6.4, 11.6], fov: 40, near: 0.1, far: 80 }}
        gl={{
          antialias: true,
          toneMapping: THREE.ACESFilmicToneMapping,
          toneMappingExposure: 1.1,
        }}
      >
        <color
          attach="background"
          args={[isCampfire ? '#050812' : activeBiomeDef.fogColor]}
        />
        <fog
          attach="fog"
          args={
            isCampfire
              ? ['#050812', 5.2, 14.5]
              : activeBiomeId === 'abismo' || activeBiomeId === 'cavernas'
              ? [activeBiomeDef.fogColor, 13, 32]
              : [activeBiomeDef.fogColor, 17, 38]
          }
        />

        <CinematicCameraRig mode={mode} />

        {isCampfire ? (
          <Suspense fallback={null}>
            <CampfireDiorama
              allies={allies}
              blessingAt={campfireBlessingAt}
              blessingOwnerId={campfireBlessingOwnerId}
            />
          </Suspense>
        ) : (
          <>
            <ambientLight color={areaTheme.ambientLightColor} intensity={0.46} />
            <hemisphereLight
              args={[areaTheme.ambientLightColor, areaTheme.groundColor, 0.6]}
            />
            <directionalLight
              position={[7, 12, 6]}
              color={areaTheme.directionalLightColor}
              intensity={1.78}
              castShadow
              shadow-mapSize={[2048, 2048]}
              shadow-camera-near={1}
              shadow-camera-far={34}
              shadow-camera-left={-12}
              shadow-camera-right={12}
              shadow-camera-top={12}
              shadow-camera-bottom={-12}
              shadow-bias={-0.0004}
              shadow-radius={3.5}
            />
            <directionalLight
              position={[-8, 5, -6]}
              color={areaTheme.accentColor}
              intensity={0.5}
            />

            {/* Atmospheric area fireflies + golden/themed magic dust */}
            <Sparkles
              count={mode === 'battle' ? 45 : 75}
              scale={[16, 4.6, 12]}
              position={[0, 2.2, -0.3]}
              size={mode === 'battle' ? 2.4 : 3.2}
              speed={0.32}
              color={areaTheme.sparklePrimary}
              opacity={0.78}
            />
            <Sparkles
              count={mode === 'battle' ? 25 : 55}
              scale={[14, 4.0, 10]}
              position={[0, 2.0, 0.2]}
              size={mode === 'battle' ? 2.1 : 3.0}
              speed={0.24}
              color={areaTheme.sparkleSecondary}
              opacity={0.72}
            />

            <Suspense fallback={null}>
              <BiomeArenaEnvironment biomeId={activeBiomeId} />

              {activeAllies.map((ally) => {
                const lobbyColor = (
                  ally as BattleCombatant & { lobbyOwnerColor?: string }
                ).lobbyOwnerColor;
                return (
                  <group key={ally.id}>
                    <CombatantModel
                      combatant={ally}
                      isActiveTurn={
                        isBattle &&
                        screen === 'combat' &&
                        ally.id === activeCombatantId
                      }
                      isSelected={false}
                      isHovered={isBattle && ally.id === hoveredTargetId}
                      canTarget={canTargetAlly}
                      isOwnedByMe={
                        isBattle &&
                        mpMode === 'multiplayer' &&
                        Boolean(myPlayerId && getHeroControllerId(ally) === myPlayerId)
                      }
                      hideFloatingBar={hideBars}
                      onSelect={(id) => void selectTarget(id)}
                      onHoverChange={setHoveredTarget}
                    />
                    {isLobbyShowcase && ally.ownerUsername && (
                      <Html
                        position={[
                          ally.position[0],
                          ally.hudHeight + 0.2,
                          ally.position[2],
                        ]}
                        center
                        zIndexRange={[8, 0]}
                      >
                        <div
                          className="pointer-events-none whitespace-nowrap rounded-full border bg-slate-950/88 px-2.5 py-0.5 text-[10px] font-extrabold shadow-lg backdrop-blur-md"
                          style={{
                            borderColor: lobbyColor ?? '#34d399',
                            color: lobbyColor ?? '#a7f3d0',
                          }}
                        >
                          @{ally.ownerUsername} • {ally.className}
                        </div>
                      </Html>
                    )}
                  </group>
                );
              })}

              {(() => {
                const aliveEnemiesCount = activeEnemies.filter(
                  (e) => e.hp > 0
                ).length;
                return activeEnemies.map((enemy) => {
                  const isMajorEnemy = Boolean(
                    enemy.isBoss || enemy.isMiniBoss || enemy.isElite
                  );
                  return (
                    <CombatantModel
                      key={enemy.id}
                      combatant={enemy}
                      isActiveTurn={
                        isBattle &&
                        screen === 'combat' &&
                        enemy.id === activeCombatantId
                      }
                      isSelected={isBattle && enemy.id === selectedTargetId}
                      isHovered={isBattle && enemy.id === hoveredTargetId}
                      canTarget={canTargetEnemy}
                      hideFloatingBar={hideBars}
                      compactBar={
                        isBattle && aliveEnemiesCount >= 4 && !isMajorEnemy
                      }
                      onSelect={(id) => void selectTarget(id)}
                      onHoverChange={setHoveredTarget}
                    />
                  );
                });
              })()}
            </Suspense>

            {/* 60 FPS Shared-Geometry 3D Attack & Spell VFX (battle mode only) */}
            {isBattle && <AttackVFX events={activeVfx} />}

            {/* Impact-Synchronized Floating Damage / Heal / Shield / XP Numbers */}
            {isBattle &&
              damagePopups.map((popup) => (
                <FloatingDamageNumber key={popup.id} popup={popup} />
              ))}

            {isBattle && <VfxPruner />}
          </>
        )}
      </Canvas>
    </div>
  );
}

export default BattleScene;
