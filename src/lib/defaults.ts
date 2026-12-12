import type { BusinessSettings, Category, DeliveryZone } from '../types';

export const BRAND_IMAGES = {
  officialLogo: '/assets/aistudio/Auntie_s_Secret_Recipe_Emblem_846e1350.png',
  hero: '/src/assets/images/hero_aunties_secret_1797035196490.jpg',
  greenSeasoning: '/src/assets/images/cat_green_seasoning_1797035197813.jpg',
  pepperSauce: '/src/assets/images/cat_pepper_sauce_1797035196952.jpg',
  homemadeJuices: '/src/assets/images/cat_homemade_juices_1797035197028.jpg',
  traditionalFoods: '/src/assets/images/cat_traditional_foods_1797035198932.jpg',
  aboutCraft: '/src/assets/images/about_kitchen_craft_1797035198918.jpg',
};

export const BRAND_PROMISES = [
  {
    title: '100% Homemade',
    description: 'Prepared in small batches from fresh herbs, peppers, and island produce.',
  },
  {
    title: 'Quality Guaranteed',
    description: 'Clean preparation, authentic taste, and careful packaging in every jar and dish.',
  },
  {
    title: 'Made with Love',
    description: 'Traditional Caribbean flavours crafted with care for your family table.',
  },
];

export const INITIAL_BRAND_CATEGORIES: Category[] = [
  {
    id: 'homemade-seasoning',
    name: 'Homemade Seasoning',
    slug: 'homemade-seasoning',
    description: 'Fresh herb marinades and green seasonings blended for authentic island cooking.',
    imageUrl: BRAND_IMAGES.greenSeasoning,
    sortOrder: 1,
    isActive: true,
  },
  {
    id: 'pepper-sauce',
    name: 'Pepper Sauce',
    slug: 'pepper-sauce',
    description: 'Small-batch Trinidadian hot pepper sauces crafted for rich heat and flavour.',
    imageUrl: BRAND_IMAGES.pepperSauce,
    sortOrder: 2,
    isActive: true,
  },
  {
    id: 'homemade-juices',
    name: 'Homemade Juices',
    slug: 'homemade-juices',
    description: 'Chilled traditional Caribbean drinks steeped with real fruit and warm spices.',
    imageUrl: BRAND_IMAGES.homemadeJuices,
    sortOrder: 3,
    isActive: true,
  },
  {
    id: 'traditional-foods',
    name: 'Traditional Foods',
    slug: 'traditional-foods',
    description: 'Comforting homemade Caribbean dishes and gourmet pantry favourites.',
    imageUrl: BRAND_IMAGES.traditionalFoods,
    sortOrder: 4,
    isActive: true,
  },
];

export const DEFAULT_DELIVERY_ZONES: DeliveryZone[] = [
  {
    id: 'zone-pos',
    name: 'Port of Spain & Belmont',
    areaNotes: 'Belmont, St. Ann’s, Cascade, Woodbrook, Newtown',
    feeTtd: 25,
    isActive: true,
  },
  {
    id: 'zone-ewc',
    name: 'East-West Corridor',
    areaNotes: 'San Juan, Curepe, St. Augustine, Tunapuna, Arima',
    feeTtd: 40,
    isActive: true,
  },
  {
    id: 'zone-central',
    name: 'Central Trinidad',
    areaNotes: 'Chaguanas, Couva, Freeport',
    feeTtd: 50,
    isActive: true,
  },
  {
    id: 'zone-south',
    name: 'South Trinidad',
    areaNotes: 'San Fernando, Marabella, Debe, Point Fortin',
    feeTtd: 65,
    isActive: true,
  },
];

/**
 * Default brand settings strictly derived from the user specification.
 * Story, history, physical address, opening hours, email, and social URLs
 * are left empty until configured by the business owner in /admin.
 */
export const DEFAULT_BUSINESS_SETTINGS: BusinessSettings = {
  heroHeadline: 'A Taste of Tradition',
  heroSubheadline: 'Homemade Goodness. Traditional Flavour. Made with Love.',
  promoBannerText: 'Fresh Homemade Flavours — Order directly via WhatsApp',
  promoBannerEnabled: true,
  businessStory: '',
  brandMission: 'Homemade Goodness. Traditional Flavour. Made with Love.',
  businessHistory: '',
  prepPhilosophy: '',
  aboutImageUrl: BRAND_IMAGES.aboutCraft,
  whatsappNumber: '+1 (868) 773-2738',
  locationText: '',
  openingHours: '',
  pickupHours: '',
  contactEmail: '',
  facebookUrl: '',
  instagramUrl: '',
  deliveryInfo: '',
  pickupInfo: '',
  defaultDeliveryFeeTtd: 35,
  freeDeliveryThresholdTtd: 0,
  minimumOrderTtd: 0,
  deliveryZones: DEFAULT_DELIVERY_ZONES,
  bankTransferDetails: '',
  acceptedPaymentMethods: ['Cash on Delivery / Pickup', 'Linx / Card on Delivery', 'Commercial Bank Transfer'],
  inventoryDeductionPolicy: 'on_confirm',
};
