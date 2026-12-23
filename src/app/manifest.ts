import type { MetadataRoute } from "next";

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: "MeloSaath",
    short_name: "MeloSaath",
    description: "Conversations that sound better together. Real-time messaging and SAATHWAVE shared listening rooms.",
    start_url: "/home",
    display: "standalone",
    background_color: "#090b10",
    theme_color: "#f97352",
    orientation: "portrait-primary",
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
