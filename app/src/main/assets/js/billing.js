// js/billing.js
import { getAllProducts, addBill, getNextBillNumber, getShopProfile, getSetting, saveSetting } from './db.js';
import { printDirectBLE, printViaRawBT } from './bluetooth.js';
import { showToast, showQtyPrompt, showTextPrompt } from './ui.js';

let allProducts = [];
let cart = []; // Array of { product: Object, quantity: Number }
let billingMode = 'retail'; // 'retail' or 'wholesale'
let currentBillNo = '';

export function initBilling() {
    // Listen for screen loaded event
    document.addEventListener('screenLoaded', async (e) => {
        if (e.detail.screenId === 'billing-screen') {
            await loadProductsGrid();
            await refreshBillNumber();
            applyBillingMode();
        }
    });

    // Search bar event
    const searchBar = document.getElementById('billing-search');
    if (searchBar) {
        searchBar.addEventListener('input', filterProductsGrid);
    }

    // Toggle retail/wholesale mode
    const modeSwitch = document.getElementById('billing-mode-toggle');
    if (modeSwitch) {
        modeSwitch.addEventListener('change', async (e) => {
            billingMode = e.target.checked ? 'wholesale' : 'retail';
            await saveSetting('billing_mode', billingMode);
            applyBillingMode();
            // Reset custom overrides
            cart.forEach(item => delete item.customPrice);
            renderCart();
        });
    }

    // Save and Print buttons
    const btnSave = document.getElementById('btn-save-bill');
    if (btnSave) {
        btnSave.addEventListener('click', () => handleCheckout(false));
    }

    const btnPrint = document.getElementById('btn-print-bill');
    if (btnPrint) {
        btnPrint.addEventListener('click', () => handleCheckout(true));
    }

    // Clear cart button
    const btnClear = document.getElementById('btn-clear-cart');
    if (btnClear) {
        btnClear.addEventListener('click', clearCart);
    }

    // Mobile cart drawer toggle listeners
    const toggleBar = document.getElementById('mobile-cart-toggle-bar');
    if (toggleBar) {
        toggleBar.addEventListener('click', () => {
            const sidebar = document.querySelector('.billing-sidebar');
            if (sidebar) sidebar.classList.add('drawer-open');
        });
    }

    const btnCloseDrawer = document.getElementById('btn-close-cart-drawer');
    if (btnCloseDrawer) {
        btnCloseDrawer.addEventListener('click', () => {
            const sidebar = document.querySelector('.billing-sidebar');
            if (sidebar) sidebar.classList.remove('drawer-open');
        });
    }

    // Load initial settings
    getSetting('billing_mode', 'retail').then(mode => {
        billingMode = mode;
        const toggle = document.getElementById('billing-mode-toggle');
        if (toggle) {
            toggle.checked = (mode === 'wholesale');
        }
    });

    // Initialize Margin lookup
    initMarginLookup();
}

async function refreshBillNumber() {
    currentBillNo = await getNextBillNumber();
    const billNoEl = document.getElementById('billing-invoice-no');
    if (billNoEl) {
        billNoEl.innerText = currentBillNo;
    }
}

function applyBillingMode() {
    const label = document.getElementById('billing-mode-label');
    if (label) {
        label.innerText = billingMode === 'wholesale' ? 'Wholesale Mode' : 'Retail Mode';
        label.className = billingMode === 'wholesale' ? 'mode-wholesale' : 'mode-retail';
    }
}

// Load products and render card grid
export async function loadProductsGrid() {
    const grid = document.getElementById('billing-product-grid');
    if (!grid) return;

    grid.innerHTML = '<div class="loader">Loading products...</div>';

    try {
        allProducts = await getAllProducts();
        
        if (allProducts.length === 0) {
            grid.innerHTML = '<div class="no-products-msg">No products available. Please add products in Product Management first.</div>';
            return;
        }

        renderProducts(allProducts);

    } catch (err) {
        console.error('Error loading billing products:', err);
        grid.innerHTML = '<div class="error-msg">Failed to load products.</div>';
    }
}

