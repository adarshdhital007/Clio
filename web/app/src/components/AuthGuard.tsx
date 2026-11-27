import { useState, useEffect, type ReactNode, type FormEvent } from 'react';
import { filterPasswordInput, filterUsernameInput } from '@/lib/authInput';
import './auth-guard.css';

interface AuthGuardProps {
  children: ReactNode;
}

const APP_TITLE = 'Clio';

function useAuthDocumentChrome(active: boolean) {
  useEffect(() => {
    if (!active) return;

    const html = document.documentElement;
    const body = document.body;
    const previousTitle = document.title;
    const previousColorScheme = html.style.colorScheme;
    const previousBodyBackground = body.style.backgroundColor;
    let themeMeta = document.querySelector<HTMLMetaElement>('meta[name="theme-color"]:not([media])');
    const createdThemeMeta = !themeMeta;
    const previousTheme = themeMeta?.content;
    if (!themeMeta) {
      themeMeta = document.createElement('meta');
      themeMeta.name = 'theme-color';
      document.head.appendChild(themeMeta);
    }

    document.title = APP_TITLE;
    html.style.colorScheme = 'dark';
    body.style.backgroundColor = '#202124';
    themeMeta.content = '#202124';

    return () => {
      document.title = previousTitle || APP_TITLE;
      html.style.colorScheme = previousColorScheme;
      body.style.backgroundColor = previousBodyBackground;
      if (themeMeta) {
        if (createdThemeMeta) themeMeta.remove();
        else if (previousTheme) themeMeta.content = previousTheme;
      }
    };
  }, [active]);
}

async function checkSession(): Promise<boolean> {
  try {
    const res = await fetch('/api/auth/session', { credentials: 'same-origin', cache: 'no-store' });
    if (!res.ok) return false;
    const body = (await res.json()) as { ok?: boolean };
    return body.ok === true;
  } catch {
    return false;
  }
}

export function AuthGuard({ children }: AuthGuardProps) {
  const [isAuthenticated, setIsAuthenticated] = useState(false);
  const [username, setUsername] = useState('');
  const [password, setPassword] = useState('');
  const [error, setError] = useState('');
  const [isChecking, setIsChecking] = useState(true);
  const [isSubmitting, setIsSubmitting] = useState(false);

  const onAuthScreen = isChecking || !isAuthenticated;
  useAuthDocumentChrome(onAuthScreen);

  useEffect(() => {
    if (isAuthenticated) {
      document.title = APP_TITLE;
    }
  }, [isAuthenticated]);

  useEffect(() => {
    let cancelled = false;
    void checkSession().then((ok) => {
      if (!cancelled) {
        if (ok) setIsAuthenticated(true);
        setIsChecking(false);
      }
    });
    return () => {
      cancelled = true;
    };
  }, []);

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    setError('');

    const user = filterUsernameInput(username.trim());
    const pass = filterPasswordInput(password.trim());

    if (!user || !pass) {
      setError('Enter a valid username and password');
      return;
    }

    setIsSubmitting(true);
    try {
      const res = await fetch('/api/auth/login', {
        method: 'POST',
        credentials: 'same-origin',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ username: user, password: pass }),
      });

      if (res.ok) {
        setIsAuthenticated(true);
        setPassword('');
        return;
      }

      let message = 'Wrong username or password';
      try {
        const body = (await res.json()) as { error?: string; detail?: string };
        if (body.error === 'auth_not_configured' && body.detail) {
          message = body.detail;
        }
      } catch {
        /* ignore */
      }
      setError(message);
      setPassword('');
    } catch {
      setError('Could not sign in. Try again.');
    } finally {
      setIsSubmitting(false);
    }
  };

  if (isChecking) {
    return (
      <div data-clio-auth>
        <div className="auth-card">
          <p className="auth-loading">Checking sign-in…</p>
        </div>
      </div>
    );
  }

  if (!isAuthenticated) {
    return (
      <div data-clio-auth>
        <form className="auth-card" onSubmit={handleSubmit} noValidate autoComplete="on">
          <div className="auth-field">
            <label className="auth-label" htmlFor="clio-auth-username">
              Username
            </label>
            <input
              id="clio-auth-username"
              className="auth-input"
              type="text"
              name="username"
              value={username}
              onChange={(e) => setUsername(filterUsernameInput(e.target.value))}
              autoComplete="username"
              autoCapitalize="none"
              autoCorrect="off"
              spellCheck={false}
              maxLength={128}
              inputMode="text"
              required
            />
          </div>

          <div className="auth-field">
            <label className="auth-label" htmlFor="clio-auth-password">
              Password
            </label>
            <input
              id="clio-auth-password"
              className="auth-input"
              type="password"
              name="password"
              value={password}
              onChange={(e) => setPassword(filterPasswordInput(e.target.value))}
              autoComplete="current-password"
              maxLength={256}
              required
            />
          </div>

          {error ? (
            <p className="auth-error" role="alert">
              {error}
            </p>
          ) : null}

          <div className="auth-actions">
            <button className="auth-submit" type="submit" disabled={isSubmitting}>
              {isSubmitting ? 'Signing in…' : 'Next'}
            </button>
          </div>
        </form>
      </div>
    );
  }

  return <>{children}</>;
}