# PROJECT_STATUS — Clyp

Última atualização: 2026-12-01

## Fase atual

**Fases 4 (Produção audiovisual) e 5 (Editor) implementadas e testadas em localhost** (2026-12-01). Fases 1–3 validadas neste PC; perfil `cpu` no outro PC ainda não testado. Executável só no final.

## VoiceStudio (voz mais natural e clonagem) — 2026-12-01

| Item | Testado? |
|---|---|
| VoiceStudio 0.5.8 (OmniVoice) no Docker, perfis `gpu`/`cpu`, porta 3900, chave por máquina gerada em `%USERPROFILE%\Clyp\.env` | ✅ perfil `gpu` |
| Comparação com Kokoro (mesmo texto pt-BR): usuário preferiu o VoiceStudio. 1ª geração 101 s (carrega modelo), depois 2,3 s; ~2,4 GB de VRAM | ✅ |
| Escolha do motor de voz em Configurações (Kokoro/Piper ou VoiceStudio); narração, pipeline e editor usam o escolhido | ✅ seleção e lista de vozes; narração bloqueada até aceitar a licença (ver abaixo) |
| Clonagem: envio de 5–20 s de fala + declaração de consentimento ("minha voz" / "tenho autorização") → perfil de voz | código pronto, aguardando gravação do usuário |
| Liberação de VRAM entre motores: antes da imagem descarrega LLM e VoiceStudio; antes da voz libera o ComfyUI | ✅ (sem isso o VoiceStudio travou 15 min) |
| Erro de licença não aceita vira mensagem clara com o caminho para aceitar | ✅ |

**Licença:** o modelo OmniVoice é **CC-BY-NC (não comercial)** + termos Higgs Audio 2 / Meta Llama 3; o tokenizer não declara licença. O usuário aceitou os termos no Model Catalogue. O app VoiceStudio é AGPL-3.0 (usado sem modificação, em container separado). Para uso comercial, voltar ao Kokoro/Piper.

## Funcionalidades implementadas (Fase 5 — Editor)

| Item | Testado? |
|---|---|
| Editor (`/editor/?id=`): preview do último render, timeline com faixas Vídeo / Narração / Legendas / Trilha | ✅ |
| Inspetor da cena: narração, prompt da imagem, movimento (zoom/pan/parada), duração mínima, mover ←/→, remover, adicionar cena | ✅ edição de prompt, movimento e narração salvas |
| Regenerar só a imagem ou só a narração de uma cena | ✅ imagem da cena 1 trocada sem mexer no resto |
| Editar a narração descarta o áudio antigo; Renderizar gera só o que falta e remonta | ✅ ver abaixo |
| Configurações do vídeo: título, transição (fusão/corte), duração da transição, trilha sonora (arquivo do projeto) e volumes, legendas on/off | ✅ salvar; trilha sonora não testada (nenhuma música enviada) |
| Painel de progresso com etapa, %, logs e erro; Cancelar; Reprocessar após falha (mantém o que já foi gerado) | ✅ progresso; ✅ cancelar (job `cancelled` em 3 s, imagem anterior preservada); reprocessar não exercitado (nenhuma falha ocorreu) |
| Re-render após edições | ✅ 19,2 s: nova imagem na cena 1, panorâmica na cena 2, narração nova da cena 3 gerada só para ela, legenda nova queimada |

## Funcionalidades implementadas (Fase 4 — Produção)

| Item | Testado? |
|---|---|
| `timeline.json` por projeto: fonte da verdade (cenas, mídias, transição, trilha, legendas, último render) | ✅ |
| Planejador: LLM (`qwen3:8b`, saída estruturada por JSON Schema) → título + cenas com narração pt-BR e prompt visual em inglês | ✅ |
| Pipeline em segundo plano: roteiro → imagens (SDXL) → narração (Kokoro) → montagem; job com progresso e logs no Supabase | ✅ |
| Duração de cada cena = narração medida (ffprobe) + 0,5 s, com mínimo por cena | ✅ |
| Montagem FFmpeg: Ken Burns (zoompan), fusão entre cenas (xfade/acrossfade), legendas queimadas (libass), trilha opcional, NVENC com fallback para libx264 | ✅ |
| Tela "Criar vídeo": pedido + duração + formato + voz → cria projeto e abre o editor acompanhando | ✅ pedido "história do Império Romano", 20 s, 9:16 → 3 cenas, MP4 1080×1920 30 fps de 22,2 s com legendas sincronizadas |
| Legendas a partir do texto conhecido da narração, distribuídas pelo tamanho de cada trecho dentro da fala da cena | ✅ |

## Funcionalidades implementadas (Fase 3)

