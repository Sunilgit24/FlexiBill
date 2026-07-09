// js/reports.js
import { getAllBills } from './db.js';

let reportsBills = [];
let reportScope = 'today'; // 'today' or 'monthly'

export function initReports() {
    // Listen for screen loaded event
    document.addEventListener('screenLoaded', (e) => {
        if (e.detail.screenId === 'reports-screen') {
            setupReportsMonthPicker();
            loadReportsData();
        }
    });

    // Month picker change event
    const picker = document.getElementById('report-month-picker');
    if (picker) {
        picker.addEventListener('change', () => {
            if (reportScope === 'monthly') loadReportsData();
        });
    }

    // Toggle Scope Buttons
    const btnToday = document.getElementById('btn-report-scope-today');
    const btnMonthly = document.getElementById('btn-report-scope-monthly');
    const pickerWrapper = document.getElementById('report-month-picker-wrapper');
    const screenTitle = document.getElementById('report-screen-title');

    if (btnToday && btnMonthly) {
        btnToday.addEventListener('click', () => {
            reportScope = 'today';
            btnToday.style.background = 'var(--accent)';
            btnToday.style.color = 'white';
            btnToday.classList.remove('btn-cancel');
            
            btnMonthly.style.background = 'none';
            btnMonthly.style.color = 'var(--text-secondary)';
            btnMonthly.classList.add('btn-cancel');
            
            if (pickerWrapper) pickerWrapper.style.display = 'none';
            if (screenTitle) screenTitle.innerText = "Today's Report";
            loadReportsData();
        });

        btnMonthly.addEventListener('click', () => {
            reportScope = 'monthly';
            btnMonthly.style.background = 'var(--accent)';
            btnMonthly.style.color = 'white';
            btnMonthly.classList.remove('btn-cancel');
            
            btnToday.style.background = 'none';
            btnToday.style.color = 'var(--text-secondary)';
            btnToday.classList.add('btn-cancel');
            
            if (pickerWrapper) pickerWrapper.style.display = 'block';
            if (screenTitle) screenTitle.innerText = "Monthly Report";
            loadReportsData();
        });
    }

    // Print/PDF button
    const btnPrint = document.getElementById('btn-print-report');
    if (btnPrint) {
        btnPrint.addEventListener('click', triggerReportPrint);
    }
}

// Initialise the month picker to the current month/year (e.g. "2026-07")
function setupReportsMonthPicker() {
    const picker = document.getElementById('report-month-picker');
    if (picker && !picker.value) {
        const now = new Date();
        const year = now.getFullYear();
        const month = String(now.getMonth() + 1).padStart(2, '0');
        picker.value = `${year}-${month}`;
    }
}

// Read database and compute metrics for selected scope
async function loadReportsData() {
    try {
        reportsBills = await getAllBills();
        
        // Filter bills depending on selected scope
        let filteredBills = [];
        if (reportScope === 'today') {
            const todayStr = new Date().toDateString();
            filteredBills = reportsBills.filter(bill => {
                return new Date(bill.date).toDateString() === todayStr;
            });
        } else {
            const picker = document.getElementById('report-month-picker');
            if (!picker) return;
            const [yearVal, monthVal] = picker.value.split('-');
            const targetYear = parseInt(yearVal, 10);
            const targetMonth = parseInt(monthVal, 10) - 1; // JS months are 0-11
            
            filteredBills = reportsBills.filter(bill => {
                const billDate = new Date(bill.date);
                return billDate.getFullYear() === targetYear && billDate.getMonth() === targetMonth;
            });
        }

        // Compute metrics
        const totalBills = filteredBills.length;
        let totalSales = 0;
        let totalProfit = 0;
        let totalQtySold = 0;
        const productQtyMap = {}; // name -> qty

        filteredBills.forEach(bill => {
            totalSales += bill.total;
            bill.items.forEach(item => {
                totalQtySold += item.quantity;
                productQtyMap[item.product_name] = (productQtyMap[item.product_name] || 0) + item.quantity;
                
                // Calculate profit: Sell Price - Cost Price (with fallback if old invoice)
                const cost = item.purchase_price !== undefined ? item.purchase_price : (item.price * 0.7); // default fallback to 30% margin if cost missing
                totalProfit += (item.price - cost) * item.quantity;
            });
        });

        const avgBill = totalBills > 0 ? totalSales / totalBills : 0;

        // Find best selling product
        let bestSellingProduct = 'N/A';
        let maxQty = 0;
        for (const [prodName, qty] of Object.entries(productQtyMap)) {
            if (qty > maxQty) {
                maxQty = qty;
                bestSellingProduct = prodName;
            }
        }

        // Render to UI
        document.getElementById('report-total-bills').innerText = totalBills;
        document.getElementById('report-total-sales').innerText = `₹${totalSales.toFixed(2)}`;
        document.getElementById('report-total-profit').innerText = `₹${totalProfit.toFixed(2)}`;
        document.getElementById('report-best-selling').innerText = bestSellingProduct;
        document.getElementById('report-qty-sold').innerText = totalQtySold;
        document.getElementById('report-avg-bill').innerText = `₹${avgBill.toFixed(2)}`;

        // Populate details table of product breakdown
        renderReportBreakdownTable(productQtyMap);

    } catch (err) {
        console.error('Failed to generate report details:', err);
    }
}

