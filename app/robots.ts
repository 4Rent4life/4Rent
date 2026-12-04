// Pre-launch: ask all crawlers to stay out. At the public launch, allow '/'
// and remove the robots setting in app/layout.tsx.
import type { MetadataRoute } from 'next';

export default function robots(): MetadataRoute.Robots {
  return { rules: { userAgent: '*', disallow: '/' } };
}
