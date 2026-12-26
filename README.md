# Smart Video Notes AI

**Smart Video Notes AI** is a full-stack AI-powered web application that converts any captioned YouTube video (English, Hindi, or Hinglish) into a colorful, printable, A4 educational study-book PDF.

---

## Key Features

- **Real YouTube Validation & Caption Retrieval**: Inspects video title, channel, duration, thumbnail, description chapters, and available manual/auto caption tracks via supported methods (`youtubei.js` + YouTube timedtext fallback). Refuses to fabricate notes if captions are unavailable.
- **Long-Video Chronological Chunking**: Splits long lectures into time-bounded chunks, preserves exact `[MM:SS]` / `[HH:MM:SS]` timestamps, merges chapters cleanly, and includes a **Transcript Coverage & Source Integrity Report**.
- **Structured AI Output (Gemini or OpenAI)**: Separates prose explanations, definitions, key points, core concepts, warnings/common mistakes, step-by-step walkthroughs, worked examples, formulas, comparison tables, pros/cons, syntax-highlighted code blocks, Q&A, and revision notes.
- **Deterministic Vector SVG Diagrams**: Renders flowcharts, architecture diagrams, process diagrams, ER diagrams, and labeled diagrams with wrapped text and zero overlapping elements.
- **Colorful A4 Educational PDF Engine**: Built with Puppeteer + A4 print CSS + `highlight.js` + `pdf-lib` + embedded local Unicode & Devanagari fonts (`Plus Jakarta Sans`, `Noto Sans`, `Noto Sans Devanagari`, `JetBrains Mono`).
- **Live Notes Editor & Instant Theme Switching**: Edit any generated section, toggle timestamps/diagrams/code/Q&A, or switch between 4 colorful PDF themes (`Ocean Indigo`, `Emerald Scholar`, `Sunset Coral`, `Royal Violet`) without re-running the AI.
- **Layout Validation Before Download**: Checks horizontal overflow, SVG rendering, loaded fonts, and PDF page count before enabling download.

---

## Prerequisites

1. **Node.js 20+** (tested with Node.js v24)
2. **Google Chrome or Microsoft Edge** installed locally (auto-detected on Windows/macOS/Linux, or specify `PUPPETEER_EXECUTABLE_PATH` in `.env`)
3. **AI API Key** (choose one):
   - **Google Gemini API Key** (recommended): Get one from [Google AI Studio](https://aistudio.google.com/apikey)
   - **OpenAI API Key** (optional alternative): Get one from [OpenAI Platform](https://platform.openai.com/api-keys)

---

## Installation & Configuration

1. **Clone / enter the project directory**:
   ```bash
   cd smart-video-notes-ai
   ```

2. **Install dependencies** for both backend and frontend:
   ```bash
   npm --prefix backend install
   npm --prefix frontend install
   ```

3. **Configure environment variables**:
   Copy `.env.example` to `.env` in the `smart-video-notes-ai` root (or `backend/.env`):
   ```bash
   cp .env.example .env
   ```
   Edit `.env` and add your server-side API key:
   ```env
   PORT=4000
   FRONTEND_ORIGIN=http://localhost:5173
   AI_PROVIDER=auto
   GEMINI_API_KEY=your_gemini_api_key_here
   GEMINI_MODEL=gemini-2.5-flash
   ```
   > **Security Note**: API keys are stored strictly on the backend and never exposed to frontend client code.

---

## Running the Application

Start both servers in separate terminals:

**Terminal 1 — Backend API (`http://localhost:4000`)**:
```bash
npm --prefix backend run dev
```

**Terminal 2 — Frontend UI (`http://localhost:5173`)**:
```bash
npm --prefix frontend run dev
```

Open **http://localhost:5173** in your browser.

---

## Running Build & Automated Tests

```bash
# Build frontend & backend
npm --prefix backend run build
npm --prefix frontend run build

# Run backend pipeline & PDF rendering tests
npm --prefix backend test
```
