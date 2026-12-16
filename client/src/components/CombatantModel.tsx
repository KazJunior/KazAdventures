import { Component, Suspense, useEffect, useMemo, useRef, type ReactNode } from 'react';
import { useFrame, type ThreeEvent } from '@react-three/fiber';
import { Html, Sparkles, useGLTF } from '@react-three/drei';
import * as THREE from 'three';
import { ENEMIES_CATALOG } from '@shared/data/enemies';
import { findEvolutionById } from '@shared/data/evolutions';
import {
  AlertTriangle,
  Clock,
  Crosshair,
  Crown,
  Droplets,
  Flame,
  Heart,
  RefreshCw,
  Shield,
  ShieldAlert,
  ShieldCheck,
  Skull,
  Sparkles as SparklesIcon,
  Sword,
  Target,
  Zap,
} from 'lucide-react';
import type { BattleCombatant } from '../store/battleStore';
import type { ActiveStatusEffect } from '../data/gameData';

export function StatusBadge({ status }: { status: ActiveStatusEffect }) {
  switch (status.type) {
    case 'provocar':
      return (
        <span
          title={`Provocar (${status.turns}t)`}
          className="inline-flex items-center gap-0.5 rounded bg-amber-950/95 border border-amber-400/70 px-1 py-0.5 text-[9px] font-bold text-amber-200"
        >
          <Crosshair className="h-2.5 w-2.5 text-amber-300" />
          {status.turns}
        </span>
      );
    case 'veneno':
      return (
        <span
          title={`Veneno (${status.turns}t): 8% HP/t`}
          className="inline-flex items-center gap-0.5 rounded bg-lime-950/95 border border-lime-400/70 px-1 py-0.5 text-[9px] font-bold text-lime-200"
        >
          <Droplets className="h-2.5 w-2.5 text-lime-400" />
          {status.turns}
        </span>
      );
    case 'sangramento':
      return (
        <span
          title={`Sangramento (${status.turns}t): 7% HP/t`}
          className="inline-flex items-center gap-0.5 rounded bg-red-950/95 border border-red-400/70 px-1 py-0.5 text-[9px] font-bold text-red-200"
        >
          <Flame className="h-2.5 w-2.5 text-red-400" />
          {status.turns}
        </span>
      );
    case 'hex':
      return (
        <span
          title={`Hex (${status.turns}t): -25% DEF/RES`}
          className="inline-flex items-center gap-0.5 rounded bg-purple-950/95 border border-purple-400/70 px-1 py-0.5 text-[9px] font-bold text-purple-200"
        >
          <Skull className="h-2.5 w-2.5 text-purple-300" />
          {status.turns}
        </span>
      );
    case 'escudo':
      return (
        <span
          title={`Escudo (${status.turns}t)`}
          className="inline-flex items-center gap-0.5 rounded bg-yellow-950/95 border border-yellow-300/70 px-1 py-0.5 text-[9px] font-bold text-yellow-200"
        >
          <Shield className="h-2.5 w-2.5 text-yellow-300" />
          {status.turns}
        </span>
      );
    case 'foco':
      return (
        <span
          title="Foco: -40% dano até o próximo turno"
          className="inline-flex items-center gap-0.5 rounded bg-sky-950/95 border border-sky-400/70 px-1 py-0.5 text-[9px] font-bold text-sky-200"
        >
          <SparklesIcon className="h-2.5 w-2.5 text-sky-300" />
          F
        </span>
      );
    case 'atk_down':
      return (
        <span
          title={`-25% ATK (${status.turns}t)`}
          className="inline-flex items-center gap-0.5 rounded bg-orange-950/95 border border-orange-400/70 px-1 py-0.5 text-[9px] font-bold text-orange-200"
        >
          <Sword className="h-2.5 w-2.5 text-orange-400" />
          {status.turns}
        </span>
      );
    case 'def_up':
      return (
        <span
          title={`+30% DEF (${status.turns}t)`}
          className="inline-flex items-center gap-0.5 rounded bg-teal-950/95 border border-teal-400/70 px-1 py-0.5 text-[9px] font-bold text-teal-200"
        >
          <ShieldAlert className="h-2.5 w-2.5 text-teal-300" />
          {status.turns}
        </span>
      );
    case 'contra_ataque':
      return (
        <span
          title={`Contra-ataque (${status.turns}t): devolve 60% do dano`}
          className="inline-flex items-center gap-0.5 rounded bg-cyan-950/95 border border-cyan-400/75 px-1 py-0.5 text-[9px] font-bold text-cyan-200"
        >
          <RefreshCw className="h-2.5 w-2.5 text-cyan-300" />
          {status.turns}
        </span>
      );
    case 'marcado':
      return (
        <span
          title={`Marcado (${status.turns}t): +30% dano recebido, +25% crit`}
          className="inline-flex items-center gap-0.5 rounded bg-rose-950/95 border border-rose-400/80 px-1 py-0.5 text-[9px] font-bold text-rose-200"
        >
          <Target className="h-2.5 w-2.5 text-rose-400" />
          {status.turns}
        </span>
      );
    case 'guardiao':
      return (
        <span
          title={`Guardião (${status.turns}t): 50% do dano redirecionado`}
          className="inline-flex items-center gap-0.5 rounded bg-amber-950/95 border border-amber-300/80 px-1 py-0.5 text-[9px] font-bold text-amber-200"
        >
          <ShieldCheck className="h-2.5 w-2.5 text-amber-300" />
          {status.turns}
        </span>
      );
    case 'regeneracao':
      return (
        <span
          title={`Regeneração (${status.turns}t): +10% HP/t`}
          className="inline-flex items-center gap-0.5 rounded bg-emerald-950/95 border border-emerald-400/75 px-1 py-0.5 text-[9px] font-bold text-emerald-200"
        >
          <Heart className="h-2.5 w-2.5 text-emerald-400" />
          {status.turns}
        </span>
      );
    case 'lento':
      return (
        <span
          title={`Lento (${status.turns}t): -30% SPD`}
          className="inline-flex items-center gap-0.5 rounded bg-indigo-950/95 border border-indigo-400/75 px-1 py-0.5 text-[9px] font-bold text-indigo-200"
        >
          <Clock className="h-2.5 w-2.5 text-indigo-300" />
          {status.turns}
        </span>
      );
    case 'zelo':
      return (
        <span
          title={`Zelo (${status.turns}t): +30% ATK/MAG, +4 SPD`}
          className="inline-flex items-center gap-0.5 rounded bg-yellow-950/95 border border-yellow-400/80 px-1 py-0.5 text-[9px] font-bold text-yellow-200"
        >
          <Zap className="h-2.5 w-2.5 text-yellow-300" />
          {status.turns}
        </span>
      );
    case 'furtividade':
      return (
        <span
          title={`Furtividade (${status.turns}t): oculto de ataques únicos + +30% CRIT`}
          className="inline-flex items-center gap-0.5 rounded bg-slate-900/95 border border-indigo-400/75 px-1 py-0.5 text-[9px] font-bold text-indigo-200"
        >
          Furt {status.turns}
        </span>
      );
    case 'no_ar':
      return (
        <span
          title="No Ar: inatingível até cair causando dano no próximo turno"
          className="inline-flex items-center gap-0.5 rounded bg-cyan-950/95 border border-cyan-300/85 px-1 py-0.5 text-[9px] font-bold text-cyan-100"
        >
          Ar
        </span>
      );
    case 'queimadura':
      return (
        <span
          title={`Queimadura (${status.turns}t): ${6 * (status.stacks ?? 1)}% HP/t`}
          className="inline-flex items-center gap-0.5 rounded bg-orange-950/95 border border-orange-400/85 px-1 py-0.5 text-[9px] font-bold text-orange-200"
        >
          <Flame className="h-2.5 w-2.5 text-orange-400" />
          {(status.stacks ?? 1) > 1 ? `x${status.stacks}` : status.turns}
        </span>
      );
    case 'deterioracao':
      return (
        <span
          title={`Deterioração (${status.turns}t): 6% HP/t`}
          className="inline-flex items-center gap-0.5 rounded bg-violet-950/95 border border-violet-400/80 px-1 py-0.5 text-[9px] font-bold text-violet-200"
        >
          <Skull className="h-2.5 w-2.5 text-violet-300" />
          {status.turns}
        </span>
      );
    case 'cegueira':
      return (
        <span
          title={`Cegueira (${status.turns}t): 35% chance de errar`}
          className="inline-flex items-center gap-0.5 rounded bg-zinc-900/95 border border-zinc-400/75 px-1 py-0.5 text-[9px] font-bold text-zinc-200"
        >
          Cego {status.turns}
        </span>
      );
    case 'roubo_vida':
      return (
        <span
          title={`Roubo de Vida (${status.turns}t): cura 25% do dano causado`}
          className="inline-flex items-center gap-0.5 rounded bg-rose-950/95 border border-rose-400/75 px-1 py-0.5 text-[9px] font-bold text-rose-200"
        >
          <Heart className="h-2.5 w-2.5 text-rose-400" />
          {status.turns}
        </span>
      );
    case 'eco_temporal':
      return (
        <span
          title={`Eco Temporal (${status.turns}t): +20% dano em habilidades`}
          className="inline-flex items-center gap-0.5 rounded bg-indigo-950/95 border border-sky-400/80 px-1 py-0.5 text-[9px] font-bold text-sky-200"
        >
          <Clock className="h-2.5 w-2.5 text-sky-300" />
          {status.turns}
        </span>
      );
    case 'cura_reduzida':
      return (
        <span
          title={`Cura Reduzida (${status.turns}t): -50% cura recebida`}
          className="inline-flex items-center gap-0.5 rounded bg-rose-950/95 border border-rose-500/80 px-1 py-0.5 text-[9px] font-bold text-rose-300"
        >
          -Cura {status.turns}
        </span>
      );
    case 'def_down':
      return (
        <span
          title={`-25% DEF (${status.turns}t)`}
          className="inline-flex items-center gap-0.5 rounded bg-amber-950/95 border border-amber-500/80 px-1 py-0.5 text-[9px] font-bold text-amber-200"
        >
          -DEF {status.turns}
        </span>
      );
    case 'atk_up':
    case 'coragem':
      return (
        <span
          title={`${status.label} (${status.turns}t)`}
          className="inline-flex items-center gap-0.5 rounded bg-amber-950/95 border border-amber-400/80 px-1 py-0.5 text-[9px] font-bold text-amber-200"
        >
          <Sword className="h-2.5 w-2.5 text-amber-300" />
          {status.turns}
        </span>
      );
    case 'enfraquecido':
      return (
        <span
          title={`Enfraquecido (${status.turns}t): -20% ATK/MAG`}
          className="inline-flex items-center gap-0.5 rounded bg-purple-950/95 border border-purple-400/75 px-1 py-0.5 text-[9px] font-bold text-purple-200"
        >
          -PWR {status.turns}
        </span>
      );
    case 'res_up':
      return (
        <span
          title={`+25% DEF/RES (${status.turns}t)`}
          className="inline-flex items-center gap-0.5 rounded bg-emerald-950/95 border border-teal-400/75 px-1 py-0.5 text-[9px] font-bold text-teal-200"
        >
          <ShieldCheck className="h-2.5 w-2.5 text-teal-300" />
          {status.turns}
        </span>
      );
    case 'armadilha':
      return (
        <span
          title={`Armadilha (${status.turns}t): 6% HP/t`}
          className="inline-flex items-center gap-0.5 rounded bg-lime-950/95 border border-lime-500/75 px-1 py-0.5 text-[9px] font-bold text-lime-200"
        >
          Arm {status.turns}
        </span>
      );
    case 'crit_up':
      return (
        <span
          title={`+CRIT (${status.turns}t)`}
          className="inline-flex items-center gap-0.5 rounded bg-amber-950/95 border border-yellow-300/85 px-1 py-0.5 text-[9px] font-bold text-yellow-200"
        >
          +CRIT {status.turns}
        </span>
      );
    case 'enraizado':
      return (
        <span
          title={`Enraizado (${status.turns}t): -25% SPD`}
          className="inline-flex items-center gap-0.5 rounded bg-emerald-950/95 border border-lime-400/85 px-1 py-0.5 text-[9px] font-bold text-lime-200"
        >
          Raiz {status.turns}
        </span>
      );
    case 'atordoado':
      return (
        <span
          title={`Atordoado (${status.turns}t): perde o próximo turno`}
          className="inline-flex items-center gap-0.5 rounded bg-yellow-950/95 border border-yellow-300/90 px-1 py-0.5 text-[9px] font-bold text-yellow-100"
        >
          <Zap className="h-2.5 w-2.5 text-yellow-300" />
          Stun
        </span>
      );
    case 'vulneravel':
      return (
        <span
          title={`Vulnerável (${status.turns}t): +25% dano sofrido`}
          className="inline-flex items-center gap-0.5 rounded bg-rose-950/95 border border-rose-400/90 px-1 py-0.5 text-[9px] font-bold text-rose-200"
        >
          +25% {status.turns}
        </span>
      );
    case 'subterraneo':
      return (
        <span
          title="Subterrâneo: inatingível até emergir no próximo turno"
          className="inline-flex items-center gap-0.5 rounded bg-stone-900/95 border border-stone-400/85 px-1 py-0.5 text-[9px] font-bold text-stone-200"
        >
          Solo
        </span>
      );
    case 'enigma_sol':
      return (
        <span
          title="Enigma do Sol: gastar Mana dispara contra-ataque 1.0x MAG da Esfinge!"
          className="inline-flex items-center gap-0.5 rounded bg-amber-950/95 border border-amber-300/90 px-1 py-0.5 text-[9px] font-bold text-amber-100 animate-pulse"
        >
          ☀ Enigma
        </span>
      );
    case 'miragem':
      return (
        <span
          title={`Miragem (${status.turns}t): +25% esquiva`}
          className="inline-flex items-center gap-0.5 rounded bg-amber-950/95 border border-yellow-300/80 px-1 py-0.5 text-[9px] font-bold text-yellow-200"
        >
          Mir {status.turns}
        </span>
      );
  }
}

