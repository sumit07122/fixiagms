import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react';
import {
  createUserWithEmailAndPassword,
  onAuthStateChanged,
  reload,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
  type User,
} from 'firebase/auth';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  limit,
  onSnapshot,
  query,
  runTransaction,
  serverTimestamp,
  setDoc,
  Timestamp,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import {
  auth,
  db,
  googleProvider,
  handleFirestoreError,
  OperationType,
} from '../lib/firebase';
import {
  INSPECT_MODE_DURATION_MINUTES,
  SAAS_FLAT_PRICING_INR,
  SCHEMA_LIMITS,
  type AuditLogRecord,
  type CurrencyCode,
  type SaasPlan,
  type Tenant,
  type UserGymMembership,
  type UserProfile,
  type UserRole,
} from '../types/schema';
import {
  buildSampleSeedPlans,
  DEFAULT_ROLE_PERMISSION_MATRIX,
  isBootstrappedSuperAdminEmail,
  isValidFirestoreId,
  normalizeGymCodeInput,
  slugifyGymName,
  validateNewGymInput,
} from '../utils/tenant';
import { resetLocalErpSnapshot } from '../utils/erpLocalStore';
import {
  buildMemberPhoneLookupKey,
  formatLocalDateIso,
  normalizeEmail,
} from '../utils/gymOperations';
import {
  buildDpdpConsentRecord,
  normalizeSixDigitClaimCode,
  PENDING_DPDP_CONSENT_STORAGE_KEY,
} from '../utils/privacyAndClaim';
import type { DpdpConsentRecord } from '../types/schema';

function savePendingDpdpConsent(record: DpdpConsentRecord) {
  if (typeof window === 'undefined') return;
  try {
    const serialized = JSON.stringify(record);
    sessionStorage.setItem(PENDING_DPDP_CONSENT_STORAGE_KEY, serialized);
    localStorage.setItem(PENDING_DPDP_CONSENT_STORAGE_KEY, serialized);
  } catch {
    // ignore storage quota errors
  }
}

function readPendingDpdpConsent(): DpdpConsentRecord | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw =
      sessionStorage.getItem(PENDING_DPDP_CONSENT_STORAGE_KEY) ||
      localStorage.getItem(PENDING_DPDP_CONSENT_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as Partial<DpdpConsentRecord>;
    if (!parsed?.dpdpConsentAcceptedAt) return null;
    return {
      dpdpConsentAcceptedAt: String(parsed.dpdpConsentAcceptedAt),
      dpdpConsentLocation: Boolean(parsed.dpdpConsentLocation),
      dpdpConsentHealthData: Boolean(parsed.dpdpConsentHealthData),
      dpdpConsentVersion: String(parsed.dpdpConsentVersion || '2026-dpdp-v1'),
    };
  } catch {
    return null;
  }
}

export interface RegisterGymInput {
  name: string;
  city: string;
  currency: CurrencyCode;
  saasPlan?: SaasPlan;
}

export interface JoinGymInput {
  gymCode: string;
  role: 'trainer' | 'member';
  phone?: string;
  inviteCode?: string;
}

export interface InspectSessionState {
  sessionId: string;
  tenantId: string;
  tenantName: string;
  startedAtMs: number;
  expiresAtMs: number;
}

export const PREVIEW_INSPECT_AUDIT_STORAGE_KEY = 'fixia_preview_inspect_audit_logs';
const INSPECT_SESSION_STORAGE_KEY = 'fixia_inspect_session';

