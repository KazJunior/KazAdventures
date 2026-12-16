import {
  Suspense,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
  type MutableRefObject,
} from 'react';
import { Canvas, useFrame, useThree, type ThreeEvent } from '@react-three/fiber';
import { Html, Sparkles, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import type {
  BiomeId,
  MapDecoration,
  MapNode,
  MapNodeDifficulty,
  MapState,
  RoomMemberDTO,
  RoomVoteState,
} from '@shared/types';
import { BIOMES, resolveBiomeId } from '@shared/data/biomes';
import { inferNodeDifficulty } from '@shared/utils/mapGenerator';
import {
  PARCHMENT_SURFACE_Y,
  buildParchmentCanvasTexture,
  getMapMaxRow,
  mapDecorationToWorld,
  mapNodeToWorld,
} from '../utils/parchmentTexture';
import { sound } from '../utils/sound';

const MAP_MODEL_PATHS = [
  '/models/map/table_war_map.glb',
  '/models/map/piece_party.glb',
  '/models/map/marker_banner_skull.glb',
  '/models/map/marker_banner_boss.glb',
  '/models/map/marker_campfire.glb',
  '/models/map/marker_shop.glb',
  '/models/map/marker_event.glb',
  '/models/map/prop_mini_tree.glb',
  '/models/map/prop_mini_mountain.glb',
] as const;

MAP_MODEL_PATHS.forEach((p) => useGLTF.preload(p));

// Diagonal RPG tabletop camera offset (~52.7 deg pitch looking down at pieces)
const CAM_OFFSET_Y = 9.2;
const CAM_OFFSET_Z = 7.0;
const PAN_MIN_X = -3.2;
const PAN_MAX_X = 3.2;
const PAN_MIN_Z = -11.2;
const PAN_MAX_Z = 11.2;

export interface HoveredMapNodeInfo {
  node: MapNode;
  clientX: number;
  clientY: number;
}

export interface TabletopCameraCommand {
  target: 'party' | 'boss';
  seq: number;
}

interface LeapAnimationState {
  targetNodeId: string;
  from: [number, number, number];
  to: [number, number, number];
  startedAt: number;
  landed: boolean;
  landedAt: number;
  completed: boolean;
}

interface CameraTargetRef {
  desiredX: number;
  desiredZ: number;
  currentX: number;
  currentZ: number;
  shakeUntil: number;
  shakeIntensity: number;
}

interface TabletopMapSceneProps {
  map: MapState;
  reachableIds: Set<string>;
  locked: boolean;
  cameraCommand: TabletopCameraCommand | null;
  onHoverNode: (info: HoveredMapNodeInfo | null) => void;
  onSelectNodeCommit: (nodeId: string) => void;
  // Multiplayer cooperative route voting
  isMultiplayer?: boolean;
  voteState?: RoomVoteState | null;
  members?: RoomMemberDTO[];
  myPlayerId?: string | null;
  forcedLeapTargetId?: string | null;
  onVoteNode?: (nodeId: string) => void;
  onForcedLeapComplete?: () => void;
}

// =========================================================================
// 1. War Table + Dynamic High-Res CanvasTexture applied to ParchmentSurface
// =========================================================================
function WarTableMesh({
  map,
  reachableIds,
  biomeId,
}: {
  map: MapState;
  reachableIds: Set<string>;
  biomeId: BiomeId;
}) {
  const { scene } = useGLTF('/models/map/table_war_map.glb');
  const biomeDef = BIOMES[biomeId];

  const clonedTable = useMemo(() => {
    const clone = scene.clone(true);
    const frameTint = new THREE.Color(biomeDef.groundColor);
    const accentColor = new THREE.Color(biomeDef.accentColor);
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        if (mesh.name === 'ParchmentSurface') {
          mesh.receiveShadow = true;
          mesh.castShadow = false;
        } else {
          mesh.castShadow = true;
          mesh.receiveShadow = true;
          if (
            biomeId !== 'floresta' &&
            mesh.material &&
            !Array.isArray(mesh.material) &&
            (mesh.material as THREE.MeshStandardMaterial).isMeshStandardMaterial
          ) {
            const mat = (mesh.material as THREE.MeshStandardMaterial).clone();
            mat.color.lerp(frameTint, 0.34);
            if (biomeId === 'cavernas' || biomeId === 'abismo' || biomeId === 'vulcao') {
              mat.emissive.lerp(accentColor, 0.14);
              mat.emissiveIntensity = Math.max(mat.emissiveIntensity, 0.18);
            }
            mesh.material = mat;
          }
        }
      }
    });
    return clone;
  }, [scene, biomeId, biomeDef.groundColor, biomeDef.accentColor]);

  const parchmentTexture = useMemo(
    () => buildParchmentCanvasTexture(map, reachableIds),
    [map, reachableIds]
  );

  useEffect(() => {
    let appliedMat: THREE.MeshStandardMaterial | null = null;
    clonedTable.traverse((child) => {
      if ((child as THREE.Mesh).isMesh && child.name === 'ParchmentSurface') {
        const mesh = child as THREE.Mesh;
        appliedMat = new THREE.MeshStandardMaterial({
          map: parchmentTexture,
          color: new THREE.Color('#ffffff'),
          roughness: 0.9,
          metalness: 0.02,
        });
        mesh.material = appliedMat;
        mesh.receiveShadow = true;
      }
    });

    return () => {
      parchmentTexture.dispose();
      appliedMat?.dispose();
    };
  }, [clonedTable, parchmentTexture]);

  return <primitive object={clonedTable} />;
}

