import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    id: "/",
    name: "Recovery Atlas",
    short_name: "Recovery Atlas",
    description: "Find recovery meetings, treatment, mental health care and support across the United States.",
    start_url: "/",
    scope: "/",
    display: "standalone",
    background_color: "#f9f8f4",
    theme_color: "#174c42",
    lang: "en-US",
    categories: ["health", "lifestyle", "navigation"],
    icons: [
      { src: "/pwa/icon-192-v2.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/pwa/icon-512-v2.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/pwa/maskable-512-v2.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
    shortcuts: [
      { name: "Find resources", url: "/" },
      { name: "Saved resources", url: "/saved" },
      { name: "Offline resources", url: "/offline" },
    ],
  };
}

