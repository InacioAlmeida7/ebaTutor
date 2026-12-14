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
        name: 'Posição Italiana (a mira em f7)',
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
        name: 'Giuoco Piano (jogo calmo, centro forte — 3...Bc5)',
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
        name: 'Defesa dos Dois Cavalos (contra-ataque em e4 — 3...Nf6)',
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
      {
        id: 'italian-l4',
        name: 'Gambito Evans (sacrifício do peão b4 — 4.b4)',
        summary: '1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.b4 Bxb4 5.c3 — sacrifica um peão por tempo e ataque.',
        moves: [
          {
            san: 'e4',
            comment: 'Abre o centro para desenvolvimento veloz.',
          },
          {
            san: 'e5',
            comment: 'As pretas mantêm simetria central.',
          },
          {
            san: 'Nf3',
            comment: 'Pressiona e5 e desenvolve com tempo.',
          },
          {
            san: 'Nc6',
            comment: 'Defende e5 naturalmente.',
          },
          {
            san: 'Bc4',
            comment: 'Aponta para f7 na diagonal aberta.',
          },
          {
            san: 'Bc5',
            comment: 'As pretas respondem no estilo Giuoco Piano.',
          },
          {
            san: 'b4',
            comment: 'Gambito Evans: desvia o bispo de c5 para ganhar tempos no centro.',
          },
          {
            san: 'Bxb4',
            comment: 'As pretas aceitam o peão oferecido.',
          },
          {
            san: 'c3',
            comment: 'Ataca o bispo novamente e prepara d4 com centro dominante.',
          },
        ],
      },
      {
        id: 'italian-l5',
        name: 'Ataque em g5 (pressão direta em f7 — 4.Ng5)',
        summary: '1.e4 e5 2.Nf3 Nc6 3.Bc4 Nf6 4.Ng5 d5 5.exd5 — ataca f7 com cavalo e bispo.',
        moves: [
          {
            san: 'e4',
            comment: 'Começa pelo centro.',
          },
          {
            san: 'e5',
            comment: 'Resposta simétrica das pretas.',
          },
          {
            san: 'Nf3',
            comment: 'Ataca o peão de e5.',
          },
          {
            san: 'Nc6',
            comment: 'Defende e5 com o cavalo.',
          },
          {
            san: 'Bc4',
            comment: 'Posiciona o bispo mirando o ponto fraco f7.',
          },
          {
            san: 'Nf6',
            comment: 'As pretas entram na Defesa dos Dois Cavalos.',
          },
          {
            san: 'Ng5',
            comment: 'Dobra o ataque sobre f7 antes mesmo de completar o desenvolvimento.',
          },
          {
            san: 'd5',
            comment: 'Única resposta ativa das pretas para bloquear a diagonal do bispo.',
          },
          {
            san: 'exd5',
            comment: 'Elimina o peão central e mantém a iniciativa sobre a posição preta.',
          },
        ],
      },
      {
        id: 'italian-l6',
        name: 'Giuoco Pianissimo (desenvolvimento paciente — 4.d3)',
        summary: '1.e4 e5 2.Nf3 Nc6 3.Bc4 Bc5 4.d3 Nf6 5.O-O — posição tranquila e estratégica.',
        moves: [
          {
            san: 'e4',
            comment: 'As brancas estabelecem presença no centro.',
          },
          {
            san: 'e5',
            comment: 'As pretas igualam o espaço central.',
          },
          {
            san: 'Nf3',
            comment: 'Desenvolve o cavalo e pressiona e5.',
          },
          {
            san: 'Nc6',
            comment: 'Defende o peão de e5 com o cavalo.',
          },
          {
            san: 'Bc4',
            comment: 'Desenvolve o bispo para c4.',
          },
          {
            san: 'Bc5',
            comment: 'Desenvolvimento simétrico das pretas.',
          },
          {
            san: 'd3',
            comment: 'Giuoco Pianissimo: protege e4 sem pressa e abre caminho para o bispo de c1.',
          },
          {
            san: 'Nf6',
            comment: 'As pretas desenvolvem o cavalo atacando e4.',
          },
          {
            san: 'O-O',
            comment: 'Coloca o rei em segurança antes de iniciar manobras na ala da dama ou centro.',
          },
        ],
      },
      {
        id: 'italian-l7',
        name: 'Defesa Húngara (tudo sólido na retaguarda — 3...Be7)',
        summary: '1.e4 e5 2.Nf3 Nc6 3.Bc4 Be7 4.d4 — aproveita a passividade preta para tomar o centro.',
        moves: [
          {
            san: 'e4',
            comment: 'Lance direto pelo centro.',
          },
          {
            san: 'e5',
            comment: 'As pretas respondem no centro.',
          },
          {
            san: 'Nf3',
            comment: 'Desenvolve o cavalo atacando o peão de e5.',
          },
          {
            san: 'Nc6',
            comment: 'Defende o peão de e5 com o cavalo.',
          },
          {
            san: 'Bc4',
            comment: 'Pressiona f7.',
          },
          {
            san: 'Be7',
            comment: 'Defesa Húngara: evita táticas em f7, mas deixa o bispo passivo.',
          },
          {
            san: 'd4',
            comment: 'As brancas aproveitam imediatamente para abrir e dominar o centro.',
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
        name: 'Abertura Escocesa (ruptura direta em d4)',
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
        name: 'Captura Principal (troca no centro — 3...exd4)',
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
        name: 'Variante Clássica (pressão do bispo em d4 — 4...Bc5)',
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
      {
        id: 'scotch-l4',
        name: 'Variante Schmidt (contra-ataque em e4 — 4...Nf6)',
        summary: '1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4 Nf6 5.Nxc6 bxc6 6.e5 — avança ganhando espaço.',
        moves: [
          {
            san: 'e4',
            comment: 'Abre a partida pelo centro.',
          },
          {
            san: 'e5',
            comment: 'Mantém presença simétrica.',
          },
          {
            san: 'Nf3',
            comment: 'Pressiona e5.',
          },
          {
            san: 'Nc6',
            comment: 'Defende o peão de e5 com o cavalo.',
          },
          {
            san: 'd4',
            comment: 'Ruptura central.',
          },
          {
            san: 'exd4',
            comment: 'As pretas capturam em d4.',
          },
          {
            san: 'Nxd4',
            comment: 'Retoma centralizando o cavalo.',
          },
          {
            san: 'Nf6',
            comment: 'Variante Schmidt: ataca e4 imediatamente em vez de desenvolver o bispo.',
          },
          {
            san: 'Nxc6',
            comment: 'Troca os cavalos antes de definir o centro.',
          },
          {
            san: 'bxc6',
            comment: 'As pretas retomam em direção ao centro.',
          },
          {
            san: 'e5',
            comment: 'Expulsa o cavalo de f6 com ganho de tempo e espaço.',
          },
        ],
      },
      {
        id: 'scotch-l5',
        name: 'Variante Steinitz (dama apressada em h4 — 4...Qh4)',
        summary: '1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Nxd4 Qh4 5.Nc3 Bb4 6.Be2 — defende e4 com calma.',
        moves: [
          {
            san: 'e4',
            comment: 'As brancas estabelecem presença no centro.',
          },
          {
            san: 'e5',
            comment: 'As pretas respondem ocupando o centro.',
          },
          {
            san: 'Nf3',
            comment: 'Desenvolve atacando e5.',
          },
          {
            san: 'Nc6',
            comment: 'Defende o peão de e5 com o cavalo.',
          },
          {
            san: 'd4',
            comment: 'Abre o centro desde o primeiro lance.',
          },
          {
            san: 'exd4',
            comment: 'As pretas capturam o peão central em d4.',
          },
          {
            san: 'Nxd4',
            comment: 'Centraliza o cavalo branco em d4.',
          },
          {
            san: 'Qh4',
            comment: 'Variante Steinitz: a dama preta ataca e4 e cria pressão tática imediata.',
          },
          {
            san: 'Nc3',
            comment: 'Defende e4 com desenvolvimento natural.',
          },
          {
            san: 'Bb4',
            comment: 'Crava o cavalo de c3 para voltar a ameaçar e4.',
          },
          {
            san: 'Be2',
            comment: 'Prepara o roque curto e oferece e4 como sacrifício posicional por iniciativa.',
          },
        ],
      },
      {
        id: 'scotch-l6',
        name: 'Gambito Escocês (bispo antes do cavalo — 4.Bc4)',
        summary: '1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.Bc4 Bc5 5.c3 — prioriza ataque rápido a f7.',
        moves: [
          {
            san: 'e4',
            comment: 'As brancas ocupam o centro com o peão do rei.',
          },
          {
            san: 'e5',
            comment: 'Resposta simétrica.',
          },
          {
            san: 'Nf3',
            comment: 'Desenvolve o cavalo atacando o peão de e5.',
          },
          {
            san: 'Nc6',
            comment: 'Defende o peão de e5 com o cavalo.',
          },
          {
            san: 'd4',
            comment: 'Golpeia o centro.',
          },
          {
            san: 'exd4',
            comment: 'As pretas capturam o peão central em d4.',
          },
          {
            san: 'Bc4',
            comment: 'Gambito Escocês: deixa d4 para retomar depois e aponta logo para f7.',
          },
          {
            san: 'Bc5',
            comment: 'As pretas seguram o peão de d4.',
          },
          {
            san: 'c3',
            comment: 'Desafia o peão extra para abrir colunas contra o rei preto.',
          },
        ],
      },
      {
        id: 'scotch-l7',
        name: 'Gambito Göring (dois peões pela iniciativa — 4.c3)',
        summary: '1.e4 e5 2.Nf3 Nc6 3.d4 exd4 4.c3 dxc3 5.Nxc3 — desenvolvimento explosivo.',
        moves: [
          {
            san: 'e4',
            comment: 'As brancas estabelecem presença no centro.',
          },
          {
            san: 'e5',
            comment: 'Mantém equilíbrio central.',
          },
          {
            san: 'Nf3',
            comment: 'Desenvolve o cavalo atacando o peão de e5.',
          },
          {
            san: 'Nc6',
            comment: 'Defende o peão de e5 com o cavalo.',
          },
          {
            san: 'd4',
            comment: 'Abre o centro desde o primeiro lance.',
          },
          {
            san: 'exd4',
            comment: 'Captura o peão.',
          },
          {
            san: 'c3',
            comment: 'Gambito Göring: oferece outro peão em troca de desenvolvimento acelerado.',
          },
          {
            san: 'dxc3',
            comment: 'As pretas aceitam o segundo peão.',
          },
          {
            san: 'Nxc3',
            comment: 'Retoma desenvolvendo o cavalo e deixando as peças brancas muito ativas.',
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
        name: 'Estrutura Caro-Kann (muralha de peões c6-d5)',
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
        name: 'Variante do Avanço (bispo livre fora da cadeia — 3.e5)',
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
        name: 'Variante Clássica (troca e bispo ativo — 3.Nc3)',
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
      {
        id: 'caro-kann-l4',
        name: 'Variante das Trocas (dá uma que te dou outra — 3.exd5)',
        summary: '1.e4 c6 2.d4 d5 3.exd5 cxd5 4.Bd3 Nc6 — estrutura simétrica e desenvolvimento natural.',
        moves: [
          {
            san: 'e4',
            comment: 'Abertura do peão do rei.',
          },
          {
            san: 'c6',
            comment: 'Prepara o avanço d5 com apoio de peão.',
          },
          {
            san: 'd4',
            comment: 'As brancas estabelecem presença no centro.',
          },
          {
            san: 'd5',
            comment: 'Desafia o peão de e4.',
          },
          {
            san: 'exd5',
            comment: 'Variante das Trocas: as brancas aliviam a tensão central imediatamente.',
          },
          {
            san: 'cxd5',
            comment: 'Retoma com o peão de c, abrindo a coluna c para contra-jogo futuro.',
          },
          {
            san: 'Bd3',
            comment: 'As brancas desenvolvem o bispo mirando a ala do rei.',
          },
          {
            san: 'Nc6',
            comment: 'Desenvolve o cavalo pressionando d4 desde cedo.',
          },
        ],
      },
      {
        id: 'caro-kann-l5',
        name: 'Ataque Panov-Botvinnik (tensão no centro — 4.c4)',
        summary: '1.e4 c6 2.d4 d5 3.exd5 cxd5 4.c4 Nf6 5.Nc3 Nc6 — contra-ataca o centro branco.',
        moves: [
          {
            san: 'e4',
            comment: 'As brancas ocupam o centro com o peão do rei.',
          },
          {
            san: 'c6',
            comment: 'Prepara o avanço d5 com apoio de peão.',
          },
          {
            san: 'd4',
            comment: 'Centro completo.',
          },
          {
            san: 'd5',
            comment: 'Golpeia o centro desafiando o peão de e4.',
          },
          {
            san: 'exd5',
            comment: 'Troca em d5.',
          },
          {
            san: 'cxd5',
            comment: 'Retoma abrindo a coluna c.',
          },
          {
            san: 'c4',
            comment: 'Ataque Panov: pressiona d5 com força em busca de ataque com peão isolado.',
          },
          {
            san: 'Nf6',
            comment: 'Desenvolve defendendo d5 e controlando e4.',
          },
          {
            san: 'Nc3',
            comment: 'As brancas aumentam a pressão sobre d5.',
          },
          {
            san: 'Nc6',
            comment: 'Reforça o controle central de d5 e d4 em resposta ativa.',
          },
        ],
      },
      {
        id: 'caro-kann-l6',
        name: 'Variante Tartakower (cavalo valente em f6 — 4...Nf6)',
        summary: '1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Nf6 5.Nxf6+ exf6 — abre linhas com estrutura flexível.',
        moves: [
          {
            san: 'e4',
            comment: 'Lance inicial branco.',
          },
          {
            san: 'c6',
            comment: 'Prepara o avanço d5 com apoio de peão.',
          },
          {
            san: 'd4',
            comment: 'Domina o centro.',
          },
          {
            san: 'd5',
            comment: 'Contesta e4.',
          },
          {
            san: 'Nc3',
            comment: 'Defende o peão de e4 com o cavalo.',
          },
          {
            san: 'dxe4',
            comment: 'Troca o peão central.',
          },
          {
            san: 'Nxe4',
            comment: 'Cavalo centralizado.',
          },
          {
            san: 'Nf6',
            comment: 'Variante Tartakower: desafia o cavalo branco sem medo de dobrar peões.',
          },
          {
            san: 'Nxf6+',
            comment: 'As brancas trocam dando xeque.',
          },
          {
            san: 'exf6',
            comment: 'Retoma abrindo rapidamente o bispo de f8 e a coluna e.',
          },
        ],
      },
      {
        id: 'caro-kann-l7',
        name: 'Variante Karpov (cavalo discreto em d7 — 4...Nd7)',
        summary: '1.e4 c6 2.d4 d5 3.Nc3 dxe4 4.Nxe4 Nd7 5.Nf3 Ngf6 — prepara ...Ngf6 sem peões dobrados.',
        moves: [
          {
            san: 'e4',
            comment: 'As brancas ocupam o centro com o peão do rei.',
          },
          {
            san: 'c6',
            comment: 'Prepara o avanço d5 com apoio de peão.',
          },
          {
            san: 'd4',
            comment: 'As brancas estabelecem presença no centro.',
          },
          {
            san: 'd5',
            comment: 'Pressiona o peão central de e4.',
          },
          {
            san: 'Nc3',
            comment: 'Defende o peão de e4 com o cavalo.',
          },
          {
            san: 'dxe4',
            comment: 'Captura em e4.',
          },
          {
            san: 'Nxe4',
            comment: 'Retoma de cavalo.',
          },
          {
            san: 'Nd7',
            comment: 'Variante Karpov: prepara ...Ngf6 pronto para retomar em f6 sem dobrar peões.',
          },
          {
            san: 'Nf3',
            comment: 'As brancas desenvolvem o cavalo naturalmente.',
          },
          {
            san: 'Ngf6',
            comment: 'Desafia o cavalo de e4 mantendo estrutura de peões intacta.',
          },
        ],
      },
    ],
  },
]

export function getOpeningById(id: string): OpeningDefinition | undefined {
  return OPENINGS.find((opening) => opening.id === id)
}
