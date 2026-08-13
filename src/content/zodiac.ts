import type { ZodiacResonanceKind } from '../core/models/universe'

export const resonanceKindCopy: Record<ZodiacResonanceKind, string> = {
  resonant: '这一方向与当前星座的传统符号产生了较明显的重合。',
  neutral: '传统符号与当前观测之间既有呼应，也保留了自己的距离。',
  divergent: '这里出现了一点有趣的偏离。传统符号与当前观测并不完全一致，星核档案仍以你的选择为准。',
}

export const starWishPlaceholders = [
  '今年想完成的一件事……',
  '希望明年的自己……',
  '一个现在还没实现的愿望……',
  '或者，只写一句话。',
]
