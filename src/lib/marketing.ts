// The words that explain JobPipe to visitors, search engines and AI answer tools (ChatGPT, Perplexity, Google).
// One copy, used by the landing page, its structured data and /llms.txt, so they never disagree.
import { LEGAL, PLANS } from "./legal";

export const TITLE = "JobPipe: your job search, run like your sales pipeline";

export const DESCRIPTION =
  "The job search built for sales people: SDRs, AEs and sales leaders. New roles every morning, each scored against your CV, a tailored CV for each one, and a quick way to find who you know there.";

export const DEFINITION = `JobPipe is a job search tool for sales and go-to-market (GTM) professionals in India, the US, APAC and EMEA. You upload your CV and pick several target roles. Every morning it searches job boards and company careers pages, ranks every job by fit, scores the ones you pick against each role with a reason, tailors your CV and cover letter without inventing facts, and helps you find who you know at each company on LinkedIn. It is in beta, open to sales and GTM professionals: a ${PLANS.trialDays}-day free trial, then a free plan (daily jobs, tracker, a few AI scores and 1 tailored CV to try), or every AI tool for 1 month at ₹${PLANS.full} (₹${PLANS.founding} for the next ${PLANS.foundingSeats} founding members) or ${PLANS.passMonths} months at ₹${PLANS.pass.toLocaleString("en-IN")} (₹${PLANS.foundingPass.toLocaleString("en-IN")} founding). It is open source.`;

export const STEPS = [
  "Upload your CV and pick the sales roles you want.",
  "Every morning, JobPipe finds new sales jobs and gives each one a fit score out of 100 against your CV, with the reason and the gaps.",
  "For the jobs you like, get an ATS-friendly CV rewritten in the job's own words, plus a cover letter and referral note.",
  "Open Today: answer replies, apply, follow up, and try three new companies.",
];

export const FAQ: [string, string][] = [
  [
    "What is JobPipe?",
    "JobPipe is a job search tool for sales and GTM people that finds jobs, scores each one against your CV and tailors your application. Upload your CV and pick your target roles. Every morning it searches job boards and company careers pages, explains each score, drafts a tailored CV and cover letter, and helps you find who you know there.",
  ],
  [
    "How is JobPipe different from LinkedIn Jobs or Naukri?",
    "LinkedIn Jobs and Naukri list jobs; JobPipe works through them for you. It searches job boards and company careers pages every morning, scores each job against each role you want with a reason, and flags stale or ghost jobs. Then it tailors your CV, helps you find who you know at the company, and tracks your follow-ups.",
  ],
  [
    "Does JobPipe make up experience on my CV?",
    "No, JobPipe never invents experience. It rewrites your CV for each job using only the facts in the CV you uploaded and the answers you give it, leading with what the posting asks for. A second check then fixes any line your own CV does not back, before you apply.",
  ],
  [
    "Is the tailored CV ATS-friendly?",
    "Yes. An ATS (applicant tracking system) is the software companies use to screen CVs by keywords. JobPipe writes each tailored CV in the job posting's own words, keeps every posting keyword your experience backs, and never adds one it doesn't. Download it as a one-column PDF that ATS software reads cleanly, and use the free CV match check to see which keywords you cover and which are missing.",
  ],
  [
    "How does JobPipe score jobs?",
    "JobPipe's AI reads each job the way a hiring manager would and scores your fit from 0 to 100 against your CV. Every score says why, lists what the job asks for that your CV doesn't show, and flags blockers such as work permits. 80 and above means apply now; under 60 is usually a skip.",
  ],
  [
    "How much does JobPipe cost?",
    `JobPipe has a free plan you keep after a ${PLANS.trialDays}-day free trial: daily sales jobs, a tracker, a few AI fit scores a day and 1 tailored CV to try. Every AI tool costs ₹${PLANS.full} for 1 month or ₹${PLANS.pass.toLocaleString("en-IN")} for a ${PLANS.passMonths}-month Job Hunt Pass, paid once with no auto-renewal. The next ${PLANS.foundingSeats} founding members pay ₹${PLANS.founding} or ₹${PLANS.foundingPass.toLocaleString("en-IN")}. Sales and GTM professionals get access straight away. Pay by UPI, card or net banking through Razorpay.`,
  ],
  [
    "Who is JobPipe for?",
    "JobPipe is for sales and go-to-market (GTM) people looking for their next role. That includes SDR and BDR leaders, Account Executives, GTM strategy and AI GTM roles, and sales leadership. It was built by a senior sales leader during a real job hunt, so it follows how sales people actually search: several roles at once.",
  ],
  [
    "Is my data safe? Does JobPipe read my Gmail?",
    "Your data is used only to run your job search, and we do not sell it or use it for ads. Connecting Gmail is optional and read-only: JobPipe reads recruiting emails and your calendar to update your applications, and cannot send, delete or change anything. You can disconnect anytime, or ask us to delete your account.",
  ],
  [
    "Which locations does JobPipe cover?",
    "JobPipe covers sales jobs in India and the US, and remote roles across APAC and EMEA. Set your city and it searches there: in an Indian city it shows that city, anywhere in India and remote roles open to India or APAC; in a US city, US roles. Every job is scored against your roles, so ones that don't fit sink to the bottom.",
  ],
  [
    "What does JobPipe do each day?",
    "JobPipe gives you a Today page with a short daily routine for your job search. Each morning it lists replies to answer, new jobs worth applying to, follow-ups that are due, and three new companies to look at. If you connect Gmail, recruiter replies show up there without you copying anything over.",
  ],
];