// Render product breakdown table
function renderReportBreakdownTable(productQtyMap) {
    const tableBody = document.getElementById('report-breakdown-body');
    if (!tableBody) return;

    tableBody.innerHTML = '';

    const sortedProducts = Object.entries(productQtyMap)
        .sort((a, b) => b[1] - a[1]);

    if (sortedProducts.length === 0) {
        const scopeText = reportScope === 'today' ? 'today' : 'this month';
        tableBody.innerHTML = `<tr><td colspan="2" style="text-align: center; color: var(--text-secondary);">No sales ${scopeText}.</td></tr>`;
        return;
    }

    sortedProducts.forEach(([name, qty]) => {
        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td><strong>${escapeHTML(name)}</strong></td>
            <td style="text-align: right; font-weight: bold; color: var(--text-accent);">${qty} sold</td>
        `;
        tableBody.appendChild(tr);
    });
}

// Print and generate PDF format
function triggerReportPrint() {
    let reportTitleStr = '';
    const now = new Date();
    const dateStr = now.getFullYear() + String(now.getMonth() + 1).padStart(2, '0') + String(now.getDate()).padStart(2, '0');
    let filename = '';

    if (reportScope === 'today') {
        reportTitleStr = `Daily Summary - ${now.toLocaleDateString('default', { day: 'numeric', month: 'long', year: 'numeric' })}`;
        filename = `FlexiBill_Daily_Report_${dateStr}.pdf`;
    } else {
        const picker = document.getElementById('report-month-picker');
        if (picker) {
            const [yearVal, monthVal] = picker.value.split('-');
            const dateObj = new Date(yearVal, parseInt(monthVal, 10) - 1, 1);
            reportTitleStr = `Monthly Summary - ${dateObj.toLocaleString('default', { month: 'long', year: 'numeric' })}`;
            filename = `FlexiBill_Monthly_Report_${yearVal}_${monthVal}.pdf`;
        } else {
            reportTitleStr = 'Sales Report';
            filename = `FlexiBill_Report_${dateStr}.pdf`;
        }
    }

    // Populate Print Area
    document.getElementById('print-report-month').innerText = reportTitleStr;
    document.getElementById('print-report-bills').innerText = document.getElementById('report-total-bills').innerText;
    document.getElementById('print-report-sales').innerText = document.getElementById('report-total-sales').innerText;
    document.getElementById('print-report-bestselling').innerText = document.getElementById('report-best-selling').innerText;
    document.getElementById('print-report-qty').innerText = document.getElementById('report-qty-sold').innerText;
    document.getElementById('print-report-avg').innerText = document.getElementById('report-avg-bill').innerText;

    // Trigger A4/PDF print layout
    const container = document.getElementById('report-print-area');
    if (container) {
        container.classList.add('print-active');
        
        if (window.AndroidPrint && window.AndroidPrint.savePdfDirectly) {
            window.AndroidPrint.savePdfDirectly(filename);
            setTimeout(() => {
                container.classList.remove('print-active');
            }, 1000);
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
