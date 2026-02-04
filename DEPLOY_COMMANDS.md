# 🚀 DEPLOY TO RENDER - COPY & PASTE COMMANDS

## Prerequisites Check ✓
```powershell
# Check if Git is installed
git --version

# Check if Node.js is installed
node --version

# Check current directory (should be d:\TechVest)
pwd
```

---

## Step 1: Initialize Git (if not already done)
```powershell
cd d:\TechVest
git init
git add .
git commit -m "Initial commit - Ready for Render deployment with Docker"
```

---

## Step 2: Create GitHub Repository

1. Go to: https://github.com/new
2. Repository name: `techvest-linkedin-automation` (or your choice)
3. **Do NOT** check "Initialize with README"
4. Click "Create repository"

---

## Step 3: Push to GitHub
```powershell
# Replace YOUR-USERNAME with your actual GitHub username
git remote add origin https://github.com/YOUR-USERNAME/techvest-linkedin-automation.git
git branch -M main
git push -u origin main
```

**If push fails with authentication error:**
```powershell
# Use Personal Access Token (GitHub no longer accepts passwords)
# Create token at: https://github.com/settings/tokens
# Use token as password when prompted
```

---

## Step 4: Deploy on Render

### Go to: https://dashboard.render.com

1. Click **"New +"** → **"Web Service"**
2. Click **"Connect a repository"**
3. Authorize GitHub (first time only)
4. Select: `techvest-linkedin-automation`
5. Click **"Connect"**

### Verify Settings:
- ✅ Name: `techvest-linkedin-automation`
- ✅ Runtime: **Docker** (auto-detected)
- ✅ Dockerfile Path: `./Dockerfile`
- ✅ Branch: `main`

### Choose Plan:
- **Standard ($25/month)** - RECOMMENDED for Docker + Chromium
- 2 GB RAM - Sufficient for browser automation

### Add Environment Variables:

Click "Add Environment Variable" for each:

| Key | Value |
|-----|-------|
| `AZURE_OPENAI_API_KEY` | `your-actual-api-key` |
| `AZURE_OPENAI_ENDPOINT` | `https://your-resource.openai.azure.com/` |
| `AZURE_OPENAI_DEPLOYMENT_NAME` | `gpt-4` |
| `AZURE_OPENAI_API_VERSION` | `2024-02-15-preview` |
| `LINKEDIN_EMAIL` | `your-linkedin@example.com` |
| `LINKEDIN_PASSWORD` | `your-linkedin-password` |
| `PORT` | `3000` |
| `NODE_ENV` | `production` |

### Deploy:
1. Click **"Create Web Service"** (bottom of page)
2. Wait 8-12 minutes for first deployment
3. Watch logs for success message

---

## Step 5: Verify Deployment

### Expected Success Logs:
```
==> Building Docker image
==> Pulling mcr.microsoft.com/playwright:v1.41.0-jammy
==> Running npm ci --only=production
==> Docker build completed successfully
==> Starting service
Server is running on http://localhost:3000
==> Your service is live at https://techvest-linkedin-automation.onrender.com
```

### Your Live URL:
```
https://techvest-linkedin-automation.onrender.com
```
(Or the URL shown in Render dashboard)

---

## Step 6: Test Your App

1. Open your Render URL in browser
2. Paste test content
3. Click "Format Content and Generate # Tags"
4. Review output
5. Click "Post to LinkedIn Group"
6. Check Render logs for automation output
7. Verify post appears on LinkedIn

---

## Future Updates - Push Changes

```powershell
# Make your code changes, then:
git add .
git commit -m "Describe your changes"
git push origin main

# Render will automatically detect and redeploy (3-5 minutes)
```

---

## Local Development Commands

```powershell
# Install dependencies
npm install

# Install Playwright browser
npx playwright install chromium

# Start server locally
npm start

# Visit: http://localhost:3000
```

---

## Docker Testing (Optional)

### Test Docker build locally:
```powershell
# Build image
docker build -t techvest-app .

# Run container
docker run -p 3000:3000 --env-file .env techvest-app

# Stop container (Ctrl+C)
```

---

## Troubleshooting Commands

### Check Git status:
```powershell
git status
git log --oneline -5
git remote -v
```

### View Render logs:
- Go to Render dashboard
- Click your service
- Click "Logs" tab

### Redeploy manually:
- Render dashboard → Your service
- Click "Manual Deploy" → "Deploy latest commit"

---

## Quick Reference

| Task | Command |
|------|---------|
| Check files | `dir` (Windows) or `ls` (Mac/Linux) |
| Current directory | `pwd` |
| Git status | `git status` |
| View commits | `git log --oneline` |
| Push changes | `git push origin main` |
| Start local server | `npm start` |

---

## Environment Variables Template

**Copy this to Render dashboard (replace with your actual values):**

```
AZURE_OPENAI_API_KEY=sk-your-api-key-here
AZURE_OPENAI_ENDPOINT=https://your-resource-name.openai.azure.com/
AZURE_OPENAI_DEPLOYMENT_NAME=gpt-4
AZURE_OPENAI_API_VERSION=2024-02-15-preview
LINKEDIN_EMAIL=your.email@example.com
LINKEDIN_PASSWORD=YourSecurePassword123
PORT=3000
NODE_ENV=production
```

---

## Files Checklist

Required files (all created):
- ✅ `Dockerfile` - Docker configuration
- ✅ `.dockerignore` - Optimize Docker builds
- ✅ `render.yaml` - Render auto-configuration
- ✅ `package.json` - Node dependencies
- ✅ `server.js` - Main application
- ✅ `.gitignore` - Exclude sensitive files
- ✅ `.env.example` - Environment template

---

## Support

**Documentation:**
- Quick Start: `DOCKER_DEPLOYMENT.md`
- Full Guide: `DEPLOYMENT_GUIDE.md`
- Checklist: `CHECKLIST.md`
- README: `README.md`

**Render Help:**
- Dashboard: https://dashboard.render.com
- Docs: https://render.com/docs
- Support: https://render.com/docs/support

---

## 🎉 You're Ready!

**Just copy the commands above step by step.**

**Total time: ~15 minutes**

**Result: Live LinkedIn automation tool on Render!**
