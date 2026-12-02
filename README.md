# Clyp — AI Video Creation Studio

Aplicativo desktop (Windows, instalador `.exe`) de produção audiovisual com inteligência artificial. O Clyp leva uma ideia, roteiro, imagem, áudio ou vídeo existente até um vídeo finalizado: planejamento, roteiro, geração de cenas, narração/dublagem, legendas, edição, montagem e renderização.

> **Status:** 🚧 Em desenvolvimento — análise do ambiente concluída, Fase 1 (Fundação) não iniciada. Detalhes em [PROJECT_STATUS.md](PROJECT_STATUS.md).

## Funcionalidades planejadas

- **Modos de criação:** texto → vídeo, imagem → vídeo, roteiro → vídeo, edição de vídeo existente (incl. cortes verticais de conteúdo longo), dublagem, narração e criação automática completa.
- **IA:** roteiros e planejamento de cenas (Ollama, Claude/OpenAI opcionais), imagens e vídeos (ComfyUI), transcrição e legendas (faster-whisper), narração e vozes pt-BR (TTS modular).
- **Edição:** cortes, transições, efeitos, trilha sonora, sincronização, ajustes de proporção/resolução e exportação via FFmpeg.
- **Editor manual:** preview, timeline com faixas de vídeo/áudio/legendas e regeneração individual de cenas.
- **Gestão:** projetos, uploads, histórico de gerações e tarefas com status, logs, cancelamento e reprocessamento.

## Arquitetura

```
┌──────────────── Clyp.exe (Electron) ────────────────┐
│  Interface: Next.js (export estático) + Tailwind     │
│        │ HTTP/SSE em 127.0.0.1 (porta dinâmica)      │
│  Backend: FastAPI empacotado (PyInstaller, sidecar)  │
│        ├── Worker de jobs (execução em série na GPU) │
│        └── AI Provider                               │
└────────┼────────────────────────────────────────────┘
         ├── Supabase (nuvem): Auth + Postgres — mesma conta em qualquer computador
         ├── Pasta local de mídia (configurável): vídeos, áudios, imagens
         └── Motores: Ollama · ComfyUI · Whisper · TTS · FFmpeg
                      (locais, em outro PC da rede, ou APIs externas)
```

| Camada | Tecnologia |
|---|---|
| Shell desktop | Electron + electron-builder (instalador NSIS, auto-update) |
| Interface | Next.js (`output: 'export'`), TypeScript, Tailwind CSS, tema escuro |
| Backend | Python, FastAPI, fila de jobs em Postgres + worker |
| Banco / Auth | Supabase (Auth + PostgreSQL) |
| IA | Camada AI Provider independente de fornecedor |
| Mídia | FFmpeg (NVENC quando houver GPU NVIDIA; CPU caso contrário) |

O Electron inicia o backend Python ao abrir e o encerra ao fechar. Chaves de API ficam só no backend; a interface usa apenas a anon key do Supabase.

## Perfis de hardware

O Clyp detecta o hardware ao abrir e ativa apenas o que a máquina suporta:

| Perfil | Exemplo | Local | Remoto / API |
|---|---|---|---|
| **GPU ≥ 12 GB** | RTX 3060 12 GB | LLM, imagem, vídeo, Whisper, TTS, FFmpeg NVENC | opcional |
| **Somente CPU** | PC sem NVIDIA | LLM pequeno, Whisper, TTS (Piper/Kokoro), FFmpeg | imagem e vídeo: ComfyUI/Ollama de outro PC na rede ou APIs externas |

Os motores rodam em Docker: ao abrir, o Clyp escolhe o perfil (`gpu` ou `cpu`) e sobe os containers sozinho; se o Docker Desktop não estiver instalado, o app oferece instalar. Cada motor tem um endereço configurável, então um PC sem GPU pode usar o ComfyUI/Ollama do PC com a RTX 3060 (ex.: `http://192.168.0.10:8188`).

## Estrutura de diretórios

```
desktop/      Electron (processo principal, preload, empacotamento)
frontend/     Next.js (interface)
backend/      FastAPI (api, core, providers, services, workers)
ai-engine/    comfyui/ workflows/ models/ voices/
storage/      projects/ uploads/ generated/ audio/ exports/   (configurável, fora do git)
database/     migrations SQL
scripts/      desenvolvimento, build e verificação de serviços
docs/
```

## Requisitos

