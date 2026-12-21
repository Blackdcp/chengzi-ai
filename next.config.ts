import type { NextConfig } from "next";

const nextConfig: NextConfig = {
  devIndicators: false,
  async redirects() {
    return [
      {
        source: '/',
        destination: '/zh',
        permanent: true,
      },
      {
        source: '/products',
        destination: '/zh/products',
        permanent: true,
      },
      {
        source: '/guides',
        destination: '/zh/guides',
        permanent: true,
      },
      {
        source: '/api-service',
        destination: '/zh/products',
        permanent: true,
      },
      {
        source: '/:lang(zh|en)/products/plus-dual',
        destination: '/:lang/products/chatgpt-plus-ph',
        permanent: true,
      },
      {
        source: '/:lang(zh|en)/products/chatgpt-plus',
        destination: '/:lang/products/chatgpt-plus-ph',
        permanent: true,
      },
      {
        source: '/:lang(zh|en)/products/gpt-plus',
        destination: '/:lang/products/chatgpt-plus-ph',
        permanent: true,
      },
      {
        source: '/:lang(zh|en)/products/gemini-pro',
        destination: '/:lang/products/gemini-pro-ios',
        permanent: true,
      },
      {
        source: '/:lang(zh|en)/products/plus-renewal',
        destination: '/:lang/products/chatgpt-plus-ios',
        permanent: true,
      },
      {
        source: '/:lang(zh|en)/products/ready-account',
        destination: '/:lang/products/chatgpt-plus-ready',
        permanent: true,
      },
      {
        source: '/:lang(zh|en)/products/pro',
        destination: '/:lang/products/chatgpt-pro-20x-renew',
        permanent: true,
      },
      {
        source: '/:lang(zh|en)/products/chatgpt-pro',
        destination: '/:lang/products/chatgpt-pro-20x-renew',
        permanent: true,
      },
      {
        source: '/:lang(zh|en)/products/api-100',
        destination: '/:lang/products',
        permanent: true,
      },
      {
        source: '/:lang(zh|en)/products/api-300',
        destination: '/:lang/products',
        permanent: true,
      },
      {
        source: '/:lang(zh|en)/blog/:path*',
        destination: '/:lang/guides',
        permanent: true,
      },
      {
        source: '/:lang(zh|en)/tools/:path*',
        destination: '/:lang',
        permanent: true,
      },
      {
        source: '/:lang(zh|en)/products/marketing-followers',
        destination: '/:lang/products',
        permanent: true,
      },
      {
        source: '/:lang(zh|en)/products/tools-ppt2pdf',
        destination: '/:lang/products',
        permanent: true,
      },
      {
        source: '/:lang(zh|en)/products/plus-direct',
        destination: '/:lang/products/chatgpt-plus-ph',
        permanent: true,
      },
      {
        source: '/:lang(zh|en)/products/chatgpt-plus-monthly-code',
        destination: '/:lang/products/chatgpt-plus-ph',
        permanent: true,
      },
      {
        source: '/:lang(zh|en)/products/chatgpt-plus-renewal',
        destination: '/:lang/products/chatgpt-plus-ios',
        permanent: true,
      },
      {
        source: '/:lang(zh|en)/products/chatgpt-plus-ready-account',
        destination: '/:lang/products/chatgpt-plus-ready',
        permanent: true,
      },
      {
        source: '/:lang(zh|en)/products/chatgpt-pro-5x',
        destination: '/:lang/products/chatgpt-pro-5x-card',
        permanent: true,
      },
      {
        source: '/:lang(zh|en)/products/chatgpt-pro-20x',
        destination: '/:lang/products/chatgpt-pro-20x-renew',
        permanent: true,
      },
      {
        source: '/:lang(zh|en)/products/chatgpt-pro-20x-fast',
        destination: '/:lang/products/chatgpt-pro-20x-renew',
        permanent: true,
      },
      {
        source: '/:lang(zh|en)/products/gemini-pro-direct',
        destination: '/:lang/products/gemini-pro-ios',
        permanent: true,
      },
      {
        source: '/:lang(zh|en)/products/gemini-pro-year-account',
        destination: '/:lang/products/gemini-pro-ios',
        permanent: true,
      },
      {
        source: '/:lang(zh|en)/products/grok-super-90d',
        destination: '/:lang/products',
        permanent: true,
      },
    ];
  },
  async rewrites() {
    return [
      {
        source: '/api/:path*',
        destination: 'https://1key6868.com/api/:path*',
      },
    ];
  },
};

export default nextConfig;
