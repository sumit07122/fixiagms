import { GoogleGenAI, Type } from '@google/genai';
import type { Tenant } from '../types/schema.js';
import {
  buildCoachPrompt,
  GeneratedWorkoutPlanSchema,
  GeneratePlanRequestSchema,
  sanitizePlanForFirestore,
} from '../utils/aiCoach.js';
import { SlidingWindowRateLimiter } from '../utils/securityHelpers.js';
import { canCreateAiWorkoutPlan, isTenantAccessBlocked } from '../utils/tenant.js';
import { authenticateRequest, getAdminDb } from './firebaseAdmin.js';

const aiRateLimiter = new SlidingWindowRateLimiter(12, 60_000);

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

export async function handleGenerateAiPlan(params: {
  authHeader: string | string[] | undefined;
  body: unknown;
}): Promise<{ status: number; body: unknown }> {
  let actor;
  try {
    actor = await authenticateRequest(params.authHeader);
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

  const rateLimit = aiRateLimiter.check(actor.uid);
  if (!rateLimit.allowed) {
    return {
      status: 429,
      body: {
        error: `Too many requests. Please retry in ${rateLimit.retryAfterSec}s.`,
      },
    };
  }

  if (actor.role !== 'super_admin' && !actor.tenantId) {
    return {
      status: 403,
      body: { error: 'No gym workspace is linked to your account.' },
    };
  }

  if (actor.tenantId && actor.role !== 'super_admin') {
    const db = getAdminDb();
    const tenantSnap = await db.collection('tenants').doc(actor.tenantId).get();
    if (!tenantSnap.exists) {
      return { status: 403, body: { error: 'Assigned gym workspace not found.' } };
    }
    const tenant = tenantSnap.data() as Tenant;
    const access = isTenantAccessBlocked(tenant);
    if (access.blocked) {
      return {
        status: 403,
        body: {
          error:
            access.reason === 'admin_suspended'
              ? 'Gym account is suspended by platform administrator.'
              : 'Your Fixia GMS trial or subscription has expired. Please renew to generate new plans.',
        },
      };
    }

    if (tenant.saasPlan === 'starter') {
      const workoutsSnap = await db
        .collection('tenants')
        .doc(actor.tenantId)
        .collection('workouts')
        .select('createdAt')
        .get();
      const workoutEntries = workoutsSnap.docs.map((doc) => ({
        createdAt: doc.data().createdAt as string,
      }));
      const quota = canCreateAiWorkoutPlan(tenant, workoutEntries);
      if (!quota.allowed) {
        return {
          status: 403,
          body: { error: quota.reason || 'Workout plan limit reached for your current plan.' },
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

  const ai = createGeminiClient();
  if (!ai) {
    return {
      status: 503,
      body: { error: 'AI Coach service is not configured on the server yet.' },
    };
  }

  const prompt = buildCoachPrompt(parsedRequest.data);

  try {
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

    return {
      status: 200,
      body: sanitizePlanForFirestore(validatedPlan.data),
    };
  } catch (err) {
    console.error('AI Coach generation failed:', err);
    return {
      status: 502,
      body: { error: extractFriendlyGeminiError(err) },
    };
  }
}
