import {
  loadHeader,
  loadFooter,
  decorateIcons,
  decorateSections,
  decorateBlocks,
  decorateTemplateAndTheme,
  waitForFirstImage,
  loadSection,
  loadSections,
  loadCSS,
  getMetadata,
} from './aem.js';
import { SECTION_TEXT_OPTIONS, TEXT_OPTION_PREFIXES } from './text-options.js';

/**
 * AEM Content Fragment delivery settings for the blocks that render fragments (booking, stories),
 * set before any block decorates (conventions of waringme/eds-reusable-blocks content-fragment):
 *   publishHost     HTTPS origin of AEM publish (page metadata aem-publish-host if unset)
 *   queryNamespace  persisted-query namespace (page metadata aem-query-namespace if unset)
 *   connection      Universal Editor connection name
 * Author detection: an author-*.adobeaemcloud.com host (override with `author`).
 */
/*
 * folder listing settings for stories-folder and cards (scripts/folder-pages.js; conventions of
 * waringme/eds-reusable-blocks cards-folder):
 *   indexPath   the query index; siteRoot  AEM prefix removed from folder selections;
 *   authorRoot  AEM author API root: left to the block's /content/<site>/ detection on the AEM
 *               author host, '' (published behaviour) everywhere else — the local preview also
 *               serves pages under /content/…
 */
const onAemAuthorHost = window.location.hostname.startsWith('author-')
  && window.location.hostname.endsWith('.adobeaemcloud.com');
const folderListing = {
  indexPath: '/query-index.json',
  siteRoot: '/content/saudiaeds',
  ...(onAemAuthorHost ? {} : { authorRoot: '' }),
};
window.edsReusableBlocks = {
  ...window.edsReusableBlocks,
  storiesFolder: { ...folderListing, ...window.edsReusableBlocks?.storiesFolder },
  cardsFolder: { ...folderListing, ...window.edsReusableBlocks?.cardsFolder },
  contentFragment: {
    publishHost: 'https://publish-p208666-e2180259.adobeaemcloud.com',
    queryNamespace: 'saudiaeds',
    connection: 'aemconnection',
    ...window.edsReusableBlocks?.contentFragment,
  },
};

/**
 * Moves all the attributes from a given elmenet to another given element.
 * @param {Element} from the element to copy attributes from
 * @param {Element} to the element to copy attributes to
 */
export function moveAttributes(from, to, attributes) {
  if (!attributes) {
    // eslint-disable-next-line no-param-reassign
    attributes = [...from.attributes].map(({ nodeName }) => nodeName);
  }
  attributes.forEach((attr) => {
    const value = from.getAttribute(attr);
    if (value) {
      to?.setAttribute(attr, value);
      from.removeAttribute(attr);
    }
  });
}

/**
 * Move instrumentation attributes from a given element to another given element.
 * @param {Element} from the element to copy attributes from
 * @param {Element} to the element to copy attributes to
 */
export function moveInstrumentation(from, to) {
  moveAttributes(
    from,
    to,
    [...from.attributes]
      .map(({ nodeName }) => nodeName)
      .filter((attr) => attr.startsWith('data-aue-') || attr.startsWith('data-richtext-')),
  );
}

/**
 * Turns the section "Text style" options (section metadata, see tools/text-options) into the
 * option classes styles/text-options.css applies to the text inside the section.
 * @param {Element} main The container element
 */
function decorateSectionTextOptions(main) {
  main.querySelectorAll(':scope > .section').forEach((section) => {
    SECTION_TEXT_OPTIONS.forEach((key) => {
      const value = section.dataset[key];
      if (value && TEXT_OPTION_PREFIXES.some((prefix) => value.startsWith(prefix))) {
        section.classList.add(value);
      }
    });
  });
}

/**
 * Copies the text option classes of an authored element (a fragment section, a block row) onto
 * the element built from it, so header, footer and container items keep the author's text style.
 * @param {Element} from the authored element
 * @param {Element} to the decorated element
 */
export function copyTextOptions(from, to) {
  if (!from || !to) return;
  [...from.classList]
    .filter((c) => TEXT_OPTION_PREFIXES.some((prefix) => c.startsWith(prefix)))
    .forEach((c) => to.classList.add(c));
}

/**
 * Resolves the path of a chrome fragment (nav, footer). An authored `nav`/`footer` page
 * property wins; otherwise the fragment of the page's language root is used, so every
 * page under /en (or /content/<site>/en in the editor) shares /en/nav and /en/footer.
 * @param {string} name fragment name, e.g. 'nav' or 'footer'
 * @returns {string} fragment path
 */
