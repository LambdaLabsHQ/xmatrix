type Image = string | { url: string; width?: number; height?: number; alt?: string; type?: string };
type Card = { title?: string; description?: string; images?: Image[] };

export interface Metadata {
  title?: string;
  description?: string;
  referrer?: string;
  itunes?: { appId: string };
  robots?: { index: boolean; follow: boolean };
  alternates?: { canonical: string; languages?: Record<string, string> };
  openGraph?: Card & {
    siteName?: string;
    type?: string;
    url?: string;
    locale?: string;
    publishedTime?: string;
    modifiedTime?: string;
  };
  twitter?: Card & {
    card: string;
    site?: string;
    creator?: string;
    imageAlt?: string;
  };
}
