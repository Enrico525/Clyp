# PROJECT_STATUS — Clyp

Última atualização: 2026-12-01

## Fase atual

**Fase 1 (Fundação) implementada**, validação pendente só no que depende do Docker (daemon não iniciou nesta máquina durante os testes).

## Funcionalidades implementadas (Fase 1)

| Item | Testado? |
|---|---|
| Backend FastAPI: health, hardware, serviços, motores, LLM (`backend/app`) | ✅ endpoints chamados de verdade; `pytest` 2/2 |
| Detecção de hardware + perfil `gpu`/`cpu` | ✅ RTX 3060 → `gpu`; parser e regra cobertos por teste |
| Health check real de Ollama, ComfyUI, FFmpeg, Supabase | ✅ (Ollama/ComfyUI offline, FFmpeg online, Supabase não configurado) |
| AI Provider: interface `LLMProvider` + `OllamaProvider` + registro | ⚠️ código pronto; geração não testada (Ollama não está rodando) |
| `docker-compose.yml` com perfis `gpu`/`cpu` (Ollama) | ⚠️ não testado (Docker parado) |
| Subida automática dos motores ao abrir o app | ✅ chamada feita; falha reportada corretamente porque o Docker estava parado |
| Dashboard Next.js (tema escuro, export estático) | ✅ renderizado e conferido no navegador; lint e tsc limpos |
| App Electron: backend em porta dinâmica, protocolo `app://`, encerra o backend ao fechar | ✅ dev e empacotado |
| Instalador `Clyp Setup 0.1.0.exe` (~257 MB) com backend PyInstaller + FFmpeg | ✅ gerado; versão desempacotada testada. Instalação via setup em outro PC não testada |
| Schema Supabase (`database/migrations/0001_init.sql`) com RLS | ⚠️ escrito, não aplicado (sem projeto Supabase) |
| Logs estruturados JSON, `.env.example`, `.gitignore` | ✅ |
| Scripts: `dev.ps1`, `build.ps1`, `check-services.ps1` | ✅ `build.ps1` e `check-services.ps1` executados; `dev.ps1` não |

## Funcionalidades pendentes

- [x] Fase 1 — Fundação (falta validar Docker + Ollama)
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

- **Docker Desktop não inicia por linha de comando nesta máquina** (`docker desktop start` expira). Precisa ser aberto manualmente; pode haver termos/login pendentes na primeira execução.
- Imagem `ollama/ollama:latest` não está fixada em versão; fixar depois do primeiro pull que funcionar.
- Instalador sem assinatura de código: o Windows SmartScreen vai avisar na instalação.
- O app ainda não baixa modelos sozinho (de propósito): o `ollama pull` é manual.
- Se o backend morrer com o app aberto, o dashboard mostra o erro mas não reinicia o backend.

- 12 GB de VRAM não comportam LLM e modelo de vídeo carregados ao mesmo tempo.
- Geração de vídeo local é lenta (minutos por clipe de 3–5 s).

## Próximos passos

1. Abrir o Docker Desktop e validar GPU no container: `docker run --rm --gpus all nvidia/cuda:12.6.3-base-ubuntu24.04 nvidia-smi`.
2. Abrir o Clyp, confirmar Ollama online, `ollama pull qwen3:8b` e testar o card "Teste do LLM".
3. Instalar o `Clyp Setup` no PC sem GPU e validar perfil `cpu`.
4. Criar projeto no Supabase, preencher `.env` e aplicar `0001_init.sql`.
5. Só então: Fase 2.
