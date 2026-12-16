import { Suspense, useEffect, useMemo, useRef } from 'react';
import { Canvas, useFrame, useThree } from '@react-three/fiber';
import { Html, Sparkles, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type { HeroClassName } from '@shared/types';
import { getAreaConfig } from '@shared/data/areas';
import { findEvolutionById } from '@shared/data/evolutions';
import { getClassMeta, resolveRenderableHeroModelPath } from '../data/gameData';
import {
  useBattleStore,
  type BattleCombatant,
  type DamagePopup,
} from '../store/battleStore';
import { useMultiplayerStore } from '../store/multiplayerStore';
import { CombatantModel } from './CombatantModel';
import { AttackVFX } from './AttackVFX';

export type BattleSceneMode = 'menu' | 'setup' | 'battle' | 'campfire';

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

  const desiredPosRef = useRef(new THREE.Vector3(0, 6.4, 11.6));
  const desiredLookRef = useRef(new THREE.Vector3(0, 0.9, 0));
  const currentLookRef = useRef(new THREE.Vector3(0, 0.9, 0));

  useEffect(() => {
    if (mode === 'battle') {
      desiredPosRef.current.copy(BATTLE_CAM_POS);
      desiredLookRef.current.copy(BATTLE_CAM_LOOK);
    }
  }, [mode]);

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

    if (mode === 'setup') {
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

    // Battle mode: smooth transition into tactical isometric camera + damped hit shake
    currentLookRef.current.lerp(BATTLE_CAM_LOOK, 1 - Math.exp(-dt * 5.2));

    if (!cameraShake) {
      camera.position.lerp(BATTLE_CAM_POS, 1 - Math.exp(-dt * 4.5));
      camera.lookAt(currentLookRef.current);
      return;
    }

    const elapsed = performance.now() - cameraShake.startedAt;
    if (elapsed >= cameraShake.durationMs) {
      camera.position.lerp(BATTLE_CAM_POS, 0.35);
      camera.lookAt(currentLookRef.current);
      return;
    }

    const decay = 1 - elapsed / cameraShake.durationMs;
    const amp = cameraShake.intensity * decay * decay;
    const st = elapsed * 0.065;
    camera.position.set(
      BATTLE_CAM_POS.x + Math.sin(st * 2.1) * amp,
      BATTLE_CAM_POS.y + Math.cos(st * 2.7) * amp * 0.75,
      BATTLE_CAM_POS.z + Math.sin(st * 1.5) * amp * 0.45
    );
    camera.lookAt(BATTLE_CAM_LOOK);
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
          !blessingOwnerId || hero.ownerPlayerId === blessingOwnerId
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
  pendingClassSkillPicks: 0,
  unlockedSkillIds: [] as string[],
  masterySkillIds: [] as string[],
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
  const areaTheme = getAreaConfig(
    mode === 'battle' ? run?.currentAct ?? 1 : 1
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
  const canControlActiveHero =
    mpMode !== 'multiplayer' ||
    Boolean(
      activeHeroUnit &&
        (activeHeroUnit.ownerPlayerId
          ? activeHeroUnit.ownerPlayerId === myPlayerId
          : mpIsHost)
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
      : mode === 'setup'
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
          args={[isCampfire ? '#050812' : areaTheme.fogColor]}
        />
        <fog
          attach="fog"
          args={
            isCampfire
              ? ['#050812', 5.2, 14.5]
              : [areaTheme.fogColor, 17, 38]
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
              args={[areaTheme.ambientLightColor, '#162f1e', 0.6]}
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
              <ArenaFloresta />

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
                        Boolean(myPlayerId && ally.ownerPlayerId === myPlayerId)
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

              {activeEnemies.map((enemy) => (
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
                  onSelect={(id) => void selectTarget(id)}
                  onHoverChange={setHoveredTarget}
                />
              ))}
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
