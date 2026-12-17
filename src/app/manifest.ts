import type { MetadataRoute } from "next";

// "Add to home screen": phones offer JobPipe as an app icon that opens full screen. Free, no app store (17 Dec 2026).
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "JobPipe",
    short_name: "JobPipe",
    description: "Find GTM jobs, apply right, ace the interview.",
    start_url: "/",
    display: "standalone",
    background_color: "#0b0b0f",
    theme_color: "#0b0b0f",
    icons: [
      { src: "/app-icon-192.png", sizes: "192x192", type: "image/png" },
      { src: "/app-icon-512.png", sizes: "512x512", type: "image/png" },
    ],
  };
}
