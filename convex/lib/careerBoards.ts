import { companyKey } from "./company";

// Companies whose own careers boards we read every morning. Most fast-growing startups post
// only there (Ashby, Greenhouse or Lever), never on the job boards, so searches would miss them.
// Picked for B2B, SaaS and AI companies hiring in India or remote. The weekly finder
// (careersFinder.ts) adds more on its own. Each board was checked by hand:
// the slug is the name in the board's address, e.g. jobs.ashbyhq.com/elevenlabs. A Workday slug is
// host/tenant/site from the careers address, e.g. adobe.wd5.myworkdayjobs.com/external_experienced.
// A SmartRecruiters slug is the company name in jobs.smartrecruiters.com/canva.

export type CareerBoard = {
  name: string;
  website: string;
  ats: "ashby" | "greenhouse" | "lever" | "workday" | "keka" | "zoho" | "freshteam" | "smartrecruiters" | "rippling" | "google" | "workable" | "recruitee" | "teamtailor" | "bamboohr" | "eightfold" | "recruiterbox" | "michaelpage";
  slug: string;
  /** The company's own careers page, when its board's hosted page is switched off (Cursor's Ashby page is a 404). */
  careersUrl?: string;
};

export const CAREER_BOARDS: CareerBoard[] = [
  // Gulf tech companies (18 Nov): a member asked about Dubai, and the list held almost no UAE sales roles.
  { name: "Careem", website: "careem.com", ats: "greenhouse", slug: "careem" },
  { name: "Tamara", website: "tamara.co", ats: "greenhouse", slug: "tamara" },
  { name: "Property Finder", website: "propertyfinder.ae", ats: "teamtailor", slug: "propertyfinder.teamtailor.com" },
  { name: "Dubizzle", website: "dubizzle.com", ats: "teamtailor", slug: "dubizzle.teamtailor.com" },
  { name: "Bayut", website: "bayut.com", ats: "bamboohr", slug: "bayut" },
  { name: "Foodics", website: "foodics.com", ats: "workable", slug: "foodics" },
  { name: "Salla", website: "salla.com", ats: "workable", slug: "salla" },
  { name: "Qlub", website: "qlub.io", ats: "ashby", slug: "qlub" },
  { name: "Ziina", website: "ziina.com", ats: "ashby", slug: "ziina" },
  { name: "Lean Technologies", website: "leantech.me", ats: "ashby", slug: "leantech" },
  { name: "Unifonic", website: "unifonic.com", ats: "recruitee", slug: "unifonic" },
  // Voice and AI apps
  { name: "Wispr Flow", website: "wisprflow.ai", ats: "ashby", slug: "wispr-flow" },
  { name: "ElevenLabs", website: "elevenlabs.io", ats: "ashby", slug: "elevenlabs" },
  { name: "Emergent", website: "emergent.sh", ats: "greenhouse", slug: "emergentlabsinc" },
  { name: "Sarvam AI", website: "sarvam.ai", ats: "ashby", slug: "sarvam" },
  { name: "Smallest.ai", website: "smallest.ai", ats: "ashby", slug: "smallest" },
  { name: "Deepgram", website: "deepgram.com", ats: "ashby", slug: "deepgram" },
  { name: "Cartesia", website: "cartesia.ai", ats: "ashby", slug: "cartesia" },
  { name: "Speechify", website: "speechify.com", ats: "greenhouse", slug: "speechify" },
  { name: "Observe.AI", website: "observe.ai", ats: "greenhouse", slug: "observeai" },
  { name: "Lovable", website: "lovable.dev", ats: "ashby", slug: "lovable" },
  { name: "Cursor", website: "cursor.com", ats: "ashby", slug: "cursor", careersUrl: "https://cursor.com/careers" },
  { name: "Composio", website: "composio.dev", ats: "ashby", slug: "composio" },
  { name: "Writer", website: "writer.com", ats: "ashby", slug: "writer" },
  { name: "Harvey", website: "harvey.ai", ats: "ashby", slug: "harvey" },
  { name: "Glean", website: "glean.com", ats: "greenhouse", slug: "gleanwork" },
  // From a16z's top 100 consumer AI apps: the ones with India or worldwide-remote roles
  { name: "Quillbot", website: "quillbot.com", ats: "greenhouse", slug: "learneo" },
  { name: "Higgsfield", website: "higgsfield.ai", ats: "ashby", slug: "higgsfieldai" },
  { name: "Canva", website: "canva.com", ats: "smartrecruiters", slug: "canva" },
  // Google, behind several apps on the same list. Its site is searched for your titles in India only.
  { name: "Google", website: "google.com", ats: "google", slug: "google" },
  // AI labs and infrastructure
  { name: "OpenAI", website: "openai.com", ats: "ashby", slug: "openai" },
  { name: "Anthropic", website: "anthropic.com", ats: "greenhouse", slug: "anthropic" },
  { name: "Scale AI", website: "scale.com", ats: "greenhouse", slug: "scaleai" },
  { name: "Together AI", website: "together.ai", ats: "greenhouse", slug: "togetherai" },
  { name: "TrueFoundry", website: "truefoundry.com", ats: "greenhouse", slug: "truefoundry" },
  { name: "Databricks", website: "databricks.com", ats: "greenhouse", slug: "databricks" },
  { name: "Snowflake", website: "snowflake.com", ats: "ashby", slug: "snowflake" },
  { name: "Atlan", website: "atlan.com", ats: "ashby", slug: "atlan" },
  // Software and developer tools
  { name: "Notion", website: "notion.com", ats: "ashby", slug: "notion" },
  { name: "Figma", website: "figma.com", ats: "greenhouse", slug: "figma" },
  { name: "GitLab", website: "gitlab.com", ats: "greenhouse", slug: "gitlab" },
  { name: "MongoDB", website: "mongodb.com", ats: "greenhouse", slug: "mongodb" },
  { name: "Elastic", website: "elastic.co", ats: "greenhouse", slug: "elastic" },
  { name: "Datadog", website: "datadoghq.com", ats: "greenhouse", slug: "datadog" },
  { name: "Twilio", website: "twilio.com", ats: "greenhouse", slug: "twilio" },
  { name: "Okta", website: "okta.com", ats: "greenhouse", slug: "okta" },
  { name: "Zscaler", website: "zscaler.com", ats: "greenhouse", slug: "zscaler" },
  { name: "Rubrik", website: "rubrik.com", ats: "greenhouse", slug: "rubrik" },
  { name: "Rippling", website: "rippling.com", ats: "rippling", slug: "rippling" },
  { name: "Druva", website: "druva.com", ats: "greenhouse", slug: "druva" },
  { name: "Samsara", website: "samsara.com", ats: "greenhouse", slug: "samsara" },
  { name: "HighRadius", website: "highradius.com", ats: "greenhouse", slug: "highradius" },
  { name: "HackerRank", website: "hackerrank.com", ats: "greenhouse", slug: "hackerrank" },
  { name: "Mindtickle", website: "mindtickle.com", ats: "lever", slug: "mindtickle" },
  { name: "Grafana Labs", website: "grafana.com", ats: "greenhouse", slug: "grafanalabs" },
  { name: "Cloudflare", website: "cloudflare.com", ats: "greenhouse", slug: "cloudflare" },
  { name: "Salesloft", website: "salesloft.com", ats: "greenhouse", slug: "salesloft" },
  { name: "Outreach", website: "outreach.io", ats: "lever", slug: "outreach" },
  { name: "PostHog", website: "posthog.com", ats: "ashby", slug: "posthog" },
  { name: "Supabase", website: "supabase.com", ats: "ashby", slug: "supabase" },
  { name: "n8n", website: "n8n.io", ats: "ashby", slug: "n8n" },
  { name: "Zapier", website: "zapier.com", ats: "ashby", slug: "zapier" },
  // Fintech
  { name: "Stripe", website: "stripe.com", ats: "greenhouse", slug: "stripe" },
  { name: "HubSpot", website: "hubspot.com", ats: "greenhouse", slug: "hubspotjobs" },
  { name: "Zeta", website: "zeta.tech", ats: "lever", slug: "zeta" },
  // Indian companies on Keka (slug is the part before .keka.com)
  { name: "Keka", website: "keka.com", ats: "keka", slug: "hr" },
  { name: "GoKwik", website: "gokwik.co", ats: "keka", slug: "gokwik" },
  { name: "BiteSpeed", website: "bitespeed.co", ats: "keka", slug: "bitespeed" },
  { name: "Zluri", website: "zluri.com", ats: "keka", slug: "zluri" },
  { name: "Zuddl", website: "zuddl.com", ats: "keka", slug: "zuddl" },
  { name: "Signzy", website: "signzy.com", ats: "keka", slug: "signzy" },
  // Indian B2B companies on Zoho Recruit (slug is the whole host) and Freshteam
  { name: "Pazcare", website: "pazcare.com", ats: "zoho", slug: "pazcare.zohorecruit.in" },
  { name: "Nova Benefits", website: "novabenefits.com", ats: "zoho", slug: "novabenefits.zohorecruit.in" },
  { name: "Yubi", website: "go-yubi.com", ats: "zoho", slug: "go-yubi.zohorecruit.in" },
  { name: "Increff", website: "increff.com", ats: "zoho", slug: "increff.zohorecruit.com" },
  { name: "Shipthis", website: "shipthis.co", ats: "freshteam", slug: "shipthis" },
  { name: "Locus", website: "locus.sh", ats: "freshteam", slug: "locus" },
  // Big software companies on Workday
  { name: "Adobe", website: "adobe.com", ats: "workday", slug: "adobe.wd5/adobe/external_experienced" },
  { name: "Zendesk", website: "zendesk.com", ats: "workday", slug: "zendesk.wd1/zendesk/zendesk" },
  { name: "Salesforce", website: "salesforce.com", ats: "workday", slug: "salesforce.wd12/salesforce/External_Career_Site" },
  { name: "Workday", website: "workday.com", ats: "workday", slug: "workday.wd5/workday/Workday" },
  { name: "CrowdStrike", website: "crowdstrike.com", ats: "workday", slug: "crowdstrike.wd5/crowdstrike/crowdstrikecareers" },
  { name: "Sprinklr", website: "sprinklr.com", ats: "workday", slug: "sprinklr.wd1/sprinklr/careers" },
  // Autodesk lists its jobs on Eightfold; its Workday site had 2 jobs worldwide (17 Nov). Slug is "host|domain".
  { name: "Autodesk", website: "autodesk.com", ats: "eightfold", slug: "jobs.autodesk.com|autodesk.com" },
  { name: "Cisco", website: "cisco.com", ats: "workday", slug: "cisco.wd5/cisco/Cisco_Careers" },
  { name: "HPE", website: "hpe.com", ats: "workday", slug: "hpe.wd5/hpe/Jobsathpe" },
  { name: "NVIDIA", website: "nvidia.com", ats: "workday", slug: "nvidia.wd5/nvidia/NVIDIAExternalCareerSite" },
  { name: "Zoom", website: "zoom.com", ats: "workday", slug: "zoom.wd5/zoom/Zoom" },
  { name: "PayPal", website: "paypal.com", ats: "workday", slug: "paypal.wd1/paypal/jobs" },
  { name: "Mastercard", website: "mastercard.com", ats: "workday", slug: "mastercard.wd1/mastercard/CorporateCareers" },
  { name: "Visa", website: "visa.com", ats: "workday", slug: "visa.wd5/visa/Visa" },
  { name: "PTC", website: "ptc.com", ats: "workday", slug: "ptc.wd1/ptc/PTC" },
  { name: "Thomson Reuters", website: "thomsonreuters.com", ats: "workday", slug: "thomsonreuters.wd5/thomsonreuters/External_Career_Site" },
  { name: "Broadcom", website: "broadcom.com", ats: "workday", slug: "broadcom.wd1/broadcom/External_Career" },
  // 17 Nov 2026: SaaS, AI and B2B companies with India jobs on their own boards, found by checking ~230 names
  // (Swiggy, Paytm, consumer apps and Workday sites left out).
  { name: "6sense", website: "6sense.com", ats: "greenhouse", slug: "6sense" },
  { name: "Airwallex", website: "airwallex.com", ats: "ashby", slug: "airwallex" },
  { name: "Amplitude", website: "amplitude.com", ats: "ashby", slug: "amplitude" },
  { name: "Apollo.io", website: "apollo.io", ats: "ashby", slug: "apollo" },
  { name: "Celigo", website: "celigo.com", ats: "greenhouse", slug: "celigo" },
  { name: "Celonis", website: "celonis.com", ats: "greenhouse", slug: "celonis" },
  { name: "Commvault", website: "commvault.com", ats: "greenhouse", slug: "commvault" },
  { name: "Convin", website: "convin.ai", ats: "zoho", slug: "convin.zohorecruit.in" },
  { name: "Coupa", website: "coupa.com", ats: "lever", slug: "coupa" },
  { name: "Coursera", website: "coursera.org", ats: "greenhouse", slug: "coursera" },
  { name: "Demandbase", website: "demandbase.com", ats: "ashby", slug: "demandbase" },
  { name: "DevRev", website: "devrev.ai", ats: "greenhouse", slug: "devrev" },
  { name: "Ema", website: "ema.co", ats: "ashby", slug: "ema" },
  { name: "Fivetran", website: "fivetran.com", ats: "greenhouse", slug: "fivetran" },
  { name: "Freshworks", website: "freshworks.com", ats: "smartrecruiters", slug: "freshworks" },
  { name: "Gainsight", website: "gainsight.com", ats: "ashby", slug: "gainsight" },
  { name: "Haptik", website: "haptik.ai", ats: "freshteam", slug: "haptik" },
  { name: "Harness", website: "harness.io", ats: "greenhouse", slug: "harnessinc" },
  { name: "Hevo Data", website: "hevodata.com", ats: "lever", slug: "hevodata" },
  { name: "InMobi", website: "inmobi.com", ats: "greenhouse", slug: "inmobi" },
  { name: "JFrog", website: "jfrog.com", ats: "greenhouse", slug: "jfrog" },
  { name: "Kissflow", website: "kissflow.com", ats: "zoho", slug: "kissflow.zohorecruit.in" },
  { name: "Kore.ai", website: "kore.ai", ats: "smartrecruiters", slug: "koreai" },
  { name: "LambdaTest", website: "lambdatest.com", ats: "keka", slug: "lambdatest" },
  { name: "LaunchDarkly", website: "launchdarkly.com", ats: "greenhouse", slug: "launchdarkly" },
  { name: "Leegality", website: "leegality.com", ats: "zoho", slug: "leegality.zohorecruit.in" },
  { name: "Mixpanel", website: "mixpanel.com", ats: "greenhouse", slug: "mixpanel" },
  { name: "Netskope", website: "netskope.com", ats: "greenhouse", slug: "netskope" },
  { name: "New Relic", website: "newrelic.com", ats: "greenhouse", slug: "newrelic" },
  { name: "SalesHandy", website: "saleshandy.com", ats: "zoho", slug: "saleshandy.zohorecruit.com" },
  { name: "Sauce Labs", website: "saucelabs.com", ats: "greenhouse", slug: "saucelabs" },
  { name: "ServiceNow", website: "servicenow.com", ats: "smartrecruiters", slug: "servicenow" },
  { name: "Sigmoid", website: "sigmoid.com", ats: "greenhouse", slug: "sigmoid" },
  { name: "Skit.ai", website: "skit.ai", ats: "keka", slug: "skit" },
  { name: "Smartsheet", website: "smartsheet.com", ats: "greenhouse", slug: "smartsheet" },
  { name: "SpotDraft", website: "spotdraft.com", ats: "ashby", slug: "spotdraft" },
  { name: "Sumo Logic", website: "sumologic.com", ats: "greenhouse", slug: "sumologic" },
  { name: "ThoughtSpot", website: "thoughtspot.com", ats: "rippling", slug: "thoughtspot" },
  { name: "UiPath", website: "uipath.com", ats: "ashby", slug: "uipath" },
  { name: "Vercel", website: "vercel.com", ats: "greenhouse", slug: "vercel" },
  // Whatfix lists roles on Recruiterbox (Trakstar Hire); its SmartRecruiters page held only a "test" posting (17 Nov).
  { name: "Whatfix", website: "whatfix.com", ats: "recruiterbox", slug: "whatfix101" },
  { name: "Wise", website: "wise.com", ats: "smartrecruiters", slug: "wise" },
  { name: "Wiz", website: "wiz.io", ats: "greenhouse", slug: "wizinc" },
  { name: "Workato", website: "workato.com", ats: "greenhouse", slug: "workato" },
  { name: "Zenoti", website: "zenoti.com", ats: "greenhouse", slug: "zenoti" },
  { name: "ZoomInfo", website: "zoominfo.com", ats: "greenhouse", slug: "zoominfo" },
  { name: "Zuora", website: "zuora.com", ats: "greenhouse", slug: "zuora" },
  // A recruitment agency, let in on purpose (1 Dec): it posts sales roles for clients that never reach their own careers pages.
  // Roles show as "Michael Page (for a client)", skip referral and HR help, and stay out of the Hiring Index and public pages.
  { name: "Michael Page", website: "michaelpage.co.in", ats: "michaelpage", slug: "sales", careersUrl: "https://www.michaelpage.co.in/jobs/sales" },
];