export interface CombatantModelProps {
  combatant: BattleCombatant;
  isActiveTurn: boolean;
  isSelected: boolean;
  isHovered: boolean;
  canTarget: boolean;
  isOwnedByMe?: boolean;
  hideFloatingBar?: boolean;
  compactBar?: boolean;
  onSelect?: (id: string) => void;
  onHoverChange?: (id: string | null) => void;
}

interface ClonedMatRecord {
  mat: THREE.MeshStandardMaterial;
  baseEmissive: THREE.Color;
  baseEmissiveIntensity: number;
  baseOpacity: number;
  baseTransparent: boolean;
  isAccentOrWeapon: boolean;
}

const ACCENT_WEAPON_REGEX =
  /sword|blade|staff|wand|bow|spear|lance|axe|dagger|lute|harp|flask|potion|orb|gem|crystal|crown|helm|visor|shield|plume|trim|gold|metal|ring|glow|accent|emissive|cape|book|skull/i;

const WHITE_COLOR = new THREE.Color('#ffffff');
const RED_COLOR = new THREE.Color('#ef4444');
const ALLY_HOVER_COLOR = new THREE.Color('#34d399');
const ENEMY_HOVER_COLOR = new THREE.Color('#f59e0b');
const CHARGE_COLOR = new THREE.Color('#f59e0b');

