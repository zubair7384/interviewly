import type { Metadata } from 'next';
import { Atkinson_Hyperlegible_Next, Bricolage_Grotesque } from 'next/font/google';
import { IconSprite } from '@/components/icons';
import './globals.css';
import './landing.css';

const text = Atkinson_Hyperlegible_Next({ subsets: ['latin'], weight: ['400', '500', '600', '700'], variable: '--font-text', display: 'swap' });
const display = Bricolage_Grotesque({ subsets: ['latin'], weight: ['500', '600', '700'], variable: '--font-display', display: 'swap' });

export const metadata: Metadata = {
  title: { default: 'Interviewly', template: '%s · Interviewly' },
  description: 'Practise for interviews with questions from the job you applied for, and keep a private cue card beside the real call.',
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${text.variable} ${display.variable}`}>
      <body>
        <IconSprite />
        {children}
      </body>
    </html>
  );
}
