import type { Metadata } from 'next';
import './globals.css';
import './appwrite-forms.css';
import { AuthProvider } from '@/components/auth-provider';
export const metadata: Metadata = {
  title: 'reddit byummy version CAKEPARTY',
  description: 'A little corner of the internet. Good conversations, curious people, and a slice of everything.'
};
export default function RootLayout({ children }: Readonly<{ children: React.ReactNode }>) {
  return <html lang="en"><body><AuthProvider>{children}</AuthProvider></body></html>;
}
