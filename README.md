# LinkedIn Recruiter Outreach & Application Automation

A modular TypeScript automation pipeline designed to streamline candidate job applications. The project searches LinkedIn for recent contract/full-time posts matching target keywords, extracts recruiter contact emails using regular expressions, and dispatches customized application emails with resume attachments via Gmail SMTP.

## Key Features

- **Persistent Browser Profile**: Uses Playwright's `launchPersistentContext` to preserve browser cookies, local storage, and history. This mimics standard human browsing activity and avoids triggering multi-factor authentication or CAPTCHAs on every run.
- **Dynamic Post Scraping & Regex Extraction**: Navigates targeted LinkedIn search URLs directly to bypass UI layout changes. Parses raw post content and extracts valid recruiter email addresses using pattern matching.
- **SMTP Email Dispatch**: Integrated with Nodemailer to securely authenticate and send HTML emails via Gmail SMTP using Google App Passwords.
- **Rate Limiting & Safety**: Includes randomized delays (default 30–60 seconds) between email dispatches to comply with Gmail's sending limits and prevent domain spam flags.
- **TypeScript & Modular Architecture**: Built with strict TypeScript typings and split into specialized modules for login state, scraping, and mailing.

---

## Project Structure

```text
├── src/
│   ├── login.ts      # Launches persistent browser session for manual authentication
│   ├── scraper.ts    # Searches LinkedIn posts and extracts recruiter emails
│   ├── mailer.ts     # Configures SMTP connection, email templates, and sending logic
│   └── index.ts      # Main pipeline orchestrator
├── .env.example      # Environment variables template
├── .gitignore        # Version control ignore lists
├── package.json      # Node dependencies and execution scripts
└── tsconfig.json     # TypeScript compiler options
```

---

## Installation & Setup

### Prerequisites
- Node.js (v18 or higher)
- Google Chrome installed on your local machine

### 1. Install Dependencies
```bash
npm install
npx playwright install chromium
```

### 2. Configure Environment Variables
Copy `.env.example` to `.env` and fill in your details:
```bash
cp .env.example .env
```

Edit the `.env` file:
- Configure your target job search keywords (e.g., `SEARCH_KEYWORDS="JAVA DEVELOPER" AND "CONTRACT"`).
- Configure candidate metadata (`CANDIDATE_NAME`, `CANDIDATE_PHONE`, and the path to your PDF resume `CANDIDATE_RESUME_PATH`).
- Enter your Gmail address (`GMAIL_USER`) and generate a 16-character **Google App Password** (`GMAIL_APP_PASSWORD`) in your Google Account Security settings.

---

## Usage Guide

### Step 1: Initialize LinkedIn Session
To bypass security checkpoints, run the login utility to authenticate your browser profile manually:
```bash
npm run login
```
A Google Chrome window will open. Log into your LinkedIn account. Once you see your homepage feed, return to the terminal and press **`[ENTER]`** to save the persistent browser state.

### Step 2: Validate Scraper (Dry Run)
Verify the scraper navigates, scrolls, and parses recruiter email targets without sending any application emails:
```bash
npm run scrape-dry
```

### Step 3: Verify Gmail Connection
Test the SMTP connection and send a test application email containing a placeholder resume to your own Gmail address:
```bash
npm run mail-test
```

### Step 4: Run the Complete Pipeline
Run the fully automated search, extraction, and outreach workflow:
```bash
npm start
```
