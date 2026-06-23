import { defineConfig } from "vite";

export default defineConfig({
  plugins: [],
  build: {
    lib: {
      entry: "src/bluesky-image-feed.jsx",
      formats: ["es"],
      fileName: () => "bluesky-image-feed.js",
    },
    rollupOptions: {
      output: {
        dir: "dist",
      },
    },
  },
  esbuild: {
    jsx: "automatic"
  }
});
