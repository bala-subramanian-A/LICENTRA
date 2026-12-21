# LICENTRA — AI-Powered Food Business Compliance Platform

**Simplifying FSSAI registration and food business compliance through AI, automation and multilingual voice assistance.**

LICENTRA is an AI-powered compliance platform designed to make food business registration and regulatory compliance easier, more accessible and less time-consuming.

With an integrated AI Copilot and multilingual speech recognition, LICENTRA helps food business owners understand compliance requirements, provide registration details through natural speech and prepare structured FSSAI registration applications for final user verification.

---

## 🚀 Key Features

### 🤖 LICENTRA Copilot AI
- AI-powered compliance assistance.
- Helps users understand FSSAI registration requirements.
- Provides guidance on food business licensing and compliance.
- Offers an interactive conversational experience.

### 🎙️ Multilingual Speech Recognition
- Supports speech input in multiple Indian languages.
- Understands spoken information and converts it into structured data.
- Helps users who may find conventional form-based applications difficult.
- Makes the registration process more accessible.

### 📋 AI-Assisted FSSAI Registration
- Collects business information through conversational input.
- Extracts relevant information from recognized speech.
- Converts information into structured registration fields.
- Prepares application details for user review.
- Requires final user verification before submission.

### 🏢 Business Management
- Create and manage business profiles.
- Maintain business and premises information.
- Organize business compliance information.

### 📊 Compliance Assessment
- FSSAI-focused compliance assessment.
- Tracks assessment progress and status.
- Helps identify relevant compliance requirements.

### 📁 Document Management
- Organize compliance-related documents.
- Track document status.
- Maintain business-specific document records.

### 📑 Compliance Reports
- Generate structured compliance summaries.
- Present important highlights and action items.
- Help users understand their next steps.

---

## 💡 The Problem

Many small food business owners face difficulties with:
- Understanding FSSAI registration requirements.
- Navigating complicated online application forms.
- Understanding regulatory terminology.
- Providing information through English-only interfaces.
- Managing compliance documents and requirements.

Traditional digital processes can be challenging for people with limited technical or digital literacy.

## 💡 Our Solution

LICENTRA combines AI assistance, multilingual speech recognition and compliance management into one platform.

**How it works:**

1. **Start a conversation:** The user interacts with LICENTRA Copilot.
2. **Speak naturally:** The user provides business details in a supported Indian language.
3. **AI processes the input:** Speech is recognized and converted into structured information.
4. **Application preparation:** The platform uses the extracted information to populate relevant FSSAI registration fields.
5. **User verification:** The user reviews and corrects the information.
6. **Final submission:** The application proceeds only after user confirmation, through the supported submission workflow.

---

## 🛠️ Technology Stack

The following technologies are used in the LICENTRA project. Refer to the source code for the exact versions and integrations.

| Layer | Technology |
|---|---|
| Frontend | Next.js / React |
| Language | TypeScript |
| Styling | Tailwind CSS |
| Backend | Python / FastAPI |
| Database | Supabase |
| Authentication | Supabase Auth |
| AI Assistant | AI integration |
| Speech Recognition | Multilingual speech recognition integration |
| API Communication | REST API |

---

## 🏗️ Project Architecture

```text
                 USER
                   |
          +--------+--------+
          |                 |
       Text Input       Voice Input
          |                 |
          |          Speech Recognition
          |                 |
          +--------+--------+
                   |
             LICENTRA AI
                COPILOT
                   |
          Information Extraction
                   |
          Structured Business Data
                   |
          FSSAI Application Form
                   |
           USER VERIFICATION
                   |
           Final Confirmation
                   |
          Supported Submission
                   |
          Compliance Management
                   |
             SUPABASE
```

---

## 📂 Project Structure

```text
LICENTRA/
│
├── frontend/
│   └── src/
│       ├── app/
│       ├── components/
│       ├── lib/
│       └── types/
│
├── backend/
│   └── app/
│       ├── api/
│       ├── schemas/
│       ├── services/
│       └── main.py
│
├── README.md
└── ...
```

*The structure above highlights the main application directories; consult the repository for the complete structure.*

---

## ⚙️ Getting Started

### Prerequisites

- Node.js and npm
- Python 3.10+
- Supabase project
- Required AI and speech recognition service credentials

### 1. Clone the Repository

```bash
git clone (https://github.com/bala-subramanian-A/LICENTRA)
cd LICENTRA
```

### 2. Set Up the Backend

```bash
cd backend
python -m venv .venv
```

Activate the virtual environment:

**Windows PowerShell**
```powershell
.\.venv\Scripts\Activate.ps1
```

Install dependencies:

```bash
pip install -r requirements.txt
```

Configure the required environment variables using your project's environment configuration.

Start the backend:

```bash
uvicorn app.main:app --reload
```

### 3. Set Up the Frontend

Open another terminal:

```bash
cd frontend
npm install
```

Configure the frontend environment variables using the project's environment configuration.

Start the development server:

```bash
npm run dev
```

Open the local URL displayed in your terminal.

---

## 🔐 Security

- Authentication through Supabase Auth.
- Database access controlled through Row Level Security (RLS).
- Backend-managed privileged database operations.
- Environment variables used for sensitive configuration.
- User verification before final application submission.

**Never commit API keys, service-role keys, passwords or other secrets to GitHub.**

---

## 🌍 Impact

LICENTRA aims to:

- Make FSSAI registration more accessible.
- Reduce difficulties associated with conventional form-based applications.
- Support business owners who prefer regional Indian languages.
- Simplify compliance information management.
- Reduce the effort required to prepare registration applications.

---

## 🔮 Future Scope

Potential future improvements include:

- Expanded Indian language support.
- Improved AI-powered document extraction.
- Automated compliance reminders.
- More regulatory frameworks beyond FSSAI.
- Enhanced application status tracking.
- Deeper integration with official government registration workflows.

---

## ⚠️ Disclaimer

LICENTRA is an AI-assisted compliance platform. AI-generated information and extracted registration details may contain errors and must be verified by the user.

LICENTRA does not guarantee regulatory approval. Official licensing decisions remain with the relevant government authorities.

---

## 👨‍💻 Project

**LICENTRA — Making Food Business Compliance Smarter and More Accessible.**

Built with the vision of simplifying regulatory processes for food business owners through artificial intelligence, voice technology and accessible digital experiences.

**If you find this project interesting, consider giving the repository a ⭐!**
