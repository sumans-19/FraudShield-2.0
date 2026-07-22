# FraudShield AI — Architecture

## System Architecture

```
┌─────────────────────────────────────────────────────┐
│                    Android Device                     │
│                                                       │
│  ┌──────────────┐    ┌──────────────────────────┐    │
│  │ CallReceiver  │───▶│   OverlayService          │    │
│  │ (Broadcast)   │    │   (Foreground Service)    │    │
│  └──────────────┘    │                            │    │
│        ▲              │  ┌──────────────────────┐ │    │
│        │              │  │  FloatingBubble       │ │    │
│  Phone State          │  │  (Compose Overlay)    │ │    │
│  Changes              │  └──────────┬───────────┘ │    │
│                       └─────────────┼─────────────┘    │
│                                     │                   │
│  ┌──────────────────────────────────▼─────────────┐    │
│  │              MainActivity                        │    │
│  │  ┌─────────┐ ┌──────────────┐ ┌─────────────┐ │    │
│  │  │ Splash  │▶│ Permissions  │▶│    Home      │ │    │
│  │  └─────────┘ └──────────────┘ └──────┬──────┘ │    │
│  │                                       │        │    │
│  │  ┌──────────────────┐  ┌─────────────▼──────┐ │    │
│  │  │     Result       │◀─│  Questionnaire     │ │    │
│  │  │  (Risk Meter)    │  │  (Dynamic Flow)    │ │    │
│  │  └──────────────────┘  └────────┬───────────┘ │    │
│  └─────────────────────────────────┼─────────────┘    │
│                                     │                   │
└─────────────────────────────────────┼───────────────────┘
                                      │ HTTP POST
                                      ▼
┌─────────────────────────────────────────────────────┐
│                  FastAPI Backend                       │
│                                                       │
│  ┌──────────┐    ┌──────────────┐    ┌────────────┐ │
│  │  Routes   │───▶│  AI Service   │───▶│ Gemini API │ │
│  │ /analyze  │    │              │    │            │ │
│  └──────────┘    └──────────────┘    └────────────┘ │
│                                                       │
└─────────────────────────────────────────────────────┘
```

## Component Responsibilities

### Android Layer

| Component | Pattern | Responsibility |
|---|---|---|
| `CallReceiver` | BroadcastReceiver | Detects phone state changes (IDLE/RINGING/OFFHOOK) |
| `OverlayService` | LifecycleService | Manages floating bubble lifecycle via WindowManager |
| `FloatingBubble` | Composable | Draggable, expandable overlay UI |
| `QuestionnaireViewModel` | Hilt ViewModel | Manages question flow, answer collection, API calls |
| `QuestionRepository` | Singleton | Builds and navigates the dynamic question tree |
| `ApiRepository` | Singleton | Wraps Retrofit calls with error handling |
| `PermissionManager` | Object | Centralized permission checking and requesting |

### Backend Layer

| Component | Responsibility |
|---|---|
| `main.py` | FastAPI app, CORS, lifespan, routing |
| `routes/analyze.py` | POST /api/analyze endpoint |
| `services/ai_service.py` | Gemini API integration with structured output |
| `prompts/system_prompt.py` | Expert prompt for scam analysis |
| `schemas/models.py` | Pydantic request/response validation |
| `config.py` | Environment-based configuration |

## Data Flow

```
User Observation → QuestionnaireViewModel
                       │
                       ▼
                 AssessmentRequest {
                   callerType: "Police",
                   answers: ["Digital Arrest", ...],
                   notes: "..."
                 }
                       │
                       ▼
                 ApiRepository.analyzeScam()
                       │
                       ▼ HTTP POST
                 FastAPI /api/analyze
                       │
                       ▼
                 ai_service.analyze_scam()
                       │
                       ▼
                 Gemini API (structured output)
                       │
                       ▼
                 AnalyzeResponse {
                   risk: 96,
                   riskLevel: "CRITICAL",
                   classification: "Digital Arrest Scam",
                   ...
                 }
                       │
                       ▼
                 ResultScreen (Risk Meter + Actions)
```

## Design Decisions

1. **No call recording**: The app only uses `READ_PHONE_STATE` to detect call lifecycle. No audio access.
2. **Structured AI output**: Using Gemini's `response_schema` ensures consistent, parseable responses.
3. **Fallback heuristics**: If the AI service is unavailable, a rule-based fallback provides cautious assessments.
4. **Dynamic questionnaire**: Questions branch based on previous answers, reducing irrelevant prompts.
5. **Foreground service**: Required for overlay display; uses `specialUse` type for compliance.
