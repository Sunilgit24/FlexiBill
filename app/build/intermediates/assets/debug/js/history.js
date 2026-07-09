// js/history.js
import { getAllBills, deleteBill, getShopProfile, getSetting } from './db.js';
import { printDirectBLE, printViaRawBT } from './bluetooth.js';
import { showToast, showConfirm } from './ui.js';

let allBills = [];
let filteredBills = [];
let activeFilter = 'all'; // 'all', 'today', 'yesterday', 'week', 'month'

export function initHistory() {
    // Listen for screen loaded event
    document.addEventListener('screenLoaded', (e) => {
        if (e.detail.screenId === 'history-screen') {
            loadBillHistory();
        }
    });

    // Search bar event
    const searchInput = document.getElementById('history-search');
    if (searchInput) {
        searchInput.addEventListener('input', filterHistoryList);
    }

    // Filter tab actions
    document.querySelectorAll('.filter-tab').forEach(tab => {
        tab.addEventListener('click', (e) => {
            document.querySelectorAll('.filter-tab').forEach(t => t.classList.remove('active'));
            tab.classList.add('active');
            activeFilter = tab.getAttribute('data-filter');
            applyHistoryFilters();
        });
    });

    // Close invoice detail modal
    const closeBtn = document.getElementById('close-history-modal');
    if (closeBtn) {
        closeBtn.addEventListener('click', () => {
            document.getElementById('history-detail-modal').style.display = 'none';
        });
    }
}

// Load bills from IndexedDB
async function loadBillHistory() {
    const listContainer = document.getElementById('history-list-body');
    if (!listContainer) return;

    listContainer.innerHTML = '<tr><td colspan="6" style="text-align: center;">Loading history...</td></tr>';

    try {
        allBills = await getAllBills();
        applyHistoryFilters();
    } catch (err) {
        console.error('Failed to load bill history:', err);
        listContainer.innerHTML = '<tr><td colspan="6" style="text-align: center; color: var(--danger);">Failed to load history.</td></tr>';
    }
}

// Apply date ranges and search inputs
function applyHistoryFilters() {
    const now = new Date();
    const todayStr = now.toDateString();
    
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    const yesterdayStr = yesterday.toDateString();

    const sevenDaysAgo = new Date();
    sevenDaysAgo.setDate(sevenDaysAgo.getDate() - 7);

    const thirtyDaysAgo = new Date();
    thirtyDaysAgo.setDate(thirtyDaysAgo.getDate() - 30);

    filteredBills = allBills.filter(bill => {
        const billDate = new Date(bill.date);
        
        switch (activeFilter) {
            case 'today':
                return billDate.toDateString() === todayStr;
            case 'yesterday':
                return billDate.toDateString() === yesterdayStr;
            case 'week':
                return billDate >= sevenDaysAgo;
            case 'month':
                return billDate >= thirtyDaysAgo;
            case 'all':
            default:
                return true;
        }
    });

    // Re-apply any search term active in input
    const searchTerm = document.getElementById('history-search').value.toLowerCase().trim();
    if (searchTerm) {
        filteredBills = filteredBills.filter(bill => {
            const billNoMatch = bill.bill_no.toLowerCase().includes(searchTerm);
            const mobileMatch = bill.customer_mobile && bill.customer_mobile.includes(searchTerm);
            const dateMatch = new Date(bill.date).toLocaleDateString().includes(searchTerm);
            return billNoMatch || mobileMatch || dateMatch;
        });
    }

    renderHistoryTable();
}

function filterHistoryList() {
    applyHistoryFilters();
}

// Render bill logs table
function renderHistoryTable() {
    const listContainer = document.getElementById('history-list-body');
    if (!listContainer) return;

    listContainer.innerHTML = '';

    if (filteredBills.length === 0) {
        listContainer.innerHTML = '<tr><td colspan="6" style="text-align: center; color: var(--text-secondary);">No bills matched the filter criteria.</td></tr>';
        return;
    }

    filteredBills.forEach(bill => {
        const tr = document.createElement('tr');
        const formattedDate = new Date(bill.date).toLocaleString();

        tr.innerHTML = `
            <td><strong>#${bill.bill_no}</strong></td>
            <td>${formattedDate}</td>
            <td>${bill.customer_mobile || '<span style="color: var(--text-secondary);">Guest</span>'}</td>
            <td>${calculateTotalItems(bill)} items</td>
            <td class="text-accent" style="font-weight: bold;">₹${bill.total.toFixed(2)}</td>
            <td>
                <div class="table-actions">
                    <button class="btn btn-small btn-view" data-id="${bill.id}">View</button>
                    <button class="btn btn-small btn-delete" data-id="${bill.id}">Delete</button>
                </div>
            </td>
        `;

        // Bind events
        tr.querySelector('.btn-view').addEventListener('click', () => viewBillDetails(bill));
        tr.querySelector('.btn-delete').addEventListener('click', () => deleteBillAction(bill.id, bill.bill_no));

        listContainer.appendChild(tr);
    });
}

function calculateTotalItems(bill) {
    return bill.items.reduce((sum, item) => sum + item.quantity, 0);
}

