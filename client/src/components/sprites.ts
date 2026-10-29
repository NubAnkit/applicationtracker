import type { StageKey } from '../stages'

// Original 12x12 pixel sprites. Each character maps to a color in SPRITE_COLORS;
// '.' is transparent.

export const SPRITE_COLORS: Record<string, string> = {
  s: '#9a6634', // soil
  d: '#6b4423', // dark soil
  l: '#9bd35a', // light leaf
  g: '#5fa83b', // leaf
  G: '#3c7a2a', // dark leaf
  y: '#f6d55c', // gold
  Y: '#c9962a', // dark gold
  O: '#ee9a3a', // pumpkin
  k: '#b35c1a', // pumpkin shade
  b: '#8a6a3a', // dry stem
  w: '#c4a66a', // withered leaf
  p: '#fbf0d0', // paper
  P: '#a0703a', // packet edge
}

const SOIL = ['..ssssssss..', '.ssdsssssdss', 'dddddddddddd']
const blank = (n: number) => Array<string>(n).fill('............')

export const SPRITES: Record<StageKey, string[]> = {
  wishlist: [
    '............',
    '..PPPPPPPP..',
    '..PppppppP..',
    '..PplpplpP..',
    '..PppggppP..',
    '..PppggppP..',
    '..PppppppP..',
    '..PYYYYYYP..',
    '..PppppppP..',
    '..PPPPPPPP..',
    '............',
    '............',
  ],
  applied: [...blank(8), '.....yY.....', ...SOIL],
  oa: [...blank(6), '...ll..ll...', '....lggl....', '.....gg.....', ...SOIL],
  screen: [
    '............',
    '............',
    '.....ll.....',
    '.....gg.....',
    '..ll.gg.ll..',
    '...lggggl...',
    '.....gg.....',
    '.....gg.....',
    '.....gg.....',
    ...SOIL,
  ],
  interviewing: [
    '.....yy.....',
    '....yYYy....',
    '.....gg.....',
    '.GG..gg..GG.',
    'GllG.gg.GllG',
    '.GllGggGllG.',
    '..GGGggGGG..',
    '.....gg.....',
    '.....gg.....',
    ...SOIL,
  ],
  offer: [
    '..........y.',
    '.....Gb..yyy',
    '......bG..y.',
    '..kOOOOOOk..',
    '.kOOkOOkOOk.',
    'kOOOkOOkOOOk',
    'kOOOkOOkOOOk',
    'kOOOkOOkOOOk',
    'kOOOkOOkOOOk',
    '.kOOkOOkOOk.',
    '..kkkkkkkk..',
    '............',
  ],
  rejected: [
    '............',
    '............',
    '....bbb.....',
    '...b...b....',
    '..w....b....',
    '.ww....b.ww.',
    '......wb.w..',
    '.......bw...',
    '.......b....',
    ...SOIL,
  ],
  ghosted: [
    ...blank(4),
    '.G...G...G..',
    '.G.G.GG.G.G.',
    'GGG.GGG.GGG.',
    '.GGGlGGGlGG.',
    '..GGGGGGGG..',
    ...SOIL,
  ],
  withdrawn: [...blank(9), ...SOIL],
}
