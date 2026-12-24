import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "KHIDKI",
    short_name: "KHIDKI",
    description: "Private messaging and shared listening rooms.",
    start_url: "/home",
    display: "standalone",
    background_color: "#090b10",
    theme_color: "#f97352",
    icons: [
      {
        src: "/icon.svg",
        sizes: "any",
        type: "image/svg+xml",
        purpose: "maskable",
      },
    ],
  };
}
