import { ListMusic, PanelLeft, PanelLeftClose, Settings } from 'lucide-react';
import { useSyncExternalStore } from 'react';
import { PrefetchLink, PrefetchNavLink } from '@/components/PrefetchLink';
import { LogoMark } from '@/components/icons/LogoMark';
import {
  AlbumsIcon,
  AllPlaylistsIcon,
  ArtistsIcon,
  HomeIcon,
  MadeForYouIcon,
  NewIcon,
  RecentlyAddedIcon,
  SearchIcon,
  SongsIcon,
  type NavIconProps,
} from '@/components/icons/NavIcons';
import { hrefFor } from '@/components/music/links';
import { LIBRARY_SECTIONS, type LibrarySection } from '@/data/music/library';
import { useLibraryPlaylists, useSignedIn } from '@/data/music/queries';
import { useSpotifyPlaylists } from '@/data/spotify/queries';
import { useSpotifySignedIn } from '@/extension/useSpotifyAuth';
import { commandShortcut, isApplePlatform } from '@/lib/platform';
import { useUi } from '@/state/ui';
import { AccountButton } from './AccountButton';

interface NavItem {
  to: string;
  label: string;
  Icon: (props: NavIconProps) => React.ReactNode;
}

const PRIMARY: NavItem[] = [
  { to: '/search', label: 'Search', Icon: SearchIcon },
  { to: '/home', label: 'Home', Icon: HomeIcon },
  { to: '/new', label: 'New', Icon: NewIcon },
];

const LIBRARY_ICONS: Record<Exclude<LibrarySection, 'playlists'>, NavItem['Icon']> = {
  recent: RecentlyAddedIcon,
  artists: ArtistsIcon,
  albums: AlbumsIcon,
  songs: SongsIcon,
  'made-for-you': MadeForYouIcon,
};

const LIBRARY: NavItem[] = (Object.keys(LIBRARY_ICONS) as (keyof typeof LIBRARY_ICONS)[]).map((section) => ({
  to: `/library/${section}`,
  label: LIBRARY_SECTIONS[section].title,
  Icon: LIBRARY_ICONS[section],
}));

// Rail rules are `sm:` so the phone drawer stays labeled even when the desktop preference is collapsed.
const item =
  'group flex h-9 items-center gap-2 mb-0.5 p-1 rounded-nav type-body-reduced text-primary hover:bg-quinary aria-[current=page]:bg-nav-selected ' +
  'sm:group-data-collapsed/nav:justify-center sm:group-data-collapsed/nav:gap-0 sm:group-data-collapsed/nav:px-0';
// Apple's glyphs, drawn at 24px (their 24-unit box), which the user preferred to Apple's own 28px.
const icon = 'inline-grid size-6 flex-none place-items-center text-primary group-aria-[current=page]:text-key';
const navLabel = 'min-w-0 truncate sm:group-data-collapsed/nav:sr-only';
// "Library", "Playlists" (report §1: 12px/15px 600, secondary, padding 4px 8px).
const sectionHeader = 'mt-4 px-2 py-1 type-callout-emphasized text-secondary sm:group-data-collapsed/nav:hidden';
const list = 'flex flex-col';

function NavList({ items, onNavigate, rail }: { items: NavItem[]; onNavigate: () => void; rail: boolean }) {
  return (
    <ul className={list}>
      {items.map(({ to, label, Icon }) => (
        <li key={to}>
          <PrefetchNavLink to={to} className={item} title={rail ? label : undefined} onClick={onNavigate}>
            <Icon size={24} className={icon} />
            <span className={navLabel}>{label}</span>
          </PrefetchNavLink>
        </li>
      ))}
    </ul>
  );
}

/** Library and Playlists (report §1), once YouTube requests are made as the user. */
function LibraryNav({ onNavigate, rail }: { onNavigate: () => void; rail: boolean }) {
  const playlists = useLibraryPlaylists();
  return (
    <>
      <h2 className={sectionHeader}>Library</h2>
      <NavList items={LIBRARY} onNavigate={onNavigate} rail={rail} />
      <h2 className={sectionHeader}>Playlists</h2>
      <ul className={list}>
        <li>
          <PrefetchNavLink
            to="/library/playlists"
            className={item}
            title={rail ? LIBRARY_SECTIONS.playlists.title : undefined}
            onClick={onNavigate}
          >
            <AllPlaylistsIcon size={24} className={icon} />
            <span className={navLabel}>{LIBRARY_SECTIONS.playlists.title}</span>
          </PrefetchNavLink>
        </li>
        {playlists.data?.map((playlist) => (
          <li key={playlist.id} className="sm:group-data-collapsed/nav:hidden">
            <PrefetchNavLink to={hrefFor(playlist) ?? '/library/playlists'} className={item} onClick={onNavigate}>
              <span className={icon}>
                <ListMusic size={17} strokeWidth={1.8} />
              </span>
              <span className={navLabel}>{playlist.title}</span>
            </PrefetchNavLink>
          </li>
        ))}
      </ul>
    </>
  );
}

