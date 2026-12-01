import 'dotenv/config';
import fs from 'node:fs';
import path from 'node:path';
import express from 'express';
import { GoogleGenAI, Type } from '@google/genai';
import {
  buildCoachPrompt,
  GeneratedWorkoutPlanSchema,
  GeneratePlanRequestSchema,
  sanitizePlanForFirestore,
} from './src/utils/aiCoach.ts';

const PORT = Number(process.env.PORT || 3000);
const isProduction = process.env.NODE_ENV === 'production';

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

function createGeminiClient(): GoogleGenAI | null {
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
    // Raw message is already plain text.
  }
  return raw || 'Failed to generate plan with Gemini.';
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '256kb' }));

  app.get('/api/health', (_req, res) => {
    res.json({
      ok: true,
      geminiConfigured: Boolean(createGeminiClient()),
    });
  });

  app.post('/api/ai/generate-plan', async (req, res) => {
    const parsedRequest = GeneratePlanRequestSchema.safeParse(req.body);
    if (!parsedRequest.success) {
      return res.status(400).json({
        error: 'Invalid workout request details.',
        details: parsedRequest.error.issues.map((issue) => ({
          path: issue.path.join('.'),
          message: issue.message,
        })),
      });
    }

    const ai = createGeminiClient();
    if (!ai) {
      return res.status(503).json({
        error:
          'Server-side GEMINI_API_KEY is not configured. Add GEMINI_API_KEY to your server environment to enable live AI plan generation.',
      });
    }

    const input = parsedRequest.data;
    const prompt = buildCoachPrompt(input);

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
        throw lastErr ?? new Error('All Gemini Flash models are temporarily unavailable.');
      }

      const rawText = response.text?.trim();
      if (!rawText) {
        return res.status(502).json({
          error: 'Gemini returned an empty response. Please try generating again.',
        });
      }

      let rawJson: unknown;
      try {
        rawJson = JSON.parse(rawText);
      } catch {
        return res.status(502).json({
          error: 'Gemini returned malformed JSON. Please try generating again.',
        });
      }

      const validatedPlan = GeneratedWorkoutPlanSchema.safeParse(rawJson);
      if (!validatedPlan.success) {
        return res.status(502).json({
          error: 'Generated plan did not match the expected workout schema. Please retry.',
        });
      }

      return res.status(200).json(sanitizePlanForFirestore(validatedPlan.data));
    } catch (err) {
      console.error('Gemini /api/ai/generate-plan failed:', err);
      return res.status(502).json({ error: extractFriendlyGeminiError(err) });
    }
  });

  if (!isProduction) {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: {
        middlewareMode: true,
        hmr: process.env.DISABLE_HMR !== 'true',
      },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(process.cwd(), 'dist');
    app.use(express.static(distDir));
    app.get('*', (req, res, next) => {
      if (req.path.startsWith('/api/')) {
        return next();
      }
      const indexFile = path.join(distDir, 'index.html');
      if (fs.existsSync(indexFile)) {
        return res.sendFile(indexFile);
      }
      return res.status(404).send('Build output not found.');
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`FIXIA GymOS server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Fatal server startup error:', err);
  process.exit(1);
});
