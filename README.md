# 🤖 AI Code Mentor

Hệ thống Trợ giảng Lập trình Thông minh theo phương pháp gợi mở sư phạm (**Socratic AI Mentor**), tích hợp trình biên dịch & chấm code trực tuyến (Online Judge / Web IDE) và hệ thống quản lý học tập dành cho sinh viên & giảng viên ngành CNTT.

---

## 🌟 Tổng Quan Kiến Trúc & Công Nghệ

Dự án được xây dựng theo kiến trúc Client - Server tách biệt:

- **`ai-mentor-fe` (Frontend)**:
  - Framework & Tooling: **React 19**, **Vite**, **TypeScript**, **TailwindCSS**.
  - Code Editor: **Monaco Editor** (`@monaco-editor/react`).
  - Giao diện & Hiệu ứng: Icon **Lucide React**, **Heroicons**, animation **GSAP**, toán học **KaTeX**.
  - Tối ưu tải trang: Code-splitting với `lazy()` và `Suspense` cho Teacher, Admin Dashboard và Student Workspace.

- **`ai-mentor-be` (Backend API & Judge Service)**:
  - API Framework: **FastAPI** (Python), **Pydantic v2**, tự động sinh tài liệu Swagger / OpenAPI.
  - Cơ sở dữ liệu: **PostgreSQL 16** (kèm Connection Pool chịu tải cao) hoặc dự phòng nhanh bằng **SQLite** cho môi trường local development không cài Docker.
  - ORM & Migration: **SQLAlchemy 2.x** và **Alembic**.
  - Asynchronous Code Judge: **Redis** broker + **Celery Worker** hỗ trợ xếp hàng chấm bài bất đồng bộ tránh nghẽn luồng.
  - Khởi chạy Production: Hỗ trợ multi-worker với **Gunicorn** + **UvicornWorker**.
  - AI Mentor: Tích hợp Google **Gemini API** (`gemini-3.8-flash` / Gemini Interactions API) hướng dẫn sư phạm Socratic (kèm mock fallback khi không có API key).

- **`docker-compose.yml`**: Khởi chạy nhanh cụm container PostgreSQL 16 và Redis 7 cho backend.

```text
AI-Code-Mentor/
├── ai-mentor-fe/       # Mã nguồn giao diện Frontend (React 19 + Vite + TypeScript)
├── ai-mentor-be/       # Mã nguồn Backend API (FastAPI + SQLAlchemy + Celery)
├── docker-compose.yml  # File khởi chạy PostgreSQL 16 & Redis 7 container
└── README.md           # Hướng dẫn tổng quan & cài đặt hệ thống
```

---

## 📋 Yêu Cầu Môi Trường (Prerequisites)

- **Node.js**: Phiên bản `>= 18.x` (khuyến nghị `20.x` hoặc mới hơn) & **npm**.
- **Python**: Phiên bản `>= 3.10` (khuyến nghị `3.11`, `3.12` hoặc `3.14`).
- **Git**.
- *(Tùy chọn nhưng khuyến nghị)*: **Docker** & **Docker Compose** (để chạy PostgreSQL và Redis). Nếu không dùng Docker, hệ thống hỗ trợ fallback trực tiếp sang **SQLite**.

---

## 🚀 Hướng Dẫn Cài Đặt & Khởi Chạy Chi Tiết

### BƯỚC 1: Clone kho mã nguồn

```bash
git clone https://github.com/KhaiPham312/AI-Code-Mentor.git
cd AI-Code-Mentor
```

---

### BƯỚC 2: Cấu hình và khởi chạy Backend (`ai-mentor-be`)

1. **Di chuyển vào thư mục backend:**
   ```bash
   cd ai-mentor-be
   ```

2. **Tạo và kích hoạt môi trường ảo Python (Virtual Environment):**
   - **Trên Windows (PowerShell / Command Prompt):**
     ```powershell
     python -m venv venv
     venv\Scripts\activate
     ```
   - **Trên Linux / macOS:**
     ```bash
     python3 -m venv venv
     source venv/bin/activate
     ```

3. **Cài đặt dependencies:**
   ```bash
   pip install -r requirements.txt
   ```

4. **Tạo file cấu hình môi trường `.env`:**
   ```bash
   # Windows (CMD / PowerShell):
   copy .env.example .env

   # Linux / macOS:
   cp .env.example .env
   ```

   > 💡 **Lưu ý chọn Cơ sở dữ liệu trong file `.env`:**
   > - **Cách 1: Dùng Docker (Khuyến nghị)**: Khởi chạy PostgreSQL và Redis bằng lệnh:
   >   ```bash
   >   docker compose up -d
   >   ```
   >   Giữ nguyên `DATABASE_URL` mặc định:
   >   ```env
   >   DATABASE_URL="postgresql+psycopg2://postgres:postgrespassword@localhost:5432/ai_mentor"
   >   REDIS_URL="redis://localhost:6379/0"
   >   USE_ASYNC_QUEUE=True
   >   ```
   > - **Cách 2: Chạy Local nhanh không cần Docker (Dùng SQLite)**:
   >   Mở `.env` và đổi thành:
   >   ```env
   >   DATABASE_URL="sqlite:///./database/ai_mentor.db"
   >   USE_ASYNC_QUEUE=False
   >   ```
   >
   > *(Nếu muốn sử dụng mô hình AI Gemini thật, điền API key vào mục `GEMINI_API_KEY=""`. Nếu để trống, hệ thống sẽ tự động dùng bộ giả lập Socratic Mock AI)*.

