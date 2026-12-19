import { createHash, createHmac } from 'node:crypto'
import type { Product } from '../types/product'

const DEFAULT_BASE_URL = 'https://bei-bei.shop'
const CACHE_TTL_MS = 5 * 60 * 1000 // 5 minutes
const REQUEST_TIMEOUT_MS = 8000

export interface UpstreamSkuSnapshot {
  skuId: number
  productId?: number
  title: string
  category?: string
  vipCost: number
  stock: number
  active: boolean
}

export interface UpstreamSyncSnapshot {
  fetchedAt: number
  byLocalId: Record<string, UpstreamSkuSnapshot>
  totalUpstreamSkus: number
}

/**
 * Verified mapping from Bei-Bei Shop Upstream API `sku_id` (/account/shop-api)
 * to ChengZi AI local product slug (`Product.id`).
 */
export const UPSTREAM_SKU_TO_LOCAL_ID: Record<number, string> = {
  1: 'chatgpt-plus-ph-account',
  2: 'chatgpt-plus-ph',
  3: 'chatgpt-plus-ios',
  4: 'chatgpt-pro-5x-card',
  5: 'chatgpt-pro-5x-ios',
  6: 'chatgpt-pro-20x-renew',
  7: 'chatgpt-pro-20x-ios',
  8: 'chatgpt-pro-25x-500',
  9: 'chatgpt-pro-50x-ios',
  10: 'codex-credits-250',
  11: 'chatgpt-plus-ready',
  12: 'chatgpt-pro-10x-ready',
  13: 'codex-credits-500',
  14: 'codex-credits-1000',
  15: 'codex-credits-2500',
  16: 'chatgpt-pro-20x-ready',
  17: 'gemini-pro-ios',
  18: 'gemini-ultra-5x-ios',
}

/**
 * Local product IDs whose stock & retail price are automatically controlled
 * by the Bei-Bei Shop Upstream API when live sync succeeds.
 * Manual / assisted service SKUs (e.g. Claude KYC/Portal verification,
 * made-to-order Claude MAX 5X account, short-term single-use SMS) stay
 * locally managed and are never hidden by upstream API sync.
 */
const API_MANAGED_LOCAL_IDS = new Set<string>([
  ...Object.values(UPSTREAM_SKU_TO_LOCAL_ID),
  'gemini-ultra-20x-ios',
  'claude-pro-ios',
  'grok-plus',
  'grok-premium',
  'grok-super-cdk',
  'grok-ultra',
])

let cachedSnapshot: UpstreamSyncSnapshot | null = null
let inFlightPromise: Promise<UpstreamSyncSnapshot | null> | null = null

function getApiConfig() {
  if (process.env.BEIBEI_SYNC_ENABLED === 'false') {
    return null
  }
  const key = process.env.BEIBEI_SHOP_API_KEY || process.env.BEIBEI_API_KEY
  const secret = process.env.BEIBEI_SHOP_API_SECRET || process.env.BEIBEI_API_SECRET
  if (!key || !secret) {
    return null
  }
  const baseUrl = (process.env.BEIBEI_SHOP_API_BASE_URL || process.env.BEIBEI_API_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, '')
  return { baseUrl, key, secret }
}

export function buildBeibeiSignatureHeaders(
  method: string,
  apiPath: string,
  rawBody: string,
  key: string,
  secret: string
): Record<string, string> {
  const timestamp = String(Math.floor(Date.now() / 1000))
  const digest = createHash('md5').update(rawBody).digest('hex')
  const message = [method.toUpperCase(), apiPath, timestamp, digest].join('\n')
  const signature = createHmac('sha256', secret).update(message).digest('hex')

  const headers: Record<string, string> = {
    'Dujiao-Next-Api-Key': key,
    'Dujiao-Next-Timestamp': timestamp,
    'Dujiao-Next-Signature': signature,
  }
  if (rawBody.length > 0) {
    headers['Content-Type'] = 'application/json'
  }
  return headers
}

async function signedRequest<T>(
  method: 'GET' | 'POST',
  subPath: string,
  query = '',
  bodyObj?: Record<string, unknown>
): Promise<T | null> {
  const cfg = getApiConfig()
  if (!cfg) return null

  const apiPath = `/api/v1/upstream${subPath.startsWith('/') ? subPath : `/${subPath}`}`
  const rawBody = bodyObj ? JSON.stringify(bodyObj) : ''
  const headers = buildBeibeiSignatureHeaders(method, apiPath, rawBody, cfg.key, cfg.secret)

  const response = await fetch(`${cfg.baseUrl}${apiPath}${query}`, {
    method,
    headers,
    body: method === 'POST' && rawBody ? rawBody : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
    cache: 'no-store',
  })

  if (!response.ok) {
    return null
  }

  const data = (await response.json()) as T & { ok?: boolean }
  if (data && data.ok === false) {
    return null
  }
  return data
}

