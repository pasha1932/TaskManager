'use client';

import Link from 'next/link';
import { useAuth } from '@/lib/auth/auth-provider';

export function AppHeader() {
  const { state, logout } = useAuth();

  return (
    <header className="flex items-center justify-between border-b px-6 py-3">
      <Link href="/workspaces" className="font-semibold">
        TaskFlow
      </Link>
      <div className="flex items-center gap-4 text-sm">
        {state.status === 'authenticated' && <span className="text-gray-600">{state.user.name}</span>}
        {/* after logout the state is 'guest', and RequireAuth sends the user to /login */}
        <button type="button" onClick={() => void logout()} className="text-blue-600 hover:underline">
          Log out
        </button>
      </div>
    </header>
  );
}
