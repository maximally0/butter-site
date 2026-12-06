import { defineConfig } from 'vite';
import fs from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';

const root = path.dirname(fileURLToPath(import.meta.url));
const partialsDir = path.join(root, 'src', 'partials');

/**
 * The public origin. Set this to the real domain before launch — canonical
 * tags, the sitemap and structured data are all built from it.
 */
const SITE_URL = 'https://meltingbutter.paramam.works';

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
        const url = SITE_URL + pagePath(file);
        const page = file === 'index.html' ? 'home' : file.replace(/\.html$/, '');

        const title = (html.match(/<title>([\s\S]*?)<\/title>/) || [, 'Butter'])[1].trim();
        const description = (
          html.match(/<meta\s+name="description"\s+content="([\s\S]*?)"\s*\/?>/) || [, '']
        )[1].trim();

        const jsonLd = {
          '@context': 'https://schema.org',
          '@graph': [
            {
              '@type': 'Organization',
              '@id': `${SITE_URL}/#organization`,
              name: 'Butter',
              url: SITE_URL,
              description:
                'Open-source AI discovery and visibility infrastructure. Self-hosted, or implemented for you.',
            },
            {
              '@type': 'SoftwareApplication',
              name: 'Butter',
              applicationCategory: 'BusinessApplication',
              operatingSystem: 'Self-hosted',
              url: SITE_URL,
              description,
              // Pricing is per deployment, not a public list price.
              offers: { '@type': 'Offer', price: '0', priceCurrency: 'USD' },
              isAccessibleForFree: true,
              publisher: { '@id': `${SITE_URL}/#organization` },
            },
          ],
        };

        const block = [
          `<link rel="canonical" href="${url}" />`,
          `<meta property="og:type" content="website" />`,
          `<meta property="og:site_name" content="Butter" />`,
          `<meta property="og:title" content="${attr(title)}" />`,
          `<meta property="og:description" content="${attr(description)}" />`,
          `<meta property="og:url" content="${url}" />`,
          `<meta property="og:image" content="${SITE_URL}/images/og-card.png" />`,
          `<meta property="og:image:width" content="1200" />`,
          `<meta property="og:image:height" content="630" />`,
          `<meta property="og:image:alt" content="Butter — see how AI answer engines see your brand" />`,
          `<meta name="twitter:card" content="summary_large_image" />`,
          `<meta name="twitter:title" content="${attr(title)}" />`,
          `<meta name="twitter:description" content="${attr(description)}" />`,
          `<meta name="twitter:image" content="${SITE_URL}/images/og-card.png" />`,
          `<script type="application/ld+json">${JSON.stringify(jsonLd)}</script>`,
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
 * Writes dist/sitemap.xml from the same page list the build uses, so a new page
 * cannot be forgotten. robots.txt lives in public/ and points here.
 */
function sitemap() {
  return {
    name: 'butter-sitemap',
    apply: 'build',
    closeBundle() {
      // 404 and the social-card source are build artifacts, not destinations:
      // neither belongs in the sitemap.
      const pages = Object.keys(pageInputs())
        .filter((name) => name !== '404' && name !== 'og-card')
        .map((name) => (name === 'index' ? '/' : `/${name}`));
      const lastmod = new Date().toISOString().slice(0, 10);
      const urls = pages
        .map(
          (page) =>
            `  <url>\n    <loc>${SITE_URL}${page}</loc>\n    <lastmod>${lastmod}</lastmod>\n  </url>`,
        )
        .join('\n');

      fs.writeFileSync(
        path.join(root, 'dist', 'sitemap.xml'),
        `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${urls}\n</urlset>\n`,
      );
      console.log(`  sitemap.xml  ${pages.length} pages`);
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
  plugins: [htmlPartials(), htmlNormalize(), htmlSeo(), sitemap()],
  server: { port: 5173, open: false },
  preview: { port: 4173 },
  build: {
    target: 'es2020',
    rollupOptions: { input: pageInputs() },
  },
});
