import { createRandom, createPassThrough } from './random'
import { createDataCorruption } from './dataCorruption'
import { createFragmentedIdentity } from './fragmentedIdentity'
import { createLowPolyHuman } from './lowPolyHuman'
import { createPrintedMatter, PRINT_VARIANTS } from './printedMatter'
import type { EffectDefinition } from './types'

export const EFFECTS: EffectDefinition[] = [
  {
    id: 'data-corruption',
    name: 'glitch',
    description: 'Datamoshed macroblocks that decay with movement and heal in stillness.',
    create: createDataCorruption,
  },
  {
    id: 'low-resolution-human',
    name: 'pc2',
    description: 'A primitive textured polygon character, rendered like an early 2000s game.',
    requiresFace: true,
    create: createLowPolyHuman,
  },
  {
    id: 'fragmented-identity',
    name: 'glitch 2.0',
    description: 'The photograph cut into rectangles and reassembled incorrectly.',
    create: createFragmentedIdentity,
  },
  {
    id: 'printed-matter',
    name: 'print',
    description: 'Single-ink risograph print on coloured paper.',
    variants: PRINT_VARIANTS,
    create: createPrintedMatter,
  },
  { id: "random", name: "random", description: "Face-tracked censorship artwork", requiresFace: true, create: createRandom },
  { id: "collage", name: "collage", description: "Five-slot photographic collage", create: createPassThrough },
]

export type { EffectDefinition, VisualEffect, EffectFrame } from './types'
