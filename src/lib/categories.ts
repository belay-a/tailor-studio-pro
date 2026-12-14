import type { AppLanguage, GarmentCategory } from '../types/tailor';

export interface GarmentCategoryMeta {
  id: GarmentCategory;
  label: string;
  pluralLabel: string;
  shortLabel: string;
  amLabel: string;
  group: 'Core' | 'Tailored' | 'Cultural & Occasion' | 'Specialty';
}

export const GARMENT_CATEGORIES: GarmentCategoryMeta[] = [
  {
    id: 'dress',
    label: 'Dress',
    pluralLabel: 'Dresses',
    shortLabel: 'Dress',
    amLabel: 'ቀሚስ',
    group: 'Core',
  },
  {
    id: 'shirt',
    label: 'Shirt / Blouse',
    pluralLabel: 'Shirts & Blouses',
    shortLabel: 'Shirt',
    amLabel: 'ሸሚዝ',
    group: 'Core',
  },
  {
    id: 'skirt',
    label: 'Skirt',
    pluralLabel: 'Skirts',
    shortLabel: 'Skirt',
    amLabel: 'ጉርድ',
    group: 'Core',
  },
  {
    id: 'trousers',
    label: 'Trousers / Pants',
    pluralLabel: 'Trousers',
    shortLabel: 'Trousers',
    amLabel: 'ሱሪ',
    group: 'Core',
  },
  {
    id: 'jacket',
    label: 'Jacket / Blazer',
    pluralLabel: 'Jackets',
    shortLabel: 'Jacket',
    amLabel: 'ጃኬት',
    group: 'Tailored',
  },
  {
    id: 'suit',
    label: 'Suit (2-Piece)',
    pluralLabel: 'Suits',
    shortLabel: 'Suit',
    amLabel: 'ሙሉ ልብስ',
    group: 'Tailored',
  },
  {
    id: 'coat',
    label: 'Coat / Trench',
    pluralLabel: 'Coats',
    shortLabel: 'Coat',
    amLabel: 'ካፖርት',
    group: 'Tailored',
  },
  {
    id: 'traditional',
    label: 'Traditional Habesha Kemis',
    pluralLabel: 'Traditional Habesha Kemis',
    shortLabel: 'Habesha Kemis',
    amLabel: 'የሐበሻ ቀሚስ',
    group: 'Cultural & Occasion',
  },
  {
    id: 'abaya',
    label: 'Abaya',
    pluralLabel: 'Abayas',
    shortLabel: 'Abaya',
    amLabel: 'አባያ',
    group: 'Cultural & Occasion',
  },
  {
    id: 'wedding_dress',
    label: 'Wedding Dress',
    pluralLabel: 'Wedding Dresses',
    shortLabel: 'Bridal',
    amLabel: 'የሰርግ ቀሚስ',
    group: 'Cultural & Occasion',
  },
  {
    id: 'childrens',
    label: "Children's Clothing",
    pluralLabel: "Children's",
    shortLabel: "Children's",
    amLabel: 'የልጆች',
    group: 'Specialty',
  },
  {
    id: 'uniform',
    label: 'Uniform',
    pluralLabel: 'Uniforms',
    shortLabel: 'Uniform',
    amLabel: 'ዩኒፎርም',
    group: 'Specialty',
  },
  {
    id: 'custom',
    label: 'Custom Garment',
    pluralLabel: 'Custom',
    shortLabel: 'Custom',
    amLabel: 'ልዩ',
    group: 'Specialty',
  },
];

const CATEGORY_MAP: Record<GarmentCategory, GarmentCategoryMeta> = GARMENT_CATEGORIES.reduce(
  (acc, item) => {
    acc[item.id] = item;
    return acc;
  },
  {} as Record<GarmentCategory, GarmentCategoryMeta>
);

export function getCategoryMeta(cat: string | undefined): GarmentCategoryMeta {
  if (cat && cat in CATEGORY_MAP) {
    return CATEGORY_MAP[cat as GarmentCategory];
  }
  return CATEGORY_MAP.custom;
}

export function formatCategoryLabel(
  cat: string | undefined,
  options?: { plural?: boolean; short?: boolean; language?: AppLanguage }
): string {
  const meta = getCategoryMeta(cat);
  const base = options?.plural
    ? meta.pluralLabel
    : options?.short
      ? meta.shortLabel
      : meta.label;
  if (options?.language === 'am') {
    return `${base} (${meta.amLabel})`;
  }
  return base;
}
