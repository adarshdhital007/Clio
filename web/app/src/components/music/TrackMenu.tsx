import { ChevronLeft, ChevronRight, Gauge, ListEnd, ListPlus, ListStart, MoreHorizontal, Moon, Star } from 'lucide-react';
import { useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import { Menu, MenuHeader, MenuItem, MenuSeparator, type MenuPlacement } from '@/components/Menu';
import {
  useAddToPlaylist,
  useLikeStatus,
  usePlaylistOptions,
  useSetLiked,
  useSignedIn,
} from '@/data/music/queries';
import type { Track } from '@/data/music/types';
import {
  PLAYBACK_SPEED_OPTIONS,
  playbackSpeedLabel,
  usePlaybackSpeed,
} from '@/playback/playbackSpeed';
import {
  formatSleepRemaining,
  SLEEP_TIMER_OPTIONS,
  useSleepTimer,
} from '@/playback/sleepTimer';
import { usePlayer } from '@/state/player';

function PlaylistChoices({ videoId, onDone, onBack }: { videoId: string; onDone: () => void; onBack: () => void }) {
  const options = usePlaylistOptions(videoId, true);
  const add = useAddToPlaylist();
  return (
    <>
      <MenuItem icon={<ChevronLeft size={14} />} onSelect={onBack}>
        Back
      </MenuItem>
      <MenuSeparator />
      <MenuHeader>Add to Playlist</MenuHeader>
      {options.isPending && (
        <MenuItem disabled onSelect={() => {}}>
          Loading…
        </MenuItem>
      )}
      {options.isError && (
        <MenuItem disabled onSelect={() => {}}>
          Couldn’t load your playlists
        </MenuItem>
      )}
      {options.data?.length === 0 && (
        <MenuItem disabled onSelect={() => {}}>
          No playlists yet
        </MenuItem>
      )}
      {options.data?.map((option) => (
        <MenuItem
          key={option.playlistId}
          onSelect={() => {
            add.mutate({ playlistId: option.playlistId, videoId });
            onDone();
          }}
        >
          {option.title}
        </MenuItem>
      ))}
    </>
  );
}

/**
 * Favorite and Add to Playlist for a queued row. The playlist picker replaces
 * the whole menu, including whatever queue actions sit in `children`.
 */
export function TrackAccountActions({
  track,
  onClose,
  children,
}: {
  track: Track;
  onClose: () => void;
  children?: ReactNode;
}) {
  const [playlists, setPlaylists] = useState(false);
  const signedIn = useSignedIn();
  if (playlists) {
    return <PlaylistChoices videoId={track.videoId} onDone={onClose} onBack={() => setPlaylists(false)} />;
  }
  return (
    <>
      {children}
      {signedIn && <AccountItems track={track} onClose={onClose} onPlaylists={() => setPlaylists(true)} />}
    </>
  );
}

/** Favorite and Add to Playlist: the account's actions, signed in only. */
function AccountItems({ track, onClose, onPlaylists }: { track: Track; onClose: () => void; onPlaylists: () => void }) {
  const status = useLikeStatus(track.videoId);
  const setLiked = useSetLiked();
  const liked = status.data === 'LIKE';
  return (
    <>
      <MenuSeparator />
      <MenuItem
        icon={<Star size={15} fill={liked ? 'currentColor' : 'none'} />}
        disabled={status.isPending}
        onSelect={() => {
          setLiked.mutate({ videoId: track.videoId, liked: !liked });
          onClose();
        }}
      >
        {liked ? 'Unfavorite' : 'Favorite'}
      </MenuItem>
      <MenuItem icon={<ListPlus size={15} />} trailing={<ChevronRight size={14} />} onSelect={onPlaylists}>
        Add to Playlist
      </MenuItem>
    </>
  );
}

function SleepTimerChoices({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const choice = useSleepTimer((s) => s.choice);
  const setChoice = useSleepTimer((s) => s.setChoice);
  return (
    <>
      <MenuItem icon={<ChevronLeft size={14} />} onSelect={onBack}>
        Back
      </MenuItem>
      <MenuSeparator />
      <MenuHeader>Sleep Timer</MenuHeader>
      {SLEEP_TIMER_OPTIONS.map((option) => (
        <MenuItem
          key={option.value}
          checked={choice === option.value}
          onSelect={() => {
            setChoice(option.value);
            onDone();
          }}
        >
          {option.label}
        </MenuItem>
      ))}
    </>
  );
}

function SleepTimerItem({ onOpen }: { onOpen: () => void }) {
  const choice = useSleepTimer((s) => s.choice);
  const endsAt = useSleepTimer((s) => s.endsAt);
  const endOfTrack = useSleepTimer((s) => s.endOfTrack);
  const [detail, setDetail] = useState<string | null>(null);

  useEffect(() => {
    if (endOfTrack) {
      setDetail('End of track');
      return;
    }
    if (endsAt === null) {
      setDetail(null);
      return;
    }
    const tick = () => setDetail(formatSleepRemaining(endsAt));
    tick();
    const id = window.setInterval(tick, 1000);
    return () => window.clearInterval(id);
  }, [choice, endsAt, endOfTrack]);

  return (
    <MenuItem
      icon={<Moon size={15} />}
      trailing={
        <span className="inline-flex items-center gap-1">
          {detail}
          <ChevronRight size={14} />
        </span>
      }
      onSelect={onOpen}
    >
      Sleep Timer
    </MenuItem>
  );
}

function PlaybackSpeedChoices({ onDone, onBack }: { onDone: () => void; onBack: () => void }) {
  const speed = usePlaybackSpeed((s) => s.speed);
  const setSpeed = usePlaybackSpeed((s) => s.setSpeed);
  return (
    <>
      <MenuItem icon={<ChevronLeft size={14} />} onSelect={onBack}>
        Back
      </MenuItem>
      <MenuSeparator />
      <MenuHeader>Playback Speed</MenuHeader>
      {PLAYBACK_SPEED_OPTIONS.map((option) => (
        <MenuItem
          key={option.value}
          checked={speed === option.value}
          onSelect={() => {
            setSpeed(option.value);
            onDone();
          }}
        >
          {option.label}
        </MenuItem>
      ))}
    </>
  );
}

function PlaybackSpeedItem({ onOpen }: { onOpen: () => void }) {
  const speed = usePlaybackSpeed((s) => s.speed);
  const detail = speed === 1 ? null : playbackSpeedLabel(speed);
  return (
    <MenuItem
      icon={<Gauge size={15} />}
      trailing={
        <span className="inline-flex items-center gap-1">
          {detail}
          <ChevronRight size={14} />
        </span>
      }
      onSelect={onOpen}
    >
      Playback Speed
    </MenuItem>
  );
}

function TrackMenuItems({
  track,
  onClose,
  sleepTimer,
}: {
  track: Track;
  onClose: () => void;
  sleepTimer?: boolean;
}) {
  const [view, setView] = useState<'main' | 'playlists' | 'sleep' | 'speed'>('main');
  const signedIn = useSignedIn();
  if (view === 'playlists') {
    return <PlaylistChoices videoId={track.videoId} onDone={onClose} onBack={() => setView('main')} />;
  }
  if (view === 'sleep') {
    return <SleepTimerChoices onDone={onClose} onBack={() => setView('main')} />;
  }
  if (view === 'speed') {
    return <PlaybackSpeedChoices onDone={onClose} onBack={() => setView('main')} />;
  }
  const { playNext, addToQueue } = usePlayer.getState();
  return (
    <>
      <MenuItem icon={<ListStart size={15} />} onSelect={() => (onClose(), playNext([track]))}>
        Play Next
      </MenuItem>
      <MenuItem icon={<ListEnd size={15} />} onSelect={() => (onClose(), addToQueue([track]))}>
        Add to Queue
      </MenuItem>
      <MenuSeparator />
      <PlaybackSpeedItem onOpen={() => setView('speed')} />
      {sleepTimer && <SleepTimerItem onOpen={() => setView('sleep')} />}
      {signedIn && <AccountItems track={track} onClose={onClose} onPlaylists={() => setView('playlists')} />}
    </>
  );
}

/**
 * The ⋯ button at the end of a track row (report §14): Play Next and Add to
 * Queue for everyone; Favorite and Add to Playlist signed in.
 */
export function TrackMenu({
  track,
  className,
  placement,
  onOpenChange,
  sleepTimer,
}: {
  track: Track;
  className?: string;
  /** Where the menu opens from the button; the player's sit at the bottom of the window. */
  placement?: MenuPlacement;
  /** Told when the menu opens and closes; most mounts don't need to know. */
  onOpenChange?: (open: boolean) => void;
  /** Now-playing menus only: Sleep Timer submenu. */
  sleepTimer?: boolean;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  const [open, setOpen] = useState<{ anchor: HTMLElement; point?: { x: number; y: number } } | null>(null);
  const close = useCallback(() => setOpen(null), []);
  useEffect(() => {
    onOpenChange?.(open !== null);
  }, [open, onOpenChange]);
  // The row marks itself with data-track-context. Right-click there opens this menu.
  useEffect(() => {
    const root = buttonRef.current?.closest<HTMLElement>('[data-track-context]');
    if (!root) return;
    const onContext = (event: MouseEvent) => {
      event.preventDefault();
      event.stopPropagation();
      setOpen({ anchor: root, point: { x: event.clientX, y: event.clientY } });
    };
    root.addEventListener('contextmenu', onContext);
    return () => root.removeEventListener('contextmenu', onContext);
  }, []);
  return (
    <>
      <button
        ref={buttonRef}
        className={className}
        aria-label={`More options for ${track.title}`}
        aria-haspopup="menu"
        aria-expanded={open !== null}
        data-open={open !== null || undefined}
        onClick={(event) => {
          event.stopPropagation();
          const anchor = event.currentTarget;
          setOpen((current) =>
            current && !current.point && current.anchor === anchor ? null : { anchor },
          );
        }}
        onDoubleClick={(event) => event.stopPropagation()}
      >
        <MoreHorizontal size={18} strokeWidth={2} />
      </button>
      {open && (
        <Menu anchor={open.anchor} point={open.point} placement={placement} onClose={close} label={track.title}>
          <TrackMenuItems track={track} onClose={close} sleepTimer={sleepTimer} />
        </Menu>
      )}
    </>
  );
}
