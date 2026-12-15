import { Chess } from 'chess.js'
import { OPENINGS } from './openings'

interface BookSequence {
  name: string
  moves: string[]
}

const ECO_SEQUENCES: BookSequence[] = [
  // Duplo Peão do Rei (1.e4 e5)
  {
    name: 'Abertura Espanhola (Ruy Lopez)',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Ba4', 'Nf6', 'O-O', 'Be7', 'Re1', 'b5', 'Bb3', 'd6', 'c3', 'O-O'],
  },
  {
    name: 'Espanhola — Defesa Berlim',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'Nf6', 'O-O', 'Nxe4', 'd4', 'Nd6', 'Bxc6', 'dxc6', 'dxe5', 'Nf5'],
  },
  {
    name: 'Espanhola — Variante das Trocas',
    moves: ['e4', 'e5', 'Nf3', 'Nc6', 'Bb5', 'a6', 'Bxc6', 'dxc6', 'O-O', 'f6'],
  },
  {
    name: 'Defesa Petrov (Russa)',
    moves: ['e4', 'e5', 'Nf3', 'Nf6', 'Nxe5', 'd6', 'Nf3', 'Nxe4', 'd4', 'd5', 'Bd3'],
  },
  {
    name: 'Defesa Filidor',
    moves: ['e4', 'e5', 'Nf3', 'd6', 'd4', 'exd4', 'Nxd4', 'Nf6', 'Nc3'],
  },
  {
    name: 'Abertura do Bispo',
    moves: ['e4', 'e5', 'Bc4', 'Nf6', 'd3', 'Nc6', 'Nf3', 'Bc5'],
  },
  {
    name: 'Abertura Vienense',
    moves: ['e4', 'e5', 'Nc3', 'Nf6', 'Bc4', 'Nc6', 'd3', 'Bb4'],
  },
  {
    name: 'Gambito do Rei',
    moves: ['e4', 'e5', 'f4', 'exf4', 'Nf3', 'g5', 'Bc4'],
  },
  // Defesa Siciliana (1.e4 c5)
  {
    name: 'Defesa Siciliana',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'a6'],
  },
  {
    name: 'Siciliana — Dragão',
    moves: ['e4', 'c5', 'Nf3', 'd6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'g6', 'Be3', 'Bg7', 'f3', 'O-O'],
  },
  {
    name: 'Siciliana — Clássica / Scheveningen',
    moves: ['e4', 'c5', 'Nf3', 'e6', 'd4', 'cxd4', 'Nxd4', 'Nc6', 'Nc3', 'Qc7'],
  },
  {
    name: 'Siciliana — Sveshnikov',
    moves: ['e4', 'c5', 'Nf3', 'Nc6', 'd4', 'cxd4', 'Nxd4', 'Nf6', 'Nc3', 'e5', 'Ndb5', 'd6'],
  },
  {
    name: 'Siciliana — Variante Alapin',
    moves: ['e4', 'c5', 'c3', 'd5', 'exd5', 'Qxd5', 'd4', 'Nf6', 'Nf3'],
  },
  {
    name: 'Siciliana Fechada',
    moves: ['e4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7', 'd3'],
  },
  // Defesa Francesa (1.e4 e6)
  {
    name: 'Defesa Francesa — Winawer',
    moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Bb4', 'e5', 'c5', 'a3', 'Bxc3+', 'bxc3'],
  },
  {
    name: 'Defesa Francesa — Clássica',
    moves: ['e4', 'e6', 'd4', 'd5', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e5', 'Nfd7'],
  },
  {
    name: 'Defesa Francesa — Tarrasch',
    moves: ['e4', 'e6', 'd4', 'd5', 'Nd2', 'c5', 'exd5', 'exd5'],
  },
  {
    name: 'Defesa Francesa — Avanço',
    moves: ['e4', 'e6', 'd4', 'd5', 'e5', 'c5', 'c3', 'Nc6', 'Nf3', 'Qb6'],
  },
  // Outras respostas a 1.e4
  {
    name: 'Defesa Escandinava',
    moves: ['e4', 'd5', 'exd5', 'Qxd5', 'Nc3', 'Qa5', 'd4', 'Nf6', 'Nf3'],
  },
  {
    name: 'Defesa Pirc',
    moves: ['e4', 'd6', 'd4', 'Nf6', 'Nc3', 'g6', 'Nf3', 'Bg7', 'Be2', 'O-O'],
  },
  {
    name: 'Defesa Moderna',
    moves: ['e4', 'g6', 'd4', 'Bg7', 'Nc3', 'd6'],
  },
  {
    name: 'Defesa Alekhine',
    moves: ['e4', 'Nf6', 'e5', 'Nd5', 'd4', 'd6', 'Nf3'],
  },
  // Gambito da Dama e 1.d4 d5
  {
    name: 'Gambito da Dama Recusado',
    moves: ['d4', 'd5', 'c4', 'e6', 'Nc3', 'Nf6', 'Bg5', 'Be7', 'e3', 'O-O', 'Nf3'],
  },
  {
    name: 'Gambito da Dama Aceito',
    moves: ['d4', 'd5', 'c4', 'dxc4', 'Nf3', 'Nf6', 'e3', 'e6', 'Bxc4', 'c5'],
  },
  {
    name: 'Defesa Eslava',
    moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'dxc4', 'a4', 'Bf5'],
  },
  {
    name: 'Defesa Semi-Eslava',
    moves: ['d4', 'd5', 'c4', 'c6', 'Nf3', 'Nf6', 'Nc3', 'e6', 'e3', 'Nbd7'],
  },
  {
    name: 'Sistema Londres',
    moves: ['d4', 'd5', 'Bf4', 'Nf6', 'e3', 'c5', 'c3', 'Nc6', 'Nd2'],
  },
  // Defesas Índias e outros sistemas
  {
    name: 'Defesa Índia do Rei',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'Bg7', 'e4', 'd6', 'Nf3', 'O-O', 'Be2', 'e5'],
  },
  {
    name: 'Defesa Grünfeld',
    moves: ['d4', 'Nf6', 'c4', 'g6', 'Nc3', 'd5', 'cxd5', 'Nxd5', 'e4', 'Nxc3', 'bxc3', 'Bg7'],
  },
  {
    name: 'Defesa Nimzoíndia',
    moves: ['d4', 'Nf6', 'c4', 'e6', 'Nc3', 'Bb4', 'e3', 'O-O', 'Bd3', 'd5', 'Nf3'],
  },
  {
    name: 'Defesa Índia da Dama',
    moves: ['d4', 'Nf6', 'c4', 'e6', 'Nf3', 'b6', 'g3', 'Bb7', 'Bg2', 'Be7'],
  },
  {
    name: 'Abertura Catalã',
    moves: ['d4', 'Nf6', 'c4', 'e6', 'g3', 'd5', 'Bg2', 'Be7', 'Nf3', 'O-O'],
  },
  {
    name: 'Defesa Holandesa',
    moves: ['d4', 'f5', 'g3', 'Nf6', 'Bg2', 'e6', 'Nf3', 'Be7'],
  },
  {
    name: 'Abertura Inglesa',
    moves: ['c4', 'e5', 'Nc3', 'Nf6', 'Nf3', 'Nc6', 'g3', 'd5', 'cxd5', 'Nxd5'],
  },
  {
    name: 'Abertura Inglesa Simétrica',
    moves: ['c4', 'c5', 'Nc3', 'Nc6', 'g3', 'g6', 'Bg2', 'Bg7', 'Nf3'],
  },
  {
    name: 'Abertura Réti',
    moves: ['Nf3', 'd5', 'c4', 'd4', 'e3', 'Nc6', 'exd4', 'Nxd4'],
  },
]

