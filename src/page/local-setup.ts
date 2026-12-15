/** The prompt for the thread that sets up the Local model on macOS. `origin` is the app's own origin. */
export const setupPrompt = (origin: string) => `Set up the Local model for the t3-thread-tree app on this machine.

1. Stop and report if this machine is not macOS on Apple silicon, or if Homebrew is missing. Do not install Homebrew.
2. Install the Ollama app build: brew install --cask ollama-app. Do not use the formula "brew install ollama". It has no XGrammar, so every schema call fails with HTTP 501 "structured output is unavailable".
3. Start Ollama. Pull the model: ollama pull qwen3.5:4b-nvfp4. It needs about 4.2 GB of RAM when loaded.
4. Check that GET http://localhost:11434/v1/models lists qwen3.5:4b-nvfp4. Then send one POST http://localhost:11434/v1/chat/completions call with a strict json_schema response_format. Check that it returns valid JSON.
5. Save the config: PUT ${origin}/local-model with Content-Type: application/json and the body { "baseUrl": "http://localhost:11434/v1", "model": "qwen3.5:4b-nvfp4" }. If the PUT fails, report that JSON body so the user can paste the values into Settings > Local model.

Report what you did. Stop at the first failure and report the error.`;

/** The prompt for the thread that sets up the Local model on Windows. `origin` is the app's own origin. */
export const windowsSetupPrompt = (
  origin: string,
) => String.raw`Set up the Local model for the t3-thread-tree app on this machine.

1. Stop and report if this machine is not Windows x64.
2. If http://localhost:11434/v1/models answers, Ollama is there: go to step 4. If Ollama is installed (%LOCALAPPDATA%\Programs\Ollama\ollama.exe) but does not answer, start "ollama app.exe" in that folder and go to step 3. If it is not installed, download https://github.com/ollama/ollama/releases/latest/download/OllamaSetup.exe and run it with /VERYSILENT /NORESTART /SUPPRESSMSGBOXES. It needs no admin.
3. Wait up to 60 s for http://localhost:11434/v1/models to answer. After a new install, start "ollama app.exe" if nothing answers, and wait again. Stop and report if it still does not answer.
4. Pull the model: ollama pull qwen3.5:4b-q4_K_M. It is a 3.3 GB download. If this terminal does not find ollama, use the full path from step 2. Do not use an nvfp4 or mlx tag: it does not run on a normal Windows install.
5. Check that GET http://localhost:11434/v1/models lists qwen3.5:4b-q4_K_M. Then send one POST http://localhost:11434/v1/chat/completions call with a strict json_schema response_format. Check that it returns valid JSON.
6. Save the config: PUT ${origin}/local-model with Content-Type: application/json and the body { "baseUrl": "http://localhost:11434/v1", "model": "qwen3.5:4b-q4_K_M" }. If the PUT fails, report that JSON body so the user can paste the values into Settings > Local model.

Report what you did. Stop at the first failure and report the error.`;
