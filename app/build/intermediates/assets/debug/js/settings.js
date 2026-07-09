// js/settings.js
import { getShopProfile, saveShopProfile, getSetting, saveSetting, exportBackupData, importBackupData, deleteAllBills, getAllProducts, getAllBills, seedSampleProducts } from './db.js';
import { showScreen } from './app.js';
import { pairBluetoothDevice, disconnectDevice, getPairedDeviceName } from './bluetooth.js';
import { showToast, showConfirm } from './ui.js';

export function initSettings() {
    // Listen for screen loaded event
    document.addEventListener('screenLoaded', (e) => {
        if (e.detail.screenId === 'settings-screen') {
            loadSettingsForm();
        } else if (e.detail.screenId === 'setup-screen') {
            loadSetupForm();
        }
    });

    // Profile Setup Submit
    const setupForm = document.getElementById('setup-form');
    if (setupForm) {
        setupForm.addEventListener('submit', (e) => handleProfileSubmit(e, 'setup-screen'));
    }

    // Settings Profile Submit
    const settingsProfileForm = document.getElementById('settings-profile-form');
    if (settingsProfileForm) {
        settingsProfileForm.addEventListener('submit', (e) => handleProfileSubmit(e, 'settings-screen'));
    }

    // Logo upload handlers
    const setupLogo = document.getElementById('setup-logo-file');
    if (setupLogo) setupLogo.addEventListener('change', (e) => handleLogoUpload(e, 'setup-logo-base64', 'setup-logo-preview'));

    const settingsLogo = document.getElementById('settings-profile-logo-file');
    if (settingsLogo) settingsLogo.addEventListener('change', (e) => handleLogoUpload(e, 'settings-profile-logo-base64', 'settings-profile-logo-preview'));

    // Theme selector change
    const themeSelect = document.getElementById('settings-theme');
    if (themeSelect) {
        themeSelect.addEventListener('change', async (e) => {
            const theme = e.target.value;
            await saveSetting('theme', theme);
            document.documentElement.setAttribute('data-theme', theme);
        });
    }

    // Printer width selector change
    const printerSelect = document.getElementById('settings-printer-width');
    if (printerSelect) {
        printerSelect.addEventListener('change', async (e) => {
            await saveSetting('printer_width', e.target.value);
        });
    }

    // Printer connection mode selector change
    const modeSelect = document.getElementById('settings-printer-mode');
    if (modeSelect) {
        modeSelect.addEventListener('change', async (e) => {
            const mode = e.target.value;
            await saveSetting('printer_mode', mode);
            toggleBLEPairingSection(mode);
        });
    }

    // Pair printer button
    const btnPair = document.getElementById('btn-pair-printer');
    if (btnPair) {
        btnPair.addEventListener('click', async () => {
            try {
                btnPair.innerText = 'Pairing...';
                const name = await pairBluetoothDevice();
                updateBLEStatus(name);
                showToast(`Successfully paired with BLE printer: ${name}`, 'success');
            } catch (err) {
                showToast('Pairing failed: ' + err.message, 'error');
            } finally {
                btnPair.innerText = 'Pair Printer';
            }
        });
    }

    // Disconnect printer button
    const btnDisconnect = document.getElementById('btn-disconnect-printer');
    if (btnDisconnect) {
        btnDisconnect.addEventListener('click', async () => {
            try {
                await disconnectDevice();
                updateBLEStatus(null);
                showToast('Disconnected from printer.', 'info');
            } catch (err) {
                showToast('Disconnect failed: ' + err.message, 'error');
            }
        });
    }

    // Backup download button
    const btnBackup = document.getElementById('btn-download-backup');
    if (btnBackup) {
        btnBackup.addEventListener('click', triggerBackupDownload);
    }

    // Restore upload button
    const fileRestore = document.getElementById('restore-file-input');
    if (fileRestore) {
        fileRestore.addEventListener('change', triggerBackupRestore);
    }

    // PDF Backup Ledger export button
    const btnPDFLedger = document.getElementById('btn-export-pdf-ledger');
    if (btnPDFLedger) {
        btnPDFLedger.addEventListener('click', triggerPDFLedgerExport);
    }

    // Delete all data button
    const btnDeleteAll = document.getElementById('btn-delete-database');
    if (btnDeleteAll) {
        btnDeleteAll.addEventListener('click', triggerDeleteAllBills);
    }

    // Seed database button
    const btnSeed = document.getElementById('btn-seed-database');
    if (btnSeed) {
        btnSeed.addEventListener('click', async () => {
            const confirmSeed = await showConfirm('Seed Database', 'Do you want to add 45 sample products for testing? (Duplicates will be created if run multiple times)', 'Seed Data', 'Cancel');
            if (!confirmSeed) return;
            try {
                btnSeed.innerText = 'Seeding Data...';
                btnSeed.disabled = true;
                await seedSampleProducts();
                showToast('45 sample products successfully added!', 'success');
            } catch (err) {
                showToast('Seeding failed: ' + err.message, 'error');
            } finally {
                btnSeed.innerText = '🧪 Seed 45 Sample Products';
                btnSeed.disabled = false;
            }
        });
    }
}

