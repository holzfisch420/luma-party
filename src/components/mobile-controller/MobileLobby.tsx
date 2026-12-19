import { BookOpen, Gamepad2, Joystick, LogOut, MonitorOff, Play, Tv, UserRound } from 'lucide-react';
import { WaitingArcade } from './arcade/WaitingArcade';
import { getAuthToken } from '../../app/account/account-store';
import { AccountPanel } from '../avatar/AccountPanel';
import { AvatarEditor } from '../avatar/AvatarEditor';
import { getGuestAvatar, saveGuestAvatar } from '../../app/account/guest-avatar';
import { useEffect, useState } from 'react';
import type { ConnectionStatus } from '../../app/session/session-store';
import { getSocket } from '../../app/session/socket';
import { listLauncherGames } from '../../games/game-registry';
import type { PublicPlayer, RoomSnapshot } from '../../shared/types/room';
import { HomeGrid } from '../launcher/HomeGrid';
import { HomeTile } from '../launcher/HomeTile';
import { LookAtTv } from '../game-menu/LookAtTv';
import { PhotoShare } from '../photos/PhotoShare';
import { PhotoModeration } from '../photos/PhotoModeration';
import { PHOTO_GAME_IDS } from '../../shared/photos';
import { PhoneRemote } from '../game-menu/PhoneRemote';
import { PenaltyEditor } from '../penalty/Penalty';
import { CupCard } from '../cup/PartyCup';
import { TileArt } from '../launcher/TileArt';
import { PlayerAvatar } from '../lobby/PlayerAvatar';
import { PlayerList } from '../lobby/PlayerList';
import { Button } from '../ui/Button';
import { ConnectionStatusBadge } from '../ui/Feedback';
import { Modal } from '../ui/Modal';
import { WordManager } from '../word-manager/WordManager';

const GAMES = listLauncherGames();