interface AuthContextValue {
  firebaseUser: User | null;
  profile: UserProfile | null;
  tenant: Tenant | null;
  tenantId: string | null;
  realRole: UserRole | null;
  role: UserRole | null;
  previewRole: UserRole | null;
  setPreviewRole: (role: UserRole | null) => void;
  loading: boolean;
  needsOnboarding: boolean;
  needsEmailVerification: boolean;
  isDevPreviewSession: boolean;
  signInWithGoogle: (options?: { dpdpConsentAccepted?: boolean }) => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (
    name: string,
    email: string,
    password: string,
    dpdpConsentAccepted?: boolean,
  ) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerificationStatus: () => Promise<boolean>;
  registerNewGym: (input: RegisterGymInput) => Promise<Tenant>;
  joinExistingGym: (input: JoinGymInput) => Promise<Tenant>;
  claimMemberWithCode: (input: {
    gymCode: string;
    claimCode: string;
    dpdpConsentAccepted?: boolean;
  }) => Promise<{ tenantId: string; tenantName: string; memberId: string }>;
  switchGymWorkspace: (targetTenantId: string) => Promise<void>;
  claimOwnerInvite: (claimCode: string) => Promise<{ tenantId: string; tenantName: string }>;
  inspectTenantId: string | null;
  inspectSession: InspectSessionState | null;
  inspectRemainingSeconds: number;
  isInspectReadOnly: boolean;
  setInspectTenantId: (tenantId: string | null) => void;
  startInspectSession: (target: Pick<Tenant, 'id' | 'name'> | { id: string; name?: string }) => Promise<InspectSessionState>;
  stopInspectSession: (reason?: 'manual' | 'expired') => Promise<void>;
  patchDevPreviewTenant: (patch: Partial<Tenant>) => void;
  resetSandboxState: () => void;
  logout: () => Promise<void>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const DEV_PREVIEW_TENANT: Tenant = {
  id: 'ironforge-bengaluru',
  name: 'IronForge Athletic Club',
  slug: 'ironforge-bengaluru',
  city: 'Bengaluru',
  currency: 'INR',
  saasPlan: 'pro',
  status: 'active',
  ownerUid: 'dev-preview-user',
  primaryColor: '#10b981',
  address: '100 Feet Road, Indiranagar, Bengaluru 560038',
  phone: '+91 80 4123 8899',
  taxLabel: 'GST',
  taxNumber: '29AABCI1234F1Z5',
  taxRate: 18,
  whatsappTemplate:
    'Hi {name}, your {plan} membership at {gym} expires on {expiry}. Reply here or visit the front desk to renew and stay consistent!',
  formattedAddress: '100 Feet Road, Indiranagar, Bengaluru 560038',
  lat: 12.9716,
  lng: 77.6412,
  locationUpdatedAt: '2026-12-01T00:00:00.000Z',
  geofenceRadiusMeters: 100,
  geofenceAutoPrompt: true,
  checkOutPromptTemplate:
    'You left {gym} ({distance}m away) after a {duration} min workout. Please confirm Check-Out or tap "Still at Gym" if GPS drifted.',
  operatingHours: '5:30 AM – 10:30 PM (Mon–Sat) · 7:00 AM – 2:00 PM (Sun)',
  noticeBoard: 'Sunday Mobility Workshop at 8:00 AM • Please rack dumbbells & wear clean indoor shoes.',
  dailyCheckInLimit: 4,
  classCancelCutoffMinutes: 120,
  selfFreezeMaxDays: 21,
  defaultPtSplitPct: 50,
  stateCode: '29',
  branchCountAllowed: 3,
  gymUpiVpa: 'ironforge.blr@icici',
  gymPayeeName: 'IronForge Athletic Club',
  qrMode: 'static',
  qrGraceDays: 3,
  requireWaiverOnCheckIn: false,
  blockOverdueInstallmentCheckIn: false,
  taxSplitMode: 'cgst_sgst',
  invoicePrefix: 'FIX',
  invoiceNextSeq: 101,
  receiptPrintFormat: 'a4',
  installmentGraceDays: 5,
  inactiveAtRiskDays: 10,
  maxAnnualFreezes: 3,
  waitlistAutoPromote: true,
  referralBonusDays: 7,
  lowStockThreshold: 5,
  walletEnabled: true,
  maxWalletBalanceInr: 15000,
  whatsappLanguage: 'en',
  rolePermissions: DEFAULT_ROLE_PERMISSION_MATRIX,
  createdAt: '2026-12-01T00:00:00.000Z',
};

const SANDBOX_TENANT_PATCH_KEY = 'fixia_sandbox_tenant_patch_v1';

function readStoredSandboxTenantPatch(): Partial<Tenant> {
  if (!import.meta.env.DEV || typeof window === 'undefined') return {};
  try {
    const raw = localStorage.getItem(SANDBOX_TENANT_PATCH_KEY);
    if (!raw) return {};
    const parsed = JSON.parse(raw) as Partial<Tenant>;
    return parsed && typeof parsed === 'object' ? parsed : {};
  } catch {
    return {};
  }
}

interface DevPreviewConfig {
  role: UserRole | 'onboarding' | null;
  saasPlan?: SaasPlan;
  suspended?: boolean;
  trialExpired?: boolean;
  inspect?: boolean;
}

function readDevPreviewConfig(): DevPreviewConfig {
  return { role: null };
}

function readStoredInspectSession(): InspectSessionState | null {
  if (typeof window === 'undefined') return null;
  try {
    const raw = sessionStorage.getItem(INSPECT_SESSION_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as InspectSessionState;
    if (!parsed?.sessionId || !parsed?.tenantId || !Number.isFinite(parsed.expiresAtMs)) {
      sessionStorage.removeItem(INSPECT_SESSION_STORAGE_KEY);
      return null;
    }
    if (parsed.expiresAtMs <= Date.now()) {
      sessionStorage.removeItem(INSPECT_SESSION_STORAGE_KEY);
      sessionStorage.removeItem('fixia_inspect_tenant_id');
      return null;
    }
    return parsed;
  } catch {
    return null;
  }
}

function appendPreviewInspectAuditLog(entry: Omit<AuditLogRecord, 'id'>) {
  if (typeof window === 'undefined') return;
  try {
    const raw = sessionStorage.getItem(PREVIEW_INSPECT_AUDIT_STORAGE_KEY);
    const existing = raw ? (JSON.parse(raw) as AuditLogRecord[]) : [];
    const next: AuditLogRecord[] = [
      { id: Date.now(), ...entry },
      ...(Array.isArray(existing) ? existing : []),
    ].slice(0, 50);
    sessionStorage.setItem(PREVIEW_INSPECT_AUDIT_STORAGE_KEY, JSON.stringify(next));
  } catch {
    // ignore storage errors
  }
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [bootstrappingSuperAdmin, setBootstrappingSuperAdmin] = useState(false);
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [devPreviewTenantPatch, setDevPreviewTenantPatch] = useState<Partial<Tenant>>(() =>
    readStoredSandboxTenantPatch(),
  );
  const [devPreviewJoinedTenants, setDevPreviewJoinedTenants] = useState<UserGymMembership[]>([
    {
      tenantId: 'ironforge-bengaluru',
      gymName: 'IronForge Athletic Club',
      gymSlug: 'ironforge-bengaluru',
      role: 'member',
      memberId: 'mem_rohan',
      joinedAt: '2026-10-01T00:00:00.000Z',
    },
    {
      tenantId: 'ironforge-koramangala',
      gymName: 'IronForge Koramangala Studio',
      gymSlug: 'ironforge-koramangala',
      role: 'member',
      memberId: 'mem_rohan',
      joinedAt: '2026-11-15T00:00:00.000Z',
    },
  ]);
  const [previewRole, setPreviewRoleState] = useState<UserRole | null>(null);
  const [inspectSession, setInspectSessionState] = useState<InspectSessionState | null>(() =>
    readStoredInspectSession(),
  );
  const [inspectTenantId, setInspectTenantIdState] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    const storedSession = readStoredInspectSession();
    return storedSession?.tenantId ?? sessionStorage.getItem('fixia_inspect_tenant_id');
  });
  const [inspectRemainingSeconds, setInspectRemainingSeconds] = useState<number>(() => {
    const stored = readStoredInspectSession();
    return stored ? Math.max(0, Math.ceil((stored.expiresAtMs - Date.now()) / 1000)) : 0;
  });
  const [defaultSuperAdminTenantId, setDefaultSuperAdminTenantId] = useState<string | null>(null);
  const bootstrappedUidRef = useRef<string | null>(null);

  const devPreviewConfig = useMemo(() => readDevPreviewConfig(), []);
  const devPreviewParam = devPreviewConfig.role;
  const isDevPreviewSession = Boolean(!firebaseUser && devPreviewParam);

  useEffect(() => {
    const unsubscribe = onAuthStateChanged(auth, (nextUser) => {
      setFirebaseUser(nextUser);
      setAuthReady(true);
      if (!nextUser) {
        setProfile(null);
        setTenant(null);
        setProfileLoaded(true);
        setPreviewRoleState(null);
        bootstrappedUidRef.current = null;
      } else {
        setProfileLoaded(false);
      }
    });
    return () => unsubscribe();
  }, []);

  // Listen to authenticated user's profile document
  useEffect(() => {
    if (!firebaseUser) {
      return;
    }

    const userPath = `users/${firebaseUser.uid}`;
    const userRef = doc(db, 'users', firebaseUser.uid);

    const unsubscribe = onSnapshot(
      userRef,
      (snapshot) => {
        if (snapshot.exists()) {
          const data = snapshot.data() as UserProfile;
          setProfile(data);
        } else {
          setProfile(null);
        }
        setProfileLoaded(true);
      },
      (error) => {
        setProfileLoaded(true);
        handleFirestoreError(error, OperationType.GET, userPath);
      },
    );

    return () => unsubscribe();
  }, [firebaseUser]);

  // Security invariant (Stage 3): super_admin can ONLY be provisioned manually via
  // Firebase Admin SDK (scripts/grantSuperAdmin.ts) or Firebase Console — never from client code.
  useEffect(() => {
    setBootstrappingSuperAdmin(false);
  }, [firebaseUser, profileLoaded]);

  // When signed in as Super Admin, keep track of the default gym (ironforge-bengaluru or first available)
  // so role-preview switching to Owner/Trainer/Member lands on a populated club automatically.
  useEffect(() => {
    if (!firebaseUser || profile?.role !== 'super_admin') {
      setDefaultSuperAdminTenantId(null);
      return;
    }

    const q = query(collection(db, 'tenants'), limit(10));
    const unsubscribe = onSnapshot(
      q,
      (snap) => {
        if (snap.empty) {
          setDefaultSuperAdminTenantId(null);
          return;
        }
        const preferred =
          snap.docs.find((d) => d.id === DEV_PREVIEW_TENANT.id) ??
          snap.docs.find((d) => (d.data() as Partial<Tenant>).status === 'active') ??
          snap.docs[0];
        setDefaultSuperAdminTenantId(preferred?.id ?? null);
      },
      () => {},
    );

    return () => unsubscribe();
  }, [firebaseUser, profile?.role]);

