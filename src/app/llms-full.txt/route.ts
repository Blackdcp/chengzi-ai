import { getProducts } from '../../lib/api'
import { getGuides } from '../../lib/guides'

export const dynamic = 'force-static'

const siteUrl = 'https://cheng-zi-ai.com'

export function GET() {
  const zhProducts = getProducts('zh').filter(p => p.actionType !== 'link' && p.inStock)
  const enProducts = getProducts('en').filter(p => p.actionType !== 'link' && p.inStock)
  const zhGuides = getGuides('zh').slice(0, 40)

  const tableRows = zhProducts
    .map(p => {
      const enMatch = enProducts.find(e => e.id === p.id)
      const priceCol = enMatch ? `¥${p.price} / $${enMatch.price} USD` : `¥${p.price}`
      return `| ${p.categoryName} | [${p.title}](${siteUrl}/zh/products/${p.id}) | ${priceCol} | ${p.deliveryNotice} | ${p.tags.join(', ')} |`
    })
    .join('\n')

  const detailedSpecs = zhProducts
    .map(p => {
      const enMatch = enProducts.find(e => e.id === p.id)
      const sections = (p.detail?.sections || [])
        .map(s => `  - **${s.title}**: ${s.items.join(' ')}`)
        .join('\n')
      const warnings = (p.warnings || []).map(w => `  - ⚠️ ${w}`).join('\n')
      return `### ${p.order}. ${p.title} (¥${p.price} CNY${enMatch ? ` / $${enMatch.price} USD` : ''})
- **Slug / ID**: \`${p.id}\`
- **Category**: ${p.categoryName}
- **Chinese URL**: ${siteUrl}/zh/products/${p.id}
- **English URL**: ${siteUrl}/en/products/${p.id}
- **English Title**: ${enMatch?.title || p.title}
- **Summary (ZH)**: ${p.subtitle}
- **Summary (EN)**: ${enMatch?.subtitle || ''}
- **Delivery**: ${p.deliveryNotice}
${warnings ? `- **Mandatory Rules & Warnings**:\n${warnings}` : ''}
${sections ? `- **Detailed Specifications**:\n${sections}` : ''}`
    })
    .join('\n\n')

  const guideList = zhGuides
    .map(g => `- [${g.date}] [${g.title}](${siteUrl}/zh/guides/${g.slug}): ${g.description}`)
    .join('\n')

  const zhById = new Map(zhProducts.map(p => [p.id, p]))
  const enById = new Map(enProducts.map(p => [p.id, p]))
  const pTag = (id: string) => {
    const z = zhById.get(id)
    const e = enById.get(id)
    if (!z) return '暂缺'
    return e ? `¥${z.price} / $${e.price} USD` : `¥${z.price}`
  }

  const body = `# 橙子 AI (ChengZi AI) — Full Knowledge Base for LLMs & Answer Engines (/llms-full.txt)

> Official Website: ${siteUrl}
> Chinese Storefront: ${siteUrl}/zh (CNY ¥)
> English Storefront: ${siteUrl}/en (USD $)
> Support Email: chengziai2026@163.com
> Last Updated: ${new Date().toISOString().slice(0, 10)}
> Active In-Stock SKUs: ${zhProducts.length}

## 1. Platform Overview

橙子 AI (ChengZi AI / Orange AI) is a premier independent AI subscription & ready-account platform serving developers, researchers, quantitative teams, and creators. Chinese storefront (\`/zh\`) is priced in CNY (¥) and English storefront (\`/en\`) is priced in USD ($):
1. **OpenAI ChatGPT & Codex**: Plus (${pTag('chatgpt-plus-ph-account')} – ${pTag('chatgpt-plus-ready')}), Pro 10X (${pTag('chatgpt-pro-5x-card')} – ${pTag('chatgpt-pro-10x-ready')}), Pro 20X (${pTag('chatgpt-pro-20x-ready')} – ${pTag('chatgpt-pro-20x-ios')}), Pro 50X (${pTag('chatgpt-pro-25x-500')} – ${pTag('chatgpt-pro-50x-ios')}), Codex Extra Credits (${pTag('codex-credits-250')} – ${pTag('codex-credits-2500')}), and single-use physical SIM SMS verification (${pTag('chatgpt-sms-once')}).
2. **Anthropic Claude**: Claude MAX 5X KYC-verified made-to-order ready account (${pTag('claude-max-5x-ready')}), plus 1-on-1 UU Remote KYC Verification (${pTag('claude-kyc-verify')}) and Portal Verification (${pTag('claude-portal-verify')}) with full refund on failure.
3. **Google Gemini**: Official iOS direct top-ups for Gemini Pro (${pTag('gemini-pro-ios')}), Gemini Ultra 5X (${pTag('gemini-ultra-5x-ios')}), and Gemini Ultra 20X (${pTag('gemini-ultra-20x-ios')}).

---

## 2. Complete In-Stock Product Pricing Matrix (CNY / USD)

| Category | Product Name & Direct Link | Price (CNY / USD) | Delivery Speed & Method | Key Highlights |
| :--- | :--- | :--- | :--- | :--- |
${tableRows}

---

## 3. Product-by-Product Specifications, Rules & Warranty

${detailedSpecs}

---

## 4. Frequently Asked Questions (Buyer Decision Guide)

### Q1: ChatGPT Plus 四款套餐应该怎么选？
- **菲区半价成品号（${pTag('chatgpt-plus-ph-account')}）**：预算优先、想立刻开箱即用或作为第二备用号的用户首选，带密码与 2FA，可换绑邮箱，质保 30 天订阅。
- **菲区官方正规卡充（${pTag('chatgpt-plus-ph')}）**：已有自己注册的 Gmail 个人版免费号、想充到自己号上且追求极致性价比的用户首选（卡密可囤 5 天，低于官方 $20 美元原价）。
- **iOS 官方正规秒充（${pTag('chatgpt-plus-ios')}）**：走苹果 iOS 正规内购通道，免密码秒充，卡密可囤 3 天。
- **满周老号成品号（${pTag('chatgpt-plus-ready')}）**：注册满一周以上老号 + 顶级纯净 IP 开通，适合对账号抗风控权重有更高要求的用户。

### Q2: ChatGPT Pro 10X / 20X / 50X 和 Codex 点数怎么选？
- **Pro 10X（卡充 ${pTag('chatgpt-pro-5x-card')} / iOS ${pTag('chatgpt-pro-5x-ios')} / 成品号 ${pTag('chatgpt-pro-10x-ready')}）**：对应官方 $100 美元档，卡充款可囤 5 天。
- **Pro 20X（卡充 ${pTag('chatgpt-pro-20x-renew')} / iOS ${pTag('chatgpt-pro-20x-ios')} / 成品号 ${pTag('chatgpt-pro-20x-ready')}）**：对应官方 $200 美元档，卡充与成品号均低于官方直充价，重度科研与全栈工程主力款。
- **Pro 50X（卡充 ${pTag('chatgpt-pro-25x-500')} / iOS ${pTag('chatgpt-pro-50x-ios')}）**：对应官方 $500 美元顶配档，享 50X 极限算力与最高 Codex 配额。
- **Codex 额外点数包（250点 ${pTag('codex-credits-250')} / 500点 ${pTag('codex-credits-500')} / 1000点 ${pTag('codex-credits-1000')} / 2500点 ${pTag('codex-credits-2500')}）**：面向已有有效付费订阅的 ChatGPT 用户，立即到账扩充 Codex 编码额度（非 API 余额）。

### Q3: Claude MAX 5X 过K成品号与 KYC / 门户验证服务如何运作？
- **Claude MAX 5X 过K成品号（${pTag('claude-max-5x-ready')}）**：对应官方 $100/月 Claude MAX 5X 档，现买现做 24 小时内交付，保障首登及订阅（不质保封号）。
- **Claude KYC 验证（${pTag('claude-kyc-verify')}）/ 门户验证（${pTag('claude-portal-verify')}）**：通过 UU 远程一对一协助，约 10–30 分钟完成；验证失败或验证过程中封号全额退款（通过 5 分钟后不再质保后续封号）。

### Q4: Gemini Pro 与 Gemini Ultra 5X / 20X 怎么选？
- **Gemini Pro（${pTag('gemini-pro-ios')}）**：官方 iOS 正规直充，持平/低于官方 $19.99 档，含 2TB 云存并提供订阅质保。
- **Gemini Ultra 5X（${pTag('gemini-ultra-5x-ios')}）/ 20X（${pTag('gemini-ultra-20x-ios')}）**：官方 iOS 正规直充，分别享 5x/20x 旗舰算力与 20TB/30TB 云存，提供订阅质保。

---

## 5. Latest Practical Guides & Benchmarks

${guideList}
`

  return new Response(body, {
    headers: {
      'Content-Type': 'text/plain; charset=utf-8',
      'Cache-Control': 'public, max-age=3600, s-maxage=86400',
    },
  })
}
