import { DOC_TOOL_SEO_DATA } from './docToolSeoData';
import { IMAGE_TOOL_SEO_DATA } from './imageToolSeoData';
import { OTHER_TOOL_SEO_DATA } from './otherToolSeoData';
import { PDF_TOOL_SEO_DATA } from './pdfToolSeoData';
import type { ToolSeoArticle } from './seoTypes';

export { CATEGORY_SEO, HOME_SEO, NOT_FOUND_SEO } from './homeSeoData';
export type { ToolFaqItem, ToolSeoArticle } from './seoTypes';

export interface InfoPageSeoEntry {
  path: string;
  metaTitle: string;
  metaDescription: string;
}

export const INFO_PAGE_SEO: Record<string, InfoPageSeoEntry> = {
  '/about': {
    path: '/about',
    metaTitle: 'About ToolSpear — Client-Side Studio Platform | ToolSpear',
    metaDescription:
      'Learn what ToolSpear is, why it was built, which studio workflows are supported, and our commitment to transparent client-side usability and reliability.',
  },
  '/contact': {
    path: '/contact',
    metaTitle: 'Contact ToolSpear — Support & Enquiries | ToolSpear',
    metaDescription:
      'How to reach ToolSpear support, report bugs effectively, or inquire about partnerships without uploading private files.',
  },
  '/privacy-policy': {
    path: '/privacy-policy',
    metaTitle: 'Privacy Policy — File Handling & Storage | ToolSpear',
    metaDescription:
      'Read how ToolSpear processes files locally in your browser, which optional model downloads occur, and how browser storage and consent work.',
  },
  '/terms': {
    path: '/terms',
    metaTitle: 'Terms and Conditions — Usage & Disclaimers | ToolSpear',
    metaDescription:
      'Review ToolSpear acceptable use rules, file backup recommendations, accuracy disclaimers, processing limits, and liability terms.',
  },
  '/cookie-policy': {
    path: '/cookie-policy',
    metaTitle: 'Cookie Policy — Storage & Consent Settings | ToolSpear',
    metaDescription:
      'See which storage keys ToolSpear uses, why optional analytics and ad scripts stay blocked by default, and how to update consent preferences.',
  },
  '/pro': {
    path: '/pro',
    metaTitle: 'ToolSpear Free vs Pro (Planned Architecture) | ToolSpear',
    metaDescription:
      'Compare ToolSpear Free browser tools with the planned ToolSpear Pro architecture covering batch workflows, expanded limits, and an ad-free workspace.',
  },
};

export const TOOL_SEO_DATA: Record<string, ToolSeoArticle> = {
  ...IMAGE_TOOL_SEO_DATA,
  ...PDF_TOOL_SEO_DATA,
  ...DOC_TOOL_SEO_DATA,
  ...OTHER_TOOL_SEO_DATA,
};
