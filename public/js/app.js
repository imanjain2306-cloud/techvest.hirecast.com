// DOM Elements
const originalContentEl = document.getElementById('originalContent');
const modificationsEl = document.getElementById('modifications');
const modifiedContentEl = document.getElementById('modifiedContent');
const hashtagsEl = document.getElementById('hashtags');
const modifyBtn = document.getElementById('modifyBtn');
const postBtn = document.getElementById('postBtn');
const postGroupBtn = document.getElementById('postGroupBtn');
const statusMessageEl = document.getElementById('statusMessage');
const modifiedSectionEl = document.getElementById('modifiedSection');
const hashtagsSectionEl = document.getElementById('hashtagsSection');
const postSectionEl = document.getElementById('postSection');

// Show status message
function showStatus(message, type) {
    statusMessageEl.textContent = message;
    statusMessageEl.className = `status-message ${type}`;
    statusMessageEl.style.display = 'block';
    
    // Auto-hide after 5 seconds for success messages
    if (type === 'success') {
        setTimeout(() => {
            statusMessageEl.style.display = 'none';
        }, 5000);
    }
}

// Hide status message
function hideStatus() {
    statusMessageEl.style.display = 'none';
}

// Toggle button loading state
function toggleButtonLoading(button, isLoading) {
    const btnText = button.querySelector('.btn-text');
    const loader = button.querySelector('.loader');
    
    button.disabled = isLoading;
    btnText.style.display = isLoading ? 'none' : 'inline';
    loader.style.display = isLoading ? 'inline-block' : 'none';
}

// Make modified content editable
modifiedContentEl.addEventListener('focus', function() {
    this.readOnly = false;
    this.style.backgroundColor = 'white';
});

modifiedContentEl.addEventListener('blur', function() {
    this.readOnly = true;
    this.style.backgroundColor = '#f5f5f5';
});

// Modify Content
modifyBtn.addEventListener('click', async () => {
    const content = originalContentEl.value.trim();
    const modifications = modificationsEl.value.trim();

    if (!content) {
        showStatus('Please enter the post content first.', 'error');
        return;
    }

    hideStatus();
    toggleButtonLoading(modifyBtn, true);

    try {
        let finalContent = content;

        // Only modify content if there are modification instructions
        if (modifications) {
            const modifyResponse = await fetch('/api/modify-content', {
                method: 'POST',
                headers: {
                    'Content-Type': 'application/json',
                },
                body: JSON.stringify({ content, modifications }),
            });

            if (!modifyResponse.ok) {
                const error = await modifyResponse.json();
                throw new Error(error.error || 'Failed to modify content');
            }

            const modifyData = await modifyResponse.json();
            finalContent = modifyData.modifiedContent;
        }

        modifiedContentEl.value = finalContent;

        // Show modified section
        modifiedSectionEl.style.display = 'block';

        // Generate hashtags
        const hashtagResponse = await fetch('/api/generate-hashtags', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ content: finalContent }),
        });

        if (!hashtagResponse.ok) {
            const error = await hashtagResponse.json();
            throw new Error(error.error || 'Failed to generate hashtags');
        }

        const hashtagData = await hashtagResponse.json();
        hashtagsEl.value = hashtagData.hashtags;

        // Show hashtags and post sections
        hashtagsSectionEl.style.display = 'block';
        postSectionEl.style.display = 'block';

        const successMessage = modifications 
            ? 'Content formatted successfully! Review and click "Post to LinkedIn" when ready.'
            : 'Hashtags generated successfully! Review and click "Post to LinkedIn" when ready.';
        showStatus(successMessage, 'success');

    } catch (error) {
        console.error('Error:', error);
        showStatus(error.message || 'An error occurred while processing content.', 'error');
    } finally {
        toggleButtonLoading(modifyBtn, false);
    }
});

// Post to LinkedIn
postBtn.addEventListener('click', async () => {
    const content = modifiedContentEl.value.trim();
    const hashtags = hashtagsEl.value.trim();

    if (!content) {
        showStatus('No content to post. Please modify content first.', 'error');
        return;
    }

    // Confirm before posting
    if (!confirm('Are you sure you want to post this content to LinkedIn?')) {
        return;
    }

    hideStatus();
    toggleButtonLoading(postBtn, true);

    try {
        const response = await fetch('/api/post-to-linkedin', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ content, hashtags }),
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to post to LinkedIn');
        }

        const data = await response.json();
        
        // Show success message with post link if available
        let successMessage = 'Successfully posted to LinkedIn!';
        if (data.postUrl) {
            successMessage += ` <a href="${data.postUrl}" target="_blank" rel="noopener noreferrer" style="color: #0077B5; font-weight: bold; text-decoration: underline;">View Post</a>`;
        }
        
        statusMessageEl.innerHTML = successMessage;
        statusMessageEl.className = 'status-message success';
        statusMessageEl.style.display = 'block';

        // Don't auto-clear - let the user manually refresh the page when ready

    } catch (error) {
        console.error('Error:', error);
        showStatus(error.message || 'An error occurred while posting to LinkedIn.', 'error');
    } finally {
        toggleButtonLoading(postBtn, false);
    }
});

// Post to LinkedIn Group
postGroupBtn.addEventListener('click', async () => {
    const content = modifiedContentEl.value.trim();
    const hashtags = hashtagsEl.value.trim();

    if (!content) {
        showStatus('No content to post. Please modify content first.', 'error');
        return;
    }

    // Confirm before posting
    if (!confirm('Are you sure you want to post this content to the LinkedIn group?')) {
        return;
    }

    hideStatus();
    toggleButtonLoading(postGroupBtn, true);

    try {
        const response = await fetch('/api/post-to-linkedin-group', {
            method: 'POST',
            headers: {
                'Content-Type': 'application/json',
            },
            body: JSON.stringify({ content, hashtags }),
        });

        if (!response.ok) {
            const error = await response.json();
            throw new Error(error.error || 'Failed to post to LinkedIn group');
        }

        const data = await response.json();
        
        // Show success message
        let successMessage = 'Successfully posted to LinkedIn group!';
        if (data.postUrl) {
            successMessage += ` <a href="${data.postUrl}" target="_blank" rel="noopener noreferrer" style="color: #0077B5; font-weight: bold; text-decoration: underline;">View Post</a>`;
        }
        
        statusMessageEl.innerHTML = successMessage;
        statusMessageEl.className = 'status-message success';
        statusMessageEl.style.display = 'block';

        // Don't auto-clear - let the user manually refresh the page when ready

    } catch (error) {
        console.error('Error:', error);
        showStatus(error.message || 'An error occurred while posting to LinkedIn group.', 'error');
    } finally {
        toggleButtonLoading(postGroupBtn, false);
    }
});
