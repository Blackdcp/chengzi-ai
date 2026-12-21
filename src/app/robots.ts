import { MetadataRoute } from 'next'

export default function robots(): MetadataRoute.Robots {
  const disallowPaths = ['/api/', '/proxy-html', '/zh/activate', '/en/activate']
  return {
    rules: [
      {
        userAgent: '*',
        allow: ['/', '/llms.txt', '/llms-full.txt'],
        disallow: disallowPaths,
      },
      {
        userAgent: [
          'OAI-SearchBot',
          'GPTBot',
          'ChatGPT-User',
          'PerplexityBot',
          'ClaudeBot',
          'Claude-Web',
          'Google-Extended',
          'Bingbot',
          'Applebot-Extended',
          'DuckAssistBot',
          'meta-externalagent',
          'Amazonbot',
          'Bytespider',
        ],
        allow: ['/', '/llms.txt', '/llms-full.txt'],
        disallow: disallowPaths,
      },
    ],
    sitemap: 'https://cheng-zi-ai.com/sitemap.xml',
  }
}