// =========================================================================
// 2. Warm Tavern / Campfire Lighting + Two Flickering Candlestick Lights
// =========================================================================
function TavernCandleLighting({
  camTargetRef,
  biomeId,
}: {
  camTargetRef: MutableRefObject<CameraTargetRef>;
  biomeId: BiomeId;
}) {
  const nwCandleRef = useRef<THREE.PointLight>(null);
  const seCandleRef = useRef<THREE.PointLight>(null);
  const lanternRef = useRef<THREE.PointLight>(null);
  const dirLightRef = useRef<THREE.DirectionalLight>(null);
  const dirTarget = useMemo(() => new THREE.Object3D(), []);
  const { scene } = useThree();

  useEffect(() => {
    scene.add(dirTarget);
    if (dirLightRef.current) {
      dirLightRef.current.target = dirTarget;
    }
    return () => {
      scene.remove(dirTarget);
    };
  }, [scene, dirTarget]);

  const biomePalette: Record<
    BiomeId,
    { dir: string; ambient: string; candleA: string; candleB: string; lantern: string }
  > = {
    floresta: {
      dir: '#ffe8c2',
      ambient: '#8e7d6c',
      candleA: '#ff9933',
      candleB: '#ff8c2b',
      lantern: '#ffbe73',
    },
    cavernas: {
      dir: '#c7e9ff',
      ambient: '#5a7899',
      candleA: '#22d3ee',
      candleB: '#a78bfa',
      lantern: '#67e8f9',
    },
    deserto: {
      dir: '#fff0c2',
      ambient: '#b38b54',
      candleA: '#fbbf24',
      candleB: '#f59e0b',
      lantern: '#fde68a',
    },
    abismo: {
      dir: '#e9d5ff',
      ambient: '#5b3d85',
      candleA: '#c084fc',
      candleB: '#e879f9',
      lantern: '#a855f7',
    },
    vulcao: {
      dir: '#ffd4b8',
      ambient: '#7c4534',
      candleA: '#f97316',
      candleB: '#ef4444',
      lantern: '#fb923c',
    },
  };
  const pal = biomePalette[biomeId];

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    const pz = camTargetRef.current.currentZ;
    const px = camTargetRef.current.currentX;

    // Flicker NW & SE candle point lights perched directly over the two candlesticks
    if (nwCandleRef.current) {
      nwCandleRef.current.intensity =
        28 + Math.sin(t * 7.3) * 3.5 + Math.cos(t * 13.1) * 2.2;
      nwCandleRef.current.position.x = -6.45 + Math.sin(t * 9.5) * 0.04;
      nwCandleRef.current.position.y = 2.05 + Math.cos(t * 11.2) * 0.03;
    }
    if (seCandleRef.current) {
      seCandleRef.current.intensity =
        26 + Math.cos(t * 6.8 + 1.4) * 3.4 + Math.sin(t * 14.3) * 2.1;
      seCandleRef.current.position.x = 6.45 + Math.cos(t * 8.9) * 0.04;
      seCandleRef.current.position.y = 1.9 + Math.sin(t * 10.6) * 0.03;
    }

    // Traveling warm overhead tavern lantern illuminating the active table region
    if (lanternRef.current) {
      lanternRef.current.position.set(
        px * 0.6 + 1.2,
        6.4,
        pz + 1.2
      );
      lanternRef.current.intensity = 24 + Math.sin(t * 4.6) * 2.0;
    }

    // Keep shadow frustum centered around the active viewed section of the 24m table
    if (dirLightRef.current) {
      dirLightRef.current.position.set(px + 5.5, 16.5, pz + 6.5);
      dirTarget.position.set(px, 0, pz);
      dirTarget.updateMatrixWorld();
    }
  });

  return (
    <>
      <ambientLight intensity={0.36} color={pal.ambient} />
      <hemisphereLight args={[pal.dir, '#140f12', 0.38]} />

      <directionalLight
        ref={dirLightRef}
        position={[5.5, 16.5, 6.5]}
        intensity={1.55}
        color={pal.dir}
        castShadow
        shadow-mapSize-width={2048}
        shadow-mapSize-height={2048}
        shadow-camera-near={2}
        shadow-camera-far={38}
        shadow-camera-left={-10}
        shadow-camera-right={10}
        shadow-camera-top={11}
        shadow-camera-bottom={-11}
        shadow-bias={-0.0004}
      />

      {/* NW Candlestick PointLight */}
      <pointLight
        ref={nwCandleRef}
        position={[-6.45, 2.05, -11.2]}
        color={pal.candleA}
        intensity={28}
        distance={22}
        decay={1.7}
      />

      {/* SE Candlestick PointLight */}
      <pointLight
        ref={seCandleRef}
        position={[6.45, 1.9, 11.0]}
        color={pal.candleB}
        intensity={26}
        distance={22}
        decay={1.7}
      />

      {/* Soft overhead lantern tracking viewed region */}
      <pointLight
        ref={lanternRef}
        position={[1.2, 6.4, 8.0]}
        color={pal.lantern}
        intensity={24}
        distance={20}
        decay={1.65}
      />
    </>
  );
}

