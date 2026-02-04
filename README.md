# TechVest - LinkedIn Automation Tool

A powerful LinkedIn automation tool that leverages Azure OpenAI to modify and enhance your LinkedIn posts, automatically generate relevant hashtags, and post directly to your **LinkedIn Groups** using browser automation with stealth capabilities.

## Features

- **AI-Powered Content Formatting**: Use Azure OpenAI to format your content and generate hashtags
- **Automatic Hashtag Generation**: Generate relevant and trending hashtags based on your content
- **LinkedIn Group Posting**: Post directly to LinkedIn groups with stealth mode to avoid detection
- **Browser Automation**: Uses Playwright with stealth plugin for reliable posting
- **User-Friendly Interface**: Clean and intuitive web interface
- **Real-time Content Editing**: Edit AI-modified content before posting
- **Post Verification**: Automatically verifies posts appear on LinkedIn after submission

## Prerequisites

- Node.js (v14 or higher)
- Azure OpenAI API access
- LinkedIn account (email and password)
- Chromium browser (installed automatically via Playwright)

## Installation

1. **Clone or navigate to the project directory**:
   ```bash
   cd d:\TechVest
   ```

2. **Install dependencies**:
   ```bash
   npm install
   ```

3. **Configure environment variables**:
   - Copy `.env.example` to `.env`:
     ```bash
     copy .env.example .env
     ```
   - Edit `.env` and add your credentials:
     ```env
     # LinkedIn Credentials (Personal Account)
     LINKEDIN_EMAIL=your-email@example.com
     LINKEDIN_PASSWORD=your-password

     # Azure OpenAI Configuration
     AZURE_OPENAI_API_KEY=your-azure-openai-api-key
     AZURE_OPENAI_ENDPOINT=https://your-resource-name.openai.azure.com/
     AZURE_OPENAI_DEPLOYMENT_NAME=your-deployment-name
     AZURE_OPENAI_API_VERSION=2024-02-15-preview

     # Server Configuration
     PORT=3000
     ```

4. **Install Playwright browsers**:
   ```bash
   npx playwright install chromium
   ```

## Deployment on Render

### Docker-Based Deployment (Recommended)

This project uses **Docker deployment** to avoid permission issues with Playwright installation.

**Key Files:**
- `Dockerfile` - Uses official Playwright image with pre-installed browsers
- `render.yaml` - Auto-configures Render service with Docker runtime
- `.dockerignore` - Optimizes Docker build by excluding unnecessary files

### Deployment Steps:

1. **Push code to GitHub/GitLab**
   ```bash
   git add .
   git commit -m "Deploy to Render"
   git push origin main
   ```

2. **Connect repository to Render**
   - Render automatically detects `render.yaml`
   - Configures Docker runtime
   - Builds and deploys container

3. **Add environment variables** in Render dashboard (see below)

4. **Wait 8-12 minutes** for first deployment (Docker image download + build)

### Required Environment Variables on Render

Add these in your Render dashboard under "Environment":

```
AZURE_OPENAI_API_KEY=your-azure-openai-api-key
AZURE_OPENAI_ENDPOINT=https://your-resource-name.openai.azure.com/
AZURE_OPENAI_DEPLOYMENT_NAME=your-deployment-name
AZURE_OPENAI_API_VERSION=2024-02-15-preview
LINKEDIN_EMAIL=your-email@example.com
LINKEDIN_PASSWORD=your-password
PORT=3000
NODE_ENV=production
```

**Important Notes:**
- Use Starter plan or higher ($7/month) for browser automation - Free tier may have memory limitations
- Browser runs in headless mode in production
- Playwright installation takes 3-5 minutes on first deployment

## How It Works

This tool uses **browser automation (Playwright with Stealth)** to post to LinkedIn groups:

1. When you click "Post to LinkedIn Group", the tool launches a Chromium browser with stealth mode
2. Logs into LinkedIn using your email and password
3. Navigates to your specified LinkedIn group
4. Clicks "Start a public post" and fills in your content
5. Handles the "Post Settings" modal (enables Brand Partnership toggle)
6. Publishes the post and verifies it appears
7. Returns the post URL for confirmation

**Stealth Features**:
- Removes `navigator.webdriver` flag
- Randomized typing delays (20-50ms per character)
- Human-like wait times between actions
- Custom Chrome runtime mocking
- Post verification to ensure content actually appears

## LinkedIn Account Setup

