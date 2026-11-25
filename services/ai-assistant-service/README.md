# AI Assistant Service (`ai-assistant-service`)

## 1. Tổng quan
`ai-assistant-service` là dịch vụ Trợ lý Học tập AI thông minh của hệ thống. Service cung cấp khả năng hội thoại hỏi đáp kiến thức theo ngữ cảnh môn học (hỗ trợ Streaming/SSE) và các tính năng AI chuyên biệt giúp sinh viên lập kế hoạch, chia nhỏ mục tiêu, tối ưu lịch tự học, phân tích kết quả học tập, tóm tắt tài liệu và tạo bộ câu hỏi ôn tập.

- **Base Path qua Gateway**: `/api/v1/ai`
- **Port mặc định (Internal)**: `8004` (`AI_SERVICE_URL` trên `api-gateway`)
- **Xác thực**: Nhận thông tin định danh sinh viên qua header `X-User-Id` được chuyển tiếp từ `api-gateway` (hỗ trợ fallback giải mã JWT Bearer trong môi trường dev).
- **Streaming**: Hỗ trợ phản hồi theo thời gian thực qua giao thức Server-Sent Events (`text/event-stream`), kết hợp `X-Accel-Buffering: no` tại `api-gateway`.

---

## 2. Đặc tả RESTful API (Public qua `api-gateway`)

### 2.1. Nhóm API Hội thoại & Hỏi đáp
Phục vụ các tác vụ: *Hỏi đáp kiến thức học tập với AI*, *Quản lý lịch sử hội thoại*.

| Phương thức | Endpoint | Mô tả chức năng |
| :--- | :--- | :--- |
| `GET` | `/api/v1/ai/conversations` | Lấy danh sách lịch sử các cuộc hội thoại với AI. |
| `POST` | `/api/v1/ai/conversations` | Tạo phiên hội thoại mới (có thể gắn ngữ cảnh với một `courseId` cụ thể). |
| `GET` | `/api/v1/ai/conversations/{conversationId}/messages` | Lấy toàn bộ tin nhắn trong một cuộc hội thoại. |
| `POST` | `/api/v1/ai/conversations/{conversationId}/messages` | Gửi câu hỏi/tin nhắn cho AI và nhận phản hồi (hỗ trợ Server-Sent Events / Streaming response). |
| `DELETE` | `/api/v1/ai/conversations/{conversationId}` | Xóa cuộc hội thoại. |

---

### 2.2. Nhóm API Tính năng AI Chuyên biệt
Phục vụ các nhánh mở rộng (`<<Extend>>`) của tác vụ *Tương tác với AI*.

| Phương thức | Endpoint | Mô tả chức năng |
| :--- | :--- | :--- |
| `POST` | `/api/v1/ai/task-breakdown` | **(Chia nhỏ mục tiêu lớn thành Task hằng ngày)** Nhận đầu vào là mục tiêu lớn (VD: tên đồ án, kỳ thi, khoảng thời gian, `courseId`), AI trả về danh sách các sub-tasks chi tiết theo từng ngày. |
| `POST` | `/api/v1/ai/task-breakdown/apply` | Sinh viên xác nhận danh sách sub-tasks do AI gợi ý -> Service tự động gọi sang `task-service` để lưu toàn bộ vào danh sách công việc hằng ngày. |
| `POST` | `/api/v1/ai/schedule-optimizer` | **(Gợi ý & Tối ưu hóa lịch tự học trong tuần)** AI tự động lấy thời khóa biểu và danh sách task đang tồn đọng của sinh viên để sinh ra lịch biểu tự học tối ưu cho các khung giờ trống trong tuần. |
| `POST` | `/api/v1/ai/academic-advisor` | **(Phân tích kết quả & Nhận lời khuyên cải thiện)** AI thu thập dữ liệu GPA, điểm thành phần các môn và tiến độ công việc để phân tích điểm mạnh/yếu và đưa ra lời khuyên cải thiện. |
| `POST` | `/api/v1/ai/materials/{materialId}/summarize` | **(Tóm tắt tài liệu bằng AI)** Trích xuất nội dung từ tài liệu môn học và tạo bản tóm tắt các ý chính (Key Takeaways). |
| `POST` | `/api/v1/ai/materials/{materialId}/quizzes` | **(Tạo câu hỏi ôn tập bằng AI)** Sinh bộ câu hỏi trắc nghiệm (Multiple Choice) hoặc Flashcard từ tài liệu bài giảng để sinh viên tự kiểm tra kiến thức. |

