"use client";

import { useEffect } from "react";

/** The browser tab says which page you're on, not the website's sales line (30 Nov walk: only Today did). */
export function usePageTitle(title: string) {
  useEffect(() => {
    const before = document.title;
    document.title = `${title} · JobPipe`;
    return () => {
      document.title = before;
    };
  }, [title]);
}