// Open invoice detail popup
async function viewBillDetails(bill) {
    const modal = document.getElementById('history-detail-modal');
    const detailsContainer = document.getElementById('history-bill-details');
    if (!modal || !detailsContainer) return;

    // Build Receipt HTML for detail rendering
    let itemsHTML = '';
    bill.items.forEach(item => {
        itemsHTML += `
            <div class="receipt-item-row">
                <span class="receipt-item-name">${escapeHTML(item.product_name)}</span>
                <span class="receipt-item-qty">${item.quantity} x ₹${item.price}</span>
                <span class="receipt-item-total">₹${item.total.toFixed(2)}</span>
            </div>
        `;
    });

    detailsContainer.innerHTML = `
        <div class="receipt-preview-paper">
            <h3 style="text-align: center; margin: 0 0 5px 0; letter-spacing: 1px;">INVOICE RECEIPT</h3>
            <hr class="receipt-dashed">
            <div class="receipt-meta">
                <div><strong>Bill No:</strong> #${bill.bill_no}</div>
                <div><strong>Date:</strong> ${new Date(bill.date).toLocaleString()}</div>
                <div><strong>Customer Mob:</strong> ${bill.customer_mobile || 'Guest'}</div>
            </div>
            <hr class="receipt-dashed">
            <div class="receipt-items-container">
                ${itemsHTML}
            </div>
            <hr class="receipt-dashed">
            <div class="receipt-summary-row" style="font-weight: bold;">
                <span>Total Items:</span>
                <span>${calculateTotalItems(bill)}</span>
            </div>
            <div class="receipt-summary-row" style="font-size: 1.2rem; font-weight: bold; color: var(--text-accent);">
                <span>GRAND TOTAL:</span>
                <span>₹${bill.total.toFixed(2)}</span>
            </div>
            <hr class="receipt-dashed">
            <div style="text-align: center; font-size: 0.8rem; color: var(--text-secondary);">
                Saved in local Database.
            </div>
        </div>
    `;

    // Re-print button action
    const btnReprint = document.getElementById('btn-reprint-invoice');
    btnReprint.onclick = async () => {
        const profile = await getShopProfile();
        if (profile) {
            executePrint(bill, profile);
        } else {
            showToast('Cannot print: Shop Profile not configured.', 'warning');
        }
    };

    modal.style.display = 'flex';
}

// Router function to route print jobs based on settings
async function executePrint(bill, profile) {
    const mode = await getSetting('printer_mode', 'system');
    if (mode === 'ble') {
        try {
            await printDirectBLE(bill, profile);
        } catch (err) {
            console.error('Direct BLE printing failed. Falling back to system dialog:', err);
            showToast('Bluetooth printing failed. Opening standard print window...', 'warning');
            triggerThermalPrint(bill, profile);
        }
    } else if (mode === 'rawbt') {
        try {
            await printViaRawBT(bill, profile);
        } catch (err) {
            console.error('RawBT redirect failed:', err);
            triggerThermalPrint(bill, profile);
        }
    } else {
        triggerThermalPrint(bill, profile);
    }
}

// Print trigger (same as in billing.js)
async function triggerThermalPrint(bill, profile) {
    const printerWidthSetting = await getSetting('printer_width', '58mm');
    const container = document.getElementById('thermal-print-area');
    if (!container) return;

    container.className = `print-width-${printerWidthSetting}`;

    let itemsRows = '';
    let totalQty = 0;
    bill.items.forEach(item => {
        totalQty += item.quantity;
        itemsRows += `
            <tr>
                <td>${escapeHTML(item.product_name)}</td>
                <td style="text-align: center;">${item.quantity}</td>
                <td style="text-align: center;">₹${item.price.toFixed(2)}</td>
                <td style="text-align: right;">₹${item.total.toFixed(2)}</td>
            </tr>
        `;
    });

    const printQRContainer = document.getElementById('print-payment-qr');
    printQRContainer.innerHTML = '';
    if (profile.upi_id) {
        const upiUri = `upi://pay?pa=${profile.upi_id}&pn=${encodeURIComponent(profile.shop_name)}&am=${bill.total.toFixed(2)}&cu=INR`;
        new QRCode(printQRContainer, {
            text: upiUri,
            width: 100,
            height: 100,
            colorDark: "#000000",
            colorLight: "#ffffff",
            correctLevel: QRCode.CorrectLevel.M
        });
    }

    const logoHTML = profile.logo ? `<img src="${profile.logo}" class="print-logo" alt="logo">` : '';

    document.getElementById('print-shop-name').innerText = profile.shop_name.toUpperCase();
    document.getElementById('print-owner').innerText = `Owner: ${profile.owner_name}`;
    document.getElementById('print-mobile').innerText = `Mobile: ${profile.mobile}`;
    document.getElementById('print-address').innerText = profile.address;
    document.getElementById('print-gst').innerText = profile.gst_number ? `GST: ${profile.gst_number}` : '';
    document.getElementById('print-bill-no').innerText = bill.bill_no;
    document.getElementById('print-date').innerText = new Date(bill.date).toLocaleString();
    document.getElementById('print-items-body').innerHTML = itemsRows;
    document.getElementById('print-total-qty').innerText = totalQty;
    document.getElementById('print-total-amount').innerText = `₹${bill.total.toFixed(2)}`;
    document.getElementById('print-upi-id').innerText = profile.upi_id;

    container.classList.add('print-active');
    if (window.AndroidPrint) {
        window.AndroidPrint.triggerPrint();
        setTimeout(() => {
            container.classList.remove('print-active');
        }, 1000);
    } else {
        window.print();
        container.classList.remove('print-active');
    }
}

// Delete bill confirmation
async function deleteBillAction(id, billNo) {
    const confirmDelete = await showConfirm('Delete Bill', `Are you sure you want to delete Bill #${billNo}?`, 'Delete', 'Cancel');
    if (confirmDelete) {
        try {
            await deleteBill(id);
            showToast('Bill deleted successfully.', 'success');
            loadBillHistory();
        } catch (err) {
            showToast('Failed to delete bill: ' + err.message, 'error');
        }
    }
}

function escapeHTML(str) {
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
