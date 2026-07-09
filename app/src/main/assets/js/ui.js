// js/ui.js

// Generates a floating notification card
export function showToast(message, type = 'success') {
    const container = document.getElementById('toast-container');
    if (!container) {
        // Fallback to browser alert if container is missing
        alert(message);
        return;
    }

    const toast = document.createElement('div');
    toast.className = `toast toast-${type}`;

    let icon = 'ℹ️';
    if (type === 'success') icon = '✅';
    else if (type === 'error') icon = '❌';
    else if (type === 'warning') icon = '⚠️';

    toast.innerHTML = `
        <span class="toast-icon">${icon}</span>
        <span class="toast-message">${message}</span>
        <span class="toast-close">✕</span>
    `;

    // Bind close trigger click
    toast.querySelector('.toast-close').addEventListener('click', () => {
        toast.classList.add('toast-fade-out');
        setTimeout(() => toast.remove(), 250);
    });

    container.appendChild(toast);

    // Auto-remove after 3.5 seconds
    setTimeout(() => {
        if (toast.parentNode) {
            toast.classList.add('toast-fade-out');
            setTimeout(() => toast.remove(), 250);
        }
    }, 3500);
}

// Promise-based confirm modal replacement for confirm()
export function showConfirm(title, message, confirmText = 'Confirm', cancelText = 'Cancel') {
    return new Promise((resolve) => {
        const modal = document.getElementById('confirm-modal');
        const titleEl = document.getElementById('confirm-modal-title');
        const msgEl = document.getElementById('confirm-modal-message');
        const btnYes = document.getElementById('btn-confirm-yes');
        const btnNo = document.getElementById('btn-confirm-no');

        if (!modal) {
            // Fallback to browser confirm
            resolve(confirm(message));
            return;
        }

        titleEl.innerText = title;
        msgEl.innerText = message;
        btnYes.innerText = confirmText;
        btnNo.innerText = cancelText;

        // Visual alert styling for deletions
        const isDeleteAction = confirmText.toLowerCase().includes('delete') || 
                               confirmText.toLowerCase().includes('clear') || 
                               confirmText.toLowerCase().includes('overwrite');

        if (isDeleteAction) {
            btnYes.style.background = 'var(--danger)';
        } else {
            btnYes.style.background = 'var(--accent)';
        }

        modal.style.display = 'flex';

        const closeAndResolve = (value) => {
            modal.style.display = 'none';
            btnYes.onclick = null;
            btnNo.onclick = null;
            resolve(value);
        };

        btnYes.onclick = () => closeAndResolve(true);
        btnNo.onclick = () => closeAndResolve(false);
        
        // Escape click outside modal content
        modal.onclick = (e) => {
            if (e.target === modal) {
                closeAndResolve(false);
            }
        };
    });
}

// Promise-based quantity input modal replacement for prompt()
export function showQtyPrompt(label, defaultValue = 0) {
    return new Promise((resolve) => {
        const modal = document.getElementById('qty-modal');
        const labelEl = document.getElementById('qty-modal-label');
        const inputEl = document.getElementById('qty-modal-input');
        const btnSave = document.getElementById('btn-qty-save');
        const btnCancel = document.getElementById('btn-qty-cancel');

        if (!modal) {
            const val = prompt(label, defaultValue);
            resolve(val !== null ? parseInt(val, 10) : null);
            return;
        }

        labelEl.innerText = label;
        inputEl.value = defaultValue;
        modal.style.display = 'flex';
        inputEl.focus();
        inputEl.select();

        const closeAndResolve = (value) => {
            modal.style.display = 'none';
            btnSave.onclick = null;
            btnCancel.onclick = null;
            resolve(value);
        };

        btnSave.onclick = () => {
            const val = parseInt(inputEl.value, 10);
            closeAndResolve(isNaN(val) ? 0 : val);
        };

        btnCancel.onclick = () => closeAndResolve(null);

        modal.onclick = (e) => {
            if (e.target === modal) {
                closeAndResolve(null);
            }
        };
        
        // Add enter key submission listener on quantity input field
        inputEl.onkeydown = (e) => {
            if (e.key === 'Enter') {
                const val = parseInt(inputEl.value, 10);
                closeAndResolve(isNaN(val) ? 0 : val);
            }
        };
    });
}

// Promise-based text input modal replacement for prompt()
export function showTextPrompt(title, label, defaultValue = '') {
    return new Promise((resolve) => {
        const modal = document.getElementById('prompt-modal');
        const titleEl = document.getElementById('prompt-modal-title');
        const labelEl = document.getElementById('prompt-modal-label');
        const inputEl = document.getElementById('prompt-modal-input');
        const btnSave = document.getElementById('btn-prompt-save');
        const btnCancel = document.getElementById('btn-prompt-cancel');

        if (!modal) {
            resolve(prompt(label, defaultValue));
            return;
        }

        titleEl.innerText = title;
        labelEl.innerText = label;
        inputEl.value = defaultValue;
        modal.style.display = 'flex';
        inputEl.focus();
        inputEl.select();

        const closeAndResolve = (value) => {
            modal.style.display = 'none';
            btnSave.onclick = null;
            btnCancel.onclick = null;
            resolve(value);
        };

        btnSave.onclick = () => {
            closeAndResolve(inputEl.value);
        };

        btnCancel.onclick = () => closeAndResolve(null);

        modal.onclick = (e) => {
            if (e.target === modal) {
                closeAndResolve(null);
            }
        };

        inputEl.onkeydown = (e) => {
            if (e.key === 'Enter') {
                closeAndResolve(inputEl.value);
            }
        };
    });
}
