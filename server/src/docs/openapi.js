import express from 'express';
import { z } from 'zod';
import { env } from '../config/env.js';

function unwrapZod(schema) {
  let current = schema;
  let optional = false;
  let nullable = false;
  let defaultValue;

  while (current && current._def) {
    const { typeName } = current._def;
    if (typeName === 'ZodOptional') {
      optional = true;
      current = current._def.innerType;
    } else if (typeName === 'ZodNullable') {
      nullable = true;
      current = current._def.innerType;
    } else if (typeName === 'ZodDefault') {
      optional = true;
      defaultValue =
        typeof current._def.defaultValue === 'function' ? current._def.defaultValue() : undefined;
      current = current._def.innerType;
    } else if (typeName === 'ZodEffects') {
      current = current._def.schema;
    } else if (typeName === 'ZodPipeline') {
      current = current._def.out || current._def.in;
    } else if (typeName === 'ZodCatch') {
      current = current._def.innerType;
    } else {
      break;
    }
  }

  return { schema: current, optional, nullable, defaultValue };
}

export function zodToOpenApiSchema(zodSchema) {
  if (!zodSchema || (typeof zodSchema._def === 'undefined' && typeof zodSchema._zod === 'undefined')) {
    return { type: 'object' };
  }

  if (typeof z.toJSONSchema === 'function') {
    try {
      const jsonSchema = z.toJSONSchema(zodSchema, { unrepresentable: 'any', io: 'input' });
      if (jsonSchema && typeof jsonSchema === 'object') {
        const { $schema: _ignored, ...rest } = jsonSchema;
        return rest;
      }
    } catch {
      return { type: 'object' };
    }
  }

  const { schema, nullable, defaultValue } = unwrapZod(zodSchema);
  if (!schema || !schema._def) {
    return { type: 'object' };
  }

  const def = schema._def;
  let result;

  switch (def.typeName) {
    case 'ZodString': {
      result = { type: 'string' };
      for (const check of def.checks || []) {
        if (check.kind === 'min') result.minLength = check.value;
        else if (check.kind === 'max') result.maxLength = check.value;
        else if (check.kind === 'length') {
          result.minLength = check.value;
          result.maxLength = check.value;
        } else if (check.kind === 'email') result.format = 'email';
        else if (check.kind === 'url') result.format = 'uri';
        else if (check.kind === 'datetime') result.format = 'date-time';
        else if (check.kind === 'regex' && check.regex) result.pattern = check.regex.source;
      }
      break;
    }
    case 'ZodNumber': {
      const isInt = (def.checks || []).some(c => c.kind === 'int');
      result = { type: isInt ? 'integer' : 'number' };
      for (const check of def.checks || []) {
        if (check.kind === 'min') {
          if (check.inclusive === false) result.exclusiveMinimum = check.value;
          else result.minimum = check.value;
        } else if (check.kind === 'max') {
          if (check.inclusive === false) result.exclusiveMaximum = check.value;
          else result.maximum = check.value;
        }
      }
      break;
    }
    case 'ZodBoolean':
      result = { type: 'boolean' };
      break;
    case 'ZodDate':
      result = { type: 'string', format: 'date-time' };
      break;
    case 'ZodNull':
      result = { type: 'null' };
      break;
    case 'ZodLiteral':
      result = { const: def.value };
      break;
    case 'ZodEnum':
      result = { type: 'string', enum: [...def.values] };
      break;
    case 'ZodNativeEnum':
      result = { type: 'string', enum: Object.values(def.values) };
      break;
    case 'ZodArray': {
      result = { type: 'array', items: zodToOpenApiSchema(def.type) };
      if (def.minLength?.value !== undefined) result.minItems = def.minLength.value;
      if (def.maxLength?.value !== undefined) result.maxItems = def.maxLength.value;
      if (def.exactLength?.value !== undefined) {
        result.minItems = def.exactLength.value;
        result.maxItems = def.exactLength.value;
      }
      break;
    }
    case 'ZodObject': {
      const shape = typeof def.shape === 'function' ? def.shape() : def.shape;
      const properties = {};
      const required = [];
      for (const [key, fieldSchema] of Object.entries(shape || {})) {
        const meta = unwrapZod(fieldSchema);
        properties[key] = zodToOpenApiSchema(fieldSchema);
        if (!meta.optional) required.push(key);
      }
      result = { type: 'object', properties };
      if (required.length > 0) result.required = required;
      if (def.unknownKeys === 'strict') result.additionalProperties = false;
      break;
    }
    case 'ZodUnion':
    case 'ZodDiscriminatedUnion': {
      const opts = Array.isArray(def.options)
        ? def.options
        : Array.from(def.options?.values?.() || []);
      result = { anyOf: opts.map(zodToOpenApiSchema) };
      break;
    }
    case 'ZodRecord':
      result = {
        type: 'object',
        additionalProperties: def.valueType ? zodToOpenApiSchema(def.valueType) : true,
      };
      break;
    default:
      result = {};
  }

  if (defaultValue !== undefined && defaultValue !== null && typeof defaultValue !== 'object') {
    result.default = defaultValue;
  }

  if (nullable) {
    if (typeof result.type === 'string') {
      result = { ...result, type: [result.type, 'null'] };
    } else {
      result = { anyOf: [result, { type: 'null' }] };
    }
  }

  return result;
}