---

## 3. Giao tiếp Nội bộ (Outbound Internal API Calls)
Để thu thập ngữ cảnh học tập của sinh viên và thực thi các hành động tự động, `ai-assistant-service` gọi nội bộ sang `academic-service` và `task-service` qua mạng nội bộ (không đi qua `api-gateway`):

| Service cung cấp | Phương thức & Endpoint nội bộ | Tính năng AI sử dụng | Mục đích sử dụng |
| :--- | :--- | :--- | :--- |
| **`academic-service`** | `GET /internal/academic/users/{userId}/schedule` | `schedule-optimizer`, Chat Agent | Lấy lịch học cố định trên trường của sinh viên để AI tìm khung giờ trống trong tuần. |
| **`academic-service`** | `GET /internal/academic/users/{userId}/performance-summary` | `academic-advisor`, Chat Agent | Lấy dữ liệu GPA các kỳ, danh sách môn đang học và điểm thành phần để AI phân tích và đưa lời khuyên. |
| **`academic-service`** | `GET /internal/academic/materials/{materialId}/content` | `summarize`, `quizzes`, RAG Indexing | Lấy đường dẫn file hoặc nội dung văn bản (`extractedText`) của tài liệu môn học để AI tóm tắt, tạo câu hỏi ôn tập và đánh chỉ mục RAG. |
| **`task-service`** | `GET /internal/tasks/users/{userId}/workload` | `schedule-optimizer`, `academic-advisor`, Chat Agent | Lấy danh sách các task chưa hoàn thành, các deadline sắp tới và lịch tự học để AI tối ưu lịch học và phân tích hiệu suất. |
| **`task-service`** | `POST /internal/tasks/bulk-create` | `task-breakdown/apply`, `schedule-optimizer` | Tạo hàng loạt task mới khi sinh viên bấm áp dụng kết quả từ tính năng `AI Task Breakdown` hoặc `Gợi ý lịch tự học`. |

---

## 4. Kiến trúc Công nghệ AI Áp dụng

`ai-assistant-service` không chỉ gọi LLM đơn thuần mà kết hợp nhiều kỹ thuật AI hiện đại nhằm đảm bảo **độ chính xác học thuật**, **tính cá nhân hóa theo dữ liệu thực** và **kiểm soát chi phí token**:

### 4.1. Hybrid Contextual RAG (Retrieval-Augmented Generation)
Phục vụ tính năng **Hỏi đáp kiến thức theo tài liệu môn học (`courseId` / `materialId`)**:
- **Contextual Chunking**: Văn bản trích xuất (`extractedText`) từ `academic-service` được chia đoạn (chunk) theo ranh giới ngữ nghĩa (đoạn văn/heading) với kích thước mục tiêu **500–800 tokens**, phần chồng lấp (**overlap**) **100–150 tokens**. Mỗi chunk được gắn thêm metadata ngữ cảnh (`[Môn học: ... | Tài liệu: ... | Phần: ...]`) trước khi tạo vector embedding để không bị mất mạch kiến thức khi tách đoạn.
- **Hybrid Search (Vector + Keyword)**:
  - **Semantic Search**: Sử dụng **PostgreSQL + `pgvector`** (chỉ mục `HNSW`, phép đo Cosine Similarity) để tìm các đoạn có ý nghĩa tương đồng ngay cả khi sinh viên đặt câu hỏi khác từ khóa trong slide.
  - **Lexical / Keyword Search**: Kết hợp PostgreSQL Full-Text Search (`tsvector` / `GIN`) hoặc BM25 để bắt chính xác mã môn học, thuật ngữ chuyên ngành, công thức hoặc tên hàm/biến.
- **Reciprocal Rank Fusion (RRF) & Reranking**: Hợp nhất điểm xếp hạng từ Vector Search và Keyword Search bằng công thức RRF (`score = 1 / (k + rank_vector) + 1 / (k + rank_keyword)`), chọn top-K đoạn ngữ cảnh liên quan nhất (ví dụ Top 5–8 chunks) đưa vào Prompt.
- **Source Citations (Trích dẫn nguồn)**: Phản hồi của AI bắt buộc đính kèm nguồn tham chiếu (`materialId`, `title`, `chunkIndex`, đoạn trích ngắn) để sinh viên kiểm chứng kiến thức.

