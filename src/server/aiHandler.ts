import { GoogleGenAI, Type } from '@google/genai';
import { Timestamp, type Firestore } from 'firebase-admin/firestore';
import {
  STARTER_PLAN_LIMITS,
  type GeneratedWorkoutPlan,
  type Tenant,
} from '../types/schema.js';
import {
  buildCoachPrompt,
  GeneratedWorkoutPlanSchema,
  GeneratePlanRequestSchema,
  sanitizePlanForFirestore,
} from '../utils/aiCoach.js';
import {
  canCreateAiWorkoutPlan,
  hasProFeatureAccess,
  isTenantAccessBlocked,
} from '../utils/tenant.js';
import {
  authenticateRequest,
  getAdminDb,
  type AuthenticatedUser,
} from './firebaseAdmin.js';
import { assertNotInspectReadOnly } from './inspectGuard.js';
import {
  buildRateLimitExceededResponse,
  enforceRateLimit,
  RATE_LIMIT_POLICIES,
  type DistributedRateLimitStore,
} from './rateLimit.js';

export interface AiGenerateDeps {
  db?: Firestore;
  authenticate?: (authHeader: string | string[] | undefined) => Promise<AuthenticatedUser>;
  generatePlanFn?: (prompt: string) => Promise<GeneratedWorkoutPlan>;
  now?: () => Date;
}

const workoutPlanResponseSchema = {
  type: Type.OBJECT,
  properties: {
    planTitle: { type: Type.STRING },
    dailyCalories: { type: Type.INTEGER },
    macros: {
      type: Type.OBJECT,
      properties: {
        proteinG: { type: Type.INTEGER },
        carbsG: { type: Type.INTEGER },
        fatsG: { type: Type.INTEGER },
      },
      required: ['proteinG', 'carbsG', 'fatsG'],
    },
    workoutDays: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          dayLabel: { type: Type.STRING },
          focus: { type: Type.STRING },
          exercises: {
            type: Type.ARRAY,
            items: {
              type: Type.OBJECT,
              properties: {
                name: { type: Type.STRING },
                sets: { type: Type.STRING },
                reps: { type: Type.STRING },
                rest: { type: Type.STRING },
                notes: { type: Type.STRING },
              },
              required: ['name', 'sets', 'reps', 'rest', 'notes'],
            },
          },
        },
        required: ['dayLabel', 'focus', 'exercises'],
      },
    },
    dietMeals: {
      type: Type.ARRAY,
      items: {
        type: Type.OBJECT,
        properties: {
          mealTime: { type: Type.STRING },
          title: { type: Type.STRING },
          items: {
            type: Type.ARRAY,
            items: { type: Type.STRING },
          },
          calories: { type: Type.INTEGER },
        },
        required: ['mealTime', 'title', 'items', 'calories'],
      },
    },
    coachTips: {
      type: Type.ARRAY,
      items: { type: Type.STRING },
    },
  },
  required: [
    'planTitle',
    'dailyCalories',
    'macros',
    'workoutDays',
    'dietMeals',
    'coachTips',
  ],
};

export function createGeminiClient(): GoogleGenAI | null {
  const apiKey = process.env.GEMINI_API_KEY?.trim();
  if (!apiKey || apiKey === 'YOUR_GEMINI_API_KEY') {
    return null;
  }
  return new GoogleGenAI({
    apiKey,
    httpOptions: {
      headers: {
        'User-Agent': 'aistudio-build',
      },
    },
  });
}

function extractFriendlyGeminiError(err: unknown): string {
  const raw = err instanceof Error ? err.message : String(err);
  try {
    const parsed = JSON.parse(raw) as { error?: { message?: string; code?: number } };
    if (parsed?.error?.message) {
      return parsed.error.message;
    }
  } catch {
    // Plain text message
  }
  return raw || 'Failed to generate workout plan.';
}

