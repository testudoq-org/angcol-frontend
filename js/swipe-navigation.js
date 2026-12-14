/**
 * SwipeNavigation class for handling touch swipe gestures on mobile devices.
 * Enables navigation between dates by swiping left or right.
 */
export class SwipeNavigation {
  constructor(container, onSwipeLeft, onSwipeRight, options = {}) {
    this.container = container;
    this.onSwipeLeft = onSwipeLeft;
    this.onSwipeRight = onSwipeRight;
    this.minSwipeDistance = options.minSwipeDistance || 50;
    this.maxVerticalMovement = options.maxVerticalMovement || 100;
    this.touchStartX = 0;
    this.touchStartY = 0;
    this.touchEndX = 0;
    this.touchEndY = 0;
    this.pointerStartX = 0;
    this.pointerStartY = 0;
    this.pointerEndX = 0;
    this.pointerEndY = 0;
    this.bindEvents();
  }

  bindEvents() {
    if (typeof window !== 'undefined' && 'PointerEvent' in window) {
      this.container.addEventListener('pointerdown', this.handlePointerDown.bind(this), { passive: true });
      this.container.addEventListener('pointerup', this.handlePointerUp.bind(this), { passive: true });
      return;
    }

    this.container.addEventListener('touchstart', this.handleTouchStart.bind(this), { passive: true });
    this.container.addEventListener('touchend', this.handleTouchEnd.bind(this), { passive: true });
  }

  handleTouchStart(e) {
    this.touchStartX = e.changedTouches[0].clientX;
    this.touchStartY = e.changedTouches[0].clientY;
  }

  handleTouchEnd(e) {
    this.touchEndX = e.changedTouches[0].clientX;
    this.touchEndY = e.changedTouches[0].clientY;
    this.handleSwipe(this.touchStartX, this.touchStartY, this.touchEndX, this.touchEndY);
  }

  handlePointerDown(e) {
    this.pointerStartX = e.clientX;
    this.pointerStartY = e.clientY;
  }

  handlePointerUp(e) {
    this.pointerEndX = e.clientX;
    this.pointerEndY = e.clientY;
    this.handleSwipe(this.pointerStartX, this.pointerStartY, this.pointerEndX, this.pointerEndY);
  }

  handleSwipe(startX, startY, endX, endY) {
    const deltaX = endX - startX;
    const deltaY = endY - startY;
    if (Math.abs(deltaX) > this.minSwipeDistance && Math.abs(deltaY) < this.maxVerticalMovement) {
      if (deltaX > 0) {
        this.onSwipeRight();
      } else {
        this.onSwipeLeft();
      }
    }
  }
}