### 4.2. OpenRouter Unified Gateway & Multi-Model Routing
Sử dụng **OpenRouter (`https://openrouter.ai/api/v1`)** làm cổng AI hợp nhất (tương thích hoàn toàn với **OpenAI SDK**):
- **Task-based Model Routing**: Tối ưu chi phí và tốc độ bằng cách điều phối model phù hợp cho từng nghiệp vụ:
  - **Fast / Cost-effective Models** (VD: `google/gemini-2.5-flash`, `openai/gpt-4o-mini`): Dùng cho chat hỏi đáp thông thường, tóm tắt tài liệu ngắn, tạo flashcard/quiz, hoặc sinh tiêu đề hội thoại.
  - **Reasoning / High-accuracy Models** (VD: `anthropic/claude-sonnet-4`, `openai/gpt-4o`, `google/gemini-2.5-pro`): Dùng cho `academic-advisor`, `schedule-optimizer`, `task-breakdown` phức tạp hoặc suy luận từ nhiều tài liệu.
  - **Embedding Models** (VD: `openai/text-embedding-3-small` hoặc `baai/bge-m3` qua OpenRouter/Embeddings endpoint): Dùng tạo vector `1536` hoặc `1024` chiều cho RAG.
- **Auto-Fallback & Resilience**: Cấu hình mảng `models` dự phòng của OpenRouter (`extra_body.models` / fallback chain) kèm retry theo cấp số nhân (exponential backoff) để dịch vụ không bị gián đoạn khi một provider gặp rate-limit (`429`) hoặc lỗi tạm thời (`5xx`).

### 4.3. Agentic Tool Calling (Function Calling)
Thay vì nhồi toàn bộ dữ liệu học tập vào mọi tin nhắn chat (gây lãng phí token và nhiễu ngữ cảnh), trợ lý hội thoại được trang bị **Tool Calling**:
- AI tự động quyết định khi nào cần gọi công cụ nội bộ dựa trên câu hỏi của sinh viên:
  - `get_student_schedule(startDate, endDate)`: Gọi `academic-service` khi sinh viên hỏi *"Tuần này mình rảnh lúc nào?"*, *"Mai học phòng mấy?"*.
  - `get_academic_performance()`: Gọi `academic-service` khi sinh viên hỏi *"GPA hiện tại của mình bao nhiêu?"*, *"Môn nào đang có nguy cơ rớt?"*.
  - `get_pending_workload(days)`: Gọi `task-service` khi sinh viên hỏi *"Mình còn deadline nào gấp không?"*.
  - `search_course_materials(courseId, query)`: Truy vấn kho vector RAG khi sinh viên hỏi kiến thức chuyên môn của môn học.
- Vòng lặp Agent giới hạn số bước tối đa (`MAX_TOOL_ITERATIONS = 5`) và gửi event trạng thái về UI (VD: *"Đang kiểm tra thời khóa biểu của bạn..."*) qua SSE trước khi stream câu trả lời.

### 4.4. Structured Outputs & JSON Schema Enforcement
Các API chuyên biệt (`/task-breakdown`, `/schedule-optimizer`, `/academic-advisor`, `/summarize`, `/quizzes`) không trả text tự do mà phải trả JSON chuẩn xác để Frontend render UI tương tác (Kanban preview, Calendar slots, Quiz player):
- Sử dụng `response_format: { type: "json_schema", json_schema: ... }` (hoặc Tool Output Schema) qua OpenRouter.
- Kết hợp kiểm tra nghiêm ngặt ở tầng ứng dụng bằng **Zod** (TypeScript) hoặc **Pydantic** (Python).
- **Self-Healing Validation Retry**: Nếu model trả về JSON sai kiểu hoặc thiếu trường, hệ thống tự động gửi lại thông báo lỗi schema cho LLM tự sửa (tối đa 1–2 lần) trước khi trả lỗi `ERR_AI_INVALID_OUTPUT`.