// Render products into the grid with gesture triggers
function renderProducts(productsList) {
    const grid = document.getElementById('billing-product-grid');
    if (!grid) return;

    grid.innerHTML = '';

    productsList.forEach(p => {
        const card = document.createElement('div');
        card.className = 'product-card';
        card.setAttribute('data-id', p.id);

        const imgHTML = p.image 
            ? `<img src="${p.image}" alt="${p.name}" draggable="false">` 
            : `<div class="card-img-placeholder">${p.name.charAt(0).toUpperCase()}</div>`;

        card.innerHTML = `
            <div class="product-card-img-wrapper">${imgHTML}</div>
            <div class="product-card-info">
                <span class="product-card-name">${escapeHTML(p.name)}</span>
                <span class="product-card-unit">${p.unit}</span>
                <div class="product-card-prices">
                    <span class="price-retail">R: ₹${p.retail_price}</span>
                    <span class="price-wholesale">W: ₹${p.wholesale_price}</span>
                </div>
            </div>
        `;

        setupGestures(card, p);
        grid.appendChild(card);
    });
}

// Custom gesture setup (Single click, double click, long press, swipe left)
function setupGestures(cardElement, product) {
    let clickTimer = null;
    let longPressTimer = null;
    let touchStartX = 0;
    let touchStartY = 0;
    let isLongPressed = false;
    let hasTouch = false;

    // Pointer events support desktop mouse + mobile touch
    const onStart = (e) => {
        if (e.type === 'touchstart') {
            hasTouch = true;
        } else if (e.type === 'mousedown' && hasTouch) {
            return;
        }
        isLongPressed = false;
        const clientX = e.clientX || (e.touches && e.touches[0].clientX);
        const clientY = e.clientY || (e.touches && e.touches[0].clientY);
        touchStartX = clientX;
        touchStartY = clientY;

        // Long press detection (600ms)
        longPressTimer = setTimeout(() => {
            isLongPressed = true;
            handleLongPress(product);
        }, 600);
    };

    const onMove = (e) => {
        if (e.type === 'mousemove' && hasTouch) return;
        const clientX = e.clientX || (e.touches && e.touches[0].clientX);
        const clientY = e.clientY || (e.touches && e.touches[0].clientY);
        
        // Cancel long press if moved significantly
        if (Math.abs(clientX - touchStartX) > 10 || Math.abs(clientY - touchStartY) > 10) {
            clearTimeout(longPressTimer);
        }
    };

    const onEnd = (e) => {
        if (e.type === 'mouseup' && hasTouch) return;
        clearTimeout(longPressTimer);
        if (isLongPressed) return; // Already handled by long press

        const clientX = e.clientX || (e.changedTouches && e.changedTouches[0].clientX);
        const clientY = e.clientY || (e.changedTouches && e.changedTouches[0].clientY);
        
        const dx = clientX - touchStartX;
        const dy = clientY - touchStartY;

        // Swipe Left Detection (horizontal travel < -50px, vertical travel < 30px)
        if (dx < -50 && Math.abs(dy) < 30) {
            handleSwipeLeft(product);
            return;
        }

        // Tap Detection
        if (Math.abs(dx) < 10 && Math.abs(dy) < 10) {
            if (!clickTimer) {
                clickTimer = setTimeout(() => {
                    handleSingleTap(product);
                    clickTimer = null;
                }, 250); // Double-click threshold
            } else {
                clearTimeout(clickTimer);
                clickTimer = null;
                handleDoubleTap(product);
            }
        }
    };

    cardElement.addEventListener('touchstart', onStart, { passive: true });
    cardElement.addEventListener('touchmove', onMove, { passive: true });
    cardElement.addEventListener('touchend', onEnd, { passive: true });

    cardElement.addEventListener('mousedown', onStart);
    cardElement.addEventListener('mousemove', onMove);
    cardElement.addEventListener('mouseup', onEnd);
}

/* ================= GESTURE HANDLERS ================= */

function handleSingleTap(product) {
    addToCart(product, 1);
    flashCard(product.id, 'flash-add-1');
}

function handleDoubleTap(product) {
    addToCart(product, 2);
    flashCard(product.id, 'flash-add-2');
}

async function handleLongPress(product) {
    const cartItem = cart.find(item => item.product.id === product.id);
    const currentQty = cartItem ? cartItem.quantity : 0;
    
    // Custom prompt modal for manual quantity
    const qty = await showQtyPrompt(`Enter manual quantity for ${product.name}:`, currentQty);
    if (qty === null) return;
    
    if (qty < 0) {
        showToast('Invalid quantity entered.', 'warning');
        return;
    }

    if (qty === 0) {
        removeFromCart(product.id);
        showToast(`Removed ${product.name} from cart.`, 'info');
    } else {
        setCartQuantity(product, qty);
        showToast(`Set ${product.name} quantity to ${qty}.`, 'success');
    }
}

