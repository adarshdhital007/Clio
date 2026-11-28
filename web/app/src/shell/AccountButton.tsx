import { ArrowUpRight, ChevronsUpDown, Link2, LogIn, RefreshCw } from 'lucide-react';
import { useCallback, useState } from 'react';
import { Menu, MenuHeader, MenuItem, MenuSeparator } from '@/components/Menu';
import { useRefreshYtAuth, useSelectChannel, useSetConnected, useYtAuth } from '@/extension/useYtAuth';

const SIGN_IN_URL = 'https://accounts.google.com/ServiceLogin?service=youtube&continue=https://music.youtube.com/';

// The signed-out pill: Apple's red "Sign In" (report §1, .navigation__native-cta).
const pill =
  'self-start rounded-[16px] bg-key px-3.5 py-[5px] type-[600_13px/18px] text-white hover:brightness-[1.08] disabled:opacity-60 ' +
  'sm:group-data-collapsed/nav:grid sm:group-data-collapsed/nav:size-7 sm:group-data-collapsed/nav:place-items-center sm:group-data-collapsed/nav:rounded-nav sm:group-data-collapsed/nav:bg-transparent sm:group-data-collapsed/nav:p-0 sm:group-data-collapsed/nav:text-secondary sm:group-data-collapsed/nav:hover:bg-quinary sm:group-data-collapsed/nav:hover:brightness-100';
const railText = 'sm:group-data-collapsed/nav:sr-only';
const railGlyph = 'hidden size-4 sm:group-data-collapsed/nav:block';
const avatar = 'inline-grid flex-none place-items-center rounded-full bg-quinary object-cover type-[600_11px/1] text-secondary';

function Avatar({ src, name, size }: { src: string | null; name: string; size: number }) {
  return src ? (
    <img className={avatar} src={src} alt="" width={size} height={size} referrerPolicy="no-referrer" />
  ) : (
    <span className={avatar} style={{ width: size, height: size }} aria-hidden="true">
      {name.slice(0, 1).toUpperCase()}
    </span>
  );
}

/**
 * The sidebar's account control (report §1: avatar and name at the bottom,
 * opening the account menu; a red "Sign In" pill when signed out).
 *
 * There is no sign-in form (prompt §5.3): Clio uses the YouTube session
 * this browser already has, through the extension. "Sign In" opens Google's
 * own sign-in; the extension notices the new session and this updates itself.
 */
export function AccountButton({ rail = false }: { rail?: boolean }) {
  const status = useYtAuth();
  const select = useSelectChannel();
  const connect = useSetConnected();
  const refresh = useRefreshYtAuth();
  const [anchor, setAnchor] = useState<HTMLElement | null>(null);
  const close = useCallback(() => setAnchor(null), []);

  if (status.state !== 'ready') return null;
  const { auth } = status;

  if (!auth.browserSignedIn) {
    return (
      <a className={pill} href={SIGN_IN_URL} target="_blank" rel="noreferrer" title={rail ? 'Sign In' : undefined}>
        <LogIn className={railGlyph} />
        <span className={railText}>Sign In</span>
      </a>
    );
  }
  if (!auth.connected) {
    return (
      <button
        className={pill}
        onClick={() => connect.mutate(true)}
        disabled={connect.isPending}
        title={rail ? 'Connect YouTube Music' : undefined}
      >
        <Link2 className={railGlyph} />
        <span className={railText}>Connect YouTube Music</span>
      </button>
    );
  }
  if (!auth.active) {
    // Signed in to the browser, but the account couldn't be read (the reason is on the Extension page).
    const label = refresh.isPending ? 'Reading account…' : 'Retry YouTube Sign-In';
    return (
      <button
        className={pill}
        title={auth.problem ?? (rail ? label : undefined)}
        onClick={() => refresh.mutate()}
        disabled={refresh.isPending}
      >
        <RefreshCw className={refresh.isPending ? `${railGlyph} animate-spin` : railGlyph} />
        <span className={railText}>{label}</span>
      </button>
    );
  }
  const active = auth.active;

  return (
    <>
      <button
        // Signed in: a 24px avatar and the name, opening the account menu.
        className="flex w-full min-w-0 items-center gap-2 rounded-nav px-1 py-1.5 text-start type-body-reduced text-primary hover:bg-quinary aria-expanded:bg-quinary sm:group-data-collapsed/nav:size-7 sm:group-data-collapsed/nav:justify-center sm:group-data-collapsed/nav:px-0"
        aria-haspopup="menu"
        aria-expanded={anchor !== null}
        aria-label={active.name}
        title={rail ? active.name : undefined}
        onClick={(event) => setAnchor(anchor ? null : event.currentTarget)}
      >
        <Avatar src={active.avatarUrl} name={active.name} size={24} />
        <span className="min-w-0 flex-1 truncate sm:group-data-collapsed/nav:hidden">{active.name}</span>
        <ChevronsUpDown size={14} strokeWidth={2} className="flex-none text-secondary sm:group-data-collapsed/nav:hidden" />
      </button>
      {anchor && (
        <Menu anchor={anchor} placement="above-start" onClose={close} label="Account">
          {auth.accounts.map((account) => (
            <div key={account.authUser} role="group" aria-label={account.email ?? account.name}>
              <MenuHeader>{account.email ?? account.name}</MenuHeader>
              {account.channels.map((channel) => (
                <MenuItem
                  key={channel.id}
                  checked={channel.id === active.id}
                  icon={<Avatar src={channel.avatarUrl} name={channel.name} size={20} />}
                  trailing={channel.brand ? 'Brand' : undefined}
                  onSelect={() => {
                    close();
                    if (channel.id !== active.id) select.mutate(channel.id);
                  }}
                >
                  {channel.name}
                </MenuItem>
              ))}
            </div>
          ))}
          <MenuSeparator />
          <MenuItem
            onSelect={() => {
              close();
              window.open(SIGN_IN_URL.replace('ServiceLogin', 'AddSession'), '_blank', 'noreferrer');
            }}
            trailing={<ArrowUpRight size={13} />}
          >
            Add Account
          </MenuItem>
          <MenuItem
            destructive
            onSelect={() => {
              close();
              connect.mutate(false);
            }}
          >
            Disconnect from Clio
          </MenuItem>
        </Menu>
      )}
    </>
  );
}
