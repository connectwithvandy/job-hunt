import { describe, expect, it } from "vitest";
import { michaelPageCards, michaelPageDetail } from "./careers";
import { forClient, notPublic } from "./company";

// Trimmed from michaelpage.co.in/jobs/sales and a job page (1 Dec 2026).
const LIST = `<ul><li class="views-row"><div class="job-tile"><h3><a href="/job-detail/head-business-development-sdr-bdr/ref/jn-112026-6912345" title="x">Head of Business Development (SDR &amp; BDR)</a></h3>
<div class="job-location">Bangalore</div><div class="job-nature">Work from Home or Hybrid</div>
<div class="job_advert__job-summary-text"><p>Lead a team of SDRs for a Series C SaaS company.</p></div></div></li>
<li class="views-row"><h3><a href="/job-detail/account-executive/ref/jn-102026-6800001">Account Executive</a></h3><div class="job-location">Mumbai</div><div class="job-nature">On-site</div></li>
<li class="views-row"><div>Advert with no job link</div></li></ul>`;

const DETAIL = `<script type="application/ld+json">{ "@type" : "JobPosting", "datePosted" : "2026-11-14", "description" : "<p>Own the SDR team \\u0026 pipeline.<\\/p>
<ul><li>8+ years in sales<\\/li><\\/ul>", "title" : "Head of BD" }</script>`;

describe("Michael Page reader", () => {
  it("reads each job card", () => {
    const cards = michaelPageCards(LIST);
    expect(cards).toHaveLength(2);
    expect(cards[0]).toMatchObject({
      path: "/job-detail/head-business-development-sdr-bdr/ref/jn-112026-6912345",
      ref: "jn-112026-6912345",
      title: "Head of Business Development (SDR & BDR)",
      place: "Bangalore",
      hybrid: true,
    });
    expect(cards[0].summary).toContain("Series C");
    expect(cards[1]).toMatchObject({ ref: "jn-102026-6800001", place: "Mumbai", hybrid: false });
  });

  it("reads the description and date from a job page", () => {
    const d = michaelPageDetail(DETAIL);
    expect(d.postedAt).toBe("2026-11-14");
    expect(d.description).toContain("Own the SDR team & pipeline.");
    expect(d.description).toContain("8+ years in sales");
    expect(d.description).not.toContain("<");
  });

  it("is shown to members but kept off public pages", () => {
    expect(forClient("Michael Page")).toBe(true);
    expect(forClient(" michael page ")).toBe(true);
    expect(forClient("PageGroup Ventures")).toBe(false);
    expect(notPublic("Michael Page")).toBe(true);
    expect(notPublic("HubSpot")).toBe(false);
    expect(notPublic("Jobgether")).toBe(true);
  });
});
