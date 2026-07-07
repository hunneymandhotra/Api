import * as nodemailer from 'nodemailer';
import * as dotenv from 'dotenv';
import * as path from 'path';
import * as fs from 'fs';
import { ScrapedRecruiter } from './scraper';

dotenv.config();

// Create Nodemailer Transporter
function getTransporter() {
  const user = process.env.GMAIL_USER;
  const pass = process.env.GMAIL_APP_PASSWORD;

  if (!user || !pass || user.includes('your_email@gmail.com') || pass.includes('xxxx-xxxx-xxxx-xxxx')) {
    throw new Error('Gmail username or app password not configured in .env file. Please check settings.');
  }

  return nodemailer.createTransport({
    service: 'gmail',
    auth: {
      user: user,
      pass: pass
    }
  });
}

// Generate professional email HTML body
export function generateEmailHtml(recruiterName: string, candidateName: string, phone: string): string {
  const cleanName = recruiterName && recruiterName !== 'Recruiter' ? recruiterName.split(' ')[0] : 'Recruiter';
  
  return `
    <div style="font-family: Arial, sans-serif; font-size: 14px; line-height: 1.6; color: #333333;">
      <p>Hello ${cleanName},</p>
      
      <p>I hope you are doing well.</p>
      
      <p>I am writing to express my strong interest in the <strong>Java Developer Contract</strong> opportunity you recently posted on LinkedIn. With my background in Java/J2EE development, designing high-throughput applications, and building scalable microservices, I am confident I can add immediate value to your client projects.</p>
      
      <p>Here is a quick summary of my core qualifications:</p>
      <ul>
        <li>Extensive experience in Java backend development, Spring Boot, and cloud environments.</li>
        <li>Strong track record building secure, containerized applications (Docker, Kubernetes).</li>
        <li>Excellent communication skills, experience working in agile contract teams, and hitting immediate milestones.</li>
      </ul>
      
      <p>I have attached my resume for your review. I would appreciate the opportunity to speak with you about how my background aligns with your project requirements.</p>
      
      <p>Thank you for your time and consideration.</p>
      
      <p>Best regards,<br/>
      <strong>${candidateName}</strong><br/>
      Phone: ${phone}<br/>
      Email: ${process.env.GMAIL_USER}</p>
    </div>
  `;
}

// Helper to delay execution (rate limiting)
export function delay(ms: number): Promise<void> {
  return new Promise((resolve) => setTimeout(resolve, ms));
}

// Send a single application email
export async function sendApplicationEmail(
  recruiter: ScrapedRecruiter,
  candidateName: string,
  phone: string,
  resumePath: string
): Promise<void> {
  const transporter = getTransporter();
  const absoluteResumePath = path.isAbsolute(resumePath) 
    ? resumePath 
    : path.resolve(process.cwd(), resumePath);

  if (!fs.existsSync(absoluteResumePath)) {
    throw new Error(`Resume PDF not found at path: ${absoluteResumePath}`);
  }

  const mailOptions = {
    from: process.env.GMAIL_USER,
    to: recruiter.email,
    subject: `Application: Java Developer (Contract) - ${candidateName}`,
    html: generateEmailHtml(recruiter.name, candidateName, phone),
    attachments: [
      {
        filename: path.basename(absoluteResumePath),
        path: absoluteResumePath
      }
    ]
  };

  console.log(`Sending application email to: ${recruiter.email} (Recruiter: ${recruiter.name})...`);
  await transporter.sendMail(mailOptions);
  console.log(`Email successfully sent to ${recruiter.email}!`);
}

// Support running test email directly
if (require.main === module) {
  const isTest = process.argv.includes('--test');
  if (isTest) {
    console.log('Sending test email to configuration GMAIL_USER account...');
    const candidateName = process.env.CANDIDATE_NAME || 'Candidate Name';
    const phone = process.env.CANDIDATE_PHONE || '+1-000-000-0000';
    const resumePath = process.env.CANDIDATE_RESUME_PATH || 'resume.pdf';
    
    // Create a mock resume file if it doesn't exist for test purposes
    const mockResumePath = path.resolve(process.cwd(), resumePath);
    if (!fs.existsSync(mockResumePath)) {
      console.log(`Creating a placeholder resume file for test purposes at: ${mockResumePath}`);
      fs.writeFileSync(mockResumePath, 'Mock Resume PDF Content');
    }

    const testRecruiter: ScrapedRecruiter = {
      email: process.env.GMAIL_USER || 'your_email@gmail.com',
      name: 'Test Recruiter',
      postUrl: 'https://linkedin.com/mock-post',
      postText: 'Looking for a Java Developer for a contract role. Send email to test recruiter.'
    };

    sendApplicationEmail(testRecruiter, candidateName, phone, resumePath)
      .then(() => console.log('Test dispatch complete.'))
      .catch((err) => console.error('Test dispatch failed:', err));
  }
}
