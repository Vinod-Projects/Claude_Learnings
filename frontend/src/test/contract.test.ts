/**
 * Static API contract test: every URL the frontend services call, and every query
 * parameter they send, must exist in the backend's OpenAPI schema. Nothing is fetched.
 *
 * The schema is a checked-in snapshot. Regenerate it after changing backend routes
 * (from the repo root, PowerShell):
 *
 *   cd backend
 *   .venv\Scripts\python.exe -c "import json; from app.main import app; print(json.dumps(app.openapi(), indent=2))" > ..\frontend\src\test\openapi.snapshot.json
 */
import { describe, expect, it } from 'vitest'
import openapiRaw from './openapi.snapshot.json?raw'
import typesSource from '../types/api.ts?raw'
import apiLibSource from '../lib/api.ts?raw'

interface OpenApiParameter {
  name: string
  in: string
  schema?: { enum?: string[]; anyOf?: { enum?: string[] }[] }
}
interface OpenApiOperation {
  parameters?: OpenApiParameter[]
}
interface OpenApiSchema {
  paths: Record<string, Record<string, OpenApiOperation>>
}

const API_PREFIX = '/api/v1'
const schema = JSON.parse(openapiRaw) as OpenApiSchema

const serviceSources = import.meta.glob<string>('../services/*.ts', {
  query: '?raw',
  import: 'default',
  eager: true,
})

/** `/forms/${id}/qr` and `/forms/{form_id}/qr` both become `/forms/{param}/qr`. */
function normalise(path: string): string {
  return path
    .replace(/\$\{[^}]*\}/g, '{param}')
    .replace(/\{[^}]+\}/g, '{param}')
    .replace(/\?.*$/, '')
    .replace(/\/+$/, '')
}

/** "GET /forms/{param}" -> operation, built from the backend schema. */
const backendOps = new Map<string, OpenApiOperation>()
for (const [path, operations] of Object.entries(schema.paths)) {
  if (!path.startsWith(API_PREFIX)) continue
  for (const [method, op] of Object.entries(operations)) {
    backendOps.set(`${method.toUpperCase()} ${normalise(path.slice(API_PREFIX.length))}`, op)
  }
}

interface ServiceCall {
  file: string
  method: string
  path: string
  raw: string
}

