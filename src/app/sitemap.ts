import type { MetadataRoute } from "next";
import { BRAND } from "@/config/brand";

const ROUTES = ["/", "/run", "/tasks", "/verify", "/credits", "/method", "/token"];

export default function sitemap(): MetadataRoute.Sitemap {
  return ROUTES.map((p) => ({ url: `${BRAND.url}${p === "/" ? "" : p}` }));
}