/**
 * Wraps several schema.org items into one object with an "@graph" list.
 * Google reads both forms the same, but some in-app browsers (iPhone Safari webviews) run a script
 * that expects one object with "@context" and crashes on a bare list, which showed up in our error alerts.
 */
export function jsonLdGraph(items: Record<string, unknown>[]) {
  return {
    "@context": "https://schema.org",
    "@graph": items.map((item) => {
      const rest = { ...item };
      delete rest["@context"];
      return rest;
    }),
  };
}

/** schema.org data for the landing page: what the app is, what it costs, and the FAQ. */
export function landingJsonLd() {
  return [
    {
      "@context": "https://schema.org",
      "@type": "SoftwareApplication",
      name: LEGAL.product,
      url: LEGAL.site,
      description: DEFINITION,
      applicationCategory: "BusinessApplication",
      operatingSystem: "Web",
      offers: [
        { "@type": "Offer", name: "Free plan", price: 0, priceCurrency: "INR" },
        { "@type": "Offer", name: "1 month, founding price", price: PLANS.founding, priceCurrency: "INR" },
        { "@type": "Offer", name: "1 month", price: PLANS.full, priceCurrency: "INR" },
        { "@type": "Offer", name: "Job Hunt Pass, founding price (3 months)", price: PLANS.foundingPass, priceCurrency: "INR" },
        { "@type": "Offer", name: "Job Hunt Pass (3 months)", price: PLANS.pass, priceCurrency: "INR" },
      ],
    },
    {
      "@context": "https://schema.org",
      "@type": "Organization",
      name: LEGAL.product,
      url: LEGAL.site,
      email: LEGAL.email,
      // Where else JobPipe lives, so search engines and AI tools can tell it apart from other "JobPipe"s.
      sameAs: [LEGAL.linkedin, "https://github.com/connectwithvandy/job-hunt"],
      founder: { "@type": "Person", name: LEGAL.founder, jobTitle: "Sales leader", url: LEGAL.founderLinkedIn, sameAs: [LEGAL.founderLinkedIn] },
    },
    {
      "@context": "https://schema.org",
      "@type": "HowTo",
      name: "How JobPipe works",
      step: STEPS.map((text, i) => ({ "@type": "HowToStep", position: i + 1, text })),
    },
    {
      "@context": "https://schema.org",
      "@type": "FAQPage",
      mainEntity: FAQ.map(([q, a]) => ({ "@type": "Question", name: q, acceptedAnswer: { "@type": "Answer", text: a } })),
    },
  ];
}
