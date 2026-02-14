/**
 * swiper.js
 * Handles touch/mouse gestures for the top card in the stack.
 * Optimized for virtualization (cards added/removed dynamically).
 */

export default class Swiper {
    constructor(containerId, onSwipe) {
        this.container = document.getElementById(containerId);
        this.onSwipe = onSwipe; // Callback(direction)
        this.isDragging = false;
        this.startX = 0;
        this.currentCard = null;
        this.threshold = 100; // px to trigger swipe

        // Initialize
        this.updateTopCard();
    }

    // Call this whenever the DOM stack changes (e.g. after a swipe or init)
    updateTopCard() {
        const cards = this.container.children;
        // The visible card is the Last Child (z-index behavior)
        const newTopCard = cards.length > 0 ? cards[cards.length - 1] : null;

        if (this.currentCard !== newTopCard) {
            this.currentCard = newTopCard;
            if (this.currentCard) {
                this.attachEvents(this.currentCard);
            }
        }
    }

    attachEvents(card) {
        // Prevent double attachment
        if (card.dataset.swiperAttached) return;
        card.dataset.swiperAttached = 'true';

        // Mouse
        card.addEventListener('mousedown', this.onStart.bind(this));
        // Touch
        card.addEventListener('touchstart', this.onStart.bind(this), { passive: false });
    }

    onStart(e) {
        if (!this.currentCard) return;
        if (e.target !== this.currentCard && !this.currentCard.contains(e.target)) return;

        this.isDragging = true;
        this.startX = (e.pageX || e.touches[0].pageX);

        document.addEventListener('mousemove', this.onMove);
        document.addEventListener('touchmove', this.onMove, { passive: false });
        document.addEventListener('mouseup', this.onEnd);
        document.addEventListener('touchend', this.onEnd);

        this.currentCard.style.transition = 'none';
    }

    onMove = (e) => {
        if (!this.isDragging || !this.currentCard) return;
        e.preventDefault();

        const currentX = (e.pageX || e.touches[0].pageX);
        const diffX = currentX - this.startX;
        const rotate = diffX * 0.1;

        this.currentCard.style.transform = `translateX(${diffX}px) rotate(${rotate}deg)`;

        // Opacity of overlays
        const opacity = Math.min(Math.abs(diffX) / (this.threshold * 0.8), 1);
        const keepOverlay = this.currentCard.querySelector('.overlay-keep');
        const delOverlay = this.currentCard.querySelector('.overlay-delete');

        if (diffX > 0) {
            if (keepOverlay) keepOverlay.style.opacity = opacity;
            if (delOverlay) delOverlay.style.opacity = 0;
            this.currentCard.style.boxShadow = `0 0 20px rgba(34, 197, 94, ${opacity * 0.5})`;
        } else {
            if (delOverlay) delOverlay.style.opacity = opacity;
            if (keepOverlay) keepOverlay.style.opacity = 0;
            this.currentCard.style.boxShadow = `0 0 20px rgba(239, 68, 68, ${opacity * 0.5})`;
        }
    }

    onEnd = (e) => {
        if (!this.isDragging) return;
        this.isDragging = false;

        document.removeEventListener('mousemove', this.onMove);
        document.removeEventListener('touchmove', this.onMove);
        document.removeEventListener('mouseup', this.onEnd);
        document.removeEventListener('touchend', this.onEnd);

        // Calculate travel
        // We can rely on the transform we just set, or calculate from touch end.
        // Let's use the transform to be safe.
        const style = window.getComputedStyle(this.currentCard);
        const matrix = new WebKitCSSMatrix(style.transform);
        const diffX = matrix.m41;

        if (Math.abs(diffX) > this.threshold) {
            const direction = diffX > 0 ? 'right' : 'left';
            this.dismissCard(direction);
        } else {
            this.resetCard();
        }
    }

    dismissCard(direction) {
        if (!this.currentCard) return;

        const endX = direction === 'right' ? window.innerWidth : -window.innerWidth;
        const cardToRemove = this.currentCard; // Capture reference

        cardToRemove.style.transition = 'transform 0.3s ease-out';
        cardToRemove.style.transform = `translateX(${endX}px) rotate(${direction === 'right' ? 30 : -30}deg)`;

        // Trigger callback after animation
        setTimeout(() => {
            // Remove from DOM handled by callback or here?
            // Best to let app.js handle logic, but we must ensure visual removal.
            if (cardToRemove && cardToRemove.parentNode) {
                cardToRemove.parentNode.removeChild(cardToRemove);
            }
            this.currentCard = null; // Clear ref
            this.onSwipe(direction); // App logic will add new card and call updateTopCard
            this.updateTopCard();
        }, 300);
    }

    resetCard() {
        if (!this.currentCard) return;
        this.currentCard.style.transition = 'transform 0.3s ease-out, box-shadow 0.2s';
        this.currentCard.style.transform = 'translateX(0) rotate(0)';
        this.currentCard.style.boxShadow = '';

        const overlays = this.currentCard.querySelectorAll('.card-overlay');
        overlays.forEach(o => o.style.opacity = '0');
    }

    // Programmatic
    swipe(direction) {
        if (!this.currentCard) return;
        this.dismissCard(direction);
    }
}


