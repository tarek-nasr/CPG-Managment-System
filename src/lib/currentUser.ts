import { getContext } from '@microsoft/power-apps/app';
import { SystemusersService } from '../generated';

export interface CurrentSystemUser {
  systemuserid: string;
  fullname?: string;
}

let cached: Promise<CurrentSystemUser | null> | undefined;

// Resolves the signed-in host user (from app context) to their Dataverse systemuser
// record, matched by email, so we can compare it against a CPG's assigned approver/delegate.
export function getCurrentSystemUser(): Promise<CurrentSystemUser | null> {
  if (!cached) {
    cached = (async () => {
      const ctx = await getContext().catch(() => null);
      const email = ctx?.user?.userPrincipalName;
      if (!email) return null;
      const escaped = email.replace(/'/g, "''");
      const res = await SystemusersService.getAll({
        select: ['systemuserid', 'fullname'],
        filter: `internalemailaddress eq '${escaped}'`,
        top: 1,
      });
      const user = res.data?.[0];
      return user ? { systemuserid: user.systemuserid, fullname: user.fullname } : null;
    })();
  }
  return cached;
}
