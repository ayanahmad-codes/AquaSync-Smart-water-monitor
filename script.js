/* ========================================
   AQUASYNC - PREMIUM DASHBOARD LOGIC
   Netflix/Amazon-style real-time monitoring
   Pure vanilla JavaScript - no frameworks
   ======================================== */

(function() {
  'use strict';

  // ========================================
  // DATA MODEL
  // ========================================
  
  const REGIONS = [
    { id: 'region-1', name: 'Coastal Sector A', pollution: 45, water: 60, purify: 30, history: [] },
    { id: 'region-2', name: 'River Basin B', pollution: 30, water: 75, purify: 50, history: [] },
    { id: 'region-3', name: 'Delta Zone C', pollution: 72, water: 28, purify: 12, history: [] },
    { id: 'region-4', name: 'Upland D', pollution: 18, water: 90, purify: 80, history: [] }
  ];

  // ========================================
  // STATE MANAGEMENT
  // ========================================
  
  let selectedRegionId = REGIONS[0].id;
  let alertDismissed = false;
  let lastAlertMessage = null;
  let updateInterval = null;

  // ========================================
  // DOM REFERENCES
  // ========================================
  
  const DOM = {
    // Header
    lastUpdated: document.getElementById('lastUpdated'),
    themeToggle: document.getElementById('themeToggle'),
    searchInput: document.getElementById('searchInput'),
    clearSearch: document.getElementById('clearSearch'),
    
    // Alert
    alertBanner: document.getElementById('alertBanner'),
    alertText: document.getElementById('alertText'),
    dismissAlert: document.getElementById('dismissAlert'),
    
    // Sidebar
    regionList: document.getElementById('regionList'),
    regionSelect: document.getElementById('regionSelect'),
    spikeBtn: document.getElementById('spikeBtn'),
    purifyBtn: document.getElementById('purifyBtn'),
    
    // Content
    regionGrid: document.getElementById('regionGrid'),
    
    // Detail Panel
    detailPanel: document.getElementById('detailPanel'),
    regionName: document.getElementById('regionName'),
    statusBadge: document.getElementById('statusBadge'),
    pollutionVal: document.getElementById('pollutionVal'),
    waterVal: document.getElementById('waterVal'),
    purifyBar: document.getElementById('purifyBar'),
    purifyText: document.getElementById('purifyText'),
    sparkline: document.getElementById('spark'),
    detailSpike: document.getElementById('detailSpike'),
    detailPurify: document.getElementById('detailPurify'),
    exportCSV: document.getElementById('exportCSV')
  };

  // ========================================
  // UTILITY FUNCTIONS
  // ========================================
  
  const clamp = (value, min, max) => Math.max(min, Math.min(max, value));
  
  const now = () => Date.now();
  
  const formatTime = (timestamp) => {
    const date = new Date(timestamp);
    return date.toLocaleTimeString('en-US', { 
      hour: '2-digit', 
      minute: '2-digit',
      second: '2-digit'
    });
  };
  
  const getStatusLevel = (pollution, water) => {
    if (pollution > 70 || water < 30) return 'danger';
    if (pollution > 40 || water < 50) return 'caution';
    return 'safe';
  };
  
  const getStatusLabel = (status) => {
    const labels = {
      safe: 'SAFE',
      caution: 'CAUTION',
      danger: 'CRITICAL'
    };
    return labels[status] || 'UNKNOWN';
  };

  // ========================================
  // INITIALIZATION - Seed History Data
  // ========================================
  
  REGIONS.forEach(region => {
    region.history = [];
    for (let i = 0; i < 20; i++) {
      const timestamp = now() - (20 - i) * 5000;
      const variance = Math.random() * 10 - 5;
      region.history.push({
        timestamp,
        pollution: clamp(region.pollution + variance, 0, 100)
      });
    }
  });

  // ========================================
  // RENDER FUNCTIONS
  // ========================================
  
  /**
   * Render sidebar region list with current status
   */
  function renderRegionList() {
    DOM.regionList.innerHTML = '';
    
    const filteredRegions = REGIONS.filter(matchesSearch);
    
    if (filteredRegions.length === 0) {
      DOM.regionList.innerHTML = '<li class="no-results">No regions found</li>';
      return;
    }
    
    filteredRegions.forEach(region => {
      const status = getStatusLevel(region.pollution, region.water);
      const isActive = region.id === selectedRegionId;
      
      const li = document.createElement('li');
      li.className = isActive ? 'active' : '';
      li.tabIndex = 0;
      li.setAttribute('role', 'listitem');
      li.setAttribute('aria-label', `${region.name}, pollution ${region.pollution}%, water ${region.water}%`);
      
      li.innerHTML = `
        <div class="region-info">
          <div class="region-title">${region.name}</div>
          <div class="region-stat">Water: ${region.water}%</div>
        </div>
        <div class="region-badge ${status}">${region.pollution}%</div>
      `;
      
      li.addEventListener('click', () => selectRegion(region.id));
      li.addEventListener('keypress', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectRegion(region.id);
        }
      });
      
      DOM.regionList.appendChild(li);
    });
  }
  
  /**
   * Render region select dropdown
   */
  function renderRegionSelect() {
    DOM.regionSelect.innerHTML = '';
    
    REGIONS.forEach(region => {
      const option = document.createElement('option');
      option.value = region.id;
      option.textContent = region.name;
      DOM.regionSelect.appendChild(option);
    });
    
    DOM.regionSelect.value = selectedRegionId;
  }
  
  /**
   * Render center region grid/cards
   */
  function renderRegionGrid() {
    DOM.regionGrid.innerHTML = '';
    
    const filteredRegions = REGIONS.filter(matchesSearch);
    
    if (filteredRegions.length === 0) {
      DOM.regionGrid.innerHTML = `
        <div class="no-results-card">
          <svg width="48" height="48" viewBox="0 0 48 48" fill="none" stroke="currentColor" stroke-width="2">
            <circle cx="21" cy="21" r="8"/>
            <path d="M33 33l-7-7"/>
            <path d="M21 17v8M21 29h.01"/>
          </svg>
          <h3>No regions found</h3>
          <p>Try adjusting your search query</p>
        </div>
      `;
      return;
    }
    
    filteredRegions.forEach(region => {
      const status = getStatusLevel(region.pollution, region.water);
      const isActive = region.id === selectedRegionId;
      
      const card = document.createElement('div');
      card.className = `region-card ${isActive ? 'active' : ''}`;
      card.setAttribute('role', 'button');
      card.setAttribute('tabindex', '0');
      card.setAttribute('aria-label', `View ${region.name} details`);
      
      card.innerHTML = `
        <div class="region-card-header">
          <h3 class="region-card-title">${region.name}</h3>
          <div class="status-badge status-${status}">${getStatusLabel(status)}</div>
        </div>
        <div class="region-card-stats">
          <div class="region-card-stat">
            <span class="region-card-stat-label">Pollution</span>
            <span class="region-card-stat-value ${status === 'danger' ? 'danger' : ''}">${region.pollution}%</span>
          </div>
          <div class="region-card-stat">
            <span class="region-card-stat-label">Water Quality</span>
            <span class="region-card-stat-value ${region.water > 70 ? 'safe' : ''}">${region.water}%</span>
          </div>
          <div class="region-card-stat">
            <span class="region-card-stat-label">Purification</span>
            <span class="region-card-stat-value">${region.purify}%</span>
          </div>
        </div>
      `;
      
      card.addEventListener('click', () => selectRegion(region.id));
      card.addEventListener('keypress', (e) => {
        if (e.key === 'Enter' || e.key === ' ') {
          e.preventDefault();
          selectRegion(region.id);
        }
      });
      
      DOM.regionGrid.appendChild(card);
    });
  }
  
  /**
   * Update detail panel for selected region
   */
  function updateDetailPanel() {
    const region = REGIONS.find(r => r.id === selectedRegionId);
    if (!region) return;
    
    const status = getStatusLevel(region.pollution, region.water);
    
    // Update header
    DOM.regionName.textContent = region.name;
    DOM.statusBadge.className = `status-badge status-${status}`;
    DOM.statusBadge.textContent = getStatusLabel(status);
    
    // Update metrics with animation
    animateValue(DOM.pollutionVal, region.pollution, '%');
    animateValue(DOM.waterVal, region.water, '%');
    
    // Update progress bar
    DOM.purifyBar.style.width = `${region.purify}%`;
    DOM.purifyText.textContent = `${region.purify}%`;
    
    // Render sparkline chart
    renderSparkline(region.history);
    
    // Add pulse animation to panel
    DOM.detailPanel.classList.remove('pulse-update');
    void DOM.detailPanel.offsetWidth; // Force reflow
    DOM.detailPanel.classList.add('pulse-update');
    setTimeout(() => DOM.detailPanel.classList.remove('pulse-update'), 1000);
  }
  
  /**
   * Animate numeric value changes
   */
  function animateValue(element, targetValue, suffix = '') {
    const currentValue = parseInt(element.textContent) || 0;
    const difference = targetValue - currentValue;
    const duration = 400;
    const steps = 20;
    const stepValue = difference / steps;
    const stepDuration = duration / steps;
    
    let current = currentValue;
    let step = 0;
    
    const interval = setInterval(() => {
      step++;
      current += stepValue;
      
      if (step >= steps) {
        current = targetValue;
        clearInterval(interval);
      }
      
      element.textContent = Math.round(current) + suffix;
    }, stepDuration);
  }
  
  /**
   * Render sparkline chart for pollution history
   */
  function renderSparkline(history) {
    if (!history || history.length === 0) return;
    
    // Remove existing sparkline (keep grid lines)
    const existingLine = DOM.sparkline.querySelector('.sparkline-path');
    const existingArea = DOM.sparkline.querySelector('.sparkline-area');
    const existingDots = DOM.sparkline.querySelectorAll('.sparkline-dot');
    
    if (existingLine) existingLine.remove();
    if (existingArea) existingArea.remove();
    existingDots.forEach(dot => dot.remove());
    
    const width = 300;
    const height = 80;
    const padding = 4;
    
    const values = history.map(h => h.pollution);
    const max = 100;
    const min = 0;
    
    // Calculate points
    const step = (width - padding * 2) / Math.max(1, values.length - 1);
    const points = values.map((value, index) => {
      const x = padding + index * step;
      const y = padding + (1 - (value - min) / (max - min)) * (height - padding * 2);
      return { x, y, value };
    });
    
    // Create path string
    const pathData = points.map((p, i) => 
      `${i === 0 ? 'M' : 'L'} ${p.x},${p.y}`
    ).join(' ');
    
    // Create area path (for gradient fill)
    const areaData = `${pathData} L ${width - padding},${height} L ${padding},${height} Z`;
    
    // Create gradient area
    const area = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    area.setAttribute('class', 'sparkline-area');
    area.setAttribute('d', areaData);
    area.setAttribute('fill', 'url(#sparklineGradient)');
    area.setAttribute('opacity', '0.2');
    
    // Create gradient definition
    let gradient = DOM.sparkline.querySelector('#sparklineGradient');
    if (!gradient) {
      const defs = document.createElementNS('http://www.w3.org/2000/svg', 'defs');
      gradient = document.createElementNS('http://www.w3.org/2000/svg', 'linearGradient');
      gradient.setAttribute('id', 'sparklineGradient');
      gradient.setAttribute('x1', '0');
      gradient.setAttribute('y1', '0');
      gradient.setAttribute('x2', '0');
      gradient.setAttribute('y2', '1');
      
      const stop1 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
      stop1.setAttribute('offset', '0%');
      stop1.setAttribute('stop-color', '#ef4444');
      stop1.setAttribute('stop-opacity', '1');
      
      const stop2 = document.createElementNS('http://www.w3.org/2000/svg', 'stop');
      stop2.setAttribute('offset', '100%');
      stop2.setAttribute('stop-color', '#ef4444');
      stop2.setAttribute('stop-opacity', '0');
      
      gradient.appendChild(stop1);
      gradient.appendChild(stop2);
      defs.appendChild(gradient);
      DOM.sparkline.appendChild(defs);
    }
    
    // Create line path
    const line = document.createElementNS('http://www.w3.org/2000/svg', 'path');
    line.setAttribute('class', 'sparkline-path');
    line.setAttribute('d', pathData);
    line.setAttribute('fill', 'none');
    line.setAttribute('stroke', '#ef4444');
    line.setAttribute('stroke-width', '2.5');
    line.setAttribute('stroke-linecap', 'round');
    line.setAttribute('stroke-linejoin', 'round');
    
    // Add dots at data points (last 3 only for clarity)
    const lastPoints = points.slice(-3);
    lastPoints.forEach(point => {
      const dot = document.createElementNS('http://www.w3.org/2000/svg', 'circle');
      dot.setAttribute('class', 'sparkline-dot');
      dot.setAttribute('cx', point.x);
      dot.setAttribute('cy', point.y);
      dot.setAttribute('r', '3');
      dot.setAttribute('fill', '#ef4444');
      dot.setAttribute('stroke', '#0a0e1a');
      dot.setAttribute('stroke-width', '2');
      DOM.sparkline.appendChild(dot);
    });
    
    DOM.sparkline.appendChild(area);
    DOM.sparkline.appendChild(line);
  }

  // ========================================
  // ALERT SYSTEM
  // ========================================
  
  /**
   * Check for critical conditions and display alerts
   */
  function checkAlerts() {
    const criticalRegions = REGIONS.filter(r => r.pollution > 70 || r.water < 30);
    
    if (criticalRegions.length > 0) {
      const messages = criticalRegions.map(r => {
        const issues = [];
        if (r.pollution > 70) issues.push(`pollution ${r.pollution}%`);
        if (r.water < 30) issues.push(`water ${r.water}%`);
        return `${r.name}: ${issues.join(', ')}`;
      });
      
      const alertMessage = `⚠️ ${messages.join(' • ')}`;
      
      // Only play sound for new alerts
      if (alertMessage !== lastAlertMessage && !alertDismissed) {
        playAlertSound();
        lastAlertMessage = alertMessage;
      }
      
      DOM.alertText.textContent = alertMessage;
      DOM.alertBanner.classList.remove('hidden');
    } else {
      DOM.alertBanner.classList.add('hidden');
      lastAlertMessage = null;
      alertDismissed = false;
    }
  }
  
  /**
   * Play subtle alert sound
   */
  function playAlertSound() {
    try {
      const audioContext = new (window.AudioContext || window.webkitAudioContext)();
      const oscillator = audioContext.createOscillator();
      const gainNode = audioContext.createGain();
      
      oscillator.type = 'sine';
      oscillator.frequency.value = 520;
      gainNode.gain.value = 0.015;
      
      oscillator.connect(gainNode);
      gainNode.connect(audioContext.destination);
      
      oscillator.start();
      
      setTimeout(() => {
        oscillator.stop();
        audioContext.close();
      }, 200);
    } catch (error) {
      // Silently fail if audio context is not available
      console.warn('Audio context not available:', error);
    }
  }

  // ========================================
  // SIMULATION & DATA UPDATES
  // ========================================
  
  /**
   * Simulate real-time data updates (random walk)
   */
  function simulateDataUpdate() {
    REGIONS.forEach(region => {
      // Random walk with slight bias
      const pollutionChange = (Math.random() - 0.45) * 6;
      const waterChange = (Math.random() - 0.5) * 3;
      const purifyChange = (Math.random() - 0.5) * 4;
      
      region.pollution = Math.round(clamp(region.pollution + pollutionChange, 0, 100));
      region.water = Math.round(clamp(region.water + waterChange, 0, 100));
      region.purify = Math.round(clamp(region.purify + purifyChange, 0, 100));
      
      // Update history
      region.history.push({
        timestamp: now(),
        pollution: region.pollution
      });
      
      // Keep only last 20 entries
      if (region.history.length > 20) {
        region.history.shift();
      }
    });
    
    // Update all UI components
    renderRegionList();
    renderRegionGrid();
    updateDetailPanel();
    checkAlerts();
    updateLastUpdatedTime();
  }
  
  /**
   * Update last updated timestamp
   */
  function updateLastUpdatedTime() {
    DOM.lastUpdated.textContent = `Updated ${formatTime(now())}`;
  }

  // ========================================
  // USER ACTIONS
  // ========================================
  
  /**
   * Select a region and update UI
   */
  function selectRegion(regionId) {
    selectedRegionId = regionId;
    DOM.regionSelect.value = regionId;
    
    // Update all views
    renderRegionList();
    renderRegionGrid();
    updateDetailPanel();
    
    // Show detail panel on mobile
    if (window.innerWidth <= 1024) {
      DOM.detailPanel.classList.add('active');
    }
  }
  
  /**
   * Simulate pollution spike in region
   */
  function spikeRegion(regionId) {
    const region = REGIONS.find(r => r.id === regionId);
    if (!region) return;
    
    const spikeAmount = 25 + Math.random() * 15;
    region.pollution = Math.round(clamp(region.pollution + spikeAmount, 0, 100));
    
    // Add to history
    region.history.push({
      timestamp: now(),
      pollution: region.pollution
    });
    
    if (region.history.length > 20) {
      region.history.shift();
    }
    
    // Visual feedback - pulse animation on card
    const cards = DOM.regionGrid.querySelectorAll('.region-card');
    const regionIndex = REGIONS.findIndex(r => r.id === regionId);
    if (cards[regionIndex]) {
      cards[regionIndex].classList.add('pulse-update');
      setTimeout(() => cards[regionIndex].classList.remove('pulse-update'), 1000);
    }
    
    // Update UI
    renderRegionList();
    renderRegionGrid();
    updateDetailPanel();
    checkAlerts();
    
    // Play subtle feedback sound
    playAlertSound();
  }
  
  /**
   * Activate purification system in region
   */
  function purifyRegion(regionId) {
    const region = REGIONS.find(r => r.id === regionId);
    if (!region) return;
    
    const purifyBoost = 20 + Math.random() * 10;
    const pollutionReduction = 12 + Math.random() * 8;
    
    region.purify = Math.round(clamp(region.purify + purifyBoost, 0, 100));
    region.pollution = Math.round(clamp(region.pollution - pollutionReduction, 0, 100));
    
    // Add to history
    region.history.push({
      timestamp: now(),
      pollution: region.pollution
    });
    
    if (region.history.length > 20) {
      region.history.shift();
    }
    
    // Visual feedback
    const cards = DOM.regionGrid.querySelectorAll('.region-card');
    const regionIndex = REGIONS.findIndex(r => r.id === regionId);
    if (cards[regionIndex]) {
      cards[regionIndex].classList.add('pulse-update');
      setTimeout(() => cards[regionIndex].classList.remove('pulse-update'), 1000);
    }
    
    // Update UI
    renderRegionList();
    renderRegionGrid();
    updateDetailPanel();
    checkAlerts();
  }
  
  /**
   * Export region history to CSV
   */
  function exportRegionCSV(regionId) {
    const region = REGIONS.find(r => r.id === regionId);
    if (!region) return;
    
    // Build CSV content
    const headers = ['Timestamp', 'ISO Date', 'Pollution Level (%)'];
    const rows = region.history.map(entry => {
      const date = new Date(entry.timestamp);
      return [
        entry.timestamp,
        date.toISOString(),
        entry.pollution
      ];
    });
    
    const csvContent = [
      headers.join(','),
      ...rows.map(row => row.join(','))
    ].join('\n');
    
    // Create download
    const blob = new Blob([csvContent], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const link = document.createElement('a');
    const filename = `${region.id}_pollution_history_${Date.now()}.csv`;
    
    link.setAttribute('href', url);
    link.setAttribute('download', filename);
    link.style.visibility = 'hidden';
    
    document.body.appendChild(link);
    link.click();
    document.body.removeChild(link);
    
    URL.revokeObjectURL(url);
  }
  
  /**
   * Toggle theme (light/dark)
   */
  function toggleTheme() {
    const root = document.documentElement;
    const currentTheme = root.getAttribute('data-theme');
    
    if (currentTheme === 'light') {
      root.removeAttribute('data-theme');
      localStorage.removeItem('aquasync_theme');
    } else {
      root.setAttribute('data-theme', 'light');
      localStorage.setItem('aquasync_theme', 'light');
    }
  }

  // ========================================
  // EVENT LISTENERS
  // ========================================
  
  /**
   * Setup all event listeners
   */
  function setupEventListeners() {
    // Search functionality
    DOM.searchInput.addEventListener('input', (e) => {
      filterRegions(e.target.value);
    });
    
    DOM.clearSearch.addEventListener('click', clearSearch);
    
    // Clear search on Escape key
    DOM.searchInput.addEventListener('keydown', (e) => {
      if (e.key === 'Escape') {
        clearSearch();
      }
    });
    
    // Sidebar controls
    DOM.regionSelect.addEventListener('change', (e) => {
      selectRegion(e.target.value);
    });
    
    DOM.spikeBtn.addEventListener('click', () => {
      spikeRegion(DOM.regionSelect.value);
    });
    
    DOM.purifyBtn.addEventListener('click', () => {
      purifyRegion(DOM.regionSelect.value);
    });
    
    // Detail panel actions
    DOM.detailSpike.addEventListener('click', () => {
      spikeRegion(selectedRegionId);
    });
    
    DOM.detailPurify.addEventListener('click', () => {
      purifyRegion(selectedRegionId);
    });
    
    DOM.exportCSV.addEventListener('click', () => {
      exportRegionCSV(selectedRegionId);
    });
    
    // Alert banner
    DOM.dismissAlert.addEventListener('click', () => {
      DOM.alertBanner.classList.add('hidden');
      alertDismissed = true;
    });
    
    // Theme toggle
    DOM.themeToggle.addEventListener('click', () => {
      toggleTheme();
    });
    
    // Keyboard shortcuts
    document.addEventListener('keydown', (e) => {
      // ESC to close detail panel on mobile
      if (e.key === 'Escape' && window.innerWidth <= 1024) {
        DOM.detailPanel.classList.remove('active');
      }
      
      // Number keys to select regions (1-4)
      if (e.key >= '1' && e.key <= '4') {
        const index = parseInt(e.key) - 1;
        if (REGIONS[index]) {
          selectRegion(REGIONS[index].id);
        }
      }
    });
    
    // Responsive detail panel handling
    window.addEventListener('resize', () => {
      if (window.innerWidth > 1024) {
        DOM.detailPanel.classList.remove('active');
      }
    });
  }

  // ========================================
  // SEARCH FUNCTIONALITY
  // ========================================
  
  let searchQuery = '';
  
  /**
   * Filter regions based on search query
   */
  function filterRegions(query) {
    searchQuery = query.toLowerCase().trim();
    
    // Show/hide clear button
    if (searchQuery) {
      DOM.clearSearch.classList.remove('hidden');
    } else {
      DOM.clearSearch.classList.add('hidden');
    }
    
    // Filter and re-render
    renderRegionList();
    renderRegionGrid();
    
    // If current selected region is filtered out, deselect
    const currentRegion = REGIONS.find(r => r.id === selectedRegionId);
    if (currentRegion && !matchesSearch(currentRegion)) {
      const firstVisible = REGIONS.find(matchesSearch);
      if (firstVisible) {
        selectRegion(firstVisible.id);
      }
    }
  }
  
  /**
   * Check if region matches search query
   */
  function matchesSearch(region) {
    if (!searchQuery) return true;
    
    const searchableText = [
      region.name,
      region.id,
      getStatusLabel(getStatusLevel(region.pollution, region.water)),
      `${region.pollution}%`,
      `${region.water}%`
    ].join(' ').toLowerCase();
    
    return searchableText.includes(searchQuery);
  }
  
  /**
   * Clear search input
   */
  function clearSearch() {
    DOM.searchInput.value = '';
    filterRegions('');
    DOM.searchInput.focus();
  }

  // ========================================
  // INITIALIZATION
  // ========================================
  
  /**
   * Initialize the application
   */
  function initializeApp() {
    // Apply saved theme
    const savedTheme = localStorage.getItem('aquasync_theme');
    if (savedTheme === 'light') {
      document.documentElement.setAttribute('data-theme', 'light');
    }
    
    // Initial render
    renderRegionList();
    renderRegionSelect();
    renderRegionGrid();
    updateDetailPanel();
    checkAlerts();
    updateLastUpdatedTime();
    
    // Setup event listeners
    setupEventListeners();
    
    // Start simulation loop (update every 5 seconds)
    updateInterval = setInterval(simulateDataUpdate, 5000);
    
    // Add fade-in animation to body
    document.body.style.opacity = '0';
    document.body.style.transition = 'opacity 0.5s ease-in-out';
    
    requestAnimationFrame(() => {
      document.body.style.opacity = '1';
    });
    
    console.log('🌊 AquaSync Dashboard Initialized');
    console.log(`📊 Monitoring ${REGIONS.length} regions`);
    console.log('⚡ Real-time updates every 5 seconds');
  }

  // ========================================
  // START APPLICATION
  // ========================================
  
  // Wait for DOM to be fully loaded
  if (document.readyState === 'loading') {
    document.addEventListener('DOMContentLoaded', initializeApp);
  } else {
    initializeApp();
  }

})();
