import type { Metadata } from 'next'
import Link from 'next/link'
import { getDictionary } from '../../../lib/dictionaries'
import { getProducts } from '../../../lib/api'
import type { Product } from '../../../types/product'

type ProductsIndexPageProps = {
  params: Promise<{ lang: 'zh' | 'en' }>
}

type ProductGroup = {
  id: string
  title: string
  description: string
  products: Product[]
}

const siteUrl = 'https://cheng-zi-ai.com'
const languages = ['zh', 'en'] as const

const copy = {
  zh: {
    title: 'AI 官方账号与会员直充产品',
    description: '集中展示橙子 AI 的官方账号与会员直充服务，涵盖 ChatGPT Plus、Pro 10X/20X/50X、Codex 点数额度、Claude MAX 5X 过K与验证、以及 Gemini Pro/Ultra 5X/20X 官方直充。',
    kicker: '官方现货',
    home: '返回首页',
    guidesLink: '查看实用教程',
    viewDetails: '查看详情',
    from: '起',
    groups: {
      chatgpt: {
        title: 'ChatGPT 会员、Pro 旗舰算力与 Codex 点数',
        description: 'ChatGPT Plus、Pro 10X/20X/50X 官方卡充/iOS直充/成品号，以及 Codex 250~2500 点数额度充值。',
      },
      claude: {
        title: 'Claude MAX 5X 过K成品号与 KYC / 门户验证',
        description: 'Claude MAX 5X 过K现买现做成品号，以及 UU 远程协助 KYC 验证与门户验证服务。',
      },
      grok: {
        title: 'Grok (xAI) 全系会员官方直充',
        description: 'Grok Plus、Premium、Super 与 Ultra 新版多合一官方正规充值，全端通用。',
      },
      gemini: {
        title: 'Gemini Pro / Ultra 会员 iOS 官方直充',
        description: 'Gemini Pro、Gemini Ultra 5X 与 Gemini Ultra 20X 月卡 iOS 官方正规直充自己账户，享订阅质保。',
      },
      other: {
        title: '其他服务',
        description: '官方正规保障，全自动极速交付。',
      },
    },
  },
  en: {
    title: 'Official AI Accounts & Subscriptions',
    description: 'Official AI subscriptions and top-ups from Orange AI, covering ChatGPT Plus, Pro 10X/20X/50X, Codex Credits, Claude MAX 5X & KYC/Portal Verification, and Gemini Pro/Ultra 5X/20X.',
    kicker: 'Verified Stock',
    home: 'Back home',
    guidesLink: 'Practical Guides',
    viewDetails: 'View details',
    from: 'from',
    groups: {
      chatgpt: {
        title: 'ChatGPT Plus, Pro Flagship & Codex Credits',
        description: 'Official ChatGPT Plus, Pro 10X/20X/50X card/iOS top-ups, ready accounts, and Codex 250–2500 credit packs.',
      },
      claude: {
        title: 'Claude MAX 5X & KYC / Portal Verification',
        description: 'KYC-verified made-to-order Claude MAX 5X ready accounts and 1-on-1 UU Remote KYC / Portal verification.',
      },
      grok: {
        title: 'Grok (xAI) All-in-One Official Top-ups',
        description: 'Grok Plus, Premium, Super, and Ultra all-in-one official top-ups for Web, iOS, and Android.',
      },
      gemini: {
        title: 'Gemini Pro & Ultra Official iOS Top-ups',
        description: 'Official iOS direct top-ups for Gemini Pro, Gemini Ultra 5X, and Gemini Ultra 20X with subscription warranty.',
      },
      other: {
        title: 'Other Services',
        description: 'Safe, verified, and automated instant delivery.',
      },
    },
  },
} satisfies Record<'zh' | 'en', {
  title: string
  description: string
  kicker: string
  home: string
  guidesLink: string
  viewDetails: string
  from: string
  groups: Record<string, { title: string; description: string }>
}>

export const dynamicParams = false

export function generateStaticParams() {
  return languages.map(lang => ({ lang }))
}

