# Design Plan: Simplified Glassmorphic UI

## Goal
Simplify the main patient voice check-in interface. Replace the complex multi-panel dashboard layout with a single, focused, and premium "Start Conversation" button at the center of the page, a high-readability live AI voice transcription space, a subtle typing fallback, and a beautiful slide-up Summary overlay upon completion.

---

## User Interface & Aesthetic Design

### 1. Typography & Styles
- **Fonts**: Modern sans-serif typography (`Inter` or `Outfit`) imported from Google Fonts.
- **Theme**: Dark mode by default using a rich radial gradient background:
  - Outer: `#090d16` (Deep space)
  - Center: `#1e1b4b` (Midnight Indigo/Violet)
- **Glassmorphic Card**: A centered container with:
  - `background: rgba(255, 255, 255, 0.04)`
  - `backdrop-filter: blur(20px)`
  - `border: 1px solid rgba(255, 255, 255, 0.08)`
  - `box-shadow: 0 20px 50px rgba(0, 0, 0, 0.5)`
  - `border-radius: 24px`

### 2. Layout Structure
- **Ambient Glow**: Soft, blurred colorful blobs in the background to provide depth and premium aesthetic.
- **Header & Status**: Low-profile status badge at the top of the card showing connection status (e.g., "Ready", "Listening", "Analyzing", "Completed").
- **Transcription Box**: Large, padded center-top area. AI transcriptions fade in dynamically with a typewriter/smooth effect.
- **Central Action Button**:
  - Located at the center of the card.
  - Large, circular, with an active listening pulse animation.
  - Clicking starts the session. Once active, a smaller "Stop" button appears below it.
- **Typing Input**: A subtle text field at the bottom of the card, visible during the session for users who prefer typing.
- **Summary overlay**: Slides in/up smoothly to cover the card when the session is complete.
- **Consent Banner**: Subtle, low-contrast small print anchored at the absolute bottom of the viewport.

---

## Component States & Data Flow

### 1. Idle State
- Start Button is pulsing gently, inviting user action.
- Text input, Stop button, and Summary panel are hidden.
- Status is "Ready".

### 2. Connecting State
- Start Button shows a loading ring.
- Status is "Connecting...".

### 3. Session Active
- Start Button transitions into a "Pulsing Mic" indicator.
- Stop Button is displayed below it.
- Text input is enabled and focused.
- Status is "Listening".
- Live AI speech outputs are rendered immediately in the transcription space.

### 4. Summarizing State
- Buttons and text input are disabled.
- Status is "Summarizing...".
- Card exhibits a shimmer loading effect.

### 5. Completed State
- Summary Overlay appears.
- Displays questions, answers, and clinical summary in a clean tabular or list format.
- Offers a "Restart" button to start a new check-in.

---

## Verification Plan

### Manual Verification
1. Run local build and start the server.
2. Open in browser and verify layout is centered and responsive across screen sizes.
3. Test start, stop, typing inputs, and verify the summary renders correctly on completion.
