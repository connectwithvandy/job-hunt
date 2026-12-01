import { expect, test } from "vitest";
import { cleanPostLink } from "./sharePost";

test("takes LinkedIn post links in both shapes", () => {
  expect(cleanPostLink("https://www.linkedin.com/posts/ganesh-more_sales-jobs-activity-7401234567890123456-AbCd?utm_source=share&utm_medium=member_desktop")).toBe(
    "https://www.linkedin.com/posts/ganesh-more_sales-jobs-activity-7401234567890123456-AbCd",
  );
  expect(cleanPostLink("linkedin.com/feed/update/urn:li:activity:7401234567890123456/")).toBe("https://www.linkedin.com/feed/update/urn:li:activity:7401234567890123456");
  expect(cleanPostLink("https://in.linkedin.com/posts/x_y-activity-7401234567890123456-zz")).toBe("https://www.linkedin.com/posts/x_y-activity-7401234567890123456-zz");
});

test("turns away links that aren't a LinkedIn post", () => {
  for (const bad of ["", "hello", "https://www.linkedin.com/in/ganesh-more", "https://www.linkedin.com/feed/", "https://notlinkedin.com/posts/x-activity-7401234567890123456", "https://jobpipe.in/posts/x-activity-7401234567890123456"]) {
    expect(cleanPostLink(bad)).toBeNull();
  }
});
