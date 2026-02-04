# Use official Playwright image with pre-installed browsers and dependencies
FROM mcr.microsoft.com/playwright:v1.41.0-jammy

# Set working directory
WORKDIR /app

# Set environment variable for production
ENV NODE_ENV=production

# Copy package files first (for better caching)
COPY package*.json ./

# Install npm dependencies
RUN npm ci --only=production

# Copy application code
COPY . .

# Playwright browsers are already installed in the base image
# No need to run 'npx playwright install'

# Expose port (Azure will use PORT environment variable)
EXPOSE 3000

# Start the application
CMD ["npm", "start"]