function handleSwipeLeft(product) {
    // Remove or decrement item
    removeFromCart(product.id);
    flashCard(product.id, 'flash-remove');
}

// Add visual feedback to card
function flashCard(productId, className) {
    const card = document.querySelector(`.product-card[data-id="${productId}"]`);
    if (card) {
        card.classList.add(className);
        setTimeout(() => card.classList.remove(className), 400);
    }
}

/* ================= CART MANAGEMENT ================= */

function addToCart(product, qty) {
    const existing = cart.find(item => item.product.id === product.id);
    if (existing) {
        existing.quantity += qty;
    } else {
        cart.push({ product, quantity: qty });
    }
    renderCart();
}

function setCartQuantity(product, qty) {
    const existing = cart.find(item => item.product.id === product.id);
    if (existing) {
        existing.quantity = qty;
    } else {
        cart.push({ product, quantity: qty });
    }
    renderCart();
}

function removeFromCart(productId) {
    const index = cart.findIndex(item => item.product.id === productId);
    if (index !== -1) {
        if (cart[index].quantity > 1) {
            cart[index].quantity -= 1;
        } else {
            cart.splice(index, 1);
        }
    }
    renderCart();
}

function clearCart() {
    cart = [];
    renderCart();
    const sidebar = document.querySelector('.billing-sidebar');
    if (sidebar) sidebar.classList.remove('drawer-open');
}

// Calculate cart totals and update UI
function renderCart() {
    const cartItemsEl = document.getElementById('cart-items-list');
    const totalAmountEl = document.getElementById('cart-total-amount');
    
    if (!cartItemsEl || !totalAmountEl) return;

    cartItemsEl.innerHTML = '';

    if (cart.length === 0) {
        cartItemsEl.innerHTML = '<div class="empty-cart-msg">Cart is empty.<br>Tap products on the left to add items.</div>';
        totalAmountEl.innerText = '₹0.00';
        return;
    }

    let grandTotal = 0;

    cart.forEach(item => {
        const price = item.customPrice !== undefined ? item.customPrice : (billingMode === 'wholesale' ? item.product.wholesale_price : item.product.retail_price);
        const total = item.quantity * price;
        grandTotal += total;

        const li = document.createElement('div');
        li.className = 'cart-item-row';
        li.innerHTML = `
            <div class="cart-item-info">
                <span class="cart-item-name">${escapeHTML(item.product.name)}</span>
                <span class="cart-item-details clickable-price" data-id="${item.product.id}" title="Click to edit item price">${item.product.unit} @ ₹${price.toFixed(2)} <span style="font-size: 0.75rem; opacity: 0.6;">✏️</span></span>
            </div>
            <div class="cart-item-quantity-actions">
                <button class="btn-qty-minus" data-id="${item.product.id}">-</button>
                <span class="cart-item-qty">${item.quantity}</span>
                <button class="btn-qty-plus" data-id="${item.product.id}">+</button>
            </div>
            <div class="cart-item-total">₹${total.toFixed(2)}</div>
            <div class="cart-item-remove-btn" data-id="${item.product.id}">✕</div>
        `;

        // Bind quick click handlers
        li.querySelector('.btn-qty-minus').addEventListener('click', () => removeFromCart(item.product.id));
        li.querySelector('.btn-qty-plus').addEventListener('click', () => addToCart(item.product, 1));
        li.querySelector('.cart-item-remove-btn').addEventListener('click', () => {
            cart = cart.filter(it => it.product.id !== item.product.id);
            renderCart();
        });

        // Bind price edit handler
        li.querySelector('.clickable-price').addEventListener('click', async () => {
            const input = await showTextPrompt('Edit Item Price', `Enter unit price for ${item.product.name}:`, price.toFixed(2));
            if (input === null) return;
            const newPrice = parseFloat(input);
            if (isNaN(newPrice) || newPrice < 0) {
                showToast('Invalid price entered.', 'warning');
                return;
            }
            item.customPrice = newPrice;
            renderCart();
            showToast(`Price updated to ₹${newPrice.toFixed(2)}`, 'success');
        });

        // Add mobile swipe left animation support on cart row
        setupCartRowSwipe(li, item.product.id);

        cartItemsEl.appendChild(li);
    });

    totalAmountEl.innerText = `₹${grandTotal.toFixed(2)}`;

    // Update floating mobile cart status toggle bar
    const itemCount = cart.reduce((sum, item) => sum + item.quantity, 0);
    const mobileCountEl = document.getElementById('mobile-cart-count');
    const mobileTotalEl = document.getElementById('mobile-cart-total');
    if (mobileCountEl) mobileCountEl.innerText = itemCount;
    if (mobileTotalEl) mobileTotalEl.innerText = `₹${grandTotal.toFixed(2)}`;
}

