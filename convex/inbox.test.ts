import { describe, expect, it } from "vitest";
import { jobFor, needsNoAnswer, roleNamed, stageOf, titleFit } from "./lib/inbox";

describe("stageOf reads a no as a no", () => {
  const read = (subject: string, snippet: string) => stageOf({ id: "1", from: "ElevenLabs Hiring Team <no-reply@ashbyhq.com>", subject, snippet, date: "" });
  it("29 Nov: ElevenLabs' kind no is not a recruiter writing back", () => {
    const body =
      "Thanks so much for taking the time to apply for the SMB Lead - APAC position. After careful consideration, we've decided not to move forward with your application at this stage. That said, we genuinely enjoyed learning more about your background and experience. Whether you're exploring your next move or sharpening your skills, it's a great place to start.";
    expect(read("Update on your application to ElevenLabs || SMB Lead - APAC", body)).toBe("rejected");
  });
  it.each([
    "We won't be moving forward with your application.",
    "We have decided not to proceed with your candidacy.",
    "We've chosen to move forward with another candidate.",
    "You are no longer under consideration for this role.",
    "We are not able to offer you a position at this time.",
    "The role has been filled.",
  ])("reads %s as a no", (line) => expect(read("Your application", line)).toBe("rejected"));
  it("still reads a real recruiter note as screening", () => {
    expect(read("Quick chat?", "Hi, I'm a recruiter at Acme and would love to learn more about your background.")).toBe("screening");
  });
});

const job = (company: string) => ({ company, updatedAt: 1 });
const mail = (from: string, subject: string) => ({ id: "1", from, subject, snippet: "", date: "" });

describe("jobFor", () => {
  it("matches the company named in the subject", () => {
    expect(jobFor(mail("Careers <jobs@greenhouse.io>", "Thanks for applying to Axis Communications"), [job("Axis Communications")])?.company).toBe("Axis Communications");
  });
  it("matches a recruiter by their company's own domain", () => {
    expect(jobFor(mail("Priya Nair <priya@axis.com>", "SDR India: next round"), [job("Axis Communications")])?.company).toBe("Axis Communications");
  });
  it("ignores free mail and hiring-tool domains", () => {
    expect(jobFor(mail("Priya <priya@gmail.com>", "Next round"), [job("Gmailify Labs")])).toBeNull();
    expect(jobFor(mail("Team <no-reply@greenhouse.io>", "Your interview"), [job("Greenhouse Labs")])).toBeNull();
  });
});

describe("jobFor with a named role", () => {
  const eleven = [
    { company: "ElevenLabs", title: "SMB Lead - APAC", updatedAt: 3 },
    { company: "ElevenLabs", title: "Account Manager - India", updatedAt: 2 },
  ];
  const note = (snippet: string) => ({ id: "1", from: "ElevenLabs Hiring Team <no-reply@ashbyhq.com>", subject: "ElevenLabs | Application Received", snippet, date: "" });
  it("picks the job whose title the email names", () => {
    expect(jobFor(note("Thank you for your interest in joining ElevenLabs as a Account Manager - India ."), eleven)?.title).toBe("Account Manager - India");
    expect(jobFor(note("Thank you for your interest in joining ElevenLabs as a SMB Lead - APAC."), eleven)?.title).toBe("SMB Lead - APAC");
  });
  it("attaches nothing when the named role is none of yours", () => {
    const forwarded = { id: "2", from: "Dreamwork <notifications@dreamworkhq.com>", subject: "ElevenLabs received your application", snippet: "Hi Vandana, Thank you for your interest in joining ElevenLabs as a Sales Development Lead - North America.", date: "" };
    expect(jobFor(forwarded, eleven)).toBeNull();
  });
  it("falls back to the latest job when no role is named", () => {
    expect(jobFor(note("We have received your application."), eleven)?.title).toBe("SMB Lead - APAC");
  });
});

describe("roleNamed", () => {
  it("reads common ways of naming a role", () => {
    expect(roleNamed("Great News! We've Received Your Application for the Manager, Sales Development Position")).toBe("Manager, Sales Development");
    expect(roleNamed("Your application for our Account Executive - Startups, Grower (India) role at Stripe")).toBe("Account Executive - Startups, Grower (India)");
    expect(roleNamed("We will get back to you as soon as possible.")).toBeNull();
  });
  it("scores title overlap", () => {
    expect(titleFit("SMB Lead - APAC", "Sales Development Lead - North America")).toBeLessThan(0.6);
    expect(titleFit("Manager, Sales Development", "Manager, Sales Development")).toBe(1);
  });
});

describe("needsNoAnswer", () => {
  it("skips automatic confirmations from no-reply senders", () => {
    expect(needsNoAnswer({ from: "Acme <no-reply@ats.example.com>", subject: "Interview availability received", snippet: "Thanks for sharing your availability." })).toBe(true);
  });
  it("keeps real requests and people writing", () => {
    expect(needsNoAnswer({ from: "Sam <scheduling@ats.example.com>", subject: "Interview availability request", snippet: "Please share your availability" })).toBe(false);
    expect(needsNoAnswer({ from: "Lee <lee@acme.com>", subject: "Interview confirmed", snippet: "See you Tuesday" })).toBe(false);
  });
});

describe("matching an email to the right one of a company's jobs (19 Nov Rippling)", () => {
  const sr = "Sr Manager, Sales Development";
  const smb = "Sales Development, Direct - Outbound - SMB";
  const email = "Hi Vandana , Your virtual interview for the Sr Manager, Sales Development role has been scheduled! Please review the details.";
  it("reads the role and fits the Sr Manager job, not the SMB one", () => {
    const role = roleNamed(email)!;
    expect(role).toBe("Sr Manager, Sales Development");
    expect(titleFit(sr, role)).toBe(1);
    expect(titleFit(smb, role)).toBeLessThan(0.6);
  });
  it("attaches to the Sr Manager job even when the SMB job is newer", () => {
    const jobs = [
      { company: "Rippling", title: smb, updatedAt: 2 },
      { company: "Rippling", title: sr, updatedAt: 1 },
    ];
    const m = { id: "x", from: "Timothy Joseph <mail@ats.rippling.com>", subject: "Interview Confirmation | Rippling - Vandana Agarwal", snippet: email, date: "" };
    expect(jobFor(m, jobs)?.title).toBe(sr);
  });
  it("halves the fit when both titles name different levels, not when one shortens", () => {
    expect(titleFit("Director, Sales Development", "Manager, Sales Development")).toBeLessThan(0.6);
    expect(titleFit("Senior Account Executive", "Account Executive")).toBe(1);
  });
  it("still keeps the ElevenLabs receipt off SMB Lead - APAC", () => {
    expect(titleFit("SMB Lead - APAC", "Sales Development Lead - North America")).toBeLessThan(0.6);
  });
});
