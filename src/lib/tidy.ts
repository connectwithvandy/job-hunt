// Job titles and places as boards send them are messy: "TERRITORY ACCOUNT EXECUTIVE - IT/ITES", "Bangalore, , India".
// These tidy them for display only; the stored job keeps the original (design round 1, 27 Nov 2026).

/** Short words and acronyms kept as written when a shouty title is turned into title case. */
const KEEP = new Set(["SDR", "BDR", "BDM", "BDE", "AE", "AM", "SMB", "MM", "ENT", "APAC", "EMEA", "ANZ", "NA", "US", "UK", "IT", "ITES", "SAAS", "B2B", "B2C", "TMT", "CRM", "GTM", "HR", "VP", "II", "III", "IV"]);
const SMALL = new Set(["and", "of", "the", "for", "to", "in", "at", "on", "a", "an", "or"]);
const SPELL: Record<string, string> = { SAAS: "SaaS" };

/** Title case when at least 60% of the letters are capitals; anything else is left alone. */
export function tidyTitle(raw: string) {
  // 30 Nov review: a board's ID in front ("19784-Senior Manager - Sales") and "Bdm"/"Bde" written like words.
  const title = raw.replace(/^\s*\d{3,}\s*[-–:]\s*/, "").replace(/\b(bdm|bde)\b/gi, (m) => m.toUpperCase());
  const letters = title.replace(/[^A-Za-z]/g, "");
  if (!letters) return title.trim();
  const caps = letters.replace(/[^A-Z]/g, "").length;
  if (caps / letters.length < 0.6) return title.trim();
  let first = true;
  return title
    .trim()
    .split(/(\s+|[-/(),–])/)
    .map((w) => {
      if (!/[A-Za-z]/.test(w)) return w;
      const up = w.toUpperCase();
      const out = KEEP.has(up) ? (SPELL[up] ?? up) : !first && SMALL.has(w.toLowerCase()) ? w.toLowerCase() : w[0].toUpperCase() + w.slice(1).toLowerCase();
      first = false;
      return out;
    })
    .join("");
}

const INDIAN_CITIES = ["Bengaluru", "Mumbai", "Delhi", "New Delhi", "Gurugram", "Gurgaon", "Noida", "Hyderabad", "Chennai", "Pune", "Kolkata", "Ahmedabad", "Jaipur", "Kochi", "Chandigarh", "Indore", "Coimbatore", "Thiruvananthapuram", "Navi Mumbai", "Bangalore"];
const STATES = ["Karnataka", "Maharashtra", "Telangana", "Tamil Nadu", "Haryana", "Uttar Pradesh", "West Bengal", "Gujarat", "Kerala", "Rajasthan", "Delhi NCR", "KA", "MH", "TN", "TS"];
/** Bits that aren't a place: country codes, work modes (shown in their own slot), board junk. */
const NOT_A_PLACE = /^(in|ind|india\s*\(ind\)|hybrid|remote|on-?site|onsite|wfo|wfh|south|north|east|west|fmb)$/i;
const plain = (s: string) => s.normalize("NFD").replace(/\p{Diacritic}/gu, "");
const isCity = (p: string) => INDIAN_CITIES.some((c) => c.toLowerCase() === p.toLowerCase());

/** "Bangalore, Karnataka, India" → "Bengaluru". At most two parts, no repeats, no state when the city is there. */
const ACRONYM = /^(apac|emea|anz|mena|latam|amer|namer|uae|usa|uk|us|ncr|gcc|sea)$/i;

export function tidyPlace(place?: string) {
  if (!place || /^not listed$/i.test(place.trim())) return "";
  const parts = plain(place)
    .replace(/\(([^)]+)\)/g, ",$1,")
    .split(/,| - |\||;|\s\/\s|\//)
    .map((p) => p.trim())
    // Pin codes, country codes and work modes out: "BENGALURU, 560001, IN" → "Bengaluru".
    .filter((p) => p && !/^\d{3,}$/.test(p) && !NOT_A_PLACE.test(p))
    .map((p) => (p.length > 3 && p === p.toUpperCase() && !ACRONYM.test(p) ? p.toLowerCase().replace(/\b\w/g, (c) => c.toUpperCase()) : p))
    // One way to write a place (27 Nov review): "Bangalore North", "Bengaluru Urban" → "Bengaluru"; "Apac" → "APAC".
    .map((p) =>
      p
        .replace(/^(bangalore|bengaluru)(\s+(north|south|east|west|urban|rural|city))?$/i, "Bengaluru")
        .replace(/^Gurgaon$/i, "Gurugram")
        .replace(/^(global|worldwide|anywhere)$/i, "Remote · worldwide")
        .replace(ACRONYM, (m) => m.toUpperCase()),
    )
    .filter((p, i, all) => all.findIndex((q) => q.toLowerCase() === p.toLowerCase()) === i);
  const hasIndianCity = parts.some(isCity);
  const kept = parts.filter((p) => !(hasIndianCity && /^india$/i.test(p)) && !(parts.length > 1 && STATES.some((s) => s.toLowerCase() === p.toLowerCase())));
  // With a known city, a mall or street name beside it is noise ("Vega City Mall-Ls-Blr, Bengaluru" → "Bengaluru").
  if (hasIndianCity) {
    // Cities alone: neighbourhoods and store names ("Biba Indira Nagar", "Nagarbhavi") made one city read many
    // ways (27 Nov review). A role open in two cities names both, Bengaluru first, so "Mumbai; Bengaluru" never reads
    // as Mumbai only (28 Nov review: it looked like a filter leak under "Bengaluru or remote").
    const cities = kept.filter(isCity).sort((a, b) => Number(b === "Bengaluru") - Number(a === "Bengaluru"));
    return cities.length > 2 ? `${cities.slice(0, 2).join(", ")} +${cities.length - 2}` : cities.join(", ");
  }
  return kept.slice(0, 2).join(", ");
}

