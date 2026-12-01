# Clyp — AI Video Creation Studio

Plataforma web local de produção audiovisual com inteligência artificial. O Clyp leva uma ideia, roteiro, imagem, áudio ou vídeo existente até um vídeo finalizado: planejamento, roteiro, geração de cenas, narração/dublagem, legendas, edição, montagem e renderização.

> **Status:** 🚧 Em desenvolvimento — análise do ambiente concluída, Fase 1 (Fundação) não iniciada. Detalhes em [PROJECT_STATUS.md](PROJECT_STATUS.md).

## Funcionalidades planejadas

- **Modos de criação:** texto → vídeo, imagem → vídeo, roteiro → vídeo, edição de vídeo existente (incl. cortes verticais de conteúdo longo), dublagem, narração e criação automática completa.
- **IA:** roteiros e planejamento de cenas (Ollama, Claude/OpenAI opcionais), imagens e vídeos (ComfyUI), transcrição e legendas (faster-whisper), narração e vozes pt-BR (TTS modular).
- **Edição:** cortes, transições, efeitos, trilha sonora, sincronização, ajustes de proporção/resolução e exportação via FFmpeg.
- **Editor manual:** preview, timeline com faixas de vídeo/áudio/legendas e regeneração individual de cenas.
- **Gestão:** projetos, uploads, histórico de gerações e tarefas com status, logs, cancelamento e reprocessamento.

## Arquitetura

```
Next.js (3000) ──JWT Supabase──▶ FastAPI (8000) ──▶ Worker de jobs (1 GPU, execução em série)
                                     ├── Supabase (Auth + Postgres): projetos, jobs, logs, settings
                                     ├── storage/ local: vídeos, áudios, imagens (não vai para o Supabase)
                                     └── AI Provider ──▶ Ollama · Claude · OpenAI · ComfyUI · Whisper · TTS · FFmpeg
```

| Camada | Tecnologia |
|---|---|
| Frontend | Next.js, TypeScript, Tailwind CSS (tema escuro) |
| Backend | Python, FastAPI, API REST, fila de jobs em Postgres + worker |
| Banco / Auth | Supabase (Auth + PostgreSQL) |
| IA | Camada AI Provider independente de fornecedor |
| Mídia | FFmpeg (NVENC) |

Chaves de API ficam apenas no backend (`.env`). O frontend usa somente a anon key do Supabase.

## Serviços locais

| Serviço | Endereço |
|---|---|
| Frontend | http://localhost:3000 |
| Backend | http://localhost:8000 |
| Ollama | http://localhost:11434 |
| ComfyUI | http://localhost:8188 |

## Estrutura de diretórios

```
frontend/     Next.js
backend/      FastAPI (api, core, providers, services, workers)
ai-engine/    comfyui/ workflows/ models/ voices/
storage/      projects/ uploads/ generated/ audio/ exports/   (configurável, fora do git)
database/     migrations SQL
scripts/      inicialização e verificação de serviços
docs/
```

## Requisitos

- Windows 11, GPU NVIDIA com ≥ 12 GB VRAM (testado: RTX 3060 12 GB), 32 GB RAM
- Node.js 24+, Python 3.13 + [uv](https://docs.astral.sh/uv/), Git
- [Ollama](https://ollama.com), [FFmpeg](https://ffmpeg.org), ComfyUI (Fase 3)
- Projeto no [Supabase](https://supabase.com)

## Instalação e execução

Instruções serão adicionadas ao final da Fase 1, junto com os scripts em `scripts/`.

## Roadmap

1. **Fundação** — estrutura, Next.js, FastAPI, Supabase, conexão com Ollama, dashboard, scripts.
2. **Gerenciamento** — autenticação, projetos, uploads, armazenamento local, histórico.
3. **Inteligência artificial** — Ollama, ComfyUI, Whisper, TTS, camada AI Provider.
4. **Produção audiovisual** — roteiro, cenas, imagens, vídeos, narração, legendas, montagem, exportação.
5. **Editor profissional** — timeline, preview, edição manual, regeneração de cenas, ajustes de áudio.
