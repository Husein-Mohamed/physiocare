'use client';

import type { Role } from '@physio/shared';
import { createContext, useContext, type ReactNode } from 'react';
import type { Me } from '@/lib/queries';

const SessionContext = createContext<Me | null>(null);

export function SessionProvider({ user, children }: { user: Me; children: ReactNode }) {
  return <SessionContext.Provider value={user}>{children}</SessionContext.Provider>;
}

export function useSession() {
  const user = useContext(SessionContext);
  if (!user) throw new Error('useSession must be used inside the signed-in app shell');
  return {
    user,
    is: (...roles: Role[]) => roles.includes(user.role),
    /** Clinical records: physios write, admins read. */
    canReadClinical: user.role === 'THERAPIST' || user.role === 'ADMIN',
    canWriteClinical: user.role === 'THERAPIST',
    canBill: user.role === 'ADMIN' || user.role === 'RECEPTIONIST',
    isAdmin: user.role === 'ADMIN',
  };
}

/** Renders children only for the given roles. */
export function RoleGate({ roles, children, fallback = null }: { roles: Role[]; children: ReactNode; fallback?: ReactNode }) {
  const { is } = useSession();
  return <>{is(...roles) ? children : fallback}</>;
}
