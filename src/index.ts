import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';
import { scrapeRecentPosts } from './scraper';
import { sendApplicationEmail, delay } from './mailer';

dotenv.config();

async function main() {
  console.log('=== LinkedIn & Gmail Job Application Automation Pipeline ===');
  
  // Verify configuration
  const candidateName = process.env.CANDIDATE_NAME || '';
  const phone = process.env.CANDIDATE_PHONE || '';
  const resumePath = process.env.CANDIDATE_RESUME_PATH || 'resume.pdf';
  const keywords = process.env.SEARCH_KEYWORDS || '"JAVA DEVELOPER" AND "CONTRACT"';
  
  if (!candidateName || !phone) {
    console.error('Error: Candidate details (CANDIDATE_NAME, CANDIDATE_PHONE) not configured in .env.');
    process.exit(1);
  }

  // Verify resume exists
  const absoluteResumePath = path.isAbsolute(resumePath) 
    ? resumePath 
    : path.resolve(process.cwd(), resumePath);
    
  if (!fs.existsSync(absoluteResumePath)) {
    console.error(`Error: Resume file not found at: ${absoluteResumePath}`);
    console.error('Please put your resume PDF in the project folder or configure CANDIDATE_RESUME_PATH in .env');
    process.exit(1);
  }

  // Define delays
  const minDelaySec = parseInt(process.env.MIN_DELAY_SECONDS || '30', 10);
  const maxDelaySec = parseInt(process.env.MAX_DELAY_SECONDS || '60', 10);

  try {
    // Step 1: Scrape candidates
    console.log('\n--- Step 1: Searching LinkedIn & Extracting Emails ---');
    const recruiters = await scrapeRecentPosts(keywords);
    
    if (recruiters.length === 0) {
      console.log('No recruiter emails found in the posts of the past 24 hours. Done.');
      return;
    }

    console.log(`\nFound ${recruiters.length} target emails. Starting email dispatch sequence...`);
    
    // Step 2: Send emails with rate limiting
    console.log('\n--- Step 2: Automated Email Dispatch ---');
    let successfulDispatches = 0;
    let failedDispatches = 0;

    for (let i = 0; i < recruiters.length; i++) {
      const recruiter = recruiters[i];
      console.log(`\n[Job ${i + 1}/${recruiters.length}] Processing recruiter: ${recruiter.name} (${recruiter.email})`);
      
      try {
        await sendApplicationEmail(recruiter, candidateName, phone, resumePath);
        successfulDispatches++;
      } catch (err: any) {
        console.error(`Failed to send email to ${recruiter.email}. Error: ${err.message || err}`);
        failedDispatches++;
      }

      // Apply delay between emails if there are more emails left to send
      if (i < recruiters.length - 1) {
        // Generate a random delay between min and max seconds
        const randomSeconds = Math.floor(Math.random() * (maxDelaySec - minDelaySec + 1)) + minDelaySec;
        console.log(`Rate Limiting: Waiting ${randomSeconds} seconds before sending the next email...`);
        await delay(randomSeconds * 1000);
      }
    }

    console.log('\n=== Execution Summary ===');
    console.log(`Total Target Recruiters: ${recruiters.length}`);
    console.log(`Successfully Emailed  : ${successfulDispatches}`);
    console.log(`Failed Dispatches     : ${failedDispatches}`);
    console.log('==========================');

  } catch (err: any) {
    console.error('Fatal pipeline error:', err.message || err);
    process.exit(1);
  }
}

main();
