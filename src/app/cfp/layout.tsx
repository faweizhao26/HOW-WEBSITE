import { pageMetadata } from "@/lib/seo/page-metadata"

export function generateMetadata() {
  return pageMetadata("/cfp")
}

export default function CFPLayout({ children }: { children: React.ReactNode }) {
  return children
}