export async function fetchBeibeiPing() {
  return signedRequest<{ ok: boolean; balance?: string; currency?: string }>('POST', '/ping')
}

function extractTitle(rawTitle: unknown): string {
  if (typeof rawTitle === 'string') return rawTitle
  if (rawTitle && typeof rawTitle === 'object') {
    const obj = rawTitle as Record<string, unknown>
    const zh = obj['zh-CN'] || obj['zh'] || obj['en-US'] || obj['en']
    if (typeof zh === 'string') return zh
    const first = Object.values(obj).find(v => typeof v === 'string')
    if (typeof first === 'string') return first
  }
  return ''
}

function parseNumber(val: unknown): number | null {
  if (typeof val === 'number' && Number.isFinite(val)) return val
  if (typeof val === 'string' && val.trim() !== '') {
    const parsed = Number(val)
    if (Number.isFinite(parsed)) return parsed
  }
  return null
}

function isExcludedUpstreamItem(title: string, category: string): boolean {
  const hay = `${title} ${category}`.toLowerCase()
  return hay.includes('binance') || hay.includes('币安') || hay.includes('刷粉')
}

function matchLocalIdByTitle(title: string): string | null {
  const t = title.toLowerCase()
  if (t.includes('codex')) {
    if (t.includes('2500')) return 'codex-credits-2500'
    if (t.includes('1000')) return 'codex-credits-1000'
    if (t.includes('500')) return 'codex-credits-500'
    if (t.includes('250')) return 'codex-credits-250'
  }
  if (t.includes('chatgpt') || t.includes('gpt')) {
    if (t.includes('50x') || t.includes('500')) {
      return t.includes('ios') ? 'chatgpt-pro-50x-ios' : 'chatgpt-pro-25x-500'
    }
    if (t.includes('20x') || t.includes('200')) {
      if (t.includes('成品号')) return 'chatgpt-pro-20x-ready'
      return t.includes('ios') ? 'chatgpt-pro-20x-ios' : 'chatgpt-pro-20x-renew'
    }
    if (t.includes('10x') || t.includes('5x') || t.includes('100')) {
      if (t.includes('成品号')) return 'chatgpt-pro-10x-ready'
      return t.includes('ios') ? 'chatgpt-pro-5x-ios' : 'chatgpt-pro-5x-card'
    }
    if (t.includes('plus')) {
      if (t.includes('菲区') && t.includes('成品')) return 'chatgpt-plus-ph-account'
      if (t.includes('菲区')) return 'chatgpt-plus-ph'
      if (t.includes('ios')) return 'chatgpt-plus-ios'
      if (t.includes('成品号')) return 'chatgpt-plus-ready'
    }
  }
  if (t.includes('gemini')) {
    if (t.includes('ultra') && t.includes('20x')) return 'gemini-ultra-20x-ios'
    if (t.includes('ultra') && t.includes('5x')) return 'gemini-ultra-5x-ios'
    if (t.includes('pro') && t.includes('ios')) return 'gemini-pro-ios'
  }
  if (t.includes('claude')) {
    if (t.includes('pro') && !t.includes('成品')) return 'claude-pro-ios'
  }
  if (t.includes('grok')) {
    if (t.includes('ultra')) return 'grok-ultra'
    if (t.includes('super')) return 'grok-super-cdk'
    if (t.includes('premium')) return 'grok-premium'
    if (t.includes('plus')) return 'grok-plus'
  }
  return null
}

function roundToCleanRetailPrice(raw: number): number {
  if (raw < 100) {
    // Round to nearest 5 or 9 ending (e.g. 85, 95, 99)
    const ceilInt = Math.ceil(raw)
    const mod10 = ceilInt % 10
    if (mod10 <= 5) return ceilInt - mod10 + 5
    return ceilInt - mod10 + 9
  }
  if (raw < 1000) {
    // Round to clean 5/9 ending (e.g. 129, 145, 709, 719)
    const ceilInt = Math.ceil(raw)
    const mod10 = ceilInt % 10
    if (mod10 === 0) return ceilInt - 1 // e.g. 130 -> 129, 710 -> 709
    if (mod10 <= 5) return ceilInt - mod10 + 5
    return ceilInt - mod10 + 9
  }
  // >= 1000: round up to nearest 10 (e.g. 1420, 3390)
  return Math.ceil(raw / 10) * 10
}

