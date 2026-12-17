// Pages for the searches sales people actually type ("SDR jobs India", "account executive jobs Bengaluru").
import type { RegionKey } from "./regions";

// Each is a real guide to the role plus how JobPipe helps; no made-up salaries or job counts.

export type RolePage = {
  slug: string;
  title: string; // the H1, and the search title unless seoTitle is set
  /** The title Google shows, when it should differ from the H1: numbers and the words people search, under ~60 characters. */
  seoTitle?: string;
  description: string; // 140-160 characters, for Google
  intro: string;
  /**
   * The short answer, as label and fact pairs, shown in a box under the title. Google's answer box and AI tools
   * quote a page that states its facts plainly near the top. Only facts the page already says further down.
   */
  quick?: [string, string][];
  /** Explainer guides (not job lists) carry their own sections: a heading with text, a comparison table, or both. */
  sections?: { heading: string; text?: string; table?: { head: string[]; rows: string[][] }; links?: { href: string; label: string }[] }[];
  looksFor?: string[];
  /** Heading over the live roles, when "Open roles right now" would be unclear on an explainer. */
  jobsHeading?: string;
  /** Heading over the questions, when "Questions people ask" would be unclear (interview guides). */
  faqHeading?: string;
  faq: [string, string][];
  /** Which live roles to list: titles searched the way the app searches them, and the regions that count. */
  jobs: { titles: string[]; regions: RegionKey[]; india: boolean; exclude?: RegExp };
};

