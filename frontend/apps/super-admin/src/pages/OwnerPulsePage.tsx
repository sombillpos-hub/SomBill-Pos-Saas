import OwnerPulsePage from '@sombill/shared-ui/pos/OwnerPulsePage';
import { useHq } from '../features/HqContext';

export default function HqOwnerPulsePage() {
  const { branches, scopeIds } = useHq();
  const scoped = branches
    .filter((b) => scopeIds.includes(b.id))
    .map((b) => ({
      id: b.id,
      name: b.name,
      currency: b.currency,
      timezone: b.timezone,
    }));

  return <OwnerPulsePage hqMode branches={scoped} />;
}
