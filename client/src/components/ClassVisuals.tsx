import {
  Crosshair,
  Flame,
  FlaskConical,
  Heart,
  Music,
  Shield,
  Skull,
  Sparkles,
  Sword,
  Swords,
  Wand2,
} from 'lucide-react';
import type { HeroClassId, HeroClassName, UnlockableClassId } from '@shared/types';

export const CLASS_UNLOCK_HINTS: Record<UnlockableClassId, string> = {
  ladino:
    'Derrote o Rei Bandido e seu bando na estrada (Evento: Emboscada do Rei Bandido) para liberar o Ladino.',
  lanceiro:
    'Vença o duelo contra o Campeão da Lança na ponte quebrada (Evento: Ponte do Guarda Caído) para liberar o Lanceiro.',
  berserker:
    'Derrote o Chefe Bárbaro no julgamento de sangue (Evento: Arena dos Clãs Sangrentos) para liberar o Berserker.',
  bardo:
    'Derrote as Fadas Ladras de Voz e resgate a melodia perdida (Evento: A Caravana Silenciada) para liberar o Bardo.',
  necromante:
    'Supere o Acólito Lich na cripta profana (Evento: Cripta do Pacto Profano) para liberar o Necromante.',
  alquimista:
    'Destrua os Golens Instáveis no laboratório em chamas (Evento: Laboratório em Chamas) para liberar o Alquimista.',
};

export function getUnlockHintForClass(classId: HeroClassId): string | null {
  if (classId in CLASS_UNLOCK_HINTS) {
    return CLASS_UNLOCK_HINTS[classId as UnlockableClassId];
  }
  return null;
}

export function ClassIcon({
  name,
  className,
}: {
  name: HeroClassName | string;
  className?: string;
}) {
  switch (name) {
    case 'Cavaleiro':
      return <Shield className={className} />;
    case 'Curandeiro':
      return <Heart className={className} />;
    case 'Arqueira':
      return <Crosshair className={className} />;
    case 'Mago':
      return <Wand2 className={className} />;
    case 'Ladino':
      return <Swords className={className} />;
    case 'Lanceiro':
      return <Sword className={className} />;
    case 'Berserker':
      return <Flame className={className} />;
    case 'Bardo':
      return <Music className={className} />;
    case 'Necromante':
      return <Skull className={className} />;
    case 'Alquimista':
      return <FlaskConical className={className} />;
    default:
      return <Sparkles className={className} />;
  }
}
