# Round AI - Project Context & Guidelines

## 📌 Project Overview
**Round AI** is an AI-powered application built for the Google Hackathon, leveraging Google Gemini models to deliver intelligent interactions and workflows.

- **Google Cloud Project ID**: `roundone-ai-1119`
- **Project Name**: RoundOne AI

---

## 🛠️ Environment & Configuration
- **API Keys**: Configured via `.env` in the root directory.
  ```env
  GEMINI_API_KEY=your_gemini_api_key_here
  ```
- **Security Rule**: Never commit `.env` or sensitive credentials to version control. Ensure all secrets remain covered by `.gitignore`.

---

## 🚀 Architecture & Tech Stack
- **AI Core**: Google Gemini API (`@google/genai` or Gemini SDKs)
- **Runtime**: Node.js / TypeScript (or Python depending on stack evolution)
- **Version Control**: Git

---

## 📋 Development Standards & Conventions
1. **Code Clarity**: Write modular, clean, and self-documenting code.
2. **Error Handling**: Implement robust error handling around API invocations and network requests with meaningful fallback responses.
3. **Security**: Validate all user input and sanitize outputs before rendering or executing.
4. **Environment Safety**: Keep dependencies, temporary build outputs, and logs excluded from Git.

---

## 🤖 Instructions for AI Assistants
- Follow project structure and existing patterns.
- Do not expose or log private environment keys.
- Write maintainable, testable components and document key design decisions.