// =========================================================================
// 3. Difficulty-Colored Combat / Elite Skull Banner (marker_banner_skull.glb)
// =========================================================================
function SkullBannerPiece({ difficulty }: { difficulty: MapNodeDifficulty }) {
  const { scene } = useGLTF('/models/map/marker_banner_skull.glb');

  const cloned = useMemo(() => {
    const root = scene.clone(true);
    const clothColor =
      difficulty === 'elite'
        ? '#991b1b'
        : difficulty === 'hard'
        ? '#c2591a'
        : '#3f6246';
    const skullColor =
      difficulty === 'elite'
        ? '#fbbf24'
        : difficulty === 'hard'
        ? '#fde09b'
        : '#e8dec8';

    root.traverse((child) => {
      if (!(child as THREE.Mesh).isMesh) return;
      const mesh = child as THREE.Mesh;
      mesh.castShadow = true;
      mesh.receiveShadow = true;

      if (mesh.name === 'FlagCloth') {
        const baseMat = mesh.material as THREE.MeshStandardMaterial;
        const mat = baseMat.clone();
        mat.color = new THREE.Color(clothColor);
        mat.roughness = 0.85;
        if (difficulty === 'elite') {
          mat.emissive = new THREE.Color('#450a0a');
          mat.emissiveIntensity = 0.35;
        }
        mesh.material = mat;
      } else if (mesh.name === 'SkullEmblem') {
        const baseMat = mesh.material as THREE.MeshStandardMaterial;
        const mat = baseMat.clone();
        mat.color = new THREE.Color(skullColor);
        mat.roughness = difficulty === 'elite' ? 0.35 : 0.65;
        mat.metalness = difficulty === 'elite' ? 0.55 : 0.05;
        if (difficulty === 'elite') {
          mat.emissive = new THREE.Color('#fbbf24');
          mat.emissiveIntensity = 0.72;
        }
        mesh.material = mat;
      }
    });

    return root;
  }, [scene, difficulty]);

  useEffect(() => {
    return () => {
      cloned.traverse((child) => {
        if ((child as THREE.Mesh).isMesh) {
          const m = (child as THREE.Mesh).material;
          if (Array.isArray(m)) m.forEach((x) => x.dispose());
          else m?.dispose();
        }
      });
    };
  }, [cloned]);

  return (
    <group scale={difficulty === 'elite' ? 1.12 : difficulty === 'hard' ? 1.04 : 0.96}>
      <primitive object={cloned} />
    </group>
  );
}

// =========================================================================
// 4. Boss Standard, Campfire (Flickering MiniFlame), Shop & Event Obelisk
// =========================================================================
function BossBannerPiece() {
  const { scene } = useGLTF('/models/map/marker_banner_boss.glb');
  const cloned = useMemo(() => {
    const r = scene.clone(true);
    r.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    return r;
  }, [scene]);

  return (
    <group scale={1.1}>
      <primitive object={cloned} />
      <Sparkles
        count={24}
        scale={[2.2, 2.2, 2.2]}
        position={[0, 1.1, 0]}
        size={3.2}
        speed={0.45}
        color="#f59e0b"
        opacity={0.75}
      />
      <Sparkles
        count={16}
        scale={[1.8, 1.8, 1.8]}
        position={[0, 0.9, 0]}
        size={3.8}
        speed={0.3}
        color="#9333ea"
        opacity={0.65}
      />
    </group>
  );
}

function CampfireMarkerPiece({ active }: { active: boolean }) {
  const { scene } = useGLTF('/models/map/marker_campfire.glb');
  const lightRef = useRef<THREE.PointLight>(null);
  const flameObjRef = useRef<THREE.Object3D | null>(null);

  const cloned = useMemo(() => {
    const r = scene.clone(true);
    r.traverse((c) => {
      if (c.name === 'MiniFlame') {
        flameObjRef.current = c;
      }
      if ((c as THREE.Mesh).isMesh) {
        c.castShadow = c.name !== 'MiniFlame';
        c.receiveShadow = true;
      }
    });
    return r;
  }, [scene]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (flameObjRef.current) {
      flameObjRef.current.scale.set(
        1 + Math.sin(t * 11) * 0.08,
        0.92 + Math.sin(t * 14.5) * 0.16 + Math.cos(t * 21) * 0.06,
        1 + Math.cos(t * 12) * 0.08
      );
      flameObjRef.current.rotation.y = Math.sin(t * 5) * 0.18;
    }
    if (lightRef.current && active) {
      lightRef.current.intensity = 3.2 + Math.sin(t * 13) * 0.6;
    }
  });

  return (
    <group scale={1.12}>
      <primitive object={cloned} />
      {active && (
        <pointLight
          ref={lightRef}
          position={[0, 0.65, 0]}
          color="#ff8524"
          intensity={3.2}
          distance={3.6}
          decay={2}
        />
      )}
    </group>
  );
}

function ShopMarkerPiece() {
  const { scene } = useGLTF('/models/map/marker_shop.glb');
  const cloned = useMemo(() => {
    const r = scene.clone(true);
    r.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    return r;
  }, [scene]);

  return <primitive object={cloned} scale={1.08} />;
}

