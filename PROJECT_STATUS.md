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

## Decisões técnicas (propostas, aguardando aprovação)

1. **Fila de jobs:** tabela `jobs` no Postgres + 1 worker com semáforo de GPU. Evita Redis no Windows; uma GPU não se beneficia de paralelismo.
2. **VRAM em série:** descarregar Ollama (`keep_alive: 0`) antes do ComfyUI e liberar ComfyUI (`/free`) depois.
3. **Supabase na nuvem** para Auth + Postgres; arquivos de mídia sempre locais em `storage/`.
4. **Instalação:** Ollama e FFmpeg via `winget`; ComfyUI portable na Fase 3. Nenhum modelo baixado automaticamente.
5. **Progresso em tempo real:** SSE do FastAPI.
6. **Segurança:** backend valida JWT do Supabase; service-role e chaves de API só no backend.
7. **Escopo:** o README anterior (ClipForge — cortes de vídeos longos) foi substituído pelo escopo completo do Clyp; cortes verticais viram um modo dentro de "edição de vídeo existente".

## Problemas conhecidos

- 12 GB de VRAM não comportam LLM e modelo de vídeo carregados ao mesmo tempo.
- Geração de vídeo local é lenta (minutos por clipe de 3–5 s).

## Próximos passos

1. Aprovar as decisões acima.
2. Instalar Ollama e FFmpeg.
3. Criar projeto no Supabase e preencher `.env`.
4. Implementar Fase 1.
