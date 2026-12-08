import type { Metadata, Viewport } from 'next';
import './globals.css';
import PwaRegister from '@/components/PwaRegister';
import Navigation from '@/components/Navigation';

export const metadata: Metadata = {
  title: 'Smart Grocery',
  description: 'Smart Grocery List & Inventory Manager — pantry, lists, recipes and prices.',
  manifest: '/manifest.webmanifest',
  applicationName: 'Smart Grocery',
  appleWebApp: { capable: true, title: 'Smart Grocery', statusBarStyle: 'default' },
};

export const viewport: Viewport = {
  themeColor: '#23824d',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en">
      <body>
        <Navigation />
        <main className="min-h-screen pb-16">{children}</main>
        <PwaRegister />
      </body>
    </html>
  );
}