export async function generateMetadata({ params }: ProductsIndexPageProps): Promise<Metadata> {
  const { lang } = await params
  const dict = await getDictionary(lang)
  const pageCopy = copy[lang]
  const url = `/${lang}/products`

  return {
    metadataBase: new URL(siteUrl),
    title: `${pageCopy.title} | ${dict.header.title}`,
    description: pageCopy.description,
    openGraph: {
      title: pageCopy.title,
      description: pageCopy.description,
      url,
      siteName: dict.header.title,
      locale: lang === 'zh' ? 'zh_CN' : 'en_US',
      type: 'website',
      images: [
        {
          url: '/opengraph-image.png',
          width: 1200,
          height: 630,
          alt: pageCopy.title,
        },
      ],
    },
    twitter: {
      card: 'summary_large_image',
      title: pageCopy.title,
      description: pageCopy.description,
      images: ['/opengraph-image.png'],
    },
    alternates: {
      canonical: url,
      languages: {
        'zh-CN': '/zh/products',
        'en-US': '/en/products',
      },
    },
  }
}

function stripHtml(value: string) {
  return value.replace(/<[^>]*>/g, '').replace(/\s+/g, ' ').trim()
}

function getIndexableProducts(lang: 'zh' | 'en') {
  return getProducts(lang).filter(product => product.actionType !== 'link' && product.inStock)
}

function groupProducts(lang: 'zh' | 'en', products: Product[]): ProductGroup[] {
  const order = ['chatgpt', 'claude', 'grok', 'gemini'] as const
  const knownGroupIds = new Set<string>(order)
  const pageCopy = copy[lang]
  const groups: ProductGroup[] = order
    .map(groupId => ({
      id: groupId,
      title: pageCopy.groups[groupId].title,
      description: pageCopy.groups[groupId].description,
      products: products.filter(product => product.categoryId === groupId),
    }))
    .filter(group => group.products.length > 0)

  const otherProducts = products.filter(product => !knownGroupIds.has(product.categoryId))
  if (otherProducts.length > 0) {
    groups.push({
      id: 'other',
      title: pageCopy.groups.other.title,
      description: pageCopy.groups.other.description,
      products: otherProducts,
    })
  }

  return groups
}