function EventMarkerPiece() {
  const { scene } = useGLTF('/models/map/marker_event.glb');
  const crystalRef = useRef<THREE.Object3D | null>(null);
  const crystalMatRef = useRef<THREE.MeshStandardMaterial | null>(null);

  const cloned = useMemo(() => {
    const r = scene.clone(true);
    r.traverse((c) => {
      if (c.name === 'EventCrystal') {
        crystalRef.current = c;
        if ((c as THREE.Mesh).isMesh) {
          const mat = ((c as THREE.Mesh).material as THREE.MeshStandardMaterial).clone();
          (c as THREE.Mesh).material = mat;
          crystalMatRef.current = mat;
        }
      }
      if ((c as THREE.Mesh).isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    return r;
  }, [scene]);

  useEffect(() => {
    return () => {
      crystalMatRef.current?.dispose();
    };
  }, [cloned]);

  useFrame((state) => {
    const t = state.clock.elapsedTime;
    if (crystalRef.current) {
      crystalRef.current.position.y = 0.74 + Math.sin(t * 2.8) * 0.05;
      crystalRef.current.rotation.y = t * 1.1;
    }
    if (crystalMatRef.current) {
      const pulse = 0.5 + 0.5 * Math.sin(t * 3.2);
      crystalMatRef.current.emissive.setRGB(
        0.55 - pulse * 0.35,
        0.24 + pulse * 0.58,
        0.98
      );
      crystalMatRef.current.emissiveIntensity = 1.6 + pulse * 1.4;
    }
  });

  return <primitive object={cloned} scale={1.12} />;
}

// =========================================================================
// 5. Interactive Node Wrapper (Rings, Hover Lift, Completed Seal, Click)
// =========================================================================
function MapNodePiece({
  node,
  position,
  isReachable,
  isCompleted,
  isCurrent,
  locked,
  dragMovedRef,
  onHover,
  onSelect,
  voters = [],
  isMyVote = false,
}: {
  node: MapNode;
  position: [number, number, number];
  isReachable: boolean;
  isCompleted: boolean;
  isCurrent: boolean;
  locked: boolean;
  dragMovedRef: MutableRefObject<boolean>;
  onHover: (info: HoveredMapNodeInfo | null) => void;
  onSelect: (node: MapNode) => void;
  voters?: string[];
  isMyVote?: boolean;
}) {
  const [hovered, setHovered] = useState(false);
  const liftGroupRef = useRef<THREE.Group>(null);
  const reachRingRef = useRef<THREE.Mesh>(null);
  const eliteRingRef = useRef<THREE.Mesh>(null);

  const difficulty = inferNodeDifficulty(node) ?? 'easy';
  const isCompletedNonStart = isCompleted && node.type !== 'start';
  const isBoss = node.type === 'boss';
  const isElite = node.type === 'elite' && !isCompletedNonStart;

  useEffect(() => {
    if (!hovered) return;
    const prev = document.body.style.cursor;
    document.body.style.cursor = isReachable && !locked ? 'pointer' : 'help';
    return () => {
      document.body.style.cursor = prev;
    };
  }, [hovered, isReachable, locked]);

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const t = state.clock.elapsedTime;

    // Smooth hover lift for selectable pieces
    if (liftGroupRef.current) {
      const targetY = hovered && isReachable && !locked ? 0.24 : 0;
      liftGroupRef.current.position.y = THREE.MathUtils.lerp(
        liftGroupRef.current.position.y,
        targetY,
        1 - Math.exp(-dt * 14)
      );
    }

    // Rotating golden beacon ring under reachable nodes
    if (reachRingRef.current) {
      reachRingRef.current.rotation.z = t * 1.4;
      const s = 1 + Math.sin(t * 4.2) * 0.08 + (hovered ? 0.1 : 0);
      reachRingRef.current.scale.set(s, s, 1);
    }

    // Pulsing crimson threat ring under Elite skull banners
    if (eliteRingRef.current) {
      const s = 1 + Math.sin(t * 3.4) * 0.1;
      eliteRingRef.current.scale.set(s, s, 1);
    }
  });

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHovered(true);
    onHover({
      node,
      clientX: e.nativeEvent.clientX,
      clientY: e.nativeEvent.clientY,
    });
  };

  const handlePointerMove = (e: ThreeEvent<PointerEvent>) => {
    if (!hovered) return;
    e.stopPropagation();
    onHover({
      node,
      clientX: e.nativeEvent.clientX,
      clientY: e.nativeEvent.clientY,
    });
  };

  const handlePointerOut = (e: ThreeEvent<PointerEvent>) => {
    e.stopPropagation();
    setHovered(false);
    onHover(null);
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    e.stopPropagation();
    if (dragMovedRef.current || locked || !isReachable) return;
    onSelect(node);
  };

  return (
    <group position={position}>
      {/* Generous invisible cylinder hitbox for reliable hover & click */}
      <mesh
        position={[0, isBoss ? 0.95 : 0.55, 0]}
        onPointerOver={handlePointerOver}
        onPointerMove={handlePointerMove}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      >
        <cylinderGeometry
          args={[isBoss ? 0.78 : 0.55, isBoss ? 0.78 : 0.55, isBoss ? 1.9 : 1.15, 10]}
        />
        <meshBasicMaterial transparent opacity={0} depthWrite={false} />
      </mesh>

      {/* Glowing rotating selection ring on parchment for reachable nodes (cyan/emerald when voted by me) */}
      {isReachable && !locked && (
        <group position={[0, 0.025, 0]}>
          <mesh ref={reachRingRef} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry
              args={[isBoss ? 0.68 : 0.44, isBoss ? 0.86 : 0.58, 28]}
            />
            <meshBasicMaterial
              color={
                isMyVote
                  ? '#34d399'
                  : hovered
                  ? '#fef08a'
                  : '#fbbf24'
              }
              transparent
              opacity={isMyVote || hovered ? 0.96 : 0.8}
              side={THREE.DoubleSide}
            />
          </mesh>
          {/* Dashed outer halo ring */}
          <mesh rotation={[-Math.PI / 2, 0, 0]} position={[0, -0.005, 0]}>
            <ringGeometry
              args={[isBoss ? 0.88 : 0.60, isBoss ? 0.95 : 0.66, 28]}
            />
            <meshBasicMaterial
              color={isMyVote ? '#10b981' : '#f59e0b'}
              transparent
              opacity={isMyVote ? 0.65 : 0.38}
              side={THREE.DoubleSide}
            />
          </mesh>
        </group>
      )}

      {/* Compact Co-op Vote Badge floating cleanly above pieces with votes */}
      {voters.length > 0 && (
        <Html
          position={[0, isBoss ? 2.15 : 1.48, 0]}
          center
          zIndexRange={[18, 5]}
          style={{ pointerEvents: 'none' }}
        >
          <div
            className={`whitespace-nowrap rounded-lg border px-2 py-0.5 text-[10px] font-bold shadow-[0_6px_18px_rgba(0,0,0,0.85)] backdrop-blur-md transition ${
              isMyVote
                ? 'border-emerald-400/90 bg-emerald-950/92 text-emerald-100 ring-1 ring-emerald-400/40'
                : 'border-amber-400/75 bg-slate-950/90 text-amber-100'
            }`}
          >
            🗳 {voters.length}:{' '}
            <span className="font-semibold">
              {voters.map((u) => `@${u}`).join(', ')}
            </span>
          </div>
        </Html>
      )}

      {/* Pulsing crimson aura ring on the base of Elite nodes */}
      {isElite && (
        <mesh
          ref={eliteRingRef}
          rotation={[-Math.PI / 2, 0, 0]}
          position={[0, 0.018, 0]}
        >
          <ringGeometry args={[0.36, 0.52, 24]} />
          <meshBasicMaterial
            color="#dc2626"
            transparent
            opacity={0.62}
            side={THREE.DoubleSide}
          />
        </mesh>
      )}

      {/* 3D Model Piece (or low carved wax seal disc if already completed!) */}
      <group ref={liftGroupRef}>
        {node.type === 'start' ? (
          // Subtle carved bronze camp disc at starting position
          <mesh position={[0, 0.02, 0]} receiveShadow>
            <cylinderGeometry args={[0.42, 0.48, 0.04, 16]} />
            <meshStandardMaterial
              color="#5c4527"
              roughness={0.6}
              metalness={0.45}
            />
          </mesh>
        ) : isCompletedNonStart ? (
          // Low wax seal medallion keeping the conquered path visually clean behind the player
          <group position={[0, 0.025, 0]}>
            <mesh castShadow receiveShadow>
              <cylinderGeometry args={[0.28, 0.33, 0.05, 14]} />
              <meshStandardMaterial
                color={isCurrent ? '#b45309' : '#7f1d1d'}
                roughness={0.55}
                metalness={0.2}
              />
            </mesh>
            <mesh position={[0, 0.028, 0]}>
              <cylinderGeometry args={[0.19, 0.19, 0.015, 12]} />
              <meshStandardMaterial
                color="#d97706"
                roughness={0.4}
                metalness={0.7}
              />
            </mesh>
          </group>
        ) : node.type === 'combat' || node.type === 'elite' ? (
          <SkullBannerPiece difficulty={difficulty} />
        ) : node.type === 'boss' ? (
          <BossBannerPiece />
        ) : node.type === 'campfire' ? (
          <CampfireMarkerPiece active={!isCompletedNonStart} />
        ) : node.type === 'shop' ? (
          <ShopMarkerPiece />
        ) : (
          <EventMarkerPiece />
        )}
      </group>
    </group>
  );
}

