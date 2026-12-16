import type { RoomDTO, RoomMemberDTO, RunDTO } from '@shared/types';

export interface MultiplayerBridgeApi {
  isMultiplayer: () => boolean;
  getRoomCode: () => string | null;
  getVersion: () => number;
  isHost: () => boolean;
  getMyPlayerId: () => string | null;
  getMembers: () => RoomMemberDTO[];
  getMyMember: () => RoomMemberDTO | null;
  isMyHero: (heroId: string) => boolean;
  acceptServerUpdate: (
    room: RoomDTO,
    members: RoomMemberDTO[],
    run?: RunDTO | null,
    skipLocalActionId?: string | null
  ) => void;
  forceResync: () => Promise<void>;
}

let bridge: MultiplayerBridgeApi = {
  isMultiplayer: () => false,
  getRoomCode: () => null,
  getVersion: () => 0,
  isHost: () => true,
  getMyPlayerId: () => null,
  getMembers: () => [],
  getMyMember: () => null,
  isMyHero: () => true,
  acceptServerUpdate: () => {},
  forceResync: async () => {},
};

export function registerMultiplayerBridge(impl: MultiplayerBridgeApi) {
  bridge = impl;
}

export function getMpBridge(): MultiplayerBridgeApi {
  return bridge;
}
