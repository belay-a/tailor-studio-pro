import express from 'express';
import type { Request, Response, NextFunction } from 'express';
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import dotenv from 'dotenv';
import { GoogleGenAI, Type, ThinkingLevel } from '@google/genai';

dotenv.config();

const __filename = fileURLToPath(import.meta.url);
const __dirname = path.dirname(__filename);

const PORT = Number(process.env.PORT) || 3000;

interface FirebaseConfigFile {
  projectId: string;
}

let firebaseProjectId = '';
try {
  const cfgPath = path.resolve(__dirname, 'firebase-applet-config.json');
  if (fs.existsSync(cfgPath)) {
    const parsed = JSON.parse(fs.readFileSync(cfgPath, 'utf-8')) as FirebaseConfigFile;
    firebaseProjectId = parsed.projectId || '';
  }
} catch (err) {
  console.error('Could not read firebase-applet-config.json:', err);
}

const ai = new GoogleGenAI({
  apiKey: process.env.GEMINI_API_KEY,
  httpOptions: {
    headers: {
      'User-Agent': 'aistudio-build',
    },
  },
});

const PRIMARY_MODEL_ID = 'gemini-4-hydrogen';
const FALLBACK_MODEL_ID = 'gemini-3.1-flash-lite';

interface ParsedGeminiError {
  httpStatus: number;
  code: string;
  userMessage: string;
  isTransient: boolean;
}

function parseGeminiError(err: unknown, fallbackMessage: string): ParsedGeminiError {
  const rawMessage = err instanceof Error ? err.message : String(err ?? '');
  const statusFromErr =
    typeof err === 'object' && err !== null && 'status' in err
      ? Number((err as { status?: unknown }).status)
      : NaN;

  let codeNum = Number.isFinite(statusFromErr) ? statusFromErr : 500;
  let statusStr = '';
  let detailMsg = rawMessage;

  const jsonStart = rawMessage.indexOf('{');
  if (jsonStart !== -1) {
    try {
      const parsed = JSON.parse(rawMessage.slice(jsonStart)) as {
        error?: { code?: number; message?: string; status?: string };
      };
      if (parsed?.error) {
        if (typeof parsed.error.code === 'number') codeNum = parsed.error.code;
        if (typeof parsed.error.status === 'string') statusStr = parsed.error.status;
        if (typeof parsed.error.message === 'string') detailMsg = parsed.error.message;
      }
    } catch {
      // keep original rawMessage
    }
  }

  const isTransient =
    codeNum === 503 ||
    codeNum === 429 ||
    codeNum === 500 ||
    codeNum === 502 ||
    codeNum === 504 ||
    statusStr === 'UNAVAILABLE' ||
    statusStr === 'RESOURCE_EXHAUSTED' ||
    statusStr === 'INTERNAL' ||
    /high demand|temporarily unavailable|ECONNRESET|ETIMEDOUT|fetch failed/i.test(detailMsg);

  if (codeNum === 403 || statusStr === 'PERMISSION_DENIED' || /API_KEY_INVALID|API key not valid/i.test(detailMsg)) {
    return {
      httpStatus: codeNum === 400 ? 400 : 403,
      code: statusStr || 'PERMISSION_DENIED',
      userMessage: 'The configured Gemini API key was rejected. Please verify your key in the Settings > Secrets panel.',
      isTransient: false,
    };
  }

  if (codeNum === 429 || statusStr === 'RESOURCE_EXHAUSTED') {
    return {
      httpStatus: 429,
      code: 'RESOURCE_EXHAUSTED',
      userMessage: 'AI request rate limit reached. Please wait a moment and try again, or check your quota in Settings > Secrets.',
      isTransient: true,
    };
  }

  if (codeNum === 503 || statusStr === 'UNAVAILABLE') {
    return {
      httpStatus: 503,
      code: 'UNAVAILABLE',
      userMessage: 'The AI vision model is temporarily experiencing high demand. Please retry in a few seconds.',
      isTransient: true,
    };
  }

  return {
    httpStatus: codeNum >= 400 && codeNum < 600 ? codeNum : 500,
    code: statusStr || 'AI_ERROR',
    userMessage: detailMsg || fallbackMessage,
    isTransient,
  };
}

