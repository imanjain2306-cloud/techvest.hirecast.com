require('dotenv').config();
const express = require('express');
const bodyParser = require('body-parser');
const cors = require('cors');
const axios = require('axios');
const { AzureOpenAI } = require('openai');
const puppeteer = require('puppeteer-extra');
const StealthPlugin = require('puppeteer-extra-plugin-stealth');
const { chromium } = require('playwright-extra');
const playwrightStealth = require('puppeteer-extra-plugin-stealth')();

// Use stealth plugin to avoid detection
puppeteer.use(StealthPlugin());
chromium.use(playwrightStealth);

const app = express();
const PORT = process.env.PORT || 3000;

// Helper function to delay execution
const delay = (ms) => new Promise(resolve => setTimeout(resolve, ms));

// Middleware
app.use(cors());
app.use(bodyParser.json());
app.use(bodyParser.urlencoded({ extended: true }));
app.use(express.static('public'));

// Initialize Azure OpenAI Client
const openaiClient = new AzureOpenAI({
  apiKey: process.env.AZURE_OPENAI_API_KEY,
  endpoint: process.env.AZURE_OPENAI_ENDPOINT,
  apiVersion: process.env.AZURE_OPENAI_API_VERSION,
  deployment: process.env.AZURE_OPENAI_DEPLOYMENT_NAME
});

