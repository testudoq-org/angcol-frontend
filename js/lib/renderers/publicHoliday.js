export function createPublicHolidayIndicator(dayData) {
    if (!(dayData && dayData.public_holiday === true)) return null;
    const indicator = document.createElement('div');
    indicator.className = 'public-holiday-indicator';
    indicator.setAttribute('role', 'status');
    indicator.setAttribute('aria-label', 'public holiday');
    indicator.setAttribute('data-qa', 'public-holiday-indicator');
    indicator.textContent = 'Public Holiday';
    return indicator;
}