# Pre-Deployment Checklist

## Local Setup ✓
- [ ] Node.js installed (v18+)
- [ ] Dependencies installed (`npm install`)
- [ ] Playwright browsers installed (`npx playwright install chromium`)
- [ ] `.env` file created and configured
- [ ] Server tested locally (`npm start`)
- [ ] Successfully posted to LinkedIn locally

## Code Preparation ✓
- [x] `.gitignore` updated (screenshots, node_modules, .env)
- [x] `render.yaml` added for auto-configuration (Docker runtime)
- [x] `Dockerfile` created with Playwright base image
- [x] `.dockerignore` added to optimize Docker builds
- [x] `package.json` includes engine specifications
- [x] README updated with Docker deployment instructions
- [x] DEPLOYMENT_GUIDE.md created with Docker details

## Git Repository
- [ ] Git initialized (`git init`)
- [ ] All files added (`git add .`)
- [ ] Initial commit created (`git commit -m "Ready for deployment"`)
- [ ] GitHub repository created
- [ ] Code pushed to GitHub (`git push origin main`)

## Render Setup
- [ ] Render account created (https://render.com)
- [ ] GitHub connected to Render
- [ ] New Web Service created
- [ ] Repository connected
- [ ] Runtime detected as **Docker** (verify in settings)
- [ ] Instance type selected (Standard $25/month recommended for Docker + Playwright)

## Environment Variables (Add in Render Dashboard)
- [ ] `AZURE_OPENAI_API_KEY` - Your Azure OpenAI API key
- [ ] `AZURE_OPENAI_ENDPOINT` - Your Azure OpenAI endpoint URL
- [ ] `AZURE_OPENAI_DEPLOYMENT_NAME` - Your GPT deployment name
- [ ] `AZURE_OPENAI_API_VERSION` - API version (2024-02-15-preview)
- [ ] `LINKEDIN_EMAIL` - Your LinkedIn account email
- [ ] `LINKEDIN_PASSWORD` - Your LinkedIn account password
- [ ] `PORT` - Set to 3000
- [ ] `NODE_ENV` - Set to production

## Deployment
- [ ] Click "CrDocker build to complete (8-12 minutes first time)
- [ ] Monitor build logs for:
  - Docker image download (~1 GB)
  - npm install completion
  - Container build success
- [ ] Check runtimefor build to complete (5-10 minutes first time)
- [ ] Check logs for "Server running on port 3000"
- [ ] Note down your Render URL

## Testing
- [ ] Open Render URL in browser
- [ ] Interface loads correctly
- [ ] Test content formatting with Azure OpenAI
- [ ] Test hashtag generation
- [ ] Test LinkedIn group posting
- [ ] Verify post appears on LinkedIn
- [ ] Check Render logs for any errors

## Post-Deployment
- [ ] Document your Render URL
- [ ] Set up monitoring/alerts (optional)
- [ ] Configure custom domain (optional)
- [ ] Share with team members

---

## Quick Commands Reference

### Local Development
```bash
npm install                          # Install dependencies
npx playwright install chromium      # Install browser
npm start                            # Start server
```

### Git Commands
```bash
git init
git add .
git commit -m "Initial commit"
git Docker Deployment (Render)
- **Runtime**: Docker (auto-detected from render.yaml)
- **Dockerfile**: Uses `mcr.microsoft.com/playwright:v1.41.0-jammy`
- **Build**: Automatic via Docker
- **Start**: `npm start` (defined in Dockerfile CMD)

### Local Docker Testing (Optional)
```bash
docker build -t techvest-app .
docker run -p 3000:3000 --env-file .env techvest-app

### Render Start Command
```bash
npm start
```

---

## Important Notes

⚠️ **NEVER commit your .env file to Git!**
⚠️ **Use Starter plan ($7/month) for reliable browser automation**
⚠️ **Disable 2FA on LinkedIn for automation**
⚠️ **First deployment takes 5-10 minutes**
⚠️ **Browser runs in headless mode on production**

---

## Support Resources

- **Render Docs**: https://render.com/docs
- **Playwright Docs**: https://playwright.dev/
- **Azure OpenAI**: https://learn.microsoft.com/azure/ai-services/openai/
- **Full Guide**: See DEPLOYMENT_GUIDE.md

---

**Status**: Ready for deployment! 🚀
