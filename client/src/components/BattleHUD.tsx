import { useEffect, useRef, useState } from 'react';
import {
  AlertTriangle,
  ArrowUpCircle,
  Backpack,
  Clock,
  Cloud,
  CloudOff,
  Coins,
  Compass,
  Crosshair,
  Crown,
  Flame,
  Home,
  Loader2,
  Lock,
  Shield,
  Skull,
  Sparkles,
  Star,
  Swords,
  Trophy,
  Users,
  X,
  Zap,
} from 'lucide-react';
import {
  getEffectiveSpeed,
  useBattleStore,
  type BattleCombatant,
} from '../store/battleStore';
import { useMultiplayerStore } from '../store/multiplayerStore';
import { getHeroControllerId } from '@shared/types';
import { COMBAT_MODIFIER_LABELS } from '@shared/data/events';
import { findEvolutionById } from '@shared/data/evolutions';
import { getKitSkillsForHero } from '@shared/utils/heroSkills';
import { findGlobalRandomSkillById } from '@shared/utils/skillPool';
import { sound } from '../utils/sound';
import { StatusBadge } from './CombatantModel';

export function BattleHUD() {
  const run = useBattleStore((s) => s.run);
  const screenPhase = useBattleStore((s) => s.screenPhase);
  const phase = useBattleStore((s) => s.phase);
  const roundNumber = useBattleStore((s) => s.roundNumber);
  const currentTurnIndex = useBattleStore((s) => s.currentTurnIndex);
  const initiativeOrder = useBattleStore((s) => s.initiativeOrder);
  const activeCombatantId = useBattleStore((s) => s.activeCombatantId);
  const allies = useBattleStore((s) => s.allies);
  const enemies = useBattleStore((s) => s.enemies);
  const isAnimating = useBattleStore((s) => s.isAnimating);
  const pendingSkillId = useBattleStore((s) => s.pendingSkillId);
  const pendingTargetTeam = useBattleStore((s) => s.pendingTargetTeam);
  const itemsMenuOpen = useBattleStore((s) => s.itemsMenuOpen);
  const selectedTargetId = useBattleStore((s) => s.selectedTargetId);
  const combatLog = useBattleStore((s) => s.combatLog);
  const syncState = useBattleStore((s) => s.syncState);
  const activeCombatModifier = useBattleStore((s) => s.activeCombatModifier);
  const activeNodeType = useBattleStore((s) => s.activeNodeType);
  const activeNodeDifficulty = useBattleStore((s) => s.activeNodeDifficulty);
  const eliteBannerVisible = useBattleStore((s) => s.eliteBannerVisible);
  const bossPhase = useBattleStore((s) => s.bossPhase);
  const bossPhaseEvent = useBattleStore((s) => s.bossPhaseEvent);
  const bossChargingWarning = useBattleStore((s) => s.bossChargingWarning);
  const bossStoryNotes = useBattleStore((s) => s.bossStoryNotes);

  const openSkillMenu = useBattleStore((s) => s.openSkillMenu);
  const toggleItemsMenu = useBattleStore((s) => s.toggleItemsMenu);
  const cancelSelection = useBattleStore((s) => s.cancelSelection);
  const chooseSkill = useBattleStore((s) => s.chooseSkill);
  const selectTarget = useBattleStore((s) => s.selectTarget);
  const useItem = useBattleStore((s) => s.useItem);
  const useFocus = useBattleStore((s) => s.useFocus);
  const openProgressionModal = useBattleStore((s) => s.openProgressionModal);
  const openLeaderboard = useBattleStore((s) => s.openLeaderboard);
  const returnToMenu = useBattleStore((s) => s.returnToMenu);
  const clearAnimationLock = useBattleStore((s) => s.clearAnimationLock);
  const executeHostEnemyTurn = useBattleStore((s) => s.executeHostEnemyTurn);

  const mpMode = useMultiplayerStore((s) => s.mode);
  const mpRoom = useMultiplayerStore((s) => s.room);
  const mpMembers = useMultiplayerStore((s) => s.members);
  const myPlayerId = useMultiplayerStore((s) => s.myPlayerId);
  const mpIsHost = useMultiplayerStore((s) => s.isHost);
  const manualSync = useMultiplayerStore((s) => s.manualSync);

  // Strict Host check reading both camelCase and snake_case room host fields
  const roomHostId =
    mpRoom?.hostPlayerId ??
    (mpRoom as unknown as { host_player_id?: string } | null)?.host_player_id ??
    null;
  const isHost =
    mpMode === 'multiplayer' &&
    (Boolean(myPlayerId && roomHostId && roomHostId === myPlayerId) || mpIsHost);

  const activeEnemyUnit =
    enemies.find((e) => e.id === activeCombatantId && e.hp > 0) ?? null;
  const isEnemyTurn =
    screenPhase === 'battle' &&
    phase === 'ENEMY_TURN' &&
    Boolean(activeEnemyUnit);
  const enemyTurnKey =
    isEnemyTurn && activeEnemyUnit
      ? `${roundNumber}:${currentTurnIndex}:${activeEnemyUnit.id}`
      : null;

  // Refs outside React re-render cycle so Pusher echoes with the SAME enemyTurnKey NEVER cancel active timers!
  const scheduledTurnKeyRef = useRef<string | null>(null);
  const inFlightTurnKeyRef = useRef<string | null>(null);
  const scheduledTimerRef = useRef<number | null>(null);
  const retryTimerRef = useRef<number | null>(null);
  const retryCountByKeyRef = useRef<Record<string, number>>({});
  const latestTurnKeyRef = useRef<string | null>(null);
  const turnKeyStartedAtRef = useRef<{ key: string | null; at: number }>({
    key: null,
    at: 0,
  });
  const [showForceEnemyBtn, setShowForceEnemyBtn] = useState(false);
  const [forcingEnemyTurn, setForcingEnemyTurn] = useState(false);

  // Track exact timestamp when the current enemyTurnKey began
  useEffect(() => {
    latestTurnKeyRef.current = enemyTurnKey;
    if (enemyTurnKey !== turnKeyStartedAtRef.current.key) {
      turnKeyStartedAtRef.current = {
        key: enemyTurnKey,
        at: enemyTurnKey ? Date.now() : 0,
      };
      setShowForceEnemyBtn(false);
      setForcingEnemyTurn(false);
      // Clear any stale scheduled/retry timer belonging to a PREVIOUS turn key
      if (
        scheduledTimerRef.current !== null &&
        scheduledTurnKeyRef.current !== enemyTurnKey
      ) {
        window.clearTimeout(scheduledTimerRef.current);
        scheduledTimerRef.current = null;
        scheduledTurnKeyRef.current = null;
      }
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
    }
  }, [enemyTurnKey]);

  // Clear timers only when leaving battle or unmounting
  useEffect(() => {
    if (screenPhase !== 'battle') {
      if (scheduledTimerRef.current !== null) {
        window.clearTimeout(scheduledTimerRef.current);
        scheduledTimerRef.current = null;
      }
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      scheduledTurnKeyRef.current = null;
      inFlightTurnKeyRef.current = null;
      setShowForceEnemyBtn(false);
    }
  }, [screenPhase]);

  useEffect(() => {
    return () => {
      if (scheduledTimerRef.current !== null) {
        window.clearTimeout(scheduledTimerRef.current);
        scheduledTimerRef.current = null;
      }
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      scheduledTurnKeyRef.current = null;
      inFlightTurnKeyRef.current = null;
    };
  }, []);

  // Hard 1200ms safety cap ensuring isAnimating NEVER remains stuck true
  useEffect(() => {
    if (!isAnimating) return;
    const capTimer = window.setTimeout(() => {
      clearAnimationLock();
    }, 1200);
    return () => window.clearTimeout(capTimer);
  }, [isAnimating, clearAnimationLock]);

  // SINGLE CENTRALIZED HOST ENEMY AI DRIVER — strictly keyed by [screenPhase, enemyTurnKey, isHost, isAnimating]
  useEffect(() => {
    if (screenPhase !== 'battle' || !isHost || !enemyTurnKey) {
      return;
    }
    if (isAnimating) {
      // Wait for animation to finish (guaranteed <= 1200ms) without cancelling existing timers
      return;
    }
    // Immune to Pusher echoes: never double-schedule or cancel if THIS turnKey is already scheduled/in-flight!
    if (
      scheduledTurnKeyRef.current === enemyTurnKey ||
      inFlightTurnKeyRef.current === enemyTurnKey
    ) {
      return;
    }

    const aliveCount = useBattleStore
      .getState()
      .enemies.filter((e) => e.hp > 0).length;
    const delayMs = aliveCount >= 4 ? 550 : 800;

    const scheduleExecution = (keyToRun: string, waitMs: number) => {
      if (scheduledTimerRef.current !== null) {
        window.clearTimeout(scheduledTimerRef.current);
      }
      scheduledTurnKeyRef.current = keyToRun;
      scheduledTimerRef.current = window.setTimeout(() => {
        scheduledTimerRef.current = null;
        if (
          latestTurnKeyRef.current !== keyToRun ||
          inFlightTurnKeyRef.current === keyToRun
        ) {
          if (scheduledTurnKeyRef.current === keyToRun) {
            scheduledTurnKeyRef.current = null;
          }
          return;
        }
        inFlightTurnKeyRef.current = keyToRun;
        void (async () => {
          try {
            const res = await executeHostEnemyTurn(keyToRun, false);
            if (!res.ok && res.retryable && latestTurnKeyRef.current === keyToRun) {
              const attempts = (retryCountByKeyRef.current[keyToRun] ?? 0) + 1;
              retryCountByKeyRef.current[keyToRun] = attempts;
              if (attempts <= 3) {
                console.warn(
                  `[EnemyAI] Retry ${attempts}/3 agendado em 600ms para ${keyToRun}`
                );
                await manualSync();
                if (latestTurnKeyRef.current === keyToRun) {
                  retryTimerRef.current = window.setTimeout(() => {
                    retryTimerRef.current = null;
                    if (
                      latestTurnKeyRef.current === keyToRun &&
                      inFlightTurnKeyRef.current !== keyToRun
                    ) {
                      scheduledTurnKeyRef.current = null;
                      scheduleExecution(keyToRun, 50);
                    }
                  }, 600);
                }
              }
            }
          } finally {
            if (inFlightTurnKeyRef.current === keyToRun) {
              inFlightTurnKeyRef.current = null;
            }
            if (scheduledTurnKeyRef.current === keyToRun) {
              scheduledTurnKeyRef.current = null;
            }
          }
        })();
      }, waitMs);
    };

    scheduleExecution(enemyTurnKey, delayMs);
    // CRITICAL: Do NOT clear scheduledTimerRef in cleanup here — only enemyTurnKey change / unmount clears it!
  }, [screenPhase, enemyTurnKey, isHost, isAnimating]);

  // Independent 3-second Host Watchdog + 7-second Emergency Button trigger (Zero Softlock!)
  useEffect(() => {
    if (screenPhase !== 'battle' || !isHost) {
      setShowForceEnemyBtn(false);
      return;
    }

    const intervalId = window.setInterval(() => {
      const currentKey = latestTurnKeyRef.current;
      const startedAt = turnKeyStartedAtRef.current.at;
      if (!currentKey || startedAt <= 0) {
        setShowForceEnemyBtn(false);
        return;
      }

      const elapsedMs = Date.now() - startedAt;
      if (elapsedMs >= 7000) {
        setShowForceEnemyBtn(true);
      }

      if (elapsedMs > 3500) {
        console.warn('[EnemyAI Watchdog] Turno inimigo parado > 3.5s; destravando automaticamente:', {
          enemyTurnKey: currentKey,
          elapsedMs,
        });
        clearAnimationLock();
        inFlightTurnKeyRef.current = null;
        scheduledTurnKeyRef.current = null;
        if (scheduledTimerRef.current !== null) {
          window.clearTimeout(scheduledTimerRef.current);
          scheduledTimerRef.current = null;
        }
        inFlightTurnKeyRef.current = currentKey;
        void (async () => {
          try {
            const res = await executeHostEnemyTurn(currentKey, true);
            if (!res.ok && res.retryable) {
              await manualSync();
            }
          } finally {
            if (inFlightTurnKeyRef.current === currentKey) {
              inFlightTurnKeyRef.current = null;
            }
          }
        })();
      }
    }, 3000);

    return () => window.clearInterval(intervalId);
  }, [screenPhase, isHost, clearAnimationLock, executeHostEnemyTurn, manualSync]);

  const handleForceEnemyTurn = async () => {
    if (!isHost || forcingEnemyTurn) return;
    sound.playClick();
    setForcingEnemyTurn(true);
    try {
      if (scheduledTimerRef.current !== null) {
        window.clearTimeout(scheduledTimerRef.current);
        scheduledTimerRef.current = null;
      }
      if (retryTimerRef.current !== null) {
        window.clearTimeout(retryTimerRef.current);
        retryTimerRef.current = null;
      }
      scheduledTurnKeyRef.current = null;
      inFlightTurnKeyRef.current = null;
      clearAnimationLock();
      await manualSync();
      await executeHostEnemyTurn(undefined, true);
    } finally {
      setForcingEnemyTurn(false);
    }
  };

  const prevBossPhaseRef = useRef<1 | 2>(bossPhase);
  const lastPhaseEventKeyRef = useRef<string | null>(null);
  const [cinematicPhase2Banner, setCinematicPhase2Banner] = useState<{
    title: string;
    subtitle: string;
    accentColor: string;
  } | null>(null);

  const activeBossUnit = enemies.find((e) => e.isBoss && e.hp > 0) ?? null;
  const activeInitChipRef = useRef<HTMLButtonElement | null>(null);
  const activeSidebarRowRef = useRef<HTMLDivElement | null>(null);

  useEffect(() => {
    activeInitChipRef.current?.scrollIntoView({
      behavior: 'smooth',
      inline: 'center',
      block: 'nearest',
    });
    activeSidebarRowRef.current?.scrollIntoView({
      behavior: 'smooth',
      block: 'nearest',
    });
  }, [activeCombatantId, roundNumber]);

  useEffect(() => {
    const eventKey = bossPhaseEvent
      ? `${bossPhaseEvent.bossId}:${bossPhaseEvent.title}`
      : null;
    const transitionedToPhase2 =
      prevBossPhaseRef.current === 1 && bossPhase === 2;
    const hasNewEvent = Boolean(
      eventKey && eventKey !== lastPhaseEventKeyRef.current
    );

    prevBossPhaseRef.current = bossPhase;

    if (hasNewEvent && bossPhaseEvent) {
      lastPhaseEventKeyRef.current = eventKey;
      sound.playBossPhase2();
      setCinematicPhase2Banner({
        title: bossPhaseEvent.title,
        subtitle: bossPhaseEvent.subtitle,
        accentColor: bossPhaseEvent.accentColor,
      });
      const timer = window.setTimeout(() => {
        setCinematicPhase2Banner(null);
      }, 2200);
      return () => window.clearTimeout(timer);
    }

    if (transitionedToPhase2 && activeBossUnit) {
      sound.playBossPhase2();
      const eid = activeBossUnit.enemyId ?? '';
      const fallbackBanner =
        eid === 'ignis_vulcao'
          ? {
              title: '🔥 ERUPÇÃO DO NÚCLEO',
              subtitle: 'Ignis desperta sua fúria magmática!',
              accentColor: '#f97316',
            }
          : eid === 'malakor_abismo'
          ? {
              title: '🕳 FORMA PRIMORDIAL',
              subtitle: 'Malakor rasga o vazio e invoca Olhos Abissais!',
              accentColor: '#c084fc',
            }
          : eid === 'esfinge_sol'
          ? {
              title: '☀ JULGAMENTO DO ZÊNITE',
              subtitle: 'A Esfinge desperta o Raio do Obelisco!',
              accentColor: '#f59e0b',
            }
          : eid === 'wyrm_profundezas'
          ? {
              title: '💎 FÚRIA SUBTERRÂNEA',
              subtitle: 'O Wyrm das Profundezas abala a caverna!',
              accentColor: '#22d3ee',
            }
          : {
              title: '🌿 IRA ANCESTRAL',
              subtitle: `${activeBossUnit.name} entra na Fase II!`,
              accentColor: '#4ade80',
            };
      setCinematicPhase2Banner(fallbackBanner);
      const timer = window.setTimeout(() => {
        setCinematicPhase2Banner(null);
      }, 2200);
      return () => window.clearTimeout(timer);
    }
  }, [bossPhase, bossPhaseEvent, activeBossUnit]);

  if (!run) return null;

  // Clean loading state while battle/boss combatState is hydrating during sync
  if (!Array.isArray(enemies) || enemies.length === 0) {
    return (
      <div className="fixed inset-0 z-30 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
        <div className="flex flex-col items-center gap-3 rounded-2xl border border-amber-400/45 bg-slate-950/92 px-7 py-5 text-center shadow-2xl">
          <Loader2 className="h-8 w-8 animate-spin text-amber-400" />
          <div className="font-display text-base font-black text-amber-100">
            {activeNodeType === 'boss'
              ? '⚔ Invocando Chefe do Ato...'
              : '⚔ Preparando Combate...'}
          </div>
          <p className="text-xs text-slate-400">
            Sincronizando inimigos e ordem de iniciativa com o servidor.
          </p>
          {mpMode === 'multiplayer' && (
            <button
              type="button"
              onClick={() => void manualSync()}
              className="mt-1 rounded-lg border border-amber-400/50 bg-amber-500/15 px-4 py-1.5 text-xs font-bold text-amber-200 hover:bg-amber-500/25 transition"
            >
              ↻ Ressincronizar Sala
            </button>
          )}
        </div>
      </div>
    );
  }

  const isCoop = mpMode === 'multiplayer';
  const myMember = isCoop
    ? mpMembers.find((m) => m.playerId === myPlayerId) ?? null
    : null;
  const displayedGold = isCoop ? myMember?.gold ?? 0 : run.gold;
  const isHeroMine = (u: BattleCombatant | undefined): boolean => {
    if (!u || u.team !== 'ally') return false;
    if (!isCoop) return true;
    const ctrlId = getHeroControllerId(u);
    if (!ctrlId) return mpIsHost;
    return ctrlId === myPlayerId;
  };

  const allUnitsMap = new Map<string, BattleCombatant>();
  [...allies, ...enemies].forEach((u) => allUnitsMap.set(u.id, u));

  const orderedUnits = initiativeOrder
    .map((id) => allUnitsMap.get(id))
    .filter((u): u is BattleCombatant => Boolean(u && u.hp > 0));

  const activeUnit = activeCombatantId
    ? allUnitsMap.get(activeCombatantId)
    : undefined;
  const primaryAlly =
    (isCoop ? allies.find((a) => isHeroMine(a)) : undefined) ??
    allies.find((a) => a.id === 'ally-main') ??
    allies[0];
  const displayedHero =
    activeUnit && activeUnit.team === 'ally' ? activeUnit : primaryAlly;

  const isMyActiveTurn =
    !isCoop ||
    Boolean(activeUnit && activeUnit.team === 'ally' && isHeroMine(activeUnit));

  const isPlayerControllable =
    isMyActiveTurn &&
    (phase === 'PLAYER_TURN' ||
      phase === 'SELECT_SKILL' ||
      phase === 'SELECT_TARGET');

  const isWaitingForTeammate =
    isCoop &&
    Boolean(activeUnit && activeUnit.team === 'ally' && !isMyActiveTurn) &&
    phase !== 'EXECUTING_ANIMATION';

  const pendingSkill =
    displayedHero?.skills.find((sk) => sk.id === pendingSkillId) ?? null;

  const activeInventory = isCoop
    ? myMember?.inventoryJson ?? []
    : run.inventoryJson;
  const consumables = activeInventory.filter(
    (item) => item.type === 'consumable' && item.quantity > 0
  );

  const aliveEnemies = enemies.filter((e) => e.hp > 0);
  const aliveAllies = allies.filter((a) => a.hp > 0);
  const targetPool =
    pendingTargetTeam === 'ally' ? aliveAllies : aliveEnemies;
  const latestLog = combatLog[combatLog.length - 1];

  const heroHpPct = displayedHero
    ? Math.max(
        0,
        Math.min(100, (displayedHero.hp / Math.max(1, displayedHero.maxHp)) * 100)
      )
    : 0;
  const heroShieldPct = displayedHero
    ? Math.max(
        0,
        Math.min(
          100,
          (displayedHero.shield / Math.max(1, displayedHero.maxHp)) * 100
        )
      )
    : 0;
  const heroManaPct = displayedHero
    ? Math.max(
        0,
        Math.min(
          100,
          (displayedHero.mana / Math.max(1, displayedHero.maxMana)) * 100
        )
      )
    : 0;
  const totalUnspentPoints = allies.reduce(
    (sum, a) => sum + a.unspentStatPoints,
    0
  );
  const totalPendingRandomOffers = allies.reduce(
    (sum, a) => sum + (a.pendingRandomSkillOffers?.length ?? 0),
    0
  );
  const totalPendingBadge = totalUnspentPoints + totalPendingRandomOffers;

  const xpPct = displayedHero
    ? Math.max(
        0,
        Math.min(
          100,
          (displayedHero.xp / Math.max(1, displayedHero.xpToNext)) * 100
        )
      )
    : 0;

  const displayedEvolution = displayedHero?.evolutionId
    ? findEvolutionById(displayedHero.evolutionId) ?? null
    : null;
  const displayedHeroClassTitle =
    displayedHero?.evolutionName ??
    displayedEvolution?.name ??
    displayedHero?.className ??
    '';
  const displayedHeroPassiveDesc =
    displayedHero?.evolutionPassiveDesc ??
    displayedEvolution?.passiveDescription ??
    null;
  const displayedHeroAuraColor = displayedEvolution?.auraColor ?? null;

  const displayedMasterySet = new Set(displayedHero?.masterySkillIds ?? []);
  const fullDisplayedKit = displayedHero
    ? getKitSkillsForHero({
        className: displayedHero.className,
        evolutionId: displayedHero.evolutionId,
      })
    : [];
  const primarySkills = (displayedHero?.skills ?? []).filter(
    (sk) => !displayedMasterySet.has(sk.id) && !sk.isMilestone
  );
  const masterySkills = (displayedHero?.skills ?? []).filter(
    (sk) => displayedMasterySet.has(sk.id) || sk.isMilestone
  );
  const learnedPrimaryIds = new Set(primarySkills.map((sk) => sk.id));
  const lockedCoreEntries = fullDisplayedKit
    .map((skill, idx) => ({ skill, unlockLevel: idx + 1 }))
    .filter(({ skill }) => !learnedPrimaryIds.has(skill.id));

  const isEliteEncounter =
    !activeBossUnit &&
    (activeNodeType === 'elite' ||
      enemies.some((e) => e.isMiniBoss || e.isElite));
  const compactInitiativeMode = orderedUnits.length >= 7;

  return (
    <div className="pointer-events-none fixed inset-0 z-20 select-none">
      {/* ================================================================= */}
      {/* TOPO CENTRAL: Tag de Perigo Elite + Fila Horizontal de Iniciativa */}
      {/* ================================================================= */}
      {!activeBossUnit && (
        <div className="fixed top-3 left-1/2 -translate-x-1/2 z-25 flex flex-col items-center gap-1.5 w-[min(calc(100vw-34rem),36rem)] max-w-[92vw] pointer-events-none">
          {isEliteEncounter && (
            <div className="inline-flex items-center gap-2 rounded-full border border-rose-400/75 bg-gradient-to-r from-rose-950/92 via-slate-950/92 to-amber-950/88 px-3.5 py-1 text-[11px] font-black tracking-wider text-rose-100 shadow-[0_0_24px_rgba(225,29,72,0.4)] backdrop-blur-md">
              <Skull className="h-3.5 w-3.5 text-rose-400 shrink-0" />
              <span>
                ☠ COMBATE ELITE • {enemies.length} Inimigos
              </span>
              {aliveEnemies.length < enemies.length && (
                <span className="rounded-full bg-rose-500/25 border border-rose-400/50 px-1.5 py-0.5 font-mono text-[9.5px] font-bold text-amber-200">
                  {aliveEnemies.length} vivos
                </span>
              )}
            </div>
          )}

          {/* Barra Horizontal Compacta de Iniciativa (suporta até 9 combatentes sem quebrar layout) */}
          {orderedUnits.length > 0 && (
            <div className="pointer-events-auto hidden lg:flex items-center gap-1 max-w-full overflow-x-auto rounded-full border border-white/10 bg-slate-950/78 px-2 py-1 backdrop-blur-md shadow-xl">
              {orderedUnits.map((unit) => {
                const isActing = unit.id === activeCombatantId;
                const isEliteLeader = Boolean(
                  unit.team === 'enemy' && (unit.isMiniBoss || unit.isElite)
                );
                const isTargetableChip =
                  isMyActiveTurn &&
                  phase === 'SELECT_TARGET' &&
                  unit.team === pendingTargetTeam;
                const shortLabel =
                  unit.team === 'ally'
                    ? unit.evolutionName ?? unit.className
                    : unit.name;
                return (
                  <button
                    key={`top-init-${unit.id}`}
                    ref={isActing ? activeInitChipRef : null}
                    type="button"
                    onClick={() => {
                      if (isTargetableChip) void selectTarget(unit.id);
                    }}
                    title={`${unit.name} (SPD ${getEffectiveSpeed(unit)} • HP ${unit.hp}/${unit.maxHp})`}
                    className={`shrink-0 inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold transition ${
                      isActing
                        ? 'border-amber-300 bg-amber-400/25 text-amber-100 shadow-[0_0_12px_rgba(251,191,36,0.35)] scale-[1.03]'
                        : isEliteLeader
                        ? 'border-rose-400/65 bg-rose-950/65 text-amber-200'
                        : unit.team === 'ally'
                        ? 'border-emerald-400/35 bg-emerald-950/40 text-emerald-100'
                        : 'border-rose-500/35 bg-rose-950/40 text-rose-200'
                    } ${isTargetableChip ? 'cursor-pointer hover:border-amber-300' : 'cursor-default'}`}
                  >
                    {isEliteLeader ? (
                      <Crown className="h-2.5 w-2.5 text-amber-300 shrink-0" />
                    ) : (
                      <span
                        className={`h-1.5 w-1.5 rounded-full shrink-0 ${
                          unit.team === 'ally' ? 'bg-emerald-400' : 'bg-rose-400'
                        }`}
                      />
                    )}
                    <span className="max-w-[74px] truncate">{shortLabel}</span>
                    <span className="font-mono text-[9px] text-slate-300/80">
                      {getEffectiveSpeed(unit)}
                    </span>
                  </button>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* ================================================================= */}
      {/* BANNER DRAMÁTICO DE COMBATE DE ELITE (Abertura da Luta)           */}
      {/* ================================================================= */}
      {eliteBannerVisible && (
        <div className="fixed top-24 left-1/2 -translate-x-1/2 z-30 pointer-events-none">
          <div className="flex flex-col items-center rounded-2xl border-2 border-rose-400/80 bg-gradient-to-r from-rose-950/95 via-slate-950/95 to-amber-950/95 px-7 py-3 shadow-[0_0_40px_rgba(225,29,72,0.55)] backdrop-blur-xl animate-pulse">
            <div className="inline-flex items-center gap-2 font-display text-base sm:text-lg font-black tracking-[0.18em] text-amber-200">
              <Skull className="h-5 w-5 text-rose-400" />
              COMBATE DE ELITE • {enemies.length} INIMIGOS
              <Skull className="h-5 w-5 text-rose-400" />
            </div>
            <span className="mt-0.5 text-[11px] font-semibold text-rose-200/95">
              1 Mini-Chefe + {Math.max(0, enemies.length - 1)} Escoltas •
              Recompensa: +1 Pt Status, Relíquia e Drops Garantidos!
            </span>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* BARRA DE CHEFE DESTACADA NO TOPO CENTRAL (FASE I / II + 50% HP)   */}
      {/* ================================================================= */}
      {activeBossUnit && (() => {
        const bMaxHp = Math.max(1, activeBossUnit?.maxHp || 1);
        const bHp = Math.max(0, activeBossUnit?.hp ?? 0);
        const bShield = Math.max(0, activeBossUnit?.shield ?? 0);
        const bHpPct = Math.max(0, Math.min(100, (bHp / bMaxHp) * 100));
        const bShieldPct = Math.max(0, Math.min(100, (bShield / bMaxHp) * 100));
        const effectiveBossPhase: 1 | 2 =
          (activeBossUnit?.bossPhase ?? 1) === 2 || bossPhase === 2 ? 2 : 1;
        const bossDisplayName = activeBossUnit?.name ?? 'Chefe do Ato';
        const bossDisplayTitle = activeBossUnit?.title ?? bossDisplayName;

        return (
          <div className="fixed top-3 left-1/2 -translate-x-1/2 z-30 w-[min(92vw,34rem)] px-3 pointer-events-none">
            <div
              className={`rounded-2xl border px-4 py-2.5 backdrop-blur-xl shadow-2xl transition-colors ${
                effectiveBossPhase === 2
                  ? 'border-orange-400/75 bg-gradient-to-b from-rose-950/92 via-slate-950/92 to-slate-950/92 shadow-orange-950/60'
                  : 'border-amber-400/55 bg-slate-950/88 shadow-slate-950/70'
              }`}
            >
              <div className="flex items-center justify-between gap-2 mb-1.5">
                <div className="flex items-center gap-2 min-w-0">
                  <Crown
                    className={`h-4 w-4 shrink-0 ${
                      effectiveBossPhase === 2 ? 'text-orange-400 animate-pulse' : 'text-amber-300'
                    }`}
                  />
                  <div className="truncate">
                    <span className="font-display text-sm sm:text-base font-black text-amber-100">
                      {bossDisplayName}
                    </span>
                    {bossDisplayTitle && bossDisplayTitle !== bossDisplayName && (
                      <span className="ml-2 hidden sm:inline text-[11px] font-semibold text-slate-400">
                        {bossDisplayTitle}
                      </span>
                    )}
                  </div>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  {bShield > 0 && (
                    <span className="inline-flex items-center gap-1 rounded-full border border-sky-400/60 bg-sky-950/80 px-2 py-0.5 font-mono text-[10px] font-bold text-sky-200">
                      <Shield className="h-3 w-3 text-sky-300" />
                      {bShield}
                    </span>
                  )}
                  <span
                    className={`rounded-full border px-2.5 py-0.5 text-[10px] font-black uppercase tracking-widest ${
                      effectiveBossPhase === 2
                        ? 'border-orange-400 bg-orange-500/25 text-orange-200 shadow-[0_0_12px_rgba(249,115,22,0.5)]'
                        : 'border-amber-300/60 bg-amber-500/15 text-amber-200'
                    }`}
                  >
                    {effectiveBossPhase === 2 ? 'FASE II' : 'FASE I'}
                  </span>
                </div>
              </div>

              {/* Boss HP Bar with 50% Phase 2 trigger tick mark */}
              <div className="relative h-3.5 w-full rounded-full bg-slate-900 border border-white/15 overflow-hidden">
                <div
                  className={`h-full transition-all duration-300 ${
                    effectiveBossPhase === 2
                      ? 'bg-gradient-to-r from-red-600 via-orange-500 to-amber-400'
                      : 'bg-gradient-to-r from-rose-700 via-rose-500 to-amber-500'
                  }`}
                  style={{ width: `${bHpPct}%` }}
                />
                {bShieldPct > 0 && (
                  <div
                    className="absolute inset-y-0 left-0 bg-sky-400/45 border-r border-sky-200 transition-all duration-300"
                    style={{ width: `${bShieldPct}%` }}
                  />
                )}
                {/* Visual 50% Phase II Threshold Marker */}
                <div
                  className="absolute inset-y-0 left-1/2 -translate-x-1/2 w-0.5 bg-amber-200/95 shadow-[0_0_8px_rgba(253,224,71,0.9)]"
                  title="Gatilho de Fase II (50% HP)"
                />
                <div className="absolute inset-0 flex items-center justify-between px-2.5 text-[10px] font-mono font-black text-white drop-shadow">
                  <span>
                    {bHp} / {bMaxHp} HP
                  </span>
                  <span className="text-[9px] text-amber-100/90">
                    {effectiveBossPhase === 1 ? '50% → FASE II' : 'FÚRIA ATIVA'}
                  </span>
                </div>
              </div>
            </div>
          </div>
        );
      })()}

      {/* ================================================================= */}
      {/* BANNER CINEMATOGRÁFICO CENTRAL DE FASE 2 DO CHEFE (~2.2s)         */}
      {/* ================================================================= */}
      {cinematicPhase2Banner && (
        <div className="fixed inset-0 z-50 flex items-center justify-center pointer-events-none px-4">
          <div
            className="flex flex-col items-center rounded-3xl border-2 bg-slate-950/94 px-8 py-5 shadow-2xl backdrop-blur-xl animate-pulse text-center max-w-lg"
            style={{
              borderColor: cinematicPhase2Banner.accentColor,
              boxShadow: `0 0 65px ${cinematicPhase2Banner.accentColor}88`,
            }}
          >
            <span
              className="text-[10px] font-black uppercase tracking-[0.28em] mb-1"
              style={{ color: cinematicPhase2Banner.accentColor }}
            >
              TRANSIÇÃO DE CHEFE • FASE II
            </span>
            <div
              className="inline-flex items-center gap-2 font-display text-xl sm:text-2xl font-black tracking-wide"
              style={{ color: cinematicPhase2Banner.accentColor }}
            >
              <Flame className="h-6 w-6 shrink-0" />
              {cinematicPhase2Banner.title}
              <Flame className="h-6 w-6 shrink-0" />
            </div>
            <span className="mt-1.5 text-sm font-semibold text-slate-100">
              {cinematicPhase2Banner.subtitle}
            </span>
          </div>
        </div>
      )}

      {/* ================================================================= */}
      {/* ALERTAS PULSANTES DE TELEGRAFIA & ENIGMA DO SOL                   */}
      {/* ================================================================= */}
      {(() => {
        const telegraphEnemy = enemies.find(
          (e) => e.hp > 0 && e.telegraphedAttack
        );
        const manaPunishedAllies = (allies ?? []).filter(
          (a) =>
            (a?.hp ?? 0) > 0 &&
            (a?.statuses ?? []).some((st) => st?.type === 'enigma_sol' && (st?.turns ?? 0) > 0)
        );
        const warningText =
          telegraphEnemy?.telegraphedAttack?.warningText ?? bossChargingWarning;
        if (!warningText && manaPunishedAllies.length === 0) return null;

        const tg = telegraphEnemy?.telegraphedAttack;
        const hasInterrupt = Boolean(tg?.interruptDamageThreshold);
        const acc = tg?.accumulatedDamage ?? 0;
        const thresh = tg?.interruptDamageThreshold ?? 1;
        const pct = Math.min(100, Math.round((acc / thresh) * 100));
        const topOffsetClass = activeBossUnit || isEliteEncounter ? 'top-24' : 'top-16';

        return (
          <div
            className={`fixed ${topOffsetClass} left-1/2 -translate-x-1/2 z-30 flex flex-col items-center gap-1.5 max-w-xl px-4 w-full`}
          >
            {warningText && (
              <div className="flex flex-col items-center gap-1.5 rounded-2xl border border-amber-300 bg-rose-950/92 px-5 py-2 text-xs md:text-sm font-extrabold text-amber-200 shadow-2xl shadow-rose-950/80 backdrop-blur-md">
                <div className="inline-flex items-center gap-2 text-center">
                  <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0 animate-pulse" />
                  <span>
                    {hasInterrupt && tg
                      ? `⚠ Carregando ${tg.skillName}! Cause ${thresh} de dano neste turno para enfraquecer (${acc}/${thresh})`
                      : `⚠ ${warningText}`}
                    {!hasInterrupt && (
                      <>
                        {' '}
                        — Use <strong>Foco</strong>, <strong>Escudo</strong> ou{' '}
                        <strong>Provocar</strong>!
                      </>
                    )}
                  </span>
                </div>
                {hasInterrupt && (
                  <div className="w-full max-w-xs">
                    <div className="flex justify-between text-[10px] font-mono text-amber-100 mb-0.5">
                      <span>Contenção de Dano</span>
                      <span>
                        {acc}/{thresh} {acc >= thresh ? '✓ CONTIDA (-40%)' : ''}
                      </span>
                    </div>
                    <div className="h-2 w-full rounded-full bg-slate-900 border border-amber-400/40 overflow-hidden">
                      <div
                        className={`h-full transition-all duration-300 ${
                          acc >= thresh ? 'bg-emerald-400' : 'bg-amber-400'
                        }`}
                        style={{ width: `${pct}%` }}
                      />
                    </div>
                  </div>
                )}
              </div>
            )}

            {manaPunishedAllies.map((markedHero) => (
              <div
                key={`mana-mark-${markedHero.id}`}
                className="inline-flex items-center gap-2 rounded-xl border border-amber-400/85 bg-amber-950/92 px-4 py-1.5 text-xs font-extrabold text-amber-100 shadow-lg animate-pulse backdrop-blur-md"
              >
                <AlertTriangle className="h-4 w-4 text-amber-300 shrink-0" />
                <span>
                  ⚠ Enigma do Sol ativo em{' '}
                  <strong>
                    {markedHero.ownerUsername
                      ? `@${markedHero.ownerUsername}`
                      : markedHero.name}
                  </strong>{' '}
                  — evitar gastar Mana!
                </span>
              </div>
            ))}
          </div>
        );
      })()}

      {/* ================================================================= */}
      {/* TOPO DIREITO: Bioma (Estágio/Max) + Modificador & Boss Phase      */}
      {/* ================================================================= */}
      <div className="pointer-events-auto fixed top-4 right-4 flex flex-col items-end gap-2">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2.5 rounded-xl border border-white/10 bg-slate-950/75 px-4 py-2 backdrop-blur-md shadow-xl">
            <Compass className="h-4 w-4 text-emerald-400" />
            <span className="font-display text-sm font-bold tracking-wide text-slate-100">
              Ato {run.currentAct ?? 1} • {run.biome}{' '}
              <span className="font-mono text-amber-300">
                ({run.currentStage}/{run.maxStages})
              </span>
            </span>
            <span className="h-3.5 w-px bg-white/15" />
            <span
              title={
                syncState === 'saving'
                  ? 'Salvando no NeonDB...'
                  : syncState === 'error'
                  ? 'Erro de sincronização'
                  : 'Sincronizado com NeonDB'
              }
              className="inline-flex items-center"
            >
              {syncState === 'saving' ? (
                <Loader2 className="h-3.5 w-3.5 animate-spin text-amber-400" />
              ) : syncState === 'error' ? (
                <CloudOff className="h-3.5 w-3.5 text-rose-400" />
              ) : (
                <Cloud className="h-3.5 w-3.5 text-emerald-400/90" />
              )}
            </span>
          </div>

          <button
            type="button"
            onClick={openProgressionModal}
            title="Inspecionar atributos da party e distribuir pontos / habilidades"
            className={`relative inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold backdrop-blur-md transition ${
              totalPendingRandomOffers > 0
                ? 'border-fuchsia-400/80 bg-fuchsia-950/80 text-fuchsia-100 shadow-lg shadow-fuchsia-500/20'
                : totalUnspentPoints > 0
                ? 'border-amber-400/75 bg-amber-950/75 text-amber-100 shadow-lg shadow-amber-500/15'
                : 'border-white/10 bg-slate-950/75 text-slate-200 hover:bg-slate-900/90 hover:border-amber-400/45'
            }`}
          >
            <Users className="h-3.5 w-3.5 text-amber-300" />
            <span className="hidden sm:inline">Heróis / Status</span>
            {totalPendingBadge > 0 && (
              <span
                className={`inline-flex h-4 min-w-[16px] items-center justify-center rounded-full px-1 font-mono text-[10px] font-black text-slate-950 animate-pulse ${
                  totalPendingRandomOffers > 0 ? 'bg-fuchsia-400' : 'bg-amber-400'
                }`}
              >
                {totalPendingBadge}
              </span>
            )}
          </button>

          <button
            type="button"
            onClick={() => void openLeaderboard()}
            title="Ranking Global"
            className="rounded-xl border border-white/10 bg-slate-950/75 p-2.5 text-amber-300 backdrop-blur-md hover:bg-slate-900/90 transition"
          >
            <Trophy className="h-4 w-4" />
          </button>
          <button
            type="button"
            onClick={returnToMenu}
            title="Voltar ao Menu"
            className="rounded-xl border border-white/10 bg-slate-950/75 p-2.5 text-slate-300 backdrop-blur-md hover:bg-slate-900/90 transition"
          >
            <Home className="h-4 w-4" />
          </button>
        </div>

        {activeNodeDifficulty === 'hard' && activeNodeType === 'combat' && (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-orange-400/60 bg-orange-950/85 px-3 py-1 text-[11px] font-extrabold text-amber-100 backdrop-blur-md shadow-lg">
            <Swords className="h-3.5 w-3.5 text-orange-400" />
            COMBATE ÁRDUO (+15% Inimigos • +25% XP/Ouro)
          </div>
        )}

        {activeNodeType === 'elite' && (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-rose-400/60 bg-rose-950/85 px-3 py-1 text-[11px] font-extrabold text-amber-200 backdrop-blur-md shadow-lg">
            <Skull className="h-3.5 w-3.5 text-rose-400" />
            COMBATE DE ELITE (+1 Pt Status & Relíquia)
          </div>
        )}

        {run.nextCombatModifiersJson?.customModifier && (
          <div className="inline-flex items-center gap-1.5 rounded-lg border border-amber-400/50 bg-amber-950/80 px-3 py-1 text-[11px] font-bold text-amber-200 backdrop-blur-md shadow-lg">
            <Sparkles className="h-3.5 w-3.5 text-amber-300" />
            {run.nextCombatModifiersJson.customModifier.label}
          </div>
        )}

        {activeCombatModifier && (
          <div
            title={COMBAT_MODIFIER_LABELS[activeCombatModifier].description}
            className={`rounded-lg border px-3 py-1 text-[11px] font-semibold backdrop-blur-md shadow-lg ${
              COMBAT_MODIFIER_LABELS[activeCombatModifier].tone === 'danger'
                ? 'border-rose-500/45 bg-rose-950/75 text-rose-200'
                : COMBAT_MODIFIER_LABELS[activeCombatModifier].tone === 'elite'
                ? 'border-amber-400/50 bg-amber-950/75 text-amber-200'
                : 'border-emerald-400/45 bg-emerald-950/75 text-emerald-200'
            }`}
          >
            {COMBAT_MODIFIER_LABELS[activeCombatModifier].title}
          </div>
        )}

        {activeBossUnit && (
          <div className="flex flex-col items-end gap-1">
            <div
              className={`rounded-lg border px-3 py-1 text-[11px] font-bold backdrop-blur-md shadow-lg ${
                (activeBossUnit.bossPhase ?? 1) === 2 || bossPhase === 2
                  ? 'border-amber-400 bg-rose-950/85 text-amber-200'
                  : 'border-rose-400/50 bg-slate-950/80 text-rose-200'
              }`}
            >
              {activeBossUnit.name} •{' '}
              {(activeBossUnit.bossPhase ?? 1) === 2 || bossPhase === 2
                ? 'Fase 2 (Enfurecido)'
                : 'Fase 1'}
            </div>
            {bossStoryNotes.map((note, idx) => (
              <div
                key={idx}
                className="max-w-xs rounded-lg border border-purple-400/35 bg-purple-950/75 px-2.5 py-1 text-[10px] text-purple-100 backdrop-blur-md text-right"
              >
                {note}
              </div>
            ))}
          </div>
        )}
      </div>

      {/* ================================================================= */}
      {/* LATERAL ESQUERDA: Painel Vertical de Iniciativa ("Turno X")       */}
      {/* ================================================================= */}
      <aside className="pointer-events-auto fixed left-4 top-4 w-64 rounded-2xl border border-white/10 bg-slate-950/74 p-3 backdrop-blur-md shadow-2xl">
        <div className="flex items-center justify-between border-b border-white/10 pb-2 mb-2.5">
          <div className="flex items-center gap-1.5">
            <Swords className="h-3.5 w-3.5 text-amber-400" />
            <span className="font-display text-xs font-bold uppercase tracking-wider text-amber-200">
              Turno {roundNumber}
            </span>
          </div>
          <span className="text-[10px] font-mono uppercase tracking-wider text-slate-400">
            Iniciativa (SPD)
          </span>
        </div>

        <div
          className={`${
            compactInitiativeMode ? 'space-y-1' : 'space-y-1.5'
          } max-h-[68vh] overflow-y-auto pr-0.5`}
        >
          {orderedUnits.map((unit) => {
            const isActing = unit.id === activeCombatantId;
            const ownedByMe = isCoop && isHeroMine(unit);
            const isEliteLeader = Boolean(
              unit.team === 'enemy' && (unit.isMiniBoss || unit.isElite)
            );
            const isTargetableNow =
              isMyActiveTurn &&
              phase === 'SELECT_TARGET' &&
              unit.team === pendingTargetTeam;
            const hpPct = Math.max(
              0,
              Math.min(100, (unit.hp / Math.max(1, unit.maxHp)) * 100)
            );
            const shPct = Math.max(
              0,
              Math.min(100, (unit.shield / Math.max(1, unit.maxHp)) * 100)
            );
            const mpPct = Math.max(
              0,
              Math.min(100, (unit.mana / Math.max(1, unit.maxMana)) * 100)
            );

            return (
              <div
                key={unit.id}
                ref={isActing ? activeSidebarRowRef : null}
                onClick={() => {
                  if (isTargetableNow) void selectTarget(unit.id);
                }}
                className={`rounded-xl border ${
                  compactInitiativeMode ? 'px-2 py-1.5' : 'px-2.5 py-2'
                } transition-all ${
                  isActing
                    ? 'border-amber-400/90 bg-amber-500/15 shadow-[0_0_16px_rgba(245,158,11,0.22)]'
                    : isTargetableNow
                    ? unit.team === 'ally'
                      ? 'border-emerald-400/60 bg-emerald-950/35 hover:border-emerald-300 cursor-pointer'
                      : 'border-rose-400/60 bg-rose-950/35 hover:border-amber-300 cursor-pointer'
                    : isEliteLeader
                    ? 'border-rose-400/55 bg-rose-950/30'
                    : ownedByMe
                    ? 'border-sky-400/45 bg-sky-950/25'
                    : 'border-white/5 bg-slate-900/55'
                }`}
              >
                <div className="flex items-center justify-between gap-1.5 mb-1">
                  <div className="flex items-center gap-1.5 min-w-0">
                    {isEliteLeader ? (
                      <Crown className="h-3 w-3 shrink-0 text-amber-300" />
                    ) : (
                      <span
                        className={`h-2 w-2 shrink-0 rounded-full ${
                          unit.team === 'ally'
                            ? ownedByMe
                              ? 'bg-sky-400'
                              : 'bg-emerald-400'
                            : 'bg-rose-500'
                        } ${isActing ? 'animate-pulse ring-2 ring-amber-300/60' : ''}`}
                      />
                    )}
                    <span
                      className={`truncate ${
                        compactInitiativeMode ? 'text-[11px]' : 'text-xs'
                      } font-semibold ${
                        isActing
                          ? 'text-amber-100'
                          : isEliteLeader
                          ? 'text-amber-200'
                          : ownedByMe
                          ? 'text-sky-100'
                          : 'text-slate-200'
                      }`}
                      style={
                        unit.team === 'ally' && unit.evolutionId
                          ? {
                              color:
                                findEvolutionById(unit.evolutionId)?.auraColor ??
                                undefined,
                            }
                          : undefined
                      }
                    >
                      {unit.team === 'ally' && unit.ownerUsername
                        ? `${unit.evolutionName ?? unit.className} • @${unit.ownerUsername}`
                        : unit.evolutionName
                        ? `${unit.evolutionName}`
                        : unit.name}{' '}
                      <span className="font-mono text-[10px] text-slate-400">
                        ({getEffectiveSpeed(unit)})
                      </span>
                    </span>
                  </div>
                  {isCoop &&
                    unit.team === 'ally' &&
                    unit.controllerPlayerId &&
                    unit.ownerPlayerId &&
                    unit.controllerPlayerId !== unit.ownerPlayerId && (
                      <span className="shrink-0 rounded-md border border-amber-400/45 bg-amber-500/15 px-1.5 py-0.5 text-[9px] font-bold text-amber-200">
                        Assumido por{' '}
                        {unit.controllerPlayerId === myPlayerId
                          ? '@Você'
                          : `@${unit.controllerUsername ?? 'Host'}`}
                      </span>
                    )}
                  <div className="flex items-center gap-1 shrink-0">
                    {unit.team === 'ally' &&
                      ((unit.pendingRandomSkillOffers?.length ?? 0) > 0 ||
                        unit.unspentStatPoints > 0) && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openProgressionModal();
                          }}
                          title="Este herói possui pontos de status ou oferta de habilidade aleatória pendente!"
                          className={`rounded px-1.5 py-0.5 font-mono text-[8px] font-black uppercase tracking-wider animate-pulse ${
                            (unit.pendingRandomSkillOffers?.length ?? 0) > 0
                              ? 'bg-fuchsia-400 text-slate-950'
                              : 'bg-amber-400 text-slate-950'
                          }`}
                        >
                          {(unit.pendingRandomSkillOffers?.length ?? 0) > 0
                            ? '🎲 Skill'
                            : `+${unit.unspentStatPoints} pts`}
                        </button>
                      )}
                    {isActing && (
                      <span className="rounded bg-amber-400/20 px-1.5 py-0.5 text-[8px] font-black uppercase tracking-wider text-amber-300">
                        Vez
                      </span>
                    )}
                  </div>
                </div>

                {/* Mini Red HP Bar + White/Yellow Shield Overlay */}
                <div className="relative h-1.5 w-full rounded-full bg-slate-900/90 overflow-hidden mb-1">
                  <div
                    className="h-full bg-gradient-to-r from-red-600 to-rose-500 transition-all duration-300"
                    style={{ width: `${hpPct}%` }}
                  />
                  {shPct > 0 && (
                    <div
                      className="absolute inset-y-0 left-0 bg-gradient-to-r from-amber-200 via-yellow-300 to-white transition-all duration-300"
                      style={{ width: `${shPct}%`, opacity: 0.82 }}
                    />
                  )}
                </div>

                {/* Mini Blue Mana Bar */}
                <div className="h-1 w-full rounded-full bg-slate-900/90 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-600 to-sky-400 transition-all duration-300"
                    style={{ width: `${mpPct}%` }}
                  />
                </div>

                {/* Active Status Icons + Shield numeric pill */}
                {(unit.statuses.length > 0 || unit.shield > 0) && (
                  <div className="mt-1.5 flex flex-wrap items-center gap-1">
                    {unit.shield > 0 && (
                      <span className="rounded bg-yellow-300/20 border border-yellow-300/60 px-1 py-0.5 font-mono text-[9px] font-bold text-yellow-200">
                        +{unit.shield}
                      </span>
                    )}
                    {unit.statuses.map((st) => (
                      <StatusBadge key={st.type} status={st} />
                    ))}
                  </div>
                )}
              </div>
            );
          })}
        </div>
      </aside>

      {/* ================================================================= */}
      {/* RODAPÉ CENTRAL: Submenus + Painel do Personagem Ativo             */}
      {/* ================================================================= */}
      <div className="pointer-events-none fixed inset-x-0 bottom-4 flex flex-col items-center px-4 gap-2">
        {latestLog && (
          <div className="rounded-full border border-white/10 bg-slate-950/78 px-4 py-1 text-xs text-slate-200 backdrop-blur-md shadow-lg max-w-xl truncate">
            {latestLog.text}
          </div>
        )}

        {/* Submenu 1: SELECT_SKILL (4 Primary/Evolved Skills + Separated ★ Maestria Section) */}
        {phase === 'SELECT_SKILL' && displayedHero && (
          <div className="pointer-events-auto w-full max-w-xl rounded-2xl border border-amber-400/30 bg-slate-950/92 p-3 backdrop-blur-xl shadow-2xl">
            <div className="flex items-center justify-between mb-2 px-1">
              <div className="flex items-center gap-2 min-w-0">
                <span
                  className="text-[11px] font-bold uppercase tracking-wider truncate"
                  style={{
                    color: displayedHeroAuraColor ?? '#fcd34d',
                  }}
                >
                  Habilidades — {displayedHeroClassTitle} ({displayedHero.name})
                </span>
                {isCoop &&
                  displayedHero.controllerPlayerId &&
                  displayedHero.ownerPlayerId &&
                  displayedHero.controllerPlayerId !==
                    displayedHero.ownerPlayerId && (
                    <span className="shrink-0 rounded-full border border-amber-400/50 bg-amber-500/15 px-2 py-0.5 text-[9.5px] font-bold text-amber-200">
                      Assumido por{' '}
                      {displayedHero.controllerPlayerId === myPlayerId
                        ? '@Você'
                        : `@${displayedHero.controllerUsername ?? 'Host'}`}
                    </span>
                  )}
                {displayedHero.evolutionId && (
                  <span
                    className="shrink-0 rounded-full border px-1.5 py-0.5 text-[9px] font-black uppercase tracking-wider"
                    style={{
                      color: displayedHeroAuraColor ?? '#fbbf24',
                      borderColor: `${displayedHeroAuraColor ?? '#fbbf24'}65`,
                      backgroundColor: `${displayedHeroAuraColor ?? '#fbbf24'}18`,
                    }}
                  >
                    Evoluído
                  </span>
                )}
              </div>
              <button
                type="button"
                onClick={cancelSelection}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-slate-400 hover:bg-white/10 hover:text-slate-100 transition shrink-0"
              >
                <X className="h-3 w-3" /> Voltar
              </button>
            </div>

            <div className="max-h-64 overflow-y-auto pr-1 space-y-2.5">
              {/* Core 4 Class / Evolution Skills */}
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                {primarySkills.map((skill) => {
                  const canAfford = displayedHero.mana >= skill.manaCost;
                  const cdRemaining = displayedHero.skillCooldowns[skill.id] ?? 0;
                  const onCooldown = cdRemaining > 0;
                  const isDisabled = !canAfford || onCooldown;
                  const vengeanceHot = Boolean(
                    !onCooldown &&
                      skill.vengeanceBonus &&
                      displayedHero.tookDamageSinceLastTurn
                  );
                  return (
                    <button
                      key={skill.id}
                      type="button"
                      disabled={isDisabled}
                      onClick={() => void chooseSkill(skill)}
                      className={`flex flex-col text-left rounded-xl border px-3 py-2 transition ${
                        onCooldown
                          ? 'border-slate-700/75 bg-slate-950/75 opacity-55 cursor-not-allowed'
                          : vengeanceHot
                          ? 'border-rose-400/75 bg-rose-950/40 hover:bg-slate-800/80 disabled:opacity-40'
                          : skill.isEvolutionSkill
                          ? 'border-amber-400/35 bg-slate-900/90 hover:border-amber-300/80 hover:bg-slate-800/85 disabled:opacity-40'
                          : 'border-white/10 bg-slate-900/80 hover:border-amber-400/60 hover:bg-slate-800/80 disabled:opacity-40'
                      }`}
                      style={
                        !onCooldown &&
                        skill.isEvolutionSkill &&
                        displayedHeroAuraColor
                          ? { borderColor: `${displayedHeroAuraColor}55` }
                          : undefined
                      }
                    >
                      <div className="flex items-center justify-between gap-2 w-full">
                        <span
                          className={`inline-flex items-center gap-1 text-xs font-bold ${
                            onCooldown ? 'text-slate-400' : 'text-slate-100'
                          }`}
                        >
                          {skill.name}
                          {vengeanceHot && (
                            <span className="ml-1 text-[9px] text-rose-300">
                              (+35%!)
                            </span>
                          )}
                        </span>
                        <div className="flex items-center gap-1 shrink-0">
                          {onCooldown ? (
                            <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/45 bg-amber-950/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                              <Clock className="h-2.5 w-2.5" />
                              Recarga: {cdRemaining}t
                            </span>
                          ) : (
                            skill.cooldown > 0 && (
                              <span
                                title={`Tempo de recarga: ${skill.cooldown} ${
                                  skill.cooldown === 1 ? 'turno' : 'turnos'
                                }`}
                                className="rounded-md bg-slate-800/90 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-slate-400"
                              >
                                CD {skill.cooldown}t
                              </span>
                            )
                          )}
                          <span
                            className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                              skill.manaCost === 0
                                ? 'bg-slate-800 text-slate-300'
                                : canAfford
                                ? 'bg-blue-500/20 text-sky-300 border border-sky-400/30'
                                : 'bg-rose-950 text-rose-400'
                            }`}
                          >
                            {skill.manaCost} MP
                          </span>
                        </div>
                      </div>
                      <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                        {skill.description}
                      </p>
                    </button>
                  );
                })}

                {/* Locked Class Skill Slots (auto-unlocked at Levels 2, 3, 4) */}
                {lockedCoreEntries.map(({ skill: lockedSkill, unlockLevel }) => (
                  <div
                    key={`locked-${lockedSkill.id}`}
                    title={`Desbloqueada automaticamente no Nv. ${unlockLevel}: ${lockedSkill.name} — ${lockedSkill.description}`}
                    className="flex flex-col justify-between rounded-xl border border-dashed border-white/10 bg-slate-950/60 px-3 py-2 opacity-60 select-none"
                  >
                    <div className="flex items-center justify-between gap-2">
                      <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-slate-400 truncate">
                        <Lock className="h-3 w-3 shrink-0 text-slate-500" />
                        <span className="truncate">{lockedSkill.name}</span>
                      </span>
                      <span className="shrink-0 rounded-md border border-slate-700/80 bg-slate-900 px-1.5 py-0.5 font-mono text-[9px] font-bold text-slate-400">
                        🔒 Nv. {unlockLevel}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-500 mt-0.5 line-clamp-1">
                      Aprendida automaticamente ao atingir o Nível {unlockLevel}.
                    </p>
                  </div>
                ))}
              </div>

              {/* Visually Separated ★ Aleatória / Maestria Section (Level 5+ Global Random Skills, max 4) */}
              {masterySkills.length > 0 && (
                <div className="pt-2 border-t border-fuchsia-400/25">
                  <div className="flex items-center gap-1.5 px-1 mb-1.5">
                    <Star className="h-3 w-3 text-fuchsia-300 fill-fuchsia-300" />
                    <span className="text-[10px] font-black uppercase tracking-wider text-fuchsia-300">
                      ★ Aleatória / Maestria ({masterySkills.length}/4)
                    </span>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {masterySkills.map((skill) => {
                      const canAfford = displayedHero.mana >= skill.manaCost;
                      const cdRemaining =
                        displayedHero.skillCooldowns[skill.id] ?? 0;
                      const onCooldown = cdRemaining > 0;
                      const isDisabled = !canAfford || onCooldown;
                      const poolMeta = findGlobalRandomSkillById(skill.id);
                      const originClass =
                        skill.originClassName ?? poolMeta?.originClassName;
                      return (
                        <button
                          key={skill.id}
                          type="button"
                          disabled={isDisabled}
                          onClick={() => void chooseSkill(skill)}
                          className={`flex flex-col text-left rounded-xl border px-3 py-2 transition ${
                            onCooldown
                              ? 'border-slate-700/75 bg-slate-950/75 opacity-55 cursor-not-allowed'
                              : 'border-fuchsia-400/50 bg-fuchsia-950/28 hover:border-amber-300/80 hover:bg-fuchsia-950/45 disabled:opacity-40'
                          }`}
                        >
                          <div className="flex items-center justify-between gap-2 w-full">
                            <span
                              className={`inline-flex items-center gap-1 text-xs font-bold min-w-0 ${
                                onCooldown ? 'text-slate-400' : 'text-fuchsia-100'
                              }`}
                            >
                              <span className="truncate">{skill.name}</span>
                              <span className="shrink-0 rounded border border-fuchsia-400/55 bg-fuchsia-500/20 px-1 py-0.5 text-[8.5px] font-black text-fuchsia-200">
                                {originClass
                                  ? `★ ${originClass}`
                                  : '★ Aleatória'}
                              </span>
                            </span>
                            <div className="flex items-center gap-1 shrink-0">
                              {onCooldown ? (
                                <span className="inline-flex items-center gap-1 rounded-md border border-amber-500/45 bg-amber-950/80 px-1.5 py-0.5 font-mono text-[10px] font-bold text-amber-300">
                                  <Clock className="h-2.5 w-2.5" />
                                  {cdRemaining}t
                                </span>
                              ) : (
                                skill.cooldown > 0 && (
                                  <span className="rounded-md bg-slate-800/90 px-1.5 py-0.5 font-mono text-[9px] font-semibold text-slate-400">
                                    CD {skill.cooldown}t
                                  </span>
                                )
                              )}
                              <span
                                className={`rounded-md px-1.5 py-0.5 font-mono text-[10px] font-bold ${
                                  canAfford
                                    ? 'bg-blue-500/20 text-sky-300 border border-sky-400/30'
                                    : 'bg-rose-950 text-rose-400'
                                }`}
                              >
                                {skill.manaCost} MP
                              </span>
                            </div>
                          </div>
                          <p className="text-[10px] text-slate-300/90 mt-0.5 leading-snug">
                            {skill.description}
                          </p>
                        </button>
                      );
                    })}
                  </div>
                </div>
              )}
            </div>
          </div>
        )}

        {/* Submenu 2: SELECT_TARGET (Enemy or Ally for Luz Restauradora!) */}
        {phase === 'SELECT_TARGET' && pendingSkill && (
          <div
            className={`pointer-events-auto w-full max-w-xl rounded-2xl border px-4 py-3 backdrop-blur-xl shadow-2xl bg-slate-950/90 ${
              pendingTargetTeam === 'ally'
                ? 'border-emerald-400/50'
                : 'border-rose-400/45'
            }`}
          >
            <div className="flex items-center justify-between gap-2 mb-2">
              <div className="flex items-center gap-2 text-xs font-semibold text-amber-200">
                <Crosshair
                  className={`h-4 w-4 animate-pulse ${
                    pendingTargetTeam === 'ally'
                      ? 'text-emerald-400'
                      : 'text-rose-400'
                  }`}
                />
                Clique em um{' '}
                {pendingTargetTeam === 'ally' ? 'aliado' : 'inimigo'} na cena 3D
                para usar{' '}
                <strong className="text-sky-300">{pendingSkill.name}</strong>
              </div>
              <button
                type="button"
                onClick={cancelSelection}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-slate-400 hover:bg-white/10 hover:text-slate-100 transition"
              >
                <X className="h-3 w-3" /> Cancelar
              </button>
            </div>
            <div className="flex flex-wrap gap-1.5">
              {targetPool.map((unit) => (
                <button
                  key={unit.id}
                  type="button"
                  onClick={() => void selectTarget(unit.id)}
                  className={`rounded-lg border px-2.5 py-1 text-xs font-semibold transition ${
                    pendingTargetTeam === 'ally'
                      ? 'border-emerald-400/50 bg-emerald-950/50 text-emerald-100 hover:border-emerald-300'
                      : unit.id === selectedTargetId
                      ? 'border-rose-400 bg-rose-500/20 text-rose-100'
                      : 'border-white/10 bg-slate-900/80 text-slate-200 hover:border-amber-400'
                  }`}
                >
                  {unit.name}{' '}
                  <span className="font-mono text-[10px] opacity-80">
                    ({unit.hp}/{unit.maxHp})
                  </span>
                </button>
              ))}
            </div>
          </div>
        )}

        {/* Submenu 3: ITENS */}
        {itemsMenuOpen && isPlayerControllable && (
          <div className="pointer-events-auto w-full max-w-xl rounded-2xl border border-emerald-400/30 bg-slate-950/90 p-3 backdrop-blur-xl shadow-2xl">
            <div className="flex items-center justify-between mb-2 px-1">
              <span className="text-[11px] font-bold uppercase tracking-wider text-emerald-300">
                Consumíveis do Inventário
              </span>
              <button
                type="button"
                onClick={cancelSelection}
                className="inline-flex items-center gap-1 rounded-md px-2 py-0.5 text-[11px] text-slate-400 hover:bg-white/10 hover:text-slate-100 transition"
              >
                <X className="h-3 w-3" /> Fechar
              </button>
            </div>
            {consumables.length === 0 ? (
              <div className="py-3 text-center text-xs text-slate-400">
                Nenhum consumível restante no inventário.
              </div>
            ) : (
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2">
                {consumables.map((item) => (
                  <button
                    key={item.id}
                    type="button"
                    onClick={() => void useItem(item.id)}
                    className="flex flex-col text-left rounded-xl border border-white/10 bg-slate-900/80 px-3 py-2 hover:border-emerald-400/60 hover:bg-slate-800/80 transition"
                  >
                    <div className="flex items-center justify-between gap-1 w-full">
                      <span className="text-xs font-bold text-slate-100 truncate">
                        {item.name}
                      </span>
                      <span className="rounded bg-emerald-500/20 px-1.5 py-0.5 font-mono text-[10px] font-bold text-emerald-300">
                        x{item.quantity}
                      </span>
                    </div>
                    <p className="text-[10px] text-slate-400 mt-0.5 leading-snug">
                      {item.description}
                    </p>
                  </button>
                ))}
              </div>
            )}
          </div>
        )}

        {/* Painel Principal do Personagem Ativo */}
        {displayedHero && (
          <div className="pointer-events-auto w-full max-w-xl rounded-2xl border border-white/12 bg-slate-950/80 px-5 py-3.5 backdrop-blur-xl shadow-2xl">
            <div className="flex items-center justify-between gap-3 mb-2">
              <div className="min-w-0">
                <div className="flex items-center gap-2 flex-wrap">
                  <span
                    className="font-display text-sm md:text-base font-bold text-slate-100 truncate"
                    style={
                      displayedHeroAuraColor
                        ? {
                            color: displayedHeroAuraColor,
                            textShadow: `0 0 14px ${displayedHeroAuraColor}60`,
                          }
                        : undefined
                    }
                  >
                    {displayedHeroClassTitle} Nível {displayedHero.level}{' '}
                    <span className="font-mono text-xs font-medium text-slate-400">
                      ({displayedHero.xp}/{displayedHero.xpToNext})
                    </span>
                  </span>
                  {displayedHeroPassiveDesc && (
                    <span
                      title={`Passiva da Evolução (${displayedHeroClassTitle}): ${displayedHeroPassiveDesc}`}
                      className="group relative inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[10px] font-bold cursor-help"
                      style={{
                        color: displayedHeroAuraColor ?? '#fde047',
                        borderColor: `${displayedHeroAuraColor ?? '#fde047'}65`,
                        backgroundColor: `${displayedHeroAuraColor ?? '#fde047'}18`,
                      }}
                    >
                      <Star className="h-3 w-3 fill-current" />
                      <span className="hidden sm:inline">Passiva</span>
                      {/* Rich Hover Tooltip */}
                      <span className="pointer-events-none invisible group-hover:visible opacity-0 group-hover:opacity-100 transition-opacity absolute bottom-full left-1/2 -translate-x-1/2 mb-2 w-60 rounded-xl border border-white/15 bg-slate-950/96 p-2.5 text-left text-[11px] font-normal text-slate-200 shadow-2xl z-50">
                        <span
                          className="block text-[10px] font-black uppercase tracking-wider mb-0.5"
                          style={{ color: displayedHeroAuraColor ?? '#fde047' }}
                        >
                          ★ Passiva — {displayedHeroClassTitle}
                        </span>
                        {displayedHeroPassiveDesc}
                      </span>
                    </span>
                  )}
                  <span className="rounded bg-white/10 px-1.5 py-0.5 text-[10px] font-semibold text-slate-300 truncate max-w-[130px]">
                    {displayedHero.name}
                  </span>
                </div>
                <div className="mt-1.5 h-1.5 w-48 sm:w-56 rounded-full bg-slate-900/95 border border-purple-400/25 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-purple-500 via-fuchsia-400 to-amber-300 transition-all duration-300 shadow-[0_0_8px_rgba(217,70,239,0.5)]"
                    style={{ width: `${xpPct}%` }}
                  />
                </div>
              </div>

              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={openProgressionModal}
                  title="Abrir ficha de evolução, atributos e habilidades aleatórias"
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-xs font-bold transition ${
                    totalPendingRandomOffers > 0
                      ? 'border-fuchsia-400 bg-fuchsia-500/20 text-fuchsia-200 animate-pulse shadow-lg shadow-fuchsia-500/20'
                      : totalUnspentPoints > 0
                      ? 'border-amber-400 bg-amber-500/20 text-amber-200 shadow-lg shadow-amber-500/15'
                      : 'border-white/15 bg-white/5 text-slate-300 hover:border-amber-400/50 hover:text-amber-200'
                  }`}
                >
                  <ArrowUpCircle className="h-3.5 w-3.5" />
                  <span>
                    {totalPendingRandomOffers > 0
                      ? `Skill! (${totalUnspentPoints} pts)`
                      : totalUnspentPoints > 0
                      ? `Evoluir (+${totalUnspentPoints})`
                      : 'Atributos'}
                  </span>
                </button>
                <span
                  title={isCoop ? 'Seu Ouro individual na expedição' : 'Ouro da jornada'}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-amber-500/25 bg-amber-500/10 px-2.5 py-1 font-mono text-xs font-bold text-amber-300"
                >
                  <Coins className="h-3.5 w-3.5 text-amber-400" />
                  {displayedGold}
                </span>
              </div>
            </div>

            {/* HP (Red + Shield White/Yellow Overlay) & Mana (Blue) */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5 mb-3">
              <div>
                <div className="flex justify-between text-[11px] font-semibold mb-1">
                  <span className="text-rose-300">
                    HP
                    {displayedHero.shield > 0 && (
                      <span className="ml-1.5 text-yellow-300 font-mono">
                        +{displayedHero.shield} Escudo
                      </span>
                    )}
                  </span>
                  <span className="font-mono text-slate-200">
                    {displayedHero.hp} / {displayedHero.maxHp}
                  </span>
                </div>
                <div className="relative h-2.5 w-full rounded-full bg-slate-900 border border-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-red-600 to-rose-500 transition-all duration-300"
                    style={{ width: `${heroHpPct}%` }}
                  />
                  {heroShieldPct > 0 && (
                    <div
                      className="absolute inset-y-0 left-0 bg-gradient-to-r from-amber-200 via-yellow-300 to-white border-r border-white transition-all duration-300"
                      style={{ width: `${heroShieldPct}%`, opacity: 0.78 }}
                    />
                  )}
                </div>
              </div>

              <div>
                <div className="flex justify-between text-[11px] font-semibold mb-1">
                  <span className="text-sky-300">Mana</span>
                  <span className="font-mono text-slate-200">
                    {displayedHero.mana} / {displayedHero.maxMana}
                  </span>
                </div>
                <div className="h-2.5 w-full rounded-full bg-slate-900 border border-white/10 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-r from-blue-600 to-sky-400 transition-all duration-300"
                    style={{ width: `${heroManaPct}%` }}
                  />
                </div>
              </div>
            </div>

            {/* Co-op Waiting Banner when another player is taking their turn */}
            {isWaitingForTeammate && activeUnit && (
              <div className="mb-2.5 flex items-center justify-center gap-2 rounded-xl border border-amber-400/40 bg-amber-950/55 px-3 py-1.5 text-xs font-bold text-amber-200">
                <span>
                  ⏳ Turno de @{activeUnit.ownerUsername ?? 'Aliado'} ({activeUnit.className})...
                </span>
              </div>
            )}

            {/* Host Emergency Escape Button if an enemy turn stalls > 7s in Multiplayer */}
            {isCoop && isHost && isEnemyTurn && showForceEnemyBtn && (
              <div className="mb-2.5 flex items-center justify-between gap-2 rounded-xl border border-amber-400/55 bg-amber-950/65 px-3 py-1.5 text-xs text-amber-100">
                <span className="truncate font-semibold">
                  Turno de {activeEnemyUnit?.name ?? 'Inimigo'} demorando...
                </span>
                <button
                  type="button"
                  disabled={forcingEnemyTurn}
                  onClick={() => void handleForceEnemyTurn()}
                  className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-amber-300/75 bg-amber-400 px-2.5 py-1 text-[11px] font-black text-slate-950 shadow hover:bg-amber-300 transition disabled:opacity-60"
                >
                  <Zap className="h-3.5 w-3.5" />
                  {forcingEnemyTurn
                    ? 'Executando...'
                    : '⚡ Forçar Ação do Inimigo'}
                </button>
              </div>
            )}

            {/* 3 Main Action Buttons: Luta, Itens, Foco */}
            <div className="grid grid-cols-3 gap-2.5">
              <button
                type="button"
                disabled={!isPlayerControllable}
                onClick={openSkillMenu}
                className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition disabled:opacity-40 ${
                  phase === 'SELECT_SKILL' || phase === 'SELECT_TARGET'
                    ? 'border-amber-400 bg-amber-500/25 text-amber-100 shadow-lg shadow-amber-500/15'
                    : 'border-white/12 bg-white/5 text-slate-100 hover:border-amber-400/60 hover:bg-amber-500/15'
                }`}
              >
                <Flame className="h-4 w-4 text-amber-400" />
                Luta
              </button>

              <button
                type="button"
                disabled={!isPlayerControllable}
                onClick={toggleItemsMenu}
                className={`inline-flex items-center justify-center gap-2 rounded-xl border px-4 py-2.5 text-sm font-bold transition disabled:opacity-40 ${
                  itemsMenuOpen
                    ? 'border-emerald-400 bg-emerald-500/25 text-emerald-100 shadow-lg shadow-emerald-500/15'
                    : 'border-white/12 bg-white/5 text-slate-100 hover:border-emerald-400/60 hover:bg-emerald-500/15'
                }`}
              >
                <Backpack className="h-4 w-4 text-emerald-400" />
                Itens
              </button>

              <button
                type="button"
                disabled={!isPlayerControllable}
                onClick={() => void useFocus()}
                title="-40% dano recebido até o próximo turno e +2 Mana"
                className="inline-flex items-center justify-center gap-2 rounded-xl border border-white/12 bg-white/5 px-4 py-2.5 text-sm font-bold text-slate-100 hover:border-sky-400/60 hover:bg-sky-500/15 transition disabled:opacity-40"
              >
                <Sparkles className="h-4 w-4 text-sky-400" />
                Foco
              </button>
            </div>
          </div>
        )}
      </div>
    </div>
  );
}

export default BattleHUD;
