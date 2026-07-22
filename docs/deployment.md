# FraudShield AI — Deployment Guide

## Backend Deployment

### Option 1: Local Development

```bash
cd backend
python -m venv venv
source venv/bin/activate  # Windows: venv\Scripts\activate
pip install -r requirements.txt
cp .env.example .env
# Edit .env with your GEMINI_API_KEY
python main.py
```

Server runs at `http://0.0.0.0:8000`.

### Option 2: Docker (Production)

```dockerfile
FROM python:3.12-slim
WORKDIR /app
COPY requirements.txt .
RUN pip install --no-cache-dir -r requirements.txt
COPY . .
EXPOSE 8000
CMD ["uvicorn", "main:app", "--host", "0.0.0.0", "--port", "8000"]
```

```bash
docker build -t fraudshield-backend .
docker run -p 8000:8000 -e GEMINI_API_KEY=your-key fraudshield-backend
```

### Option 3: Cloud Deployment

**Google Cloud Run:**
```bash
gcloud run deploy fraudshield-api \
  --source . \
  --region asia-south1 \
  --set-env-vars GEMINI_API_KEY=your-key \
  --allow-unauthenticated
```

**Railway / Render:**
1. Push backend/ to a GitHub repo
2. Connect to Railway/Render
3. Set environment variable: `GEMINI_API_KEY`
4. Deploy

---

## Android Deployment

### Debug Build
```bash
./gradlew assembleDebug
# APK: app/build/outputs/apk/debug/app-debug.apk
```

### Release Build
```bash
# 1. Create keystore (first time only)
keytool -genkey -v -keystore release.keystore -alias fraudshield \
  -keyalg RSA -keysize 2048 -validity 10000

# 2. Build signed APK
./gradlew assembleRelease

# 3. Or build App Bundle for Play Store
./gradlew bundleRelease
```

### Connecting to Backend

| Environment | BASE_URL |
|---|---|
| Emulator | `http://10.0.2.2:8000` |
| Physical device (LAN) | `http://192.168.x.x:8000` |
| Production | `https://api.fraudshield.ai` |

Update in `app/build.gradle.kts`:
```kotlin
buildConfigField("String", "BASE_URL", "\"http://your-server:8000\"")
```

---

## Environment Variables

| Variable | Required | Default | Description |
|---|---|---|---|
| `GEMINI_API_KEY` | ✅ | — | Google Gemini API key |
| `GEMINI_MODEL` | ❌ | `gemini-2.0-flash` | Model name |
| `HOST` | ❌ | `0.0.0.0` | Server host |
| `PORT` | ❌ | `8000` | Server port |
| `DEBUG` | ❌ | `true` | Enable debug mode |
