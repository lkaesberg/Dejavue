/**
 * Marketing-site constants shared by the home page, the guide pages, the sitemap and the
 * middleware's no-database fast path.
 */

/** The hosted product's home. Tenant sites link here from their "powered by" badge. */
export const MARKETING_URL = 'https://dejavue.app/';

/**
 * The hosted bot's public listing in Discord's App Directory (verified, discoverable).
 * Used as an Organization/SoftwareApplication `sameAs`, which helps Google tell the
 * product apart from "déjà vu".
 */
export const APP_DIRECTORY_URL = 'https://discord.com/discovery/applications/1516460216831705088';

export interface Guide {
  path: string;
  /** Link text in the footer and the "more guides" list. */
  title: string;
  /** One line under the link. */
  blurb: string;
  /** ISO date the page's facts were last checked; sitemap lastmod. */
  updated: string;
}

/**
 * Landing pages and guides, each aimed at a search cluster with measured demand
 * (Google Keyword Planner, US, December 2026). Keep in sync with the files in pages/.
 */
export const GUIDES: Guide[] = [
  {
    path: '/guides/discord-forum-channels',
    title: 'How to set up Discord forum channels for support',
    blurb: 'Tags, guidelines, solved posts and search, step by step.',
    updated: '2026-12-18',
  },
  {
    path: '/discord-ai-support-bot',
    title: 'AI support bot for Discord',
    blurb: 'Answers from your own solved threads, not from guesses.',
    updated: '2026-12-18',
  },
  {
    path: '/discord-mcp-server',
    title: 'Discord MCP server for your answers',
    blurb: 'Let Claude, ChatGPT and Cursor search your solved threads.',
    updated: '2026-12-18',
  },
  {
    path: '/discord-vs-discourse',
    title: 'Discord vs Discourse for community support',
    blurb: 'Chat or forum? What each does well, and how to get both.',
    updated: '2026-12-18',
  },
  {
    path: '/answer-overflow-alternative',
    title: 'Answer Overflow alternative',
    blurb: 'How Dejavue and Answer Overflow differ, sourced and dated.',
    updated: '2026-12-18',
  },
];

/**
 * Paths the middleware serves on the marketing host without a tenant lookup. The host is
 * reserved, so no tenant can live there; the legal pages render their platform version.
 */
export const MARKETING_PATHS = [
  '/',
  '/sitemap.xml',
  '/robots.txt',
  '/imprint',
  '/privacy',
  '/terms',
  ...GUIDES.map((g) => g.path),
];
