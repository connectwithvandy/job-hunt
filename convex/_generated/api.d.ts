/* eslint-disable */
/**
 * Generated `api` utility.
 *
 * THIS CODE IS AUTOMATICALLY GENERATED.
 *
 * To regenerate, run `npx convex dev`.
 * @module
 */

import type * as access from "../access.js";
import type * as agent from "../agent.js";
import type * as aiUse from "../aiUse.js";
import type * as alerts from "../alerts.js";
import type * as applyAnswers from "../applyAnswers.js";
import type * as applyForm from "../applyForm.js";
import type * as atsExport from "../atsExport.js";
import type * as auth from "../auth.js";
import type * as careers from "../careers.js";
import type * as careersFinder from "../careersFinder.js";
import type * as careersQuick from "../careersQuick.js";
import type * as careersRefresh from "../careersRefresh.js";
import type * as careersRunner from "../careersRunner.js";
import type * as chats from "../chats.js";
import type * as contacts from "../contacts.js";
import type * as costs from "../costs.js";
import type * as crons from "../crons.js";
import type * as cvReview from "../cvReview.js";
import type * as cvReviewFollowUp from "../cvReviewFollowUp.js";
import type * as cvReviews from "../cvReviews.js";
import type * as cvRewrite from "../cvRewrite.js";
import type * as cvTopJobs from "../cvTopJobs.js";
import type * as emailCase from "../emailCase.js";
import type * as emailFinder from "../emailFinder.js";
import type * as emailFix from "../emailFix.js";
import type * as errors from "../errors.js";
import type * as feedback from "../feedback.js";
import type * as fixTitles from "../fixTitles.js";
import type * as gmailSend from "../gmailSend.js";
import type * as google from "../google.js";
import type * as growth from "../growth.js";
import type * as growthNotes from "../growthNotes.js";
import type * as hiringIndex from "../hiringIndex.js";
import type * as hiringIndexBuild from "../hiringIndexBuild.js";
import type * as http from "../http.js";
import type * as inbox from "../inbox.js";
import type * as inboxReader from "../inboxReader.js";
import type * as jobCleanup from "../jobCleanup.js";
import type * as jobs from "../jobs.js";
import type * as lib_ai from "../lib/ai.js";
import type * as lib_aiAction from "../lib/aiAction.js";
import type * as lib_aiPrice from "../lib/aiPrice.js";
import type * as lib_apify from "../lib/apify.js";
import type * as lib_auth from "../lib/auth.js";
import type * as lib_bestJob from "../lib/bestJob.js";
import type * as lib_boardFinder from "../lib/boardFinder.js";
import type * as lib_boardFromUrl from "../lib/boardFromUrl.js";
import type * as lib_boardPrint from "../lib/boardPrint.js";
import type * as lib_boardSync from "../lib/boardSync.js";
import type * as lib_brain from "../lib/brain.js";
import type * as lib_careerBoards from "../lib/careerBoards.js";
import type * as lib_careers from "../lib/careers.js";
import type * as lib_chatHistory from "../lib/chatHistory.js";
import type * as lib_chats from "../lib/chats.js";
import type * as lib_company from "../lib/company.js";
import type * as lib_costs from "../lib/costs.js";
import type * as lib_cvLength from "../lib/cvLength.js";
import type * as lib_cvMatch from "../lib/cvMatch.js";
import type * as lib_cvReview from "../lib/cvReview.js";
import type * as lib_defaults from "../lib/defaults.js";
import type * as lib_digest from "../lib/digest.js";
import type * as lib_directLink from "../lib/directLink.js";
import type * as lib_dreamwork from "../lib/dreamwork.js";
import type * as lib_dreamworkPlan from "../lib/dreamworkPlan.js";
import type * as lib_email from "../lib/email.js";
import type * as lib_emailProviders from "../lib/emailProviders.js";
import type * as lib_facts from "../lib/facts.js";
import type * as lib_finderCandidates from "../lib/finderCandidates.js";
import type * as lib_followups from "../lib/followups.js";
import type * as lib_formQuestions from "../lib/formQuestions.js";
import type * as lib_functions from "../lib/functions.js";
import type * as lib_guessScale from "../lib/guessScale.js";
import type * as lib_guide from "../lib/guide.js";
import type * as lib_health from "../lib/health.js";
import type * as lib_hiringIndex from "../lib/hiringIndex.js";
import type * as lib_hunter from "../lib/hunter.js";
import type * as lib_inbox from "../lib/inbox.js";
import type * as lib_internalAccounts from "../lib/internalAccounts.js";
import type * as lib_interviewCoach from "../lib/interviewCoach.js";
import type * as lib_jobPrefs from "../lib/jobPrefs.js";
import type * as lib_matchNudge from "../lib/matchNudge.js";
import type * as lib_meeting from "../lib/meeting.js";
import type * as lib_messageText from "../lib/messageText.js";
import type * as lib_nightStats from "../lib/nightStats.js";
import type * as lib_outcomes from "../lib/outcomes.js";
import type * as lib_payEstimate from "../lib/payEstimate.js";
import type * as lib_pdfText from "../lib/pdfText.js";
import type * as lib_pickedBoards from "../lib/pickedBoards.js";
import type * as lib_places from "../lib/places.js";
import type * as lib_plans from "../lib/plans.js";
import type * as lib_pool from "../lib/pool.js";
import type * as lib_postLine from "../lib/postLine.js";
import type * as lib_posting from "../lib/posting.js";
import type * as lib_publicRole from "../lib/publicRole.js";
import type * as lib_quickFit from "../lib/quickFit.js";
import type * as lib_razorpay from "../lib/razorpay.js";
import type * as lib_referralDraft from "../lib/referralDraft.js";
import type * as lib_rewriteGuard from "../lib/rewriteGuard.js";
import type * as lib_salesRoles from "../lib/salesRoles.js";
import type * as lib_seedBoards from "../lib/seedBoards.js";
import type * as lib_sentMail from "../lib/sentMail.js";
import type * as lib_services from "../lib/services.js";
import type * as lib_sharePost from "../lib/sharePost.js";
import type * as lib_sources from "../lib/sources.js";
import type * as lib_staleJobs from "../lib/staleJobs.js";
import type * as lib_survey from "../lib/survey.js";
import type * as lib_titleCheck from "../lib/titleCheck.js";
import type * as lib_trial from "../lib/trial.js";
import type * as lib_validators from "../lib/validators.js";
import type * as limits from "../limits.js";
import type * as offer from "../offer.js";
import type * as offerData from "../offerData.js";
import type * as payments from "../payments.js";
import type * as postStats from "../postStats.js";
import type * as postedJobs from "../postedJobs.js";
import type * as prospects from "../prospects.js";
import type * as publicRoles from "../publicRoles.js";
import type * as scoreSpread from "../scoreSpread.js";
import type * as seo from "../seo.js";
import type * as serviceCheck from "../serviceCheck.js";
import type * as setupHelp from "../setupHelp.js";
import type * as setupHelpData from "../setupHelpData.js";
import type * as sharePostData from "../sharePostData.js";
import type * as sharePostEmail from "../sharePostEmail.js";
import type * as shoutout from "../shoutout.js";
import type * as sourceCache from "../sourceCache.js";
import type * as spertonCleanup from "../spertonCleanup.js";
import type * as stats from "../stats.js";
import type * as stories from "../stories.js";
import type * as subscriberSend from "../subscriberSend.js";
import type * as subscribers from "../subscribers.js";
import type * as surveys from "../surveys.js";
import type * as titleBackfill from "../titleBackfill.js";
import type * as titleCleanup from "../titleCleanup.js";
import type * as titleVerdicts from "../titleVerdicts.js";
import type * as trial from "../trial.js";
import type * as users from "../users.js";