export default async function ProductsIndexPage({ params }: ProductsIndexPageProps) {
  const { lang } = await params
  const dict = await getDictionary(lang)
  const products = getIndexableProducts(lang)
  const groupedProducts = groupProducts(lang, products)
  const pageCopy = copy[lang]

  const collectionJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'CollectionPage',
    name: pageCopy.title,
    description: pageCopy.description,
    inLanguage: lang === 'zh' ? 'zh-CN' : 'en-US',
    url: `${siteUrl}/${lang}/products`,
    mainEntity: {
      '@type': 'ItemList',
      numberOfItems: products.length,
      itemListElement: products.map((product, index) => ({
        '@type': 'ListItem',
        position: index + 1,
        name: product.title,
        url: `${siteUrl}/${lang}/products/${product.id}`,
      })),
    },
  }

  const breadcrumbJsonLd = {
    '@context': 'https://schema.org',
    '@type': 'BreadcrumbList',
    itemListElement: [
      {
        '@type': 'ListItem',
        position: 1,
        name: dict.header.title,
        item: `${siteUrl}/${lang}`,
      },
      {
        '@type': 'ListItem',
        position: 2,
        name: pageCopy.title,
        item: `${siteUrl}/${lang}/products`,
      },
    ],
  }

  return (
    <main className="cz-products-index">
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(collectionJsonLd) }}
      />
      <script
        type="application/ld+json"
        dangerouslySetInnerHTML={{ __html: JSON.stringify(breadcrumbJsonLd) }}
      />
      <style>{`
        .cz-products-index {
          min-height: 100vh;
          background: #fafafa;
          color: #111827;
          padding: 24px 14px 58px;
        }
        .cz-products-shell {
          max-width: 980px;
          margin: 0 auto;
        }
        .cz-products-nav {
          display: flex;
          flex-wrap: wrap;
          gap: 10px;
          align-items: center;
          justify-content: space-between;
          margin: 0 0 26px;
        }
        .cz-products-nav a,
        .cz-product-link {
          display: inline-flex;
          align-items: center;
          justify-content: center;
          min-height: 38px;
          padding: 0 13px;
          border: 1px solid #eaeaea;
          border-radius: 8px;
          background: #ffffff;
          color: #111827;
          text-decoration: none;
          font-size: 14px;
          font-weight: 800;
        }
        .cz-products-hero {
          padding: clamp(24px, 5vw, 42px);
          border: 1px solid #eaeaea;
          border-radius: 16px;
          background: #ffffff;
          margin-bottom: 18px;
        }
        .cz-products-kicker {
          display: inline-flex;
          align-items: center;
          margin-bottom: 14px;
          padding: 5px 10px;
          border: 1px solid #eaeaea;
          border-radius: 999px;
          background: #fafafa;
          color: #555;
          font-size: 12px;
          font-weight: 850;
        }
        .cz-products-hero h1 {
          margin: 0 0 14px;
          font-size: clamp(30px, 5vw, 48px);
          line-height: 1.1;
          letter-spacing: 0;
        }
        .cz-products-hero p {
          max-width: 760px;
          margin: 0;
          color: #555;
          font-size: 16px;
          line-height: 1.75;
        }
        .cz-products-list {
          display: grid;
          gap: 14px;
        }
        .cz-product-group {
          border: 1px solid #eaeaea;
          border-radius: 14px;
          background: #ffffff;
          overflow: hidden;
        }
        .cz-product-group-head {
          padding: 20px 22px 16px;
          border-bottom: 1px solid #eaeaea;
        }
        .cz-product-group h2 {
          margin: 0 0 8px;
          font-size: 20px;
          line-height: 1.3;
          letter-spacing: 0;
        }
        .cz-product-group p {
          margin: 0;
          color: #666;
          font-size: 14px;
          line-height: 1.65;
        }
        .cz-product-list {
          list-style: none;
          margin: 0;
          padding: 0;
        }
        .cz-product-list li + li {
          border-top: 1px solid #f1f1f1;
        }
        .cz-product-row {
          display: grid;
          grid-template-columns: minmax(0, 1fr) auto;
          gap: 18px;
          align-items: center;
          padding: 18px 22px;
        }
        .cz-product-title {
          display: block;
          margin-bottom: 6px;
          font-size: 16px;
          font-weight: 850;
          line-height: 1.35;
        }
        .cz-product-desc {
          display: block;
          color: #666;
          font-size: 13px;
          line-height: 1.6;
        }
        .cz-product-meta {
          display: flex;
          flex-wrap: wrap;
          gap: 7px;
          margin-top: 10px;
        }
        .cz-product-meta span {
          padding: 3px 8px;
          border: 1px solid #eaeaea;
          border-radius: 999px;
          background: #fafafa;
          color: #666;
          font-size: 12px;
          font-weight: 750;
        }
        .cz-product-price {
          color: #111827;
          font-size: 18px;
          font-weight: 900;
          white-space: nowrap;
          margin-bottom: 10px;
          text-align: right;
        }
        .cz-products-nav a:hover,
        .cz-products-nav a:focus-visible,
        .cz-product-link:hover,
        .cz-product-link:focus-visible {
          color: #ff6a00;
          border-color: #ff6a00;
          outline: none;
        }
        @media (max-width: 640px) {
          .cz-products-nav {
            align-items: stretch;
          }
          .cz-products-nav a {
            flex: 1 1 auto;
          }
          .cz-product-row {
            grid-template-columns: 1fr;
            gap: 12px;
          }
          .cz-product-price {
            text-align: left;
          }
          .cz-product-link {
            width: 100%;
          }
        }
      `}</style>

      <div className="cz-products-shell">
        <nav className="cz-products-nav" aria-label={pageCopy.title}>
          <Link href={`/${lang}`}>{pageCopy.home}</Link>
          <Link href={`/${lang}/guides`}>{pageCopy.guidesLink}</Link>
        </nav>

        <header className="cz-products-hero">
          <div className="cz-products-kicker">{pageCopy.kicker}</div>
          <h1>{pageCopy.title}</h1>
          <p>{pageCopy.description}</p>
        </header>

        <div className="cz-products-list">
          {groupedProducts.map(group => (
            <section key={group.id} className="cz-product-group" aria-labelledby={`products-${group.id}`}>
              <div className="cz-product-group-head">
                <h2 id={`products-${group.id}`}>{group.title}</h2>
                <p>{group.description}</p>
              </div>
              <ul className="cz-product-list">
                {group.products.map(product => (
                  <li key={product.id}>
                    <div className="cz-product-row">
                      <div>
                        <span className="cz-product-title">{product.title}</span>
                        <span className="cz-product-desc">{stripHtml(product.subtitle)}</span>
                        <span className="cz-product-meta">
                          {product.tags.slice(0, 4).map(tag => (
                            <span key={tag}>{tag}</span>
                          ))}
                        </span>
                      </div>
                      <div>
                        <div className="cz-product-price">
                          {pageCopy.from} {lang === 'zh' ? '¥' : '$'}{product.price}
                        </div>
                        <Link className="cz-product-link" href={`/${lang}/products/${product.id}`}>
                          {pageCopy.viewDetails}
                        </Link>
                      </div>
                    </div>
                  </li>
                ))}
              </ul>
            </section>
          ))}
        </div>
      </div>
    </main>
  )
}