// =========================================================================
// 6. Topographic Relief Decorations (prop_mini_tree & prop_mini_mountain)
// =========================================================================
function MapDecorationsLayer({
  decorations,
}: {
  decorations: MapDecoration[];
}) {
  const treeGltf = useGLTF('/models/map/prop_mini_tree.glb');
  const mountainGltf = useGLTF('/models/map/prop_mini_mountain.glb');

  const items = useMemo(() => {
    return decorations.map((d) => {
      const src = d.kind === 'mountain' ? mountainGltf.scene : treeGltf.scene;
      const clone = src.clone(true);
      clone.traverse((c) => {
        if ((c as THREE.Mesh).isMesh) {
          c.castShadow = true;
          c.receiveShadow = true;
        }
      });
      return {
        deco: d,
        pos: mapDecorationToWorld(d.x, d.y),
        obj: clone,
      };
    });
  }, [decorations, treeGltf.scene, mountainGltf.scene]);

  return (
    <group>
      {items.map(({ deco, pos, obj }) => (
        <primitive
          key={deco.id}
          object={obj}
          position={pos}
          rotation={[0, deco.rotation, 0]}
          scale={deco.scale * (deco.kind === 'mountain' ? 0.92 : 0.82)}
        />
      ))}
    </group>
  );
}

// =========================================================================
// 7. 3D Party Figurine (piece_party.glb) with Inscryption Parabolic Leap
// =========================================================================
function PartyFigurine({
  restPosition,
  leapRef,
  camTargetRef,
  onLeapComplete,
}: {
  restPosition: [number, number, number];
  leapRef: MutableRefObject<LeapAnimationState | null>;
  camTargetRef: MutableRefObject<CameraTargetRef>;
  onLeapComplete: (nodeId: string) => void;
}) {
  const { scene } = useGLTF('/models/map/piece_party.glb');
  const groupRef = useRef<THREE.Group>(null);
  const impactRingRef = useRef<THREE.Mesh>(null);
  const torchLightRef = useRef<THREE.PointLight>(null);

  const cloned = useMemo(() => {
    const r = scene.clone(true);
    r.traverse((c) => {
      if ((c as THREE.Mesh).isMesh) {
        c.castShadow = true;
        c.receiveShadow = true;
      }
    });
    return r;
  }, [scene]);

  // Keep figurine synced to restPosition when idle
  useEffect(() => {
    if (!leapRef.current && groupRef.current) {
      groupRef.current.position.set(
        restPosition[0],
        restPosition[1],
        restPosition[2]
      );
      groupRef.current.rotation.set(0, 0, 0);
    }
  }, [restPosition, leapRef]);

  useFrame((state) => {
    const g = groupRef.current;
    if (!g) return;

    const tClock = state.clock.elapsedTime;
    if (torchLightRef.current) {
      torchLightRef.current.intensity = 4.2 + Math.sin(tClock * 12.5) * 0.7;
    }

    const leap = leapRef.current;
    if (!leap) {
      // Subtle grounded tabletop presence
      g.position.set(restPosition[0], restPosition[1], restPosition[2]);
      g.rotation.set(0, Math.sin(tClock * 1.1) * 0.06, 0);
      if (impactRingRef.current) {
        impactRingRef.current.visible = false;
      }
      return;
    }

    const now = performance.now();
    const durationMs = 550;
    const rawT = Math.min(1, (now - leap.startedAt) / durationMs);
    // Smooth easeInOutCubic for horizontal flight
    const eased =
      rawT < 0.5
        ? 4 * rawT * rawT * rawT
        : 1 - Math.pow(-2 * rawT + 2, 3) / 2;

    const x = THREE.MathUtils.lerp(leap.from[0], leap.to[0], eased);
    const z = THREE.MathUtils.lerp(leap.from[2], leap.to[2], eased);
    // Parabolic arc peaking at +1.4m above parchment
    const arcY = 4 * rawT * (1 - rawT) * 1.4;
    const y = leap.to[1] + arcY;

    g.position.set(x, y, z);

    // Subtle forward tilt in direction of leap
    const dx = leap.to[0] - leap.from[0];
    const dz = leap.to[2] - leap.from[2];
    const dist = Math.hypot(dx, dz) || 1;
    const tiltAmount = Math.sin(rawT * Math.PI) * 0.26;
    g.rotation.set((dz / dist) * tiltAmount, 0, -(dx / dist) * tiltAmount);

    // Gently track leaping piece with the camera
    camTargetRef.current.desiredX = THREE.MathUtils.clamp(
      x * 0.55,
      PAN_MIN_X,
      PAN_MAX_X
    );
    camTargetRef.current.desiredZ = THREE.MathUtils.clamp(
      z,
      PAN_MIN_Z,
      PAN_MAX_Z
    );

    if (rawT >= 1 && !leap.landed) {
      leap.landed = true;
      leap.landedAt = now;
      g.position.set(leap.to[0], leap.to[1], leap.to[2]);
      g.rotation.set(0, 0, 0);

      // Dry wooden impact clack + tabletop micro camera shake!
      sound.playWoodClack();
      camTargetRef.current.shakeUntil = now + 170;
      camTargetRef.current.shakeIntensity = 0.14;
    }

    // Expanding golden impact ring during the 250ms dramatic pause after landing
    if (leap.landed && impactRingRef.current) {
      const landElapsed = (now - leap.landedAt) / 250;
      const p = Math.min(1, landElapsed);
      impactRingRef.current.visible = p < 1;
      impactRingRef.current.position.set(leap.to[0], leap.to[1] + 0.03, leap.to[2]);
      const sc = 0.45 + p * 1.25;
      impactRingRef.current.scale.set(sc, sc, 1);
      const mat = impactRingRef.current.material as THREE.MeshBasicMaterial;
      mat.opacity = (1 - p) * 0.85;
    }

    if (leap.landed && !leap.completed && now - leap.landedAt >= 250) {
      leap.completed = true;
      onLeapComplete(leap.targetNodeId);
    }
  });

  return (
    <>
      <group ref={groupRef} position={restPosition} scale={1.08}>
        <primitive object={cloned} />
        <pointLight
          ref={torchLightRef}
          position={[0.3, 1.15, 0.15]}
          color="#ffaa3b"
          intensity={4.2}
          distance={4.2}
          decay={2}
        />
      </group>

      {/* Landing dust/gold shockwave ring */}
      <mesh
        ref={impactRingRef}
        visible={false}
        rotation={[-Math.PI / 2, 0, 0]}
      >
        <ringGeometry args={[0.35, 0.52, 24]} />
        <meshBasicMaterial
          color="#fde047"
          transparent
          opacity={0.85}
          side={THREE.DoubleSide}
        />
      </mesh>
    </>
  );
}

