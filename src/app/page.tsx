import type { Metadata } from "next";
import RootRedirectClient from "./RootRedirectClient";

const title = "橙子 AI — ChatGPT Pro、Codex 点数、Claude 过K与 Gemini Ultra 官方直充";
const description = "专注主流 AI 官方正规会员直充与高权重独享成品号：ChatGPT Plus/Pro 10X–50X、Codex 额外点数、Claude MAX 5X 与 KYC 验证、Gemini Pro/Ultra iOS 直充。";

export const metadata: Metadata = {
  metadataBase: new URL("https://cheng-zi-ai.com"),
  title,
  description,
  openGraph: {
    title,
    description,
    url: "/",
    siteName: "橙子 AI",
    locale: "zh_CN",
    type: "website",
  },
  twitter: {
    card: "summary_large_image",
    title,
    description,
  },
  alternates: {
    canonical: "/",
    languages: {
      "zh-CN": "/zh",
      "en-US": "/en",
    },
  },
};

export default function Root() {
  return <RootRedirectClient />;
}
