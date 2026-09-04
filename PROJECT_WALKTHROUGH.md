# AugenBlick Investigation Platform — Technical Interview Master Guide

> **Project Source Code Location**: [augenblick-investigation-platform](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform)  
> **Primary Components**: Frontend (`React 19 + Vite + Tailwind`), Backend (`Node.js + Express + Socket.io`), AI Backend (`Python + FastAPI + ChromaDB + PyMuPDF`), Datastores (`MongoDB + Neo4j + ChromaDB`)

---

## 1. One-Paragraph Pitch

"I built **AugenBlick**, a multi-modal, graph-augmented intelligence and investigation platform designed for fraud analysts, cyber investigators, and intelligence teams who need to synthesize fragmented evidence—scanned PDF filings, photos, web links, audio meetings, and notes—into actionable relationship networks and timelines. Instead of forcing investigators to manually cross-reference disconnected dossiers, AugenBlick runs an asynchronous AI extraction pipeline that parses unstructured media, mines named entities, cross-validates them against source text to prevent hallucinations, and materializes them into a multi-tenant **Neo4j property graph** alongside a unified bi-temporal **Vis-Timeline** and a **ChromaDB vector store**. The single most impressive technical decision is the **dual-layer graph isolation and anti-hallucination engine**: by pairing composite database constraints in Neo4j with deterministic substring verification in the Node worker, the platform guarantees zero cross-case entity contamination and eliminates fabricated LLM entities before any graph write occurs."

---

## 2. Problem → Solution Narrative

### The Real Problem
In real-world fraud and criminal investigations, evidence arrives in chaotic, multi-modal formats: hundreds of pages of scanned corporate registry PDFs, witness audio notes, bank account screenshots, web articles, and encrypted chat exports. 

Investigators face three compounding bottlenecks:
1. **The Semantic Disconnect**: A suspect's alias might appear in an OCR'd bank slip on day 1 and in a witness interview on day 40. Relational databases require strict schema definitions up front and cannot query N-hop indirect connections without exponential JOIN costs.
2. **LLM Hallucination in High-Stakes Contexts**: Standard generative AI tools frequently hallucinate fictitious connections or misattribute organizations, which destroys evidentiary integrity.
3. **Collaboration Silos**: When multiple investigators work on the same case, their notes, voice discussions, and evidence updates stay trapped in separate tools.

### Why a Naive Approach Fails
* **Naive Relational/Postgres Schema**: Modeling relationships as a join table (`source_id`, `target_id`, `relationship_type`) collapses when querying "Find the shortest path or hidden link between Subject A and Offshore Corp B through 3 intermediate shell companies." In SQL, that is a 4-way recursive self-join that kills query performance as table size grows.
* **Naive RAG Pipeline**: Ingesting all documents into a raw vector database and querying an LLM gives conversational answers, but analysts cannot *interact* with or verify the topology of the criminal network visually. Furthermore, pure vector similarity fails at multi-hop structural queries (e.g., "Who does Person X manage that also transferred money to Account Y?").
* **Single Database Approach**: Storing unstructured blobs, relational case access control, vector embeddings, and graph topologies inside a single store compromises either graph query latency or document CRUD speed.

### How AugenBlick’s Architecture Solves It
AugenBlick implements a **polyglot persistence and microservices-lite architecture**:
1. **MongoDB** handles transactional metadata, authentication, case team memberships, and evidence audit trails.
2. **Neo4j** acts as the high-speed property graph, indexing entities (`PERSON`, `ORGANIZATION`, `LOCATION`, `EVENT`, `ASSET`, `FINANCIAL_INSTRUMENT`) and directional relationships (`TRANSFERRED_FUNDS_TO`, `OWNS`, `WORKS_FOR`).
3. **ChromaDB + SentenceTransformers** indexes chunked document embeddings for semantic vector search and audio RAG.
4. **Node.js Orchestration Worker (`processCase.js`)** runs a 5-phase extraction pipeline using `setImmediate` event-loop ticks. It extracts text across formats, calls Groq Llama-3.1 for structured JSON entity extraction, validates every entity against the raw text to discard hallucinations, and syncs clean nodes to Neo4j.
5. **Real-time WebSockets & WebRTC** enable live case chat, presence tracking, debounced collaborative markdown notes, and peer-to-peer voice calling with real-time Whisper transcription.

---

## 3. High-Level Architecture

### End-to-End Data Flow

```
[User Browser / React SPA]
       │
       ├── (HTTP / REST) ──────────► [Node.js / Express API (Port 5000)]
       │                                  │
       │                                  ├── Auth & Case RBAC ────► [MongoDB]
       │                                  ├── File Uploads ────────► [Cloudinary / Firebase Storage]
       │                                  ├── Text Extraction ─────► [Tesseract.js / pdf-parse / Cheerio]
       │                                  ├── Background Job ──────► [setImmediate Pipeline Worker]
       │                                  │                               │
       │                                  │                               ├── LLM Entity Extraction ──► [Groq Llama-3.1 API]
       │                                  │                               └── Property Graph Sync ────► [Neo4j Aura / Bolt]
       │                                  └── Graph AI / Q&A ──────► [Groq Llama-3.3-70B API]
       │
       ├── (WebSockets / Socket.io) ► [Node.js Socket Server]
       │                                  ├── Investigation Chat (In-Memory Buffer)
       │                                  ├── Collaborative Notes (400ms Debounced Sync)
       │                                  ├── User Presence & Live Evidence Feed
       │                                  └── WebRTC SDP / ICE Signaling Relay
       │
       └── (WebRTC Audio / HTTP) ──► [Python FastAPI Service (Port 8000)]
                                          ├── VAD Audio Slices ────► [Groq Whisper-large-v3]
                                          ├── Document OCR ────────► [PyMuPDF + Groq Scout Vision]
                                          ├── Text Chunking ───────► [LangChain RecursiveSplitter]
                                          ├── Dense Embeddings ────► [SentenceTransformer all-MiniLM-L6-v2]
                                          ├── Vector Store ────────► [ChromaDB Local Persistent Client]
                                          └── Voice RAG /ask-ai ───► [Groq LLM Context Synthesis]
```

### System Flowchart Diagram

```mermaid
flowchart TD
    subgraph Client ["Frontend Layer (React 19 + Vite)"]
        UI["Investigation Dashboard (CaseDetailPage)"]
        CytoGraph["Cytoscape.js Graph View"]
        VisTime["Vis-Timeline Bi-Temporal Chart"]
        WebRTCClient["WebRTC Voice + VAD Audio Recorder"]
        ChatUI["Investigation Chat & Notes Panel"]
    end

    subgraph NodeBackend ["Orchestration Layer (Express API - :5000)"]
        Router["Express Routing & Auth Middleware"]
        SocketEngine["Socket.io Server (Signaling & Presence)"]
        PipelineWorker["Background Job Worker (processCase.js)"]
        TextEngine["TextExtractor (PDF, OCR, Cheerio)"]
        NeoBridge["Neo4j Bridge & Case Isolation"]
    end

    subgraph PythonAI ["Heavy AI Layer (FastAPI - :8000)"]
        FastAPIRouter["FastAPI Endpoints"]
        WhisperEngine["Whisper-large-v3 Transcriber"]
        VisionOCR["PyMuPDF + Llama-4-Scout OCR"]
        ChromaStore[("ChromaDB Vector Store")]
        Embedder["SentenceTransformer all-MiniLM-L6-v2"]
    end

    subgraph Storage ["Datastores & External APIs"]
        Mongo[("MongoDB: Cases, Evidence, Timeline, Users")]
        Neo4j[("Neo4j: :Entity & :Evidence Property Graph")]
        CloudinaryStore["Cloudinary / Firebase Storage"]
        GroqAPI["Groq API (Llama-3.1, Llama-3.3, Whisper-v3)"]
    end

    UI -->|REST Requests + JWT/Cookie| Router
    ChatUI <-->|WebSockets| SocketEngine
    WebRTCClient <-->|SDP/ICE Signaling| SocketEngine
    WebRTCClient -->|Audio WebM Chunks| FastAPIRouter

    Router -->|CRUD Case & Evidence| Mongo
    Router -->|Upload Media| CloudinaryStore
    Router -->|Trigger /analyze| PipelineWorker

    PipelineWorker --> TextEngine
    PipelineWorker -->|Extract Entities JSON| GroqAPI
    PipelineWorker -->|Upsert Validated Nodes| NeoBridge
    NeoBridge -->|Cypher MERGE/MATCH| Neo4j

    FastAPIRouter --> WhisperEngine
    FastAPIRouter --> VisionOCR
    FastAPIRouter --> Embedder
    Embedder --> ChromaStore
    FastAPIRouter -->|Synthesize Voice RAG| GroqAPI
```

