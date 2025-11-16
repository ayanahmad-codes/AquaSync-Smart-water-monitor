/* ========================================
   AQUASYNC — FULL SIDEBAR & MAP SYNC
   Complete implementation of sidebar, search,
   dropdown, and map synchronization
   ======================================== */

// ========================================
// ENHANCED STATE MANAGEMENT
// ========================================

// Add to existing App object or create if missing
if (typeof App === 'undefined') {
  window.App = {
    map: null,
    regionsLayer: null,
    regionsGeo: null,
    regionsById: {},
    selectedId: null,
    debug: new URLSearchParams(window.location.search).get('debug') === '1'
  };
}

// Search state
App.searchQuery = '';
App.searchTimer = null;
App.SEARCH_DEBOUNCE = 200;

// Helper: logging when debug enabled
const log = (...args) => { if(App.debug) console.log('[AquaSync]', ...args); };

// ========================================
// 1) POPULATE STATE MENU
// ========================================

/**
 * Populate dropdown and sidebar with states
 * Call this after GeoJSON load in handleGeoJsonSuccess() or after fallback markers
 */
function populateStateMenu() {
  log('populateStateMenu() called');
  
  // Build sorted state list
  const states = [];
  
  // Try GeoJSON features first
  if (App.regionsGeo && App.regionsGeo.features) {
    App.regionsGeo.features.forEach(f => {
      const id = f._key || f.properties.state_code || f.properties.ST_CODE || f.properties.id;
      const name = App.regionsById[id]?.name || f.properties.ST_NM || f.properties.NAME || 'Unknown';
      if (id) states.push({ id, name, data: App.regionsById[id] });
    });
  } else {
    // Fallback to regionsById
    Object.entries(App.regionsById).forEach(([id, data]) => {
      states.push({ id, name: data.name, data });
    });
  }
  
  // Sort alphabetically
  states.sort((a, b) => a.name.localeCompare(b.name));
  
  log(`Populated ${states.length} states`);
  
  // Populate dropdown
  const dropdown = document.getElementById('stateSelect') || document.getElementById('regionSelect');
  if (dropdown) {
    dropdown.innerHTML = '<option value="">Select a state...</option>';
    states.forEach(state => {
      const option = document.createElement('option');
      option.value = state.id;
      option.textContent = state.name;
      dropdown.appendChild(option);
    });
    log('Dropdown populated');
  }
  
  // Populate sidebar cards
  renderStateCards(states);
  
  // Attach events
  attachSidebarEvents();
  attachKeyboardNav();
  
  // Wire dropdown (remove old listeners first)
  if (dropdown) {
    // Clone to remove all event listeners
    const newDropdown = dropdown.cloneNode(true);
    dropdown.parentNode.replaceChild(newDropdown, dropdown);
    
    newDropdown.addEventListener('change', (e) => {
      const id = e.target.value;
      if (!id) {
        showToast('Please select a state', 'info');
        return;
      }
      log('Dropdown selected:', id, App.regionsById[id]?.name);
      syncSelect(id);
    });
    log('Dropdown wired');
  }
}

/**
 * Render state cards in sidebar
 */
function renderStateCards(states) {
  const container = document.getElementById('stateList') || document.getElementById('regionList');
  if (!container) return;
  
  container.innerHTML = '';
  container.setAttribute('role', 'list');
  
  states.forEach((state, index) => {
    const data = state.data || {};
    const pollution = data.pollution || 0;
    const status = getStatusClass(pollution);
    const statusLabel = getStatusLabel(status);
    
    const card = document.createElement('li');
    card.className = 'state-card';
    card.setAttribute('data-id', state.id);
    card.setAttribute('role', 'button');
    card.setAttribute('tabindex', '0');
    card.setAttribute('aria-label', `${state.name}, pollution ${pollution}%, status ${statusLabel}`);
    
    card.innerHTML = `
      <div class="state-card-header">
        <div class="state-card-name">${state.name}</div>
        <div class="badge ${status}">${statusLabel}</div>
      </div>
      <div class="state-card-body">
        <div class="state-card-pollution">
          <span class="pollution-value">${pollution}%</span>
          <span class="pollution-label">Pollution</span>
        </div>
      </div>
    `;
    
    // Click handler
    card.addEventListener('click', () => {
      syncSelect(state.id);
    });
    
    // Keyboard handler
    card.addEventListener('keydown', (e) => {
      if (e.key === 'Enter') {
        e.preventDefault();
        syncSelect(state.id);
      }
    });
    
    // Hover sync
    card.addEventListener('mouseenter', () => {
      highlightPolygon(state.id, true);
    });
    
    card.addEventListener('mouseleave', () => {
      highlightPolygon(state.id, false);
    });
    
    container.appendChild(card);
  });
}