// Touch swipe to delete on cart item row
function setupCartRowSwipe(rowEl, productId) {
    let startX = 0;
    rowEl.addEventListener('touchstart', (e) => {
        startX = e.touches[0].clientX;
    }, { passive: true });

    rowEl.addEventListener('touchend', (e) => {
        const dx = e.changedTouches[0].clientX - startX;
        if (dx < -60) {
            // Swipe left - animate and delete
            rowEl.classList.add('slide-out-left');
            setTimeout(() => {
                cart = cart.filter(it => it.product.id !== productId);
                renderCart();
            }, 300);
        }
    }, { passive: true });
}

// Filter grid based on search query
function filterProductsGrid(e) {
    const query = e.target.value.toLowerCase().trim();
    if (!query) {
        renderProducts(allProducts);
        return;
    }

    const filtered = allProducts.filter(p => 
        p.name.toLowerCase().includes(query) || 
        p.category.toLowerCase().includes(query)
    );
    renderProducts(filtered);
}

/* ================= CHECKOUT / PAYMENT QR & PRINT ================= */

async function handleCheckout(shouldPrint) {
    if (cart.length === 0) {
        showToast('Cannot checkout an empty cart.', 'warning');
        return;
    }

    const profile = await getShopProfile();
    if (!profile) {
        showToast('Shop profile must be completed first!', 'warning');
        return;
    }

    // Custom prompt modal for Mobile Number (Optional)
    const customerMobile = await showTextPrompt('Customer Mobile', 'Enter customer mobile number (optional):', '');
    if (customerMobile === null) return; // Cancelled
    
    // Save invoice
    let grandTotal = 0;
    const items = cart.map(item => {
        const price = item.customPrice !== undefined ? item.customPrice : (billingMode === 'wholesale' ? item.product.wholesale_price : item.product.retail_price);
        const total = item.quantity * price;
        grandTotal += total;

        return {
            product_id: item.product.id,
            product_name: item.product.name,
            quantity: item.quantity,
            price: price,
            total: total,
            unit: item.product.unit,
            purchase_price: item.product.purchase_price !== undefined ? item.product.purchase_price : 0
        };
    });

    const bill = {
        bill_no: currentBillNo,
        date: new Date().toISOString(),
        total: grandTotal,
        payment_mode: 'UPI', // Default to UPI QR payment
        customer_mobile: customerMobile ? customerMobile.trim() : '',
        items: items
    };

    try {
        // 1. Save to Database
        await addBill(bill);

        // 2. Open QR Code Payment Modal
        showPaymentModal(bill, profile, shouldPrint);
        showToast('Invoice generated successfully!', 'success');

    } catch (err) {
        console.error('Checkout failed:', err);
        showToast('Checkout failed: ' + err.message, 'error');
    }
}