Use your **personal LinkedIn email and password** - no API keys or OAuth needed!

**Important**:
- Two-factor authentication must be disabled or handled manually
- If LinkedIn asks for verification, you may need to login manually first
- Keep your credentials secure in environment variables
- Browser runs headless in production (headless: true when NODE_ENV=production)

## Getting Azure OpenAI Access

1. Go to [Azure Portal](https://portal.azure.com/)
2. Create an Azure OpenAI resource
3. Deploy a GPT model (e.g., gpt-4, gpt-35-turbo)
4. Get your API key and endpoint from the resource
5. Add the credentials to your `.env` file or Render environment variables

## Local Development

1. **Start the server**:
   ```bash
   npm start
   ```
   
   For development with auto-restart:
   ```bash
   npm run dev
   ```

2. **Open your browser**:
   Navigate to `http://localhost:3000`

3. **Use the tool**:
   - **Step 1**: Paste your LinkedIn post content in the text area
   - **Step 2** (Optional): Describe how you want to format the content (leave empty to only generate hashtags)
   - **Step 3**: Click "Format Content and Generate # Tags" and wait for AI to process
   - **Step 4**: Review the formatted content and hashtags (you can edit if needed)
   - **Step 5**: Click "Post to LinkedIn Group" to publish

## Project Structure

```
TechVest/
├── public/
│   ├── css/
│   │   └── style.css          # Styles for the web interface
│   ├── js/
│   │   └── app.js             # Frontend JavaScript
│   └── index.html             # Main HTML page
├── .env.example               # Environment variables template
├── .gitignore                 # Git ignore file
├── render.yaml                # Render deployment configuration
├── package.json               # Project dependencies
├── server.js                  # Express server with API endpoints
└── README.md                  # This file
```

## API Endpoints

### POST /api/modify-content
Formats content using Azure OpenAI based on user instructions.

**Request Body**:
```json
{
  "content": "Original post content",
  "modifications": "Instructions for formatting"
}
```

**Response**:
```json
{
  "modifiedContent": "Formatted post content"
}
```

### POST /api/generate-hashtags
Generates relevant hashtags based on content.

**Request Body**:
```json
{
  "content": "Post content"
}
```

**Response**:
```json
{
  "hashtags": "#hashtag1 #hashtag2 #hashtag3"
}
```

### POST /api/post-to-linkedin-group
Posts content to LinkedIn group using Playwright automation with stealth capabilities.

**Request Body**:
```json
{
  "content": "Post content with hashtags",
  "groupUrl": "https://www.linkedin.com/groups/YOUR-GROUP-ID/"
}
```

**Response**:
```json
{
  "success": true,
  "message": "Posted to LinkedIn successfully!"
}
```

## Troubleshooting

### LinkedIn Login Issues

- **"LinkedIn security verification required"**: LinkedIn detected automated login. Login manually in a regular browser first, then try again
- **Two-factor authentication**: Disable 2FA temporarily or handle verification manually when the browser opens
- **Login fails**: Verify your email and password in the `.env` file
- **Post button not found**: LinkedIn's UI may have changed. Check the console for detailed errors

### Azure OpenAI Errors

- **"Invalid API key"**: Check your `AZURE_OPENAI_API_KEY` in `.env`
- **"Deployment not found"**: Verify your `AZURE_OPENAI_DEPLOYMENT_NAME` matches your Azure deployment
- **"Rate limit exceeded"**: You've hit the API rate limit. Wait and try again

## Security Notes

- **Never commit your `.env` file** to version control (already in .gitignore)
- Keep your LinkedIn credentials and Azure OpenAI API key secure
- Regularly rotate your API keys
- Use environment-specific configurations for development and production
- Consider using headless mode (`headless: true`) in production for security

## Technologies Used

- **Backend**: Node.js, Express
- **Frontend**: HTML5, CSS3, Vanilla JavaScript
- **AI**: Azure OpenAI API
- **Browser Automation**: Puppeteer with Stealth Plugin
- **Social Media**: LinkedIn (Browser Automation)
- **Environment Management**: dotenv

## License

ISC

## Support

For issues and questions, please check:
- [Azure OpenAI Documentation](https://learn.microsoft.com/en-us/azure/ai-services/openai/)
- [LinkedIn API Documentation](https://docs.microsoft.com/en-us/linkedin/)

---

**Created with ❤️ for automated LinkedIn posting**
