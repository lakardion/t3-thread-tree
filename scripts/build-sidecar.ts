/** Compiles the server into one binary: macOS arm64, or Windows x64 with the `windows` argument. */
import tailwind from "bun-plugin-tailwind";

const windows = process.argv[2] === "windows";

const result = await Bun.build({
  entrypoints: ["./src/server.ts", "./src/server/lineage-scan.ts"],
  root: ".",
  compile: windows
    ? { target: "bun-windows-x64", outfile: "dist/sidecar/server.exe" }
    : { target: "bun-darwin-arm64", outfile: "dist/sidecar/server" },
  /** Drops the dev-only Retouche overlay from the compiled app. */
  define: { "process.env.NODE_ENV": '"production"' },
  /** Keeps the names, so a stack in the crash log names the component. */
  minify: { whitespace: true, syntax: true, identifiers: false },
  plugins: [tailwind],
});

if (!result.success) {
  console.error(...result.logs);
  process.exit(1);
}
