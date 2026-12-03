# HANDOFF — meeting-ai

마지막 갱신: 2026-12-03 (집 PC)

## 현재 상태

- 운영 주소: https://meeting-ai-seven.vercel.app (Vercel, `main`에 push하면 자동으로 운영 배포됨)
- `main` = 운영에 올라간 코드 (`a6ccfe9`)
- `fix/stt-credit-fallback` 브랜치에 아래 수정이 올라가 있음. **아직 운영에 반영 안 됨** — 주인님 확인 후 `main`에 합치면 배포된다.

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

## 이번에 고친 것 (`fix/stt-credit-fallback`)

- `stt-cloud.js`: 받아쓰기 실패 이벤트 처리. 크레딧 소진이면 즉시, 그 밖의 실패는 3번 연속이면
  안내창을 띄우고 `cloud-unavailable`로 엔진을 넘긴다.
- `stt.js` / `gemini-api.js`: `cloud-unavailable`이면 그 페이지에서는 클라우드 엔진을 고르지 않는다
  (새로고침하면 다시 시도 → 충전 후 자동 복귀). 안 쓰는 AudioContext를 열어 둔 채 두던 것도 닫는다.
- `meeting-session.js`: 위 경우 기다림 없이 기기 내장 음성 인식으로 재시작. 휴대폰에서는 녹음기가
  쥐고 있던 마이크를 먼저 놓는다(안드로이드는 내장 인식과 마이크를 같이 못 씀).
- `status-panel.js` / `i18n.js`: 상태 칩에 경고, 안내 문구(한/영).
- `api/_kv.js` + `api/*.js`: KV 요청은 빠르게 포기(재시도 1번, 1.5초 상한)하고 실패하면 1분간 건너뜀.
  죽은 저장소 기준 4370ms → 105ms(첫 요청) / 0ms(이후).
- 테스트 10개 추가(전체 476개 통과), 린트 오류 0.

## 남은 일

- [ ] **주인님: OpenAI 크레딧 충전** — https://platform.openai.com/settings/organization/billing
      (충전 전까지 고정확도 STT와 AI 분석 모두 안 됨)
- [ ] **주인님 확인 후 `fix/stt-credit-fallback` → `main` 합치기(운영 배포)**
- [ ] KV 저장소 살리기(Upstash Redis 새로 연결 후 `KV_REST_API_URL`/`KV_REST_API_TOKEN` 교체).
      그때까지 토큰 발급·AI 프록시에 요청 제한이 없다.
- [ ] Supabase 프로젝트 복구 또는 동기화 기능 끄기
- [ ] 안드로이드 앱(APK): 네이티브 서비스도 받아쓰기 실패를 조용히 버린다
      (`RealtimeTranscriber.java`의 `…transcription.failed`). 페이지로 경고를 올리도록 고치고 APK 재빌드 필요.
- [ ] 크레딧 충전 후 실제 휴대폰에서 고정확도 STT가 되는지 확인(아이폰 사파리는 실기기로만 검증 가능)

## 재현 방법 (모바일 모드 + 가짜 마이크)

Playwright Chromium에 `--use-fake-device-for-media-stream --use-file-for-fake-audio-capture=<wav>`를 주고
안드로이드 기기 설정으로 사이트를 열어 `#btnLauncherRecord`를 탭한다. `localStorage['meeting-ai-stt-debug']='1'`이면
엔진 선택·실패 사유가 콘솔에 찍힌다.