/**
 * Tiered automatic retail pricing based on Bei-Bei VIP purchase cost:
 * - Protects `chatgpt-pro-20x-renew` with a ¥1,300 floor (scales up automatically if cost > ¥1,140)
 * - Low (< ¥100): ~+20% (min +¥15)
 * - Mid (¥100–¥499): ~+16%
 * - High (¥500–¥999): ~+15%
 * - Flagship (¥1,000–¥1,999): ~+13%
 * - Ultra (>= ¥2,000): ~+14%
 */
export function computeRetailPrice(localId: string, vipCost: number): number {
  if (!Number.isFinite(vipCost) || vipCost <= 0) return 0

  if (localId === 'chatgpt-pro-20x-renew') {
    if (vipCost <= 1140) return 1300
    return roundToCleanRetailPrice(vipCost * 1.14)
  }

  if (vipCost < 100) {
    return roundToCleanRetailPrice(Math.max(vipCost + 15, vipCost * 1.2))
  }
  if (vipCost < 500) {
    return roundToCleanRetailPrice(vipCost * 1.16)
  }
  if (vipCost < 1000) {
    return roundToCleanRetailPrice(vipCost * 1.15)
  }
  if (vipCost < 2000) {
    return roundToCleanRetailPrice(vipCost * 1.13)
  }
  return roundToCleanRetailPrice(vipCost * 1.14)
}

function parseUpstreamProductEntries(rawItems: unknown[]): UpstreamSkuSnapshot[] {
  const results: UpstreamSkuSnapshot[] = []

  for (const raw of rawItems) {
    if (!raw || typeof raw !== 'object') continue
    const item = raw as Record<string, unknown>
    const productTitle = extractTitle(item.title ?? item.name)
    const category = extractTitle(item.category_name ?? item.category)
    const productId = parseNumber(item.id ?? item.product_id) ?? undefined
    const productActive = item.is_active !== false && item.status !== 'inactive' && item.status !== 'off'

    if (isExcludedUpstreamItem(productTitle, category)) continue

    const skus = Array.isArray(item.skus) ? item.skus : null
    if (skus && skus.length > 0) {
      for (const rawSku of skus) {
        if (!rawSku || typeof rawSku !== 'object') continue
        const sku = rawSku as Record<string, unknown>
        const skuId = parseNumber(sku.id ?? sku.sku_id)
        if (skuId === null) continue
        const skuTitle = extractTitle(sku.title ?? sku.name) || productTitle
        if (isExcludedUpstreamItem(skuTitle, category)) continue

        const vipCost = parseNumber(
          sku.member_price ?? sku.upstream_price ?? sku.unit_price ?? sku.price ?? item.price
        )
        const stock = parseNumber(
          sku.stock ?? sku.available_stock ?? sku.inventory ?? sku.stock_count ?? item.stock
        ) ?? 0
        const skuActive = productActive && sku.is_active !== false && sku.status !== 'inactive' && sku.status !== 'off'

        if (vipCost !== null && vipCost > 0) {
          results.push({
            skuId,
            productId,
            title: skuTitle,
            category,
            vipCost,
            stock: skuActive ? stock : 0,
            active: skuActive && stock > 0,
          })
        }
      }
    } else {
      const skuId = parseNumber(item.sku_id ?? item.default_sku_id ?? item.id)
      if (skuId === null) continue
      const vipCost = parseNumber(
        item.member_price ?? item.upstream_price ?? item.unit_price ?? item.price
      )
      const stock = parseNumber(
        item.stock ?? item.available_stock ?? item.inventory ?? item.stock_count
      ) ?? 0

      if (vipCost !== null && vipCost > 0) {
        results.push({
          skuId,
          productId,
          title: productTitle,
          category,
          vipCost,
          stock: productActive ? stock : 0,
          active: productActive && stock > 0,
        })
      }
    }
  }

  return results
}