  // Listen to active tenant document whenever profile has a tenantId or Super Admin inspects/previews a gym
  useEffect(() => {
    const resolvedActiveTenantId =
      profile?.role === 'super_admin'
        ? inspectTenantId ||
          (previewRole && previewRole !== 'super_admin' ? defaultSuperAdminTenantId : null)
        : profile?.tenantId ?? null;
    if (!firebaseUser || !resolvedActiveTenantId) {
      setTenant(null);
      return;
    }

    const tenantPath = `tenants/${resolvedActiveTenantId}`;
    const tenantRef = doc(db, 'tenants', resolvedActiveTenantId);

    const unsubscribe = onSnapshot(
      tenantRef,
      (snapshot) => {
        if (snapshot.exists()) {
          setTenant({
            id: snapshot.id,
            ...(snapshot.data() as Omit<Tenant, 'id'>),
          });
        } else {
          setTenant(null);
        }
      },
      (error) => {
        handleFirestoreError(error, OperationType.GET, tenantPath);
      },
    );

    return () => unsubscribe();
  }, [
    firebaseUser,
    profile?.tenantId,
    profile?.role,
    inspectTenantId,
    previewRole,
    defaultSuperAdminTenantId,
  ]);

  const signInWithGoogle = useCallback(async (options?: { dpdpConsentAccepted?: boolean }) => {
    if (options?.dpdpConsentAccepted) {
      savePendingDpdpConsent(buildDpdpConsentRecord());
    }
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const signUpWithEmail = useCallback(
    async (name: string, email: string, password: string, dpdpConsentAccepted = true) => {
      if (dpdpConsentAccepted) {
        savePendingDpdpConsent(buildDpdpConsentRecord());
      }
      const trimmedName = name.trim().slice(0, SCHEMA_LIMITS.userNameMaxLength);
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (trimmedName) {
        await updateProfile(cred.user, { displayName: trimmedName });
      }
      await sendEmailVerification(cred.user);
      setFirebaseUser(cred.user);
    },
    [],
  );

  const sendPasswordReset = useCallback(async (email: string) => {
    await sendPasswordResetEmail(auth, email.trim());
  }, []);

  const resendVerificationEmail = useCallback(async () => {
    if (!auth.currentUser) {
      throw new Error('You must be signed in to resend a verification email.');
    }
    await sendEmailVerification(auth.currentUser);
  }, []);

  const refreshVerificationStatus = useCallback(async () => {
    if (!auth.currentUser) {
      return false;
    }
    await reload(auth.currentUser);
    await auth.currentUser.getIdToken(true);
    setFirebaseUser(auth.currentUser);
    return auth.currentUser.emailVerified;
  }, []);

  const registerNewGym = useCallback(
    async (input: RegisterGymInput): Promise<Tenant> => {
      const currentUser = auth.currentUser;
      if (!currentUser || !currentUser.email) {
        throw new Error('Please sign in before registering a gym.');
      }
      if (!currentUser.emailVerified) {
        throw new Error('Please verify your email address before registering a gym.');
      }

      const validationError = validateNewGymInput(input);
      if (validationError) {
        throw new Error(validationError);
      }

      const cleanName = input.name.trim().slice(0, SCHEMA_LIMITS.tenantNameMaxLength);
      const cleanCity = input.city.trim().slice(0, SCHEMA_LIMITS.cityMaxLength);
      const baseSlug = slugifyGymName(cleanName);
      const randomSuffix = Math.random().toString(36).slice(2, 6);

      // Check if base slug is free; append short suffix if already claimed
      let finalSlug = baseSlug;
      try {
        const existingSlug = await getDoc(doc(db, 'tenantSlugs', baseSlug));
        if (existingSlug.exists()) {
          finalSlug = `${baseSlug.slice(0, 74)}-${randomSuffix}`;
        }
      } catch {
        finalSlug = `${baseSlug.slice(0, 74)}-${randomSuffix}`;
      }

      const tenantId = finalSlug;
      const displayName = (
        currentUser.displayName ||
        currentUser.email.split('@')[0] ||
        'Gym Owner'
      ).slice(0, SCHEMA_LIMITS.userNameMaxLength);

      try {
        const token = await currentUser.getIdToken();
        const apiRes = await fetch('/api/onboarding/register-gym', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            name: cleanName,
            city: cleanCity,
            currency: input.currency,
            saasPlan: input.saasPlan || 'all_in_one',
            ownerName: displayName,
          }),
        });
        if (apiRes.ok) {
          const data = (await apiRes.json().catch(() => ({}))) as { tenant?: Tenant };
          if (data.tenant) {
            return data.tenant;
          }
        } else if (apiRes.status < 500 && apiRes.status !== 404) {
          const errBody = (await apiRes.json().catch(() => ({}))) as { error?: string };
          throw new Error(errBody.error || 'Unable to register gym.');
        }
      } catch (err) {
        if (err instanceof Error && err.message !== 'Failed to fetch' && !(err instanceof TypeError)) {
          // Only rethrow explicit API validation/auth errors; fall back on network/missing Admin SDK
          if (!err.message.includes('Firebase Admin') && !err.message.includes('Unexpected')) {
            throw err;
          }
        }
      }

      const batch = writeBatch(db);
      const tenantRef = doc(db, 'tenants', tenantId);
      const slugRef = doc(db, 'tenantSlugs', finalSlug);
      const userRef = doc(db, 'users', currentUser.uid);

      const trialEndMs =
        Date.now() + SAAS_FLAT_PRICING_INR.trialDays * 24 * 60 * 60 * 1000;

      const selectedPlan = input.saasPlan || 'all_in_one';
      const tenantPayload = {
        name: cleanName,
        slug: finalSlug,
        city: cleanCity,
        currency: input.currency,
        saasPlan: selectedPlan,
        status: 'active' as const,
        subscriptionStatus: 'trialing' as const,
        onboardingFeePaid: false,
        onboardingFeeInr: SAAS_FLAT_PRICING_INR.onboardingFeeInr,
        monthlyRateInr: SAAS_FLAT_PRICING_INR.monthlyFeeInr,
        trialEndsAt: Timestamp.fromMillis(trialEndMs),
        ownerUid: currentUser.uid,
        primaryColor: '#82cb15',
        createdAt: serverTimestamp(),
      };

      batch.set(tenantRef, tenantPayload);
      batch.set(slugRef, {
        tenantId,
        slug: finalSlug,
        name: cleanName,
        ownerUid: currentUser.uid,
        createdAt: serverTimestamp(),
      });
      const pendingConsent = readPendingDpdpConsent() ?? buildDpdpConsentRecord();
      batch.set(
        userRef,
        {
          uid: currentUser.uid,
          name: displayName,
          email: currentUser.email,
          role: 'owner',
          tenantId,
          ...pendingConsent,
          createdAt: serverTimestamp(),
        },
        { merge: true },
      );

      const seedPlans = buildSampleSeedPlans(tenantId, input.currency);
      for (const plan of seedPlans) {
        const planRef = doc(db, 'tenants', tenantId, 'plans', plan.id);
        batch.set(planRef, {
          tenantId: plan.tenantId,
          name: plan.name,
          durationDays: plan.durationDays,
          price: plan.price,
          currency: plan.currency,
          description: plan.description,
          isActive: plan.isActive,
          createdAt: serverTimestamp(),
        });
      }

      try {
        await batch.commit();
      } catch (error) {
        handleFirestoreError(error, OperationType.WRITE, `tenants/${tenantId}`);
      }

      return {
        id: tenantId,
        name: cleanName,
        slug: finalSlug,
        city: cleanCity,
        currency: input.currency,
        saasPlan: selectedPlan,
        status: 'active',
        subscriptionStatus: 'trialing',
        onboardingFeePaid: false,
        onboardingFeeInr: SAAS_FLAT_PRICING_INR.onboardingFeeInr,
        monthlyRateInr: SAAS_FLAT_PRICING_INR.monthlyFeeInr,
        trialEndsAt: new Date(trialEndMs).toISOString(),
        ownerUid: currentUser.uid,
        primaryColor: '#82cb15',
        createdAt: new Date().toISOString(),
      };
    },
    [],
  );

  const joinExistingGym = useCallback(
    async (input: JoinGymInput): Promise<Tenant> => {
      if (isDevPreviewSession) {
        const cleanSlug =
          normalizeGymCodeInput(input.gymCode || input.inviteCode || 'ironforge-hsr').toLowerCase() ||
          'ironforge-hsr';
        const formattedName = cleanSlug
          .split('-')
          .map((w) => w.charAt(0).toUpperCase() + w.slice(1))
          .join(' ');
        const nextEntry: UserGymMembership = {
          tenantId: cleanSlug,
          gymName: `${formattedName} Club`,
          gymSlug: cleanSlug,
          role: input.role,
          memberId: input.role === 'member' ? 'mem_rohan' : null,
          joinedAt: new Date().toISOString(),
        };
        setDevPreviewJoinedTenants((prev) => [
          nextEntry,
          ...prev.filter((item) => item.tenantId !== cleanSlug),
        ]);
        setDevPreviewTenantPatch((prev) => ({
          ...prev,
          id: cleanSlug,
          name: `${formattedName} Club`,
          slug: cleanSlug,
        }));
        return {
          ...DEV_PREVIEW_TENANT,
          ...devPreviewTenantPatch,
          id: cleanSlug,
          name: `${formattedName} Club`,
          slug: cleanSlug,
        };
      }

      const currentUser = auth.currentUser;
      if (!currentUser || !currentUser.email) {
        throw new Error('Please sign in before joining a gym.');
      }
      if (!currentUser.emailVerified) {
        throw new Error('Please verify your email address before joining a gym.');
      }

      const displayName = (
        currentUser.displayName ||
        currentUser.email.split('@')[0] ||
        'Gym User'
      ).slice(0, SCHEMA_LIMITS.userNameMaxLength);

    if (input.role === 'trainer') {
      const inviteCode = input.inviteCode?.trim().toUpperCase();
      if (!inviteCode) {
        throw new Error(
          'Please enter the Trainer Invite Code generated by your gym owner.',
        );
      }

      let serverResult: { tenantId?: string; error?: string } | null = null;
      let shouldFallbackToClient = false;
      try {
        const idToken = await currentUser.getIdToken();
        const response = await fetch('/api/onboarding/join-trainer', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({
            inviteCode,
            name: displayName,
          }),
        });
        const result = (await response.json().catch(() => ({}))) as {
          error?: string;
          tenantId?: string;
        };
        if (response.ok && result.tenantId) {
          serverResult = result;
        } else if (response.status >= 500 || response.status === 404) {
          shouldFallbackToClient = true;
        } else {
          throw new Error(result.error || 'Could not validate trainer invite code.');
        }
      } catch (err) {
        if (!shouldFallbackToClient && err instanceof TypeError) {
          shouldFallbackToClient = true;
        } else if (!shouldFallbackToClient) {
          throw err;
        }
      }

      let joinedTenantId = serverResult?.tenantId;
      if (shouldFallbackToClient || !joinedTenantId) {
        const codeRef = doc(db, 'staffInviteCodes', inviteCode);
        joinedTenantId = await runTransaction(db, async (tx) => {
          const codeSnap = await tx.get(codeRef);
          if (!codeSnap.exists()) {
            throw new Error('Invalid or expired staff invite code.');
          }
          const codeData = codeSnap.data() as {
            tenantId: string;
            inviteId: string;
            role: 'trainer' | 'manager' | 'receptionist';
            allowedEmail?: string | null;
            isActive: boolean;
          };
          if (!codeData.isActive) {
            throw new Error('This staff invite code has already been used.');
          }
          if (
            codeData.allowedEmail &&
            normalizeEmail(codeData.allowedEmail) !== normalizeEmail(currentUser.email)
          ) {
            throw new Error('This staff invite code is restricted to a different email.');
          }

          const inviteRef = doc(db, 'tenants', codeData.tenantId, 'trainerInvites', codeData.inviteId);
          tx.update(codeRef, { isActive: false });
          tx.update(inviteRef, {
            isActive: false,
            usedByUid: currentUser.uid,
            usedAt: new Date().toISOString(),
          });
          const existingJoined = Array.isArray(profile?.joinedTenants) ? profile.joinedTenants : [];
          const currentEntry: UserGymMembership | null = profile?.tenantId
            ? {
                tenantId: profile.tenantId,
                gymName: tenant?.name ?? profile.tenantId,
                gymSlug: tenant?.slug ?? profile.tenantId,
                role: profile.role,
                memberId: profile.memberId ?? null,
              }
            : null;
          const nextEntry: UserGymMembership = {
            tenantId: codeData.tenantId,
            gymName: codeData.tenantId,
            gymSlug: codeData.tenantId,
            role: codeData.role || 'trainer',
            memberId: null,
            joinedAt: new Date().toISOString(),
          };
          const mergedJoinedTenants: UserGymMembership[] = [
            nextEntry,
            ...(currentEntry && currentEntry.tenantId !== codeData.tenantId ? [currentEntry] : []),
            ...existingJoined.filter(
              (j) => j.tenantId !== codeData.tenantId && j.tenantId !== currentEntry?.tenantId,
            ),
          ];
          tx.set(
            doc(db, 'users', currentUser.uid),
            {
              uid: currentUser.uid,
              name: displayName,
              email: currentUser.email,
              role: codeData.role || 'trainer',
              tenantId: codeData.tenantId,
              memberId: null,
              trainerInviteCode: inviteCode,
              joinedTenants: mergedJoinedTenants,
              createdAt: serverTimestamp(),
            },
            { merge: true },
          );
          return codeData.tenantId;
        });
      }

      const joinedTenantSnap = await getDoc(doc(db, 'tenants', joinedTenantId));
      if (!joinedTenantSnap.exists()) {
        throw new Error('Joined gym workspace could not be loaded.');
      }
      return {
        id: joinedTenantSnap.id,
        ...(joinedTenantSnap.data() as Omit<Tenant, 'id'>),
      };
    }

    const rawCode = normalizeGymCodeInput(input.gymCode);
    const lowerSlug = rawCode.toLowerCase();

    if (!rawCode || !isValidFirestoreId(rawCode)) {
      throw new Error('Enter a valid Gym Code shared by your gym front desk.');
    }

    let resolvedTenantId: string | null = null;
    let resolvedTenantData: Omit<Tenant, 'id'> | null = null;

    // 1. Try slug lookup first
    if (SCHEMA_LIMITS.slugPattern.test(lowerSlug) && lowerSlug.length >= 2) {
      try {
        const slugSnap = await getDoc(doc(db, 'tenantSlugs', lowerSlug));
        if (slugSnap.exists()) {
          resolvedTenantId = String(slugSnap.data().tenantId);
        }
      } catch {
        // Fallback to direct tenantId lookup below
      }
    }

    // 2. Fallback to direct tenantId lookup
    const candidateTenantId = resolvedTenantId ?? rawCode;
    try {
      const tenantSnap = await getDoc(doc(db, 'tenants', candidateTenantId));
      if (tenantSnap.exists()) {
        resolvedTenantId = tenantSnap.id;
        resolvedTenantData = tenantSnap.data() as Omit<Tenant, 'id'>;
      }
    } catch (error) {
      handleFirestoreError(error, OperationType.GET, `tenants/${candidateTenantId}`);
    }

    if (!resolvedTenantId || !resolvedTenantData) {
      throw new Error(
        `No active gym found for code "${rawCode}". Ask your gym front desk for their exact Gym Code.`,
      );
    }

    if (resolvedTenantData.status !== 'active') {
      throw new Error('This gym workspace is currently paused and cannot accept new members.');
    }

    const normalizedUserEmail = normalizeEmail(currentUser.email);
    const phoneLookupKey = buildMemberPhoneLookupKey(input.phone);

    const batch = writeBatch(db);
    const userRef = doc(db, 'users', currentUser.uid);

    // Auto-link Member on Sign-Up: try verified email match first, then phone lookup
    let matchedMemberId: string | null = null;
    let matchedViaAlreadyClaimed = false;

    const emailCandidates = Array.from(
      new Set([currentUser.email, normalizedUserEmail].filter(Boolean)),
    );
    for (const candidateEmail of emailCandidates) {
      try {
        const emailMatchSnap = await getDocs(
          query(
            collection(db, 'tenants', resolvedTenantId, 'members'),
            where('email', '==', candidateEmail),
            limit(5),
          ),
        );
        if (!emailMatchSnap.empty) {
          const unclaimedOrSelf =
            emailMatchSnap.docs.find((d) => {
              const uidVal = d.data().uid;
              return !uidVal || uidVal === currentUser.uid;
            }) ?? null;
          if (unclaimedOrSelf) {
            matchedMemberId = unclaimedOrSelf.id;
            matchedViaAlreadyClaimed = unclaimedOrSelf.data().uid === currentUser.uid;
            break;
          }
        }
      } catch {
        // Proceed cleanly to phone lookup / pending profile creation
      }
    }

    if (!matchedMemberId && phoneLookupKey) {
      try {
        const phoneLookupSnap = await getDoc(
          doc(db, 'tenants', resolvedTenantId, 'memberLookups', phoneLookupKey),
        );
        if (phoneLookupSnap.exists()) {
          const candidateMemberId = phoneLookupSnap.data().memberId;
          if (typeof candidateMemberId === 'string' && isValidFirestoreId(candidateMemberId)) {
            matchedMemberId = candidateMemberId;
          }
        }
      } catch {
        // Proceed cleanly to pending profile creation
      }
    }

    const existingJoined = Array.isArray(profile?.joinedTenants) ? profile.joinedTenants : [];
    const currentEntry: UserGymMembership | null =
      profile?.tenantId
        ? {
            tenantId: profile.tenantId,
            gymName: tenant?.name ?? profile.tenantId,
            gymSlug: tenant?.slug ?? profile.tenantId,
            role: profile.role,
            memberId: profile.memberId ?? null,
            joinedAt: new Date().toISOString(),
          }
        : null;
    const newEntry: UserGymMembership = {
      tenantId: resolvedTenantId,
      gymName: resolvedTenantData.name,
      gymSlug: resolvedTenantData.slug,
      role: 'member',
      memberId: matchedMemberId ?? currentUser.uid,
      joinedAt: new Date().toISOString(),
    };
    const mergedJoinedTenants: UserGymMembership[] = [
      newEntry,
      ...(currentEntry && currentEntry.tenantId !== resolvedTenantId ? [currentEntry] : []),
      ...existingJoined.filter(
        (j) => j.tenantId !== resolvedTenantId && j.tenantId !== currentEntry?.tenantId,
      ),
    ];

    const pendingConsent = readPendingDpdpConsent() ?? buildDpdpConsentRecord();

    if (matchedMemberId) {
      batch.set(
        userRef,
        {
          uid: currentUser.uid,
          name: displayName,
          email: currentUser.email,
          role: 'member',
          tenantId: resolvedTenantId,
          memberId: matchedMemberId,
          joinedTenants: mergedJoinedTenants,
          ...pendingConsent,
          createdAt: serverTimestamp(),
        },
        { merge: true },
      );

      if (!matchedViaAlreadyClaimed) {
        batch.update(doc(db, 'tenants', resolvedTenantId, 'members', matchedMemberId), {
          uid: currentUser.uid,
          dpdpConsentAcceptedAt: pendingConsent.dpdpConsentAcceptedAt,
          dpdpConsentLocation: pendingConsent.dpdpConsentLocation,
          dpdpConsentHealthData: pendingConsent.dpdpConsentHealthData,
        });
      }
    } else {
      // Walked in cold: auto-create a pending member profile awaiting front-desk plan activation
      const todayIso = formatLocalDateIso();
      const cleanPhone = input.phone?.trim().slice(0, 30) || null;

      batch.set(
        userRef,
        {
          uid: currentUser.uid,
          name: displayName,
          email: currentUser.email,
          role: 'member',
          tenantId: resolvedTenantId,
          memberId: currentUser.uid,
          joinedTenants: mergedJoinedTenants,
          ...pendingConsent,
          createdAt: serverTimestamp(),
        },
        { merge: true },
      );

      batch.set(doc(db, 'tenants', resolvedTenantId, 'members', currentUser.uid), {
        tenantId: resolvedTenantId,
        uid: currentUser.uid,
        name: displayName,
        email: normalizedUserEmail || currentUser.email,
        phone: cleanPhone,
        planId: null,
        planName: 'Pending Plan Assignment',
        status: 'pending',
        startDate: todayIso,
        expiryDate: todayIso,
        lastReminderSentAt: null,
        dpdpConsentAcceptedAt: pendingConsent.dpdpConsentAcceptedAt,
        dpdpConsentLocation: pendingConsent.dpdpConsentLocation,
        dpdpConsentHealthData: pendingConsent.dpdpConsentHealthData,
        createdAt: serverTimestamp(),
      });
    }

    try {
      await batch.commit();
    } catch (error) {
      handleFirestoreError(error, OperationType.WRITE, `users/${currentUser.uid}`);
    }

    return {
      id: resolvedTenantId,
      ...resolvedTenantData,
    };
    },
    [isDevPreviewSession, devPreviewTenantPatch, profile, tenant?.name, tenant?.slug],
  );

  const claimMemberWithCode = useCallback(
    async (input: {
      gymCode: string;
      claimCode: string;
      dpdpConsentAccepted?: boolean;
    }): Promise<{ tenantId: string; tenantName: string; memberId: string }> => {
      const cleanClaimCode = normalizeSixDigitClaimCode(input.claimCode);
      if (!/^\d{6}$/.test(cleanClaimCode)) {
        throw new Error('Enter the 6-digit claim code shared by your gym front desk.');
      }

      const consentRecord =
        readPendingDpdpConsent() ??
        (input.dpdpConsentAccepted ? buildDpdpConsentRecord() : null);

      if (isDevPreviewSession) {
        const cleanSlug =
          normalizeGymCodeInput(input.gymCode || 'ironforge-bengaluru').toLowerCase() ||
          'ironforge-bengaluru';
        return {
          tenantId: cleanSlug,
          tenantName: 'IronForge Athletic Club',
          memberId: 'mem_rohan',
        };
      }

      const currentUser = auth.currentUser;
      if (!currentUser || !currentUser.email) {
        throw new Error('Please sign in before claiming your member profile.');
      }
      if (!currentUser.emailVerified) {
        throw new Error('Please verify your email address before claiming your member profile.');
      }

      const idToken = await currentUser.getIdToken();
      const response = await fetch('/api/onboarding/claim-member', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          gymCode: input.gymCode.trim(),
          claimCode: cleanClaimCode,
          name: currentUser.displayName || undefined,
          dpdpConsentAccepted: Boolean(consentRecord || input.dpdpConsentAccepted),
          dpdpConsentAcceptedAt: consentRecord?.dpdpConsentAcceptedAt,
        }),
      });
      const result = (await response.json().catch(() => ({}))) as {
        error?: string;
        tenantId?: string;
        tenantName?: string;
        memberId?: string;
      };
      if (!response.ok || !result.tenantId || !result.memberId) {
        throw new Error(result.error || 'Could not redeem 6-digit member claim code.');
      }
      return {
        tenantId: result.tenantId,
        tenantName: result.tenantName || 'Your Gym',
        memberId: result.memberId,
      };
    },
    [isDevPreviewSession],
  );

  const switchGymWorkspace = useCallback(
    async (targetTenantId: string) => {
      const cleanTarget = targetTenantId.trim();
      if (!cleanTarget) return;

      if (isDevPreviewSession) {
        const entry = devPreviewJoinedTenants.find((t) => t.tenantId === cleanTarget);
        setDevPreviewTenantPatch((prev) => ({
          ...prev,
          id: cleanTarget,
          name: entry?.gymName || 'IronForge Studio',
          slug: entry?.gymSlug || cleanTarget,
        }));
        return;
      }

      const currentUser = auth.currentUser;
      if (!currentUser) {
        throw new Error('Sign in to switch active gym.');
      }

      try {
        const idToken = await currentUser.getIdToken();
        const res = await fetch('/api/onboarding/switch-workspace', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${idToken}`,
          },
          body: JSON.stringify({ tenantId: cleanTarget }),
        });
        if (res.ok) {
          return;
        }
        if (res.status < 500 && res.status !== 404) {
          const errBody = (await res.json().catch(() => ({}))) as { error?: string };
          throw new Error(errBody.error || 'Could not switch gym workspace.');
        }
      } catch (err) {
        if (err instanceof Error && err.message !== 'Failed to fetch' && !(err instanceof TypeError)) {
          throw err;
        }
      }

      const existingJoined = Array.isArray(profile?.joinedTenants) ? profile.joinedTenants : [];
      const targetEntry = existingJoined.find((j) => j.tenantId === cleanTarget);

      const currentEntry: UserGymMembership | null =
        profile?.tenantId
          ? {
              tenantId: profile.tenantId,
              gymName: tenant?.name ?? profile.tenantId,
              gymSlug: tenant?.slug ?? profile.tenantId,
              role: profile.role,
              memberId: profile.memberId ?? null,
            }
          : null;

      const mergedJoinedTenants: UserGymMembership[] = [
        ...(targetEntry ? [targetEntry] : []),
        ...(currentEntry && currentEntry.tenantId !== cleanTarget ? [currentEntry] : []),
        ...existingJoined.filter(
          (j) => j.tenantId !== cleanTarget && j.tenantId !== currentEntry?.tenantId,
        ),
      ];

      await updateDoc(doc(db, 'users', currentUser.uid), {
        tenantId: cleanTarget,
        role: targetEntry?.role || profile?.role || 'member',
        memberId: targetEntry?.memberId ?? profile?.memberId ?? null,
        joinedTenants: mergedJoinedTenants,
      });
    },
    [isDevPreviewSession, devPreviewJoinedTenants, profile, tenant?.name, tenant?.slug],
  );

  const claimOwnerInvite = useCallback(async (claimCode: string) => {
    const currentUser = auth.currentUser;
    if (!currentUser || !currentUser.email) {
      throw new Error('Please sign in first to claim ownership of your gym.');
    }
    const cleanCode = claimCode.trim().toUpperCase();
    let shouldFallbackToClient = false;

    try {
      const idToken = await currentUser.getIdToken();
      const res = await fetch('/api/onboarding/claim-owner', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${idToken}`,
        },
        body: JSON.stringify({
          claimCode: cleanCode,
          ownerName: currentUser.displayName || undefined,
        }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        tenantId?: string;
        tenantName?: string;
      };
      if (res.ok && data.tenantId) {
        return { tenantId: data.tenantId, tenantName: data.tenantName || 'Your Gym' };
      }
      if (res.status >= 500 || res.status === 404) {
        shouldFallbackToClient = true;
      } else {
        throw new Error(data.error || 'Could not claim owner invite.');
      }
    } catch (err) {
      if (!shouldFallbackToClient && err instanceof TypeError) {
        shouldFallbackToClient = true;
      } else if (!shouldFallbackToClient) {
        throw err;
      }
    }

    const inviteRef = doc(db, 'ownerClaimInvites', cleanCode);
    const displayName = (
      currentUser.displayName ||
      currentUser.email.split('@')[0] ||
      'Gym Owner'
    ).slice(0, SCHEMA_LIMITS.userNameMaxLength);

    return runTransaction(db, async (tx) => {
      const invSnap = await tx.get(inviteRef);
      if (!invSnap.exists()) {
        throw new Error(`No pending owner claim invite found for code "${cleanCode}".`);
      }
      const inv = invSnap.data() as {
        tenantId: string;
        tenantName: string;
        ownerEmail: string;
        ownerName?: string;
        status: string;
      };
      if (inv.status !== 'pending') {
        throw new Error('This owner claim invite has already been used or revoked.');
      }
      if (normalizeEmail(inv.ownerEmail) !== normalizeEmail(currentUser.email)) {
        throw new Error(`Please sign in as ${inv.ownerEmail} to claim this gym.`);
      }

      const tRef = doc(db, 'tenants', inv.tenantId);
      const tSnap = await tx.get(tRef);
      if (!tSnap.exists()) {
        throw new Error('Target gym workspace not found.');
      }
      const tSlug = String((tSnap.data() as { slug?: string }).slug || '');

      tx.update(inviteRef, {
        status: 'claimed',
        claimedByUid: currentUser.uid,
        claimedAt: new Date().toISOString(),
      });
      tx.update(tRef, {
        ownerUid: currentUser.uid,
      });
      if (tSlug) {
        tx.update(doc(db, 'tenantSlugs', tSlug), {
          ownerUid: currentUser.uid,
        });
      }
      tx.set(doc(db, 'users', currentUser.uid), {
        uid: currentUser.uid,
        name: displayName || inv.ownerName || 'Gym Owner',
        email: currentUser.email,
        role: 'owner',
        tenantId: inv.tenantId,
        claimCode: cleanCode,
        createdAt: serverTimestamp(),
      });

      return { tenantId: inv.tenantId, tenantName: inv.tenantName || 'Your Gym' };
    });
  }, []);

  const setInspectTenantId = useCallback((nextId: string | null) => {
    setInspectTenantIdState(nextId);
    if (typeof window !== 'undefined') {
      if (nextId) {
        sessionStorage.setItem('fixia_inspect_tenant_id', nextId);
      } else {
        sessionStorage.removeItem('fixia_inspect_tenant_id');
        sessionStorage.removeItem(INSPECT_SESSION_STORAGE_KEY);
      }
    }
    if (!nextId) {
      setInspectSessionState(null);
      setInspectRemainingSeconds(0);
    }
  }, []);

  const persistInspectSession = useCallback((session: InspectSessionState | null) => {
    setInspectSessionState(session);
    if (typeof window !== 'undefined') {
      if (session) {
        sessionStorage.setItem(INSPECT_SESSION_STORAGE_KEY, JSON.stringify(session));
        sessionStorage.setItem('fixia_inspect_tenant_id', session.tenantId);
      } else {
        sessionStorage.removeItem(INSPECT_SESSION_STORAGE_KEY);
        sessionStorage.removeItem('fixia_inspect_tenant_id');
      }
    }
    setInspectTenantIdState(session?.tenantId ?? null);
    setInspectRemainingSeconds(
      session ? Math.max(0, Math.ceil((session.expiresAtMs - Date.now()) / 1000)) : 0,
    );
  }, []);

  const stopInspectSession = useCallback(
    async (reason: 'manual' | 'expired' = 'manual') => {
      const currentSession = inspectSession;
      const targetId = currentSession?.tenantId ?? inspectTenantId;
      persistInspectSession(null);

      if (isDevPreviewSession) {
        if (currentSession || targetId) {
          appendPreviewInspectAuditLog({
            actorUid: 'dev-preview-user',
            actorEmail: 'krishna0202thakur@gmail.com',
            actorRole: 'super_admin',
            action: 'INSPECT_SESSION_STOPPED',
            targetTenantId: targetId ?? null,
            targetEntityId: currentSession?.sessionId ?? null,
            detailsJson: JSON.stringify({
              tenantName: currentSession?.tenantName ?? targetId,
              reason,
            }),
            createdAt: new Date().toISOString(),
          });
        }
        return;
      }

      if (auth.currentUser && (currentSession?.sessionId || targetId)) {
        try {
          const token = await auth.currentUser.getIdToken();
          await fetch('/api/admin/inspect/stop', {
            method: 'POST',
            headers: {
              'Content-Type': 'application/json',
              Authorization: `Bearer ${token}`,
              ...(currentSession?.sessionId
                ? { 'X-Inspect-Session-Id': currentSession.sessionId }
                : {}),
            },
            body: JSON.stringify({
              sessionId: currentSession?.sessionId,
              tenantId: targetId,
              reason,
            }),
          });
        } catch {
          // Session cleared locally; server timeout bounds inspection at 30 minutes
        }
      }
    },
    [inspectSession, inspectTenantId, persistInspectSession, isDevPreviewSession],
  );

  const startInspectSession = useCallback(
    async (
      target: Pick<Tenant, 'id' | 'name'> | { id: string; name?: string },
    ): Promise<InspectSessionState> => {
      const tenantName = target.name || target.id;
      if (isDevPreviewSession) {
        const startedAtMs = Date.now();
        const expiresAtMs = startedAtMs + INSPECT_MODE_DURATION_MINUTES * 60 * 1000;
        const session: InspectSessionState = {
          sessionId: `insp_preview_${startedAtMs.toString(36)}`,
          tenantId: target.id,
          tenantName,
          startedAtMs,
          expiresAtMs,
        };
        persistInspectSession(session);
        appendPreviewInspectAuditLog({
          actorUid: 'dev-preview-user',
          actorEmail: 'krishna0202thakur@gmail.com',
          actorRole: 'super_admin',
          action: 'INSPECT_SESSION_STARTED',
          targetTenantId: target.id,
          targetEntityId: session.sessionId,
          detailsJson: JSON.stringify({
            tenantName,
            mode: 'read_assist_only',
            durationMinutes: INSPECT_MODE_DURATION_MINUTES,
          }),
          createdAt: new Date(startedAtMs).toISOString(),
        });
        return session;
      }

      if (!auth.currentUser) {
        throw new Error('Authentication required to inspect a gym.');
      }
      const token = await auth.currentUser.getIdToken();
      const res = await fetch('/api/admin/inspect/start', {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          Authorization: `Bearer ${token}`,
        },
        body: JSON.stringify({ tenantId: target.id, tenantName }),
      });
      const data = (await res.json().catch(() => ({}))) as {
        error?: string;
        session?: {
          sessionId: string;
          tenantId: string;
          tenantName: string;
          startedAt: string;
          expiresAt: string;
        };
      };
      if (!res.ok || !data.session) {
        throw new Error(data.error || 'Could not start 30-minute inspect session.');
      }
      const startedAtMs = Date.parse(data.session.startedAt) || Date.now();
      const expiresAtMs =
        Date.parse(data.session.expiresAt) ||
        startedAtMs + INSPECT_MODE_DURATION_MINUTES * 60 * 1000;
      const session: InspectSessionState = {
        sessionId: data.session.sessionId,
        tenantId: data.session.tenantId,
        tenantName: data.session.tenantName || tenantName,
        startedAtMs,
        expiresAtMs,
      };
      persistInspectSession(session);
      return session;
    },
    [isDevPreviewSession, persistInspectSession],
  );

  // Auto-init preview inspect session when ?inspect=1 is passed in dev preview
  const inspectInitRef = useRef(false);
  useEffect(() => {
    if (
      !inspectInitRef.current &&
      isDevPreviewSession &&
      devPreviewConfig.inspect &&
      devPreviewParam === 'super_admin' &&
      !inspectSession
    ) {
      inspectInitRef.current = true;
      void startInspectSession({
        id: DEV_PREVIEW_TENANT.id,
        name: DEV_PREVIEW_TENANT.name,
      });
    }
  }, [isDevPreviewSession, devPreviewConfig.inspect, devPreviewParam, inspectSession, startInspectSession]);

  // Live 1s countdown for 30-minute inspect session; auto-stops at 0
  useEffect(() => {
    if (!inspectSession) {
      setInspectRemainingSeconds(0);
      return;
    }
    const tick = () => {
      const remaining = Math.max(0, Math.ceil((inspectSession.expiresAtMs - Date.now()) / 1000));
      setInspectRemainingSeconds(remaining);
      if (remaining <= 0) {
        void stopInspectSession('expired');
      }
    };
    tick();
    const timer = window.setInterval(tick, 1000);
    return () => window.clearInterval(timer);
  }, [inspectSession, stopInspectSession]);

  const logout = useCallback(async () => {
    setPreviewRoleState(null);
    if (inspectSession || inspectTenantId) {
      await stopInspectSession('manual');
    } else {
      setInspectTenantId(null);
    }
    if (auth.currentUser) {
      await signOut(auth);
    }
    if (isDevPreviewSession && typeof window !== 'undefined') {
      window.history.replaceState({}, '', '/');
      window.location.reload();
    }
  }, [inspectSession, inspectTenantId, stopInspectSession, isDevPreviewSession, setInspectTenantId]);

  const effectiveProfile: UserProfile | null = useMemo(() => {
    if (profile) {
      if (!profile.joinedTenants || profile.joinedTenants.length === 0) {
        return {
          ...profile,
          joinedTenants: profile.tenantId
            ? [
                {
                  tenantId: profile.tenantId,
                  gymName: tenant?.name || profile.tenantId,
                  gymSlug: tenant?.slug || profile.tenantId,
                  role: profile.role,
                  memberId: profile.memberId ?? null,
                },
              ]
            : [],
        };
      }
      return profile;
    }
    if (isDevPreviewSession && devPreviewParam && devPreviewParam !== 'onboarding') {
      return {
        uid: 'dev-preview-user',
        name: 'Aarav Mehta',
        email: 'aarav@ironforge.in',
        role: devPreviewParam,
        tenantId: devPreviewTenantPatch.id || DEV_PREVIEW_TENANT.id,
        memberId: devPreviewParam === 'member' ? 'mem_rohan' : null,
        joinedTenants: devPreviewJoinedTenants.map((entry) => ({
          ...entry,
          role: devPreviewParam,
        })),
        dpdpConsentAcceptedAt: '2026-10-01T08:30:00.000Z',
        dpdpConsentLocation: true,
        dpdpConsentHealthData: true,
        dpdpConsentVersion: '2026-dpdp-v1',
        createdAt: '2026-12-01T00:00:00.000Z',
      };
    }
    return null;
  }, [
    profile,
    tenant?.name,
    tenant?.slug,
    isDevPreviewSession,
    devPreviewParam,
    devPreviewTenantPatch.id,
    devPreviewJoinedTenants,
  ]);

  const patchDevPreviewTenant = useCallback((patch: Partial<Tenant>) => {
    setDevPreviewTenantPatch((prev) => {
      const next = { ...prev, ...patch };
      if (typeof window !== 'undefined' && import.meta.env.DEV) {
        try {
          localStorage.setItem(SANDBOX_TENANT_PATCH_KEY, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
      }
      return next;
    });
  }, []);

  const resetSandboxState = useCallback(() => {
    setDevPreviewTenantPatch({});
    resetLocalErpSnapshot(DEV_PREVIEW_TENANT.id);
    if (typeof window !== 'undefined') {
      try {
        localStorage.removeItem(SANDBOX_TENANT_PATCH_KEY);
      } catch {
        // ignore storage errors
      }
    }
  }, []);

  const effectiveTenant: Tenant | null = useMemo(() => {
    if (tenant) return tenant;
    if (isDevPreviewSession && devPreviewParam && devPreviewParam !== 'onboarding') {
      const starterFlagDefaults =
        devPreviewConfig.saasPlan === 'starter'
          ? {
              saasPlan: 'starter' as const,
              featureFlags: {
                geofenceAttendance: true,
                aiCoach: true,
                erpFinance: false,
                posStore: false,
                publicMicrosite: true,
                multiBranch: false,
              },
            }
          : devPreviewConfig.saasPlan
            ? { saasPlan: devPreviewConfig.saasPlan }
            : {};
      const trialExpiredOverrides = devPreviewConfig.trialExpired
        ? {
            subscriptionStatus: 'trialing' as const,
            onboardingFeePaid: false,
            trialEndsAt: new Date(Date.now() - 2 * 86400 * 1000).toISOString(),
          }
        : {};
      return {
        ...DEV_PREVIEW_TENANT,
        ...starterFlagDefaults,
        ...trialExpiredOverrides,
        ...(devPreviewConfig.suspended ? { status: 'suspended' as const } : {}),
        ...devPreviewTenantPatch,
      };
    }
    return null;
  }, [
    tenant,
    isDevPreviewSession,
    devPreviewParam,
    devPreviewConfig.saasPlan,
    devPreviewConfig.suspended,
    devPreviewConfig.trialExpired,
    devPreviewTenantPatch,
  ]);

  const realRole: UserRole | null = effectiveProfile?.role ?? null;
  const setPreviewRole = useCallback(
    (nextRole: UserRole | null) => {
      if (!(import.meta.env.DEV || realRole === 'super_admin')) {
        return;
      }
      if (isDevPreviewSession && typeof window !== 'undefined') {
        if (nextRole) {
          sessionStorage.setItem('fixia_dev_preview_role', nextRole);
        } else {
          sessionStorage.removeItem('fixia_dev_preview_role');
        }
      }
      setPreviewRoleState(nextRole);
    },
    [realRole, isDevPreviewSession],
  );

  const activeRole: UserRole | null =
    import.meta.env.DEV || realRole === 'super_admin' ? previewRole ?? realRole : realRole;
  const activeTenantId: string | null =
    realRole === 'super_admin'
      ? inspectTenantId ||
        (activeRole && activeRole !== 'super_admin'
          ? defaultSuperAdminTenantId || DEV_PREVIEW_TENANT.id
          : null)
      : effectiveProfile?.tenantId ?? null;

  const isInspectReadOnly = Boolean(
    realRole === 'super_admin' && (inspectSession || inspectTenantId),
  );

  const resolvedEffectiveTenant: Tenant | null = useMemo(() => {
    if (effectiveTenant) return effectiveTenant;
    if (realRole === 'super_admin' && activeRole && activeRole !== 'super_admin') {
      return DEV_PREVIEW_TENANT;
    }
    return null;
  }, [effectiveTenant, realRole, activeRole]);

  const needsEmailVerification = Boolean(firebaseUser && !firebaseUser.emailVerified);
  const needsOnboarding = Boolean(
    (firebaseUser &&
      firebaseUser.emailVerified &&
      profileLoaded &&
      !profile &&
      !isBootstrappedSuperAdminEmail(firebaseUser.email)) ||
      (isDevPreviewSession && devPreviewParam === 'onboarding'),
  );
  const loading =
    (!authReady && !devPreviewParam) ||
    (Boolean(firebaseUser) && !profileLoaded) ||
    bootstrappingSuperAdmin;

  const value = useMemo<AuthContextValue>(
    () => ({
      firebaseUser,
      profile: effectiveProfile,
      tenant: resolvedEffectiveTenant,
      tenantId: activeTenantId,
      realRole,
      role: activeRole,
      previewRole,
      setPreviewRole,
      loading,
      needsOnboarding,
      needsEmailVerification,
      isDevPreviewSession,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      sendPasswordReset,
      resendVerificationEmail,
      refreshVerificationStatus,
      registerNewGym,
      joinExistingGym,
      claimMemberWithCode,
      switchGymWorkspace,
      claimOwnerInvite,
      inspectTenantId,
      inspectSession,
      inspectRemainingSeconds,
      isInspectReadOnly,
      setInspectTenantId,
      startInspectSession,
      stopInspectSession,
      patchDevPreviewTenant,
      resetSandboxState,
      logout,
    }),
    [
      firebaseUser,
      effectiveProfile,
      resolvedEffectiveTenant,
      activeTenantId,
      realRole,
      activeRole,
      previewRole,
      setPreviewRole,
      loading,
      needsOnboarding,
      needsEmailVerification,
      isDevPreviewSession,
      signInWithGoogle,
      signInWithEmail,
      signUpWithEmail,
      sendPasswordReset,
      resendVerificationEmail,
      refreshVerificationStatus,
      registerNewGym,
      joinExistingGym,
      claimMemberWithCode,
      switchGymWorkspace,
      claimOwnerInvite,
      inspectTenantId,
      inspectSession,
      inspectRemainingSeconds,
      isInspectReadOnly,
      setInspectTenantId,
      startInspectSession,
      stopInspectSession,
      patchDevPreviewTenant,
      resetSandboxState,
      logout,
    ],
  );

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error('useAuth must be used inside AuthProvider');
  }
  return ctx;
}
