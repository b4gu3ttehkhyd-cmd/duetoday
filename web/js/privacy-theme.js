(function applySavedPrivacyTheme() {
  try {
    var saved = localStorage.getItem('duetoday_theme');
    if (saved === 'light' || saved === 'dark') {
      document.documentElement.setAttribute('data-theme', saved);
    }
  } catch (err) {
    // Ignore storage access errors and fall back to system color scheme
  }
})();