function easeOutCubic(t: number) {
  return 1 - Math.pow(1 - t, 3);
}

function easeInOutQuad(t: number) {
  return t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
}

class ModelErrorBoundary extends Component<
  { fallback: ReactNode; resetKey: string; children: ReactNode },
  { hasError: boolean }
> {
  constructor(props: { fallback: ReactNode; resetKey: string; children: ReactNode }) {
    super(props);
    this.state = { hasError: false };
  }

  static getDerivedStateFromError(): { hasError: boolean } {
    return { hasError: true };
  }

  componentDidUpdate(prevProps: { resetKey: string }) {
    if (prevProps.resetKey !== this.props.resetKey && this.state.hasError) {
      this.setState({ hasError: false });
    }
  }

  componentDidCatch(error: Error) {
    console.warn(
      `[ModelErrorBoundary] Falha ao carregar modelo 3D (${this.props.resetKey}), acionando fallback seguro:`,
      error?.message ?? error
    );
  }

  render() {
    if (this.state.hasError) {
      return this.props.fallback;
    }
    return this.props.children;
  }
}

/**
 * Pure Three.js procedural low-poly emergency mesh (zero GLB network requests).
 * Guarantees a missing/corrupt .glb can NEVER crash the <Canvas> to a black screen!
 */
function ProceduralEmergencyModel({
  combatant,
  isSelected,
  isHovered,
  canTarget,
  hideFloatingBar,
  onSelect,
  onHoverChange,
}: CombatantModelProps) {
  const isDead = combatant.hp <= 0;
  const scale = combatant.scale || 1;
  const baseColor =
    combatant.tintColor ??
    (combatant.isBoss ? '#f59e0b' : combatant.team === 'ally' ? '#38bdf8' : '#ef4444');
  const hpPct = Math.max(
    0,
    Math.min(100, (combatant.hp / Math.max(1, combatant.maxHp || 1)) * 100)
  );
  if (isDead) return null;

  return (
    <group position={combatant.position}>
      <group
        scale={combatant.isBoss ? scale * 1.45 : scale}
        onClick={(e) => {
          if (!canTarget) return;
          e.stopPropagation();
          onSelect?.(combatant.id);
        }}
        onPointerOver={(e) => {
          if (!canTarget) return;
          e.stopPropagation();
          document.body.style.cursor = 'pointer';
          onHoverChange?.(combatant.id);
        }}
        onPointerOut={(e) => {
          if (!canTarget) return;
          e.stopPropagation();
          document.body.style.cursor = 'auto';
          onHoverChange?.(null);
        }}
      >
        {/* Stylized low-poly body */}
        <mesh position={[0, 0.95, 0]} castShadow receiveShadow>
          <dodecahedronGeometry args={[0.62, 0]} />
          <meshStandardMaterial
            color={baseColor}
            emissive={baseColor}
            emissiveIntensity={isHovered || isSelected ? 0.65 : 0.25}
            roughness={0.55}
            metalness={0.2}
          />
        </mesh>
        {/* Head / Crown for bosses */}
        <mesh position={[0, 1.72, 0]} castShadow>
          <octahedronGeometry args={[combatant.isBoss ? 0.45 : 0.32, 0]} />
          <meshStandardMaterial
            color={baseColor}
            emissive={baseColor}
            emissiveIntensity={0.45}
            roughness={0.35}
          />
        </mesh>
        {combatant.isBoss && (
          <mesh position={[0, 2.28, 0]} rotation={[0, Math.PI / 4, 0]}>
            <torusGeometry args={[0.42, 0.06, 6, 12]} />
            <meshStandardMaterial
              color="#fbbf24"
              emissive="#f59e0b"
              emissiveIntensity={1.6}
            />
          </mesh>
        )}
      </group>
      {!hideFloatingBar && (
        <Html
          position={[0, combatant.hudHeight || (combatant.isBoss ? 3.4 : 2.1), 0]}
          center
          distanceFactor={13.5}
          style={{ pointerEvents: 'none' }}
        >
          <div className="w-[128px] rounded-md border border-amber-400/70 bg-slate-950/90 px-1.5 py-1 text-center">
            <div className="truncate text-[9.5px] font-bold text-amber-100">
              {combatant.name}
            </div>
            <div className="relative mt-0.5 h-[9px] w-full rounded-full bg-slate-900 overflow-hidden">
              <div
                className="h-full bg-gradient-to-r from-red-600 to-rose-500"
                style={{ width: `${hpPct}%` }}
              />
              <span className="absolute inset-0 flex items-center justify-center font-mono text-[7px] font-bold text-white">
                {combatant.hp}/{combatant.maxHp}
              </span>
            </div>
          </div>
        </Html>
      )}
    </group>
  );
}

