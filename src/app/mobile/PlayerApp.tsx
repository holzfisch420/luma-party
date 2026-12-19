import { PenaltyReveal } from '../../components/penalty/Penalty';
import { CupCard, CupPhoneOverlay } from '../../components/cup/PartyCup';
import { LogOut, MonitorX } from 'lucide-react';
import { lazy, Suspense, useEffect, useState } from 'react';

// Emote-Menü erst laden, wenn jemand zuschaut
const EmotePanel = lazy(() => import('../../components/emotes/EmotePanel').then((m) => ({ default: m.EmotePanel })));
import { useSearchParams } from 'react-router-dom';
import { GameResults } from '../../components/game/GameResults';
import { QuitButton } from '../../components/game/QuitButton';
import { MobileJoinScreen } from '../../components/mobile-controller/MobileJoinScreen';
import { MobileLobby } from '../../components/mobile-controller/MobileLobby';
import { Button } from '../../components/ui/Button';
import { LoadingScreen, ReconnectBanner, Spinner } from '../../components/ui/Feedback';
import { useToast } from '../../components/ui/Toast';
import { getGameMeta } from '../../games/game-catalog';
import { getClientGame } from '../../games/game-registry';
import { sendGameAction, useNoticeToasts } from '../session/hooks';
import { usePlayerConnection } from '../session/player-connection';
import { useSession } from '../session/session-store';
import { emitWithAck, getSocket } from '../session/socket';
import type { PublicPlayer, RoomSnapshot } from '../../shared/types/room';

/** Smartphone-Controller. */
export function PlayerApp() {
  const [params] = useSearchParams();
  const { state, session, join, leave, forget, resumeError } = usePlayerConnection();
  const room = useSession((s) => s.room);
  const status = useSession((s) => s.status);
  const ended = useSession((s) => s.ended);
  const toast = useToast();
  useNoticeToasts();

  // Handy-Ansicht des gewählten Spiels schon vorab laden
  const selected = room?.selectedGameId;
  useEffect(() => {
    (getClientGame(selected)?.PlayerView as { preload?: () => unknown } | undefined)?.preload?.();
  }, [selected]);

  if (ended && !room) {
    return (
      <div className="home-bg flex min-h-dvh flex-col items-center justify-center gap-6 p-8 text-center">
        <MonitorX className="size-12 text-home-muted" />
        <div>
          <h1 className="text-2xl font-black">Sitzung beendet</h1>
          <p className="mt-2 font-bold text-home-muted">{ended}</p>
        </div>
        <Button variant="primary" size="lg" onClick={forget}>Neu beitreten</Button>
      </div>
    );
  }

  if (state === 'checking') return <LoadingScreen label="Verbinde mit deinem Raum …" />;
  if (state === 'needs-join' || !session) {
    return <MobileJoinScreen initialCode={params.get('code') ?? ''} onJoin={join} notice={resumeError} />;
  }
  const me = room?.players.find((p) => p.id === session.playerId);
  if (!room || !me) return <LoadingScreen label="Synchronisiere …" />;

  const canControl = room.controllerId === me.id && !room.hostHasControl;

  return (
    <>
      <ReconnectBanner status={status} />
      {room.phase === 'lobby' && <MobileLobby room={room} me={me} status={status} onLeave={leave} />}
      {room.phase === 'playing' && <PlayerGame room={room} me={me} canControl={canControl} />}
      {room.phase === 'results' && room.results && <PlayerResults room={room} meId={me.id} meName={me.name} canControl={canControl} onLeave={leave} onError={(m) => toast(m, 'error')} />}
      {room.phase !== 'playing' && <CupPhoneOverlay room={room} meName={me.name} canControl={canControl} />}
    </>
  );
}

function PlayerGame({ room, me, canControl }: { room: RoomSnapshot; me: PublicPlayer; canControl: boolean }) {
  const game = useSession((s) => s.game);
  const module = getClientGame(room.activeGameId);
  // Bildschirmeffekt: einmal pro Spiel (diese Komponente lebt genau ein Spiel lang)
  const [effectUsed, setEffectUsed] = useState(false);
  if (!module) return <div className="p-8 text-center font-bold text-home-muted">Dieses Spiel wird auf dem Smartphone nicht unterstützt.</div>;
  if (!game || game.gameId !== module.meta.id) {
    return (
      <div className="home-bg grid min-h-dvh place-items-center">
        <Spinner className="size-8" />
      </div>
    );
  }
  const View = module.PlayerView;
  let spectating = false;
  try {
    spectating = !!module.spectating?.(game as never, me.id);
  } catch {
    spectating = false;
  }
  return (
    <div className="min-h-dvh">
      {spectating && (
        <Suspense fallback={null}>
          <EmotePanel me={me} effectUsed={effectUsed} onEffectUsed={() => setEffectUsed(true)} />
        </Suspense>
      )}
      <Suspense fallback={<LoadingScreen label="Spiel wird geladen …" />}>
        <View room={room} me={me} state={game as never} sendAction={sendGameAction} />
      </Suspense>
      {/* nur der Spielleiter darf das laufende Spiel beenden */}
      {canControl && (
        <div className="pointer-events-none fixed inset-x-0 top-0 z-[60] flex justify-center safe-pt">
          <QuitButton size="sm" compact className="pointer-events-auto" onQuit={() => getSocket().emit('room:backToLauncher')} />
        </div>
      )}
    </div>
  );
}

function PlayerResults({ room, meId, meName, canControl, onLeave, onError }: { room: RoomSnapshot; meId: string; meName: string; canControl: boolean; onLeave: () => void; onError: (m: string) => void }) {
  const results = room.results!;
  const ResultsView = getClientGame(results.gameId)?.ResultsView;
  const restart = () => emitWithAck('room:restartGame').catch((e: Error) => onError(e.message));
  const back = () => getSocket().emit('room:backToLauncher');
  if (ResultsView) {
    return (
      <>
        <ResultsView room={room} results={results} device="player" meId={meId} canControl={canControl} onRestart={restart} onBack={back} />
        <PenaltyReveal room={room} results={results} device="player" meId={meId} />
      </>
    );
  }
  return (
    <div className="relative min-h-dvh safe-pt">
      <PenaltyReveal room={room} results={results} device="player" meId={meId} />
      <GameResults compact meId={meId} results={results} gameName={getGameMeta(results.gameId)?.name ?? 'Spiel'} canControl={canControl} onRestart={restart} onBack={back} />
      {room.cup.games > 0 && (
        <div className="relative z-10 -mt-4 px-5 pb-8">
          <div className="mx-auto max-w-md">
            <CupCard room={room} meName={meName} canControl={canControl} tone="dark" />
          </div>
        </div>
      )}
      <Button variant="ghost" size="sm" className="absolute right-3 top-3 z-10 bg-white/80" icon={<LogOut className="size-4" />} onClick={onLeave}>
        Verlassen
      </Button>
    </div>
  );
}
