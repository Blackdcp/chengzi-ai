#!/usr/bin/env node
/**
 * Standalone zero-dependency Bei-Bei Shop Upstream API -> local JSON SKU sync script.
 * Designed to run via cron on your LAS / NAS / local machine with ZERO Vercel runtime cost
 * and ZERO GitHub Actions cost.
 *
 * Usage:
 *   node scripts/sync-beibei-skus.mjs --ping              # Check API auth & balance only
 *   node scripts/sync-beibei-skus.mjs --dry-run           # Preview stock/price diffs without writing
 *   node scripts/sync-beibei-skus.mjs                     # Update zh/en product JSONs locally
 *   node scripts/sync-beibei-skus.mjs --pull --push       # Pull latest git, sync, and commit+push ONLY if changed
 *
 * Environment variables (can be placed in .env.local or exported in crontab):
 *   BEIBEI_SHOP_API_BASE_URL=https://bei-bei.shop
 *   BEIBEI_SHOP_API_KEY=...
 *   BEIBEI_SHOP_API_SECRET=...
 */

import fs from 'node:fs'
import path from 'node:path'
import { createHash, createHmac } from 'node:crypto'
import { execFileSync } from 'node:child_process'
import { fileURLToPath } from 'node:url'

const __dirname = path.dirname(fileURLToPath(import.meta.url))
const ROOT_DIR = path.resolve(__dirname, '..')
const ZH_DIR = path.join(ROOT_DIR, 'src/content/products/zh')
const EN_DIR = path.join(ROOT_DIR, 'src/content/products/en')

const args = new Set(process.argv.slice(2))
const IS_PING = args.has('--ping')
const IS_DRY_RUN = args.has('--dry-run')
const DO_PULL = args.has('--pull')
const DO_PUSH = args.has('--push')

const DEFAULT_BASE_URL = 'https://bei-bei.shop'
const REQUEST_TIMEOUT_MS = 10000
const USD_EXCHANGE_RATE = 7.0 // EN storefront USD conversion divisor (covers PayPal fees cleanly)

// Load .env.local if variables aren't already in process.env (works on Node 18+ without --env-file)
function loadDotEnvLocal() {
  const envPath = path.join(ROOT_DIR, '.env.local')
  if (!fs.existsSync(envPath)) return
  const lines = fs.readFileSync(envPath, 'utf8').split(/\r?\n/)
  for (const rawLine of lines) {
    const line = rawLine.trim()
    if (!line || line.startsWith('#')) continue
    const eqIdx = line.indexOf('=')
    if (eqIdx === -1) continue
    const k = line.slice(0, eqIdx).trim()
    let v = line.slice(eqIdx + 1).trim()
    if ((v.startsWith('"') && v.endsWith('"')) || (v.startsWith("'") && v.endsWith("'"))) {
      v = v.slice(1, -1)
    }
    if (!process.env[k]) process.env[k] = v
  }
}

loadDotEnvLocal()

const BASE_URL = (process.env.BEIBEI_SHOP_API_BASE_URL || process.env.BEIBEI_API_BASE_URL || DEFAULT_BASE_URL).replace(/\/+$/, '')
const API_KEY = process.env.BEIBEI_SHOP_API_KEY || process.env.BEIBEI_API_KEY
const API_SECRET = process.env.BEIBEI_SHOP_API_SECRET || process.env.BEIBEI_API_SECRET

/**
 * Verified mapping from Bei-Bei Shop Upstream API `sku_id` (/account/shop-api)
 * to ChengZi AI local product slug (`Product.id`).
 */
const UPSTREAM_SKU_TO_LOCAL_ID = {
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
  19: 'gemini-ultra-20x-ios',
  20: 'chatgpt-sms-once',
}

/**
 * Default display order when an API-managed SKU is in stock.
 */
