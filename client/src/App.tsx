import { useEffect } from 'react';
import { AreaClearedModal } from './components/AreaClearedModal';
import { AuthModal } from './components/AuthModal';
import { BattleScene, type BattleSceneMode } from './components/BattleScene';
import { BattleHUD } from './components/BattleHUD';
import { CampfireModal } from './components/CampfireModal';
import { EventModal } from './components/EventModal';
import { ExpeditionMap } from './components/ExpeditionMap';
import { LevelUpModal } from './components/LevelUpModal';
import { PartySetupScreen } from './components/PartySetupScreen';
import { ShopModal } from './components/ShopModal';
import { TitleScreen } from './components/TitleScreen';
import { SettingsWidget } from './components/SettingsWidget';
import { ToastBanner } from './components/ToastBanner';
import { LeaderboardModal } from './components/ui/LeaderboardModal';
import { RunEndScreen } from './components/ui/RunEndScreen';
import { useAuthStore } from './store/authStore';
import { useBattleStore } from './store/battleStore';

export function App() {
  const screenPhase = useBattleStore((s) => s.screenPhase);
  const restoreSession = useAuthStore((s) => s.restoreSession);

  useEffect(() => {
    void restoreSession();
  }, [restoreSession]);

  const sceneMode: BattleSceneMode =
    screenPhase === 'title'
      ? 'menu'
      : screenPhase === 'setup'
      ? 'setup'
      : screenPhase === 'campfire'
      ? 'campfire'
      : 'battle';

  return (
    <main className="relative min-h-screen w-full overflow-x-hidden bg-obsidian text-slate-100">
      {/* Persistent 3D Three.js Arena (unmounted during 'map' so the 3D War Table runs alone at 60 FPS) */}
      {screenPhase !== 'map' && <BattleScene mode={sceneMode} />}

      {/* Stage 1: Cinematic Fullscreen Title Screen */}
      {screenPhase === 'title' && <TitleScreen />}

      {/* Stage 3: Expedition Party Preparation Screen */}
      {screenPhase === 'setup' && <PartySetupScreen />}

      {/* 3D Inscryption-style War Table Campaign Map */}
      {screenPhase === 'map' && <ExpeditionMap />}

      {/* Minimalist translucent turn-based Battle HUD */}
      {screenPhase === 'battle' && <BattleHUD />}

      {/* Random narrative event node */}
      {screenPhase === 'event' && <EventModal />}

      {/* Shop node */}
      {screenPhase === 'shop' && <ShopModal />}

      {/* Campfire node */}
      {screenPhase === 'campfire' && <CampfireModal />}

      {/* Area Boss Cleared -> Next Act Transition */}
      {screenPhase === 'area_cleared' && <AreaClearedModal />}

      {/* Victory / Defeat summary with NeonDB event timeline */}
      {(screenPhase === 'victory' || screenPhase === 'defeat') && (
        <RunEndScreen />
      )}

      {/* Stage 2: Authentication & Password Recovery Modal */}
      <AuthModal />

      {/* Hero Stat Allocation & Level 5/10/15 Milestone Skills Modal */}
      <LevelUpModal />

      {/* Global Leaderboard Modal */}
      <LeaderboardModal />

      {/* Discrete NeonDB save toast & error banner */}
      <ToastBanner />

      {/* Bottom-right Audio Settings Gear (hidden on TitleScreen) */}
      {screenPhase !== 'title' && <SettingsWidget />}
    </main>
  );
}

export default App;