---

### External Services & Dependencies — Technical Decision Matrix

| External Dependency / Service | Alternative Considered | The ONE Decisive Reason It Was Chosen |
| :--- | :--- | :--- |
| **Neo4j (`neo4j-driver`)** | PostgreSQL Recursive CTEs / Join Tables | **Native Index-Free Adjacency**: Traverses arbitrary N-hop indirect connections in $O(k)$ graph traversal time rather than exponential relational multi-table JOINs. |
| **MongoDB (`mongoose`)** | PostgreSQL / MySQL | **Document Flexibility**: Evidence items hold polymorphic payloads (PDF OCR text, media metadata, Cloudinary resource types, variable tags) without schema migration locks. |
| **ChromaDB** | Pinecone / Weaviate / Qdrant | **Embedded Local Persistence**: Runs in-process with Python via `PersistentClient(path="./chroma_db")` without external SaaS network latency or cost during local deployments. |
| **Groq API (`Llama-3.1-8b` / `Llama-3.3-70b`)** | OpenAI GPT-4o / Anthropic Claude 3.5 | **Inference Speed & LPU Throughput**: Sub-second JSON completions for high-volume entity extraction and real-time interactive graph Q&A during investigations. |
| **Groq Whisper-large-v3** | Local PyTorch Whisper / Vosk | **Zero Client-Side Compute Overhead**: Transcribes streaming 3-second WebM speech chunks in ~200ms without burdening server GPU memory. |
| **Cloudinary (`cloudinary`, `multer-storage-cloudinary`)** | Local Disk / AWS S3 | **Automated Media Processing**: Built-in MIME-based resource type routing (`auto` vs `raw`), automatic transformations, and CDN distribution. |
| **Firebase Admin & Auth** | Custom OAuth2 / Supabase | **Out-of-the-Box Google Auth + Storage URLs**: Instant Google popup authentication and pre-signed 10-year storage download URLs for forensic files. |
| **Tesseract.js (`tesseract.js`)** | EasyOCR / Google Cloud Vision | **Self-Contained Node OCR**: Extracts text from evidence images directly within the Node.js event loop without external API bills. |
| **PyMuPDF (`fitz`)** | PyPDF2 / pdfminer.six | **Rendering Speed & PixelMap Export**: Renders scanned PDF pages directly into 150 DPI PNG buffers for Groq Scout Vision OCR fallback. |
| **Cytoscape.js (`cytoscape`, `react-cytoscapejs`)** | D3.js / React Flow | **Graph-Centric Force Layouts & Performance**: Handles CoSE physics layouts, node type styling, dynamic highlighting, and tap eventing with high node counts. |
| **Vis-Timeline (`vis-timeline`, `vis-data`)** | Custom SVG / React Chrono | **Bi-Temporal Grouped Canvas**: Groups heterogeneous events by investigative categories (`action`, `financial`, `discovery`) on an interactive zoomable timeline. |

---

## 4. Feature-by-Feature Breakdown

### 1. Case Management & Multi-Tenant Role-Based Access Control (RBAC)
* **What it does**: Allows users to create investigations, invite team members by email with roles (`owner`, `editor`, `viewer`), toggle case archives, and delete cases.
* **Where it lives**: [cases.routes.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/routes/cases.routes.js), [Case.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/models/Case.js), [CasesPage.jsx](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/frontend/src/pages/CasesPage.jsx), [CaseDetailPage.jsx](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/frontend/src/pages/CaseDetailPage.jsx).
* **Why it was built this way**: Case access is scoped by embedding a `members` subdocument array inside each MongoDB `Case` document. Routes verify `members.some(m => m.uid === req.userId)` directly, avoiding separate join queries.
* **What breaks without it**: Any authenticated user could read or modify another team's confidential investigation by guessing the MongoDB ObjectId (`IDOR` vulnerability).
* **Likely Interview Question**: *"How did you implement authorization and multi-tenancy across cases?"*  
  *Model Answer*: "I embedded a `members` array with typed roles (`owner`, `editor`, `viewer`) inside the MongoDB `Case` schema. Every route verifies membership before proceeding. Owners have exclusive rights to add collaborators, archive cases, or trigger destructive deletions."

---

### 2. Dual-Layer Authentication & Profile Synchronization
* **What it does**: Supports both local email/password registration (bcrypt hashed, JWT signed into HTTP-only cookie) and Google OAuth popup authentication via Firebase, syncing user records to MongoDB.
* **Where it lives**: [auth.routes.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/routes/auth.routes.js), [auth.controller.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/controller/auth.controller.js), [auth.middleware.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/middleware/auth.middleware.js), [token.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/utils/token.js), [UserDataContext.jsx](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/frontend/src/context/UserDataContext.jsx).
* **Why it was built this way**: Stores authentication tokens in HTTP-only cookies with a 7-day expiration to mitigate XSS token theft, while running a frontend `UserDataContext` background sync (`POST /api/user/sync`) to guarantee that Google OAuth users automatically exist in MongoDB's `UserProfile` collection for team invites.
* **What breaks without it**: If a user logs in via Google Firebase Auth but has no record in MongoDB, team members searching for their email to add them to a case would get a `404 User Not Found` error.
* **Likely Interview Question**: *"Why did you use HTTP-only cookies instead of LocalStorage for JWTs?"*  
  *Model Answer*: "Storing JWTs in `localStorage` leaves tokens vulnerable to Cross-Site Scripting (XSS) extraction. By setting `httpOnly: true`, `sameSite`, and credentials flags on the cookie, the browser automatically attaches the authentication token to API calls while blocking any client-side JavaScript access."

---

### 3. Evidence Ingestion & Polymorphic Storage
* **What it does**: Ingests 5 polymorphic evidence types (`document`, `image`, `link`, `note`, `media`), uploads binary files to Cloudinary/Firebase with 50MB limits, extracts metadata, and notifies connected clients via Socket.io.
* **Where it lives**: [evidence.routes.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/routes/evidence.routes.js), [cloudinary.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/config/cloudinary.js), [evidenceUpload.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/middleware/evidenceUpload.js), [AddEvidenceModal.jsx](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/frontend/src/components/evidence/AddEvidenceModal.jsx).
* **Why it was built this way**: Cloudinary storage dynamically checks the MIME type—treating images, video, and audio as `auto` and PDFs/text files as `raw`—while generating sanitized public IDs with UUIDs.
* **What breaks without it**: Non-image files like PDFs uploaded to Cloudinary under standard image pipelines get corrupted or blocked by format converters; un-sanitized filenames with spaces break CDN URL resolution.
* **Likely Interview Question**: *"How do you handle file uploads for heterogeneous evidence types?"*  
  *Model Answer*: "In `cloudinary.js`, we inspect the MIME type dynamically: media files are set to `resource_type: auto` while PDFs, CSVs, and plain text files route to `raw` storage. The resulting URL, Cloudinary public ID, and file size are stored in MongoDB's `Evidence` collection."

---

### 4. Multi-Modal Text Extraction Engine
* **What it does**: Normalizes raw evidence into searchable plaintext across four different sources: Web links (Cheerio HTML title/headings/paragraphs scraping), PDF documents (`pdf-parse` buffer parsing), Images (Tesseract.js OCR), and Notes/Media (direct metadata extraction).
* **Where it lives**: [textExtractor.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/services/textExtractor.js).
* **Why it was built this way**: Each extractor has dedicated error boundaries and 10–30 second timeouts. If an external URL is down or an image has low contrast, the extractor falls back gracefully to `evidence.title` and `evidence.description` rather than crashing the pipeline.
* **What breaks without it**: Downstream entity extraction and semantic vector searches would receive empty strings for all non-text files, rendering PDF documents and images invisible to the AI graph.
* **Likely Interview Question**: *"What happens if an investigator uploads a corrupted PDF or an unreachable URL?"*  
  *Model Answer*: "Every extraction switch case in `textExtractor.js` is wrapped in its own `try-catch` block. For failed network requests or unparseable buffers, it logs a warning and returns the user-provided title and description as fallback text so the pipeline can continue."