function resolveSafeFallbackModelPath(combatant: BattleCombatant): string {
  if (combatant.team === 'ally') {
    return '/models/hero_cavaleiro.glb';
  }
  const enemyDef = combatant.enemyId
    ? ENEMIES_CATALOG[combatant.enemyId]
    : undefined;
  if (enemyDef?.fallbackModel) {
    return enemyDef.fallbackModel;
  }
  return combatant.isBoss
    ? '/models/boss_guardiao.glb'
    : '/models/enemy_pedrinha.glb';
}

interface CombatantModelInnerProps extends CombatantModelProps {
  resolvedModelPath: string;
  isFallbackModel?: boolean;
}

function CombatantModelInner({
  combatant,
  isActiveTurn,
  isSelected,
  isHovered,
  canTarget,
  isOwnedByMe = false,
  hideFloatingBar = false,
  compactBar = false,
  onSelect,
  onHoverChange,
  resolvedModelPath,
  isFallbackModel = false,
}: CombatantModelInnerProps) {
  const { scene } = useGLTF(resolvedModelPath);
  const rootRef = useRef<THREE.Group>(null);
  const modelWrapRef = useRef<THREE.Group>(null);
  const ringRef = useRef<THREE.Mesh>(null);
  const evoRingRef = useRef<THREE.Group>(null);

  const evolutionDef = useMemo(
    () =>
      combatant.team === 'ally' && combatant.evolutionId
        ? findEvolutionById(combatant.evolutionId) ?? null
        : null,
    [combatant.team, combatant.evolutionId]
  );
  const isEvolved = Boolean(evolutionDef);
  const evoAuraHex = evolutionDef?.auraColor ?? null;
  const evoAuraColor = useMemo(
    () => (evoAuraHex ? new THREE.Color(evoAuraHex) : null),
    [evoAuraHex]
  );
  // Evolved heroes stand slightly taller (1.08x) to convey ascended power
  const effectiveScale = combatant.scale * (isEvolved ? 1.08 : 1);

  const hitFlashRef = useRef(0);
  const knockbackRef = useRef(0);
  const deathProgressRef = useRef(0);
  const lastHitAtRef = useRef(combatant.lastHitAt);

  const phaseSeed = useMemo(() => {
    let hash = 0;
    for (let i = 0; i < combatant.id.length; i++) {
      hash = (hash * 31 + combatant.id.charCodeAt(i)) % 1000;
    }
    return (hash / 1000) * Math.PI * 2;
  }, [combatant.id]);

  // Deep-clone GLB scene + clone materials per instance (isolated hit-flash, biome enemy tint & death fade)
  const { clonedScene, matRecords } = useMemo(() => {
    const clone = scene.clone(true);
    const records: ClonedMatRecord[] = [];
    const tintThreeColor = combatant.tintColor
      ? new THREE.Color(combatant.tintColor)
      : null;
    clone.traverse((child) => {
      if ((child as THREE.Mesh).isMesh) {
        const mesh = child as THREE.Mesh;
        mesh.castShadow = true;
        mesh.receiveShadow = true;

        const cloneMat = (m: THREE.Material) => {
          const copy = m.clone();
          if ((copy as THREE.MeshStandardMaterial).isMeshStandardMaterial) {
            const std = copy as THREE.MeshStandardMaterial;
            if (tintThreeColor) {
              std.color.lerp(tintThreeColor, isFallbackModel ? 0.56 : 0.42);
              if (isFallbackModel) {
                std.emissive.lerp(tintThreeColor, 0.28);
                std.emissiveIntensity = Math.max(std.emissiveIntensity, 0.24);
              }
            }
            const isAccentOrWeapon =
              ACCENT_WEAPON_REGEX.test(mesh.name || '') ||
              ACCENT_WEAPON_REGEX.test(std.name || '') ||
              std.metalness >= 0.35 ||
              std.emissiveIntensity > 0.05;
            records.push({
              mat: std,
              baseEmissive: std.emissive.clone(),
              baseEmissiveIntensity: std.emissiveIntensity,
              baseOpacity: std.opacity,
              baseTransparent: std.transparent,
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
  }, [scene, combatant.tintColor, isFallbackModel]);

  useEffect(() => {
    return () => {
      matRecords.forEach((r) => r.mat.dispose());
    };
  }, [matRecords]);

  // Trigger crisp white->red flash & knockback on exact impact timestamp
  useEffect(() => {
    if (combatant.lastHitAt > lastHitAtRef.current) {
      hitFlashRef.current = 1.0;
      knockbackRef.current = 1.0;
      lastHitAtRef.current = combatant.lastHitAt;
    }
  }, [combatant.lastHitAt]);

  useEffect(() => {
    return () => {
      document.body.style.cursor = 'auto';
    };
  }, []);

  const isDead = combatant.hp <= 0;
  const dir = combatant.team === 'ally' ? 1 : -1;
  const hoverColor =
    combatant.team === 'ally' ? ALLY_HOVER_COLOR : ENEMY_HOVER_COLOR;

  useFrame((state, delta) => {
    const dt = Math.min(delta, 0.05);
    const now = performance.now();
    const t = state.clock.elapsedTime + phaseSeed;
    const wrap = modelWrapRef.current;
    if (!wrap) return;

    // 1. Death fall & opacity fade-out
    if (isDead) {
      deathProgressRef.current = Math.min(1, deathProgressRef.current + dt * 1.45);
      const p = deathProgressRef.current;
      wrap.rotation.z = THREE.MathUtils.lerp(0, dir * -1.45, p);
      wrap.position.y = THREE.MathUtils.lerp(0, -0.25, p);
      const shrink = Math.max(0.01, 1 - Math.max(0, p - 0.35) * 1.5);
      wrap.scale.setScalar(effectiveScale * shrink);

      matRecords.forEach((r) => {
        r.mat.transparent = true;
        r.mat.opacity = r.baseOpacity * Math.max(0, 1 - p * 1.15);
      });
      return;
    }

    deathProgressRef.current = 0;

    // 2. Compute choreographed motion pose OR idle breathing/floating
    const isSubterranean = combatant.statuses.some((s) => s.type === 'subterraneo');
    const isAirborne = combatant.statuses.some((s) => s.type === 'no_ar');
    let posX = 0;
    let posY = isSubterranean
      ? -0.55
      : isAirborne
      ? 1.55 + Math.sin(t * 3.4) * 0.14
      : combatant.floating
      ? Math.sin(t * 2.8) * 0.12
      : 0;
    let posZ = 0;
    let rotY = 0;
    let rotZ = combatant.floating ? Math.sin(t * 1.8) * 0.04 : 0;
    let scaleY =
      effectiveScale * (combatant.floating ? 1 : 1 + Math.sin(t * 2.6) * 0.025);
    let scaleXZ =
      effectiveScale * (combatant.floating ? 1 : 1 - Math.sin(t * 2.6) * 0.012);

    const motion = combatant.motion;
    if (motion && now - motion.startedAt <= motion.durationMs + 40) {
      const elapsed = now - motion.startedAt;
      // Dynamically compute approach point 1.3 units in front of target along true 2D vector
      const dx = motion.targetPos[0] - combatant.position[0];
      const dz = motion.targetPos[2] - combatant.position[2];
      const dist = Math.hypot(dx, dz);
      const approachDist = Math.max(0, dist - 1.3);
      const relX = dist > 0.001 ? (dx / dist) * approachDist : 0;
      const relZ = dist > 0.001 ? (dz / dist) * approachDist : 0;

      if (motion.type === 'melee_slash') {
        // 0-200ms dash -> 200-320ms anticipation -> 320-340ms slash -> 340-400ms 60ms HIT-STOP -> 400-780ms return
        if (elapsed < 200) {
          const u = easeOutCubic(elapsed / 200);
          posX = relX * u;
          posZ = relZ * u;
          posY += Math.sin(u * Math.PI) * 0.18;
          rotZ = -dir * 0.14 * u;
        } else if (elapsed < 320) {
          // 120ms Anticipation wind-up leaning back
          const u = easeOutCubic((elapsed - 200) / 120);
          posX = relX - dir * 0.14 * u;
          posZ = relZ;
          rotZ = dir * 0.28 * u;
          rotY = -dir * 0.28 * u;
          scaleY = effectiveScale * (1 - 0.05 * u);
        } else if (elapsed < 400) {
          // Explosive slash (320-340ms) + 60ms Hit-Stop freeze (340-400ms)!
          const u = Math.min(1, (elapsed - 320) / 22);
          posX = relX + dir * 0.24 * u;
          posZ = relZ;
          posY += 0.12 * u;
          rotZ = -dir * 0.34 * u;
          rotY = dir * 0.45 * u;
        } else {
          // Smooth glide back to home position
          const u = easeInOutQuad(Math.min(1, (elapsed - 400) / Math.max(150, motion.durationMs - 400)));
          posX = (relX + dir * 0.24) * (1 - u);
          posZ = relZ * (1 - u);
          rotZ = -dir * 0.34 * (1 - u);
          rotY = dir * 0.45 * (1 - u);
        }
      } else if (motion.type === 'heavy_slam') {
        // 0-250ms rise high -> 250-340ms apex -> 340-460ms slam down -> 460-540ms impact squash -> 540-880ms return
        if (elapsed < 250) {
          const u = easeOutCubic(elapsed / 250);
          posX = relX * u;
          posZ = relZ * u;
          posY = u * 2.1;
          rotZ = dir * 0.22 * u;
        } else if (elapsed < 340) {
          posX = relX;
          posZ = relZ;
          posY = 2.15;
          rotZ = dir * 0.24;
        } else if (elapsed < 460) {
          const u = (elapsed - 340) / 120;
          const slamEase = u * u;
          posX = relX;
          posZ = relZ;
          posY = 2.15 * (1 - slamEase);
          rotZ = dir * 0.24 * (1 - slamEase) - dir * 0.22 * slamEase;
        } else if (elapsed < 550) {
          // Ground impact squash
          const u = (elapsed - 460) / 90;
          posX = relX;
          posZ = relZ;
          posY = 0;
          scaleY = effectiveScale * (0.82 + u * 0.18);
          scaleXZ = effectiveScale * (1.16 - u * 0.16);
        } else {
          const u = easeInOutQuad(Math.min(1, (elapsed - 550) / Math.max(160, motion.durationMs - 550)));
          posX = relX * (1 - u);
          posZ = relZ * (1 - u);
          posY += Math.sin(u * Math.PI) * 0.22;
        }
      } else if (motion.type === 'arrow_shot' || motion.type === 'arrow_rain') {
        const isRain = motion.type === 'arrow_rain';
        if (elapsed < 200) {
          // Turn slightly & pull torso back stretching bowstring
          const u = easeOutCubic(elapsed / 200);
          posX = -dir * 0.24 * u;
          rotY = -dir * 0.3 * u;
          rotZ = dir * (isRain ? 0.3 : 0.18) * u;
        } else if (elapsed < 340) {
          // Release snap!
          const u = easeOutCubic((elapsed - 200) / 140);
          posX = -dir * 0.24 * (1 - u) + dir * 0.08 * u;
          rotY = -dir * 0.3 * (1 - u);
          rotZ = dir * (isRain ? 0.3 : 0.18) * (1 - u) - dir * 0.08 * u;
        } else {
          const u = Math.min(1, (elapsed - 340) / 360);
          posX = dir * 0.08 * (1 - u);
          rotZ = -dir * 0.08 * (1 - u);
        }
      } else if (motion.type === 'magic_bolt' || motion.type === 'magic_aoe') {
        const peakY = motion.type === 'magic_aoe' ? 0.42 : 0.3;
        if (elapsed < 240) {
          const u = easeOutCubic(elapsed / 240);
          posY += peakY * u;
          rotZ = dir * 0.12 * u;
        } else if (elapsed < 520) {
          const u = easeOutCubic(Math.min(1, (elapsed - 240) / 140));
          posY += peakY + Math.sin(elapsed * 0.02) * 0.04;
          rotZ = dir * 0.12 * (1 - u) - dir * 0.14 * u;
          posX = dir * 0.18 * u;
        } else {
          const u = easeInOutQuad(Math.min(1, (elapsed - 520) / Math.max(180, motion.durationMs - 520)));
          posY += peakY * (1 - u);
          posX = dir * 0.18 * (1 - u);
          rotZ = -dir * 0.14 * (1 - u);
        }
      } else {
        // heal_buff / shield: gentle rise & aura focus
        const p = Math.min(1, elapsed / motion.durationMs);
        posY += Math.sin(p * Math.PI) * 0.24;
        scaleY = effectiveScale * (1 + Math.sin(p * Math.PI) * 0.05);
      }
    } else if (combatant.isCharging) {
      // Menacing boss charging tremble
      posX = Math.sin(t * 36) * 0.045;
      scaleY = effectiveScale * (1.03 + Math.sin(t * 10) * 0.03);
    }

    // 3. Apply Hit Knockback Recoil (additive so it snaps cleanly on impact!)
    if (knockbackRef.current > 0) {
      knockbackRef.current = Math.max(0, knockbackRef.current - dt * 3.1);
      const kb = knockbackRef.current;
      posX += -dir * 0.48 * kb + Math.sin(t * 58) * 0.04 * kb;
      rotZ += dir * 0.26 * kb;
    }

    wrap.position.set(posX, posY, posZ);
    wrap.rotation.set(0, rotY, rotZ);
    wrap.scale.set(scaleXZ, scaleY, scaleXZ);

    // 4. White -> Red Hit Flash + Hover Highlight + Boss Charge Glow
    if (hitFlashRef.current > 0) {
      hitFlashRef.current = Math.max(0, hitFlashRef.current - dt * 2.9);
    }
    const flash = hitFlashRef.current;
    const hoverGlow = canTarget && isHovered ? 0.35 : 0;
    const chargeGlow = combatant.isCharging ? 0.45 + Math.sin(t * 8) * 0.25 : 0;

    matRecords.forEach((r) => {
      if (r.mat.transparent !== r.baseTransparent) {
        r.mat.transparent = r.baseTransparent;
        r.mat.opacity = r.baseOpacity;
      }
      if (flash > 0.01) {
        // First 35% of flash = crisp bright WHITE impact, then transitions to vivid RED!
        if (flash > 0.65) {
          const w = (flash - 0.65) / 0.35;
          r.mat.emissive.copy(RED_COLOR).lerp(WHITE_COLOR, w);
          r.mat.emissiveIntensity = 2.8;
        } else {
          const rf = flash / 0.65;
          r.mat.emissive.copy(r.baseEmissive).lerp(RED_COLOR, rf);
          r.mat.emissiveIntensity = Math.max(r.baseEmissiveIntensity, rf * 2.2);
        }
      } else if (hoverGlow > 0) {
        r.mat.emissive.copy(r.baseEmissive).lerp(hoverColor, 0.35);
        r.mat.emissiveIntensity = Math.max(r.baseEmissiveIntensity, hoverGlow);
      } else if (chargeGlow > 0) {
        r.mat.emissive.copy(r.baseEmissive).lerp(CHARGE_COLOR, 0.4);
        r.mat.emissiveIntensity = Math.max(r.baseEmissiveIntensity, chargeGlow);
      } else if (evoAuraColor && r.isAccentOrWeapon) {
        // Subtle pulsing ascension glow on weapon / accent materials preserving low-poly colors
        const evoPulse = 0.24 + Math.sin(t * 2.6) * 0.08;
        r.mat.emissive.copy(r.baseEmissive).lerp(evoAuraColor, 0.52);
        r.mat.emissiveIntensity = Math.max(r.baseEmissiveIntensity, evoPulse);
      } else {
        r.mat.emissive.copy(r.baseEmissive);
        r.mat.emissiveIntensity = r.baseEmissiveIntensity;
      }
    });

    if (ringRef.current) {
      ringRef.current.rotation.z += dt * (isHovered ? 1.8 : 0.7);
      const pulse = 1 + Math.sin(t * 5) * (isHovered ? 0.08 : 0.04);
      ringRef.current.scale.set(pulse, pulse, 1);
    }

    if (evoRingRef.current) {
      evoRingRef.current.rotation.y += dt * 0.55;
      const ep = 1 + Math.sin(t * 2.4) * 0.03;
      evoRingRef.current.scale.set(ep, 1, ep);
    }
  });

  const handlePointerOver = (e: ThreeEvent<PointerEvent>) => {
    if (!canTarget || isDead) return;
    e.stopPropagation();
    document.body.style.cursor = 'pointer';
    onHoverChange?.(combatant.id);
  };

  const handlePointerOut = (e: ThreeEvent<PointerEvent>) => {
    if (!canTarget) return;
    e.stopPropagation();
    document.body.style.cursor = 'auto';
    onHoverChange?.(null);
  };

  const handleClick = (e: ThreeEvent<MouseEvent>) => {
    if (!canTarget || isDead) return;
    e.stopPropagation();
    onSelect?.(combatant.id);
  };

  const hpPct = Math.max(
    0,
    Math.min(100, (combatant.hp / Math.max(1, combatant.maxHp)) * 100)
  );
  const shieldPct = Math.max(
    0,
    Math.min(100, (combatant.shield / Math.max(1, combatant.maxHp)) * 100)
  );
  const manaPct = Math.max(
    0,
    Math.min(100, (combatant.mana / Math.max(1, combatant.maxMana)) * 100)
  );
  const hasShield =
    combatant.shield > 0 || combatant.statuses.some((s) => s.type === 'escudo');
  const ringRadius = combatant.isBoss ? 1.25 : 0.65;
  const showTargetRing =
    !isDead &&
    ((combatant.team === 'enemy' && (isSelected || (canTarget && isHovered))) ||
      (combatant.team === 'ally' && canTarget));

  // Proportional bar height above each combatant's head (hero 2.25, Rato 1.25, Fada/Pedrinha 1.95, Boss 3.3)
  const barYOffset = combatant.hudHeight;
  const isBarHighlighted =
    isActiveTurn ||
    (isHovered && canTarget) ||
    (isSelected && combatant.team === 'enemy');

  return (
    <group ref={rootRef} position={combatant.position}>
      <group
        ref={modelWrapRef}
        scale={effectiveScale}
        onPointerOver={handlePointerOver}
        onPointerOut={handlePointerOut}
        onClick={handleClick}
      >
        <primitive object={clonedScene} />

        {/* Subtle persistent shield aura when Escudo pool is active */}
        {!isDead && hasShield && (
          <mesh position={[0, combatant.isBoss ? 1.6 : 0.95, 0]}>
            <sphereGeometry args={[combatant.isBoss ? 1.55 : 0.92, 14, 14]} />
            <meshStandardMaterial
              color="#38bdf8"
              emissive="#38bdf8"
              emissiveIntensity={0.65}
              transparent
              opacity={0.12}
              wireframe
            />
          </mesh>
        )}
      </group>

      {/* Evolved Hero Ascension 3D Visuals: Spinning Runic Ground Ring + Rising Aura Sparkles */}
      {!isDead && isEvolved && evoAuraHex && (
        <>
          <group ref={evoRingRef} position={[0, 0.038, 0]}>
            {/* Outer luminous runic circle */}
            <mesh rotation={[-Math.PI / 2, 0, 0]}>
              <ringGeometry args={[0.68, 0.76, 32]} />
              <meshBasicMaterial
                color={evoAuraHex}
                transparent
                opacity={0.72}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
            {/* Inner hexagonal runic sigil ring */}
            <mesh rotation={[-Math.PI / 2, 0, Math.PI / 6]}>
              <ringGeometry args={[0.48, 0.53, 6]} />
              <meshBasicMaterial
                color={evoAuraHex}
                transparent
                opacity={0.55}
                side={THREE.DoubleSide}
                depthWrite={false}
              />
            </mesh>
            {/* 6 cardinal runic pips rotating around the feet */}
            {[0, 1, 2, 3, 4, 5].map((idx) => {
              const angle = (idx / 6) * Math.PI * 2;
              return (
                <mesh
                  key={idx}
                  position={[Math.cos(angle) * 0.72, 0.004, Math.sin(angle) * 0.72]}
                  rotation={[-Math.PI / 2, 0, 0]}
                >
                  <circleGeometry args={[0.045, 6]} />
                  <meshBasicMaterial
                    color={evoAuraHex}
                    transparent
                    opacity={0.85}
                    depthWrite={false}
                  />
                </mesh>
              );
            })}
          </group>

          {/* Discreet rising sparkles in evolution auraColor */}
          <Sparkles
            position={[0, 1.05, 0]}
            count={16}
            scale={[1.15, 1.85, 1.15]}
            size={2.4}
            speed={0.45}
            opacity={0.75}
            color={evoAuraHex}
          />
        </>
      )}

      {/* Grounded ally ring (hidden in diorama menu/setup modes) */}
      {!isDead && !hideFloatingBar && combatant.team === 'ally' && !canTarget && (
        <mesh position={[0, 0.03, 0]} rotation={[-Math.PI / 2, 0, 0]}>
          <ringGeometry args={[0.52, isActiveTurn ? 0.68 : 0.62, 28]} />
          <meshBasicMaterial
            color={isActiveTurn ? '#fbbf24' : '#34d399'}
            transparent
            opacity={isActiveTurn ? 0.85 : 0.42}
          />
        </mesh>
      )}

      {/* Pulsing Crimson Elite Aura Ring underneath Elite 3D models */}
      {!isDead && !hideFloatingBar && combatant.isElite && (
        <group position={[0, 0.025, 0]}>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[0.72, 0.96, 32]} />
            <meshBasicMaterial
              color="#dc2626"
              transparent
              opacity={0.82}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[0.72, 24]} />
            <meshBasicMaterial
              color="#991b1b"
              transparent
              opacity={0.26}
            />
          </mesh>
        </group>
      )}

      {/* Bright glowing target / hover ring */}
      {showTargetRing && (
        <group position={[0, 0.04, 0]}>
          <mesh ref={ringRef} rotation={[-Math.PI / 2, 0, 0]}>
            <ringGeometry args={[ringRadius * 0.82, ringRadius, 32]} />
            <meshBasicMaterial
              color={
                combatant.team === 'ally'
                  ? '#34d399'
                  : isHovered
                  ? '#fbbf24'
                  : '#f43f5e'
              }
              transparent
              opacity={isHovered ? 0.95 : 0.78}
              side={THREE.DoubleSide}
            />
          </mesh>
          <mesh rotation={[-Math.PI / 2, 0, 0]}>
            <circleGeometry args={[ringRadius * 0.82, 24]} />
            <meshBasicMaterial
              color={
                combatant.team === 'ally'
                  ? '#10b981'
                  : isHovered
                  ? '#f59e0b'
                  : '#ef4444'
              }
              transparent
              opacity={isHovered ? 0.24 : 0.12}
            />
          </mesh>
        </group>
      )}

      {/* Compact Non-Overlapping Floating <Html> Bar + Status Row Above Name */}
      {!isDead && !hideFloatingBar && (() => {
        const isEliteLeader = Boolean(
          !combatant.isBoss && (combatant.isMiniBoss || combatant.isElite)
        );
        const barWidthClass = compactBar
          ? 'w-[104px] px-1 py-0.5'
          : isEliteLeader
          ? 'w-[136px] px-1.5 py-1'
          : 'w-[128px] px-1.5 py-1';
        return (
        <Html
          position={[0, barYOffset, 0]}
          center
          distanceFactor={compactBar ? 12.2 : 13.5}
          zIndexRange={
            isBarHighlighted
              ? [12, 7]
              : isEliteLeader
              ? [8, 5]
              : [5, 0]
          }
          style={{ pointerEvents: 'none' }}
        >
          <div className="pointer-events-none select-none flex flex-col items-center gap-0.5">
            {(combatant.telegraphedAttack || (combatant.isCharging && combatant.chargingWarning)) && (
              <div className="flex flex-col items-center gap-0.5">
                <div className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-rose-950/95 px-2 py-0.5 text-[9px] font-black text-amber-200 shadow-lg animate-pulse whitespace-nowrap">
                  <AlertTriangle className="h-2.5 w-2.5 text-amber-300" />
                  {combatant.telegraphedAttack?.skillName ?? combatant.chargingWarning}
                </div>
                {combatant.telegraphedAttack?.interruptDamageThreshold && (
                  <div className="w-[120px] rounded-full border border-amber-300/70 bg-slate-950/95 px-1.5 py-0.5 text-center font-mono text-[8px] font-bold text-amber-200">
                    Contenção: {combatant.telegraphedAttack.accumulatedDamage}/
                    {combatant.telegraphedAttack.interruptDamageThreshold}
                  </div>
                )}
              </div>
            )}

            {/* Status Icons aligned in a mini row above the name */}
            {combatant.statuses.length > 0 && (
              <div
                className={`flex flex-wrap items-center justify-center gap-0.5 ${
                  compactBar ? 'max-w-[108px]' : 'max-w-[136px]'
                }`}
              >
                {combatant.statuses.map((st) => (
                  <StatusBadge key={st.type} status={st} />
                ))}
              </div>
            )}

            <div
              className={`${barWidthClass} rounded-md border backdrop-blur-md transition-all duration-150 ${
                isHovered && canTarget
                  ? 'border-amber-300 bg-slate-950/94 ring-1 ring-amber-300/60 shadow-[0_0_14px_rgba(251,191,36,0.35)] scale-105'
                  : isActiveTurn
                  ? 'border-emerald-300/95 bg-slate-950/92 ring-1 ring-emerald-400/50 shadow-[0_0_12px_rgba(52,211,153,0.3)] scale-[1.03]'
                  : isOwnedByMe
                  ? 'border-sky-400/75 bg-slate-950/82 ring-1 ring-sky-400/25 shadow-md'
                  : isEliteLeader
                  ? 'border-rose-400/85 bg-rose-950/75 ring-1 ring-amber-400/40 shadow-[0_0_12px_rgba(225,29,72,0.35)]'
                  : isSelected && combatant.team === 'enemy'
                  ? 'border-rose-400/95 bg-slate-950/90 shadow-lg'
                  : 'border-slate-700/60 bg-slate-950/64 shadow-md'
              }`}
            >
              {/* Name in 1 truncated line (shows Class • @owner in Multiplayer) */}
              <div className="flex items-center justify-between gap-1 mb-0.5">
                <span
                  className={`truncate ${
                    compactBar ? 'text-[8.5px]' : 'text-[9.5px]'
                  } font-bold leading-tight ${
                    combatant.team === 'ally'
                      ? isActiveTurn
                        ? 'text-emerald-200'
                        : isOwnedByMe
                        ? 'text-sky-200'
                        : 'text-emerald-100/90'
                      : isEliteLeader
                      ? 'text-amber-100'
                      : 'text-rose-100/95'
                  }`}
                  style={
                    isEvolved && evoAuraHex
                      ? { color: evoAuraHex }
                      : undefined
                  }
                >
                  {combatant.team === 'ally' && combatant.ownerUsername
                    ? `${combatant.evolutionName ?? combatant.className} • @${combatant.ownerUsername}`
                    : combatant.evolutionName ?? combatant.name}
                </span>
                {combatant.isBoss ? (
                  <span className="shrink-0 inline-flex items-center gap-0.5 rounded bg-amber-500/25 px-1 text-[7.5px] font-black text-amber-300 leading-tight">
                    <Crown className="h-2 w-2 text-amber-300" />
                    BOSS
                  </span>
                ) : (
                  isEliteLeader && (
                    <span className="shrink-0 inline-flex items-center gap-0.5 rounded bg-rose-600/40 border border-amber-400/65 px-1 text-[7px] font-black text-amber-200 leading-tight">
                      <Crown className="h-2 w-2 text-amber-300" />
                      ELITE
                    </span>
                  )
                )}
              </div>

              {/* Stacked Red HP Bar + White/Yellow Shield Segment */}
              <div
                className={`relative ${
                  compactBar ? 'h-[8.5px]' : 'h-[10px]'
                } w-full rounded-full bg-slate-900/95 border border-slate-700/80 overflow-hidden`}
              >
                <div
                  className={`h-full transition-all duration-300 ${
                    isEliteLeader
                      ? 'bg-gradient-to-r from-rose-700 via-red-500 to-amber-500'
                      : 'bg-gradient-to-r from-red-600 to-rose-500'
                  }`}
                  style={{ width: `${hpPct}%` }}
                />
                {shieldPct > 0 && (
                  <div
                    className="absolute inset-y-0 left-0 bg-gradient-to-r from-white/95 via-amber-100/90 to-yellow-200/90 border-r border-white transition-all duration-300"
                    style={{ width: `${shieldPct}%`, opacity: 0.85 }}
                  />
                )}
                <span
                  className={`absolute inset-0 flex items-center justify-center ${
                    compactBar ? 'text-[6.8px]' : 'text-[7.5px]'
                  } font-mono font-bold text-white leading-none drop-shadow-[0_1px_2px_rgba(0,0,0,0.98)]`}
                >
                  {combatant.hp}/{combatant.maxHp}
                  {combatant.shield > 0 ? `+${combatant.shield}` : ''}
                </span>
              </div>

              {/* Stacked Blue Mana Bar */}
              {combatant.maxMana > 0 && (
                <div
                  className={`relative mt-0.5 ${
                    compactBar ? 'h-[6.5px]' : 'h-[8px]'
                  } w-full rounded-full bg-slate-900/95 border border-slate-700/70 overflow-hidden`}
                >
                  <div
                    className="h-full bg-gradient-to-r from-blue-600 to-sky-400 transition-all duration-300"
                    style={{ width: `${manaPct}%` }}
                  />
                  <span className="absolute inset-0 flex items-center justify-center text-[6.5px] font-mono font-bold text-sky-50 leading-none drop-shadow-[0_1px_1px_rgba(0,0,0,0.95)]">
                    {combatant.mana}/{combatant.maxMana}
                  </span>
                </div>
              )}
            </div>
          </div>
        </Html>
        );
      })()}
    </group>
  );
}

export function CombatantModel(props: CombatantModelProps) {
  const safeFallback = resolveSafeFallbackModelPath(props.combatant);
  const primaryPath = props.combatant.modelPath || safeFallback;
  const proceduralEmergencyNode = <ProceduralEmergencyModel {...props} />;
  const fallbackNode = (
    <ModelErrorBoundary
      resetKey={`fallback:${safeFallback}`}
      fallback={proceduralEmergencyNode}
    >
      <Suspense fallback={null}>
        <CombatantModelInner
          {...props}
          resolvedModelPath={safeFallback}
          isFallbackModel={true}
        />
      </Suspense>
    </ModelErrorBoundary>
  );

  return (
    <ModelErrorBoundary resetKey={primaryPath} fallback={fallbackNode}>
      <Suspense fallback={null}>
        <CombatantModelInner
          {...props}
          resolvedModelPath={primaryPath}
          isFallbackModel={
            primaryPath === safeFallback && Boolean(props.combatant.tintColor)
          }
        />
      </Suspense>
    </ModelErrorBoundary>
  );
}

export default CombatantModel;
