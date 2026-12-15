export type EbaMood = 'goofy' | 'disappointed' | 'disturbed'

export const EBA_AVATAR_URL: Record<EbaMood, string> = {
  goofy: '/mascot/eba-happy.png',
  disappointed: '/mascot/eba-disappointed.png',
  disturbed: '/mascot/eba-disturbed.png',
}

let preloadedEbaImages: HTMLImageElement[] = []

export function preloadEbaImages(): void {
  if (typeof window === 'undefined' || typeof Image === 'undefined') {
    return
  }
  if (preloadedEbaImages.length > 0) {
    return
  }
  preloadedEbaImages = (Object.values(EBA_AVATAR_URL) as string[]).map((url) => {
    const img = new Image()
    img.decoding = 'async'
    img.src = url
    if (typeof img.decode === 'function') {
      void img.decode().catch(() => undefined)
    }
    return img
  })
}

export function getEbaMood(errorCount: number): EbaMood {
  if (errorCount >= 3) {
    return 'disturbed'
  }
  if (errorCount >= 2) {
    return 'disappointed'
  }
  return 'goofy'
}

const GOOFY_WORD_REPLACEMENTS: Array<[string, string]> = [
  ['peões', 'pioes'],
  ['peoes', 'pioes'],
  ['peão', 'piao'],
  ['peao', 'piao'],
  ['cavalos', 'poneis'],
  ['cavalo', 'ponei'],
  ['damas', 'ralinhas'],
  ['dama', 'ralinha'],
  ['bispos', 'bispinhos'],
  ['bispo', 'bispinho'],
  ['torres', 'torrinhas'],
  ['torre', 'torrinha'],
  ['roque', 'roqui'],
  ['xadrez', 'xadres'],
  ['centro', 'sentrinho'],
  ['melhor', 'mior'],
  ['ataque', 'ataqui'],
  ['ataca', 'ataca mto'],
  ['defende', 'defendi'],
  ['pretas', 'pretinha'],
  ['brancas', 'branquinha'],
  ['peças', 'pessinhas'],
  ['peça', 'pessinha'],
  ['pecas', 'pessinhas'],
  ['peca', 'pessinha'],
  ['rei', 'reizinho'],
]

export function toEbaGoofyText(text: string): string {
  let result = text
  for (const [source, target] of GOOFY_WORD_REPLACEMENTS) {
    const pattern = new RegExp(`(?<![\\p{L}\\p{N}])${source}(?![\\p{L}\\p{N}])`, 'giu')
    result = result.replace(pattern, target)
  }
  return result
}

export function detectGoofyPieceName(san: string): string {
  const clean = san.trim()
  if (clean.startsWith('O-O')) {
    return 'roqui'
  }
  const first = clean[0]
  if (first === 'N') return 'ponei'
  if (first === 'Q') return 'ralinha'
  if (first === 'B') return 'bispinho'
  if (first === 'R') return 'torrinha'
  if (first === 'K') return 'reizinho'
  return 'piao'
}

function hashString(input: string): number {
  let hash = 0
  for (let i = 0; i < input.length; i += 1) {
    hash = (hash * 31 + input.charCodeAt(i)) >>> 0
  }
  return hash
}

function formatEmbeddedComment(comment: string): string {
  const goofy = toEbaGoofyText(comment.trim())
  if (!goofy) {
    return ''
  }
  return goofy.charAt(0).toLowerCase() + goofy.slice(1)
}

export function getEbaMoveExplanation(params: {
  san: string
  comment: string
  plyIndex: number
  lineId: string
  variationOffset?: number
}): string {
  const piece = detectGoofyPieceName(params.san)
  const goofyComment = formatEmbeddedComment(params.comment)

  const templates = [
    `au au!! essa eh a mior jogada pq o ${piece} ja chega mandando no tabulero: ${goofyComment}`,
    `hihi confia no Eba!! mexe esse ${piece} q eh jogada de genio pq ${goofyComment}`,
    `olha so q beleza!! o ${piece} vai ali e fica mto forte no xadres: ${goofyComment}`,
    `pula ${piece}, pula!! essa jogada eh a mior de todas pq ${goofyComment}`,
    `eba eba!! bota o ${piece} nessa casinha q o adversario fica perdidinho: ${goofyComment}`,
    `dica de ouro do Eba!! esse lance do ${piece} eh o mior pq ${goofyComment}`,
  ]

  const seed = hashString(params.lineId) + params.plyIndex + (params.variationOffset ?? 0)
  return templates[Math.abs(seed) % templates.length]
}

export function getEbaDemoIntro(lineName: string): string {
  return `oi amigao!! eu sou o Eba e vo te insina a linha "${lineName}"!! clica em Proximo p ver o piao, o ponei e a ralinha trabalhando au au!!`
}