export const ROLE_PAGES: RolePage[] = [
  {
    slug: "sdr-vs-bdr",
    title: "SDR vs BDR: what is the difference?",
    jobsHeading: "SDR and BDR roles open right now",
    description: "SDR vs BDR explained: inbound vs outbound, how each is measured, how both compare to an Account Executive, and which job titles to apply for.",
    intro:
      "An SDR (Sales Development Representative) usually works inbound leads, people who already showed interest, while a BDR (Business Development Representative) usually prospects outbound, reaching companies that have not. Both book meetings for Account Executives. Many companies use the two titles for the same job, so read the job description, not the title.",
    sections: [
      {
        heading: "SDR vs BDR vs Account Executive",
        table: {
          head: ["", "SDR", "BDR", "Account Executive (AE)"],
          rows: [
            ["Full title", "Sales Development Representative", "Business Development Representative", "Account Executive"],
            ["Main job", "Qualify people who came in and book meetings", "Find new companies and book meetings", "Run deals from first meeting to signed contract"],
            ["Leads", "Mostly inbound: demo requests, sign-ups, events", "Mostly outbound: cold email, calls, LinkedIn", "Meetings from SDRs and BDRs, plus their own"],
            ["Measured on", "Meetings booked, speed of follow-up, pipeline created", "Meetings booked, pipeline created from new accounts", "Revenue closed against quota"],
            ["Usual next step", "Account Executive", "Account Executive", "Senior or enterprise AE, or sales manager"],
          ],
        },
      },
      {
        heading: "How to tell which one a job really is",
        text: "Look for the words in the job description, not the title. 'Inbound', 'MQL', 'demo requests' and 'speed to lead' mean SDR-style work. 'Outbound', 'net new', 'cold calling', 'target accounts' and 'territory' mean BDR-style work. Many roles in India are a mix, and many sell into the US, UK or Australia on shifted hours, which the job description usually says.",
      },
      {
        heading: "Which one should you apply for?",
        text: "Both. Recruiters search for both titles, and the work overlaps enough that your CV can serve either. Put your strongest proof first: meetings booked and pipeline created against target, the channels you used, and the market you sold into. If you prefer outbound, lead with cold outreach that worked; if inbound, lead with speed and conversion.",
      },
    ],
    faq: [
      ["What does SDR stand for?", "Sales Development Representative. In sales, an SDR qualifies leads and books meetings for Account Executives. Outside sales, SDR can mean other things, such as the IMF's Special Drawing Rights."],
      ["What does BDR stand for?", "Business Development Representative. A BDR prospects new companies, usually outbound, and books meetings for Account Executives."],
      ["Is a BDR higher than an SDR?", "No. They are usually the same level, both entry roles in B2B sales, and both lead to Account Executive. Some companies pay outbound BDRs slightly more because the work is harder, but it depends on the company."],
      ["Is an SDR the same as inside sales?", "Not quite. Inside sales means selling remotely rather than in person. SDRs and BDRs are part of inside sales, but some inside sales roles also close small deals themselves."],
      ["Which is better for becoming an Account Executive, SDR or BDR?", "Both lead there. Outbound BDR work teaches you to create pipeline from nothing, which AE interviews often test. What matters most is hitting target consistently and getting close to deals."],
      ["Do SDR and BDR jobs need sales experience?", "Often not. Many companies hire freshers and career switchers. Show proof you can do the work: targets you hit, customer-facing jobs, cold outreach you have done and clear writing."],
    ],
    jobs: { titles: ["SDR", "BDR", "Sales Development Representative", "Business Development Representative"], regions: ["india", "blr", "remote"], india: true },
  },
  {
    slug: "sdr-interview-questions",
    title: "SDR interview questions and answers (2026)",
    jobsHeading: "SDR and BDR roles open right now",
    faqHeading: "SDR interview questions, with how to answer",
    description: "Common SDR and BDR interview questions with how to answer each, how the mock cold call works, and what to ask the hiring manager before you say yes.",
    intro:
      "Most SDR and BDR interviews test three things: whether you can take rejection, whether you can talk and write clearly to a stranger, and whether you are coachable. Below are the questions that come up most, with how to answer each, and how to handle the mock cold call.",
    sections: [
      {
        heading: "How SDR interviews usually run",
        text: "First a recruiter screen: why sales, why this company, notice period and pay expectations. Then a hiring manager round on motivation, any numbers you have and how you handle objections. Most companies add a role play, a mock cold call or a written outreach email. Some end with a short call with a sales leader or an Account Executive.",
      },
      {
        heading: "The mock cold call",
        text: "Open politely and say why you are calling, tied to something real about their company. Ask one good question instead of pitching features. When they object, acknowledge it, ask one follow-up question, and try once more. Close by asking for a meeting at a specific time. Interviewers mostly judge your calm, your listening and whether you ask for the meeting, not whether you win.",
      },
      {
        heading: "Questions to ask the interviewer",
        text: "How many SDRs hit target last quarter? How many moved to Account Executive in the last year? What is the split between inbound and outbound? Which market and time zone will I sell into? How long is the ramp before full target? Which tools does the team use?",
      },
    ],
    faq: [
      ["Why do you want to be an SDR?", "Be specific: you like talking to new people, you are motivated by a clear target, and you want a path into B2B sales and then Account Executive. Add one real example, such as a target you hit or a time you convinced someone."],
      ["Tell me about a time you faced rejection.", "Pick a real example, say what you did next and what changed. Interviewers want proof that a no does not stop you, and that you learn from it rather than taking it personally."],
      ["How would you research a prospect before reaching out?", "Check the company's site, news, hiring and funding, then the person's role and recent LinkedIn activity. Pick one thing that connects to the problem your product solves, and use it in your first line. Keep research to a few minutes per prospect."],
      ["How would you write a cold email to a prospect?", "Short, about them, and with one ask: a first line tied to something real about their company, one sentence on a problem you solve for teams like theirs, and a simple question or a request for 15 minutes. No attachments and no long product description."],
      ["How do you handle 'We are not interested'?", "Acknowledge it, then ask one question to learn why, for example what they use today. If there is no fit, thank them and ask if you can check back later. Never argue."],
      ["How do you handle 'Just send me an email'?", "Agree, then ask one question so the email is useful: what would make it worth reading. Often that question restarts the conversation. Send the email the same day and refer to the call."],
      ["How would you plan your day as an SDR?", "Block time for research, outreach and follow-ups, put calls when buyers pick up, and keep the CRM up to date as you go. Mention that you would track your own numbers each week, not just activity."],
      ["Tell me about a target you hit or missed.", "Give the number, the time period and what you did. If you missed, say why and what you changed. Freshers can use a college, part-time or customer-facing target."],
      ["What do you know about our product and who buys it?", "Say who the buyer is, the problem they solve and one or two competitors, in your own words. Check their site, customer stories and job posts before the interview."],
      ["Where do you see yourself in two years?", "As an Account Executive, or on the way to it, after hitting target consistently as an SDR. It shows ambition that matches how SDR teams are built."],
      ["How do you take feedback?", "Give a real example of feedback you got, what you changed, and the result. Coachability is one of the main things SDR managers hire for."],
      ["Sell me this pen.", "Do not list features. Ask questions first: when did they last use a pen, what for, what annoyed them. Then tie the pen to the need they described, and ask for the sale."],
      ["Do I need sales experience to get an SDR job?", "Often not. Many companies hire freshers and career switchers. Show customer-facing work, targets you hit, outreach you have done and clear writing, and prepare well for the mock call."],
    ],
    jobs: { titles: ["SDR", "BDR", "Sales Development Representative", "Business Development Representative"], regions: ["india", "blr", "remote"], india: true },
  },
  {
    slug: "sales-interview-questions",
    title: "Sales interview questions and answers (2026)",
    jobsHeading: "Sales roles open right now",
    faqHeading: "Sales interview questions, with how to answer",
    description: "Common sales interview questions for SDR, BDR and Account Executive roles, with how to answer each, how role plays work, and questions to ask back.",
    intro:
      "Sales interviews check whether you can find and win business, handle a no, and talk honestly about your numbers. These are the questions that come up most for B2B sales roles, from SDR to Account Executive, with how to answer each.",
    sections: [
      {
        heading: "How sales interviews usually run",
        text: "A recruiter screen, then a hiring manager round on your numbers and how you sell, then a role play: a mock cold call for SDRs, a discovery call or deal presentation for Account Executives. Senior roles often add a panel or a final round with a sales leader.",
      },
      {
        heading: "Talking about your numbers",
        text: "Know your quota or target and your attainment for each year or quarter, your average deal size and sales cycle, and how much pipeline you built yourself. Be exact and do not round up: interviewers check. If you missed, say by how much, why and what you changed.",
      },
      {
        heading: "Questions to ask back",
        text: "What share of the team hit quota last year? Where do leads come from, and how much pipeline am I expected to build myself? What is the territory? How long is ramp? Why is this role open?",
      },
    ],
    faq: [
      ["Tell me about yourself.", "Two minutes: where you sell now, who to, one result with a number, and why this role is the next step. Leave out your full history; they have your CV."],
      ["Why sales?", "Give a real reason: you like the target, the people, being paid for results. Back it with an example of something you sold or a target you hit."],
      ["Walk me through your numbers.", "Quota and attainment by year or quarter, deal size, cycle length and segment. Say where the pipeline came from. Have the figures ready without looking them up."],
      ["Tell me about a deal you won.", "Pick one deal and tell it from first contact to signature: who the buyer was, their problem, who else was involved, the hardest moment and how you got past it, and the final size."],
      ["Tell me about a deal you lost.", "Be honest about why you lost and what you would do differently. Interviewers want self-awareness, not a story where nothing was your fault."],
      ["How do you build pipeline?", "Name your channels (outbound email, calls, LinkedIn, referrals, events), how you choose target accounts, and a number such as meetings or pipeline you created in a quarter."],
      ["How do you run a discovery call?", "Agree the agenda, ask about their current process, the problem, its cost, who decides and by when, then agree a clear next step. Most of the call should be them talking."],
      ["How do you handle price objections?", "Ask what they are comparing the price to, go back to the cost of the problem they described, and trade rather than discount: anything you give should get something back, such as a longer term or a faster signature."],
      ["Sell me this pen.", "Ask questions before pitching: how they use pens, what bothers them. Tie the pen to the need they gave you, then ask for the sale. The test is whether you discover before you pitch."],
      ["How do you handle rejection?", "Give a real example, what you did next and the result. Show you keep going and learn from it without taking it personally."],
      ["How do you forecast your deals?", "Explain the stages you use, what has to be true for a deal to move stage, and how close your past forecasts were. Mention the CRM you ran your pipeline in."],
      ["Why are you leaving your current job?", "Keep it forward-looking: bigger deals, a better market, a clearer path. Do not criticise your current company."],
      ["What are your salary expectations?", "Ask for the range first. If you must answer, give total pay (OTE) with the fixed and variable split you expect, based on your current pay and the market."],
      ["How do I answer sales interview questions as a fresher?", "Use examples from college, internships, part-time jobs or anything with a target or a customer. Prepare for the role play, research the company, and show you are coachable."],
    ],
    jobs: { titles: ["Account Executive", "SDR", "BDR", "Sales Development Representative"], exclude: /\bkey account\b|executive\s*-\s*account management|\btalent account\b/i, regions: ["india", "blr", "remote"], india: true },
  },
  {
    slug: "sdr-salary-india",
    title: "SDR salary in India (2026)",
    // Shown ~180 times a month at about spot 7 with almost no clicks (Search Console, Nov 2026): the range in the title gives a reason to click.
    seoTitle: "SDR & BDR Salary in India 2026: ₹10–22 LPA (Fixed + Variable)",
    jobsHeading: "SDR and BDR roles open right now",
    quick: [
      ["Total pay (OTE)", "About ₹10–22 lakh a year at SaaS companies, fixed plus variable"],
      ["Variable paid on", "Meetings held or pipeline created, monthly or quarterly"],
      ["Pays more", "Roles selling into the US, UK or Europe, and funded or global SaaS companies"],
      ["Starts lower", "Fresher roles and roles selling only into India"],
      ["Next step", "Account Executive, usually within one to two years: about ₹17–30 lakh a year"],
    ],
    description: "SDRs and BDRs in India earn about ₹10–22 LPA in 2026. See the fixed vs variable split, why US-shift roles pay more, and SDR jobs open today.",
    intro:
      "SDRs and BDRs at SaaS companies in India typically earn ₹10–22 lakh a year in total pay (fixed plus variable), from what I have seen working in sales development. How much of that is fixed depends on the company. Freshers, and roles selling only into India, often start lower.",
    sections: [
      {
        heading: "What moves SDR pay up or down",
        text: "The market you sell into matters most: roles selling into the US, UK or Europe usually pay more than roles selling into India. Then the company: funded or global SaaS companies tend to pay more than small local firms. Experience, outbound versus inbound work, and US or UK shift hours also change the offer.",
      },
      {
        heading: "Fixed pay, variable pay and OTE",
        text: "SDR offers are usually quoted as OTE, on-target earnings: fixed pay plus the variable pay you earn at 100% of target. Variable is usually paid monthly or quarterly on meetings held or pipeline created. Two offers with the same OTE can be very different if one is mostly fixed and the other mostly variable.",
      },
      {
        heading: "What to ask before you accept",
        text: "Ask for the fixed and variable split, what the target is and how it is measured, how many SDRs hit target last quarter, how often variable is paid, whether there are accelerators above target, and how long the ramp period is before full target applies.",
      },
    ],
    faq: [
      ["What is the average SDR salary in India?", "Most SDR and BDR roles at SaaS companies pay around ₹10–22 lakh a year in total pay, fixed plus variable. Fresher roles and roles selling only into India often start below that range."],
      ["What is the BDR salary in India?", "About the same as an SDR: many companies use the two titles for the same job. BDR roles at SaaS companies typically pay around ₹10–22 lakh a year in total pay, more when selling into the US or Europe."],
      ["What does a fresher SDR earn in India?", "Fresher SDR roles often start below the ₹10–22 lakh range, and pay rises quickly once you hit target for a few quarters. Ask how much of the offer is fixed, since freshers carry the most risk on variable pay."],
      ["Do SDRs get commission?", "Yes, as variable pay tied to meetings held or pipeline created, not closed revenue. It is usually paid monthly or quarterly and is part of the OTE quoted in the offer."],
      ["Do SDRs selling to the US earn more?", "Usually, yes. Roles selling into the US, UK or Europe tend to pay more than India-only roles, and often involve shifted working hours. Ask whether a shift allowance or transport is included."],
      ["How much more does an Account Executive earn than an SDR?", "A clear step up. AEs at SaaS companies in India typically earn ₹17–30 lakh a year in total pay, with a larger share as variable tied to closed revenue."],
      ["Is SDR a good job in India?", "For people who want a B2B sales career, yes: it is the most common way into SaaS sales, pay is good for an entry role, and most companies promote strong SDRs to Account Executive within one to two years."],
      ["How do I negotiate an SDR offer?", "Compare offers on OTE and on how achievable the target is, not just fixed pay. Ask how many SDRs hit target last quarter, and negotiate the fixed part if the variable looks hard to earn."],
    ],
    jobs: { titles: ["SDR", "BDR", "Sales Development Representative", "Business Development Representative"], regions: ["india", "blr", "remote"], india: true },
  },
  {
    slug: "account-executive-salary-india",
    title: "Account Executive salary in India (2026)",
    // Shown ~130 times a month at about spot 6 with no clicks (Search Console, Nov 2026).
    // 14 Dec: 56 shows at spot ~5, 0 clicks in 5–11 Dec; "per month" searched at spot ~4.
    seoTitle: "Account Executive Salary India 2026: ₹17–30 LPA, ₹1.4–2.5L/month",
    jobsHeading: "Account Executive roles open right now",
    quick: [
      ["Total pay (OTE)", "About ₹17–30 lakh a year at SaaS companies, fixed plus commission"],
      ["Commission paid on", "Revenue closed against quota, monthly or quarterly"],
      ["Pays more", "Enterprise roles at large global software companies"],
      ["Pays less", "SMB and India-only roles"],
      ["Ask before you accept", "What share of AEs hit quota last year, and whether commission is capped"],
    ],
    description: "Account Executives in India earn about ₹17–30 LPA in 2026 (₹1.4–2.5 lakh a month total). OTE vs fixed pay, enterprise vs SMB, quota questions, open AE jobs.",
    intro:
      "Account Executives (AEs) at SaaS companies in India typically earn ₹17–30 lakh a year in total pay (fixed plus variable), from what I have seen working in sales. How much of that is fixed depends on the company. Enterprise roles at large global software companies often pay more; SMB and India-only roles often pay less.",
    sections: [
      {
        heading: "What moves AE pay up or down",
        text: "Segment and deal size come first: enterprise AEs running large, long deals usually earn more than SMB AEs closing many small ones. The market you sell into, the company's size and funding, and your record against quota also move the offer.",
      },
      {
        heading: "OTE, commission and quota",
        text: "AE offers are quoted as OTE, on-target earnings: fixed pay plus commission at 100% of quota. AEs usually carry a bigger variable share than SDRs, paid on closed revenue. The quota decides whether that variable is real: an OTE is only worth what the team actually hits.",
      },
      {
        heading: "What to ask before you accept",
        text: "Ask for the fixed and variable split, the quota and how it was set, what share of AEs hit quota last year, whether commission is capped, whether there are accelerators above quota, any clawbacks, and how long the ramp is before full quota applies.",
      },
    ],
    faq: [
      ["What is the average Account Executive salary in India?", "Most AE roles at SaaS companies pay around ₹17–30 lakh a year in total pay, fixed plus variable. Enterprise roles at large global companies often pay more, and SMB or India-only roles often less."],
      // 1 Dec: "software sales account executive salary" shown at spot ~12, no page answered it by name.
      ["What is a software sales Account Executive salary in India?", "Software sales is the same job as SaaS sales: AEs selling software to businesses in India typically earn ₹17–30 lakh a year in total pay, fixed plus commission. Enterprise roles at large global software companies often pay more."],
      ["What is the enterprise Account Executive salary in India?", "Enterprise AE roles at large global software companies often pay above the ₹17–30 lakh range, with a bigger share as commission on large, long deals. SMB and India-only AE roles often pay less."],
      // 14 Dec: "account executive salary per month" shown at spot ~4.
      ["What is the Account Executive salary per month in India?", "About ₹1.4–2.5 lakh a month in total pay (₹17–30 lakh a year divided by 12), at SaaS companies. Commission is often paid monthly or quarterly, so the fixed part is what lands every month."],
      ["What is OTE for an Account Executive?", "On-target earnings: fixed pay plus the commission you earn at 100% of quota. Ask for the split, because two offers with the same OTE can carry very different risk."],
      ["How is AE commission paid?", "As a share of the revenue you close, usually paid monthly or quarterly once the deal is signed or paid. Many plans pay more per rupee above quota (accelerators); some cap it."],
      ["What share of AEs hit quota?", "It varies widely by company, which is why you should ask. If few AEs on the team hit quota last year, the variable part of the OTE is unlikely, and the fixed part is what you should compare."],
      ["How much does pay go up from SDR to AE?", "A clear step up: SDRs at SaaS companies in India typically earn ₹10–22 lakh a year in total pay, AEs ₹17–30 lakh, with more of it tied to closed revenue."],
      ["Do remote AE roles for global companies pay more?", "Often, when they sell into the US, UK, Europe or the Middle East. Check the currency, whether you are an employee or a contractor, and who pays for benefits."],
    ],
    jobs: { titles: ["Account Executive", "Enterprise Account Executive", "Mid Market Account Executive"], exclude: /\bkey account\b|executive\s*-\s*account management|\btalent account\b/i, regions: ["blr", "india", "remote"], india: true },
  },
  {
    slug: "inside-sales-jobs-india",
    title: "Inside sales jobs in India and remote",
    description: "Inside sales jobs in India and remote: inside sales representative and executive roles at software and B2B companies, updated every morning.",
    intro:
      "Inside sales means selling by phone, email and video instead of meeting buyers in person. In B2B and software companies, inside sales roles range from SDRs who book meetings to inside sales executives who close smaller deals themselves. Most openings are in Bengaluru, Pune, Gurugram, Mumbai and Hyderabad, plus remote roles.",
    looksFor: [
      "Activity and results with numbers: calls, meetings, deals closed and percentage of target.",
      "Clear speaking and writing, because every conversation is remote.",
      "A CRM you have worked in, such as Salesforce, HubSpot or Zoho.",
      "The market and buyer you sold to, and the deal size.",
    ],
    faq: [
      ["What is inside sales?", "Selling remotely, by phone, email and video calls, rather than visiting customers. Most B2B software sales in India is inside sales."],
      ["What is the difference between inside sales and field sales?", "Inside sales works remotely and handles more, usually smaller, deals. Field sales meets customers in person, often for larger accounts or in industries like manufacturing and pharma."],
      ["Is inside sales the same as an SDR job?", "Not always. SDRs book meetings for Account Executives. Some inside sales roles also close deals themselves, especially for smaller customers. Read the job description to see which it is."],
      ["Do inside sales jobs need experience?", "Many entry roles hire freshers who speak and write well and have hit any kind of target. Experienced roles ask for a record against quota."],
      ["Are there work-from-home inside sales jobs?", "Yes. Inside sales suits remote work, and many companies hire remote inside sales staff in India, often for US, UK or APAC markets on shifted hours."],
    ],
    jobs: { titles: ["Inside Sales Representative", "Inside Sales Executive", "Inside Sales Manager", "Inside Sales"], regions: ["india", "blr", "remote"], india: true },
  },
  {
    slug: "saas-sales-jobs-india",
    title: "SaaS, tech and B2B sales jobs in India",
    // Shown ~90 times in two weeks at about spot 27 (Search Console, 14–27 Nov 2026): more depth and links to the city and pay pages.
    quick: [
      ["Entry role", "SDR or BDR: finds buyers and books meetings"],
      ["Closing role", "Account Executive: runs deals to a signed contract"],
      ["Pay", "SDRs about ₹10–22 lakh a year, Account Executives about ₹17–30 lakh, fixed plus variable"],
      ["Most openings", "Bengaluru, then Gurugram, Mumbai, Pune and Hyderabad, plus remote"],
    ],
    description: "SaaS, tech and B2B sales jobs in India and remote: SDR, Account Executive, pre-sales and account management roles at software companies, updated daily.",
    intro:
      "SaaS sales means selling software that customers pay for by subscription, usually to other businesses (B2B). The main roles are SDR or BDR (booking meetings), Account Executive (closing deals), Solutions Engineer (the technical side) and Account Manager (growing existing customers). Bengaluru has the most openings in India, followed by Gurugram, Mumbai, Pune and Hyderabad.",
    sections: [
      {
        heading: "The main SaaS sales roles",
        table: {
          head: ["Role", "What they do", "Measured on"],
          rows: [
            ["SDR / BDR", "Finds and qualifies new buyers, books meetings", "Meetings and pipeline created"],
            ["Account Executive", "Runs deals from first meeting to signed contract", "Revenue closed against quota"],
            ["Solutions Engineer", "Demos, technical questions, proofs of concept", "Deals won with the AE"],
            ["Account Manager", "Renewals, upsell and expansion with existing customers", "Retention and expansion revenue"],
          ],
        },
      },
      {
        heading: "How SaaS sales differs from other sales",
        text: "Deals are recurring, so companies care about how long customers stay, not just the first sale. Sales is mostly inside sales, done over video calls. Teams are split by stage (SDR, AE, account management), and pay is usually fixed plus variable against a target.",
      },
      {
        heading: "How to get a SaaS sales job",
        text: "Most people start as an SDR or BDR, then move to Account Executive after hitting target for a year or two. Hiring managers look for numbers on your CV: targets you hit, meetings or deals you created, and the market you sold into. Apply soon after a role is posted, and apply to both SDR and BDR titles, since many companies use them for the same job.",
        links: [
          { href: "/sales-jobs/sdr-vs-bdr", label: "SDR vs BDR: what is the difference?" },
          { href: "/sales-jobs/sales-resume", label: "How to write a sales CV" },
          { href: "/sales-jobs/sdr-interview-questions", label: "SDR interview questions" },
          { href: "/cv-review", label: "Free CV review for sales jobs" },
        ],
      },
      {
        heading: "What SaaS sales jobs pay",
        text: "Offers are quoted as OTE, on-target earnings: fixed pay plus the variable you earn at 100% of target. SDRs are paid variable on meetings or pipeline; Account Executives on closed revenue. Roles selling into the US, UK or Europe usually pay more than India-only roles.",
        links: [
          { href: "/sales-jobs/sdr-salary-india", label: "SDR salary in India" },
          { href: "/sales-jobs/account-executive-salary-india", label: "Account Executive salary in India" },
          { href: "/tools/ote-calculator", label: "OTE calculator" },
        ],
      },
      {
        heading: "SaaS sales jobs by city",
        text: "Open sales roles at software companies, grouped by where they are based. Each page is updated from company careers pages.",
        links: [
          { href: "/sales-jobs/in/bengaluru", label: "Sales jobs in Bengaluru" },
          { href: "/sales-jobs/in/delhi-ncr", label: "Sales jobs in Delhi NCR and Gurugram" },
          { href: "/sales-jobs/in/mumbai", label: "Sales jobs in Mumbai" },
          { href: "/sales-jobs/in/pune", label: "Sales jobs in Pune" },
          { href: "/sales-jobs/in/hyderabad", label: "Sales jobs in Hyderabad" },
          { href: "/sales-jobs/in/chennai", label: "Sales jobs in Chennai" },
          { href: "/sales-jobs/in/remote", label: "Remote sales jobs in India" },
        ],
      },
    ],
    faq: [
      ["How do I get into SaaS sales with no experience?", "Most people start as an SDR or BDR. Show targets you hit, customer-facing work, clear writing and outreach you have done, and learn the basics of how software is bought."],
      ["Is tech sales the same as SaaS sales?", "Mostly. Tech sales covers all technology sold to businesses, including hardware and services; SaaS sales is the software-subscription part, and the biggest share of tech sales jobs in India."],
      ["What does B2B sales mean?", "Business to business: selling to companies rather than to individual consumers. Deals involve several people and take longer, and SaaS is one of the largest B2B sales markets."],
      ["What do SaaS sales jobs pay in India?", "From what I have seen, SDRs at SaaS companies typically earn ₹10–22 lakh a year in total pay and Account Executives ₹17–30 lakh, fixed plus variable. Freshers and India-only roles often start lower."],
      ["Which cities have the most SaaS sales jobs in India?", "Bengaluru, then Gurugram, Mumbai, Pune, Hyderabad and Chennai. Many companies also hire remote sales staff in India to sell into the US, UK, Europe or APAC."],
    ],
    jobsHeading: "SaaS sales roles open right now",
    jobs: { titles: ["Account Executive", "Sales Development Representative", "Solutions Engineer", "Account Manager"], exclude: /\bkey account\b|executive\s*-\s*account management|\btalent account\b/i, regions: ["india", "blr", "remote"], india: true },
  },
  {
    slug: "best-job-sites-for-sales-jobs-india",
    // The question people ask ChatGPT and Google ("best job sites for sales professionals in India"); answers named
    // only the big boards (28 Nov 2026). An honest comparison, JobPipe included, and where each one is strongest.
    title: "Best job sites for sales jobs in India (2026)",
    seoTitle: "Best Job Sites for Sales Jobs in India (2026): SDR, AE & More",
    description: "The best places to find sales jobs in India in 2026: LinkedIn, Naukri, Indeed, foundit, company careers pages, referrals and JobPipe, and what each is best for.",
    intro:
      "For B2B and SaaS sales jobs in India (SDR, BDR, Account Executive and sales leader roles), use LinkedIn for reach, company careers pages for the newest roles, and referrals for the best odds of an interview. Naukri, Indeed and foundit list far more sales jobs, but many of them are field, retail or insurance sales rather than B2B software sales.",
    quick: [
      ["Most SaaS sales roles", "LinkedIn Jobs and company careers pages"],
      ["Most sales jobs overall", "Naukri, then Indeed and foundit, with many field and retail roles"],
      ["Newest roles first", "Company careers pages: roles often appear there before job boards"],
      ["Best odds of an interview", "A referral from someone at the company"],
      ["Only B2B sales roles, scored against your CV", "JobPipe"],
    ],
    sections: [
      {
        heading: "The main job sites compared",
        table: {
          head: ["Where", "Best for", "Watch out for"],
          rows: [
            ["LinkedIn Jobs", "SaaS and tech sales roles, and recruiters who search profiles", "Hundreds of applicants on popular roles; apply early"],
            ["Naukri", "Indian companies and the widest range of sales jobs", "Many field, retail, insurance and BFSI sales roles mixed in"],
            ["Indeed", "Volume: it collects jobs from many sites", "Mixed quality and repeated listings"],
            ["foundit (formerly Monster)", "Indian and multinational companies", "Fewer startup and SaaS roles"],
            ["Company careers pages", "The newest roles, straight from the employer", "No single place to check them; you have to visit each one"],
            ["Referrals and sales communities", "Getting your CV read by a person", "Takes relationships built before you need them"],
            ["JobPipe", "Only B2B and SaaS sales roles from careers pages, each scored against your CV", "Covers sales roles only, in India, remote and selected regions"],
          ],
        },
      },
      {
        heading: "How to use them together",
        text: "Keep your LinkedIn profile current so recruiters find you, and turn on job alerts for exact titles (SDR, BDR, Account Executive) and your city. Check the careers pages of 20 to 30 companies you want to work for every few days, since many roles appear there first. Ask for a referral for any role you really want, and apply within a few days of a role being posted. Track every application and follow up after a week.",
        links: [
          { href: "/sales-jobs/sdr-bdr-jobs-india", label: "SDR and BDR jobs in India" },
          { href: "/sales-jobs/saas-sales-jobs-india", label: "SaaS sales jobs in India" },
          { href: "/sales-jobs/in/bengaluru", label: "Sales jobs in Bengaluru" },
          { href: "/sales-jobs/in/remote", label: "Remote sales jobs for India" },
        ],
      },
      {
        heading: "Where JobPipe fits",
        text: "JobPipe reads company careers pages every morning and lists only sales roles: SDR, BDR, Account Executive, account management, pre-sales and sales leadership. It scores each role against your CV and says why it fits or doesn't, tailors your CV for the roles worth applying to, and tracks your applications. There is a free plan. Use it alongside LinkedIn and referrals, not instead of them.",
        links: [
          { href: "/", label: "How JobPipe works" },
          { href: "/compare", label: "JobPipe compared with other tools" },
          { href: "/pricing", label: "Pricing" },
        ],
      },
    ],
    faq: [
      ["Which is the best job site for sales jobs in India?", "For B2B and SaaS sales, LinkedIn Jobs plus company careers pages. For the widest range of sales jobs, including field and retail sales, Naukri. Most people find the best results using two or three together, plus referrals."],
      ["What are the top job sites for sales executive jobs in India?", "LinkedIn Jobs, Naukri, Indeed and foundit carry the most sales executive roles. For B2B and SaaS sales executive roles, LinkedIn and company careers pages are strongest; for field, retail and insurance sales, Naukri has the most."],
      ["Is Naukri or LinkedIn better for sales jobs?", "LinkedIn has more SaaS and tech sales roles and more recruiters searching profiles. Naukri has more sales jobs overall, especially at Indian companies and in field, insurance and retail sales."],
      ["Where do SaaS companies post sales jobs first?", "Usually on their own careers page. Many roles then appear on LinkedIn and other job boards, often days later, so checking careers pages helps you apply early."],
      ["How do I find remote sales jobs in India?", "Filter for remote on LinkedIn, check careers pages of global SaaS companies that hire in India, and look for roles selling into the US, UK, Europe or APAC, which are often remote or on shifted hours."],
      ["Do referrals matter for sales jobs?", "Yes. A referral usually gets your CV read by a person, which matters most for popular roles at well-known SaaS companies."],
      ["Which job sites do companies in India use to hire sales executives?", "Most companies post sales executive roles on LinkedIn Jobs and Naukri, often alongside Indeed and foundit, and on their own careers page. SaaS and tech companies lean on LinkedIn, careers pages and employee referrals; field and retail sales hiring leans on Naukri. As a candidate, that means checking LinkedIn, Naukri and the careers pages of companies you want covers most of the market."],
      ["Is there a job site only for sales people?", "JobPipe lists only sales roles, from company careers pages, and scores each one against your CV. It covers India, remote roles and selected regions."],
    ],
    jobsHeading: "Sales roles open on company careers pages now",
    jobs: { titles: ["Account Executive", "Sales Development Representative", "Business Development Representative", "Sales Manager"], exclude: /\bkey account\b|executive\s*-\s*account management|\btalent account\b/i, regions: ["india", "blr", "remote"], india: true },
  },
  {
    slug: "ai-job-search-tools",
    // "Best AI job tools" lists are what competitors rank with (17 Dec 2026). Ours: honest, by what each kind of tool is
    // for, JobPipe included with its limits, and no prices (they change too often to keep right).
    title: "AI job search tools for sales and GTM people (2026): an honest guide",
    seoTitle: "Best AI Job Search Tools for Sales & GTM Jobs (2026)",
    description: "An honest guide to AI job search tools for SDRs, AEs and GTM people: job matching, CV checkers, auto-apply, trackers and AI chat, and when each one helps.",
    intro:
      "AI job search tools do one of five jobs: find and match jobs, check or rewrite your CV, fill in applications for you, track your applications, or help you prepare. For sales and GTM roles the two that matter most are picking the right jobs and making each application strong, because hiring managers read for quota, pipeline and deal results, not volume. No tool replaces a referral or your own follow-up.",
    quick: [
      ["Finding and matching jobs", "Jobright (US focus), JobPipe (sales and GTM only), LinkedIn job alerts"],
      ["Checking your CV against one job", "Jobscan, or a free CV review"],
      ["Filling in application forms", "Simplify"],
      ["Tracking applications", "Teal, Huntr, or the tracker inside JobPipe"],
      ["Writing and practice", "ChatGPT, Claude or Gemini, with care: check every fact"],
    ],
    sections: [
      {
        heading: "The kinds of AI job tools, compared",
        table: {
          head: ["Kind of tool", "Examples", "Helps with", "Watch out for"],
          rows: [
            ["Job matching", "Jobright, JobPipe, LinkedIn alerts", "Finding roles that fit your CV without scrolling every board", "Check which countries and roles a tool really covers"],
            ["CV checkers", "Jobscan, JobPipe free CV review", "Seeing gaps between your CV and a role", "Keyword scores alone miss what sales leaders read for: numbers and results"],
            ["CV tailoring", "Teal, Huntr, JobPipe", "A version of your CV in the job's own words", "Any tool that adds skills or numbers you don't have. Read every line"],
            ["Auto-fill and auto-apply", "Simplify", "Long application forms", "Sending many weak applications; sales hiring managers notice copy-paste"],
            ["Trackers", "Teal, Huntr, JobPipe", "Remembering where you applied and when to follow up", "A tracker only helps if you open it every day"],
            ["General AI chat", "ChatGPT, Claude, Gemini", "Drafting notes, practising answers, researching a company", "Made-up facts and generic wording; give it your real numbers"],
            ["Job boards with paid extras", "LinkedIn Premium, Naukri", "Reach, recruiter visibility, messaging people outside your network", "Paying for extras you won't use every week"],
          ],
        },
      },
      {
        heading: "What matters for sales and GTM roles",
        text: "Sales hiring managers look for proof: quota attainment, pipeline built, deal size, segment, and what your team achieved. A tool that gets you more applications out the door but strips those numbers out makes your odds worse. Pick tools that help you choose fewer, better-fitting roles, keep your real numbers in the CV, and remind you to ask for referrals and follow up. Avoid any tool that invents experience: if an interviewer asks about it, it costs you the job.",
        links: [
          { href: "/sales-jobs/sales-resume", label: "How to write a sales resume" },
          { href: "/sales-jobs/sdr-interview-questions", label: "SDR interview questions" },
          { href: "/sales-jobs/sales-interview-questions", label: "Sales interview questions" },
        ],
      },
      {
        heading: "Where JobPipe fits, and where it doesn't",
        text: "JobPipe is built only for sales and GTM roles in India, the US, APAC and EMEA. Every morning it reads job boards and company careers pages, scores each job against your CV with a reason, tailors your CV and cover letter using only facts from your own CV, helps you find who you know at the company, and runs mock interviews for the job. It does not apply for you, and it is not useful if you are looking outside sales and GTM. There is a free plan and a free trial.",
        links: [
          { href: "/compare", label: "JobPipe compared with each tool" },
          { href: "/cv-review", label: "Free CV review" },
          { href: "/", label: "How JobPipe works" },
        ],
      },
    ],
    faq: [
      ["What is the best AI job search tool for sales jobs?", "It depends on what slows you down. If finding the right roles is the problem, use a matching tool built for your field; JobPipe covers only sales and GTM roles. If forms are the problem, use an auto-fill tool like Simplify. If your CV is the problem, start with a CV review. Most people use two or three tools plus LinkedIn and referrals."],
      ["Are auto-apply tools a good idea for sales roles?", "Usually not on their own. Sales hiring managers judge how you sell yourself, so many generic applications tend to get fewer replies than a few tailored ones. Auto-fill that saves typing is fine; sending hundreds of untailored applications is not."],
      ["Can I use ChatGPT or Claude for my job search?", "Yes, for drafting notes, practising interview answers and researching companies. Give it your real numbers and check every line it writes, because general AI chat can make up facts and tends to sound generic."],
      ["Do AI CV checkers help you get past ATS?", "They help you spot missing keywords for one job. For sales roles, numbers and results matter as much as keywords, so use a checker to find gaps, then fill them with your own facts."],
      ["Is there a free AI job search tool for sales people?", "JobPipe has a free plan and a free CV review for sales and GTM roles. LinkedIn job alerts are free too. Many paid tools have free tiers with limits."],
      ["Will an AI tool make things up on my CV?", "Some can. Read every line before you send it, and remove anything you could not explain in an interview. JobPipe tailors CVs using only facts from the CV you uploaded and checks each line against it."],
    ],
    jobsHeading: "Sales and GTM roles open right now",
    jobs: { titles: ["Account Executive", "Sales Development Representative", "Business Development Representative", "GTM"], exclude: /\bkey account\b|\btalent account\b/i, regions: ["india", "blr", "remote"], india: true },
  },
  {
    slug: "business-development-jobs-india",
    title: "Business development jobs in Bengaluru and India",
    description: "Business development jobs in Bengaluru, India and remote: BDR, business development executive and manager roles at B2B and software companies.",
    intro:
      "Business development jobs find and open new business: new customers, new markets or new partners. In B2B and software companies, entry roles (Business Development Representative or Executive) book meetings for sales, and manager roles own new accounts, partnerships or a region.",
    looksFor: [
      "New business you created, with numbers: meetings, pipeline, deals or partners signed.",
      "The market, industry and buyer you worked with.",
      "Outreach that worked: channels, messages and conversion.",
      "For managers: territory or partner results, and any team you led.",
    ],
    faq: [
      ["What does a business development executive do?", "Finds potential customers, reaches out by phone, email and LinkedIn, qualifies their interest and books meetings or closes smaller deals, depending on the company."],
      ["Is business development the same as sales?", "Closely related. Business development usually means opening new opportunities (customers, markets, partners); sales usually means closing them. Many companies use the titles loosely, so read the job description."],
      ["What is the difference between a BDR and a business development manager?", "A BDR is an entry role that books meetings. A business development manager is more senior and usually owns new accounts, partnerships or a region, and may lead a team."],
      ["Do business development jobs need an MBA?", "Most B2B and software business development roles do not. Proof of results (meetings, pipeline, deals) matters more than the degree."],
    ],
    jobs: { titles: ["Business Development Representative", "Business Development Executive", "Business Development Manager", "Head of Business Development"], regions: ["india", "blr", "remote"], india: true },
  },
  {
    slug: "presales-jobs-india",
    title: "Pre-sales and solutions engineer jobs in India",
    description: "Pre-sales, solutions engineer and sales engineer jobs in India and remote at software companies: what the role is, what it needs, and open roles.",
    intro:
      "Pre-sales (Solutions Engineer, Sales Engineer, Presales Consultant) is the technical side of selling software: understanding the buyer's needs, giving demos, answering technical questions and running proofs of concept alongside the Account Executive.",
    looksFor: [
      "Deals you helped win, with size and what you did in them.",
      "Products you can demo and the technical depth behind them.",
      "Proofs of concept you ran and how they turned out.",
      "How you work with Account Executives and product teams.",
    ],
    faq: [
      ["What does a pre-sales consultant do?", "Works with the sales team to win deals: discovery on technical needs, tailored demos, answering security and integration questions, and running trials or proofs of concept."],
      ["What is the difference between a solutions engineer and a sales engineer?", "Usually the same job; companies pick one title. Both support sales on the technical side rather than carrying the quota alone."],
      ["Do I need to code for a pre-sales job?", "Not always, but you need to understand how the product works and explain it clearly. Some roles ask for scripting, APIs or cloud basics."],
      ["Can I move from pre-sales to sales?", "Yes. Many solutions engineers move into Account Executive or sales leadership roles, because they already know the buyer and the deal process."],
    ],
    jobs: { titles: ["Solutions Engineer", "Sales Engineer", "Presales Consultant", "Solutions Consultant"], exclude: /\btesting\b|\bnetwork\b|\bqa\b|\bsupport\b|\bimplementation\b/i, regions: ["india", "blr", "remote"], india: true },
  },
  {
    slug: "sales-resume",
    title: "Sales resume: how to write one that gets calls (SDR, BDR, AE)",
    seoTitle: "Sales Resume: How to Write One That Gets Calls (SDR, AE)",
    faqHeading: "Sales resume questions",
    jobsHeading: "Sales roles to try it on",
    description: "How to write a sales resume for SDR, BDR and Account Executive jobs in India: format, the numbers to show, bullet examples, and common mistakes.",
    intro:
      "A sales resume has one job: prove you can hit a number. Hiring managers skim for targets, attainment, pipeline and deal size, so put those first, in numbers, near the top. Here is what to include for SDR, BDR and Account Executive roles, and what to leave out.",
    sections: [
      {
        heading: "What to show for each role",
        table: {
          head: ["Role", "Lead with", "Also show"],
          rows: [
            ["SDR / BDR", "Meetings booked and pipeline created against target", "Channels, reply rates, market sold into, tools"],
            ["Account Executive", "Quota and attainment by year", "Deal size, cycle length, segment, new vs expansion"],
            ["Fresher", "Any target you hit, customer-facing work", "Outreach you have done, clear writing, why sales"],
          ],
        },
      },
      {
        heading: "Format that works",
        text: "One page, two if you have over eight years. Name, phone, email and LinkedIn at the top. A two-line summary of the role you want and your best number. Then experience, newest first, three to five bullets per job, each starting with a result. Skills and tools at the end. Save as PDF unless the form asks for Word.",
      },
      {
        heading: "Bullets: before and after",
        text: "Before: 'Responsible for outbound prospecting and lead generation.' After: 'Booked 40 qualified meetings a quarter from outbound email and calls to US mid-market companies, 115% of target.' (Use your own real numbers; these are only examples.) Before: 'Handled enterprise accounts.' After: 'Closed ₹1.2 crore in new business in FY25, 108% of quota, average deal ₹15 lakh over a four-month cycle.'",
      },
      {
        heading: "Common mistakes",
        text: "Duties instead of results. Rounding numbers up (interviewers check). A long objective paragraph. Listing every tool you have touched. One generic resume for every job: move the proof each job asks for to the top.",
      },
    ],
    faq: [
      ["What should a sales resume include?", "Contact details, a short summary, experience with results in numbers (target, attainment, pipeline, deal size), and the tools you use. Put the numbers first in each bullet."],
      ["How do I write an SDR resume with no experience?", "Lead with anything that shows you can hit a target or talk to strangers: college or part-time targets, customer-facing jobs, cold outreach you have done. Add a short line on why sales."],
      ["Should a sales resume have an objective?", "A two-line summary works better: the role you want and your strongest result. Skip long objective paragraphs."],
      ["How long should a sales resume be?", "One page for most people; two if you have more than about eight years of experience. Hiring managers skim, so the top half matters most."],
      ["Should I tailor my resume for each sales job?", "Yes. Keep the facts the same, but move the experience each job asks for to the top. JobPipe does this for each role without inventing anything."],
    ],
    jobs: { titles: ["SDR", "Account Executive", "Sales Development Representative", "BDR"], exclude: /\bkey account\b|executive\s*-\s*account management|\btalent account\b/i, regions: ["india", "blr", "remote"], india: true },
  },
  {
    slug: "sdr-bdr-jobs-india",
    title: "SDR and BDR jobs in India and remote",
    description: "Sales Development Representative (SDR) and Business Development Representative (BDR) jobs in India and remote, updated every morning from company careers pages.",
    intro:
      "A Sales Development Representative (SDR) or Business Development Representative (BDR) finds and qualifies new buyers and books meetings for Account Executives. It is the most common way into B2B sales. Most openings are at SaaS companies in Bengaluru, Gurugram, Mumbai and Pune, plus remote roles selling into the US, EMEA and APAC.",
    looksFor: [
      "Meetings booked and pipeline created, with numbers and percentage of target.",
      "Outbound activity that worked: channels, sequences and reply rates.",
      "Tools: Salesforce or HubSpot, Outreach or Salesloft, LinkedIn Sales Navigator.",
      "Which market you sold into (US, EMEA, APAC) and to whom (SMB, mid-market, enterprise).",
    ],
    faq: [
      ["What is the difference between an SDR and a BDR?", "An SDR usually follows up on inbound leads and a BDR usually prospects outbound, but many companies use the two titles for the same job. Read the job description, not the title, to see which one it is."],
      ["What does an SDR do?", "An SDR researches target companies, reaches buyers by email, phone and LinkedIn, qualifies interest and books meetings for Account Executives. Day to day that means prospecting lists, outreach sequences, follow-ups and logging everything in the CRM, measured on meetings booked and pipeline created."],
      ["Are there remote SDR and BDR jobs in India?", "Yes. Many companies hire SDRs and BDRs remotely from India, usually to sell into the US, EMEA or APAC. The list on this page includes remote roles open to people in India, not just office roles."],
      ["Do SDR jobs in India sell to the US?", "Many do. A large share of SDR and BDR roles in Bengaluru and remote India sell into North America or EMEA, often on shifted hours. The job description usually says which region and time zone."],
      ["How does JobPipe help with SDR jobs?", "JobPipe searches job boards and company careers pages every morning, scores each SDR or BDR opening against your CV with a reason, tailors your CV without inventing anything, and helps you find who you know at the company."],
      ["How do I get an SDR job with no sales experience?", "Show proof you can do the work: customer-facing jobs, targets you hit, cold outreach you have done and clear writing. Many companies hire freshers and career switchers as SDRs, and a short note on why sales, plus a sample outreach email, helps you stand out."],
      ["How long does it take an SDR to become an Account Executive?", "Often 12 to 24 months, depending on the company and whether you hit target consistently. Ask in the interview how many SDRs moved to AE in the last year; it tells you how real the path is."],
      ["What happens in an SDR interview?", "Usually a recruiter call, a hiring manager round and a mock cold call or written outreach exercise. Prepare a 30-second pitch, your numbers against target and questions about the market you would sell into."],
      ["How do I find out what an SDR role pays?", "Ask the recruiter for the range early, including the split between fixed pay and variable (incentive) pay and how often variable is paid. Compare on-target earnings (fixed plus variable at 100% of target), not just the fixed part."],
    ],
    jobs: { titles: ["SDR", "BDR", "Sales Development Representative", "Business Development Representative"], regions: ["india", "blr", "remote"], india: true },
  },
  {
    slug: "sdr-manager-jobs",
    title: "SDR manager and sales development leadership jobs",
    description: "SDR and BDR manager, head of sales development and team lead jobs in India, APAC and EMEA, scored against your CV with warm intros from JobPipe.",
    intro:
      "Sales development leadership roles (SDR team lead, SDR or BDR manager, head of sales development) are hired on team results, not personal quota. Many are in Bengaluru or remote, often building or running a team that sells into the US or EMEA.",
    looksFor: [
      "Team size, the team's attainment and how it changed under you.",
      "Pipeline your team created and how it converted to opportunities and revenue.",
      "Hiring, ramp time, coaching and promotions out of your team.",
      "Process you built: playbooks, territories, lead routing and handoff to AEs.",
    ],
    faq: [
      ["What do companies look for in an SDR manager?", "Proof that your team hit target, not just you: team size, attainment, pipeline created, ramp time and people promoted. A playbook or process you built and the tools you ran it on also count."],
      ["Are there remote SDR manager jobs in India?", "Yes. Many companies run sales development from India for the US or EMEA, and some hire the manager remotely. JobPipe shows remote roles open to India or APAC alongside Bengaluru ones."],
      ["Can JobPipe search several leadership titles at once?", "Yes. Each role you pick, such as SDR manager or head of sales development, gets its own search, CV and pipeline, and every job is scored against every role."],
      ["How do I move from SDR team lead to SDR manager?", "Show team results, not just your own: reps you coached, onboarding you ran and a process you built, with numbers. Leading a pod or standing in for a manager counts; say how many people and what changed."],
      ["What do SDR manager interviews ask?", "Expect questions on how you hire, ramp and coach reps, what you do when a rep misses target, how you work with AEs and marketing, and your team's numbers. Many companies also ask for a 30-60-90 day plan."],
      ["What should a 30-60-90 day plan for an SDR manager include?", "First month: learn the team, the market and the data. Second: fix the biggest gap you found. Third: set the targets and process for the next quarter. Keep it to one page and tie each step to a number."],
      ["Should an SDR manager's CV show individual quota?", "Briefly, if it shows how you earned the role. Lead with team attainment, pipeline created, ramp time and people promoted, because that is what the hiring manager is buying."],
    ],
    jobs: { titles: ["SDR Manager", "Sales Development Manager", "Head of Sales Development"], exclude: /\bbusiness development\b|\bcustomer development\b/i, regions: ["india", "apac", "europe", "mideast", "remote"], india: false },
  },
  {
    slug: "account-executive-jobs-bengaluru",
    title: "Account Executive jobs in Bengaluru, India and remote",
    description: "Account Executive (AE) jobs in Bengaluru, India and remote: SMB, mid-market and enterprise SaaS sales, updated every morning from company careers pages.",
    intro:
      "Account Executives (AEs) own deals from first meeting to signed contract. Bengaluru has the biggest share of SaaS AE roles in India, from SMB and mid-market to enterprise, with more remote roles covering APAC and the Middle East.",
    looksFor: [
      "Quota and attainment over several quarters or years, as numbers.",
      "Deal size, sales cycle length and the segment you sold to.",
      "New logos versus expansion, and the industries you sold into.",
      "Forecast accuracy and the CRM you ran your pipeline in.",
    ],
    faq: [
      ["What does an Account Executive do?", "An Account Executive (AE) runs deals from first meeting to signed contract: discovery calls, demos, proposals, negotiation and closing. AEs carry a revenue quota and are measured on what they close, often with SDRs booking some of their meetings."],
      ["Are there remote Account Executive jobs in India?", "Yes. Some SaaS companies hire AEs remotely from India, usually to cover India, APAC or the Middle East. The list on this page includes remote roles open to people in India alongside Bengaluru ones."],
      ["What is a full-cycle Account Executive?", "A full-cycle AE finds their own pipeline as well as closing it, instead of relying only on meetings booked by SDRs. Many startup AE roles in India are full cycle."],
      ["How do I show I'm ready for an enterprise AE role?", "Show deal sizes, cycle length, multi-threading and quota attainment in numbers. JobPipe's tailored CV puts the proof a job asks for first, using only facts from your own CV."],
      ["Does JobPipe apply to AE jobs for me?", "No. JobPipe finds and scores jobs, tailors your CV and drafts referral notes, but you apply yourself. Recruiters are wary of bot applications, so this keeps your applications credible."],
      ["How do I move from SDR to Account Executive?", "Hit target consistently, sit in on AE discovery calls and demos, and run a few deals end to end if your company allows it. On your CV, show meetings that turned into pipeline and any deals you closed."],
      ["What is the difference between SMB, mid-market and enterprise AE roles?", "Mostly deal size, cycle length and the number of buyers. SMB AEs run many small, fast deals; enterprise AEs run a few large deals over months with many stakeholders; mid-market sits between."],
      ["What happens in an Account Executive interview?", "Usually a recruiter call, a hiring manager round and a mock discovery call or deal presentation, sometimes with a panel. Bring your attainment by year, one deal from first call to close, and how you build your own pipeline."],
      ["What is OTE in an Account Executive offer?", "On-target earnings: fixed pay plus the variable pay you earn at 100% of quota. Ask for the split, the quota, how many reps hit it last year and whether commission is capped."],
    ],
    jobs: { titles: ["Account Executive", "Enterprise Account Executive", "Mid Market Account Executive"], exclude: /\bkey account\b|executive\s*-\s*account management|\btalent account\b/i, regions: ["blr", "india", "remote"], india: true },
  },
  {
    slug: "sales-leadership-jobs-india",
    title: "Sales manager and sales leadership jobs in India",
    description: "Sales manager, regional sales manager and head of sales jobs in India and remote APAC, scored against your CV, with warm referral notes from JobPipe.",
    intro:
      "Sales leadership roles, from sales manager and regional sales manager to head of sales, are hired on team numbers and how you built the team. Many are filled through referrals, so who you know at the company matters as much as the CV.",
    looksFor: [
      "Team quota and attainment, team size and the region you ran.",
      "Revenue growth you drove and the plays behind it.",
      "Hiring, coaching and how you cut ramp time.",
      "Forecasting, pipeline reviews and cross-team work with marketing and customer success.",
    ],
    faq: [
      ["How are sales leadership jobs usually filled?", "Often through referrals and recruiters before or alongside a public posting. JobPipe helps you find who you know at each company on LinkedIn and drafts a referral note for the person you pick."],
      ["Should my CV be different for a sales manager role?", "Yes. Lead with team results: team size, attainment, growth and people you developed, instead of your own deals. JobPipe tailors the order and wording for each job without inventing facts."],
      ["Does JobPipe cover jobs outside Bengaluru?", "Yes. It shows jobs in your city, anywhere in India and remote roles open to India or APAC, and scores each one against the roles you want."],
      ["How do I move from team lead to sales manager?", "Show that the team did better because of you: attainment before and after, people you hired or coached, and a process you put in place. Taking on hiring, forecasting or a pod of reps before the title helps make the case."],
      ["What happens in a head of sales interview?", "Expect rounds with senior leaders and often the founder or CEO, questions on how you would build and run the team, and frequently a plan or presentation for your first quarter. Reference checks are common at this level."],
      ["How much do references matter for sales leadership roles?", "A lot. Companies often call former managers and people who reported to you. Line up two or three before you start interviewing and tell them what the role is about."],
      ["What should I ask before leading sales at an early-stage startup?", "Ask how much revenue and pipeline exist today, whether the founder still sells, how many deals were won without the founder, and the budget to hire. You may be the first sales hire, building from scratch."],
    ],
    jobs: { titles: ["Head of Sales", "Sales Director", "VP Sales", "Regional Sales Manager"], regions: ["india"], india: true },
  },
  {
    slug: "gtm-jobs-india",
    title: "GTM, RevOps and AI GTM jobs in India",
    description: "Go-to-market (GTM) strategy, GTM operations and AI GTM jobs in India and remote APAC. JobPipe scores each against your CV and finds who can refer you.",
    intro:
      "Go-to-market (GTM) roles sit between sales, marketing and strategy: planning segments and territories, building outbound and launch plays, and more and more, running AI tools across the sales process. Titles vary a lot, so one search rarely finds them all.",
    looksFor: [
      "GTM plays you designed and the pipeline or revenue they produced.",
      "Segmentation, territory or pricing work, with numbers.",
      "Tools and automation, including AI tools you rolled out to sales teams.",
      "Working across sales, marketing, product and RevOps.",
    ],
    faq: [
      ["What is a GTM role?", "A go-to-market (GTM) role plans how a company finds and wins customers: which segments to target, how to reach them and how sales and marketing work together. Titles include GTM strategy, GTM operations and founder's office GTM."],
      ["Why are GTM jobs hard to search for?", "The titles vary: GTM strategy, revenue strategy, growth, founder's office and AI GTM can all describe similar work. JobPipe reads the job description, not just the title, and scores it against your roles."],
      ["Can I search GTM and sales roles together?", "Yes. Pick several roles and each gets its own search, CV and pipeline, so a GTM strategy job and an SDR leadership job are each judged on their own terms."],
      ["How do I move from sales into a GTM strategy role?", "Show work beyond your own quota: playbooks you wrote, segment or territory analysis, tools you rolled out and launches you ran, with results. Founder's office and RevOps roles are common bridges."],
      ["What is a founder's office GTM role?", "A role that works closely with the founder on whatever growth needs next: new markets, sales plays, partnerships or hiring. It is broad and fast-moving, and most common at startups."],
      ["What skills do AI GTM roles ask for?", "Using AI tools for research, outreach and call review, building simple automations, and showing measured results such as time saved or a change in reply rates. Something you built or rolled out counts more than a list of tools."],
      ["What is the difference between GTM operations and RevOps?", "They overlap. RevOps usually owns the CRM, data, reporting and process across sales, marketing and customer success; GTM operations often adds planning and launch work. Read the job description, not the title."],
    ],
    jobs: { titles: ["GTM", "Go To Market", "Revenue Operations", "Sales Operations"], regions: ["india"], india: true, exclude: /\bbilling\b|,\s*AP\b|\bproduct management\b|\bpricing\b|\baccount executive\b/i },
  },
  {
    slug: "sales-jobs-usa",
    title: "SDR, Account Executive and sales leadership jobs in the US",
    description: "SDR, BDR, Account Executive and sales manager jobs in the US, scored against your CV with a reason. JobPipe tailors your CV and helps you find who can refer you.",
    intro:
      "The US has the largest market for B2B sales jobs, from SDR and BDR roles to Account Executives and sales leadership. Many are in-office or hybrid in hubs like New York, San Francisco, Austin and Boston; remote roles are often limited to US residents.",
    looksFor: [
      "Quota attainment as numbers, ideally over several quarters, and your rank on the team.",
      "Pipeline, deal size and sales cycle, and the segment you sold to.",
      "The CRM and sales tools you used, such as Salesforce, HubSpot, Outreach and Gong.",
      "Work authorisation and location, since many US roles require both.",
    ],
    faq: [
      ["Does JobPipe search US sales jobs?", "Yes. Set a US city and JobPipe searches job boards and company careers pages there every morning, then scores each job against the roles you want with a reason."],
      ["Are US remote sales jobs open to people outside the US?", "Usually not. Most US remote sales roles require US residence or work authorisation. JobPipe reads the location and job description and flags roles that rule you out."],
      ["How should a CV for a US sales job look?", "One page if you have under 10 years of experience, results first, and numbers in every bullet: quota, attainment, pipeline and deal size. JobPipe reorders your real facts for each job and never invents numbers."],
      ["Can I apply for US sales jobs from India?", "Only if the role sponsors a visa or says it hires outside the US; most need US work authorisation. Remote roles open to India or APAC are usually a more realistic route."],
      ["What is a typical US sales interview process?", "A recruiter screen, a hiring manager round, a mock call or deal presentation and often a panel or leadership round. Many companies also check references before an offer."],
      ["Should a US sales CV include a photo or date of birth?", "No. US employers expect no photo, age or marital status on a CV. Keep it to results, roles, dates and skills."],
      ["What does a US sales offer usually include?", "A base salary plus commission, together called on-target earnings (OTE), and often benefits such as health insurance and sometimes equity. Ask for the quota, how many reps hit it last year, any ramp period and whether commission is capped."],
    ],
    jobs: { titles: ["Account Executive", "Sales Development Representative", "Sales Manager", "Account Manager"], regions: ["us"], india: false },
  },
  {
    slug: "remote-sales-jobs-apac",
    title: "Remote sales jobs for India, APAC and EMEA",
    description: "Remote SDR, AE and sales leadership jobs open to India, APAC and EMEA. JobPipe filters out roles you can't take and scores the rest against your CV.",
    intro:
      "Many remote sales jobs are only remote within the US or Europe. JobPipe looks for roles that are actually open to people in India or APAC, and flags ones where the location rules you out.",
    looksFor: [
      "Experience selling into the region the role covers.",
      "Working across time zones and with remote teams.",
      "Results in numbers: pipeline, quota and attainment.",
      "Clear written communication, since most of the job happens in writing.",
    ],
    faq: [
      ["How do I find remote sales jobs open to India?", "Check the location line and the job description for the countries or time zones allowed. JobPipe does this for you and shows remote roles open to India or APAC next to the jobs in your city."],
      ["Are remote sales jobs paid in rupees?", "It depends on the company and whether they hire through an Indian entity, an employer-of-record service or as contractors. The job description or the recruiter will say."],
      ["Does JobPipe include EMEA remote jobs?", "Yes, when they are open to your location. Every job is scored against your roles, so ones that don't fit sink to the bottom."],
      ["What hours do remote APAC and EMEA sales jobs expect from India?", "Usually the customers' business hours. APAC roles often follow Singapore or Sydney time, which means mornings in India, and EMEA roles mean afternoons and evenings. Ask how many overlapping hours the team expects."],
      ["What is an employer of record?", "A company that legally employs you in your country for a foreign employer, handling your salary, tax and benefits. Many remote roles open to India hire this way."],
      ["How do I stand out for a remote sales job?", "Show you have already sold remotely: the regions you covered, deals run over video and email, and results in numbers. A short, well-written note matters, since most of the job happens in writing."],
      ["Do remote sales jobs involve travel?", "Some do, for customer visits, events or a yearly kickoff. The job description usually says; if not, ask the recruiter how often and where."],
    ],
    jobs: { titles: ["Account Executive", "Sales Development Representative", "Sales Manager", "Business Development"], regions: ["apac"], india: false },
  },
];

/** When the guide text last changed. Shown on each guide and given to search engines; move it on when you edit a guide. */
export const GUIDES_UPDATED = "2026-12-17";