**Para usar (instalador):** Windows 10/11 64-bit, 16 GB RAM (32 GB recomendado), internet para login. [Docker Desktop](https://www.docker.com/products/docker-desktop/) com WSL2 (para Ollama/ComfyUI). GPU NVIDIA é opcional; sem ela, imagem e vídeo dependem de um PC na rede ou de APIs.

**Para desenvolver:** Node.js 24+, Python 3.13 + [uv](https://docs.astral.sh/uv/), Git, FFmpeg, Docker Desktop e um projeto no [Supabase](https://supabase.com).

## Instalação (usuário final)

1. Instale o [Docker Desktop](https://www.docker.com/products/docker-desktop/) e abra-o uma vez.
2. Rode `Clyp Setup 0.1.0.exe` (gerado em `desktop/release/`). O instalador já traz o backend e o FFmpeg.
3. Abra o Clyp. Ele detecta o hardware, escolhe o perfil `gpu` ou `cpu` e sobe o Ollama no Docker.
4. Baixe um modelo de linguagem (uma vez):
   - PC com GPU: `docker exec clyp-ollama-gpu-1 ollama pull qwen3:8b`
   - PC sem GPU: `docker exec clyp-ollama-cpu-1 ollama pull qwen3:4b`
5. Para conectar o Supabase ou apontar para motores de outro PC, crie `%USERPROFILE%\Clyp\.env` a partir de [backend/.env.example](backend/.env.example) e reabra o app.

## Desenvolvimento

```powershell
# dependências (uma vez)
cd backend;  uv sync
cd ..\frontend; npm install
cd ..\desktop;  npm install

# configuração
copy backend\.env.example backend\.env    # preencha Supabase quando tiver

# motores de IA (Ollama :11434, Speaches :8001, ComfyUI :8188)
docker compose -p clyp --profile gpu up -d     # ou --profile cpu no PC sem NVIDIA

# modelos (uma vez; tamanhos aproximados)
docker exec clyp-ollama-gpu-1 ollama pull qwen3:8b                                        # 5,2 GB
curl -X POST http://127.0.0.1:8001/v1/models/deepdml/faster-whisper-large-v3-turbo-ct2   # 1,6 GB
curl -X POST http://127.0.0.1:8001/v1/models/speaches-ai/Kokoro-82M-v1.0-ONNX            # 0,3 GB
docker exec clyp-comfyui-1 sh -c "cd /root/ComfyUI/models/checkpoints && curl -fLO https://huggingface.co/stabilityai/stable-diffusion-xl-base-1.0/resolve/main/sd_xl_base_1.0.safetensors"  # 6,9 GB

# rodar em localhost: backend :8000 (auto-reload) + interface :3000 (hot reload)
.\scripts\dev.ps1        # depois abra http://localhost:3000

# verificar serviços (GPU, FFmpeg, Docker, Ollama, ComfyUI)
.\scripts\check-services.ps1

# testes do backend
cd backend; uv run pytest

# gerar instalador -> desktop\release\Clyp Setup <versão>.exe
.\scripts\build.ps1
```

### API do backend (porta dinâmica no app; 8000 ao rodar `uv run python run.py`)

| Rota | O que faz |
|---|---|
| `GET /api/health` | backend no ar |
| `GET /api/system/hardware` | CPU, RAM, GPUs e perfil `gpu`/`cpu` |
| `GET /api/system/services` | testa Ollama, ComfyUI, FFmpeg e Supabase de verdade |
| `POST /api/engines/up` · `down` · `GET status` | `docker compose` dos motores |
| `GET /api/llm/models` · `POST /api/llm/generate` | lista modelos e gera texto via AI Provider |
| `GET/POST/PATCH/DELETE /api/projects[/{id}]` · `/files` | projetos e arquivos locais (login obrigatório) |
| `POST /api/projects/{id}/ai/transcribe` · `speech` · `image` | legendas (Whisper), narração (TTS) e imagem (ComfyUI) |
| `GET/PATCH /api/settings` · `GET /api/settings/models` | configurações desta máquina e modelos instalados |
| `GET /api/jobs` | histórico de tarefas |
| `POST /api/projects/{id}/auto` | criação automática completa (roteiro → imagens → narração → legendas → montagem) |
| `GET/PUT /api/projects/{id}/timeline` | timeline do editor |
| `POST /api/projects/{id}/scenes/{scene}/regenerate` · `render` | regenerar uma cena · re-renderizar |
| `GET /api/projects/{id}/run` · `POST .../run/cancel` | acompanhar e cancelar a produção |

## Roadmap

1. **Fundação** — estrutura, Electron + Next.js + FastAPI sidecar, Supabase, conexão com Ollama, detecção de hardware, dashboard, build do instalador.
2. **Gerenciamento** — autenticação, projetos, uploads, armazenamento local, histórico.
3. **Inteligência artificial** — Ollama, ComfyUI, Whisper, TTS, camada AI Provider, motores remotos.
4. **Produção audiovisual** — roteiro, cenas, imagens, vídeos, narração, legendas, montagem, exportação.
5. **Editor profissional** — timeline, preview, edição manual, regeneração de cenas, ajustes de áudio.
