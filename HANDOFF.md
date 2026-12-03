# HANDOFF — meeting-ai

마지막 갱신: 2026-12-03 밤 (집 PC)

## 현재 상태

- 운영 주소: https://meeting-ai-seven.vercel.app (Vercel, `main`에 push하면 자동으로 운영 배포됨)
- `main` = 운영에 올라간 코드 (`a6ccfe9`)
- `fix/stt-credit-fallback` 브랜치에 아래 두 묶음이 올라가 있음. **아직 운영에 반영 안 됨** — 주인님 확인 후 `main`에 합치면 배포된다.
  1. STT 실패 처리(크레딧 소진 시 기기 내장 인식으로 넘어감) + KV 빠른 포기
  2. AI를 Claude로 보내는 연결(`/api/anthropic`)

## 2026-12-03 밤 — AI를 Claude API로 (주인님 "클로드 api로 해봐줘")

**되는 것 / 안 되는 것**

- Claude는 음성 입력을 받지 않는다(모델 기능 조회: 이미지·PDF 입력만 있음, 공식 기능 목록에도 음성 없음).
  → **받아쓰기(STT)는 Claude로 못 바꾼다.** STT·화자 분리(`/api/diarize`)는 계속 OpenAI 키를 쓴다.
- **AI 분석·채팅·제목/태그·문장 교정·최종 회의록은 Claude로 간다.** 서버에 `ANTHROPIC_API_KEY`가 있으면
  페이지가 스스로 Claude로 바꾸고, 없으면 지금처럼 OpenAI로 간다(키만 넣고 빼면 됨, 코드 수정 불필요).

**구조**

- `api/anthropic.js` — 서버 창구. 공식 SDK(`@anthropic-ai/sdk`)로 호출. `GET`은 키 유무만 알려 주고,
  `POST`는 허용 모델·필드만 통과시키고 등급별 출력 상한(16K/32K/64K)을 건다. 페이지가 떠나면 생성을 멈춘다.
  요청 제한은 OpenAI 창구와 같은 KV 카운터를 쓰되, **KV가 없거나 죽어 있으면 메모리로 센다**
  (IP당 시간당 가벼운 300 / 보통 60 / 무거운 20회 — 인스턴스별이라 KV보다 약한 임시 방어선).
- `anthropic-adapter.js` — 앱의 Gemini 모양 요청을 Claude 모양으로, 응답을 다시 Gemini 모양으로.
- `models.js` — 등급별 모델: 가벼운 일 `claude-haiku-5-5` / 설정 대화 `claude-sonnet-5-5` / 회의록·문서 `claude-opus-5-5`.
  바꾸려면 `ANTHROPIC` 표 한 줄만 고치면 된다.
- `gemini-api.js` — 페이지 로드 때 `/api/anthropic`에 키가 있는지 물어보고 있으면 제공자를 `anthropic`으로.
  (`settings.js`가 시작할 때 `openai`로 못 박던 줄은 지웠다.)
- 생각 깊이(effort)는 가벼운·보통 등급 `low`, 무거운 등급 `medium`. temperature는 보내지 않는다(이 모델들이 거절함).
- Sonnet·Opus 요청에는 거절 시 대체 모델로 다시 돌리는 옵션(`fallbacks: "default"`, 베타)을 켰다. Haiku에는 없다.

**검증 (받은 키로 로컬 서버 + 모바일 모드 브라우저)**

- 실제 앱 함수로 확인: 실시간 분석(Haiku, 3.8초, 스트리밍), 제목·태그 JSON(1.1초), 문장 교정 JSON(1.3초),
  채팅 도구 호출 → 이어 답하기(2.6초), 최종 회의록(Opus, 18.8초, 스트리밍). 요청은 전부 `POST /api/anthropic 200`.
- 테스트 35개 추가(전체 511개 통과), 린트 오류 0.
- 운영(Vercel)에서는 아직 확인 못 함 — 키를 운영 환경변수에 넣고 배포해야 한다.

**키 보관**: 받은 키는 `.env.local`(git 제외)에만 있다. 저장소·코드·로그에 넣지 않았다.

## 2026-12-03 "모바일에서 STT가 처음부터 안 됨" 조사 결과

모바일 모드 브라우저(안드로이드 크롬 UA, 가짜 마이크)로 운영 사이트를 실제로 돌려 확인했다.

1. **진짜 원인 — 서버 OpenAI 계정 크레딧 소진.** 마이크·오디오·소켓은 정상이고 서버도 말소리를 감지하지만,
   문장마다 `conversation.item.input_audio_transcription.failed`
   (`insufficient_quota` / `credit_balance_exhausted`)가 돌아온다. 앱에 이 이벤트 처리가 없어서
   화면은 "음성을 인식하고 있습니다…"에서 멈춰 있었다. 기기와 무관하게 서버 키를 쓰는 모든 접속이 같다.
   AI 분석(`/api/openai`)도 같은 키를 쓴다.
