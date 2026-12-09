import { cronJobs } from "convex/server";
import { internal } from "./_generated/api";

const crons = cronJobs();

// Sundays 5:30 in India: look up more B2B and AI startups' careers boards (careersFinder.ts).
crons.weekly("careers finder", { dayOfWeek: "sunday", hourUTC: 0, minuteUTC: 0 }, internal.careersFinder.find, {});

// The careers boards (6:37 IST, every board) and the evening read (18:05 IST, slower boards; 13:05 dropped 9 Dec 2026
// for cost, so boards are read about every 12 hours) run on
// GitHub Actions since 28 Nov 2026: .github/workflows/careers-boards.yml and scripts/careers-runner.ts. They were the
// crons "careers boards" and "fresh jobs" here, running careersRefresh.refresh, most of the Convex bill. To run one
// read in Convex instead: npx convex run --prod careersRefresh:refresh '{}'
// Convex starts those GitHub reads (careersRunner.start) because GitHub's own timer ran hours late or skipped (29 Nov).
crons.cron("careers boards start", "7 1 * * *", internal.careersRunner.start, { fresh: false });
crons.cron("careers daytime start", "35 12 * * *", internal.careersRunner.start, { fresh: true });

// Early applicants get read first, so new roles are checked all day and strong ones emailed straight away.
// Every 12 hours since 9 Dec 2026 (30 minutes before, 15 until 25 Nov; compute cost): boards with a light job list. A board that hasn't changed costs almost nothing (careersRefresh.quickCheck).
crons.interval("quick job check", { hours: 12 }, internal.careersQuick.quickCheck, {});


// 7:35 in India: today's Google Jobs sales roles (Naukri, Indeed and company pages) into the shared list.
crons.cron("google pool", "5 2 * * *", internal.careersRefresh.googlePool, {});

// 7:30 IST: after the careers boards refresh, before the morning search and emails: mark closed postings.
crons.cron("closed jobs check", "0 2 * * *", internal.agent.recheckAll, {});

// 7:40 in India: today's LinkedIn sales roles into the same shared list, before the morning run reads it.
crons.cron("linkedin pool", "10 2 * * *", internal.careersRefresh.linkedInPool, {});
// After the LinkedIn pool: SDR/BDR hiring posts from the LinkedIn feed (careersRefresh.postPool), about $0.20 a day.
crons.cron("post pool", "25 2 * * *", internal.careersRefresh.postPool, {});

// 7:50 and 13:50 IST: the public role pages' list, after the boards are read and closed roles marked (publicRoles.ts).
crons.cron("public roles", "20 2,8 * * *", internal.publicRoles.rebuild, {});

// 8:00 in India (02:30 UTC): find and score new jobs before the day starts.
crons.cron("morning autopilot", "30 2 * * *", internal.agent.dailyRun, {});

// 16:00 IST: the afternoon top-up, free sources only and no scoring.
crons.cron("afternoon top-up", "30 10 * * *", internal.agent.dailyRun, { light: true });

// Mondays 10:45 IST: what JobPipe did for each person this week.
crons.cron("weekly progress", "15 5 * * 1", internal.alerts.sendWeekly, {});

// 9:30 IST: each member's best new roles from this morning's search, under their own role groups.
crons.cron("new roles emails", "0 4 * * *", internal.alerts.send, {});
// 12:30 IST: a catch-up for anyone the 9:30 run missed. People who got one in the last 20 hours are skipped (alerts.candidates).
crons.cron("new roles emails catch-up", "0 7 * * *", internal.alerts.send, {});

// 9:45 IST: new sales jobs for people signed up by email without an account (subscriberSend.ts).
crons.cron("subscriber jobs emails", "15 4 * * *", internal.subscriberSend.sendDaily, {});

// 10:15 IST: one follow-up to people who had a free CV review 2+ days ago and haven't joined (cvReviewFollowUp.ts).
crons.cron("cv review follow-ups", "45 4 * * *", internal.cvReviewFollowUp.send, {});

// 10:30 in India (05:00 UTC): a personal check-in two days before someone's free week ends (trial.ts).
crons.cron("trial check-ins", "0 5 * * *", internal.trial.sendCheckIns, {});

// Every hour: recruiting emails and meetings for everyone who clicked Connect Gmail (google.ts).
// 11:30 IST: ask anyone who just reached an interview or offer for a LinkedIn shoutout, once each.
crons.cron("shoutout asks", "0 6 * * *", internal.shoutout.sendAsks, {});

// 7:30, 12:30 and 17:30 IST: is the AI, Dreamwork or Apify down? Emails the owner only if so (serviceCheck.ts).
crons.cron("service watch morning", "0 2 * * *", internal.serviceCheck.watch, {});
crons.cron("service watch midday", "0 7 * * *", internal.serviceCheck.watch, {});
crons.cron("service watch evening", "0 12 * * *", internal.serviceCheck.watch, {});

// 9:15 IST: the owner's one morning email: who's waiting, today's LinkedIn post, open-to-work people, errors (growth.ts).
// It replaces the separate jobs post, open-to-work list, waitlist and hourly error emails.
crons.cron("owner morning email", "45 3 * * *", internal.growth.sendMorning, {});

// 22:00 IST: the owner's night email: the day in numbers, full health, services, costs and AI cost by feature (growth.ts).
crons.cron("owner night email", "30 16 * * *", internal.growth.sendNight, {});

// 2:45 IST: drop AI call log rows older than 60 days (aiUse.ts).
crons.cron("ai use clean-up", "15 21 * * *", internal.aiUse.cleanUp, {});

// Mondays 6:30 IST: this week's India Sales Hiring Index, for the public page (hiringIndexBuild.ts).
crons.weekly("hiring index", { dayOfWeek: "monday", hourUTC: 1, minuteUTC: 0 }, internal.hiringIndexBuild.build, {});

// Mondays 9:00 IST repost LinkedIn post: OFF since 16 Nov. Counts were wrong (a role missing from one morning's
// download and back the next counted as a repost: "Abbott, 32 times since November"). Turn back on only once a
// repost means gone for 7+ days.
// crons.cron("weekly repost post", "30 3 * * 1", internal.growth.sendRepostPost, {});

// 11:00 IST: one friendly nudge to anyone let in 2+ days ago who hasn't finished setup.
crons.cron("setup nudges", "30 5 * * *", internal.growth.sendSetupNudges, {});

// 11:15 IST: day-21 "3 quick questions" email, only to people who skipped the day-12 pop-up.
crons.cron("feedback asks", "45 5 * * *", internal.growth.sendFeedbackAsks, {});

// 11:45 IST: win-back email to free members with a 70+ match who never tailored a CV (owner OK 2 Dec, 18 due on the dry run).
crons.cron("match nudges", "15 6 * * *", internal.growth.sendMatchNudges, {});
// 3:00 IST, a quiet hour: recount everyone's usage totals from scratch.
crons.cron("recount usage", "30 21 * * *", internal.stats.recountAll, {});

crons.interval("gmail sync", { hours: 1 }, internal.google.syncAll, {});
// Hourly: the public sitemap rebuilds only when asked for, so ask (seo.ts).
crons.interval("sitemap warm", { hours: 1 }, internal.seo.warmSitemap, {});

export default crons;
