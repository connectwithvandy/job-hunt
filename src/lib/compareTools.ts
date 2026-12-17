// The tools JobPipe is compared with, on /compare and on one "JobPipe vs X" page each (17 Dec 2026).
// Other tools are described by what they're best known for, not by prices or features that change often.

export const COMPARE_UPDATED = "2026-12-17";

export type CompareTool = {
  slug: string;
  name: string;
  bestFor: string;
  vsJobPipe: string;
  /** When the other tool is the better pick. */
  useThem: string;
  /** When JobPipe is the better pick. */
  useJobPipe: string;
};

export const TOOLS: CompareTool[] = [
  {
    slug: "naukri",
    name: "Naukri",
    bestFor: "India's biggest job board. You search listings and apply, and recruiters can search your profile.",
    vsJobPipe: "JobPipe doesn't replace a job board. It reads boards and company careers pages for you, scores each job against your CV and drops the ones that don't fit.",
    useThem: "You want the widest set of listings to scroll through, or you want recruiters to find your profile.",
    useJobPipe: "You want only the sales and GTM roles that fit your CV, each with a reason, and help applying to them.",
  },
  {
    slug: "linkedin-premium",
    name: "LinkedIn Premium",
    bestFor: "Messaging people you aren't connected to, seeing who viewed your profile and how you compare with other applicants.",
    vsJobPipe: "JobPipe helps you find who you know at each company on LinkedIn and drafts the referral note. Many people use both.",
    useThem: "You need to message people outside your network, or you want profile and applicant insights.",
    useJobPipe: "You want the jobs found and scored for you, a tailored CV for each one, and a referral note to send to people you already know.",
  },
  {
    slug: "teal",
    name: "Teal",
    bestFor: "A CV builder and job tracker for any role, with a browser extension to save jobs as you browse.",
    vsJobPipe: "JobPipe finds the jobs itself every morning, and it is built only for sales and GTM roles in India, the US, APAC and EMEA.",
    useThem: "You are looking outside sales and GTM, or you prefer to find jobs yourself and save them as you browse.",
    useJobPipe: "You are going for sales or GTM roles and want new matching jobs waiting for you each morning.",
  },
  {
    slug: "jobscan",
    name: "Jobscan",
    bestFor: "Checking how well your CV's keywords match one job description, so it gets past applicant tracking systems.",
    vsJobPipe: "JobPipe scores fit the way a sales hiring manager would (quota, pipeline, segment, team results) and tailors the CV using only facts from your own.",
    useThem: "You already have the job you want and only need a keyword check of your CV against it.",
    useJobPipe: "You want to know which jobs are worth applying to before you tailor anything, judged on sales results and not only keywords.",
  },
  {
    slug: "huntr",
    name: "Huntr",
    bestFor: "A board to track your applications, with CV tailoring and contacts for any kind of job.",
    vsJobPipe: "JobPipe adds the daily search, the scoring and a Today list of replies, follow-ups and new companies to try.",
    useThem: "You want a general tracker for any kind of role and you find the jobs yourself.",
    useJobPipe: "You want the search done for you as well as the tracking, for sales and GTM roles.",
  },
  {
    slug: "jobright",
    name: "Jobright",
    bestFor: "AI job matching with a chat assistant, focused on jobs in the US.",
    vsJobPipe: "JobPipe covers India, the US, APAC and EMEA, including Indian cities and remote roles, and only sales and GTM roles.",
    useThem: "You are looking for jobs in the US across many kinds of role.",
    useJobPipe: "You are a sales or GTM person looking in India, APAC, EMEA or remote, as well as the US.",
  },
  {
    slug: "simplify",
    name: "Simplify",
    bestFor: "A browser extension that fills in job application forms for you, with a job list and tracker.",
    vsJobPipe: "JobPipe doesn't fill forms or apply for you. It decides which sales and GTM jobs are worth applying to, then tailors your CV and cover letter for each one.",
    useThem: "Filling in long application forms is what slows you down.",
    useJobPipe: "Picking the right jobs and making each application strong is what slows you down.",
  },
];

/** What JobPipe does, the same on every comparison page. */
export const ROWS: [string, string][] = [
  ["Finds new jobs for you every morning", "Yes, from job boards and company careers pages"],
  ["Scores each job against your CV, with a reason", "Yes, against each role you're going for"],
  ["Several target roles at once", "Yes, each with its own CV and pipeline"],
  ["Tailored CV and cover letter", "Yes, using only facts from your CV; numbers are fact-checked"],
  ["Interview practice", "Yes, mock interviews and a prep pack for the job"],
  ["Who you know at the company", "Yes, a one-click LinkedIn search, with a referral note"],
  ["Applies for you", "No. You apply yourself, so applications stay credible"],
  ["Built for", "Sales and GTM roles in India, the US, APAC and EMEA"],
];

export const compareHref = (slug: string) => `/compare/jobpipe-vs-${slug}`;
