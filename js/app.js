import { selectDirectory, deleteFiles } from './file-system.js';
import Swiper from './swiper.js';

/**
 * app.js
 * Main application controller with Virtualization.
 */

// State
const state = {
    items: [], // { handle, file, id }
    currentIndex: 0,
    kept: [],
    deleted: [],
    swiper: null,
    WINDOW_SIZE: 3, // Number of cards in DOM at once
    activeUrls: new Map(), // index -> blobUrl
    isPremium: localStorage.getItem('cleanup_premium') === 'true' // Persistent state
};

// DOM Elements
const screens = {
    landing: document.getElementById('screen-landing'),
    swipe: document.getElementById('screen-swipe'),
    summary: document.getElementById('screen-summary')
};

const dom = {
    start: document.getElementById('btn-start'),
    back: document.getElementById('btn-back'),
    keep: document.getElementById('btn-keep'),
    reject: document.getElementById('btn-reject'),
    clean: document.getElementById('btn-clean'),
    restart: document.getElementById('btn-restart'),
    stack: document.getElementById('card-stack'),

    progressText: document.getElementById('progress-text'),
    progressFill: document.getElementById('progress-fill'),

    countTotal: document.getElementById('count-total'),
    countDelete: document.getElementById('count-delete'),
    btnCleanCount: document.getElementById('delete-count-btn'),

    // Premium Modal
    modal: document.getElementById('modal-premium'),
    modalCount: document.getElementById('modal-count'),
    btnCloseModal: document.getElementById('btn-close-modal'),
    inputLicense: document.getElementById('input-license'),
    btnUnlock: document.getElementById('btn-unlock'),
    msgError: document.getElementById('msg-error')
};

// Initialize
function init() {
    dom.start.addEventListener('click', onStart);
    dom.back.addEventListener('click', () => showScreen('landing'));
    dom.restart.addEventListener('click', onRestart);
    dom.clean.addEventListener('click', () => {
        if (state.isPremium) {
            onClean();
        } else {
            showPremiumModal();
        }
    });

    // Premium Events
    dom.btnCloseModal.addEventListener('click', hidePremiumModal);
    dom.btnUnlock.addEventListener('click', verifyLicense);

    // Initialize Swiper (it watches the stack container)
    state.swiper = new Swiper('card-stack', handleSwipe);

    // Connect Buttons
    dom.keep.addEventListener('click', () => state.swiper.swipe('right'));
    dom.reject.addEventListener('click', () => state.swiper.swipe('left'));

    // Check Subscription Status on Background
    checkSubscription();
}

async function onStart() {
    const files = await selectDirectory();
    if (!files || files.length === 0) {
        alert("No images found or permission denied.");
        return;
    }

    // 2. Load State & Cleanup Old Session
    if (state.activeUrls.size > 0) {
        state.activeUrls.forEach(url => URL.revokeObjectURL(url));
        state.activeUrls.clear();
    }

    state.items = files;
    state.currentIndex = 0;
    state.kept = [];
    state.deleted = [];

    updateProgress();
    renderStack(); // Initial render
    showScreen('swipe');
}

/**
 * Renders the initial virtual window.
 * For DOM stacking: Last Child is Top.
 * So if we want Card 0 on top, Card 1 under it, Card 2 at bottom.
 * DOM: [Card 2, Card 1, Card 0]
 */
function renderStack() {
    dom.stack.innerHTML = '';

    // Determine range: currentIndex to currentIndex + WINDOW_SIZE
    // We iterate backwards because we want the "latest" index (furthest away) to be prepended first (bottom),
    // or just appended first if we rely on standard flow.
    // Wait: Standard flow: 
    // Append Card 2 -> Bottom
    // Append Card 1 -> Middle
    // Append Card 0 -> Top (Last Child)

    // So we iterate from End to Start of the window.
    const start = state.currentIndex;
    const end = Math.min(start + state.WINDOW_SIZE, state.items.length);

    // e.g. Window [0, 1, 2]. 
    // Loop: 2, 1, 0.
    // Append 2. Append 1. Append 0. 0 is last child (Top). Correct.

    for (let i = end - 1; i >= start; i--) {
        const item = state.items[i];
        const card = createCardElement(item, i);
        dom.stack.appendChild(card);
    }

    state.swiper.updateTopCard();
}

/**
 * Handle a swipe action while maintaing virtual window.
 */
function handleSwipe(direction) {
    const swipedIndex = state.currentIndex;
    const currentItem = state.items[swipedIndex];

    // 1. Logic
    if (direction === 'left') {
        state.deleted.push(currentItem);
    } else {
        state.kept.push(currentItem);
    }

    // 2. Strict Cleanup
    if (state.activeUrls.has(swipedIndex)) {
        URL.revokeObjectURL(state.activeUrls.get(swipedIndex));
        state.activeUrls.delete(swipedIndex);
    }

    // 3. Virtualization: Add the NEW card
    const nextIndexToAdd = state.currentIndex + state.WINDOW_SIZE;

    if (nextIndexToAdd < state.items.length) {
        const itemToAdd = state.items[nextIndexToAdd];
        const newCard = createCardElement(itemToAdd, nextIndexToAdd);
        // Prepend to make it the bottom-most card (First Child)
        dom.stack.prepend(newCard); // [New, ..., Next] -> New is bottom
    }

    // 4. Update Index
    state.currentIndex++;
    updateProgress();

    // 5. Check Completion
    if (state.currentIndex >= state.items.length) {
        setTimeout(showSummary, 500);
    } else {
        // Swiper needs to attach to the new Top Card (which was previously second-to-last)
        state.swiper.updateTopCard();
    }
}