/** A city at the end of a title ("Senior AE, Bengaluru"), for jobs whose place field came empty. */
export function cityInTitle(title: string) {
  const m = title.match(/(?:,|\s[-–]\s)\s*([A-Za-z ]+?)\s*$/) ?? title.match(/\bbased in ([A-Za-z]+(?: [A-Za-z]+)?)\b/i);
  return m && isCity(m[1].trim()) ? m[1].trim().replace(/^bangalore$/i, "Bengaluru") : null;
}

/** The title to show: tidied, without a trailing city (shown in the place slot) or a board's code ("Fmb 02", "1344"). */
export function showTitle(title: string) {
  let t = tidyTitle(title);
  if (cityInTitle(t)) t = t.replace(/(?:,|\s[-–]\s)\s*[A-Za-z ]+?\s*$/, "");
  return t.replace(/(\s+[A-Za-z]{0,4}\s*\d{2,5})+$/, "").trim() || tidyTitle(title);
}

/** The place to show: the place field, else a city from the title. */
export function showPlace(job: { location?: string; title: string }) {
  const place = tidyPlace(job.location) || cityInTitle(job.title) || "";
  // Every place reads like the others (27 Nov review): a region says it's a region, a country without a city says so.
  if (/^(APAC|EMEA|ANZ|MENA|LATAM|AMER|NAMER|GCC|SEA)$/.test(place)) return `${place} region`;
  if (/^India$/i.test(place)) return "India, city not listed";
  return place;
}

/** Job boards that sometimes land in the company slot; the board's name never shows. */
const BOARDS = /^(indeed(\.com|\.co\.in)?|naukri(\.com)?|foundit|monster|glassdoor|shine(\.com)?|timesjobs|linkedin jobs)$/i;
export const showCompany = (company: string) =>
  BOARDS.test(company.trim())
    ? "Company not listed"
    : // An agency posting for an unnamed client (1 Dec): say so, so nobody thinks the agency is the employer.
      forClient(company)
      ? `${company.trim()} (for a client)`
      : // A careers-site id as the name: "CheckPointSoftwareTechnologies2" → "Check Point" (2 Dec).
        tenantName(company.trim())
        // Words a board cut short or prefixed: "Cravingcode Technologie" → "Technologies", "Us Scimplify" → "Scimplify".
        .replace(/\bTechnologie$/, "Technologies")
        .replace(/\bSolution$/, "Solutions")
        .replace(/^Us\s+(?=[A-Z])/, "")
        // A board's tagline after the name: "Rewardsentives, Payouts, Perks, Loyalty & Engagement" → "Rewardsentives".
        .replace(/^([^,]+),(?:[^,]*,)+[^,]*$/, "$1")
        .trim();

import { decodeNumberCodes, forClient, tenantName } from "../../convex/lib/company";
export { forClient, hiringFor } from "../../convex/lib/company";

/** The company a card shows: "Buildesk via Cravingcode" when a recruiter posted it for another company. */
export const employerLine = (j: { company: string; hiringFor?: string }) =>
  j.hiringFor ? `${j.hiringFor} via ${showCompany(j.company)}` : showCompany(j.company);

/**
 * Some boards send a posting as one block with its line breaks lost ("…operations.Our team", "KEY RESPONSIBILITIES"
 * run inline). Put breaks back so it reads as sections and lists (28 Nov review: "one 60-line block").
 */
export function reflow(raw: string) {
  // Jobs saved before 1 Dec still carry "&#xa0;" and the like.
  const text = decodeNumberCodes(raw);
  if ((text.match(/\n/g) ?? []).length >= 3) return text;
  let t = text
    // "operations.Our" → a sentence break.
    .replace(/([a-z)])\.([A-Z])/g, "$1. $2")
    // Inline bullets.
    .replace(/\s+[•▪●]\s*/g, "\n• ")
    // Inline shouty headings ("KEY RESPONSIBILITIES", "WHAT YOU'LL DO:") on their own line.
    .replace(/\s*\b((?:[A-Z][A-Z'&/-]+ ){1,4}[A-Z][A-Z'&/-]+:?)(?=\s|$)/g, (m, h: string) => (h.replace(/[^A-Z]/g, "").length >= 6 ? `\n${h.replace(/:$/, "")}\n` : m));
  // Long runs of sentences: a paragraph every three.
  t = t
    .split("\n")
    .map((line) => {
      const sentences = line.match(/[^.!?]+[.!?]+(\s+|$)|[^.!?]+$/g) ?? [line];
      if (sentences.length <= 4) return line;
      const out: string[] = [];
      for (let i = 0; i < sentences.length; i += 3) out.push(sentences.slice(i, i + 3).join("").trim());
      return out.join("\n");
    })
    .join("\n");
  return t;
}

// A board's "Unknown" or "Not specified" says nothing, so no label (30 Nov walk: "Inkle · Bengaluru · Unknown").
export const workMode = (w?: string) =>
  !w?.trim() || /^(unknown|n\/?a|none|not (specified|listed|available)|-+)$/i.test(w.trim())
    ? null
    : /on.?site/i.test(w)
      ? "On-site"
      : w.trim()[0].toUpperCase() + w.trim().slice(1).toLowerCase();
