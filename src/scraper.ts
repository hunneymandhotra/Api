import { chromium } from 'playwright';
import * as path from 'path';
import * as fs from 'fs';
import * as dotenv from 'dotenv';

dotenv.config();

const STORAGE_PATH = path.join(__dirname, '..', 'storageState.json');

export interface ScrapedRecruiter {
  email: string;
  name: string;
  postUrl: string;
  postText: string;
}

export async function scrapeRecentPosts(keywords: string): Promise<ScrapedRecruiter[]> {
  console.log(`Starting scraper for keywords: "${keywords}"`);
  
  const USER_DATA_DIR = path.join(__dirname, '..', '.linkedin_profile');
  if (!fs.existsSync(USER_DATA_DIR)) {
    throw new Error(`LinkedIn profile directory not found at ${USER_DATA_DIR}. Please run 'npm run login' first.`);
  }

  // Normalize keywords (if outer quotes were stripped by dotenv, e.g., "JAVA DEVELOPER" AND "CONTRACT" -> JAVA DEVELOPER" AND "CONTRACT)
  let normalizedKeywords = keywords.trim();
  if (normalizedKeywords.includes('"') && !normalizedKeywords.startsWith('"') && !normalizedKeywords.endsWith('"')) {
    normalizedKeywords = `"${normalizedKeywords}"`;
  }

  // Construct URL
  const encodedKeywords = encodeURIComponent(normalizedKeywords);
  // structured search URL targeting content (posts), datePosted = past 24 hours, sorted by date_posted
  const searchUrl = `https://www.linkedin.com/search/results/content/?datePosted=%22past-24h%22&keywords=${encodedKeywords}&sortBy=%22date_posted%22`;

  console.log(`Navigating directly to URL: ${searchUrl}`);

  // Launch persistent context
  const context = await chromium.launchPersistentContext(USER_DATA_DIR, {
    headless: false, // Run in headful mode for debug visibility, or true for headless.
    channel: 'chrome',
    viewport: { width: 1280, height: 800 },
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  });
  
  // Disable navigator.webdriver flag
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', {
      get: () => undefined,
    });
  });

  const page = context.pages()[0] || (await context.newPage());

  try {
    await page.goto(searchUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
    
    // Give some time to render and handle lazy load elements
    await page.waitForTimeout(5000);

    // Let's verify we are logged in. If we see a login form, our cookies expired.
    const currentUrl = page.url();
    if (
      currentUrl.includes('linkedin.com/signup') || 
      currentUrl.includes('linkedin.com/login') || 
      currentUrl.includes('linkedin.com/checkpoint') || 
      currentUrl.includes('linkedin.com/authwall')
    ) {
      throw new Error('LinkedIn login/verification redirect detected. Session state (storageState.json) is not authenticated or has expired. Please re-run: npm run login');
    }

    console.log('Successfully navigated. Scrolling down to lazy-load more posts...');
    
    // Scroll 3 times to load more content
    for (let i = 1; i <= 3; i++) {
      console.log(`Scroll iteration ${i}/3...`);
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight));
      await page.waitForTimeout(4000); // Wait for API calls and rendering
    }

    // Capture post element selector. 
    // In LinkedIn, posts are rendered inside containers. We search for standard container classes or roles.
    // Usually posts have classes like `search-results-container` or cards list `div.update-components-actor`.
    // We will fetch all page text and evaluate the DOM to retrieve clean elements.
    console.log('Extracting post content from DOM...');

    // Run a DOM script to parse the post elements
    const postsData = await page.evaluate(() => {
      const posts: { text: string; authorName: string; postUrl: string }[] = [];
      
      // LinkedIn content update posts are typically enclosed in div elements with class containing 'feed-shared-update-v2' 
      // or inside 'div.search-results-container' structure.
      // Let's look for standard post wrappers: `.feed-shared-update-v2`, `[data-urn]`, `.search-content-entity` or general search cards.
      // A safe way is to find elements representing the update container.
      const cardSelectors = [
        '.reusable-search__result-container',
        '.feed-shared-update-v2',
        '.search-content-entity',
        'div.update-components-actor',
        'div[data-urn]'
      ];
      
      let cardElements: Element[] = [];
      for (const selector of cardSelectors) {
        const elements = Array.from(document.querySelectorAll(selector));
        if (elements.length > 0) {
          cardElements = elements;
          break;
        }
      }

      // Fallback: If no custom containers found, let's grab all divs that look like posts
      if (cardElements.length === 0) {
        cardElements = Array.from(document.querySelectorAll('div')).filter(el => {
          return el.className && typeof el.className === 'string' && el.className.includes('feed-shared-update');
        });
      }

      cardElements.forEach((card) => {
        // Extract post text
        // Usually text lives inside `.feed-shared-update-v2__description` or `.update-components-text` or general text elements.
        const textElement = card.querySelector('.feed-shared-update-v2__commentary, .update-components-text, .feed-shared-text');
        const text = textElement ? textElement.textContent || '' : card.textContent || '';

        // Extract author name
        const authorElement = card.querySelector('.update-components-actor__title, .feed-shared-actor__title, .update-components-actor__name');
        let authorName = authorElement ? authorElement.textContent || '' : '';
        authorName = authorName.replace(/[\n\t]/g, '').trim();

        // Extract post URL if possible (look for "urn" or specific links or action menu items)
        let postUrl = window.location.href;
        const linkElement = card.querySelector('a[href*="/feed/update/"], a[href*="/posts/"]');
        if (linkElement) {
          const href = linkElement.getAttribute('href');
          if (href) {
            postUrl = href.startsWith('http') ? href : `https://www.linkedin.com${href}`;
          }
        }
        
        posts.push({
          text: text.trim(),
          authorName: authorName,
          postUrl: postUrl
        });
      });

      return posts;
    });

    console.log(`Found ${postsData.length} raw posts on the page. Processing emails...`);

    const emailRegex = /([a-zA-Z0-9._-]+@[a-zA-Z0-9._-]+\.[a-zA-Z0-9_-]+)/gi;
    const recruiters: ScrapedRecruiter[] = [];
    const seenEmails = new Set<string>();

    const ignoredDomains = ['linkedin.com', 'example.com', 'test.com', 'placeholder.com', 'email.com', 'gmail.com.co'];

    for (const post of postsData) {
      if (!post.text) continue;
      
      const matches = post.text.match(emailRegex);
      if (matches) {
        for (const matchEmail of matches) {
          const cleanEmail = matchEmail.toLowerCase().trim();
          
          // Verify it's a valid email structure and not in ignored domains
          const domain = cleanEmail.split('@')[1];
          if (!domain) continue;

          if (ignoredDomains.some(ignored => domain.includes(ignored))) {
            continue;
          }

          if (!seenEmails.has(cleanEmail)) {
            seenEmails.add(cleanEmail);
            recruiters.push({
              email: cleanEmail,
              name: post.authorName || 'Recruiter',
              postUrl: post.postUrl,
              postText: post.text
            });
          }
        }
      }
    }

    console.log(`Scrape finished. Extracted ${recruiters.length} unique emails from posts.`);
    return recruiters;

  } finally {
    await context.close();
  }
}

// Support running directly as dry-run
if (require.main === module) {
  const isDryRun = process.argv.includes('--dry-run');
  if (isDryRun) {
    const keywords = process.env.SEARCH_KEYWORDS || '"JAVA DEVELOPER" AND "CONTRACT"';
    scrapeRecentPosts(keywords)
      .then((data) => {
        console.log('\n--- Scraped Recruiters Data ---');
        console.log(JSON.stringify(data, null, 2));
      })
      .catch((err) => {
        console.error('Dry-run failed:', err);
      });
  }
}
