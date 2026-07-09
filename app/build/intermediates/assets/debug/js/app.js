// js/app.js
import { initDB, getShopProfile, autoDeleteOldBills, getSetting } from './db.js';
import { initBilling } from './billing.js';
import { initProducts } from './products.js';
import { initHistory } from './history.js';
import { initReports } from './reports.js';
import { initSettings } from './settings.js';
import { showToast } from './ui.js';

document.addEventListener('DOMContentLoaded', async () => {
    try {
        // 1. Initialize Database
        await initDB();
        
        // 2. Auto delete old bills (older than 30 days) on startup
        const autoDeleteDays = await getSetting('auto_delete_days', 30);
        await autoDeleteOldBills(autoDeleteDays);

        // 3. Apply Theme
        const theme = await getSetting('theme', 'dark');
        document.documentElement.setAttribute('data-theme', theme);

        // 4. Initialize Submodules
        initBilling();
        initProducts();
        initHistory();
        initReports();
        initSettings();

        // 5. Setup Profile / Navigation
        const profile = await getShopProfile();
        if (!profile) {
            // First time setup - force user to setup profile
            showScreen('setup-screen');
        } else {
            showScreen('billing-screen');
        }

        // 6. Navigation Event Listeners
        document.querySelectorAll('[data-target]').forEach(button => {
            button.addEventListener('click', (e) => {
                // Prevent navigation if profile setup is not complete
                getShopProfile().then(prof => {
                    if (!prof) {
                        showToast('Please complete the shop profile setup first!', 'warning');
                        showScreen('setup-screen');
                        return;
                    }
                    const target = button.getAttribute('data-target');
                    showScreen(target);
                });
            });
        });

        // 7. Initialize mobile keyboard scroll helper
        initKeyboardResponsiveHelper();

    } catch (error) {
        console.error('Initialization failed:', error);
        showToast('Could not initialize database. Please check permissions.', 'error');
    }
});

// Navigation Controller
export function showScreen(screenId) {
    // Hide all screens
    document.querySelectorAll('.app-screen').forEach(screen => {
        screen.classList.remove('active');
    });

    // Show target screen
    const targetScreen = document.getElementById(screenId);
    if (targetScreen) {
        targetScreen.classList.add('active');
        console.log(`Navigated to screen: ${screenId}`);
    } else {
        console.error(`Screen ID not found: ${screenId}`);
        return;
    }

    // Update active nav button
    document.querySelectorAll('[data-target]').forEach(btn => {
        if (btn.getAttribute('data-target') === screenId) {
            btn.classList.add('active');
        } else {
            btn.classList.remove('active');
        }
    });

    // Trigger Screen Loaded Callback
    const event = new CustomEvent('screenLoaded', { detail: { screenId } });
    document.dispatchEvent(event);
}

// Automatically scroll active input fields into center viewport when keyboard is active
function initKeyboardResponsiveHelper() {
    const handleFocus = (e) => {
        // Wait 300ms for soft keyboard slide-up animation
        setTimeout(() => {
            if (document.activeElement === e.target) {
                e.target.scrollIntoView({ behavior: 'smooth', block: 'center' });
            }
        }, 300);
    };

    // Delegate focusin globally to support static and dynamically created inputs
    document.addEventListener('focusin', (e) => {
        const tag = e.target.tagName;
        if (tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT') {
            handleFocus(e);
        }
    });
}
