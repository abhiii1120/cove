# Cove — Full-Stack AI Chat Assistant

An intelligent, full-stack conversational AI platform built with **React 19**, **Express 5**, **TypeScript**, **LangChain**, and **Google Gemini**. Featuring real-time response streaming, autonomous agent tool calling (long-term memory & live web search), enterprise-grade dual-token authentication, and a sleek dark-themed UI.

---

## 📑 Table of Contents

- [Overview](#overview)
- [Key Features](#key-features)
- [Tech Stack](#tech-stack)
- [System Architecture](#system-architecture)
- [Project Structure](#project-structure)
- [API Reference](#api-reference)
- [Environment Variables](#environment-variables)
- [Getting Started](#getting-started)
  - [Prerequisites](#prerequisites)
  - [Installation](#installation)
  - [Running Locally](#running-locally)
  - [Running with Docker](#running-with-docker)
- [AWS Cloud Deployment](#-aws-cloud-deployment)
  - [Cloud Architecture Overview](#cloud-architecture-overview)
  - [AWS Services Used](#aws-services-used)
  - [Deployment Workflow](#deployment-workflow)
  - [Auto Scaling & Load Balancing Configuration](#auto-scaling--load-balancing-configuration)
- [Testing](#testing)
- [Security & Authentication](#security--authentication)

---

## 🌟 Overview

**Cove** provides a complete end-to-end ChatGPT-like conversational experience powered by:
- **Google Gemini (`gemini-3.5-flash-lite`)** via LangChain (`@langchain/google-genai`).
- **Autonomous Agent Tools**: The assistant can search the live web using Tavily Search API and store persistent long-term memory about the user across conversations.
- **Streaming Responses**: Token-by-token Server-Sent Events (SSE) streaming for fast, interactive chat responses.
- **Robust Session Security**: Dual-token JWT authentication (in-memory access token + HTTP-only cookie refresh token with database-backed token rotation).
- **High-Availability Cloud Hosting**: Production-ready deployment on **AWS** using **Amazon ECS**, **ECR**, **Application Load Balancer (ALB)**, and **Auto Scaling Target Groups**.

---

## ✨ Key Features

### 🤖 Intelligent AI Agent & Tools
- **LangChain ReAct Agent**: Coordinates responses with automatic tool calling.
- **Persistent Long-Term Memory**: Autonomous memory extraction tool (`getMemoryTool`, `updateMemoryTool`) remembers personal user details and preferences across sessions.
- **Real-Time Web Search**: Integrates **Tavily AI Search** (`getWebResultTool`) to fetch up-to-date real-world facts and news when answering queries.
- **Automatic Title Generation**: Automatically summarizes the first user prompt into a concise conversation title using Zod structured output.
- **LangSmith Tracing**: Integrated with LangSmith for observability, debugging, and tracing agent execution graphs.

### 💬 Rich Chat Experience
- **Server-Sent Events (SSE) Streaming**: Low-latency typing stream with real-time markdown parsing, syntax highlighting (`rehype-highlight`), and mid-stream Stop/Regenerate controls.
- **AI Image Generation & Editing (Text-to-Image & Image-to-Image)**: Generate new images from text prompts or edit attached/previous images using `gemini-2.5-flash-image`—triggered automatically from natural-language prompts or via **Create image** in the `+` menu, with one-click download.
- **PDF Generation & Export**: Ask the AI to turn any response or topic into a downloadable PDF (or toggle **Create PDF** in the `+` menu), plus a one-click **PDF** export button on every AI message rendered via `pdfkit`.
- **Document RAG (PDF & Text)**: Upload PDF, TXT, Markdown, CSV, JSON, or code files (`POST /api/v1/chat/documents`)—chunked, embedded with `gemini-embedding-001`, stored in MongoDB, and cited inline in responses.
- **Multimodal & Web Search Controls**: Attach up to 3 images per message (`PNG`, `JPEG`, `WEBP`, `GIF`) and toggle Web Search, Create Image, or Create PDF modes via the `+` menu.
- **Markdown & Code Rendering**: Full formatting support via `react-markdown`, `remark-gfm`, and `rehype-highlight`.
- **Keyboard Shortcuts**: Press `Enter` to send, and `Shift + Enter` to insert a newline.
- **Sidebar & History**: Search, rename, delete (with confirmation dialog), and switch between conversations smoothly (reusing empty local sessions when clicking **New chat** or the Cove logo).
- **Profile, Sessions & Saved Memories**: Manage active device sessions (revoke individual sessions or sign out everywhere) and view/add/delete saved long-term memory facts.

### 🔒 Enterprise-Grade Authentication & Security
- **Google OAuth 2.0 + Email/Password**: Sign in with Google (`GET /api/v1/auth/google`) with CSRF `state` validation or standard email/password credentials.
- **Dual-Token Architecture**:
  - Short-lived Access Token (`15m`) stored safely in memory.
  - Long-lived Refresh Token (`7d`) stored in an `httpOnly`, `SameSite=lax` secure cookie.
- **Token Rotation & Session Revocation**: Every token refresh rotates the session and revokes the old one; users can inspect active sessions and revoke individual devices or all sessions.
- **Security Hardening**: `helmet` CSP & security headers, route-specific `express-rate-limit` policies, and `/health` + `/api/v1/health` readiness probes.
- **Transparent Refresh Queue**: Client-side Axios interceptor queues simultaneous failed requests and refreshes tokens without duplicate network calls.

---

## 🛠️ Tech Stack

### Frontend
| Technology | Description |
| :--- | :--- |
| **React 19** | Modern UI library with latest concurrent features |
| **Vite 8** | Ultra-fast frontend bundler and development server |
| **Redux Toolkit (RTK)** | Predictable global state management (`authSlice`, `sessionSlice`) |
| **React Router v7** | Declarative client-side routing with nested & protected layouts |
| **Tailwind CSS v4** | Utility-first CSS engine with dark glassmorphic styling |
| **React Hook Form** | Performant, flexible form validation |
| **React Markdown + Remark GFM + Rehype Highlight** | GitHub-flavored markdown and syntax-highlighted code blocks |
| **Vitest + React Testing Library** | Frontend unit and component test suite (`jsdom`) |
| **Axios** | HTTP client configured with automated refresh token interceptors |

### Backend & AI
| Technology | Description |
| :--- | :--- |
| **Node.js (ESM)** | Modern JavaScript runtime with native ECMAScript modules |
| **TypeScript** | Strongly-typed application logic and interface validation |
| **Express 5** | High-performance, scalable web server framework |
| **MongoDB & Mongoose** | Document database for users, sessions, conversations, and memory |
| **LangChain** | Agent workflow orchestration, tool calling, and streaming |
| **Google Gemini** | Large language & image models (`gemini-3.5-flash-lite`, `gemini-2.5-flash-image`) |
| **Tavily AI** | Real-time web search API for LLM agents |
| **PDFKit** | Server-side styled A4 PDF document generation |
| **JSON Web Tokens & Bcrypt** | Secure password hashing and cryptographic token signing |
| **Zod & Express Validator** | Request payload validation and schema enforcement |
| **Jest & Supertest** | Automated unit and integration testing suite |

### Cloud & DevOps (AWS)
| Technology | Description |
| :--- | :--- |
| **Amazon ECR** | Elastic Container Registry for secure Docker image versioning and storage |
| **Amazon ECS (Fargate)** | Serverless container orchestration for highly available task management |
| **AWS ALB** | Application Load Balancer managing SSL/TLS termination and path routing |
| **Target Groups & Auto Scaling**| Dynamic horizontal scaling based on CPU and request traffic thresholds |
| **Docker** | Multi-stage production container build (Node.js 24 Alpine) with `/health` check |
| **GitHub Actions CI** | Automated typecheck, lint, test, and build checks on push/PR |

---

## 🏛️ System Architecture

```text
                  +----------------------------------------------+
                  |                 Client (React 19)            |
                  |  Vite + Redux Toolkit + Tailwind CSS v4      |
                  +----------------------+-----------------------+
                                         |
                       HTTP / JSON & SSE | Authorization: Bearer <JWT>
                                         v
                  +----------------------------------------------+
                  |             Backend API (Express 5)          |
                  |        TypeScript + Auth & Validation        |
                  +----------------------+-----------------------+
                                         |
                +------------------------+------------------------+
                |                                                 |
                v                                                 v
   +-------------------------+                       +-------------------------+
   |   MongoDB & Mongoose    |                       |   LangChain AI Agent    |
   | - Users & Passwords     |                       | - Google Gemini LLM       |
   | - Refresh Sessions      |                       | - Memory Context Tool   |
   | - Conversations & Chats |                       | - Tavily Web Search     |
   | - User Long-term Memory |                       | - LangSmith Observability|
   +-------------------------+                       +-------------------------+
```

---

## 📂 Project Structure

```text
chatgpt/
├── .github/workflows/ci.yml              # CI pipeline (server & client checks)
├── client/                               # Frontend React application
│   ├── src/
│   │   ├── app/                          # Lazy-loaded routing & layouts
│   │   │   ├── layouts/                  # PublicLayout, ProtectedLayout
│   │   │   ├── router.jsx                # Route definitions (/, /register, /chat)
│   │   │   └── store.jsx                 # Redux Toolkit store setup
│   │   ├── features/
│   │   │   ├── auth/                     # Authentication (Email/Password & Google OAuth)
│   │   │   │   ├── hooks/                # useAuth hook
│   │   │   │   ├── service/              # authService (auth, sessions, memory)
│   │   │   │   ├── state/                # authSlice, authThunk
│   │   │   │   └── ui/                   # LoginPage, RegisterPage, AuthLayout
│   │   │   └── chat/                     # Modular Chat workspace
│   │   │       ├── hooks/                # useChat, useChatAttachments
│   │   │       ├── service/              # chatService (SSE streaming, CRUD, RAG uploads)
│   │   │       ├── state/                # sessionSlice, sessionThunk
│   │   │       └── ui/
│   │   │           ├── component/        # ChatSidebar, MessageList, ChatComposer,
│   │   │           │                     # MessageContent, ProfileModal, ConfirmDialog, ChatIcons
│   │   │           └── pages/            # Chat.jsx
│   │   ├── shared/                       # Shared HTTP client, icons, and utilities
│   │   └── __test__/                     # Vitest + React Testing Library suites
│   ├── package.json
│   └── vite.config.js                    # Vite + manualChunks + Vitest config
│
├── server/                               # Backend Node.js / Express application
│   ├── src/
│   │   ├── @types/                       # Express ambient type extensions
│   │   ├── app/                          # Express app, helmet CSP, health & rate limits
│   │   ├── config/                       # Database connection & env variables
│   │   ├── controllers/                  # auth, chat, document, pdf, health controllers
│   │   ├── dao/                          # Data Access Objects (User, Session, Chat, Document, Context)
│   │   ├── middlewares/                  # authUserMiddleware, rateLimiter, asyncHandler, errorhandler
│   │   ├── models/                       # Mongoose schemas (User, Session, Conversation, Message, Document, DocumentChunk, Context)
│   │   ├── routes/                       # Express routes (auth, chat, index)
│   │   ├── services/
│   │   │   ├── ai/                       # AI Agent tools (Memory & Web Search)
│   │   │   ├── ai.service.ts             # Google Gemini agent, streaming, PDF content & fallback guards
│   │   │   ├── image.service.ts          # Gemini text-to-image & image-to-image generation/editing
│   │   │   ├── pdf.service.ts            # PDFKit A4 Markdown-to-PDF renderer & intent detection
│   │   │   ├── rag.service.ts            # PDF/text chunking, embeddings & cosine retrieval
│   │   │   ├── web.service.ts            # Tavily web search service
│   │   │   └── googleAuth.service.ts     # Google OAuth 2.0 client helpers
│   │   ├── utils/                        # Crypto, JWT sign/verify, error formatters
│   │   ├── validations/                  # Express-validator schemas
│   │   ├── __test__/                     # Jest + Supertest suites (auth, chat, rag)
│   │   └── server.ts                     # Server entry point
│   ├── package.json
│   └── tsconfig.json
│
├── dockerfile                            # Multi-stage Node 24 Alpine container build
├── README.md                             # Project documentation
└── .dockerignore
```

---

## 📡 API Reference

All routes are prefixed with `/api/v1`.

### Authentication & Account Endpoints (`/api/v1/auth`)

| Method | Endpoint | Protection | Description |
| :--- | :--- | :--- | :--- |
| `POST` | `/auth/register` | Public (Rate Limited) | Register a new user (`name`, `email`, `password`) |
| `POST` | `/auth/login` | Public (Rate Limited) | Authenticate user, set refresh cookie, return access token |
| `GET` | `/auth/google` | Public (Rate Limited) | Start Google OAuth 2.0 flow with CSRF `state` cookie |
| `GET` | `/auth/google/callback` | Public | Exchange OAuth code, link/create user, issue refresh cookie |
| `POST` | `/auth/refresh` | Cookie / Body | Exchange refresh token for fresh access and refresh tokens |
| `POST` | `/auth/logout` | Public | Revoke active session and clear refresh cookie |
| `GET` | `/auth/profile` | Bearer Token | Fetch authenticated user's profile and active sessions |
| `DELETE` | `/auth/sessions/:sessionId` | Bearer Token | Revoke a specific active session |
| `POST` | `/auth/logout-all` | Bearer Token | Revoke all active sessions for the current user |
| `GET` | `/auth/memory` | Bearer Token | List saved long-term memory facts |
| `POST` | `/auth/memory` | Bearer Token | Add a long-term memory fact (`content`, `category`) |
| `DELETE` | `/auth/memory/:factId` | Bearer Token | Remove a specific memory fact |
| `DELETE` | `/auth/memory` | Bearer Token | Clear all saved memory facts |

### Chat, RAG & Health Endpoints (`/api/v1`)

| Method | Endpoint | Protection | Description |
| :--- | :--- | :--- | :--- |
| `GET` | `/health` & `/api/v1/health` | Public | Server & MongoDB readiness health check |
| `GET` | `/chat/conversations` | Bearer Token | List all conversations for the authenticated user |
| `GET` | `/chat/conversations/:conversationId` | Bearer Token | Retrieve conversation messages and attached documents |
| `PATCH` | `/chat/conversations/:conversationId` | Bearer Token | Rename a conversation title |
| `DELETE` | `/chat/conversations/:conversationId` | Bearer Token | Delete a conversation and cascade its messages, documents, and chunks |
| `POST` | `/chat/conversation` | Bearer Token (Rate Limited) | Send prompt/images/webSearch/generateImage/generatePdf/regenerate and stream SSE response |
| `POST` | `/chat/pdf` | Bearer Token | Render and download a styled A4 PDF from Markdown/text content |
| `POST` | `/chat/documents` | Bearer Token (Rate Limited) | Upload & index PDF/text document chunks for RAG |
| `DELETE` | `/chat/documents/:documentId` | Bearer Token | Delete an indexed document and its chunks |

---

## 🔑 Environment Variables

Create a `.env` file in the `server/` directory with the following variables:

```env
# Server Configuration
PORT=5000
NODE_ENV=development

# MongoDB Connection
MONGODB_URI=mongodb://localhost:27017/chatgpt

# Authentication Secrets
JWT_ACCESS_SECRET=your_super_secret_access_key
JWT_REFRESH_SECRET=your_super_secret_refresh_key
ACCESS_TOKEN_TTL=15m
REFRESH_TOKEN_TTL=7d
REFRESH_COOKIE_NAME=refreshToken
COOKIE_SECURE=false

# Google OAuth (optional)
GOOGLE_CLIENT_ID=your_google_client_id
GOOGLE_CLIENT_SECRET=your_google_client_secret
GOOGLE_CALLBACK_URL=http://localhost:5000/api/v1/auth/google/callback
CLIENT_URL=http://localhost:5173

# AI Services & Tooling
GEMINI_API_KEY=your_gemini_api_key
GEMINI_MODEL=gemini-3.5-flash-lite
GEMINI_IMAGE_MODEL=gemini-2.5-flash-image
TVLY_API_KEY=your_tavily_search_api_key
LANGSMITH_API_KEY=your_langsmith_api_key
```

---

## 🚀 Getting Started

### Prerequisites
- [Node.js](https://nodejs.org/) (v24 recommended; matches Docker & CI)
- [MongoDB](https://www.mongodb.com/) (local instance or MongoDB Atlas)
- API keys for [Google AI Studio (Gemini)](https://aistudio.google.com/) and [Tavily](https://tavily.com/)

---

### Installation

1. **Clone the repository:**
   ```bash
   git clone https://github.com/abhiii1120/chatgpt.git
   cd chatgpt
   ```

2. **Install Server dependencies:**
   ```bash
   cd server
   npm install
   ```

3. **Install Client dependencies:**
   ```bash
   cd ../client
   npm install
   ```

---

### Running Locally

You can run both the server and client concurrently in separate terminals:

**Terminal 1 — Backend:**
```bash
cd server
npm run dev
```
*The server will start on `http://localhost:5000`.*

**Terminal 2 — Frontend:**
```bash
cd client
npm run dev
```
*The client will start on `http://localhost:5173` (proxied to `/api/v1` on port 5000).*

---

### Running with Docker

The repository includes a multi-stage `dockerfile` that builds both the client bundle and compiled TypeScript server into a unified production container:

```bash
# Build the Docker image
docker build -t cove-chatgpt .

# Run the container
docker run -p 5000:5000 \
  -e MONGODB_URI="mongodb+srv://..." \
  -e JWT_ACCESS_SECRET="your_secret" \
  -e JWT_REFRESH_SECRET="your_secret" \
  -e GEMINI_API_KEY="your_gemini_key" \
  -e TVLY_API_KEY="your_tavily_key" \
  -e LANGSMITH_API_KEY="your_langsmith_key" \
  cove-chatgpt
```
*Access the app directly at `http://localhost:5000`.*

---

## ☁️ AWS Cloud Deployment

This project is deployed to **Amazon Web Services (AWS)** using a scalable containerized architecture:

### Cloud Architecture Overview

```text
                           [ Users & Clients ]
                                    │
                                    ▼
                   [ AWS Application Load Balancer (ALB) ]
                     - Public Subnet (Ports 80 / 443)
                     - SSL/TLS Termination via AWS ACM
                                    │
                                    ▼
                        [ ALB Target Group ]
                     - Health Check Probes
                     - Dynamic Port & Task Routing
                                    │
            ┌───────────────────────┴───────────────────────┐
            │               Auto Scaling Group              │
            ▼                                               ▼
   [ Amazon ECS Task 1 ]                          [ Amazon ECS Task 2 ]
   - AWS Fargate / Private Subnet                 - AWS Fargate / Private Subnet
   - Docker Container from Amazon ECR             - Docker Container from Amazon ECR
   - Node 24 Alpine Runtime                       - Node 24 Alpine Runtime
            │                                               │
            └───────────────────────┬───────────────────────┘
                                    │
                     ┌──────────────┴──────────────┐
                     ▼                             ▼
         [ MongoDB Atlas Database ]     [ Gemini & Tavily APIs ]
```

### AWS Services Used

1. **Amazon ECR (Elastic Container Registry)**:
   - Houses private, tagged Docker images produced by the multi-stage Docker build.
   - Integrated with vulnerability scanning to ensure secure image deployments.

2. **Amazon ECS (Elastic Container Service) with AWS Fargate**:
   - Serverless container orchestration running backend API and built static frontend assets.
   - Eliminates EC2 server patching, OS maintenance, and capacity planning.
   
3. **Application Load Balancer (ALB)**:
   - Serves as the single public gateway in public subnets across multiple Availability Zones.
   - Handles SSL/TLS certificate termination via **AWS Certificate Manager (ACM)**.
   - Distributes incoming HTTP/HTTPS traffic to healthy container tasks.

4. **Target Groups & Auto Scaling**:
   - **Health Checks**: ALB periodically queries application health probes to route traffic only to active, healthy containers.
   - **Target Tracking Scaling Policies**: Automatically scales the number of ECS tasks up or down based on metrics:
     - **CPU Utilization**: Scales out when task CPU utilization exceeds 70%.
     - **Request Count Per Target**: Dynamically spins up additional tasks during high chat traffic spikes and scales in during low utilization to optimize cost.

---

### Deployment Workflow

```bash
# 1. Log in to your Amazon ECR Registry
aws ecr get-login-password --region <your-region> | docker login --username AWS --password-stdin <aws_account_id>.dkr.ecr.<your-region>.amazonaws.com

# 2. Build and tag the multi-stage Docker image
docker build -t cove-chatgpt .
docker tag cove-chatgpt:latest <aws_account_id>.dkr.ecr.<your-region>.amazonaws.com/cove-chatgpt:latest

# 3. Push the image to Amazon ECR
docker push <aws_account_id>.dkr.ecr.<your-region>.amazonaws.com/cove-chatgpt:latest

# 4. Trigger an Amazon ECS Service update / rolling deployment
aws ecs update-service \
  --cluster cove-cluster \
  --service cove-service \
  --force-new-deployment \
  --region <your-region>
```

---

### Auto Scaling & Load Balancing Configuration

| Component | Setting / Metric | Description |
| :--- | :--- | :--- |
| **ALB Listener** | `Port 443 (HTTPS)` / `Port 80 (HTTP)` | Auto-redirects HTTP (80) to HTTPS (443) |
| **Health Check Path** | `/health` or `/api/v1/health` | Verifies server and MongoDB readiness before routing traffic |
| **Healthy Threshold** | `3 consecutive successes` | Marks new container task ready for traffic |
| **Min Task Capacity** | `2 tasks` (Multi-AZ) | Ensures baseline high availability across zones |
| **Max Task Capacity** | `10 tasks` | Safeguard limit for automatic horizontal scaling |
| **Scaling Policy** | `ECSServiceAverageCPUUtilization > 70%` | Automatically adds tasks when CPU loads increase |

---

## 🧪 Testing

### Backend (Jest + Supertest + `mongodb-memory-server`)
Covers auth, Google OAuth, JWT middleware, session rotation/revocation, memory facts, conversation CRUD, SSE streaming, image generation/editing, PDF export, and RAG chunking/retrieval:

```bash
cd server
npm test
```

### Frontend (Vitest + React Testing Library)
Covers shared utilities, confirmation dialogs, sidebar search/rename/delete actions, and composer attachment, web-search, image-generation, and PDF-creation controls:

```bash
cd client
npm test
```

Both suites—along with TypeScript checks, ESLint, and production builds—run automatically in [ci.yml](.github/workflows/ci.yml).

---

## 🔐 Security & Best Practices

- **Token Storage**: Access tokens are kept in JavaScript memory (not `localStorage`), protecting against Cross-Site Scripting (XSS) token theft.
- **CSRF Mitigation**: Refresh tokens are stored in `HttpOnly`, `SameSite=Lax` cookies, preventing unauthorized script access.
- **Session Revocation**: Stolen or revoked refresh tokens are invalidated immediately in MongoDB.
- **Input Sanitization**: Request bodies are validated using Zod and Express Validator before hitting business logic.
- **Graceful Error Handling**: Centralized asynchronous error handler captures errors and formats consistent JSON error responses without leaking internal stack traces in production.
- **VPC Isolation**: In AWS, ECS tasks run in private VPC subnets with NAT Gateway egress, accessible only through the public Application Load Balancer.

---

## 📄 License

This project is licensed under the [ISC License](LICENSE).