// Route: Modify content using Azure OpenAI
app.post('/api/modify-content', async (req, res) => {
  try {
    const { content, modifications } = req.body;

    if (!content || !modifications) {
      return res.status(400).json({ 
        error: 'Content and modifications are required' 
      });
    }

    const prompt = `Original Content:\n${content}\n\nModification Requirements:\n${modifications}\n\nPlease modify the content according to the requirements above. Return only the modified content without any explanations.`;

    const response = await openaiClient.chat.completions.create({
      model: process.env.AZURE_OPENAI_DEPLOYMENT_NAME,
      messages: [
        {
          role: 'system',
          content: 'You are a professional content writer and editor. Modify the given content according to the user\'s requirements while maintaining professionalism and clarity.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      max_tokens: 1000,
      temperature: 0.7
    });

    const modifiedContent = response.choices[0].message.content.trim();
    res.json({ modifiedContent });

  } catch (error) {
    console.error('Error modifying content:', error);
    res.status(500).json({ 
      error: 'Failed to modify content',
      details: error.message 
    });
  }
});

// Route: Generate hashtags using Azure OpenAI
app.post('/api/generate-hashtags', async (req, res) => {
  try {
    const { content } = req.body;

    if (!content) {
      return res.status(400).json({ 
        error: 'Content is required' 
      });
    }

    const prompt = `Based on the following LinkedIn post content, generate 5-8 relevant and trending hashtags. Return only the hashtags separated by spaces, starting with #.\n\nContent:\n${content}`;

    const response = await openaiClient.chat.completions.create({
      model: process.env.AZURE_OPENAI_DEPLOYMENT_NAME,
      messages: [
        {
          role: 'system',
          content: 'You are a social media expert specializing in LinkedIn. Generate relevant, professional hashtags that will increase post visibility.'
        },
        {
          role: 'user',
          content: prompt
        }
      ],
      max_tokens: 200,
      temperature: 0.8
    });

    const hashtags = response.choices[0].message.content.trim();
    res.json({ hashtags });

  } catch (error) {
    console.error('Error generating hashtags:', error);
    res.status(500).json({ 
      error: 'Failed to generate hashtags',
      details: error.message 
    });
  }
});

// Route: Post to LinkedIn using Puppeteer (Email/Password)
app.post('/api/post-to-linkedin', async (req, res) => {
  let browser;
  try {
    const { content, hashtags } = req.body;

    if (!content) {
      return res.status(400).json({ 
        error: 'Content is required' 
      });
    }

    // Check if LinkedIn credentials are available
    if (!process.env.LINKEDIN_EMAIL || !process.env.LINKEDIN_PASSWORD) {
      return res.status(400).json({ 
        error: 'LinkedIn email and password not configured. Please add LINKEDIN_EMAIL and LINKEDIN_PASSWORD to your .env file.' 
      });
    }

    // Combine content with hashtags
    const fullContent = hashtags ? `${content}\n\n${hashtags}` : content;
    
    console.log('='.repeat(50));
    console.log('CONTENT TO POST:');
    console.log(fullContent);
    console.log('='.repeat(50));

    console.log('Launching browser...');
    
    // Launch browser
    browser = await puppeteer.launch({
      headless: false, // Set to true for production
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-blink-features=AutomationControlled',
        '--disable-dev-shm-usage'
      ]
    });

    const page = await browser.newPage();
    
    // Set user agent to look like a real browser
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36');
    
    // Set viewport
    await page.setViewport({ width: 1280, height: 800 });

    console.log('Navigating to LinkedIn...');
    
    // Navigate to LinkedIn login
    await page.goto('https://www.linkedin.com/login', { 
      waitUntil: 'domcontentloaded',
      timeout: 60000 
    });

    // Wait for page to be ready
    await delay(2000);

    console.log('Logging in...');

    // Fill in login credentials
    await page.waitForSelector('#username', { timeout: 10000 });
    await page.type('#username', process.env.LINKEDIN_EMAIL, { delay: 100 });
    await page.type('#password', process.env.LINKEDIN_PASSWORD, { delay: 100 });

    // Click login button
    await page.click('button[type="submit"]');
    
    // Wait for either successful login or error
    try {
      await page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 60000 });
    } catch (error) {
      // Navigation might timeout, but that's okay if we're logged in
      console.log('Navigation timeout, checking if login was successful...');
    }

    // Wait a bit for the page to settle
    await delay(3000);

    console.log('Login attempt completed, checking status...');

    // Check if we need to handle security verification
    const currentUrl = page.url();
    if (currentUrl.includes('checkpoint') || currentUrl.includes('challenge')) {
      console.log('Security checkpoint detected');
      await delay(30000); // Wait 30 seconds for manual verification
      
      // Check if still on checkpoint
      if (page.url().includes('checkpoint') || page.url().includes('challenge')) {
        await browser.close();
        return res.status(400).json({ 
          error: 'LinkedIn security verification required. Please complete the verification in the browser window and try again.' 
        });
      }
    }

    // Check if login was successful by looking for feed or home
    if (currentUrl.includes('login') || currentUrl.includes('uas/login')) {
      await browser.close();
      return res.status(400).json({ 
        error: 'Login failed. Please check your LinkedIn email and password in the .env file.' 
      });
    }

    console.log('Logged in successfully!');

    // Navigate to feed/home
    await page.goto('https://www.linkedin.com/feed/', { 
      waitUntil: 'domcontentloaded',
      timeout: 60000 
    });

    // Wait for the feed to load
    await delay(5000);

    console.log('Creating post...');

    // Wait for page to be fully loaded
    await delay(2000);
    
    // Find the "Start a post" button by text content (most reliable for Ember apps)
    console.log('Looking for "Start a post" button...');
    
    const startPostButton = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      const postButton = buttons.find(btn => 
        btn.textContent.trim() === 'Start a post' && 
        btn.offsetParent !== null
      );
      return postButton ? true : false;
    });
    
    if (!startPostButton) {
      await page.screenshot({ path: 'debug-feed.png', fullPage: true });
      await browser.close();
      return res.status(400).json({ 
        error: 'Could not find "Start a post" button on the page.' 
      });
    }
    
    console.log('✓ Found "Start a post" button!');
    
    let modalOpened = false;
    
    // Method 1: Find by text and click with Puppeteer
    if (!modalOpened) {
      try {
        console.log('Method 1: Finding button by XPath and clicking...');
        
        const [button] = await page.$x("//button[contains(., 'Start a post')]");
        if (button) {
          // Hover over the button first
          await button.hover();
          await delay(500);
          
          // Click the button
          await button.click();
          console.log('Clicked button, waiting for modal...');
          await delay(4000);
          
          // Check if modal opened
          const hasModal = await page.evaluate(() => {
            return document.querySelector('[role="dialog"]') !== null ||
                   document.querySelectorAll('[contenteditable="true"]').length > 0;
          });
          
          if (hasModal) {
            console.log('✓ Modal opened successfully with XPath click!');
            modalOpened = true;
          }
        }
      } catch (e) {
        console.log('XPath method failed:', e.message);
      }
    }
    
    // Method 2: JavaScript click by text content
    if (!modalOpened) {
      console.log('Method 2: JavaScript click by text content...');
      await page.evaluate(() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const postButton = buttons.find(btn => btn.textContent.trim() === 'Start a post');
        if (postButton) {
          postButton.focus();
          postButton.click();
        }
      });
      await delay(4000);
      
      const hasModal = await page.evaluate(() => {
        return document.querySelector('[role="dialog"]') !== null ||
               document.querySelectorAll('[contenteditable="true"]').length > 0;
      });
      
      if (hasModal) {
        console.log('✓ Modal opened with JavaScript click!');
        modalOpened = true;
      }
    }
    
    // Method 3: Trigger multiple events
    if (!modalOpened) {
      console.log('Method 3: Triggering multiple mouse events...');
      await page.evaluate(() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        const postButton = buttons.find(btn => btn.textContent.trim() === 'Start a post');
        if (postButton) {
          // Simulate complete mouse interaction
          postButton.dispatchEvent(new MouseEvent('mouseenter', { bubbles: true }));
          postButton.dispatchEvent(new MouseEvent('mouseover', { bubbles: true }));
          postButton.dispatchEvent(new MouseEvent('mousedown', { bubbles: true }));
          postButton.dispatchEvent(new MouseEvent('mouseup', { bubbles: true }));
          postButton.dispatchEvent(new MouseEvent('click', { bubbles: true }));
        }
      });
      await delay(4000);
      
      const hasModal = await page.evaluate(() => {
        return document.querySelector('[role="dialog"]') !== null ||
               document.querySelectorAll('[contenteditable="true"]').length > 0;
      });
      
      if (hasModal) {
        console.log('✓ Modal opened with mouse events!');
        modalOpened = true;
      }
    }
    
    // Method 4: Try clicking the share box area instead of the button
    if (!modalOpened) {
      console.log('Method 4: Trying share box area...');
      await page.evaluate(() => {
        const shareBox = document.querySelector('.share-box-feed-entry__trigger') || 
                         document.querySelector('.share-box') ||
                         document.querySelector('[data-test-share-box-trigger]');
        if (shareBox) {
          shareBox.click();
        }
      });
      await delay(4000);
      
      const hasModal = await page.evaluate(() => {
        return document.querySelector('[role="dialog"]') !== null ||
               document.querySelectorAll('[contenteditable="true"]').length > 0;
      });
      
      if (hasModal) {
        console.log('✓ Modal opened with share box click!');
        modalOpened = true;
      }
    }
    
    if (!modalOpened) {
      console.log('All methods failed to open modal.');
      
      await page.screenshot({ path: 'debug-feed.png', fullPage: true });
      console.log('Screenshot saved to debug-feed.png');
      
      await browser.close();
      return res.status(400).json({ 
        error: 'Could not open the post creation modal after trying multiple methods. The "Start a post" button was found and clicked but the modal did not appear. This may be due to LinkedIn\'s security measures detecting automation. Try: 1) Disable 2FA temporarily, 2) Login manually to LinkedIn in a regular browser first, 3) Wait a few minutes and try again.'
      });
    }
    
    console.log('Post modal opened successfully!');

    // Wait for the post editor to appear
    console.log('Waiting for post editor modal to fully load...');
    await delay(3000); // Give more time for modal to fully open
    
    // First, try to find the modal/dialog container
    const modalSelectors = [
      'div[role="dialog"]',
      'div.share-box',
      'div.artdeco-modal',
      'div[data-test-modal]'
    ];
    
    let modalFound = false;
    for (const selector of modalSelectors) {
      try {
        const modal = await page.$(selector);
        if (modal) {
          console.log(`Found modal with selector: ${selector}`);
          modalFound = true;
          break;
        }
      } catch (e) {
        continue;
      }
    }
    
    if (modalFound) {
      console.log('Post modal opened successfully, looking for editor...');
    } else {
      console.log('Could not find modal, will try to find editor directly...');
    }
    
    // Now look for the editor with many different selectors
    const editorSelectors = [
      'div.ql-editor[contenteditable="true"]',
      'div.ql-editor',
      'div[contenteditable="true"][role="textbox"]',
      'div[contenteditable="true"]',
      'div[aria-placeholder*="talk about"]',
      'div[aria-placeholder*="What do you want to talk about"]',
      'div[data-placeholder*="talk"]',
      'div[role="textbox"]',
      'div[aria-label*="content"]',
      '.ql-container .ql-editor',
      'div.editor-content',
      '[contenteditable="true"]'
    ];

    let editor = null;
    let editorSelector = null;
    
    for (const selector of editorSelectors) {
      try {
        console.log(`Trying editor selector: ${selector}`);
        await page.waitForSelector(selector, { timeout: 3000 });
        editor = await page.$(selector);
        if (editor) {
          // Verify the element is visible
          const isVisible = await page.evaluate(el => {
            const style = window.getComputedStyle(el);
            return style.display !== 'none' && 
                   style.visibility !== 'hidden' && 
                   style.opacity !== '0' &&
                   el.offsetParent !== null;
          }, editor);
          
          if (isVisible) {
            editorSelector = selector;
            console.log(`✓ Found visible editor with selector: ${selector}`);
            break;
          } else {
            console.log(`Found editor but not visible: ${selector}`);
          }
        }
      } catch (e) {
        console.log(`Failed with selector: ${selector}`);
        continue;
      }
    }

    if (!editor) {
      // Take a screenshot for debugging
      await page.screenshot({ path: 'debug-editor.png', fullPage: true });
      console.log('Screenshot saved to debug-editor.png');
      
      // Print page info for debugging
      const pageInfo = await page.evaluate(() => {
        return {
          url: window.location.href,
          title: document.title,
          hasModal: !!document.querySelector('[role="dialog"]'),
          contentEditableCount: document.querySelectorAll('[contenteditable="true"]').length
        };
      });
      console.log('Page info:', pageInfo);
      
      await browser.close();
      return res.status(400).json({ 
        error: 'Could not find the post editor. LinkedIn UI may have changed. A screenshot has been saved to debug-editor.png for troubleshooting.',
        debug: pageInfo
      });
    }
    
    // Type the content
    console.log(`Typing content with hashtags: ${fullContent.substring(0, 50)}...`);
    
    // Focus on the editor with multiple attempts
    await editor.click({ clickCount: 3 }); // Triple click to select all
    await delay(500);
    
    // Clear any existing content
    await page.evaluate(el => el.innerHTML = '', editor);
    await delay(500);
    
    // Click again to focus
    await editor.click();
    await delay(1000);
    
    // Type the full content including hashtags
    // Use page.evaluate to set the text directly (more reliable)
    await page.evaluate((el, text) => {
      el.focus();
      // Set textContent instead of innerHTML to preserve line breaks
      el.textContent = text;
      // Trigger input event so LinkedIn knows content changed
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }, editor, fullContent);
    
    await delay(2000);
    
    console.log('Content typed successfully!');

    console.log('Looking for Post button...');

    // Wait for Post button to be enabled
    await delay(2000);

    // Click the Post button - try multiple approaches
    const postButtonSelectors = [
      'button.share-actions__primary-action:not([disabled])',
      'button[data-test-share-post-button]',
      'button[aria-label*="Post"]:not([disabled])',
      '.share-actions button.artdeco-button--primary:not([disabled])',
      'button.share-actions__primary-action',
      'button[type="submit"]'
    ];

    let posted = false;
    for (const selector of postButtonSelectors) {
      try {
        // Wait a bit for the button to be enabled
        await delay(1000);
        
        const button = await page.$(selector);
        if (button) {
          // Check if button is enabled
          const isDisabled = await page.evaluate(btn => btn.disabled, button);
          if (!isDisabled) {
            console.log(`Clicking post button with selector: ${selector}`);
            await button.click();
            posted = true;
            await delay(3000);
            break;
          } else {
            console.log(`Button found but disabled: ${selector}`);
          }
        }
      } catch (e) {
        console.log(`Failed with selector ${selector}: ${e.message}`);
        continue;
      }
    }

    if (!posted) {
      // Take a screenshot for debugging
      await page.screenshot({ path: 'debug-postbutton.png', fullPage: false });
      console.log('Screenshot saved to debug-postbutton.png');
      
      // Try one more time with JavaScript click
      try {
        console.log('Attempting JavaScript click as fallback...');
        const jsClickResult = await page.evaluate(() => {
          const buttons = Array.from(document.querySelectorAll('button'));
          const postButton = buttons.find(btn => 
            btn.textContent.toLowerCase().includes('post') && 
            !btn.disabled &&
            btn.offsetParent !== null
          );
          if (postButton) {
            postButton.click();
            return true;
          }
          return false;
        });
        
        if (jsClickResult) {
          console.log('JavaScript click succeeded!');
          posted = true;
          await delay(3000);
        }
      } catch (jsError) {
        console.log('JavaScript click also failed');
      }
    }
    
    if (!posted) {
      await browser.close();
      return res.status(400).json({ 
        error: 'Could not click the Post button. It may be disabled or not found. A screenshot has been saved to debug-postbutton.png for troubleshooting.' 
      });
    }

    // Wait for the post to be published
    console.log('Waiting for post to be published...');
    await delay(3000);

    console.log('Post published successfully!');
    
    // Get the recent activity URL to show the latest posts
    let postUrl = null;
    try {
      console.log('Getting profile recent activity URL...');
      
      const profileUrl = await page.evaluate(() => {
        const profileLink = document.querySelector('a[href*="/in/"]');
        return profileLink ? profileLink.href : null;
      });
      
      if (profileUrl) {
        const username = profileUrl.match(/\/in\/([^\/\?]+)/)?.[1];
        if (username) {
          postUrl = `https://www.linkedin.com/in/${username}/recent-activity/all/`;
          console.log('Recent activity URL:', postUrl);
        }
      }
    } catch (urlError) {
      console.log('Could not get recent activity URL:', urlError.message);
      // Continue anyway - post was successful
    }
    
    // Take a success screenshot
    await page.screenshot({ path: 'success-post.png', fullPage: false });
    console.log('Success screenshot saved to success-post.png');

    await browser.close();

    res.json({ 
      success: true, 
      message: 'Posted to LinkedIn successfully!',
      postUrl: postUrl || null
    });

  } catch (error) {
    console.error('Error posting to LinkedIn:', error);
    
    if (browser) {
      await browser.close();
    }

    res.status(500).json({ 
      error: 'Failed to post to LinkedIn',
      details: error.message 
    });
  }
});