import type {
  ApiFromModules,
  FilterApi,
  FunctionReference,
} from "convex/server";

declare const fullApi: ApiFromModules<{
  access: typeof access;
  agent: typeof agent;
  aiUse: typeof aiUse;
  alerts: typeof alerts;
  applyAnswers: typeof applyAnswers;
  applyForm: typeof applyForm;
  atsExport: typeof atsExport;
  auth: typeof auth;
  careers: typeof careers;
  careersFinder: typeof careersFinder;
  careersQuick: typeof careersQuick;
  careersRefresh: typeof careersRefresh;
  careersRunner: typeof careersRunner;
  chats: typeof chats;
  contacts: typeof contacts;
  costs: typeof costs;
  crons: typeof crons;
  cvReview: typeof cvReview;
  cvReviewFollowUp: typeof cvReviewFollowUp;
  cvReviews: typeof cvReviews;
  cvRewrite: typeof cvRewrite;
  cvTopJobs: typeof cvTopJobs;
  emailCase: typeof emailCase;
  emailFinder: typeof emailFinder;
  emailFix: typeof emailFix;
  errors: typeof errors;
  feedback: typeof feedback;
  fixTitles: typeof fixTitles;
  gmailSend: typeof gmailSend;
  google: typeof google;
  growth: typeof growth;
  growthNotes: typeof growthNotes;
  hiringIndex: typeof hiringIndex;
  hiringIndexBuild: typeof hiringIndexBuild;
  http: typeof http;
  inbox: typeof inbox;
  inboxReader: typeof inboxReader;
  jobCleanup: typeof jobCleanup;
  jobs: typeof jobs;
  "lib/ai": typeof lib_ai;
  "lib/aiAction": typeof lib_aiAction;
  "lib/aiPrice": typeof lib_aiPrice;
  "lib/apify": typeof lib_apify;
  "lib/auth": typeof lib_auth;
  "lib/bestJob": typeof lib_bestJob;
  "lib/boardFinder": typeof lib_boardFinder;
  "lib/boardFromUrl": typeof lib_boardFromUrl;
  "lib/boardPrint": typeof lib_boardPrint;
  "lib/boardSync": typeof lib_boardSync;
  "lib/brain": typeof lib_brain;
  "lib/careerBoards": typeof lib_careerBoards;
  "lib/careers": typeof lib_careers;
  "lib/chatHistory": typeof lib_chatHistory;
  "lib/chats": typeof lib_chats;
  "lib/company": typeof lib_company;
  "lib/costs": typeof lib_costs;
  "lib/cvLength": typeof lib_cvLength;
  "lib/cvMatch": typeof lib_cvMatch;
  "lib/cvReview": typeof lib_cvReview;
  "lib/defaults": typeof lib_defaults;
  "lib/digest": typeof lib_digest;
  "lib/directLink": typeof lib_directLink;
  "lib/dreamwork": typeof lib_dreamwork;
  "lib/dreamworkPlan": typeof lib_dreamworkPlan;
  "lib/email": typeof lib_email;
  "lib/emailProviders": typeof lib_emailProviders;
  "lib/facts": typeof lib_facts;
  "lib/finderCandidates": typeof lib_finderCandidates;
  "lib/followups": typeof lib_followups;
  "lib/formQuestions": typeof lib_formQuestions;
  "lib/functions": typeof lib_functions;
  "lib/guessScale": typeof lib_guessScale;
  "lib/guide": typeof lib_guide;
  "lib/health": typeof lib_health;
  "lib/hiringIndex": typeof lib_hiringIndex;
  "lib/hunter": typeof lib_hunter;
  "lib/inbox": typeof lib_inbox;
  "lib/internalAccounts": typeof lib_internalAccounts;
  "lib/interviewCoach": typeof lib_interviewCoach;
  "lib/jobPrefs": typeof lib_jobPrefs;
  "lib/matchNudge": typeof lib_matchNudge;
  "lib/meeting": typeof lib_meeting;
  "lib/messageText": typeof lib_messageText;
  "lib/nightStats": typeof lib_nightStats;
  "lib/outcomes": typeof lib_outcomes;
  "lib/payEstimate": typeof lib_payEstimate;
  "lib/pdfText": typeof lib_pdfText;
  "lib/pickedBoards": typeof lib_pickedBoards;
  "lib/places": typeof lib_places;
  "lib/plans": typeof lib_plans;
  "lib/pool": typeof lib_pool;
  "lib/postLine": typeof lib_postLine;
  "lib/posting": typeof lib_posting;
  "lib/publicRole": typeof lib_publicRole;
  "lib/quickFit": typeof lib_quickFit;
  "lib/razorpay": typeof lib_razorpay;
  "lib/referralDraft": typeof lib_referralDraft;
  "lib/rewriteGuard": typeof lib_rewriteGuard;
  "lib/salesRoles": typeof lib_salesRoles;
  "lib/seedBoards": typeof lib_seedBoards;
  "lib/sentMail": typeof lib_sentMail;
  "lib/services": typeof lib_services;
  "lib/sharePost": typeof lib_sharePost;
  "lib/sources": typeof lib_sources;
  "lib/staleJobs": typeof lib_staleJobs;
  "lib/survey": typeof lib_survey;
  "lib/titleCheck": typeof lib_titleCheck;
  "lib/trial": typeof lib_trial;
  "lib/validators": typeof lib_validators;
  limits: typeof limits;
  offer: typeof offer;
  offerData: typeof offerData;
  payments: typeof payments;
  postStats: typeof postStats;
  postedJobs: typeof postedJobs;
  prospects: typeof prospects;
  publicRoles: typeof publicRoles;
  scoreSpread: typeof scoreSpread;
  seo: typeof seo;
  serviceCheck: typeof serviceCheck;
  setupHelp: typeof setupHelp;
  setupHelpData: typeof setupHelpData;
  sharePostData: typeof sharePostData;
  sharePostEmail: typeof sharePostEmail;
  shoutout: typeof shoutout;
  sourceCache: typeof sourceCache;
  spertonCleanup: typeof spertonCleanup;
  stats: typeof stats;
  stories: typeof stories;
  subscriberSend: typeof subscriberSend;
  subscribers: typeof subscribers;
  surveys: typeof surveys;
  titleBackfill: typeof titleBackfill;
  titleCleanup: typeof titleCleanup;
  titleVerdicts: typeof titleVerdicts;
  trial: typeof trial;
  users: typeof users;
}>;

/**
 * A utility for referencing Convex functions in your app's public API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = api.myModule.myFunction;
 * ```
 */
export declare const api: FilterApi<
  typeof fullApi,
  FunctionReference<any, "public">
>;

/**
 * A utility for referencing Convex functions in your app's internal API.
 *
 * Usage:
 * ```js
 * const myFunctionReference = internal.myModule.myFunction;
 * ```
 */
export declare const internal: FilterApi<
  typeof fullApi,
  FunctionReference<any, "internal">
>;

export declare const components: {
  rateLimiter: import("@convex-dev/rate-limiter/_generated/component.js").ComponentApi<"rateLimiter">;
};
