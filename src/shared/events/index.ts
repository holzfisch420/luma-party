import type { MyPhoto, PendingPhoto } from '../photos';
/**
 * Typisierte Socket.IO-Events zwischen Client und Server.
 * Generisch gehalten: Spiele kommunizieren nur über `game:action`, `game:state` und `game:event`.
 */
import type { EmoteEvent } from '../emotes';
import type { GameEventPayload, GameStatePayload, Notice, RoomSnapshot } from '../types/room';

export type Ack<T = void> = (res: AckResult<T>) => void;
export type AckResult<T = void> = { ok: true; data: T } | { ok: false; error: string };

export interface HostSessionData {
  code: string;
  hostToken: string;
}
export interface PlayerSessionData {
  code: string;
  playerId: string;
  token: string;
}

export interface GameActionMessage {
  type: string;
  payload?: unknown;
}

export interface ClientToServerEvents {
  'host:create': (ack: Ack<HostSessionData>) => void;
  'host:resume': (data: HostSessionData, ack: Ack<HostSessionData>) => void;
  'host:closeRoom': () => void;
  /** authToken = angemeldetes Konto (Name + Avatar kommen dann vom Konto) */
  /** avatar = selbst gebauter Avatar (Gäste ohne Konto) */
  'player:join': (data: { code: string; name: string; authToken?: string | null; avatar?: unknown }, ack: Ack<PlayerSessionData>) => void;
  'player:resume': (data: { code: string; token: string }, ack: Ack<PlayerSessionData>) => void;
  'player:leave': () => void;
  /** Avatar/Name nach Änderung im Konto neu laden */
  'player:refreshProfile': (data: { authToken: string }) => void;
  /** Gast ändert seinen Avatar in der Lobby */
  'player:setAvatar': (data: { avatar: unknown }) => void;
  'room:selectGame': (data: { gameId: string }) => void;
  /** Titelbildschirm eines Spiels öffnen / Seite wechseln / schließen (Fernseher oder Spielleitung) */
  'room:openMenu': (data: { gameId: string }) => void;
  'room:menuView': (data: { view: string }) => void;
  'room:closeMenu': () => void;
  /** Willkommensbildschirm öffnen/schließen (Fernseher oder Spielleitung) */
  'room:setWelcome': (data: { open: boolean }) => void;
  'room:setHostControl': (data: { enabled: boolean }) => void;
  /** Strafe für den letzten Platz (Spielleitung oder Fernseher), leer = aus */
  'room:setPenalty': (data: { text: string }) => void;
  /** Party-Pokal: Siegerehrung zeigen/schließen bzw. für einen neuen Abend zurücksetzen */
  'room:showCup': (data: { open: boolean }) => void;
  'room:resetCup': () => void;
  'room:updateSettings': (data: { gameId: string; settings: unknown }, ack?: Ack) => void;
  'room:startGame': (ack?: Ack) => void;
  'room:restartGame': (ack?: Ack) => void;
  'room:backToLauncher': () => void;
  'room:kickPlayer': (data: { playerId: string }) => void;
  'game:action': (action: GameActionMessage) => void;
  /** Zuschauer schickt ein Emote (Abklingzeit) oder einen Bildschirmeffekt (1× pro Spiel) */
  'player:emote': (data: { kind: 'emote' | 'effect'; id: string }, ack?: Ack) => void;
  /** Foto aus der Galerie (auf dem Handy verkleinert) teilen / beschriften / löschen / eigene auflisten */
  'photo:add': (data: { data: ArrayBuffer; caption?: string }, ack?: Ack<{ id: string }>) => void;
  'photo:caption': (data: { id: string; caption: string }, ack?: Ack) => void;
  'photo:pending': (ack: Ack<PendingPhoto[]>) => void;
  'photo:moderate': (data: { id: string; ok: boolean }, ack?: Ack) => void;
  'photo:remove': (data: { id: string }, ack?: Ack) => void;
  'photo:mine': (ack: Ack<MyPhoto[]>) => void;
}

export interface ServerToClientEvents {
  'room:state': (room: RoomSnapshot) => void;
  'room:notice': (notice: Notice) => void;
  'room:closed': (data: { reason: string }) => void;
  'session:ended': (data: { reason: string }) => void;
  'game:state': (state: GameStatePayload) => void;
  'game:event': (event: GameEventPayload) => void;
  'room:emote': (event: EmoteEvent) => void;
}