function parseLayerPrefix(layer) {
  let src = layer.regexp?.source || '';
  if (!src) return '';
  let idx = 0;
  const keyName = () => layer.keys?.[idx++]?.name || 'id';
  src = src
    .replace(/\\\//g, '/')
    .replace(/\(\?:\/\(\[\^\/\]\+\?\)\)/g, () => `/:${keyName()}`)
    .replace(/\(\[\^\/\]\+\?\)/g, () => `:${keyName()}`)
    .replace(/^\^/, '')
    .replace(/\/\?\(\?=\/\|\$\)$/, '')
    .replace(/\?\(\?=\/\|\$\)$/, '');
  return src === '/' ? '' : src;
}

function disambiguateExpressPath(rawPath) {
  const seen = new Set();
  const segments = rawPath.split('/');
  const mapped = segments.map((seg, i) => {
    if (!seg.startsWith(':')) return seg;
    let name = seg.slice(1);
    if (seen.has(name)) {
      const prev = segments[i - 1]?.replace(/[^a-zA-Z0-9]/g, '') || 'parent';
      const singular = prev.endsWith('s') ? prev.slice(0, -1) : prev;
      name = `${singular}${name.charAt(0).toUpperCase()}${name.slice(1)}`;
    }
    seen.add(name);
    return `{${name}}`;
  });
  return { openApiPath: mapped.join('/') || '/', paramNames: [...seen] };
}

function collectMiddlewareMeta(layers, inherited = { requiresAuth: false, roles: [] }) {
  let requiresAuth = inherited.requiresAuth;
  let roles = [...inherited.roles];

  for (const fn of layers) {
    if (!fn) continue;
    if (fn.isAuthMiddleware) requiresAuth = true;
    if (Array.isArray(fn.allowedRoles)) roles = [...fn.allowedRoles];
  }

  return { requiresAuth, roles };
}

function extractRoutes(
  stack,
  prefix = '',
  inheritedAuth = { requiresAuth: false, roles: [] },
  mountPrefixes = null
) {
  const routes = [];
  let runningAuth = { ...inheritedAuth };

  for (const layer of stack || []) {
    if (layer.route) {
      const rawPath = (prefix + layer.route.path).replace(/\/+/g, '/').replace(/\/$/, '') || '/';
      const handlers = (layer.route.stack || []).map(l => l.handle);
      const authMeta = collectMiddlewareMeta(handlers, runningAuth);
      const validation = handlers.find(h => h?.validationSchema)?.validationSchema || null;
      const methods = Object.keys(layer.route.methods)
        .filter(m => layer.route.methods[m])
        .map(m => m.toLowerCase());

      for (const method of methods) {
        routes.push({ method, rawPath, authMeta, validation });
      }
    } else if (Array.isArray(layer.handle?.stack)) {
      const mountPrefix = mountPrefixes?.get(layer.handle) ?? parseLayerPrefix(layer);
      routes.push(
        ...extractRoutes(
          layer.handle.stack,
          prefix + mountPrefix,
          mountPrefix ? { requiresAuth: false, roles: [] } : runningAuth,
          mountPrefixes
        )
      );
    } else if (!layer.route && layer.handle) {
      runningAuth = collectMiddlewareMeta([layer.handle], runningAuth);
    }
  }

  return routes;
}

function resolveTag(openApiPath) {
  if (openApiPath === '/health' || openApiPath === '/ready') return 'System';
  const stripped = openApiPath.replace(/^\/api\/v1/, '');
  if (stripped.startsWith('/docs')) return 'Docs';
  if (stripped.startsWith('/auth')) return 'Auth';
  if (stripped.startsWith('/profiles')) return 'Profiles';
  if (stripped.startsWith('/admin/users')) return 'Admin Users';
  if (stripped.startsWith('/admin/analytics') || stripped.startsWith('/admin/reports')) {
    return 'Analytics & Reports';
  }
  if (stripped.startsWith('/admin/counters') || stripped.startsWith('/admin/audit-logs')) {
    return 'Admin Operations';
  }
  if (stripped.startsWith('/subjects')) return 'Subjects';
  if (stripped.includes('/enrollments')) return 'Enrollments';
  if (stripped.startsWith('/courses')) return 'Courses';
  if (stripped.startsWith('/questionnaires') || stripped.startsWith('/attempts')) {
    return stripped.includes('/attempts') ? 'Attempts' : 'Questionnaires';
  }
  if (stripped.startsWith('/trainer')) return 'Trainer Monitoring';
  if (stripped.startsWith('/library-items')) return 'Library';
  if (stripped.startsWith('/feedback')) return 'Feedback';
  if (stripped.startsWith('/competency')) return 'Competency';
  if (stripped.startsWith('/announcements') || stripped.startsWith('/home')) {
    return 'Announcements & Home';
  }
  if (stripped.startsWith('/notifications')) return 'Notifications';
  if (stripped.startsWith('/certificates')) return 'Certificates';
  if (stripped.startsWith('/uploads')) return 'Uploads';
  return 'General';
}

function buildParameters(paramNames, validation) {
  const params = [];
  const pathProps = validation?.params
    ? zodToOpenApiSchema(validation.params).properties || {}
    : {};

  for (const name of paramNames) {
    params.push({
      name,
      in: 'path',
      required: true,
      schema: pathProps[name] || pathProps.id || { type: 'string' },
    });
  }

  if (validation?.query) {
    const qSchema = zodToOpenApiSchema(validation.query);
    const requiredSet = new Set(qSchema.required || []);
    for (const [name, schema] of Object.entries(qSchema.properties || {})) {
      params.push({
        name,
        in: 'query',
        required: requiredSet.has(name),
        schema,
      });
    }
  }

  return params;
}

export function buildOpenApiSpec(expressApp) {
  const routerStack = expressApp?._router?.stack ?? expressApp?.router?.stack ?? [];
  const rawRoutes = extractRoutes(
    routerStack,
    '',
    { requiresAuth: false, roles: [] },
    expressApp?.locals?.mountPrefixes
  );
  const paths = {};

  for (const route of rawRoutes) {
    const { openApiPath, paramNames } = disambiguateExpressPath(route.rawPath);
    if (!paths[openApiPath]) paths[openApiPath] = {};
    if (paths[openApiPath][route.method]) continue;

    const parameters = buildParameters(paramNames, route.validation);
    const operation = {
      tags: [resolveTag(openApiPath)],
      summary: `${route.method.toUpperCase()} ${openApiPath}`,
      ...(parameters.length > 0 ? { parameters } : {}),
      responses: {
        200: {
          description: 'Successful response',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ApiSuccess' },
            },
          },
        },
        400: { description: 'Bad request or business rule failure' },
        401: { description: 'Unauthenticated' },
        403: { description: 'Forbidden' },
        422: {
          description: 'Validation failed',
          content: {
            'application/json': {
              schema: { $ref: '#/components/schemas/ApiError' },
            },
          },
        },
      },
    };

    if (route.method === 'post' && !openApiPath.includes('/auth/login')) {
      operation.responses[201] = {
        description: 'Created',
        content: {
          'application/json': {
            schema: { $ref: '#/components/schemas/ApiSuccess' },
          },
        },
      };
    }

    if (route.authMeta.requiresAuth) {
      operation.security = [{ bearerAuth: [] }];
      if (route.authMeta.roles.length > 0) {
        operation['x-roles'] = route.authMeta.roles;
      }
    }

    if (route.validation?.body && ['post', 'put', 'patch'].includes(route.method)) {
      operation.requestBody = {
        required: true,
        content: {
          'application/json': {
            schema: zodToOpenApiSchema(route.validation.body),
          },
        },
      };
    }

    paths[openApiPath][route.method] = operation;
  }

  return {
    openapi: '3.1.0',
    info: {
      title: 'Capacity Connect API',
      version: '1.0.0',
      description:
        'OpenAPI 3.1 specification dynamically generated from Express routes and Zod validation schemas.',
    },
    servers: [
      { url: `http://localhost:${env.PORT}`, description: 'Local API server' },
      ...(env.API_PUBLIC_URL
        ? [{ url: env.API_PUBLIC_URL, description: 'Public API server' }]
        : []),
    ],
    components: {
      securitySchemes: {
        bearerAuth: {
          type: 'http',
          scheme: 'bearer',
          bearerFormat: 'JWT',
        },
      },
      schemas: {
        PaginationMeta: {
          type: 'object',
          properties: {
            page: { type: 'integer' },
            limit: { type: 'integer' },
            total: { type: 'integer' },
            totalPages: { type: 'integer' },
            hasNext: { type: 'boolean' },
            hasPrev: { type: 'boolean' },
          },
        },
        ApiSuccess: {
          type: 'object',
          required: ['success'],
          properties: {
            success: { type: 'boolean', const: true },
            message: { type: 'string' },
            data: {},
            meta: { $ref: '#/components/schemas/PaginationMeta' },
          },
        },
        ApiError: {
          type: 'object',
          required: ['success', 'error'],
          properties: {
            success: { type: 'boolean', const: false },
            error: {
              type: 'object',
              required: ['code', 'message'],
              properties: {
                code: { type: 'string' },
                message: { type: 'string' },
                requestId: { type: 'string' },
                details: {
                  type: 'array',
                  items: {
                    type: 'object',
                    properties: {
                      field: { type: 'string' },
                      message: { type: 'string' },
                    },
                  },
                },
              },
            },
          },
        },
      },
    },
    paths,
  };
}

