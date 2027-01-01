// Applique le thème avant le premier affichage.
try {
  const p = JSON.parse(localStorage.getItem('nv-prefs') || '{}');
  if (p.theme) document.documentElement.dataset.theme = p.theme;
} catch { /* stockage indisponible */ }
