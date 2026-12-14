import type { OpeningDefinition } from './types'

export const OPENINGS: OpeningDefinition[] = [
  {
    id: 'italian',
    name: 'Abertura Italiana',
    playerColor: 'white',
    description: 'Desenvolvimento clássico e direto mirando o ponto fraco f7.',
    lines: [
      {
        id: 'italian-l1',
        name: 'Posição Italiana',
        summary: '1.e4 e5 2.Nf3 Nc6 3.Bc4 — base da abertura com ataque ao centro e a f7.',
        moves: [
          {
            san: 'e4',
            comment: 'Ocupa o centro e abre caminhos para o bispo de casas claras e a dama.',
          },
          {
            san: 'e5',
            comment: 'As pretas respondem simetricamente, disputando o controle de d4.',
          },
          {
            san: 'Nf3',
            comment: 'Desenvolve o cavalo atacando o peão de e5 e preparando o roque curto.',
          },
          {
            san: 'Nc6',
            comment: 'Defende o peão de e5 com desenvolvimento natural de peça.',
          },
          {
            san: 'Bc4',
            comment: 'O bispo aponta diretamente para f7, a casa mais vulnerável das pretas.',
          },
        ],
      },
      {
        id: 'italian-l2',
        name: 'Giuoco Piano (3...Bc5)',
        summary: '1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.c3 — prepara d4 para dominar o centro.',
        moves: [
          {
            san: 'e4',
            comment: 'Reivindica o centro desde o primeiro lance.',
          },
          {
            san: 'e5',
            comment: 'Resposta clássica mantendo equilíbrio central.',
          },
          {
            san: 'Nf3',
            comment: 'Desenvolvimento rápido com pressão imediata sobre e5.',
          },
          {
            san: 'Nc6',
            comment: 'Protege e5 e mantém controle sobre d4.',
          },
          {
            san: 'Bc4',
            comment: 'Posiciona o bispo na diagonal ativa a2-g8.',
          },
          {
            san: 'Bc5',
            comment: 'Giuoco Piano: as pretas também miram f2 e desenvolvem o bispo.',
          },
          {
            san: 'c3',
            comment: 'Prepara o avanço d4 com apoio de peão para formar um centro forte.',
          },
        ],
      },
      {
        id: 'italian-l3',
        name: 'Defesa dos Dois Cavalos (3...Nf6)',
        summary: '1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.d3 — protege e4 com solidez e prepara o roque.',
        moves: [
          {
            san: 'e4',
            comment: 'Controla d5 e f5 e libera duas peças.',
          },
          {
            san: 'e5',
            comment: 'Impede que as brancas joguem d4 sem disputa.',
          },
          {
            san: 'Nf3',
            comment: 'Ataca e5 e prepara o roque.',
          },
          {
            san: 'Nc6',
            comment: 'Defende e5 naturalmente.',
          },
          {
            san: 'Bc4',
            comment: 'Completa o esquema inicial da Italiana.',
          },
          {
            san: 'Nf6',
            comment: 'Defesa dos Dois Cavalos: contra-ataque imediato no peão de e4.',
          },
          {
            san: 'd3',
            comment: 'Defende e4 com firmeza, libera o bispo de c1 e mantém a posição sólida.',
          },
        ],
      },
    ],
  },
  {
    id: 'scotch',
    name: 'Abertura Escocesa',
    playerColor: 'white',
    description: 'Rompe o centro logo no terceiro lance para abrir linhas de ataque.',
    lines: [
      {
        id: 'scotch-l1',
        name: 'Abertura Escocesa',
        summary: '1.e4 e5 2.Nf3 Nc6 3.d4 — golpe central imediato para ganhar espaço.',
        moves: [
          {
            san: 'e4',
            comment: 'Lance de abertura direto pelo domínio do centro.',
          },
          {
            san: 'e5',
            comment: 'As pretas igualam a presença no centro.',
          },
          {
            san: 'Nf3',
            comment: 'Desenvolve atacando e5.',
          },
          {
            san: 'Nc6',
            comment: 'Defende e5 e controla d4.',
          },
          {
            san: 'd4',
            comment: 'Marca a Escocesa: desafia e5 imediatamente e abre a coluna d.',
          },
        ],
      },
      {
        id: 'scotch-l2',
        name: 'Captura Principal (3...exd4)',
        summary: '1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4 — retoma de cavalo no centro.',
        moves: [
          {
            san: 'e4',
            comment: 'Estabelece o peão central.',
          },
          {
            san: 'e5',
            comment: 'Resposta padrão no duplo peão do rei.',
          },
          {
            san: 'Nf3',
            comment: 'Pressiona e5 e apoia d4.',
          },
          {
            san: 'Nc6',
            comment: 'Defende e5 e adiciona um defensor em d4.',
          },
          {
            san: 'd4',
            comment: 'Força as pretas a resolverem a tensão central.',
          },
          {
            san: 'exd4',
            comment: 'Captura quase obrigatória para não ceder vantagem espacial às brancas.',
          },
          {
            san: 'Nxd4',
            comment: 'O cavalo assume posto central ativo com linhas abertas para os bispos.',
          },
        ],
      },
      {
        id: 'scotch-l3',
        name: 'Variante Clássica (4...Bc5)',
        summary: '1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4 Bc5 5.Be3 — consolida o cavalo central.',
        moves: [
          {
            san: 'e4',
            comment: 'Abre o centro desde o início.',
          },
          {
            san: 'e5',
            comment: 'Mantém presença central.',
          },
          {
            san: 'Nf3',
            comment: 'Ataca e5 e prepara d4.',
          },
          {
            san: 'Nc6',
            comment: 'Defende e5 com o cavalo.',
          },
          {
            san: 'd4',
            comment: 'Ruptura central da Escocesa.',
          },
          {
            san: 'exd4',
            comment: 'Troca inevitável para manter o equilíbrio.',
          },
          {
            san: 'Nxd4',
            comment: 'Centraliza o cavalo branco.',
          },
          {
            san: 'Bc5',
            comment: 'As pretas pressionam o cavalo de d4 com o bispo e ameaçam dobrar peões.',
          },
          {
            san: 'Be3',
            comment: 'Defende o cavalo de d4, desenvolve uma peça e ameaça ganhar tempo sobre Bc5.',
          },
        ],
      },
    ],
  },
  {
    id: 'caro-kann',
    name: 'Defesa Caro-Kann',
    playerColor: 'black',
    description: 'Defesa sólida para as pretas que prepara d5 com apoio e estrutura saudável.',
    lines: [
      {
        id: 'caro-kann-l1',
        name: 'Estrutura Caro-Kann',
        summary: '1.e4 c6 2.d4 d5 — contesta o centro branco mantendo o bispo de c8 livre.',
        moves: [
          {
            san: 'e4',
            comment: 'As brancas abrem com o peão do rei.',
          },
          {
            san: 'c6',
            comment: 'Prepara ...d5 apoiado por peão sem bloquear a saída do bispo de c8.',
          },
          {
            san: 'd4',
            comment: 'As brancas ocupam o centro completo com dois peões.',
          },
          {
            san: 'd5',
            comment: 'Golpeia o centro branco imediatamente, desafiando e4.',
          },
        ],
      },
      {
        id: 'caro-kann-l2',
        name: 'Variante do Avanço (3.e5)',
        summary: '1.e4 c6 2.d4 d5 3.e5 Bf5 — ativa o bispo fora da cadeia de peões.',
        moves: [
          {
            san: 'e4',
            comment: 'Lance inicial das brancas.',
          },
          {
            san: 'c6',
            comment: 'Prepara d5 com base sólida.',
          },
          {
            san: 'd4',
            comment: 'Constrói o centro clássico.',
          },
          {
            san: 'd5',
            comment: 'Ataca e4 e força decisão das brancas.',
          },
          {
            san: 'e5',
            comment: 'Variante do Avanço: fecha o centro para ganhar espaço na ala do rei.',
          },
          {
            san: 'Bf5',
            comment: 'Principal vantagem da Caro-Kann: desenvolve o bispo antes de jogar ...e6.',
          },
        ],
      },
      {
        id: 'caro-kann-l3',
        name: 'Variante Clássica (3.Nc3)',
        summary: '1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Bf5 — neutraliza e4 e desenvolve o bispo.',
        moves: [
          {
            san: 'e4',
            comment: 'Abertura do peão do rei.',
          },
          {
            san: 'c6',
            comment: 'Prepara a resposta central.',
          },
          {
            san: 'd4',
            comment: 'As brancas reforçam o centro.',
          },
          {
            san: 'd5',
            comment: 'Coloca pressão direta sobre e4.',
          },
          {
            san: 'Nc3',
            comment: 'As brancas defendem e4 desenvolvendo o cavalo.',
          },
          {
            san: 'dxe4',
            comment: 'Elimina o peão central branco para abrir espaço às peças pretas.',
          },
          {
            san: 'Nxe4',
            comment: 'As brancas retomam com o cavalo centralizado.',
          },
          {
            san: 'Bf5',
            comment: 'Desenvolve o bispo ganhando tempo ao atacar o cavalo em e4.',
          },
        ],
      },
    ],
  },
]

export function getOpeningById(id: string): OpeningDefinition | undefined {
  return OPENINGS.find((opening) => opening.id === id)
}
