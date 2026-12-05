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
  SAAS_FLAT_PRICING_INR,
  SCHEMA_LIMITS,
  type CurrencyCode,
  type SaasPlan,
  type Tenant,
  type UserProfile,
  type UserRole,
} from '../types/schema';
import {
  buildSampleSeedPlans,
  isBootstrappedSuperAdminEmail,
  isValidFirestoreId,
  normalizeGymCodeInput,
  slugifyGymName,
  validateNewGymInput,
} from '../utils/tenant';
import {
  buildMemberPhoneLookupKey,
  formatLocalDateIso,
  normalizeEmail,
} from '../utils/gymOperations';

export interface RegisterGymInput {
  name: string;
  city: string;
  currency: CurrencyCode;
}

export interface JoinGymInput {
  gymCode: string;
  role: 'trainer' | 'member';
  phone?: string;
  inviteCode?: string;
}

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
  signInWithGoogle: () => Promise<void>;
  signInWithEmail: (email: string, password: string) => Promise<void>;
  signUpWithEmail: (name: string, email: string, password: string) => Promise<void>;
  sendPasswordReset: (email: string) => Promise<void>;
  resendVerificationEmail: () => Promise<void>;
  refreshVerificationStatus: () => Promise<boolean>;
  registerNewGym: (input: RegisterGymInput) => Promise<Tenant>;
  joinExistingGym: (input: JoinGymInput) => Promise<Tenant>;
  claimOwnerInvite: (claimCode: string) => Promise<{ tenantId: string; tenantName: string }>;
  inspectTenantId: string | null;
  setInspectTenantId: (tenantId: string | null) => void;
  patchDevPreviewTenant: (patch: Partial<Tenant>) => void;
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
  createdAt: '2026-12-01T00:00:00.000Z',
};

interface DevPreviewConfig {
  role: UserRole | 'onboarding' | null;
  saasPlan?: SaasPlan;
  suspended?: boolean;
}

