import fs from 'fs'
import path from 'path'
import { Product } from '../types/product'
import { applyUpstreamSyncToProducts, getUpstreamSyncSnapshot } from './beibeiUpstream'

export function getProducts(lang: 'zh' | 'en'): Product[] {
  const dirPath = path.join(process.cwd(), 'src', 'content', 'products', lang)
  
  if (!fs.existsSync(dirPath)) {
    // Fallback to zh if en doesn't exist yet
    if (lang === 'en') {
      return getProducts('zh')
    }
    return []
  }

  const fileNames = fs.readdirSync(dirPath)
  const products = fileNames
    .filter(name => name.endsWith('.json'))
    .map(fileName => {
      const filePath = path.join(dirPath, fileName)
      const fileContents = fs.readFileSync(filePath, 'utf8')
      return JSON.parse(fileContents) as Product
    })
    .sort((a, b) => (a.order ?? 99) - (b.order ?? 99))

  return products
}

export async function getProductsLive(lang: 'zh' | 'en'): Promise<Product[]> {
  const localProducts = getProducts(lang)
  const snapshot = await getUpstreamSyncSnapshot()
  return applyUpstreamSyncToProducts(localProducts, snapshot, lang)
}

export function getProductBySlug(lang: 'zh' | 'en', slug: string): Product | null {
  const products = getProducts(lang)
  return products.find(p => p.id === slug) || null
}

export async function getProductBySlugLive(lang: 'zh' | 'en', slug: string): Promise<Product | null> {
  const products = await getProductsLive(lang)
  return products.find(p => p.id === slug) || null
}
