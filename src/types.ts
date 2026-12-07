export type Category = 'Explore' | 'Gather' | 'Combat' | 'Reactions' | 'Daily'

/** How a card is won: one full line, or every square marked (blackout). */
export type WinMode = 'line' | 'blackout'

export const CATEGORIES: Category[] = ['Explore', 'Gather', 'Combat', 'Reactions', 'Daily']

export interface Challenge {
  id: string
  text: string
  category: Category
  custom?: boolean
}

export interface Card {
  code: string
  size: 3 | 4 | 5
  freeCenter: boolean
  includeCustom: boolean
  cells: Challenge[]
  marked: boolean[]
  /** True once the card is saved online under its code. */
  shared?: boolean
}
