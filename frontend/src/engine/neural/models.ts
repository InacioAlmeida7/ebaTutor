export type EngineKind = 'stockfish' | 'maia' | 'lc0'

export type Lc0ModelId = 'tinygyal-8' | 'lc0-10-4238' | 't1-256x10'

export interface NeuralModelSpec {
  id: string
  engine: 'maia' | 'lc0'
  name: string
  shortLabel: string
  eloLabel: string
  description: string
  url: string
  sizeBytes: number
  temperature: number
  hostedOnSite: boolean
}

export const NEURAL_CACHE_NAME = 'ebatutor-neural-models-v1'

export const MAIA_RATINGS = [1100, 1200, 1300, 1400, 1500, 1600, 1700, 1800, 1900] as const

const MAIA_SIZE_BY_RATING: Record<number, number> = {
  1100: 3_484_716,
  1200: 3_483_901,
  1300: 3_483_901,
  1400: 3_483_901,
  1500: 3_484_716,
  1600: 3_483_901,
  1700: 3_483_901,
  1800: 3_483_901,
  1900: 3_484_716,
}

export const MAIA_MODELS: NeuralModelSpec[] = MAIA_RATINGS.map((rating) => ({
  id: `maia-${rating}`,
  engine: 'maia',
  name: `Maia ${rating}`,
  shortLabel: `${rating}`,
  eloLabel: `${rating} Elo humano`,
  description: `Rede neural treinada em partidas humanas de ${rating} Elo (hospedada na Vercel).`,
  url: `/models/maia-${rating}.onnx`,
  sizeBytes: MAIA_SIZE_BY_RATING[rating] ?? 3_484_716,
  temperature: 0.25,
  hostedOnSite: true,
}))

export const MAIA_TOTAL_BYTES = MAIA_MODELS.reduce((sum, m) => sum + m.sizeBytes, 0)

export const LC0_MODELS: NeuralModelSpec[] = [
  {
    id: 'tinygyal-8',
    engine: 'lc0',
    name: 'Lc0 Leve (TinyGyal)',
    shortLabel: 'Leve',
    eloLabel: '~1200–1500 Elo',
    description: 'Rede compacta Lc0 (~1,2 MB), download rápido e estilo dinâmico.',
    url: 'https://huggingface.co/lczerolens/tinygyal-8/resolve/main/model.onnx',
    sizeBytes: 1_229_348,
    temperature: 0.15,
    hostedOnSite: false,
  },
  {
    id: 'lc0-10-4238',
    engine: 'lc0',
    name: 'Lc0 Padrão (128x10)',
    shortLabel: 'Padrão',
    eloLabel: '~2000–2400 Elo',
    description: 'Rede clássica 128x10 do Leela Chess Zero (~15,2 MB), jogo posicional forte.',
    url: 'https://huggingface.co/lczerolens/lc0-10-4238/resolve/main/model.onnx',
    sizeBytes: 15_152_179,
    temperature: 0.08,
    hostedOnSite: false,
  },
  {
    id: 't1-256x10',
    engine: 'lc0',
    name: 'Lc0 Forte (T1-256x10)',
    shortLabel: 'Forte',
    eloLabel: '~2600+ Elo',
    description: 'Transformer destilado Lc0 (~80,9 MB), força de mestre no navegador.',
    url: 'https://huggingface.co/lczerolens/t1-256x10-distilled-swa-2432500/resolve/main/model.onnx',
    sizeBytes: 80_896_651,
    temperature: 0.05,
    hostedOnSite: false,
  },
]

export const ALL_NEURAL_MODELS: NeuralModelSpec[] = [...MAIA_MODELS, ...LC0_MODELS]

export const ALL_NEURAL_TOTAL_BYTES = ALL_NEURAL_MODELS.reduce((sum, m) => sum + m.sizeBytes, 0)

export function getMaiaModel(rating: number): NeuralModelSpec {
  const rounded = Math.round(rating / 100) * 100
  const clamped = Math.max(1100, Math.min(1900, rounded))
  return MAIA_MODELS.find((m) => m.id === `maia-${clamped}`) ?? MAIA_MODELS[4]
}

export function getLc0Model(modelId: string): NeuralModelSpec {
  return LC0_MODELS.find((m) => m.id === modelId) ?? LC0_MODELS[1]
}

export function getNeuralModelById(id: string): NeuralModelSpec | undefined {
  return ALL_NEURAL_MODELS.find((m) => m.id === id)
}