/** Lobby auf dem Handy – wie ein zweiter Bildschirm des Home-Menüs. */
export function MobileLobby({ room, me, status, onLeave }: { room: RoomSnapshot; me: PublicPlayer; status: ConnectionStatus; onLeave: () => void }) {
  const [wordsOpen, setWordsOpen] = useState(false);
  const [accountOpen, setAccountOpen] = useState(false);
  /** Gast: eigenen Avatar bauen (ohne Konto) */
  const [avatarOpen, setAvatarOpen] = useState(false);
  const editAvatar = () => (me.hasAccount ? setAccountOpen(true) : setAvatarOpen(true));
  const canSelect = room.controllerId === me.id && !room.hostHasControl;
  const controller = room.players.find((p) => p.id === room.controllerId);
  // beim Öffnen eines Spielmenüs nach oben, damit der Hinweis sichtbar ist
  const menuOpen = !!room.menu;
  useEffect(() => {
    if (menuOpen) window.scrollTo({ top: 0, behavior: 'smooth' });
  }, [menuOpen]);
  const photoGame = !!room.menu && (PHOTO_GAME_IDS as readonly string[]).includes(room.menu.gameId);
  const selected = GAMES.find((g) => g.id === room.selectedGameId) ?? GAMES[0]!;

  return (
    <div className="home-bg min-h-dvh px-5 pb-10 safe-pt">
      <header className="flex items-center justify-between py-3">
        <div className="home-tile rounded-full px-4 py-1.5 text-sm font-black tracking-[0.2em] text-cyan-dark">{room.code}</div>
        <div className="flex items-center gap-2">
          <ConnectionStatusBadge status={status} compact />
          <button onClick={onLeave} className="home-tile flex items-center gap-1.5 rounded-full px-3 py-1.5 text-sm font-extrabold text-home-muted" aria-label="Raum verlassen">
            <LogOut className="size-4" /> Verlassen
          </button>
        </div>
      </header>

      {/* Spielmenü offen: alle anderen schauen zum Fernseher – ganz oben */}
      {room.menu && !canSelect && (
        <div className="mt-2">
          <LookAtTv room={room} />
        </div>
      )}

      {/* Willkommensbildschirm am TV: wer wählt, startet ins Menü */}
      {room.welcome && !room.menu && (
        <div className="mt-2 rounded-[28px] bg-[#17607f] p-5 text-white shadow-[0_18px_40px_-18px_rgba(15,61,82,0.8)]">
          <div className="flex items-center gap-2 text-xs font-black uppercase tracking-[0.16em] text-white/70">
            <Tv className="size-4" /> Du bist auf dem Fernseher
          </div>
          <div className="mt-1 text-2xl font-black leading-tight">Wer spielt mit?</div>
          <p className="mt-1 text-sm font-bold text-white/80">
            {canSelect ? 'Warte, bis alle beigetreten sind – dann geht’s ins Menü.' : `Noch kurz warten – ${room.hostHasControl || !controller ? 'am Fernseher' : controller.name} startet, wenn alle da sind.`}
          </p>
          {canSelect && (
            <button onClick={() => getSocket().emit('room:setWelcome', { open: false })} className="mt-4 flex w-full items-center justify-center gap-2 rounded-2xl bg-white py-3.5 text-lg font-black text-[#17607f] shadow active:scale-[0.98]">
              <Play className="size-5 fill-current" /> Alle da – los geht’s
            </button>
          )}
        </div>
      )}

      <div className="mt-3 flex items-center gap-4">
        <button onClick={editAvatar} aria-label="Avatar bearbeiten" className="relative">
          <PlayerAvatar name={me.name} color={me.avatarColor} avatar={me.avatar} size="xl" />
          <span className="absolute -bottom-1 -right-1 grid size-8 place-items-center rounded-full border-2 border-white bg-cyan text-white shadow">
            <UserRound className="size-4" />
          </span>
        </button>
        <div className="min-w-0">
          <div className="text-sm font-extrabold text-home-muted">Du bist dabei!</div>
          <div className="truncate text-3xl font-black tracking-tight">{me.name}</div>
          <button onClick={editAvatar} className="mt-1 text-sm font-extrabold text-cyan-dark">
            {me.avatar ? 'Avatar bearbeiten' : 'Eigenen Avatar bauen'}
          </button>
        </div>
      </div>

      {!room.hostConnected && (
        <div className="mt-5 flex items-center gap-3 rounded-2xl border border-amber-200 bg-amber-50 px-4 py-3 text-sm font-bold text-amber-700">
          <MonitorOff className="size-5 shrink-0" /> Der Fernseher ist gerade nicht verbunden.
        </div>
      )}

      {/* Party-Pokal: Gesamtwertung des Abends */}
      {room.cup.games > 0 && !room.menu && (
        <div className="mt-4">
          <CupCard room={room} meName={me.name} canControl={canSelect} />
        </div>
      )}

      {/* Spielleitung: Fernbedienung fürs Spielmenü */}
      {room.menu && canSelect && <PhoneRemote room={room} />}

      {/* Spielleitung: neue Fotos freigeben */}
      {room.controllerId === me.id && room.photoPending > 0 && (
        <div className="mt-4">
          <PhotoModeration room={room} />
        </div>
      )}

      {/* Foto-Spiel im Menü: Fotos teilen gleich hier oben */}
      {photoGame && (
        <div className="mt-4">
          <PhotoShare room={room} highlight />
        </div>
      )}

      <section className="mt-8">
        {room.menu ? null : canSelect ? (
          <>
            <div className="mb-10 flex items-center gap-2 text-xs font-black uppercase tracking-[0.14em] text-amber-600">
              <Gamepad2 className="size-4" /> Du wählst das Spiel – tippen, dann nochmal tippen
            </div>
            <HomeGrid
              items={GAMES.map((g) => ({ id: g.id, label: g.name, art: <TileArt meta={g} focused={g.id === selected.id} />, actionLabel: g.status === 'coming-soon' ? 'Bald' : 'Start' }))}
              focusedId={selected.id}
              onFocus={(id) => getSocket().emit('room:selectGame', { gameId: id })}
              onActivate={(id) => getSocket().emit('room:openMenu', { gameId: id })}
              columns={3}
              rows={2}
              keyboard={false}
              showArrows={false}
            />
          </>
        ) : (
          <div className="home-panel flex items-center gap-4 rounded-[28px] p-4">
            <div className="w-28 shrink-0">
              <HomeTile label={selected.name} art={<TileArt meta={selected} focused />} focused={false} showBubble={false} />
            </div>
            <div className="min-w-0">
              <div className="text-xl font-black">{selected.name}</div>
              <div className="mt-1 flex items-start gap-2 text-sm font-bold text-home-muted">
                <Tv className="mt-0.5 size-4 shrink-0" />
                {room.hostHasControl || !controller ? 'Das Spiel wird am Fernseher gewählt.' : `${controller.name} wählt das Spiel aus …`}
              </div>
            </div>
          </div>
        )}
      </section>

      <section className="mt-8">
        <PenaltyEditor room={room} canEdit={room.controllerId === me.id} />
      </section>

      {!photoGame && (
        <section className="mt-8">
          <PhotoShare room={room} />
        </section>
      )}

      <section className="mt-8">
        <div className="mb-3 flex items-center gap-2 text-xs font-black uppercase tracking-[0.14em] text-home-muted">
          <Joystick className="size-4" /> Zeitvertreib bis es losgeht
        </div>
        <WaitingArcade
          backLabel={canSelect ? 'Auswahl' : 'Zurück'}
          status={canSelect ? 'Du wählst das Spiel – tippe auf „Auswahl“, wenn alle bereit sind.' : room.hostHasControl || !controller ? 'Das Spiel wird am Fernseher gewählt – du landest automatisch im Spiel.' : `${controller.name} wählt das Spiel – du landest automatisch im Spiel.`}
        />
      </section>

      <section className="mt-8">
        <div className="mb-3 text-xs font-black uppercase tracking-[0.14em] text-home-muted">{room.players.length} im Raum</div>
        <PlayerList players={room.players} controllerId={room.controllerId} hostHasControl={room.hostHasControl} meId={me.id} />
      </section>

      <Button variant="secondary" className="mt-8 w-full" icon={<BookOpen className="size-4" />} onClick={() => setWordsOpen(true)}>
        Eigene Wörter verwalten
      </Button>
      <Modal open={accountOpen} onClose={() => setAccountOpen(false)} title="Mein Konto & Avatar" subtitle="Dein Avatar erscheint in der Lobby, im Spiel und auf dem Fernseher.">
        <AccountPanel
          onChanged={(kind) => {
            const token = getAuthToken();
            if (kind !== 'signed-out' && token) {
              getSocket().emit('player:refreshProfile', { authToken: token });
              // nach dem Registrieren bleibt der Editor offen, damit der Avatar gebaut werden kann
              if (kind !== 'registered') setAccountOpen(false);
            }
          }}
        />
      </Modal>
      <Modal open={avatarOpen} onClose={() => setAvatarOpen(false)} title="Dein Avatar" subtitle="Er erscheint statt Initialen in der Lobby, im Spiel und auf dem Fernseher.">
        <AvatarEditor
          initial={me.avatar ?? getGuestAvatar()}
          saveLabel="Übernehmen"
          onCancel={() => setAvatarOpen(false)}
          onSave={(avatar) => {
            saveGuestAvatar(avatar);
            getSocket().emit('player:setAvatar', { avatar });
            setAvatarOpen(false);
          }}
        />
        <button
          onClick={() => {
            setAvatarOpen(false);
            setAccountOpen(true);
          }}
          className="mt-4 w-full text-center text-sm font-extrabold text-home-muted underline"
        >
          Konto erstellen – Avatar auf allen Geräten behalten
        </button>
      </Modal>
      <Modal open={wordsOpen} onClose={() => setWordsOpen(false)} title="Eigene Wörter" subtitle="Für den Modus „Eigene Wörter“ oder „Mix“.">
        <WordManager />
      </Modal>


    </div>
  );
}
