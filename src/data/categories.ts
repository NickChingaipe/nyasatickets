import { CategoryInfo, EventCategory } from '../types';

const DATABASE_CATEGORY_SLUG_BY_ID: Record<string, string> = {
  music: 'music-concerts',
  cultural: 'festivals',
  theatre: 'arts-culture',
  nightlife: 'nightlife',
  sports: 'sports',
  conferences: 'conferences'
};

const CATEGORY_ID_BY_DATABASE_SLUG: Record<string, EventCategory> = {
  'music-concerts': 'music',
  festivals: 'cultural',
  'arts-culture': 'theatre',
  nightlife: 'nightlife',
  sports: 'sports',
  conferences: 'conferences'
};

export const toDatabaseCategorySlug = (categoryId: string): string =>
  DATABASE_CATEGORY_SLUG_BY_ID[categoryId.toLowerCase()] || categoryId.toLowerCase();

export const toAppCategoryId = (databaseSlug: string): string => {
  const normalizedSlug = databaseSlug.toLowerCase();
  return CATEGORY_ID_BY_DATABASE_SLUG[normalizedSlug] || normalizedSlug;
};

export const EVENT_CATEGORIES: CategoryInfo[] = [
  {
    id: 'music',
    name: 'Music & Concerts',
    iconName: 'Music',
    description: 'Live bands, acoustic sets, jazz, urban rap, and amapiano vibes'
  },
  {
    id: 'cultural',
    name: 'Cultural & Festivals',
    iconName: 'Landmark',
    description: 'Iconic Lake Malawi multi-day festivals and heritage showcases'
  },
  {
    id: 'theatre',
    name: 'Arts & Theatre',
    iconName: 'Theater',
    description: 'Stage plays, contemporary dance troupes, and visual arts exhibitions'
  },
  {
    id: 'nightlife',
    name: 'Nightlife & Parties',
    iconName: 'Wine',
    description: 'DJ sets, rooftop lounges, club nights, and weekend dance experiences'
  },
  {
    id: 'sports',
    name: 'Sports & Outdoors',
    iconName: 'Trophy',
    description: 'Marathons, football derbies, golf opens, and mountain trail runs'
  },
  {
    id: 'conferences',
    name: 'Tech & Business',
    iconName: 'Briefcase',
    description: 'Innovator summits, business symposiums, and entrepreneur meetups'
  }
];
