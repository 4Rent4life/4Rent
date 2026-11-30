// DEV ONLY: the pickup-day page with sample data, for design reviews and screenshots
// (/dev/pickup?step=open|waiting|handed). Not available on the built site.
import { notFound } from 'next/navigation';
import { PickupPreview } from './preview';

export default async function Page({ searchParams }: { searchParams: Promise<{ step?: string }> }) {
  if (process.env.NODE_ENV !== 'development') notFound();
  const { step } = await searchParams;
  return <PickupPreview step={step === 'handed' || step === 'waiting' ? step : 'open'} />;
}
