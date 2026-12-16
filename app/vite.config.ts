import { defineConfig } from "vite";
export default defineConfig({
  build: {
    rolldownOptions: {
      onwarn(w, warn) {
        // This is a client-only app. React server component boundaries do not apply.
        if (
          w.code === "MODULE_LEVEL_DIRECTIVE" &&
          w.message.includes("use client") &&
          w.message.includes("lucide-react")
        )
          return;
        warn(w);
      },
    },
  },
});
