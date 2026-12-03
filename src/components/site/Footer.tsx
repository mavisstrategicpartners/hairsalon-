import Link from 'next/link'
import Image from 'next/image'
import { shopNavCollections } from '@/data/catalog'

const studioLinks = [
  { href: '/services', label: 'Services' },
  { href: '/gallery', label: 'Gallery' },
  { href: '/about', label: 'About' },
  { href: '/contact', label: 'Contact' },
]

const accountLinks = [
  { href: '/cart', label: 'Bag' },
  { href: '/account', label: 'Account' },
  { href: '/', label: 'Home' },
]

export function Footer() {
  const shopLinks = [
    { href: '/shop', label: 'All Hair' },
    ...shopNavCollections()
      .filter((c) => c.slug !== 'other-hair')
      .map((c) => ({ href: `/shop/${c.slug}`, label: c.name })),
  ]

  return (
    <footer className="bg-[#c45e14] text-white">
      <div className="mx-auto grid max-w-[1400px] gap-12 px-6 py-16 sm:px-10 lg:grid-cols-12 lg:px-16">
        <div className="lg:col-span-3">
          <Image
            src="/images/logo-biana-hair.jpg"
            alt="Biana Hair"
            width={1024}
            height={682}
            className="h-[5.5rem] w-auto max-w-[16rem] object-contain object-left sm:h-28 sm:max-w-[20rem]"
          />
          <p className="mt-3 font-mono text-[11px] uppercase tracking-[0.16em] text-white/75">
            Johannesburg · Pretoria · By appointment
          </p>
          <p className="mt-6 max-w-[38ch] text-sm leading-relaxed text-white/80">
            Raw, single-donor hair and in-studio styling. Prices in Rand. Pay by EFT.
          </p>
        </div>
        <div className="grid grid-cols-2 gap-8 sm:grid-cols-3 lg:col-span-9 lg:grid-cols-5">
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-white/55">Shop</p>
            <ul className="mt-4 space-y-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white/80">
              {shopLinks.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="hover:text-white">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-white/55">Studio</p>
            <ul className="mt-4 space-y-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white/80">
              {studioLinks.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="hover:text-white">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-white/55">Visit</p>
            <ul className="mt-4 space-y-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white/80">
              {accountLinks.map((l) => (
                <li key={l.href}>
                  <Link href={l.href} className="hover:text-white">
                    {l.label}
                  </Link>
                </li>
              ))}
            </ul>
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-white/55">
              Customer Information
            </p>
            <ul className="mt-4 space-y-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white/80">
              <li>
                <Link href="/terms-and-conditions" className="hover:text-white">
                  Terms and Conditions
                </Link>
              </li>
              <li>
                <Link href="/privacy-policy" className="hover:text-white">
                  Privacy Policy
                </Link>
              </li>
              <li>
                <Link href="/delivery-and-collection-policy" className="hover:text-white">
                  Delivery and Collection Policy
                </Link>
              </li>
            </ul>
          </div>
          <div>
            <p className="font-mono text-[11px] uppercase tracking-[0.16em] text-white/55">
              Customer Support
            </p>
            <ul className="mt-4 space-y-2 font-mono text-[11px] uppercase tracking-[0.16em] text-white/80">
              <li>
                <Link href="/returns-and-refunds-policy" className="hover:text-white">
                  Returns and Refunds Policy
                </Link>
              </li>
              <li>
                <Link href="/cancellation-policy" className="hover:text-white">
                  Cancellation Policy
                </Link>
              </li>
              <li>
                <Link href="/contact" className="hover:text-white">
                  Contact Us
                </Link>
              </li>
            </ul>
          </div>
        </div>
      </div>
      <div className="border-t border-white/20">
        <div className="mx-auto flex max-w-[1400px] flex-col gap-2 px-6 py-5 font-mono text-[10px] uppercase tracking-[0.16em] text-white/65 sm:flex-row sm:justify-between">
          <span>© {new Date().getFullYear()} SHYENAS B AND N BEAUTY SALON PTY LTD</span>
          <span>All prices in ZAR, VAT included</span>
        </div>
      </div>
    </footer>
  )
}
