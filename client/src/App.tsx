import { useEffect } from 'react';
import { AreaClearedModal } from './components/AreaClearedModal';
import { AuthModal } from './components/AuthModal';
import { BattleErrorBoundary } from './components/BattleErrorBoundary';
import { BattleScene, type BattleSceneMode } from './components/BattleScene';
import { BattleHUD } from './components/BattleHUD';
import { CampfireModal } from './components/CampfireModal';
import { CampaignVictoryModal } from './components/CampaignVictoryModal';
import { ClassUnlockedModal } from './components/ClassUnlockedModal';
import { EventModal } from './components/EventModal';
import { ExpeditionMap } from './components/ExpeditionMap';
import { ForgeModal } from './components/ForgeModal';
import { InventoryModal } from './components/InventoryModal';
import { LevelUpModal } from './components/LevelUpModal';
import { MultiplayerLobby } from './components/MultiplayerLobby';
import { PartySetupScreen } from './components/PartySetupScreen';
import { ShopModal } from './components/ShopModal';
import { TitleScreen } from './components/TitleScreen';
import { SettingsWidget } from './components/SettingsWidget';
import { ToastBanner } from './components/ToastBanner';
import { LeaderboardModal } from './components/ui/LeaderboardModal';
import { RunEndScreen } from './components/ui/RunEndScreen';
import { useAuthStore } from './store/authStore';
import { useBattleStore } from './store/battleStore';
import { useMultiplayerStore } from './store/multiplayerStore';

export function App() {
  const screenPhase = useBattleStore((s) => s.screenPhase);
  const restoreSession = useAuthStore((s) => s.restoreSession);

  useEffect(() => {
    void restoreSession();
    return () => {
      useMultiplayerStore.getState().disconnectFromRoom();
    };
  }, [restoreSession]);

  const sceneMode: BattleSceneMode =
    screenPhase === 'title'
      ? 'menu'
      : screenPhase === 'setup' || screenPhase === 'lobby'
      ? 'setup'
      : screenPhase === 'campfire'
      ? 'campfire'
      : 'battle';

  return (
    <main className="relative min-h-screen w-full overflow-x-hidden bg-obsidian text-slate-100">
      {/* Persistent 3D Three.js Arena + Battle HUD wrapped in BattleErrorBoundary (never silent black screen!) */}
      <BattleErrorBoundary resetKey={screenPhase}>
        {screenPhase !== 'map' && <BattleScene mode={sceneMode} />}
        {screenPhase === 'battle' && <BattleHUD />}
      </BattleErrorBoundary>

      {/* Stage 1: Cinematic Fullscreen Title Screen */}
      {screenPhase === 'title' && <TitleScreen />}

      {/* Stage 3: Expedition Party Preparation Screen (Solo) */}
      {screenPhase === 'setup' && <PartySetupScreen />}

      {/* Co-op Multiplayer Room Lobby (3D live party showcase behind) */}
      {screenPhase === 'lobby' && <MultiplayerLobby />}

      {/* 3D Inscryption-style War Table Campaign Map */}
      {screenPhase === 'map' && <ExpeditionMap />}

      {/* Map-Exclusive Inventory (6-Slot Equipment + Private/Public Chest) & Forge */}
      {screenPhase === 'map' && <InventoryModal />}
      {screenPhase === 'map' && <ForgeModal />}

      {/* Random narrative event node */}
      {screenPhase === 'event' && <EventModal />}

      {/* Shop node */}
      {screenPhase === 'shop' && <ShopModal />}

      {/* Campfire node */}
      {screenPhase === 'campfire' && <CampfireModal />}

      {/* Area Boss Cleared -> Next Act Transition */}
      {screenPhase === 'area_cleared' && <AreaClearedModal />}

      {/* Act 3 Campaign Victory Commemorative Screen */}
      {screenPhase === 'campaign_victory' && <CampaignVictoryModal />}

      {/* Legacy Victory / Defeat summary with NeonDB event timeline */}
      {(screenPhase === 'victory' || screenPhase === 'defeat') && (
        <RunEndScreen />
      )}

      {/* Stage 2: Authentication & Password Recovery Modal */}
      <AuthModal />

      {/* Hero Stat Allocation & Level 5/10/15 Milestone Skills Modal */}
      <LevelUpModal />

      {/* Permanent Class Unlocked Commemorative Modal */}
      <ClassUnlockedModal />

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