### 4.5. Neuro-Symbolic Schedule Optimization (Thuật toán Ràng buộc + LLM)
LLM rất dễ tính sai khung giờ hoặc xếp trùng lịch học cố định. Vì vậy `/api/v1/ai/schedule-optimizer` áp dụng kiến trúc **2 giai đoạn (Neuro-Symbolic)**:
1. **Giai đoạn 1 — Deterministic Constraint Solver (Thuật toán tất định)**:
   - Lấy `occurrences` lịch học trên trường từ `academic-service` và `scheduledSelfStudy` từ `task-service`.
   - Áp dụng ràng buộc cá nhân của sinh viên (giờ ngủ nghỉ, khung giờ ưu tiên sáng/chiều/tối, thời lượng nghỉ giữa ca) để tính ra danh sách chính xác các **Free Time Slots** (VD: `Thứ 3 14:00–17:00`).
2. **Giai đoạn 2 — LLM Semantic Planner**:
   - Đưa danh sách `Free Time Slots` hợp lệ + `pendingTasks` (độ ưu tiên, `dueDate`, `estimatedMinutes`) vào LLM.
   - LLM chỉ được phép gán task vào các `slotId` có sẵn, áp dụng nguyên lý **Pomodoro / Time-blocking** (chia phiên 45–90 phút, ưu tiên task gần deadline hoặc môn có nguy cơ thấp điểm) và sinh lý do gợi ý dễ hiểu cho sinh viên.
   - Kiểm tra hậu kiểm (Post-validation) đảm bảo không có slot nào bị trùng giờ trước khi lưu nháp (`ai_plan_proposals`) để sinh viên bấm Apply sang `POST /internal/tasks/bulk-create`.

### 4.6. Conversational Memory & Context Injection
- **Sliding Window + Rolling Summary**: Chỉ nạp `N` tin nhắn gần nhất (VD: 10–12 messages) vào context window; các lượt chat cũ hơn được tóm tắt định kỳ thành `rolling_summary` lưu trong `ai_conversations` để vừa nhớ mạch hội thoại dài vừa tiết kiệm chi phí token.
- **Course Context Binding**: Khi cuộc hội thoại gắn `courseId`, hệ thống tự động tiêm thông tin môn học (tên môn, mã học phần, điểm thành phần hiện tại nếu có) vào System Prompt và giới hạn phạm vi tìm kiếm RAG theo môn đó.

### 4.7. Real-Time SSE Streaming Protocol (`text/event-stream`)
Endpoint `POST /api/v1/ai/conversations/{conversationId}/messages` hỗ trợ streaming theo chuẩn Event-Stream:
- `event: status` — Trạng thái xử lý nội bộ (VD: `{"step": "searching_materials", "message": "Đang tra cứu tài liệu môn học..."}`).
- `event: token` — Từng mảnh nội dung văn bản sinh ra theo thời gian thực (`{"delta": "..."}`).
- `event: citations` — Danh sách nguồn tài liệu RAG đã sử dụng (`{"sources": [...]}`).
- `event: done` — Kết thúc luồng, trả về `messageId`, `usage` (tokens/cost) và metadata hoàn chỉnh.
- `event: error` — Thông báo lỗi chuẩn hóa nếu quá trình stream gặp sự cố.

### 4.8. Academic Guardrails, Content Hashing & Artifact Caching
- **Anti-Hallucination Guardrails**: Cấm AI tự suy đoán điểm số, CPA, môn tiên quyết hoặc lịch học. Mọi số liệu học vụ phải trích xuất từ Tool/Internal API; khi tài liệu không đề cập câu trả lời, AI phải nói rõ không tìm thấy trong tài liệu môn học.
- **Content Hashing (SHA-256)**: Khi lập chỉ mục RAG cho `CourseMaterial`, hệ thống băm `SHA-256` nội dung `extractedText`. Nếu hash không đổi, bỏ qua bước gọi Embedding API để tránh tốn phí trùng lặp.
- **Artifact Caching**: Lưu trữ kết quả `summarize` và `quizzes` theo `(materialId, contentHash, configHash)` để phục vụ tức thì nếu sinh viên mở lại bản tóm tắt hoặc bộ đề đã tạo mà tài liệu chưa thay đổi.

---

## 5. Luồng Xử lý Chính (Architecture Flows)