// =========================================================================
// 8. Tabletop Camera Controller (Scroll Z + Click-Drag Pan + Jump Lerp)
// =========================================================================
function TabletopCameraRig({
  camTargetRef,
  dragMovedRef,
}: {
  camTargetRef: MutableRefObject<CameraTargetRef>;
  dragMovedRef: MutableRefObject<boolean>;
}) {
  const { camera, gl } = useThree();
  const isDraggingRef = useRef(false);
  const lastPtrRef = useRef({ x: 0, y: 0, downX: 0, downY: 0 });
  const lookVec = useMemo(() => new THREE.Vector3(), []);

  useEffect(() => {
    const dom = gl.domElement;

    const handleWheel = (e: WheelEvent) => {
      e.preventDefault();
      // Scroll up (negative deltaY) moves toward Boss (-Z); scroll down moves toward Start (+Z)
      const step = Math.sign(e.deltaY) * Math.min(2.1, Math.abs(e.deltaY) * 0.012 + 0.55);
      camTargetRef.current.desiredZ = THREE.MathUtils.clamp(
        camTargetRef.current.desiredZ + step,
        PAN_MIN_Z,
        PAN_MAX_Z
      );
    };

    const handlePointerDown = (e: PointerEvent) => {
      if (e.button !== 0 && e.button !== 1 && e.button !== 2) return;
      isDraggingRef.current = true;
      dragMovedRef.current = false;
      lastPtrRef.current = {
        x: e.clientX,
        y: e.clientY,
        downX: e.clientX,
        downY: e.clientY,
      };
    };

    const handlePointerMove = (e: PointerEvent) => {
      if (!isDraggingRef.current) return;
      const dx = e.clientX - lastPtrRef.current.x;
      const dy = e.clientY - lastPtrRef.current.y;
      lastPtrRef.current.x = e.clientX;
      lastPtrRef.current.y = e.clientY;

      if (
        !dragMovedRef.current &&
        Math.hypot(
          e.clientX - lastPtrRef.current.downX,
          e.clientY - lastPtrRef.current.downY
        ) > 6
      ) {
        dragMovedRef.current = true;
      }

      if (dragMovedRef.current) {
        const panScale = 0.017;
        camTargetRef.current.desiredX = THREE.MathUtils.clamp(
          camTargetRef.current.desiredX - dx * panScale,
          PAN_MIN_X,
          PAN_MAX_X
        );
        camTargetRef.current.desiredZ = THREE.MathUtils.clamp(
          camTargetRef.current.desiredZ - dy * panScale * 1.25,
          PAN_MIN_Z,
          PAN_MAX_Z
        );
      }
    };

    const handlePointerUp = () => {
      isDraggingRef.current = false;
      // Clear drag flag right after click events settle
      window.setTimeout(() => {
        dragMovedRef.current = false;
      }, 40);
    };

    dom.addEventListener('wheel', handleWheel, { passive: false });
    dom.addEventListener('pointerdown', handlePointerDown);
    window.addEventListener('pointermove', handlePointerMove);
    window.addEventListener('pointerup', handlePointerUp);

    return () => {
      dom.removeEventListener('wheel', handleWheel);
      dom.removeEventListener('pointerdown', handlePointerDown);
      window.removeEventListener('pointermove', handlePointerMove);
      window.removeEventListener('pointerup', handlePointerUp);
    };
  }, [gl, camTargetRef, dragMovedRef]);

  useFrame((_, delta) => {
    const dt = Math.min(delta, 0.05);
    const alpha = 1 - Math.exp(-dt * 6.5);
    const state = camTargetRef.current;

    state.currentX = THREE.MathUtils.lerp(state.currentX, state.desiredX, alpha);
    state.currentZ = THREE.MathUtils.lerp(state.currentZ, state.desiredZ, alpha);

    // Subtle tabletop wood-impact camera shake on figurine landing
    let shakeX = 0;
    let shakeY = 0;
    const now = performance.now();
    if (now < state.shakeUntil) {
      const rem = (state.shakeUntil - now) / 170;
      const amp = state.shakeIntensity * rem;
      shakeX = (Math.random() * 2 - 1) * amp;
      shakeY = (Math.random() * 2 - 1) * amp;
    }

    camera.position.set(
      state.currentX + shakeX,
      CAM_OFFSET_Y + shakeY,
      state.currentZ + CAM_OFFSET_Z
    );
    lookVec.set(state.currentX, 0.25, state.currentZ - 0.55);
    camera.lookAt(lookVec);
  });

  return null;
}

