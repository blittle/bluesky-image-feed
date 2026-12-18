import { defineConfig, transformWithEsbuild, type Plugin } from "vite";

// Vite never strips whitespace from ES-format library builds (to keep
// /* @__PURE__ */ annotations for bundlers). This component is loaded directly
// in the browser as a single file, so fully minify the final chunk.
const minifyEsLib = (): Plugin => ({
  name: "minify-es-lib",
  apply: "build",
  enforce: "post",
  // generateBundle runs after Vite's own minify step, which would otherwise
  // re-print the chunk with whitespace.
  async generateBundle(_options, bundle) {
    for (const chunk of Object.values(bundle)) {
      if (chunk.type !== "chunk") continue;
      const result = await transformWithEsbuild(chunk.code, chunk.fileName, {
        minify: true,
        format: "esm",
        sourcemap: false,
      });
      chunk.code = result.code;
    }
  },
});

export default defineConfig({
  plugins: [minifyEsLib()],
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