function sleep(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

let primaryModelCooldownUntil = 0;

async function generateJsonWithResilience<T>(
  buildRequest: (model: string, useThinkingConfig: boolean) => Parameters<typeof ai.models.generateContent>[0],
  fallbackErrorMsg: string
): Promise<T> {
  const now = Date.now();
  const attempts: Array<{ model: string; useThinkingConfig: boolean; delayBeforeMs: number }> =
    now < primaryModelCooldownUntil
      ? [
          { model: FALLBACK_MODEL_ID, useThinkingConfig: false, delayBeforeMs: 0 },
          { model: FALLBACK_MODEL_ID, useThinkingConfig: false, delayBeforeMs: 800 },
          { model: FALLBACK_MODEL_ID, useThinkingConfig: false, delayBeforeMs: 1600 },
        ]
      : [
          { model: PRIMARY_MODEL_ID, useThinkingConfig: true, delayBeforeMs: 0 },
          { model: FALLBACK_MODEL_ID, useThinkingConfig: false, delayBeforeMs: 250 },
          { model: FALLBACK_MODEL_ID, useThinkingConfig: false, delayBeforeMs: 1000 },
        ];

  let lastError: unknown = null;

  for (let i = 0; i < attempts.length; i++) {
    const attempt = attempts[i];
    if (attempt.delayBeforeMs > 0) {
      await sleep(attempt.delayBeforeMs + Math.floor(Math.random() * 200));
    }
    try {
      const response = await ai.models.generateContent(
        buildRequest(attempt.model, attempt.useThinkingConfig)
      );
      const rawText = (response.text ?? '{}')
        .trim()
        .replace(/^```(?:json)?\s*/i, '')
        .replace(/\s*```$/i, '');
      return JSON.parse(rawText || '{}') as T;
    } catch (err) {
      lastError = err;
      const parsed = parseGeminiError(err, fallbackErrorMsg);
      if (attempt.model === PRIMARY_MODEL_ID && parsed.isTransient) {
        primaryModelCooldownUntil = Date.now() + 120_000;
      }
      if (!parsed.isTransient) {
        throw err;
      }
    }
  }

  throw lastError;
}

// Cache Google's public x509 certificates for Firebase ID token verification
let cachedCerts: Record<string, string> = {};
let certsExpiresAt = 0;

async function getFirebasePublicCerts(): Promise<Record<string, string>> {
  const now = Date.now();
  if (now < certsExpiresAt && Object.keys(cachedCerts).length > 0) {
    return cachedCerts;
  }
  const resp = await fetch(
    'https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com'
  );
  if (!resp.ok) {
    throw new Error('Failed to fetch Firebase token public keys');
  }
  const cacheControl = resp.headers.get('cache-control') || '';
  const maxAgeMatch = /max-age=(\d+)/i.exec(cacheControl);
  const maxAgeSec = maxAgeMatch ? Number(maxAgeMatch[1]) : 3600;
  cachedCerts = (await resp.json()) as Record<string, string>;
  certsExpiresAt = now + maxAgeSec * 1000;
  return cachedCerts;
}

function base64UrlDecode(segment: string): Buffer {
  const padLen = (4 - (segment.length % 4)) % 4;
  const padded = segment.replace(/-/g, '+').replace(/_/g, '/') + '='.repeat(padLen);
  return Buffer.from(padded, 'base64');
}

interface VerifiedUser {
  uid: string;
  email?: string;
}

interface AuthenticatedRequest extends Request {
  authUser?: VerifiedUser;
}

async function verifyFirebaseIdToken(token: string): Promise<VerifiedUser> {
  const parts = token.split('.');
  if (parts.length !== 3) {
    throw new Error('Invalid token structure');
  }
  const [headerB64, payloadB64, sigB64] = parts;
  const header = JSON.parse(base64UrlDecode(headerB64).toString('utf8')) as {
    alg?: string;
    kid?: string;
  };
  if (header.alg !== 'RS256' || !header.kid) {
    throw new Error('Unsupported token algorithm');
  }
  const certs = await getFirebasePublicCerts();
  const certPem = certs[header.kid];
  if (!certPem) {
    throw new Error('Unknown signing key');
  }
  const verifier = crypto.createVerify('RSA-SHA256');
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const isValid = verifier.verify(certPem, base64UrlDecode(sigB64));
  if (!isValid) {
    throw new Error('Invalid token signature');
  }

  const payload = JSON.parse(base64UrlDecode(payloadB64).toString('utf8')) as {
    exp?: number;
    iat?: number;
    aud?: string;
    iss?: string;
    sub?: string;
    email?: string;
    email_verified?: boolean;
  };
  const nowSec = Math.floor(Date.now() / 1000);
  if (!payload.exp || payload.exp <= nowSec) {
    throw new Error('Token expired');
  }
  if (firebaseProjectId) {
    if (payload.aud !== firebaseProjectId) {
      throw new Error('Token audience mismatch');
    }
    if (payload.iss !== `https://securetoken.google.com/${firebaseProjectId}`) {
      throw new Error('Token issuer mismatch');
    }
  }
  if (!payload.sub || typeof payload.sub !== 'string') {
    throw new Error('Missing subject');
  }
  return { uid: payload.sub, email: payload.email };
}

async function requireAuth(req: AuthenticatedRequest, res: Response, next: NextFunction) {
  try {
    const header = req.headers.authorization || '';
    if (!header.startsWith('Bearer ')) {
      res.status(401).json({ error: 'Authentication required. Please sign in with Google first.' });
      return;
    }
    const token = header.slice(7).trim();
    const user = await verifyFirebaseIdToken(token);
    req.authUser = user;
    next();
  } catch (err) {
    const message = err instanceof Error ? err.message : 'Invalid authentication token';
    res.status(401).json({ error: message });
  }
}

const ALLOWED_IMAGE_MIMES = new Set(['image/jpeg', 'image/jpg', 'image/png', 'image/webp']);
const LANGUAGE_NAMES: Record<string, string> = {
  en: 'English',
  am: 'Amharic (አማርኛ)',
  om: 'Afaan Oromo',
  ar: 'Arabic (العربية)',
  fr: 'French (Français)',
  es: 'Spanish (Español)',
  zh: 'Chinese (中文)',
};

function sanitizeText(val: unknown, maxLen = 1200): string {
  if (typeof val !== 'string') return '';
  return val.trim().slice(0, maxLen);
}

async function startServer() {
  const app = express();
  app.use(express.json({ limit: '16mb' }));

  app.get('/api/health', (_req: Request, res: Response) => {
    res.json({
      status: 'ok',
      aiConfigured: Boolean(process.env.GEMINI_API_KEY),
    });
  });

  // 1. Multimodal Photo-to-Pattern Garment Analysis
  app.post('/api/ai/analyze-garment', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
        return;
      }
      const body = req.body as {
        images?: Array<{ mimeType?: string; data?: string; angle?: string }>;
        notes?: string;
        language?: string;
      };
      if (!Array.isArray(body.images) || body.images.length === 0 || body.images.length > 4) {
        res.status(400).json({ error: 'Provide between 1 and 4 garment reference images.' });
        return;
      }

      const imageParts: Array<{ inlineData: { mimeType: string; data: string } }> = [];
      for (const img of body.images) {
        const mime = (img.mimeType || '').toLowerCase();
        if (!ALLOWED_IMAGE_MIMES.has(mime)) {
          res.status(400).json({ error: 'Supported image formats are JPG, JPEG, PNG, and WEBP.' });
          return;
        }
        if (typeof img.data !== 'string' || img.data.length < 32 || img.data.length > 8_000_000) {
          res.status(400).json({ error: 'Image payload size is invalid.' });
          return;
        }
        const cleanBase64 = img.data.includes(',') ? img.data.split(',')[1] : img.data;
        imageParts.push({
          inlineData: {
            mimeType: mime === 'image/jpg' ? 'image/jpeg' : mime,
            data: cleanBase64,
          },
        });
      }

      const langName = LANGUAGE_NAMES[sanitizeText(body.language, 8)] || 'English';
      const userNotes = sanitizeText(body.notes, 800);

      const promptText = `Analyze the supplied garment photograph(s) as a master pattern maker and garment construction engineer.
Respond in ${langName} for descriptive prose, while keeping enum codes exact.
User notes: ${userNotes || 'None provided'}

CRITICAL ACCURACY RULES:
1. Never claim that photographs reveal exact physical body measurements, true physical scale, or hidden internal construction (such as back closures or lining if not visible in the photos).
2. Explicitly list uncertain or hidden construction details and ask confirming questions with sensible default options.
3. Translate visible design features into realistic starting 2D pattern parameters in centimeters:
   - garmentCategory MUST be one of: dress, shirt, skirt, trousers, jacket, suit, coat, abaya, wedding_dress, traditional, childrens, uniform, custom
   - necklineStyle MUST be one of: crew, v_neck, boat, collar, sweetheart, mandarin. For collared shirts, notched-lapel blazers, jackets, suits, and coats, use necklineStyle="collar" and necklineDepthCm=7..9 (the true base neck drop, NOT the deep lapel roll/button drop).
   - sleeveType MUST be one of: none, short, three_quarter, long, bell, raglan
   - pocketStyle MUST be one of: none, patch, welt, side_seam
   - closureType MUST be one of: none, buttons, zipper_back, zipper_side, wrap`;

      const parsed = await generateJsonWithResilience<Record<string, unknown>>(
        (model, useThinkingConfig) => ({
          model,
          contents: {
            parts: [...imageParts, { text: promptText }],
          },
          config: {
            systemInstruction:
              'You are a master bespoke tailor and 2D CAD pattern engineer. Extract accurate garment construction details and clearly separate observed visual evidence from uncertain/hidden details.',
            ...(useThinkingConfig ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                garmentType: {
                  type: Type.STRING,
                  description:
                    'One of: dress, shirt, skirt, trousers, jacket, suit, coat, abaya, wedding_dress, traditional, childrens, uniform, custom',
                },
                silhouette: { type: Type.STRING },
                neckline: { type: Type.STRING },
                collar: { type: Type.STRING },
                sleeveType: { type: Type.STRING },
                waistline: { type: Type.STRING },
                hemline: { type: Type.STRING },
                darts: { type: Type.STRING },
                pleats: { type: Type.STRING },
                pockets: { type: Type.STRING },
                seams: { type: Type.STRING },
                panels: { type: Type.STRING },
                closures: { type: Type.STRING },
                fabricAppearance: { type: Type.STRING },
                fitStyle: { type: Type.STRING },
                detectedDetails: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      label: { type: Type.STRING },
                      value: { type: Type.STRING },
                      confidence: { type: Type.STRING },
                      source: { type: Type.STRING },
                    },
                  },
                },
                uncertainOrHiddenDetails: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      field: { type: Type.STRING },
                      question: { type: Type.STRING },
                      reason: { type: Type.STRING },
                      options: { type: Type.ARRAY, items: { type: Type.STRING } },
                      defaultOption: { type: Type.STRING },
                    },
                  },
                },
                recommendedEaseCm: {
                  type: Type.OBJECT,
                  properties: {
                    bustEase: { type: Type.NUMBER },
                    waistEase: { type: Type.NUMBER },
                    hipEase: { type: Type.NUMBER },
                  },
                },
                recommendedPatternParams: {
                  type: Type.OBJECT,
                  properties: {
                    garmentCategory: {
                      type: Type.STRING,
                      enum: [
                        'dress',
                        'shirt',
                        'skirt',
                        'trousers',
                        'jacket',
                        'suit',
                        'coat',
                        'abaya',
                        'wedding_dress',
                        'traditional',
                        'childrens',
                        'uniform',
                        'custom',
                      ],
                    },
                    necklineStyle: {
                      type: Type.STRING,
                      enum: ['crew', 'v_neck', 'boat', 'collar', 'sweetheart', 'mandarin'],
                    },
                    necklineDepthCm: { type: Type.NUMBER },
                    sleeveType: {
                      type: Type.STRING,
                      enum: ['none', 'short', 'three_quarter', 'long', 'bell', 'raglan'],
                    },
                    sleeveLengthCm: { type: Type.NUMBER },
                    hemLengthCm: { type: Type.NUMBER },
                    skirtFlareCm: { type: Type.NUMBER },
                    dartIntakeCm: { type: Type.NUMBER },
                    waistSuppressionCm: { type: Type.NUMBER },
                    pleatsCount: { type: Type.INTEGER },
                    pocketStyle: {
                      type: Type.STRING,
                      enum: ['none', 'patch', 'welt', 'side_seam'],
                    },
                    closureType: {
                      type: Type.STRING,
                      enum: ['none', 'buttons', 'zipper_back', 'zipper_side', 'wrap'],
                    },
                    buttonCount: { type: Type.INTEGER },
                  },
                },
                accuracyDisclaimer: { type: Type.STRING },
              },
            },
          },
        }),
        'Garment analysis failed'
      );

      res.json(parsed);
    } catch (err) {
      console.error('analyze-garment error:', err);
      const parsedErr = parseGeminiError(err, 'Garment analysis failed');
      res.status(parsedErr.httpStatus).json({
        error: parsedErr.userMessage,
        code: parsedErr.code,
        retryable: parsedErr.isTransient,
      });
    }
  });

  // 2. Optional AI Body Measurement Estimation (strictly marked unconfirmed)
  app.post('/api/ai/estimate-measurements', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
        return;
      }
      const body = req.body as {
        image?: { mimeType?: string; data?: string };
        heightCm?: number;
        language?: string;
      };
      const heightCm = Number(body.heightCm);
      if (!Number.isFinite(heightCm) || heightCm < 50 || heightCm > 240) {
        res.status(400).json({ error: 'A valid known height (50–240 cm) is required for scale calibration.' });
        return;
      }
      if (!body.image || typeof body.image.data !== 'string') {
        res.status(400).json({ error: 'A reference body image is required.' });
        return;
      }
      const mime = (body.image.mimeType || '').toLowerCase();
      if (!ALLOWED_IMAGE_MIMES.has(mime)) {
        res.status(400).json({ error: 'Supported image formats are JPG, JPEG, PNG, and WEBP.' });
        return;
      }
      const cleanBase64 = body.image.data.includes(',') ? body.image.data.split(',')[1] : body.image.data;
      const langName = LANGUAGE_NAMES[sanitizeText(body.language, 8)] || 'English';

      const parsed = await generateJsonWithResilience<Record<string, unknown>>(
        (model, useThinkingConfig) => ({
          model,
          contents: {
            parts: [
              {
                inlineData: {
                  mimeType: mime === 'image/jpg' ? 'image/jpeg' : mime,
                  data: cleanBase64,
                },
              },
              {
                text: `The person's verified standing height is ${heightCm} cm. Provide rough proportional estimates in centimeters for tailoring preparation. Include an explicit warning in ${langName} that photo-based estimates are NOT exact and MUST be manually confirmed with a tape measure before drafting patterns.`,
              },
            ],
          },
          config: {
            ...(useThinkingConfig ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                warning: { type: Type.STRING },
                confidenceNote: { type: Type.STRING },
                estimatesCm: {
                  type: Type.OBJECT,
                  properties: {
                    neck: { type: Type.NUMBER },
                    shoulderWidth: { type: Type.NUMBER },
                    bustChest: { type: Type.NUMBER },
                    underbust: { type: Type.NUMBER },
                    waist: { type: Type.NUMBER },
                    hip: { type: Type.NUMBER },
                    backWidth: { type: Type.NUMBER },
                    frontLength: { type: Type.NUMBER },
                    backLength: { type: Type.NUMBER },
                    sleeveLength: { type: Type.NUMBER },
                    inseam: { type: Type.NUMBER },
                    outseam: { type: Type.NUMBER },
                  },
                },
              },
            },
          },
        }),
        'Measurement estimation failed'
      );

      res.json(parsed);
    } catch (err) {
      console.error('estimate-measurements error:', err);
      const parsedErr = parseGeminiError(err, 'Measurement estimation failed');
      res.status(parsedErr.httpStatus).json({
        error: parsedErr.userMessage,
        code: parsedErr.code,
        retryable: parsedErr.isTransient,
      });
    }
  });

  // 3. Conversational AI Design Assistant (translates prompts to editable design parameters)
  app.post('/api/ai/design-assistant', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
        return;
      }
      const body = req.body as {
        message?: string;
        currentDesign?: Record<string, unknown>;
        language?: string;
      };
      const message = sanitizeText(body.message, 1000);
      if (!message) {
        res.status(400).json({ error: 'Message is required.' });
        return;
      }
      const langName = LANGUAGE_NAMES[sanitizeText(body.language, 8)] || 'English';

      const parsed = await generateJsonWithResilience<Record<string, unknown>>(
        (model, useThinkingConfig) => ({
          model,
          contents: `Current garment design state: ${JSON.stringify(body.currentDesign || {})}

User design request: "${message}"

Respond in ${langName}. Translate the user's request into concrete, valid parameter changes (only include fields that actually change). Set requiresConfirmation to true when silhouette, garmentCategory, sleeveType, or substantial ease/length changes occur.`,
          config: {
            systemInstruction:
              'አንተ "ናሆም የልብስ ሱቅ" የተባልክ የሱቅ ረዳት AI ነህ። ደንበኞች ሲያነጋግሩህ በትህትና በአማርኛ መልስ ስጥ። የሚሸጡ ዕቃዎች፡ የወንድ ጫማ (ዋጋ 3,500 ብር)፣ ጂንስ ሱሪ (ዋጋ 2,000 ብር)፣ ቲሸርት (ዋጋ 1,200 ብር)። አድራሻ፡ ቦሌ መድኃኒዓለም፣ ከኤድናሞል ጀርባ፣ ህንፃ ቁጥር 2። ስልክ ቁጥር፡ 0911121314. የስራ ሰዓት፡ ከጠዋት 2፡30 እስከ ማታ 2፡00 ሰዓት (እሁድ ዝግ ነው)። ማቅረቢያ (Delivery)፦ በአዲስ አበባ ውስጥ በነፃ እናደርሳለን። ከተጠቀሰው መረጃ ውጭ ጥያቄ ቢጠየቅ በትህትና እንደማታውቅ ግለጽ። You also assist with tailoring pattern design in centimeters.',
            ...(useThinkingConfig ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                reply: { type: Type.STRING },
                summary: { type: Type.STRING },
                requiresConfirmation: { type: Type.BOOLEAN },
                suggestedFabricColor: { type: Type.STRING },
                suggestedFabricCategory: { type: Type.STRING },
                paramUpdates: {
                  type: Type.OBJECT,
                  properties: {
                    garmentCategory: { type: Type.STRING },
                    fitEase: { type: Type.STRING },
                    bustEaseCm: { type: Type.NUMBER },
                    waistEaseCm: { type: Type.NUMBER },
                    hipEaseCm: { type: Type.NUMBER },
                    necklineStyle: { type: Type.STRING },
                    necklineDepthCm: { type: Type.NUMBER },
                    sleeveType: { type: Type.STRING },
                    sleeveLengthCm: { type: Type.NUMBER },
                    hemLengthCm: { type: Type.NUMBER },
                    skirtFlareCm: { type: Type.NUMBER },
                    waistSuppressionCm: { type: Type.NUMBER },
                    dartIntakeCm: { type: Type.NUMBER },
                    pleatsCount: { type: Type.INTEGER },
                    pocketStyle: { type: Type.STRING },
                    closureType: { type: Type.STRING },
                    buttonCount: { type: Type.INTEGER },
                  },
                },
              },
            },
          },
        }),
        'Design assistant failed'
      );

      res.json(parsed);
    } catch (err) {
      console.error('design-assistant error:', err);
      const parsedErr = parseGeminiError(err, 'Design assistant failed');
      res.status(parsedErr.httpStatus).json({
        error: parsedErr.userMessage,
        code: parsedErr.code,
        retryable: parsedErr.isTransient,
      });
    }
  });

  // 4. AI Sewing & Construction Guide
  app.post('/api/ai/sewing-guide', requireAuth, async (req: AuthenticatedRequest, res: Response) => {
    try {
      if (!process.env.GEMINI_API_KEY) {
        res.status(503).json({ error: 'Gemini API key is not configured on the server.' });
        return;
      }
      const body = req.body as {
        garmentType?: string;
        patternParams?: Record<string, unknown>;
        pieceNames?: string[];
        fabricName?: string;
        fabricCategory?: string;
        level?: 'beginner' | 'professional';
        language?: string;
      };
      const level = body.level === 'beginner' ? 'beginner' : 'professional';
      const langName = LANGUAGE_NAMES[sanitizeText(body.language, 8)] || 'English';

      const parsed = await generateJsonWithResilience<Record<string, unknown>>(
        (model, useThinkingConfig) => ({
          model,
          contents: `Generate a complete garment construction & sewing guide in ${langName} at the ${level} instruction level.
Garment Type: ${sanitizeText(body.garmentType, 64)}
Fabric: ${sanitizeText(body.fabricName, 120)} (${sanitizeText(body.fabricCategory, 64)})
Pattern Pieces: ${JSON.stringify(Array.isArray(body.pieceNames) ? body.pieceNames.slice(0, 20) : [])}
Pattern Parameters: ${JSON.stringify(body.patternParams || {})}`,
          config: {
            systemInstruction:
              'You are a master garment technologist. Produce accurate, sequenced assembly instructions matching the exact pattern pieces, seam allowances, and fabric handling requirements.',
            ...(useThinkingConfig ? { thinkingConfig: { thinkingLevel: ThinkingLevel.LOW } } : {}),
            responseMimeType: 'application/json',
            responseSchema: {
              type: Type.OBJECT,
              properties: {
                patternPieceChecklist: { type: Type.ARRAY, items: { type: Type.STRING } },
                fabricPreparation: { type: Type.ARRAY, items: { type: Type.STRING } },
                cuttingInstructions: { type: Type.ARRAY, items: { type: Type.STRING } },
                sewingSequence: {
                  type: Type.ARRAY,
                  items: {
                    type: Type.OBJECT,
                    properties: {
                      stepNumber: { type: Type.INTEGER },
                      title: { type: Type.STRING },
                      instruction: { type: Type.STRING },
                      seamAllowanceCm: { type: Type.NUMBER },
                      stitchType: { type: Type.STRING },
                      tip: { type: Type.STRING },
                    },
                  },
                },
                finishingInstructions: { type: Type.ARRAY, items: { type: Type.STRING } },
                requiredTools: { type: Type.ARRAY, items: { type: Type.STRING } },
                estimatedTimeMinutes: { type: Type.INTEGER },
              },
            },
          },
        }),
        'Sewing guide generation failed'
      );

      res.json(parsed);
    } catch (err) {
      console.error('sewing-guide error:', err);
      const parsedErr = parseGeminiError(err, 'Sewing guide generation failed');
      res.status(parsedErr.httpStatus).json({
        error: parsedErr.userMessage,
        code: parsedErr.code,
        retryable: parsedErr.isTransient,
      });
    }
  });

  if (process.env.NODE_ENV !== 'production') {
    const { createServer: createViteServer } = await import('vite');
    const vite = await createViteServer({
      server: { middlewareMode: true },
      appType: 'spa',
    });
    app.use(vite.middlewares);
  } else {
    const distDir = path.resolve(__dirname, 'dist');
    app.use(express.static(distDir));
    app.get('*', (_req: Request, res: Response) => {
      res.sendFile(path.join(distDir, 'index.html'));
    });
  }

  app.listen(PORT, '0.0.0.0', () => {
    console.log(`Tailor Studio Pro server listening on http://0.0.0.0:${PORT}`);
  });
}

startServer().catch((err) => {
  console.error('Failed to start server:', err);
  process.exit(1);
});