export async function handleGenerateAiPlan(
  params: {
    authHeader: string | string[] | undefined;
    inspectSessionId?: string | string[];
    body: unknown;
    ip?: string;
    rateLimitStore?: DistributedRateLimitStore;
  },
  deps?: AiGenerateDeps,
): Promise<{ status: number; headers?: Record<string, string>; body: unknown }> {
  const inspectErr = assertNotInspectReadOnly({ inspectSessionId: params.inspectSessionId });
  if (inspectErr) return inspectErr;

  let actor: AuthenticatedUser;
  try {
    const authFn = deps?.authenticate ?? authenticateRequest;
    actor = await authFn(params.authHeader);
  } catch (err) {
    const status = (err as Error & { statusCode?: number }).statusCode || 401;
    return {
      status,
      body: { error: err instanceof Error ? err.message : 'Authentication required.' },
    };
  }

  if (actor.role !== 'owner' && actor.role !== 'trainer' && actor.role !== 'super_admin') {
    return {
      status: 403,
      body: { error: 'Only gym owners and trainers can generate training plans.' },
    };
  }

  const db = deps?.db ?? getAdminDb();
  const now = (deps?.now ?? (() => new Date()))();
  const monthKey = `${now.getUTCFullYear()}-${String(now.getUTCMonth() + 1).padStart(2, '0')}`;

  const rateLimit = await enforceRateLimit({
    policy: RATE_LIMIT_POLICIES.aiGenerate,
    userId: actor.uid,
    ip: params.ip,
    db,
    store: params.rateLimitStore,
    nowMs: now.getTime(),
  });
  if (!rateLimit.allowed) {
    return buildRateLimitExceededResponse(rateLimit, 'Too many AI plan generation requests');
  }

  if (actor.role !== 'super_admin' && !actor.tenantId) {
    return {
      status: 403,
      body: { error: 'No gym workspace is linked to your account.' },
    };
  }

  let tenant: Tenant | null = null;
  let isStarterChecked = false;
  if (actor.tenantId && actor.role !== 'super_admin') {
    const tenantSnap = await db.collection('tenants').doc(actor.tenantId).get();
    if (!tenantSnap.exists) {
      return { status: 403, body: { error: 'Assigned gym workspace not found.' } };
    }
    tenant = tenantSnap.data() as Tenant;
    const access = isTenantAccessBlocked(tenant, now);
    if (access.blocked) {
      return {
        status: 403,
        body: {
          error:
            access.reason === 'admin_suspended'
              ? 'Gym account is suspended by platform administrator.'
              : 'Your Fixia GMS trial or subscription has expired. Workspace is in read-only mode.',
        },
      };
    }

    if (!hasProFeatureAccess(tenant, 'aiCoach')) {
      return {
        status: 403,
        body: { error: 'AI Workout & Diet Coach is disabled for this gym plan.' },
      };
    }

    if (tenant.saasPlan === 'starter') {
      isStarterChecked = true;
      const usageRef = db
        .collection('tenants')
        .doc(actor.tenantId)
        .collection('aiMonthlyUsage')
        .doc(monthKey);
      const workoutsSnap = await db
        .collection('tenants')
        .doc(actor.tenantId)
        .collection('workouts')
        .select('createdAt')
        .get();
      const workoutEntries = workoutsSnap.docs.map((doc) => ({
        createdAt: doc.data().createdAt as string,
      }));
      const quota = canCreateAiWorkoutPlan(tenant, workoutEntries, now);
      if (!quota.allowed) {
        return {
          status: 403,
          body: {
            error:
              quota.reason ||
              `Starter plan limit reached (${STARTER_PLAN_LIMITS.maxMonthlyAiPlans} AI plans/month). Upgrade to Pro for unlimited plans.`,
          },
        };
      }

      const parsedRequestCheck = GeneratePlanRequestSchema.safeParse(params.body);
      if (!parsedRequestCheck.success) {
        return {
          status: 400,
          body: {
            error: parsedRequestCheck.error.issues[0]?.message || 'Invalid workout generation input.',
          },
        };
      }
      if (!deps?.generatePlanFn && !createGeminiClient()) {
        return {
          status: 503,
          body: { error: 'AI Coach service is not configured on the server yet.' },
        };
      }

      // Reserve quota atomically BEFORE invoking Gemini to prevent concurrent TOCTOU bypass
      const reserved = await db.runTransaction(async (tx) => {
        const snap = await tx.get(usageRef);
        const currentCount = snap.exists
          ? Number((snap.data() as { generatedCount?: number }).generatedCount ?? 0)
          : 0;
        if (currentCount >= STARTER_PLAN_LIMITS.maxMonthlyAiPlans) {
          return false;
        }
        tx.set(usageRef, {
          tenantId: actor.tenantId,
          monthKey,
          generatedCount: currentCount + 1,
          updatedAt: Timestamp.fromDate(now),
        });
        return true;
      });

      if (!reserved) {
        return {
          status: 403,
          body: {
            error: `Starter plan limit reached (${STARTER_PLAN_LIMITS.maxMonthlyAiPlans} AI plans/month). Upgrade to Pro for unlimited plans.`,
          },
        };
      }
    }
  }

  const parsedRequest = GeneratePlanRequestSchema.safeParse(params.body);
  if (!parsedRequest.success) {
    return {
      status: 400,
      body: {
        error: 'Invalid plan generation request payload.',
        details: parsedRequest.error.flatten(),
      },
    };
  }

  const prompt = buildCoachPrompt(parsedRequest.data);

  try {
    let generatedPlan: GeneratedWorkoutPlan;
    if (deps?.generatePlanFn) {
      generatedPlan = await deps.generatePlanFn(prompt);
    } else {
      const ai = createGeminiClient();
      if (!ai) {
        return {
          status: 503,
          body: { error: 'AI Coach service is not configured on the server yet.' },
        };
      }

      const requestConfig = {
        systemInstruction:
          'You are a certified strength & conditioning specialist and clinical sports nutritionist for a modern fitness club. Output strictly valid JSON matching the requested schema. Tailor exercises safely around reported injuries and honor cultural dietary preferences accurately.',
        temperature: 0.4,
        responseMimeType: 'application/json',
        responseSchema: workoutPlanResponseSchema,
      };

      const candidateModels = [
        'gemini-3.8-flash',
        'gemini-3.1-flash-lite',
        'gemini-4-hydrogen',
      ] as const;

      let response: Awaited<ReturnType<typeof ai.models.generateContent>> | null = null;
      let lastErr: unknown = null;

      for (const modelName of candidateModels) {
        try {
          response = await ai.models.generateContent({
            model: modelName,
            contents: prompt,
            config: requestConfig,
          });
          break;
        } catch (err) {
          lastErr = err;
          const msg = err instanceof Error ? err.message : String(err);
          const isRetryable =
            msg.includes('404') ||
            msg.includes('NOT_FOUND') ||
            msg.includes('503') ||
            msg.includes('UNAVAILABLE');
          if (!isRetryable) {
            throw err;
          }
        }
      }

      if (!response) {
        throw lastErr ?? new Error('AI Coach models are temporarily unavailable.');
      }

      const rawText = response.text?.trim();
      if (!rawText) {
        return {
          status: 502,
          body: { error: 'AI Coach returned an empty response. Please try again.' },
        };
      }

      let rawJson: unknown;
      try {
        rawJson = JSON.parse(rawText);
      } catch {
        return {
          status: 502,
          body: { error: 'AI Coach returned malformed output. Please try again.' },
        };
      }

      const validatedPlan = GeneratedWorkoutPlanSchema.safeParse(rawJson);
      if (!validatedPlan.success) {
        return {
          status: 502,
          body: { error: 'Generated plan did not match expected format. Please retry.' },
        };
      }
      generatedPlan = validatedPlan.data;
    }

    if (actor.tenantId && actor.role !== 'super_admin' && !isStarterChecked) {
      // Non-starter tenants still track monthly usage; starter tenants already reserved atomically above
      const usageRef = db
        .collection('tenants')
        .doc(actor.tenantId)
        .collection('aiMonthlyUsage')
        .doc(monthKey);
      await db.runTransaction(async (tx) => {
        const snap = await tx.get(usageRef);
        const currentCount = snap.exists
          ? Number((snap.data() as { generatedCount?: number }).generatedCount ?? 0)
          : 0;
        tx.set(usageRef, {
          tenantId: actor.tenantId,
          monthKey,
          generatedCount: currentCount + 1,
          updatedAt: Timestamp.fromDate(now),
        });
      });
    }

    return {
      status: 200,
      body: sanitizePlanForFirestore(generatedPlan),
    };
  } catch (err) {
    console.error('AI Coach generation failed:', err);
    return {
      status: 502,
      body: { error: extractFriendlyGeminiError(err) },
    };
  }
}
