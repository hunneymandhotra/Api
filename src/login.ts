import { chromium } from 'playwright';
import * as path from 'path';
import * as readline from 'readline';

const USER_DATA_DIR = path.join(__dirname, '..', '.linkedin_profile');

function askQuestion(query: string): Promise<string> {
  const rl = readline.createInterface({
    input: process.stdin,
    output: process.stdout,
  });

  return new Promise((resolve) =>
    rl.question(query, (ans) => {
      rl.close();
      resolve(ans);
    })
  );
}

async function run() {
  console.log('Launching browser with persistent profile to log into LinkedIn...');
  console.log('A Chrome window will open. Please log into your LinkedIn account manually.');
  console.log('Complete any 2FA/verification or CAPTCHAs.');

  // Launch a persistent context. This stores all session state, cookies, and cache in the .linkedin_profile folder.
  const context = await chromium.launchPersistentContext(USER_DATA_DIR, {
    headless: false,
    channel: 'chrome', // Use local Google Chrome to mimic natural human footprint
    viewport: { width: 1280, height: 800 },
    userAgent: 'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/122.0.0.0 Safari/537.36',
  });

  // Conceal WebDriver property
  await context.addInitScript(() => {
    Object.defineProperty(navigator, 'webdriver', {
      get: () => undefined,
    });
  });

  const page = context.pages()[0] || (await context.newPage());
  
  await page.goto('https://www.linkedin.com/login');
  
  console.log('\n--- IMPORTANT ---');
  console.log('Once you have successfully logged in and are on the LinkedIn Feed/Home page,');
  console.log('return to this terminal and press ENTER.');
  console.log('-----------------\n');
  
  await askQuestion('Once you have successfully logged in and see your home feed, press [ENTER] here to save: ');
  
  // Verify if we actually have the core auth cookie
  const cookies = await context.cookies();
  const hasAuthCookie = cookies.some(c => c.name === 'li_at');
  if (!hasAuthCookie) {
    console.warn('\n⚠️ WARNING: Active login session cookie (li_at) not found.');
    console.warn('Please make sure you have fully logged into your LinkedIn homepage feed before pressing ENTER.');
  } else {
    console.log('Login session verified and saved successfully!');
  }

  await context.close();
  console.log('Browser closed. Setup complete!');
}

run().catch((err) => {
  console.error('An error occurred during login setup:', err);
});
