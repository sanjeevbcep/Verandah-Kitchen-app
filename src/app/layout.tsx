import type { Metadata, Viewport } from 'next';
import './globals.css';

export const metadata: Metadata = {
  title: 'The Verandah Kitchen · QR Table Ordering',
  description:
    'Scan, dine, share a table session, and order seamlessly with real-time kitchen and staff updates.',
};

export const viewport: Viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#1B4332',
};

export default function RootLayout({
  children,
}: {
  children: React.ReactNode;
}) {
  return (
    <html lang="en">
      <body className="min-h-screen bg-cream-100 font-sans text-[#1c2420] antialiased">
        {children}
      </body>
    </html>
  );
}