export function normalizeBookFen(fen: string): string {
  return fen.split(' ').slice(0, 4).join(' ')
}

let cachedBookMap: Map<string, string> | null = null

function addLineToBook(map: Map<string, string>, name: string, sans: string[]): void {
  const chess = new Chess()
  for (const san of sans) {
    const beforeKey = normalizeBookFen(chess.fen())
    try {
      const move = chess.move(san)
      if (!move) {
        break
      }
      const uci = `${move.from}${move.to}${move.promotion ?? ''}`
      const lookupKey = `${beforeKey}|${uci}`
      if (!map.has(lookupKey)) {
        map.set(lookupKey, name)
      }
    } catch {
      break
    }
  }
}

function getBookMap(): Map<string, string> {
  if (cachedBookMap) {
    return cachedBookMap
  }
  const map = new Map<string, string>()

  for (const opening of OPENINGS) {
    for (const line of opening.lines) {
      addLineToBook(
        map,
        `${opening.name} — ${line.name}`,
        line.moves.map((m) => m.san),
      )
    }
  }

  for (const seq of ECO_SEQUENCES) {
    addLineToBook(map, seq.name, seq.moves)
  }

  cachedBookMap = map
  return map
}

export function findBookMove(
  fenBefore: string,
  uci: string | null | undefined,
): { openingName: string } | null {
  if (!uci || uci.length < 4) {
    return null
  }
  const normalizedUci = uci.trim().toLowerCase()
  const key = `${normalizeBookFen(fenBefore)}|${normalizedUci}`
  const openingName = getBookMap().get(key)
  if (!openingName) {
    return null
  }
  return { openingName }
}

export function getOpeningBookEntryCount(): number {
  return getBookMap().size
}
