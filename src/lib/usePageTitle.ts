"use client";

import { useEffect } from "react";

/** The browser tab says which page you're on, not the website's sales line (30 Nov walk: only Today did). */
export function usePageTitle(title: string) {
  useEffect(() => {
    const before = document.title;
    const want = `${title} · JobPipe`;
    document.title = want;
    // Next.js puts the site's default title back after a same-page link change (chat ?job= to ?id=), so keep ours.
    const keep = new MutationObserver(() => {
      if (document.title !== want) document.title = want;
    });
    keep.observe(document.head, { childList: true, subtree: true, characterData: true });
    return () => {
      keep.disconnect();
      document.title = before;
    };
  }, [title]);
}
