export type PlayerColor = 'white' | 'black'

export interface OpeningMoveStep {
  san: string
  comment: string
}

export interface OpeningLine {
  id: string
  name: string
  summary: string
  moves: OpeningMoveStep[]
}

export interface OpeningDefinition {
  id: string
  name: string
  playerColor: PlayerColor
  description: string
  lines: OpeningLine[]
}