// Compress and convert shop logo to base64
function handleLogoUpload(e, base64InputId, previewImgId) {
    const file = e.target.files[0];
    if (!file) return;

    const reader = new FileReader();
    reader.onload = function(event) {
        const img = new Image();
        img.onload = function() {
            const canvas = document.createElement('canvas');
            const max_size = 120; // Size down logos for receipts
            let width = img.width;
            let height = img.height;

            if (width > height) {
                if (width > max_size) {
                    height *= max_size / width;
                    width = max_size;
                }
            } else {
                if (height > max_size) {
                    width *= max_size / height;
                    height = max_size;
                }
            }

            canvas.width = width;
            canvas.height = height;
            const ctx = canvas.getContext('2d');
            ctx.drawImage(img, 0, 0, width, height);

            const base64Str = canvas.toDataURL('image/jpeg', 0.8);
            document.getElementById(base64InputId).value = base64Str;
            
            const preview = document.getElementById(previewImgId);
            if (preview) {
                preview.src = base64Str;
                preview.style.display = 'block';
            }
        };
        img.src = event.target.result;
    };
    reader.readAsDataURL(file);
}

// Save profile form submission
async function handleProfileSubmit(e, fromScreen) {
    e.preventDefault();

    const prefix = fromScreen === 'setup-screen' ? 'setup' : 'settings-profile';
    const shopName = document.getElementById(`${prefix}-shop-name`).value.trim();
    const ownerName = document.getElementById(`${prefix}-owner-name`).value.trim();
    const mobile = document.getElementById(`${prefix}-mobile`).value.trim();
    const upiId = document.getElementById(`${prefix}-upi-id`).value.trim();
    const address = document.getElementById(`${prefix}-address`).value.trim();
    const gstNumber = document.getElementById(`${prefix}-gst`).value.trim();
    const logoBase64 = document.getElementById(`${prefix}-logo-base64`).value || '';

    if (!shopName || !ownerName || !mobile || !upiId || !address) {
        showToast('Please fill out all required profile details.', 'warning');
        return;
    }

    const profileData = {
        shop_name: shopName,
        owner_name: ownerName,
        mobile: mobile,
        upi_id: upiId,
        address: address,
        gst_number: gstNumber,
        logo: logoBase64
    };

    try {
        await saveShopProfile(profileData);
        showToast('Shop profile saved successfully!', 'success');
        
        if (fromScreen === 'setup-screen') {
            showScreen('billing-screen');
        } else {
            loadSettingsForm();
        }
    } catch (err) {
        console.error('Error saving profile:', err);
        showToast('Error saving profile: ' + err.message, 'error');
    }
}

// Load profile values into setup screen
async function loadSetupForm() {
    const profile = await getShopProfile();
    if (profile) {
        document.getElementById('setup-shop-name').value = profile.shop_name;
        document.getElementById('setup-owner-name').value = profile.owner_name;
        document.getElementById('setup-mobile').value = profile.mobile;
        document.getElementById('setup-upi-id').value = profile.upi_id;
        document.getElementById('setup-address').value = profile.address;
        document.getElementById('setup-gst').value = profile.gst_number || '';
        document.getElementById('setup-logo-base64').value = profile.logo || '';
        
        const preview = document.getElementById('setup-logo-preview');
        if (preview && profile.logo) {
            preview.src = profile.logo;
            preview.style.display = 'block';
        }
    }
}