| Item | Testado? |
|---|---|
| Camada AI Provider com contratos `LLMProvider`, `STTProvider`, `TTSProvider`, `ImageProvider` e registro único | ✅ |
| Speaches no Docker (perfis `gpu`/`cpu`, porta 8001): Whisper + Kokoro + Piper | ✅ perfil `gpu` |
| Modelos de voz: `deepdml/faster-whisper-large-v3-turbo-ct2`, `speaches-ai/Kokoro-82M-v1.0-ONNX` (vozes pt-BR `pf_dora`, `pm_alex`, `pm_santa`), `speaches-ai/piper-pt_BR-faber-medium` | ✅ instalados (2,0 GB) |
| Narração: texto → WAV em `audio/`, vira tarefa `tts` | ✅ pela interface, `pf_dora`, 4,6 s |
| Transcrição: vídeo/áudio → FFmpeg (WAV 16 kHz) → Whisper → `.srt`, `.vtt`, `.txt` em `generated/` | ✅ ida e volta com a própria narração, 4,9 s; texto correto exceto "Clip" e "coda" |
| ComfyUI no Docker (só perfil `gpu`, porta 8188) + workflow txt2img SDXL (`sd_xl_base_1.0`, 6,9 GB) | ✅ imagem 768×1344 (projeto 9:16) gerada pela interface em 43,5 s (primeira vez, inclui carregar o modelo) |
| Antes de gerar imagem, descarrega o LLM do Ollama e libera o ComfyUI depois (12 GB de VRAM) | ✅ VRAM volta ao normal após a geração |
| Preview autenticado de imagem/áudio/vídeo na página do projeto | ✅ imagem e áudio; vídeo não testado |
| Tela de Configurações: endereços dos motores, pasta de armazenamento e modelos padrão (lista o que está instalado em cada motor) | ✅ salvar/reverter testado; grava `%USERPROFILE%\Clyp\machine.json` |
| Testes: SRT/VTT, bloqueio de caminho em arquivos, montagem do workflow | ✅ `pytest` 8/8 |

## Funcionalidades implementadas (Fase 2)

| Item | Testado? |
|---|---|
| Projeto Supabase `clyp` (sa-east-1, US$ 0/mês) + schema `0001_init.sql` com RLS | ✅ aplicado; advisor de segurança sem alertas |
| Cadastro/login por email e senha (Supabase Auth) | ✅ conta real criada, email confirmado, login feito no site |
| Backend valida JWT localmente (JWKS ES256, `leeway` 120 s) | ✅ sem token → 401; token forjado → 401; token real → 200 |
| Acesso ao banco com o token do usuário (PostgREST + RLS, sem service_role) | ✅ |
| Projetos: criar, listar, abrir, renomear (só API), excluir com confirmação | ✅ pela interface; excluir apagou o registro e a pasta local. Renomear não tem tela nem teste |
| Upload de arquivos para `<storage>/projects/<id>/uploads` (tipo e tamanho validados) | ✅ PNG aceito pela interface, `.exe` recusado com mensagem |
| Histórico de tarefas (`jobs`): cada geração do LLM vira tarefa com status, duração, máquina e erro | ✅ geração pelo dashboard gravou `llm / concluído / 85 s / PC` e apareceu em "Atividade recente" |
| Telas: login, dashboard (projetos e atividade recentes), projetos, detalhe do projeto | ✅ |
| `scripts/dev.ps1` para o fluxo só-web (backend com reload + `next dev`) | escrito; os mesmos comandos foram rodados à mão, o script em si não |

## Funcionalidades implementadas (Fase 1)

| Item | Testado? |
|---|---|
| Backend FastAPI: health, hardware, serviços, motores, LLM (`backend/app`) | ✅ endpoints chamados de verdade; `pytest` 2/2 |
| Detecção de hardware + perfil `gpu`/`cpu` | ✅ RTX 3060 → `gpu`; parser e regra cobertos por teste |
| Health check real de Ollama, ComfyUI, FFmpeg, Supabase | ✅ (Ollama/ComfyUI offline, FFmpeg online, Supabase não configurado) |
| AI Provider: interface `LLMProvider` + `OllamaProvider` + registro | ✅ `qwen3:8b` gerou texto via `POST /api/llm/generate` (100% GPU, 5,6 GB VRAM; ~83 s na primeira chamada, que inclui carregar o modelo) |
| `docker-compose.yml` com perfis `gpu`/`cpu` (Ollama 0.40.19) | ✅ perfil `gpu`: container enxerga a RTX 3060 (CUDA 13.4). Perfil `cpu` não testado |
| Subida automática dos motores ao abrir o app | ✅ `engines.up('gpu')` baixou a imagem e subiu o container |
| Dashboard Next.js (tema escuro, export estático) | ✅ renderizado e conferido no navegador; lint e tsc limpos |
| App Electron: backend em porta dinâmica, protocolo `app://`, encerra o backend ao fechar | ✅ dev e empacotado |
| Instalador `Clyp Setup 0.1.0.exe` (~257 MB) com backend PyInstaller + FFmpeg | ✅ gerado; versão desempacotada testada. Instalação via setup em outro PC não testada |
| Schema Supabase (`database/migrations/0001_init.sql`) com RLS | ✅ aplicado na Fase 2 |
| Logs estruturados JSON, `.env.example`, `.gitignore` | ✅ |
| Scripts: `dev.ps1`, `build.ps1`, `check-services.ps1` | ✅ `build.ps1` e `check-services.ps1` executados; `dev.ps1` não |

