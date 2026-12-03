import { pageMetadata } from '@/lib/seo';
import { PublicShell } from '@/components/experience/public-shell';
import { PublicDiscovery } from '@/components/discovery/public-discovery';

export const metadata = pageMetadata('/cotizar');
export default function Page() {
  return <PublicShell><PublicDiscovery/></PublicShell>;
}
