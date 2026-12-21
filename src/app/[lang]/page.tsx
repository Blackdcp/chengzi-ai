import { getDictionary } from '../../lib/dictionaries'
import { getProducts } from '../../lib/api'
import { getGuides } from '../../lib/guides'
import { buildProductJsonLd } from '../../lib/productSchema'
import ClientPage from './ClientPage'

export default async function Page({
  params,
  searchParams,
}: {
  params: Promise<{ lang: 'en' | 'zh' }>
  searchParams: Promise<{ [key: string]: string | string[] | undefined }>
}) {
  const resolvedParams = await params
  const resolvedSearchParams = await searchParams
  const refCode = resolvedSearchParams.ref || ''
  const dict = await getDictionary(resolvedParams.lang)
  const products = getProducts(resolvedParams.lang)
  const activeProducts = products.filter(p => p.inStock && p.actionType !== 'link')
  const guides = getGuides(resolvedParams.lang).slice(0, 4)
  const organizationJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'Organization',
    name: dict.header.title,
    url: `https://cheng-zi-ai.com/${resolvedParams.lang}`,
    email: 'chengziai2026@163.com',
    logo: 'https://cheng-zi-ai.com/images/new-api-doc-logo.png',
  }
  const websiteJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'WebSite',
    name: dict.header.title,
    url: `https://cheng-zi-ai.com/${resolvedParams.lang}`,
    inLanguage: resolvedParams.lang === 'zh' ? 'zh-CN' : 'en-US',
  }
  const itemListJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'ItemList',
    name: resolvedParams.lang === 'zh' ? '橙子 AI 官方账号与会员直充在售清单' : 'Orange AI Official Subscriptions & Ready Accounts',
    numberOfItems: activeProducts.length,
    itemListElement: activeProducts.map((p, idx) => ({
      '@type': 'ListItem',
      position: idx + 1,
      item: buildProductJsonLd(p, resolvedParams.lang),
    })),
  }
  
  const homeFaqJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'FAQPage',
    mainEntity:
      resolvedParams.lang === 'zh'
        ? [
            {
              '@type': 'Question',
              name: 'ChatGPT Plus 的 ¥85、¥129、¥145、¥165 四款怎么选？',
              acceptedAnswer: {
                '@type': 'Answer',
                text: '追求极致性价比选 ¥85 菲区半价成品号；已有 Gmail 个人免费号想充自己号选 ¥129 菲区官方卡充（可囤5天，低于官方 $20 原价）；需要 iOS 通道选 ¥145 iOS 官方秒充（可囤3天）；想要高权重满周老号选 ¥165 独享老号成品号。',
              },
            },
            {
              '@type': 'Question',
              name: 'ChatGPT Pro 10X / 20X / 50X 和 Codex 点数怎么选？',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Pro 10X (¥705卡充/¥719 iOS/¥769成品号) 对应官方 $100 档；Pro 20X (¥1300卡充/¥1430 iOS/¥1210成品号) 对应官方 $200 档；Pro 50X (¥3370卡充/¥3580 iOS) 对应官方 $500 顶配档；Codex 250~2500 点数包支持有效付费订阅账号即充即到。',
              },
            },
            {
              '@type': 'Question',
              name: 'Claude MAX 5X 过K成品号 (¥1450) 与 KYC / 门户验证服务怎么选？',
              acceptedAnswer: {
                '@type': 'Answer',
                text: '直接上车过验证独享号选 Claude MAX 5X 过K成品号 (¥1450)，现买现做 24 小时内交付，保障首登及订阅；已有账号触发验证选 KYC 验证 (¥145) 或门户验证 (¥279)，UU 远程一对一协助，失败或过程中封号全额退款。',
              },
            },
            {
              '@type': 'Question',
              name: 'Gemini Pro (¥139) 与 Gemini Ultra 5X (¥759) / 20X (¥1530) 怎么选？',
              acceptedAnswer: {
                '@type': 'Answer',
                text: '三款均为官方 iOS 正规直充自己 Google 账号并享订阅质保：Gemini Pro (¥139) 低于官价 $19.99 含 2TB 云存；Gemini Ultra 5X (¥759) 含 5x 算力与 20TB 云存；Gemini Ultra 20X (¥1530) 含 20x 顶配算力与 30TB 云存。',
              },
            },
          ]
        : [
            {
              '@type': 'Question',
              name: 'How to choose between ChatGPT Plus $13, $19, $21, and $24?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Pick $13 (PH Ready Account, save $7) for lowest-cost turnkey access; $19 (PH Card Top-up, 5-day stockable) to recharge your own Gmail below $20 USD; $21 for iOS top-up; or $24 for a 1+ week aged ready account.',
              },
            },
            {
              '@type': 'Question',
              name: 'How do ChatGPT Pro 10X, 20X, 50X, and Codex Credits compare?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'Pro 10X ($101 card / $103 iOS / $110 ready) is the $100 tier; Pro 20X ($186 card / $205 iOS / $173 ready) is the $200 tier; Pro 50X ($482 card / $512 iOS) is the $500 flagship. Codex 250–2500 credit packs ($15–$113) top up active paid accounts instantly.',
              },
            },
            {
              '@type': 'Question',
              name: 'Gemini Pro ($20) vs Gemini Ultra 5X ($109) / 20X ($219)?',
              acceptedAnswer: {
                '@type': 'Answer',
                text: 'All three are official iOS top-ups with subscription warranty: Gemini Pro ($20) matches $19.99/mo with 2TB storage; Ultra 5X ($109) unlocks 5x quota + 20TB; Ultra 20X ($219) unlocks 20x flagship compute + 30TB.',
              },
            },
          ],
  }

  return (
    <>
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(organizationJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(websiteJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(itemListJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(homeFaqJsonLd) }}
      />
      <ClientPage dict={dict} products={products} guides={guides} lang={resolvedParams.lang} refCode={refCode as string} />
    </>
  )
}