### 5.1. Luồng Agentic Chat & Hybrid RAG (SSE Streaming)
```mermaid
sequenceDiagram
    autonumber
    actor Student as Sinh viên (Web App)
    participant GW as api-gateway (:8000)
    participant AI as ai-assistant-service (:8004)
    participant DB as PostgreSQL + pgvector
    participant Acad as academic-service
    participant Task as task-service
    participant OR as OpenRouter API

    Student->>GW: POST /api/v1/ai/conversations/{id}/messages
    GW->>AI: Proxy + X-User-Id (SSE enabled)
    AI->>DB: Tải conversation, rolling_summary & N messages gần nhất
    AI-->>Student: SSE event: status ("Đang phân tích yêu cầu...")
    AI->>OR: Chat Completion + Tools Definition

    alt AI yêu cầu gọi Tool (VD: RAG hoặc Dữ liệu học tập)
        OR-->>AI: tool_calls (search_course_materials / get_performance / get_workload)
        AI-->>Student: SSE event: status ("Đang tra cứu dữ liệu...")
        par Thu thập ngữ cảnh
            AI->>DB: Hybrid Search (pgvector + FTS -> RRF)
            AI->>Acad: GET /internal/academic/... (nếu cần)
            AI->>Task: GET /internal/tasks/... (nếu cần)
        end
        AI->>OR: Gửi Tool Results (Stream = true)
    end

    loop Streaming Tokens
        OR-->>AI: Token chunk
        AI-->>Student: SSE event: token
    end

    AI->>DB: Lưu user message, assistant message, citations & token usage
    AI-->>Student: SSE event: citations & event: done
```

### 5.2. Luồng Tối ưu Lịch Tự học (Neuro-Symbolic)
```mermaid
flowchart LR
    A[POST /api/v1/ai/schedule-optimizer] --> B[Gọi academic-service: Lịch học tuần]
    A --> C[Gọi task-service: Pending Workload]
    B --> D[Stage 1: Thuật toán tính Free Time Slots]
    C --> D
    D --> E[Stage 2: OpenRouter Structured Output<br/>Phân bổ Task vào Free Slots]
    E --> F[Post-Validation: Kiểm tra không trùng lịch]
    F --> G[Lưu ai_plan_proposals & Trả preview cho Sinh viên]
    G -->|Sinh viên bấm Apply| H[POST /internal/tasks/bulk-create<br/>source: AI_SCHEDULE]
```

---

## 6. Thiết kế Cơ sở dữ liệu (`ai-assistant-service` Database)
Dịch vụ sử dụng **PostgreSQL** kết hợp extension **`pgvector`** (tách biệt database riêng theo kiến trúc Database-per-Service):

| Bảng | Mục đích chính | Các cột trọng tâm |
| :--- | :--- | :--- |
| **`ai_conversations`** | Lưu phiên hội thoại của sinh viên | `id`, `user_id` (`BigInt`), `course_id` (nullable), `title`, `rolling_summary`, `last_message_at`, `created_at` |
| **`ai_messages`** | Lịch sử tin nhắn trong phiên | `id`, `conversation_id`, `role` (`USER`/`ASSISTANT`/`TOOL`), `content`, `citations` (`JSONB`), `tool_calls` (`JSONB`), `model_used`, `prompt_tokens`, `completion_tokens`, `created_at` |
| **`ai_document_chunks`** | Kho tri thức Vector & Full-Text cho RAG | `id`, `user_id`, `course_id`, `material_id`, `content_hash`, `chunk_index`, `chunk_text`, `search_vector` (`tsvector`), `embedding` (`vector(1536)`), `metadata` (`JSONB`) |
| **`ai_material_artifacts`** | Cache kết quả Summarize & Quiz theo tài liệu | `id`, `user_id`, `material_id`, `artifact_type` (`SUMMARY`/`QUIZ`), `content_hash`, `config_hash`, `payload` (`JSONB`), `model_used`, `created_at` |
| **`ai_plan_proposals`** | Lưu bản nháp Task Breakdown / Schedule Optimizer chờ Apply | `id`, `user_id`, `proposal_type` (`TASK_BREAKDOWN`/`SCHEDULE_OPTIMIZER`), `course_id`, `input_params` (`JSONB`), `proposed_tasks` (`JSONB`), `status` (`PENDING`/`APPLIED`/`DISCARDED`), `applied_at` |