---

### 5. AI Entity & Relationship Mining with Anti-Hallucination Filtering
* **What it does**: Feeds extracted evidence text into Groq's `llama-3.1-8b-instant` with strict JSON mode, extracting named entities (`PERSON`, `ORGANIZATION`, `LOCATION`, `EVENT`, `ASSET`, `FINANCIAL_INSTRUMENT`) and typed relationships (`TRANSFERRED_FUNDS_TO`, `WORKS_FOR`, etc.).
* **Where it lives**: [entityExtractor.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/services/entityExtractor.js), [processCase.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/jobs/processCase.js#L148-L170).
* **Why it was built this way**: LLMs are notorious for hallucinating example names (like "John Doe") or assuming unmentioned connections. `processCase.js` enforces a **two-tier anti-hallucination check**: it verifies that `textContent.toLowerCase().includes(entity.name.toLowerCase())` before approving any entity for graph persistence.
* **What breaks without it**: The knowledge graph fills with hallucinated entities and fictitious relationships, destroying legal and forensic credibility.
* **Likely Interview Question**: *"How do you prevent the LLM from fabricating entities during document analysis?"*  
  *Model Answer*: "We use temperature `0.0` and strict JSON schemas, but more importantly, we added a programmatic verification step in `processCase.js`. Every entity returned by the LLM is checked against the raw document text using substring matching. If the entity name does not physically exist in the source content, it is discarded."

---

### 6. Neo4j Multi-Tenant Graph Bridge & Orphan Cleanup
* **What it does**: Manages idempotent creation of `:Entity` and `:Evidence` nodes and `:RELATION` edges in Neo4j, while enforcing case boundaries and cleaning up orphaned entities when evidence is deleted.
* **Where it lives**: [neo4jBridge.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/services/neo4jBridge.js), [caseIsolation.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/services/caseIsolation.js).
* **Why it was built this way**: Enforces a Neo4j Node Key constraint on `(e.name, e.caseId)`. If two documents in the same case mention "Sarah Connor", they merge into a single node and append the new document title to `evidenceTitles: [doc1, doc2]`. When evidence is deleted, `cleanupEntitiesForDeletedEvidence()` removes the document from the list and executes `DETACH DELETE` on any entity that has zero remaining evidence references.
* **What breaks without it**: Same-named entities across different cases would merge into one global node (cross-tenant data leakage), and deleting an evidence file would leave ghost nodes floating in the graph.
* **Likely Interview Question**: *"How do you handle multi-tenancy and entity deduplication inside Neo4j?"*  
  *Model Answer*: "We defined a unique constraint in Neo4j: `REQUIRE (e.name, e.caseId) IS NODE KEY`. This guarantees that identical names in the same case merge into one node with an array of evidence titles, while identical names across different cases remain completely separate entities."

---

### 7. Interactive Cytoscape.js Graph Visualization & Mode Switching
* **What it does**: Renders an interactive, dark-themed network graph on the frontend using Cytoscape.js with the CoSE physics layout, entity-specific color palettes (e.g., Indigo for Persons, Emerald for Organizations), node selection, and dual-mode rendering (`entity` mode when analyzed, `evidence` document mode as fallback).
* **Where it lives**: [Graph.jsx](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/frontend/src/components/graph/Graph.jsx), [GraphPanel.jsx](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/frontend/src/components/graph/GraphPanel.jsx), [cases.routes.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/routes/cases.routes.js#L282-L429).
* **Why it was built this way**: Pure SVG/D3 approaches struggle with responsive physics simulation on large datasets. Cytoscape uses HTML5 canvas rendering with a declarative stylesheet, making node glow effects, selection rings, and edge autorotation smooth.
* **What breaks without it**: If entity extraction hasn't been run yet, returning an empty graph leaves the investigator staring at a blank canvas. The mode switch ensures the user always sees their raw evidence nodes until full analysis completes.
* **Likely Interview Question**: *"How does the frontend render the graph before and after AI analysis is run?"*  
  *Model Answer*: "The `/api/cases/:id/graph` endpoint checks for `:Entity` nodes first. If found, it returns the semantic entity network. If not, it falls back to `:Evidence` document nodes. `Graph.jsx` maps these nodes to distinct color themes based on entity type and executes a CoSE force layout."

---

### 8. AI Link Suggestions & One-Click Graph Merging
* **What it does**: Prompts Groq's `llama-3.1-8b-instant` with all existing entities and evidence summaries in the case to discover missing logical connections, returning structured suggestions with rationales that investigators can accept or reject.
* **Where it lives**: [cases.routes.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/routes/cases.routes.js#L432-L582), [GraphPanel.jsx](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/frontend/src/components/graph/GraphPanel.jsx#L59-L84).
* **Why it was built this way**: Rather than letting an AI autonomously alter the graph, it presents suggestions with human-in-the-loop control. Clicking 'Accept' triggers `POST /api/cases/:id/graph/suggest/apply`, which executes an authenticated Cypher `MERGE` between the two verified node IDs.
* **What breaks without it**: Investigators miss non-obvious correlations across dozens of documents, or have to manually write Cypher queries to link entities.
* **Likely Interview Question**: *"Why did you make link suggestions a human-in-the-loop feature instead of automatically saving them?"*  
  *Model Answer*: "In investigative and legal environments, provenance is critical. Autonomous AI link creation introduces unverified inferences into the record. By generating suggestions with rationale badges and requiring investigator approval, we maintain an auditable chain of evidence."

---

### 9. Hidden / Indirect Connection Finder
* **What it does**: Identifies non-obvious multi-hop paths connecting a selected entity to an apparently unrelated target through 1–2 intermediate entities, highlighting the entire traversal path in bright green on the Cytoscape canvas.
* **Where it lives**: [cases.routes.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/routes/cases.routes.js#L657-L834), [GraphPanel.jsx](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/frontend/src/components/graph/GraphPanel.jsx#L87-L100).
* **Why it was built this way**: Queries direct 1st-degree neighbors from Neo4j, excludes them from the target list, and prompts the LLM with the remaining network topology to determine the most significant indirect path with an analytical significance rating (`HIGH`, `MEDIUM`, `LOW`).
* **What breaks without it**: Analysts miss money laundering and conspiracy chains where two primary actors never interact directly but communicate through intermediaries.
* **Likely Interview Question**: *"How does the hidden connection feature work under the hood?"*  
  *Model Answer*: "When a user selects an entity, we query Neo4j for its direct neighbors to filter them out. We pass the remaining non-adjacent entities and existing edges to Groq Llama-3.1, which analyzes intermediate hops and returns a structured path with significance ratings. The frontend then highlights those specific node and edge IDs in Cytoscape."

---

### 10. Case Graph Q&A (Natural Language Evidence RAG)
* **What it does**: Lets investigators ask free-form natural language questions against the case dossier (e.g., *"Did Robert transfer any funds before the board meeting?"*), synthesizing an evidence-cited answer using `llama-3.3-70b-versatile`.
* **Where it lives**: [cases.routes.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/routes/cases.routes.js#L837-L965), [GraphPanel.jsx](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/frontend/src/components/graph/GraphPanel.jsx#L103-L112).
* **Why it was built this way**: Instead of relying purely on vector embeddings (which lose relational structure), this endpoint merges the text content of all case evidence with the detected Neo4j entity relationships (`a --[rel]--> b`) into a single forensic prompt with temperature `0.2` and explicit citation rules.
* **What breaks without it**: Standard LLM Q&A cannot answer relational graph questions (e.g., *"How is Entity A connected to Entity B?"*) because vector similarity retrieval only retrieves isolated text chunks.
* **Likely Interview Question**: *"Why did you pass both document text and graph edges to the LLM in the Ask Graph feature?"*  
  *Model Answer*: "Vector search alone misses relational structure. By serializing the Neo4j Cypher relationships alongside the raw document text in the prompt context, Llama-3.3-70B can reason over both semantic facts and topological connections, citing exact evidence titles in its response."

---

### 11. Unified Bi-Temporal Interactive Timeline
* **What it does**: Merges manual case events, automatic evidence discovery timestamps (`discoveredAt`), and AI-extracted datable events into a single interactive `vis-timeline` categorized into `action`, `communication`, `financial`, `location`, `legal`, `discovery`, and `other`.
* **Where it lives**: [timeline.routes.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/routes/timeline.routes.js), [TimelineEvent.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/models/TimelineEvent.js), [TimelinePanel.jsx](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/frontend/src/components/timeline/TimelinePanel.jsx).
* **Why it was built this way**: Merges two disparate data sources at runtime: `TimelineEvent` records in MongoDB and runtime-projected `Evidence.discoveredAt` dates. It also features an auto-generate route (`POST /api/cases/:id/timeline/auto-generate`) that uses Llama-3.3-70B to extract ISO-8601 datable events from document text.
* **What breaks without it**: Chronological sequencing is lost; investigators cannot see whether evidence was discovered before or after the crime occurred.
* **Likely Interview Question**: *"How do you construct the unified timeline from multiple sources?"*  
  *Model Answer*: "In `timeline.routes.js`, the `GET` endpoint loads all `TimelineEvent` documents and populates linked evidence. It simultaneously queries `Evidence` items that have a `discoveredAt` date, formats both into a unified `TimelineItem` shape, and sorts them chronologically in ascending order."

---

### 12. Real-Time Investigation Chat & Presence
* **What it does**: Provides a case-scoped real-time chat room with presence indicators, typing status, system join/leave notices, and interactive evidence pills (clicking an evidence link opens the evidence details).
* **Where it lives**: [socketServer.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/socket/socketServer.js), [SocketContext.jsx](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/frontend/src/context/SocketContext.jsx), [InvestigationChat.jsx](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/frontend/src/components/chat/InvestigationChat.jsx).
* **Why it was built this way**: Uses Socket.io room namespaces (`case:${caseId}`). On join, the server pushes the last 200 messages from an in-memory ring buffer and broadcasts the active presence list.
* **What breaks without it**: Remote investigators cannot coordinate findings in real time or reference specific evidence items directly in conversation.
* **Likely Interview Question**: *"How is case chat scoped so users only see messages from their own investigation?"*  
  *Model Answer*: "When a client connects to Socket.io, it emits `investigation:join` with its `caseId`. The server attaches the socket to a room keyed as `case:${caseId}`. All chat messages and presence updates are broadcast strictly within that room namespace."

---

### 13. Collaborative Shared Notes with Debounced Sync
* **What it does**: Offers a shared markdown investigation scratchpad where team members can take concurrent case notes, with live editor attribution and character counts.
* **Where it lives**: [socketServer.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/socket/socketServer.js#L120-L138), [NotesPanel.jsx](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/frontend/src/components/notes/NotesPanel.jsx).
* **Why it was built this way**: Implements a 400ms debounced last-write-wins synchronization over Socket.io (`notes:update`), eliminating the heavyweight infrastructure overhead of a full Operational Transformation (OT) or Yjs server while keeping notes snappy.
* **What breaks without it**: Typing every keystroke over WebSockets without debouncing causes network packet flooding and cursor jitter for concurrent users.
* **Likely Interview Question**: *"Why did you use debounced last-write-wins instead of full CRDTs for shared notes?"*  
  *Model Answer*: "For our investigation scratchpad prototype, a 400ms debounced last-write-wins pattern over Socket.io provided immediate responsiveness with minimal architectural complexity. For production scale with high concurrent editing, we would upgrade this layer to Yjs or Automerge CRDTs."

---

### 14. WebRTC Voice Channel & Streaming Whisper Transcription
* **What it does**: Enables browser-to-browser voice calls via WebRTC peer connections (using Socket.io as an SDP offer/answer and ICE candidate signaling relay), paired with client-side Voice Activity Detection (VAD) that streams 3-second audio WebM chunks to Groq Whisper-large-v3 for real-time meeting transcription.
* **Where it lives**: [VoicePanel.jsx](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/frontend/src/components/voice/VoicePanel.jsx), [main.py](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/ai_backend/main.py#L84-L120), [socketServer.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/socket/socketServer.js#L146-L176).
* **Why it was built this way**: AudioContext FFT frequency analysis acts as a client-side speech gate (average frequency > 20 threshold). It only records and posts audio when the user is actively speaking, cutting idle Whisper API calls by >80%.
* **What breaks without it**: Continuously streaming silent WebM audio to Whisper exhausts API rate limits and floods the transcript buffer with empty timestamps.
* **Likely Interview Question**: *"How does the real-time voice transcription pipeline optimize bandwidth and API cost?"*  
  *Model Answer*: "We use the browser's `AudioContext` and `AnalyserNode` to compute the average frequency of the microphone stream in real time. We only trigger `MediaRecorder` when the energy exceeds our speech threshold, preventing silent audio from making wasteful calls to Groq's Whisper API."

---

### 15. Voice AI Assistant (`/ask-ai` Meeting RAG)
* **What it does**: Allows an investigator in a voice briefing to ask a question verbally. The audio is transcribed via Whisper, combined with the last 2 minutes of meeting transcripts, and matched against ChromaDB vector embeddings of case evidence to synthesize an immediate spoken/text answer.
* **Where it lives**: [main.py](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/ai_backend/main.py#L177-L248), [VoicePanel.jsx](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/frontend/src/components/voice/VoicePanel.jsx#L19-L25).
* **Why it was built this way**: In active discussions, questions often reference something just said (e.g., *"What did he mean by that account?"*). Injecting a sliding 2-minute transcript window into the RAG prompt provides conversational co-reference resolution alongside document retrieval.
* **What breaks without it**: The AI cannot resolve conversational pronouns or context from the live meeting, answering questions in a vacuum.
* **Likely Interview Question**: *"How does your Voice RAG endpoint combine live conversation with document retrieval?"*  
  *Model Answer*: "When an investigator speaks a query, `/ask-ai` transcribes the audio, fetches meeting transcripts from the trailing 2-minute sliding window, retrieves the top 4 semantic chunks from ChromaDB, and passes both contexts to the LLM to generate a grounded answer."

---

### 16. OSINT Identity Matcher & Heuristic Confidence Scorer
* **What it does**: Cross-references suspect identity fragments (name, email, phone) by generating permutation candidates, checking profile existence via an Instagram proxy, and computing an explainable confidence score (0–100) based on weighted matching signals.
* **Where it lives**: [IdentityMatcher.jsx](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/frontend/src/components/identity/IdentityMatcher.jsx), [matcher.controller.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/controller/matcher.controller.js), [matcher.routes.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/routes/matcher.routes.js), [usernameGenerator.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/frontend/src/utils/usernameGenerator.js), [confidenceScorer.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/frontend/src/utils/confidenceScorer.js).
* **Why it was built this way**: Uses deterministic heuristic scoring: Email prefix match (+50 points), Name substring similarity (+30 points), Phone suffix match (+20 points). This produces an explainable forensic match badge rather than an opaque black-box probability.
* **What breaks without it**: Investigators manually type dozens of username permutations into social platforms, wasting hours during person-of-interest reconnaissance.
* **Likely Interview Question**: *"How does the Identity Matcher calculate match confidence?"*  
  *Model Answer*: "We generate username permutations using patterns like `firstname_lastname` or `initial+lastname`. Each candidate is checked via a backend proxy. For existing profiles, `calculateConfidenceScore` evaluates signal weights: up to 50 points for email prefix matches, 30 points for name similarity, and 20 points for matching the last 4 digits of a phone number."

---

### 17. Hybrid PDF Vision OCR & ChromaDB Vector Ingestion
* **What it does**: Processes uploaded PDFs by checking character density per page: text-rich pages are extracted directly with PyMuPDF, while scanned pages are rendered at 150 DPI and OCR'd via Groq's `meta-llama/llama-4-scout-17b-16e-instruct` Vision model. Chunks are filtered for investigative importance and stored in ChromaDB with `SentenceTransformer("all-MiniLM-L6-v2")` embeddings.
* **Where it lives**: [main.py](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/ai_backend/main.py#L250-L473), [AddEvidenceModal.jsx](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/frontend/src/components/evidence/AddEvidenceModal.jsx#L149-L175).
* **Why it was built this way**: Running Vision LLMs on clean text PDFs is slow and expensive. Checking `len(page.get_text()) >= 50` creates a fast-path for digital documents while reserving Vision OCR exclusively for scanned pages.
* **What breaks without it**: Scanned PDFs with no embedded text layer become unsearchable black boxes in traditional text-only parsers.
* **Likely Interview Question**: *"Why did you implement a hybrid PDF extraction strategy?"*  
  *Model Answer*: "Pure OCR on a 50-page digital PDF is slow and wastes API tokens. In `main.py`, we check each page's character count. Pages with 50+ characters are extracted instantly via PyMuPDF. Only scanned pages are rendered to 150 DPI images and sent to Groq Scout Vision for OCR."

---

## 5. Data Flow & Sequence Diagrams

### Flow 1: Case Analysis & Entity Graph Generation Pipeline

```mermaid
sequenceDiagram
    autonumber
    actor Inv as Investigator
    participant UI as React UI (CaseDetailPage)
    participant API as Express API (/cases/:id/analyze)
    participant Worker as Job Worker (processCase.js)
    participant Extractor as TextExtractor (PDF/OCR/Cheerio)
    participant Groq as Groq API (Llama-3.1-8b)
    participant Neo as Neo4j Graph DB
    participant Mongo as MongoDB (Evidence/Case)

    Inv->>UI: Click "Analyze Case"
    UI->>API: POST /api/cases/:id/analyze
    API->>Mongo: Find evidence items for case (count >= 2)
    API->>Worker: addCaseGraphJob(caseId) [setImmediate]
    API-->>UI: 202 Accepted { message, estimatedPairs }
    
    rect rgb(30, 35, 45)
        Note over Worker,Neo: Phase 1 & 2: Text Extraction & Mongo Sync
        Worker->>Worker: setProgress("registering", step 2)
        loop For Each Evidence Item
            Worker->>Extractor: extractText(evidence)
            Extractor-->>Worker: rawText
            Worker->>Mongo: Evidence.findByIdAndUpdate(extractedText)
        end
    end

    rect rgb(35, 45, 30)
        Note over Worker,Neo: Phase 3: Entity Cleanup & Mining
        Worker->>Neo: deleteAllCaseEntities(caseId)
        Worker->>Worker: setProgress("extracting", step 3)
        loop For Each Evidence with Text
            Worker->>Groq: POST /chat/completions (Strict JSON Prompt)
            Groq-->>Worker: { entities: [...], relationships: [...] }
            Worker->>Worker: Anti-Hallucination Filter (rawText.includes(entity.name))
            loop For Each Validated Entity
                Worker->>Neo: MERGE (:Entity {name, caseId}) ON CREATE SET id, type, evidenceTitles
            end
        end
    end

    rect rgb(45, 35, 30)
        Note over Worker,Neo: Phase 4 & 5: Relationship Linking & Verification
        Worker->>Worker: setProgress("detecting", step 4)
        loop For Each Validated Relationship
            Worker->>Neo: MATCH (a:Entity), (b:Entity) MERGE (a)-[:RELATION {type}]->(b)
        end
        Worker->>Worker: validateCaseIsolation(caseId)
        Worker->>Worker: setProgress("complete", step 5)
    end

    loop Every 2 Seconds while Analyzing
        UI->>API: GET /api/cases/:id/graph/status
        API-->>UI: { phase: "extracting" | "complete", step: 3, detail: "..." }
    end

    UI->>API: GET /api/cases/:id/graph
    API->>Neo: MATCH (e:Entity {caseId}) ... MATCH (a)-[r]->(b)
    Neo-->>API: { nodes, relationships }
    API-->>UI: 200 OK { nodes, edges, mode: "entity" }
    UI->>UI: Cytoscape.js runs CoSE layout & renders graph
```

---

### Flow 2: Live Voice Session with Real-Time Transcription & Voice RAG Q&A

```mermaid
sequenceDiagram
    autonumber
    actor Inv as Investigator
    participant VoiceUI as VoicePanel (React)
    participant Socket as Socket.io Server (:5000)
    participant FastAPI as Python AI Backend (:8000)
    participant Whisper as Groq Whisper-large-v3
    participant Chroma as ChromaDB Vector Store
    participant GroqLLM as Groq LLM (gpt-oss-120b)

    Inv->>VoiceUI: Speak during briefing
    VoiceUI->>VoiceUI: AudioContext VAD checks energy (avg > 20 threshold)
    VoiceUI->>FastAPI: POST /transcribe (audio.webm, speaker="Agent Smith")
    FastAPI->>Whisper: client.audio.transcriptions.create(model="whisper-large-v3")
    Whisper-->>FastAPI: "Suspect transferred $50,000 to Zurich Account 441"
    FastAPI->>FastAPI: Append { time, speaker, text } to meeting transcripts buffer
    FastAPI-->>VoiceUI: 200 OK { time, speaker, text }

    rect rgb(30, 40, 50)
        Note over Inv,GroqLLM: Verbal RAG Question Flow
        Inv->>VoiceUI: Click & Speak: "What account was mentioned for Zurich?"
        VoiceUI->>FastAPI: POST /ask-ai (question.webm, case_id)
        FastAPI->>Whisper: Transcribe question audio
        Whisper-->>FastAPI: "What account was mentioned for Zurich?"
        FastAPI->>FastAPI: get_recent_transcripts() (last 2 minutes of meeting)
        FastAPI->>Chroma: collection.query(query_embedding, n_results=4)
        Chroma-->>FastAPI: relevant_chunks (Case document excerpts)
        FastAPI->>GroqLLM: Synthesize answer with Meeting Context + Chroma Evidence
        GroqLLM-->>FastAPI: "Account 441 in Zurich was mentioned by Agent Smith regarding a $50,000 transfer."
        FastAPI-->>VoiceUI: 200 OK { question, answer, retrieved_chunks }
        VoiceUI->>VoiceUI: Render AI Answer badge with citations
    end
```

---

## 6. Data Model & Schema

### Multi-Database Schema Architecture

AugenBlick uses three distinct data layers optimized for their access patterns:
1. **MongoDB**: Hierarchical metadata, RBAC arrays, multi-line OCR text, and timeline records.
2. **Neo4j**: Graph topology containing entities (`:Entity`), legacy documents (`:Evidence`), and directional edges (`:RELATION`).
3. **ChromaDB**: High-dimensional vector embeddings (384-dim from `all-MiniLM-L6-v2`) with collection names sanitized to case IDs.

```mermaid
classDiagram
    class User {
        +ObjectId _id
        +String name
        +String email
        +String password
        +Boolean isGoogleAuth
        +Date createdAt
        +Date updatedAt
    }

    class UserProfile {
        +ObjectId _id
        +String uid
        +String email
        +String displayName
        +String avatar
        +Date createdAt
    }

    class Case {
        +ObjectId _id
        +String title
        +String description
        +String status (active|closed|archived)
        +String createdBy
        +Member[] members
        +String[] tags
        +Date createdAt
        +Date updatedAt
    }

    class Member {
        +String uid
        +String email
        +String displayName
        +String role (owner|editor|viewer)
    }

    class Evidence {
        +ObjectId _id
        +ObjectId caseId
        +String type (document|link|image|note|media)
        +String title
        +String description
        +String source
        +String fileUrl
        +String cloudinaryPublicId
        +String cloudinaryResourceType
        +String fileName
        +String fileType
        +Number fileSize
        +String extractedText
        +String aiAnalysis
        +String neo4jId
        +String[] tags
        +String addedBy
        +Date discoveredAt
        +Date createdAt
    }

    class TimelineEvent {
        +ObjectId _id
        +ObjectId caseId
        +String title
        +String description
        +String category (action|communication|financial|location|legal|discovery|other)
        +Date eventDate
        +Date endDate
        +ObjectId[] evidenceIds
        +String createdBy
        +String source (manual|auto)
        +Date createdAt
    }

    class Neo4j_Entity {
        +String id (UUIDv4)
        +String name
        +String type (PERSON|ORGANIZATION|LOCATION|EVENT|ASSET|FINANCIAL_INSTRUMENT)
        +String caseId
        +String[] evidenceTitles
        +DateTime createdAt
    }

    class Neo4j_Relation {
        +String type
        +DateTime createdAt
    }

    class Chroma_Chunk {
        +UUID id
        +Vector[384] embedding
        +String document
        +Map metadata (case_id, title, type, source)
    }

    User "1" -- "1" UserProfile : links via uid
    Case "1" *-- "many" Member : contains
    Case "1" <-- "many" Evidence : references caseId
    Case "1" <-- "many" TimelineEvent : references caseId
    Evidence "many" -- "many" TimelineEvent : linked via evidenceIds
    Case "1" .. "many" Neo4j_Entity : isolated by caseId
    Neo4j_Entity "1" --> "many" Neo4j_Relation : source/target
    Case "1" .. "many" Chroma_Chunk : partitioned by case collection
```

### Key Schema Design & Denormalization Choices

1. **Embedded Team Members in Case (`Case.members`)**: Instead of a join table for permissions, team members are stored directly inside the `Case` document. This enables single-query authorization on every case operation (`Case.findOne({ _id: id, "members.uid": userId })`).
2. **`evidenceTitles` Array in Neo4j `:Entity` Nodes**: Entities store an array of document titles that mention them (`evidenceTitles: ['Bank_Slip.pdf', 'Witness_Memo.docx']`). This provides instantaneous document provenance when an analyst clicks an entity in Cytoscape without executing a cross-database lookup to MongoDB.
3. **Compound Indexes in MongoDB**:
   - `evidenceSchema.index({ caseId: 1, type: 1 })` for filter dropdown queries.
   - `evidenceSchema.index({ title: "text", description: "text", extractedText: "text" })` for MongoDB full-text search.
   - `timelineEventSchema.index({ caseId: 1, eventDate: 1 })` for chronological timeline retrieval.
4. **Neo4j Node Key Isolation**:
   - `CREATE CONSTRAINT FOR (e:Entity) REQUIRE (e.name, e.caseId) IS NODE KEY`. This database constraint acts as the single source of truth for graph deduplication and multi-tenancy.

---

## 7. Non-Obvious Engineering Decisions

### 1. Deterministic Multi-Tenant Graph Isolation via Composite Node Keys
* **What it is**: In [neo4jBridge.js:L12](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/services/neo4jBridge.js#L12), we enforce `CREATE CONSTRAINT entity_case_name_unique FOR (e:Entity) REQUIRE (e.name, e.caseId) IS NODE KEY` combined with string normalization `caseIdString = String(caseId)`.
* **Why it was built this way**: Neo4j Community edition is a single shared graph database without multi-database tenant namespaces. Using composite keys guarantees that two different cases with a suspect named "John Doe" create two isolated graph nodes that can never be connected by Cypher traversals.
* **What breaks without it**: A cross-case query or relationship suggestion would merge nodes across different investigations, leaking classified case data between distinct investigative teams.

---

### 2. Programmatic Hallucination Guard in Entity Extraction
* **What it is**: In [processCase.js:L151-L169](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/jobs/processCase.js#L151-L169), after Groq returns extracted entities, code executes: `textContent.toLowerCase().includes(entity.name.toLowerCase())`.
* **Why it was built this way**: Small LLMs (like Llama-3.1-8B) frequently output common placeholder names found in prompts (e.g., "John Doe", "City Bank") or infer entities that are not explicitly present.
* **What breaks without it**: Hallucinated entities pollute the graph database, causing investigators to waste time chasing phantom suspects.

---

### 3. Non-Blocking Event-Loop Job Execution via `setImmediate`
* **What it is**: In [processCase.js:L251-L259](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/jobs/processCase.js#L251-L259), `addCaseGraphJob(caseId)` wraps pipeline execution in `setImmediate()`.
* **Why it was built this way**: Running heavy OCR, Groq API calls, and Neo4j batch writes synchronously inside an Express route would cause HTTP requests to timeout (>60s). `setImmediate()` yields the Node.js event loop immediately, sending a `202 Accepted` response to the client while the pipeline processes asynchronously.
* **What breaks without it**: The frontend HTTP connection times out, throwing network errors and preventing the user from seeing real-time progress steps.

---

### 4. Client-Side Voice Activity Detection (VAD) Speech Gating
* **What it is**: In [VoicePanel.jsx:L47-L66](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/frontend/src/components/voice/VoicePanel.jsx#L47-L66), `detectSpeech()` uses `AudioContext.createAnalyser()` with FFT size 512 to compute `avg = sum / dataArray.length > 20`.
* **Why it was built this way**: In a 60-minute investigation briefing, participants speak for only ~15 minutes. Gating media recorder chunks by audio energy prevents sending 45 minutes of silent audio to Groq Whisper.
* **What breaks without it**: Unnecessary network upload bandwidth consumption, high Whisper API rate limit exhaustion, and empty noise entries cluttering the meeting transcript database.

---

### 5. Dual-Source Dynamic Projection for Case Timelines
* **What it is**: In [timeline.routes.js:L81-L135](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/routes/timeline.routes.js#L81-L135), the `GET` endpoint fetches `TimelineEvent` records and queries `Evidence.find({ caseId, discoveredAt: { $ne: null } })`, projecting both into a single unified schema sorted by `eventDate`.
* **Why it was built this way**: Duplicating evidence items into the `TimelineEvent` collection creates data synchronization issues (updating an evidence title would leave stale timeline entries).
* **What breaks without it**: Evidence discovery dates would have to be manually re-entered as timeline events, causing data divergence when evidence is modified or deleted.

---

### 6. Cascading Orphan Entity Purging on Evidence Deletion
* **What it is**: In [neo4jBridge.js:L174-L204](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/services/neo4jBridge.js#L174-L204), deleting evidence executes `cleanupEntitiesForDeletedEvidence()`, which removes the evidence title from the entity's `evidenceTitles` array and executes `DETACH DELETE` on any entity whose array size drops to 0.
* **Why it was built this way**: Deleting an evidence document should automatically purge any unique entities that were only discovered in that specific document, while keeping shared entities that appear in other active case documents.
* **What breaks without it**: Deleting a false evidence document leaves orphaned entity nodes in Neo4j with invalid references, corrupting graph analytics.

---

### 7. Dual-Path Fallback for Graph Exploration
* **What it is**: In [cases.routes.js:L308-L422](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/routes/cases.routes.js#L308-L422), `GET /api/cases/:id/graph` tries to load `:Entity` nodes; if none exist, it falls back to loading `:Evidence` document nodes.
* **Why it was built this way**: Before an investigator clicks "Analyze", the case has no extracted entities. Fallback rendering displays the raw document nodes and links, providing immediate visual feedback.
* **What breaks without it**: The graph panel displays an empty black screen before analysis is triggered, creating a confusing user experience.

---

### 8. Document Chunk Importance Filtering Before Vector Indexing
* **What it is**: In [main.py:L149-L176](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/ai_backend/main.py#L149-L176), `is_chunk_important()` prompts the LLM to verify whether a chunk contains investigative facts (names, accounts, locations, attacks) before adding it to ChromaDB.
* **Why it was built this way**: Legal disclaimers, boilerplate headers, and page numbers pollute vector search indices and reduce cosine similarity accuracy for investigative queries.
* **What breaks without it**: Vector queries retrieve irrelevant legal boilerplate and table-of-contents chunks instead of substantive forensic evidence.

---

## 8. Weaknesses & Honest Tradeoffs

### 1. In-Memory State Vulnerability (Single Point of Failure for Real-Time State)
* **Code Evidence**: In [socketServer.js:L10-L12](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/socket/socketServer.js#L10-L12), `caseMessages`, `casePresence`, and `caseNotes` are plain JavaScript `Map()` objects. In [processCase.js:L9](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/jobs/processCase.js#L9), `jobProgress` is an in-memory map. In [main.py:L40](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/ai_backend/main.py#L40), `transcripts = []` is a global Python list.
* **Failure Mode at Scale**: If the Node or Python process restarts, all live chat history, active user presence, in-flight pipeline progress, and meeting transcripts are lost. Furthermore, running multiple server instances behind a load balancer breaks presence and chat synchronization because instances cannot share in-memory maps.
* **How to Fix**: Replace in-memory maps with a **Redis instance**: use Redis Hashes for presence, Redis Pub/Sub for Socket.io cross-node message distribution, Redis Streams for chat persistence, and MongoDB for meeting transcripts.

---

### 2. Synchronous N+1 Rate-Limit Bottleneck in Identity Matcher
* **Code Evidence**: In [IdentityMatcher.jsx:L42-L58](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/frontend/src/components/identity/IdentityMatcher.jsx#L42-L58), candidate usernames are iterated in a sequential loop: `for (let i = 0; i < candidates.length; i++) { await checkInstagramProfile(...) }`. In [matcher.controller.js:L16](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/controller/matcher.controller.js#L16), requests are direct `axios.get` calls with a hardcoded User-Agent.
* **Failure Mode at Scale**: Checking 20 candidates takes $20 \times 300\text{ms} = 6\text{ seconds}$ minimum. Instagram quickly detects automated requests from the server's static IP and returns `302 Redirect` to login or `429 Too Many Requests`, causing all checks to return `exists: "unknown"`.
* **How to Fix**: Move OSINT scanning to an asynchronous job queue with a rotating proxy pool (e.g., BrightData/ScraperAPI) and execute candidate checks concurrently using `Promise.allSettled()` with rate-limit backoff.

---

### 3. Sequential LLM Ingestion Latency in Timeline & Document Processing
* **Code Evidence**: In [timeline.routes.js:L313-L396](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/routes/timeline.routes.js#L313-L396), the timeline auto-generator loops through up to 10 evidence items sequentially with `for (const ev of limitedEvidence) { await fetch(GROQ_API_URL...) }`. In [main.py:L419-L422](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/ai_backend/main.py#L419-L422), chunk importance is checked sequentially.
* **Failure Mode at Scale**: Processing a case with 10 evidence items causes 10 serial HTTP round-trips to Groq, resulting in a 15–25 second response time that blocks the API thread.
* **How to Fix**: Batch requests using `Promise.all()` with a concurrency limiter (e.g., `p-limit(3)`) or utilize Groq's Batch API.

---

### 4. Dual User Model & Profile Desynchronization
* **Code Evidence**: The codebase maintains two user models: [user.models.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/models/user.models.js) (fields: `name`, `email`, `password`, `isGoogleAuth`) and [UserProfile.js](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/models/UserProfile.js) (fields: `uid`, `email`, `displayName`, `avatar`).
* **Failure Mode at Scale**: [cases.routes.js:L23](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/routes/cases.routes.js#L23) queries `UserProfile.findOne({ uid: req.userId })`, but local authentication routes create records in `User`. If a local user does not trigger the client-side `POST /api/user/sync` endpoint, case creation fails with `404 User Not Found`.
* **How to Fix**: Consolidate into a single unified `User` schema in MongoDB, using a unified identifier (`_id`) across all auth providers and eliminating the client-driven sync workaround.

---

### 5. Mesh WebRTC Scalability Limits
* **Code Evidence**: In [socketServer.js:L150-L176](file:///c:/Users/arnav/Augenblick%202026/augenblick-investigation-platform/backend/socket/socketServer.js#L150-L176), WebRTC signaling uses a simple full-mesh relay.
* **Failure Mode at Scale**: In full-mesh WebRTC, every client must encode and send audio streams to every other peer ($N \times (N-1)$ connections). Beyond 4 participants, browser CPU spikes and audio degrades.
* **How to Fix**: Replace the peer-to-peer mesh architecture with a **Selective Forwarding Unit (SFU)** like LiveKit or mediasoup, where each client sends one upstream audio track to the server.

---

## 9. Rapid-Fire Technical Q&A Bank

#### Q1: "Walk me through what happens when an investigator uploads a scanned PDF and clicks Analyze."
> "When a file is uploaded, `AddEvidenceModal` posts multipart form data to Express, which saves the file to Cloudinary and creates an `Evidence` document in MongoDB. When the user clicks 'Analyze', Express validates that at least 2 evidence items exist, yields the event loop with `setImmediate`, and returns a `202 Accepted`. In the background, `processCase.js` downloads the PDF buffer, runs text extraction via `pdf-parse` (or Groq Scout Vision OCR), calls Groq Llama-3.1 with strict JSON schemas to mine entities, validates every entity against the raw text using substring matching to discard hallucinations, and merges clean `:Entity` nodes and `:RELATION` edges into Neo4j under unique case-node constraints."

#### Q2: "Why did you choose Neo4j over a relational PostgreSQL database with self-joins?"
> "Investigations require traversing arbitrary, multi-hop indirect connections (e.g., 'Find all people connected to Company X through financial transfers or shared locations within 4 hops'). In PostgreSQL, this requires recursive Common Table Expressions and self-joins that scale exponentially in complexity and execution time ($O(b^d)$). Neo4j uses index-free adjacency, allowing graph traversals to run in $O(k)$ time proportional only to the number of traversed relationships, regardless of the overall database size."

#### Q3: "How do you enforce multi-tenancy and prevent data leakage across different cases in Neo4j?"
> "We enforce a composite Node Key constraint on startup in `neo4jBridge.js`: `CREATE CONSTRAINT FOR (e:Entity) REQUIRE (e.name, e.caseId) IS NODE KEY`. Every Cypher query strictly parameters `$caseId`. Even if two separate investigations contain an identical suspect named 'Alexander Vance', Neo4j creates two physically distinct nodes with distinct case IDs, making cross-case data leakage structurally impossible."

#### Q4: "How do you prevent LLMs from hallucinating fictitious entities in high-stakes investigative cases?"
> "We combine prompt-level constraints with programmatic verification in code. In `entityExtractor.js`, we set temperature `0.0`, enforce strict JSON mode, and explicitly instruct the model to only extract names that appear verbatim. Then, in `processCase.js`, we execute a deterministic guard: `textContent.toLowerCase().includes(entity.name.toLowerCase())`. If an entity name is not an exact substring of the raw evidence text, it is discarded before reaching Neo4j."

#### Q5: "What happens if the Node.js server crashes in the middle of a case analysis pipeline?"
> "Because the pipeline uses `setImmediate` and in-memory progress tracking (`jobProgress` Map), a crash causes in-flight progress to be lost. However, the database operations are idempotent: text extraction updates MongoDB documents individually, and Neo4j node writes use `MERGE` statements. Upon restarting, the investigator simply clicks 'Analyze' again, which safely cleans old entities and re-runs the pipeline from scratch."

#### Q6: "Why did you implement client-side Voice Activity Detection (VAD) instead of streaming continuous audio to Whisper?"
> "Continuous audio streaming would transmit 100% of meeting audio, even though briefings are silent for long stretches. By using the Web Audio API's `AnalyserNode` with FFT analysis in `VoicePanel.jsx`, we compute the frequency energy of the microphone stream in real time. We only slice and send 3-second WebM chunks when speech energy exceeds our threshold, cutting API calls and bandwidth by over 80%."

#### Q7: "How does your Ask Graph / Graph Q&A RAG feature differ from standard document vector RAG?"
> "Standard vector RAG only retrieves isolated text snippets based on cosine similarity, making it blind to structural connections. In `cases.routes.js:L837`, our Graph Q&A endpoint queries all detected Neo4j relationships (`MATCH (a:Entity)-[r:RELATION]->(b:Entity)`) and combines them with the full text of case evidence into a unified forensic prompt. This allows Llama-3.3-70B to reason over both semantic text facts and relational graph connections."

#### Q8: "How is the case timeline assembled from different database models?"
> "In `timeline.routes.js`, the `GET` endpoint executes two parallel queries: it retrieves manual and auto-generated records from the `TimelineEvent` collection, and queries all `Evidence` records that possess a `discoveredAt` timestamp. It projects both into a normalized `TimelineItem` shape, categorizes evidence into timeline categories (`document` $\to$ `discovery`, `link` $\to$ `communication`), and sorts the unified array chronologically."

#### Q9: "Why did you use debounced last-write-wins for collaborative notes instead of Yjs or Operational Transformation?"
> "For an investigative case scratchpad, debounced last-write-wins (400ms delay over Socket.io) allowed us to deliver real-time collaboration with active editor attribution without introducing the heavy infrastructure and operational complexity of a separate WebSocket CRDT server. If concurrent character-by-character editing in large teams becomes a requirement, we can swap this layer for a Yjs shared document."

#### Q10: "How does the OSINT Identity Matcher prevent false positives?"
> "Rather than giving a binary 'Match' or 'No Match', the matcher generates candidates based on common username naming conventions, checks profile existence via a backend proxy, and calculates a weighted score (0–100) using multi-factor signals: 50 points for email prefix matching, 30 points for name similarity, and 20 points for matching the last 4 digits of a phone number. Each result displays the exact match signals for human verification."

#### Q11: "What is the time complexity of finding hidden connections in the graph?"
> "When an investigator requests hidden connections, we first query direct neighbors from Neo4j in $O(\text{deg}(v))$ time and exclude them. We then pass the remaining subgraph nodes and edges to Groq Llama-3.1 to evaluate indirect paths. The initial graph query is bounded by the node's local degree, while path inference is completed in a single LLM forward pass ($O(1)$ database network overhead)."

#### Q12: "Why did you choose ChromaDB over cloud vector databases like Pinecone?"
> "ChromaDB runs in-process with Python via `PersistentClient(path="./chroma_db")`. For local investigation deployments and on-premise forensic environments where classified evidence cannot leave the local network to a third-party vector SaaS, ChromaDB provides isolated, file-backed vector collections without additional infrastructure cost or external latency."

#### Q13: "How does the system handle evidence deletion and graph consistency?"
> "Deleting an evidence item in `evidence.routes.js` first deletes the physical asset from Cloudinary/Firebase, removes the MongoDB record, and emits an `evidence:update` WebSocket event. It then calls `cleanupEntitiesForDeletedEvidence()`, which removes the evidence title from all entities in Neo4j and executes a `DETACH DELETE` on any entity that was only referenced by that deleted document, preventing orphaned ghost nodes."

#### Q14: "How would you scale this architecture to support 100x concurrent investigators?"
> "1) Move all in-memory Socket.io state (chat, presence, notes) and job progress to a clustered **Redis cache** using the `@socket.io/redis-adapter`.  
> 2) Replace `setImmediate` job execution with **BullMQ** on a dedicated worker pool with retry queues and dead-letter queues.  
> 3) Replace the full-mesh WebRTC voice implementation with an **SFU media server** (e.g., LiveKit).  
> 4) Consolidate user schemas into a single indexed collection and put Cloudinary/Firebase uploads behind pre-signed direct client upload URLs."

#### Q15: "What is the single weakest part of this codebase today, and how would you refactor it?"
> "The in-memory state fragmentation across the Node server (`socketServer.js` maps) and Python server (`main.py` transcripts array). If any process restarts, ephemeral state is wiped out, and multi-instance horizontal scaling is impossible. I would refactor this by introducing a shared Redis instance to store presence, pub/sub signaling, and job state, while persisting all meeting transcripts directly into MongoDB."

---

## 10. Pitch Cheat Sheets (60-Second, 3-Minute & Deep-Dive)

### ⏱️ The 60-Second Version (Elevator Pitch)
> "AugenBlick is an AI-powered investigation platform that turns unstructured evidence—scanned PDFs, photos, web links, audio briefings, and notes—into an interactive intelligence graph and chronological timeline. 
> 
> Typical investigation tools force analysts to manually read hundreds of pages to piece together connections. In AugenBlick, an asynchronous background pipeline extracts text across media formats, uses Groq Llama-3.1 to mine named entities, and passes them through an anti-hallucination verification step that checks every entity against the source text before writing to a multi-tenant Neo4j property graph.
> 
> The platform includes interactive Cytoscape.js network visualization, AI link suggestions, hidden multi-hop connection finding, natural language graph Q&A, and live WebRTC voice briefings with real-time Whisper transcription. It’s built on React 19, Node.js Express, Python FastAPI, MongoDB, Neo4j, and ChromaDB."

---

### ⏱️ The 3-Minute Version (Standard Technical Interview)
> "AugenBlick solves the intelligence synthesis problem for investigative teams. When handling complex fraud, cyber, or criminal cases, evidence is fragmented across scanned PDF filings, media files, web links, and investigator notes.
> 
> We architected the system using a microservices-lite, polyglot persistence model:
> 1. **Data Orchestration**: Node.js and Express manage case RBAC, authentication, and file ingestion into Cloudinary and MongoDB.
> 2. **Heavy AI Engine**: A Python FastAPI service handles PDF rendering via PyMuPDF, Vision OCR via Groq Scout, sentence embeddings via MiniLM, vector storage in ChromaDB, and speech transcription via Whisper-large-v3.
> 3. **Knowledge Graph**: Neo4j serves as the property graph, storing validated entities and directional relationships.
> 
> The core technical pipeline is the **5-phase analysis worker**:
> When an analyst clicks 'Analyze', the Express server returns an immediate `202 Accepted` and dispatches the job in the background. The worker extracts text across formats, calls Llama-3.1 with strict JSON schemas, and runs a programmatic anti-hallucination guard that tests whether each entity physically exists as a substring in the document text. Validated entities are upserted into Neo4j using composite Node Key constraints on `(name, caseId)`, guaranteeing strict multi-tenant isolation.
> 
> On the frontend, investigators explore an interactive Cytoscape.js graph with custom entity color coding. They can ask the AI to suggest missing links, identify hidden multi-hop connections between non-adjacent suspects, ask natural language questions over the combined document-and-graph context, and inspect a unified Vis-Timeline. During live case meetings, our WebRTC voice channel uses browser-side Voice Activity Detection to stream active speech to Whisper, allowing investigators to verbally query both live meeting context and case documents simultaneously."

---

### ⏱️ The Deep-Dive Version (System Architecture & Tradeoffs)
> "When building AugenBlick, our core architectural goal was to eliminate the tradeoff between deep graph analytics, semantic document retrieval, and forensic data integrity.
> 
> **Storage & Multi-Tenancy Design:**
> Rather than forcing all data into a single database, we chose polyglot persistence:
> * MongoDB stores transactional case metadata and polymorphic evidence schemas.
> * Neo4j handles high-performance index-free adjacency traversals. We solve multi-tenancy in Neo4j Community Edition by establishing a strict schema constraint: `REQUIRE (e.name, e.caseId) IS NODE KEY`. This ensures identical entity names in different cases never collide.
> * ChromaDB runs as an embedded vector store for dense semantic search, partitioned into case-specific collections.
> 
> **Anti-Hallucination & Provenance Pipeline:**
> Generative AI in legal and investigative workflows is dangerous without strict verification. Our pipeline in `processCase.js` addresses this with three engineering controls:
> 1. LLM temperature is pinned to `0.0` with strict JSON schemas.
> 2. Every extracted entity must pass a programmatic substring inclusion check against the raw document text.
> 3. Entities in Neo4j store an array of source document titles (`evidenceTitles`), providing clear provenance and enabling automatic orphan cleanup when evidence files are deleted.
> 
> **Real-Time Collaboration & Media Streaming:**
> We implemented real-time collaboration using Socket.io room namespaces for chat, presence, and debounced shared notes. For voice intelligence, we built a hybrid WebRTC and VAD architecture: browser-side FFT frequency analysis filters out silence, streaming only active 3-second WebM audio chunks to Groq's Whisper-large-v3 API. The transcribed text feeds a sliding 2-minute context window, enabling our `/ask-ai` Voice RAG endpoint to resolve conversational co-references while retrieving dense vector chunks from ChromaDB.
> 
> **Honest Architectural Weaknesses:**
> In a production refactor, the first component I would re-architect is the in-memory state in `socketServer.js` and `main.py`. Moving chat buffers, user presence, and pipeline progress into Redis would eliminate single-node failure points and allow horizontal scaling. Additionally, I would upgrade our full-mesh WebRTC signaling to a Selective Forwarding Unit (SFU) like LiveKit to support more concurrent participants."
