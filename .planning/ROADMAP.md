# Roadmap: Personal Local AI System

## Milestones & Phases

### Phase 1: Environment & Hardware Verification [COMPLETED]
- [x] Check Windows 11 environment, CPU, RAM (16 GB verified).
- [x] Validate NVIDIA RTX 4050 Laptop GPU (6141 MiB VRAM), Driver 592.82, CUDA 13.1.
- [x] Verify internal SSD free space (117.5 GB free on C:\ drive).
- [x] Assess package manager & runtime prerequisites.

### Phase 2: Ollama Engine Installation & Service Configuration [COMPLETED]
- [x] Install native Ollama Windows binary (v0.40.16).
- [x] Configure `OLLAMA_MODELS` path (`C:\Users\Shubham\.ollama\models`).
- [x] Clean up and delete installer executable (`OllamaSetup.exe`).
- [x] Verify Ollama server daemon listening at `http://127.0.0.1:11434` with NVIDIA RTX 4050 (CUDA 13.1, 6.0 GiB VRAM) detected and active.

### Phase 3: Model Selection, Retrieval & GPU Benchmark [COMPLETED]
- [x] Review hardware-tailored model matrix (Qwen 2.5, Llama 3.2, DeepSeek-R1, Gemma 2, Phi 4).
- [x] Define VRAM footprints and token throughput benchmarks for RTX 4050 (6 GB).
- [x] Integrate one-click presets and pull endpoints into the WebUI manager.

### Phase 4: Google Drive 5 TB Cold Archive & Model Lifecycle Management [COMPLETED]
- [x] Guide setup of Google Drive for Desktop virtual drive or directory path.
- [x] Establish folder tree (`Google Drive/AI-Library/Models`, `Backups`, `Configurations`).
- [x] Develop and test `ai-model-manager.ps1` script for:
  - Archiving inactive models to Google Drive.
  - Restoring models from Google Drive to local SSD.
  - Listing models across SSD Hot storage and Drive Cold storage.
  - Cleaning SSD space safely without data loss.

### Phase 5: Native ChatGPT-Style WebUI Deployment & System Verification [COMPLETED]
- [x] Build standalone, zero-dependency browser client (`webui/index.html` & `webui/app.js`).
- [x] Implement multi-turn chat persistence in `localStorage` with session search, auto-titling, and deletion.
- [x] Add Prism.js syntax highlighting with language detection and floating "Copy Code" button.
- [x] Add DeepSeek-R1 `<think>` token parser for collapsible reasoning accordions.
- [x] Implement Model Manager modal with streaming download progress bars and one-click presets.
- [x] Implement Persona selector (General, Architect, Coder, Concise, Creative).
- [x] Implement inference settings sliders (Temperature, Top-P, Context Window).
- [x] Build resilient one-click launcher (`start-webui.ps1` & `start-webui.bat`) supporting Python HTTP server or native Windows .NET HttpListener.