// Renders and displays the QR payment modal
function showPaymentModal(bill, profile, shouldPrint) {
    const modal = document.getElementById('payment-modal');
    const qrContainer = document.getElementById('payment-qrcode');
    const payAmtEl = document.getElementById('payment-amount-display');
    const upiIdEl = document.getElementById('payment-upi-display');

    if (!modal || !qrContainer) return;

    payAmtEl.innerText = `₹${bill.total.toFixed(2)}`;
    upiIdEl.innerText = profile.upi_id || 'Not Configured';

    // Clear previous QR Code
    qrContainer.innerHTML = '';

    // Generate UPI URI
    // upi://pay?pa=UPI_ID&pn=MERCHANT_NAME&am=AMOUNT&cu=INR
    if (profile.upi_id) {
        const upiUri = `upi://pay?pa=${profile.upi_id}&pn=${encodeURIComponent(profile.shop_name)}&am=${bill.total.toFixed(2)}&cu=INR`;
        
        // Generate QR code locally using qrcodejs library
        new QRCode(qrContainer, {
            text: upiUri,
            width: 180,
            height: 180,
            colorDark: "#ffffff",
            colorLight: "#121824", // Match dark mode card background
            correctLevel: QRCode.CorrectLevel.M
        });
    } else {
        qrContainer.innerHTML = '<div style="color: var(--danger); text-align: center;">UPI ID not set in Profile. Cannot generate payment QR.</div>';
    }

    modal.style.display = 'flex';

    // Modal Action Bindings
    const btnDone = document.getElementById('btn-payment-done');
    
    // Clean-up click event triggers to avoid double binding
    const closePayment = () => {
        modal.style.display = 'none';
        clearCart();
        refreshBillNumber();
        
        if (shouldPrint) {
            // Trigger thermal print invoice
            executePrint(bill, profile);
        }
    };

    btnDone.onclick = closePayment;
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

// Generate receipt and trigger printer
async function triggerThermalPrint(bill, profile) {
    const printerWidthSetting = await getSetting('printer_width', '58mm');
    const container = document.getElementById('thermal-print-area');
    if (!container) return;

    // Apply printer size class
    container.className = `print-width-${printerWidthSetting}`;

    // Format items table rows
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

    // Generate QR in printable area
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

    // Format logo if available
    const logoHTML = profile.logo 
        ? `<img src="${profile.logo}" class="print-logo" alt="logo">` 
        : '';

    // Populate Print Template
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

    // Trigger standard system print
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

// Margin Check & Cost Price Lookup
let marginProducts = [];

function initMarginLookup() {
    const btnOpen = document.getElementById('btn-open-margin-lookup');
    const modal = document.getElementById('margin-lookup-modal');
    const btnClose = document.getElementById('btn-close-margin-modal');
    const searchInput = document.getElementById('margin-search-input');

    if (!btnOpen || !modal) return;

    btnOpen.addEventListener('click', async () => {
        modal.style.display = 'flex';
        searchInput.value = '';
        await loadMarginLookupTable();
        searchInput.focus();
    });

    btnClose.addEventListener('click', () => {
        modal.style.display = 'none';
    });

    modal.addEventListener('click', (e) => {
        if (e.target === modal) {
            modal.style.display = 'none';
        }
    });

    searchInput.addEventListener('input', filterMarginLookupTable);
}

async function loadMarginLookupTable() {
    const tbody = document.getElementById('margin-lookup-tbody');
    if (!tbody) return;

    tbody.innerHTML = '<tr><td colspan="5" style="text-align: center;">Loading...</td></tr>';

    try {
        const { getAllProducts } = await import('./db.js');
        marginProducts = await getAllProducts();
        renderMarginLookupRows(marginProducts);
    } catch (err) {
        console.error('Error loading margin check list:', err);
        tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: var(--danger);">Failed to load products.</td></tr>';
    }
}

function renderMarginLookupRows(products) {
    const tbody = document.getElementById('margin-lookup-tbody');
    if (!tbody) return;

    if (products.length === 0) {
        tbody.innerHTML = '<tr><td colspan="5" style="text-align: center; color: var(--text-secondary);">No products match search.</td></tr>';
        return;
    }

    tbody.innerHTML = '';
    products.forEach(p => {
        const cost = p.purchase_price !== undefined ? p.purchase_price : 0;
        const retail = p.retail_price;
        const wholesale = p.wholesale_price;
        
        let retailMarginPercent = 0;
        if (retail > 0) {
            retailMarginPercent = ((retail - cost) / retail) * 100;
        }

        const costDisplay = p.purchase_price !== undefined ? `₹${cost.toFixed(0)}` : 'N/A';
        const marginColor = retailMarginPercent > 30 ? '#10b981' : (retailMarginPercent > 15 ? '#a855f7' : '#ef4444');

        const tr = document.createElement('tr');
        tr.innerHTML = `
            <td style="padding: 10px; font-weight: 600;">${escapeHTML(p.name)}</td>
            <td style="padding: 10px; text-align: right; color: #a855f7; font-weight: bold;">${costDisplay}</td>
            <td style="padding: 10px; text-align: right; color: var(--accent-alt);">${wholesale.toFixed(0)}</td>
            <td style="padding: 10px; text-align: right; color: var(--accent);">${retail.toFixed(0)}</td>
            <td style="padding: 10px; text-align: right; color: ${marginColor}; font-weight: bold;">${retailMarginPercent.toFixed(0)}%</td>
        `;
        tbody.appendChild(tr);
    });
}

function filterMarginLookupTable() {
    const query = document.getElementById('margin-search-input').value.toLowerCase().trim();
    if (query === '') {
        renderMarginLookupRows(marginProducts);
        return;
    }

    const filtered = marginProducts.filter(p => 
        p.name.toLowerCase().includes(query) || 
        p.category.toLowerCase().includes(query)
    );
    renderMarginLookupRows(filtered);
}
