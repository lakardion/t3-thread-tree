import { expect, test } from "bun:test";

import { setupPrompt, windowsSetupPrompt } from "../src/page/local-setup.ts";

test("the prompt names the app build, the model, the schema check and the save call", () => {
  const p = setupPrompt("http://127.0.0.1:4773");
  expect(p).toContain("brew install --cask ollama-app");
  expect(p).toContain("qwen3.5:4b-nvfp4");
  expect(p).toContain("json_schema");
  expect(p).toContain("PUT http://127.0.0.1:4773/local-model");
});

test("the Windows prompt names the installer, the model, the schema check and the save call", () => {
  const p = windowsSetupPrompt("http://127.0.0.1:4773");
  expect(p).toContain("Windows x64");
  expect(p).toContain("OllamaSetup.exe");
  expect(p).toContain("/VERYSILENT /NORESTART /SUPPRESSMSGBOXES");
  expect(p).toContain(String.raw`%LOCALAPPDATA%\Programs\Ollama\ollama.exe`);
  expect(p).toContain("ollama pull qwen3.5:4b-q4_K_M");
  expect(p).toContain("json_schema");
  expect(p).toContain("PUT http://127.0.0.1:4773/local-model");
  expect(p).toContain('{ "baseUrl": "http://localhost:11434/v1", "model": "qwen3.5:4b-q4_K_M" }');
  expect(p).not.toContain("brew");
});