/** Spotify's playlists, once the extension can read them as the user (prompt §7.1). */
function SpotifyNav({ onNavigate, rail }: { onNavigate: () => void; rail: boolean }) {
  const playlists = useSpotifyPlaylists();
  return (
    <>
      <h2 className={sectionHeader}>Spotify</h2>
      <ul className={list}>
        <li>
          <PrefetchNavLink
            to="/spotify"
            end
            className={item}
            title={rail ? 'All Spotify Playlists' : undefined}
            onClick={onNavigate}
          >
            <AllPlaylistsIcon size={24} className={icon} />
            <span className={navLabel}>All Spotify Playlists</span>
          </PrefetchNavLink>
        </li>
        {playlists.data?.map((playlist) => (
          <li key={playlist.id} className="sm:group-data-collapsed/nav:hidden">
            <PrefetchNavLink to={`/spotify/playlist/${encodeURIComponent(playlist.id)}`} className={item} onClick={onNavigate}>
              <span className={icon}>
                <ListMusic size={17} strokeWidth={1.8} />
              </span>
              <span className={navLabel}>{playlist.name}</span>
            </PrefetchNavLink>
          </li>
        ))}
      </ul>
    </>
  );
}

const desktopQuery = '(min-width: 484px)';

function useDesktopNav() {
  return useSyncExternalStore(
    (onChange) => {
      const query = window.matchMedia(desktopQuery);
      query.addEventListener('change', onChange);
      return () => query.removeEventListener('change', onChange);
    },
    () => window.matchMedia(desktopQuery).matches,
    () => true,
  );
}

/** The left glass sidebar (report §1). */
export function Sidebar() {
  const drawerOpen = useUi((s) => s.drawerOpen);
  const setDrawerOpen = useUi((s) => s.setDrawerOpen);
  const collapsed = useUi((s) => s.sidebarCollapsed);
  const toggleCollapsed = useUi((s) => s.toggleSidebarCollapsed);
  const desktop = useDesktopNav();
  const rail = collapsed && desktop;
  const signedIn = useSignedIn();
  const spotifySignedIn = useSpotifySignedIn();
  const close = () => setDrawerOpen(false);
  const toggleLabel = `${collapsed ? 'Expand sidebar' : 'Collapse sidebar'} (${commandShortcut('\\')})`;

  return (
    <>
      {/* Below 484px the sidebar is a drawer opened from the top bar's menu button. */}
      <nav
        className={
          'group/nav absolute inset-y-0 left-0 z-(--z-web-chrome) flex w-(--web-navigation-width) flex-col glass-material ' +
          'transition-[width] duration-(--duration-panel) ease-panel ' +
          'max-sm:w-[min(300px,82vw)] max-sm:-translate-x-full max-sm:shadow-glass max-sm:transition-transform max-sm:duration-(--duration-panel) max-sm:ease-panel max-sm:data-[open=true]:translate-none'
        }
        data-open={drawerOpen}
        data-collapsed={collapsed || undefined}
        aria-label="Main"
      >
        <div className="mt-2 ml-2 flex h-18 items-center px-5 sm:group-data-collapsed/nav:ml-0 sm:group-data-collapsed/nav:justify-center sm:group-data-collapsed/nav:px-2">
          <PrefetchLink
            to="/home"
            className="inline-flex items-center gap-2 rounded-[6px]"
            aria-label="Clio, Home"
            title={rail ? 'Clio' : undefined}
            onClick={close}
          >
            {/* White on dark, as Apple's own wordmark; it follows the label colour so it stays visible in light. */}
            <LogoMark size={22} className="text-primary" />
            <span className="type-[700_19px/24px] tracking-[-0.01em] sm:group-data-collapsed/nav:sr-only">Clio</span>
          </PrefetchLink>
        </div>
        <div className="min-h-0 flex-1 overflow-y-auto pr-3 pl-5 [scrollbar-width:none] sm:group-data-collapsed/nav:px-2">
          <NavList items={PRIMARY} onNavigate={close} rail={rail} />
          {signedIn && <LibraryNav onNavigate={close} rail={rail} />}
          {spotifySignedIn && <SpotifyNav onNavigate={close} rail={rail} />}
        </div>
        <div className="flex items-center gap-1 pt-3 pr-3 pb-5 pl-4 sm:group-data-collapsed/nav:flex-col sm:group-data-collapsed/nav:gap-2 sm:group-data-collapsed/nav:px-2">
          <div className="min-w-0 flex-1 sm:group-data-collapsed/nav:flex-none">
            <AccountButton rail={rail} />
          </div>
          <div className="flex items-center gap-1 sm:group-data-collapsed/nav:flex-col">
            <PrefetchNavLink
              to="/settings"
              className="grid size-7 flex-none place-items-center rounded-nav text-secondary hover:bg-quinary hover:text-primary aria-[current=page]:bg-quinary aria-[current=page]:text-primary"
              aria-label="Settings"
              title="Settings"
              onClick={close}
            >
              <Settings size={17} strokeWidth={1.9} />
            </PrefetchNavLink>
            <button
              type="button"
              className="grid size-7 flex-none place-items-center rounded-nav text-secondary hover:bg-quinary hover:text-primary max-sm:hidden"
              aria-label={toggleLabel}
              title={toggleLabel}
              aria-keyshortcuts={isApplePlatform() ? 'Meta+\\' : 'Control+\\'}
              aria-pressed={collapsed}
              onClick={toggleCollapsed}
            >
              {collapsed ? <PanelLeft size={17} strokeWidth={1.9} /> : <PanelLeftClose size={17} strokeWidth={1.9} />}
            </button>
          </div>
        </div>
      </nav>
      {drawerOpen && <div className="absolute inset-0 z-[calc(var(--z-web-chrome)-1)] hidden bg-scrim max-sm:block" onClick={close} aria-hidden="true" />}
    </>
  );
}
