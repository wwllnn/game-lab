export const DIFFICULTIES = ['easy', 'medium', 'hard'] as const
export type Difficulty = typeof DIFFICULTIES[number]

type LevelDefinition = {
  name: string
  difficulty: Difficulty
  map: string[]
}

export const LEVELS: LevelDefinition[] = [
  {
    name: 'First push',
    difficulty: 'easy',
    map: [
      '#######',
      '#     #',
      '# .$@ #',
      '#     #',
      '#######',
    ],
  },
  {
    name: 'Go around',
    difficulty: 'easy',
    map: [
      '#######',
      '#     #',
      '# .$  #',
      '#   @ #',
      '#######',
    ],
  },
  {
    name: 'Two deliveries',
    difficulty: 'easy',
    map: [
      '#######',
      '# . . #',
      '# $ $ #',
      '#  @  #',
      '#     #',
      '#######',
    ],
  },
  {
    name: 'Across the room',
    difficulty: 'easy',
    map: [
      '########',
      '#      #',
      '# .  . #',
      '# $  $ #',
      '#   @  #',
      '#      #',
      '########',
    ],
  },
  {
    name: 'Around the pillar',
    difficulty: 'easy',
    map: [
      '#######',
      '#  .  #',
      '#     #',
      '# #$# #',
      '# @   #',
      '#     #',
      '#######',
    ],
  },
  {
    name: 'Side by side',
    difficulty: 'medium',
    map: [
      '#######',
      '# ..  #',
      '#     #',
      '# $$  #',
      '#  @  #',
      '#     #',
      '#######',
    ],
  },
  {
    name: 'Three in a row',
    difficulty: 'medium',
    map: [
      '########',
      '# . . .#',
      '#      #',
      '#  $$$ #',
      '#  @   #',
      '#      #',
      '########',
    ],
  },
  {
    name: 'The divider',
    difficulty: 'medium',
    map: [
      '########',
      '# .  . #',
      '#   #  #',
      '# $  $ #',
      '#  #   #',
      '#   @  #',
      '#      #',
      '########',
    ],
  },
  {
    name: 'Parking spaces',
    difficulty: 'medium',
    map: [
      '########',
      '#      #',
      '# ..   #',
      '#  $$  #',
      '#   #  #',
      '#  @   #',
      '#      #',
      '########',
    ],
  },
  {
    name: 'Final delivery',
    difficulty: 'medium',
    map: [
      '########',
      '#  . . #',
      '# $$ $ #',
      '#. @   #',
      '#  ##  #',
      '#      #',
      '########',
    ],
  },
  {
    name: 'Switchback',
    difficulty: 'hard',
    map: [
      '########',
      '#      #',
      '# *#$. #',
      '#@$    #',
      '# # #  #',
      '#  .   #',
      '########',
    ],
  },
  {
    name: 'Tight quarters',
    difficulty: 'hard',
    map: [
      '########',
      '#   #  #',
      '# .    #',
      '# # #. #',
      '# $$   #',
      '# .  $@#',
      '########',
    ],
  },
  {
    name: 'Loading bay',
    difficulty: 'hard',
    map: [
      '########',
      '#      #',
      '# ..$# #',
      '#    # #',
      '# #  $ #',
      '#@$ .  #',
      '########',
    ],
  },
  {
    name: 'One lane',
    difficulty: 'hard',
    map: [
      '########',
      '#  #@  #',
      '# . $* #',
      '#  # $ #',
      '#    # #',
      '# .    #',
      '########',
    ],
  },
  {
    name: 'Trading places',
    difficulty: 'hard',
    map: [
      '#########',
      '#  @    #',
      '# *$* # #',
      '# $ #   #',
      '# # . . #',
      '#       #',
      '#   #   #',
      '#########',
    ],
  },
  {
    name: 'Warehouse shift',
    difficulty: 'hard',
    map: [
      '#########',
      '#       #',
      '#  ..$# #',
      '# #   # #',
      '# # .*$ #',
      '#     $@#',
      '#       #',
      '#########',
    ],
  },
]