const DEFAULT_ACTIVE_ORDER = {
  'chatgpt-pro-20x-renew': 1,
  'chatgpt-pro-25x-500': 2,
  'chatgpt-plus-ph-account': 3,
  'chatgpt-plus-ph': 4,
  'chatgpt-plus-ios': 5,
  'chatgpt-plus-ready': 6,
  'chatgpt-pro-10x-ready': 7,
  'chatgpt-pro-20x-ready': 8,
  'chatgpt-pro-5x-card': 9,
  'chatgpt-pro-5x-ios': 10,
  'chatgpt-pro-20x-ios': 11,
  'chatgpt-pro-50x-ios': 12,
  'codex-credits-250': 13,
  'codex-credits-500': 14,
  'codex-credits-1000': 15,
  'codex-credits-2500': 16,
  'chatgpt-sms-once': 17,
  'claude-pro-ios': 18,
  'grok-plus': 21,
  'grok-premium': 22,
  'grok-super-cdk': 23,
  'grok-ultra': 24,
  'gemini-pro-ios': 25,
  'gemini-ultra-5x-ios': 26,
  'gemini-ultra-20x-ios': 27,
}

/**
 * Only these local SKUs are controlled by Bei-Bei's auto-delivery Shop API.
 * Manual/assisted SKUs (claude-max-5x-ready, claude-kyc-verify, claude-portal-verify)
 * are never hidden or overwritten by this script.
 */
const API_MANAGED_LOCAL_IDS = new Set([
  ...Object.values(UPSTREAM_SKU_TO_LOCAL_ID),
  'claude-pro-ios',
  'grok-plus',
  'grok-premium',
  'grok-super-cdk',
  'grok-ultra',
])

function buildHeaders(method, apiPath, rawBody = '') {
  const timestamp = String(Math.floor(Date.now() / 1000))
  const digest = createHash('md5').update(rawBody).digest('hex')
  const message = [method.toUpperCase(), apiPath, timestamp, digest].join('\n')
  const signature = createHmac('sha256', API_SECRET).update(message).digest('hex')
  const headers = {
    'Dujiao-Next-Api-Key': API_KEY,
    'Dujiao-Next-Timestamp': timestamp,
    'Dujiao-Next-Signature': signature,
  }
  if (rawBody.length > 0) headers['Content-Type'] = 'application/json'
  return headers
}

async function signedRequest(method, subPath, query = '', bodyObj = null) {
  const apiPath = `/api/v1/upstream${subPath.startsWith('/') ? subPath : `/${subPath}`}`
  const rawBody = bodyObj ? JSON.stringify(bodyObj) : ''
  const headers = buildHeaders(method, apiPath, rawBody)

  const res = await fetch(`${BASE_URL}${apiPath}${query}`, {
    method,
    headers,
    body: method === 'POST' && rawBody ? rawBody : undefined,
    redirect: 'error',
    signal: AbortSignal.timeout(REQUEST_TIMEOUT_MS),
  })

  const text = await res.text()
  let json = null
  try {
    json = JSON.parse(text)
  } catch {
    throw new Error(`HTTP ${res.status} non-JSON response on ${apiPath}: ${text.slice(0, 200)}`)
  }

  if (!res.ok || json.ok === false) {
    const code = json?.error_code || `http_${res.status}`
    const msg = json?.error_message || text.slice(0, 200)
    throw new Error(`Upstream API error [${code}] on ${apiPath}: ${msg}`)
  }
  return json
}

function extractTitle(rawTitle) {
  if (typeof rawTitle === 'string') return rawTitle
  if (rawTitle && typeof rawTitle === 'object') {
    const val = rawTitle['zh-CN'] || rawTitle['zh'] || rawTitle['en-US'] || rawTitle['en'] || Object.values(rawTitle).find(v => typeof v === 'string')
    return typeof val === 'string' ? val : ''
  }
  return ''
}

function parseNumber(val) {
  if (typeof val === 'number' && Number.isFinite(val)) return val
  if (typeof val === 'string' && val.trim() !== '') {
    const n = Number(val)
    if (Number.isFinite(n)) return n
  }
  return null
}

function isExcluded(title, category) {
  const hay = `${title} ${category}`.toLowerCase()
  return hay.includes('binance') || hay.includes('币安') || hay.includes('刷粉')
}