// =========================================================================
// 9. Main 3D Tabletop Map Scene
// =========================================================================
export function TabletopMapScene({
  map,
  reachableIds,
  locked,
  cameraCommand,
  onHoverNode,
  onSelectNodeCommit,
  isMultiplayer = false,
  voteState = null,
  members = [],
  myPlayerId = null,
  forcedLeapTargetId = null,
  onVoteNode,
  onForcedLeapComplete,
}: TabletopMapSceneProps) {
  const maxRow = useMemo(() => getMapMaxRow(map), [map]);
  const completedSet = useMemo(
    () => new Set(map.completedNodeIds),
    [map.completedNodeIds]
  );

  const nodePositions = useMemo(() => {
    const out = new Map<string, [number, number, number]>();
    for (const node of map.nodes) {
      out.set(node.id, mapNodeToWorld(node, maxRow));
    }
    return out;
  }, [map.nodes, maxRow]);

  const currentNode = useMemo(
    () => map.nodes.find((n) => n.id === map.currentNodeId) ?? map.nodes[0],
    [map.nodes, map.currentNodeId]
  );

  const partyRestPos = useMemo<[number, number, number]>(() => {
    const base = nodePositions.get(currentNode.id) ?? [0, PARCHMENT_SURFACE_Y, 10.5];
    // If the current node is not completed and not start (still has a tall piece), offset slightly forward
    const hasStandingMarker =
      currentNode.type !== 'start' && !completedSet.has(currentNode.id);
    return hasStandingMarker
      ? [base[0], base[1], base[2] + 0.45]
      : [base[0], base[1], base[2]];
  }, [nodePositions, currentNode, completedSet]);

  const bossPos = useMemo<[number, number, number]>(() => {
    const boss = map.nodes.find((n) => n.type === 'boss');
    return (boss && nodePositions.get(boss.id)) || [0, PARCHMENT_SURFACE_Y, -10.5];
  }, [map.nodes, nodePositions]);

  const camTargetRef = useRef<CameraTargetRef>({
    desiredX: THREE.MathUtils.clamp(partyRestPos[0] * 0.5, PAN_MIN_X, PAN_MAX_X),
    desiredZ: THREE.MathUtils.clamp(partyRestPos[2], PAN_MIN_Z, PAN_MAX_Z),
    currentX: THREE.MathUtils.clamp(partyRestPos[0] * 0.5, PAN_MIN_X, PAN_MAX_X),
    currentZ: THREE.MathUtils.clamp(partyRestPos[2], PAN_MIN_Z, PAN_MAX_Z),
    shakeUntil: 0,
    shakeIntensity: 0,
  });

  const dragMovedRef = useRef(false);
  const leapRef = useRef<LeapAnimationState | null>(null);
  const forcedLeapActiveRef = useRef(false);
  const [leaping, setLeaping] = useState(false);

  // Build map of nodeId -> list of voter usernames (for co-op map route voting)
  const { votersByNodeId, myVotedNodeId } = useMemo(() => {
    const byNode = new Map<string, string[]>();
    let mine: string | null = null;
    if (
      isMultiplayer &&
      voteState &&
      voteState.topic === 'map_node' &&
      voteState.contextId === map.currentNodeId
    ) {
      const nameByPlayer = new Map(
        members.map((m) => [m.playerId, m.username])
      );
      for (const [playerId, nodeId] of Object.entries(voteState.votes ?? {})) {
        const list = byNode.get(nodeId) ?? [];
        list.push(nameByPlayer.get(playerId) ?? 'Jogador');
        byNode.set(nodeId, list);
        if (playerId === myPlayerId) {
          mine = nodeId;
        }
      }
    }
    return { votersByNodeId: byNode, myVotedNodeId: mine };
  }, [isMultiplayer, voteState, map.currentNodeId, members, myPlayerId]);

  // Recenter smoothly on party whenever currentNode changes (after returning from a battle/event!)
  useEffect(() => {
    leapRef.current = null;
    forcedLeapActiveRef.current = false;
    setLeaping(false);
    camTargetRef.current.desiredX = THREE.MathUtils.clamp(
      partyRestPos[0] * 0.5,
      PAN_MIN_X,
      PAN_MAX_X
    );
    camTargetRef.current.desiredZ = THREE.MathUtils.clamp(
      partyRestPos[2],
      PAN_MIN_Z,
      PAN_MAX_Z
    );
  }, [map.currentNodeId, partyRestPos]);

  // Synchronized co-op leap triggered by server vote resolution
  useEffect(() => {
    if (!forcedLeapTargetId) return;
    if (leapRef.current && leapRef.current.targetNodeId === forcedLeapTargetId) {
      return;
    }
    const dest = nodePositions.get(forcedLeapTargetId);
    if (!dest) {
      onForcedLeapComplete?.();
      return;
    }

    onHoverNode(null);
    forcedLeapActiveRef.current = true;
    setLeaping(true);
    sound.playWoodPickup();

    leapRef.current = {
      targetNodeId: forcedLeapTargetId,
      from: [...partyRestPos],
      to: [dest[0], dest[1], dest[2] + 0.32],
      startedAt: performance.now(),
      landed: false,
      landedAt: 0,
      completed: false,
    };
  }, [forcedLeapTargetId, nodePositions, partyRestPos, onHoverNode, onForcedLeapComplete]);

  // Handle explicit HUD camera jump commands ("Centralizar Party" / "Ver Chefe")
  useEffect(() => {
    if (!cameraCommand) return;
    if (cameraCommand.target === 'boss') {
      camTargetRef.current.desiredX = 0;
      camTargetRef.current.desiredZ = THREE.MathUtils.clamp(
        bossPos[2] + 1.2,
        PAN_MIN_Z,
        PAN_MAX_Z
      );
    } else {
      camTargetRef.current.desiredX = THREE.MathUtils.clamp(
        partyRestPos[0] * 0.5,
        PAN_MIN_X,
        PAN_MAX_X
      );
      camTargetRef.current.desiredZ = THREE.MathUtils.clamp(
        partyRestPos[2],
        PAN_MIN_Z,
        PAN_MAX_Z
      );
    }
  }, [cameraCommand, bossPos, partyRestPos]);

  const handleSelectNode = useCallback(
    (targetNode: MapNode) => {
      if (locked || leaping || !reachableIds.has(targetNode.id)) return;

      // In multiplayer co-op, clicking a reachable node casts/switches the player's vote
      if (isMultiplayer) {
        sound.playClick();
        onVoteNode?.(targetNode.id);
        return;
      }

      const dest = nodePositions.get(targetNode.id);
      if (!dest) return;

      onHoverNode(null);
      forcedLeapActiveRef.current = false;
      setLeaping(true);
      sound.playWoodPickup();

      leapRef.current = {
        targetNodeId: targetNode.id,
        from: [...partyRestPos],
        to: [dest[0], dest[1], dest[2] + 0.32],
        startedAt: performance.now(),
        landed: false,
        landedAt: 0,
        completed: false,
      };
    },
    [
      locked,
      leaping,
      reachableIds,
      isMultiplayer,
      onVoteNode,
      nodePositions,
      partyRestPos,
      onHoverNode,
    ]
  );

  const handleLeapComplete = useCallback(
    (nodeId: string) => {
      if (forcedLeapActiveRef.current) {
        forcedLeapActiveRef.current = false;
        onForcedLeapComplete?.();
        return;
      }
      onSelectNodeCommit(nodeId);
    },
    [onSelectNodeCommit, onForcedLeapComplete]
  );

  const act = map.act ?? 1;
  const biomeId = resolveBiomeId(map.biomeId ?? map.areaId, act);
  const biomeDef = BIOMES[biomeId];
  const interactionLocked = locked || leaping;

  return (
    <div
      className="fixed inset-0 z-10 select-none"
      style={{ backgroundColor: biomeDef.fogColor }}
    >
      <Canvas
        shadows
        dpr={[1, 2]}
        camera={{
          position: [
            camTargetRef.current.currentX,
            CAM_OFFSET_Y,
            camTargetRef.current.currentZ + CAM_OFFSET_Z,
          ],
          fov: 42,
          near: 0.2,
          far: 80,
        }}
        gl={{ antialias: true, toneMapping: THREE.ACESFilmicToneMapping }}
        onPointerMissed={() => onHoverNode(null)}
      >
        <color attach="background" args={[biomeDef.fogColor]} />
        <fog attach="fog" args={[biomeDef.fogColor, 18, 46]} />

        <TavernCandleLighting camTargetRef={camTargetRef} biomeId={biomeId} />
        <TabletopCameraRig
          camTargetRef={camTargetRef}
          dragMovedRef={dragMovedRef}
        />

        <Suspense fallback={null}>
          {/* War Table + Procedural 1024x2048 CanvasTexture Parchment */}
          <WarTableMesh map={map} reachableIds={reachableIds} biomeId={biomeId} />

          {/* Free-space Topographic 3D Trees & Mountains */}
          {map.decorations && map.decorations.length > 0 && (
            <MapDecorationsLayer decorations={map.decorations} />
          )}

          {/* All 3D Map Node Miniatures */}
          {map.nodes.map((node) => {
            const pos = nodePositions.get(node.id);
            if (!pos) return null;
            return (
              <MapNodePiece
                key={node.id}
                node={node}
                position={pos}
                isReachable={reachableIds.has(node.id)}
                isCompleted={completedSet.has(node.id)}
                isCurrent={node.id === map.currentNodeId}
                locked={interactionLocked}
                dragMovedRef={dragMovedRef}
                onHover={onHoverNode}
                onSelect={handleSelectNode}
                voters={votersByNodeId.get(node.id) ?? []}
                isMyVote={myVotedNodeId === node.id}
              />
            );
          })}

          {/* 3D Party Figurine with Parabolic Leap Animation */}
          <PartyFigurine
            restPosition={partyRestPos}
            leapRef={leapRef}
            camTargetRef={camTargetRef}
            onLeapComplete={handleLeapComplete}
          />

          {/* Biome-themed floating atmospheric particles above the war map */}
          <Sparkles
            count={54}
            scale={[14, 4.5, 26]}
            position={[0, 2.2, 0]}
            size={2.3}
            speed={biomeId === 'vulcao' ? 0.34 : 0.2}
            color={biomeDef.accentColor}
            opacity={0.42}
          />
        </Suspense>
      </Canvas>
    </div>
  );
}

export default TabletopMapScene;
