export type AppRole = 'customer' | 'organizer' | 'admin' | 'super_admin';

export const resolveUserRole = (
  databaseRole: string | null | undefined,
  isActiveOrganizerMember: boolean
): AppRole => {
  if (databaseRole === 'super_admin') return 'super_admin';
  if (databaseRole === 'admin') return 'admin';
  if (isActiveOrganizerMember) return 'organizer';
  if (databaseRole === 'customer' || databaseRole === 'organizer') return databaseRole;
  return 'customer';
};