function matchLocalIdByTitle(title) {
  const t = title.toLowerCase()
  if (t.includes('codex')) {
    if (t.includes('2500')) return 'codex-credits-2500'
    if (t.includes('1000')) return 'codex-credits-1000'
    if (t.includes('500')) return 'codex-credits-500'
    if (t.includes('250')) return 'codex-credits-250'
  }
  if (t.includes('chatgpt') || t.includes('gpt')) {
    if (t.includes('接码') && (t.includes('一次') || t.includes('短效'))) return 'chatgpt-sms-once'
    if (t.includes('50x') || t.includes('500')) return t.includes('ios') ? 'chatgpt-pro-50x-ios' : 'chatgpt-pro-25x-500'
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
  if (t.includes('claude') && t.includes('pro') && !t.includes('成品')) return 'claude-pro-ios'
  if (t.includes('grok')) {
    if (t.includes('ultra')) return 'grok-ultra'
    if (t.includes('super')) return 'grok-super-cdk'
    if (t.includes('premium')) return 'grok-premium'
    if (t.includes('plus')) return 'grok-plus'
  }
  return null
}

function roundToCleanRetailPrice(raw) {
  if (raw < 1000) {
    const ceilInt = Math.ceil(raw)
    const mod10 = ceilInt % 10
    if (raw >= 100 && mod10 === 0) return ceilInt - 1
    if (mod10 <= 5) return ceilInt - mod10 + 5
    return ceilInt - mod10 + 9
  }
  return Math.ceil(raw / 10) * 10
}

function computeRetailPrice(localId, vipCost) {
  if (!Number.isFinite(vipCost) || vipCost <= 0) return 0
  if (localId === 'chatgpt-pro-20x-renew') {
    return vipCost <= 1140 ? 1300 : roundToCleanRetailPrice(vipCost * 1.14)
  }
  if (vipCost < 20) return Math.max(9, Math.ceil(vipCost + 6))
  if (vipCost < 100) return roundToCleanRetailPrice(Math.max(vipCost + 15, vipCost * 1.2))
  if (vipCost < 500) return roundToCleanRetailPrice(vipCost * 1.16)
  if (vipCost < 1000) return roundToCleanRetailPrice(vipCost * 1.15)
  if (vipCost < 2000) return roundToCleanRetailPrice(vipCost * 1.13)
  return roundToCleanRetailPrice(vipCost * 1.14)
}

function parseEntries(rawItems) {
  const results = []
  for (const item of rawItems) {
    if (!item || typeof item !== 'object') continue
    const productTitle = extractTitle(item.title ?? item.name)
    const category = extractTitle(item.category_name ?? item.category)
    const productActive = item.is_active !== false && item.status !== 'inactive' && item.status !== 'off'
    if (isExcluded(productTitle, category)) continue

    const skus = Array.isArray(item.skus) && item.skus.length > 0 ? item.skus : null
    if (skus) {
      for (const sku of skus) {
        if (!sku || typeof sku !== 'object') continue
        const skuId = parseNumber(sku.id ?? sku.sku_id)
        if (skuId === null) continue
        const skuTitle = extractTitle(sku.title ?? sku.name) || productTitle
        if (isExcluded(skuTitle, category)) continue
        const vipCost = parseNumber(
          sku.price_amount ?? sku.member_price ?? sku.upstream_price ?? sku.unit_price ?? sku.price ?? item.price_amount ?? item.price
        )
        const stock = parseNumber(
          sku.stock_quantity ?? sku.stock ?? sku.available_stock ?? sku.inventory ?? sku.stock_count ?? item.stock_quantity ?? item.stock
        ) ?? 0
        const statusOk = sku.stock_status !== 'out_of_stock' && sku.stock_status !== 'sold_out'
        const active = productActive && sku.is_active !== false && sku.status !== 'inactive' && sku.status !== 'off' && statusOk && stock > 0
        if (vipCost !== null && vipCost > 0) {
          results.push({ skuId, title: skuTitle, vipCost, stock: active ? stock : 0, active })
        }
      }
    } else {
      const skuId = parseNumber(item.sku_id ?? item.default_sku_id ?? item.id)
      if (skuId === null) continue
      const vipCost = parseNumber(
        item.price_amount ?? item.member_price ?? item.upstream_price ?? item.unit_price ?? item.price
      )
      const stock = parseNumber(
        item.stock_quantity ?? item.stock ?? item.available_stock ?? item.inventory ?? item.stock_count
      ) ?? 0
      const statusOk = item.stock_status !== 'out_of_stock' && item.stock_status !== 'sold_out'
      const active = productActive && statusOk && stock > 0
      if (vipCost !== null && vipCost > 0) {
        results.push({ skuId, title: productTitle, vipCost, stock: active ? stock : 0, active })
      }
    }
  }
  return results
}

async function fetchAllUpstreamSkus() {
  const allEntries = []
  const pageSize = 100

  for (let page = 1; page <= 5; page++) {
    const resp = await signedRequest('GET', '/products', `?page=${page}&page_size=${pageSize}`)
    const rawItems =
      (Array.isArray(resp.items) && resp.items) ||
      (Array.isArray(resp.products) && resp.products) ||
      (Array.isArray(resp.data) && resp.data) ||
      (resp.data && Array.isArray(resp.data.items) ? resp.data.items : null)

    if (!rawItems) throw new Error('Unexpected /products response shape: missing items array')

    // Enrich items that omit nested `skus[]`
    const enriched = await Promise.all(
      rawItems.map(async item => {
        if (!item || typeof item !== 'object') return item
        const title = extractTitle(item.title ?? item.name)
        const category = extractTitle(item.category_name ?? item.category)
        if (isExcluded(title, category)) return item

        const hasSkus = Array.isArray(item.skus) && item.skus.length > 0
        const prodId = parseNumber(item.id ?? item.product_id)
        if (!hasSkus && prodId !== null) {
          try {
            const detail = await signedRequest('GET', `/products/${prodId}`)
            const detailObj = detail.product || detail.item || detail.data || detail
            if (detailObj && typeof detailObj === 'object') return { ...item, ...detailObj }
          } catch {
            // Fall back to list item fields
          }
        }
        return item
      })
    )

    allEntries.push(...parseEntries(enriched))
    if (rawItems.length < pageSize || resp.has_more === false || (resp.total_pages && page >= resp.total_pages)) {
      break
    }
  }

  return allEntries
}

function computeUsdPrice(cnyPrice) {
  if (!Number.isFinite(cnyPrice) || cnyPrice <= 0) return 0
  return Math.ceil(cnyPrice / USD_EXCHANGE_RATE)
}

function replaceButtonPrice(buttonText, newPrice, lang) {
  const formatted = lang === 'zh' ? `￥${newPrice}` : `$${newPrice}`
  if (!buttonText) return lang === 'zh' ? `下单购买 ${formatted}` : `Buy Now ${formatted}`
  return buttonText.replace(/[￥¥$]\s*\d+(\.\d+)?/, () => formatted)
}

function runGit(gitArgs) {
  return execFileSync('git', gitArgs, { cwd: ROOT_DIR, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).trim()
}

async function main() {
  if (!API_KEY || !API_SECRET) {
    console.error('❌ Missing BEIBEI_SHOP_API_KEY or BEIBEI_SHOP_API_SECRET in environment / .env.local')
    process.exit(1)
  }

  if (IS_PING) {
    const ping = await signedRequest('POST', '/ping')
    console.log('✅ Ping OK:', JSON.stringify(ping))
    return
  }

  if (DO_PULL && !IS_DRY_RUN) {
    console.log('🔄 Pulling latest master...')
    runGit(['pull', '--rebase', 'origin', 'master'])
  }

  const entries = await fetchAllUpstreamSkus()
  if (entries.length === 0) {
    throw new Error('Upstream returned 0 purchasable SKUs — aborting to protect local catalog!')
  }

  const byLocalId = {}
  const unmapped = []
  for (const e of entries) {
    const localId = UPSTREAM_SKU_TO_LOCAL_ID[e.skuId] || matchLocalIdByTitle(e.title)
    if (localId) {
      byLocalId[localId] = e
    } else {
      unmapped.push(e)
    }
  }

  const changes = []
  for (const [lang, dir] of [['zh', ZH_DIR], ['en', EN_DIR]]) {
    const files = fs.readdirSync(dir).filter(f => f.endsWith('.json'))
    for (const file of files) {
      const filePath = path.join(dir, file)
      const product = JSON.parse(fs.readFileSync(filePath, 'utf8'))
      const live = byLocalId[product.id]

      let nextInStock = product.inStock
      let nextPrice = product.price
      let nextOrder = product.order

      if (live) {
        nextInStock = live.active && live.stock > 0
        const nextCnyPrice = computeRetailPrice(product.id, live.vipCost) || product.price
        nextPrice = lang === 'en' ? computeUsdPrice(nextCnyPrice) : nextCnyPrice
        nextOrder = nextInStock ? (DEFAULT_ACTIVE_ORDER[product.id] ?? product.order ?? 50) : 99
      } else if (API_MANAGED_LOCAL_IDS.has(product.id)) {
        nextInStock = false
        nextOrder = 99
      } else {
        continue
      }

      const nextButton = replaceButtonPrice(product.buyButtonText, nextPrice, lang)
      const changed =
        product.inStock !== nextInStock ||
        product.price !== nextPrice ||
        product.order !== nextOrder ||
        product.buyButtonText !== nextButton

      if (changed) {
        if (lang === 'zh') {
          changes.push({
            id: product.id,
            stock: `${product.inStock ? '在售' : '售罄'} -> ${nextInStock ? `在售(${live?.stock ?? 0})` : '售罄'}`,
            vipCost: live ? `¥${live.vipCost}` : '-',
            price: `¥${product.price} -> ¥${nextPrice} ($${computeUsdPrice(nextPrice)})`,
          })
        } else if (!changes.some(c => c.id === product.id)) {
          changes.push({
            id: product.id,
            stock: `${product.inStock ? 'inStock' : 'out'} -> ${nextInStock ? 'inStock' : 'out'}`,
            vipCost: live ? `¥${live.vipCost}` : '-',
            price: `EN $${product.price} -> $${nextPrice}`,
          })
        }
        if (!IS_DRY_RUN) {
          product.inStock = nextInStock
          product.price = nextPrice
          product.order = nextOrder
          product.buyButtonText = nextButton
          fs.writeFileSync(filePath, JSON.stringify(product, null, 2) + '\n', 'utf8')
        }
      }
    }
  }

  console.log(`📦 Upstream fetched ${entries.length} SKUs (${Object.keys(byLocalId).length} mapped, ${unmapped.length} unmapped).`)
  if (unmapped.length > 0) {
    console.log('ℹ️ Unmapped new upstream SKUs (review manually if you want to list them):')
    for (const u of unmapped) console.log(`   - SKU ${u.skuId}: ${u.title} (VIP ¥${u.vipCost}, stock ${u.stock})`)
  }

  if (changes.length === 0) {
    console.log('✅ All mapped SKUs are already up to date — no files modified, 0 rebuilds triggered.')
    return
  }

  console.table(changes)

  if (IS_DRY_RUN) {
    console.log('🧪 Dry-run mode: no files were written.')
    return
  }

  if (DO_PUSH) {
    const status = runGit(['status', '--porcelain', 'src/content/products'])
    if (!status) {
      console.log('✅ Git working tree clean for src/content/products — skipping commit/push.')
      return
    }
    const ts = new Date().toISOString().slice(0, 16).replace('T', ' ')
    runGit(['add', 'src/content/products'])
    runGit(['commit', '-m', `chore(catalog): auto-sync ${changes.length} SKU changes from Bei-Bei API (${ts} UTC)`])
    runGit(['push', 'origin', 'master'])
    console.log(`🚀 Committed and pushed ${changes.length} SKU updates to origin/master!`)
  } else {
    console.log(`✅ Updated ${changes.length} SKU pairs locally. Run with --push to commit & deploy automatically.`)
  }
}

main().catch(err => {
  console.error('❌ Sync failed:', err.message)
  process.exit(1)
})