// Load profile and settings config values into settings tab
async function loadSettingsForm() {
    // 1. Load Profile details
    const profile = await getShopProfile();
    if (profile) {
        document.getElementById('settings-profile-shop-name').value = profile.shop_name;
        document.getElementById('settings-profile-owner-name').value = profile.owner_name;
        document.getElementById('settings-profile-mobile').value = profile.mobile;
        document.getElementById('settings-profile-upi-id').value = profile.upi_id;
        document.getElementById('settings-profile-address').value = profile.address;
        document.getElementById('settings-profile-gst').value = profile.gst_number || '';
        document.getElementById('settings-profile-logo-base64').value = profile.logo || '';
        
        const preview = document.getElementById('settings-profile-logo-preview');
        if (preview && profile.logo) {
            preview.src = profile.logo;
            preview.style.display = 'block';
        }
    }

    // 2. Load Theme configuration
    const theme = await getSetting('theme', 'dark');
    document.getElementById('settings-theme').value = theme;

    // 3. Load Printer configuration
    const width = await getSetting('printer_width', '58mm');
    document.getElementById('settings-printer-width').value = width;

    // 4. Load Printer Mode configuration
    const mode = await getSetting('printer_mode', 'system');
    document.getElementById('settings-printer-mode').value = mode;
    toggleBLEPairingSection(mode);

    // 5. Load BLE paired device name
    const pairedName = await getSetting('paired_device_name');
    updateBLEStatus(pairedName);
}

// Manual export JSON file
async function triggerBackupDownload() {
    try {
        const backupData = await exportBackupData();
        const jsonStr = JSON.stringify(backupData, null, 2);
        const blob = new Blob([jsonStr], { type: 'application/json' });
        
        const dateStr = new Date().toISOString().split('T')[0];
        const filename = `plastic_shop_billing_backup_${dateStr}.json`;
        
        const link = document.createElement('a');
        link.href = URL.createObjectURL(blob);
        link.download = filename;
        document.body.appendChild(link);
        link.click();
        document.body.removeChild(link);
        
        console.log('Backup generated and downloaded successfully.');
    } catch (err) {
        showToast('Failed to generate backup: ' + err.message, 'error');
    }
}

// Parse and restore JSON backup file
async function triggerBackupRestore(e) {
    const file = e.target.files[0];
    if (!file) return;

    const confirmRestore = await showConfirm('Restore Backup', 'Restoring backup will OVERWRITE all current database entries (products, bills, profile). Are you sure?');
    if (!confirmRestore) {
        e.target.value = ''; // Reset file input
        return;
    }

    const reader = new FileReader();
    reader.onload = async function(event) {
        try {
            const backupObj = JSON.parse(event.target.result);
            await importBackupData(backupObj);
            showToast('Database restored successfully! Reloading...', 'success');
            setTimeout(() => window.location.reload(), 1500);
        } catch (err) {
            console.error('Database restore error:', err);
            showToast('Database restore failed: Make sure the file is a valid .json backup file.', 'error');
        }
    };
    reader.readAsText(file);
}

// Database clear down
async function triggerDeleteAllBills() {
    const confirmDelete = await showConfirm('Delete All Bills', 'WARNING: This will permanently delete ALL bills from history. This action cannot be undone. Do you want to proceed?', 'Delete All', 'Cancel');
    if (confirmDelete) {
        try {
            await deleteAllBills();
            showToast('All bills deleted successfully.', 'success');
            loadSettingsForm();
        } catch (err) {
            showToast('Failed to clear bills: ' + err.message, 'error');
        }
    }
}

// Helper: Toggle BLE Section UI
function toggleBLEPairingSection(mode) {
    const bleSection = document.getElementById('ble-pairing-section');
    if (bleSection) {
        bleSection.style.display = (mode === 'ble') ? 'block' : 'none';
    }
}