// Route: Post to LinkedIn Group using Playwright (More Reliable)
app.post('/api/post-to-linkedin-group', async (req, res) => {
  let browser;
  let context;
  let page;
  
  try {
    const { content, hashtags } = req.body;

    if (!content) {
      return res.status(400).json({ 
        error: 'Content is required' 
      });
    }

    // Hard-coded group URL
    const groupUrl = 'https://www.linkedin.com/groups/17767014/';

    // Check if LinkedIn credentials are available
    if (!process.env.LINKEDIN_EMAIL || !process.env.LINKEDIN_PASSWORD) {
      return res.status(400).json({ 
        error: 'LinkedIn email and password not configured. Please add LINKEDIN_EMAIL and LINKEDIN_PASSWORD to your .env file.' 
      });
    }

    // Combine content with hashtags
    const fullContent = hashtags ? `${content}\n\n${hashtags}` : content;
    
    console.log('='.repeat(50));
    console.log('CONTENT TO POST TO GROUP (PLAYWRIGHT):');
    console.log(fullContent);
    console.log('GROUP URL:', groupUrl);
    console.log('='.repeat(50));

    console.log('Launching Playwright browser with Stealth...');
    
    // Launch browser with Playwright + Stealth
    browser = await chromium.launch({
      headless: false,  // Set to true for production
      args: [
        '--start-maximized',
        '--disable-blink-features=AutomationControlled',
        '--disable-dev-shm-usage',
        '--no-sandbox',
        '--disable-setuid-sandbox'
      ]
    });

    context = await browser.newContext({
      viewport: { width: 1280, height: 800 },
      userAgent: 'Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.6167.184 Safari/537.36',
      locale: 'en-US',
      timezoneId: 'America/New_York',
      permissions: ['geolocation'],
      geolocation: { longitude: -74.0060, latitude: 40.7128 },
      colorScheme: 'light',
      extraHTTPHeaders: {
        'Accept-Language': 'en-US,en;q=0.9',
        'Accept-Encoding': 'gzip, deflate, br',
        'Accept': 'text/html,application/xhtml+xml,application/xml;q=0.9,image/avif,image/webp,image/apng,*/*;q=0.8',
        'Sec-Fetch-Site': 'none',
        'Sec-Fetch-Mode': 'navigate',
        'Sec-Fetch-User': '?1',
        'Sec-Fetch-Dest': 'document'
      }
    });

    page = await context.newPage();
    
    // Add extra stealth measures
    await page.addInitScript(() => {
      // Overwrite the `plugins` property to use a custom getter
      Object.defineProperty(navigator, 'webdriver', {
        get: () => undefined,
      });
      
      // Overwrite the `plugins` property to use a custom getter
      Object.defineProperty(navigator, 'plugins', {
        get: () => [1, 2, 3, 4, 5],
      });
      
      // Overwrite the `languages` property to use a custom getter
      Object.defineProperty(navigator, 'languages', {
        get: () => ['en-US', 'en'],
      });
      
      // Chrome runtime
      window.chrome = {
        runtime: {}
      };
      
      // Permissions
      const originalQuery = window.navigator.permissions.query;
      window.navigator.permissions.query = (parameters) => (
        parameters.name === 'notifications' ?
          Promise.resolve({ state: Notification.permission }) :
          originalQuery(parameters)
      );
    });

    console.log('Navigating to LinkedIn login...');
    await page.goto('https://www.linkedin.com/login', { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(2000 + Math.random() * 1000); // Random delay 2-3 seconds

    console.log('Logging in...');

    // Fill in login credentials with human-like delays
    await page.type('#username', process.env.LINKEDIN_EMAIL, { delay: 100 + Math.random() * 50 });
    await page.waitForTimeout(500 + Math.random() * 500);
    await page.type('#password', process.env.LINKEDIN_PASSWORD, { delay: 100 + Math.random() * 50 });
    await page.waitForTimeout(800 + Math.random() * 500);
    await page.click('button[type="submit"]');
    
    // Wait for navigation after login
    try {
      await page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 60000 });
    } catch (error) {
      console.log('Navigation timeout, checking if login was successful...');
    }

    await page.waitForTimeout(3000 + Math.random() * 2000); // Random delay 3-5 seconds

    // Check for security checkpoint
    const currentUrl = page.url();
    if (currentUrl.includes('checkpoint') || currentUrl.includes('challenge')) {
      console.log('Security checkpoint detected - waiting 30 seconds for manual verification...');
      await page.waitForTimeout(30000);
      
      if (page.url().includes('checkpoint') || page.url().includes('challenge')) {
        await browser.close();
        return res.status(400).json({ 
          error: 'LinkedIn security verification required. Please complete the verification and try again.' 
        });
      }
    }

    // Check if login was successful
    if (page.url().includes('login') || page.url().includes('uas/login')) {
      await browser.close();
      return res.status(400).json({ 
        error: 'Login failed. Please check your LinkedIn email and password.' 
      });
    }

    console.log('✓ Logged in successfully!');

    // Navigate to the group page
    console.log('Navigating to group:', groupUrl);
    await page.goto(groupUrl, { waitUntil: 'domcontentloaded', timeout: 60000 });
    await page.waitForTimeout(5000);

    console.log('Looking for "Start a public post" button...');
    
    // Scroll to make sure elements are visible
    await page.evaluate(() => window.scrollTo(0, 600));
    await page.waitForTimeout(2000);

    // Take screenshot before interaction
    await page.screenshot({ path: 'playwright-group-before.png', fullPage: true });
    console.log('Screenshot saved: playwright-group-before.png');

    // Find and click "Start a public post" button using multiple strategies
    let clicked = false;
    
    // Strategy 1: Look for button with specific text
    try {
      console.log('Trying to click "Start a public post" button...');
      const startPostButton = page.locator('button:has-text("Start a public post"), button:has-text("Start public post")').first();
      
      if (await startPostButton.isVisible({ timeout: 5000 })) {
        await startPostButton.click();
        console.log('✓ Clicked "Start a public post" button!');
        clicked = true;
        await page.waitForTimeout(4000);
      }
    } catch (e) {
      console.log('Strategy 1 failed:', e.message);
    }

    // Strategy 2: Try finding by role and text
    if (!clicked) {
      try {
        console.log('Trying button with role...');
        await page.click('button[role="button"]:has-text("Start")');
        console.log('✓ Clicked start button!');
        clicked = true;
        await page.waitForTimeout(4000);
      } catch (e) {
        console.log('Strategy 2 failed:', e.message);
      }
    }

    // Strategy 3: Click any visible contenteditable area
    if (!clicked) {
      try {
        console.log('Looking for contenteditable area...');
        await page.click('[contenteditable="true"]');
        console.log('✓ Clicked contenteditable area!');
        clicked = true;
        await page.waitForTimeout(3000);
      } catch (e) {
        console.log('Strategy 3 failed:', e.message);
      }
    }

    if (!clicked) {
      await page.screenshot({ path: 'playwright-group-no-button.png', fullPage: true });
      await browser.close();
      return res.status(400).json({ 
        error: 'Could not find "Start a public post" button. Screenshot saved to playwright-group-no-button.png' 
      });
    }

    console.log('Waiting for editor modal to appear...');
    await page.waitForTimeout(3000);

    // Take screenshot after modal opens
    await page.screenshot({ path: 'playwright-group-modal.png', fullPage: true });
    console.log('Screenshot saved: playwright-group-modal.png');

    // Find the editor using Playwright's robust selectors
    console.log('Looking for post editor...');
    
    let editorFound = false;
    let editor;

    // Try to find editor with multiple selectors
    const editorSelectors = [
      'div[role="dialog"] [contenteditable="true"]',
      'div[role="textbox"][contenteditable="true"]',
      'div.ql-editor[contenteditable="true"]',
      '[contenteditable="true"][aria-label*="share"]',
      '[contenteditable="true"][aria-placeholder]',
      '[contenteditable="true"]'
    ];

    for (const selector of editorSelectors) {
      try {
        editor = page.locator(selector).first();
        if (await editor.isVisible({ timeout: 3000 })) {
          console.log(`✓ Found editor with selector: ${selector}`);
          editorFound = true;
          break;
        }
      } catch (e) {
        console.log(`Selector failed: ${selector}`);
      }
    }

    if (!editorFound) {
      await page.screenshot({ path: 'playwright-group-no-editor.png', fullPage: true });
      await browser.close();
      return res.status(400).json({ 
        error: 'Could not find post editor. Screenshot saved to playwright-group-no-editor.png' 
      });
    }

    // Inject content using human-like typing
    console.log('Injecting content into editor...');
    
    try {
      // Click to focus with random delay
      await editor.click();
      await page.waitForTimeout(1000 + Math.random() * 500);
      
      // Clear any existing content
      await page.keyboard.press('Control+A');
      await page.waitForTimeout(200);
      await page.keyboard.press('Backspace');
      await page.waitForTimeout(500 + Math.random() * 300);
      
      // Type content with human-like delays (random between 20-50ms per character)
      console.log('Typing content into editor...');
      await page.keyboard.type(fullContent, { delay: 20 + Math.random() * 30 });
      console.log('✓ Content typed successfully!');
      
      await page.waitForTimeout(2000 + Math.random() * 1000); // Random delay 2-3 seconds
    } catch (e) {
      console.log('Content injection error:', e.message);
      await page.screenshot({ path: 'playwright-group-inject-error.png', fullPage: true });
      await browser.close();
      return res.status(400).json({ 
        error: `Failed to inject content: ${e.message}` 
      });
    }

    // Verify content was injected
    const editorContent = await editor.textContent();
    console.log('Editor content length:', editorContent.length);
    console.log('Editor content preview:', editorContent.substring(0, 100));
    
    if (editorContent.length < 10) {
      console.log('⚠ Content verification failed, content might not be injected properly');
      await page.screenshot({ path: 'playwright-group-content-missing.png', fullPage: true });
      await browser.close();
      return res.status(400).json({ 
        error: 'Content was not properly injected into the editor. Screenshot saved.' 
      });
    }

    // Find and click the Post button
    console.log('=== LOOKING FOR POST BUTTON ===');
    await page.waitForTimeout(2000 + Math.random() * 1000);

    // Take screenshot before clicking post
    await page.screenshot({ path: 'playwright-group-before-post.png' });
    console.log('Screenshot saved: playwright-group-before-post.png');
    
    // List all buttons to debug
    const allButtons = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      return buttons
        .filter(btn => btn.offsetParent !== null)
        .map(btn => ({
          text: btn.textContent.trim().substring(0, 30),
          ariaLabel: btn.getAttribute('aria-label') || '',
          disabled: btn.disabled,
          className: btn.className.substring(0, 50)
        }))
        .slice(0, 15);
    });
    console.log('Visible buttons:', JSON.stringify(allButtons, null, 2));

    let posted = false;

    // Try multiple strategies to find and click Post button
    const postButtonSelectors = [
      'div[role="dialog"] button:has-text("Post")',
      'button[aria-label*="Post"]',
      'button.artdeco-button--primary:has-text("Post")',
      'button[type="submit"]:has-text("Post")',
      'button:has-text("Post")'
    ];

    for (const selector of postButtonSelectors) {
      try {
        const postButton = page.locator(selector).first();
        if (await postButton.isVisible({ timeout: 2000 }) && await postButton.isEnabled()) {
          console.log(`✓ Found Post button with selector: ${selector}`);
          
          // Take screenshot before clicking
          await page.screenshot({ path: 'playwright-before-final-click.png' });
          
          await postButton.click();
          console.log('✓ Clicked initial Post button!');
          
          // Wait a moment to see if Post Settings modal appears
          await page.waitForTimeout(2000);
          
          // Check if Post Settings modal appeared
          try {
            console.log('Checking for Post Settings modal...');
            
            // Take screenshot of potential settings modal
            await page.screenshot({ path: 'playwright-post-settings-modal.png' });
            console.log('Screenshot saved: playwright-post-settings-modal.png');
            
            // Locate the Brand Partnership toggle using ARIA role (more robust)
            const brandToggle = page.getByRole('switch', { name: /brand partnership/i });
            const doneButton = page.getByRole('button', { name: 'Done', exact: true });
            
            // Wait for the toggle to be visible (timeout if not present)
            await brandToggle.waitFor({ state: 'visible', timeout: 5000 });
            console.log('✓ Post Settings modal detected - Brand Partnership toggle found');
            
            // Check the current state (aria-checked is standard for toggles/switches)
            const isChecked = await brandToggle.getAttribute('aria-checked');
            console.log(`Current toggle state: aria-checked="${isChecked}"`);
            
            if (isChecked === 'false') {
              console.log('Toggle is OFF. Enabling now...');
              // force: true is helpful if LinkedIn has transparent click-intercepting layers
              await brandToggle.click({ force: true });
              console.log('✓ Brand Partnership toggle clicked');
              
              // CRITICAL: Wait for LinkedIn's background state to update
              // The 'Done' button flickers from blue to black - we need to wait for it to stabilize
              console.log('Waiting for Done button to stabilize after toggle...');
              await page.waitForTimeout(1000); // Small pause for the "flicker" to finish
              await doneButton.waitFor({ state: 'visible' });
              console.log('✓ Done button is now visible and stable');
              
              // Verify toggle is now enabled
              const newState = await brandToggle.getAttribute('aria-checked');
              console.log(`✓ Toggle state after click: aria-checked="${newState}"`);
            } else {
              console.log('✓ Toggle is already ON. Skipping click.');
            }
            
            // Robust Click on Done with retry logic
            // Playwright's .click() auto-waits for enabled state, but LinkedIn sometimes "fakes" it
            console.log('Clicking Done button...');
            try {
              await doneButton.click({ timeout: 5000 });
              console.log('✓ Successfully clicked Done button - settings saved');
            } catch (clickError) {
              console.log('⚠ Done button click timed out, trying forced click with dispatchEvent...');
              await doneButton.dispatchEvent('click');
              console.log('✓ Done button clicked via dispatchEvent');
            }
            
            // CRITICAL: Wait for Post Settings modal to FULLY CLOSE before proceeding
            console.log('Waiting for Post Settings modal to close...');
            await page.waitForTimeout(2000);
            
            // Verify the Post Settings modal is actually gone
            const settingsModalStillVisible = await page.getByRole('switch', { name: /brand partnership/i }).isVisible().catch(() => false);
            if (settingsModalStillVisible) {
              console.log('⚠ Warning: Post Settings modal still visible after clicking Done!');
              // Try pressing Escape to close it
              await page.keyboard.press('Escape');
              await page.waitForTimeout(1000);
            } else {
              console.log('✓ Post Settings modal closed successfully');
            }
            
            // Take screenshot after handling settings
            await page.screenshot({ path: 'playwright-after-settings.png' });
            console.log('Screenshot saved: playwright-after-settings.png');
            
          } catch (toggleError) {
            // If Brand Partnership toggle not found, Post Settings modal likely didn't appear
            console.log('⚠ Post Settings modal not detected or toggle not found');
            console.log('Error details:', toggleError.message);
            console.log('Continuing with standard post flow...');
          }
          
          // IMPORTANT: We are now back on the main post editor screen
          // Need to find and click the FINAL "Post" button to actually submit
          console.log('=== NOW LOOKING FOR FINAL POST BUTTON TO SUBMIT ===');
          await page.waitForTimeout(2000);
          
          // More specific selectors that target the submission button in the main editor
          const finalPostSelectors = [
            // Look for Post button specifically in the footer area of the editor modal
            'div[role="dialog"] footer button:has-text("Post")',
            'div[role="dialog"] div[data-test-modal-footer] button:has-text("Post")',
            // Look for the primary action button that's NOT in a nested modal
            'div[role="dialog"]:not(:has(div[role="dialog"])) button.artdeco-button--primary:has-text("Post")',
            // Fallback to main dialog Post button
            'div[role="dialog"] button.artdeco-button--primary:has-text("Post")',
            'button[aria-label*="Post"]:visible',
          ];
          
          let finalButtonClicked = false;
          
          for (const selector of finalPostSelectors) {
            try {
              console.log(`Trying final Post button selector: ${selector}`);
              const finalButton = page.locator(selector).first();
              
              if (await finalButton.isVisible({ timeout: 3000 })) {
                // Verify it's enabled and not disabled
                const isEnabled = await finalButton.isEnabled();
                const buttonText = await finalButton.textContent();
                console.log(`Found button - Text: "${buttonText.trim()}", Enabled: ${isEnabled}`);
                
                if (isEnabled) {
                  console.log(`✓ Clicking final Post button with selector: ${selector}`);
                  await finalButton.click();
                  console.log('✓✓✓ FINAL POST BUTTON CLICKED - Post should be submitting!');
                  finalButtonClicked = true;
                  break;
                }
              }
            } catch (e) {
              console.log(`Selector failed: ${selector} - ${e.message}`);
            }
          }
          
          if (!finalButtonClicked) {
            console.log('❌ ERROR: Could not find or click final Post button!');
            await page.screenshot({ path: 'playwright-final-post-button-not-found.png' });
            await browser.close();
            return res.status(400).json({ 
              error: 'Post Settings handled but could not click final Post button. Check playwright-final-post-button-not-found.png' 
            });
          }
          
          posted = true;
          
          // Wait for modal to close (indicates post was submitted)
          console.log('Waiting for modal to close...');
          try {
            await page.waitForSelector('div[role="dialog"]', { state: 'hidden', timeout: 10000 });
            console.log('✓ Modal closed - post likely submitted!');
          } catch (e) {
            console.log('⚠ Modal did not close, checking if post is being processed...');
          }
          
          // Additional wait for post processing
          await page.waitForTimeout(5000);
          break;
        }
      } catch (e) {
        console.log(`Post button selector failed: ${selector}`);
      }
    }

    if (!posted) {
      await page.screenshot({ path: 'playwright-group-no-post-button.png' });
      await browser.close();
      return res.status(400).json({ 
        error: 'Could not find or click Post button. Screenshot saved to playwright-group-no-post-button.png' 
      });
    }

    // Wait a bit more to ensure post is processed
    console.log('Waiting for post to be processed by LinkedIn...');
    await page.waitForTimeout(3000);

    console.log('✓ Post submitted to LinkedIn!');
    
    // Reload the group page to verify the post appears
    console.log('Reloading group page to verify post...');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await page.waitForTimeout(5000);
    
    // Take screenshot after posting and reload
    await page.screenshot({ path: 'playwright-group-after-post.png', fullPage: true });
    console.log('Screenshot saved: playwright-group-after-post.png');
    
    // Try to find the post we just created by searching for part of the content
    const contentPreview = fullContent.substring(0, 50).trim();
    console.log('Searching for posted content:', contentPreview.substring(0, 30) + '...');
    
    const postFound = await page.locator(`text=${contentPreview.substring(0, 30)}`).isVisible().catch(() => false);
    
    if (postFound) {
      console.log('✓✓✓ POST VERIFIED - Found the posted content on the page!');
    } else {
      console.log('⚠ Could not immediately find the posted content. It may still be processing or pending approval.');
    }
    
    // Check if there are any error messages on the page
    const hasError = await page.locator('text=/error|failed|couldn\'t|unable/i').isVisible().catch(() => false);
    if (hasError) {
      console.log('⚠ Possible error detected on page');
      await page.screenshot({ path: 'playwright-group-error-detected.png' });
      await browser.close();
      return res.status(400).json({ 
        error: 'LinkedIn may have rejected the post. Check playwright-group-error-detected.png' 
      });
    }

    // Get post URL
    let postUrl = null;
    try {
      await page.waitForTimeout(3000);
      const profileLink = await page.locator('a[href*="/in/"]').first().getAttribute('href');
      if (profileLink) {
        const username = profileLink.match(/\/in\/([^\/\?]+)/)?.[1];
        if (username) {
          postUrl = `https://www.linkedin.com/in/${username}/recent-activity/all/`;
          console.log('Recent activity URL:', postUrl);
        }
      }
    } catch (e) {
      console.log('Could not get post URL:', e.message);
    }

    await browser.close();

    res.json({ 
      success: true, 
      message: 'Posted to LinkedIn group successfully using Playwright!',
      postUrl: postUrl
    });

  } catch (error) {
    console.error('Error posting to LinkedIn group:', error);
    
    if (browser) {
      await browser.close();
    }

    res.status(500).json({ 
      error: 'Failed to post to LinkedIn group',
      details: error.message 
    });
  }
});

