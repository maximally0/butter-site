import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const partialsDir = path.join(root, 'src', 'partials');

/**
 * The public origin. Set this to the real domain before launch — canonical
 * tags, the sitemap and structured data are all built from it.
 */
const SITE_URL = 'https://butter.paramam.works';
const OG_IMAGE = `${SITE_URL}/images/og-card.png`;

/**
 * The product description used in structured data. It is deliberately separate
 * from any page's meta description: an app entity that changes its description
 * on every page it appears on is telling parsers nothing.
 */
const PRODUCT_DESCRIPTION =
  'Butter is open-source AI discovery and visibility infrastructure. It records how ChatGPT, Gemini, Perplexity and Google AI Overviews answer buyer questions, shows who gets recommended instead, and drafts the changes that fix it.';

/** Human labels for breadcrumbs, the sitemap and llms.txt. */
const PAGE_LABELS = {
  index: 'Home',
  product: 'Product overview',
  monitoring: 'Monitoring',
  research: 'Research',
  optimization: 'Optimization',
  execution: 'Execution',
  developers: 'Developers',
  integrations: 'Integrations',
  pricing: 'Pricing',
  about: 'About',
  legal: 'Legal, privacy and status',
};

/** Crawlers worth naming explicitly: the engines tracked, and the ones feeding them. */
const AI_CRAWLERS = [
  'GPTBot',
  'OAI-SearchBot',
  'ChatGPT-User',
  'ClaudeBot',
  'Claude-SearchBot',
  'PerplexityBot',
  'Google-Extended',
  'Applebot-Extended',
  'Bingbot',
  'DuckDuckBot',
  'MistralAI-User',
  'meta-externalagent',
  'CCBot',
];

/** The date a page file last changed, from git. Absent when history is shallow. */
function gitLastModified(file) {
  try {
    const iso = execFileSync('git', ['log', '-1', '--format=%cI', '--', file], {
      cwd: root,
      encoding: 'utf8',
      stdio: ['ignore', 'pipe', 'ignore'],
    }).trim();
    return iso || undefined;
  } catch {
    return undefined;
  }
}

