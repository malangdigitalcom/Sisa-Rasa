export interface IngredientInfo {
  id: string;
  label: string;
  category: 'protein' | 'sayur' | 'karbo' | 'bumbu';
  location: 'fridge' | 'counter';
  accentHex: string;
}

export interface Recipe {
  id: string;
  nama: string;
  durasi: number;
  bahanUtama: string[];
  pelengkap: string[];
  langkah: string;
}

export interface ScoredRecipe extends Recipe {
  cocok: string[];
  kurangSemua: string[];
  skor: number;
}

export const BAHAN_POPULER: IngredientInfo[] = [
  { id: 'telur', label: 'Telur', category: 'protein', location: 'fridge', accentHex: '#f5e6c8' },
  { id: 'tahu', label: 'Tahu', category: 'protein', location: 'fridge', accentHex: '#f8f5ec' },
  { id: 'tempe', label: 'Tempe', category: 'protein', location: 'fridge', accentHex: '#d8b98a' },
  { id: 'ayam', label: 'Ayam', category: 'protein', location: 'fridge', accentHex: '#e6a87c' },
  { id: 'sawi putih', label: 'Sawi Putih', category: 'sayur', location: 'fridge', accentHex: '#a7c957' },
  { id: 'wortel', label: 'Wortel', category: 'sayur', location: 'fridge', accentHex: '#f27405' },
  { id: 'kol', label: 'Kol', category: 'sayur', location: 'fridge', accentHex: '#84b86b' },
  { id: 'bawang putih', label: 'Bawang Putih', category: 'bumbu', location: 'counter', accentHex: '#eee8dc' },
  { id: 'bawang merah', label: 'Bawang Merah', category: 'bumbu', location: 'counter', accentHex: '#a4385c' },
  { id: 'nasi', label: 'Nasi', category: 'karbo', location: 'counter', accentHex: '#faf9f5' },
  { id: 'mie', label: 'Mie', category: 'karbo', location: 'counter', accentHex: '#f2c94c' },
  { id: 'sosis', label: 'Sosis', category: 'protein', location: 'fridge', accentHex: '#c8553d' },
  { id: 'tomat', label: 'Tomat', category: 'sayur', location: 'fridge', accentHex: '#dc2f02' },
  { id: 'cabai', label: 'Cabai', category: 'bumbu', location: 'fridge', accentHex: '#d00000' },
];

export const DATABASE_RESEP: Recipe[] = [
  {
    id: 'orak-arik-sawi',
    nama: 'Orak-Arik Telur Sawi Putih & Tahu',
    durasi: 15,
    bahanUtama: ['telur', 'sawi putih', 'tahu', 'bawang putih'],
    pelengkap: ['kecap asin', 'lada bubuk', 'minyak goreng'],
    langkah:
      'Tumis bawang putih cincang, masukkan tahu potong dadu hingga kecokelatan, orak-arik telur, lalu masukkan sawi putih dan bumbu selama 3 menit.',
  },
  {
    id: 'nasi-goreng-kampung',
    nama: 'Nasi Goreng Kampung Sisa Kulkas',
    durasi: 15,
    bahanUtama: ['nasi', 'telur', 'bawang merah', 'bawang putih', 'sosis', 'kol'],
    pelengkap: ['kecap manis', 'garam', 'kaldu bubuk'],
    langkah:
      'Tumis bawang merah dan bawang putih, masukkan telur & sosis, aduk nasi dingin bersama kol iris dan kecap manis dengan api besar.',
  },
  {
    id: 'tumis-tempe-wortel',
    nama: 'Tumis Tempe Wortel Praktis',
    durasi: 20,
    bahanUtama: ['tempe', 'wortel', 'bawang putih', 'bawang merah', 'cabai'],
    pelengkap: ['saus tiram', 'gula pasir', 'air sedikit'],
    langkah:
      'Potong korek api tempe dan wortel. Tumis bumbu iris, masukkan wortel dan sedikit air hingga empuk, lalu aduk bersama tempe dan saus tiram.',
  },
  {
    id: 'sup-ayam-wortel',
    nama: 'Sup Ayam Wortel & Kol Hangat',
    durasi: 25,
    bahanUtama: ['ayam', 'wortel', 'kol', 'tomat', 'bawang putih'],
    pelengkap: ['daun bawang', 'lada bubuk', 'garam'],
    langkah:
      'Rebus potongan ayam dengan bawang putih geprek hingga berkaldu, masukkan wortel hingga lunak, lalu tambahkan kol, tomat, dan bumbu.',
  },
  {
    id: 'mie-goreng-kilat',
    nama: 'Mie Goreng Sayur & Telur Kilat',
    durasi: 15,
    bahanUtama: ['mie', 'telur', 'sawi putih', 'kol', 'bawang putih'],
    pelengkap: ['kecap manis', 'saus sambal'],
    langkah:
      'Rebus mie setengah matang, tumis bawang putih dan telur orak-arik, masukkan sayuran lalu aduk mie bersama kecap manis.',
  },
  {
    id: 'tahu-telur-crispy',
    nama: 'Tahu Telur Dadar Crispy Bumbu Bawang',
    durasi: 15,
    bahanUtama: ['tahu', 'telur', 'bawang putih', 'cabai'],
    pelengkap: ['tepung maizena 1 sdm', 'garam', 'minyak goreng'],
    langkah:
      'Hancurkan tahu kasar, campur dengan kocokan telur, bawang putih cincang, cabai, dan garam, lalu goreng hingga keemasan.',
  },
];

export type DurationFilter = 'semua' | '15' | '25';

export function parseIngredientInput(raw: string): string[] {
  return Array.from(
    new Set(
      raw
        .toLowerCase()
        .split(/[\n,]+/)
        .map((s) => s.trim())
        .filter(Boolean),
    ),
  );
}

export function computeRecommendations(
  punyaUser: string[],
  maxWaktu: DurationFilter,
): {
  resepTerpilih: ScoredRecipe[];
  belanjaGabungan: string[];
  bahanTerpakaiCount: number;
} {
  if (punyaUser.length === 0) {
    return { resepTerpilih: [], belanjaGabungan: [], bahanTerpakaiCount: 0 };
  }

  const hasilSkor: ScoredRecipe[] = DATABASE_RESEP.filter(
    (r) => maxWaktu === 'semua' || r.durasi <= Number(maxWaktu),
  )
    .map((resep) => {
      const cocok = resep.bahanUtama.filter((b) =>
        punyaUser.some((u) => u.includes(b) || b.includes(u)),
      );
      const kurangUtama = resep.bahanUtama.filter(
        (b) => !punyaUser.some((u) => u.includes(b) || b.includes(u)),
      );
      const kurangPelengkap = resep.pelengkap.filter(
        (b) => !punyaUser.some((u) => u.includes(b) || b.includes(u)),
      );
      return {
        ...resep,
        cocok,
        kurangSemua: [...kurangUtama, ...kurangPelengkap],
        skor: cocok.length,
      };
    })
    .sort((a, b) => b.skor - a.skor || a.kurangSemua.length - b.kurangSemua.length)
    .slice(0, 3);

  const bahanTerpakaiUnik = new Set<string>();
  const belanjaGabungan = new Set<string>();

  hasilSkor.forEach((item) => {
    item.cocok.forEach((b) => bahanTerpakaiUnik.add(b));
    item.kurangSemua.forEach((b) => belanjaGabungan.add(b));
  });

  return {
    resepTerpilih: hasilSkor,
    belanjaGabungan: Array.from(belanjaGabungan),
    bahanTerpakaiCount: bahanTerpakaiUnik.size,
  };
}
