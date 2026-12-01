import type { Metadata, Viewport } from 'next';
import { Assistant, Secular_One } from 'next/font/google';
import { IconSprite } from '@/components/Icon';
import { Header } from '@/components/Header';
import { Footer } from '@/components/Footer';
import { Dialogs } from '@/components/Dialogs';
import { Toast } from '@/components/Toast';
import { LocationPrompt } from '@/components/LocationPrompt';
import { BottomNav } from '@/components/BottomNav';
import { ScrollKeeper } from '@/components/ScrollKeeper';
import { loadItems } from '@/lib/items';
import { StoreProvider } from '@/lib/store';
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

// Items change as people list and book: render fresh, at most once a minute.
export const revalidate = 60;

export default async function RootLayout({ children }: { children: React.ReactNode }) {
  const { items, source } = await loadItems();
  return (
    <html lang="he" dir="rtl" className={`${assistant.variable} ${secular.variable}`} suppressHydrationWarning>
      <head>
        {/* the ₪ sign for headings and prices (see globals.css "Shekel") */}
        <link rel="preload" href="/fonts/assistant-hebrew.woff2" as="font" type="font/woff2" crossOrigin="" />
        {/* colour theme to compare: ?theme=fresh (white + dark green) or ?theme=classic; remembered in this browser */}
        <script dangerouslySetInnerHTML={{ __html: "try{var p=new URLSearchParams(location.search).get('theme');if(p)localStorage.setItem('4rent:theme',p);var t=localStorage.getItem('4rent:theme');if(t==='fresh'||t==='ink')document.documentElement.dataset.theme=t}catch(e){}" }} />
      </head>
      <body>
        <a className="skip" href="#main">דילוג לתוכן הראשי</a>
        <IconSprite />
        <StoreProvider initialItems={items} source={source}>
          <Header />
          {children}
          <Footer />
          <Dialogs />
          <Toast />
          <LocationPrompt />
          <BottomNav />
          <ScrollKeeper />
        </StoreProvider>
      </body>
    </html>
  );
}