---

## 7. Cấu hình Môi trường & OpenRouter (`.env.example`)

```env
PORT=8004
NODE_ENV=development

# Database (PostgreSQL + pgvector)
DATABASE_URL=postgresql://postgres:password@localhost:5432/mentorai_ai_db

# Internal Microservices URLs
ACADEMIC_SERVICE_URL=http://localhost:8002
TASK_SERVICE_URL=http://localhost:8003

# OpenRouter Configuration
OPENROUTER_API_KEY=sk-or-v1-xxxxxxxxxxxxxxxxxxxxxxxx
OPENROUTER_BASE_URL=https://openrouter.ai/api/v1
OPENROUTER_APP_NAME=MentorAI
OPENROUTER_SITE_URL=http://localhost:5173

# Multi-Model Routing
AI_MODEL_CHAT=google/gemini-2.5-flash
AI_MODEL_REASONING=anthropic/claude-sonnet-4
AI_MODEL_FALLBACK=openai/gpt-4o-mini
AI_MODEL_EMBEDDING=openai/text-embedding-3-small

# RAG & Limits
RAG_CHUNK_SIZE_TOKENS=600
RAG_CHUNK_OVERLAP_TOKENS=120
RAG_TOP_K=6
AI_MAX_TOOL_ITERATIONS=5
```

---

## 8. Cân nhắc Ngôn ngữ Triển khai: TypeScript (Node.js) vs. Python (FastAPI)

Vì hệ thống sử dụng **OpenRouter API** (AI inference chạy trên cloud qua HTTP/OpenAI SDK, không tự host mô hình ML nặng bằng PyTorch/CUDA tại local), cả **TypeScript (Node.js)** và **Python (FastAPI)** đều có thể triển khai đầy đủ toàn bộ các công nghệ ở Mục 4:

| Tiêu chí | Node.js + Express + TypeScript | Python + FastAPI |
| :--- | :--- | :--- |
| **Đồng bộ kiến trúc Repo** | **Đồng bộ 100%** với `api-gateway`, `auth-user-service`, `academic-service`, `task-service` và `AGENTS.md`. Dùng chung pattern `X-User-Id`, `ApiResponse`, `AppError`, Prisma/Zod. | Khác stack với 4 service còn lại; cần thiết lập pipeline CI/CD, linter, ORM (`SQLAlchemy`/`Prisma Python`) và Docker image riêng biệt. |
| **Tích hợp OpenRouter & AI** | Rất tốt qua `openai` SDK chính thức, `Vercel AI SDK` (`ai`) hoặc `LangChain.js`. Hỗ trợ native SSE Streaming và Structured Output với `Zod`. | Rất mạnh với hệ sinh thái AI bản địa (`openai`, `LangChain`/`LlamaIndex`, `PydanticAI`, `Instructor`). |
| **Xử lý RAG & Tài liệu** | `academic-service` đã trích xuất sẵn `extracted_text` (PDF/DOCX) lưu DB nên `ai-assistant-service` chủ yếu chunk text, gọi OpenRouter Embedding và query `pgvector`. | Mạnh hơn nếu sau này tự xử lý OCR nâng cao, Parse bảng biểu phức tạp (Unstructured, Docling, PyMuPDF) hoặc chạy model Reranker/Embedding nội bộ. |
| **Tối ưu Lịch & Thuật toán** | Dễ viết thuật toán tìm slot trống (Interval Scheduling) bằng TypeScript thuần và share type trực tiếp với `task-service`/`web-app`. | Mạnh hơn nếu sau này áp dụng bài toán tối ưu toán học nâng cao (`OR-Tools`, `SciPy`) cho xếp lịch phức tạp. |
| **Khuyến nghị cho MentorAI** | **Khuyên dùng** nếu ưu tiên tốc độ tích hợp đồng bộ với các service hiện có, dễ bảo trì 1 ngôn ngữ duy nhất (Full-stack TypeScript). | **Khuyên dùng** nếu muốn mở rộng sâu về AI Engineering/Data Science (tự chạy embedding/reranker local, OCR tài liệu phức tạp, Eval pipeline với Ragas). |
