export async function getOrCreateUser(_input: {
  uid: string;
  email: string;
  displayName?: string | null;
  role: string;
  tenantId?: string | null;
}): Promise<void> {
  // User profiles are managed directly in Firestore /users/{uid}.
}