export function getChromePath(name) {
  const meta = getMetadata(name);
  if (meta) return new URL(meta, window.location).pathname;
  const [, site = '', lang] = window.location.pathname
    // site: /content plus its site folder (/content/saudiaeds on AEM author); a page directly
    // under /content (the workspace preview's root page) is not a site folder
    .match(/^(\/content(?=\/|$)(?:\/[^/.]+(?=\/))?)?(?:\/([a-z]{2}(?:-[a-z]{2})?)(?=[/.]|$))?/i);
  return `${site}${lang ? `/${lang}` : ''}/${name}`;
}

/**
 * load fonts.css and set a session storage flag
 */
async function loadFonts() {
  await loadCSS(`${window.hlx.codeBasePath}/styles/fonts.css`);
  try {
    if (!window.location.hostname.includes('localhost')) sessionStorage.setItem('fonts-loaded', 'true');
  } catch (e) {
    // do nothing
  }
}

/**
 * Builds all synthetic blocks in a container element.
 * @param {Element} main The container element
 */
function buildAutoBlocks() {
  try {
    // TODO: add auto block, if needed
  } catch (error) {
    // eslint-disable-next-line no-console
    console.error('Auto Blocking failed', error);
  }
}

/**
 * Decorates formatted links to style them as buttons.
 * @param {HTMLElement} main The main container element
 */
export function decorateButtons(main) {
  main.querySelectorAll('p a[href]').forEach((a) => {
    a.title = a.title || a.textContent;
    const p = a.closest('p');
    const text = a.textContent.trim();

    // quick structural checks
    if (a.querySelector('img') || p.textContent.trim() !== text) return;

    // skip URL display links
    try {
      if (new URL(a.href).href === new URL(text, window.location).href) return;
    } catch { /* continue */ }

    // require authored formatting for buttonization
    const strong = a.closest('strong');
    const em = a.closest('em');
    if (!strong && !em) return;

    p.className = 'button-wrapper';
    a.className = 'button';
    if (strong && em) { // high-impact call-to-action
      a.classList.add('accent');
      const outer = strong.contains(em) ? strong : em;
      outer.replaceWith(a);
    } else if (strong) {
      a.classList.add('primary');
      strong.replaceWith(a);
    } else {
      a.classList.add('secondary');
      em.replaceWith(a);
    }
  });
}

/**
 * Decorates the main element.
 * @param {Element} main The main element
 */
// eslint-disable-next-line import/prefer-default-export
export function decorateMain(main) {
  decorateIcons(main);
  buildAutoBlocks(main);
  decorateSections(main);
  decorateSectionTextOptions(main);
  decorateBlocks(main);
  decorateButtons(main);
}

/**
 * Loads everything needed to get to LCP.
 * @param {Element} doc The container element
 */
async function loadEager(doc) {
  document.documentElement.lang = 'en';
  decorateTemplateAndTheme();
  const main = doc.querySelector('main');
  if (main) {
    decorateMain(main);
    document.body.classList.add('appear');
    await loadSection(main.querySelector('.section'), waitForFirstImage);
  }

  try {
    /* if desktop (proxy for fast connection) or fonts already loaded, load fonts.css */
    if (window.innerWidth >= 900 || sessionStorage.getItem('fonts-loaded')) {
      loadFonts();
    }
  } catch (e) {
    // do nothing
  }
}

/**
 * Loads everything that doesn't need to be delayed.
 * @param {Element} doc The container element
 */
async function loadLazy(doc) {
  loadHeader(doc.querySelector('header'));

  const main = doc.querySelector('main');
  await loadSections(main);

  const { hash } = window.location;
  const element = hash ? doc.getElementById(hash.substring(1)) : false;
  if (hash && element) element.scrollIntoView();

  loadFooter(doc.querySelector('footer'));

  loadCSS(`${window.hlx.codeBasePath}/styles/lazy-styles.css`);
  loadFonts();
}

/**
 * Loads everything that happens a lot later,
 * without impacting the user experience.
 */
function loadDelayed() {
  // eslint-disable-next-line import/no-cycle
  window.setTimeout(() => import('./delayed.js'), 3000);
  // load anything that can be postponed to the latest here
}

async function loadPage() {
  await loadEager(document);
  await loadLazy(document);
  loadDelayed();
}

loadPage();
