/**
 * FS-004 — OpenAPI 3.1 spec generated directly from the route Zod v4 schemas.
 *
 * Exposed at GET /api/v1/openapi.json and /api/openapi.json (no auth — public contract).
 * Uses Zod v4's built-in `z.toJSONSchema()` (JSON Schema Draft 2020-12, native to OpenAPI 3.1)
 * so spec generation never depends on import-order prototype monkey-patching.
 */
import { Router } from 'express';
import { z } from 'zod';
import { renderBodySchema } from './render.js';

export const openapiRouter = Router();

let cachedSpec: any | null = null;

function toSchema(schema: z.ZodType): Record<string, unknown> {
  const js = z.toJSONSchema(schema, { unrepresentable: 'any' }) as Record<string, unknown>;
  delete js.$schema;
  return js;
}

function buildSpec(): any {
  if (cachedSpec) return cachedSpec;

  const errorEnvelopeSchema = toSchema(
    z.object({
      ok: z.literal(false),
      code: z.string(),
      message: z.string(),
      hint: z.string().optional(),
      requestId: z.string().optional(),
      details: z.record(z.string(), z.unknown()).optional(),
    }),
  );

  const healthSummarySchema = toSchema(
    z.object({
      ok: z.literal(true),
      version: z.string(),
      uptimeSec: z.number(),
    }),
  );

  const renderRequestSchema = toSchema(renderBodySchema);

  const renderResponseSchema = toSchema(
    z.object({
      ok: z.literal(true),
      jobId: z.string(),
      durationSec: z.number(),
      telemetry: z.record(z.string(), z.unknown()),
      provenance: z.record(z.string(), z.unknown()),
      audioUrl: z.string(),
    }),
  );

  const phonemizeRequestSchema = toSchema(
    z.object({
      text: z.string().min(1).max(10_000),
      language: z.string().min(2).max(16).optional(),
      notes: z
        .array(
          z.object({
            id: z.string().optional(),
            startSec: z.number(),
            durationSec: z.number(),
            midi: z.number(),
          }),
        )
        .optional(),
    }),
  );

  const errorRef = { $ref: '#/components/schemas/ErrorEnvelope' };
  const errContent = { content: { 'application/json': { schema: errorRef } } };

  const paths: Record<string, unknown> = {
    '/livez': {
      get: {
        summary: 'Liveness probe (open)',
        tags: ['health'],
        responses: { '200': { description: 'Process is alive' } },
      },
    },
    '/readyz': {
      get: {
        summary: 'Readiness probe (open)',
        tags: ['health'],
        responses: {
          '200': { description: 'Ready' },
          '503': { description: 'Not ready' },
        },
      },
    },
    '/api/v1/health': {
      get: {
        summary: 'Server liveness summary (open)',
        tags: ['health'],
        responses: {
          '200': {
            description: 'Server is alive',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/HealthSummary' } } },
          },
        },
      },
    },
    '/api/v1/presets': {
      get: {
        summary: 'List bundled voice presets (open)',
        tags: ['presets'],
        responses: { '200': { description: 'Voice preset catalog' } },
      },
    },
    '/api/v1/phonemize': {
      post: {
        summary: 'Convert lyrics text into ARPAbet PhonemeEvents',
        tags: ['phonemize'],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/PhonemizeRequest' } } },
        },
        responses: {
          '200': { description: 'Phoneme events + warnings' },
          '400': { description: 'Validation failure', ...errContent },
          '401': { description: 'Missing/invalid auth', ...errContent },
        },
      },
    },
    '/api/v1/render': {
      post: {
        summary: 'Render a VocalScore to WAV (auto-save to `last` slot)',
        tags: ['render'],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/RenderBody' } } },
        },
        responses: {
          '200': {
            description: 'Render succeeded',
            content: { 'application/json': { schema: { $ref: '#/components/schemas/RenderResponse' } } },
          },
          '400': { description: 'Validation failure', ...errContent },
          '401': { description: 'Missing/invalid auth', ...errContent },
          '404': { description: 'Preset not found', ...errContent },
          '413': { description: 'Render too large or store full', ...errContent },
          '429': { description: 'Rate limited', ...errContent },
          '499': { description: 'Render cancelled', ...errContent },
          '503': { description: 'Queue full or shutting down', ...errContent },
        },
      },
    },
    '/api/v1/render/jobs/{jobId}': {
      delete: {
        summary: 'Cancel a queued or in-flight render job',
        tags: ['render'],
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'jobId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'Cancellation accepted' },
          '404': { description: 'Job id not found', ...errContent },
        },
      },
    },
    '/api/v1/render/jobs/{jobId}/cancel': {
      post: {
        summary: 'POST alias for canceling a render job',
        tags: ['render'],
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'jobId', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'Cancellation accepted' },
          '404': { description: 'Job id not found', ...errContent },
        },
      },
    },
    '/api/v1/render/events': {
      get: {
        summary: 'SSE progress stream for render jobs',
        tags: ['render'],
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'jobId', in: 'query', required: false, schema: { type: 'string' } }],
        responses: { '200': { description: 'SSE stream' } },
      },
    },
    '/api/v1/renders': {
      get: {
        summary: 'List saved renders',
        tags: ['renders'],
        security: [{ bearerAuth: [] }],
        responses: { '200': { description: 'Render list + budget snapshot' } },
      },
      post: {
        summary: 'Render and persist into the bank',
        tags: ['renders'],
        security: [{ bearerAuth: [] }],
        requestBody: {
          required: true,
          content: { 'application/json': { schema: { $ref: '#/components/schemas/RenderBody' } } },
        },
        responses: {
          '200': { description: 'Saved render meta' },
          '400': { description: 'Validation failure', ...errContent },
          '413': { description: 'Render too large or store full', ...errContent },
        },
      },
    },
    '/api/v1/renders/promote-last': {
      post: {
        summary: 'Promote the `last` render into a named bank entry',
        tags: ['renders'],
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Promoted render metadata' },
          '404': { description: 'No last render found', ...errContent },
        },
      },
    },
    '/api/v1/renders/{id}': {
      patch: {
        summary: 'Rename or pin/unpin a saved render',
        tags: ['renders'],
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Updated render metadata' } },
      },
      delete: {
        summary: 'Delete a saved render',
        tags: ['renders'],
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: { '200': { description: 'Deleted + updated budget' } },
      },
    },
    '/api/v1/metrics': {
      get: {
        summary: 'Prometheus metrics exposition (admin auth required)',
        tags: ['ops'],
        security: [{ bearerAuth: [] }],
        responses: {
          '200': { description: 'Prometheus text-format exposition' },
          '401': { description: 'Missing/invalid auth', ...errContent },
          '403': { description: 'Caller is not admin', ...errContent },
        },
      },
    },
  };

  for (const sub of ['audio.wav', 'meta', 'score', 'telemetry', 'provenance'] as const) {
    paths[`/api/v1/renders/{id}/${sub}`] = {
      get: {
        summary: `Read ${sub} for a render`,
        tags: ['renders'],
        security: [{ bearerAuth: [] }],
        parameters: [{ name: 'id', in: 'path', required: true, schema: { type: 'string' } }],
        responses: {
          '200': { description: 'OK' },
          '403': { description: 'Render belongs to another user', ...errContent },
          '404': { description: 'Render not found', ...errContent },
        },
      },
    };
  }

  cachedSpec = {
    openapi: '3.1.0',
    info: {
      title: '@mcptoolshop/vocal-synth-engine HTTP API',
      version: process.env.APP_VERSION ?? 'dev',
      description:
        'HTTP API for the deterministic vocal synthesis engine. ' +
        'All non-public routes require Authorization: Bearer <api-key>. ' +
        'Errors share a common envelope (see #/components/schemas/ErrorEnvelope).',
    },
    servers: [{ url: '/', description: 'Same-origin (default cockpit deployment)' }],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'opaque',
        },
      },
      schemas: {
        ErrorEnvelope: errorEnvelopeSchema,
        HealthSummary: healthSummarySchema,
        RenderBody: renderRequestSchema,
        RenderResponse: renderResponseSchema,
        PhonemizeRequest: phonemizeRequestSchema,
      },
    },
    paths,
  };

  return cachedSpec;
}

openapiRouter.get('/', (_req, res) => {
  try {
    res.json(buildSpec());
  } catch (err: any) {
    res.status(500).json({
      ok: false,
      code: 'OPENAPI_BUILD_FAILED',
      message: err?.message || String(err),
    });
  }
});

/** Test-only — flush cached spec so a re-import sees fresh registry state. */
export function _resetOpenApiCacheForTests(): void {
  cachedSpec = null;
}
