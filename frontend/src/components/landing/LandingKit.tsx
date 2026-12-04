"use client";

import { useEffect } from "react";

// The kit's behaviour (nav sheet, hero entrance, loops, moments, effect) runs after React has hydrated the page,
// so its DOM changes never collide with hydration. Each file loads once per visit.
const modules = ["/assets/system.js", "/assets/motion/motion.js", "/assets/layout/layout.js"];

export function LandingKit() {
  useEffect(() => {
    for (const src of modules) {
      if (document.querySelector(`script[src="${src}"]`)) continue;
      const script = document.createElement("script");
      script.type = "module";
      script.src = src;
      document.body.append(script);
    }
  }, []);
  return null;
}