/**
 * Get status class from pollution level
 */
function getStatusClass(pollution) {
  if (pollution > 70) return 'critical';
  if (pollution > 40) return 'caution';
  return 'safe';
}

/**
 * Get status label from class
 */
function getStatusLabel(statusClass) {
  const labels = { safe: 'SAFE', caution: 'CAUTION', critical: 'CRITICAL' };
  return labels[statusClass] || 'UNKNOWN';
}

// ========================================
// 2) DROPDOWN WIRING (handled in populateStateMenu)
// ========================================

// ========================================
// 3) ROBUST SEARCH
// ========================================

/**
 * Levenshtein distance for fuzzy matching
 */
function levenshtein(a, b) {
  const matrix = [];
  for (let i = 0; i <= b.length; i++) {
    matrix[i] = [i];
  }
  for (let j = 0; j <= a.length; j++) {
    matrix[0][j] = j;
  }
  for (let i = 1; i <= b.length; i++) {
    for (let j = 1; j <= a.length; j++) {
      if (b.charAt(i - 1) === a.charAt(j - 1)) {
        matrix[i][j] = matrix[i - 1][j - 1];
      } else {
        matrix[i][j] = Math.min(
          matrix[i - 1][j - 1] + 1,
          matrix[i][j - 1] + 1,
          matrix[i - 1][j] + 1
        );
      }
    }
  }
  return matrix[b.length][a.length];
}

/**
 * Fuzzy search with debounce
 */
function searchStates(query) {
  clearTimeout(App.searchTimer);
  
  App.searchTimer = setTimeout(() => {
    App.searchQuery = (query || '').toLowerCase().trim();
    log('Search query:', App.searchQuery);
    
    const container = document.getElementById('stateList') || document.getElementById('regionList');
    if (!container) return;
    
    const allCards = Array.from(container.querySelectorAll('.state-card'));
    
    if (!App.searchQuery) {
      // Show all cards
      allCards.forEach(card => {
        card.style.display = '';
        card.classList.remove('match');
      });
      updateSearchCount(allCards.length, allCards.length);
      return;
    }
    
    // Match logic
    const matches = [];
    const distances = [];
    
    allCards.forEach(card => {
      const id = card.getAttribute('data-id');
      const data = App.regionsById[id];
      if (!data) return;
      
      const name = data.name.toLowerCase();
      const query = App.searchQuery;
      
      let score = 0;
      
      // Exact substring match
      if (name.includes(query)) {
        score = 100;
      }
      // Starts with
      else if (name.startsWith(query)) {
        score = 90;
      }
      // Word starts with
      else if (name.split(' ').some(word => word.startsWith(query))) {
        score = 80;
      }
      // ID match
      else if (id.toLowerCase().includes(query)) {
        score = 70;
      }
      // Fuzzy match (levenshtein ≤ 1 for short queries)
      else if (query.length >= 3) {
        const dist = levenshtein(query, name.substring(0, query.length));
        if (dist <= 1) {
          score = 60 - (dist * 10);
        }
        distances.push({ id, name: data.name, dist });
      }
      
      if (score > 0) {
        matches.push({ card, id, name: data.name, score });
      }
    });
    
    // Sort by score
    matches.sort((a, b) => b.score - a.score);
    
    log(`Found ${matches.length} matches for "${App.searchQuery}"`);
    
    if (matches.length === 0) {
      // Show "did you mean" suggestions
      const suggestions = distances
        .filter(d => d.dist <= 2)
        .sort((a, b) => a.dist - b.dist)
        .slice(0, 3)
        .map(d => d.name);
      
      allCards.forEach(card => card.style.display = 'none');
      
      const noResults = document.createElement('div');
      noResults.className = 'no-results';
      noResults.innerHTML = `
        <svg width="48" height="48" viewBox="0 0 48 48" fill="none" style="margin: 0 auto 12px; opacity: 0.3;">
          <circle cx="24" cy="24" r="20" stroke="currentColor" stroke-width="2"/>
          <path d="M24 14v12m0 4v4" stroke="currentColor" stroke-width="2" stroke-linecap="round"/>
        </svg>
        <div style="font-size: 15px; font-weight: 600; margin-bottom: 8px;">No states found</div>
        ${suggestions.length > 0 ? `<div style="font-size: 13px; color: var(--text-muted);">Did you mean: ${suggestions.join(', ')}?</div>` : '<div style="font-size: 13px;">Try a different search term</div>'}
      `;
      container.appendChild(noResults);
      updateSearchCount(0, allCards.length);
      return;
    }
    
    // Remove previous no-results
    const prevNoResults = container.querySelector('.no-results');
    if (prevNoResults) prevNoResults.remove();
    
    // Show/hide cards
    const matchedIds = new Set(matches.map(m => m.id));
    allCards.forEach(card => {
      const id = card.getAttribute('data-id');
      if (matchedIds.has(id)) {
        card.style.display = '';
        card.classList.add('match');
      } else {
        card.style.display = 'none';
        card.classList.remove('match');
      }
    });
    
    updateSearchCount(matches.length, allCards.length);
    
    // Zoom to first match
    if (matches.length > 0 && App.regionsLayer) {
      zoomToRegion(matches[0].id, true);
    }
    
  }, App.SEARCH_DEBOUNCE);
}

