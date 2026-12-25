import type { PetSpecies } from '@/types/database';

const coverAssets = require.context(
  '../../../assets/home/care-covers',
  false,
  /^\.\/(dog|cat|generic)\.jpg$/,
);
const bundledFiles = new Set(coverAssets.keys());

const genericCover = './generic.jpg';
const coversBySpecies = {
  dog: './dog.jpg',
  cat: './cat.jpg',
  other: genericCover,
} satisfies Record<PetSpecies, string>;

export function getCareCoverAssets(species: string | null | undefined) {
  const files =
    species === 'dog' || species === 'cat'
      ? [coversBySpecies[species], genericCover]
      : [coversBySpecies.other];

  return files.flatMap((file) => {
    if (!bundledFiles.has(file)) return [];
    const asset: unknown = coverAssets(file);
    return typeof asset === 'number' ? [asset] : [];
  });
}