const CALL_RE = /\bapi\.(get|post|put|delete|patch)\s*(?:<[^(]*>)?\s*\(\s*(['"`])([^'"`]*)\2/g
const NON_LITERAL_RE = /\bapi\.(get|post|put|delete|patch)\s*(?:<[^(]*>)?\s*\(\s*([A-Za-z_$][\w$.]*)/g

function serviceCalls(): ServiceCall[] {
  const calls: ServiceCall[] = []
  for (const [file, source] of Object.entries(serviceSources)) {
    for (const match of source.matchAll(CALL_RE)) {
      calls.push({
        file: file.replace('../services/', ''),
        method: match[1].toUpperCase(),
        path: normalise(match[3]),
        raw: match[3],
      })
    }
  }
  return calls
}

/** Field names of an `export interface X [extends Y] { ... }` in src/types/api.ts. */
function interfaceFields(name: string): string[] {
  const match = new RegExp(`export interface ${name}(?:\\s+extends\\s+(\\w+))?\\s*\\{([\\s\\S]*?)\\n\\}`).exec(
    typesSource,
  )
  if (!match) throw new Error(`interface ${name} not found in src/types/api.ts`)
  const own = [...match[2].matchAll(/^\s*(\w+)\??\s*:/gm)].map((m) => m[1])
  return match[1] ? [...interfaceFields(match[1]), ...own] : own
}

function queryParams(key: string): string[] {
  const op = backendOps.get(key)
  if (!op) throw new Error(`${key} missing from the OpenAPI snapshot`)
  return (op.parameters ?? []).filter((p) => p.in === 'query').map((p) => p.name)
}

describe('frontend ↔ backend API contract (OpenAPI snapshot)', () => {
  const calls = serviceCalls()

  it('finds the service calls it is meant to check', () => {
    expect(Object.keys(serviceSources).length).toBeGreaterThanOrEqual(6)
    // 6 auth/forms each, 4 analytics + 1 forms list, 2 public, 4 responses, 2 share.
    expect(calls.length).toBeGreaterThanOrEqual(24)
  })

  it.each(serviceCalls().map((c) => [`${c.method} ${c.path}`, c] as const))(
    '%s exists in the backend schema',
    (_key, call) => {
      expect(
        backendOps.has(`${call.method} ${call.path}`),
        `${call.file}: api.${call.method.toLowerCase()}('${call.raw}') has no matching backend route`,
      ).toBe(true)
    },
  )

  it('only uses non-literal URLs where the URL comes from the backend itself', () => {
    const dynamic: string[] = []
    for (const [file, source] of Object.entries(serviceSources)) {
      for (const match of source.matchAll(NON_LITERAL_RE)) {
        dynamic.push(`${file.replace('../services/', '')}:${match[2]}`)
      }
    }
    // shareService.fetchQrBlob(url) receives qr_png_url / qr_svg_url from GET /forms/{id}/share.
    expect(dynamic).toEqual(['shareService.ts:url'])
    expect(backendOps.has('GET /forms/{param}/share')).toBe(true)
    expect(backendOps.has('GET /forms/{param}/qr')).toBe(true)
  })

  it('auth endpoints used by the refresh interceptor exist', () => {
    const list = /NO_REFRESH_PATHS\s*=\s*\[([^\]]*)\]/.exec(apiLibSource)
    expect(list).not.toBeNull()
    const paths = [...(list?.[1] ?? '').matchAll(/'([^']+)'/g)].map((m) => m[1])
    expect(paths).toEqual(['/auth/login', '/auth/register', '/auth/refresh', '/auth/logout'])
    for (const path of paths) expect(backendOps.has(`POST ${path}`), path).toBe(true)
    expect(apiLibSource).toContain('`${API_BASE_URL}/auth/refresh`')
  })

  describe('query parameters the frontend sends exist on the matching operation', () => {
    const cases: [string, string[]][] = [
      ['GET /forms/{param}/responses', interfaceFields('ResponseListParams')],
      ['GET /analytics/overview', interfaceFields('AnalyticsParams')],
      ['GET /analytics/trends', interfaceFields('AnalyticsParams')],
      ['GET /analytics/topics', interfaceFields('AnalyticsParams')],
      ['GET /analytics/recent-negative', interfaceFields('RecentNegativeParams')],
      ['GET /forms/{param}/qr', ['format', 'scale']],
    ]

    it('parsed the frontend param types as expected', () => {
      expect(interfaceFields('ResponseListParams').sort()).toEqual(
        ['date_from', 'date_to', 'min_rating', 'page', 'page_size', 'q', 'sentiment'].sort(),
      )
      expect(interfaceFields('RecentNegativeParams').sort()).toEqual(
        ['date_from', 'date_to', 'form_id', 'limit'].sort(),
      )
    })

    it.each(cases)('%s accepts %j', (key, names) => {
      const accepted = queryParams(key)
      for (const name of names) expect(accepted, `${key} ?${name}`).toContain(name)
    })

    it('shareService sets ?scale on QR URLs, and the API offers png + svg formats', () => {
      const share = serviceSources['../services/shareService.ts']
      expect(share).toMatch(/searchParams\.set\('scale'/)
      const format = backendOps
        .get('GET /forms/{param}/qr')
        ?.parameters?.find((p) => p.name === 'format')
      const values = format?.schema?.enum ?? format?.schema?.anyOf?.flatMap((s) => s.enum ?? [])
      expect(values).toEqual(expect.arrayContaining(['png', 'svg']))
    })
  })
})
