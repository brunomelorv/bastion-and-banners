import { RaceDef, RaceId } from './types';

export const RACES: Record<RaceId, RaceDef> = {
  orcs: {
    id: 'orcs',
    name: 'Orcs da Horda de Ferro',
    epithet: 'Brutalidade & Força Numérica',
    description:
      'Guerreiros implacáveis com alto dano físico, vitalidade superior e custo acessível para dominar o campo pela força bruta.',
    playstyle: 'Alto dano físico • Custo acessível • Linha de frente resistente',
    icon: '🪓',
    primaryColor: 0x3f7d3a,
    secondaryColor: 0x264424,
    accentColor: 0xd97706,
    cssColor: '#4e9a46',
    cssAccent: '#f59e0b',
    passive: {
      name: 'Fúria da Horda',
      description: '+20% de dano físico e +16% de vida máxima para todas as unidades Orcs.',
      damageMultiplier: 1.2,
      hpMultiplier: 1.16,
    },
  },
  vampires: {
    id: 'vampires',
    name: 'Vampiros da Corte Carmesim',
    epithet: 'Roubo de Vida & Velocidade Letal',
    description:
      'Predadores aristocráticos que drenam a vitalidade inimiga a cada golpe e atacam com rapidez sobrenatural.',
    playstyle: 'Roubo de vida • Alta velocidade de ataque • Sustentação contínua',
    icon: '🦇',
    primaryColor: 0x9b1c31,
    secondaryColor: 0x3b0b18,
    accentColor: 0xe11d48,
    cssColor: '#be123c',
    cssAccent: '#fb7185',
    passive: {
      name: 'Sede de Sangue',
      description: '25% de roubo de vida em ataques, +15% de velocidade de ataque e +10% de vida máxima.',
      lifesteal: 0.25,
      attackSpeedMultiplier: 1.15,
      hpMultiplier: 1.1,
    },
  },
  elves: {
    id: 'elves',
    name: 'Elfos da Floresta Estelar',
    epithet: 'Alcance, Precisão & Críticos',
    description:
      'Arqueiros e guardiões ágeis que abatem ameaças antes mesmo que se aproximem, com disparos rápidos e golpes críticos precisos.',
    playstyle: 'Grande alcance • Ataques rápidos • Alta taxa de acerto crítico',
    icon: '🏹',
    primaryColor: 0x0f766e,
    secondaryColor: 0x133b3b,
    accentColor: 0x34d399,
    cssColor: '#0d9488',
    cssAccent: '#34d399',
    passive: {
      name: 'Olhos da Floresta',
      description: '+15% de alcance, +8% de velocidade de ataque e 20% de chance de crítico (1.7x).',
      rangeMultiplier: 1.15,
      attackSpeedMultiplier: 1.08,
      critChance: 0.2,
      critMultiplier: 1.7,
    },
  },
  paladins: {
    id: 'paladins',
    name: 'Paladinos da Aurora Dourada',
    epithet: 'Defesa Impenetrável & Cura Sagrada',
    description:
      'Ordem sagrada de protetores blindados, curandeiros devotos e porta-estandartes capazes de sustentar batalhas prolongadas.',
    playstyle: 'Alta mitigação de dano • Curas amplificadas • Escudos protetores',
    icon: '🛡️',
    primaryColor: 0xb45309,
    secondaryColor: 0x422006,
    accentColor: 0xfacc15,
    cssColor: '#d97706',
    cssAccent: '#fde047',
    passive: {
      name: 'Égide Sagrada',
      description: '9,5% de redução de dano recebido e +10% de eficácia em curas e escudos.',
      damageReduction: 0.095,
      healPowerMultiplier: 1.1,
    },
  },
};

export const RACE_LIST: RaceDef[] = Object.values(RACES);
