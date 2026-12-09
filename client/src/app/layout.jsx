import './globals.css';
import { Inter, JetBrains_Mono } from 'next/font/google';
import Providers from '@/providers/Providers';

const inter = Inter({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-inter',
});

const jetbrainsMono = JetBrains_Mono({
  subsets: ['latin'],
  display: 'swap',
  variable: '--font-jetbrains-mono',
});

export const metadata = {
  title: {
    default: 'Capacity Connect — Learning & Competency Portal',
    template: '%s | Capacity Connect',
  },
  description:
    'Capacity Connect is an institutional learning portal for structured capacity-building courses, verified trainer competency mapping, assessments, and verifiable certificates.',
};

export const viewport = {
  width: 'device-width',
  initialScale: 1,
  themeColor: '#2563eb',
};

export default function RootLayout({ children }) {
  return (
    <html lang="en" className={`${inter.variable} ${jetbrainsMono.variable}`}>
      <body className="bg-surface-subtle font-sans text-ink antialiased">
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