/**
 * Update search results counter
 */
function updateSearchCount(matched, total) {
  const counter = document.getElementById('searchCount');
  if (counter) {
    if (App.searchQuery) {
      counter.textContent = `${matched} of ${total}`;
      counter.style.background = 'rgba(6, 182, 212, 0.25)';
    } else {
      counter.textContent = `${total} states`;
      counter.style.background = 'rgba(6, 182, 212, 0.15)';
    }
  }
}

// ========================================
// 4) MAP ↔ SIDEBAR SYNCHRONIZATION
// ========================================

/**
 * Unified selection function
 */
function syncSelect(id) {
  if (!id) return;
  
  App.selectedId = id;
  const data = App.regionsById[id];
  
  log('syncSelect:', id, data?.name);
  
  // Update dropdown
  const dropdown = document.getElementById('stateSelect') || document.getElementById('regionSelect');
  if (dropdown) dropdown.value = id;
  
  // Update sidebar cards
  const container = document.getElementById('stateList') || document.getElementById('regionList');
  if (container) {
    container.querySelectorAll('.state-card').forEach(card => {
      if (card.getAttribute('data-id') === id) {
        card.classList.add('active');
        card.setAttribute('aria-selected', 'true');
        // Scroll into view
        card.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
      } else {
        card.classList.remove('active');
        card.removeAttribute('aria-selected');
      }
    });
  }
  
  // Zoom map
  zoomToRegion(id, false);
  
  // Update detail panel (call existing function if available)
  if (typeof selectRegion === 'function') {
    selectRegion(id);
  } else if (typeof updateDetailPanel === 'function') {
    updateDetailPanel();
  }
  
  // Flash polygon
  flashPolygon(id);
}

/**
 * Zoom map to region
 */
function zoomToRegion(id, flash = true) {
  if (!App.regionsLayer || !App.map) return;
  
  App.regionsLayer.eachLayer(layer => {
    if (layer.feature && layer.feature._key === id) {
      try {
        App.map.fitBounds(layer.getBounds(), {
          maxZoom: 8,
          padding: [30, 30],
          animate: true,
          duration: 0.5
        });
        if (flash) flashPolygon(id);
      } catch (e) {
        // Fallback for point geometry
        if (layer.getLatLng) {
          App.map.setView(layer.getLatLng(), 8, { animate: true });
          if (flash) flashPolygon(id);
        }
      }
    }
  });
}

/**
 * Flash polygon/marker
 */
function flashPolygon(id) {
  if (!App.regionsLayer) return;
  
  App.regionsLayer.eachLayer(layer => {
    if (layer.feature && layer.feature._key === id) {
      const originalStyle = layer.options;
      
      // Flash effect
      layer.setStyle({
        weight: 3,
        color: '#06b6d4',
        fillOpacity: 0.8
      });
      
      setTimeout(() => {
        if (typeof styleFeature === 'function') {
          layer.setStyle(styleFeature(layer.feature));
        } else {
          layer.setStyle(originalStyle);
        }
      }, 800);
    }
  });
}

/**
 * Highlight polygon on hover
 */
function highlightPolygon(id, highlight) {
  if (!App.regionsLayer) return;
  
  App.regionsLayer.eachLayer(layer => {
    if (layer.feature && layer.feature._key === id) {
      if (highlight) {
        layer.setStyle({
          weight: 2,
          color: '#06b6d4',
          fillOpacity: 0.7
        });
      } else {
        if (typeof styleFeature === 'function') {
          layer.setStyle(styleFeature(layer.feature));
        }
      }
    }
  });
}

// ========================================
// 5) SPIKE / PURIFY BUTTONS
// ========================================