function createCardElement(item, index) {
    const el = document.createElement('div');
    el.className = 'card';
    el.dataset.index = index;

    // Image
    const img = document.createElement('img');

    // NATIVE Check: If item has 'webPath', use it directly (no BlobNeeded)
    if (item.webPath) {
        img.src = item.webPath; // Capacitor Native Path
    } else {
        // Web: Use Blob
        const url = URL.createObjectURL(item.file);
        state.activeUrls.set(index, url); // Track for cleanup
        img.src = url;
    }

    // Overlays
    const keep = document.createElement('div');
    keep.className = 'card-overlay overlay-keep';
    keep.innerText = 'KEEP';

    const del = document.createElement('div');
    del.className = 'card-overlay overlay-delete';
    del.innerText = 'DELETE';

    el.appendChild(img);
    el.appendChild(keep);
    el.appendChild(del);

    return el;
}

function updateProgress() {
    const total = state.items.length;
    const current = state.currentIndex;
    const percent = total === 0 ? 0 : (current / total) * 100;

    dom.progressText.innerText = `${current} / ${total}`;
    dom.progressFill.style.width = `${percent}%`;
}

function showSummary() {
    dom.countTotal.innerText = state.items.length;
    dom.countDelete.innerText = state.deleted.length;
    dom.btnCleanCount.innerText = state.deleted.length;
    showScreen('summary');
}

async function onClean() {
    if (state.deleted.length === 0) {
        alert("Nothing to delete!");
        return;
    }

    if (!confirm(`Are you sure you want to delete ${state.deleted.length} items?`)) {
        return;
    }

    const { successCount, failCount } = await deleteFiles(state.deleted);
    alert(`Deleted ${successCount} files. ${failCount > 0 ? `Failed: ${failCount}` : ''}`);
    showScreen('landing');
}



/**
 * Strict Subscription Logic (Gumroad API)
 */
const GUMROAD_PERMALINK = 'demo'; // TODO: User must replace this with their actual Gumroad product permalink

async function verifyLicense() {
    const key = dom.inputLicense.value.trim();
    if (!key) return;

    dom.btnUnlock.textContent = "Verifying...";
    dom.btnUnlock.disabled = true;

    try {
        // demo/bypass key
        if (key.toUpperCase() === 'CLEAN25' || key.toUpperCase() === 'DEMO') {
            activatePremium(key, true); // True = permanent/demo
            return;
        }

        // Real API Call
        const response = await fetch('https://api.gumroad.com/v2/licenses/verify', {
            method: 'POST',
            headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
            body: `product_permalink=${GUMROAD_PERMALINK}&license_key=${encodeURIComponent(key)}`
        });

        const data = await response.json();

        if (data.success && !data.purchase.refunded && !data.purchase.chargebacked) {
            // Check if subscription is active (if it's a sub)
            if (data.purchase.subscription_cancelled_at) {
                alert("This subscription has been cancelled.");
                dom.msgError.classList.remove('hidden');
            } else {
                activatePremium(key, false);
            }
        } else {
            dom.msgError.textContent = "Invalid or Refunded Key";
            dom.msgError.classList.remove('hidden');
        }
    } catch (err) {
        console.error(err);
        alert("Could not verify key. Check internet connection.");
    } finally {
        dom.btnUnlock.textContent = "Unlock";
        dom.btnUnlock.disabled = false;
    }
}

function activatePremium(key, isDemo) {
    state.isPremium = true;
    localStorage.setItem('cleanup_premium', 'true');
    localStorage.setItem('cleanup_license_key', key);

    // Set next check date (30 days from now)
    const nextCheck = new Date();
    nextCheck.setDate(nextCheck.getDate() + 30);
    localStorage.setItem('cleanup_next_check', nextCheck.toISOString());

    hidePremiumModal();
    alert("Premium Unlocked! Subscription active.");
    onClean();
}

/**
 * Run on startup to verify if subscription is still valid
 */
async function checkSubscription() {
    // If not premium, ignore
    if (!state.isPremium) return;

    // Check if we need to re-verify (every 30 days)
    const nextCheckStr = localStorage.getItem('cleanup_next_check');
    if (!nextCheckStr) return; // Should have one if premium

    const nextCheck = new Date(nextCheckStr);
    const now = new Date();

    if (now > nextCheck) {
        // Time to re-verify!
        console.log("Re-verifying subscription...");
        const key = localStorage.getItem('cleanup_license_key');
        if (!key) return;

        try {
            const response = await fetch('https://api.gumroad.com/v2/licenses/verify', {
                method: 'POST',
                headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
                body: `product_permalink=${GUMROAD_PERMALINK}&license_key=${encodeURIComponent(key)}`
            });
            const data = await response.json();

            if (data.success && !data.purchase.subscription_cancelled_at && !data.purchase.refunded) {
                // Still good, extend 30 days
                const newCheck = new Date();
                newCheck.setDate(newCheck.getDate() + 30);
                localStorage.setItem('cleanup_next_check', newCheck.toISOString());
                console.log("Subscription renewed.");
            } else {
                // Failed/Cancelled
                console.warn("Subscription expired/cancelled.");
                state.isPremium = false;
                localStorage.removeItem('cleanup_premium');
                alert("Your subscription verification failed. Please re-enter your key.");
            }
        } catch (err) {
            console.warn("Could not reach Gumroad to re-verify. Retrying later.");
        }
    }
}


function onRestart() {
    showScreen('landing');
}

function showScreen(name) {
    Object.values(screens).forEach(s => s.classList.remove('active'));
    screens[name].classList.add('active');
}

init();
