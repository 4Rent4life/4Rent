import { Hero } from '@/components/Hero';
import { Categories } from '@/components/Categories';
import { Results } from '@/components/Results';
import { Faq } from '@/components/Faq';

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