/**
 * Wire action buttons
 */
function wireActionButtons() {
  log('wireActionButtons called');
  
  // Sidebar buttons
  const spikeBtn = document.getElementById('spikeBtn');
  const purifyBtn = document.getElementById('purifyBtn');
  
  log('Found spikeBtn:', !!spikeBtn, 'purifyBtn:', !!purifyBtn);
  
  // Wire sidebar spike/purify if they exist
  if (spikeBtn) {
    // Remove old listeners by cloning
    const newBtn = spikeBtn.cloneNode(true);
    spikeBtn.parentNode.replaceChild(newBtn, spikeBtn);
    
    newBtn.addEventListener('click', (e) => {
      e.preventDefault();
      log('Spike button clicked, selectedId:', App.selectedId);
      if (!App.selectedId) {
        showToast('Please select a state first', 'warning');
        return;
      }
      spikeAction(App.selectedId);
    });
    log('Wired spike button successfully');
  }
  
  if (purifyBtn) {
    // Remove old listeners by cloning
    const newBtn = purifyBtn.cloneNode(true);
    purifyBtn.parentNode.replaceChild(newBtn, purifyBtn);
    
    newBtn.addEventListener('click', (e) => {
      e.preventDefault();
      log('Purify button clicked, selectedId:', App.selectedId);
      if (!App.selectedId) {
        showToast('Please select a state first', 'warning');
        return;
      }
      purifyAction(App.selectedId);
    });
    log('Wired purify button successfully');
  }
}

/**
 * Spike pollution
 */
function spikeAction(id) {
  const data = App.regionsById[id];
  if (!data) return;
  
  const increase = 25;
  data.pollution = Math.min(100, Math.round(data.pollution + increase));
  
  // Update history
  data.history = data.history || [];
  data.history.push({
    t: Date.now(),
    pollution: data.pollution
  });
  if (data.history.length > 20) data.history.shift();
  
  log('Spiked pollution:', id, data.pollution);
  
  // Visual feedback
  animatePulse(id);
  showToast(`⚠️ ${data.name}: Pollution increased to ${data.pollution}%`, 'danger');
  
  // Update UI
  refreshUI();
}

/**
 * Purify action
 */
function purifyAction(id) {
  const data = App.regionsById[id];
  if (!data) return;
  
  data.pollution = Math.max(0, Math.round(data.pollution - 12));
  data.purify = Math.min(100, Math.round((data.purify || 0) + 20));
  
  // Update history
  data.history = data.history || [];
  data.history.push({
    t: Date.now(),
    pollution: data.pollution
  });
  if (data.history.length > 20) data.history.shift();
  
  log('Purified:', id, data.pollution);
  
  // Visual feedback
  animatePulse(id);
  showToast(`✓ ${data.name}: Pollution reduced to ${data.pollution}%`, 'success');
  
  // Update UI
  refreshUI();
}

/**
 * Animate pulse effect
 */
function animatePulse(id) {
  // Pulse card
  const card = document.querySelector(`.state-card[data-id="${id}"]`);
  if (card) {
    card.classList.add('pulse');
    setTimeout(() => card.classList.remove('pulse'), 800);
  }
  
  // Flash polygon
  flashPolygon(id);
}

/**
 * Refresh all UI components
 */
function refreshUI() {
  log('refreshUI called');
  
  // Re-render state cards with updated data
  populateStateMenu();
  
  // Update map colors if regionsLayer exists
  if (App.regionsLayer && typeof styleFeature === 'function') {
    App.regionsLayer.eachLayer(layer => {
      if (layer.feature && typeof layer.setStyle === 'function') {
        layer.setStyle(styleFeature(layer.feature));
      }
    });
  }
  
  // Call existing update functions if available
  if (typeof simulateTick === 'function') {
    simulateTick();
  }
  if (typeof renderRegionList === 'function') {
    renderRegionList(App.searchQuery);
  }
  if (typeof updateDetailPanel === 'function' && App.selectedId) {
    updateDetailPanel();
  }
  if (typeof checkAlerts === 'function') {
    checkAlerts();
  }
}

// ========================================
// 6) KEYBOARD & ACCESSIBILITY
// ========================================

/**
 * Attach sidebar event handlers
 */
function attachSidebarEvents() {
  const searchInput = document.getElementById('searchInput') || document.getElementById('searchStates');
  
  // Search functionality is now removed - only dropdown selection available
  if (searchInput) {
    log('Search input found but search functionality disabled - use dropdown instead');
  }
}

/**
 * Populate datalist with state names for autocomplete
 */