2. **녹음 시작이 약 5초 늦음 — KV(요청 제한 저장소)에 닿지 못함.** Vercel 로그에
   `[rate-limit] KV error, failing open: fetch failed`. 기본 클라이언트가 5번 재시도(약 4.3초)한 뒤에야
   포기해서 `POST /api/realtime-token`이 매번 4.8초 걸렸다. 요청 제한도 실제로는 걸리지 않고 있다.
3. **Supabase 주소가 없어짐.** `redfpvmnvqzlkpasjuax.supabase.co`가 DNS에서 사라짐(NXDOMAIN) →
   로그인·동기화 불가, 페이지가 몇 초마다 재접속을 시도한다. (이번에는 손대지 않음)

지난 두 커밋(`3ebb2f2`, `a6ccfe9`)의 AudioContext/AudioWorklet 수정은 이 원인과 무관했다.

### 그때 고친 것

- `stt-cloud.js`: 받아쓰기 실패 이벤트 처리. 크레딧 소진이면 즉시, 그 밖의 실패는 3번 연속이면
  안내창을 띄우고 `cloud-unavailable`로 엔진을 넘긴다.
- `stt.js` / `gemini-api.js`: `cloud-unavailable`이면 그 페이지에서는 클라우드 엔진을 고르지 않는다
  (새로고침하면 다시 시도 → 충전 후 자동 복귀). 안 쓰는 AudioContext를 열어 둔 채 두던 것도 닫는다.
- `meeting-session.js`: 위 경우 기다림 없이 기기 내장 음성 인식으로 재시작. 휴대폰에서는 녹음기가
  쥐고 있던 마이크를 먼저 놓는다(안드로이드는 내장 인식과 마이크를 같이 못 씀).
- `status-panel.js` / `i18n.js`: 상태 칩에 경고, 안내 문구(한/영).
- `api/_kv.js` + `api/*.js`: KV 요청은 빠르게 포기(재시도 1번, 1.5초 상한)하고 실패하면 1분간 건너뜀.
  죽은 저장소 기준 4370ms → 105ms(첫 요청) / 0ms(이후).

## 남은 일

- [ ] **주인님 확인 후 운영 반영** (두 단계, 둘 다 운영에 영향):
      ① Vercel 운영 환경변수에 `ANTHROPIC_API_KEY` 넣기 ② `fix/stt-credit-fallback` → `main` 합치기(자동 배포).
      배포 뒤 운영 주소에서 `GET /api/anthropic` → `{"configured":true}`와 분석 한 번을 확인한다.
- [ ] **주인님: 대화창에 붙여 넣은 Claude 키는 시험이 끝나면 새로 발급**해서 바꾸기를 권함(대화 기록에 남아 있음).
- [ ] **주인님: Claude Console에서 월 사용 한도(spend limit) 걸기** — 창구가 공개 주소라 요청 제한만으로는
      악의적 호출을 다 막지 못한다. 한도가 마지막 안전판이다.
- [ ] **주인님: OpenAI 크레딧 충전** — https://platform.openai.com/settings/organization/billing
      (충전 전까지 고정확도 STT·화자 분리는 안 됨. 웹은 기기 내장 인식으로 넘어가고, AI는 Claude로 해결됨)
- [ ] KV 저장소 살리기(Upstash Redis 새로 연결 후 `KV_REST_API_URL`/`KV_REST_API_TOKEN` 교체).
      그때까지 토큰 발급·AI 창구(OpenAI·Claude 모두)에 요청 제한이 없다.
- [ ] Supabase 프로젝트 복구 또는 동기화 기능 끄기
- [ ] 안드로이드 앱(APK): 네이티브 서비스도 받아쓰기 실패를 조용히 버린다
      (`RealtimeTranscriber.java`의 `…transcription.failed`). 페이지로 경고를 올리도록 고치고 APK 재빌드 필요.
- [ ] 실제 휴대폰에서 확인(아이폰 사파리는 실기기로만 검증 가능): 기기 내장 인식으로 글자가 실제로 찍히는지,
      충전 후 고정확도 STT가 되는지.

## 재현·검증 방법

- 모바일 모드 + 가짜 마이크: Playwright Chromium에 `--use-fake-device-for-media-stream
  --use-file-for-fake-audio-capture=<wav>`를 주고 안드로이드 기기 설정으로 사이트를 열어 `#btnLauncherRecord`를 탭한다.
  `localStorage['meeting-ai-stt-debug']='1'`이면 엔진 선택·실패 사유가 콘솔에 찍힌다.
- Claude 연결: `.env.local`에 `ANTHROPIC_API_KEY`를 두고 `npm run dev` → `http://localhost:3000`.
  브라우저 콘솔에서 `(await import('/gemini-api.js')).getProvider()`가 `anthropic`이면 연결된 것이다.
