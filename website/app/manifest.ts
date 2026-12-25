import type { MetadataRoute } from "next";
import { APP } from "@/lib/site";

// Lets people put the site on their home screen. iPhones only allow notifications from there.
export default function manifest(): MetadataRoute.Manifest {
  return {
    name: APP, short_name: APP, description: "Study with your friends and keep each other on track.", start_url: "/", display: "standalone", background_color: "#0d0705", theme_color: "#0d0705",
    icons: [{ src: "/icon-192.png", sizes: "192x192", type: "image/png" }, { src: "/icon-512.png", sizes: "512x512", type: "image/png" }],
  };
}