function populateSearchDatalist(datalist) {
  datalist.innerHTML = '';
  
  // Get all states sorted
  const states = Object.entries(App.regionsById)
    .map(([id, data]) => ({ id, name: data.name }))
    .sort((a, b) => a.name.localeCompare(b.name));
  
  states.forEach(state => {
    const option = document.createElement('option');
    option.value = state.name;
    option.setAttribute('data-id', state.id);
    datalist.appendChild(option);
  });
  
  log(`Populated ${states.length} states in search datalist`);
}

/**
 * Keyboard navigation for sidebar
 */
function attachKeyboardNav() {
  const container = document.getElementById('stateList') || document.getElementById('regionList');
  if (!container) return;
  
  container.addEventListener('keydown', (e) => {
    const cards = Array.from(container.querySelectorAll('.state-card:not([style*="display: none"])'));
    const currentIndex = cards.findIndex(card => card === document.activeElement);
    
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      const nextIndex = (currentIndex + 1) % cards.length;
      cards[nextIndex]?.focus();
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      const prevIndex = currentIndex <= 0 ? cards.length - 1 : currentIndex - 1;
      cards[prevIndex]?.focus();
    } else if (e.key === ' ' && currentIndex >= 0) {
      e.preventDefault();
      const id = cards[currentIndex].getAttribute('data-id');
      spikeAction(id);
    }
  });
}

// ========================================
// 7) TOAST NOTIFICATIONS
// ========================================

/**
 * Show toast message
 */
function showToast(message, type = 'info') {
  const existing = document.querySelector('.toast');
  if (existing) existing.remove();
  
  const toast = document.createElement('div');
  toast.className = `toast toast-${type}`;
  toast.setAttribute('role', 'alert');
  toast.setAttribute('aria-live', 'polite');
  toast.textContent = message;
  
  document.body.appendChild(toast);
  
  // Animate in
  setTimeout(() => toast.classList.add('show'), 10);
  
  // Auto-hide after 3s
  setTimeout(() => {
    toast.classList.remove('show');
    setTimeout(() => toast.remove(), 300);
  }, 3000);
}

// ========================================
// INITIALIZATION
// ========================================

/**
 * Initialize sidebar system
 * Call this after GeoJSON loads or fallback markers are created
 */
function initializeSidebarSystem() {
  log('Initializing sidebar system (search removed - dropdown only)');
  
  populateStateMenu();
  wireActionButtons();
  
  log('Sidebar system initialized - use dropdown to select states');
}

// ========================================
// INTEGRATION POINTS
// ========================================

/**
 * USAGE:
 * 
 * 1. After GeoJSON loads successfully, call:
 *    handleGeoJsonSuccess(geo) {
 *      // ... existing code ...
 *      initializeSidebarSystem();
 *    }
 * 
 * 2. After fallback markers are created, call:
 *    showFallbackMarkers() {
 *      // ... existing code ...
 *      initializeSidebarSystem();
 *    }
 * 
 * 3. Wire polygon clicks to call syncSelect:
 *    layer.on('click', () => {
 *      syncSelect(id);
 *    });
 */

// ========================================
// TEST PLAN
// ========================================

/**
 * TEST CASES:
 * 
 * 1. Dropdown Test:
 *    - Open dropdown, select "Delhi"
 *    - Verify: card highlighted, map zooms, detail panel updates
 * 
 * 2. Search Tests:
 *    - Type "bihar" → should match Bihar
 *    - Type "delh" (typo) → should suggest "Delhi"
 *    - Type "mh" → should match Maharashtra
 *    - Type "prad" → should match all Pradesh states
 * 
 * 3. Spike Test:
 *    - Select a state with pollution < 70%
 *    - Click Spike button
 *    - Verify: pollution increased, toast shown, alert if >70%
 * 
 * 4. Keyboard Test:
 *    - Focus first card, press Arrow Down
 *    - Verify: focus moves to next card
 *    - Press Enter
 *    - Verify: state selected, detail updates
 * 
 * 5. Hover Test:
 *    - Hover over sidebar card
 *    - Verify: polygon on map highlights
 *    - Hover over polygon
 *    - Verify: sidebar card highlights
 * 
 * Debug mode: Add ?debug=1 to URL to see console logs
 */

// Export for global access
window.populateStateMenu = populateStateMenu;
window.searchStates = searchStates;
window.syncSelect = syncSelect;
window.initializeSidebarSystem = initializeSidebarSystem;
window.spikeAction = spikeAction;
window.purifyAction = purifyAction;

log('Sidebar module loaded');
