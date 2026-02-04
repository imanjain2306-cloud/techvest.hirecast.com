# Render Deployment Guide

## Prerequisites
✅ Your project files are ready (render.yaml added)
✅ GitHub/GitLab account
✅ Render account (sign up at https://render.com)
✅ Azure OpenAI credentials
✅ LinkedIn account credentials

---

## Step-by-Step Deployment Process

### Step 1: Push Code to Git Repository

1. **Initialize Git (if not already done)**:
```bash
git init
git add .
git commit -m "Ready for Render deployment"
```

2. **Create a new repository on GitHub**:
   - Go to https://github.com/new
   - Name it: `techvest-linkedin-automation` (or any name)
   - **Do NOT** initialize with README (we already have files)
   - Click "Create repository"

3. **Push your code**:
```bash
git remote add origin https://github.com/YOUR-USERNAME/techvest-linkedin-automation.git
git branch -M main
git push -u origin main
```

---

### Step 2: Create Web Service on Render

1. **Log in to Render**:
   - Go to https://dashboard.render.com
   - Sign up or log in

2. **Create New Web Service**:
   - Click **"New +"** button (top right)
   - Select **"Web Service"**

3. **Connect Repository**:
   - Click **"Connect a repository"**
   - Authorize GitHub/GitLab (first time only)
   - Select your `techvest-linkedin-automation` repository
   - Click **"Connect"**

---

### Step 3: Configure Service (Auto-detected from render.yaml)

Render will automatically detect your `render.yaml` file and configure:

✅ **Name**: techvest-linkedin-automation
✅ **Runtime**: Docker (uses Dockerfile for Playwright support)
✅ **Dockerfile Path**: `./Dockerfile`
✅ **Branch**: main

**You only need to verify these settings are correct.**

**Why Docker?** Node runtime cannot install Playwright system dependencies without root access. Docker image has everything pre-installed.

---

### Step 4: Choose Instance Type

⚠️ **IMPORTANT**: Docker + Browser automation requires more resources

**Recommended Plans:**
- **Starter ($7/month)**: 512 MB RAM - May work but tight for Docker + Chromium
- **Standard ($25/month)**: 2 GB RAM - **RECOMMENDED** for reliable Docker + Playwright execution
- **Pro ($85/month)**: 4 GB RAM - For heavy automation workloads

**Free Tier:**
- 512 MB RAM is **too small** for Docker + Chromium
- Will likely crash with "Out of Memory" errors
- Not recommended for browser automation

**Select Standard plan ($25/month) or higher for best results.**

---

### Step 5: Add Environment Variables

In the **"Environment"** section, click **"Add Environment Variable"** for each:

| Key | Value | Example |
|-----|-------|---------|
| `AZURE_OPENAI_API_KEY` | Your API key | `abc123def456...` |
| `AZURE_OPENAI_ENDPOINT` | Your endpoint URL | `https://your-resource.openai.azure.com/` |
| `AZURE_OPENAI_DEPLOYMENT_NAME` | Your deployment | `gpt-4` |
| `AZURE_OPENAI_API_VERSION` | API version | `2024-02-15-preview` |
| `LINKEDIN_EMAIL` | Your LinkedIn email | `your-email@example.com` |
| `LINKEDIN_PASSWORD` | Your LinkedIn password | `YourPassword123` |
| `PORT` | Port number | `3000` |
| `NODE_ENV` | Environment | `production` |

⚠️ **Security Tips**:
- Never share these values
- Use strong passwords
- Consider using LinkedIn app-specific password if available

---

### Step 6: Deploy

1. **Review all settings** (scroll down)
2. Click **"Create Web Service"** (bottom of page)
3. Render will start building Docker image

**⏱️ First deployment takes 8-12 minutes** (Docker image is ~1 GB)
- Downloads Playwright Docker base image
- Installs npm dependencies
- Builds container

**Subsequent deployments are faster** (~3-5 minutes due to caching)

---

### Step 7: Monitor Deployment

Watch the **"Logs"** tab in real-time:

✅ **Look for these success indicators**:
```
==> Building Docker image...
==> Pulling image mcr.microsoft.com/playwright:v1.41.0-jammy
==> Running npm ci --only=production...
==> Docker build completed successfully
==> Starting service...
Server is running on http://localhost:3000
```

❌ **Common errors and fixes**:
- **"Out of memory"**: Upgrade to Standard plan (2 GB RAM)
- **"Docker build failed"**: Check Dockerfile syntax and base image availability
- **"Authentication failure" / "su: Permission denied"**: ✅ Fixed with Docker! (No longer an issue)
- **"Missing env variable"**: Add missing variables in Environment section
- **Container won't start**: Check runtime logs for Node.js errors or missing dependencies

---

### Step 8: Get Your Live URL

Once deployed successfully:

1. Your app URL will be: `https://techvest-linkedin-automation.onrender.com`
2. Copy this URL from the top of your Render dashboard
3. Click the URL to open your application

---

### Step 9: Test Your Application

1. **Open your Render URL** in browser
2. **Paste test content** in the text area
3. **Add modification instructions** (optional)
4. **Click "Format Content and Generate # Tags"**
5. **Review the output**
6. **Click "Post to LinkedIn Group"**
7. **Check console logs** in Render dashboard for detailed output

---

## Post-Deployment Configuration

### Update Environment Variables
If you need to change any variables:
1. Go to your service dashboard on Render
2. Click **"Environment"** tab (left sidebar)
3. Edit or add variables
4. Click **"Save Changes"**
5. Service will automatically redeploy

### View Logs
To debug issues:
1. Go to your service dashboard
2. Click **"Logs"** tab
3. Watch real-time output
4. Use filters to find errors

### Manual Deploy
To redeploy without code changes:
1. Click **"Manual Deploy"** button (top right)
2. Select **"Deploy latest commit"**
3. Click **"Deploy"**

---

## Troubleshooting

### Issue: Posts not appearing on LinkedIn
**Solution**:
- Check Render logs for errors
- Verify LinkedIn credentials are correct
- Check if LinkedIn flagged your account (may require manual login)
- Ensure group URL is correct

### Issue: "LinkedIn detected automation"
**Solution**:
- Already using stealth mode
- Try reducing posting frequency
- Manually log into LinkedIn once to verify account
- Check if 2FA is enabled (must be disabled)

### Issue: Memory errors or "Out of Memory" (OOM)
**Solution**:
- Docker + Chromium needs at least 1 GB RAM
- Upgrade to Standard plan ($25/month) with 2 GB RAM
- Free tier (512 MB) is insufficient for Docker + browser automation
- Monitor memory usage in Render dashboard

### Issue: Deployment takes too long
**Solution**:
- **First deployment: 8-12 minutes is normal** (Docker image ~1 GB)
- **Subsequent deploys: 3-5 minutes** (Docker layer caching)
- Check logs for actual errors vs. normal downloads
- Docker base image download is one-time

### Issue: "Permission denied" or "su: Authentication failure"
**Solution**:
- ✅ **FIXED with Docker!** This was the reason we switched from Node to Docker
- Docker image has all system dependencies pre-installed
- No root/sudo access needed anymore

### Issue: Environment variables not working
**Solution**:
- Ensure no spaces in variable names
- Values should NOT be wrapped in quotes
- After changing variables, service auto-redeploys
- Wait for deployment to complete before testing

---

## Updating Your Application

### Push updates from local:
```bash
git add .
git commit -m "Your update message"
git push origin main
```

Render will automatically detect the push and redeploy.

---

## Monitoring and Maintenance

### Check Service Health
- Render dashboard shows uptime, CPU, memory usage
- Set up alerts for downtime (in Render settings)

### Cost Management
- Free tier: $0 (limited)
- Starter: $7/month (recommended)
- Monitor usage in Billing section

### Logs Retention
- Render keeps recent logs
- For long-term storage, set up external logging

---

## Next Steps

✅ Application deployed on Render
✅ Environment variables configured
✅ Service running and accessible

**You can now**:
- Share the Render URL with your team
- Set up custom domain (Render settings)
- Enable auto-scaling if needed
- Monitor usage and performance

---

## Support

**Render Documentation**: https://render.com/docs
**Playwright Documentation**: https://playwright.dev/
**Project Issues**: Check GitHub repository issues

---

## Summary Checklist

- [ ] Code pushed to GitHub
- [ ] Render account created
- [ ] Web Service created and connected to repo
- [ ] Instance type selected (Starter recommended)
- [ ] All 8 environment variables added
- [ ] Service deployed successfully
- [ ] Live URL accessible
- [ ] Test post successful
- [ ] LinkedIn group posting verified

**🎉 Your LinkedIn automation tool is now live on Render!**