function readDevPreviewConfig(): DevPreviewConfig {
  if (!import.meta.env.DEV || typeof window === 'undefined') {
    return { role: null };
  }
  const params = new URLSearchParams(window.location.search);
  const rawParam = params.get('preview');
  if (rawParam === 'none' || rawParam === 'clear') {
    sessionStorage.removeItem('fixia_dev_preview_role');
    return { role: null };
  }
  const value = rawParam || sessionStorage.getItem('fixia_dev_preview_role');
  const role =
    value === 'super_admin' ||
    value === 'owner' ||
    value === 'manager' ||
    value === 'receptionist' ||
    value === 'trainer' ||
    value === 'member' ||
    value === 'onboarding'
      ? value
      : null;

  if (rawParam && role) {
    sessionStorage.setItem('fixia_dev_preview_role', role);
  }

  const planParam = params.get('plan');
  const saasPlan: SaasPlan | undefined =
    planParam === 'starter' || planParam === 'pro' ? planParam : undefined;

  const suspended = params.get('suspended') === '1';

  return { role, saasPlan, suspended };
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [profile, setProfile] = useState<UserProfile | null>(null);
  const [profileLoaded, setProfileLoaded] = useState(false);
  const [bootstrappingSuperAdmin, setBootstrappingSuperAdmin] = useState(false);
  const [tenant, setTenant] = useState<Tenant | null>(null);
  const [devPreviewTenantPatch, setDevPreviewTenantPatch] = useState<Partial<Tenant>>({});
  const [previewRole, setPreviewRoleState] = useState<UserRole | null>(null);
  const [inspectTenantId, setInspectTenantIdState] = useState<string | null>(() => {
    if (typeof window === 'undefined') return null;
    return sessionStorage.getItem('fixia_inspect_tenant_id');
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

  // Auto-bootstrap Super Admin account on verified sign-in
  useEffect(() => {
    if (!firebaseUser || !firebaseUser.emailVerified || !profileLoaded) {
      return;
    }
    if (!isBootstrappedSuperAdminEmail(firebaseUser.email)) {
      return;
    }
    if (profile?.role === 'super_admin') {
      return;
    }
    if (bootstrappedUidRef.current === firebaseUser.uid) {
      return;
    }

    bootstrappedUidRef.current = firebaseUser.uid;
    setBootstrappingSuperAdmin(true);

    const displayName = (
      firebaseUser.displayName ||
      firebaseUser.email?.split('@')[0] ||
      'Platform Admin'
    ).slice(0, SCHEMA_LIMITS.userNameMaxLength);

    const userRef = doc(db, 'users', firebaseUser.uid);
    const task = profile
      ? updateDoc(userRef, { role: 'super_admin', tenantId: null })
      : setDoc(userRef, {
          uid: firebaseUser.uid,
          name: displayName,
          email: firebaseUser.email,
          role: 'super_admin',
          tenantId: null,
          createdAt: serverTimestamp(),
        });

    task
      .catch((error) => {
        bootstrappedUidRef.current = null;
        handleFirestoreError(error, OperationType.WRITE, `users/${firebaseUser.uid}`);
      })
      .finally(() => {
        setBootstrappingSuperAdmin(false);
      });
  }, [firebaseUser, profileLoaded, profile]);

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

  const signInWithGoogle = useCallback(async () => {
    await signInWithPopup(auth, googleProvider);
  }, []);

  const signInWithEmail = useCallback(async (email: string, password: string) => {
    await signInWithEmailAndPassword(auth, email.trim(), password);
  }, []);

  const signUpWithEmail = useCallback(
    async (name: string, email: string, password: string) => {
      const trimmedName = name.trim().slice(0, SCHEMA_LIMITS.userNameMaxLength);
      const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
      if (trimmedName) {
        await updateProfile(cred.user, { displayName: trimmedName });
      }
      await sendEmailVerification(cred.user);
      setFirebaseUser({ ...cred.user });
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
    setFirebaseUser({ ...auth.currentUser });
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

      const batch = writeBatch(db);
      const tenantRef = doc(db, 'tenants', tenantId);
      const slugRef = doc(db, 'tenantSlugs', finalSlug);
      const userRef = doc(db, 'users', currentUser.uid);

      const trialEndMs =
        Date.now() + SAAS_FLAT_PRICING_INR.trialDays * 24 * 60 * 60 * 1000;

      const tenantPayload = {
        name: cleanName,
        slug: finalSlug,
        city: cleanCity,
        currency: input.currency,
        saasPlan: 'all_in_one' as const,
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
      batch.set(userRef, {
        uid: currentUser.uid,
        name: displayName,
        email: currentUser.email,
        role: 'owner',
        tenantId,
        createdAt: serverTimestamp(),
      });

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
        saasPlan: 'all_in_one',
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

  const joinExistingGym = useCallback(async (input: JoinGymInput): Promise<Tenant> => {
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
          tx.set(doc(db, 'users', currentUser.uid), {
            uid: currentUser.uid,
            name: displayName,
            email: currentUser.email,
            role: codeData.role || 'trainer',
            tenantId: codeData.tenantId,
            memberId: null,
            trainerInviteCode: inviteCode,
            createdAt: serverTimestamp(),
          });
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

    if (matchedMemberId) {
      batch.set(userRef, {
        uid: currentUser.uid,
        name: displayName,
        email: currentUser.email,
        role: 'member',
        tenantId: resolvedTenantId,
        memberId: matchedMemberId,
        createdAt: serverTimestamp(),
      });

      if (!matchedViaAlreadyClaimed) {
        batch.update(doc(db, 'tenants', resolvedTenantId, 'members', matchedMemberId), {
          uid: currentUser.uid,
        });
      }
    } else {
      // Walked in cold: auto-create a pending member profile awaiting front-desk plan activation
      const todayIso = formatLocalDateIso();
      const cleanPhone = input.phone?.trim().slice(0, 30) || null;

      batch.set(userRef, {
        uid: currentUser.uid,
        name: displayName,
        email: currentUser.email,
        role: 'member',
        tenantId: resolvedTenantId,
        memberId: currentUser.uid,
        createdAt: serverTimestamp(),
      });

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
  }, []);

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
      }
    }
  }, []);

  const logout = useCallback(async () => {
    setPreviewRoleState(null);
    setInspectTenantId(null);
    if (auth.currentUser) {
      await signOut(auth);
    }
    if (isDevPreviewSession && typeof window !== 'undefined') {
      window.history.replaceState({}, '', '/');
      window.location.reload();
    }
  }, [isDevPreviewSession, setInspectTenantId]);

  const effectiveProfile: UserProfile | null = useMemo(() => {
    if (profile) return profile;
    if (isDevPreviewSession && devPreviewParam && devPreviewParam !== 'onboarding') {
      return {
        uid: 'dev-preview-user',
        name: 'Aarav Mehta',
        email: 'aarav@ironforge.in',
        role: devPreviewParam,
        tenantId: DEV_PREVIEW_TENANT.id,
        memberId: devPreviewParam === 'member' ? 'mem_rohan' : null,
        createdAt: '2026-12-01T00:00:00.000Z',
      };
    }
    return null;
  }, [profile, isDevPreviewSession, devPreviewParam]);

  const patchDevPreviewTenant = useCallback((patch: Partial<Tenant>) => {
    setDevPreviewTenantPatch((prev) => ({ ...prev, ...patch }));
  }, []);

  const effectiveTenant: Tenant | null = useMemo(() => {
    if (tenant) return tenant;
    if (isDevPreviewSession && devPreviewParam && devPreviewParam !== 'onboarding') {
      return {
        ...DEV_PREVIEW_TENANT,
        ...(devPreviewConfig.saasPlan ? { saasPlan: devPreviewConfig.saasPlan } : {}),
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
    devPreviewTenantPatch,
  ]);

  const realRole: UserRole | null = effectiveProfile?.role ?? null;
  const setPreviewRole = useCallback(
    (nextRole: UserRole | null) => {
      if (!(import.meta.env.DEV || realRole === 'super_admin')) {
        return;
      }
      setPreviewRoleState(nextRole);
    },
    [realRole],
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
      claimOwnerInvite,
      inspectTenantId,
      setInspectTenantId,
      patchDevPreviewTenant,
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
      claimOwnerInvite,
      inspectTenantId,
      setInspectTenantId,
      patchDevPreviewTenant,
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
