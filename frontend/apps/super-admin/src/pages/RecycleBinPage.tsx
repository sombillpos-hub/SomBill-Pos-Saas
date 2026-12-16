import RecycleBinPage from '@sombill/shared-ui/pos/RecycleBinPage';
import { useHq } from '../features/HqContext';

export default function HqRecycleBinPage() {
  const { branches, scopeIds } = useHq();
  const scoped = branches
    .filter((b) => scopeIds.includes(b.id))
    .map((b) => ({
      id: b.id,
      name: b.name,
      currency: b.currency,
      timezone: b.timezone,
    }));

  return <RecycleBinPage hqMode branches={scoped} />;
}
