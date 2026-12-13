import { type ClassValue, clsx } from 'clsx';
import { twMerge } from 'tailwind-merge';

/** Merge Tailwind classes, letting later ones win. Uniwind does not dedupe for us. */
export function cn(...inputs: ClassValue[]): string {
  return twMerge(clsx(inputs));
}