async function fetchFreshUpstreamSnapshot(): Promise<UpstreamSyncSnapshot | null> {
  const cfg = getApiConfig()
  if (!cfg) return null

  try {
    const allEntries: UpstreamSkuSnapshot[] = []
    const pageSize = 100

    for (let page = 1; page <= 5; page++) {
      const resp = await signedRequest<{
        ok?: boolean
        items?: unknown[]
        products?: unknown[]
        data?: { items?: unknown[] } | unknown[]
        total_pages?: number
        has_more?: boolean
      }>('GET', '/products', `?page=${page}&page_size=${pageSize}`)

      if (!resp) {
        return page === 1 ? null : { fetchedAt: Date.now(), byLocalId: mapEntries(allEntries), totalUpstreamSkus: allEntries.length }
      }

      const rawItems =
        (Array.isArray(resp.items) && resp.items) ||
        (Array.isArray(resp.products) && resp.products) ||
        (Array.isArray(resp.data) && resp.data) ||
        (resp.data && typeof resp.data === 'object' && Array.isArray((resp.data as { items?: unknown[] }).items)
          ? (resp.data as { items: unknown[] }).items
          : null)

      if (!rawItems) {
        return page === 1 ? null : { fetchedAt: Date.now(), byLocalId: mapEntries(allEntries), totalUpstreamSkus: allEntries.length }
      }

      // If list items omit `skus[]`, enrich via GET /products/{id} in parallel so exact `skus[].id` are always read
      const enrichedItems = await Promise.all(
        rawItems.map(async raw => {
          if (!raw || typeof raw !== 'object') return raw
          const item = raw as Record<string, unknown>
          const title = extractTitle(item.title ?? item.name)
          const category = extractTitle(item.category_name ?? item.category)
          if (isExcludedUpstreamItem(title, category)) return raw

          const hasSkus = Array.isArray(item.skus) && item.skus.length > 0
          const prodId = parseNumber(item.id ?? item.product_id)
          if (!hasSkus && prodId !== null) {
            const detail = await signedRequest<Record<string, unknown>>('GET', `/products/${prodId}`).catch(() => null)
            if (detail) {
              const detailItem =
                (detail.product && typeof detail.product === 'object' ? detail.product : null) ||
                (detail.item && typeof detail.item === 'object' ? detail.item : null) ||
                (detail.data && typeof detail.data === 'object' ? detail.data : null) ||
                detail
              return { ...item, ...(detailItem as Record<string, unknown>) }
            }
          }
          return raw
        })
      )

      allEntries.push(...parseUpstreamProductEntries(enrichedItems))

      if (rawItems.length < pageSize || resp.has_more === false || (resp.total_pages && page >= resp.total_pages)) {
        break
      }
    }

    if (allEntries.length === 0) {
      return null
    }

    return {
      fetchedAt: Date.now(),
      byLocalId: mapEntries(allEntries),
      totalUpstreamSkus: allEntries.length,
    }
  } catch {
    return null
  }
}

function mapEntries(entries: UpstreamSkuSnapshot[]): Record<string, UpstreamSkuSnapshot> {
  const byLocalId: Record<string, UpstreamSkuSnapshot> = {}
  for (const entry of entries) {
    const localId = UPSTREAM_SKU_TO_LOCAL_ID[entry.skuId] || matchLocalIdByTitle(entry.title)
    if (localId) {
      byLocalId[localId] = entry
    }
  }
  return byLocalId
}

export async function getUpstreamSyncSnapshot(): Promise<UpstreamSyncSnapshot | null> {
  const cfg = getApiConfig()
  if (!cfg) return null

  const now = Date.now()
  if (cachedSnapshot && now - cachedSnapshot.fetchedAt < CACHE_TTL_MS) {
    return cachedSnapshot
  }

  if (!inFlightPromise) {
    inFlightPromise = fetchFreshUpstreamSnapshot()
      .then(snap => {
        if (snap) {
          cachedSnapshot = snap
        }
        return snap ?? cachedSnapshot
      })
      .finally(() => {
        inFlightPromise = null
      })
  }

  return inFlightPromise
}

function replaceButtonPrice(buttonText: string, newPrice: number, lang: 'zh' | 'en'): string {
  if (!buttonText) return lang === 'zh' ? `下单购买 ￥${newPrice}` : `Buy Now ¥${newPrice}`
  return buttonText.replace(/[￥¥]\d+(\.\d+)?/, lang === 'zh' ? `￥${newPrice}` : `¥${newPrice}`)
}

export function applyUpstreamSyncToProducts(
  localProducts: Product[],
  snapshot: UpstreamSyncSnapshot | null,
  lang: 'zh' | 'en'
): Product[] {
  if (!snapshot || Object.keys(snapshot.byLocalId).length === 0) {
    return localProducts
  }

  return localProducts.map(product => {
    const live = snapshot.byLocalId[product.id]

    if (live) {
      const nextPrice = computeRetailPrice(product.id, live.vipCost)
      const inStock = live.active && live.stock > 0
      const resolvedPrice = nextPrice > 0 ? nextPrice : product.price
      return {
        ...product,
        price: resolvedPrice,
        inStock,
        buyButtonText: replaceButtonPrice(product.buyButtonText, resolvedPrice, lang),
      }
    }

    // If this SKU is API-managed and disappeared from the active upstream list, mark out of stock
    if (API_MANAGED_LOCAL_IDS.has(product.id)) {
      return {
        ...product,
        inStock: false,
      }
    }

    // Non-API manual/service SKUs remain controlled by local JSON
    return product
  })
}
