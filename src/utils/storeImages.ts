import storeWheyImg from '../assets/images/store_whey_protein_1796489516545.jpg';
import storeCreatineImg from '../assets/images/store_creatine_preworkout_1796489517219.jpg';
import storeGearImg from '../assets/images/store_gym_gear_shaker_1796489518330.jpg';
import storeApparelImg from '../assets/images/store_athletic_apparel_1796489519278.jpg';
import type { StoreImagePreset } from '../types/schema';

export const STORE_PRESET_IMAGES: Record<StoreImagePreset, { src: string; label: string }> = {
  whey: { src: storeWheyImg, label: 'Whey & Proteins' },
  creatine: { src: storeCreatineImg, label: 'Creatine & Pre-Workout' },
  gear: { src: storeGearImg, label: 'Gym Gear & Shakers' },
  apparel: { src: storeApparelImg, label: 'Athletic Apparel' },
};

export function resolveStoreItemImage(
  imageUrl?: string | null,
  imagePreset?: StoreImagePreset | null,
): string {
  const trimmed = imageUrl?.trim();
  if (trimmed && /^https?:\/\//i.test(trimmed)) {
    return trimmed;
  }
  return STORE_PRESET_IMAGES[imagePreset ?? 'whey']?.src ?? storeWheyImg;
}
