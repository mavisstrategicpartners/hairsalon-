import type { Metadata } from 'next'
import './fonts/fonts.css'
import './globals.css'
import { Header } from '@/components/site/Header'
import { Footer } from '@/components/site/Footer'
import { KeepVideosSilent } from '@/components/site/KeepVideosSilent'
import { ScrollExperience } from '@/components/site/ScrollExperience'
import { LuxuryCursor } from '@/components/site/LuxuryCursor'

export const metadata: Metadata = {
  title: 'Biana HAIR — Premium Hair & Studio, South Africa',
  description:
    'Bundles, closures and premium units, plus in-studio styling in Johannesburg and Pretoria.',
}

export default function RootLayout({ children }: LayoutProps<'/'>) {
  return (
    <html
      lang="en"
      data-scroll-behavior="smooth"
      className="h-full antialiased"
    >
      <body className="flex min-h-full flex-col bg-background text-foreground">
        <Header />
        <KeepVideosSilent />
        <ScrollExperience />
        <LuxuryCursor />
        <main className="flex-1">{children}</main>
        <Footer />
      </body>
    </html>
  )
}
