import type { Metadata, Viewport } from 'next';
import { Assistant, Secular_One } from 'next/font/google';
import { IconSprite } from '@/components/Icon';
import './globals.css';

const assistant = Assistant({ subsets: ['hebrew', 'latin'], weight: ['400', '600', '700', '800'], variable: '--font-assistant', display: 'swap' });
const secular = Secular_One({ subsets: ['hebrew', 'latin'], weight: '400', variable: '--font-secular', display: 'swap' });

export const metadata: Metadata = {
  title: '4Rent · השכרת פריטים בין אנשים',
  description: '4Rent – שוכרים ומשכירים ציוד בין אנשים בכל הארץ: קמפינג, סקי, אלקטרוניקה, צילום, כלי עבודה ועוד. חיפוש לפי אזור ותאריכים, תצוגת מפה ואישור זמינות לפני תשלום.',
  icons: { icon: '/logo.jpeg' },
  // Pre-launch: keep the site out of search engines. Remove at the public launch.
  robots: { index: false, follow: false, googleBot: { index: false, follow: false } },
};

export const viewport: Viewport = { width: 'device-width', initialScale: 1, themeColor: '#FFE3C4' };

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="he" dir="rtl" className={`${assistant.variable} ${secular.variable}`}>
      <body>
        <a className="skip" href="#main">דילוג לתוכן הראשי</a>
        <IconSprite />
        {children}
      </body>
    </html>
  );
}
