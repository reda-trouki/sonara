import { Text as RNText, type TextProps as RNTextProps } from 'react-native';
import { cn } from '@/utils/cn';

export type TextVariant = 'display' | 'title' | 'heading' | 'body' | 'label' | 'caption';
export type TextWeight = 'regular' | 'medium' | 'semibold';

/**
 * Each variant fixes size, line height and default weight. Use `weight` to
 * change the font weight (a className cannot reliably override a font family)
 * and `className` for colour, alignment and spacing.
 */
const variantClass: Record<TextVariant, string> = {
  display: 'text-[34px] leading-[40px] tracking-tight text-foreground',
  title: 'text-[22px] leading-[28px] text-foreground',
  heading: 'text-[17px] leading-[22px] text-foreground',
  body: 'text-[15px] leading-[21px] text-foreground',
  label: 'text-[13px] leading-[18px] text-muted',
  caption: 'text-[12px] leading-[16px] text-muted',
};

const defaultWeight: Record<TextVariant, TextWeight | 'display' | 'title'> = {
  display: 'display',
  title: 'title',
  heading: 'semibold',
  body: 'regular',
  label: 'medium',
  caption: 'regular',
};

const fontClass: Record<TextWeight | 'display' | 'title', string> = {
  display: 'font-display',
  title: 'font-title',
  regular: 'font-ui',
  medium: 'font-ui-medium',
  semibold: 'font-ui-semibold',
};

export interface TextProps extends RNTextProps {
  variant?: TextVariant;
  weight?: TextWeight;
  className?: string;
}

export function Text({ variant = 'body', weight, className, ...rest }: TextProps) {
  return (
    <RNText
      className={cn(variantClass[variant], fontClass[weight ?? defaultWeight[variant]], className)}
      {...rest}
    />
  );
}
