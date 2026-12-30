import type { MetadataRoute } from "next";

// Makes the app installable ("Add to Home Screen") and run full-screen like an app.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "Gubat Banwa Character Sheet (unofficial)",
    short_name: "Gubat Banwa",
    description:
      "Fan-made compendium, character builder and play-first sheet for Gubat Banwa. Works offline; your characters stay on this device.",
    start_url: "/characters",
    scope: "/",
    display: "standalone",
    background_color: "#f6efe2",
    theme_color: "#6B1414",
    categories: ["games", "entertainment"],
    icons: [
      { src: "/icons/icon-192.png", sizes: "192x192", type: "image/png", purpose: "any" },
      { src: "/icons/icon-512.png", sizes: "512x512", type: "image/png", purpose: "any" },
      { src: "/icons/icon-maskable-512.png", sizes: "512x512", type: "image/png", purpose: "maskable" },
    ],
  };
}
