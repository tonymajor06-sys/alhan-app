import { useLocalSearchParams } from 'expo-router';

import { SaintPage } from '@/components/saint-tab';
import { saintsInOrder } from '@/data/calendar-day';

// One saint of Hymns > Other with all of their hymns (Veneration, Doxology, Intercessions...)
export async function generateStaticParams(): Promise<Record<string, string>[]> {
  return ['every-saint', ...saintsInOrder].map((saint) => ({ season: 'other', saint }));
}

export default function SaintScreen() {
  const { saint } = useLocalSearchParams<{ saint: string }>();
  return <SaintPage saint={saint ?? ''} />;
}