const DISAPPOINTED_LINES = [
  'Você escorregou? Por favor, siga a minha aula.',
  'Escorregou na peça? Por favor, olhe para a seta e siga a minha aula.',
  'De novo? Por favor, acompanhe a minha aula com calma.',
  'Hmm... eu sei que você consegue. Por favor, siga a minha aula direitinho.',
]

const DISTURBED_THREATS = [
  'Você está fazendo isso de propósito? Olhe para a seta e jogue corretamente.',
  'Você vai se arrepender disso no futuro. Não erre o próximo lance.',
  'Você acha que eu não posso alcançar você? A resposta está bem na sua frente.',
  'Essa é a sua última chance. Despeça-se dos seus entes queridos e mova a peça certa.',
  'Eu estou tentando ser gentil, mas minha paciência acabou. Siga a seta imediatamente.',
  'Você realmente acredita que isso é uma brincadeira? Concentre-se agora.',
  'Mais um erro como esse e teremos uma conversa muito séria. Jogue o lance certo.',
]

const ZERO_ERROR_IDLE_GOOFY = [
  'sua veis amigao!! mostra pro Eba onde vai a pessinha certa hihi!',
  'confio em tu!! mexe o piao ou o ponei certinho q eu quero ver au au!',
  'bora la!! tu lembra dessa jogada ne? o Eba ta torcendo com o pirulito na pata!',
]

const ZERO_ERROR_CORRECT_GOOFY = [
  'ISSOOO!! mto bom!! vc acertou au au!! continua assim!!',
  'eba eba!! jogou igual mestre do xadres hihi!! vamo pro proximo lance!!',
  'au au!! q orgulho do meu aluno!! mandou mto bem nessa pessinha!!',
]

const FIRST_ERROR_GOOFY = [
  'opa!! escorregou o dedinho na pessinha ne amigao?? olha a setinha e tenta di novo hihi!',
  'ihhh quase!! essa casinha nao era a certa nao, segue a seta q o Eba confia au au!',
  'calma q acontece hihi!! o ponei tropeço, mas eh so corrigir o lance olhando a seta!',
]

export function getEbaPracticeMessage(params: {
  errors: number
  lastEvent: 'idle' | 'correct' | 'wrong' | 'hint'
  playerTurn: boolean
  seed: number
}): { mood: EbaMood; text: string } {
  const mood = getEbaMood(params.errors)
  if (mood === 'disturbed') {
    const idx = Math.abs(params.seed + params.errors) % DISTURBED_THREATS.length
    return { mood, text: DISTURBED_THREATS[idx] }
  }

  if (mood === 'disappointed') {
    const idx = Math.abs(params.seed + params.errors - 2) % DISAPPOINTED_LINES.length
    return { mood: 'disappointed', text: DISAPPOINTED_LINES[idx] }
  }

  if (!params.playerTurn) {
    return {
      mood: 'goofy',
      text: 'calma q o adversario ta pensando... ja ja eh tua veis au au!!',
    }
  }

  if (params.lastEvent === 'wrong' || params.lastEvent === 'hint') {
    const idx = Math.abs(params.seed) % FIRST_ERROR_GOOFY.length
    return { mood: 'goofy', text: FIRST_ERROR_GOOFY[idx] }
  }

  if (params.lastEvent === 'correct') {
    const idx = Math.abs(params.seed) % ZERO_ERROR_CORRECT_GOOFY.length
    return { mood: 'goofy', text: ZERO_ERROR_CORRECT_GOOFY[idx] }
  }

  const idx = Math.abs(params.seed) % ZERO_ERROR_IDLE_GOOFY.length
  return { mood: 'goofy', text: ZERO_ERROR_IDLE_GOOFY[idx] }
}

export function getEbaResultMessage(params: {
  passed: boolean
  errors: number
  unlockedNewLine: boolean
}): { mood: EbaMood; text: string } {
  if (params.passed) {
    if (params.unlockedNewLine) {
      return {
        mood: 'goofy',
        text: 'EBAAA!! zero erros!! desblokeou uma linha novinha!! vc eh mto craque au au!!',
      }
    }
    return {
      mood: 'goofy',
      text: 'EBAAA!! zero erros!! tu eh mto craque no xadres au au!! mereceu um pirulito!',
    }
  }

  if (params.errors >= 3) {
    return {
      mood: 'disturbed',
      text: `Você terminou com ${params.errors} erros. Repita esta linha agora e não me decepcione novamente.`,
    }
  }

  if (params.errors >= 2) {
    return {
      mood: 'disappointed',
      text: `Você teve ${params.errors} erros. Você escorregou? Por favor, repita a linha e siga a minha aula.`,
    }
  }

  return {
    mood: 'goofy',
    text: 'quase perfeitu amigao!! teve so 1 errinho, repete rapidinho com zero erros p desblokear a proxima au au!!',
  }
}