const ENTITIES = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ' };
const decodeEntities = (value) =>
  value
    .replace(/&#(\d+);/g, (_, code) => String.fromCharCode(Number(code)))
    .replace(/&#x([0-9a-f]+);/gi, (_, code) => String.fromCharCode(parseInt(code, 16)))
    .replace(/&([a-z]+);/gi, (match, name) => ENTITIES[name.toLowerCase()] ?? match);

const textOf = (markup) =>
  decodeEntities(markup.replace(/<[^>]+>/g, ' ')).replace(/\s+/g, ' ').trim();

/**
 * Reads the visible Q&A pairs out of the page's own <details> blocks, so the
 * FAQPage markup can only ever describe questions a visitor can see.
 */
function faqEntities(html) {
  const questions = [];
  const details = /<details[^>]*>([\s\S]*?)<\/details>/g;
  let match;
  while ((match = details.exec(html))) {
    const question = (match[1].match(/<summary[^>]*>([\s\S]*?)<\/summary>/) || [, ''])[1];
    const answer = (match[1].match(/<p[^>]*>([\s\S]*?)<\/p>/) || [, ''])[1];
    if (textOf(question) && textOf(answer)) {
      questions.push({
        '@type': 'Question',
        name: textOf(question),
        acceptedAnswer: { '@type': 'Answer', text: textOf(answer) },
      });
    }
  }
  return questions;
}

/**
 * Inlines `<!-- include: name.html -->` comments from src/partials.
 *
 * The site shares one header and one footer across every page. Without a
 * framework there is no component system, so rather than copy-paste the markup
 * (which is how the chrome drifts apart) each page includes a partial and the
 * build inlines it. Throws on a missing partial so a broken include fails the
 * build instead of silently rendering an empty header.
 */
function htmlPartials() {
  return {
    name: 'butter-partials',
    transformIndexHtml: {
      order: 'pre',
      handler(html) {
        return html.replace(/<!--\s*include:\s*([\w./-]+)\s*-->/g, (_match, file) => {
          const filePath = path.join(partialsDir, file);
          if (!fs.existsSync(filePath)) {
            throw new Error(`[butter] missing partial: ${file}`);
          }
          return fs.readFileSync(filePath, 'utf8');
        });
      },
    },
  };
}

/** Every root-level .html file becomes a page in the build. */
function pageInputs() {
  const pages = fs.readdirSync(root).filter((f) => f.endsWith('.html'));
  return Object.fromEntries(
    pages.map((file) => [file.replace(/\.html$/, ''), path.join(root, file)]),
  );
}

const pagePath = (file) => (file === 'index.html' ? '/' : `/${file.replace(/\.html$/, '')}`);

const attr = (value) =>
  value.replace(/&/g, '&amp;').replace(/"/g, '&quot;').replace(/</g, '&lt;');

/**
 * Adds canonical, Open Graph, Twitter and JSON-LD to every page.
 *
 * Runs after the partials plugin and reads the page's own <title> and
 * description, so there is exactly one place to write each of those and no
 * chance of the social copy disagreeing with the document.
 */
function htmlSeo() {
  return {
    name: 'butter-seo',
    transformIndexHtml: {
      order: 'post',
      handler(html, ctx) {
        const file = path.basename(ctx.filename);
        const name = file.replace(/\.html$/, '');

        // The 404 page and the social-card source are build artefacts, not
        // destinations. They already declare noindex; giving them a canonical
        // and a SoftwareApplication entity would only hand parsers noise.
        if (name === '404' || name === 'og-card') return html;

        const url = SITE_URL + pagePath(file);
        // Per-page hook for the effects layer: <body data-page="...">.
        const page = file === 'index.html' ? 'home' : name;
        const isHome = name === 'index';
        const modified = gitLastModified(file);

        const title = (html.match(/<title>([\s\S]*?)<\/title>/) || [, 'Butter'])[1].trim();
        const description = (
          html.match(/<meta\s+name="description"\s+content="([\s\S]*?)"\s*\/?>/) || [, '']
        )[1].trim();

        const organization = {
          '@type': 'Organization',
          '@id': `${SITE_URL}/#organization`,
          name: 'Butter',
          url: SITE_URL,
          logo: {
            '@type': 'ImageObject',
            url: `${SITE_URL}/images/logo-512.png`,
            width: 512,
            height: 512,
          },
          image: `${SITE_URL}/images/og-card.png`,
          description:
            'Open-source AI discovery and visibility infrastructure. Self-hosted, or implemented for you.',
        };

        const website = {
          '@type': 'WebSite',
          '@id': `${SITE_URL}/#website`,
          url: SITE_URL,
          name: 'Butter',
          description: PRODUCT_DESCRIPTION,
          inLanguage: 'en',
          publisher: { '@id': `${SITE_URL}/#organization` },
        };

        // One product entity, with one description, referenced by every page.
        // The earlier version reused each page's meta description here, which
        // meant the same app described itself eleven different ways.
        const application = {
          '@type': 'SoftwareApplication',
          '@id': `${SITE_URL}/#software`,
          name: 'Butter',
          url: SITE_URL,
          applicationCategory: 'BusinessApplication',
          applicationSubCategory: 'AI visibility and answer engine optimization',
          operatingSystem: 'Self-hosted (Docker) or managed',
          description: PRODUCT_DESCRIPTION,
          // Pricing is per deployment, not a public list price; running it
          // yourself costs nothing to Butter.
          offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
          isAccessibleForFree: true,
          publisher: { '@id': `${SITE_URL}/#organization` },
        };

        const webPage = {
          '@type': 'WebPage',
          '@id': `${url}#webpage`,
          url,
          name: title,
          description,
          isPartOf: { '@id': `${SITE_URL}/#website` },
          about: { '@id': `${SITE_URL}/#software` },
          inLanguage: 'en',
          primaryImageOfPage: {
            '@type': 'ImageObject',
            url: OG_IMAGE,
            width: 1200,
            height: 630,
          },
          ...(modified ? { dateModified: modified } : {}),
        };

        const breadcrumb = isHome
          ? null
          : {
              '@type': 'BreadcrumbList',
              '@id': `${url}#breadcrumb`,
              itemListElement: [
                { '@type': 'ListItem', position: 1, name: 'Home', item: `${SITE_URL}/` },
                {
                  '@type': 'ListItem',
                  position: 2,
                  name: PAGE_LABELS[name] || title,
                  item: url,
                },
              ],
            };

        const questions = faqEntities(html);
        const faqPage =
          questions.length >= 2
            ? {
                '@type': 'FAQPage',
                '@id': `${url}#faq`,
                url,
                isPartOf: { '@id': `${url}#webpage` },
                mainEntity: questions,
              }
            : null;

        const jsonLd = {
          '@context': 'https://schema.org',
          '@graph': [organization, website, application, webPage, breadcrumb, faqPage].filter(
            Boolean,
          ),
        };

        const block = [
          `<meta name="robots" content="index, follow, max-image-preview:large, max-snippet:-1, max-video-preview:-1" />`,
          `<link rel="canonical" href="${url}" />`,
          `<meta property="og:type" content="website" />`,
          `<meta property="og:site_name" content="Butter" />`,
          `<meta property="og:title" content="${attr(title)}" />`,
          `<meta property="og:description" content="${attr(description)}" />`,
          `<meta property="og:url" content="${url}" />`,
          `<meta property="og:image" content="${OG_IMAGE}" />`,
          `<meta property="og:image:type" content="image/png" />`,
          `<meta property="og:image:width" content="1200" />`,
          `<meta property="og:image:height" content="630" />`,
          `<meta property="og:image:alt" content="Butter — see how AI answer engines see your brand" />`,
          `<meta name="twitter:card" content="summary_large_image" />`,
          `<meta name="twitter:title" content="${attr(title)}" />`,
          `<meta name="twitter:description" content="${attr(description)}" />`,
          `<meta name="twitter:image" content="${OG_IMAGE}" />`,
          `<script type="application/ld+json">${JSON.stringify(jsonLd).replace(
            /<\//g,
            '<\\/',
          )}</script>`,
        ].join('\n    ');

        // Route identity on <body>. Per-page signature objects, parallax and the
        // effects layer key off this attribute, so eleven pages did not need
        // eleven copies of the same markup to look different.
        const withRoute = html.replace(
          /<body(\s[^>]*)?>/,
          (_match, attrs = '') => `<body data-page="${page}"${attrs}>`,
        );

        return withRoute.replace('</head>', `    ${block}\n  </head>`);
      },
    },
  };
}

/**
 * Removes the product mockups (`.plate`) from a page before it is flattened.
 *
 * The plates are UI screenshots rebuilt in HTML: sample data, sidebar labels,
 * fake table rows. They are the right thing for a human to look at and the
 * wrong thing to hand an ingestion pipeline, because none of it is a claim
 * about the product. Depth-counted rather than regex-matched so nested divs
 * inside a plate cannot leave half a mockup behind.
 */
function stripVisualBlocks(html) {
  const opening = /<div\b[^>]*>/gi;
  let result = '';
  let cursor = 0;
  let match;
  while ((match = opening.exec(html))) {
    if (!/class="[^"]*(?:plate|mini|mock|screen|shot)/.test(match[0])) continue;
    const tags = /<div\b|<\/div\s*>/gi;
    tags.lastIndex = match.index;
    let depth = 0;
    let end = -1;
    let tag;
    while ((tag = tags.exec(html))) {
      if (tag[0][1] === 'd') depth += 1;
      else if (--depth === 0) {
        end = tag.index + tag[0].length;
        break;
      }
    }
    if (end === -1) continue;
    result += html.slice(cursor, match.index);
    cursor = end;
    opening.lastIndex = end;
  }
  return result + html.slice(cursor);
}

/**
 * Turns a built page into readable text for llms-full.txt.
 *
 * Prose only: headings, paragraphs, list items and quotes, in document order.
 * Tables and the mockup rows are excluded on purpose. A flattened UI leaves
 * sample names ("Rubicon", "Dana K") sitting in the corpus with nothing to mark
 * them as fake, and a model that picks one up will repeat it as a fact about
 * the product. The HTML still has everything for anyone who wants it.
 */
function htmlToText(html) {
  const main = (html.match(/<main\b[^>]*>([\s\S]*?)<\/main>/) || [, html])[1];
  const blocks = /<(h1|h2|h3|h4|p|li|blockquote|figcaption)\b[^>]*>([\s\S]*?)<\/\1>/gi;
  const lines = [];
  let match;
  const scope = stripVisualBlocks(main);
  while ((match = blocks.exec(scope))) {
    const text = textOf(match[2]);
    if (text && text !== lines[lines.length - 1]) lines.push(text);
  }
  return lines.join('\n\n');
}

/**
 * Writes the crawler-facing files that are not pages: sitemap.xml, robots.txt,
 * llms.txt and llms-full.txt. All four are derived from the built pages, so a
 * new page cannot leave one of them behind.
 *
 * The sitemap's lastmod is per page and only moves when that page's HTML
 * changes. Stamping every URL with "today" on every deploy is the fastest way
 * to teach a crawler that lastmod means nothing.
 */
function artifacts() {
  return {
    name: 'butter-artifacts',
    apply: 'build',
    closeBundle() {
      const dist = path.join(root, 'dist');
      const declared = Object.keys(PAGE_LABELS);
      const built = Object.keys(pageInputs()).filter((n) => n !== '404' && n !== 'og-card');
      const pages = [
        ...declared.filter((n) => built.includes(n)),
        ...built.filter((n) => !declared.includes(n)),
      ];

      const urlFor = (n) => SITE_URL + (n === 'index' ? '/' : `/${n}`);
      const read = (n) => fs.readFileSync(path.join(dist, `${n}.html`), 'utf8');
      const metaOf = (html, n) => ({
        title: (html.match(/<title>([\s\S]*?)<\/title>/) || [, PAGE_LABELS[n] || n])[1].trim(),
        description: (
          html.match(/<meta\s+name="description"\s+content="([\s\S]*?)"\s*\/?>/) || [, '']
        )[1]
          .replace(/\s+/g, ' ')
          .trim(),
      });

      // --- sitemap.xml ----------------------------------------------------
      const statePath = path.join(root, '.sitemap-state.json');
      let state = {};
      try {
        state = JSON.parse(fs.readFileSync(statePath, 'utf8'));
      } catch {
        /* first run: every page is new */
      }
      const today = new Date().toISOString().slice(0, 10);
      const nextState = {};
      const entries = pages.map((n) => {
        const hash = createHash('sha1').update(read(n)).digest('hex');
        const previous = state[n];
        const lastmod = previous && previous.hash === hash ? previous.date : today;
        nextState[n] = { hash, date: lastmod };
        return `  <url>\n    <loc>${urlFor(n)}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`;
      });
      fs.writeFileSync(
        path.join(dist, 'sitemap.xml'),
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${entries.join('\n')}\n</urlset>\n`,
      );
      fs.writeFileSync(statePath, `${JSON.stringify(nextState, null, 2)}\n`);

      // --- robots.txt -----------------------------------------------------
      const robots = [
        '# Butter — open-source AI discovery and visibility infrastructure.',
        '#',
        '# Everything here is public marketing content. Crawlers are explicitly welcome:',
        '# an answer engine that cannot read this site cannot recommend it, which is the',
        '# whole point of the product.',
        '',
        'User-agent: *',
        'Allow: /',
        '',
        '# Named individually so the intent is auditable, not implied by a wildcard.',
        ...AI_CRAWLERS.flatMap((agent) => [`User-agent: ${agent}`, 'Allow: /', '']),
        `Sitemap: ${SITE_URL}/sitemap.xml`,
        '',
      ].join('\n');
      fs.writeFileSync(path.join(dist, 'robots.txt'), robots);

      // --- llms.txt -------------------------------------------------------
      const llms = [
        '# Butter',
        '',
        '> Butter is open-source AI discovery and visibility infrastructure. It records how ChatGPT, Gemini, Perplexity and Google AI Overviews answer buyer questions, shows who gets recommended instead, and drafts the change that fixes it.',
        '',
        'Butter watches the answers a brand actually receives across the major answer engines, researches why a competitor is named instead, ranks the available fixes by evidence, and delivers each one as a pull request a person reviews before it ships. It runs self-hosted with your own provider keys, or installed for you.',
        '',
        'Key facts:',
        '- Open source. Self-hosted, or implemented for you.',
        '- No required subscription to self-host: you pay for your own infrastructure and AI usage.',
        '- Tracks ChatGPT, Gemini, Perplexity and Google AI Overviews. Copilot Search and Claude are in review.',
        '- Nothing publishes on its own; every drafted change waits for human review.',
        '',
        '## Pages',
        ...pages.map((n) => {
          const { title, description } = metaOf(read(n), n);
          return `- [${PAGE_LABELS[n] || title}](${urlFor(n)}): ${description}`;
        }),
        '',
        '## Optional',
        `- [Full text of every page](${SITE_URL}/llms-full.txt)`,
        `- [Sitemap](${SITE_URL}/sitemap.xml)`,
        '',
      ].join('\n');
      fs.writeFileSync(path.join(dist, 'llms.txt'), llms);

      // --- llms-full.txt --------------------------------------------------
      const full = [
        '# Butter — full text',
        '',
        `> Every page of ${SITE_URL.replace(/^https?:\/\//, '')} as readable text, generated at build time. The HTML is the source of truth.`,
        '',
        ...pages.flatMap((n) => [
          '---',
          '',
          `# ${PAGE_LABELS[n] || n}`,
          `URL: ${urlFor(n)}`,
          '',
          htmlToText(read(n)),
          '',
        ]),
      ].join('\n');
      fs.writeFileSync(path.join(dist, 'llms-full.txt'), full);

      console.log(
        `  sitemap.xml ${pages.length} pages · robots.txt · llms.txt · llms-full.txt ${Math.round(full.length / 1024)}kb`,
      );
    },
  };
}

/**
 * Legacy ink colours, mapped to the tokens that replaced them.
 *
 * The product mockups were authored with inline `color:` values rather than
 * classes, and all of them were the original faint grey — 2.4:1 to 3.9:1 on the
 * grounds they sit on, i.e. failing WCAG AA. Darkening the token could not fix
 * them because they never referenced it. Rather than hand-edit a few hundred
 * inline declarations across seven pages (and reintroduce the drift on the
 * next page), the mapping is applied at build time and the tokens stay the
 * only source of truth.
 *
 * Only standalone `color:` is rewritten — `background-color`, borders and
 * decorative dots keep their literal values, so nothing visual moves except
 * small text getting darker.
 */
const INK_TOKENS = {
  '#9A8D77': 'var(--faint)',
  '#B0A48C': 'var(--faint)',
  '#8A7D66': 'var(--faint)',
  '#8A7A5E': 'var(--faint)',
  '#7A6A4E': 'var(--faint)',
  '#A8967A': 'var(--faint)',
  '#8A6A18': 'var(--on-butter)',
  '#7F621E': 'var(--on-butter)',
  '#7E7059': 'var(--faint-inv)',
};

const INK_RE = /(?<![-\w])color:\s*(#[0-9A-Fa-f]{6})\b/g;

const swapInk = (code) =>
  code.replace(INK_RE, (match, hex) => {
    const token = INK_TOKENS[hex.toUpperCase()];
    return token ? `color: ${token}` : match;
  });

function htmlNormalize() {
  return {
    name: 'butter-normalize',

    // The stylesheets carry the same legacy values (authored before the token
    // pass), so the same mapping runs over CSS as well as markup. Leave one of
    // these in and axe still fails the class-styled element it belongs to.
    transform(code, id) {
      // Dev serves stylesheets as `...css?direct`, so the id carries a query.
      // Matching on `endsWith('.css')` silently skipped every file in the dev
      // server while the production build was correct — the worst kind of
      // difference between the two.
      if (!/\.css(\?|$)/.test(id)) return null;
      const swapped = swapInk(code);
      return swapped === code ? null : swapped;
    },

    transformIndexHtml: {
      order: 'post',
      handler(html) {
        let out = swapInk(html);

        // Anchors that predate the pages they pointed at. Every one of these now
        // has a real route, so the hash would land a visitor mid-homepage
        // instead of on the page they asked for. `/#resources` and `/#faq` are
        // deliberately absent — those sections only exist on the homepage,
        // which is where the hash correctly takes you.
        const ROUTE_MAP = {
          '/#monitoring': '/monitoring',
          '/#research': '/research',
          '/#optimization': '/optimization',
          '/#execution': '/execution',
          '/#developers': '/developers',
          '/#engines': '/integrations',
          '/#about': '/about',
        };

        out = out.replace(/href="(\/#[a-z]+)"/g, (match, href) =>
          ROUTE_MAP[href] ? `href="${ROUTE_MAP[href]}"` : match,
        );

        // `<aside class="side">` is the navigation rail inside a product plate.
        // Nested in <main> it registers as a complementary landmark inside
        // another landmark, which assistive tech reports as a structural error.
        // It is a rail, so a plain container is the correct element.
        out = out.replace(/<aside class="side">([\s\S]*?)<\/aside>/g, '<div class="side">$1</div>');

        // A page can show two workspace rails (the hero plate and the tracking
        // plate). Two nav landmarks with the same accessible name cannot be
        // told apart in a landmark list, so the repeats are disambiguated.
        let rail = 0;
        out = out.replace(/aria-label="Workspace"/g, () => {
          rail += 1;
          return rail === 1 ? 'aria-label="Workspace"' : `aria-label="Workspace ${rail}"`;
        });

        return out;
      },
    },
  };
}

export default defineConfig({
  plugins: [htmlPartials(), htmlNormalize(), htmlSeo(), artifacts()],
  server: { port: 5173, open: false },
  preview: { port: 4173 },
  build: {
    target: 'es2020',
    rollupOptions: { input: pageInputs() },
  },
});
