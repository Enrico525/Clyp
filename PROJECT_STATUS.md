# PROJECT_STATUS — Clyp

Última atualização: 2026-12-01

## Fase atual

**Análise do ambiente concluída.** Fase 1 (Fundação) aguardando aprovação das decisões técnicas.

## Funcionalidades implementadas

- Nenhuma ainda (apenas documentação).

## Funcionalidades pendentes

- [ ] Fase 1 — Fundação
- [ ] Fase 2 — Gerenciamento
- [ ] Fase 3 — Inteligência artificial
- [ ] Fase 4 — Produção audiovisual
- [ ] Fase 5 — Editor profissional

## Diagnóstico do ambiente (2026-12-01)

| Item | Resultado |
|---|---|
| CPU | Intel i5-11400 (6C/12T) |
| RAM | 32 GB |
| GPU | RTX 3060, 12 GB VRAM, CUDA 13.4, compute 8.6, NVENC |
| Disco | C: 228 GB livres · D: 405 GB livres |
| Node / npm | v24.16 |
| Python / uv | 3.13.5 / 0.13 |
| Git / Docker | instalados (daemon do Docker não verificado) |
| Ollama | **não instalado** |
| FFmpeg | **não instalado** |
| ComfyUI | **não instalado** |
| Supabase CLI / gh | não instalados |

## Modelos compatíveis com 12 GB VRAM

| Função | Modelo | VRAM aprox. |
|---|---|---|
| LLM | `qwen3:8b` Q4 (alt.: `gemma3:12b` Q4) | 5–8 GB |
| Imagem | SDXL / FLUX.1-schnell GGUF Q4 | 7–10 GB |
| Vídeo | LTX-Video / Wan 2.2 TI2V-5B | 10–12 GB |
| Transcrição | faster-whisper `large-v3-turbo` int8 | 2–3 GB |
| TTS pt-BR | Kokoro + Piper (fallback) | < 2 GB / CPU |
| Clonagem de voz | XTTS-v2 (licença CPML, não comercial) | 3–4 GB |

Fora do alcance: HunyuanVideo, Wan 14B sem quantização pesada, LLMs > 14B.

## Decisões técnicas aprovadas

- **App desktop, não site (2026-12-01):** Electron + Next.js (export estático) + backend FastAPI empacotado com PyInstaller como sidecar. Instalador `.exe` via electron-builder. Motivo: instalar em outro computador. Electron escolhido em vez de Tauri (exige Rust/MSVC) e pywebview (sem auto-update).
- **Computador de destino sem GPU NVIDIA:** o app detecta o hardware e ativa perfis (GPU ≥ 12 GB / somente CPU). Sem GPU, imagem e vídeo usam motores remotos (outro PC na rede) ou APIs externas.
- **Supabase na nuvem:** necessário para a mesma conta funcionar em vários computadores.
- **Motores de IA em Docker nos dois PCs:** um `docker-compose.yml` com dois perfis:
  - `gpu` (PC com RTX 3060): Ollama + ComfyUI com GPU (WSL2 + NVIDIA Container Toolkit), expostos na rede local.
  - `cpu` (PC sem NVIDIA): Ollama na CPU com modelo pequeno (ex.: `qwen3:4b`) para roteiro e planejamento offline. Imagem e vídeo continuam vindo do PC com GPU ou de APIs externas — Docker não substitui a GPU.
  - **Os containers sobem automaticamente pelo app:** o `docker-compose.yml` vai embutido no instalador. Ao abrir, o Clyp detecta o hardware, escolhe o perfil (`gpu`/`cpu`) e roda `docker compose -p clyp --profile <perfil> up -d`, mostrando o progresso (o primeiro download de imagens leva alguns minutos).
  - **Docker Desktop não vai dentro do instalador:** precisa de admin, WSL2 e às vezes reiniciar o PC. Se não estiver instalado, o Clyp mostra uma tela de configuração com o botão "Instalar Docker" (`winget install Docker.DockerDesktop`, com confirmação do usuário) e retoma depois.
  - Licença do Docker Desktop: gratuita para uso pessoal e empresas pequenas; empresas maiores precisam de assinatura.

## Decisões técnicas (propostas, aguardando aprovação)

1. **Fila de jobs:** tabela `jobs` no Postgres + 1 worker com semáforo de GPU. Evita Redis no Windows; uma GPU não se beneficia de paralelismo.
2. **VRAM em série:** descarregar Ollama (`keep_alive: 0`) antes do ComfyUI e liberar ComfyUI (`/free`) depois.
3. **Arquivos de mídia** sempre locais na pasta configurável do app.
4. **Instalação:** FFmpeg embutido no instalador do Clyp; Ollama e ComfyUI via Docker (perfil `gpu` ou `cpu`). Nenhum modelo baixado automaticamente.
5. **Progresso em tempo real:** SSE do FastAPI.
6. **Segurança:** backend valida JWT do Supabase; service-role e chaves de API só no backend.
7. **Escopo:** o README anterior (ClipForge — cortes de vídeos longos) foi substituído pelo escopo completo do Clyp; cortes verticais viram um modo dentro de "edição de vídeo existente".

## Problemas conhecidos

- 12 GB de VRAM não comportam LLM e modelo de vídeo carregados ao mesmo tempo.
- Geração de vídeo local é lenta (minutos por clipe de 3–5 s).

## Próximos passos

1. Aprovar as decisões propostas.
2. Verificar Docker Desktop + WSL2 + acesso à GPU neste PC (`docker run --gpus all ... nvidia-smi`) e Docker Desktop no PC sem GPU.
3. Criar projeto no Supabase e preencher `.env`.
4. Implementar Fase 1.
