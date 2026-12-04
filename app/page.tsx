// Route /: the home page (hero, categories, listings, FAQ).
import { Hero } from '@/components/home/Hero';
import { Categories } from '@/components/home/Categories';
import { Results } from '@/components/listings/Results';
import { Faq } from '@/components/home/Faq';

export const revalidate = 60;

export default function Home() {
  return (
    <main id="main">
      <Hero />
      <Categories />
      <Results />
      <Faq />
    </main>
  );
}