## Funcionalidades pendentes

- [x] Fase 1 — Fundação (falta validar perfil `cpu` no outro PC)
- [x] Fase 2 — Gerenciamento
- [x] Fase 3 — Inteligência artificial (provedores externos Claude/OpenAI ficaram para quando forem necessários)
- [x] Fase 4 — Produção audiovisual (vídeo por IA image-to-video ainda não: cenas usam imagem + movimento)
- [x] Fase 5 — Editor profissional
- [ ] Executável final (instalador com tudo das fases 2–5) e teste no PC sem GPU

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
- **Desenvolvimento em localhost, executável só no final (2026-12-01):** as fases são construídas e testadas como site (`next dev` em :3000 + backend em :8000). O instalador `.exe` é gerado de uma vez quando as fases estiverem prontas. O Clyp 0.1 instalado neste PC fica desatualizado até lá.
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

- VoiceStudio guarda licenças e perfis em `/root/.omnivoice`; isso só passou a ficar num volume (`clyp-voicestudio-state`) depois que uma recriação do container apagou o aceite. Em cada máquina nova a licença precisa ser aceita uma vez em http://localhost:3900.
- Imagem `voicestudio:stable` sem versão fixa; fixar o digest quando estabilizar.

- **Sem geração de vídeo por IA (image-to-video).** As cenas são imagens com movimento (Ken Burns). Modelos como LTX-Video ou Wan 2.2 5B cabem em 12 GB, mas exigem ~15–25 GB de download e vários minutos por clipe; precisa de aprovação antes de baixar.
- Sem trilha sonora gerada por IA: a trilha é um arquivo de áudio enviado ao projeto.
- Cancelar interrompe o ComfyUI na hora, mas um FFmpeg em andamento termina o clipe atual antes de parar.
- A execução em segundo plano vive no processo do backend: reiniciar o backend no meio perde o acompanhamento (o reprocessar retoma do que já foi salvo na timeline).
- Cada render gera um novo arquivo em `exports/` (versões antigas ficam até serem apagadas).
- Legendas seguem a proporção do texto dentro de cada fala, não o tempo exato de cada palavra.

- Imagens `speaches:latest-*` não têm tag versionada nos docs; fixar o digest quando estabilizar.
- A lista de vozes vem do registro do Speaches (lenta, alguns segundos) e é a do modelo TTS salvo; ao trocar de modelo, salve para a lista atualizar.
- ComfyUI usa polling de `/history` (1 s); progresso por etapa fica para a Fase 4 (WebSocket).
- Provedores externos (Claude, OpenAI) ainda não implementados; o registro de provedores já aceita adicioná-los.

- **Relógio deste PC está ~40 s atrasado.** O backend tolera até 2 min; sincronize em Configurações > Hora > "Sincronizar agora".
- O link de confirmação de email volta para `localhost:3000`; no executável final isso precisa apontar para uma página que funcione sem o servidor de dev.
- Arquivos só existem no PC onde foram enviados; outro PC vê o projeto, mas não os arquivos.
- Ainda não há preview/download de arquivo, exclusão de arquivo individual nem tela para renomear projeto.
- O Clyp 0.1 instalado em `AppData\Local\Programs\Clyp` está desatualizado (sem login) até o executável final.

- **Docker Desktop não inicia por linha de comando nesta máquina** (`docker desktop start` expira); precisa ser aberto manualmente. Ele também se atualizou sozinho (29.4 → 29.10) e parou no meio de um download; o app precisa tolerar o Docker sumir e voltar.
- Primeira geração demora (~80 s) porque carrega o modelo na VRAM; as seguintes são mais rápidas enquanto o modelo fica carregado (`OLLAMA_KEEP_ALIVE=5m`).
- Instalador sem assinatura de código: o Windows SmartScreen vai avisar na instalação.
- O app ainda não baixa modelos sozinho (de propósito): o `ollama pull` é manual.
- Se o backend morrer com o app aberto, o dashboard mostra o erro mas não reinicia o backend.

- 12 GB de VRAM não comportam LLM e modelo de vídeo carregados ao mesmo tempo.
- Geração de vídeo local é lenta (minutos por clipe de 3–5 s).

## Próximos passos

1. ~~Validar GPU no Docker e geração com Ollama~~ ✅ feito em 2026-12-01.
2. Instalar o `Clyp Setup` no PC sem GPU e validar perfil `cpu`.
3. Criar projeto no Supabase, preencher `.env` e aplicar `0001_init.sql`.
4. Só então: Fase 2.
