import { loadItems } from '@/lib/items';
import { StoreProvider } from '@/lib/store';
import { Header } from '@/components/Header';
import { Hero } from '@/components/Hero';
import { Categories } from '@/components/Categories';
import { Results } from '@/components/Results';
import { Faq } from '@/components/Faq';
import { Footer } from '@/components/Footer';
import { Dialogs } from '@/components/Dialogs';
import { Toast } from '@/components/Toast';

// Items change as people list and book: render fresh, at most once a minute.
export const revalidate = 60;

export default async function Home() {
  const { items, source } = await loadItems();
  return (
    <StoreProvider initialItems={items} source={source}>
      <Header />
      <main id="main">
        <Hero />
        <Categories />
        <Results />
        <Faq />
      </main>
      <Footer />
      <Dialogs />
      <Toast />
    </StoreProvider>
  );
}