// Helper: Update BLE Status Display
function updateBLEStatus(deviceName) {
    const statusText = document.getElementById('paired-device-status');
    const btnDisconnect = document.getElementById('btn-disconnect-printer');
    
    if (statusText && btnDisconnect) {
        if (deviceName) {
            statusText.innerHTML = `Connected to: <strong style="color: var(--accent-alt);">${deviceName}</strong>`;
            btnDisconnect.style.display = 'inline-block';
        } else {
            statusText.innerText = 'No printer paired.';
            btnDisconnect.style.display = 'none';
        }
    }
}

// Generate PDF format Database Backup Ledger
async function triggerPDFLedgerExport() {
    try {
        const profile = await getShopProfile();
        if (!profile) {
            showToast('Cannot generate ledger: Shop Profile not configured.', 'warning');
            return;
        }

        const products = await getAllProducts();
        const bills = await getAllBills();

        // 1. Populate Products Table
        let productsHTML = '';
        if (products.length === 0) {
            productsHTML = '<tr><td colspan="6" style="text-align: center; padding: 12px; color: #666;">No products in database.</td></tr>';
        } else {
            products.forEach(p => {
                productsHTML += `
                    <tr style="border-bottom: 1px solid #ddd;">
                        <td style="padding: 8px; vertical-align: middle;">${escapeHTML(p.name)}</td>
                        <td style="padding: 8px; vertical-align: middle;">${p.category}</td>
                        <td style="padding: 8px; vertical-align: middle; text-align: right;">₹${p.retail_price.toFixed(2)}</td>
                        <td style="padding: 8px; vertical-align: middle; text-align: right;">₹${p.wholesale_price.toFixed(2)}</td>
                        <td style="padding: 8px; vertical-align: middle;">${p.unit}</td>
                        <td style="padding: 8px; vertical-align: middle; text-align: right;">${p.stock !== null ? p.stock : 'N/A'}</td>
                    </tr>
                `;
            });
        }

        // 2. Populate Bills Table
        let billsHTML = '';
        if (bills.length === 0) {
            billsHTML = '<tr><td colspan="4" style="text-align: center; padding: 12px; color: #666;">No bills in database.</td></tr>';
        } else {
            bills.forEach(b => {
                billsHTML += `
                    <tr style="border-bottom: 1px solid #ddd;">
                        <td style="padding: 8px; vertical-align: middle;"><strong>#${b.bill_no}</strong></td>
                        <td style="padding: 8px; vertical-align: middle;">${new Date(b.date).toLocaleString()}</td>
                        <td style="padding: 8px; vertical-align: middle;">${b.customer_mobile || 'Guest'}</td>
                        <td style="padding: 8px; vertical-align: middle; text-align: right; font-weight: bold;">₹${b.total.toFixed(2)}</td>
                    </tr>
                `;
            });
        }

        // 3. Populate Print Template
        document.getElementById('print-ledger-shop-name').innerText = profile.shop_name.toUpperCase();
        document.getElementById('print-ledger-date').innerText = new Date().toLocaleString();
        document.getElementById('print-ledger-products-body').innerHTML = productsHTML;
        document.getElementById('print-ledger-bills-body').innerHTML = billsHTML;

        // 4. Trigger A4 PDF export/print
        const container = document.getElementById('ledger-print-area');
        if (container) {
            container.classList.add('print-active');
            
            const dateStr = new Date().toISOString().split('T')[0];
            const filename = `FlexiBill_Ledger_${dateStr}.pdf`;
            
            if (window.AndroidPrint && window.AndroidPrint.savePdfDirectly) {
                window.AndroidPrint.savePdfDirectly(filename);
                setTimeout(() => {
                    container.classList.remove('print-active');
                }, 1500); // Allow sufficient time for the WebView layout rendering to spool
            } else if (window.AndroidPrint) {
                window.AndroidPrint.triggerPrint();
                setTimeout(() => {
                    container.classList.remove('print-active');
                }, 1000);
            } else {
                window.print();
                container.classList.remove('print-active');
            }
        }

    } catch (err) {
        console.error('Failed to export PDF ledger:', err);
        showToast('Failed to generate PDF database ledger: ' + err.message, 'error');
    }
}

function escapeHTML(str) {
    if (!str) return '';
    return str.replace(/[&<>'"]/g, 
        tag => ({
            '&': '&amp;',
            '<': '&lt;',
            '>': '&gt;',
            "'": '&#39;',
            '"': '&quot;'
        }[tag] || tag)
    );
}
