# MentorAI Mobile

Native Android/iOS client built with Expo, React Native and TypeScript. It uses the existing API Gateway and does not call service databases or `/internal/*` endpoints.

## Current mobile MVP

- Secure sign-in, registration, password reset by email OTP, session restore and refresh-token rotation using Expo SecureStore.
- Home summary and curriculum progress.
- A first-use home card points new users to their first task and calendar; curriculum setup is presented as optional until the user wants credit tracking.
- Task workflow: search and filter by status, create/edit/complete/reopen/delete, set priority/course/deadline, and place a self-study block on the calendar with estimated duration.
- Configure an in-app reminder relative to a task deadline while creating or editing it. This stores the reminder through the API; delivery as a push notification while the app is closed still requires a backend delivery worker and device-token registration.
- Two-week agenda from the combined class schedule, deadlines and self-study calendar API.
- Directly create a curriculum on the phone by entering program details and courses, grouped by semester and required/elective course group; review the course list before saving.
- Add, edit and remove individual courses from an existing curriculum without uploading a spreadsheet.
- Read-only semester and enrolled-course views (semester setup and grade editing are not included yet).
- AI conversation history and non-streaming chat through the existing JSON API.
- Profile display/update and logout.

Reminder records are not the same as operating-system notifications. This client does not claim to deliver push notifications while the app is closed; that requires a backend delivery worker and device-token registration. Personal recurring weekly events are not supported yet: academic timetable entries are attached to enrolled courses, while self-study blocks are individual task events. Curriculum spreadsheet upload, semester editing, grade editing, AI proposals/quizzes and mobile SSE streaming are also not in this MVP.

## Setup

1. Install Node.js supported by the installed Expo SDK and Android Studio with an emulator (for Android). iOS builds and simulator require macOS/Xcode.
2. From this directory, install dependencies:

   ```powershell
   npm install
   ```

3. Copy `.env.example` to `.env` if needed. By default, `mobile-app` points `EXPO_PUBLIC_API_BASE_URL` to the shared MentorAI production server (`https://mentorai.koreacentral.cloudapp.azure.com/api/v1`, the same server used by `web-app`). To develop against a local API Gateway instead, override `EXPO_PUBLIC_API_BASE_URL` in `.env` (`http://10.0.2.2:8000/api/v1` for the Android Emulator, or your computer's LAN IP such as `http://192.168.1.20:8000/api/v1` for a physical phone).
4. Ensure the target backend server is reachable (or start your local backend services and Gateway if developing locally), then start the app:

   ```powershell
   npm run start
   ```

   Press `a` to open Android Emulator, or scan the Expo QR code with a compatible Expo Go client. For iOS native builds use a Mac with Xcode.

## Useful commands

```powershell
npm run typecheck
npm run android
npm run ios
npm run build:android:apk
```

Xem hướng dẫn build và cài đặt file `.apk` lên điện thoại Android chi tiết tại [DEPLOY_ANDROID.md](./DEPLOY_ANDROID.md).

For protected API calls, the app sends only the Bearer token. The Gateway validates it and injects `X-User-Id` for downstream services. Never add a database URL, JWT signing secret, or AI provider key to this client; mobile environment values are bundled and are not secrets.

## API environment behavior

`EXPO_PUBLIC_API_BASE_URL` must be an absolute Gateway URL ending in `/api/v1`. If omitted, the client falls back to the shared MentorAI server (`https://mentorai.koreacentral.cloudapp.azure.com/api/v1`, matching `web-app`). For local backend testing, set `EXPO_PUBLIC_API_BASE_URL` to `http://10.0.2.2:8000/api/v1` (Android Emulator) or your machine's LAN IP. An invalid/unreachable host is surfaced in the screen error to help diagnose setup. API timeout is 20 seconds; one concurrent refresh request is shared after a 401, and an invalid refresh clears the local session.
