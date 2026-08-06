import { useEffect, useState } from 'react';
import { getContext } from '@microsoft/power-apps/app';

function initials(name: string): string {
  const parts = name.trim().split(/\s+/).filter(Boolean);
  if (parts.length === 0) return '?';
  return (parts[0][0] + (parts[1]?.[0] ?? '')).toUpperCase();
}

export function Header() {
  const [userName, setUserName] = useState<string>('');

  useEffect(() => {
    let cancelled = false;
    getContext()
      .then(ctx => { if (!cancelled) setUserName(ctx.user?.fullName ?? ''); })
      .catch(() => { if (!cancelled) setUserName(''); });
    return () => { cancelled = true; };
  }, []);

  return (
    <header className="app-navbar">
      <div className="app-navbar-brand">
        <span className="app-navbar-mark">CPG</span>
        CPG Management System
      </div>
      <div className="app-navbar-user">
        {userName && (
          <>
            <span className="app-navbar-avatar">{initials(userName)}</span>
            <span>{userName}</span>
          </>
        )}
      </div>
    </header>
  );
}