// Route: Post to LinkedIn Group using Puppeteer (BACKUP - OLD VERSION)
app.post('/api/post-to-linkedin-group-puppeteer', async (req, res) => {
  let browser;
  try {
    const { content, hashtags } = req.body;

    if (!content) {
      return res.status(400).json({ 
        error: 'Content is required' 
      });
    }

    // Hard-coded group URL
    const groupUrl = 'https://www.linkedin.com/groups/17767014/';

    // Check if LinkedIn credentials are available
    if (!process.env.LINKEDIN_EMAIL || !process.env.LINKEDIN_PASSWORD) {
      return res.status(400).json({ 
        error: 'LinkedIn email and password not configured. Please add LINKEDIN_EMAIL and LINKEDIN_PASSWORD to your .env file.' 
      });
    }

    // Combine content with hashtags
    const fullContent = hashtags ? `${content}\n\n${hashtags}` : content;
    
    console.log('='.repeat(50));
    console.log('CONTENT TO POST TO GROUP:');
    console.log(fullContent);
    console.log('GROUP URL:', groupUrl);
    console.log('='.repeat(50));

    console.log('Launching browser...');
    
    // Launch browser
    browser = await puppeteer.launch({
      headless: false,
      args: [
        '--no-sandbox',
        '--disable-setuid-sandbox',
        '--disable-blink-features=AutomationControlled',
        '--disable-dev-shm-usage'
      ]
    });

    const page = await browser.newPage();
    
    await page.setUserAgent('Mozilla/5.0 (Windows NT 10.0; Win64; x64) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/121.0.0.0 Safari/537.36');
    await page.setViewport({ width: 1280, height: 800 });

    console.log('Navigating to LinkedIn...');
    
    // Navigate to LinkedIn login
    await page.goto('https://www.linkedin.com/login', { 
      waitUntil: 'domcontentloaded',
      timeout: 60000 
    });

    await delay(2000);

    console.log('Logging in...');

    // Fill in login credentials
    await page.waitForSelector('#username', { timeout: 10000 });
    await page.type('#username', process.env.LINKEDIN_EMAIL, { delay: 100 });
    await page.type('#password', process.env.LINKEDIN_PASSWORD, { delay: 100 });

    // Click login button
    await page.click('button[type="submit"]');
    
    try {
      await page.waitForNavigation({ waitUntil: 'domcontentloaded', timeout: 60000 });
    } catch (error) {
      console.log('Navigation timeout, checking if login was successful...');
    }

    await delay(3000);

    console.log('Login attempt completed, checking status...');

    // Check for security checkpoint
    const currentUrl = page.url();
    if (currentUrl.includes('checkpoint') || currentUrl.includes('challenge')) {
      console.log('Security checkpoint detected');
      await delay(30000);
      
      if (page.url().includes('checkpoint') || page.url().includes('challenge')) {
        await browser.close();
        return res.status(400).json({ 
          error: 'LinkedIn security verification required. Please complete the verification in the browser window and try again.' 
        });
      }
    }

    // Check if login was successful
    if (currentUrl.includes('login') || currentUrl.includes('uas/login')) {
      await browser.close();
      return res.status(400).json({ 
        error: 'Login failed. Please check your LinkedIn email and password in the .env file.' 
      });
    }

    console.log('Logged in successfully!');

    // Navigate to the group page
    console.log('Navigating to group:', groupUrl);
    await page.goto(groupUrl, { 
      waitUntil: 'domcontentloaded',
      timeout: 60000 
    });

    await delay(5000);

    console.log('Creating group post...');
    
    // Scroll down to make sure post area is visible
    console.log('Scrolling to reveal post area...');
    await page.evaluate(() => {
      window.scrollTo(0, 600);
    });
    await delay(3000);

    let modalOpened = false;
    let editor = null;
    
    // Take a screenshot before trying to interact
    await page.screenshot({ path: 'debug-group-before.png', fullPage: true });
    console.log('Screenshot saved: debug-group-before.png');
    
    // First, try to find ALL possible interactive elements
    console.log('Analyzing ALL interactive elements on page...');
    const pageElements = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button')).map(el => ({
        type: 'button',
        text: el.textContent.trim().substring(0, 50),
        ariaLabel: el.getAttribute('aria-label'),
        visible: el.offsetParent !== null
      }));
      
      const editables = Array.from(document.querySelectorAll('[contenteditable="true"]')).map(el => ({
        type: 'contenteditable',
        tag: el.tagName,
        placeholder: el.getAttribute('placeholder'),
        ariaLabel: el.getAttribute('aria-label'),
        className: el.className.substring(0, 50),
        visible: el.offsetParent !== null
      }));
      
      const textareas = Array.from(document.querySelectorAll('textarea')).map(el => ({
        type: 'textarea',
        placeholder: el.getAttribute('placeholder'),
        ariaLabel: el.getAttribute('aria-label'),
        visible: el.offsetParent !== null
      }));
      
      const inputs = Array.from(document.querySelectorAll('input[type="text"]')).map(el => ({
        type: 'input',
        placeholder: el.getAttribute('placeholder'),
        ariaLabel: el.getAttribute('aria-label'),
        visible: el.offsetParent !== null
      }));
      
      return { buttons: buttons.slice(0, 30), editables, textareas, inputs };
    });
    
    console.log('=== PAGE ANALYSIS ===');
    console.log('Buttons:', JSON.stringify(pageElements.buttons, null, 2));
    console.log('Contenteditable:', JSON.stringify(pageElements.editables, null, 2));
    console.log('Textareas:', JSON.stringify(pageElements.textareas, null, 2));
    console.log('Inputs:', JSON.stringify(pageElements.inputs, null, 2));
    console.log('===================');
    
    // First, close any open modals (like event creation)
    console.log('Checking for and closing any unwanted modals...');
    await page.evaluate(() => {
      // Look for close/dismiss buttons
      const closeButtons = Array.from(document.querySelectorAll('button'));
      const dismissBtn = closeButtons.find(btn => {
        const ariaLabel = (btn.getAttribute('aria-label') || '').toLowerCase();
        return ariaLabel.includes('dismiss') || ariaLabel.includes('close');
      });
      if (dismissBtn && dismissBtn.offsetParent !== null) {
        dismissBtn.click();
      }
    });
    await delay(1000);
    
    // Strategy 1: Look specifically for "Start a public post" button or link (HIGH PRIORITY)
    console.log('Strategy 1: Looking for "Start a public post" button/link...');
    const foundStartPostButton = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button, a, div[role="button"]'));
      
      for (const btn of buttons) {
        const text = btn.textContent.trim().toLowerCase();
        const ariaLabel = (btn.getAttribute('aria-label') || '').toLowerCase();
        
        // Look specifically for "Start a public post" or similar
        if ((text.includes('start a public post') || 
             text.includes('start public post') ||
             ariaLabel.includes('start a public post') ||
             ariaLabel.includes('start public post')) &&
            btn.offsetParent !== null) {
          
          // Make sure it's not a three dots menu button (usually has only icon and short/no text)
          const hasOnlyIcon = btn.querySelector('svg') && text.length < 5;
          
          if (!hasOnlyIcon) {
            btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
            btn.click();
            return { success: true, text: btn.textContent.trim(), ariaLabel: btn.getAttribute('aria-label') };
          }
        }
      }
      return { success: false };
    });
    
    if (foundStartPostButton.success) {
      console.log('✓ Clicked "Start a public post" button:', foundStartPostButton.text);
      await delay(4000);
      
      const hasModal = await page.evaluate(() => {
        return document.querySelector('[role="dialog"]') !== null ||
               document.querySelectorAll('[contenteditable="true"]').length > 0;
      });
      
      if (hasModal) {
        console.log('✓ Modal/editor appeared after clicking "Start a public post"!');
        modalOpened = true;
      }
    }
    
    // Strategy 2: Look for post input area with placeholder text
    if (!modalOpened) {
      console.log('Strategy 2: Looking for post input area with placeholder text...');
      const foundPostArea = await page.evaluate(() => {
        // Look for input areas with relevant placeholders
        const editables = Array.from(document.querySelectorAll('[contenteditable="true"]'));
        const textareas = Array.from(document.querySelectorAll('textarea'));
        
        for (const el of [...editables, ...textareas]) {
          const placeholder = (el.getAttribute('placeholder') || '').toLowerCase();
          const ariaLabel = (el.getAttribute('aria-label') || '').toLowerCase();
          
          // Look for common group post placeholders
          if ((placeholder.includes('contribute') || 
               placeholder.includes('share') ||
               placeholder.includes('post') ||
               placeholder.includes('what do you want to talk about') ||
               ariaLabel.includes('contribute') ||
               ariaLabel.includes('share your thoughts')) &&
              el.offsetParent !== null) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.click();
            el.focus();
            return { success: true, placeholder, ariaLabel };
          }
        }
        return { success: false };
      });
      
      if (foundPostArea.success) {
        console.log('✓ Found post input area with placeholder:', foundPostArea.placeholder || foundPostArea.ariaLabel);
        await delay(3000);
        modalOpened = true;
      }
    }
    
    // Strategy 3: Click any button that might open post dialog (excluding events and three-dot menus)
    if (!modalOpened) {
      console.log('Strategy 3: Looking for buttons that might open post creation...');
    const clickedButton = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      
      // Look for buttons with these keywords
      const includeKeywords = ['contribute', 'post', 'share', 'write', 'add post', 'start a post', 'start post'];
      const excludeKeywords = ['event', 'calendar', 'meeting'];
      
      for (const btn of buttons) {
        const text = btn.textContent.trim().toLowerCase();
        const ariaLabel = (btn.getAttribute('aria-label') || '').toLowerCase();
        const combinedText = text + ' ' + ariaLabel;
        
        // IMPORTANT: Skip three dots / menu buttons (they usually have only icons and short/empty text)
        if (text.length < 5 && btn.querySelector('svg')) {
          continue;
        }
        
        // Skip if contains exclude keywords
        if (excludeKeywords.some(keyword => combinedText.includes(keyword))) {
          continue;
        }
        
        // Check for include keywords
        if (includeKeywords.some(keyword => combinedText.includes(keyword)) && btn.offsetParent !== null) {
          btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
          btn.click();
          return { success: true, text: btn.textContent.trim(), ariaLabel: btn.getAttribute('aria-label') };
        }
      }
      return { success: false };
    });
    
    if (clickedButton.success) {
      console.log('✓ Clicked button:', clickedButton.text, clickedButton.ariaLabel);
      await delay(4000);
      
      const hasModal = await page.evaluate(() => {
        return document.querySelector('[role="dialog"]') !== null ||
               document.querySelectorAll('[contenteditable="true"]').length > 0;
      });
      
      if (hasModal) {
        console.log('✓ Modal/editor appeared after button click!');
        modalOpened = true;
      }
    }
    
    // Strategy 4: Try to find and click any contenteditable or textarea
    if (!modalOpened) {
      console.log('Strategy 4: Looking for direct contenteditable/textarea...');
      const foundInput = await page.evaluate(() => {
        // Try contenteditable first
        const editables = Array.from(document.querySelectorAll('[contenteditable="true"]'));
        for (const el of editables) {
          if (el.offsetParent !== null) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.click();
            el.focus();
            return { success: true, type: 'contenteditable', tag: el.tagName };
          }
        }
        
        // Try textareas
        const textareas = Array.from(document.querySelectorAll('textarea'));
        for (const el of textareas) {
          if (el.offsetParent !== null) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.click();
            el.focus();
            return { success: true, type: 'textarea' };
          }
        }
        
        return { success: false };
      });
      
      if (foundInput.success) {
        console.log('✓ Found and clicked:', foundInput.type, foundInput.tag);
        await delay(3000);
        modalOpened = true;
      }
    }
    
    // Strategy 5: Try clicking on the share box area (common in groups)
    if (!modalOpened) {
      console.log('Strategy 5: Looking for share box area...');
      const shareBoxClicked = await page.evaluate(() => {
        const selectors = [
          '.share-box',
          '[data-control-name*="share"]',
          '[class*="share"]',
          '[class*="composer"]',
          '[class*="post-box"]'
        ];
        
        for (const selector of selectors) {
          try {
            const elements = document.querySelectorAll(selector);
            for (const el of elements) {
              if (el.offsetParent !== null) {
                el.scrollIntoView({ behavior: 'smooth', block: 'center' });
                el.click();
                return { success: true, selector };
              }
            }
          } catch (e) {
            continue;
          }
        }
        return { success: false };
      });
      
      if (shareBoxClicked.success) {
        console.log('✓ Clicked share box:', shareBoxClicked.selector);
        await delay(4000);
        
        // Verify if editor actually appeared after clicking
        const editorAppeared = await page.evaluate(() => {
          return document.querySelectorAll('[contenteditable="true"]').length > 0 ||
                 document.querySelectorAll('textarea').length > 0;
        });
        
        if (editorAppeared) {
          console.log('✓ Editor appeared after share box click!');
          modalOpened = true;
        } else {
          console.log('⚠ No editor appeared after share box click');
        }
      }
    }
    
    // Strategy 6: Try pressing Tab key to focus into editor (sometimes LinkedIn hides the editor until focused)
    if (!modalOpened) {
      console.log('Strategy 6: Trying to Tab into hidden editor...');
      await page.keyboard.press('Tab');
      await delay(1000);
      await page.keyboard.press('Tab');
      await delay(2000);
      
      const editorAppeared = await page.evaluate(() => {
        return document.querySelectorAll('[contenteditable="true"]').length > 0 ||
               document.querySelectorAll('textarea').length > 0;
      });
      
      if (editorAppeared) {
        console.log('✓ Editor appeared after Tab key!');
        modalOpened = true;
      }
    }
    
    // Strategy 7: Look for ANY input-like element and click it
    if (!modalOpened) {
      console.log('Strategy 7: Looking for any input/textarea element...');
      const inputClicked = await page.evaluate(() => {
        // Look for input fields
        const inputs = Array.from(document.querySelectorAll('input[type="text"], textarea, [contenteditable]'));
        
        for (const el of inputs) {
          // Skip hidden elements
          if (el.offsetParent === null) continue;
          
          // Skip search boxes and other non-post inputs
          const placeholder = (el.getAttribute('placeholder') || '').toLowerCase();
          const ariaLabel = (el.getAttribute('aria-label') || '').toLowerCase();
          const combined = placeholder + ' ' + ariaLabel;
          
          // Look for post-related placeholders
          if (combined.includes('share') || combined.includes('post') || 
              combined.includes('write') || combined.includes('say something') ||
              combined.includes('contribute') || combined.includes('start')) {
            el.scrollIntoView({ behavior: 'smooth', block: 'center' });
            el.click();
            el.focus();
            return { success: true, type: el.tagName, placeholder, ariaLabel };
          }
        }
        
        return { success: false };
      });
      
      if (inputClicked.success) {
        console.log('✓ Clicked input element:', inputClicked.type, inputClicked.placeholder || inputClicked.ariaLabel);
        await delay(3000);
        modalOpened = true;
      }
    }

    if (!modalOpened) {
      await page.screenshot({ path: 'debug-group-after.png', fullPage: true });
      console.log('Could not find post creation interface.');
      console.log('Screenshots saved: debug-group-before.png and debug-group-after.png');
      await browser.close();
      return res.status(400).json({ 
        error: 'Could not find the group post input area. LinkedIn UI may have changed or the "Start a public post" button was not found. Check the screenshots: debug-group-before.png and debug-group-after.png. Make sure you can manually post to this group first.' 
      });
    }

    console.log('Group post editor should be ready, looking for it...');
    
    // Wait for the post editor to appear after clicking "Start a public post"
    console.log('Waiting for modal and editor to load...');
    await delay(4000);  // Increased wait time for modal to fully load
    
    // Take screenshot after modal should have opened
    await page.screenshot({ path: 'debug-group-modal-opened.png', fullPage: true });
    console.log('Screenshot saved: debug-group-modal-opened.png');
    
    // First, verify the modal/dialog is present
    const modalSelectors = [
      'div[role="dialog"]',
      'div.artdeco-modal',
      'div[data-test-modal]',
      '.share-creation-state',
      '.artdeco-modal__content'
    ];
    
    let modalFound = false;
    let modalElement = null;
    for (const selector of modalSelectors) {
      try {
        const modal = await page.$(selector);
        if (modal) {
          console.log(`✓ Found modal with selector: ${selector}`);
          modalFound = true;
          modalElement = modal;
          break;
        }
      } catch (e) {
        continue;
      }
    }
    
    if (modalFound) {
      console.log('✓ Post modal is open, now looking for editor inside modal...');
    } else {
      console.log('⚠ No modal container found, will look for inline editor...');
    }
    
    // Look for ALL contenteditable elements and list them for debugging
    const allEditables = await page.evaluate(() => {
      const editables = Array.from(document.querySelectorAll('[contenteditable="true"]'));
      return editables.map((el, index) => ({
        index,
        tagName: el.tagName,
        className: el.className.substring(0, 50),
        placeholder: el.getAttribute('placeholder') || '',
        ariaLabel: el.getAttribute('aria-label') || '',
        ariaPlaceholder: el.getAttribute('aria-placeholder') || '',
        dataPlaceholder: el.getAttribute('data-placeholder') || '',
        role: el.getAttribute('role') || '',
        visible: el.offsetParent !== null,
        text: el.textContent.substring(0, 30)
      }));
    });
    
    console.log('=== ALL CONTENTEDITABLE ELEMENTS ===');
    console.log(JSON.stringify(allEditables, null, 2));
    console.log('====================================');
    
    // Updated editor selectors - more comprehensive for 2026 LinkedIn
    const editorSelectors = [
      // Most specific first - within modal
      'div[role="dialog"] [contenteditable="true"]',
      'div[role="dialog"] div[role="textbox"]',
      '.artdeco-modal [contenteditable="true"]',
      
      // Modern LinkedIn group post editors (2026)
      'div[data-test-ql-editor-contenteditable="true"]',
      'div[data-ql-editor="true"]',
      'div.ql-editor[contenteditable="true"]',
      'div.ql-editor',
      
      // Contenteditable with specific roles and attributes
      'div[contenteditable="true"][role="textbox"]',
      'div[contenteditable="true"][aria-multiline="true"]',
      'div[contenteditable="true"][data-placeholder]',
      'div[contenteditable="true"][aria-placeholder]',
      
      // Generic contenteditable
      'div[contenteditable="true"]',
      
      // Roles and labels
      'div[role="textbox"][contenteditable="true"]',
      'div[aria-label*="Share your thoughts"]',
      'div[aria-label*="content"][contenteditable="true"]',
      
      // Placeholders
      'div[aria-placeholder*="talk about"]',
      'div[aria-placeholder*="Share your thoughts"]',
      'div[data-placeholder*="talk"]',
      'div[data-placeholder*="share"]',
      
      // Class-based
      '.ql-container .ql-editor',
      'div.editor-content',
      '.msg-form__contenteditable',
      
      // Generic fallback
      '[contenteditable="true"]',
      'textarea[placeholder*="share"]',
      'textarea[aria-label*="share"]',
      'textarea'
    ];

    let editor = null;
    let editorSelector = null;
    
    for (const selector of editorSelectors) {
      try {
        console.log(`Trying editor selector: ${selector}`);
        await page.waitForSelector(selector, { timeout: 3000 });
        const elements = await page.$$(selector);
        
        // Try each matching element
        for (const el of elements) {
          // Verify the element is visible and is actually a post editor
          const elementInfo = await page.evaluate((element) => {
            const style = window.getComputedStyle(element);
            const isVisible = style.display !== 'none' && 
                             style.visibility !== 'hidden' && 
                             style.opacity !== '0' &&
                             element.offsetParent !== null;
            
            if (!isVisible) return { isVisible: false };
            
            // Get element details
            const placeholder = element.getAttribute('placeholder') || '';
            const ariaLabel = element.getAttribute('aria-label') || '';
            const className = element.className || '';
            const tagName = element.tagName;
            const combined = (placeholder + ' ' + ariaLabel + ' ' + className).toLowerCase();
            
            // Skip search boxes, filters, and other non-post inputs
            const skipKeywords = ['search', 'filter', 'find', 'username', 'email', 'password'];
            const isSkip = skipKeywords.some(keyword => combined.includes(keyword));
            
            // For INPUT/TEXTAREA, must have post-related keywords
            if (tagName === 'INPUT' || tagName === 'TEXTAREA') {
              const postKeywords = ['share', 'post', 'write', 'contribute', 'say something', 'start'];
              const isPostField = postKeywords.some(keyword => combined.includes(keyword));
              
              return {
                isVisible: true,
                tagName,
                placeholder,
                ariaLabel,
                isValid: !isSkip && isPostField,
                reason: isSkip ? 'skip keyword' : (!isPostField ? 'no post keyword' : 'ok')
              };
            }
            
            // For contenteditable, just check it's not a skip field
            return {
              isVisible: true,
              tagName,
              placeholder,
              ariaLabel,
              isValid: !isSkip,
              reason: isSkip ? 'skip keyword' : 'ok'
            };
          }, el);
          
          if (elementInfo.isVisible && elementInfo.isValid) {
            editor = el;
            editorSelector = selector;
            console.log(`✓ Found valid editor: ${selector} (${elementInfo.tagName}, "${elementInfo.placeholder || elementInfo.ariaLabel}")`);
            break;
          } else if (elementInfo.isVisible) {
            console.log(`Skipping ${selector}: ${elementInfo.reason} (${elementInfo.tagName})`);
          } else {
            console.log(`Found ${selector} but not visible`);
          }
        }
        
        if (editor) break;
      } catch (e) {
        console.log(`Failed with selector: ${selector}`);
        continue;
      }
    }

    if (!editor) {
      // Take a screenshot for debugging
      await page.screenshot({ path: 'debug-group-editor.png', fullPage: true });
      console.log('Screenshot saved to debug-group-editor.png');
      
      // Print page info for debugging
      const pageInfo = await page.evaluate(() => {
        return {
          url: window.location.href,
          title: document.title,
          hasModal: !!document.querySelector('[role="dialog"]'),
          contentEditableCount: document.querySelectorAll('[contenteditable="true"]').length
        };
      });
      console.log('Page info:', pageInfo);
      
      await browser.close();
      return res.status(400).json({ 
        error: 'Could not find the post editor. LinkedIn UI may have changed. A screenshot has been saved to debug-group-editor.png for troubleshooting.',
        debug: pageInfo
      });
    }
    
    // Inject the content - handle different element types with multiple methods
    console.log(`=== INJECTING CONTENT ===`);
    console.log(`Content preview: ${fullContent.substring(0, 100)}...`);
    console.log(`Content length: ${fullContent.length} characters`);
    
    // Method 1: Try direct JavaScript injection with multiple approaches
    const injectionResult = await page.evaluate((el, text) => {
      if (!el) return { success: false, reason: 'Element not found' };
      
      try {
        // Scroll element into view and focus
        el.scrollIntoView({ behavior: 'smooth', block: 'center' });
        el.focus();
        el.click();
        
        // Clear any existing content
        el.innerHTML = '';
        el.textContent = '';
        
        // Wait a bit for focus
        setTimeout(() => {}, 100);
        
        // Method A: For contenteditable divs - set innerHTML with line breaks
        if (el.tagName === 'DIV' && el.isContentEditable) {
          const htmlContent = text.replace(/\n/g, '<br>');
          el.innerHTML = htmlContent;
          
          // Trigger all necessary events
          el.dispatchEvent(new Event('focus', { bubbles: true }));
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          el.dispatchEvent(new KeyboardEvent('keydown', { bubbles: true }));
          el.dispatchEvent(new KeyboardEvent('keyup', { bubbles: true }));
          
          return { success: true, type: 'contenteditable-div', method: 'innerHTML', length: text.length };
        }
        
        // Method B: For textarea and input
        if (el.tagName === 'TEXTAREA' || el.tagName === 'INPUT') {
          el.value = text;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          el.dispatchEvent(new Event('change', { bubbles: true }));
          return { success: true, type: el.tagName, method: 'value', length: text.length };
        }
        
        // Method C: Generic contenteditable - try textContent
        if (el.isContentEditable) {
          el.textContent = text;
          el.dispatchEvent(new Event('input', { bubbles: true }));
          return { success: true, type: 'contenteditable-generic', method: 'textContent', length: text.length };
        }
        
        return { success: false, reason: 'Element type not supported: ' + el.tagName };
      } catch (error) {
        return { success: false, reason: 'Exception: ' + error.message };
      }
    }, editor, fullContent);
    
    console.log('Injection result:', JSON.stringify(injectionResult, null, 2));
    
    if (!injectionResult.success) {
      console.log('⚠ JavaScript injection failed, trying typing method...');
      
      // Method 2: Fallback - Try typing the content character by character
      try {
        await editor.click({ clickCount: 3 });  // Triple click to select all
        await delay(500);
        await page.keyboard.press('Backspace');  // Clear selection
        await delay(500);
        
        // Type the content (slower but more reliable)
        await page.keyboard.type(fullContent, { delay: 10 });
        console.log('✓ Content typed successfully using keyboard!');
        
        await delay(2000);
      } catch (typingError) {
        await page.screenshot({ path: 'debug-injection-failed.png', fullPage: true });
        await browser.close();
        return res.status(400).json({ 
          error: `Content injection failed: ${injectionResult.reason}. Typing also failed: ${typingError.message}. Screenshot saved.` 
        });
      }
    } else {
      console.log(`✓ Content injected successfully! (${injectionResult.length} chars, method: ${injectionResult.method})`);
    }
    
    // Wait and verify content is in the editor
    await delay(2000);
    
    const contentVerification = await page.evaluate((el) => {
      const content = el.textContent || el.value || el.innerHTML || '';
      return {
        hasContent: content.length > 0,
        contentLength: content.length,
        preview: content.substring(0, 100)
      };
    }, editor);
    
    console.log('Content verification:', JSON.stringify(contentVerification, null, 2));
    
    if (!contentVerification.hasContent) {
      await page.screenshot({ path: 'debug-content-not-found.png', fullPage: true });
      await browser.close();
      return res.status(400).json({ 
        error: 'Content injection appeared to succeed but content is not visible in editor. Screenshot saved to debug-content-not-found.png' 
      });
    }

    console.log('=== LOOKING FOR POST BUTTON ===');
    await delay(2000);

    // Take screenshot before clicking post
    await page.screenshot({ path: 'debug-group-postbutton.png', fullPage: false });
    console.log('Screenshot saved: debug-group-postbutton.png');
    
    // List all buttons for debugging
    const allButtons = await page.evaluate(() => {
      const buttons = Array.from(document.querySelectorAll('button'));
      return buttons.map((btn, index) => ({
        index,
        text: btn.textContent.trim().substring(0, 30),
        ariaLabel: btn.getAttribute('aria-label') || '',
        type: btn.type || '',
        disabled: btn.disabled,
        className: btn.className.substring(0, 50),
        visible: btn.offsetParent !== null
      })).filter(b => b.visible).slice(0, 20);  // Only visible buttons, first 20
    });
    
    console.log('=== ALL VISIBLE BUTTONS ===');
    console.log(JSON.stringify(allButtons, null, 2));
    console.log('===========================');

    // Click the Post button - Updated selectors for 2026 with comprehensive search
    const postButtonSelectors = [
      // Most specific - blue Post button in modal
      'div[role="dialog"] button[aria-label*="Post"]:not([disabled])',
      'div[role="dialog"] button.artdeco-button--primary:not([disabled])',
      '.artdeco-modal button[aria-label*="Post"]:not([disabled])',
      '.artdeco-modal button.artdeco-button--primary:not([disabled])',
      
      // General Post button selectors
      'button[aria-label="Post"]:not([disabled])',
      'button[aria-label*="Post"]:not([disabled])',
      'button[type="submit"]:not([disabled])',
      'button.share-actions__primary-action:not([disabled])',
      'button[data-test-share-post-button]:not([disabled])',
      'button.artdeco-button--primary:not([disabled])',
      '.share-actions button.artdeco-button--primary:not([disabled])',
      'button.msg-form__send-button:not([disabled])',
      
      // Generic blue button
      'button.artdeco-button--primary:not([disabled])'
    ];

    let posted = false;
    for (const selector of postButtonSelectors) {
      try {
        await delay(1000);
        
        const button = await page.$(selector);
        if (button) {
          const buttonInfo = await page.evaluate(btn => ({
            disabled: btn.disabled,
            text: btn.textContent.trim(),
            ariaLabel: btn.getAttribute('aria-label')
          }), button);
          
          if (!buttonInfo.disabled) {
            console.log(`✓ Found Post button with selector: ${selector}`);
            console.log(`  Button text: "${buttonInfo.text}", aria-label: "${buttonInfo.ariaLabel}"`);
            await button.click();
            console.log('✓ Clicked Post button!');
            posted = true;
            await delay(4000);  // Wait for post to complete
            break;
          } else {
            console.log(`Button found but disabled: ${selector}`);
          }
        }
      } catch (e) {
        console.log(`Failed with selector ${selector}: ${e.message}`);
        continue;
      }
    }

    if (!posted) {
      // Fallback Method 1: Try finding by text "Post" and clicking
      console.log('Selector method failed. Trying to find Post button by text...');
      const jsClickResult = await page.evaluate(() => {
        const buttons = Array.from(document.querySelectorAll('button'));
        
        // Look for buttons with text "Post" (case insensitive, exact or contains)
        for (const btn of buttons) {
          const text = btn.textContent.trim().toLowerCase();
          const ariaLabel = (btn.getAttribute('aria-label') || '').toLowerCase();
          
          // Must say "post" and be visible and enabled
          if ((text === 'post' || text.includes('post')) && 
              !btn.disabled &&
              btn.offsetParent !== null) {
            
            // Prefer primary/blue buttons
            const isPrimary = btn.className.includes('primary') || 
                            btn.className.includes('blue');
            
            if (isPrimary || text === 'post') {
              btn.scrollIntoView({ behavior: 'smooth', block: 'center' });
              btn.click();
              return { success: true, text: btn.textContent.trim(), method: 'text-search' };
            }
          }
        }
        return { success: false };
      });
      
      if (jsClickResult.success) {
        console.log(`✓ JavaScript click succeeded! Button text: "${jsClickResult.text}"`);
        posted = true;
        await delay(4000);
      }
    }
    
    if (!posted) {
      // Fallback Method 2: Try clicking any primary button in modal
      console.log('Trying to click any primary button in modal...');
      const primaryButtonClick = await page.evaluate(() => {
        const dialog = document.querySelector('div[role="dialog"]');
        if (!dialog) return { success: false, reason: 'No dialog found' };
        
        const buttons = Array.from(dialog.querySelectorAll('button'));
        const primaryButton = buttons.find(btn => 
          btn.className.includes('primary') && 
          !btn.disabled &&
          btn.offsetParent !== null
        );
        
        if (primaryButton) {
          primaryButton.click();
          return { success: true, text: primaryButton.textContent.trim() };
        }
        return { success: false, reason: 'No primary button found' };
      });
      
      if (primaryButtonClick.success) {
        console.log(`✓ Clicked primary button: "${primaryButtonClick.text}"`);
        posted = true;
        await delay(4000);
      }
    }
    
    if (!posted) {
      await page.screenshot({ path: 'debug-group-postbutton.png', fullPage: false });
      await browser.close();
      return res.status(400).json({ 
        error: 'Could not click the Post button. Screenshot saved to debug-group-postbutton.png.' 
      });
    }

    console.log('Post button clicked! Waiting for post to be created...');
    await delay(5000);

    // Verify the post was created by checking if modal closed or post appeared
    const postVerification = await page.evaluate(() => {
      const modal = document.querySelector('[role="dialog"]');
      const hasModal = modal !== null;
      return {
        modalStillOpen: hasModal,
        modalExists: modal ? true : false
      };
    });
    
    console.log('Post verification:', postVerification);
    
    // If modal is still open, there might be an error or validation issue
    if (postVerification.modalStillOpen) {
      console.log('WARNING: Modal is still open after clicking Post button.');
      console.log('This might indicate the post was not accepted. Checking for errors...');
      
      // Check for error messages
      const errorMessage = await page.evaluate(() => {
        const errors = document.querySelectorAll('[role="alert"], .artdeco-inline-feedback--error, .error-message');
        if (errors.length > 0) {
          return Array.from(errors).map(err => err.textContent.trim()).join('; ');
        }
        return null;
      });
      
      if (errorMessage) {
        console.log('ERROR FOUND:', errorMessage);
        await page.screenshot({ path: 'error-group-post.png', fullPage: true });
        await browser.close();
        return res.status(400).json({ 
          error: `LinkedIn rejected the post: ${errorMessage}. Screenshot saved to error-group-post.png.` 
        });
      }
      
      // Take screenshot and wait longer
      await page.screenshot({ path: 'debug-post-pending.png', fullPage: true });
      console.log('Waiting 10 more seconds to see if post completes...');
      await delay(10000);
    }
    
    // Take final screenshot
    await page.screenshot({ path: 'success-group-post.png', fullPage: true });
    console.log('Success screenshot saved to success-group-post.png');
    
    // Navigate back to group to verify post appeared
    console.log('Refreshing group page to verify post...');
    await page.reload({ waitUntil: 'domcontentloaded' });
    await delay(5000);
    
    await page.screenshot({ path: 'group-after-post.png', fullPage: true });
    console.log('Group page screenshot saved: group-after-post.png');
    
    console.log('==========================================');
    console.log('Post completed! Check these screenshots:');
    console.log('1. success-group-post.png - Right after posting');
    console.log('2. group-after-post.png - Group page after refresh');
    console.log('If your post does not appear in group-after-post.png, LinkedIn may be filtering it as spam.');
    console.log('==========================================');

    // Keep browser open for 30 seconds for manual verification
    console.log('Keeping browser open for 30 seconds for manual verification...');
    console.log('Check the browser to see if the post actually appeared!');
    await delay(30000);

    await browser.close();

    res.json({ 
      success: true, 
      message: 'Posted to LinkedIn group! Check screenshots: success-group-post.png and group-after-post.png to verify the post appeared.',
      postUrl: groupUrl
    });
  }
  } catch (error) {
    console.error('Error posting to LinkedIn group:', error);
    
    if (browser) {
      try {
        await browser.close();
      } catch (closeError) {
        console.log('Error closing browser:', closeError.message);
      }
    }

    res.status(500).json({ 
      error: 'Failed to post to LinkedIn group',
      details: error.message 
    });
  }
});

// Start server
app.listen(PORT, () => {
  console.log(`Server is running on http://localhost:${PORT}`);
  console.log('\nMake sure to:');
  console.log('1. Copy .env.example to .env');
  console.log('2. Add your Azure OpenAI credentials');
  console.log('3. Add your LinkedIn email and password');
  console.log('\nNote: Browser will open automatically when posting (headless: false)');
});