5. **Khởi tạo cơ sở dữ liệu và nạp dữ liệu mẫu (Seed Data):**
   ```bash
   python scripts/seed_data.py
   ```

6. **Khởi chạy Backend Server:**
   - **Chế độ phát triển (Development):**
     ```bash
     uvicorn app.main:app --reload --port 8000
     ```
   - **Chế độ tải cao Multi-Worker (Linux/macOS):**
     ```bash
     ./start_server.sh
     ```
   - **Chạy Celery Judge Worker (Nếu bật hàng đợi Redis `USE_ASYNC_QUEUE=True`):**
     Mở thêm một terminal mới trong `ai-mentor-be/`:
     ```bash
     # Trên Linux / macOS:
     ./start_judge_worker.sh

     # Hoặc chạy trực tiếp trên Windows / Linux:
     celery -A app.core.celery_app worker --loglevel=info
     ```

   * **Backend API Base URL**: `http://localhost:8000/api/v1`
   * **Swagger UI tương tác**: `http://localhost:8000/docs`
   * **ReDoc**: `http://localhost:8000/redoc`

---

### BƯỚC 3: Cài đặt và khởi chạy Frontend (`ai-mentor-fe`)

Mở một cửa sổ **Terminal mới** từ thư mục gốc của dự án:

1. **Di chuyển vào thư mục frontend:**
   ```bash
   cd ai-mentor-fe
   ```

2. **Cấu hình file môi trường `.env`:**
   ```bash
   # Windows (CMD / PowerShell):
   copy .env.example .env

   # Linux / macOS:
   cp .env.example .env
   ```
   *Nội dung trong `.env`:*
   ```env
   VITE_API_BASE_URL=http://localhost:8000/api/v1
   ```

3. **Cài đặt các gói thư viện (npm packages):**
   ```bash
   npm install
   ```

4. **Khởi chạy Frontend Dev Server:**
   ```bash
   npm run dev
   ```
   * Mở trình duyệt truy cập: **`http://localhost:5173`** (hoặc port được hiển thị trên terminal).

---

## 🔑 Tài Khoản Đăng Nhập Mẫu (Seed Accounts)

Hệ thống cung cấp sẵn các tài khoản mẫu tương ứng 3 vai trò phân quyền:

| Vai trò | Tên đăng nhập | Email | Mật khẩu mặc định | Quyền hạn chính |
| :--- | :--- | :--- | :--- | :--- |
| **Học sinh (Student)** | `student` | `student@hnue.edu.vn` | `123456` | Làm bài tập, chạy test mẫu (Web IDE), nộp bài, Chat gợi ý cùng AI Mentor |
| **Giáo viên (Teacher)** | `teacher` | `teacher@hnue.edu.vn` | `123456` | Quản lý lớp học, ngân hàng bài tập, thống kê nộp bài & tiến độ học viên |
| **Quản trị viên (Admin)** | `admin` | `admin@hnue.edu.vn` | `123456` | Quản trị người dùng, cấu hình Sandbox & LLM, xem audit logs hệ thống |

> *Mẹo: Bạn cũng có thể bấm nút **"Đăng ký"** ngay trên giao diện đăng nhập để tạo tài khoản mới.*

---

## 💡 Luồng Trải Nghiệm & Tính Năng Nổi Bật

1. **Xác thực & Điều hướng mượt mà:**
   - Hệ thống tự động lưu token và đồng bộ URL trạng thái (`/workspace/:id`, `/teacher`, `/admin`, `/submissions`, `/settings`).
2. **Không gian làm bài Web IDE (`StudentWorkspace`):**
   - Trình soạn thảo Monaco Editor hỗ trợ đa ngôn ngữ (Python, C++, Java, JS,...).
   - Tích hợp **Run Code**: Chạy thử test case mẫu với sandbox bảo mật, phát hiện lỗi biên dịch/thời gian chạy.
   - Nút **Submit**: Chấm toàn bộ test case (kể cả test case ẩn) theo cơ chế đồng bộ hoặc hàng đợi bất đồng bộ (Celery).
3. **Trợ lý AI Mentor gợi mở (Socratic Method):**
   - Hướng dẫn tư duy từng bước, phân tích nguyên nhân lỗi, gợi ý trường hợp biên (edge cases) và độ phức tạp thuật toán qua KaTeX ($O(N)$, $O(\log N)$).
   - Không đưa ra đáp án trực tiếp nhằm rèn luyện tư duy tự giải quyết vấn đề cho sinh viên.