function escapeHtml(value) {
  return String(value)
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;');
}

function renderDocsHtml(spec) {
  const entries = [];
  for (const [pathKey, methods] of Object.entries(spec.paths)) {
    for (const [method, op] of Object.entries(methods)) {
      entries.push({ pathKey, method: method.toUpperCase(), op });
    }
  }

  const rowsHtml = entries
    .map(({ pathKey, method, op }) => {
      const authLabel = op.security
        ? op['x-roles']?.length
          ? `Auth (${op['x-roles'].join(', ')})`
          : 'Auth'
        : 'Public';
      const detail = {
        parameters: op.parameters || [],
        requestBody: op.requestBody?.content?.['application/json']?.schema || null,
      };
      return `<details class="op">
        <summary>
          <span class="badge badge-${escapeHtml(method.toLowerCase())}">${escapeHtml(method)}</span>
          <code>${escapeHtml(pathKey)}</code>
          <span class="meta">${escapeHtml(op.tags?.[0] || 'General')} · ${escapeHtml(authLabel)}</span>
        </summary>
        <pre>${escapeHtml(JSON.stringify(detail, null, 2))}</pre>
      </details>`;
    })
    .join('\n');

  return `<!doctype html>
<html lang="en">
<head>
  <meta charset="utf-8" />
  <meta name="viewport" content="width=device-width, initial-scale=1" />
  <title>${escapeHtml(spec.info.title)} — OpenAPI ${escapeHtml(spec.openapi)}</title>
  <style>
    body { font-family: system-ui, -apple-system, sans-serif; margin: 2rem auto; max-width: 960px; padding: 0 1rem; color: #0f172a; background: #f8fafc; }
    header { display: flex; flex-wrap: wrap; justify-content: space-between; align-items: baseline; gap: 1rem; border-bottom: 1px solid #cbd5e1; padding-bottom: 1rem; margin-bottom: 1.5rem; }
    a.spec-link { display: inline-block; padding: 0.4rem 0.75rem; background: #0f172a; color: #fff; text-decoration: none; border-radius: 6px; font-size: 0.875rem; }
    details.op { background: #fff; border: 1px solid #e2e8f0; border-radius: 8px; margin-bottom: 0.5rem; padding: 0.5rem 0.75rem; }
    summary { cursor: pointer; display: flex; flex-wrap: wrap; align-items: center; gap: 0.6rem; font-size: 0.92rem; }
    .badge { font-weight: 700; font-size: 0.75rem; padding: 0.15rem 0.45rem; border-radius: 4px; color: #fff; min-width: 54px; text-align: center; }
    .badge-get { background: #2563eb; } .badge-post { background: #16a34a; }
    .badge-patch { background: #d97706; } .badge-put { background: #7c3aed; } .badge-delete { background: #dc2626; }
    .meta { margin-left: auto; color: #475569; font-size: 0.8rem; }
    pre { background: #0f172a; color: #e2e8f0; padding: 0.75rem; border-radius: 6px; overflow-x: auto; font-size: 0.8rem; }
  </style>
</head>
<body>
  <header>
    <div>
      <h1>${escapeHtml(spec.info.title)}</h1>
      <p>OpenAPI ${escapeHtml(spec.openapi)} · ${entries.length} operations documented</p>
    </div>
    <a class="spec-link" href="/api/v1/docs/openapi.json">Download OpenAPI JSON</a>
  </header>
  ${rowsHtml}
</body>
</html>`;
}

export function createDocsRouter(getApp) {
  const router = express.Router();
  let cachedSpec = null;
  let cachedJson = null;
  let cachedHtml = null;

  const ensureCache = () => {
    if (!cachedSpec) {
      cachedSpec = buildOpenApiSpec(getApp());
      cachedJson = JSON.stringify(cachedSpec);
      cachedHtml = renderDocsHtml(cachedSpec);
    }
  };

  router.get('/openapi.json', (_req, res) => {
    ensureCache();
    res.type('application/json').send(cachedJson);
  });

  router.get('/', (_req, res) => {
    ensureCache();
    res.setHeader(
      'Content-Security-Policy',
      "default-src 'self'; style-src 'self' 'unsafe-inline'; base-uri 'self'; frame-ancestors 'none'; object-src 'none'"
    );
    res.type('html').send(cachedHtml);
  });

  return router;
}

export default { zodToOpenApiSchema, buildOpenApiSpec, createDocsRouter };
