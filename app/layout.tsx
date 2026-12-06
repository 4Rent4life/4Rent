// The frame of every page: fonts, the icon sprite, the store (StoreProvider) with the
// listings loaded once, header, footer, phone bottom bar and the site-wide dialogs.
import type { Metadata, Viewport } from 'next';
import { Assistant, Rubik } from 'next/font/google';
import { IconSprite } from '@/components/ui/Icon';
import { Header } from '@/components/layout/Header';
import { Footer } from '@/components/layout/Footer';
import { Dialogs } from '@/components/layout/Dialogs';
import { EventPopup } from '@/components/booking/EventPopup';
import { Toast } from '@/components/layout/Toast';
import { LocationPrompt } from '@/components/layout/LocationPrompt';
import { BottomNav } from '@/components/layout/BottomNav';
import { ScrollKeeper } from '@/components/layout/ScrollKeeper';
import { loadItems } from '@/lib/items';
import { StoreProvider } from '@/lib/store';
import './globals.css';

const assistant = Assistant({ subsets: ['hebrew', 'latin'], weight: ['400', '600', '700', '800'], variable: '--font-assistant', display: 'swap' });
// headings: only the two weights the CSS uses (--display-w 700, --display-w-sub 600)
const rubik = Rubik({ subsets: ['hebrew', 'latin'], weight: ['600', '700'], variable: '--font-rubik', display: 'swap' });

export const metadata: Metadata = {
  title: '4Rent',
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
    <html lang="he" dir="rtl" className={`${assistant.variable} ${rubik.variable}`} suppressHydrationWarning>
      <head>
        {/* the colour-theme test is over: forget a theme a browser may still remember */}
        <script dangerouslySetInnerHTML={{ __html: "try{localStorage.removeItem('4rent:theme')}catch(e){}" }} />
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
          <EventPopup />
          <LocationPrompt />
          <BottomNav />
          <ScrollKeeper />
        </StoreProvider>
      </body>
    </html>
  );
}