/** The public careers page for a board, where a person can browse every open role. */
export function boardUrl(b: Pick<CareerBoard, "ats" | "slug">): string | null {
  switch (b.ats) {
    case "ashby":
      return `https://jobs.ashbyhq.com/${b.slug}`;
    case "greenhouse":
      return `https://job-boards.greenhouse.io/${b.slug}`;
    case "lever":
      return `https://jobs.lever.co/${b.slug}`;
    case "smartrecruiters":
      return `https://jobs.smartrecruiters.com/${b.slug}`;
    case "rippling":
      return `https://ats.rippling.com/${b.slug}/jobs`;
    case "keka":
      return `https://${b.slug}.keka.com/careers`;
    case "freshteam":
      return `https://${b.slug}.freshteam.com/jobs`;
    case "zoho":
      return `https://${b.slug}/jobs/Careers`;
    case "workday": {
      // Stored as "<tenant>.wdN/<tenant>/<site>".
      const [host, , site] = b.slug.split("/");
      return host && site ? `https://${host}.myworkdayjobs.com/${site}` : null;
    }
    case "workable":
      return `https://apply.workable.com/${b.slug}/`;
    case "recruitee":
      return `https://${b.slug}.recruitee.com/`;
    case "teamtailor":
      return `https://${b.slug}/jobs`;
    case "bamboohr":
      return `https://${b.slug}.bamboohr.com/careers`;
    case "google":
      return "https://www.google.com/about/careers/applications/jobs/results";
    default:
      return null;
  }
}

/** A company's careers page: its known board, else a search that lands on it in one click. */
export function careersPage(name: string, key: string): string {
  const board = CAREER_BOARDS.find((b) => companyKey(b.name) === key || companyKey(b.name) === companyKey(name));
  return (board && (board.careersUrl ?? boardUrl(board))) || `https://www.google.com/search?q=${encodeURIComponent(`${name} careers`)}`;
}
